export interface SearchableChunk {
  chunkIndex: number;
  pageNumber: number;
  text: string;
}

export interface RetrievedPassage {
  chunkIndex: number;
  pageNumber: number;
  text: string;
  score: number;
}

export interface DocumentRetriever {
  retrieve(query: string, chunks: SearchableChunk[], topK?: number): RetrievedPassage[];
}

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'he',
  'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the', 'to', 'was', 'were',
  'will', 'with', 'what', 'when', 'where', 'which', 'who', 'why', 'how', 'can',
  'could', 'should', 'would', 'this', 'these', 'those', 'about', 'into', 'explain',
  'define', 'describe', 'tell', 'me', 'please', 'give', 'summarize',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function buildTermFreq(tokens: string[]): Map<string, number> {
  const tf = new Map<string, number>();
  if (tokens.length === 0) return tf;
  for (const t of tokens) {
    tf.set(t, (tf.get(t) ?? 0) + 1);
  }
  for (const [term, count] of tf.entries()) {
    tf.set(term, count / tokens.length);
  }
  return tf;
}

export class TfIdfRetriever implements DocumentRetriever {
  retrieve(query: string, chunks: SearchableChunk[], topK = 5): RetrievedPassage[] {
    if (!chunks || chunks.length === 0) return [];

    const queryTokens = tokenize(query);
    if (queryTokens.length === 0) {
      return chunks.slice(0, topK).map((c) => ({
        chunkIndex: c.chunkIndex,
        pageNumber: c.pageNumber,
        text: c.text,
        score: 0.1,
      }));
    }

    const docTokensList = chunks.map((c) => tokenize(c.text));
    const numDocs = chunks.length;

    const df = new Map<string, number>();
    for (const tokens of docTokensList) {
      const unique = new Set(tokens);
      for (const term of unique) {
        df.set(term, (df.get(term) ?? 0) + 1);
      }
    }

    const idf = (term: string): number => {
      const freq = df.get(term) ?? 0;
      return Math.log((numDocs + 1) / (freq + 1)) + 1;
    };

    const queryTf = buildTermFreq(queryTokens);
    const queryVec = new Map<string, number>();
    let queryNormSq = 0;
    for (const [term, tfVal] of queryTf.entries()) {
      const w = tfVal * idf(term);
      queryVec.set(term, w);
      queryNormSq += w * w;
    }
    const queryNorm = Math.sqrt(queryNormSq) || 1;

    const scored: RetrievedPassage[] = chunks.map((chunk, i) => {
      const docTf = buildTermFreq(docTokensList[i]);
      let dot = 0;
      let docNormSq = 0;

      for (const [term, tfVal] of docTf.entries()) {
        const w = tfVal * idf(term);
        docNormSq += w * w;
        const qw = queryVec.get(term);
        if (qw !== undefined) {
          dot += w * qw;
        }
      }

      const docNorm = Math.sqrt(docNormSq) || 1;
      const cosine = dot / (queryNorm * docNorm);

      // Slight phrase boost if exact query terms appear consecutively
      const lowerText = chunk.text.toLowerCase();
      let overlapBoost = 0;
      for (const qt of queryTokens) {
        if (lowerText.includes(qt)) overlapBoost += 0.02;
      }

      return {
        chunkIndex: chunk.chunkIndex,
        pageNumber: chunk.pageNumber,
        text: chunk.text,
        score: Number((cosine + overlapBoost).toFixed(4)),
      };
    });

    scored.sort((a, b) => b.score - a.score);
    const nonZero = scored.filter((item) => item.score > 0);
    if (nonZero.length === 0) {
      return chunks.slice(0, Math.min(topK, chunks.length)).map((c) => ({
        chunkIndex: c.chunkIndex,
        pageNumber: c.pageNumber,
        text: c.text,
        score: 0.01,
      }));
    }
    return nonZero.slice(0, topK);
  }
}

export const pdfRetriever: DocumentRetriever = new TfIdfRetriever();
