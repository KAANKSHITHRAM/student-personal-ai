import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AccountStatus,
  ChatMessage,
  ChatSession,
  Citation,
  DocumentChunk,
  ExamAnswer,
  GeneratedNote,
  GradedQuestionResult,
  NoteType,
  PublicQuizQuestion,
  QuizAttempt,
  QuizSet,
  StudyDocument,
  UsageActionType,
  UsageLog,
  UserProfile,
  UserRole,
} from '../types/study';

const BOOTSTRAPPED_ADMIN_EMAIL = 'uttaradikaankshithramu@gmail.com';

function toDate(val: unknown): Date | undefined {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return undefined;
}

function generateId(prefix: string): string {
  const uuid = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return `${prefix}_${uuid}`;
}

// ---------------------------------------------------------
// User Profiles & Auth Sync
// ---------------------------------------------------------
export async function syncUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: data.uid,
        fullName: data.fullName,
        email: data.email,
        department: data.department || '',
        semester: data.semester || '',
        university: data.university || '',
        bio: data.bio || '',
        role: data.role as UserRole,
        status: data.status as AccountStatus,
        totalPdfs: Number(data.totalPdfs || 0),
        totalNotes: Number(data.totalNotes || 0),
        totalQuizzes: Number(data.totalQuizzes || 0),
        totalAiRequests: Number(data.totalAiRequests || 0),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    }

    const email = (user.email || '').toLowerCase();
    const role: UserRole = email === BOOTSTRAPPED_ADMIN_EMAIL ? 'admin' : 'student';
    const fullName = (user.displayName || email.split('@')[0] || 'Student').slice(0, 100);

    await setDoc(ref, {
      uid: user.uid,
      fullName,
      email,
      department: '',
      semester: '',
      university: '',
      bio: '',
      role,
      status: 'active',
      totalPdfs: 0,
      totalNotes: 0,
      totalQuizzes: 0,
      totalAiRequests: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const freshSnap = await getDoc(ref);
    const d = freshSnap.data()!;
    return {
      uid: d.uid,
      fullName: d.fullName,
      email: d.email,
      department: d.department || '',
      semester: d.semester || '',
      university: d.university || '',
      bio: d.bio || '',
      role: d.role as UserRole,
      status: d.status as AccountStatus,
      totalPdfs: 0,
      totalNotes: 0,
      totalQuizzes: 0,
      totalAiRequests: 0,
      createdAt: toDate(d.createdAt),
      updatedAt: toDate(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateStudentProfile(
  uid: string,
  updates: {
    fullName: string;
    department: string;
    semester: string;
    university: string;
    bio: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: updates.fullName.trim().slice(0, 100),
      department: updates.department.trim().slice(0, 100),
      semester: updates.semester.trim().slice(0, 40),
      university: updates.university.trim().slice(0, 120),
      bio: updates.bio.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function bumpProfileCounter(
  uid: string,
  field: 'totalPdfs' | 'totalNotes' | 'totalQuizzes' | 'totalAiRequests',
  delta = 1
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      [field]: increment(delta),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking counter update
  }
}

// ---------------------------------------------------------
// Usage & Activity Logs
// ---------------------------------------------------------
export async function logUsage(params: {
  uid: string;
  userEmail?: string;
  actionType: UsageActionType;
  detail: string;
  status: 'success' | 'error';
  latencyMs?: number;
}): Promise<void> {
  const id = generateId('log');
  const path = `usageLogs/${id}`;
  try {
    await setDoc(doc(db, 'usageLogs', id), {
      id,
      ownerId: params.uid,
      userEmail: (params.userEmail || '').slice(0, 150),
      actionType: params.actionType,
      detail: params.detail.slice(0, 300),
      status: params.status,
      ...(typeof params.latencyMs === 'number' ? { latencyMs: Math.max(0, Math.round(params.latencyMs)) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserLogs(uid: string, maxRows = 15): Promise<UsageLog[]> {
  const path = 'usageLogs';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        ownerId: data.ownerId,
        userEmail: data.userEmail,
        actionType: data.actionType,
        detail: data.detail,
        status: data.status,
        latencyMs: data.latencyMs,
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------
// Documents & PDF Chunks
// ---------------------------------------------------------
export async function saveExtractedDocument(params: {
  uid: string;
  fileName: string;
  fileSizeBytes: number;
  pageCount: number;
  wordCount: number;
  status: 'ready' | 'ocr_required';
  subject: string;
  summary: string;
  chunks: { chunkIndex: number; pageNumber: number; text: string; charCount: number }[];
}): Promise<StudyDocument> {
  const docId = generateId('doc');
  const docPath = `documents/${docId}`;
  try {
    await setDoc(doc(db, 'documents', docId), {
      id: docId,
      ownerId: params.uid,
      fileName: params.fileName.slice(0, 200),
      fileSizeBytes: params.fileSizeBytes,
      pageCount: params.pageCount,
      wordCount: params.wordCount,
      chunkCount: params.chunks.length,
      subject: params.subject.trim().slice(0, 100),
      status: params.status,
      summary: params.summary.slice(0, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Save chunks in Firestore batches (max 400 per batch)
    const BATCH_SIZE = 400;
    for (let i = 0; i < params.chunks.length; i += BATCH_SIZE) {
      const batch = writeBatch(db);
      const slice = params.chunks.slice(i, i + BATCH_SIZE);
      for (const ch of slice) {
        const chunkId = `chunk_${String(ch.chunkIndex).padStart(4, '0')}`;
        const chunkRef = doc(db, 'documents', docId, 'chunks', chunkId);
        batch.set(chunkRef, {
          docId,
          ownerId: params.uid,
          chunkIndex: ch.chunkIndex,
          pageNumber: ch.pageNumber,
          text: ch.text.slice(0, 8000),
          charCount: Math.min(8000, ch.charCount),
        });
      }
      await batch.commit();
    }

    await bumpProfileCounter(params.uid, 'totalPdfs', 1);

    return {
      id: docId,
      ownerId: params.uid,
      fileName: params.fileName,
      fileSizeBytes: params.fileSizeBytes,
      pageCount: params.pageCount,
      wordCount: params.wordCount,
      chunkCount: params.chunks.length,
      subject: params.subject,
      status: params.status,
      summary: params.summary,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function listUserDocuments(uid: string): Promise<StudyDocument[]> {
  const path = 'documents';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        ownerId: data.ownerId,
        fileName: data.fileName,
        fileSizeBytes: data.fileSizeBytes,
        pageCount: data.pageCount,
        wordCount: data.wordCount,
        chunkCount: data.chunkCount,
        subject: data.subject || '',
        status: data.status,
        summary: data.summary || '',
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getDocumentChunks(docId: string, uid: string): Promise<DocumentChunk[]> {
  const path = `documents/${docId}/chunks`;
  try {
    const q = query(
      collection(db, 'documents', docId, 'chunks'),
      where('ownerId', '==', uid),
      orderBy('chunkIndex', 'asc'),
      limit(950)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        docId: data.docId,
        ownerId: data.ownerId,
        chunkIndex: data.chunkIndex,
        pageNumber: data.pageNumber,
        text: data.text,
        charCount: data.charCount,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteUserDocument(docId: string, uid: string): Promise<void> {
  const path = `documents/${docId}`;
  try {
    const chunksQ = query(
      collection(db, 'documents', docId, 'chunks'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const chunkSnap = await getDocs(chunksQ);
    if (!chunkSnap.empty) {
      const batch = writeBatch(db);
      chunkSnap.docs.forEach((c) => batch.delete(c.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'documents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------
// Chat Sessions & Messages
// ---------------------------------------------------------
export async function createChatSession(params: {
  uid: string;
  title: string;
  mode: 'academic' | 'pdf_rag';
  docId?: string;
  docName?: string;
}): Promise<ChatSession> {
  const id = generateId('chat');
  const path = `chatSessions/${id}`;
  try {
    await setDoc(doc(db, 'chatSessions', id), {
      id,
      ownerId: params.uid,
      title: params.title.slice(0, 160),
      mode: params.mode,
      docId: (params.docId || '').slice(0, 128),
      docName: (params.docName || '').slice(0, 200),
      messageCount: 0,
      lastMessagePreview: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      ownerId: params.uid,
      title: params.title,
      mode: params.mode,
      docId: params.docId || '',
      docName: params.docName || '',
      messageCount: 0,
      lastMessagePreview: '',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listChatSessions(
  uid: string,
  mode: 'academic' | 'pdf_rag'
): Promise<ChatSession[]> {
  const path = 'chatSessions';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      where('mode', '==', mode),
      orderBy('updatedAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        ownerId: data.ownerId,
        title: data.title,
        mode: data.mode,
        docId: data.docId || '',
        docName: data.docName || '',
        messageCount: data.messageCount || 0,
        lastMessagePreview: data.lastMessagePreview || '',
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listSessionMessages(
  sessionId: string,
  uid: string
): Promise<ChatMessage[]> {
  const path = `chatSessions/${sessionId}/messages`;
  try {
    const q = query(
      collection(db, 'chatSessions', sessionId, 'messages'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        sessionId: data.sessionId,
        ownerId: data.ownerId,
        role: data.role,
        content: data.content,
        citations: data.citations || [],
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function appendChatMessage(params: {
  sessionId: string;
  uid: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  newTitle?: string;
  nextCount: number;
}): Promise<ChatMessage> {
  const msgId = generateId('msg');
  const path = `chatSessions/${params.sessionId}/messages/${msgId}`;
  try {
    const cleanCitations = (params.citations || []).slice(0, 10).map((c) => ({
      docName: c.docName.slice(0, 180),
      pageNumber: c.pageNumber,
      snippet: c.snippet.slice(0, 220),
    }));

    await setDoc(doc(db, 'chatSessions', params.sessionId, 'messages', msgId), {
      sessionId: params.sessionId,
      ownerId: params.uid,
      role: params.role,
      content: params.content.slice(0, 24000),
      ...(cleanCitations.length > 0 ? { citations: cleanCitations } : {}),
      createdAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'chatSessions', params.sessionId), {
      ...(params.newTitle ? { title: params.newTitle.slice(0, 160) } : {}),
      messageCount: params.nextCount,
      lastMessagePreview: params.content.slice(0, 280),
      updatedAt: serverTimestamp(),
    });

    return {
      id: msgId,
      sessionId: params.sessionId,
      ownerId: params.uid,
      role: params.role,
      content: params.content,
      citations: cleanCitations,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteChatSession(sessionId: string, uid: string): Promise<void> {
  const path = `chatSessions/${sessionId}`;
  try {
    const msgQ = query(
      collection(db, 'chatSessions', sessionId, 'messages'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(msgQ);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'chatSessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------
// Generated Notes
// ---------------------------------------------------------
export async function saveGeneratedNote(params: {
  uid: string;
  docId?: string;
  docName?: string;
  subject: string;
  topic: string;
  noteType: NoteType;
  content: string;
}): Promise<GeneratedNote> {
  const id = generateId('note');
  const path = `generatedNotes/${id}`;
  try {
    await setDoc(doc(db, 'generatedNotes', id), {
      id,
      ownerId: params.uid,
      docId: (params.docId || '').slice(0, 128),
      docName: (params.docName || '').slice(0, 200),
      subject: params.subject.trim().slice(0, 120),
      topic: params.topic.trim().slice(0, 200),
      noteType: params.noteType,
      content: params.content.slice(0, 40000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await bumpProfileCounter(params.uid, 'totalNotes', 1);
    return {
      id,
      ownerId: params.uid,
      docId: params.docId,
      docName: params.docName,
      subject: params.subject,
      topic: params.topic,
      noteType: params.noteType,
      content: params.content,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserNotes(uid: string): Promise<GeneratedNote[]> {
  const path = 'generatedNotes';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        ownerId: data.ownerId,
        docId: data.docId || '',
        docName: data.docName || '',
        subject: data.subject,
        topic: data.topic,
        noteType: data.noteType,
        content: data.content,
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteGeneratedNote(noteId: string): Promise<void> {
  const path = `generatedNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'generatedNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------
// Quizzes & Quiz Attempts
// ---------------------------------------------------------
export async function saveQuizSet(params: {
  id: string;
  uid: string;
  subject: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  questions: PublicQuizQuestion[];
  answerKeyToken: string;
}): Promise<QuizSet> {
  const path = `quizzes/${params.id}`;
  try {
    await setDoc(doc(db, 'quizzes', params.id), {
      id: params.id,
      ownerId: params.uid,
      subject: params.subject.slice(0, 120),
      topic: params.topic.slice(0, 200),
      difficulty: params.difficulty,
      questionCount: params.questions.length,
      questions: params.questions,
      answerKeyToken: params.answerKeyToken,
      createdAt: serverTimestamp(),
    });
    return {
      id: params.id,
      ownerId: params.uid,
      subject: params.subject,
      topic: params.topic,
      difficulty: params.difficulty,
      questionCount: params.questions.length,
      questions: params.questions,
      answerKeyToken: params.answerKeyToken,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserQuizzes(uid: string): Promise<QuizSet[]> {
  const path = 'quizzes';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        ownerId: data.ownerId,
        subject: data.subject,
        topic: data.topic,
        difficulty: data.difficulty,
        questionCount: data.questionCount,
        questions: data.questions,
        answerKeyToken: data.answerKeyToken,
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveQuizAttempt(params: {
  uid: string;
  quizId: string;
  subject: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  score: number;
  totalQuestions: number;
  percentage: number;
  breakdown: GradedQuestionResult[];
}): Promise<QuizAttempt> {
  const id = generateId('attempt');
  const path = `quizAttempts/${id}`;
  try {
    await setDoc(doc(db, 'quizAttempts', id), {
      id,
      ownerId: params.uid,
      quizId: params.quizId,
      subject: params.subject,
      topic: params.topic,
      difficulty: params.difficulty,
      score: params.score,
      totalQuestions: params.totalQuestions,
      percentage: params.percentage,
      breakdown: params.breakdown,
      completedAt: serverTimestamp(),
    });
    await bumpProfileCounter(params.uid, 'totalQuizzes', 1);
    return {
      id,
      ownerId: params.uid,
      quizId: params.quizId,
      subject: params.subject,
      topic: params.topic,
      difficulty: params.difficulty,
      score: params.score,
      totalQuestions: params.totalQuestions,
      percentage: params.percentage,
      breakdown: params.breakdown,
      completedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserQuizAttempts(uid: string): Promise<QuizAttempt[]> {
  const path = 'quizAttempts';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('completedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        ownerId: data.ownerId,
        quizId: data.quizId,
        subject: data.subject,
        topic: data.topic,
        difficulty: data.difficulty,
        score: data.score,
        totalQuestions: data.totalQuestions,
        percentage: data.percentage,
        breakdown: data.breakdown,
        completedAt: toDate(data.completedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------
// Exam Answers
// ---------------------------------------------------------
export async function saveExamAnswer(params: {
  uid: string;
  subject: string;
  question: string;
  marks: number;
  language: string;
  content: string;
}): Promise<ExamAnswer> {
  const id = generateId('exam');
  const path = `examAnswers/${id}`;
  try {
    await setDoc(doc(db, 'examAnswers', id), {
      id,
      ownerId: params.uid,
      subject: params.subject.trim().slice(0, 120),
      question: params.question.trim().slice(0, 1000),
      marks: params.marks,
      language: params.language.trim().slice(0, 60),
      content: params.content.slice(0, 40000),
      createdAt: serverTimestamp(),
    });
    return {
      id,
      ownerId: params.uid,
      subject: params.subject,
      question: params.question,
      marks: params.marks,
      language: params.language,
      content: params.content,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserExamAnswers(uid: string): Promise<ExamAnswer[]> {
  const path = 'examAnswers';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        ownerId: data.ownerId,
        subject: data.subject,
        question: data.question,
        marks: data.marks,
        language: data.language,
        content: data.content,
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteExamAnswer(answerId: string): Promise<void> {
  const path = `examAnswers/${answerId}`;
  try {
    await deleteDoc(doc(db, 'examAnswers', answerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------
// Administrator Queries
// ---------------------------------------------------------
export async function adminListAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: data.uid,
        fullName: data.fullName,
        email: data.email,
        department: data.department || '',
        semester: data.semester || '',
        university: data.university || '',
        bio: data.bio || '',
        role: data.role as UserRole,
        status: data.status as AccountStatus,
        totalPdfs: Number(data.totalPdfs || 0),
        totalNotes: Number(data.totalNotes || 0),
        totalQuizzes: Number(data.totalQuizzes || 0),
        totalAiRequests: Number(data.totalAiRequests || 0),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUserAccess(
  targetUid: string,
  updates: { status?: AccountStatus; role?: UserRole }
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminListRecentLogs(): Promise<UsageLog[]> {
  const path = 'usageLogs';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        ownerId: data.ownerId,
        userEmail: data.userEmail,
        actionType: data.actionType,
        detail: data.detail,
        status: data.status,
        latencyMs: data.latencyMs,
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
