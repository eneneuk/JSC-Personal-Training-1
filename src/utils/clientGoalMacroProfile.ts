import { Booking, MealScheduleEntry, MealSlotType, MemberGoal, TeamSquadName, WorkoutLog } from '../types';
import { formatDateDdMmYyyy } from './dateFormat';
import { buildRegistered28DayTestMeals } from '../data/registeredMealLogSeed28Days';
import type { AssumedMealIngredient, RecordedAiMealEntry } from '../components/MealPhotoAiTracker';
import type {
  ProFitnessGoalId,
  ProMealRecipe,
} from '../types/mealTrackerPro';

export type PrimaryGoalType =
  | 'lose_weight'
  | 'build_muscle'
  | 'body_recomp'
  | 'athletic_endurance';

export type BiologicalSex = 'male' | 'female';

export type DailyActivityTier =
  | 'sedentary'
  | 'lightly_active'
  | 'moderately_active'
  | 'very_active';

export type TrainingStyleFocus =
  | 'hypertrophy_strength'
  | 'fat_loss_metcon'
  | 'hybrid_pt_running'
  | 'endurance_cardio';

export interface ClientGoalMacroProfile {
  completedAt: string;
  updatedAt: string;
  triggerSource: 'registration' | 'session_booking' | 'manual';
  clientName?: string;
  primaryGoal: PrimaryGoalType;
  selectedGoals?: PrimaryGoalType[];
  selectedMemberGoals?: MemberGoal[];
  memberGoalCategory: MemberGoal;
  specificGoalLabel: string;
  specificGoalStatement: string;
  sex: BiologicalSex;
  age: number;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  activityTier: DailyActivityTier;
  weeklyWorkoutTarget: number;
  trainingFocus: TrainingStyleFocus;
  bmrKcal: number;
  maintenanceTdeeKcal: number;
  dailyCalorieDeltaKcal: number;
  targetCaloriesKcal: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  targetWaterLitres: number;
  proteinPerKg: number;
  estimatedWorkoutBurnPerSessionKcal: number;
}

export interface GoalMacroQuestionnaireInput {
  primaryGoal: PrimaryGoalType;
  selectedGoals?: PrimaryGoalType[];
  specificGoalStatement?: string;
  sex: BiologicalSex;
  age: number;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  activityTier: DailyActivityTier;
  weeklyWorkoutTarget: number;
  trainingFocus: TrainingStyleFocus;
}

export interface CalculatedMacroRecommendation {
  bmrKcal: number;
  maintenanceTdeeKcal: number;
  dailyCalorieDeltaKcal: number;
  targetCaloriesKcal: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  targetWaterLitres: number;
  proteinPerKg: number;
  estimatedWorkoutBurnPerSessionKcal: number;
  specificGoalLabel: string;
  memberGoalCategory: MemberGoal;
  selectedGoals: PrimaryGoalType[];
  selectedMemberGoals: MemberGoal[];
  baselineAssumptionsSummary: string[];
}

export interface MealUploadSnapshotItem {
  id: string;
  name: string;
  mealSlot?: MealSlotType;
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  sugarGrams?: number;
  saltGrams?: number;
  satFatGrams?: number;
  fibreGrams?: number;
  assumptionSummary?: string;
  keyAssumptionsList?: string[];
  coachingAssessment?: string;
  suggestedSwapOrTweak?: string;
  userCorrected?: boolean;
  isSnack?: boolean;
  hasPhoto?: boolean;
  photoDataUrl?: string;
  dateIso: string;
}

export interface ClientUploadedMealAssumptionItem {
  id: string;
  dateIso: string;
  timeLabel: string;
  mealSlot: MealSlotType;
  mealTitle: string;
  photoDataUrl?: string;
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  sugarGrams: number;
  saltGrams: number;
  satFatGrams: number;
  fibreGrams: number;
  assumptionSummary: string;
  keyAssumptionsList: string[];
  coachingAssessment: string;
  suggestedSwapOrTweak: string;
  userCorrected: boolean;
  isSnack: boolean;
}

export interface ClientHubMealAssumptionsSummary {
  clientLabel: string;
  selectedDateIso: string;
  activeWindowLabel: string;
  uploadsForSelectedDate: ClientUploadedMealAssumptionItem[];
  uploadsLast7DaysCount: number;
  selectedDateTotals: {
    caloriesKcal: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    sugarGrams: number;
    saltGrams: number;
    satFatGrams: number;
    fibreGrams: number;
    snackCaloriesKcal: number;
    snackCount: number;
    mainMealsCount: number;
    userCorrectedCount: number;
  };
  derivedAssumptions: {
    id: string;
    title: string;
    statusLabel: string;
    tone: 'emerald' | 'amber' | 'sky' | 'rose';
    assumptionDetail: string;
    hubActionText: string;
  }[];
}

export interface GoalVsMealsAndWorkoutsEvaluation {
  selectedDateIso: string;
  hasProfile: boolean;
  hasConfiguredTargets: boolean;
  goalLabel: string;
  primaryGoal: PrimaryGoalType;
  targetCaloriesKcal: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  // Meal Upload Metrics (for selected date)
  loggedMealsCount: number;
  photoMealsCount: number;
  consumedCaloriesKcal: number;
  consumedProteinGrams: number;
  consumedCarbsGrams: number;
  consumedFatGrams: number;
  calorieDifferenceFromTarget: number;
  calorieDifferenceFromTdee: number;
  proteinDifferenceFromTarget: number;
  proteinPerKgActual: number;
  proteinPerKgTarget: number;
  // Workout Diary & Booked Sessions Metrics
  workoutsLoggedTodayCount: number;
  setsCompletedToday: number;
  totalVolumeKgToday: number;
  bookedSessionsTodayCount: number;
  workoutsLoggedLast7Days: number;
  bookedSessionsNext7Days: number;
  weeklyWorkoutTarget: number;
  estimatedExerciseBurnTodayKcal: number;
  effectiveDailyCalorieTargetWithExerciseKcal: number;
  netCalorieBalanceTodayKcal: number;
  // Assumptions & Actionable Verdicts
  overallAlignmentStatus: 'optimal' | 'on_track' | 'needs_attention' | 'awaiting_logs';
  overallAlignmentHeadline: string;
  goalAssumptionCards: {
    id: string;
    category: 'calories' | 'protein' | 'workout_diary' | 'synergy';
    title: string;
    verdictBadge: string;
    tone: 'emerald' | 'amber' | 'sky' | 'rose';
    assumptionText: string;
    recommendationText: string;
  }[];
}

export const CLIENT_GOAL_MACRO_PROFILE_STORAGE_KEY = 'collett_client_goal_macro_profile_v1';
export const HUB_MACRO_TARGETS_STORAGE_KEY = 'collett_client_hub_macro_targets_v1';
export const MEAL_AI_TARGETS_STORAGE_KEY = 'collett_ai_meal_daily_targets_v1';
export const SELECTED_WORKOUT_GOAL_STORAGE_KEY = 'collett_selected_workout_goal_v1';
export const AI_MEAL_ENTRIES_STORAGE_KEY = 'collett_ai_meal_photo_logs_v2_28d';
const LEGACY_AI_MEAL_ENTRIES_STORAGE_KEY = 'collett_ai_meal_photo_logs_v1';
export const LAST_UPLOADED_PLATE_WORKBENCH_STORAGE_KEY =
  'collett_ai_meal_last_uploaded_plate_v1';

export function isDefaultPepperoniPizzaRecord(entry: {
  id?: string | null;
  mealTitle?: string | null;
  scheduleTitle?: string | null;
  photoDataUrl?: string | null;
}): boolean {
  const id = String(entry?.id || '').toLowerCase();
  const title = String(entry?.mealTitle || entry?.scheduleTitle || '').toLowerCase();
  const photo = String(entry?.photoDataUrl || '').toLowerCase();
  if (id === 'seed_ai_meal_pizza' || id === 'stone_baked_pizza') return true;
  if (photo.includes('stone_baked_pepperoni_pizza.jpg')) return true;
  if (
    title.includes('stone-baked pepperoni') ||
    title.includes('stone baked pepperoni') ||
    (title.includes('pepperoni') && title.includes('mozzarella') && title.includes('pizza'))
  ) {
    return true;
  }
  return false;
}

export function purgePepperoniPizzaFromStoredAiMeals(): void {
  if (typeof window === 'undefined') return;
  const keys = [AI_MEAL_ENTRIES_STORAGE_KEY, LEGACY_AI_MEAL_ENTRIES_STORAGE_KEY];
  let changed = false;
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      const filtered = parsed.filter(
        (entry: RecordedAiMealEntry) => !isDefaultPepperoniPizzaRecord(entry)
      );
      if (filtered.length !== parsed.length) {
        localStorage.setItem(key, JSON.stringify(filtered));
        changed = true;
      }
    } catch {
      // ignore storage errors
    }
  }
  if (changed) {
    notifyClientAiMealsUpdated();
  }
}
export const AI_MEALS_UPDATED_EVENT = 'collett-ai-meals-updated';
export const LAST_PRO_LOGGED_MEAL_META_KEY = 'collett_ai_meal_last_pro_logged_v1';
export const TEST_DATA_CLEARED_STORAGE_KEY = 'collett_test_data_cleared_or_overwritten_v1';
export const ALL_TEST_DATA_CLEARED_EVENT = 'collett-all-test-data-cleared';

export function isGlobalTestDataClearedFlagActive(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(TEST_DATA_CLEARED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export interface UnifiedDailyMacroTargets {
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fibreMinGrams: number;
  sugarMaxGrams: number;
  saltMaxGrams: number;
  userConfigured: boolean;
  caloriesAssumed: boolean;
  selectedWorkoutGoal?: PrimaryGoalType | null;
  selectedWorkoutGoalLabel?: string | null;
}

export interface StoredWorkoutGoalSelection {
  goalType: PrimaryGoalType;
  label: string;
  memberGoalCategory: MemberGoal;
  updatedAtIso: string;
  userId?: string | null;
}

export const WORKOUT_GOAL_SELECTOR_OPTIONS: {
  id: PrimaryGoalType;
  label: string;
  shortLabel: string;
  memberGoalCategory: MemberGoal;
  defaultTrainingDaysPerWeek: number;
  calorieNote: string;
}[] = [
  {
    id: 'lose_weight',
    label: 'Lose Weight & Strip Body Fat',
    shortLabel: 'Fat Loss',
    memberGoalCategory: 'Weight Loss & Nutrition',
    defaultTrainingDaysPerWeek: 3,
    calorieNote: 'Calorie deficit to drop body fat while protecting muscle (~1,900 kcal/day baseline)',
  },
  {
    id: 'build_muscle',
    label: 'Build Muscle & Strength',
    shortLabel: 'Build Muscle',
    memberGoalCategory: 'Strength Training',
    defaultTrainingDaysPerWeek: 4,
    calorieNote: 'Lean hypertrophy surplus to fuel barbell progression (~2,600 kcal/day baseline)',
  },
  {
    id: 'body_recomp',
    label: 'Lean Body Recomposition',
    shortLabel: 'Body Recomp',
    memberGoalCategory: 'Strength Training',
    defaultTrainingDaysPerWeek: 3,
    calorieNote: 'Balanced slight deficit with high protein (~2,200 kcal/day baseline)',
  },
  {
    id: 'athletic_endurance',
    label: 'Athletic Conditioning & Running',
    shortLabel: 'Running & Stamina',
    memberGoalCategory: 'Running Club',
    defaultTrainingDaysPerWeek: 4,
    calorieNote: 'Performance glycogen & aerobic fuel buffer (~2,500 kcal/day baseline)',
  },
];

export function mapMemberGoalToPrimaryGoalType(
  goal?: string | null
): PrimaryGoalType {
  const lower = (goal || '').toLowerCase();
  if (lower.includes('weight') || lower.includes('fat') || lower.includes('lose')) {
    return 'lose_weight';
  }
  if (lower.includes('run') || lower.includes('endurance') || lower.includes('stamina') || lower.includes('cardio')) {
    return 'athletic_endurance';
  }
  if (lower.includes('recomp') || lower.includes('duo')) {
    return 'body_recomp';
  }
  if (lower.includes('muscle') || lower.includes('strength') || lower.includes('tone')) {
    return 'build_muscle';
  }
  return 'body_recomp';
}

export function mapProFitnessGoalToPrimaryGoalType(
  proGoal?: ProFitnessGoalId | string | null
): PrimaryGoalType {
  switch (proGoal) {
    case 'lose_weight':
      return 'lose_weight';
    case 'build_strength':
    case 'lean_muscle':
      return 'build_muscle';
    case 'endurance_fitness':
      return 'athletic_endurance';
    case 'healthy_maintenance':
      return 'body_recomp';
    default:
      return mapMemberGoalToPrimaryGoalType(proGoal);
  }
}

export function getWorkoutGoalOptionByType(
  goalType: PrimaryGoalType
): (typeof WORKOUT_GOAL_SELECTOR_OPTIONS)[number] {
  return (
    WORKOUT_GOAL_SELECTOR_OPTIONS.find((opt) => opt.id === goalType) ||
    WORKOUT_GOAL_SELECTOR_OPTIONS[2]
  );
}

export function readSelectedWorkoutGoal(
  userId?: string | null
): StoredWorkoutGoalSelection | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SELECTED_WORKOUT_GOAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      globalSelection?: StoredWorkoutGoalSelection;
      byUserId?: Record<string, StoredWorkoutGoalSelection>;
    } & Partial<StoredWorkoutGoalSelection>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (userId && parsed.byUserId && parsed.byUserId[userId]?.goalType) {
      return parsed.byUserId[userId];
    }
    if (parsed.globalSelection?.goalType) {
      return parsed.globalSelection;
    }
    if (parsed.goalType && parsed.label) {
      return parsed as StoredWorkoutGoalSelection;
    }
    return null;
  } catch {
    return null;
  }
}

let isBroadcastingUnifiedMacroSync = false;

/**
 * Given a new Daily Calorie Target (kcal), proportionally scales or computes mathematically
 * consistent Protein (g), Carbohydrates (g), and Dietary Fat (g) so P*4 + C*4 + F*9 === caloriesKcal.
 */
export function computeBalancedMacrosForCalories(
  caloriesKcal: number,
  currentMacros?: {
    proteinGrams?: number;
    carbsGrams?: number;
    fatGrams?: number;
  }
): {
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fibreMinGrams: number;
} {
  const safeKcal = Math.max(800, Math.min(8000, Math.round(Number(caloriesKcal) || 2300)));
  const curP = Number(currentMacros?.proteinGrams) || 0;
  const curC = Number(currentMacros?.carbsGrams) || 0;
  const curF = Number(currentMacros?.fatGrams) || 0;
  const currentImplied = curP * 4 + curC * 4 + curF * 9;

  let proteinGrams: number;
  let fatGrams: number;

  if (curP >= 20 && curC >= 20 && curF >= 10 && currentImplied >= 600) {
    const scale = safeKcal / currentImplied;
    proteinGrams = Math.max(40, Math.min(500, Math.round(curP * scale)));
    fatGrams = Math.max(20, Math.min(350, Math.round(curF * scale)));
  } else {
    // Clean coaching split: 30% Protein, 27% Fat, 43% Carbohydrates
    proteinGrams = Math.max(40, Math.round((safeKcal * 0.3) / 4));
    fatGrams = Math.max(20, Math.round((safeKcal * 0.27) / 9));
  }

  // Ensure protein + fat don't exceed calorie budget minus minimum 30g carbs (120 kcal)
  const maxNonCarbKcal = Math.max(280, safeKcal - 120);
  if (proteinGrams * 4 + fatGrams * 9 > maxNonCarbKcal) {
    const trimScale = maxNonCarbKcal / Math.max(1, proteinGrams * 4 + fatGrams * 9);
    proteinGrams = Math.max(35, Math.floor(proteinGrams * trimScale));
    fatGrams = Math.max(18, Math.floor(fatGrams * trimScale));
  }

  const remainingCarbKcal = Math.max(80, safeKcal - proteinGrams * 4 - fatGrams * 9);
  const carbsGrams = Math.max(20, Math.round(remainingCarbKcal / 4));
  const fibreMinGrams = Math.max(22, Math.min(55, Math.round((safeKcal / 1000) * 14)));

  return {
    caloriesKcal: safeKcal,
    proteinGrams,
    carbsGrams,
    fatGrams,
    fibreMinGrams,
  };
}

/**
 * Computes deterministic daily macro & calorie targets for AI Meal Tracker Pro
 * matching the server coaching split (protein/kg + goal fat ratio + carbs remainder).
 */
export function computeProDailyMacroTargets(params: {
  fitnessGoal: ProFitnessGoalId;
  bodyWeightKg: number;
  trainingDaysPerWeek: number;
  targetCaloriesKcal: number;
}): {
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fibreGrams: number;
  waterLitres: number;
} {
  const proteinPerKgByGoal: Record<ProFitnessGoalId, number> = {
    lose_weight: 2.1,
    build_strength: 2.0,
    lean_muscle: 2.2,
    endurance_fitness: 1.8,
    healthy_maintenance: 1.8,
  };
  const weight = Math.min(180, Math.max(45, Number(params.bodyWeightKg) || 75));
  const trainingDays = Math.min(7, Math.max(0, Number(params.trainingDaysPerWeek) || 3));
  const caloriesKcal = Math.min(
    5500,
    Math.max(1100, Math.round(Number(params.targetCaloriesKcal) || 2150))
  );

  const proteinPerKg = proteinPerKgByGoal[params.fitnessGoal] ?? 2.0;
  let proteinGrams = Math.max(70, Math.round(weight * proteinPerKg));
  const fatRatio = params.fitnessGoal === 'lose_weight' ? 0.26 : 0.28;
  let fatGrams = Math.max(42, Math.round((caloriesKcal * fatRatio) / 9));

  // Keep protein + fat within budget so carbs stay >= 45g even at low calorie overrides
  const maxPfKcal = Math.max(400, caloriesKcal - 180);
  if (proteinGrams * 4 + fatGrams * 9 > maxPfKcal) {
    const ratio = maxPfKcal / Math.max(1, proteinGrams * 4 + fatGrams * 9);
    proteinGrams = Math.max(55, Math.round(proteinGrams * ratio));
    fatGrams = Math.max(28, Math.round(fatGrams * ratio));
  }

  const remainingCarbKcal = Math.max(160, caloriesKcal - proteinGrams * 4 - fatGrams * 9);
  const carbsGrams = Math.round(remainingCarbKcal / 4);
  const fibreGrams = Math.max(26, Math.round((caloriesKcal / 1000) * 14));
  const waterLitres = Math.round((weight * 0.033 + trainingDays * 0.14) * 10) / 10;

  return {
    caloriesKcal,
    proteinGrams,
    carbsGrams,
    fatGrams,
    fibreGrams,
    waterLitres: Math.min(4.5, Math.max(2.0, waterLitres)),
  };
}

