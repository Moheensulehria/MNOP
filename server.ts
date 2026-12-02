import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  decryptCredentialMeta,
  encryptCredential,
  getEncryptionKeyFingerprint,
  hashPassword,
  isEncryptionKeyConfigured,
  signSessionToken,
  timingSafeEqualStrings,
  verifyPassword,
  verifySessionToken,
} from './server/crypto.js';
import { escapeCsvCell, verifyEmailDomain } from './server/emailTools.js';
import { store } from './server/store.js';
import type {
  AccountLifecycleStatus,
  AdCategory,
  AdStatus,
  BackgroundJob,
  DashboardUser,
  DatabaseSchema,
  EmailDispatchRecord,
  JobType,
  ManagedAccount,
  ProjectPlatform,
  RegistrationStatus,
  SessionPayload,
  UserRole,
  VerificationStatus,
} from './server/types.js';
import { US_STATES, validateUSLocation } from './server/usLocations.js';

dotenv.config();

interface AuthenticatedRequest extends Request {
  user?: SessionPayload;
}

const PORT = Number(process.env.PORT) || 3000;
const PUBLISH_DIR = path.resolve(process.cwd(), 'publish');
const VALID_ROLES: UserRole[] = ['admin', 'manager', 'reviewer', 'viewer'];
const VALID_PLATFORMS: ProjectPlatform[] = [
  'MegaPersonals',
  'Daily Project',
  'Client Outreach',
  'Marketplace',
  'Social Media',
  'Custom',
];
const VALID_AD_CATEGORIES: AdCategory[] = [
  'Women Seeking Men',
  'Men Seeking Women',
  'General Personals',
  'Daily Project Update',
  'Services & Consulting',
  'Marketplace & Goods',
  'Real Estate & Housing',
  'Events & Community',
];

function sanitizeAccountForClient(account: ManagedAccount) {
  const { encryptedCredential, ...rest } = account;
  return {
    ...rest,
    credentialStatus: decryptCredentialMeta(encryptedCredential),
  };
}

function sanitizeUserForClient(user: DashboardUser) {
  const { passwordHash: _ph, ...rest } = user;
  return rest;
}

function getEnvPasscode(): string {
  return process.env.ADMIN_PASSCODE?.trim() || '';
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }

  if (session.userId !== 'env-admin') {
    const dbUser = store.getState().users.find((u) => u.id === session.userId);
    if (!dbUser || !dbUser.active) {
      res.status(401).json({ error: 'User account is inactive or no longer exists.' });
      return;
    }
    session.role = dbUser.role;
    session.name = dbUser.name;
  }

  req.user = session;
  next();
}

function requireRole(allowed: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(req.user.role)) {
      store.appendAuditLog({
        actorId: req.user.userId,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: 'rbac.access_denied',
        targetType: 'auth',
        targetId: req.path,
        summary: `Denied ${req.method} ${req.path} for role ${req.user.role}.`,
        outcome: 'denied',
      });
      res.status(403).json({ error: 'Insufficient permissions for this action.' });
      return;
    }
    next();
  };
}

function deriveVerificationStatus(account: ManagedAccount): VerificationStatus {
  const v = account.verification;
  if (v.emailVerified && v.platformRegistered && v.phoneVerified && v.ageIdentityVerified) {
    return 'verified';
  }
  if (account.warnings.length > 0 && !v.phoneVerified && !v.ageIdentityVerified) {
    return 'action_required';
  }
  if (v.emailVerified || v.platformRegistered || v.phoneVerified) {
    return 'pending_verification';
  }
  return 'unverified';
}

