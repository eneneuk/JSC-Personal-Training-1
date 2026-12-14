import { initializeApp } from 'firebase/app';
import {
  confirmPasswordReset,
  getAuth,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  onAuthStateChanged,
  reload,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User,
  verifyPasswordResetCode,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  setLogLevel,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { setRegisteredUserCookie } from './utils/registeredUserCookie';

const app = initializeApp(firebaseConfig);

// Suppress internal @firebase/firestore WebChannel 10s offline-mode console.error noise
// while preserving application-level error handling and offline cache resilience.
setLogLevel('silent');

const firestoreDbId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-df1249b8-509d-4138-8460-37361e2e1b17';

function initPersistentFirestore() {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
        experimentalAutoDetectLongPolling: true,
      },
      firestoreDbId
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          localCache: memoryLocalCache(),
          experimentalAutoDetectLongPolling: true,
        },
        firestoreDbId
      );
    } catch {
      return getFirestore(app, firestoreDbId);
    }
  }
}

export const db = initPersistentFirestore();
export const auth = getAuth(app);

export const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://mail.google.com/',
  'https://www.googleapis.com/auth/gmail.addons.current.action.compose',
  'https://www.googleapis.com/auth/gmail.addons.current.message.action',
  'https://www.googleapis.com/auth/gmail.addons.current.message.metadata',
  'https://www.googleapis.com/auth/gmail.addons.current.message.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.insert',
  'https://www.googleapis.com/auth/gmail.labels',
  'https://www.googleapis.com/auth/gmail.metadata',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.settings.basic',
  'https://www.googleapis.com/auth/gmail.settings.sharing',
];

const googleProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => {
  googleProvider.addScope(scope);
});

export const ADMIN_EMAIL = 'jsc.pt.performance@gmail.com';
export const DEVELOPER_ADMIN_EMAIL = 'developer.admin@collettpt.co.uk';

export const OFFLINE_CACHE_KEYS = {
  OFFERS: 'collett_offline_cache_offers_v1',
  SLOTS: 'collett_offline_cache_diary_slots_v1',
  BOOKINGS: 'collett_offline_cache_bookings_v1',
  WORKOUT_LOGS: 'collett_offline_cache_workout_logs_v1',
  MEAL_SCHEDULES: 'collett_offline_cache_meal_schedules_v1',
  PROGRESS_CHECKINS: 'collett_offline_cache_progress_checkins_v1',
  MEMBERS: 'collett_offline_cache_members_v1',
  RUN_LOGS: 'collett_offline_cache_run_logs_v1',
  CYCLE_LOGS: 'collett_offline_cache_cycle_logs_v1',
} as const;

