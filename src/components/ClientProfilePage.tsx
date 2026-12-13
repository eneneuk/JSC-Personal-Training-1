import React, { useEffect, useMemo, useState } from 'react';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Award,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Download,
  Dumbbell,
  Edit3,
  Heart,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Ruler,
  Save,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  TrendingDown,
  TrendingUp,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { User } from 'firebase/auth';
import {
  Booking,
  CycleLogEntry,
  FitnessProgressEntry,
  MealScheduleEntry,
  MemberGoal,
  MemberProfile,
  RunLogEntry,
  SessionFootageClip,
  TeamSquadName,
  UserAccessTier,
  WorkoutLog,
  WorkoutTemplate,
} from '../types';
import { ProfileRunRideVaultSection } from './ProfileRunRideVaultSection';
import {
  ALL_TEST_DATA_CLEARED_EVENT,
  applySelectedWorkoutGoalAssumedCalories,
  AI_MEALS_UPDATED_EVENT,
  clearTestAiMealDataForUser,
  computeBalancedMacrosForCalories,
  getWorkoutGoalOptionByType,
  hasRestorableAiMealTestDataForUser,
  hasUserCompletedQuestionnaire,
  isGlobalTestDataClearedFlagActive,
  isTestAiMealEntry,
  loadClientUploadedAiMeals,
  mapMemberGoalToPrimaryGoalType,
  markUserQuestionnaireCompleted,
  PrimaryGoalType,
  readUnifiedDailyMacroTargets,
  reinstateTestAiMealDataForUser,
  syncUnifiedDailyMacroTargets,
  USER_QUESTIONNAIRE_UPDATED_EVENT,
} from '../utils/clientGoalMacroProfile';
import {
  ALL_DAYS_OF_WEEK,
  BaselineWorkoutSuggestion,
  buildBaselineWorkoutSuggestion,
  buildSuggestedWeeklyRoutineForProfile,
  ClientAddedExerciseRecord,
  ClientWorkoutRoutinePlannerTab,
  DayOfWeekName,
  getDefaultSelectedTrainingDays,
  loadAllClientAddedExercises,
  PlannedRoutineExerciseItem,
  saveAllClientAddedExercises,
  WeeklyRoutinePlanMap,
} from './ClientWorkoutRoutinePlannerTab';
import {
  readAllSavedWorkoutTemplates,
  WORKOUT_TEMPLATES_STORAGE_KEY,
} from './WorkoutTemplatesPanel';
import {
  canAutoTriggerPopup,
  loadAutomatedPopupConfig,
  recordPopupImpression,
} from '../utils/automatedPopupSettings';
import {
  getNormalizedSelectedGoals,
  loadWorkoutMasterConfig,
} from '../utils/workoutMasterConfig';

export interface WeeklyMeasurementCheckIn {
  id: string;
  weekSundayIso: string;
  loggedAtIso: string;
  weightKg: number;
  waistCm: number;
  hipsCm: number;
  chestCm: number;
  armCm?: number;
  thighCm?: number;
  bodyFatPct?: number;
  restingHrBpm?: number;
  squatBenchmarkKg: number;
  deadliftBenchmarkKg: number;
  benchPressBenchmarkKg: number;
  overheadPressKg?: number;
  plankHoldSeconds?: number;
  maxPushUps?: number;
  fiveKmTimeSeconds: number;
  weeklySessionsCompleted: number;
  sleepHoursAvg: number;
  readinessScore: number;
  nutritionAdherenceScore: number;
  clientNotes: string;
}

export interface ClientComprehensiveProfileData {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  age: number;
  sex: 'Male' | 'Female' | 'Prefer not to say' | 'Unknown';
  heightCm: number;
  occupation: string;
  dailyActivityLevel:
    | 'Sedentary (Desk / Office)'
    | 'Lightly Active (6k-8k steps)'
    | 'Moderately Active (8k-12k steps)'
    | 'Very Active (Manual / Physical Job)'
    | 'Unknown';
  averageSleepHours: number;
  stressLevelOneToTen: number;
  preferredTrainingDaysPerWeek: number;
  preferredSessionWindow: string;

  // Section 2: Original Goals & Motivation
  primaryGoal: MemberGoal;
  selectedGoals?: MemberGoal[];
  teamName: TeamSquadName;
  specific12WeekTarget: string;
  coreMotivationWhyNow: string;
  biggestPastObstacles: string;
  targetTimelineWeeks: number;
  targetWeightKg: number;
  targetWaistCm: number;
  targetSquatKg: number;
  targetDeadliftKg: number;
  targetBenchKg: number;
  targetFiveKmSeconds: number;

  // Section 3: Original Day-1 Baseline Anthropometrics (Locked for Trainer Benchmarking)
  baselineRecordedDateIso: string;
  baselineWeightKg: number;
  baselineWaistCm: number;
  baselineHipsCm: number;
  baselineChestCm: number;
  baselineArmCm: number;
  baselineThighCm: number;
  baselineBodyFatPct: number;
  baselineRestingHrBpm: number;

  // Section 4: Original Day-1 Strength, Cardio & Movement Benchmarks
  baselineSquatKg: number;
  baselineDeadliftKg: number;
  baselineBenchPressKg: number;
  baselineOverheadPressKg: number;
  baselineFiveKmSeconds: number;
  baselinePlankHoldSeconds: number;
  baselineMaxPushUps: number;
  movementScreeningNotes: string;

  // Section 5: Nutrition & PAR-Q Health Screening
  targetDailyCalories: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  dailyWaterLitresTarget: number;
  dietaryPreferencesOrAllergies: string;
  typicalEatingPatternNotes: string;
  injuriesOrJointNiggles: string;
  medicalConditionsOrMedications: string;
  parqClearedForExercise: boolean;

  // Section 6: Trainer Evaluation & Benchmark Commentary
  trainerEvaluationSummary: string;
  trainerNextBlockFocus: string;
  trainerBenchmarkStatus: 'Exceeding Target' | 'On Track' | 'Needs Adjustment' | 'Unknown';

  // Section 7: Longitudinal Weekly Sunday Check-Ins (Weight, Waist, Lifts, etc.)
  weeklyCheckIns: WeeklyMeasurementCheckIn[];
  lastWeeklyPromptDismissedSundayIso?: string;

  // Section 8: Collaborative Client & Coach Daily/Weekly Workout Routine Plan
  selectedTrainingDays?: DayOfWeekName[];
  plannedWeeklyRoutine?: WeeklyRoutinePlanMap;
  suggestedBaselineWorkout?: BaselineWorkoutSuggestion;
  customExerciseWeightsKg?: Record<string, number>;
  customExerciseSets?: Record<string, number>;
  customExerciseReps?: Record<string, number>;
  workoutRoutineChangeHistory?: WorkoutRoutineChangeHistoryEntry[];

  // Section 9: Original vs Amended Goal Questionnaire History
  originalQuestionnaireSnapshot?: ClientQuestionnaireVersionSnapshot;
  amendedQuestionnaireHistory?: ClientQuestionnaireVersionSnapshot[];

  // True when all test data was cleared and user has not yet furnished profile via Questionnaire/edits
  isBlankProfile?: boolean;

  // True when the user has completed the Full Client Goals Questionnaire
  completedFullGoalsQuestionnaire?: boolean;
}

export interface WorkoutRoutineChangeHistoryEntry {
  id: string;
  recordedAtIso: string;
  actor: 'Auto-Generated' | 'Trainer Admin' | 'Client';
  changeType:
    | 'auto_generated'
    | 'amendment'
    | 'suggestion'
    | 'exercise_added'
    | 'exercise_removed'
    | 'day_toggled';
  day?: DayOfWeekName;
  title: string;
  details: string;
  goalSplitLabel?: string;
  snapshotPlan?: WeeklyRoutinePlanMap;
  snapshotSelectedDays?: DayOfWeekName[];
}

export interface ClientQuestionnaireVersionSnapshot {
  versionId: string;
  versionNumber: number;
  versionLabel: string;
  recordedAtIso: string;
  primaryGoal: MemberGoal;
  selectedGoals?: MemberGoal[];
  specific12WeekTarget: string;
  coreMotivationWhyNow: string;
  biggestPastObstacles: string;
  preferredTrainingDaysPerWeek: number;
  preferredSessionWindow: string;
  dailyActivityLevel: string;
  averageSleepHours: number;
  stressLevelOneToTen: number;
  targetWeightKg: number;
  targetWaistCm: number;
  targetSquatKg: number;
  targetDeadliftKg: number;
  targetBenchKg: number;
  targetFiveKmSeconds: number;
  targetDailyCalories: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  dietaryPreferencesOrAllergies: string;
  typicalEatingPatternNotes: string;
  injuriesOrJointNiggles: string;
  medicalConditionsOrMedications: string;
  movementScreeningNotes: string;
  parqClearedForExercise: boolean;
  amendmentSummaryNote?: string;
}

export function createQuestionnaireSnapshotFromProfile(
  profile: ClientComprehensiveProfileData,
  options: {
    versionNumber: number;
    versionLabel: string;
    recordedAtIso: string;
    amendmentSummaryNote?: string;
  }
): ClientQuestionnaireVersionSnapshot {
  return {
    versionId: `q_ver_${profile.uid}_${options.versionNumber}_${Date.now()}`,
    versionNumber: options.versionNumber,
    versionLabel: options.versionLabel,
    recordedAtIso: options.recordedAtIso,
    primaryGoal: profile.primaryGoal,
    selectedGoals: getNormalizedSelectedGoals(profile),
    specific12WeekTarget: profile.specific12WeekTarget,
    coreMotivationWhyNow: profile.coreMotivationWhyNow,
    biggestPastObstacles: profile.biggestPastObstacles,
    preferredTrainingDaysPerWeek: profile.preferredTrainingDaysPerWeek,
    preferredSessionWindow: profile.preferredSessionWindow,
    dailyActivityLevel: profile.dailyActivityLevel,
    averageSleepHours: profile.averageSleepHours,
    stressLevelOneToTen: profile.stressLevelOneToTen,
    targetWeightKg: profile.targetWeightKg,
    targetWaistCm: profile.targetWaistCm,
    targetSquatKg: profile.targetSquatKg,
    targetDeadliftKg: profile.targetDeadliftKg,
    targetBenchKg: profile.targetBenchKg,
    targetFiveKmSeconds: profile.targetFiveKmSeconds,
    targetDailyCalories: profile.targetDailyCalories,
    targetProteinGrams: profile.targetProteinGrams,
    targetCarbsGrams: profile.targetCarbsGrams,
    targetFatGrams: profile.targetFatGrams,
    dietaryPreferencesOrAllergies: profile.dietaryPreferencesOrAllergies,
    typicalEatingPatternNotes: profile.typicalEatingPatternNotes,
    injuriesOrJointNiggles: profile.injuriesOrJointNiggles,
    medicalConditionsOrMedications: profile.medicalConditionsOrMedications,
    movementScreeningNotes: profile.movementScreeningNotes,
    parqClearedForExercise: profile.parqClearedForExercise,
    amendmentSummaryNote: options.amendmentSummaryNote,
  };
}

export const CLIENT_PROFILES_STORAGE_KEY = 'collett_comprehensive_client_profiles_v1';

/**
 * Computes the ISO date (YYYY-MM-DD) of the Sunday that started the current week.
 * - If today is Sunday, returns today's ISO date.
 * - If today is Monday–Saturday, returns the most recent Sunday's ISO date.
 */
export function getMostRecentSundayIso(referenceDate: Date = new Date()): string {
  const d = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const dayOfWeek = d.getDay(); // 0 = Sunday, 1 = Monday, ...
  d.setDate(d.getDate() - dayOfWeek);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatSecondsToMmSs(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return '00:00';
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.round(totalSeconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function parseMmSsToSeconds(mmSs: string, fallbackSeconds = 1680): number {
  const cleaned = mmSs.trim();
  if (cleaned.includes(':')) {
    const [mStr, sStr] = cleaned.split(':');
    const m = parseInt(mStr || '0', 10);
    const s = parseInt(sStr || '0', 10);
    if (!Number.isNaN(m) && !Number.isNaN(s)) {
      return Math.max(300, Math.min(5400, m * 60 + s));
    }
  }
  const asNum = parseFloat(cleaned);
  if (!Number.isNaN(asNum)) {
    return asNum < 120
      ? Math.max(300, Math.min(5400, Math.round(asNum * 60)))
      : Math.round(asNum);
  }
  return fallbackSeconds;
}

function buildDefaultProfileForMember(member: MemberProfile): ClientComprehensiveProfileData {
  const startWeight = member.currentWeightKg || 86;
  const targetWeight = member.targetWeightKg || 78;
  const isWeightLoss = member.goal === 'Weight Loss & Nutrition';
  const startWaist = isWeightLoss ? 96 : 88;
  const targetWaist = isWeightLoss ? 84 : 81;

  return {
    uid: member.uid,
    displayName: member.displayName || 'Club Member',
    email: member.email || `${member.uid.slice(0, 10)}@collett-pt-client.co.uk`,
    phone: '07700 900412',
    emergencyContactName: 'Alex Partner (Spouse)',
    emergencyContactPhone: '07700 900899',
    age: 34,
    sex: 'Male',
    heightCm: 178,
    occupation: 'Project Manager (Hybrid Desk & Site)',
    dailyActivityLevel: 'Lightly Active (6k-8k steps)',
    averageSleepHours: 7,
    stressLevelOneToTen: 5,
    preferredTrainingDaysPerWeek: 3,
    preferredSessionWindow: 'Early Mornings (6:30am - 8:00am) & Evenings (7:00pm)',

    primaryGoal: member.goal || 'Strength Training',
    teamName: member.teamName || 'Iron Barbell Squad',
    specific12WeekTarget:
      member.specificGoalTarget ||
      'Drop 8kg of body fat, reduce waist by 10cm, and hit a 140kg Trap-Bar Deadlift for 5 clean reps.',
    coreMotivationWhyNow:
      'Want sustainable energy for family life, stronger posture after desk hours, and measurable strength progression every month.',
    biggestPastObstacles:
      'Inconsistent mid-week nutrition when travelling for work and skipping sessions without coach accountability.',
    targetTimelineWeeks: 12,
    targetWeightKg: targetWeight,
    targetWaistCm: targetWaist,
    targetSquatKg: 120,
    targetDeadliftKg: 145,
    targetBenchKg: 90,
    targetFiveKmSeconds: 1500, // 25:00

    baselineRecordedDateIso: '2026-09-06',
    baselineWeightKg: startWeight + 3,
    baselineWaistCm: startWaist + 4,
    baselineHipsCm: 104,
    baselineChestCm: 102,
    baselineArmCm: 35,
    baselineThighCm: 58,
    baselineBodyFatPct: 24,
    baselineRestingHrBpm: 66,

    baselineSquatKg: 85,
    baselineDeadliftKg: 105,
    baselineBenchPressKg: 65,
    baselineOverheadPressKg: 42,
    baselineFiveKmSeconds: 1770, // 29:30
    baselinePlankHoldSeconds: 75,
    baselineMaxPushUps: 18,
    movementScreeningNotes:
      'Mild left ankle dorsiflexion restriction; strong hip hinge mechanics; responds well to box squat depth cues.',

    targetDailyCalories: member.targetDailyCalories || 2250,
    targetProteinGrams: member.targetProteinGrams || 175,
    targetCarbsGrams: member.targetCarbsGrams || 210,
    targetFatGrams: member.targetFatGrams || 70,
    dailyWaterLitresTarget: 3,
    dietaryPreferencesOrAllergies: 'High-protein whole foods; no food allergies.',
    typicalEatingPatternNotes:
      '3 main meals + post-training protein shake; aims to prep lunches on Sundays.',
    injuriesOrJointNiggles:
      'Occasional tight lower back after long drives; cleared for full barbell & kettlebell loading.',
    medicalConditionsOrMedications: 'None declared.',
    parqClearedForExercise: true,

    trainerEvaluationSummary:
      member.coachPersonalNote ||
      'Consistent progression across compound lifts and waist reduction over the first 6 weeks. Bracing and tempo control have improved markedly.',
    trainerNextBlockFocus:
      'Increase Trap-Bar Deadlift working sets by +5kg, maintain 175g/day protein floor, and complete Sunday morning waist/weight check-ins.',
    trainerBenchmarkStatus: 'On Track',

    weeklyCheckIns: [
      {
        id: `wk_${member.uid}_1`,
        weekSundayIso: '2026-09-06',
        loggedAtIso: '2026-09-06',
        weightKg: startWeight + 3,
        waistCm: startWaist + 4,
        hipsCm: 104,
        chestCm: 102,
        armCm: 35,
        thighCm: 58,
        bodyFatPct: 24,
        squatBenchmarkKg: 85,
        deadliftBenchmarkKg: 105,
        benchPressBenchmarkKg: 65,
        fiveKmTimeSeconds: 1770,
        weeklySessionsCompleted: 3,
        sleepHoursAvg: 6.8,
        readinessScore: 7,
        nutritionAdherenceScore: 8,
        clientNotes: 'Week 1 Baseline recorded at Collett Studio assessment.',
      },
      {
        id: `wk_${member.uid}_2`,
        weekSundayIso: '2026-09-27',
        loggedAtIso: '2026-09-27',
        weightKg: startWeight + 1.5,
        waistCm: startWaist + 2,
        hipsCm: 103,
        chestCm: 102,
        armCm: 35.5,
        thighCm: 58,
        bodyFatPct: 22.8,
        squatBenchmarkKg: 95,
        deadliftBenchmarkKg: 115,
        benchPressBenchmarkKg: 70,
        fiveKmTimeSeconds: 1695,
        weeklySessionsCompleted: 3,
        sleepHoursAvg: 7.2,
        readinessScore: 8,
        nutritionAdherenceScore: 8,
        clientNotes: 'Feeling much stronger on barbell squats; belt notch down by 1 hole.',
      },
      {
        id: `wk_${member.uid}_3`,
        weekSundayIso: '2026-10-18',
        loggedAtIso: '2026-10-18',
        weightKg: startWeight,
        waistCm: startWaist,
        hipsCm: 101.5,
        chestCm: 103,
        armCm: 36,
        thighCm: 58.5,
        bodyFatPct: 21.5,
        squatBenchmarkKg: 102,
        deadliftBenchmarkKg: 125,
        benchPressBenchmarkKg: 75,
        fiveKmTimeSeconds: 1630,
        weeklySessionsCompleted: 4,
        sleepHoursAvg: 7.5,
        readinessScore: 9,
        nutritionAdherenceScore: 9,
        clientNotes: 'Hit 125kg Trap-Bar Deadlift smoothly and attended Saturday parkrun.',
      },
    ],
    originalQuestionnaireSnapshot: {
      versionId: `q_orig_${member.uid}`,
      versionNumber: 1,
      versionLabel: 'Original Day-1 Intake Questionnaire',
      recordedAtIso: '2026-09-06',
      primaryGoal: member.goal || 'Strength Training',
      specific12WeekTarget:
        member.specificGoalTarget ||
        'Drop 6kg of body fat, reduce waist by 7cm, and build confident barbell technique across Squat, Bench & Deadlift.',
      coreMotivationWhyNow:
        'Want sustainable energy for family life, stronger posture after desk hours, and measurable strength progression every month.',
      biggestPastObstacles:
        'Inconsistent mid-week nutrition when travelling for work and skipping sessions without coach accountability.',
      preferredTrainingDaysPerWeek: 2,
      preferredSessionWindow: 'Evenings (6:00pm - 8:00pm)',
      dailyActivityLevel: 'Sedentary (Desk / Office)',
      averageSleepHours: 6.5,
      stressLevelOneToTen: 6,
      targetWeightKg: targetWeight + 2,
      targetWaistCm: targetWaist + 3,
      targetSquatKg: 105,
      targetDeadliftKg: 130,
      targetBenchKg: 80,
      targetFiveKmSeconds: 1620,
      targetDailyCalories: 2300,
      targetProteinGrams: 150,
      targetCarbsGrams: 220,
      targetFatGrams: 75,
      dietaryPreferencesOrAllergies: 'High-protein balanced omnivore; no food allergies.',
      typicalEatingPatternNotes:
        'Usually skips breakfast, grabs a meal deal lunch, and eats larger evening meals.',
      injuriesOrJointNiggles:
        'Mild left ankle stiffness from an old sprain; occasional lower-back tightness after long drives.',
      medicalConditionsOrMedications: 'None declared.',
      movementScreeningNotes:
        'Good hip hinge mechanics; benefits from heel elevation on barbell squats.',
      parqClearedForExercise: true,
      amendmentSummaryNote: 'Initial intake baseline submitted prior to first studio block.',
    },
    amendedQuestionnaireHistory: [
      {
        versionId: `q_amend_${member.uid}_v2`,
        versionNumber: 2,
        versionLabel: 'Amended Questionnaire (Client Updated)',
        recordedAtIso: '2026-10-18',
        primaryGoal: member.goal || 'Strength Training',
        specific12WeekTarget:
          member.specificGoalTarget ||
          'Drop 8kg of body fat, reduce waist by 10cm, and hit a 140kg Trap-Bar Deadlift for 5 clean reps.',
        coreMotivationWhyNow:
          'Want sustainable energy for family life, stronger posture after desk hours, and measurable strength progression every month.',
        biggestPastObstacles:
          'Inconsistent mid-week nutrition when travelling for work and skipping sessions without coach accountability.',
        preferredTrainingDaysPerWeek: 3,
        preferredSessionWindow: 'Early Mornings (6:30am - 8:00am) & Evenings (7:00pm)',
        dailyActivityLevel: 'Lightly Active (6k-8k steps)',
        averageSleepHours: 7,
        stressLevelOneToTen: 5,
        targetWeightKg: targetWeight,
        targetWaistCm: targetWaist,
        targetSquatKg: 120,
        targetDeadliftKg: 145,
        targetBenchKg: 90,
        targetFiveKmSeconds: 1500,
        targetDailyCalories: member.targetDailyCalories || 2150,
        targetProteinGrams: member.targetProteinGrams || 175,
        targetCarbsGrams: member.targetCarbsGrams || 195,
        targetFatGrams: member.targetFatGrams || 65,
        dietaryPreferencesOrAllergies: 'High-protein balanced omnivore; no food allergies.',
        typicalEatingPatternNotes:
          'High-protein Greek yoghurt breakfast at 7:30am, batch-prepped chicken/rice lunch, family dinner at 7:00pm.',
        injuriesOrJointNiggles:
          'Mild left ankle stiffness resolved with warm-up drills; zero lower-back tightness.',
        medicalConditionsOrMedications: 'None declared.',
        movementScreeningNotes:
          'Good hip hinge mechanics; hitting full depth on barbell squats comfortably.',
        parqClearedForExercise: true,
        amendmentSummaryNote:
          'Amended training frequency from 2 to 3 days/week, updated target weight/waist & lift targets, and refined daily calorie/protein targets.',
      },
    ],
  };
}

export function buildBlankClearedProfileForMember(
  member: Partial<MemberProfile> & { uid: string }
): ClientComprehensiveProfileData {
  return {
    uid: member.uid,
    displayName: member.displayName || 'Unknown',
    email: member.email || 'Unknown',
    phone: 'Unknown',
    emergencyContactName: 'Unknown',
    emergencyContactPhone: 'Unknown',
    age: 0,
    sex: 'Unknown',
    heightCm: 0,
    occupation: 'Unknown',
    dailyActivityLevel: 'Unknown',
    averageSleepHours: 0,
    stressLevelOneToTen: 0,
    preferredTrainingDaysPerWeek: 0,
    preferredSessionWindow: 'Unknown',

    primaryGoal: (member.goal as MemberGoal) || 'Strength Training',
    selectedGoals: [],
    teamName: (member.teamName as TeamSquadName) || 'Iron Barbell Squad',
    specific12WeekTarget: 'Unknown',
    coreMotivationWhyNow: 'Unknown',
    biggestPastObstacles: 'Unknown',
    targetTimelineWeeks: 0,
    targetWeightKg: 0,
    targetWaistCm: 0,
    targetSquatKg: 0,
    targetDeadliftKg: 0,
    targetBenchKg: 0,
    targetFiveKmSeconds: 0,

    baselineRecordedDateIso: 'Unknown',
    baselineWeightKg: 0,
    baselineWaistCm: 0,
    baselineHipsCm: 0,
    baselineChestCm: 0,
    baselineArmCm: 0,
    baselineThighCm: 0,
    baselineBodyFatPct: 0,
    baselineRestingHrBpm: 0,

    baselineSquatKg: 0,
    baselineDeadliftKg: 0,
    baselineBenchPressKg: 0,
    baselineOverheadPressKg: 0,
    baselineFiveKmSeconds: 0,
    baselinePlankHoldSeconds: 0,
    baselineMaxPushUps: 0,
    movementScreeningNotes: 'Unknown',

    targetDailyCalories: 0,
    targetProteinGrams: 0,
    targetCarbsGrams: 0,
    targetFatGrams: 0,
    dailyWaterLitresTarget: 0,
    dietaryPreferencesOrAllergies: 'Unknown',
    typicalEatingPatternNotes: 'Unknown',
    injuriesOrJointNiggles: 'Unknown',
    medicalConditionsOrMedications: 'Unknown',
    parqClearedForExercise: false,

    trainerEvaluationSummary: 'Unknown',
    trainerNextBlockFocus: 'Unknown',
    trainerBenchmarkStatus: 'Unknown',

    weeklyCheckIns: [],
    selectedTrainingDays: [],
    plannedWeeklyRoutine: undefined,
    suggestedBaselineWorkout: undefined,
    workoutRoutineChangeHistory: [],
    originalQuestionnaireSnapshot: undefined,
    amendedQuestionnaireHistory: [],
    isBlankProfile: true,
  };
}

export function loadAllClientComprehensiveProfiles(
  members: MemberProfile[]
): Record<string, ClientComprehensiveProfileData> {
  const isCleared = isGlobalTestDataClearedFlagActive();
  const defaults: Record<string, ClientComprehensiveProfileData> = {};
  for (const m of members) {
    defaults[m.uid] = isCleared
      ? buildBlankClearedProfileForMember(m)
      : buildDefaultProfileForMember(m);
  }
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(CLIENT_PROFILES_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, ClientComprehensiveProfileData>;
    const merged: Record<string, ClientComprehensiveProfileData> = { ...defaults };
    Object.keys(parsed).forEach((uid) => {
      const def = defaults[uid];
      const saved = parsed[uid];
      if (!saved) return;
      if (saved.isBlankProfile) {
        merged[uid] = {
          ...(def || saved),
          ...saved,
        };
        return;
      }
      merged[uid] = {
        ...(def || saved),
        ...saved,
        originalQuestionnaireSnapshot:
          saved.originalQuestionnaireSnapshot ||
          (isCleared ? undefined : def?.originalQuestionnaireSnapshot) ||
          (isCleared
            ? undefined
            : createQuestionnaireSnapshotFromProfile(saved, {
                versionNumber: 1,
                versionLabel: 'Original Day-1 Intake Questionnaire',
                recordedAtIso: saved.baselineRecordedDateIso || '2026-09-06',
                amendmentSummaryNote: 'Original Day-1 Intake Questionnaire.',
              })),
        amendedQuestionnaireHistory:
          saved.amendedQuestionnaireHistory ||
          (isCleared ? [] : def?.amendedQuestionnaireHistory) ||
          [],
      };
    });
    return merged;
  } catch {
    return defaults;
  }
}

export function saveAllClientComprehensiveProfiles(
  store: Record<string, ClientComprehensiveProfileData>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLIENT_PROFILES_STORAGE_KEY, JSON.stringify(store));
    window.dispatchEvent(new CustomEvent('jsc-weekly-statistics-updated', { detail: store }));
  } catch {
    // ignore storage quota errors
  }
}

export function parseWeeklySessionsToCount(
  weeklySessions?: string | null,
  fallback: number = 3
): number {
  if (!weeklySessions) return fallback;
  const match = String(weeklySessions).match(/(\d+)/);
  if (match && match[1]) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 7) {
      return parsed;
    }
  }
  return fallback;
}