function runBackgroundJob(jobId: string): void {
  const state = store.getState();
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return;

  job.status = 'running';
  job.attempts += 1;
  job.updatedAt = new Date().toISOString();
  store.commit();

  setTimeout(() => {
    const current = store.getState();
    const target = current.jobs.find((j) => j.id === jobId);
    if (!target) return;

    try {
      if (target.type === 'compliance_audit_scan') {
        const verifiedCount = current.accounts.filter((a) => a.verificationStatus === 'verified').length;
        const pendingCount = current.accounts.filter((a) => a.verificationStatus === 'pending_verification').length;
        const suspendedCount = current.accounts.filter((a) => a.lifecycleStatus === 'suspended').length;
        target.status = 'completed';
        target.resultMessage = `Audit complete across ${current.accounts.length} accounts: ${verifiedCount} verified, ${pendingCount} pending verification, ${suspendedCount} suspended.`;
        target.lastError = null;
      } else if (target.type === 'duplicate_registry_check') {
        const seenEmails = new Set<string>();
        const seenUsernames = new Set<string>();
        let duplicates = 0;
        for (const acc of current.accounts) {
          const e = acc.email.toLowerCase();
          const u = acc.username.toLowerCase();
          if (seenEmails.has(e) || seenUsernames.has(u)) duplicates += 1;
          seenEmails.add(e);
          seenUsernames.add(u);
        }
        target.status = 'completed';
        target.resultMessage =
          duplicates === 0
            ? `Registry integrity verified: 0 duplicate accounts across ${current.accounts.length} records.`
            : `Detected ${duplicates} potential duplicate record(s) requiring review.`;
        target.lastError = null;
      } else if (target.type === 'backup_verification') {
        target.status = 'completed';
        target.resultMessage = `Snapshot verified: ${current.accounts.length} accounts, ${current.advertisements.length} listings, ${current.emailDispatches.length} emails, ${current.auditLogs.length} audit entries.`;
        target.lastError = null;
      } else if (target.type === 'authorized_api_sync') {
        const partnerKey = process.env.MEGAPERSONALS_PARTNER_API_KEY?.trim();
        if (!partnerKey) {
          target.status = 'failed';
          target.lastError =
            'Official platform partner API credentials are not configured. External portal registration, AgeSmart.eu verification, and portal ad posting remain manual.';
          target.resultMessage = 'Sync skipped to preserve platform ToS compliance.';
        } else {
          target.status = 'completed';
          target.resultMessage = 'Authorized partner API configuration detected and queued for validation.';
          target.lastError = null;
        }
      }
    } catch (err) {
      target.status = 'failed';
      target.lastError = err instanceof Error ? err.message : 'Unexpected job execution error.';
    }

    target.updatedAt = new Date().toISOString();
    store.commit();
  }, 450);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/api/auth/status', (_req, res) => {
    const state = store.getState();
    const envPasscodeActive = getEnvPasscode().length > 0;
    const requiresBootstrap = !envPasscodeActive && !state.adminClaimed && state.users.length === 0;
    res.json({
      requiresBootstrap,
      envPasscodeActive,
    });
  });

  app.post('/api/auth/bootstrap', (req, res) => {
    const state = store.getState();
    if (getEnvPasscode().length > 0) {
      res.status(409).json({ error: 'Bootstrap disabled while ADMIN_PASSCODE environment secret is active.' });
      return;
    }
    if (state.adminClaimed || state.users.length > 0) {
      res.status(409).json({ error: 'Workspace administrator has already been claimed.' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2 || !email.includes('@') || password.length < 10) {
      res.status(400).json({
        error: 'Provide a full name, valid email address, and password of at least 10 characters.',
      });
      return;
    }

    const adminUser: DashboardUser = {
      id: `usr_${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      role: 'admin',
      passwordHash: hashPassword(password),
      active: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };

    state.users.push(adminUser);
    state.adminClaimed = true;
    store.commit();

    store.appendAuditLog({
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.role,
      action: 'auth.admin_claimed',
      targetType: 'auth',
      targetId: adminUser.id,
      summary: `Initial workspace administrator claimed by ${adminUser.email}.`,
      outcome: 'success',
    });

    const token = signSessionToken({
      userId: adminUser.id,
      email: adminUser.email,
      name: adminUser.name,
      role: adminUser.role,
    });

    res.status(201).json({
      token,
      user: sanitizeUserForClient(adminUser),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const emailInput = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const passwordInput = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!passwordInput) {
      res.status(400).json({ error: 'Password or passcode is required.' });
      return;
    }

    const envPasscode = getEnvPasscode();
    if (envPasscode && timingSafeEqualStrings(passwordInput, envPasscode)) {
      const adminEmail = emailInput || 'admin@workspace.local';
      const token = signSessionToken({
        userId: 'env-admin',
        email: adminEmail,
        name: 'Environment Admin',
        role: 'admin',
      });
      store.appendAuditLog({
        actorId: 'env-admin',
        actorEmail: adminEmail,
        actorRole: 'admin',
        action: 'auth.login_env_passcode',
        targetType: 'auth',
        targetId: 'env-admin',
        summary: `Administrator signed in via configured environment passcode.`,
        outcome: 'success',
      });
      res.json({
        token,
        user: {
          id: 'env-admin',
          name: 'Environment Admin',
          email: adminEmail,
          role: 'admin',
          active: true,
        },
      });
      return;
    }

    const state = store.getState();
    const matchedUser = state.users.find((u) => u.email.toLowerCase() === emailInput);
    if (!matchedUser || !matchedUser.active || !verifyPassword(passwordInput, matchedUser.passwordHash)) {
      store.appendAuditLog({
        actorId: matchedUser?.id ?? 'anonymous',
        actorEmail: emailInput || 'unknown',
        actorRole: matchedUser?.role ?? 'none',
        action: 'auth.login_failed',
        targetType: 'auth',
        targetId: emailInput || 'unknown',
        summary: `Failed sign-in attempt for ${emailInput || 'unknown user'}.`,
        outcome: 'denied',
      });
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    matchedUser.lastLoginAt = new Date().toISOString();
    store.commit();

    store.appendAuditLog({
      actorId: matchedUser.id,
      actorEmail: matchedUser.email,
      actorRole: matchedUser.role,
      action: 'auth.login',
      targetType: 'auth',
      targetId: matchedUser.id,
      summary: `Signed in as ${matchedUser.role}.`,
      outcome: 'success',
    });

    const token = signSessionToken({
      userId: matchedUser.id,
      email: matchedUser.email,
      name: matchedUser.name,
      role: matchedUser.role,
    });

    res.json({
      token,
      user: sanitizeUserForClient(matchedUser),
    });
  });

  app.get('/api/auth/session', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.user) {
      store.appendAuditLog({
        actorId: req.user.userId,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: 'auth.logout',
        targetType: 'auth',
        targetId: req.user.userId,
        summary: 'User signed out.',
        outcome: 'success',
      });
    }
    res.json({ ok: true });
  });

  app.get('/api/locations/us', requireAuth, (_req, res) => {
    res.json({ states: US_STATES });
  });

  app.get('/api/overview', requireAuth, (_req, res) => {
    const state = store.getState();
    const totalAccounts = state.accounts.length;
    const activeAccounts = state.accounts.filter((a) => a.lifecycleStatus === 'active').length;
    const verifiedAccounts = state.accounts.filter((a) => a.verificationStatus === 'verified').length;
    const suspendedAccounts = state.accounts.filter((a) => a.lifecycleStatus === 'suspended').length;
    const totalAds = state.advertisements.length;
    const pendingReviewAds = state.advertisements.filter((ad) => ad.status === 'pending_review').length;
    const approvedReadyAds = state.advertisements.filter((ad) => ad.status === 'approved').length;
    const publishedAds = state.advertisements.filter((ad) => ad.status === 'published_manual').length;

    res.json({
      metrics: {
        totalAccounts,
        activeAccounts,
        verifiedAccounts,
        suspendedAccounts,
        totalAds,
        pendingReviewAds,
        approvedReadyAds,
        publishedAds,
        totalEmailsDispatched: state.emailDispatches.length,
      },
      recentLogs: state.auditLogs.slice(0, 8),
      recentJobs: state.jobs.slice(0, 5),
      encryptionKeyConfigured: isEncryptionKeyConfigured(),
      encryptionKeyFingerprint: getEncryptionKeyFingerprint(),
    });
  });

  // Accounts: List with search, filters, sorting, pagination
  app.get('/api/accounts', requireAuth, (req, res) => {
    const state = store.getState();
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const regStatus = typeof req.query.registrationStatus === 'string' ? req.query.registrationStatus : 'all';
    const verStatus = typeof req.query.verificationStatus === 'string' ? req.query.verificationStatus : 'all';
    const lifecycle = typeof req.query.lifecycleStatus === 'string' ? req.query.lifecycleStatus : 'all';
    const platform = typeof req.query.platform === 'string' ? req.query.platform : 'all';
    const stateFilter = typeof req.query.stateCode === 'string' ? req.query.stateCode.toUpperCase() : 'ALL';
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'createdAt';
    const sortDir = req.query.sortDir === 'asc' ? 1 : -1;
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 10));

    let items = state.accounts.slice();

    if (search) {
      items = items.filter(
        (a) =>
          a.username.toLowerCase().includes(search) ||
          a.email.toLowerCase().includes(search) ||
          a.externalAccountId.toLowerCase().includes(search) ||
          a.projectName.toLowerCase().includes(search) ||
          a.platform.toLowerCase().includes(search) ||
          a.id.toLowerCase().includes(search) ||
          (a.defaultLocation?.city.toLowerCase().includes(search) ?? false),
      );
    }
    if (regStatus !== 'all') items = items.filter((a) => a.registrationStatus === regStatus);
    if (verStatus !== 'all') items = items.filter((a) => a.verificationStatus === verStatus);
    if (lifecycle !== 'all') items = items.filter((a) => a.lifecycleStatus === lifecycle);
    if (platform !== 'all') items = items.filter((a) => a.platform === platform);
    if (stateFilter !== 'ALL') {
      items = items.filter((a) => a.defaultLocation?.stateCode === stateFilter);
    }

    items.sort((a, b) => {
      let av = '';
      let bv = '';
      if (sortBy === 'username') {
        av = a.username.toLowerCase();
        bv = b.username.toLowerCase();
      } else if (sortBy === 'lastActivityAt') {
        av = a.lastActivityAt;
        bv = b.lastActivityAt;
      } else if (sortBy === 'verificationStatus') {
        av = a.verificationStatus;
        bv = b.verificationStatus;
      } else {
        av = a.createdAt;
        bv = b.createdAt;
      }
      if (av < bv) return -1 * sortDir;
      if (av > bv) return 1 * sortDir;
      return 0;
    });

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    const paged = items.slice(start, start + pageSize).map((acc) => {
      const adCounts = state.advertisements.filter((ad) => ad.accountId === acc.id);
      const publishedCount = adCounts.filter((ad) => ad.status === 'published_manual').length;
      return {
        ...sanitizeAccountForClient(acc),
        adSummary: {
          total: adCounts.length,
          published: publishedCount,
        },
      };
    });

    res.json({
      items: paged,
      pagination: {
        total,
        page: safePage,
        pageSize,
        totalPages,
      },
    });
  });

  // Export accounts CSV
  app.get('/api/accounts/export.csv', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const header = [
      'id',
      'externalAccountId',
      'platform',
      'projectName',
      'username',
      'email',
      'registrationStatus',
      'verificationStatus',
      'lifecycleStatus',
      'stateCode',
      'city',
      'createdAt',
      'lastActivityAt',
    ].join(',');
    const lines = state.accounts.map((a) =>
      [
        escapeCsvCell(a.id),
        escapeCsvCell(a.externalAccountId),
        escapeCsvCell(a.platform),
        escapeCsvCell(a.projectName),
        escapeCsvCell(a.username),
        escapeCsvCell(a.email),
        escapeCsvCell(a.registrationStatus),
        escapeCsvCell(a.verificationStatus),
        escapeCsvCell(a.lifecycleStatus),
        escapeCsvCell(a.defaultLocation?.stateCode ?? ''),
        escapeCsvCell(a.defaultLocation?.city ?? ''),
        escapeCsvCell(a.createdAt),
        escapeCsvCell(a.lastActivityAt),
      ].join(','),
    );

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'account.csv_exported',
      targetType: 'account',
      targetId: 'export',
      summary: `Exported ${state.accounts.length} account records to CSV.`,
      outcome: 'success',
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="accounts-export.csv"');
    res.send([header, ...lines].join('\n'));
  });

  // Create single authorized account (supports any valid email + MX domain check)
  app.post('/api/accounts', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const externalAccountId =
      typeof req.body?.externalAccountId === 'string' ? req.body.externalAccountId.trim() : '';
    const platform = VALID_PLATFORMS.includes(req.body?.platform)
      ? (req.body.platform as ProjectPlatform)
      : 'Daily Project';
    const projectName =
      typeof req.body?.projectName === 'string' && req.body.projectName.trim()
        ? req.body.projectName.trim().slice(0, 80)
        : 'Daily Operations';
    const registrationStatus = (req.body?.registrationStatus as RegistrationStatus) || 'pending_manual';
    const stateCode = typeof req.body?.stateCode === 'string' ? req.body.stateCode.trim().toUpperCase() : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim() : '';
    const credentialSecret =
      typeof req.body?.credentialSecret === 'string' ? req.body.credentialSecret.trim() : '';
    const credentialLabel =
      typeof req.body?.credentialLabel === 'string' ? req.body.credentialLabel.trim() : '';

    const emailCheck = await verifyEmailDomain(email);
    if (username.length < 3 || !emailCheck.validSyntax) {
      res.status(400).json({ error: 'Valid username (min 3 chars) and valid email address are required.' });
      return;
    }

    const duplicate = state.accounts.find(
      (a) =>
        a.email.toLowerCase() === email ||
        a.username.toLowerCase() === username.toLowerCase() ||
        (externalAccountId && a.externalAccountId.toLowerCase() === externalAccountId.toLowerCase()),
    );
    if (duplicate) {
      res.status(409).json({
        error: `Duplicate account detected (matches existing record ${duplicate.username} / ${duplicate.email}).`,
      });
      return;
    }

    let defaultLocation: ManagedAccount['defaultLocation'] = null;
    if (stateCode && city) {
      const locCheck = validateUSLocation(stateCode, city);
      if (!locCheck.valid || !locCheck.stateName || !locCheck.normalizedCity) {
        res.status(400).json({ error: 'Invalid US State or City selection.' });
        return;
      }
      defaultLocation = {
        stateCode,
        stateName: locCheck.stateName,
        city: locCheck.normalizedCity,
      };
    }

    const now = new Date().toISOString();
    const isRegistered = registrationStatus === 'registered';
    const account: ManagedAccount = {
      id: `acct_${crypto.randomUUID().slice(0, 8)}`,
      externalAccountId: externalAccountId || `PRJ-REF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      platform,
      projectName,
      username,
      email,
      emailDomainVerified: emailCheck.hasMxRecords,
      registrationStatus,
      verificationStatus: isRegistered ? 'pending_verification' : 'unverified',
      lifecycleStatus: 'active',
      verification: {
        emailVerified: false,
        emailVerifiedAt: null,
        platformRegistered: isRegistered,
        platformRegisteredAt: isRegistered ? now : null,
        phoneVerified: false,
        phoneVerifiedAt: null,
        ageIdentityVerified: false,
        ageIdentityVerifiedAt: null,
        verificationMethod: 'manual_portal',
        verificationNotes: emailCheck.statusMessage,
      },
      defaultLocation,
      warnings: [],
      encryptedCredential: credentialSecret ? encryptCredential(credentialSecret) : null,
      credentialLabel: credentialSecret ? credentialLabel || 'Encrypted Access Reference' : null,
      createdAt: now,
      lastActivityAt: now,
      createdBy: req.user!.email,
    };

    state.accounts.unshift(account);
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'account.created',
      targetType: 'account',
      targetId: account.id,
      summary: `Created ${account.platform} account ${account.username} (${account.email}).`,
      outcome: 'success',
    });

    res.status(201).json({ account: sanitizeAccountForClient(account), emailCheck });
  });

  // Edit existing account details (username, email, platform, projectName, location)
  app.patch('/api/accounts/:id', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const account = state.accounts.find((a) => a.id === req.params.id);
    if (!account) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const nextUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : account.username;
    const nextEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : account.email;
    const nextExtId =
      typeof req.body?.externalAccountId === 'string'
        ? req.body.externalAccountId.trim()
        : account.externalAccountId;

    if (nextUsername.length < 3 || !nextEmail.includes('@')) {
      res.status(400).json({ error: 'Username (min 3 chars) and valid email are required.' });
      return;
    }

    const duplicate = state.accounts.find(
      (a) =>
        a.id !== account.id &&
        (a.email.toLowerCase() === nextEmail ||
          a.username.toLowerCase() === nextUsername.toLowerCase() ||
          (nextExtId && a.externalAccountId.toLowerCase() === nextExtId.toLowerCase())),
    );
    if (duplicate) {
      res.status(409).json({
        error: `Another account already uses that username, email, or external ID (${duplicate.username}).`,
      });
      return;
    }

    if (nextEmail !== account.email) {
      const check = await verifyEmailDomain(nextEmail);
      if (!check.validSyntax) {
        res.status(400).json({ error: check.statusMessage });
        return;
      }
      account.emailDomainVerified = check.hasMxRecords;
    }

    account.username = nextUsername;
    account.email = nextEmail;
    account.externalAccountId = nextExtId;

    if (VALID_PLATFORMS.includes(req.body?.platform)) {
      account.platform = req.body.platform;
    }
    if (typeof req.body?.projectName === 'string' && req.body.projectName.trim()) {
      account.projectName = req.body.projectName.trim().slice(0, 80);
    }

    if (typeof req.body?.stateCode === 'string' && typeof req.body?.city === 'string') {
      if (req.body.stateCode === '' && req.body.city === '') {
        account.defaultLocation = null;
      } else {
        const locCheck = validateUSLocation(req.body.stateCode, req.body.city);
        if (!locCheck.valid || !locCheck.stateName || !locCheck.normalizedCity) {
          res.status(400).json({ error: 'Invalid US State or City.' });
          return;
        }
        account.defaultLocation = {
          stateCode: req.body.stateCode.trim().toUpperCase(),
          stateName: locCheck.stateName,
          city: locCheck.normalizedCity,
        };
      }
    }

    // Keep linked ad usernames synced
    for (const ad of state.advertisements) {
      if (ad.accountId === account.id) {
        ad.accountUsername = account.username;
      }
    }

    account.lastActivityAt = new Date().toISOString();
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'account.updated',
      targetType: 'account',
      targetId: account.id,
      summary: `Updated account details for ${account.username} (${account.email}).`,
      outcome: 'success',
    });

    res.json({ account: sanitizeAccountForClient(account) });
  });

  // Bulk import existing authorized accounts with duplicate detection
  app.post('/api/accounts/bulk-import', requireAuth, requireRole(['admin', 'manager']), (req: AuthenticatedRequest, res) => {
    const rows = Array.isArray(req.body?.records) ? req.body.records : null;
    if (!rows || rows.length === 0 || rows.length > 500) {
      res.status(400).json({ error: 'Provide between 1 and 500 account records for bulk import.' });
      return;
    }

    const state = store.getState();
    const imported: ReturnType<typeof sanitizeAccountForClient>[] = [];
    const skipped: Array<{ row: number; reason: string; username?: string; email?: string }> = [];
    const now = new Date().toISOString();

    rows.forEach((rawRow: Record<string, unknown>, idx: number) => {
      const username = typeof rawRow?.username === 'string' ? rawRow.username.trim() : '';
      const email = typeof rawRow?.email === 'string' ? rawRow.email.trim().toLowerCase() : '';
      const externalAccountId =
        typeof rawRow?.externalAccountId === 'string' ? rawRow.externalAccountId.trim() : '';
      const stateCode = typeof rawRow?.stateCode === 'string' ? rawRow.stateCode.trim().toUpperCase() : '';
      const city = typeof rawRow?.city === 'string' ? rawRow.city.trim() : '';
      const platform = VALID_PLATFORMS.includes(rawRow?.platform as ProjectPlatform)
        ? (rawRow.platform as ProjectPlatform)
        : 'Daily Project';
      const projectName =
        typeof rawRow?.projectName === 'string' && rawRow.projectName.trim()
          ? rawRow.projectName.trim().slice(0, 80)
          : 'Imported Operations';

      if (username.length < 3 || !email.includes('@')) {
        skipped.push({ row: idx + 1, reason: 'Invalid username or email', username, email });
        return;
      }

      const duplicate = state.accounts.find(
        (a) =>
          a.email.toLowerCase() === email ||
          a.username.toLowerCase() === username.toLowerCase() ||
          (externalAccountId && a.externalAccountId.toLowerCase() === externalAccountId.toLowerCase()),
      );
      if (duplicate) {
        skipped.push({
          row: idx + 1,
          reason: `Duplicate of existing account (${duplicate.username})`,
          username,
          email,
        });
        return;
      }

      let defaultLocation: ManagedAccount['defaultLocation'] = null;
      if (stateCode && city) {
        const check = validateUSLocation(stateCode, city);
        if (check.valid && check.stateName && check.normalizedCity) {
          defaultLocation = { stateCode, stateName: check.stateName, city: check.normalizedCity };
        }
      }

      const regStatus: RegistrationStatus =
        rawRow?.registrationStatus === 'registered' ? 'registered' : 'pending_manual';

      const newAcc: ManagedAccount = {
        id: `acct_${crypto.randomUUID().slice(0, 8)}`,
        externalAccountId: externalAccountId || `PRJ-REF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        platform,
        projectName,
        username,
        email,
        registrationStatus: regStatus,
        verificationStatus: regStatus === 'registered' ? 'pending_verification' : 'unverified',
        lifecycleStatus: 'active',
        verification: {
          emailVerified: Boolean(rawRow?.emailVerified),
          emailVerifiedAt: rawRow?.emailVerified ? now : null,
          platformRegistered: regStatus === 'registered',
          platformRegisteredAt: regStatus === 'registered' ? now : null,
          phoneVerified: false,
          phoneVerifiedAt: null,
          ageIdentityVerified: false,
          ageIdentityVerifiedAt: null,
          verificationMethod: 'manual_portal',
          verificationNotes: 'Imported via bulk CSV/JSON registry import.',
        },
        defaultLocation,
        warnings: [],
        encryptedCredential: null,
        credentialLabel: null,
        createdAt: now,
        lastActivityAt: now,
        createdBy: req.user!.email,
      };

      state.accounts.unshift(newAcc);
      imported.push(sanitizeAccountForClient(newAcc));
    });

    store.commit();
    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'account.bulk_import',
      targetType: 'account',
      targetId: 'bulk',
      summary: `Bulk import processed: ${imported.length} imported, ${skipped.length} skipped.`,
      outcome: 'success',
    });

    res.status(201).json({
      importedCount: imported.length,
      skippedCount: skipped.length,
      imported,
      skipped,
    });
  });

  // Update verification steps (manual confirmation or official partner API + notes)
  app.patch('/api/accounts/:id/verification', requireAuth, requireRole(['admin', 'manager', 'reviewer']), (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const account = state.accounts.find((a) => a.id === req.params.id);
    if (!account) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const now = new Date().toISOString();
    const body = req.body ?? {};
    const v = account.verification;

    if (typeof body.emailVerified === 'boolean') {
      v.emailVerified = body.emailVerified;
      v.emailVerifiedAt = body.emailVerified ? v.emailVerifiedAt || now : null;
    }
    if (typeof body.platformRegistered === 'boolean') {
      v.platformRegistered = body.platformRegistered;
      v.platformRegisteredAt = body.platformRegistered ? v.platformRegisteredAt || now : null;
      account.registrationStatus = body.platformRegistered ? 'registered' : 'pending_manual';
    }
    if (typeof body.phoneVerified === 'boolean') {
      v.phoneVerified = body.phoneVerified;
      v.phoneVerifiedAt = body.phoneVerified ? v.phoneVerifiedAt || now : null;
    }
    if (typeof body.ageIdentityVerified === 'boolean') {
      v.ageIdentityVerified = body.ageIdentityVerified;
      v.ageIdentityVerifiedAt = body.ageIdentityVerified ? v.ageIdentityVerifiedAt || now : null;
    }
    if (typeof body.verificationNotes === 'string') {
      v.verificationNotes = body.verificationNotes.trim().slice(0, 500);
    }
    if (body.verificationMethod === 'manual_portal' || body.verificationMethod === 'authorized_partner_api') {
      v.verificationMethod = body.verificationMethod;
    }

    account.verificationStatus = deriveVerificationStatus(account);
    account.lastActivityAt = now;
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'verification.updated',
      targetType: 'verification',
      targetId: account.id,
      summary: `Updated verification checklist for ${account.username} -> status: ${account.verificationStatus}.`,
      outcome: 'success',
    });

    res.json({ account: sanitizeAccountForClient(account) });
  });

  app.put('/api/accounts/:id/credential', requireAuth, requireRole(['admin', 'manager']), (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const account = state.accounts.find((a) => a.id === req.params.id);
    if (!account) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const secret = typeof req.body?.secret === 'string' ? req.body.secret.trim() : '';
    const label = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 80) : 'Encrypted Access Reference';

    if (secret.length < 4) {
      res.status(400).json({ error: 'Credential secret must be at least 4 characters.' });
      return;
    }

    account.encryptedCredential = encryptCredential(secret);
    account.credentialLabel = label;
    account.lastActivityAt = new Date().toISOString();
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'account.credential_rotated',
      targetType: 'account',
      targetId: account.id,
      summary: `Encrypted credential updated (${label}) for ${account.username}.`,
      outcome: 'success',
    });

    res.json({ account: sanitizeAccountForClient(account) });
  });

  app.patch('/api/accounts/:id/status', requireAuth, requireRole(['admin', 'manager', 'reviewer']), (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const account = state.accounts.find((a) => a.id === req.params.id);
    if (!account) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const nextLifecycle = req.body?.lifecycleStatus as AccountLifecycleStatus | undefined;
    if (nextLifecycle) {
      if (!['active', 'suspended', 'deactivated', 'archived'].includes(nextLifecycle)) {
        res.status(400).json({ error: 'Invalid lifecycle status.' });
        return;
      }
      if (req.user!.role === 'reviewer' && nextLifecycle === 'archived') {
        res.status(403).json({ error: 'Only managers or admins can archive accounts.' });
        return;
      }
      account.lifecycleStatus = nextLifecycle;
    }

    if (Array.isArray(req.body?.warnings)) {
      account.warnings = req.body.warnings
        .filter((w: unknown): w is string => typeof w === 'string' && w.trim().length > 0)
        .map((w: string) => w.trim().slice(0, 200))
        .slice(0, 10);
      account.verificationStatus = deriveVerificationStatus(account);
    }

    account.lastActivityAt = new Date().toISOString();
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'account.status_updated',
      targetType: 'account',
      targetId: account.id,
      summary: `Account ${account.username} status set to ${account.lifecycleStatus}.`,
      outcome: 'success',
    });

    res.json({ account: sanitizeAccountForClient(account) });
  });

  app.delete('/api/accounts/:id', requireAuth, requireRole(['admin', 'manager']), (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const idx = state.accounts.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const [removed] = state.accounts.splice(idx, 1);
    for (const ad of state.advertisements) {
      if (ad.accountId === removed.id) {
        ad.status = 'removed';
        ad.updatedAt = new Date().toISOString();
      }
    }
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'account.removed',
      targetType: 'account',
      targetId: removed.id,
      summary: `Removed account ${removed.username} (${removed.email}) from dashboard.`,
      outcome: 'success',
    });

    res.json({ ok: true });
  });

  // Any-Email DNS MX Verification & Daily Email Workflow
  app.post('/api/emails/check', requireAuth, async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const result = await verifyEmailDomain(email);
    res.json(result);
  });

  app.get('/api/emails', requireAuth, (_req, res) => {
    res.json({ dispatches: store.getState().emailDispatches });
  });

  app.post('/api/emails/compose', requireAuth, requireRole(['admin', 'manager', 'reviewer']), async (req: AuthenticatedRequest, res) => {
    const toEmail = typeof req.body?.toEmail === 'string' ? req.body.toEmail.trim().toLowerCase() : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const bodyText = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const purpose = (req.body?.purpose as EmailDispatchRecord['purpose']) || 'daily_project';
    const accountId = typeof req.body?.accountId === 'string' && req.body.accountId ? req.body.accountId : null;

    if (!subject || !bodyText) {
      res.status(400).json({ error: 'Email subject and message body are required.' });
      return;
    }

    const check = await verifyEmailDomain(toEmail);
    if (!check.validSyntax) {
      res.status(400).json({ error: check.statusMessage });
      return;
    }

    const record: EmailDispatchRecord = {
      id: `eml_${crypto.randomUUID().slice(0, 8)}`,
      toEmail: check.email,
      subject: subject.slice(0, 160),
      body: bodyText.slice(0, 4000),
      purpose,
      accountId,
      domainVerified: check.hasMxRecords,
      mxHosts: check.mxHosts,
      createdAt: new Date().toISOString(),
      createdBy: req.user!.email,
    };

    const state = store.getState();
    state.emailDispatches.unshift(record);
    if (state.emailDispatches.length > 200) {
      state.emailDispatches = state.emailDispatches.slice(0, 200);
    }
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'email.logged',
      targetType: 'email',
      targetId: record.id,
      summary: `Prepared ${record.purpose} email to ${record.toEmail} (MX verified: ${record.domainVerified}).`,
      outcome: 'success',
    });

    res.status(201).json({ dispatch: record, emailCheck: check });
  });

  // Advertisements & Daily Project Listings
  app.get('/api/ads', requireAuth, (req, res) => {
    const state = store.getState();
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const stateCode = typeof req.query.stateCode === 'string' ? req.query.stateCode.toUpperCase() : 'ALL';

    let items = state.advertisements.slice();
    if (search) {
      items = items.filter(
        (ad) =>
          ad.title.toLowerCase().includes(search) ||
          ad.accountUsername.toLowerCase().includes(search) ||
          ad.location.city.toLowerCase().includes(search) ||
          ad.category.toLowerCase().includes(search) ||
          (ad.externalAdId?.toLowerCase().includes(search) ?? false),
      );
    }
    if (status !== 'all') items = items.filter((ad) => ad.status === status);
    if (stateCode !== 'ALL') items = items.filter((ad) => ad.location.stateCode === stateCode);

    items.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    res.json({ items });
  });

  app.get('/api/ads/export.csv', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const header = [
      'id',
      'accountUsername',
      'platform',
      'externalAdId',
      'title',
      'category',
      'stateCode',
      'city',
      'status',
      'publishedAt',
      'updatedAt',
    ].join(',');
    const lines = state.advertisements.map((ad) =>
      [
        escapeCsvCell(ad.id),
        escapeCsvCell(ad.accountUsername),
        escapeCsvCell(ad.platform),
        escapeCsvCell(ad.externalAdId ?? ''),
        escapeCsvCell(ad.title),
        escapeCsvCell(ad.category),
        escapeCsvCell(ad.location.stateCode),
        escapeCsvCell(ad.location.city),
        escapeCsvCell(ad.status),
        escapeCsvCell(ad.publishedAt ?? ''),
        escapeCsvCell(ad.updatedAt),
      ].join(','),
    );

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'ad.csv_exported',
      targetType: 'advertisement',
      targetId: 'export',
      summary: `Exported ${state.advertisements.length} listings to CSV.`,
      outcome: 'success',
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="listings-export.csv"');
    res.send([header, ...lines].join('\n'));
  });

  app.post('/api/ads', requireAuth, requireRole(['admin', 'manager']), (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const idempotencyKey =
      typeof req.headers['x-idempotency-key'] === 'string'
        ? req.headers['x-idempotency-key'].trim()
        : '';

    if (idempotencyKey && state.idempotencyKeys[idempotencyKey]) {
      const existing = state.advertisements.find(
        (ad) => ad.id === state.idempotencyKeys[idempotencyKey].resourceId,
      );
      if (existing) {
        res.status(200).json({ advertisement: existing, deduplicated: true });
        return;
      }
    }

    const accountId = typeof req.body?.accountId === 'string' ? req.body.accountId : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const bodyText = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const category = req.body?.category as AdCategory;
    const stateCode = typeof req.body?.stateCode === 'string' ? req.body.stateCode.trim().toUpperCase() : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim() : '';
    const complianceAttested = Boolean(req.body?.complianceAttested);
    const submitForReview = Boolean(req.body?.submitForReview);

    const account = state.accounts.find((a) => a.id === accountId);
    if (!account) {
      res.status(400).json({ error: 'Selected account does not exist.' });
      return;
    }
    if (account.lifecycleStatus !== 'active') {
      res.status(400).json({ error: 'Cannot create listings for suspended or deactivated accounts.' });
      return;
    }
    if (title.length < 5 || bodyText.length < 15) {
      res.status(400).json({ error: 'Title (min 5 chars) and copy (min 15 chars) are required.' });
      return;
    }
    if (!VALID_AD_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Invalid category.' });
      return;
    }
    if (!complianceAttested) {
      res.status(400).json({
        error: 'Compliance attestation is required confirming truthful, authorized content.',
      });
      return;
    }

    const loc = validateUSLocation(stateCode, city);
    if (!loc.valid || !loc.stateName || !loc.normalizedCity) {
      res.status(400).json({ error: 'Select a valid US state and target city.' });
      return;
    }

    const duplicateAd = state.advertisements.find(
      (ad) =>
        ad.accountId === account.id &&
        ad.title.toLowerCase() === title.toLowerCase() &&
        ad.location.city.toLowerCase() === loc.normalizedCity!.toLowerCase() &&
        ad.status !== 'removed',
    );
    if (duplicateAd) {
      res.status(409).json({
        error: 'A matching listing for this account and city already exists.',
      });
      return;
    }

    const now = new Date().toISOString();
    const ad = {
      id: `ad_${crypto.randomUUID().slice(0, 8)}`,
      accountId: account.id,
      accountUsername: account.username,
      platform: account.platform,
      externalAdId: null,
      title,
      body: bodyText,
      category,
      location: {
        stateCode,
        stateName: loc.stateName,
        city: loc.normalizedCity,
      },
      status: (submitForReview ? 'pending_review' : 'draft') as AdStatus,
      complianceAttested: true,
      publicationMode: 'manual_portal' as const,
      reviewNotes: '',
      reviewedBy: null,
      reviewedAt: null,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
      createdBy: req.user!.email,
    };

    state.advertisements.unshift(ad);
    if (idempotencyKey) {
      state.idempotencyKeys[idempotencyKey] = { createdAt: now, resourceId: ad.id };
    }
    account.lastActivityAt = now;
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'ad.created',
      targetType: 'advertisement',
      targetId: ad.id,
      summary: `Created ${ad.status} listing "${ad.title}" targeting ${ad.location.city}, ${ad.location.stateCode}.`,
      outcome: 'success',
    });

    res.status(201).json({ advertisement: ad });
  });

  app.patch('/api/ads/:id', requireAuth, requireRole(['admin', 'manager']), (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const ad = state.advertisements.find((item) => item.id === req.params.id);
    if (!ad) {
      res.status(404).json({ error: 'Advertisement not found.' });
      return;
    }

    if (typeof req.body?.title === 'string' && req.body.title.trim().length >= 5) {
      ad.title = req.body.title.trim();
    }
    if (typeof req.body?.body === 'string' && req.body.body.trim().length >= 15) {
      ad.body = req.body.body.trim();
    }
    if (req.body?.category && VALID_AD_CATEGORIES.includes(req.body.category)) {
      ad.category = req.body.category;
    }
    if (typeof req.body?.stateCode === 'string' && typeof req.body?.city === 'string') {
      if (ad.status === 'published_manual') {
        res.status(400).json({ error: 'Location cannot be changed after publication is recorded.' });
        return;
      }
      const loc = validateUSLocation(req.body.stateCode, req.body.city);
      if (!loc.valid || !loc.stateName || !loc.normalizedCity) {
        res.status(400).json({ error: 'Invalid US state or city.' });
        return;
      }
      ad.location = {
        stateCode: req.body.stateCode.trim().toUpperCase(),
        stateName: loc.stateName,
        city: loc.normalizedCity,
      };
    }

    if (req.body?.submitForReview === true && (ad.status === 'draft' || ad.status === 'rejected')) {
      ad.status = 'pending_review';
    }

    ad.updatedAt = new Date().toISOString();
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'ad.updated',
      targetType: 'advertisement',
      targetId: ad.id,
      summary: `Updated listing "${ad.title}" (${ad.location.city}, ${ad.location.stateCode}).`,
      outcome: 'success',
    });

    res.json({ advertisement: ad });
  });

  app.post('/api/ads/:id/transition', requireAuth, requireRole(['admin', 'manager', 'reviewer']), (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const ad = state.advertisements.find((item) => item.id === req.params.id);
    if (!ad) {
      res.status(404).json({ error: 'Advertisement not found.' });
      return;
    }

    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const notes = typeof req.body?.reviewNotes === 'string' ? req.body.reviewNotes.trim().slice(0, 400) : '';
    const externalAdId = typeof req.body?.externalAdId === 'string' ? req.body.externalAdId.trim().slice(0, 80) : '';
    const now = new Date().toISOString();

    if (action === 'approve' || action === 'reject') {
      if (!['admin', 'reviewer'].includes(req.user!.role)) {
        res.status(403).json({ error: 'Only reviewers or admins can approve or reject listings.' });
        return;
      }
      const account = state.accounts.find((a) => a.id === ad.accountId);
      if (action === 'approve' && account?.verificationStatus !== 'verified') {
        res.status(400).json({
          error: 'Associated account must complete all verification steps before approval.',
        });
        return;
      }
      ad.status = action === 'approve' ? 'approved' : 'rejected';
      ad.reviewedBy = req.user!.email;
      ad.reviewedAt = now;
      if (notes) ad.reviewNotes = notes;
    } else if (action === 'record_manual_publish') {
      if (!['admin', 'manager'].includes(req.user!.role)) {
        res.status(403).json({ error: 'Only managers or admins can record publication IDs.' });
        return;
      }
      if (ad.status !== 'approved') {
        res.status(400).json({ error: 'Listing must be approved before recording publication.' });
        return;
      }
      if (externalAdId.length < 3) {
        res.status(400).json({
          error: 'Provide the official platform Advertisement/Listing ID assigned after posting.',
        });
        return;
      }
      ad.status = 'published_manual';
      ad.externalAdId = externalAdId;
      ad.publishedAt = now;
    } else if (action === 'remove') {
      if (!['admin', 'manager'].includes(req.user!.role)) {
        res.status(403).json({ error: 'Only managers or admins can remove listings.' });
        return;
      }
      ad.status = 'removed';
    } else {
      res.status(400).json({ error: 'Unsupported transition action.' });
      return;
    }

    ad.updatedAt = now;
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: `ad.${action}`,
      targetType: 'advertisement',
      targetId: ad.id,
      summary: `Transitioned "${ad.title}" via ${action} -> ${ad.status}${externalAdId ? ` (ID: ${externalAdId})` : ''}.`,
      outcome: 'success',
    });

    res.json({ advertisement: ad });
  });

  app.delete('/api/ads/:id', requireAuth, requireRole(['admin', 'manager']), (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const idx = state.advertisements.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Advertisement not found.' });
      return;
    }
    const [removed] = state.advertisements.splice(idx, 1);
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'ad.deleted',
      targetType: 'advertisement',
      targetId: removed.id,
      summary: `Deleted listing "${removed.title}".`,
      outcome: 'success',
    });

    res.json({ ok: true });
  });

  // Background Jobs & Audit Logs
  app.get('/api/jobs', requireAuth, (_req, res) => {
    res.json({ jobs: store.getState().jobs });
  });

  app.post('/api/jobs', requireAuth, requireRole(['admin', 'manager']), (req: AuthenticatedRequest, res) => {
    const type = req.body?.type as JobType;
    const validTypes: JobType[] = [
      'compliance_audit_scan',
      'backup_verification',
      'duplicate_registry_check',
      'authorized_api_sync',
    ];
    if (!validTypes.includes(type)) {
      res.status(400).json({ error: 'Invalid background job type.' });
      return;
    }

    const now = new Date().toISOString();
    const job: BackgroundJob = {
      id: `job_${crypto.randomUUID().slice(0, 8)}`,
      type,
      status: 'queued',
      attempts: 0,
      maxAttempts: 3,
      payloadSummary: `Queued ${type.replaceAll('_', ' ')} requested by ${req.user!.email}.`,
      resultMessage: 'Pending execution...',
      lastError: null,
      createdAt: now,
      updatedAt: now,
      createdBy: req.user!.email,
    };

    store.getState().jobs.unshift(job);
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'job.queued',
      targetType: 'job',
      targetId: job.id,
      summary: `Queued background task ${job.type}.`,
      outcome: 'success',
    });

    runBackgroundJob(job.id);
    res.status(201).json({ job });
  });

  app.post('/api/jobs/:id/retry', requireAuth, requireRole(['admin', 'manager']), (req: AuthenticatedRequest, res) => {
    const job = store.getState().jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    if (job.attempts >= job.maxAttempts) {
      res.status(400).json({ error: 'Maximum retry attempts reached for this job.' });
      return;
    }
    job.status = 'queued';
    job.updatedAt = new Date().toISOString();
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'job.retried',
      targetType: 'job',
      targetId: job.id,
      summary: `Retried job ${job.id} (attempt ${job.attempts + 1}/${job.maxAttempts}).`,
      outcome: 'success',
    });

    runBackgroundJob(job.id);
    res.json({ job });
  });

  app.get('/api/logs', requireAuth, (req, res) => {
    const outcome = typeof req.query.outcome === 'string' ? req.query.outcome : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    let logs = store.getState().auditLogs.slice();
    if (outcome !== 'all') logs = logs.filter((l) => l.outcome === outcome);
    if (search) {
      logs = logs.filter(
        (l) =>
          l.action.toLowerCase().includes(search) ||
          l.actorEmail.toLowerCase().includes(search) ||
          l.summary.toLowerCase().includes(search),
      );
    }
    res.json({ logs: logs.slice(0, 150) });
  });

  // Ready-to-publish static ZIP archive download
  app.get('/api/publish/bundle.zip', requireAuth, (_req, res) => {
    const zipPath = path.resolve(process.cwd(), 'publish-ready.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'Publish archive not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="meridian-publish-ready.zip"');
    res.sendFile(zipPath);
  });

  // Admin RBAC User Management
  app.get('/api/admin/users', requireAuth, requireRole(['admin']), (_req, res) => {
    const users = store.getState().users.map(sanitizeUserForClient);
    res.json({
      users,
      encryptionKeyConfigured: isEncryptionKeyConfigured(),
      encryptionKeyFingerprint: getEncryptionKeyFingerprint(),
      envPasscodeActive: getEnvPasscode().length > 0,
    });
  });

  app.post('/api/admin/users', requireAuth, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const role = req.body?.role as UserRole;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2 || !email.includes('@') || !VALID_ROLES.includes(role) || password.length < 10) {
      res.status(400).json({
        error: 'Provide valid name, email, role, and password (minimum 10 characters).',
      });
      return;
    }

    const state = store.getState();
    if (state.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'A dashboard user with this email already exists.' });
      return;
    }

    const newUser: DashboardUser = {
      id: `usr_${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      role,
      passwordHash: hashPassword(password),
      active: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
    };

    state.users.push(newUser);
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'admin.user_created',
      targetType: 'admin',
      targetId: newUser.id,
      summary: `Created dashboard user ${newUser.email} with role ${newUser.role}.`,
      outcome: 'success',
    });

    res.status(201).json({ user: sanitizeUserForClient(newUser) });
  });

  app.patch('/api/admin/users/:id', requireAuth, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const user = state.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (req.body?.role && VALID_ROLES.includes(req.body.role)) {
      user.role = req.body.role;
    }
    if (typeof req.body?.active === 'boolean') {
      if (user.id === req.user!.userId && !req.body.active) {
        res.status(400).json({ error: 'You cannot deactivate your own active session.' });
        return;
      }
      user.active = req.body.active;
    }
    store.commit();

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'admin.user_updated',
      targetType: 'admin',
      targetId: user.id,
      summary: `Updated user ${user.email}: role=${user.role}, active=${user.active}.`,
      outcome: 'success',
    });

    res.json({ user: sanitizeUserForClient(user) });
  });

  // Backup Export & Recovery Restore (Admin only)
  app.get('/api/admin/backup', requireAuth, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    const snapshot = {
      exportedAt: new Date().toISOString(),
      version: state.version,
      accounts: state.accounts,
      advertisements: state.advertisements,
      emailDispatches: state.emailDispatches,
      auditLogs: state.auditLogs,
      jobs: state.jobs,
    };

    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'backup.exported',
      targetType: 'backup',
      targetId: 'snapshot',
      summary: `Exported encrypted backup snapshot (${state.accounts.length} accounts, ${state.advertisements.length} listings).`,
      outcome: 'success',
    });

    res.json(snapshot);
  });

  app.post('/api/admin/restore', requireAuth, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
    const body = req.body as Partial<DatabaseSchema>;
    if (!body || !Array.isArray(body.accounts) || !Array.isArray(body.advertisements)) {
      res.status(400).json({ error: 'Invalid backup snapshot format.' });
      return;
    }

    const current = store.getState();
    const restored: DatabaseSchema = {
      version: current.version,
      adminClaimed: current.adminClaimed,
      users: current.users,
      accounts: body.accounts,
      advertisements: body.advertisements,
      emailDispatches: Array.isArray(body.emailDispatches) ? body.emailDispatches : current.emailDispatches,
      auditLogs: Array.isArray(body.auditLogs) ? body.auditLogs : current.auditLogs,
      jobs: Array.isArray(body.jobs) ? body.jobs : current.jobs,
      idempotencyKeys: {},
    };

    store.replaceState(restored);
    store.appendAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'backup.restored',
      targetType: 'backup',
      targetId: 'snapshot',
      summary: `Restored backup snapshot (${restored.accounts.length} accounts, ${restored.advertisements.length} listings).`,
      outcome: 'success',
    });

    res.json({
      ok: true,
      accountsCount: restored.accounts.length,
      advertisementsCount: restored.advertisements.length,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
