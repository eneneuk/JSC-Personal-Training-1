import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';
import {
  AlertTriangle,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  CreditCard,
  Edit3,
  Eye,
  Flame,
  Info,
  Lock,
  Maximize2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Scale,
  ScanBarcode,
  Share2,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Booking,
  MealScheduleEntry,
  MealSlotType,
  MemberGoal,
  MemberProfile,
  TeamSquadName,
  WorkoutLog,
} from '../types';
import {
  assumeMealSlotFromTimeLabel,
  extractMealPhotoTimestampAndSlot,
} from '../utils/mealPhotoExifTimestamp';
import {
  isValidEmailAddress,
  requestNewClientRegistrationEmail,
  UserAccessTier,
} from '../firebase';
import {
  evaluateUserFitnessTracker2Access,
  FT2_ACCESS_UPDATED_EVENT,
  saveFitnessTracker2Mode,
  submitFreeVisitor14DayAccessRequest,
} from '../utils/fitnessTracker2Access';
import {
  AUTOMATED_POPUP_CONFIG_UPDATED_EVENT,
  doesPopupMatchAudience,
  doesPopupMatchPage,
  doesPopupPassFrequencyCheck,
  loadAutomatedPopupConfig,
  recordPopupImpression,
  saveAutomatedPopupConfig,
} from '../utils/automatedPopupSettings';
import {
  getRegisteredUserCookieInfo,
  REGISTERED_COOKIE_EVENT,
  setRegisteredUserCookie,
} from '../utils/registeredUserCookie';
import { GoalMealWorkoutAssumptionsPanel } from './GoalMealWorkoutAssumptionsPanel';
import {
  MealBarcodeScannerModal,
  type ScannedBarcodeMealResult,
} from './MealBarcodeScannerModal';
import { VisitorComplimentaryTrialBanner } from './VisitorComplimentaryTrialBanner';
import {
  ALL_TEST_DATA_CLEARED_EVENT,
  applySelectedWorkoutGoalAssumedCalories,
  AI_MEALS_UPDATED_EVENT,
  clearTestAiMealDataForUser,
  CompletedQuestionnaireGoalInfo,
  computeBalancedMacrosForCalories,
  getDeletedTestAiMealIdsForUser,
  getLastCompletedQuestionnaireInfo,
  getPersistedUserMealUploadCount,
  hasRestorableAiMealTestDataForUser,
  incrementPersistedUserMealUploadCount,
  isAiMealTestDataClearedForUser,
  isDefaultPepperoniPizzaRecord,
  isGlobalTestDataClearedFlagActive,
  isTestAiMealEntry,
  LAST_PRO_LOGGED_MEAL_META_KEY,
  LAST_UPLOADED_PLATE_WORKBENCH_STORAGE_KEY,
  notifyClientAiMealsUpdated,
  purgePepperoniPizzaFromStoredAiMeals,
  PrimaryGoalType,
  readUnifiedDailyMacroTargets,
  recordDeletedTestAiMealIdForUser,
  reinstateTestAiMealDataForUser,
  resetAllUserFitnessTrackerDataToBlank,
  syncUnifiedDailyMacroTargets,
  triggerMacroGoalQuestionnaire,
  USER_QUESTIONNAIRE_UPDATED_EVENT,
  WORKOUT_GOAL_SELECTOR_OPTIONS,
} from '../utils/clientGoalMacroProfile';
import { applyGoalAssumedWorkoutScheduleToStore } from './ClientProfilePage';
import { SegmentedMealLogView } from './SegmentedMealLogView';
import { MealEntryOriginalViewModal } from './MealEntryOriginalViewModal';
import { buildRegistered28DayTestMeals } from '../data/registeredMealLogSeed28Days';
import {
  type FairUsageSnapshot,
  fetchFairUsageSnapshot,
  getClientQuotaUserKey,
} from '../utils/fairUsageClient';
import {
  loadVisitorTrialBannerConfig,
  useVisitorTrialBannerVisibility,
} from '../utils/visitorTrialBannerSettings';

export interface AssumedMealIngredient {
  id: string;
  name: string;
  assumedAmount: string;
  weightGrams: number;
  caloriesKcal: number;
  sugarGrams: number;
  saltGrams: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  satFatGrams: number;
  fibreGrams: number;
  assumptionNote: string;
  userEdited?: boolean;
}

export interface MealNutritionTotals {
  caloriesKcal: number;
  sugarGrams: number;
  saltGrams: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  satFatGrams: number;
  fibreGrams: number;
}

export interface RecordedAiMealEntry {
  id: string;
  dateIso: string;
  timeLabel: string;
  mealSlot: MealSlotType;
  mealTitle: string;
  photoDataUrl: string;
  estimatedPortionGrams: number;
  aiConfidencePercent: number;
  assumptionSummary: string;
  keyAssumptionsList: string[];
  ingredients: AssumedMealIngredient[];
  totals: MealNutritionTotals;
  coachingAssessment: string;
  suggestedSwapOrTweak: string;
  userCorrected: boolean;
  userCorrectionSummary?: string;
  recordedByUserId?: string;
  recordedByUserName?: string;
  teamName?: TeamSquadName;
  sharedWithTeam?: boolean;
  sharedWithMemberIds?: string[];
  sharedWithMemberNames?: string[];
  isSnack?: boolean;
  createdAtMs: number;
}

export type MealLogTimeframe =
  | 'today_yesterday'
  | 'last_3_days'
  | 'last_7_days'
  | 'last_14_days'
  | 'last_28_days'
  | 'all';

export type MealCategoryFilter =
  | 'all'
  | 'Breakfast'
  | 'Lunch'
  | 'Dinner'
  | 'Snack'
  | 'Mid-Morning Fuel'
  | 'Pre/Post-Workout';

export interface LongitudinalAssessmentResult {
  adherenceScore: number;
  headlineVerdict: string;
  executiveSummary: string;
  assumptionsOverTime: {
    title: string;
    patternObserved: string;
    impactOnTraining: string;
    status: 'optimal' | 'watch' | 'action_needed' | string;
  }[];
  nutrientTrendCards: {
    caloriesAssessment: string;
    sugarAssessment: string;
    saltAssessment: string;
    proteinAssessment: string;
  };
  actionableAdjustments: string[];
  fourWeekProjection: string;
  generatedAtLabel?: string;
}

interface MealPhotoAiTrackerProps {
  currentUserId?: string;
  currentUserName?: string;
  currentTeamName?: TeamSquadName;
  isSignedIn: boolean;
  currentUser?: User | null;
  userAccessTier?: UserAccessTier;
  isRecognisedByCookie?: boolean;
  recognisedUserEmail?: string;
  recognisedUserName?: string;
  clientGoal?: MemberGoal;
  members?: MemberProfile[];
  personalMealSchedules?: MealScheduleEntry[];
  workoutLogs?: WorkoutLog[];
  bookings?: Booking[];
  onDeletePersonalMealSchedule?: (mealId: string) => Promise<void>;
  onSyncMealToFirestore?: (
    entry: Omit<MealScheduleEntry, 'id' | 'createdAt'> & { id?: string }
  ) => Promise<void>;
  onShareMealWithNetwork?: (
    entry: RecordedAiMealEntry,
    recipientMembers: MemberProfile[],
    shareWithTeam: boolean
  ) => Promise<void> | void;
  onOpenIndividualClientLog?: (memberUid?: string) => void;
  onBackToHome?: () => void;
  onNavigateToFitnessHubFoodTracker?: () => void;
  onNavigateToFitnessTracker2?: () => void;
  onOpenAuthModal?: (mode: 'signin' | 'register') => void;
  onAuthSuccess?: (user: User, message: string, overrideTier?: UserAccessTier) => void;
  basicAdminPreviewMode?: boolean;
  onEnableAdminClientMode?: () => void;
  onNavigateToAdminConsole?: () => void;
  onOpenMealTrackerPro?: () => void;
  onReopenLastQuestionnaire?: (source?: string | null) => void;
  onClearAllTestData?: () => void;
}

const STORAGE_KEY_MEAL_LOGS = 'collett_ai_meal_photo_logs_v2_28d';
const LEGACY_STORAGE_KEY_MEAL_LOGS = 'collett_ai_meal_photo_logs_v1';
const STORAGE_KEY_ASSESSMENT = 'collett_ai_longitudinal_assessment_v1';

export interface DailyNutritionTargets {
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  sugarMaxGrams: number;
  saltMaxGrams: number;
  fibreMinGrams: number;
  caloriesAssumed?: boolean;
  selectedWorkoutGoal?: PrimaryGoalType | null;
  selectedWorkoutGoalLabel?: string | null;
}

const DEFAULT_DAILY_TARGETS: DailyNutritionTargets = {
  caloriesKcal: 2300,
  proteinGrams: 175,
  carbsGrams: 225,
  fatGrams: 72,
  sugarMaxGrams: 45,
  saltMaxGrams: 6.0,
  fibreMinGrams: 28,
  caloriesAssumed: true,
};

const TARGET_BAR_WIDTH_CLASSES = [
  'w-0',
  'w-[5%]',
  'w-[10%]',
  'w-[15%]',
  'w-[20%]',
  'w-[25%]',
  'w-[30%]',
  'w-[35%]',
  'w-[40%]',
  'w-[45%]',
  'w-[50%]',
  'w-[55%]',
  'w-[60%]',
  'w-[65%]',
  'w-[70%]',
  'w-[75%]',
  'w-[80%]',
  'w-[85%]',
  'w-[90%]',
  'w-[95%]',
  'w-full',
] as const;

function getTargetBarWidthClass(percent: number): string {
  const clamped = Math.min(100, Math.max(0, percent));
  const bucket = Math.min(20, Math.max(0, Math.round(clamped / 5)));
  return TARGET_BAR_WIDTH_CLASSES[bucket];
}

function getIsoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function escapeSvgXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cleanCulinaryMealTitle(raw: string): string {
  if (!raw) return '';
  return String(raw)
    .replace(/\s*\([^)]*analysis[^)]*\)/gi, '')
    .replace(/\s*\([^)]*plate[^)]*\)/gi, '')
    .replace(/\s*\([^)]*dish[^)]*\)/gi, '')
    .replace(/\s*\([^)]*bowl[^)]*\)/gi, '')
    .replace(/\s*\([^)]*feast[^)]*\)/gi, '')
    .replace(/\s*\([^)]*shake[^)]*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isDateInTimeframe(dateIso: string, timeframe: MealLogTimeframe): boolean {
  if (timeframe === 'all') return true;
  const today = getIsoDateOffset(0);
  // Always surface upcoming planned meals saved from the 7/14-Day Meal & Recipe Planner
  if (dateIso > today) return true;
  if (timeframe === 'today_yesterday') {
    return dateIso >= getIsoDateOffset(-1) && dateIso <= today;
  }
  if (timeframe === 'last_3_days') {
    return dateIso >= getIsoDateOffset(-2) && dateIso <= today;
  }
  if (timeframe === 'last_7_days') {
    return dateIso >= getIsoDateOffset(-6) && dateIso <= today;
  }
  if (timeframe === 'last_14_days') {
    return dateIso >= getIsoDateOffset(-13) && dateIso <= today;
  }
  if (timeframe === 'last_28_days') {
    return dateIso >= getIsoDateOffset(-27) && dateIso <= today;
  }
  return true;
}

function matchesMealCategoryFilter(
  entry: RecordedAiMealEntry,
  category: MealCategoryFilter
): boolean {
  if (category === 'all') return true;
  if (category === 'Snack') {
    return entry.mealSlot === 'Snack' || Boolean(entry.isSnack);
  }
  return entry.mealSlot === category;
}


