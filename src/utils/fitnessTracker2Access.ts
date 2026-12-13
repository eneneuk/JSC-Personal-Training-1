import {
  auth,
  getActiveUserAccessTier,
  getActiveUserStandard7DayTrial,
  getActiveVerifiedEmailSessionUser,
  UserAccessTier,
} from '../firebase';

export function isCurrentUserAuthorizedAdmin(): boolean {
  const candidates = [auth.currentUser, getActiveVerifiedEmailSessionUser()];
  return candidates.some((u) => {
    if (!u) return false;
    const tier = getActiveUserAccessTier(u);
    return tier === 'admin' || tier === 'developer';
  });
}

function getAuthorizedAdminEmail(preferredEmail?: string): string | null {
  const candidates = [auth.currentUser, getActiveVerifiedEmailSessionUser()];
  const authorizedUser = candidates.find((u) => {
    if (!u) return false;
    const tier = getActiveUserAccessTier(u);
    return tier === 'admin' || tier === 'developer';
  });
  if (!authorizedUser) {
    return null;
  }
  const activeEmail = (authorizedUser.email || '').trim().toLowerCase();
  if (activeEmail) {
    return activeEmail;
  }
  const cleanPreferred = (preferredEmail || '').trim().toLowerCase();
  return cleanPreferred || null;
}

export type FitnessTracker2TrackingMode = 'unset' | 'exercise_only' | 'combined';

export type FreeAccessRequestStatus = 'pending' | 'approved' | 'revoked' | 'expired';

export interface FitnessTracker2AccessRequest {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  goalNote: string;
  requestedAtMs: number;
  status: FreeAccessRequestStatus;
  grantedAtMs?: number;
  expiresAtMs?: number;
  grantedByEmail?: string;
  preferredMode?: 'exercise_only' | 'combined';
}

export interface FitnessTracker2AccessEvaluation {
  hasAccess: boolean;
  reason:
    | 'paid_client'
    | 'paying_subscriber'
    | 'trainer_admin'
    | 'free_14_day_trial_active'
    | 'locked_unregistered'
    | 'locked_pending_request'
    | 'locked_expired_trial'
    | 'locked_revoked'
    | 'locked_standard_free';
  activeRequest?: FitnessTracker2AccessRequest;
  daysRemaining?: number;
  hoursRemaining?: number;
}

const STORAGE_KEY_FT2_REQUESTS = 'collett_ft2_14day_access_requests_v1';
const STORAGE_KEY_FT2_MODE = 'collett_ft2_tracking_mode_v1';
export const FT2_ACCESS_UPDATED_EVENT = 'collett-ft2-access-updated';
export const FREE_TRIAL_DAYS = 7;
export const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const FOURTEEN_DAYS_MS = ONE_WEEK_MS;

function buildSeededAccessRequests(): FitnessTracker2AccessRequest[] {
  return [];
}

export function loadFitnessTracker2AccessRequests(): FitnessTracker2AccessRequest[] {
  const seeded = buildSeededAccessRequests();
  if (typeof window === 'undefined') return seeded;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_FT2_REQUESTS);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY_FT2_REQUESTS, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as FitnessTracker2AccessRequest[];
    if (!Array.isArray(parsed)) {
      window.localStorage.setItem(STORAGE_KEY_FT2_REQUESTS, JSON.stringify(seeded));
      return seeded;
    }
    // Check if any approved trials have passed their 7-day window
    const now = Date.now();
    let updated = false;
    const normalized = parsed.map((req) => {
      if (req.status === 'approved' && req.expiresAtMs && now >= req.expiresAtMs) {
        updated = true;
        return { ...req, status: 'expired' as const };
      }
      return req;
    });
    if (updated) {
      window.localStorage.setItem(STORAGE_KEY_FT2_REQUESTS, JSON.stringify(normalized));
    }
    return normalized;
  } catch {
    return seeded;
  }
}

