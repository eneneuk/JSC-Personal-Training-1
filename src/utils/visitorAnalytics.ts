import { UserAccessTier } from '../firebase';
import { PREPOPULATED_TEST_USERS } from '../data/adminTestUsersSeed';

export type AnalyticsEventCategory =
  | 'page_view'
  | 'dwell_time'
  | 'click_interaction'
  | 'diary_availability'
  | 'bespoke_schedule'
  | 'booking_checkout'
  | 'auth_tier'
  | 'fitness_meal_ai';

export interface VisitorPageDwellRecord {
  pageKey: string;
  pageTitle: string;
  pathOrHash: string;
  viewsCount: number;
  timeSpentSeconds: number;
  maxScrollDepthPct: number;
  lastVisitedIso: string;
}

export interface VisitorInteractionEvent {
  id: string;
  sessionId: string;
  ipAddress: string;
  visitorName: string;
  visitorEmail?: string;
  accessTier: UserAccessTier | 'guest';
  timestampMs: number;
  timestampIso: string;
  category: AnalyticsEventCategory;
  pageKey: string;
  pageTitle: string;
  actionTitle: string;
  actionDetail: string;
  durationSeconds?: number;
}

export interface VisitorSessionRecord {
  sessionId: string;
  userId?: string;
  ipAddress: string;
  ispNetwork: string;
  locationCityRegion: string;
  countryCode: string;
  visitorName: string;
  visitorEmail?: string;
  accessTier: UserAccessTier | 'guest';
  isCurrentLiveVisitor?: boolean;
  deviceType: 'Desktop' | 'Mobile' | 'Tablet';
  osName: string;
  browserName: string;
  viewportResolution: string;
  referrerSource: string;
  firstSeenMs: number;
  lastActiveMs: number;
  totalTimeSpentSeconds: number;
  totalInteractionsCount: number;
  currentPageKey: string;
  currentPageTitle: string;
  convertedBooking: boolean;
  addedToBespokeSchedule: boolean;
  pagesByKey: Record<string, VisitorPageDwellRecord>;
  recentEvents: VisitorInteractionEvent[];
}

export interface VisitorAnalyticsStore {
  sessionsById: Record<string, VisitorSessionRecord>;
  eventStream: VisitorInteractionEvent[];
  currentSessionId: string;
  resolvedClientIp: string;
  resolvedClientIsp: string;
  resolvedClientLocation: string;
}

const ANALYTICS_STORAGE_KEY = 'collett_admin_visitor_analytics_v4';
export const ANALYTICS_UPDATED_EVENT = 'collett-visitor-analytics-updated';

export const APP_PAGE_CATALOG: Record<
  string,
  { pageKey: string; pageTitle: string; pathOrHash: string }
> = {
  home: {
    pageKey: 'home',
    pageTitle: 'Home · General PT & £6/hr Raunds Group Timetable',
    pathOrHash: '/#home',
  },
  'training-offers': {
    pageKey: 'training-offers',
    pageTitle: '1-to-1 Coaching & Core Training Offers',
    pathOrHash: '/#offers',
  },
  diary: {
    pageKey: 'diary',
    pageTitle: 'Multi-Booking Diary & Express Studio Scheduler',
    pathOrHash: '/#diary',
  },
  'meal-photo-ai': {
    pageKey: 'meal-photo-ai',
    pageTitle: 'AI Meal Photo & Personal Daily Food Tracker',
    pathOrHash: '/#meal-photo-ai',
  },
  'fitness-hub': {
    pageKey: 'fitness-hub',
    pageTitle: 'Client Fitness, Calorie & PB Progress Hub',
    pathOrHash: '/#fitness-hub',
  },
  'free-parkrun': {
    pageKey: 'free-parkrun',
    pageTitle: 'Free Saturday Irchester Country parkrun Hub',
    pathOrHash: '/#free-parkrun',
  },
  community: {
    pageKey: 'community',
    pageTitle: 'Direct Messaging & Community Forum',
    pathOrHash: '/#community',
  },
  'social-badges': {
    pageKey: 'social-badges',
    pageTitle: 'Achievement Badges & Social Media Feed',
    pathOrHash: '/#social-badges',
  },
  admin: {
    pageKey: 'admin',
    pageTitle: 'Trainer Admin Console & Analytics',
    pathOrHash: '/#admin',
  },
};