/**
 * Reads the latest unified Daily Calorie & Macro Targets across AI Meal Scanner,
 * Fitness Hub / Tracker 2, Client Profile, and AI Meal Tracker Pro.
 */
export function readUnifiedDailyMacroTargets(
  userId?: string | null,
  options?: {
    lockToQuestionnaire?: boolean;
  }
): UnifiedDailyMacroTargets {
  const fallback: UnifiedDailyMacroTargets = {
    caloriesKcal: 2300,
    proteinGrams: 175,
    carbsGrams: 225,
    fatGrams: 72,
    fibreMinGrams: 28,
    sugarMaxGrams: 45,
    saltMaxGrams: 6.0,
    userConfigured: false,
    caloriesAssumed: false,
    selectedWorkoutGoal: null,
    selectedWorkoutGoalLabel: null,
  };

  if (typeof window === 'undefined') return fallback;

  try {
    const rawAi = window.localStorage.getItem(MEAL_AI_TARGETS_STORAGE_KEY);
    const rawHub =
      window.localStorage.getItem(HUB_MACRO_TARGETS_STORAGE_KEY) ||
      window.localStorage.getItem('collett_hub_macro_targets_v1');

    const parsedAi = rawAi ? JSON.parse(rawAi) : null;
    const parsedHub = rawHub ? JSON.parse(rawHub) : null;

    const selectedGoal = readSelectedWorkoutGoal(userId);
    const questionnaireInfo = getLastCompletedQuestionnaireInfo(userId);
    const completedQuestionnaire = questionnaireInfo.completed;
    const savedMacroProfile = loadClientGoalMacroProfile();

    const isHubFromPro = parsedHub?.source === 'meal_tracker_pro';
    const isAiFromPro = parsedAi?.source === 'meal_tracker_pro';
    const explicitUserSources = new Set([
      'ai_meal_tracker_goal_selector',
      'workout_goal_selected',
      'meal_ai_manual',
      'meal_ai_reset_defaults',
    ]);
    const isRegisteredUser = Boolean(
      userId &&
        userId !== 'client_personal_log' &&
        userId !== 'collett_free_user_uid' &&
        userId !== 'visitor_local'
    );
    const shouldLockToQuestionnaire =
      options?.lockToQuestionnaire !== undefined
        ? Boolean(options.lockToQuestionnaire && completedQuestionnaire)
        : Boolean(isRegisteredUser && completedQuestionnaire);

    const hubExplicitlyConfigured = Boolean(
      parsedHub &&
        parsedHub.userConfigured === true &&
        Number(parsedHub.caloriesKcal) > 0 &&
        Number(parsedHub.proteinGrams) > 0 &&
        !isHubFromPro &&
        (completedQuestionnaire ||
          Boolean(savedMacroProfile) ||
          Boolean(selectedGoal) ||
          explicitUserSources.has(String(parsedHub.source || '')) ||
          (isRegisteredUser && Boolean(parsedHub.source)))
    );
    const aiExplicitlyConfigured = Boolean(
      parsedAi &&
        parsedAi.userConfigured === true &&
        Number(parsedAi.caloriesKcal) > 0 &&
        !isAiFromPro &&
        (completedQuestionnaire ||
          Boolean(savedMacroProfile) ||
          Boolean(selectedGoal) ||
          explicitUserSources.has(String(parsedAi.source || '')) ||
          (isRegisteredUser && Boolean(parsedAi.source)))
    );

    const caloriesAssumed = Boolean(
      completedQuestionnaire ||
        Boolean(savedMacroProfile) ||
        Boolean(selectedGoal) ||
        hubExplicitlyConfigured ||
        aiExplicitlyConfigured
    );

    const source =
      parsedHub &&
      (parsedHub.updatedAtMs || 0) >= (parsedAi?.updatedAtMs || 0) &&
      hubExplicitlyConfigured
        ? parsedHub
        : parsedAi &&
            Number(parsedAi.caloriesKcal) > 0 &&
            (aiExplicitlyConfigured || completedQuestionnaire || Boolean(savedMacroProfile) || Boolean(selectedGoal))
          ? parsedAi
          : hubExplicitlyConfigured || completedQuestionnaire || Boolean(savedMacroProfile) || Boolean(selectedGoal)
            ? parsedHub
            : null;

    if (!source || !caloriesAssumed) {
      if (isGlobalTestDataClearedFlagActive()) {
        return {
          caloriesKcal: 0,
          proteinGrams: 0,
          carbsGrams: 0,
          fatGrams: 0,
          fibreMinGrams: 0,
          sugarMaxGrams: 0,
          saltMaxGrams: 0,
          userConfigured: false,
          caloriesAssumed: false,
          selectedWorkoutGoal: null,
          selectedWorkoutGoalLabel: null,
        };
      }
      const fallbackGoalType =
        (shouldLockToQuestionnaire && questionnaireInfo.workoutGoalType) ||
        selectedGoal?.goalType ||
        savedMacroProfile?.primaryGoal ||
        null;
      const fallbackGoalLabel =
        (shouldLockToQuestionnaire && questionnaireInfo.workoutGoalLabel) ||
        selectedGoal?.label ||
        savedMacroProfile?.specificGoalLabel ||
        null;
      return {
        ...fallback,
        userConfigured: caloriesAssumed,
        caloriesAssumed,
        selectedWorkoutGoal: fallbackGoalType,
        selectedWorkoutGoalLabel: fallbackGoalLabel,
      };
    }

    const caloriesKcal = Math.max(
      800,
      Math.min(8000, Math.round(Number(source.caloriesKcal) || fallback.caloriesKcal))
    );
    const proteinGrams = Math.max(
      20,
      Math.min(500, Math.round(Number(source.proteinGrams) || fallback.proteinGrams))
    );
    const carbsGrams = Math.max(
      20,
      Math.min(1200, Math.round(Number(source.carbsGrams) || fallback.carbsGrams))
    );
    const fatGrams = Math.max(
      10,
      Math.min(400, Math.round(Number(source.fatGrams) || fallback.fatGrams))
    );

    const resolvedGoalType: PrimaryGoalType | null =
      shouldLockToQuestionnaire && questionnaireInfo.workoutGoalType
        ? questionnaireInfo.workoutGoalType
        : (source.selectedWorkoutGoal as PrimaryGoalType | undefined) ||
          selectedGoal?.goalType ||
          savedMacroProfile?.primaryGoal ||
          null;
    const resolvedGoalLabel: string | null =
      shouldLockToQuestionnaire && questionnaireInfo.workoutGoalType
        ? questionnaireInfo.workoutGoalLabel ||
          getWorkoutGoalOptionByType(questionnaireInfo.workoutGoalType).label
        : source.selectedWorkoutGoalLabel ||
          selectedGoal?.label ||
          savedMacroProfile?.specificGoalLabel ||
          null;

    return {
      caloriesKcal,
      proteinGrams,
      carbsGrams,
      fatGrams,
      fibreMinGrams: Math.max(
        10,
        Math.round(
          Number(parsedAi?.fibreMinGrams || source.fibreMinGrams) ||
            Math.max(22, Math.round((caloriesKcal / 1000) * 14))
        )
      ),
      sugarMaxGrams: Math.max(
        10,
        Math.round(Number(parsedAi?.sugarMaxGrams) || fallback.sugarMaxGrams)
      ),
      saltMaxGrams: Math.max(
        1,
        Number(Number(parsedAi?.saltMaxGrams || fallback.saltMaxGrams).toFixed(1))
      ),
      userConfigured: caloriesAssumed,
      caloriesAssumed,
      selectedWorkoutGoal: resolvedGoalType,
      selectedWorkoutGoalLabel: resolvedGoalLabel,
    };
  } catch {
    return fallback;
  }
}

/**
 * Synchronizes updated Daily Calorie & Macro Targets across ALL areas of the application:
 * - AI Meal Scanner (`Meal Share of Daily Intake Targets` & `Edit Targets`)
 * - AI Meal Tracker Pro (`01 · What is your primary fitness goal? -> Target Calorie Intake (kcal)` & Stage 1 summary)
 * - Fitness Hub & Fitness Tracker (`Daily Macro Target Setter`)
 * - Client Profile (`1. Set Your Daily Macro & Calorie Goals`)
 */
export function syncUnifiedDailyMacroTargets(input: {
  caloriesKcal: number;
  proteinGrams?: number;
  carbsGrams?: number;
  fatGrams?: number;
  fibreMinGrams?: number;
  sugarMaxGrams?: number;
  saltMaxGrams?: number;
  userConfigured?: boolean;
  selectedWorkoutGoal?: PrimaryGoalType | null;
  selectedWorkoutGoalLabel?: string | null;
  source?: string;
}): UnifiedDailyMacroTargets {
  const existing = readUnifiedDailyMacroTargets();

  // Never let unregistered preview/trial usage of AI Meal Planner overwrite or assume shared daily targets
  if (input.source === 'meal_tracker_pro' && !hasUserCompletedQuestionnaire()) {
    return existing;
  }

  const safeCalories = Math.max(
    800,
    Math.min(8000, Math.round(Number(input.caloriesKcal) || existing.caloriesKcal))
  );

  const hasExplicitMacros =
    typeof input.proteinGrams === 'number' &&
    input.proteinGrams > 0 &&
    typeof input.carbsGrams === 'number' &&
    input.carbsGrams > 0 &&
    typeof input.fatGrams === 'number' &&
    input.fatGrams > 0;

  const balanced = hasExplicitMacros
    ? {
        caloriesKcal: safeCalories,
        proteinGrams: Math.max(20, Math.min(500, Math.round(input.proteinGrams!))),
        carbsGrams: Math.max(20, Math.min(1200, Math.round(input.carbsGrams!))),
        fatGrams: Math.max(10, Math.min(400, Math.round(input.fatGrams!))),
        fibreMinGrams:
          typeof input.fibreMinGrams === 'number' && input.fibreMinGrams > 0
            ? Math.max(10, Math.round(input.fibreMinGrams))
            : Math.max(22, Math.min(55, Math.round((safeCalories / 1000) * 14))),
      }
    : computeBalancedMacrosForCalories(safeCalories, {
        proteinGrams: existing.proteinGrams,
        carbsGrams: existing.carbsGrams,
        fatGrams: existing.fatGrams,
      });

  const configuredFlag = input.userConfigured ?? true;
  const resolvedGoal =
    input.selectedWorkoutGoal !== undefined
      ? input.selectedWorkoutGoal
      : existing.selectedWorkoutGoal || null;
  const resolvedGoalLabel =
    input.selectedWorkoutGoalLabel !== undefined
      ? input.selectedWorkoutGoalLabel
      : existing.selectedWorkoutGoalLabel || null;

  const unified: UnifiedDailyMacroTargets = {
    caloriesKcal: balanced.caloriesKcal,
    proteinGrams: balanced.proteinGrams,
    carbsGrams: balanced.carbsGrams,
    fatGrams: balanced.fatGrams,
    fibreMinGrams: balanced.fibreMinGrams,
    sugarMaxGrams:
      typeof input.sugarMaxGrams === 'number' && input.sugarMaxGrams > 0
        ? Math.max(10, Math.round(input.sugarMaxGrams))
        : existing.sugarMaxGrams,
    saltMaxGrams:
      typeof input.saltMaxGrams === 'number' && input.saltMaxGrams > 0
        ? Math.max(1, Number(input.saltMaxGrams.toFixed(1)))
        : existing.saltMaxGrams,
    userConfigured: configuredFlag,
    caloriesAssumed: configuredFlag,
    selectedWorkoutGoal: resolvedGoal,
    selectedWorkoutGoalLabel: resolvedGoalLabel,
  };

  if (typeof window === 'undefined') return unified;

  const nowMs = Date.now();
  const resolvedSource = input.source || 'unified';

  try {
    // 1. Fitness Hub & Fitness Tracker storage keys
    const hubPayload = JSON.stringify({
      caloriesKcal: unified.caloriesKcal,
      proteinGrams: unified.proteinGrams,
      carbsGrams: unified.carbsGrams,
      fatGrams: unified.fatGrams,
      userConfigured: unified.userConfigured,
      selectedWorkoutGoal: unified.selectedWorkoutGoal,
      selectedWorkoutGoalLabel: unified.selectedWorkoutGoalLabel,
      source: resolvedSource,
      updatedAtMs: nowMs,
    });
    window.localStorage.setItem(HUB_MACRO_TARGETS_STORAGE_KEY, hubPayload);
    window.localStorage.setItem('collett_hub_macro_targets_v1', hubPayload);
    if (unified.userConfigured) {
      window.localStorage.setItem('collett_ft2_macro_targets_completed_v1', 'true');
    }

    // 2. AI Meal Scanner daily targets storage key
    window.localStorage.setItem(
      MEAL_AI_TARGETS_STORAGE_KEY,
      JSON.stringify({
        caloriesKcal: unified.caloriesKcal,
        proteinGrams: unified.proteinGrams,
        carbsGrams: unified.carbsGrams,
        fatGrams: unified.fatGrams,
        fibreMinGrams: unified.fibreMinGrams,
        sugarMaxGrams: unified.sugarMaxGrams,
        saltMaxGrams: unified.saltMaxGrams,
        userConfigured: unified.userConfigured,
        selectedWorkoutGoal: unified.selectedWorkoutGoal,
        selectedWorkoutGoalLabel: unified.selectedWorkoutGoalLabel,
        source: resolvedSource,
        updatedAtMs: nowMs,
      })
    );

    // 3. Client Goal Macro Questionnaire profile if stored
    const rawGoalProfile = window.localStorage.getItem(CLIENT_GOAL_MACRO_PROFILE_STORAGE_KEY);
    if (rawGoalProfile) {
      const parsedGoal = JSON.parse(rawGoalProfile);
      if (parsedGoal && typeof parsedGoal === 'object') {
        parsedGoal.targetCaloriesKcal = unified.caloriesKcal;
        parsedGoal.targetProteinGrams = unified.proteinGrams;
        parsedGoal.targetCarbsGrams = unified.carbsGrams;
        parsedGoal.targetFatGrams = unified.fatGrams;
        parsedGoal.updatedAt = new Date().toISOString();
        window.localStorage.setItem(
          CLIENT_GOAL_MACRO_PROFILE_STORAGE_KEY,
          JSON.stringify(parsedGoal)
        );
      }
    }

    // 4. Client Comprehensive Profile store if stored
    const rawCompProfiles = window.localStorage.getItem('collett_client_comprehensive_profiles_v1');
    if (rawCompProfiles) {
      const parsedComp = JSON.parse(rawCompProfiles);
      if (parsedComp && typeof parsedComp === 'object') {
        let changed = false;
        Object.keys(parsedComp).forEach((uid) => {
          const entry = parsedComp[uid];
          if (entry && typeof entry === 'object') {
            entry.targetDailyCalories = unified.caloriesKcal;
            entry.targetProteinGrams = unified.proteinGrams;
            entry.targetCarbsGrams = unified.carbsGrams;
            entry.targetFatGrams = unified.fatGrams;
            changed = true;
          }
        });
        if (changed) {
          window.localStorage.setItem(
            'collett_client_comprehensive_profiles_v1',
            JSON.stringify(parsedComp)
          );
        }
      }
    }

    // 5. AI Meal Tracker Pro persisted questionnaire state(s)
    const proClampedCalories = Math.min(5500, Math.max(1100, unified.caloriesKcal));
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('jsc_ai_meal_tracker_pro_state_v1_')) {
        const rawPro = window.localStorage.getItem(key);
        if (!rawPro) continue;
        try {
          const parsedPro = JSON.parse(rawPro);
          if (parsedPro && typeof parsedPro === 'object') {
            if (parsedPro.questionnaire && typeof parsedPro.questionnaire === 'object') {
              parsedPro.questionnaire.targetCaloriesKcal = proClampedCalories;
            }
            if (
              parsedPro.stage1Interpretation &&
              typeof parsedPro.stage1Interpretation === 'object' &&
              parsedPro.stage1Interpretation.dailyTargets
            ) {
              parsedPro.stage1Interpretation.dailyTargets = {
                ...parsedPro.stage1Interpretation.dailyTargets,
                caloriesKcal: proClampedCalories,
                proteinGrams: unified.proteinGrams,
                carbsGrams: unified.carbsGrams,
                fatGrams: unified.fatGrams,
                fibreGrams: unified.fibreMinGrams,
              };
            }
            window.localStorage.setItem(key, JSON.stringify(parsedPro));
          }
        } catch {
          // ignore malformed pro entry
        }
      }
    }

    if (!isBroadcastingUnifiedMacroSync) {
      isBroadcastingUnifiedMacroSync = true;
      try {
        window.dispatchEvent(
          new CustomEvent('collett-macro-targets-updated', {
            detail: { ...unified, source: input.source || 'unified' },
          })
        );
      } finally {
        isBroadcastingUnifiedMacroSync = false;
      }
    }
  } catch {
    // ignore storage errors
  }

  return unified;
}

/**
 * Computes and assumes daily required calories & macros immediately when a user selects a Workout Goal.
 */
