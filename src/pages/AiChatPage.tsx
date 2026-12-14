import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Copy,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { SidebarLayout } from '../components/SidebarLayout';
import { MarkdownView } from '../components/MarkdownView';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { sendAcademicChat } from '../services/api';
import {
  appendChatMessage,
  bumpProfileCounter,
  createChatSession,
  deleteChatSession,
  listChatSessions,
  listSessionMessages,
  logUsage,
} from '../services/firestoreService';
import type { ChatMessage, ChatSession } from '../types/study';

const STARTER_PROMPTS = [
  'Explain Big-O notation with simple examples for sorting algorithms.',
  'Break down the difference between TCP and UDP step by step.',
  'Explain how ACID properties work in relational databases.',
  'Explain cellular respiration stages in simple English.',
];

export function AiChatPage() {
  const { user, profile } = useAuth();
  const { notify } = useToast();

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ChatSession | null>(null);
  const [deleting, setDeleting] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);

  const loadSessions = useCallback(async () => {
    if (!user) return;
    setLoadingSessions(true);
    try {
      const list = await listChatSessions(user.uid, 'academic');
      setSessions(list);
      if (list.length > 0 && !activeSessionId) {
        setActiveSessionId(list[0].id);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not load chat history.');
    } finally {
      setLoadingSessions(false);
    }
  }, [user, activeSessionId, notify]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    if (!user || !activeSessionId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setLoadingMessages(true);
    listSessionMessages(activeSessionId, user.uid)
      .then((msgs) => {
        if (!cancelled) setMessages(msgs);
      })
      .catch((err) => {
        if (!cancelled) {
          notify('error', err instanceof Error ? err.message : 'Failed to load messages.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, activeSessionId, notify]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewChat = async () => {
    if (!user) return;
    try {
      const session = await createChatSession({
        uid: user.uid,
        title: 'New Academic Conversation',
        mode: 'academic',
      });
      setSessions((prev) => [session, ...prev]);
      setActiveSessionId(session.id);
      setMessages([]);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to start new conversation.');
    }
  };

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text || !user || sending) return;

    setSending(true);
    if (!promptOverride) setInput('');

    let sessionId = activeSessionId;
    let currentCount = messages.length;

    try {
      if (!sessionId) {
        const created = await createChatSession({
          uid: user.uid,
          title: text.slice(0, 60),
          mode: 'academic',
        });
        sessionId = created.id;
        setSessions((prev) => [created, ...prev]);
        setActiveSessionId(created.id);
        currentCount = 0;
      }

      const isFirstMessage = currentCount === 0;
      const userMsg = await appendChatMessage({
        sessionId,
        uid: user.uid,
        role: 'user',
        content: text,
        newTitle: isFirstMessage ? text.slice(0, 60) : undefined,
        nextCount: currentCount + 1,
      });

      setMessages((prev) => [...prev, userMsg]);

      const historyPayload = messages.slice(-10).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await sendAcademicChat({
        message: text,
        history: historyPayload,
      });

      const assistantMsg = await appendChatMessage({
        sessionId,
        uid: user.uid,
        role: 'assistant',
        content: res.reply,
        nextCount: currentCount + 2,
      });

      setMessages((prev) => [...prev, assistantMsg]);
      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                title: isFirstMessage ? text.slice(0, 60) : s.title,
                messageCount: currentCount + 2,
                lastMessagePreview: res.reply.slice(0, 140),
              }
            : s
        )
      );

      await bumpProfileCounter(user.uid, 'totalAiRequests', 1);
      await logUsage({
        uid: user.uid,
        userEmail: profile?.email,
        actionType: 'chat',
        detail: `Academic chat: ${text.slice(0, 80)}`,
        status: 'success',
        latencyMs: res.latencyMs,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reach AI study assistant.';
      notify('error', msg);
      if (user) {
        logUsage({
          uid: user.uid,
          userEmail: profile?.email,
          actionType: 'error',
          detail: `Academic chat error: ${msg.slice(0, 120)}`,
          status: 'error',
        }).catch(() => {});
      }
    } finally {
      setSending(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !user) return;
    setDeleting(true);
    try {
      await deleteChatSession(deleteTarget.id, user.uid);
      const remaining = sessions.filter((s) => s.id !== deleteTarget.id);
      setSessions(remaining);
      if (activeSessionId === deleteTarget.id) {
        setActiveSessionId(remaining.length > 0 ? remaining[0].id : null);
      }
      notify('success', 'Conversation deleted.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete conversation.');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const copyText = (content: string) => {
    navigator.clipboard.writeText(content);
    notify('success', 'Answer copied to clipboard.');
  };

  return (
    <SidebarLayout
      title="AI Academic Chatbot"
      breadcrumb="Study Tools / AI Chatbot"
      action={
        <button
          type="button"
          onClick={handleNewChat}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-blue-700 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Chat</span>
        </button>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-11rem)] min-h-[540px]">
        {/* Saved Conversations Panel */}
        <div className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Saved Conversations</h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {sessions.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {loadingSessions ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : sessions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 leading-relaxed">
                No conversations yet. Ask any academic question to begin.
              </div>
            ) : (
              sessions.map((s) => {
                const isActive = s.id === activeSessionId;
                return (
                  <div
                    key={s.id}
                    className={`group flex items-center justify-between gap-2 px-4 py-3 cursor-pointer transition-colors ${
                      isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                    onClick={() => setActiveSessionId(s.id)}
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium truncate ${
                          isActive ? 'text-blue-800' : 'text-slate-900'
                        }`}
                      >
                        {s.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {s.messageCount} messages
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete conversation ${s.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(s);
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Active Chat Thread */}
        <div className="lg:col-span-8 xl:col-span-9 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
            {loadingMessages ? (
              <div className="flex items-center justify-center h-full text-sm text-slate-500 gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                <span>Loading conversation...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="max-w-xl mx-auto py-8 text-center">
                <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto mb-4">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Ask any college subject question
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Get step-by-step explanations in simple English with clear headings, examples,
                  and follow-up context.
                </p>
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSend(prompt)}
                      className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50/50 hover:border-blue-200 text-xs text-slate-700 leading-relaxed transition-colors text-left"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-3xl rounded-xl px-4 py-3 ${
                      msg.role === 'user'
                        ? 'bg-blue-700 text-white text-sm leading-relaxed'
                        : 'bg-slate-50 border border-slate-200 text-slate-900 w-full'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <div>
                        <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-slate-200/80">
                          <span className="text-xs font-medium text-blue-700">
                            Scholara Tutor
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(msg.content)}
                            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </button>
                        </div>
                        <MarkdownView content={msg.content} />
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-2.5 text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 max-w-xs">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                <span>Preparing explanation...</span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-4 border-t border-slate-200 bg-white flex items-end gap-3"
          >
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Ask a question or follow up on the current topic..."
              className="flex-1 resize-none rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete conversation?"
        description={`This will permanently delete "${deleteTarget?.title}" and all its saved messages.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </SidebarLayout>
  );
}