export function readOfflineCache<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return (parsed as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeOfflineCache<T>(key: string, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function isFirestoreOfflineError(error: unknown): boolean {
  if (!error) return false;
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code).toLowerCase()
      : '';
  const isPermDeniedWithoutFirebaseToken =
    !auth.currentUser &&
    (msg.includes('missing or insufficient permissions') ||
      msg.includes('permission-denied') ||
      code === 'permission-denied');
  return (
    isPermDeniedWithoutFirebaseToken ||
    msg.includes('client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('network error') ||
    msg.includes('failed to get document') ||
    code === 'unavailable' ||
    code === 'failed-precondition'
  );
}

/**
 * Awaits a Firestore write or batch commit, but resolves optimistically if the device
 * is offline, using a local dummy test login (!auth.currentUser), or has poor studio connectivity
 * so the local persistent cache handles state without blocking the UI.
 */
export async function commitWithOfflineResilience(
  writePromise: Promise<unknown>,
  timeoutMs = 2200
): Promise<{ syncedImmediately: boolean }> {
  if (
    !auth.currentUser ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    writePromise.catch(() => {
      // Handled by local cache when offline or using dummy test credentials
    });
    return { syncedImmediately: false };
  }

  let timeoutHandle: number | undefined;
  const timeoutPromise = new Promise<{ syncedImmediately: boolean }>((resolve) => {
    if (typeof window !== 'undefined') {
      timeoutHandle = window.setTimeout(() => {
        resolve({ syncedImmediately: false });
      }, timeoutMs);
    }
  });

  try {
    const result = await Promise.race([
      writePromise.then(() => ({ syncedImmediately: true })),
      timeoutPromise,
    ]);
    return result;
  } catch (err) {
    if (isFirestoreOfflineError(err)) {
      return { syncedImmediately: false };
    }
    throw err;
  } finally {
    if (timeoutHandle !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(timeoutHandle);
    }
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDoc(doc(db, 'test', 'connection'));
  } catch {
    // Client is operating in offline/cached mode or unauthenticated; handled gracefully via local cache.
  }
}

testConnection();

// In-memory OAuth access token cache for Google Workspace APIs (NEVER stored in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

function notifyTokenListeners() {
  tokenListeners.forEach((listener) => {
    try {
      listener(cachedAccessToken);
    } catch {
      // ignore listener error
    }
  });
}

onAuthStateChanged(auth, (user: User | null) => {
  if (!user) {
    cachedAccessToken = null;
    notifyTokenListeners();
  }
});

export function initAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
}

export function subscribeAccessToken(listener: (token: string | null) => void): () => void {
  tokenListeners.add(listener);
  listener(cachedAccessToken);
  return () => {
    tokenListeners.delete(listener);
  };
}

export async function getAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export async function syncAdminGmailBridgeToServer(accessToken: string): Promise<boolean> {
  const clean = (accessToken || '').trim();
  if (!clean) return false;
  try {
    const resp = await fetch('/api/admin/gmail-sender-bridge', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${clean}`,
      },
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function getAdminApiAuthToken(): Promise<string | null> {
  if (cachedAccessToken) return cachedAccessToken;
  if (auth.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) return idToken;
    } catch {
      // fall through
    }
  }
  return inMemoryBearerToken;
}

export async function googleSignIn(options?: {
  loginHint?: string;
}): Promise<{ user: User; accessToken: string } | null> {
  try {
    isSigningIn = true;
    if (options?.loginHint) {
      googleProvider.setCustomParameters({
        login_hint: options.loginHint,
      });
    } else {
      googleProvider.setCustomParameters({
        prompt: 'select_account',
      });
    }
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to get access token from Firebase Auth');
    }
    cachedAccessToken = credential.accessToken;
    notifyTokenListeners();
    const emailLower = (result.user.email || '').trim().toLowerCase();
    const resolvedTier: UserAccessTier =
      emailLower === ADMIN_EMAIL.toLowerCase()
        ? 'admin'
        : loadPaidUserEmails().includes(emailLower)
          ? 'paid'
          : loadPayingSubscriberEmails().includes(emailLower)
            ? 'paying_user'
            : loadLocalEmailAccounts().find((a) => a.email.toLowerCase() === emailLower)
                ?.accessTier || 'free';
    if (resolvedTier === 'admin') {
      void syncAdminGmailBridgeToServer(credential.accessToken);
    }
    setRegisteredUserCookie(result.user.email || '', result.user.displayName || '');
    setActiveVerifiedEmailSession({
      uid: result.user.uid,
      email: result.user.email || ADMIN_EMAIL,
      displayName:
        resolvedTier === 'admin'
          ? 'Jake Collett'
          : result.user.displayName || result.user.email || 'Club Member',
      emailVerified: true,
      accessTier: resolvedTier,
    });
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signInWithGoogle(options?: {
  loginHint?: string;
}) {
  try {
    isSigningIn = true;
    if (options?.loginHint) {
      googleProvider.setCustomParameters({
        login_hint: options.loginHint,
      });
    } else {
      googleProvider.setCustomParameters({
        prompt: 'select_account',
      });
    }
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedAccessToken = credential.accessToken;
      notifyTokenListeners();
    }
    const emailLower = (result.user.email || '').trim().toLowerCase();
    const resolvedTier: UserAccessTier =
      emailLower === ADMIN_EMAIL.toLowerCase()
        ? 'admin'
        : loadPaidUserEmails().includes(emailLower)
          ? 'paid'
          : loadPayingSubscriberEmails().includes(emailLower)
            ? 'paying_user'
            : loadLocalEmailAccounts().find((a) => a.email.toLowerCase() === emailLower)
                ?.accessTier || 'free';
    if (credential?.accessToken && resolvedTier === 'admin') {
      void syncAdminGmailBridgeToServer(credential.accessToken);
    }
    setRegisteredUserCookie(result.user.email || '', result.user.displayName || '');
    setActiveVerifiedEmailSession({
      uid: result.user.uid,
      email: result.user.email || ADMIN_EMAIL,
      displayName:
        resolvedTier === 'admin'
          ? 'Jake Collett'
          : result.user.displayName || result.user.email || 'Club Member',
      emailVerified: true,
      accessTier: resolvedTier,
    });
    return result;
  } finally {
    isSigningIn = false;
  }
}

// ============================================================================
// 3 DISTINCT USER TYPES + EMAIL & PASSWORD AUTH + DUMMY TEST CREDENTIALS
// ============================================================================

export type UserAccessTier = 'free' | 'paid' | 'paying_user' | 'admin' | 'developer';

export const DEFAULT_FREE_USER_UID = 'collett_free_user_uid';
export const DEFAULT_FREE_USER_EMAIL = 'free.user@collettpt.co.uk';
export const DEFAULT_FREE_USER_NAME = 'Free User';

const EMAIL_VALIDATION_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_AUTH_PASSWORD_LENGTH = 8;

export function isValidEmailAddress(emailRaw: string): boolean {
  const clean = emailRaw.trim().toLowerCase();
  return clean.length > 3 && clean.length <= 254 && EMAIL_VALIDATION_REGEX.test(clean);
}

interface CoreAccountMetadata {
  uid: string;
  tier: UserAccessTier;
  email: string;
  displayName: string;
}

const CORE_ACCOUNT_METADATA: CoreAccountMetadata[] = [
  {
    uid: 'collett_paid_member_uid',
    tier: 'paid',
    email: 'paid.member@collettpt.co.uk',
    displayName: 'Jordan Paid (Collett PT Member)',
  },
  {
    uid: 'collett_trainer_admin_uid',
    tier: 'admin',
    email: ADMIN_EMAIL,
    displayName: 'Jake Collett',
  },
  {
    uid: 'collett_developer_admin_uid',
    tier: 'developer',
    email: DEVELOPER_ADMIN_EMAIL,
    displayName: 'Developer Admin (Collett PT)',
  },
];

export const STANDARD_SIGNUP_FREE_TRIAL_DAYS = 7;
export const STANDARD_SIGNUP_FREE_TRIAL_MS =
  STANDARD_SIGNUP_FREE_TRIAL_DAYS * 24 * 60 * 60 * 1000;

export interface LocalEmailAccountRecord {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  accessTier: UserAccessTier;
  createdAt: number;
  verifiedAt?: number;
  freeTrialGrantedAt?: number;
  freeTrialExpiresAt?: number;
}

const EMAIL_ACCOUNTS_STORAGE_KEY = 'collett_email_accounts_v1';
const LEGACY_ACTIVE_EMAIL_SESSION_KEY = 'collett_active_email_session_v1';
const PENDING_REGISTRATION_EMAIL_SESSION_KEY = 'collett_pending_reg_email_v1';
const PAID_USER_EMAILS_STORAGE_KEY = 'collett_paid_user_emails_v1';
export const PAYING_SUBSCRIBER_EMAILS_STORAGE_KEY = 'collett_paying_subscriber_emails_v1';
export const EMAIL_AUTH_STATE_EVENT = 'collett-email-auth-state-changed';

// Server-verified session state held strictly in JS memory (never persisted in localStorage)
let inMemoryVerifiedSession: {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  accessTier: UserAccessTier;
  freeTrialGrantedAt?: number;
  freeTrialExpiresAt?: number;
} | null = null;
let inMemoryBearerToken: string | null = null;

export function getAuthBearerToken(): string | null {
  return inMemoryBearerToken;
}

export function getActiveUserStandard7DayTrial(
  uid?: string | null,
  email?: string | null
): { grantedAtMs: number; expiresAtMs: number } | null {
  const cleanUid = (uid || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();

  if (
    inMemoryVerifiedSession &&
    typeof inMemoryVerifiedSession.freeTrialExpiresAt === 'number' &&
    ((cleanEmail && inMemoryVerifiedSession.email.toLowerCase() === cleanEmail) ||
      (cleanUid && inMemoryVerifiedSession.uid === cleanUid))
  ) {
    return {
      grantedAtMs:
        typeof inMemoryVerifiedSession.freeTrialGrantedAt === 'number'
          ? inMemoryVerifiedSession.freeTrialGrantedAt
          : inMemoryVerifiedSession.freeTrialExpiresAt - STANDARD_SIGNUP_FREE_TRIAL_MS,
      expiresAtMs: inMemoryVerifiedSession.freeTrialExpiresAt,
    };
  }

  if (typeof window !== 'undefined' && (cleanEmail || cleanUid)) {
    const accounts = loadLocalEmailAccounts();
    const matched = accounts.find(
      (a) =>
        (cleanEmail && a.email.toLowerCase() === cleanEmail) ||
        (cleanUid && a.uid === cleanUid)
    );
    if (matched && typeof matched.freeTrialExpiresAt === 'number') {
      return {
        grantedAtMs:
          typeof matched.freeTrialGrantedAt === 'number'
            ? matched.freeTrialGrantedAt
            : matched.freeTrialExpiresAt - STANDARD_SIGNUP_FREE_TRIAL_MS,
        expiresAtMs: matched.freeTrialExpiresAt,
      };
    }
  }

  return null;
}

const CORE_USERS_PURGE_EPOCH_KEY = 'collett_purge_keep_3_core_users_v2';

const CORE_KEEP_USER_UIDS = new Set<string>([
  'collett_paid_member_uid',
  'collett_trainer_admin_uid',
  'collett_developer_admin_uid',
]);

const CORE_KEEP_USER_EMAILS = new Set<string>([
  'paid.member@collettpt.co.uk',
  ADMIN_EMAIL.toLowerCase(),
  DEVELOPER_ADMIN_EMAIL.toLowerCase(),
]);

const DELETED_LEGACY_USER_NAMES = new Set<string>([
  'hannah mercer',
  'callum briggs',
  'elena rostova',
  'nathaniel brooks',
  'gemma thornton',
  'owen whitaker',
  'freya lindqvist',
  'alex free',
  'chloe sanderson',
  'marcus vance',
  'priya patel',
  "liam o'connor",
  'liam henderson',
  'sophie patel',
  'dan gallagher',
  'zara al-mansoor',
  'ryan fletcher',
  'kirsty bell',
  'tom atkinson',
  'jade foster',
  'hannah sterling',
  'alex carter (registered free visitor)',
  'hannah lewis (registered free visitor)',
  'sophie turner (1-week trial visitor)',
  'alex carter',
  'hannah lewis',
  'sophie turner',
]);

const ADMIN_DELETED_USERS_STORAGE_KEY = 'collett_admin_deleted_users_v1';

interface AdminDeletedUsersStore {
  uids: string[];
  emails: string[];
}

export function isProtectedAdminAccount(
  uid?: string | null,
  email?: string | null,
  accessTier?: UserAccessTier | null
): boolean {
  const cleanUid = (uid || '').trim().toLowerCase();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (accessTier === 'admin' || accessTier === 'developer') return true;
  if (
    cleanEmail === ADMIN_EMAIL.toLowerCase() ||
    cleanEmail === DEVELOPER_ADMIN_EMAIL.toLowerCase()
  ) {
    return true;
  }
  if (cleanUid === 'collett_trainer_admin_uid' || cleanUid === 'collett_developer_admin_uid') {
    return true;
  }
  return false;
}

function loadAdminDeletedUsersStore(): AdminDeletedUsersStore {
  if (typeof window === 'undefined') return { uids: [], emails: [] };
  try {
    const raw = window.localStorage.getItem(ADMIN_DELETED_USERS_STORAGE_KEY);
    if (!raw) return { uids: [], emails: [] };
    const parsed = JSON.parse(raw) as Partial<AdminDeletedUsersStore>;
    return {
      uids: Array.isArray(parsed.uids)
        ? parsed.uids.map((v) => String(v).trim().toLowerCase()).filter(Boolean)
        : [],
      emails: Array.isArray(parsed.emails)
        ? parsed.emails.map((v) => String(v).trim().toLowerCase()).filter(Boolean)
        : [],
    };
  } catch {
    return { uids: [], emails: [] };
  }
}

function recordAdminDeletedUser(uid?: string | null, email?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const current = loadAdminDeletedUsersStore();
    const uidSet = new Set(current.uids);
    const emailSet = new Set(current.emails);
    const cleanUid = (uid || '').trim().toLowerCase();
    const cleanEmail = (email || '').trim().toLowerCase();
    if (cleanUid) uidSet.add(cleanUid);
    if (cleanEmail) emailSet.add(cleanEmail);
    window.localStorage.setItem(
      ADMIN_DELETED_USERS_STORAGE_KEY,
      JSON.stringify({
        uids: Array.from(uidSet),
        emails: Array.from(emailSet),
      })
    );
  } catch {
    // ignore storage errors
  }
}

function clearAdminDeletedUserOnReregistration(uid?: string | null, email?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const current = loadAdminDeletedUsersStore();
    const cleanUid = (uid || '').trim().toLowerCase();
    const cleanEmail = (email || '').trim().toLowerCase();
    const nextUids = cleanUid ? current.uids.filter((v) => v !== cleanUid) : current.uids;
    const nextEmails = cleanEmail
      ? current.emails.filter((v) => v !== cleanEmail)
      : current.emails;
    if (nextUids.length !== current.uids.length || nextEmails.length !== current.emails.length) {
      window.localStorage.setItem(
        ADMIN_DELETED_USERS_STORAGE_KEY,
        JSON.stringify({ uids: nextUids, emails: nextEmails })
      );
    }
  } catch {
    // ignore storage errors
  }
}

export function isAdminDeletedUser(uid?: string | null, email?: string | null): boolean {
  if (isProtectedAdminAccount(uid, email)) return false;
  const store = loadAdminDeletedUsersStore();
  const cleanUid = (uid || '').trim().toLowerCase();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (cleanUid && store.uids.includes(cleanUid)) return true;
  if (cleanEmail && store.emails.includes(cleanEmail)) return true;
  return false;
}

export function isDeletedLegacyUser(
  uid?: string | null,
  email?: string | null,
  displayName?: string | null
): boolean {
  const cleanUid = (uid || '').trim().toLowerCase();
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanName = (displayName || '').trim().toLowerCase();

  if (isProtectedAdminAccount(cleanUid, cleanEmail)) return false;
  if (isAdminDeletedUser(cleanUid, cleanEmail)) return true;

  if (cleanUid && CORE_KEEP_USER_UIDS.has(cleanUid)) return false;
  if (cleanEmail && CORE_KEEP_USER_EMAILS.has(cleanEmail)) return false;

  if (cleanUid) {
    if (
      cleanUid.startsWith('test_paid_') ||
      cleanUid.startsWith('test_free_') ||
      cleanUid.startsWith('seed_member_') ||
      cleanUid.startsWith('free_visitor_') ||
      cleanUid === 'paid_user_1' ||
      cleanUid === 'paid_user_2' ||
      cleanUid === DEFAULT_FREE_USER_UID
    ) {
      return true;
    }
  }

  if (cleanEmail) {
    if (
      cleanEmail.endsWith('@example.co.uk') ||
      cleanEmail === DEFAULT_FREE_USER_EMAIL ||
      cleanEmail === 'alex.free@collettpt.co.uk' ||
      cleanEmail === 'hannah.visitor@collettpt.co.uk' ||
      cleanEmail === 'sophie.trial@collettpt.co.uk'
    ) {
      return true;
    }
  }

  if (cleanName && DELETED_LEGACY_USER_NAMES.has(cleanName)) {
    return true;
  }

  return false;
}

function buildCoreDirectoryAccounts(): LocalEmailAccountRecord[] {
  return CORE_ACCOUNT_METADATA.map((opt) => ({
    uid: opt.uid,
    email: opt.email.toLowerCase(),
    displayName: opt.displayName,
    emailVerified: true,
    accessTier: opt.tier,
    createdAt: 1710000000000,
    verifiedAt: 1710000000000,
  }));
}

/**
 * One-time cleanup removing legacy seeded/cached users, legacy localStorage password
 * hashes, and legacy localStorage auth sessions, retaining ONLY the 3 core user accounts.
 */
export function purgeNonCoreUsersAndDataOnce(): void {
  if (typeof window === 'undefined') return;
  try {
    // Always remove legacy localStorage session tokens (sessions are held in memory or Firebase Auth only)
    window.localStorage.removeItem(LEGACY_ACTIVE_EMAIL_SESSION_KEY);

    if (window.localStorage.getItem(CORE_USERS_PURGE_EPOCH_KEY) === '1') return;

    const coreAccounts = buildCoreDirectoryAccounts();
    window.localStorage.setItem(EMAIL_ACCOUNTS_STORAGE_KEY, JSON.stringify(coreAccounts));
    window.localStorage.setItem(
      PAID_USER_EMAILS_STORAGE_KEY,
      JSON.stringify(['paid.member@collettpt.co.uk'])
    );
    window.localStorage.setItem(PAYING_SUBSCRIBER_EMAILS_STORAGE_KEY, JSON.stringify([]));
    window.localStorage.setItem('collett_ft2_14day_access_requests_v1', JSON.stringify([]));

    const keysToClear = [
      OFFLINE_CACHE_KEYS.MEMBERS,
      OFFLINE_CACHE_KEYS.BOOKINGS,
      OFFLINE_CACHE_KEYS.WORKOUT_LOGS,
      OFFLINE_CACHE_KEYS.MEAL_SCHEDULES,
      OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS,
      OFFLINE_CACHE_KEYS.RUN_LOGS,
      OFFLINE_CACHE_KEYS.CYCLE_LOGS,
      'collett_visitor_analytics_v1',
      'collett_client_comprehensive_profiles_v1',
      'collett_local_achievements_v1',
      'collett_booking_email_log_v1',
    ];
    keysToClear.forEach((k) => {
      try {
        window.localStorage.removeItem(k);
      } catch {
        // ignore
      }
    });

    window.localStorage.setItem(CORE_USERS_PURGE_EPOCH_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

if (typeof window !== 'undefined') {
  purgeNonCoreUsersAndDataOnce();
}

export function loadLocalEmailAccounts(): LocalEmailAccountRecord[] {
  purgeNonCoreUsersAndDataOnce();
  const seeded = buildCoreDirectoryAccounts();
  if (typeof window === 'undefined') return seeded;
  try {
    const raw = window.localStorage.getItem(EMAIL_ACCOUNTS_STORAGE_KEY);
    const parsed: Array<Partial<LocalEmailAccountRecord> & Record<string, unknown>> = raw
      ? JSON.parse(raw)
      : [];
    // Strip any legacy sensitive fields (passwordHash, verificationCode, username) if present
    const list: LocalEmailAccountRecord[] = Array.isArray(parsed)
      ? parsed
          .filter(
            (a) =>
              typeof a.email === 'string' &&
              !isDeletedLegacyUser(a.uid, a.email, a.displayName)
          )
          .map((a) => ({
            uid: String(a.uid || ''),
            email: String(a.email || '').toLowerCase(),
            displayName: String(a.displayName || String(a.email || '').split('@')[0]),
            emailVerified: Boolean(a.emailVerified),
            accessTier: (a.accessTier as UserAccessTier) || 'free',
            createdAt: Number(a.createdAt) || Date.now(),
            ...(a.verifiedAt ? { verifiedAt: Number(a.verifiedAt) } : {}),
            ...(typeof a.freeTrialGrantedAt === 'number'
              ? { freeTrialGrantedAt: a.freeTrialGrantedAt }
              : {}),
            ...(typeof a.freeTrialExpiresAt === 'number'
              ? { freeTrialExpiresAt: a.freeTrialExpiresAt }
              : {}),
          }))
      : [];

    let changed = list.length !== (Array.isArray(parsed) ? parsed.length : 0);
    for (const seedAcc of seeded) {
      if (isAdminDeletedUser(seedAcc.uid, seedAcc.email)) {
        continue;
      }
      const idx = list.findIndex((a) => a.email.toLowerCase() === seedAcc.email.toLowerCase());
      if (idx === -1) {
        list.push(seedAcc);
        changed = true;
      } else if (
        !list[idx].emailVerified ||
        list[idx].accessTier !== seedAcc.accessTier ||
        list[idx].uid !== seedAcc.uid ||
        ((seedAcc.accessTier === 'admin' || seedAcc.accessTier === 'developer') &&
          list[idx].displayName !== seedAcc.displayName)
      ) {
        list[idx] = {
          ...list[idx],
          uid: seedAcc.uid,
          email: seedAcc.email.toLowerCase(),
          displayName:
            seedAcc.accessTier === 'admin' || seedAcc.accessTier === 'developer'
              ? seedAcc.displayName
              : list[idx].displayName,
          emailVerified: true,
          accessTier: seedAcc.accessTier,
        };
        changed = true;
      }
    }

    if (changed || !raw) {
      window.localStorage.setItem(EMAIL_ACCOUNTS_STORAGE_KEY, JSON.stringify(list));
    }
    return list;
  } catch {
    return seeded.filter((s) => !isAdminDeletedUser(s.uid, s.email));
  }
}

export async function fetchAdminServerUsers(): Promise<LocalEmailAccountRecord[]> {
  try {
    const adminBearer = await getAdminApiAuthToken();
    if (!adminBearer) return [];
    const resp = await fetch('/api/admin/users', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${adminBearer}`,
      },
    });
    if (!resp.ok) return [];
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      users?: Array<{
        uid: string;
        email: string;
        displayName: string;
        emailVerified: boolean;
        accessTier: UserAccessTier;
        freeTrialGrantedAt?: number;
        freeTrialExpiresAt?: number;
        createdAt: number;
      }>;
    };
    if (!data.ok || !Array.isArray(data.users)) return [];
    return data.users
      .filter((u) => !isAdminDeletedUser(u.uid, u.email))
      .map((u) => ({
        uid: String(u.uid),
        email: String(u.email).trim().toLowerCase(),
        displayName: String(u.displayName || String(u.email).split('@')[0]),
        emailVerified: Boolean(u.emailVerified),
        accessTier: u.accessTier || 'free',
        createdAt: Number(u.createdAt) || Date.now(),
        ...(typeof u.freeTrialGrantedAt === 'number'
          ? { freeTrialGrantedAt: u.freeTrialGrantedAt }
          : {}),
        ...(typeof u.freeTrialExpiresAt === 'number'
          ? { freeTrialExpiresAt: u.freeTrialExpiresAt }
          : {}),
      }));
  } catch {
    return [];
  }
}

