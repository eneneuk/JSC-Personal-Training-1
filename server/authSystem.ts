import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';

export type ServerUserAccessTier = 'free' | 'paid' | 'paying_user' | 'admin' | 'developer';

export interface ServerAuthUserRecord {
  uid: string;
  email: string;
  displayName: string;
  passwordHash: string | null;
  emailVerified: boolean;
  accessTier: ServerUserAccessTier;
  freeTrialGrantedAt?: number;
  freeTrialExpiresAt?: number;
  createdAt: number;
  updatedAt: number;
}

interface PendingAuthTokenRecord {
  tokenHash: string;
  codeHash?: string;
  codeAttempts?: number;
  purpose: 'registration' | 'password_reset';
  email: string;
  displayName?: string;
  expiresAt: number;
  used: boolean;
  createdAt: number;
}

export interface AdminBookedConsultationRecord {
  id: string;
  clientUid?: string;
  clientEmail?: string;
  clientName: string;
  dateIso: string;
  startTime: string;
  location: string;
  notes?: string;
  bookedByAdminEmail: string;
  bookedAtIso: string;
  alertId?: string;
}

export interface IntroOfferRedemptionRecord {
  id: string;
  clientUid?: string;
  clientEmail?: string;
  clientName?: string;
  paymentChoice?: 'full' | 'deposit';
  bookedAtIso: string;
}

interface AuthStoreData {
  accounts: ServerAuthUserRecord[];
  pendingTokens: PendingAuthTokenRecord[];
  deletedEmails?: string[];
  adminBookedConsultations?: AdminBookedConsultationRecord[];
  introOfferRedemptions?: IntroOfferRedemptionRecord[];
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const STANDARD_SIGNUP_FREE_TRIAL_DAYS = 7;
const STANDARD_SIGNUP_FREE_TRIAL_MS = STANDARD_SIGNUP_FREE_TRIAL_DAYS * 24 * 60 * 60 * 1000;

const ADMIN_EMAIL = 'jsc.pt.performance@gmail.com';
function normalizeEnvSecret(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  const unquoted =
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
      ? trimmed.slice(1, -1).trim()
      : trimmed;
  if (
    !unquoted ||
    unquoted === 'MY_GEMINI_API_KEY' ||
    unquoted === 'MY_APP_URL' ||
    unquoted.startsWith('REPLACE_') ||
    unquoted.startsWith('YOUR_')
  ) {
    return '';
  }
  return unquoted;
}

function getEnvSecretByKeys(keys: string[]): string {
  for (const key of keys) {
    const val = normalizeEnvSecret(process.env[key]);
    if (val) return val;
  }

  const lowerTargets = keys.map((k) => k.toLowerCase());
  for (const [envKey, envVal] of Object.entries(process.env)) {
    if (lowerTargets.includes(envKey.toLowerCase())) {
      const val = normalizeEnvSecret(envVal);
      if (val) return val;
    }
  }

  try {
    if (fs.existsSync('/proc/52/environ')) {
      const envStr = fs.readFileSync('/proc/52/environ', 'utf8');
      for (const entry of envStr.split('\0')) {
        const eqIdx = entry.indexOf('=');
        if (eqIdx <= 0) continue;
        const k = entry.slice(0, eqIdx);
        if (lowerTargets.includes(k.toLowerCase())) {
          const val = normalizeEnvSecret(entry.slice(eqIdx + 1));
          if (val) {
            process.env[k] = val;
            return val;
          }
        }
      }
    }
  } catch {
    // ignore container proc environ read failure
  }

  return '';
}

const rawConfiguredDeveloperEmail = normalizeEnvSecret(
  getEnvSecretByKeys(['DEVELOPER_ADMIN_EMAIL'])
).toLowerCase();
const DEVELOPER_ADMIN_EMAIL =
  rawConfiguredDeveloperEmail && rawConfiguredDeveloperEmail !== 'eneneuk@gmail.com'
    ? rawConfiguredDeveloperEmail
    : 'developer.admin@collettpt.co.uk';
const PAID_MEMBER_EMAIL = 'paid.member@collettpt.co.uk';

const CORE_ACCOUNTS: Array<{
  uid: string;
  email: string;
  displayName: string;
  accessTier: ServerUserAccessTier;
  envPasswordKeys: string[];
  envHashKeys: string[];
}> = [
  {
    uid: 'collett_paid_member_uid',
    email: PAID_MEMBER_EMAIL,
    displayName: 'Jordan Paid (Collett PT Member)',
    accessTier: 'paid',
    envPasswordKeys: [
      'PAID_MEMBER_PASSWORD',
      'MEMBER_INITIAL_PASSWORD',
      'paid_member_password',
      'paid_member',
    ],
    envHashKeys: ['PAID_MEMBER_PASSWORD_HASH', 'paid_member_password_hash'],
  },
  {
    uid: 'collett_trainer_admin_uid',
    email: ADMIN_EMAIL,
    displayName: 'Jake Collett',
    accessTier: 'admin',
    envPasswordKeys: [
      'ADMIN_TRAINER_PASSWORD',
      'ADMIN_INITIAL_PASSWORD',
      'admin_trainer_password',
      'admin_trainer',
    ],
    envHashKeys: ['ADMIN_TRAINER_PASSWORD_HASH', 'admin_trainer_password_hash'],
  },
  {
    uid: 'collett_developer_admin_uid',
    email: DEVELOPER_ADMIN_EMAIL,
    displayName: 'Developer Admin (Collett PT)',
    accessTier: 'developer',
    envPasswordKeys: [
      'DEVELOPER_ADMIN_PASSWORD',
      'DEVELOPER_INITIAL_PASSWORD',
      'developer_admin_password',
      'developer_admin',
    ],
    envHashKeys: ['DEVELOPER_ADMIN_PASSWORD_HASH', 'developer_admin_password_hash'],
  },
];

// Session HMAC signing key: reads process.env.AUTH_SESSION_SECRET with an ephemeral in-memory random fallback
const SESSION_SIGNING_SECRET =
  getEnvSecretByKeys(['AUTH_SESSION_SECRET']) || crypto.randomBytes(32).toString('hex');

const revokedSessionTokens = new Set<string>();

const configuredDataDir = normalizeEnvSecret(process.env.AUTH_DATA_DIR || process.env.DATA_DIR);
const AUTH_STORE_DIR = configuredDataDir
  ? path.resolve(process.cwd(), configuredDataDir)
  : path.resolve(process.cwd(), 'data');
const AUTH_STORE_FILE = path.join(AUTH_STORE_DIR, 'auth-users.json');

function ensureStoreDirectory() {
  if (!fs.existsSync(AUTH_STORE_DIR)) {
    fs.mkdirSync(AUTH_STORE_DIR, { recursive: true });
  }
}

function normalizeEmail(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function isValidEmail(email: string): boolean {
  return email.length > 3 && email.length <= 254 && EMAIL_REGEX.test(email);
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derivedKey}`;
}

function verifyPasswordScrypt(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const salt = parts[1];
  const expectedHex = parts[2];
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function hashVerificationCode(email: string, code: string): string {
  return sha256Hex(`${email.trim().toLowerCase()}:${code.trim()}`);
}

function resolveTierForEmail(email: string, existingTier?: ServerUserAccessTier): ServerUserAccessTier {
  const lower = email.toLowerCase();
  if (lower === ADMIN_EMAIL) return 'admin';
  if (lower === DEVELOPER_ADMIN_EMAIL) return 'developer';
  if (lower === PAID_MEMBER_EMAIL) return 'paid';
  return existingTier === 'developer' ? 'free' : existingTier || 'free';
}

function loadAuthStore(): AuthStoreData {
  ensureStoreDirectory();
  let store: AuthStoreData = {
    accounts: [],
    pendingTokens: [],
    deletedEmails: [],
    adminBookedConsultations: [],
    introOfferRedemptions: [],
  };

  try {
    if (fs.existsSync(AUTH_STORE_FILE)) {
      const raw = fs.readFileSync(AUTH_STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
      if (Array.isArray(parsed.accounts)) {
        store.accounts = parsed.accounts;
      }
      if (Array.isArray(parsed.pendingTokens)) {
        store.pendingTokens = parsed.pendingTokens;
      }
      if (Array.isArray(parsed.deletedEmails)) {
        store.deletedEmails = parsed.deletedEmails
          .filter((e): e is string => typeof e === 'string')
          .map((e) => e.trim().toLowerCase());
      }
      if (Array.isArray(parsed.adminBookedConsultations)) {
        store.adminBookedConsultations = parsed.adminBookedConsultations;
      }
      if (Array.isArray(parsed.introOfferRedemptions)) {
        store.introOfferRedemptions = parsed.introOfferRedemptions;
      }
    }
  } catch {
    store = {
      accounts: [],
      pendingTokens: [],
      deletedEmails: [],
      adminBookedConsultations: [],
      introOfferRedemptions: [],
    };
  }

  const deletedEmailSet = new Set(store.deletedEmails || []);

  // Ensure the core accounts exist in metadata (without hardcoded passwords), removing any legacy removed email and skipping non-admin accounts deleted by an Admin
  let changed = false;
  const now = Date.now();
  const legacyRemovedCount = store.accounts.length;
  store.accounts = store.accounts.filter(
    (a) => a.email.toLowerCase() !== 'eneneuk@gmail.com'
  );
  if (store.accounts.length !== legacyRemovedCount) {
    changed = true;
  }
  for (const core of CORE_ACCOUNTS) {
    const isProtectedAdmin = core.accessTier === 'admin' || core.accessTier === 'developer';
    if (!isProtectedAdmin && deletedEmailSet.has(core.email.toLowerCase())) {
      continue;
    }
    const existing = store.accounts.find((a) => a.email.toLowerCase() === core.email);
    if (!existing) {
      store.accounts.push({
        uid: core.uid,
        email: core.email,
        displayName: core.displayName,
        passwordHash: null,
        emailVerified: true,
        accessTier: core.accessTier,
        createdAt: now,
        updatedAt: now,
      });
      changed = true;
    } else if (existing.accessTier !== core.accessTier) {
      existing.accessTier = core.accessTier;
      changed = true;
    }
  }

  // Prune expired or used tokens older than 1 hour
  const beforeCount = store.pendingTokens.length;
  store.pendingTokens = store.pendingTokens.filter(
    (t) => !t.used && t.expiresAt > now
  );
  if (store.pendingTokens.length !== beforeCount) {
    changed = true;
  }

  if (changed) {
    saveAuthStore(store);
  }
  return store;
}

function saveAuthStore(store: AuthStoreData) {
  ensureStoreDirectory();
  fs.writeFileSync(AUTH_STORE_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function signSessionToken(user: {
  uid: string;
  email: string;
  displayName: string;
  accessTier: ServerUserAccessTier;
}): string {
  const payload = {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    accessTier: user.accessTier,
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifySessionToken(token: string): {
  uid: string;
  email: string;
  displayName: string;
  accessTier: ServerUserAccessTier;
} | null {
  if (!token || revokedSessionTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payloadB64)
    .digest('base64url');

  if (!timingSafeCompareStrings(sigB64, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      uid?: string;
      email?: string;
      displayName?: string;
      accessTier?: ServerUserAccessTier;
      exp?: number;
    };
    if (!parsed.uid || !parsed.email || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return {
      uid: parsed.uid,
      email: parsed.email,
      displayName: parsed.displayName || parsed.email.split('@')[0],
      accessTier: resolveTierForEmail(parsed.email, parsed.accessTier),
    };
  } catch {
    return null;
  }
}

const SESSION_COOKIE_NAME = 'jsc_auth_session';

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return req.secure || forwardedProto === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000);
  const encoded = encodeURIComponent(token);
  const attrs = isHttpsRequest(req)
    ? `Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`
    : `Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; SameSite=Lax`;
  res.append('Set-Cookie', `${SESSION_COOKIE_NAME}=${encoded}; ${attrs}`);
}

function clearSessionCookie(req: Request, res: Response): void {
  const attrs = isHttpsRequest(req)
    ? 'Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; Max-Age=0; HttpOnly; SameSite=Lax';
  res.append('Set-Cookie', `${SESSION_COOKIE_NAME}=; ${attrs}`);
}

function extractSessionToken(req: Request): string {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  return (cookies[SESSION_COOKIE_NAME] || '').trim();
}

function isValidSameOriginMutation(req: Request): boolean {
  const requestedWith = String(req.headers['x-requested-with'] || '').trim();
  if (requestedWith === 'XMLHttpRequest') return true;
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

function normalizePublicEmailBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  // AI Studio's private developer iframe URL (ais-dev-*) returns HTTP 403 when opened from external emails.
  // Route external email links to the publicly reachable Shared App URL (ais-pre-*).
  if (/^https:\/\/ais-dev-([a-z0-9-]+)\.([a-z0-9-]+)\.run\.app$/i.test(trimmed)) {
    return trimmed.replace(/^https:\/\/ais-dev-/i, 'https://ais-pre-');
  }
  return trimmed;
}

function resolveAppBaseUrl(req: Request): string {
  const publicEnvUrl = (process.env.PUBLIC_APP_URL || '').trim();
  if (publicEnvUrl && /^https?:\/\//i.test(publicEnvUrl) && !publicEnvUrl.includes('MY_APP_URL')) {
    return normalizePublicEmailBaseUrl(publicEnvUrl);
  }
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl && /^https?:\/\//i.test(envUrl) && !envUrl.includes('MY_APP_URL')) {
    return normalizePublicEmailBaseUrl(envUrl);
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  const safeHost = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost) ? rawHost : 'localhost:3000';
  const safeProto = forwardedProto === 'http' ? 'http' : 'https';
  return normalizePublicEmailBaseUrl(`${safeProto}://${safeHost}`);
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const DEFAULT_SYSTEM_EMAIL_SENDER = 'admin@jscpersonaltraining.co.uk';
export const DEFAULT_SYSTEM_GMAIL_USER = DEFAULT_SYSTEM_EMAIL_SENDER;
export const DEFAULT_SMTP_HOST = 'gukm1092.siteground.biz';
export const DEFAULT_SMTP_PORT = 465;
export const DEFAULT_IMAP_HOST = 'gukm1092.siteground.biz';
export const DEFAULT_IMAP_PORT = 993;

const AUTHORIZED_ADMIN_GMAIL_EMAILS = new Set<string>([
  ADMIN_EMAIL.toLowerCase(),
]);

interface SyncedAdminGmailSender {
  accessToken: string;
  emailAddress: string;
  linkedAtMs: number;
}

// Held strictly in server RAM only (never written to disk, logs, or browser storage)
let syncedAdminGmailSender: SyncedAdminGmailSender | null = null;
const GOOGLE_OAUTH_APPROX_TTL_MS = 58 * 60 * 1000; // Google browser OAuth access tokens expire after ~60 mins

let cachedFirebaseProjectId: string | null = null;
function getFirebaseProjectId(): string {
  if (cachedFirebaseProjectId) return cachedFirebaseProjectId;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId && typeof parsed.projectId === 'string') {
        cachedFirebaseProjectId = parsed.projectId.trim();
        return cachedFirebaseProjectId;
      }
    }
  } catch {
    // ignore read failure
  }
  return '';
}

let cachedFirebasePublicCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

async function fetchFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedFirebasePublicCerts && cachedFirebasePublicCerts.expiresAtMs > now) {
    return cachedFirebasePublicCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(8000) }
  );
  if (!resp.ok) {
    throw new Error(`Unable to fetch Google public certificates (HTTP ${resp.status}).`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  cachedFirebasePublicCerts = {
    certs,
    expiresAtMs: now + ttlMs,
  };
  return certs;
}

async function verifyAuthorizedAdminFirebaseIdToken(
  idToken: string
): Promise<{ valid: boolean; emailAddress?: string }> {
  const clean = idToken.trim();
  const parts = clean.split('.');
  if (parts.length !== 3) return { valid: false };
  const projectId = getFirebaseProjectId();
  if (!projectId) return { valid: false };

  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) return { valid: false };
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300 ||
      payload.email_verified !== true
    ) {
      return { valid: false };
    }

    const email = normalizeEmail(payload.email);
    if (!email || !AUTHORIZED_ADMIN_GMAIL_EMAILS.has(email)) {
      return { valid: false };
    }

    const certs = await fetchFirebasePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return { valid: false };

    const signedContent = Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8');
    const signature = Buffer.from(parts[2], 'base64url');
    const verified = crypto.verify('RSA-SHA256', signedContent, certPem, signature);
    if (!verified) return { valid: false };

    return { valid: true, emailAddress: email };
  } catch {
    return { valid: false };
  }
}

export async function authorizeAdminRequest(req: Request): Promise<{
  authorized: boolean;
  emailAddress?: string;
  googleAccessToken?: string;
  error?: string;
}> {
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearer) {
    return { authorized: false, error: 'Admin authorization required.' };
  }

  // 1. Server session HMAC token
  const sessionUser = verifySessionToken(bearer);
  if (
    sessionUser &&
    (sessionUser.accessTier === 'admin' || sessionUser.accessTier === 'developer')
  ) {
    return { authorized: true, emailAddress: sessionUser.email };
  }

  // 2. Persistent Firebase Auth RS256 ID token for authorized admin email
  const firebaseCheck = await verifyAuthorizedAdminFirebaseIdToken(bearer);
  if (firebaseCheck.valid && firebaseCheck.emailAddress) {
    return { authorized: true, emailAddress: firebaseCheck.emailAddress };
  }

  // 3. Live Google OAuth access token for authorized admin Gmail
  const googleCheck = await verifyGoogleGmailAccessToken(bearer);
  if (googleCheck.valid && googleCheck.emailAddress) {
    return {
      authorized: true,
      emailAddress: googleCheck.emailAddress,
      googleAccessToken: bearer,
    };
  }

  return {
    authorized: false,
    error: googleCheck.error || 'Only authorized admin accounts can access this endpoint.',
  };
}

