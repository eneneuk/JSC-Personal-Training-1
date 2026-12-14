import React, { useEffect, useMemo, useState } from 'react';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';
import { AdminVisitorTrialBannerControls } from './AdminVisitorTrialBannerControls';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Dumbbell,
  Edit3,
  ExternalLink,
  Filter,
  Flag,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Monitor,
  MousePointerClick,
  Plus,
  RefreshCw,
  RotateCcw,
  Ruler,
  Save,
  Scale,
  Search,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  Booking,
  CommonExerciseName,
  CycleLogEntry,
  FitnessProgressEntry,
  MealScheduleEntry,
  MemberGoal,
  MemberProfile,
  RunLogEntry,
  WorkoutLog,
} from '../types';
import {
  ADMIN_EMAIL,
  DEVELOPER_ADMIN_EMAIL,
  adminDeleteUserAccount,
  DEFAULT_FREE_USER_UID,
  EMAIL_AUTH_STATE_EVENT,
  fetchAdminServerUsers,
  isAdminDeletedUser,
  isDeletedLegacyUser,
  isProtectedAdminAccount,
  loadLocalEmailAccounts,
  loadPayingSubscriberEmails,
  LocalEmailAccountRecord,
  PAYING_SUBSCRIBER_EMAILS_STORAGE_KEY,
  UserAccessTier,
} from '../firebase';
import {
  ALL_DAYS_OF_WEEK,
  AdminRoutineExercisesCatalogManager,
  buildSuggestedWeeklyRoutineForProfile,
  computePersonalizedPresetWeight,
  DayOfWeekName,
  getDefaultSelectedTrainingDays,
  loadGlobalPreselectedExercises,
  PlannedDayRoutine,
  PlannedRoutineExerciseItem,
  PreselectedExercisePreset,
  WeeklyRoutinePlanMap,
} from './ClientWorkoutRoutinePlannerTab';
import {
  ClientComprehensiveProfileData,
  ClientQuestionnaireVersionSnapshot,
  createQuestionnaireSnapshotFromProfile,
  formatSecondsToMmSs,
  loadAllClientComprehensiveProfiles,
  saveAllClientComprehensiveProfiles,
  WeeklyMeasurementCheckIn,
  WorkoutRoutineChangeHistoryEntry,
} from './ClientProfilePage';
import {
  adminGrant14DayFreeAccess,
  adminRevoke14DayFreeAccess,
  ensureStandardSignup7DayTrialRecord,
  evaluateUserFitnessTracker2Access,
  FT2_ACCESS_UPDATED_EVENT,
  isCurrentUserAuthorizedAdmin,
  loadFitnessTracker2AccessRequests,
} from '../utils/fitnessTracker2Access';
import { AdminFitnessTracker2AccessManager } from './FitnessTracker2Page';
import { AdminFairUsageGauge } from './AdminFairUsageGauge';
import {
  FairUsageSnapshot,
  fetchAllAdminFairUsageSnapshots,
  resolveUserFairUsageSummary,
} from '../utils/fairUsageClient';
import { PREPOPULATED_TEST_USERS } from '../data/adminTestUsersSeed';
import {
  ANALYTICS_UPDATED_EVENT,
  AnalyticsEventCategory,
  APP_PAGE_CATALOG,
  formatDurationReadable,
  loadVisitorAnalyticsStore,
  VisitorAnalyticsStore,
  VisitorInteractionEvent,
  VisitorPageDwellRecord,
  VisitorSessionRecord,
} from '../utils/visitorAnalytics';

type RoutineGoalSplitOption = MemberGoal | 'Chest, Arms, Legs & Glutes Split';

const EMAIL_ACCOUNTS_STORAGE_KEY = 'collett_email_accounts_v1';
const PAID_USER_EMAILS_STORAGE_KEY = 'collett_paid_user_emails_v1';

function parseUnknownTimestampMs(val: unknown): number | null {
  if (val == null) return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      const n = Number(trimmed);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
    const ms = Date.parse(trimmed);
    return Number.isNaN(ms) || ms <= 0 ? null : ms;
  }
  if (val instanceof Date) {
    const ms = val.getTime();
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  if (typeof val === 'object') {
    const maybe = val as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      const ms = maybe.toMillis();
      return Number.isFinite(ms) && ms > 0 ? ms : null;
    }
    if (typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) {
      return maybe.seconds > 0 ? Math.round(maybe.seconds * 1000) : null;
    }
  }
  return null;
}

function resolveUserJoinedAtMs(params: {
  uid: string;
  email: string;
  displayName?: string;
  accounts: LocalEmailAccountRecord[];
  members?: MemberProfile[];
  ft2Requests?: ReturnType<typeof loadFitnessTracker2AccessRequests>;
  profilesByUid?: Record<string, ClientComprehensiveProfileData>;
  bookings?: Booking[];
  workoutLogs?: WorkoutLog[];
}): number | null {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanUid = params.uid.trim();
  const nameLower = (params.displayName || '').trim().toLowerCase();
  const candidates: number[] = [];

  const pushCandidate = (val: unknown) => {
    const ms = parseUnknownTimestampMs(val);
    if (ms !== null) candidates.push(ms);
  };

  // 1. Seeded registered date if this user is one of the prepopulated accounts
  const seedMatch = PREPOPULATED_TEST_USERS.find(
    (s) => s.uid === cleanUid || s.email.trim().toLowerCase() === cleanEmail
  );
  if (seedMatch) pushCandidate(seedMatch.registeredAtIso);

  // 2. Local email account record createdAt
  const accMatch = params.accounts.find(
    (a) => a.uid === cleanUid || a.email.trim().toLowerCase() === cleanEmail
  );
  if (accMatch) pushCandidate(accMatch.createdAt);

  // 3. Firestore member profile createdAt
  if (params.members) {
    const memMatch = params.members.find(
      (m) => m.uid === cleanUid || (m.email || '').trim().toLowerCase() === cleanEmail
    );
    if (memMatch) pushCandidate(memMatch.createdAt);
  }

  // 4. FT2 access request requestedAtMs
  if (params.ft2Requests) {
    params.ft2Requests.forEach((req) => {
      if (req.uid === cleanUid || req.email.trim().toLowerCase() === cleanEmail) {
        pushCandidate(req.requestedAtMs);
      }
    });
  }

  // 5. Profile baseline date fallback
  const prof = params.profilesByUid?.[cleanUid];
  if (prof?.baselineRecordedDateIso) {
    pushCandidate(prof.baselineRecordedDateIso);
  }

  // 6. Earliest booking or workout log date fallback
  if (params.bookings) {
    params.bookings.forEach((b) => {
      if (
        b.userId === cleanUid ||
        b.partnerId === cleanUid ||
        (nameLower && b.userName.trim().toLowerCase() === nameLower)
      ) {
        pushCandidate(b.dateIso);
      }
    });
  }
  if (params.workoutLogs) {
    params.workoutLogs.forEach((w) => {
      if (w.userId === cleanUid || (nameLower && w.userName.trim().toLowerCase() === nameLower)) {
        pushCandidate(w.dateIso);
      }
    });
  }

  if (candidates.length === 0) return null;
  return Math.min(...candidates);
}

interface CoachSessionPreset {
  id: string;
  title: string;
  goalCategory: MemberGoal;
  summary: string;
  exercises: {
    exerciseName: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
  }[];
}

const COACH_SESSION_PRESETS: CoachSessionPreset[] = [
  {
    id: 'preset_barbell_foundation',
    title: 'Barbell Strength Foundation (Compound 4)',
    goalCategory: 'Strength Training',
    summary: 'Squat, Bench Press, Trap-Bar Deadlift & Overhead Press progressive overload block',
    exercises: [
      {
        exerciseName: 'Barbell Back Squat',
        sets: 4,
        reps: 6,
        weightKg: 85,
        notes: 'Coach prescribed: 3-second eccentric, drive knees out on ascent.',
      },
      {
        exerciseName: 'Barbell Bench Press',
        sets: 4,
        reps: 8,
        weightKg: 65,
        notes: 'Coach prescribed: controlled pause on chest, full scapular retraction.',
      },
      {
        exerciseName: 'Trap-Bar Deadlift',
        sets: 3,
        reps: 5,
        weightKg: 110,
        notes: 'Coach prescribed: neutral spine, crisp lockout at top.',
      },
      {
        exerciseName: 'Overhead Barbell Press',
        sets: 3,
        reps: 8,
        weightKg: 42,
        notes: 'Coach prescribed: brace glutes and core throughout press.',
      },
    ],
  },
  {
    id: 'preset_glutes_lower_power',
    title: 'Lower Body & Glute Hypertrophy Session',
    goalCategory: 'Strength Training',
    summary: 'Hip Thrust, Romanian Deadlift, Bulgarian Split Squat & Goblet Squat',
    exercises: [
      {
        exerciseName: 'Barbell Hip Thrust',
        sets: 4,
        reps: 10,
        weightKg: 90,
        notes: 'Coach prescribed: 2-second peak glute squeeze at top of each rep.',
      },
      {
        exerciseName: 'Romanian Deadlift (RDL)',
        sets: 4,
        reps: 8,
        weightKg: 75,
        notes: 'Coach prescribed: hinge hips back, maintain slight knee bend.',
      },
      {
        exerciseName: 'Dumbbell Bulgarian Split Squat',
        sets: 3,
        reps: 10,
        weightKg: 24,
        notes: 'Coach prescribed: 10 reps each leg, torso slightly leaned forward.',
      },
    ],
  },
  {
    id: 'preset_metabolic_fat_loss',
    title: 'Metabolic Fat-Loss & Kettlebell Conditioning',
    goalCategory: 'Weight Loss & Nutrition',
    summary: 'High-output kettlebell, sled & full-body resistance circuit for calorie burn',
    exercises: [
      {
        exerciseName: 'Kettlebell Swings',
        sets: 4,
        reps: 15,
        weightKg: 24,
        notes: 'Coach prescribed: explosive hip snap, 45s rest between sets.',
      },
      {
        exerciseName: 'Goblet Squat',
        sets: 4,
        reps: 12,
        weightKg: 24,
        notes: 'Coach prescribed: full depth, upright chest.',
      },
      {
        exerciseName: 'Dumbbell Incline Press',
        sets: 3,
        reps: 12,
        weightKg: 30,
        notes: 'Coach prescribed: superset with rows for metabolic density.',
      },
      {
        exerciseName: 'Seated Cable Row',
        sets: 3,
        reps: 12,
        weightKg: 55,
        notes: 'Coach prescribed: squeeze shoulder blades together for 1s.',
      },
    ],
  },
  {
    id: 'preset_running_strength',
    title: '5K Runner Strength & Single-Leg Stability',
    goalCategory: 'Running Club',
    summary: 'Posterior chain & knee-resilience routine for Irchester Parkrun & 5K squad',
    exercises: [
      {
        exerciseName: 'Trap-Bar Deadlift',
        sets: 3,
        reps: 6,
        weightKg: 95,
        notes: 'Coach prescribed: build stride power without excessive soreness.',
      },
      {
        exerciseName: 'Walking Dumbbell Lunges',
        sets: 3,
        reps: 12,
        weightKg: 20,
        notes: 'Coach prescribed: stable knee tracking for trail and road running.',
      },
      {
        exerciseName: 'Standing Calf Raises',
        sets: 4,
        reps: 15,
        weightKg: 40,
        notes: 'Coach prescribed: Achilles and calf tendon resilience.',
      },
    ],
  },
];

// Consolidated helper types & functions shared across User Access & Client Management

interface SessionTypeBreakdownRow {
  typeKey: string;
  typeLabel: string;
  categoryBadge: string;
  attendedCount: number;
  upcomingCount: number;
  totalCount: number;
  totalHours: number;
  totalPaidPence: number;
  lastOrNextDateIso: string;
}

function classifyBookingSessionType(booking: Booking): {
  typeKey: string;
  typeLabel: string;
  categoryBadge: string;
  hours: number;
} {
  const titleLower = (booking.offerTitle || '').toLowerCase();
  const slotLower = (booking.slotId || '').toLowerCase();

  if (
    titleLower.includes('consultation') ||
    titleLower.includes('intro') && titleLower.includes('100') ||
    slotLower.startsWith('pt_intro6_')
  ) {
    return {
      typeKey: 'intro_package_1to1',
      typeLabel: 'Free 30-Min Consultation + 4hr 1-1 PT Intro Offer',
      categoryBadge: 'Intro Offer (£100)',
      hours: titleLower.includes('30') ? 0.5 : 1,
    };
  }
  if (titleLower.includes('barbell') && !titleLower.includes('raunds') && !titleLower.includes('group')) {
    return {
      typeKey: 'intro_barbell',
      typeLabel: 'Introduction to Barbell',
      categoryBadge: 'Fitness Class (Max 5)',
      hours: 1,
    };
  }
  if (
    titleLower.includes('circuit training') ||
    titleLower.includes('introduction to hydrox') ||
    titleLower.includes('introduction to hyrox') ||
    ((titleLower.includes('hydrox') || titleLower.includes('hyrox')) && !titleLower.includes('1-to-1'))
  ) {
    return {
      typeKey: 'intro_circuit',
      typeLabel: 'Introduction to Circuit Training',
      categoryBadge: 'Fitness Class (Max 5)',
      hours: 1,
    };
  }
  if (
    titleLower.includes('upper body') ||
    titleLower.includes('introduction to lifting') ||
    titleLower.includes('learn to lift')
  ) {
    return {
      typeKey: 'intro_sc_upper',
      typeLabel: 'Introduction to Strength and Conditioning (Upper body)',
      categoryBadge: 'Fitness Class (Max 5)',
      hours: 1,
    };
  }
  if (
    titleLower.includes('lower body') ||
    titleLower.includes('introduction to strength') ||
    (titleLower.includes('strength & conditioning') && !titleLower.includes('raunds') && !titleLower.includes('group')) ||
    (titleLower.includes('strength and conditioning') && !titleLower.includes('raunds') && !titleLower.includes('group'))
  ) {
    return {
      typeKey: 'intro_sc_lower',
      typeLabel: 'Introduction to Strength and Conditioning (Lower body)',
      categoryBadge: 'Fitness Class (Max 5)',
      hours: 1,
    };
  }
  if (
    booking.bookingType === 'group' ||
    booking.bookingType === 'duo' ||
    titleLower.includes('group') ||
    titleLower.includes('squad') ||
    slotLower.includes('group')
  ) {
    return {
      typeKey: 'group_session',
      typeLabel: 'Group / Squad Training Session',
      categoryBadge: 'Group Session (£6/hr)',
      hours: 1,
    };
  }
  return {
    typeKey: 'one_to_one_pt',
    typeLabel: '1-to-1 Personal Training Session',
    categoryBadge: '1-to-1 PT (£25/hr)',
    hours: 1,
  };
}

function computeClientBookingsSummaryHelper(
  client: {
    uid: string;
    displayName: string;
    sessionsCompleted: number;
    goal: MemberGoal;
  },
  bookings: Booking[],
  todayIso: string
) {
  const nameLower = client.displayName.trim().toLowerCase();
  const matchedBookings = bookings
    .filter(
      (b) =>
        b.status === 'confirmed' &&
        (b.userId === client.uid ||
          b.partnerId === client.uid ||
          (nameLower && b.userName.trim().toLowerCase() === nameLower))
    )
    .sort((a, b) => {
      const cmp = b.dateIso.localeCompare(a.dateIso);
      return cmp !== 0 ? cmp : b.startTime.localeCompare(a.startTime);
    });

  const pastBookings = matchedBookings.filter((b) => b.dateIso <= todayIso);
  const upcomingBookings = matchedBookings
    .filter((b) => b.dateIso > todayIso)
    .sort((a, b) => a.dateIso.localeCompare(b.dateIso));

  const extraHistoricalCount = Math.max(0, (client.sessionsCompleted || 0) - pastBookings.length);
  const synthesizedHistoricalBookings: Booking[] = [];

  const historicalTemplates =
    client.goal === 'Strength Training'
      ? [
          { title: '1-to-1 Personal Training (6am–8pm)', price: 2500, type: 'individual' as const },
          { title: 'Introduction to Barbell', price: 1500, type: 'individual' as const },
          { title: '1-to-1 Personal Training (6am–8pm)', price: 2500, type: 'individual' as const },
          { title: 'Introduction to Strength and Conditioning (Upper body)', price: 1500, type: 'individual' as const },
        ]
      : client.goal === 'Weight Loss & Nutrition'
        ? [
            { title: '1-to-1 Personal Training (6am–8pm)', price: 2500, type: 'individual' as const },
            { title: 'Introduction to Strength and Conditioning (Lower body)', price: 1500, type: 'individual' as const },
            { title: 'Group Training Session (Raunds)', price: 600, type: 'group' as const },
            { title: '1-to-1 Personal Training (6am–8pm)', price: 2500, type: 'individual' as const },
          ]
        : client.goal === 'Running Club'
          ? [
              { title: 'Introduction to Circuit Training', price: 1500, type: 'individual' as const },
              { title: '1-to-1 Personal Training (6am–8pm)', price: 2500, type: 'individual' as const },
              { title: 'Group Training Session (Raunds)', price: 600, type: 'group' as const },
            ]
          : [
              { title: '1-to-1 Personal Training (6am–8pm)', price: 2500, type: 'individual' as const },
              { title: 'Introduction to Barbell', price: 1500, type: 'individual' as const },
              { title: 'Group Training Session (Raunds)', price: 600, type: 'duo' as const },
            ];

  for (let i = 0; i < extraHistoricalCount; i++) {
    const tpl = historicalTemplates[i % historicalTemplates.length];
    const d = new Date();
    d.setDate(d.getDate() - ((i + 1) * 4 + 2));
    const dateIso = d.toISOString().slice(0, 10);
    synthesizedHistoricalBookings.push({
      id: `hist_${client.uid}_${i}`,
      slotId: `hist_slot_${client.uid}_${i}`,
      offerTitle: tpl.title,
      dateIso,
      startTime: i % 2 === 0 ? '11:00' : '18:00',
      userId: client.uid,
      userName: client.displayName,
      bookingType: tpl.type,
      spotsBooked: 1,
      partnerId: 'none',
      partnerName: 'Paid in Full via Card',
      amountPaidPence: tpl.price,
      paymentRef: `PAID_HIST_${i + 1}`,
      status: 'confirmed',
      sharedWithCommunity: false,
      visibility: 'community',
    });
  }

  const allAttendedBookings = [...pastBookings, ...synthesizedHistoricalBookings].sort((a, b) =>
    b.dateIso.localeCompare(a.dateIso)
  );
  const allClientBookings = [...upcomingBookings, ...allAttendedBookings];

  const breakdownMap = new Map<string, SessionTypeBreakdownRow>();
  let totalHoursHad = 0;
  let totalPaidPence = 0;

  allClientBookings.forEach((b) => {
    const meta = classifyBookingSessionType(b);
    const isAttended = b.dateIso <= todayIso;
    if (isAttended) {
      totalHoursHad += meta.hours;
    }
    totalPaidPence += b.amountPaidPence || 0;

    const existing = breakdownMap.get(meta.typeKey);
    if (!existing) {
      breakdownMap.set(meta.typeKey, {
        typeKey: meta.typeKey,
        typeLabel: meta.typeLabel,
        categoryBadge: meta.categoryBadge,
        attendedCount: isAttended ? 1 : 0,
        upcomingCount: isAttended ? 0 : 1,
        totalCount: 1,
        totalHours: isAttended ? meta.hours : 0,
        totalPaidPence: b.amountPaidPence || 0,
        lastOrNextDateIso: b.dateIso,
      });
    } else {
      existing.attendedCount += isAttended ? 1 : 0;
      existing.upcomingCount += isAttended ? 0 : 1;
      existing.totalCount += 1;
      existing.totalHours += isAttended ? meta.hours : 0;
      existing.totalPaidPence += b.amountPaidPence || 0;
      if (b.dateIso > existing.lastOrNextDateIso) {
        existing.lastOrNextDateIso = b.dateIso;
      }
    }
  });

  const breakdownRows = Array.from(breakdownMap.values()).sort(
    (a, b) => b.totalCount - a.totalCount
  );

  return {
    upcomingBookings,
    attendedBookings: allAttendedBookings,
    totalAttendedCount: allAttendedBookings.length,
    totalUpcomingCount: upcomingBookings.length,
    totalHoursHad,
    totalPaidPence,
    breakdownRows,
  };
}

// ============================================================================
// ADMIN USER ACCESS, TIERS & PERMISSIONS MANAGER
// ============================================================================

export interface AdminUserAccessManagerProps {
  members: MemberProfile[];
  bookings: Booking[];
  workoutLogs: WorkoutLog[];
  mealSchedules?: MealScheduleEntry[];
  progressCheckins?: FitnessProgressEntry[];
  runLogs?: RunLogEntry[];
  cycleLogs?: CycleLogEntry[];
  paidBookedByUid: Record<string, boolean>;
  onTogglePaidBookedForUid: (uid: string, nextBooked: boolean) => void;
  selectedUserUid?: string;
  onSelectUserUid?: (uid: string) => void;
  onAdminLogWorkoutForClient?: (entry: {
    userId: string;
    userName: string;
    dateIso: string;
    exerciseName: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
  }) => Promise<void> | void;
  onDeleteWorkoutLog?: (log: WorkoutLog) => Promise<void> | void;
  onAdminDeleteUser?: (target: {
    uid: string;
    email: string;
    displayName: string;
    accessTier?: UserAccessTier;
  }) => Promise<{ ok: boolean; error?: string }> | void;
  onOpenClientAiMealTracker?: (clientUid: string) => void;
  onOpenClientFitnessTracker?: (clientUid: string) => void;
  onOpenClientProfilePage?: (clientUid: string) => void;
  adminEmail?: string;
  isAdminAlsoClientUser?: boolean;
  onToggleAdminAlsoClientUser?: (nextValue: boolean) => void;
}

interface UnifiedUserAccessRow {
  uid: string;
  displayName: string;
  email: string;
  goal: MemberGoal;
  sessionsCompleted: number;
  latestPbSummary: string;
  accessTier: UserAccessTier;
  emailVerified: boolean;
  joinedAtMs: number | null;
  joinedDateLabel: string;
  confirmedBookingsCount: number;
  workoutLogsCount: number;
  mealsCount: number;
  runsCount: number;
  cyclesCount: number;
  progressCheckinsCount: number;
  hasCompletedPaidBookingBannerLock: boolean;
  ft2StatusLabel: string;
  ft2HasAccess: boolean;
  ft2Reason: string;
  ft2DaysRemaining?: number;
}

type UserAccessDetailTab =
  | 'bookings_sessions'
  | 'ai_meal_tracker'
  | 'fitness_tracker'
  | 'statistics'
  | 'goal_questionnaire';

const ANALYTICS_CATEGORY_BADGE_META: Record<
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

