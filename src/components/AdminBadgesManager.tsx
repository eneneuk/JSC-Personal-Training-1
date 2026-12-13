import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Edit3,
  Plus,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AchievementBadge,
  BadgeCategory,
  BadgeCode,
  Booking,
  CommonExerciseName,
  FitnessProgressEntry,
  ForumPost,
  FreeEventRsvp,
  MealScheduleEntry,
  MemberProfile,
  WorkoutLog,
} from '../types';
import { BADGE_CATALOG, COMMON_EXERCISES } from '../data/seedData';

export type BadgeAchievementParameterType =
  | 'sessions_completed'
  | 'workout_logs_count'
  | 'single_lift_weight_kg'
  | 'single_session_volume_kg'
  | 'cumulative_volume_kg'
  | 'meal_logs_count'
  | 'high_protein_days_count'
  | 'macro_streak_days'
  | 'duo_sessions_count'
  | 'parkrun_rsvps_count'
  | 'progress_checkins_count'
  | 'forum_posts_count'
  | 'manual_claim_only';

export type BadgeTimeWindowDays = 0 | 7 | 14 | 30 | 90;

export interface CustomBadgeDefinition {
  code: BadgeCode;
  title: string;
  category: BadgeCategory;
  criteria: string;
  defaultDetail: string;
  isBuiltInOverride?: boolean;
  active: boolean;
  parameterType: BadgeAchievementParameterType;
  targetValue: number;
  exerciseFilter: string; // 'all' or specific exercise name
  secondaryMinProteinGrams?: number;
  timeWindowDays: BadgeTimeWindowDays; // 0 = All-time
  requireBookedSessionToo?: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export const CUSTOM_BADGES_STORAGE_KEY = 'collett_custom_admin_badges_v1';
export const CUSTOM_BADGES_UPDATED_EVENT = 'collett-custom-badges-updated';

export const PARAMETER_TYPE_METADATA: Record<
  BadgeAchievementParameterType,
  {
    label: string;
    unitLabel: string;
    defaultTarget: number;
    defaultCategory: BadgeCategory;
    supportsExerciseFilter?: boolean;
    supportsProteinFloor?: boolean;
    description: string;
  }
> = {
  sessions_completed: {
    label: 'Scheduled Sessions Completed',
    unitLabel: 'sessions',
    defaultTarget: 15,
    defaultCategory: 'session_milestone',
    description: 'Unlocks when the client completes or books at least X studio/club sessions.',
  },
  workout_logs_count: {
    label: 'Workout Exercise Logs Recorded',
    unitLabel: 'workout logs',
    defaultTarget: 10,
    defaultCategory: 'session_milestone',
    supportsExerciseFilter: true,
    description: 'Unlocks when the client records at least X exercise entries in the Fitness Tracker.',
  },
  single_lift_weight_kg: {
    label: 'Single Lift Weight Threshold (kg)',
    unitLabel: 'kg',
    defaultTarget: 100,
    defaultCategory: 'personal_best',
    supportsExerciseFilter: true,
    description: 'Unlocks when the client logs a single exercise with weight >= X kg.',
  },
  single_session_volume_kg: {
    label: 'Single Exercise Volume (Sets × Reps × Weight)',
    unitLabel: 'kg volume',
    defaultTarget: 3000,
    defaultCategory: 'personal_best',
    supportsExerciseFilter: true,
    description: 'Unlocks when a single logged exercise entry reaches >= X kg total volume.',
  },
  cumulative_volume_kg: {
    label: 'Cumulative Total Volume Lifted (kg)',
    unitLabel: 'kg total volume',
    defaultTarget: 15000,
    defaultCategory: 'challenge_completed',
    supportsExerciseFilter: true,
    description: 'Unlocks when cumulative volume across logged workouts reaches >= X kg.',
  },
  meal_logs_count: {
    label: 'Nutrition / Meal Schedules Logged',
    unitLabel: 'meals logged',
    defaultTarget: 10,
    defaultCategory: 'challenge_completed',
    description: 'Unlocks when the client logs at least X meal schedules or AI plate scans.',
  },
  high_protein_days_count: {
    label: 'High-Protein Target Days Logged',
    unitLabel: 'days',
    defaultTarget: 5,
    defaultCategory: 'challenge_completed',
    supportsProteinFloor: true,
    description: 'Unlocks when the client logs >= X days meeting the minimum daily protein grams.',
  },
  macro_streak_days: {
    label: 'Verified Macro Consistency Streak Days',
    unitLabel: 'streak days',
    defaultTarget: 7,
    defaultCategory: 'challenge_completed',
    description: 'Unlocks when the client reaches >= X verified days in the Consistency Streak tracker.',
  },
  duo_sessions_count: {
    label: 'Duo or Group Partner Sessions',
    unitLabel: 'partner sessions',
    defaultTarget: 3,
    defaultCategory: 'duo_accountability',
    description: 'Unlocks when the client books/completes >= X Duo or Group sessions with a mate.',
  },
  parkrun_rsvps_count: {
    label: 'Saturday Irchester parkrun / Run Club Sessions',
    unitLabel: 'run sessions',
    defaultTarget: 3,
    defaultCategory: 'challenge_completed',
    description: 'Unlocks when the client RSVPs or completes >= X parkrun or Run Club sessions.',
  },
  progress_checkins_count: {
    label: 'Weekly Benchmark & Body Weight Check-Ins',
    unitLabel: 'check-ins',
    defaultTarget: 4,
    defaultCategory: 'challenge_completed',
    description: 'Unlocks when the client records >= X weekly benchmark & measurement check-ins.',
  },
  forum_posts_count: {
    label: 'Community Forum Posts / Meetups Hosted',
    unitLabel: 'forum posts',
    defaultTarget: 2,
    defaultCategory: 'duo_accountability',
    description: 'Unlocks when the client publishes >= X discussions or meetups in the Forum.',
  },
  manual_claim_only: {
    label: 'Manual Client Claim / Coach Award Only',
    unitLabel: 'manual claim',
    defaultTarget: 1,
    defaultCategory: 'personal_best',
    description: 'Awarded when a client claims it via the PB logger or when Admin awards it directly.',
  },
};

const BUILT_IN_DEFAULT_PARAMETERS: Record<
  string,
  Pick<
    CustomBadgeDefinition,
    'parameterType' | 'targetValue' | 'exerciseFilter' | 'secondaryMinProteinGrams' | 'timeWindowDays'
  >
> = {
  first_session: {
    parameterType: 'sessions_completed',
    targetValue: 1,
    exerciseFilter: 'all',
    timeWindowDays: 0,
  },
  five_club: {
    parameterType: 'sessions_completed',
    targetValue: 5,
    exerciseFilter: 'all',
    timeWindowDays: 0,
  },
  ten_club: {
    parameterType: 'sessions_completed',
    targetValue: 10,
    exerciseFilter: 'all',
    timeWindowDays: 0,
  },
  duo_partner: {
    parameterType: 'duo_sessions_count',
    targetValue: 1,
    exerciseFilter: 'all',
    timeWindowDays: 0,
  },
  run_club_pacer: {
    parameterType: 'parkrun_rsvps_count',
    targetValue: 1,
    exerciseFilter: 'all',
    timeWindowDays: 0,
  },
  macro_streak: {
    parameterType: 'high_protein_days_count',
    targetValue: 1,
    exerciseFilter: 'all',
    secondaryMinProteinGrams: 140,
    timeWindowDays: 0,
  },
  consistency_streak: {
    parameterType: 'macro_streak_days',
    targetValue: 7,
    exerciseFilter: 'all',
    timeWindowDays: 0,
  },
  heavy_lifter_pb: {
    parameterType: 'single_lift_weight_kg',
    targetValue: 60,
    exerciseFilter: 'all',
    timeWindowDays: 0,
  },
  meetup_host: {
    parameterType: 'forum_posts_count',
    targetValue: 1,
    exerciseFilter: 'all',
    timeWindowDays: 0,
  },
};

export function buildSuggestedCriteriaText(
  parameterType: BadgeAchievementParameterType,
  targetValue: number,
  exerciseFilter: string,
  secondaryMinProteinGrams?: number,
  timeWindowDays?: BadgeTimeWindowDays,
  requireBookedSessionToo?: boolean
): string {
  const windowSuffix =
    timeWindowDays && timeWindowDays > 0 ? ` within a ${timeWindowDays}-day window` : '';
  const bookedSuffix = requireBookedSessionToo ? ' + at least 1 booked studio session' : '';
  const exerciseLabel =
    exerciseFilter && exerciseFilter !== 'all' ? ` on ${exerciseFilter}` : ' across any exercise';

  switch (parameterType) {
    case 'sessions_completed':
      return `Complete at least ${targetValue} scheduled studio or club session${targetValue === 1 ? '' : 's'}${windowSuffix}${bookedSuffix}`;
    case 'workout_logs_count':
      return `Log at least ${targetValue} workout exercise record${targetValue === 1 ? '' : 's'}${exerciseFilter !== 'all' ? ` (${exerciseFilter})` : ''}${windowSuffix}${bookedSuffix}`;
    case 'single_lift_weight_kg':
      return `Log a single lift of ${targetValue}kg or heavier${exerciseLabel}${windowSuffix}${bookedSuffix}`;
    case 'single_session_volume_kg':
      return `Achieve ${targetValue.toLocaleString()}kg+ volume (Sets × Reps × Weight) in a single exercise log${exerciseLabel}${windowSuffix}${bookedSuffix}`;
    case 'cumulative_volume_kg':
      return `Lift a cumulative total of ${targetValue.toLocaleString()}kg+ volume${exerciseLabel}${windowSuffix}${bookedSuffix}`;
    case 'meal_logs_count':
      return `Record at least ${targetValue} nutrition meal log${targetValue === 1 ? '' : 's'}${windowSuffix}${bookedSuffix}`;
    case 'high_protein_days_count':
      return `Log at least ${targetValue} day${targetValue === 1 ? '' : 's'} hitting ${secondaryMinProteinGrams || 150}g+ daily protein${windowSuffix}${bookedSuffix}`;
    case 'macro_streak_days':
      return `Reach ${targetValue} verified macro consistency streak day${targetValue === 1 ? '' : 's'}${windowSuffix}${bookedSuffix}`;
    case 'duo_sessions_count':
      return `Book & complete ${targetValue} Duo or Group partner session${targetValue === 1 ? '' : 's'}${windowSuffix}`;
    case 'parkrun_rsvps_count':
      return `Complete ${targetValue} Saturday Irchester parkrun or Run Club session${targetValue === 1 ? '' : 's'}${windowSuffix}`;
    case 'progress_checkins_count':
      return `Log ${targetValue} weekly bodyweight & benchmark check-in${targetValue === 1 ? '' : 's'}${windowSuffix}${bookedSuffix}`;
    case 'forum_posts_count':
      return `Publish ${targetValue} Community Forum post${targetValue === 1 ? '' : 's'} or informal meetup${targetValue === 1 ? '' : 's'}${windowSuffix}`;
    case 'manual_claim_only':
      return `Claim via the Personal Best / Challenge Logger or receive direct Coach Admin verification`;
  }
}

export function loadCustomAdminBadges(): CustomBadgeDefinition[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_BADGES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveCustomAdminBadges(badges: CustomBadgeDefinition[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_BADGES_STORAGE_KEY, JSON.stringify(badges));
    window.dispatchEvent(
      new CustomEvent(CUSTOM_BADGES_UPDATED_EVENT, {
        detail: { count: badges.length },
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function getMergedBadgeCatalog(
  customBadges: CustomBadgeDefinition[]
): CustomBadgeDefinition[] {
  const overrideByCode = new Map<string, CustomBadgeDefinition>();
  const pureCustomBadges: CustomBadgeDefinition[] = [];

  customBadges.forEach((b) => {
    if (BADGE_CATALOG.some((builtIn) => builtIn.code === b.code)) {
      overrideByCode.set(b.code, b);
    } else {
      pureCustomBadges.push(b);
    }
  });

  const builtInMerged: CustomBadgeDefinition[] = BADGE_CATALOG.map((item) => {
    const override = overrideByCode.get(item.code);
    if (override) {
      return {
        ...override,
        isBuiltInOverride: true,
      };
    }
    const defaults = BUILT_IN_DEFAULT_PARAMETERS[item.code] || {
      parameterType: 'sessions_completed',
      targetValue: 1,
      exerciseFilter: 'all',
      timeWindowDays: 0 as BadgeTimeWindowDays,
    };
    return {
      code: item.code,
      title: item.title,
      category: item.category,
      criteria: item.criteria,
      defaultDetail: item.defaultDetail,
      isBuiltInOverride: false,
      active: true,
      parameterType: defaults.parameterType,
      targetValue: defaults.targetValue,
      exerciseFilter: defaults.exerciseFilter,
      secondaryMinProteinGrams: defaults.secondaryMinProteinGrams,
      timeWindowDays: defaults.timeWindowDays,
      requireBookedSessionToo: false,
      createdAtIso: '2025-01-01',
      updatedAtIso: '2025-01-01',
    };
  });

  return [...builtInMerged.filter((b) => b.active !== false), ...pureCustomBadges.filter((b) => b.active !== false)];
}

function isWithinDaysWindow(dateIso: string | undefined, windowDays: BadgeTimeWindowDays): boolean {
  if (!windowDays || windowDays <= 0) return true;
  if (!dateIso) return true;
  const parts = dateIso.split('-');
  if (parts.length !== 3) return true;
  const itemDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(itemDate.getTime())) return true;
  const now = new Date();
  now.setHours(23, 59, 59, 999);
  const diffDays = (now.getTime() - itemDate.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays >= -7 && diffDays <= windowDays;
}

export interface UserBadgeEvaluationContext {
  uid: string;
  userName: string;
  member?: MemberProfile;
  userBookings: Booking[];
  userWorkouts: WorkoutLog[];
  userMeals: MealScheduleEntry[];
  userCheckins: FitnessProgressEntry[];
  userParkruns: FreeEventRsvp[];
  userForumPosts: ForumPost[];
  verifiedStreakDaysCount: number;
  isStreakUnlocked: boolean;
}

export function evaluateBadgeParameterForUser(
  badge: CustomBadgeDefinition,
  ctx: UserBadgeEvaluationContext
): { unlocked: boolean; earnedDetail: string; currentProgressValue: number } {
  const {
    member,
    userBookings,
    userWorkouts,
    userMeals,
    userCheckins,
    userParkruns,
    userForumPosts,
    verifiedStreakDaysCount,
  } = ctx;

  if (!badge.active) {
    return { unlocked: false, earnedDetail: '', currentProgressValue: 0 };
  }

  if (badge.requireBookedSessionToo && userBookings.length === 0 && (member?.sessionsCompleted || 0) === 0) {
    return { unlocked: false, earnedDetail: '', currentProgressValue: 0 };
  }

  const target = Math.max(1, Number(badge.targetValue) || 1);
  const windowDays = badge.timeWindowDays || 0;
  const exFilter = (badge.exerciseFilter || 'all').trim().toLowerCase();

  const matchingWorkouts = userWorkouts.filter((w) => {
    if (!isWithinDaysWindow(w.dateIso, windowDays)) return false;
    if (exFilter !== 'all' && exFilter !== '') {
      return w.exerciseName.toLowerCase().includes(exFilter);
    }
    return true;
  });

  const matchingMeals = userMeals.filter((m) => isWithinDaysWindow(m.dateIso, windowDays));
  const matchingCheckins = userCheckins.filter((c) => isWithinDaysWindow(c.dateIso, windowDays));
  const matchingParkruns = userParkruns.filter((r) =>
    isWithinDaysWindow(r.saturdayDateIso, windowDays)
  );

  switch (badge.parameterType) {
    case 'sessions_completed': {
      const totalSessions = Math.max(
        member?.sessionsCompleted || 0,
        userBookings.length + matchingWorkouts.length + matchingParkruns.length
      );
      if (totalSessions >= target) {
        const firstBooking = userBookings[0];
        return {
          unlocked: true,
          currentProgressValue: totalSessions,
          earnedDetail: firstBooking
            ? `${totalSessions} Sessions Completed · Latest: ${firstBooking.offerTitle}`
            : `${totalSessions} Club Sessions & Workouts Completed`,
        };
      }
      return { unlocked: false, earnedDetail: '', currentProgressValue: totalSessions };
    }

    case 'workout_logs_count': {
      const count = matchingWorkouts.length;
      if (count >= target) {
        const latest = matchingWorkouts[0];
        return {
          unlocked: true,
          currentProgressValue: count,
          earnedDetail: latest
            ? `${count} Workouts Logged · Latest: ${latest.exerciseName} (${latest.weightKg}kg)`
            : `${count} Workout Logs Completed`,
        };
      }
      return { unlocked: false, earnedDetail: '', currentProgressValue: count };
    }

    case 'single_lift_weight_kg': {
      let bestLift: WorkoutLog | undefined;
      for (const w of matchingWorkouts) {
        if (!bestLift || w.weightKg > bestLift.weightKg) {
          bestLift = w;
        }
      }
      const maxCheckinLift = matchingCheckins.reduce(
        (max, c) => Math.max(max, c.benchmarkLiftKg || 0),
        0
      );
      const bestWeight = Math.max(
        bestLift?.weightKg || 0,
        exFilter === 'all' ? maxCheckinLift : 0
      );

      if (bestWeight >= target) {
        return {
          unlocked: true,
          currentProgressValue: bestWeight,
          earnedDetail: bestLift
            ? `${bestLift.exerciseName}: ${bestLift.sets}×${bestLift.reps} @ ${bestLift.weightKg}kg`
            : `Benchmark Compound Lift: ${bestWeight}kg`,
        };
      }
      return { unlocked: false, earnedDetail: '', currentProgressValue: bestWeight };
    }

    case 'single_session_volume_kg': {
      let bestVolLog: WorkoutLog | undefined;
      for (const w of matchingWorkouts) {
        if (!bestVolLog || w.totalVolumeKg > bestVolLog.totalVolumeKg) {
          bestVolLog = w;
        }
      }
      const maxVol = bestVolLog?.totalVolumeKg || 0;
      if (maxVol >= target && bestVolLog) {
        return {
          unlocked: true,
          currentProgressValue: maxVol,
          earnedDetail: `${bestVolLog.exerciseName}: ${maxVol.toLocaleString()}kg single-exercise volume (${bestVolLog.sets}×${bestVolLog.reps} @ ${bestVolLog.weightKg}kg)`,
        };
      }
      return { unlocked: false, earnedDetail: '', currentProgressValue: maxVol };
    }

    case 'cumulative_volume_kg': {
      const totalVol = matchingWorkouts.reduce((sum, w) => sum + (Number(w.totalVolumeKg) || 0), 0);
      if (totalVol >= target) {
        return {
          unlocked: true,
          currentProgressValue: totalVol,
          earnedDetail: `${totalVol.toLocaleString()}kg cumulative volume across ${matchingWorkouts.length} workouts`,
        };
      }
      return { unlocked: false, earnedDetail: '', currentProgressValue: totalVol };
    }

    case 'meal_logs_count': {
      const count = matchingMeals.length;
      if (count >= target) {
        const latestMeal = matchingMeals[0];
        return {
          unlocked: true,
          currentProgressValue: count,
          earnedDetail: latestMeal
            ? `${count} Meals Logged · Latest: ${latestMeal.scheduleTitle} (${latestMeal.proteinGrams}g P)`
            : `${count} Nutrition Schedules Logged`,
        };
      }
      return { unlocked: false, earnedDetail: '', currentProgressValue: count };
    }

    case 'high_protein_days_count': {
      const minProtein = badge.secondaryMinProteinGrams || 140;
      const proteinByDay = new Map<string, number>();
      matchingMeals.forEach((m) => {
        proteinByDay.set(m.dateIso, (proteinByDay.get(m.dateIso) || 0) + (m.proteinGrams || 0));
      });
      matchingCheckins.forEach((c) => {
        const checkinProtein = c.proteinGrams || 0;
        if (checkinProtein > (proteinByDay.get(c.dateIso) || 0)) {
          proteinByDay.set(c.dateIso, checkinProtein);
        }
      });
      const qualifyingDays = Array.from(proteinByDay.values()).filter((p) => p >= minProtein).length;
      if (qualifyingDays >= target) {
        return {
          unlocked: true,
          currentProgressValue: qualifyingDays,
          earnedDetail: `${qualifyingDays} day${qualifyingDays === 1 ? '' : 's'} hitting ${minProtein}g+ daily protein target`,
        };
      }
      return { unlocked: false, earnedDetail: '', currentProgressValue: qualifyingDays };
    }

    case 'macro_streak_days': {
      const streakCount = verifiedStreakDaysCount;
      if (streakCount >= target) {
        return {
          unlocked: true,
          currentProgressValue: streakCount,
          earnedDetail: `Verified ${streakCount}-day macro consistency streak`,
        };
      }
      return { unlocked: false, earnedDetail: '', currentProgressValue: streakCount };
    }

    case 'duo_sessions_count': {
      const duoBookings = userBookings.filter(
        (b) =>
          b.bookingType === 'duo' ||
          b.bookingType === 'group' ||
          (b.partnerName && b.partnerName.trim().length > 0) ||
          b.offerTitle.toLowerCase().includes('duo')
      );
      const count =
        duoBookings.length + (member?.goal === 'Duo Sessions' && duoBookings.length === 0 ? 1 : 0);
      if (count >= target) {
        const latestDuo = duoBookings[0];
        return {
          unlocked: true,
          currentProgressValue: count,
          earnedDetail: latestDuo
            ? `${count} Partner Sessions · Trained with ${latestDuo.partnerName || 'Squad Mate'} (${latestDuo.offerTitle})`
            : `${count} Duo Accountability Partner Sessions Completed`,
        };
      }
      return { unlocked: false, earnedDetail: '', currentProgressValue: count };
    }

    case 'parkrun_rsvps_count': {
      const runBookings = userBookings.filter(
        (b) =>
          b.offerTitle.toLowerCase().includes('run') ||
          b.offerTitle.toLowerCase().includes('parkrun') ||
          b.offerTitle.toLowerCase().includes('conditioning')
      );
      const count = matchingParkruns.length + runBookings.length;
      if (count >= target) {
        const latestRun = matchingParkruns[0];
        return {
          unlocked: true,
          currentProgressValue: count,
          earnedDetail: latestRun
            ? `Irchester Country parkrun (${latestRun.paceGroup}) · ${count} Run Sessions`
            : `${count} Run Club & Conditioning Sessions Completed`,
        };
      }
      return { unlocked: false, earnedDetail: '', currentProgressValue: count };
    }

    case 'progress_checkins_count': {
      const count = matchingCheckins.length;
      if (count >= target) {
        const latest = matchingCheckins[0];
        return {
          unlocked: true,
          currentProgressValue: count,
          earnedDetail: latest
            ? `${count} Benchmark Check-Ins · Latest: ${latest.bodyweightKg}kg BW / ${latest.benchmarkLiftKg}kg Lift`
            : `${count} Weekly Benchmark Check-Ins Logged`,
        };
      }
      return { unlocked: false, earnedDetail: '', currentProgressValue: count };
    }

    case 'forum_posts_count': {
      const count = userForumPosts.length;
      if (count >= target) {
        return {
          unlocked: true,
          currentProgressValue: count,
          earnedDetail: `Published ${count} Community Forum Post${count === 1 ? '' : 's'}: "${userForumPosts[0].title}"`,
        };
      }
      return { unlocked: false, earnedDetail: '', currentProgressValue: count };
    }

    case 'manual_claim_only':
    default:
      return { unlocked: false, earnedDetail: '', currentProgressValue: 0 };
  }
}

interface AdminBadgesManagerProps {
  members: MemberProfile[];
  bookings: Booking[];
  workoutLogs: WorkoutLog[];
  mealSchedules: MealScheduleEntry[];
  progressCheckins: FitnessProgressEntry[];
  freeEventRsvps: FreeEventRsvp[];
  forumPosts: ForumPost[];
  achievements: AchievementBadge[];
  onAdminAwardBadgeToMember: (
    targetUserId: string,
    targetUserName: string,
    badge: CustomBadgeDefinition,
    customDetail: string
  ) => Promise<void> | void;
  onStatusNotice?: (message: string) => void;
  compactMode?: boolean;
}

const CATEGORY_LABELS: Record<BadgeCategory, string> = {
  session_milestone: 'Session Milestone',
  challenge_completed: 'Challenge Completed',
  personal_best: 'Personal Best (PB)',
  duo_accountability: 'Duo & Community Accountability',
};

export const AdminBadgesManager: React.FC<AdminBadgesManagerProps> = ({
  members,
  bookings,
  workoutLogs,
  mealSchedules,
  progressCheckins,
  freeEventRsvps,
  forumPosts,
  achievements,
  onAdminAwardBadgeToMember,
  onStatusNotice,
  compactMode = false,
}) => {
  const [customBadges, setCustomBadges] = useState<CustomBadgeDefinition[]>(() =>
    loadCustomAdminBadges()
  );

  // Form state for creating or editing a badge
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [customCodeInput, setCustomCodeInput] = useState('');
  const [category, setCategory] = useState<BadgeCategory>('challenge_completed');
  const [parameterType, setParameterType] =
    useState<BadgeAchievementParameterType>('single_lift_weight_kg');
  const [targetValue, setTargetValue] = useState<string>('100');
  const [exerciseFilter, setExerciseFilter] = useState<string>('Barbell Back Squat');
  const [secondaryMinProteinGrams, setSecondaryMinProteinGrams] = useState<string>('160');
  const [timeWindowDays, setTimeWindowDays] = useState<BadgeTimeWindowDays>(0);
  const [requireBookedSessionToo, setRequireBookedSessionToo] = useState<boolean>(false);
  const [criteriaText, setCriteriaText] = useState<string>('');
  const [defaultDetailText, setDefaultDetailText] = useState<string>('');
  const [autoSyncCriteria, setAutoSyncCriteria] = useState<boolean>(true);

  // Direct Award to Client state
  const [awardTargetUserId, setAwardTargetUserId] = useState<string>(
    members[0]?.uid || 'seed_member_liam'
  );
  const [awardBadgeCode, setAwardBadgeCode] = useState<string>('first_session');
  const [awardDetailNote, setAwardDetailNote] = useState<string>('');
  const [localFeedback, setLocalFeedback] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setCustomBadges(loadCustomAdminBadges());
    window.addEventListener(CUSTOM_BADGES_UPDATED_EVENT, refresh);
    return () => window.removeEventListener(CUSTOM_BADGES_UPDATED_EVENT, refresh);
  }, []);

  const mergedCatalog = useMemo(() => getMergedBadgeCatalog(customBadges), [customBadges]);

  // Auto-update criteria preview when parameters change if autoSyncCriteria is enabled
  useEffect(() => {
    if (!autoSyncCriteria) return;
    const numericTarget = Math.max(1, Number(targetValue) || 1);
    const numericProtein = Math.max(50, Number(secondaryMinProteinGrams) || 150);
    const suggested = buildSuggestedCriteriaText(
      parameterType,
      numericTarget,
      exerciseFilter,
      numericProtein,
      timeWindowDays,
      requireBookedSessionToo
    );
    setCriteriaText(suggested);
  }, [
    autoSyncCriteria,
    parameterType,
    targetValue,
    exerciseFilter,
    secondaryMinProteinGrams,
    timeWindowDays,
    requireBookedSessionToo,
  ]);

  // Calculate how many current members qualify for each badge in the merged catalog
  const qualifyingMembersByBadgeCode = useMemo(() => {
    const result = new Map<string, { uid: string; name: string; detail: string }[]>();

    mergedCatalog.forEach((badge) => {
      const qualifiers: { uid: string; name: string; detail: string }[] = [];
      members.forEach((m) => {
        const uid = m.uid;
        const alreadyClaimed = achievements.find(
          (a) => a.userId === uid && a.badgeCode === badge.code
        );
        if (alreadyClaimed) {
          qualifiers.push({
            uid,
            name: m.displayName,
            detail: alreadyClaimed.detail,
          });
          return;
        }

        const evalRes = evaluateBadgeParameterForUser(badge, {
          uid,
          userName: m.displayName,
          member: m,
          userBookings: bookings.filter((b) => b.userId === uid),
          userWorkouts: workoutLogs.filter((w) => w.userId === uid),
          userMeals: mealSchedules.filter((ms) => ms.userId === uid),
          userCheckins: progressCheckins.filter((pc) => pc.userId === uid),
          userParkruns: freeEventRsvps.filter((r) => r.userId === uid),
          userForumPosts: forumPosts.filter((fp) => fp.authorId === uid),
          verifiedStreakDaysCount: 0,
          isStreakUnlocked: false,
        });

        if (evalRes.unlocked) {
          qualifiers.push({
            uid,
            name: m.displayName,
            detail: evalRes.earnedDetail || badge.defaultDetail,
          });
        }
      });
      result.set(badge.code, qualifiers);
    });

    return result;
  }, [
    mergedCatalog,
    members,
    achievements,
    bookings,
    workoutLogs,
    mealSchedules,
    progressCheckins,
    freeEventRsvps,
    forumPosts,
  ]);

  const resetForm = () => {
    setEditingCode(null);
    setTitle('');
    setCustomCodeInput('');
    setCategory('challenge_completed');
    setParameterType('single_lift_weight_kg');
    setTargetValue('100');
    setExerciseFilter('Barbell Back Squat');
    setSecondaryMinProteinGrams('160');
    setTimeWindowDays(0);
    setRequireBookedSessionToo(false);
    setDefaultDetailText('');
    setAutoSyncCriteria(true);
  };

  const handleSelectParameterType = (nextType: BadgeAchievementParameterType) => {
    setParameterType(nextType);
    const meta = PARAMETER_TYPE_METADATA[nextType];
    if (!editingCode) {
      setTargetValue(String(meta.defaultTarget));
      setCategory(meta.defaultCategory);
      if (!meta.supportsExerciseFilter) {
        setExerciseFilter('all');
      }
    }
  };

  const handleLoadBadgeIntoEditor = (badge: CustomBadgeDefinition) => {
    setEditingCode(badge.code);
    setTitle(badge.title);
    setCustomCodeInput(badge.code);
    setCategory(badge.category);
    setParameterType(badge.parameterType);
    setTargetValue(String(badge.targetValue));
    setExerciseFilter(badge.exerciseFilter || 'all');
    setSecondaryMinProteinGrams(String(badge.secondaryMinProteinGrams || 150));
    setTimeWindowDays(badge.timeWindowDays || 0);
    setRequireBookedSessionToo(Boolean(badge.requireBookedSessionToo));
    setCriteriaText(badge.criteria);
    setDefaultDetailText(badge.defaultDetail);
    setAutoSyncCriteria(false);
  };

  const handleSaveBadge = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setLocalFeedback('Please enter a badge title (at least 2 characters).');
      return;
    }

    const numericTarget = Math.max(1, Number(targetValue) || 1);
    const numericProtein = Math.max(30, Number(secondaryMinProteinGrams) || 150);

    const generatedSlug =
      editingCode ||
      (customCodeInput.trim()
        ? customCodeInput
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, '_')
            .replace(/^_+|_+$/g, '')
        : `custom_${cleanTitle
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 28)}_${Date.now().toString().slice(-4)}`);

    const finalCriteria =
      criteriaText.trim() ||
      buildSuggestedCriteriaText(
        parameterType,
        numericTarget,
        exerciseFilter,
        numericProtein,
        timeWindowDays,
        requireBookedSessionToo
      );

    const finalDefaultDetail =
      defaultDetailText.trim() || `${cleanTitle} — Verified Club Achievement`;

    const nowIso = new Date().toISOString().slice(0, 10);
    const isBuiltIn = BADGE_CATALOG.some((b) => b.code === generatedSlug);

    const newBadgeDef: CustomBadgeDefinition = {
      code: generatedSlug,
      title: cleanTitle,
      category,
      criteria: finalCriteria,
      defaultDetail: finalDefaultDetail,
      isBuiltInOverride: isBuiltIn,
      active: true,
      parameterType,
      targetValue: numericTarget,
      exerciseFilter: PARAMETER_TYPE_METADATA[parameterType].supportsExerciseFilter
        ? exerciseFilter || 'all'
        : 'all',
      secondaryMinProteinGrams: PARAMETER_TYPE_METADATA[parameterType].supportsProteinFloor
        ? numericProtein
        : undefined,
      timeWindowDays,
      requireBookedSessionToo,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    const existingList = loadCustomAdminBadges();
    const nextList = [
      newBadgeDef,
      ...existingList.filter((b) => b.code !== generatedSlug),
    ];

    saveCustomAdminBadges(nextList);
    setCustomBadges(nextList);
    setAwardBadgeCode(generatedSlug);

    const msg = editingCode
      ? `Updated badge "${cleanTitle}" and its achievement parameters.`
      : `Created new badge "${cleanTitle}" (${finalCriteria}). Clients meeting these parameters now unlock it automatically!`;

    setLocalFeedback(msg);
    onStatusNotice?.(msg);
    resetForm();
  };

  const handleDeleteOrResetBadge = (code: string) => {
    const existingList = loadCustomAdminBadges();
    const nextList = existingList.filter((b) => b.code !== code);
    saveCustomAdminBadges(nextList);
    setCustomBadges(nextList);
    if (editingCode === code) {
      resetForm();
    }
    const isBuiltIn = BADGE_CATALOG.some((b) => b.code === code);
    const msg = isBuiltIn
      ? `Reset built-in badge "${code}" parameters to default studio settings.`
      : `Deleted custom badge "${code}".`;
    setLocalFeedback(msg);
    onStatusNotice?.(msg);
  };

  const handleQuickCreatePreset = (preset: {
    title: string;
    category: BadgeCategory;
    parameterType: BadgeAchievementParameterType;
    targetValue: number;
    exerciseFilter: string;
    secondaryMinProteinGrams?: number;
    timeWindowDays: BadgeTimeWindowDays;
    defaultDetail: string;
  }) => {
    setEditingCode(null);
    setTitle(preset.title);
    setCustomCodeInput('');
    setCategory(preset.category);
    setParameterType(preset.parameterType);
    setTargetValue(String(preset.targetValue));
    setExerciseFilter(preset.exerciseFilter);
    if (preset.secondaryMinProteinGrams) {
      setSecondaryMinProteinGrams(String(preset.secondaryMinProteinGrams));
    }
    setTimeWindowDays(preset.timeWindowDays);
    setDefaultDetailText(preset.defaultDetail);
    setAutoSyncCriteria(true);
  };

  const handleDirectAwardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetMember = members.find((m) => m.uid === awardTargetUserId);
    const badgeObj =
      mergedCatalog.find((b) => b.code === awardBadgeCode) || mergedCatalog[0];
    if (!targetMember || !badgeObj) return;

    const detailToUse = (awardDetailNote.trim() || badgeObj.defaultDetail).slice(0, 140);
    await onAdminAwardBadgeToMember(
      targetMember.uid,
      targetMember.displayName,
      badgeObj,
      detailToUse
    );
    const msg = `Awarded "${badgeObj.title}" to ${targetMember.displayName}!`;
    setLocalFeedback(msg);
    onStatusNotice?.(msg);
    setAwardDetailNote('');
  };

  const activeMeta = PARAMETER_TYPE_METADATA[parameterType];

  return (
    <div className="rounded-3xl border-2 border-slate-900 bg-white shadow-sm overflow-hidden">
      {/* Header Banner */}
      <div className="bg-slate-900 text-white px-5 sm:px-7 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-amber-400">
            <Trophy className="w-4 h-4" />
            <span>Admin Badge Studio &amp; Achievement Parameters Engine</span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold tracking-tight">
            Create New Client Badges &amp; Configure Unlock Parameters
          </h3>
          <p className="text-xs text-slate-300 max-w-3xl">
            Design custom badges for clients to achieve and set exact unlock rules — session counts,
            single-lift weight thresholds (kg), single-session or cumulative volume (Sets × Reps ×
            Weight), nutrition &amp; protein streaks, parkrun milestones, or direct coach awards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 font-mono text-xs text-amber-300 font-bold">
            {mergedCatalog.length} Active Badges ({customBadges.filter((b) => !b.isBuiltInOverride).length} Custom)
          </span>
          {customBadges.length > 0 && (
            <button
              type="button"
              onClick={() => {
                saveCustomAdminBadges([]);
                setCustomBadges([]);
                resetForm();
                setLocalFeedback('Reset all badge definitions and parameters to factory defaults.');
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Customizations</span>
            </button>
          )}
        </div>
      </div>

      {localFeedback && (
        <div className="mx-5 sm:mx-7 mt-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 flex items-center justify-between gap-3 text-xs font-semibold">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{localFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setLocalFeedback(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="p-5 sm:p-7 space-y-8">
        {/* Quick Starter Templates Bar */}
        <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase tracking-wider font-bold text-amber-950 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>1-Click Parameter Templates (Click to Load into Builder Below)</span>
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                handleQuickCreatePreset({
                  title: '100kg Barbell Squat Club',
                  category: 'personal_best',
                  parameterType: 'single_lift_weight_kg',
                  targetValue: 100,
                  exerciseFilter: 'Barbell Back Squat',
                  timeWindowDays: 0,
                  defaultDetail: 'Logged a 100kg+ Barbell Back Squat in the Studio',
                })
              }
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-xs font-semibold text-slate-900 cursor-pointer transition-colors"
            >
              + 100kg Squat Club (Weight &ge; 100kg)
            </button>
            <button
              type="button"
              onClick={() =>
                handleQuickCreatePreset({
                  title: '140kg Trap-Bar Deadlift Titan',
                  category: 'personal_best',
                  parameterType: 'single_lift_weight_kg',
                  targetValue: 140,
                  exerciseFilter: 'Trap-Bar Deadlift',
                  timeWindowDays: 0,
                  defaultDetail: 'Pulled 140kg+ on the Trap-Bar Deadlift',
                })
              }
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-xs font-semibold text-slate-900 cursor-pointer transition-colors"
            >
              + 140kg Trap-Bar Titan (Weight &ge; 140kg)
            </button>
            <button
              type="button"
              onClick={() =>
                handleQuickCreatePreset({
                  title: '3,000kg Single-Session Volume Crusher',
                  category: 'challenge_completed',
                  parameterType: 'single_session_volume_kg',
                  targetValue: 3000,
                  exerciseFilter: 'all',
                  timeWindowDays: 30,
                  defaultDetail: 'Moved 3,000kg+ volume in a single logged exercise',
                })
              }
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-xs font-semibold text-slate-900 cursor-pointer transition-colors"
            >
              + 3,000kg Session Volume (Sets×Reps×Kg)
            </button>
            <button
              type="button"
              onClick={() =>
                handleQuickCreatePreset({
                  title: '25-Session Studio Centurion',
                  category: 'session_milestone',
                  parameterType: 'sessions_completed',
                  targetValue: 25,
                  exerciseFilter: 'all',
                  timeWindowDays: 0,
                  defaultDetail: 'Completed 25+ Scheduled Studio & Squad Sessions',
                })
              }
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-xs font-semibold text-slate-900 cursor-pointer transition-colors"
            >
              + 25-Session Milestone (&ge; 25 Sessions)
            </button>
            <button
              type="button"
              onClick={() =>
                handleQuickCreatePreset({
                  title: '160g+ High-Protein Week Champion',
                  category: 'challenge_completed',
                  parameterType: 'high_protein_days_count',
                  targetValue: 5,
                  exerciseFilter: 'all',
                  secondaryMinProteinGrams: 160,
                  timeWindowDays: 30,
                  defaultDetail: 'Logged 5+ days with 160g+ daily protein intake',
                })
              }
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-xs font-semibold text-slate-900 cursor-pointer transition-colors"
            >
              + 160g Protein Champion (5 Days &ge; 160g P)
            </button>
          </div>
        </div>

        {/* Main Grid: Left = Create/Edit Badge & Parameters Form, Right = Active Catalog & Live Client Evaluation */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT 6 COLUMNS: BADGE CREATOR & PARAMETER BUILDER */}
          <form
            onSubmit={handleSaveBadge}
            className="lg:col-span-6 p-5 sm:p-6 rounded-2xl border-2 border-slate-200 bg-slate-50 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-emerald-700" />
                <h4 className="text-base font-bold text-slate-900">
                  {editingCode
                    ? `Edit Badge & Parameters: ${title || editingCode}`
                    : 'Create a New Client Achievement Badge'}
                </h4>
              </div>
              {editingCode && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel Edit</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  1. Badge Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., 100kg Barbell Squat Club, 20-Session Squad Leader..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-semibold bg-white border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  2. Badge Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BadgeCategory)}
                  className="w-full px-3 py-2.5 text-xs font-semibold bg-white border border-slate-300 rounded-xl"
                >
                  {(Object.keys(CATEGORY_LABELS) as BadgeCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Badge Code (Optional ID)
                </label>
                <input
                  type="text"
                  disabled={Boolean(editingCode)}
                  placeholder="Auto-generated from title"
                  value={customCodeInput}
                  onChange={(e) => setCustomCodeInput(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-mono bg-white border border-slate-300 rounded-xl disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>
            </div>

            {/* Parameter Configuration Box */}
            <div className="p-4 rounded-2xl bg-white border-2 border-emerald-200 space-y-3.5">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider font-bold text-emerald-900">
                <Target className="w-4 h-4 text-emerald-600" />
                <span>3. Set Achievement Parameters (Automatic Unlock Rules)</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Achievement Metric / Trigger Rule *
                </label>
                <select
                  value={parameterType}
                  onChange={(e) =>
                    handleSelectParameterType(e.target.value as BadgeAchievementParameterType)
                  }
                  className="w-full px-3 py-2.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
                >
                  {(
                    Object.keys(PARAMETER_TYPE_METADATA) as BadgeAchievementParameterType[]
                  ).map((key) => (
                    <option key={key} value={key}>
                      {PARAMETER_TYPE_METADATA[key].label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-600 mt-1">{activeMeta.description}</p>
              </div>

              {parameterType !== 'manual_claim_only' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      Target Threshold ({activeMeta.unitLabel}) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="1000000"
                      step="1"
                      required
                      value={targetValue}
                      onChange={(e) => setTargetValue(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono font-bold bg-white border border-slate-300 rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      Time Window Filter
                    </label>
                    <select
                      value={timeWindowDays}
                      onChange={(e) =>
                        setTimeWindowDays(Number(e.target.value) as BadgeTimeWindowDays)
                      }
                      className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl"
                    >
                      <option value={0}>All-Time (No Expiry Window)</option>
                      <option value={7}>Within Last 7 Days</option>
                      <option value={14}>Within Last 14 Days</option>
                      <option value={30}>Within Last 30 Days</option>
                      <option value={90}>Within Last 90 Days</option>
                    </select>
                  </div>
                </div>
              )}

              {activeMeta.supportsExerciseFilter && (
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Specific Exercise Parameter Filter
                  </label>
                  <select
                    value={exerciseFilter}
                    onChange={(e) => setExerciseFilter(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl"
                  >
                    <option value="all">Any Exercise (All Logged Lifts &amp; Workouts)</option>
                    {COMMON_EXERCISES.map((ex: CommonExerciseName) => (
                      <option key={ex} value={ex}>
                        {ex} Only
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {activeMeta.supportsProteinFloor && (
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Minimum Daily Protein Threshold (grams / day)
                  </label>
                  <input
                    type="number"
                    min="50"
                    max="400"
                    step="5"
                    value={secondaryMinProteinGrams}
                    onChange={(e) => setSecondaryMinProteinGrams(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono font-bold bg-white border border-slate-300 rounded-xl"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={requireBookedSessionToo}
                  onChange={(e) => setRequireBookedSessionToo(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  Also require client to have at least 1 booked studio session on record
                </span>
              </label>
            </div>

            {/* Criteria & Earned Badge Detail */}
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-800">
                    4. Displayed Unlock Criteria (Shown to Clients on Badge Card) *
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-emerald-700 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSyncCriteria}
                      onChange={(e) => setAutoSyncCriteria(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Auto-generate from parameters</span>
                  </label>
                </div>
                <input
                  type="text"
                  required
                  value={criteriaText}
                  onChange={(e) => {
                    setAutoSyncCriteria(false);
                    setCriteriaText(e.target.value);
                  }}
                  placeholder="How the client achieves this badge..."
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  5. Default Earned Detail Text (When Claimed or Unlocked)
                </label>
                <input
                  type="text"
                  value={defaultDetailText}
                  onChange={(e) => setDefaultDetailText(e.target.value)}
                  placeholder="e.g., Completed 100kg Barbell Squat Milestone at Collett Studio"
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>
                {editingCode
                  ? 'Save Updated Badge & Parameters'
                  : 'Create Badge & Activate Parameters for All Clients'}
              </span>
            </button>
          </form>

          {/* RIGHT 6 COLUMNS: ACTIVE BADGE CATALOG + DIRECT COACH AWARD */}
          <div className="lg:col-span-6 space-y-5">
            {/* Direct Admin Award Card */}
            <form
              onSubmit={handleDirectAwardSubmit}
              className="p-5 rounded-2xl border border-amber-300 bg-amber-50/60 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider font-bold text-amber-950">
                <UserCheck className="w-4 h-4 text-amber-700" />
                <span>Direct Admin Award: Grant Any Badge to a Client</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Select Client
                  </label>
                  <select
                    value={awardTargetUserId}
                    onChange={(e) => setAwardTargetUserId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
                  >
                    {members.map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.displayName} ({m.teamName || 'Squad Member'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Select Badge to Award
                  </label>
                  <select
                    value={awardBadgeCode}
                    onChange={(e) => setAwardBadgeCode(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
                  >
                    {mergedCatalog.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={awardDetailNote}
                  onChange={(e) => setAwardDetailNote(e.target.value)}
                  placeholder="Optional custom coach citation (e.g., Verified 105kg Squat PB in Rack A)..."
                  className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Award className="w-3.5 h-3.5 text-amber-400" />
                  <span>Award Badge</span>
                </button>
              </div>
            </form>

            {/* Active Badges & Parameter Rules List */}
            <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h4 className="text-sm sm:text-base font-bold text-slate-900">
                    Configured Badges &amp; Live Client Parameter Match ({mergedCatalog.length})
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Click &ldquo;Edit Parameters&rdquo; on any badge below to customize how clients
                    achieve it.
                  </p>
                </div>
              </div>

              <div
                className={`space-y-2.5 overflow-y-auto pr-1 ${
                  compactMode ? 'max-h-[420px]' : 'max-h-[540px]'
                }`}
              >
                {mergedCatalog.map((badge) => {
                  const qualifiers = qualifyingMembersByBadgeCode.get(badge.code) || [];
                  const isCustomCreated = !BADGE_CATALOG.some((b) => b.code === badge.code);
                  const isEditedBuiltIn = Boolean(badge.isBuiltInOverride);
                  const meta = PARAMETER_TYPE_METADATA[badge.parameterType];

                  return (
                    <div
                      key={badge.code}
                      className={`p-3.5 rounded-xl border transition-all ${
                        editingCode === badge.code
                          ? 'border-emerald-500 bg-emerald-50/40'
                          : isCustomCreated
                            ? 'border-amber-300 bg-amber-50/30'
                            : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs sm:text-sm font-bold text-slate-900">
                              {badge.title}
                            </span>
                            {isCustomCreated && (
                              <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 font-mono text-[10px] font-bold">
                                Custom Admin Badge
                              </span>
                            )}
                            {isEditedBuiltIn && (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-mono text-[10px] font-bold">
                                Custom Parameters
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600">
                              {CATEGORY_LABELS[badge.category]}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">
                            <strong className="text-slate-800">Criteria:</strong> {badge.criteria}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleLoadBadgeIntoEditor(badge)}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit Parameters</span>
                          </button>
                          {(isCustomCreated || isEditedBuiltIn) && (
                            <button
                              type="button"
                              onClick={() => handleDeleteOrResetBadge(badge.code)}
                              className="p-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-slate-500 hover:text-rose-600 cursor-pointer"
                              title={
                                isCustomCreated
                                  ? 'Delete custom badge'
                                  : 'Reset parameters to default'
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="font-mono text-slate-700 flex flex-wrap items-center gap-1.5">
                          <Settings className="w-3 h-3 text-slate-500" />
                          <span>
                            Rule: <strong>{meta?.label || badge.parameterType}</strong>
                          </span>
                          {badge.parameterType !== 'manual_claim_only' && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-900 font-bold">
                              &ge; {badge.targetValue} {meta?.unitLabel || ''}
                            </span>
                          )}
                          {badge.exerciseFilter && badge.exerciseFilter !== 'all' && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 font-semibold">
                              {badge.exerciseFilter}
                            </span>
                          )}
                          {badge.timeWindowDays > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 font-semibold">
                              Last {badge.timeWindowDays}d
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] font-semibold text-emerald-800">
                          {qualifiers.length > 0 ? (
                            <span>
                              Unlocked by {qualifiers.length} client
                              {qualifiers.length === 1 ? '' : 's'} (
                              {qualifiers
                                .slice(0, 2)
                                .map((q) => q.name.split(' ')[0])
                                .join(', ')}
                              {qualifiers.length > 2 ? ` +${qualifiers.length - 2}` : ''})
                            </span>
                          ) : (
                            <span className="text-slate-400">0 clients unlocked yet</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
