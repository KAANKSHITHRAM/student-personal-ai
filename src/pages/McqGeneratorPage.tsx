import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ListChecks, Loader2, Lock } from 'lucide-react';
import { SidebarLayout } from '../components/SidebarLayout';
import { EmptyState } from '../components/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { generateMcqs } from '../services/api';
import {
  bumpProfileCounter,
  getDocumentChunks,
  listUserDocuments,
  listUserQuizzes,
  logUsage,
  saveQuizSet,
} from '../services/firestoreService';
import type { QuizSet, StudyDocument } from '../types/study';

export function McqGeneratorPage() {
  const { user, profile } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [docs, setDocs] = useState<StudyDocument[]>([]);
  const [quizzes, setQuizzes] = useState<QuizSet[]>([]);
  const [activeQuiz, setActiveQuiz] = useState<QuizSet | null>(null);
  const [generating, setGenerating] = useState(false);

  const [selectedDocId, setSelectedDocId] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [userDocs, userQuizzes] = await Promise.all([
        listUserDocuments(user.uid),
        listUserQuizzes(user.uid),
      ]);
      setDocs(userDocs.filter((d) => d.status === 'ready'));
      setQuizzes(userQuizzes);
      if (userQuizzes.length > 0 && !activeQuiz) {
        setActiveQuiz(userQuizzes[0]);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load MCQ library.');
    }
  }, [user, activeQuiz, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || generating) return;
    if (!subject.trim() || !topic.trim()) {
      notify('error', 'Please provide both Subject and Topic.');
      return;
    }

    setGenerating(true);
    try {
      const chosenDoc = docs.find((d) => d.id === selectedDocId);
      let sourceChunks: { pageNumber: number; text: string }[] | undefined;

      if (chosenDoc) {
        const chunks = await getDocumentChunks(chosenDoc.id, user.uid);
        sourceChunks = chunks.map((c) => ({ pageNumber: c.pageNumber, text: c.text }));
      }

      const res = await generateMcqs({
        subject: subject.trim(),
        topic: topic.trim(),
        count,
        difficulty,
        sourceChunks,
      });

      const saved = await saveQuizSet({
        id: res.quizId,
        uid: user.uid,
        subject: res.subject,
        topic: res.topic,
        difficulty: res.difficulty,
        questions: res.questions,
        answerKeyToken: res.answerKeyToken,
      });

      setQuizzes((prev) => [saved, ...prev]);
      setActiveQuiz(saved);
      await bumpProfileCounter(user.uid, 'totalAiRequests', 1);
      await logUsage({
        uid: user.uid,
        userEmail: profile?.email,
        actionType: 'mcq',
        detail: `Generated ${saved.questionCount} ${saved.difficulty} MCQs: ${saved.topic}`,
        status: 'success',
        latencyMs: res.latencyMs,
      });
      notify('success', `Generated ${saved.questionCount} MCQs. Answer key is sealed until quiz submission.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to generate MCQs.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <SidebarLayout title="AI MCQ Generator" breadcrumb="Study Tools / MCQ Generator">
      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">Create Practice MCQ Set</h2>
          <p className="mt-1 text-sm text-slate-600">
            Questions are validated for uniqueness and answer keys remain encrypted on the backend until you submit a quiz.
          </p>

          <form onSubmit={handleGenerate} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-3">
              <label htmlFor="mcq-pdf" className="block text-xs font-medium text-slate-700 mb-1.5">
                Study Material (Optional)
              </label>
              <select
                id="mcq-pdf"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
              >
                <option value="">General Curriculum</option>
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fileName}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="mcq-subject" className="block text-xs font-medium text-slate-700 mb-1.5">
                Subject
              </label>
              <input
                id="mcq-subject"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Data Structures"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="mcq-topic" className="block text-xs font-medium text-slate-700 mb-1.5">
                Topic or Unit
              </label>
              <input
                id="mcq-topic"
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Binary Search Trees"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-1">
              <label htmlFor="mcq-count" className="block text-xs font-medium text-slate-700 mb-1.5">
                Count
              </label>
              <select
                id="mcq-count"
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm text-slate-900 bg-white font-mono tabular-nums"
              >
                {[3, 5, 8, 10, 15].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="mcq-diff" className="block text-xs font-medium text-slate-700 mb-1.5">
                Difficulty
              </label>
              <select
                id="mcq-diff"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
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
                    <span>Generating MCQs...</span>
                  </>
                ) : (
                  <>
                    <ListChecks className="w-4 h-4" />
                    <span>Generate MCQ Set</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {quizzes.length === 0 ? (
          <EmptyState
            title="No MCQ sets generated yet"
            description="Create a practice MCQ set above, then launch it in the interactive quiz runner."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Generated Sets</h3>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {quizzes.length}
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-[480px] overflow-y-auto">
                {quizzes.map((q) => (
                  <div
                    key={q.id}
                    onClick={() => setActiveQuiz(q)}
                    className={`p-4 cursor-pointer ${
                      activeQuiz?.id === q.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-sm font-medium text-slate-900 truncate">{q.topic}</p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {q.subject} · {q.difficulty} · {q.questionCount} questions
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
              {activeQuiz && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-5 border-b border-slate-200">
                    <div>
                      <p className="text-xs text-blue-700 font-medium">
                        {activeQuiz.subject} · {activeQuiz.difficulty} · {activeQuiz.questionCount}{' '}
                        Questions
                      </p>
                      <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                        {activeQuiz.topic}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/quiz?quizId=${activeQuiz.id}`)}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Start Quiz</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mb-4 p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-2 text-xs text-slate-600">
                    <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      Correct answers and explanations stay hidden until you submit your quiz attempt.
                    </span>
                  </div>

                  <div className="space-y-4">
                    {activeQuiz.questions.map((item, idx) => (
                      <div key={item.id} className="p-4 rounded-lg border border-slate-200">
                        <p className="text-sm font-medium text-slate-900">
                          <span className="font-mono text-blue-700 mr-2">Q{idx + 1}.</span>
                          {item.question}
                        </p>
                        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {item.options.map((opt, oIdx) => (
                            <div
                              key={oIdx}
                              className="px-3 py-2 rounded-md bg-slate-50 text-xs text-slate-700"
                            >
                              <span className="font-mono font-medium mr-1.5">
                                {String.fromCharCode(65 + oIdx)}.
                              </span>
                              {opt}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </SidebarLayout>
  );
}