export async function adminDeleteUserAccount(target: {
  uid: string;
  email: string;
  displayName?: string;
  accessTier?: UserAccessTier;
}): Promise<{ ok: boolean; error?: string }> {
  const cleanUid = (target.uid || '').trim();
  const cleanEmail = (target.email || '').trim().toLowerCase();

  const currentCandidates = [auth.currentUser, getActiveVerifiedEmailSessionUser()];
  const isAuthorizedAdmin = currentCandidates.some((u) => {
    if (!u) return false;
    const t = getActiveUserAccessTier(u);
    return t === 'admin' || t === 'developer';
  });
  if (!isAuthorizedAdmin) {
    return { ok: false, error: 'Only authorized Admin users can delete users.' };
  }

  if (isProtectedAdminAccount(cleanUid, cleanEmail, target.accessTier)) {
    return { ok: false, error: 'Protected Admin accounts cannot be deleted.' };
  }

  // 1. Delete from server auth store when an admin bearer token is available
  try {
    const adminBearer = await getAdminApiAuthToken();
    if (adminBearer) {
      const resp = await fetch('/api/admin/users', {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${adminBearer}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          uid: cleanUid,
          email: cleanEmail,
        }),
      });
      if (resp.status === 403 || resp.status === 400) {
        const errData = (await resp.json().catch(() => ({}))) as { error?: string };
        return { ok: false, error: errData.error || 'Unable to delete this user account.' };
      }
    }
  } catch {
    // Continue local cleanup if offline
  }

  // 2. Record in admin-deleted registry so seeded/cached records do not return
  recordAdminDeletedUser(cleanUid, cleanEmail);

  // 3. Remove from all client-side registries & caches
  if (typeof window !== 'undefined') {
    try {
      const accounts = loadLocalEmailAccounts().filter(
        (a) =>
          a.uid !== cleanUid &&
          (!cleanEmail || a.email.trim().toLowerCase() !== cleanEmail)
      );
      window.localStorage.setItem(EMAIL_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));

      const paidList = loadPaidUserEmails().filter(
        (e) => !cleanEmail || e.trim().toLowerCase() !== cleanEmail
      );
      window.localStorage.setItem(PAID_USER_EMAILS_STORAGE_KEY, JSON.stringify(paidList));

      const subscriberList = loadPayingSubscriberEmails().filter(
        (e) => !cleanEmail || e.trim().toLowerCase() !== cleanEmail
      );
      window.localStorage.setItem(
        PAYING_SUBSCRIBER_EMAILS_STORAGE_KEY,
        JSON.stringify(subscriberList)
      );

      // Remove from FT2 trial requests
      const rawFt2 = window.localStorage.getItem('collett_ft2_14day_access_requests_v1');
      if (rawFt2) {
        const parsedFt2 = JSON.parse(rawFt2);
        if (Array.isArray(parsedFt2)) {
          const nextFt2 = parsedFt2.filter(
            (r: { uid?: string; email?: string }) =>
              r?.uid !== cleanUid &&
              (!cleanEmail || String(r?.email || '').trim().toLowerCase() !== cleanEmail)
          );
          window.localStorage.setItem(
            'collett_ft2_14day_access_requests_v1',
            JSON.stringify(nextFt2)
          );
        }
      }

      // Remove from comprehensive client profiles & weekly routine plan
      const rawProfiles = window.localStorage.getItem('collett_client_comprehensive_profiles_v1');
      if (rawProfiles) {
        const parsedProfiles = JSON.parse(rawProfiles) as Record<
          string,
          { uid?: string; email?: string }
        >;
        if (parsedProfiles && typeof parsedProfiles === 'object') {
          Object.keys(parsedProfiles).forEach((key) => {
            const p = parsedProfiles[key];
            if (
              key === cleanUid ||
              p?.uid === cleanUid ||
              (cleanEmail && String(p?.email || '').trim().toLowerCase() === cleanEmail)
            ) {
              delete parsedProfiles[key];
            }
          });
          window.localStorage.setItem(
            'collett_client_comprehensive_profiles_v1',
            JSON.stringify(parsedProfiles)
          );
        }
      }

      if (cleanUid) {
        window.localStorage.removeItem(`collett_weekly_routine_plan_v2_${cleanUid}`);
      }

      // Remove from cached members
      const rawMembers = window.localStorage.getItem(OFFLINE_CACHE_KEYS.MEMBERS);
      if (rawMembers) {
        const parsedMembers = JSON.parse(rawMembers);
        if (Array.isArray(parsedMembers)) {
          const nextMembers = parsedMembers.filter(
            (m: { uid?: string; id?: string; email?: string }) =>
              m?.uid !== cleanUid &&
              m?.id !== cleanUid &&
              (!cleanEmail || String(m?.email || '').trim().toLowerCase() !== cleanEmail)
          );
          window.localStorage.setItem(OFFLINE_CACHE_KEYS.MEMBERS, JSON.stringify(nextMembers));
        }
      }
    } catch {
      // ignore storage errors
    }

    window.dispatchEvent(new CustomEvent(EMAIL_AUTH_STATE_EVENT));
    window.dispatchEvent(new CustomEvent('collett-ft2-access-updated'));
  }

  return { ok: true };
}

