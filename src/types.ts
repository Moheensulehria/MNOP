export type UserRole = 'admin' | 'manager' | 'reviewer' | 'viewer';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt?: string;
  lastLoginAt?: string | null;
}

export interface AuthStatus {
  requiresBootstrap: boolean;
  envPasscodeActive: boolean;
}

export interface USStateInfo {
  code: string;
  name: string;
  cities: string[];
}

export type RegistrationStatus = 'unregistered' | 'pending_manual' | 'registered';
export type VerificationStatus = 'unverified' | 'pending_verification' | 'verified' | 'action_required';
export type AccountLifecycleStatus = 'active' | 'suspended' | 'deactivated' | 'archived';

export type ProjectPlatform =
  | 'MegaPersonals'
  | 'Daily Project'
  | 'Client Outreach'
  | 'Marketplace'
  | 'Social Media'
  | 'Custom';

export interface VerificationChecklist {
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  platformRegistered: boolean;
  platformRegisteredAt: string | null;
  phoneVerified: boolean;
  phoneVerifiedAt: string | null;
  ageIdentityVerified: boolean;
  ageIdentityVerifiedAt: string | null;
  verificationMethod: 'manual_portal' | 'authorized_partner_api';
  verificationNotes: string;
}

export interface CredentialStatus {
  present: boolean;
  keyFingerprint: string | null;
  decryptableWithCurrentKey: boolean;
  updatedAt: string | null;
}

export interface ManagedAccountDTO {
  id: string;
  externalAccountId: string;
  platform: ProjectPlatform;
  projectName: string;
  username: string;
  email: string;
  emailDomainVerified?: boolean;
  registrationStatus: RegistrationStatus;
  verificationStatus: VerificationStatus;
  lifecycleStatus: AccountLifecycleStatus;
  verification: VerificationChecklist;
  defaultLocation: {
    stateCode: string;
    stateName: string;
    city: string;
  } | null;
  warnings: string[];
  credentialLabel: string | null;
  credentialStatus: CredentialStatus;
  createdAt: string;
  lastActivityAt: string;
  createdBy: string;
  adSummary?: {
    total: number;
    published: number;
  };
}

export type AdStatus =
  | 'draft'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'published_manual'
  | 'removed';

export type AdCategory =
  | 'Women Seeking Men'
  | 'Men Seeking Women'
  | 'General Personals'
  | 'Daily Project Update'
  | 'Services & Consulting'
  | 'Marketplace & Goods'
  | 'Real Estate & Housing'
  | 'Events & Community';

export interface AdvertisementDTO {
  id: string;
  accountId: string;
  accountUsername: string;
  platform: ProjectPlatform;
  externalAdId: string | null;
  title: string;
  body: string;
  category: AdCategory;
  location: {
    stateCode: string;
    stateName: string;
    city: string;
  };
  status: AdStatus;
  complianceAttested: boolean;
  publicationMode: 'manual_portal' | 'authorized_api';
  reviewNotes: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface EmailCheckResult {
  email: string;
  validSyntax: boolean;
  domain: string | null;
  hasMxRecords: boolean;
  mxHosts: string[];
  statusMessage: string;
}

export interface EmailDispatchDTO {
  id: string;
  toEmail: string;
  subject: string;
  body: string;
  purpose: 'verification' | 'daily_project' | 'client_update' | 'compliance_notice';
  accountId: string | null;
  domainVerified: boolean;
  mxHosts: string[];
  createdAt: string;
  createdBy: string;
}

export interface AuditLogEntryDTO {
  id: string;
  timestamp: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  outcome: 'success' | 'denied' | 'error';
}

export interface BackgroundJobDTO {
  id: string;
  type:
    | 'compliance_audit_scan'
    | 'backup_verification'
    | 'duplicate_registry_check'
    | 'authorized_api_sync';
  status: 'queued' | 'running' | 'completed' | 'failed';
  attempts: number;
  maxAttempts: number;
  payloadSummary: string;
  resultMessage: string;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface OverviewResponse {
  metrics: {
    totalAccounts: number;
    activeAccounts: number;
    verifiedAccounts: number;
    suspendedAccounts: number;
    totalAds: number;
    pendingReviewAds: number;
    approvedReadyAds: number;
    publishedAds: number;
    totalEmailsDispatched?: number;
  };
  recentLogs: AuditLogEntryDTO[];
  recentJobs: BackgroundJobDTO[];
  encryptionKeyConfigured: boolean;
  encryptionKeyFingerprint: string;
}