function createSampleMealSvgDataUrl(
  title: string,
  subtitle: string,
  bgStart: string,
  bgEnd: string,
  accentColor: string
): string {
  const safeTitle = escapeSvgXml(title);
  const safeSubtitle = escapeSvgXml(subtitle);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgStart}" />
        <stop offset="100%" stop-color="${bgEnd}" />
      </linearGradient>
      <radialGradient id="plateGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.98" />
        <stop offset="78%" stop-color="#f1f5f9" stop-opacity="0.96" />
        <stop offset="100%" stop-color="#cbd5e1" stop-opacity="0.95" />
      </radialGradient>
    </defs>
    <rect width="640" height="420" fill="url(#bg)" rx="24" />
    <!-- Subtle linen tabletop grid lines -->
    <line x1="0" y1="84" x2="640" y2="84" stroke="#ffffff" stroke-opacity="0.05" stroke-width="1" />
    <line x1="0" y1="336" x2="640" y2="336" stroke="#ffffff" stroke-opacity="0.05" stroke-width="1" />
    <!-- Overhead ceramic dinner plate -->
    <circle cx="320" cy="212" r="142" fill="#0f172a" fill-opacity="0.45" />
    <circle cx="320" cy="206" r="136" fill="url(#plateGlow)" stroke="#e2e8f0" stroke-width="6" />
    <circle cx="320" cy="206" r="108" fill="none" stroke="#cbd5e1" stroke-width="1.5" stroke-dasharray="4 4" />
    <!-- Steamed Rice / Carb Base Mound -->
    <ellipse cx="268" cy="228" rx="56" ry="44" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2" />
    <circle cx="252" cy="218" r="3" fill="#cbd5e1" />
    <circle cx="274" cy="232" r="3" fill="#cbd5e1" />
    <circle cx="285" cy="216" r="2.5" fill="#cbd5e1" />
    <circle cx="262" cy="242" r="2.5" fill="#cbd5e1" />
    <!-- Main Protein Portion (Glazed Salmon / Sirloin / Protein Portion) -->
    <rect x="278" y="132" width="116" height="64" rx="22" transform="rotate(14 336 164)" fill="${accentColor}" stroke="#7f1d1d" stroke-opacity="0.35" stroke-width="2" />
    <line x1="295" y1="142" x2="312" y2="184" stroke="#ffffff" stroke-opacity="0.45" stroke-width="3" stroke-linecap="round" />
    <line x1="325" y1="146" x2="342" y2="188" stroke="#ffffff" stroke-opacity="0.45" stroke-width="3" stroke-linecap="round" />
    <line x1="355" y1="150" x2="372" y2="192" stroke="#ffffff" stroke-opacity="0.45" stroke-width="3" stroke-linecap="round" />
    <!-- Steamed Greens / Broccoli & Edamame Side -->
    <circle cx="372" cy="238" r="22" fill="#15803d" />
    <circle cx="352" cy="252" r="18" fill="#16a34a" />
    <circle cx="390" cy="254" r="16" fill="#22c55e" />
    <circle cx="368" cy="222" r="12" fill="#4ade80" />
    <!-- Glaze / Sauce & Sesame Seeds -->
    <circle cx="322" cy="162" r="2.5" fill="#fef08a" />
    <circle cx="338" cy="170" r="2.5" fill="#fef08a" />
    <circle cx="352" cy="164" r="2.5" fill="#fef08a" />
    <!-- Header & Footer Overlays -->
    <rect x="90" y="20" width="460" height="36" rx="18" fill="#0f172a" fill-opacity="0.72" />
    <text x="320" y="43" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="16" font-weight="700">${safeTitle}</text>
    <text x="320" y="392" text-anchor="middle" fill="#e2e8f0" font-family="monospace" font-size="12" font-weight="600">${safeSubtitle}</text>
  </svg>`;
  if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
    try {
      return `data:image/svg+xml;base64,${window.btoa(unescape(encodeURIComponent(svg)))}`;
    } catch {
      // fall through to utf8 encoded SVG
    }
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface SamplePresetMeal {
  id: string;
  label: string;
  mealSlot: MealSlotType;
  userHint: string;
  photoDataUrl: string;
  mockAnalysis: Omit<RecordedAiMealEntry, 'id' | 'dateIso' | 'timeLabel' | 'createdAtMs'>;
}

const SAMPLE_PRESET_MEALS: SamplePresetMeal[] = [
  {
    id: 'stone_baked_pizza',
    label: 'Stone-Baked Pepperoni & Mozzarella Pizza',
    mealSlot: 'Dinner',
    userHint:
      'Whole 12-inch stone-baked pizza with low-moisture mozzarella, cured pepperoni discs and tomato marinara',
    photoDataUrl: '/assets/meals/stone_baked_pepperoni_pizza.jpg',
    mockAnalysis: {
      mealSlot: 'Dinner',
      mealTitle: 'Stone-Baked Pepperoni & Mozzarella Pizza',
      photoDataUrl: '/assets/meals/stone_baked_pepperoni_pizza.jpg',
      estimatedPortionGrams: 540,
      aiConfidencePercent: 95,
      assumptionSummary:
        'AI identified a 12-inch stone-baked pepperoni pizza with melted whole-milk mozzarella cheese, cured pepperoni slices, rich tomato marinara base, and golden charred crust.',
      keyAssumptionsList: [
        'Assumed 12-inch stone-baked pizza dough base (~240g baked weight)',
        'Assumed 135g melted low-moisture mozzarella cheese across the base',
        'Assumed 75g sliced cured pepperoni (~18–22 slices)',
        'Assumed 90g rich tomato marinara base with olive oil & dried oregano',
      ],
      ingredients: [
        {
          id: 'ing_pizza_dough',
          name: 'Stone-Baked Pizza Dough Base & Crust',
          assumedAmount: '240g (baked weight)',
          weightGrams: 240,
          caloriesKcal: 585,
          sugarGrams: 5.2,
          saltGrams: 1.45,
          proteinGrams: 19.5,
          carbsGrams: 112.0,
          fatGrams: 6.8,
          satFatGrams: 1.1,
          fibreGrams: 4.8,
          assumptionNote: 'Artisan fermented dough baked on stone',
        },
        {
          id: 'ing_pizza_mozzarella',
          name: 'Melted Whole-Milk Mozzarella Cheese',
          assumedAmount: '135g (melted layer)',
          weightGrams: 135,
          caloriesKcal: 395,
          sugarGrams: 1.4,
          saltGrams: 1.1,
          proteinGrams: 31.0,
          carbsGrams: 3.2,
          fatGrams: 29.0,
          satFatGrams: 17.5,
          fibreGrams: 0,
          assumptionNote: 'Low-moisture mozzarella coverage',
        },
        {
          id: 'ing_pizza_pepperoni',
          name: 'Cured Spiced Pepperoni Slices',
          assumedAmount: '75g (~20 slices)',
          weightGrams: 75,
          caloriesKcal: 365,
          sugarGrams: 0.6,
          saltGrams: 1.65,
          proteinGrams: 15.8,
          carbsGrams: 1.2,
          fatGrams: 33.0,
          satFatGrams: 12.4,
          fibreGrams: 0,
          assumptionNote: 'Rendered cured pork and beef pepperoni',
        },
        {
          id: 'ing_pizza_sauce',
          name: 'Rich Tomato Marinara & Herb Olive Oil',
          assumedAmount: '90g sauce base',
          weightGrams: 90,
          caloriesKcal: 85,
          sugarGrams: 4.4,
          saltGrams: 0.55,
          proteinGrams: 1.6,
          carbsGrams: 8.5,
          fatGrams: 4.8,
          satFatGrams: 0.7,
          fibreGrams: 1.8,
          assumptionNote: 'Crushed Italian plum tomatoes with oregano and olive oil',
        },
      ],
      totals: {
        caloriesKcal: 1430,
        sugarGrams: 11.6,
        saltGrams: 4.75,
        proteinGrams: 67.9,
        carbsGrams: 124.9,
        fatGrams: 73.6,
        satFatGrams: 31.7,
        fibreGrams: 6.6,
      },
      coachingAssessment:
        'Substantial single meal (1,430 kcal, 73.6g fat, 31.7g sat fat, 4.75g salt) that crosses the single-meal calorie alert. Delivers 67.9g protein but accounts for nearly 80% of daily recommended sodium.',
      suggestedSwapOrTweak:
        'Share half the pizza (4 slices = ~715 kcal) and pair with a fresh rocket salad or grilled chicken breast strips to cut saturated fat and salt in half.',
      userCorrected: false,
    },
  },
  {
    id: 'spaghetti_bolognese',
    label: 'Slow-Cooked Beef Bolognese with Rigatoni & Parmesan',
    mealSlot: 'Dinner',
    userHint:
      'Classic Italian beef Bolognese ragu served over al dente rigatoni pasta with freshly grated Parmesan cheese',
    photoDataUrl: '/assets/meals/spaghetti_bolognese.jpg',
    mockAnalysis: {
      mealSlot: 'Dinner',
      mealTitle: 'Slow-Cooked Beef Bolognese with Rigatoni & Parmesan',
      photoDataUrl: '/assets/meals/spaghetti_bolognese.jpg',
      estimatedPortionGrams: 520,
      aiConfidencePercent: 93,
      assumptionSummary:
        'AI identified a hearty bowl of slow-simmered minced beef Bolognese ragu with tomato passata, garlic, and herbs over 220g cooked pasta topped with 20g aged Parmesan.',
      keyAssumptionsList: [
        'Assumed 220g cooked durum wheat pasta (~68g complex carbohydrates)',
        'Assumed 210g lean minced beef (10% fat) and tomato soffritto ragu',
        'Assumed 20g finely grated 24-month aged Parmigiano Reggiano',
        'Assumed 10g olive oil used in aromatics and finishing',
      ],
      ingredients: [
        {
          id: 'ing_bolognese_pasta',
          name: 'Cooked Durum Wheat Pasta',
          assumedAmount: '220g cooked weight',
          weightGrams: 220,
          caloriesKcal: 332,
          sugarGrams: 1.2,
          saltGrams: 0.05,
          proteinGrams: 11.2,
          carbsGrams: 67.5,
          fatGrams: 1.8,
          satFatGrams: 0.3,
          fibreGrams: 3.4,
          assumptionNote: 'Slow-release complex grain base',
        },
        {
          id: 'ing_bolognese_ragu',
          name: 'Slow-Cooked Beef Ragu & Tomato Soffritto',
          assumedAmount: '210g ragu portion',
          weightGrams: 210,
          caloriesKcal: 315,
          sugarGrams: 5.8,
          saltGrams: 1.15,
          proteinGrams: 34.5,
          carbsGrams: 8.2,
          fatGrams: 15.6,
          satFatGrams: 5.8,
          fibreGrams: 2.8,
          assumptionNote: 'Minced beef with mirepoix and tomato passata',
        },
        {
          id: 'ing_bolognese_parm',
          name: 'Aged Parmigiano Reggiano (Grated)',
          assumedAmount: '20g portion',
          weightGrams: 20,
          caloriesKcal: 86,
          sugarGrams: 0.1,
          saltGrams: 0.36,
          proteinGrams: 7.6,
          carbsGrams: 0.6,
          fatGrams: 5.8,
          satFatGrams: 3.7,
          fibreGrams: 0,
          assumptionNote: '24-month aged hard cheese topping',
        },
        {
          id: 'ing_bolognese_oil',
          name: 'Extra Virgin Olive Oil & Fresh Basil Finishing',
          assumedAmount: '10g (1 dessert spoon)',
          weightGrams: 10,
          caloriesKcal: 88,
          sugarGrams: 0,
          saltGrams: 0,
          proteinGrams: 0,
          carbsGrams: 0,
          fatGrams: 9.8,
          satFatGrams: 1.4,
          fibreGrams: 0.2,
          assumptionNote: 'Healthy monounsaturated fat finish',
        },
      ],
      totals: {
        caloriesKcal: 821,
        sugarGrams: 7.1,
        saltGrams: 1.56,
        proteinGrams: 53.3,
        carbsGrams: 76.3,
        fatGrams: 33.0,
        satFatGrams: 11.2,
        fibreGrams: 6.4,
      },
      coachingAssessment:
        'Balanced, high-protein Italian dinner (53.3g protein, 76.3g carbs) ideal for glycogen replenishment and recovery after an evening Hyrox or lifting session.',
      suggestedSwapOrTweak:
        'Opt for 5% fat beef mince or weigh pasta dry (75g) to trim ~140 kcal while keeping over 50g protein.',
      userCorrected: false,
    },
  },
  {
    id: 'spaghetti_carbonara',
    label: 'Authentic Spaghetti alla Carbonara with Crispy Guanciale',
    mealSlot: 'Dinner',
    userHint:
      'Traditional Roman spaghetti alla carbonara with crispy guanciale, creamy egg yolks, Pecorino Romano and cracked black pepper',
    photoDataUrl: '/assets/meals/spaghetti_carbonara.jpg',
    mockAnalysis: {
      mealSlot: 'Dinner',
      mealTitle: 'Authentic Spaghetti alla Carbonara with Crispy Guanciale & Pecorino Romano',
      photoDataUrl: '/assets/meals/spaghetti_carbonara.jpg',
      estimatedPortionGrams: 460,
      aiConfidencePercent: 94,
      assumptionSummary:
        'AI identified an authentic Roman spaghetti alla carbonara prepared traditionally without cream: al dente spaghetti coated in tempered egg yolks and grated Pecorino Romano, with 70g crispy guanciale.',
      keyAssumptionsList: [
        'Assumed 210g cooked bronze-die spaghetti (~66g complex carbohydrates)',
        'Assumed 70g cured pork guanciale (rendered crispy, releasing savoury pork fat)',
        'Assumed 2 whole fresh egg yolks + 1 whole egg (~65g emulsified sauce)',
        'Assumed 30g finely grated Pecorino Romano cheese & cracked black pepper',
      ],
      ingredients: [
        {
          id: 'ing_carb_spaghetti',
          name: 'Bronze-Die Cooked Spaghetti',
          assumedAmount: '210g cooked weight',
          weightGrams: 210,
          caloriesKcal: 320,
          sugarGrams: 1.1,
          saltGrams: 0.04,
          proteinGrams: 11.0,
          carbsGrams: 65.8,
          fatGrams: 1.6,
          satFatGrams: 0.3,
          fibreGrams: 3.2,
          assumptionNote: 'Al dente durum wheat bronze-die pasta',
        },
        {
          id: 'ing_carb_guanciale',
          name: 'Crispy Rendered Guanciale (Cured Pork Jowl)',
          assumedAmount: '70g browned cubes',
          weightGrams: 70,
          caloriesKcal: 385,
          sugarGrams: 0,
          saltGrams: 1.75,
          proteinGrams: 14.5,
          carbsGrams: 0,
          fatGrams: 36.5,
          satFatGrams: 13.8,
          fibreGrams: 0,
          assumptionNote: 'Cured Italian pork jowl fried until crispy',
        },
        {
          id: 'ing_carb_eggs',
          name: 'Fresh Egg Yolk & Whole Egg Emulsion',
          assumedAmount: '65g sauce emulsion',
          weightGrams: 65,
          caloriesKcal: 115,
          sugarGrams: 0.3,
          saltGrams: 0.18,
          proteinGrams: 9.8,
          carbsGrams: 0.5,
          fatGrams: 8.4,
          satFatGrams: 2.6,
          fibreGrams: 0,
          assumptionNote: 'Emulsified with pasta water, strictly zero cream',
        },
        {
          id: 'ing_carb_pecorino',
          name: 'Pecorino Romano DOP & Coarse Black Pepper',
          assumedAmount: '30g grated cheese',
          weightGrams: 30,
          caloriesKcal: 125,
          sugarGrams: 0.2,
          saltGrams: 0.62,
          proteinGrams: 8.5,
          carbsGrams: 0.9,
          fatGrams: 9.6,
          satFatGrams: 5.9,
          fibreGrams: 0.4,
          assumptionNote: 'Sharp sheep-milk cheese and cracked tellicherry pepper',
        },
      ],
      totals: {
        caloriesKcal: 945,
        sugarGrams: 1.6,
        saltGrams: 2.59,
        proteinGrams: 43.8,
        carbsGrams: 67.2,
        fatGrams: 56.1,
        satFatGrams: 22.6,
        fibreGrams: 3.6,
      },
      coachingAssessment:
        'Traditional high-energy Roman plate (945 kcal, 43.8g protein, 56.1g fat) crossing the 900 kcal threshold due to rich guanciale fats and pecorino cheese. Very low in sugars (1.6g).',
      suggestedSwapOrTweak:
        'Reduce the guanciale portion to 45g or dab off excess rendered fat with kitchen towel to save ~160 kcal and ~0.6g salt without sacrificing authentic flavour.',
      userCorrected: false,
    },
  },
];

const INITIAL_RECORDED_MEALS: RecordedAiMealEntry[] = [
  {
    id: 'seed_ai_meal_bolognese',
    dateIso: getIsoDateOffset(-1),
    timeLabel: '19:30',
    mealSlot: 'Dinner',
    mealTitle: 'Slow-Cooked Beef Bolognese with Rigatoni & Parmesan (Corrected)',
    photoDataUrl: '/assets/meals/spaghetti_bolognese.jpg',
    estimatedPortionGrams: 500,
    aiConfidencePercent: 93,
    assumptionSummary:
      'User corrected AI assumption: Swapped assumed 15% fat mince for 5% lean beef mince and confirmed 20g aged Parmesan.',
    keyAssumptionsList: [
      'Corrected: 5% lean beef mince used instead of standard mince (-110 kcal, -12g fat)',
      'Confirmed: 220g cooked durum wheat pasta + 20g aged Parmesan Reggiano',
    ],
    ingredients: SAMPLE_PRESET_MEALS[1].mockAnalysis.ingredients.map((ing) =>
      ing.id === 'ing_bolognese_ragu'
        ? {
            ...ing,
            name: '5% Lean Minced Beef Ragu (User Corrected)',
            caloriesKcal: 205,
            fatGrams: 3.6,
            satFatGrams: 1.8,
            proteinGrams: 36.2,
            userEdited: true,
          }
        : ing
    ),
    totals: {
      caloriesKcal: 711,
      sugarGrams: 7.1,
      saltGrams: 1.56,
      proteinGrams: 55.0,
      carbsGrams: 76.3,
      fatGrams: 21.0,
      satFatGrams: 7.2,
      fibreGrams: 6.4,
    },
    coachingAssessment:
      'After your correction switching to 5% lean mince, total fat dropped by 12g while retaining 55g complete protein for post-workout recovery.',
    suggestedSwapOrTweak: 'Excellent macro execution for evening barbell recovery.',
    userCorrected: true,
    userCorrectionSummary: 'Corrected 15% mince -> 5% lean mince (-12g fat, -110 kcal)',
    createdAtMs: Date.now() - 86400000,
  },
  {
    id: 'seed_ai_meal_carbonara',
    dateIso: getIsoDateOffset(0),
    timeLabel: '19:45',
    mealSlot: 'Dinner',
    mealTitle: 'Authentic Spaghetti alla Carbonara with Crispy Guanciale',
    photoDataUrl: '/assets/meals/spaghetti_carbonara.jpg',
    estimatedPortionGrams: 460,
    aiConfidencePercent: 94,
    assumptionSummary: SAMPLE_PRESET_MEALS[2].mockAnalysis.assumptionSummary,
    keyAssumptionsList: SAMPLE_PRESET_MEALS[2].mockAnalysis.keyAssumptionsList,
    ingredients: SAMPLE_PRESET_MEALS[2].mockAnalysis.ingredients,
    totals: SAMPLE_PRESET_MEALS[2].mockAnalysis.totals,
    coachingAssessment: SAMPLE_PRESET_MEALS[2].mockAnalysis.coachingAssessment,
    suggestedSwapOrTweak: SAMPLE_PRESET_MEALS[2].mockAnalysis.suggestedSwapOrTweak,
    userCorrected: false,
    createdAtMs: Date.now() - 3600000 * 3,
  },
];

const INITIAL_LONGITUDINAL_ASSESSMENT: LongitudinalAssessmentResult = {
  adherenceScore: 88,
  headlineVerdict:
    'Strong Protein Consistency (49g+ avg/meal) & Controlled Sugars — Watch Cured Meat Salt & Saturated Fat',
  executiveSummary:
    'Across your recorded meals over time, protein intake is consistently high (43g–55g per meal), providing ample amino acids for strength progression and muscle recovery. The user correction on the Bolognese mince shows great awareness of dietary fats. The primary nutritional watchpoint is elevated sodium and saturated fat from cured Italian meats (guanciale) in evening dinners.',
  assumptionsOverTime: [
    {
      title: 'Assumption 1: Cured Meats & Cheeses Drive Most Evening Salt Intake',
      patternObserved:
        'Richer Italian dinners average ~2.0g salt per meal primarily driven by guanciale and aged cheeses.',
      impactOnTraining:
        'Can cause overnight sodium retention before 6:30am Raunds studio sessions unless paired with lighter lower-sodium wholefood sides.',
      status: 'watch',
    },
    {
      title: 'Assumption 2: High Protein Bolus Distribution (43g–55g per Meal)',
      patternObserved:
        'Every recorded meal delivers substantial complete protein from lean beef, whole eggs, and pecorino.',
      impactOnTraining:
        'Maximises muscle protein synthesis (MPS) across 24 hours and protects lean mass.',
      status: 'optimal',
    },
    {
      title: 'Assumption 3: Natural vs Added Sugar Ratio Is Low (<12g/meal across Italian plates)',
      patternObserved:
        'Sugars originate almost entirely from whole crushed tomatoes, natural pasta starch, and milk sugars rather than refined syrups.',
      impactOnTraining:
        'Provides steady liver and muscle glycogen replenishment without mid-morning or afternoon insulin crashes.',
      status: 'optimal',
    },
    {
      title: 'Assumption 4: Mince & Guanciale Preparation Creates ~160 kcal Fat Variations',
      patternObserved:
        'Using 5% lean beef mince saved 110 kcal and 12g fat, demonstrating how portion tweaks maintain an energy deficit.',
      impactOnTraining:
        'Dabbing rendered fat or choosing leaner cuts creates an effortless ~600 kcal weekly buffer for recomposition.',
      status: 'action_needed',
    },
  ],
  nutrientTrendCards: {
    caloriesAssessment:
      'Averaging ~778 kcal across recorded dinners (Bolognese, Carbonara), reflecting hearty evening training plates.',
    sugarAssessment:
      'Averaging 4.5g sugar per meal, mostly natural tomato and dairy sugars with minimal refined sweeteners.',
    saltAssessment:
      'Averaging 2.08g salt per meal, primarily driven by guanciale and aged cheeses.',
    proteinAssessment:
      'Averaging 49.2g protein per meal, ensuring maximal muscle protein synthesis.',
  },
  actionableAdjustments: [
    'Pair calorie-dense cured meat dinners with a large rocket or mixed greens side salad to boost dietary fibre.',
    'Keep logging portion and mince adjustments when cooking at home to maintain an accurate weekly energy deficit.',
    'Swap cured Italian meats for lean poultry or herbs/spices once or twice per week following higher-sodium carbonara meals.',
  ],
  fourWeekProjection:
    'Maintaining this 88% adherence trajectory while managing saturated fats from cured meats projects to ~1.2kg–1.6kg pure fat loss over the next 4 weeks while adding 5kg–7.5kg to your compound barbell lifts.',
  generatedAtLabel: 'Live AI Longitudinal Assessment Ready',
};

const BLANK_CLEARED_LONGITUDINAL_ASSESSMENT: LongitudinalAssessmentResult = {
  adherenceScore: 0,
  headlineVerdict: 'Unknown — No meals recorded yet',
  executiveSummary:
    'All test data and previously recorded meals have been cleared. Complete your Questionnaire and scan or log your own meals to generate personalised longitudinal nutrition insights.',
  assumptionsOverTime: [],
  nutrientTrendCards: {
    caloriesAssessment: '0 kcal logged — Unknown',
    sugarAssessment: '0g sugar logged — Unknown',
    saltAssessment: '0g salt logged — Unknown',
    proteinAssessment: '0g protein logged — Unknown',
  },
  actionableAdjustments: [],
  fourWeekProjection:
    'Unknown — Complete your Questionnaire and log your meals to build a personal 4-week projection.',
  generatedAtLabel: 'Unknown',
};

const ZERO_MEAL_TOTALS: MealNutritionTotals = {
  caloriesKcal: 0,
  sugarGrams: 0,
  saltGrams: 0,
  proteinGrams: 0,
  carbsGrams: 0,
  fatGrams: 0,
  satFatGrams: 0,
  fibreGrams: 0,
};

function sumIngredients(ingredients: AssumedMealIngredient[]): MealNutritionTotals {
  const raw = ingredients.reduce(
    (acc, item) => ({
      caloriesKcal: acc.caloriesKcal + (Number(item.caloriesKcal) || 0),
      sugarGrams: acc.sugarGrams + (Number(item.sugarGrams) || 0),
      saltGrams: acc.saltGrams + (Number(item.saltGrams) || 0),
      proteinGrams: acc.proteinGrams + (Number(item.proteinGrams) || 0),
      carbsGrams: acc.carbsGrams + (Number(item.carbsGrams) || 0),
      fatGrams: acc.fatGrams + (Number(item.fatGrams) || 0),
      satFatGrams: acc.satFatGrams + (Number(item.satFatGrams) || 0),
      fibreGrams: acc.fibreGrams + (Number(item.fibreGrams) || 0),
    }),
    {
      caloriesKcal: 0,
      sugarGrams: 0,
      saltGrams: 0,
      proteinGrams: 0,
      carbsGrams: 0,
      fatGrams: 0,
      satFatGrams: 0,
      fibreGrams: 0,
    }
  );
  return {
    caloriesKcal: Math.round(raw.caloriesKcal),
    sugarGrams: Number(raw.sugarGrams.toFixed(1)),
    saltGrams: Number(raw.saltGrams.toFixed(2)),
    proteinGrams: Number(raw.proteinGrams.toFixed(1)),
    carbsGrams: Number(raw.carbsGrams.toFixed(1)),
    fatGrams: Number(raw.fatGrams.toFixed(1)),
    satFatGrams: Number(raw.satFatGrams.toFixed(1)),
    fibreGrams: Number(raw.fibreGrams.toFixed(1)),
  };
}

function getUkTrafficLight(
  metric: 'sugar' | 'salt' | 'fat' | 'satFat',
  grams: number,
  portionGrams: number
): { level: 'Low' | 'Medium' | 'High'; badgeClass: string } {
  const safePortion = Math.max(100, portionGrams || 400);
  const per100g = (grams / safePortion) * 100;

  if (metric === 'sugar') {
    if (grams > 27 || per100g > 22.5) {
      return { level: 'High', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' };
    }
    if (per100g <= 5) {
      return { level: 'Low', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    }
    return { level: 'Medium', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' };
  }

  if (metric === 'salt') {
    if (grams > 1.8 || per100g > 1.5) {
      return { level: 'High', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' };
    }
    if (per100g <= 0.3) {
      return { level: 'Low', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    }
    return { level: 'Medium', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' };
  }

  if (metric === 'satFat') {
    if (grams > 6 || per100g > 5) {
      return { level: 'High', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' };
    }
    if (per100g <= 1.5) {
      return { level: 'Low', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    }
    return { level: 'Medium', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' };
  }

  // fat
  if (grams > 21 || per100g > 17.5) {
    return { level: 'High', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' };
  }
  if (per100g <= 3) {
    return { level: 'Low', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }
  return { level: 'Medium', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' };
}

const clientAnalysisCache = new Map<string, Record<string, unknown>>();

function encodeCanvasToCompactJpeg(canvas: HTMLCanvasElement, initialQuality = 0.78): string {
  let quality = initialQuality;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > 480000 && quality > 0.45) {
    quality = Number((quality - 0.12).toFixed(2));
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  return dataUrl;
}

async function compressImageFileToDataUrl(
  file: File,
  maxWidth = 640,
  quality = 0.78
): Promise<{ dataUrl: string; mimeType: string }> {
  const isHeicFile =
    /image\/hei[cf]/i.test(file.type || '') || /\.(heic|heif)$/i.test(file.name || '');

  const tryBitmapFallback = async (): Promise<{ dataUrl: string; mimeType: string } | null> => {
    if (typeof createImageBitmap !== 'function') return null;
    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = Math.max(bitmap.width, bitmap.height);
      const scale = maxDim > maxWidth ? maxWidth / maxDim : 1;
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        bitmap.close();
        return null;
      }
      ctx.drawImage(bitmap, 0, 0, w, h);
      bitmap.close();
      return { dataUrl: encodeCanvasToCompactJpeg(canvas, quality), mimeType: 'image/jpeg' };
    } catch {
      return null;
    }
  };

  return new Promise((resolve, reject) => {
    const fallbackWithFileReader = () => {
      if (isHeicFile) {
        reject(
          new Error(
            'iPhone HEIC photo format is not supported by this browser. Please select a JPEG or PNG photo, or set iPhone Camera > Formats to "Most Compatible".'
          )
        );
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const resStr = typeof reader.result === 'string' ? reader.result : '';
        if (resStr.length > 6_000_000) {
          reject(
            new Error(
              'Image file is too large and could not be compressed in your browser. Please select a smaller JPEG or PNG photo.'
            )
          );
          return;
        }
        resolve({ dataUrl: resStr, mimeType: file.type || 'image/jpeg' });
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    };

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = Math.max(img.width, img.height);
      const scale = maxDim > maxWidth ? maxWidth / maxDim : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        fallbackWithFileReader();
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve({ dataUrl: encodeCanvasToCompactJpeg(canvas, quality), mimeType: 'image/jpeg' });
    };
    img.onerror = async () => {
      URL.revokeObjectURL(objectUrl);
      const bitmapResult = await tryBitmapFallback();
      if (bitmapResult) {
        resolve(bitmapResult);
        return;
      }
      fallbackWithFileReader();
    };
    img.src = objectUrl;
  });
}

interface ExtractedVisualProfile {
  greenRatio: number;
  warmGoldenRatio: number;
  whiteCreamRatio: number;
  redRichRatio: number;
  darkSearedRatio: number;
  brightness: number;
}

async function convertSvgOrImageUrlToJpegBase64(dataUrl: string): Promise<{
  base64: string;
  mimeType: string;
  visualProfile: ExtractedVisualProfile;
}> {
  const defaultProfile: ExtractedVisualProfile = {
    greenRatio: 0.1,
    warmGoldenRatio: 0.32,
    whiteCreamRatio: 0.15,
    redRichRatio: 0.18,
    darkSearedRatio: 0.25,
    brightness: 0.5,
  };

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = Math.max(img.width || 480, img.height || 315);
      const scale = maxDim > 512 ? 512 / maxDim : 1;
      const w = Math.max(64, Math.round((img.width || 480) * scale));
      const h = Math.max(64, Math.round((img.height || 315) * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const fallbackB64 = dataUrl.includes(',') ? dataUrl.split(',')[1] || '' : '';
        resolve({ base64: fallbackB64, mimeType: 'image/jpeg', visualProfile: defaultProfile });
        return;
      }
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      let visualProfile = defaultProfile;
      try {
        // Sample the central 70% region of the image where the dish/plate sits so dark outer table backgrounds do not skew the profile
        const cropX = Math.floor(w * 0.15);
        const cropY = Math.floor(h * 0.15);
        const cropW = Math.max(16, Math.floor(w * 0.7));
        const cropH = Math.max(16, Math.floor(h * 0.7));
        const imgData = ctx.getImageData(cropX, cropY, cropW, cropH).data;
        let greenCount = 0;
        let warmGoldenCount = 0;
        let whiteCreamCount = 0;
        let redRichCount = 0;
        let darkSearedCount = 0;
        let brightnessSum = 0;
        let totalSamples = 0;

        for (let i = 0; i < imgData.length; i += 16) {
          const r = imgData[i];
          const g = imgData[i + 1];
          const b = imgData[i + 2];
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

          // Ignore near-black background/shadow pixels around the plate
          if (lum < 0.09) {
            continue;
          }

          brightnessSum += lum;
          totalSamples++;

          if (g > r * 1.1 && g > b * 1.15 && g > 60) {
            greenCount++;
          } else if (
            (r > 125 && r > g * 1.28 && r > b * 1.35 && g < 120) ||
            (r > 145 && g < 95 && b < 95)
          ) {
            // Rich red/crimson tones (pepperoni slices, marinara/tomato sauce, rich ragu)
            redRichCount++;
          } else if (
            (r > 150 && g > 95 && b < 135 && r > b * 1.32) ||
            (r > 175 && g > 135 && b > 65 && b < 155 && r >= g)
          ) {
            // Golden baked crust, melted cheese, toasted/roasted carbs
            warmGoldenCount++;
          } else if (r > 195 && g > 188 && b > 170) {
            whiteCreamCount++;
          } else if (lum >= 0.09 && lum < 0.25 && r > b * 1.15 && r > g * 1.05) {
            darkSearedCount++;
          }
        }

        if (totalSamples > 0) {
          visualProfile = {
            greenRatio: Number((greenCount / totalSamples).toFixed(3)),
            warmGoldenRatio: Number((warmGoldenCount / totalSamples).toFixed(3)),
            whiteCreamRatio: Number((whiteCreamCount / totalSamples).toFixed(3)),
            redRichRatio: Number((redRichCount / totalSamples).toFixed(3)),
            darkSearedRatio: Number((darkSearedCount / totalSamples).toFixed(3)),
            brightness: Number((brightnessSum / totalSamples).toFixed(3)),
          };
        }
      } catch {
        // ignore pixel sampling error
      }

      const jpegDataUrl = encodeCanvasToCompactJpeg(canvas, 0.82);
      const b64 = jpegDataUrl.split(',')[1] || '';
      resolve({ base64: b64, mimeType: 'image/jpeg', visualProfile });
    };
    img.onerror = () => {
      const fallbackB64 = dataUrl.includes(',') ? dataUrl.split(',')[1] || '' : '';
      const headerMatch = dataUrl.match(/^data:([^;]+);/i);
      const preservedMime = headerMatch?.[1] || 'image/jpeg';
      resolve({ base64: fallbackB64, mimeType: preservedMime, visualProfile: defaultProfile });
    };
    img.src = dataUrl;
  });
}

function repairMealPhotoDataUrl(url: string | undefined, mealTitle?: string): string {
  const trimmed = (url || '').trim();
  const lowerTitle = (mealTitle || '').toLowerCase();

  if (
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/src/assets/images/') ||
    trimmed.startsWith('data:image/jpeg') ||
    trimmed.startsWith('data:image/png') ||
    trimmed.startsWith('data:image/webp') ||
    trimmed.startsWith('data:image/svg+xml;base64,')
  ) {
    return trimmed;
  }

  if (lowerTitle.includes('chicken') && lowerTitle.includes('quinoa')) {
    return '/assets/meals/grilled_chicken_quinoa_bowl.jpg';
  }
  if (lowerTitle.includes('sirloin') && lowerTitle.includes('potatoes')) {
    return '/assets/meals/sirloin_steak_new_potatoes.jpg';
  }
  if (lowerTitle.includes('cod') && lowerTitle.includes('asparagus')) {
    return '/assets/meals/lemon_herb_cod_asparagus.jpg';
  }
  if (lowerTitle.includes('halloumi') || (lowerTitle.includes('chickpea') && lowerTitle.includes('couscous'))) {
    return '/assets/meals/mediterranean_chickpea_couscous.jpg';
  }
  if (lowerTitle.includes('turkey') && lowerTitle.includes('chilli')) {
    return '/assets/meals/lean_turkey_chilli_rice.jpg';
  }
  if (lowerTitle.includes('boiled') && lowerTitle.includes('egg')) {
    return '/assets/meals/two_boiled_eggs_snack.jpg';
  }
  if (lowerTitle.includes('greek yogurt')) {
    return '/assets/meals/healthy_greek_yogurt_breakfast.jpg';
  }
  if (lowerTitle.includes('poached') && lowerTitle.includes('avocado')) {
    return '/assets/meals/poached_eggs_avocado_sourdough.jpg';
  }
  if (lowerTitle.includes('oatmeal') && lowerTitle.includes('bar')) {
    return '/assets/meals/oatmeal_honey_breakfast_bar.jpg';
  }
  if (lowerTitle.includes('crisps')) {
    return '/assets/meals/sea_salt_hand_cooked_crisps.jpg';
  }
  if (lowerTitle.includes('apple') && lowerTitle.includes('almond')) {
    return '/assets/meals/apple_almonds_healthy_snack.jpg';
  }
  if (lowerTitle.includes('carbonara')) {
    return '/assets/meals/spaghetti_carbonara.jpg';
  }
  if (lowerTitle.includes('bolognese') || lowerTitle.includes('ragu')) {
    return '/assets/meals/spaghetti_bolognese.jpg';
  }
  if (lowerTitle.includes('pepperoni') && lowerTitle.includes('pizza')) {
    return '/assets/meals/stone_baked_pepperoni_pizza.jpg';
  }

  if (!trimmed) {
    return '';
  }
  if (trimmed.startsWith('data:image/svg+xml;utf8,')) {
    return '/assets/meals/grilled_chicken_quinoa_bowl.jpg';
  }
  return trimmed;
}

interface PersistedUploadedPlateWorkbench {
  photoDataUrl: string;
  photoMimeType: string;
  uploadedFileLabel: string;
  mealTitle: string;
  selectedDateIso: string;
  selectedTimeLabel: string;
  selectedMealSlot: MealSlotType;
  estimatedPortionGrams: number;
  aiConfidencePercent: number;
  assumptionSummary: string;
  keyAssumptionsList: string[];
  ingredients: AssumedMealIngredient[];
  totals: MealNutritionTotals;
  coachingAssessment: string;
  suggestedSwapOrTweak: string;
  userCorrected: boolean;
  userCorrectionNote: string;
  detectedPhotoExifSummary: string | null;
  userContextHint: string;
  updatedAtMs: number;
}

function getUploadedPlateUserKey(userId?: string | null): string {
  const cleaned = (userId || '').trim();
  return cleaned || '__default_client__';
}

function readPersistedUploadedPlateForUser(
  userId?: string | null
): PersistedUploadedPlateWorkbench | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_UPLOADED_PLATE_WORKBENCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, PersistedUploadedPlateWorkbench>;
    if (!parsed || typeof parsed !== 'object') return null;
    const key = getUploadedPlateUserKey(userId);
    const candidate = parsed[key] || parsed['__default_client__'] || null;
    if (!candidate || !candidate.photoDataUrl || isDefaultPepperoniPizzaRecord(candidate)) {
      return null;
    }
    return candidate;
  } catch {
    return null;
  }
}

function savePersistedUploadedPlateForUser(
  userId: string | null | undefined,
  snapshot: PersistedUploadedPlateWorkbench
): void {
  if (typeof window === 'undefined') return;
  if (!snapshot.photoDataUrl || isDefaultPepperoniPizzaRecord(snapshot)) return;
  const key = getUploadedPlateUserKey(userId);
  try {
    const raw = window.localStorage.getItem(LAST_UPLOADED_PLATE_WORKBENCH_STORAGE_KEY);
    const map: Record<string, PersistedUploadedPlateWorkbench> =
      raw && JSON.parse(raw) && typeof JSON.parse(raw) === 'object' ? JSON.parse(raw) : {};
    map[key] = snapshot;
    window.localStorage.setItem(LAST_UPLOADED_PLATE_WORKBENCH_STORAGE_KEY, JSON.stringify(map));
  } catch {
    try {
      // If storage quota is tight, save only the active user's latest uploaded plate
      window.localStorage.setItem(
        LAST_UPLOADED_PLATE_WORKBENCH_STORAGE_KEY,
        JSON.stringify({ [key]: snapshot })
      );
    } catch {
      // ignore quota overflow
    }
  }
}

function clearPersistedUploadedPlateForUser(userId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(LAST_UPLOADED_PLATE_WORKBENCH_STORAGE_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, PersistedUploadedPlateWorkbench>;
    if (map && typeof map === 'object') {
      delete map[getUploadedPlateUserKey(userId)];
      delete map['__default_client__'];
      window.localStorage.setItem(LAST_UPLOADED_PLATE_WORKBENCH_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    try {
      window.localStorage.removeItem(LAST_UPLOADED_PLATE_WORKBENCH_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

function detectPhoneOrTabletDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobileOrTabletUa =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet|Silk|Kindle|PlayBook/i.test(
      ua
    );
  const isIpadOs =
    navigator.platform === 'MacIntel' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1;
  const isCoarseTouchDevice =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches &&
    (navigator.maxTouchPoints > 0 || window.innerWidth <= 1024);
  return Boolean(isMobileOrTabletUa || isIpadOs || isCoarseTouchDevice);
}

export const MealPhotoAiTracker: React.FC<MealPhotoAiTrackerProps> = ({
  currentUserId = 'client_personal_log',
  currentUserName = 'Club Member',
  currentTeamName = 'Fat-Loss & Macro Titans',
  isSignedIn,
  currentUser = null,
  userAccessTier = 'free',
  isRecognisedByCookie = false,
  recognisedUserEmail = '',
  recognisedUserName = '',
  clientGoal = 'Strength Training',
  members = [],
  personalMealSchedules = [],
  workoutLogs = [],
  bookings = [],
  onDeletePersonalMealSchedule,
  onSyncMealToFirestore,
  onShareMealWithNetwork,
  onOpenIndividualClientLog,
  onBackToHome,
  onNavigateToFitnessHubFoodTracker,
  onNavigateToFitnessTracker2,
  onOpenAuthModal,
  onAuthSuccess,
  basicAdminPreviewMode = false,
  onEnableAdminClientMode,
  onNavigateToAdminConsole,
  onOpenMealTrackerPro,
  onReopenLastQuestionnaire,
  onClearAllTestData,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Member & 14-Day Free Access + Automated Popup Config Evaluation State
  const [accessVersion, setAccessVersion] = useState<number>(0);
  useEffect(() => {
    const handleAccessUpdated = () => setAccessVersion((v) => v + 1);
    window.addEventListener(FT2_ACCESS_UPDATED_EVENT, handleAccessUpdated);
    window.addEventListener(REGISTERED_COOKIE_EVENT, handleAccessUpdated);
    window.addEventListener(AUTOMATED_POPUP_CONFIG_UPDATED_EVENT, handleAccessUpdated);
    window.addEventListener('storage', handleAccessUpdated);
    return () => {
      window.removeEventListener(FT2_ACCESS_UPDATED_EVENT, handleAccessUpdated);
      window.removeEventListener(REGISTERED_COOKIE_EVENT, handleAccessUpdated);
      window.removeEventListener(AUTOMATED_POPUP_CONFIG_UPDATED_EVENT, handleAccessUpdated);
      window.removeEventListener('storage', handleAccessUpdated);
    };
  }, []);

  const accessEval = useMemo(() => {
    const cookieEmail = recognisedUserEmail || getRegisteredUserCookieInfo().email;
    return evaluateUserFitnessTracker2Access({
      uid: currentUser?.uid,
      email: currentUser?.email,
      accessTier: userAccessTier,
      cookieRecognisedEmail: cookieEmail,
    });
  }, [currentUser, userAccessTier, recognisedUserEmail, accessVersion]);
  const canRecordMeals = basicAdminPreviewMode ? false : accessEval.hasAccess;
  const isRegisteredUser = basicAdminPreviewMode
    ? false
    : Boolean(isSignedIn || currentUser || canRecordMeals || isRecognisedByCookie);

  const isAdminOrDeveloper =
    userAccessTier === 'admin' || userAccessTier === 'developer';

  // Fat Bastard Alert is a standard popup in Admin -> Popups ('fat_bastard_meal_alert'), turned OFF by default
  const fatBastardPopupState = useMemo(() => {
    const config = loadAutomatedPopupConfig();
    const rule = config.rules?.fat_bastard_meal_alert;
    const threshold =
      typeof rule?.calorieThresholdKcal === 'number' && rule.calorieThresholdKcal >= 300
        ? rule.calorieThresholdKcal
        : 900;
    const allowed = Boolean(
      config.masterEnabled &&
        rule &&
        rule.enabled &&
        doesPopupMatchPage(rule, 'meal-photo-ai') &&
        doesPopupMatchAudience(rule, {
          isRegisteredClient: isRegisteredUser,
          isRecognisedByCookie,
          userAccessTier: basicAdminPreviewMode ? 'free' : userAccessTier,
          isTrainerAdmin: basicAdminPreviewMode ? false : isAdminOrDeveloper,
        })
    );
    return { allowed, threshold, ruleEnabled: Boolean(rule?.enabled) };
  }, [
    isRegisteredUser,
    isRecognisedByCookie,
    userAccessTier,
    basicAdminPreviewMode,
    isAdminOrDeveloper,
    accessVersion,
  ]);

  const isFatBastardAllowed = fatBastardPopupState.allowed;
  const fatBastardCalorieThreshold = fatBastardPopupState.threshold;

  const handleAdminAdjustFatBastardThreshold = (nextThresholdKcal: number) => {
    const safeKcal = Math.max(300, Math.round(nextThresholdKcal));
    const config = loadAutomatedPopupConfig();
    const existingRule = config.rules?.fat_bastard_meal_alert;
    if (existingRule) {
      saveAutomatedPopupConfig({
        ...config,
        updatedAtIso: new Date().toISOString(),
        rules: {
          ...config.rules,
          fat_bastard_meal_alert: {
            ...existingRule,
            calorieThresholdKcal: safeKcal,
          },
        },
      });
    }
    setAccessVersion((v) => v + 1);
    setFeedbackNotice({
      type: 'success',
      text: `Updated Fat Bastard Alert threshold to >${safeKcal} kcal per meal.`,
    });
  };

  // Non-registered unique visitors can try the AI Meal Scanner a maximum of N times (default 3); after N tries they are prompted to sign up at £12.99/month
  const [showMoreInfo, setShowMoreInfo] = useState<boolean>(true);
  const FREE_AI_MEAL_MAX_TESTS = loadVisitorTrialBannerConfig().maxFreeTries || 3;
  const FREE_AI_MEAL_TESTS_STORAGE_KEY = 'collett_free_ai_meal_tracker_tests_v2';
  const UNIQUE_VISITOR_ID_STORAGE_KEY = 'jsc_unique_visitor_id_v1';
  const UNIQUE_VISITOR_TRIES_MAP_KEY = 'jsc_unique_visitor_ai_meal_tries_map_v2';
  const UNIQUE_VISITOR_TRIES_COOKIE = 'jsc_unique_visitor_ai_meal_tries_v2';
  const FREE_AI_MEAL_GLOBAL_RESET_EPOCH_KEY = 'jsc_free_ai_meal_global_reset_2026_11_08_v2';

  const ensureGlobalResetOfFreeMealTries = () => {
    if (typeof window === 'undefined') return;
    try {
      // Always purge legacy v1 keys and cookies so old exhausted counters never carry over
      window.localStorage.removeItem('collett_free_ai_meal_tracker_tests_v1');
      window.localStorage.removeItem('jsc_unique_visitor_ai_meal_tries_map_v1');
      if (typeof document !== 'undefined') {
        document.cookie =
          'jsc_unique_visitor_ai_meal_tries_v1=0; max-age=0; path=/; SameSite=Lax';
      }

      if (window.localStorage.getItem(FREE_AI_MEAL_GLOBAL_RESET_EPOCH_KEY) !== 'reset_applied') {
        window.localStorage.setItem(FREE_AI_MEAL_TESTS_STORAGE_KEY, '0');
        window.localStorage.setItem(UNIQUE_VISITOR_TRIES_MAP_KEY, JSON.stringify({}));
        if (typeof document !== 'undefined') {
          document.cookie = `${UNIQUE_VISITOR_TRIES_COOKIE}=0; max-age=31536000; path=/; SameSite=Lax`;
        }
        window.localStorage.setItem(FREE_AI_MEAL_GLOBAL_RESET_EPOCH_KEY, 'reset_applied');
      }
    } catch {
      // ignore storage errors
    }
  };

  const [uniqueVisitorId] = useState<string>(() => {
    if (typeof window === 'undefined') return 'visitor_server';
    ensureGlobalResetOfFreeMealTries();
    try {
      const existing = window.localStorage.getItem(UNIQUE_VISITOR_ID_STORAGE_KEY);
      if (existing && existing.trim()) return existing.trim();
      const rawAnalytics = window.localStorage.getItem('collett_visitor_analytics_profile_v1');
      if (rawAnalytics) {
        const parsedAnalytics = JSON.parse(rawAnalytics);
        if (parsedAnalytics && typeof parsedAnalytics.visitorId === 'string' && parsedAnalytics.visitorId.trim()) {
          window.localStorage.setItem(UNIQUE_VISITOR_ID_STORAGE_KEY, parsedAnalytics.visitorId.trim());
          return parsedAnalytics.visitorId.trim();
        }
      }
      const generated = `vis_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      window.localStorage.setItem(UNIQUE_VISITOR_ID_STORAGE_KEY, generated);
      return generated;
    } catch {
      return 'visitor_local';
    }
  });

  const readUniqueVisitorTries = (visitorId: string): number => {
    if (typeof window === 'undefined') return 0;
    ensureGlobalResetOfFreeMealTries();
    let maxCount = 0;
    try {
      const rawDirect = window.localStorage.getItem(FREE_AI_MEAL_TESTS_STORAGE_KEY);
      const parsedDirect = parseInt(rawDirect || '0', 10);
      if (Number.isFinite(parsedDirect) && parsedDirect > maxCount) {
        maxCount = parsedDirect;
      }
    } catch {
      // ignore
    }
    try {
      const rawMap = window.localStorage.getItem(UNIQUE_VISITOR_TRIES_MAP_KEY);
      if (rawMap) {
        const parsedMap = JSON.parse(rawMap) as Record<string, number>;
        const visitorVal = Number(parsedMap?.[visitorId] || 0);
        if (Number.isFinite(visitorVal) && visitorVal > maxCount) {
          maxCount = visitorVal;
        }
      }
    } catch {
      // ignore
    }
    try {
      if (typeof document !== 'undefined' && document.cookie) {
        const match = document.cookie
          .split('; ')
          .find((row) => row.startsWith(`${UNIQUE_VISITOR_TRIES_COOKIE}=`));
        if (match) {
          const cookieVal = parseInt(decodeURIComponent(match.split('=')[1] || '0'), 10);
          if (Number.isFinite(cookieVal) && cookieVal > maxCount) {
            maxCount = cookieVal;
          }
        }
      }
    } catch {
      // ignore
    }
    return Math.max(0, maxCount);
  };

  const persistUniqueVisitorTries = (visitorId: string, count: number) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(FREE_AI_MEAL_TESTS_STORAGE_KEY, String(count));
    } catch {
      // ignore
    }
    try {
      const rawMap = window.localStorage.getItem(UNIQUE_VISITOR_TRIES_MAP_KEY);
      const parsedMap: Record<string, number> = rawMap ? JSON.parse(rawMap) : {};
      parsedMap[visitorId] = count;
      window.localStorage.setItem(UNIQUE_VISITOR_TRIES_MAP_KEY, JSON.stringify(parsedMap));
    } catch {
      // ignore
    }
    try {
      if (typeof document !== 'undefined') {
        document.cookie = `${UNIQUE_VISITOR_TRIES_COOKIE}=${encodeURIComponent(
          String(count)
        )}; max-age=31536000; path=/; SameSite=Lax`;
      }
    } catch {
      // ignore
    }
    try {
      window.dispatchEvent(new CustomEvent('jsc-ai-meal-scanner-tries-updated', { detail: { count } }));
    } catch {
      // ignore
    }
  };

  const [freeUserTestsUsed, setFreeUserTestsUsed] = useState<number>(() =>
    readUniqueVisitorTries(uniqueVisitorId)
  );
  const [allowViewingFinalVisitorResult, setAllowViewingFinalVisitorResult] = useState<boolean>(false);

  const resetAllFreeAiMealTriesToZero = () => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem('collett_free_ai_meal_tracker_tests_v1');
        window.localStorage.removeItem('jsc_unique_visitor_ai_meal_tries_map_v1');
        window.localStorage.setItem(FREE_AI_MEAL_TESTS_STORAGE_KEY, '0');
        window.localStorage.setItem(UNIQUE_VISITOR_TRIES_MAP_KEY, JSON.stringify({}));
        if (typeof document !== 'undefined') {
          document.cookie =
            'jsc_unique_visitor_ai_meal_tries_v1=0; max-age=0; path=/; SameSite=Lax';
          document.cookie = `${UNIQUE_VISITOR_TRIES_COOKIE}=0; max-age=31536000; path=/; SameSite=Lax`;
        }
        window.dispatchEvent(new CustomEvent('jsc-ai-meal-scanner-tries-updated', { detail: { count: 0 } }));
      } catch {
        // ignore
      }
    }
    setFreeUserTestsUsed(0);
    setAllowViewingFinalVisitorResult(false);
  };

  useEffect(() => {
    const handleGlobalResetEvent = () => {
      resetAllFreeAiMealTriesToZero();
    };
    window.addEventListener('jsc-ai-meal-tracker-access-reset', handleGlobalResetEvent);
    return () => {
      window.removeEventListener('jsc-ai-meal-tracker-access-reset', handleGlobalResetEvent);
    };
  }, []);

  const quotaUserKey = useMemo(
    () =>
      getClientQuotaUserKey(
        currentUserId,
        currentUser?.email || recognisedUserEmail
      ),
    [currentUserId, currentUser?.email, recognisedUserEmail]
  );
  const hasPrivilegedUnlimitedAccess =
    !basicAdminPreviewMode &&
    (isAdminOrDeveloper ||
      userAccessTier === 'paid' ||
      userAccessTier === 'paying_user');
  const isRegisteredFreeTrialActive =
    !basicAdminPreviewMode &&
    accessEval.reason === 'free_14_day_trial_active';
  const [hasSubmittedPendingRequest, setHasSubmittedPendingRequest] = useState<boolean>(false);
  const isAccessRequestPendingApproval =
    !basicAdminPreviewMode &&
    !canRecordMeals &&
    (accessEval.reason === 'locked_pending_request' ||
      accessEval.activeRequest?.status === 'pending' ||
      hasSubmittedPendingRequest);
  const isUnregisteredVisitor = !basicAdminPreviewMode && !isRegisteredUser;
  const effectiveQuotaTier = hasPrivilegedUnlimitedAccess
    ? 'unlimited'
    : isRegisteredFreeTrialActive
      ? 'free_14_day_trial'
      : 'unregistered_visitor';
  const [fairUsage, setFairUsage] = useState<FairUsageSnapshot | null>(null);

  useEffect(() => {
    let active = true;
    fetchFairUsageSnapshot(quotaUserKey, effectiveQuotaTier).then((snapshot) => {
      if (active && snapshot) {
        setFairUsage(snapshot);
      }
    });
    return () => {
      active = false;
    };
  }, [quotaUserKey, effectiveQuotaTier]);

  const hasUnlimitedAiUsage = hasPrivilegedUnlimitedAccess || isRegisteredFreeTrialActive;
  const isFreeTrialFairUsageTier = !hasPrivilegedUnlimitedAccess && isRegisteredFreeTrialActive;
  const effectiveDailyFairUsageLimit = hasUnlimitedAiUsage
    ? 999999
    : (fairUsage?.aiMealTracker.limitPerDay ?? 3);
  const dailyFairUsageUsed = fairUsage?.aiMealTracker.usedToday ?? 0;
  const dailyFairUsageRemaining = hasUnlimitedAiUsage
    ? 999999
    : (fairUsage?.aiMealTracker.remainingToday ??
      Math.max(0, effectiveDailyFairUsageLimit - dailyFairUsageUsed));
  const isDailyFairUsageBlocked = hasUnlimitedAiUsage
    ? false
    : isUnregisteredVisitor && fairUsage
      ? !fairUsage.aiMealTracker.allowed
      : false;

  const isFreeUserPreviewMode = !basicAdminPreviewMode && isUnregisteredVisitor;
  const {
    isBannerVisible: isVisitorTrialBannerVisible,
    config: visitorTrialBannerConfig,
  } = useVisitorTrialBannerVisibility(
    'meal-photo-ai',
    isFreeUserPreviewMode
  );
  const effectiveMaxFreeAiMealTests =
    visitorTrialBannerConfig.maxFreeTries || FREE_AI_MEAL_MAX_TESTS;

  const freeUserTestsRemaining = Math.max(0, effectiveMaxFreeAiMealTests - freeUserTestsUsed);

  // New visitors and unapproved free users must request 7-Day Free Access before using AI Meal Scanner & AI Meal Planner.
  const isVisitorOutOfFreeTries =
    isFreeUserPreviewMode && freeUserTestsRemaining <= 0 && !allowViewingFinalVisitorResult;
  void isVisitorOutOfFreeTries;
  const isMealSectionLockedForNewClients = basicAdminPreviewMode
    ? false
    : !canRecordMeals;

  // Access request modal
  const [showFree14DayOfferModal, setShowFree14DayOfferModal] = useState<boolean>(false);

  const consumeFreeUserTest = (): {
    allowed: boolean;
    usedNow: number;
    remainingNow: number;
  } => {
    if (canRecordMeals || basicAdminPreviewMode) {
      return { allowed: true, usedNow: 0, remainingNow: effectiveMaxFreeAiMealTests };
    }
    if (isAccessRequestPendingApproval) {
      setShowFree14DayOfferModal(true);
      setFeedbackNotice({
        type: 'warning',
        text: 'Your 7-Day Free Access request is pending approval. Once granted, you unlock 7 days of unlimited access to both the AI Meal Scanner and the AI Meal Planner.',
      });
      return { allowed: false, usedNow: effectiveMaxFreeAiMealTests, remainingNow: 0 };
    }
    setShowFree14DayOfferModal(true);
    setFeedbackNotice({
      type: 'warning',
      text: 'Please request 7-Day Free Access to unlock both the AI Meal Scanner and the AI Meal Planner.',
    });
    return { allowed: false, usedNow: effectiveMaxFreeAiMealTests, remainingNow: 0 };
  };
  void persistUniqueVisitorTries;
  const [trialRegName, setTrialRegName] = useState<string>(() => {
    const clean = (recognisedUserName || '').trim();
    if (
      !clean ||
      clean === 'Coach Craig Collett (Trainer Admin)' ||
      clean === 'Coach Craig Collett' ||
      clean === 'Jake Collett (Admin)' ||
      clean === 'Jake Collett' ||
      clean === 'Registered Member' ||
      clean === 'Free User'
    ) {
      return '';
    }
    return clean;
  });
  const [trialRegEmail, setTrialRegEmail] = useState<string>(
    recognisedUserEmail &&
      recognisedUserEmail !== 'free.user@collettpt.co.uk' &&
      recognisedUserEmail.toLowerCase() !== 'jsc.pt.performance@gmail.com'
      ? recognisedUserEmail
      : ''
  );
  const [trialRegGoalNote, setTrialRegGoalNote] = useState<string>(
    'Requesting access for a Free 1-Week Trial (AI Meal Scanner, AI Meal Planner, plus Run & Cycle Trackers for 7 days).'
  );
  const [trialRegError, setTrialRegError] = useState<string | null>(null);
  const [trialRegSuccessNotice, setTrialRegSuccessNotice] = useState<string | null>(null);
  const [isSubmittingTrialRequest, setIsSubmittingTrialRequest] = useState<boolean>(false);

  const handleRequest14DayAccessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrialRegError(null);
    setTrialRegSuccessNotice(null);

    const cleanEmail = trialRegEmail.trim().toLowerCase();
    const cleanName = trialRegName.trim() || cleanEmail.split('@')[0] || 'New Client';

    if (!isValidEmailAddress(cleanEmail)) {
      setTrialRegError(
        'Please enter a valid email address to request access for a Free 1-Week Trial.'
      );
      return;
    }

    setIsSubmittingTrialRequest(true);
    try {
      let verificationEmailSent = false;
      try {
        await requestNewClientRegistrationEmail(cleanEmail, cleanName, true);
        verificationEmailSent = true;
      } catch {
        // Account may already exist; still record cookie and 1-week trial request
      }
      setRegisteredUserCookie(cleanEmail, cleanName);

      const isAlreadyConfirmedUser = Boolean(
        currentUser?.emailVerified &&
          (currentUser.email || '').trim().toLowerCase() === cleanEmail
      );
      const createdReq = submitFreeVisitor14DayAccessRequest({
        uid: currentUser?.uid || `free_vis_${Date.now()}`,
        email: cleanEmail,
        displayName: cleanName,
        goalNote:
          trialRegGoalNote.trim() ||
          'Requested access for a Free 1-Week Trial (AI Meal Scanner, AI Meal Planner, Run & Cycle Trackers for 7 days).',
        preferredMode: 'combined',
        emailConfirmed: isAlreadyConfirmedUser,
      });

      saveFitnessTracker2Mode('combined');
      setHasSubmittedPendingRequest(createdReq.status === 'pending');
      setAccessVersion((v) => v + 1);
      setTrialRegSuccessNotice(
        createdReq.status === 'approved'
          ? `Your Free 7-Day Access for ${createdReq.email} has been automatically approved! Both the AI Meal Scanner and the AI Meal Planner are unlocked for 7 days.`
          : verificationEmailSent
            ? `A verification email has been sent to ${createdReq.email}. As soon as you confirm your email address and set your password, your 7-Day Free Access will be automatically approved for both the AI Meal Scanner and AI Meal Planner!`
            : `Your 7-Day Free Access request for ${createdReq.email} is now pending approval — confirm your email address to automatically approve and unlock both the AI Meal Scanner and AI Meal Planner for 7 days.`
      );
      setFeedbackNotice({
        type: 'success',
        text:
          createdReq.status === 'approved'
            ? `Free 7-Day Access automatically approved for ${cleanName}! Both the AI Meal Scanner and AI Meal Planner are active now.`
            : `Request submitted for ${cleanEmail}! Confirm your email address or wait for approval to unlock both the AI Meal Scanner and AI Meal Planner for 7 days.`,
      });
    } catch (err) {
      setTrialRegError(
        err instanceof Error ? err.message : 'Unable to submit Free 1-Week Trial request.'
      );
    } finally {
      setIsSubmittingTrialRequest(false);
    }
  };

  const handleOpenUnifiedSignIn = () => {
    setShowFree14DayOfferModal(false);
    onOpenAuthModal?.('signin');
  };

  const [isMobileOrTablet, setIsMobileOrTablet] = useState<boolean>(() =>
    detectPhoneOrTabletDevice()
  );
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [isRequestingCamera, setIsRequestingCamera] = useState<boolean>(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState<boolean>(false);

  useEffect(() => {
    const updateDeviceMode = () => {
      setIsMobileOrTablet(detectPhoneOrTabletDevice());
    };
    updateDeviceMode();
    window.addEventListener('resize', updateDeviceMode);
    const mql =
      typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
    if (mql && typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', updateDeviceMode);
    }
    return () => {
      window.removeEventListener('resize', updateDeviceMode);
      if (mql && typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', updateDeviceMode);
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
    };
  }, []);

  const readHydratedMealsForUser = (targetUserId?: string | null): RecordedAiMealEntry[] => {
    const clearedForUser =
      isAiMealTestDataClearedForUser(targetUserId) || isGlobalTestDataClearedFlagActive();
    const deletedSeedIds = getDeletedTestAiMealIdsForUser(targetUserId);
    const fresh28DaySeeds = buildRegistered28DayTestMeals().filter(
      (e) => !deletedSeedIds.has(e.id) && !isDefaultPepperoniPizzaRecord(e)
    );
    const todayIso = getIsoDateOffset(0);

    const isAllowedEntry = (entry: RecordedAiMealEntry): boolean => {
      if (isDefaultPepperoniPizzaRecord(entry)) return false;
      if (!isTestAiMealEntry(entry)) return true;
      const title = (entry.mealTitle || '').toLowerCase();
      return (
        !title.includes('berry & banana oats') &&
        !title.includes('chicken shawarma') &&
        !title.includes('salmon') &&
        !title.includes('teriyaki')
      );
    };

    const sanitizeEntry = (entry: RecordedAiMealEntry): RecordedAiMealEntry => ({
      ...entry,
      mealTitle: cleanCulinaryMealTitle(entry.mealTitle || ''),
      photoDataUrl: repairMealPhotoDataUrl(entry.photoDataUrl, entry.mealTitle),
    });

    if (typeof window !== 'undefined') {
      try {
        const savedV2 = window.localStorage.getItem(STORAGE_KEY_MEAL_LOGS);
        if (savedV2) {
          const parsedV2 = JSON.parse(savedV2);
          if (Array.isArray(parsedV2)) {
            const cleanedV2 = parsedV2
              .filter(
                (e: RecordedAiMealEntry) =>
                  isAllowedEntry(e) &&
                  !isDefaultPepperoniPizzaRecord(e) &&
                  !deletedSeedIds.has(e.id) &&
                  !(clearedForUser && isTestAiMealEntry(e))
              )
              .map(sanitizeEntry);

            if (clearedForUser) {
              return cleanedV2;
            }

            const hasCurrentV3SeedToday = cleanedV2.some(
              (e) => e.id.startsWith('seed28_v3_') && e.dateIso === todayIso
            );
            if (hasCurrentV3SeedToday) {
              return cleanedV2;
            }

            // Upgrade pre-v3 seeds, rollover calendar day, or restore seeds for newly registered user
            const customUserMeals = cleanedV2.filter((e) => !isTestAiMealEntry(e));
            return [...customUserMeals, ...fresh28DaySeeds];
          }
        }

        if (clearedForUser) {
          return [];
        }

        // Migrate any custom user-logged meals from v1 while upgrading seed data to the 28-day registered set
        const savedLegacy = window.localStorage.getItem(LEGACY_STORAGE_KEY_MEAL_LOGS);
        if (savedLegacy) {
          const parsedLegacy = JSON.parse(savedLegacy);
          if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
            const customLegacyMeals = parsedLegacy
              .filter(
                (entry: RecordedAiMealEntry) =>
                  isAllowedEntry(entry) && !isTestAiMealEntry(entry)
              )
              .map(sanitizeEntry);
            return clearedForUser ? customLegacyMeals : [...customLegacyMeals, ...fresh28DaySeeds];
          }
        }
      } catch {
        // ignore storage errors
      }
    }
    return clearedForUser ? [] : fresh28DaySeeds;
  };

  // Persistent Recorded Meals Over Time for Registered Users (28-day seeded dataset + user uploads)
  const [recordedMeals, setRecordedMeals] = useState<RecordedAiMealEntry[]>(() =>
    readHydratedMealsForUser(currentUserId)
  );

  // Daily Targets State (unified across AI Meal Scanner, AI Meal Tracker Pro, Fitness Hub & Client Profile)
  const [dailyTargets, setDailyTargets] = useState<DailyNutritionTargets>(() => {
    const unified = readUnifiedDailyMacroTargets(currentUserId);
    return {
      caloriesKcal: unified.caloriesKcal,
      proteinGrams: unified.proteinGrams,
      carbsGrams: unified.carbsGrams,
      fatGrams: unified.fatGrams,
      sugarMaxGrams: unified.sugarMaxGrams,
      saltMaxGrams: unified.saltMaxGrams,
      fibreMinGrams: unified.fibreMinGrams,
      caloriesAssumed: unified.caloriesAssumed,
      selectedWorkoutGoal: unified.selectedWorkoutGoal,
      selectedWorkoutGoalLabel: unified.selectedWorkoutGoalLabel,
    };
  });
  const [showTargetsEditor, setShowTargetsEditor] = useState<boolean>(false);

  // Longitudinal AI Assessment State
  const [longitudinalAssessment, setLongitudinalAssessment] =
    useState<LongitudinalAssessmentResult>(() => {
      if (typeof window !== 'undefined') {
        try {
          const saved = window.localStorage.getItem(STORAGE_KEY_ASSESSMENT);
          if (saved) {
            const parsed = JSON.parse(saved);
            const str = JSON.stringify(parsed);
            if (
              !str.includes('shawarma') &&
              !str.includes('teriyaki') &&
              !str.includes('Berry & Banana') &&
              !str.includes('salmon')
            ) {
              return parsed;
            }
          }
        } catch {
          // ignore
        }
      }
      if (isGlobalTestDataClearedFlagActive()) {
        return BLANK_CLEARED_LONGITUDINAL_ASSESSMENT;
      }
      return INITIAL_LONGITUDINAL_ASSESSMENT;
    });
  const [isGeneratingLongitudinal, setIsGeneratingLongitudinal] = useState<boolean>(false);

  // Active Upload / Photo Analysis Workbench State
  // By default, keep the Stone-Baked Pepperoni Pizza visual preview in view ONLY until the user uploads
  // their first plate image (never counted toward any client values). Once uploaded, persist the user's
  // latest uploaded plate image & associated data as the default and renew it on every subsequent upload.
  const initialPersistedUploadedPlate = useMemo(
    () => readPersistedUploadedPlateForUser(currentUserId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [hasUserUploadedPlate, setHasUserUploadedPlate] = useState<boolean>(() =>
    Boolean(initialPersistedUploadedPlate)
  );
  const [isViewingDefaultPepperoniPreview, setIsViewingDefaultPepperoniPreview] =
    useState<boolean>(() => !initialPersistedUploadedPlate);

  const [selectedDateIso, setSelectedDateIso] = useState<string>(
    () => initialPersistedUploadedPlate?.selectedDateIso || getIsoDateOffset(0)
  );
  const [selectedTimeLabel, setSelectedTimeLabel] = useState<string>(
    () => initialPersistedUploadedPlate?.selectedTimeLabel || '20:15'
  );
  const [selectedMealSlot, setSelectedMealSlot] = useState<MealSlotType>(
    () => initialPersistedUploadedPlate?.selectedMealSlot || 'Dinner'
  );
  const [detectedPhotoExifSummary, setDetectedPhotoExifSummary] = useState<string | null>(
    () => initialPersistedUploadedPlate?.detectedPhotoExifSummary ?? null
  );
  const [userContextHint, setUserContextHint] = useState<string>(
    () => initialPersistedUploadedPlate?.userContextHint || ''
  );
  const [photoDataUrl, setPhotoDataUrl] = useState<string>(
    () => initialPersistedUploadedPlate?.photoDataUrl || SAMPLE_PRESET_MEALS[0].photoDataUrl
  );
  const [photoMimeType, setPhotoMimeType] = useState<string>(
    () => initialPersistedUploadedPlate?.photoMimeType || 'image/jpeg'
  );
  const [uploadedFileLabel, setUploadedFileLabel] = useState<string>(
    () =>
      initialPersistedUploadedPlate?.uploadedFileLabel ||
      'Default Preview (Not Counted): Stone-Baked Pepperoni & Mozzarella Pizza'
  );

  // Active AI Assumptions & Correction Workbench State
  const [editingExistingMealId, setEditingExistingMealId] = useState<string | null>(null);
  const [mealTitle, setMealTitle] = useState<string>(
    () =>
      initialPersistedUploadedPlate?.mealTitle || SAMPLE_PRESET_MEALS[0].mockAnalysis.mealTitle
  );
  const [estimatedPortionGrams, setEstimatedPortionGrams] = useState<number>(
    () =>
      initialPersistedUploadedPlate?.estimatedPortionGrams ??
      SAMPLE_PRESET_MEALS[0].mockAnalysis.estimatedPortionGrams
  );
  const [aiConfidencePercent, setAiConfidencePercent] = useState<number>(
    () =>
      initialPersistedUploadedPlate?.aiConfidencePercent ??
      SAMPLE_PRESET_MEALS[0].mockAnalysis.aiConfidencePercent
  );
  const [assumptionSummary, setAssumptionSummary] = useState<string>(
    () =>
      initialPersistedUploadedPlate?.assumptionSummary ||
      SAMPLE_PRESET_MEALS[0].mockAnalysis.assumptionSummary
  );
  const [keyAssumptionsList, setKeyAssumptionsList] = useState<string[]>(
    () =>
      initialPersistedUploadedPlate?.keyAssumptionsList ||
      SAMPLE_PRESET_MEALS[0].mockAnalysis.keyAssumptionsList
  );
  const [ingredients, setIngredients] = useState<AssumedMealIngredient[]>(
    () =>
      initialPersistedUploadedPlate?.ingredients ||
      SAMPLE_PRESET_MEALS[0].mockAnalysis.ingredients
  );
  const [totals, setTotals] = useState<MealNutritionTotals>(
    () =>
      initialPersistedUploadedPlate?.totals || SAMPLE_PRESET_MEALS[0].mockAnalysis.totals
  );
  const [coachingAssessment, setCoachingAssessment] = useState<string>(
    () =>
      initialPersistedUploadedPlate?.coachingAssessment ||
      SAMPLE_PRESET_MEALS[0].mockAnalysis.coachingAssessment
  );
  const [suggestedSwapOrTweak, setSuggestedSwapOrTweak] = useState<string>(
    () =>
      initialPersistedUploadedPlate?.suggestedSwapOrTweak ||
      SAMPLE_PRESET_MEALS[0].mockAnalysis.suggestedSwapOrTweak
  );
  const [userCorrected, setUserCorrected] = useState<boolean>(
    () => Boolean(initialPersistedUploadedPlate?.userCorrected)
  );
  const [userCorrectionNote, setUserCorrectionNote] = useState<string>(
    () => initialPersistedUploadedPlate?.userCorrectionNote || ''
  );
  const [manualMacroOverride, setManualMacroOverride] = useState<boolean>(false);

  // New Ingredient Form State (for adding a missing ingredient when AI missed something)
  const [newIngName, setNewIngName] = useState<string>('');
  const [newIngWeightG, setNewIngWeightG] = useState<string>('50');
  const [newIngKcal, setNewIngKcal] = useState<string>('85');
  const [newIngSugarG, setNewIngSugarG] = useState<string>('1.5');
  const [newIngSaltG, setNewIngSaltG] = useState<string>('0.3');
  const [newIngProteinG, setNewIngProteinG] = useState<string>('6.0');
  const [newIngCarbsG, setNewIngCarbsG] = useState<string>('8.0');
  const [newIngFatG, setNewIngFatG] = useState<string>('3.0');

  // Loading & Feedback Banner States
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState<boolean>(false);
  const [isRecalculatingWithAi, setIsRecalculatingWithAi] = useState<boolean>(false);
  const [isSavingToLog, setIsSavingToLog] = useState<boolean>(false);
  const [feedbackNotice, setFeedbackNotice] = useState<{
    type: 'success' | 'info' | 'warning';
    text: string;
  } | null>(null);
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [timeframeFilter, setTimeframeFilter] = useState<MealLogTimeframe>('today_yesterday');
  const [categoryFilter, setCategoryFilter] = useState<MealCategoryFilter>('all');
  const [activePopupMeal, setActivePopupMeal] = useState<RecordedAiMealEntry | null>(null);
  const [logClientFilter, setLogClientFilter] = useState<string>('personal_only');
  const [showSharedNetworkMeals, setShowSharedNetworkMeals] = useState<boolean>(false);
  const [shareWithSquadTeam, setShareWithSquadTeam] = useState<boolean>(false);
  const [selectedNetworkMemberIds, setSelectedNetworkMemberIds] = useState<string[]>([]);
  const [lastSavedMealReceipt, setLastSavedMealReceipt] = useState<{
    id: string;
    mealTitle: string;
    caloriesKcal: number;
    proteinGrams: number;
    sugarGrams: number;
    saltGrams: number;
    dateIso: string;
    timeLabel: string;
    sharedWithSquad: boolean;
    sharedWithNames: string[];
    wasUpdated: boolean;
  } | null>(null);
  const [showFatBastardAlert, setShowFatBastardAlert] = useState<boolean>(false);
  const [detectedAsSnack, setDetectedAsSnack] = useState<boolean>(false);
  const [snackDetectionReason, setSnackDetectionReason] = useState<string>('');
  const [showSnackSavePrompt, setShowSnackSavePrompt] = useState<boolean>(false);
  const [hasSnackClassificationToggle, setHasSnackClassificationToggle] = useState<boolean>(false);
  const [isSnackBannerDropdownOpen, setIsSnackBannerDropdownOpen] = useState<boolean>(false);
  const [confirmDeleteAllTestMeals, setConfirmDeleteAllTestMeals] = useState<boolean>(false);
  const [persistedUploadCount, setPersistedUploadCount] = useState<number>(() =>
    getPersistedUserMealUploadCount(currentUserId)
  );
  const isInternalPersistRef = useRef<boolean>(false);
  const prevCaloriesRef = useRef<number>(totals.caloriesKcal);
  const lastAutoFatBastardTriggerRef = useRef<number>(0);

  const triggerFatBastardAlertIfEligible = () => {
    if (!isFatBastardAllowed) return;
    const now = Date.now();
    if (now - lastAutoFatBastardTriggerRef.current < 500) return;
    const rule = loadAutomatedPopupConfig().rules?.fat_bastard_meal_alert;
    if (rule && !doesPopupPassFrequencyCheck(rule)) return;
    lastAutoFatBastardTriggerRef.current = now;
    recordPopupImpression('fat_bastard_meal_alert');
    setShowFatBastardAlert(true);
  };

  const networkPeers = useMemo(() => {
    return members.filter((m) => m.uid && m.uid !== currentUserId);
  }, [members, currentUserId]);

  const toggleSelectNetworkMember = (uid: string) => {
    setSelectedNetworkMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  // Trigger Fat Bastard Alert whenever meal calories are increased above threshold (when Popup is enabled in Admin -> Popups)
  useEffect(() => {
    if (!isFatBastardAllowed || isViewingDefaultPepperoniPreview) {
      setShowFatBastardAlert(false);
      prevCaloriesRef.current = totals.caloriesKcal;
      return;
    }
    const prevKcal = prevCaloriesRef.current;
    if (totals.caloriesKcal > fatBastardCalorieThreshold && totals.caloriesKcal > prevKcal) {
      triggerFatBastardAlertIfEligible();
    }
    prevCaloriesRef.current = totals.caloriesKcal;
  }, [totals.caloriesKcal, isFatBastardAllowed, fatBastardCalorieThreshold, isViewingDefaultPepperoniPreview]);

  // Respect optional autoCloseSeconds rule configured in Admin -> Popups
  useEffect(() => {
    if (!showFatBastardAlert) return;
    const rule = loadAutomatedPopupConfig().rules?.fat_bastard_meal_alert;
    if (rule && rule.autoCloseSeconds > 0) {
      const tid = window.setTimeout(() => setShowFatBastardAlert(false), rule.autoCloseSeconds * 1000);
      return () => window.clearTimeout(tid);
    }
  }, [showFatBastardAlert]);

  // Safe helper so large base64 meal photos never cause localStorage QuotaExceededError
  const persistMealLogsSafely = (mealsToPersist: RecordedAiMealEntry[]) => {
    if (typeof window === 'undefined') return;
    const sanitizedMeals = mealsToPersist.filter((m) => !isDefaultPepperoniPizzaRecord(m));
    try {
      window.localStorage.setItem(STORAGE_KEY_MEAL_LOGS, JSON.stringify(sanitizedMeals));
    } catch {
      try {
        const compactMeals = sanitizedMeals.map((m, idx) => ({
          ...m,
          photoDataUrl:
            m.photoDataUrl.startsWith('/assets/') || (idx < 3 && m.photoDataUrl.length < 180000)
              ? m.photoDataUrl
              : createSampleMealSvgDataUrl(
                  m.mealTitle,
                  `${m.totals.caloriesKcal} KCAL · PERSONAL LOG`,
                  '#0f172a',
                  '#1e293b',
                  '#f43f5e'
                ),
        }));
        window.localStorage.setItem(STORAGE_KEY_MEAL_LOGS, JSON.stringify(compactMeals));
      } catch {
        // ignore storage fallback error
      }
    }
    isInternalPersistRef.current = true;
    notifyClientAiMealsUpdated();
    isInternalPersistRef.current = false;
  };

  // Visual-only default Pepperoni Pizza preview loader (never counted toward any client values)
  const applyDefaultPepperoniPreviewToWorkbench = () => {
    const defaultPizza = SAMPLE_PRESET_MEALS[0];
    setIsViewingDefaultPepperoniPreview(true);
    setEditingExistingMealId(null);
    setSelectedDateIso(getIsoDateOffset(0));
    setSelectedTimeLabel('20:15');
    setSelectedMealSlot(defaultPizza.mealSlot);
    setDetectedPhotoExifSummary(null);
    setUserContextHint('');
    setPhotoDataUrl(defaultPizza.photoDataUrl);
    setPhotoMimeType('image/jpeg');
    setUploadedFileLabel('Default Preview (Not Counted): Stone-Baked Pepperoni & Mozzarella Pizza');
    setMealTitle(defaultPizza.mockAnalysis.mealTitle);
    setEstimatedPortionGrams(defaultPizza.mockAnalysis.estimatedPortionGrams);
    setAiConfidencePercent(defaultPizza.mockAnalysis.aiConfidencePercent);
    setAssumptionSummary(defaultPizza.mockAnalysis.assumptionSummary);
    setKeyAssumptionsList([...defaultPizza.mockAnalysis.keyAssumptionsList]);
    setIngredients(defaultPizza.mockAnalysis.ingredients.map((i) => ({ ...i })));
    setTotals({ ...defaultPizza.mockAnalysis.totals });
    setCoachingAssessment(defaultPizza.mockAnalysis.coachingAssessment);
    setSuggestedSwapOrTweak(defaultPizza.mockAnalysis.suggestedSwapOrTweak);
    setUserCorrected(false);
    setUserCorrectionNote('');
    setShowFatBastardAlert(false);
    setDetectedAsSnack(false);
    setSnackDetectionReason('');
    setShowSnackSavePrompt(false);
    setHasSnackClassificationToggle(false);
    setIsSnackBannerDropdownOpen(false);
  };

  // Restore the user's latest persisted uploaded plate into the workbench
  const applyPersistedPlateToWorkbench = (persisted: PersistedUploadedPlateWorkbench) => {
    setHasUserUploadedPlate(true);
    setIsViewingDefaultPepperoniPreview(false);
    setEditingExistingMealId(null);
    setSelectedDateIso(persisted.selectedDateIso || getIsoDateOffset(0));
    setSelectedTimeLabel(persisted.selectedTimeLabel || '12:30');
    setSelectedMealSlot(persisted.selectedMealSlot || 'Lunch');
    setDetectedPhotoExifSummary(persisted.detectedPhotoExifSummary ?? null);
    setUserContextHint(persisted.userContextHint || '');
    setPhotoDataUrl(persisted.photoDataUrl);
    setPhotoMimeType(persisted.photoMimeType || 'image/jpeg');
    setUploadedFileLabel(persisted.uploadedFileLabel || 'Uploaded Plate Image');
    setMealTitle(persisted.mealTitle);
    setEstimatedPortionGrams(persisted.estimatedPortionGrams);
    setAiConfidencePercent(persisted.aiConfidencePercent);
    setAssumptionSummary(persisted.assumptionSummary);
    setKeyAssumptionsList([...persisted.keyAssumptionsList]);
    setIngredients(persisted.ingredients.map((i) => ({ ...i })));
    setTotals({ ...persisted.totals });
    setCoachingAssessment(persisted.coachingAssessment);
    setSuggestedSwapOrTweak(persisted.suggestedSwapOrTweak);
    setUserCorrected(Boolean(persisted.userCorrected));
    setUserCorrectionNote(persisted.userCorrectionNote || '');
  };

  // Delete any Stone-Baked Pepperoni Pizza records across local meal logs, localStorage, and synced Fitness Hub schedules
  const purgePepperoniFromAllRecords = () => {
    setRecordedMeals((prev) => {
      const cleaned = prev.filter((m) => !isDefaultPepperoniPizzaRecord(m));
      if (cleaned.length !== prev.length) {
        persistMealLogsSafely(cleaned);
      }
      return cleaned;
    });
    purgePepperoniPizzaFromStoredAiMeals();
    if (onDeletePersonalMealSchedule && personalMealSchedules.length > 0) {
      personalMealSchedules.forEach((sched) => {
        if (
          isDefaultPepperoniPizzaRecord({
            id: sched.id,
            mealTitle: sched.scheduleTitle,
            photoDataUrl: sched.photoDataUrl,
          })
        ) {
          void onDeletePersonalMealSchedule(sched.id);
        }
      });
    }
  };

  // Persist recorded meals & targets to localStorage
  useEffect(() => {
    persistMealLogsSafely(recordedMeals);
  }, [recordedMeals]);

  // Ensure any legacy Stone-Baked Pepperoni Pizza record is purged on mount so it never counts toward client values
  useEffect(() => {
    purgePepperoniFromAllRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Automatically persist and renew the user's latest uploaded plate image & associated data as the default
  useEffect(() => {
    if (
      !hasUserUploadedPlate ||
      isViewingDefaultPepperoniPreview ||
      Boolean(editingExistingMealId) ||
      isAnalyzingPhoto ||
      !photoDataUrl ||
      photoDataUrl.trim().length === 0 ||
      uploadedFileLabel.startsWith('Sample Meal Photo:') ||
      uploadedFileLabel.startsWith('Default Preview') ||
      mealTitle.startsWith('Recognising ') ||
      isDefaultPepperoniPizzaRecord({ mealTitle, photoDataUrl })
    ) {
      return;
    }

    savePersistedUploadedPlateForUser(currentUserId, {
      photoDataUrl,
      photoMimeType,
      uploadedFileLabel,
      selectedDateIso,
      selectedTimeLabel,
      selectedMealSlot,
      detectedPhotoExifSummary,
      userContextHint,
      mealTitle,
      estimatedPortionGrams,
      aiConfidencePercent,
      assumptionSummary,
      keyAssumptionsList,
      ingredients,
      totals,
      coachingAssessment,
      suggestedSwapOrTweak,
      userCorrected,
      userCorrectionNote,
      updatedAtMs: Date.now(),
    });
  }, [
    currentUserId,
    hasUserUploadedPlate,
    isViewingDefaultPepperoniPreview,
    editingExistingMealId,
    isAnalyzingPhoto,
    photoDataUrl,
    photoMimeType,
    uploadedFileLabel,
    selectedDateIso,
    selectedTimeLabel,
    selectedMealSlot,
    detectedPhotoExifSummary,
    userContextHint,
    mealTitle,
    estimatedPortionGrams,
    aiConfidencePercent,
    assumptionSummary,
    keyAssumptionsList,
    ingredients,
    totals,
    coachingAssessment,
    suggestedSwapOrTweak,
    userCorrected,
    userCorrectionNote,
  ]);

  // Re-hydrate when user registers / changes account or when Your Profile clears/reinstates test AI meal data
  useEffect(() => {
    setPersistedUploadCount(getPersistedUserMealUploadCount(currentUserId));
    setRecordedMeals(readHydratedMealsForUser(currentUserId));
    const persistedPlate = readPersistedUploadedPlateForUser(currentUserId);
    if (persistedPlate) {
      applyPersistedPlateToWorkbench(persistedPlate);
    } else {
      setHasUserUploadedPlate(false);
      applyDefaultPepperoniPreviewToWorkbench();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, isRegisteredUser]);

  useEffect(() => {
    const consumeRecentProLoggedMealNotice = () => {
      try {
        const rawMeta = window.localStorage.getItem(LAST_PRO_LOGGED_MEAL_META_KEY);
        if (!rawMeta) return;
        const parsedMeta = JSON.parse(rawMeta) as {
          mealTitle?: string;
          dateIso?: string;
          timeLabel?: string;
          mealSlot?: string;
          loggedAtMs?: number;
        };
        if (parsedMeta?.loggedAtMs && Date.now() - parsedMeta.loggedAtMs < 60000) {
          window.localStorage.removeItem(LAST_PRO_LOGGED_MEAL_META_KEY);
          setCategoryFilter('all');
          setDateFilter('all');
          setFeedbackNotice({
            type: 'success',
            text: `Recorded "${parsedMeta.mealTitle || 'Meal'}" for ${
              parsedMeta.dateIso ? formatDateDdMmYyyy(parsedMeta.dateIso) : 'selected day'
            } (${parsedMeta.mealSlot || 'Meal'} · ${parsedMeta.timeLabel || ''}) into your Personal & Network Shared Meal Log below.`,
          });
          setTimeout(() => {
            document
              .getElementById('personal-network-meal-log')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 120);
        }
      } catch {
        // ignore
      }
    };

    consumeRecentProLoggedMealNotice();

    const handleExternalMealsSync = () => {
      if (isInternalPersistRef.current) return;
      setPersistedUploadCount(getPersistedUserMealUploadCount(currentUserId));
      setRecordedMeals(readHydratedMealsForUser(currentUserId));
      consumeRecentProLoggedMealNotice();
    };

    const handleAllTestDataCleared = () => {
      clearPersistedUploadedPlateForUser(currentUserId);
      setHasUserUploadedPlate(false);
      setRecordedMeals([]);
      setPersistedUploadCount(0);
      setLongitudinalAssessment(BLANK_CLEARED_LONGITUDINAL_ASSESSMENT);
      setDailyTargets({
        caloriesKcal: 0,
        proteinGrams: 0,
        carbsGrams: 0,
        fatGrams: 0,
        sugarMaxGrams: 0,
        saltMaxGrams: 0,
        fibreMinGrams: 0,
        caloriesAssumed: false,
        selectedWorkoutGoal: null,
        selectedWorkoutGoalLabel: null,
      });
      setLastSavedMealReceipt(null);
      setActivePopupMeal(null);
      applyDefaultPepperoniPreviewToWorkbench();
    };

    window.addEventListener(AI_MEALS_UPDATED_EVENT, handleExternalMealsSync);
    window.addEventListener(ALL_TEST_DATA_CLEARED_EVENT, handleAllTestDataCleared);
    return () => {
      window.removeEventListener(AI_MEALS_UPDATED_EVENT, handleExternalMealsSync);
      window.removeEventListener(ALL_TEST_DATA_CLEARED_EVENT, handleAllTestDataCleared);
    };
  }, [currentUserId]);

  const customUserSavedMealsCount = useMemo(
    () =>
      recordedMeals.filter(
        (m) =>
          !isTestAiMealEntry(m) &&
          (!m.recordedByUserId ||
            m.recordedByUserId === currentUserId ||
            m.recordedByUserId === 'client_personal_log')
      ).length,
    [recordedMeals, currentUserId]
  );

  const userUploadedMealsCount = Math.max(persistedUploadCount, customUserSavedMealsCount);

  const testMealsInLogCount = useMemo(
    () => recordedMeals.filter((m) => isTestAiMealEntry(m)).length,
    [recordedMeals]
  );

  const canReinstateClearedTestMeals = useMemo(
    () => testMealsInLogCount === 0 && hasRestorableAiMealTestDataForUser(currentUserId),
    [testMealsInLogCount, currentUserId, recordedMeals.length]
  );

  // Free users and visitors who haven't signed in yet can always adjust the Active Workout Goal
  // to preview changes to the Assumed Nutritional Content daily goals.
  // The Fitness Goal is ONLY fixed for signed-in non-free users who have completed the questionnaire.
  const isFreeOrUnsignedInUser = useMemo(
    () =>
      Boolean(
        basicAdminPreviewMode ||
          userAccessTier === 'free' ||
          !isSignedIn ||
          !currentUser ||
          !currentUser.uid ||
          currentUser.uid === 'collett_free_user_uid' ||
          currentUser.uid === 'client_personal_log' ||
          currentUser.uid === 'visitor_local' ||
          !currentUser.email ||
          currentUser.email.trim().toLowerCase() === 'free.user@collettpt.co.uk'
      ),
    [basicAdminPreviewMode, userAccessTier, isSignedIn, currentUser]
  );

  const [questionnaireGoalInfo, setQuestionnaireGoalInfo] =
    useState<CompletedQuestionnaireGoalInfo>(() =>
      getLastCompletedQuestionnaireInfo(currentUserId)
    );
  const [questionnaireLockedGoalPrompt, setQuestionnaireLockedGoalPrompt] = useState<{
    attemptedGoalLabel: string;
    fixedGoalLabel: string;
    questionnaireSource: string | null;
  } | null>(null);
  const [clickedSummaryDayIso, setClickedSummaryDayIso] = useState<string | null>(null);

  const isGoalFixedByQuestionnaire = Boolean(
    !isFreeOrUnsignedInUser && questionnaireGoalInfo.completed
  );

  useEffect(() => {
    const handleMacroSync = () => {
      const latestQuestionnaire = getLastCompletedQuestionnaireInfo(currentUserId);
      setQuestionnaireGoalInfo(latestQuestionnaire);
      const shouldLock = Boolean(!isFreeOrUnsignedInUser && latestQuestionnaire.completed);
      const unified = readUnifiedDailyMacroTargets(currentUserId, {
        lockToQuestionnaire: shouldLock,
      });
      setDailyTargets({
        caloriesKcal: unified.caloriesKcal,
        proteinGrams: unified.proteinGrams,
        carbsGrams: unified.carbsGrams,
        fatGrams: unified.fatGrams,
        sugarMaxGrams: unified.sugarMaxGrams,
        saltMaxGrams: unified.saltMaxGrams,
        fibreMinGrams: unified.fibreMinGrams,
        caloriesAssumed: unified.caloriesAssumed,
        selectedWorkoutGoal:
          shouldLock && latestQuestionnaire.workoutGoalType
            ? latestQuestionnaire.workoutGoalType
            : unified.selectedWorkoutGoal,
        selectedWorkoutGoalLabel:
          shouldLock && latestQuestionnaire.workoutGoalLabel
            ? latestQuestionnaire.workoutGoalLabel
            : unified.selectedWorkoutGoalLabel,
      });
    };
    handleMacroSync();
    window.addEventListener('collett-macro-targets-updated', handleMacroSync);
    window.addEventListener('collett-goal-macro-profile-updated', handleMacroSync);
    window.addEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, handleMacroSync);
    window.addEventListener('storage', handleMacroSync);
    return () => {
      window.removeEventListener('collett-macro-targets-updated', handleMacroSync);
      window.removeEventListener('collett-goal-macro-profile-updated', handleMacroSync);
      window.removeEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, handleMacroSync);
      window.removeEventListener('storage', handleMacroSync);
    };
  }, [currentUserId, isFreeOrUnsignedInUser]);

  const handleConfirmReopenLastQuestionnaire = () => {
    const sourceToReopen =
      questionnaireLockedGoalPrompt?.questionnaireSource || questionnaireGoalInfo.source;
    setQuestionnaireLockedGoalPrompt(null);
    if (onReopenLastQuestionnaire) {
      onReopenLastQuestionnaire(sourceToReopen);
      return;
    }
    if (sourceToReopen === 'macro_goal_questionnaire') {
      triggerMacroGoalQuestionnaire({
        triggerSource: 'manual',
        forceOpen: true,
        clientName: currentUserName || '',
      });
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('collett-open-goals-discovery-modal', {
          detail: { reopenSaved: true },
        })
      );
    }
  };

  const handleSelectWorkoutGoal = (goalType: PrimaryGoalType) => {
    const goalOption =
      WORKOUT_GOAL_SELECTOR_OPTIONS.find((g) => g.id === goalType) ||
      WORKOUT_GOAL_SELECTOR_OPTIONS[2];

    const latestQuestionnaire = getLastCompletedQuestionnaireInfo(currentUserId);
    if (!isFreeOrUnsignedInUser && latestQuestionnaire.completed) {
      setQuestionnaireGoalInfo(latestQuestionnaire);
      const fixedLabel =
        latestQuestionnaire.workoutGoalLabel ||
        dailyTargets.selectedWorkoutGoalLabel ||
        clientGoal ||
        'Completed Questionnaire Goal';
      setQuestionnaireLockedGoalPrompt({
        attemptedGoalLabel: goalOption.label,
        fixedGoalLabel: fixedLabel,
        questionnaireSource: latestQuestionnaire.source,
      });
      return;
    }

    const updated = applySelectedWorkoutGoalAssumedCalories(goalType, {
      userId: currentUserId,
      weeklyWorkoutTarget: goalOption.defaultTrainingDaysPerWeek,
      source: 'ai_meal_tracker_goal_selector',
      allowGoalOverride: isFreeOrUnsignedInUser,
    });
    applyGoalAssumedWorkoutScheduleToStore({
      uid: currentUserId || 'collett_personal_user',
      secondaryUids: ['collett_personal_user', 'client_personal_log'],
      displayName: currentUserName || undefined,
      memberGoal: goalOption.memberGoalCategory,
      workoutGoalType: goalType,
      weeklySessionsCount: goalOption.defaultTrainingDaysPerWeek,
      targetDailyCalories: updated.caloriesKcal,
      targetProteinGrams: updated.proteinGrams,
      targetCarbsGrams: updated.carbsGrams,
      targetFatGrams: updated.fatGrams,
      source: 'ai_meal_tracker_goal_selector',
      markBaselineSuggested: false,
    });
    setDailyTargets({
      caloriesKcal: updated.caloriesKcal,
      proteinGrams: updated.proteinGrams,
      carbsGrams: updated.carbsGrams,
      fatGrams: updated.fatGrams,
      sugarMaxGrams: updated.sugarMaxGrams,
      saltMaxGrams: updated.saltMaxGrams,
      fibreMinGrams: updated.fibreMinGrams,
      caloriesAssumed: true,
      selectedWorkoutGoal: updated.selectedWorkoutGoal,
      selectedWorkoutGoalLabel: updated.selectedWorkoutGoalLabel,
    });
    setFeedbackNotice({
      type: 'success',
      text: `Workout Goal set to "${goalOption.label}" — required daily intake assumed at ${updated.caloriesKcal} kcal (${updated.proteinGrams}g protein · ${updated.carbsGrams}g carbs · ${updated.fatGrams}g fat) and synced with your Workout Schedule.`,
    });
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          STORAGE_KEY_ASSESSMENT,
          JSON.stringify(longitudinalAssessment)
        );
      } catch {
        // ignore
      }
    }
  }, [longitudinalAssessment]);

  // Load a sample preset meal and optionally trigger AI analysis
  const handleSelectSamplePreset = (preset: SamplePresetMeal) => {
    const testCheck = consumeFreeUserTest();
    if (!testCheck.allowed) {
      return;
    }
    const isPizzaPreset = preset.id === 'stone_baked_pizza';
    setIsViewingDefaultPepperoniPreview(isPizzaPreset);
    setEditingExistingMealId(null);
    setSelectedMealSlot(preset.mealSlot);
    setUserContextHint(preset.userHint);
    setPhotoDataUrl(preset.photoDataUrl);
    setUploadedFileLabel(
      isPizzaPreset
        ? 'Default Preview (Not Counted): Stone-Baked Pepperoni & Mozzarella Pizza'
        : `Sample Meal Photo: ${preset.label}`
    );
    setMealTitle(preset.mockAnalysis.mealTitle);
    setEstimatedPortionGrams(preset.mockAnalysis.estimatedPortionGrams);
    setAiConfidencePercent(preset.mockAnalysis.aiConfidencePercent);
    setAssumptionSummary(preset.mockAnalysis.assumptionSummary);
    setKeyAssumptionsList(preset.mockAnalysis.keyAssumptionsList);
    setIngredients(preset.mockAnalysis.ingredients.map((i) => ({ ...i })));
    setTotals({ ...preset.mockAnalysis.totals });
    setCoachingAssessment(preset.mockAnalysis.coachingAssessment);
    setSuggestedSwapOrTweak(preset.mockAnalysis.suggestedSwapOrTweak);
    setUserCorrected(false);
    setUserCorrectionNote('');
    setDetectedAsSnack(false);
    setSnackDetectionReason('');
    setShowSnackSavePrompt(false);
    setHasSnackClassificationToggle(false);
    setIsSnackBannerDropdownOpen(false);
    setFeedbackNotice({
      type: 'info',
      text: isPizzaPreset
        ? 'Loaded Stone-Baked Pepperoni & Mozzarella Pizza preview (visual preview only — never counted toward client values). Upload your own plate image to replace it.'
        : isFreeUserPreviewMode
          ? `Free Test ${testCheck.usedNow} of ${FREE_AI_MEAL_MAX_TESTS} Used (${testCheck.remainingNow} remaining): Loaded "${preset.label}" with AI ingredient assumptions.`
          : `Loaded "${preset.label}" with AI ingredient assumptions. Click "Analyse Meal Photo with AI" for live vision analysis, or edit any wrong assumptions below.`,
    });
    if (
      !isPizzaPreset &&
      isFatBastardAllowed &&
      preset.mockAnalysis.totals.caloriesKcal > fatBastardCalorieThreshold
    ) {
      triggerFatBastardAlertIfEligible();
    }
  };

  const stopLiveCameraStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setIsCameraOpen(false);
    setIsRequestingCamera(false);
  };

  const handleOpenMobileTabletCamera = async (
    preferredFacing: 'environment' | 'user' = cameraFacingMode
  ) => {
    if (!isMobileOrTablet) return;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      cameraInputRef.current?.click();
      return;
    }

    setIsRequestingCamera(true);
    setFeedbackNotice({
      type: 'info',
      text: 'Requesting camera access on your phone/tablet — please allow camera permission when prompted...',
    });

    try {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: preferredFacing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      mediaStreamRef.current = stream;
      setCameraFacingMode(preferredFacing);
      setIsCameraOpen(true);
      setIsRequestingCamera(false);
      setFeedbackNotice({
        type: 'info',
        text: 'Camera active! Frame your meal plate and tap "Snap Meal Photo" below.',
      });

      setTimeout(() => {
        if (liveVideoRef.current && mediaStreamRef.current) {
          liveVideoRef.current.srcObject = mediaStreamRef.current;
          liveVideoRef.current.play().catch(() => {
            // ignore autoplay promise rejection
          });
        }
      }, 50);
    } catch {
      setIsRequestingCamera(false);
      setIsCameraOpen(false);
      setFeedbackNotice({
        type: 'warning',
        text: 'Browser live camera access was declined or unavailable — opening your device camera capture instead.',
      });
      cameraInputRef.current?.click();
    }
  };

  const handleCaptureFrameFromLiveCamera = async () => {
    const videoEl = liveVideoRef.current;
    if (!videoEl) return;

    const rawW = videoEl.videoWidth || 640;
    const rawH = videoEl.videoHeight || 420;
    const maxDim = Math.max(rawW, rawH);
    const scale = maxDim > 512 ? 512 / maxDim : 1;
    const w = Math.max(1, Math.round(rawW * scale));
    const h = Math.max(1, Math.round(rawH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(videoEl, 0, 0, w, h);
    const capturedDataUrl = canvas.toDataURL('image/jpeg', 0.78);

    stopLiveCameraStream();
    clientAnalysisCache.clear();
    setIsViewingDefaultPepperoniPreview(false);
    setHasUserUploadedPlate(true);
    purgePepperoniFromAllRecords();
    setEditingExistingMealId(null);
    setUserCorrected(false);
    setUserCorrectionNote('');
    setIngredients([]);
    setTotals({
      caloriesKcal: 0,
      sugarGrams: 0,
      saltGrams: 0,
      proteinGrams: 0,
      carbsGrams: 0,
      fatGrams: 0,
      satFatGrams: 0,
      fibreGrams: 0,
    });
    setKeyAssumptionsList([]);
    setCoachingAssessment('');
    setSuggestedSwapOrTweak('');
    setShowFatBastardAlert(false);
    setDetectedAsSnack(false);
    setSnackDetectionReason('');
    setShowSnackSavePrompt(false);
    setHasSnackClassificationToggle(false);
    setIsSnackBannerDropdownOpen(false);
    setPersistedUploadCount(incrementPersistedUserMealUploadCount(currentUserId));

    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const timeStamp = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const assumedSlot = assumeMealSlotFromTimeLabel(timeStamp);
    setSelectedDateIso(todayIso);
    setSelectedTimeLabel(timeStamp);
    setSelectedMealSlot(assumedSlot);
    setDetectedPhotoExifSummary(
      `Camera Capture Timestamp (${todayIso} at ${timeStamp}) → Assumed ${assumedSlot}`
    );
    setUploadedFileLabel(`Camera Capture (${timeStamp})`);
    setPhotoDataUrl(capturedDataUrl);
    setPhotoMimeType('image/jpeg');
    setUserContextHint('');
    setMealTitle('Recognising Photographed Dish...');

    await runGeminiPhotoAnalysis(capturedDataUrl, 'image/jpeg', assumedSlot, '');
  };

  // Handle user uploading or photographing a meal
  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopLiveCameraStream();
    clientAnalysisCache.clear();
    setIsViewingDefaultPepperoniPreview(false);
    setHasUserUploadedPlate(true);
    purgePepperoniFromAllRecords();
    setEditingExistingMealId(null);
    setUserCorrected(false);
    setUserCorrectionNote('');
    setIngredients([]);
    setTotals({
      caloriesKcal: 0,
      sugarGrams: 0,
      saltGrams: 0,
      proteinGrams: 0,
      carbsGrams: 0,
      fatGrams: 0,
      satFatGrams: 0,
      fibreGrams: 0,
    });
    setKeyAssumptionsList([]);
    setCoachingAssessment('');
    setSuggestedSwapOrTweak('');
    setShowFatBastardAlert(false);
    setDetectedAsSnack(false);
    setSnackDetectionReason('');
    setShowSnackSavePrompt(false);
    setHasSnackClassificationToggle(false);
    setIsSnackBannerDropdownOpen(false);
    setPersistedUploadCount(incrementPersistedUserMealUploadCount(currentUserId));
    setUploadedFileLabel(file.name);

    try {
      const [exifInfo, compressed] = await Promise.all([
        extractMealPhotoTimestampAndSlot(file),
        compressImageFileToDataUrl(file),
      ]);
      const { dataUrl, mimeType } = compressed;
      const validDataUrl = dataUrl || '';
      if (!validDataUrl) {
        setFeedbackNotice({
          type: 'warning',
          text: 'Could not read image file. Please try another meal photo.',
        });
        return;
      }
      setPhotoDataUrl(validDataUrl);
      setPhotoMimeType(mimeType);

      // Prepopulate Meal Date, Time, and assumed Meal Slot from original photo EXIF / timestamp
      setSelectedDateIso(exifInfo.dateIso);
      setSelectedTimeLabel(exifInfo.timeLabel);
      setSelectedMealSlot(exifInfo.assumedMealSlot);
      setDetectedPhotoExifSummary(
        `${exifInfo.sourceDescription} → Assumed ${exifInfo.assumedMealSlot}`
      );

      // Only extract helpful hints from the filename if it contains genuine culinary/food/snack keywords.
      // Ignore camera, phone, WhatsApp, timestamp, UUID, or generic system filenames so the AI
      // inspects the actual plated visual items without filename noise or spurious labels.
      const FOOD_WORD_PATTERN =
        /\b(chicken|beef|steak|salmon|fish|cod|tuna|prawn|prawns|turkey|pork|bacon|egg|eggs|scrambled|poached|omelette|pizza|burger|pasta|spaghetti|rice|noodle|noodles|salad|wrap|sandwich|curry|stew|soup|oat|oats|oatmeal|porridge|pancake|pancakes|yogurt|avocado|smoothie|shake|protein|toast|sourdough|sirloin|ribeye|roast|bar|flapjack|granola|cereal|crisps|chips|biscuit|biscuits|cookie|cookies|chocolate|nuts|almond|almonds|banana|apple|fruit|snack|pretzel|pretzels|popcorn|ricecake|muffin|croissant)\b/i;

      let cleanHint = '';
      if (FOOD_WORD_PATTERN.test(file.name)) {
        const rawBaseName = file.name
          .replace(/\.[^/.]+$/, '')
          .replace(/[_-]+/g, ' ')
          .replace(
            /\b(img|dsc|pxl|screenshot|whatsapp|image|photo|pic|download|capture|untitled|file|fullsizeoutput|wa\d+)\b/gi,
            ' '
          )
          .replace(/\b\d+\b/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        cleanHint = rawBaseName.length > 2 ? rawBaseName : '';
      }
      setUserContextHint(cleanHint);
      setMealTitle('Recognising Uploaded Dish...');
      setAssumptionSummary(
        `Prepopulated Meal Date (${formatDateDdMmYyyy(exifInfo.dateIso)}), Time (${exifInfo.timeLabel}), and assumed "${exifInfo.assumedMealSlot}" from your photo metadata. JSC-PT AI is now inspecting the dish...`
      );

      // Automatically run AI analysis on the newly photographed/uploaded meal using the EXIF-assumed meal slot
      await runGeminiPhotoAnalysis(
        validDataUrl,
        mimeType,
        exifInfo.assumedMealSlot,
        cleanHint,
        true
      );
    } catch (uploadErr) {
      setFeedbackNotice({
        type: 'warning',
        text:
          uploadErr instanceof Error && uploadErr.message
            ? uploadErr.message
            : 'Could not read image file. Please try another JPEG or PNG meal photo.',
      });
    } finally {
      e.target.value = '';
    }
  };

  // Populate tracker from a scanned food/drink barcode
  const handleBarcodeMealResolved = (result: ScannedBarcodeMealResult) => {
    const testCheck = consumeFreeUserTest();
    if (!testCheck.allowed) {
      return;
    }
    stopLiveCameraStream();
    clientAnalysisCache.clear();
    setEditingExistingMealId(null);
    setUserCorrected(false);
    setUserCorrectionNote('');
    setShowFatBastardAlert(false);
    setPersistedUploadCount(incrementPersistedUserMealUploadCount(currentUserId));

    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const timeStamp = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const assumedSlot = assumeMealSlotFromTimeLabel(timeStamp);

    const mappedIngredients: AssumedMealIngredient[] = result.ingredients.map((ing, idx) => ({
      id: `barcode_ing_${Date.now()}_${idx}`,
      name: ing.name,
      assumedAmount: ing.assumedAmount,
      weightGrams: Math.max(1, Math.round(Number(ing.weightGrams) || 100)),
      caloriesKcal: Math.max(0, Math.round(Number(ing.caloriesKcal) || 0)),
      sugarGrams: Math.max(0, Number(Number(ing.sugarGrams || 0).toFixed(1))),
      saltGrams: Math.max(0, Number(Number(ing.saltGrams || 0).toFixed(2))),
      proteinGrams: Math.max(0, Number(Number(ing.proteinGrams || 0).toFixed(1))),
      carbsGrams: Math.max(0, Number(Number(ing.carbsGrams || 0).toFixed(1))),
      fatGrams: Math.max(0, Number(Number(ing.fatGrams || 0).toFixed(1))),
      satFatGrams: Math.max(0, Number(Number(ing.satFatGrams || 0).toFixed(1))),
      fibreGrams: Math.max(0, Number(Number(ing.fibreGrams || 0).toFixed(1))),
      assumptionNote: ing.assumptionNote || `Barcode ${result.barcode}`,
      userEdited: false,
    }));

    const calculatedTotals = sumIngredients(mappedIngredients);
    const recognisedTitle = cleanCulinaryMealTitle(result.mealTitle);
    const resolvedPhoto = result.productImageUrl || result.capturedImageDataUrl || '';

    setIsViewingDefaultPepperoniPreview(false);
    if (resolvedPhoto) {
      setHasUserUploadedPlate(true);
      purgePepperoniFromAllRecords();
    }
    setSelectedDateIso(todayIso);
    setSelectedTimeLabel(timeStamp);
    setPhotoDataUrl(resolvedPhoto);
    setPhotoMimeType('image/jpeg');
    setUploadedFileLabel(`Barcode ${result.barcode}`);
    setUserContextHint(`Barcode ${result.barcode}: ${recognisedTitle}`);
    setMealTitle(recognisedTitle);
    setIngredients(mappedIngredients);
    setTotals(calculatedTotals);
    setEstimatedPortionGrams(Math.max(10, Math.round(result.estimatedPortionGrams || 100)));
    setAiConfidencePercent(result.aiConfidencePercent || 98);
    setAssumptionSummary(result.assumptionSummary);
    setKeyAssumptionsList(result.keyAssumptionsList);
    setCoachingAssessment(result.coachingAssessment);
    setSuggestedSwapOrTweak(result.suggestedSwapOrTweak);
    setDetectedPhotoExifSummary(
      `Barcode Scan (${result.barcode} at ${timeStamp}) → ${
        result.isSnack ? 'Snack' : assumedSlot
      }`
    );

    if (result.isSnack) {
      setSelectedMealSlot('Snack');
      setDetectedAsSnack(true);
      setSnackDetectionReason(
        result.snackReason ||
          `Recognised "${recognisedTitle}" (${calculatedTotals.caloriesKcal} kcal) from barcode ${result.barcode} as a snack.`
      );
      setHasSnackClassificationToggle(true);
      setIsSnackBannerDropdownOpen(true);
      setShowSnackSavePrompt(true);
    } else {
      setSelectedMealSlot(assumedSlot);
      setDetectedAsSnack(false);
      setSnackDetectionReason('');
      setHasSnackClassificationToggle(false);
      setIsSnackBannerDropdownOpen(false);
      setShowSnackSavePrompt(false);
    }

    if (isFatBastardAllowed && calculatedTotals.caloriesKcal > fatBastardCalorieThreshold) {
      triggerFatBastardAlertIfEligible();
    }

    setFeedbackNotice({
      type: 'success',
      text: `Loaded "${recognisedTitle}" (${calculatedTotals.caloriesKcal} kcal · ${calculatedTotals.proteinGrams}g P · ${calculatedTotals.carbsGrams}g C · ${calculatedTotals.fatGrams}g F) from barcode ${result.barcode}.`,
    });
  };

  // Call Server-Side Gemini Vision API (/api/meals/analyze-photo)
  const runGeminiPhotoAnalysis = async (
    targetDataUrl = photoDataUrl,
    targetMime = photoMimeType,
    slot = selectedMealSlot,
    hint = userContextHint,
    forceRefresh = false
  ) => {
    if (isDailyFairUsageBlocked && fairUsage) {
      setFeedbackNotice({
        type: 'warning',
        text: fairUsage.aiMealTracker.blockedMessage,
      });
      return;
    }
    const testCheck = consumeFreeUserTest();
    if (!testCheck.allowed) {
      return;
    }
    const startMs = performance.now();
    setIsAnalyzingPhoto(true);
    setFeedbackNotice({
      type: 'info',
      text: isFreeUserPreviewMode
        ? `Running Free AI Meal Test ${testCheck.usedNow} of ${FREE_AI_MEAL_MAX_TESTS} (${testCheck.remainingNow} remaining)... Scanning your plate with Gemini Vision...`
        : 'Scanning your plate with Gemini Vision to recognise the dish, ingredients, calories, sugars & salt...',
    });

    try {
      const cacheKey = `v7|${slot}|${hint.trim()}|${targetDataUrl.length}|${targetDataUrl.slice(0, 180)}|${targetDataUrl.slice(-180)}`;
      let data = !forceRefresh ? clientAnalysisCache.get(cacheKey) : undefined;

      if (!data) {
        const { base64, mimeType, visualProfile } =
          await convertSvgOrImageUrlToJpegBase64(targetDataUrl);
        const res = await fetch('/api/meals/analyze-photo', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-jsc-user-key': quotaUserKey,
            'x-jsc-user-tier': effectiveQuotaTier,
          },
          body: JSON.stringify({
            imageBase64: base64,
            mimeType: mimeType || targetMime,
            mealSlot: slot,
            userContextNote: hint,
            visualProfile,
            quotaUserKey,
            userTier: effectiveQuotaTier,
          }),
        });

        const rawResponseText = await res.text();
        let parsedJson: Record<string, unknown> = {};
        try {
          parsedJson = rawResponseText ? (JSON.parse(rawResponseText) as Record<string, unknown>) : {};
        } catch {
          parsedJson = {};
        }

        if (parsedJson?.fairUsage) {
          setFairUsage(parsedJson.fairUsage as FairUsageSnapshot);
        }
        if (res.status === 429 && parsedJson?.errorCode === 'FAIR_USAGE_LIMIT_REACHED') {
          setFeedbackNotice({
            type: 'warning',
            text:
              String(parsedJson?.error || '') ||
              'You have used all 3 complimentary visitor preview scans. Register to unlock unlimited AI Meal Scanner access during your 7-Day Free Access period!',
          });
          return;
        }
        if (!res.ok) {
          if (res.status === 413) {
            throw new Error(
              'Uploaded photo payload exceeded server upload limits (HTTP 413). Please try a smaller or cropped JPEG photo.'
            );
          }
          if (res.status === 504 || res.status === 502) {
            throw new Error(
              String(parsedJson.error || '') ||
                `Live AI Vision server returned HTTP ${res.status}. Please wait a moment and click "Analyse Meal Photo with AI" to retry.`
            );
          }
          throw new Error(String(parsedJson.error || '') || `Server returned HTTP ${res.status}`);
        }

        data = parsedJson;
        if (
          parsedJson &&
          parsedJson.usedLiveAi === true &&
          Array.isArray(parsedJson.ingredients) &&
          parsedJson.ingredients.length > 0
        ) {
          clientAnalysisCache.set(cacheKey, parsedJson);
        }
      }

      if (data && Array.isArray(data.ingredients) && data.ingredients.length > 0) {
        const mappedIngredients: AssumedMealIngredient[] = data.ingredients.map(
          (ing: Record<string, unknown>, idx: number) => ({
            id: `ai_ing_${Date.now()}_${idx}`,
            name: String(ing.name || 'Assumed Ingredient'),
            assumedAmount: String(ing.assumedAmount || `${Number(ing.weightGrams) || 100}g`),
            weightGrams: Math.max(1, Math.round(Number(ing.weightGrams) || 100)),
            caloriesKcal: Math.max(0, Math.round(Number(ing.caloriesKcal) || 0)),
            sugarGrams: Math.max(0, Number(Number(ing.sugarGrams || 0).toFixed(1))),
            saltGrams: Math.max(0, Number(Number(ing.saltGrams || 0).toFixed(2))),
            proteinGrams: Math.max(0, Number(Number(ing.proteinGrams || 0).toFixed(1))),
            carbsGrams: Math.max(0, Number(Number(ing.carbsGrams || 0).toFixed(1))),
            fatGrams: Math.max(0, Number(Number(ing.fatGrams || 0).toFixed(1))),
            satFatGrams: Math.max(0, Number(Number(ing.satFatGrams || 0).toFixed(1))),
            fibreGrams: Math.max(0, Number(Number(ing.fibreGrams || 0).toFixed(1))),
            assumptionNote: String(ing.assumptionNote || 'AI visual portion assumption'),
            userEdited: false,
          })
        );

        const calculatedTotals = sumIngredients(mappedIngredients);
        const totalWeight = mappedIngredients.reduce((acc, i) => acc + i.weightGrams, 0);
        const rawTitle = String(data.mealTitle || 'Photographed Meal Analysis');
        const recognisedTitle = cleanCulinaryMealTitle(rawTitle);
        const computedPortionGrams = Math.max(
          10,
          Math.round(Number(data.estimatedPortionGrams) || totalWeight)
        );
        const aiDetectedSnack = Boolean(data.isSnack);

        setMealTitle(recognisedTitle);
        const validSlots: MealSlotType[] = [
          'Breakfast',
          'Mid-Morning Fuel',
          'Lunch',
          'Pre/Post-Workout',
          'Dinner',
          'Snack',
        ];
        if (aiDetectedSnack) {
          const reasonText =
            typeof data.snackReason === 'string' && data.snackReason.trim().length > 0
              ? data.snackReason.trim()
              : `Recognised "${recognisedTitle}" (~${computedPortionGrams}g · ${calculatedTotals.caloriesKcal} kcal) as a snack rather than a full plated meal.`;
          setDetectedAsSnack(true);
          setSnackDetectionReason(reasonText);
          setHasSnackClassificationToggle(true);
          setIsSnackBannerDropdownOpen(true);
          setShowSnackSavePrompt(true);
        } else {
          setDetectedAsSnack(false);
          setSnackDetectionReason('');
          setHasSnackClassificationToggle(false);
          setIsSnackBannerDropdownOpen(false);
          setShowSnackSavePrompt(false);
          if (
            typeof data.detectedMealSlot === 'string' &&
            validSlots.includes(data.detectedMealSlot as MealSlotType)
          ) {
            setSelectedMealSlot(data.detectedMealSlot as MealSlotType);
          }
        }
        setEstimatedPortionGrams(computedPortionGrams);
        setAiConfidencePercent(
          Math.min(99, Math.max(60, Math.round(Number(data.aiConfidencePercent) || 90)))
        );
        setAssumptionSummary(
          String(
            data.assumptionSummary ||
              'AI estimated ingredients and portion weights from your meal photo. Review and correct any wrong assumptions below.'
          )
        );
        setKeyAssumptionsList(
          Array.isArray(data.keyAssumptionsList) && data.keyAssumptionsList.length > 0
            ? data.keyAssumptionsList.map(String)
            : [
                'Assumed standard cooking method and portion depth from plate geometry',
                'Verify any sauces, dressings, or cooking oils below if your preparation differed',
              ]
        );
        setIngredients(mappedIngredients);
        setTotals(calculatedTotals);
        setCoachingAssessment(
          String(
            data.coachingAssessment ||
              'Balanced meal macros identified. Check the sugar and salt traffic-light indicators and edit any ingredient assumptions if needed.'
          )
        );
        setSuggestedSwapOrTweak(
          String(
            data.suggestedSwapOrTweak ||
              'Adjust cooking oils or sauces below if your meal was prepared differently.'
          )
        );
        setUserCorrected(false);
        const elapsedSec = ((performance.now() - startMs) / 1000).toFixed(1);
        setFeedbackNotice({
          type: 'success',
          text: aiDetectedSnack
            ? `AI recognised snack "${recognisedTitle}" in ${elapsedSec}s (~${computedPortionGrams}g · ${calculatedTotals.caloriesKcal} kcal). Choose below whether you would like to save this as a Snack!`
            : `AI recognised "${recognisedTitle}" in ${elapsedSec}s (${mappedIngredients.length} ingredients assumed). If any assumptions are wrong, correct them in the table below!`,
        });
        if (isFatBastardAllowed && calculatedTotals.caloriesKcal > fatBastardCalorieThreshold) {
          triggerFatBastardAlertIfEligible();
        }
      }
    } catch (err) {
      if (isFatBastardAllowed && totals.caloriesKcal > fatBastardCalorieThreshold) {
        triggerFatBastardAlertIfEligible();
      }
      setMealTitle((prev) =>
        prev.startsWith('Recognising ')
          ? 'Live AI Vision Analysis Pending — See Notice Below'
          : prev
      );
      setFeedbackNotice({
        type: 'warning',
        text:
          err instanceof Error
            ? err.message
            : 'Could not complete live AI analysis right now. Click "Analyse Meal Photo with AI" to retry.',
      });
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  // Inline Ingredient Correction Handlers
  const handleUpdateIngredientField = (
    ingId: string,
    field: keyof AssumedMealIngredient,
    rawValue: string
  ) => {
    const updated = ingredients.map((item) => {
      if (item.id !== ingId) return item;

      if (field === 'name' || field === 'assumedAmount' || field === 'assumptionNote') {
        return {
          ...item,
          [field]: rawValue,
          userEdited: true,
        };
      }

      const numVal = Math.max(0, parseFloat(rawValue) || 0);

      // If user changes weightGrams, proportionally scale that ingredient's macros!
      if (field === 'weightGrams' && item.weightGrams > 0 && numVal > 0) {
        const ratio = numVal / item.weightGrams;
        return {
          ...item,
          weightGrams: Math.round(numVal),
          assumedAmount: `${Math.round(numVal)}g (User corrected)`,
          caloriesKcal: Math.round(item.caloriesKcal * ratio),
          sugarGrams: Number((item.sugarGrams * ratio).toFixed(1)),
          saltGrams: Number((item.saltGrams * ratio).toFixed(2)),
          proteinGrams: Number((item.proteinGrams * ratio).toFixed(1)),
          carbsGrams: Number((item.carbsGrams * ratio).toFixed(1)),
          fatGrams: Number((item.fatGrams * ratio).toFixed(1)),
          satFatGrams: Number((item.satFatGrams * ratio).toFixed(1)),
          fibreGrams: Number((item.fibreGrams * ratio).toFixed(1)),
          assumptionNote: 'User corrected portion weight',
          userEdited: true,
        };
      }

      return {
        ...item,
        [field]: field === 'caloriesKcal' ? Math.round(numVal) : numVal,
        userEdited: true,
      };
    });

    const nextTotals = sumIngredients(updated);
    setIngredients(updated);
    setTotals(nextTotals);
    setEstimatedPortionGrams(
      updated.reduce((acc, ing) => acc + (Number(ing.weightGrams) || 0), 0)
    );
    if (
      isFatBastardAllowed &&
      nextTotals.caloriesKcal > fatBastardCalorieThreshold &&
      nextTotals.caloriesKcal > totals.caloriesKcal
    ) {
      triggerFatBastardAlertIfEligible();
    }
    setUserCorrected(true);
  };

  const handleRemoveIngredient = (ingId: string) => {
    const target = ingredients.find((i) => i.id === ingId);
    const remaining = ingredients.filter((i) => i.id !== ingId);
    setIngredients(remaining);
    if (!manualMacroOverride) {
      setTotals(sumIngredients(remaining));
      setEstimatedPortionGrams(
        remaining.reduce((acc, ing) => acc + (Number(ing.weightGrams) || 0), 0)
      );
    }
    setUserCorrected(true);
    if (target) {
      setUserCorrectionNote((prev) =>
        prev
          ? `${prev}; Removed wrongly assumed "${target.name}"`
          : `Removed wrongly assumed "${target.name}"`
      );
      setFeedbackNotice({
        type: 'info',
        text: `Removed "${target.name}" and subtracted ${target.caloriesKcal} kcal, ${target.sugarGrams}g sugar, and ${target.saltGrams}g salt from meal totals.`,
      });
    }
  };

  const handleAddMissingIngredient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIngName.trim()) return;
    const weightG = Math.max(1, Math.round(parseFloat(newIngWeightG) || 50));
    const addedItem: AssumedMealIngredient = {
      id: `user_ing_${Date.now()}`,
      name: newIngName.trim(),
      assumedAmount: `${weightG}g (User added)`,
      weightGrams: weightG,
      caloriesKcal: Math.max(0, Math.round(parseFloat(newIngKcal) || 0)),
      sugarGrams: Math.max(0, Number((parseFloat(newIngSugarG) || 0).toFixed(1))),
      saltGrams: Math.max(0, Number((parseFloat(newIngSaltG) || 0).toFixed(2))),
      proteinGrams: Math.max(0, Number((parseFloat(newIngProteinG) || 0).toFixed(1))),
      carbsGrams: Math.max(0, Number((parseFloat(newIngCarbsG) || 0).toFixed(1))),
      fatGrams: Math.max(0, Number((parseFloat(newIngFatG) || 0).toFixed(1))),
      satFatGrams: Math.max(0, Number(((parseFloat(newIngFatG) || 0) * 0.25).toFixed(1))),
      fibreGrams: 1.0,
      assumptionNote: 'Added manually by user to correct AI assumptions',
      userEdited: true,
    };

    const nextList = [...ingredients, addedItem];
    const nextTotals = sumIngredients(nextList);
    setIngredients(nextList);
    setTotals(nextTotals);
    setEstimatedPortionGrams(
      nextList.reduce((acc, ing) => acc + (Number(ing.weightGrams) || 0), 0)
    );
    if (isFatBastardAllowed && nextTotals.caloriesKcal > fatBastardCalorieThreshold) {
      triggerFatBastardAlertIfEligible();
    }
    setUserCorrected(true);
    setUserCorrectionNote((prev) =>
      prev ? `${prev}; Added ${addedItem.name} (${weightG}g)` : `Added ${addedItem.name} (${weightG}g)`
    );
    setNewIngName('');
    setFeedbackNotice({
      type: 'success',
      text: `Added "${addedItem.name}" (${weightG}g) to your meal breakdown and updated totals.`,
    });
  };

  const handleScaleEntireMealPortion = (multiplier: number) => {
    const scaled = ingredients.map((item) => ({
      ...item,
      weightGrams: Math.max(1, Math.round(item.weightGrams * multiplier)),
      assumedAmount: `${Math.max(1, Math.round(item.weightGrams * multiplier))}g (${multiplier}x scaled)`,
      caloriesKcal: Math.round(item.caloriesKcal * multiplier),
      sugarGrams: Number((item.sugarGrams * multiplier).toFixed(1)),
      saltGrams: Number((item.saltGrams * multiplier).toFixed(2)),
      proteinGrams: Number((item.proteinGrams * multiplier).toFixed(1)),
      carbsGrams: Number((item.carbsGrams * multiplier).toFixed(1)),
      fatGrams: Number((item.fatGrams * multiplier).toFixed(1)),
      satFatGrams: Number((item.satFatGrams * multiplier).toFixed(1)),
      fibreGrams: Number((item.fibreGrams * multiplier).toFixed(1)),
      userEdited: true,
    }));
    const nextTotals = sumIngredients(scaled);
    setIngredients(scaled);
    setTotals(nextTotals);
    setEstimatedPortionGrams(
      scaled.reduce((acc, ing) => acc + (Number(ing.weightGrams) || 0), 0)
    );
    if (isFatBastardAllowed && nextTotals.caloriesKcal > fatBastardCalorieThreshold) {
      triggerFatBastardAlertIfEligible();
    }
    setUserCorrected(true);
    setFeedbackNotice({
      type: 'info',
      text: `Scaled all assumed ingredient portions by ${multiplier}x and recalculated calories, sugars & salt.`,
    });
  };

  // Recalculate with Gemini AI when user writes a natural language correction (e.g. "Used air fryer with no oil and low-salt soy sauce")
  const handleAiRecalculateCorrections = async () => {
    if (isDailyFairUsageBlocked && fairUsage) {
      setFeedbackNotice({
        type: 'warning',
        text: fairUsage.aiMealTracker.blockedMessage,
      });
      return;
    }
    const testCheck = consumeFreeUserTest();
    if (!testCheck.allowed) {
      return;
    }
    setIsRecalculatingWithAi(true);
    setFeedbackNotice({
      type: 'info',
      text: 'JSC-PT AI is recalculating your meal macros, sugars, and salts using your corrected assumptions...',
    });

    try {
      const res = await fetch('/api/meals/recalculate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-jsc-user-key': quotaUserKey,
          'x-jsc-user-tier': effectiveQuotaTier,
        },
        body: JSON.stringify({
          mealTitle,
          mealSlot: selectedMealSlot,
          ingredients,
          userCorrectionNote,
          portionMultiplier: 1,
          quotaUserKey,
          userTier: effectiveQuotaTier,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (data?.fairUsage) {
        setFairUsage(data.fairUsage as FairUsageSnapshot);
      }
      if (res.status === 429 && data?.errorCode === 'FAIR_USAGE_LIMIT_REACHED') {
        setFeedbackNotice({
          type: 'warning',
          text:
            data?.error ||
            'You have used all 3 complimentary visitor preview scans. Register to unlock unlimited AI Meal Scanner access during your 7-Day Free Access period!',
        });
        return;
      }
      if (!res.ok) {
        throw new Error(data?.error || `Server returned ${res.status}`);
      }
      if (data && Array.isArray(data.ingredients) && data.ingredients.length > 0) {
        const mapped: AssumedMealIngredient[] = data.ingredients.map(
          (ing: Record<string, unknown>, idx: number) => ({
            id: `corr_ing_${Date.now()}_${idx}`,
            name: String(ing.name || 'Corrected Ingredient'),
            assumedAmount: String(ing.assumedAmount || `${Number(ing.weightGrams) || 100}g`),
            weightGrams: Math.max(1, Math.round(Number(ing.weightGrams) || 100)),
            caloriesKcal: Math.max(0, Math.round(Number(ing.caloriesKcal) || 0)),
            sugarGrams: Math.max(0, Number(Number(ing.sugarGrams || 0).toFixed(1))),
            saltGrams: Math.max(0, Number(Number(ing.saltGrams || 0).toFixed(2))),
            proteinGrams: Math.max(0, Number(Number(ing.proteinGrams || 0).toFixed(1))),
            carbsGrams: Math.max(0, Number(Number(ing.carbsGrams || 0).toFixed(1))),
            fatGrams: Math.max(0, Number(Number(ing.fatGrams || 0).toFixed(1))),
            satFatGrams: Math.max(0, Number(Number(ing.satFatGrams || 0).toFixed(1))),
            fibreGrams: Math.max(0, Number(Number(ing.fibreGrams || 0).toFixed(1))),
            assumptionNote: String(ing.assumptionNote || 'Updated per user correction'),
            userEdited: true,
          })
        );
        setIngredients(mapped);
        const nextTotals = data.totals
          ? {
              caloriesKcal: Math.round(Number(data.totals.caloriesKcal) || 0),
              sugarGrams: Number(Number(data.totals.sugarGrams || 0).toFixed(1)),
              saltGrams: Number(Number(data.totals.saltGrams || 0).toFixed(2)),
              proteinGrams: Number(Number(data.totals.proteinGrams || 0).toFixed(1)),
              carbsGrams: Number(Number(data.totals.carbsGrams || 0).toFixed(1)),
              fatGrams: Number(Number(data.totals.fatGrams || 0).toFixed(1)),
              satFatGrams: Number(Number(data.totals.satFatGrams || 0).toFixed(1)),
              fibreGrams: Number(Number(data.totals.fibreGrams || 0).toFixed(1)),
            }
          : sumIngredients(mapped);
        setTotals(nextTotals);
        if (isFatBastardAllowed && nextTotals.caloriesKcal > fatBastardCalorieThreshold) {
          triggerFatBastardAlertIfEligible();
        }
        if (data.mealTitle) setMealTitle(String(data.mealTitle));
        if (data.assumptionSummary) setAssumptionSummary(String(data.assumptionSummary));
        if (Array.isArray(data.keyAssumptionsList)) {
          setKeyAssumptionsList(data.keyAssumptionsList.map(String));
        }
        if (data.coachingAssessment) setCoachingAssessment(String(data.coachingAssessment));
        if (data.suggestedSwapOrTweak) setSuggestedSwapOrTweak(String(data.suggestedSwapOrTweak));
        setUserCorrected(true);
        setFeedbackNotice({
          type: 'success',
          text: 'AI recalculated all ingredients, calories, sugars, and salts based on your corrections!',
        });
      }
    } catch {
      // Deterministic local recalculation fallback if offline
      const recomputed = sumIngredients(ingredients);
      setTotals(recomputed);
      if (isFatBastardAllowed && recomputed.caloriesKcal > fatBastardCalorieThreshold) {
        triggerFatBastardAlertIfEligible();
      }
      setUserCorrected(true);
      setAssumptionSummary(
        `User corrected assumptions applied (${userCorrectionNote || 'Direct ingredient edits'}). Totals recalculated.`
      );
      setFeedbackNotice({
        type: 'success',
        text: 'Recalculated meal totals from your corrected ingredient list.',
      });
    } finally {
      setIsRecalculatingWithAi(false);
    }
  };

  const handleSwitchClassificationBackToFullMeal = () => {
    const rawAssumed = assumeMealSlotFromTimeLabel(selectedTimeLabel);
    const fullMealSlot: MealSlotType = rawAssumed === 'Snack' ? 'Lunch' : rawAssumed;
    setSelectedMealSlot(fullMealSlot);
    setDetectedAsSnack(false);
    setShowSnackSavePrompt(false);
    setIsSnackBannerDropdownOpen(false);
    setHasSnackClassificationToggle(true);

    // If the user just saved this upload as a Snack and reopened the dropdown to change it back to a Full Meal, update that saved record too
    if (lastSavedMealReceipt?.id) {
      setRecordedMeals((prev) =>
        prev.map((entry) =>
          entry.id === lastSavedMealReceipt.id
            ? {
                ...entry,
                mealSlot: fullMealSlot,
                isSnack: false,
              }
            : entry
        )
      );
    }
    setFeedbackNotice({
      type: 'info',
      text: `Changed meal classification back to Full Meal (${fullMealSlot}) and closed the classification dropdown.`,
    });
  };

  // Save or Update Meal in Personal Log (+ sync to Individual Client Log & selected Network Members)
  const handleSaveMealToLongitudinalLog = async (
    overrideSlotOrEvent?: MealSlotType | React.MouseEvent<HTMLButtonElement>,
    skipFreeTestCheck = false
  ) => {
    const resolvedMealSlot: MealSlotType =
      typeof overrideSlotOrEvent === 'string' ? overrideSlotOrEvent : selectedMealSlot;
    if (typeof overrideSlotOrEvent === 'string' && overrideSlotOrEvent !== selectedMealSlot) {
      setSelectedMealSlot(overrideSlotOrEvent);
    }
    setShowSnackSavePrompt(false);
    if (resolvedMealSlot === 'Snack') {
      setDetectedAsSnack(true);
      setHasSnackClassificationToggle(true);
      setIsSnackBannerDropdownOpen(false);
    } else {
      setIsSnackBannerDropdownOpen(false);
    }

    if (
      isViewingDefaultPepperoniPreview ||
      isDefaultPepperoniPizzaRecord({ mealTitle, photoDataUrl })
    ) {
      setFeedbackNotice({
        type: 'info',
        text: 'Stone-Baked Pepperoni & Mozzarella Pizza is a visual preview only and is never counted toward your client values. Upload or take a photo of your own plate first to record and sync your meal.',
      });
      return;
    }

    if (!canRecordMeals && !skipFreeTestCheck) {
      setShowFree14DayOfferModal(true);
      setFeedbackNotice({
        type: 'info',
        text: isFreeUserPreviewMode
          ? `You can scan up to ${effectiveMaxFreeAiMealTests} meals free as a visitor. To save meals and sync with your Fitness Hub, request a minimum of 7-Day Free Access or join as a member.`
          : 'Request 7-Day Free Access or join as a member to save meals and sync with your Fitness Hub.',
      });
      return;
    }

    setIsSavingToLog(true);
    const wasEditing = Boolean(editingExistingMealId);
    const entryId = editingExistingMealId || `ai_meal_${Date.now()}`;
    const chosenRecipients = members.filter((m) => selectedNetworkMemberIds.includes(m.uid));
    const chosenRecipientNames = chosenRecipients.map((m) => m.displayName);
    const cleanTitle =
      cleanCulinaryMealTitle(mealTitle.trim()) && !mealTitle.includes('Recognising ')
        ? cleanCulinaryMealTitle(mealTitle.trim())
        : resolvedMealSlot === 'Snack'
          ? 'Photographed Snack'
          : `${resolvedMealSlot} Photographed Meal`;

    const newEntry: RecordedAiMealEntry = {
      id: entryId,
      dateIso: selectedDateIso,
      timeLabel: selectedTimeLabel || '12:30',
      mealSlot: resolvedMealSlot,
      mealTitle: cleanTitle,
      photoDataUrl: repairMealPhotoDataUrl(photoDataUrl, cleanTitle),
      estimatedPortionGrams,
      aiConfidencePercent,
      assumptionSummary,
      keyAssumptionsList,
      ingredients: ingredients.map((i) => ({ ...i })),
      totals: { ...totals },
      coachingAssessment,
      suggestedSwapOrTweak,
      userCorrected,
      userCorrectionSummary:
        userCorrectionNote.trim() ||
        (userCorrected ? 'User verified and adjusted AI ingredient assumptions' : undefined),
      recordedByUserId: currentUserId || 'client_personal_log',
      recordedByUserName: currentUserName || 'Club Member',
      teamName: currentTeamName,
      sharedWithTeam: shareWithSquadTeam || chosenRecipients.length > 0,
      sharedWithMemberIds: selectedNetworkMemberIds,
      sharedWithMemberNames: chosenRecipientNames,
      isSnack: resolvedMealSlot === 'Snack' || detectedAsSnack,
      createdAtMs: Date.now(),
    };

    const nextMeals = (
      editingExistingMealId
        ? recordedMeals.map((m) => (m.id === editingExistingMealId ? newEntry : m))
        : [newEntry, ...recordedMeals]
    ).filter((m) => !isDefaultPepperoniPizzaRecord(m));

    setRecordedMeals(nextMeals);
    persistMealLogsSafely(nextMeals);
    setEditingExistingMealId(null);
    // Ensure filters show the newly recorded meal immediately in their private personal view (or shared if toggled)
    setDateFilter('all');
    if (!isDateInTimeframe(newEntry.dateIso, timeframeFilter)) {
      if (isDateInTimeframe(newEntry.dateIso, 'last_3_days')) {
        setTimeframeFilter('last_3_days');
      } else if (isDateInTimeframe(newEntry.dateIso, 'last_7_days')) {
        setTimeframeFilter('last_7_days');
      } else if (isDateInTimeframe(newEntry.dateIso, 'last_14_days')) {
        setTimeframeFilter('last_14_days');
      } else if (isDateInTimeframe(newEntry.dateIso, 'last_28_days')) {
        setTimeframeFilter('last_28_days');
      } else {
        setTimeframeFilter('all');
      }
    }
    if (!showSharedNetworkMeals) {
      setLogClientFilter('personal_only');
    }

    // Automatically sync individual meal upload & AI assumptions to this client's Fitness Hub
    if (onSyncMealToFirestore) {
      try {
        const ingredientsCompact = ingredients
          .map((i) => `${i.name} (${i.weightGrams}g: ${i.caloriesKcal}kcal)`)
          .join(', ');
        const networkTag =
          chosenRecipientNames.length > 0
            ? ` · Shared with: ${chosenRecipientNames.join(', ')}`
            : shareWithSquadTeam
              ? ` · Shared with ${currentTeamName}`
              : ' · Personal Log';
        const assumptionSnippet = assumptionSummary
          ? `AI Assumption: ${assumptionSummary} · `
          : '';
        const summaryWithAssumptions = `[AI ${resolvedMealSlot === 'Snack' ? 'Snack' : 'Meal'} Upload${
          userCorrected ? ' · User Corrected' : ''
        }${networkTag}] ${assumptionSnippet}Sugars: ${totals.sugarGrams}g | Salt: ${
          totals.saltGrams
        }g | Sat Fat: ${totals.satFatGrams}g — Ingredients: ${ingredientsCompact}`.slice(0, 495);

        await onSyncMealToFirestore({
          id: newEntry.id,
          userId: currentUserId || 'client_personal_log',
          userName: currentUserName || 'Club Member',
          teamName: currentTeamName || 'Fat-Loss & Macro Titans',
          dateIso: selectedDateIso,
          mealSlot: resolvedMealSlot,
          scheduleTitle: newEntry.mealTitle.slice(0, 135),
          itemsSummary: summaryWithAssumptions,
          caloriesKcal: Math.min(10000, Math.max(0, Math.round(totals.caloriesKcal))),
          proteinGrams: Math.min(600, Math.max(0, Math.round(totals.proteinGrams))),
          carbsGrams: Math.min(1200, Math.max(0, Math.round(totals.carbsGrams))),
          fatGrams: Math.min(500, Math.max(0, Math.round(totals.fatGrams))),
          fibreGrams: Math.min(200, Math.max(0, Math.round(totals.fibreGrams))),
          waterLitres: 3,
          sharedWithTeam: shareWithSquadTeam || chosenRecipients.length > 0,
          visibility: 'community',
          sharedWithMemberIds: selectedNetworkMemberIds,
          sharedWithMemberNames: chosenRecipientNames,
          sugarGrams: totals.sugarGrams,
          saltGrams: totals.saltGrams,
          photoDataUrl: newEntry.photoDataUrl,
        });
      } catch {
        // local storage already saved cleanly
      }
    }

    // Dispatch network share notifications / individual client log entries if recipients or squad selected
    if (onShareMealWithNetwork && (chosenRecipients.length > 0 || shareWithSquadTeam)) {
      try {
        await onShareMealWithNetwork(newEntry, chosenRecipients, shareWithSquadTeam);
      } catch {
        // ignore network share error
      }
    }

    setIsSavingToLog(false);
    setLastSavedMealReceipt({
      id: newEntry.id,
      mealTitle: newEntry.mealTitle,
      caloriesKcal: totals.caloriesKcal,
      proteinGrams: totals.proteinGrams,
      sugarGrams: totals.sugarGrams,
      saltGrams: totals.saltGrams,
      dateIso: newEntry.dateIso,
      timeLabel: newEntry.timeLabel,
      sharedWithSquad: shareWithSquadTeam,
      sharedWithNames: chosenRecipientNames,
      wasUpdated: wasEditing,
    });

    const sharedSummaryText =
      chosenRecipientNames.length > 0
        ? ` and shared directly with ${chosenRecipientNames.join(', ')}${
            shareWithSquadTeam ? ` + ${currentTeamName}` : ''
          }`
        : shareWithSquadTeam
          ? ` and shared with ${currentTeamName}`
          : '';

    setFeedbackNotice({
      type: 'success',
      text: wasEditing
        ? `Updated "${newEntry.mealTitle}" and synced updated AI assumptions with your Fitness Hub${sharedSummaryText}!`
        : `Saved "${newEntry.mealTitle}" (${totals.caloriesKcal} kcal · ${totals.sugarGrams}g sugar · ${totals.saltGrams}g salt · ${totals.proteinGrams}g protein) and synced AI assumptions with your Fitness Hub${sharedSummaryText}!`,
    });
  };

  // Load a previously recorded meal back into the Correction Workbench to fix assumptions anytime
  const handleLoadPastMealForCorrection = (entry: RecordedAiMealEntry) => {
    setIsViewingDefaultPepperoniPreview(false);
    setEditingExistingMealId(entry.id);
    setSelectedDateIso(entry.dateIso);
    setSelectedTimeLabel(entry.timeLabel);
    setSelectedMealSlot(entry.mealSlot);
    setMealTitle(entry.mealTitle);
    setPhotoDataUrl(entry.photoDataUrl);
    setEstimatedPortionGrams(entry.estimatedPortionGrams);
    setAiConfidencePercent(entry.aiConfidencePercent);
    setAssumptionSummary(entry.assumptionSummary);
    setKeyAssumptionsList(entry.keyAssumptionsList);
    setIngredients(entry.ingredients.map((i) => ({ ...i })));
    setTotals({ ...entry.totals });
    if (isFatBastardAllowed && entry.totals.caloriesKcal > fatBastardCalorieThreshold) {
      triggerFatBastardAlertIfEligible();
    }
    setCoachingAssessment(entry.coachingAssessment);
    setSuggestedSwapOrTweak(entry.suggestedSwapOrTweak);
    setUserCorrected(entry.userCorrected);
    setUserCorrectionNote(entry.userCorrectionSummary || '');
    const isSnackItem = Boolean(entry.isSnack || entry.mealSlot === 'Snack');
    setDetectedAsSnack(isSnackItem);
    setSnackDetectionReason('');
    setShowSnackSavePrompt(false);
    setHasSnackClassificationToggle(isSnackItem);
    setIsSnackBannerDropdownOpen(false);
    if (typeof entry.sharedWithTeam === 'boolean') {
      setShareWithSquadTeam(entry.sharedWithTeam);
    }
    if (Array.isArray(entry.sharedWithMemberIds)) {
      setSelectedNetworkMemberIds(entry.sharedWithMemberIds);
    }
    setFeedbackNotice({
      type: 'info',
      text: `Loaded "${entry.mealTitle}" (${formatDateDdMmYyyy(entry.dateIso)}) into the Correction Workbench. Edit any ingredients or network sharing recipients and click "Update Meal in Personal Log".`,
    });
    const workbenchEl = document.getElementById('meal-ai-correction-workbench');
    workbenchEl?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleDeleteRecordedMeal = (id: string) => {
    if (!isRegisteredUser) {
      if (onOpenAuthModal) {
        onOpenAuthModal('register');
      } else {
        setShowFree14DayOfferModal(true);
      }
      return;
    }
    if (isTestAiMealEntry({ id })) {
      recordDeletedTestAiMealIdForUser(id, currentUserId);
    }
    const targetEntry = recordedMeals.find((m) => m.id === id);
    setRecordedMeals((prev) => prev.filter((m) => m.id !== id));
    if (onDeletePersonalMealSchedule) {
      const matchedSchedule = personalMealSchedules.find(
        (s) =>
          s.id === id ||
          (targetEntry &&
            s.dateIso === targetEntry.dateIso &&
            s.mealSlot === targetEntry.mealSlot &&
            s.scheduleTitle.trim().toLowerCase() === targetEntry.mealTitle.trim().toLowerCase())
      );
      if (matchedSchedule) {
        void onDeletePersonalMealSchedule(matchedSchedule.id);
      }
    }
    if (editingExistingMealId === id) {
      setEditingExistingMealId(null);
    }
    if (activePopupMeal?.id === id) {
      setActivePopupMeal(null);
    }
  };

  const handleDeleteAllTestMealsInLog = () => {
    const previousTotalCount = recordedMeals.length;
    setConfirmDeleteAllTestMeals(false);
    clearPersistedUploadedPlateForUser(currentUserId);
    setHasUserUploadedPlate(false);
    setRecordedMeals([]);
    setPersistedUploadCount(0);
    setLongitudinalAssessment(BLANK_CLEARED_LONGITUDINAL_ASSESSMENT);
    setLastSavedMealReceipt(null);
    setActivePopupMeal(null);
    applyDefaultPepperoniPreviewToWorkbench();

    if (onClearAllTestData) {
      onClearAllTestData();
    } else {
      resetAllUserFitnessTrackerDataToBlank(currentUserId);
    }

    setFeedbackNotice({
      type: 'success',
      text: `Cleared all ${previousTotalCount} previously recorded and test meal entries and reset Fitness Tracker & Your Profile to 0 / Unknown. Complete your Questionnaire and log your own meals to build fresh data.`,
    });
  };

  const handleReinstateTestMealsInLog = () => {
    const restored = reinstateTestAiMealDataForUser(currentUserId);
    setRecordedMeals(restored);
    setFeedbackNotice({
      type: 'info',
      text: 'Reinstated the 28-day sample test meal log entries.',
    });
  };

  const handleSaveUpdatedEntryFromPopup = async (updatedEntry: RecordedAiMealEntry) => {
    const nextMeals = recordedMeals.map((m) => (m.id === updatedEntry.id ? updatedEntry : m));
    setRecordedMeals(nextMeals);
    persistMealLogsSafely(nextMeals);
    setActivePopupMeal(updatedEntry);

    if (!isDateInTimeframe(updatedEntry.dateIso, timeframeFilter)) {
      if (isDateInTimeframe(updatedEntry.dateIso, 'last_3_days')) {
        setTimeframeFilter('last_3_days');
      } else if (isDateInTimeframe(updatedEntry.dateIso, 'last_7_days')) {
        setTimeframeFilter('last_7_days');
      } else if (isDateInTimeframe(updatedEntry.dateIso, 'last_14_days')) {
        setTimeframeFilter('last_14_days');
      } else if (isDateInTimeframe(updatedEntry.dateIso, 'last_28_days')) {
        setTimeframeFilter('last_28_days');
      } else {
        setTimeframeFilter('all');
      }
    }

    if (onSyncMealToFirestore && canRecordMeals) {
      try {
        const ingredientsCompact = updatedEntry.ingredients
          .map((i) => `${i.name} (${i.weightGrams}g: ${i.caloriesKcal}kcal)`)
          .join(', ');
        const assumptionSnippet = updatedEntry.assumptionSummary
          ? `AI Assumption: ${updatedEntry.assumptionSummary} · `
          : '';
        const summaryWithAssumptions = `[AI Meal Upload · Updated] ${assumptionSnippet}Sugars: ${updatedEntry.totals.sugarGrams}g | Salt: ${updatedEntry.totals.saltGrams}g | Sat Fat: ${updatedEntry.totals.satFatGrams}g — Ingredients: ${ingredientsCompact}`.slice(
          0,
          495
        );
        await onSyncMealToFirestore({
          id: updatedEntry.id,
          userId: currentUserId || 'client_personal_log',
          userName: currentUserName || 'Club Member',
          teamName: currentTeamName || 'Fat-Loss & Macro Titans',
          dateIso: updatedEntry.dateIso,
          mealSlot: updatedEntry.mealSlot,
          scheduleTitle: updatedEntry.mealTitle.slice(0, 135),
          itemsSummary: summaryWithAssumptions,
          caloriesKcal: Math.min(10000, Math.max(0, Math.round(updatedEntry.totals.caloriesKcal))),
          proteinGrams: Math.min(600, Math.max(0, Math.round(updatedEntry.totals.proteinGrams))),
          carbsGrams: Math.min(1200, Math.max(0, Math.round(updatedEntry.totals.carbsGrams))),
          fatGrams: Math.min(500, Math.max(0, Math.round(updatedEntry.totals.fatGrams))),
          fibreGrams: Math.min(200, Math.max(0, Math.round(updatedEntry.totals.fibreGrams))),
          waterLitres: 3,
          sharedWithTeam: Boolean(updatedEntry.sharedWithTeam),
          visibility: 'community',
          sharedWithMemberIds: updatedEntry.sharedWithMemberIds || [],
          sharedWithMemberNames: updatedEntry.sharedWithMemberNames || [],
          sugarGrams: updatedEntry.totals.sugarGrams,
          saltGrams: updatedEntry.totals.saltGrams,
          photoDataUrl: updatedEntry.photoDataUrl,
        });
      } catch {
        // local update already persisted
      }
    }
  };

  // Generate Longitudinal AI Assessment over all recorded meals
  const handleGenerateLongitudinalAssessment = async () => {
    const activeMealsForAssessment = isRegisteredUser ? recordedMeals : INITIAL_RECORDED_MEALS;
    if (activeMealsForAssessment.length === 0) return;
    if (isDailyFairUsageBlocked && fairUsage) {
      setFeedbackNotice({
        type: 'warning',
        text: fairUsage.aiMealTracker.blockedMessage,
      });
      return;
    }
    setIsGeneratingLongitudinal(true);
    setFeedbackNotice({
      type: 'info',
      text: `JSC-PT AI is analyzing all ${activeMealsForAssessment.length} recorded meals over time to identify calorie, sugar, salt, and macro patterns...`,
    });

    try {
      const res = await fetch('/api/meals/longitudinal-assessment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-jsc-user-key': quotaUserKey,
          'x-jsc-user-tier': effectiveQuotaTier,
        },
        body: JSON.stringify({
          entries: activeMealsForAssessment.map((m) => ({
            dateIso: m.dateIso,
            mealSlot: m.mealSlot,
            mealTitle: m.mealTitle,
            caloriesKcal: m.totals.caloriesKcal,
            sugarGrams: m.totals.sugarGrams,
            saltGrams: m.totals.saltGrams,
            proteinGrams: m.totals.proteinGrams,
            carbsGrams: m.totals.carbsGrams,
            fatGrams: m.totals.fatGrams,
            fibreGrams: m.totals.fibreGrams,
            userCorrected: m.userCorrected,
            ingredients: m.ingredients,
          })),
          dailyTargets,
          clientGoal,
          quotaUserKey,
          userTier: effectiveQuotaTier,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (data?.fairUsage) {
        setFairUsage(data.fairUsage as FairUsageSnapshot);
      }
      if (res.status === 429 && data?.errorCode === 'FAIR_USAGE_LIMIT_REACHED') {
        setFeedbackNotice({
          type: 'warning',
          text:
            data?.error ||
            'You have used all 3 complimentary visitor preview scans. Register to unlock unlimited AI Meal Scanner access during your 7-Day Free Access period!',
        });
        return;
      }
      if (!res.ok) {
        throw new Error(data?.error || `Server returned ${res.status}`);
      }
      if (data && data.headlineVerdict) {
        setLongitudinalAssessment({
          adherenceScore: Math.min(100, Math.max(40, Math.round(Number(data.adherenceScore) || 85))),
          headlineVerdict: String(data.headlineVerdict),
          executiveSummary: String(data.executiveSummary || ''),
          assumptionsOverTime: Array.isArray(data.assumptionsOverTime)
            ? data.assumptionsOverTime
            : INITIAL_LONGITUDINAL_ASSESSMENT.assumptionsOverTime,
          nutrientTrendCards: data.nutrientTrendCards || INITIAL_LONGITUDINAL_ASSESSMENT.nutrientTrendCards,
          actionableAdjustments: Array.isArray(data.actionableAdjustments)
            ? data.actionableAdjustments
            : INITIAL_LONGITUDINAL_ASSESSMENT.actionableAdjustments,
          fourWeekProjection: String(
            data.fourWeekProjection || INITIAL_LONGITUDINAL_ASSESSMENT.fourWeekProjection
          ),
          generatedAtLabel: `Updated ${new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
          })} from ${activeMealsForAssessment.length} recorded meals`,
        });
        setFeedbackNotice({
          type: 'success',
          text: `Generated updated longitudinal AI assessment across ${activeMealsForAssessment.length} recorded meals!`,
        });
      }
    } catch {
      // Dynamic local calculation fallback based on active user meals
      const avgKcal = Math.round(
        activeMealsForAssessment.reduce((acc, m) => acc + m.totals.caloriesKcal, 0) /
          activeMealsForAssessment.length
      );
      const avgSugar = Number(
        (
          activeMealsForAssessment.reduce((acc, m) => acc + m.totals.sugarGrams, 0) /
          activeMealsForAssessment.length
        ).toFixed(1)
      );
      const avgSalt = Number(
        (
          activeMealsForAssessment.reduce((acc, m) => acc + m.totals.saltGrams, 0) /
          activeMealsForAssessment.length
        ).toFixed(2)
      );
      const avgProtein = Number(
        (
          activeMealsForAssessment.reduce((acc, m) => acc + m.totals.proteinGrams, 0) /
          activeMealsForAssessment.length
        ).toFixed(1)
      );
      setLongitudinalAssessment((prev) => ({
        ...prev,
        headlineVerdict: `Longitudinal Assessment (${activeMealsForAssessment.length} Meals): Avg ${avgKcal} kcal, ${avgProtein}g Protein, ${avgSugar}g Sugar & ${avgSalt}g Salt / Meal`,
        generatedAtLabel: `Updated from ${activeMealsForAssessment.length} recorded meals`,
      }));
      setFeedbackNotice({
        type: 'success',
        text: `Updated longitudinal trend assessment from your ${activeMealsForAssessment.length} recorded meals.`,
      });
    } finally {
      setIsGeneratingLongitudinal(false);
    }
  };

  // Effective meals scoped by registration status (3 example meals for visitors; full 28-day log + custom uploads for registered users)
  const effectiveUserMeals = useMemo(
    () => (isRegisteredUser ? recordedMeals : INITIAL_RECORDED_MEALS),
    [isRegisteredUser, recordedMeals]
  );

  // Longitudinal Analytics Aggregations
  const longitudinalStats = useMemo(() => {
    const byDate: Record<
      string,
      {
        dateIso: string;
        mealCount: number;
        caloriesKcal: number;
        sugarGrams: number;
        saltGrams: number;
        proteinGrams: number;
        carbsGrams: number;
        fatGrams: number;
        satFatGrams: number;
        fibreGrams: number;
        correctedCount: number;
      }
    > = {};

    effectiveUserMeals.forEach((meal) => {
      if (!byDate[meal.dateIso]) {
        byDate[meal.dateIso] = {
          dateIso: meal.dateIso,
          mealCount: 0,
          caloriesKcal: 0,
          sugarGrams: 0,
          saltGrams: 0,
          proteinGrams: 0,
          carbsGrams: 0,
          fatGrams: 0,
          satFatGrams: 0,
          fibreGrams: 0,
          correctedCount: 0,
        };
      }
      const d = byDate[meal.dateIso];
      d.mealCount += 1;
      d.caloriesKcal += meal.totals.caloriesKcal;
      d.sugarGrams = Number((d.sugarGrams + meal.totals.sugarGrams).toFixed(1));
      d.saltGrams = Number((d.saltGrams + meal.totals.saltGrams).toFixed(2));
      d.proteinGrams = Number((d.proteinGrams + meal.totals.proteinGrams).toFixed(1));
      d.carbsGrams = Number((d.carbsGrams + meal.totals.carbsGrams).toFixed(1));
      d.fatGrams = Number((d.fatGrams + meal.totals.fatGrams).toFixed(1));
      d.satFatGrams = Number((d.satFatGrams + meal.totals.satFatGrams).toFixed(1));
      d.fibreGrams = Number((d.fibreGrams + meal.totals.fibreGrams).toFixed(1));
      if (meal.userCorrected) d.correctedCount += 1;
    });

    const dailyList = Object.values(byDate).sort((a, b) => b.dateIso.localeCompare(a.dateIso));
    const totalMeals = Math.max(1, effectiveUserMeals.length);
    const avgPerMeal = {
      caloriesKcal: Math.round(
        effectiveUserMeals.reduce((s, m) => s + m.totals.caloriesKcal, 0) / totalMeals
      ),
      sugarGrams: Number(
        (effectiveUserMeals.reduce((s, m) => s + m.totals.sugarGrams, 0) / totalMeals).toFixed(1)
      ),
      saltGrams: Number(
        (effectiveUserMeals.reduce((s, m) => s + m.totals.saltGrams, 0) / totalMeals).toFixed(2)
      ),
      proteinGrams: Number(
        (effectiveUserMeals.reduce((s, m) => s + m.totals.proteinGrams, 0) / totalMeals).toFixed(1)
      ),
      carbsGrams: Number(
        (effectiveUserMeals.reduce((s, m) => s + m.totals.carbsGrams, 0) / totalMeals).toFixed(1)
      ),
      fatGrams: Number(
        (effectiveUserMeals.reduce((s, m) => s + m.totals.fatGrams, 0) / totalMeals).toFixed(1)
      ),
      fibreGrams: Number(
        (effectiveUserMeals.reduce((s, m) => s + m.totals.fibreGrams, 0) / totalMeals).toFixed(1)
      ),
    };

    const correctedMealsCount = effectiveUserMeals.filter((m) => m.userCorrected).length;

    return {
      dailyList,
      avgPerMeal,
      correctedMealsCount,
      uniqueDaysCount: dailyList.length,
    };
  }, [effectiveUserMeals]);

  const lastSevenDaysMealsSummary = useMemo(() => {
    const dayOffsets = [-6, -5, -4, -3, -2, -1, 0];
    return dayOffsets.map((offset) => {
      const dateIso = getIsoDateOffset(offset);
      const parsedDate = new Date(`${dateIso}T12:00:00`);
      const dayNameShort = parsedDate.toLocaleDateString('en-GB', { weekday: 'short' });
      const dateDayMonth = formatDateDdMmYyyy(dateIso);

      const recordedForDay = effectiveUserMeals.filter((m) => m.dateIso === dateIso);
      const recordedTitlesSet = new Set(
        recordedForDay.map((m) => m.mealTitle.trim().toLowerCase())
      );

      const extraSchedulesForDay = personalMealSchedules.filter(
        (s) =>
          s.dateIso === dateIso &&
          !isDefaultPepperoniPizzaRecord({
            id: s.id,
            mealTitle: s.scheduleTitle,
            photoDataUrl: s.photoDataUrl,
          }) &&
          (s.userId === currentUserId || s.userId === 'client_personal_log' || !isSignedIn) &&
          !recordedTitlesSet.has((s.scheduleTitle || '').trim().toLowerCase())
      );

      const mealCount = recordedForDay.length + extraSchedulesForDay.length;
      const caloriesKcal = Math.round(
        recordedForDay.reduce((sum, m) => sum + (m.totals?.caloriesKcal || 0), 0) +
          extraSchedulesForDay.reduce((sum, s) => sum + (s.caloriesKcal || 0), 0)
      );
      const proteinGrams = Math.round(
        recordedForDay.reduce((sum, m) => sum + (m.totals?.proteinGrams || 0), 0) +
          extraSchedulesForDay.reduce((sum, s) => sum + (s.proteinGrams || 0), 0)
      );
      const carbsGrams = Math.round(
        recordedForDay.reduce((sum, m) => sum + (m.totals?.carbsGrams || 0), 0) +
          extraSchedulesForDay.reduce((sum, s) => sum + (s.carbsGrams || 0), 0)
      );
      const fatGrams = Math.round(
        recordedForDay.reduce((sum, m) => sum + (m.totals?.fatGrams || 0), 0) +
          extraSchedulesForDay.reduce((sum, s) => sum + (s.fatGrams || 0), 0)
      );

      const sortedRecordedForDay = [...recordedForDay].sort((a, b) =>
        (a.timeLabel || '').localeCompare(b.timeLabel || '')
      );
      const dayItems = [
        ...sortedRecordedForDay.map((m) => ({
          id: m.id,
          mealTitle: m.mealTitle,
          mealSlot: m.mealSlot,
          isSnack: Boolean(m.isSnack || m.mealSlot === 'Snack'),
          timeLabel: m.timeLabel || '',
          caloriesKcal: Math.round(m.totals?.caloriesKcal || 0),
          proteinGrams: Math.round(m.totals?.proteinGrams || 0),
          carbsGrams: Math.round(m.totals?.carbsGrams || 0),
          fatGrams: Math.round(m.totals?.fatGrams || 0),
          sugarGrams: Number((m.totals?.sugarGrams || 0).toFixed(1)),
          saltGrams: Number((m.totals?.saltGrams || 0).toFixed(2)),
          photoDataUrl: m.photoDataUrl,
          recordedEntry: m,
        })),
        ...extraSchedulesForDay.map((s) => ({
          id: s.id,
          mealTitle: s.scheduleTitle || 'Planned Meal',
          mealSlot: s.mealSlot || 'Meal',
          isSnack: (s.mealSlot || '').toLowerCase().includes('snack'),
          timeLabel: '',
          caloriesKcal: Math.round(s.caloriesKcal || 0),
          proteinGrams: Math.round(s.proteinGrams || 0),
          carbsGrams: Math.round(s.carbsGrams || 0),
          fatGrams: Math.round(s.fatGrams || 0),
          sugarGrams: Number((s.sugarGrams || 0).toFixed(1)),
          saltGrams: Number((s.saltGrams || 0).toFixed(2)),
          photoDataUrl: s.photoDataUrl || '',
          recordedEntry: undefined as RecordedAiMealEntry | undefined,
        })),
      ];

      const mealTitles = dayItems.map((item) => item.mealTitle);

      return {
        dateIso,
        isToday: offset === 0,
        dayNameShort,
        dateDayMonth,
        mealCount,
        caloriesKcal,
        proteinGrams,
        carbsGrams,
        fatGrams,
        mealTitles,
        dayItems,
      };
    });
  }, [effectiveUserMeals, personalMealSchedules, currentUserId, isSignedIn]);

  // Base meals scoped by user registration & personal/network filter (before timeframe/date/category filtering)
  const baseScopedMeals = useMemo(() => {
    if (!isRegisteredUser) {
      const customProLogged = recordedMeals.filter((m) =>
        String(m.id || '').startsWith('pro_meal_')
      );
      return [...customProLogged, ...INITIAL_RECORDED_MEALS];
    }
    return recordedMeals.filter((m) => {
      const isOwnPersonalMeal =
        !m.recordedByUserId ||
        m.recordedByUserId === currentUserId ||
        m.recordedByUserId === 'client_personal_log' ||
        (currentUserName && m.recordedByUserName === currentUserName);

      // Unless the user has explicitly pressed "Share Meals" to view/share network meals, only show their own private meals
      if (!showSharedNetworkMeals) {
        return isOwnPersonalMeal;
      }

      if (logClientFilter === 'all') return true;
      if (logClientFilter === 'personal_only') {
        return isOwnPersonalMeal;
      }
      if (logClientFilter === 'shared_network') {
        return (
          Boolean(m.sharedWithTeam) ||
          (Array.isArray(m.sharedWithMemberIds) && m.sharedWithMemberIds.length > 0)
        );
      }
      // Specific network member UID filter
      return (
        m.recordedByUserId === logClientFilter ||
        (Array.isArray(m.sharedWithMemberIds) && m.sharedWithMemberIds.includes(logClientFilter))
      );
    });
  }, [
    isRegisteredUser,
    recordedMeals,
    logClientFilter,
    currentUserId,
    currentUserName,
    showSharedNetworkMeals,
  ]);

  const countUserMealsInTimeframe = (tf: MealLogTimeframe): number => {
    if (!isRegisteredUser) {
      return baseScopedMeals.filter((m) => matchesMealCategoryFilter(m, categoryFilter)).length;
    }
    return baseScopedMeals.filter(
      (m) => isDateInTimeframe(m.dateIso, tf) && matchesMealCategoryFilter(m, categoryFilter)
    ).length;
  };

  // Meals within the currently selected timeframe/date window (used to compute live category dropdown counts)
  const timeframeScopedMeals = useMemo(() => {
    if (!isRegisteredUser) {
      if (dateFilter !== 'all') {
        return baseScopedMeals.filter((m) => m.dateIso === dateFilter);
      }
      return baseScopedMeals;
    }
    if (dateFilter !== 'all') {
      return baseScopedMeals.filter((m) => m.dateIso === dateFilter);
    }
    return baseScopedMeals.filter((m) => isDateInTimeframe(m.dateIso, timeframeFilter));
  }, [isRegisteredUser, baseScopedMeals, dateFilter, timeframeFilter]);

  const categoryCounts = useMemo(() => {
    const counts: Record<MealCategoryFilter, number> = {
      all: timeframeScopedMeals.length,
      Breakfast: 0,
      Lunch: 0,
      Dinner: 0,
      Snack: 0,
      'Mid-Morning Fuel': 0,
      'Pre/Post-Workout': 0,
    };
    for (const m of timeframeScopedMeals) {
      if (m.mealSlot === 'Snack' || m.isSnack) {
        counts.Snack += 1;
      } else if (m.mealSlot in counts) {
        counts[m.mealSlot as MealCategoryFilter] += 1;
      }
    }
    return counts;
  }, [timeframeScopedMeals]);

  const filteredRecordedMeals = useMemo(() => {
    return timeframeScopedMeals.filter((m) => matchesMealCategoryFilter(m, categoryFilter));
  }, [timeframeScopedMeals, categoryFilter]);

  const sugarTraffic = getUkTrafficLight('sugar', totals.sugarGrams, estimatedPortionGrams);
  const saltTraffic = getUkTrafficLight('salt', totals.saltGrams, estimatedPortionGrams);
  const fatTraffic = getUkTrafficLight('fat', totals.fatGrams, estimatedPortionGrams);
  const satFatTraffic = getUkTrafficLight('satFat', totals.satFatGrams, estimatedPortionGrams);

  return (
    <section
      id="meal-photo-ai"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 border-b border-slate-200 bg-white"
    >
      {/* Compact Top Header Bar matching AI Meal Planner theme */}
      <header className="w-full flex flex-col gap-2.5 mb-5 pb-4 border-b border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider text-rose-700 font-semibold">
            {onBackToHome && (
              <button
                type="button"
                onClick={onBackToHome}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-sans font-semibold transition-colors cursor-pointer mr-1"
              >
                ← Back to Home
              </button>
            )}
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span>AI Meal Scanner</span>
            <span aria-hidden="true">·</span>
            <span>Ingredient, Sugar &amp; Salt Assumptions</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMoreInfo((prev) => !prev)}
              aria-expanded={showMoreInfo}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                showMoreInfo
                  ? 'bg-rose-700 text-white border-rose-700 hover:bg-rose-800'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
              }`}
            >
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>More Information</span>
              {showMoreInfo ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>

            {basicAdminPreviewMode ? (
              <>
                <span className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-rose-600" />
                  <span>Basic Admin AI Scanner (Meal Logging Off)</span>
                </span>
                {onEnableAdminClientMode && (
                  <button
                    type="button"
                    onClick={onEnableAdminClientMode}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Also Set Myself as a Client User</span>
                  </button>
                )}
                {onNavigateToAdminConsole && (
                  <button
                    type="button"
                    onClick={onNavigateToAdminConsole}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Trainer Admin Panel →
                  </button>
                )}
              </>
            ) : isMealSectionLockedForNewClients ? (
              <button
                type="button"
                onClick={() => setShowFree14DayOfferModal(true)}
                className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg inline-flex items-center gap-1.5 shadow-xs cursor-pointer tabular-nums whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5 text-slate-950 shrink-0" />
                <span>
                  {isAccessRequestPendingApproval
                    ? '7-Day Free Access Pending Approval'
                    : 'Request 7-Day Free Access'}
                </span>
              </button>
            ) : (
              <>
                {isFreeUserPreviewMode && (
                  <button
                    type="button"
                    onClick={() => setShowFree14DayOfferModal(true)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>
                      {freeUserTestsRemaining} of {effectiveMaxFreeAiMealTests} free tries left
                    </span>
                  </button>
                )}
                {isFreeTrialFairUsageTier && (
                  <span className="px-3 py-1.5 text-xs font-bold text-emerald-950 bg-emerald-100 border border-emerald-300 rounded-lg inline-flex items-center gap-1.5 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-emerald-700" />
                    <span>
                      7-Day Free Access: Unlimited Scans ({accessEval.daysRemaining ?? 7}d left)
                    </span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowTargetsEditor((prev) => !prev)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Target className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                  <span>Daily Nutrition Targets</span>
                  {showTargetsEditor ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
                {userAccessTier === 'admin' && onNavigateToAdminConsole && (
                  <button
                    type="button"
                    onClick={onNavigateToAdminConsole}
                    className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Trainer Admin Panel →
                  </button>
                )}
                {onOpenMealTrackerPro && (
                  <button
                    type="button"
                    onClick={onOpenMealTrackerPro}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>AI Meal Planner (14-Day Plan) →</span>
                  </button>
                )}
                {onNavigateToFitnessTracker2 && (
                  <button
                    type="button"
                    onClick={onNavigateToFitnessTracker2}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Fitness Hub →
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <h1 className="w-full font-display text-3xl font-bold text-slate-900 uppercase tracking-tight">
          {basicAdminPreviewMode
            ? 'Basic AI Meal Scanner — Admin Plate & Ingredient Nutrition Scanner'
            : 'Photograph Your Meals — AI Ingredient, Sugar & Salt Assumptions Synced with Fitness Hub'}
        </h1>

        {showMoreInfo && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-1">
            <div className="lg:col-span-8">
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl">
                Snap a photo of your plate, upload a meal image, or scan any UK product barcode. We
                identify visible ingredients and portion weights, calculate your{' '}
                <strong className="text-slate-900">
                  calories, protein, carbs, fats, sugars &amp; salt
                </strong>{' '}
                with UK traffic-light ratings, let you fine-tune portion assumptions, and sync
                directly with your daily macro goals.
              </p>
            </div>
            <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="text-xs font-mono uppercase tracking-wider text-slate-500 font-semibold">
                Included in the AI Meal Scanner
              </div>
              <ul className="text-xs text-slate-700 space-y-1.5">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>Instant Meal Photo &amp; UK Barcode Nutrition Scan</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Ingredient Weights, Macro, Sugar &amp; Salt Assumptions</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>UK Traffic-Light Ratings &amp; Editable Portion Sizes</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>7-Day Diet Summary &amp; Automatic Fitness Hub Sync</span>
                </li>
              </ul>
            </div>
          </div>
        )}
      </header>

      {/* Complimentary 3-Try Visitor Preview Banner */}
      {isFreeUserPreviewMode && !isMealSectionLockedForNewClients && (
        <VisitorComplimentaryTrialBanner
          toolName="AI Meal Scanner"
          actionUnitSingular="scan"
          actionUnitPlural="scans"
          usedCount={freeUserTestsUsed}
          maxTries={effectiveMaxFreeAiMealTests}
          isViewingFinalResult={allowViewingFinalVisitorResult}
          onRequestSevenDayAccess={() => setShowFree14DayOfferModal(true)}
          onJoinAsMember={onOpenAuthModal ? () => onOpenAuthModal('register') : undefined}
          onSwitchToOtherTool={onOpenMealTrackerPro}
          otherToolName="AI Meal Planner"
        />
      )}

      {/* Basic Admin Preview Mode Banner */}
      {basicAdminPreviewMode && (
        <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-slate-900 text-white border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
          <div className="space-y-1 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-300 font-bold">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Admin-Only Mode · Basic AI Meal Scanner (No Personal Meal Logging)</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              As the <strong className="text-white">Trainer Admin</strong>, you are viewing the{' '}
              <strong className="text-amber-300">basic version of the AI Meal Scanner</strong> to
              inspect meal photos, ingredient breakdowns, and portion scaling without logging meals
              or tracking personal calories. Want full client meal logging, fitness trackers, and
              goal tracking? Set yourself also as a <strong className="text-emerald-300">Client User</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={resetAllFreeAiMealTriesToZero}
              className="px-3.5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
              title="Reset Free AI Meal Scanner uses to 0 for this browser"
            >
              Reset Free AI Meal Tries to 0
            </button>
            {onEnableAdminClientMode && (
              <button
                type="button"
                onClick={onEnableAdminClientMode}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
              >
                <UserCheck className="w-4 h-4" />
                <span>Set Myself Also as a Client User</span>
              </button>
            )}
            {onNavigateToAdminConsole && (
              <button
                type="button"
                onClick={onNavigateToAdminConsole}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                Manage in Admin Panel →
              </button>
            )}
          </div>
        </div>
      )}

      {/* REQUEST 7-DAY FREE ACCESS CARD */}
      {isMealSectionLockedForNewClients ? (
        <div className="my-6 max-w-3xl mx-auto rounded-2xl bg-white border-2 border-slate-900 shadow-xl overflow-hidden">
          <div className="bg-slate-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-300 font-bold">
              <Lock className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {isAccessRequestPendingApproval
                  ? '7-Day Free Access · Pending Approval'
                  : '7-Day Free Access · AI Meal Scanner & AI Meal Planner'}
              </span>
            </div>
            <span className="text-xs font-mono uppercase tracking-wider text-slate-300 font-semibold">
              7-Day Free Access or Membership
            </span>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase tracking-tight">
                {isAccessRequestPendingApproval
                  ? 'Your 7-Day Free Access Request Is Pending Approval'
                  : 'Request 7-Day Free Access'}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isAccessRequestPendingApproval
                  ? 'Your 7-Day Free Access request has been submitted and is currently pending approval. Confirm your verification email to activate it automatically — once granted, you will unlock 7 days of free unlimited access to both the AI Meal Scanner and the AI Meal Planner.'
                  : 'Request 7-Day Free Access below to unlock both the AI Meal Scanner and the AI Meal Planner for 7 full days free — or join as a member (£12.99/month or Personal Training) for unlimited ongoing access.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-mono uppercase text-rose-700 font-bold">7-Day Free Access</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">7 Days Free</p>
                <p className="text-xs text-slate-600 mt-0.5">One request unlocks both the AI Meal Scanner and the AI Meal Planner for 7 days.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-mono uppercase text-slate-600 font-bold">Paying User</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">£12.99 / Month</p>
                <p className="text-xs text-slate-600 mt-0.5">Unlimited AI Meal Scanner, AI Meal Planner, Run &amp; Cycle Trackers.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <p className="text-xs font-mono uppercase text-emerald-800 font-bold">Paying Client (PT)</p>
                <p className="text-base font-bold text-emerald-950 mt-0.5">Free Unlimited</p>
                <p className="text-xs text-emerald-800 mt-0.5">Included unlimited for active face-to-face PT clients.</p>
              </div>
            </div>

            {trialRegError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold">
                {trialRegError}
              </div>
            )}

            {trialRegSuccessNotice && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950">
                <div className="flex items-start gap-2.5 text-xs sm:text-sm">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{trialRegSuccessNotice}</span>
                </div>
              </div>
            )}

            <form onSubmit={handleRequest14DayAccessSubmit} className="space-y-4 bg-slate-50 p-5 rounded-xl border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 uppercase font-display">
                  Request 7-Day Free Access
                </h3>
                <span className="text-xs font-mono text-emerald-700 font-semibold">
                  AI Meal Scanner + AI Meal Planner · 7 Days Free
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Jordan Taylor"
                    value={trialRegName}
                    onChange={(e) => setTrialRegName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="e.g., jordan@example.co.uk"
                    value={trialRegEmail}
                    onChange={(e) => setTrialRegEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                New clients receive a system verification email to confirm email ownership and set their password twice — once confirmed, your 7-Day Free Access is automatically approved for both the AI Meal Scanner and AI Meal Planner.
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="submit"
                  disabled={isSubmittingTrialRequest}
                  className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    {isSubmittingTrialRequest
                      ? 'Submitting Request...'
                      : 'Request 7-Day Free Access →'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenUnifiedSignIn}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Already Registered? Sign In</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
      <>
      <div className="relative">

      {/* Workout Goal Selector (Assumes Daily Calories ONLY Once User Picks Goal or Completes Questionnaire) */}
      {!dailyTargets.caloriesAssumed ? (
        <div className="mb-8 rounded-2xl border-2 border-amber-300 bg-amber-50/90 p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1 max-w-3xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-200/80 text-amber-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
                <Target className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                <span>Calorie Requirement Not Assumed Yet</span>
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                Select Your Workout Goal to Calculate Your Required Daily Calories
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                Because you haven&apos;t completed your Questionnaire yet, no daily calorie count is
                being assumed. Choose a <strong>Workout Goal</strong> below to immediately calculate
                your daily calorie &amp; macro requirements (and update your Workout Schedule), or
                complete the full Questionnaire for bespoke numbers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('collett-open-goals-discovery-modal'));
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-extrabold uppercase tracking-wide inline-flex items-center gap-2 cursor-pointer shrink-0 self-start lg:self-center shadow-xs"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Complete Questionnaire →</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {WORKOUT_GOAL_SELECTOR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectWorkoutGoal(opt.id)}
                className="text-left p-3.5 rounded-xl border border-amber-300 bg-white hover:border-slate-900 hover:bg-slate-900 hover:text-white group transition-all cursor-pointer space-y-1 shadow-2xs"
              >
                <div className="text-xs font-extrabold text-slate-900 group-hover:text-amber-300">
                  {opt.label}
                </div>
                <div className="text-[11px] text-slate-600 group-hover:text-slate-300 leading-snug">
                  {opt.calorieNote}
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="mb-6 px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 text-[11px] min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white font-mono font-bold uppercase text-[10px] shrink-0">
              <Target className="w-3 h-3" />
              <span>Active Workout Goal</span>
            </span>
            <strong className="text-slate-900 truncate">
              {(isGoalFixedByQuestionnaire && questionnaireGoalInfo.workoutGoalLabel) ||
                dailyTargets.selectedWorkoutGoalLabel ||
                clientGoal ||
                'Custom Goal'}
            </strong>
            {isGoalFixedByQuestionnaire && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 text-amber-300 text-[10px] font-mono font-bold uppercase shrink-0">
                <Lock className="w-2.5 h-2.5 shrink-0" />
                <span>Set by Questionnaire</span>
              </span>
            )}
            <span className="text-slate-400 shrink-0" aria-hidden="true">·</span>
            <span className="font-mono font-bold text-emerald-900 tabular-nums lg:whitespace-nowrap">
              Required: {dailyTargets.caloriesKcal} kcal/day ({dailyTargets.proteinGrams}g P ·{' '}
              {dailyTargets.carbsGrams}g C · {dailyTargets.fatGrams}g F · ≤{dailyTargets.sugarMaxGrams}g Sugar)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {WORKOUT_GOAL_SELECTOR_OPTIONS.map((opt) => {
              const effectiveGoalId =
                isGoalFixedByQuestionnaire && questionnaireGoalInfo.workoutGoalType
                  ? questionnaireGoalInfo.workoutGoalType
                  : dailyTargets.selectedWorkoutGoal;
              const isActive = effectiveGoalId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectWorkoutGoal(opt.id)}
                  title={
                    isGoalFixedByQuestionnaire
                      ? 'Your Fitness Goal is fixed by your completed questionnaire. Click to update via your questionnaire.'
                      : `Set Workout Goal to ${opt.label}`
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer border inline-flex items-center gap-1 ${
                    isActive
                      ? 'bg-slate-900 text-white border-slate-900'
                      : isGoalFixedByQuestionnaire
                        ? 'bg-white/80 text-slate-500 border-slate-200 hover:border-slate-400'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  {isGoalFixedByQuestionnaire && !isActive && (
                    <Lock className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                  )}
                  <span>{opt.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Custom Daily Targets Bar */}
      {showTargetsEditor && (
        <div className="mb-8 p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Your Daily Calories, Macro, Sugar &amp; Salt Targets
              </h3>
              <p className="text-xs text-slate-500">
                {isGoalFixedByQuestionnaire
                  ? 'Your Fitness Goal is fixed to your completed questionnaire. You can still fine-tune individual daily macro numbers below.'
                  : 'Select a Workout Goal or adjust individual daily numbers used to benchmark each meal.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDailyTargets(DEFAULT_DAILY_TARGETS);
                syncUnifiedDailyMacroTargets({
                  ...DEFAULT_DAILY_TARGETS,
                  userConfigured: true,
                  source: 'meal_ai_reset_defaults',
                });
              }}
              className="text-xs font-semibold text-rose-700 hover:underline self-start sm:self-auto cursor-pointer"
            >
              Reset to UK Coaching Defaults
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 pb-2 border-b border-slate-200">
            <span className="text-[11px] font-bold uppercase text-slate-600">
              Workout Goal Preset:
            </span>
            {WORKOUT_GOAL_SELECTOR_OPTIONS.map((opt) => {
              const effectivePresetGoalId =
                isGoalFixedByQuestionnaire && questionnaireGoalInfo.workoutGoalType
                  ? questionnaireGoalInfo.workoutGoalType
                  : dailyTargets.selectedWorkoutGoal;
              const isPresetActive = effectivePresetGoalId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectWorkoutGoal(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors inline-flex items-center gap-1 ${
                    isPresetActive
                      ? 'bg-slate-900 text-white border-slate-900'
                      : isGoalFixedByQuestionnaire
                        ? 'bg-white/80 text-slate-500 border-slate-300 hover:bg-slate-100'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {isGoalFixedByQuestionnaire && !isPresetActive && (
                    <Lock className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                  )}
                  <span>{opt.shortLabel}</span>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Daily Calories (kcal)
              </label>
              <input
                type="number"
                value={dailyTargets.caloriesKcal}
                onChange={(e) => {
                  const nextKcal = Math.max(800, Math.min(8000, parseInt(e.target.value || '2300', 10)));
                  const balanced = computeBalancedMacrosForCalories(nextKcal, {
                    proteinGrams: dailyTargets.proteinGrams,
                    carbsGrams: dailyTargets.carbsGrams,
                    fatGrams: dailyTargets.fatGrams,
                  });
                  const next: DailyNutritionTargets = {
                    ...dailyTargets,
                    caloriesKcal: balanced.caloriesKcal,
                    proteinGrams: balanced.proteinGrams,
                    carbsGrams: balanced.carbsGrams,
                    fatGrams: balanced.fatGrams,
                    fibreMinGrams: balanced.fibreMinGrams,
                  };
                  setDailyTargets(next);
                  syncUnifiedDailyMacroTargets({
                    ...next,
                    userConfigured: true,
                    source: 'meal_ai_calories',
                  });
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Protein Target (g)
              </label>
              <input
                type="number"
                value={dailyTargets.proteinGrams}
                onChange={(e) => {
                  const nextProtein = Math.max(20, Math.min(500, parseInt(e.target.value || '175', 10)));
                  const nextCalories = Math.round(
                    nextProtein * 4 + dailyTargets.carbsGrams * 4 + dailyTargets.fatGrams * 9
                  );
                  const next: DailyNutritionTargets = {
                    ...dailyTargets,
                    proteinGrams: nextProtein,
                    caloriesKcal: nextCalories,
                  };
                  setDailyTargets(next);
                  syncUnifiedDailyMacroTargets({
                    ...next,
                    userConfigured: true,
                    source: 'meal_ai_protein',
                  });
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Max Sugars (g/day)
              </label>
              <input
                type="number"
                value={dailyTargets.sugarMaxGrams}
                onChange={(e) => {
                  const nextSugar = Math.max(10, parseInt(e.target.value || '45', 10));
                  const next: DailyNutritionTargets = {
                    ...dailyTargets,
                    sugarMaxGrams: nextSugar,
                  };
                  setDailyTargets(next);
                  syncUnifiedDailyMacroTargets({
                    ...next,
                    userConfigured: true,
                    source: 'meal_ai_sugar',
                  });
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Max Salt (g/day UK)
              </label>
              <input
                type="number"
                step="0.5"
                value={dailyTargets.saltMaxGrams}
                onChange={(e) => {
                  const nextSalt = Math.max(1, parseFloat(e.target.value || '6'));
                  const next: DailyNutritionTargets = {
                    ...dailyTargets,
                    saltMaxGrams: nextSalt,
                  };
                  setDailyTargets(next);
                  syncUnifiedDailyMacroTargets({
                    ...next,
                    userConfigured: true,
                    source: 'meal_ai_salt',
                  });
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Carbs Target (g)
              </label>
              <input
                type="number"
                value={dailyTargets.carbsGrams}
                onChange={(e) => {
                  const nextCarbs = Math.max(20, Math.min(1200, parseInt(e.target.value || '225', 10)));
                  const nextCalories = Math.round(
                    dailyTargets.proteinGrams * 4 + nextCarbs * 4 + dailyTargets.fatGrams * 9
                  );
                  const next: DailyNutritionTargets = {
                    ...dailyTargets,
                    carbsGrams: nextCarbs,
                    caloriesKcal: nextCalories,
                  };
                  setDailyTargets(next);
                  syncUnifiedDailyMacroTargets({
                    ...next,
                    userConfigured: true,
                    source: 'meal_ai_carbs',
                  });
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Fat Target (g)
              </label>
              <input
                type="number"
                value={dailyTargets.fatGrams}
                onChange={(e) => {
                  const nextFat = Math.max(10, Math.min(400, parseInt(e.target.value || '72', 10)));
                  const nextCalories = Math.round(
                    dailyTargets.proteinGrams * 4 + dailyTargets.carbsGrams * 4 + nextFat * 9
                  );
                  const next: DailyNutritionTargets = {
                    ...dailyTargets,
                    fatGrams: nextFat,
                    caloriesKcal: nextCalories,
                  };
                  setDailyTargets(next);
                  syncUnifiedDailyMacroTargets({
                    ...next,
                    userConfigured: true,
                    source: 'meal_ai_fat',
                  });
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Min Fibre (g/day)
              </label>
              <input
                type="number"
                value={dailyTargets.fibreMinGrams}
                onChange={(e) => {
                  const nextFibre = Math.max(10, parseInt(e.target.value || '28', 10));
                  const next: DailyNutritionTargets = {
                    ...dailyTargets,
                    fibreMinGrams: nextFibre,
                  };
                  setDailyTargets(next);
                  syncUnifiedDailyMacroTargets({
                    ...next,
                    userConfigured: true,
                    source: 'meal_ai_fibre',
                  });
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Status / Feedback Notice */}
      {feedbackNotice && (
        <div
          className={`mb-6 px-3.5 py-2.5 rounded-xl border flex items-start lg:items-center justify-between gap-2.5 text-[11px] sm:text-[12px] leading-snug tracking-[-0.01em] ${
            feedbackNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : feedbackNotice.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          <div className="flex items-start lg:items-center gap-2 min-w-0">
            <Sparkles
              className={`w-3.5 h-3.5 shrink-0 mt-0.5 lg:mt-0 ${
                feedbackNotice.type === 'success'
                  ? 'text-emerald-600'
                  : feedbackNotice.type === 'warning'
                    ? 'text-amber-600'
                    : 'text-rose-400'
              }`}
            />
            <span
              className={
                feedbackNotice.text.startsWith('Workout Goal set to')
                  ? 'lg:whitespace-nowrap lg:truncate'
                  : ''
              }
              title={feedbackNotice.text}
            >
              {feedbackNotice.text}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            className="text-[11px] opacity-75 hover:opacity-100 shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

        {/* STEP 1 & STEP 2 GRID: Left = Photograph / Upload Meal + Personal Log & Network Sharing Destination | Right = AI Assumptions & User Correction Workbench */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start transition-all duration-300">
        {/* LEFT COLUMN (5 Cols): Step 1 — Photograph / Upload Your Meal + Personal Log & Network Sharing Destination underneath */}
        <div className="lg:col-span-5 space-y-6">
          <div className="border border-slate-200 rounded-xl p-5 sm:p-6 bg-slate-50/60 space-y-5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-rose-700 font-semibold">
                Step 1 · Capture or Upload Meal Photo
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                Photograph Your Plate for AI Analysis
              </h3>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              Confidence: {aiConfidencePercent}%
            </span>
          </div>

          {/* Photo Preview Frame or Active Mobile/Tablet Camera Stream */}
          <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 aspect-[16/10] flex items-center justify-center">
            {isCameraOpen ? (
              <>
                <video
                  ref={liveVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-slate-950/80 to-transparent p-3 flex items-center justify-between gap-2 text-white">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    LIVE CAMERA ACTIVE
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenMobileTabletCamera(
                          cameraFacingMode === 'environment' ? 'user' : 'environment'
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-semibold bg-slate-800/90 hover:bg-slate-700 text-white rounded-md border border-slate-600 cursor-pointer"
                    >
                      Flip Camera
                    </button>
                    <button
                      type="button"
                      onClick={stopLiveCameraStream}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-rose-600/90 hover:bg-rose-700 text-white rounded-md cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/60 to-transparent p-3.5 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={handleCaptureFrameFromLiveCamera}
                    className="px-5 py-2.5 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-full shadow-md inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Snap Meal Photo Now</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                {photoDataUrl && photoDataUrl.trim().length > 0 ? (
                  <img
                    src={repairMealPhotoDataUrl(photoDataUrl, mealTitle) || undefined}
                    alt={mealTitle || 'Meal photo'}
                    onError={(e) => {
                      const target = e.currentTarget;
                      const fallback = '/assets/meals/grilled_chicken_quinoa_bowl.jpg';
                      if (!target.src.endsWith(fallback)) {
                        target.src = fallback;
                      }
                    }}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-300 p-6 text-center bg-slate-900">
                    <Camera className="w-8 h-8 text-amber-400" />
                    <div className="text-xs sm:text-sm font-bold text-white">
                      No Meal Photo Uploaded Yet
                    </div>
                    <div className="text-[11px] text-slate-400 max-w-xs">
                      Upload a photo or use your camera to scan your meal and generate real nutrition
                      data.
                    </div>
                  </div>
                )}
                {isViewingDefaultPepperoniPreview && !isAnalyzingPhoto && (
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-amber-400/95 text-slate-950 text-[10px] font-mono font-bold uppercase tracking-wider shadow-sm">
                    Default Preview Only · Not Counted
                  </div>
                )}
                {isAnalyzingPhoto && (
                  <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-white p-4 text-center">
                    <RefreshCw className="w-7 h-7 text-rose-400 animate-spin" />
                    <div className="text-xs sm:text-sm font-bold tracking-wide">
                      Gemini Vision AI Scanning Your Plate...
                    </div>
                    <div className="text-[11px] font-mono text-slate-300">
                      Estimating ingredients, portion weights &amp; accurate calories
                    </div>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent p-3.5 flex items-end justify-between gap-2 text-white">
                  <div>
                    <div className="text-[11px] font-mono text-rose-300 truncate max-w-[260px]">
                      {uploadedFileLabel}
                    </div>
                    <div className="text-xs sm:text-sm font-bold leading-snug line-clamp-1">
                      {mealTitle}
                    </div>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <div className="text-sm font-bold text-emerald-300 tabular-nums">
                      {totals.caloriesKcal} kcal
                    </div>
                    <div className="text-[10px] text-slate-300 tabular-nums">
                      ~{estimatedPortionGrams}g portion
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Hidden File & Camera Inputs */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoFileChange}
            className="hidden"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoFileChange}
            className="hidden"
          />

          {/* Camera & Upload Buttons */}
          <div className="space-y-2">
            <div
              className={`grid grid-cols-1 ${isMobileOrTablet ? 'sm:grid-cols-2' : ''} gap-2.5`}
            >
              {isMobileOrTablet && (
                <button
                  type="button"
                  disabled={isRequestingCamera}
                  onClick={() => handleOpenMobileTabletCamera('environment')}
                  title="Request camera access and open camera to photograph your meal"
                  className="py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{isRequestingCamera ? 'Requesting Camera...' : 'Take Meal Photo'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="py-2.5 px-4 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-slate-700 shrink-0" />
                <span>Upload Meal Image</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-500 px-0.5">
              <span>Logging packaged food or a drink? You can scan its barcode if you prefer.</span>
              <button
                type="button"
                onClick={() => setIsBarcodeScannerOpen(true)}
                className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-900 font-medium underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ScanBarcode className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>Scan barcode</span>
              </button>
            </div>
          </div>

          {/* Quick-Test Sample Meal Photographs — Removed automatically once user has uploaded > 3 meals */}
          {userUploadedMealsCount <= 3 && (
            <div className="space-y-2 pt-1">
              <div className="text-xs font-semibold text-slate-700">
                Or test immediately with a sample photographed meal:
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {SAMPLE_PRESET_MEALS.filter(
                  (preset) => !(hasUserUploadedPlate && preset.id === 'stone_baked_pizza')
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectSamplePreset(preset)}
                    className="text-left px-3 py-2 text-xs bg-white hover:bg-slate-100 border border-slate-200 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="font-medium text-slate-800 truncate">{preset.label}</span>
                    <span className="font-mono text-[11px] text-rose-700 shrink-0">
                      Load Plate →
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Date, Time, Meal Slot & Optional Context Note Before Scanning */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Meal Date
                </label>
                <UkDateInput
                  value={selectedDateIso}
                  onChange={(e) => setSelectedDateIso(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Time
                </label>
                <input
                  type="time"
                  value={selectedTimeLabel}
                  onChange={(e) => {
                    const nextTime = e.target.value;
                    setSelectedTimeLabel(nextTime);
                    setSelectedMealSlot(assumeMealSlotFromTimeLabel(nextTime));
                  }}
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Meal Slot
                </label>
                <select
                  value={selectedMealSlot}
                  onChange={(e) => setSelectedMealSlot(e.target.value as MealSlotType)}
                  className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value="Breakfast">Breakfast</option>
                  <option value="Mid-Morning Fuel">Mid-Morning Fuel</option>
                  <option value="Lunch">Lunch</option>
                  <option value="Pre/Post-Workout">Pre/Post-Workout</option>
                  <option value="Dinner">Dinner</option>
                  <option value="Snack">Snack</option>
                </select>
              </div>
            </div>

            {detectedPhotoExifSummary && (
              <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-mono text-emerald-900 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Auto-populated from photo: {detectedPhotoExifSummary}</span>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Optional Context Note for AI (e.g., cooking method, restaurant vs homemade, sauces)
              </label>
              <input
                type="text"
                value={userContextHint}
                onChange={(e) => setUserContextHint(e.target.value)}
                placeholder="e.g., Air-fried chicken breast, low-salt soy glaze, 180g cooked rice..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={isAnalyzingPhoto || isDailyFairUsageBlocked}
                onClick={() =>
                  runGeminiPhotoAnalysis(
                    photoDataUrl,
                    photoMimeType,
                    selectedMealSlot,
                    userContextHint,
                    true
                  )
                }
                className="w-full py-3 px-4 text-xs sm:text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                {isAnalyzingPhoto ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Scanning Photo &amp; Generating AI Assumptions...</span>
                  </>
                ) : isDailyFairUsageBlocked ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>
                      Complimentary Preview Complete ({dailyFairUsageUsed}/
                      {effectiveDailyFairUsageLimit} free tries used)
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Analyse Meal Photo with AI</span>
                    {!hasUnlimitedAiUsage && isFreeUserPreviewMode && (
                      <span className="px-2 py-0.5 rounded bg-rose-800/80 text-[11px] font-mono">
                        {freeUserTestsRemaining}/{effectiveMaxFreeAiMealTests} free tries left
                      </span>
                    )}
                  </>
                )}
              </button>

              {basicAdminPreviewMode ? (
                <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-[11px] text-slate-700 leading-snug">
                  <strong className="text-slate-900">Admin Basic Scanner Mode:</strong> Personal meal
                  logging &amp; daily calorie tracking are disabled for Admin-only accounts.{' '}
                  {onEnableAdminClientMode && (
                    <button
                      type="button"
                      onClick={onEnableAdminClientMode}
                      className="font-bold text-emerald-700 underline hover:text-emerald-800 cursor-pointer"
                    >
                      Set yourself also as a Client User
                    </button>
                  )}{' '}
                  if you want to log meals.
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isSavingToLog || isAnalyzingPhoto}
                    onClick={handleSaveMealToLongitudinalLog}
                    className={`w-full py-3 px-4 text-xs sm:text-sm font-bold rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs ${
                      isViewingDefaultPepperoniPreview
                        ? 'text-slate-700 bg-slate-200 hover:bg-slate-300 border border-slate-300'
                        : canRecordMeals
                          ? 'text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60'
                          : 'text-slate-950 bg-amber-400 hover:bg-amber-300 border border-amber-500'
                    }`}
                  >
                    {isViewingDefaultPepperoniPreview ? (
                      <>
                        <Upload className="w-4 h-4 text-slate-700 shrink-0" />
                        <span>
                          Upload Your Own Plate First (Default Preview Never Counted)
                        </span>
                      </>
                    ) : canRecordMeals ? (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>
                          {isSavingToLog
                            ? 'Recording & Syncing Assumptions to Fitness Hub...'
                            : `Record Meal & Sync Assumptions to Fitness Hub (${totals.caloriesKcal} kcal · ${totals.proteinGrams}g P)`}
                        </span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 text-slate-950 shrink-0" />
                        <span>
                          Record Meal (Request Free 1-Week Trial to Unlock)
                        </span>
                      </>
                    )}
                  </button>
                  {!canRecordMeals && (
                    <p className="text-[11px] text-slate-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 leading-snug">
                      <strong className="text-slate-900">Members Only:</strong>{' '}
                      <button
                        type="button"
                        onClick={() => setShowFree14DayOfferModal(true)}
                        className="font-bold text-rose-700 underline hover:text-rose-800 cursor-pointer"
                      >
                        Request Access for a Free 1-Week Trial
                      </button>{' '}
                      to unlock the Fitness &amp; AI Meal Scanner.
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Meal Percentage of Daily Targets Section */}
            <div className="pt-3.5 border-t border-slate-200 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-900">
                    Meal Share of Daily Intake Targets
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {dailyTargets.caloriesAssumed
                      ? 'Percentage of your daily macro & calorie targets represented by this meal'
                      : 'Select a Workout Goal or complete your Questionnaire to unlock daily % benchmarks'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowTargetsEditor((prev) => !prev);
                    if (!showTargetsEditor) {
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                  className="text-[11px] font-semibold text-rose-700 hover:text-rose-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {showTargetsEditor ? 'Hide Targets' : 'Edit Targets'}
                </button>
              </div>

              {!dailyTargets.caloriesAssumed ? (
                <div className="p-3.5 rounded-xl border border-amber-300 bg-amber-50/80 space-y-2.5">
                  <p className="text-xs font-semibold text-amber-950">
                    Required daily calories are not assumed yet. Pick your Workout Goal to
                    calculate what percentage of your daily budget this meal covers:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {WORKOUT_GOAL_SELECTOR_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectWorkoutGoal(opt.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-900 hover:text-white border border-amber-300 text-[11px] font-bold text-slate-900 cursor-pointer transition-colors"
                      >
                        {opt.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border-y border-slate-100">
                  {[
                    {
                      id: 'calories',
                      label: 'Daily Calories Target (kcal)',
                      mealValue: `${totals.caloriesKcal} kcal`,
                      targetValue: `${dailyTargets.caloriesKcal} kcal`,
                      percent: Math.round(
                        (totals.caloriesKcal / Math.max(1, dailyTargets.caloriesKcal)) * 100
                      ),
                    },
                    {
                      id: 'carbs',
                      label: 'Daily Carbohydrates Target (g)',
                      mealValue: `${totals.carbsGrams}g`,
                      targetValue: `${dailyTargets.carbsGrams}g`,
                      percent: Math.round(
                        (totals.carbsGrams / Math.max(1, dailyTargets.carbsGrams)) * 100
                      ),
                    },
                    {
                      id: 'protein',
                      label: 'Daily Protein Target (g)',
                      mealValue: `${totals.proteinGrams}g`,
                      targetValue: `${dailyTargets.proteinGrams}g`,
                      percent: Math.round(
                        (totals.proteinGrams / Math.max(1, dailyTargets.proteinGrams)) * 100
                      ),
                    },
                    {
                      id: 'fat',
                      label: 'Daily Dietary Fat Target (g)',
                      mealValue: `${totals.fatGrams}g`,
                      targetValue: `${dailyTargets.fatGrams}g`,
                      percent: Math.round(
                        (totals.fatGrams / Math.max(1, dailyTargets.fatGrams)) * 100
                      ),
                    },
                  ].map((row) => {
                    const isOverDaily = row.percent > 100;
                    const isHighShare = row.percent >= 75 && row.percent <= 100;
                    const barColorClass = isOverDaily
                      ? 'bg-rose-600'
                      : isHighShare
                        ? 'bg-amber-500'
                        : 'bg-emerald-600';
                    const pctTextColorClass = isOverDaily
                      ? 'text-rose-700'
                      : isHighShare
                        ? 'text-amber-700'
                        : 'text-emerald-700';

                    return (
                      <div key={row.id} className="py-2.5 space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800">{row.label}</span>
                          <div className="font-mono tabular-nums text-right shrink-0">
                            <span className={`text-xs font-extrabold ${pctTextColorClass}`}>
                              {row.percent}%
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {' '}
                              · {row.mealValue} / {row.targetValue}
                            </span>
                          </div>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-opacity ${barColorClass} ${getTargetBarWidthClass(
                              row.percent
                            )}`}
                          />
                        </div>
                        {isOverDaily && (
                          <div className="text-[11px] text-rose-700 font-medium">
                            Exceeds full-day target on its own (+{row.percent - 100}%)
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {!isViewingDefaultPepperoniPreview &&
              isFatBastardAllowed &&
              totals.caloriesKcal > fatBastardCalorieThreshold && (
              <button
                type="button"
                onClick={() => setShowFatBastardAlert(true)}
                className="w-full py-2.5 px-3 text-xs font-extrabold uppercase tracking-wider text-white bg-red-600 hover:bg-red-700 border-2 border-red-300 rounded-lg shadow-md animate-pulse flex items-center justify-center gap-2 cursor-pointer"
              >
                <AlertTriangle className="w-4 h-4 text-yellow-300 shrink-0" />
                <span>
                  🚨 Fat Bastard Alert: {totals.caloriesKcal} kcal (&gt;{fatBastardCalorieThreshold} kcal) — View Alert
                </span>
              </button>
            )}

            {isAdminOrDeveloper && (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-red-600" />
                    Admin · Fat Bastard Alert Limit: {fatBastardCalorieThreshold} kcal
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                      fatBastardPopupState.ruleEnabled
                        ? 'bg-red-100 text-red-700'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {fatBastardPopupState.ruleEnabled
                      ? 'Popup Active (Popups)'
                      : 'Popup OFF (Enable in Popups)'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleAdminAdjustFatBastardThreshold(fatBastardCalorieThreshold + 50)
                    }
                    className="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                  >
                    +50 kcal
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleAdminAdjustFatBastardThreshold(fatBastardCalorieThreshold + 100)
                    }
                    className="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                  >
                    +100 kcal
                  </button>
                  {[900, 1000, 1200, 1500].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleAdminAdjustFatBastardThreshold(preset)}
                      className={`px-2 py-1 rounded-md text-[11px] font-mono font-bold border cursor-pointer ${
                        fatBastardCalorieThreshold === preset
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={300}
                    step={50}
                    value={fatBastardCalorieThreshold}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val) && val >= 300) {
                        handleAdminAdjustFatBastardThreshold(val);
                      }
                    }}
                    aria-label="Fat Bastard Calorie Threshold per Meal"
                    className="w-20 px-2 py-1 rounded-md border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                  />
                </div>
              </div>
            )}
          </div>
          </div>
        </div>

        {/* RIGHT COLUMN (7 Cols): Step 2 — AI Nutritional Assumptions & Interactive User Correction Workbench */}
        <div
          id="meal-ai-correction-workbench"
          className="lg:col-span-7 border border-slate-200 rounded-xl p-5 sm:p-6 bg-white space-y-6"
        >
          {/* Workbench Header & Correction Status */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 font-semibold">
                  Step 2 · AI Nutritional Assumptions &amp; User Corrections
                </span>
                {isViewingDefaultPepperoniPreview ? (
                  <span className="px-2 py-0.5 text-[11px] font-semibold bg-amber-100 text-amber-900 rounded border border-amber-300">
                    Default Preview Only · Not Counted Toward Client Values
                  </span>
                ) : userCorrected ? (
                  <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-100 text-emerald-800 rounded border border-emerald-200">
                    User-Corrected Assumptions Applied
                  </span>
                ) : (
                  <span className="px-2 py-0.5 text-[11px] font-semibold bg-amber-50 text-amber-800 rounded border border-amber-200">
                    Initial AI Visual Assumptions (Editable)
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="text"
                  value={mealTitle}
                  onChange={(e) => {
                    setMealTitle(e.target.value);
                    setUserCorrected(true);
                  }}
                  className="text-lg sm:text-xl font-bold text-slate-900 bg-transparent border-b border-dashed border-slate-300 focus:border-slate-900 focus:outline-none w-full"
                  aria-label="Editable Meal Title"
                />
                <Edit3 className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
            </div>

            {editingExistingMealId && (
              <button
                type="button"
                onClick={() => {
                  const persisted = readPersistedUploadedPlateForUser(currentUserId);
                  if (persisted) {
                    applyPersistedPlateToWorkbench(persisted);
                  } else {
                    applyDefaultPepperoniPreviewToWorkbench();
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0 cursor-pointer"
              >
                Cancel Editing Past Meal
              </button>
            )}
          </div>

          {/* Collapsible AI Snack vs Full Meal Classification Banner Dropdown */}
          {(detectedAsSnack || hasSnackClassificationToggle) && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/90 overflow-hidden">
              <button
                type="button"
                onClick={() => setIsSnackBannerDropdownOpen((prev) => !prev)}
                aria-expanded={isSnackBannerDropdownOpen}
                className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-amber-100/60 transition-colors cursor-pointer"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-amber-700 shrink-0" />
                  <span className="text-xs font-bold text-amber-950 truncate">
                    {detectedAsSnack || selectedMealSlot === 'Snack'
                      ? `Classified as Snack: "${mealTitle}" (${totals.caloriesKcal} kcal)`
                      : `Classified as Full Meal (${selectedMealSlot}): "${mealTitle}"`}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900 shrink-0 whitespace-nowrap">
                  <span>
                    {isSnackBannerDropdownOpen
                      ? 'Close Dropdown'
                      : detectedAsSnack || selectedMealSlot === 'Snack'
                        ? 'Change to Full Meal'
                        : 'Change Meal / Snack'}
                  </span>
                  {isSnackBannerDropdownOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>

              {isSnackBannerDropdownOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-50">
                  <div className="space-y-1">
                    <p className="text-xs text-amber-950 leading-snug">
                      {snackDetectionReason ||
                        `Estimated ~${estimatedPortionGrams}g (${totals.caloriesKcal} kcal). Choose whether to save this upload as a Snack or classify it back as a Full Meal.`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label="Meal vs Snack Classification"
                      value={selectedMealSlot === 'Snack' || detectedAsSnack ? 'snack' : 'full_meal'}
                      onChange={(e) => {
                        if (e.target.value === 'full_meal') {
                          handleSwitchClassificationBackToFullMeal();
                        } else {
                          setSelectedMealSlot('Snack');
                          setDetectedAsSnack(true);
                        }
                      }}
                      className="px-2.5 py-2 text-xs font-semibold bg-white border border-amber-300 text-slate-900 rounded-lg cursor-pointer"
                    >
                      <option value="snack">Snack</option>
                      <option value="full_meal">Full Meal</option>
                    </select>

                    {!basicAdminPreviewMode && (
                      <button
                        type="button"
                        disabled={isSavingToLog || isAnalyzingPhoto}
                        onClick={() => void handleSaveMealToLongitudinalLog('Snack', true)}
                        className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save as a Snack ({totals.caloriesKcal} kcal)</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleSwitchClassificationBackToFullMeal}
                      className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Full Meal
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowSnackSavePrompt(true)}
                      className="px-2.5 py-2 text-xs font-medium text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                    >
                      <Maximize2 className="w-3 h-3" />
                      <span>Reopen Popup</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* High-Contrast Nutritional Summary Strip (Calories, Sugars, Salt, Protein, Carbs, Fat, Sat Fat, Fibre) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Assumed Nutritional Content (Per Meal: ~{estimatedPortionGrams}g)
              </span>
              <button
                type="button"
                onClick={() => setManualMacroOverride((prev) => !prev)}
                className="text-xs font-semibold text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>
                  {manualMacroOverride
                    ? 'Lock Manual Totals Override'
                    : 'Override Total Numbers Directly'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Calories */}
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Calorific Content</span>
                  <Flame className="w-3.5 h-3.5 text-rose-600" />
                </div>
                {manualMacroOverride ? (
                  <input
                    type="number"
                    value={totals.caloriesKcal}
                    onChange={(e) => {
                      const nextKcal = Math.max(0, parseInt(e.target.value || '0', 10));
                      setTotals((p) => ({
                        ...p,
                        caloriesKcal: nextKcal,
                      }));
                      if (
                        isFatBastardAllowed &&
                        nextKcal > fatBastardCalorieThreshold &&
                        nextKcal > totals.caloriesKcal
                      ) {
                        triggerFatBastardAlertIfEligible();
                      }
                      setUserCorrected(true);
                    }}
                    className="mt-1 w-full px-2 py-1 text-base font-mono font-bold bg-white border border-slate-300 rounded"
                  />
                ) : (
                  <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {totals.caloriesKcal} <span className="text-xs font-normal">kcal</span>
                  </div>
                )}
                <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                  {dailyTargets.caloriesAssumed
                    ? `${Math.round((totals.caloriesKcal / Math.max(1, dailyTargets.caloriesKcal)) * 100)}% of ${dailyTargets.caloriesKcal} kcal/day`
                    : 'Complete Questionnaire or select Workout Goal'}
                </div>
              </div>

              {/* Sugars (with UK Traffic Light) */}
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500">
                  <span>Sugars</span>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${sugarTraffic.badgeClass}`}
                  >
                    {sugarTraffic.level} Sugar
                  </span>
                </div>
                {manualMacroOverride ? (
                  <input
                    type="number"
                    step="0.1"
                    value={totals.sugarGrams}
                    onChange={(e) => {
                      setTotals((p) => ({
                        ...p,
                        sugarGrams: Math.max(0, parseFloat(e.target.value || '0')),
                      }));
                      setUserCorrected(true);
                    }}
                    className="mt-1 w-full px-2 py-1 text-base font-mono font-bold bg-white border border-slate-300 rounded"
                  />
                ) : (
                  <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {totals.sugarGrams} <span className="text-xs font-normal">g</span>
                  </div>
                )}
                <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                  {dailyTargets.caloriesAssumed
                    ? `${Math.round((totals.sugarGrams / Math.max(1, dailyTargets.sugarMaxGrams)) * 100)}% of ${dailyTargets.sugarMaxGrams}g daily limit`
                    : 'Complete Questionnaire to set sugar limit'}
                </div>
              </div>

              {/* Salt (with UK Traffic Light) */}
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500">
                  <span>Salt (Sodium×2.5)</span>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${saltTraffic.badgeClass}`}
                  >
                    {saltTraffic.level} Salt
                  </span>
                </div>
                {manualMacroOverride ? (
                  <input
                    type="number"
                    step="0.05"
                    value={totals.saltGrams}
                    onChange={(e) => {
                      setTotals((p) => ({
                        ...p,
                        saltGrams: Math.max(0, parseFloat(e.target.value || '0')),
                      }));
                      setUserCorrected(true);
                    }}
                    className="mt-1 w-full px-2 py-1 text-base font-mono font-bold bg-white border border-slate-300 rounded"
                  />
                ) : (
                  <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {totals.saltGrams} <span className="text-xs font-normal">g</span>
                  </div>
                )}
                <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                  {dailyTargets.caloriesAssumed
                    ? `${Math.round((totals.saltGrams / Math.max(0.1, dailyTargets.saltMaxGrams)) * 100)}% of ${dailyTargets.saltMaxGrams}g UK max`
                    : 'Complete Questionnaire to set salt limit'}
                </div>
              </div>

              {/* Protein */}
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Protein</span>
                  <span className="text-[10px] font-mono font-semibold text-emerald-700">
                    Muscle Repair
                  </span>
                </div>
                {manualMacroOverride ? (
                  <input
                    type="number"
                    step="0.5"
                    value={totals.proteinGrams}
                    onChange={(e) => {
                      setTotals((p) => ({
                        ...p,
                        proteinGrams: Math.max(0, parseFloat(e.target.value || '0')),
                      }));
                      setUserCorrected(true);
                    }}
                    className="mt-1 w-full px-2 py-1 text-base font-mono font-bold bg-white border border-slate-300 rounded"
                  />
                ) : (
                  <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {totals.proteinGrams} <span className="text-xs font-normal">g</span>
                  </div>
                )}
                <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                  {dailyTargets.caloriesAssumed
                    ? `${Math.round((totals.proteinGrams / Math.max(1, dailyTargets.proteinGrams)) * 100)}% of ${dailyTargets.proteinGrams}g goal`
                    : 'Complete Questionnaire or select Workout Goal'}
                </div>
              </div>
            </div>

            {/* Secondary Row: Carbs, Total Fat, Saturated Fat, Dietary Fibre */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="px-3 py-2 rounded-lg border border-slate-200 bg-white flex items-center justify-between">
                <span className="text-xs text-slate-600">Carbs</span>
                {manualMacroOverride ? (
                  <input
                    type="number"
                    value={totals.carbsGrams}
                    onChange={(e) =>
                      setTotals((p) => ({
                        ...p,
                        carbsGrams: Math.max(0, parseFloat(e.target.value || '0')),
                      }))
                    }
                    className="w-16 px-1.5 py-0.5 text-xs font-mono font-bold border border-slate-300 rounded text-right"
                  />
                ) : (
                  <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                    {totals.carbsGrams}g
                  </span>
                )}
              </div>

              <div className="px-3 py-2 rounded-lg border border-slate-200 bg-white flex items-center justify-between">
                <span className="text-xs text-slate-600">Total Fat ({fatTraffic.level})</span>
                {manualMacroOverride ? (
                  <input
                    type="number"
                    value={totals.fatGrams}
                    onChange={(e) =>
                      setTotals((p) => ({
                        ...p,
                        fatGrams: Math.max(0, parseFloat(e.target.value || '0')),
                      }))
                    }
                    className="w-16 px-1.5 py-0.5 text-xs font-mono font-bold border border-slate-300 rounded text-right"
                  />
                ) : (
                  <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                    {totals.fatGrams}g
                  </span>
                )}
              </div>

              <div className="px-3 py-2 rounded-lg border border-slate-200 bg-white flex items-center justify-between">
                <span className="text-xs text-slate-600">Sat Fat ({satFatTraffic.level})</span>
                {manualMacroOverride ? (
                  <input
                    type="number"
                    value={totals.satFatGrams}
                    onChange={(e) =>
                      setTotals((p) => ({
                        ...p,
                        satFatGrams: Math.max(0, parseFloat(e.target.value || '0')),
                      }))
                    }
                    className="w-16 px-1.5 py-0.5 text-xs font-mono font-bold border border-slate-300 rounded text-right"
                  />
                ) : (
                  <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                    {totals.satFatGrams}g
                  </span>
                )}
              </div>

              <div className="px-3 py-2 rounded-lg border border-slate-200 bg-white flex items-center justify-between">
                <span className="text-xs text-slate-600">Dietary Fibre</span>
                {manualMacroOverride ? (
                  <input
                    type="number"
                    value={totals.fibreGrams}
                    onChange={(e) =>
                      setTotals((p) => ({
                        ...p,
                        fibreGrams: Math.max(0, parseFloat(e.target.value || '0')),
                      }))
                    }
                    className="w-16 px-1.5 py-0.5 text-xs font-mono font-bold border border-slate-300 rounded text-right"
                  />
                ) : (
                  <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                    {totals.fibreGrams}g
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Explicit AI Assumptions Box */}
          <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                <Info className="w-4 h-4 text-amber-700 shrink-0" />
                <span>What the AI Assumed About Your Meal (Verify &amp; Correct Below):</span>
              </div>
              <div className="flex flex-wrap items-center gap-1 shrink-0">
                <span className="text-[11px] text-amber-900 font-medium mr-1">Portion Scale:</span>
                {[
                  { value: 0.5, label: '0.5x' },
                  { value: 0.75, label: '0.75x' },
                  { value: 1, label: '1x' },
                  { value: 1.25, label: '1.25x' },
                  { value: 1.5, label: '1.5x' },
                  { value: 2.0, label: '2.0x' },
                ].map(({ value, label }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => handleScaleEntireMealPortion(value)}
                    className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 rounded cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-amber-950 leading-relaxed">{assumptionSummary}</p>
            {keyAssumptionsList.length > 0 && (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                {keyAssumptionsList.map((assump, idx) => (
                  <li
                    key={idx}
                    className="text-xs text-amber-900 flex items-start gap-1.5 leading-snug"
                  >
                    <span className="font-mono text-amber-700 font-bold">•</span>
                    <span>{assump}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Interactive Assumed Ingredients Table (Edit Weights, Sugars, Salts, Calories, or Remove/Add) */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Assumed Ingredients Breakdown — Click Any Value to Correct Wrong Assumptions
              </h4>
              <span className="text-[11px] text-slate-500">
                Changing weight (g) automatically scales that ingredient&apos;s calories, sugars &amp; salt
              </span>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-2.5 px-3">Assumed Ingredient</th>
                    <th className="py-2.5 px-2 text-right">Weight (g)</th>
                    <th className="py-2.5 px-2 text-right">Calories</th>
                    <th className="py-2.5 px-2 text-right">Sugar (g)</th>
                    <th className="py-2.5 px-2 text-right">Salt (g)</th>
                    <th className="py-2.5 px-2 text-right">Protein (g)</th>
                    <th className="py-2.5 px-2 text-center">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {ingredients.map((ing) => (
                    <tr
                      key={ing.id}
                      className={ing.userEdited ? 'bg-emerald-50/40' : 'hover:bg-slate-50/80'}
                    >
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={ing.name}
                          onChange={(e) =>
                            handleUpdateIngredientField(ing.id, 'name', e.target.value)
                          }
                          className="w-full font-semibold text-slate-900 bg-transparent border-b border-transparent focus:border-slate-400 focus:outline-none"
                        />
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span>{ing.assumptionNote}</span>
                          {ing.userEdited && (
                            <span className="text-[10px] font-semibold text-emerald-700">
                              · Edited
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          value={ing.weightGrams}
                          onChange={(e) =>
                            handleUpdateIngredientField(ing.id, 'weightGrams', e.target.value)
                          }
                          className="w-16 px-1.5 py-1 text-right font-mono tabular-nums bg-white border border-slate-200 rounded focus:border-slate-900"
                        />
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          value={ing.caloriesKcal}
                          onChange={(e) =>
                            handleUpdateIngredientField(ing.id, 'caloriesKcal', e.target.value)
                          }
                          className="w-16 px-1.5 py-1 text-right font-mono font-semibold tabular-nums bg-white border border-slate-200 rounded focus:border-slate-900"
                        />
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          step="0.1"
                          value={ing.sugarGrams}
                          onChange={(e) =>
                            handleUpdateIngredientField(ing.id, 'sugarGrams', e.target.value)
                          }
                          className="w-14 px-1.5 py-1 text-right font-mono tabular-nums bg-white border border-slate-200 rounded focus:border-slate-900"
                        />
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          step="0.05"
                          value={ing.saltGrams}
                          onChange={(e) =>
                            handleUpdateIngredientField(ing.id, 'saltGrams', e.target.value)
                          }
                          className="w-14 px-1.5 py-1 text-right font-mono tabular-nums bg-white border border-slate-200 rounded focus:border-slate-900"
                        />
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          step="0.5"
                          value={ing.proteinGrams}
                          onChange={(e) =>
                            handleUpdateIngredientField(ing.id, 'proteinGrams', e.target.value)
                          }
                          className="w-14 px-1.5 py-1 text-right font-mono tabular-nums bg-white border border-slate-200 rounded focus:border-slate-900"
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveIngredient(ing.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                          title="Remove wrongly assumed ingredient"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Add Missing Ingredient Row */}
            <form
              onSubmit={handleAddMissingIngredient}
              className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-end gap-2"
            >
              <div className="flex-1 min-w-[150px]">
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                  Add Missing Ingredient
                </label>
                <input
                  type="text"
                  placeholder="e.g. Avocado, Olive Oil, Feta..."
                  value={newIngName}
                  onChange={(e) => setNewIngName(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div className="w-16">
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                  Wt (g)
                </label>
                <input
                  type="number"
                  value={newIngWeightG}
                  onChange={(e) => setNewIngWeightG(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div className="w-16">
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                  kcal
                </label>
                <input
                  type="number"
                  value={newIngKcal}
                  onChange={(e) => setNewIngKcal(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div className="w-16">
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                  Sugar(g)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={newIngSugarG}
                  onChange={(e) => setNewIngSugarG(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div className="w-16">
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                  Salt(g)
                </label>
                <input
                  type="number"
                  step="0.05"
                  value={newIngSaltG}
                  onChange={(e) => setNewIngSaltG(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div className="w-16">
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                  Prot(g)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={newIngProteinG}
                  onChange={(e) => setNewIngProteinG(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          </div>

          {/* Natural-Language Correction Box -> AI Recalculation */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
            <label className="block text-xs font-bold text-slate-900">
              Tell the AI What Was Wrong With Its Assumptions (Optional Natural-Language Correction)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={userCorrectionNote}
                onChange={(e) => setUserCorrectionNote(e.target.value)}
                placeholder="e.g., No cooking oil was used (air-fried), sauce was sugar-free, and rice was 120g not 190g..."
                className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                disabled={isRecalculatingWithAi || isDailyFairUsageBlocked}
                onClick={handleAiRecalculateCorrections}
                className="px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-60 rounded-lg inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <RotateCcw
                  className={`w-3.5 h-3.5 ${isRecalculatingWithAi ? 'animate-spin' : ''}`}
                />
                <span>
                  {isRecalculatingWithAi
                    ? 'Recalculating...'
                    : isDailyFairUsageBlocked
                      ? 'Register for 7-Day Free Access'
                      : 'Recalculate Totals with AI'}
                </span>
              </button>
            </div>
          </div>

          {/* Coaching Assessment & Save to Longitudinal Log Button */}
          <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
            <div className="text-xs font-bold text-slate-900">
              AI Personal Trainer Assessment of This Meal:
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{coachingAssessment}</p>
            <p className="text-xs font-medium text-rose-700">
              Coach Tweak: {suggestedSwapOrTweak}
            </p>
          </div>

          {!basicAdminPreviewMode && (
            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                {canRecordMeals ? (
                  <>
                    Records this upload in your{' '}
                    <strong className="text-slate-800">Personal Meal Log</strong> and automatically
                    syncs its AI ingredient, macro, sugar &amp; salt assumptions with your{' '}
                    <strong className="text-emerald-800">Fitness Hub</strong> (plus any network
                    members selected above).
                  </>
                ) : (
                  <>
                    <strong className="text-amber-900">Members-Only Meal Recording:</strong>{' '}
                    Request access for a{' '}
                    <strong className="text-rose-700">Free 1-Week Trial</strong> to record in the
                    Fitness &amp; Meal Tracker.
                  </>
                )}
              </div>
              <button
                type="button"
                disabled={isSavingToLog}
                onClick={handleSaveMealToLongitudinalLog}
                className={`px-6 py-3 text-xs sm:text-sm font-bold rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-xs ${
                  canRecordMeals
                    ? 'text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60'
                    : 'text-slate-950 bg-amber-400 hover:bg-amber-300 border border-amber-500'
                }`}
              >
                {canRecordMeals ? (
                  <>
                    <Save className="w-4 h-4 text-white" />
                    <span>
                      {isSavingToLog
                        ? 'Syncing Assumptions to Fitness Hub...'
                        : editingExistingMealId
                          ? 'Update Meal & Sync Assumptions to Fitness Hub'
                          : 'Save Meal & Sync Assumptions to Fitness Hub'}
                    </span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4 text-slate-950" />
                    <span>Record Meal (Request Free 1-Week Trial)</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Immediate Inline Saved Confirmation Receipt */}
          {lastSavedMealReceipt && (
            <div className="p-4 rounded-xl bg-emerald-950 text-white border border-emerald-700 space-y-2.5 animate-fadeIn">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-white">
                    {lastSavedMealReceipt.wasUpdated
                      ? `Updated "${lastSavedMealReceipt.mealTitle}" & Synced Assumptions to Fitness Hub`
                      : `Recorded "${lastSavedMealReceipt.mealTitle}" & Synced Assumptions to Fitness Hub`}
                  </div>
                </div>
                <span className="text-[11px] font-mono text-emerald-300">
                  {formatDateDdMmYyyy(lastSavedMealReceipt.dateIso)} · {lastSavedMealReceipt.timeLabel} ·{' '}
                  {lastSavedMealReceipt.caloriesKcal} kcal · {lastSavedMealReceipt.proteinGrams}g P
                </span>
              </div>

              <div className="text-xs text-emerald-100/90 leading-relaxed">
                Recorded in <strong className="text-white">{currentUserName}&apos;s Personal Log</strong>{' '}
                with AI ingredient, macro, sugar &amp; salt assumptions synced to your Fitness Hub
                {lastSavedMealReceipt.sharedWithNames.length > 0 && (
                  <>
                    {' '}
                    and shared with network members:{' '}
                    <strong className="text-emerald-300">
                      {lastSavedMealReceipt.sharedWithNames.join(', ')}
                    </strong>
                  </>
                )}
                {lastSavedMealReceipt.sharedWithSquad && (
                  <>
                    {' '}
                    · visible to <strong className="text-emerald-300">{currentTeamName}</strong>
                  </>
                )}
                .
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('longitudinal-meal-log');
                    el?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 rounded-lg transition-colors cursor-pointer"
                >
                  View in Personal Meal Log Below ↓
                </button>
                {(onNavigateToFitnessTracker2 || onNavigateToFitnessHubFoodTracker) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onNavigateToFitnessTracker2) {
                        onNavigateToFitnessTracker2();
                      } else if (onNavigateToFitnessHubFoodTracker) {
                        onNavigateToFitnessHubFoodTracker();
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-semibold bg-white text-emerald-950 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                  >
                    View Synced Assumptions in Fitness Hub →
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenIndividualClientLog) {
                      onOpenIndividualClientLog(
                        selectedNetworkMemberIds[0] || currentUserId
                      );
                    } else {
                      const hubEl = document.getElementById('fitness-hub');
                      hubEl?.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-800 text-white hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  Open Individual Client &amp; Network Log Page →
                </button>
                <button
                  type="button"
                  onClick={() => setLastSavedMealReceipt(null)}
                  className="ml-auto text-xs text-emerald-300 hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
        </div>
        </div>
      </div>

      {/* Hide 7-Day Summary, Longitudinal Meal Log & Goal Assumptions when in Basic Admin Preview Mode */}
      {!basicAdminPreviewMode && (
      <>
      {/* BASIC SUMMARY OF THE LAST 7 DAYS MEALS IN A SINGLE LINE (ON DESKTOP) */}
      <div className="mt-8 p-4 sm:p-5 rounded-2xl border border-slate-200 bg-slate-50/80 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-rose-700 font-bold">
              7-Day Nutrition Snapshot · Click Any Day to View or Log
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Last 7 Days Meals Summary
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-600">
            <span>
              7-Day Total:{' '}
              <strong className="text-slate-900">
                {lastSevenDaysMealsSummary.reduce((s, d) => s + d.mealCount, 0)} meals
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Avg Logged:{' '}
              <strong className="text-emerald-700">
                {Math.round(
                  lastSevenDaysMealsSummary.reduce((s, d) => s + d.caloriesKcal, 0) /
                    Math.max(
                      1,
                      lastSevenDaysMealsSummary.filter((d) => d.mealCount > 0).length
                    )
                )}{' '}
                kcal/day
              </strong>
            </span>
          </div>
        </div>

        {/* Single Row of 7 Day Cards on Desktop (lg:grid-cols-7) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {lastSevenDaysMealsSummary.map((day) => {
            const isSelected = clickedSummaryDayIso
              ? clickedSummaryDayIso === day.dateIso
              : selectedDateIso === day.dateIso;
            const kcalPct = dailyTargets.caloriesAssumed
              ? Math.min(
                  100,
                  Math.round((day.caloriesKcal / Math.max(1, dailyTargets.caloriesKcal)) * 100)
                )
              : day.caloriesKcal > 0
                ? 45
                : 0;
            return (
              <button
                key={day.dateIso}
                type="button"
                onClick={() => {
                  setSelectedDateIso(day.dateIso);
                  setDateFilter(day.dateIso);
                  setClickedSummaryDayIso(day.dateIso);
                }}
                className={`text-left p-3 rounded-xl border transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : day.mealCount > 0
                      ? 'bg-white text-slate-900 border-slate-200 hover:border-slate-400'
                      : 'bg-white/70 text-slate-600 border-slate-200/80 hover:border-slate-300'
                }`}
              >
                <div className="space-y-1.5 w-full">
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-bold ${
                        isSelected ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {day.dayNameShort} {day.dateDayMonth}
                    </span>
                    {day.isToday ? (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase bg-rose-600 text-white">
                        Today
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] font-mono ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {day.mealCount} {day.mealCount === 1 ? 'meal' : 'meals'}
                      </span>
                    )}
                  </div>

                  <div className="font-mono">
                    <div
                      className={`text-sm font-extrabold tabular-nums ${
                        isSelected
                          ? 'text-emerald-300'
                          : day.caloriesKcal > 0
                            ? 'text-slate-900'
                            : 'text-slate-400'
                      }`}
                    >
                      {day.caloriesKcal} kcal
                    </div>
                    <div
                      className={`text-[10px] tabular-nums ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {day.proteinGrams}g P · {day.carbsGrams}g C · {day.fatGrams}g F
                    </div>
                  </div>

                  <div
                    className={`w-full h-1.5 rounded-full overflow-hidden ${
                      isSelected ? 'bg-slate-700' : 'bg-slate-100'
                    }`}
                  >
                    <div
                      className={`h-full rounded-full ${
                        !dailyTargets.caloriesAssumed
                          ? 'bg-slate-400'
                          : day.caloriesKcal > dailyTargets.caloriesKcal
                            ? 'bg-rose-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${kcalPct}%` }}
                    />
                  </div>
                </div>

                <div
                  className={`pt-1.5 border-t text-[10px] leading-tight line-clamp-2 w-full ${
                    isSelected
                      ? 'border-slate-800 text-slate-300'
                      : 'border-slate-100 text-slate-500'
                  }`}
                >
                  {day.mealTitles.length > 0
                    ? day.mealTitles.join(' · ')
                    : 'No meals logged'}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Day's Meals & Snacks — Displayed Below on a Single Horizontal Line */}
        {(() => {
          if (!clickedSummaryDayIso) return null;
          const activeDay = lastSevenDaysMealsSummary.find(
            (d) => d.dateIso === clickedSummaryDayIso
          );
          if (!activeDay) return null;
          return (
            <div className="pt-3 border-t border-slate-200/90 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold uppercase">
                    <Calendar className="w-3 h-3 text-rose-400 shrink-0" />
                    <span>
                      {activeDay.dayNameShort} {activeDay.dateDayMonth}
                    </span>
                  </span>
                  <strong className="text-slate-900">
                    {activeDay.dayItems.length}{' '}
                    {activeDay.dayItems.length === 1 ? 'Meal / Snack' : 'Meals & Snacks'}
                  </strong>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-slate-700 tabular-nums">
                    Total: <strong>{activeDay.caloriesKcal} kcal</strong> ({activeDay.proteinGrams}g P ·{' '}
                    {activeDay.carbsGrams}g C · {activeDay.fatGrams}g F)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setClickedSummaryDayIso(null);
                    setDateFilter('all');
                  }}
                  className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Hide Day Meals</span>
                </button>
              </div>

              {activeDay.dayItems.length === 0 ? (
                <div className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-500">
                  No meals or snacks logged on {activeDay.dayNameShort} {activeDay.dateDayMonth}.
                  Upload or photograph a meal above to log for this date.
                </div>
              ) : (
                <div className="flex flex-col md:flex-row md:flex-nowrap items-stretch gap-2 overflow-x-auto pb-1">
                  {activeDay.dayItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.recordedEntry) {
                          setActivePopupMeal(item.recordedEntry);
                        }
                      }}
                      title={`${item.mealSlot}${item.timeLabel ? ` (${item.timeLabel})` : ''}: ${item.mealTitle} — ${item.caloriesKcal} kcal`}
                      className={`text-left p-2.5 rounded-xl bg-white border border-slate-200 hover:border-slate-900 transition-colors md:flex-1 md:min-w-[140px] flex flex-col justify-between gap-1.5 shadow-2xs ${
                        item.recordedEntry ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase truncate ${
                            item.isSnack
                              ? 'bg-amber-100 text-amber-900 border border-amber-200'
                              : 'bg-slate-100 text-slate-800 border border-slate-200'
                          }`}
                        >
                          {item.isSnack ? 'Snack' : item.mealSlot}
                        </span>
                        {item.timeLabel && (
                          <span className="text-[10px] font-mono text-slate-500 tabular-nums shrink-0">
                            {item.timeLabel}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        {item.photoDataUrl && (
                          <img
                            src={repairMealPhotoDataUrl(item.photoDataUrl, item.mealTitle)}
                            alt={item.mealTitle}
                            onError={(e) => {
                              const target = e.currentTarget;
                              const fallback = '/assets/meals/grilled_chicken_quinoa_bowl.jpg';
                              if (!target.src.endsWith(fallback)) {
                                target.src = fallback;
                              }
                            }}
                            className="w-8 h-8 rounded-md object-cover border border-slate-200 shrink-0"
                          />
                        )}
                        <div className="text-xs font-bold text-slate-900 line-clamp-1 min-w-0">
                          {item.mealTitle}
                        </div>
                      </div>

                      <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums">
                        <strong className="text-emerald-700 shrink-0">
                          {item.caloriesKcal} kcal
                        </strong>
                        <span className="text-slate-500 truncate">
                          {item.proteinGrams}g P · {item.carbsGrams}g C · {item.fatGrams}g F
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* STEP 3: LONGITUDINAL RECORDING & AI ASSESSMENTS OVER TIME */}
      <div id="longitudinal-meal-log" className="mt-12 pt-10 border-t border-slate-200 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex-1">
            <div className="text-xs font-mono uppercase tracking-wider text-rose-700 font-semibold">
              Step 3 · Longitudinal Nutrition History &amp; Over-Time AI Assessments
            </div>
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase tracking-tight mt-1">
              Your Recorded Meals Over Time &amp; Ongoing AI Trend Assumptions
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              As you keep recording photographed meals (and correcting any wrong assumptions), our
              AI evaluates your cumulative calorie balance, hidden sugar &amp; salt patterns, and
              protein consistency to guide your training results.
            </p>
          </div>

          <button
            type="button"
            disabled={isGeneratingLongitudinal || isDailyFairUsageBlocked}
            onClick={handleGenerateLongitudinalAssessment}
            className="px-5 py-3 text-xs sm:text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 self-start lg:self-end"
          >
            {isGeneratingLongitudinal ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Analyzing {effectiveUserMeals.length} Recorded Meals...</span>
              </>
            ) : isDailyFairUsageBlocked ? (
              <>
                <Lock className="w-4 h-4" />
                <span>Register for 7-Day Free Access to Continue</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>
                  {`Refresh AI Longitudinal Assessment (${effectiveUserMeals.length} Recorded Meals)`}
                </span>
              </>
            )}
          </button>
        </div>

        {/* Longitudinal KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-xs text-slate-500">Recorded Meals</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {effectiveUserMeals.length}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Across {longitudinalStats.uniqueDaysCount} tracked days
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-xs text-slate-500">Avg Calories / Meal</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {longitudinalStats.avgPerMeal.caloriesKcal}{' '}
              <span className="text-xs font-normal">kcal</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {dailyTargets.caloriesAssumed
                ? `Target: ${dailyTargets.caloriesKcal} kcal/day`
                : 'Target: Complete Questionnaire'}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-xs text-slate-500">Avg Sugars / Meal</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {longitudinalStats.avgPerMeal.sugarGrams} <span className="text-xs font-normal">g</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {dailyTargets.caloriesAssumed
                ? `Max Target: ${dailyTargets.sugarMaxGrams}g/day`
                : 'Limit: Complete Questionnaire'}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-xs text-slate-500">Avg Salt / Meal</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {longitudinalStats.avgPerMeal.saltGrams} <span className="text-xs font-normal">g</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {dailyTargets.caloriesAssumed
                ? `UK Limit: ${dailyTargets.saltMaxGrams}g/day`
                : 'Limit: Complete Questionnaire'}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-xs text-slate-500">Avg Protein / Meal</div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {longitudinalStats.avgPerMeal.proteinGrams}{' '}
              <span className="text-xs font-normal">g</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {dailyTargets.caloriesAssumed
                ? `Goal: ${dailyTargets.proteinGrams}g/day`
                : 'Goal: Complete Questionnaire'}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-xs text-slate-500">User Corrections</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {longitudinalStats.correctedMealsCount}/{effectiveUserMeals.length}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Assumptions verified by you
            </div>
          </div>
        </div>

        {/* AI Longitudinal Assessment Report Card */}
        <div className="border border-slate-200 rounded-xl p-5 sm:p-7 bg-slate-900 text-white space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-rose-400">
                <span>LONGITUDINAL AI NUTRITION &amp; ASSUMPTIONS ENGINE</span>
                {longitudinalAssessment.generatedAtLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-400">
                      {longitudinalAssessment.generatedAtLabel}
                    </span>
                  </>
                )}
              </div>
              <h4 className="text-lg sm:text-xl font-bold text-white">
                {longitudinalAssessment.headlineVerdict}
              </h4>
            </div>

            <div className="flex items-center gap-3 bg-slate-800/90 border border-slate-700 px-4 py-2.5 rounded-xl shrink-0">
              <div>
                <div className="text-[10px] font-mono uppercase text-slate-400">
                  Longitudinal Adherence
                </div>
                <div className="text-xs text-emerald-400 font-semibold">
                  Goal &amp; Macro Alignment
                </div>
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">
                {longitudinalAssessment.adherenceScore}%
              </div>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {longitudinalAssessment.executiveSummary}
          </p>

          {/* 4 Nutrient Pillar Trend Cards (Calories, Sugars, Salt, Protein) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-slate-800/70 border border-slate-700/80 space-y-1.5">
              <div className="text-xs font-mono uppercase text-rose-400 font-semibold">
                01 · Calorific Trend
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {longitudinalAssessment.nutrientTrendCards.caloriesAssessment}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-800/70 border border-slate-700/80 space-y-1.5">
              <div className="text-xs font-mono uppercase text-amber-400 font-semibold">
                02 · Sugars &amp; Glycaemic Trend
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {longitudinalAssessment.nutrientTrendCards.sugarAssessment}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-800/70 border border-slate-700/80 space-y-1.5">
              <div className="text-xs font-mono uppercase text-sky-400 font-semibold">
                03 · Salt &amp; Sodium Balance Trend
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {longitudinalAssessment.nutrientTrendCards.saltAssessment}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-800/70 border border-slate-700/80 space-y-1.5">
              <div className="text-xs font-mono uppercase text-emerald-400 font-semibold">
                04 · Protein &amp; Recovery Trend
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {longitudinalAssessment.nutrientTrendCards.proteinAssessment}
              </p>
            </div>
          </div>

          {/* Behavioral & Nutritional Assumptions Over Time */}
          <div className="space-y-3">
            <h5 className="text-xs font-mono uppercase tracking-wider text-slate-400">
              AI Assumptions &amp; Patterns Derived From Your Recorded Meals Over Time
            </h5>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {longitudinalAssessment.assumptionsOverTime.map((item, idx) => {
                const statusBadge =
                  item.status === 'optimal'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    : item.status === 'action_needed'
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30';

                return (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-slate-800/50 border border-slate-700/80 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs sm:text-sm font-bold text-white">{item.title}</div>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded border shrink-0 ${statusBadge}`}
                      >
                        {item.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      <strong className="text-white">Observed Pattern:</strong>{' '}
                      {item.patternObserved}
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      <strong className="text-slate-200">Training Impact:</strong>{' '}
                      {item.impactOnTraining}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Actionable Coaching Adjustments & 4-Week Projection */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-slate-800">
            <div className="lg:col-span-7 space-y-2">
              <div className="text-xs font-mono uppercase text-emerald-400 font-semibold">
                Recommended Adjustments for Next Week
              </div>
              <ul className="space-y-1.5">
                {longitudinalAssessment.actionableAdjustments.map((adj, i) => (
                  <li key={i} className="text-xs text-slate-200 flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{adj}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="lg:col-span-5 p-4 rounded-xl bg-slate-800 border border-slate-700 space-y-1.5">
              <div className="text-xs font-mono uppercase text-rose-400 font-semibold">
                4-Week Projected Outcome Assumption
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {longitudinalAssessment.fourWeekProjection}
              </p>
            </div>
          </div>
        </div>

        {/* Recorded Meals History Table & Segmented Personal & Network Log */}
        <div id="personal-network-meal-log" className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h4 className="text-base font-bold text-slate-900">
                Personal &amp; Network Shared Meal Log ({filteredRecordedMeals.length}{' '}
                {!isRegisteredUser
                  ? 'Example Entries'
                  : showSharedNetworkMeals
                    ? 'Personal & Shared Entries'
                    : 'Private Personal Entries'}
                )
              </h4>
              <p className="text-xs text-slate-500">
                {!isRegisteredUser
                  ? 'Preview how your meals organise by Today & Yesterday, 3 Days, 7 Days, 14 Days, and 28 Days or filter by Meal Category. Click any example meal to open it in the Original AI Meal Scanner popup.'
                  : showSharedNetworkMeals
                    ? 'Showing both your personal meals and network shared meals. Filter by Meal Category (Breakfast, Lunch, Dinner, Snack) or click any meal entry to view in the Original AI Meal Scanner popup.'
                    : 'Defaulting to Today & Yesterday. Segment by 3, 7, 14, or 28 days, filter by Meal Category, and click any meal entry to open the Original AI Meal Scanner popup.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Meal Category Dropdown Filter (Available for both Visitors & Registered Members) */}
              <label htmlFor="meal-log-category-filter" className="sr-only">
                Filter by Meal Category
              </label>
              <select
                id="meal-log-category-filter"
                aria-label="Filter by Meal Category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as MealCategoryFilter)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium text-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
              >
                <option value="all">All Meal Categories ({categoryCounts.all})</option>
                <option value="Breakfast">Breakfast ({categoryCounts.Breakfast})</option>
                <option value="Lunch">Lunch ({categoryCounts.Lunch})</option>
                <option value="Dinner">Dinner ({categoryCounts.Dinner})</option>
                <option value="Snack">Snack ({categoryCounts.Snack})</option>
                {categoryCounts['Mid-Morning Fuel'] > 0 && (
                  <option value="Mid-Morning Fuel">
                    Mid-Morning Fuel ({categoryCounts['Mid-Morning Fuel']})
                  </option>
                )}
                {categoryCounts['Pre/Post-Workout'] > 0 && (
                  <option value="Pre/Post-Workout">
                    Pre/Post-Workout ({categoryCounts['Pre/Post-Workout']})
                  </option>
                )}
              </select>

              {isRegisteredUser && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const nextShow = !showSharedNetworkMeals;
                      setShowSharedNetworkMeals(nextShow);
                      setShareWithSquadTeam(nextShow);
                      setLogClientFilter(nextShow ? 'all' : 'personal_only');
                    }}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer border whitespace-nowrap shrink-0 ${
                      showSharedNetworkMeals
                        ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                        : 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                    }`}
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>
                      {showSharedNetworkMeals ? 'Sharing Meals (Show Private Only)' : 'Share Meals'}
                    </span>
                  </button>

                  {showSharedNetworkMeals && (
                    <select
                      value={logClientFilter}
                      onChange={(e) => setLogClientFilter(e.target.value)}
                      className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium text-slate-800 cursor-pointer"
                    >
                      <option value="all">
                        All Personal &amp; Shared Meals ({recordedMeals.length})
                      </option>
                      <option value="personal_only">My Personal Log ({currentUserName})</option>
                      <option value="shared_network">Shared With Network / Squad</option>
                      {networkPeers.map((peer) => (
                        <option key={peer.uid} value={peer.uid}>
                          Shared with {peer.displayName}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono tabular-nums cursor-pointer"
                  >
                    <option value="all">Filter Specific Date (Using Timeframe)</option>
                    {longitudinalStats.dailyList.map((d) => (
                      <option key={d.dateIso} value={d.dateIso}>
                        {formatDateDdMmYyyy(d.dateIso)} ({d.mealCount} meals · {d.caloriesKcal} kcal)
                      </option>
                    ))}
                  </select>

                  {testMealsInLogCount > 0 && !confirmDeleteAllTestMeals && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAllTestMeals(true)}
                      className="px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      title="Delete all sample 28-day test meal entries while keeping your own uploaded meals"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Test Data ({testMealsInLogCount})</span>
                    </button>
                  )}

                  {testMealsInLogCount > 0 && confirmDeleteAllTestMeals && (
                    <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-300 rounded-lg px-2.5 py-1">
                      <span className="text-[11px] font-semibold text-rose-950 whitespace-nowrap">
                        Delete {testMealsInLogCount} test meals?
                      </span>
                      <button
                        type="button"
                        onClick={handleDeleteAllTestMealsInLog}
                        className="px-2.5 py-1 text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAllTestMeals(false)}
                        className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {canReinstateClearedTestMeals && (
                    <button
                      type="button"
                      onClick={handleReinstateTestMealsInLog}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Reinstate Test Meals</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          <SegmentedMealLogView
            entries={filteredRecordedMeals}
            dailyTargets={dailyTargets}
            allUserEntriesCountForTimeframe={countUserMealsInTimeframe}
            timeframe={timeframeFilter}
            onChangeTimeframe={setTimeframeFilter}
            categoryFilter={categoryFilter}
            onResetCategoryFilter={() => setCategoryFilter('all')}
            dateFilter={dateFilter}
            onResetDateFilter={() => setDateFilter('all')}
            isRegisteredUser={isRegisteredUser}
            canRecordMeals={canRecordMeals}
            currentUserName={currentUserName || 'Club Member'}
            currentTeamName={currentTeamName || 'Fat-Loss & Macro Titans'}
            repairPhotoUrl={repairMealPhotoDataUrl}
            fallbackPhotoUrl="/assets/meals/grilled_chicken_quinoa_bowl.jpg"
            onOpenEntryPopup={(entry) => setActivePopupMeal(entry)}
            onEditInWorkbench={(entry) => handleLoadPastMealForCorrection(entry)}
            onDeleteEntry={(entryId) => handleDeleteRecordedMeal(entryId)}
            onPromptRegister={() => {
              if (onOpenAuthModal) {
                onOpenAuthModal('register');
              } else {
                setShowFree14DayOfferModal(true);
              }
            }}
          />
        </div>
      </div>

      {/* Goal Assumptions & Meal Uploads vs Workout Diary Comparison Panel (Moved to bottom of page, closed by default) */}
      <div className="mt-12 pt-8 border-t border-slate-200">
        <GoalMealWorkoutAssumptionsPanel
          mealSchedules={personalMealSchedules.filter(
            (s) =>
              !isDefaultPepperoniPizzaRecord({
                id: s.id,
                mealTitle: s.scheduleTitle,
                photoDataUrl: s.photoDataUrl,
              })
          )}
          workoutLogs={workoutLogs}
          bookings={bookings}
          selectedDateIso={selectedDateIso}
          currentUserId={currentUserId || null}
          clientName={currentUserName || 'Club Member'}
          includeSeededForRegistered={isRegisteredUser}
          defaultExpanded={false}
          fallbackTargets={{
            caloriesKcal: dailyTargets.caloriesKcal,
            proteinGrams: dailyTargets.proteinGrams,
            carbsGrams: dailyTargets.carbsGrams,
            fatGrams: dailyTargets.fatGrams,
          }}
          extraMealRefreshTrigger={recordedMeals.length}
        />
      </div>
      </>
      )}
      </>
      )}

      {/* FAT BASTARD ALERT POPUP MODAL (Standard Popup controlled in Admin -> Popups, OFF by default) */}
      {isFatBastardAllowed && showFatBastardAlert && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fat-bastard-alert-title"
        >
          <div className="relative w-full max-w-lg rounded-2xl overflow-hidden bg-slate-950 border-4 border-red-600 shadow-[0_0_50px_rgba(220,38,38,0.85)] text-white">
            {/* Flashing Red Siren Banner */}
            <div className="bg-red-600 px-5 py-3.5 flex items-center justify-between gap-3 animate-pulse border-b-2 border-red-400">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-6 h-6 text-yellow-300 shrink-0 animate-bounce" />
                <span
                  id="fat-bastard-alert-title"
                  className="text-base sm:text-lg font-black uppercase tracking-widest text-white"
                >
                  🚨 FAT BASTARD ALERT 🚨
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowFatBastardAlert(false)}
                className="p-1 rounded-lg bg-red-800/80 hover:bg-red-900 text-white transition-colors cursor-pointer"
                aria-label="Close Fat Bastard Alert"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 space-y-4 max-h-[85vh] overflow-y-auto">
              {/* Flashing High-Calorie Readout */}
              <div className="p-3.5 rounded-xl bg-red-950/90 border-2 border-red-500 text-center space-y-1 animate-pulse">
                <div className="text-[11px] font-mono uppercase tracking-widest text-red-300 font-bold">
                  Calorie Limit Breached · Over {fatBastardCalorieThreshold} kcal Single-Meal Threshold!
                </div>
                <div className="text-2xl sm:text-3xl font-black font-mono text-red-400 tabular-nums">
                  {totals.caloriesKcal} KCAL DETECTED
                </div>
                <div className="text-xs font-semibold text-white truncate">
                  Dish: &ldquo;{mealTitle}&rdquo; (+
                  {Math.max(1, totals.caloriesKcal - fatBastardCalorieThreshold)} kcal over{' '}
                  {fatBastardCalorieThreshold} kcal limit)
                </div>
              </div>

              {isAdminOrDeveloper && (
                <div className="p-3 rounded-xl bg-slate-900 border border-amber-400/50 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-amber-300">
                    Admin Limit: {fatBastardCalorieThreshold} kcal/meal
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleAdminAdjustFatBastardThreshold(fatBastardCalorieThreshold + 50)
                      }
                      className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                    >
                      +50 kcal
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleAdminAdjustFatBastardThreshold(fatBastardCalorieThreshold + 100)
                      }
                      className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                    >
                      +100 kcal
                    </button>
                  </div>
                </div>
              )}

              {/* User-Provided Fat Bastard Photo */}
              <div className="relative rounded-xl overflow-hidden border-2 border-red-500/80 bg-gray-200 shadow-lg">
                <img
                  src="/assets/aistudio/Fat_Bastard.PNG_6410225a.webp"
                  alt={`Fat Bastard Alert — Over ${fatBastardCalorieThreshold} kcal meal detected`}
                  className="w-full max-h-72 object-contain mx-auto bg-gray-200 pt-2"
                />
                <div className="bg-red-600/95 text-white text-center py-1.5 px-3 text-xs font-black uppercase tracking-wider animate-pulse">
                  Warning: Put The Fork Down Or Hit Raunds 6:30am Hyrox!
                </div>
              </div>

              {/* Nutritional Damage Breakdown */}
              <div className="grid grid-cols-3 gap-2.5 text-center font-mono">
                <div className="p-2.5 rounded-lg bg-slate-900 border border-red-500/40">
                  <div className="text-[10px] text-slate-400 uppercase">Total Fat</div>
                  <div className="text-sm font-bold text-red-400 tabular-nums">
                    {totals.fatGrams}g
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900 border border-red-500/40">
                  <div className="text-[10px] text-slate-400 uppercase">Sugars</div>
                  <div className="text-sm font-bold text-amber-300 tabular-nums">
                    {totals.sugarGrams}g
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900 border border-red-500/40">
                  <div className="text-[10px] text-slate-400 uppercase">Salt</div>
                  <div className="text-sm font-bold text-rose-300 tabular-nums">
                    {totals.saltGrams}g
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-300 text-center leading-relaxed">
                JSC-PT AI clocked this plate at{' '}
                <strong className="text-red-400 font-mono">{totals.caloriesKcal} kcal</strong>. If the
                AI overestimated your portion sizes or cooking oils, edit the ingredient weights below
                — otherwise get booked into 10 Park Rd, Raunds to burn it off!
              </p>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowFatBastardAlert(false);
                    const el = document.getElementById('meal-ai-correction-workbench');
                    el?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="py-2.5 px-4 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
                >
                  Correct AI Portion Assumptions
                </button>
                <button
                  type="button"
                  onClick={() => setShowFatBastardAlert(false)}
                  className="py-2.5 px-4 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
                >
                  I Accept My Fate (Dismiss)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* NON-REGISTERED VISITOR 3-TRY POPUP & £12.99/MONTH SIGNUP PROMPT MODAL */}
      {showFree14DayOfferModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-meal-tracker-14day-offer-title"
        >
          <div className="relative w-full max-w-2xl rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-2xl max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-6 py-5 flex items-start justify-between gap-4 border-b border-slate-800">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-semibold text-amber-300">
                  {isAccessRequestPendingApproval ? (
                    <>
                      <Lock className="w-3.5 h-3.5 text-amber-300" />
                      <span>7-Day Free Access · Pending Approval</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>7-Day Free Access · AI Meal Scanner &amp; AI Meal Planner</span>
                    </>
                  )}
                </div>
                <h3
                  id="ai-meal-tracker-14day-offer-title"
                  className="text-lg sm:text-xl font-bold text-white"
                >
                  {isAccessRequestPendingApproval
                    ? 'Your 7-Day Free Access Request Is Pending Approval'
                    : 'Request 7-Day Free Access'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowFree14DayOfferModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
                aria-label="Close 7-Day Free Access request popup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              <div className="p-4 sm:p-5 rounded-xl bg-slate-900 text-white border border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-amber-300 font-bold">
                    <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>
                      {isAccessRequestPendingApproval
                        ? 'Pending Approval'
                        : 'Unlock AI Meal Scanner & AI Meal Planner'}
                    </span>
                  </span>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-slate-300 font-semibold">
                    7-Day Free Trial · £12.99/mo Member · PT Client
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {isAccessRequestPendingApproval
                    ? 'Your 7-Day Free Access request has been received and is pending approval. Confirm your verification email to activate it automatically — once granted, you unlock 7 days of free unlimited access to both the AI Meal Scanner and the AI Meal Planner.'
                    : 'Request 7-Day Free Access below to unlock both the AI Meal Scanner and the AI Meal Planner for 7 days free — or join as a Paying Member (£12.99/month) or Personal Training Client for unlimited ongoing access.'}
                </p>
              </div>

              {trialRegError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                  {trialRegError}
                </div>
              )}

              {trialRegSuccessNotice && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 space-y-3">
                  <div className="flex items-start gap-2.5 text-xs sm:text-sm">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{trialRegSuccessNotice}</span>
                  </div>
                  {accessEval.activeRequest && onNavigateToFitnessTracker2 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowFree14DayOfferModal(false);
                          onNavigateToFitnessTracker2();
                        }}
                        className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        Open Fitness Tracker →
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Request Free 1-Week Trial Form */}
              <form onSubmit={handleRequest14DayAccessSubmit} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <h4 className="text-sm font-bold uppercase font-display text-slate-900">
                    Request Access for a Free 1-Week Trial
                  </h4>
                  <span className="text-xs font-mono font-bold text-rose-700">
                    7 Days Free (£12.99/mo optional unlimited)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Your Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., Jordan Taylor"
                      value={trialRegName}
                      onChange={(e) => setTrialRegName(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="e.g., jordan@example.co.uk"
                      value={trialRegEmail}
                      onChange={(e) => setTrialRegEmail(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-xs text-slate-700">
                  New clients receive a system verification email to confirm email ownership and set their password twice.
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Your Nutrition &amp; Fitness Goal
                  </label>
                  <textarea
                    rows={2}
                    value={trialRegGoalNote}
                    onChange={(e) => setTrialRegGoalNote(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={isSubmittingTrialRequest}
                    className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>
                      {isSubmittingTrialRequest
                        ? 'Submitting Request...'
                        : 'Request Free 1-Week Trial'}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenUnifiedSignIn}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Sign In to Existing Account</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* POST-UPLOAD SNACK RECOGNITION CONFIRMATION MODAL */}
      {showSnackSavePrompt && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="snack-recognition-modal-title"
          onClick={() => setShowSnackSavePrompt(false)}
        >
          <div
            className="relative w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 border-b border-slate-800">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-amber-300">
                  AI Snack Recognition · Not a Full Meal
                </div>
                <h3
                  id="snack-recognition-modal-title"
                  className="text-base sm:text-lg font-bold text-white mt-0.5"
                >
                  Save this upload as a Snack?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSnackSavePrompt(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                aria-label="Close Snack Prompt"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-5 rounded-xl overflow-hidden border border-slate-200 bg-slate-900 aspect-[4/3]">
                  {photoDataUrl && photoDataUrl.trim().length > 0 ? (
                    <img
                      src={repairMealPhotoDataUrl(photoDataUrl, mealTitle) || undefined}
                      alt={mealTitle || 'Snack photo'}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const target = e.currentTarget;
                        const fallback = '/assets/meals/grilled_chicken_quinoa_bowl.jpg';
                        if (!target.src.endsWith(fallback)) {
                          target.src = fallback;
                        }
                      }}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-slate-400 p-3 text-center">
                      <Camera className="w-6 h-6 text-amber-400" />
                      <span className="text-[11px] text-slate-300">No photo attached</span>
                    </div>
                  )}
                </div>
                <div className="sm:col-span-7 space-y-2.5">
                  <div>
                    <label
                      htmlFor="recognised-snack-name-input"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      AI-Recognised Snack Name (Editable)
                    </label>
                    <input
                      id="recognised-snack-name-input"
                      type="text"
                      value={mealTitle}
                      onChange={(e) => {
                        setMealTitle(e.target.value);
                        setUserCorrected(true);
                      }}
                      className="w-full px-3 py-2 text-sm font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:border-slate-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {snackDetectionReason ||
                      'This image looks like an individual snack item rather than a full plated meal. Would you like to log it under your Snack slot?'}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Estimated Portion (~{estimatedPortionGrams}g)
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[11px] text-slate-600 font-medium mr-1">
                      Portion Scale:
                    </span>
                    {[
                      { value: 0.5, label: '0.5x' },
                      { value: 0.75, label: '0.75x' },
                      { value: 1, label: '1x' },
                      { value: 1.25, label: '1.25x' },
                      { value: 1.5, label: '1.5x' },
                      { value: 2.0, label: '2.0x' },
                    ].map(({ value, label }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => handleScaleEntireMealPortion(value)}
                        className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-white hover:bg-amber-50 text-slate-900 border border-slate-300 rounded cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center pt-1">
                  <div className="p-2 rounded-lg bg-white border border-slate-200">
                    <div className="text-[10px] text-slate-500">Calories</div>
                    <div className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                      {totals.caloriesKcal} kcal
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-slate-200">
                    <div className="text-[10px] text-slate-500">Protein</div>
                    <div className="text-sm font-mono font-bold text-emerald-700 tabular-nums">
                      {totals.proteinGrams}g
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-slate-200">
                    <div className="text-[10px] text-slate-500">Sugars</div>
                    <div className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                      {totals.sugarGrams}g
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-slate-200">
                    <div className="text-[10px] text-slate-500">Salt</div>
                    <div className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                      {totals.saltGrams}g
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleSwitchClassificationBackToFullMeal}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Full Meal (Close Popup)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMealSlot('Snack');
                    setHasSnackClassificationToggle(true);
                    setIsSnackBannerDropdownOpen(true);
                    setShowSnackSavePrompt(false);
                  }}
                  className="px-4 py-2.5 text-xs font-semibold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Set as Snack &amp; Edit First
                </button>
                {!basicAdminPreviewMode && (
                  <button
                    type="button"
                    disabled={isSavingToLog}
                    onClick={() => void handleSaveMealToLongitudinalLog('Snack', true)}
                    className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap shrink-0"
                  >
                    <Check className="w-4 h-4" />
                    <span>Yes, Save as a Snack</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ORIGINAL AI MEAL SCANNER VIEW POPUP MODAL */}
      <MealEntryOriginalViewModal
        entry={activePopupMeal}
        isOpen={Boolean(activePopupMeal)}
        onClose={() => setActivePopupMeal(null)}
        dailyTargets={dailyTargets}
        canRecordMeals={canRecordMeals}
        currentUserName={currentUserName || 'Club Member'}
        currentTeamName={currentTeamName || 'Fat-Loss & Macro Titans'}
        repairPhotoUrl={repairMealPhotoDataUrl}
        fallbackPhotoUrl="/assets/meals/grilled_chicken_quinoa_bowl.jpg"
        onSaveUpdatedEntry={(updated) => handleSaveUpdatedEntryFromPopup(updated)}
        onLoadIntoMainWorkbench={(updated) => handleLoadPastMealForCorrection(updated)}
        onEditTargets={() => {
          setActivePopupMeal(null);
          setShowTargetsEditor(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onRequestUnlockAccess={() => {
          setActivePopupMeal(null);
          if (onOpenAuthModal && !isRegisteredUser) {
            onOpenAuthModal('register');
          } else {
            setShowFree14DayOfferModal(true);
          }
        }}
      />

      <MealBarcodeScannerModal
        isOpen={isBarcodeScannerOpen}
        onClose={() => setIsBarcodeScannerOpen(false)}
        mealSlot={selectedMealSlot}
        onBarcodeMealResolved={handleBarcodeMealResolved}
      />

      {/* Questionnaire-Fixed Fitness Goal Change Prompt Modal */}
      {questionnaireLockedGoalPrompt && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="questionnaire-goal-lock-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4 text-amber-800" />
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-amber-700">
                    Fitness Goal Fixed by Questionnaire
                  </span>
                  <h3
                    id="questionnaire-goal-lock-title"
                    className="text-base font-extrabold text-slate-900"
                  >
                    Update Fitness Goal in Your Questionnaire?
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuestionnaireLockedGoalPrompt(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Close prompt"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs sm:text-sm text-slate-700 leading-relaxed">
              <p>
                Your Active Workout Goal is currently fixed to{' '}
                <strong className="text-slate-900">
                  {questionnaireLockedGoalPrompt.fixedGoalLabel}
                </strong>{' '}
                from your completed questionnaire.
              </p>
              <p>
                To change your Fitness Goal, you need to change it within your questionnaire. Would
                you like to reopen your last completed questionnaire now?
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setQuestionnaireLockedGoalPrompt(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
              >
                No, Keep Current Goal
              </button>
              <button
                type="button"
                onClick={handleConfirmReopenLastQuestionnaire}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Yes, Reopen Questionnaire</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