function saveLocalEmailAccounts(accounts: LocalEmailAccountRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EMAIL_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage errors
  }
}

function upsertDirectoryAccount(record: {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  accessTier: UserAccessTier;
  freeTrialGrantedAt?: number;
  freeTrialExpiresAt?: number;
}): void {
  const accounts = loadLocalEmailAccounts();
  const lower = record.email.trim().toLowerCase();
  const idx = accounts.findIndex((a) => a.email.toLowerCase() === lower);
  const now = Date.now();
  const existing = idx >= 0 ? accounts[idx] : undefined;
  const resolvedTrialGrantedAt =
    typeof record.freeTrialGrantedAt === 'number'
      ? record.freeTrialGrantedAt
      : existing?.freeTrialGrantedAt;
  const resolvedTrialExpiresAt =
    typeof record.freeTrialExpiresAt === 'number'
      ? record.freeTrialExpiresAt
      : existing?.freeTrialExpiresAt;
  const clean: LocalEmailAccountRecord = {
    uid: record.uid,
    email: lower,
    displayName: record.displayName,
    emailVerified: record.emailVerified,
    accessTier: record.accessTier,
    createdAt: existing ? existing.createdAt : now,
    verifiedAt: record.emailVerified ? now : existing?.verifiedAt,
    ...(typeof resolvedTrialGrantedAt === 'number'
      ? { freeTrialGrantedAt: resolvedTrialGrantedAt }
      : {}),
    ...(typeof resolvedTrialExpiresAt === 'number'
      ? { freeTrialExpiresAt: resolvedTrialExpiresAt }
      : {}),
  };
  if (idx >= 0) {
    accounts[idx] = clean;
  } else {
    accounts.push(clean);
  }
  saveLocalEmailAccounts(accounts);
}

