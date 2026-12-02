import dns from 'node:dns/promises';

export interface EmailCheckResult {
  email: string;
  validSyntax: boolean;
  domain: string | null;
  hasMxRecords: boolean;
  mxHosts: string[];
  statusMessage: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DOMAIN_REGEX = /^[a-z0-9.-]+\.[a-z]{2,}$/i;

export async function verifyEmailDomain(rawEmail: string): Promise<EmailCheckResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    return {
      email,
      validSyntax: false,
      domain: null,
      hasMxRecords: false,
      mxHosts: [],
      statusMessage: 'Invalid email address format.',
    };
  }

  const domain = email.split('@')[1] || '';
  if (!DOMAIN_REGEX.test(domain)) {
    return {
      email,
      validSyntax: false,
      domain,
      hasMxRecords: false,
      mxHosts: [],
      statusMessage: 'Email domain contains invalid characters.',
    };
  }

  try {
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('DNS lookup timed out')), 3500),
    );
    const records = await Promise.race([dns.resolveMx(domain), timeoutPromise]);
    const sortedHosts = records
      .slice()
      .sort((a, b) => a.priority - b.priority)
      .map((r) => r.exchange)
      .slice(0, 5);

    if (sortedHosts.length > 0) {
      return {
        email,
        validSyntax: true,
        domain,
        hasMxRecords: true,
        mxHosts: sortedHosts,
        statusMessage: `Valid email and active mail servers found for ${domain}.`,
      };
    }

    return {
      email,
      validSyntax: true,
      domain,
      hasMxRecords: false,
      mxHosts: [],
      statusMessage: `Syntax is valid, but no MX mail records were found for ${domain}.`,
    };
  } catch {
    return {
      email,
      validSyntax: true,
      domain,
      hasMxRecords: false,
      mxHosts: [],
      statusMessage: `Syntax is valid for ${domain} (DNS MX lookup unavailable or unverified).`,
    };
  }
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Neutralize CSV formula injection (=, +, -, @, tab, CR)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
