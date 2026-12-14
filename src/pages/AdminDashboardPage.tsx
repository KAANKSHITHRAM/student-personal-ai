import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { SidebarLayout } from '../components/SidebarLayout';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { fetchAdminDiagnostics } from '../services/api';
import {
  adminListAllUsers,
  adminListRecentLogs,
  adminUpdateUserAccess,
} from '../services/firestoreService';
import type { UsageLog, UserProfile } from '../types/study';

export function AdminDashboardPage() {
  const { user } = useAuth();
  const { notify } = useToast();

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [logs, setLogs] = useState<UsageLog[]>([]);
  const [diagnostics, setDiagnostics] = useState<{
    verifiedAdmin: string;
    aiProvider: string;
    aiConfigured: boolean;
    uptimeSeconds: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [logFilter, setLogFilter] = useState<'all' | 'error' | 'success'>('all');
  const [toggleTarget, setToggleTarget] = useState<UserProfile | null>(null);
  const [updatingUser, setUpdatingUser] = useState(false);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [allUsers, recentLogs, diag] = await Promise.all([
        adminListAllUsers(),
        adminListRecentLogs(),
        fetchAdminDiagnostics(),
      ]);
      setUsers(allUsers);
      setLogs(recentLogs);
      setDiagnostics(diag);
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Unable to load administrator metrics.'
      );
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleToggleUserStatus = async () => {
    if (!toggleTarget) return;
    setUpdatingUser(true);
    const nextStatus = toggleTarget.status === 'active' ? 'suspended' : 'active';
    try {
      await adminUpdateUserAccess(toggleTarget.uid, { status: nextStatus });
      setUsers((prev) =>
        prev.map((u) => (u.uid === toggleTarget.uid ? { ...u, status: nextStatus } : u))
      );
      notify(
        'success',
        `Updated ${toggleTarget.fullName} status to ${nextStatus}.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update account status.');
    } finally {
      setUpdatingUser(false);
      setToggleTarget(null);
    }
  };

  const totalStudents = users.length;
  const activeStudents = users.filter((u) => u.status === 'active').length;
  const totalPdfs = users.reduce((sum, u) => sum + u.totalPdfs, 0);
  const totalNotes = users.reduce((sum, u) => sum + u.totalNotes, 0);
  const totalQuizzes = users.reduce((sum, u) => sum + u.totalQuizzes, 0);
  const totalAiRequests = users.reduce((sum, u) => sum + u.totalAiRequests, 0);
  const errorLogsCount = logs.filter((l) => l.status === 'error').length;

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.department || '').toLowerCase().includes(q)
    );
  });

  const filteredLogs = logs.filter((l) => {
    if (logFilter === 'all') return true;
    return l.status === logFilter;
  });

  return (
    <SidebarLayout
      title="Administrator Console"
      breadcrumb="Administration / Platform Overview"
    >
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
          <span>Verifying admin authorization and loading analytics...</span>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Verified Backend Admin Banner */}
          {diagnostics && (
            <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Backend Admin Verified: {diagnostics.verifiedAdmin}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    AI Model: {diagnostics.aiProvider} · API Ready:{' '}
                    {diagnostics.aiConfigured ? 'Yes' : 'No'} · Server Uptime:{' '}
                    {diagnostics.uptimeSeconds}s
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={loadAdminData}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Refresh Metrics
              </button>
            </section>
          )}

          {/* Aggregate KPI Grid */}
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Registered Users</p>
              <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-slate-900">
                {totalStudents}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Active Accounts</p>
              <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-emerald-700">
                {activeStudents}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Uploaded PDFs</p>
              <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-slate-900">
                {totalPdfs}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Generated Notes</p>
              <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-slate-900">
                {totalNotes}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Completed Quizzes</p>
              <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-slate-900">
                {totalQuizzes}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">AI Requests</p>
              <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-blue-700">
                {totalAiRequests}
              </p>
            </div>
          </section>

          {/* User Management Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Student & Account Management
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage student account status. Roles are enforced by Firestore Security Rules.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search students..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4 text-right">PDFs</th>
                    <th className="py-3 px-4 text-right">Notes</th>
                    <th className="py-3 px-4 text-right">Quizzes</th>
                    <th className="py-3 px-4 text-right">AI Calls</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredUsers.map((u) => {
                    const isSelf = u.uid === user?.uid;
                    return (
                      <tr key={u.uid} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{u.fullName}</p>
                          <p className="text-xs text-slate-500">{u.email}</p>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-700 capitalize">
                          {u.role}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {u.totalPdfs}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {u.totalNotes}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {u.totalQuizzes}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {u.totalAiRequests}
                        </td>
                        <td className="py-3 px-4">
                          {u.status === 'active' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Active</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                              <AlertCircle className="w-3.5 h-3.5" />
                              <span>Suspended</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => setToggleTarget(u)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                u.status === 'active'
                                  ? 'text-red-700 bg-red-50 hover:bg-red-100'
                                  : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                              }`}
                            >
                              {u.status === 'active' ? (
                                <>
                                  <UserX className="w-3.5 h-3.5" />
                                  <span>Suspend</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Activate</span>
                                </>
                              )}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Usage & Error Monitoring */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Usage & Error Monitoring
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {logs.length} recent events · {errorLogsCount} errors logged
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['all', 'success', 'error'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setLogFilter(tab)}
                    className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                      logFilter === tab
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                No log entries match this filter.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                      <th className="py-2.5 px-4">User</th>
                      <th className="py-2.5 px-4">Action</th>
                      <th className="py-2.5 px-4">Detail</th>
                      <th className="py-2.5 px-4 text-right">Latency</th>
                      <th className="py-2.5 px-4">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredLogs.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 text-slate-700">
                          {l.userEmail || l.ownerId.slice(0, 10)}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-600">
                          {l.actionType}
                        </td>
                        <td className="py-2.5 px-4 text-slate-800 max-w-md truncate">
                          {l.detail}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                          {typeof l.latencyMs === 'number' ? `${l.latencyMs}ms` : '—'}
                        </td>
                        <td className="py-2.5 px-4">
                          {l.status === 'success' ? (
                            <span className="text-emerald-700 font-medium">Success</span>
                          ) : (
                            <span className="text-red-700 font-medium">Error</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.status === 'active'
            ? 'Suspend student account?'
            : 'Reactivate student account?'
        }
        description={`Change access status for ${toggleTarget?.fullName} (${toggleTarget?.email}).`}
        confirmLabel={toggleTarget?.status === 'active' ? 'Suspend' : 'Activate'}
        destructive={toggleTarget?.status === 'active'}
        loading={updatingUser}
        onConfirm={handleToggleUserStatus}
        onCancel={() => setToggleTarget(null)}
      />
    </SidebarLayout>
  );
}
