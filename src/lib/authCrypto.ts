import crypto from 'node:crypto';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  const stableSeed =
    process.env.DATABASE_URL?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    '';
  if (stableSeed) {
    return crypto
      .createHmac('sha256', 'affordable-wear-session-key-v1')
      .update(stableSeed)
      .digest('hex');
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(keyHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function normalizeEnvEmail(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim()
    .toLowerCase();
}

export function isAuthorizedOwnerEmail(
  candidateEmail: string | undefined | null,
  authorizedEmail: string | undefined | null
): boolean {
  const candidate = normalizeEnvEmail(candidateEmail);
  const authorized = normalizeEnvEmail(authorizedEmail);
  if (!candidate || !authorized) return false;
  return timingSafeStringEqual(candidate, authorized);
}

export function createEmailVerificationToken(): {
  rawToken: string;
  tokenHash: string;
  expiresAt: Date;
} {
  const rawToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = hashVerificationToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return { rawToken, tokenHash, expiresAt };
}

export function hashVerificationToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

export interface AdminSessionClaims {
  sub: number;
  email: string;
  displayName: string;
  role: 'admin';
  exp: number;
}

export interface CustomerSessionClaims {
  sub: number;
  email: string;
  fullName: string;
  role: 'customer';
  exp: number;
}

type SessionClaims = AdminSessionClaims | CustomerSessionClaims;

const ROLE_DOMAIN_PREFIX = {
  admin: 'mv_admin_v1',
  customer: 'mv_customer_v1',
} as const;

export function signSessionToken(
  claims: Omit<AdminSessionClaims, 'exp'> | Omit<CustomerSessionClaims, 'exp'>,
  ttlSeconds = 60 * 60 * 12
): string {
  const fullClaims: SessionClaims = {
    ...claims,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const prefix = ROLE_DOMAIN_PREFIX[fullClaims.role];
  const encodedPayload = Buffer.from(JSON.stringify(fullClaims), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${prefix}.${encodedPayload}`)
    .digest('base64url');
  return `${prefix}.${encodedPayload}.${sig}`;
}

export function verifySessionToken<T extends 'admin' | 'customer'>(
  token: string,
  expectedRole: T
): (T extends 'admin' ? AdminSessionClaims : CustomerSessionClaims) | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [prefix, encodedPayload, sig] = parts;
  const expectedPrefix = ROLE_DOMAIN_PREFIX[expectedRole];
  if (prefix !== expectedPrefix || !encodedPayload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${prefix}.${encodedPayload}`)
    .digest('base64url');

  if (!timingSafeStringEqual(sig, expectedSig)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as SessionClaims;
    if (decoded.role !== expectedRole) return null;
    if (typeof decoded.exp !== 'number' || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded as T extends 'admin'
      ? AdminSessionClaims
      : CustomerSessionClaims;
  } catch {
    return null;
  }
}
