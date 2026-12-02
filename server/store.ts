import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Advertisement,
  AuditLogEntry,
  BackgroundJob,
  DatabaseSchema,
  ManagedAccount,
} from './types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function createInitialSeedData(): DatabaseSchema {
  const now = new Date();
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86400_000).toISOString();
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3600_000).toISOString();

  const accounts: ManagedAccount[] = [
    {
      id: 'acct_01J9K01',
      externalAccountId: 'MP-AUTH-10421',
      platform: 'MegaPersonals',
      projectName: 'Northeast Regional Ops',
      username: 'claire_nyc_ops',
      email: 'claire.ops@example-agency.org',
      emailDomainVerified: true,
      registrationStatus: 'registered',
      verificationStatus: 'verified',
      lifecycleStatus: 'active',
      verification: {
        emailVerified: true,
        emailVerifiedAt: daysAgo(18),
        platformRegistered: true,
        platformRegisteredAt: daysAgo(18),
        phoneVerified: true,
        phoneVerifiedAt: daysAgo(17),
        ageIdentityVerified: true,
        ageIdentityVerifiedAt: daysAgo(16),
        verificationMethod: 'manual_portal',
        verificationNotes: 'Completed AgeSmart.eu and SMS verification manually via official portal.',
      },
      defaultLocation: {
        stateCode: 'NY',
        stateName: 'New York',
        city: 'New York City',
      },
      warnings: [],
      encryptedCredential: null,
      credentialLabel: null,
      createdAt: daysAgo(18),
      lastActivityAt: hoursAgo(3),
      createdBy: 'system-seed',
    },
    {
      id: 'acct_01J9K02',
      externalAccountId: 'MP-AUTH-10488',
      platform: 'MegaPersonals',
      projectName: 'Southeast Listings',
      username: 'sofia_miami_west',
      email: 'sofia.fl@example-agency.org',
      emailDomainVerified: true,
      registrationStatus: 'registered',
      verificationStatus: 'pending_verification',
      lifecycleStatus: 'active',
      verification: {
        emailVerified: true,
        emailVerifiedAt: daysAgo(5),
        platformRegistered: true,
        platformRegisteredAt: daysAgo(5),
        phoneVerified: true,
        phoneVerifiedAt: daysAgo(4),
        ageIdentityVerified: false,
        ageIdentityVerifiedAt: null,
        verificationMethod: 'manual_portal',
        verificationNotes: 'Awaiting manual AgeSmart.eu identity check completion by account holder.',
      },
      defaultLocation: {
        stateCode: 'FL',
        stateName: 'Florida',
        city: 'Miami',
      },
      warnings: ['AgeSmart.eu verification pending before ad publication'],
      encryptedCredential: null,
      credentialLabel: null,
      createdAt: daysAgo(5),
      lastActivityAt: hoursAgo(12),
      createdBy: 'system-seed',
    },
    {
      id: 'acct_01J9K03',
      externalAccountId: 'PRJ-OPS-2091',
      platform: 'Daily Project',
      projectName: 'Austin Client Services',
      username: 'elena_austin_tx',
      email: 'elena.tx@example-agency.org',
      emailDomainVerified: true,
      registrationStatus: 'registered',
      verificationStatus: 'verified',
      lifecycleStatus: 'active',
      verification: {
        emailVerified: true,
        emailVerifiedAt: daysAgo(29),
        platformRegistered: true,
        platformRegisteredAt: daysAgo(29),
        phoneVerified: true,
        phoneVerifiedAt: daysAgo(28),
        ageIdentityVerified: true,
        ageIdentityVerifiedAt: daysAgo(27),
        verificationMethod: 'manual_portal',
        verificationNotes: 'All mandatory verifications confirmed manually.',
      },
      defaultLocation: {
        stateCode: 'TX',
        stateName: 'Texas',
        city: 'Austin',
      },
      warnings: [],
      encryptedCredential: null,
      credentialLabel: null,
      createdAt: daysAgo(29),
      lastActivityAt: daysAgo(1),
      createdBy: 'system-seed',
    },
    {
      id: 'acct_01J9K04',
      externalAccountId: 'MP-AUTH-10519',
      platform: 'MegaPersonals',
      projectName: 'West Coast Studio',
      username: 'maya_la_studio',
      email: 'maya.ca@example-agency.org',
      emailDomainVerified: true,
      registrationStatus: 'pending_manual',
      verificationStatus: 'action_required',
      lifecycleStatus: 'suspended',
      verification: {
        emailVerified: true,
        emailVerifiedAt: daysAgo(10),
        platformRegistered: false,
        platformRegisteredAt: null,
        phoneVerified: false,
        phoneVerifiedAt: null,
        ageIdentityVerified: false,
        ageIdentityVerifiedAt: null,
        verificationMethod: 'manual_portal',
        verificationNotes: 'Paused pending policy review and phone ownership confirmation.',
      },
      defaultLocation: {
        stateCode: 'CA',
        stateName: 'California',
        city: 'Los Angeles',
      },
      warnings: ['Account temporarily suspended during compliance review'],
      encryptedCredential: null,
      credentialLabel: null,
      createdAt: daysAgo(10),
      lastActivityAt: daysAgo(2),
      createdBy: 'system-seed',
    },
  ];

  const advertisements: Advertisement[] = [
    {
      id: 'ad_01J9M01',
      accountId: 'acct_01J9K01',
      accountUsername: 'claire_nyc_ops',
      platform: 'MegaPersonals',
      externalAdId: 'MP-AD-884120',
      title: 'Manhattan Evening Companion & Social Dining',
      body: 'Available for dinner dates, gallery openings, and private social events across Midtown and SoHo. Verified profile, respectful inquiries only.',
      category: 'Women Seeking Men',
      location: {
        stateCode: 'NY',
        stateName: 'New York',
        city: 'New York City',
      },
      status: 'published_manual',
      complianceAttested: true,
      publicationMode: 'manual_portal',
      reviewNotes: 'Approved after policy and location accuracy check.',
      reviewedBy: 'compliance-lead',
      reviewedAt: daysAgo(2),
      publishedAt: daysAgo(2),
      createdAt: daysAgo(3),
      updatedAt: daysAgo(2),
      createdBy: 'system-seed',
    },
    {
      id: 'ad_01J9M02',
      accountId: 'acct_01J9K03',
      accountUsername: 'elena_austin_tx',
      platform: 'Daily Project',
      externalAdId: null,
      title: 'Austin Consulting & Event Coordination Services',
      body: 'Weekly project coordination, client onboarding, and local event scheduling across Downtown Austin and surrounding areas.',
      category: 'Services & Consulting',
      location: {
        stateCode: 'TX',
        stateName: 'Texas',
        city: 'Austin',
      },
      status: 'approved',
      complianceAttested: true,
      publicationMode: 'manual_portal',
      reviewNotes: 'Approved and ready for publication.',
      reviewedBy: 'compliance-lead',
      reviewedAt: hoursAgo(6),
      publishedAt: null,
      createdAt: daysAgo(1),
      updatedAt: hoursAgo(6),
      createdBy: 'system-seed',
    },
    {
      id: 'ad_01J9M03',
      accountId: 'acct_01J9K02',
      accountUsername: 'sofia_miami_west',
      platform: 'MegaPersonals',
      externalAdId: null,
      title: 'Brickell & Miami Beach Dinner Introductions',
      body: 'Seeking respectful conversation and fine dining company in Miami. Draft awaiting final AgeSmart.eu verification confirmation.',
      category: 'Women Seeking Men',
      location: {
        stateCode: 'FL',
        stateName: 'Florida',
        city: 'Miami',
      },
      status: 'pending_review',
      complianceAttested: true,
      publicationMode: 'manual_portal',
      reviewNotes: 'Hold publication until account age/identity verification completes.',
      reviewedBy: null,
      reviewedAt: null,
      publishedAt: null,
      createdAt: hoursAgo(14),
      updatedAt: hoursAgo(10),
      createdBy: 'system-seed',
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'log_01',
      timestamp: daysAgo(2),
      actorId: 'system-seed',
      actorEmail: 'compliance-lead@example-agency.org',
      actorRole: 'reviewer',
      action: 'ad.published_manual',
      targetType: 'advertisement',
      targetId: 'ad_01J9M01',
      summary: 'Recorded manual portal publication (MP-AD-884120) for New York City, NY.',
      outcome: 'success',
    },
    {
      id: 'log_02',
      timestamp: hoursAgo(6),
      actorId: 'system-seed',
      actorEmail: 'compliance-lead@example-agency.org',
      actorRole: 'reviewer',
      action: 'ad.approved',
      targetType: 'advertisement',
      targetId: 'ad_01J9M02',
      summary: 'Approved listing draft for Austin, TX prior to publishing.',
      outcome: 'success',
    },
  ];

  const jobs: BackgroundJob[] = [
    {
      id: 'job_01',
      type: 'compliance_audit_scan',
      status: 'completed',
      attempts: 1,
      maxAttempts: 3,
      payloadSummary: 'Verified all 4 managed accounts against duplicate and KYC readiness rules.',
      resultMessage: 'Scan finished: 2 verified, 1 pending verification, 1 suspended.',
      lastError: null,
      createdAt: hoursAgo(4),
      updatedAt: hoursAgo(4),
      createdBy: 'system-seed',
    },
  ];

  return {
    version: 2,
    adminClaimed: false,
    users: [],
    accounts,
    advertisements,
    emailDispatches: [],
    auditLogs,
    jobs,
    idempotencyKeys: {},
  };
}

