import React from 'react';
import {
  LayoutDashboard,
  Users,
  FileText,
  Mail,
  Activity,
  Shield,
  LogOut,
} from 'lucide-react';
import type { AuthUser } from '../types';

export type NavSection =
  | 'overview'
  | 'accounts'
  | 'ads'
  | 'emails'
  | 'jobs'
  | 'security';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  user: AuthUser;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'accounts', label: 'Accounts & Projects', icon: Users },
  { id: 'ads', label: 'Listings & Ads', icon: FileText },
  { id: 'emails', label: 'Email & Verification', icon: Mail },
  { id: 'jobs', label: 'Jobs & Audit Logs', icon: Activity },
  { id: 'security', label: 'Security & RBAC', icon: Shield, adminOnly: true },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  user,
  onSignOut,
}: SidebarProps) {
  return (
    <aside className="w-64 shrink-0 glass-sidebar flex flex-col justify-between min-h-screen">
      <div>
        <div className="h-14 px-5 flex items-center border-b border-white/60">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Meridian Ops
          </span>
        </div>

        <nav aria-label="Workspace navigation" className="p-3 space-y-1">
          {NAV_ITEMS.filter((item) => !item.adminOnly || user.role === 'admin').map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`w-full h-10 px-3 flex items-center gap-3 text-sm font-medium rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-white/85 text-blue-800 shadow-sm border border-white/90'
                    : 'text-slate-700 hover:bg-white/50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-white/60 space-y-3">
        <div className="text-xs space-y-0.5">
          <div className="font-semibold text-slate-900 truncate">{user.name}</div>
          <div className="text-slate-600 truncate">
            <span>{user.email}</span>
            <span aria-hidden="true"> · </span>
            <span className="capitalize font-medium text-slate-800">{user.role}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full h-9 px-3 flex items-center justify-center gap-2 text-xs font-medium text-slate-800 bg-white/75 border border-white/90 hover:bg-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shadow-xs"
        >
          <LogOut className="w-3.5 h-3.5 text-slate-500" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}
