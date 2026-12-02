import React, { useEffect, useState } from 'react';
import { ExternalLink, ArrowRight } from 'lucide-react';
import { api } from '../lib/api';
import { formatTimestamp } from '../lib/format';
import type { OverviewResponse } from '../types';
import type { NavSection } from './Sidebar';

interface OverviewViewProps {
  onNavigate: (section: NavSection) => void;
}

export function OverviewView({ onNavigate }: OverviewViewProps) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    api
      .getOverview()
      .then((res) => {
        if (mounted) setData(res);
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : 'Failed to load overview.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 glass-panel rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-72 glass-panel rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-5 glass-panel border-red-200 rounded-xl text-sm text-red-700">
        {error || 'Unable to load workspace summary.'}
      </div>
    );
  }

  const m = data.metrics;

  return (
    <div className="space-y-8">
      {/* 4-Column KPI Strip */}
      <section aria-label="Operational Summary">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel rounded-xl p-5">
            <div className="text-xs font-medium text-slate-600">Managed Accounts</div>
            <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {m.totalAccounts}
            </div>
            <div className="mt-2 text-xs text-slate-600 font-mono tabular-nums">
              {m.activeAccounts} active · {m.suspendedAccounts} suspended
            </div>
          </div>

          <div className="glass-panel rounded-xl p-5">
            <div className="text-xs font-medium text-slate-600">Verification Ready</div>
            <div className="mt-2 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
              {m.verifiedAccounts}
            </div>
            <div className="mt-2 text-xs text-slate-600">
              Email, phone &amp; identity confirmed
            </div>
          </div>

          <div className="glass-panel rounded-xl p-5">
            <div className="text-xs font-medium text-slate-600">Pending Review Listings</div>
            <div className="mt-2 text-2xl font-bold text-amber-700 font-mono tabular-nums">
              {m.pendingReviewAds}
            </div>
            <div className="mt-2 text-xs text-slate-600 font-mono tabular-nums">
              {m.approvedReadyAds} approved ready
            </div>
          </div>

          <div className="glass-panel rounded-xl p-5">
            <div className="text-xs font-medium text-slate-600">Published Listings</div>
            <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {m.publishedAds}
            </div>
            <div className="mt-2 text-xs text-slate-600 font-mono tabular-nums">
              {m.totalAds} total · {m.totalEmailsDispatched ?? 0} emails logged
            </div>
          </div>
        </div>
      </section>

      {/* Activity & Operational Guardrails */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-panel rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/70 flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent Audit Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="text-xs font-semibold text-blue-700 hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>View all logs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-200/50">
            {data.recentLogs.length === 0 ? (
              <div className="p-6 text-sm text-slate-600">No activity recorded yet.</div>
            ) : (
              data.recentLogs.map((log) => (
                <div key={log.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm text-slate-900 font-medium truncate">{log.summary}</div>
                    <div className="mt-1 text-xs text-slate-600">
                      <span>{log.actorEmail}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono">{log.action}</span>
                      <span aria-hidden="true"> · </span>
                      <span
                        className={
                          log.outcome === 'success'
                            ? 'text-emerald-700 font-semibold'
                            : log.outcome === 'denied'
                              ? 'text-amber-700 font-semibold'
                              : 'text-red-700 font-semibold'
                        }
                      >
                        {log.outcome}
                      </span>
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
                    {formatTimestamp(log.timestamp)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-panel rounded-xl p-5 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Workspace Security &amp; Portal</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Manage daily projects, run DNS MX verification on any email address, and track manual verification steps with encrypted credential storage.
            </p>
            <div className="pt-2 border-t border-slate-200/60 space-y-2.5 text-xs text-slate-600">
              <div className="flex items-center justify-between gap-2">
                <span>Credential Vault</span>
                <span className="font-mono text-slate-900">
                  AES-256-GCM · {data.encryptionKeyFingerprint}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Key Persistence</span>
                <span
                  className={
                    data.encryptionKeyConfigured
                      ? 'text-emerald-700 font-semibold'
                      : 'text-amber-700 font-semibold'
                  }
                >
                  {data.encryptionKeyConfigured ? 'Env Secret Active' : 'Session Key (Set Secret)'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>External Verification</span>
                <span className="text-slate-900 font-medium">Manual Portal Sign-Off</span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-slate-200/60">
            <button
              type="button"
              onClick={() => onNavigate('emails')}
              className="w-full h-10 px-4 text-xs font-semibold text-white bg-blue-700/95 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shadow-[0_4px_14px_rgba(29,78,216,0.25),inset_0_1px_0_rgba(255,255,255,0.28)]"
            >
              Open Universal Email Composer
            </button>
            <a
              href="https://megapersonals.eu/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-9 px-4 flex items-center justify-center gap-2 text-xs font-semibold text-slate-800 bg-white/75 border border-white/90 hover:bg-white rounded-lg transition-colors whitespace-nowrap"
            >
              <span>Open MegaPersonals Portal</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
