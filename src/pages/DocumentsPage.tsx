import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  FileText,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { SidebarLayout } from '../components/SidebarLayout';
import { EmptyState } from '../components/EmptyState';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { extractPdfFile } from '../services/api';
import {
  deleteUserDocument,
  listUserDocuments,
  logUsage,
  saveExtractedDocument,
} from '../services/firestoreService';
import type { StudyDocument } from '../types/study';

const MAX_BYTES = 15 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentsPage() {
  const { user, profile } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [docs, setDocs] = useState<StudyDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [subject, setSubject] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [ocrWarning, setOcrWarning] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudyDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadDocs = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const list = await listUserDocuments(user.uid);
      setDocs(list);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load your PDF library.');
    } finally {
      setLoading(false);
    }
  }, [user, notify]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const handleFileChange = (file: File | null) => {
    setOcrWarning(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      notify('error', 'Please select a valid PDF file (.pdf).');
      return;
    }
    if (file.size > MAX_BYTES) {
      notify('error', 'PDF exceeds the 15 MB maximum upload limit.');
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !user || uploading) return;

    setUploading(true);
    setOcrWarning(null);
    try {
      const extracted = await extractPdfFile(selectedFile);
      const saved = await saveExtractedDocument({
        uid: user.uid,
        fileName: extracted.fileName,
        fileSizeBytes: extracted.fileSizeBytes,
        pageCount: extracted.pageCount,
        wordCount: extracted.wordCount,
        status: extracted.status,
        subject: subject.trim(),
        summary: extracted.summary,
        chunks: extracted.chunks,
      });

      setDocs((prev) => [saved, ...prev]);
      setSelectedFile(null);
      setSubject('');
      if (fileInputRef.current) fileInputRef.current.value = '';

      if (extracted.status === 'ocr_required') {
        setOcrWarning(
          extracted.ocrMessage ||
            'No extractable text was found in this PDF. OCR is required for scanned documents.'
        );
        notify('info', 'PDF saved, but OCR is required because no selectable text was found.');
      } else {
        notify(
          'success',
          `Uploaded "${saved.fileName}" (${saved.pageCount} pages, ${saved.chunkCount} indexed passages).`
        );
      }

      await logUsage({
        uid: user.uid,
        userEmail: profile?.email,
        actionType: 'pdf_upload',
        detail: `Uploaded PDF: ${saved.fileName} (${saved.pageCount}p)`,
        status: 'success',
        latencyMs: extracted.latencyMs,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF upload failed.';
      notify('error', msg);
      if (user) {
        logUsage({
          uid: user.uid,
          userEmail: profile?.email,
          actionType: 'error',
          detail: `PDF upload failed: ${msg.slice(0, 120)}`,
          status: 'error',
        }).catch(() => {});
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !user) return;
    setDeleting(true);
    try {
      await deleteUserDocument(deleteTarget.id, user.uid);
      setDocs((prev) => prev.filter((d) => d.id !== deleteTarget.id));
      notify('success', `Deleted "${deleteTarget.fileName}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete document.');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  return (
    <SidebarLayout title="PDF Study Library" breadcrumb="Study Tools / My PDFs">
      <div className="space-y-8">
        {/* Upload Panel */}
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">Upload Lecture or Textbook PDF</h2>
          <p className="mt-1 text-sm text-slate-600">
            Files up to 15 MB are parsed page by page and stored privately under your account.
          </p>

          <form onSubmit={handleUpload} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                PDF File (.pdf)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                className="block w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
              />
            </div>

            <div className="md:col-span-4">
              <label htmlFor="pdf-subject" className="block text-xs font-medium text-slate-700 mb-1.5">
                Subject (Optional)
              </label>
              <input
                id="pdf-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Operating Systems, Organic Chemistry"
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={!selectedFile || uploading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Extracting...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>Upload & Index</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {ocrWarning && (
            <div className="mt-4 p-4 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-3 text-sm text-amber-900">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">OCR Required for Scanned PDF</p>
                <p className="mt-0.5 text-xs text-amber-800 leading-relaxed">{ocrWarning}</p>
              </div>
            </div>
          )}
        </section>

        {/* Uploaded Documents Table */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Your Uploaded PDFs</h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {docs.length} documents
            </span>
          </div>

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : docs.length === 0 ? (
            <EmptyState
              title="No PDF documents uploaded yet"
              description="Upload lecture slides, textbook chapters, or lab manuals above to start chatting with page-level citations."
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                      <th className="py-3 px-4">Document</th>
                      <th className="py-3 px-4">Subject</th>
                      <th className="py-3 px-4 text-right">Pages</th>
                      <th className="py-3 px-4 text-right">Words</th>
                      <th className="py-3 px-4 text-right">Size</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {docs.map((doc) => (
                      <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="flex items-center gap-2.5">
                            <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                            <span className="font-medium text-slate-900 truncate">
                              {doc.fileName}
                            </span>
                          </div>
                          {doc.summary && (
                            <p className="mt-1 text-xs text-slate-500 line-clamp-1 pl-6">
                              {doc.summary}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          {doc.subject || 'General'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {doc.pageCount}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {doc.wordCount.toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600">
                          {formatBytes(doc.fileSizeBytes)}
                        </td>
                        <td className="py-3.5 px-4">
                          {doc.status === 'ready' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Ready</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>OCR Required</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={doc.status !== 'ready'}
                              onClick={() => navigate(`/pdf-chat?docId=${doc.id}`)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              <FileSearch className="w-3.5 h-3.5" />
                              <span>Chat</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${doc.fileName}`}
                              onClick={() => setDeleteTarget(doc)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete PDF document?"
        description={`This will permanently remove "${deleteTarget?.fileName}" and its indexed passages from your account.`}
        confirmLabel="Delete PDF"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </SidebarLayout>
  );
}
