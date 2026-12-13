export type FairUsageSeverity = 'none' | 'info' | 'warning' | 'blocked';
export type FairUsageBucket = 'aiMealTracker' | 'mealPlanner' | 'individualMealRegen';
export type QuotaPlanTier =
  | 'unregistered_visitor'
  | 'free_14_day_trial'
  | 'free_trial'
  | 'standard'
  | 'unlimited';

export interface FairUsageLimitHitsSummary {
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
}

export interface FairUsageSnapshot {
  userKey: string;
  planTier?: QuotaPlanTier;
  isFreeTrial?: boolean;
  firstSeenAtIso?: string | null;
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
  limitHits?: FairUsageLimitHitsSummary;
}

export interface AdminFairUsageOverviewResponse {
  records: FairUsageSnapshot[];
  summary: {
    totalTrackedUsers: number;
    totalFlaggedUsers: number;
    totalCapsReached: number;
    totalBlockedAttempts: number;
    totalLimitEvents: number;
  };
}

export interface ResolvedUserFairUsageMetrics {
  hasRecord: boolean;
  planTier: QuotaPlanTier;
  accessTierLabel: string;
  isUnlimited: boolean;
  isFreeTrial: boolean;
  isUnregisteredVisitor: boolean;
  has14DayTrialActive: boolean;
  trackerUsedToday: number;
  trackerLimitPerDay: number;
  trackerRemainingToday: number;
  trackerPercent: number;
  plannerUsedThisMonth: number;
  plannerLimitThisMonth: number;
  plannerRemainingThisMonth: number;
  plannerPercent: number;
  swapsUsedThisMonth: number;
  swapsLimitThisMonth: number;
  swapsRemainingThisMonth: number;
  swapsPercent: number;
  isFlagged: boolean;
  totalCapsReached: number;
  totalBlockedAttempts: number;
  totalLimitEvents: number;
  trackerHits: number;
  plannerHits: number;
  swapHits: number;
  lastLimitHitAtIso: string | null;
}

const VISITOR_KEY_STORAGE = 'jsc_unique_visitor_id_v1';

