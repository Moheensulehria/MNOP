import React, { useCallback, useEffect, useState } from 'react';
import { Download, Upload, UserPlus, Package } from 'lucide-react';
import { api } from '../lib/api';
import { formatTimestamp } from '../lib/format';
import type { AuthUser, UserRole } from '../types';

export function AdminSecurityView() {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [encryptionConfigured, setEncryptionConfigured] = useState(false);
  const [fingerprint, setFingerprint] = useState('');
  const [envPasscodeActive, setEnvPasscodeActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add User Form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('manager');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminUsers();
      setUsers(res.users);
      setEncryptionConfigured(res.encryptionKeyConfigured);
      setFingerprint(res.encryptionKeyFingerprint);
      setEnvPasscodeActive(res.envPasscodeActive);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load security configuration.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setCreating(true);
    try {
      await api.createAdminUser({ name, email, role, password });
      setName('');
      setEmail('');
      setPassword('');
      setFeedback('Dashboard operator added with scrypt-hashed password.');
      await loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create user.');
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdateUser(id: string, patch: { role?: UserRole; active?: boolean }) {
    setError(null);
    try {
      await api.updateAdminUser(id, patch);
      await loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update user.');
    }
  }

  async function handleExportBackup() {
    setError(null);
    setFeedback(null);
    try {
      const snapshot = await api.exportBackup();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `meridian-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback('Encrypted backup snapshot downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup export failed.');
    }
  }

  async function handleDownloadZip() {
    setError(null);
    setFeedback(null);
    try {
      await api.downloadPublishZip();
      setFeedback('Ready-to-publish archive (meridian-publish-ready.zip) downloaded. Extract and upload all files to any web host.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download publish archive.');
    }
  }

  async function handleRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFeedback(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const res = await api.restoreBackup(parsed);
      setFeedback(
        `Backup restored: ${res.accountsCount} accounts and ${res.advertisementsCount} listings.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup restore failed.');
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="p-4 glass-panel border-red-200 rounded-xl text-sm text-red-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-4 glass-panel border-blue-200 rounded-xl text-sm text-blue-800">
          {feedback}
        </div>
      )}

      {/* Key & Backup Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="glass-panel rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Cryptographic &amp; Secret Status</h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-200/60">
              <span className="text-slate-600">Credential Encryption Cipher</span>
              <span className="font-mono text-slate-900">AES-256-GCM</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200/60">
              <span className="text-slate-600">Active Key Fingerprint</span>
              <span className="font-mono text-slate-900">{fingerprint || '—'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200/60">
              <span className="text-slate-600">CREDENTIAL_ENCRYPTION_KEY Secret</span>
              <span className={encryptionConfigured ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {encryptionConfigured ? 'Configured in Environment' : 'Ephemeral Session Key (Set in Secrets)'}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-600">ADMIN_PASSCODE Override</span>
              <span className="text-slate-900 font-medium">
                {envPasscodeActive ? 'Enabled' : 'Disabled (Using Claimed Admin)'}
              </span>
            </div>
          </div>
        </section>

        <section className="glass-panel rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Backup, Recovery &amp; Static Package</h2>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Export/restore encrypted JSON snapshots, or download the ready-to-extract static site ZIP for direct publishing.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExportBackup}
              className="h-9 px-4 inline-flex items-center gap-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON Snapshot</span>
            </button>

            <label className="h-9 px-4 inline-flex items-center gap-2 text-xs font-semibold text-slate-800 bg-white/80 border border-white hover:bg-white rounded-lg cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Restore Snapshot</span>
              <input
                type="file"
                accept="application/json"
                onChange={handleRestoreFile}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleDownloadZip}
              className="h-9 px-4 inline-flex items-center gap-2 text-xs font-semibold text-blue-800 bg-blue-50/90 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              <span>Download Static ZIP</span>
            </button>
          </div>
        </section>
      </div>

      {/* RBAC User Management */}
      <section className="glass-panel rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/70">
          <h2 className="text-sm font-semibold text-slate-900">Role-Based Access Control (RBAC)</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Admin: full control · Manager: accounts &amp; listings · Reviewer: approvals · Viewer: read-only
          </p>
        </div>

        <form onSubmit={handleCreateUser} className="p-5 border-b border-white/70 bg-white/35 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex Rivera"
              className="w-full h-9 px-3 text-xs glass-input rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Work Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@company.org"
              className="w-full h-9 px-3 text-xs glass-input rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full h-9 px-2.5 text-xs glass-input rounded-lg"
            >
              <option value="manager">Manager</option>
              <option value="reviewer">Reviewer</option>
              <option value="viewer">Viewer</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Password (min 10 chars)</label>
            <input
              type="password"
              required
              minLength={10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full h-9 px-3 text-xs glass-input rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="h-9 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-blue-700/95 hover:bg-blue-800 rounded-lg cursor-pointer shadow-[0_4px_14px_rgba(29,78,216,0.25),inset_0_1px_0_rgba(255,255,255,0.28)]"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add Operator</span>
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/60 bg-white/40 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Operator</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Last Login</th>
                <th className="py-3 px-4 text-right">Access Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-slate-600">
                    Loading operators...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-slate-600">
                    No database operators created yet (using environment passcode admin).
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{u.name}</div>
                      <div className="text-slate-600">{u.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={u.role}
                        onChange={(e) => handleUpdateUser(u.id, { role: e.target.value as UserRole })}
                        className="h-8 px-2 text-xs glass-input rounded-lg"
                      >
                        <option value="admin">admin</option>
                        <option value="manager">manager</option>
                        <option value="reviewer">reviewer</option>
                        <option value="viewer">viewer</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">
                      {formatTimestamp(u.lastLoginAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleUpdateUser(u.id, { active: !u.active })}
                        className={`h-8 px-3 text-xs font-medium border rounded-lg cursor-pointer bg-white/75 ${
                          u.active
                            ? 'text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                            : 'text-red-700 border-red-200 hover:bg-red-50'
                        }`}
                      >
                        {u.active ? 'Active (Disable)' : 'Disabled (Enable)'}
                      </button>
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
