import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Dumbbell,
  Eye,
  Globe,
  MapPin,
  Monitor,
  MousePointerClick,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  UserCheck,
  UserMinus,
  Users,
  Utensils,
} from 'lucide-react';
import {
  ANALYTICS_UPDATED_EVENT,
  AnalyticsEventCategory,
  APP_PAGE_CATALOG,
  formatDurationReadable,
  loadVisitorAnalyticsStore,
  recordAnalyticsInteraction,
  resetVisitorAnalyticsToSeed,
  VisitorAnalyticsStore,
  VisitorInteractionEvent,
  VisitorPageDwellRecord,
  VisitorSessionRecord,
} from '../utils/visitorAnalytics';
import { UserAccessTier } from '../firebase';
import { UkDateInput } from './UkDateInput';
import {
  Booking,
  MealScheduleEntry,
  MealSlotType,
  MemberProfile,
  WorkoutLog,
} from '../types';
import {
  createMealThumbnailDataUri,
  getRelativeIsoDate,
  PREPOPULATED_TEST_BOOKINGS,
  PREPOPULATED_TEST_MEALS,
  PREPOPULATED_TEST_USERS,
  PREPOPULATED_TEST_WORKOUTS,
  PrepopulatedTestUserRecord,
} from '../data/adminTestUsersSeed';

export interface AdminVisitorAnalyticsPanelProps {
  currentUserEmail?: string;
  currentUserName?: string;
  currentAccessTier?: UserAccessTier;
  members?: MemberProfile[];
  bookings?: Booking[];
  mealSchedules?: MealScheduleEntry[];
  workoutLogs?: WorkoutLog[];
  onAdminRecordBooking?: (booking: Booking) => void;
  onAdminUploadMeal?: (meal: MealScheduleEntry) => void;
}

type AnalyticsPeriodKey = 'today' | 'week' | 'month' | 'all';
type ActiveConsoleKey = 'registered' | 'unregistered';
type VisitorDetailTab = 'overview' | 'history' | 'client_profile';

interface AggregatedUniqueIpRecord {
  ipAddress: string;
  isRegistered: boolean;
  accessTier: UserAccessTier | 'guest';
  visitorName: string;
  visitorEmail?: string;
  userId?: string;
  ispNetwork: string;
  locationCityRegion: string;
  deviceType: 'Desktop' | 'Mobile' | 'Tablet';
  osName: string;
  browserName: string;
  viewportResolution: string;
  referrerSource: string;
  isCurrentLiveVisitor: boolean;
  firstSeenMs: number;
  lastActiveMs: number;
  sessionsCount: number;
  totalPageViews: number;
  totalTimeSpentSeconds: number;
  totalInteractionsCount: number;
  convertedBooking: boolean;
  addedToBespokeSchedule: boolean;
  sessions: VisitorSessionRecord[];
  aggregatedPages: VisitorPageDwellRecord[];
  allEvents: VisitorInteractionEvent[];
  categoryCounts: Record<AnalyticsEventCategory, number>;
}

const CATEGORY_BADGE_META: Record<
  AnalyticsEventCategory,
  { label: string; badgeClass: string }
> = {
  page_view: {
    label: 'Page View',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-200',
  },
  dwell_time: {
    label: 'Time on Page',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
  },
  click_interaction: {
    label: 'Button Click',
    badgeClass: 'bg-teal-100 text-teal-900 border-teal-200',
  },
  diary_availability: {
    label: 'Checked Diary',
    badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  },
  bespoke_schedule: {
    label: 'Bespoke Diary',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  booking_checkout: {
    label: 'Booking',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  },
  auth_tier: {
    label: 'Sign In / Auth',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-200',
  },
  fitness_meal_ai: {
    label: 'Fitness / Meal AI',
    badgeClass: 'bg-violet-100 text-violet-900 border-violet-200',
  },
};

function formatDateSlash(isoDateStr?: string): string {
  if (!isoDateStr) return '—';
  const trimmed = isoDateStr.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const day = String(parsed.getDate()).padStart(2, '0');
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const year = parsed.getFullYear();
    return `${day}-${month}-${year}`;
  }
  return trimmed;
}

