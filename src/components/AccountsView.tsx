import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  Plus,
  Upload,
  Download,
  ExternalLink,
  X,
  ArrowUpDown,
  ShieldAlert,
  KeyRound,
  Trash2,
  Pencil,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  formatShortDate,
  formatTimestamp,
  lifecycleStatusDisplay,
  registrationStatusDisplay,
  verificationStatusDisplay,
} from '../lib/format';
import type {
  AccountLifecycleStatus,
  AuthUser,
  EmailCheckResult,
  ManagedAccountDTO,
  ProjectPlatform,
  RegistrationStatus,
  USStateInfo,
} from '../types';

interface AccountsViewProps {
  currentUser: AuthUser;
  usStates: USStateInfo[];
}

const PLATFORMS: ProjectPlatform[] = [
  'Daily Project',
  'MegaPersonals',
  'Client Outreach',
  'Marketplace',
  'Social Media',
  'Custom',
];

export function AccountsView({ currentUser, usStates }: AccountsViewProps) {
  const canMutate = currentUser.role === 'admin' || currentUser.role === 'manager';
  const canReview = canMutate || currentUser.role === 'reviewer';

  const [accounts, setAccounts] = useState<ManagedAccountDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search, Filters, Sorting
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState('all');
  const [regFilter, setRegFilter] = useState('all');
  const [verFilter, setVerFilter] = useState('all');
  const [lifecycleFilter, setLifecycleFilter] = useState('all');
  const [stateFilter, setStateFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'createdAt' | 'username' | 'lastActivityAt' | 'verificationStatus'>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Modals & Inspector
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<ManagedAccountDTO | null>(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<ManagedAccountDTO | null>(null);

  // Create / Edit Account Form State
  const [formPlatform, setFormPlatform] = useState<ProjectPlatform>('Daily Project');
  const [formProjectName, setFormProjectName] = useState('Daily Operations');
  const [formUsername, setFormUsername] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formExtId, setFormExtId] = useState('');
  const [formRegStatus, setFormRegStatus] = useState<RegistrationStatus>('pending_manual');
  const [formStateCode, setFormStateCode] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formCredLabel, setFormCredLabel] = useState('');
  const [formCredSecret, setFormCredSecret] = useState('');
  const [emailCheckPreview, setEmailCheckPreview] = useState<EmailCheckResult | null>(null);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);

  // Bulk Import State
  const [bulkText, setBulkText] = useState('');
  const [bulkResult, setBulkResult] = useState<{
    importedCount: number;
    skippedCount: number;
    skipped: Array<{ row: number; reason: string; username?: string; email?: string }>;
  } | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  // Inspector States
  const [verNotesInput, setVerNotesInput] = useState('');
  const [verMethodInput, setVerMethodInput] = useState<'manual_portal' | 'authorized_partner_api'>('manual_portal');
  const [credLabelInput, setCredLabelInput] = useState('');
  const [credSecretInput, setCredSecretInput] = useState('');
  const [warningInput, setWarningInput] = useState('');
  const [inspectorBusy, setInspectorBusy] = useState(false);
  const [inspectorFeedback, setInspectorFeedback] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAccounts({
        search,
        platform: platformFilter,
        registrationStatus: regFilter,
        verificationStatus: verFilter,
        lifecycleStatus: lifecycleFilter,
        stateCode: stateFilter,
        sortBy,
        sortDir,
        page,
        pageSize: 8,
      });
      setAccounts(res.items);
      setTotal(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
      setSelectedAccount((prev) => {
        if (!prev) return null;
        return res.items.find((item) => item.id === prev.id) ?? prev;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load accounts.');
    } finally {
      setLoading(false);
    }
  }, [search, platformFilter, regFilter, verFilter, lifecycleFilter, stateFilter, sortBy, sortDir, page]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    if (selectedAccount) {
      setVerNotesInput(selectedAccount.verification.verificationNotes || '');
      setVerMethodInput(selectedAccount.verification.verificationMethod || 'manual_portal');
    }
  }, [selectedAccount]);

  function toggleSort(column: typeof sortBy) {
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDir('asc');
    }
  }

  const selectedStateCities =
    usStates.find((s) => s.code === formStateCode)?.cities ?? [];

  function openCreateAccountModal() {
    setEditingAccount(null);
    setFormPlatform('Daily Project');
    setFormProjectName('Daily Operations');
    setFormUsername('');
    setFormEmail('');
    setFormExtId('');
    setFormRegStatus('pending_manual');
    setFormStateCode('');
    setFormCity('');
    setFormCredLabel('');
    setFormCredSecret('');
    setEmailCheckPreview(null);
    setCreateError(null);
    setShowCreateModal(true);
  }

  function openEditAccountModal(acc: ManagedAccountDTO) {
    setEditingAccount(acc);
    setFormPlatform(acc.platform);
    setFormProjectName(acc.projectName);
    setFormUsername(acc.username);
    setFormEmail(acc.email);
    setFormExtId(acc.externalAccountId);
    setFormRegStatus(acc.registrationStatus);
    setFormStateCode(acc.defaultLocation?.stateCode || '');
    setFormCity(acc.defaultLocation?.city || '');
    setFormCredLabel('');
    setFormCredSecret('');
    setEmailCheckPreview(null);
    setCreateError(null);
    setShowCreateModal(true);
  }

  async function handleCheckEmailPreview() {
    if (!formEmail.trim()) return;
    setCheckingEmail(true);
    try {
      const res = await api.checkEmail(formEmail);
      setEmailCheckPreview(res);
    } catch {
      setEmailCheckPreview(null);
    } finally {
      setCheckingEmail(false);
    }
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setSavingAccount(true);
    try {
      if (editingAccount) {
        const res = await api.updateAccount(editingAccount.id, {
          username: formUsername,
          email: formEmail,
          externalAccountId: formExtId,
          platform: formPlatform,
          projectName: formProjectName,
          stateCode: formStateCode,
          city: formCity,
        });
        setSelectedAccount(res.account);
      } else {
        await api.createAccount({
          username: formUsername,
          email: formEmail,
          externalAccountId: formExtId || undefined,
          platform: formPlatform,
          projectName: formProjectName,
          registrationStatus: formRegStatus,
          stateCode: formStateCode || undefined,
          city: formCity || undefined,
          credentialSecret: formCredSecret || undefined,
          credentialLabel: formCredLabel || undefined,
        });
        setPage(1);
      }
      setShowCreateModal(false);
      await loadAccounts();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not save account.');
    } finally {
      setSavingAccount(false);
    }
  }

  function parseBulkInput(raw: string): Array<Record<string, unknown>> {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      const parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed)) throw new Error('JSON import must be an array of objects.');
      return parsed;
    }
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return [];
    const headerParts = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const hasHeader = headerParts.includes('username') && headerParts.includes('email');
    const dataLines = hasHeader ? lines.slice(1) : lines;

    return dataLines.map((line) => {
      const cols = line.split(',').map((c) => c.trim());
      if (hasHeader) {
        const obj: Record<string, unknown> = {};
        headerParts.forEach((key, idx) => {
          if (key === 'statecode' || key === 'state') obj.stateCode = cols[idx] ?? '';
          else if (key === 'externalaccountid' || key === 'external_id') obj.externalAccountId = cols[idx] ?? '';
          else if (key === 'registrationstatus') obj.registrationStatus = cols[idx] ?? '';
          else if (key === 'projectname') obj.projectName = cols[idx] ?? '';
          else obj[key] = cols[idx] ?? '';
        });
        return obj;
      }
      return {
        username: cols[0] ?? '',
        email: cols[1] ?? '',
        externalAccountId: cols[2] ?? '',
        stateCode: cols[3] ?? '',
        city: cols[4] ?? '',
        registrationStatus: cols[5] ?? 'pending_manual',
      };
    });
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    setBulkError(null);
    setBulkResult(null);
    setImporting(true);
    try {
      const records = parseBulkInput(bulkText);
      if (records.length === 0) {
        throw new Error('Paste at least one CSV row or JSON record.');
      }
      const res = await api.bulkImportAccounts(records);
      setBulkResult({
        importedCount: res.importedCount,
        skippedCount: res.skippedCount,
        skipped: res.skipped,
      });
      await loadAccounts();
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setImporting(false);
    }
  }

  async function handleVerificationToggle(
    field: 'emailVerified' | 'platformRegistered' | 'phoneVerified' | 'ageIdentityVerified',
    value: boolean,
  ) {
    if (!selectedAccount || !canReview) return;
    setInspectorBusy(true);
    setInspectorFeedback(null);
    try {
      const res = await api.updateVerification(selectedAccount.id, { [field]: value });
      setSelectedAccount(res.account);
      setInspectorFeedback('Verification status updated.');
      await loadAccounts();
    } catch (err) {
      setInspectorFeedback(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setInspectorBusy(false);
    }
  }

  async function handleSaveVerificationNotes(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAccount || !canReview) return;
    setInspectorBusy(true);
    setInspectorFeedback(null);
    try {
      const res = await api.updateVerification(selectedAccount.id, {
        verificationMethod: verMethodInput,
        verificationNotes: verNotesInput,
      });
      setSelectedAccount(res.account);
      setInspectorFeedback('Verification method and notes saved.');
      await loadAccounts();
    } catch (err) {
      setInspectorFeedback(err instanceof Error ? err.message : 'Could not save notes.');
    } finally {
      setInspectorBusy(false);
    }
  }

  async function handleRotateCredential(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAccount || !canMutate) return;
    setInspectorBusy(true);
    setInspectorFeedback(null);
    try {
      const res = await api.updateCredential(selectedAccount.id, {
        label: credLabelInput || 'Authorized Access Reference',
        secret: credSecretInput,
      });
      setSelectedAccount(res.account);
      setCredSecretInput('');
      setCredLabelInput('');
      setInspectorFeedback('Credential encrypted with AES-256-GCM and stored.');
      await loadAccounts();
    } catch (err) {
      setInspectorFeedback(err instanceof Error ? err.message : 'Failed to store credential.');
    } finally {
      setInspectorBusy(false);
    }
  }

  async function handleLifecycleChange(lifecycleStatus: AccountLifecycleStatus) {
    if (!selectedAccount || !canReview) return;
    setInspectorBusy(true);
    setInspectorFeedback(null);
    try {
      const res = await api.updateAccountStatus(selectedAccount.id, { lifecycleStatus });
      setSelectedAccount(res.account);
      setInspectorFeedback(`Account marked as ${lifecycleStatus}.`);
      await loadAccounts();
    } catch (err) {
      setInspectorFeedback(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setInspectorBusy(false);
    }
  }

  async function handleAddWarning(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAccount || !warningInput.trim() || !canReview) return;
    setInspectorBusy(true);
    try {
      const nextWarnings = [...selectedAccount.warnings, warningInput.trim()];
      const res = await api.updateAccountStatus(selectedAccount.id, { warnings: nextWarnings });
      setSelectedAccount(res.account);
      setWarningInput('');
      await loadAccounts();
    } catch (err) {
      setInspectorFeedback(err instanceof Error ? err.message : 'Failed to add warning.');
    } finally {
      setInspectorBusy(false);
    }
  }

  async function handleClearWarning(idx: number) {
    if (!selectedAccount || !canReview) return;
    setInspectorBusy(true);
    try {
      const nextWarnings = selectedAccount.warnings.filter((_, i) => i !== idx);
      const res = await api.updateAccountStatus(selectedAccount.id, { warnings: nextWarnings });
      setSelectedAccount(res.account);
      await loadAccounts();
    } finally {
      setInspectorBusy(false);
    }
  }

  async function handleDeleteAccount(id: string) {
    if (!canMutate) return;
    setInspectorBusy(true);
    try {
      await api.deleteAccount(id);
      setSelectedAccount(null);
      await loadAccounts();
    } catch (err) {
      setInspectorFeedback(err instanceof Error ? err.message : 'Failed to remove account.');
    } finally {
      setInspectorBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="glass-panel rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search username, email, project, ID, or city..."
              className="w-full h-10 pl-9 pr-3 text-sm glass-input rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => api.exportAccountsCsv()}
              className="h-10 px-3.5 flex items-center gap-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            {canMutate && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setBulkResult(null);
                    setBulkError(null);
                    setShowBulkModal(true);
                  }}
                  className="h-10 px-4 flex items-center gap-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Bulk Import</span>
                </button>
                <button
                  type="button"
                  onClick={openCreateAccountModal}
                  className="h-10 px-4 flex items-center gap-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Account</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-3 border-t border-slate-100">
          <div>
            <label htmlFor="filter-platform" className="block text-xs font-medium text-slate-500 mb-1">
              Platform / Project
            </label>
            <select
              id="filter-platform"
              value={platformFilter}
              onChange={(e) => {
                setPlatformFilter(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 px-2.5 text-xs glass-input rounded-lg text-slate-800"
            >
              <option value="all">All Platforms</option>
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-reg" className="block text-xs font-medium text-slate-500 mb-1">
              Registration
            </label>
            <select
              id="filter-reg"
              value={regFilter}
              onChange={(e) => {
                setRegFilter(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 px-2.5 text-xs glass-input rounded-lg text-slate-800"
            >
              <option value="all">All Registration States</option>
              <option value="registered">Registered</option>
              <option value="pending_manual">Pending Manual</option>
              <option value="unregistered">Unregistered</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-ver" className="block text-xs font-medium text-slate-500 mb-1">
              Verification
            </label>
            <select
              id="filter-ver"
              value={verFilter}
              onChange={(e) => {
                setVerFilter(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 px-2.5 text-xs glass-input rounded-lg text-slate-800"
            >
              <option value="all">All Verification States</option>
              <option value="verified">Verified</option>
              <option value="pending_verification">Pending Steps</option>
              <option value="action_required">Action Required</option>
              <option value="unverified">Unverified</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-lifecycle" className="block text-xs font-medium text-slate-500 mb-1">
              Account Status
            </label>
            <select
              id="filter-lifecycle"
              value={lifecycleFilter}
              onChange={(e) => {
                setLifecycleFilter(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 px-2.5 text-xs glass-input rounded-lg text-slate-800"
            >
              <option value="all">All Lifecycle States</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="deactivated">Deactivated</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-state" className="block text-xs font-medium text-slate-500 mb-1">
              US Target State
            </label>
            <select
              id="filter-state"
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 px-2.5 text-xs glass-input rounded-lg text-slate-800"
            >
              <option value="ALL">All US States</option>
              {usStates.map((st) => (
                <option key={st.code} value={st.code}>
                  {st.name} ({st.code})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      {/* High-Density Data Table */}
      <div className="glass-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/60 bg-white/40 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('username')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    <span>Account &amp; Project</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">Registration</th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('verificationStatus')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    <span>Verification</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">Listings</th>
                <th className="py-3 px-4">US Location</th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('createdAt')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    <span>Created</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('lastActivityAt')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    <span>Last Activity</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                [1, 2, 3, 4].map((n) => (
                  <tr key={n}>
                    <td colSpan={8} className="py-3.5 px-4">
                      <div className="h-5 bg-slate-100 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : accounts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    <div className="text-sm font-medium text-slate-900">
                      No accounts match the active filters
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Adjust filters or add an account record using any valid email address.
                    </p>
                  </td>
                </tr>
              ) : (
                accounts.map((acc) => {
                  const reg = registrationStatusDisplay(acc.registrationStatus);
                  const ver = verificationStatusDisplay(acc.verificationStatus);
                  const life = lifecycleStatusDisplay(acc.lifecycleStatus);
                  const isSelected = selectedAccount?.id === acc.id;

                  return (
                    <tr
                      key={acc.id}
                      onClick={() => {
                        setSelectedAccount(acc);
                        setInspectorFeedback(null);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {acc.username}
                          <span className="ml-2 text-xs font-normal text-slate-500">
                            {acc.platform} · {acc.projectName}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          <span className="font-mono tabular-nums">{acc.externalAccountId}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{acc.email}</span>
                        </div>
                        {acc.warnings.length > 0 && (
                          <div className="mt-0.5 text-xs text-amber-700 font-medium">
                            Warning: {acc.warnings[0]}
                          </div>
                        )}
                      </td>
                      <td className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${reg.tone}`}>
                        {reg.label}
                      </td>
                      <td className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${ver.tone}`}>
                        {ver.label}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 font-mono tabular-nums whitespace-nowrap">
                        {acc.adSummary?.published ?? 0} pub / {acc.adSummary?.total ?? 0} total
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {acc.defaultLocation
                          ? `${acc.defaultLocation.city}, ${acc.defaultLocation.stateCode}`
                          : 'Unassigned'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap">
                        {formatShortDate(acc.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap">
                        {formatTimestamp(acc.lastActivityAt)}
                      </td>
                      <td className={`py-3 px-4 text-xs font-semibold text-right whitespace-nowrap ${life.tone}`}>
                        {life.label}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <div className="font-mono tabular-nums">
            Showing page {page} of {totalPages} ({total} total accounts)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 px-3 border border-slate-300 rounded-md bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 px-3 border border-slate-300 rounded-md bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Selected Account Inspector Panel */}
      {selectedAccount && (
        <section
          aria-label="Account Verification and Security Details"
          className="glass-panel rounded-xl p-6 space-y-6"
        >
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-base font-bold text-slate-900">{selectedAccount.username}</h3>
                <span className="text-xs font-mono text-slate-500">
                  {selectedAccount.externalAccountId}
                </span>
                <span className="text-xs text-slate-500">
                  · {selectedAccount.platform} / {selectedAccount.projectName}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500">
                <span>{selectedAccount.email}</span>
                <span aria-hidden="true"> · </span>
                <span>Created {formatShortDate(selectedAccount.createdAt)}</span>
                <span aria-hidden="true"> · </span>
                <span>By {selectedAccount.createdBy}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {canMutate && (
                <button
                  type="button"
                  onClick={() => openEditAccountModal(selectedAccount)}
                  className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Account</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Close inspector"
                onClick={() => setSelectedAccount(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {inspectorFeedback && (
            <div className="px-3.5 py-2.5 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-md">
              {inspectorFeedback}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Column 1: Registration & Verification Workflow */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-800">
                  Verification Workflow
                </h4>
                {selectedAccount.platform === 'MegaPersonals' && (
                  <a
                    href="https://megapersonals.eu/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-700 hover:underline inline-flex items-center gap-1"
                  >
                    <span>Portal</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div className="space-y-2 text-xs">
                {[
                  {
                    key: 'emailVerified' as const,
                    label: '1. Legitimate Email Ownership Verified',
                    checked: selectedAccount.verification.emailVerified,
                    at: selectedAccount.verification.emailVerifiedAt,
                  },
                  {
                    key: 'platformRegistered' as const,
                    label: '2. Official Platform Registration Completed',
                    checked: selectedAccount.verification.platformRegistered,
                    at: selectedAccount.verification.platformRegisteredAt,
                  },
                  {
                    key: 'phoneVerified' as const,
                    label: '3. Phone / SMS Verification Completed',
                    checked: selectedAccount.verification.phoneVerified,
                    at: selectedAccount.verification.phoneVerifiedAt,
                  },
                  {
                    key: 'ageIdentityVerified' as const,
                    label: '4. Identity / AgeSmart.eu Verification',
                    checked: selectedAccount.verification.ageIdentityVerified,
                    at: selectedAccount.verification.ageIdentityVerifiedAt,
                  },
                ].map((step) => (
                  <label
                    key={step.key}
                    className="flex items-start gap-2.5 p-2.5 border border-slate-200 rounded-md cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      disabled={!canReview || inspectorBusy}
                      checked={step.checked}
                      onChange={(e) => handleVerificationToggle(step.key, e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800">{step.label}</div>
                      <div className="text-slate-500 font-mono tabular-nums mt-0.5">
                        {step.at ? `Confirmed ${formatTimestamp(step.at)}` : 'Pending manual completion'}
                      </div>
                    </div>
                  </label>
                ))}
              </div>

              {canReview && (
                <form onSubmit={handleSaveVerificationNotes} className="space-y-2 pt-2 border-t border-slate-100">
                  <select
                    value={verMethodInput}
                    onChange={(e) =>
                      setVerMethodInput(e.target.value as 'manual_portal' | 'authorized_partner_api')
                    }
                    className="w-full h-8 px-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="manual_portal">Method: Manual Portal Confirmation</option>
                    <option value="authorized_partner_api">Method: Authorized Partner API</option>
                  </select>
                  <textarea
                    rows={2}
                    value={verNotesInput}
                    onChange={(e) => setVerNotesInput(e.target.value)}
                    placeholder="Verification notes or reference..."
                    className="w-full p-2 text-xs border border-slate-300 rounded-md"
                  />
                  <button
                    type="submit"
                    disabled={inspectorBusy}
                    className="h-8 px-3 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    Save Verification Notes
                  </button>
                </form>
              )}
            </div>

            {/* Column 2: Encrypted Credential Vault */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                <h4>Encrypted Credential Vault</h4>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Status</span>
                  <span className="font-medium text-slate-900">
                    {selectedAccount.credentialStatus.present ? 'Encrypted (AES-256-GCM)' : 'Not stored'}
                  </span>
                </div>
                {selectedAccount.credentialStatus.present && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Reference Label</span>
                      <span className="text-slate-800">{selectedAccount.credentialLabel}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Key Fingerprint</span>
                      <span className="font-mono text-slate-700">
                        {selectedAccount.credentialStatus.keyFingerprint}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {canMutate && (
                <form onSubmit={handleRotateCredential} className="space-y-2.5">
                  <input
                    type="text"
                    value={credLabelInput}
                    onChange={(e) => setCredLabelInput(e.target.value)}
                    placeholder="Label (e.g. Authorized Session Token)"
                    className="w-full h-9 px-3 text-xs glass-input rounded-lg"
                  />
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={credSecretInput}
                    onChange={(e) => setCredSecretInput(e.target.value)}
                    placeholder="Enter credential or token to encrypt..."
                    className="w-full h-9 px-3 text-xs glass-input rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={inspectorBusy}
                    className="w-full h-9 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                  >
                    Encrypt &amp; Store Credential
                  </button>
                </form>
              )}
            </div>

            {/* Column 3: Warnings & Account Lifecycle */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <ShieldAlert className="w-3.5 h-3.5 text-slate-500" />
                <h4>Warnings &amp; Lifecycle Controls</h4>
              </div>

              <div className="space-y-1.5">
                {selectedAccount.warnings.length === 0 ? (
                  <div className="text-xs text-slate-500">No active warnings or restrictions.</div>
                ) : (
                  selectedAccount.warnings.map((w, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800"
                    >
                      <span>{w}</span>
                      {canReview && (
                        <button
                          type="button"
                          onClick={() => handleClearWarning(idx)}
                          className="text-amber-700 hover:text-amber-950 font-medium cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>

              {canReview && (
                <form onSubmit={handleAddWarning} className="flex gap-2">
                  <input
                    type="text"
                    value={warningInput}
                    onChange={(e) => setWarningInput(e.target.value)}
                    placeholder="Add restriction or warning note..."
                    className="flex-1 h-9 px-2.5 text-xs glass-input rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={inspectorBusy || !warningInput.trim()}
                    className="h-9 px-3 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    Log
                  </button>
                </form>
              )}

              {canReview && (
                <div className="pt-2 border-t border-slate-200 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={inspectorBusy || selectedAccount.lifecycleStatus === 'active'}
                    onClick={() => handleLifecycleChange('active')}
                    className="h-8 px-3 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Activate
                  </button>
                  <button
                    type="button"
                    disabled={inspectorBusy || selectedAccount.lifecycleStatus === 'suspended'}
                    onClick={() => handleLifecycleChange('suspended')}
                    className="h-8 px-3 text-xs font-medium text-amber-800 border border-amber-300 rounded-md hover:bg-amber-50 disabled:opacity-40 cursor-pointer"
                  >
                    Suspend
                  </button>
                  <button
                    type="button"
                    disabled={inspectorBusy || selectedAccount.lifecycleStatus === 'deactivated'}
                    onClick={() => handleLifecycleChange('deactivated')}
                    className="h-8 px-3 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Deactivate
                  </button>
                  {canMutate && (
                    <button
                      type="button"
                      disabled={inspectorBusy}
                      onClick={() => handleDeleteAccount(selectedAccount.id)}
                      className="h-8 px-3 inline-flex items-center gap-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 cursor-pointer ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Create / Edit Single Account Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg glass-panel rounded-xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingAccount ? 'Edit Account Record' : 'Register Authorized Account'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                {createError}
              </div>
            )}

            <form onSubmit={handleSaveAccount} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Platform / Project Type
                  </label>
                  <select
                    value={formPlatform}
                    onChange={(e) => setFormPlatform(e.target.value as ProjectPlatform)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Project Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formProjectName}
                    onChange={(e) => setFormProjectName(e.target.value)}
                    placeholder="Daily Operations"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="handle_ops_01"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Any Valid Email Address
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="email"
                      required
                      value={formEmail}
                      onChange={(e) => {
                        setFormEmail(e.target.value);
                        setEmailCheckPreview(null);
                      }}
                      placeholder="name@gmail.com"
                      className="flex-1 min-w-0 h-9 px-3 text-sm border border-slate-300 rounded-md"
                    />
                    <button
                      type="button"
                      disabled={checkingEmail || !formEmail.trim()}
                      onClick={handleCheckEmailPreview}
                      className="h-9 px-2.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      {checkingEmail ? '...' : 'MX'}
                    </button>
                  </div>
                </div>
              </div>

              {emailCheckPreview && (
                <div
                  className={`px-3 py-2 text-xs rounded border ${
                    emailCheckPreview.hasMxRecords
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {emailCheckPreview.statusMessage}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    External / Project ID (optional)
                  </label>
                  <input
                    type="text"
                    value={formExtId}
                    onChange={(e) => setFormExtId(e.target.value)}
                    placeholder="MP-AUTH-... or PRJ-..."
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                {!editingAccount && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Registration Status
                    </label>
                    <select
                      value={formRegStatus}
                      onChange={(e) => setFormRegStatus(e.target.value as RegistrationStatus)}
                      className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      <option value="pending_manual">Pending Manual Registration</option>
                      <option value="registered">Already Registered</option>
                      <option value="unregistered">Unregistered</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Default US State (optional)
                  </label>
                  <select
                    value={formStateCode}
                    onChange={(e) => {
                      setFormStateCode(e.target.value);
                      setFormCity('');
                    }}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="">Select State</option>
                    {usStates.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Default City
                  </label>
                  <select
                    disabled={!formStateCode}
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white disabled:bg-slate-100"
                  >
                    <option value="">Select City</option>
                    {selectedStateCities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!editingAccount && (
                <div className="pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Credential Label (optional)
                    </label>
                    <input
                      type="text"
                      value={formCredLabel}
                      onChange={(e) => setFormCredLabel(e.target.value)}
                      placeholder="Authorized API Token"
                      className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Secret / Token (AES-256-GCM)
                    </label>
                    <input
                      type="password"
                      value={formCredSecret}
                      onChange={(e) => setFormCredSecret(e.target.value)}
                      placeholder="Never stored in plain text"
                      className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="h-9 px-4 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAccount}
                  className="h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer disabled:opacity-60"
                >
                  {savingAccount ? 'Saving...' : editingAccount ? 'Save Changes' : 'Create Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Account Import Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl glass-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Bulk Import Existing Accounts</h3>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Paste CSV rows (<code className="font-mono">username,email,externalAccountId,stateCode,city,registrationStatus,platform,projectName</code>) or a JSON array. Duplicate emails, usernames, or IDs are automatically skipped.
            </p>

            {bulkError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                {bulkError}
              </div>
            )}

            {bulkResult && (
              <div className="p-3 text-xs bg-slate-50 border border-slate-200 rounded-md space-y-1">
                <div className="font-semibold text-slate-900">
                  Import summary: {bulkResult.importedCount} imported · {bulkResult.skippedCount} skipped
                </div>
                {bulkResult.skipped.slice(0, 5).map((s, idx) => (
                  <div key={idx} className="text-amber-700">
                    Row {s.row} ({s.username || s.email || 'invalid'}): {s.reason}
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleBulkImport} className="space-y-3">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    setBulkText(
                      'username,email,externalAccountId,stateCode,city,registrationStatus,platform,projectName\nnora_chicago_il,nora.il@gmail.com,PRJ-10912,IL,Chicago,registered,Daily Project,Midwest Ops\nlena_seattle_wa,lena.wa@outlook.com,MP-AUTH-10913,WA,Seattle,pending_manual,MegaPersonals,Pacific Coast',
                    )
                  }
                  className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  Insert sample CSV rows
                </button>
              </div>
              <textarea
                rows={7}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder="username,email,externalAccountId,stateCode,city,registrationStatus,platform,projectName"
                className="w-full p-3 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="h-9 px-4 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={importing}
                  className="h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer disabled:opacity-60"
                >
                  {importing ? 'Importing...' : 'Run Duplicate-Safe Import'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