function formatAnalyticsDateTimeShort(isoString: string): string {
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

function formatAnalyticsMsTimestamp(ms: number): string {
  if (!ms) return '—';
  return formatAnalyticsDateTimeShort(new Date(ms).toISOString());
}

export const AdminUserAccessManager: React.FC<AdminUserAccessManagerProps> = ({
  members,
  bookings,
  workoutLogs,
  mealSchedules = [],
  progressCheckins = [],
  runLogs = [],
  cycleLogs = [],
  paidBookedByUid,
  onTogglePaidBookedForUid,
  selectedUserUid: controlledSelectedUserUid,
  onSelectUserUid,
  onAdminLogWorkoutForClient,
  onDeleteWorkoutLog,
  onAdminDeleteUser,
  onOpenClientAiMealTracker,
  onOpenClientFitnessTracker,
  onOpenClientProfilePage,
  adminEmail = ADMIN_EMAIL,
}) => {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [subTab, setSubTab] = useState<'user_directory' | 'ft2_trials' | 'exercise_catalog'>(
    'user_directory'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [tierFilter, setTierFilter] = useState<
    | 'all'
    | 'paid'
    | 'paying_user'
    | 'free'
    | 'admin'
    | 'trial_or_pending'
    | 'flagged_limits'
  >('all');
  const [goalFilter, setGoalFilter] = useState<'all' | MemberGoal>('all');
  const [logSearchQuery, setLogSearchQuery] = useState<string>('');
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [fairUsageRecords, setFairUsageRecords] = useState<FairUsageSnapshot[]>([]);
  const [fairUsageLoading, setFairUsageLoading] = useState<boolean>(false);
  const [analyticsStore, setAnalyticsStore] = useState<VisitorAnalyticsStore>(() =>
    loadVisitorAnalyticsStore()
  );

  // Selected user detail summary view state (synced with App's selectedAdminClientUid if provided)
  const [internalSelectedUserUid, setInternalSelectedUserUid] = useState<string>(
    controlledSelectedUserUid || ''
  );
  useEffect(() => {
    if (controlledSelectedUserUid !== undefined) {
      setInternalSelectedUserUid(controlledSelectedUserUid);
    }
  }, [controlledSelectedUserUid]);
  const selectedUserUid =
    controlledSelectedUserUid !== undefined ? controlledSelectedUserUid : internalSelectedUserUid;
  const setSelectedUserUid = (uid: string) => {
    setInternalSelectedUserUid(uid);
    onSelectUserUid?.(uid);
  };

  const [selectedUserTab, setSelectedUserTab] = useState<UserAccessDetailTab>('bookings_sessions');
  const [fitnessSubView, setFitnessSubView] = useState<
    'workouts' | 'weekly_routine' | 'runs_cycles'
  >('workouts');
  const [questionnaireViewMode, setQuestionnaireViewMode] = useState<
    'comparison' | 'original' | 'amended'
  >('comparison');
  const [selectedAmendedVersionIdx, setSelectedAmendedVersionIdx] = useState<number>(0);

  const catalogExercises = useMemo<PreselectedExercisePreset[]>(
    () => loadGlobalPreselectedExercises(),
    [subTab, refreshTick]
  );

  // Assign single workout form state
  const [assignDateIso, setAssignDateIso] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [assignExerciseName, setAssignExerciseName] = useState<string>(
    catalogExercises[0]?.title || 'Barbell Back Squat'
  );
  const [customExerciseName, setCustomExerciseName] = useState<string>('');
  const [assignSets, setAssignSets] = useState<string>('4');
  const [assignReps, setAssignReps] = useState<string>('8');
  const [assignWeightKg, setAssignWeightKg] = useState<string>('60');
  const [assignNotes, setAssignNotes] = useState<string>(
    'Logged/Assigned by JSC PT & Performance in Studio'
  );

  // Admin quick statistics check-in state
  const [adminStatDateIso, setAdminStatDateIso] = useState<string>(() => todayIso);
  const [adminStatWeightKg, setAdminStatWeightKg] = useState<string>('80');
  const [adminStatWaistCm, setAdminStatWaistCm] = useState<string>('86');
  const [adminStatHipsCm, setAdminStatHipsCm] = useState<string>('98');
  const [adminStatChestCm, setAdminStatChestCm] = useState<string>('102');
  const [adminStatBodyFatPct, setAdminStatBodyFatPct] = useState<string>('19.5');
  const [adminStatNotes, setAdminStatNotes] = useState<string>(
    'Recorded by Trainer Admin during studio check-in'
  );

  // Compound Lift Benchmarks & Weekly Routine Plan State
  const [editSquatKg, setEditSquatKg] = useState<string>('85');
  const [editDeadliftKg, setEditDeadliftKg] = useState<string>('105');
  const [editBenchKg, setEditBenchKg] = useState<string>('65');
  const [editOhpKg, setEditOhpKg] = useState<string>('42');
  const [editBenchmarkStatus, setEditBenchmarkStatus] = useState<
    'Exceeding Target' | 'On Track' | 'Needs Adjustment' | 'Unknown'
  >('On Track');
  const [editNextBlockFocus, setEditNextBlockFocus] = useState<string>(
    'Progressive overload on compound lifts (+2.5kg to +5kg per block) & consistent protein intake.'
  );
  const [routineGoalSplit, setRoutineGoalSplit] = useState<RoutineGoalSplitOption>('Strength Training');
  const [selectedTrainingDays, setSelectedTrainingDays] = useState<DayOfWeekName[]>([
    'Monday',
    'Wednesday',
    'Friday',
  ]);
  const [activeRoutineDay, setActiveRoutineDay] = useState<DayOfWeekName>('Monday');
  const [weeklyRoutinePlan, setWeeklyRoutinePlan] = useState<WeeklyRoutinePlanMap>(() =>
    ALL_DAYS_OF_WEEK.reduce((acc, day) => {
      acc[day] = {
        day,
        focusTitle: 'Rest & Active Recovery',
        coachOrClientNote: '',
        exercises: [],
      };
      return acc;
    }, {} as WeeklyRoutinePlanMap)
  );
  const [routineHistory, setRoutineHistory] = useState<WorkoutRoutineChangeHistoryEntry[]>([]);
  const [isWorkoutRoutineModalOpen, setIsWorkoutRoutineModalOpen] = useState<boolean>(false);
  const [routineModalViewTab, setRoutineModalViewTab] = useState<
    'schedule' | 'history' | 'baseline'
  >('schedule');
  const [routineModalSelectedDay, setRoutineModalSelectedDay] = useState<DayOfWeekName>('Monday');
  const [coachSuggestionText, setCoachSuggestionText] = useState<string>('');
  const [coachDayFocusEdit, setCoachDayFocusEdit] = useState<string>('');
  const [coachDayNoteEdit, setCoachDayNoteEdit] = useState<string>('');
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);
  const [editExSets, setEditExSets] = useState<string>('4');
  const [editExReps, setEditExReps] = useState<string>('8');
  const [editExWeightKg, setEditExWeightKg] = useState<string>('60');
  const [editExWeeklyIncKg, setEditExWeeklyIncKg] = useState<string>('2.5');
  const [editExNotes, setEditExNotes] = useState<string>('');

  // New Client Account Provisioning Form
  const [newClientName, setNewClientName] = useState<string>('');
  const [newClientEmail, setNewClientEmail] = useState<string>('');
  const [newClientTier, setNewClientTier] = useState<UserAccessTier>('paid');
  const [newClientGrantFt2Trial, setNewClientGrantFt2Trial] = useState<boolean>(true);

  // Server-registered users & Delete User Confirmation Modal State
  const [serverUsers, setServerUsers] = useState<LocalEmailAccountRecord[]>([]);
  const [pendingDeleteUser, setPendingDeleteUser] = useState<UnifiedUserAccessRow | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState<boolean>(false);
  const [deleteUserError, setDeleteUserError] = useState<string | null>(null);

  useEffect(() => {
    const onRefresh = () => setRefreshTick((t) => t + 1);
    const onAnalyticsUpdate = () => setAnalyticsStore(loadVisitorAnalyticsStore());
    window.addEventListener(FT2_ACCESS_UPDATED_EVENT, onRefresh);
    window.addEventListener(EMAIL_AUTH_STATE_EVENT, onRefresh);
    window.addEventListener(ANALYTICS_UPDATED_EVENT, onAnalyticsUpdate);
    window.addEventListener('jsc-weekly-statistics-updated', onRefresh);
    return () => {
      window.removeEventListener(FT2_ACCESS_UPDATED_EVENT, onRefresh);
      window.removeEventListener(EMAIL_AUTH_STATE_EVENT, onRefresh);
      window.removeEventListener(ANALYTICS_UPDATED_EVENT, onAnalyticsUpdate);
      window.removeEventListener('jsc-weekly-statistics-updated', onRefresh);
    };
  }, []);

  useEffect(() => {
    setAnalyticsStore(loadVisitorAnalyticsStore());
  }, [refreshTick]);

  useEffect(() => {
    let active = true;
    fetchAdminServerUsers().then((list) => {
      if (!active) return;
      list.forEach((srv) => {
        if (srv.accessTier === 'free' && (srv.emailVerified || typeof srv.freeTrialExpiresAt === 'number')) {
          ensureStandardSignup7DayTrialRecord({
            uid: srv.uid,
            email: srv.email,
            displayName: srv.displayName,
            grantedAtMs: srv.freeTrialGrantedAt,
            expiresAtMs: srv.freeTrialExpiresAt,
          });
        }
      });
      setServerUsers(list);
    });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  useEffect(() => {
    let active = true;
    setFairUsageLoading(true);
    fetchAllAdminFairUsageSnapshots().then((res) => {
      if (!active) return;
      if (res?.records) {
        setFairUsageRecords(res.records);
      }
      setFairUsageLoading(false);
    });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  const showNotice = (msg: string) => {
    setFeedbackBanner(msg);
    window.setTimeout(() => {
      setFeedbackBanner((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const canDeleteUserRow = (u: UnifiedUserAccessRow): boolean =>
    isCurrentUserAuthorizedAdmin() && !isProtectedAdminAccount(u.uid, u.email, u.accessTier);

  const handleRequestDeleteUser = (u: UnifiedUserAccessRow) => {
    if (!canDeleteUserRow(u)) return;
    setDeleteUserError(null);
    setPendingDeleteUser(u);
  };

  const handleConfirmDeleteUser = async () => {
    if (!pendingDeleteUser || isDeletingUser) return;
    const target = pendingDeleteUser;
    setIsDeletingUser(true);
    setDeleteUserError(null);
    try {
      const result = onAdminDeleteUser
        ? await onAdminDeleteUser({
            uid: target.uid,
            email: target.email,
            displayName: target.displayName,
            accessTier: target.accessTier,
          })
        : await adminDeleteUserAccount({
            uid: target.uid,
            email: target.email,
            displayName: target.displayName,
            accessTier: target.accessTier,
          });
      if (result && !result.ok) {
        setDeleteUserError(result.error || 'Could not delete this user account.');
        return;
      }
      setServerUsers((prev) =>
        prev.filter(
          (u) =>
            u.uid !== target.uid &&
            u.email.trim().toLowerCase() !== target.email.trim().toLowerCase()
        )
      );
      if (selectedUserUid === target.uid) {
        setSelectedUserUid('');
      }
      setPendingDeleteUser(null);
      setRefreshTick((t) => t + 1);
      showNotice(`Deleted user ${target.displayName} (${target.email}).`);
    } catch (err) {
      setDeleteUserError(
        err instanceof Error ? err.message : 'Unable to delete user right now. Please try again.'
      );
    } finally {
      setIsDeletingUser(false);
    }
  };

  const profilesByUid = useMemo(() => loadAllClientComprehensiveProfiles(members), [members, refreshTick]);

  const unifiedUsers = useMemo<UnifiedUserAccessRow[]>(() => {
    const accounts = loadLocalEmailAccounts();
    const ft2Requests = loadFitnessTracker2AccessRequests();

    const paidEmailsRaw =
      typeof window !== 'undefined'
        ? window.localStorage.getItem(PAID_USER_EMAILS_STORAGE_KEY)
        : null;
    const paidEmailsSet = new Set<string>(
      paidEmailsRaw ? (JSON.parse(paidEmailsRaw) as string[]).map((e) => e.toLowerCase()) : []
    );
    paidEmailsSet.add('paid.member@collettpt.co.uk');
    const payingSubscriberEmailsSet = new Set(
      loadPayingSubscriberEmails().map((e) => e.toLowerCase())
    );

    const map = new Map<string, UnifiedUserAccessRow>();

    const evaluateRow = (
      uid: string,
      displayName: string,
      email: string,
      tier: UserAccessTier,
      verified: boolean,
      memberOverride?: MemberProfile
    ): UnifiedUserAccessRow => {
      const cleanEmail = email.trim().toLowerCase();
      const resolvedTier: UserAccessTier =
        cleanEmail === DEVELOPER_ADMIN_EMAIL.toLowerCase() || tier === 'developer'
          ? 'developer'
          : cleanEmail === ADMIN_EMAIL.toLowerCase() || tier === 'admin'
            ? 'admin'
            : tier === 'paying_user' || payingSubscriberEmailsSet.has(cleanEmail)
                ? 'paying_user'
                : tier === 'paid' || paidEmailsSet.has(cleanEmail)
                  ? 'paid'
                  : 'free';

      const ft2Eval = evaluateUserFitnessTracker2Access({
        uid,
        email: cleanEmail,
        accessTier: resolvedTier,
      });

      let ft2StatusLabel = 'Locked (Free User)';
      if (ft2Eval.reason === 'trainer_admin') {
        ft2StatusLabel =
          resolvedTier === 'developer'
            ? 'Unlimited Access (Developer Admin)'
            : 'Unlimited Access (Admin)';
      } else if (ft2Eval.reason === 'paid_client') {
        ft2StatusLabel = 'Free Unlimited (Paying Client PT)';
      } else if (ft2Eval.reason === 'paying_subscriber') {
        ft2StatusLabel = 'Unlimited (£12.99/mo Paying User)';
      } else if (ft2Eval.reason === 'free_14_day_trial_active') {
        ft2StatusLabel = `7-Day Free Access (${ft2Eval.daysRemaining ?? 7}d left · Unlimited AI Meal Scanner & Planner)`;
      } else if (ft2Eval.reason === 'locked_pending_request') {
        ft2StatusLabel = 'Pending Free 1-Week Trial Request';
      } else if (ft2Eval.reason === 'locked_revoked') {
        ft2StatusLabel = '1-Week Trial Revoked';
      } else if (ft2Eval.reason === 'locked_expired_trial') {
        ft2StatusLabel = 'Free 1-Week Trial Expired';
      }

      const nameLower = displayName.toLowerCase();
      const matchedMember =
        memberOverride ||
        members.find(
          (m) =>
            m.uid === uid ||
            (m.email && m.email.toLowerCase() === cleanEmail) ||
            m.displayName.toLowerCase() === nameLower
        );

      const confirmedBookingsCount = bookings.filter(
        (b) =>
          b.status === 'confirmed' &&
          (b.userId === uid ||
            b.partnerId === uid ||
            b.userName.toLowerCase() === nameLower)
      ).length;

      const workoutLogsCount = workoutLogs.filter(
        (w) =>
          w.userId === uid ||
          w.userName.toLowerCase() === nameLower ||
          (uid === 'collett_paid_member_uid' && w.userId === 'client_personal_log')
      ).length;

      const mealsCount = mealSchedules.filter(
        (m) =>
          m.userId === uid ||
          m.userName.toLowerCase() === nameLower ||
          (uid === 'collett_paid_member_uid' && m.userId === 'client_personal_log')
      ).length;

      const runsCount = runLogs.filter(
        (r) =>
          r.userId === uid ||
          r.userName.toLowerCase() === nameLower ||
          (uid === 'collett_paid_member_uid' && r.userId === 'client_personal_log')
      ).length;

      const cyclesCount = cycleLogs.filter(
        (c) =>
          c.userId === uid ||
          c.userName.toLowerCase() === nameLower ||
          (uid === 'collett_paid_member_uid' && c.userId === 'client_personal_log')
      ).length;

      const progressCheckinsCount = progressCheckins.filter(
        (p) => p.userId === uid || p.userName.toLowerCase() === nameLower
      ).length;

      const joinedAtMs = resolveUserJoinedAtMs({
        uid,
        email: cleanEmail,
        displayName,
        accounts,
        members,
        ft2Requests,
        profilesByUid,
        bookings,
        workoutLogs,
      });

      return {
        uid,
        displayName,
        email: cleanEmail,
        goal: matchedMember?.goal || 'Strength Training',
        sessionsCompleted: matchedMember?.sessionsCompleted || 0,
        latestPbSummary: matchedMember?.latestPbSummary || 'Active User',
        accessTier: resolvedTier,
        emailVerified: verified,
        joinedAtMs,
        joinedDateLabel: joinedAtMs ? formatDateDdMmYyyy(joinedAtMs) : '—',
        confirmedBookingsCount,
        workoutLogsCount,
        mealsCount,
        runsCount,
        cyclesCount,
        progressCheckinsCount,
        hasCompletedPaidBookingBannerLock: Boolean(paidBookedByUid[uid]),
        ft2StatusLabel,
        ft2HasAccess: ft2Eval.hasAccess,
        ft2Reason: ft2Eval.reason,
        ft2DaysRemaining: ft2Eval.daysRemaining,
      };
    };

    // 1. Add all registered local email accounts
    accounts.forEach((acc) => {
      if (acc.uid === DEFAULT_FREE_USER_UID || isAdminDeletedUser(acc.uid, acc.email)) return;
      map.set(
        acc.uid,
        evaluateRow(acc.uid, acc.displayName, acc.email, acc.accessTier, acc.emailVerified)
      );
    });

    // 1b. Add all server-registered accounts (so cross-device signups appear and can be managed/deleted)
    serverUsers.forEach((srv) => {
      if (srv.uid === DEFAULT_FREE_USER_UID || isAdminDeletedUser(srv.uid, srv.email)) return;
      const existingByEmail = Array.from(map.values()).find(
        (u) => u.email.toLowerCase() === srv.email.toLowerCase()
      );
      if (!existingByEmail && !map.has(srv.uid)) {
        map.set(
          srv.uid,
          evaluateRow(srv.uid, srv.displayName, srv.email, srv.accessTier, srv.emailVerified)
        );
      }
    });

    // 2. Add all FT2 14-day trial requesters
    ft2Requests.forEach((req) => {
      if (isAdminDeletedUser(req.uid, req.email)) return;
      const existingByEmail = Array.from(map.values()).find(
        (u) => u.email.toLowerCase() === req.email.toLowerCase()
      );
      if (!existingByEmail && !map.has(req.uid)) {
        map.set(
          req.uid,
          evaluateRow(req.uid, req.displayName, req.email, 'free', true)
        );
      }
    });

    // 3. Add all club members (deduplicated by uid and email, skipping any deleted legacy or admin-deleted users)
    members.forEach((m) => {
      const memberEmail = (
        m.email ||
        `${m.displayName.toLowerCase().replace(/[^a-z0-9]/g, '.')}@collettpt.co.uk`
      ).toLowerCase();
      if (isDeletedLegacyUser(m.uid, memberEmail, m.displayName)) return;
      const existingByEmail = Array.from(map.values()).find(
        (u) => u.email.toLowerCase() === memberEmail
      );
      if (!existingByEmail && !map.has(m.uid)) {
        map.set(
          m.uid,
          evaluateRow(m.uid, m.displayName, memberEmail, m.accessTier || 'paid', true, m)
        );
      }
    });

    return Array.from(map.values());
  }, [
    members,
    serverUsers,
    bookings,
    workoutLogs,
    mealSchedules,
    runLogs,
    cycleLogs,
    progressCheckins,
    paidBookedByUid,
    profilesByUid,
    refreshTick,
  ]);

  const userUsageByUid = useMemo(() => {
    const map: Record<string, ReturnType<typeof resolveUserFairUsageSummary>> = {};
    unifiedUsers.forEach((u) => {
      map[u.uid] = resolveUserFairUsageSummary(
        {
          uid: u.uid,
          email: u.email,
          accessTier: u.accessTier,
          has14DayTrialActive: u.ft2Reason === 'free_14_day_trial_active',
        },
        fairUsageRecords
      );
    });
    return map;
  }, [unifiedUsers, fairUsageRecords]);

  const flaggedVisitorRecords = useMemo(() => {
    return fairUsageRecords.filter((rec) => {
      if (!rec.limitHits?.isFlagged) return false;
      const keyLower = rec.userKey.toLowerCase();
      const matchedKnown = unifiedUsers.some(
        (u) =>
          keyLower === `user:${u.uid.toLowerCase()}` ||
          keyLower === `email:${u.email.toLowerCase()}`
      );
      return !matchedKnown;
    });
  }, [fairUsageRecords, unifiedUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedUsers.filter((u) => {
      if (tierFilter === 'paid' && u.accessTier !== 'paid') return false;
      if (tierFilter === 'paying_user' && u.accessTier !== 'paying_user') return false;
      if (tierFilter === 'free' && u.accessTier !== 'free') return false;
      if (tierFilter === 'admin' && u.accessTier !== 'admin' && u.accessTier !== 'developer') {
        return false;
      }
      if (
        tierFilter === 'trial_or_pending' &&
        u.ft2Reason !== 'free_14_day_trial_active' &&
        u.ft2Reason !== 'locked_pending_request'
      ) {
        return false;
      }
      if (tierFilter === 'flagged_limits' && !userUsageByUid[u.uid]?.isFlagged) return false;
      if (goalFilter !== 'all' && u.goal !== goalFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.goal.toLowerCase().includes(q)
      );
    });
  }, [unifiedUsers, searchQuery, tierFilter, goalFilter, userUsageByUid]);

  const activeSelectedUser = useMemo(() => {
    if (!selectedUserUid) return null;
    return unifiedUsers.find((u) => u.uid === selectedUserUid) || null;
  }, [unifiedUsers, selectedUserUid]);

  const activeUserIndexInList = useMemo(() => {
    if (!activeSelectedUser) return -1;
    return filteredUsers.findIndex((u) => u.uid === activeSelectedUser.uid);
  }, [filteredUsers, activeSelectedUser]);

  const handleSelectPrevUser = () => {
    if (filteredUsers.length === 0) return;
    if (activeUserIndexInList <= 0) {
      setSelectedUserUid(filteredUsers[filteredUsers.length - 1].uid);
    } else {
      setSelectedUserUid(filteredUsers[activeUserIndexInList - 1].uid);
    }
  };

  const handleSelectNextUser = () => {
    if (filteredUsers.length === 0) return;
    if (activeUserIndexInList < 0 || activeUserIndexInList >= filteredUsers.length - 1) {
      setSelectedUserUid(filteredUsers[0].uid);
    } else {
      setSelectedUserUid(filteredUsers[activeUserIndexInList + 1].uid);
    }
  };

  const activeSelectedProfile = useMemo<ClientComprehensiveProfileData | null>(() => {
    if (!activeSelectedUser) return null;
    const existing = profilesByUid[activeSelectedUser.uid];
    if (existing) return existing;
    const fallbackMember: MemberProfile = {
      id: activeSelectedUser.uid,
      uid: activeSelectedUser.uid,
      displayName: activeSelectedUser.displayName,
      email: activeSelectedUser.email,
      goal: activeSelectedUser.goal,
      bio: 'JSC PT & Performance Client Account',
      teamName: 'Iron Barbell Squad',
      sessionsCompleted: activeSelectedUser.sessionsCompleted,
      challengesCompleted: 0,
      personalBestsCount: 0,
      latestPbSummary: activeSelectedUser.latestPbSummary,
      socialConsentGranted: true,
      socialPlatform: 'Instagram',
      socialHandle: '@jsc_member',
      visibility: 'community',
    };
    const all = loadAllClientComprehensiveProfiles([fallbackMember]);
    return all[activeSelectedUser.uid];
  }, [profilesByUid, activeSelectedUser]);

  const selectedUserWorkouts = useMemo(() => {
    if (!activeSelectedUser) return [];
    const nameLower = activeSelectedUser.displayName.toLowerCase();
    return workoutLogs
      .filter(
        (w) =>
          w.userId === activeSelectedUser.uid ||
          w.userName.toLowerCase() === nameLower ||
          (activeSelectedUser.uid === 'collett_paid_member_uid' &&
            w.userId === 'client_personal_log')
      )
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  }, [workoutLogs, activeSelectedUser]);

  const displayedUserWorkouts = useMemo(() => {
    const q = logSearchQuery.trim().toLowerCase();
    const filtered = !q
      ? selectedUserWorkouts
      : selectedUserWorkouts.filter(
          (w) =>
            w.exerciseName.toLowerCase().includes(q) ||
            w.dateIso.includes(q) ||
            (w.notes || '').toLowerCase().includes(q)
        );
    return filtered.slice().sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  }, [selectedUserWorkouts, logSearchQuery]);

  const userSevenDayStats = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffIso = cutoff.toISOString().slice(0, 10);
    let volume7d = 0;
    let count7d = 0;
    let topLift = { name: 'None yet', kg: 0 };

    selectedUserWorkouts.forEach((w) => {
      const vol = w.totalVolumeKg || w.sets * w.reps * w.weightKg;
      if (w.dateIso >= cutoffIso) {
        volume7d += vol;
        count7d += 1;
      }
      if (w.weightKg > topLift.kg) {
        topLift = { name: w.exerciseName, kg: w.weightKg };
      }
    });

    return {
      totalLogs: selectedUserWorkouts.length,
      count7d,
      volume7d,
      topLift,
    };
  }, [selectedUserWorkouts]);

  const selectedUserMeals = useMemo(() => {
    if (!activeSelectedUser) return [];
    const nameLower = activeSelectedUser.displayName.toLowerCase();
    return mealSchedules
      .filter(
        (m) =>
          m.userId === activeSelectedUser.uid ||
          m.userName.toLowerCase() === nameLower ||
          (activeSelectedUser.uid === 'collett_paid_member_uid' &&
            m.userId === 'client_personal_log')
      )
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  }, [mealSchedules, activeSelectedUser]);

  const selectedUserRuns = useMemo(() => {
    if (!activeSelectedUser) return [];
    const nameLower = activeSelectedUser.displayName.toLowerCase();
    return runLogs
      .filter(
        (r) =>
          r.userId === activeSelectedUser.uid ||
          r.userName.toLowerCase() === nameLower ||
          (activeSelectedUser.uid === 'collett_paid_member_uid' &&
            r.userId === 'client_personal_log')
      )
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  }, [runLogs, activeSelectedUser]);

  const selectedUserCycles = useMemo(() => {
    if (!activeSelectedUser) return [];
    const nameLower = activeSelectedUser.displayName.toLowerCase();
    return cycleLogs
      .filter(
        (c) =>
          c.userId === activeSelectedUser.uid ||
          c.userName.toLowerCase() === nameLower ||
          (activeSelectedUser.uid === 'collett_paid_member_uid' &&
            c.userId === 'client_personal_log')
      )
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  }, [cycleLogs, activeSelectedUser]);

  const selectedUserProgressCheckins = useMemo(() => {
    if (!activeSelectedUser) return [];
    const nameLower = activeSelectedUser.displayName.toLowerCase();
    return progressCheckins
      .filter(
        (p) =>
          p.userId === activeSelectedUser.uid ||
          p.userName.toLowerCase() === nameLower
      )
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  }, [progressCheckins, activeSelectedUser]);

  const selectedUserAnalytics = useMemo(() => {
    if (!activeSelectedUser) return null;
    const emailLower = activeSelectedUser.email.trim().toLowerCase();
    const nameLower = activeSelectedUser.displayName.trim().toLowerCase();

    const matchedSessions: VisitorSessionRecord[] = Object.values(
      analyticsStore.sessionsById || {}
    )
      .filter((sess) => {
        if (sess.userId && sess.userId === activeSelectedUser.uid) return true;
        if (sess.visitorEmail && sess.visitorEmail.trim().toLowerCase() === emailLower) {
          return true;
        }
        if (sess.visitorName && sess.visitorName.trim().toLowerCase() === nameLower) {
          return true;
        }
        return false;
      })
      .sort((a, b) => b.lastActiveMs - a.lastActiveMs);

    const matchedSessionIds = new Set(matchedSessions.map((s) => s.sessionId));
    const uniqueIpAddresses = Array.from(
      new Set(matchedSessions.map((s) => s.ipAddress).filter(Boolean))
    );

    const pagesMap = new Map<string, VisitorPageDwellRecord>();
    const eventsById = new Map<string, VisitorInteractionEvent>();
    let totalPageViews = 0;
    let totalTimeSpentSeconds = 0;

    matchedSessions.forEach((sess) => {
      totalTimeSpentSeconds += sess.totalTimeSpentSeconds || 0;
      Object.values(sess.pagesByKey || {}).forEach((p) => {
        totalPageViews += p.viewsCount || 0;
        const existing = pagesMap.get(p.pageKey);
        if (!existing) {
          pagesMap.set(p.pageKey, { ...p });
        } else {
          pagesMap.set(p.pageKey, {
            ...existing,
            viewsCount: existing.viewsCount + (p.viewsCount || 0),
            timeSpentSeconds: existing.timeSpentSeconds + (p.timeSpentSeconds || 0),
            maxScrollDepthPct: Math.max(existing.maxScrollDepthPct, p.maxScrollDepthPct || 0),
            lastVisitedIso:
              p.lastVisitedIso > existing.lastVisitedIso
                ? p.lastVisitedIso
                : existing.lastVisitedIso,
          });
        }
      });

      (sess.recentEvents || []).forEach((ev) => {
        eventsById.set(ev.id, ev);
      });
    });

    (analyticsStore.eventStream || []).forEach((ev) => {
      const belongs =
        matchedSessionIds.has(ev.sessionId) ||
        (ev.visitorEmail && ev.visitorEmail.trim().toLowerCase() === emailLower) ||
        (ev.visitorName && ev.visitorName.trim().toLowerCase() === nameLower);
      if (belongs && !eventsById.has(ev.id)) {
        eventsById.set(ev.id, ev);
      }
    });

    const aggregatedPages = Array.from(pagesMap.values()).sort(
      (a, b) => b.timeSpentSeconds - a.timeSpentSeconds
    );
    const allEvents = Array.from(eventsById.values()).sort(
      (a, b) => b.timestampMs - a.timestampMs
    );

    const latestSession = matchedSessions[0] || null;
    const firstSeenMs = matchedSessions.reduce(
      (min, s) => (min === 0 || s.firstSeenMs < min ? s.firstSeenMs : min),
      0
    );
    const lastActiveMs = matchedSessions.reduce(
      (max, s) => (s.lastActiveMs > max ? s.lastActiveMs : max),
      0
    );

    return {
      sessions: matchedSessions,
      uniqueIpAddresses,
      latestSession,
      firstSeenMs,
      lastActiveMs,
      totalPageViews,
      totalTimeSpentSeconds,
      aggregatedPages,
      allEvents,
    };
  }, [activeSelectedUser, analyticsStore]);

  const handleChangeUserTier = (userRow: UnifiedUserAccessRow, nextTier: UserAccessTier) => {
    if (typeof window === 'undefined') return;
    const accounts = loadLocalEmailAccounts();
    const cleanEmail = userRow.email.trim().toLowerCase();
    const idx = accounts.findIndex(
      (a) => a.uid === userRow.uid || a.email.toLowerCase() === cleanEmail
    );

    if (idx >= 0) {
      accounts[idx] = {
        ...accounts[idx],
        accessTier: nextTier,
        emailVerified: true,
      };
    } else {
      accounts.push({
        uid: userRow.uid,
        email: cleanEmail,
        displayName: userRow.displayName,
        emailVerified: true,
        accessTier: nextTier,
        createdAt: userRow.joinedAtMs ?? Date.now(),
        verifiedAt: Date.now(),
      });
    }
    window.localStorage.setItem(EMAIL_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));

    const rawPaid = window.localStorage.getItem(PAID_USER_EMAILS_STORAGE_KEY);
    const paidList: string[] = rawPaid ? JSON.parse(rawPaid) : ['paid.member@collettpt.co.uk'];
    const nextPaidSet = new Set(paidList.map((e) => e.toLowerCase()));
    if (nextTier === 'paid' || nextTier === 'admin') {
      nextPaidSet.add(cleanEmail);
    } else {
      nextPaidSet.delete(cleanEmail);
    }
    window.localStorage.setItem(
      PAID_USER_EMAILS_STORAGE_KEY,
      JSON.stringify(Array.from(nextPaidSet))
    );

    const nextPayingSubscriberSet = new Set(
      loadPayingSubscriberEmails().map((e) => e.toLowerCase())
    );
    if (nextTier === 'paying_user') {
      nextPayingSubscriberSet.add(cleanEmail);
    } else {
      nextPayingSubscriberSet.delete(cleanEmail);
    }
    window.localStorage.setItem(
      PAYING_SUBSCRIBER_EMAILS_STORAGE_KEY,
      JSON.stringify(Array.from(nextPayingSubscriberSet))
    );

    window.dispatchEvent(new CustomEvent(EMAIL_AUTH_STATE_EVENT));
    setRefreshTick((t) => t + 1);
    const labelMap: Record<UserAccessTier, string> = {
      paid: 'Paying Client (PT)',
      paying_user: 'Paying User (£12.99/mo)',
      free: 'Free User',
      admin: 'Trainer Admin',
      developer: 'Developer',
    };
    showNotice(
      `Updated ${userRow.displayName} (${userRow.email}) to ${labelMap[nextTier] || nextTier}!`
    );
  };

  const handleGrant14DayTrialToUser = (userRow: UnifiedUserAccessRow) => {
    if (!isCurrentUserAuthorizedAdmin()) return;
    adminGrant14DayFreeAccess(userRow.email, adminEmail, userRow.displayName);
    setRefreshTick((t) => t + 1);
    showNotice(`Granted Free 1-Week Trial (7 days) access to ${userRow.displayName}!`);
  };

  const handleRevoke14DayTrialFromUser = (userRow: UnifiedUserAccessRow) => {
    if (!isCurrentUserAuthorizedAdmin()) return;
    adminRevoke14DayFreeAccess(userRow.email);
    setRefreshTick((t) => t + 1);
    showNotice(`Revoked Free 1-Week Trial access for ${userRow.displayName}.`);
  };

  const handleProvisionNewClientAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = newClientEmail.trim().toLowerCase();
    const cleanName = newClientName.trim() || cleanEmail.split('@')[0];
    if (!cleanEmail || !cleanEmail.includes('@')) return;

    const uid = `client_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const accounts = loadLocalEmailAccounts();
    const existingIdx = accounts.findIndex((a) => a.email.toLowerCase() === cleanEmail);

    const record: LocalEmailAccountRecord = {
      uid: existingIdx >= 0 ? accounts[existingIdx].uid : uid,
      email: cleanEmail,
      displayName: cleanName,
      emailVerified: true,
      accessTier: newClientTier,
      createdAt: existingIdx >= 0 ? accounts[existingIdx].createdAt || Date.now() : Date.now(),
      verifiedAt: existingIdx >= 0 ? accounts[existingIdx].verifiedAt || Date.now() : Date.now(),
    };

    if (existingIdx >= 0) {
      accounts[existingIdx] = record;
    } else {
      accounts.unshift(record);
    }

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(EMAIL_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
      if (newClientTier === 'paid' || newClientTier === 'admin') {
        const rawPaid = window.localStorage.getItem(PAID_USER_EMAILS_STORAGE_KEY);
        const paidList: string[] = rawPaid ? JSON.parse(rawPaid) : [];
        if (!paidList.includes(cleanEmail)) {
          paidList.push(cleanEmail);
          window.localStorage.setItem(PAID_USER_EMAILS_STORAGE_KEY, JSON.stringify(paidList));
        }
      }
      if (newClientTier === 'paying_user') {
        const subSet = new Set(
          loadPayingSubscriberEmails().map((e) => e.toLowerCase())
        );
        subSet.add(cleanEmail);
        window.localStorage.setItem(
          PAYING_SUBSCRIBER_EMAILS_STORAGE_KEY,
          JSON.stringify(Array.from(subSet))
        );
      }
    }

    if (newClientGrantFt2Trial && newClientTier === 'free') {
      adminGrant14DayFreeAccess(cleanEmail, adminEmail, cleanName);
    }

    setNewClientName('');
    setNewClientEmail('');
    setRefreshTick((t) => t + 1);
    showNotice(
      `Provisioned verified ${newClientTier === 'paying_user' ? 'PAYING USER (£12.99/mo)' : newClientTier === 'paid' ? 'PAYING CLIENT (PT)' : newClientTier.toUpperCase()} account for ${cleanName} (${cleanEmail})!`
    );
  };

  // Sync editable benchmarks, quick statistics defaults & 7-day weekly routine when activeSelectedUser changes
  useEffect(() => {
    if (!activeSelectedUser || !activeSelectedProfile) return;
    setEditSquatKg(String(activeSelectedProfile.baselineSquatKg || 85));
    setEditDeadliftKg(String(activeSelectedProfile.baselineDeadliftKg || 105));
    setEditBenchKg(String(activeSelectedProfile.baselineBenchPressKg || 65));
    setEditOhpKg(String(activeSelectedProfile.baselineOverheadPressKg || 42));
    setEditBenchmarkStatus(activeSelectedProfile.trainerBenchmarkStatus || 'Unknown');
    setEditNextBlockFocus(
      activeSelectedProfile.trainerNextBlockFocus ||
        'Progressive overload on compound lifts & weekly check-in consistency.'
    );
    setRoutineGoalSplit(activeSelectedUser.goal || 'Strength Training');
    setSelectedAmendedVersionIdx(0);

    const latestCheckIn =
      activeSelectedProfile.weeklyCheckIns && activeSelectedProfile.weeklyCheckIns.length > 0
        ? [...activeSelectedProfile.weeklyCheckIns].sort((a, b) =>
            b.loggedAtIso.localeCompare(a.loggedAtIso)
          )[0]
        : null;
    setAdminStatWeightKg(String(latestCheckIn?.weightKg ?? activeSelectedProfile.baselineWeightKg));
    setAdminStatWaistCm(String(latestCheckIn?.waistCm ?? activeSelectedProfile.baselineWaistCm));
    setAdminStatHipsCm(String(latestCheckIn?.hipsCm ?? activeSelectedProfile.baselineHipsCm));
    setAdminStatChestCm(String(latestCheckIn?.chestCm ?? activeSelectedProfile.baselineChestCm));
    setAdminStatBodyFatPct(
      String(latestCheckIn?.bodyFatPct ?? activeSelectedProfile.baselineBodyFatPct)
    );

    const defaultDays = getDefaultSelectedTrainingDays(
      activeSelectedProfile.preferredTrainingDaysPerWeek || 3
    );
    let resolvedDays: DayOfWeekName[] =
      activeSelectedProfile.selectedTrainingDays &&
      activeSelectedProfile.selectedTrainingDays.length > 0
        ? activeSelectedProfile.selectedTrainingDays
        : defaultDays;
    let resolvedPlan: WeeklyRoutinePlanMap | null =
      activeSelectedProfile.plannedWeeklyRoutine || null;
    let resolvedHistory: WorkoutRoutineChangeHistoryEntry[] =
      activeSelectedProfile.workoutRoutineChangeHistory &&
      activeSelectedProfile.workoutRoutineChangeHistory.length > 0
        ? activeSelectedProfile.workoutRoutineChangeHistory
        : [];

    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(
          `collett_weekly_routine_plan_v2_${activeSelectedUser.uid}`
        );
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed?.selectedDays) && parsed.selectedDays.length > 0) {
            resolvedDays = parsed.selectedDays;
          }
          if (parsed?.weeklyPlan) {
            resolvedPlan = parsed.weeklyPlan;
          }
          if (Array.isArray(parsed?.history) && parsed.history.length > 0) {
            resolvedHistory = parsed.history;
          }
        }
      } catch {
        // ignore
      }
    }

    const autoBaselinePlan = buildSuggestedWeeklyRoutineForProfile(
      activeSelectedProfile,
      defaultDays,
      activeSelectedUser.goal || 'Strength Training',
      activeSelectedProfile.selectedGoals
    );

    if (!resolvedPlan) {
      resolvedPlan = autoBaselinePlan;
    }

    if (resolvedHistory.length === 0) {
      const totalBaselineExercises = ALL_DAYS_OF_WEEK.reduce(
        (sum, d) => sum + (autoBaselinePlan[d]?.exercises?.length || 0),
        0
      );
      const goalSummary =
        activeSelectedProfile.selectedGoals && activeSelectedProfile.selectedGoals.length > 0
          ? activeSelectedProfile.selectedGoals.join(' + ')
          : activeSelectedUser.goal || 'Strength Training';
      resolvedHistory = [
        {
          id: `hist_baseline_${activeSelectedUser.uid}`,
          recordedAtIso: `${activeSelectedProfile.baselineRecordedDateIso || '2026-09-06'}T09:00:00.000Z`,
          actor: 'Auto-Generated',
          changeType: 'auto_generated',
          title: `Initial Auto-Generated ${defaultDays.length}-Day Routine (${goalSummary})`,
          details: `Calibrated from ${activeSelectedProfile.sex || 'Client'} biometrics (${activeSelectedProfile.baselineWeightKg}kg, ${activeSelectedProfile.heightCm || 175}cm) and Day-1 benchmarks · ${totalBaselineExercises} exercises across ${defaultDays.map((d) => d.slice(0, 3)).join(', ')}.`,
          goalSplitLabel: goalSummary,
          snapshotPlan: autoBaselinePlan,
          snapshotSelectedDays: defaultDays,
        },
      ];
    }

    setSelectedTrainingDays(resolvedDays);
    setWeeklyRoutinePlan(resolvedPlan);
    setRoutineHistory(resolvedHistory);
  }, [activeSelectedUser?.uid, activeSelectedProfile]);

  useEffect(() => {
    setIsWorkoutRoutineModalOpen(false);
    setEditingExerciseId(null);
    setCoachSuggestionText('');
  }, [activeSelectedUser?.uid]);

  useEffect(() => {
    const dayPlan = weeklyRoutinePlan[routineModalSelectedDay];
    setCoachDayFocusEdit(dayPlan?.focusTitle || `${routineModalSelectedDay} Studio Session`);
    setCoachDayNoteEdit(dayPlan?.coachOrClientNote || '');
    setEditingExerciseId(null);
  }, [routineModalSelectedDay, weeklyRoutinePlan, isWorkoutRoutineModalOpen]);

  const handleAssignSingleExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelectedUser || !onAdminLogWorkoutForClient) return;
    const finalExName = (
      assignExerciseName === '__custom__' ? customExerciseName : assignExerciseName
    ).trim();
    if (!finalExName) return;

    const sets = Math.max(1, Math.min(20, parseInt(assignSets || '4', 10) || 4));
    const reps = Math.max(1, Math.min(100, parseInt(assignReps || '8', 10) || 8));
    const weightKg = Math.max(0, Math.min(500, Math.round(parseFloat(assignWeightKg || '0') || 0)));

    await onAdminLogWorkoutForClient({
      userId: activeSelectedUser.uid,
      userName: activeSelectedUser.displayName,
      dateIso: assignDateIso || new Date().toISOString().slice(0, 10),
      exerciseName: finalExName,
      sets,
      reps,
      weightKg,
      notes: assignNotes.trim() || 'Assigned by JSC PT & Performance',
    });

    showNotice(
      `Assigned "${finalExName}" (${sets}×${reps} @ ${weightKg}kg) to ${activeSelectedUser.displayName}'s workout log!`
    );
  };

  const handleAssignPresetSession = async (preset: CoachSessionPreset) => {
    if (!activeSelectedUser || !onAdminLogWorkoutForClient) return;
    const dateToUse = assignDateIso || new Date().toISOString().slice(0, 10);
    for (const ex of preset.exercises) {
      await onAdminLogWorkoutForClient({
        userId: activeSelectedUser.uid,
        userName: activeSelectedUser.displayName,
        dateIso: dateToUse,
        exerciseName: ex.exerciseName,
        sets: ex.sets,
        reps: ex.reps,
        weightKg: ex.weightKg,
        notes: `[${preset.title}] ${ex.notes}`,
      });
    }
    showNotice(
      `Logged full ${preset.exercises.length}-exercise "${preset.title}" session for ${activeSelectedUser.displayName}!`
    );
  };

  const handleSaveClientBenchmarks = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelectedUser || !activeSelectedProfile) return;
    const updatedProfile: ClientComprehensiveProfileData = {
      ...activeSelectedProfile,
      uid: activeSelectedUser.uid,
      displayName: activeSelectedUser.displayName,
      email: activeSelectedUser.email,
      baselineSquatKg: Math.max(0, Math.round(parseFloat(editSquatKg || '0') || 0)),
      baselineDeadliftKg: Math.max(0, Math.round(parseFloat(editDeadliftKg || '0') || 0)),
      baselineBenchPressKg: Math.max(0, Math.round(parseFloat(editBenchKg || '0') || 0)),
      baselineOverheadPressKg: Math.max(0, Math.round(parseFloat(editOhpKg || '0') || 0)),
      trainerBenchmarkStatus: editBenchmarkStatus,
      trainerNextBlockFocus: editNextBlockFocus.trim(),
      selectedTrainingDays,
      plannedWeeklyRoutine: weeklyRoutinePlan,
    };

    const nextMap = {
      ...profilesByUid,
      [activeSelectedUser.uid]: updatedProfile,
    };
    saveAllClientComprehensiveProfiles(nextMap);
    setRefreshTick((t) => t + 1);
    showNotice(
      `Saved ${activeSelectedUser.displayName}'s 1RM Lift Benchmarks & Coach Evaluation notes!`
    );
  };

  const handleAdminRecordClientStatistics = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelectedUser || !activeSelectedProfile) return;
    const latest =
      activeSelectedProfile.weeklyCheckIns && activeSelectedProfile.weeklyCheckIns.length > 0
        ? [...activeSelectedProfile.weeklyCheckIns].sort((a, b) =>
            b.loggedAtIso.localeCompare(a.loggedAtIso)
          )[0]
        : null;

    const newCheckIn: WeeklyMeasurementCheckIn = {
      id: `wk_admin_${activeSelectedUser.uid}_${Date.now()}`,
      weekSundayIso: adminStatDateIso || todayIso,
      loggedAtIso: adminStatDateIso || todayIso,
      weightKg: Math.max(
        30,
        parseFloat(adminStatWeightKg) || activeSelectedProfile.baselineWeightKg
      ),
      waistCm: Math.max(40, parseFloat(adminStatWaistCm) || activeSelectedProfile.baselineWaistCm),
      hipsCm: Math.max(40, parseFloat(adminStatHipsCm) || activeSelectedProfile.baselineHipsCm),
      chestCm: Math.max(40, parseFloat(adminStatChestCm) || activeSelectedProfile.baselineChestCm),
      bodyFatPct: Math.max(
        4,
        parseFloat(adminStatBodyFatPct) || activeSelectedProfile.baselineBodyFatPct
      ),
      squatBenchmarkKg: latest?.squatBenchmarkKg ?? activeSelectedProfile.baselineSquatKg,
      deadliftBenchmarkKg: latest?.deadliftBenchmarkKg ?? activeSelectedProfile.baselineDeadliftKg,
      benchPressBenchmarkKg:
        latest?.benchPressBenchmarkKg ?? activeSelectedProfile.baselineBenchPressKg,
      fiveKmTimeSeconds: latest?.fiveKmTimeSeconds ?? activeSelectedProfile.baselineFiveKmSeconds,
      weeklySessionsCompleted: activeSelectedProfile.preferredTrainingDaysPerWeek || 3,
      sleepHoursAvg: activeSelectedProfile.averageSleepHours || 7.5,
      readinessScore: 8,
      nutritionAdherenceScore: 8,
      clientNotes: adminStatNotes.trim() || 'Recorded by Trainer Admin',
    };

    const updatedProfile: ClientComprehensiveProfileData = {
      ...activeSelectedProfile,
      weeklyCheckIns: [newCheckIn, ...(activeSelectedProfile.weeklyCheckIns || [])],
    };
    const nextMap = {
      ...profilesByUid,
      [activeSelectedUser.uid]: updatedProfile,
    };
    saveAllClientComprehensiveProfiles(nextMap);
    setRefreshTick((t) => t + 1);
    showNotice(
      `Recorded new statistics check-in (${newCheckIn.weightKg}kg · ${newCheckIn.waistCm}cm waist) for ${activeSelectedUser.displayName}!`
    );
  };

  const handleSaveWeeklyRoutineForClient = (
    nextPlan: WeeklyRoutinePlanMap,
    nextDays: DayOfWeekName[] = selectedTrainingDays,
    changeEntry?: Omit<WorkoutRoutineChangeHistoryEntry, 'id' | 'recordedAtIso'>,
    nextBlockFocusOverride?: string
  ) => {
    if (!activeSelectedUser || !activeSelectedProfile) return;
    const nextHistoryEntry: WorkoutRoutineChangeHistoryEntry | null = changeEntry
      ? {
          id: `wr_hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          recordedAtIso: new Date().toISOString(),
          ...changeEntry,
          snapshotPlan: changeEntry.snapshotPlan ?? nextPlan,
          snapshotSelectedDays: changeEntry.snapshotSelectedDays ?? nextDays,
        }
      : null;
    const nextHistory = nextHistoryEntry
      ? [nextHistoryEntry, ...routineHistory].slice(0, 60)
      : routineHistory;

    setWeeklyRoutinePlan(nextPlan);
    setRoutineHistory(nextHistory);

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          `collett_weekly_routine_plan_v2_${activeSelectedUser.uid}`,
          JSON.stringify({
            selectedDays: nextDays,
            weeklyPlan: nextPlan,
            history: nextHistory,
            updatedByAdminAtIso: new Date().toISOString(),
          })
        );
      } catch {
        // ignore
      }
    }
    const updatedProfile: ClientComprehensiveProfileData = {
      ...activeSelectedProfile,
      selectedTrainingDays: nextDays,
      plannedWeeklyRoutine: nextPlan,
      workoutRoutineChangeHistory: nextHistory,
      ...(nextBlockFocusOverride !== undefined
        ? { trainerNextBlockFocus: nextBlockFocusOverride }
        : {}),
    };
    const nextMap = {
      ...profilesByUid,
      [activeSelectedUser.uid]: updatedProfile,
    };
    saveAllClientComprehensiveProfiles(nextMap);
    setRefreshTick((t) => t + 1);
  };

  const handleAutoGenerateClientRoutine = () => {
    if (!activeSelectedUser || !activeSelectedProfile) return;
    const generated = buildSuggestedWeeklyRoutineForProfile(
      {
        ...activeSelectedProfile,
        baselineSquatKg: Math.max(20, parseFloat(editSquatKg || '85') || 85),
        baselineDeadliftKg: Math.max(30, parseFloat(editDeadliftKg || '105') || 105),
        baselineBenchPressKg: Math.max(20, parseFloat(editBenchKg || '65') || 65),
        baselineOverheadPressKg: Math.max(15, parseFloat(editOhpKg || '42') || 42),
      },
      selectedTrainingDays,
      routineGoalSplit
    );
    const totalCount = ALL_DAYS_OF_WEEK.reduce(
      (sum, d) => sum + (generated[d]?.exercises?.length || 0),
      0
    );
    handleSaveWeeklyRoutineForClient(generated, selectedTrainingDays, {
      actor: 'Auto-Generated',
      changeType: 'auto_generated',
      title: `Auto-Generated ${selectedTrainingDays.length}-Day Routine (${routineGoalSplit})`,
      details: `Recalibrated ${totalCount} exercises across ${selectedTrainingDays.map((d) => d.slice(0, 3)).join(', ')} using Workout Master rules & updated benchmarks.`,
      goalSplitLabel: routineGoalSplit,
    });
    showNotice(
      `Prescribed tailored ${selectedTrainingDays.length}-day "${routineGoalSplit}" weekly routine for ${activeSelectedUser.displayName}!`
    );
  };

  const handleToggleRoutineDay = (day: DayOfWeekName) => {
    const exists = selectedTrainingDays.includes(day);
    const nextDays = exists
      ? selectedTrainingDays.filter((d) => d !== day)
      : [...selectedTrainingDays, day];
    setSelectedTrainingDays(nextDays);
    handleSaveWeeklyRoutineForClient(weeklyRoutinePlan, nextDays, {
      actor: 'Trainer Admin',
      changeType: 'day_toggled',
      day,
      title: `${day} set to ${exists ? 'Active Recovery Day' : 'Primary Training Day'}`,
      details: `Active weekly days updated to: ${nextDays.length > 0 ? nextDays.join(', ') : 'Rest Week'}.`,
    });
  };

  const getDayExercises = (day: DayOfWeekName): PlannedRoutineExerciseItem[] => {
    const dayObj: PlannedDayRoutine | undefined = weeklyRoutinePlan[day];
    if (!dayObj || !Array.isArray(dayObj.exercises)) return [];
    return dayObj.exercises;
  };

  const handleRemoveRoutineExercise = (day: DayOfWeekName, itemId: string) => {
    const dayObj: PlannedDayRoutine = weeklyRoutinePlan[day] || {
      day,
      focusTitle: `${day} Studio Session`,
      coachOrClientNote: '',
      exercises: [],
    };
    const targetItem = (dayObj.exercises || []).find((i) => i.id === itemId);
    const nextPlan: WeeklyRoutinePlanMap = {
      ...weeklyRoutinePlan,
      [day]: {
        ...dayObj,
        exercises: (dayObj.exercises || []).filter((item) => item.id !== itemId),
      },
    };
    handleSaveWeeklyRoutineForClient(nextPlan, selectedTrainingDays, {
      actor: 'Trainer Admin',
      changeType: 'exercise_removed',
      day,
      title: `Removed ${targetItem?.title || 'Exercise'} from ${day}`,
      details: targetItem
        ? `Previously ${targetItem.sets}×${targetItem.reps} @ ${targetItem.weightKg}kg.`
        : `Exercise removed from ${day} schedule.`,
    });
  };

  const handleAddExerciseToRoutineDay = (day: DayOfWeekName) => {
    if (!activeSelectedUser) return;
    const chosenName = (
      assignExerciseName === '__custom__' ? customExerciseName : assignExerciseName
    ).trim();
    if (!chosenName) return;
    const sets = Math.max(1, parseInt(assignSets || '4', 10) || 4);
    const reps = Math.max(1, parseInt(assignReps || '8', 10) || 8);
    const weightKg = Math.max(0, Math.round(parseFloat(assignWeightKg || '50') || 50));

    const matchedPreset = catalogExercises.find((c) => c.title === chosenName);

    const newItem: PlannedRoutineExerciseItem = {
      id: `admin_plan_${day}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      presetId: matchedPreset?.presetId || `custom_${Date.now()}`,
      title: chosenName,
      mappedCommonExercise: (matchedPreset?.mappedCommonExercise ||
        'Barbell Back Squat') as CommonExerciseName,
      groupCategory: matchedPreset?.groupCategory || 'Legs & Glutes',
      sets,
      reps,
      weightKg,
      restSeconds: matchedPreset?.defaultRestSeconds || 90,
      notes: assignNotes.trim() || 'Prescribed by JSC PT & Performance',
      weeklyWeightIncreaseKg: 2.5,
    };

    const dayObj: PlannedDayRoutine = weeklyRoutinePlan[day] || {
      day,
      focusTitle: `${day} Prescribed Session`,
      coachOrClientNote: 'Assigned by JSC PT & Performance',
      exercises: [],
    };

    const nextPlan: WeeklyRoutinePlanMap = {
      ...weeklyRoutinePlan,
      [day]: {
        ...dayObj,
        exercises: [...(dayObj.exercises || []), newItem],
      },
    };
    handleSaveWeeklyRoutineForClient(nextPlan, selectedTrainingDays, {
      actor: 'Trainer Admin',
      changeType: 'exercise_added',
      day,
      title: `Added ${chosenName} to ${day}`,
      details: `Prescribed ${sets} sets × ${reps} reps @ ${weightKg}kg. Note: ${newItem.notes}`,
    });
    showNotice(`Added "${chosenName}" to ${activeSelectedUser.displayName}'s ${day} routine!`);
  };

  const handleStartEditExercise = (item: PlannedRoutineExerciseItem) => {
    setEditingExerciseId(item.id);
    setEditExSets(String(item.sets));
    setEditExReps(String(item.reps));
    setEditExWeightKg(String(item.weightKg));
    setEditExWeeklyIncKg(String(item.weeklyWeightIncreaseKg ?? 2.5));
    setEditExNotes(item.notes || '');
  };

  const handleSaveEditedExercise = (day: DayOfWeekName, itemId: string) => {
    if (!activeSelectedUser) return;
    const dayObj: PlannedDayRoutine = weeklyRoutinePlan[day] || {
      day,
      focusTitle: `${day} Studio Session`,
      coachOrClientNote: '',
      exercises: [],
    };
    const prevItem = (dayObj.exercises || []).find((i) => i.id === itemId);
    if (!prevItem) return;
    const nextSets = Math.max(1, Math.min(20, parseInt(editExSets || '4', 10) || 4));
    const nextReps = Math.max(1, Math.min(100, parseInt(editExReps || '8', 10) || 8));
    const nextWeightKg = Math.max(0, Math.min(500, Math.round(parseFloat(editExWeightKg || '0') || 0)));
    const nextWeeklyInc = Math.max(0, Math.min(25, parseFloat(editExWeeklyIncKg || '2.5') || 0));
    const nextNotes = editExNotes.trim() || prevItem.notes;

    const nextPlan: WeeklyRoutinePlanMap = {
      ...weeklyRoutinePlan,
      [day]: {
        ...dayObj,
        exercises: (dayObj.exercises || []).map((item) =>
          item.id === itemId
            ? {
                ...item,
                sets: nextSets,
                reps: nextReps,
                weightKg: nextWeightKg,
                weeklyWeightIncreaseKg: nextWeeklyInc,
                notes: nextNotes,
              }
            : item
        ),
      },
    };
    setEditingExerciseId(null);
    handleSaveWeeklyRoutineForClient(nextPlan, selectedTrainingDays, {
      actor: 'Trainer Admin',
      changeType: 'amendment',
      day,
      title: `Amended ${prevItem.title} on ${day}`,
      details: `${prevItem.sets}×${prevItem.reps} @ ${prevItem.weightKg}kg → ${nextSets}×${nextReps} @ ${nextWeightKg}kg (+${nextWeeklyInc}kg/wk). ${nextNotes}`,
    });
    showNotice(`Saved amendment for ${prevItem.title} on ${day}!`);
  };

  const handleSaveDayFocusAndNote = (day: DayOfWeekName) => {
    if (!activeSelectedUser) return;
    const dayObj: PlannedDayRoutine = weeklyRoutinePlan[day] || {
      day,
      focusTitle: `${day} Studio Session`,
      coachOrClientNote: '',
      exercises: [],
    };
    const nextFocus = coachDayFocusEdit.trim() || dayObj.focusTitle;
    const nextNote = coachDayNoteEdit.trim();
    const nextPlan: WeeklyRoutinePlanMap = {
      ...weeklyRoutinePlan,
      [day]: {
        ...dayObj,
        focusTitle: nextFocus,
        coachOrClientNote: nextNote,
      },
    };
    handleSaveWeeklyRoutineForClient(nextPlan, selectedTrainingDays, {
      actor: 'Trainer Admin',
      changeType: 'suggestion',
      day,
      title: `Updated ${day} Focus & Coaching Note`,
      details: `Focus: "${nextFocus}"${nextNote ? ` · Coach Note: "${nextNote}"` : ''}`,
    });
    showNotice(`Saved ${day} session focus & coach note for ${activeSelectedUser.displayName}!`);
  };

  const handleSubmitCoachSuggestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelectedUser) return;
    const cleanText = coachSuggestionText.trim();
    if (!cleanText) return;
    const targetDay = routineModalSelectedDay;
    const dayObj: PlannedDayRoutine = weeklyRoutinePlan[targetDay] || {
      day: targetDay,
      focusTitle: `${targetDay} Studio Session`,
      coachOrClientNote: '',
      exercises: [],
    };
    const nextPlan: WeeklyRoutinePlanMap = {
      ...weeklyRoutinePlan,
      [targetDay]: {
        ...dayObj,
        coachOrClientNote: cleanText,
      },
    };
    setCoachDayNoteEdit(cleanText);
    setCoachSuggestionText('');
    handleSaveWeeklyRoutineForClient(
      nextPlan,
      selectedTrainingDays,
      {
        actor: 'Trainer Admin',
        changeType: 'suggestion',
        day: targetDay,
        title: `Trainer Suggestion & Amendment (${targetDay})`,
        details: cleanText,
      },
      cleanText
    );
    showNotice(`Posted coach suggestion to ${activeSelectedUser.displayName}'s ${targetDay} routine!`);
  };

  const handleRestoreRoutineSnapshot = (entry: WorkoutRoutineChangeHistoryEntry) => {
    if (!activeSelectedUser || !entry.snapshotPlan) return;
    const nextDays = entry.snapshotSelectedDays || selectedTrainingDays;
    setSelectedTrainingDays(nextDays);
    handleSaveWeeklyRoutineForClient(entry.snapshotPlan, nextDays, {
      actor: 'Trainer Admin',
      changeType: 'amendment',
      title: `Restored Routine Snapshot (${entry.title})`,
      details: `Restored routine version recorded on ${formatDateDdMmYyyy(entry.recordedAtIso.slice(0, 10))}.`,
    });
    setRoutineModalViewTab('schedule');
    showNotice(`Restored ${activeSelectedUser.displayName}'s workout routine to selected version!`);
  };

  const handlePushRoutineDayToWorkoutLogs = async (day: DayOfWeekName) => {
    if (!activeSelectedUser || !onAdminLogWorkoutForClient) return;
    const items = getDayExercises(day);
    if (items.length === 0) return;
    const dateIso = assignDateIso || new Date().toISOString().slice(0, 10);
    for (const item of items) {
      await onAdminLogWorkoutForClient({
        userId: activeSelectedUser.uid,
        userName: activeSelectedUser.displayName,
        dateIso,
        exerciseName: item.title,
        sets: item.sets,
        reps: item.reps,
        weightKg: item.weightKg,
        notes: `Completed ${day} Prescribed Routine · ${item.notes}`,
      });
    }
    showNotice(
      `Recorded all ${items.length} exercises from ${day}'s routine into ${activeSelectedUser.displayName}'s Workout Log!`
    );
  };

  const stats = useMemo(() => {
    const paidCount = unifiedUsers.filter((u) => u.accessTier === 'paid').length;
    const payingSubscriberCount = unifiedUsers.filter(
      (u) => u.accessTier === 'paying_user'
    ).length;
    const freeCount = unifiedUsers.filter((u) => u.accessTier === 'free').length;
    const activeTrials = unifiedUsers.filter(
      (u) => u.ft2Reason === 'free_14_day_trial_active'
    ).length;
    const pendingRequests = unifiedUsers.filter(
      (u) => u.ft2Reason === 'locked_pending_request'
    ).length;
    const flaggedUsers = unifiedUsers.filter((u) => userUsageByUid[u.uid]?.isFlagged);
    const totalLimitHitsAll = fairUsageRecords.reduce(
      (sum, r) => sum + (r.limitHits?.totalLimitEvents || 0),
      0
    );
    return {
      total: unifiedUsers.length,
      paidCount,
      payingSubscriberCount,
      freeCount,
      activeTrials,
      pendingRequests,
      flaggedUserRowsCount: flaggedUsers.length,
      flaggedTotalUsersCount: flaggedUsers.length + flaggedVisitorRecords.length,
      totalLimitHitsAll,
    };
  }, [unifiedUsers, userUsageByUid, flaggedVisitorRecords, fairUsageRecords]);

  return (
    <div className="space-y-6">
      {/* Header & Sub-Tabs */}
      <div className="bg-white text-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-sm">
        <div className="flex flex-col gap-4">
          <div className="w-full">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200 mb-2">
              <KeyRound className="w-3.5 h-3.5" />
              User Access · 4 Access Types &amp; 1-Week Trial Permissions
            </span>
            <h3 className="w-full font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
              Manage Client Access, Tiers &amp; Free 1-Week Trials
            </h3>
            <p className="w-full text-xs sm:text-sm text-slate-600 mt-1">
              Manage all 4 user types — Paying Clients (physical PT clients, free unlimited), Paying
              Users (£12.99/mo subscribers, unlimited), Free Users (approved Free 1-Week Trial for 7
              days: AI Meal Scanner, AI Meal Planner, plus Run &amp; Cycle Trackers), and
              Unregistered Visitors (prompted to request access for a Free 1-Week Trial).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubTab('user_directory')}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer ${
                subTab === 'user_directory'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>1. All Users &amp; Tier Permissions ({stats.total})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('ft2_trials')}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer ${
                subTab === 'ft2_trials'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>
                2. 1-Week Trial Requests ({stats.pendingRequests} Pending · {stats.activeTrials}{' '}
                Active)
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('exercise_catalog')}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer ${
                subTab === 'exercise_catalog'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              <Dumbbell className="w-4 h-4" />
              <span>3. Global Exercise Catalog ({catalogExercises.length})</span>
            </button>
          </div>
        </div>

        {/* 4 User Types Reference Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 mt-5 pt-4 border-t border-slate-200">
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900">
                1. Paying Client (PT)
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-mono font-bold">
                Free Unlimited
              </span>
            </div>
            <p className="text-[11px] text-emerald-950 leading-relaxed">
              Physical PT client receiving personal training. Unlimited AI Meal Planner, AI Meal
              Scanner, Run Tracker &amp; Cycle Tracker.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-950">
                2. Paying User
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-mono font-bold">
                £12.99 / Month
              </span>
            </div>
            <p className="text-[11px] text-amber-950 leading-relaxed">
              Registered subscriber (non-PT) paying £12.99/mo. Unlimited AI Meal Planner, AI Meal
              Scanner, Run Tracker &amp; Cycle Tracker.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-950">
                3. Free User (1-Week Trial)
              </span>
              <span className="px-2 py-0.5 rounded bg-sky-700 text-white text-[10px] font-mono font-bold">
                7 Days Free
              </span>
            </div>
            <p className="text-[11px] text-sky-950 leading-relaxed">
              Registered user w/ no PT bookings. When granted Free 1-Week Trial: AI Meal Scanner, AI
              Meal Planner, plus Run &amp; Cycle Trackers for 7 days.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-300 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                4. Unregistered Visitor
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-mono font-bold">
                Request Trial
              </span>
            </div>
            <p className="text-[11px] text-slate-800 leading-relaxed">
              All tracker &amp; planner tools locked until they request access for a Free 1-Week
              Trial (7 days).
            </p>
          </div>
        </div>

        {/* KPI Summary Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-4 pt-4 border-t border-slate-200">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[10px] font-bold uppercase text-slate-500">Registered Users</p>
            <p className="font-display text-xl font-bold text-slate-900 mt-0.5">{stats.total}</p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <p className="text-[10px] font-bold uppercase text-emerald-800">Paying Clients (PT)</p>
            <p className="font-display text-xl font-bold text-emerald-700 mt-0.5">
              {stats.paidCount}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
            <p className="text-[10px] font-bold uppercase text-amber-900">Paying Users (£12.99)</p>
            <p className="font-display text-xl font-bold text-amber-800 mt-0.5">
              {stats.payingSubscriberCount}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
            <p className="text-[10px] font-bold uppercase text-sky-900">Free Users</p>
            <p className="font-display text-xl font-bold text-sky-800 mt-0.5">{stats.freeCount}</p>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
            <p className="text-[10px] font-bold uppercase text-amber-800">Active 1-Week Trials</p>
            <p className="font-display text-xl font-bold text-amber-700 mt-0.5">
              {stats.activeTrials}{' '}
              <span className="text-xs font-mono text-amber-900">
                ({stats.pendingRequests} pending)
              </span>
            </p>
          </div>
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-300">
            <p className="text-[10px] font-bold uppercase text-rose-800 flex items-center gap-1">
              <Flag className="w-3 h-3" />
              <span>Flagged Limit Hits</span>
            </p>
            <p className="font-display text-xl font-bold text-rose-700 mt-0.5">
              {stats.flaggedTotalUsersCount}{' '}
              <span className="text-xs font-mono text-rose-700">
                ({stats.totalLimitHitsAll}× hits)
              </span>
            </p>
          </div>
        </div>

        {feedbackBanner && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackBanner}</span>
          </div>
        )}
      </div>

      {/* Unique Visitor Trial Pass Banner Scroll-Trigger & Parameter Controls */}
      <AdminVisitorTrialBannerControls />

      {subTab === 'ft2_trials' ? (
        <AdminFitnessTracker2AccessManager adminEmail={adminEmail} />
      ) : subTab === 'exercise_catalog' ? (
        <AdminRoutineExercisesCatalogManager />
      ) : (
        <div className="space-y-6">
          {/* Provision / Invite New Client Account Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
            <h4 className="font-display text-base font-bold text-slate-900 uppercase flex items-center gap-2 mb-3">
              <UserPlus className="w-4 h-4 text-emerald-600" />
              Provision / Pre-Approve New Client Account
            </h4>
            <form
              onSubmit={handleProvisionNewClientAccount}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Client Full Name
                </label>
                <input
                  type="text"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  placeholder="e.g. Sam Taylor"
                  required
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Client Email Address
                </label>
                <input
                  type="email"
                  value={newClientEmail}
                  onChange={(e) => setNewClientEmail(e.target.value)}
                  placeholder="sam.taylor@example.co.uk"
                  required
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Initial Access Tier
                </label>
                <select
                  value={newClientTier}
                  onChange={(e) => setNewClientTier(e.target.value as UserAccessTier)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="paid">Paying Client (PT · Free Unlimited)</option>
                  <option value="paying_user">Paying User (£12.99/mo · Unlimited)</option>
                  <option value="free">Free User (+1-Week Trial Option)</option>
                  <option value="admin">Trainer Admin</option>
                </select>
              </div>
              <div className="sm:col-span-3 flex items-center gap-2">
                {newClientTier === 'free' && (
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newClientGrantFt2Trial}
                      onChange={(e) => setNewClientGrantFt2Trial(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>+7d Trial</span>
                  </label>
                )}
                <button
                  type="submit"
                  className="w-full px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add Client Access</span>
                </button>
              </div>
            </form>
          </div>

          {/* Flagged Fair Usage Limit Hits Summary Alert */}
          {(stats.flaggedUserRowsCount > 0 || flaggedVisitorRecords.length > 0) && (
            <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-rose-950">
                  <Flag className="w-4 h-4 text-rose-600 fill-current shrink-0" />
                  <span>
                    Unregistered Visitor Preview Limits Reached ({stats.flaggedTotalUsersCount} visitor
                    {stats.flaggedTotalUsersCount === 1 ? '' : 's'} · {stats.totalLimitHitsAll} total
                    preview cap events)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTierFilter('flagged_limits')}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  Filter Preview-Capped Visitors →
                </button>
              </div>
              {flaggedVisitorRecords.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
                    Unregistered Visitors Completing Their 3 Complimentary Previews:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {flaggedVisitorRecords.map((rec) => (
                      <div
                        key={rec.userKey}
                        className="px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-xs font-semibold text-rose-950 flex flex-wrap items-center gap-2"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span className="font-mono">{rec.userKey}</span>
                        {rec.firstSeenAtIso && (
                          <span className="text-[11px] font-mono text-slate-600">
                            · Joined {formatDateDdMmYyyy(rec.firstSeenAtIso)}
                          </span>
                        )}
                        <span className="text-[11px] text-rose-700 font-bold">
                          Hit {rec.limitHits?.totalCapsReached || 0}× (
                          {rec.limitHits?.totalBlockedAttempts || 0} blocked) · Tracker{' '}
                          {rec.aiMealTracker.usedToday}/{rec.aiMealTracker.limitPerDay} · Planner{' '}
                          {rec.mealPlanner.usedThisMonth}/{rec.mealPlanner.effectiveMonthlyLimit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Persistent User Filter, Search & Prev/Next Bar (Matches Paying Clients Section) */}
          <div className="bg-white rounded-2xl border-2 border-slate-900 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${unifiedUsers.length})` },
                    { id: 'paid', label: `Paying Clients (${stats.paidCount})` },
                    {
                      id: 'paying_user',
                      label: `Paying Users (£12.99/mo · ${stats.payingSubscriberCount})`,
                    },
                    { id: 'free', label: `Free Users (${stats.freeCount})` },
                    {
                      id: 'trial_or_pending',
                      label: `1-Week Trials (${stats.activeTrials + stats.pendingRequests})`,
                    },
                    {
                      id: 'flagged_limits',
                      label: `Flagged (${stats.flaggedUserRowsCount})`,
                    },
                    { id: 'admin', label: 'Admins' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTierFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      tierFilter === tab.id
                        ? tab.id === 'flagged_limits'
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-900 text-white'
                        : tab.id === 'flagged_limits' && stats.flaggedUserRowsCount > 0
                          ? 'bg-rose-50 text-rose-800 border border-rose-300 hover:bg-rose-100'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {/* Quick Dropdown to Jump Directly to Any User / Client */}
                <select
                  value={activeSelectedUser?.uid || ''}
                  onChange={(e) => setSelectedUserUid(e.target.value)}
                  aria-label="Select Client or User"
                  className="px-3 py-2 text-xs font-bold rounded-lg border-2 border-slate-900 bg-white text-slate-900 cursor-pointer focus:outline-none max-w-[230px]"
                >
                  <option value="">— Quick Jump ({filteredUsers.length}) —</option>
                  {filteredUsers.map((usr) => (
                    <option key={usr.uid} value={usr.uid}>
                      {usr.displayName} ({usr.accessTier === 'paid' ? 'Paying Client' : usr.accessTier === 'paying_user' ? '£12.99/mo' : usr.accessTier})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setRefreshTick((t) => t + 1)}
                  disabled={fairUsageLoading}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                  title="Refresh AI Meal Scanner & AI Meal Planner usage gauges"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${fairUsageLoading ? 'animate-spin' : ''}`} />
                  <span className="hidden md:inline">Refresh Gauges</span>
                </button>
                <div className="relative w-full sm:w-56">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search user name or email..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Goal Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
              <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-slate-500 mr-1">
                Goal Filter:
              </span>
              {(
                [
                  'all',
                  'Strength Training',
                  'Weight Loss & Nutrition',
                  'Running Club',
                  'Duo Sessions',
                ] as const
              ).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGoalFilter(g)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    goalFilter === g
                      ? 'bg-slate-900 text-amber-400 shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                  }`}
                >
                  {g === 'all' ? 'All Goals' : g}
                </button>
              ))}
            </div>

            {/* Prev / Next / Back to All Users bar when a specific user is open */}
            {activeSelectedUser && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedUserUid('')}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>All Users ({filteredUsers.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSelectPrevUser}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Prev User</span>
                  </button>
                  <span className="text-xs font-mono font-bold text-slate-600 px-1">
                    {activeUserIndexInList >= 0 ? activeUserIndexInList + 1 : 1} /{' '}
                    {filteredUsers.length}
                  </span>
                  <button
                    type="button"
                    onClick={handleSelectNextUser}
                    className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>Next User</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* 1-Click Quick User Switcher Strip */}
                <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-1">
                  {filteredUsers.slice(0, 14).map((usr) => {
                    const isSel = usr.uid === activeSelectedUser.uid;
                    return (
                      <button
                        key={usr.uid}
                        type="button"
                        onClick={() => setSelectedUserUid(usr.uid)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border shrink-0 cursor-pointer transition-colors ${
                          isSel
                            ? 'bg-slate-900 text-amber-400 border-slate-900'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {usr.displayName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* STATE A: USER DIRECTORY GRID (3 PER LINE ON DESKTOP VIEWPORT — SAME AS PAYING CLIENTS) */}
          {!activeSelectedUser ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
                <div>
                  <div className="text-xs font-mono uppercase tracking-wider text-slate-500 font-bold">
                    No User Preselected · Click Any User Card to Open Full Usage &amp; Entries Summary
                  </div>
                  <h4 className="font-display text-xl sm:text-2xl font-bold text-slate-900 uppercase mt-0.5">
                    Select a Client or User ({filteredUsers.length})
                  </h4>
                </div>
                <span className="text-xs text-slate-600 font-medium">
                  Paying Clients, Paying Users (£12.99/mo), Free Users &amp; Admins
                </span>
              </div>

              {filteredUsers.length === 0 ? (
                <div className="p-8 rounded-xl border border-dashed border-slate-300 text-center">
                  <Users className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-800">
                    No users match your current search or tier filter
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Clear the search bar or switch filter tabs above to view all users.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredUsers.map((u) => {
                    const usageMetrics =
                      userUsageByUid[u.uid] ||
                      resolveUserFairUsageSummary(
                        {
                          uid: u.uid,
                          email: u.email,
                          accessTier: u.accessTier,
                          has14DayTrialActive: u.ft2Reason === 'free_14_day_trial_active',
                        },
                        []
                      );
                    const bSummary = computeClientBookingsSummaryHelper(
                      {
                        uid: u.uid,
                        displayName: u.displayName,
                        sessionsCompleted: u.sessionsCompleted,
                        goal: u.goal,
                      },
                      bookings,
                      todayIso
                    );
                    const profile = profilesByUid[u.uid];
                    const latestCheckIn =
                      profile?.weeklyCheckIns && profile.weeklyCheckIns.length > 0
                        ? [...profile.weeklyCheckIns].sort((a, b) =>
                            b.loggedAtIso.localeCompare(a.loggedAtIso)
                          )[0]
                        : null;
                    const currentWeight =
                      latestCheckIn?.weightKg ?? profile?.baselineWeightKg ?? 82;
                    const currentWaist =
                      latestCheckIn?.waistCm ?? profile?.baselineWaistCm ?? 88;
                    const amendmentsCount = profile?.amendedQuestionnaireHistory?.length || 0;

                    const tierEyebrow =
                      u.accessTier === 'admin'
                        ? 'Trainer Admin'
                        : u.accessTier === 'paid'
                          ? `Paying Client (PT) · ${u.goal}`
                          : u.accessTier === 'paying_user'
                            ? `Paying User (£12.99/mo) · ${u.goal}`
                            : `Free User · ${u.goal}`;

                    const topRightBadge =
                      u.accessTier === 'admin'
                        ? 'Admin · Unlimited'
                        : u.accessTier === 'paid'
                          ? `${bSummary.totalAttendedCount} Sessions Had`
                          : u.accessTier === 'paying_user'
                            ? '£12.99/mo Unlimited'
                            : u.ft2Reason === 'free_14_day_trial_active'
                              ? `14d Access (${u.ft2DaysRemaining ?? 14}d)`
                              : u.ft2Reason === 'locked_pending_request'
                                ? '14d Pending'
                                : 'Free User';

                    return (
                      <div
                        key={u.uid}
                        onClick={() => {
                          setSelectedUserUid(u.uid);
                          setSelectedUserTab('bookings_sessions');
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedUserUid(u.uid);
                            setSelectedUserTab('bookings_sessions');
                          }
                        }}
                        className={`group rounded-2xl border-2 ${
                          usageMetrics.isFlagged
                            ? 'border-rose-400 hover:border-rose-600'
                            : 'border-slate-200 hover:border-slate-900'
                        } bg-white p-5 transition-all cursor-pointer flex flex-col justify-between gap-4 shadow-xs hover:shadow-md`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div
                                className={`text-[11px] font-mono uppercase tracking-wider font-bold ${
                                  u.accessTier === 'paid'
                                    ? 'text-emerald-700'
                                    : u.accessTier === 'paying_user'
                                      ? 'text-amber-700'
                                      : u.accessTier === 'admin'
                                        ? 'text-rose-700'
                                        : 'text-sky-700'
                                }`}
                              >
                                {tierEyebrow}
                              </div>
                              <h5 className="font-display text-lg font-bold text-slate-900 uppercase truncate mt-0.5">
                                {u.displayName}
                              </h5>
                              <p className="text-xs text-slate-500 truncate">{u.email}</p>
                              <div className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-600 mt-1">
                                <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                                <span>Joined {u.joinedDateLabel}</span>
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg shrink-0 ${
                                u.accessTier === 'paid'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : u.accessTier === 'paying_user'
                                    ? 'bg-amber-100 text-amber-950'
                                    : u.accessTier === 'admin'
                                      ? 'bg-rose-100 text-rose-900'
                                      : u.ft2HasAccess
                                        ? 'bg-sky-100 text-sky-900'
                                        : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {topRightBadge}
                            </span>
                          </div>

                          {/* AI Meal Scanner & AI Meal Planner Gauges + Limit Flag */}
                          <AdminFairUsageGauge metrics={usageMetrics} variant="compact" />

                          {/* 3-Box Quick Metrics (Matches Paying Clients Section) */}
                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
                            <div className="p-2 rounded-xl bg-slate-50">
                              <div className="text-[10px] font-mono uppercase text-slate-500">
                                Booked / Had
                              </div>
                              <div className="font-display text-base font-bold text-slate-900">
                                {bSummary.totalUpcomingCount} / {bSummary.totalAttendedCount}
                              </div>
                            </div>
                            <div className="p-2 rounded-xl bg-slate-50">
                              <div className="text-[10px] font-mono uppercase text-slate-500">
                                Meals / Logs
                              </div>
                              <div className="font-display text-base font-bold text-slate-900">
                                {u.mealsCount} / {u.workoutLogsCount}
                              </div>
                            </div>
                            <div className="p-2 rounded-xl bg-slate-50">
                              <div className="text-[10px] font-mono uppercase text-slate-500">
                                Weight / Waist
                              </div>
                              <div className="font-mono text-xs font-bold text-slate-900 mt-0.5">
                                {currentWeight}kg · {currentWaist}cm
                              </div>
                            </div>
                          </div>

                          <div className="text-xs text-slate-600 space-y-1">
                            <div className="font-semibold text-slate-800">
                              Tracker Access &amp; Activity:
                            </div>
                            <div className="text-[11px] text-slate-600 line-clamp-2">
                              {u.ft2StatusLabel} · {u.runsCount} runs · {u.cyclesCount} rides · Intro Banner:{' '}
                              {u.hasCompletedPaidBookingBannerLock ? 'Hidden' : 'Visible'}
                            </div>
                          </div>

                          <div className="text-[11px] font-mono text-slate-500">
                            Goal Questionnaire: Original Day-1
                            {amendmentsCount > 0
                              ? ` + ${amendmentsCount} Amended Version${amendmentsCount > 1 ? 's' : ''}`
                              : ''}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs font-bold text-slate-900">
                          <span className="inline-flex items-center gap-1.5 group-hover:translate-x-0.5 transition-transform">
                            <span>View Usage &amp; Access</span>
                            <ArrowRight className="w-4 h-4 text-amber-600 shrink-0" />
                          </span>
                          {canDeleteUserRow(u) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRequestDeleteUser(u);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                              title={`Delete ${u.displayName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete User</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* STATE B: SELECTED CLIENT / USER — FULL USAGE, ENTRIES & ACCESS SUMMARY (LIKE PAYING CLIENTS) */
            activeSelectedProfile &&
            (() => {
              const bookingSummary = computeClientBookingsSummaryHelper(
                {
                  uid: activeSelectedUser.uid,
                  displayName: activeSelectedUser.displayName,
                  sessionsCompleted: activeSelectedUser.sessionsCompleted,
                  goal: activeSelectedUser.goal,
                },
                bookings,
                todayIso
              );
              const activeUsageMetrics =
                userUsageByUid[activeSelectedUser.uid] ||
                resolveUserFairUsageSummary(
                  {
                    uid: activeSelectedUser.uid,
                    email: activeSelectedUser.email,
                    accessTier: activeSelectedUser.accessTier,
                    has14DayTrialActive:
                      activeSelectedUser.ft2Reason === 'free_14_day_trial_active',
                  },
                  fairUsageRecords
                );

              const sortedCheckIns = [...(activeSelectedProfile.weeklyCheckIns || [])].sort(
                (a, b) => b.loggedAtIso.localeCompare(a.loggedAtIso)
              );
              const latestCheckIn = sortedCheckIns[0] || null;
              const currentWeightKg =
                latestCheckIn?.weightKg ?? activeSelectedProfile.baselineWeightKg;
              const currentWaistCm =
                latestCheckIn?.waistCm ?? activeSelectedProfile.baselineWaistCm;
              const weightDeltaKg = Number(
                (currentWeightKg - activeSelectedProfile.baselineWeightKg).toFixed(1)
              );
              const waistDeltaCm = Number(
                (currentWaistCm - activeSelectedProfile.baselineWaistCm).toFixed(1)
              );

              const originalQ: ClientQuestionnaireVersionSnapshot =
                activeSelectedProfile.originalQuestionnaireSnapshot ||
                createQuestionnaireSnapshotFromProfile(activeSelectedProfile, {
                  versionNumber: 1,
                  versionLabel: 'Original Day-1 Intake Questionnaire',
                  recordedAtIso: activeSelectedProfile.baselineRecordedDateIso || '2026-09-06',
                });
              const amendedList = activeSelectedProfile.amendedQuestionnaireHistory || [];
              const activeAmendedQ: ClientQuestionnaireVersionSnapshot | null =
                amendedList.length > 0
                  ? amendedList[Math.min(selectedAmendedVersionIdx, amendedList.length - 1)]
                  : null;

              const tierReadableLabel =
                activeSelectedUser.accessTier === 'admin'
                  ? 'Trainer Admin (Unlimited)'
                  : activeSelectedUser.accessTier === 'paid'
                    ? 'Paying Client (PT · Free Unlimited)'
                    : activeSelectedUser.accessTier === 'paying_user'
                      ? 'Paying User (£12.99/mo · Unlimited)'
                      : 'Free User';

              return (
                <div className="space-y-6">
                  {/* Selected User Header, Admin Access Controls, Gauges & 5-Tab Bar */}
                  <div className="bg-white rounded-2xl border-2 border-slate-900 p-5 sm:p-6 shadow-sm space-y-5">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-700 font-bold">
                          <span>{tierReadableLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{activeSelectedUser.goal}</span>
                          <span aria-hidden="true">·</span>
                          <span>{activeSelectedProfile.phone}</span>
                          <span aria-hidden="true">·</span>
                          <span>Joined {activeSelectedUser.joinedDateLabel}</span>
                        </div>
                        <h4 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase">
                          {activeSelectedUser.displayName}
                        </h4>
                        <p className="text-xs text-slate-600">
                          {activeSelectedUser.email} · Tracker Status:{' '}
                          <strong className="text-slate-900">
                            {activeSelectedUser.ft2StatusLabel}
                          </strong>{' '}
                          · Emergency Contact: {activeSelectedProfile.emergencyContactName} (
                          {activeSelectedProfile.emergencyContactPhone})
                        </p>
                      </div>

                      {/* Top-Right Quick Summary Metrics */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="p-3 rounded-xl bg-slate-900 text-white text-center">
                          <div className="text-[10px] font-mono uppercase text-amber-400 font-bold">
                            Sessions Had
                          </div>
                          <div className="font-display text-xl font-bold">
                            {bookingSummary.totalAttendedCount}
                          </div>
                          <div className="text-[10px] text-slate-300">
                            {bookingSummary.totalHoursHad} hrs · {bookingSummary.totalUpcomingCount} booked
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                          <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">
                            AI Meals &amp; Runs
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900">
                            {selectedUserMeals.length} / {selectedUserRuns.length}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {selectedUserCycles.length} rides logged
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                          <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">
                            Weight / Waist
                          </div>
                          <div className="font-display text-base font-bold text-slate-900 mt-0.5">
                            {currentWeightKg}kg · {currentWaistCm}cm
                          </div>
                          <div className="text-[10px] font-mono text-emerald-700 font-bold">
                            {weightDeltaKg <= 0 ? `${weightDeltaKg}kg` : `+${weightDeltaKg}kg`} /{' '}
                            {waistDeltaCm <= 0 ? `${waistDeltaCm}cm` : `+${waistDeltaCm}cm`}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                          <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">
                            Workouts &amp; Stats
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900">
                            {selectedUserWorkouts.length}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {sortedCheckIns.length + selectedUserProgressCheckins.length} check-ins
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Admin Access Tier Switcher, 14-Day Trial Controls & Intro Banner Toggle */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono uppercase font-bold text-slate-600">
                          Tier &amp; Permissions:
                        </span>
                        <div className="inline-flex flex-wrap items-center rounded-lg bg-white border border-slate-200 p-0.5">
                          {(
                            [
                              { id: 'free', label: 'Free User' },
                              { id: 'paying_user', label: 'Paying User (£12.99)' },
                              { id: 'paid', label: 'Paying Client (PT)' },
                              { id: 'admin', label: 'Admin' },
                            ] as const
                          ).map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => handleChangeUserTier(activeSelectedUser, t.id)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold uppercase cursor-pointer transition-colors ${
                                activeSelectedUser.accessTier === t.id
                                  ? t.id === 'paid'
                                    ? 'bg-emerald-600 text-white'
                                    : t.id === 'paying_user'
                                      ? 'bg-amber-400 text-slate-950'
                                      : t.id === 'admin'
                                        ? 'bg-rose-600 text-white'
                                        : 'bg-slate-900 text-white'
                                  : 'text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>

                        {activeSelectedUser.accessTier === 'free' && (
                          <>
                            {activeSelectedUser.ft2Reason === 'free_14_day_trial_active' ? (
                              <button
                                type="button"
                                onClick={() => handleRevoke14DayTrialFromUser(activeSelectedUser)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Lock className="w-3 h-3" />
                                <span>Revoke 1-Wk Trial</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleGrant14DayTrialToUser(activeSelectedUser)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Unlock className="w-3 h-3" />
                                <span>Grant 1-Wk Trial</span>
                              </button>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            onTogglePaidBookedForUid(
                              activeSelectedUser.uid,
                              !activeSelectedUser.hasCompletedPaidBookingBannerLock
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer transition-colors ${
                            activeSelectedUser.hasCompletedPaidBookingBannerLock
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          {activeSelectedUser.hasCompletedPaidBookingBannerLock ? (
                            <>
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Paid Booked (Intro Banner Hidden)</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3 h-3 text-amber-600" />
                              <span>Intro Banner Visible</span>
                            </>
                          )}
                        </button>
                      </div>

                      {canDeleteUserRow(activeSelectedUser) && (
                        <button
                          type="button"
                          onClick={() => handleRequestDeleteUser(activeSelectedUser)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete User</span>
                        </button>
                      )}
                    </div>

                    {/* Selected Client Detailed AI Meal Scanner & AI Meal Planner Gauges */}
                    <AdminFairUsageGauge metrics={activeUsageMetrics} variant="detailed" />

                    {/* 5 Main Client View Tabs */}
                    <div
                      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2"
                      role="tablist"
                      aria-label="Selected User Usage Summary Tabs"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedUserTab === 'bookings_sessions'}
                        onClick={() => setSelectedUserTab('bookings_sessions')}
                        className={`px-3.5 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between gap-2 border-2 ${
                          selectedUserTab === 'bookings_sessions'
                            ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-xs'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <Calendar className="w-4 h-4 shrink-0" />
                          <span className="truncate">Bookings &amp; Sessions</span>
                        </span>
                        <span className="font-mono text-[11px] opacity-85 shrink-0">
                          {bookingSummary.totalAttendedCount} had
                        </span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedUserTab === 'ai_meal_tracker'}
                        onClick={() => setSelectedUserTab('ai_meal_tracker')}
                        className={`px-3.5 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between gap-2 border-2 ${
                          selectedUserTab === 'ai_meal_tracker'
                            ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-xs'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <Utensils className="w-4 h-4 shrink-0" />
                          <span className="truncate">AI Meal Scanner</span>
                        </span>
                        <span className="font-mono text-[11px] opacity-85 shrink-0">
                          {selectedUserMeals.length} meals
                        </span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedUserTab === 'fitness_tracker'}
                        onClick={() => setSelectedUserTab('fitness_tracker')}
                        className={`px-3.5 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between gap-2 border-2 ${
                          selectedUserTab === 'fitness_tracker'
                            ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-xs'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <Dumbbell className="w-4 h-4 shrink-0" />
                          <span className="truncate">Fitness &amp; GPS Tracker</span>
                        </span>
                        <span className="font-mono text-[11px] opacity-85 shrink-0">
                          {selectedUserWorkouts.length + selectedUserRuns.length + selectedUserCycles.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedUserTab === 'statistics'}
                        onClick={() => setSelectedUserTab('statistics')}
                        className={`px-3.5 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between gap-2 border-2 ${
                          selectedUserTab === 'statistics'
                            ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-xs'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <Scale className="w-4 h-4 shrink-0" />
                          <span className="truncate">Statistics (Weight/Waist)</span>
                        </span>
                        <span className="font-mono text-[11px] opacity-85 shrink-0">
                          {sortedCheckIns.length} entries
                        </span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedUserTab === 'goal_questionnaire'}
                        onClick={() => setSelectedUserTab('goal_questionnaire')}
                        className={`px-3.5 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between gap-2 border-2 ${
                          selectedUserTab === 'goal_questionnaire'
                            ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-xs'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <ClipboardCheck className="w-4 h-4 shrink-0" />
                          <span className="truncate">Goal Questionnaire</span>
                        </span>
                        <span className="font-mono text-[11px] opacity-85 shrink-0">
                          {1 + amendedList.length} ver
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* TAB 1: BOOKINGS & SESSIONS BREAKDOWN */}
                  {selectedUserTab === 'bookings_sessions' && (
                    <div className="space-y-6">
                      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                          <div>
                            <div className="text-xs font-mono uppercase tracking-wider text-slate-500 font-bold">
                              Session Attendance &amp; Format Breakdown
                            </div>
                            <h5 className="font-display text-lg sm:text-xl font-bold text-slate-900 uppercase">
                              Sessions {activeSelectedUser.displayName} Has Attended &amp; Booked
                            </h5>
                          </div>
                          <div className="text-xs font-mono font-bold text-slate-800">
                            {bookingSummary.totalAttendedCount} Completed ({bookingSummary.totalHoursHad} hrs) ·{' '}
                            {bookingSummary.totalUpcomingCount} Upcoming · £
                            {(bookingSummary.totalPaidPence / 100).toFixed(2)} Total
                          </div>
                        </div>

                        {bookingSummary.breakdownRows.length === 0 ? (
                          <p className="text-xs text-slate-600 py-4">
                            No sessions recorded yet for {activeSelectedUser.displayName}.
                          </p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="border-b border-slate-200 text-[11px] font-mono uppercase text-slate-500">
                                  <th className="py-2.5 pr-4">Session Type</th>
                                  <th className="py-2.5 px-3">Format / Rate</th>
                                  <th className="py-2.5 px-3 text-center">Attended</th>
                                  <th className="py-2.5 px-3 text-center">Upcoming</th>
                                  <th className="py-2.5 px-3 text-center">Hours Had</th>
                                  <th className="py-2.5 px-3">Share</th>
                                  <th className="py-2.5 pl-3 text-right">Latest / Next Date</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {bookingSummary.breakdownRows.map((row) => {
                                  const totalAll = Math.max(
                                    1,
                                    bookingSummary.totalAttendedCount +
                                      bookingSummary.totalUpcomingCount
                                  );
                                  const pct = Math.round((row.totalCount / totalAll) * 100);
                                  return (
                                    <tr key={row.typeKey} className="hover:bg-slate-50/80">
                                      <td className="py-3 pr-4 font-bold text-slate-900">
                                        {row.typeLabel}
                                      </td>
                                      <td className="py-3 px-3 font-mono text-slate-600">
                                        {row.categoryBadge}
                                      </td>
                                      <td className="py-3 px-3 text-center font-mono font-bold text-slate-900">
                                        {row.attendedCount} {row.attendedCount === 1 ? 'session' : 'sessions'}
                                      </td>
                                      <td className="py-3 px-3 text-center font-mono font-bold text-amber-700">
                                        {row.upcomingCount} booked
                                      </td>
                                      <td className="py-3 px-3 text-center font-mono text-slate-700">
                                        {row.totalHours} hrs
                                      </td>
                                      <td className="py-3 px-3 w-40">
                                        <div className="flex items-center gap-2">
                                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                            <div
                                              className="h-full bg-slate-900 rounded-full"
                                              style={{ width: `${pct}%` }}
                                            />
                                          </div>
                                          <span className="font-mono text-[11px] text-slate-600 w-9 text-right">
                                            {pct}%
                                          </span>
                                        </div>
                                      </td>
                                      <td className="py-3 pl-3 text-right font-mono text-slate-600">
                                        {formatDateDdMmYyyy(row.lastOrNextDateIso)}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                        {/* Left Column: Active Diary Schedule + Workout Routine card flush with bottom of Completed Attendance Log */}
                        <div className="flex flex-col gap-6 h-full">
                          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                            <div className="text-[11px] font-mono uppercase tracking-wider text-amber-700 font-bold">
                              Active Diary Schedule
                            </div>
                            <h5 className="font-display text-base sm:text-lg font-bold text-slate-900 uppercase">
                              Current &amp; Upcoming Bookings ({bookingSummary.upcomingBookings.length})
                            </h5>
                            {bookingSummary.upcomingBookings.length === 0 ? (
                              <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-600">
                                No upcoming bookings currently scheduled.
                              </div>
                            ) : (
                              <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                                {bookingSummary.upcomingBookings.map((b) => {
                                  const typeMeta = classifyBookingSessionType(b);
                                  return (
                                    <div
                                      key={b.id}
                                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                    >
                                      <div>
                                        <div className="text-xs font-mono font-bold text-slate-900">
                                          {formatDateDdMmYyyy(b.dateIso)} at {b.startTime} · {typeMeta.categoryBadge}
                                        </div>
                                        <div className="text-xs sm:text-sm font-bold text-slate-900">
                                          {b.offerTitle}
                                        </div>
                                      </div>
                                      <div className="text-right font-mono shrink-0">
                                        <div className="text-xs font-bold text-slate-900">
                                          £{((b.amountPaidPence || 0) / 100).toFixed(2)}
                                        </div>
                                        <div className="text-[10px] uppercase text-emerald-700 font-bold">
                                          Confirmed
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* WORKOUT ROUTINE CLICKABLE CARD (Below Active Diary Schedule, Flush With Bottom of Completed Attendance Log) */}
                          {(() => {
                            const totalPrescribedExercises = ALL_DAYS_OF_WEEK.reduce(
                              (sum, day) => sum + getDayExercises(day).length,
                              0
                            );
                            const primaryDay =
                              selectedTrainingDays.find((d) => getDayExercises(d).length > 0) ||
                              selectedTrainingDays[0] ||
                              'Monday';
                            const primaryDayExercises = getDayExercises(primaryDay);
                            const latestHistoryItem = routineHistory[0] || null;
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  setRoutineModalSelectedDay(primaryDay);
                                  setRoutineModalViewTab('schedule');
                                  setIsWorkoutRoutineModalOpen(true);
                                }}
                                className="w-full text-left flex-1 rounded-2xl border-2 border-slate-900 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white p-5 shadow-sm hover:border-amber-400 transition-all cursor-pointer flex flex-col justify-between gap-4 group"
                              >
                                <div className="space-y-3">
                                  <div className="flex items-start justify-between gap-3">
                                    <div>
                                      <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-bold flex items-center gap-1.5">
                                        <Sparkles className="w-3.5 h-3.5" />
                                        <span>Auto-Generated Schedule &amp; Coach Amendments</span>
                                      </div>
                                      <h5 className="font-display text-lg sm:text-xl font-bold text-white uppercase mt-0.5 group-hover:text-amber-300 transition-colors">
                                        Workout Routine
                                      </h5>
                                    </div>
                                    <span className="p-2.5 rounded-xl bg-amber-400 text-slate-950 shrink-0 group-hover:scale-105 transition-transform">
                                      <Dumbbell className="w-5 h-5" />
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-amber-300 font-bold">
                                      {selectedTrainingDays.length} Days/Wk:{' '}
                                      {selectedTrainingDays.map((d) => d.slice(0, 3)).join(', ') || 'None'}
                                    </span>
                                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-200">
                                      {totalPrescribedExercises} Prescribed Exercises
                                    </span>
                                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-emerald-300">
                                      {routineHistory.length} Change{routineHistory.length === 1 ? '' : 's'} Over Time
                                    </span>
                                  </div>

                                  {primaryDayExercises.length > 0 && (
                                    <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                                      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                                        {primaryDay} Preview ({weeklyRoutinePlan[primaryDay]?.focusTitle || routineGoalSplit})
                                      </div>
                                      {primaryDayExercises.slice(0, 3).map((ex) => (
                                        <div
                                          key={ex.id}
                                          className="flex items-center justify-between gap-2 text-xs text-slate-200"
                                        >
                                          <span className="font-semibold truncate">{ex.title}</span>
                                          <span className="font-mono text-amber-300 shrink-0">
                                            {ex.sets}×{ex.reps} @ {ex.weightKg}kg
                                          </span>
                                        </div>
                                      ))}
                                      {primaryDayExercises.length > 3 && (
                                        <div className="text-[11px] font-mono text-slate-400">
                                          +{primaryDayExercises.length - 3} more exercises…
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {latestHistoryItem && (
                                    <div className="text-[11px] text-slate-300 flex items-start gap-2">
                                      <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                                      <span className="line-clamp-2">
                                        Latest ({latestHistoryItem.actor}):{' '}
                                        <strong className="text-white">{latestHistoryItem.title}</strong>
                                      </span>
                                    </div>
                                  )}
                                </div>

                                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs font-bold text-amber-400 group-hover:text-amber-300">
                                  <span>Inspect Schedule, Timeline &amp; Make Coach Amendments</span>
                                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                                </div>
                              </button>
                            );
                          })()}
                        </div>

                        {/* Right Column: Completed Attendance Log */}
                        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col gap-3 h-full">
                          <div>
                            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 font-bold">
                              Completed Attendance Log
                            </div>
                            <h5 className="font-display text-base sm:text-lg font-bold text-slate-900 uppercase mt-0.5">
                              Past Sessions Attended ({bookingSummary.attendedBookings.length})
                            </h5>
                          </div>
                          {bookingSummary.attendedBookings.length === 0 ? (
                            <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-600 flex-1 flex items-center justify-center">
                              No past sessions recorded yet.
                            </div>
                          ) : (
                            <div className="space-y-2.5 flex-1 max-h-[460px] overflow-y-auto pr-1">
                              {bookingSummary.attendedBookings.map((b) => {
                                const typeMeta = classifyBookingSessionType(b);
                                return (
                                  <div
                                    key={b.id}
                                    className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                  >
                                    <div>
                                      <div className="text-xs font-mono text-slate-600">
                                        {formatDateDdMmYyyy(b.dateIso)} at {b.startTime} · {typeMeta.categoryBadge}
                                      </div>
                                      <div className="text-xs sm:text-sm font-bold text-slate-900">
                                        {b.offerTitle}
                                      </div>
                                    </div>
                                    <div className="text-right font-mono shrink-0">
                                      <div className="text-xs font-bold text-slate-900">
                                        £{((b.amountPaidPence || 0) / 100).toFixed(2)}
                                      </div>
                                      <div className="text-[10px] uppercase text-slate-500">
                                        Attended ({typeMeta.hours} hr)
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: AI MEAL SCANNER ENTRIES */}
                  {selectedUserTab === 'ai_meal_tracker' && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                        <div>
                          <div className="text-xs font-mono uppercase tracking-wider text-amber-700 font-bold">
                            Client Nutrition &amp; AI Meal Scanner Entries
                          </div>
                          <h5 className="font-display text-xl font-bold text-slate-900 uppercase">
                            {activeSelectedUser.displayName}&apos;s AI Meal Scanner ({selectedUserMeals.length})
                          </h5>
                          <p className="text-xs text-slate-600">
                            Daily Target: {activeSelectedProfile.targetDailyCalories} kcal ·{' '}
                            {activeSelectedProfile.targetProteinGrams}g Protein ·{' '}
                            {activeSelectedProfile.targetCarbsGrams}g Carbs ·{' '}
                            {activeSelectedProfile.targetFatGrams}g Fat
                          </p>
                        </div>

                        {onOpenClientAiMealTracker && (
                          <button
                            type="button"
                            onClick={() => onOpenClientAiMealTracker(activeSelectedUser.uid)}
                            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-2 cursor-pointer shrink-0 self-start sm:self-auto"
                          >
                            <ExternalLink className="w-4 h-4" />
                            <span>Open Full AI Meal Scanner Page</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[11px] font-mono uppercase text-slate-500">
                            Daily Calorie Target
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {activeSelectedProfile.targetDailyCalories} kcal
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[11px] font-mono uppercase text-slate-500">
                            Daily Protein Target
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {activeSelectedProfile.targetProteinGrams}g
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[11px] font-mono uppercase text-slate-500">
                            Carbs / Fat Targets
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {activeSelectedProfile.targetCarbsGrams}g /{' '}
                            {activeSelectedProfile.targetFatGrams}g
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[11px] font-mono uppercase text-slate-500">
                            Logged AI Meals
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {selectedUserMeals.length} entries
                          </div>
                        </div>
                      </div>

                      {selectedUserMeals.length === 0 ? (
                        <div className="p-8 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
                          <Utensils className="w-7 h-7 text-slate-400 mx-auto" />
                          <p className="text-sm font-bold text-slate-800">
                            No AI Meal Scanner entries logged for {activeSelectedUser.displayName} yet
                          </p>
                          <p className="text-xs text-slate-500">
                            Dietary Pattern: {activeSelectedProfile.typicalEatingPatternNotes}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                          {selectedUserMeals.map((meal) => (
                            <div
                              key={meal.id}
                              className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="space-y-1">
                                <div className="text-xs font-mono text-slate-500">
                                  {formatDateDdMmYyyy(meal.dateIso)} ·{' '}
                                  <strong className="text-slate-900">{meal.mealSlot}</strong>
                                </div>
                                <div className="text-sm font-bold text-slate-900">
                                  {meal.scheduleTitle}
                                </div>
                                {meal.itemsSummary && (
                                  <div className="text-xs text-slate-600">{meal.itemsSummary}</div>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-3 font-mono text-xs shrink-0">
                                <span className="font-bold text-slate-900">
                                  {meal.caloriesKcal} kcal
                                </span>
                                <span className="text-slate-700">P: {meal.proteinGrams}g</span>
                                <span className="text-slate-700">C: {meal.carbsGrams ?? 0}g</span>
                                <span className="text-slate-700">F: {meal.fatGrams ?? 0}g</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 3: FITNESS TRACKER (WORKOUTS + GPS RUN & CYCLE TRACKERS) */}
                  {selectedUserTab === 'fitness_tracker' && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                        <div>
                          <div className="text-xs font-mono uppercase tracking-wider text-amber-700 font-bold">
                            Logged Workouts, Run Tracker &amp; Cycle Tracker Entries
                          </div>
                          <h5 className="font-display text-xl font-bold text-slate-900 uppercase">
                            {activeSelectedUser.displayName}&apos;s Fitness Tracker
                          </h5>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setFitnessSubView('workouts')}
                            className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                              fitnessSubView === 'workouts'
                                ? 'bg-slate-900 text-amber-400'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            Workout Logs &amp; Assign Exercise ({selectedUserWorkouts.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setFitnessSubView('weekly_routine')}
                            className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                              fitnessSubView === 'weekly_routine'
                                ? 'bg-slate-900 text-amber-400'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            7-Day Weekly Routine &amp; Lift Benchmarks
                          </button>
                          <button
                            type="button"
                            onClick={() => setFitnessSubView('runs_cycles')}
                            className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                              fitnessSubView === 'runs_cycles'
                                ? 'bg-slate-900 text-amber-400'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            Run &amp; Cycle Tracker ({selectedUserRuns.length + selectedUserCycles.length})
                          </button>
                          {onOpenClientFitnessTracker && (
                            <button
                              type="button"
                              onClick={() => onOpenClientFitnessTracker(activeSelectedUser.uid)}
                              className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Open Full Fitness Tracker Page</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[11px] font-mono uppercase text-slate-500">
                            Total Logged Exercises
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {userSevenDayStats.totalLogs}
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[11px] font-mono uppercase text-slate-500">
                            7-Day Volume Lifted
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {userSevenDayStats.volume7d.toLocaleString()} kg
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[11px] font-mono uppercase text-slate-500">
                            Heaviest Logged Lift
                          </div>
                          <div className="font-display text-base font-bold text-slate-900 mt-0.5 truncate">
                            {userSevenDayStats.topLift.kg > 0
                              ? `${userSevenDayStats.topLift.name} (${userSevenDayStats.topLift.kg}kg)`
                              : '—'}
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[11px] font-mono uppercase text-slate-500">
                            GPS Runs / Rides &amp; Stats
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {selectedUserRuns.length + selectedUserCycles.length}{' '}
                            <span className="text-xs font-mono font-normal text-slate-600">
                              ({selectedUserProgressCheckins.length + sortedCheckIns.length} check-ins)
                            </span>
                          </div>
                        </div>
                      </div>

                      {fitnessSubView === 'workouts' ? (
                        <div className="space-y-6">
                          {/* Coach Assign Single Exercise Form */}
                          {onAdminLogWorkoutForClient && (
                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                              <div className="flex items-center justify-between gap-2 mb-3">
                                <h6 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                                  <Plus className="w-4 h-4 text-amber-600" />
                                  Log or Assign Exercise to {activeSelectedUser.displayName}
                                </h6>
                                <span className="text-[11px] text-slate-500">
                                  Saves directly to client&apos;s Fitness Tracker
                                </span>
                              </div>

                              <form onSubmit={handleAssignSingleExercise} className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                                  <div className="sm:col-span-2">
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                      Exercise
                                    </label>
                                    <select
                                      value={assignExerciseName}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setAssignExerciseName(val);
                                        const matched = catalogExercises.find(
                                          (c) => c.title === val
                                        );
                                        if (matched && activeSelectedProfile) {
                                          setAssignSets(String(matched.defaultSets));
                                          setAssignReps(String(matched.defaultReps));
                                          setAssignWeightKg(
                                            String(
                                              computePersonalizedPresetWeight(
                                                matched,
                                                activeSelectedProfile
                                              )
                                            )
                                          );
                                        }
                                      }}
                                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                    >
                                      {catalogExercises.map((ex) => (
                                        <option key={ex.presetId} value={ex.title}>
                                          {ex.title} ({ex.groupCategory})
                                        </option>
                                      ))}
                                      <option value="__custom__">+ Custom Exercise Name...</option>
                                    </select>
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                      Session Date
                                    </label>
                                    <UkDateInput
                                      value={assignDateIso}
                                      onChange={(e) => setAssignDateIso(e.target.value)}
                                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                      Sets
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={20}
                                      value={assignSets}
                                      onChange={(e) => setAssignSets(e.target.value)}
                                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                      Reps
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={100}
                                      value={assignReps}
                                      onChange={(e) => setAssignReps(e.target.value)}
                                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                      Weight (kg)
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      max={500}
                                      value={assignWeightKg}
                                      onChange={(e) => setAssignWeightKg(e.target.value)}
                                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                    />
                                  </div>
                                </div>

                                {assignExerciseName === '__custom__' && (
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                      Custom Exercise Name
                                    </label>
                                    <input
                                      type="text"
                                      value={customExerciseName}
                                      onChange={(e) => setCustomExerciseName(e.target.value)}
                                      placeholder="e.g. Safety Bar Box Squat"
                                      required
                                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                    />
                                  </div>
                                )}

                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                                  <input
                                    type="text"
                                    value={assignNotes}
                                    onChange={(e) => setAssignNotes(e.target.value)}
                                    placeholder="Coach cues or session notes..."
                                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                  />
                                  <button
                                    type="submit"
                                    className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                                  >
                                    <Plus className="w-4 h-4" />
                                    <span>Log Exercise for Client</span>
                                  </button>
                                </div>
                              </form>

                              {/* 1-Click Full Coach Session Presets */}
                              <div className="mt-4 pt-3 border-t border-slate-200/80">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-2">
                                  Or 1-Click Assign a Complete Studio Session Block:
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {COACH_SESSION_PRESETS.map((preset) => (
                                    <div
                                      key={preset.id}
                                      className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900 truncate">
                                          {preset.title}
                                        </p>
                                        <p className="text-[10px] text-slate-500 truncate">
                                          {preset.exercises.length} exercises · {preset.summary}
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleAssignPresetSession(preset)}
                                        className="px-2.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-amber-400 text-[11px] font-bold shrink-0 cursor-pointer"
                                      >
                                        + Assign Block
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Client Logged Workouts List */}
                          <div className="space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <h6 className="font-display text-base font-bold text-slate-900 uppercase">
                                {activeSelectedUser.displayName}&apos;s Logged Workouts (
                                {displayedUserWorkouts.length})
                              </h6>
                              <div className="relative w-full sm:w-64">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                  type="text"
                                  value={logSearchQuery}
                                  onChange={(e) => setLogSearchQuery(e.target.value)}
                                  placeholder="Filter by exercise, date, or note..."
                                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300"
                                />
                              </div>
                            </div>

                            {displayedUserWorkouts.length === 0 ? (
                              <div className="p-8 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                                No strength workout logs recorded yet for{' '}
                                {activeSelectedUser.displayName}.
                              </div>
                            ) : (
                              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                                {displayedUserWorkouts.slice(0, 60).map((log) => {
                                  const vol =
                                    log.totalVolumeKg || log.sets * log.reps * log.weightKg;
                                  return (
                                    <div
                                      key={log.id}
                                      className="p-3 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                    >
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2 text-xs">
                                          <span className="font-mono font-bold text-slate-600">
                                            {formatDateDdMmYyyy(log.dateIso)}
                                          </span>
                                          <span aria-hidden="true">·</span>
                                          <span className="font-bold text-slate-900">
                                            {log.exerciseName}
                                          </span>
                                        </div>
                                        {log.notes && (
                                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                                            {log.notes}
                                          </p>
                                        )}
                                      </div>

                                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                                        <div className="text-right font-mono">
                                          <p className="text-xs font-bold text-slate-900">
                                            {log.sets} sets × {log.reps} reps @ {log.weightKg} kg
                                          </p>
                                          <p className="text-[11px] text-slate-500">
                                            {vol.toLocaleString()} kg volume
                                          </p>
                                        </div>
                                        {onDeleteWorkoutLog && (
                                          <button
                                            type="button"
                                            onClick={() => onDeleteWorkoutLog(log)}
                                            title="Delete workout log"
                                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : fitnessSubView === 'weekly_routine' ? (
                        /* 7-Day Weekly Routine & Benchmarks Sub-View */
                        <div className="space-y-6">
                          <form
                            onSubmit={handleSaveClientBenchmarks}
                            className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <h6 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                                  {activeSelectedUser.displayName}&apos;s Compound Lift Benchmarks
                                  &amp; Coach Focus
                                </h6>
                                <p className="text-[11px] text-slate-500">
                                  Working weights in the client&apos;s routine scale from these 1RM
                                  benchmarks.
                                </p>
                              </div>
                              <button
                                type="submit"
                                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>Save Benchmarks &amp; Notes</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Squat 1RM (kg)
                                </label>
                                <input
                                  type="number"
                                  value={editSquatKg}
                                  onChange={(e) => setEditSquatKg(e.target.value)}
                                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Deadlift 1RM (kg)
                                </label>
                                <input
                                  type="number"
                                  value={editDeadliftKg}
                                  onChange={(e) => setEditDeadliftKg(e.target.value)}
                                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Bench 1RM (kg)
                                </label>
                                <input
                                  type="number"
                                  value={editBenchKg}
                                  onChange={(e) => setEditBenchKg(e.target.value)}
                                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Overhead Press (kg)
                                </label>
                                <input
                                  type="number"
                                  value={editOhpKg}
                                  onChange={(e) => setEditOhpKg(e.target.value)}
                                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                />
                              </div>
                              <div className="col-span-2 sm:col-span-1">
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Progression Status
                                </label>
                                <select
                                  value={editBenchmarkStatus}
                                  onChange={(e) =>
                                    setEditBenchmarkStatus(
                                      e.target.value as
                                        | 'Exceeding Target'
                                        | 'On Track'
                                        | 'Needs Adjustment'
                                        | 'Unknown'
                                    )
                                  }
                                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                >
                                  <option value="Unknown">Unknown</option>
                                  <option value="Exceeding Target">Exceeding Target</option>
                                  <option value="On Track">On Track</option>
                                  <option value="Needs Adjustment">Needs Adjustment</option>
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                Coach&apos;s Next Training Block Focus Note
                              </label>
                              <input
                                type="text"
                                value={editNextBlockFocus}
                                onChange={(e) => setEditNextBlockFocus(e.target.value)}
                                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                              />
                            </div>
                          </form>

                          {/* 7-Day Weekly Routine Editor */}
                          <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div>
                                <h6 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                                  Prescribed 7-Day Weekly Routine for{' '}
                                  {activeSelectedUser.displayName}
                                </h6>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  value={routineGoalSplit}
                                  onChange={(e) =>
                                    setRoutineGoalSplit(e.target.value as RoutineGoalSplitOption)
                                  }
                                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-semibold"
                                >
                                  <option value="Strength Training">Strength Training Split</option>
                                  <option value="Chest, Arms, Legs & Glutes Split">
                                    Chest, Arms, Legs &amp; Glutes Split
                                  </option>
                                  <option value="Weight Loss & Nutrition">
                                    Weight Loss &amp; Metabolic Split
                                  </option>
                                  <option value="Running Club">
                                    Running Club &amp; 5K Conditioning
                                  </option>
                                  <option value="Duo Sessions">Duo Partner Strength Split</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={handleAutoGenerateClientRoutine}
                                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>Auto-Build &amp; Prescribe 7-Day Plan</span>
                                </button>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {ALL_DAYS_OF_WEEK.map((day) => {
                                const isTrainingDay = selectedTrainingDays.includes(day);
                                const dayCount = getDayExercises(day).length;
                                return (
                                  <button
                                    key={day}
                                    type="button"
                                    onClick={() => setActiveRoutineDay(day)}
                                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                                      activeRoutineDay === day
                                        ? 'bg-slate-900 text-amber-400 border-slate-900'
                                        : isTrainingDay
                                          ? 'bg-amber-50 text-slate-900 border-amber-300'
                                          : 'bg-slate-50 text-slate-600 border-slate-200'
                                    }`}
                                  >
                                    <span>{day.slice(0, 3)}</span>
                                    <span className="font-mono text-[10px]">({dayCount})</span>
                                  </button>
                                );
                              })}
                            </div>

                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <h6 className="font-display text-base font-bold text-slate-900 uppercase">
                                    {activeRoutineDay} Prescription
                                  </h6>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleRoutineDay(activeRoutineDay)}
                                    className="text-xs font-mono underline text-slate-700 cursor-pointer"
                                  >
                                    {selectedTrainingDays.includes(activeRoutineDay)
                                      ? 'Primary Training Day'
                                      : 'Active Recovery Day'}
                                  </button>
                                </div>

                                {getDayExercises(activeRoutineDay).length > 0 &&
                                  onAdminLogWorkoutForClient && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handlePushRoutineDayToWorkoutLogs(activeRoutineDay)
                                      }
                                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>
                                        Mark {activeRoutineDay} Completed &amp; Log to History
                                      </span>
                                    </button>
                                  )}
                              </div>

                              {getDayExercises(activeRoutineDay).length === 0 ? (
                                <p className="text-xs text-slate-500 py-2">
                                  No exercises prescribed for {activeRoutineDay}.
                                </p>
                              ) : (
                                <div className="space-y-2">
                                  {getDayExercises(activeRoutineDay).map((item, idx) => (
                                    <div
                                      key={item.id}
                                      className="p-3 rounded-lg bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                    >
                                      <div>
                                        <div className="text-xs sm:text-sm font-bold text-slate-900">
                                          {idx + 1}. {item.title} ({item.groupCategory})
                                        </div>
                                        <p className="text-[11px] text-slate-500">{item.notes}</p>
                                      </div>
                                      <div className="flex items-center gap-3 shrink-0 font-mono text-xs">
                                        <span className="font-bold text-slate-900">
                                          {item.sets} × {item.reps} @ {item.weightKg} kg
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleRemoveRoutineExercise(activeRoutineDay, item.id)
                                          }
                                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2">
                                <select
                                  value={assignExerciseName}
                                  onChange={(e) => setAssignExerciseName(e.target.value)}
                                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                >
                                  {catalogExercises.map((ex) => (
                                    <option key={ex.presetId} value={ex.title}>
                                      {ex.title}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="number"
                                  min={1}
                                  max={20}
                                  value={assignSets}
                                  onChange={(e) => setAssignSets(e.target.value)}
                                  className="w-16 px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                  placeholder="Sets"
                                />
                                <span className="text-xs text-slate-500">×</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={100}
                                  value={assignReps}
                                  onChange={(e) => setAssignReps(e.target.value)}
                                  className="w-16 px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                  placeholder="Reps"
                                />
                                <span className="text-xs text-slate-500">@</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={500}
                                  value={assignWeightKg}
                                  onChange={(e) => setAssignWeightKg(e.target.value)}
                                  className="w-20 px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                  placeholder="kg"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAddExerciseToRoutineDay(activeRoutineDay)}
                                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add to {activeRoutineDay}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                          <div className="space-y-2.5">
                            <h6 className="font-display text-sm font-bold text-slate-900 uppercase">
                              GPS Run Tracker Logs ({selectedUserRuns.length})
                            </h6>
                            {selectedUserRuns.length === 0 ? (
                              <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                                No GPS runs logged yet.
                              </div>
                            ) : (
                              <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                                {selectedUserRuns.map((run) => (
                                  <div
                                    key={run.id}
                                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2"
                                  >
                                    <div>
                                      <div className="text-xs font-mono text-slate-600">
                                        {formatDateDdMmYyyy(run.dateIso)}
                                      </div>
                                      <div className="text-xs sm:text-sm font-bold text-slate-900">
                                        {run.routeName || 'Tracked GPS Run'}
                                      </div>
                                    </div>
                                    <div className="text-right font-mono text-xs shrink-0">
                                      <div className="font-bold text-slate-900">
                                        {(run.distanceMeters / 1000).toFixed(2)} km
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {Math.round(run.durationSeconds / 60)} min · {run.avgSpeedKmh.toFixed(1)} km/h
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="space-y-2.5">
                            <h6 className="font-display text-sm font-bold text-slate-900 uppercase">
                              GPS Cycle Tracker Logs ({selectedUserCycles.length})
                            </h6>
                            {selectedUserCycles.length === 0 ? (
                              <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                                No GPS cycle rides logged yet.
                              </div>
                            ) : (
                              <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                                {selectedUserCycles.map((ride) => (
                                  <div
                                    key={ride.id}
                                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2"
                                  >
                                    <div>
                                      <div className="text-xs font-mono text-slate-600">
                                        {formatDateDdMmYyyy(ride.dateIso)} · {ride.bikeMake} {ride.bikeModel}
                                      </div>
                                      <div className="text-xs sm:text-sm font-bold text-slate-900">
                                        {ride.routeName || 'Tracked GPS Ride'}
                                      </div>
                                    </div>
                                    <div className="text-right font-mono text-xs shrink-0">
                                      <div className="font-bold text-slate-900">
                                        {(ride.distanceMeters / 1000).toFixed(2)} km
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {Math.round(ride.durationSeconds / 60)} min · {ride.avgSpeedKmh.toFixed(1)} km/h
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 4: STATISTICS (WEIGHT, WAIST, LIFTS, CARDIO) */}
                  {selectedUserTab === 'statistics' && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                        <div>
                          <div className="text-xs font-mono uppercase tracking-wider text-amber-700 font-bold">
                            Body Anthropometrics &amp; Performance Progression
                          </div>
                          <h5 className="font-display text-xl font-bold text-slate-900 uppercase">
                            {activeSelectedUser.displayName}&apos;s Statistics (Weight, Waist Size &amp; Lifts)
                          </h5>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Comparing Original Day-1 Baseline (
                            {formatDateDdMmYyyy(activeSelectedProfile.baselineRecordedDateIso)}) against dated statistics &amp; measurements
                          </p>
                        </div>

                        {onOpenClientProfilePage && (
                          <button
                            type="button"
                            onClick={() => onOpenClientProfilePage(activeSelectedUser.uid)}
                            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-2 cursor-pointer shrink-0 self-start sm:self-auto"
                          >
                            <ExternalLink className="w-4 h-4" />
                            <span>Open Full Client Profile &amp; Stats Page</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">
                            Body Weight
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {currentWeightKg} kg
                          </div>
                          <div className="text-[11px] font-mono text-slate-600 mt-1">
                            Start: {activeSelectedProfile.baselineWeightKg}kg · Target:{' '}
                            {activeSelectedProfile.targetWeightKg}kg
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">
                            Waist Size
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {currentWaistCm} cm
                          </div>
                          <div className="text-[11px] font-mono text-slate-600 mt-1">
                            Start: {activeSelectedProfile.baselineWaistCm}cm · Target:{' '}
                            {activeSelectedProfile.targetWaistCm}cm
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">
                            Hips / Chest
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {latestCheckIn?.hipsCm ?? activeSelectedProfile.baselineHipsCm} /{' '}
                            {latestCheckIn?.chestCm ?? activeSelectedProfile.baselineChestCm} cm
                          </div>
                          <div className="text-[11px] font-mono text-slate-600 mt-1">
                            Start: {activeSelectedProfile.baselineHipsCm} /{' '}
                            {activeSelectedProfile.baselineChestCm}cm
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">
                            Body Fat % / RHR
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {latestCheckIn?.bodyFatPct ?? activeSelectedProfile.baselineBodyFatPct}% ·{' '}
                            {latestCheckIn?.restingHrBpm ??
                              activeSelectedProfile.baselineRestingHrBpm}{' '}
                            bpm
                          </div>
                          <div className="text-[11px] font-mono text-slate-600 mt-1">
                            Start: {activeSelectedProfile.baselineBodyFatPct}% ·{' '}
                            {activeSelectedProfile.baselineRestingHrBpm} bpm
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">
                            Squat / Deadlift
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {latestCheckIn?.squatBenchmarkKg ??
                              activeSelectedProfile.baselineSquatKg}
                            kg /{' '}
                            {latestCheckIn?.deadliftBenchmarkKg ??
                              activeSelectedProfile.baselineDeadliftKg}
                            kg
                          </div>
                          <div className="text-[11px] font-mono text-slate-600 mt-1">
                            Target: {activeSelectedProfile.targetSquatKg}kg /{' '}
                            {activeSelectedProfile.targetDeadliftKg}kg
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">
                            Bench / 5K Time
                          </div>
                          <div className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {latestCheckIn?.benchPressBenchmarkKg ??
                              activeSelectedProfile.baselineBenchPressKg}
                            kg ·{' '}
                            {formatSecondsToMmSs(
                              latestCheckIn?.fiveKmTimeSeconds ??
                                activeSelectedProfile.baselineFiveKmSeconds
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-600 mt-1">
                            Target: {activeSelectedProfile.targetBenchKg}kg ·{' '}
                            {formatSecondsToMmSs(activeSelectedProfile.targetFiveKmSeconds)}
                          </div>
                        </div>
                      </div>

                      {/* Record New Statistics Entry Form */}
                      <form
                        onSubmit={handleAdminRecordClientStatistics}
                        className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                      >
                        <div className="text-xs font-mono uppercase tracking-wider text-slate-700 font-bold flex items-center gap-1.5">
                          <Scale className="w-3.5 h-3.5 text-amber-600" />
                          <span>
                            Record New Statistics Measurement for {activeSelectedUser.displayName}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                              Date
                            </label>
                            <UkDateInput
                              value={adminStatDateIso}
                              onChange={(e) => setAdminStatDateIso(e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                              Weight (kg)
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              value={adminStatWeightKg}
                              onChange={(e) => setAdminStatWeightKg(e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                              Waist (cm)
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              value={adminStatWaistCm}
                              onChange={(e) => setAdminStatWaistCm(e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                              Hips (cm)
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              value={adminStatHipsCm}
                              onChange={(e) => setAdminStatHipsCm(e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                              Chest (cm)
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              value={adminStatChestCm}
                              onChange={(e) => setAdminStatChestCm(e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                              Body Fat (%)
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              value={adminStatBodyFatPct}
                              onChange={(e) => setAdminStatBodyFatPct(e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono"
                            />
                          </div>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            value={adminStatNotes}
                            onChange={(e) => setAdminStatNotes(e.target.value)}
                            placeholder="Measurement & check-in notes..."
                            className="flex-1 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs text-slate-800"
                          />
                          <button
                            type="submit"
                            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Save Statistics Entry</span>
                          </button>
                        </div>
                      </form>

                      <div className="space-y-2.5">
                        <h6 className="font-display text-base font-bold text-slate-900 uppercase">
                          Dated Statistics &amp; Measurement History ({sortedCheckIns.length})
                        </h6>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-[11px] font-mono uppercase text-slate-500">
                                <th className="py-2 pr-3">Date</th>
                                <th className="py-2 px-2">Weight</th>
                                <th className="py-2 px-2">Waist</th>
                                <th className="py-2 px-2">Hips / Chest</th>
                                <th className="py-2 px-2">Body Fat</th>
                                <th className="py-2 px-2">Squat / Deadlift / Bench</th>
                                <th className="py-2 px-2">5K Time</th>
                                <th className="py-2 pl-2">Notes</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {sortedCheckIns.map((ci) => (
                                <tr key={ci.id} className="hover:bg-slate-50">
                                  <td className="py-2.5 pr-3 font-mono font-bold text-slate-900">
                                    {formatDateDdMmYyyy(ci.loggedAtIso)}
                                  </td>
                                  <td className="py-2.5 px-2 font-mono font-bold text-slate-900">
                                    {ci.weightKg} kg
                                  </td>
                                  <td className="py-2.5 px-2 font-mono font-bold text-amber-800">
                                    {ci.waistCm} cm
                                  </td>
                                  <td className="py-2.5 px-2 font-mono text-slate-600">
                                    {ci.hipsCm} / {ci.chestCm} cm
                                  </td>
                                  <td className="py-2.5 px-2 font-mono text-slate-600">
                                    {ci.bodyFatPct ?? '—'}%
                                  </td>
                                  <td className="py-2.5 px-2 font-mono text-slate-800">
                                    {ci.squatBenchmarkKg} / {ci.deadliftBenchmarkKg} /{' '}
                                    {ci.benchPressBenchmarkKg} kg
                                  </td>
                                  <td className="py-2.5 px-2 font-mono text-slate-600">
                                    {formatSecondsToMmSs(ci.fiveKmTimeSeconds)}
                                  </td>
                                  <td className="py-2.5 pl-2 text-slate-600 max-w-xs truncate">
                                    {ci.clientNotes}
                                  </td>
                                </tr>
                              ))}
                              <tr className="bg-slate-50/90 font-semibold">
                                <td className="py-2.5 pr-3 font-mono text-slate-700">
                                  {formatDateDdMmYyyy(activeSelectedProfile.baselineRecordedDateIso)}{' '}
                                  (Day-1 Baseline)
                                </td>
                                <td className="py-2.5 px-2 font-mono text-slate-900">
                                  {activeSelectedProfile.baselineWeightKg} kg
                                </td>
                                <td className="py-2.5 px-2 font-mono text-slate-900">
                                  {activeSelectedProfile.baselineWaistCm} cm
                                </td>
                                <td className="py-2.5 px-2 font-mono text-slate-600">
                                  {activeSelectedProfile.baselineHipsCm} /{' '}
                                  {activeSelectedProfile.baselineChestCm} cm
                                </td>
                                <td className="py-2.5 px-2 font-mono text-slate-600">
                                  {activeSelectedProfile.baselineBodyFatPct}%
                                </td>
                                <td className="py-2.5 px-2 font-mono text-slate-800">
                                  {activeSelectedProfile.baselineSquatKg} /{' '}
                                  {activeSelectedProfile.baselineDeadliftKg} /{' '}
                                  {activeSelectedProfile.baselineBenchPressKg} kg
                                </td>
                                <td className="py-2.5 px-2 font-mono text-slate-600">
                                  {formatSecondsToMmSs(activeSelectedProfile.baselineFiveKmSeconds)}
                                </td>
                                <td className="py-2.5 pl-2 text-slate-500">
                                  Locked Original Day-1 Baseline
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 5: GOAL QUESTIONNAIRE HISTORY */}
                  {selectedUserTab === 'goal_questionnaire' && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-6">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                        <div>
                          <div className="text-xs font-mono uppercase tracking-wider text-amber-700 font-bold">
                            Original Day-1 Intake vs Client Amended Versions
                          </div>
                          <h5 className="font-display text-xl font-bold text-slate-900 uppercase">
                            {activeSelectedUser.displayName}&apos;s Goal Questionnaire History
                          </h5>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Day-1 Intake Snapshot is permanently preserved alongside any goals,
                            macros, or schedule updates submitted by the user.
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                            <button
                              type="button"
                              onClick={() => setQuestionnaireViewMode('comparison')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                                questionnaireViewMode === 'comparison'
                                  ? 'bg-slate-900 text-amber-400'
                                  : 'text-slate-700 hover:text-slate-900'
                              }`}
                            >
                              Original vs Amended ({1 + amendedList.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setQuestionnaireViewMode('original')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                                questionnaireViewMode === 'original'
                                  ? 'bg-slate-900 text-amber-400'
                                  : 'text-slate-700 hover:text-slate-900'
                              }`}
                            >
                              Original Day-1 Only
                            </button>
                            {amendedList.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setQuestionnaireViewMode('amended')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                                  questionnaireViewMode === 'amended'
                                    ? 'bg-slate-900 text-amber-400'
                                    : 'text-slate-700 hover:text-slate-900'
                                }`}
                              >
                                Latest Amended Only
                              </button>
                            )}
                          </div>

                          {onOpenClientProfilePage && (
                            <button
                              type="button"
                              onClick={() => onOpenClientProfilePage(activeSelectedUser.uid)}
                              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Edit on Client Profile Page</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {amendedList.length > 1 && questionnaireViewMode !== 'original' && (
                        <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                          <span className="font-mono font-bold uppercase text-slate-600">
                            Select Amended Version:
                          </span>
                          {amendedList.map((ver, idx) => (
                            <button
                              key={ver.versionId}
                              type="button"
                              onClick={() => setSelectedAmendedVersionIdx(idx)}
                              className={`px-3 py-1 rounded-lg font-mono font-bold cursor-pointer ${
                                selectedAmendedVersionIdx === idx
                                  ? 'bg-slate-900 text-amber-400'
                                  : 'bg-white border border-slate-300 text-slate-700'
                              }`}
                            >
                              {ver.versionLabel} ({ver.recordedAtIso})
                            </button>
                          ))}
                        </div>
                      )}

                      {(() => {
                        const formatGoalsList = (q: ClientQuestionnaireVersionSnapshot) =>
                          q.selectedGoals && q.selectedGoals.length > 0
                            ? q.selectedGoals.join(' + ')
                            : q.primaryGoal;

                        const rows = [
                          {
                            section: 'Goals & Motivation',
                            label: 'Primary Training Goal(s)',
                            originalVal: formatGoalsList(originalQ),
                            amendedVal: activeAmendedQ
                              ? formatGoalsList(activeAmendedQ)
                              : formatGoalsList(originalQ),
                          },
                          {
                            section: 'Goals & Motivation',
                            label: 'Specific 12-Week Goal Target',
                            originalVal: originalQ.specific12WeekTarget,
                            amendedVal:
                              activeAmendedQ?.specific12WeekTarget ??
                              originalQ.specific12WeekTarget,
                          },
                          {
                            section: 'Goals & Motivation',
                            label: 'Core Motivation ("Why Now")',
                            originalVal: originalQ.coreMotivationWhyNow,
                            amendedVal:
                              activeAmendedQ?.coreMotivationWhyNow ??
                              originalQ.coreMotivationWhyNow,
                          },
                          {
                            section: 'Goals & Motivation',
                            label: 'Biggest Past Obstacles',
                            originalVal: originalQ.biggestPastObstacles,
                            amendedVal:
                              activeAmendedQ?.biggestPastObstacles ??
                              originalQ.biggestPastObstacles,
                          },
                          {
                            section: 'Schedule & Lifestyle',
                            label: 'Preferred Training Days / Week',
                            originalVal: `${originalQ.preferredTrainingDaysPerWeek} days / week`,
                            amendedVal: `${
                              activeAmendedQ?.preferredTrainingDaysPerWeek ??
                              originalQ.preferredTrainingDaysPerWeek
                            } days / week`,
                          },
                          {
                            section: 'Schedule & Lifestyle',
                            label: 'Preferred Session Window',
                            originalVal: originalQ.preferredSessionWindow,
                            amendedVal:
                              activeAmendedQ?.preferredSessionWindow ??
                              originalQ.preferredSessionWindow,
                          },
                          {
                            section: 'Schedule & Lifestyle',
                            label: 'Daily Activity Level & Sleep',
                            originalVal: `${originalQ.dailyActivityLevel} · ${originalQ.averageSleepHours} hrs sleep · Stress ${originalQ.stressLevelOneToTen}/10`,
                            amendedVal: `${
                              activeAmendedQ?.dailyActivityLevel ?? originalQ.dailyActivityLevel
                            } · ${
                              activeAmendedQ?.averageSleepHours ?? originalQ.averageSleepHours
                            } hrs sleep · Stress ${
                              activeAmendedQ?.stressLevelOneToTen ?? originalQ.stressLevelOneToTen
                            }/10`,
                          },
                          {
                            section: 'Body & Performance Targets',
                            label: 'Target Weight & Target Waist Size',
                            originalVal: `${originalQ.targetWeightKg} kg · ${originalQ.targetWaistCm} cm waist`,
                            amendedVal: `${
                              activeAmendedQ?.targetWeightKg ?? originalQ.targetWeightKg
                            } kg · ${
                              activeAmendedQ?.targetWaistCm ?? originalQ.targetWaistCm
                            } cm waist`,
                          },
                          {
                            section: 'Body & Performance Targets',
                            label: 'Target Compound Lifts (Squat / Deadlift / Bench)',
                            originalVal: `${originalQ.targetSquatKg}kg / ${originalQ.targetDeadliftKg}kg / ${originalQ.targetBenchKg}kg`,
                            amendedVal: `${
                              activeAmendedQ?.targetSquatKg ?? originalQ.targetSquatKg
                            }kg / ${
                              activeAmendedQ?.targetDeadliftKg ?? originalQ.targetDeadliftKg
                            }kg / ${
                              activeAmendedQ?.targetBenchKg ?? originalQ.targetBenchKg
                            }kg`,
                          },
                          {
                            section: 'Body & Performance Targets',
                            label: 'Target 5K Run Time',
                            originalVal: formatSecondsToMmSs(originalQ.targetFiveKmSeconds),
                            amendedVal: formatSecondsToMmSs(
                              activeAmendedQ?.targetFiveKmSeconds ?? originalQ.targetFiveKmSeconds
                            ),
                          },
                          {
                            section: 'Nutrition & Macros',
                            label: 'Daily Calorie & Macro Targets',
                            originalVal: `${originalQ.targetDailyCalories} kcal · P: ${originalQ.targetProteinGrams}g · C: ${originalQ.targetCarbsGrams}g · F: ${originalQ.targetFatGrams}g`,
                            amendedVal: `${
                              activeAmendedQ?.targetDailyCalories ?? originalQ.targetDailyCalories
                            } kcal · P: ${
                              activeAmendedQ?.targetProteinGrams ?? originalQ.targetProteinGrams
                            }g · C: ${
                              activeAmendedQ?.targetCarbsGrams ?? originalQ.targetCarbsGrams
                            }g · F: ${
                              activeAmendedQ?.targetFatGrams ?? originalQ.targetFatGrams
                            }g`,
                          },
                          {
                            section: 'Nutrition & Macros',
                            label: 'Dietary Preferences & Typical Eating Pattern',
                            originalVal: `${originalQ.dietaryPreferencesOrAllergies} · ${originalQ.typicalEatingPatternNotes}`,
                            amendedVal: `${
                              activeAmendedQ?.dietaryPreferencesOrAllergies ??
                              originalQ.dietaryPreferencesOrAllergies
                            } · ${
                              activeAmendedQ?.typicalEatingPatternNotes ??
                              originalQ.typicalEatingPatternNotes
                            }`,
                          },
                          {
                            section: 'Health, Injuries & PAR-Q',
                            label: 'Injuries, Joint Niggles & Movement Screening',
                            originalVal: `${originalQ.injuriesOrJointNiggles} · ${originalQ.movementScreeningNotes}`,
                            amendedVal: `${
                              activeAmendedQ?.injuriesOrJointNiggles ??
                              originalQ.injuriesOrJointNiggles
                            } · ${
                              activeAmendedQ?.movementScreeningNotes ??
                              originalQ.movementScreeningNotes
                            }`,
                          },
                          {
                            section: 'Health, Injuries & PAR-Q',
                            label: 'Medical Conditions & PAR-Q Clearance',
                            originalVal: `${originalQ.medicalConditionsOrMedications} · Cleared: ${
                              originalQ.parqClearedForExercise ? 'Yes' : 'No'
                            }`,
                            amendedVal: `${
                              activeAmendedQ?.medicalConditionsOrMedications ??
                              originalQ.medicalConditionsOrMedications
                            } · Cleared: ${
                              (activeAmendedQ?.parqClearedForExercise ??
                              originalQ.parqClearedForExercise)
                                ? 'Yes'
                                : 'No'
                            }`,
                          },
                        ];

                        return (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="border-b-2 border-slate-900 text-[11px] font-mono uppercase text-slate-600">
                                  <th className="py-3 pr-4 w-56">Questionnaire Field</th>
                                  {(questionnaireViewMode === 'comparison' ||
                                    questionnaireViewMode === 'original') && (
                                    <th className="py-3 px-4 bg-slate-50">
                                      Original Day-1 ({originalQ.recordedAtIso})
                                    </th>
                                  )}
                                  {(questionnaireViewMode === 'comparison' ||
                                    questionnaireViewMode === 'amended') && (
                                    <th className="py-3 pl-4 bg-amber-50/50">
                                      {activeAmendedQ
                                        ? `${activeAmendedQ.versionLabel} (${activeAmendedQ.recordedAtIso})`
                                        : 'Current / Amended (No Amendments Yet)'}
                                    </th>
                                  )}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200">
                                {rows.map((r) => {
                                  const isChanged =
                                    Boolean(activeAmendedQ) && r.originalVal !== r.amendedVal;
                                  return (
                                    <tr key={r.label} className="align-top">
                                      <td className="py-3.5 pr-4">
                                        <div className="text-[10px] font-mono uppercase text-slate-400">
                                          {r.section}
                                        </div>
                                        <div className="font-bold text-slate-900 mt-0.5">
                                          {r.label}
                                        </div>
                                      </td>
                                      {(questionnaireViewMode === 'comparison' ||
                                        questionnaireViewMode === 'original') && (
                                        <td className="py-3.5 px-4 bg-slate-50/60 text-slate-700 leading-relaxed">
                                          {r.originalVal}
                                        </td>
                                      )}
                                      {(questionnaireViewMode === 'comparison' ||
                                        questionnaireViewMode === 'amended') && (
                                        <td
                                          className={`py-3.5 pl-4 leading-relaxed ${
                                            isChanged
                                              ? 'bg-amber-50/60 font-semibold text-slate-900'
                                              : 'text-slate-700'
                                          }`}
                                        >
                                          <div>{r.amendedVal}</div>
                                          {isChanged && questionnaireViewMode === 'comparison' && (
                                            <span className="inline-block mt-1 text-[10px] font-mono uppercase text-amber-800 font-bold">
                                              ● Amended by Client
                                            </span>
                                          )}
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* IP LOG & VISIT ACTIVITY (ANALYTICS FORMAT) */}
                  <div className="bg-white rounded-2xl border-2 border-slate-900 shadow-xs overflow-hidden">
                    <div className="p-5 sm:p-6 border-b border-slate-200 bg-slate-50/70 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-mono uppercase tracking-wider text-emerald-700 font-bold">
                            Analytics IP Log &amp; Site Telemetry
                          </div>
                          <h5 className="font-display text-lg sm:text-xl font-bold text-slate-900 uppercase">
                            IP Log &amp; Visit Activity — {activeSelectedUser.displayName}
                          </h5>
                        </div>

                        {selectedUserAnalytics && selectedUserAnalytics.latestSession && (
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                            {selectedUserAnalytics.sessions.some((s) => s.isCurrentLiveVisitor) && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Online Now
                              </span>
                            )}
                            {selectedUserAnalytics.uniqueIpAddresses.map((ip) => (
                              <span
                                key={ip}
                                className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200"
                              >
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                IP: {ip}
                              </span>
                            ))}
                            <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                              <MapPin className="w-3.5 h-3.5 text-slate-400" />
                              {selectedUserAnalytics.latestSession.locationCityRegion}
                            </span>
                            <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                              {selectedUserAnalytics.latestSession.deviceType === 'Mobile' ? (
                                <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                              ) : (
                                <Monitor className="w-3.5 h-3.5 text-slate-400" />
                              )}
                              {selectedUserAnalytics.latestSession.deviceType} •{' '}
                              {selectedUserAnalytics.latestSession.browserName} •{' '}
                              {selectedUserAnalytics.latestSession.osName}
                            </span>
                            {selectedUserAnalytics.latestSession.ispNetwork && (
                              <span className="text-[11px] font-medium text-slate-500">
                                ISP: {selectedUserAnalytics.latestSession.ispNetwork}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {selectedUserAnalytics && selectedUserAnalytics.sessions.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <div className="bg-white p-3 rounded-xl border border-slate-200">
                            <p className="text-[11px] font-bold text-slate-500">First Visited</p>
                            <p className="text-xs font-black text-slate-900 mt-0.5">
                              {formatAnalyticsMsTimestamp(selectedUserAnalytics.firstSeenMs)}
                            </p>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-slate-200">
                            <p className="text-[11px] font-bold text-slate-500">Last Visited</p>
                            <p className="text-xs font-black text-slate-900 mt-0.5">
                              {formatAnalyticsMsTimestamp(selectedUserAnalytics.lastActiveMs)}
                            </p>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-slate-200">
                            <p className="text-[11px] font-bold text-slate-500">Total Visits</p>
                            <p className="text-sm font-black text-slate-900 mt-0.5">
                              {selectedUserAnalytics.sessions.length}{' '}
                              {selectedUserAnalytics.sessions.length === 1 ? 'session' : 'sessions'}{' '}
                              ({selectedUserAnalytics.totalPageViews} pages)
                            </p>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-slate-200">
                            <p className="text-[11px] font-bold text-slate-500">
                              Total Time Spent
                            </p>
                            <p className="text-sm font-black text-slate-900 mt-0.5">
                              {formatDurationReadable(
                                selectedUserAnalytics.totalTimeSpentSeconds
                              )}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {!selectedUserAnalytics || selectedUserAnalytics.sessions.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500">
                        No IP sessions or visit telemetry recorded yet for{' '}
                        <span className="font-bold text-slate-700">
                          {activeSelectedUser.displayName}
                        </span>
                        . Once they browse or sign in, their IP address, session timestamps, pages
                        viewed, and actions appear here in Analytics format.
                      </div>
                    ) : (
                      <div className="p-5 sm:p-6 space-y-6">
                        {/* 1. WHEN THEY VISITED (IP SESSIONS) */}
                        <div className="space-y-3">
                          <h6 className="text-sm font-black text-slate-900">
                            When They Visited ({selectedUserAnalytics.sessions.length}{' '}
                            {selectedUserAnalytics.sessions.length === 1 ? 'Session' : 'Sessions'})
                          </h6>
                          <div className="space-y-2">
                            {selectedUserAnalytics.sessions.map((sess, idx) => {
                              const sessPagesCount = Object.values(sess.pagesByKey || {}).reduce(
                                (sum, p) => sum + (p.viewsCount || 0),
                                0
                              );
                              return (
                                <div
                                  key={sess.sessionId}
                                  className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                                >
                                  <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="px-2 py-0.5 rounded bg-slate-100 font-black text-slate-700">
                                      Visit #{selectedUserAnalytics.sessions.length - idx}
                                    </span>
                                    <span className="font-bold text-slate-900">
                                      {formatAnalyticsMsTimestamp(sess.firstSeenMs)}
                                    </span>
                                    <span className="font-mono font-bold text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                                      IP: {sess.ipAddress}
                                    </span>
                                    <span className="text-slate-500">
                                      via {sess.referrerSource}
                                    </span>
                                    {sess.convertedBooking && (
                                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px]">
                                        Booked Session
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-3 font-bold text-slate-700">
                                    <span>{sessPagesCount} pages</span>
                                    <span>•</span>
                                    <span>
                                      {formatDurationReadable(sess.totalTimeSpentSeconds)}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* 2. PAGES VIEWED & TIME SPENT */}
                        {selectedUserAnalytics.aggregatedPages.length > 0 && (
                          <div className="space-y-3">
                            <div>
                              <h6 className="text-sm font-black text-slate-900">
                                Pages Viewed ({selectedUserAnalytics.aggregatedPages.length})
                              </h6>
                              <p className="text-xs text-slate-500">
                                Shows every page visited from their IP address and how long they
                                spent on each page.
                              </p>
                            </div>
                            <div className="space-y-2.5">
                              {selectedUserAnalytics.aggregatedPages.map((page) => {
                                const maxDwell = Math.max(
                                  ...selectedUserAnalytics.aggregatedPages.map(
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
                                          {formatAnalyticsDateTimeShort(page.lastVisitedIso)}
                                        </span>
                                      </div>
                                      <div className="text-right shrink-0">
                                        <span className="text-xs font-black text-slate-900">
                                          {formatDurationReadable(page.timeSpentSeconds)}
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

                        {/* 3. WHAT THEY DID — CLICKS & ACTIONS LOG */}
                        <div className="space-y-3">
                          <h6 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                            <MousePointerClick className="w-4 h-4 text-emerald-600" />
                            What They Did — Recent Clicks &amp; Activity (
                            {selectedUserAnalytics.allEvents.length})
                          </h6>
                          {selectedUserAnalytics.allEvents.length === 0 ? (
                            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-500">
                              No granular button or feature interaction events logged yet.
                            </div>
                          ) : (
                            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl max-h-80 overflow-y-auto">
                              {selectedUserAnalytics.allEvents.slice(0, 40).map((ev) => {
                                const meta =
                                  ANALYTICS_CATEGORY_BADGE_META[ev.category] ||
                                  ANALYTICS_CATEGORY_BADGE_META.page_view;
                                return (
                                  <div
                                    key={ev.id}
                                    className="p-3 flex items-start justify-between gap-3 text-xs"
                                  >
                                    <div className="space-y-0.5 min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span
                                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${meta.badgeClass}`}
                                        >
                                          {meta.label}
                                        </span>
                                        <span className="font-bold text-slate-900">
                                          {ev.actionTitle}
                                        </span>
                                        <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                          {ev.ipAddress}
                                        </span>
                                      </div>
                                      {ev.actionDetail && (
                                        <p className="text-slate-500">{ev.actionDetail}</p>
                                      )}
                                    </div>
                                    <span className="text-slate-500 shrink-0 font-medium">
                                      {formatAnalyticsDateTimeShort(ev.timestampIso)}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* WORKOUT ROUTINE POPUP MODAL (AUTO-GENERATED SCHEDULE, CHANGES OVER TIME & COACH AMENDMENTS) */}
                  {isWorkoutRoutineModalOpen && (() => {
                    const modalGoalSummary =
                      activeSelectedProfile.selectedGoals &&
                      activeSelectedProfile.selectedGoals.length > 0
                        ? activeSelectedProfile.selectedGoals.join(' + ')
                        : activeSelectedUser.goal || 'Strength Training';
                    const modalAutoBaselinePlan = buildSuggestedWeeklyRoutineForProfile(
                      activeSelectedProfile,
                      getDefaultSelectedTrainingDays(
                        activeSelectedProfile.preferredTrainingDaysPerWeek || 3
                      ),
                      activeSelectedUser.goal || 'Strength Training',
                      activeSelectedProfile.selectedGoals
                    );
                    const selectedDayObj = weeklyRoutinePlan[routineModalSelectedDay] || {
                      day: routineModalSelectedDay,
                      focusTitle: `${routineModalSelectedDay} Session`,
                      coachOrClientNote: '',
                      exercises: [],
                    };
                    const selectedDayItems = getDayExercises(routineModalSelectedDay);

                    return (
                      <div
                        role="dialog"
                        aria-modal="true"
                        aria-label={`Workout Routine for ${activeSelectedUser.displayName}`}
                        className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
                        onClick={(e) => {
                          if (e.target === e.currentTarget) {
                            setIsWorkoutRoutineModalOpen(false);
                          }
                        }}
                      >
                        <div className="w-full max-w-5xl bg-white rounded-3xl border-2 border-slate-900 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
                          {/* Modal Header */}
                          <div className="bg-slate-950 text-white px-5 py-4 sm:px-6 sm:py-5 border-b border-amber-500/30 flex items-start justify-between gap-4 shrink-0">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-amber-400 font-bold">
                                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                <span>Bespoke Auto-Generated Workout Routine &amp; Audit History</span>
                              </div>
                              <h4 className="font-display text-xl sm:text-2xl font-bold uppercase text-white truncate">
                                {activeSelectedUser.displayName} — Workout Routine
                              </h4>
                              <p className="text-xs text-slate-300">
                                Goal(s): <strong className="text-white">{modalGoalSummary}</strong> ·{' '}
                                {activeSelectedProfile.sex || 'Member'} ·{' '}
                                {activeSelectedProfile.baselineWeightKg}kg ·{' '}
                                {activeSelectedProfile.heightCm || 175}cm · Squat{' '}
                                {editSquatKg}kg / Deadlift {editDeadliftKg}kg / Bench {editBenchKg}kg
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setIsWorkoutRoutineModalOpen(false)}
                              aria-label="Close Workout Routine Modal"
                              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white cursor-pointer shrink-0"
                            >
                              <X className="w-5 h-5" />
                            </button>
                          </div>

                          {/* Modal Internal Navigation Tabs */}
                          <div className="px-5 sm:px-6 py-3 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setRoutineModalViewTab('schedule')}
                                className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                                  routineModalViewTab === 'schedule'
                                    ? 'bg-slate-900 text-amber-400'
                                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                <Dumbbell className="w-3.5 h-3.5" />
                                <span>Current Schedule &amp; Amendments</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setRoutineModalViewTab('history')}
                                className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                                  routineModalViewTab === 'history'
                                    ? 'bg-slate-900 text-amber-400'
                                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                <Clock className="w-3.5 h-3.5" />
                                <span>Changes &amp; Suggestions Over Time ({routineHistory.length})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setRoutineModalViewTab('baseline')}
                                className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                                  routineModalViewTab === 'baseline'
                                    ? 'bg-slate-900 text-amber-400'
                                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Original Auto-Generated Baseline</span>
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={routineGoalSplit}
                                onChange={(e) =>
                                  setRoutineGoalSplit(e.target.value as RoutineGoalSplitOption)
                                }
                                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white font-semibold"
                              >
                                <option value="Strength Training">Strength Training Split</option>
                                <option value="Chest, Arms, Legs & Glutes Split">
                                  Chest, Arms, Legs &amp; Glutes Split
                                </option>
                                <option value="Weight Loss & Nutrition">
                                  Weight Loss &amp; Metabolic Split
                                </option>
                                <option value="Running Club">Running Club &amp; 5K Conditioning</option>
                                <option value="Duo Sessions">Duo Partner Strength Split</option>
                              </select>
                              <button
                                type="button"
                                onClick={handleAutoGenerateClientRoutine}
                                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>Re-Generate Schedule</span>
                              </button>
                            </div>
                          </div>

                          {/* Modal Scrollable Body */}
                          <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
                            {routineModalViewTab === 'schedule' && (
                              <div className="space-y-5">
                                {/* 7-Day Tabs */}
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="flex flex-wrap gap-1.5">
                                    {ALL_DAYS_OF_WEEK.map((day) => {
                                      const isTrainingDay = selectedTrainingDays.includes(day);
                                      const count = getDayExercises(day).length;
                                      return (
                                        <button
                                          key={day}
                                          type="button"
                                          onClick={() => setRoutineModalSelectedDay(day)}
                                          className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                                            routineModalSelectedDay === day
                                              ? 'bg-slate-900 text-amber-400 border-slate-900'
                                              : isTrainingDay
                                                ? 'bg-amber-50 text-slate-900 border-amber-300'
                                                : 'bg-slate-50 text-slate-600 border-slate-200'
                                          }`}
                                        >
                                          <span>{day.slice(0, 3)}</span>
                                          <span className="font-mono text-[10px]">({count})</span>
                                        </button>
                                      );
                                    })}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleToggleRoutineDay(routineModalSelectedDay)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                                      selectedTrainingDays.includes(routineModalSelectedDay)
                                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                        : 'bg-slate-100 border-slate-300 text-slate-700'
                                    }`}
                                  >
                                    {selectedTrainingDays.includes(routineModalSelectedDay)
                                      ? `✓ ${routineModalSelectedDay}: Active Training Day (Click to Set Rest)`
                                      : `${routineModalSelectedDay}: Rest / Recovery Day (Click to Activate)`}
                                  </button>
                                </div>

                                {/* Day Focus Title & Day Note Amendment */}
                                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="text-xs font-mono uppercase tracking-wider text-slate-700 font-bold">
                                      {routineModalSelectedDay} Focus &amp; Coach Direction ({selectedDayItems.length}{' '}
                                      Exercises)
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleSaveDayFocusAndNote(routineModalSelectedDay)}
                                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                                    >
                                      <Save className="w-3.5 h-3.5" />
                                      <span>Save Day Focus &amp; Note</span>
                                    </button>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                      <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                                        Session Focus Title
                                      </label>
                                      <input
                                        type="text"
                                        value={coachDayFocusEdit}
                                        onChange={(e) => setCoachDayFocusEdit(e.target.value)}
                                        className="w-full px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-900"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                                        Active Coach / Client Note for {routineModalSelectedDay}
                                      </label>
                                      <input
                                        type="text"
                                        value={coachDayNoteEdit}
                                        onChange={(e) => setCoachDayNoteEdit(e.target.value)}
                                        placeholder="Add coaching cue, tempo note, or focus…"
                                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
                                      />
                                    </div>
                                  </div>

                                  {/* Day Exercises with Inline Amendment Editor */}
                                  {selectedDayItems.length === 0 ? (
                                    <div className="p-5 rounded-xl bg-white border border-dashed border-slate-300 text-center text-xs text-slate-500">
                                      No exercises scheduled for {routineModalSelectedDay}. Add an exercise below or click &ldquo;Re-Generate Schedule&rdquo;.
                                    </div>
                                  ) : (
                                    <div className="space-y-2.5">
                                      {selectedDayItems.map((item, idx) => {
                                        const isEditing = editingExerciseId === item.id;
                                        return (
                                          <div
                                            key={item.id}
                                            className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2.5"
                                          >
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                              <div>
                                                <div className="text-xs sm:text-sm font-bold text-slate-900">
                                                  {idx + 1}. {item.title}{' '}
                                                  <span className="text-[11px] font-mono font-normal text-slate-500">
                                                    ({item.groupCategory})
                                                  </span>
                                                </div>
                                                <p className="text-[11px] text-slate-600 mt-0.5">
                                                  {item.notes}
                                                </p>
                                              </div>
                                              <div className="flex items-center gap-2 shrink-0 font-mono text-xs">
                                                <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 font-bold text-slate-900">
                                                  {item.sets} × {item.reps} @ {item.weightKg}kg
                                                </span>
                                                {item.weeklyWeightIncreaseKg !== undefined && (
                                                  <span className="text-[10px] text-emerald-700 font-bold">
                                                    +{item.weeklyWeightIncreaseKg}kg/wk
                                                  </span>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    isEditing
                                                      ? setEditingExerciseId(null)
                                                      : handleStartEditExercise(item)
                                                  }
                                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                                  title="Amend sets, reps, weight or notes"
                                                >
                                                  <Edit3 className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleRemoveRoutineExercise(
                                                      routineModalSelectedDay,
                                                      item.id
                                                    )
                                                  }
                                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                                                  title="Remove exercise"
                                                >
                                                  <Trash2 className="w-4 h-4" />
                                                </button>
                                              </div>
                                            </div>

                                            {isEditing && (
                                              <div className="pt-2.5 border-t border-slate-200 bg-slate-50 p-3 rounded-xl space-y-2.5">
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                                  <div>
                                                    <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                                                      Sets
                                                    </label>
                                                    <input
                                                      type="number"
                                                      min={1}
                                                      max={20}
                                                      value={editExSets}
                                                      onChange={(e) => setEditExSets(e.target.value)}
                                                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                                                      Reps
                                                    </label>
                                                    <input
                                                      type="number"
                                                      min={1}
                                                      max={100}
                                                      value={editExReps}
                                                      onChange={(e) => setEditExReps(e.target.value)}
                                                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                                                      Load (kg)
                                                    </label>
                                                    <input
                                                      type="number"
                                                      min={0}
                                                      max={500}
                                                      value={editExWeightKg}
                                                      onChange={(e) =>
                                                        setEditExWeightKg(e.target.value)
                                                      }
                                                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                                                      Weekly +kg
                                                    </label>
                                                    <input
                                                      type="number"
                                                      step="0.5"
                                                      min={0}
                                                      max={25}
                                                      value={editExWeeklyIncKg}
                                                      onChange={(e) =>
                                                        setEditExWeeklyIncKg(e.target.value)
                                                      }
                                                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                                    />
                                                  </div>
                                                </div>
                                                <div className="flex flex-col sm:flex-row gap-2">
                                                  <input
                                                    type="text"
                                                    value={editExNotes}
                                                    onChange={(e) => setEditExNotes(e.target.value)}
                                                    placeholder="Coaching cue / tempo note..."
                                                    className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                                  />
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleSaveEditedExercise(
                                                        routineModalSelectedDay,
                                                        item.id
                                                      )
                                                    }
                                                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                                  >
                                                    <Check className="w-3.5 h-3.5" />
                                                    <span>Save Amendment</span>
                                                  </button>
                                                </div>
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {/* Add Exercise to Selected Day */}
                                  <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2">
                                    <select
                                      value={assignExerciseName}
                                      onChange={(e) => setAssignExerciseName(e.target.value)}
                                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white max-w-xs"
                                    >
                                      {catalogExercises.map((ex) => (
                                        <option key={ex.presetId} value={ex.title}>
                                          {ex.title}
                                        </option>
                                      ))}
                                      <option value="__custom__">+ Custom Exercise Name…</option>
                                    </select>
                                    {assignExerciseName === '__custom__' && (
                                      <input
                                        type="text"
                                        value={customExerciseName}
                                        onChange={(e) => setCustomExerciseName(e.target.value)}
                                        placeholder="Custom exercise..."
                                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                      />
                                    )}
                                    <input
                                      type="number"
                                      min={1}
                                      max={20}
                                      value={assignSets}
                                      onChange={(e) => setAssignSets(e.target.value)}
                                      className="w-16 px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                      placeholder="Sets"
                                    />
                                    <span className="text-xs text-slate-500">×</span>
                                    <input
                                      type="number"
                                      min={1}
                                      max={100}
                                      value={assignReps}
                                      onChange={(e) => setAssignReps(e.target.value)}
                                      className="w-16 px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                      placeholder="Reps"
                                    />
                                    <span className="text-xs text-slate-500">@</span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={500}
                                      value={assignWeightKg}
                                      onChange={(e) => setAssignWeightKg(e.target.value)}
                                      className="w-20 px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                      placeholder="kg"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleAddExerciseToRoutineDay(routineModalSelectedDay)
                                      }
                                      className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      <span>Add Exercise to {routineModalSelectedDay}</span>
                                    </button>
                                  </div>
                                </div>

                                {/* Trainer Suggestion & Coaching Amendment Form */}
                                <form
                                  onSubmit={handleSubmitCoachSuggestion}
                                  className="p-4 rounded-2xl bg-amber-50/70 border border-amber-300 space-y-2.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="text-xs font-mono uppercase tracking-wider text-amber-900 font-bold flex items-center gap-1.5">
                                      <MessageSquare className="w-3.5 h-3.5" />
                                      <span>
                                        Post Coach Suggestion or Amendment Note for{' '}
                                        {activeSelectedUser.displayName} ({routineModalSelectedDay})
                                      </span>
                                    </div>
                                  </div>
                                  <div className="flex flex-col sm:flex-row gap-2.5">
                                    <input
                                      type="text"
                                      value={coachSuggestionText}
                                      onChange={(e) => setCoachSuggestionText(e.target.value)}
                                      placeholder={`e.g. Swap leg press for Bulgarian Split Squats on ${routineModalSelectedDay} or increase Squat +2.5kg next week...`}
                                      className="flex-1 px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs text-slate-900"
                                    />
                                    <button
                                      type="submit"
                                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                                    >
                                      <Save className="w-3.5 h-3.5" />
                                      <span>Post Suggestion &amp; Log to Timeline</span>
                                    </button>
                                  </div>
                                  {selectedDayObj.coachOrClientNote && (
                                    <p className="text-[11px] text-amber-950">
                                      <strong>Current {routineModalSelectedDay} Note:</strong>{' '}
                                      {selectedDayObj.coachOrClientNote}
                                    </p>
                                  )}
                                </form>
                              </div>
                            )}

                            {routineModalViewTab === 'history' && (
                              <div className="space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                  <div>
                                    <h5 className="font-display text-lg font-bold text-slate-900 uppercase">
                                      Workout Schedule Changes, Suggestions &amp; Amendments Over Time
                                    </h5>
                                    <p className="text-xs text-slate-600">
                                      Complete chronological log tracking auto-generation runs, coach
                                      suggestions, load increases, and exercise amendments.
                                    </p>
                                  </div>
                                </div>

                                <div className="space-y-3">
                                  {routineHistory.map((entry) => {
                                    const badgeStyles =
                                      entry.changeType === 'auto_generated'
                                        ? 'bg-indigo-100 text-indigo-900 border-indigo-200'
                                        : entry.changeType === 'suggestion'
                                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                                          : entry.changeType === 'exercise_removed'
                                            ? 'bg-rose-100 text-rose-900 border-rose-200'
                                            : 'bg-emerald-100 text-emerald-900 border-emerald-200';
                                    return (
                                      <div
                                        key={entry.id}
                                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                      >
                                        <div className="space-y-1 min-w-0">
                                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                            <span
                                              className={`px-2 py-0.5 rounded font-mono font-bold uppercase border ${badgeStyles}`}
                                            >
                                              {entry.actor}
                                            </span>
                                            {entry.day && (
                                              <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-mono font-bold">
                                                {entry.day}
                                              </span>
                                            )}
                                            <span className="font-mono text-slate-500">
                                              {formatDateDdMmYyyy(entry.recordedAtIso.slice(0, 10))}{' '}
                                              {entry.recordedAtIso.slice(11, 16)}
                                            </span>
                                          </div>
                                          <div className="text-sm font-bold text-slate-900">
                                            {entry.title}
                                          </div>
                                          <p className="text-xs text-slate-600">{entry.details}</p>
                                        </div>

                                        {entry.snapshotPlan && (
                                          <button
                                            type="button"
                                            onClick={() => handleRestoreRoutineSnapshot(entry)}
                                            className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-900 hover:text-amber-400 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                                          >
                                            <RotateCcw className="w-3.5 h-3.5" />
                                            <span>Restore This Schedule</span>
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {routineModalViewTab === 'baseline' && (
                              <div className="space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900 text-white">
                                  <div>
                                    <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-bold">
                                      Day-1 Algorithmic Baseline ({modalGoalSummary})
                                    </div>
                                    <h5 className="font-display text-lg font-bold uppercase">
                                      Auto-Generated Reference Routine
                                    </h5>
                                    <p className="text-xs text-slate-300">
                                      Computed from biometrics ({activeSelectedProfile.sex || 'Member'} ·{' '}
                                      {activeSelectedProfile.baselineWeightKg}kg ·{' '}
                                      {activeSelectedProfile.heightCm || 175}cm) and Day-1 lifts.
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const defaultDays = getDefaultSelectedTrainingDays(
                                        activeSelectedProfile.preferredTrainingDaysPerWeek || 3
                                      );
                                      setSelectedTrainingDays(defaultDays);
                                      handleSaveWeeklyRoutineForClient(
                                        modalAutoBaselinePlan,
                                        defaultDays,
                                        {
                                          actor: 'Auto-Generated',
                                          changeType: 'auto_generated',
                                          title: 'Reset Schedule to Auto-Generated Baseline',
                                          details: `Reset weekly plan back to Day-1 algorithmic baseline (${modalGoalSummary}).`,
                                          goalSplitLabel: modalGoalSummary,
                                        }
                                      );
                                      setRoutineModalViewTab('schedule');
                                      showNotice(
                                        `Reset ${activeSelectedUser.displayName}'s schedule to the auto-generated baseline!`
                                      );
                                    }}
                                    className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Apply Baseline as Active Routine</span>
                                  </button>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  {ALL_DAYS_OF_WEEK.filter(
                                    (d) => (modalAutoBaselinePlan[d]?.exercises?.length || 0) > 0
                                  ).map((day) => {
                                    const dPlan = modalAutoBaselinePlan[day];
                                    return (
                                      <div
                                        key={day}
                                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5"
                                      >
                                        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                                          <div className="font-display text-base font-bold text-slate-900 uppercase">
                                            {day}
                                          </div>
                                          <span className="text-[11px] font-mono text-amber-800 font-bold">
                                            {dPlan.focusTitle}
                                          </span>
                                        </div>
                                        <div className="space-y-1.5">
                                          {dPlan.exercises.map((ex, i) => (
                                            <div
                                              key={ex.id}
                                              className="flex items-center justify-between gap-2 text-xs bg-white p-2 rounded-lg border border-slate-200"
                                            >
                                              <span className="font-semibold text-slate-900">
                                                {i + 1}. {ex.title}
                                              </span>
                                              <span className="font-mono font-bold text-slate-700 shrink-0">
                                                {ex.sets}×{ex.reps} @ {ex.weightKg}kg
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* MANDATORY ADMIN CONFIRMATION MODAL BEFORE DELETING A USER */}
      {pendingDeleteUser && (
        <div
          onClick={() => {
            if (!isDeletingUser) {
              setPendingDeleteUser(null);
              setDeleteUserError(null);
            }
          }}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-user-heading"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-slate-900 rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4
                    id="confirm-delete-user-heading"
                    className="font-display text-lg font-bold text-slate-900 uppercase"
                  >
                    Delete User Account?
                  </h4>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-rose-600 font-bold">
                    Permanent Admin Action
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={() => {
                  setPendingDeleteUser(null);
                  setDeleteUserError(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer disabled:opacity-50"
                aria-label="Close confirmation dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              <p className="text-slate-800 font-semibold leading-relaxed">
                Are you sure you want to permanently delete this user?
              </p>

              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-1 text-rose-950">
                <div className="text-sm font-extrabold text-slate-900">
                  {pendingDeleteUser.displayName}
                </div>
                <div className="font-mono text-xs text-slate-700">{pendingDeleteUser.email}</div>
                <div className="text-[11px] font-semibold text-rose-800 pt-0.5">
                  Tier:{' '}
                  {pendingDeleteUser.accessTier === 'paid'
                    ? 'Paying Client (PT)'
                    : pendingDeleteUser.accessTier === 'paying_user'
                      ? 'Paying User (£12.99/mo)'
                      : 'Free User'}
                </div>
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed">
                Deleting this user will permanently remove their account, profile, trial access, and
                directory record. This action cannot be undone.
              </p>

              {deleteUserError && (
                <div className="p-2.5 rounded-lg bg-rose-100 border border-rose-300 text-rose-900 text-xs font-semibold">
                  {deleteUserError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={() => {
                  setPendingDeleteUser(null);
                  setDeleteUserError(null);
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={() => void handleConfirmDeleteUser()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeletingUser ? 'Deleting User...' : 'Yes, Delete User'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