export function getOrCreateVisitorId(): string {
  if (typeof window === 'undefined') return 'visitor_server';
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY_STORAGE);
    if (existing && existing.trim()) return existing.trim();
    const rawAnalytics = window.localStorage.getItem('collett_visitor_analytics_profile_v1');
    if (rawAnalytics) {
      const parsed = JSON.parse(rawAnalytics) as { visitorId?: string };
      if (parsed?.visitorId && parsed.visitorId.trim()) {
        window.localStorage.setItem(VISITOR_KEY_STORAGE, parsed.visitorId.trim());
        return parsed.visitorId.trim();
      }
    }
    const generated = `vis_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(VISITOR_KEY_STORAGE, generated);
    return generated;
  } catch {
    return 'visitor_local';
  }
}

export function getClientQuotaUserKey(currentUserId?: string, userEmail?: string): string {
  const cleanId = (currentUserId || '').trim();
  if (
    cleanId &&
    cleanId !== 'collett_free_user_uid' &&
    cleanId !== 'client_personal_log' &&
    cleanId !== 'visitor_server'
  ) {
    return `user:${cleanId.replace(/[^a-zA-Z0-9_@.:-]/g, '').slice(0, 110)}`;
  }
  const cleanEmail = (userEmail || '').trim().toLowerCase();
  if (cleanEmail && cleanEmail !== 'free.user@collettpt.co.uk') {
    return `email:${cleanEmail.replace(/[^a-zA-Z0-9_@.:-]/g, '').slice(0, 110)}`;
  }
  return `visitor:${getOrCreateVisitorId().replace(/[^a-zA-Z0-9_@.:-]/g, '').slice(0, 100)}`;
}

export async function fetchFairUsageSnapshot(
  quotaUserKey: string,
  userAccessTier = 'free'
): Promise<FairUsageSnapshot | null> {
  try {
    const res = await fetch(
      `/api/fair-usage/status?userKey=${encodeURIComponent(quotaUserKey)}&userTier=${encodeURIComponent(
        userAccessTier
      )}`,
      {
        headers: {
          'x-jsc-user-key': quotaUserKey,
          'x-jsc-user-tier': userAccessTier,
        },
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { fairUsage?: FairUsageSnapshot };
    return data?.fairUsage || null;
  } catch {
    return null;
  }
}

export async function fetchAllAdminFairUsageSnapshots(): Promise<AdminFairUsageOverviewResponse | null> {
  try {
    const res = await fetch('/api/fair-usage/admin/all');
    if (!res.ok) return null;
    const data = (await res.json()) as AdminFairUsageOverviewResponse;
    return data && Array.isArray(data.records) ? data : null;
  } catch {
    return null;
  }
}

export function resolveUserFairUsageSummary(
  identity: {
    uid?: string | null;
    email?: string | null;
    accessTier?: string | null;
    has14DayTrialActive?: boolean;
  },
  records: FairUsageSnapshot[]
): ResolvedUserFairUsageMetrics {
  const cleanUid = (identity.uid || '')
    .trim()
    .replace(/[^a-zA-Z0-9_@.:-]/g, '');
  const cleanEmail = (identity.email || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-zA-Z0-9_@.:-]/g, '');
  const tierLower = (identity.accessTier || 'free').trim().toLowerCase();

  const isUnlimitedTier =
    tierLower === 'paid' ||
    tierLower === 'paying_client' ||
    tierLower === 'paying_user' ||
    tierLower === 'admin' ||
    tierLower === 'developer' ||
    tierLower === 'unlimited';
  const isUnregisteredVisitor =
    tierLower === 'unregistered' || tierLower === 'unregistered_visitor' || tierLower === 'guest';
  const isFree14DayTrial = !isUnlimitedTier && !isUnregisteredVisitor && Boolean(identity.has14DayTrialActive);
  const hasUnlimitedUsage = isUnlimitedTier || isFree14DayTrial;

  const accessTierLabel =
    tierLower === 'admin'
      ? 'Trainer Admin (Unlimited)'
      : tierLower === 'developer'
        ? 'Developer (Unlimited)'
        : tierLower === 'paid' || tierLower === 'paying_client'
          ? 'Paying Client (PT · Unlimited)'
          : tierLower === 'paying_user'
            ? 'Paying User (£12.99/mo · Unlimited)'
            : isUnregisteredVisitor
              ? 'Unregistered User (3 Free Previews · Register for 7-Day Free Access)'
              : isFree14DayTrial
                ? '7-Day Free Access (Unlimited)'
                : 'Free User (Trial Expired · Upgrade for Unlimited)';

  const defaultPlanTier: QuotaPlanTier = isUnlimitedTier
    ? 'unlimited'
    : isUnregisteredVisitor
      ? 'unregistered_visitor'
      : 'free_14_day_trial';

  const defaultTrackerLimit = hasUnlimitedUsage ? 999999 : 3;
  const defaultPlannerLimit = hasUnlimitedUsage ? 999999 : 3;
  const defaultSwapsLimit = hasUnlimitedUsage ? 999999 : 999999;

  const candidateKeys = new Set<string>();
  if (cleanUid && cleanUid !== 'collett_free_user_uid' && cleanUid !== 'client_personal_log') {
    candidateKeys.add(`user:${cleanUid}`);
    candidateKeys.add(cleanUid);
  }
  if (cleanEmail && cleanEmail !== 'free.user@collettpt.co.uk') {
    candidateKeys.add(`email:${cleanEmail}`);
    candidateKeys.add(cleanEmail);
  }

  const matched = records.filter((r) => {
    const keyLower = r.userKey.toLowerCase();
    return (
      candidateKeys.has(r.userKey) ||
      candidateKeys.has(keyLower) ||
      (cleanUid ? keyLower === `user:${cleanUid.toLowerCase()}` : false) ||
      (cleanEmail ? keyLower === `email:${cleanEmail}` : false)
    );
  });

  if (matched.length === 0) {
    return {
      hasRecord: false,
      planTier: defaultPlanTier,
      accessTierLabel,
      isUnlimited: hasUnlimitedUsage,
      isFreeTrial: !isUnlimitedTier,
      isUnregisteredVisitor,
      has14DayTrialActive: isFree14DayTrial,
      trackerUsedToday: 0,
      trackerLimitPerDay: defaultTrackerLimit,
      trackerRemainingToday: defaultTrackerLimit,
      trackerPercent: 0,
      plannerUsedThisMonth: 0,
      plannerLimitThisMonth: defaultPlannerLimit,
      plannerRemainingThisMonth: defaultPlannerLimit,
      plannerPercent: 0,
      swapsUsedThisMonth: 0,
      swapsLimitThisMonth: defaultSwapsLimit,
      swapsRemainingThisMonth: defaultSwapsLimit,
      swapsPercent: 0,
      isFlagged: false,
      totalCapsReached: 0,
      totalBlockedAttempts: 0,
      totalLimitEvents: 0,
      trackerHits: 0,
      plannerHits: 0,
      swapHits: 0,
      lastLimitHitAtIso: null,
    };
  }

  let trackerUsedToday = 0;
  let trackerLimitPerDay = defaultTrackerLimit;
  let plannerUsedThisMonth = 0;
  let plannerLimitThisMonth = defaultPlannerLimit;
  let swapsUsedThisMonth = 0;
  let swapsLimitThisMonth = defaultSwapsLimit;
  let totalCapsReached = 0;
  let totalBlockedAttempts = 0;
  let trackerHits = 0;
  let plannerHits = 0;
  let swapHits = 0;
  let isFlagged = false;
  let lastLimitHitAtIso: string | null = null;

  for (const rec of matched) {
    if (rec.aiMealTracker.usedToday >= trackerUsedToday) {
      trackerUsedToday = rec.aiMealTracker.usedToday;
      if (!hasUnlimitedUsage && rec.aiMealTracker.limitPerDay > 0 && rec.aiMealTracker.limitPerDay < 999999) {
        trackerLimitPerDay = rec.aiMealTracker.limitPerDay;
      }
    }
    if (rec.mealPlanner.usedThisMonth >= plannerUsedThisMonth) {
      plannerUsedThisMonth = rec.mealPlanner.usedThisMonth;
      if (
        !hasUnlimitedUsage &&
        rec.mealPlanner.effectiveMonthlyLimit > 0 &&
        rec.mealPlanner.effectiveMonthlyLimit < 999999
      ) {
        plannerLimitThisMonth = rec.mealPlanner.effectiveMonthlyLimit;
      }
    }
    if (rec.individualMealRegen.usedThisMonth >= swapsUsedThisMonth) {
      swapsUsedThisMonth = rec.individualMealRegen.usedThisMonth;
      if (
        !hasUnlimitedUsage &&
        rec.individualMealRegen.limitPerMonth > 0 &&
        rec.individualMealRegen.limitPerMonth < 999999
      ) {
        swapsLimitThisMonth = rec.individualMealRegen.limitPerMonth;
      }
    }
    if (!hasUnlimitedUsage && (!rec.aiMealTracker.allowed || !rec.mealPlanner.allowed || !rec.individualMealRegen.allowed)) {
      isFlagged = true;
    }
    if (!hasUnlimitedUsage && rec.limitHits) {
      if (rec.limitHits.isFlagged) isFlagged = true;
      totalCapsReached += rec.limitHits.totalCapsReached;
      totalBlockedAttempts += rec.limitHits.totalBlockedAttempts;
      trackerHits +=
        rec.limitHits.byBucket.aiMealTracker.capsReached +
        rec.limitHits.byBucket.aiMealTracker.blockedAttempts;
      plannerHits +=
        rec.limitHits.byBucket.mealPlanner.capsReached +
        rec.limitHits.byBucket.mealPlanner.blockedAttempts;
      swapHits +=
        rec.limitHits.byBucket.individualMealRegen.capsReached +
        rec.limitHits.byBucket.individualMealRegen.blockedAttempts;
      if (
        rec.limitHits.lastLimitHitAtIso &&
        (!lastLimitHitAtIso || rec.limitHits.lastLimitHitAtIso > lastLimitHitAtIso)
      ) {
        lastLimitHitAtIso = rec.limitHits.lastLimitHitAtIso;
      }
    }
  }

  if (hasUnlimitedUsage) {
    trackerLimitPerDay = 999999;
    plannerLimitThisMonth = 999999;
    swapsLimitThisMonth = 999999;
  } else if (isUnregisteredVisitor) {
    trackerLimitPerDay = 3;
    plannerLimitThisMonth = 3;
    swapsLimitThisMonth = 999999;
  } else {
    trackerLimitPerDay = 999999;
    plannerLimitThisMonth = 999999;
    swapsLimitThisMonth = 999999;
  }

  const totalLimitEvents = totalCapsReached + totalBlockedAttempts;
  const trackerPercent =
    hasUnlimitedUsage || !isUnregisteredVisitor
      ? 0
      : Math.min(100, Math.round((trackerUsedToday / trackerLimitPerDay) * 100));
  const plannerPercent =
    hasUnlimitedUsage || !isUnregisteredVisitor
      ? 0
      : Math.min(100, Math.round((plannerUsedThisMonth / plannerLimitThisMonth) * 100));
  const swapsPercent = 0;

  return {
    hasRecord: true,
    planTier: defaultPlanTier,
    accessTierLabel,
    isUnlimited: hasUnlimitedUsage,
    isFreeTrial: !isUnlimitedTier,
    isUnregisteredVisitor,
    has14DayTrialActive: isFree14DayTrial,
    trackerUsedToday,
    trackerLimitPerDay,
    trackerRemainingToday: hasUnlimitedUsage
      ? 999999
      : Math.max(0, trackerLimitPerDay - trackerUsedToday),
    trackerPercent,
    plannerUsedThisMonth,
    plannerLimitThisMonth,
    plannerRemainingThisMonth: hasUnlimitedUsage
      ? 999999
      : Math.max(0, plannerLimitThisMonth - plannerUsedThisMonth),
    plannerPercent,
    swapsUsedThisMonth,
    swapsLimitThisMonth,
    swapsRemainingThisMonth: 999999,
    swapsPercent,
    isFlagged: isUnregisteredVisitor ? isFlagged : false,
    totalCapsReached: isUnregisteredVisitor ? totalCapsReached : 0,
    totalBlockedAttempts: isUnregisteredVisitor ? totalBlockedAttempts : 0,
    totalLimitEvents: isUnregisteredVisitor ? totalLimitEvents : 0,
    trackerHits: isUnregisteredVisitor ? trackerHits : 0,
    plannerHits: isUnregisteredVisitor ? plannerHits : 0,
    swapHits: 0,
    lastLimitHitAtIso: isUnregisteredVisitor ? lastLimitHitAtIso : null,
  };
}