function loadPaidUserEmails(): string[] {
  if (typeof window === 'undefined') return ['paid.member@collettpt.co.uk'];
  try {
    const raw = window.localStorage.getItem(PAID_USER_EMAILS_STORAGE_KEY);
    if (!raw) return ['paid.member@collettpt.co.uk'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : ['paid.member@collettpt.co.uk'];
  } catch {
    return ['paid.member@collettpt.co.uk'];
  }
}

export function loadPayingSubscriberEmails(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PAYING_SUBSCRIBER_EMAILS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getDefaultFreeLandingUser(): User {
  return createSyntheticFirebaseUser(
    DEFAULT_FREE_USER_UID,
    DEFAULT_FREE_USER_EMAIL,
    DEFAULT_FREE_USER_NAME,
    true
  );
}

export function getActiveVerifiedEmailSessionUser(): User | null {
  if (!inMemoryVerifiedSession || !inMemoryVerifiedSession.emailVerified) {
    return getDefaultFreeLandingUser();
  }
  const parsed = inMemoryVerifiedSession;
  const normalizedDisplayName =
    parsed.accessTier === 'admin' || parsed.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
      ? 'Jake Collett'
      : parsed.displayName;
  return createSyntheticFirebaseUser(parsed.uid, parsed.email, normalizedDisplayName, true);
}

export function getActiveUserAccessTier(user: User | null): UserAccessTier {
  if (!user || user.uid === DEFAULT_FREE_USER_UID) return 'free';
  const emailLower = (user.email || '').trim().toLowerCase();
  if (emailLower === DEFAULT_FREE_USER_EMAIL) return 'free';
  if (emailLower === ADMIN_EMAIL.toLowerCase()) {
    return 'admin';
  }
  if (emailLower === DEVELOPER_ADMIN_EMAIL.toLowerCase()) {
    return 'developer';
  }
  if (
    inMemoryVerifiedSession &&
    inMemoryVerifiedSession.email.toLowerCase() === emailLower &&
    inMemoryVerifiedSession.accessTier
  ) {
    return inMemoryVerifiedSession.accessTier;
  }
  if (typeof window !== 'undefined') {
    const paidEmails = loadPaidUserEmails();
    if (paidEmails.includes(emailLower)) {
      return 'paid';
    }

    const subscriberEmails = loadPayingSubscriberEmails();
    if (subscriberEmails.includes(emailLower)) {
      return 'paying_user';
    }

    const accounts = loadLocalEmailAccounts();
    const match = accounts.find((a) => a.email.toLowerCase() === emailLower);
    if (match?.accessTier) {
      return match.accessTier;
    }
  }
  return 'free';
}

export function upgradeActiveUserToPaidTier(
  user?: User | null,
  targetTier: 'paid' | 'paying_user' = 'paid'
): void {
  if (typeof window === 'undefined') return;
  const targetEmail = (user?.email || auth.currentUser?.email || '').trim().toLowerCase();
  if (
    !targetEmail ||
    targetEmail === ADMIN_EMAIL.toLowerCase() ||
    targetEmail === DEVELOPER_ADMIN_EMAIL.toLowerCase()
  )
    return;

  try {
    if (targetTier === 'paying_user') {
      const subList = loadPayingSubscriberEmails();
      if (!subList.includes(targetEmail)) {
        subList.push(targetEmail);
        window.localStorage.setItem(PAYING_SUBSCRIBER_EMAILS_STORAGE_KEY, JSON.stringify(subList));
      }
    } else {
      const paidList = loadPaidUserEmails();
      if (!paidList.includes(targetEmail)) {
        paidList.push(targetEmail);
        window.localStorage.setItem(PAID_USER_EMAILS_STORAGE_KEY, JSON.stringify(paidList));
      }
    }

    const accounts = loadLocalEmailAccounts();
    const idx = accounts.findIndex((a) => a.email.toLowerCase() === targetEmail);
    if (
      idx >= 0 &&
      (accounts[idx].accessTier === 'free' ||
        (targetTier === 'paid' && accounts[idx].accessTier === 'paying_user'))
    ) {
      accounts[idx].accessTier = targetTier;
      saveLocalEmailAccounts(accounts);
    }

    if (
      inMemoryVerifiedSession &&
      inMemoryVerifiedSession.email.toLowerCase() === targetEmail &&
      inMemoryVerifiedSession.accessTier !== 'admin' &&
      inMemoryVerifiedSession.accessTier !== 'developer' &&
      !(targetTier === 'paying_user' && inMemoryVerifiedSession.accessTier === 'paid')
    ) {
      inMemoryVerifiedSession = {
        ...inMemoryVerifiedSession,
        accessTier: targetTier,
      };
    }
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(EMAIL_AUTH_STATE_EVENT));
}

function setActiveVerifiedEmailSession(
  record: {
    uid: string;
    email: string;
    displayName: string;
    emailVerified: boolean;
    accessTier?: UserAccessTier;
    freeTrialGrantedAt?: number;
    freeTrialExpiresAt?: number;
  } | null,
  bearerToken?: string | null
): void {
  if (!record) {
    inMemoryVerifiedSession = null;
    inMemoryBearerToken = null;
  } else {
    inMemoryVerifiedSession = {
      uid: record.uid,
      email: record.email.trim().toLowerCase(),
      displayName: record.displayName,
      emailVerified: record.emailVerified,
      accessTier: record.accessTier || 'free',
      ...(typeof record.freeTrialGrantedAt === 'number'
        ? { freeTrialGrantedAt: record.freeTrialGrantedAt }
        : {}),
      ...(typeof record.freeTrialExpiresAt === 'number'
        ? { freeTrialExpiresAt: record.freeTrialExpiresAt }
        : {}),
    };
    if (bearerToken !== undefined) {
      inMemoryBearerToken = bearerToken;
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EMAIL_AUTH_STATE_EVENT));
  }
}

function createSyntheticFirebaseUser(
  uid: string,
  email: string,
  displayName: string,
  emailVerified: boolean
): User {
  return {
    uid,
    email,
    displayName,
    emailVerified,
    isAnonymous: false,
    metadata: {},
    providerData: [
      {
        providerId: 'password',
        uid: email,
        displayName,
        email,
        phoneNumber: null,
        photoURL: null,
      },
    ],
    refreshToken: '',
    tenantId: null,
    delete: async () => {},
    getIdToken: async () => 'local-verified-email-token',
    getIdTokenResult: async () => ({
      token: 'local-verified-email-token',
      authTime: new Date().toISOString(),
      issuedAtTime: new Date().toISOString(),
      expirationTime: new Date(Date.now() + 3600 * 1000).toISOString(),
      signInProvider: 'password',
      signInSecondFactor: null,
      claims: {},
    }),
    reload: async () => {},
    toJSON: () => ({ uid, email, displayName, emailVerified }),
    phoneNumber: null,
    photoURL: null,
    providerId: 'firebase',
  } as unknown as User;
}

export interface RegistrationEmailDispatchResult {
  email: string;
  displayName: string;
  emailSent: boolean;
  firebaseEmailSent: boolean;
  serverEmailSent: boolean;
  senderEmail?: string;
  needsEmailProviderSetup: boolean;
  message: string;
}

export interface ForgotPasswordEmailResult {
  email: string;
  emailSent: boolean;
  firebaseEmailSent: boolean;
  serverEmailSent: boolean;
  senderEmail?: string;
  needsEmailProviderSetup: boolean;
  message: string;
}

export type DetectedEmailAuthAction =
  | {
      type: 'complete_registration';
      source: 'firebase' | 'server';
      email: string;
      displayName: string;
      serverToken?: string;
      firebaseEmailLinkUrl?: string;
    }
  | {
      type: 'reset_password';
      source: 'firebase' | 'server';
      serverToken?: string;
      firebaseOobCode?: string;
    }
  | {
      type: 'password_reset_done';
    };

/**
 * Inspects the current URL on app boot for incoming system-email links
 * (Registration Verification or Password Reset) and scrubs sensitive tokens
 * from the browser URL bar immediately via replaceState.
 */
export function detectAuthEmailActionFromUrl(): DetectedEmailAuthAction | null {
  if (typeof window === 'undefined') return null;

  const fullUrl = window.location.href;
  const urlObj = new URL(fullUrl);
  const params = urlObj.searchParams;
  const authAction = params.get('authAction');
  const firebaseMode = params.get('mode');
  const oobCode = params.get('oobCode');
  const serverToken = params.get('token');
  const paramEmail = (params.get('email') || '').trim().toLowerCase();
  const paramName = (params.get('name') || '').trim();

  const scrubAuthUrlParams = () => {
    const cleanUrl = new URL(window.location.href);
    ['authAction', 'token', 'mode', 'oobCode', 'apiKey', 'continueUrl', 'lang', 'email', 'name'].forEach(
      (key) => cleanUrl.searchParams.delete(key)
    );
    const nextPath = `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`;
    window.history.replaceState(null, '', nextPath || '/');
  };

  // 1. Firebase Email Link (new client registration email ownership verification)
  if (isSignInWithEmailLink(auth, fullUrl)) {
    let storedEmail = paramEmail;
    let storedName = paramName;
    try {
      const rawPending = window.sessionStorage.getItem(PENDING_REGISTRATION_EMAIL_SESSION_KEY);
      if (rawPending) {
        const parsed = JSON.parse(rawPending) as { email?: string; displayName?: string };
        if (!storedEmail && parsed.email) storedEmail = parsed.email;
        if (!storedName && parsed.displayName) storedName = parsed.displayName;
      }
    } catch {
      // ignore sessionStorage errors
    }
    scrubAuthUrlParams();
    return {
      type: 'complete_registration',
      source: 'firebase',
      email: storedEmail,
      displayName: storedName,
      firebaseEmailLinkUrl: fullUrl,
    };
  }

  // 2. Server-dispatched Registration Verification Link
  if (authAction === 'complete-registration' && serverToken) {
    scrubAuthUrlParams();
    return {
      type: 'complete_registration',
      source: 'server',
      email: paramEmail,
      displayName: paramName,
      serverToken,
    };
  }

  // 3. Firebase Password Reset Link (mode=resetPassword&oobCode=...)
  if (firebaseMode === 'resetPassword' && oobCode) {
    scrubAuthUrlParams();
    return {
      type: 'reset_password',
      source: 'firebase',
      firebaseOobCode: oobCode,
    };
  }

  // 4. Server-dispatched Password Reset Link
  if (authAction === 'reset-password' && serverToken) {
    scrubAuthUrlParams();
    return {
      type: 'reset_password',
      source: 'server',
      serverToken,
    };
  }

  // 5. Return from Firebase hosted password reset completion page
  if (authAction === 'password-reset-done') {
    scrubAuthUrlParams();
    return { type: 'password_reset_done' };
  }

  return null;
}

/**
 * Step 1 of New Client Registration:
 * Validates the user's email address and sends a system verification email
 * (via Firebase Email Link and/or server SMTP/Resend). The user clicks the link
 * in that email to prove email ownership and then enters their desired password twice.
 */
export async function requestNewClientRegistrationEmail(
  emailRaw: string,
  displayNameRaw: string,
  acceptedTerms = true
): Promise<RegistrationEmailDispatchResult> {
  const email = emailRaw.trim().toLowerCase();
  const displayName = displayNameRaw.trim() || email.split('@')[0] || 'Collett PT Member';

  if (!isValidEmailAddress(email)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!acceptedTerms) {
    throw new Error(
      'Please accept the Terms & Conditions, Data Protection Policy, and Cookies Policy to register.'
    );
  }

  let serverEmailSent = false;
  let firebaseEmailSent = false;
  let serverSenderEmail: string | undefined;

  // 1. Create single-use verification token & dispatch branded password-setup email from jsc.pt.performance@gmail.com or Admin Panel synced Google account
  const serverResp = await fetch('/api/auth/register-request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, fullName: displayName, acceptedTerms: true }),
  });
  const serverData = (await serverResp.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    deliveredViaServer?: boolean;
    senderEmail?: string;
  };
  if (serverResp.status === 409) {
    throw new Error(
      serverData.error ||
        'An account with this email address already exists. Please sign in or use Forgot My Password.'
    );
  }
  if (!serverResp.ok) {
    throw new Error(serverData.error || 'Unable to start registration right now. Please try again.');
  }
  serverEmailSent = Boolean(serverData.deliveredViaServer);
  serverSenderEmail = serverData.senderEmail || ADMIN_EMAIL;

  // 2. Only fall back to Firebase native Email Link if the primary jsc.pt.performance@gmail.com / synced Google sender did not deliver
  if (!serverEmailSent && typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(
        PENDING_REGISTRATION_EMAIL_SESSION_KEY,
        JSON.stringify({ email, displayName })
      );
    } catch {
      // ignore sessionStorage errors
    }

    try {
      const continueUrl = `${window.location.origin}/?authAction=complete-registration&email=${encodeURIComponent(
        email
      )}&name=${encodeURIComponent(displayName)}`;
      await sendSignInLinkToEmail(auth, email, {
        url: continueUrl,
        handleCodeInApp: true,
      });
      firebaseEmailSent = true;
    } catch {
      // Firebase Email Link provider may not be enabled yet in Firebase Console
      firebaseEmailSent = false;
    }
  }

  const emailSent = serverEmailSent || firebaseEmailSent;
  setRegisteredUserCookie(email, displayName);

  return {
    email,
    displayName,
    emailSent,
    firebaseEmailSent,
    serverEmailSent,
    senderEmail: serverSenderEmail,
    needsEmailProviderSetup: !emailSent,
    message: serverEmailSent
      ? `We have sent a password-setup verification email from ${serverSenderEmail} to ${email}. Open the email and click the secure link to enter your desired password twice and complete registration.`
      : firebaseEmailSent
        ? `We have sent a verification email to ${email}. Open the email and click the secure link to enter your desired password twice and complete registration.`
        : `Registration request recorded for ${email}, but automated email sending is not active yet. Sign in with Google (${ADMIN_EMAIL}) in the Admin Panel's Gmail section and activate Automated Registration Emails, or add GMAIL_APP_PASSWORD in your hosting Environment Variables / Secrets.`,
  };
}

