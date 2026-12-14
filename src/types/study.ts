export type UserRole = 'student' | 'admin';
export type AccountStatus = 'active' | 'suspended';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  department?: string;
  semester?: string;
  university?: string;
  bio?: string;
  role: UserRole;
  status: AccountStatus;
  totalPdfs: number;
  totalNotes: number;
  totalQuizzes: number;
  totalAiRequests: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface StudyDocument {
  id: string;
  ownerId: string;
  fileName: string;
  fileSizeBytes: number;
  pageCount: number;
  wordCount: number;
  chunkCount: number;
  subject?: string;
  status: 'ready' | 'ocr_required';
  summary?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DocumentChunk {
  docId: string;
  ownerId: string;
  chunkIndex: number;
  pageNumber: number;
  text: string;
  charCount: number;
}

export interface Citation {
  docName: string;
  pageNumber: number;
  snippet: string;
  score?: number;
}

export interface ChatSession {
  id: string;
  ownerId: string;
  title: string;
  mode: 'academic' | 'pdf_rag';
  docId?: string;
  docName?: string;
  messageCount: number;
  lastMessagePreview?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  createdAt?: Date;
}

export type NoteType =
  | 'short'
  | 'detailed'
  | 'unit_wise'
  | 'definitions'
  | 'concepts'
  | 'important_questions'
  | 'revision'
  | 'exam_prep';

export interface GeneratedNote {
  id: string;
  ownerId: string;
  docId?: string;
  docName?: string;
  subject: string;
  topic: string;
  noteType: NoteType;
  content: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PublicQuizQuestion {
  id: string;
  question: string;
  options: string[];
}

export interface QuizSet {
  id: string;
  ownerId: string;
  subject: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  questionCount: number;
  questions: PublicQuizQuestion[];
  answerKeyToken: string;
  createdAt?: Date;
}

export interface GradedQuestionResult {
  id: string;
  question: string;
  options: string[];
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
}

export interface QuizAttempt {
  id: string;
  ownerId: string;
  quizId: string;
  subject: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  score: number;
  totalQuestions: number;
  percentage: number;
  breakdown: GradedQuestionResult[];
  completedAt?: Date;
}

export interface ExamAnswer {
  id: string;
  ownerId: string;
  subject: string;
  question: string;
  marks: number;
  language: string;
  content: string;
  createdAt?: Date;
}

export type UsageActionType =
  | 'chat'
  | 'pdf_upload'
  | 'pdf_chat'
  | 'notes'
  | 'mcq'
  | 'quiz'
  | 'exam_answer'
  | 'error';

export interface UsageLog {
  id: string;
  ownerId: string;
  userEmail?: string;
  actionType: UsageActionType;
  detail: string;
  status: 'success' | 'error';
  latencyMs?: number;
  createdAt?: Date;
}
