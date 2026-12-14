import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  GraduationCap,
  ListChecks,
  MessageSquare,
  PenTool,
  Shield,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const MODULES = [
  {
    index: '01',
    title: 'AI Academic Chatbot',
    description:
      'Ask complex coursework questions and receive step-by-step explanations in plain English with clear headings, formulas, and worked examples.',
    icon: MessageSquare,
  },
  {
    index: '02',
    title: 'PDF Upload & RAG Search',
    description:
      'Upload lecture slides or textbooks, index pages automatically, and ask questions answered strictly from your document with exact page citations.',
    icon: FileSearch,
  },
  {
    index: '03',
    title: 'AI Notes Generator',
    description:
      'Transform chapters or topics into short notes, unit-wise summaries, definitions, revision sheets, and key exam questions.',
    icon: BookOpen,
  },
  {
    index: '04',
    title: 'MCQ Generator',
    description:
      'Create structured Easy, Medium, or Hard multiple-choice sets with answer keys sealed until you submit your practice attempt.',
    icon: ListChecks,
  },
  {
    index: '05',
    title: 'Interactive Online Quizzes',
    description:
      'Navigate timed or self-paced questions, submit for instant server-verified scoring, review explanations, and track score trends over time.',
    icon: ClipboardCheck,
  },
  {
    index: '06',
    title: 'Exam Answer Generator',
    description:
      'Generate structured university exam answers tailored to 2-mark, 5-mark, 8-mark, 10-mark, or custom mark weightages.',
    icon: PenTool,
  },
];

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: [Brand wordmark] — [4 nav links] — [1 primary CTA] */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="text-lg font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Scholara
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#features"
              className="hover:text-blue-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Study Tools
            </a>
            <a
              href="#how-it-works"
              className="hover:text-blue-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#benefits"
              className="hover:text-blue-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Student Benefits
            </a>
            <a
              href="#architecture"
              className="hover:text-blue-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <Link
                to="/dashboard"
                className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                Open Dashboard
              </Link>
            ) : (
              <Link
                to="/auth"
                className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                Student Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split Section */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-blue-700 mb-3">
                College Study Workspace · Private PDF RAG · Exam Prep
              </p>
              <h1
                className="font-display font-bold text-slate-900 tracking-tight leading-[1.12] text-balance"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)' }}
              >
                Master college subjects and exam preparation from your own notes.
              </h1>
              <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-xl">
                Scholara gives every college student a private academic workspace to upload lecture
                PDFs, ask page-cited questions, generate structured notes, practice quizzes, and
                draft mark-tailored exam answers.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to={user ? '/dashboard' : '/auth'}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{user ? 'Go to Dashboard' : 'Create Free Student Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {!user && (
                  <Link
                    to="/auth"
                    className="inline-flex items-center gap-2 px-5 py-3 bg-slate-100 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Sign In</span>
                  </Link>
                )}
              </div>
              <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-6 text-xs text-slate-500">
                <span>Private per-student isolation</span>
                <span aria-hidden="true">·</span>
                <span>Page-cited PDF answers</span>
                <span aria-hidden="true">·</span>
                <span>Server-scored quizzes</span>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100 min-h-[280px]">
                <img
                  src="/src/assets/images/hero_study_workspace_1797261995117.jpg"
                  alt="College student studying with textbook, notebook, and laptop by sunlit library window"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Core Modules Bento Grid */}
        <section id="features" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 tracking-tight text-balance">
              Six dedicated tools built around university workflows
            </h2>
            <p className="mt-3 text-base text-slate-600 leading-relaxed">
              Every module stores your work privately in your own account so you can revisit
              conversations, study guides, and quiz analytics before finals.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Marquee Spotlight Card */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-mono text-blue-700 mb-2">01 · Grounded PDF Intelligence</p>
                <h3 className="text-xl font-semibold text-slate-900">
                  Chat directly with your uploaded lecture PDFs
                </h3>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed max-w-xl">
                  PDFs are parsed page by page, divided into overlapping passages, and searched
                  using TF-IDF ranking. Answers cite the exact document and page numbers—and tell
                  you plainly when a topic is not in your file.
                </p>
              </div>
              <div className="mt-6 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 h-56">
                <img
                  src="/src/assets/images/feature_pdf_rag_1797261995421.jpg"
                  alt="Printed academic lecture notes with blue page markers and notebook"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Right Column Stack */}
            <div className="lg:col-span-5 grid grid-cols-1 gap-6">
              {MODULES.slice(0, 3).map((mod) => {
                const Icon = mod.icon;
                return (
                  <div
                    key={mod.index}
                    className="bg-white border border-slate-200 rounded-xl p-6 flex items-start gap-4"
                  >
                    <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-mono text-slate-500">Module {mod.index}</p>
                      <h3 className="text-base font-semibold text-slate-900 mt-0.5">{mod.title}</h3>
                      <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                        {mod.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Remaining Modules Row */}
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
            {MODULES.slice(3).map((mod) => {
              const Icon = mod.icon;
              return (
                <div key={mod.index} className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-mono text-slate-500">Module {mod.index}</p>
                  <h3 className="text-base font-semibold text-slate-900 mt-0.5">{mod.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{mod.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="bg-white border-y border-slate-200">
          <div className="max-w-7xl mx-auto px-6 py-16">
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 tracking-tight mb-10">
              How your study workflow runs
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div>
                <p className="text-sm font-mono text-blue-700 mb-2">01. Upload & Organize</p>
                <h3 className="text-base font-semibold text-slate-900">
                  Bring your syllabus and lecture PDFs
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Upload course handouts up to 15 MB. Text is extracted per page while scanned
                  image-only files are detected immediately.
                </p>
              </div>
              <div>
                <p className="text-sm font-mono text-blue-700 mb-2">02. Learn & Condense</p>
                <h3 className="text-base font-semibold text-slate-900">
                  Chat with citations and build revision notes
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Query concepts in plain English, save structured unit-wise notes, and generate
                  answers formatted to exact university mark schemes.
                </p>
              </div>
              <div>
                <p className="text-sm font-mono text-blue-700 mb-2">03. Test & Review</p>
                <h3 className="text-base font-semibold text-slate-900">
                  Verify readiness with sealed MCQ quizzes
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Attempt generated quizzes with answers encrypted until submission, then review
                  server-graded explanations and past scores.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Benefits & Architecture Transparency */}
        <section id="benefits" className="max-w-7xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="bg-white border border-slate-200 rounded-xl p-8">
            <GraduationCap className="w-6 h-6 text-blue-700 mb-4" />
            <h2 className="text-xl font-display font-bold text-slate-900">
              Benefits for college students
            </h2>
            <ul className="mt-5 space-y-3 text-sm text-slate-600">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Saves hours before exams by converting dense 60-page PDFs into structured
                  definitions, examples, and revision sheets.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Teaches exam presentation with dedicated structures for 2-mark, 5-mark, 8-mark,
                  and 10-mark written responses.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Keeps every document, chat transcript, note, and quiz attempt strictly private to
                  your verified student account.
                </span>
              </li>
            </ul>
          </div>

          <div id="architecture" className="bg-white border border-slate-200 rounded-xl p-8">
            <Shield className="w-6 h-6 text-blue-700 mb-4" />
            <h2 className="text-xl font-display font-bold text-slate-900">
              Security & Scalability Design
            </h2>
            <ul className="mt-5 space-y-3 text-sm text-slate-600">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  Per-user Firestore Security Rules enforce owner-only reads and server-verified
                  admin roles with zero client role trust.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  Stateless Express API verifies Firebase ID tokens, applies per-user rate limits,
                  and sanitizes PDF text against prompt injection.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  Honest capacity planning: designed for 500+ registered students with rate limits
                  and interchangeable AI provider abstraction (Gemini cloud / local models).
                </span>
              </li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p className="font-medium text-slate-700">Scholara — AI College Student Study Assistant</p>
          <div className="flex items-center gap-6">
            <a href="#features" className="hover:text-slate-900">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-900">
              Workflow
            </a>
            <Link to="/auth" className="hover:text-slate-900">
              Student Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
