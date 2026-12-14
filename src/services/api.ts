import { auth } from '../firebase';
import type { Citation, NoteType, PublicQuizQuestion, GradedQuestionResult } from '../types/study';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to use this feature.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
  };
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed with status ${res.status}`;
    throw new Error(errMsg);
  }
  return data as T;
}

export async function checkHealth(): Promise<{
  status: string;
  aiAvailable: boolean;
  provider: string;
}> {
  const res = await fetch('/health');
  return parseJsonResponse(res);
}

export async function sendAcademicChat(params: {
  message: string;
  history: { role: 'user' | 'assistant'; content: string }[];
}): Promise<{ reply: string; latencyMs: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res);
}

export interface ExtractPdfResponse {
  fileName: string;
  fileSizeBytes: number;
  pageCount: number;
  wordCount: number;
  status: 'ready' | 'ocr_required';
  chunkCount: number;
  chunks: { chunkIndex: number; pageNumber: number; text: string; charCount: number }[];
  summary: string;
  ocrMessage?: string;
  latencyMs: number;
}

export async function extractPdfFile(file: File): Promise<ExtractPdfResponse> {
  const headers = await getAuthHeaders();
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch('/api/documents/extract', {
    method: 'POST',
    headers,
    body: formData,
  });
  return parseJsonResponse(res);
}

export async function sendPdfRagChat(params: {
  question: string;
  docName: string;
  chunks: { chunkIndex: number; pageNumber: number; text: string }[];
  history: { role: 'user' | 'assistant'; content: string }[];
}): Promise<{ answer: string; citations: Citation[]; latencyMs: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/pdf-chat', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res);
}

export async function generateNotes(params: {
  subject: string;
  topic: string;
  noteType: NoteType;
  docName?: string;
  sourceChunks?: { pageNumber: number; text: string }[];
}): Promise<{ content: string; latencyMs: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/notes/generate', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res);
}

export async function generateMcqs(params: {
  subject: string;
  topic: string;
  count: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  sourceChunks?: { pageNumber: number; text: string }[];
}): Promise<{
  quizId: string;
  subject: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  questionCount: number;
  questions: PublicQuizQuestion[];
  answerKeyToken: string;
  latencyMs: number;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/mcq/generate', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res);
}

export async function submitQuizAnswers(params: {
  answerKeyToken: string;
  selectedAnswers: Record<string, number>;
  questions: PublicQuizQuestion[];
}): Promise<{
  quizId: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  breakdown: GradedQuestionResult[];
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/quiz/submit', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res);
}

export async function generateExamAnswer(params: {
  subject: string;
  question: string;
  marks: number;
  language: string;
}): Promise<{ content: string; marks: number; latencyMs: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/exam-answer/generate', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res);
}

export async function fetchAdminDiagnostics(): Promise<{
  verifiedAdmin: string;
  aiProvider: string;
  aiConfigured: boolean;
  uptimeSeconds: number;
  nodeVersion: string;
  timestamp: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/diagnostics', { headers });
  return parseJsonResponse(res);
}
