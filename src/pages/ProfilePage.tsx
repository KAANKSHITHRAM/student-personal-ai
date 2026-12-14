import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { SidebarLayout } from '../components/SidebarLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import {
  listUserDocuments,
  listUserNotes,
  listUserQuizAttempts,
  updateStudentProfile,
} from '../services/firestoreService';
import type { QuizAttempt, StudyDocument, GeneratedNote } from '../types/study';

export function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
  const { notify } = useToast();

  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('');
  const [semester, setSemester] = useState('');
  const [university, setUniversity] = useState('');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);

  const [docs, setDocs] = useState<StudyDocument[]>([]);
  const [notes, setNotes] = useState<GeneratedNote[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || '');
      setDepartment(profile.department || '');
      setSemester(profile.semester || '');
      setUniversity(profile.university || '');
      setBio(profile.bio || '');
    }
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      listUserDocuments(user.uid),
      listUserNotes(user.uid),
      listUserQuizAttempts(user.uid),
    ])
      .then(([d, n, a]) => {
        setDocs(d);
        setNotes(n);
        setAttempts(a);
      })
      .catch(() => {});
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !fullName.trim()) {
      notify('error', 'Full name cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      await updateStudentProfile(user.uid, {
        fullName,
        department,
        semester,
        university,
        bio,
      });
      await refreshProfile();
      notify('success', 'Student profile updated.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SidebarLayout title="Student Profile" breadcrumb="Account / Profile">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Editable Profile Details */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">Academic Profile</h2>
          <p className="mt-1 text-xs text-slate-500">
            Account created:{' '}
            {profile?.createdAt ? profile.createdAt.toLocaleDateString() : 'Active session'} · Role:{' '}
            {profile?.role === 'admin' ? 'Administrator' : 'Student'}
          </p>

          <form onSubmit={handleSave} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="prof-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email Address
                </label>
                <input
                  id="prof-email"
                  type="email"
                  disabled
                  value={profile?.email || ''}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-dept" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Department / Major
                </label>
                <input
                  id="prof-dept"
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g., Computer Science"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="prof-sem" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Semester / Year
                </label>
                <input
                  id="prof-sem"
                  type="text"
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  placeholder="e.g., Semester 6"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prof-uni" className="block text-xs font-medium text-slate-700 mb-1.5">
                College / University
              </label>
              <input
                id="prof-uni"
                type="text"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                placeholder="e.g., National Institute of Technology"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prof-bio" className="block text-xs font-medium text-slate-700 mb-1.5">
                Study Goals / Bio
              </label>
              <textarea
                id="prof-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Subjects or exams you are currently preparing for..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:bg-blue-400 transition-colors whitespace-nowrap shrink-0"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Save Profile</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Study Activity Summary */}
        <section className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900 mb-4">Account Study Summary</h2>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xl font-display font-bold font-mono tabular-nums text-slate-900">
                  {docs.length}
                </p>
                <p className="text-xs text-slate-500 mt-1">PDFs</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xl font-display font-bold font-mono tabular-nums text-slate-900">
                  {notes.length}
                </p>
                <p className="text-xs text-slate-500 mt-1">Notes</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xl font-display font-bold font-mono tabular-nums text-slate-900">
                  {attempts.length}
                </p>
                <p className="text-xs text-slate-500 mt-1">Quizzes</p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Recent Quiz History</h3>
            </div>
            {attempts.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                No completed quizzes yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {attempts.slice(0, 8).map((a) => (
                  <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{a.topic}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {a.subject} · {a.score}/{a.totalQuestions}
                      </p>
                    </div>
                    <span className="text-sm font-mono font-semibold tabular-nums text-blue-700 shrink-0">
                      {a.percentage}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </SidebarLayout>
  );
}
