import fs from 'fs';
import path from 'path';
import type { Request } from 'express';

export const DAILY_MEAL_TRACKER_LIMIT = 10;
export const UNREGISTERED_VISITOR_MEAL_TRACKER_LIMIT = 3;
export const UNREGISTERED_VISITOR_MEAL_PLANNER_LIMIT = 3;
export const FREE_TRIAL_DAILY_MEAL_TRACKER_LIMIT = 3;
export const PLANNER_FIRST_TWO_WEEKS_LIMIT = 6;
export const PLANNER_FIRST_MONTH_EXTRA = 4;
export const PLANNER_MONTHLY_LIMIT = 6;
export const PLANNER_REMINDER_AFTER = 4;
export const FREE_TRIAL_MEAL_PLANNER_MAX_LIMIT = 6;
export const FREE_TRIAL_MEAL_SWAPS_MAX_LIMIT = 20;
export const INDIVIDUAL_MEAL_REGEN_MONTHLY_LIMIT = 20;
export const INDIVIDUAL_MEAL_REGEN_REMINDER_AFTER = 15;

const DAY_MS = 24 * 60 * 60 * 1000;
const TWO_WEEKS_MS = 14 * DAY_MS;
const MONTH_MS = 30 * DAY_MS;

const rawQuotaDataDir = (process.env.FAIR_USAGE_DATA_DIR || process.env.DATA_DIR || '')
  .trim()
  .replace(/^['"]+|['"]+$/g, '')
  .trim();
const QUOTA_DATA_DIR = rawQuotaDataDir
  ? path.resolve(process.cwd(), rawQuotaDataDir)
  : path.join(process.cwd(), 'data');
const QUOTA_DATA_FILE = path.join(QUOTA_DATA_DIR, 'fair-usage-quotas.json');

export type QuotaPlanTier =
  | 'unregistered_visitor'
  | 'free_14_day_trial'
  | 'free_trial'
  | 'standard'
  | 'unlimited';

export type FairUsageBucket = 'aiMealTracker' | 'mealPlanner' | 'individualMealRegen';

export type FairUsageSeverity = 'none' | 'info' | 'warning' | 'blocked';

export interface FairUsageUserRecord {
  userKey: string;
  planTier?: QuotaPlanTier;
  firstSeenAtMs?: number;
  dailyDateUk: string;
  dailyTrackerUses: number;
  trackerTotalUses?: number;
  plannerFirstUsedAtMs: number | null;
  plannerCycleStartMs: number | null;
  plannerCycleCount: number;
  plannerTotalUses?: number;
  plannerFirstTwoWeeksCount: number;
  plannerBonusUnlockedInCycle0: boolean;
  swapCycleStartMs: number | null;
  swapCycleCount: number;
  trackerCapsReached?: number;
  plannerCapsReached?: number;
  swapCapsReached?: number;
  trackerBlockedAttempts?: number;
  plannerBlockedAttempts?: number;
  swapBlockedAttempts?: number;
  lastLimitHitAtMs?: number | null;
  lastLimitHitBucket?: FairUsageBucket | null;
  updatedAtMs: number;
}

export interface FairUsageSnapshot {
  userKey: string;
  planTier: QuotaPlanTier;
  isFreeTrial: boolean;
  firstSeenAtIso: string | null;
  checkedAtIso: string;
  aiMealTracker: {
    dateUk: string;
    usedToday: number;
    limitPerDay: number;
    remainingToday: number;
    allowed: boolean;
    reminderActive: boolean;
    severity: FairUsageSeverity;
    policyNotice: string | null;
    blockedMessage: string;
  };
  mealPlanner: {
    isFirstMonthCycle: boolean;
    inFirstTwoWeeks: boolean;
    firstTwoWeeksUsed: number;
    bonusExtraUnlocked: boolean;
    usedThisMonth: number;
    effectiveMonthlyLimit: number;
    remainingThisMonth: number;
    resetDateUk: string;
    resetAtIso: string;
    allowed: boolean;
    reminderActive: boolean;
    severity: FairUsageSeverity;
    policyNotice: string | null;
    blockedMessage: string;
  };
  individualMealRegen: {
    usedThisMonth: number;
    limitPerMonth: number;
    remainingThisMonth: number;
    resetDateUk: string;
    resetAtIso: string;
    allowed: boolean;
    reminderActive: boolean;
    severity: FairUsageSeverity;
    policyNotice: string | null;
    blockedMessage: string;
  };
  limitHits: {
    isFlagged: boolean;
    totalCapsReached: number;
    totalBlockedAttempts: number;
    totalLimitEvents: number;
    byBucket: {
      aiMealTracker: { capsReached: number; blockedAttempts: number };
      mealPlanner: { capsReached: number; blockedAttempts: number };
      individualMealRegen: { capsReached: number; blockedAttempts: number };
    };
    lastLimitHitAtIso: string | null;
    lastLimitHitBucket: FairUsageBucket | null;
  };
}

let inMemoryRecords: Record<string, FairUsageUserRecord> | null = null;

function formatUkDateIso(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/London',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

function formatUkDisplayDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

function ensureStoreLoaded(): Record<string, FairUsageUserRecord> {
  if (inMemoryRecords) return inMemoryRecords;
  try {
    if (!fs.existsSync(QUOTA_DATA_DIR)) {
      fs.mkdirSync(QUOTA_DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(QUOTA_DATA_FILE)) {
      const raw = fs.readFileSync(QUOTA_DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, FairUsageUserRecord>;
      if (parsed && typeof parsed === 'object') {
        inMemoryRecords = parsed;
        return inMemoryRecords;
      }
    }
  } catch {
    // Fallback cleanly to empty in-memory store
  }
  inMemoryRecords = {};
  return inMemoryRecords;
}

function persistStore(store: Record<string, FairUsageUserRecord>): void {
  inMemoryRecords = store;
  try {
    if (!fs.existsSync(QUOTA_DATA_DIR)) {
      fs.mkdirSync(QUOTA_DATA_DIR, { recursive: true });
    }
    const tmpFile = `${QUOTA_DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpFile, QUOTA_DATA_FILE);
  } catch {
    // Non-fatal if filesystem is temporarily read-only
  }
}

export function resolveQuotaUserKey(req: Request): string {
  const headerVal = typeof req.headers['x-jsc-user-key'] === 'string' ? req.headers['x-jsc-user-key'] : '';
  const bodyVal =
    req.body && typeof (req.body as Record<string, unknown>).quotaUserKey === 'string'
      ? String((req.body as Record<string, unknown>).quotaUserKey)
      : '';
  const queryVal = typeof req.query?.userKey === 'string' ? req.query.userKey : '';

  const candidate = (headerVal || bodyVal || queryVal).trim();
  if (candidate) {
    const clean = candidate.replace(/[^a-zA-Z0-9_@.:-]/g, '').slice(0, 128);
    if (clean && clean !== 'user:collett_free_user_uid' && clean !== 'user:client_personal_log') {
      return clean;
    }
  }

  const forwardedFor = typeof req.headers['x-forwarded-for'] === 'string'
    ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
    : '';
  const rawIp = (forwardedFor || req.ip || 'local_client').replace(/[^a-zA-Z0-9_.:-]/g, '');
  return `ip:${rawIp.slice(0, 80) || 'local_client'}`;
}

export function resolveQuotaPlanTier(req: Request): QuotaPlanTier {
  const headerVal =
    typeof req.headers['x-jsc-user-tier'] === 'string' ? req.headers['x-jsc-user-tier'] : '';
  const bodyVal =
    req.body && typeof (req.body as Record<string, unknown>).userTier === 'string'
      ? String((req.body as Record<string, unknown>).userTier)
      : '';
  const queryVal = typeof req.query?.userTier === 'string' ? req.query.userTier : '';

  const normalized = (headerVal || bodyVal || queryVal).trim().toLowerCase();
  if (
    normalized === 'unlimited' ||
    normalized === 'privileged' ||
    normalized === 'paid' ||
    normalized === 'paying_client' ||
    normalized === 'paying_user' ||
    normalized === 'admin' ||
    normalized === 'developer'
  ) {
    return 'unlimited';
  }
  if (
    normalized === 'unregistered_visitor' ||
    normalized === 'unregistered' ||
    normalized === 'visitor' ||
    normalized === 'guest'
  ) {
    return 'unregistered_visitor';
  }
  if (
    normalized === 'free_14_day_trial' ||
    normalized === 'free_trial_14d' ||
    normalized === 'free_trial'
  ) {
    return 'free_14_day_trial';
  }
  if (normalized === 'standard') {
    return 'standard';
  }
  // If generic 'free' is sent, infer unregistered vs trial from user key
  const key = resolveQuotaUserKey(req).toLowerCase();
  if (key.startsWith('visitor:') || key.startsWith('ip:')) {
    return 'unregistered_visitor';
  }
  return 'free_14_day_trial';
}

function inferDefaultPlanTierForKey(userKey: string): QuotaPlanTier {
  const lower = userKey.toLowerCase();
  if (lower.startsWith('visitor:') || lower.startsWith('ip:')) {
    return 'unregistered_visitor';
  }
  return 'free_14_day_trial';
}

function createEmptyRecord(
  userKey: string,
  nowMs: number,
  planTier?: QuotaPlanTier
): FairUsageUserRecord {
  return {
    userKey,
    planTier: planTier || inferDefaultPlanTierForKey(userKey),
    firstSeenAtMs: nowMs,
    dailyDateUk: formatUkDateIso(nowMs),
    dailyTrackerUses: 0,
    trackerTotalUses: 0,
    plannerFirstUsedAtMs: null,
    plannerCycleStartMs: null,
    plannerCycleCount: 0,
    plannerTotalUses: 0,
    plannerFirstTwoWeeksCount: 0,
    plannerBonusUnlockedInCycle0: false,
    swapCycleStartMs: null,
    swapCycleCount: 0,
    trackerCapsReached: 0,
    plannerCapsReached: 0,
    swapCapsReached: 0,
    trackerBlockedAttempts: 0,
    plannerBlockedAttempts: 0,
    swapBlockedAttempts: 0,
    lastLimitHitAtMs: null,
    lastLimitHitBucket: null,
    updatedAtMs: nowMs,
  };
}

function rollPeriodsIfNeeded(record: FairUsageUserRecord, nowMs: number): boolean {
  let mutated = false;
  const todayUk = formatUkDateIso(nowMs);
  if (record.dailyDateUk !== todayUk) {
    record.dailyDateUk = todayUk;
    record.dailyTrackerUses = 0;
    mutated = true;
  }

  const isTrialWindowTier =
    record.planTier === 'free_14_day_trial' || record.planTier === 'free_trial';
  const plannerWindowMs = isTrialWindowTier ? TWO_WEEKS_MS : MONTH_MS;
  const swapWindowMs = isTrialWindowTier ? TWO_WEEKS_MS : MONTH_MS;

  if (
    record.plannerCycleStartMs !== null &&
    nowMs - record.plannerCycleStartMs >= plannerWindowMs
  ) {
    const cyclesElapsed = Math.floor((nowMs - record.plannerCycleStartMs) / plannerWindowMs);
    record.plannerCycleStartMs = record.plannerCycleStartMs + cyclesElapsed * plannerWindowMs;
    record.plannerCycleCount = 0;
    record.plannerBonusUnlockedInCycle0 = false;
    mutated = true;
  }

  if (record.swapCycleStartMs !== null && nowMs - record.swapCycleStartMs >= swapWindowMs) {
    const cyclesElapsed = Math.floor((nowMs - record.swapCycleStartMs) / swapWindowMs);
    record.swapCycleStartMs = record.swapCycleStartMs + cyclesElapsed * swapWindowMs;
    record.swapCycleCount = 0;
    mutated = true;
  }

  return mutated;
}

export function buildFairUsageSnapshot(
  record: FairUsageUserRecord,
  nowMs = Date.now(),
  planTierOverride?: QuotaPlanTier
): FairUsageSnapshot {
  const todayUk = formatUkDateIso(nowMs);
  const effectiveTier: QuotaPlanTier =
    planTierOverride || record.planTier || inferDefaultPlanTierForKey(record.userKey);
  const isUnregisteredVisitor = effectiveTier === 'unregistered_visitor';
  const isFree14DayTrial =
    effectiveTier === 'free_14_day_trial' || effectiveTier === 'free_trial';
  const isUnlimited = !isUnregisteredVisitor;
  const isFreeTrial = isUnregisteredVisitor || isFree14DayTrial;

  if (isUnlimited) {
    const trackerUsed = Math.max(0, record.dailyTrackerUses);
    const plannerUsed = Math.max(0, record.plannerCycleCount);
    const swapUsed = Math.max(0, record.swapCycleCount);
    const resetDateUk = formatUkDisplayDate((record.plannerCycleStartMs ?? nowMs) + MONTH_MS);
    const resetAtIso = new Date((record.plannerCycleStartMs ?? nowMs) + MONTH_MS).toISOString();
    return {
      userKey: record.userKey,
      planTier: effectiveTier,
      isFreeTrial: isFree14DayTrial,
      firstSeenAtIso: record.firstSeenAtMs ? new Date(record.firstSeenAtMs).toISOString() : null,
      checkedAtIso: new Date(nowMs).toISOString(),
      aiMealTracker: {
        dateUk: todayUk,
        usedToday: trackerUsed,
        limitPerDay: 999999,
        remainingToday: 999999,
        allowed: true,
        reminderActive: false,
        severity: 'none',
        policyNotice: null,
        blockedMessage: '',
      },
      mealPlanner: {
        isFirstMonthCycle: false,
        inFirstTwoWeeks: false,
        firstTwoWeeksUsed: Math.max(0, record.plannerFirstTwoWeeksCount),
        bonusExtraUnlocked: false,
        usedThisMonth: plannerUsed,
        effectiveMonthlyLimit: 999999,
        remainingThisMonth: 999999,
        resetDateUk,
        resetAtIso,
        allowed: true,
        reminderActive: false,
        severity: 'none',
        policyNotice: null,
        blockedMessage: '',
      },
      individualMealRegen: {
        usedThisMonth: swapUsed,
        limitPerMonth: 999999,
        remainingThisMonth: 999999,
        resetDateUk,
        resetAtIso,
        allowed: true,
        reminderActive: false,
        severity: 'none',
        policyNotice: null,
        blockedMessage: '',
      },
      limitHits: {
        isFlagged: false,
        totalCapsReached: 0,
        totalBlockedAttempts: 0,
        totalLimitEvents: 0,
        byBucket: {
          aiMealTracker: { capsReached: 0, blockedAttempts: 0 },
          mealPlanner: { capsReached: 0, blockedAttempts: 0 },
          individualMealRegen: { capsReached: 0, blockedAttempts: 0 },
        },
        lastLimitHitAtIso: null,
        lastLimitHitBucket: null,
      },
    };
  }

  // 1. AI Meal Tracker:
  // - Unregistered visitor: max 3 uses total (prompts to register for 14 Days Free Access after 3 tries)
  // - Free User w/ 14-Day Free Access: max 3 uses per day
  // - Standard fallback: 10 uses per day
  const trackerLimit = isUnregisteredVisitor
    ? UNREGISTERED_VISITOR_MEAL_TRACKER_LIMIT
    : isFree14DayTrial
      ? FREE_TRIAL_DAILY_MEAL_TRACKER_LIMIT
      : DAILY_MEAL_TRACKER_LIMIT;
  const trackerReminderAt = isFreeTrial ? 2 : 8;
  const usedToday = isUnregisteredVisitor
    ? Math.max(0, record.trackerTotalUses ?? record.dailyTrackerUses)
    : Math.max(0, record.dailyTrackerUses);
  const remainingToday = Math.max(0, trackerLimit - usedToday);
  const trackerAllowed = usedToday < trackerLimit;
  let trackerSeverity: FairUsageSeverity = 'none';
  let trackerNotice: string | null = null;
  const trackerBlockedMessage = isUnregisteredVisitor
    ? `All ${UNREGISTERED_VISITOR_MEAL_TRACKER_LIMIT} Complimentary Tries Used (${Math.min(usedToday, UNREGISTERED_VISITOR_MEAL_TRACKER_LIMIT)}/${UNREGISTERED_VISITOR_MEAL_TRACKER_LIMIT}): You have completed your ${UNREGISTERED_VISITOR_MEAL_TRACKER_LIMIT} free AI Meal Scanner tries. Request a minimum of 7-Day Free Access (Free 1-Week Trial) or join as a member (£12.99/mo or Personal Training) to keep scanning!`
    : isFree14DayTrial
      ? `7-Day Free Access Daily Limit Reached (${usedToday}/${FREE_TRIAL_DAILY_MEAL_TRACKER_LIMIT} today): Free 1-Week Trial accounts include up to ${FREE_TRIAL_DAILY_MEAL_TRACKER_LIMIT} AI Meal Scanner uses per day. Allowance resets tomorrow, or join as a Paying Member (£12.99/mo) / Personal Training Client for unlimited access.`
      : `Fair Usage Limit Reached: You can use the AI Meal Scanner a maximum of ${DAILY_MEAL_TRACKER_LIMIT} times a day (${usedToday}/${DAILY_MEAL_TRACKER_LIMIT} used today). Your allowance resets tomorrow.`;

  if (!trackerAllowed) {
    trackerSeverity = 'blocked';
    trackerNotice = trackerBlockedMessage;
  } else if (usedToday >= trackerReminderAt) {
    trackerSeverity = 'warning';
    trackerNotice = isUnregisteredVisitor
      ? `Complimentary Visitor Preview: You have used ${usedToday} of ${trackerLimit} free AI Meal Scanner tries (${remainingToday} remaining before requesting 7-Day Free Access or joining as a member).`
      : isFree14DayTrial
        ? `7-Day Free Access Reminder: You have used ${usedToday} of ${trackerLimit} AI Meal Scanner uses today (${remainingToday} remaining today).`
        : `Fair Usage Policy Reminder: You have used the AI Meal Scanner ${usedToday} of ${trackerLimit} times today (${remainingToday} remaining today).`;
  }

  // 2. AI Meal Planner:
  // - Unregistered visitor: max 3 complimentary tries (then request 7-Day Free Access or join as a member)
  // - Free User w/ 7-Day Free Access: max 6 uses over the trial period
  // - Standard: 6 first 2 wks + 4 bonus -> 6/month
  const isFirstMonthCycle =
    record.plannerFirstUsedAtMs === null ||
    record.plannerCycleStartMs === null ||
    record.plannerCycleStartMs === record.plannerFirstUsedAtMs;
  const inFirstTwoWeeks =
    record.plannerFirstUsedAtMs === null || nowMs - record.plannerFirstUsedAtMs < TWO_WEEKS_MS;
  const bonusExtraUnlocked =
    !isFreeTrial && isFirstMonthCycle && record.plannerBonusUnlockedInCycle0;
  const effectiveMonthlyLimit = isUnregisteredVisitor
    ? UNREGISTERED_VISITOR_MEAL_PLANNER_LIMIT
    : isFree14DayTrial
      ? FREE_TRIAL_MEAL_PLANNER_MAX_LIMIT
      : bonusExtraUnlocked
        ? PLANNER_FIRST_TWO_WEEKS_LIMIT + PLANNER_FIRST_MONTH_EXTRA
        : PLANNER_MONTHLY_LIMIT;
  const plannerUsedThisMonth = isUnregisteredVisitor
    ? Math.max(0, record.plannerTotalUses ?? record.plannerCycleCount)
    : isFree14DayTrial
      ? Math.max(0, record.plannerCycleCount)
      : Math.max(0, record.plannerCycleCount);
  const plannerRemainingThisMonth = Math.max(0, effectiveMonthlyLimit - plannerUsedThisMonth);
  const plannerAllowed = plannerUsedThisMonth < effectiveMonthlyLimit;
  const plannerResetMs =
    (record.plannerCycleStartMs ?? nowMs) + (isFree14DayTrial ? TWO_WEEKS_MS : MONTH_MS);
  const plannerResetDateUk = formatUkDisplayDate(plannerResetMs);

  let plannerSeverity: FairUsageSeverity = 'none';
  let plannerNotice: string | null = null;
  let plannerBlockedMessage = bonusExtraUnlocked
    ? `Fair Usage Policy Limit Reached: You used all 6 first-2-week generations plus 4 extra uses this month. Allowance resets to 6x 2-week generations per month on ${plannerResetDateUk}.`
    : `Fair Usage Policy Limit Reached: You have reached the monthly limit of 6x 2-week meal planner generations. Allowance resets on ${plannerResetDateUk}. You can still change or regenerate individual meals.`;

  if (isUnregisteredVisitor) {
    plannerBlockedMessage = `All ${UNREGISTERED_VISITOR_MEAL_PLANNER_LIMIT} Complimentary Tries Used (${Math.min(plannerUsedThisMonth, UNREGISTERED_VISITOR_MEAL_PLANNER_LIMIT)}/${UNREGISTERED_VISITOR_MEAL_PLANNER_LIMIT}): You have completed your ${UNREGISTERED_VISITOR_MEAL_PLANNER_LIMIT} free AI Meal Planner tries. Request a minimum of 7-Day Free Access (Free 1-Week Trial) or join as a member (£12.99/mo or Personal Training) to generate more plans!`;
    if (!plannerAllowed) {
      plannerSeverity = 'blocked';
      plannerNotice = plannerBlockedMessage;
    } else if (plannerUsedThisMonth >= 2) {
      plannerSeverity = 'warning';
      plannerNotice = `Complimentary Visitor Preview: You have used ${plannerUsedThisMonth} of ${UNREGISTERED_VISITOR_MEAL_PLANNER_LIMIT} free AI Meal Planner tries (${plannerRemainingThisMonth} remaining before requesting 7-Day Free Access or joining as a member).`;
    }
  } else if (isFree14DayTrial) {
    plannerBlockedMessage = `7-Day Free Access Limit Reached: Free 1-Week Trial accounts include up to ${FREE_TRIAL_MEAL_PLANNER_MAX_LIMIT} AI Meal Planner generations (${Math.min(plannerUsedThisMonth, FREE_TRIAL_MEAL_PLANNER_MAX_LIMIT)}/${FREE_TRIAL_MEAL_PLANNER_MAX_LIMIT} used). Join as a Paying Member (£12.99/mo) or book Personal Training for unlimited access.`;
    if (!plannerAllowed) {
      plannerSeverity = 'blocked';
      plannerNotice = plannerBlockedMessage;
    } else if (plannerUsedThisMonth >= 4) {
      plannerSeverity = 'warning';
      plannerNotice = `7-Day Free Access Reminder: You have used ${plannerUsedThisMonth} of ${FREE_TRIAL_MEAL_PLANNER_MAX_LIMIT} AI Meal Planner uses during your free trial (${plannerRemainingThisMonth} remaining).`;
    }
  } else if (bonusExtraUnlocked) {
    if (!plannerAllowed) {
      plannerSeverity = 'blocked';
      plannerNotice = `Fair Usage Policy Limit Reached: You have used your 6 first-2-week generations plus all 4 extra uses this month (10/10). Your allowance resets to 6 planner generations per month on ${plannerResetDateUk}.`;
    } else {
      plannerSeverity = 'warning';
      plannerNotice = `Fair Usage Policy: You generated the 7/14-day meal planner on 6 occasions within your first 2 weeks. Under our fair usage policy, you can only test/use this function for another ${plannerRemainingThisMonth} time${plannerRemainingThisMonth === 1 ? '' : 's'} this month (4 extra max), then allowance is restricted to 6x 2-week generations per month.`;
    }
  } else if (!plannerAllowed) {
    plannerSeverity = 'blocked';
    plannerNotice = `Fair Usage Policy Limit Reached: You have used all ${PLANNER_MONTHLY_LIMIT} monthly 7/14-day meal planner generations. Allowance resets on ${plannerResetDateUk}. You can still swap or regenerate individual meals.`;
  } else if (plannerUsedThisMonth >= PLANNER_REMINDER_AFTER) {
    plannerSeverity = 'warning';
    plannerNotice = `Fair Usage Policy Reminder: You have used ${plannerUsedThisMonth} of ${PLANNER_MONTHLY_LIMIT} monthly 7/14-day meal planner generations (${plannerRemainingThisMonth} remaining this month).`;
  }

  // 3. Individual Meal Changes / Regenerations:
  // - Free User w/ 14-Day Free Access: max 20 meal changes within the 14-day period
  // - Standard: max 20/month
  const swapLimit = isFree14DayTrial ? FREE_TRIAL_MEAL_SWAPS_MAX_LIMIT : INDIVIDUAL_MEAL_REGEN_MONTHLY_LIMIT;
  const swapUsed = Math.max(0, record.swapCycleCount);
  const swapRemaining = Math.max(0, swapLimit - swapUsed);
  const swapAllowed = swapUsed < swapLimit;
  const swapResetMs =
    (record.swapCycleStartMs ?? nowMs) + (isFree14DayTrial ? TWO_WEEKS_MS : MONTH_MS);
  const swapResetDateUk = formatUkDisplayDate(swapResetMs);

  let swapSeverity: FairUsageSeverity = 'none';
  let swapNotice: string | null = null;
  if (!swapAllowed) {
    swapSeverity = 'blocked';
    swapNotice = isFree14DayTrial
      ? `14-Day Free Access Limit Reached: You have used all ${swapLimit} meal changes within your 14-day free access period. Upgrade to Paying User (£12.99/mo) or book PT (Paying Client) for unlimited meal changes.`
      : `Fair Usage Policy Limit Reached: You have used all ${swapLimit} individual meal changes/regenerations this month. Allowance resets on ${swapResetDateUk}.`;
  } else if (swapUsed >= INDIVIDUAL_MEAL_REGEN_REMINDER_AFTER) {
    swapSeverity = 'warning';
    swapNotice = isFree14DayTrial
      ? `14-Day Free Access Reminder: You have used ${swapUsed} of ${swapLimit} meal changes within your 14-day period (${swapRemaining} remaining).`
      : `Fair Usage Policy Reminder: You have used ${swapUsed} of ${swapLimit} individual meal regenerations this month (${swapRemaining} remaining).`;
  }

  const trackerCaps = Math.max(0, record.trackerCapsReached || 0);
  const plannerCaps = Math.max(0, record.plannerCapsReached || 0);
  const swapCaps = Math.max(0, record.swapCapsReached || 0);
  const trackerBlocked = Math.max(0, record.trackerBlockedAttempts || 0);
  const plannerBlocked = Math.max(0, record.plannerBlockedAttempts || 0);
  const swapBlocked = Math.max(0, record.swapBlockedAttempts || 0);
  const totalCapsReached = trackerCaps + plannerCaps + swapCaps;
  const totalBlockedAttempts = trackerBlocked + plannerBlocked + swapBlocked;
  const totalLimitEvents = totalCapsReached + totalBlockedAttempts;
  const isFlagged =
    totalLimitEvents > 0 || !trackerAllowed || !plannerAllowed || !swapAllowed;

  return {
    userKey: record.userKey,
    planTier: effectiveTier,
    isFreeTrial,
    firstSeenAtIso: record.firstSeenAtMs ? new Date(record.firstSeenAtMs).toISOString() : null,
    checkedAtIso: new Date(nowMs).toISOString(),
    aiMealTracker: {
      dateUk: todayUk,
      usedToday,
      limitPerDay: trackerLimit,
      remainingToday,
      allowed: trackerAllowed,
      reminderActive: trackerSeverity !== 'none',
      severity: trackerSeverity,
      policyNotice: trackerNotice,
      blockedMessage: trackerBlockedMessage,
    },
    mealPlanner: {
      isFirstMonthCycle,
      inFirstTwoWeeks,
      firstTwoWeeksUsed: Math.max(0, record.plannerFirstTwoWeeksCount),
      bonusExtraUnlocked,
      usedThisMonth: plannerUsedThisMonth,
      effectiveMonthlyLimit,
      remainingThisMonth: plannerRemainingThisMonth,
      resetDateUk: plannerResetDateUk,
      resetAtIso: new Date(plannerResetMs).toISOString(),
      allowed: plannerAllowed,
      reminderActive: plannerSeverity !== 'none',
      severity: plannerSeverity,
      policyNotice: plannerNotice,
      blockedMessage: plannerBlockedMessage,
    },
    individualMealRegen: {
      usedThisMonth: swapUsed,
      limitPerMonth: swapLimit,
      remainingThisMonth: swapRemaining,
      resetDateUk: swapResetDateUk,
      resetAtIso: new Date(swapResetMs).toISOString(),
      allowed: swapAllowed,
      reminderActive: swapSeverity !== 'none',
      severity: swapSeverity,
      policyNotice: swapNotice,
      blockedMessage: isFree14DayTrial
        ? `14-Day Free Access Limit Reached: You have reached the limit of ${swapLimit} meal changes within your 14-day free access period.`
        : `Fair Usage Policy Limit Reached: You have reached the limit of ${swapLimit} individual meal changes/regenerations this month. Allowance resets on ${swapResetDateUk}.`,
    },
    limitHits: {
      isFlagged,
      totalCapsReached,
      totalBlockedAttempts,
      totalLimitEvents,
      byBucket: {
        aiMealTracker: { capsReached: trackerCaps, blockedAttempts: trackerBlocked },
        mealPlanner: { capsReached: plannerCaps, blockedAttempts: plannerBlocked },
        individualMealRegen: { capsReached: swapCaps, blockedAttempts: swapBlocked },
      },
      lastLimitHitAtIso: record.lastLimitHitAtMs
        ? new Date(record.lastLimitHitAtMs).toISOString()
        : null,
      lastLimitHitBucket: record.lastLimitHitBucket || null,
    },
  };
}

export function getFairUsageSnapshot(
  userKey: string,
  planTier?: QuotaPlanTier,
  nowMs = Date.now()
): FairUsageSnapshot {
  const store = ensureStoreLoaded();
  let record = store[userKey];
  if (!record) {
    record = createEmptyRecord(userKey, nowMs, planTier);
  } else {
    let dirty = rollPeriodsIfNeeded(record, nowMs);
    if (planTier && record.planTier !== planTier) {
      record.planTier = planTier;
      dirty = true;
    }
    if (dirty) {
      record.updatedAtMs = nowMs;
      persistStore(store);
    }
  }
  return buildFairUsageSnapshot(record, nowMs, planTier || record.planTier);
}

export function getAllFairUsageSnapshots(nowMs = Date.now()): FairUsageSnapshot[] {
  const store = ensureStoreLoaded();
  let anyMutated = false;
  const snapshots = Object.values(store).map((record) => {
    if (rollPeriodsIfNeeded(record, nowMs)) {
      record.updatedAtMs = nowMs;
      anyMutated = true;
    }
    return buildFairUsageSnapshot(record, nowMs);
  });
  if (anyMutated) {
    persistStore(store);
  }
  return snapshots.sort((a, b) => {
    const scoreA =
      (a.limitHits.isFlagged ? 10000 : 0) +
      a.limitHits.totalLimitEvents * 100 +
      a.aiMealTracker.usedToday +
      a.mealPlanner.usedThisMonth;
    const scoreB =
      (b.limitHits.isFlagged ? 10000 : 0) +
      b.limitHits.totalLimitEvents * 100 +
      b.aiMealTracker.usedToday +
      b.mealPlanner.usedThisMonth;
    return scoreB - scoreA;
  });
}

export function consumeFairUsageQuota(
  userKey: string,
  bucket: FairUsageBucket,
  planTier?: QuotaPlanTier,
  nowMs = Date.now()
): { allowed: boolean; snapshot: FairUsageSnapshot } {
  const store = ensureStoreLoaded();
  let record = store[userKey];
  if (!record) {
    record = createEmptyRecord(userKey, nowMs, planTier);
    store[userKey] = record;
  } else {
    rollPeriodsIfNeeded(record, nowMs);
  }

  const effectiveTier: QuotaPlanTier =
    planTier || record.planTier || inferDefaultPlanTierForKey(userKey);
  record.planTier = effectiveTier;
  if (!record.firstSeenAtMs) {
    record.firstSeenAtMs = nowMs;
  }

  // Unlimited usage for 7-Day Free Access users and all registered/privileged users (no Fair Usage cap)
  if (effectiveTier !== 'unregistered_visitor') {
    if (bucket === 'aiMealTracker') {
      record.dailyTrackerUses += 1;
      record.trackerTotalUses = (record.trackerTotalUses ?? 0) + 1;
    } else if (bucket === 'mealPlanner') {
      if (record.plannerFirstUsedAtMs === null) {
        record.plannerFirstUsedAtMs = nowMs;
        record.plannerCycleStartMs = nowMs;
      } else if (record.plannerCycleStartMs === null) {
        record.plannerCycleStartMs = nowMs;
      }
      record.plannerTotalUses = (record.plannerTotalUses ?? record.plannerCycleCount) + 1;
      record.plannerCycleCount += 1;
    } else {
      if (record.swapCycleStartMs === null) {
        record.swapCycleStartMs = nowMs;
      }
      record.swapCycleCount += 1;
    }
    record.updatedAtMs = nowMs;
    persistStore(store);
    return {
      allowed: true,
      snapshot: buildFairUsageSnapshot(record, nowMs, effectiveTier),
    };
  }

  const before = buildFairUsageSnapshot(record, nowMs, effectiveTier);

  if (bucket === 'aiMealTracker') {
    if (!before.aiMealTracker.allowed) {
      record.trackerBlockedAttempts = (record.trackerBlockedAttempts || 0) + 1;
      record.lastLimitHitAtMs = nowMs;
      record.lastLimitHitBucket = 'aiMealTracker';
      record.updatedAtMs = nowMs;
      persistStore(store);
      return {
        allowed: false,
        snapshot: buildFairUsageSnapshot(record, nowMs, effectiveTier),
      };
    }
    record.dailyTrackerUses += 1;
    record.trackerTotalUses = (record.trackerTotalUses ?? 0) + 1;
    const trackerCountNow = record.trackerTotalUses;
    if (trackerCountNow === before.aiMealTracker.limitPerDay) {
      record.trackerCapsReached = (record.trackerCapsReached || 0) + 1;
      record.lastLimitHitAtMs = nowMs;
      record.lastLimitHitBucket = 'aiMealTracker';
    }
    record.updatedAtMs = nowMs;
    persistStore(store);
    return {
      allowed: true,
      snapshot: buildFairUsageSnapshot(record, nowMs, effectiveTier),
    };
  }

  if (bucket === 'mealPlanner') {
    if (!before.mealPlanner.allowed) {
      record.plannerBlockedAttempts = (record.plannerBlockedAttempts || 0) + 1;
      record.lastLimitHitAtMs = nowMs;
      record.lastLimitHitBucket = 'mealPlanner';
      record.updatedAtMs = nowMs;
      persistStore(store);
      return {
        allowed: false,
        snapshot: buildFairUsageSnapshot(record, nowMs, effectiveTier),
      };
    }
    if (record.plannerFirstUsedAtMs === null) {
      record.plannerFirstUsedAtMs = nowMs;
      record.plannerCycleStartMs = nowMs;
      record.plannerCycleCount = 0;
      record.plannerTotalUses = 0;
      record.plannerFirstTwoWeeksCount = 0;
      record.plannerBonusUnlockedInCycle0 = false;
    } else if (record.plannerCycleStartMs === null) {
      record.plannerCycleStartMs = nowMs;
    }

    record.plannerTotalUses = (record.plannerTotalUses ?? record.plannerCycleCount) + 1;
    record.plannerCycleCount += 1;
    const afterCheck = buildFairUsageSnapshot(record, nowMs, effectiveTier);
    if (!afterCheck.mealPlanner.allowed) {
      record.plannerCapsReached = (record.plannerCapsReached || 0) + 1;
      record.lastLimitHitAtMs = nowMs;
      record.lastLimitHitBucket = 'mealPlanner';
    }
    record.updatedAtMs = nowMs;
    persistStore(store);
    return { allowed: true, snapshot: afterCheck };
  }

  // bucket === 'individualMealRegen'
  if (!before.individualMealRegen.allowed) {
    record.swapBlockedAttempts = (record.swapBlockedAttempts || 0) + 1;
    record.lastLimitHitAtMs = nowMs;
    record.lastLimitHitBucket = 'individualMealRegen';
    record.updatedAtMs = nowMs;
    persistStore(store);
    return {
      allowed: false,
      snapshot: buildFairUsageSnapshot(record, nowMs, effectiveTier),
    };
  }
  if (record.swapCycleStartMs === null) {
    record.swapCycleStartMs = nowMs;
  }
  record.swapCycleCount += 1;
  const swapCap = before.individualMealRegen.limitPerMonth;
  if (record.swapCycleCount === swapCap) {
    record.swapCapsReached = (record.swapCapsReached || 0) + 1;
    record.lastLimitHitAtMs = nowMs;
    record.lastLimitHitBucket = 'individualMealRegen';
  }
  record.updatedAtMs = nowMs;
  persistStore(store);
  return {
    allowed: true,
    snapshot: buildFairUsageSnapshot(record, nowMs, effectiveTier),
  };
}