export async function verifyRegistrationTokenOnServer(
  token: string
): Promise<{ valid: boolean; email: string; displayName: string }> {
  const resp = await fetch(
    `/api/auth/verify-token?purpose=registration&token=${encodeURIComponent(token)}`
  );
  const data = (await resp.json().catch(() => ({}))) as {
    valid?: boolean;
    email?: string;
    displayName?: string;
    error?: string;
  };
  if (!resp.ok || !data.valid || !data.email) {
    throw new Error(
      data.error || 'This registration link is invalid or has expired. Please register again.'
    );
  }
  return {
    valid: true,
    email: data.email,
    displayName: data.displayName || data.email.split('@')[0],
  };
}

export async function verifyEmailCodeOnServer(params: {
  email: string;
  code: string;
  purpose: 'registration' | 'password_reset';
}): Promise<{
  valid: boolean;
  token: string;
  email: string;
  displayName: string;
  purpose: 'registration' | 'password_reset';
}> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanCode = params.code.replace(/\D+/g, '').slice(0, 6);
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error('Please enter the 6-digit verification code from your email.');
  }

  const resp = await fetch('/api/auth/verify-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: cleanEmail,
      code: cleanCode,
      purpose: params.purpose,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    valid?: boolean;
    token?: string;
    email?: string;
    displayName?: string;
    purpose?: 'registration' | 'password_reset';
    error?: string;
  };
  if (!resp.ok || !data.valid || !data.token || !data.email) {
    throw new Error(
      data.error || 'That verification code is invalid or expired. Please check your email and try again.'
    );
  }
  return {
    valid: true,
    token: data.token,
    email: data.email,
    displayName: data.displayName || data.email.split('@')[0],
    purpose: data.purpose || params.purpose,
  };
}

/**
 * Step 2 of New Client Registration:
 * Completes email ownership verification from the system email link and sets
 * the user's chosen password (must be entered twice and match).
 */