function detectBrowserAndOs(): {
  deviceType: 'Desktop' | 'Mobile' | 'Tablet';
  osName: string;
  browserName: string;
  viewportResolution: string;
} {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      deviceType: 'Desktop',
      osName: 'macOS',
      browserName: 'Chrome',
      viewportResolution: '1440×900',
    };
  }

  const ua = navigator.userAgent || '';
  const width = window.innerWidth || 1280;
  const height = window.innerHeight || 800;

  let deviceType: 'Desktop' | 'Mobile' | 'Tablet' = 'Desktop';
  if (/iPad|Tablet|PlayBook/i.test(ua) || (width >= 768 && width <= 1024 && /Mobi/i.test(ua))) {
    deviceType = 'Tablet';
  } else if (/Mobile|Android|iP(hone|od)|IEMobile|Opera Mini/i.test(ua) || width < 768) {
    deviceType = 'Mobile';
  }

  let osName = 'Windows 11';
  if (/Mac OS X|Macintosh/i.test(ua)) osName = 'macOS';
  else if (/iPhone|iPad|iPod/i.test(ua)) osName = 'iOS 18';
  else if (/Android/i.test(ua)) osName = 'Android 15';
  else if (/Linux/i.test(ua)) osName = 'Linux';

  let browserName = 'Chrome';
  if (/Edg\//i.test(ua)) browserName = 'Edge';
  else if (/Firefox\//i.test(ua)) browserName = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browserName = 'Safari';

  return {
    deviceType,
    osName,
    browserName,
    viewportResolution: `${width}×${height}`,
  };
}

const SEEDED_USER_LAST_ACTIVE_MINUTES_OVERRIDE: Record<string, number> = {
  collett_paid_member_uid: 4,
};

interface UnregisteredVisitorSeedSpec {
  id: string;
  ipAddress: string;
  visitorLabel: string;
  ispNetwork: string;
  locationCityRegion: string;
  deviceType: 'Desktop' | 'Mobile' | 'Tablet';
  osName: string;
  browserName: string;
  viewportResolution: string;
  referrerSource: string;
  addedToBespokeSchedule: boolean;
  sessionOffsetsMinutesAgo: number[]; // Multiple entries = multiple visits from same unique IP
  pagesVisited: Array<{
    pageKey: string;
    viewsCount: number;
    timeSpentSeconds: number;
    maxScrollDepthPct: number;
  }>;
  interactions: Array<{
    category: AnalyticsEventCategory;
    pageKey: string;
    actionTitle: string;
    actionDetail: string;
  }>;
}

const SEEDED_UNREGISTERED_VISITORS: UnregisteredVisitorSeedSpec[] = [];

// Additional repeat visit offsets (minutes ago) for retained core Registered Users
const REGISTERED_USER_REPEAT_SESSION_OFFSETS: Record<string, number[]> = {
  collett_paid_member_uid: [310, 2160],
};

function buildSeededVisitorSessions(nowMs: number): Record<string, VisitorSessionRecord> {
  const mkIso = (offsetMins: number) =>
    new Date(nowMs - offsetMins * 60 * 1000).toISOString();

  const map: Record<string, VisitorSessionRecord> = {};

  // 1. Seed Registered Users (Primary Sessions + Repeat Visits from same Unique IP)
  for (const user of PREPOPULATED_TEST_USERS) {
    const sessionId = `sess_${user.uid}`;
    const effectiveLastActiveMins =
      SEEDED_USER_LAST_ACTIVE_MINUTES_OVERRIDE[user.uid] ?? user.lastActiveMinutesAgo;
    const pagesByKey: Record<string, VisitorPageDwellRecord> = {};
    for (const pg of user.pagesVisited) {
      pagesByKey[pg.pageKey] = {
        pageKey: pg.pageKey,
        pageTitle: pg.pageTitle,
        pathOrHash: pg.pathOrHash,
        viewsCount: pg.viewsCount,
        timeSpentSeconds: pg.timeSpentSeconds,
        maxScrollDepthPct: pg.maxScrollDepthPct,
        lastVisitedIso: mkIso(effectiveLastActiveMins),
      };
    }

    const recentEvents: VisitorInteractionEvent[] = user.interactions.map((ev, idx) => {
      const eventOffsetMins = effectiveLastActiveMins + idx * 8;
      return {
        id: ev.id,
        sessionId,
        ipAddress: user.ipAddress,
        visitorName: user.displayName,
        visitorEmail: user.email,
        accessTier: user.accessTier,
        timestampMs: nowMs - eventOffsetMins * 60 * 1000,
        timestampIso: mkIso(eventOffsetMins),
        category: ev.category,
        pageKey: ev.pageKey,
        pageTitle: ev.pageTitle,
        actionTitle: ev.actionTitle,
        actionDetail: ev.actionDetail,
      };
    });

    const firstPage = user.pagesVisited[0] || APP_PAGE_CATALOG.home;
    const hasBespoke =
      user.accessTier === 'paid' ||
      user.interactions.some((i) => i.category === 'bespoke_schedule');

    map[sessionId] = {
      sessionId,
      userId: user.uid,
      ipAddress: user.ipAddress,
      ispNetwork: user.ispNetwork,
      locationCityRegion: user.locationCityRegion,
      countryCode: 'GB',
      visitorName: user.displayName,
      visitorEmail: user.email,
      accessTier: user.accessTier,
      deviceType: user.deviceType,
      osName: user.osName,
      browserName: user.browserName,
      viewportResolution: user.viewportResolution,
      referrerSource: user.referrerSource,
      firstSeenMs: nowMs - (effectiveLastActiveMins + 25) * 60 * 1000,
      lastActiveMs: nowMs - effectiveLastActiveMins * 60 * 1000,
      totalTimeSpentSeconds: user.totalTimeSpentSeconds,
      totalInteractionsCount: Math.max(
        user.interactions.length * 3,
        user.pagesVisited.reduce((acc, p) => acc + p.viewsCount, 0) + user.interactions.length
      ),
      currentPageKey: firstPage.pageKey,
      currentPageTitle: firstPage.pageTitle,
      convertedBooking: user.accessTier === 'paid',
      addedToBespokeSchedule: hasBespoke,
      pagesByKey,
      recentEvents,
    };

    // Add historical repeat sessions for returning Registered Users (same IP address)
    const repeatOffsets = REGISTERED_USER_REPEAT_SESSION_OFFSETS[user.uid] || [];
    repeatOffsets.forEach((repOffsetMins, repIdx) => {
      const repSessionId = `sess_${user.uid}_rep_${repIdx + 1}`;
      const repPages: Record<string, VisitorPageDwellRecord> = {};
      user.pagesVisited.slice(0, 2).forEach((pg) => {
        repPages[pg.pageKey] = {
          pageKey: pg.pageKey,
          pageTitle: pg.pageTitle,
          pathOrHash: pg.pathOrHash,
          viewsCount: Math.max(1, Math.round(pg.viewsCount * 0.7)),
          timeSpentSeconds: Math.max(45, Math.round(pg.timeSpentSeconds * 0.65)),
          maxScrollDepthPct: pg.maxScrollDepthPct,
          lastVisitedIso: mkIso(repOffsetMins),
        };
      });
      const repTimeSpent = Object.values(repPages).reduce(
        (sum, p) => sum + p.timeSpentSeconds,
        0
      );
      const repEvents: VisitorInteractionEvent[] = user.interactions
        .slice(0, 2)
        .map((ev, evIdx) => ({
          id: `${ev.id}_rep_${repIdx + 1}_${evIdx}`,
          sessionId: repSessionId,
          ipAddress: user.ipAddress,
          visitorName: user.displayName,
          visitorEmail: user.email,
          accessTier: user.accessTier,
          timestampMs: nowMs - (repOffsetMins + evIdx * 6) * 60 * 1000,
          timestampIso: mkIso(repOffsetMins + evIdx * 6),
          category: ev.category,
          pageKey: ev.pageKey,
          pageTitle: ev.pageTitle,
          actionTitle: `${ev.actionTitle} (Prior Visit #${repIdx + 1})`,
          actionDetail: ev.actionDetail,
        }));

      map[repSessionId] = {
        sessionId: repSessionId,
        userId: user.uid,
        ipAddress: user.ipAddress,
        ispNetwork: user.ispNetwork,
        locationCityRegion: user.locationCityRegion,
        countryCode: 'GB',
        visitorName: user.displayName,
        visitorEmail: user.email,
        accessTier: user.accessTier,
        deviceType: user.deviceType,
        osName: user.osName,
        browserName: user.browserName,
        viewportResolution: user.viewportResolution,
        referrerSource: user.referrerSource,
        firstSeenMs: nowMs - (repOffsetMins + 20) * 60 * 1000,
        lastActiveMs: nowMs - repOffsetMins * 60 * 1000,
        totalTimeSpentSeconds: repTimeSpent,
        totalInteractionsCount: Math.max(3, repEvents.length + 2),
        currentPageKey: firstPage.pageKey,
        currentPageTitle: firstPage.pageTitle,
        convertedBooking: user.accessTier === 'paid',
        addedToBespokeSchedule: hasBespoke,
        pagesByKey: repPages,
        recentEvents: repEvents,
      };
    });
  }

  // 2. Seed Non-Registered / Unregistered Visitors (Console 2: accessTier === 'guest')
  for (const guest of SEEDED_UNREGISTERED_VISITORS) {
    guest.sessionOffsetsMinutesAgo.forEach((offsetMins, visitIdx) => {
      const sessionId =
        visitIdx === 0 ? `sess_${guest.id}` : `sess_${guest.id}_v${visitIdx + 1}`;
      const scaleFactor = visitIdx === 0 ? 1 : 0.72;
      const pagesByKey: Record<string, VisitorPageDwellRecord> = {};

      guest.pagesVisited.forEach((pg) => {
        const meta = APP_PAGE_CATALOG[pg.pageKey] || APP_PAGE_CATALOG.home;
        pagesByKey[pg.pageKey] = {
          pageKey: pg.pageKey,
          pageTitle: meta.pageTitle,
          pathOrHash: meta.pathOrHash,
          viewsCount: Math.max(1, Math.round(pg.viewsCount * scaleFactor)),
          timeSpentSeconds: Math.max(30, Math.round(pg.timeSpentSeconds * scaleFactor)),
          maxScrollDepthPct: pg.maxScrollDepthPct,
          lastVisitedIso: mkIso(offsetMins),
        };
      });

      const totalTimeSpentSeconds = Object.values(pagesByKey).reduce(
        (sum, p) => sum + p.timeSpentSeconds,
        0
      );

      const recentEvents: VisitorInteractionEvent[] = guest.interactions.map((ev, evIdx) => {
        const meta = APP_PAGE_CATALOG[ev.pageKey] || APP_PAGE_CATALOG.home;
        const evOffset = offsetMins + evIdx * 5;
        return {
          id: `ev_${guest.id}_v${visitIdx + 1}_${evIdx}`,
          sessionId,
          ipAddress: guest.ipAddress,
          visitorName: guest.visitorLabel,
          visitorEmail: undefined,
          accessTier: 'guest',
          timestampMs: nowMs - evOffset * 60 * 1000,
          timestampIso: mkIso(evOffset),
          category: ev.category,
          pageKey: ev.pageKey,
          pageTitle: meta.pageTitle,
          actionTitle:
            visitIdx === 0
              ? ev.actionTitle
              : `${ev.actionTitle} (Visit #${visitIdx + 1})`,
          actionDetail: ev.actionDetail,
        };
      });

      const firstPageKey = guest.pagesVisited[0]?.pageKey || 'home';
      const firstPageMeta = APP_PAGE_CATALOG[firstPageKey] || APP_PAGE_CATALOG.home;

      map[sessionId] = {
        sessionId,
        userId: undefined,
        ipAddress: guest.ipAddress,
        ispNetwork: guest.ispNetwork,
        locationCityRegion: guest.locationCityRegion,
        countryCode: 'GB',
        visitorName: guest.visitorLabel,
        visitorEmail: undefined,
        accessTier: 'guest',
        deviceType: guest.deviceType,
        osName: guest.osName,
        browserName: guest.browserName,
        viewportResolution: guest.viewportResolution,
        referrerSource: guest.referrerSource,
        firstSeenMs: nowMs - (offsetMins + 18) * 60 * 1000,
        lastActiveMs: nowMs - offsetMins * 60 * 1000,
        totalTimeSpentSeconds,
        totalInteractionsCount:
          recentEvents.length +
          Object.values(pagesByKey).reduce((sum, p) => sum + p.viewsCount, 0),
        currentPageKey: firstPageMeta.pageKey,
        currentPageTitle: firstPageMeta.pageTitle,
        convertedBooking: false,
        addedToBespokeSchedule: guest.addedToBespokeSchedule,
        pagesByKey,
        recentEvents,
      };
    });
  }

  return map;
}

export function loadVisitorAnalyticsStore(): VisitorAnalyticsStore {
  const nowMs = Date.now();
  const seededSessions = buildSeededVisitorSessions(nowMs);
  const seededEvents: VisitorInteractionEvent[] = Object.values(seededSessions)
    .flatMap((s) => s.recentEvents)
    .sort((a, b) => b.timestampMs - a.timestampMs);

  let currentSessionId = 'sess_live_current';
  if (typeof window !== 'undefined') {
    try {
      const existingSid = window.sessionStorage.getItem('collett_active_analytics_sid_v1');
      if (existingSid) {
        currentSessionId = existingSid;
      } else {
        currentSessionId = `sess_live_${Date.now().toString(36)}`;
        window.sessionStorage.setItem('collett_active_analytics_sid_v1', currentSessionId);
      }
    } catch {
      // ignore sessionStorage error
    }
  }

  const defaultStore: VisitorAnalyticsStore = {
    sessionsById: seededSessions,
    eventStream: seededEvents,
    currentSessionId,
    resolvedClientIp: '81.104.172.39',
    resolvedClientIsp: 'Virgin Media / UK Residential Broadband',
    resolvedClientLocation: 'Wellingborough / Raunds, Northamptonshire, UK',
  };

  if (typeof window === 'undefined') return defaultStore;

  try {
    const raw = window.localStorage.getItem(ANALYTICS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(ANALYTICS_STORAGE_KEY, JSON.stringify(defaultStore));
      return defaultStore;
    }
    const parsed = JSON.parse(raw) as Partial<VisitorAnalyticsStore>;
    const mergedSessions: Record<string, VisitorSessionRecord> = {
      ...seededSessions,
      ...(parsed.sessionsById || {}),
    };

    // Mark only currentSessionId as live
    Object.keys(mergedSessions).forEach((sid) => {
      mergedSessions[sid] = {
        ...mergedSessions[sid],
        isCurrentLiveVisitor: sid === currentSessionId,
      };
    });

    const stream = Array.isArray(parsed.eventStream) && parsed.eventStream.length > 0
      ? parsed.eventStream
      : seededEvents;

    return {
      sessionsById: mergedSessions,
      eventStream: stream.slice(0, 250),
      currentSessionId,
      resolvedClientIp: parsed.resolvedClientIp || defaultStore.resolvedClientIp,
      resolvedClientIsp: parsed.resolvedClientIsp || defaultStore.resolvedClientIsp,
      resolvedClientLocation:
        parsed.resolvedClientLocation || defaultStore.resolvedClientLocation,
    };
  } catch {
    return defaultStore;
  }
}

export function saveVisitorAnalyticsStore(store: VisitorAnalyticsStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ANALYTICS_STORAGE_KEY, JSON.stringify(store));
    window.dispatchEvent(new CustomEvent(ANALYTICS_UPDATED_EVENT));
  } catch {
    // ignore quota errors
  }
}