export function applySelectedWorkoutGoalAssumedCalories(
  goalType: PrimaryGoalType,
  options?: {
    userId?: string | null;
    weeklyWorkoutTarget?: number;
    currentWeightKg?: number;
    targetWeightKg?: number;
    sex?: BiologicalSex;
    age?: number;
    heightCm?: number;
    activityTier?: DailyActivityTier;
    overrideCaloriesKcal?: number;
    source?: string;
    allowGoalOverride?: boolean;
  }
): UnifiedDailyMacroTargets {
  const isSignedInRealUserId = Boolean(
    options?.userId &&
      options.userId !== 'client_personal_log' &&
      options.userId !== 'collett_free_user_uid' &&
      options.userId !== 'visitor_local'
  );
  if (
    options?.source === 'ai_meal_tracker_goal_selector' &&
    !options?.allowGoalOverride &&
    isSignedInRealUserId &&
    hasUserCompletedQuestionnaire(options?.userId)
  ) {
    return readUnifiedDailyMacroTargets(options?.userId, { lockToQuestionnaire: true });
  }

  const existingProfile = isSignedInRealUserId ? loadClientGoalMacroProfile() : null;
  const goalMeta = PRIMARY_GOAL_METADATA[goalType] || PRIMARY_GOAL_METADATA.body_recomp;
  const goalOption =
    WORKOUT_GOAL_SELECTOR_OPTIONS.find((g) => g.id === goalType) || WORKOUT_GOAL_SELECTOR_OPTIONS[2];

  const currentWeightKg =
    Number(options?.currentWeightKg) ||
    existingProfile?.currentWeightKg ||
    (goalType === 'lose_weight' ? 80 : 76);
  const targetWeightKg =
    Number(options?.targetWeightKg) ||
    existingProfile?.targetWeightKg ||
    (goalType === 'lose_weight'
      ? Math.max(55, currentWeightKg - 6)
      : goalType === 'build_muscle'
        ? currentWeightKg + 3
        : currentWeightKg);
  const weeklyWorkoutTarget =
    Number(options?.weeklyWorkoutTarget) ||
    existingProfile?.weeklyWorkoutTarget ||
    goalOption.defaultTrainingDaysPerWeek;

  const rec = calculateMacrosFromQuestionnaire({
    primaryGoal: goalType,
    sex: options?.sex || existingProfile?.sex || 'male',
    age: Number(options?.age) || existingProfile?.age || 34,
    heightCm: Number(options?.heightCm) || existingProfile?.heightCm || 175,
    currentWeightKg,
    targetWeightKg,
    activityTier: options?.activityTier || existingProfile?.activityTier || 'lightly_active',
    weeklyWorkoutTarget,
    trainingFocus: goalMeta.defaultTrainingFocus,
  });

  const targetCaloriesKcal =
    typeof options?.overrideCaloriesKcal === 'number' && options.overrideCaloriesKcal >= 1100
      ? Math.round(options.overrideCaloriesKcal)
      : rec.targetCaloriesKcal;

  const balanced =
    targetCaloriesKcal === rec.targetCaloriesKcal
      ? {
          caloriesKcal: rec.targetCaloriesKcal,
          proteinGrams: rec.targetProteinGrams,
          carbsGrams: rec.targetCarbsGrams,
          fatGrams: rec.targetFatGrams,
        }
      : computeBalancedMacrosForCalories(targetCaloriesKcal, {
          proteinGrams: rec.targetProteinGrams,
          carbsGrams: rec.targetCarbsGrams,
          fatGrams: rec.targetFatGrams,
        });

  const goalSugarMaxGrams =
    goalType === 'lose_weight'
      ? 30
      : goalType === 'body_recomp'
        ? 38
        : goalType === 'build_muscle'
          ? 50
          : 55;
  const goalSaltMaxGrams = 6.0;

  if (typeof window !== 'undefined') {
    try {
      const rawExistingGoal = window.localStorage.getItem(SELECTED_WORKOUT_GOAL_STORAGE_KEY);
      const parsedMap = rawExistingGoal ? JSON.parse(rawExistingGoal) : {};
      const nowIso = new Date().toISOString();
      const selectionRecord: StoredWorkoutGoalSelection = {
        goalType,
        label: goalMeta.label,
        memberGoalCategory: goalMeta.memberGoalCategory,
        updatedAtIso: nowIso,
        userId: options?.userId || null,
      };
      window.localStorage.setItem(
        SELECTED_WORKOUT_GOAL_STORAGE_KEY,
        JSON.stringify({
          ...(parsedMap && typeof parsedMap === 'object' ? parsedMap : {}),
          globalSelection: selectionRecord,
          byUserId: {
            ...(parsedMap?.byUserId || {}),
            ...(options?.userId ? { [options.userId]: selectionRecord } : {}),
          },
        })
      );

      // Keep ClientGoalMacroProfile in sync only for signed-in accounts
      if (existingProfile && isSignedInRealUserId) {
        const updatedGoalProfile: ClientGoalMacroProfile = {
          ...existingProfile,
          primaryGoal: goalType,
          memberGoalCategory: goalMeta.memberGoalCategory,
          specificGoalLabel: goalMeta.label,
          weeklyWorkoutTarget,
          trainingFocus: goalMeta.defaultTrainingFocus,
          bmrKcal: rec.bmrKcal,
          maintenanceTdeeKcal: rec.maintenanceTdeeKcal,
          dailyCalorieDeltaKcal: rec.dailyCalorieDeltaKcal,
          targetCaloriesKcal: balanced.caloriesKcal,
          targetProteinGrams: balanced.proteinGrams,
          targetCarbsGrams: balanced.carbsGrams,
          targetFatGrams: balanced.fatGrams,
          updatedAt: nowIso,
        };
        window.localStorage.setItem(
          CLIENT_GOAL_MACRO_PROFILE_STORAGE_KEY,
          JSON.stringify(updatedGoalProfile)
        );
        window.dispatchEvent(
          new CustomEvent('collett-goal-macro-profile-updated', { detail: updatedGoalProfile })
        );
      }
    } catch {
      // ignore storage errors
    }
  }

  return syncUnifiedDailyMacroTargets({
    caloriesKcal: balanced.caloriesKcal,
    proteinGrams: balanced.proteinGrams,
    carbsGrams: balanced.carbsGrams,
    fatGrams: balanced.fatGrams,
    sugarMaxGrams: goalSugarMaxGrams,
    saltMaxGrams: goalSaltMaxGrams,
    userConfigured: true,
    selectedWorkoutGoal: goalType,
    selectedWorkoutGoalLabel: goalMeta.label,
    source: options?.source || 'workout_goal_selected',
  });
}

function buildProFallbackMealSvgDataUrl(title: string, slot: string, kcal: number): string {
  const safeTitle = String(title || 'Pro Planned Meal')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .slice(0, 52);
  const safeSub = `${String(slot || 'Meal').toUpperCase()} · ${kcal} KCAL · AI MEAL TRACKER PRO`
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#065f46"/></linearGradient></defs><rect width="640" height="420" fill="url(#g)"/><circle cx="320" cy="195" r="115" fill="#ffffff" fill-opacity="0.95"/><circle cx="320" cy="195" r="92" fill="#ecfdf5" stroke="#10b981" stroke-width="4"/><text x="320" y="198" text-anchor="middle" font-family="system-ui,sans-serif" font-size="18" font-weight="800" fill="#0f172a">${safeTitle}</text><text x="320" y="365" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#a7f3d0">${safeSub}</text></svg>`;
  return `data:image/svg+xml;base64,${typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(svg))) : encodeURIComponent(svg)}`;
}

/**
 * Records a generated or saved AI Meal Tracker Pro recipe directly into the
 * Personal & Network Shared Meal Log (`collett_ai_meal_photo_logs_v2_28d`) on the AI Meal Scanner page.
 */