export async function completeNewClientRegistrationWithPassword(params: {
  email: string;
  displayName?: string;
  password: string;
  confirmPassword: string;
  serverToken?: string;
  firebaseEmailLinkUrl?: string;
}): Promise<{
  user: User;
  accessTier: UserAccessTier;
  message: string;
  freeTrialGrantedAt?: number;
  freeTrialExpiresAt?: number;
}> {
  const email = params.email.trim().toLowerCase();
  const displayName = (params.displayName || '').trim() || email.split('@')[0] || 'Collett PT Member';

  if (params.password.length < MIN_AUTH_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_AUTH_PASSWORD_LENGTH} characters long.`);
  }
  if (params.password !== params.confirmPassword) {
    throw new Error('Passwords do not match. Please enter your desired password twice accurately.');
  }

  // Path A: Firebase Email Link completion
  if (params.firebaseEmailLinkUrl) {
    if (!isValidEmailAddress(email)) {
      throw new Error('Please confirm the email address you used to register.');
    }
    const cred = await signInWithEmailLink(auth, email, params.firebaseEmailLinkUrl);
    try {
      await updateProfile(cred.user, { displayName });
    } catch {
      // ignore profile update issue
    }
    await updatePassword(cred.user, params.password);
    try {
      window.sessionStorage.removeItem(PENDING_REGISTRATION_EMAIL_SESSION_KEY);
    } catch {
      // ignore
    }
    const tier: UserAccessTier =
      email === ADMIN_EMAIL.toLowerCase()
        ? 'admin'
        : email === 'paid.member@collettpt.co.uk'
          ? 'paid'
          : 'free';

    const now = Date.now();
    const freeTrialGrantedAt = tier === 'free' ? now : undefined;
    const freeTrialExpiresAt =
      tier === 'free' ? now + STANDARD_SIGNUP_FREE_TRIAL_MS : undefined;

    clearAdminDeletedUserOnReregistration(cred.user.uid, email);
    upsertDirectoryAccount({
      uid: cred.user.uid,
      email,
      displayName,
      emailVerified: true,
      accessTier: tier,
      freeTrialGrantedAt,
      freeTrialExpiresAt,
    });
    setRegisteredUserCookie(email, displayName);
    setActiveVerifiedEmailSession(null, null);

    return {
      user: cred.user,
      accessTier: tier,
      freeTrialGrantedAt,
      freeTrialExpiresAt,
      message:
        tier === 'free'
          ? `Welcome ${displayName}! Your password is set and you now have 7 days of free access to the AI Meal Scanner and AI Meal Planner.`
          : `Email verified and password set for ${email}. Welcome to JSC Personal Training!`,
    };
  }

  // Path B: Server-dispatched single-use registration token completion
  if (params.serverToken) {
    const resp = await fetch('/api/auth/register-complete', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        token: params.serverToken,
        password: params.password,
        confirmPassword: params.confirmPassword,
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      token?: string;
      message?: string;
      user?: {
        uid: string;
        email: string;
        displayName: string;
        emailVerified: boolean;
        accessTier: UserAccessTier;
        freeTrialGrantedAt?: number;
        freeTrialExpiresAt?: number;
      };
    };
    if (!resp.ok || !data.user || !data.token) {
      throw new Error(
        data.error || 'Could not complete registration. Your link may have expired.'
      );
    }

    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // ignore
      }
    }

    clearAdminDeletedUserOnReregistration(data.user.uid, data.user.email);
    upsertDirectoryAccount(data.user);
    setRegisteredUserCookie(data.user.email, data.user.displayName);
    setActiveVerifiedEmailSession(data.user, data.token);

    return {
      user: createSyntheticFirebaseUser(
        data.user.uid,
        data.user.email,
        data.user.displayName,
        true
      ),
      accessTier: data.user.accessTier,
      freeTrialGrantedAt: data.user.freeTrialGrantedAt,
      freeTrialExpiresAt: data.user.freeTrialExpiresAt,
      message:
        data.message ||
        (data.user.accessTier === 'free'
          ? `Welcome ${data.user.displayName}! Your password is set and you now have 7 days of free access to the AI Meal Scanner and AI Meal Planner.`
          : `Email verified and password set for ${data.user.email}. You are now logged in!`),
    };
  }

  throw new Error('Missing email verification link. Please open the link sent to your inbox.');
}

/**
 * Forgot My Password Step 1:
 * Clarifies the user's email address and dispatches a system password reset email
 * (via Firebase Auth sendPasswordResetEmail and/or server SMTP/Resend).
 */
export async function requestForgotPasswordEmail(
  emailRaw: string
): Promise<ForgotPasswordEmailResult> {
  const email = emailRaw.trim().toLowerCase();
  if (!isValidEmailAddress(email)) {
    throw new Error('Please enter a valid email address.');
  }

  let serverEmailSent = false;
  let firebaseEmailSent = false;
  let serverSenderEmail: string | undefined;

  // 1. Request server-side reset email from jsc.pt.performance@gmail.com or Admin Panel synced Google account (returns neutral anti-enumeration response)
  try {
    const resp = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (resp.ok) {
      const data = (await resp.json().catch(() => ({}))) as {
        deliveredViaServer?: boolean;
        senderEmail?: string;
      };
      serverEmailSent = Boolean(data.deliveredViaServer);
      serverSenderEmail = data.senderEmail || ADMIN_EMAIL;
    }
  } catch {
    serverEmailSent = false;
  }

  // 2. Only fall back to Firebase native password reset email if server sender did not dispatch
  if (!serverEmailSent) {
    try {
      const continueUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}/?authAction=password-reset-done`
          : undefined;
      await sendPasswordResetEmail(
        auth,
        email,
        continueUrl ? { url: continueUrl } : undefined
      );
      firebaseEmailSent = true;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      // Keep neutral when user-not-found (prevent email enumeration), only mark not configured on operation-not-allowed
      if (code === 'auth/user-not-found') {
        firebaseEmailSent = true;
      } else {
        firebaseEmailSent = false;
      }
    }
  }

  const emailSent = serverEmailSent || firebaseEmailSent;
  return {
    email,
    emailSent,
    firebaseEmailSent,
    serverEmailSent,
    senderEmail: serverSenderEmail,
    needsEmailProviderSetup: !emailSent,
    message: serverEmailSent
      ? `If an account exists for ${email}, we have sent a password reset email from ${serverSenderEmail || ADMIN_EMAIL}. Please check your inbox and spam folder to reset your password.`
      : firebaseEmailSent
        ? `If an account exists for ${email}, we have sent a password reset email. Please check your inbox and spam folder to reset your password.`
        : `Password reset requested for ${email}, but automated email delivery is not connected yet. Connect ${ADMIN_EMAIL} in the Admin Panel's Gmail section and activate Automated Registration Emails, or add GMAIL_APP_PASSWORD in your hosting Environment Variables / Secrets.`,
  };
}

export async function verifyPasswordResetEmailLink(params: {
  serverToken?: string;
  firebaseOobCode?: string;
}): Promise<{ valid: boolean; email: string }> {
  if (params.firebaseOobCode) {
    const email = await verifyPasswordResetCode(auth, params.firebaseOobCode);
    return { valid: true, email };
  }
  if (params.serverToken) {
    const resp = await fetch(
      `/api/auth/verify-token?purpose=password_reset&token=${encodeURIComponent(
        params.serverToken
      )}`
    );
    const data = (await resp.json().catch(() => ({}))) as {
      valid?: boolean;
      email?: string;
      error?: string;
    };
    if (!resp.ok || !data.valid || !data.email) {
      throw new Error(
        data.error ||
          'This password reset link is invalid or has expired. Please request a new reset email.'
      );
    }
    return { valid: true, email: data.email };
  }
  throw new Error('Invalid password reset link.');
}

/**
 * Forgot My Password Step 2:
 * Confirms the reset token and sets the new password (must be entered twice and match).
 */
