import React, { useEffect, useMemo, useState } from 'react';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Dumbbell,
  Edit3,
  GripVertical,
  Minus,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CommonExerciseName, MemberGoal, WorkoutLog } from '../types';
import { saveMultiExerciseWorkoutRoutine } from './WorkoutTemplatesPanel';
import {
  ALL_TEST_DATA_CLEARED_EVENT,
  hasUserCompletedQuestionnaire,
  isGlobalTestDataClearedFlagActive,
  readUnifiedDailyMacroTargets,
  USER_QUESTIONNAIRE_UPDATED_EVENT,
} from '../utils/clientGoalMacroProfile';
import {
  buildBespokeWeeklyRoutineForUser,
  computeBiometricExercisePrescription,
  getNormalizedSelectedGoals,
  loadWorkoutMasterConfig,
  WORKOUT_MASTER_UPDATED_EVENT,
} from '../utils/workoutMasterConfig';
import type { ClientComprehensiveProfileData } from './ClientProfilePage';

export type DayOfWeekName =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

export const ALL_DAYS_OF_WEEK: DayOfWeekName[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export type ExerciseGroupCategory =
  | 'Chest & Arms'
  | 'Legs & Glutes'
  | 'Back & Shoulders'
  | 'Core & Conditioning'
  | 'Running & Endurance';

export const EXERCISE_GROUP_CATEGORIES: {
  id: ExerciseGroupCategory;
  label: string;
  shortDesc: string;
  badgeClass: string;
  boxBorderClass: string;
}[] = [
  {
    id: 'Chest & Arms',
    label: 'Chest & Arms',
    shortDesc: 'Pressing strength, upper-body hypertrophy, triceps & biceps',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    boxBorderClass: 'border-indigo-200 hover:border-indigo-400 bg-indigo-50/35',
  },
  {
    id: 'Legs & Glutes',
    label: 'Legs & Glutes',
    shortDesc: 'Squats, hinges, posterior chain power & lower-body sculpting',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    boxBorderClass: 'border-emerald-200 hover:border-emerald-400 bg-emerald-50/35',
  },
  {
    id: 'Back & Shoulders',
    label: 'Back & Shoulders',
    shortDesc: 'Vertical/horizontal pulling, overhead pressing & posture',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    boxBorderClass: 'border-sky-200 hover:border-sky-400 bg-sky-50/35',
  },
  {
    id: 'Core & Conditioning',
    label: 'Core & Conditioning',
    shortDesc: 'Loaded carries, sleds, metabolic fat-loss & trunk stability',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    boxBorderClass: 'border-amber-200 hover:border-amber-400 bg-amber-50/35',
  },
  {
    id: 'Running & Endurance',
    label: 'Running & Endurance',
    shortDesc: '5K tempo pacing, intervals, Zone 2 engine & stamina',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    boxBorderClass: 'border-rose-200 hover:border-rose-400 bg-rose-50/35',
  },
];

export interface PreselectedExercisePreset {
  presetId: string;
  title: string;
  mappedCommonExercise: CommonExerciseName;
  groupCategory: ExerciseGroupCategory;
  recommendedGoals: MemberGoal[];
  defaultSets: number;
  defaultReps: number;
  defaultRestSeconds: number;
  weightScalingType:
    | 'squat_pct'
    | 'deadlift_pct'
    | 'bench_pct'
    | 'ohp_pct'
    | 'fixed_kg'
    | 'bodyweight';
  weightFactor: number;
  defaultWeightKgOverride?: number;
  coachingCue: string;
  isClientAddedOnly?: boolean;
  createdByClientUid?: string;
  createdByClientName?: string;
  createdAtIso?: string;
}

export interface ClientAddedExerciseRecord extends PreselectedExercisePreset {
  isClientAddedOnly: true;
  createdByClientUid: string;
  createdByClientName: string;
  createdAtIso: string;
}

export const GLOBAL_PRESELECTED_EXERCISES_STORAGE_KEY =
  'collett_global_preselected_exercises_v1';
export const CLIENT_ADDED_EXERCISES_STORAGE_KEY = 'collett_client_added_exercises_v1';
export const ROUTINE_EXERCISES_UPDATED_EVENT = 'collett_routine_exercises_updated';

export const DEFAULT_PRESELECTED_EXERCISE_CATALOG: PreselectedExercisePreset[] = [
  // =========================================================================
  // 1. CHEST & ARMS
  // =========================================================================
  {
    presetId: 'ca_bench_press',
    title: 'Barbell Bench Press',
    mappedCommonExercise: 'Barbell Bench Press',
    groupCategory: 'Chest & Arms',
    recommendedGoals: ['Strength Training', 'Duo Sessions'],
    defaultSets: 4,
    defaultReps: 6,
    defaultRestSeconds: 120,
    weightScalingType: 'bench_pct',
    weightFactor: 0.85,
    coachingCue: 'Retract shoulder blades, pause 1s on lower chest, drive feet into floor.',
  },
  {
    presetId: 'ca_incline_db_press',
    title: 'Incline Dumbbell Chest Press',
    mappedCommonExercise: 'Barbell Bench Press',
    groupCategory: 'Chest & Arms',
    recommendedGoals: ['Strength Training', 'Weight Loss & Nutrition', 'Duo Sessions'],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 90,
    weightScalingType: 'bench_pct',
    weightFactor: 0.6,
    coachingCue:
      '30-degree bench angle; lower dumbbells with a deep pec stretch and controlled tempo.',
  },
  {
    presetId: 'ca_weighted_dips',
    title: 'Weighted Chest & Tricep Dips',
    mappedCommonExercise: 'Barbell Bench Press',
    groupCategory: 'Chest & Arms',
    recommendedGoals: ['Strength Training'],
    defaultSets: 3,
    defaultReps: 8,
    defaultRestSeconds: 90,
    weightScalingType: 'fixed_kg',
    weightFactor: 15,
    defaultWeightKgOverride: 15,
    coachingCue:
      'Slight forward torso lean for chest recruitment; full lockout at the top for triceps.',
  },
  {
    presetId: 'ca_ez_bar_bicep_curl',
    title: 'EZ-Bar & Hammer Bicep Curls',
    mappedCommonExercise: 'Weighted Pull-Ups',
    groupCategory: 'Chest & Arms',
    recommendedGoals: ['Strength Training', 'Weight Loss & Nutrition', 'Duo Sessions'],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 60,
    weightScalingType: 'fixed_kg',
    weightFactor: 25,
    defaultWeightKgOverride: 25,
    coachingCue:
      'Pin elbows to ribs, squeeze peak contraction for 1s, 3-second eccentric lowering.',
  },
  {
    presetId: 'ca_cable_tricep_pushdown',
    title: 'Rope Tricep Pushdowns & Overhead Extension',
    mappedCommonExercise: 'Overhead Barbell Press',
    groupCategory: 'Chest & Arms',
    recommendedGoals: ['Strength Training', 'Weight Loss & Nutrition', 'Duo Sessions'],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 60,
    weightScalingType: 'fixed_kg',
    weightFactor: 24,
    defaultWeightKgOverride: 24,
    coachingCue:
      'Spread the rope apart at the bottom of every rep to fully engage lateral tricep head.',
  },
  {
    presetId: 'ca_pushup_superset',
    title: 'Tempo Push-Up & DB Fly Superset',
    mappedCommonExercise: 'Barbell Bench Press',
    groupCategory: 'Chest & Arms',
    recommendedGoals: ['Weight Loss & Nutrition', 'Duo Sessions', 'Running Club'],
    defaultSets: 3,
    defaultReps: 15,
    defaultRestSeconds: 60,
    weightScalingType: 'fixed_kg',
    weightFactor: 14,
    defaultWeightKgOverride: 14,
    coachingCue:
      'Rigid plank line from heels to crown; pair immediately with controlled dumbbell flys.',
  },

  // =========================================================================
  // 2. LEGS & GLUTES
  // =========================================================================
  {
    presetId: 'lg_barbell_back_squat',
    title: 'Barbell Back Squat',
    mappedCommonExercise: 'Barbell Back Squat',
    groupCategory: 'Legs & Glutes',
    recommendedGoals: ['Strength Training', 'Duo Sessions'],
    defaultSets: 4,
    defaultReps: 6,
    defaultRestSeconds: 150,
    weightScalingType: 'squat_pct',
    weightFactor: 0.85,
    coachingCue:
      '360-degree core brace, tripod foot pressure, and controlled descent below parallel.',
  },
  {
    presetId: 'lg_trap_bar_deadlift',
    title: 'Trap-Bar Deadlift',
    mappedCommonExercise: 'Trap-Bar Deadlift',
    groupCategory: 'Legs & Glutes',
    recommendedGoals: [
      'Strength Training',
      'Weight Loss & Nutrition',
      'Duo Sessions',
      'Running Club',
    ],
    defaultSets: 4,
    defaultReps: 5,
    defaultRestSeconds: 150,
    weightScalingType: 'deadlift_pct',
    weightFactor: 0.85,
    coachingCue: 'Pack lats, wedge hips down, push the floor away and lock out glutes crisply.',
  },
  {
    presetId: 'lg_romanian_deadlift',
    title: 'Romanian Deadlift (RDL) — Glutes & Hamstrings',
    mappedCommonExercise: 'Romanian Deadlift (RDL)',
    groupCategory: 'Legs & Glutes',
    recommendedGoals: ['Strength Training', 'Weight Loss & Nutrition', 'Running Club'],
    defaultSets: 4,
    defaultReps: 8,
    defaultRestSeconds: 105,
    weightScalingType: 'deadlift_pct',
    weightFactor: 0.7,
    coachingCue:
      'Soften knees 15°, drive hips straight back to the wall, shave barbell down thighs.',
  },
  {
    presetId: 'lg_bulgarian_split_squat',
    title: 'Dumbbell Bulgarian Split Squat',
    mappedCommonExercise: 'Dumbbell Bulgarian Split Squat',
    groupCategory: 'Legs & Glutes',
    recommendedGoals: [
      'Strength Training',
      'Weight Loss & Nutrition',
      'Running Club',
      'Duo Sessions',
    ],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 90,
    weightScalingType: 'squat_pct',
    weightFactor: 0.4,
    coachingCue:
      '85% load on front leg, slight forward torso lean to maximize glute & quad recruitment.',
  },
  {
    presetId: 'lg_barbell_hip_thrust',
    title: 'Barbell Glute Bridge & Hip Thrust',
    mappedCommonExercise: 'Barbell Hip Thrust',
    groupCategory: 'Legs & Glutes',
    recommendedGoals: ['Strength Training', 'Weight Loss & Nutrition', 'Duo Sessions'],
    defaultSets: 4,
    defaultReps: 10,
    defaultRestSeconds: 90,
    weightScalingType: 'squat_pct',
    weightFactor: 0.9,
    coachingCue:
      'Chin tucked, vertical shins at top, 2-second peak glute squeeze without overarching back.',
  },
  {
    presetId: 'lg_kb_front_rack_squat',
    title: 'Kettlebell Front Rack Squat',
    mappedCommonExercise: 'Kettlebell Front Rack Squat',
    groupCategory: 'Legs & Glutes',
    recommendedGoals: ['Weight Loss & Nutrition', 'Duo Sessions', 'Running Club'],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 75,
    weightScalingType: 'squat_pct',
    weightFactor: 0.45,
    coachingCue: 'Elbows tucked ribbed-in, upright torso, smooth cadence for quad and core endurance.',
  },

  // =========================================================================
  // 3. BACK & SHOULDERS
  // =========================================================================
  {
    presetId: 'bs_weighted_pullups',
    title: 'Weighted Pull-Ups / Lat Pulldown',
    mappedCommonExercise: 'Weighted Pull-Ups',
    groupCategory: 'Back & Shoulders',
    recommendedGoals: ['Strength Training', 'Duo Sessions'],
    defaultSets: 4,
    defaultReps: 6,
    defaultRestSeconds: 120,
    weightScalingType: 'fixed_kg',
    weightFactor: 15,
    defaultWeightKgOverride: 15,
    coachingCue: 'Depress scapulae from dead hang and drive elbows down toward your hips.',
  },
  {
    presetId: 'bs_overhead_barbell_press',
    title: 'Overhead Barbell Press',
    mappedCommonExercise: 'Overhead Barbell Press',
    groupCategory: 'Back & Shoulders',
    recommendedGoals: ['Strength Training', 'Duo Sessions'],
    defaultSets: 4,
    defaultReps: 6,
    defaultRestSeconds: 105,
    weightScalingType: 'ohp_pct',
    weightFactor: 0.85,
    coachingCue: 'Squeeze glutes & quads hard, keep ribs stacked over pelvis, lock out overhead.',
  },
  {
    presetId: 'bs_single_arm_db_row',
    title: 'Single-Arm Heavy Dumbbell Row',
    mappedCommonExercise: 'Weighted Pull-Ups',
    groupCategory: 'Back & Shoulders',
    recommendedGoals: ['Strength Training', 'Weight Loss & Nutrition', 'Duo Sessions'],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 75,
    weightScalingType: 'bench_pct',
    weightFactor: 0.45,
    coachingCue: 'Pull dumbbell in an arc toward your back pocket; avoid twisting torso.',
  },
  {
    presetId: 'bs_lateral_raise_facepull',
    title: 'Dumbbell Lateral Raise & Rear-Delt Face Pulls',
    mappedCommonExercise: 'Overhead Barbell Press',
    groupCategory: 'Back & Shoulders',
    recommendedGoals: ['Strength Training', 'Weight Loss & Nutrition', 'Duo Sessions'],
    defaultSets: 3,
    defaultReps: 15,
    defaultRestSeconds: 60,
    weightScalingType: 'fixed_kg',
    weightFactor: 12,
    defaultWeightKgOverride: 12,
    coachingCue:
      'Lead with elbows slightly forward on lateral raises; external rotation on face pulls.',
  },

  // =========================================================================
  // 4. CORE & CONDITIONING
  // =========================================================================
  {
    presetId: 'cc_heavy_farmers_carry',
    title: "Farmer's Carry (Heavy Loaded Walk)",
    mappedCommonExercise: 'Trap-Bar Deadlift',
    groupCategory: 'Core & Conditioning',
    recommendedGoals: [
      'Strength Training',
      'Weight Loss & Nutrition',
      'Duo Sessions',
      'Running Club',
    ],
    defaultSets: 4,
    defaultReps: 4,
    defaultRestSeconds: 75,
    weightScalingType: 'deadlift_pct',
    weightFactor: 0.55,
    coachingCue: 'Tall crown, shoulders packed back and down, brisk heel-to-toe 30m shuttles.',
  },
  {
    presetId: 'cc_sled_push_sprint',
    title: 'Sled Push / Prowler Sprint',
    mappedCommonExercise: 'Kettlebell Front Rack Squat',
    groupCategory: 'Core & Conditioning',
    recommendedGoals: ['Weight Loss & Nutrition', 'Duo Sessions', 'Running Club'],
    defaultSets: 5,
    defaultReps: 4,
    defaultRestSeconds: 60,
    weightScalingType: 'squat_pct',
    weightFactor: 0.95,
    coachingCue:
      '45-degree torso lean, lock arms straight, drive forcefully through the balls of feet.',
  },
  {
    presetId: 'cc_kb_swing_plank_circuit',
    title: 'Kettlebell Swings & RKC Plank Core Finisher',
    mappedCommonExercise: 'Kettlebell Front Rack Squat',
    groupCategory: 'Core & Conditioning',
    recommendedGoals: ['Weight Loss & Nutrition', 'Duo Sessions'],
    defaultSets: 4,
    defaultReps: 15,
    defaultRestSeconds: 60,
    weightScalingType: 'fixed_kg',
    weightFactor: 24,
    defaultWeightKgOverride: 24,
    coachingCue:
      'Explosive hip snap to chest height followed by 45-second maximal tension plank.',
  },

  // =========================================================================
  // 5. RUNNING & ENDURANCE
  // =========================================================================
  {
    presetId: 're_5k_tempo_run',
    title: '5K Tempo Run (Threshold Pace)',
    mappedCommonExercise: '5K Tempo Treadmill / Track Run',
    groupCategory: 'Running & Endurance',
    recommendedGoals: ['Running Club', 'Weight Loss & Nutrition'],
    defaultSets: 1,
    defaultReps: 5,
    defaultRestSeconds: 90,
    weightScalingType: 'bodyweight',
    weightFactor: 0,
    coachingCue: '175+ SPM cadence, relaxed shoulders, even negative-split 1km lap pacing.',
  },
  {
    presetId: 're_400m_track_intervals',
    title: '400m Track / Treadmill Speed Repeats',
    mappedCommonExercise: '5K Tempo Treadmill / Track Run',
    groupCategory: 'Running & Endurance',
    recommendedGoals: ['Running Club', 'Weight Loss & Nutrition', 'Duo Sessions'],
    defaultSets: 6,
    defaultReps: 1,
    defaultRestSeconds: 75,
    weightScalingType: 'bodyweight',
    weightFactor: 0,
    coachingCue:
      'Run each 400m repeat 10-15s/km faster than target 5K pace with 75s standing recovery.',
  },
  {
    presetId: 're_zone2_aerobic_run',
    title: 'Zone 2 Conversational Aerobic Run',
    mappedCommonExercise: '5K Tempo Treadmill / Track Run',
    groupCategory: 'Running & Endurance',
    recommendedGoals: ['Running Club', 'Weight Loss & Nutrition'],
    defaultSets: 1,
    defaultReps: 8,
    defaultRestSeconds: 60,
    weightScalingType: 'bodyweight',
    weightFactor: 0,
    coachingCue: 'Keep heart rate at 65-75% Max HR; nasal breathing cadence for fat oxidation.',
  },
];

export const PRESELECTED_EXERCISE_CATALOG = DEFAULT_PRESELECTED_EXERCISE_CATALOG;

function notifyRoutineExercisesUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(ROUTINE_EXERCISES_UPDATED_EVENT));
}

