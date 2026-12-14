import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  FileSearch,
  FileText,
  ListChecks,
  MessageSquare,
  PenTool,
  Upload,
} from 'lucide-react';
import { SidebarLayout } from '../components/SidebarLayout';
import { useAuth } from '../context/AuthContext';
import {
  listUserDocuments,
  listUserLogs,
  listUserNotes,
  listUserQuizAttempts,
} from '../services/firestoreService';
import type { QuizAttempt, StudyDocument, UsageLog } from '../types/study';

const SHORTCUTS = [
  {
    to: '/chat',
    title: 'AI Academic Chatbot',
    desc: 'Ask subject questions with step-by-step explanations.',
    icon: MessageSquare,
  },
  {
    to: '/documents',
    title: 'Upload Study PDF',
    desc: 'Index lecture slides or textbook chapters.',
    icon: Upload,
  },
  {
    to: '/pdf-chat',
    title: 'Chat with PDF',
    desc: 'Get page-cited answers directly from your files.',
    icon: FileSearch,
  },
  {
    to: '/notes',
    title: 'Notes Generator',
    desc: 'Create unit-wise, short, or revision notes.',
    icon: BookOpen,
  },
  {
    to: '/mcq',
    title: 'MCQ Generator',
    desc: 'Generate practice MCQs from topics or PDFs.',
    icon: ListChecks,
  },
  {
    to: '/quiz',
    title: 'Online Quiz',
    desc: 'Attempt quizzes with backend-verified scoring.',
    icon: ClipboardCheck,
  },
  {
    to: '/exam-answers',
    title: 'Exam Answer Generator',
    desc: 'Draft 2, 5, 8, or 10-mark structured answers.',
    icon: PenTool,
  },
];

export function StudentDashboardPage() {
  const { user, profile } = useAuth();
  const [docsCount, setDocsCount] = useState(0);
  const [notesCount, setNotesCount] = useState(0);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [recentDocs, setRecentDocs] = useState<StudyDocument[]>([]);
  const [logs, setLogs] = useState<UsageLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoading(true);

    Promise.all([
      listUserDocuments(user.uid),
      listUserNotes(user.uid),
      listUserQuizAttempts(user.uid),
      listUserLogs(user.uid, 10),
    ])
      .then(([docs, notes, quizAttempts, userLogs]) => {
        if (cancelled) return;
        setDocsCount(docs.length);
        setRecentDocs(docs.slice(0, 4));
        setNotesCount(notes.length);
        setAttempts(quizAttempts);
        setLogs(userLogs);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const avgQuizScore =
    attempts.length > 0
      ? Math.round(attempts.reduce((acc, a) => acc + a.percentage, 0) / attempts.length)
      : 0;

  return (
    <SidebarLayout
      title={`Welcome back, ${profile?.fullName || 'Student'}`}
      breadcrumb="Workspace / Overview"
      action={
        <Link
          to="/documents"
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-blue-700 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Upload className="w-4 h-4" />
          <span>Upload PDF</span>
        </Link>
      }
    >
      <div className="space-y-8">
        {/* Student Summary Header */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-blue-700">
              {profile?.role === 'admin' ? 'Administrator & Student Account' : 'Student Workspace'}
              {profile?.department ? ` · ${profile.department}` : ''}
              {profile?.semester ? ` · ${profile.semester}` : ''}
            </p>
            <h2 className="text-lg font-semibold text-slate-900 mt-1">
              {profile?.university || 'Personal Academic Study Hub'}
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Signed in as {profile?.email}
            </p>
          </div>
          <Link
            to="/profile"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            <span>Edit Student Profile</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </section>

        {/* 4-Column KPI Row */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Uploaded PDFs</p>
            <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900">
              {loading ? '—' : docsCount}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Generated Notes</p>
            <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900">
              {loading ? '—' : notesCount}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Completed Quizzes</p>
            <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900">
              {loading ? '—' : attempts.length}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Average Quiz Score</p>
            <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900">
              {loading ? '—' : `${avgQuizScore}%`}
            </p>
          </div>
        </section>

        {/* Quick Shortcuts */}
        <section>
          <h2 className="text-base font-semibold text-slate-900 mb-4">Study Tool Shortcuts</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {SHORTCUTS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-300 transition-colors flex flex-col justify-between"
                >
                  <div>
                    <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center mb-3">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-blue-700">
                    <span>Open</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Recent Activity & Recent PDFs */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Recent Study Activity</h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">{logs.length}</span>
            </div>
            {logs.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                Your recent chats, PDF uploads, notes, and quiz completions will appear here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <div key={log.id} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm text-slate-800 truncate">{log.detail}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {log.actionType.replace('_', ' ')} ·{' '}
                        {log.createdAt ? log.createdAt.toLocaleString() : 'Just now'}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        log.status === 'success' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {log.status === 'success' ? 'Completed' : 'Error'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Recent PDFs</h2>
              <Link to="/documents" className="text-xs font-medium text-blue-700 hover:underline">
                View all
              </Link>
            </div>
            {recentDocs.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                No PDFs uploaded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentDocs.map((d) => (
                  <Link
                    key={d.id}
                    to={`/pdf-chat?docId=${d.id}`}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{d.fileName}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {d.pageCount} pages · {d.subject || 'General'}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </SidebarLayout>
  );
}
