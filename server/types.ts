export type UserRole = 'admin' | 'manager' | 'reviewer' | 'viewer';

export interface DashboardUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  passwordHash: string;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  exp: number;
}

export interface EncryptedSecret {
  iv: string;
  authTag: string;
  ciphertext: string;
  keyFingerprint: string;
  updatedAt: string;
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
  ageIdentityVerified: boolean; // AgeSmart.eu / KYC manual verification confirmation
  ageIdentityVerifiedAt: string | null;
  verificationMethod: 'manual_portal' | 'authorized_partner_api';
  verificationNotes: string;
}

export interface ManagedAccount {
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
  encryptedCredential: EncryptedSecret | null;
  credentialLabel: string | null;
  createdAt: string;
  lastActivityAt: string;
  createdBy: string;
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

export interface Advertisement {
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

export interface EmailDispatchRecord {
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

export type AuditOutcome = 'success' | 'denied' | 'error';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: 'auth' | 'account' | 'verification' | 'advertisement' | 'email' | 'job' | 'admin' | 'backup';
  targetId: string;
  summary: string;
  outcome: AuditOutcome;
}

export type JobType =
  | 'compliance_audit_scan'
  | 'backup_verification'
  | 'duplicate_registry_check'
  | 'authorized_api_sync';

export type JobStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface BackgroundJob {
  id: string;
  type: JobType;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  payloadSummary: string;
  resultMessage: string;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface DatabaseSchema {
  version: number;
  adminClaimed: boolean;
  users: DashboardUser[];
  accounts: ManagedAccount[];
  advertisements: Advertisement[];
  emailDispatches: EmailDispatchRecord[];
  auditLogs: AuditLogEntry[];
  jobs: BackgroundJob[];
  idempotencyKeys: Record<string, { createdAt: string; resourceId: string }>;
}