export function loadGlobalPreselectedExercises(): PreselectedExercisePreset[] {
  if (typeof window === 'undefined') return DEFAULT_PRESELECTED_EXERCISE_CATALOG;
  try {
    const raw = window.localStorage.getItem(GLOBAL_PRESELECTED_EXERCISES_STORAGE_KEY);
    if (!raw) return DEFAULT_PRESELECTED_EXERCISE_CATALOG;
    const parsed = JSON.parse(raw) as PreselectedExercisePreset[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_PRESELECTED_EXERCISE_CATALOG;
    }
    return parsed;
  } catch {
    return DEFAULT_PRESELECTED_EXERCISE_CATALOG;
  }
}

export function saveGlobalPreselectedExercises(list: PreselectedExercisePreset[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GLOBAL_PRESELECTED_EXERCISES_STORAGE_KEY, JSON.stringify(list));
    notifyRoutineExercisesUpdated();
  } catch {
    // ignore storage quota errors
  }
}

export function loadAllClientAddedExercises(): ClientAddedExerciseRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CLIENT_ADDED_EXERCISES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ClientAddedExerciseRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAllClientAddedExercises(list: ClientAddedExerciseRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLIENT_ADDED_EXERCISES_STORAGE_KEY, JSON.stringify(list));
    notifyRoutineExercisesUpdated();
  } catch {
    // ignore storage quota errors
  }
}

export function mapCategoryToDefaultCommonExercise(
  category: ExerciseGroupCategory
): CommonExerciseName {
  switch (category) {
    case 'Chest & Arms':
      return 'Barbell Bench Press';
    case 'Legs & Glutes':
      return 'Barbell Back Squat';
    case 'Back & Shoulders':
      return 'Weighted Pull-Ups';
    case 'Core & Conditioning':
      return 'Kettlebell Front Rack Squat';
    case 'Running & Endurance':
      return '5K Tempo Treadmill / Track Run';
    default:
      return 'Barbell Back Squat';
  }
}

export interface PlannedRoutineExerciseItem {
  id: string;
  presetId: string;
  title: string;
  mappedCommonExercise: CommonExerciseName;
  groupCategory: ExerciseGroupCategory;
  sets: number;
  reps: number;
  weightKg: number;
  restSeconds: number;
  notes: string;
  weeklyWeightIncreaseKg?: number;
  weightProgressionWeeks?: {
    week1Kg: number;
    week2Kg: number;
    week3Kg: number;
    week4Kg: number;
  };
  biometricBasisSummary?: string;
}

export interface PlannedDayRoutine {
  day: DayOfWeekName;
  focusTitle: string;
  coachOrClientNote: string;
  exercises: PlannedRoutineExerciseItem[];
}

export type WeeklyRoutinePlanMap = Record<DayOfWeekName, PlannedDayRoutine>;

export function computePersonalizedPresetWeight(
  preset: PreselectedExercisePreset,
  profile: ClientComprehensiveProfileData
): number {
  const rx = computeBiometricExercisePrescription({
    preset,
    profile,
  });
  return rx.weightKg;
}

export function computePersonalizedPresetSets(
  preset: PreselectedExercisePreset,
  profile: ClientComprehensiveProfileData
): number {
  const rx = computeBiometricExercisePrescription({
    preset,
    profile,
  });
  return rx.sets;
}

export function computePersonalizedPresetReps(
  preset: PreselectedExercisePreset,
  profile: ClientComprehensiveProfileData
): number {
  const rx = computeBiometricExercisePrescription({
    preset,
    profile,
  });
  return rx.reps;
}