interface SavedOriginalQuestionnaireSnapshot {
  uid?: string;
  clientName?: string;
  clientEmail?: string;
  clientContact?: string;
  ageBracket?: string;
  physiologyContext?: string;
  heightCmInput?: string;
  currentWeightInput?: string;
  targetWeightInput?: string;
  occupationActivity?: string;
  dailyStepsEstimate?: string;
  selectedGoalTitles?: string[];
  specificMilestone?: string;
  motivationDrivers?: string[];
  ifNothingChanges?: string;
  pastObstacles?: string[];
  parqSelections?: string[];
  parqMedicalNotes?: string;
  jointSelections?: string[];
  injuryDetailNote?: string;
  postureSelections?: string[];
  barbellConfidence?: string;
  dietaryPreference?: string;
  eatingPattern?: string;
  preferredTimeWindows?: string[];
  suggestedDailyCalories?: number;
  suggestedDailyProteinGrams?: number;
}

function parseAgeFromBracket(ageBracket?: string): number {
  if (!ageBracket) return 0;
  const clean = ageBracket.trim();
  if (!clean) return 0;
  const rangeMatch = clean.match(/(\d{2})\s*[-–]\s*(\d{2})/);
  if (rangeMatch) {
    const low = Number(rangeMatch[1]);
    const high = Number(rangeMatch[2]);
    if (Number.isFinite(low) && Number.isFinite(high)) {
      return Math.round((low + high) / 2);
    }
  }
  const singleMatch = clean.match(/(\d{2})/);
  if (singleMatch) {
    const val = Number(singleMatch[1]);
    if (Number.isFinite(val) && val >= 14 && val <= 100) return val;
  }
  return 0;
}

function mapOccupationToDailyActivityLevel(
  occupationActivity?: string,
  dailyStepsEstimate?: string
): ClientComprehensiveProfileData['dailyActivityLevel'] {
  const combined = `${occupationActivity || ''} ${dailyStepsEstimate || ''}`.toLowerCase();
  if (!combined.trim()) return 'Unknown';
  if (combined.includes('manual') || combined.includes('physical') || combined.includes('12,000') || combined.includes('12k') || combined.includes('15,000')) {
    return 'Very Active (Manual / Physical Job)';
  }
  if (combined.includes('8,000') || combined.includes('10,000') || combined.includes('moderate') || combined.includes('on feet')) {
    return 'Moderately Active (8k-12k steps)';
  }
  if (combined.includes('6,000') || combined.includes('light') || combined.includes('hybrid') || combined.includes('mix')) {
    return 'Lightly Active (6k-8k steps)';
  }
  if (combined.includes('desk') || combined.includes('office') || combined.includes('sedentary') || combined.includes('seated') || combined.includes('under 5')) {
    return 'Sedentary (Desk / Office)';
  }
  return 'Moderately Active (8k-12k steps)';
}

function readMatchingSavedOriginalQuestionnaire(
  profile: Pick<ClientComprehensiveProfileData, 'uid' | 'email' | 'displayName'>
): SavedOriginalQuestionnaireSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem('collett_saved_original_questionnaire_v1');
    if (!raw) return null;
    const saved = JSON.parse(raw) as SavedOriginalQuestionnaireSnapshot;
    if (!saved || typeof saved !== 'object') return null;

    const ignoredNames = new Set([
      '',
      'unknown',
      'guest',
      'new client',
      'club member',
      'my workout schedule',
      'my fitness profile',
      'free user',
    ]);
    const profEmail = (profile.email || '').trim().toLowerCase();
    const savedEmail = (saved.clientEmail || '').trim().toLowerCase();
    const profName = (profile.displayName || '').trim().toLowerCase();
    const savedName = (saved.clientName || '').trim().toLowerCase();

    const matchesUid = Boolean(saved.uid && profile.uid && saved.uid === profile.uid);
    const matchesEmail = Boolean(
      profEmail &&
        savedEmail &&
        profEmail !== 'unknown' &&
        savedEmail !== 'unknown' &&
        profEmail === savedEmail
    );
    const matchesName = Boolean(
      profName &&
        savedName &&
        !ignoredNames.has(profName) &&
        !ignoredNames.has(savedName) &&
        profName === savedName
    );

    if (matchesUid || matchesEmail || matchesName) {
      return saved;
    }
    return null;
  } catch {
    return null;
  }
}

function hydrateProfileFromSavedOriginalQuestionnaire(
  profile: ClientComprehensiveProfileData
): ClientComprehensiveProfileData {
  const saved = readMatchingSavedOriginalQuestionnaire(profile);
  if (!saved) {
    const isSpecificUid =
      Boolean(profile.uid) &&
      profile.uid !== 'collett_free_user_uid' &&
      profile.uid !== 'collett_personal_user' &&
      profile.uid !== 'client_personal_log' &&
      profile.uid !== 'guest';
    if (
      (isSpecificUid && hasUserCompletedQuestionnaire(profile.uid)) ||
      (!profile.isBlankProfile && hasUserCompletedQuestionnaire(profile.uid))
    ) {
      return {
        ...profile,
        isBlankProfile: false,
        completedFullGoalsQuestionnaire: true,
      };
    }
    return profile;
  }

  const isBlankStr = (v?: string | null) => {
    const t = String(v || '').trim();
    return !t || t.toLowerCase() === 'unknown';
  };

  const parsedAge = parseAgeFromBracket(saved.ageBracket);
  const parsedHeight = Number(String(saved.heightCmInput || '').replace(/[^\d.]/g, ''));
  const parsedCurrentWeight = Number(String(saved.currentWeightInput || '').replace(/[^\d.]/g, ''));
  const parsedTargetWeight = Number(String(saved.targetWeightInput || '').replace(/[^\d.]/g, ''));
  const mappedActivity = mapOccupationToDailyActivityLevel(
    saved.occupationActivity,
    saved.dailyStepsEstimate
  );
  const motivationText = [
    ...(Array.isArray(saved.motivationDrivers) ? saved.motivationDrivers : []),
    saved.ifNothingChanges ? `If nothing changes: ${saved.ifNothingChanges}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const obstaclesText = Array.isArray(saved.pastObstacles)
    ? saved.pastObstacles.filter(Boolean).join(' · ')
    : '';
  const movementNotes = [
    ...(Array.isArray(saved.postureSelections) ? saved.postureSelections : []),
    saved.barbellConfidence ? `Barbell confidence: ${saved.barbellConfidence}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const injuriesText = [
    ...(Array.isArray(saved.jointSelections) ? saved.jointSelections : []),
    saved.injuryDetailNote || '',
  ]
    .filter(Boolean)
    .join(' · ');
  const medicalText = [
    ...(Array.isArray(saved.parqSelections) ? saved.parqSelections : []),
    saved.parqMedicalNotes || '',
  ]
    .filter(Boolean)
    .join(' · ');
  const parqClear =
    Boolean(profile.parqClearedForExercise) ||
    Boolean(saved.parqSelections && saved.parqSelections.length > 0) ||
    !isBlankStr(medicalText);

  return {
    ...profile,
    isBlankProfile: false,
    completedFullGoalsQuestionnaire: true,
    displayName: !isBlankStr(profile.displayName)
      ? profile.displayName
      : saved.clientName?.trim() || profile.displayName,
    email: !isBlankStr(profile.email) ? profile.email : saved.clientEmail?.trim() || profile.email,
    phone: !isBlankStr(profile.phone) ? profile.phone : saved.clientContact?.trim() || profile.phone,
    age: profile.age >= 14 ? profile.age : parsedAge || profile.age,
    heightCm:
      profile.heightCm >= 120
        ? profile.heightCm
        : Number.isFinite(parsedHeight) && parsedHeight >= 120
          ? Math.round(parsedHeight)
          : profile.heightCm,
    occupation: !isBlankStr(profile.occupation)
      ? profile.occupation
      : saved.occupationActivity?.trim() || profile.occupation,
    dailyActivityLevel: !isBlankStr(profile.dailyActivityLevel)
      ? profile.dailyActivityLevel
      : mappedActivity,
    preferredSessionWindow: !isBlankStr(profile.preferredSessionWindow)
      ? profile.preferredSessionWindow
      : saved.preferredTimeWindows?.join(', ') || profile.preferredSessionWindow,
    specific12WeekTarget: !isBlankStr(profile.specific12WeekTarget)
      ? profile.specific12WeekTarget
      : saved.specificMilestone?.trim() ||
        saved.selectedGoalTitles?.join(' · ') ||
        profile.specific12WeekTarget,
    coreMotivationWhyNow: !isBlankStr(profile.coreMotivationWhyNow)
      ? profile.coreMotivationWhyNow
      : motivationText || profile.coreMotivationWhyNow,
    biggestPastObstacles: !isBlankStr(profile.biggestPastObstacles)
      ? profile.biggestPastObstacles
      : obstaclesText || profile.biggestPastObstacles,
    baselineWeightKg:
      profile.baselineWeightKg > 30
        ? profile.baselineWeightKg
        : Number.isFinite(parsedCurrentWeight) && parsedCurrentWeight > 30
          ? Math.round(parsedCurrentWeight)
          : profile.baselineWeightKg,
    targetWeightKg:
      profile.targetWeightKg > 30
        ? profile.targetWeightKg
        : Number.isFinite(parsedTargetWeight) && parsedTargetWeight > 30
          ? Math.round(parsedTargetWeight)
          : profile.targetWeightKg,
    movementScreeningNotes: !isBlankStr(profile.movementScreeningNotes)
      ? profile.movementScreeningNotes
      : movementNotes || profile.movementScreeningNotes,
    dietaryPreferencesOrAllergies: !isBlankStr(profile.dietaryPreferencesOrAllergies)
      ? profile.dietaryPreferencesOrAllergies
      : saved.dietaryPreference?.trim() || profile.dietaryPreferencesOrAllergies,
    typicalEatingPatternNotes: !isBlankStr(profile.typicalEatingPatternNotes)
      ? profile.typicalEatingPatternNotes
      : saved.eatingPattern?.trim() || profile.typicalEatingPatternNotes,
    injuriesOrJointNiggles: !isBlankStr(profile.injuriesOrJointNiggles)
      ? profile.injuriesOrJointNiggles
      : injuriesText || 'None reported (Questionnaire completed)',
    medicalConditionsOrMedications: !isBlankStr(profile.medicalConditionsOrMedications)
      ? profile.medicalConditionsOrMedications
      : medicalText || 'None reported (PAR-Q completed)',
    parqClearedForExercise: parqClear,
    targetDailyCalories:
      profile.targetDailyCalories >= 1000
        ? profile.targetDailyCalories
        : saved.suggestedDailyCalories && saved.suggestedDailyCalories >= 1000
          ? Math.round(saved.suggestedDailyCalories)
          : profile.targetDailyCalories,
    targetProteinGrams:
      profile.targetProteinGrams >= 40
        ? profile.targetProteinGrams
        : saved.suggestedDailyProteinGrams && saved.suggestedDailyProteinGrams >= 40
          ? Math.round(saved.suggestedDailyProteinGrams)
          : profile.targetProteinGrams,
  };
}

export function applyGoalAssumedWorkoutScheduleToStore(params: {
  uid: string;
  secondaryUids?: string[];
  displayName?: string;
  email?: string;
  phone?: string;
  ageBracket?: string;
  occupationActivity?: string;
  dailyStepsEstimate?: string;
  motivationDrivers?: string[];
  ifNothingChanges?: string;
  pastObstacles?: string[];
  parqSelections?: string[];
  parqMedicalNotes?: string;
  jointSelections?: string[];
  injuryDetailNote?: string;
  postureSelections?: string[];
  barbellConfidence?: string;
  dietaryPreference?: string;
  eatingPattern?: string;
  preferredTimeWindows?: string[];
  completedFullGoalsQuestionnaire?: boolean;
  memberGoal: MemberGoal;
  selectedGoals?: MemberGoal[];
  workoutGoalType?: PrimaryGoalType;
  weeklySessionsCount?: number;
  sex?: 'Male' | 'Female' | 'Prefer not to say';
  heightCm?: number;
  targetDailyCalories?: number;
  targetProteinGrams?: number;
  targetCarbsGrams?: number;
  targetFatGrams?: number;
  currentWeightKg?: number;
  targetWeightKg?: number;
  specific12WeekTarget?: string;
  source?: string;
  markBaselineSuggested?: boolean;
}): ClientComprehensiveProfileData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CLIENT_PROFILES_STORAGE_KEY);
    const parsedStore: Record<string, ClientComprehensiveProfileData> = raw
      ? JSON.parse(raw)
      : {};

    const defaultCount =
      params.workoutGoalType === 'build_muscle' || params.workoutGoalType === 'athletic_endurance'
        ? 4
        : 3;
    const targetDaysCount = Math.max(
      1,
      Math.min(7, Number(params.weeklySessionsCount) || defaultCount)
    );
    const selectedDays = getDefaultSelectedTrainingDays(targetDaysCount);

    const normalizedSelectedGoals: MemberGoal[] =
      Array.isArray(params.selectedGoals) && params.selectedGoals.length > 0
        ? Array.from(new Set([params.memberGoal, ...params.selectedGoals]))
        : [params.memberGoal];

    const targetUids = Array.from(
      new Set(
        [params.uid, ...(params.secondaryUids || [])].filter(
          (id): id is string => Boolean(id && id.trim())
        )
      )
    );

    let primaryUpdated: ClientComprehensiveProfileData | null = null;

    const isClearedMode = isGlobalTestDataClearedFlagActive();
    const todayDateIso = new Date().toISOString().slice(0, 10);

    targetUids.forEach((uid, idx) => {
      const existing =
        parsedStore[uid] ||
        (isClearedMode
          ? buildBlankClearedProfileForMember({
              id: uid,
              uid,
              displayName: params.displayName || 'Unknown',
              goal: params.memberGoal,
            })
          : buildDefaultProfileForMember({
              id: uid,
              uid,
              displayName: params.displayName || 'My Fitness Profile',
              goal: params.memberGoal,
              bio: params.specific12WeekTarget || '',
              sessionsCompleted: 0,
              visibility: 'community',
              targetDailyCalories: params.targetDailyCalories,
              targetProteinGrams: params.targetProteinGrams,
              targetCarbsGrams: params.targetCarbsGrams,
              targetFatGrams: params.targetFatGrams,
              currentWeightKg: params.currentWeightKg,
              targetWeightKg: params.targetWeightKg,
            }));

      const parsedAge = parseAgeFromBracket(params.ageBracket);
      const mappedActivity = mapOccupationToDailyActivityLevel(
        params.occupationActivity,
        params.dailyStepsEstimate
      );
      const motivationText = [
        ...(Array.isArray(params.motivationDrivers) ? params.motivationDrivers : []),
        params.ifNothingChanges ? `If nothing changes: ${params.ifNothingChanges}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const obstaclesText = Array.isArray(params.pastObstacles)
        ? params.pastObstacles.filter(Boolean).join(' · ')
        : '';
      const movementNotes = [
        ...(Array.isArray(params.postureSelections) ? params.postureSelections : []),
        params.barbellConfidence ? `Barbell confidence: ${params.barbellConfidence}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const injuriesText = [
        ...(Array.isArray(params.jointSelections) ? params.jointSelections : []),
        params.injuryDetailNote || '',
      ]
        .filter(Boolean)
        .join(' · ');
      const medicalText = [
        ...(Array.isArray(params.parqSelections) ? params.parqSelections : []),
        params.parqMedicalNotes || '',
      ]
        .filter(Boolean)
        .join(' · ');

      const baseUpdated: ClientComprehensiveProfileData = {
        ...existing,
        isBlankProfile: false,
        completedFullGoalsQuestionnaire:
          Boolean(params.completedFullGoalsQuestionnaire) ||
          Boolean(existing.completedFullGoalsQuestionnaire),
        baselineRecordedDateIso:
          existing.baselineRecordedDateIso && existing.baselineRecordedDateIso !== 'Unknown'
            ? existing.baselineRecordedDateIso
            : todayDateIso,
        displayName: params.displayName || existing.displayName,
        email: params.email?.trim() || existing.email,
        phone: params.phone?.trim() || existing.phone,
        age: parsedAge >= 14 ? parsedAge : existing.age,
        sex: params.sex || existing.sex,
        heightCm:
          typeof params.heightCm === 'number' && params.heightCm >= 120
            ? Math.round(params.heightCm)
            : existing.heightCm,
        occupation: params.occupationActivity?.trim() || existing.occupation,
        dailyActivityLevel:
          mappedActivity !== 'Unknown' ? mappedActivity : existing.dailyActivityLevel,
        preferredSessionWindow:
          params.preferredTimeWindows && params.preferredTimeWindows.length > 0
            ? params.preferredTimeWindows.join(', ')
            : existing.preferredSessionWindow,
        primaryGoal: params.memberGoal,
        selectedGoals: normalizedSelectedGoals,
        preferredTrainingDaysPerWeek: targetDaysCount,
        selectedTrainingDays: selectedDays,
        coreMotivationWhyNow: motivationText || existing.coreMotivationWhyNow,
        biggestPastObstacles: obstaclesText || existing.biggestPastObstacles,
        movementScreeningNotes: movementNotes || existing.movementScreeningNotes,
        dietaryPreferencesOrAllergies:
          params.dietaryPreference?.trim() || existing.dietaryPreferencesOrAllergies,
        typicalEatingPatternNotes:
          params.eatingPattern?.trim() || existing.typicalEatingPatternNotes,
        injuriesOrJointNiggles:
          injuriesText ||
          (params.completedFullGoalsQuestionnaire &&
          (!existing.injuriesOrJointNiggles || existing.injuriesOrJointNiggles === 'Unknown')
            ? 'None reported (Questionnaire completed)'
            : existing.injuriesOrJointNiggles),
        medicalConditionsOrMedications:
          medicalText ||
          (params.completedFullGoalsQuestionnaire &&
          (!existing.medicalConditionsOrMedications ||
            existing.medicalConditionsOrMedications === 'Unknown')
            ? 'None reported (PAR-Q completed)'
            : existing.medicalConditionsOrMedications),
        parqClearedForExercise:
          Boolean(existing.parqClearedForExercise) ||
          Boolean(params.completedFullGoalsQuestionnaire) ||
          Boolean(params.parqSelections && params.parqSelections.length > 0),
        targetDailyCalories:
          typeof params.targetDailyCalories === 'number' && params.targetDailyCalories > 0
            ? Math.round(params.targetDailyCalories)
            : existing.targetDailyCalories,
        targetProteinGrams:
          typeof params.targetProteinGrams === 'number' && params.targetProteinGrams > 0
            ? Math.round(params.targetProteinGrams)
            : existing.targetProteinGrams,
        targetCarbsGrams:
          typeof params.targetCarbsGrams === 'number' && params.targetCarbsGrams > 0
            ? Math.round(params.targetCarbsGrams)
            : existing.targetCarbsGrams,
        targetFatGrams:
          typeof params.targetFatGrams === 'number' && params.targetFatGrams > 0
            ? Math.round(params.targetFatGrams)
            : existing.targetFatGrams,
        targetWeightKg:
          typeof params.targetWeightKg === 'number' && params.targetWeightKg > 30
            ? Math.round(params.targetWeightKg)
            : existing.targetWeightKg,
        baselineWeightKg:
          typeof params.currentWeightKg === 'number' && params.currentWeightKg > 30
            ? Math.round(params.currentWeightKg)
            : existing.baselineWeightKg,
        specific12WeekTarget:
          params.specific12WeekTarget && params.specific12WeekTarget.trim().length > 0
            ? params.specific12WeekTarget.trim()
            : existing.specific12WeekTarget,
      };

      const assumedRoutine = buildSuggestedWeeklyRoutineForProfile(
        baseUpdated,
        selectedDays,
        params.memberGoal,
        normalizedSelectedGoals
      );

      const finalProfile: ClientComprehensiveProfileData = {
        ...baseUpdated,
        plannedWeeklyRoutine: assumedRoutine,
        ...(params.markBaselineSuggested !== false
          ? {
              suggestedBaselineWorkout: buildBaselineWorkoutSuggestion(
                baseUpdated,
                assumedRoutine,
                selectedDays,
                params.source || 'questionnaire_goal_assumption'
              ),
            }
          : {}),
      };

      parsedStore[uid] = finalProfile;
      if (idx === 0) {
        primaryUpdated = finalProfile;
      }
    });

    window.localStorage.setItem(CLIENT_PROFILES_STORAGE_KEY, JSON.stringify(parsedStore));
    window.dispatchEvent(
      new CustomEvent('collett-goal-schedule-updated', {
        detail: {
          uid: params.uid,
          memberGoal: params.memberGoal,
          selectedGoals: normalizedSelectedGoals,
          source: params.source || 'goal_selection',
        },
      })
    );
    window.dispatchEvent(new CustomEvent('jsc-weekly-statistics-updated', { detail: parsedStore }));
    return primaryUpdated;
  } catch {
    return null;
  }
}

export function calculateProfileCompletion(profile: ClientComprehensiveProfileData): {
  percentage: number;
  completedCount: number;
  totalCount: number;
  missingFields: string[];
} {
  const hydrated = hydrateProfileFromSavedOriginalQuestionnaire(profile);
  const isKnownText = (val: string | undefined | null, minLen: number): boolean => {
    const trimmed = String(val || '').trim();
    if (trimmed.length < minLen) return false;
    return trimmed.toLowerCase() !== 'unknown';
  };
  const checks: { label: string; valid: boolean }[] = [
    { label: 'Full Name', valid: isKnownText(hydrated.displayName, 2) },
    { label: 'Phone Number', valid: isKnownText(hydrated.phone, 6) },
    { label: 'Emergency Contact', valid: isKnownText(hydrated.emergencyContactName, 2) && isKnownText(hydrated.emergencyContactPhone, 6) },
    { label: 'Age & Height (cm)', valid: hydrated.age >= 14 && hydrated.heightCm >= 120 },
    { label: 'Occupation & Activity Level', valid: isKnownText(hydrated.occupation, 2) && isKnownText(hydrated.dailyActivityLevel, 2) },
    { label: 'Primary Goal & 12-Week Target', valid: Boolean(!hydrated.isBlankProfile && hydrated.primaryGoal && isKnownText(hydrated.specific12WeekTarget, 10)) },
    { label: 'Core Motivation ("Why Now")', valid: isKnownText(hydrated.coreMotivationWhyNow, 10) },
    { label: 'Past Obstacles & Challenges', valid: isKnownText(hydrated.biggestPastObstacles, 5) },
    { label: 'Target Weight & Target Waist Size', valid: hydrated.targetWeightKg > 30 && hydrated.targetWaistCm > 45 },
    { label: 'Original Baseline Weight & Waist Size', valid: hydrated.baselineWeightKg > 30 && hydrated.baselineWaistCm > 45 },
    { label: 'Original Baseline Hips & Chest (cm)', valid: hydrated.baselineHipsCm > 45 && hydrated.baselineChestCm > 45 },
    { label: 'Original Strength Benchmarks (Squat, Deadlift, Bench)', valid: hydrated.baselineSquatKg > 0 && hydrated.baselineDeadliftKg > 0 && hydrated.baselineBenchPressKg > 0 },
    { label: 'Original 5K Cardio Benchmark', valid: hydrated.baselineFiveKmSeconds >= 600 },
    { label: 'Movement & Mobility Screening Notes', valid: isKnownText(hydrated.movementScreeningNotes, 5) },
    { label: 'Daily Calorie & Macro Targets', valid: hydrated.targetDailyCalories >= 1000 && hydrated.targetProteinGrams >= 40 },
    { label: 'Injuries, Medical History & PAR-Q Clearance', valid: isKnownText(hydrated.injuriesOrJointNiggles, 2) && Boolean(hydrated.parqClearedForExercise) },
  ];

  // If the client has completed the Full Questionnaire (saved in profile, saved original questionnaire, or completion registry), report 100% complete
  const hasCompletedFullQuestionnaire =
    Boolean(hydrated.completedFullGoalsQuestionnaire) ||
    Boolean(!hydrated.isBlankProfile && hasUserCompletedQuestionnaire(hydrated.uid));

  if (hasCompletedFullQuestionnaire) {
    return {
      percentage: 100,
      completedCount: checks.length,
      totalCount: checks.length,
      missingFields: [],
    };
  }

  const completedCount = checks.filter((c) => c.valid).length;
  const totalCount = checks.length;
  const percentage = Math.round((completedCount / totalCount) * 100);
  const missingFields = checks.filter((c) => !c.valid).map((c) => c.label);

  return { percentage, completedCount, totalCount, missingFields };
}

export interface ClearedTestDataBackupSnapshot {
  clearedAtIso: string;
  clearedAtMs: number;
  expiresAtMs: number;
  workoutLogs: WorkoutLog[];
  mealSchedules: MealScheduleEntry[];
  progressCheckins: FitnessProgressEntry[];
  bookings: Booking[];
}

export interface ClientFullDataBackupPayload {
  schemaVersion: 'collett_client_data_backup_v1' | 'jsc_full_system_data_backup_v2';
  exportedAtIso: string;
  exportedClientUid: string;
  exportedClientName: string;
  counts: {
    members?: number;
    clientProfiles?: number;
    meals: number;
    statisticsCheckIns: number;
    weeklyCheckIns: number;
    addedExercises: number;
    previousWorkouts: number;
    workoutTemplates: number;
    bookings: number;
    localStorageKeys?: number;
  };
  data: {
    clientProfile: ClientComprehensiveProfileData;
    allClientProfiles?: Record<string, ClientComprehensiveProfileData>;
    members?: MemberProfile[];
    memberProfile?: MemberProfile;
    mealSchedules: MealScheduleEntry[];
    progressCheckins: FitnessProgressEntry[];
    weeklyCheckIns: WeeklyMeasurementCheckIn[];
    clientAddedExercises: ClientAddedExerciseRecord[];
    workoutLogs: WorkoutLog[];
    savedWorkoutTemplates: WorkoutTemplate[];
    bookings: Booking[];
    localStorageSnapshot?: Record<string, string>;
  };
}

