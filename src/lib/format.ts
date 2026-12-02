import type {
  AccountLifecycleStatus,
  AdStatus,
  RegistrationStatus,
  VerificationStatus,
} from '../types';

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function registrationStatusDisplay(status: RegistrationStatus): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'registered':
      return { label: 'Registered', tone: 'text-emerald-700' };
    case 'pending_manual':
      return { label: 'Pending Manual', tone: 'text-amber-700' };
    default:
      return { label: 'Unregistered', tone: 'text-slate-600' };
  }
}

export function verificationStatusDisplay(status: VerificationStatus): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'verified':
      return { label: 'Verified', tone: 'text-emerald-700' };
    case 'pending_verification':
      return { label: 'Pending Steps', tone: 'text-amber-700' };
    case 'action_required':
      return { label: 'Action Required', tone: 'text-red-700' };
    default:
      return { label: 'Unverified', tone: 'text-slate-600' };
  }
}

export function lifecycleStatusDisplay(status: AccountLifecycleStatus): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'active':
      return { label: 'Active', tone: 'text-emerald-700' };
    case 'suspended':
      return { label: 'Suspended', tone: 'text-red-700' };
    case 'deactivated':
      return { label: 'Deactivated', tone: 'text-slate-600' };
    default:
      return { label: 'Archived', tone: 'text-slate-500' };
  }
}

export function adStatusDisplay(status: AdStatus): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'published_manual':
      return { label: 'Published (Manual)', tone: 'text-emerald-700' };
    case 'approved':
      return { label: 'Approved Ready', tone: 'text-blue-700' };
    case 'pending_review':
      return { label: 'Pending Review', tone: 'text-amber-700' };
    case 'rejected':
      return { label: 'Rejected', tone: 'text-red-700' };
    case 'removed':
      return { label: 'Removed', tone: 'text-slate-500' };
    default:
      return { label: 'Draft', tone: 'text-slate-700' };
  }
}
