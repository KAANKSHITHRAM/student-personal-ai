import { useCallback, useEffect, useState } from 'react';
import { Copy, Loader2, PenTool, Trash2 } from 'lucide-react';
import { SidebarLayout } from '../components/SidebarLayout';
import { MarkdownView } from '../components/MarkdownView';
import { EmptyState } from '../components/EmptyState';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { generateExamAnswer } from '../services/api';
import {
  bumpProfileCounter,
  deleteExamAnswer,
  listUserExamAnswers,
  logUsage,
  saveExamAnswer,
} from '../services/firestoreService';
import type { ExamAnswer } from '../types/study';

const MARK_PRESETS = [2, 5, 8, 10];

export function ExamAnswerPage() {
  const { user, profile } = useAuth();
  const { notify } = useToast();

  const [answers, setAnswers] = useState<ExamAnswer[]>([]);
  const [activeAnswer, setActiveAnswer] = useState<ExamAnswer | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const [subject, setSubject] = useState('');
  const [question, setQuestion] = useState('');
  const [marks, setMarks] = useState<number>(5);
  const [language, setLanguage] = useState('Simple English');
  const [deleteTarget, setDeleteTarget] = useState<ExamAnswer | null>(null);

  const loadAnswers = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const list = await listUserExamAnswers(user.uid);
      setAnswers(list);
      if (list.length > 0 && !activeAnswer) {
        setActiveAnswer(list[0]);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load saved exam answers.');
    } finally {
      setLoading(false);
    }
  }, [user, activeAnswer, notify]);

  useEffect(() => {
    loadAnswers();
  }, [loadAnswers]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || generating) return;
    if (!subject.trim() || !question.trim()) {
      notify('error', 'Please enter both Subject and Exam Question.');
      return;
    }

    setGenerating(true);
    try {
      const res = await generateExamAnswer({
        subject: subject.trim(),
        question: question.trim(),
        marks,
        language: language.trim() || 'Simple English',
      });

      const saved = await saveExamAnswer({
        uid: user.uid,
        subject: subject.trim(),
        question: question.trim(),
        marks: res.marks,
        language: language.trim() || 'Simple English',
        content: res.content,
      });

      setAnswers((prev) => [saved, ...prev]);
      setActiveAnswer(saved);
      await bumpProfileCounter(user.uid, 'totalAiRequests', 1);
      await logUsage({
        uid: user.uid,
        userEmail: profile?.email,
        actionType: 'exam_answer',
        detail: `Generated ${res.marks}-mark answer: ${question.trim().slice(0, 60)}`,
        status: 'success',
        latencyMs: res.latencyMs,
      });
      notify('success', `${res.marks}-mark exam answer generated and saved.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to generate exam answer.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteExamAnswer(deleteTarget.id);
      const remaining = answers.filter((a) => a.id !== deleteTarget.id);
      setAnswers(remaining);
      if (activeAnswer?.id === deleteTarget.id) {
        setActiveAnswer(remaining[0] || null);
      }
      notify('success', 'Exam answer deleted.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete exam answer.');
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <SidebarLayout title="Exam Answer Generator" breadcrumb="Study Tools / Exam Answers">
      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">
            Generate Mark-Tailored University Exam Answers
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Automatically adapts structure and depth for 2-mark definitions, 5-mark explanations, or 8–10+ mark long answers with text diagrams.
          </p>

          <form onSubmit={handleGenerate} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4">
              <label htmlFor="exam-subject" className="block text-xs font-medium text-slate-700 mb-1.5">
                Subject
              </label>
              <input
                id="exam-subject"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Database Management Systems"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Marks Weightage
              </label>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {MARK_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMarks(m)}
                      className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors ${
                        marks === m
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m}M
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={1}
                  max={100}
                  aria-label="Custom marks"
                  value={marks}
                  onChange={(e) => setMarks(Math.max(1, Math.min(100, Number(e.target.value) || 2)))}
                  className="w-20 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900"
                />
              </div>
            </div>

            <div className="md:col-span-4">
              <label htmlFor="exam-lang" className="block text-xs font-medium text-slate-700 mb-1.5">
                Answer Language / Style
              </label>
              <input
                id="exam-lang"
                type="text"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="Simple English"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-12">
              <label htmlFor="exam-question" className="block text-xs font-medium text-slate-700 mb-1.5">
                Examination Question
              </label>
              <textarea
                id="exam-question"
                rows={2}
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g., Explain BCNF and how it differs from 3NF with an example."
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-12 flex justify-end">
              <button
                type="submit"
                disabled={generating}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:bg-blue-400 transition-colors whitespace-nowrap shrink-0"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Drafting Exam Answer...</span>
                  </>
                ) : (
                  <>
                    <PenTool className="w-4 h-4" />
                    <span>Generate {marks}-Mark Answer</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Loading saved exam answers...
          </div>
        ) : answers.length === 0 ? (
          <EmptyState
            title="No exam answers saved yet"
            description="Enter an exam question and select the mark weightage above to generate an exam-ready model answer."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Saved Answers</h3>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {answers.length}
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {answers.map((ans) => (
                  <div
                    key={ans.id}
                    onClick={() => setActiveAnswer(ans)}
                    className={`p-4 cursor-pointer flex items-start justify-between gap-3 ${
                      activeAnswer?.id === ans.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 line-clamp-2">
                        {ans.question}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {ans.subject} · {ans.marks} Marks · {ans.language}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete exam answer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(ans);
                      }}
                      className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
              {activeAnswer && (
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 mb-5 border-b border-slate-200">
                    <div>
                      <p className="text-xs font-medium text-blue-700 tabular-nums">
                        {activeAnswer.subject} · {activeAnswer.marks} Marks · {activeAnswer.language}
                      </p>
                      <h3 className="text-lg font-semibold text-slate-900 mt-1">
                        {activeAnswer.question}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(activeAnswer.content);
                        notify('success', 'Exam answer copied to clipboard.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Answer</span>
                    </button>
                  </div>
                  <MarkdownView content={activeAnswer.content} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete saved exam answer?"
        description="This action permanently removes the selected exam answer."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </SidebarLayout>
  );
}