export function saveFitnessTracker2AccessRequests(
  requests: FitnessTracker2AccessRequest[]
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY_FT2_REQUESTS, JSON.stringify(requests));
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(FT2_ACCESS_UPDATED_EVENT));
}

function isEmailVerifiedRegisteredAccount(
  email?: string | null,
  uid?: string | null
): boolean {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanUid = (uid || '').trim();
  const candidates = [auth.currentUser, getActiveVerifiedEmailSessionUser()];
  for (const candidate of candidates) {
    if (!candidate || !candidate.emailVerified) continue;
    const candEmail = (candidate.email || '').trim().toLowerCase();
    const candUid = (candidate.uid || '').trim();
    if (
      (cleanEmail && candEmail && candEmail === cleanEmail) ||
      (cleanUid &&
        cleanUid !== 'collett_free_user_uid' &&
        cleanUid !== 'client_personal_log' &&
        candUid === cleanUid)
    ) {
      return true;
    }
  }
  if (getActiveUserStandard7DayTrial(cleanUid || null, cleanEmail || null) !== null) {
    return true;
  }
  return false;
}

export function submitFreeVisitor14DayAccessRequest(params: {
  uid: string;
  email: string;
  displayName: string;
  goalNote: string;
  preferredMode?: 'exercise_only' | 'combined';
  emailConfirmed?: boolean;
}): FitnessTracker2AccessRequest {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.displayName.trim() || cleanEmail.split('@')[0] || 'Registered Visitor';
  const cleanGoal =
    params.goalNote.trim() ||
    'Requesting access for a Free 1-Week Trial to Fitness Tracker & AI Nutrition tools.';

  const list = loadFitnessTracker2AccessRequests();
  const existingIdx = list.findIndex(
    (r) =>
      r.email.toLowerCase() === cleanEmail ||
      (params.uid && r.uid === params.uid && params.uid !== 'collett_free_user_uid')
  );

  const now = Date.now();
  const existing = existingIdx >= 0 ? list[existingIdx] : undefined;
  const shouldAutoApprove =
    Boolean(params.emailConfirmed) ||
    isEmailVerifiedRegisteredAccount(cleanEmail, params.uid);

  let nextStatus: FreeAccessRequestStatus = 'pending';
  let nextGrantedAtMs: number | undefined = existing?.grantedAtMs;
  let nextExpiresAtMs: number | undefined = existing?.expiresAtMs;
  let nextGrantedByEmail: string | undefined = existing?.grantedByEmail;

  if (existing?.status === 'revoked') {
    nextStatus = 'revoked';
  } else if (existing?.status === 'approved' && existing.expiresAtMs && existing.expiresAtMs > now) {
    nextStatus = 'approved';
  } else if (existing?.status === 'expired') {
    nextStatus = 'expired';
  } else if (shouldAutoApprove) {
    nextStatus = 'approved';
    nextGrantedAtMs = existing?.grantedAtMs || now;
    nextExpiresAtMs =
      existing?.expiresAtMs && existing.expiresAtMs > now
        ? existing.expiresAtMs
        : now + ONE_WEEK_MS;
    nextGrantedByEmail = existing?.grantedByEmail || 'Auto-Approved on Email Confirmation';
  }

  const record: FitnessTracker2AccessRequest =
    existingIdx >= 0 && existing
      ? {
          ...existing,
          uid: params.uid || existing.uid,
          email: cleanEmail,
          displayName: cleanName,
          goalNote: cleanGoal,
          requestedAtMs: existing.requestedAtMs || now,
          status: nextStatus,
          ...(typeof nextGrantedAtMs === 'number' ? { grantedAtMs: nextGrantedAtMs } : {}),
          ...(typeof nextExpiresAtMs === 'number' ? { expiresAtMs: nextExpiresAtMs } : {}),
          ...(nextGrantedByEmail ? { grantedByEmail: nextGrantedByEmail } : {}),
          preferredMode: params.preferredMode || existing.preferredMode || 'combined',
        }
      : {
          id: `ft2_req_${now}_${Math.random().toString(36).slice(2, 7)}`,
          uid: params.uid || `free_vis_${now}`,
          email: cleanEmail,
          displayName: cleanName,
          goalNote: cleanGoal,
          requestedAtMs: now,
          status: nextStatus,
          ...(typeof nextGrantedAtMs === 'number' ? { grantedAtMs: nextGrantedAtMs } : {}),
          ...(typeof nextExpiresAtMs === 'number' ? { expiresAtMs: nextExpiresAtMs } : {}),
          ...(nextGrantedByEmail ? { grantedByEmail: nextGrantedByEmail } : {}),
          preferredMode: params.preferredMode || 'combined',
        };

  if (existingIdx >= 0) {
    list[existingIdx] = record;
  } else {
    list.unshift(record);
  }
  saveFitnessTracker2AccessRequests(list);
  return record;
}

