import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Loader2,
  XCircle,
} from 'lucide-react';
import { SidebarLayout } from '../components/SidebarLayout';
import { EmptyState } from '../components/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { submitQuizAnswers } from '../services/api';
import {
  listUserQuizAttempts,
  listUserQuizzes,
  logUsage,
  saveQuizAttempt,
} from '../services/firestoreService';
import type { QuizAttempt, QuizSet } from '../types/study';

export function QuizPage() {
  const { user, profile } = useAuth();
  const { notify } = useToast();
  const [searchParams] = useSearchParams();

  const [quizzes, setQuizzes] = useState<QuizSet[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeQuiz, setActiveQuiz] = useState<QuizSet | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [activeAttempt, setActiveAttempt] = useState<QuizAttempt | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [userQuizzes, userAttempts] = await Promise.all([
        listUserQuizzes(user.uid),
        listUserQuizAttempts(user.uid),
      ]);
      setQuizzes(userQuizzes);
      setAttempts(userAttempts);

      const paramQuizId = searchParams.get('quizId');
      if (paramQuizId) {
        const found = userQuizzes.find((q) => q.id === paramQuizId);
        if (found) {
          setActiveQuiz(found);
          setActiveAttempt(null);
          setCurrentIdx(0);
          setSelectedAnswers({});
        }
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load quizzes.');
    } finally {
      setLoading(false);
    }
  }, [user, searchParams, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const startQuiz = (quiz: QuizSet) => {
    setActiveQuiz(quiz);
    setActiveAttempt(null);
    setCurrentIdx(0);
    setSelectedAnswers({});
  };

  const handleSubmit = async () => {
    if (!activeQuiz || !user || submitting) return;
    setSubmitting(true);
    try {
      const graded = await submitQuizAnswers({
        answerKeyToken: activeQuiz.answerKeyToken,
        selectedAnswers,
        questions: activeQuiz.questions,
      });

      const saved = await saveQuizAttempt({
        uid: user.uid,
        quizId: activeQuiz.id,
        subject: activeQuiz.subject,
        topic: activeQuiz.topic,
        difficulty: activeQuiz.difficulty,
        score: graded.score,
        totalQuestions: graded.totalQuestions,
        percentage: graded.percentage,
        breakdown: graded.breakdown,
      });

      setAttempts((prev) => [saved, ...prev]);
      setActiveAttempt(saved);
      await logUsage({
        uid: user.uid,
        userEmail: profile?.email,
        actionType: 'quiz',
        detail: `Completed quiz "${activeQuiz.topic}": ${graded.score}/${graded.totalQuestions} (${graded.percentage}%)`,
        status: 'success',
      });
      notify('success', `Quiz scored: ${graded.score}/${graded.totalQuestions} (${graded.percentage}%).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Quiz submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <SidebarLayout title="Online Quiz System" breadcrumb="Study Tools / Online Quiz">
        <div className="bg-white border border-slate-200 rounded-xl p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
          <span>Loading quizzes and attempt history...</span>
        </div>
      </SidebarLayout>
    );
  }

  if (quizzes.length === 0) {
    return (
      <SidebarLayout title="Online Quiz System" breadcrumb="Study Tools / Online Quiz">
        <EmptyState
          title="No quizzes ready yet"
          description="Generate a practice MCQ set first, then take an interactive server-graded quiz here."
          action={
            <Link
              to="/mcq"
              className="px-4 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors"
            >
              Open MCQ Generator
            </Link>
          }
        />
      </SidebarLayout>
    );
  }

  const currentQuestion = activeQuiz?.questions[currentIdx];
  const answeredCount = activeQuiz
    ? activeQuiz.questions.filter((q) => selectedAnswers[q.id] !== undefined).length
    : 0;

  return (
    <SidebarLayout title="Online Quiz System" breadcrumb="Study Tools / Online Quiz">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Sidebar: Available Quizzes & Previous Attempts */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Available Quizzes</h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {quizzes.length}
              </span>
            </div>
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {quizzes.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => startQuiz(q)}
                  className={`w-full text-left p-4 transition-colors ${
                    activeQuiz?.id === q.id && !activeAttempt
                      ? 'bg-blue-50/70'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-medium text-slate-900 truncate">{q.topic}</p>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {q.subject} · {q.difficulty} · {q.questionCount} questions
                  </p>
                </button>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Previous Attempts</h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {attempts.length}
              </span>
            </div>
            {attempts.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 text-center">No completed attempts yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {attempts.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setActiveAttempt(a);
                      setActiveQuiz(null);
                    }}
                    className={`w-full text-left p-4 flex items-center justify-between gap-3 ${
                      activeAttempt?.id === a.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{a.topic}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">{a.subject}</p>
                    </div>
                    <span
                      className={`text-sm font-mono font-semibold tabular-nums shrink-0 ${
                        a.percentage >= 70 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {a.percentage}%
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Main Stage: Quiz Runner or Graded Results */}
        <div className="lg:col-span-8">
          {activeAttempt ? (
            <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-200">
                <div>
                  <p className="text-xs font-medium text-blue-700">
                    {activeAttempt.subject} · {activeAttempt.difficulty}
                  </p>
                  <h2 className="text-xl font-display font-bold text-slate-900 mt-0.5">
                    {activeAttempt.topic}
                  </h2>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900">
                    {activeAttempt.score} / {activeAttempt.totalQuestions}
                  </p>
                  <p
                    className={`text-xs font-medium tabular-nums ${
                      activeAttempt.percentage >= 70 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    Score: {activeAttempt.percentage}%
                  </p>
                </div>
              </div>

              <div className="space-y-5">
                {activeAttempt.breakdown.map((item, idx) => (
                  <div key={item.id} className="p-4 rounded-xl border border-slate-200">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium text-slate-900">
                        <span className="font-mono text-slate-500 mr-2">Q{idx + 1}.</span>
                        {item.question}
                      </p>
                      {item.isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Correct</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 shrink-0">
                          <XCircle className="w-4 h-4" />
                          <span>Incorrect</span>
                        </span>
                      )}
                    </div>

                    <div className="mt-3 space-y-1.5">
                      {item.options.map((opt, oIdx) => {
                        const isCorrectOpt = oIdx === item.correctIndex;
                        const isChosenOpt = oIdx === item.selectedIndex;
                        let style = 'bg-slate-50 border-slate-200 text-slate-700';
                        if (isCorrectOpt) {
                          style = 'bg-emerald-50 border-emerald-300 text-emerald-900 font-medium';
                        } else if (isChosenOpt && !isCorrectOpt) {
                          style = 'bg-red-50 border-red-300 text-red-900';
                        }
                        return (
                          <div
                            key={oIdx}
                            className={`px-3.5 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${style}`}
                          >
                            <span>
                              <span className="font-mono mr-2">
                                {String.fromCharCode(65 + oIdx)}.
                              </span>
                              {opt}
                            </span>
                            {isCorrectOpt && <span className="text-[11px]">Correct Answer</span>}
                            {isChosenOpt && !isCorrectOpt && (
                              <span className="text-[11px]">Your Choice</span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <p className="mt-3 text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-lg">
                      <strong className="text-slate-900">Explanation: </strong>
                      {item.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ) : activeQuiz && currentQuestion ? (
            <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-6 border-b border-slate-200">
                <div>
                  <p className="text-xs font-medium text-blue-700">
                    {activeQuiz.subject} · {activeQuiz.difficulty}
                  </p>
                  <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                    {activeQuiz.topic}
                  </h2>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  Answered {answeredCount} / {activeQuiz.questionCount}
                </span>
              </div>

              {/* Question Number Navigation */}
              <div className="flex flex-wrap gap-2 mb-6">
                {activeQuiz.questions.map((q, idx) => {
                  const answered = selectedAnswers[q.id] !== undefined;
                  const active = idx === currentIdx;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`w-9 h-9 rounded-lg text-xs font-mono font-medium transition-colors ${
                        active
                          ? 'bg-blue-700 text-white'
                          : answered
                          ? 'bg-blue-50 text-blue-800 border border-blue-200'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              {/* Active Question */}
              <div>
                <p className="text-xs font-mono text-slate-500 mb-2">
                  Question {currentIdx + 1} of {activeQuiz.questionCount}
                </p>
                <h3 className="text-base sm:text-lg font-semibold text-slate-900 leading-snug">
                  {currentQuestion.question}
                </h3>

                <div className="mt-5 space-y-2.5">
                  {currentQuestion.options.map((opt, oIdx) => {
                    const checked = selectedAnswers[currentQuestion.id] === oIdx;
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() =>
                          setSelectedAnswers((prev) => ({
                            ...prev,
                            [currentQuestion.id]: oIdx,
                          }))
                        }
                        className={`w-full text-left px-4 py-3 rounded-lg border text-sm transition-colors flex items-center gap-3 ${
                          checked
                            ? 'bg-blue-50 border-blue-600 text-blue-950 font-medium'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-mono shrink-0 ${
                            checked ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {String.fromCharCode(65 + oIdx)}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Footer Controls */}
              <div className="mt-8 pt-5 border-t border-slate-200 flex items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>

                <div className="flex items-center gap-3">
                  {currentIdx < activeQuiz.questionCount - 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentIdx((i) => Math.min(activeQuiz.questionCount - 1, i + 1))
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 text-slate-800 rounded-lg text-sm font-medium hover:bg-slate-200 whitespace-nowrap shrink-0"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSubmit}
                    className="inline-flex items-center gap-2 px-5 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:bg-blue-400 transition-colors whitespace-nowrap shrink-0"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Scoring...</span>
                      </>
                    ) : (
                      <>
                        <ClipboardCheck className="w-4 h-4" />
                        <span>Submit Quiz</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <EmptyState
              title="Select a quiz to start"
              description="Choose any generated quiz from the left panel to begin answering questions, or review a past attempt."
            />
          )}
        </div>
      </div>
    </SidebarLayout>
  );
}
