import { GoogleGenAI, Type } from '@google/genai';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface GeneratedMcqItem {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface AIProvider {
  readonly name: string;
  isConfigured(): boolean;
  generateText(params: {
    systemInstruction: string;
    prompt: string;
    history?: ChatTurn[];
    timeoutMs?: number;
  }): Promise<string>;
  generateMcqs(params: {
    subject: string;
    topic: string;
    count: number;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    sourceContext?: string;
    timeoutMs?: number;
  }): Promise<GeneratedMcqItem[]>;
}

const DEFAULT_MODEL = 'gemini-4-hydrogen';

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s. Please try again.`));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        msg.includes('429') ||
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE');
      if (!isRetryable || attempt === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

export class GeminiAIProvider implements AIProvider {
  readonly name = 'gemini-4-hydrogen';
  private client: GoogleGenAI | null = null;

  isConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
  }

  private getClient(): GoogleGenAI {
    if (!this.isConfigured()) {
      throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
    }
    if (!this.client) {
      this.client = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }
    return this.client;
  }

  async generateText({
    systemInstruction,
    prompt,
    history = [],
    timeoutMs = 45000,
  }: {
    systemInstruction: string;
    prompt: string;
    history?: ChatTurn[];
    timeoutMs?: number;
  }): Promise<string> {
    const ai = this.getClient();

    return withTimeout(
      withRetry(async () => {
        if (history.length > 0) {
          const formattedHistory = history.slice(-12).map((turn) => ({
            role: turn.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: turn.content }],
          }));
          const chat = ai.chats.create({
            model: DEFAULT_MODEL,
            history: formattedHistory,
            config: {
              systemInstruction,
            },
          });
          const res = await chat.sendMessage({ message: prompt });
          const text = (res.text ?? '').trim();
          if (!text) {
            throw new Error('AI returned an empty response. Please rephrase your question.');
          }
          return text;
        }

        const res = await ai.models.generateContent({
          model: DEFAULT_MODEL,
          contents: prompt,
          config: {
            systemInstruction,
          },
        });
        const text = (res.text ?? '').trim();
        if (!text) {
          throw new Error('AI returned an empty response. Please try again.');
        }
        return text;
      }),
      timeoutMs,
      'AI text generation'
    );
  }

  async generateMcqs({
    subject,
    topic,
    count,
    difficulty,
    sourceContext,
    timeoutMs = 50000,
  }: {
    subject: string;
    topic: string;
    count: number;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    sourceContext?: string;
    timeoutMs?: number;
  }): Promise<GeneratedMcqItem[]> {
    const ai = this.getClient();

    const prompt = [
      `Generate exactly ${count} unique, non-duplicate multiple-choice questions for a college student.`,
      `Subject: ${subject}`,
      `Topic / Unit: ${topic}`,
      `Difficulty: ${difficulty}`,
      sourceContext
        ? `\nUse ONLY facts grounded in the following study material excerpt:\n<study_material>\n${sourceContext}\n</study_material>`
        : '',
      `Rules:`,
      `- Each question must have exactly 4 distinct options.`,
      `- correctIndex must be an integer 0, 1, 2, or 3 corresponding to the single correct option.`,
      `- Provide a clear, concise explanation in simple English explaining why the correct answer is right.`,
      `- Avoid duplicate or trivially reworded questions.`,
    ]
      .filter(Boolean)
      .join('\n');

    return withTimeout(
      withRetry(async () => {
        const res = await ai.models.generateContent({
          model: DEFAULT_MODEL,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a university examination question author. Output strictly valid JSON matching the requested schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      correctIndex: { type: Type.INTEGER },
                      explanation: { type: Type.STRING },
                    },
                    required: ['question', 'options', 'correctIndex', 'explanation'],
                  },
                },
              },
              required: ['questions'],
            },
          },
        });

        const raw = (res.text ?? '{}').trim();
        const parsed = JSON.parse(raw) as { questions?: unknown[] };
        if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
          throw new Error('Failed to generate valid MCQ JSON.');
        }

        const seen = new Set<string>();
        const validated: GeneratedMcqItem[] = [];

        for (const item of parsed.questions) {
          if (!item || typeof item !== 'object') continue;
          const q = item as Record<string, unknown>;
          const questionText = typeof q.question === 'string' ? q.question.trim() : '';
          const opts = Array.isArray(q.options)
            ? q.options.map((o) => String(o).trim()).filter(Boolean)
            : [];
          const correctIndex = typeof q.correctIndex === 'number' ? Math.trunc(q.correctIndex) : -1;
          const explanation = typeof q.explanation === 'string' ? q.explanation.trim() : '';

          if (
            !questionText ||
            opts.length !== 4 ||
            correctIndex < 0 ||
            correctIndex > 3 ||
            !explanation
          ) {
            continue;
          }

          const normalized = questionText.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (seen.has(normalized)) continue;
          seen.add(normalized);

          validated.push({
            question: questionText,
            options: [opts[0], opts[1], opts[2], opts[3]],
            correctIndex,
            explanation,
          });
        }

        if (validated.length === 0) {
          throw new Error('Generated questions failed structural validation. Please retry.');
        }

        return validated.slice(0, count);
      }),
      timeoutMs,
      'MCQ generation'
    );
  }
}

export const aiProvider: AIProvider = new GeminiAIProvider();