/**
 * Automatically approves any pending 7-Day Free Access Request (or grants the standard
 * 7-day free trial) the moment a user registers and confirms their email address.
 */
export function autoApprove7DayAccessOnEmailConfirmed(params: {
  uid?: string;
  email: string;
  displayName?: string;
  grantedAtMs?: number;
  expiresAtMs?: number;
}): FitnessTracker2AccessRequest | null {
  return ensureStandardSignup7DayTrialRecord({
    uid: params.uid || `verified_${Date.now()}`,
    email: params.email,
    displayName: params.displayName || params.email.split('@')[0] || 'New Member',
    grantedAtMs: params.grantedAtMs,
    expiresAtMs: params.expiresAtMs,
  });
}

/**
 * Syncs the standard automatic 7-day free access granted to new users on signup
 * for AI Meal Scanner & AI Meal Planner. Never overrides an Admin 'revoked' status
 * and honors server-authoritative timestamps when provided.
 */
export function ensureStandardSignup7DayTrialRecord(params: {
  uid: string;
  email: string;
  displayName: string;
  grantedAtMs?: number;
  expiresAtMs?: number;
}): FitnessTracker2AccessRequest | null {
  const cleanEmail = (params.email || '').trim().toLowerCase();
  if (!cleanEmail || cleanEmail === 'free.user@collettpt.co.uk') return null;
  const cleanUid = (params.uid || '').trim() || `user_${Date.now()}`;
  const cleanName = (params.displayName || '').trim() || cleanEmail.split('@')[0] || 'New Member';

  const now = Date.now();
  const list = loadFitnessTracker2AccessRequests();
  const idx = list.findIndex(
    (r) =>
      r.email.toLowerCase() === cleanEmail ||
      (cleanUid && cleanUid !== 'collett_free_user_uid' && r.uid === cleanUid)
  );

  if (idx >= 0) {
    const existing = list[idx];
    // Respect explicit Admin revocation
    if (existing.status === 'revoked') {
      return existing;
    }
    // If server provides authoritative timestamps, sync them cleanly
    if (typeof params.expiresAtMs === 'number') {
      const grantedAt =
        typeof params.grantedAtMs === 'number'
          ? params.grantedAtMs
          : params.expiresAtMs - ONE_WEEK_MS;
      const nextStatus: FreeAccessRequestStatus =
        params.expiresAtMs > now ? 'approved' : 'expired';
      // Keep an Admin-extended approval if it expires later than the standard signup trial
      if (
        existing.status === 'approved' &&
        typeof existing.expiresAtMs === 'number' &&
        existing.expiresAtMs >= params.expiresAtMs
      ) {
        return existing;
      }
      const updated: FitnessTracker2AccessRequest = {
        ...existing,
        uid: cleanUid,
        email: cleanEmail,
        displayName: cleanName,
        status: nextStatus,
        grantedAtMs: grantedAt,
        expiresAtMs: params.expiresAtMs,
        grantedByEmail: existing.grantedByEmail || 'Standard 7-Day Signup Access',
      };
      list[idx] = updated;
      saveFitnessTracker2AccessRequests(list);
      return updated;
    }
    // If already approved or expired locally with no server override, do not reset/extend
    if (existing.status === 'approved' || existing.status === 'expired') {
      return existing;
    }
    // Upgrade pending request to auto-approved 7-day trial upon email confirmation / signup
    const updated: FitnessTracker2AccessRequest = {
      ...existing,
      uid: cleanUid,
      email: cleanEmail,
      displayName: cleanName,
      status: 'approved',
      grantedAtMs: now,
      expiresAtMs: now + ONE_WEEK_MS,
      grantedByEmail: 'Auto-Approved on Email Confirmation',
    };
    list[idx] = updated;
    saveFitnessTracker2AccessRequests(list);
    return updated;
  }

  const grantedAtMs = typeof params.grantedAtMs === 'number' ? params.grantedAtMs : now;
  const expiresAtMs =
    typeof params.expiresAtMs === 'number' ? params.expiresAtMs : grantedAtMs + ONE_WEEK_MS;
  const status: FreeAccessRequestStatus = expiresAtMs > now ? 'approved' : 'expired';
  const created: FitnessTracker2AccessRequest = {
    id: `ft2_auto7d_${grantedAtMs}_${Math.random().toString(36).slice(2, 6)}`,
    uid: cleanUid,
    email: cleanEmail,
    displayName: cleanName,
    goalNote:
      'Automatic 7-day free access to AI Meal Scanner & AI Meal Planner approved on email confirmation.',
    requestedAtMs: grantedAtMs,
    status,
    grantedAtMs,
    expiresAtMs,
    grantedByEmail: 'Auto-Approved on Email Confirmation',
    preferredMode: 'combined',
  };
  list.unshift(created);
  saveFitnessTracker2AccessRequests(list);
  return created;
}

