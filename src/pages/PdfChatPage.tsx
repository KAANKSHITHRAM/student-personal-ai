import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, FileSearch, Loader2, Plus, Send, Trash2 } from 'lucide-react';
import { SidebarLayout } from '../components/SidebarLayout';
import { MarkdownView } from '../components/MarkdownView';
import { EmptyState } from '../components/EmptyState';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { sendPdfRagChat } from '../services/api';
import {
  appendChatMessage,
  bumpProfileCounter,
  createChatSession,
  deleteChatSession,
  getDocumentChunks,
  listChatSessions,
  listSessionMessages,
  listUserDocuments,
  logUsage,
} from '../services/firestoreService';
import type { ChatMessage, ChatSession, DocumentChunk, StudyDocument } from '../types/study';

export function PdfChatPage() {
  const { user, profile } = useAuth();
  const { notify } = useToast();
  const [searchParams] = useSearchParams();

  const [docs, setDocs] = useState<StudyDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [chunks, setChunks] = useState<DocumentChunk[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [loadingChunks, setLoadingChunks] = useState(false);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ChatSession | null>(null);

  const endRef = useRef<HTMLDivElement>(null);

  const loadInitial = useCallback(async () => {
    if (!user) return;
    setLoadingDocs(true);
    try {
      const [userDocs, ragSessions] = await Promise.all([
        listUserDocuments(user.uid),
        listChatSessions(user.uid, 'pdf_rag'),
      ]);
      const readyDocs = userDocs.filter((d) => d.status === 'ready');
      setDocs(readyDocs);
      setSessions(ragSessions);

      const paramDocId = searchParams.get('docId');
      if (paramDocId && readyDocs.some((d) => d.id === paramDocId)) {
        setSelectedDocId(paramDocId);
        const matchingSession = ragSessions.find((s) => s.docId === paramDocId);
        if (matchingSession) setActiveSessionId(matchingSession.id);
      } else if (readyDocs.length > 0) {
        setSelectedDocId(readyDocs[0].id);
        const matchingSession = ragSessions.find((s) => s.docId === readyDocs[0].id);
        if (matchingSession) setActiveSessionId(matchingSession.id);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load PDFs.');
    } finally {
      setLoadingDocs(false);
    }
  }, [user, searchParams, notify]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!user || !selectedDocId) {
      setChunks([]);
      return;
    }
    let cancelled = false;
    setLoadingChunks(true);
    getDocumentChunks(selectedDocId, user.uid)
      .then((res) => {
        if (!cancelled) setChunks(res);
      })
      .catch((err) => {
        if (!cancelled) {
          notify('error', err instanceof Error ? err.message : 'Unable to load PDF passages.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingChunks(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, selectedDocId, notify]);

  useEffect(() => {
    if (!user || !activeSessionId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    listSessionMessages(activeSessionId, user.uid)
      .then((msgs) => {
        if (!cancelled) setMessages(msgs);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, activeSessionId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const activeDoc = docs.find((d) => d.id === selectedDocId);
  const docSessions = sessions.filter((s) => !selectedDocId || s.docId === selectedDocId);

  const handleNewPdfChat = async () => {
    if (!user || !activeDoc) return;
    try {
      const s = await createChatSession({
        uid: user.uid,
        title: `PDF: ${activeDoc.fileName.slice(0, 45)}`,
        mode: 'pdf_rag',
        docId: activeDoc.id,
        docName: activeDoc.fileName,
      });
      setSessions((prev) => [s, ...prev]);
      setActiveSessionId(s.id);
      setMessages([]);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not create PDF chat session.');
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || !user || !activeDoc || sending) return;
    if (chunks.length === 0) {
      notify('error', 'No text passages indexed for this document.');
      return;
    }

    setSending(true);
    setQuestion('');
    let sessionId = activeSessionId;
    let count = messages.length;

    try {
      if (!sessionId || sessions.find((s) => s.id === sessionId)?.docId !== activeDoc.id) {
        const created = await createChatSession({
          uid: user.uid,
          title: q.slice(0, 60),
          mode: 'pdf_rag',
          docId: activeDoc.id,
          docName: activeDoc.fileName,
        });
        sessionId = created.id;
        setSessions((prev) => [created, ...prev]);
        setActiveSessionId(created.id);
        count = 0;
      }

      const userMsg = await appendChatMessage({
        sessionId,
        uid: user.uid,
        role: 'user',
        content: q,
        newTitle: count === 0 ? q.slice(0, 60) : undefined,
        nextCount: count + 1,
      });
      setMessages((prev) => [...prev, userMsg]);

      const res = await sendPdfRagChat({
        question: q,
        docName: activeDoc.fileName,
        chunks: chunks.map((c) => ({
          chunkIndex: c.chunkIndex,
          pageNumber: c.pageNumber,
          text: c.text,
        })),
        history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      });

      const assistantMsg = await appendChatMessage({
        sessionId,
        uid: user.uid,
        role: 'assistant',
        content: res.answer,
        citations: res.citations,
        nextCount: count + 2,
      });

      setMessages((prev) => [...prev, assistantMsg]);
      await bumpProfileCounter(user.uid, 'totalAiRequests', 1);
      await logUsage({
        uid: user.uid,
        userEmail: profile?.email,
        actionType: 'pdf_chat',
        detail: `PDF RAG query on ${activeDoc.fileName}`,
        status: 'success',
        latencyMs: res.latencyMs,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF query failed.';
      notify('error', msg);
    } finally {
      setSending(false);
    }
  };

  const handleDeleteSession = async () => {
    if (!deleteTarget || !user) return;
    try {
      await deleteChatSession(deleteTarget.id, user.uid);
      setSessions((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      if (activeSessionId === deleteTarget.id) setActiveSessionId(null);
      notify('success', 'PDF conversation deleted.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete session.');
    } finally {
      setDeleteTarget(null);
    }
  };

  if (loadingDocs) {
    return (
      <SidebarLayout title="Chat with PDF (RAG)" breadcrumb="Study Tools / Chat with PDF">
        <div className="bg-white border border-slate-200 rounded-xl p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
          <span>Loading your PDF documents...</span>
        </div>
      </SidebarLayout>
    );
  }

  if (docs.length === 0) {
    return (
      <SidebarLayout title="Chat with PDF (RAG)" breadcrumb="Study Tools / Chat with PDF">
        <EmptyState
          title="No searchable PDFs available"
          description="Upload a text-based PDF in your library first so you can ask grounded questions with page citations."
          action={
            <Link
              to="/documents"
              className="px-4 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors"
            >
              Upload a PDF
            </Link>
          }
        />
      </SidebarLayout>
    );
  }

  return (
    <SidebarLayout
      title="Chat with PDF (RAG)"
      breadcrumb="Study Tools / Chat with PDF"
      action={
        <button
          type="button"
          onClick={handleNewPdfChat}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-blue-700 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New PDF Chat</span>
        </button>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-11rem)] min-h-[560px]">
        {/* Document Selector & History */}
        <div className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-2">
            <label htmlFor="rag-doc-select" className="block text-xs font-medium text-slate-700">
              Selected Study PDF
            </label>
            <select
              id="rag-doc-select"
              value={selectedDocId}
              onChange={(e) => {
                setSelectedDocId(e.target.value);
                const match = sessions.find((s) => s.docId === e.target.value);
                setActiveSessionId(match ? match.id : null);
              }}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
            >
              {docs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fileName} ({d.pageCount}p)
                </option>
              ))}
            </select>
            {activeDoc && (
              <p className="text-xs text-slate-500 tabular-nums">
                {loadingChunks
                  ? 'Loading passages...'
                  : `${chunks.length} passages indexed across ${activeDoc.pageCount} pages`}
              </p>
            )}
          </div>

          <div className="px-4 py-2.5 border-b border-slate-100 text-xs font-medium text-slate-500">
            Document Conversations
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {docSessions.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 text-center">
                Ask a question about this PDF to create a conversation thread.
              </p>
            ) : (
              docSessions.map((s) => (
                <div
                  key={s.id}
                  onClick={() => setActiveSessionId(s.id)}
                  className={`flex items-center justify-between gap-2 px-4 py-3 cursor-pointer ${
                    s.id === activeSessionId ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-medium text-slate-800 truncate">{s.title}</p>
                  <button
                    type="button"
                    aria-label="Delete PDF chat session"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(s);
                    }}
                    className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* RAG Chat Viewport */}
        <div className="lg:col-span-8 xl:col-span-9 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
            {messages.length === 0 ? (
              <div className="max-w-lg mx-auto py-10 text-center">
                <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto mb-4">
                  <FileSearch className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Grounded Q&A: {activeDoc?.fileName}
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  TF-IDF retrieves the most relevant passages from your PDF and cites exact page
                  numbers. If information is missing from the PDF, Scholara states that clearly.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-3xl rounded-xl px-4 py-3 ${
                      msg.role === 'user'
                        ? 'bg-blue-700 text-white text-sm'
                        : 'bg-slate-50 border border-slate-200 text-slate-900 w-full'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <div>
                        <MarkdownView content={msg.content} />
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-slate-200">
                            <p className="text-xs font-medium text-slate-700 mb-2 flex items-center gap-1.5">
                              <BookOpen className="w-3.5 h-3.5 text-blue-700" />
                              <span>Source Citations</span>
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {msg.citations.map((cit, idx) => (
                                <div
                                  key={idx}
                                  className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs"
                                >
                                  <p className="font-medium text-blue-700 tabular-nums">
                                    {cit.docName} · Page {cit.pageNumber}
                                  </p>
                                  <p className="mt-1 text-slate-600 line-clamp-2">{cit.snippet}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                <span>Searching PDF passages and synthesizing answer...</span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={handleAsk}
            className="p-4 border-t border-slate-200 bg-white flex items-end gap-3"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`Ask a question grounded in ${activeDoc?.fileName || 'this PDF'}...`}
              className="flex-1 rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || loadingChunks || !question.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:bg-slate-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Ask PDF</span>
            </button>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete PDF conversation?"
        description="This removes the selected PDF chat history permanently."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteSession}
        onCancel={() => setDeleteTarget(null)}
      />
    </SidebarLayout>
  );
}