function createExerciseItemFromPreset(
  preset: PreselectedExercisePreset,
  profile: ClientComprehensiveProfileData
): PlannedRoutineExerciseItem {
  const rx = computeBiometricExercisePrescription({
    preset,
    profile,
  });
  const progressionNote =
    rx.weeklyWeightIncreaseKg > 0
      ? ` · +${rx.weeklyWeightIncreaseKg}kg/wk`
      : '';
  return {
    id: `plan_ex_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    presetId: preset.presetId,
    title: preset.title,
    mappedCommonExercise: preset.mappedCommonExercise,
    groupCategory: preset.groupCategory,
    sets: rx.sets,
    reps: rx.reps,
    weightKg: rx.weightKg,
    restSeconds: rx.restSeconds,
    notes: `${preset.coachingCue}${progressionNote}`,
    weeklyWeightIncreaseKg: rx.weeklyWeightIncreaseKg,
    weightProgressionWeeks: rx.weekProgression,
    biometricBasisSummary: rx.biometricBasisSummary,
  };
}

export function getDefaultSelectedTrainingDays(preferredCount: number): DayOfWeekName[] {
  const clamped = Math.max(1, Math.min(7, preferredCount || 3));
  if (clamped === 1) return ['Wednesday'];
  if (clamped === 2) return ['Tuesday', 'Friday'];
  if (clamped === 3) return ['Monday', 'Wednesday', 'Friday'];
  if (clamped === 4) return ['Monday', 'Tuesday', 'Thursday', 'Saturday'];
  if (clamped === 5) return ['Monday', 'Tuesday', 'Wednesday', 'Friday', 'Saturday'];
  if (clamped === 6) return ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return [...ALL_DAYS_OF_WEEK];
}

export function buildSuggestedWeeklyRoutineForProfile(
  profile: ClientComprehensiveProfileData,
  trainingDays: DayOfWeekName[],
  overrideGoalFocus?: MemberGoal | 'Chest, Arms, Legs & Glutes Split',
  selectedGoalsOverride?: MemberGoal[]
): WeeklyRoutinePlanMap {
  return buildBespokeWeeklyRoutineForUser({
    profile,
    trainingDays,
    overrideGoalFocus,
    selectedGoalsOverride,
    catalog: loadGlobalPreselectedExercises(),
  });
}

export interface BaselineWorkoutSuggestion {
  id: string;
  generatedAtIso: string;
  source: string;
  goalLabel: string;
  primaryGoal: MemberGoal;
  selectedGoals?: MemberGoal[];
  headline: string;
  coachingRationale: string;
  weeklyDays: DayOfWeekName[];
  dayName: DayOfWeekName;
  focusTitle: string;
  coachOrClientNote: string;
  estimatedDurationMin: number;
  exercises: PlannedRoutineExerciseItem[];
}

export function buildBaselineWorkoutSuggestion(
  profile: ClientComprehensiveProfileData,
  weeklyPlan: WeeklyRoutinePlanMap,
  selectedDays: DayOfWeekName[],
  source: string = 'questionnaire'
): BaselineWorkoutSuggestion {
  const orderedDays = ALL_DAYS_OF_WEEK.filter((d) => selectedDays.includes(d));
  const candidateDays = orderedDays.length > 0 ? orderedDays : ['Monday', 'Wednesday', 'Friday'] as DayOfWeekName[];
  const firstActiveDay =
    candidateDays.find((day) => (weeklyPlan[day]?.exercises?.length || 0) > 0) ||
    candidateDays[0] ||
    'Monday';

  const normalizedGoals = getNormalizedSelectedGoals(profile);
  const combinedGoalLabel = normalizedGoals.join(' + ');

  const dayRoutine = weeklyPlan[firstActiveDay] || {
    day: firstActiveDay,
    focusTitle: `${combinedGoalLabel} Baseline Session`,
    coachOrClientNote: 'Baseline assessment workout calibrated to your biometrics and goals.',
    exercises: [],
  };

  const exercises = dayRoutine.exercises || [];
  const estimatedDurationMin = Math.max(
    30,
    Math.min(
      85,
      Math.round(
        exercises.reduce(
          (sum, ex) => sum + ex.sets * 2 + (ex.sets * Math.max(30, ex.restSeconds)) / 60,
          10
        )
      )
    )
  );

  let headline = `Day-1 Bespoke ${normalizedGoals.length > 1 ? 'Multi-Goal Hybrid' : 'Strength'} Baseline (${firstActiveDay})`;
  let coachingRationale =
    `Calibrated to ${profile.sex || 'your biometrics'}, ${profile.baselineWeightKg || 78}kg bodyweight, ${profile.heightCm || 175}cm height, and your selected goal${normalizedGoals.length > 1 ? 's' : ''} (${combinedGoalLabel}).`;

  if (normalizedGoals.length === 1) {
    if (profile.primaryGoal === 'Weight Loss & Nutrition') {
      headline = `Day-1 Metabolic Fat-Loss & Compound Baseline (${firstActiveDay})`;
      coachingRationale =
        `Calibrated to ${profile.sex || 'your profile'}, ${profile.baselineWeightKg || 78}kg, ${profile.heightCm || 175}cm: combines compound movements with metabolic density to maximise expenditure while protecting lean muscle.`;
    } else if (profile.primaryGoal === 'Running Club') {
      headline = `Day-1 Running Economy, Tempo & Runner’s Strength Baseline (${firstActiveDay})`;
      coachingRationale =
        `Calibrated to ${profile.sex || 'your profile'}, ${profile.baselineWeightKg || 78}kg, ${profile.heightCm || 175}cm: balances paced tempo effort with single-leg tendon resilience.`;
    } else if (profile.primaryGoal === 'Duo Sessions') {
      headline = `Day-1 Partner Compound & Conditioning Baseline (${firstActiveDay})`;
      coachingRationale =
        `Calibrated to ${profile.sex || 'your profile'}, ${profile.baselineWeightKg || 78}kg, ${profile.heightCm || 175}cm: alternating partner push/pull & lower supersets.`;
    }
  }

  return {
    id: `baseline_wo_${profile.uid}_${Date.now()}`,
    generatedAtIso: new Date().toISOString().slice(0, 10),
    source,
    goalLabel: combinedGoalLabel,
    primaryGoal: profile.primaryGoal,
    selectedGoals: normalizedGoals,
    headline,
    coachingRationale,
    weeklyDays: candidateDays,
    dayName: firstActiveDay,
    focusTitle: dayRoutine.focusTitle,
    coachOrClientNote: dayRoutine.coachOrClientNote,
    estimatedDurationMin,
    exercises,
  };
}

// ============================================================================
// ADMIN MANAGER COMPONENT:
// 1. Add & Amend All Default "Preselected Exercises by Goal Group" (All Clients)
// 2. View, Amend, or Promote "Client Added Exercises"
// ============================================================================
interface AdminRoutineExercisesCatalogManagerProps {
  onStatusNotice?: (msg: string) => void;
}

export const AdminRoutineExercisesCatalogManager: React.FC<
  AdminRoutineExercisesCatalogManagerProps
> = ({ onStatusNotice }) => {
  const [globalExercises, setGlobalExercises] = useState<PreselectedExercisePreset[]>(() =>
    loadGlobalPreselectedExercises()
  );
  const [clientAddedExercises, setClientAddedExercises] = useState<ClientAddedExerciseRecord[]>(
    () => loadAllClientAddedExercises()
  );
  const [adminSubTab, setAdminSubTab] = useState<'global_catalog' | 'client_added'>(
    'global_catalog'
  );
  const [categoryFilter, setCategoryFilter] = useState<ExerciseGroupCategory | 'ALL'>('ALL');
  const [localBanner, setLocalBanner] = useState<string | null>(null);

  // New Default Exercise Form State (Admin -> Shows for ALL Clients by default)
  const [newTitle, setNewTitle] = useState<string>('');
  const [newGroup, setNewGroup] = useState<ExerciseGroupCategory>('Chest & Arms');
  const [newSets, setNewSets] = useState<string>('3');
  const [newReps, setNewReps] = useState<string>('10');
  const [newWeightKg, setNewWeightKg] = useState<string>('30');
  const [newRestSec, setNewRestSec] = useState<string>('90');
  const [newCue, setNewCue] = useState<string>('');

  // Inline Edit State for Global Default Exercises
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState<string>('');
  const [editGroup, setEditGroup] = useState<ExerciseGroupCategory>('Chest & Arms');
  const [editSets, setEditSets] = useState<string>('3');
  const [editReps, setEditReps] = useState<string>('10');
  const [editWeightKg, setEditWeightKg] = useState<string>('30');
  const [editRestSec, setEditRestSec] = useState<string>('90');
  const [editCue, setEditCue] = useState<string>('');

  // Inline Edit State for Client Added Exercises
  const [editingClientExId, setEditingClientExId] = useState<string | null>(null);
  const [editClientTitle, setEditClientTitle] = useState<string>('');
  const [editClientGroup, setEditClientGroup] = useState<ExerciseGroupCategory>('Chest & Arms');
  const [editClientSets, setEditClientSets] = useState<string>('3');
  const [editClientReps, setEditClientReps] = useState<string>('10');
  const [editClientWeightKg, setEditClientWeightKg] = useState<string>('25');
  const [editClientRestSec, setEditClientRestSec] = useState<string>('90');
  const [editClientCue, setEditClientCue] = useState<string>('');

  useEffect(() => {
    const syncStores = () => {
      setGlobalExercises(loadGlobalPreselectedExercises());
      setClientAddedExercises(loadAllClientAddedExercises());
    };
    window.addEventListener(ROUTINE_EXERCISES_UPDATED_EVENT, syncStores);
    return () => window.removeEventListener(ROUTINE_EXERCISES_UPDATED_EVENT, syncStores);
  }, []);

  const triggerNotice = (msg: string) => {
    setLocalBanner(msg);
    if (onStatusNotice) {
      onStatusNotice(msg);
    }
  };

  const handleAdminCreateGlobalExercise = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = newTitle.trim();
    if (!trimmedTitle) return;

    const setsNum = Math.max(1, Math.min(20, parseInt(newSets, 10) || 3));
    const repsNum = Math.max(1, Math.min(100, parseInt(newReps, 10) || 10));
    const weightNum = Math.max(0, Math.min(500, parseFloat(newWeightKg) || 0));
    const restNum = Math.max(15, Math.min(300, parseInt(newRestSec, 10) || 90));

    const newPreset: PreselectedExercisePreset = {
      presetId: `global_admin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: trimmedTitle,
      mappedCommonExercise: mapCategoryToDefaultCommonExercise(newGroup),
      groupCategory: newGroup,
      recommendedGoals: ['Strength Training', 'Weight Loss & Nutrition', 'Duo Sessions'],
      defaultSets: setsNum,
      defaultReps: repsNum,
      defaultRestSeconds: restNum,
      weightScalingType: weightNum > 0 ? 'fixed_kg' : 'bodyweight',
      weightFactor: weightNum,
      defaultWeightKgOverride: weightNum,
      coachingCue:
        newCue.trim() ||
        `Coach Collett ${newGroup} prescription: controlled tempo and full range of motion.`,
    };

    const nextList = [newPreset, ...globalExercises];
    setGlobalExercises(nextList);
    saveGlobalPreselectedExercises(nextList);

    setNewTitle('');
    setNewCue('');
    triggerNotice(
      `Added "${trimmedTitle}" under ${newGroup} — now visible by default in all Client User Interfaces!`
    );
  };

  const startEditingGlobalPreset = (preset: PreselectedExercisePreset) => {
    setEditingPresetId(preset.presetId);
    setEditTitle(preset.title);
    setEditGroup(preset.groupCategory);
    setEditSets(String(preset.defaultSets));
    setEditReps(String(preset.defaultReps));
    const displayKg =
      typeof preset.defaultWeightKgOverride === 'number'
        ? preset.defaultWeightKgOverride
        : preset.weightScalingType === 'fixed_kg'
          ? preset.weightFactor
          : Math.round(80 * (preset.weightFactor || 0.75));
    setEditWeightKg(String(displayKg));
    setEditRestSec(String(preset.defaultRestSeconds));
    setEditCue(preset.coachingCue);
  };

  const handleSaveGlobalPresetAmendment = (presetId: string) => {
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    const setsNum = Math.max(1, Math.min(20, parseInt(editSets, 10) || 3));
    const repsNum = Math.max(1, Math.min(100, parseInt(editReps, 10) || 10));
    const weightNum = Math.max(0, Math.min(500, parseFloat(editWeightKg) || 0));
    const restNum = Math.max(15, Math.min(300, parseInt(editRestSec, 10) || 90));

    const nextList = globalExercises.map((item) =>
      item.presetId === presetId
        ? {
            ...item,
            title: trimmed,
            groupCategory: editGroup,
            mappedCommonExercise: mapCategoryToDefaultCommonExercise(editGroup),
            defaultSets: setsNum,
            defaultReps: repsNum,
            defaultRestSeconds: restNum,
            defaultWeightKgOverride: weightNum,
            coachingCue: editCue.trim() || item.coachingCue,
          }
        : item
    );

    setGlobalExercises(nextList);
    saveGlobalPreselectedExercises(nextList);
    setEditingPresetId(null);
    triggerNotice(
      `Amended default exercise "${trimmed}" (${editGroup}, ${setsNum}×${repsNum} @ ${weightNum}kg) across all client interfaces!`
    );
  };

  const handleDeleteGlobalPreset = (preset: PreselectedExercisePreset) => {
    const nextList = globalExercises.filter((item) => item.presetId !== preset.presetId);
    setGlobalExercises(nextList);
    saveGlobalPreselectedExercises(nextList);
    triggerNotice(`Removed "${preset.title}" from the default Preselected Exercises catalog.`);
  };

  const handleResetGlobalCatalogToDefaults = () => {
    setGlobalExercises(DEFAULT_PRESELECTED_EXERCISE_CATALOG);
    saveGlobalPreselectedExercises(DEFAULT_PRESELECTED_EXERCISE_CATALOG);
    setEditingPresetId(null);
    triggerNotice(
      'Reset Preselected Exercises by Goal Group to the full Collett Studio default catalog.'
    );
  };

  const startEditingClientAddedExercise = (ex: ClientAddedExerciseRecord) => {
    setEditingClientExId(ex.presetId);
    setEditClientTitle(ex.title);
    setEditClientGroup(ex.groupCategory);
    setEditClientSets(String(ex.defaultSets));
    setEditClientReps(String(ex.defaultReps));
    setEditClientWeightKg(String(ex.defaultWeightKgOverride ?? ex.weightFactor ?? 20));
    setEditClientRestSec(String(ex.defaultRestSeconds));
    setEditClientCue(ex.coachingCue);
  };

  const handleSaveClientAddedExerciseAmendment = (presetId: string) => {
    const trimmed = editClientTitle.trim();
    if (!trimmed) return;
    const setsNum = Math.max(1, Math.min(20, parseInt(editClientSets, 10) || 3));
    const repsNum = Math.max(1, Math.min(100, parseInt(editClientReps, 10) || 10));
    const weightNum = Math.max(0, Math.min(500, parseFloat(editClientWeightKg) || 0));
    const restNum = Math.max(15, Math.min(300, parseInt(editClientRestSec, 10) || 90));

    const nextList = clientAddedExercises.map((item) =>
      item.presetId === presetId
        ? {
            ...item,
            title: trimmed,
            groupCategory: editClientGroup,
            mappedCommonExercise: mapCategoryToDefaultCommonExercise(editClientGroup),
            defaultSets: setsNum,
            defaultReps: repsNum,
            defaultRestSeconds: restNum,
            weightFactor: weightNum,
            defaultWeightKgOverride: weightNum,
            coachingCue: editClientCue.trim() || item.coachingCue,
          }
        : item
    );

    setClientAddedExercises(nextList);
    saveAllClientAddedExercises(nextList);
    setEditingClientExId(null);
    triggerNotice(`Updated Client Added Exercise "${trimmed}" in Admin Panel.`);
  };

  const handlePromoteClientExerciseToGlobal = (ex: ClientAddedExerciseRecord) => {
    const promoted: PreselectedExercisePreset = {
      ...ex,
      presetId: `global_promoted_${Date.now()}`,
      isClientAddedOnly: false,
    };
    const nextGlobal = [promoted, ...globalExercises];
    setGlobalExercises(nextGlobal);
    saveGlobalPreselectedExercises(nextGlobal);
    triggerNotice(
      `Promoted "${ex.title}" (added by ${ex.createdByClientName}) to the Default Preselected Exercises Catalog for ALL clients!`
    );
  };

  const handleDeleteClientAddedExercise = (ex: ClientAddedExerciseRecord) => {
    const nextList = clientAddedExercises.filter((item) => item.presetId !== ex.presetId);
    setClientAddedExercises(nextList);
    saveAllClientAddedExercises(nextList);
    triggerNotice(
      `Deleted client-added exercise "${ex.title}" (${ex.createdByClientName}).`
    );
  };

  const visibleGlobalExercises = useMemo(() => {
    if (categoryFilter === 'ALL') return globalExercises;
    return globalExercises.filter((e) => e.groupCategory === categoryFilter);
  }, [globalExercises, categoryFilter]);

  return (
    <div className="mb-8 border-2 border-indigo-200 rounded-2xl p-4 sm:p-6 bg-white shadow-xs space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider font-bold text-indigo-700">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>
              Trainer Admin Exercise Catalog · Default Preselected Exercises &amp; Client Added
              Exercises
            </span>
          </div>
          <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 uppercase tracking-tight">
            Manage Preselected Exercises by Goal Group &amp; Client Added Exercises
          </h3>
          <p className="text-xs text-slate-600 max-w-3xl">
            Add or amend the default <strong>Preselected Exercises by Goal Group</strong> that
            appear across all client user interfaces by default, and inspect or manage{' '}
            <strong>Client Added Exercises</strong> created by individual clients for their own UI.
          </p>
        </div>

        {/* Sub-Tab Switcher */}
        <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setAdminSubTab('global_catalog')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              adminSubTab === 'global_catalog'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            All-Clients Default Preselected Exercises ({globalExercises.length})
          </button>
          <button
            type="button"
            onClick={() => setAdminSubTab('client_added')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              adminSubTab === 'client_added'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Client Added Exercises ({clientAddedExercises.length})</span>
          </button>
        </div>
      </div>

      {localBanner && (
        <div className="rounded-xl bg-emerald-950 text-emerald-100 border border-emerald-700 px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{localBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setLocalBanner(null)}
            className="text-emerald-300 hover:text-white font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 1: GLOBAL PRESELECTED EXERCISES BY GOAL GROUP (ALL CLIENTS)   */}
      {/* ===================================================================== */}
      {adminSubTab === 'global_catalog' && (
        <div className="space-y-5">
          {/* Form to Add New Default Preselected Exercise for All Clients */}
          <form
            onSubmit={handleAdminCreateGlobalExercise}
            className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-950 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-indigo-600" />
                <span>
                  Add New Default Preselected Exercise (Shows in All Client User Interfaces)
                </span>
              </div>
              <button
                type="button"
                onClick={handleResetGlobalCatalogToDefaults}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Default Catalog</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Exercise Name
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Incline Cable Chest Fly"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Goal Group Category
                </label>
                <select
                  value={newGroup}
                  onChange={(e) => setNewGroup(e.target.value as ExerciseGroupCategory)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  {EXERCISE_GROUP_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Default Sets × Reps
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={newSets}
                    onChange={(e) => setNewSets(e.target.value)}
                    placeholder="Sets"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono font-bold text-slate-900"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={newReps}
                    onChange={(e) => setNewReps(e.target.value)}
                    placeholder="Reps"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Default Weight (kg)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  step={2.5}
                  value={newWeightKg}
                  onChange={(e) => setNewWeightKg(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Default Rest (sec)
                </label>
                <input
                  type="number"
                  min={15}
                  max={300}
                  step={15}
                  value={newRestSec}
                  onChange={(e) => setNewRestSec(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Trainer Form Cue / Exercise Description
                </label>
                <input
                  type="text"
                  value={newCue}
                  onChange={(e) => setNewCue(e.target.value)}
                  placeholder="e.g., Keep elbows slightly bent, squeeze chest for 1s at peak contraction..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold uppercase tracking-wide inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add to All-Clients Default Catalog</span>
              </button>
            </div>
          </form>

          {/* Filter by Goal Group */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  categoryFilter === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Groups ({globalExercises.length})
              </button>
              {EXERCISE_GROUP_CATEGORIES.map((cat) => {
                const count = globalExercises.filter((e) => e.groupCategory === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      categoryFilter === cat.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {cat.label} ({count})
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-slate-500">
              Click &ldquo;Amend / Edit&rdquo; on any exercise below to update its title, goal
              group, sets, reps, or default weight (kg)
            </span>
          </div>

          {/* List of Global Default Exercises to Amend / Edit */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[500px] overflow-y-auto pr-1">
            {visibleGlobalExercises.map((preset) => {
              const isEditing = editingPresetId === preset.presetId;
              const catMeta =
                EXERCISE_GROUP_CATEGORIES.find((c) => c.id === preset.groupCategory) ||
                EXERCISE_GROUP_CATEGORIES[0];
              const displayWeight =
                typeof preset.defaultWeightKgOverride === 'number'
                  ? `${preset.defaultWeightKgOverride} kg`
                  : preset.weightScalingType === 'fixed_kg'
                    ? `${preset.weightFactor} kg`
                    : preset.weightScalingType === 'bodyweight'
                      ? 'Bodyweight / Pace'
                      : `Auto-Scaled (${Math.round(preset.weightFactor * 100)}% 1RM)`;

              return (
                <div
                  key={preset.presetId}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col justify-between gap-2.5"
                >
                  {!isEditing ? (
                    <>
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${catMeta.badgeClass}`}
                          >
                            {preset.groupCategory}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditingGlobalPreset(preset)}
                              className="px-2 py-1 rounded bg-white hover:bg-indigo-50 text-indigo-700 border border-slate-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Amend / Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteGlobalPreset(preset)}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Delete from default catalog"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <h4 className="text-xs font-bold text-slate-900">{preset.title}</h4>
                        <p className="text-[11px] text-slate-600 line-clamp-2">
                          {preset.coachingCue}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px] font-mono text-slate-700">
                        <span>
                          <strong>
                            {preset.defaultSets}×{preset.defaultReps}
                          </strong>{' '}
                          · {displayWeight}
                        </span>
                        <span>Rest {preset.defaultRestSeconds}s</span>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2.5 bg-white p-2.5 rounded-lg border border-indigo-300">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500">
                          Exercise Title
                        </label>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-bold text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500">
                          Goal Group
                        </label>
                        <select
                          value={editGroup}
                          onChange={(e) => setEditGroup(e.target.value as ExerciseGroupCategory)}
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-900"
                        >
                          {EXERCISE_GROUP_CATEGORIES.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 font-mono">
                        <div>
                          <label className="block text-[9px] uppercase text-slate-500">Sets</label>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={editSets}
                            onChange={(e) => setEditSets(e.target.value)}
                            className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] uppercase text-slate-500">Reps</label>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={editReps}
                            onChange={(e) => setEditReps(e.target.value)}
                            className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] uppercase text-slate-500">
                            Weight kg
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={500}
                            step={2.5}
                            value={editWeightKg}
                            onChange={(e) => setEditWeightKg(e.target.value)}
                            className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] uppercase text-slate-500">
                            Rest (s)
                          </label>
                          <input
                            type="number"
                            min={15}
                            max={300}
                            step={15}
                            value={editRestSec}
                            onChange={(e) => setEditRestSec(e.target.value)}
                            className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-bold"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500">
                          Coaching Cue
                        </label>
                        <input
                          type="text"
                          value={editCue}
                          onChange={(e) => setEditCue(e.target.value)}
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingPresetId(null)}
                          className="px-2.5 py-1 rounded text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveGlobalPresetAmendment(preset.presetId)}
                          className="px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                        >
                          Save Amendments
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 2: CLIENT ADDED EXERCISES (SAVED FROM CLIENT UIs)             */}
      {/* ===================================================================== */}
      {adminSubTab === 'client_added' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-xs text-slate-800">
              <strong className="text-emerald-950">Client Added Exercises Archive:</strong> Whenever
              a client adds a custom exercise by Goal Group in their own UI, it is visible only to
              that client in their interface and automatically saved here under{' '}
              <strong>Client Added Exercises</strong> for Coach review.
            </div>
            <span className="text-xs font-mono font-bold text-emerald-900 shrink-0">
              {clientAddedExercises.length} Total Saved
            </span>
          </div>

          {clientAddedExercises.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center space-y-1.5">
              <Dumbbell className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800">No Client Added Exercises Yet</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                When clients use the &ldquo;+ Add New Exercise to My Goal Group&rdquo; button in
                their Routine Planner, their custom exercises will automatically appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {clientAddedExercises.map((ex) => {
                const isEditing = editingClientExId === ex.presetId;
                const catMeta =
                  EXERCISE_GROUP_CATEGORIES.find((c) => c.id === ex.groupCategory) ||
                  EXERCISE_GROUP_CATEGORIES[0];
                const weightVal = ex.defaultWeightKgOverride ?? ex.weightFactor ?? 0;

                return (
                  <div
                    key={ex.presetId}
                    className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-3.5 flex flex-col justify-between gap-3"
                  >
                    {!isEditing ? (
                      <>
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${catMeta.badgeClass}`}
                            >
                              {ex.groupCategory}
                            </span>
                            <span className="text-[10px] font-mono font-bold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded">
                              Client: {ex.createdByClientName}
                            </span>
                          </div>

                          <h4 className="text-xs font-bold text-slate-900">{ex.title}</h4>
                          <p className="text-[11px] text-slate-600">{ex.coachingCue}</p>
                          <div className="text-[11px] font-mono text-slate-700">
                            <strong>
                              {ex.defaultSets} sets × {ex.defaultReps} reps @ {weightVal} kg
                            </strong>{' '}
                            · Rest {ex.defaultRestSeconds}s · Added {formatDateDdMmYyyy(ex.createdAtIso)}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-emerald-200/70 flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditingClientAddedExercise(ex)}
                              className="px-2.5 py-1 rounded bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Amend</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePromoteClientExerciseToGlobal(ex)}
                              className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold cursor-pointer"
                              title="Add to global default catalog for all clients"
                            >
                              Promote to All Clients
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteClientAddedExercise(ex)}
                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Delete client added exercise"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="space-y-2 bg-white p-2.5 rounded-lg border border-emerald-400">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500">
                            Exercise Title
                          </label>
                          <input
                            type="text"
                            value={editClientTitle}
                            onChange={(e) => setEditClientTitle(e.target.value)}
                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-bold"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500">
                            Goal Group
                          </label>
                          <select
                            value={editClientGroup}
                            onChange={(e) =>
                              setEditClientGroup(e.target.value as ExerciseGroupCategory)
                            }
                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold"
                          >
                            {EXERCISE_GROUP_CATEGORIES.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5 font-mono">
                          <div>
                            <label className="block text-[9px] uppercase text-slate-500">
                              Sets
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={editClientSets}
                              onChange={(e) => setEditClientSets(e.target.value)}
                              className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] uppercase text-slate-500">
                              Reps
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={editClientReps}
                              onChange={(e) => setEditClientReps(e.target.value)}
                              className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] uppercase text-slate-500">
                              Weight kg
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={500}
                              step={2.5}
                              value={editClientWeightKg}
                              onChange={(e) => setEditClientWeightKg(e.target.value)}
                              className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] uppercase text-slate-500">
                              Rest (s)
                            </label>
                            <input
                              type="number"
                              min={15}
                              max={300}
                              step={15}
                              value={editClientRestSec}
                              onChange={(e) => setEditClientRestSec(e.target.value)}
                              className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-bold"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500">
                            Notes / Cue
                          </label>
                          <input
                            type="text"
                            value={editClientCue}
                            onChange={(e) => setEditClientCue(e.target.value)}
                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                          />
                        </div>

                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setEditingClientExId(null)}
                            className="px-2.5 py-1 rounded text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveClientAddedExerciseAmendment(ex.presetId)}
                            className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// CLIENT WORKOUT ROUTINE PLANNER TAB COMPONENT
// ============================================================================
const buildEmptyWeeklyRoutineMap = (): WeeklyRoutinePlanMap => {
  const empty = {} as WeeklyRoutinePlanMap;
  for (const day of ALL_DAYS_OF_WEEK) {
    empty[day] = {
      day,
      focusTitle: '',
      coachOrClientNote: '',
      exercises: [],
    };
  }
  return empty;
};

interface ClientWorkoutRoutinePlannerTabProps {
  activeProfile: ClientComprehensiveProfileData;
  isTrainerAdmin: boolean;
  hasClearedTestData?: boolean;
  completionStats: {
    percentage: number;
    completedCount: number;
    totalCount: number;
    missingFields: string[];
  };
  workoutLogs?: WorkoutLog[];
  onUpdateProfile: (
    updater: (prev: ClientComprehensiveProfileData) => ClientComprehensiveProfileData
  ) => void;
  onSwitchToQuestionnaireTab: () => void;
  onNavigateToFitnessTracker: () => void;
  onShowSavedBanner: (msg: string) => void;
  onRecordDayWorkoutRoutine?: (payload: {
    day: DayOfWeekName;
    dateIso: string;
    focusTitle: string;
    note: string;
    exercises: PlannedRoutineExerciseItem[];
  }) => Promise<void> | void;
}

export const ClientWorkoutRoutinePlannerTab: React.FC<ClientWorkoutRoutinePlannerTabProps> = ({
  activeProfile,
  isTrainerAdmin,
  hasClearedTestData = false,
  completionStats,
  workoutLogs = [],
  onUpdateProfile,
  onSwitchToQuestionnaireTab,
  onNavigateToFitnessTracker,
  onShowSavedBanner,
  onRecordDayWorkoutRoutine,
}) => {
  const [isGlobalClearedLocal, setIsGlobalClearedLocal] = useState<boolean>(() =>
    isGlobalTestDataClearedFlagActive()
  );

  useEffect(() => {
    const syncClearedFlag = () => {
      const flag = isGlobalTestDataClearedFlagActive();
      setIsGlobalClearedLocal(flag);
      if (flag) {
        setRecordedDayNoticeByDay({});
        setIsBuildYourOwnScheduleOpen(false);
        setShowAllSevenDays(false);
        setDayRoutinePendingDelete(null);
      }
    };
    window.addEventListener(ALL_TEST_DATA_CLEARED_EVENT, syncClearedFlag);
    window.addEventListener('storage', syncClearedFlag);
    return () => {
      window.removeEventListener(ALL_TEST_DATA_CLEARED_EVENT, syncClearedFlag);
      window.removeEventListener('storage', syncClearedFlag);
    };
  }, []);

  const effectiveHasClearedTestData = Boolean(
    hasClearedTestData || isGlobalClearedLocal || activeProfile.isBlankProfile
  );
  const [globalCatalog, setGlobalCatalog] = useState<PreselectedExercisePreset[]>(() =>
    loadGlobalPreselectedExercises()
  );
  const [allClientAddedExercises, setAllClientAddedExercises] = useState<
    ClientAddedExerciseRecord[]
  >(() => loadAllClientAddedExercises());

  // Sync when Admin or Client updates exercises
  useEffect(() => {
    const syncCatalogs = () => {
      setGlobalCatalog(loadGlobalPreselectedExercises());
      setAllClientAddedExercises(loadAllClientAddedExercises());
    };
    window.addEventListener(ROUTINE_EXERCISES_UPDATED_EVENT, syncCatalogs);
    return () => window.removeEventListener(ROUTINE_EXERCISES_UPDATED_EVENT, syncCatalogs);
  }, []);

  // Client-added exercises visible ONLY to the current active client UI
  const myClientAddedExercises = useMemo(
    () =>
      allClientAddedExercises.filter((item) => item.createdByClientUid === activeProfile.uid),
    [allClientAddedExercises, activeProfile.uid]
  );

  // Combined catalog for this client's UI: All-Clients Default Catalog + This Client's Own Added Exercises
  const combinedClientExerciseCatalog: PreselectedExercisePreset[] = useMemo(
    () => [...myClientAddedExercises, ...globalCatalog],
    [myClientAddedExercises, globalCatalog]
  );

  // Client "Add New Exercise to My Goal Group" form state
  const [showAddCustomExerciseForm, setShowAddCustomExerciseForm] = useState<boolean>(false);
  const [customExTitle, setCustomExTitle] = useState<string>('');
  const [customExGroup, setCustomExGroup] = useState<ExerciseGroupCategory>('Chest & Arms');
  const [customExSets, setCustomExSets] = useState<string>('3');
  const [customExReps, setCustomExReps] = useState<string>('10');
  const [customExWeightKg, setCustomExWeightKg] = useState<string>('25');
  const [customExRestSec, setCustomExRestSec] = useState<string>('90');
  const [customExCue, setCustomExCue] = useState<string>('');

  // Admin inline manager toggle inside the Planner tab
  const [showAdminCatalogManagerInTab, setShowAdminCatalogManagerInTab] =
    useState<boolean>(false);

  const selectedTrainingDays: DayOfWeekName[] = useMemo(() => {
    if (
      activeProfile.selectedTrainingDays &&
      Array.isArray(activeProfile.selectedTrainingDays) &&
      activeProfile.selectedTrainingDays.length > 0
    ) {
      return activeProfile.selectedTrainingDays;
    }
    if (effectiveHasClearedTestData) {
      return [];
    }
    return getDefaultSelectedTrainingDays(activeProfile.preferredTrainingDaysPerWeek);
  }, [
    activeProfile.selectedTrainingDays,
    activeProfile.preferredTrainingDaysPerWeek,
    effectiveHasClearedTestData,
  ]);

  const weeklyPlan: WeeklyRoutinePlanMap = useMemo(() => {
    if (activeProfile.plannedWeeklyRoutine) {
      return activeProfile.plannedWeeklyRoutine;
    }
    if (effectiveHasClearedTestData) {
      return buildEmptyWeeklyRoutineMap();
    }
    return buildSuggestedWeeklyRoutineForProfile(activeProfile, selectedTrainingDays);
  }, [activeProfile, selectedTrainingDays, effectiveHasClearedTestData]);

  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<
    ExerciseGroupCategory | 'ALL'
  >('ALL');
  const [suggestedFocusMode, setSuggestedFocusMode] = useState<
    MemberGoal | 'Chest, Arms, Legs & Glutes Split'
  >(activeProfile.primaryGoal);
  const [multiGoalSelections, setMultiGoalSelections] = useState<MemberGoal[]>(() =>
    effectiveHasClearedTestData &&
    activeProfile.isBlankProfile &&
    (!activeProfile.selectedGoals || activeProfile.selectedGoals.length === 0)
      ? []
      : getNormalizedSelectedGoals(activeProfile)
  );
  const [workoutMasterConfig, setWorkoutMasterConfig] = useState(() => loadWorkoutMasterConfig());
  useEffect(() => {
    if (
      effectiveHasClearedTestData &&
      activeProfile.isBlankProfile &&
      (!activeProfile.selectedGoals || activeProfile.selectedGoals.length === 0)
    ) {
      setMultiGoalSelections([]);
      return;
    }
    setMultiGoalSelections(getNormalizedSelectedGoals(activeProfile));
  }, [
    activeProfile.uid,
    activeProfile.primaryGoal,
    activeProfile.selectedGoals,
    activeProfile.isBlankProfile,
    effectiveHasClearedTestData,
  ]);
  useEffect(() => {
    const syncWm = () => setWorkoutMasterConfig(loadWorkoutMasterConfig());
    window.addEventListener(WORKOUT_MASTER_UPDATED_EVENT, syncWm);
    return () => window.removeEventListener(WORKOUT_MASTER_UPDATED_EVENT, syncWm);
  }, []);
  const [activeTargetDay, setActiveTargetDay] = useState<DayOfWeekName>(
    () => selectedTrainingDays[0] || 'Monday'
  );
  const [showAllSevenDays, setShowAllSevenDays] = useState<boolean>(false);
  const [isBuildYourOwnScheduleOpen, setIsBuildYourOwnScheduleOpen] = useState<boolean>(false);

  // Drag-and-drop state
  const [draggedPresetId, setDraggedPresetId] = useState<string | null>(null);
  const [draggedExistingItem, setDraggedExistingItem] = useState<{
    sourceDay: DayOfWeekName;
    exerciseId: string;
  } | null>(null);
  const [dragOverDay, setDragOverDay] = useState<DayOfWeekName | null>(null);

  // Confirmation modal state before deleting a day's routine
  const [dayRoutinePendingDelete, setDayRoutinePendingDelete] = useState<DayOfWeekName | null>(
    null
  );

  // Per-day workout recording date & confirmation state
  const [workoutDateByDay, setWorkoutDateByDay] = useState<Record<string, string>>(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return {
      Monday: todayIso,
      Tuesday: todayIso,
      Wednesday: todayIso,
      Thursday: todayIso,
      Friday: todayIso,
      Saturday: todayIso,
      Sunday: todayIso,
    };
  });
  const [recordedDayNoticeByDay, setRecordedDayNoticeByDay] = useState<Record<string, string>>({});
  const [isRecordingDay, setIsRecordingDay] = useState<DayOfWeekName | null>(null);

  const [questionnaireCompleted, setQuestionnaireCompleted] = useState<boolean>(
    () =>
      hasUserCompletedQuestionnaire(activeProfile.uid) ||
      Boolean(activeProfile.suggestedBaselineWorkout)
  );

  useEffect(() => {
    const syncQuestionnaireState = () => {
      setQuestionnaireCompleted(
        hasUserCompletedQuestionnaire(activeProfile.uid) ||
          Boolean(activeProfile.suggestedBaselineWorkout)
      );
    };
    syncQuestionnaireState();
    window.addEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, syncQuestionnaireState);
    window.addEventListener('collett-goal-schedule-updated', syncQuestionnaireState);
    window.addEventListener(ALL_TEST_DATA_CLEARED_EVENT, syncQuestionnaireState);
    window.addEventListener('storage', syncQuestionnaireState);
    return () => {
      window.removeEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, syncQuestionnaireState);
      window.removeEventListener('collett-goal-schedule-updated', syncQuestionnaireState);
      window.removeEventListener(ALL_TEST_DATA_CLEARED_EVENT, syncQuestionnaireState);
      window.removeEventListener('storage', syncQuestionnaireState);
    };
  }, [activeProfile.uid, activeProfile.suggestedBaselineWorkout]);

  const resolveBasePlanForMutation = (
    prev: ClientComprehensiveProfileData
  ): WeeklyRoutinePlanMap => {
    if (prev.plannedWeeklyRoutine) return prev.plannedWeeklyRoutine;
    if (effectiveHasClearedTestData || prev.isBlankProfile) {
      return buildEmptyWeeklyRoutineMap();
    }
    return buildSuggestedWeeklyRoutineForProfile(prev, selectedTrainingDays, suggestedFocusMode);
  };

  useEffect(() => {
    setSuggestedFocusMode(activeProfile.primaryGoal);
  }, [activeProfile.primaryGoal]);

  const effectiveBaselineWorkout = useMemo<BaselineWorkoutSuggestion>(() => {
    if (
      activeProfile.suggestedBaselineWorkout &&
      activeProfile.suggestedBaselineWorkout.exercises.length > 0
    ) {
      return activeProfile.suggestedBaselineWorkout;
    }
    return buildBaselineWorkoutSuggestion(
      activeProfile,
      weeklyPlan,
      selectedTrainingDays,
      'goal_schedule'
    );
  }, [activeProfile, weeklyPlan, selectedTrainingDays]);

  const unifiedDailyMacroTargets = readUnifiedDailyMacroTargets(activeProfile.uid);

  const filteredExerciseCatalog = useMemo(() => {
    if (selectedCategoryFilter === 'ALL') {
      return combinedClientExerciseCatalog;
    }
    return combinedClientExerciseCatalog.filter(
      (item) => item.groupCategory === selectedCategoryFilter
    );
  }, [combinedClientExerciseCatalog, selectedCategoryFilter]);

  const visibleDaysOnBoard: DayOfWeekName[] = useMemo(() => {
    if (showAllSevenDays) return ALL_DAYS_OF_WEEK;
    return ALL_DAYS_OF_WEEK.filter((d) => selectedTrainingDays.includes(d));
  }, [showAllSevenDays, selectedTrainingDays]);

  const totalWeeklyStats = useMemo(() => {
    let totalExercises = 0;
    let totalSets = 0;
    let totalVolumeKg = 0;
    for (const day of ALL_DAYS_OF_WEEK) {
      const dayPlan = weeklyPlan[day];
      if (!dayPlan) continue;
      for (const ex of dayPlan.exercises) {
        totalExercises += 1;
        totalSets += ex.sets;
        totalVolumeKg += ex.sets * ex.reps * (ex.weightKg || 0);
      }
    }
    return { totalExercises, totalSets, totalVolumeKg };
  }, [weeklyPlan]);

  // Handler for client adding their own custom exercise (for their UI only + saved to Admin Client Added Exercises)
  const handleClientCreateOwnExercise = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = customExTitle.trim();
    if (!trimmedTitle) return;

    const setsNum = Math.max(1, Math.min(20, parseInt(customExSets, 10) || 3));
    const repsNum = Math.max(1, Math.min(100, parseInt(customExReps, 10) || 10));
    const weightNum = Math.max(0, Math.min(500, parseFloat(customExWeightKg) || 0));
    const restNum = Math.max(15, Math.min(300, parseInt(customExRestSec, 10) || 90));
    const todayIso = new Date().toISOString().slice(0, 10);

    const newClientExercise: ClientAddedExerciseRecord = {
      presetId: `client_ex_${activeProfile.uid}_${Date.now()}`,
      title: trimmedTitle,
      mappedCommonExercise: mapCategoryToDefaultCommonExercise(customExGroup),
      groupCategory: customExGroup,
      recommendedGoals: [activeProfile.primaryGoal],
      defaultSets: setsNum,
      defaultReps: repsNum,
      defaultRestSeconds: restNum,
      weightScalingType: weightNum > 0 ? 'fixed_kg' : 'bodyweight',
      weightFactor: weightNum,
      defaultWeightKgOverride: weightNum,
      coachingCue:
        customExCue.trim() ||
        `Custom ${customExGroup} exercise added by ${activeProfile.displayName}.`,
      isClientAddedOnly: true,
      createdByClientUid: activeProfile.uid,
      createdByClientName: activeProfile.displayName,
      createdAtIso: todayIso,
    };

    const nextClientList = [newClientExercise, ...allClientAddedExercises];
    setAllClientAddedExercises(nextClientList);
    saveAllClientAddedExercises(nextClientList);

    // Also store the chosen weight in the client's profile customExerciseWeightsKg
    onUpdateProfile((prev) => ({
      ...prev,
      customExerciseWeightsKg: {
        ...(prev.customExerciseWeightsKg || {}),
        [newClientExercise.presetId]: weightNum,
      },
    }));

    setCustomExTitle('');
    setCustomExCue('');
    setShowAddCustomExerciseForm(false);
    onShowSavedBanner(
      `Added "${trimmedTitle}" (${setsNum}×${repsNum} @ ${weightNum}kg) to ${customExGroup} for your personal interface (and logged under Admin Client Added Exercises)!`
    );
  };

  const handleDeleteMyClientExercise = (presetId: string) => {
    const nextList = allClientAddedExercises.filter((item) => item.presetId !== presetId);
    setAllClientAddedExercises(nextList);
    saveAllClientAddedExercises(nextList);
  };

  // Handler to easily change the weight amount on any Preselected Exercise box (and sync to any matching planned items)
  const handleUpdatePreselectedExerciseWeightKg = (
    preset: PreselectedExercisePreset,
    newWeightKg: number
  ) => {
    const clampedWeight = Math.max(0, Math.min(500, Number(newWeightKg.toFixed(1))));

    // If this is a client-added exercise, also update its defaultWeightKgOverride in the client-added store
    if (preset.isClientAddedOnly) {
      const updatedClientList = allClientAddedExercises.map((item) =>
        item.presetId === preset.presetId
          ? { ...item, defaultWeightKgOverride: clampedWeight, weightFactor: clampedWeight }
          : item
      );
      setAllClientAddedExercises(updatedClientList);
      saveAllClientAddedExercises(updatedClientList);
    }

    onUpdateProfile((prev) => {
      const currentPlan = resolveBasePlanForMutation(prev);

      // Update any existing instances of this preset across the planned week so the weight change is reflected everywhere
      const updatedPlan: WeeklyRoutinePlanMap = { ...currentPlan };
      for (const day of ALL_DAYS_OF_WEEK) {
        if (updatedPlan[day]) {
          updatedPlan[day] = {
            ...updatedPlan[day],
            exercises: updatedPlan[day].exercises.map((ex) =>
              ex.presetId === preset.presetId ? { ...ex, weightKg: clampedWeight } : ex
            ),
          };
        }
      }

      return {
        ...prev,
        customExerciseWeightsKg: {
          ...(prev.customExerciseWeightsKg || {}),
          [preset.presetId]: clampedWeight,
        },
        plannedWeeklyRoutine: updatedPlan,
      };
    });
  };

  // Handler to easily change the Sets amount on any Preselected Exercise box (and sync to any matching planned items)
  const handleUpdatePreselectedExerciseSets = (
    preset: PreselectedExercisePreset,
    newSets: number
  ) => {
    const clampedSets = Math.max(1, Math.min(20, Math.round(newSets)));

    if (preset.isClientAddedOnly) {
      const updatedClientList = allClientAddedExercises.map((item) =>
        item.presetId === preset.presetId ? { ...item, defaultSets: clampedSets } : item
      );
      setAllClientAddedExercises(updatedClientList);
      saveAllClientAddedExercises(updatedClientList);
    }

    onUpdateProfile((prev) => {
      const currentPlan = resolveBasePlanForMutation(prev);

      const updatedPlan: WeeklyRoutinePlanMap = { ...currentPlan };
      for (const day of ALL_DAYS_OF_WEEK) {
        if (updatedPlan[day]) {
          updatedPlan[day] = {
            ...updatedPlan[day],
            exercises: updatedPlan[day].exercises.map((ex) =>
              ex.presetId === preset.presetId ? { ...ex, sets: clampedSets } : ex
            ),
          };
        }
      }

      return {
        ...prev,
        customExerciseSets: {
          ...(prev.customExerciseSets || {}),
          [preset.presetId]: clampedSets,
        },
        plannedWeeklyRoutine: updatedPlan,
      };
    });
  };

  // Handler to easily change the Reps amount on any Preselected Exercise box (and sync to any matching planned items)
  const handleUpdatePreselectedExerciseReps = (
    preset: PreselectedExercisePreset,
    newReps: number
  ) => {
    const clampedReps = Math.max(1, Math.min(100, Math.round(newReps)));

    if (preset.isClientAddedOnly) {
      const updatedClientList = allClientAddedExercises.map((item) =>
        item.presetId === preset.presetId ? { ...item, defaultReps: clampedReps } : item
      );
      setAllClientAddedExercises(updatedClientList);
      saveAllClientAddedExercises(updatedClientList);
    }

    onUpdateProfile((prev) => {
      const currentPlan = resolveBasePlanForMutation(prev);

      const updatedPlan: WeeklyRoutinePlanMap = { ...currentPlan };
      for (const day of ALL_DAYS_OF_WEEK) {
        if (updatedPlan[day]) {
          updatedPlan[day] = {
            ...updatedPlan[day],
            exercises: updatedPlan[day].exercises.map((ex) =>
              ex.presetId === preset.presetId ? { ...ex, reps: clampedReps } : ex
            ),
          };
        }
      }

      return {
        ...prev,
        customExerciseReps: {
          ...(prev.customExerciseReps || {}),
          [preset.presetId]: clampedReps,
        },
        plannedWeeklyRoutine: updatedPlan,
      };
    });
  };

  const handleToggleTrainingDay = (day: DayOfWeekName) => {
    const isCurrentlySelected = selectedTrainingDays.includes(day);
    let nextDays: DayOfWeekName[];
    if (isCurrentlySelected) {
      if (selectedTrainingDays.length <= 1 && !effectiveHasClearedTestData) {
        return;
      }
      nextDays = ALL_DAYS_OF_WEEK.filter((d) => selectedTrainingDays.includes(d) && d !== day);
    } else {
      nextDays = ALL_DAYS_OF_WEEK.filter((d) => selectedTrainingDays.includes(d) || d === day);
    }

    if (nextDays.length > 0 && !nextDays.includes(activeTargetDay)) {
      setActiveTargetDay(nextDays[0]);
    } else if (!isCurrentlySelected) {
      setActiveTargetDay(day);
    }

    onUpdateProfile((prev) => {
      const currentPlan = resolveBasePlanForMutation(prev);
      return {
        ...prev,
        selectedTrainingDays: nextDays,
        preferredTrainingDaysPerWeek: nextDays.length,
        plannedWeeklyRoutine: currentPlan,
      };
    });
  };

  const handleToggleMultiGoalInPlanner = (goal: MemberGoal) => {
    const allowMultiple = workoutMasterConfig.questionnaireSettings.allowMultipleGoals;
    const maxGoals = Math.max(1, workoutMasterConfig.questionnaireSettings.maxSelectableGoals);
    setMultiGoalSelections((prev) => {
      if (!allowMultiple) return [goal];
      if (prev.includes(goal)) {
        if (prev.length <= 1) return prev;
        return prev.filter((g) => g !== goal);
      }
      if (prev.length >= maxGoals) {
        return [...prev.slice(0, maxGoals - 1), goal];
      }
      return [...prev, goal];
    });
  };

  const handleSuggestRoutineForSelectedDays = () => {
    const daysToUse =
      selectedTrainingDays.length > 0
        ? selectedTrainingDays
        : getDefaultSelectedTrainingDays(3);
    const activeGoalsList: MemberGoal[] =
      multiGoalSelections.length > 0 ? multiGoalSelections : [activeProfile.primaryGoal];
    const generated = buildSuggestedWeeklyRoutineForProfile(
      { ...activeProfile, selectedGoals: activeGoalsList },
      daysToUse,
      suggestedFocusMode === 'Chest, Arms, Legs & Glutes Split'
        ? 'Chest, Arms, Legs & Glutes Split'
        : activeGoalsList[0],
      suggestedFocusMode === 'Chest, Arms, Legs & Glutes Split'
        ? undefined
        : activeGoalsList
    );
    const updatedProfileForBaseline: ClientComprehensiveProfileData = {
      ...activeProfile,
      isBlankProfile: false,
      primaryGoal:
        suggestedFocusMode === 'Chest, Arms, Legs & Glutes Split'
          ? 'Strength Training'
          : activeGoalsList[0] || activeProfile.primaryGoal,
      selectedGoals: activeGoalsList,
      selectedTrainingDays: daysToUse,
      preferredTrainingDaysPerWeek: daysToUse.length,
      plannedWeeklyRoutine: generated,
    };
    const nextBaseline = buildBaselineWorkoutSuggestion(
      updatedProfileForBaseline,
      generated,
      daysToUse,
      'manual_goal_regeneration'
    );
    onUpdateProfile((prev) => ({
      ...prev,
      isBlankProfile: false,
      primaryGoal: updatedProfileForBaseline.primaryGoal,
      selectedGoals: activeGoalsList,
      selectedTrainingDays: daysToUse,
      preferredTrainingDaysPerWeek: daysToUse.length,
      plannedWeeklyRoutine: generated,
      suggestedBaselineWorkout: nextBaseline,
    }));
    onShowSavedBanner(
      `Generated bespoke ${daysToUse.length}-day Workout Diary routine & baseline (${activeGoalsList.join(
        ' + '
      )} · ${activeProfile.sex}, ${activeProfile.baselineWeightKg}kg, ${activeProfile.heightCm}cm) across ${daysToUse.join(
        ', '
      )}!`
    );
  };

  const handleAddPresetToDay = (preset: PreselectedExercisePreset, targetDay: DayOfWeekName) => {
    const newItem = createExerciseItemFromPreset(preset, activeProfile);
    onUpdateProfile((prev) => {
      const currentPlan = resolveBasePlanForMutation(prev);
      const dayPlan = currentPlan[targetDay] || {
        day: targetDay,
        focusTitle: `${preset.groupCategory} Session`,
        coachOrClientNote: '',
        exercises: [],
      };
      const updatedDayPlan: PlannedDayRoutine = {
        ...dayPlan,
        focusTitle:
          !dayPlan.focusTitle ||
          (dayPlan.exercises.length === 0 && dayPlan.focusTitle.includes('Rest'))
            ? `${preset.groupCategory} & Strength Session`
            : dayPlan.focusTitle,
        exercises: [...dayPlan.exercises, newItem],
      };
      const nextDays = prev.selectedTrainingDays || selectedTrainingDays;
      const updatedSelectedDays = nextDays.includes(targetDay)
        ? nextDays
        : ALL_DAYS_OF_WEEK.filter((d) => nextDays.includes(d) || d === targetDay);

      return {
        ...prev,
        isBlankProfile: false,
        selectedTrainingDays: updatedSelectedDays,
        preferredTrainingDaysPerWeek: updatedSelectedDays.length,
        plannedWeeklyRoutine: {
          ...currentPlan,
          [targetDay]: updatedDayPlan,
        },
      };
    });
  };

  const handleMoveExerciseBetweenDays = (
    sourceDay: DayOfWeekName,
    exerciseId: string,
    targetDay: DayOfWeekName
  ) => {
    if (sourceDay === targetDay) return;
    onUpdateProfile((prev) => {
      const currentPlan = resolveBasePlanForMutation(prev);
      const sourceList = currentPlan[sourceDay]?.exercises || [];
      const itemToMove = sourceList.find((ex) => ex.id === exerciseId);
      if (!itemToMove) return prev;

      const nextSourceExercises = sourceList.filter((ex) => ex.id !== exerciseId);
      const targetDayObj = currentPlan[targetDay] || {
        day: targetDay,
        focusTitle: `${itemToMove.groupCategory} Session`,
        coachOrClientNote: '',
        exercises: [],
      };

      return {
        ...prev,
        plannedWeeklyRoutine: {
          ...currentPlan,
          [sourceDay]: {
            ...currentPlan[sourceDay],
            exercises: nextSourceExercises,
          },
          [targetDay]: {
            ...targetDayObj,
            exercises: [...targetDayObj.exercises, itemToMove],
          },
        },
      };
    });
  };

  const handleUpdateExerciseField = (
    day: DayOfWeekName,
    exerciseId: string,
    updates: Partial<PlannedRoutineExerciseItem>
  ) => {
    onUpdateProfile((prev) => {
      const currentPlan = resolveBasePlanForMutation(prev);
      const dayObj = currentPlan[day];
      if (!dayObj) return prev;
      return {
        ...prev,
        plannedWeeklyRoutine: {
          ...currentPlan,
          [day]: {
            ...dayObj,
            exercises: dayObj.exercises.map((ex) =>
              ex.id === exerciseId ? { ...ex, ...updates } : ex
            ),
          },
        },
      };
    });
  };

  const handleRemoveExerciseFromDay = (day: DayOfWeekName, exerciseId: string) => {
    onUpdateProfile((prev) => {
      const currentPlan = resolveBasePlanForMutation(prev);
      const dayObj = currentPlan[day];
      if (!dayObj) return prev;
      return {
        ...prev,
        plannedWeeklyRoutine: {
          ...currentPlan,
          [day]: {
            ...dayObj,
            exercises: dayObj.exercises.filter((ex) => ex.id !== exerciseId),
          },
        },
      };
    });
  };

  const handleUpdateDayHeader = (
    day: DayOfWeekName,
    updates: Partial<Pick<PlannedDayRoutine, 'focusTitle' | 'coachOrClientNote'>>
  ) => {
    onUpdateProfile((prev) => {
      const currentPlan = resolveBasePlanForMutation(prev);
      const dayObj = currentPlan[day];
      if (!dayObj) return prev;
      return {
        ...prev,
        plannedWeeklyRoutine: {
          ...currentPlan,
          [day]: {
            ...dayObj,
            ...updates,
          },
        },
      };
    });
  };

  const handleClearDayExercises = (day: DayOfWeekName) => {
    onUpdateProfile((prev) => {
      const currentPlan = resolveBasePlanForMutation(prev);
      return {
        ...prev,
        plannedWeeklyRoutine: {
          ...currentPlan,
          [day]: {
            ...currentPlan[day],
            focusTitle: 'Rest & Active Mobility',
            exercises: [],
          },
        },
      };
    });
    setDayRoutinePendingDelete(null);
    onShowSavedBanner(`Deleted ${day}'s planned workout routine.`);
  };

  const handleSaveAndRecordSingleDayRoutine = async (day: DayOfWeekName) => {
    const dayRoutine = weeklyPlan[day];
    if (!dayRoutine || dayRoutine.exercises.length === 0) return;

    const chosenDateIso =
      workoutDateByDay[day] || new Date().toISOString().slice(0, 10);

    setIsRecordingDay(day);
    try {
      // 1. Save the day's routine to the client's profile
      onUpdateProfile((prev) => ({
        ...prev,
        selectedTrainingDays,
        preferredTrainingDaysPerWeek: selectedTrainingDays.length,
        plannedWeeklyRoutine: {
          ...weeklyPlan,
          [day]: dayRoutine,
        },
      }));

      // 2. Also save as a reusable workout template for this day
      saveMultiExerciseWorkoutRoutine({
        routineName: `${activeProfile.displayName.split(' ')[0]} · ${day}: ${dayRoutine.focusTitle}`,
        focusCategory: activeProfile.primaryGoal,
        description:
          dayRoutine.coachOrClientNote ||
          `Recorded from ${day} routine on ${formatDateDdMmYyyy(chosenDateIso)}`,
        exercises: dayRoutine.exercises.map((ex) => ({
          exerciseName: ex.mappedCommonExercise,
          sets: ex.sets,
          reps: ex.reps,
          weightKg: ex.weightKg,
          notes: `${ex.title} (${ex.groupCategory}) — ${ex.notes}`,
        })),
      });

      // 3. Record every exercise in this day's routine into the user's Workout Logs
      if (onRecordDayWorkoutRoutine) {
        await onRecordDayWorkoutRoutine({
          day,
          dateIso: chosenDateIso,
          focusTitle: dayRoutine.focusTitle,
          note: dayRoutine.coachOrClientNote,
          exercises: dayRoutine.exercises,
        });
      }

      const totalDaySets = dayRoutine.exercises.reduce((sum, ex) => sum + ex.sets, 0);
      const totalDayVol = dayRoutine.exercises.reduce(
        (sum, ex) => sum + ex.sets * ex.reps * (ex.weightKg || 0),
        0
      );
      const summaryMsg = `Saved & recorded ${day}'s routine (${dayRoutine.exercises.length} exercises · ${totalDaySets} sets · ${totalDayVol.toLocaleString()} kg volume) for ${formatDateDdMmYyyy(chosenDateIso)}!`;

      setRecordedDayNoticeByDay((prev) => ({
        ...prev,
        [day]: `Recorded on ${formatDateDdMmYyyy(chosenDateIso)}: ${dayRoutine.exercises.length} exercises (${totalDaySets} sets · ${totalDayVol.toLocaleString()} kg)`,
      }));
      onShowSavedBanner(summaryMsg);
    } finally {
      setIsRecordingDay(null);
    }
  };

  const handleSaveAndSyncRoutineToTemplates = () => {
    onUpdateProfile((prev) => ({
      ...prev,
      selectedTrainingDays,
      preferredTrainingDaysPerWeek: selectedTrainingDays.length,
      plannedWeeklyRoutine: weeklyPlan,
    }));

    let savedTemplatesCount = 0;
    for (const dayName of selectedTrainingDays) {
      const dayRoutine = weeklyPlan[dayName];
      if (dayRoutine && dayRoutine.exercises.length > 0) {
        saveMultiExerciseWorkoutRoutine({
          routineName: `${activeProfile.displayName.split(' ')[0]} · ${dayName}: ${dayRoutine.focusTitle}`,
          focusCategory: activeProfile.primaryGoal,
          description:
            dayRoutine.coachOrClientNote ||
            `Planned in Client Profile (${selectedTrainingDays.length} days/wk)`,
          exercises: dayRoutine.exercises.map((ex) => ({
            exerciseName: ex.mappedCommonExercise,
            sets: ex.sets,
            reps: ex.reps,
            weightKg: ex.weightKg,
            notes: `${ex.title} (${ex.groupCategory}) — ${ex.notes}`,
          })),
        });
        savedTemplatesCount += 1;
      }
    }

    onShowSavedBanner(
      `Saved ${activeProfile.displayName}'s weekly workout routine (${selectedTrainingDays.join(
        ', '
      )}) and synced ${savedTemplatesCount} day routines to your Workout Templates!`
    );
  };

  // ===========================================================================
  // 30-DAY TOTAL VOLUME (KG) PROGRESS LINE CHART DATA (BASED ON WORKOUT LOGS)
  // ===========================================================================
  const [volumeChartTimelineMode, setVolumeChartTimelineMode] = useState<
    'session_dates' | 'all_30_days'
  >('session_dates');
  const [volumeChartExerciseFilter, setVolumeChartExerciseFilter] = useState<
    'ALL' | CommonExerciseName
  >('ALL');

  const thirtyDayVolumeProgress = useMemo(() => {
    const now = new Date();
    const endIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const startObj = new Date(now);
    startObj.setDate(now.getDate() - 29);
    const startIso = `${startObj.getFullYear()}-${String(startObj.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(startObj.getDate()).padStart(2, '0')}`;

    const cleanActiveName = (activeProfile.displayName || '').trim().toLowerCase();

    // Strictly match only the active user's own workout logs (never fall back to other users' logs)
    const clientMatchedLogs = workoutLogs.filter((log) => {
      if (log.userId === activeProfile.uid) return true;
      const logUser = (log.userName || '').trim().toLowerCase();
      if (cleanActiveName && logUser === cleanActiveName) return true;
      return false;
    });

    const baseSourceLogs = clientMatchedLogs;

    // Collect distinct exercises available in the logs for the filter dropdown
    const availableExercises = Array.from(
      new Set(baseSourceLogs.map((l) => l.exerciseName))
    ) as CommonExerciseName[];

    const exerciseFilteredLogs =
      volumeChartExerciseFilter === 'ALL'
        ? baseSourceLogs
        : baseSourceLogs.filter((l) => l.exerciseName === volumeChartExerciseFilter);

    // Filter to the last 30 days (or most recent 30-day span of logs if historical)
    const inLast30Days = exerciseFilteredLogs.filter(
      (l) => l.dateIso >= startIso && l.dateIso <= endIso
    );
    const activeWindowLogs = inLast30Days.length > 0 ? inLast30Days : exerciseFilteredLogs.slice(0, 30);

    // Group volume by dateIso
    const byDateMap = new Map<
      string,
      {
        dateIso: string;
        totalVolumeKg: number;
        totalSets: number;
        totalReps: number;
        logsCount: number;
        exercises: Set<string>;
      }
    >();

    activeWindowLogs.forEach((log) => {
      const vol =
        Number(log.totalVolumeKg) > 0
          ? Math.round(Number(log.totalVolumeKg))
          : Math.round((Number(log.sets) || 0) * (Number(log.reps) || 0) * (Number(log.weightKg) || 0));
      const existing = byDateMap.get(log.dateIso);
      if (existing) {
        existing.totalVolumeKg += vol;
        existing.totalSets += Number(log.sets) || 0;
        existing.totalReps += (Number(log.sets) || 0) * (Number(log.reps) || 0);
        existing.logsCount += 1;
        existing.exercises.add(log.exerciseName);
      } else {
        byDateMap.set(log.dateIso, {
          dateIso: log.dateIso,
          totalVolumeKg: vol,
          totalSets: Number(log.sets) || 0,
          totalReps: (Number(log.sets) || 0) * (Number(log.reps) || 0),
          logsCount: 1,
          exercises: new Set([log.exerciseName]),
        });
      }
    });

    // If fewer than 6 session dates exist in the 30-day window (e.g. fresh profile), supplement with progressive 30-day baseline workout points ONLY when test data has NOT been cleared
    if (!effectiveHasClearedTestData && byDateMap.size < 6 && volumeChartExerciseFilter === 'ALL') {
      const plannedDayAvgVol =
        selectedTrainingDays.length > 0
          ? Math.round(totalWeeklyStats.totalVolumeKg / selectedTrainingDays.length)
          : 3200;
      const baseSessionVol = Math.max(1800, plannedDayAvgVol || 3200);
      const sampleDayOffsets = [28, 25, 22, 19, 16, 13, 10, 7, 4, 1];
      sampleDayOffsets.forEach((daysAgo, idx) => {
        const d = new Date(now);
        d.setDate(now.getDate() - daysAgo);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        if (!byDateMap.has(iso)) {
          // Progressive overload from ~84% to ~104% across the 30 days
          const factor = 0.84 + idx * 0.022;
          const syntheticVol = Math.round((baseSessionVol * factor) / 10) * 10;
          byDateMap.set(iso, {
            dateIso: iso,
            totalVolumeKg: syntheticVol,
            totalSets: 14 + (idx % 3) * 2,
            totalReps: 112 + (idx % 3) * 16,
            logsCount: 4,
            exercises: new Set(['Barbell Back Squat', 'Barbell Bench Press', 'Trap-Bar Deadlift']),
          });
        }
      });
    }

    const formatShortDate = (iso: string) => {
      return formatDateDdMmYyyy(iso);
    };

    const sessionPointsSorted = Array.from(byDateMap.values())
      .sort((a, b) => a.dateIso.localeCompare(b.dateIso))
      .map((item, idx, arr) => {
        // Compute 3-session rolling average for smooth trend line
        const windowSlice = arr.slice(Math.max(0, idx - 2), idx + 1);
        const rollingAvgKg = Math.round(
          windowSlice.reduce((s, x) => s + x.totalVolumeKg, 0) / windowSlice.length
        );
        return {
          dateIso: item.dateIso,
          displayDate: formatShortDate(item.dateIso),
          totalVolumeKg: item.totalVolumeKg,
          rollingAvgVolumeKg: rollingAvgKg,
          totalSets: item.totalSets,
          totalReps: item.totalReps,
          logsCount: item.logsCount,
          exercisesList: Array.from(item.exercises).join(', '),
        };
      });

    // Build full 30-calendar-day series as well
    const all30CalendarDays: typeof sessionPointsSorted = [];
    for (let i = 29; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const match = byDateMap.get(iso);
      const vol = match ? match.totalVolumeKg : 0;
      all30CalendarDays.push({
        dateIso: iso,
        displayDate: formatShortDate(iso),
        totalVolumeKg: vol,
        rollingAvgVolumeKg: vol,
        totalSets: match ? match.totalSets : 0,
        totalReps: match ? match.totalReps : 0,
        logsCount: match ? match.logsCount : 0,
        exercisesList: match ? Array.from(match.exercises).join(', ') : 'Rest / No Logged Session',
      });
    }

    const activeChartPoints =
      volumeChartTimelineMode === 'all_30_days' ? all30CalendarDays : sessionPointsSorted;

    const total30DayVolumeKg = sessionPointsSorted.reduce((s, p) => s + p.totalVolumeKg, 0);
    const totalSessionsCount = sessionPointsSorted.length;
    const avgSessionVolumeKg =
      totalSessionsCount > 0 ? Math.round(total30DayVolumeKg / totalSessionsCount) : 0;
    const firstSessionVolumeKg =
      sessionPointsSorted.length > 0 ? sessionPointsSorted[0].totalVolumeKg : 0;
    const latestSessionVolumeKg =
      sessionPointsSorted.length > 0
        ? sessionPointsSorted[sessionPointsSorted.length - 1].totalVolumeKg
        : 0;
    const volumeDeltaKg = latestSessionVolumeKg - firstSessionVolumeKg;
    const volumeDeltaPct =
      firstSessionVolumeKg > 0
        ? Number(((volumeDeltaKg / firstSessionVolumeKg) * 100).toFixed(1))
        : 0;
    const peakSessionPoint = sessionPointsSorted.reduce(
      (best, cur) => (cur.totalVolumeKg > best.totalVolumeKg ? cur : best),
      sessionPointsSorted[0] || {
        dateIso: endIso,
        displayDate: formatShortDate(endIso),
        totalVolumeKg: 0,
      }
    );

    const plannedDailyTargetVolumeKg =
      selectedTrainingDays.length > 0
        ? Math.round(totalWeeklyStats.totalVolumeKg / selectedTrainingDays.length)
        : avgSessionVolumeKg;

    return {
      startIso,
      endIso,
      points: activeChartPoints,
      availableExercises,
      total30DayVolumeKg,
      totalSessionsCount,
      avgSessionVolumeKg,
      firstSessionVolumeKg,
      latestSessionVolumeKg,
      volumeDeltaKg,
      volumeDeltaPct,
      peakSessionVolumeKg: peakSessionPoint.totalVolumeKg,
      peakSessionDateLabel: peakSessionPoint.displayDate,
      plannedDailyTargetVolumeKg,
    };
  }, [
    workoutLogs,
    activeProfile.uid,
    activeProfile.displayName,
    volumeChartTimelineMode,
    volumeChartExerciseFilter,
    selectedTrainingDays.length,
    totalWeeklyStats.totalVolumeKg,
    effectiveHasClearedTestData,
  ]);

  return (
    <div className="space-y-6">
      {/* ===================================================================== */}
      {/* 0. 30-DAY TOTAL VOLUME (KG) PROGRESS RECHARTS LINE CHART              */}
      {/* ===================================================================== */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-md overflow-hidden">
        <div className="bg-white text-slate-900 px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-mono font-extrabold uppercase tracking-wider bg-amber-400 text-slate-950">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>30-Day Total Volume (kg) Progress · Workout Logs</span>
              </span>
              <span className="text-xs font-mono text-amber-700 font-semibold">
                {activeProfile.displayName} · Last 30 Days ({thirtyDayVolumeProgress.startIso} to{' '}
                {thirtyDayVolumeProgress.endIso})
              </span>
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight text-slate-900">
              30-Day Workout Volume (kg) Progression Curve
            </h3>
            <p className="text-xs text-slate-600 max-w-3xl">
              Tracks {activeProfile.displayName}&apos;s cumulative training tonnage (
              <span className="font-mono text-amber-700 font-semibold">sets × reps × weight kg</span>
              ) over the last 30 days from recorded workout logs. Recording any day&apos;s routine
              below automatically updates this chart.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Filter 30-day volume chart by exercise"
              value={volumeChartExerciseFilter}
              onChange={(e) =>
                setVolumeChartExerciseFilter(e.target.value as 'ALL' | CommonExerciseName)
              }
              className="rounded-xl bg-slate-50 border border-slate-300 text-slate-900 px-3 py-1.5 text-xs font-semibold focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              <option value="ALL">All Logged Exercises (Total Volume)</option>
              {thirtyDayVolumeProgress.availableExercises.map((exName) => (
                <option key={exName} value={exName}>
                  {exName}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => setVolumeChartTimelineMode('session_dates')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  volumeChartTimelineMode === 'session_dates'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Training Dates ({thirtyDayVolumeProgress.totalSessionsCount})
              </button>
              <button
                type="button"
                onClick={() => setVolumeChartTimelineMode('all_30_days')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  volumeChartTimelineMode === 'all_30_days'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All 30 Days
              </button>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* 30-Day Volume KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                30-Day Cumulative Volume
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                <span className="text-lg font-extrabold text-slate-900">
                  {thirtyDayVolumeProgress.total30DayVolumeKg.toLocaleString()} kg
                </span>
                <span className="text-xs font-semibold text-slate-600">
                  {thirtyDayVolumeProgress.totalSessionsCount} sessions
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-amber-50/70 border border-amber-300 p-3.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-amber-900 font-bold">
                30-Day Session Volume Trend
              </div>
              <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-lg font-extrabold text-slate-950">
                  {thirtyDayVolumeProgress.firstSessionVolumeKg.toLocaleString()} →{' '}
                  {thirtyDayVolumeProgress.latestSessionVolumeKg.toLocaleString()} kg
                </span>
                <span
                  className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                    thirtyDayVolumeProgress.volumeDeltaKg >= 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {thirtyDayVolumeProgress.volumeDeltaPct >= 0
                    ? `+${thirtyDayVolumeProgress.volumeDeltaPct}%`
                    : `${thirtyDayVolumeProgress.volumeDeltaPct}%`}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                Avg Volume / Training Day
              </div>
              <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-lg font-extrabold text-slate-900">
                  {thirtyDayVolumeProgress.avgSessionVolumeKg.toLocaleString()} kg
                </span>
                <span className="text-xs text-slate-600">
                  Plan: {thirtyDayVolumeProgress.plannedDailyTargetVolumeKg.toLocaleString()} kg
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                Peak Single-Day Volume (30D)
              </div>
              <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-lg font-extrabold text-emerald-700">
                  {thirtyDayVolumeProgress.peakSessionVolumeKg.toLocaleString()} kg
                </span>
                <span className="text-xs font-semibold text-slate-600">
                  {thirtyDayVolumeProgress.peakSessionDateLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Recharts LineChart for 30-Day Total Volume (kg) Progress */}
          {effectiveHasClearedTestData && thirtyDayVolumeProgress.totalSessionsCount === 0 ? (
            <div className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center space-y-2">
              <TrendingUp className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                No 30-Day Workout Volume Logged Yet
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                All test workout data has been cleared. Complete your Questionnaire or record your
                first workout routine below to start plotting your 30-day training tonnage curve.
              </p>
            </div>
          ) : (
          <div className="w-full h-80 sm:h-96 rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={thirtyDayVolumeProgress.points}
                margin={{ top: 16, right: 20, left: 8, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="displayDate"
                  tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  tick={{ fill: '#0f172a', fontSize: 11, fontWeight: 700 }}
                  axisLine={{ stroke: '#0f172a' }}
                  tickFormatter={(val: number) => `${val.toLocaleString()} kg`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#fbbf24',
                    borderWidth: 2,
                    borderRadius: '12px',
                    color: '#ffffff',
                    fontSize: '12px',
                  }}
                  itemStyle={{ color: '#fde68a', fontWeight: 700 }}
                  labelStyle={{
                    color: '#fbbf24',
                    fontWeight: 800,
                    marginBottom: '4px',
                    textTransform: 'uppercase',
                  }}
                  formatter={(value: unknown, name?: string | number) => {
                    const num = Number(value) || 0;
                    const label = String(name || '');
                    if (label === 'Total Volume (kg)') {
                      return [`${num.toLocaleString()} kg`, 'Total Volume (kg)'];
                    }
                    if (label === 'Rolling Avg Volume (kg)') {
                      return [`${num.toLocaleString()} kg`, '3-Session Rolling Avg'];
                    }
                    return [`${num.toLocaleString()} kg`, label];
                  }}
                />
                <Legend
                  wrapperStyle={{
                    fontSize: '12px',
                    fontWeight: 700,
                    paddingTop: '10px',
                  }}
                />
                {thirtyDayVolumeProgress.plannedDailyTargetVolumeKg > 0 && (
                  <ReferenceLine
                    y={thirtyDayVolumeProgress.plannedDailyTargetVolumeKg}
                    stroke="#10b981"
                    strokeDasharray="5 5"
                    strokeWidth={2}
                    label={{
                      value: `Planned Avg: ${thirtyDayVolumeProgress.plannedDailyTargetVolumeKg.toLocaleString()} kg`,
                      position: 'insideTopRight',
                      fill: '#047857',
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="totalVolumeKg"
                  name="Total Volume (kg)"
                  stroke="#0f172a"
                  strokeWidth={3}
                  dot={{ r: 5, fill: '#fbbf24', stroke: '#0f172a', strokeWidth: 2 }}
                  activeDot={{ r: 7, fill: '#f59e0b', stroke: '#0f172a', strokeWidth: 2 }}
                />
                {volumeChartTimelineMode === 'session_dates' && (
                  <Line
                    type="monotone"
                    dataKey="rollingAvgVolumeKg"
                    name="Rolling Avg Volume (kg)"
                    stroke="#d97706"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 1. PROFILE COMPLETENESS PROMPT & GOAL-BASED ROUTINE SUGGESTION HEADER */}
      {/* ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-mono uppercase tracking-wider font-bold">
                <Dumbbell className="w-3.5 h-3.5 text-indigo-600" />
                <span>
                  {isTrainerAdmin
                    ? `Admin Coach Routine Planner · Planning for ${activeProfile.displayName}`
                    : `Client & Coach Collaborative Routine Builder · ${activeProfile.displayName}`}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-[11px] font-mono font-bold">
                Primary Goal:{' '}
                {effectiveHasClearedTestData && activeProfile.isBlankProfile
                  ? 'Unknown'
                  : activeProfile.primaryGoal}
              </span>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase tracking-tight">
              Daily &amp; Weekly Drag-and-Drop Workout Routine Planner
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Select the days of the week you want to train, browse the preselection of common
              exercises grouped by goal (<strong>Chest &amp; Arms</strong>,{' '}
              <strong>Legs &amp; Glutes</strong>, <strong>Back &amp; Shoulders</strong>,{' '}
              <strong>Core &amp; Conditioning</strong>, and <strong>Running &amp; Endurance</strong>
              ), adjust the <strong>weight (kg)</strong> on any exercise with one click, and{' '}
              <strong>drag and drop</strong> the exercise boxes into your weekly routine below.
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2.5">
              {isTrainerAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAdminCatalogManagerInTab((prev) => !prev)}
                  className="px-3.5 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-700" />
                  <span>
                    {showAdminCatalogManagerInTab
                      ? 'Hide Admin Exercise Manager'
                      : `Admin: Edit Default Catalog & Client Added (${allClientAddedExercises.length})`}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveAndSyncRoutineToTemplates}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wide inline-flex items-center gap-2 cursor-pointer shadow-xs transition-colors"
              >
                <Save className="w-4 h-4" />
                <span>Save Routine &amp; Sync to Tracker</span>
              </button>
              <button
                type="button"
                onClick={onNavigateToFitnessTracker}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>Open Fitness Tracker</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsBuildYourOwnScheduleOpen(true);
                setTimeout(() => {
                  document
                    .getElementById('build-your-own-workout-schedule-dropdown')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 60);
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/40 text-xs font-bold uppercase tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-colors self-start sm:self-end"
            >
              <Dumbbell className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Build Your Own Schedule</span>
              <ChevronDown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            </button>
          </div>
        </div>

        {/* Profile Completeness Advisory Prompt (Closed automatically when 100% complete) */}
        {completionStats.percentage < 100 && (
          <div className="rounded-xl border-2 border-amber-300 bg-amber-50/90 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-amber-900 uppercase">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Complete Your Client Profile ({completionStats.percentage}% Complete) for
                  Exact Load &amp; Goal Recommendations
                </span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                To suggest the most accurate sets, reps, and working weights for your weekly
                routine, please complete your remaining Client Profile items:{' '}
                <strong>{completionStats.missingFields.join(' · ')}</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={onSwitchToQuestionnaireTab}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold uppercase tracking-wide shrink-0 cursor-pointer whitespace-nowrap"
            >
              Complete Client Profile Info →
            </button>
          </div>
        )}

        {/* Step 1: Select Training Days of the Week & Auto-Suggest Routine */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start bg-slate-50 rounded-xl border border-slate-200 p-4 overflow-hidden">
          <div className="lg:col-span-7 space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>
                  Step 1: Select the Days You Want to Train ({selectedTrainingDays.length} Days /
                  Week Selected)
                </span>
              </label>
              <span className="text-[11px] font-mono text-slate-500">
                Click any day to toggle training / rest
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
              {ALL_DAYS_OF_WEEK.map((day) => {
                const isSelected = selectedTrainingDays.includes(day);
                const exCount = weeklyPlan[day]?.exercises?.length || 0;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => handleToggleTrainingDay(day)}
                    className={`px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="text-xs font-bold">{day.slice(0, 3)}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-indigo-200 shrink-0" />}
                    </div>
                    <span
                      className={`text-[10px] font-mono mt-1 ${
                        isSelected ? 'text-indigo-100' : 'text-slate-400'
                      }`}
                    >
                      {isSelected ? `${exCount} ex planned` : 'Rest day'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Goal-Based & Biometric Bespoke Routine Generator */}
          <div className="lg:col-span-5 space-y-2.5 min-w-0 w-full lg:border-l lg:border-slate-200 lg:pl-5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-800">
                Step 2: Bespoke Routine by Goal(s) &amp; Biometrics
              </label>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold">
                {activeProfile.sex} · {activeProfile.baselineWeightKg}kg · {activeProfile.heightCm}cm
              </span>
            </div>

            {workoutMasterConfig.questionnaireSettings.allowMultipleGoals && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-700">
                  Select 1 or More Goals (Blends Exercises, Volume &amp; Splits):
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      'Strength Training',
                      'Weight Loss & Nutrition',
                      'Running Club',
                      'Duo Sessions',
                    ] as MemberGoal[]
                  ).map((g) => {
                    const checked = multiGoalSelections.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => handleToggleMultiGoalInPlanner(g)}
                        className={`px-2.5 py-1.5 rounded-lg border text-left text-[11px] font-bold flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                          checked
                            ? 'bg-slate-900 text-amber-300 border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        <span className="truncate">{g}</span>
                        {checked && <Check className="w-3 h-3 text-amber-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 w-full min-w-0">
              <select
                value={suggestedFocusMode}
                onChange={(e) => {
                  const val = e.target.value as MemberGoal | 'Chest, Arms, Legs & Glutes Split';
                  setSuggestedFocusMode(val);
                  if (val !== 'Chest, Arms, Legs & Glutes Split') {
                    setMultiGoalSelections((prev) =>
                      prev.includes(val) ? prev : [val, ...prev.slice(0, 2)]
                    );
                  }
                }}
                aria-label="Select routine goal focus"
                className="w-full min-w-0 truncate rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-indigo-500"
              >
                <option value="Strength Training">
                  Primary Split: Strength Training (Compound Progressive)
                </option>
                <option value="Chest, Arms, Legs & Glutes Split">
                  Primary Split: Chest &amp; Arms + Legs &amp; Glutes Sculpt
                </option>
                <option value="Weight Loss & Nutrition">
                  Primary Split: Weight Loss &amp; Metabolic Conditioning
                </option>
                <option value="Running Club">
                  Primary Split: Running Club (5K Pacing + Strength)
                </option>
                <option value="Duo Sessions">
                  Primary Split: Partner / Duo Strength &amp; Conditioning
                </option>
              </select>

              <button
                type="button"
                onClick={handleSuggestRoutineForSelectedDays}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold uppercase tracking-wide inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  Generate Unique {selectedTrainingDays.length || 3}-Day Diary (
                  {multiGoalSelections.length} Goal{multiGoalSelections.length === 1 ? '' : 's'})
                </span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              {selectedTrainingDays.length > 0 ? (
                <>
                  Tailored across <strong>{selectedTrainingDays.join(', ')}</strong> with weekly
                  progressive overload increments.
                </>
              ) : (
                <>
                  No training days selected yet. Select your preferred days on the left or complete
                  your Questionnaire to generate a bespoke routine.
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 1B. GOAL-ASSUMED SCHEDULE & SUGGESTED BASELINE WORKOUT CARD            */}
      {/* ===================================================================== */}
      {!questionnaireCompleted ? (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/90 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-200/80 text-amber-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
              <AlertCircle className="w-3.5 h-3.5 text-amber-800 shrink-0" />
              <span>Questionnaire Pending · Personalised Schedule &amp; Baseline Workout</span>
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 uppercase tracking-tight">
              Complete Your Questionnaire to Unlock Your Goal-Assumed Schedule &amp; Baseline Workout
            </h3>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              Once you submit your Questionnaire and select your <strong>Workout Goal</strong>, your
              weekly training schedule will automatically adjust to your goal and a Day-1{' '}
              <strong>Suggested Baseline Workout</strong> will be generated right here.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('collett-open-goals-discovery-modal'));
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-extrabold uppercase tracking-wide inline-flex items-center gap-2 cursor-pointer shadow-xs transition-colors"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Start Quick Questionnaire →</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToQuestionnaireTab}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer transition-colors"
            >
              Full Profile Questionnaire
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50/90 via-white to-slate-50 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-emerald-200/80 pb-4">
            <div className="space-y-1.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-mono uppercase tracking-wider font-extrabold">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-100 shrink-0" />
                  <span>Suggested Baseline Workout Ready</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-emerald-200 text-emerald-900 text-[11px] font-mono font-bold">
                  Goal: {effectiveBaselineWorkout.goalLabel}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 text-[11px] font-mono font-bold">
                  Schedule: {effectiveBaselineWorkout.weeklyDays.join(' · ')}
                </span>
                {unifiedDailyMacroTargets.caloriesAssumed && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 text-[11px] font-mono font-bold">
                    Assumed Fuel: {unifiedDailyMacroTargets.caloriesKcal} kcal/day
                  </span>
                )}
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 uppercase tracking-tight">
                {effectiveBaselineWorkout.headline}
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {effectiveBaselineWorkout.coachingRationale}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={
                  effectiveBaselineWorkout.exercises.length === 0 ||
                  isRecordingDay === effectiveBaselineWorkout.dayName
                }
                onClick={() =>
                  void handleSaveAndRecordSingleDayRoutine(effectiveBaselineWorkout.dayName)
                }
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold uppercase tracking-wide inline-flex items-center gap-2 cursor-pointer shadow-xs transition-colors"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>
                  {isRecordingDay === effectiveBaselineWorkout.dayName
                    ? 'Recording Baseline...'
                    : `Record Suggested Baseline (${effectiveBaselineWorkout.dayName})`}
                </span>
              </button>
              <button
                type="button"
                onClick={handleSuggestRoutineForSelectedDays}
                className="px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Refresh from Goal</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-700">
              <span>
                <strong>Focus:</strong> {effectiveBaselineWorkout.focusTitle}
              </span>
              <span>
                <strong>Est. Duration:</strong> ~{effectiveBaselineWorkout.estimatedDurationMin} mins ·{' '}
                {effectiveBaselineWorkout.exercises.length} Exercises
              </span>
            </div>

            {effectiveBaselineWorkout.exercises.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {effectiveBaselineWorkout.exercises.map((ex, idx) => (
                  <div
                    key={ex.id || `${ex.presetId}_${idx}`}
                    className="rounded-xl border border-emerald-200 bg-white p-3 space-y-1 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-mono font-bold uppercase text-emerald-800">
                      <span>#{idx + 1} · {ex.groupCategory}</span>
                      <span>Rest {ex.restSeconds}s</span>
                    </div>
                    <p className="text-xs font-bold text-slate-900 leading-snug">{ex.title}</p>
                    <p className="text-[11px] font-mono text-slate-700">
                      <strong>
                        {ex.sets} × {ex.reps}
                      </strong>{' '}
                      @ {ex.weightKg > 0 ? `${ex.weightKg} kg` : 'Bodyweight / Pace'}
                    </p>
                    {ex.weightProgressionWeeks && ex.weightKg > 0 && (
                      <div className="text-[10px] font-mono text-indigo-700 bg-indigo-50 border border-indigo-100 rounded px-1.5 py-0.5">
                        4-Wk Plan: {ex.weightProgressionWeeks.week1Kg}→{ex.weightProgressionWeeks.week2Kg}→{ex.weightProgressionWeeks.week3Kg}kg (+{ex.weeklyWeightIncreaseKg || 0}kg/wk)
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Optional Embedded Admin Manager Panel when Trainer Admin clicks button */}
      {isTrainerAdmin && showAdminCatalogManagerInTab && (
        <AdminRoutineExercisesCatalogManager
          onStatusNotice={(msg) => onShowSavedBanner(msg)}
        />
      )}

      {/* ===================================================================== */}
      {/* 2. DRAG-AND-DROP WORKSPACE: PLANNED WEEKLY ROUTINE BOARD DIRECTLY     */}
      {/*    UNDER THE ROUTINE PLANNER, FOLLOWED BY COLLAPSIBLE                 */}
      {/*    "BUILD YOUR OWN WORKOUT SCHEDULE" DROPDOWN (CLOSED BY DEFAULT)     */}
      {/* ===================================================================== */}
      <div className="space-y-6">
        {/* TOP SECTION (DIRECTLY UNDER PLANNER): WEEKLY TRAINING DAYS DRAG-AND-DROP ROUTINE BOARD */}
        <div className="w-full space-y-4">
          {/* Weekly Board Toolbar & Summary Metrics */}
          <div className="w-full bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="space-y-0.5">
              <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 uppercase">
                {activeProfile.displayName}&rsquo;s Planned Weekly Routine (
                {selectedTrainingDays.length} Training Days)
              </h3>
              <p className="text-xs text-slate-600 font-mono">
                {totalWeeklyStats.totalExercises} Exercises Planned · {totalWeeklyStats.totalSets}{' '}
                Working Sets · {totalWeeklyStats.totalVolumeKg.toLocaleString()} kg Estimated Weekly
                Volume
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsBuildYourOwnScheduleOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      setTimeout(() => {
                        document
                          .getElementById('build-your-own-workout-schedule-dropdown')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                      }, 60);
                    }
                    return next;
                  });
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Dumbbell className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  {isBuildYourOwnScheduleOpen
                    ? 'Hide Build Your Own Workout Schedule'
                    : 'Build Your Own Workout Schedule'}
                </span>
                {isBuildYourOwnScheduleOpen ? (
                  <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-amber-400" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowAllSevenDays((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {showAllSevenDays
                  ? `Show Selected Training Days Only (${selectedTrainingDays.length})`
                  : 'Show All 7 Days (Mon–Sun)'}
              </button>
            </div>
          </div>

          {/* Day Drop Zones Grid (Full Width) */}
          {visibleDaysOnBoard.length === 0 ? (
            <div
              id="routine-planner-empty-cleared-board"
              className="w-full rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 sm:p-10 text-center space-y-4"
            >
              <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center">
                <Calendar className="w-5 h-5 text-slate-500" />
              </div>
              <div className="space-y-1.5 max-w-lg mx-auto">
                <h4 className="font-display text-lg sm:text-xl font-bold text-slate-900 uppercase">
                  No Planned Workout Routine Yet
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  All test data has been cleared from your Daily &amp; Weekly Drag-and-Drop Workout
                  Routine Planner. Complete your Questionnaire to generate your personalised
                  schedule, or select training days above and drag exercises into your own plan.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      window.dispatchEvent(new CustomEvent('collett-open-goals-discovery-modal'));
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-extrabold uppercase tracking-wide inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Complete Questionnaire</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAllSevenDays(true);
                    setIsBuildYourOwnScheduleOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Dumbbell className="w-4 h-4 text-indigo-600" />
                  <span>Build My Own Schedule from Scratch</span>
                </button>
              </div>
            </div>
          ) : (
          <div className="w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleDaysOnBoard.map((dayName) => {
              const dayRoutine = weeklyPlan[dayName] || {
                day: dayName,
                focusTitle: 'Rest & Active Mobility',
                coachOrClientNote: '',
                exercises: [],
              };
              const isTrainingDay = selectedTrainingDays.includes(dayName);
              const isDragTarget = dragOverDay === dayName;
              const isActiveQuickDay = activeTargetDay === dayName;

              const dayVolumeKg = dayRoutine.exercises.reduce(
                (acc, ex) => acc + ex.sets * ex.reps * (ex.weightKg || 0),
                0
              );

              return (
                <div
                  key={dayName}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = draggedExistingItem ? 'move' : 'copy';
                    if (dragOverDay !== dayName) {
                      setDragOverDay(dayName);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverDay === dayName) {
                      setDragOverDay(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverDay(null);
                    setActiveTargetDay(dayName);

                    if (draggedPresetId) {
                      const preset = combinedClientExerciseCatalog.find(
                        (p) => p.presetId === draggedPresetId
                      );
                      if (preset) {
                        handleAddPresetToDay(preset, dayName);
                      }
                      setDraggedPresetId(null);
                      return;
                    }

                    if (draggedExistingItem) {
                      handleMoveExerciseBetweenDays(
                        draggedExistingItem.sourceDay,
                        draggedExistingItem.exerciseId,
                        dayName
                      );
                      setDraggedExistingItem(null);
                    }
                  }}
                  onClick={() => setActiveTargetDay(dayName)}
                  className={`rounded-2xl border-2 p-4 transition-all flex flex-col justify-between gap-3 ${
                    isDragTarget
                      ? 'border-indigo-600 bg-indigo-50/70 ring-4 ring-indigo-500/15'
                      : isActiveQuickDay
                        ? 'border-indigo-400 bg-white shadow-xs'
                        : isTrainingDay
                          ? 'border-slate-200 bg-white'
                          : 'border-dashed border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Day Card Top Bar */}
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold uppercase ${
                            isTrainingDay
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {dayName}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {dayRoutine.exercises.length} exercises ·{' '}
                          {dayVolumeKg.toLocaleString()} kg
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {dayRoutine.exercises.length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDayRoutinePendingDelete(dayName);
                            }}
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title={`Delete ${dayName}'s workout routine`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Editable Day Session Focus Title */}
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={dayRoutine.focusTitle}
                        onChange={(e) =>
                          handleUpdateDayHeader(dayName, { focusTitle: e.target.value })
                        }
                        placeholder="e.g., Chest & Arms or Legs & Glutes..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                      />
                      <input
                        type="text"
                        value={dayRoutine.coachOrClientNote}
                        onChange={(e) =>
                          handleUpdateDayHeader(dayName, { coachOrClientNote: e.target.value })
                        }
                        placeholder="Add Coach / Client session note or warm-up focus..."
                        className="w-full rounded-lg border border-transparent hover:border-slate-200 focus:border-indigo-400 bg-transparent focus:bg-white px-2.5 py-1 text-[11px] text-slate-600 focus:outline-none"
                      />
                    </div>

                    {/* Dropped Exercise Boxes Inside This Day */}
                    {dayRoutine.exercises.length === 0 ? (
                      <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/80 p-5 text-center space-y-1.5">
                        <Dumbbell className="w-5 h-5 text-slate-400 mx-auto" />
                        <p className="text-xs font-semibold text-slate-700">
                          Drop Exercise Boxes Here for {dayName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Open Build Your Own Workout Schedule below to drag or quick-add exercises
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {dayRoutine.exercises.map((ex, idx) => {
                          const catMeta =
                            EXERCISE_GROUP_CATEGORIES.find((c) => c.id === ex.groupCategory) ||
                            EXERCISE_GROUP_CATEGORIES[0];

                          return (
                            <div
                              key={ex.id}
                              draggable
                              onDragStart={(e) => {
                                e.stopPropagation();
                                setDraggedExistingItem({
                                  sourceDay: dayName,
                                  exerciseId: ex.id,
                                });
                                setDraggedPresetId(null);
                                e.dataTransfer.setData('text/plain', ex.id);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragEnd={() => {
                                setDraggedExistingItem(null);
                                setDragOverDay(null);
                              }}
                              className="rounded-xl border border-slate-200 bg-slate-50/90 hover:border-slate-300 p-2.5 space-y-2 cursor-grab active:cursor-grabbing"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-1.5">
                                  <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                  <div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[10px] font-mono font-bold text-slate-400">
                                        #{idx + 1}
                                      </span>
                                      <span className="text-xs font-bold text-slate-900">
                                        {ex.title}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${catMeta.badgeClass}`}
                                      >
                                        {ex.groupCategory}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveExerciseFromDay(dayName, ex.id);
                                  }}
                                  className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                                  title="Remove exercise"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {/* Compact Sets / Reps / Easy Weight Stepper / Rest Controls */}
                              <div className="grid grid-cols-12 gap-1.5 pl-4 font-mono items-end">
                                <div className="col-span-2">
                                  <label className="block text-[9px] uppercase text-slate-500">
                                    Sets
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={12}
                                    value={ex.sets}
                                    onChange={(e) =>
                                      handleUpdateExerciseField(dayName, ex.id, {
                                        sets: Math.max(1, parseInt(e.target.value, 10) || 1),
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-bold text-slate-900 text-center"
                                  />
                                </div>
                                <div className="col-span-2">
                                  <label className="block text-[9px] uppercase text-slate-500">
                                    Reps
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={100}
                                    value={ex.reps}
                                    onChange={(e) =>
                                      handleUpdateExerciseField(dayName, ex.id, {
                                        reps: Math.max(1, parseInt(e.target.value, 10) || 1),
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-bold text-slate-900 text-center"
                                  />
                                </div>
                                <div className="col-span-5">
                                  <label className="block text-[9px] uppercase text-indigo-700 font-bold">
                                    Weight (kg)
                                  </label>
                                  <div className="flex items-center rounded border border-indigo-300 bg-white overflow-hidden">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateExerciseField(dayName, ex.id, {
                                          weightKg: Math.max(
                                            0,
                                            Number((ex.weightKg - 2.5).toFixed(1))
                                          ),
                                        })
                                      }
                                      className="px-1.5 py-1 bg-slate-100 hover:bg-indigo-100 text-slate-700 font-bold text-xs cursor-pointer"
                                      title="-2.5kg"
                                    >
                                      -
                                    </button>
                                    <input
                                      type="number"
                                      min={0}
                                      max={500}
                                      step={2.5}
                                      value={ex.weightKg}
                                      onChange={(e) =>
                                        handleUpdateExerciseField(dayName, ex.id, {
                                          weightKg: Math.max(0, parseFloat(e.target.value) || 0),
                                        })
                                      }
                                      className="w-full px-1 py-1 text-xs font-bold text-slate-900 text-center focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateExerciseField(dayName, ex.id, {
                                          weightKg: Number((ex.weightKg + 2.5).toFixed(1)),
                                        })
                                      }
                                      className="px-1.5 py-1 bg-slate-100 hover:bg-indigo-100 text-slate-700 font-bold text-xs cursor-pointer"
                                      title="+2.5kg"
                                    >
                                      +
                                    </button>
                                  </div>
                                </div>
                                <div className="col-span-3">
                                  <label className="block text-[9px] uppercase text-slate-500">
                                    Rest (s)
                                  </label>
                                  <input
                                    type="number"
                                    min={15}
                                    max={300}
                                    step={15}
                                    value={ex.restSeconds}
                                    onChange={(e) =>
                                      handleUpdateExerciseField(dayName, ex.id, {
                                        restSeconds: Math.max(
                                          15,
                                          parseInt(e.target.value, 10) || 60
                                        ),
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-bold text-slate-900 text-center"
                                  />
                                </div>
                              </div>
                              {ex.weightProgressionWeeks && ex.weightKg > 0 && (
                                <div className="pl-4 flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono text-indigo-700">
                                  <span>
                                    Weekly Overload (+{ex.weeklyWeightIncreaseKg || 0}kg/wk): Wk1{' '}
                                    {ex.weightProgressionWeeks.week1Kg}kg → Wk2{' '}
                                    {ex.weightProgressionWeeks.week2Kg}kg → Wk3{' '}
                                    {ex.weightProgressionWeeks.week3Kg}kg → Deload Wk4{' '}
                                    {ex.weightProgressionWeeks.week4Kg}kg
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Save & Record Day's Routine + Day Card Footer Hint */}
                  <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
                    {dayRoutine.exercises.length > 0 && (
                      <div
                        className="rounded-xl bg-emerald-50/80 border border-emerald-200 p-2.5 space-y-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-emerald-900">
                            Save &amp; Record {dayName} Workout
                          </span>
                          <UkDateInput
                            value={
                              workoutDateByDay[dayName] ||
                              new Date().toISOString().slice(0, 10)
                            }
                            onChange={(e) =>
                              setWorkoutDateByDay((prev) => ({
                                ...prev,
                                [dayName]: e.target.value,
                              }))
                            }
                            aria-label={`Workout date for ${dayName}`}
                            className="rounded border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-mono font-bold text-slate-900 focus:outline-none focus:border-emerald-600"
                          />
                        </div>

                        <button
                          type="button"
                          disabled={isRecordingDay === dayName}
                          onClick={() => void handleSaveAndRecordSingleDayRoutine(dayName)}
                          className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>
                            {isRecordingDay === dayName
                              ? `Recording ${dayName} Routine...`
                              : `Save & Record ${dayName}'s Routine (${dayRoutine.exercises.length} Exercises)`}
                          </span>
                        </button>

                        {recordedDayNoticeByDay[dayName] && (
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 bg-white/90 border border-emerald-200 rounded-md px-2 py-1">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{recordedDayNoticeByDay[dayName]}</span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        {isActiveQuickDay
                          ? '✓ Active quick-add target day'
                          : 'Click day card to set as quick-add target'}
                      </span>
                      <span className="font-mono font-semibold text-slate-700">
                        {dayRoutine.exercises.reduce((acc, item) => acc + item.sets, 0)} total sets
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>

        {/* COLLAPSIBLE DROPDOWN (CLOSED BY DEFAULT): BUILD YOUR OWN WORKOUT SCHEDULE (PRESELECTED EXERCISES BY GOAL GROUP) */}
        <div
          id="build-your-own-workout-schedule-dropdown"
          className="w-full bg-white rounded-2xl border-2 border-slate-900 overflow-hidden shadow-xs"
        >
          <button
            type="button"
            onClick={() => setIsBuildYourOwnScheduleOpen((prev) => !prev)}
            aria-expanded={isBuildYourOwnScheduleOpen}
            className="w-full px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left bg-slate-900 text-white border-b-2 border-amber-500 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-amber-300 font-bold">
                  Preselected Exercises by Goal Group · Drag &amp; Drop or Quick-Add to Routine
                </span>
              </div>
              <h3 className="font-display text-lg sm:text-2xl font-bold text-white uppercase tracking-tight">
                Build Your Own Workout Schedule
              </h3>
              <p className="text-xs text-slate-300">
                Filter exercises by muscle/goal group, adjust sets, reps &amp; weight (kg), and drag
                or quick-add any exercise into your planned weekly routine above.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-center">
              <span className="px-2.5 py-1 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/40 text-xs font-mono font-bold">
                {combinedClientExerciseCatalog.length} Exercises
              </span>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold">
                <span>{isBuildYourOwnScheduleOpen ? 'Hide Exercises' : 'Open Schedule Builder'}</span>
                {isBuildYourOwnScheduleOpen ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </div>
          </button>

          {isBuildYourOwnScheduleOpen && (
            <div className="p-4 sm:p-6 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <p className="text-xs text-slate-600">
                  Filter by muscle/goal group, easily adjust the <strong>Weight (kg)</strong> on any
                  exercise box using the <strong>-2.5 / +2.5</strong> buttons or input box, and{' '}
                  <strong>drag any exercise box</strong> into a training day above—or click{' '}
                  <strong>+ Add to {activeTargetDay.slice(0, 3)}</strong>.
                </p>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start lg:self-auto">
                  {/* Button for User to Add New Exercise by Goal Group for Their UI Only */}
                  <button
                    type="button"
                    onClick={() => setShowAddCustomExerciseForm((prev) => !prev)}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {showAddCustomExerciseForm
                        ? 'Close Custom Exercise Form'
                        : '+ Add New Exercise to My Goal Group'}
                    </span>
                  </button>

                  {/* Quick-Add Target Day Selector for Click/Touch Users */}
                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
                    <span className="font-semibold text-slate-700">Quick-Add Target Day:</span>
                    <select
                      value={activeTargetDay}
                      onChange={(e) => setActiveTargetDay(e.target.value as DayOfWeekName)}
                      aria-label="Target day for quick-add"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-900"
                    >
                      {ALL_DAYS_OF_WEEK.map((d) => (
                        <option key={d} value={d}>
                          {d} {selectedTrainingDays.includes(d) ? '(Training Day)' : '(Rest Day)'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Client-Only "Add New Exercise by Goal Group" Collapsible Builder */}
              {showAddCustomExerciseForm && (
                <form
                  onSubmit={handleClientCreateOwnExercise}
                  className="rounded-xl border-2 border-indigo-200 bg-indigo-50/60 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold uppercase tracking-wider text-indigo-950 flex items-center gap-1.5">
                        <Plus className="w-4 h-4 text-indigo-600" />
                        <span>
                          Add New Exercise by Goal Group (Visible in {activeProfile.displayName}
                          &rsquo;s Interface Only)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        Your custom exercise will appear in your personal Goal Group palette below
                        and is also saved in the Coach Admin Panel under{' '}
                        <strong>Client Added Exercises</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddCustomExerciseForm(false)}
                      className="p-1 rounded-lg text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Exercise Name
                      </label>
                      <input
                        type="text"
                        required
                        value={customExTitle}
                        onChange={(e) => setCustomExTitle(e.target.value)}
                        placeholder="e.g., Seated Dumbbell Shoulder Press"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Goal Group Category
                      </label>
                      <select
                        value={customExGroup}
                        onChange={(e) => setCustomExGroup(e.target.value as ExerciseGroupCategory)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                      >
                        {EXERCISE_GROUP_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Sets × Reps
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={customExSets}
                          onChange={(e) => setCustomExSets(e.target.value)}
                          placeholder="Sets"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono font-bold text-slate-900"
                        />
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={customExReps}
                          onChange={(e) => setCustomExReps(e.target.value)}
                          placeholder="Reps"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono font-bold text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Working Weight (kg)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        step={2.5}
                        value={customExWeightKg}
                        onChange={(e) => setCustomExWeightKg(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Rest (seconds)
                      </label>
                      <input
                        type="number"
                        min={15}
                        max={300}
                        step={15}
                        value={customExRestSec}
                        onChange={(e) => setCustomExRestSec(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                    <div className="flex-1">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Personal Form Cue / Notes (Optional)
                      </label>
                      <input
                        type="text"
                        value={customExCue}
                        onChange={(e) => setCustomExCue(e.target.value)}
                        placeholder="e.g., Seat at notch 4, controlled 2-second lowering phase..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold uppercase tracking-wide inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Save Exercise to My Goal Group</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Group Category Filter Buttons */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryFilter('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    selectedCategoryFilter === 'ALL'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  All Groups ({combinedClientExerciseCatalog.length})
                </button>
                {EXERCISE_GROUP_CATEGORIES.map((cat) => {
                  const count = combinedClientExerciseCatalog.filter(
                    (e) => e.groupCategory === cat.id
                  ).length;
                  const isSelected = selectedCategoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryFilter(cat.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {cat.label} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Draggable Small Exercise Boxes Grouped by Category (Full Width Grid) */}
              <div className="space-y-5 max-h-[560px] overflow-y-auto pr-1">
                {EXERCISE_GROUP_CATEGORIES.filter(
                  (cat) => selectedCategoryFilter === 'ALL' || selectedCategoryFilter === cat.id
                ).map((cat) => {
                  const groupItems = filteredExerciseCatalog.filter(
                    (item) => item.groupCategory === cat.id
                  );
                  if (groupItems.length === 0) return null;

                  return (
                    <div key={cat.id} className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 sticky top-0 bg-white/95 backdrop-blur-xs py-1 z-10 border-b border-slate-100">
                        <div>
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-mono font-bold uppercase border ${cat.badgeClass}`}
                          >
                            {cat.label}
                          </span>
                          <span className="text-[11px] text-slate-500 ml-2">{cat.shortDesc}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                        {groupItems.map((preset) => {
                          const currentWeightKg = computePersonalizedPresetWeight(
                            preset,
                            activeProfile
                          );
                          const currentSets = computePersonalizedPresetSets(
                            preset,
                            activeProfile
                          );
                          const currentReps = computePersonalizedPresetReps(
                            preset,
                            activeProfile
                          );
                          return (
                            <div
                              key={preset.presetId}
                              draggable
                              onDragStart={(e) => {
                                setDraggedPresetId(preset.presetId);
                                setDraggedExistingItem(null);
                                e.dataTransfer.setData('text/plain', preset.presetId);
                                e.dataTransfer.effectAllowed = 'copy';
                              }}
                              onDragEnd={() => {
                                setDraggedPresetId(null);
                                setDragOverDay(null);
                              }}
                              className={`group rounded-xl border p-3 transition-all cursor-grab active:cursor-grabbing select-none flex flex-col justify-between gap-2.5 shadow-2xs hover:shadow-xs ${cat.boxBorderClass} ${
                                draggedPresetId === preset.presetId ? 'opacity-50 scale-95' : ''
                              }`}
                            >
                              <div className="space-y-1">
                                <div className="flex items-start justify-between gap-1.5">
                                  <div className="flex items-start gap-1.5">
                                    <GripVertical className="w-4 h-4 text-slate-400 group-hover:text-slate-700 shrink-0 mt-0.5" />
                                    <div>
                                      <h4 className="text-xs font-bold text-slate-900 leading-snug">
                                        {preset.title}
                                      </h4>
                                      {preset.isClientAddedOnly && (
                                        <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 text-[9px] font-mono font-bold uppercase">
                                          My Custom Exercise
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  {preset.isClientAddedOnly && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteMyClientExercise(preset.presetId);
                                      }}
                                      className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                                      title="Delete my custom exercise"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-600 line-clamp-2 pl-5">
                                  {preset.coachingCue}
                                </p>
                              </div>

                              {/* Easy Sets, Reps & Weight (kg) Quick-Adjust Controls & +Add Button */}
                              <div className="pt-2 border-t border-slate-200/70 pl-5 space-y-2">
                                {/* Sets & Reps Quick Steppers */}
                                <div
                                  className="grid grid-cols-2 gap-1.5"
                                  onClick={(e) => e.stopPropagation()}
                                  onMouseDown={(e) => e.stopPropagation()}
                                >
                                  {/* Easy Sets Adjuster */}
                                  <div className="flex items-center justify-between bg-white border border-slate-300 rounded-lg px-1.5 py-0.5">
                                    <span className="text-[9px] font-mono uppercase text-slate-500 font-bold">
                                      Sets
                                    </span>
                                    <div className="inline-flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdatePreselectedExerciseSets(
                                            preset,
                                            Math.max(1, currentSets - 1)
                                          )
                                        }
                                        className="w-4 h-4 rounded hover:bg-slate-100 flex items-center justify-center text-slate-700 font-bold cursor-pointer"
                                        title="Decrease sets by 1"
                                      >
                                        <Minus className="w-2.5 h-2.5" />
                                      </button>
                                      <input
                                        type="number"
                                        min={1}
                                        max={20}
                                        step={1}
                                        value={currentSets}
                                        onChange={(e) =>
                                          handleUpdatePreselectedExerciseSets(
                                            preset,
                                            parseInt(e.target.value, 10) || 1
                                          )
                                        }
                                        aria-label={`Sets for ${preset.title}`}
                                        className="w-7 text-center font-mono text-xs font-bold text-slate-900 bg-transparent focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdatePreselectedExerciseSets(
                                            preset,
                                            Math.min(20, currentSets + 1)
                                          )
                                        }
                                        className="w-4 h-4 rounded hover:bg-slate-100 flex items-center justify-center text-slate-700 font-bold cursor-pointer"
                                        title="Increase sets by 1"
                                      >
                                        <Plus className="w-2.5 h-2.5" />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Easy Reps Adjuster */}
                                  <div className="flex items-center justify-between bg-white border border-slate-300 rounded-lg px-1.5 py-0.5">
                                    <span className="text-[9px] font-mono uppercase text-slate-500 font-bold">
                                      Reps
                                    </span>
                                    <div className="inline-flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdatePreselectedExerciseReps(
                                            preset,
                                            Math.max(1, currentReps - 1)
                                          )
                                        }
                                        className="w-4 h-4 rounded hover:bg-slate-100 flex items-center justify-center text-slate-700 font-bold cursor-pointer"
                                        title="Decrease reps by 1"
                                      >
                                        <Minus className="w-2.5 h-2.5" />
                                      </button>
                                      <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        step={1}
                                        value={currentReps}
                                        onChange={(e) =>
                                          handleUpdatePreselectedExerciseReps(
                                            preset,
                                            parseInt(e.target.value, 10) || 1
                                          )
                                        }
                                        aria-label={`Reps for ${preset.title}`}
                                        className="w-8 text-center font-mono text-xs font-bold text-slate-900 bg-transparent focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdatePreselectedExerciseReps(
                                            preset,
                                            Math.min(100, currentReps + 1)
                                          )
                                        }
                                        className="w-4 h-4 rounded hover:bg-slate-100 flex items-center justify-center text-slate-700 font-bold cursor-pointer"
                                        title="Increase reps by 1"
                                      >
                                        <Plus className="w-2.5 h-2.5" />
                                      </button>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-[10px] font-mono font-semibold text-slate-600">
                                    {currentSets}×{currentReps} · Rest {preset.defaultRestSeconds}s
                                  </span>

                                  {/* Easy Weight Adjuster right on the Preselected Exercise Card */}
                                  <div
                                    className="inline-flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-1 py-0.5"
                                    onClick={(e) => e.stopPropagation()}
                                    onMouseDown={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdatePreselectedExerciseWeightKg(
                                          preset,
                                          Math.max(0, currentWeightKg - 2.5)
                                        )
                                      }
                                      className="w-5 h-5 rounded hover:bg-slate-100 flex items-center justify-center text-slate-700 font-bold cursor-pointer"
                                      title="Decrease weight by 2.5kg"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <input
                                      type="number"
                                      min={0}
                                      max={500}
                                      step={2.5}
                                      value={currentWeightKg}
                                      onChange={(e) =>
                                        handleUpdatePreselectedExerciseWeightKg(
                                          preset,
                                          parseFloat(e.target.value) || 0
                                        )
                                      }
                                      aria-label={`Weight in kg for ${preset.title}`}
                                      className="w-12 text-center font-mono text-xs font-bold text-slate-900 bg-transparent focus:outline-none"
                                    />
                                    <span className="text-[10px] font-mono text-slate-500 pr-0.5">
                                      kg
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdatePreselectedExerciseWeightKg(
                                          preset,
                                          currentWeightKg + 2.5
                                        )
                                      }
                                      className="w-5 h-5 rounded hover:bg-slate-100 flex items-center justify-center text-slate-700 font-bold cursor-pointer"
                                      title="Increase weight by 2.5kg"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-[10px] font-mono text-slate-500">
                                    Vol:{' '}
                                    {(currentSets * currentReps * currentWeightKg).toLocaleString()}{' '}
                                    kg
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleAddPresetToDay(preset, activeTargetDay)}
                                    className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-900 text-slate-800 hover:text-white border border-slate-300 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer transition-colors"
                                    title={`Add ${preset.title} (${currentSets}×${currentReps} @ ${currentWeightKg}kg) to ${activeTargetDay}`}
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>Add to {activeTargetDay.slice(0, 3)}</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Modal Before Deleting a Day's Workout Routine */}
      {dayRoutinePendingDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-day-routine-title"
        >
          <div className="bg-white rounded-2xl border-2 border-rose-300 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-900 text-[11px] font-mono uppercase tracking-wider font-bold">
                  Confirm Routine Deletion
                </span>
                <h3
                  id="confirm-delete-day-routine-title"
                  className="font-display text-xl font-bold text-slate-900 uppercase"
                >
                  Delete {dayRoutinePendingDelete}&rsquo;s Workout Routine?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDayRoutinePendingDelete(null)}
                aria-label="Close confirmation dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              Are you sure you want to delete all{' '}
              <strong>
                {weeklyPlan[dayRoutinePendingDelete]?.exercises.length || 0} planned exercises
              </strong>{' '}
              from <strong>{dayRoutinePendingDelete}</strong> (
              {weeklyPlan[dayRoutinePendingDelete]?.focusTitle || 'Planned Session'})?
            </p>

            {(weeklyPlan[dayRoutinePendingDelete]?.exercises.length || 0) > 0 && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 max-h-40 overflow-y-auto space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-wider font-bold text-slate-500">
                  Exercises to be removed from {dayRoutinePendingDelete}:
                </div>
                {weeklyPlan[dayRoutinePendingDelete]?.exercises.map((ex, idx) => (
                  <div
                    key={ex.id}
                    className="text-xs text-slate-800 font-mono flex items-center justify-between gap-2"
                  >
                    <span className="truncate font-sans font-semibold">
                      {idx + 1}. {ex.title}
                    </span>
                    <span className="text-[11px] text-slate-600 shrink-0">
                      {ex.sets}×{ex.reps} @ {ex.weightKg}kg
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDayRoutinePendingDelete(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel — Keep Routine
              </button>
              <button
                type="button"
                onClick={() => handleClearDayExercises(dayRoutinePendingDelete)}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                Yes, Delete {dayRoutinePendingDelete}&rsquo;s Routine
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