export function adminGrant14DayFreeAccess(
  targetIdOrEmail: string,
  adminEmail?: string,
  displayNameFallback?: string
): FitnessTracker2AccessRequest[] {
  const verifiedAdminEmail = getAuthorizedAdminEmail(adminEmail);
  if (!verifiedAdminEmail) {
    return loadFitnessTracker2AccessRequests();
  }

  const key = targetIdOrEmail.trim().toLowerCase();
  const list = loadFitnessTracker2AccessRequests();
  const now = Date.now();
  const expiresAtMs = now + FOURTEEN_DAYS_MS;

  const idx = list.findIndex(
    (r) => r.id.toLowerCase() === key || r.email.toLowerCase() === key || r.uid.toLowerCase() === key
  );

  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      status: 'approved',
      grantedAtMs: now,
      expiresAtMs,
      grantedByEmail: verifiedAdminEmail,
    };
  } else if (key.includes('@')) {
    list.unshift({
      id: `ft2_req_${now}`,
      uid: `free_vis_${now}`,
      email: key,
      displayName: displayNameFallback?.trim() || key.split('@')[0] || 'Registered Free Visitor',
      goalNote: 'Granted Free 1-Week Trial access by Trainer Admin.',
      requestedAtMs: now,
      status: 'approved',
      grantedAtMs: now,
      expiresAtMs,
      grantedByEmail: verifiedAdminEmail,
      preferredMode: 'combined',
    });
  }

  saveFitnessTracker2AccessRequests(list);
  return list;
}

export function adminRevoke14DayFreeAccess(
  targetIdOrEmail: string
): FitnessTracker2AccessRequest[] {
  if (!isCurrentUserAuthorizedAdmin()) {
    return loadFitnessTracker2AccessRequests();
  }

  const key = targetIdOrEmail.trim().toLowerCase();
  const list = loadFitnessTracker2AccessRequests();
  const next = list.map((r) => {
    if (
      r.id.toLowerCase() === key ||
      r.email.toLowerCase() === key ||
      r.uid.toLowerCase() === key
    ) {
      return {
        ...r,
        status: 'revoked' as const,
      };
    }
    return r;
  });
  saveFitnessTracker2AccessRequests(next);
  return next;
}

