import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Copy, Loader2, Sparkles, Trash2 } from 'lucide-react';
import { SidebarLayout } from '../components/SidebarLayout';
import { MarkdownView } from '../components/MarkdownView';
import { EmptyState } from '../components/EmptyState';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { generateNotes } from '../services/api';
import {
  bumpProfileCounter,
  deleteGeneratedNote,
  getDocumentChunks,
  listUserDocuments,
  listUserNotes,
  logUsage,
  saveGeneratedNote,
} from '../services/firestoreService';
import type { GeneratedNote, NoteType, StudyDocument } from '../types/study';

const NOTE_TYPES: { value: NoteType; label: string }[] = [
  { value: 'short', label: 'Short Notes' },
  { value: 'detailed', label: 'Detailed Notes' },
  { value: 'unit_wise', label: 'Unit-Wise Notes' },
  { value: 'definitions', label: 'Important Definitions' },
  { value: 'concepts', label: 'Important Concepts' },
  { value: 'important_questions', label: 'Important Questions' },
  { value: 'revision', label: 'Revision Notes' },
  { value: 'exam_prep', label: 'Exam Preparation Notes' },
];

export function NotesGeneratorPage() {
  const { user, profile } = useAuth();
  const { notify } = useToast();

  const [docs, setDocs] = useState<StudyDocument[]>([]);
  const [notes, setNotes] = useState<GeneratedNote[]>([]);
  const [activeNote, setActiveNote] = useState<GeneratedNote | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const [selectedDocId, setSelectedDocId] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [noteType, setNoteType] = useState<NoteType>('detailed');
  const [deleteTarget, setDeleteTarget] = useState<GeneratedNote | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [userDocs, userNotes] = await Promise.all([
        listUserDocuments(user.uid),
        listUserNotes(user.uid),
      ]);
      setDocs(userDocs.filter((d) => d.status === 'ready'));
      setNotes(userNotes);
      if (userNotes.length > 0 && !activeNote) {
        setActiveNote(userNotes[0]);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load saved notes.');
    } finally {
      setLoading(false);
    }
  }, [user, activeNote, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || generating) return;
    if (!subject.trim() || !topic.trim()) {
      notify('error', 'Please enter both Subject and Topic.');
      return;
    }

    setGenerating(true);
    try {
      const chosenDoc = docs.find((d) => d.id === selectedDocId);
      let sourceChunks: { pageNumber: number; text: string }[] | undefined;

      if (chosenDoc) {
        const loaded = await getDocumentChunks(chosenDoc.id, user.uid);
        sourceChunks = loaded.map((c) => ({ pageNumber: c.pageNumber, text: c.text }));
      }

      const res = await generateNotes({
        subject: subject.trim(),
        topic: topic.trim(),
        noteType,
        docName: chosenDoc?.fileName,
        sourceChunks,
      });

      const saved = await saveGeneratedNote({
        uid: user.uid,
        docId: chosenDoc?.id,
        docName: chosenDoc?.fileName,
        subject: subject.trim(),
        topic: topic.trim(),
        noteType,
        content: res.content,
      });

      setNotes((prev) => [saved, ...prev]);
      setActiveNote(saved);
      await bumpProfileCounter(user.uid, 'totalAiRequests', 1);
      await logUsage({
        uid: user.uid,
        userEmail: profile?.email,
        actionType: 'notes',
        detail: `Generated ${noteType} notes: ${topic.trim()}`,
        status: 'success',
        latencyMs: res.latencyMs,
      });
      notify('success', 'Structured study notes generated and saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not generate study notes.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteGeneratedNote(deleteTarget.id);
      const remaining = notes.filter((n) => n.id !== deleteTarget.id);
      setNotes(remaining);
      if (activeNote?.id === deleteTarget.id) {
        setActiveNote(remaining[0] || null);
      }
      notify('success', 'Note deleted.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete note.');
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <SidebarLayout title="AI Notes Generator" breadcrumb="Study Tools / Notes Generator">
      <div className="space-y-6">
        {/* Generator Form */}
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">Generate Structured Academic Notes</h2>
          <p className="mt-1 text-sm text-slate-600">
            Produces Introduction, Key Definitions, Important Points, Explanations, Examples, and Conclusion.
          </p>

          <form onSubmit={handleGenerate} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-3">
              <label htmlFor="notes-pdf" className="block text-xs font-medium text-slate-700 mb-1.5">
                Source PDF (Optional)
              </label>
              <select
                id="notes-pdf"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
              >
                <option value="">No PDF (Topic only)</option>
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fileName}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="notes-subject" className="block text-xs font-medium text-slate-700 mb-1.5">
                Subject
              </label>
              <input
                id="notes-subject"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Computer Networks"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="notes-topic" className="block text-xs font-medium text-slate-700 mb-1.5">
                Topic or Unit
              </label>
              <input
                id="notes-topic"
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., OSI Model & TCP/IP"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="notes-type" className="block text-xs font-medium text-slate-700 mb-1.5">
                Note Format
              </label>
              <select
                id="notes-type"
                value={noteType}
                onChange={(e) => setNoteType(e.target.value as NoteType)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
              >
                {NOTE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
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
                    <span>Generating Notes...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Generate Notes</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Saved Notes Viewer */}
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Loading saved notes...
          </div>
        ) : notes.length === 0 ? (
          <EmptyState
            title="No saved notes yet"
            description="Generate your first set of structured revision or lecture notes using the form above."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Saved Notes</h3>
                <span className="text-xs font-mono tabular-nums text-slate-500">{notes.length}</span>
              </div>
              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => setActiveNote(n)}
                    className={`p-4 cursor-pointer flex items-start justify-between gap-3 ${
                      activeNote?.id === n.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{n.topic}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {n.subject} · {n.noteType.replace('_', ' ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete note ${n.topic}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(n);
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
              {activeNote ? (
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 mb-5 border-b border-slate-200">
                    <div>
                      <p className="text-xs text-blue-700 font-medium">
                        {activeNote.subject} · {activeNote.noteType.replace('_', ' ')}
                        {activeNote.docName ? ` · Source: ${activeNote.docName}` : ''}
                      </p>
                      <h3 className="text-xl font-display font-bold text-slate-900 mt-1">
                        {activeNote.topic}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(activeNote.content);
                        notify('success', 'Notes copied to clipboard.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Notes</span>
                    </button>
                  </div>
                  <MarkdownView content={activeNote.content} />
                </div>
              ) : (
                <div className="text-center py-12 text-slate-500 text-sm">
                  <BookOpen className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                  Select a note from the list to view it.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete study notes?"
        description={`Are you sure you want to delete "${deleteTarget?.topic}"?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </SidebarLayout>
  );
}
