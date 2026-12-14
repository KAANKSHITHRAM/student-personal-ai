import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, GraduationCap, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function AuthPage() {
  const { user, authReady, signingIn, authError, signInWithGoogle } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (authReady && user) {
      navigate('/dashboard', { replace: true });
    }
  }, [authReady, user, navigate]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </Link>

        <div className="flex items-center gap-2.5 mb-2">
          <GraduationCap className="w-6 h-6 text-blue-700" />
          <span className="text-xl font-display font-bold text-slate-900">Scholara</span>
        </div>

        <h1 className="text-2xl font-display font-bold text-slate-900 mt-3">
          Sign in to your study workspace
        </h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Access your private lecture PDFs, AI study chat, revision notes, practice quizzes, and
          exam answer guides.
        </p>

        {authError && (
          <div className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {authError}
          </div>
        )}

        <button
          type="button"
          disabled={signingIn || !authReady}
          onClick={signInWithGoogle}
          className="mt-6 w-full flex items-center justify-center gap-3 px-4 py-3 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:bg-blue-400 transition-colors"
        >
          {signingIn ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Signing in...</span>
            </>
          ) : (
            <span>Continue with Google</span>
          )}
        </button>

        <div className="mt-6 pt-6 border-t border-slate-200 space-y-2.5 text-xs text-slate-600">
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
            <span>
              Your documents, chats, notes, and quiz results are isolated to your verified account.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>New students are automatically provisioned with a personal workspace.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