export function evaluateUserFitnessTracker2Access(params: {
  uid?: string | null;
  email?: string | null;
  accessTier: UserAccessTier;
  cookieRecognisedEmail?: string | null;
}): FitnessTracker2AccessEvaluation {
  if (params.accessTier === 'admin' || params.accessTier === 'developer') {
    return {
      hasAccess: true,
      reason: 'trainer_admin',
    };
  }

  if (params.accessTier === 'paid') {
    return {
      hasAccess: true,
      reason: 'paid_client',
    };
  }

  if (params.accessTier === 'paying_user') {
    return {
      hasAccess: true,
      reason: 'paying_subscriber',
    };
  }

  const emailToCheck = (
    params.email ||
    params.cookieRecognisedEmail ||
    ''
  )
    .trim()
    .toLowerCase();

  const hasRegisteredIdentity =
    (Boolean(emailToCheck) && emailToCheck !== 'free.user@collettpt.co.uk') ||
    (Boolean(params.uid) &&
      params.uid !== 'collett_free_user_uid' &&
      params.uid !== 'client_personal_log');

  if (!hasRegisteredIdentity) {
    return {
      hasAccess: false,
      reason: 'locked_unregistered',
    };
  }

  const requests = loadFitnessTracker2AccessRequests();
  const matched = requests.find(
    (r) =>
      (emailToCheck && r.email.toLowerCase() === emailToCheck) ||
      (params.uid &&
        params.uid !== 'collett_free_user_uid' &&
        r.uid === params.uid)
  );

  const now = Date.now();
  const standardSignupTrial = getActiveUserStandard7DayTrial(params.uid, emailToCheck);

  if (matched) {
    if (matched.status === 'revoked') {
      return {
        hasAccess: false,
        reason: 'locked_revoked',
        activeRequest: matched,
      };
    }

    const effectiveExpiresAt = Math.max(
      matched.status === 'approved' && typeof matched.expiresAtMs === 'number'
        ? matched.expiresAtMs
        : 0,
      standardSignupTrial?.expiresAtMs || 0
    );

    if (effectiveExpiresAt > now) {
      const remainingMs = effectiveExpiresAt - now;
      const daysRemaining = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
      const hoursRemaining = Math.floor(
        (remainingMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000)
      );
      return {
        hasAccess: true,
        reason: 'free_14_day_trial_active',
        activeRequest: {
          ...matched,
          status: 'approved',
          grantedAtMs: matched.grantedAtMs || standardSignupTrial?.grantedAtMs,
          expiresAtMs: effectiveExpiresAt,
        },
        daysRemaining,
        hoursRemaining,
      };
    }

    if (matched.status === 'pending') {
      // Automatically approve any pending 7-day request once the user's email is confirmed
      if (isEmailVerifiedRegisteredAccount(emailToCheck, params.uid)) {
        const autoApproved = autoApprove7DayAccessOnEmailConfirmed({
          uid: params.uid || matched.uid,
          email: emailToCheck || matched.email,
          displayName: matched.displayName,
        });
        if (autoApproved && autoApproved.status === 'approved' && autoApproved.expiresAtMs && autoApproved.expiresAtMs > now) {
          const remainingMs = autoApproved.expiresAtMs - now;
          return {
            hasAccess: true,
            reason: 'free_14_day_trial_active',
            activeRequest: autoApproved,
            daysRemaining: Math.floor(remainingMs / (24 * 60 * 60 * 1000)),
            hoursRemaining: Math.floor(
              (remainingMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000)
            ),
          };
        }
      }
      return {
        hasAccess: false,
        reason: 'locked_pending_request',
        activeRequest: matched,
      };
    }

    return {
      hasAccess: false,
      reason: 'locked_expired_trial',
      activeRequest: matched,
    };
  }

  if (standardSignupTrial) {
    const synthesizedRequest: FitnessTracker2AccessRequest = {
      id: `ft2_auto7d_${standardSignupTrial.grantedAtMs}`,
      uid: params.uid || `user_${standardSignupTrial.grantedAtMs}`,
      email: emailToCheck,
      displayName: emailToCheck.split('@')[0] || 'New Member',
      goalNote: 'Automatic 7-day free access to AI Meal Scanner & AI Meal Planner granted on signup.',
      requestedAtMs: standardSignupTrial.grantedAtMs,
      status: standardSignupTrial.expiresAtMs > now ? 'approved' : 'expired',
      grantedAtMs: standardSignupTrial.grantedAtMs,
      expiresAtMs: standardSignupTrial.expiresAtMs,
      grantedByEmail: 'Standard 7-Day Signup Access',
      preferredMode: 'combined',
    };

    if (standardSignupTrial.expiresAtMs > now) {
      const remainingMs = standardSignupTrial.expiresAtMs - now;
      const daysRemaining = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
      const hoursRemaining = Math.floor(
        (remainingMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000)
      );
      return {
        hasAccess: true,
        reason: 'free_14_day_trial_active',
        activeRequest: synthesizedRequest,
        daysRemaining,
        hoursRemaining,
      };
    }

    return {
      hasAccess: false,
      reason: 'locked_expired_trial',
      activeRequest: synthesizedRequest,
    };
  }

  return {
    hasAccess: false,
    reason: 'locked_standard_free',
  };
}

