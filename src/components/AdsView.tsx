import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  Plus,
  Download,
  X,
  ExternalLink,
  Check,
  MapPin,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import { adStatusDisplay, formatTimestamp } from '../lib/format';
import type {
  AdCategory,
  AdvertisementDTO,
  AuthUser,
  ManagedAccountDTO,
  USStateInfo,
} from '../types';

interface AdsViewProps {
  currentUser: AuthUser;
  usStates: USStateInfo[];
}

const STATUS_TABS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Listings' },
  { id: 'draft', label: 'Drafts' },
  { id: 'pending_review', label: 'Pending Review' },
  { id: 'approved', label: 'Approved Ready' },
  { id: 'published_manual', label: 'Published' },
  { id: 'removed', label: 'Removed' },
];

const AD_CATEGORIES: AdCategory[] = [
  'Daily Project Update',
  'Services & Consulting',
  'Women Seeking Men',
  'Men Seeking Women',
  'General Personals',
  'Marketplace & Goods',
  'Real Estate & Housing',
  'Events & Community',
];

export function AdsView({ currentUser, usStates }: AdsViewProps) {
  const canCreateOrEdit = currentUser.role === 'admin' || currentUser.role === 'manager';
  const canApprove = currentUser.role === 'admin' || currentUser.role === 'reviewer';

  const [ads, setAds] = useState<AdvertisementDTO[]>([]);
  const [accounts, setAccounts] = useState<ManagedAccountDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [stateFilter, setStateFilter] = useState('ALL');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<AdvertisementDTO | null>(null);
  const [formAccountId, setFormAccountId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formBody, setFormBody] = useState('');
  const [formCategory, setFormCategory] = useState<AdCategory>('Daily Project Update');
  const [formStateCode, setFormStateCode] = useState('NY');
  const [formCity, setFormCity] = useState('New York City');
  const [formAttested, setFormAttested] = useState(false);
  const [formSubmitReview, setFormSubmitReview] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Review Notes & Manual Publication Modal
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});
  const [publishAd, setPublishAd] = useState<AdvertisementDTO | null>(null);
  const [externalAdIdInput, setExternalAdIdInput] = useState('');
  const [publishError, setPublishError] = useState<string | null>(null);
  const [transitioningId, setTransitioningId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [adsRes, accRes] = await Promise.all([
        api.getAds({ search, status: statusFilter, stateCode: stateFilter }),
        api.getAccounts({ pageSize: 100 }),
      ]);
      setAds(adsRes.items);
      setAccounts(accRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load listings.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, stateFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeAccounts = accounts.filter((a) => a.lifecycleStatus === 'active');
  const citiesForSelectedState =
    usStates.find((s) => s.code === formStateCode)?.cities ?? [];

  function openCreateModal() {
    setEditingAd(null);
    const first = activeAccounts[0];
    setFormAccountId(first?.id ?? '');
    setFormTitle('');
    setFormBody('');
    setFormCategory(first?.platform === 'MegaPersonals' ? 'Women Seeking Men' : 'Daily Project Update');
    const defaultState = first?.defaultLocation?.stateCode || 'NY';
    const defaultCity =
      first?.defaultLocation?.city ||
      usStates.find((s) => s.code === defaultState)?.cities[0] ||
      'New York City';
    setFormStateCode(defaultState);
    setFormCity(defaultCity);
    setFormAttested(false);
    setFormSubmitReview(true);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(ad: AdvertisementDTO) {
    setEditingAd(ad);
    setFormAccountId(ad.accountId);
    setFormTitle(ad.title);
    setFormBody(ad.body);
    setFormCategory(ad.category);
    setFormStateCode(ad.location.stateCode);
    setFormCity(ad.location.city);
    setFormAttested(ad.complianceAttested);
    setFormSubmitReview(ad.status === 'pending_review');
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSaveAd(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (editingAd) {
        await api.updateAd(editingAd.id, {
          title: formTitle,
          body: formBody,
          category: formCategory,
          stateCode: editingAd.status === 'published_manual' ? undefined : formStateCode,
          city: editingAd.status === 'published_manual' ? undefined : formCity,
          submitForReview: formSubmitReview,
        });
      } else {
        const idempotencyKey = `ad_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        await api.createAd(
          {
            accountId: formAccountId,
            title: formTitle,
            body: formBody,
            category: formCategory,
            stateCode: formStateCode,
            city: formCity,
            complianceAttested: formAttested,
            submitForReview: formSubmitReview,
          },
          idempotencyKey,
        );
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save listing.');
    } finally {
      setSaving(false);
    }
  }

  async function handleTransition(
    id: string,
    action: 'approve' | 'reject' | 'remove',
    defaultNote?: string,
  ) {
    setTransitioningId(id);
    setError(null);
    try {
      const customNote = reviewNotesMap[id]?.trim();
      await api.transitionAd(id, {
        action,
        reviewNotes: customNote || defaultNote,
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transition failed.');
    } finally {
      setTransitioningId(null);
    }
  }

  async function handleConfirmManualPublish(e: React.FormEvent) {
    e.preventDefault();
    if (!publishAd) return;
    setPublishError(null);
    setTransitioningId(publishAd.id);
    try {
      await api.transitionAd(publishAd.id, {
        action: 'record_manual_publish',
        externalAdId: externalAdIdInput,
      });
      setPublishAd(null);
      setExternalAdIdInput('');
      await loadData();
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'Could not record publication.');
    } finally {
      setTransitioningId(null);
    }
  }

  async function handleDeleteAd(id: string) {
    setTransitioningId(id);
    try {
      await api.deleteAd(id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setTransitioningId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="glass-panel rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => api.exportAdsCsv()}
              className="h-10 px-3.5 flex items-center gap-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            {canCreateOrEdit && (
              <button
                type="button"
                onClick={openCreateModal}
                disabled={activeAccounts.length === 0}
                className="h-10 px-4 flex items-center gap-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Draft</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, account, category, city, or ID..."
              className="w-full h-9 pl-9 pr-3 text-xs glass-input rounded-lg"
            />
          </div>

          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            aria-label="Filter by US state"
            className="h-9 px-3 text-xs glass-input rounded-lg text-slate-800"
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

      {error && (
        <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Advertisement List */}
      <div className="glass-panel rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-20 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : ads.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <div className="text-sm font-semibold text-slate-900">No listings found</div>
            <p className="mt-1 text-xs text-slate-500">
              Create a draft targeting a verified US state and city to route it through review.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {ads.map((ad) => {
              const st = adStatusDisplay(ad.status);
              const busy = transitioningId === ad.id;
              return (
                <article key={ad.id} className="p-5 hover:bg-slate-50/70 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className={`font-semibold ${st.tone}`}>{st.label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">{ad.platform}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ad.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {ad.location.city}, {ad.location.stateName} ({ad.location.stateCode})
                        </span>
                        {ad.externalAdId && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-slate-700 tabular-nums">
                              ID {ad.externalAdId}
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="text-base font-semibold text-slate-900">{ad.title}</h3>
                      <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">{ad.body}</p>

                      {ad.reviewNotes && (
                        <div className="text-xs text-slate-600">
                          Review note: {ad.reviewNotes}
                        </div>
                      )}

                      <div className="pt-1 text-xs text-slate-500 font-mono tabular-nums">
                        <span>Account @{ad.accountUsername}</span>
                        <span aria-hidden="true"> · </span>
                        <span>Updated {formatTimestamp(ad.updatedAt)}</span>
                        {ad.publishedAt && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>Published {formatTimestamp(ad.publishedAt)}</span>
                          </>
                        )}
                        {ad.reviewedBy && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>Reviewed by {ad.reviewedBy}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {canCreateOrEdit && ad.status !== 'removed' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openEditModal(ad)}
                            className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                          >
                            Edit
                          </button>
                        )}

                        {canApprove && ad.status === 'pending_review' && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleTransition(ad.id, 'approve', 'Approved after policy review.')}
                              className="h-8 px-3 inline-flex items-center gap-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer whitespace-nowrap"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleTransition(ad.id, 'reject', 'Requires copy or verification update.')}
                              className="h-8 px-3 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-md cursor-pointer whitespace-nowrap"
                            >
                              Reject
                            </button>
                          </>
                        )}

                        {canCreateOrEdit && ad.status === 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setPublishAd(ad);
                              setExternalAdIdInput('');
                              setPublishError(null);
                            }}
                            className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer whitespace-nowrap"
                          >
                            <span>Record Publication ID</span>
                          </button>
                        )}

                        {canCreateOrEdit && ad.status === 'published_manual' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleTransition(ad.id, 'remove')}
                            className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                          >
                            Mark Removed
                          </button>
                        )}

                        {canCreateOrEdit && (
                          <button
                            type="button"
                            disabled={busy}
                            aria-label="Delete listing"
                            onClick={() => handleDeleteAd(ad.id)}
                            className="h-8 px-2.5 text-slate-500 hover:text-red-700 border border-slate-200 hover:border-red-200 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {canApprove && ad.status === 'pending_review' && (
                        <input
                          type="text"
                          value={reviewNotesMap[ad.id] || ''}
                          onChange={(e) =>
                            setReviewNotesMap((prev) => ({ ...prev, [ad.id]: e.target.value }))
                          }
                          placeholder="Optional review note..."
                          className="h-8 w-56 px-2.5 text-xs border border-slate-300 rounded-md bg-white"
                        />
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Advertisement Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl glass-panel rounded-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingAd ? 'Edit Listing Draft' : 'Create Listing Draft'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveAd} className="space-y-4">
              {!editingAd && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Authorized Account / Project
                  </label>
                  <select
                    required
                    value={formAccountId}
                    onChange={(e) => setFormAccountId(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.username} · {acc.platform} ({acc.verificationStatus})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as AdCategory)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {AD_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Headline / Title
                  </label>
                  <input
                    type="text"
                    required
                    minLength={5}
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Clear, truthful listing headline"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target US State
                  </label>
                  <select
                    required
                    disabled={editingAd?.status === 'published_manual'}
                    value={formStateCode}
                    onChange={(e) => {
                      const nextCode = e.target.value;
                      setFormStateCode(nextCode);
                      const firstCity =
                        usStates.find((s) => s.code === nextCode)?.cities[0] ?? '';
                      setFormCity(firstCity);
                    }}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white disabled:bg-slate-100"
                  >
                    {usStates.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.name} ({st.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target US City
                  </label>
                  <select
                    required
                    disabled={editingAd?.status === 'published_manual'}
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white disabled:bg-slate-100"
                  >
                    {citiesForSelectedState.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Listing Copy
                </label>
                <textarea
                  rows={4}
                  required
                  minLength={15}
                  value={formBody}
                  onChange={(e) => setFormBody(e.target.value)}
                  placeholder="Write truthful, policy-compliant listing text..."
                  className="w-full p-3 text-sm border border-slate-300 rounded-md"
                />
              </div>

              {!editingAd && (
                <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={formAttested}
                    onChange={(e) => setFormAttested(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-blue-700"
                  />
                  <span>
                    I confirm this listing is truthful, authorized by the account owner, accurately represents the location, and complies with platform policies and applicable laws.
                  </span>
                </label>
              )}

              {(!editingAd || editingAd.status === 'draft' || editingAd.status === 'rejected') && (
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formSubmitReview}
                    onChange={(e) => setFormSubmitReview(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span>Submit immediately for reviewer approval</span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-4 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingAd ? 'Save Changes' : 'Save Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Publication Handoff Modal */}
      {publishAd && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md glass-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Record Publication ID</h3>
              <button
                type="button"
                onClick={() => setPublishAd(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Publish the approved listing on the target platform for <strong>{publishAd.location.city}, {publishAd.location.stateCode}</strong>, then record the assigned Advertisement/Listing ID below.
            </p>

            {publishAd.platform === 'MegaPersonals' && (
              <a
                href="https://megapersonals.eu/"
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3 inline-flex items-center gap-2 text-xs font-medium text-blue-700 border border-blue-200 bg-blue-50 hover:bg-blue-100 rounded-md"
              >
                <span>Open MegaPersonals Portal</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            {publishError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                {publishError}
              </div>
            )}

            <form onSubmit={handleConfirmManualPublish} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Listing / Advertisement ID
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={externalAdIdInput}
                  onChange={(e) => setExternalAdIdInput(e.target.value)}
                  placeholder="MP-AD-... or PRJ-..."
                  className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPublishAd(null)}
                  className="h-9 px-4 text-xs font-medium text-slate-700 border border-slate-300 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={transitioningId === publishAd.id}
                  className="h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                >
                  Confirm Published
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