function ensureCurrentLiveSession(
  store: VisitorAnalyticsStore,
  visitorName?: string,
  visitorEmail?: string,
  accessTier?: UserAccessTier | 'guest',
  pageKey = 'home'
): VisitorSessionRecord {
  const sid = store.currentSessionId;
  const existing = store.sessionsById[sid];
  const env = detectBrowserAndOs();
  const pageMeta = APP_PAGE_CATALOG[pageKey] || APP_PAGE_CATALOG.home;
  const nowMs = Date.now();

  if (existing) {
    const updated: VisitorSessionRecord = {
      ...existing,
      ipAddress: store.resolvedClientIp || existing.ipAddress,
      ispNetwork: store.resolvedClientIsp || existing.ispNetwork,
      locationCityRegion: store.resolvedClientLocation || existing.locationCityRegion,
      visitorName: visitorName || existing.visitorName || 'Current Site Visitor (You)',
      visitorEmail: visitorEmail ?? existing.visitorEmail,
      accessTier: accessTier || existing.accessTier || 'guest',
      isCurrentLiveVisitor: true,
      deviceType: env.deviceType,
      osName: env.osName,
      browserName: env.browserName,
      viewportResolution: env.viewportResolution,
      lastActiveMs: nowMs,
      currentPageKey: pageMeta.pageKey,
      currentPageTitle: pageMeta.pageTitle,
    };
    store.sessionsById[sid] = updated;
    return updated;
  }

  const referrer =
    typeof document !== 'undefined' && document.referrer
      ? document.referrer
      : 'Direct / Studio Preview Session';

  const created: VisitorSessionRecord = {
    sessionId: sid,
    ipAddress: store.resolvedClientIp,
    ispNetwork: store.resolvedClientIsp,
    locationCityRegion: store.resolvedClientLocation,
    countryCode: 'GB',
    visitorName: visitorName || 'Current Site Visitor (You)',
    visitorEmail,
    accessTier: accessTier || 'guest',
    isCurrentLiveVisitor: true,
    deviceType: env.deviceType,
    osName: env.osName,
    browserName: env.browserName,
    viewportResolution: env.viewportResolution,
    referrerSource: referrer,
    firstSeenMs: nowMs,
    lastActiveMs: nowMs,
    totalTimeSpentSeconds: 1,
    totalInteractionsCount: 1,
    currentPageKey: pageMeta.pageKey,
    currentPageTitle: pageMeta.pageTitle,
    convertedBooking: false,
    addedToBespokeSchedule: false,
    pagesByKey: {
      [pageMeta.pageKey]: {
        pageKey: pageMeta.pageKey,
        pageTitle: pageMeta.pageTitle,
        pathOrHash: pageMeta.pathOrHash,
        viewsCount: 1,
        timeSpentSeconds: 1,
        maxScrollDepthPct: 25,
        lastVisitedIso: new Date(nowMs).toISOString(),
      },
    },
    recentEvents: [],
  };

  store.sessionsById[sid] = created;
  return created;
}