function getSyncedBridgeRemainingMinutes(): number {
  if (!syncedAdminGmailSender) return 0;
  const elapsedMs = Date.now() - syncedAdminGmailSender.linkedAtMs;
  const remainingMs = Math.max(0, GOOGLE_OAUTH_APPROX_TTL_MS - elapsedMs);
  return Math.ceil(remainingMs / 60000);
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function encodeRfc2047Subject(subject: string): string {
  const clean = sanitizeHeaderValue(subject);
  if (/^[\x20-\x7E]*$/.test(clean)) {
    return clean;
  }
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

function buildMultipartMimeBuffer(params: {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}): Buffer {
  const boundary = `cpt_${crypto.randomBytes(12).toString('hex')}`;
  const headers: string[] = [
    `From: ${sanitizeHeaderValue(params.from)}`,
    `To: ${sanitizeHeaderValue(params.to)}`,
  ];
  if (params.replyTo) {
    headers.push(`Reply-To: ${sanitizeHeaderValue(params.replyTo)}`);
  }
  headers.push(
    `Subject: ${encodeRfc2047Subject(params.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomBytes(12).toString('hex')}@jscpersonaltraining.co.uk>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(params.text, 'utf8').toString('base64'),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(params.html, 'utf8').toString('base64'),
    '',
    `--${boundary}--`
  );

  return Buffer.from(headers.join('\r\n'), 'utf8');
}

function buildMultipartMimeBase64Url(params: {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}): string {
  return buildMultipartMimeBuffer(params).toString('base64url');
}

async function verifyGoogleGmailAccessToken(
  accessToken: string
): Promise<{ valid: boolean; emailAddress?: string; error?: string }> {
  const cleanToken = accessToken.trim();
  if (!cleanToken || cleanToken.length < 20 || cleanToken.length > 4096) {
    return { valid: false, error: 'Missing or invalid Google access token.' };
  }
  try {
    const resp = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
      headers: {
        Authorization: `Bearer ${cleanToken}`,
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) {
      return {
        valid: false,
        error:
          resp.status === 401 || resp.status === 403
            ? 'Google Gmail authorization is expired or missing Gmail permissions. Please Sign in with Google again.'
            : `Unable to verify Google Gmail account (HTTP ${resp.status}).`,
      };
    }
    const data = (await resp.json().catch(() => ({}))) as { emailAddress?: string };
    const emailAddress = normalizeEmail(data.emailAddress);
    if (!isValidEmail(emailAddress)) {
      return { valid: false, error: 'Google profile did not return a valid Gmail address.' };
    }
    if (!AUTHORIZED_ADMIN_GMAIL_EMAILS.has(emailAddress)) {
      return {
        valid: false,
        error: `Only the authorized admin Gmail account (${ADMIN_EMAIL}) can be linked as the automated sender.`,
      };
    }
    return { valid: true, emailAddress };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Unable to reach Gmail API for verification.',
    };
  }
}

interface SystemSmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromEmail: string;
  fromHeader: string;
  imapHost: string;
  imapPort: number;
  resendApiKey: string;
}

function getSystemSmtpConfig(): SystemSmtpConfig {
  const host = getEnvSecretByKeys(['SMTP_HOST']) || DEFAULT_SMTP_HOST;
  const rawPort = Number(getEnvSecretByKeys(['SMTP_PORT']) || DEFAULT_SMTP_PORT);
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : DEFAULT_SMTP_PORT;
  const user = sanitizeHeaderValue(
    getEnvSecretByKeys(['SMTP_USER', 'SYSTEM_EMAIL_USER']) || DEFAULT_SYSTEM_EMAIL_SENDER
  );
  const pass = getEnvSecretByKeys([
    'ADMIN_EMAIL_PASSWORD',
    'SMTP_PASS',
    'admin_email_password',
    'SITEGROUND_EMAIL_PASSWORD',
    'EMAIL_PASSWORD',
  ]);
  const fromEmailRaw =
    getEnvSecretByKeys(['SMTP_FROM']) || user || DEFAULT_SYSTEM_EMAIL_SENDER;
  const fromEmail = sanitizeHeaderValue(fromEmailRaw);
  const explicitHeader = getEnvSecretByKeys(['SYSTEM_EMAIL_FROM']);
  const fromHeader = sanitizeHeaderValue(
    explicitHeader ||
      (fromEmail.includes('<') ? fromEmail : `JSC Personal Training <${fromEmail}>`)
  );
  const imapHost = getEnvSecretByKeys(['IMAP_HOST']) || DEFAULT_IMAP_HOST;
  const rawImapPort = Number(getEnvSecretByKeys(['IMAP_PORT']) || DEFAULT_IMAP_PORT);
  const imapPort =
    Number.isFinite(rawImapPort) && rawImapPort > 0 ? rawImapPort : DEFAULT_IMAP_PORT;
  const resendApiKey = getEnvSecretByKeys(['RESEND_API_KEY']);

  return {
    host,
    port,
    secure: port === 465,
    user,
    pass,
    fromEmail,
    fromHeader,
    imapHost,
    imapPort,
    resendApiKey,
  };
}

export function isEnvEmailConfigured(): boolean {
  const cfg = getSystemSmtpConfig();
  const hasSmtp = Boolean(cfg.host && cfg.user && cfg.pass);
  const hasResend = Boolean(cfg.resendApiKey);
  return hasSmtp || hasResend;
}

export function isServerEmailConfigured(): boolean {
  return isEnvEmailConfigured();
}

let cachedSmtpVerification: {
  verified: boolean;
  checkedAtMs: number;
  senderEmail: string;
  host: string;
  port: number;
  error: string | null;
} | null = null;
const SMTP_VERIFY_CACHE_TTL_MS = 5 * 60 * 1000;
const SMTP_VERIFY_MIN_FORCE_INTERVAL_MS = 15 * 1000;

async function verifyPermanentSmtp(forceRefresh = false): Promise<{
  smtpVerified: boolean | null;
  smtpVerifiedAtIso: string | null;
  smtpError: string | null;
}> {
  const cfg = getSystemSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return { smtpVerified: null, smtpVerifiedAtIso: null, smtpError: null };
  }
  const now = Date.now();
  if (
    cachedSmtpVerification &&
    cachedSmtpVerification.senderEmail === cfg.user &&
    cachedSmtpVerification.host === cfg.host &&
    cachedSmtpVerification.port === cfg.port &&
    ((!forceRefresh && now - cachedSmtpVerification.checkedAtMs < SMTP_VERIFY_CACHE_TTL_MS) ||
      (forceRefresh && now - cachedSmtpVerification.checkedAtMs < SMTP_VERIFY_MIN_FORCE_INTERVAL_MS))
  ) {
    return {
      smtpVerified: cachedSmtpVerification.verified,
      smtpVerifiedAtIso: new Date(cachedSmtpVerification.checkedAtMs).toISOString(),
      smtpError: cachedSmtpVerification.error,
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });
    await transporter.verify();
    cachedSmtpVerification = {
      verified: true,
      checkedAtMs: now,
      senderEmail: cfg.user,
      host: cfg.host,
      port: cfg.port,
      error: null,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    const lower = rawMsg.toLowerCase();
    const safeError =
      lower.includes('535') || lower.includes('invalid login') || lower.includes('eauth')
        ? `SMTP server (${cfg.host}:${cfg.port}) rejected the password for ${cfg.user}. Please double-check ADMIN_EMAIL_PASSWORD in Settings → Secrets / your hosting Environment Variables.`
        : `Could not reach SMTP server ${cfg.host}:${cfg.port} right now (${rawMsg.slice(0, 120)}).`;
    cachedSmtpVerification = {
      verified: false,
      checkedAtMs: now,
      senderEmail: cfg.user,
      host: cfg.host,
      port: cfg.port,
      error: safeError,
    };
  }

  return {
    smtpVerified: cachedSmtpVerification.verified,
    smtpVerifiedAtIso: new Date(cachedSmtpVerification.checkedAtMs).toISOString(),
    smtpError: cachedSmtpVerification.error,
  };
}

let cachedImapVerification: {
  verified: boolean;
  checkedAtMs: number;
  user: string;
  host: string;
  port: number;
  error: string | null;
} | null = null;

function createSitegroundImapClient(cfg: SystemSmtpConfig): ImapFlow {
  const client = new ImapFlow({
    host: cfg.imapHost,
    port: cfg.imapPort,
    secure: cfg.imapPort === 993,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    logger: false,
    disableAutoIdle: true,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
  client.on('error', () => {
    // Handled via try/finally lifecycle around connect & commands
  });
  return client;
}

function stripHtmlToPlainTextServer(html: string): string {
  if (!html) return '';
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatImapAddressEntries(
  entries?: Array<{ name?: string; address?: string }> | null
): string {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  return entries
    .map((entry) => {
      const addr = (entry?.address || '').trim();
      const name = (entry?.name || '').trim();
      if (name && addr) return `${name} <${addr}>`;
      return addr || name;
    })
    .filter(Boolean)
    .join(', ');
}

function formatImapErrorMessage(err: unknown, cfg: SystemSmtpConfig): {
  status: number;
  message: string;
  authFailed: boolean;
} {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  const authFailed =
    lower.includes('authenticationfailed') ||
    lower.includes('invalid credentials') ||
    lower.includes('invalid login') ||
    lower.includes('eauth') ||
    lower.includes('auth');
  if (authFailed) {
    return {
      status: 401,
      authFailed: true,
      message: `IMAP server (${cfg.imapHost}:${cfg.imapPort}) rejected the password for ${cfg.user}. Please double-check ADMIN_EMAIL_PASSWORD in Settings → Secrets / hosting Environment Variables.`,
    };
  }
  return {
    status: 502,
    authFailed: false,
    message: `Could not reach IMAP server ${cfg.imapHost}:${cfg.imapPort} (${raw.slice(0, 120)}).`,
  };
}

async function resolveSitegroundImapFolders(client: ImapFlow): Promise<{
  inboxPath: string;
  sentPath: string | null;
  trashPath: string | null;
}> {
  const mailboxes = await client.list();
  const inboxPath =
    mailboxes.find((m) => m.path.toUpperCase() === 'INBOX')?.path || 'INBOX';
  const sentPath =
    mailboxes.find((m) => m.specialUse === '\\Sent')?.path ||
    mailboxes.find((m) =>
      /^(INBOX[./])?(sent|sent items|sent messages|sent mail)$/i.test(m.path)
    )?.path ||
    null;
  const trashPath =
    mailboxes.find((m) => m.specialUse === '\\Trash')?.path ||
    mailboxes.find((m) =>
      /^(INBOX[./])?(trash|bin|deleted|deleted items|deleted messages)$/i.test(m.path)
    )?.path ||
    null;
  return { inboxPath, sentPath, trashPath };
}

async function verifyPermanentImap(forceRefresh = false): Promise<{
  imapVerified: boolean | null;
  imapVerifiedAtIso: string | null;
  imapError: string | null;
}> {
  const cfg = getSystemSmtpConfig();
  if (!cfg.imapHost || !cfg.user || !cfg.pass) {
    return { imapVerified: null, imapVerifiedAtIso: null, imapError: null };
  }
  const now = Date.now();
  if (
    cachedImapVerification &&
    cachedImapVerification.user === cfg.user &&
    cachedImapVerification.host === cfg.imapHost &&
    cachedImapVerification.port === cfg.imapPort &&
    ((!forceRefresh && now - cachedImapVerification.checkedAtMs < SMTP_VERIFY_CACHE_TTL_MS) ||
      (forceRefresh && now - cachedImapVerification.checkedAtMs < SMTP_VERIFY_MIN_FORCE_INTERVAL_MS))
  ) {
    return {
      imapVerified: cachedImapVerification.verified,
      imapVerifiedAtIso: new Date(cachedImapVerification.checkedAtMs).toISOString(),
      imapError: cachedImapVerification.error,
    };
  }

  const client = createSitegroundImapClient(cfg);
  try {
    await client.connect();
    cachedImapVerification = {
      verified: true,
      checkedAtMs: now,
      user: cfg.user,
      host: cfg.imapHost,
      port: cfg.imapPort,
      error: null,
    };
  } catch (err) {
    const formatted = formatImapErrorMessage(err, cfg);
    cachedImapVerification = {
      verified: false,
      checkedAtMs: now,
      user: cfg.user,
      host: cfg.imapHost,
      port: cfg.imapPort,
      error: formatted.message,
    };
  } finally {
    await client.logout().catch(() => {
      client.close();
    });
  }

  return {
    imapVerified: cachedImapVerification.verified,
    imapVerifiedAtIso: new Date(cachedImapVerification.checkedAtMs).toISOString(),
    imapError: cachedImapVerification.error,
  };
}

interface ServerMailboxMessageSummary {
  id: string;
  mailboxPath: string;
  uid: number;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  rawDateIso: string;
  snippet: string;
  bodyText: string;
  isUnread: boolean;
  labelIds: string[];
}

async function fetchImapMessagesFromFolder(
  client: ImapFlow,
  cfg: SystemSmtpConfig,
  mailboxPath: string,
  folderTag: 'INBOX' | 'SENT',
  q: string,
  limit: number
): Promise<{ total: number; items: ServerMailboxMessageSummary[] }> {
  const lock = await client.getMailboxLock(mailboxPath);
  try {
    const mailboxTotal =
      client.mailbox && typeof client.mailbox === 'object' && 'exists' in client.mailbox
        ? Number(client.mailbox.exists || 0)
        : 0;
    if (mailboxTotal <= 0) {
      return { total: 0, items: [] };
    }

    const searchQuery = q
      ? { or: [{ subject: q }, { from: q }, { to: q }, { text: q }] }
      : { all: true };
    const found = await client.search(searchQuery, { uid: true });
    const uidList = Array.isArray(found) ? [...found].sort((a, b) => a - b) : [];
    const targetUids = uidList.slice(-limit).reverse();
    if (targetUids.length === 0) {
      return { total: mailboxTotal, items: [] };
    }

    const items: ServerMailboxMessageSummary[] = [];
    for await (const msg of client.fetch(
      targetUids,
      { uid: true, envelope: true, flags: true, internalDate: true, source: true },
      { uid: true }
    )) {
      let subject = msg.envelope?.subject || '';
      let from = formatImapAddressEntries(msg.envelope?.from);
      let to = formatImapAddressEntries(msg.envelope?.to);
      let parsedDate: Date | null =
        msg.internalDate instanceof Date
          ? msg.internalDate
          : msg.envelope?.date instanceof Date
            ? msg.envelope.date
            : null;
      let threadId = msg.envelope?.messageId || `${mailboxPath}::${msg.uid}`;
      let bodyText = '';

      if (msg.source) {
        try {
          const parsed = await simpleParser(msg.source);
          if (parsed.subject) subject = parsed.subject;
          if (parsed.from?.text) from = parsed.from.text;
          if (parsed.to) {
            const toVal = Array.isArray(parsed.to)
              ? parsed.to.map((t) => t.text).filter(Boolean).join(', ')
              : parsed.to.text;
            if (toVal) to = toVal;
          }
          if (parsed.date instanceof Date && Number.isFinite(parsed.date.getTime())) {
            parsedDate = parsed.date;
          }
          if (parsed.messageId) {
            threadId = parsed.messageId;
          }
          const rawText = typeof parsed.text === 'string' ? parsed.text.trim() : '';
          const rawHtml = typeof parsed.html === 'string' ? stripHtmlToPlainTextServer(parsed.html) : '';
          bodyText = rawText || rawHtml;
        } catch {
          // fallback cleanly to IMAP envelope metadata
        }
      }

      const validDate =
        parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate : new Date();
      const isUnread = !(msg.flags && msg.flags.has('\\Seen'));
      const cleanSnippet = bodyText.replace(/\s+/g, ' ').trim().slice(0, 160);

      items.push({
        id: `${mailboxPath}::${msg.uid}`,
        mailboxPath,
        uid: msg.uid,
        threadId,
        subject: subject.trim() || '(No Subject)',
        from: from.trim() || 'Unknown Sender',
        to: to.trim() || cfg.user,
        rawDateIso: validDate.toISOString(),
        snippet: cleanSnippet || '(No preview available)',
        bodyText: bodyText || '(Empty message body)',
        isUnread,
        labelIds: [folderTag, ...(isUnread ? ['UNREAD'] : [])],
      });
    }

    items.sort((a, b) => Date.parse(b.rawDateIso) - Date.parse(a.rawDateIso));
    return { total: mailboxTotal, items };
  } finally {
    lock.release();
  }
}

async function appendSentCopyToSitegroundImap(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}): Promise<void> {
  const cfg = getSystemSmtpConfig();
  if (!cfg.imapHost || !cfg.user || !cfg.pass) return;
  const client = createSitegroundImapClient(cfg);
  try {
    await client.connect();
    const { sentPath } = await resolveSitegroundImapFolders(client);
    if (!sentPath) return;
    const rawBuffer = buildMultipartMimeBuffer({
      from: cfg.fromHeader,
      to: params.to,
      replyTo: params.replyTo || cfg.user,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });
    await client.append(sentPath, rawBuffer, ['\\Seen'], new Date());
  } catch {
    // Non-fatal: outbound SMTP already succeeded
  } finally {
    await client.logout().catch(() => {
      client.close();
    });
  }
}

export function getActiveSystemSenderEmail(): string {
  return getSystemSmtpConfig().user || DEFAULT_SYSTEM_EMAIL_SENDER;
}

function wrapEmailHtmlDocument(innerHtml: string, subject: string): string {
  const trimmed = innerHtml.trim();
  if (/^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) {
    return trimmed;
  }
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0">',
    `  <title>${escapeHtml(subject)}</title>`,
    '</head>',
    '<body style="margin: 0; padding: 20px; background-color: #f8fafc;">',
    `  ${trimmed}`,
    '  <p style="max-width: 560px; margin: 14px auto 0; font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, sans-serif; font-size: 11px; line-height: 1.5; color: #64748b; text-align: center;">',
    '    JSC Personal Training &middot; 10 Park Road, Raunds, Wellingborough NN9 6JL &middot; <a href="https://jscpersonaltraining.co.uk" style="color: #64748b;">jscpersonaltraining.co.uk</a>',
    '  </p>',
    '</body>',
    '</html>',
  ].join('\n');
}

type PooledSmtpTransporter = ReturnType<typeof nodemailer.createTransport>;
let pooledSmtpTransporter: PooledSmtpTransporter | null = null;
let pooledSmtpSignature = '';
let permanentMailboxKeepaliveTimer: ReturnType<typeof setInterval> | null = null;

function getPooledSmtpTransporter(
  cfg: SystemSmtpConfig,
  senderDomain: string
): PooledSmtpTransporter {
  const sig = `${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}|${crypto
    .createHash('sha256')
    .update(cfg.pass)
    .digest('hex')
    .slice(0, 16)}`;
  if (pooledSmtpTransporter && pooledSmtpSignature === sig) {
    return pooledSmtpTransporter;
  }
  if (pooledSmtpTransporter) {
    try {
      pooledSmtpTransporter.close();
    } catch {
      // ignore close errors
    }
  }
  pooledSmtpTransporter = nodemailer.createTransport({
    pool: true,
    maxConnections: 3,
    maxMessages: Infinity,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    name: senderDomain,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
  pooledSmtpSignature = sig;
  return pooledSmtpTransporter;
}

function resetPooledSmtpTransporter(): void {
  if (pooledSmtpTransporter) {
    try {
      pooledSmtpTransporter.close();
    } catch {
      // ignore close errors
    }
  }
  pooledSmtpTransporter = null;
  pooledSmtpSignature = '';
}

export function startPermanentMailboxKeepalive(): void {
  if (permanentMailboxKeepaliveTimer) return;
  const runHeartbeat = async () => {
    const cfg = getSystemSmtpConfig();
    if (!cfg.host || !cfg.user || !cfg.pass) return;
    await Promise.allSettled([verifyPermanentSmtp(true), verifyPermanentImap(true)]);
  };
  // Warm up permanent SMTP (465) + IMAP (993) login shortly after boot and keep alive every 15 minutes
  setTimeout(() => {
    void runHeartbeat();
  }, 4000);
  permanentMailboxKeepaliveTimer = setInterval(() => {
    void runHeartbeat();
  }, 15 * 60 * 1000);
}

export async function sendSystemEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}): Promise<{
  delivered: boolean;
  provider: 'smtp' | 'resend' | 'none';
  senderEmail?: string;
  error?: string;
}> {
  const cfg = getSystemSmtpConfig();
  const safeTo = sanitizeHeaderValue(params.to);
  const safeSubject = sanitizeHeaderValue(params.subject);
  const safeReplyTo = params.replyTo
    ? sanitizeHeaderValue(params.replyTo)
    : cfg.user;
  const senderDomain =
    (cfg.user.includes('@') ? cfg.user.split('@')[1] : 'jscpersonaltraining.co.uk') ||
    'jscpersonaltraining.co.uk';
  const wrappedHtml = wrapEmailHtmlDocument(params.html, safeSubject);
  const generatedMessageId = `<${crypto.randomBytes(12).toString('hex')}@${senderDomain}>`;
  let lastError: string | undefined;

  // Priority 1: Dedicated SiteGround SMTP permanent pool (admin@jscpersonaltraining.co.uk via gukm1092.siteground.biz:465)
  if (cfg.host && cfg.user && cfg.pass) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const transporter = getPooledSmtpTransporter(cfg, senderDomain);
        await transporter.sendMail({
          from: cfg.fromHeader,
          to: safeTo,
          replyTo: safeReplyTo,
          subject: safeSubject,
          html: wrappedHtml,
          text: params.text,
          messageId: generatedMessageId,
          envelope: {
            from: cfg.user,
            to: safeTo,
          },
        });
        cachedSmtpVerification = {
          verified: true,
          checkedAtMs: Date.now(),
          senderEmail: cfg.user,
          host: cfg.host,
          port: cfg.port,
          error: null,
        };
        // Best-effort async copy to SiteGround IMAP Sent folder so all automated emails appear in Sent
        void appendSentCopyToSitegroundImap({
          to: safeTo,
          replyTo: safeReplyTo,
          subject: safeSubject,
          html: wrappedHtml,
          text: params.text,
        });
        return { delivered: true, provider: 'smtp', senderEmail: cfg.user };
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'SMTP delivery failed';
        resetPooledSmtpTransporter();
        const lower = lastError.toLowerCase();
        const isAuthError =
          lower.includes('535') || lower.includes('invalid login') || lower.includes('eauth');
        if (isAuthError) break;
      }
    }
  } else {
    lastError = `Mailbox password is not set yet. Add ADMIN_EMAIL_PASSWORD for ${cfg.user} (${cfg.host}:${cfg.port}) in Settings → Secrets or your hosting Environment Variables.`;
  }

  // Priority 2: Resend API (optional explicit fallback if RESEND_API_KEY is configured)
  if (cfg.resendApiKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: cfg.fromHeader,
          to: [safeTo],
          reply_to: safeReplyTo,
          subject: safeSubject,
          html: wrappedHtml,
          text: params.text,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (resp.ok) {
        return { delivered: true, provider: 'resend', senderEmail: cfg.user };
      }
      const errText = await resp.text().catch(() => '');
      lastError = errText.slice(0, 200) || lastError;
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Resend request failed';
    }
  }

  return {
    delivered: false,
    provider: 'none',
    senderEmail: cfg.user,
    error: lastError,
  };
}

function buildRegistrationSystemEmail(params: {
  displayName: string;
  completionUrl: string;
  verificationCode: string;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(params.displayName);
  const safeUrl = escapeHtml(params.completionUrl);
  const safeCode = escapeHtml(params.verificationCode);
  return {
    subject: 'Complete Your JSC Personal Training Registration',
    text: [
      `Hi ${params.displayName},`,
      '',
      'Thank you for registering with JSC Personal Training.',
      'To confirm that this email address belongs to you and set your account password, please click the secure link below (valid for 30 minutes):',
      '',
      params.completionUrl,
      '',
      `Or enter this 6-digit verification code directly on the registration screen: ${params.verificationCode}`,
      '',
      'As soon as you set your password and log in, you will automatically receive 7 days of free access to both the AI Meal Scanner and the AI Meal Planner as standard.',
      '',
      'If you did not request this registration, you can safely ignore this email.',
      '',
      'JSC Personal Training · 10 Park Road, Raunds, Wellingborough NN9 6JL · https://jscpersonaltraining.co.uk',
    ].join('\n'),
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
        <p style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #e11d48; font-weight: 700; margin: 0 0 8px;">JSC Personal Training · Account Verification</p>
        <h2 style="margin: 0 0 12px; font-size: 20px; color: #0f172a;">Confirm Your Email &amp; Set Your Password</h2>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">Hi ${safeName},</p>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
          Please confirm that this email address belongs to you by clicking the button below. You will be asked to enter your desired password twice to complete your registration.
        </p>
        <div style="margin: 16px 0; padding: 12px 14px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; font-size: 13px; line-height: 1.5; color: #065f46;">
          <strong>Included as standard:</strong> As soon as you set your password and log in, you automatically receive <strong>7 days of free access</strong> to the <strong>AI Meal Scanner</strong> and <strong>AI Meal Planner</strong>.
        </div>
        <p style="margin: 24px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 22px; border-radius: 8px;">
            Complete Registration &amp; Set Password
          </a>
        </p>
        <div style="margin: 20px 0; padding: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; text-align: center;">
          <p style="margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; font-weight: 700;">Or Enter This 6-Digit Verification Code In The App</p>
          <p style="margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 28px; font-weight: 800; letter-spacing: 0.24em; color: #0f172a;">${safeCode}</p>
        </div>
        <p style="font-size: 12px; line-height: 1.5; color: #64748b;">
          This link and verification code expire in 30 minutes and can only be used once. If you did not request an account with JSC Personal Training, you can safely ignore this email.
        </p>
      </div>
    `,
  };
}

function buildRegistrationCompletedWelcomeEmail(params: {
  displayName: string;
  email: string;
  hasActive7DayTrial: boolean;
  appUrl: string;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(params.displayName);
  const safeEmail = escapeHtml(params.email);
  const safeUrl = escapeHtml(params.appUrl);
  return {
    subject: 'Welcome to JSC Personal Training — Registration Confirmed',
    text: [
      `Hi ${params.displayName},`,
      '',
      `Your JSC Personal Training account (${params.email}) is now active and your password has been saved.`,
      ...(params.hasActive7DayTrial
        ? [
            '',
            'Your 7-Day Free Access to the AI Meal Scanner and AI Meal Planner is now unlocked.',
          ]
        : []),
      '',
      `Sign in anytime here: ${params.appUrl}`,
      '',
      'Best regards,',
      'Jake Collett · JSC Personal Training',
      'admin@jscpersonaltraining.co.uk',
    ].join('\n'),
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
        <p style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #e11d48; font-weight: 700; margin: 0 0 8px;">JSC Personal Training · Registration Confirmed</p>
        <h2 style="margin: 0 0 12px; font-size: 20px; color: #0f172a;">Welcome to JSC Personal Training, ${safeName}!</h2>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
          Your registration for <strong style="font-family: ui-monospace, monospace;">${safeEmail}</strong> is complete and your account is ready.
        </p>
        ${
          params.hasActive7DayTrial
            ? `<div style="margin: 16px 0; padding: 12px 14px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; font-size: 13px; line-height: 1.5; color: #065f46;">
                 <strong>7-Day Free Access Unlocked:</strong> You now have 7 days of free access to the <strong>AI Meal Scanner</strong> and <strong>AI Meal Planner</strong>.
               </div>`
            : ''
        }
        <p style="margin: 24px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 22px; border-radius: 8px;">
            Open JSC Personal Training
          </a>
        </p>
        <p style="font-size: 12px; line-height: 1.5; color: #64748b;">
          Sent from admin@jscpersonaltraining.co.uk · Reply to this email anytime if you need help getting started.
        </p>
      </div>
    `,
  };
}

function buildPasswordResetSystemEmail(params: {
  displayName: string;
  resetUrl: string;
  verificationCode: string;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(params.displayName);
  const safeUrl = escapeHtml(params.resetUrl);
  const safeCode = escapeHtml(params.verificationCode);
  return {
    subject: 'Reset Your JSC Personal Training Password',
    text: [
      `Hi ${params.displayName},`,
      '',
      'We received a request to reset the password for your JSC Personal Training account.',
      'Open the secure link below to enter and confirm a new password (valid for 30 minutes):',
      '',
      params.resetUrl,
      '',
      `Or enter this 6-digit password reset code directly in the app: ${params.verificationCode}`,
      '',
      'If you did not request a password reset, no changes have been made and you can safely ignore this email.',
      '',
      'JSC Personal Training · 10 Park Road, Raunds, Wellingborough NN9 6JL · https://jscpersonaltraining.co.uk',
    ].join('\n'),
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
        <p style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #e11d48; font-weight: 700; margin: 0 0 8px;">JSC Personal Training · Password Reset</p>
        <h2 style="margin: 0 0 12px; font-size: 20px; color: #0f172a;">Reset Your Account Password</h2>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">Hi ${safeName},</p>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
          We received a request to reset your password. Click the button below to enter and confirm your new password.
        </p>
        <p style="margin: 24px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #e11d48; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 22px; border-radius: 8px;">
            Reset My Password
          </a>
        </p>
        <div style="margin: 20px 0; padding: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; text-align: center;">
          <p style="margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; font-weight: 700;">Or Enter This 6-Digit Reset Code In The App</p>
          <p style="margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 28px; font-weight: 800; letter-spacing: 0.24em; color: #0f172a;">${safeCode}</p>
        </div>
        <p style="font-size: 12px; line-height: 1.5; color: #64748b;">
          This link and code expire in 30 minutes and can only be used once. If you did not request a password reset, you can safely ignore this email.
        </p>
      </div>
    `,
  };
}

function getCoreEnvPassword(email: string): string {
  const core = CORE_ACCOUNTS.find((c) => c.email === email.toLowerCase());
  if (!core) return '';
  return getEnvSecretByKeys(core.envPasswordKeys);
}

function getCoreEnvPasswordHash(email: string): string {
  const core = CORE_ACCOUNTS.find((c) => c.email === email.toLowerCase());
  if (!core) return '';
  const candidate = getEnvSecretByKeys(core.envHashKeys);
  return candidate.startsWith('scrypt$') ? candidate : '';
}

export function getCoreAuthSecretsStatus(): {
  adminTrainerConfigured: boolean;
  developerAdminConfigured: boolean;
  paidMemberConfigured: boolean;
  sessionSecretConfigured: boolean;
  emailRelayConfigured: boolean;
} {
  const store = loadAuthStore();
  const hasConfiguredCredential = (email: string): boolean => {
    if (getCoreEnvPassword(email) || getCoreEnvPasswordHash(email)) {
      return true;
    }
    const acct = store.accounts.find((a) => a.email.toLowerCase() === email.toLowerCase());
    return Boolean(acct?.passwordHash);
  };

  return {
    adminTrainerConfigured: hasConfiguredCredential(ADMIN_EMAIL),
    developerAdminConfigured: hasConfiguredCredential(DEVELOPER_ADMIN_EMAIL),
    paidMemberConfigured: hasConfiguredCredential(PAID_MEMBER_EMAIL),
    sessionSecretConfigured: Boolean(getEnvSecretByKeys(['AUTH_SESSION_SECRET'])),
    emailRelayConfigured: isEnvEmailConfigured(),
  };
}

export function registerAuthRoutes(app: Express): void {

  // Email & Password Login ONLY (no usernames)
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email)) {
      res.status(400).json({
        error: 'Please enter a valid email address. Usernames are not supported.',
      });
      return;
    }
    if (!password || password.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({ error: 'Please enter your email address and password.' });
      return;
    }

    const store = loadAuthStore();
    const acct = store.accounts.find((a) => a.email.toLowerCase() === email);
    if (!acct) {
      res.status(401).json({
        error: 'Incorrect email address or password. Please check your credentials or use Forgot My Password.',
      });
      return;
    }
    if (!acct.emailVerified) {
      res.status(403).json({
        error: 'Your email address has not been verified yet. Please complete registration using the link in your verification email.',
      });
      return;
    }

    // Configured process.env initial passcode or scrypt hash overrides any claimed fallback hash; otherwise verify stored scrypt hash
    const envInitialPassword = getCoreEnvPassword(email);
    const envInitialPasswordHash = getCoreEnvPasswordHash(email);
    const valid = envInitialPassword
      ? timingSafeCompareStrings(password, envInitialPassword)
      : envInitialPasswordHash
        ? verifyPasswordScrypt(password, envInitialPasswordHash)
        : acct.passwordHash
          ? verifyPasswordScrypt(password, acct.passwordHash)
          : false;

    if (!valid) {
      if (
        !envInitialPassword &&
        !envInitialPasswordHash &&
        !acct.passwordHash &&
        CORE_ACCOUNTS.some((c) => c.email === email)
      ) {
        res.status(401).json({
          errorCode: 'CORE_PASSWORD_SETUP_REQUIRED',
          canClaimInitialPassword: true,
          error:
            'No password is configured for this account on the live server yet. Activate an initial password below, or add ADMIN_TRAINER_PASSWORD / DEVELOPER_ADMIN_PASSWORD / PAID_MEMBER_PASSWORD in your hosting Environment Variables.',
        });
        return;
      }
      res.status(401).json({
        error: 'Incorrect email address or password. Please check your credentials or use Forgot My Password.',
      });
      return;
    }

    const resolvedTier = resolveTierForEmail(acct.email, acct.accessTier);
    const now = Date.now();
    if (
      acct.emailVerified &&
      resolvedTier === 'free' &&
      typeof acct.freeTrialGrantedAt !== 'number'
    ) {
      acct.freeTrialGrantedAt = now;
      acct.freeTrialExpiresAt = now + STANDARD_SIGNUP_FREE_TRIAL_MS;
      acct.updatedAt = now;
      saveAuthStore(store);
    }
    const userPayload = {
      uid: acct.uid,
      email: acct.email,
      displayName: acct.displayName,
      emailVerified: true,
      accessTier: resolvedTier,
      ...(typeof acct.freeTrialGrantedAt === 'number'
        ? { freeTrialGrantedAt: acct.freeTrialGrantedAt }
        : {}),
      ...(typeof acct.freeTrialExpiresAt === 'number'
        ? { freeTrialExpiresAt: acct.freeTrialExpiresAt }
        : {}),
    };
    const token = signSessionToken(userPayload);
    setSessionCookie(req, res, token);
    res.status(200).json({
      token,
      user: userPayload,
    });
  });

  // One-time initial password activation ONLY when a core account has neither an env password nor a stored hash yet
  app.post('/api/auth/claim-core-password', (req: Request, res: Response) => {
    if (!isValidSameOriginMutation(req)) {
      res.status(403).json({ error: 'Cross-origin password activation requests are not permitted.' });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const coreAccount = CORE_ACCOUNTS.find((c) => c.email === email);
    if (!coreAccount) {
      res.status(403).json({
        error: 'Initial password activation is reserved for unconfigured core accounts. New clients should use Register.',
      });
      return;
    }

    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({
        error: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters long.`,
      });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({
        error: 'Passwords do not match. Please enter your initial password twice accurately.',
      });
      return;
    }

    const store = loadAuthStore();
    const acct = store.accounts.find((a) => a.email.toLowerCase() === email);
    if (!acct) {
      res.status(404).json({ error: 'Account record could not be found.' });
      return;
    }

    const envConfigured = Boolean(getCoreEnvPassword(email) || getCoreEnvPasswordHash(email));
    if (envConfigured || acct.passwordHash) {
      res.status(409).json({
        error: 'This account already has a password configured. Please sign in or use Forgot My Password.',
      });
      return;
    }

    acct.passwordHash = hashPasswordScrypt(password);
    acct.emailVerified = true;
    acct.updatedAt = Date.now();
    saveAuthStore(store);

    const resolvedTier = resolveTierForEmail(acct.email, acct.accessTier);
    const userPayload = {
      uid: acct.uid,
      email: acct.email,
      displayName: acct.displayName,
      emailVerified: true,
      accessTier: resolvedTier,
    };
    const token = signSessionToken(userPayload);
    setSessionCookie(req, res, token);
    res.status(200).json({
      ok: true,
      token,
      user: userPayload,
      message: `Initial password activated for ${acct.email}. You are now signed in!`,
    });
  });

  // Step 1 of Registration: Validate email & send system verification email (user sets password AFTER verifying email)
  app.post('/api/auth/register-request', async (req: Request, res: Response) => {
    const email = normalizeEmail(req.body?.email);
    const fullName =
      typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 80) : '';
    const acceptedTerms = req.body?.acceptedTerms === true;

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!fullName) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!acceptedTerms) {
      res.status(400).json({
        error: 'Please accept the Terms & Conditions, Data Protection Policy, and Cookies Policy to register.',
      });
      return;
    }

    const store = loadAuthStore();
    const existing = store.accounts.find((a) => a.email.toLowerCase() === email);
    if (existing && existing.emailVerified && existing.passwordHash) {
      res.status(409).json({
        error: 'An account with this email address already exists. Please sign in or use Forgot My Password.',
      });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    const verificationCode = generateSixDigitCode();
    const codeHash = hashVerificationCode(email, verificationCode);
    const now = Date.now();

    // Invalidate any older pending registration tokens for this email
    store.pendingTokens = store.pendingTokens.filter(
      (t) => !(t.purpose === 'registration' && t.email.toLowerCase() === email)
    );
    store.pendingTokens.push({
      tokenHash,
      codeHash,
      codeAttempts: 0,
      purpose: 'registration',
      email,
      displayName: fullName,
      expiresAt: now + TOKEN_TTL_MS,
      used: false,
      createdAt: now,
    });
    saveAuthStore(store);

    const baseUrl = resolveAppBaseUrl(req);
    const completionUrl = `${baseUrl}/?authAction=complete-registration&token=${encodeURIComponent(rawToken)}`;
    const emailContent = buildRegistrationSystemEmail({
      displayName: fullName,
      completionUrl,
      verificationCode,
    });

    const delivery = await sendSystemEmail({
      to: email,
      ...emailContent,
    });

    if (delivery.delivered && delivery.provider === 'smtp') {
      void appendSentCopyToSitegroundImap({
        to: email,
        subject: emailContent.subject,
        text: emailContent.text,
        html: emailContent.html,
      });
    }

    res.status(200).json({
      ok: true,
      email,
      displayName: fullName,
      deliveredViaServer: delivery.delivered,
      provider: delivery.provider,
      senderEmail: delivery.senderEmail || getActiveSystemSenderEmail(),
      deliveryError: delivery.delivered ? undefined : delivery.error,
    });
  });

  // Verify a 6-digit email verification code (Registration or Password Reset) and issue a single-use completion token
  app.post('/api/auth/verify-code', (req: Request, res: Response) => {
    const email = normalizeEmail(req.body?.email);
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.replace(/\s+/g, '').trim() : '';
    const purpose =
      req.body?.purpose === 'password_reset' ? 'password_reset' : 'registration';

    if (!isValidEmail(email)) {
      res.status(400).json({ valid: false, error: 'Please enter a valid email address.' });
      return;
    }
    if (!/^\d{6}$/.test(rawCode)) {
      res.status(400).json({
        valid: false,
        error: 'Please enter the 6-digit verification code from your email.',
      });
      return;
    }

    const store = loadAuthStore();
    const record = store.pendingTokens.find(
      (t) =>
        t.purpose === purpose &&
        t.email.toLowerCase() === email &&
        !t.used &&
        t.expiresAt > Date.now() &&
        Boolean(t.codeHash)
    );

    if (!record || !record.codeHash) {
      res.status(400).json({
        valid: false,
        error: 'No active verification code was found for this email, or it has expired. Please request a new email.',
      });
      return;
    }

    const attempts = record.codeAttempts || 0;
    if (attempts >= 5) {
      record.used = true;
      saveAuthStore(store);
      res.status(429).json({
        valid: false,
        error: 'Too many incorrect code attempts. Please request a fresh verification email.',
      });
      return;
    }

    const candidateHash = hashVerificationCode(email, rawCode);
    if (!timingSafeCompareStrings(record.codeHash, candidateHash)) {
      record.codeAttempts = attempts + 1;
      if (record.codeAttempts >= 5) {
        record.used = true;
      }
      saveAuthStore(store);
      res.status(400).json({
        valid: false,
        error: 'Incorrect verification code. Please check the 6-digit code in your email and try again.',
      });
      return;
    }

    // Exchange verified 6-digit code for a single-use completion token so the user can enter their password twice
    const completionToken = crypto.randomBytes(32).toString('hex');
    record.tokenHash = sha256Hex(completionToken);
    record.codeHash = undefined;
    record.codeAttempts = 0;
    saveAuthStore(store);

    res.status(200).json({
      valid: true,
      token: completionToken,
      email: record.email,
      displayName: record.displayName || record.email.split('@')[0],
      purpose: record.purpose,
      autoApproved7DayAccess: record.purpose === 'registration',
    });
  });

  // Verify a registration or password-reset token before rendering the set-password form
  app.get('/api/auth/verify-token', (req: Request, res: Response) => {
    const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const purpose =
      req.query.purpose === 'password_reset' ? 'password_reset' : 'registration';

    if (!rawToken || rawToken.length < 32 || rawToken.length > 256) {
      res.status(400).json({ valid: false, error: 'Invalid or expired verification link.' });
      return;
    }

    const tokenHash = sha256Hex(rawToken);
    const store = loadAuthStore();
    const record = store.pendingTokens.find(
      (t) => t.tokenHash === tokenHash && t.purpose === purpose && !t.used && t.expiresAt > Date.now()
    );

    if (!record) {
      res.status(400).json({
        valid: false,
        error: 'This link is invalid or has expired. Please request a new email.',
      });
      return;
    }

    res.status(200).json({
      valid: true,
      email: record.email,
      displayName: record.displayName || record.email.split('@')[0],
      purpose: record.purpose,
      autoApproved7DayAccess: record.purpose === 'registration',
    });
  });

  // Step 2 of Registration: Verify email token + set user's chosen password (entered twice)
  app.post('/api/auth/register-complete', async (req: Request, res: Response) => {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!rawToken || rawToken.length < 32) {
      res.status(400).json({ error: 'Invalid or missing registration verification link.' });
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({
        error: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
      });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({
        error: 'Passwords do not match. Please enter your desired password twice accurately.',
      });
      return;
    }

    const tokenHash = sha256Hex(rawToken);
    const store = loadAuthStore();
    const tokenIdx = store.pendingTokens.findIndex(
      (t) =>
        t.tokenHash === tokenHash &&
        t.purpose === 'registration' &&
        !t.used &&
        t.expiresAt > Date.now()
    );

    if (tokenIdx === -1) {
      res.status(400).json({
        error: 'This registration link is invalid or has expired. Please request a new verification email.',
      });
      return;
    }

    const tokenRecord = store.pendingTokens[tokenIdx];
    tokenRecord.used = true;

    const email = tokenRecord.email.toLowerCase();
    const displayName = tokenRecord.displayName || email.split('@')[0];
    const now = Date.now();
    const passwordHash = hashPasswordScrypt(password);

    let account = store.accounts.find((a) => a.email.toLowerCase() === email);
    const resolvedTier = resolveTierForEmail(email, account?.accessTier || 'free');
    const shouldGrantStandardTrial =
      resolvedTier === 'free' &&
      (!account || typeof account.freeTrialGrantedAt !== 'number');
    const trialGrantedAt = shouldGrantStandardTrial
      ? now
      : account?.freeTrialGrantedAt;
    const trialExpiresAt = shouldGrantStandardTrial
      ? now + STANDARD_SIGNUP_FREE_TRIAL_MS
      : account?.freeTrialExpiresAt;

    if (account) {
      account.displayName = displayName;
      account.passwordHash = passwordHash;
      account.emailVerified = true;
      account.accessTier = resolvedTier;
      if (typeof trialGrantedAt === 'number') {
        account.freeTrialGrantedAt = trialGrantedAt;
      }
      if (typeof trialExpiresAt === 'number') {
        account.freeTrialExpiresAt = trialExpiresAt;
      }
      account.updatedAt = now;
    } else {
      account = {
        uid: `user_${crypto.randomBytes(8).toString('hex')}`,
        email,
        displayName,
        passwordHash,
        emailVerified: true,
        accessTier: resolvedTier,
        ...(typeof trialGrantedAt === 'number' ? { freeTrialGrantedAt: trialGrantedAt } : {}),
        ...(typeof trialExpiresAt === 'number' ? { freeTrialExpiresAt: trialExpiresAt } : {}),
        createdAt: now,
        updatedAt: now,
      };
      store.accounts.push(account);
    }

    // If this email had been deleted previously and is now freshly registering, clear it from deletedEmails
    if (Array.isArray(store.deletedEmails) && store.deletedEmails.includes(email)) {
      store.deletedEmails = store.deletedEmails.filter((e) => e !== email);
    }

    // Prune used token
    store.pendingTokens = store.pendingTokens.filter((t) => !t.used && t.expiresAt > now);
    saveAuthStore(store);

    const userPayload = {
      uid: account.uid,
      email: account.email,
      displayName: account.displayName,
      emailVerified: true,
      accessTier: account.accessTier,
      ...(typeof account.freeTrialGrantedAt === 'number'
        ? { freeTrialGrantedAt: account.freeTrialGrantedAt }
        : {}),
      ...(typeof account.freeTrialExpiresAt === 'number'
        ? { freeTrialExpiresAt: account.freeTrialExpiresAt }
        : {}),
    };
    const sessionToken = signSessionToken(userPayload);
    const hasActive7DayTrial =
      account.accessTier === 'free' &&
      typeof account.freeTrialExpiresAt === 'number' &&
      account.freeTrialExpiresAt > now;

    // Send permanent confirmation / welcome email from admin@jscpersonaltraining.co.uk when registration finishes
    const appUrl = resolveAppBaseUrl(req);
    const welcomeEmail = buildRegistrationCompletedWelcomeEmail({
      displayName: account.displayName,
      email: account.email,
      hasActive7DayTrial,
      appUrl,
    });
    let welcomeEmailSent = false;
    try {
      const welcomeDelivery = await sendSystemEmail({
        to: account.email,
        ...welcomeEmail,
      });
      welcomeEmailSent = welcomeDelivery.delivered;
      if (welcomeDelivery.delivered && welcomeDelivery.provider === 'smtp') {
        void appendSentCopyToSitegroundImap({
          to: account.email,
          subject: welcomeEmail.subject,
          text: welcomeEmail.text,
          html: welcomeEmail.html,
        });
      }
    } catch {
      // Non-fatal: account creation and login still succeed
    }

    setSessionCookie(req, res, sessionToken);
    res.status(200).json({
      ok: true,
      token: sessionToken,
      isNewRegistration: true,
      welcomeEmailSent,
      senderEmail: getActiveSystemSenderEmail(),
      user: userPayload,
      message: hasActive7DayTrial
        ? `Welcome ${account.displayName}! Your password is set and you now have 7 days of free access to the AI Meal Scanner and AI Meal Planner.`
        : `Registration complete for ${account.email}. Your password has been set and you are now logged in.`,
    });
  });

  // Forgot My Password Step 1: Clarify email & send system password reset email (anti-enumeration)
  app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
    const email = normalizeEmail(req.body?.email);
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const store = loadAuthStore();
    const account = store.accounts.find((a) => a.email.toLowerCase() === email);
    const serverEmailConfigured = isServerEmailConfigured();

    if (account) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = sha256Hex(rawToken);
      const verificationCode = generateSixDigitCode();
      const codeHash = hashVerificationCode(email, verificationCode);
      const now = Date.now();

      store.pendingTokens = store.pendingTokens.filter(
        (t) => !(t.purpose === 'password_reset' && t.email.toLowerCase() === email)
      );
      store.pendingTokens.push({
        tokenHash,
        codeHash,
        codeAttempts: 0,
        purpose: 'password_reset',
        email,
        displayName: account.displayName,
        expiresAt: now + TOKEN_TTL_MS,
        used: false,
        createdAt: now,
      });
      saveAuthStore(store);

      const baseUrl = resolveAppBaseUrl(req);
      const resetUrl = `${baseUrl}/?authAction=reset-password&token=${encodeURIComponent(rawToken)}`;
      const emailContent = buildPasswordResetSystemEmail({
        displayName: account.displayName,
        resetUrl,
        verificationCode,
      });

      await sendSystemEmail({
        to: email,
        ...emailContent,
      });
    }

    // Always return a uniform neutral response regardless of whether the email exists to prevent enumeration
    res.status(200).json({
      ok: true,
      deliveredViaServer: serverEmailConfigured,
      serverEmailConfigured,
      senderEmail: getActiveSystemSenderEmail(),
      message: `If an account exists for ${email}, a password reset email has been dispatched from ${getActiveSystemSenderEmail()}. Please check your inbox and spam folder.`,
    });
  });

  // Forgot My Password Step 2: Verify reset token & save new password (entered twice)
  app.post('/api/auth/reset-password', (req: Request, res: Response) => {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!rawToken || rawToken.length < 32) {
      res.status(400).json({ error: 'Invalid or missing password reset link.' });
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({
        error: `New password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
      });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({
        error: 'Passwords do not match. Please enter your new password twice accurately.',
      });
      return;
    }

    const tokenHash = sha256Hex(rawToken);
    const store = loadAuthStore();
    const tokenIdx = store.pendingTokens.findIndex(
      (t) =>
        t.tokenHash === tokenHash &&
        t.purpose === 'password_reset' &&
        !t.used &&
        t.expiresAt > Date.now()
    );

    if (tokenIdx === -1) {
      res.status(400).json({
        error: 'This password reset link is invalid or has expired. Please request a new password reset email.',
      });
      return;
    }

    const tokenRecord = store.pendingTokens[tokenIdx];
    tokenRecord.used = true;

    const email = tokenRecord.email.toLowerCase();
    const account = store.accounts.find((a) => a.email.toLowerCase() === email);
    if (!account) {
      res.status(400).json({ error: 'Account could not be found.' });
      return;
    }

    const now = Date.now();
    account.passwordHash = hashPasswordScrypt(password);
    account.emailVerified = true;
    account.updatedAt = now;

    store.pendingTokens = store.pendingTokens.filter((t) => !t.used && t.expiresAt > now);
    saveAuthStore(store);

    res.status(200).json({
      ok: true,
      email: account.email,
      message: `Password updated for ${account.email}. You can now sign in with your email address and new password.`,
    });
  });

  // Verify Bearer token or HttpOnly session cookie
  app.get('/api/auth/session', (req: Request, res: Response) => {
    const token = extractSessionToken(req);
    const verified = verifySessionToken(token);
    if (!verified) {
      res.status(401).json({ authenticated: false });
      return;
    }
    const store = loadAuthStore();
    const matchedAccount = store.accounts.find(
      (a) => a.email.toLowerCase() === verified.email.toLowerCase()
    );
    if (!matchedAccount) {
      clearSessionCookie(req, res);
      res.status(401).json({ authenticated: false });
      return;
    }
    res.status(200).json({
      authenticated: true,
      token,
      user: {
        ...verified,
        emailVerified: true,
        ...(typeof matchedAccount.freeTrialGrantedAt === 'number'
          ? { freeTrialGrantedAt: matchedAccount.freeTrialGrantedAt }
          : {}),
        ...(typeof matchedAccount.freeTrialExpiresAt === 'number'
          ? { freeTrialExpiresAt: matchedAccount.freeTrialExpiresAt }
          : {}),
      },
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    if (!isValidSameOriginMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const token = extractSessionToken(req);
    if (token) {
      revokedSessionTokens.add(token);
    }
    clearSessionCookie(req, res);
    res.status(200).json({ ok: true });
  });

  // =========================================================================
  // Admin Email Hub (Permanent admin@jscpersonaltraining.co.uk IMAP + SMTP)
  // =========================================================================
  app.get('/api/admin/gmail-sender-bridge/status', async (req: Request, res: Response) => {
    const remainingMinutes = getSyncedBridgeRemainingMinutes();
    if (syncedAdminGmailSender && remainingMinutes <= 0) {
      syncedAdminGmailSender = null;
    }
    const cfg = getSystemSmtpConfig();
    const envConfigured = isEnvEmailConfigured();
    const imapConfigured = Boolean(cfg.imapHost && cfg.user && cfg.pass);
    const forceVerify = String(req.query.verify || '') === '1';

    const [smtpCheck, imapCheck] = await Promise.all([
      envConfigured
        ? verifyPermanentSmtp(forceVerify)
        : Promise.resolve({ smtpVerified: null, smtpVerifiedAtIso: null, smtpError: null }),
      imapConfigured
        ? verifyPermanentImap(forceVerify)
        : Promise.resolve({ imapVerified: null, imapVerifiedAtIso: null, imapError: null }),
    ]);

    const permanentActive =
      envConfigured && smtpCheck.smtpVerified !== false && imapCheck.imapVerified !== false;

    res.status(200).json({
      connected: Boolean(syncedAdminGmailSender?.accessToken) || permanentActive,
      permanentMode: permanentActive,
      emailAddress: envConfigured ? cfg.user : null,
      linkedAtIso: syncedAdminGmailSender
        ? new Date(syncedAdminGmailSender.linkedAtMs).toISOString()
        : imapCheck.imapVerifiedAtIso || smtpCheck.smtpVerifiedAtIso,
      expiresInMinutes: syncedAdminGmailSender ? remainingMinutes : 0,
      envEmailConfigured: envConfigured,
      imapConfigured,
      smtpVerified: smtpCheck.smtpVerified,
      smtpVerifiedAtIso: smtpCheck.smtpVerifiedAtIso,
      smtpError: smtpCheck.smtpError,
      imapVerified: imapCheck.imapVerified,
      imapVerifiedAtIso: imapCheck.imapVerifiedAtIso,
      imapError: imapCheck.imapError,
      smtpHost: cfg.host,
      smtpPort: cfg.port,
      imapHost: cfg.imapHost,
      imapPort: cfg.imapPort,
      serverEmailConfigured: isServerEmailConfigured(),
      activeSenderEmail: getActiveSystemSenderEmail(),
      defaultSenderEmail: DEFAULT_SYSTEM_EMAIL_SENDER,
    });
  });

  app.post('/api/admin/gmail-sender-bridge', async (req: Request, res: Response) => {
    const authHeader = String(req.headers.authorization || '');
    const googleAccessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!googleAccessToken) {
      res.status(401).json({
        ok: false,
        error: 'Missing Google Authorization Bearer token. Please Sign in with Google first.',
      });
      return;
    }

    const verified = await verifyGoogleGmailAccessToken(googleAccessToken);
    if (!verified.valid || !verified.emailAddress) {
      res.status(403).json({
        ok: false,
        error: verified.error || 'Unable to verify authorized Google Calendar account.',
      });
      return;
    }

    syncedAdminGmailSender = {
      accessToken: googleAccessToken,
      emailAddress: verified.emailAddress,
      linkedAtMs: Date.now(),
    };

    const envConfigured = isEnvEmailConfigured();
    res.status(200).json({
      ok: true,
      connected: true,
      permanentMode: envConfigured,
      emailAddress: getActiveSystemSenderEmail(),
      linkedAtIso: new Date(syncedAdminGmailSender.linkedAtMs).toISOString(),
      expiresInMinutes: getSyncedBridgeRemainingMinutes(),
      envEmailConfigured: envConfigured,
      serverEmailConfigured: isServerEmailConfigured(),
      activeSenderEmail: getActiveSystemSenderEmail(),
      defaultSenderEmail: DEFAULT_SYSTEM_EMAIL_SENDER,
      message: `Google Calendar connected (${verified.emailAddress}). Automated and admin email continues permanently via ${getActiveSystemSenderEmail()}.`,
    });
  });

  app.delete('/api/admin/gmail-sender-bridge', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized admins can disconnect the Google session.',
      });
      return;
    }

    syncedAdminGmailSender = null;
    const envConfigured = isEnvEmailConfigured();
    res.status(200).json({
      ok: true,
      connected: envConfigured,
      permanentMode: envConfigured,
      emailAddress: envConfigured ? getActiveSystemSenderEmail() : null,
      expiresInMinutes: 0,
      envEmailConfigured: envConfigured,
      serverEmailConfigured: isServerEmailConfigured(),
      activeSenderEmail: getActiveSystemSenderEmail(),
      defaultSenderEmail: DEFAULT_SYSTEM_EMAIL_SENDER,
    });
  });

  // Permanent Admin Email Inbox/Sent Sync via SiteGround IMAP (admin@jscpersonaltraining.co.uk, port 993)
  app.get('/api/admin/gmail-sender-bridge/messages', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized admins can read mailbox messages.',
      });
      return;
    }

    const cfg = getSystemSmtpConfig();
    if (!cfg.imapHost || !cfg.user || !cfg.pass) {
      res.status(503).json({
        ok: false,
        needsSecretSetup: true,
        emailAddress: cfg.user,
        imapHost: cfg.imapHost,
        imapPort: cfg.imapPort,
        smtpHost: cfg.host,
        smtpPort: cfg.port,
        error: `Add ADMIN_EMAIL_PASSWORD for ${cfg.user} (${cfg.imapHost}:${cfg.imapPort}) in Settings → Secrets or hosting Environment Variables to sync your permanent Inbox & Sent messages.`,
      });
      return;
    }

    const rawFolder = String(req.query.folder || 'INBOX').toUpperCase();
    const folder = rawFolder === 'SENT' || rawFolder === 'ALL' ? rawFolder : 'INBOX';
    const q = String(req.query.q || '')
      .replace(/[\r\n]+/g, ' ')
      .trim()
      .slice(0, 120);

    const client = createSitegroundImapClient(cfg);
    try {
      await client.connect();
      const { inboxPath, sentPath } = await resolveSitegroundImapFolders(client);

      let messagesTotal = 0;
      let resolvedMessages: ServerMailboxMessageSummary[] = [];

      if (folder === 'INBOX') {
        const inboxRes = await fetchImapMessagesFromFolder(
          client,
          cfg,
          inboxPath,
          'INBOX',
          q,
          15
        );
        messagesTotal = inboxRes.total;
        resolvedMessages = inboxRes.items;
      } else if (folder === 'SENT') {
        if (sentPath) {
          const sentRes = await fetchImapMessagesFromFolder(
            client,
            cfg,
            sentPath,
            'SENT',
            q,
            15
          );
          messagesTotal = sentRes.total;
          resolvedMessages = sentRes.items;
        }
      } else {
        const inboxRes = await fetchImapMessagesFromFolder(
          client,
          cfg,
          inboxPath,
          'INBOX',
          q,
          10
        );
        const sentRes =
          sentPath && sentPath !== inboxPath
            ? await fetchImapMessagesFromFolder(client, cfg, sentPath, 'SENT', q, 10)
            : { total: 0, items: [] as ServerMailboxMessageSummary[] };
        messagesTotal = inboxRes.total + sentRes.total;
        resolvedMessages = [...inboxRes.items, ...sentRes.items]
          .sort((a, b) => Date.parse(b.rawDateIso) - Date.parse(a.rawDateIso))
          .slice(0, 15);
      }

      cachedImapVerification = {
        verified: true,
        checkedAtMs: Date.now(),
        user: cfg.user,
        host: cfg.imapHost,
        port: cfg.imapPort,
        error: null,
      };

      res.status(200).json({
        ok: true,
        permanentMode: true,
        provider: 'imap',
        emailAddress: cfg.user,
        imapHost: cfg.imapHost,
        imapPort: cfg.imapPort,
        messagesTotal,
        messages: resolvedMessages,
      });
    } catch (err) {
      const formatted = formatImapErrorMessage(err, cfg);
      if (formatted.authFailed) {
        cachedImapVerification = {
          verified: false,
          checkedAtMs: Date.now(),
          user: cfg.user,
          host: cfg.imapHost,
          port: cfg.imapPort,
          error: formatted.message,
        };
      }
      res.status(formatted.status).json({
        ok: false,
        imapError: formatted.message,
        error: formatted.message,
      });
    } finally {
      await client.logout().catch(() => {
        client.close();
      });
    }
  });

  // Authenticated Admin Compose & Send Email strictly via SiteGround SMTP (admin@jscpersonaltraining.co.uk)
  app.post('/api/admin/gmail-sender-bridge/send-email', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized admins can send emails.',
      });
      return;
    }

    const to = normalizeEmail(req.body?.to);
    const subject = sanitizeHeaderValue(String(req.body?.subject || '')).slice(0, 200);
    const bodyText = String(req.body?.body || '').trim().slice(0, 20000);

    if (!isValidEmail(to)) {
      res.status(400).json({ ok: false, error: 'Please enter a valid recipient email address.' });
      return;
    }
    if (!subject) {
      res.status(400).json({ ok: false, error: 'Please enter an email subject line.' });
      return;
    }
    if (!bodyText) {
      res.status(400).json({ ok: false, error: 'Please enter an email message body.' });
      return;
    }

    const htmlBody = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;line-height:1.6;color:#0f172a;white-space:pre-wrap;">${escapeHtml(bodyText)}</div>`;
    const delivery = await sendSystemEmail({
      to,
      subject,
      text: bodyText,
      html: htmlBody,
    });

    if (!delivery.delivered) {
      res.status(502).json({
        ok: false,
        delivered: false,
        error:
          delivery.error ||
          `Email delivery is not configured yet. Add ADMIN_EMAIL_PASSWORD for ${getActiveSystemSenderEmail()} (${DEFAULT_SMTP_HOST}:${DEFAULT_SMTP_PORT}) in Settings → Secrets or your hosting Environment Variables.`,
      });
      return;
    }

    // Best-effort copy into IMAP Sent folder so outbound emails appear under Sent immediately
    if (delivery.provider === 'smtp') {
      await appendSentCopyToSitegroundImap({
        to,
        subject,
        text: bodyText,
        html: htmlBody,
      });
    }

    const senderUsed = delivery.senderEmail || getActiveSystemSenderEmail();
    res.status(200).json({
      ok: true,
      delivered: true,
      provider: delivery.provider,
      senderEmail: senderUsed,
      message: `Email "${subject}" sent to ${to} from ${senderUsed}!`,
    });
  });

  // Authenticated Admin IMAP Move-to-Trash for admin@jscpersonaltraining.co.uk
  app.post('/api/admin/gmail-sender-bridge/trash', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized admins can move emails to Trash.',
      });
      return;
    }

    const cfg = getSystemSmtpConfig();
    if (!cfg.imapHost || !cfg.user || !cfg.pass) {
      res.status(503).json({
        ok: false,
        needsSecretSetup: true,
        error: `Add ADMIN_EMAIL_PASSWORD for ${cfg.user} (${cfg.imapHost}:${cfg.imapPort}) in Settings → Secrets to manage Inbox items.`,
      });
      return;
    }

    const rawMessageId = String(req.body?.messageId || '').trim();
    const sepIdx = rawMessageId.lastIndexOf('::');
    const requestedFolder = sepIdx > 0 ? rawMessageId.slice(0, sepIdx) : '';
    const uidStr = sepIdx > 0 ? rawMessageId.slice(sepIdx + 2) : '';
    const parsedUid = /^\d{1,12}$/.test(uidStr) ? Number(uidStr) : 0;

    if (!requestedFolder || !Number.isInteger(parsedUid) || parsedUid <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid mailbox message ID.' });
      return;
    }

    const client = createSitegroundImapClient(cfg);
    try {
      await client.connect();
      const { inboxPath, sentPath, trashPath } = await resolveSitegroundImapFolders(client);
      const allowedFolders = new Set(
        [inboxPath, sentPath, trashPath].filter((f): f is string => Boolean(f))
      );
      if (!allowedFolders.has(requestedFolder)) {
        res.status(400).json({ ok: false, error: 'Invalid or unsupported mailbox folder.' });
        return;
      }

      const lock = await client.getMailboxLock(requestedFolder);
      try {
        if (trashPath && requestedFolder !== trashPath) {
          await client.messageMove(String(parsedUid), trashPath, { uid: true });
        } else {
          await client.messageDelete(String(parsedUid), { uid: true });
        }
      } finally {
        lock.release();
      }

      res.status(200).json({ ok: true });
    } catch (err) {
      const formatted = formatImapErrorMessage(err, cfg);
      res.status(formatted.status).json({
        ok: false,
        error: formatted.message,
      });
    } finally {
      await client.logout().catch(() => {
        client.close();
      });
    }
  });

  app.post('/api/admin/gmail-sender-bridge/test-email', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized admins can trigger a test registration email.',
      });
      return;
    }

    // If the admin passed a valid fresh Google Gmail token, keep the bridge refreshed automatically
    if (authCheck.googleAccessToken && authCheck.emailAddress) {
      syncedAdminGmailSender = {
        accessToken: authCheck.googleAccessToken,
        emailAddress: authCheck.emailAddress,
        linkedAtMs: Date.now(),
      };
    }

    const recipientEmail = normalizeEmail(req.body?.to || getActiveSystemSenderEmail());
    if (!isValidEmail(recipientEmail)) {
      res.status(400).json({ ok: false, error: 'Please provide a valid recipient email address.' });
      return;
    }

    const recipientName =
      typeof req.body?.fullName === 'string' && req.body.fullName.trim()
        ? req.body.fullName.trim().slice(0, 80)
        : 'New Member Test';

    // Generate a real single-use registration verification token & 6-digit code so the admin can test the full link click or code entry -> password setup flow
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    const verificationCode = generateSixDigitCode();
    const codeHash = hashVerificationCode(recipientEmail, verificationCode);
    const now = Date.now();
    const store = loadAuthStore();
    store.pendingTokens = store.pendingTokens.filter(
      (t) => !(t.purpose === 'registration' && t.email.toLowerCase() === recipientEmail)
    );
    store.pendingTokens.push({
      tokenHash,
      codeHash,
      codeAttempts: 0,
      purpose: 'registration',
      email: recipientEmail,
      displayName: recipientName,
      expiresAt: now + TOKEN_TTL_MS,
      used: false,
      createdAt: now,
    });
    saveAuthStore(store);

    const baseUrl = resolveAppBaseUrl(req);
    const completionUrl = `${baseUrl}/?authAction=complete-registration&token=${encodeURIComponent(rawToken)}`;
    const emailContent = buildRegistrationSystemEmail({
      displayName: recipientName,
      completionUrl,
      verificationCode,
    });

    const delivery = await sendSystemEmail({
      to: recipientEmail,
      ...emailContent,
    });

    if (!delivery.delivered) {
      res.status(502).json({
        ok: false,
        delivered: false,
        provider: delivery.provider,
        senderEmail: delivery.senderEmail || getActiveSystemSenderEmail(),
        error:
          delivery.error ||
          `Email relay is not active yet. Add ADMIN_EMAIL_PASSWORD for ${getActiveSystemSenderEmail()} (${DEFAULT_SMTP_HOST}:${DEFAULT_SMTP_PORT}) in Settings → Secrets or your hosting Environment Variables.`,
      });
      return;
    }

    if (delivery.provider === 'smtp') {
      await appendSentCopyToSitegroundImap({
        to: recipientEmail,
        subject: emailContent.subject,
        text: emailContent.text,
        html: emailContent.html,
      });
    }

    res.status(200).json({
      ok: true,
      delivered: true,
      provider: delivery.provider,
      senderEmail: delivery.senderEmail || getActiveSystemSenderEmail(),
      recipientEmail,
      message: `Test registration & password-setup email sent from ${delivery.senderEmail || getActiveSystemSenderEmail()} to ${recipientEmail}!`,
    });
  });

  // =========================================================================
  // Admin User Management: List & Permanently Delete Users (Admin Only)
  // =========================================================================
  app.get('/api/admin/users', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized Admin users can view server user accounts.',
      });
      return;
    }

    const store = loadAuthStore();
    const users = store.accounts.map((a) => ({
      uid: a.uid,
      email: a.email,
      displayName: a.displayName,
      emailVerified: a.emailVerified,
      accessTier: a.accessTier,
      ...(typeof a.freeTrialGrantedAt === 'number'
        ? { freeTrialGrantedAt: a.freeTrialGrantedAt }
        : {}),
      ...(typeof a.freeTrialExpiresAt === 'number'
        ? { freeTrialExpiresAt: a.freeTrialExpiresAt }
        : {}),
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    }));
    res.status(200).json({ ok: true, users });
  });

  app.delete('/api/admin/users', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized Admin users can delete user accounts.',
      });
      return;
    }

    const rawUid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
    const rawEmail = normalizeEmail(req.body?.email);
    const validUid = /^[a-zA-Z0-9_-]{1,128}$/.test(rawUid) ? rawUid : '';
    const validEmail = isValidEmail(rawEmail) ? rawEmail : '';

    if (!validUid && !validEmail) {
      res.status(400).json({
        ok: false,
        error: 'A valid user ID or email address is required to delete a user.',
      });
      return;
    }

    const protectedEmails = new Set<string>([
      ADMIN_EMAIL.toLowerCase(),
      DEVELOPER_ADMIN_EMAIL.toLowerCase(),
    ]);
    const protectedUids = new Set<string>([
      'collett_trainer_admin_uid',
      'collett_developer_admin_uid',
    ]);

    if (
      (validEmail && protectedEmails.has(validEmail)) ||
      (validUid && protectedUids.has(validUid)) ||
      (validEmail && authCheck.emailAddress && validEmail === authCheck.emailAddress.toLowerCase())
    ) {
      res.status(403).json({
        ok: false,
        error: 'Protected Admin accounts cannot be deleted.',
      });
      return;
    }

    const store = loadAuthStore();
    const matchedAccounts = store.accounts.filter(
      (a) =>
        (validUid && a.uid === validUid) ||
        (validEmail && a.email.toLowerCase() === validEmail)
    );

    if (
      matchedAccounts.some(
        (a) =>
          a.accessTier === 'admin' ||
          a.accessTier === 'developer' ||
          protectedEmails.has(a.email.toLowerCase()) ||
          protectedUids.has(a.uid)
      )
    ) {
      res.status(403).json({
        ok: false,
        error: 'Protected Admin accounts cannot be deleted.',
      });
      return;
    }

    const emailsToRemove = new Set<string>();
    if (validEmail) emailsToRemove.add(validEmail);
    matchedAccounts.forEach((a) => emailsToRemove.add(a.email.toLowerCase()));

    const beforeAccounts = store.accounts.length;
    store.accounts = store.accounts.filter(
      (a) =>
        !(
          (validUid && a.uid === validUid) ||
          emailsToRemove.has(a.email.toLowerCase())
        )
    );
    store.pendingTokens = store.pendingTokens.filter(
      (t) => !emailsToRemove.has(t.email.toLowerCase())
    );

    const nextDeletedEmails = new Set(store.deletedEmails || []);
    emailsToRemove.forEach((em) => nextDeletedEmails.add(em));
    store.deletedEmails = Array.from(nextDeletedEmails);

    saveAuthStore(store);

    res.status(200).json({
      ok: true,
      deleted: true,
      deletedCount: beforeAccounts - store.accounts.length,
      uid: validUid || matchedAccounts[0]?.uid || null,
      email: validEmail || matchedAccounts[0]?.email || null,
    });
  });

  // =========================================================================
  // Free 30 Minute Consultation Calendar Confirmation Tracking
  // =========================================================================
  app.get('/api/consultations/calendar-status', (req: Request, res: Response) => {
    const rawUid = typeof req.query.uid === 'string' ? req.query.uid.trim() : '';
    const rawEmail = normalizeEmail(req.query.email);
    const rawName = typeof req.query.name === 'string' ? req.query.name.trim().toLowerCase() : '';

    const validUid = /^[a-zA-Z0-9_-]{1,128}$/.test(rawUid) ? rawUid : '';
    const validEmail = isValidEmail(rawEmail) ? rawEmail : '';
    const validName = rawName.length >= 2 && rawName.length <= 120 ? rawName : '';

    if (!validUid && !validEmail && !validName) {
      res.status(200).json({ ok: true, bookedInCalendar: false, booking: null });
      return;
    }

    const store = loadAuthStore();
    const list = store.adminBookedConsultations || [];
    const matched = list.find((item) => {
      if (validUid && item.clientUid && item.clientUid === validUid) return true;
      if (validEmail && item.clientEmail && item.clientEmail.toLowerCase() === validEmail) {
        return true;
      }
      if (
        !validUid &&
        !validEmail &&
        validName &&
        item.clientName &&
        item.clientName.trim().toLowerCase() === validName
      ) {
        return true;
      }
      return false;
    });

    if (!matched) {
      res.status(200).json({ ok: true, bookedInCalendar: false, booking: null });
      return;
    }

    res.status(200).json({
      ok: true,
      bookedInCalendar: true,
      booking: {
        id: matched.id,
        dateIso: matched.dateIso,
        startTime: matched.startTime,
        location: matched.location,
        bookedAtIso: matched.bookedAtIso,
        clientName: matched.clientName,
        ...(matched.clientUid ? { clientUid: matched.clientUid } : {}),
        ...(matched.clientEmail ? { clientEmail: matched.clientEmail } : {}),
      },
    });
  });

  app.get('/api/admin/consultations/calendar-bookings', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized Admin users can view booked consultations.',
      });
      return;
    }
    const store = loadAuthStore();
    res.status(200).json({
      ok: true,
      bookings: store.adminBookedConsultations || [],
    });
  });

  app.post('/api/admin/consultations/calendar-bookings', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized Admin users can book consultations in the calendar.',
      });
      return;
    }

    const rawName = typeof req.body?.clientName === 'string' ? req.body.clientName.trim().slice(0, 120) : '';
    const rawUid = typeof req.body?.clientUid === 'string' ? req.body.clientUid.trim() : '';
    const rawEmail = normalizeEmail(req.body?.clientEmail);
    const rawDateIso = typeof req.body?.dateIso === 'string' ? req.body.dateIso.trim() : '';
    const rawStartTime = typeof req.body?.startTime === 'string' ? req.body.startTime.trim() : '';
    const rawLocation =
      typeof req.body?.location === 'string' && req.body.location.trim()
        ? req.body.location.trim().slice(0, 160)
        : '10 Park Road, Raunds, Wellingborough NN9 6JL';
    const rawNotes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : '';
    const rawAlertId = typeof req.body?.alertId === 'string' ? req.body.alertId.trim().slice(0, 128) : '';
    const rawId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(req.body.id.trim())
        ? req.body.id.trim()
        : `admin_consult_cal_${Date.now()}`;

    if (!rawName) {
      res.status(400).json({ ok: false, error: 'Client name is required.' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDateIso)) {
      res.status(400).json({ ok: false, error: 'Valid dateIso (YYYY-MM-DD) is required.' });
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(rawStartTime)) {
      res.status(400).json({ ok: false, error: 'Valid startTime (HH:MM) is required.' });
      return;
    }

    const validUid = /^[a-zA-Z0-9_-]{1,128}$/.test(rawUid) ? rawUid : undefined;
    const validEmail = isValidEmail(rawEmail) ? rawEmail : undefined;

    const store = loadAuthStore();
    const record: AdminBookedConsultationRecord = {
      id: rawId,
      ...(validUid ? { clientUid: validUid } : {}),
      ...(validEmail ? { clientEmail: validEmail } : {}),
      clientName: rawName,
      dateIso: rawDateIso,
      startTime: rawStartTime,
      location: rawLocation,
      ...(rawNotes ? { notes: rawNotes } : {}),
      bookedByAdminEmail: authCheck.emailAddress || ADMIN_EMAIL,
      bookedAtIso: new Date().toISOString(),
      ...(rawAlertId ? { alertId: rawAlertId } : {}),
    };

    const existingList = store.adminBookedConsultations || [];
    store.adminBookedConsultations = [
      record,
      ...existingList.filter((item) => item.id !== record.id),
    ].slice(0, 300);
    saveAuthStore(store);

    res.status(200).json({ ok: true, booking: record });
  });

  // =========================================================================
  // £100 Introductory Offer (Free 30 Min Consultation + 4 Hours 1-1 PT) Redemption Tracking
  // =========================================================================
  app.get('/api/intro-offer/status', (req: Request, res: Response) => {
    const rawUid = typeof req.query.uid === 'string' ? req.query.uid.trim() : '';
    const rawEmail = normalizeEmail(req.query.email);
    const validUid = /^[a-zA-Z0-9_-]{1,128}$/.test(rawUid) ? rawUid : '';
    const validEmail = isValidEmail(rawEmail) ? rawEmail : '';

    if (!validUid && !validEmail) {
      res.status(200).json({ ok: true, redeemed: false, redemption: null });
      return;
    }

    const store = loadAuthStore();
    const list = store.introOfferRedemptions || [];
    const matched = list.find((item) => {
      if (validUid && item.clientUid && item.clientUid === validUid) return true;
      if (validEmail && item.clientEmail && item.clientEmail.toLowerCase() === validEmail) {
        return true;
      }
      return false;
    });

    res.status(200).json({
      ok: true,
      redeemed: Boolean(matched),
      redemption: matched || null,
    });
  });

  app.post('/api/intro-offer/redeemed', (req: Request, res: Response) => {
    const rawUid = typeof req.body?.clientUid === 'string' ? req.body.clientUid.trim() : '';
    const rawEmail = normalizeEmail(req.body?.clientEmail);
    const rawName =
      typeof req.body?.clientName === 'string' ? req.body.clientName.trim().slice(0, 120) : '';
    const rawPaymentChoice = req.body?.paymentChoice === 'deposit' ? 'deposit' : 'full';

    const validUid =
      /^[a-zA-Z0-9_-]{1,128}$/.test(rawUid) && rawUid !== 'guest_intro_package_client'
        ? rawUid
        : undefined;
    const validEmail =
      isValidEmail(rawEmail) && rawEmail !== 'client@jscptperformance.co.uk'
        ? rawEmail
        : undefined;

    if (!validUid && !validEmail) {
      res.status(200).json({ ok: true, saved: false });
      return;
    }

    const store = loadAuthStore();
    const existingList = store.introOfferRedemptions || [];
    const alreadyExists = existingList.find((item) => {
      if (validUid && item.clientUid && item.clientUid === validUid) return true;
      if (validEmail && item.clientEmail && item.clientEmail.toLowerCase() === validEmail) {
        return true;
      }
      return false;
    });

    if (alreadyExists) {
      let updated = false;
      if (validUid && !alreadyExists.clientUid) {
        alreadyExists.clientUid = validUid;
        updated = true;
      }
      if (validEmail && !alreadyExists.clientEmail) {
        alreadyExists.clientEmail = validEmail;
        updated = true;
      }
      if (updated) {
        saveAuthStore(store);
      }
      res.status(200).json({ ok: true, saved: true, redemption: alreadyExists });
      return;
    }

    const record: IntroOfferRedemptionRecord = {
      id: `intro_offer_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      ...(validUid ? { clientUid: validUid } : {}),
      ...(validEmail ? { clientEmail: validEmail } : {}),
      ...(rawName ? { clientName: rawName } : {}),
      paymentChoice: rawPaymentChoice,
      bookedAtIso: new Date().toISOString(),
    };

    store.introOfferRedemptions = [record, ...existingList].slice(0, 1000);
    saveAuthStore(store);
    res.status(200).json({ ok: true, saved: true, redemption: record });
  });

  // Maintain permanent 24/7 authentication with admin@jscpersonaltraining.co.uk (gukm1092.siteground.biz)
  startPermanentMailboxKeepalive();
}