function formatDateTimeShort(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${day}-${month}-${year}, ${hours}:${mins}`;
  } catch {
    return isoString;
  }
}

function formatMsTimestamp(ms: number): string {
  if (!ms) return '—';
  return formatDateTimeShort(new Date(ms).toISOString());
}

function getTierBadge(tier: UserAccessTier | 'guest') {
  switch (tier) {
    case 'developer':
      return {
        label: 'Developer',
        className: 'bg-amber-100 text-amber-900 border-amber-300',
      };
    case 'admin':
      return {
        label: 'Trainer Admin',
        className: 'bg-amber-100 text-amber-900 border-amber-300',
      };
    case 'paid':
      return {
        label: 'Paying Client (PT)',
        className: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      };
    case 'paying_user':
      return {
        label: 'Paying User (£12.99/mo)',
        className: 'bg-amber-100 text-amber-900 border-amber-300',
      };
    case 'free':
      return {
        label: 'Free User',
        className: 'bg-sky-100 text-sky-900 border-sky-300',
      };
    default:
      return {
        label: 'Unregistered User',
        className: 'bg-slate-200 text-slate-800 border-slate-300',
      };
  }
}

function isSessionRegistered(session: VisitorSessionRecord): boolean {
  return Boolean(session.visitorEmail) || session.accessTier !== 'guest';
}

function aggregateSessionsByUniqueIp(
  sessions: VisitorSessionRecord[]
): AggregatedUniqueIpRecord[] {
  const byIp = new Map<string, VisitorSessionRecord[]>();
  sessions.forEach((session) => {
    const ip = session.ipAddress || 'Unknown IP';
    const existing = byIp.get(ip) || [];
    existing.push(session);
    byIp.set(ip, existing);
  });

  const records: AggregatedUniqueIpRecord[] = [];

  byIp.forEach((ipSessions, ipAddress) => {
    const sortedSessions = [...ipSessions].sort(
      (a, b) => b.lastActiveMs - a.lastActiveMs
    );
    const latest = sortedSessions[0];
    const earliest = sortedSessions[sortedSessions.length - 1];

    const isRegistered = sortedSessions.some((s) => isSessionRegistered(s));
    const registeredSession =
      sortedSessions.find((s) => isSessionRegistered(s)) || latest;

    let totalPageViews = 0;
    let totalTimeSpentSeconds = 0;
    let totalInteractionsCount = 0;
    let convertedBooking = false;
    let addedToBespokeSchedule = false;
    let isCurrentLiveVisitor = false;

    const pageMap = new Map<string, VisitorPageDwellRecord>();
    const allEvents: VisitorInteractionEvent[] = [];
    const categoryCounts: Record<AnalyticsEventCategory, number> = {
      page_view: 0,
      dwell_time: 0,
      click_interaction: 0,
      diary_availability: 0,
      bespoke_schedule: 0,
      booking_checkout: 0,
      auth_tier: 0,
      fitness_meal_ai: 0,
    };

    sortedSessions.forEach((sess) => {
      totalTimeSpentSeconds += sess.totalTimeSpentSeconds;
      totalInteractionsCount += sess.totalInteractionsCount;
      if (sess.convertedBooking) convertedBooking = true;
      if (sess.addedToBespokeSchedule) addedToBespokeSchedule = true;
      if (sess.isCurrentLiveVisitor) isCurrentLiveVisitor = true;

      Object.values(sess.pagesByKey || {}).forEach((p) => {
        totalPageViews += p.viewsCount;
        const existingPage = pageMap.get(p.pageKey);
        if (!existingPage) {
          pageMap.set(p.pageKey, { ...p });
        } else {
          existingPage.viewsCount += p.viewsCount;
          existingPage.timeSpentSeconds += p.timeSpentSeconds;
          existingPage.maxScrollDepthPct = Math.max(
            existingPage.maxScrollDepthPct || 70,
            p.maxScrollDepthPct || 70
          );
          if (
            new Date(p.lastVisitedIso).getTime() >
            new Date(existingPage.lastVisitedIso).getTime()
          ) {
            existingPage.lastVisitedIso = p.lastVisitedIso;
          }
        }
      });

      (sess.recentEvents || []).forEach((ev) => {
        allEvents.push(ev);
        if (categoryCounts[ev.category] !== undefined) {
          categoryCounts[ev.category] += 1;
        }
      });
    });

    allEvents.sort((a, b) => b.timestampMs - a.timestampMs);

    const aggregatedPages = Array.from(pageMap.values()).sort(
      (a, b) => b.timeSpentSeconds - a.timeSpentSeconds
    );

    const firstSeenMs = Math.min(...sortedSessions.map((s) => s.firstSeenMs));
    const lastActiveMs = Math.max(...sortedSessions.map((s) => s.lastActiveMs));

    records.push({
      ipAddress,
      isRegistered,
      accessTier: registeredSession.accessTier,
      visitorName: registeredSession.visitorName,
      visitorEmail: registeredSession.visitorEmail,
      userId: registeredSession.userId,
      ispNetwork: latest.ispNetwork,
      locationCityRegion: latest.locationCityRegion,
      deviceType: latest.deviceType,
      osName: latest.osName,
      browserName: latest.browserName,
      viewportResolution: latest.viewportResolution,
      referrerSource: earliest.referrerSource,
      isCurrentLiveVisitor,
      firstSeenMs,
      lastActiveMs,
      sessionsCount: sortedSessions.length,
      totalPageViews,
      totalTimeSpentSeconds,
      totalInteractionsCount,
      convertedBooking,
      addedToBespokeSchedule,
      sessions: sortedSessions,
      aggregatedPages,
      allEvents,
      categoryCounts,
    });
  });

  return records.sort((a, b) => b.lastActiveMs - a.lastActiveMs);
}

export const AdminVisitorAnalyticsPanel: React.FC<
  AdminVisitorAnalyticsPanelProps
> = ({
  currentUserEmail,
  currentUserName,
  currentAccessTier,
  members = [],
  bookings = [],
  mealSchedules = [],
  workoutLogs = [],
  onAdminRecordBooking,
  onAdminUploadMeal,
}) => {
  const [store, setStore] = useState<VisitorAnalyticsStore>(() =>
    loadVisitorAnalyticsStore()
  );

  // Easy Console Switcher: only show one console at a time so it is clean and user-friendly
  const [activeConsole, setActiveConsole] =
    useState<ActiveConsoleKey>('registered');
  const [periodKey, setPeriodKey] = useState<AnalyticsPeriodKey>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Quick sub-filters for each console
  const [registeredTierFilter, setRegisteredTierFilter] = useState<
    'all' | 'paid' | 'free' | 'admin'
  >('all');
  const [unregisteredQuickFilter, setUnregisteredQuickFilter] = useState<
    'all' | 'tried_booking' | 'repeat_visitors'
  >('all');

  // Selected IP in each console
  const [selectedRegisteredIp, setSelectedRegisteredIp] = useState<string>('');
  const [selectedUnregisteredIp, setSelectedUnregisteredIp] =
    useState<string>('');

  // Active tab inside the right-hand Visitor Detail panel
  const [detailTab, setDetailTab] = useState<VisitorDetailTab>('overview');

  // Trainer Quick Action forms inside Client Profile tab
  const [showBookingForm, setShowBookingForm] = useState(false);
  const [bookingSessionTitle, setBookingSessionTitle] = useState(
    '1-to-1 Personal Training Session'
  );
  const [bookingDate, setBookingDate] = useState(() => getRelativeIsoDate(2));
  const [bookingTimeSlot, setBookingTimeSlot] = useState('09:00');
  const [bookingNotes, setBookingNotes] = useState('');

  const [showMealForm, setShowMealForm] = useState(false);
  const [mealDate, setMealDate] = useState(() => getRelativeIsoDate(0));
  const [mealSlot, setMealSlot] = useState<MealSlotType>('Lunch');
  const [mealDescription, setMealDescription] = useState('');
  const [mealCalories, setMealCalories] = useState('550');
  const [mealProtein, setMealProtein] = useState('42');
  const [mealCarbs, setMealCarbs] = useState('48');
  const [mealFats, setMealFats] = useState('16');
  const [actionToast, setActionToast] = useState<string | null>(null);

  useEffect(() => {
    const refreshStore = () => {
      setStore(loadVisitorAnalyticsStore());
    };
    window.addEventListener(ANALYTICS_UPDATED_EVENT, refreshStore);
    const interval = window.setInterval(refreshStore, 4000);
    return () => {
      window.removeEventListener(ANALYTICS_UPDATED_EVENT, refreshStore);
      window.clearInterval(interval);
    };
  }, []);

  // Merge live props with prepopulated test seed records
  const mergedUsers = useMemo<PrepopulatedTestUserRecord[]>(() => {
    const map = new Map<string, PrepopulatedTestUserRecord>();
    PREPOPULATED_TEST_USERS.forEach((u) => {
      map.set(u.email.toLowerCase(), u);
    });
    members.forEach((m) => {
      if (!m.email) return;
      const key = m.email.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        map.set(key, {
          ...existing,
          displayName: m.displayName || existing.displayName,
          goal: m.goal || existing.goal,
          sessionsCompleted:
            typeof m.sessionsCompleted === 'number'
              ? m.sessionsCompleted
              : existing.sessionsCompleted,
        });
      }
    });
    return Array.from(map.values());
  }, [members]);

  const mergedBookings = useMemo<Booking[]>(() => {
    const byId = new Map<string, Booking>();
    PREPOPULATED_TEST_BOOKINGS.forEach((b) => byId.set(b.id, b));
    bookings.forEach((b) => byId.set(b.id, b));
    return Array.from(byId.values());
  }, [bookings]);

  const mergedMeals = useMemo<MealScheduleEntry[]>(() => {
    const byId = new Map<string, MealScheduleEntry>();
    PREPOPULATED_TEST_MEALS.forEach((m) => byId.set(m.id, m));
    mealSchedules.forEach((m) => byId.set(m.id, m));
    return Array.from(byId.values());
  }, [mealSchedules]);

  const mergedWorkouts = useMemo<WorkoutLog[]>(() => {
    const byId = new Map<string, WorkoutLog>();
    PREPOPULATED_TEST_WORKOUTS.forEach((w) => byId.set(w.id, w));
    workoutLogs.forEach((w) => byId.set(w.id, w));
    return Array.from(byId.values());
  }, [workoutLogs]);

  // Filter sessions by chosen time window
  const periodFilteredSessions = useMemo(() => {
    const nowMs = Date.now();
    const startOfTodayMs = new Date().setHours(0, 0, 0, 0);
    const sevenDaysAgoMs = nowMs - 7 * 24 * 3600 * 1000;
    const thirtyDaysAgoMs = nowMs - 30 * 24 * 3600 * 1000;

    const allSessions = Object.values(store.sessionsById || {});
    return allSessions.filter((session) => {
      const lastActiveMs = session.lastActiveMs;
      if (periodKey === 'today' && lastActiveMs < startOfTodayMs) return false;
      if (periodKey === 'week' && lastActiveMs < sevenDaysAgoMs) return false;
      if (periodKey === 'month' && lastActiveMs < thirtyDaysAgoMs) return false;
      return true;
    });
  }, [store.sessionsById, periodKey]);

  const allIpRecords = useMemo(
    () => aggregateSessionsByUniqueIp(periodFilteredSessions),
    [periodFilteredSessions]
  );

  const registeredIpRecords = useMemo(
    () => allIpRecords.filter((r) => r.isRegistered),
    [allIpRecords]
  );

  const unregisteredIpRecords = useMemo(
    () => allIpRecords.filter((r) => !r.isRegistered),
    [allIpRecords]
  );

  // Filtered list for Console 1 (Registered Users)
  const filteredRegisteredIps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registeredIpRecords.filter((rec) => {
      if (registeredTierFilter === 'paid' && rec.accessTier !== 'paid')
        return false;
      if (registeredTierFilter === 'free' && rec.accessTier !== 'free')
        return false;
      if (
        registeredTierFilter === 'admin' &&
        rec.accessTier !== 'admin' &&
        rec.accessTier !== 'developer'
      ) {
        return false;
      }

      if (q) {
        const hay =
          `${rec.ipAddress} ${rec.visitorName} ${rec.visitorEmail || ''} ${rec.locationCityRegion}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [registeredIpRecords, registeredTierFilter, searchQuery]);

  // Filtered list for Console 2 (Unregistered Visitors)
  const filteredUnregisteredIps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unregisteredIpRecords.filter((rec) => {
      if (
        unregisteredQuickFilter === 'tried_booking' &&
        !rec.convertedBooking &&
        !rec.addedToBespokeSchedule
      ) {
        return false;
      }
      if (
        unregisteredQuickFilter === 'repeat_visitors' &&
        rec.sessionsCount < 2
      ) {
        return false;
      }

      if (q) {
        const hay =
          `${rec.ipAddress} ${rec.visitorName} ${rec.locationCityRegion} ${rec.referrerSource}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unregisteredIpRecords, unregisteredQuickFilter, searchQuery]);

  // Keep a valid selected IP for each console
  useEffect(() => {
    if (
      filteredRegisteredIps.length > 0 &&
      !filteredRegisteredIps.some((r) => r.ipAddress === selectedRegisteredIp)
    ) {
      setSelectedRegisteredIp(filteredRegisteredIps[0].ipAddress);
    }
  }, [filteredRegisteredIps, selectedRegisteredIp]);

  useEffect(() => {
    if (
      filteredUnregisteredIps.length > 0 &&
      !filteredUnregisteredIps.some(
        (r) => r.ipAddress === selectedUnregisteredIp
      )
    ) {
      setSelectedUnregisteredIp(filteredUnregisteredIps[0].ipAddress);
    }
  }, [filteredUnregisteredIps, selectedUnregisteredIp]);

  // Reset detail tab if switching to Unregistered while on 'client_profile'
  useEffect(() => {
    if (activeConsole === 'unregistered' && detailTab === 'client_profile') {
      setDetailTab('overview');
    }
  }, [activeConsole, detailTab]);

  const activeList =
    activeConsole === 'registered'
      ? filteredRegisteredIps
      : filteredUnregisteredIps;

  const selectedIpRecord = useMemo(() => {
    if (activeConsole === 'registered') {
      return (
        filteredRegisteredIps.find(
          (r) => r.ipAddress === selectedRegisteredIp
        ) ||
        filteredRegisteredIps[0] ||
        null
      );
    }
    return (
      filteredUnregisteredIps.find(
        (r) => r.ipAddress === selectedUnregisteredIp
      ) ||
      filteredUnregisteredIps[0] ||
      null
    );
  }, [
    activeConsole,
    filteredRegisteredIps,
    filteredUnregisteredIps,
    selectedRegisteredIp,
    selectedUnregisteredIp,
  ]);

  // Summary metrics for the active console
  const activeSummary = useMemo(() => {
    const sourceRecords =
      activeConsole === 'registered'
        ? registeredIpRecords
        : unregisteredIpRecords;
    const uniqueIps = sourceRecords.length;
    const totalVisits = sourceRecords.reduce(
      (acc, r) => acc + r.sessionsCount,
      0
    );
    const totalPageViews = sourceRecords.reduce(
      (acc, r) => acc + r.totalPageViews,
      0
    );
    const totalSeconds = sourceRecords.reduce(
      (acc, r) => acc + r.totalTimeSpentSeconds,
      0
    );
    const avgTimeSeconds =
      uniqueIps > 0 ? Math.round(totalSeconds / uniqueIps) : 0;

    return {
      uniqueIps,
      totalVisits,
      totalPageViews,
      avgTimeSeconds,
    };
  }, [activeConsole, registeredIpRecords, unregisteredIpRecords]);

  // Match selected Registered IP to their member record if available
  const matchedClientProfile = useMemo(() => {
    if (!selectedIpRecord || !selectedIpRecord.isRegistered) return null;
    return (
      mergedUsers.find(
        (u) =>
          (selectedIpRecord.visitorEmail &&
            u.email.toLowerCase() ===
              selectedIpRecord.visitorEmail.toLowerCase()) ||
          u.ipAddress === selectedIpRecord.ipAddress
      ) || null
    );
  }, [selectedIpRecord, mergedUsers]);

  const clientBookings = useMemo(() => {
    if (!matchedClientProfile) return [];
    return mergedBookings.filter(
      (b) =>
        b.userId === matchedClientProfile.uid ||
        b.userName.toLowerCase() ===
          matchedClientProfile.displayName.toLowerCase()
    );
  }, [matchedClientProfile, mergedBookings]);

  const clientMeals = useMemo(() => {
    if (!matchedClientProfile) return [];
    return mergedMeals.filter(
      (m) =>
        m.userId === matchedClientProfile.uid ||
        m.userName.toLowerCase() ===
          matchedClientProfile.displayName.toLowerCase()
    );
  }, [matchedClientProfile, mergedMeals]);

  const clientWorkouts = useMemo(() => {
    if (!matchedClientProfile) return [];
    return mergedWorkouts.filter(
      (w) =>
        w.userId === matchedClientProfile.uid ||
        w.userName.toLowerCase() ===
          matchedClientProfile.displayName.toLowerCase()
    );
  }, [matchedClientProfile, mergedWorkouts]);

  const handleExportCsv = () => {
    recordAnalyticsInteraction({
      pageKey: 'admin-analytics',
      category: 'click_interaction',
      actionTitle: 'Exported Visitor IP CSV',
      actionDetail: `Exported ${allIpRecords.length} IP records`,
      visitorName: currentUserName,
      visitorEmail: currentUserEmail,
      accessTier: currentAccessTier || 'admin',
    });
    const headers = [
      'Console',
      'Visitor Name',
      'Email',
      'Tier',
      'IP Address',
      'Location',
      'Device',
      'Total Visits',
      'Page Views',
      'Time Spent (Seconds)',
      'First Visit',
      'Last Visit',
    ];
    const rows = allIpRecords.map((r) => [
      r.isRegistered ? 'Registered User' : 'Unregistered Visitor',
      `"${r.visitorName.replace(/"/g, '""')}"`,
      r.visitorEmail || 'Unregistered',
      r.accessTier,
      r.ipAddress,
      `"${r.locationCityRegion}"`,
      `${r.deviceType} (${r.osName})`,
      r.sessionsCount,
      r.totalPageViews,
      r.totalTimeSpentSeconds,
      `"${formatMsTimestamp(r.firstSeenMs)}"`,
      `"${formatMsTimestamp(r.lastActiveMs)}"`,
    ]);

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jsc-visitor-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRefreshData = () => {
    const fresh = resetVisitorAnalyticsToSeed();
    setStore(fresh);
    setActionToast('Visitor & IP logs refreshed.');
    window.setTimeout(() => setActionToast(null), 3500);
  };

  const handleCreateAdminBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedClientProfile) return;
    const newBooking: Booking = {
      id: `bk_admin_${Date.now()}`,
      slotId: `slot_admin_${Date.now()}`,
      offerTitle: bookingSessionTitle,
      dateIso: bookingDate,
      startTime: bookingTimeSlot,
      userId: matchedClientProfile.uid,
      userName: matchedClientProfile.displayName,
      bookingType: 'individual',
      spotsBooked: 1,
      partnerId: '',
      partnerName: bookingNotes.trim(),
      amountPaidPence: 3000,
      paymentRef: `ADMIN-${Date.now().toString().slice(-5)}`,
      status: 'confirmed',
      sharedWithCommunity: true,
      visibility: 'community',
    };
    onAdminRecordBooking?.(newBooking);
    setShowBookingForm(false);
    setBookingNotes('');
    setActionToast(
      `Booking confirmed for ${matchedClientProfile.displayName} on ${formatDateSlash(bookingDate)} at ${bookingTimeSlot}.`
    );
    window.setTimeout(() => setActionToast(null), 4000);
  };

  const handleCreateAdminMeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedClientProfile || !mealDescription.trim()) return;
    const cal = Math.max(0, Number(mealCalories) || 500);
    const pro = Math.max(0, Number(mealProtein) || 35);
    const carb = Math.max(0, Number(mealCarbs) || 45);
    const fat = Math.max(0, Number(mealFats) || 15);

    const newMeal: MealScheduleEntry = {
      id: `meal_admin_${Date.now()}`,
      userId: matchedClientProfile.uid,
      userName: matchedClientProfile.displayName,
      teamName: matchedClientProfile.teamName,
      dateIso: mealDate,
      mealSlot,
      scheduleTitle: `${mealSlot} • Logged by Trainer`,
      itemsSummary: mealDescription.trim(),
      caloriesKcal: cal,
      proteinGrams: pro,
      carbsGrams: carb,
      fatGrams: fat,
      fibreGrams: 8,
      waterLitres: 2.5,
      sharedWithTeam: true,
      visibility: 'community',
      photoDataUrl: createMealThumbnailDataUri(
        mealSlot,
        cal,
        pro,
        '#0f766e',
        '#ecfdf5'
      ),
    };
    onAdminUploadMeal?.(newMeal);
    setShowMealForm(false);
    setMealDescription('');
    setActionToast(`Meal logged for ${matchedClientProfile.displayName}.`);
    window.setTimeout(() => setActionToast(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {actionToast && (
        <div className="bg-emerald-950 text-white px-4 py-3 rounded-xl border border-emerald-700 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2.5 text-sm font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{actionToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionToast(null)}
            className="text-xs font-bold text-emerald-300 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TOP HEADER & CONSOLE SWITCHER */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 text-xs font-bold uppercase tracking-wider">
              <Globe className="w-3.5 h-3.5" />
              Visitor & IP Tracker
            </span>
            <h2 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight mt-1">
              Website Visitors & IP Consoles
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Switch between Console 1 and Console 2 below to view who visited
              your app, their IP address, when they visited, and which pages
              they viewed.
            </p>
          </div>

          {/* Simple Period Filter + Export */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'week', label: '7 Days' },
                  { id: 'month', label: '30 Days' },
                  { id: 'all', label: 'All Time' },
                ] as { id: AnalyticsPeriodKey; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriodKey(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    periodKey === p.id
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={handleRefreshData}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition"
              title="Refresh visitor logs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {/* BIG, USER-FRIENDLY 2-CONSOLE SWITCHER */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={() => setActiveConsole('registered')}
            className={`text-left p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-4 ${
              activeConsole === 'registered'
                ? 'border-emerald-600 bg-emerald-50/70 shadow-sm'
                : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 font-black ${
                  activeConsole === 'registered'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-800">
                    Console 1
                  </span>
                  {activeConsole === 'registered' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-600 text-white">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
                  Registered Members & Clients
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Signed-in Paid & Free members, their IP addresses, pages
                  visited, bookings & meals
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-2xl font-black text-slate-900">
                {registeredIpRecords.length}
              </p>
              <p className="text-[11px] font-bold text-slate-500">Unique IPs</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveConsole('unregistered')}
            className={`text-left p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-4 ${
              activeConsole === 'unregistered'
                ? 'border-amber-500 bg-amber-50/70 shadow-sm'
                : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 font-black ${
                  activeConsole === 'unregistered'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                <UserMinus className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-800">
                    Console 2
                  </span>
                  {activeConsole === 'unregistered' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500 text-slate-950">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
                  Unregistered Guest Visitors
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Anonymous visitors browsing your site without signing in, by
                  IP address
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-2xl font-black text-slate-900">
                {unregisteredIpRecords.length}
              </p>
              <p className="text-[11px] font-bold text-slate-500">Unique IPs</p>
            </div>
          </button>
        </div>
      </div>

      {/* 4 SIMPLE SUMMARY CARDS FOR THE ACTIVE CONSOLE */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Unique Visitors (IPs)</span>
            <Users className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
            {activeSummary.uniqueIps}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {activeConsole === 'registered'
              ? 'Registered member IPs'
              : 'Unregistered guest IPs'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Total Visits</span>
            <Calendar className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
            {activeSummary.totalVisits}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Total browsing sessions recorded
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Pages Viewed</span>
            <Eye className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
            {activeSummary.totalPageViews}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Total pages opened in this console
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Avg. Time on Site</span>
            <Clock className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
            {formatDurationReadable(activeSummary.avgTimeSeconds)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Average time spent per visitor
          </p>
        </div>
      </div>

      {/* MAIN 2-COLUMN WORKSPACE: VISITOR IP LIST (LEFT) + VISITOR DETAILS (RIGHT) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: VISITOR IP LIST */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">
                {activeConsole === 'registered'
                  ? `Console 1 · Registered Users (${filteredRegisteredIps.length})`
                  : `Console 2 · Unregistered Visitors (${filteredUnregisteredIps.length})`}
              </h3>
              <span className="text-xs font-bold text-slate-500">
                Click an IP to inspect
              </span>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, IP address, or city..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
              />
            </div>

            {/* Simple Filter Buttons */}
            {activeConsole === 'registered' ? (
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Members' },
                    { id: 'paid', label: 'Paid Members' },
                    { id: 'free', label: 'Free Members' },
                    { id: 'admin', label: 'Admins' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRegisteredTierFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                      registeredTierFilter === tab.id
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Guests' },
                    { id: 'tried_booking', label: 'Clicked Booking / Diary' },
                    { id: 'repeat_visitors', label: '2+ Visits' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setUnregisteredQuickFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                      unregisteredQuickFilter === tab.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Scrollable Visitor List */}
          <div className="divide-y divide-slate-200 max-h-[620px] overflow-y-auto">
            {activeList.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No visitors match your current filter.
              </div>
            ) : (
              activeList.map((rec) => {
                const isSelected =
                  selectedIpRecord?.ipAddress === rec.ipAddress;
                const badge = getTierBadge(rec.accessTier);

                return (
                  <button
                    key={rec.ipAddress}
                    type="button"
                    onClick={() => {
                      if (activeConsole === 'registered') {
                        setSelectedRegisteredIp(rec.ipAddress);
                      } else {
                        setSelectedUnregisteredIp(rec.ipAddress);
                      }
                    }}
                    className={`w-full text-left p-4 transition flex items-start justify-between gap-3 ${
                      isSelected
                        ? 'bg-emerald-50/90 border-l-4 border-l-emerald-600'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-sm text-slate-900 truncate">
                          {rec.visitorName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {rec.isCurrentLiveVisitor && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Online Now
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-700">
                        <span>IP: {rec.ipAddress}</span>
                        <span className="text-slate-400">•</span>
                        <span className="font-sans font-medium text-slate-600 truncate">
                          {rec.locationCityRegion}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500">
                        Last visited:{' '}
                        <span className="font-semibold text-slate-700">
                          {formatMsTimestamp(rec.lastActiveMs)}
                        </span>
                      </p>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-black">
                        {rec.sessionsCount}{' '}
                        {rec.sessionsCount === 1 ? 'visit' : 'visits'}
                      </span>
                      <p className="text-xs font-bold text-slate-500">
                        {formatDurationReadable(rec.totalTimeSpentSeconds)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: SELECTED VISITOR DETAIL CARD */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {!selectedIpRecord ? (
            <div className="p-12 text-center text-slate-500 text-sm">
              Select a visitor from the list on the left to view their visit
              history and pages viewed.
            </div>
          ) : (
            <div>
              {/* Visitor Summary Banner */}
              <div className="p-5 sm:p-6 border-b border-slate-200 bg-slate-50/60">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg sm:text-xl font-black text-slate-900">
                        {selectedIpRecord.visitorName}
                      </h3>
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-xs font-bold border ${
                          getTierBadge(selectedIpRecord.accessTier).className
                        }`}
                      >
                        {getTierBadge(selectedIpRecord.accessTier).label}
                      </span>
                    </div>

                    {selectedIpRecord.visitorEmail && (
                      <p className="text-xs font-bold text-slate-600 mt-0.5">
                        {selectedIpRecord.visitorEmail}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        IP: {selectedIpRecord.ipAddress}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {selectedIpRecord.locationCityRegion}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {selectedIpRecord.deviceType === 'Mobile' ? (
                          <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <Monitor className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        {selectedIpRecord.deviceType} •{' '}
                        {selectedIpRecord.browserName}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4 Quick Facts for this specific IP */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <p className="text-[11px] font-bold text-slate-500">
                      First Visited
                    </p>
                    <p className="text-xs font-black text-slate-900 mt-0.5">
                      {formatMsTimestamp(selectedIpRecord.firstSeenMs)}
                    </p>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <p className="text-[11px] font-bold text-slate-500">
                      Last Visited
                    </p>
                    <p className="text-xs font-black text-slate-900 mt-0.5">
                      {formatMsTimestamp(selectedIpRecord.lastActiveMs)}
                    </p>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <p className="text-[11px] font-bold text-slate-500">
                      Total Visits
                    </p>
                    <p className="text-sm font-black text-slate-900 mt-0.5">
                      {selectedIpRecord.sessionsCount} sessions (
                      {selectedIpRecord.totalPageViews} pages)
                    </p>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <p className="text-[11px] font-bold text-slate-500">
                      Total Time Spent
                    </p>
                    <p className="text-sm font-black text-slate-900 mt-0.5">
                      {formatDurationReadable(
                        selectedIpRecord.totalTimeSpentSeconds
                      )}
                    </p>
                  </div>
                </div>

                {/* Simple Detail Sub-Tabs */}
                <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setDetailTab('overview')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black transition ${
                      detailTab === 'overview'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    1. Pages Visited & Time Spent
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('history')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black transition ${
                      detailTab === 'history'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    2. Visit Dates & Recent Actions
                  </button>
                  {selectedIpRecord.isRegistered && (
                    <button
                      type="button"
                      onClick={() => setDetailTab('client_profile')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black transition ${
                        detailTab === 'client_profile'
                          ? 'bg-emerald-700 text-white'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      3. Bookings & Meals ({clientBookings.length} /{' '}
                      {clientMeals.length})
                    </button>
                  )}
                </div>
              </div>

              {/* TAB CONTENT */}
              <div className="p-5 sm:p-6 space-y-6">
                {/* TAB 1: PAGES VISITED & TIME SPENT */}
                {detailTab === 'overview' && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-black text-slate-900">
                        Pages Viewed by {selectedIpRecord.visitorName}
                      </h4>
                      <p className="text-xs text-slate-500">
                        Shows every page this IP address visited and how long
                        they spent on each page.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {selectedIpRecord.aggregatedPages.map((page) => {
                        const maxDwell = Math.max(
                          ...selectedIpRecord.aggregatedPages.map(
                            (p) => p.timeSpentSeconds
                          ),
                          1
                        );
                        const pct = Math.min(
                          100,
                          Math.max(
                            8,
                            Math.round((page.timeSpentSeconds / maxDwell) * 100)
                          )
                        );
                        const catalogEntry = APP_PAGE_CATALOG[page.pageKey];

                        return (
                          <div
                            key={page.pageKey}
                            className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <span className="text-sm font-black text-slate-900">
                                  {page.pageTitle ||
                                    catalogEntry?.pageTitle ||
                                    page.pageKey}
                                </span>
                                <span className="ml-2 text-xs text-slate-500">
                                  Last viewed:{' '}
                                  {formatDateTimeShort(page.lastVisitedIso)}
                                </span>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="text-xs font-black text-slate-900">
                                  {formatDurationReadable(
                                    page.timeSpentSeconds
                                  )}
                                </span>
                                <span className="text-xs text-slate-500 ml-1.5">
                                  ({page.viewsCount}{' '}
                                  {page.viewsCount === 1 ? 'view' : 'views'})
                                </span>
                              </div>
                            </div>

                            <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-600"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* TAB 2: VISIT DATES & RECENT ACTIONS */}
                {detailTab === 'history' && (
                  <div className="space-y-6">
                    {/* Visit Dates List */}
                    <div className="space-y-3">
                      <h4 className="text-sm font-black text-slate-900">
                        When They Visited ({selectedIpRecord.sessions.length}{' '}
                        Sessions)
                      </h4>
                      <div className="space-y-2">
                        {selectedIpRecord.sessions.map((sess, idx) => {
                          const sessPagesCount = Object.values(
                            sess.pagesByKey || {}
                          ).reduce((sum, p) => sum + p.viewsCount, 0);
                          return (
                            <div
                              key={sess.sessionId}
                              className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2.5">
                                <span className="px-2 py-0.5 rounded bg-slate-100 font-black text-slate-700">
                                  Visit #
                                  {selectedIpRecord.sessions.length - idx}
                                </span>
                                <span className="font-bold text-slate-900">
                                  {formatMsTimestamp(sess.firstSeenMs)}
                                </span>
                                <span className="text-slate-500">
                                  via {sess.referrerSource}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 font-bold text-slate-700">
                                <span>{sessPagesCount} pages</span>
                                <span>•</span>
                                <span>
                                  {formatDurationReadable(
                                    sess.totalTimeSpentSeconds
                                  )}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Recent Clicks & Actions */}
                    <div className="space-y-3">
                      <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                        <MousePointerClick className="w-4 h-4 text-emerald-600" />
                        Recent Clicks & Activity (
                        {selectedIpRecord.allEvents.length})
                      </h4>
                      <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl max-h-80 overflow-y-auto">
                        {selectedIpRecord.allEvents
                          .slice(0, 25)
                          .map((ev) => {
                            const meta =
                              CATEGORY_BADGE_META[ev.category] ||
                              CATEGORY_BADGE_META.page_view;
                            return (
                              <div
                                key={ev.id}
                                className="p-3 flex items-start justify-between gap-3 text-xs"
                              >
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${meta.badgeClass}`}
                                    >
                                      {meta.label}
                                    </span>
                                    <span className="font-bold text-slate-900">
                                      {ev.actionTitle}
                                    </span>
                                  </div>
                                  {ev.actionDetail && (
                                    <p className="text-slate-500">
                                      {ev.actionDetail}
                                    </p>
                                  )}
                                </div>
                                <span className="text-slate-500 shrink-0 font-medium">
                                  {formatDateTimeShort(ev.timestampIso)}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: CLIENT PROFILE, BOOKINGS & MEALS (REGISTERED USERS) */}
                {detailTab === 'client_profile' &&
                  selectedIpRecord.isRegistered && (
                    <div className="space-y-6">
                      {matchedClientProfile ? (
                        <>
                          {/* Member Goal & Quick Actions */}
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                              <p className="text-xs font-bold text-slate-500">
                                Training Goal & Squad
                              </p>
                              <p className="text-sm font-black text-slate-900 mt-0.5">
                                {matchedClientProfile.goal} •{' '}
                                {matchedClientProfile.teamName}
                              </p>
                              <p className="text-xs text-slate-600 mt-0.5">
                                Sessions Completed:{' '}
                                <span className="font-bold text-slate-900">
                                  {matchedClientProfile.sessionsCompleted}
                                </span>{' '}
                                • Phone: {matchedClientProfile.phone}
                              </p>
                            </div>

                            <div className="flex flex-wrap gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setShowBookingForm(!showBookingForm);
                                  setShowMealForm(false);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Record Booking
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setShowMealForm(!showMealForm);
                                  setShowBookingForm(false);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                              >
                                <Utensils className="w-3.5 h-3.5" />
                                Log Meal
                              </button>
                            </div>
                          </div>

                          {/* Quick Record Booking Form */}
                          {showBookingForm && (
                            <form
                              onSubmit={handleCreateAdminBooking}
                              className="p-4 rounded-xl border-2 border-emerald-600 bg-emerald-50/40 space-y-3"
                            >
                              <h5 className="text-xs font-black uppercase tracking-wider text-emerald-900">
                                Record New Session for{' '}
                                {matchedClientProfile.displayName}
                              </h5>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <input
                                  type="text"
                                  value={bookingSessionTitle}
                                  onChange={(e) =>
                                    setBookingSessionTitle(e.target.value)
                                  }
                                  placeholder="Session Title"
                                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                                />
                                <UkDateInput
                                  value={bookingDate}
                                  onChange={(e) =>
                                    setBookingDate(e.target.value)
                                  }
                                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                                />
                                <input
                                  type="text"
                                  value={bookingTimeSlot}
                                  onChange={(e) =>
                                    setBookingTimeSlot(e.target.value)
                                  }
                                  placeholder="09:00"
                                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                                />
                              </div>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setShowBookingForm(false)}
                                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Save Booking
                                </button>
                              </div>
                            </form>
                          )}

                          {/* Quick Log Meal Form */}
                          {showMealForm && (
                            <form
                              onSubmit={handleCreateAdminMeal}
                              className="p-4 rounded-xl border-2 border-slate-800 bg-slate-50 space-y-3"
                            >
                              <h5 className="text-xs font-black uppercase tracking-wider text-slate-900">
                                Log Meal for {matchedClientProfile.displayName}
                              </h5>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <select
                                  value={mealSlot}
                                  onChange={(e) =>
                                    setMealSlot(e.target.value as MealSlotType)
                                  }
                                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                                >
                                  <option value="Breakfast">Breakfast</option>
                                  <option value="Mid-Morning Fuel">
                                    Mid-Morning Fuel
                                  </option>
                                  <option value="Lunch">Lunch</option>
                                  <option value="Pre/Post-Workout">
                                    Pre/Post-Workout
                                  </option>
                                  <option value="Dinner">Dinner</option>
                                  <option value="Snack">Snack</option>
                                </select>
                                <UkDateInput
                                  value={mealDate}
                                  onChange={(e) => setMealDate(e.target.value)}
                                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                                />
                                <input
                                  type="number"
                                  value={mealCalories}
                                  onChange={(e) =>
                                    setMealCalories(e.target.value)
                                  }
                                  placeholder="Calories (kcal)"
                                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                                />
                              </div>
                              <input
                                type="text"
                                value={mealDescription}
                                onChange={(e) =>
                                  setMealDescription(e.target.value)
                                }
                                placeholder="Meal description (e.g. Grilled chicken breast, basmati rice & broccoli)"
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                              />
                              <div className="grid grid-cols-3 gap-2">
                                <input
                                  type="number"
                                  value={mealProtein}
                                  onChange={(e) =>
                                    setMealProtein(e.target.value)
                                  }
                                  placeholder="Protein (g)"
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                                />
                                <input
                                  type="number"
                                  value={mealCarbs}
                                  onChange={(e) => setMealCarbs(e.target.value)}
                                  placeholder="Carbs (g)"
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                                />
                                <input
                                  type="number"
                                  value={mealFats}
                                  onChange={(e) => setMealFats(e.target.value)}
                                  placeholder="Fats (g)"
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                                />
                              </div>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setShowMealForm(false)}
                                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Save Meal
                                </button>
                              </div>
                            </form>
                          )}

                          {/* Client Bookings List */}
                          <div className="space-y-2">
                            <h5 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                              PT Bookings ({clientBookings.length})
                            </h5>
                            {clientBookings.length === 0 ? (
                              <p className="text-xs text-slate-500">
                                No bookings recorded yet.
                              </p>
                            ) : (
                              <div className="space-y-2">
                                {clientBookings.map((b) => (
                                  <div
                                    key={b.id}
                                    className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                                  >
                                    <div>
                                      <p className="font-black text-slate-900">
                                        {b.offerTitle}
                                      </p>
                                      <p className="text-slate-500">
                                        {formatDateSlash(b.dateIso)} at{' '}
                                        {b.startTime}
                                      </p>
                                    </div>
                                    <span className="px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-900 font-bold uppercase text-[10px]">
                                      {b.status}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Client Logged Meals & Workouts Summary */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <h5 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                <Utensils className="w-3.5 h-3.5 text-amber-600" />
                                Recent Meals ({clientMeals.length})
                              </h5>
                              {clientMeals.slice(0, 4).map((m) => (
                                <div
                                  key={m.id}
                                  className="p-2.5 rounded-xl border border-slate-200 text-xs"
                                >
                                  <div className="flex justify-between font-bold text-slate-900">
                                    <span>{m.mealSlot}</span>
                                    <span>{formatDateSlash(m.dateIso)}</span>
                                  </div>
                                  <p className="text-slate-600 truncate mt-0.5">
                                    {m.itemsSummary}
                                  </p>
                                </div>
                              ))}
                            </div>

                            <div className="space-y-2">
                              <h5 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                <Dumbbell className="w-3.5 h-3.5 text-indigo-600" />
                                Logged Workouts ({clientWorkouts.length})
                              </h5>
                              {clientWorkouts.slice(0, 4).map((w) => (
                                <div
                                  key={w.id}
                                  className="p-2.5 rounded-xl border border-slate-200 text-xs"
                                >
                                  <div className="flex justify-between font-bold text-slate-900">
                                    <span>{w.exerciseName}</span>
                                    <span>{formatDateSlash(w.dateIso)}</span>
                                  </div>
                                  <p className="text-slate-600 mt-0.5">
                                    {w.sets} sets × {w.reps} reps @ {w.weightKg}
                                    kg
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="p-6 rounded-xl border border-slate-200 text-xs text-slate-600">
                          Signed-in account for{' '}
                          <span className="font-bold text-slate-900">
                            {selectedIpRecord.visitorName}
                          </span>{' '}
                          ({selectedIpRecord.visitorEmail || 'No email'}). Use
                          the tabs above to review their pages visited and
                          session dates.
                        </div>
                      )}
                    </div>
                  )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
