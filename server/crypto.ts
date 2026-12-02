import crypto from 'node:crypto';
import type { EncryptedSecret, SessionPayload } from './types.js';

// Session signing key: uses process.env.SESSION_SECRET when configured,
// otherwise generates an ephemeral 32-byte key in memory (never written to disk).
const SESSION_SECRET: Buffer = process.env.SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET).digest()
  : crypto.randomBytes(32);

// Credential encryption key: uses process.env.CREDENTIAL_ENCRYPTION_KEY when configured,
// otherwise generates an ephemeral 32-byte key in memory (never written to disk).
const EPHEMERAL_CRED_KEY = crypto.randomBytes(32);

function getCredentialKey(): { key: Buffer; configured: boolean; fingerprint: string } {
  const raw = process.env.CREDENTIAL_ENCRYPTION_KEY?.trim();
  if (raw && raw.length > 0) {
    const key = crypto.createHash('sha256').update(raw).digest();
    const fingerprint = crypto.createHash('sha256').update(key).digest('hex').slice(0, 8);
    return { key, configured: true, fingerprint };
  }
  const fingerprint = crypto.createHash('sha256').update(EPHEMERAL_CRED_KEY).digest('hex').slice(0, 8);
  return { key: EPHEMERAL_CRED_KEY, configured: false, fingerprint };
}

export function isEncryptionKeyConfigured(): boolean {
  return Boolean(process.env.CREDENTIAL_ENCRYPTION_KEY?.trim());
}

export function getEncryptionKeyFingerprint(): string {
  return getCredentialKey().fingerprint;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const aBuf = crypto.createHash('sha256').update(a).digest();
  const bBuf = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export function encryptCredential(plaintext: string): EncryptedSecret {
  const { key, fingerprint } = getCredentialKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
    keyFingerprint: fingerprint,
    updatedAt: new Date().toISOString(),
  };
}

export function decryptCredentialMeta(secret: EncryptedSecret | null): {
  present: boolean;
  keyFingerprint: string | null;
  decryptableWithCurrentKey: boolean;
  updatedAt: string | null;
} {
  if (!secret) {
    return {
      present: false,
      keyFingerprint: null,
      decryptableWithCurrentKey: false,
      updatedAt: null,
    };
  }
  const { key } = getCredentialKey();
  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(secret.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(secret.authTag, 'base64'));
    Buffer.concat([
      decipher.update(Buffer.from(secret.ciphertext, 'base64')),
      decipher.final(),
    ]);
    return {
      present: true,
      keyFingerprint: secret.keyFingerprint,
      decryptableWithCurrentKey: true,
      updatedAt: secret.updatedAt,
    };
  } catch {
    return {
      present: true,
      keyFingerprint: secret.keyFingerprint,
      decryptableWithCurrentKey: false,
      updatedAt: secret.updatedAt,
    };
  }
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>, ttlSeconds = 60 * 60 * 8): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