export function loadSavedFitnessTracker2Mode(): FitnessTracker2TrackingMode {
  if (typeof window === 'undefined') return 'unset';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY_FT2_MODE);
    if (saved === 'exercise_only' || saved === 'combined' || saved === 'unset') {
      return saved;
    }
    return 'unset';
  } catch {
    return 'unset';
  }
}

export function saveFitnessTracker2Mode(mode: FitnessTracker2TrackingMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY_FT2_MODE, mode);
  } catch {
    // ignore
  }
}

// ============================================================================
// FAT BASTARD DETECTED (CONFIGURABLE KCAL ALERT) — ADMIN PERMISSION GATE
// Turned OFF by default for ALL users unless explicitly allowed by Admin
// Default single-meal threshold is 900 kcal, configurable by Admin
// ============================================================================

export const DEFAULT_FAT_BASTARD_CALORIE_THRESHOLD = 900;

export interface FatBastardFeaturePermissions {
  globalEnabledForAllUsers: boolean;
  allowedByKey: Record<string, boolean>;
  calorieThresholdKcal: number;
}

const STORAGE_KEY_FAT_BASTARD_PERMISSIONS = 'collett_fat_bastard_allowed_users_v1';

const DEFAULT_FAT_BASTARD_PERMISSIONS: FatBastardFeaturePermissions = {
  globalEnabledForAllUsers: false,
  allowedByKey: {},
  calorieThresholdKcal: DEFAULT_FAT_BASTARD_CALORIE_THRESHOLD,
};

export function loadFatBastardFeaturePermissions(): FatBastardFeaturePermissions {
  if (typeof window === 'undefined') return DEFAULT_FAT_BASTARD_PERMISSIONS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_FAT_BASTARD_PERMISSIONS);
    if (!raw) return DEFAULT_FAT_BASTARD_PERMISSIONS;
    const parsed = JSON.parse(raw) as Partial<FatBastardFeaturePermissions>;
    const rawThreshold = Number(parsed?.calorieThresholdKcal);
    const validThreshold =
      Number.isFinite(rawThreshold) && rawThreshold >= 300
        ? Math.round(rawThreshold)
        : DEFAULT_FAT_BASTARD_CALORIE_THRESHOLD;
    return {
      globalEnabledForAllUsers: Boolean(parsed?.globalEnabledForAllUsers),
      allowedByKey:
        parsed?.allowedByKey && typeof parsed.allowedByKey === 'object'
          ? parsed.allowedByKey
          : {},
      calorieThresholdKcal: validThreshold,
    };
  } catch {
    return DEFAULT_FAT_BASTARD_PERMISSIONS;
  }
}