export function recordProMealToPersonalMealLog(params: {
  meal: ProMealRecipe;
  dateIso: string;
  timeLabel: string;
  mealSlot: MealSlotType;
  dishPhotoUrl?: string | null;
  plannerDayNumber?: number;
  currentUserId?: string | null;
  currentUserName?: string | null;
  currentTeamName?: TeamSquadName;
}): RecordedAiMealEntry {
  const {
    meal,
    dateIso,
    timeLabel,
    mealSlot,
    dishPhotoUrl,
    plannerDayNumber,
    currentUserId,
    currentUserName,
    currentTeamName,
  } = params;

  const rawIngs = Array.isArray(meal.ingredients) && meal.ingredients.length > 0
    ? meal.ingredients
    : [
        {
          name: meal.primaryProtein || meal.title,
          quantityLabel: '1 serving (350g)',
          gramsOrMl: 350,
          category: 'Meat, Poultry & Fish' as const,
          estimatedPortionCostGbp: meal.estimatedCostPerServingGbp || 1.85,
        },
      ];

  const totalWeightGrams = Math.max(
    120,
    rawIngs.reduce((sum, ing) => sum + Math.max(5, Number(ing.gramsOrMl) || 60), 0)
  );

  // Estimate clean whole-food sugar, salt, and saturated fat from recipe macros
  const totalCalories = Math.max(80, Math.round(Number(meal.caloriesKcal) || 450));
  const totalProtein = Math.max(2, Number((Number(meal.proteinGrams) || 30).toFixed(1)));
  const totalCarbs = Math.max(2, Number((Number(meal.carbsGrams) || 40).toFixed(1)));
  const totalFat = Math.max(1, Number((Number(meal.fatGrams) || 14).toFixed(1)));
  const totalFibre = Math.max(1, Number((Number(meal.fibreGrams) || 6).toFixed(1)));
  const totalSugar = Number(Math.max(1.5, Math.min(22, totalCarbs * 0.14)).toFixed(1));
  const totalSalt = Number(
    (mealSlot === 'Breakfast' || mealSlot === 'Snack' ? 0.65 : 1.35).toFixed(2)
  );
  const totalSatFat = Number(Math.max(0.8, totalFat * 0.26).toFixed(1));

  const mappedIngredients: AssumedMealIngredient[] = rawIngs.map((ing, idx) => {
    const wGrams = Math.max(2, Math.round(Number(ing.gramsOrMl) || 50));
    const share = wGrams / totalWeightGrams;
    const isSpice = ing.category === 'Herbs & Spices';
    return {
      id: `pro_ing_${Date.now()}_${idx}`,
      name: ing.name,
      assumedAmount: ing.quantityLabel || `${wGrams}g`,
      weightGrams: wGrams,
      caloriesKcal: isSpice ? Math.min(8, Math.round(totalCalories * share)) : Math.round(totalCalories * share),
      sugarGrams: Number((totalSugar * share).toFixed(1)),
      saltGrams: Number((totalSalt * share).toFixed(2)),
      proteinGrams: Number((totalProtein * share).toFixed(1)),
      carbsGrams: Number((totalCarbs * share).toFixed(1)),
      fatGrams: Number((totalFat * share).toFixed(1)),
      satFatGrams: Number((totalSatFat * share).toFixed(1)),
      fibreGrams: Number((totalFibre * share).toFixed(1)),
      assumptionNote: `Portion from AI Meal Planner recipe (£${(Number(ing.estimatedPortionCostGbp) || 0).toFixed(2)})`,
      userEdited: false,
    };
  });

  const cleanPhotoUrl =
    dishPhotoUrl && dishPhotoUrl.trim().length > 0 && !dishPhotoUrl.startsWith('data:image/svg+xml;utf8,')
      ? dishPhotoUrl
      : buildProFallbackMealSvgDataUrl(meal.title, mealSlot, totalCalories);

  const entry: RecordedAiMealEntry = {
    id: `pro_meal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    dateIso,
    timeLabel: timeLabel || '13:00',
    mealSlot,
    mealTitle: meal.title,
    photoDataUrl: cleanPhotoUrl,
    estimatedPortionGrams: Math.round(totalWeightGrams),
    aiConfidencePercent: 98,
    assumptionSummary: `Logged from AI Meal Planner${plannerDayNumber ? ` (Day ${plannerDayNumber})` : ''} · ${meal.cuisineStyle} recipe (£${meal.estimatedCostPerServingGbp.toFixed(2)}/serving).`,
    keyAssumptionsList: [
      `Recipe macros verified from your bespoke 14-day meal plan (${totalCalories} kcal · ${totalProtein}g P · ${totalCarbs}g C · ${totalFat}g F).`,
      `Prepared with ${mappedIngredients.length} measured ingredients (${Math.round(totalWeightGrams)}g total portion).`,
      meal.moneySavingTip || 'Align portions and timing cleanly around your daily training sessions.',
    ],
    ingredients: mappedIngredients,
    totals: {
      caloriesKcal: totalCalories,
      sugarGrams: totalSugar,
      saltGrams: totalSalt,
      proteinGrams: totalProtein,
      carbsGrams: totalCarbs,
      fatGrams: totalFat,
      satFatGrams: totalSatFat,
      fibreGrams: totalFibre,
    },
    coachingAssessment: `${meal.cuisineStyle} ${mealSlot.toLowerCase()} aligned with your daily macro & calorie targets (${totalProtein}g complete protein, ${totalFibre}g dietary fibre).`,
    suggestedSwapOrTweak:
      meal.moneySavingTip ||
      'Batch-cook an extra portion to save prep time and lock in consistent macros.',
    userCorrected: false,
    recordedByUserId: currentUserId || 'client_personal_log',
    recordedByUserName: currentUserName || 'Club Member',
    teamName: currentTeamName || 'Fat-Loss & Macro Titans',
    sharedWithTeam: false,
    sharedWithMemberIds: [],
    sharedWithMemberNames: [],
    isSnack: mealSlot === 'Snack',
    createdAtMs: Date.now(),
  };

  if (typeof window !== 'undefined') {
    let existingList: RecordedAiMealEntry[] = [];
    try {
      const raw = window.localStorage.getItem(AI_MEAL_ENTRIES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          existingList = parsed as RecordedAiMealEntry[];
        }
      } else {
        existingList = buildRegistered28DayTestMeals();
      }
    } catch {
      existingList = [];
    }

    const nextList = [entry, ...existingList];
    try {
      window.localStorage.setItem(AI_MEAL_ENTRIES_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Quota fallback: store compact SVG for older photos so new entry always saves
      try {
        const compactList = nextList.map((item, idx) =>
          idx === 0 || item.photoDataUrl.length < 160000
            ? item
            : {
                ...item,
                photoDataUrl: buildProFallbackMealSvgDataUrl(
                  item.mealTitle,
                  item.mealSlot,
                  item.totals.caloriesKcal
                ),
              }
        );
        window.localStorage.setItem(AI_MEAL_ENTRIES_STORAGE_KEY, JSON.stringify(compactList));
      } catch {
        // ignore
      }
    }

    try {
      window.localStorage.setItem(
        LAST_PRO_LOGGED_MEAL_META_KEY,
        JSON.stringify({
          id: entry.id,
          mealTitle: entry.mealTitle,
          dateIso: entry.dateIso,
          timeLabel: entry.timeLabel,
          mealSlot: entry.mealSlot,
          loggedAtMs: Date.now(),
        })
      );
    } catch {
      // ignore
    }

    incrementPersistedUserMealUploadCount(currentUserId);
    notifyClientAiMealsUpdated();
  }

  return entry;
}

export function notifyClientAiMealsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AI_MEALS_UPDATED_EVENT));
  }
}

export const PRIMARY_GOAL_METADATA: Record<
  PrimaryGoalType,
  {
    label: string;
    shortBadge: string;
    memberGoalCategory: MemberGoal;
    calorieDelta: number;
    defaultProteinPerKg: number;
    description: string;
    defaultTrainingFocus: TrainingStyleFocus;
  }
> = {
  lose_weight: {
    label: 'Lose Weight & Strip Body Fat',
    shortBadge: 'Fat Loss & Lean Definition',
    memberGoalCategory: 'Weight Loss & Nutrition',
    calorieDelta: -450,
    defaultProteinPerKg: 2.1,
    description:
      'Controlled ~450 kcal daily deficit with elevated protein (2.1g/kg) to preserve lean muscle mass while stripping body fat.',
    defaultTrainingFocus: 'fat_loss_metcon',
  },
  build_muscle: {
    label: 'Build Muscle & Strength',
    shortBadge: 'Hypertrophy & Lean Mass',
    memberGoalCategory: 'Strength Training',
    calorieDelta: 300,
    defaultProteinPerKg: 2.0,
    description:
      'Clean ~300 kcal daily anabolic surplus with high protein (2.0g/kg) and performance carbohydrates to fuel progressive overload.',
    defaultTrainingFocus: 'hypertrophy_strength',
  },
  body_recomp: {
    label: 'Lean Body Recomposition',
    shortBadge: 'Build Muscle + Drop Fat',
    memberGoalCategory: 'Strength Training',
    calorieDelta: -150,
    defaultProteinPerKg: 2.2,
    description:
      'Slight ~150 kcal recomposition deficit with peak protein density (2.2g/kg) timed around resistance workouts.',
    defaultTrainingFocus: 'hypertrophy_strength',
  },
  athletic_endurance: {
    label: 'Athletic Conditioning & Running',
    shortBadge: 'Performance & Endurance',
    memberGoalCategory: 'Running Club',
    calorieDelta: 150,
    defaultProteinPerKg: 1.8,
    description:
      'Performance-fuelled intake (+150 kcal buffer) prioritizing glycogen replenishment and recovery protein (1.8g/kg).',
    defaultTrainingFocus: 'hybrid_pt_running',
  },
};

export const ACTIVITY_MULTIPLIERS: Record<DailyActivityTier, { label: string; factor: number; detail: string }> = {
  sedentary: {
    label: 'Desk / Mostly Seated',
    factor: 1.25,
    detail: 'Office or home-based role with < 5,000 daily steps outside workouts',
  },
  lightly_active: {
    label: 'Lightly Active Daily',
    factor: 1.375,
    detail: '6,000–8,500 daily steps or light movement throughout the day',
  },
  moderately_active: {
    label: 'Moderately Active',
    factor: 1.52,
    detail: '9,000–12,000 daily steps, on your feet regularly + structured training',
  },
  very_active: {
    label: 'Highly Active / Physical Job',
    factor: 1.7,
    detail: 'Manual/physical occupation or high daily training volume (>12,500 steps)',
  },
};

export function calculateMacrosFromQuestionnaire(
  input: GoalMacroQuestionnaireInput
): CalculatedMacroRecommendation {
  const safeWeight = Math.max(40, Math.min(220, Number(input.currentWeightKg) || 76));
  const safeTargetWeight = Math.max(40, Math.min(220, Number(input.targetWeightKg) || safeWeight));
  const safeHeight = Math.max(135, Math.min(225, Number(input.heightCm) || 174));
  const safeAge = Math.max(16, Math.min(90, Number(input.age) || 34));
  const safeWorkouts = Math.max(1, Math.min(7, Number(input.weeklyWorkoutTarget) || 3));

  // Mifflin-St Jeor Equation
  const baseBmr =
    10 * safeWeight +
    6.25 * safeHeight -
    5 * safeAge +
    (input.sex === 'male' ? 5 : -161);
  const bmrKcal = Math.round(baseBmr);

  const activityFactor = ACTIVITY_MULTIPLIERS[input.activityTier]?.factor || 1.375;
  const workoutBonusFactor = Math.max(0, (safeWorkouts - 2) * 0.03);
  const maintenanceTdeeKcal = Math.round(bmrKcal * (activityFactor + workoutBonusFactor));

  const activeGoals: PrimaryGoalType[] =
    Array.isArray(input.selectedGoals) && input.selectedGoals.length > 0
      ? Array.from(new Set([input.primaryGoal, ...input.selectedGoals]))
      : [input.primaryGoal];

  const goalMeta = PRIMARY_GOAL_METADATA[input.primaryGoal] || PRIMARY_GOAL_METADATA.body_recomp;
  const activeMetas = activeGoals.map((g) => PRIMARY_GOAL_METADATA[g] || PRIMARY_GOAL_METADATA.body_recomp);
  // Primary goal takes 60% weight if multiple selected, secondary goals split 40%
  const dailyCalorieDeltaKcal =
    activeMetas.length <= 1
      ? goalMeta.calorieDelta
      : Math.round(
          activeMetas[0].calorieDelta * 0.6 +
            (activeMetas.slice(1).reduce((s, m) => s + m.calorieDelta, 0) /
              (activeMetas.length - 1)) *
              0.4
        );

  const rawTargetCalories = maintenanceTdeeKcal + dailyCalorieDeltaKcal;
  const minFloor = input.sex === 'male' ? 1550 : 1300;
  const targetCaloriesKcal = Math.round(Math.max(minFloor, rawTargetCalories) / 10) * 10;

  const effectiveWeightForProtein =
    Math.abs(safeWeight - safeTargetWeight) > 12
      ? safeWeight * 0.7 + safeTargetWeight * 0.3
      : safeWeight;

  const proteinPerKg =
    activeMetas.length <= 1
      ? goalMeta.defaultProteinPerKg
      : Number(
          Math.max(
            goalMeta.defaultProteinPerKg,
            activeMetas.reduce((s, m) => s + m.defaultProteinPerKg, 0) / activeMetas.length
          ).toFixed(2)
        );
  const targetProteinGrams = Math.round((effectiveWeightForProtein * proteinPerKg) / 5) * 5;
  const proteinCalories = targetProteinGrams * 4;

  const fatRatio = activeGoals.includes('athletic_endurance') ? 0.24 : 0.27;
  const rawFatGrams = Math.max(safeWeight * 0.75, (targetCaloriesKcal * fatRatio) / 9);
  const targetFatGrams = Math.round(rawFatGrams / 5) * 5;
  const fatCalories = targetFatGrams * 9;

  const remainingCarbCalories = Math.max(320, targetCaloriesKcal - proteinCalories - fatCalories);
  const targetCarbsGrams = Math.round(remainingCarbCalories / 4 / 5) * 5;

  const targetWaterLitres =
    Math.round((safeWeight * 0.035 + (safeWorkouts >= 4 ? 0.6 : 0.35)) * 10) / 10;

  const estimatedWorkoutBurnPerSessionKcal =
    input.trainingFocus === 'fat_loss_metcon' || input.trainingFocus === 'hybrid_pt_running'
      ? Math.round(safeWeight * 5.2)
      : Math.round(safeWeight * 4.3);

  const weightDiff = Math.round((safeTargetWeight - safeWeight) * 10) / 10;
  const weightDirectionText =
    weightDiff < -0.5
      ? `lose ${Math.abs(weightDiff)} kg (${safeWeight} kg → ${safeTargetWeight} kg)`
      : weightDiff > 0.5
      ? `gain ${weightDiff} kg of lean mass (${safeWeight} kg → ${safeTargetWeight} kg)`
      : `recompose at ${safeWeight} kg`;

  const combinedGoalLabel =
    activeMetas.length > 1
      ? activeMetas.map((m) => m.label).join(' + ')
      : goalMeta.label;
  const selectedMemberGoals = Array.from(
    new Set(activeMetas.map((m) => m.memberGoalCategory))
  ) as MemberGoal[];

  const baselineAssumptionsSummary = [
    `Goal Assumption: To ${weightDirectionText} under "${combinedGoalLabel}", your baseline maintenance is ~${maintenanceTdeeKcal.toLocaleString()} kcal/day and your daily target is ${targetCaloriesKcal.toLocaleString()} kcal (${dailyCalorieDeltaKcal >= 0 ? `+${dailyCalorieDeltaKcal}` : dailyCalorieDeltaKcal} kcal/day vs maintenance).`,
    `Protein Synthesis & Recovery Assumption: At ${targetProteinGrams}g protein/day (~${proteinPerKg.toFixed(1)}g/kg), each meal upload will be benchmarked against ~${Math.round(targetProteinGrams / 4)}–${Math.round(targetProteinGrams / 3)}g protein per sitting to protect & build lean tissue.`,
    `Workout Diary vs Fuel Assumption: Each logged workout or booked PT session burns ~${estimatedWorkoutBurnPerSessionKcal} kcal and requires ${targetCarbsGrams}g daily carbs + ${targetProteinGrams}g protein across your blended ${safeWorkouts}x/week Workout Diary split.`,
  ];

  return {
    bmrKcal,
    maintenanceTdeeKcal,
    dailyCalorieDeltaKcal,
    targetCaloriesKcal,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
    targetWaterLitres,
    proteinPerKg,
    estimatedWorkoutBurnPerSessionKcal,
    specificGoalLabel: combinedGoalLabel,
    memberGoalCategory: goalMeta.memberGoalCategory,
    selectedGoals: activeGoals,
    selectedMemberGoals,
    baselineAssumptionsSummary,
  };
}

export function loadClientGoalMacroProfile(): ClientGoalMacroProfile | null {
  try {
    const raw = localStorage.getItem(CLIENT_GOAL_MACRO_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.primaryGoal) return null;
    return parsed as ClientGoalMacroProfile;
  } catch {
    return null;
  }
}

export function saveClientGoalMacroProfile(profile: ClientGoalMacroProfile): void {
  try {
    localStorage.setItem(CLIENT_GOAL_MACRO_PROFILE_STORAGE_KEY, JSON.stringify(profile));

    syncUnifiedDailyMacroTargets({
      caloriesKcal: profile.targetCaloriesKcal,
      proteinGrams: profile.targetProteinGrams,
      carbsGrams: profile.targetCarbsGrams,
      fatGrams: profile.targetFatGrams,
      userConfigured: true,
      source: 'goal_macro_questionnaire',
    });

    window.dispatchEvent(
      new CustomEvent('collett-goal-macro-profile-updated', { detail: profile })
    );
  } catch {
    // ignore storage errors
  }
}

export function triggerMacroGoalQuestionnaire(detail: {
  triggerSource: 'registration' | 'session_booking' | 'manual';
  clientName?: string;
  clientEmail?: string;
  bookedSessionTitle?: string;
  forceOpen?: boolean;
}): void {
  window.dispatchEvent(
    new CustomEvent('collett-open-macro-goal-questionnaire', {
      detail,
    })
  );
}

function normalizeUserStorageKey(userId?: string | null): string {
  const trimmed = (userId || '').trim();
  return trimmed && trimmed !== 'client_personal_log' ? trimmed : '__default_client__';
}

const AI_MEAL_TEST_DATA_CLEARED_MAP_KEY = 'collett_ai_meal_test_data_cleared_by_user_v1';
const AI_MEAL_DELETED_SEED_IDS_BY_USER_KEY = 'collett_ai_meal_deleted_seed_ids_by_user_v1';
const AI_MEAL_CLEARED_BACKUP_BY_USER_KEY = 'collett_ai_meal_cleared_backup_by_user_v1';
const AI_MEAL_UPLOAD_COUNT_BY_USER_KEY = 'collett_ai_meal_upload_count_by_user_v1';
const SEVEN_DAYS_BACKUP_MS = 7 * 24 * 60 * 60 * 1000;

export function isTestAiMealEntry(entry: { id?: string | null } | null | undefined): boolean {
  const id = String(entry?.id || '');
  return (
    id.startsWith('seed28_') ||
    id.startsWith('seed_ai_meal_') ||
    id.startsWith('seed_') ||
    id.startsWith('test_')
  );
}

export function isAiMealTestDataClearedForUser(userId?: string | null): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(AI_MEAL_TEST_DATA_CLEARED_MAP_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, boolean>;
    const key = normalizeUserStorageKey(userId);
    if (key in map) {
      return Boolean(map[key]);
    }
    return Boolean(map['__default_client__']);
  } catch {
    return false;
  }
}

function setAiMealTestDataClearedForUser(userId: string | null | undefined, cleared: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(AI_MEAL_TEST_DATA_CLEARED_MAP_KEY);
    const map: Record<string, boolean> = raw ? JSON.parse(raw) : {};
    const key = normalizeUserStorageKey(userId);
    map[key] = cleared;
    if (key !== '__default_client__') {
      // Keep default guest/fallback synced with active signed-in client action
      map['__default_client__'] = cleared;
    }
    localStorage.setItem(AI_MEAL_TEST_DATA_CLEARED_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getDeletedTestAiMealIdsForUser(userId?: string | null): Set<string> {
  if (typeof window === 'undefined') return new Set<string>();
  try {
    const raw = localStorage.getItem(AI_MEAL_DELETED_SEED_IDS_BY_USER_KEY);
    if (!raw) return new Set<string>();
    const map = JSON.parse(raw) as Record<string, string[]>;
    const key = normalizeUserStorageKey(userId);
    const list = map[key] || map['__default_client__'] || [];
    return new Set<string>(Array.isArray(list) ? list : []);
  } catch {
    return new Set<string>();
  }
}

export function recordDeletedTestAiMealIdForUser(
  entryId: string,
  userId?: string | null
): void {
  if (typeof window === 'undefined' || !entryId) return;
  try {
    const raw = localStorage.getItem(AI_MEAL_DELETED_SEED_IDS_BY_USER_KEY);
    const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    const key = normalizeUserStorageKey(userId);
    const existing = new Set<string>(Array.isArray(map[key]) ? map[key] : []);
    existing.add(entryId);
    const updated = Array.from(existing);
    map[key] = updated;
    if (key !== '__default_client__') {
      map['__default_client__'] = updated;
    }
    localStorage.setItem(AI_MEAL_DELETED_SEED_IDS_BY_USER_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function clearDeletedTestAiMealIdsForUser(userId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(AI_MEAL_DELETED_SEED_IDS_BY_USER_KEY);
    const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    const key = normalizeUserStorageKey(userId);
    delete map[key];
    delete map['__default_client__'];
    localStorage.setItem(AI_MEAL_DELETED_SEED_IDS_BY_USER_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function hasRestorableAiMealTestDataForUser(userId?: string | null): boolean {
  if (typeof window === 'undefined') return false;
  if (!isAiMealTestDataClearedForUser(userId)) return false;
  try {
    const raw = localStorage.getItem(AI_MEAL_CLEARED_BACKUP_BY_USER_KEY);
    if (!raw) return true;
    const map = JSON.parse(raw) as Record<string, { expiresAtMs: number }>;
    const key = normalizeUserStorageKey(userId);
    const entry = map[key] || map['__default_client__'];
    if (!entry) return true;
    return Date.now() < entry.expiresAtMs;
  } catch {
    return true;
  }
}

export function clearTestAiMealDataForUser(userId?: string | null): {
  removedCount: number;
  remainingCustomMeals: RecordedAiMealEntry[];
} {
  if (typeof window === 'undefined') {
    return { removedCount: 0, remainingCustomMeals: [] };
  }

  let customMeals: RecordedAiMealEntry[] = [];
  let removedCount = 0;

  try {
    const raw = localStorage.getItem(AI_MEAL_ENTRIES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const allEntries = parsed as RecordedAiMealEntry[];
        const testEntries = allEntries.filter((e) => isTestAiMealEntry(e));
        removedCount = testEntries.length;
        customMeals = allEntries.filter((e) => !isTestAiMealEntry(e));
      }
    }
    if (removedCount === 0 && !isAiMealTestDataClearedForUser(userId)) {
      removedCount = buildRegistered28DayTestMeals().length;
    }

    localStorage.setItem(AI_MEAL_ENTRIES_STORAGE_KEY, JSON.stringify(customMeals));

    const backupRaw = localStorage.getItem(AI_MEAL_CLEARED_BACKUP_BY_USER_KEY);
    const backupMap: Record<string, { clearedAtMs: number; expiresAtMs: number }> = backupRaw
      ? JSON.parse(backupRaw)
      : {};
    const nowMs = Date.now();
    const key = normalizeUserStorageKey(userId);
    backupMap[key] = { clearedAtMs: nowMs, expiresAtMs: nowMs + SEVEN_DAYS_BACKUP_MS };
    backupMap['__default_client__'] = {
      clearedAtMs: nowMs,
      expiresAtMs: nowMs + SEVEN_DAYS_BACKUP_MS,
    };
    localStorage.setItem(AI_MEAL_CLEARED_BACKUP_BY_USER_KEY, JSON.stringify(backupMap));
  } catch {
    // ignore storage errors
  }

  setAiMealTestDataClearedForUser(userId, true);
  notifyClientAiMealsUpdated();

  return { removedCount, remainingCustomMeals: customMeals };
}

export function resetAllUserFitnessTrackerDataToBlank(userId?: string | null): void {
  if (typeof window === 'undefined') return;

  // 0. Mark global cleared flag immediately so all listeners read the blank cleared state
  try {
    localStorage.setItem(TEST_DATA_CLEARED_STORAGE_KEY, '1');
  } catch {
    // ignore storage errors
  }

  // 1. Mark AI meal test data cleared and remove ALL stored AI meal entries (test + previously recorded meals)
  clearTestAiMealDataForUser(userId);
  try {
    localStorage.setItem(AI_MEAL_ENTRIES_STORAGE_KEY, JSON.stringify([]));
    localStorage.removeItem(LEGACY_AI_MEAL_ENTRIES_STORAGE_KEY);
    localStorage.removeItem('collett_ai_photo_meal_logs_v3');
    localStorage.removeItem('collett_ai_longitudinal_assessment_v1');
    localStorage.removeItem(LAST_PRO_LOGGED_MEAL_META_KEY);

    // Reset persisted AI Meal Scanner upload counter to 0 for this user and default keys
    const rawUploadCounts = localStorage.getItem(AI_MEAL_UPLOAD_COUNT_BY_USER_KEY);
    if (rawUploadCounts) {
      const parsedCounts = JSON.parse(rawUploadCounts) as Record<string, number>;
      const normKey = normalizeUserStorageKey(userId);
      parsedCounts[normKey] = 0;
      parsedCounts['__default_client__'] = 0;
      localStorage.setItem(AI_MEAL_UPLOAD_COUNT_BY_USER_KEY, JSON.stringify(parsedCounts));
    }
  } catch {
    // ignore storage errors
  }

  // 2. Remove all macro targets, goal assumptions, workout templates, bike defaults, and AI Meal Tracker Pro states
  const keysToRemove = [
    HUB_MACRO_TARGETS_STORAGE_KEY,
    'collett_hub_macro_targets_v1',
    'collett_ft2_macro_targets_completed_v1',
    MEAL_AI_TARGETS_STORAGE_KEY,
    SELECTED_WORKOUT_GOAL_STORAGE_KEY,
    CLIENT_GOAL_MACRO_PROFILE_STORAGE_KEY,
    'collett_workout_templates_v1',
    'collett_ft2_completed_workout_days_v1',
    'collett_client_added_exercises_v1',
    'collett_default_bike_profile_v1',
    LAST_UPLOADED_PLATE_WORKBENCH_STORAGE_KEY,
  ];
  for (const k of keysToRemove) {
    try {
      localStorage.removeItem(k);
    } catch {
      // ignore storage errors
    }
  }

  // Remove any per-user AI Meal Tracker Pro cached states, saved recipes, and shopping checkboxes
  try {
    const dynamicKeysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (
        key &&
        (key.startsWith('jsc_ai_meal_tracker_pro_state_v1') ||
          key.startsWith('jsc_ai_meal_tracker_pro_saved_recipes_v1') ||
          key.startsWith('jsc_ai_meal_tracker_pro_checked_items_v1'))
      ) {
        dynamicKeysToRemove.push(key);
      }
    }
    dynamicKeysToRemove.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore
      }
    });
  } catch {
    // ignore storage errors
  }

  // 3. Explicitly mark 7-Day Weekly Schedule as blank so default studio schedule is NOT re-seeded
  try {
    localStorage.setItem(
      'collett_ft2_weekly_workout_schedule_v1',
      JSON.stringify({
        isClearedBlank: true,
        recurringByDayIndex: {},
        dateOverrides: {},
      })
    );
  } catch {
    // ignore storage errors
  }

  // 4. Reset questionnaire completion flags for this user so the Questionnaire prompt activates
  try {
    const rawQ = localStorage.getItem(USER_QUESTIONNAIRE_COMPLETED_STORAGE_KEY);
    const parsedQ: StoredQuestionnaireCompletionMap = rawQ ? JSON.parse(rawQ) || {} : {};
    const nextByUser: Record<string, StoredQuestionnaireCompletionEntry> = {
      ...(parsedQ.byUserId || {}),
    };
    if (userId && userId.trim()) {
      delete nextByUser[userId.trim()];
    }
    delete nextByUser['visitor_default'];
    delete nextByUser['collett_free_user_uid'];
    delete nextByUser['collett_personal_user'];
    delete nextByUser['client_personal_log'];
    localStorage.setItem(
      USER_QUESTIONNAIRE_COMPLETED_STORAGE_KEY,
      JSON.stringify({
        completedGlobal: false,
        byUserId: nextByUser,
      })
    );
  } catch {
    // ignore storage errors
  }

  // 5. Clear comprehensive client profile entries so Your Profile & Weekly Statistics reset to 0 / Unknown
  const profileStoreKeys = [
    'collett_client_comprehensive_profiles_v1',
    'collett_comprehensive_client_profiles_v1',
  ];
  for (const storeKey of profileStoreKeys) {
    try {
      const rawProfiles = localStorage.getItem(storeKey);
      if (!rawProfiles) continue;
      const parsed = JSON.parse(rawProfiles);
      if (parsed && typeof parsed === 'object') {
        if (userId && userId.trim()) {
          delete parsed[userId.trim()];
        }
        delete parsed['collett_free_user_uid'];
        delete parsed['collett_personal_user'];
        delete parsed['client_personal_log'];
        delete parsed['visitor_default'];
        Object.keys(parsed).forEach((k) => {
          if (k.startsWith('user_demo_')) {
            delete parsed[k];
          }
        });
        localStorage.setItem(storeKey, JSON.stringify(parsed));
      }
    } catch {
      // ignore storage errors
    }
  }

  // 6. Broadcast sync events across Fitness Tracker, AI Meal Scanner, Meal Planner Pro, Routine Planner, and Your Profile
  try {
    notifyClientAiMealsUpdated();
    window.dispatchEvent(new CustomEvent(ALL_TEST_DATA_CLEARED_EVENT, { detail: { userId } }));
    window.dispatchEvent(new CustomEvent(USER_QUESTIONNAIRE_UPDATED_EVENT));
    window.dispatchEvent(new CustomEvent('collett-macro-targets-updated'));
    window.dispatchEvent(new CustomEvent('collett-goal-macro-profile-updated'));
    window.dispatchEvent(new CustomEvent('collett-ft2-weekly-schedule-updated'));
    window.dispatchEvent(new CustomEvent('collett-ft2-completed-days-updated'));
    window.dispatchEvent(new CustomEvent('jsc-weekly-statistics-updated'));
    window.dispatchEvent(new CustomEvent('collett-workout-templates-updated'));
    window.dispatchEvent(new CustomEvent('collett-goal-schedule-updated'));
    window.dispatchEvent(new CustomEvent('collett-routine-exercises-updated'));
  } catch {
    // ignore event errors
  }
}

export function applyPersonalizedFt2WeeklyScheduleFromQuestionnaire(params: {
  workoutGoalType: PrimaryGoalType;
  weeklySessionsCount: number;
}): void {
  if (typeof window === 'undefined') return;
  const sessions = Math.max(2, Math.min(6, Math.round(params.weeklySessionsCount || 3)));
  const goalLabels: Record<PrimaryGoalType, { a: string; b: string; c: string; d: string; e: string }> = {
    lose_weight: {
      a: 'Full-Body Metabolic Strength',
      b: 'Zone 2 Conditioning & Core',
      c: 'Lower Body & Fat-Burn Circuit',
      d: 'Upper Body Strength & Intervals',
      e: 'Active Cardio & Mobility',
    },
    build_muscle: {
      a: 'Upper Body Hypertrophy',
      b: 'Lower Body Strength (Squat & Hinge)',
      c: 'Push & Shoulders Hypertrophy',
      d: 'Pull, Back & Posterior Chain',
      e: 'Full-Body Accessories & Core',
    },
    athletic_endurance: {
      a: 'Tempo Run & Aerobic Capacity',
      b: 'Strength for Runners & Cyclists',
      c: 'Intervals / Threshold Conditioning',
      d: 'Mobility, Core & Posterior Chain',
      e: 'Long Zone 2 Endurance Session',
    },
    body_recomp: {
      a: 'Full-Body Strength & Recomposition',
      b: 'Zone 2 Conditioning & Mobility',
      c: 'Upper Body Strength & Core Balance',
      d: 'Lower Body Power & Posterior Chain',
      e: 'Active Recovery & Metabolic Conditioning',
    },
  };
  const plan = goalLabels[params.workoutGoalType] || goalLabels.body_recomp;
  const trainingDayOrder =
    sessions === 2
      ? [0, 3]
      : sessions === 3
        ? [0, 2, 4]
        : sessions === 4
          ? [0, 1, 3, 4]
          : sessions === 5
            ? [0, 1, 2, 4, 5]
            : [0, 1, 2, 3, 4, 5];
  const titles = [plan.a, plan.b, plan.c, plan.d, plan.e, plan.a];
  const recurringByDayIndex: Record<
    number,
    { title: string; timeSlot: string; focusTag: string; isRestDay: boolean }
  > = {};

  for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
    const slotPos = trainingDayOrder.indexOf(dayIdx);
    if (slotPos >= 0) {
      recurringByDayIndex[dayIdx] = {
        title: titles[slotPos % titles.length],
        timeSlot: '07:00',
        focusTag: 'Questionnaire Plan',
        isRestDay: false,
      };
    } else {
      recurringByDayIndex[dayIdx] = {
        title: 'Rest & Recovery Day',
        timeSlot: 'All Day',
        focusTag: 'Rest Day',
        isRestDay: true,
      };
    }
  }

  try {
    localStorage.setItem(
      'collett_ft2_weekly_workout_schedule_v1',
      JSON.stringify({
        isClearedBlank: false,
        recurringByDayIndex,
        dateOverrides: {},
      })
    );
    window.dispatchEvent(new CustomEvent('collett-ft2-weekly-schedule-updated'));
  } catch {
    // ignore storage errors
  }
}

export function reinstateTestAiMealDataForUser(userId?: string | null): RecordedAiMealEntry[] {
  const freshSeeds = buildRegistered28DayTestMeals();
  if (typeof window === 'undefined') {
    return freshSeeds;
  }

  setAiMealTestDataClearedForUser(userId, false);
  clearDeletedTestAiMealIdsForUser(userId);

  let customMeals: RecordedAiMealEntry[] = [];
  try {
    const raw = localStorage.getItem(AI_MEAL_ENTRIES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        customMeals = (parsed as RecordedAiMealEntry[]).filter((e) => !isTestAiMealEntry(e));
      }
    }
    const merged = [...customMeals, ...freshSeeds];
    localStorage.setItem(AI_MEAL_ENTRIES_STORAGE_KEY, JSON.stringify(merged));
    notifyClientAiMealsUpdated();
    return merged;
  } catch {
    notifyClientAiMealsUpdated();
    return freshSeeds;
  }
}

/**
 * Ensures a newly registered user immediately starts with all current 28-day test meal data
 * visible (alongside any custom meals they tested before registering), ready to inspect or delete,
 * and resets per-user onboarding flags so Sample Test Data Preview shows until they complete the questionnaire or run the AI Meal Planner.
 */
export function activateFreshTestDataForNewlyRegisteredUser(userId?: string | null): void {
  reinstateTestAiMealDataForUser(userId);
  if (typeof window !== 'undefined' && userId) {
    try {
      const rawQ = window.localStorage.getItem(USER_QUESTIONNAIRE_COMPLETED_STORAGE_KEY);
      if (rawQ) {
        const parsedQ = JSON.parse(rawQ) as StoredQuestionnaireCompletionMap;
        if (parsedQ?.byUserId && parsedQ.byUserId[userId]) {
          delete parsedQ.byUserId[userId];
          window.localStorage.setItem(
            USER_QUESTIONNAIRE_COMPLETED_STORAGE_KEY,
            JSON.stringify(parsedQ)
          );
        }
      }
      const rawPlanner = window.localStorage.getItem(USER_AI_MEAL_PLANNER_RAN_STORAGE_KEY);
      if (rawPlanner) {
        const parsedPlanner = JSON.parse(rawPlanner) as Record<string, string>;
        if (parsedPlanner && parsedPlanner[userId]) {
          delete parsedPlanner[userId];
          window.localStorage.setItem(
            USER_AI_MEAL_PLANNER_RAN_STORAGE_KEY,
            JSON.stringify(parsedPlanner)
          );
        }
      }
    } catch {
      // ignore storage errors
    }
  }
}

export function getPersistedUserMealUploadCount(userId?: string | null): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(AI_MEAL_UPLOAD_COUNT_BY_USER_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    const key = normalizeUserStorageKey(userId);
    return Math.max(Number(map[key]) || 0, Number(map['__default_client__']) || 0);
  } catch {
    return 0;
  }
}

export function incrementPersistedUserMealUploadCount(userId?: string | null): number {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = localStorage.getItem(AI_MEAL_UPLOAD_COUNT_BY_USER_KEY);
    const map: Record<string, number> = raw ? JSON.parse(raw) : {};
    const key = normalizeUserStorageKey(userId);
    const currentMax = Math.max(Number(map[key]) || 0, Number(map['__default_client__']) || 0);
    const nextVal = currentMax + 1;
    map[key] = nextVal;
    map['__default_client__'] = nextVal;
    localStorage.setItem(AI_MEAL_UPLOAD_COUNT_BY_USER_KEY, JSON.stringify(map));
    return nextVal;
  } catch {
    return 1;
  }
}

function doesAiMealBelongToClient(
  entry: Partial<RecordedAiMealEntry>,
  clientUserId?: string | null,
  clientName?: string
): boolean {
  const ownerId = entry.recordedByUserId;
  if (!ownerId || ownerId === 'client_personal_log') {
    return true;
  }
  if (clientUserId && ownerId === clientUserId) {
    return true;
  }
  if (
    clientName &&
    entry.recordedByUserName &&
    entry.recordedByUserName.trim().toLowerCase() === clientName.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

/**
 * Loads individual AI Meal Scanner uploads scoped to the active client.
 * Respects per-user deleted/cleared test data flags and upgrades stale seed sets to v3 healthy meals.
 */
export function loadClientUploadedAiMeals(params?: {
  clientUserId?: string | null;
  clientName?: string;
  includeSeededForRegistered?: boolean;
}): RecordedAiMealEntry[] {
  const {
    clientUserId = null,
    clientName,
    includeSeededForRegistered = false,
  } = params || {};

  const clearedForClient = isAiMealTestDataClearedForUser(clientUserId);
  const deletedSeedIds = getDeletedTestAiMealIdsForUser(clientUserId);

  try {
    const raw =
      typeof window !== 'undefined'
        ? localStorage.getItem(AI_MEAL_ENTRIES_STORAGE_KEY) ||
          localStorage.getItem(LEGACY_AI_MEAL_ENTRIES_STORAGE_KEY)
        : null;

    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const validEntries = (parsed as RecordedAiMealEntry[]).filter(
          (entry) =>
            Boolean(entry && entry.dateIso && entry.totals) &&
            !isDefaultPepperoniPizzaRecord(entry) &&
            doesAiMealBelongToClient(entry, clientUserId, clientName) &&
            !(clearedForClient && isTestAiMealEntry(entry)) &&
            !deletedSeedIds.has(entry.id)
        );

        const hasV3Seeds = validEntries.some((e) => String(e.id || '').startsWith('seed28_v3_'));
        if (!clearedForClient && includeSeededForRegistered && !hasV3Seeds) {
          const customMeals = validEntries.filter((e) => !isTestAiMealEntry(e));
          const freshSeeds = buildRegistered28DayTestMeals().filter(
            (e) => !deletedSeedIds.has(e.id) && !isDefaultPepperoniPizzaRecord(e)
          );
          return [...customMeals, ...freshSeeds];
        }

        if (validEntries.length > 0 || clearedForClient) {
          return validEntries;
        }
      }
    }

    if (includeSeededForRegistered && !clearedForClient) {
      return buildRegistered28DayTestMeals().filter(
        (e) => !deletedSeedIds.has(e.id) && !isDefaultPepperoniPizzaRecord(e)
      );
    }
    return [];
  } catch {
    return includeSeededForRegistered && !clearedForClient
      ? buildRegistered28DayTestMeals().filter(
          (e) => !deletedSeedIds.has(e.id) && !isDefaultPepperoniPizzaRecord(e)
        )
      : [];
  }
}

/**
 * Converts a client's individual AI Meal Scanner uploads into MealScheduleEntry records
 * and merges them cleanly with Firestore/App mealSchedules without duplicating entries.
 */
export function getSyncedAiMealSchedulesForClient(params: {
  existingSchedules: MealScheduleEntry[];
  clientUserId?: string | null;
  clientName?: string;
  teamName?: TeamSquadName;
  includeSeededForRegistered?: boolean;
}): MealScheduleEntry[] {
  const {
    existingSchedules,
    clientUserId = null,
    clientName = 'Club Member',
    teamName = 'Fat-Loss & Macro Titans',
    includeSeededForRegistered = false,
  } = params;

  const clientAiUploads = loadClientUploadedAiMeals({
    clientUserId,
    clientName,
    includeSeededForRegistered,
  });

  const sanitizedExistingSchedules = existingSchedules.filter(
    (sched) => !isDefaultPepperoniPizzaRecord(sched)
  );

  if (clientAiUploads.length === 0) {
    return sanitizedExistingSchedules;
  }

  const byId = new Map<string, MealScheduleEntry>();
  const existingSignatureToId = new Map<string, string>();

  sanitizedExistingSchedules.forEach((sched) => {
    byId.set(sched.id, sched);
    const sig = `${sched.dateIso}__${sched.mealSlot}__${(sched.scheduleTitle || '').trim().toLowerCase()}`;
    existingSignatureToId.set(sig, sched.id);
  });

  clientAiUploads.forEach((upload) => {
    const cleanTitle = (upload.mealTitle || 'Photographed Meal').slice(0, 135);
    const sig = `${upload.dateIso}__${upload.mealSlot}__${cleanTitle.trim().toLowerCase()}`;
    const matchedExistingId = byId.has(upload.id)
      ? upload.id
      : existingSignatureToId.get(sig);

    const ingredientsCompact = Array.isArray(upload.ingredients)
      ? upload.ingredients
          .map((i) => `${i.name} (${i.weightGrams}g: ${i.caloriesKcal}kcal)`)
          .join(', ')
      : '';

    const assumptionSnippet = upload.assumptionSummary
      ? `AI Assumption: ${upload.assumptionSummary} · `
      : '';

    const itemsSummary = `[AI ${
      upload.isSnack || upload.mealSlot === 'Snack' ? 'Snack' : 'Meal'
    } Upload${upload.userCorrected ? ' · User Corrected' : ''}] ${assumptionSnippet}Sugars: ${
      upload.totals.sugarGrams
    }g | Salt: ${upload.totals.saltGrams}g | Sat Fat: ${
      upload.totals.satFatGrams
    }g — Ingredients: ${ingredientsCompact}`.slice(0, 495);

    const converted: MealScheduleEntry = {
      id: matchedExistingId || upload.id,
      userId: upload.recordedByUserId || clientUserId || 'client_personal_log',
      userName: upload.recordedByUserName || clientName || 'Club Member',
      teamName: upload.teamName || teamName,
      dateIso: upload.dateIso,
      mealSlot: upload.mealSlot,
      scheduleTitle: cleanTitle,
      itemsSummary,
      caloriesKcal: Math.min(10000, Math.max(0, Math.round(Number(upload.totals.caloriesKcal) || 0))),
      proteinGrams: Math.min(600, Math.max(0, Math.round(Number(upload.totals.proteinGrams) || 0))),
      carbsGrams: Math.min(1200, Math.max(0, Math.round(Number(upload.totals.carbsGrams) || 0))),
      fatGrams: Math.min(500, Math.max(0, Math.round(Number(upload.totals.fatGrams) || 0))),
      fibreGrams: Math.min(200, Math.max(0, Math.round(Number(upload.totals.fibreGrams) || 0))),
      waterLitres: 3,
      sharedWithTeam: Boolean(upload.sharedWithTeam),
      visibility: 'community',
      sharedWithMemberIds: upload.sharedWithMemberIds || [],
      sharedWithMemberNames: upload.sharedWithMemberNames || [],
      sugarGrams: Number(upload.totals.sugarGrams) || 0,
      saltGrams: Number(upload.totals.saltGrams) || 0,
      photoDataUrl: upload.photoDataUrl,
    };

    if (matchedExistingId) {
      const prev = byId.get(matchedExistingId)!;
      byId.set(matchedExistingId, {
        ...prev,
        ...converted,
        id: matchedExistingId,
        createdAt: prev.createdAt,
      });
    } else {
      byId.set(converted.id, converted);
      existingSignatureToId.set(sig, converted.id);
    }
  });

  return Array.from(byId.values()).sort((a, b) => b.dateIso.localeCompare(a.dateIso));
}

/**
 * Synthesizes client-specific Fitness Hub nutritional & coaching assumptions
 * directly from that client's individual meal & snack uploads.
 */
export function buildClientMealUploadAssumptionsSummary(params: {
  selectedDateIso: string;
  mealSchedules: MealScheduleEntry[];
  clientUserId?: string | null;
  clientName?: string;
  includeSeededForRegistered?: boolean;
  targetCaloriesKcal: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
}): ClientHubMealAssumptionsSummary {
  const {
    selectedDateIso,
    mealSchedules,
    clientUserId = null,
    clientName = 'Club Member',
    includeSeededForRegistered = false,
    targetCaloriesKcal,
    targetProteinGrams,
  } = params;

  const aiUploads = loadClientUploadedAiMeals({
    clientUserId,
    clientName,
    includeSeededForRegistered,
  });

  const selectedMs = new Date(`${selectedDateIso}T12:00:00`).getTime();
  const sevenDaysAgoMs = selectedMs - 6 * 86400000;

  const uploadsLast7Days = aiUploads.filter((entry) => {
    const ms = new Date(`${entry.dateIso}T12:00:00`).getTime();
    return !Number.isNaN(ms) && ms >= sevenDaysAgoMs && ms <= selectedMs;
  });

  const directDateAiUploads: ClientUploadedMealAssumptionItem[] = aiUploads
    .filter((entry) => entry.dateIso === selectedDateIso)
    .map((entry) => ({
      id: entry.id,
      dateIso: entry.dateIso,
      timeLabel: entry.timeLabel || '12:30',
      mealSlot: entry.mealSlot,
      mealTitle: entry.mealTitle,
      photoDataUrl: entry.photoDataUrl,
      caloriesKcal: Math.round(Number(entry.totals.caloriesKcal) || 0),
      proteinGrams: Math.round(Number(entry.totals.proteinGrams) || 0),
      carbsGrams: Math.round(Number(entry.totals.carbsGrams) || 0),
      fatGrams: Math.round(Number(entry.totals.fatGrams) || 0),
      sugarGrams: Number((Number(entry.totals.sugarGrams) || 0).toFixed(1)),
      saltGrams: Number((Number(entry.totals.saltGrams) || 0).toFixed(2)),
      satFatGrams: Number((Number(entry.totals.satFatGrams) || 0).toFixed(1)),
      fibreGrams: Number((Number(entry.totals.fibreGrams) || 0).toFixed(1)),
      assumptionSummary:
        entry.assumptionSummary ||
        `AI assumed standard UK portion weights (${entry.estimatedPortionGrams || 380}g) across ${entry.ingredients?.length || 0} ingredients.`,
      keyAssumptionsList: Array.isArray(entry.keyAssumptionsList) ? entry.keyAssumptionsList : [],
      coachingAssessment: entry.coachingAssessment || '',
      suggestedSwapOrTweak: entry.suggestedSwapOrTweak || '',
      userCorrected: Boolean(entry.userCorrected),
      isSnack: Boolean(entry.isSnack || entry.mealSlot === 'Snack'),
    }));

  // Also include any Hub-only schedule entries for selectedDateIso not already in directDateAiUploads
  const activeUid = clientUserId || 'client_personal_log';
  const scheduleExtrasForDate: ClientUploadedMealAssumptionItem[] = mealSchedules
    .filter(
      (m) =>
        m.dateIso === selectedDateIso &&
        (m.userId === activeUid || m.userId === 'client_personal_log') &&
        !directDateAiUploads.some(
          (u) =>
            u.id === m.id ||
            u.mealTitle.trim().toLowerCase() === (m.scheduleTitle || '').trim().toLowerCase()
        )
    )
    .map((m) => ({
      id: m.id,
      dateIso: m.dateIso,
      timeLabel: 'Logged',
      mealSlot: m.mealSlot,
      mealTitle: m.scheduleTitle || 'Logged Meal',
      photoDataUrl: m.photoDataUrl,
      caloriesKcal: Math.round(Number(m.caloriesKcal) || 0),
      proteinGrams: Math.round(Number(m.proteinGrams) || 0),
      carbsGrams: Math.round(Number(m.carbsGrams) || 0),
      fatGrams: Math.round(Number(m.fatGrams) || 0),
      sugarGrams: Number((Number(m.sugarGrams) || 0).toFixed(1)),
      saltGrams: Number((Number(m.saltGrams) || 0).toFixed(2)),
      satFatGrams: 0,
      fibreGrams: Number((Number(m.fibreGrams) || 0).toFixed(1)),
      assumptionSummary:
        m.itemsSummary || 'Assumed standard macro density from client Fitness Hub meal entry.',
      keyAssumptionsList: [],
      coachingAssessment: '',
      suggestedSwapOrTweak: '',
      userCorrected: false,
      isSnack: m.mealSlot === 'Snack',
    }));

  const uploadsForSelectedDate = [...directDateAiUploads, ...scheduleExtrasForDate];

  const totals = uploadsForSelectedDate.reduce(
    (acc, item) => {
      acc.caloriesKcal += item.caloriesKcal;
      acc.proteinGrams += item.proteinGrams;
      acc.carbsGrams += item.carbsGrams;
      acc.fatGrams += item.fatGrams;
      acc.sugarGrams += item.sugarGrams;
      acc.saltGrams += item.saltGrams;
      acc.satFatGrams += item.satFatGrams;
      acc.fibreGrams += item.fibreGrams;
      if (item.isSnack || item.mealSlot === 'Snack') {
        acc.snackCaloriesKcal += item.caloriesKcal;
        acc.snackCount += 1;
      } else {
        acc.mainMealsCount += 1;
      }
      if (item.userCorrected) {
        acc.userCorrectedCount += 1;
      }
      return acc;
    },
    {
      caloriesKcal: 0,
      proteinGrams: 0,
      carbsGrams: 0,
      fatGrams: 0,
      sugarGrams: 0,
      saltGrams: 0,
      satFatGrams: 0,
      fibreGrams: 0,
      snackCaloriesKcal: 0,
      snackCount: 0,
      mainMealsCount: 0,
      userCorrectedCount: 0,
    }
  );

  totals.sugarGrams = Number(totals.sugarGrams.toFixed(1));
  totals.saltGrams = Number(totals.saltGrams.toFixed(2));
  totals.satFatGrams = Number(totals.satFatGrams.toFixed(1));
  totals.fibreGrams = Number(totals.fibreGrams.toFixed(1));

  const derivedAssumptions: ClientHubMealAssumptionsSummary['derivedAssumptions'] = [];

  if (uploadsForSelectedDate.length === 0) {
    derivedAssumptions.push({
      id: 'no_uploads_yet',
      title: 'Awaiting Individual Meal Uploads for Selected Date',
      statusLabel: `${uploadsLast7Days.length} Uploads in Last 7 Days`,
      tone: 'amber',
      assumptionDetail: `No individual meal or snack photos are recorded for ${clientName} on ${formatDateDdMmYyyy(selectedDateIso)}. Fitness Hub targets (${targetCaloriesKcal.toLocaleString()} kcal · ${targetProteinGrams}g protein) are standing by for automatic upload syncing.`,
      hubActionText:
        'Upload a meal or snack photo in the AI Meal Scanner — its ingredient, macro, sugar, and salt assumptions sync automatically into this Fitness Hub.',
    });
  } else {
    // 1. Main Meals vs Snacks Energy & Protein Distribution Assumption
    const snackSharePct =
      totals.caloriesKcal > 0
        ? Math.round((totals.snackCaloriesKcal / totals.caloriesKcal) * 100)
        : 0;
    const calDiff = totals.caloriesKcal - targetCaloriesKcal;
    const withinCalorieBand = Math.abs(calDiff) <= 200;

    derivedAssumptions.push({
      id: 'meal_snack_split',
      title: 'Main Meals & Snack Energy Assumption',
      statusLabel: withinCalorieBand
        ? 'Aligned With Hub Target'
        : calDiff > 200
          ? `+${calDiff} kcal Above Hub Goal`
          : `${Math.abs(calDiff)} kcal Remaining`,
      tone: withinCalorieBand ? 'emerald' : calDiff > 200 ? 'rose' : 'sky',
      assumptionDetail: `Synced from ${uploadsForSelectedDate.length} individual upload${
        uploadsForSelectedDate.length === 1 ? '' : 's'
      } (${totals.mainMealsCount} main meal${totals.mainMealsCount === 1 ? '' : 's'} + ${
        totals.snackCount
      } snack${totals.snackCount === 1 ? '' : 's'}): ${totals.caloriesKcal.toLocaleString()} kcal & ${
        totals.proteinGrams
      }g protein assumed (${snackSharePct}% of calories from snacks).`,
      hubActionText:
        snackSharePct > 28
          ? `Snacks account for ${totals.snackCaloriesKcal} kcal (${snackSharePct}%) today — swap one energy-dense snack for lean protein (e.g. Greek yogurt or boiled eggs) to protect your Hub deficit.`
          : calDiff > 200
            ? `Uploaded plates exceed your Hub target by ${calDiff} kcal — trim cooking oils or cured meat/cheese portions on Dinner.`
            : `Meal-to-snack pacing supports steady blood glucose and ${totals.proteinGrams}g/${targetProteinGrams}g protein synthesis.`,
    });

    // 2. Ingredient & Portion Assumptions from Uploaded Plates
    const topIngredientInsights = uploadsForSelectedDate
      .flatMap((u) =>
        u.keyAssumptionsList.length > 0
          ? [u.keyAssumptionsList[0]]
          : u.assumptionSummary
            ? [u.assumptionSummary]
            : []
      )
      .slice(0, 3);

    derivedAssumptions.push({
      id: 'ingredient_assumptions',
      title: 'Ingredient & Portion Assumptions Synced',
      statusLabel:
        totals.userCorrectedCount > 0
          ? `${totals.userCorrectedCount}/${uploadsForSelectedDate.length} User Verified`
          : 'AI Visual Portion Model',
      tone: totals.userCorrectedCount > 0 ? 'emerald' : 'sky',
      assumptionDetail:
        topIngredientInsights.length > 0
          ? topIngredientInsights.join(' · ')
          : `AI estimated portion weights and hidden cooking fats across ${uploadsForSelectedDate
              .map((u) => u.mealTitle)
              .join(', ')}.`,
      hubActionText:
        totals.userCorrectedCount < uploadsForSelectedDate.length
          ? 'If you used 5% lean mince, light mozzarella, or dry-fried methods, open any meal in the AI Meal Scanner to refine its ingredient weights.'
          : 'All uploaded meal assumptions have been verified and locked into your Fitness Hub totals.',
    });

    // 3. Sugar & Salt Impact Assumption for Training
    const saltHigh = totals.saltGrams > 6.0;
    const sugarHigh = totals.sugarGrams > 45;

    derivedAssumptions.push({
      id: 'sugar_salt_balance',
      title: 'Sugar & Salt Impact Assumption',
      statusLabel:
        saltHigh || sugarHigh
          ? `Watch: ${totals.sugarGrams}g Sugar · ${totals.saltGrams}g Salt`
          : `${totals.sugarGrams}g Sugar · ${totals.saltGrams}g Salt`,
      tone: saltHigh || sugarHigh ? 'amber' : 'emerald',
      assumptionDetail: `Individual uploads contribute ${totals.sugarGrams}g free/natural sugars (limit 45g), ${totals.saltGrams}g salt (UK limit 6.0g), ${totals.satFatGrams}g saturated fat, and ${totals.fibreGrams}g dietary fibre.`,
      hubActionText:
        saltHigh
          ? `Assumed sodium from cured meats/sauces (${totals.saltGrams}g salt) is elevated — favour lighter seasonings or lower-salt swaps at your next meal.`
          : `Sodium (${totals.saltGrams}g) and sugar (${totals.sugarGrams}g) sit within clean athletic recovery thresholds.`,
    });

    // 4. Coaching Swap / Training Fuel Tweak from Individual Meals
    const specificTweaks = uploadsForSelectedDate
      .map((u) => u.suggestedSwapOrTweak)
      .filter((t) => Boolean(t && t.trim().length > 0));
    const proteinGap = Math.max(0, targetProteinGrams - totals.proteinGrams);

    derivedAssumptions.push({
      id: 'coaching_tweak',
      title: 'Client Fitness Hub Coaching Tweak',
      statusLabel:
        proteinGap === 0 ? 'Protein Target Hit' : `${proteinGap}g Protein Remaining`,
      tone: proteinGap === 0 ? 'emerald' : proteinGap <= 35 ? 'sky' : 'amber',
      assumptionDetail:
        specificTweaks.length > 0
          ? specificTweaks[0]
          : `Across ${uploadsForSelectedDate.length} uploaded sittings, ${clientName} has banked ${totals.proteinGrams}g protein, ${totals.carbsGrams}g carbs, and ${totals.fatGrams}g fat.`,
      hubActionText:
        proteinGap > 0
          ? `Add ~${proteinGap}g lean protein before the end of the day so your Fitness Hub workout recovery stays on track.`
          : 'Daily protein requirement is satisfied from your uploaded meals — prioritise sleep and progressive overload.',
    });
  }

  return {
    clientLabel: clientName,
    selectedDateIso,
    activeWindowLabel: formatDateDdMmYyyy(selectedDateIso),
    uploadsForSelectedDate,
    uploadsLast7DaysCount: uploadsLast7Days.length,
    selectedDateTotals: totals,
    derivedAssumptions,
  };
}

/**
 * Reads any AI Meal Scanner photo entries saved for the given date & client
 * so both MealScheduleEntry items and standalone AI Meal Photo scans are unified in assumptions.
 */
function loadStandaloneAiMealsForDate(
  selectedDateIso: string,
  clientUserId?: string | null,
  clientName?: string,
  includeSeededForRegistered?: boolean
): MealUploadSnapshotItem[] {
  const clientMeals = loadClientUploadedAiMeals({
    clientUserId,
    clientName,
    includeSeededForRegistered,
  });

  return clientMeals
    .filter((entry) => entry.dateIso === selectedDateIso && entry.totals)
    .map((entry) => ({
      id: String(entry.id || ''),
      name: String(entry.mealTitle || 'AI Photographed Meal'),
      mealSlot: entry.mealSlot,
      calories: Number(entry.totals.caloriesKcal) || 0,
      proteinGrams: Number(entry.totals.proteinGrams) || 0,
      carbsGrams: Number(entry.totals.carbsGrams) || 0,
      fatGrams: Number(entry.totals.fatGrams) || 0,
      sugarGrams: Number(entry.totals.sugarGrams) || 0,
      saltGrams: Number(entry.totals.saltGrams) || 0,
      satFatGrams: Number(entry.totals.satFatGrams) || 0,
      fibreGrams: Number(entry.totals.fibreGrams) || 0,
      assumptionSummary: entry.assumptionSummary,
      keyAssumptionsList: entry.keyAssumptionsList,
      coachingAssessment: entry.coachingAssessment,
      suggestedSwapOrTweak: entry.suggestedSwapOrTweak,
      userCorrected: Boolean(entry.userCorrected),
      isSnack: Boolean(entry.isSnack || entry.mealSlot === 'Snack'),
      hasPhoto: Boolean(entry.photoDataUrl),
      photoDataUrl: entry.photoDataUrl,
      dateIso: selectedDateIso,
    }));
}

export function evaluateGoalVsMealsAndWorkouts(params: {
  profile: ClientGoalMacroProfile | null;
  mealSchedules: MealScheduleEntry[];
  workoutLogs: WorkoutLog[];
  bookings?: Booking[];
  selectedDateIso: string;
  currentUserId?: string | null;
  clientName?: string;
  includeSeededForRegistered?: boolean;
  fallbackTargets?: {
    caloriesKcal: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
  };
}): GoalVsMealsAndWorkoutsEvaluation {
  const {
    profile,
    mealSchedules,
    workoutLogs,
    bookings = [],
    selectedDateIso,
    currentUserId = null,
    clientName,
    includeSeededForRegistered = false,
    fallbackTargets,
  } = params;

  const unifiedTargets = readUnifiedDailyMacroTargets(currentUserId);
  const hasConfiguredTargets = Boolean(
    profile || unifiedTargets.caloriesAssumed || hasUserCompletedQuestionnaire(currentUserId)
  );

  const primaryGoal: PrimaryGoalType =
    profile?.primaryGoal || unifiedTargets.selectedWorkoutGoal || 'body_recomp';
  const goalMeta = PRIMARY_GOAL_METADATA[primaryGoal];
  const goalLabel = profile?.specificGoalLabel || unifiedTargets.selectedWorkoutGoalLabel || goalMeta.label;

  const targetCaloriesKcal = hasConfiguredTargets
    ? profile?.targetCaloriesKcal || unifiedTargets.caloriesKcal || fallbackTargets?.caloriesKcal || 2200
    : 0;
  const targetProteinGrams = hasConfiguredTargets
    ? profile?.targetProteinGrams || unifiedTargets.proteinGrams || fallbackTargets?.proteinGrams || 160
    : 0;
  const targetCarbsGrams = hasConfiguredTargets
    ? profile?.targetCarbsGrams || unifiedTargets.carbsGrams || fallbackTargets?.carbsGrams || 220
    : 0;
  const targetFatGrams = hasConfiguredTargets
    ? profile?.targetFatGrams || unifiedTargets.fatGrams || fallbackTargets?.fatGrams || 70
    : 0;
  const currentWeightKg = profile?.currentWeightKg || 76;
  const weeklyWorkoutTarget = profile?.weeklyWorkoutTarget || 3;
  const maintenanceTdeeKcal = hasConfiguredTargets
    ? profile?.maintenanceTdeeKcal || targetCaloriesKcal - goalMeta.calorieDelta
    : 0;
  const burnPerSession = profile?.estimatedWorkoutBurnPerSessionKcal || 340;

  // 1. Gather Meal Uploads for selectedDateIso scoped to this client (combining mealSchedules + individual AI meal uploads without double-counting)
  const activeUid = currentUserId || 'client_personal_log';
  const clientScopedSchedules = mealSchedules.filter(
    (m) =>
      m.dateIso === selectedDateIso &&
      (!currentUserId ||
        m.userId === activeUid ||
        m.userId === 'client_personal_log' ||
        (clientName && m.userName?.toLowerCase() === clientName.toLowerCase()))
  );

  const scheduleMeals: MealUploadSnapshotItem[] = clientScopedSchedules.map((m) => ({
    id: m.id,
    name: m.scheduleTitle || m.itemsSummary || 'Logged Meal',
    mealSlot: m.mealSlot,
    calories: Number(m.caloriesKcal) || 0,
    proteinGrams: Number(m.proteinGrams) || 0,
    carbsGrams: Number(m.carbsGrams) || 0,
    fatGrams: Number(m.fatGrams) || 0,
    sugarGrams: Number(m.sugarGrams) || 0,
    saltGrams: Number(m.saltGrams) || 0,
    fibreGrams: Number(m.fibreGrams) || 0,
    hasPhoto: Boolean(m.photoDataUrl),
    photoDataUrl: m.photoDataUrl,
    dateIso: selectedDateIso,
  }));

  const standaloneAiMeals = loadStandaloneAiMealsForDate(
    selectedDateIso,
    currentUserId,
    clientName,
    includeSeededForRegistered
  );
  const combinedMeals: MealUploadSnapshotItem[] = [...scheduleMeals];
  for (const aiMeal of standaloneAiMeals) {
    const alreadyInSchedule = combinedMeals.some(
      (m) =>
        m.id === aiMeal.id ||
        m.name.toLowerCase().includes(aiMeal.name.toLowerCase()) ||
        (Math.abs(m.calories - aiMeal.calories) <= 15 &&
          Math.abs(m.proteinGrams - aiMeal.proteinGrams) <= 4)
    );
    if (!alreadyInSchedule) {
      combinedMeals.push(aiMeal);
    }
  }

  const loggedMealsCount = combinedMeals.length;
  const photoMealsCount = combinedMeals.filter((m) => m.hasPhoto).length;
  const consumedCaloriesKcal = combinedMeals.reduce((sum, m) => sum + m.calories, 0);
  const consumedProteinGrams = combinedMeals.reduce((sum, m) => sum + m.proteinGrams, 0);
  const consumedCarbsGrams = combinedMeals.reduce((sum, m) => sum + m.carbsGrams, 0);
  const consumedFatGrams = combinedMeals.reduce((sum, m) => sum + m.fatGrams, 0);

  // 2. Gather Workout Diary & Booked Sessions
  const logsToday = workoutLogs.filter((w) => w.dateIso === selectedDateIso);
  const workoutsLoggedTodayCount = logsToday.length;
  const setsCompletedToday = logsToday.reduce(
    (sum, w) => sum + (Number(w.sets) || 0),
    0
  );
  const totalVolumeKgToday = logsToday.reduce(
    (sum, w) =>
      sum +
      (Number(w.totalVolumeKg) ||
        (Number(w.sets) || 0) * (Number(w.reps) || 0) * (Number(w.weightKg) || 0)),
    0
  );

  const confirmedBookingsToday = bookings.filter(
    (b) => b.dateIso === selectedDateIso && b.status !== 'cancelled'
  );
  const bookedSessionsTodayCount = confirmedBookingsToday.length;

  // Calculate 7-day rolling workout adherence
  const selectedMs = new Date(`${selectedDateIso}T12:00:00`).getTime();
  const sevenDaysAgoMs = selectedMs - 6 * 86400000;
  const sevenDaysAheadMs = selectedMs + 7 * 86400000;

  const uniqueWorkoutDatesLast7 = new Set<string>();
  workoutLogs.forEach((w) => {
    const ms = new Date(`${w.dateIso}T12:00:00`).getTime();
    if (ms >= sevenDaysAgoMs && ms <= selectedMs) {
      uniqueWorkoutDatesLast7.add(w.dateIso);
    }
  });
  bookings.forEach((b) => {
    if (b.status === 'cancelled') return;
    const ms = new Date(`${b.dateIso}T12:00:00`).getTime();
    if (ms >= sevenDaysAgoMs && ms <= selectedMs) {
      uniqueWorkoutDatesLast7.add(b.dateIso);
    }
  });
  const workoutsLoggedLast7Days = uniqueWorkoutDatesLast7.size;

  const bookedSessionsNext7Days = bookings.filter((b) => {
    if (b.status === 'cancelled') return false;
    const ms = new Date(`${b.dateIso}T12:00:00`).getTime();
    return ms >= selectedMs && ms <= sevenDaysAheadMs;
  }).length;

  // Estimate exercise calorie burn today from logged sets/workouts or booked session
  const activeTrainingEventsToday =
    workoutsLoggedTodayCount > 0
      ? Math.min(2, Math.max(1, Math.ceil(setsCompletedToday / 12)))
      : bookedSessionsTodayCount > 0
      ? bookedSessionsTodayCount
      : 0;

  const estimatedExerciseBurnTodayKcal =
    activeTrainingEventsToday > 0
      ? Math.round(
          burnPerSession * activeTrainingEventsToday +
            Math.min(180, Math.round(totalVolumeKgToday * 0.015))
        )
      : 0;

  const effectiveDailyCalorieTargetWithExerciseKcal =
    primaryGoal === 'lose_weight'
      ? targetCaloriesKcal + Math.round(estimatedExerciseBurnTodayKcal * 0.35)
      : targetCaloriesKcal + Math.round(estimatedExerciseBurnTodayKcal * 0.75);

  const calorieDifferenceFromTarget = consumedCaloriesKcal - targetCaloriesKcal;
  const calorieDifferenceFromTdee =
    consumedCaloriesKcal - (maintenanceTdeeKcal + estimatedExerciseBurnTodayKcal);
  const proteinDifferenceFromTarget = consumedProteinGrams - targetProteinGrams;
  const proteinPerKgActual =
    currentWeightKg > 0 ? Math.round((consumedProteinGrams / currentWeightKg) * 10) / 10 : 0;
  const proteinPerKgTarget =
    currentWeightKg > 0 ? Math.round((targetProteinGrams / currentWeightKg) * 10) / 10 : 2.0;

  // 3. Build Goal-Specific Assumptions comparing Meals + Workouts vs Calorie/Protein Goals
  const cards: GoalVsMealsAndWorkoutsEvaluation['goalAssumptionCards'] = [];

  // CARD 1: Calorie Intake vs Goal Assumption
  if (loggedMealsCount === 0) {
    cards.push({
      id: 'calories',
      category: 'calories',
      title: 'Calorie Pacing vs Goal Target',
      verdictBadge: 'No Meals Logged Yet',
      tone: 'amber',
      assumptionText: `Assuming your goal is "${goalLabel}", your daily energy target is ${targetCaloriesKcal.toLocaleString()} kcal (vs ~${maintenanceTdeeKcal.toLocaleString()} kcal maintenance). With 0 meals logged on ${formatDateDdMmYyyy(selectedDateIso)}, we cannot yet verify your energy balance.`,
      recommendationText: `Upload a meal photo or log your food entries (~${Math.round(targetCaloriesKcal / 3)} kcal per meal across 3 main sittings) to track your real-time deficit/surplus.`,
    });
  } else if (primaryGoal === 'lose_weight') {
    const inSweetSpot =
      consumedCaloriesKcal >= targetCaloriesKcal - 250 &&
      consumedCaloriesKcal <= targetCaloriesKcal + 120;
    const overTarget = consumedCaloriesKcal > targetCaloriesKcal + 120;
    const projectedWeeklyFatDeltaKg =
      Math.round(((calorieDifferenceFromTdee * 7) / 7700) * 100) / 100;
    cards.push({
      id: 'calories',
      category: 'calories',
      title: 'Fat-Loss Calorie Deficit Assumption',
      verdictBadge: inSweetSpot
        ? 'On Fat-Loss Target'
        : overTarget
        ? `+${calorieDifferenceFromTarget} kcal Over Target`
        : `${Math.abs(calorieDifferenceFromTarget)} kcal Remaining`,
      tone: inSweetSpot ? 'emerald' : overTarget ? 'rose' : 'sky',
      assumptionText: `Your ${loggedMealsCount} uploaded meal${loggedMealsCount === 1 ? '' : 's'} total ${consumedCaloriesKcal.toLocaleString()} kcal against your ${targetCaloriesKcal.toLocaleString()} kcal fat-loss target (${calorieDifferenceFromTdee <= 0 ? `${Math.abs(calorieDifferenceFromTdee)} kcal net deficit` : `+${calorieDifferenceFromTdee} kcal surplus`} including today's activity). If sustained 7 days/week, this projects ~${projectedWeeklyFatDeltaKg <= 0 ? `${Math.abs(projectedWeeklyFatDeltaKg)} kg/week fat loss` : `+${projectedWeeklyFatDeltaKg} kg/week weight gain`}.`,
      recommendationText: overTarget
        ? `Trim ~${calorieDifferenceFromTarget} kcal from refined carbs/fats or log a 35-min conditioning session to restore your planned fat-loss deficit.`
        : inSweetSpot
        ? `Energy intake is dialled right into your fat-loss zone while protecting metabolic rate.`
        : `You have ${Math.abs(calorieDifferenceFromTarget)} kcal remaining today — prioritise lean protein and fibrous veg for your next meal.`,
    });
  } else if (primaryGoal === 'build_muscle') {
    const inSurplusZone =
      consumedCaloriesKcal >= targetCaloriesKcal - 150 &&
      consumedCaloriesKcal <= targetCaloriesKcal + 250;
    const underFuelled = consumedCaloriesKcal < targetCaloriesKcal - 150;
    cards.push({
      id: 'calories',
      category: 'calories',
      title: 'Muscle Hypertrophy Surplus Assumption',
      verdictBadge: inSurplusZone
        ? 'Anabolic Surplus Hit'
        : underFuelled
        ? `${Math.abs(calorieDifferenceFromTarget)} kcal Under Surplus`
        : `+${calorieDifferenceFromTarget} kcal High Surplus`,
      tone: inSurplusZone ? 'emerald' : underFuelled ? 'amber' : 'rose',
      assumptionText: `Building lean muscle requires reaching your ${targetCaloriesKcal.toLocaleString()} kcal anabolic target${estimatedExerciseBurnTodayKcal > 0 ? ` (~${effectiveDailyCalorieTargetWithExerciseKcal.toLocaleString()} kcal factoring in today's ~${estimatedExerciseBurnTodayKcal} kcal training burn)` : ''}. Your uploaded meals provide ${consumedCaloriesKcal.toLocaleString()} kcal (${Math.round((consumedCaloriesKcal / targetCaloriesKcal) * 100)}% of target).`,
      recommendationText: underFuelled
        ? `Assuming no more meals are uploaded today, you are in a catabolic deficit (${calorieDifferenceFromTdee} kcal vs TDEE), which blunts muscle hypertrophy. Add ~${Math.abs(calorieDifferenceFromTarget)} kcal of clean carbs and protein.`
        : inSurplusZone
        ? `Calorie surplus is accurately supporting muscle protein synthesis without excess fat spillover.`
        : `Surplus is ${calorieDifferenceFromTarget} kcal above target — keep remaining intake lean so gains stay muscular.`,
    });
  } else {
    const diffAbs = Math.abs(calorieDifferenceFromTarget);
    const onPoint = diffAbs <= 200;
    cards.push({
      id: 'calories',
      category: 'calories',
      title: `${goalMeta.shortBadge} Calorie Assumption`,
      verdictBadge: onPoint
        ? 'Target Matched'
        : calorieDifferenceFromTarget < 0
        ? `${diffAbs} kcal Remaining`
        : `+${diffAbs} kcal Above Target`,
      tone: onPoint ? 'emerald' : calorieDifferenceFromTarget < 0 ? 'sky' : 'amber',
      assumptionText: `Your meal uploads total ${consumedCaloriesKcal.toLocaleString()} kcal vs your ${targetCaloriesKcal.toLocaleString()} kcal ${goalMeta.shortBadge.toLowerCase()} target (${consumedCarbsGrams}g carbs / ${consumedFatGrams}g fat). Net energy vs TDEE + training burn is ${calorieDifferenceFromTdee >= 0 ? `+${calorieDifferenceFromTdee}` : calorieDifferenceFromTdee} kcal.`,
      recommendationText:
        calorieDifferenceFromTarget < -200
          ? `Log your remaining ${Math.abs(calorieDifferenceFromTarget)} kcal around your training window to sustain performance and body recomposition.`
          : onPoint
          ? `Daily energy intake aligns closely with your recomposition and performance baseline.`
          : `Slightly above baseline calories today — channel the extra glycogen into progressive overload in your next workout.`,
    });
  }

  // CARD 2: Protein Synthesis & Meal Upload Density Assumption
  const avgProteinPerMeal =
    loggedMealsCount > 0 ? Math.round(consumedProteinGrams / loggedMealsCount) : 0;
  const proteinPct = Math.round((consumedProteinGrams / Math.max(1, targetProteinGrams)) * 100);

  if (loggedMealsCount === 0) {
    cards.push({
      id: 'protein',
      category: 'protein',
      title: 'Protein Synthesis & Tissue Protection',
      verdictBadge: `0g / ${targetProteinGrams}g Target`,
      tone: 'amber',
      assumptionText: `Your goal requires ${targetProteinGrams}g protein/day (${proteinPerKgTarget}g/kg body weight). Without meal uploads today, muscle protein synthesis (MPS) stimulation cannot be confirmed.`,
      recommendationText: `Aim for 3–4 protein feedings of ~${Math.round(targetProteinGrams / 4)}–${Math.round(targetProteinGrams / 3)}g each and photograph or log them here.`,
    });
  } else if (proteinPct >= 90) {
    cards.push({
      id: 'protein',
      category: 'protein',
      title: 'Protein Synthesis & Tissue Protection',
      verdictBadge: `${consumedProteinGrams}g / ${targetProteinGrams}g (${proteinPct}%)`,
      tone: 'emerald',
      assumptionText: `Across ${loggedMealsCount} meal${loggedMealsCount === 1 ? '' : 's'} (~${avgProteinPerMeal}g protein/meal, ${proteinPerKgActual}g/kg), you have hit the leucine & amino acid threshold required for "${goalLabel}".`,
      recommendationText:
        primaryGoal === 'lose_weight'
          ? `High protein intake (${proteinPerKgActual}g/kg) ensures weight lost comes from body fat stores rather than lean muscle tissue.`
          : `Optimal amino acid availability achieved to repair myofibrillar damage from your workout diary.`,
    });
  } else {
    const shortfall = Math.max(0, targetProteinGrams - consumedProteinGrams);
    cards.push({
      id: 'protein',
      category: 'protein',
      title: 'Protein Synthesis & Tissue Protection',
      verdictBadge: `${shortfall}g Protein Shortfall`,
      tone: proteinPct >= 60 ? 'sky' : 'rose',
      assumptionText: `Your ${loggedMealsCount} uploaded meal${loggedMealsCount === 1 ? '' : 's'} average ${avgProteinPerMeal}g protein each (${consumedProteinGrams}g total = ${proteinPerKgActual}g/kg vs ${proteinPerKgTarget}g/kg target). ${
        primaryGoal === 'build_muscle'
          ? 'Sub-target protein limits new muscle tissue accretion even if training volume is high.'
          : 'Insufficient protein during a calorie deficit increases the risk of losing lean muscle mass.'
      }`,
      recommendationText: `Add ${shortfall}g protein today (e.g. ~${Math.min(50, shortfall)}g from chicken breast, Greek yoghurt, lean steak, tofu, or a whey isolate shake).`,
    });
  }

  // CARD 3: Workout Diary & Session Bookings vs Goal Assumption
  const hasTrainedOrBookedToday = workoutsLoggedTodayCount > 0 || bookedSessionsTodayCount > 0;
  const weeklyPacingOk = workoutsLoggedLast7Days >= Math.max(1, weeklyWorkoutTarget - 1);

  if (hasTrainedOrBookedToday) {
    cards.push({
      id: 'workout_diary',
      category: 'workout_diary',
      title: 'Workout Diary & Stimulus Assumption',
      verdictBadge:
        workoutsLoggedTodayCount > 0
          ? `${workoutsLoggedTodayCount} Exercise${workoutsLoggedTodayCount === 1 ? '' : 's'} · ${setsCompletedToday} Sets`
          : `${bookedSessionsTodayCount} Booked PT Session`,
      tone: 'emerald',
      assumptionText: `${
        workoutsLoggedTodayCount > 0
          ? `You logged ${setsCompletedToday} working sets (${totalVolumeKgToday.toLocaleString()} kg total volume) burning ~${estimatedExerciseBurnTodayKcal} kcal today.`
          : `You have ${bookedSessionsTodayCount} confirmed session booked today (~${estimatedExerciseBurnTodayKcal} kcal projected expenditure).`
      } Over the last 7 days you have ${workoutsLoggedLast7Days}/${weeklyWorkoutTarget} target training days active.`,
      recommendationText:
        consumedCarbsGrams < targetCarbsGrams * 0.5
          ? `Training stimulus is locked in, but logged carbs (${consumedCarbsGrams}g/${targetCarbsGrams}g) are low — refuel glycogen post-session.`
          : `Mechanical tension and session volume directly support your "${goalLabel}" adaptations.`,
    });
  } else {
    cards.push({
      id: 'workout_diary',
      category: 'workout_diary',
      title: 'Workout Diary & Stimulus Assumption',
      verdictBadge: `${workoutsLoggedLast7Days}/${weeklyWorkoutTarget} Weekly Sessions`,
      tone: weeklyPacingOk ? 'sky' : 'amber',
      assumptionText: `No workout sets or PT sessions are recorded on ${formatDateDdMmYyyy(selectedDateIso)} (assumed active recovery day, ~0 kcal structured exercise burn). Rolling 7-day training frequency is ${workoutsLoggedLast7Days} of ${weeklyWorkoutTarget} target sessions${bookedSessionsNext7Days > 0 ? ` with ${bookedSessionsNext7Days} upcoming session${bookedSessionsNext7Days === 1 ? '' : 's'} booked` : ''}.`,
      recommendationText: weeklyPacingOk
        ? `On rest days, keep protein high (${targetProteinGrams}g) and hold calories at or slightly below ${targetCaloriesKcal.toLocaleString()} kcal.`
        : `You are ${weeklyWorkoutTarget - workoutsLoggedLast7Days} session${weeklyWorkoutTarget - workoutsLoggedLast7Days === 1 ? '' : 's'} behind your weekly target — log your exercises in the Workout Diary or book a PT slot to drive "${goalLabel}".`,
    });
  }

  // CARD 4: Combined Meal Uploads × Workout Diary Synergy Assumption
  const isTrainingDay = hasTrainedOrBookedToday;
  const proteinReady = proteinPct >= 80;
  const caloriesAligned =
    primaryGoal === 'lose_weight'
      ? consumedCaloriesKcal > 0 && consumedCaloriesKcal <= effectiveDailyCalorieTargetWithExerciseKcal + 120
      : consumedCaloriesKcal >= targetCaloriesKcal - 200;

  let synergyTone: 'emerald' | 'amber' | 'sky' | 'rose' = 'sky';
  let synergyBadge = 'In Progress';
  let synergyAssumption = '';
  let synergyRecommendation = '';

  if (loggedMealsCount === 0 && !isTrainingDay) {
    synergyTone = 'amber';
    synergyBadge = 'Awaiting Meal & Workout Logs';
    synergyAssumption = `Assuming your goal is "${goalLabel}" (${targetCaloriesKcal} kcal · ${targetProteinGrams}g P · ${targetCarbsGrams}g C · ${targetFatGrams}g F), logging both your meals and workout diary unlocks live energy-balance versus training-volume comparisons.`;
    synergyRecommendation = `Upload a meal photo or log a workout set today to see how your nutrition fuels your training volume.`;
  } else if (isTrainingDay && proteinReady && caloriesAligned) {
    synergyTone = 'emerald';
    synergyBadge = 'Peak Goal Synergy';
    synergyAssumption = `Training stimulus (~${estimatedExerciseBurnTodayKcal} kcal burned, ${setsCompletedToday} sets) is matched with ${consumedProteinGrams}g protein and ${consumedCaloriesKcal} kcal intake — creating ideal conditions for "${goalLabel}".`;
    synergyRecommendation = `Maintain consistent recovery habits and 7.5+ hours sleep to lock in supercompensation.`;
  } else if (isTrainingDay && !proteinReady) {
    synergyTone = 'rose';
    synergyBadge = 'Training Unfuelled by Protein';
    synergyAssumption = `You trained today (~${estimatedExerciseBurnTodayKcal} kcal expenditure), but your meal uploads only show ${consumedProteinGrams}g of your ${targetProteinGrams}g protein target (${proteinPct}%). Training breaks muscle down; protein is required to rebuild it stronger.`;
    synergyRecommendation = `Prioritise a post-workout meal with at least ${Math.min(50, Math.max(30, targetProteinGrams - consumedProteinGrams))}g lean protein and 40–60g carbohydrates.`;
  } else {
    synergyTone = 'sky';
    synergyBadge = isTrainingDay ? 'Training Day Fuel Check' : 'Rest Day Macro Balance';
    synergyAssumption = `Comparing your meal uploads (${consumedCaloriesKcal} kcal, ${consumedProteinGrams}g protein) against your workout diary (${workoutsLoggedTodayCount} exercises today, ${workoutsLoggedLast7Days}/${weeklyWorkoutTarget} weekly sessions): net energy balance is ${calorieDifferenceFromTdee >= 0 ? `+${calorieDifferenceFromTdee}` : calorieDifferenceFromTdee} kcal vs estimated expenditure.`;
    synergyRecommendation = `Keep logging both meals and workout sets so your calorie/protein assumptions stay calibrated to your real training output.`;
  }

  cards.push({
    id: 'synergy',
    category: 'synergy',
    title: 'Meal Uploads × Workout Diary Comparison',
    verdictBadge: synergyBadge,
    tone: synergyTone,
    assumptionText: synergyAssumption,
    recommendationText: synergyRecommendation,
  });

  let overallAlignmentStatus: GoalVsMealsAndWorkoutsEvaluation['overallAlignmentStatus'] =
    'on_track';
  let overallAlignmentHeadline = `Your meal uploads and workout diary are tracking toward "${goalLabel}".`;

  // Override headline & calorie assumption cards when user has not completed questionnaire or picked a Workout Goal yet
  if (!hasConfiguredTargets) {
    overallAlignmentStatus = 'awaiting_logs';
    overallAlignmentHeadline =
      'Daily calorie target is not assumed yet — select your Workout Goal or complete the Questionnaire to calculate your calorie and protein requirements.';
    if (cards.length > 0) {
      cards[0] = {
        id: 'calories',
        category: 'calories',
        title: 'Workout Goal & Calorie Requirement Pending',
        verdictBadge: 'Not Assumed Yet',
        tone: 'amber',
        assumptionText:
          loggedMealsCount > 0
            ? `You have ${loggedMealsCount} logged meal${loggedMealsCount === 1 ? '' : 's'} totalling ${consumedCaloriesKcal.toLocaleString()} kcal on ${formatDateDdMmYyyy(selectedDateIso)}. No daily calorie requirement is assumed until you select your Workout Goal or complete your Questionnaire.`
            : 'No daily calorie target is assumed for new visitors before completing the Questionnaire or choosing a Workout Goal.',
        recommendationText:
          'Select your Workout Goal in the AI Meal Scanner above or complete your Questionnaire to unlock personalised calorie and macro requirements.',
      };
    }
    if (cards.length > 1) {
      cards[1] = {
        id: 'protein',
        category: 'protein',
        title: 'Protein Target Pending Workout Goal',
        verdictBadge: 'Select Goal to Calculate',
        tone: 'amber',
        assumptionText: `Logged protein on ${formatDateDdMmYyyy(selectedDateIso)} is ${consumedProteinGrams}g. Once you select a Workout Goal or finish the Questionnaire, we will calculate your exact daily protein target.`,
        recommendationText:
          'Pick a Workout Goal (Lose Weight, Build Muscle, Body Recomp, or Running & Stamina) to set your calorie & protein goals.',
      };
    }
  } else if (loggedMealsCount === 0 && !hasTrainedOrBookedToday) {
    overallAlignmentStatus = 'awaiting_logs';
    overallAlignmentHeadline = `Targets set for "${goalLabel}" (${targetCaloriesKcal.toLocaleString()} kcal · ${targetProteinGrams}g Protein) — log today's meals or workout sets to compare actual vs target.`;
  } else if (proteinPct >= 85 && caloriesAligned) {
    overallAlignmentStatus = 'optimal';
    overallAlignmentHeadline = `Strong alignment with "${goalLabel}": ${consumedCaloriesKcal.toLocaleString()} kcal & ${consumedProteinGrams}g protein logged alongside ${workoutsLoggedLast7Days}/${weeklyWorkoutTarget} weekly workouts.`;
  } else if (proteinPct < 55 || (primaryGoal === 'lose_weight' && calorieDifferenceFromTarget > 300)) {
    overallAlignmentStatus = 'needs_attention';
    overallAlignmentHeadline = `Action needed for "${goalLabel}": compare your ${consumedCaloriesKcal.toLocaleString()} kcal / ${consumedProteinGrams}g protein meal uploads against your ${targetCaloriesKcal.toLocaleString()} kcal / ${targetProteinGrams}g targets below.`;
  }

  return {
    selectedDateIso,
    hasProfile: Boolean(profile),
    hasConfiguredTargets,
    goalLabel,
    primaryGoal,
    targetCaloriesKcal,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
    loggedMealsCount,
    photoMealsCount,
    consumedCaloriesKcal,
    consumedProteinGrams,
    consumedCarbsGrams,
    consumedFatGrams,
    calorieDifferenceFromTarget,
    calorieDifferenceFromTdee,
    proteinDifferenceFromTarget,
    proteinPerKgActual,
    proteinPerKgTarget,
    workoutsLoggedTodayCount,
    setsCompletedToday,
    totalVolumeKgToday,
    bookedSessionsTodayCount,
    workoutsLoggedLast7Days,
    bookedSessionsNext7Days,
    weeklyWorkoutTarget,
    estimatedExerciseBurnTodayKcal,
    effectiveDailyCalorieTargetWithExerciseKcal,
    netCalorieBalanceTodayKcal: calorieDifferenceFromTdee,
    overallAlignmentStatus,
    overallAlignmentHeadline,
    goalAssumptionCards: cards,
  };
}