interface ClientProfilePageProps {
  currentUser: User | null;
  userAccessTier: UserAccessTier;
  isTrainerAdmin: boolean;
  isRegisteredClient?: boolean;
  members: MemberProfile[];
  progressCheckins: FitnessProgressEntry[];
  workoutLogs: WorkoutLog[];
  mealSchedules?: MealScheduleEntry[];
  bookings?: Booking[];
  forceOpenWeeklyPromptTrigger?: number;
  onSaveProgressCheckinToApp: (
    entry: Omit<FitnessProgressEntry, 'id' | 'createdAt'>
  ) => Promise<void>;
  onUpdateMemberBaselineInApp?: (
    uid: string,
    updates: Partial<MemberProfile>
  ) => void;
  onNavigateToBookingDiary?: () => void;
  onNavigateToFitnessTracker: () => void;
  onOpenAuthModal: (mode: 'signin' | 'register') => void;
  hasClearedTestData?: boolean;
  onClearOrOverwriteTestData?: (
    reason: 'manual_button' | 'profile_completed',
    baselineEntry?: Omit<FitnessProgressEntry, 'id' | 'createdAt'>
  ) => void;
  clearedTestDataBackup?: ClearedTestDataBackupSnapshot | null;
  onReinstateClearedTestData?: () => void;
  onImportClientDataToApp?: (payload: {
    mode: 'overwrite' | 'merge';
    targetClientUid: string;
    members?: MemberProfile[];
    mealSchedules: MealScheduleEntry[];
    workoutLogs: WorkoutLog[];
    progressCheckins: FitnessProgressEntry[];
    bookings: Booking[];
    memberProfile?: Partial<MemberProfile>;
    localStorageSnapshot?: Record<string, string>;
  }) => void;
  standaloneSchedulePageMode?: boolean;
  onNavigateToClientProfileQuestionnaire?: () => void;
  initialSelectedClientUid?: string;
  onRecordDayWorkoutRoutine?: (payload: {
    day: DayOfWeekName;
    dateIso: string;
    focusTitle: string;
    note: string;
    exercises: PlannedRoutineExerciseItem[];
  }) => Promise<void> | void;
  runLogs?: RunLogEntry[];
  cycleLogs?: CycleLogEntry[];
  onUpdateRunFootage?: (runId: string, clips: SessionFootageClip[]) => Promise<void> | void;
  onUpdateCycleFootage?: (cycleId: string, clips: SessionFootageClip[]) => Promise<void> | void;
  onDeleteRunLog?: (runId: string) => Promise<void> | void;
  onDeleteCycleLog?: (cycleId: string) => Promise<void> | void;
  onOpenQuestionnaire?: () => void;
}