class PersistentStore {
  private data: DatabaseSchema;

  constructor() {
    this.data = this.load();
  }

  private load(): DatabaseSchema {
    try {
      if (fs.existsSync(DB_PATH)) {
        const raw = fs.readFileSync(DB_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
        const accounts = Array.isArray(parsed.accounts)
          ? parsed.accounts.map((a) => ({
              ...a,
              platform: a.platform ?? 'MegaPersonals',
              projectName: a.projectName ?? 'General Operations',
            }))
          : [];
        const ads = Array.isArray(parsed.advertisements)
          ? parsed.advertisements.map((ad) => ({
              ...ad,
              platform: ad.platform ?? 'MegaPersonals',
            }))
          : [];

        return {
          version: parsed.version ?? 2,
          adminClaimed: Boolean(parsed.adminClaimed),
          users: Array.isArray(parsed.users) ? parsed.users : [],
          accounts,
          advertisements: ads,
          emailDispatches: Array.isArray(parsed.emailDispatches) ? parsed.emailDispatches : [],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
          idempotencyKeys: parsed.idempotencyKeys ?? {},
        };
      }
    } catch (err) {
      console.error('Failed to load store, initializing fresh store:', err);
    }
    const seed = createInitialSeedData();
    this.save(seed);
    return seed;
  }

  private save(snapshot: DatabaseSchema = this.data): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpPath = `${DB_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), 'utf8');
    fs.renameSync(tmpPath, DB_PATH);
  }

  public getState(): DatabaseSchema {
    return this.data;
  }

  public commit(): void {
    this.save(this.data);
  }

  public replaceState(nextState: DatabaseSchema): void {
    this.data = nextState;
    this.save(this.data);
  }

  public appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
    const full: AuditLogEntry = {
      id: `log_${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.data.auditLogs.unshift(full);
    if (this.data.auditLogs.length > 500) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 500);
    }
    this.commit();
    return full;
  }
}

export const store = new PersistentStore();
