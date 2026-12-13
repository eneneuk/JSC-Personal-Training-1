import { CommonExerciseName, MemberGoal } from '../types';
import type {
  DayOfWeekName,
  PlannedDayRoutine,
  PlannedRoutineExerciseItem,
  PreselectedExercisePreset,
  WeeklyRoutinePlanMap,
} from '../components/ClientWorkoutRoutinePlannerTab';

const DAYS_OF_WEEK_LIST: DayOfWeekName[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const GLOBAL_EXERCISES_KEY = 'collett_global_preselected_exercises_v1';
const ROUTINE_UPDATED_EVT = 'collett_routine_exercises_updated';

function readExerciseCatalogSafe(provided?: PreselectedExercisePreset[]): PreselectedExercisePreset[] {
  if (Array.isArray(provided) && provided.length > 0) return provided;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(GLOBAL_EXERCISES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PreselectedExercisePreset[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
  }
  return [];
}

function buildFallbackPreset(presetId: string): PreselectedExercisePreset {
  const isRun = presetId.startsWith('re_');
  const isLegs = presetId.startsWith('lg_');
  const isBack = presetId.startsWith('bs_');
  const isCore = presetId.startsWith('cc_');
  return {
    presetId,
    title: presetId.replace(/^(ca|lg|bs|cc|re)_/, '').replace(/_/g, ' '),
    mappedCommonExercise: isRun
      ? '5K Tempo Treadmill / Track Run'
      : isLegs
        ? 'Barbell Back Squat'
        : isBack
          ? 'Weighted Pull-Ups'
          : isCore
            ? 'Kettlebell Front Rack Squat'
            : 'Barbell Bench Press',
    groupCategory: isRun
      ? 'Running & Endurance'
      : isLegs
        ? 'Legs & Glutes'
        : isBack
          ? 'Back & Shoulders'
          : isCore
            ? 'Core & Conditioning'
            : 'Chest & Arms',
    recommendedGoals: ['Strength Training'],
    defaultSets: isRun ? 1 : 4,
    defaultReps: isRun ? 5 : 8,
    defaultRestSeconds: isRun ? 60 : 90,
    weightScalingType: isRun ? 'bodyweight' : 'fixed_kg',
    weightFactor: isRun ? 0 : 40,
    coachingCue: 'Controlled eccentric tempo with full range of motion.',
  };
}

export const WORKOUT_MASTER_CONFIG_STORAGE_KEY = 'collett_workout_master_config_v1';
export const WORKOUT_MASTER_UPDATED_EVENT = 'collett-workout-master-updated';

export type MultiGoalBlendingStrategy =
  | 'balanced_split'
  | 'primary_70_secondary_30'
  | 'hybrid_circuit';

export interface SexParameterProfile {
  loadMultiplier: number;
  volumeMultiplier: number;
  restMultiplier: number;
}

export interface GoalParameterProfile {
  setsMin: number;
  setsMax: number;
  repsMin: number;
  repsMax: number;
  restSeconds: number;
  targetRpe: number;
  loadIntensityFactor: number;
  weeklyProgressionPct: number;
}

export interface ExerciseWeightProgressionConfig {
  presetId: string;
  weightLevelBeginnerKg: number;
  weightLevelIntermediateKg: number;
  weightLevelAdvancedKg: number;
  bodyweightRatio: number;
  progressionMode: 'kg_per_week' | 'pct_per_week';
  weeklyIncreaseKg: number;
  weeklyIncreasePct: number;
  deloadEveryWeeks: number;
  aiSelectable: boolean;
}

export interface WorkoutMasterSuggestedTemplate {
  id: string;
  name: string;
  focusTitle: string;
  coachingNote: string;
  targetGoals: MemberGoal[];
  recommendedDaysPerWeek: number[];
  sexFocus: 'all' | 'Male' | 'Female';
  minBodyweightKg?: number;
  maxBodyweightKg?: number;
  minHeightCm?: number;
  maxHeightCm?: number;
  presetIds: string[];
  intensityBiasPct: number;
  isActive: boolean;
  isCustom?: boolean;
}

export interface WorkoutMasterConfig {
  version: number;
  updatedAtIso: string;
  questionnaireSettings: {
    allowMultipleGoals: boolean;
    maxSelectableGoals: number;
    multiGoalBlendingStrategy: MultiGoalBlendingStrategy;
    autoRegenerateDiaryOnSave: boolean;
  };
  aiBiometricParameters: {
    sexMultipliers: {
      Male: SexParameterProfile;
      Female: SexParameterProfile;
      'Prefer not to say': SexParameterProfile;
    };
    bodyweightScaling: {
      referenceWeightKg: number;
      lowerBodyScaleSlope: number;
      upperBodyScaleSlope: number;
      heavyBodyweightThresholdKg: number;
    };
    heightLeverageScaling: {
      referenceHeightCm: number;
      tallThresholdCm: number;
      tallSquatDeadliftLoadModifier: number;
      tallRepsBuffer: number;
      shortThresholdCm: number;
      shortStrengthBonus: number;
    };
    ageRecoveryModifiers: {
      under30RestMult: number;
      age30to45RestMult: number;
      over45RestMult: number;
      over45VolumeMult: number;
    };
    experienceMultipliers: {
      Beginner: number;
      Intermediate: number;
      Advanced: number;
    };
    goalParameterProfiles: Record<MemberGoal, GoalParameterProfile>;
  };
  exerciseProgressionOverrides: Record<string, ExerciseWeightProgressionConfig>;
  suggestedWorkouts: WorkoutMasterSuggestedTemplate[];
}

export const DEFAULT_EXERCISE_PROGRESSION_MAP: Record<string, ExerciseWeightProgressionConfig> = {
  ca_bench_press: {
    presetId: 'ca_bench_press',
    weightLevelBeginnerKg: 40,
    weightLevelIntermediateKg: 70,
    weightLevelAdvancedKg: 100,
    bodyweightRatio: 0.9,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 2.5,
    weeklyIncreasePct: 2.5,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  ca_incline_db_press: {
    presetId: 'ca_incline_db_press',
    weightLevelBeginnerKg: 16,
    weightLevelIntermediateKg: 28,
    weightLevelAdvancedKg: 40,
    bodyweightRatio: 0.36,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 2,
    weeklyIncreasePct: 3,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  ca_weighted_dips: {
    presetId: 'ca_weighted_dips',
    weightLevelBeginnerKg: 5,
    weightLevelIntermediateKg: 15,
    weightLevelAdvancedKg: 30,
    bodyweightRatio: 0.2,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 2.5,
    weeklyIncreasePct: 3,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  ca_ez_bar_bicep_curl: {
    presetId: 'ca_ez_bar_bicep_curl',
    weightLevelBeginnerKg: 15,
    weightLevelIntermediateKg: 25,
    weightLevelAdvancedKg: 37.5,
    bodyweightRatio: 0.32,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 1.5,
    weeklyIncreasePct: 2.5,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  ca_cable_tricep_pushdown: {
    presetId: 'ca_cable_tricep_pushdown',
    weightLevelBeginnerKg: 15,
    weightLevelIntermediateKg: 25,
    weightLevelAdvancedKg: 35,
    bodyweightRatio: 0.3,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 1.5,
    weeklyIncreasePct: 2.5,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  ca_pushup_superset: {
    presetId: 'ca_pushup_superset',
    weightLevelBeginnerKg: 10,
    weightLevelIntermediateKg: 15,
    weightLevelAdvancedKg: 22.5,
    bodyweightRatio: 0.2,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 1.25,
    weeklyIncreasePct: 2.5,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  lg_barbell_back_squat: {
    presetId: 'lg_barbell_back_squat',
    weightLevelBeginnerKg: 55,
    weightLevelIntermediateKg: 92.5,
    weightLevelAdvancedKg: 135,
    bodyweightRatio: 1.18,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 2.5,
    weeklyIncreasePct: 2.5,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  lg_trap_bar_deadlift: {
    presetId: 'lg_trap_bar_deadlift',
    weightLevelBeginnerKg: 70,
    weightLevelIntermediateKg: 115,
    weightLevelAdvancedKg: 165,
    bodyweightRatio: 1.45,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 5,
    weeklyIncreasePct: 3,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  lg_romanian_deadlift: {
    presetId: 'lg_romanian_deadlift',
    weightLevelBeginnerKg: 50,
    weightLevelIntermediateKg: 82.5,
    weightLevelAdvancedKg: 120,
    bodyweightRatio: 1.05,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 2.5,
    weeklyIncreasePct: 2.5,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  lg_barbell_hip_thrust: {
    presetId: 'lg_barbell_hip_thrust',
    weightLevelBeginnerKg: 60,
    weightLevelIntermediateKg: 105,
    weightLevelAdvancedKg: 150,
    bodyweightRatio: 1.32,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 5,
    weeklyIncreasePct: 3,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  lg_bulgarian_split_squat: {
    presetId: 'lg_bulgarian_split_squat',
    weightLevelBeginnerKg: 14,
    weightLevelIntermediateKg: 24,
    weightLevelAdvancedKg: 36,
    bodyweightRatio: 0.32,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 2,
    weeklyIncreasePct: 3,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  lg_kb_front_rack_squat: {
    presetId: 'lg_kb_front_rack_squat',
    weightLevelBeginnerKg: 20,
    weightLevelIntermediateKg: 32,
    weightLevelAdvancedKg: 48,
    bodyweightRatio: 0.42,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 2,
    weeklyIncreasePct: 2.5,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  bs_weighted_pullups: {
    presetId: 'bs_weighted_pullups',
    weightLevelBeginnerKg: 5,
    weightLevelIntermediateKg: 15,
    weightLevelAdvancedKg: 30,
    bodyweightRatio: 0.18,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 1.25,
    weeklyIncreasePct: 2.5,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  bs_overhead_barbell_press: {
    presetId: 'bs_overhead_barbell_press',
    weightLevelBeginnerKg: 27.5,
    weightLevelIntermediateKg: 45,
    weightLevelAdvancedKg: 67.5,
    bodyweightRatio: 0.58,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 1.25,
    weeklyIncreasePct: 2,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  bs_single_arm_db_row: {
    presetId: 'bs_single_arm_db_row',
    weightLevelBeginnerKg: 16,
    weightLevelIntermediateKg: 28,
    weightLevelAdvancedKg: 42.5,
    bodyweightRatio: 0.36,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 2,
    weeklyIncreasePct: 2.5,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  bs_lateral_raise_facepull: {
    presetId: 'bs_lateral_raise_facepull',
    weightLevelBeginnerKg: 8,
    weightLevelIntermediateKg: 14,
    weightLevelAdvancedKg: 20,
    bodyweightRatio: 0.18,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 1,
    weeklyIncreasePct: 2.5,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  cc_sled_push_sprint: {
    presetId: 'cc_sled_push_sprint',
    weightLevelBeginnerKg: 60,
    weightLevelIntermediateKg: 90,
    weightLevelAdvancedKg: 130,
    bodyweightRatio: 1.15,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 5,
    weeklyIncreasePct: 3,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  cc_heavy_farmers_carry: {
    presetId: 'cc_heavy_farmers_carry',
    weightLevelBeginnerKg: 32,
    weightLevelIntermediateKg: 56,
    weightLevelAdvancedKg: 80,
    bodyweightRatio: 0.72,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 2.5,
    weeklyIncreasePct: 3,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  cc_kb_swing_plank_circuit: {
    presetId: 'cc_kb_swing_plank_circuit',
    weightLevelBeginnerKg: 16,
    weightLevelIntermediateKg: 24,
    weightLevelAdvancedKg: 32,
    bodyweightRatio: 0.3,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: 2,
    weeklyIncreasePct: 2.5,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  re_5k_tempo_run: {
    presetId: 're_5k_tempo_run',
    weightLevelBeginnerKg: 0,
    weightLevelIntermediateKg: 0,
    weightLevelAdvancedKg: 0,
    bodyweightRatio: 0,
    progressionMode: 'pct_per_week',
    weeklyIncreaseKg: 0,
    weeklyIncreasePct: 2,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  re_400m_track_intervals: {
    presetId: 're_400m_track_intervals',
    weightLevelBeginnerKg: 0,
    weightLevelIntermediateKg: 0,
    weightLevelAdvancedKg: 0,
    bodyweightRatio: 0,
    progressionMode: 'pct_per_week',
    weeklyIncreaseKg: 0,
    weeklyIncreasePct: 2,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
  re_zone2_aerobic_run: {
    presetId: 're_zone2_aerobic_run',
    weightLevelBeginnerKg: 0,
    weightLevelIntermediateKg: 0,
    weightLevelAdvancedKg: 0,
    bodyweightRatio: 0,
    progressionMode: 'pct_per_week',
    weeklyIncreaseKg: 0,
    weeklyIncreasePct: 3,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  },
};

export const DEFAULT_SUGGESTED_WORKOUTS: WorkoutMasterSuggestedTemplate[] = [
  {
    id: 'wm_tpl_strength_lower_squat',
    name: 'Strength Lower — Squat, Hinge & Glutes',
    focusTitle: 'Lower Body — Legs & Glutes Squat Power',
    coachingNote: 'Primary bilateral squat mechanics paired with hamstring RDL and glute bridge work.',
    targetGoals: ['Strength Training'],
    recommendedDaysPerWeek: [1, 2, 3, 4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: [
      'lg_barbell_back_squat',
      'lg_romanian_deadlift',
      'lg_bulgarian_split_squat',
      'lg_barbell_hip_thrust',
    ],
    intensityBiasPct: 100,
    isActive: true,
  },
  {
    id: 'wm_tpl_strength_upper_push_pull',
    name: 'Strength Upper — Chest, Back & Arms',
    focusTitle: 'Upper Body — Chest, Arms & Back Force',
    coachingNote: 'Heavy barbell bench + strict pull-ups balanced with accessory hypertrophy.',
    targetGoals: ['Strength Training'],
    recommendedDaysPerWeek: [2, 3, 4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: [
      'ca_bench_press',
      'bs_weighted_pullups',
      'ca_incline_db_press',
      'ca_ez_bar_bicep_curl',
      'ca_cable_tricep_pushdown',
    ],
    intensityBiasPct: 100,
    isActive: true,
  },
  {
    id: 'wm_tpl_strength_posterior_ohp',
    name: 'Strength Posterior — Trap-Bar Deadlift & Overhead',
    focusTitle: 'Posterior Chain Deadlift, Shoulders & Carries',
    coachingNote: 'Trap-bar hinge force and vertical overhead stability with loaded carries.',
    targetGoals: ['Strength Training'],
    recommendedDaysPerWeek: [3, 4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: [
      'lg_trap_bar_deadlift',
      'bs_overhead_barbell_press',
      'bs_single_arm_db_row',
      'cc_heavy_farmers_carry',
    ],
    intensityBiasPct: 102,
    isActive: true,
  },
  {
    id: 'wm_tpl_strength_conditioning_finisher',
    name: 'Strength Athletic Conditioning & Core',
    focusTitle: 'Athletic Front-Rack, Sled & Trunk Resilience',
    coachingNote: 'Full-body kettlebell strength paired with low-soreness sled power output.',
    targetGoals: ['Strength Training'],
    recommendedDaysPerWeek: [4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: [
      'lg_kb_front_rack_squat',
      'ca_pushup_superset',
      'cc_sled_push_sprint',
      'cc_kb_swing_plank_circuit',
    ],
    intensityBiasPct: 96,
    isActive: true,
  },
  {
    id: 'wm_tpl_fatloss_lower_sled',
    name: 'Fat Loss — Lower Body & Prowler Sled',
    focusTitle: 'Legs, Glutes & Metabolic Sled Conditioning',
    coachingNote: 'High-output lower body compounds with short transitions for sustained calorie burn.',
    targetGoals: ['Weight Loss & Nutrition'],
    recommendedDaysPerWeek: [1, 2, 3, 4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: [
      'lg_trap_bar_deadlift',
      'lg_kb_front_rack_squat',
      'lg_bulgarian_split_squat',
      'cc_sled_push_sprint',
    ],
    intensityBiasPct: 92,
    isActive: true,
  },
  {
    id: 'wm_tpl_fatloss_upper_density',
    name: 'Fat Loss — Upper Push/Pull Metabolic Circuit',
    focusTitle: 'Chest, Arms & Upper Density Superset',
    coachingNote: 'Keep rest strictly controlled to elevate heart rate while protecting lean tissue.',
    targetGoals: ['Weight Loss & Nutrition'],
    recommendedDaysPerWeek: [2, 3, 4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: [
      'ca_incline_db_press',
      'bs_single_arm_db_row',
      'ca_pushup_superset',
      'ca_cable_tricep_pushdown',
      'cc_kb_swing_plank_circuit',
    ],
    intensityBiasPct: 90,
    isActive: true,
  },
  {
    id: 'wm_tpl_fatloss_glutes_carries',
    name: 'Fat Loss — Glute Sculpt & Loaded Carries',
    focusTitle: 'Glute Sculpt, Posterior Chain & Carries',
    coachingNote: 'Full-body calorie expenditure with hip thrusts, RDLs, and farmer carries.',
    targetGoals: ['Weight Loss & Nutrition'],
    recommendedDaysPerWeek: [3, 4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: [
      'lg_romanian_deadlift',
      'lg_barbell_hip_thrust',
      'ca_ez_bar_bicep_curl',
      'cc_heavy_farmers_carry',
    ],
    intensityBiasPct: 94,
    isActive: true,
  },
  {
    id: 'wm_tpl_fatloss_zone2_engine',
    name: 'Fat Loss — Zone 2 Cardio & Core Burn',
    focusTitle: 'Zone 2 Fat-Oxidation Run & Core Finisher',
    coachingNote: 'Aerobic fat-oxidation engine paired with crisp core and sled intervals.',
    targetGoals: ['Weight Loss & Nutrition'],
    recommendedDaysPerWeek: [4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: ['re_zone2_aerobic_run', 'cc_kb_swing_plank_circuit', 'cc_sled_push_sprint'],
    intensityBiasPct: 88,
    isActive: true,
  },
  {
    id: 'wm_tpl_running_tempo',
    name: 'Running — 5K Tempo Pacing & Core Carry',
    focusTitle: '5K Tempo Run & Speed Pacing',
    coachingNote: 'Threshold aerobic pacing backed by postural core bracing.',
    targetGoals: ['Running Club'],
    recommendedDaysPerWeek: [1, 2, 3, 4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: ['re_5k_tempo_run', 'cc_heavy_farmers_carry'],
    intensityBiasPct: 95,
    isActive: true,
  },
  {
    id: 'wm_tpl_running_legs_resilience',
    name: 'Running — Single-Leg & Tendon Strength',
    focusTitle: 'Runner’s Legs & Glutes Resilience',
    coachingNote: 'Single-leg stability and hamstring/glute propulsion for faster, injury-free mileage.',
    targetGoals: ['Running Club'],
    recommendedDaysPerWeek: [2, 3, 4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: [
      'lg_trap_bar_deadlift',
      'lg_bulgarian_split_squat',
      'lg_romanian_deadlift',
      'cc_kb_swing_plank_circuit',
    ],
    intensityBiasPct: 95,
    isActive: true,
  },
  {
    id: 'wm_tpl_running_track_intervals',
    name: 'Running — 400m Track Repeats & Posture',
    focusTitle: '400m VO2 Max Intervals & Upper Drive',
    coachingNote: 'Speed repeats combined with upper-back arm-swing posture strength.',
    targetGoals: ['Running Club'],
    recommendedDaysPerWeek: [3, 4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: ['re_400m_track_intervals', 'ca_pushup_superset', 'bs_single_arm_db_row'],
    intensityBiasPct: 95,
    isActive: true,
  },
  {
    id: 'wm_tpl_running_long_aerobic',
    name: 'Running — Aerobic Base & Sled Power',
    focusTitle: 'Long Aerobic Run & Sled Conditioning',
    coachingNote: 'Conversational aerobic base mileage + low-eccentric sled leg drive.',
    targetGoals: ['Running Club'],
    recommendedDaysPerWeek: [4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: ['re_zone2_aerobic_run', 'lg_kb_front_rack_squat', 'cc_sled_push_sprint'],
    intensityBiasPct: 92,
    isActive: true,
  },
  {
    id: 'wm_tpl_duo_partner_upper',
    name: 'Duo 2-on-1 — Partner Chest, Back & Arms',
    focusTitle: 'Duo Partner Push/Pull & Arm Finisher',
    coachingNote: 'Alternating I-go-you-go partner stations scaled independently to each partner’s load.',
    targetGoals: ['Duo Sessions'],
    recommendedDaysPerWeek: [1, 2, 3, 4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: [
      'ca_bench_press',
      'bs_single_arm_db_row',
      'ca_ez_bar_bicep_curl',
      'cc_heavy_farmers_carry',
    ],
    intensityBiasPct: 98,
    isActive: true,
  },
  {
    id: 'wm_tpl_duo_partner_lower_sled',
    name: 'Duo 2-on-1 — Partner Lower & Sled Relay',
    focusTitle: 'Duo Glutes, Split Squats & Sled Relay',
    coachingNote: 'Lower-body strength + cooperative sled sprint relays for shared accountability.',
    targetGoals: ['Duo Sessions'],
    recommendedDaysPerWeek: [2, 3, 4, 5, 6, 7],
    sexFocus: 'all',
    presetIds: [
      'lg_barbell_back_squat',
      'lg_barbell_hip_thrust',
      'lg_bulgarian_split_squat',
      'cc_sled_push_sprint',
    ],
    intensityBiasPct: 96,
    isActive: true,
  },
];

export const DEFAULT_WORKOUT_MASTER_CONFIG: WorkoutMasterConfig = {
  version: 1,
  updatedAtIso: new Date().toISOString(),
  questionnaireSettings: {
    allowMultipleGoals: true,
    maxSelectableGoals: 4,
    multiGoalBlendingStrategy: 'balanced_split',
    autoRegenerateDiaryOnSave: true,
  },
  aiBiometricParameters: {
    sexMultipliers: {
      Male: { loadMultiplier: 1.0, volumeMultiplier: 1.0, restMultiplier: 1.0 },
      Female: { loadMultiplier: 0.68, volumeMultiplier: 1.08, restMultiplier: 0.85 },
      'Prefer not to say': { loadMultiplier: 0.85, volumeMultiplier: 1.0, restMultiplier: 0.95 },
    },
    bodyweightScaling: {
      referenceWeightKg: 78,
      lowerBodyScaleSlope: 0.85,
      upperBodyScaleSlope: 0.72,
      heavyBodyweightThresholdKg: 98,
    },
    heightLeverageScaling: {
      referenceHeightCm: 175,
      tallThresholdCm: 185,
      tallSquatDeadliftLoadModifier: 0.94,
      tallRepsBuffer: 1,
      shortThresholdCm: 165,
      shortStrengthBonus: 1.04,
    },
    ageRecoveryModifiers: {
      under30RestMult: 0.95,
      age30to45RestMult: 1.0,
      over45RestMult: 1.15,
      over45VolumeMult: 0.9,
    },
    experienceMultipliers: {
      Beginner: 0.72,
      Intermediate: 1.0,
      Advanced: 1.24,
    },
    goalParameterProfiles: {
      'Strength Training': {
        setsMin: 4,
        setsMax: 5,
        repsMin: 5,
        repsMax: 8,
        restSeconds: 120,
        targetRpe: 8.5,
        loadIntensityFactor: 1.08,
        weeklyProgressionPct: 2.5,
      },
      'Weight Loss & Nutrition': {
        setsMin: 3,
        setsMax: 4,
        repsMin: 10,
        repsMax: 15,
        restSeconds: 60,
        targetRpe: 8.0,
        loadIntensityFactor: 0.86,
        weeklyProgressionPct: 2.0,
      },
      'Duo Sessions': {
        setsMin: 3,
        setsMax: 4,
        repsMin: 8,
        repsMax: 12,
        restSeconds: 75,
        targetRpe: 8.0,
        loadIntensityFactor: 0.94,
        weeklyProgressionPct: 2.5,
      },
      'Running Club': {
        setsMin: 3,
        setsMax: 4,
        repsMin: 10,
        repsMax: 15,
        restSeconds: 50,
        targetRpe: 7.5,
        loadIntensityFactor: 0.82,
        weeklyProgressionPct: 2.0,
      },
    },
  },
  exerciseProgressionOverrides: DEFAULT_EXERCISE_PROGRESSION_MAP,
  suggestedWorkouts: DEFAULT_SUGGESTED_WORKOUTS,
};

export function loadWorkoutMasterConfig(): WorkoutMasterConfig {
  if (typeof window === 'undefined') return DEFAULT_WORKOUT_MASTER_CONFIG;
  try {
    const raw = window.localStorage.getItem(WORKOUT_MASTER_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_WORKOUT_MASTER_CONFIG;
    const parsed = JSON.parse(raw) as Partial<WorkoutMasterConfig>;
    return {
      version: parsed.version || 1,
      updatedAtIso: parsed.updatedAtIso || new Date().toISOString(),
      questionnaireSettings: {
        ...DEFAULT_WORKOUT_MASTER_CONFIG.questionnaireSettings,
        ...(parsed.questionnaireSettings || {}),
      },
      aiBiometricParameters: {
        sexMultipliers: {
          ...DEFAULT_WORKOUT_MASTER_CONFIG.aiBiometricParameters.sexMultipliers,
          ...(parsed.aiBiometricParameters?.sexMultipliers || {}),
        },
        bodyweightScaling: {
          ...DEFAULT_WORKOUT_MASTER_CONFIG.aiBiometricParameters.bodyweightScaling,
          ...(parsed.aiBiometricParameters?.bodyweightScaling || {}),
        },
        heightLeverageScaling: {
          ...DEFAULT_WORKOUT_MASTER_CONFIG.aiBiometricParameters.heightLeverageScaling,
          ...(parsed.aiBiometricParameters?.heightLeverageScaling || {}),
        },
        ageRecoveryModifiers: {
          ...DEFAULT_WORKOUT_MASTER_CONFIG.aiBiometricParameters.ageRecoveryModifiers,
          ...(parsed.aiBiometricParameters?.ageRecoveryModifiers || {}),
        },
        experienceMultipliers: {
          ...DEFAULT_WORKOUT_MASTER_CONFIG.aiBiometricParameters.experienceMultipliers,
          ...(parsed.aiBiometricParameters?.experienceMultipliers || {}),
        },
        goalParameterProfiles: {
          ...DEFAULT_WORKOUT_MASTER_CONFIG.aiBiometricParameters.goalParameterProfiles,
          ...(parsed.aiBiometricParameters?.goalParameterProfiles || {}),
        },
      },
      exerciseProgressionOverrides: {
        ...DEFAULT_EXERCISE_PROGRESSION_MAP,
        ...(parsed.exerciseProgressionOverrides || {}),
      },
      suggestedWorkouts:
        Array.isArray(parsed.suggestedWorkouts) && parsed.suggestedWorkouts.length > 0
          ? parsed.suggestedWorkouts
          : DEFAULT_SUGGESTED_WORKOUTS,
    };
  } catch {
    return DEFAULT_WORKOUT_MASTER_CONFIG;
  }
}

export function saveWorkoutMasterConfig(next: WorkoutMasterConfig): WorkoutMasterConfig {
  const stamped: WorkoutMasterConfig = {
    ...next,
    updatedAtIso: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(WORKOUT_MASTER_CONFIG_STORAGE_KEY, JSON.stringify(stamped));
      window.dispatchEvent(new CustomEvent(WORKOUT_MASTER_UPDATED_EVENT, { detail: stamped }));
    } catch {
      // ignore storage errors
    }
  }
  return stamped;
}

export function resetWorkoutMasterConfigToDefaults(): WorkoutMasterConfig {
  return saveWorkoutMasterConfig({
    ...DEFAULT_WORKOUT_MASTER_CONFIG,
    updatedAtIso: new Date().toISOString(),
  });
}

export function syncExerciseProgressionToCatalog(
  preset: PreselectedExercisePreset,
  progression: ExerciseWeightProgressionConfig
): PreselectedExercisePreset {
  return {
    ...preset,
    defaultWeightKgOverride:
      typeof preset.defaultWeightKgOverride === 'number'
        ? preset.defaultWeightKgOverride
        : progression.weightLevelIntermediateKg,
  };
}

export function saveUpdatedExerciseWithProgression(
  updatedPreset: PreselectedExercisePreset,
  progression: ExerciseWeightProgressionConfig,
  currentCatalogSeed?: PreselectedExercisePreset[]
): void {
  if (typeof window === 'undefined') return;
  const currentCatalog = readExerciseCatalogSafe(currentCatalogSeed);
  const exists = currentCatalog.some((p) => p.presetId === updatedPreset.presetId);
  const nextCatalog = exists
    ? currentCatalog.map((p) => (p.presetId === updatedPreset.presetId ? updatedPreset : p))
    : [updatedPreset, ...currentCatalog];
  try {
    window.localStorage.setItem(GLOBAL_EXERCISES_KEY, JSON.stringify(nextCatalog));
    window.dispatchEvent(new CustomEvent(ROUTINE_UPDATED_EVT, { detail: nextCatalog }));
  } catch {
    // ignore storage errors
  }

  const cfg = loadWorkoutMasterConfig();
  saveWorkoutMasterConfig({
    ...cfg,
    exerciseProgressionOverrides: {
      ...cfg.exerciseProgressionOverrides,
      [updatedPreset.presetId]: progression,
    },
  });
}

export function deleteExerciseFromCatalogAndMaster(
  presetId: string,
  currentCatalogSeed?: PreselectedExercisePreset[]
): void {
  if (typeof window === 'undefined') return;
  const currentCatalog = readExerciseCatalogSafe(currentCatalogSeed);
  const nextCatalog = currentCatalog.filter((p) => p.presetId !== presetId);
  try {
    window.localStorage.setItem(GLOBAL_EXERCISES_KEY, JSON.stringify(nextCatalog));
    window.dispatchEvent(new CustomEvent(ROUTINE_UPDATED_EVT, { detail: nextCatalog }));
  } catch {
    // ignore
  }
  const cfg = loadWorkoutMasterConfig();
  const nextProgression = { ...cfg.exerciseProgressionOverrides };
  delete nextProgression[presetId];
  const nextSuggested = cfg.suggestedWorkouts.map((tpl) => ({
    ...tpl,
    presetIds: tpl.presetIds.filter((id) => id !== presetId),
  }));
  saveWorkoutMasterConfig({
    ...cfg,
    exerciseProgressionOverrides: nextProgression,
    suggestedWorkouts: nextSuggested,
  });
}

export function hashDeterministicSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function getExerciseProgressionConfig(
  presetId: string,
  preset?: PreselectedExercisePreset,
  config?: WorkoutMasterConfig
): ExerciseWeightProgressionConfig {
  const cfg = config || loadWorkoutMasterConfig();
  const existing = cfg.exerciseProgressionOverrides[presetId];
  if (existing) return existing;
  const def = DEFAULT_EXERCISE_PROGRESSION_MAP[presetId];
  if (def) return def;
  const baseWeight =
    typeof preset?.defaultWeightKgOverride === 'number'
      ? preset.defaultWeightKgOverride
      : preset?.weightScalingType === 'fixed_kg'
        ? preset.weightFactor
        : preset?.weightScalingType === 'bodyweight'
          ? 0
          : 40;
  return {
    presetId,
    weightLevelBeginnerKg: Math.round(baseWeight * 0.65 * 2) / 2,
    weightLevelIntermediateKg: Math.round(baseWeight * 2) / 2,
    weightLevelAdvancedKg: Math.round(baseWeight * 1.35 * 2) / 2,
    bodyweightRatio: baseWeight > 0 ? Number((baseWeight / 78).toFixed(2)) : 0,
    progressionMode: 'kg_per_week',
    weeklyIncreaseKg: baseWeight > 0 ? (baseWeight >= 70 ? 2.5 : 1.5) : 0,
    weeklyIncreasePct: 2.5,
    deloadEveryWeeks: 4,
    aiSelectable: true,
  };
}

export interface BiometricClientProfileInput {
  uid?: string;
  displayName?: string;
  sex?: 'Male' | 'Female' | 'Prefer not to say' | 'Unknown';
  age?: number;
  heightCm?: number;
  baselineWeightKg?: number;
  dailyActivityLevel?: string;
  primaryGoal: MemberGoal;
  selectedGoals?: MemberGoal[];
  preferredTrainingDaysPerWeek?: number;
  baselineSquatKg?: number;
  baselineDeadliftKg?: number;
  baselineBenchPressKg?: number;
  baselineOverheadPressKg?: number;
  targetDailyCalories?: number;
  targetWeightKg?: number;
  targetSquatKg?: number;
  targetBenchKg?: number;
  targetDeadliftKg?: number;
  targetFiveKmSeconds?: number;
  customExerciseWeightsKg?: Record<string, number>;
  customExerciseSets?: Record<string, number>;
  customExerciseReps?: Record<string, number>;
}

export function inferExperienceTierFromProfile(
  profile: BiometricClientProfileInput
): 'Beginner' | 'Intermediate' | 'Advanced' {
  const bw = Math.max(45, profile.baselineWeightKg || 78);
  const squatRatio = (profile.baselineSquatKg || 0) / bw;
  const benchRatio = (profile.baselineBenchPressKg || 0) / bw;
  const deadliftRatio = (profile.baselineDeadliftKg || 0) / bw;
  const maxRatio = Math.max(squatRatio, benchRatio * 1.25, deadliftRatio * 0.85);
  if (maxRatio >= 1.45) return 'Advanced';
  if (maxRatio <= 0.72 && (profile.baselineSquatKg || 0) > 0) return 'Beginner';
  if (
    profile.dailyActivityLevel?.includes('Sedentary') &&
    (!profile.baselineSquatKg || profile.baselineSquatKg <= 55)
  ) {
    return 'Beginner';
  }
  return 'Intermediate';
}

export function getNormalizedSelectedGoals(profile: {
  primaryGoal: MemberGoal;
  selectedGoals?: MemberGoal[];
}): MemberGoal[] {
  const cfg = loadWorkoutMasterConfig();
  const base = Array.isArray(profile.selectedGoals) && profile.selectedGoals.length > 0
    ? profile.selectedGoals
    : [profile.primaryGoal];
  const deduped = Array.from(new Set(base.filter(Boolean))) as MemberGoal[];
  if (!cfg.questionnaireSettings.allowMultipleGoals) {
    return [deduped[0] || profile.primaryGoal];
  }
  return deduped.slice(0, Math.max(1, cfg.questionnaireSettings.maxSelectableGoals));
}

export function blendGoalParameterProfiles(
  goals: MemberGoal[],
  config: WorkoutMasterConfig
): GoalParameterProfile & { label: string } {
  const validGoals: MemberGoal[] =
    goals.length > 0 ? goals : ['Strength Training'];
  const strategy = config.questionnaireSettings.multiGoalBlendingStrategy;

  const profiles = validGoals.map(
    (g) =>
      config.aiBiometricParameters.goalParameterProfiles[g] ||
      config.aiBiometricParameters.goalParameterProfiles['Strength Training']
  );

  const weights = validGoals.map((_, idx) => {
    if (validGoals.length === 1) return 1;
    if (strategy === 'primary_70_secondary_30') {
      return idx === 0 ? 0.7 : 0.3 / (validGoals.length - 1);
    }
    return 1 / validGoals.length;
  });

  const weightedAvg = (getter: (p: GoalParameterProfile) => number) =>
    profiles.reduce((sum, p, idx) => sum + getter(p) * weights[idx], 0);

  return {
    setsMin: Math.round(weightedAvg((p) => p.setsMin)),
    setsMax: Math.round(weightedAvg((p) => p.setsMax)),
    repsMin: Math.round(weightedAvg((p) => p.repsMin)),
    repsMax: Math.round(weightedAvg((p) => p.repsMax)),
    restSeconds: Math.round(weightedAvg((p) => p.restSeconds) / 5) * 5,
    targetRpe: Number(weightedAvg((p) => p.targetRpe).toFixed(1)),
    loadIntensityFactor: Number(weightedAvg((p) => p.loadIntensityFactor).toFixed(2)),
    weeklyProgressionPct: Number(weightedAvg((p) => p.weeklyProgressionPct).toFixed(1)),
    label: validGoals.join(' + '),
  };
}

export function roundWeightClean(kg: number): number {
  if (kg <= 0) return 0;
  if (kg < 12) return Math.round(kg * 2) / 2;
  return Math.max(2.5, Math.round(kg / 2.5) * 2.5);
}

export function computeBiometricExercisePrescription(params: {
  preset: PreselectedExercisePreset;
  profile: BiometricClientProfileInput;
  config?: WorkoutMasterConfig;
  intensityBiasPct?: number;
  experienceOverride?: 'Beginner' | 'Intermediate' | 'Advanced';
}): {
  sets: number;
  reps: number;
  weightKg: number;
  restSeconds: number;
  weeklyWeightIncreaseKg: number;
  weekProgression: { week1Kg: number; week2Kg: number; week3Kg: number; week4Kg: number };
  biometricBasisSummary: string;
} {
  const { preset, profile } = params;
  const cfg = params.config || loadWorkoutMasterConfig();
  const progression = getExerciseProgressionConfig(preset.presetId, preset, cfg);
  const ai = cfg.aiBiometricParameters;

  const selectedGoals = getNormalizedSelectedGoals(profile);
  const goalBlend = blendGoalParameterProfiles(selectedGoals, cfg);
  const sex =
    profile.sex && profile.sex !== 'Unknown' ? profile.sex : 'Prefer not to say';
  const sexMod = ai.sexMultipliers[sex] || ai.sexMultipliers['Prefer not to say'];

  const bw = Math.max(40, Math.min(200, Number(profile.baselineWeightKg) || 78));
  const heightCm = Math.max(135, Math.min(225, Number(profile.heightCm) || 175));
  const age = Math.max(14, Math.min(90, Number(profile.age) || 30));
  const expTier = params.experienceOverride || inferExperienceTierFromProfile(profile);
  const expMult = ai.experienceMultipliers[expTier] || 1.0;

  // Determine upper vs lower for bodyweight scaling & height leverage
  const isLower =
    preset.groupCategory === 'Legs & Glutes' ||
    preset.mappedCommonExercise === 'Barbell Back Squat' ||
    preset.mappedCommonExercise === 'Trap-Bar Deadlift' ||
    preset.mappedCommonExercise === 'Romanian Deadlift (RDL)' ||
    preset.mappedCommonExercise === 'Barbell Hip Thrust' ||
    preset.mappedCommonExercise === 'Dumbbell Bulgarian Split Squat' ||
    preset.mappedCommonExercise === 'Kettlebell Front Rack Squat';

  const isRunning = preset.groupCategory === 'Running & Endurance';

  // Weight scaling relative to reference weight
  const slope = isLower
    ? ai.bodyweightScaling.lowerBodyScaleSlope
    : ai.bodyweightScaling.upperBodyScaleSlope;
  const rawBwRatio = bw / Math.max(45, ai.bodyweightScaling.referenceWeightKg);
  const bwFactor = 1 + (rawBwRatio - 1) * slope;

  // Height leverage modifier
  let heightMod = 1.0;
  let heightRepsAdj = 0;
  if (heightCm >= ai.heightLeverageScaling.tallThresholdCm) {
    if (
      preset.mappedCommonExercise === 'Barbell Back Squat' ||
      preset.mappedCommonExercise === 'Trap-Bar Deadlift' ||
      preset.mappedCommonExercise === 'Romanian Deadlift (RDL)'
    ) {
      heightMod = ai.heightLeverageScaling.tallSquatDeadliftLoadModifier;
      heightRepsAdj = ai.heightLeverageScaling.tallRepsBuffer;
    }
  } else if (heightCm <= ai.heightLeverageScaling.shortThresholdCm) {
    heightMod = ai.heightLeverageScaling.shortStrengthBonus;
  }

  // Age recovery modifiers
  let ageRestMult = ai.ageRecoveryModifiers.age30to45RestMult;
  let ageVolumeMult = 1.0;
  if (age < 30) {
    ageRestMult = ai.ageRecoveryModifiers.under30RestMult;
  } else if (age > 45) {
    ageRestMult = ai.ageRecoveryModifiers.over45RestMult;
    ageVolumeMult = ai.ageRecoveryModifiers.over45VolumeMult;
  }

  // Calculate base weight
  let weightKg = 0;
  if (
    profile.customExerciseWeightsKg &&
    typeof profile.customExerciseWeightsKg[preset.presetId] === 'number'
  ) {
    weightKg = Math.max(0, profile.customExerciseWeightsKg[preset.presetId]);
  } else if (isRunning || preset.weightScalingType === 'bodyweight') {
    weightKg = 0;
  } else {
    // Combine benchmark if available with Admin Weight Level / Biometric Curve
    const expLevelWeight =
      expTier === 'Beginner'
        ? progression.weightLevelBeginnerKg
        : expTier === 'Advanced'
          ? progression.weightLevelAdvancedKg
          : progression.weightLevelIntermediateKg;

    let benchmarkWeight = 0;
    if (preset.weightScalingType === 'squat_pct' && profile.baselineSquatKg) {
      benchmarkWeight = profile.baselineSquatKg * preset.weightFactor;
    } else if (preset.weightScalingType === 'deadlift_pct' && profile.baselineDeadliftKg) {
      benchmarkWeight = profile.baselineDeadliftKg * preset.weightFactor;
    } else if (preset.weightScalingType === 'bench_pct' && profile.baselineBenchPressKg) {
      benchmarkWeight = profile.baselineBenchPressKg * preset.weightFactor;
    } else if (preset.weightScalingType === 'ohp_pct' && profile.baselineOverheadPressKg) {
      benchmarkWeight = profile.baselineOverheadPressKg * preset.weightFactor;
    }

    const biometricDerivedWeight =
      (expLevelWeight > 0 ? expLevelWeight : bw * Math.max(0.15, progression.bodyweightRatio)) *
      bwFactor *
      sexMod.loadMultiplier *
      heightMod *
      goalBlend.loadIntensityFactor *
      ((params.intensityBiasPct || 100) / 100);

    // Blend explicit benchmark (if set) with biometric AI prescription so sex/height/weight/multi-goal always matter
    const combinedRaw =
      benchmarkWeight > 0
        ? benchmarkWeight * 0.62 * goalBlend.loadIntensityFactor * heightMod +
          biometricDerivedWeight * 0.38
        : biometricDerivedWeight * expMult;

    weightKg = roundWeightClean(Math.min(350, Math.max(2.5, combinedRaw)));
  }

  // Calculate sets & reps
  const customSets = profile.customExerciseSets?.[preset.presetId];
  const customReps = profile.customExerciseReps?.[preset.presetId];

  const baseGoalSets = Math.round(
    ((goalBlend.setsMin + goalBlend.setsMax) / 2) * sexMod.volumeMultiplier * ageVolumeMult
  );
  const sets =
    typeof customSets === 'number'
      ? Math.max(1, Math.min(12, Math.round(customSets)))
      : isRunning
        ? preset.defaultSets
        : Math.max(2, Math.min(6, Math.round((preset.defaultSets * 0.4 + baseGoalSets * 0.6))));

  const baseGoalReps = Math.round((goalBlend.repsMin + goalBlend.repsMax) / 2) + heightRepsAdj;
  const reps =
    typeof customReps === 'number'
      ? Math.max(1, Math.min(100, Math.round(customReps)))
      : isRunning
        ? preset.defaultReps
        : Math.max(3, Math.min(25, Math.round(preset.defaultReps * 0.35 + baseGoalReps * 0.65)));

  const restSeconds = isRunning
    ? preset.defaultRestSeconds
    : Math.max(
        35,
        Math.min(
          210,
          Math.round(
            ((preset.defaultRestSeconds * 0.4 + goalBlend.restSeconds * 0.6) *
              sexMod.restMultiplier *
              ageRestMult) /
              5
          ) * 5
        )
      );

  // Weekly progression (Week 1 -> Week 4)
  const weeklyIncKg =
    weightKg <= 0
      ? 0
      : progression.progressionMode === 'pct_per_week'
        ? Math.max(1, roundWeightClean((weightKg * progression.weeklyIncreasePct) / 100))
        : progression.weeklyIncreaseKg;

  const week1Kg = weightKg;
  const week2Kg = weightKg > 0 ? roundWeightClean(weight1OrZero(weightKg + weeklyIncKg)) : 0;
  const week3Kg = weightKg > 0 ? roundWeightClean(weight1OrZero(weightKg + weeklyIncKg * 2)) : 0;
  const week4Kg =
    weightKg > 0
      ? progression.deloadEveryWeeks === 4
        ? roundWeightClean(weightKg * 0.85)
        : roundWeightClean(weight1OrZero(weightKg + weeklyIncKg * 3))
      : 0;

  const biometricBasisSummary = `${sex} · ${bw}kg · ${heightCm}cm · ${expTier} · ${selectedGoals.join('+')}`;

  return {
    sets,
    reps,
    weightKg,
    restSeconds,
    weeklyWeightIncreaseKg: Number(weeklyIncKg.toFixed(2)),
    weekProgression: { week1Kg, week2Kg, week3Kg, week4Kg },
    biometricBasisSummary,
  };
}

function weight1OrZero(v: number): number {
  return v > 0 ? v : 0;
}

export function buildBespokeWeeklyRoutineForUser(params: {
  profile: BiometricClientProfileInput;
  trainingDays: DayOfWeekName[];
  overrideGoalFocus?: MemberGoal | 'Chest, Arms, Legs & Glutes Split';
  selectedGoalsOverride?: MemberGoal[];
  config?: WorkoutMasterConfig;
  catalog?: PreselectedExercisePreset[];
}): WeeklyRoutinePlanMap {
  const cfg = params.config || loadWorkoutMasterConfig();
  const globalCatalog = readExerciseCatalogSafe(params.catalog);
  const byId = (id: string): PreselectedExercisePreset =>
    globalCatalog.find((p) => p.presetId === id) ||
    globalCatalog[0] ||
    buildFallbackPreset(id);

  const emptyWeek: WeeklyRoutinePlanMap = {
    Monday: { day: 'Monday', focusTitle: 'Rest & Active Mobility', coachOrClientNote: '', exercises: [] },
    Tuesday: { day: 'Tuesday', focusTitle: 'Rest & Active Mobility', coachOrClientNote: '', exercises: [] },
    Wednesday: { day: 'Wednesday', focusTitle: 'Rest & Active Mobility', coachOrClientNote: '', exercises: [] },
    Thursday: { day: 'Thursday', focusTitle: 'Rest & Active Mobility', coachOrClientNote: '', exercises: [] },
    Friday: { day: 'Friday', focusTitle: 'Rest & Active Mobility', coachOrClientNote: '', exercises: [] },
    Saturday: { day: 'Saturday', focusTitle: 'Rest & Active Mobility', coachOrClientNote: '', exercises: [] },
    Sunday: { day: 'Sunday', focusTitle: 'Sunday Recovery & Check-In', coachOrClientNote: '', exercises: [] },
  };

  const sortedSelectedDays = DAYS_OF_WEEK_LIST.filter((d) => params.trainingDays.includes(d));
  if (sortedSelectedDays.length === 0) return emptyWeek;

  const effectiveGoals: MemberGoal[] =
    params.selectedGoalsOverride && params.selectedGoalsOverride.length > 0
      ? params.selectedGoalsOverride
      : params.overrideGoalFocus && params.overrideGoalFocus !== 'Chest, Arms, Legs & Glutes Split'
        ? Array.from(
            new Set([
              params.overrideGoalFocus,
              ...(params.profile.selectedGoals || []).filter((g) => g !== params.overrideGoalFocus),
            ])
          )
        : getNormalizedSelectedGoals(params.profile);

  const clientProfileWithGoals: BiometricClientProfileInput = {
    ...params.profile,
    primaryGoal: effectiveGoals[0] || params.profile.primaryGoal,
    selectedGoals: effectiveGoals,
  };

  const activeTemplates = cfg.suggestedWorkouts.filter((t) => {
    if (!t.isActive) return false;
    if (t.sexFocus !== 'all' && params.profile.sex && params.profile.sex !== t.sexFocus) {
      return false;
    }
    const bw = params.profile.baselineWeightKg || 78;
    if (typeof t.minBodyweightKg === 'number' && bw < t.minBodyweightKg) return false;
    if (typeof t.maxBodyweightKg === 'number' && bw > t.maxBodyweightKg) return false;
    const ht = params.profile.heightCm || 175;
    if (typeof t.minHeightCm === 'number' && ht < t.minHeightCm) return false;
    if (typeof t.maxHeightCm === 'number' && ht > t.maxHeightCm) return false;
    return true;
  });

  // Deterministic per-user variation seed based on uid + sex + weight + height + goal list
  const seedKey = `${params.profile.uid || params.profile.displayName || 'client'}|${
    params.profile.sex || 'ns'
  }|${params.profile.baselineWeightKg || 78}|${params.profile.heightCm || 175}|${effectiveGoals.join(',')}`;
  const userSeed = hashDeterministicSeed(seedKey);

  // If explicit Chest, Arms, Legs & Glutes Split override is requested, blend those templates cleanly
  if (params.overrideGoalFocus === 'Chest, Arms, Legs & Glutes Split') {
    const splitDays = [
      {
        focusTitle: 'Chest & Arms Hypertrophy + Pressing Strength',
        note: 'Bespoke Chest, Arms & Upper Push calibrated to your biometrics.',
        presetIds: ['ca_bench_press', 'ca_incline_db_press', 'ca_weighted_dips', 'ca_ez_bar_bicep_curl', 'ca_cable_tricep_pushdown'],
        intensityBiasPct: 100,
      },
      {
        focusTitle: 'Legs & Glutes Compound Power',
        note: 'Squat, RDL, hip thrust, and split squats tailored to your height & bodyweight.',
        presetIds: ['lg_barbell_back_squat', 'lg_romanian_deadlift', 'lg_barbell_hip_thrust', 'lg_bulgarian_split_squat'],
        intensityBiasPct: 100,
      },
      {
        focusTitle: 'Back, Shoulders & Arm Definition',
        note: 'Upper V-taper pulling, overhead pressing, and arm finisher.',
        presetIds: ['bs_weighted_pullups', 'bs_overhead_barbell_press', 'bs_single_arm_db_row', 'bs_lateral_raise_facepull', 'ca_ez_bar_bicep_curl'],
        intensityBiasPct: 100,
      },
      {
        focusTitle: 'Glute & Hamstring Focus + Core Carries',
        note: 'Trap-bar hinge, hip thrust, front rack squats, and loaded carries.',
        presetIds: ['lg_trap_bar_deadlift', 'lg_barbell_hip_thrust', 'lg_kb_front_rack_squat', 'cc_heavy_farmers_carry'],
        intensityBiasPct: 100,
      },
    ];
    sortedSelectedDays.forEach((dayName, idx) => {
      const tpl = splitDays[idx % splitDays.length];
      emptyWeek[dayName] = {
        day: dayName,
        focusTitle: tpl.focusTitle,
        coachOrClientNote: tpl.note,
        exercises: tpl.presetIds.map((pid) =>
          buildPlannedItemWithBiometrics(byId(pid), clientProfileWithGoals, cfg, tpl.intensityBiasPct)
        ),
      };
    });
    return emptyWeek;
  }

  // Build ordered goal-weighted pool of templates across all selected goals
  const poolPerGoal = effectiveGoals.map((goal) => {
    const matching = activeTemplates.filter(
      (t) =>
        t.targetGoals.includes(goal) &&
        (t.recommendedDaysPerWeek.length === 0 ||
          t.recommendedDaysPerWeek.includes(sortedSelectedDays.length))
    );
    const fallbackMatching =
      matching.length > 0
        ? matching
        : activeTemplates.filter((t) => t.targetGoals.includes(goal));
    return fallbackMatching.length > 0 ? fallbackMatching : activeTemplates;
  });

  const isMultiGoal = effectiveGoals.length > 1;
  const strategy = cfg.questionnaireSettings.multiGoalBlendingStrategy;

  // Assemble the day slots proportionally across selected goals
  const assignedTemplates: Array<{ template: WorkoutMasterSuggestedTemplate; blendedSecondaryGoal?: MemberGoal }> = [];
  for (let i = 0; i < sortedSelectedDays.length; i++) {
    let goalIdx = i % effectiveGoals.length;
    if (strategy === 'primary_70_secondary_30' && isMultiGoal) {
      // e.g. out of 3 or 4 days: 2 days primary, 1 day secondary/hybrid
      goalIdx = i % 3 === 2 ? ((Math.floor(i / 3) % (effectiveGoals.length - 1)) + 1) : 0;
    }
    const candidates = poolPerGoal[goalIdx] || activeTemplates;
    // Pick template with deterministic offset per user + day index so users get unique splits
    const templateIdx = (Math.floor(i / effectiveGoals.length) + (userSeed % Math.max(1, candidates.length))) % candidates.length;
    const baseTpl = candidates[templateIdx] || DEFAULT_SUGGESTED_WORKOUTS[0];
    const secondaryGoal = isMultiGoal ? effectiveGoals[(goalIdx + 1) % effectiveGoals.length] : undefined;
    assignedTemplates.push({ template: baseTpl, blendedSecondaryGoal: secondaryGoal });
  }

  // Build each training day with bespoke exercises + hybrid goal finisher when multi-goal is active
  sortedSelectedDays.forEach((dayName, idx) => {
    const entry = assignedTemplates[idx];
    const tpl = entry.template;
    let chosenPresetIds = [...tpl.presetIds];

    // If multi-goal (>1 goal selected), inject/blend a goal-complementary exercise from the secondary goal & personalize order
    if (isMultiGoal && entry.blendedSecondaryGoal) {
      const secPool = globalCatalog.filter(
        (p) =>
          p.recommendedGoals.includes(entry.blendedSecondaryGoal!) &&
          !chosenPresetIds.includes(p.presetId)
      );
      if (secPool.length > 0) {
        const pickedSec = secPool[(userSeed + idx) % secPool.length];
        if (strategy === 'hybrid_circuit') {
          chosenPresetIds = [...chosenPresetIds.slice(0, 3), pickedSec.presetId];
        } else if (!chosenPresetIds.includes(pickedSec.presetId)) {
          chosenPresetIds = [...chosenPresetIds.slice(0, 4), pickedSec.presetId];
        }
      }
    }

    // Per-user deterministic accessory swap in same muscle category (if catalog has alternatives) for true uniqueness
    chosenPresetIds = chosenPresetIds.map((pid, exIdx) => {
      if (exIdx < 2) return pid; // Preserve core compound anchor lifts from Admin template
      const baseEx = byId(pid);
      const sameCategoryAlts = globalCatalog.filter(
        (c) =>
          c.groupCategory === baseEx.groupCategory &&
          c.presetId !== pid &&
          !chosenPresetIds.includes(c.presetId) &&
          effectiveGoals.some((g) => c.recommendedGoals.includes(g))
      );
      if (sameCategoryAlts.length > 0 && (userSeed + idx + exIdx) % 3 === 0) {
        return sameCategoryAlts[(userSeed + idx + exIdx) % sameCategoryAlts.length].presetId;
      }
      return pid;
    });

    const exercises: PlannedRoutineExerciseItem[] = chosenPresetIds.map((pid) =>
      buildPlannedItemWithBiometrics(byId(pid), clientProfileWithGoals, cfg, tpl.intensityBiasPct)
    );

    const day: PlannedDayRoutine = {
      day: dayName,
      focusTitle: isMultiGoal
        ? `${tpl.focusTitle} · Hybrid (${effectiveGoals.join(' + ')})`
        : tpl.focusTitle,
      coachOrClientNote: `${tpl.coachingNote} | Biometric Calibration: ${
        params.profile.sex || 'Neutral'
      }, ${params.profile.baselineWeightKg || 78}kg, ${params.profile.heightCm || 175}cm · ${
        effectiveGoals.length > 1 ? `Multi-Goal Blend: ${effectiveGoals.join(' + ')}` : effectiveGoals[0]
      }`,
      exercises,
    };
    emptyWeek[dayName] = day;
  });

  return emptyWeek;
}

function buildPlannedItemWithBiometrics(
  preset: PreselectedExercisePreset,
  profile: BiometricClientProfileInput,
  config: WorkoutMasterConfig,
  intensityBiasPct: number
): PlannedRoutineExerciseItem {
  const rx = computeBiometricExercisePrescription({
    preset,
    profile,
    config,
    intensityBiasPct,
  });

  const progressionNote =
    rx.weeklyWeightIncreaseKg > 0
      ? ` · +${rx.weeklyWeightIncreaseKg}kg/wk (Wk1 ${rx.weekProgression.week1Kg}→Wk2 ${rx.weekProgression.week2Kg}→Wk3 ${rx.weekProgression.week3Kg}kg)`
      : '';

  return {
    id: `plan_ex_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    presetId: preset.presetId,
    title: preset.title,
    mappedCommonExercise: preset.mappedCommonExercise as CommonExerciseName,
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