let ipFetchAttempted = false;

/**
 * Resolves the visitor's real public IP address & network info (with graceful fallback
 * if blocked by browser privacy extensions).
 */
export async function resolveVisitorPublicIp(): Promise<void> {
  if (typeof window === 'undefined' || ipFetchAttempted) return;
  ipFetchAttempted = true;

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 3000);
    const res = await fetch('https://api.ipify.org?format=json', {
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);
    if (res.ok) {
      const data = (await res.json()) as { ip?: string };
      if (data?.ip) {
        const store = loadVisitorAnalyticsStore();
        store.resolvedClientIp = data.ip;
        const current = store.sessionsById[store.currentSessionId];
        if (current) {
          current.ipAddress = data.ip;
          current.recentEvents = current.recentEvents.map((ev) => ({
            ...ev,
            ipAddress: data.ip!,
          }));
        }
        store.eventStream = store.eventStream.map((ev) =>
          ev.sessionId === store.currentSessionId ? { ...ev, ipAddress: data.ip! } : ev
        );
        saveVisitorAnalyticsStore(store);
      }
    }
  } catch {
    // Keep realistic fallback IP if external IP lookup is blocked
  }
}

/**
 * Increments dwell time (in seconds) for the active page/section of the current visitor.
 */
export function recordVisitorPageDwellTick(params: {
  pageKey: string;
  secondsDelta?: number;
  scrollDepthPct?: number;
  visitorName?: string;
  visitorEmail?: string;
  accessTier?: UserAccessTier | 'guest';
}): void {
  const store = loadVisitorAnalyticsStore();
  const delta = params.secondsDelta ?? 1;
  const pageMeta = APP_PAGE_CATALOG[params.pageKey] || APP_PAGE_CATALOG.home;
  const session = ensureCurrentLiveSession(
    store,
    params.visitorName,
    params.visitorEmail,
    params.accessTier,
    pageMeta.pageKey
  );

  session.totalTimeSpentSeconds += delta;
  session.lastActiveMs = Date.now();
  session.currentPageKey = pageMeta.pageKey;
  session.currentPageTitle = pageMeta.pageTitle;

  const existingPage = session.pagesByKey[pageMeta.pageKey];
  if (existingPage) {
    existingPage.timeSpentSeconds += delta;
    if (
      typeof params.scrollDepthPct === 'number' &&
      params.scrollDepthPct > existingPage.maxScrollDepthPct
    ) {
      existingPage.maxScrollDepthPct = Math.min(100, Math.round(params.scrollDepthPct));
    }
    existingPage.lastVisitedIso = new Date().toISOString();
  } else {
    session.pagesByKey[pageMeta.pageKey] = {
      pageKey: pageMeta.pageKey,
      pageTitle: pageMeta.pageTitle,
      pathOrHash: pageMeta.pathOrHash,
      viewsCount: 1,
      timeSpentSeconds: delta,
      maxScrollDepthPct: params.scrollDepthPct ? Math.min(100, Math.round(params.scrollDepthPct)) : 25,
      lastVisitedIso: new Date().toISOString(),
    };
  }

  store.sessionsById[session.sessionId] = session;
  saveVisitorAnalyticsStore(store);
}

