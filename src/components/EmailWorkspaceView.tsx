import React, { useCallback, useEffect, useState } from 'react';
import { Mail, CheckCircle2, Copy, ExternalLink } from 'lucide-react';
import { api } from '../lib/api';
import { formatTimestamp } from '../lib/format';
import type {
  AuthUser,
  EmailCheckResult,
  EmailDispatchDTO,
  ManagedAccountDTO,
} from '../types';

interface EmailWorkspaceViewProps {
  currentUser: AuthUser;
}

export function EmailWorkspaceView({ currentUser }: EmailWorkspaceViewProps) {
  const canCompose = currentUser.role !== 'viewer';

  const [dispatches, setDispatches] = useState<EmailDispatchDTO[]>([]);
  const [accounts, setAccounts] = useState<ManagedAccountDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [toEmail, setToEmail] = useState('');
  const [purpose, setPurpose] = useState<EmailDispatchDTO['purpose']>('daily_project');
  const [accountId, setAccountId] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const [checkResult, setCheckResult] = useState<EmailCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [composedSuccess, setComposedSuccess] = useState<EmailDispatchDTO | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [emailRes, accRes] = await Promise.all([
        api.getEmails(),
        api.getAccounts({ pageSize: 100 }),
      ]);
      setDispatches(emailRes.dispatches);
      setAccounts(accRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load email workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleVerifyEmail() {
    if (!toEmail.trim()) return;
    setChecking(true);
    setError(null);
    try {
      const res = await api.checkEmail(toEmail);
      setCheckResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification check failed.');
    } finally {
      setChecking(false);
    }
  }

  function applyTemplate(nextPurpose: EmailDispatchDTO['purpose']) {
    setPurpose(nextPurpose);
    const linked = accounts.find((a) => a.id === accountId);
    const label = linked ? `${linked.projectName} (@${linked.username})` : 'Daily Project';
    if (nextPurpose === 'verification') {
      setSubject(`Verification Checklist Confirmation — ${label}`);
      setBody(
        `Hello,\n\nPlease confirm completion of email, phone, and required identity verification steps for ${label} so we can update the compliance record.\n\nThank you.`,
      );
    } else if (nextPurpose === 'daily_project') {
      setSubject(`Daily Project Status Update — ${label}`);
      setBody(
        `Hello,\n\nHere is today's operational update for ${label}. All active listings and location targets have been reviewed and synced.\n\nBest regards,`,
      );
    } else if (nextPurpose === 'client_update') {
      setSubject(`Client Account & Listing Summary — ${label}`);
      setBody(
        `Hello,\n\nYour project account and scheduled listings are ready for review. Please reply with any location or copy updates.\n\nRegards,`,
      );
    } else {
      setSubject(`Compliance Notice — ${label}`);
      setBody(
        `Hello,\n\nA compliance review note has been logged for ${label}. Please review your account verification status.\n\nThank you.`,
      );
    }
  }

  async function handleComposeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canCompose) return;
    setSending(true);
    setError(null);
    setComposedSuccess(null);
    try {
      const res = await api.composeEmail({
        toEmail,
        subject,
        body,
        purpose,
        accountId: accountId || undefined,
      });
      setCheckResult(res.emailCheck);
      setComposedSuccess(res.dispatch);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not prepare email.');
    } finally {
      setSending(false);
    }
  }

  async function handleCopy(dispatch: EmailDispatchDTO) {
    const full = `To: ${dispatch.toEmail}\nSubject: ${dispatch.subject}\n\n${dispatch.body}`;
    await navigator.clipboard.writeText(full);
    setCopiedId(dispatch.id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="p-4 glass-panel border-red-200 rounded-xl text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="glass-panel rounded-xl p-6 space-y-5">
        <div className="border-b border-slate-200/60 pb-4">
          <h2 className="text-base font-bold text-slate-900">
            Universal Email Verification &amp; Daily Project Composer
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Enter any valid email address (Gmail, Outlook, Yahoo, or custom company domains) to verify active DNS MX mail servers and log daily project or verification emails.
          </p>
        </div>

        <form onSubmit={handleComposeSubmit} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Recipient Email (any domain)
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  required
                  value={toEmail}
                  onChange={(e) => {
                    setToEmail(e.target.value);
                    setCheckResult(null);
                  }}
                  placeholder="client@gmail.com or partner@company.com"
                  className="flex-1 h-10 px-3 text-sm glass-input rounded-lg"
                />
                <button
                  type="button"
                  disabled={checking || !toEmail.trim()}
                  onClick={handleVerifyEmail}
                  className="h-10 px-4 text-xs font-semibold text-slate-800 bg-white/80 border border-white hover:bg-white rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {checking ? 'Checking MX...' : 'Verify Email MX'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Link Account / Project (optional)
              </label>
              <select
                value={accountId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setAccountId(nextId);
                  const matched = accounts.find((a) => a.id === nextId);
                  if (matched && !toEmail) {
                    setToEmail(matched.email);
                  }
                }}
                className="w-full h-10 px-2.5 text-sm glass-input rounded-lg"
              >
                <option value="">Standalone Daily Email</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.username} — {acc.email}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {checkResult && (
            <div
              className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                checkResult.hasMxRecords
                  ? 'bg-emerald-50/85 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50/85 border-amber-200 text-amber-800'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{checkResult.statusMessage}</span>
              </div>
              {checkResult.mxHosts.length > 0 && (
                <span className="font-mono text-xs">MX: {checkResult.mxHosts[0]}</span>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Workflow Template
              </label>
              <select
                value={purpose}
                onChange={(e) => applyTemplate(e.target.value as EmailDispatchDTO['purpose'])}
                className="w-full h-10 px-2.5 text-sm glass-input rounded-lg"
              >
                <option value="daily_project">Daily Project Update</option>
                <option value="verification">Verification Request</option>
                <option value="client_update">Client Follow-Up</option>
                <option value="compliance_notice">Compliance Notice</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Subject
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Daily project update or verification confirmation"
                className="w-full h-10 px-3 text-sm glass-input rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Message Body
            </label>
            <textarea
              rows={5}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your message..."
              className="w-full p-3 text-sm glass-input rounded-lg"
            />
          </div>

          {canCompose && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={sending}
                className="h-10 px-4 inline-flex items-center gap-2 text-xs font-semibold text-white bg-blue-700/95 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60 shadow-[0_4px_14px_rgba(29,78,216,0.25),inset_0_1px_0_rgba(255,255,255,0.28)]"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{sending ? 'Verifying & Logging...' : 'Verify Domain & Save Email Log'}</span>
              </button>

              {composedSuccess && (
                <a
                  href={`mailto:${encodeURIComponent(composedSuccess.toEmail)}?subject=${encodeURIComponent(composedSuccess.subject)}&body=${encodeURIComponent(composedSuccess.body)}`}
                  className="h-10 px-4 inline-flex items-center gap-2 text-xs font-semibold text-slate-800 bg-white/80 border border-white hover:bg-white rounded-lg"
                >
                  <span>Open in Your Mail App</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </form>
      </section>

      {/* Logged Email Dispatches */}
      <section className="glass-panel rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/70">
          <h3 className="text-sm font-semibold text-slate-900">Email Verification &amp; Dispatch Log</h3>
        </div>
        {loading ? (
          <div className="p-6 text-xs text-slate-600">Loading email log...</div>
        ) : dispatches.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-600">
            No emails logged yet. Verify any email address above to log and send via your mail client.
          </div>
        ) : (
          <div className="divide-y divide-slate-200/50">
            {dispatches.map((d) => (
              <div key={d.id} className="p-4 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900">{d.toEmail}</span>
                    <span aria-hidden="true">·</span>
                    <span className={d.domainVerified ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                      {d.domainVerified ? 'MX Verified' : 'Syntax Valid'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-600">{d.purpose}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {formatTimestamp(d.createdAt)}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-900">{d.subject}</div>
                  <div className="text-xs text-slate-600 line-clamp-2">{d.body}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(d)}
                    className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 bg-white/75 border border-white hover:bg-white rounded-lg cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedId === d.id ? 'Copied' : 'Copy'}</span>
                  </button>
                  <a
                    href={`mailto:${encodeURIComponent(d.toEmail)}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`}
                    className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-blue-800 border border-blue-200/80 bg-blue-50/85 hover:bg-blue-100 rounded-lg"
                  >
                    <span>Send</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
