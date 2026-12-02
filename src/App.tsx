import React, { useEffect, useState } from 'react';
import { api, setAuthToken } from './lib/api';
import { AuthGate } from './components/AuthGate';
import { Sidebar, type NavSection } from './components/Sidebar';
import { OverviewView } from './components/OverviewView';
import { AccountsView } from './components/AccountsView';
import { AdsView } from './components/AdsView';
import { EmailWorkspaceView } from './components/EmailWorkspaceView';
import { JobsAndLogsView } from './components/JobsAndLogsView';
import { AdminSecurityView } from './components/AdminSecurityView';
import type { AuthStatus, AuthUser, USStateInfo } from './types';

const SECTION_LABELS: Record<NavSection, string> = {
  overview: 'Overview',
  accounts: 'Accounts & Daily Projects',
  ads: 'Listings & Advertisements',
  emails: 'Email Verification & Composer',
  jobs: 'Background Jobs & Audit Logs',
  security: 'Security, RBAC & Backups',
};

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [usStates, setUsStates] = useState<USStateInfo[]>([]);
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [bootError, setBootError] = useState<string | null>(null);

  useEffect(() => {
    api
      .authStatus()
      .then(setAuthStatus)
      .catch((err) => {
        setBootError(err instanceof Error ? err.message : 'Unable to reach server.');
      });
  }, []);

  useEffect(() => {
    if (!user) return;
    api
      .getLocations()
      .then((res) => setUsStates(res.states))
      .catch(() => {});
  }, [user]);

  async function handleSignOut() {
    try {
      await api.logout();
    } catch {
      // Ignore network errors on sign out
    }
    setAuthToken(null);
    setUser(null);
    const nextStatus = await api.authStatus().catch(() => authStatus);
    if (nextStatus) setAuthStatus(nextStatus);
  }

  if (bootError) {
    return (
      <div className="min-h-screen flex items-center justify-center glass-canvas p-6">
        <div className="max-w-md w-full glass-panel border-red-200 rounded-xl p-6 text-sm text-red-700">
          {bootError}
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen flex items-center justify-center glass-canvas text-sm text-slate-600">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return <AuthGate authStatus={authStatus} onAuthenticated={setUser} />;
  }

  return (
    <div className="min-h-screen glass-canvas text-slate-900 flex flex-col md:flex-row">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        user={user}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-6 glass-topbar flex items-center justify-between gap-8 shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-500 whitespace-nowrap">Operations</span>
            <span className="text-slate-400" aria-hidden="true">/</span>
            <h1 className="font-semibold text-slate-900 truncate">
              {SECTION_LABELS[activeSection]}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeSection !== 'ads' && (
              <button
                type="button"
                onClick={() => setActiveSection('ads')}
                className="h-9 px-4 text-xs font-semibold text-white bg-blue-700/95 hover:bg-blue-800 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-[0_4px_14px_rgba(29,78,216,0.25),inset_0_1px_0_rgba(255,255,255,0.28)]"
              >
                Manage Listings
              </button>
            )}
            {activeSection === 'ads' && (
              <button
                type="button"
                onClick={() => setActiveSection('accounts')}
                className="h-9 px-4 text-xs font-semibold text-slate-800 bg-white/75 border border-white/90 hover:bg-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                View Accounts
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {activeSection === 'overview' && <OverviewView onNavigate={setActiveSection} />}
          {activeSection === 'accounts' && (
            <AccountsView currentUser={user} usStates={usStates} />
          )}
          {activeSection === 'ads' && <AdsView currentUser={user} usStates={usStates} />}
          {activeSection === 'emails' && <EmailWorkspaceView currentUser={user} />}
          {activeSection === 'jobs' && <JobsAndLogsView currentUser={user} />}
          {activeSection === 'security' && user.role === 'admin' && <AdminSecurityView />}
        </main>
      </div>
    </div>
  );
}