/**
 * Logs an application interaction or page navigation event for the current visitor.
 */
export function recordAnalyticsInteraction(params: {
  category: AnalyticsEventCategory;
  pageKey: string;
  actionTitle: string;
  actionDetail: string;
  visitorName?: string;
  visitorEmail?: string;
  accessTier?: UserAccessTier | 'guest';
  markAddedToBespoke?: boolean;
  markConvertedBooking?: boolean;
}): void {
  const store = loadVisitorAnalyticsStore();
  const pageMeta = APP_PAGE_CATALOG[params.pageKey] || APP_PAGE_CATALOG.home;
  const session = ensureCurrentLiveSession(
    store,
    params.visitorName,
    params.visitorEmail,
    params.accessTier,
    pageMeta.pageKey
  );

  const nowMs = Date.now();
  session.lastActiveMs = nowMs;
  session.totalInteractionsCount += 1;

  if (params.category === 'page_view') {
    const existingPage = session.pagesByKey[pageMeta.pageKey];
    if (existingPage) {
      existingPage.viewsCount += 1;
      existingPage.lastVisitedIso = new Date(nowMs).toISOString();
    } else {
      session.pagesByKey[pageMeta.pageKey] = {
        pageKey: pageMeta.pageKey,
        pageTitle: pageMeta.pageTitle,
        pathOrHash: pageMeta.pathOrHash,
        viewsCount: 1,
        timeSpentSeconds: 1,
        maxScrollDepthPct: 25,
        lastVisitedIso: new Date(nowMs).toISOString(),
      };
    }
  }

  if (params.markAddedToBespoke || params.category === 'bespoke_schedule') {
    session.addedToBespokeSchedule = true;
  }
  if (params.markConvertedBooking || params.category === 'booking_checkout') {
    session.convertedBooking = true;
  }

  const newEvent: VisitorInteractionEvent = {
    id: `ev_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
    sessionId: session.sessionId,
    ipAddress: session.ipAddress,
    visitorName: session.visitorName,
    visitorEmail: session.visitorEmail,
    accessTier: session.accessTier,
    timestampMs: nowMs,
    timestampIso: new Date(nowMs).toISOString(),
    category: params.category,
    pageKey: pageMeta.pageKey,
    pageTitle: pageMeta.pageTitle,
    actionTitle: params.actionTitle,
    actionDetail: params.actionDetail,
  };

  session.recentEvents = [newEvent, ...session.recentEvents].slice(0, 60);
  store.sessionsById[session.sessionId] = session;
  store.eventStream = [newEvent, ...store.eventStream].slice(0, 250);

  saveVisitorAnalyticsStore(store);
}

export function resetVisitorAnalyticsToSeed(): VisitorAnalyticsStore {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ANALYTICS_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  const fresh = loadVisitorAnalyticsStore();
  saveVisitorAnalyticsStore(fresh);
  return fresh;
}

export function formatDurationReadable(totalSeconds: number): string {
  const secs = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(secs / 60);
  const remSecs = secs % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${String(remMins).padStart(2, '0')}m ${String(remSecs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}m ${String(remSecs).padStart(2, '0')}s`;
}