export const USER_QUESTIONNAIRE_COMPLETED_STORAGE_KEY =
  'collett_user_questionnaire_completed_v1';
export const USER_QUESTIONNAIRE_UPDATED_EVENT =
  'collett-user-questionnaire-completed';

export interface StoredQuestionnaireCompletionEntry {
  completedAt: string;
  source: string;
  workoutGoalType?: PrimaryGoalType;
  workoutGoalLabel?: string;
}

interface StoredQuestionnaireCompletionMap {
  completedGlobal?: boolean;
  byUserId?: Record<string, StoredQuestionnaireCompletionEntry>;
}

export interface CompletedQuestionnaireGoalInfo {
  completed: boolean;
  source: string | null;
  completedAt: string | null;
  workoutGoalType: PrimaryGoalType | null;
  workoutGoalLabel: string | null;
}

export const USER_AI_MEAL_PLANNER_RAN_STORAGE_KEY =
  'collett_user_ran_ai_meal_planner_v1';
export const USER_AI_MEAL_PLANNER_RAN_EVENT =
  'collett-user-ran-ai-meal-planner-updated';

export function markUserRanAiMealPlanner(userId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(USER_AI_MEAL_PLANNER_RAN_STORAGE_KEY);
    const parsed: Record<string, string> = raw ? JSON.parse(raw) || {} : {};
    const nowIso = new Date().toISOString();
    const key = userId && userId.trim() ? userId.trim() : 'visitor_default';
    parsed[key] = nowIso;
    window.localStorage.setItem(
      USER_AI_MEAL_PLANNER_RAN_STORAGE_KEY,
      JSON.stringify(parsed)
    );
    window.dispatchEvent(
      new CustomEvent(USER_AI_MEAL_PLANNER_RAN_EVENT, {
        detail: { userId: key, ranAtIso: nowIso },
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function hasRegisteredUserRunAiMealPlanner(userId?: string | null): boolean {
  if (typeof window === 'undefined' || !userId) return false;
  if (
    userId === 'collett_free_user_uid' ||
    userId === 'collett_personal_user' ||
    userId === 'client_personal_log' ||
    userId === 'guest'
  ) {
    return false;
  }
  try {
    const raw = window.localStorage.getItem(USER_AI_MEAL_PLANNER_RAN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (parsed && typeof parsed === 'object' && Boolean(parsed[userId])) {
        return true;
      }
    }
    const rawProState = window.localStorage.getItem(
      `jsc_ai_meal_tracker_pro_state_v1_${userId}`
    );
    if (rawProState) {
      const parsedPro = JSON.parse(rawProState) as { generatedPlan?: unknown };
      if (parsedPro && Boolean(parsedPro.generatedPlan)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function hasRegisteredUserCompletedQuestionnaire(userId?: string | null): boolean {
  if (typeof window === 'undefined' || !userId) return false;
  if (
    userId === 'collett_free_user_uid' ||
    userId === 'collett_personal_user' ||
    userId === 'client_personal_log' ||
    userId === 'guest'
  ) {
    return false;
  }
  try {
    const raw = window.localStorage.getItem(USER_QUESTIONNAIRE_COMPLETED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredQuestionnaireCompletionMap;
      if (parsed && typeof parsed === 'object' && parsed.byUserId?.[userId]) {
        return true;
      }
    }
    const rawCompProfiles = window.localStorage.getItem(
      'collett_client_comprehensive_profiles_v1'
    );
    if (rawCompProfiles) {
      const parsedComp = JSON.parse(rawCompProfiles) as Record<
        string,
        {
          suggestedBaselineWorkout?: { exercises?: unknown[] } | null;
          amendedQuestionnaireHistory?: unknown[];
        }
      >;
      const userEntry = parsedComp?.[userId];
      if (
        userEntry &&
        (Boolean(userEntry.suggestedBaselineWorkout) ||
          (Array.isArray(userEntry.amendedQuestionnaireHistory) &&
            userEntry.amendedQuestionnaireHistory.length > 0))
      ) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function hasUserCompletedQuestionnaire(userId?: string | null): boolean {
  if (typeof window === 'undefined') return false;
  const isSpecificRealRegisteredAccount =
    Boolean(userId) &&
    userId !== 'collett_free_user_uid' &&
    userId !== 'collett_personal_user' &&
    userId !== 'client_personal_log' &&
    userId !== 'guest';

  if (isSpecificRealRegisteredAccount) {
    return hasRegisteredUserCompletedQuestionnaire(userId);
  }

  try {
    const raw = window.localStorage.getItem(USER_QUESTIONNAIRE_COMPLETED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredQuestionnaireCompletionMap;
      if (parsed && typeof parsed === 'object') {
        if (userId && parsed.byUserId && parsed.byUserId[userId]) {
          return true;
        }
        if (parsed.completedGlobal) {
          return true;
        }
      }
    }

    // Also treat completing and saving the Client Goal Macro Questionnaire as completed for visitors
    if (loadClientGoalMacroProfile() !== null) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

export function getLastCompletedQuestionnaireInfo(
  userId?: string | null
): CompletedQuestionnaireGoalInfo {
  const empty: CompletedQuestionnaireGoalInfo = {
    completed: false,
    source: null,
    completedAt: null,
    workoutGoalType: null,
    workoutGoalLabel: null,
  };
  if (typeof window === 'undefined') return empty;
  if (!hasUserCompletedQuestionnaire(userId)) return empty;

  try {
    let entry: StoredQuestionnaireCompletionEntry | undefined;
    const raw = window.localStorage.getItem(USER_QUESTIONNAIRE_COMPLETED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredQuestionnaireCompletionMap;
      if (parsed && typeof parsed === 'object' && parsed.byUserId) {
        if (userId && parsed.byUserId[userId]) {
          entry = parsed.byUserId[userId];
        } else if (parsed.byUserId.visitor_default) {
          entry = parsed.byUserId.visitor_default;
        }
      }
    }

    const savedMacroProfile = loadClientGoalMacroProfile();

    // Helper to inspect saved original discovery questionnaire
    const readSavedDiscoveryGoal = (): {
      goalType: PrimaryGoalType;
      goalLabel: string;
      submittedAtIso?: string;
    } | null => {
      try {
        const rawOrig = window.localStorage.getItem('collett_saved_original_questionnaire_v1');
        if (!rawOrig) return null;
        const parsedOrig = JSON.parse(rawOrig) as {
          selectedGoalIds?: string[];
          selectedGoalTitles?: string[];
          submittedAtIso?: string;
        };
        const firstGoalIdOrTitle =
          parsedOrig?.selectedGoalIds?.[0] || parsedOrig?.selectedGoalTitles?.[0];
        if (!firstGoalIdOrTitle) return null;
        const goalType = mapMemberGoalToPrimaryGoalType(firstGoalIdOrTitle);
        return {
          goalType,
          goalLabel: getWorkoutGoalOptionByType(goalType).label,
          submittedAtIso: parsedOrig?.submittedAtIso,
        };
      } catch {
        return null;
      }
    };

    // Helper to inspect saved comprehensive client profile questionnaire
    const readCompProfileGoal = (): {
      goalType: PrimaryGoalType;
      goalLabel: string;
    } | null => {
      if (!userId) return null;
      try {
        const rawComp = window.localStorage.getItem('collett_client_comprehensive_profiles_v1');
        if (!rawComp) return null;
        const parsedComp = JSON.parse(rawComp) as Record<
          string,
          {
            primaryGoal?: string;
            suggestedBaselineWorkout?: unknown;
            amendedQuestionnaireHistory?: unknown[];
          }
        >;
        const userComp = parsedComp?.[userId];
        if (!userComp || !userComp.primaryGoal) return null;
        const goalType = mapMemberGoalToPrimaryGoalType(userComp.primaryGoal);
        return {
          goalType,
          goalLabel: getWorkoutGoalOptionByType(goalType).label,
        };
      } catch {
        return null;
      }
    };

    // Helper to inspect saved AI Meal Planner (Pro) questionnaire
    const readProQuestionnaireGoal = (): {
      goalType: PrimaryGoalType;
      goalLabel: string;
    } | null => {
      try {
        const candidateKeys = [
          userId ? `jsc_ai_meal_tracker_pro_state_v1_${userId}` : '',
          'jsc_ai_meal_tracker_pro_state_v1_visitor_local',
        ].filter(Boolean);
        for (const k of candidateKeys) {
          const rawPro = window.localStorage.getItem(k);
          if (!rawPro) continue;
          const parsedPro = JSON.parse(rawPro) as {
            questionnaire?: { fitnessGoal?: ProFitnessGoalId };
          };
          const fg = parsedPro?.questionnaire?.fitnessGoal;
          if (fg) {
            const goalType = mapProFitnessGoalToPrimaryGoalType(fg);
            return {
              goalType,
              goalLabel: getWorkoutGoalOptionByType(goalType).label,
            };
          }
        }
        return null;
      } catch {
        return null;
      }
    };

    const discoveryGoal = readSavedDiscoveryGoal();
    const compGoal = readCompProfileGoal();
    const proGoal = readProQuestionnaireGoal();

    let resolvedSource = entry?.source || null;
    if (!resolvedSource) {
      if (discoveryGoal) {
        resolvedSource = 'goals_discovery_questionnaire';
      } else if (savedMacroProfile) {
        resolvedSource = 'macro_goal_questionnaire';
      } else if (compGoal) {
        resolvedSource = 'client_profile_questionnaire';
      } else if (proGoal) {
        resolvedSource = 'meal_tracker_pro_questionnaire';
      } else {
        resolvedSource = 'goals_discovery_questionnaire';
      }
    }

    let workoutGoalType: PrimaryGoalType | null = entry?.workoutGoalType || null;
    let workoutGoalLabel: string | null = entry?.workoutGoalLabel || null;

    if (!workoutGoalType) {
      if (resolvedSource === 'goals_discovery_questionnaire' && discoveryGoal) {
        workoutGoalType = discoveryGoal.goalType;
        workoutGoalLabel = discoveryGoal.goalLabel;
      } else if (resolvedSource === 'macro_goal_questionnaire' && savedMacroProfile) {
        workoutGoalType = savedMacroProfile.primaryGoal;
        workoutGoalLabel =
          savedMacroProfile.specificGoalLabel ||
          getWorkoutGoalOptionByType(savedMacroProfile.primaryGoal).label;
      } else if (resolvedSource === 'client_profile_questionnaire' && compGoal) {
        workoutGoalType = compGoal.goalType;
        workoutGoalLabel = compGoal.goalLabel;
      } else if (resolvedSource === 'meal_tracker_pro_questionnaire' && proGoal) {
        workoutGoalType = proGoal.goalType;
        workoutGoalLabel = proGoal.goalLabel;
      }
    }

    // Secondary fallbacks if source-specific payload wasn't found
    if (!workoutGoalType) {
      if (discoveryGoal) {
        workoutGoalType = discoveryGoal.goalType;
        workoutGoalLabel = discoveryGoal.goalLabel;
      } else if (savedMacroProfile) {
        workoutGoalType = savedMacroProfile.primaryGoal;
        workoutGoalLabel =
          savedMacroProfile.specificGoalLabel ||
          getWorkoutGoalOptionByType(savedMacroProfile.primaryGoal).label;
      } else if (compGoal) {
        workoutGoalType = compGoal.goalType;
        workoutGoalLabel = compGoal.goalLabel;
      } else if (proGoal) {
        workoutGoalType = proGoal.goalType;
        workoutGoalLabel = proGoal.goalLabel;
      } else {
        const storedGoal = readSelectedWorkoutGoal(userId);
        if (storedGoal?.goalType) {
          workoutGoalType = storedGoal.goalType;
          workoutGoalLabel =
            storedGoal.label || getWorkoutGoalOptionByType(storedGoal.goalType).label;
        }
      }
    }

    if (workoutGoalType && !workoutGoalLabel) {
      workoutGoalLabel = getWorkoutGoalOptionByType(workoutGoalType).label;
    }

    return {
      completed: true,
      source: resolvedSource,
      completedAt:
        entry?.completedAt ||
        discoveryGoal?.submittedAtIso ||
        savedMacroProfile?.updatedAt ||
        savedMacroProfile?.completedAt ||
        null,
      workoutGoalType,
      workoutGoalLabel,
    };
  } catch {
    return {
      completed: true,
      source: 'goals_discovery_questionnaire',
      completedAt: null,
      workoutGoalType: null,
      workoutGoalLabel: null,
    };
  }
}

export function markUserQuestionnaireCompleted(
  userId?: string | null,
  source: string = 'questionnaire',
  goalMeta?: {
    workoutGoalType?: PrimaryGoalType | null;
    workoutGoalLabel?: string | null;
  }
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(USER_QUESTIONNAIRE_COMPLETED_STORAGE_KEY);
    const parsed: StoredQuestionnaireCompletionMap = raw
      ? (JSON.parse(raw) as StoredQuestionnaireCompletionMap) || {}
      : {};
    const nowIso = new Date().toISOString();
    const resolvedGoalType = goalMeta?.workoutGoalType || undefined;
    const resolvedGoalLabel =
      goalMeta?.workoutGoalLabel ||
      (resolvedGoalType ? getWorkoutGoalOptionByType(resolvedGoalType).label : undefined);
    const prevVisitor = parsed.byUserId?.visitor_default;
    const prevUser = userId ? parsed.byUserId?.[userId] : undefined;
    const nextEntryForVisitor: StoredQuestionnaireCompletionEntry = {
      completedAt: nowIso,
      source,
      workoutGoalType: resolvedGoalType || prevVisitor?.workoutGoalType,
      workoutGoalLabel: resolvedGoalLabel || prevVisitor?.workoutGoalLabel,
    };
    const nextEntryForUser: StoredQuestionnaireCompletionEntry | undefined = userId
      ? {
          completedAt: nowIso,
          source,
          workoutGoalType: resolvedGoalType || prevUser?.workoutGoalType,
          workoutGoalLabel: resolvedGoalLabel || prevUser?.workoutGoalLabel,
        }
      : undefined;
    const nextMap: StoredQuestionnaireCompletionMap = {
      ...parsed,
      completedGlobal: true,
      byUserId: {
        ...(parsed.byUserId || {}),
        visitor_default: nextEntryForVisitor,
        ...(userId && nextEntryForUser ? { [userId]: nextEntryForUser } : {}),
      },
    };
    window.localStorage.setItem(
      USER_QUESTIONNAIRE_COMPLETED_STORAGE_KEY,
      JSON.stringify(nextMap)
    );
    window.dispatchEvent(
      new CustomEvent(USER_QUESTIONNAIRE_UPDATED_EVENT, {
        detail: {
          userId: userId || null,
          source,
          completedAt: nowIso,
          workoutGoalType: resolvedGoalType || null,
          workoutGoalLabel: resolvedGoalLabel || null,
        },
      })
    );
  } catch {
    // ignore storage errors
  }
}