export async function completePasswordResetWithNewPassword(params: {
  password: string;
  confirmPassword: string;
  serverToken?: string;
  firebaseOobCode?: string;
}): Promise<{ email?: string; message: string }> {
  if (params.password.length < MIN_AUTH_PASSWORD_LENGTH) {
    throw new Error(`New password must be at least ${MIN_AUTH_PASSWORD_LENGTH} characters long.`);
  }
  if (params.password !== params.confirmPassword) {
    throw new Error('Passwords do not match. Please enter your new password twice accurately.');
  }

  if (params.firebaseOobCode) {
    const email = await verifyPasswordResetCode(auth, params.firebaseOobCode);
    await confirmPasswordReset(auth, params.firebaseOobCode, params.password);
    return {
      email,
      message: `Password reset complete for ${email}. You can now sign in with your email address and new password.`,
    };
  }

  if (params.serverToken) {
    const resp = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: params.serverToken,
        password: params.password,
        confirmPassword: params.confirmPassword,
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      email?: string;
      message?: string;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || 'Could not reset password. Your link may have expired.');
    }
    return {
      email: data.email,
      message:
        data.message ||
        'Your password has been updated. You can now sign in with your email address and new password.',
    };
  }

  throw new Error('Invalid or missing password reset link.');
}

/**
 * Restores an active server-verified email/password session from the HttpOnly
 * session cookie on page reload so users stay signed in across refreshes.
 */
export async function restoreServerEmailSession(): Promise<User | null> {
  if (typeof window === 'undefined') return null;
  try {
    const resp = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'include',
    });
    if (!resp.ok) return null;
    const data = (await resp.json().catch(() => ({}))) as {
      authenticated?: boolean;
      token?: string;
      user?: {
        uid: string;
        email: string;
        displayName: string;
        emailVerified: boolean;
        accessTier: UserAccessTier;
        freeTrialGrantedAt?: number;
        freeTrialExpiresAt?: number;
      };
    };
    if (!data.authenticated || !data.user) return null;
    upsertDirectoryAccount(data.user);
    setActiveVerifiedEmailSession(data.user, data.token || null);
    return createSyntheticFirebaseUser(
      data.user.uid,
      data.user.email,
      data.user.displayName,
      true
    );
  } catch {
    return null;
  }
}

export interface AuthRequestError extends Error {
  code?: string;
}

function createAuthRequestError(message: string, code?: string): AuthRequestError {
  const err = new Error(message) as AuthRequestError;
  if (code) err.code = code;
  return err;
}

/**
 * One-time initial password activation ONLY when a core account (Trainer Admin,
 * Developer Admin, or Paid Member) has no password configured in hosting
 * Environment Variables or on the server yet.
 */
export async function claimCoreInitialPassword(params: {
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<{
  user: User;
  accessTier: UserAccessTier;
  message: string;
}> {
  const email = params.email.trim().toLowerCase();
  if (!isValidEmailAddress(email)) {
    throw new Error('Please enter a valid email address.');
  }
  if (params.password.length < MIN_AUTH_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_AUTH_PASSWORD_LENGTH} characters long.`);
  }
  if (params.password !== params.confirmPassword) {
    throw new Error('Passwords do not match. Please enter your desired password twice accurately.');
  }

  const resp = await fetch('/api/auth/claim-core-password', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify({
      email,
      password: params.password,
      confirmPassword: params.confirmPassword,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    message?: string;
    token?: string;
    user?: {
      uid: string;
      email: string;
      displayName: string;
      emailVerified: boolean;
      accessTier: UserAccessTier;
    };
  };

  if (!resp.ok || !data.user || !data.token) {
    throw new Error(
      data.error || 'Could not activate the initial password for this account. Please try again.'
    );
  }

  if (auth.currentUser) {
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
  }

  upsertDirectoryAccount(data.user);
  setRegisteredUserCookie(data.user.email, data.user.displayName);
  setActiveVerifiedEmailSession(data.user, data.token);

  return {
    user: createSyntheticFirebaseUser(
      data.user.uid,
      data.user.email,
      data.user.displayName,
      true
    ),
    accessTier: data.user.accessTier,
    message:
      data.message ||
      `Initial password activated for ${data.user.email}. You are now signed in!`,
  };
}

/**
 * Signs in a user strictly using Email Address and Password (NO usernames).
 * Verifies credentials against our server-side scrypt store (/api/auth/login) first
 * and falls back to native Firebase Auth Email/Password if enabled and present.
 */
export async function signInWithEmailAndPasswordAccount(
  emailRaw: string,
  password: string
): Promise<{
  user: User;
  accessTier: UserAccessTier;
  freeTrialGrantedAt?: number;
  freeTrialExpiresAt?: number;
}> {
  const email = emailRaw.trim().toLowerCase();
  if (!isValidEmailAddress(email)) {
    throw new Error(
      'Please enter a valid email address and password. Usernames are not supported.'
    );
  }
  if (!password) {
    throw new Error('Please enter your password.');
  }

  // 1. Verify credentials on our Express server (/api/auth/login) with scrypt
  let serverErrorMessage =
    'Incorrect email address or password. Please check your credentials or use Forgot My Password.';
  let serverErrorCode: string | undefined;
  let serverStatus = 0;

  try {
    const resp = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ email, password }),
    });
    serverStatus = resp.status;
    const data = (await resp.json().catch(() => ({}))) as {
      error?: string;
      errorCode?: string;
      code?: string;
      token?: string;
      user?: {
        uid: string;
        email: string;
        displayName: string;
        emailVerified: boolean;
        accessTier: UserAccessTier;
        freeTrialGrantedAt?: number;
        freeTrialExpiresAt?: number;
      };
    };

    if (resp.ok && data.user && data.token) {
      if (auth.currentUser) {
        try {
          await signOut(auth);
        } catch {
          // ignore
        }
      }

      upsertDirectoryAccount(data.user);
      setRegisteredUserCookie(data.user.email, data.user.displayName);
      setActiveVerifiedEmailSession(data.user, data.token);

      return {
        user: createSyntheticFirebaseUser(
          data.user.uid,
          data.user.email,
          data.user.displayName,
          true
        ),
        accessTier: data.user.accessTier,
        freeTrialGrantedAt: data.user.freeTrialGrantedAt,
        freeTrialExpiresAt: data.user.freeTrialExpiresAt,
      };
    }

    if (data.error) {
      serverErrorMessage = data.error;
    }
    if (data.errorCode || data.code) {
      serverErrorCode = data.errorCode || data.code;
    }
  } catch {
    serverErrorMessage =
      'Unable to reach the sign-in service right now. Please check your connection and try again.';
  }

  // If the server indicates unverified email OR unconfigured core password on live host, surface immediately
  if (serverStatus === 403 || serverErrorCode === 'CORE_PASSWORD_SETUP_REQUIRED') {
    throw createAuthRequestError(serverErrorMessage, serverErrorCode);
  }

  // 2. Fallback: Attempt native Firebase Auth Email & Password sign-in (if enabled on the project)
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    await reload(cred.user);
    if (!cred.user.emailVerified) {
      await signOut(auth);
      throw new Error(
        'Please complete email verification using the link sent to your inbox before signing in.'
      );
    }
    const resolvedName = cred.user.displayName || email.split('@')[0];
    const resolvedTier: UserAccessTier =
      email === ADMIN_EMAIL.toLowerCase()
        ? 'admin'
        : email === DEVELOPER_ADMIN_EMAIL.toLowerCase()
          ? 'developer'
          : email === 'paid.member@collettpt.co.uk'
            ? 'paid'
            : getActiveUserAccessTier(cred.user);

    const existingTrial = getActiveUserStandard7DayTrial(cred.user.uid, email);
    upsertDirectoryAccount({
      uid: cred.user.uid,
      email,
      displayName: resolvedName,
      emailVerified: true,
      accessTier: resolvedTier,
      freeTrialGrantedAt: existingTrial?.grantedAtMs,
      freeTrialExpiresAt: existingTrial?.expiresAtMs,
    });
    setRegisteredUserCookie(email, resolvedName);
    setActiveVerifiedEmailSession(null, null);

    return {
      user: cred.user,
      accessTier: resolvedTier,
      freeTrialGrantedAt: existingTrial?.grantedAtMs,
      freeTrialExpiresAt: existingTrial?.expiresAtMs,
    };
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      err.message.includes('complete email verification')
    ) {
      throw err;
    }
  }

  throw createAuthRequestError(serverErrorMessage, serverErrorCode);
}

export async function logOutUser() {
  const tokenToRevoke = inMemoryBearerToken;
  cachedAccessToken = null;
  notifyTokenListeners();
  setActiveVerifiedEmailSession(null, null);
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(tokenToRevoke ? { Authorization: `Bearer ${tokenToRevoke}` } : {}),
      },
    });
  } catch {
    // ignore network error on logout
  }
  return signOut(auth);
}