export function saveFatBastardFeaturePermissions(
  perms: FatBastardFeaturePermissions
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY_FAT_BASTARD_PERMISSIONS, JSON.stringify(perms));
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(FT2_ACCESS_UPDATED_EVENT));
}

export function getFatBastardCalorieThreshold(): number {
  return loadFatBastardFeaturePermissions().calorieThresholdKcal || DEFAULT_FAT_BASTARD_CALORIE_THRESHOLD;
}

export function setFatBastardCalorieThreshold(
  calorieThresholdKcal: number
): FatBastardFeaturePermissions {
  const current = loadFatBastardFeaturePermissions();
  const sanitized = Math.max(
    300,
    Math.round(Number(calorieThresholdKcal) || DEFAULT_FAT_BASTARD_CALORIE_THRESHOLD)
  );
  const next: FatBastardFeaturePermissions = {
    ...current,
    calorieThresholdKcal: sanitized,
  };
  saveFatBastardFeaturePermissions(next);
  return next;
}

export function isFatBastardFeatureAllowedForUser(params: {
  uid?: string | null;
  email?: string | null;
  cookieRecognisedEmail?: string | null;
}): boolean {
  const perms = loadFatBastardFeaturePermissions();
  if (perms.globalEnabledForAllUsers) {
    return true;
  }
  const uidKey = (params.uid || '').trim().toLowerCase();
  const emailKey = (params.email || '').trim().toLowerCase();
  const cookieEmailKey = (params.cookieRecognisedEmail || '').trim().toLowerCase();

  // If the user has an explicit false entry, respect it; otherwise check for explicit true
  if (emailKey && emailKey in perms.allowedByKey) {
    return Boolean(perms.allowedByKey[emailKey]);
  }
  if (uidKey && uidKey in perms.allowedByKey) {
    return Boolean(perms.allowedByKey[uidKey]);
  }
  if (cookieEmailKey && cookieEmailKey in perms.allowedByKey) {
    return Boolean(perms.allowedByKey[cookieEmailKey]);
  }
  // Turned OFF by default for all users
  return false;
}

export function setFatBastardAllowedForUser(params: {
  uid?: string;
  email?: string;
  allowed: boolean;
}): FatBastardFeaturePermissions {
  const current = loadFatBastardFeaturePermissions();
  const nextAllowedByKey = { ...current.allowedByKey };
  const uidKey = (params.uid || '').trim().toLowerCase();
  const emailKey = (params.email || '').trim().toLowerCase();

  if (uidKey) {
    nextAllowedByKey[uidKey] = params.allowed;
  }
  if (emailKey) {
    nextAllowedByKey[emailKey] = params.allowed;
  }

  const next: FatBastardFeaturePermissions = {
    ...current,
    allowedByKey: nextAllowedByKey,
  };
  saveFatBastardFeaturePermissions(next);
  return next;
}

export function setGlobalFatBastardAllowedForAllUsers(
  allowed: boolean
): FatBastardFeaturePermissions {
  const current = loadFatBastardFeaturePermissions();
  const nextAllowedByKey: Record<string, boolean> = {};
  if (allowed) {
    Object.keys(current.allowedByKey).forEach((k) => {
      nextAllowedByKey[k] = true;
    });
  }
  const next: FatBastardFeaturePermissions = {
    ...current,
    globalEnabledForAllUsers: allowed,
    allowedByKey: nextAllowedByKey,
  };
  saveFatBastardFeaturePermissions(next);
  return next;
}


