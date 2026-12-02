import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Play } from 'lucide-react';
import { api } from '../lib/api';
import { formatTimestamp } from '../lib/format';
import type { AuditLogEntryDTO, AuthUser, BackgroundJobDTO } from '../types';

interface JobsAndLogsViewProps {
  currentUser: AuthUser;
}

export function JobsAndLogsView({ currentUser }: JobsAndLogsViewProps) {
  const canRunJobs = currentUser.role === 'admin' || currentUser.role === 'manager';

  const [jobs, setJobs] = useState<BackgroundJobDTO[]>([]);
  const [logs, setLogs] = useState<AuditLogEntryDTO[]>([]);
  const [outcomeFilter, setOutcomeFilter] = useState('all');
  const [logSearch, setLogSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [jobType, setJobType] = useState<BackgroundJobDTO['type']>('compliance_audit_scan');
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [jobsRes, logsRes] = await Promise.all([
        api.getJobs(),
        api.getLogs({ outcome: outcomeFilter, search: logSearch }),
      ]);
      setJobs(jobsRes.jobs);
      setLogs(logsRes.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load jobs and audit logs.');
    } finally {
      setLoading(false);
    }
  }, [outcomeFilter, logSearch]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleQueueJob() {
    if (!canRunJobs) return;
    setError(null);
    try {
      await api.createJob(jobType);
      await loadAll();
      setTimeout(() => {
        loadAll();
      }, 650);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to queue job.');
    }
  }

  async function handleRetryJob(id: string) {
    if (!canRunJobs) return;
    setError(null);
    try {
      await api.retryJob(id);
      await loadAll();
      setTimeout(() => {
        loadAll();
      }, 650);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retry job.');
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="p-4 glass-panel border-red-200 rounded-xl text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Background Job Queue */}
      <section className="glass-panel rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/70 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Background Task Queue</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Internal compliance scans, duplicate checks, snapshot verification, and retryable official API checks.
            </p>
          </div>

          {canRunJobs && (
            <div className="flex items-center gap-2">
              <select
                value={jobType}
                onChange={(e) => setJobType(e.target.value as BackgroundJobDTO['type'])}
                className="h-9 px-2.5 text-xs glass-input rounded-lg"
              >
                <option value="compliance_audit_scan">Compliance Audit Scan</option>
                <option value="duplicate_registry_check">Duplicate Registry Check</option>
                <option value="backup_verification">Backup Snapshot Verification</option>
                <option value="authorized_api_sync">Authorized Partner API Check</option>
              </select>
              <button
                type="button"
                onClick={handleQueueJob}
                className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-blue-700/95 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap shadow-[0_4px_14px_rgba(29,78,216,0.25),inset_0_1px_0_rgba(255,255,255,0.28)]"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Queue Task</span>
              </button>
            </div>
          )}
        </div>

        <div className="divide-y divide-slate-200/50">
          {jobs.length === 0 ? (
            <div className="p-6 text-xs text-slate-600">No background jobs queued yet.</div>
          ) : (
            jobs.map((job) => (
              <div key={job.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-900">{job.type}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        job.status === 'completed'
                          ? 'text-emerald-700'
                          : job.status === 'failed'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {job.status}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      Attempt {job.attempts}/{job.maxAttempts}
                    </span>
                  </div>
                  <div className="text-xs text-slate-700">{job.resultMessage}</div>
                  {job.lastError && <div className="text-xs text-red-700">{job.lastError}</div>}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {formatTimestamp(job.updatedAt)}
                  </span>
                  {canRunJobs && job.status === 'failed' && job.attempts < job.maxAttempts && (
                    <button
                      type="button"
                      onClick={() => handleRetryJob(job.id)}
                      className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-slate-800 bg-white/80 border border-white rounded-lg hover:bg-white cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Immutable Audit & Activity Logs */}
      <section className="glass-panel rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/70 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Activity &amp; Error Audit Log</h2>

          <div className="flex items-center gap-2">
            <input
              type="search"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Filter actor or action..."
              className="h-8 px-3 text-xs glass-input rounded-lg"
            />
            <select
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value)}
              className="h-8 px-2.5 text-xs glass-input rounded-lg"
            >
              <option value="all">All Outcomes</option>
              <option value="success">Success</option>
              <option value="denied">Denied</option>
              <option value="error">Error</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/60 bg-white/40 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-4">Actor</th>
                <th className="py-2.5 px-4">Action</th>
                <th className="py-2.5 px-4">Summary</th>
                <th className="py-2.5 px-4 text-right">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-600">
                    Loading audit log...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-600">
                    No matching audit entries.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/40 transition-colors">
                    <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTimestamp(log.timestamp)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 whitespace-nowrap">
                      {log.actorEmail} ({log.actorRole})
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{log.summary}</td>
                    <td
                      className={`py-2.5 px-4 font-semibold text-right whitespace-nowrap ${
                        log.outcome === 'success'
                          ? 'text-emerald-700'
                          : log.outcome === 'denied'
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {log.outcome}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