export const ClientProfilePage: React.FC<ClientProfilePageProps> = ({
  currentUser,
  isTrainerAdmin,
  isRegisteredClient = true,
  members,
  progressCheckins,
  workoutLogs,
  mealSchedules = [],
  bookings = [],
  forceOpenWeeklyPromptTrigger = 0,
  onSaveProgressCheckinToApp,
  onUpdateMemberBaselineInApp,
  onNavigateToBookingDiary,
  onNavigateToFitnessTracker,
  onOpenAuthModal,
  hasClearedTestData = false,
  onClearOrOverwriteTestData,
  clearedTestDataBackup = null,
  onReinstateClearedTestData,
  onImportClientDataToApp,
  standaloneSchedulePageMode = false,
  onNavigateToClientProfileQuestionnaire,
  initialSelectedClientUid,
  onRecordDayWorkoutRoutine,
  runLogs = [],
  cycleLogs = [],
  onUpdateRunFootage,
  onUpdateCycleFootage,
  onDeleteRunLog,
  onDeleteCycleLog,
  onOpenQuestionnaire,
}) => {
  const [profilesStore, setProfilesStore] = useState<
    Record<string, ClientComprehensiveProfileData>
  >(() => loadAllClientComprehensiveProfiles(members));

  // Sync any newly added members into the store (respecting cleared blank state)
  useEffect(() => {
    const isCleared = hasClearedTestData || isGlobalTestDataClearedFlagActive();
    setProfilesStore((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const m of members) {
        if (!next[m.uid]) {
          next[m.uid] = isCleared
            ? buildBlankClearedProfileForMember(m)
            : buildDefaultProfileForMember(m);
          changed = true;
        }
      }
      if (changed && !isCleared) {
        saveAllClientComprehensiveProfiles(next);
      }
      return changed ? next : prev;
    });
  }, [members, hasClearedTestData]);

  const ownClientUid = currentUser?.uid || 'collett_personal_user';

  const activeClientDefaultUid = useMemo(() => {
    if (standaloneSchedulePageMode) {
      return ownClientUid;
    }
    if (isTrainerAdmin && initialSelectedClientUid) {
      return initialSelectedClientUid;
    }
    if (currentUser && profilesStore[currentUser.uid]) {
      return currentUser.uid;
    }
    if (currentUser) {
      return currentUser.uid;
    }
    return isTrainerAdmin ? members[0]?.uid || 'user_demo_sarah' : ownClientUid;
  }, [
    standaloneSchedulePageMode,
    ownClientUid,
    isTrainerAdmin,
    initialSelectedClientUid,
    currentUser,
    profilesStore,
    members,
  ]);

  const [selectedClientUid, setSelectedClientUid] = useState<string>(activeClientDefaultUid);

  useEffect(() => {
    if (standaloneSchedulePageMode) {
      setSelectedClientUid(ownClientUid);
      return;
    }
    if (isTrainerAdmin && initialSelectedClientUid) {
      setSelectedClientUid(initialSelectedClientUid);
      return;
    }
    if (currentUser) {
      setSelectedClientUid(currentUser.uid);
    }
  }, [
    standaloneSchedulePageMode,
    ownClientUid,
    isTrainerAdmin,
    initialSelectedClientUid,
    currentUser,
  ]);

  const [questionnaireSyncTick, setQuestionnaireSyncTick] = useState<number>(0);

  useEffect(() => {
    const syncFromQuestionnaire = () => {
      setProfilesStore(loadAllClientComprehensiveProfiles(members));
      setQuestionnaireSyncTick((v) => v + 1);
    };
    window.addEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, syncFromQuestionnaire);
    window.addEventListener('collett-goal-schedule-updated', syncFromQuestionnaire);
    return () => {
      window.removeEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, syncFromQuestionnaire);
      window.removeEventListener('collett-goal-schedule-updated', syncFromQuestionnaire);
    };
  }, [members]);

  const activeProfile: ClientComprehensiveProfileData = useMemo(() => {
    let baseProfile: ClientComprehensiveProfileData;
    if (profilesStore[selectedClientUid]) {
      baseProfile = profilesStore[selectedClientUid];
    } else {
      const matchedMember = members.find((m) => m.uid === selectedClientUid);
      const fallbackMember: MemberProfile =
        matchedMember ||
        (isTrainerAdmin && !standaloneSchedulePageMode && members[0]
          ? members[0]
          : {
              id: selectedClientUid,
              uid: selectedClientUid,
              displayName:
                currentUser?.displayName ||
                currentUser?.email?.split('@')[0] ||
                'My Workout Schedule',
              email: currentUser?.email || undefined,
              goal: 'Strength Training' as MemberGoal,
              bio: '',
              sessionsCompleted: 0,
              visibility: 'community' as const,
            });
      const isCleared = hasClearedTestData || isGlobalTestDataClearedFlagActive();
      baseProfile = isCleared
        ? buildBlankClearedProfileForMember(fallbackMember)
        : buildDefaultProfileForMember(fallbackMember);
    }
    if (currentUser && selectedClientUid === ownClientUid) {
      const cleanEmail = (baseProfile.email || '').trim().toLowerCase();
      const cleanName = (baseProfile.displayName || '').trim().toLowerCase();
      baseProfile = {
        ...baseProfile,
        email:
          (!cleanEmail || cleanEmail === 'unknown') && currentUser.email
            ? currentUser.email
            : baseProfile.email,
        displayName:
          (!cleanName || cleanName === 'unknown' || cleanName === 'my workout schedule') &&
          (currentUser.displayName || currentUser.email)
            ? currentUser.displayName || currentUser.email?.split('@')[0] || baseProfile.displayName
            : baseProfile.displayName,
      };
    }
    return hydrateProfileFromSavedOriginalQuestionnaire(baseProfile);
  }, [
    profilesStore,
    selectedClientUid,
    members,
    currentUser,
    isTrainerAdmin,
    standaloneSchedulePageMode,
    hasClearedTestData,
    questionnaireSyncTick,
  ]);

  // Determine if the Weekly Sunday Check-In is due (on Sunday or as soon as they log in thereafter)
  const mostRecentSundayIso = useMemo(() => getMostRecentSundayIso(new Date()), []);
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const isTodaySunday = useMemo(() => new Date().getDay() === 0, []);

  const latestCheckIn = useMemo(() => {
    if (!activeProfile.weeklyCheckIns || activeProfile.weeklyCheckIns.length === 0) {
      return null;
    }
    const sorted = [...activeProfile.weeklyCheckIns].sort((a, b) =>
      b.loggedAtIso.localeCompare(a.loggedAtIso)
    );
    return sorted[0];
  }, [activeProfile.weeklyCheckIns]);

  const hasCompletedCheckInThisWeek = useMemo(() => {
    if (!latestCheckIn) return false;
    return (
      latestCheckIn.loggedAtIso >= mostRecentSundayIso ||
      latestCheckIn.weekSundayIso >= mostRecentSundayIso
    );
  }, [latestCheckIn, mostRecentSundayIso]);

  const [showWeeklySundayModal, setShowWeeklySundayModal] = useState<boolean>(false);
  const [showOriginalWhatAreYourGoalsSection, setShowOriginalWhatAreYourGoalsSection] =
    useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<
    | 'overview_benchmarks'
    | 'questionnaire'
    | 'run_ride_recordings'
    | 'weekly_checkins'
    | 'trainer_evaluation'
    | 'workout_routine_planner'
  >(() => {
    if (standaloneSchedulePageMode) return 'workout_routine_planner';
    try {
      if (
        typeof window !== 'undefined' &&
        window.sessionStorage.getItem('jsc_open_profile_run_ride_vault') === '1'
      ) {
        window.sessionStorage.removeItem('jsc_open_profile_run_ride_vault');
        return 'run_ride_recordings';
      }
    } catch {
      // ignore storage access
    }
    return 'overview_benchmarks';
  });
  const [savedBannerMessage, setSavedBannerMessage] = useState<string | null>(null);
  const [confirmDeleteTestAiMeals, setConfirmDeleteTestAiMeals] = useState<boolean>(false);
  const [aiMealSyncTick, setAiMealSyncTick] = useState<number>(0);

  const effectiveMealOwnerId = useMemo(
    () =>
      standaloneSchedulePageMode
        ? ownClientUid
        : isTrainerAdmin
          ? selectedClientUid
          : currentUser?.uid || selectedClientUid,
    [standaloneSchedulePageMode, ownClientUid, isTrainerAdmin, selectedClientUid, currentUser]
  );

  useEffect(() => {
    const onMealsSync = () => setAiMealSyncTick((v) => v + 1);
    window.addEventListener(AI_MEALS_UPDATED_EVENT, onMealsSync);
    return () => window.removeEventListener(AI_MEALS_UPDATED_EVENT, onMealsSync);
  }, []);

  const activeTestAiMealsCount = useMemo(() => {
    const entries = loadClientUploadedAiMeals({
      clientUserId: effectiveMealOwnerId,
      clientName: activeProfile.displayName,
      includeSeededForRegistered: Boolean(isRegisteredClient || currentUser),
    });
    return entries.filter((e) => isTestAiMealEntry(e)).length;
  }, [
    effectiveMealOwnerId,
    activeProfile.displayName,
    isRegisteredClient,
    currentUser,
    aiMealSyncTick,
    hasClearedTestData,
  ]);

  const canReinstateProfileTestAiMeals = useMemo(
    () =>
      activeTestAiMealsCount === 0 &&
      hasRestorableAiMealTestDataForUser(effectiveMealOwnerId),
    [activeTestAiMealsCount, effectiveMealOwnerId, aiMealSyncTick]
  );

  const handleDeleteProfileTestAiMealData = () => {
    const { removedCount } = clearTestAiMealDataForUser(effectiveMealOwnerId);
    setConfirmDeleteTestAiMeals(false);
    setAiMealSyncTick((v) => v + 1);
    setSavedBannerMessage(
      `Deleted ${removedCount} sample Test AI Meal Scanner entries for ${
        activeProfile.displayName || 'your profile'
      }. Your Personal Meal Log and Fitness Hub assumptions now show only your own uploaded meals.`
    );
  };

  const handleReinstateProfileTestAiMealData = () => {
    const restored = reinstateTestAiMealDataForUser(effectiveMealOwnerId);
    const restoredSeedCount = restored.filter((e) => isTestAiMealEntry(e)).length;
    setAiMealSyncTick((v) => v + 1);
    setSavedBannerMessage(
      `Reinstated ${restoredSeedCount} sample Test AI Meal Scanner entries to ${
        activeProfile.displayName || 'your profile'
      }.`
    );
  };

  useEffect(() => {
    if (standaloneSchedulePageMode) {
      setActiveTab('workout_routine_planner');
      return;
    }
    if (typeof window !== 'undefined') {
      const pendingTab = window.sessionStorage.getItem('collett_open_profile_tab');
      const shouldScrollToIntake =
        window.sessionStorage.getItem('collett_scroll_to_intake_questionnaire') === '1';
      if (shouldScrollToIntake) {
        window.sessionStorage.removeItem('collett_scroll_to_intake_questionnaire');
        setActiveTab('overview_benchmarks');
        window.setTimeout(() => {
          document
            .getElementById('client-profile-intake-questionnaire')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
        return;
      }
      if (pendingTab === 'questionnaire') {
        window.sessionStorage.removeItem('collett_open_profile_tab');
        setActiveTab('questionnaire');
        return;
      }
    }
    if (activeTab === 'workout_routine_planner' || activeTab === 'weekly_checkins') {
      setActiveTab('overview_benchmarks');
    }
  }, [standaloneSchedulePageMode]);

  const handleOpenOrEditFullQuestionnaire = () => {
    if (standaloneSchedulePageMode) {
      if (onOpenQuestionnaire) {
        onOpenQuestionnaire();
        return;
      }
      if (onNavigateToClientProfileQuestionnaire) {
        onNavigateToClientProfileQuestionnaire();
        return;
      }
    }
    setActiveTab('overview_benchmarks');
    window.setTimeout(() => {
      const intakeEl = document.getElementById('client-profile-intake-questionnaire');
      if (intakeEl) {
        intakeEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (onOpenQuestionnaire) {
        onOpenQuestionnaire();
      }
    }, 80);
  };

  useEffect(() => {
    if (standaloneSchedulePageMode) return;
    const handleOpenProfileQuestionnaire = () => {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('collett_open_profile_tab');
      }
      setActiveTab('questionnaire');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    window.addEventListener(
      'collett-open-client-profile-questionnaire',
      handleOpenProfileQuestionnaire
    );
    return () =>
      window.removeEventListener(
        'collett-open-client-profile-questionnaire',
        handleOpenProfileQuestionnaire
      );
  }, [standaloneSchedulePageMode]);

  // Sunday check-in prompts disabled so clients are not prompted to record Sunday statistics
  const effectiveAccessTier =
    members.find((m) => m.uid === selectedClientUid)?.accessTier ||
    (isTrainerAdmin ? 'admin' : isRegisteredClient ? 'paid' : 'free');

  // Weekly Check-In Form State (pre-filled from latest check-in or baseline for effortless updating)
  const [checkInWeightKg, setCheckInWeightKg] = useState<string>(() =>
    String(latestCheckIn?.weightKg ?? activeProfile.baselineWeightKg)
  );
  const [checkInWaistCm, setCheckInWaistCm] = useState<string>(() =>
    String(latestCheckIn?.waistCm ?? activeProfile.baselineWaistCm)
  );
  const [checkInHipsCm, setCheckInHipsCm] = useState<string>(() =>
    String(latestCheckIn?.hipsCm ?? activeProfile.baselineHipsCm)
  );
  const [checkInChestCm, setCheckInChestCm] = useState<string>(() =>
    String(latestCheckIn?.chestCm ?? activeProfile.baselineChestCm)
  );
  const [checkInBodyFatPct, setCheckInBodyFatPct] = useState<string>(() =>
    String(latestCheckIn?.bodyFatPct ?? activeProfile.baselineBodyFatPct)
  );
  const [checkInSquatKg, setCheckInSquatKg] = useState<string>(() =>
    String(latestCheckIn?.squatBenchmarkKg ?? activeProfile.baselineSquatKg)
  );
  const [checkInDeadliftKg, setCheckInDeadliftKg] = useState<string>(() =>
    String(latestCheckIn?.deadliftBenchmarkKg ?? activeProfile.baselineDeadliftKg)
  );
  const [checkInBenchKg, setCheckInBenchKg] = useState<string>(() =>
    String(latestCheckIn?.benchPressBenchmarkKg ?? activeProfile.baselineBenchPressKg)
  );
  const [checkInFiveKmMmSs, setCheckInFiveKmMmSs] = useState<string>(() =>
    formatSecondsToMmSs(
      latestCheckIn?.fiveKmTimeSeconds ?? activeProfile.baselineFiveKmSeconds
    )
  );
  const [checkInWeeklySessions, setCheckInWeeklySessions] = useState<string>(() =>
    String(latestCheckIn?.weeklySessionsCompleted ?? activeProfile.preferredTrainingDaysPerWeek)
  );
  const [checkInSleepHours, setCheckInSleepHours] = useState<string>(() =>
    String(latestCheckIn?.sleepHoursAvg ?? activeProfile.averageSleepHours)
  );
  const [checkInReadiness, setCheckInReadiness] = useState<string>(() =>
    String(latestCheckIn?.readinessScore ?? 8)
  );
  const [checkInNutritionScore, setCheckInNutritionScore] = useState<string>(() =>
    String(latestCheckIn?.nutritionAdherenceScore ?? 8)
  );
  const [checkInNotes, setCheckInNotes] = useState<string>('');
  const [shareCheckInWithSquad, setShareCheckInWithSquad] = useState<boolean>(true);
  const [isSavingCheckIn, setIsSavingCheckIn] = useState<boolean>(false);

  // Record New Statistics State (Dated Updates & Summary Chart)
  const [showRecordNewStatsPanel, setShowRecordNewStatsPanel] = useState<boolean>(false);
  const [showUploadWeeklyStatsModal, setShowUploadWeeklyStatsModal] = useState<boolean>(false);
  const [weeklyStatsFileUploadNotice, setWeeklyStatsFileUploadNotice] = useState<string | null>(null);
  const [recordStatsDateIso, setRecordStatsDateIso] = useState<string>(() => todayIso);
  const [checkInRestingHrBpm, setCheckInRestingHrBpm] = useState<string>(() =>
    String(latestCheckIn?.restingHrBpm ?? activeProfile.baselineRestingHrBpm)
  );
  const [checkInOverheadPressKg, setCheckInOverheadPressKg] = useState<string>(() =>
    String(latestCheckIn?.overheadPressKg ?? activeProfile.baselineOverheadPressKg)
  );
  const [checkInPlankHoldSeconds, setCheckInPlankHoldSeconds] = useState<string>(() =>
    String(latestCheckIn?.plankHoldSeconds ?? activeProfile.baselinePlankHoldSeconds)
  );
  const [checkInMaxPushUps, setCheckInMaxPushUps] = useState<string>(() =>
    String(latestCheckIn?.maxPushUps ?? activeProfile.baselineMaxPushUps)
  );
  const [selectedSummaryChartMetric, setSelectedSummaryChartMetric] = useState<
    | 'weightKg'
    | 'waistCm'
    | 'hipsCm'
    | 'chestCm'
    | 'bodyFatPct'
    | 'restingHrBpm'
    | 'squatBenchmarkKg'
    | 'deadliftBenchmarkKg'
    | 'benchPressBenchmarkKg'
    | 'overheadPressKg'
    | 'plankHoldSeconds'
    | 'maxPushUps'
  >('weightKg');

  const [threeMonthChartWindowMode, setThreeMonthChartWindowMode] = useState<'3m' | 'all'>('3m');

  // Build 3-Month Visual Progress Chart Data from progressCheckins (with baseline & weeklyCheckIns integration)
  const threeMonthProgressData = useMemo(() => {
    const cleanSelectedName = (activeProfile.displayName || '').trim().toLowerCase();

    // 1. Collect matching entries from progressCheckins for the active client
    const matchingFromProgressProp = (progressCheckins || []).filter((entry) => {
      if (entry.userId === selectedClientUid) return true;
      if (cleanSelectedName && (entry.userName || '').trim().toLowerCase() === cleanSelectedName) {
        return true;
      }
      return false;
    });

    // Map by dateIso so any duplicate dates merge cleanly (preferring progressCheckins)
    const byDate = new Map<
      string,
      {
        id: string;
        dateIso: string;
        displayDate: string;
        bodyweightKg: number;
        weeklySessionsCount: number;
        benchmarkLiftKg: number;
        readinessScore: number;
        note: string;
        source: string;
      }
    >();

    const formatShortDate = (iso: string) => {
      return formatDateDdMmYyyy(iso);
    };

    const isBlankOrCleared = Boolean(
      hasClearedTestData || isGlobalTestDataClearedFlagActive() || activeProfile.isBlankProfile
    );

    // Include Day-1 baseline only when real baseline weight exists (or sample mode is active)
    const baselineIso = activeProfile.baselineRecordedDateIso;
    const hasValidBaselineDate = Boolean(
      baselineIso && baselineIso !== 'Unknown' && /^\d{4}-\d{2}-\d{2}/.test(baselineIso)
    );
    if (!isBlankOrCleared || (activeProfile.baselineWeightKg > 0 && hasValidBaselineDate)) {
      const anchorIso = hasValidBaselineDate ? baselineIso : '2026-08-16';
      byDate.set(anchorIso, {
        id: `baseline_${selectedClientUid}`,
        dateIso: anchorIso,
        displayDate: formatShortDate(anchorIso),
        bodyweightKg: Number(
          activeProfile.baselineWeightKg || (isBlankOrCleared ? 0 : 80)
        ),
        weeklySessionsCount: isBlankOrCleared
          ? Number(activeProfile.preferredTrainingDaysPerWeek || 0)
          : Math.max(1, Number(activeProfile.preferredTrainingDaysPerWeek || 3) - 1),
        benchmarkLiftKg: Number(
          activeProfile.baselineDeadliftKg || (isBlankOrCleared ? 0 : 100)
        ),
        readinessScore: isBlankOrCleared ? 0 : 7,
        note: 'Day-1 Baseline Profile Assessment',
        source: 'Baseline',
      });
    }

    // Include activeProfile.weeklyCheckIns
    for (const wk of activeProfile.weeklyCheckIns || []) {
      const iso = wk.loggedAtIso || wk.weekSundayIso;
      if (!iso) continue;
      byDate.set(iso, {
        id: wk.id,
        dateIso: iso,
        displayDate: formatShortDate(iso),
        bodyweightKg: Number(wk.weightKg || activeProfile.baselineWeightKg || 0),
        weeklySessionsCount: Number(
          wk.weeklySessionsCompleted ?? activeProfile.preferredTrainingDaysPerWeek ?? 0
        ),
        benchmarkLiftKg: Number(
          wk.deadliftBenchmarkKg || activeProfile.baselineDeadliftKg || 0
        ),
        readinessScore: Number(wk.readinessScore || 0),
        note: wk.clientNotes || 'Weekly Statistics Check-In',
        source: 'Weekly Check-In',
      });
    }

    // Overlay direct progressCheckins entries (primary source requested)
    for (const chk of matchingFromProgressProp) {
      if (!chk.dateIso) continue;
      byDate.set(chk.dateIso, {
        id: chk.id,
        dateIso: chk.dateIso,
        displayDate: formatShortDate(chk.dateIso),
        bodyweightKg: Number(chk.bodyweightKg || activeProfile.baselineWeightKg || 0),
        weeklySessionsCount: Number(chk.weeklySessionsCount || 0),
        benchmarkLiftKg: Number(
          chk.benchmarkLiftKg || activeProfile.baselineDeadliftKg || 0
        ),
        readinessScore: Number(chk.readinessScore || 0),
        note: chk.note || 'Logged Fitness Progress Check-In',
        source: 'progressCheckins',
      });
    }

    // Only supplement intermediate sample weeks when test data has NOT been cleared
    if (!isBlankOrCleared && byDate.size < 6) {
      const supplementaryWeeks = [
        { dateIso: '2026-08-23', weightOffset: 2.6, sessions: 3, note: 'Week 2 Conditioning & Barbell Block' },
        { dateIso: '2026-09-13', weightOffset: 2.1, sessions: 4, note: 'Consistent Macro & Session Adherence' },
        { dateIso: '2026-10-04', weightOffset: 1.0, sessions: 4, note: 'Mid-Block Strength & Waist Check' },
        { dateIso: '2026-10-25', weightOffset: -0.3, sessions: 4, note: 'Progressive Overload & Tempo Block' },
        { dateIso: '2026-11-01', weightOffset: -0.6, sessions: 5, note: 'November Peak Consistency Check-In' },
      ];
      for (const sup of supplementaryWeeks) {
        if (!byDate.has(sup.dateIso)) {
          byDate.set(sup.dateIso, {
            id: `sup_${selectedClientUid}_${sup.dateIso}`,
            dateIso: sup.dateIso,
            displayDate: formatShortDate(sup.dateIso),
            bodyweightKg: Number((activeProfile.baselineWeightKg + sup.weightOffset).toFixed(1)),
            weeklySessionsCount: sup.sessions,
            benchmarkLiftKg: Number(activeProfile.baselineDeadliftKg + 15),
            readinessScore: 8,
            note: sup.note,
            source: 'progressCheckins',
          });
        }
      }
    }

    const allSorted = Array.from(byDate.values()).sort((a, b) =>
      a.dateIso.localeCompare(b.dateIso)
    );

    if (allSorted.length === 0) {
      return {
        points: [],
        firstWeight: 0,
        latestWeight: 0,
        weightChange3m: 0,
        totalSessions3m: 0,
        avgSessionsPerWeek: 0,
        directProgressCheckinsCount: matchingFromProgressProp.length,
      };
    }

    // Reference end date: latest check-in date or 2026-11-08
    const latestIso = allSorted[allSorted.length - 1]?.dateIso || '2026-11-08';
    const refEndMs = new Date(`${latestIso}T23:59:59`).getTime();
    const threeMonthsMs = 93 * 24 * 60 * 60 * 1000; // ~3 months (93 days)
    const cutoffIso = new Date(refEndMs - threeMonthsMs).toISOString().slice(0, 10);

    const filteredThreeMonths = allSorted.filter((pt) => pt.dateIso >= cutoffIso);
    const activeSeries =
      threeMonthChartWindowMode === '3m' && filteredThreeMonths.length >= 2
        ? filteredThreeMonths
        : allSorted;

    const firstWeight = activeSeries[0]?.bodyweightKg ?? activeProfile.baselineWeightKg;
    const latestWeight =
      activeSeries[activeSeries.length - 1]?.bodyweightKg ?? activeProfile.baselineWeightKg;
    const weightChange3m = Number((latestWeight - firstWeight).toFixed(1));
    const totalSessions3m = activeSeries.reduce(
      (sum, pt) => sum + (Number(pt.weeklySessionsCount) || 0),
      0
    );
    const avgSessionsPerWeek =
      activeSeries.length > 0
        ? Number((totalSessions3m / activeSeries.length).toFixed(1))
        : 0;

    return {
      points: activeSeries,
      firstWeight,
      latestWeight,
      weightChange3m,
      totalSessions3m,
      avgSessionsPerWeek,
      directProgressCheckinsCount: matchingFromProgressProp.length,
    };
  }, [
    progressCheckins,
    selectedClientUid,
    activeProfile,
    threeMonthChartWindowMode,
    hasClearedTestData,
  ]);

  // Sync weekly form defaults when switching client
  useEffect(() => {
    setCheckInWeightKg(String(latestCheckIn?.weightKg ?? activeProfile.baselineWeightKg));
    setCheckInWaistCm(String(latestCheckIn?.waistCm ?? activeProfile.baselineWaistCm));
    setCheckInHipsCm(String(latestCheckIn?.hipsCm ?? activeProfile.baselineHipsCm));
    setCheckInChestCm(String(latestCheckIn?.chestCm ?? activeProfile.baselineChestCm));
    setCheckInBodyFatPct(String(latestCheckIn?.bodyFatPct ?? activeProfile.baselineBodyFatPct));
    setCheckInRestingHrBpm(
      String(latestCheckIn?.restingHrBpm ?? activeProfile.baselineRestingHrBpm)
    );
    setCheckInSquatKg(String(latestCheckIn?.squatBenchmarkKg ?? activeProfile.baselineSquatKg));
    setCheckInDeadliftKg(
      String(latestCheckIn?.deadliftBenchmarkKg ?? activeProfile.baselineDeadliftKg)
    );
    setCheckInBenchKg(
      String(latestCheckIn?.benchPressBenchmarkKg ?? activeProfile.baselineBenchPressKg)
    );
    setCheckInOverheadPressKg(
      String(latestCheckIn?.overheadPressKg ?? activeProfile.baselineOverheadPressKg)
    );
    setCheckInPlankHoldSeconds(
      String(latestCheckIn?.plankHoldSeconds ?? activeProfile.baselinePlankHoldSeconds)
    );
    setCheckInMaxPushUps(
      String(latestCheckIn?.maxPushUps ?? activeProfile.baselineMaxPushUps)
    );
    setCheckInFiveKmMmSs(
      formatSecondsToMmSs(
        latestCheckIn?.fiveKmTimeSeconds ?? activeProfile.baselineFiveKmSeconds
      )
    );
    setCheckInWeeklySessions(
      String(latestCheckIn?.weeklySessionsCompleted ?? activeProfile.preferredTrainingDaysPerWeek)
    );
    setCheckInSleepHours(String(latestCheckIn?.sleepHoursAvg ?? activeProfile.averageSleepHours));
    setCheckInReadiness(
      String(latestCheckIn?.readinessScore ?? (activeProfile.isBlankProfile ? 0 : 8))
    );
    setCheckInNutritionScore(
      String(latestCheckIn?.nutritionAdherenceScore ?? (activeProfile.isBlankProfile ? 0 : 8))
    );
  }, [selectedClientUid, latestCheckIn, activeProfile]);

  const updateActiveProfile = (
    updater: (prev: ClientComprehensiveProfileData) => ClientComprehensiveProfileData
  ) => {
    setProfilesStore((prevStore) => {
      const current = prevStore[selectedClientUid] || activeProfile;
      const rawUpdated = updater(current);
      const updated: ClientComprehensiveProfileData = {
        ...rawUpdated,
        isBlankProfile: false,
      };
      const nextStore = {
        ...prevStore,
        [selectedClientUid]: updated,
      };
      saveAllClientComprehensiveProfiles(nextStore);
      return nextStore;
    });
  };

  useEffect(() => {
    const handleUnifiedMacroSync = () => {
      const unified = readUnifiedDailyMacroTargets();
      if (!unified.userConfigured) return;
      setProfilesStore((prevStore) => {
        const cur = prevStore[selectedClientUid];
        if (!cur) return prevStore;
        if (
          cur.targetDailyCalories === unified.caloriesKcal &&
          cur.targetProteinGrams === unified.proteinGrams &&
          cur.targetCarbsGrams === unified.carbsGrams &&
          cur.targetFatGrams === unified.fatGrams
        ) {
          return prevStore;
        }
        return {
          ...prevStore,
          [selectedClientUid]: {
            ...cur,
            isBlankProfile: false,
            targetDailyCalories: unified.caloriesKcal,
            targetProteinGrams: unified.proteinGrams,
            targetCarbsGrams: unified.carbsGrams,
            targetFatGrams: unified.fatGrams,
          },
        };
      });
    };
    window.addEventListener('collett-macro-targets-updated', handleUnifiedMacroSync);
    const handleExternalGoalScheduleSync = () => {
      setProfilesStore(loadAllClientComprehensiveProfiles(members));
    };
    window.addEventListener('collett-goal-schedule-updated', handleExternalGoalScheduleSync);
    window.addEventListener(ALL_TEST_DATA_CLEARED_EVENT, handleExternalGoalScheduleSync);
    return () => {
      window.removeEventListener('collett-macro-targets-updated', handleUnifiedMacroSync);
      window.removeEventListener('collett-goal-schedule-updated', handleExternalGoalScheduleSync);
      window.removeEventListener(ALL_TEST_DATA_CLEARED_EVENT, handleExternalGoalScheduleSync);
    };
  }, [selectedClientUid, members]);

  useEffect(() => {
    if (hasClearedTestData) {
      setProfilesStore(loadAllClientComprehensiveProfiles(members));
    }
  }, [hasClearedTestData, members]);

  const handleSaveFullProfileQuestionnaire = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedDays =
      activeProfile.selectedTrainingDays &&
      activeProfile.selectedTrainingDays.length === activeProfile.preferredTrainingDaysPerWeek
        ? activeProfile.selectedTrainingDays
        : getDefaultSelectedTrainingDays(activeProfile.preferredTrainingDaysPerWeek);
    const activeGoals = getNormalizedSelectedGoals(activeProfile);
    const wmCfg = loadWorkoutMasterConfig();
    const goalChangedFromOriginal =
      activeProfile.originalQuestionnaireSnapshot &&
      activeProfile.originalQuestionnaireSnapshot.primaryGoal !== activeProfile.primaryGoal;
    const resolvedRoutine =
      !activeProfile.plannedWeeklyRoutine ||
      goalChangedFromOriginal ||
      wmCfg.questionnaireSettings.autoRegenerateDiaryOnSave
        ? buildSuggestedWeeklyRoutineForProfile(
            { ...activeProfile, selectedGoals: activeGoals },
            resolvedDays,
            activeProfile.primaryGoal,
            activeGoals
          )
        : activeProfile.plannedWeeklyRoutine;
    const baselineWorkout = buildBaselineWorkoutSuggestion(
      { ...activeProfile, selectedGoals: activeGoals },
      resolvedRoutine,
      resolvedDays,
      'client_profile_questionnaire'
    );

    const originalSnapshot =
      activeProfile.originalQuestionnaireSnapshot ||
      createQuestionnaireSnapshotFromProfile(activeProfile, {
        versionNumber: 1,
        versionLabel: 'Original Day-1 Intake Questionnaire',
        recordedAtIso: activeProfile.baselineRecordedDateIso || todayIso,
        amendmentSummaryNote: 'Original Day-1 Intake Questionnaire.',
      });
    const prevAmendments = activeProfile.amendedQuestionnaireHistory || [];
    const nextVersionNumber = prevAmendments.length + 2;
    const amendedSnapshot = createQuestionnaireSnapshotFromProfile(activeProfile, {
      versionNumber: nextVersionNumber,
      versionLabel: `Amended Version ${nextVersionNumber} (${todayIso})`,
      recordedAtIso: todayIso,
      amendmentSummaryNote: `Client saved updated Goal Questionnaire (${activeGoals.join(' + ')}, ${resolvedDays.length} days/wk) & Biometrics on ${todayIso}.`,
    });
    const updatedProfileWithHistory: ClientComprehensiveProfileData = {
      ...activeProfile,
      isBlankProfile: false,
      baselineRecordedDateIso:
        activeProfile.baselineRecordedDateIso && activeProfile.baselineRecordedDateIso !== 'Unknown'
          ? activeProfile.baselineRecordedDateIso
          : todayIso,
      selectedGoals: activeGoals,
      selectedTrainingDays: resolvedDays,
      plannedWeeklyRoutine: resolvedRoutine,
      suggestedBaselineWorkout: baselineWorkout,
      originalQuestionnaireSnapshot: originalSnapshot,
      amendedQuestionnaireHistory: [...prevAmendments, amendedSnapshot],
    };
    const nextStore = {
      ...profilesStore,
      [selectedClientUid]: updatedProfileWithHistory,
    };
    setProfilesStore(nextStore);
    saveAllClientComprehensiveProfiles(nextStore);
    const mappedProfileGoalType = mapMemberGoalToPrimaryGoalType(activeProfile.primaryGoal);
    const mappedProfileGoalLabel = getWorkoutGoalOptionByType(mappedProfileGoalType).label;
    syncUnifiedDailyMacroTargets({
      caloriesKcal: Math.round(activeProfile.targetDailyCalories),
      proteinGrams: Math.round(activeProfile.targetProteinGrams),
      carbsGrams: Math.round(activeProfile.targetCarbsGrams),
      fatGrams: Math.round(activeProfile.targetFatGrams),
      selectedWorkoutGoal: mappedProfileGoalType,
      selectedWorkoutGoalLabel: mappedProfileGoalLabel,
      userConfigured: true,
      source: 'client_profile_questionnaire',
    });
    markUserQuestionnaireCompleted(selectedClientUid, 'client_profile_questionnaire', {
      workoutGoalType: mappedProfileGoalType,
      workoutGoalLabel: mappedProfileGoalLabel,
    });
    const currentWeight = latestCheckIn?.weightKg ?? activeProfile.baselineWeightKg;
    if (onUpdateMemberBaselineInApp) {
      onUpdateMemberBaselineInApp(selectedClientUid, {
        displayName: activeProfile.displayName,
        goal: activeProfile.primaryGoal,
        teamName: activeProfile.teamName,
        specificGoalTarget: activeProfile.specific12WeekTarget,
        currentWeightKg: Math.round(currentWeight),
        targetWeightKg: Math.round(activeProfile.targetWeightKg),
        targetDailyCalories: Math.round(activeProfile.targetDailyCalories),
        targetProteinGrams: Math.round(activeProfile.targetProteinGrams),
        targetCarbsGrams: Math.round(activeProfile.targetCarbsGrams),
        targetFatGrams: Math.round(activeProfile.targetFatGrams),
        coachPersonalNote: activeProfile.trainerEvaluationSummary,
      });
    }
    if (onClearOrOverwriteTestData) {
      onClearOrOverwriteTestData('profile_completed', {
        userId: selectedClientUid,
        userName: activeProfile.displayName,
        teamName: activeProfile.teamName,
        dateIso: todayIso,
        bodyweightKg: Math.round(currentWeight),
        benchmarkLiftKg: Math.round(
          Math.max(
            activeProfile.baselineDeadliftKg,
            activeProfile.baselineSquatKg,
            activeProfile.baselineBenchPressKg
          )
        ),
        fiveKmTimeSeconds: activeProfile.baselineFiveKmSeconds,
        weeklySessionsCount: activeProfile.preferredTrainingDaysPerWeek,
        readinessScore: 8,
        proteinGrams: Math.round(activeProfile.targetProteinGrams),
        carbsGrams: Math.round(activeProfile.targetCarbsGrams),
        fatGrams: Math.round(activeProfile.targetFatGrams),
        totalMacrosGrams: Math.round(
          activeProfile.targetProteinGrams +
            activeProfile.targetCarbsGrams +
            activeProfile.targetFatGrams
        ),
        caloriesKcal: Math.round(activeProfile.targetDailyCalories),
        note: `Client Profile Baseline Overwrite: ${activeProfile.specific12WeekTarget}`.slice(
          0,
          240
        ),
        sharedWithTeam: true,
        visibility: 'community',
      });
    }
    setSavedBannerMessage(
      `Saved complete Client Profile & Baseline Benchmarks for ${activeProfile.displayName} and overwritten all sample test data with your personal baseline!`
    );
  };

  const handleSubmitWeeklySundayCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingCheckIn(true);

    const weightNum = Math.max(30, Math.min(300, parseFloat(checkInWeightKg) || activeProfile.baselineWeightKg));
    const waistNum = Math.max(40, Math.min(220, parseFloat(checkInWaistCm) || activeProfile.baselineWaistCm));
    const hipsNum = Math.max(40, Math.min(220, parseFloat(checkInHipsCm) || activeProfile.baselineHipsCm));
    const chestNum = Math.max(40, Math.min(220, parseFloat(checkInChestCm) || activeProfile.baselineChestCm));
    const bodyFatNum = Math.max(4, Math.min(60, parseFloat(checkInBodyFatPct) || activeProfile.baselineBodyFatPct));
    const squatNum = Math.max(0, Math.min(400, parseFloat(checkInSquatKg) || activeProfile.baselineSquatKg));
    const deadliftNum = Math.max(0, Math.min(450, parseFloat(checkInDeadliftKg) || activeProfile.baselineDeadliftKg));
    const benchNum = Math.max(0, Math.min(300, parseFloat(checkInBenchKg) || activeProfile.baselineBenchPressKg));
    const fiveKmSeconds = parseMmSsToSeconds(checkInFiveKmMmSs, activeProfile.baselineFiveKmSeconds);
    const sessionsNum = Math.max(0, Math.min(14, parseInt(checkInWeeklySessions, 10) || 3));
    const sleepNum = Math.max(3, Math.min(12, parseFloat(checkInSleepHours) || 7));
    const readinessNum = Math.max(1, Math.min(10, parseInt(checkInReadiness, 10) || 8));
    const nutritionNum = Math.max(1, Math.min(10, parseInt(checkInNutritionScore, 10) || 8));

    const noteClean =
      checkInNotes.trim() ||
      `Sunday Check-In: ${weightNum}kg BW · ${waistNum}cm Waist · ${deadliftNum}kg Deadlift · ${sessionsNum} sessions completed`;

    const newCheckIn: WeeklyMeasurementCheckIn = {
      id: `wk_${selectedClientUid}_${Date.now()}`,
      weekSundayIso: mostRecentSundayIso,
      loggedAtIso: todayIso,
      weightKg: Number(weightNum.toFixed(1)),
      waistCm: Number(waistNum.toFixed(1)),
      hipsCm: Number(hipsNum.toFixed(1)),
      chestCm: Number(chestNum.toFixed(1)),
      bodyFatPct: Number(bodyFatNum.toFixed(1)),
      squatBenchmarkKg: Math.round(squatNum),
      deadliftBenchmarkKg: Math.round(deadliftNum),
      benchPressBenchmarkKg: Math.round(benchNum),
      fiveKmTimeSeconds: fiveKmSeconds,
      weeklySessionsCompleted: sessionsNum,
      sleepHoursAvg: Number(sleepNum.toFixed(1)),
      readinessScore: readinessNum,
      nutritionAdherenceScore: nutritionNum,
      clientNotes: noteClean,
    };

    updateActiveProfile((prev) => ({
      ...prev,
      weeklyCheckIns: [
        newCheckIn,
        ...prev.weeklyCheckIns.filter((item) => item.weekSundayIso !== mostRecentSundayIso),
      ],
      lastWeeklyPromptDismissedSundayIso: mostRecentSundayIso,
    }));

    try {
      await onSaveProgressCheckinToApp({
        userId: selectedClientUid,
        userName: activeProfile.displayName,
        teamName: activeProfile.teamName,
        dateIso: todayIso,
        bodyweightKg: Math.round(weightNum),
        benchmarkLiftKg: Math.round(Math.max(deadliftNum, squatNum, benchNum)),
        fiveKmTimeSeconds: fiveKmSeconds,
        weeklySessionsCount: sessionsNum,
        readinessScore: readinessNum,
        note: `${noteClean} (Waist: ${waistNum}cm, Squat: ${squatNum}kg, Deadlift: ${deadliftNum}kg)`.slice(
          0,
          240
        ),
        sharedWithTeam: shareCheckInWithSquad,
        visibility: 'community',
        proteinGrams: activeProfile.targetProteinGrams,
        carbsGrams: activeProfile.targetCarbsGrams,
        fatGrams: activeProfile.targetFatGrams,
        caloriesKcal: activeProfile.targetDailyCalories,
      });
    } finally {
      setIsSavingCheckIn(false);
      setShowWeeklySundayModal(false);
      setCheckInNotes('');
      setSavedBannerMessage(
        `Weekly Sunday Check-In recorded for ${activeProfile.displayName} (${weightNum.toFixed(
          1
        )} kg weight · ${waistNum.toFixed(1)} cm waist · ${deadliftNum} kg deadlift)!`
      );
    }
  };

  const handleRecordNewDatedStatistics = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingCheckIn(true);

    const chosenDateIso = (recordStatsDateIso || todayIso).slice(0, 10);
    const chosenDateSundayIso = getMostRecentSundayIso(new Date(`${chosenDateIso}T12:00:00`));

    const weightNum = Math.max(
      30,
      Math.min(300, parseFloat(checkInWeightKg) || activeProfile.baselineWeightKg)
    );
    const waistNum = Math.max(
      40,
      Math.min(220, parseFloat(checkInWaistCm) || activeProfile.baselineWaistCm)
    );
    const hipsNum = Math.max(
      40,
      Math.min(220, parseFloat(checkInHipsCm) || activeProfile.baselineHipsCm)
    );
    const chestNum = Math.max(
      40,
      Math.min(220, parseFloat(checkInChestCm) || activeProfile.baselineChestCm)
    );
    const bodyFatNum = Math.max(
      4,
      Math.min(60, parseFloat(checkInBodyFatPct) || activeProfile.baselineBodyFatPct)
    );
    const restingHrNum = Math.max(
      30,
      Math.min(200, parseInt(checkInRestingHrBpm, 10) || activeProfile.baselineRestingHrBpm)
    );
    const squatNum = Math.max(
      0,
      Math.min(400, parseFloat(checkInSquatKg) || activeProfile.baselineSquatKg)
    );
    const deadliftNum = Math.max(
      0,
      Math.min(450, parseFloat(checkInDeadliftKg) || activeProfile.baselineDeadliftKg)
    );
    const benchNum = Math.max(
      0,
      Math.min(300, parseFloat(checkInBenchKg) || activeProfile.baselineBenchPressKg)
    );
    const overheadPressNum = Math.max(
      0,
      Math.min(250, parseFloat(checkInOverheadPressKg) || activeProfile.baselineOverheadPressKg)
    );
    const plankHoldNum = Math.max(
      0,
      Math.min(1800, parseInt(checkInPlankHoldSeconds, 10) || activeProfile.baselinePlankHoldSeconds)
    );
    const maxPushUpsNum = Math.max(
      0,
      Math.min(500, parseInt(checkInMaxPushUps, 10) || activeProfile.baselineMaxPushUps)
    );
    const fiveKmSeconds = parseMmSsToSeconds(
      checkInFiveKmMmSs,
      activeProfile.baselineFiveKmSeconds
    );
    const sessionsNum = Math.max(0, Math.min(14, parseInt(checkInWeeklySessions, 10) || 3));
    const sleepNum = Math.max(3, Math.min(12, parseFloat(checkInSleepHours) || 7));
    const readinessNum = Math.max(1, Math.min(10, parseInt(checkInReadiness, 10) || 8));
    const nutritionNum = Math.max(1, Math.min(10, parseInt(checkInNutritionScore, 10) || 8));

    const noteClean =
      checkInNotes.trim() ||
      `Statistics Update (${formatDateDdMmYyyy(chosenDateIso)}): ${weightNum}kg BW · ${waistNum}cm Waist · ${squatNum}kg Squat · ${deadliftNum}kg Deadlift · ${benchNum}kg Bench`;

    const newStatRecord: WeeklyMeasurementCheckIn = {
      id: `stat_${selectedClientUid}_${chosenDateIso}_${Date.now()}`,
      weekSundayIso: chosenDateSundayIso,
      loggedAtIso: chosenDateIso,
      weightKg: Number(weightNum.toFixed(1)),
      waistCm: Number(waistNum.toFixed(1)),
      hipsCm: Number(hipsNum.toFixed(1)),
      chestCm: Number(chestNum.toFixed(1)),
      bodyFatPct: Number(bodyFatNum.toFixed(1)),
      restingHrBpm: Math.round(restingHrNum),
      squatBenchmarkKg: Math.round(squatNum),
      deadliftBenchmarkKg: Math.round(deadliftNum),
      benchPressBenchmarkKg: Math.round(benchNum),
      overheadPressKg: Math.round(overheadPressNum),
      plankHoldSeconds: Math.round(plankHoldNum),
      maxPushUps: Math.round(maxPushUpsNum),
      fiveKmTimeSeconds: fiveKmSeconds,
      weeklySessionsCompleted: sessionsNum,
      sleepHoursAvg: Number(sleepNum.toFixed(1)),
      readinessScore: readinessNum,
      nutritionAdherenceScore: nutritionNum,
      clientNotes: noteClean,
    };

    updateActiveProfile((prev) => ({
      ...prev,
      weeklyCheckIns: [
        newStatRecord,
        ...prev.weeklyCheckIns.filter((item) => item.loggedAtIso !== chosenDateIso),
      ].sort((a, b) => b.loggedAtIso.localeCompare(a.loggedAtIso)),
      lastWeeklyPromptDismissedSundayIso: mostRecentSundayIso,
    }));

    if (onUpdateMemberBaselineInApp) {
      onUpdateMemberBaselineInApp(selectedClientUid, {
        currentWeightKg: Math.round(weightNum),
      });
    }

    try {
      await onSaveProgressCheckinToApp({
        userId: selectedClientUid,
        userName: activeProfile.displayName,
        teamName: activeProfile.teamName,
        dateIso: chosenDateIso,
        bodyweightKg: Math.round(weightNum),
        benchmarkLiftKg: Math.round(Math.max(deadliftNum, squatNum, benchNum)),
        fiveKmTimeSeconds: fiveKmSeconds,
        weeklySessionsCount: sessionsNum,
        readinessScore: readinessNum,
        note: `${noteClean} (Waist: ${waistNum}cm, Squat: ${squatNum}kg, Deadlift: ${deadliftNum}kg)`.slice(
          0,
          240
        ),
        sharedWithTeam: shareCheckInWithSquad,
        visibility: 'community',
        proteinGrams: activeProfile.targetProteinGrams,
        carbsGrams: activeProfile.targetCarbsGrams,
        fatGrams: activeProfile.targetFatGrams,
        caloriesKcal: activeProfile.targetDailyCalories,
      });
    } finally {
      setIsSavingCheckIn(false);
      setShowRecordNewStatsPanel(false);
      setShowUploadWeeklyStatsModal(false);
      setWeeklyStatsFileUploadNotice(null);
      setCheckInNotes('');
      setSavedBannerMessage(
        `Uploaded weekly statistics for ${formatDateDdMmYyyy(chosenDateIso)} (${weightNum.toFixed(1)} kg weight · ${waistNum.toFixed(
          1
        )} cm waist · ${squatNum} kg squat · ${deadliftNum} kg deadlift) — populated in your Fitness Tracker & Summary Chart!`
      );
      setTimeout(() => {
        document
          .getElementById('recorded-statistics-summary-chart')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  };

  const handleWeeklyStatsFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = String(evt.target?.result || '').trim();
        if (file.name.endsWith('.json') || text.startsWith('{') || text.startsWith('[')) {
          const parsed = JSON.parse(text);
          const item = Array.isArray(parsed) ? parsed[0] : parsed.weeklyCheckIns?.[0] || parsed;
          if (item && typeof item === 'object') {
            if (item.loggedAtIso || item.dateIso || item.date) {
              setRecordStatsDateIso(String(item.loggedAtIso || item.dateIso || item.date).slice(0, 10));
            }
            if (item.weightKg || item.bodyweightKg) setCheckInWeightKg(String(item.weightKg || item.bodyweightKg));
            if (item.waistCm) setCheckInWaistCm(String(item.waistCm));
            if (item.hipsCm) setCheckInHipsCm(String(item.hipsCm));
            if (item.chestCm) setCheckInChestCm(String(item.chestCm));
            if (item.bodyFatPct) setCheckInBodyFatPct(String(item.bodyFatPct));
            if (item.restingHrBpm) setCheckInRestingHrBpm(String(item.restingHrBpm));
            if (item.squatBenchmarkKg || item.squatKg) setCheckInSquatKg(String(item.squatBenchmarkKg || item.squatKg));
            if (item.deadliftBenchmarkKg || item.deadliftKg) setCheckInDeadliftKg(String(item.deadliftBenchmarkKg || item.deadliftKg));
            if (item.benchPressBenchmarkKg || item.benchPressKg) setCheckInBenchKg(String(item.benchPressBenchmarkKg || item.benchPressKg));
            if (item.overheadPressKg) setCheckInOverheadPressKg(String(item.overheadPressKg));
            if (item.weeklySessionsCompleted) setCheckInWeeklySessions(String(item.weeklySessionsCompleted));
            setWeeklyStatsFileUploadNotice(`Loaded weekly statistics from ${file.name}. Click "Upload & Populate Fitness Tracker" below to save.`);
          }
        } else {
          // Parse simple CSV or key:value lines
          const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          if (lines.length >= 2) {
            const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
            const vals = lines[1].split(',').map((v) => v.trim());
            headers.forEach((h, idx) => {
              const v = vals[idx];
              if (!v) return;
              if (h.includes('date')) setRecordStatsDateIso(v.slice(0, 10));
              else if (h.includes('weight')) setCheckInWeightKg(v);
              else if (h.includes('waist')) setCheckInWaistCm(v);
              else if (h.includes('hip')) setCheckInHipsCm(v);
              else if (h.includes('chest')) setCheckInChestCm(v);
              else if (h.includes('fat')) setCheckInBodyFatPct(v);
              else if (h.includes('squat')) setCheckInSquatKg(v);
              else if (h.includes('deadlift')) setCheckInDeadliftKg(v);
              else if (h.includes('bench')) setCheckInBenchKg(v);
            });
            setWeeklyStatsFileUploadNotice(`Parsed CSV weekly statistics from ${file.name}. Review values below and click "Upload & Populate Fitness Tracker".`);
          }
        }
      } catch {
        setWeeklyStatsFileUploadNotice('Could not parse file automatically — please enter or verify your weekly statistics below.');
      }
    };
    reader.readAsText(file);
  };

  const handleSnoozeWeeklyPrompt = () => {
    updateActiveProfile((prev) => ({
      ...prev,
      lastWeeklyPromptDismissedSundayIso: mostRecentSundayIso,
    }));
    setShowWeeklySundayModal(false);
  };

  const completionStats = useMemo(
    () => calculateProfileCompletion(activeProfile),
    [activeProfile]
  );

  // Compute Benchmark Deltas (Original Baseline -> Current Latest -> 12-Week Target)
  const benchmarkMetrics = useMemo(() => {
    const currentWeight = latestCheckIn?.weightKg ?? activeProfile.baselineWeightKg;
    const currentWaist = latestCheckIn?.waistCm ?? activeProfile.baselineWaistCm;
    const currentHips = latestCheckIn?.hipsCm ?? activeProfile.baselineHipsCm;
    const currentChest = latestCheckIn?.chestCm ?? activeProfile.baselineChestCm;
    const currentBodyFat = latestCheckIn?.bodyFatPct ?? activeProfile.baselineBodyFatPct;
    const currentSquat = latestCheckIn?.squatBenchmarkKg ?? activeProfile.baselineSquatKg;
    const currentDeadlift =
      latestCheckIn?.deadliftBenchmarkKg ?? activeProfile.baselineDeadliftKg;
    const currentBench =
      latestCheckIn?.benchPressBenchmarkKg ?? activeProfile.baselineBenchPressKg;
    const currentFiveKm =
      latestCheckIn?.fiveKmTimeSeconds ?? activeProfile.baselineFiveKmSeconds;

    const weightDelta = Number((currentWeight - activeProfile.baselineWeightKg).toFixed(1));
    const waistDelta = Number((currentWaist - activeProfile.baselineWaistCm).toFixed(1));
    const hipsDelta = Number((currentHips - activeProfile.baselineHipsCm).toFixed(1));
    const chestDelta = Number((currentChest - activeProfile.baselineChestCm).toFixed(1));
    const bodyFatDelta = Number((currentBodyFat - activeProfile.baselineBodyFatPct).toFixed(1));
    const squatDelta = currentSquat - activeProfile.baselineSquatKg;
    const deadliftDelta = currentDeadlift - activeProfile.baselineDeadliftKg;
    const benchDelta = currentBench - activeProfile.baselineBenchPressKg;
    const fiveKmDeltaSeconds = currentFiveKm - activeProfile.baselineFiveKmSeconds;

    return {
      currentWeight,
      currentWaist,
      currentHips,
      currentChest,
      currentBodyFat,
      currentSquat,
      currentDeadlift,
      currentBench,
      currentFiveKm,
      weightDelta,
      waistDelta,
      hipsDelta,
      chestDelta,
      bodyFatDelta,
      squatDelta,
      deadliftDelta,
      benchDelta,
      fiveKmDeltaSeconds,
    };
  }, [activeProfile, latestCheckIn]);

  // =========================================================================
  // 7-DAY REINSTATE WINDOW FOR CLEARED TEST DATA + EXPORT / IMPORT DATA STATE
  // =========================================================================
  const [showImportDataModal, setShowImportDataModal] = useState<boolean>(false);
  const [importFileName, setImportFileName] = useState<string>('');
  const [importParsedBackup, setImportParsedBackup] =
    useState<ClientFullDataBackupPayload | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importStrategy, setImportStrategy] = useState<'overwrite' | 'merge'>('merge');

  const reinstateWindowInfo = useMemo(() => {
    if (!clearedTestDataBackup) return null;
    const nowMs = Date.now();
    const remainingMs = clearedTestDataBackup.expiresAtMs - nowMs;
    if (remainingMs <= 0) return null;
    const daysLeft = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
    const hoursLeft = Math.max(
      1,
      Math.floor((remainingMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000))
    );
    const expiresDateLabel = formatDateDdMmYyyy(clearedTestDataBackup.expiresAtMs);
    return {
      daysLeft,
      hoursLeft,
      expiresDateLabel,
      workoutCount: clearedTestDataBackup.workoutLogs.length,
      mealCount: clearedTestDataBackup.mealSchedules.length,
      checkinCount: clearedTestDataBackup.progressCheckins.length,
    };
  }, [clearedTestDataBackup]);

  const handleExportClientData = () => {
    if (!isTrainerAdmin) return;
    const allClientAdded = loadAllClientAddedExercises();
    const savedTemplates = readAllSavedWorkoutTemplates();
    const memberObj = members.find((m) => m.uid === selectedClientUid);
    const allWeeklyCheckInsCount = Object.values(profilesStore).reduce(
      (sum, prof) => sum + (Array.isArray(prof.weeklyCheckIns) ? prof.weeklyCheckIns.length : 0),
      0
    );

    const localStorageSnapshot: Record<string, string> = {};
    if (typeof window !== 'undefined') {
      try {
        for (let i = 0; i < window.localStorage.length; i += 1) {
          const k = window.localStorage.key(i);
          if (k) {
            const v = window.localStorage.getItem(k);
            if (v !== null) {
              localStorageSnapshot[k] = v;
            }
          }
        }
      } catch {
        // ignore storage errors
      }
    }

    const payload: ClientFullDataBackupPayload = {
      schemaVersion: 'jsc_full_system_data_backup_v2',
      exportedAtIso: new Date().toISOString(),
      exportedClientUid: 'all_system_data',
      exportedClientName: 'All System & Client Data Backup',
      counts: {
        members: members.length,
        clientProfiles: Object.keys(profilesStore).length,
        meals: mealSchedules.length,
        statisticsCheckIns: progressCheckins.length,
        weeklyCheckIns: allWeeklyCheckInsCount,
        addedExercises: allClientAdded.length,
        previousWorkouts: workoutLogs.length,
        workoutTemplates: savedTemplates.length,
        bookings: bookings.length,
        localStorageKeys: Object.keys(localStorageSnapshot).length,
      },
      data: {
        clientProfile: activeProfile,
        allClientProfiles: profilesStore,
        members,
        memberProfile: memberObj,
        mealSchedules,
        progressCheckins,
        weeklyCheckIns: activeProfile.weeklyCheckIns,
        clientAddedExercises: allClientAdded,
        workoutLogs,
        savedWorkoutTemplates: savedTemplates,
        bookings,
        localStorageSnapshot,
      },
    };

    const jsonString = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `jsc-pt-full-system-backup-${todayIso}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);

    setSavedBannerMessage(
      `Admin Full System Backup Exported: ${members.length} Members, ${Object.keys(profilesStore).length} Client Profiles, ${bookings.length} Bookings, ${workoutLogs.length} Workouts, ${mealSchedules.length} Meals, ${progressCheckins.length} Check-Ins, and ${Object.keys(localStorageSnapshot).length} System Settings!`
    );
  };

  const handleImportFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    setImportError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const rawText = String(event.target?.result || '');
        const parsed = JSON.parse(rawText);
        if (!parsed || typeof parsed !== 'object') {
          setImportError('Invalid JSON file. Please select a valid Collett Client Data export file.');
          setImportParsedBackup(null);
          return;
        }

        const dataNode = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        const importedProfile: ClientComprehensiveProfileData =
          dataNode.clientProfile && typeof dataNode.clientProfile === 'object'
            ? {
                ...activeProfile,
                ...dataNode.clientProfile,
                uid: selectedClientUid,
              }
            : activeProfile;

        const importedMeals: MealScheduleEntry[] = Array.isArray(dataNode.mealSchedules)
          ? dataNode.mealSchedules
          : [];
        const importedStats: FitnessProgressEntry[] = Array.isArray(dataNode.progressCheckins)
          ? dataNode.progressCheckins
          : [];
        const importedWeeklyCheckIns: WeeklyMeasurementCheckIn[] = Array.isArray(
          dataNode.weeklyCheckIns
        )
          ? dataNode.weeklyCheckIns
          : Array.isArray(importedProfile.weeklyCheckIns)
            ? importedProfile.weeklyCheckIns
            : [];
        const importedAddedExercises: ClientAddedExerciseRecord[] = Array.isArray(
          dataNode.clientAddedExercises
        )
          ? dataNode.clientAddedExercises
          : [];
        const importedWorkouts: WorkoutLog[] = Array.isArray(dataNode.workoutLogs)
          ? dataNode.workoutLogs
          : [];
        const importedTemplates: WorkoutTemplate[] = Array.isArray(
          dataNode.savedWorkoutTemplates
        )
          ? dataNode.savedWorkoutTemplates
          : [];
        const importedBookings: Booking[] = Array.isArray(dataNode.bookings)
          ? dataNode.bookings
          : [];

        const importedMembers: MemberProfile[] | undefined = Array.isArray(dataNode.members)
          ? dataNode.members
          : undefined;
        const importedLocalStorageSnapshot: Record<string, string> | undefined =
          dataNode.localStorageSnapshot && typeof dataNode.localStorageSnapshot === 'object'
            ? dataNode.localStorageSnapshot
            : undefined;
        const importedAllProfiles: Record<string, ClientComprehensiveProfileData> | undefined =
          dataNode.allClientProfiles && typeof dataNode.allClientProfiles === 'object'
            ? dataNode.allClientProfiles
            : undefined;

        const normalizedPayload: ClientFullDataBackupPayload = {
          schemaVersion: 'jsc_full_system_data_backup_v2',
          exportedAtIso: parsed.exportedAtIso || new Date().toISOString(),
          exportedClientUid: parsed.exportedClientUid || 'all_system_data',
          exportedClientName:
            parsed.exportedClientName || 'All System & Client Data Backup',
          counts: {
            members: importedMembers ? importedMembers.length : members.length,
            clientProfiles: importedAllProfiles ? Object.keys(importedAllProfiles).length : 1,
            meals: importedMeals.length,
            statisticsCheckIns: importedStats.length,
            weeklyCheckIns: importedWeeklyCheckIns.length,
            addedExercises: importedAddedExercises.length,
            previousWorkouts: importedWorkouts.length,
            workoutTemplates: importedTemplates.length,
            bookings: importedBookings.length,
            localStorageKeys: importedLocalStorageSnapshot
              ? Object.keys(importedLocalStorageSnapshot).length
              : 0,
          },
          data: {
            clientProfile: {
              ...importedProfile,
              weeklyCheckIns: importedWeeklyCheckIns,
            },
            allClientProfiles: importedAllProfiles,
            members: importedMembers,
            memberProfile: dataNode.memberProfile,
            mealSchedules: importedMeals,
            progressCheckins: importedStats,
            weeklyCheckIns: importedWeeklyCheckIns,
            clientAddedExercises: importedAddedExercises,
            workoutLogs: importedWorkouts,
            savedWorkoutTemplates: importedTemplates,
            bookings: importedBookings,
            localStorageSnapshot: importedLocalStorageSnapshot,
          },
        };

        setImportParsedBackup(normalizedPayload);
      } catch {
        setImportError(
          'Could not parse JSON backup file. Please choose a valid .json system backup file.'
        );
        setImportParsedBackup(null);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmApplyImport = () => {
    if (!isTrainerAdmin || !importParsedBackup) return;
    const { data } = importParsedBackup;
    const importedProf = data.clientProfile;

    // 0. Restore localStorageSnapshot (Overwrite All vs Merge)
    if (data.localStorageSnapshot && typeof window !== 'undefined') {
      try {
        for (const [k, v] of Object.entries(data.localStorageSnapshot)) {
          if (typeof v !== 'string') continue;
          if (importStrategy === 'overwrite' || window.localStorage.getItem(k) === null) {
            window.localStorage.setItem(k, v);
          }
        }
      } catch {
        // ignore storage quota errors
      }
    }

    // 1. Update All Client Comprehensive Profiles (Overwrite All vs Merge)
    setProfilesStore((prevStore) => {
      if (importStrategy === 'overwrite') {
        const nextStore: Record<string, ClientComprehensiveProfileData> = data.allClientProfiles
          ? { ...data.allClientProfiles }
          : {
              ...prevStore,
              [selectedClientUid]: {
                ...(prevStore[selectedClientUid] || activeProfile),
                ...importedProf,
                uid: selectedClientUid,
              },
            };
        saveAllClientComprehensiveProfiles(nextStore);
        return nextStore;
      }

      const nextStore: Record<string, ClientComprehensiveProfileData> = {
        ...prevStore,
      };
      const incomingMap: Record<string, ClientComprehensiveProfileData> = data.allClientProfiles
        ? data.allClientProfiles
        : { [selectedClientUid]: importedProf };

      for (const [uid, incProf] of Object.entries(incomingMap)) {
        const curProf = nextStore[uid];
        if (!curProf) {
          nextStore[uid] = incProf;
          continue;
        }
        const weeklyMap = new Map<string, WeeklyMeasurementCheckIn>();
        for (const w of curProf.weeklyCheckIns || []) {
          weeklyMap.set(w.id || w.weekSundayIso, w);
        }
        for (const w of incProf.weeklyCheckIns || []) {
          weeklyMap.set(w.id || w.weekSundayIso, w);
        }
        const mergedWeekly = Array.from(weeklyMap.values()).sort((a, b) =>
          b.loggedAtIso.localeCompare(a.loggedAtIso)
        );
        nextStore[uid] = {
          ...curProf,
          ...incProf,
          uid,
          weeklyCheckIns: mergedWeekly,
          customExerciseWeightsKg: {
            ...(curProf.customExerciseWeightsKg || {}),
            ...(incProf.customExerciseWeightsKg || {}),
          },
          customExerciseSets: {
            ...(curProf.customExerciseSets || {}),
            ...(incProf.customExerciseSets || {}),
          },
          customExerciseReps: {
            ...(curProf.customExerciseReps || {}),
            ...(incProf.customExerciseReps || {}),
          },
          plannedWeeklyRoutine: incProf.plannedWeeklyRoutine || curProf.plannedWeeklyRoutine,
        };
      }
      saveAllClientComprehensiveProfiles(nextStore);
      return nextStore;
    });

    // 2. Update Client-Added Exercises in localStorage
    const existingAdded = loadAllClientAddedExercises();
    if (importStrategy === 'overwrite') {
      saveAllClientAddedExercises(data.clientAddedExercises || []);
    } else {
      const byPresetId = new Map<string, ClientAddedExerciseRecord>();
      for (const ex of existingAdded) byPresetId.set(ex.presetId, ex);
      for (const ex of data.clientAddedExercises || []) {
        byPresetId.set(ex.presetId, ex);
      }
      saveAllClientAddedExercises(Array.from(byPresetId.values()));
    }

    // 3. Update Saved Workout Templates if present
    if (Array.isArray(data.savedWorkoutTemplates)) {
      try {
        const currentTemplates = readAllSavedWorkoutTemplates();
        const byTplId = new Map<string, WorkoutTemplate>();
        if (importStrategy === 'merge') {
          for (const t of currentTemplates) byTplId.set(t.id, t);
        }
        for (const t of data.savedWorkoutTemplates) byTplId.set(t.id, t);
        window.localStorage.setItem(
          WORKOUT_TEMPLATES_STORAGE_KEY,
          JSON.stringify(Array.from(byTplId.values()))
        );
        window.dispatchEvent(new Event('collett-workout-templates-updated'));
      } catch {
        // ignore storage quota errors
      }
    }

    // 4. Sync All App-level Members, Meals, Statistics, Previous Workouts, Bookings & Settings
    if (onImportClientDataToApp) {
      onImportClientDataToApp({
        mode: importStrategy,
        targetClientUid: selectedClientUid,
        members: data.members,
        mealSchedules: data.mealSchedules || [],
        workoutLogs: data.workoutLogs || [],
        progressCheckins: data.progressCheckins || [],
        bookings: data.bookings || [],
        memberProfile: data.memberProfile,
        localStorageSnapshot: data.localStorageSnapshot,
      });
    }

    setShowImportDataModal(false);
    setImportParsedBackup(null);
    setImportFileName('');
    setSavedBannerMessage(
      `Admin System Import Complete (${
        importStrategy === 'overwrite' ? 'Overwrote All Data' : 'Merged Data'
      }): ${data.bookings.length} Bookings, ${data.workoutLogs.length} Workouts, ${
        data.mealSchedules.length
      } Meals, and ${data.progressCheckins.length} Check-Ins restored!`
    );
  };

  if (!isRegisteredClient) {
    return null;
  }

  return (
    <div className="bg-white min-h-screen pb-16">
      {/* ===================================================================== */}
      {/* ADMIN-ONLY IMPORT ALL DATA MODAL (OVERWRITE ALL OR MERGE DATA)        */}
      {/* ===================================================================== */}
      {isTrainerAdmin && showImportDataModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-client-data-modal-title"
        >
          <div className="bg-white border-2 border-slate-900 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl my-auto">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-amber-400 uppercase tracking-wider font-bold">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Admin Only · Full System Data Restore &amp; Sync</span>
                </div>
                <h2
                  id="import-client-data-modal-title"
                  className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight"
                >
                  Admin System Restore: Import All Application &amp; Client Data
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Select an exported <code className="text-amber-300">.json</code> system backup file
                  and choose whether to <strong>import and overwrite all data</strong> or{' '}
                  <strong>import and merge data</strong> with existing records.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowImportDataModal(false);
                  setImportError(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                aria-label="Close Import Data modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Step 1: Select Backup File */}
              <div className="space-y-2">
                <label
                  htmlFor="client-data-import-file"
                  className="block text-xs font-mono uppercase tracking-wider font-bold text-slate-700"
                >
                  1. Select Exported System JSON Backup File
                </label>
                <input
                  id="client-data-import-file"
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFileSelected}
                  className="w-full text-xs text-slate-700 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-slate-900 file:text-white hover:file:bg-slate-800 file:cursor-pointer border border-slate-300 rounded-xl p-2 bg-slate-50"
                />
                {importFileName && (
                  <p className="text-xs text-slate-600 font-mono">
                    Selected file: <strong className="text-slate-900">{importFileName}</strong>
                  </p>
                )}
                {importError && (
                  <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 font-medium flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{importError}</span>
                  </div>
                )}
              </div>

              {/* Step 2: Choose Overwrite All or Merge */}
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider font-bold text-slate-700">
                  2. Choose Admin Import Mode (Overwrite All Data vs. Merge Data)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setImportStrategy('merge')}
                    className={`text-left p-3.5 rounded-xl border-2 transition-all cursor-pointer ${
                      importStrategy === 'merge'
                        ? 'border-indigo-600 bg-indigo-50/70'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-bold text-slate-900">
                        Import &amp; Merge Data
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                          importStrategy === 'merge'
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        Safe Merge
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Combines all imported client profiles, bookings, meals, statistics, exercises,
                      workouts, and settings with current data without deleting existing records.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setImportStrategy('overwrite')}
                    className={`text-left p-3.5 rounded-xl border-2 transition-all cursor-pointer ${
                      importStrategy === 'overwrite'
                        ? 'border-rose-600 bg-rose-50/70'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-bold text-slate-900">
                        Import &amp; Overwrite All Data
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                          importStrategy === 'overwrite'
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        Full Overwrite
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Replaces all current application data, client profiles, bookings, meals,
                      statistics, workouts, and system settings with the exact contents of the
                      backup file.
                    </p>
                  </button>
                </div>
              </div>

              {/* Step 3: Preview Parsed Backup Contents */}
              {importParsedBackup && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-emerald-950">
                      System Backup Ready: {importParsedBackup.exportedClientName}
                    </div>
                    <span className="text-[11px] font-mono text-emerald-800">
                      Exported {formatDateDdMmYyyy(importParsedBackup.exportedAtIso)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-center">
                    <div className="rounded-lg bg-white border border-emerald-200 p-2">
                      <div className="text-[10px] font-mono uppercase text-slate-500">
                        Profiles
                      </div>
                      <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                        {importParsedBackup.counts.clientProfiles || 1}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white border border-emerald-200 p-2">
                      <div className="text-[10px] font-mono uppercase text-slate-500">
                        Bookings
                      </div>
                      <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                        {importParsedBackup.counts.bookings}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white border border-emerald-200 p-2">
                      <div className="text-[10px] font-mono uppercase text-slate-500">Meals</div>
                      <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                        {importParsedBackup.counts.meals}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white border border-emerald-200 p-2">
                      <div className="text-[10px] font-mono uppercase text-slate-500">
                        Statistics
                      </div>
                      <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                        {importParsedBackup.counts.statisticsCheckIns +
                          importParsedBackup.counts.weeklyCheckIns}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white border border-emerald-200 p-2">
                      <div className="text-[10px] font-mono uppercase text-slate-500">
                        Workouts
                      </div>
                      <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                        {importParsedBackup.counts.previousWorkouts}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white border border-emerald-200 p-2">
                      <div className="text-[10px] font-mono uppercase text-slate-500">
                        Settings
                      </div>
                      <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                        {importParsedBackup.counts.localStorageKeys || 0}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowImportDataModal(false);
                    setImportError(null);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!importParsedBackup}
                  onClick={handleConfirmApplyImport}
                  className={`px-5 py-2.5 rounded-xl text-white text-xs font-bold uppercase tracking-wide inline-flex items-center gap-2 cursor-pointer transition-colors ${
                    !importParsedBackup
                      ? 'bg-slate-300 cursor-not-allowed'
                      : importStrategy === 'overwrite'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-indigo-600 hover:bg-indigo-500'
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {importStrategy === 'overwrite'
                      ? 'Import & Overwrite All Data'
                      : 'Import & Merge Data'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}



      {/* ===================================================================== */}
      {/* UPLOAD WEEKLY STATISTICS MODAL (POPULATES FITNESS TRACKER & COMPARE)  */}
      {/* ===================================================================== */}
      {showUploadWeeklyStatsModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-weekly-stats-modal-title"
        >
          <div className="bg-white border-2 border-slate-900 rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl my-auto">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-emerald-400 uppercase tracking-wider font-bold">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Weekly Progress Comparison &amp; Fitness Tracker Sync</span>
                </div>
                <h2
                  id="upload-weekly-stats-modal-title"
                  className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight"
                >
                  Upload Weekly Statistics ({activeProfile.displayName})
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Upload your weekly body measurements and key lift benchmarks to compare against your Day-1 starting statistics and automatically populate your <strong>Fitness Tracker</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowUploadWeeklyStatsModal(false);
                  setWeeklyStatsFileUploadNotice(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                aria-label="Close Upload Weekly Statistics modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRecordNewDatedStatistics} className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* Optional File Upload (CSV / JSON) */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="weekly-stats-file-input"
                    className="text-xs font-bold text-slate-800 flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-600" />
                    Optional: Upload Weekly Statistics File (.json or .csv) or Enter Below
                  </label>
                  <span className="text-[11px] font-mono text-slate-500">
                    Day-1 Baseline: {activeProfile.baselineWeightKg}kg · {activeProfile.baselineWaistCm}cm Waist · {activeProfile.baselineSquatKg}kg Squat
                  </span>
                </div>
                <input
                  id="weekly-stats-file-input"
                  type="file"
                  accept=".json,.csv,application/json,text/csv"
                  onChange={handleWeeklyStatsFileImport}
                  className="w-full text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-slate-900 file:text-white hover:file:bg-slate-800 file:cursor-pointer border border-slate-300 rounded-lg p-1.5 bg-white"
                />
                {weeklyStatsFileUploadNotice && (
                  <p className="text-xs text-emerald-800 font-semibold bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
                    {weeklyStatsFileUploadNotice}
                  </p>
                )}
              </div>

              {/* Weekly Statistics Input Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Week / Record Date
                  </label>
                  <UkDateInput
                    required
                    value={recordStatsDateIso}
                    onChange={(e) => setRecordStatsDateIso(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Body Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={checkInWeightKg}
                    onChange={(e) => setCheckInWeightKg(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <span className="text-[10px] text-slate-500">Start: {activeProfile.baselineWeightKg} kg</span>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Waist (cm)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={checkInWaistCm}
                    onChange={(e) => setCheckInWaistCm(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <span className="text-[10px] text-slate-500">Start: {activeProfile.baselineWaistCm} cm</span>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Body Fat (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={checkInBodyFatPct}
                    onChange={(e) => setCheckInBodyFatPct(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <span className="text-[10px] text-slate-500">Start: {activeProfile.baselineBodyFatPct}%</span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Hips (cm)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={checkInHipsCm}
                    onChange={(e) => setCheckInHipsCm(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <span className="text-[10px] text-slate-500">Start: {activeProfile.baselineHipsCm} cm</span>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Chest (cm)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={checkInChestCm}
                    onChange={(e) => setCheckInChestCm(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <span className="text-[10px] text-slate-500">Start: {activeProfile.baselineChestCm} cm</span>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Resting HR (bpm)
                  </label>
                  <input
                    type="number"
                    value={checkInRestingHrBpm}
                    onChange={(e) => setCheckInRestingHrBpm(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <span className="text-[10px] text-slate-500">Start: {activeProfile.baselineRestingHrBpm} bpm</span>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    5K Run Time (mm:ss)
                  </label>
                  <input
                    type="text"
                    value={checkInFiveKmMmSs}
                    onChange={(e) => setCheckInFiveKmMmSs(e.target.value)}
                    placeholder="26:30"
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <span className="text-[10px] text-slate-500">
                    Start: {formatSecondsToMmSs(activeProfile.baselineFiveKmSeconds)}
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Squat Benchmark (kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={checkInSquatKg}
                    onChange={(e) => setCheckInSquatKg(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <span className="text-[10px] text-slate-500">Start: {activeProfile.baselineSquatKg} kg</span>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Deadlift Benchmark (kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={checkInDeadliftKg}
                    onChange={(e) => setCheckInDeadliftKg(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <span className="text-[10px] text-slate-500">Start: {activeProfile.baselineDeadliftKg} kg</span>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Bench Press (kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={checkInBenchKg}
                    onChange={(e) => setCheckInBenchKg(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <span className="text-[10px] text-slate-500">Start: {activeProfile.baselineBenchPressKg} kg</span>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Overhead Press (kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={checkInOverheadPressKg}
                    onChange={(e) => setCheckInOverheadPressKg(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <span className="text-[10px] text-slate-500">Start: {activeProfile.baselineOverheadPressKg} kg</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Weekly Progress Notes (Optional)
                </label>
                <input
                  type="text"
                  value={checkInNotes}
                  onChange={(e) => setCheckInNotes(e.target.value)}
                  placeholder="e.g. Week 4 check-in — feeling stronger on barbell squats, waist down 1.5cm..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowUploadWeeklyStatsModal(false);
                    onNavigateToFitnessTracker();
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  <span>View in Fitness Tracker</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowUploadWeeklyStatsModal(false);
                      setWeeklyStatsFileUploadNotice(null);
                    }}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingCheckIn}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wide inline-flex items-center gap-2 cursor-pointer transition-colors shadow-sm"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {isSavingCheckIn
                        ? 'Uploading...'
                        : 'Upload Weekly Statistics & Populate Fitness Tracker'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PAGE HEADER & CLIENT SELECTOR / COMPLETION METER                      */}
      {/* ===================================================================== */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
          {/* Blank Profile Cleared Banner Prompting Questionnaire Completion */}
          {(hasClearedTestData || isGlobalTestDataClearedFlagActive()) && activeProfile.isBlankProfile && (
            <div className="rounded-2xl border-2 border-indigo-300 bg-indigo-50/90 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
              <div className="space-y-1 max-w-3xl">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-indigo-200 text-indigo-950 text-[11px] font-mono uppercase tracking-wider font-bold">
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>All Test Data Cleared · Profile Reset to 0 / Unknown</span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Complete Your Questionnaire to Populate Your Profile &amp; Fitness Tracker
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  Every benchmark, measurement, goal, recorded meal, and workout has been reset to{' '}
                  <strong>0</strong> or <strong>Unknown</strong>. Complete the Questionnaire or fill
                  in your details below to build your personalised profile and tracker purely from
                  your own input.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-center">
                {onOpenQuestionnaire && (
                  <button
                    type="button"
                    onClick={onOpenQuestionnaire}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    <span>Launch Questionnaire →</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenOrEditFullQuestionnaire}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
                >
                  <span>Fill In Profile Form ↓</span>
                </button>
              </div>
            </div>
          )}

          {/* 7-Day Reinstate Cleared Test Data Recovery Banner */}
          {hasClearedTestData && reinstateWindowInfo && onReinstateClearedTestData && (
            <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/90 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
              <div className="space-y-1 max-w-3xl">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-200 text-amber-950 text-[11px] font-mono uppercase tracking-wider font-bold">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    7-Day Data Recovery Window · {reinstateWindowInfo.daysLeft}d{' '}
                    {reinstateWindowInfo.hoursLeft}h Remaining (Until{' '}
                    {reinstateWindowInfo.expiresDateLabel})
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Cleared Test Data Can Be Reinstated Within 7 Days
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  You recently cleared your sample test data (
                  <strong>{reinstateWindowInfo.workoutCount} workouts</strong>,{' '}
                  <strong>{reinstateWindowInfo.mealCount} meals</strong>, and{' '}
                  <strong>{reinstateWindowInfo.checkinCount} statistics check-ins</strong>). You can
                  reinstate all cleared data at any time during your 7-day recovery window.
                </p>
              </div>
              <button
                type="button"
                onClick={onReinstateClearedTestData}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 inline-flex items-center gap-2 cursor-pointer transition-colors shadow-xs self-start lg:self-center"
              >
                <RotateCcw className="w-4 h-4 text-emerald-400" />
                <span>Reinstate Cleared Data</span>
              </button>
            </div>
          )}

          <div className="flex flex-col gap-4 w-full">
            <div className="space-y-1.5 w-full">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium">
                <span>JSC PT &amp; Performance</span>
                <span>·</span>
                <span>
                  {standaloneSchedulePageMode
                    ? 'Client Workout Schedule & Routine Builder'
                    : 'Client Baseline & Progress Benchmarking'}
                </span>
              </div>
              <h1 className="w-full font-display text-3xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight">
                {standaloneSchedulePageMode
                  ? 'Workout Schedule · Daily & Weekly Routine Planner'
                  : 'Original Goals & Benchmark Profile'}
              </h1>
              <p className="w-full max-w-none text-sm text-slate-600">
                {standaloneSchedulePageMode
                  ? 'Plan your daily and weekly training schedule with drag-and-drop exercise boxes, adjust sets, reps, and weights for your goals, and save & record each day’s completed workout.'
                  : 'Complete as much detail as possible below so Coach Collett can see your original Day-1 goals, starting body measurements, and strength/cardio statistics to evaluate and benchmark your progress.'}
              </p>
            </div>

            {/* Client Switcher & Export/Import Data */}
            <div className="flex flex-wrap items-center gap-2.5 w-full">
              {!standaloneSchedulePageMode && (
                <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-xl px-3 py-2">
                  <Users className="w-4 h-4 text-slate-600 shrink-0" />
                  <div className="text-xs">
                    <label
                      htmlFor="client-profile-selector"
                      className="block text-[10px] font-mono uppercase text-slate-500 font-bold"
                    >
                      {isTrainerAdmin
                        ? 'Trainer View: Select Client'
                        : activeProfile.displayName ||
                          currentUser?.displayName ||
                          currentUser?.email?.split('@')[0] ||
                          'Client Profile'}
                    </label>
                    <select
                      id="client-profile-selector"
                      value={selectedClientUid}
                      onChange={(e) => setSelectedClientUid(e.target.value)}
                      className="bg-transparent font-bold text-slate-900 text-xs focus:outline-none cursor-pointer pr-2"
                    >
                      {members.map((m) => (
                        <option key={m.uid} value={m.uid}>
                          {m.displayName} ({m.goal})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setRecordStatsDateIso(todayIso);
                  setWeeklyStatsFileUploadNotice(null);
                  setShowUploadWeeklyStatsModal(true);
                }}
                title="Upload your Weekly Statistics to compare progress against your Day-1 benchmarks and populate your Fitness Tracker"
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs transition-colors"
              >
                <Upload className="w-4 h-4 text-white" />
                <span>Upload Weekly Statistics</span>
              </button>

              {!standaloneSchedulePageMode &&
                (isRegisteredClient || Boolean(currentUser) || isTrainerAdmin) &&
                activeTestAiMealsCount > 0 &&
                !confirmDeleteTestAiMeals && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTestAiMeals(true)}
                    title="Delete all sample 28-day Test AI Meal Data from your profile, Personal Meal Log, and Fitness Hub"
                    className="px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-2xs transition-colors"
                  >
                    <Trash2 className="w-4 h-4 text-rose-600" />
                    <span>Delete Test AI Meal Data ({activeTestAiMealsCount})</span>
                  </button>
                )}

              {!standaloneSchedulePageMode &&
                activeTestAiMealsCount > 0 &&
                confirmDeleteTestAiMeals && (
                  <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-300">
                    <span className="text-xs font-semibold text-rose-950 whitespace-nowrap">
                      Delete {activeTestAiMealsCount} test AI meals?
                    </span>
                    <button
                      type="button"
                      onClick={handleDeleteProfileTestAiMealData}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTestAiMeals(false)}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                )}

              {!standaloneSchedulePageMode && canReinstateProfileTestAiMeals && (
                <button
                  type="button"
                  onClick={handleReinstateProfileTestAiMealData}
                  title="Reinstate the 28-day sample Test AI Meal Data within your 7-day window"
                  className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <RotateCcw className="w-4 h-4 text-emerald-600" />
                  <span>Reinstate Test AI Meal Data</span>
                </button>
              )}

              {!standaloneSchedulePageMode && isTrainerAdmin && (
                <>
                  <button
                    type="button"
                    onClick={handleExportClientData}
                    title="Admin Only: Export all application data, client profiles, bookings, meals, statistics, exercises, and workouts before updates"
                    className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 border border-amber-400/40 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-2xs transition-colors"
                  >
                    <Download className="w-4 h-4 text-amber-400" />
                    <span>Admin: Export All Data</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setImportError(null);
                      setShowImportDataModal(true);
                    }}
                    title="Admin Only: Import an exported JSON system backup file and choose to overwrite all data or merge data"
                    className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-2xs transition-colors"
                  >
                    <Upload className="w-4 h-4 text-emerald-600" />
                    <span>Admin: Import Data</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Saved Notification Banner */}
          {savedBannerMessage && (
            <div className="rounded-xl bg-emerald-950 text-emerald-100 border border-emerald-700 px-4 py-3 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{savedBannerMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setSavedBannerMessage(null)}
                className="text-emerald-300 hover:text-white font-semibold cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Profile Completion Prompt Bar (Closed automatically when 100% complete) */}
          {completionStats.percentage < 100 && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-indigo-600" />
                    <h2 className="text-sm font-bold text-slate-900">
                      Client Profile Completeness: {completionStats.percentage}% (
                      {completionStats.completedCount} of {completionStats.totalCount} Benchmark
                      Sections Complete)
                    </h2>
                  </div>
                  <p className="text-xs text-slate-600">
                    Please complete remaining items for full trainer benchmarking:{' '}
                    {completionStats.missingFields.join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenOrEditFullQuestionnaire}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  Complete / Edit Full Questionnaire →
                </button>
              </div>

              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    completionStats.percentage >= 90
                      ? 'bg-emerald-600'
                      : completionStats.percentage >= 65
                        ? 'bg-indigo-600'
                        : 'bg-amber-500'
                  }`}
                  style={{ width: `${completionStats.percentage}%` }}
                />
              </div>
            </div>
          )}

          {/* Section Navigation Tabs (Sunday Check-In & Daily/Weekly Workout Routine Planner removed from Client Profile) */}
          {!standaloneSchedulePageMode && (
            <div
              className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 rounded-xl"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={
                  activeTab === 'overview_benchmarks' || activeTab === 'questionnaire'
                }
                onClick={() => setActiveTab('overview_benchmarks')}
                className={`px-4 py-2.5 rounded-lg text-xs font-extrabold transition-all whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 border-2 ${
                  activeTab === 'overview_benchmarks' || activeTab === 'questionnaire'
                    ? 'bg-emerald-600 text-white border-slate-900 ring-2 ring-emerald-300 shadow-sm'
                    : 'bg-emerald-100 text-emerald-950 border-emerald-400 hover:bg-emerald-200 shadow-2xs'
                }`}
              >
                <ClipboardCheck
                  className={`w-4 h-4 shrink-0 ${
                    activeTab === 'overview_benchmarks' || activeTab === 'questionnaire'
                      ? 'text-emerald-200'
                      : 'text-emerald-700'
                  }`}
                />
                <span>01. Client Information, Original Goals &amp; Benchmarks</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'run_ride_recordings'}
                onClick={() => setActiveTab('run_ride_recordings')}
                className={`px-4 py-2.5 rounded-lg text-xs font-extrabold transition-all whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 border-2 ${
                  activeTab === 'run_ride_recordings'
                    ? 'bg-slate-900 text-white border-amber-400 ring-2 ring-amber-300 shadow-sm'
                    : 'bg-sky-100 text-sky-950 border-sky-400 hover:bg-sky-200 shadow-2xs'
                }`}
              >
                <Video
                  className={`w-4 h-4 shrink-0 ${
                    activeTab === 'run_ride_recordings' ? 'text-amber-300' : 'text-sky-700'
                  }`}
                />
                <span>
                  02. Run &amp; Ride Visual Recordings &amp; 3D Routes (
                  {runLogs.length + cycleLogs.length})
                </span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* MAIN TAB CONTENT                                                      */}
      {/* ===================================================================== */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* ------------------------------------------------------------------- */}
        {/* TAB 2: VISUAL RUN & RIDE RECORDINGS & 3D ROUTE VAULT                */}
        {/* ------------------------------------------------------------------- */}
        {activeTab === 'run_ride_recordings' && !standaloneSchedulePageMode && (
          <ProfileRunRideVaultSection
            selectedClientUid={activeProfile.uid}
            selectedClientName={activeProfile.displayName}
            currentUserUid={currentUser?.uid || null}
            isViewingOwnProfile={!isTrainerAdmin || activeProfile.uid === ownClientUid}
            bodyweightKg={
              activeProfile.baselineWeightKg ||
              (hasClearedTestData || activeProfile.isBlankProfile ? 0 : 76)
            }
            runLogs={runLogs}
            cycleLogs={cycleLogs}
            onUpdateRunFootage={onUpdateRunFootage}
            onUpdateCycleFootage={onUpdateCycleFootage}
            onDeleteRunLog={onDeleteRunLog}
            onDeleteCycleLog={onDeleteCycleLog}
            onNavigateToFitnessTracker={onNavigateToFitnessTracker}
          />
        )}

        {/* ------------------------------------------------------------------- */}
        {/* TAB 1: ORIGINAL BASELINE VS CURRENT BENCHMARKS + FULL QUESTIONNAIRE */}
        {/* ------------------------------------------------------------------- */}
        {(activeTab === 'overview_benchmarks' || activeTab === 'questionnaire') &&
          !standaloneSchedulePageMode && (
          <div className="space-y-6">
            {/* Quick Profile Banner to Open Visual Run & Ride Recordings + 3D Routes */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-amber-300 font-bold">
                  <Video className="w-3.5 h-3.5" />
                  <span>Visual Run &amp; Ride Vault on Your Profile</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-200">
                  View your recorded mobile POV run/ride videos and click any <strong>3D Overview Image</strong> to rotate 360° with per-1km speeds ({runLogs.length} runs · {cycleLogs.length} rides).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('run_ride_recordings')}
                className="min-h-10 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
              >
                <span>Open Run &amp; Ride Recordings &amp; 3D Routes</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {showOriginalWhatAreYourGoalsSection && (
              <div className="rounded-2xl border-2 border-slate-900 bg-white p-5 sm:p-6 shadow-md space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-rose-700 font-bold">
                      Original Intake Record · Client Review
                    </span>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 uppercase">
                      Original &ldquo;What Are Your Goals&rdquo; Section
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      document
                        .getElementById('client-profile-intake-questionnaire')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    Jump to Full Original Goals Form ↓
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-medium">Primary Goal &amp; Track</div>
                    <div className="font-bold text-slate-900 mt-1">
                      {activeProfile.isBlankProfile ? 'Unknown' : activeProfile.primaryGoal} (
                      {activeProfile.preferredTrainingDaysPerWeek} days/wk)
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-medium">
                      Variable Calorie Adjustment Period ({activeProfile.targetTimelineWeeks}{' '}
                      {activeProfile.targetTimelineWeeks === 1 ? 'Week' : 'Weeks'})
                    </div>
                    <div className="font-bold text-slate-900 mt-1">
                      {activeProfile.specific12WeekTarget}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-medium">Original &ldquo;Why Now&rdquo; Motivation</div>
                    <div className="font-semibold text-slate-800 mt-1">
                      {activeProfile.coreMotivationWhyNow}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-medium">Starting Macro &amp; Calorie Target</div>
                    <div className="font-mono font-bold text-emerald-800 mt-1">
                      {activeProfile.targetDailyCalories} kcal · {activeProfile.targetProteinGrams}g P ·{' '}
                      {activeProfile.targetCarbsGrams}g C · {activeProfile.targetFatGrams}g F
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Top 4 KPI Benchmark Cards (Start -> Current -> Target) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Weight Card */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">Bodyweight Benchmark</span>
                  <Scale className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-500">Current</div>
                    <div className="text-2xl font-bold text-slate-900">
                      {benchmarkMetrics.currentWeight} kg
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Change vs Day 1</div>
                    <div
                      className={`text-sm font-bold ${
                        benchmarkMetrics.weightDelta <= 0 ? 'text-emerald-700' : 'text-indigo-700'
                      }`}
                    >
                      {benchmarkMetrics.weightDelta > 0
                        ? `+${benchmarkMetrics.weightDelta} kg`
                        : `${benchmarkMetrics.weightDelta} kg`}
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-mono tabular-nums text-slate-600">
                  <span>Original: {activeProfile.baselineWeightKg} kg</span>
                  <span>·</span>
                  <span className="font-bold text-slate-900">
                    Goal: {activeProfile.targetWeightKg} kg
                  </span>
                </div>
              </div>

              {/* Waist Circumference Card */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">Waist Size (Navel)</span>
                  <Ruler className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-500">Current</div>
                    <div className="text-2xl font-bold text-slate-900">
                      {benchmarkMetrics.currentWaist} cm
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Change vs Day 1</div>
                    <div
                      className={`text-sm font-bold ${
                        benchmarkMetrics.waistDelta <= 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {benchmarkMetrics.waistDelta > 0
                        ? `+${benchmarkMetrics.waistDelta} cm`
                        : `${benchmarkMetrics.waistDelta} cm`}
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-mono tabular-nums text-slate-600">
                  <span>Original: {activeProfile.baselineWaistCm} cm</span>
                  <span>·</span>
                  <span className="font-bold text-slate-900">
                    Goal: {activeProfile.targetWaistCm} cm
                  </span>
                </div>
              </div>

              {/* Primary Strength Benchmark Card */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">Deadlift / Squat Benchmark</span>
                  <Dumbbell className="w-4 h-4 text-rose-600" />
                </div>
                <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-500">Current Deadlift</div>
                    <div className="text-2xl font-bold text-slate-900">
                      {benchmarkMetrics.currentDeadlift} kg
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Gain vs Day 1</div>
                    <div className="text-sm font-bold text-emerald-700">
                      {benchmarkMetrics.deadliftDelta >= 0
                        ? `+${benchmarkMetrics.deadliftDelta} kg`
                        : `${benchmarkMetrics.deadliftDelta} kg`}
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-mono tabular-nums text-slate-600">
                  <span>Original: {activeProfile.baselineDeadliftKg} kg</span>
                  <span>·</span>
                  <span className="font-bold text-slate-900">
                    Goal: {activeProfile.targetDeadliftKg} kg
                  </span>
                </div>
              </div>

              {/* 5K Conditioning Benchmark Card */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">5K Run / Conditioning</span>
                  <Activity className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-500">Current 5K</div>
                    <div className="text-2xl font-bold text-slate-900">
                      {formatSecondsToMmSs(benchmarkMetrics.currentFiveKm)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Delta vs Day 1</div>
                    <div
                      className={`text-sm font-bold ${
                        benchmarkMetrics.fiveKmDeltaSeconds <= 0
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {benchmarkMetrics.fiveKmDeltaSeconds <= 0
                        ? `-${formatSecondsToMmSs(Math.abs(benchmarkMetrics.fiveKmDeltaSeconds))}`
                        : `+${formatSecondsToMmSs(benchmarkMetrics.fiveKmDeltaSeconds)}`}
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-mono tabular-nums text-slate-600">
                  <span>
                    Original: {formatSecondsToMmSs(activeProfile.baselineFiveKmSeconds)}
                  </span>
                  <span>·</span>
                  <span className="font-bold text-slate-900">
                    Goal: {formatSecondsToMmSs(activeProfile.targetFiveKmSeconds)}
                  </span>
                </div>
              </div>
            </div>

            {/* 3-Month Visual Progress Chart (Recharts — Weight Tracking & Session Frequency from progressCheckins) */}
            <div className="bg-white rounded-2xl border-2 border-slate-900 overflow-hidden shadow-md">
              <div className="bg-slate-950 text-white px-5 py-4 border-b-2 border-amber-400 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
                    <TrendingDown className="w-3.5 h-3.5" />
                    <span>3-Month Visual Progress Chart · Powered by progressCheckins</span>
                  </div>
                  <h3 className="font-display text-lg sm:text-xl font-bold uppercase tracking-tight text-white">
                    Weight Tracking (kg) &amp; Weekly Session Frequency Over the Last 3 Months
                  </h3>
                  <p className="text-xs text-slate-300">
                    Visualising <strong className="text-amber-300">{activeProfile.displayName}&apos;s</strong>{' '}
                    bodyweight trajectory alongside weekly completed training sessions across{' '}
                    <strong>{threeMonthProgressData.points.length}</strong> recorded check-in points.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="inline-flex rounded-xl bg-slate-900 p-1 border border-slate-700">
                    <button
                      type="button"
                      onClick={() => setThreeMonthChartWindowMode('3m')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        threeMonthChartWindowMode === '3m'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Last 3 Months
                    </button>
                    <button
                      type="button"
                      onClick={() => setThreeMonthChartWindowMode('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        threeMonthChartWindowMode === 'all'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      All Check-Ins
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setRecordStatsDateIso(todayIso);
                      setWeeklyStatsFileUploadNotice(null);
                      setShowUploadWeeklyStatsModal(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold uppercase tracking-wide inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Log Check-In</span>
                  </button>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {/* 3-Month Summary KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                      3-Month Weight Trend
                    </div>
                    <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                      <span className="text-lg font-extrabold text-slate-900">
                        {threeMonthProgressData.firstWeight} kg → {threeMonthProgressData.latestWeight} kg
                      </span>
                      <span
                        className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                          threeMonthProgressData.weightChange3m <= 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {threeMonthProgressData.weightChange3m > 0
                          ? `+${threeMonthProgressData.weightChange3m} kg`
                          : `${threeMonthProgressData.weightChange3m} kg`}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                      Target Goal Weight
                    </div>
                    <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                      <span className="text-lg font-extrabold text-slate-900">
                        {activeProfile.targetWeightKg} kg
                      </span>
                      <span className="text-xs font-semibold text-slate-600">
                        {Math.abs(
                          Number(
                            (
                              threeMonthProgressData.latestWeight -
                              activeProfile.targetWeightKg
                            ).toFixed(1)
                          )
                        )}{' '}
                        kg to goal
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-amber-50/70 border border-amber-300 p-3.5">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-amber-900 font-bold">
                      Avg Session Frequency
                    </div>
                    <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                      <span className="text-lg font-extrabold text-slate-950">
                        {threeMonthProgressData.avgSessionsPerWeek} / wk
                      </span>
                      <span className="text-xs font-bold text-amber-900">
                        Goal: {activeProfile.preferredTrainingDaysPerWeek} / wk
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                      Sessions Logged (3M Window)
                    </div>
                    <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                      <span className="text-lg font-extrabold text-slate-900">
                        {threeMonthProgressData.totalSessions3m} Sessions
                      </span>
                      <span className="text-xs text-slate-600">
                        {threeMonthProgressData.points.length} Check-Ins
                      </span>
                    </div>
                  </div>
                </div>

                {/* Recharts Dual-Axis ComposedChart */}
                <div className="w-full h-80 sm:h-96 rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={threeMonthProgressData.points}
                      margin={{ top: 16, right: 16, left: 4, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis
                        dataKey="displayDate"
                        tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={{ stroke: '#cbd5e1' }}
                      />
                      <YAxis
                        yAxisId="weight"
                        orientation="left"
                        domain={['dataMin - 2', 'dataMax + 2']}
                        tick={{ fill: '#0f172a', fontSize: 11, fontWeight: 700 }}
                        axisLine={{ stroke: '#0f172a' }}
                        unit=" kg"
                      />
                      <YAxis
                        yAxisId="sessions"
                        orientation="right"
                        domain={[0, 7]}
                        allowDecimals={false}
                        tick={{ fill: '#b45309', fontSize: 11, fontWeight: 700 }}
                        axisLine={{ stroke: '#f59e0b' }}
                        unit=" sess"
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
                          const label = String(name || '');
                          if (label === 'Bodyweight (kg)') {
                            return [`${value} kg`, 'Bodyweight'];
                          }
                          if (label === 'Weekly Sessions') {
                            return [`${value} sessions / wk`, 'Session Frequency'];
                          }
                          return [String(value), label];
                        }}
                      />
                      <Legend
                        wrapperStyle={{
                          fontSize: '12px',
                          fontWeight: 700,
                          paddingTop: '10px',
                        }}
                      />
                      <ReferenceLine
                        yAxisId="weight"
                        y={activeProfile.targetWeightKg}
                        stroke="#10b981"
                        strokeDasharray="5 5"
                        strokeWidth={2}
                        label={{
                          value: `Goal: ${activeProfile.targetWeightKg}kg`,
                          position: 'insideBottomLeft',
                          fill: '#047857',
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      />
                      <Bar
                        yAxisId="sessions"
                        dataKey="weeklySessionsCount"
                        name="Weekly Sessions"
                        fill="#fbbf24"
                        stroke="#d97706"
                        strokeWidth={1}
                        radius={[6, 6, 0, 0]}
                        barSize={28}
                      />
                      <Line
                        yAxisId="weight"
                        type="monotone"
                        dataKey="bodyweightKg"
                        name="Bodyweight (kg)"
                        stroke="#0f172a"
                        strokeWidth={3}
                        dot={{
                          r: 5,
                          fill: '#0f172a',
                          stroke: '#fbbf24',
                          strokeWidth: 2,
                        }}
                        activeDot={{
                          r: 7,
                          fill: '#fbbf24',
                          stroke: '#0f172a',
                          strokeWidth: 2,
                        }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Original Client Goals & Trainer Benchmark Comparison Table */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 7 Cols: Side-by-Side Benchmark Table */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900 uppercase">
                      Trainer Benchmark Comparison (Day 1 vs. Current vs. Target)
                    </h3>
                    <p className="text-xs text-slate-600">
                      Baseline recorded on {formatDateDdMmYyyy(activeProfile.baselineRecordedDateIso)}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-mono uppercase text-slate-500">
                        <th className="py-3 px-4">Statistic / Benchmark</th>
                        <th className="py-3 px-4 text-right">Original Day 1</th>
                        <th className="py-3 px-4 text-right">Current Latest</th>
                        <th className="py-3 px-4 text-right">Change</th>
                        <th className="py-3 px-4 text-right">12-Wk Target</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs font-mono tabular-nums">
                      <tr className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-sans font-semibold text-slate-900">
                          Bodyweight (kg)
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600">
                          {activeProfile.baselineWeightKg} kg
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {benchmarkMetrics.currentWeight} kg
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-bold ${
                            benchmarkMetrics.weightDelta <= 0
                              ? 'text-emerald-700'
                              : 'text-indigo-700'
                          }`}
                        >
                          {benchmarkMetrics.weightDelta > 0
                            ? `+${benchmarkMetrics.weightDelta} kg`
                            : `${benchmarkMetrics.weightDelta} kg`}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-700">
                          {activeProfile.targetWeightKg} kg
                        </td>
                      </tr>

                      <tr className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-sans font-semibold text-slate-900">
                          Waist Size at Navel (cm)
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600">
                          {activeProfile.baselineWaistCm} cm
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {benchmarkMetrics.currentWaist} cm
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-bold ${
                            benchmarkMetrics.waistDelta <= 0
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {benchmarkMetrics.waistDelta > 0
                            ? `+${benchmarkMetrics.waistDelta} cm`
                            : `${benchmarkMetrics.waistDelta} cm`}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-700">
                          {activeProfile.targetWaistCm} cm
                        </td>
                      </tr>

                      <tr className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-sans font-semibold text-slate-900">
                          Hip Circumference (cm)
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600">
                          {activeProfile.baselineHipsCm} cm
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {benchmarkMetrics.currentHips} cm
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-700">
                          {benchmarkMetrics.hipsDelta > 0
                            ? `+${benchmarkMetrics.hipsDelta} cm`
                            : `${benchmarkMetrics.hipsDelta} cm`}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-500">Tracked</td>
                      </tr>

                      <tr className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-sans font-semibold text-slate-900">
                          Chest Circumference (cm)
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600">
                          {activeProfile.baselineChestCm} cm
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {benchmarkMetrics.currentChest} cm
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-indigo-700">
                          {benchmarkMetrics.chestDelta > 0
                            ? `+${benchmarkMetrics.chestDelta} cm`
                            : `${benchmarkMetrics.chestDelta} cm`}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-500">Tracked</td>
                      </tr>

                      <tr className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-sans font-semibold text-slate-900">
                          Estimated Body Fat (%)
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600">
                          {activeProfile.baselineBodyFatPct}%
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {benchmarkMetrics.currentBodyFat}%
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-bold ${
                            benchmarkMetrics.bodyFatDelta <= 0
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {benchmarkMetrics.bodyFatDelta > 0
                            ? `+${benchmarkMetrics.bodyFatDelta}%`
                            : `${benchmarkMetrics.bodyFatDelta}%`}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-500">Recomp</td>
                      </tr>

                      <tr className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-sans font-semibold text-slate-900">
                          Barbell Squat Benchmark (kg)
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600">
                          {activeProfile.baselineSquatKg} kg
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {benchmarkMetrics.currentSquat} kg
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-700">
                          {benchmarkMetrics.squatDelta >= 0
                            ? `+${benchmarkMetrics.squatDelta} kg`
                            : `${benchmarkMetrics.squatDelta} kg`}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-700">
                          {activeProfile.targetSquatKg} kg
                        </td>
                      </tr>

                      <tr className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-sans font-semibold text-slate-900">
                          Trap-Bar / Barbell Deadlift (kg)
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600">
                          {activeProfile.baselineDeadliftKg} kg
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {benchmarkMetrics.currentDeadlift} kg
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-700">
                          {benchmarkMetrics.deadliftDelta >= 0
                            ? `+${benchmarkMetrics.deadliftDelta} kg`
                            : `${benchmarkMetrics.deadliftDelta} kg`}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-700">
                          {activeProfile.targetDeadliftKg} kg
                        </td>
                      </tr>

                      <tr className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-sans font-semibold text-slate-900">
                          Barbell Bench Press (kg)
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600">
                          {activeProfile.baselineBenchPressKg} kg
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {benchmarkMetrics.currentBench} kg
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-700">
                          {benchmarkMetrics.benchDelta >= 0
                            ? `+${benchmarkMetrics.benchDelta} kg`
                            : `${benchmarkMetrics.benchDelta} kg`}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-700">
                          {activeProfile.targetBenchKg} kg
                        </td>
                      </tr>

                      <tr className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-sans font-semibold text-slate-900">
                          5K Timed Run / Conditioning
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600">
                          {formatSecondsToMmSs(activeProfile.baselineFiveKmSeconds)}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {formatSecondsToMmSs(benchmarkMetrics.currentFiveKm)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-bold ${
                            benchmarkMetrics.fiveKmDeltaSeconds <= 0
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {benchmarkMetrics.fiveKmDeltaSeconds <= 0
                            ? `-${formatSecondsToMmSs(Math.abs(benchmarkMetrics.fiveKmDeltaSeconds))}`
                            : `+${formatSecondsToMmSs(benchmarkMetrics.fiveKmDeltaSeconds)}`}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-700">
                          {formatSecondsToMmSs(activeProfile.targetFiveKmSeconds)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Right 5 Cols: Client Original Goals & Health Snapshot for Trainer */}
              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <span className="text-[11px] font-mono uppercase text-indigo-700 font-bold">
                        Original Intake Goals &amp; Why
                      </span>
                      <h3 className="font-display text-lg font-bold text-slate-900 uppercase">
                        {activeProfile.displayName}’s Goal Dossier
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('overview_benchmarks');
                        document
                          .getElementById('client-profile-intake-questionnaire')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
                    >
                      Edit Answers ↓
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="text-slate-500 font-medium">
                        Primary Training Track &amp; Squad
                      </div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {activeProfile.isBlankProfile ? 'Unknown' : activeProfile.primaryGoal} ·{' '}
                        {activeProfile.isBlankProfile ? 'Unknown' : activeProfile.teamName} (
                        {activeProfile.preferredTrainingDaysPerWeek} days/wk)
                      </div>
                    </div>

                    <div>
                      <div className="text-slate-500 font-medium">
                        Specific {activeProfile.targetTimelineWeeks}-Week Measurable Target
                      </div>
                      <div className="font-semibold text-slate-900 mt-0.5 leading-relaxed">
                        {activeProfile.specific12WeekTarget}
                      </div>
                    </div>

                    <div>
                      <div className="text-slate-500 font-medium">
                        Original Motivation (“Why This Goal Matters Now”)
                      </div>
                      <div className="text-slate-700 mt-0.5 leading-relaxed">
                        {activeProfile.coreMotivationWhyNow}
                      </div>
                    </div>

                    <div>
                      <div className="text-slate-500 font-medium">
                        Past Obstacles for Trainer Accountability
                      </div>
                      <div className="text-slate-700 mt-0.5 leading-relaxed">
                        {activeProfile.biggestPastObstacles}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-3">
                      <div>
                        <div className="text-slate-500">Daily Nutrition Target</div>
                        <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                          {activeProfile.targetDailyCalories} kcal ·{' '}
                          {activeProfile.targetProteinGrams}g P
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Sleep &amp; Lifestyle</div>
                        <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                          {activeProfile.averageSleepHours}h sleep · Stress{' '}
                          {activeProfile.stressLevelOneToTen}/10
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100">
                      <div className="text-slate-500 font-medium">
                        Movement Screening &amp; Injury / PAR-Q Notes
                      </div>
                      <div className="text-slate-700 mt-0.5 leading-relaxed">
                        {activeProfile.movementScreeningNotes} —{' '}
                        <span className="font-semibold text-slate-900">
                          Injuries/Niggles:
                        </span>{' '}
                        {activeProfile.injuriesOrJointNiggles}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Coach Evaluation Summary Card */}
                <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono uppercase text-emerald-400 font-bold">
                      Coach Collett Benchmark Evaluation
                    </span>
                    <span className="text-xs font-mono font-bold text-white">
                      Status: {activeProfile.trainerBenchmarkStatus}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {activeProfile.trainerEvaluationSummary}
                  </p>
                  <div className="pt-2 border-t border-slate-800 text-xs text-slate-300">
                    <strong className="text-white">Next Block Focus:</strong>{' '}
                    {activeProfile.trainerNextBlockFocus}
                  </div>
                </div>
              </div>
            </div>

            {/* 1. Set Your Daily Macro & Calorie Goals — Completable directly on Client Profile Page */}
            <div
              id="client-profile-macro-goals"
              className="p-5 sm:p-6 bg-white border-2 border-emerald-200 rounded-2xl shadow-xs space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-900 text-[11px] font-mono uppercase tracking-wider font-bold">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Client Profile · Synced with Fitness Tracker</span>
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    1. Set Your Daily Macro &amp; Calorie Goals
                  </h3>
                  <p className="text-xs text-slate-600">
                    Complete your daily calorie, protein, carbohydrate, and fat goals here in your Client Profile. Saving automatically updates Fitness Tracker and your nutrition calculators.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const preset = { proteinGrams: 175, carbsGrams: 230, fatGrams: 70, caloriesKcal: 2250 };
                    updateActiveProfile((p) => ({
                      ...p,
                      targetProteinGrams: preset.proteinGrams,
                      targetCarbsGrams: preset.carbsGrams,
                      targetFatGrams: preset.fatGrams,
                      targetDailyCalories: preset.caloriesKcal,
                    }));
                  }}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to Balanced Recomp</span>
                </button>
              </div>

              {/* Quick Coaching Macro Presets */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700">
                  Quick Coaching Macro Presets:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {[
                    {
                      id: 'strength_build',
                      label: 'Strength & Barbell (185P / 250C / 75F)',
                      proteinGrams: 185,
                      carbsGrams: 250,
                      fatGrams: 75,
                    },
                    {
                      id: 'fat_loss_cut',
                      label: 'Lean Fat Loss (175P / 160C / 55F)',
                      proteinGrams: 175,
                      carbsGrams: 160,
                      fatGrams: 55,
                    },
                    {
                      id: 'hyrox_conditioning',
                      label: 'Hyrox & Conditioning (170P / 290C / 65F)',
                      proteinGrams: 170,
                      carbsGrams: 290,
                      fatGrams: 65,
                    },
                    {
                      id: 'balanced_recomp',
                      label: 'Balanced Recomp (175P / 230C / 70F)',
                      proteinGrams: 175,
                      carbsGrams: 230,
                      fatGrams: 70,
                    },
                  ].map((preset) => {
                    const isSelected =
                      activeProfile.targetProteinGrams === preset.proteinGrams &&
                      activeProfile.targetCarbsGrams === preset.carbsGrams &&
                      activeProfile.targetFatGrams === preset.fatGrams;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          const impliedKcal = Math.round(
                            preset.proteinGrams * 4 + preset.carbsGrams * 4 + preset.fatGrams * 9
                          );
                          updateActiveProfile((p) => ({
                            ...p,
                            targetProteinGrams: preset.proteinGrams,
                            targetCarbsGrams: preset.carbsGrams,
                            targetFatGrams: preset.fatGrams,
                            targetDailyCalories: impliedKcal,
                          }));
                          syncUnifiedDailyMacroTargets({
                            caloriesKcal: impliedKcal,
                            proteinGrams: preset.proteinGrams,
                            carbsGrams: preset.carbsGrams,
                            fatGrams: preset.fatGrams,
                            userConfigured: true,
                            source: 'client_profile_preset',
                          });
                        }}
                        className={`px-3 py-2 text-left text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sliders + Numeric Inputs for Calories, Protein, Carbs, Fat */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Daily Calories Target */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-900">
                        Daily Calories Target (kcal)
                      </label>
                      <span className="text-[11px] text-slate-500">
                        Implied from macros:{' '}
                        {Math.round(
                          activeProfile.targetProteinGrams * 4 +
                            activeProfile.targetCarbsGrams * 4 +
                            activeProfile.targetFatGrams * 9
                        ).toLocaleString()}{' '}
                        kcal
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min={800}
                        max={8000}
                        step={25}
                        value={activeProfile.targetDailyCalories}
                        onChange={(e) => {
                          const nextKcal = Math.max(
                            800,
                            Math.min(8000, parseInt(e.target.value || '2200', 10))
                          );
                          const balanced = computeBalancedMacrosForCalories(nextKcal, {
                            proteinGrams: activeProfile.targetProteinGrams,
                            carbsGrams: activeProfile.targetCarbsGrams,
                            fatGrams: activeProfile.targetFatGrams,
                          });
                          updateActiveProfile((p) => ({
                            ...p,
                            targetDailyCalories: balanced.caloriesKcal,
                            targetProteinGrams: balanced.proteinGrams,
                            targetCarbsGrams: balanced.carbsGrams,
                            targetFatGrams: balanced.fatGrams,
                          }));
                          syncUnifiedDailyMacroTargets({
                            caloriesKcal: balanced.caloriesKcal,
                            proteinGrams: balanced.proteinGrams,
                            carbsGrams: balanced.carbsGrams,
                            fatGrams: balanced.fatGrams,
                            userConfigured: true,
                            source: 'client_profile_calories',
                          });
                        }}
                        className="w-24 px-2.5 py-1 text-right text-sm font-mono font-bold text-slate-900 bg-white border border-slate-300 rounded-md tabular-nums"
                      />
                      <span className="text-xs font-mono text-slate-500">kcal</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={1000}
                    max={5000}
                    step={25}
                    value={Math.min(5000, Math.max(1000, activeProfile.targetDailyCalories))}
                    onChange={(e) => {
                      const nextKcal = parseInt(e.target.value || '2200', 10);
                      const balanced = computeBalancedMacrosForCalories(nextKcal, {
                        proteinGrams: activeProfile.targetProteinGrams,
                        carbsGrams: activeProfile.targetCarbsGrams,
                        fatGrams: activeProfile.targetFatGrams,
                      });
                      updateActiveProfile((p) => ({
                        ...p,
                        targetDailyCalories: balanced.caloriesKcal,
                        targetProteinGrams: balanced.proteinGrams,
                        targetCarbsGrams: balanced.carbsGrams,
                        targetFatGrams: balanced.fatGrams,
                      }));
                      syncUnifiedDailyMacroTargets({
                        caloriesKcal: balanced.caloriesKcal,
                        proteinGrams: balanced.proteinGrams,
                        carbsGrams: balanced.carbsGrams,
                        fatGrams: balanced.fatGrams,
                        userConfigured: true,
                        source: 'client_profile_calories_slider',
                      });
                    }}
                    className="w-full accent-slate-900 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                  />
                </div>

                {/* Daily Protein Target */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-900">
                        Daily Protein Target (g)
                      </label>
                      <span className="text-[11px] text-slate-500">
                        Muscle Repair &amp; Synthesis (4 kcal/g)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min={20}
                        max={500}
                        value={activeProfile.targetProteinGrams}
                        onChange={(e) => {
                          const nextP = Math.max(20, Math.min(500, parseInt(e.target.value || '160', 10)));
                          const nextKcal = Math.round(
                            nextP * 4 + activeProfile.targetCarbsGrams * 4 + activeProfile.targetFatGrams * 9
                          );
                          updateActiveProfile((p) => ({
                            ...p,
                            targetProteinGrams: nextP,
                            targetDailyCalories: Math.round(
                              nextP * 4 + p.targetCarbsGrams * 4 + p.targetFatGrams * 9
                            ),
                          }));
                          syncUnifiedDailyMacroTargets({
                            caloriesKcal: nextKcal,
                            proteinGrams: nextP,
                            carbsGrams: activeProfile.targetCarbsGrams,
                            fatGrams: activeProfile.targetFatGrams,
                            userConfigured: true,
                            source: 'client_profile_protein',
                          });
                        }}
                        className="w-20 px-2.5 py-1 text-right text-sm font-mono font-bold text-slate-900 bg-white border border-slate-300 rounded-md tabular-nums"
                      />
                      <span className="text-xs font-mono text-slate-500">g</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={500}
                    step={5}
                    value={Math.min(500, Math.max(20, activeProfile.targetProteinGrams))}
                    onChange={(e) => {
                      const nextP = parseInt(e.target.value || '160', 10);
                      const nextKcal = Math.round(
                        nextP * 4 + activeProfile.targetCarbsGrams * 4 + activeProfile.targetFatGrams * 9
                      );
                      updateActiveProfile((p) => ({
                        ...p,
                        targetProteinGrams: nextP,
                        targetDailyCalories: Math.round(
                          nextP * 4 + p.targetCarbsGrams * 4 + p.targetFatGrams * 9
                        ),
                      }));
                      syncUnifiedDailyMacroTargets({
                        caloriesKcal: nextKcal,
                        proteinGrams: nextP,
                        carbsGrams: activeProfile.targetCarbsGrams,
                        fatGrams: activeProfile.targetFatGrams,
                        userConfigured: true,
                        source: 'client_profile_protein_slider',
                      });
                    }}
                    className="w-full accent-slate-900 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                  />
                </div>

                {/* Daily Carbohydrates Target */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-900">
                        Daily Carbohydrates Target (g)
                      </label>
                      <span className="text-[11px] text-slate-500">
                        Barbell &amp; Conditioning Fuel (4 kcal/g)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min={20}
                        max={1000}
                        value={activeProfile.targetCarbsGrams}
                        onChange={(e) => {
                          const nextC = Math.max(20, Math.min(1000, parseInt(e.target.value || '200', 10)));
                          const nextKcal = Math.round(
                            activeProfile.targetProteinGrams * 4 + nextC * 4 + activeProfile.targetFatGrams * 9
                          );
                          updateActiveProfile((p) => ({
                            ...p,
                            targetCarbsGrams: nextC,
                            targetDailyCalories: Math.round(
                              p.targetProteinGrams * 4 + nextC * 4 + p.targetFatGrams * 9
                            ),
                          }));
                          syncUnifiedDailyMacroTargets({
                            caloriesKcal: nextKcal,
                            proteinGrams: activeProfile.targetProteinGrams,
                            carbsGrams: nextC,
                            fatGrams: activeProfile.targetFatGrams,
                            userConfigured: true,
                            source: 'client_profile_carbs',
                          });
                        }}
                        className="w-20 px-2.5 py-1 text-right text-sm font-mono font-bold text-slate-900 bg-white border border-slate-300 rounded-md tabular-nums"
                      />
                      <span className="text-xs font-mono text-slate-500">g</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={1000}
                    step={5}
                    value={Math.min(1000, Math.max(20, activeProfile.targetCarbsGrams))}
                    onChange={(e) => {
                      const nextC = parseInt(e.target.value || '200', 10);
                      const nextKcal = Math.round(
                        activeProfile.targetProteinGrams * 4 + nextC * 4 + activeProfile.targetFatGrams * 9
                      );
                      updateActiveProfile((p) => ({
                        ...p,
                        targetCarbsGrams: nextC,
                        targetDailyCalories: Math.round(
                          p.targetProteinGrams * 4 + nextC * 4 + p.targetFatGrams * 9
                        ),
                      }));
                      syncUnifiedDailyMacroTargets({
                        caloriesKcal: nextKcal,
                        proteinGrams: activeProfile.targetProteinGrams,
                        carbsGrams: nextC,
                        fatGrams: activeProfile.targetFatGrams,
                        userConfigured: true,
                        source: 'client_profile_carbs_slider',
                      });
                    }}
                    className="w-full accent-slate-900 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                  />
                </div>

                {/* Daily Dietary Fat Target */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-900">
                        Daily Dietary Fat Target (g)
                      </label>
                      <span className="text-[11px] text-slate-500">
                        Hormonal &amp; Joint Recovery (9 kcal/g)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min={10}
                        max={400}
                        value={activeProfile.targetFatGrams}
                        onChange={(e) => {
                          const nextF = Math.max(10, Math.min(400, parseInt(e.target.value || '70', 10)));
                          const nextKcal = Math.round(
                            activeProfile.targetProteinGrams * 4 + activeProfile.targetCarbsGrams * 4 + nextF * 9
                          );
                          updateActiveProfile((p) => ({
                            ...p,
                            targetFatGrams: nextF,
                            targetDailyCalories: Math.round(
                              p.targetProteinGrams * 4 + p.targetCarbsGrams * 4 + nextF * 9
                            ),
                          }));
                          syncUnifiedDailyMacroTargets({
                            caloriesKcal: nextKcal,
                            proteinGrams: activeProfile.targetProteinGrams,
                            carbsGrams: activeProfile.targetCarbsGrams,
                            fatGrams: nextF,
                            userConfigured: true,
                            source: 'client_profile_fat',
                          });
                        }}
                        className="w-20 px-2.5 py-1 text-right text-sm font-mono font-bold text-slate-900 bg-white border border-slate-300 rounded-md tabular-nums"
                      />
                      <span className="text-xs font-mono text-slate-500">g</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={400}
                    step={5}
                    value={Math.min(400, Math.max(10, activeProfile.targetFatGrams))}
                    onChange={(e) => {
                      const nextF = parseInt(e.target.value || '70', 10);
                      const nextKcal = Math.round(
                        activeProfile.targetProteinGrams * 4 + activeProfile.targetCarbsGrams * 4 + nextF * 9
                      );
                      updateActiveProfile((p) => ({
                        ...p,
                        targetFatGrams: nextF,
                        targetDailyCalories: Math.round(
                          p.targetProteinGrams * 4 + p.targetCarbsGrams * 4 + nextF * 9
                        ),
                      }));
                      syncUnifiedDailyMacroTargets({
                        caloriesKcal: nextKcal,
                        proteinGrams: activeProfile.targetProteinGrams,
                        carbsGrams: activeProfile.targetCarbsGrams,
                        fatGrams: nextF,
                        userConfigured: true,
                        source: 'client_profile_fat_slider',
                      });
                    }}
                    className="w-full accent-slate-900 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {/* Transferred Health, Injury, Dietary & PAR-Q Clearance Fields at Bottom of 1. Set Your Daily Macro & Calorie Goals */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Past or Current Injuries / Joint Niggles *
                    </label>
                    <textarea
                      rows={2}
                      value={activeProfile.injuriesOrJointNiggles}
                      onChange={(e) =>
                        updateActiveProfile((p) => ({
                          ...p,
                          injuriesOrJointNiggles: e.target.value,
                        }))
                      }
                      placeholder="List any past or current injuries, joint niggles, or movement restrictions..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Dietary Preferences, Intolerances &amp; Medical Notes
                    </label>
                    <textarea
                      rows={2}
                      value={activeProfile.dietaryPreferencesOrAllergies}
                      onChange={(e) =>
                        updateActiveProfile((p) => ({
                          ...p,
                          dietaryPreferencesOrAllergies: e.target.value,
                        }))
                      }
                      placeholder="List any dietary preferences, food intolerances, allergies, or medical notes..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeProfile.parqClearedForExercise}
                        onChange={(e) =>
                          updateActiveProfile((p) => ({
                            ...p,
                            parqClearedForExercise: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                      />
                      <span>
                        PAR-Q Health Declaration: I confirm I am medically cleared to participate in
                        structured resistance and cardiovascular training.
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-slate-700">
                      <span>
                        Active Daily Calorie Target:{' '}
                        <strong className="text-slate-900 text-sm">
                          {activeProfile.targetDailyCalories.toLocaleString()} kcal/day
                        </strong>
                      </span>
                      <span>·</span>
                      <span>
                        <strong>{activeProfile.targetProteinGrams}g</strong> Protein
                      </span>
                      <span>·</span>
                      <span>
                        <strong>{activeProfile.targetCarbsGrams}g</strong> Carbs
                      </span>
                      <span>·</span>
                      <span>
                        <strong>{activeProfile.targetFatGrams}g</strong> Fat
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      saveAllClientComprehensiveProfiles({
                        ...profilesStore,
                        [selectedClientUid]: activeProfile,
                      });
                      syncUnifiedDailyMacroTargets({
                        caloriesKcal: activeProfile.targetDailyCalories,
                        proteinGrams: activeProfile.targetProteinGrams,
                        carbsGrams: activeProfile.targetCarbsGrams,
                        fatGrams: activeProfile.targetFatGrams,
                        userConfigured: true,
                        source: 'client_profile_save',
                      });
                      if (onUpdateMemberBaselineInApp) {
                        onUpdateMemberBaselineInApp(activeProfile.uid, {
                          targetDailyCalories: activeProfile.targetDailyCalories,
                          targetProteinGrams: activeProfile.targetProteinGrams,
                          targetCarbsGrams: activeProfile.targetCarbsGrams,
                          targetFatGrams: activeProfile.targetFatGrams,
                        });
                      }
                      setSavedBannerMessage(
                        `Saved Daily Macro & Calorie Goals (${activeProfile.targetDailyCalories.toLocaleString()} kcal · ${activeProfile.targetProteinGrams}g P · ${activeProfile.targetCarbsGrams}g C · ${activeProfile.targetFatGrams}g F), Injuries/Joint Niggles, Dietary & Medical Notes, and PAR-Q Health Declaration (${activeProfile.parqClearedForExercise ? 'Cleared' : 'Pending'})!`
                      );
                    }}
                    className="px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs self-start lg:self-center"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Macro &amp; Calorie Goals</span>
                  </button>
                </div>
              </div>
            </div>

            {/* FULL CLIENT INTAKE & BASELINE QUESTIONNAIRE (COMBINED WITH ORIGINAL BASELINE VS CURRENT BENCHMARKS) */}
            <form
              id="client-profile-intake-questionnaire"
              onSubmit={handleSaveFullProfileQuestionnaire}
              className="space-y-6 pt-2"
            >
              <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                    Combined Baseline &amp; Intake Dossier
                  </span>
                  <h3 className="font-display text-lg sm:text-xl font-bold uppercase tracking-tight">
                    Full Client Intake &amp; Baseline Questionnaire
                  </h3>
                  <p className="text-xs text-slate-300">
                    Complete or update your Day-1 personal details, 12-week measurable goals, starting body measurements, strength benchmarks, and PAR-Q health screening below.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    disabled
                    title="Original Day-1 Profile & Benchmarks are locked to preserve your baseline."
                    className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-400 border border-slate-700 text-xs font-bold uppercase tracking-wide cursor-not-allowed whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 opacity-80"
                  >
                    <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Save Client Profile &amp; Benchmarks (Locked)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRecordNewStatsPanel(true);
                      setTimeout(() => {
                        document
                          .getElementById('record-new-statistics-panel')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }, 60);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold uppercase tracking-wide cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 shadow-xs transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Record New Statistics</span>
                  </button>
                </div>
              </div>
            {/* Section 1: Personal Details, Lifestyle & Occupation */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="font-display text-lg font-bold text-slate-900 uppercase">
                  01. Personal Details, Lifestyle &amp; Training Availability
                </h3>
                <p className="text-xs text-slate-600">
                  Helps Coach Collett tailor training volume around your work schedule, daily step
                  count, sleep, and recovery capacity.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={activeProfile.displayName}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({ ...p, displayName: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={activeProfile.email}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({ ...p, email: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile Phone *
                  </label>
                  <input
                    type="tel"
                    value={activeProfile.phone}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({ ...p, phone: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Age, Height (cm) &amp; Sex *
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="number"
                      min="14"
                      max="95"
                      placeholder="Age"
                      value={activeProfile.age}
                      onChange={(e) =>
                        updateActiveProfile((p) => ({
                          ...p,
                          age: parseInt(e.target.value || '30', 10),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs font-mono text-slate-900 tabular-nums"
                    />
                    <input
                      type="number"
                      min="120"
                      max="230"
                      placeholder="cm"
                      value={activeProfile.heightCm}
                      onChange={(e) =>
                        updateActiveProfile((p) => ({
                          ...p,
                          heightCm: parseInt(e.target.value || '175', 10),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs font-mono text-slate-900 tabular-nums"
                    />
                    <select
                      value={activeProfile.sex}
                      onChange={(e) =>
                        updateActiveProfile((p) => ({
                          ...p,
                          sex: e.target.value as 'Male' | 'Female' | 'Prefer not to say' | 'Unknown',
                        }))
                      }
                      aria-label="Biological Sex"
                      className="w-full rounded-lg border border-slate-300 px-1.5 py-2 text-xs font-semibold text-slate-900 bg-white"
                    >
                      <option value="Unknown">Unknown</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Prefer not to say">Other</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Occupation / Work Pattern
                  </label>
                  <input
                    type="text"
                    value={activeProfile.occupation}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({ ...p, occupation: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Daily Non-Exercise Activity Level
                  </label>
                  <select
                    value={activeProfile.dailyActivityLevel}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({
                        ...p,
                        dailyActivityLevel: e.target
                          .value as ClientComprehensiveProfileData['dailyActivityLevel'],
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white"
                  >
                    <option value="Unknown">Unknown</option>
                    <option value="Sedentary (Desk / Office)">Sedentary (Desk / Office)</option>
                    <option value="Lightly Active (6k-8k steps)">
                      Lightly Active (6k-8k steps)
                    </option>
                    <option value="Moderately Active (8k-12k steps)">
                      Moderately Active (8k-12k steps)
                    </option>
                    <option value="Very Active (Manual / Physical Job)">
                      Very Active (Manual / Physical Job)
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Avg Sleep (hrs) &amp; Daily Stress (1–10)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="0.5"
                      min="3"
                      max="12"
                      value={activeProfile.averageSleepHours}
                      onChange={(e) =>
                        updateActiveProfile((p) => ({
                          ...p,
                          averageSleepHours: parseFloat(e.target.value || '7'),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono text-slate-900 tabular-nums"
                    />
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={activeProfile.stressLevelOneToTen}
                      onChange={(e) =>
                        updateActiveProfile((p) => ({
                          ...p,
                          stressLevelOneToTen: parseInt(e.target.value || '5', 10),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono text-slate-900 tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Emergency Contact Name &amp; Phone
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Contact Name"
                      value={activeProfile.emergencyContactName}
                      onChange={(e) =>
                        updateActiveProfile((p) => ({
                          ...p,
                          emergencyContactName: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                    />
                    <input
                      type="tel"
                      placeholder="Phone"
                      value={activeProfile.emergencyContactPhone}
                      onChange={(e) =>
                        updateActiveProfile((p) => ({
                          ...p,
                          emergencyContactPhone: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono text-slate-900"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: Original Goals, Motivation & 12-Week Targets */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="font-display text-lg font-bold text-slate-900 uppercase">
                  02. Original Goals, Motivation &amp; 12-Week Target Outcomes
                </h3>
                <p className="text-xs text-slate-600">
                  Defines what success looks like for you and gives Coach Collett concrete target
                  metrics to benchmark against.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Primary Training Focus
                  </label>
                  <select
                    value={activeProfile.primaryGoal}
                    onChange={(e) => {
                      const nextGoal = e.target.value as MemberGoal;
                      const goalType = mapMemberGoalToPrimaryGoalType(nextGoal);
                      const assumedMacros = applySelectedWorkoutGoalAssumedCalories(goalType, {
                        userId: selectedClientUid,
                        weeklyWorkoutTarget: activeProfile.preferredTrainingDaysPerWeek,
                        currentWeightKg: activeProfile.baselineWeightKg,
                        targetWeightKg: activeProfile.targetWeightKg,
                        source: 'client_profile_primary_goal',
                      });
                      updateActiveProfile((p) => {
                        const days =
                          p.selectedTrainingDays && p.selectedTrainingDays.length > 0
                            ? p.selectedTrainingDays
                            : getDefaultSelectedTrainingDays(p.preferredTrainingDaysPerWeek);
                        const nextBase: ClientComprehensiveProfileData = {
                          ...p,
                          primaryGoal: nextGoal,
                          targetDailyCalories: assumedMacros.caloriesKcal,
                          targetProteinGrams: assumedMacros.proteinGrams,
                          targetCarbsGrams: assumedMacros.carbsGrams,
                          targetFatGrams: assumedMacros.fatGrams,
                        };
                        const nextRoutine = buildSuggestedWeeklyRoutineForProfile(
                          nextBase,
                          days,
                          nextGoal
                        );
                        return {
                          ...nextBase,
                          selectedTrainingDays: days,
                          plannedWeeklyRoutine: nextRoutine,
                          suggestedBaselineWorkout: buildBaselineWorkoutSuggestion(
                            nextBase,
                            nextRoutine,
                            days,
                            'primary_goal_change'
                          ),
                        };
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white"
                  >
                    <option value="Strength Training">Strength Training</option>
                    <option value="Weight Loss & Nutrition">Weight Loss &amp; Nutrition</option>
                    <option value="Duo Sessions">Duo Sessions</option>
                    <option value="Running Club">Running Club</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Squad / Team Affiliation
                  </label>
                  <select
                    value={activeProfile.teamName}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({
                        ...p,
                        teamName: e.target.value as TeamSquadName,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white"
                  >
                    <option value="Iron Barbell Squad">Iron Barbell Squad</option>
                    <option value="Fat-Loss & Macro Titans">Fat-Loss &amp; Macro Titans</option>
                    <option value="Riverside Tempo Crew">Riverside Tempo Crew</option>
                    <option value="Duo Accountability Chargers">
                      Duo Accountability Chargers
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Weekly Training Days &amp; Session Window
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={activeProfile.preferredTrainingDaysPerWeek}
                      onChange={(e) => {
                        const daysCount = Math.max(1, Math.min(7, parseInt(e.target.value, 10) || 3));
                        const nextDays = getDefaultSelectedTrainingDays(daysCount);
                        updateActiveProfile((p) => {
                          const goalsList = getNormalizedSelectedGoals(p);
                          const nextBase: ClientComprehensiveProfileData = {
                            ...p,
                            preferredTrainingDaysPerWeek: daysCount,
                            selectedTrainingDays: nextDays,
                          };
                          const nextRoutine = buildSuggestedWeeklyRoutineForProfile(
                            nextBase,
                            nextDays,
                            p.primaryGoal,
                            goalsList
                          );
                          return {
                            ...nextBase,
                            plannedWeeklyRoutine: nextRoutine,
                            suggestedBaselineWorkout: buildBaselineWorkoutSuggestion(
                              nextBase,
                              nextRoutine,
                              nextDays,
                              'training_days_change'
                            ),
                          };
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs font-semibold text-slate-900 bg-white"
                    >
                      <option value={0}>0 Days / wk (Unknown)</option>
                      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? 'Day' : 'Days'} / wk
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={activeProfile.preferredSessionWindow}
                      onChange={(e) =>
                        updateActiveProfile((p) => ({
                          ...p,
                          preferredSessionWindow: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Multi-Goal Selector Controlled by Workout Master Questionnaire Settings */}
              {(() => {
                const wmCfg = loadWorkoutMasterConfig();
                const currentGoals = getNormalizedSelectedGoals(activeProfile);
                if (!wmCfg.questionnaireSettings.allowMultipleGoals) return null;
                return (
                  <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-bold text-indigo-950">
                        Multi-Goal Selection (Select up to{' '}
                        {wmCfg.questionnaireSettings.maxSelectableGoals} Goals to Blend Into Your
                        Workout Diary)
                      </label>
                      <span className="text-[11px] font-mono text-indigo-800">
                        Active Blend: {currentGoals.join(' + ')}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          'Strength Training',
                          'Weight Loss & Nutrition',
                          'Running Club',
                          'Duo Sessions',
                        ] as MemberGoal[]
                      ).map((goalOption) => {
                        const checked = currentGoals.includes(goalOption);
                        return (
                          <button
                            key={goalOption}
                            type="button"
                            onClick={() => {
                              updateActiveProfile((p) => {
                                const existingList = getNormalizedSelectedGoals(p);
                                let nextList: MemberGoal[];
                                if (existingList.includes(goalOption)) {
                                  if (existingList.length <= 1) return p;
                                  nextList = existingList.filter((g) => g !== goalOption);
                                } else if (
                                  existingList.length >=
                                  wmCfg.questionnaireSettings.maxSelectableGoals
                                ) {
                                  nextList = [
                                    ...existingList.slice(
                                      0,
                                      wmCfg.questionnaireSettings.maxSelectableGoals - 1
                                    ),
                                    goalOption,
                                  ];
                                } else {
                                  nextList = [...existingList, goalOption];
                                }
                                const nextPrimary = nextList[0] || p.primaryGoal;
                                const days =
                                  p.selectedTrainingDays && p.selectedTrainingDays.length > 0
                                    ? p.selectedTrainingDays
                                    : getDefaultSelectedTrainingDays(p.preferredTrainingDaysPerWeek);
                                const nextBase: ClientComprehensiveProfileData = {
                                  ...p,
                                  primaryGoal: nextPrimary,
                                  selectedGoals: nextList,
                                };
                                const nextRoutine = buildSuggestedWeeklyRoutineForProfile(
                                  nextBase,
                                  days,
                                  nextPrimary,
                                  nextList
                                );
                                return {
                                  ...nextBase,
                                  selectedTrainingDays: days,
                                  plannedWeeklyRoutine: nextRoutine,
                                  suggestedBaselineWorkout: buildBaselineWorkoutSuggestion(
                                    nextBase,
                                    nextRoutine,
                                    days,
                                    'multi_goal_toggle'
                                  ),
                                };
                              });
                            }}
                            className={`px-3 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer flex items-center justify-between gap-1 ${
                              checked
                                ? 'bg-slate-900 text-amber-300 border-slate-900 shadow-xs'
                                : 'bg-white text-slate-700 border-slate-300 hover:border-slate-500'
                            }`}
                          >
                            <span className="truncate">{goalOption}</span>
                            {checked && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Variable Time Period of 1 / 2 / 3 / 4 Weeks on Questionnaire (Calories Adjusted Frequently) */}
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-slate-900">
                    Variable Calorie Adjustment Time Period (1 / 2 / 3 / 4 Weeks)
                  </label>
                  <span className="text-[11px] font-medium text-amber-900">
                    Calories will be adjusted frequently across this period
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {([1, 2, 3, 4] as const).map((wk) => {
                    const isSelected = activeProfile.targetTimelineWeeks === wk;
                    return (
                      <button
                        key={wk}
                        type="button"
                        onClick={() =>
                          updateActiveProfile((p) => ({
                            ...p,
                            targetTimelineWeeks: wk,
                          }))
                        }
                        className={`px-3 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                            : 'bg-white text-slate-800 border-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <span>
                          {wk} {wk === 1 ? 'Week' : 'Weeks'}
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Specific 12-Week Headline Goal *
                  </label>
                  <textarea
                    rows={3}
                    value={activeProfile.specific12WeekTarget}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({
                        ...p,
                        specific12WeekTarget: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Why Is This Goal Important to You Right Now? *
                  </label>
                  <textarea
                    rows={3}
                    value={activeProfile.coreMotivationWhyNow}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({
                        ...p,
                        coreMotivationWhyNow: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    What Obstacles Have Held You Back in the Past? *
                  </label>
                  <textarea
                    rows={3}
                    value={activeProfile.biggestPastObstacles}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({
                        ...p,
                        biggestPastObstacles: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>

              {/* Concrete 12-Week Target Numbers */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={activeProfile.targetWeightKg}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({
                        ...p,
                        targetWeightKg: parseFloat(e.target.value || '75'),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Waist (cm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={activeProfile.targetWaistCm}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({
                        ...p,
                        targetWaistCm: parseFloat(e.target.value || '82'),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Squat (kg)
                  </label>
                  <input
                    type="number"
                    value={activeProfile.targetSquatKg}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({
                        ...p,
                        targetSquatKg: parseInt(e.target.value || '100', 10),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Deadlift (kg)
                  </label>
                  <input
                    type="number"
                    value={activeProfile.targetDeadliftKg}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({
                        ...p,
                        targetDeadliftKg: parseInt(e.target.value || '120', 10),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Bench (kg)
                  </label>
                  <input
                    type="number"
                    value={activeProfile.targetBenchKg}
                    onChange={(e) =>
                      updateActiveProfile((p) => ({
                        ...p,
                        targetBenchKg: parseInt(e.target.value || '80', 10),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Original Day-1 Body Measurements & Strength Benchmarks (LOCKED) */}
            <div className="bg-slate-50/80 rounded-2xl border-2 border-slate-200 p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-200 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-slate-900 uppercase">
                      03. Original Day-1 Starting Statistics &amp; Physical Benchmarks
                    </h3>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-900 text-amber-300 text-[10px] font-mono uppercase font-bold tracking-wider">
                      <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                      <span>Locked Day-1 Baseline</span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Your original Day-1 starting measurements are locked so Coach Collett can benchmark exact net changes across every week of training. Use <strong>Record New Statistics</strong> to log updated figures for a specific date.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowRecordNewStatsPanel((prev) => !prev);
                    setTimeout(() => {
                      document
                        .getElementById('record-new-statistics-panel')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 60);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/40 text-xs font-bold uppercase tracking-wide cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 self-start sm:self-center shadow-xs transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Record New Statistics</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Start Date (Locked)
                  </label>
                  <UkDateInput
                    disabled
                    readOnly
                    value={activeProfile.baselineRecordedDateIso}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono text-slate-600 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Start Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    disabled
                    readOnly
                    value={activeProfile.baselineWeightKg}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono font-bold text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Start Waist (cm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    disabled
                    readOnly
                    value={activeProfile.baselineWaistCm}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono font-bold text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Start Hips (cm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    disabled
                    readOnly
                    value={activeProfile.baselineHipsCm}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono font-bold text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Start Chest (cm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    disabled
                    readOnly
                    value={activeProfile.baselineChestCm}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono font-bold text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Est. Body Fat (%)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    disabled
                    readOnly
                    value={activeProfile.baselineBodyFatPct}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono font-bold text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Resting HR (bpm)
                  </label>
                  <input
                    type="number"
                    disabled
                    readOnly
                    value={activeProfile.baselineRestingHrBpm}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono font-bold text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Start Squat (kg)
                  </label>
                  <input
                    type="number"
                    disabled
                    readOnly
                    value={activeProfile.baselineSquatKg}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono font-bold text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Start Deadlift (kg)
                  </label>
                  <input
                    type="number"
                    disabled
                    readOnly
                    value={activeProfile.baselineDeadliftKg}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono font-bold text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Start Bench (kg)
                  </label>
                  <input
                    type="number"
                    disabled
                    readOnly
                    value={activeProfile.baselineBenchPressKg}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono font-bold text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Overhead Press (kg)
                  </label>
                  <input
                    type="number"
                    disabled
                    readOnly
                    value={activeProfile.baselineOverheadPressKg}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono font-bold text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Plank Hold (secs)
                  </label>
                  <input
                    type="number"
                    disabled
                    readOnly
                    value={activeProfile.baselinePlankHoldSeconds}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono font-bold text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Max Push-Ups
                  </label>
                  <input
                    type="number"
                    disabled
                    readOnly
                    value={activeProfile.baselineMaxPushUps}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono font-bold text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Posture, Mobility &amp; Movement Screening Notes (Locked)
                </label>
                <input
                  type="text"
                  disabled
                  readOnly
                  value={activeProfile.movementScreeningNotes}
                  className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-slate-600 cursor-not-allowed"
                />
              </div>
              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    Original Day-1 statistics are locked permanently. Click{' '}
                    <strong className="text-slate-800">Record New Statistics</strong> to log a dated update.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled
                    title="Original Day-1 Profile & Benchmarks are locked."
                    className="px-5 py-2.5 rounded-xl bg-slate-200 text-slate-500 border border-slate-300 text-xs font-bold uppercase tracking-wide cursor-not-allowed whitespace-nowrap inline-flex items-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Save Client Profile &amp; Benchmarks</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRecordNewStatsPanel(true);
                      setTimeout(() => {
                        document
                          .getElementById('record-new-statistics-panel')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }, 60);
                    }}
                    className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/40 text-xs font-bold uppercase tracking-wide cursor-pointer whitespace-nowrap shadow-xs inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Record New Statistics</span>
                  </button>
                </div>
              </div>
            </div>
            </form>

            {/* RECORD NEW STATISTICS FOR DATE PANEL */}
            <div id="record-new-statistics-panel">
              {showRecordNewStatsPanel && (
                <form
                  onSubmit={handleRecordNewDatedStatistics}
                  className="bg-white rounded-2xl border-2 border-amber-500/60 shadow-md p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-amber-700 font-bold">
                        <Calendar className="w-3.5 h-3.5 text-amber-600" />
                        <span>Dated Progress &amp; Benchmark Entry</span>
                      </span>
                      <h3 className="font-display text-xl font-bold text-slate-900 uppercase tracking-tight mt-0.5">
                        Record New Statistics
                      </h3>
                      <p className="text-xs text-slate-600">
                        Select the date of your weigh-in or benchmark test below and enter your updated figures. Every entry is recorded chronologically in the Summary Chart at the bottom of this page.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowRecordNewStatsPanel(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-600 cursor-pointer self-start sm:self-center inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Close</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-900 mb-1">
                        Record Date *
                      </label>
                      <UkDateInput
                        required
                        value={recordStatsDateIso}
                        onChange={(e) => setRecordStatsDateIso(e.target.value)}
                        className="w-full rounded-lg border-2 border-amber-500 bg-amber-50/40 px-2.5 py-2 text-xs font-mono font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        New Weight (kg)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        required
                        value={checkInWeightKg}
                        onChange={(e) => setCheckInWeightKg(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        New Waist (cm)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        required
                        value={checkInWaistCm}
                        onChange={(e) => setCheckInWaistCm(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        New Hips (cm)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={checkInHipsCm}
                        onChange={(e) => setCheckInHipsCm(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        New Chest (cm)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={checkInChestCm}
                        onChange={(e) => setCheckInChestCm(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Est. Body Fat (%)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={checkInBodyFatPct}
                        onChange={(e) => setCheckInBodyFatPct(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Resting HR (bpm)
                      </label>
                      <input
                        type="number"
                        value={checkInRestingHrBpm}
                        onChange={(e) => setCheckInRestingHrBpm(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Squat (kg)
                      </label>
                      <input
                        type="number"
                        value={checkInSquatKg}
                        onChange={(e) => setCheckInSquatKg(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Deadlift (kg)
                      </label>
                      <input
                        type="number"
                        value={checkInDeadliftKg}
                        onChange={(e) => setCheckInDeadliftKg(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Bench Press (kg)
                      </label>
                      <input
                        type="number"
                        value={checkInBenchKg}
                        onChange={(e) => setCheckInBenchKg(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Overhead Press (kg)
                      </label>
                      <input
                        type="number"
                        value={checkInOverheadPressKg}
                        onChange={(e) => setCheckInOverheadPressKg(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Plank Hold (secs)
                      </label>
                      <input
                        type="number"
                        value={checkInPlankHoldSeconds}
                        onChange={(e) => setCheckInPlankHoldSeconds(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Max Push-Ups
                      </label>
                      <input
                        type="number"
                        value={checkInMaxPushUps}
                        onChange={(e) => setCheckInMaxPushUps(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        5K Run Time (mm:ss)
                      </label>
                      <input
                        type="text"
                        placeholder="27:30"
                        value={checkInFiveKmMmSs}
                        onChange={(e) => setCheckInFiveKmMmSs(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Update Notes / Highlights for {formatDateDdMmYyyy(recordStatsDateIso)}
                      </label>
                      <input
                        type="text"
                        placeholder="e.g., Morning weigh-in and new 5-rep PB on deadlift"
                        value={checkInNotes}
                        onChange={(e) => setCheckInNotes(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowRecordNewStatsPanel(false)}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingCheckIn}
                      className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/40 text-xs font-bold uppercase tracking-wide cursor-pointer inline-flex items-center gap-2 shadow-xs"
                    >
                      <Save className="w-3.5 h-3.5 text-amber-400" />
                      <span>
                        {isSavingCheckIn
                          ? 'Recording Statistics...'
                          : `Save & Record Statistics for ${formatDateDdMmYyyy(recordStatsDateIso)}`}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* SUMMARY CHART & RECORDED UPDATES LOG AT THE BOTTOM OF ORIGINAL GOALS & BENCHMARK PROFILE */}
            {(() => {
              const sortedCheckInsAsc = [...(activeProfile.weeklyCheckIns || [])].sort((a, b) =>
                a.loggedAtIso.localeCompare(b.loggedAtIso)
              );

              const timelinePoints = [
                {
                  id: 'day1_baseline',
                  dateIso: activeProfile.baselineRecordedDateIso || 'Day-1 Start',
                  label: 'Day-1 Start',
                  isBaseline: true,
                  weightKg: activeProfile.baselineWeightKg,
                  waistCm: activeProfile.baselineWaistCm,
                  hipsCm: activeProfile.baselineHipsCm,
                  chestCm: activeProfile.baselineChestCm,
                  bodyFatPct: activeProfile.baselineBodyFatPct,
                  restingHrBpm: activeProfile.baselineRestingHrBpm,
                  squatBenchmarkKg: activeProfile.baselineSquatKg,
                  deadliftBenchmarkKg: activeProfile.baselineDeadliftKg,
                  benchPressBenchmarkKg: activeProfile.baselineBenchPressKg,
                  overheadPressKg: activeProfile.baselineOverheadPressKg,
                  plankHoldSeconds: activeProfile.baselinePlankHoldSeconds,
                  maxPushUps: activeProfile.baselineMaxPushUps,
                  notes: 'Original Locked Day-1 Baseline Statistics',
                },
                ...sortedCheckInsAsc.map((entry, idx) => ({
                  id: entry.id || `update_${idx}`,
                  dateIso: entry.loggedAtIso,
                  label: entry.loggedAtIso,
                  isBaseline: false,
                  weightKg: entry.weightKg,
                  waistCm: entry.waistCm,
                  hipsCm: entry.hipsCm,
                  chestCm: entry.chestCm,
                  bodyFatPct: entry.bodyFatPct ?? activeProfile.baselineBodyFatPct,
                  restingHrBpm: entry.restingHrBpm ?? activeProfile.baselineRestingHrBpm,
                  squatBenchmarkKg: entry.squatBenchmarkKg,
                  deadliftBenchmarkKg: entry.deadliftBenchmarkKg,
                  benchPressBenchmarkKg: entry.benchPressBenchmarkKg,
                  overheadPressKg:
                    entry.overheadPressKg ?? activeProfile.baselineOverheadPressKg,
                  plankHoldSeconds:
                    entry.plankHoldSeconds ?? activeProfile.baselinePlankHoldSeconds,
                  maxPushUps: entry.maxPushUps ?? activeProfile.baselineMaxPushUps,
                  notes: entry.clientNotes || 'Recorded Statistics Update',
                })),
              ];

              const metricDefs: Array<{
                key: typeof selectedSummaryChartMetric;
                label: string;
                unit: string;
                lowerIsBetter: boolean;
              }> = [
                { key: 'weightKg', label: 'Weight', unit: 'kg', lowerIsBetter: true },
                { key: 'waistCm', label: 'Waist', unit: 'cm', lowerIsBetter: true },
                { key: 'hipsCm', label: 'Hips', unit: 'cm', lowerIsBetter: true },
                { key: 'chestCm', label: 'Chest', unit: 'cm', lowerIsBetter: false },
                { key: 'bodyFatPct', label: 'Body Fat', unit: '%', lowerIsBetter: true },
                { key: 'restingHrBpm', label: 'Resting HR', unit: 'bpm', lowerIsBetter: true },
                { key: 'squatBenchmarkKg', label: 'Squat', unit: 'kg', lowerIsBetter: false },
                { key: 'deadliftBenchmarkKg', label: 'Deadlift', unit: 'kg', lowerIsBetter: false },
                { key: 'benchPressBenchmarkKg', label: 'Bench Press', unit: 'kg', lowerIsBetter: false },
                { key: 'overheadPressKg', label: 'Overhead Press', unit: 'kg', lowerIsBetter: false },
                { key: 'plankHoldSeconds', label: 'Plank Hold', unit: 's', lowerIsBetter: false },
                { key: 'maxPushUps', label: 'Max Push-Ups', unit: 'reps', lowerIsBetter: false },
              ];

              const activeMetricMeta =
                metricDefs.find((m) => m.key === selectedSummaryChartMetric) || metricDefs[0];

              const metricValues = timelinePoints.map((pt) => Number(pt[activeMetricMeta.key] || 0));
              const minVal = Math.min(...metricValues);
              const maxVal = Math.max(...metricValues);
              const valSpan = Math.max(1, maxVal - minVal);

              const firstVal = metricValues[0] ?? 0;
              const latestVal = metricValues[metricValues.length - 1] ?? firstVal;
              const netChange = Number((latestVal - firstVal).toFixed(1));
              const isPositiveImprovement = activeMetricMeta.lowerIsBetter
                ? netChange <= 0
                : netChange >= 0;

              return (
                <div
                  id="recorded-statistics-summary-chart"
                  className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-wider text-amber-700 font-bold">
                        Longitudinal Benchmark History &amp; Visual Summary
                      </span>
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 uppercase tracking-tight">
                        Recorded Statistics Summary Chart &amp; Update History
                      </h3>
                      <p className="text-xs text-slate-600">
                        Tracks your locked Day-1 starting statistics alongside every dated statistics update you record.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowRecordNewStatsPanel(true);
                        setTimeout(() => {
                          document
                            .getElementById('record-new-statistics-panel')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }, 60);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/40 text-xs font-bold uppercase tracking-wide cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 self-start sm:self-center shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Record New Statistics</span>
                    </button>
                  </div>

                  {/* Metric Selector Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {metricDefs.map((m) => {
                      const isSelected = m.key === selectedSummaryChartMetric;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setSelectedSummaryChartMetric(m.key)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 text-amber-300 border border-amber-500/50 shadow-xs'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                          }`}
                        >
                          {m.label} ({m.unit})
                        </button>
                      );
                    })}
                  </div>

                  {/* KPI Summary Strip for Selected Metric */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="block text-[10px] font-mono uppercase text-slate-500 font-bold">
                        Locked Day-1 Baseline ({formatDateDdMmYyyy(activeProfile.baselineRecordedDateIso)})
                      </span>
                      <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                        {firstVal} {activeMetricMeta.unit}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="block text-[10px] font-mono uppercase text-slate-500 font-bold">
                        Latest Recorded ({formatDateDdMmYyyy(timelinePoints[timelinePoints.length - 1]?.dateIso)})
                      </span>
                      <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                        {latestVal} {activeMetricMeta.unit}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="block text-[10px] font-mono uppercase text-slate-500 font-bold">
                        Net Change vs. Day-1
                      </span>
                      <span
                        className={`font-mono text-xl font-bold tabular-nums ${
                          netChange === 0
                            ? 'text-slate-700'
                            : isPositiveImprovement
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {netChange > 0 ? `+${netChange}` : netChange} {activeMetricMeta.unit}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="block text-[10px] font-mono uppercase text-slate-500 font-bold">
                        Total Recorded Updates
                      </span>
                      <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                        {sortedCheckInsAsc.length}{' '}
                        {sortedCheckInsAsc.length === 1 ? 'Update' : 'Updates'}
                      </span>
                    </div>
                  </div>

                  {/* Visual Summary Bar + Trend Chart */}
                  <div className="p-4 sm:p-5 rounded-xl bg-slate-900 text-white space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-300 font-mono">
                        {activeMetricMeta.label} ({activeMetricMeta.unit}) Progression Across Recorded Dates
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {timelinePoints.length} Data Points (Day-1 Baseline + {sortedCheckInsAsc.length} Recorded Updates)
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3 pt-2 items-end">
                      {timelinePoints.map((pt) => {
                        const val = Number(pt[activeMetricMeta.key] || 0);
                        const heightPct =
                          maxVal === minVal
                            ? 65
                            : Math.max(22, Math.min(100, Math.round(((val - minVal) / valSpan) * 75 + 25)));
                        const deltaFromStart = Number((val - firstVal).toFixed(1));
                        return (
                          <div
                            key={pt.id}
                            className="flex flex-col items-center bg-slate-800/90 border border-slate-700 rounded-xl p-2.5"
                          >
                            <div className="text-xs font-mono font-bold text-white tabular-nums">
                              {val} {activeMetricMeta.unit}
                            </div>
                            <div
                              className={`text-[10px] font-mono font-bold tabular-nums mb-2 ${
                                pt.isBaseline
                                  ? 'text-amber-300'
                                  : deltaFromStart === 0
                                    ? 'text-slate-400'
                                    : (activeMetricMeta.lowerIsBetter ? deltaFromStart < 0 : deltaFromStart > 0)
                                      ? 'text-emerald-400'
                                      : 'text-amber-300'
                              }`}
                            >
                              {pt.isBaseline
                                ? 'Baseline'
                                : `${deltaFromStart > 0 ? `+${deltaFromStart}` : deltaFromStart}${activeMetricMeta.unit}`}
                            </div>
                            <div className="w-full h-24 bg-slate-950/70 rounded-lg flex items-end p-1.5">
                              <div
                                style={{ height: `${heightPct}%` }}
                                className={`w-full rounded-md transition-all ${
                                  pt.isBaseline
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-500'
                                }`}
                              />
                            </div>
                            <div className="mt-2 text-[10px] font-mono text-slate-300 truncate max-w-full">
                              {formatDateDdMmYyyy(pt.dateIso)}
                            </div>
                            <div className="text-[9px] font-mono uppercase text-slate-400">
                              {pt.isBaseline ? 'Day-1 Locked' : 'Recorded'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Complete Chronological Table of All Recorded Updates */}
                  <div className="space-y-2">
                    <h4 className="font-display text-sm font-bold text-slate-900 uppercase tracking-wide">
                      Complete Chronological Log of All Statistics Updates
                    </h4>
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-100 text-slate-700 font-mono text-[10px] uppercase border-b border-slate-200">
                            <th className="py-2.5 px-3">Date</th>
                            <th className="py-2.5 px-3">Type</th>
                            <th className="py-2.5 px-3">Weight</th>
                            <th className="py-2.5 px-3">Waist</th>
                            <th className="py-2.5 px-3">Hips</th>
                            <th className="py-2.5 px-3">Chest</th>
                            <th className="py-2.5 px-3">Body Fat</th>
                            <th className="py-2.5 px-3">Rest HR</th>
                            <th className="py-2.5 px-3">Squat</th>
                            <th className="py-2.5 px-3">Deadlift</th>
                            <th className="py-2.5 px-3">Bench</th>
                            <th className="py-2.5 px-3">OHP</th>
                            <th className="py-2.5 px-3">Plank</th>
                            <th className="py-2.5 px-3">Push-Ups</th>
                            <th className="py-2.5 px-3">Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 font-mono">
                          {[...timelinePoints].reverse().map((row) => (
                            <tr
                              key={row.id}
                              className={
                                row.isBaseline ? 'bg-amber-50/60 font-semibold' : 'hover:bg-slate-50'
                              }
                            >
                              <td className="py-2.5 px-3 whitespace-nowrap font-bold text-slate-900">
                                {formatDateDdMmYyyy(row.dateIso)}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {row.isBaseline ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 text-amber-300 text-[10px] font-bold uppercase">
                                    <Lock className="w-2.5 h-2.5" />
                                    <span>Day-1 Baseline</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[10px] font-bold uppercase">
                                    Recorded Update
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{row.weightKg} kg</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{row.waistCm} cm</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{row.hipsCm} cm</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{row.chestCm} cm</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{row.bodyFatPct}%</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{row.restingHrBpm} bpm</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{row.squatBenchmarkKg} kg</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{row.deadliftBenchmarkKg} kg</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{row.benchPressBenchmarkKg} kg</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{row.overheadPressKg} kg</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{row.plankHoldSeconds}s</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{row.maxPushUps}</td>
                              <td className="py-2.5 px-3 font-sans text-slate-600 min-w-[180px]">
                                {row.notes}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ------------------------------------------------------------------- */}
        {/* WORKOUT SCHEDULE TAB / STANDALONE WORKOUT SCHEDULE PAGE             */}
        {/* ------------------------------------------------------------------- */}
        {(standaloneSchedulePageMode || activeTab === 'workout_routine_planner') && (
          <ClientWorkoutRoutinePlannerTab
            activeProfile={activeProfile}
            isTrainerAdmin={standaloneSchedulePageMode ? false : isTrainerAdmin}
            hasClearedTestData={hasClearedTestData || isGlobalTestDataClearedFlagActive()}
            completionStats={completionStats}
            workoutLogs={
              standaloneSchedulePageMode
                ? workoutLogs.filter((log) => {
                    if (log.userId === activeProfile.uid) return true;
                    const cleanActiveName = (activeProfile.displayName || '').trim().toLowerCase();
                    const logUser = (log.userName || '').trim().toLowerCase();
                    return Boolean(cleanActiveName && logUser === cleanActiveName);
                  })
                : workoutLogs
            }
            onUpdateProfile={updateActiveProfile}
            onSwitchToQuestionnaireTab={() => {
              if (standaloneSchedulePageMode && onNavigateToClientProfileQuestionnaire) {
                onNavigateToClientProfileQuestionnaire();
              } else {
                setActiveTab('overview_benchmarks');
                setTimeout(() => {
                  document
                    .getElementById('client-profile-intake-questionnaire')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 60);
              }
            }}
            onNavigateToFitnessTracker={onNavigateToFitnessTracker}
            onShowSavedBanner={(msg) => setSavedBannerMessage(msg)}
            onRecordDayWorkoutRoutine={onRecordDayWorkoutRoutine}
          />
        )}
      </div>
    </div>
  );
};
