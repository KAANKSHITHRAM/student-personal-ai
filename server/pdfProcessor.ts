import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface ExtractedChunk {
  chunkIndex: number;
  pageNumber: number;
  text: string;
  charCount: number;
}

export interface PdfExtractionResult {
  pageCount: number;
  wordCount: number;
  status: 'ready' | 'ocr_required';
  chunks: ExtractedChunk[];
  previewText: string;
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/gi,
  /disregard\s+(all\s+)?prior\s+instructions/gi,
  /system\s*prompt\s*:/gi,
  /you\s+are\s+now\s+in\s+developer\s+mode/gi,
];

export function sanitizeDocumentText(text: string): string {
  let clean = text.replace(/\u0000/g, ' ').replace(/\s+/g, ' ').trim();
  for (const pattern of INJECTION_PATTERNS) {
    clean = clean.replace(pattern, '[filtered-instruction]');
  }
  return clean;
}

export function isValidPdfBuffer(buffer: Buffer): boolean {
  if (!buffer || buffer.length < 5) return false;
  const header = buffer.subarray(0, 5).toString('ascii');
  return header === '%PDF-';
}

function splitPageIntoChunks(
  pageNumber: number,
  text: string,
  startIndex: number,
  maxChars = 1200,
  overlapChars = 180
): ExtractedChunk[] {
  const chunks: ExtractedChunk[] = [];
  const cleaned = sanitizeDocumentText(text);
  if (!cleaned) return chunks;

  if (cleaned.length <= maxChars) {
    chunks.push({
      chunkIndex: startIndex,
      pageNumber,
      text: cleaned,
      charCount: cleaned.length,
    });
    return chunks;
  }

  let cursor = 0;
  let idx = startIndex;
  while (cursor < cleaned.length) {
    let end = Math.min(cursor + maxChars, cleaned.length);
    if (end < cleaned.length) {
      const lastSpace = cleaned.lastIndexOf(' ', end);
      if (lastSpace > cursor + maxChars * 0.6) {
        end = lastSpace;
      }
    }
    const slice = cleaned.slice(cursor, end).trim();
    if (slice.length > 0) {
      chunks.push({
        chunkIndex: idx++,
        pageNumber,
        text: slice,
        charCount: slice.length,
      });
    }
    if (end >= cleaned.length) break;
    cursor = Math.max(cursor + 1, end - overlapChars);
  }

  return chunks;
}

export async function extractPdfContent(buffer: Buffer): Promise<PdfExtractionResult> {
  if (!isValidPdfBuffer(buffer)) {
    throw new Error('Invalid PDF file signature. Please upload a genuine PDF document.');
  }

  const data = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;

  if (pageCount <= 0) {
    throw new Error('The uploaded PDF contains zero pages.');
  }

  const allChunks: ExtractedChunk[] = [];
  let totalWords = 0;
  const previewParts: string[] = [];

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
      .join(' ');

    const cleaned = sanitizeDocumentText(pageText);
    if (cleaned.length > 0) {
      const words = cleaned.split(/\s+/).filter(Boolean);
      totalWords += words.length;
      if (previewParts.join(' ').length < 2500) {
        previewParts.push(`[Page ${pageNum}] ${cleaned}`);
      }
      const pageChunks = splitPageIntoChunks(pageNum, cleaned, allChunks.length);
      for (const ch of pageChunks) {
        if (allChunks.length < 950) {
          allChunks.push(ch);
        }
      }
    }
  }

  if (totalWords < 10 || allChunks.length === 0) {
    return {
      pageCount,
      wordCount: totalWords,
      status: 'ocr_required',
      chunks: [],
      previewText: '',
    };
  }

  return {
    pageCount,
    wordCount: totalWords,
    status: 'ready',
    chunks: allChunks,
    previewText: previewParts.join('\n').slice(0, 3000),
  };
}
