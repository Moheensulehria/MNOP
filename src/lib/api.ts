import type {
  AccountLifecycleStatus,
  AdCategory,
  AdvertisementDTO,
  AuditLogEntryDTO,
  AuthStatus,
  AuthUser,
  BackgroundJobDTO,
  EmailCheckResult,
  EmailDispatchDTO,
  ManagedAccountDTO,
  OverviewResponse,
  ProjectPlatform,
  RegistrationStatus,
  USStateInfo,
  UserRole,
} from '../types';

// Auth token is kept strictly in memory (never localStorage or sessionStorage).
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function request<T>(
  path: string,
  options: RequestInit & { idempotencyKey?: string } = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (options.idempotencyKey) {
    headers.set('X-Idempotency-Key', options.idempotencyKey);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const errMsg =
      typeof data === 'object' && data !== null && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed with status ${res.status}`;
    throw new Error(errMsg);
  }

  return data as T;
}

async function downloadAuthenticatedFile(url: string, filename: string): Promise<void> {
  const headers = new Headers();
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`Download failed (${res.status}).`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}

export const api = {
  authStatus: () => request<AuthStatus>('/api/auth/status'),
  bootstrapAdmin: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getSession: () => request<{ user: AuthUser }>('/api/auth/session'),

  getLocations: () => request<{ states: USStateInfo[] }>('/api/locations/us'),
  getOverview: () => request<OverviewResponse>('/api/overview'),

  getAccounts: (params: {
    search?: string;
    registrationStatus?: string;
    verificationStatus?: string;
    lifecycleStatus?: string;
    platform?: string;
    stateCode?: string;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return request<{
      items: ManagedAccountDTO[];
      pagination: { total: number; page: number; pageSize: number; totalPages: number };
    }>(`/api/accounts?${qs.toString()}`);
  },

  exportAccountsCsv: () => downloadAuthenticatedFile('/api/accounts/export.csv', 'accounts-export.csv'),

  createAccount: (payload: {
    username: string;
    email: string;
    externalAccountId?: string;
    platform: ProjectPlatform;
    projectName?: string;
    registrationStatus: RegistrationStatus;
    stateCode?: string;
    city?: string;
    credentialSecret?: string;
    credentialLabel?: string;
  }) =>
    request<{ account: ManagedAccountDTO; emailCheck?: EmailCheckResult }>('/api/accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAccount: (
    id: string,
    payload: {
      username?: string;
      email?: string;
      externalAccountId?: string;
      platform?: ProjectPlatform;
      projectName?: string;
      stateCode?: string;
      city?: string;
    },
  ) =>
    request<{ account: ManagedAccountDTO }>(`/api/accounts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  bulkImportAccounts: (records: Array<Record<string, unknown>>) =>
    request<{
      importedCount: number;
      skippedCount: number;
      imported: ManagedAccountDTO[];
      skipped: Array<{ row: number; reason: string; username?: string; email?: string }>;
    }>('/api/accounts/bulk-import', {
      method: 'POST',
      body: JSON.stringify({ records }),
    }),

  updateVerification: (
    id: string,
    payload: {
      emailVerified?: boolean;
      platformRegistered?: boolean;
      phoneVerified?: boolean;
      ageIdentityVerified?: boolean;
      verificationMethod?: 'manual_portal' | 'authorized_partner_api';
      verificationNotes?: string;
    },
  ) =>
    request<{ account: ManagedAccountDTO }>(`/api/accounts/${id}/verification`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateCredential: (id: string, payload: { secret: string; label: string }) =>
    request<{ account: ManagedAccountDTO }>(`/api/accounts/${id}/credential`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateAccountStatus: (
    id: string,
    payload: { lifecycleStatus?: AccountLifecycleStatus; warnings?: string[] },
  ) =>
    request<{ account: ManagedAccountDTO }>(`/api/accounts/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteAccount: (id: string) =>
    request<{ ok: boolean }>(`/api/accounts/${id}`, { method: 'DELETE' }),

  checkEmail: (email: string) =>
    request<EmailCheckResult>('/api/emails/check', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  getEmails: () => request<{ dispatches: EmailDispatchDTO[] }>('/api/emails'),

  composeEmail: (payload: {
    toEmail: string;
    subject: string;
    body: string;
    purpose: EmailDispatchDTO['purpose'];
    accountId?: string;
  }) =>
    request<{ dispatch: EmailDispatchDTO; emailCheck: EmailCheckResult }>('/api/emails/compose', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAds: (params: { search?: string; status?: string; stateCode?: string }) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return request<{ items: AdvertisementDTO[] }>(`/api/ads?${qs.toString()}`);
  },

  exportAdsCsv: () => downloadAuthenticatedFile('/api/ads/export.csv', 'listings-export.csv'),

  createAd: (
    payload: {
      accountId: string;
      title: string;
      body: string;
      category: AdCategory;
      stateCode: string;
      city: string;
      complianceAttested: boolean;
      submitForReview?: boolean;
    },
    idempotencyKey: string,
  ) =>
    request<{ advertisement: AdvertisementDTO; deduplicated?: boolean }>('/api/ads', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify(payload),
    }),

  updateAd: (
    id: string,
    payload: {
      title?: string;
      body?: string;
      category?: AdCategory;
      stateCode?: string;
      city?: string;
      submitForReview?: boolean;
    },
  ) =>
    request<{ advertisement: AdvertisementDTO }>(`/api/ads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  transitionAd: (
    id: string,
    payload: {
      action: 'approve' | 'reject' | 'record_manual_publish' | 'remove';
      reviewNotes?: string;
      externalAdId?: string;
    },
  ) =>
    request<{ advertisement: AdvertisementDTO }>(`/api/ads/${id}/transition`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteAd: (id: string) =>
    request<{ ok: boolean }>(`/api/ads/${id}`, { method: 'DELETE' }),

  getJobs: () => request<{ jobs: BackgroundJobDTO[] }>('/api/jobs'),
  createJob: (type: BackgroundJobDTO['type']) =>
    request<{ job: BackgroundJobDTO }>('/api/jobs', {
      method: 'POST',
      body: JSON.stringify({ type }),
    }),
  retryJob: (id: string) =>
    request<{ job: BackgroundJobDTO }>(`/api/jobs/${id}/retry`, { method: 'POST' }),

  getLogs: (params: { outcome?: string; search?: string }) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return request<{ logs: AuditLogEntryDTO[] }>(`/api/logs?${qs.toString()}`);
  },

  downloadPublishZip: () =>
    downloadAuthenticatedFile('/api/publish/bundle.zip', 'meridian-publish-ready.zip'),

  getAdminUsers: () =>
    request<{
      users: AuthUser[];
      encryptionKeyConfigured: boolean;
      encryptionKeyFingerprint: string;
      envPasscodeActive: boolean;
    }>('/api/admin/users'),

  createAdminUser: (payload: {
    name: string;
    email: string;
    role: UserRole;
    password: string;
  }) =>
    request<{ user: AuthUser }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdminUser: (id: string, payload: { role?: UserRole; active?: boolean }) =>
    request<{ user: AuthUser }>(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  exportBackup: () => request<Record<string, unknown>>('/api/admin/backup'),
  restoreBackup: (snapshot: Record<string, unknown>) =>
    request<{ ok: boolean; accountsCount: number; advertisementsCount: number }>('/api/admin/restore', {
      method: 'POST',
      body: JSON.stringify(snapshot),
    }),
};
