import React, { useState } from 'react';
import { ShieldCheck, Lock } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { AuthStatus, AuthUser } from '../types';

interface AuthGateProps {
  authStatus: AuthStatus;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthGate({ authStatus, onAuthenticated }: AuthGateProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBootstrap = authStatus.requiresBootstrap;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isBootstrap) {
        const res = await api.bootstrapAdmin({ name, email, password });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await api.login({ email, password });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen glass-canvas flex flex-col justify-center items-center px-6 py-12">
      <div className="w-full max-w-md glass-panel rounded-2xl p-8">
        <div className="flex items-center gap-2.5 text-slate-900 mb-2">
          {isBootstrap ? (
            <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0" />
          ) : (
            <Lock className="w-5 h-5 text-blue-700 shrink-0" />
          )}
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Meridian Operations Console
          </h1>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          {isBootstrap
            ? 'Claim the initial workspace administrator account. This setup locks permanently once an administrator is created.'
            : authStatus.envPasscodeActive
              ? 'Sign in with your dashboard account or configured environment administrator passcode.'
              : 'Sign in with your authorized workspace credentials to manage accounts, verifications, and listings.'}
        </p>

        {error && (
          <div
            role="alert"
            className="mb-5 px-3.5 py-2.5 text-sm text-red-700 bg-red-50/90 border border-red-200 rounded-lg"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isBootstrap && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Administrator Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jordan Taylor"
                className="w-full h-10 px-3 text-sm glass-input rounded-lg text-slate-900"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
              {authStatus.envPasscodeActive && !isBootstrap
                ? 'Work Email (optional when using admin passcode)'
                : 'Work Email'}
            </label>
            <input
              id="auth-email"
              type="email"
              required={isBootstrap || !authStatus.envPasscodeActive}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@company.org"
              className="w-full h-10 px-3 text-sm glass-input rounded-lg text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
              {isBootstrap ? 'Create Password (min 10 characters)' : 'Password or Passcode'}
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={isBootstrap ? 10 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full h-10 px-3 text-sm glass-input rounded-lg text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 px-4 text-sm font-semibold text-white bg-blue-700/95 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-all cursor-pointer shadow-[0_6px_18px_rgba(29,78,216,0.28),inset_0_1px_0_rgba(255,255,255,0.28)]"
          >
            {submitting
              ? 'Verifying...'
              : isBootstrap
                ? 'Claim Workspace Admin'
                : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-300/50 text-xs text-slate-600 leading-relaxed">
          Session tokens stay in memory only. Account credentials are encrypted at rest with AES-256-GCM.
        </div>
      </div>
    </div>
  );
}
