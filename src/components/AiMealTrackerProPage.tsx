import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Calendar,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Flame,
  Info,
  Loader2,
  Lock,
  MapPin,
  Navigation,
  PiggyBank,
  Plus,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  UserPlus,
  Utensils,
  X,
} from 'lucide-react';
import type {
  MealScheduleEntry,
  MealSlotType,
  MemberGoal,
  TeamSquadName,
  UserAccessTier,
} from '../types';
import {
  COMMON_ALLERGIES_LIST,
  COMMON_AVOIDED_FOOD_GROUPS,
  CUISINE_STYLE_OPTIONS,
  MEAT_PREFERENCE_OPTIONS,
  MEAT_QUALITY_TIERS,
  PRO_DIETARY_TYPES,
  PRO_FITNESS_GOALS,
  calculateRecommendedCaloriesKcal,
  formatPlanMoney,
  formatShoppingCategoryLabel,
  inferMeatOrFishDescriptionFromName,
  isMeatOptionExcludedByAllergiesOrAvoided,
  type CuisinePreferenceLevel,
  type CuisineStylePreference,
  type CustomMeatOptionDefinition,
  type LocalStoreSearchResponse,
  type MeatCutPreference,
  type MeatPreferenceLevel,
  type MeatQualityTier,
  type PlannerLocationContext,
  type ProBudgetTierSuggestion,
  type ProDietaryType,
  type ProFitnessGoalId,
  type ProGeneratedMealPlan,
  type ProIngredientCategory,
  type ProMealRecipe,
  type ProMealSlot,
  type ProPlannerDay,
  type ProQuestionnaireInput,
  type ProRecipeIngredient,
  type ProShoppingListItem,
  type ProStage1Interpretation,
  type SavedProRecipeEntry,
} from '../types/mealTrackerPro';
import {
  downloadMealPlanAndRecipesHtml,
  downloadPlainTextMealAndShoppingPack,
  downloadShoppingListCsv,
  downloadSupermarketShoppingListXlsx,
} from '../utils/mealTrackerProExport';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { SupermarketLogo } from './SupermarketLogo';
import { UkDateInput } from './UkDateInput';
import {
  ALL_TEST_DATA_CLEARED_EVENT,
  USER_QUESTIONNAIRE_UPDATED_EVENT,
  computeProDailyMacroTargets,
  getWorkoutGoalOptionByType,
  hasUserCompletedQuestionnaire,
  isGlobalTestDataClearedFlagActive,
  mapProFitnessGoalToPrimaryGoalType,
  markUserQuestionnaireCompleted,
  markUserRanAiMealPlanner,
  readUnifiedDailyMacroTargets,
  recordProMealToPersonalMealLog,
  syncUnifiedDailyMacroTargets,
} from '../utils/clientGoalMacroProfile';
import {
  type FairUsageSnapshot,
  fetchFairUsageSnapshot,
  getClientQuotaUserKey,
} from '../utils/fairUsageClient';
import {
  evaluateUserFitnessTracker2Access,
  FT2_ACCESS_UPDATED_EVENT,
  saveFitnessTracker2Mode,
  submitFreeVisitor14DayAccessRequest,
} from '../utils/fitnessTracker2Access';
import {
  isValidEmailAddress,
  requestNewClientRegistrationEmail,
} from '../firebase';
import {
  getRegisteredUserCookieInfo,
  REGISTERED_COOKIE_EVENT,
  setRegisteredUserCookie,
} from '../utils/registeredUserCookie';
import {
  FREE_MEAL_PLANNER_ACCESS_RESET_EVENT,
  FREE_MEAL_PLANNER_MAX_TESTS,
  FREE_MEAL_PLANNER_TRIES_UPDATED_EVENT,
  persistUniqueVisitorMealPlannerTries,
  readUniqueVisitorMealPlannerTries,
  resetAllFreeAiMealPlannerTriesToZero,
} from '../utils/freeMealPlannerVisitorTests';
import { useVisitorTrialBannerVisibility } from '../utils/visitorTrialBannerSettings';

interface AiMealTrackerProPageProps {
  currentUserId?: string;
  currentUserName?: string;
  currentUserEmail?: string;
  currentTeamName?: TeamSquadName;
  isSignedIn: boolean;
  isRegisteredClient?: boolean;
  userAccessTier?: UserAccessTier;
  clientGoal?: MemberGoal;
  onNavigateToBasicMealTracker?: () => void;
  onNavigateToFitnessHub?: () => void;
  onOpenAuthModal?: (mode: 'signin' | 'register') => void;
  onOpenAccessUpgradeModal?: () => void;
  onSyncMealToFirestore?: (
    entry: Omit<MealScheduleEntry, 'id' | 'createdAt'> & { id?: string }
  ) => Promise<void>;
}

const STORAGE_KEY_PRO_STATE = 'jsc_ai_meal_tracker_pro_state_v1';
const STORAGE_KEY_SAVED_PRO_RECIPES = 'jsc_ai_meal_tracker_pro_saved_recipes_v1';
const STORAGE_KEY_PRO_SHOP_CHECKED = 'jsc_ai_meal_tracker_pro_checked_items_v1';

const DEFAULT_PRO_CUISINE_PREFERENCES: CuisineStylePreference[] = [
  { styleId: 'traditional_british', label: 'Traditional British', level: 'high' },
  { styleId: 'italian', label: 'Italian', level: 'high' },
  { styleId: 'indian', label: 'Indian', level: 'medium' },
  { styleId: 'chinese', label: 'Chinese', level: 'occasional' },
];

const PRIMARY_DEFAULT_MEAT_IDS = new Set([
  'chicken_breast',
  'chicken_thighs',
  'lean_beef_mince',
]);

const DEFAULT_PRO_MEAT_PREFERENCES: MeatCutPreference[] = MEAT_PREFERENCE_OPTIONS.map((opt) => ({
  meatId: opt.meatId,
  label: opt.label,
  level: PRIMARY_DEFAULT_MEAT_IDS.has(opt.meatId) ? 'primary' : 'regular',
  costNote: opt.costNote,
}));

function formatLocalIsoFromOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function resolvePlannerDayDateIso(day: ProPlannerDay): string {
  const match = /\((\d{2})-(\d{2})-(\d{4})\)/.exec(day.dayLabel || '');
  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
  }
  return formatLocalIsoFromOffset(Math.max(0, (day.dayNumber || 1) - 1));
}

function defaultClockTimeForMealSlot(slot: MealSlotType | ProMealSlot): string {
  if (slot === 'Breakfast') return '08:00';
  if (slot === 'Mid-Morning Fuel') return '10:30';
  if (slot === 'Lunch') return '13:00';
  if (slot === 'Pre/Post-Workout') return '16:30';
  if (slot === 'Dinner') return '19:00';
  return '15:30';
}

function mapClientGoalToProGoal(goal?: MemberGoal): ProFitnessGoalId {
  if (!goal) return 'lose_weight';
  const g = goal.toLowerCase();
  if (g.includes('strength') || g.includes('power')) return 'build_strength';
  if (g.includes('muscle') || g.includes('hypertrophy') || g.includes('tone')) return 'lean_muscle';
  if (g.includes('endurance') || g.includes('run') || g.includes('stamina')) return 'endurance_fitness';
  if (g.includes('loss') || g.includes('weight') || g.includes('fat')) return 'lose_weight';
  return 'healthy_maintenance';
}

function recalcDayTotals(day: ProPlannerDay, householdAdults: number): ProPlannerDay['dailyTotals'] {
  const slots: ProMealSlot[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
  let cal = 0;
  let pro = 0;
  let carb = 0;
  let fat = 0;
  let fib = 0;
  let cost = 0;
  slots.forEach((s) => {
    const m = day.meals[s];
    cal += m.caloriesKcal;
    pro += m.proteinGrams;
    carb += m.carbsGrams;
    fat += m.fatGrams;
    fib += m.fibreGrams;
    cost += m.estimatedCostPerServingGbp * householdAdults;
  });
  return {
    caloriesKcal: Math.round(cal),
    proteinGrams: Math.round(pro),
    carbsGrams: Math.round(carb),
    fatGrams: Math.round(fat),
    fibreGrams: Math.round(fib),
    estimatedCostGbp: Math.round(cost * 100) / 100,
  };
}

interface ClientSpiceMeta {
  name: string;
  quantityLabel: string;
  gramsOrMl: number;
  portionCostGbp: number;
  packSizeLabel: string;
  packPriceGbp: number;
}

const CLIENT_SPICE_META: Record<string, ClientSpiceMeta> = {
  cinnamon: {
    name: 'Ground Cinnamon',
    quantityLabel: '1 tsp (3g)',
    gramsOrMl: 3,
    portionCostGbp: 0.05,
    packSizeLabel: '42g spice jar',
    packPriceGbp: 0.85,
  },
  mixed_herbs: {
    name: 'Dried Mixed Herbs',
    quantityLabel: '1 tsp (2g)',
    gramsOrMl: 2,
    portionCostGbp: 0.05,
    packSizeLabel: '18g herb jar',
    packPriceGbp: 0.79,
  },
  oregano: {
    name: 'Dried Oregano',
    quantityLabel: '1 tsp (2g)',
    gramsOrMl: 2,
    portionCostGbp: 0.05,
    packSizeLabel: '18g herb jar',
    packPriceGbp: 0.79,
  },
  garlic_granules: {
    name: 'Garlic Granules',
    quantityLabel: '1 tsp (3g)',
    gramsOrMl: 3,
    portionCostGbp: 0.05,
    packSizeLabel: '55g spice jar',
    packPriceGbp: 0.89,
  },
  smoked_paprika: {
    name: 'Smoked Paprika',
    quantityLabel: '1 tsp (3g)',
    gramsOrMl: 3,
    portionCostGbp: 0.06,
    packSizeLabel: '45g spice jar',
    packPriceGbp: 0.85,
  },
  cumin: {
    name: 'Ground Cumin',
    quantityLabel: '1 tsp (3g)',
    gramsOrMl: 3,
    portionCostGbp: 0.06,
    packSizeLabel: '42g spice jar',
    packPriceGbp: 0.85,
  },
  turmeric: {
    name: 'Ground Turmeric',
    quantityLabel: '1 tsp (3g)',
    gramsOrMl: 3,
    portionCostGbp: 0.05,
    packSizeLabel: '45g spice jar',
    packPriceGbp: 0.85,
  },
  garam_masala: {
    name: 'Garam Masala',
    quantityLabel: '1 tsp (3g)',
    gramsOrMl: 3,
    portionCostGbp: 0.07,
    packSizeLabel: '42g spice jar',
    packPriceGbp: 0.95,
  },
  ginger_garlic_paste: {
    name: 'Ginger & Garlic Paste',
    quantityLabel: '1 tbsp (15g)',
    gramsOrMl: 15,
    portionCostGbp: 0.09,
    packSizeLabel: '190g jar',
    packPriceGbp: 1.19,
  },
  thai_green_paste: {
    name: 'Thai Green Curry Herb Paste',
    quantityLabel: '1.5 tbsp (22g)',
    gramsOrMl: 22,
    portionCostGbp: 0.14,
    packSizeLabel: '175g jar',
    packPriceGbp: 1.25,
  },
  chinese_five_spice: {
    name: 'Chinese Five-Spice',
    quantityLabel: '0.5 tsp (2g)',
    gramsOrMl: 2,
    portionCostGbp: 0.06,
    packSizeLabel: '38g spice jar',
    packPriceGbp: 0.95,
  },
  black_pepper_sea_salt: {
    name: 'Cracked Black Pepper & Sea Salt',
    quantityLabel: '0.5 tsp (2g)',
    gramsOrMl: 2,
    portionCostGbp: 0.03,
    packSizeLabel: '100g seasoning tub',
    packPriceGbp: 1.15,
  },
};

function inferSpicesForMeal(meal: ProMealRecipe): ClientSpiceMeta[] {
  const haystack = `${meal.title} ${meal.cuisineStyle} ${meal.cookingMethodSteps.join(' ')}`.toLowerCase();
  const keys = new Set<string>();

  if (haystack.includes('cinnamon') || haystack.includes('porridge') || haystack.includes('apple') || haystack.includes('yoghurt')) {
    keys.add('cinnamon');
  }
  if (haystack.includes('turmeric')) keys.add('turmeric');
  if (haystack.includes('garam masala') || haystack.includes('tikka') || haystack.includes('chana') || haystack.includes('dhal') || haystack.includes('indian')) {
    keys.add('garam_masala');
    keys.add('cumin');
    keys.add('turmeric');
  }
  if (haystack.includes('fajita') || haystack.includes('mexican') || haystack.includes('smokehouse') || haystack.includes('paprika') || haystack.includes('spiced chickpea')) {
    keys.add('smoked_paprika');
    keys.add('cumin');
  }
  if (haystack.includes('italian') || haystack.includes('ragu') || haystack.includes('bolognese') || haystack.includes('tuscan') || haystack.includes('greek') || haystack.includes('mediterranean') || haystack.includes('oregano')) {
    keys.add('oregano');
    keys.add('garlic_granules');
  }
  if (haystack.includes('cottage pie') || haystack.includes('british') || haystack.includes('scramble') || haystack.includes('mixed herbs')) {
    keys.add('mixed_herbs');
    keys.add('black_pepper_sea_salt');
  }
  if (haystack.includes('thai') || haystack.includes('green curry')) {
    keys.add('thai_green_paste');
  }
  if (haystack.includes('chinese') || haystack.includes('stir-fry') || haystack.includes('ginger')) {
    keys.add('ginger_garlic_paste');
    if (haystack.includes('chinese') || haystack.includes('stir-fry')) {
      keys.add('chinese_five_spice');
    }
  }
  if (keys.size === 0) {
    keys.add('mixed_herbs');
    keys.add('black_pepper_sea_salt');
  }

  return Array.from(keys)
    .map((k) => CLIENT_SPICE_META[k])
    .filter(Boolean);
}

function ensureHerbsAndSpicesInPlan(plan: ProGeneratedMealPlan): ProGeneratedMealPlan {
  const hasHerbsInShoppingList = plan.shoppingList.some((i) => i.category === 'Herbs & Spices');
  if (hasHerbsInShoppingList) {
    return plan;
  }

  const spiceUsageCount = new Map<string, { meta: ClientSpiceMeta; count: number }>();

  const enrichedDays: ProPlannerDay[] = plan.days.map((day) => {
    const slots: ProMealSlot[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
    const nextMeals = { ...day.meals };

    slots.forEach((slot) => {
      const meal = nextMeals[slot];
      const normalizedExisting: ProRecipeIngredient[] = meal.ingredients.map((ing) => ({
        ...ing,
        category:
          ing.category === 'Tins, Spices & Storecupboard'
            ? 'Tins & Storecupboard'
            : ing.category,
      }));
      const alreadyHasSpice = normalizedExisting.some((ing) => ing.category === 'Herbs & Spices');
      const inferred = inferSpicesForMeal(meal);
      inferred.forEach((sp) => {
        const cur = spiceUsageCount.get(sp.name) || { meta: sp, count: 0 };
        cur.count += 1;
        spiceUsageCount.set(sp.name, cur);
      });

      const appendedSpices: ProRecipeIngredient[] = alreadyHasSpice
        ? []
        : inferred.map((sp) => ({
            name: sp.name,
            quantityLabel: sp.quantityLabel,
            gramsOrMl: sp.gramsOrMl,
            category: 'Herbs & Spices',
            estimatedPortionCostGbp: sp.portionCostGbp,
          }));

      nextMeals[slot] = {
        ...meal,
        ingredients: [...normalizedExisting, ...appendedSpices],
      };
    });

    return {
      ...day,
      meals: nextMeals,
    };
  });

  const planFx = Number(plan.fxPerGbp) > 0 ? Number(plan.fxPerGbp) : 1;
  const planSym = plan.currencySymbol || '£';

  const normalizedShopping: ProShoppingListItem[] = plan.shoppingList.map((item) => ({
    ...item,
    category:
      item.category === 'Tins, Spices & Storecupboard'
        ? 'Tins & Storecupboard'
        : item.category,
  }));

  const extraSpiceItems: ProShoppingListItem[] = Array.from(spiceUsageCount.values()).map(
    ({ meta, count }, idx) => {
      const scaledPrice = Math.round(meta.packPriceGbp * planFx * 100) / 100;
      return {
        id: `shop_spice_${idx + 1}`,
        name: meta.name,
        category: 'Herbs & Spices',
        packSizeLabel: meta.packSizeLabel,
        week1Quantity: 1,
        week2Quantity: 0,
        week1CostGbp: scaledPrice,
        week2CostGbp: 0,
        total14DayCostGbp: scaledPrice,
        usedInMealsCount: count,
        bulkSavingNote: `1 jar seasons ${count} ${count === 1 ? 'dish' : 'dishes'} across 14 days (${planSym}0 in Week 2) — tick off if already in your spice rack`,
      };
    }
  );

  const combinedList = [...normalizedShopping, ...extraSpiceItems];
  const week1Spend = Math.round(combinedList.reduce((s, i) => s + i.week1CostGbp, 0) * 100) / 100;
  const week2Spend = Math.round(combinedList.reduce((s, i) => s + i.week2CostGbp, 0) * 100) / 100;
  const totalSpend = Math.round((week1Spend + week2Spend) * 100) / 100;

  return {
    ...plan,
    days: enrichedDays,
    shoppingList: combinedList,
    week1EstimatedSpendGbp: week1Spend,
    week2EstimatedSpendGbp: week2Spend,
    total14DaySpendGbp: totalSpend,
  };
}

const STORAGE_KEY_SAVED_PLANNER_LOCATION = 'jsc_meal_planner_saved_location_v1';

const DEFAULT_PLANNER_LOCATION: PlannerLocationContext = {
  permissionState: 'prompt',
  sourceMode: 'default',
  locationQuery: '',
  displayLabel: 'Rushden, United Kingdom (Default)',
  city: 'Rushden',
  region: 'Northamptonshire',
  countryCode: 'GB',
  countryName: 'United Kingdom',
  currencyCode: 'GBP',
  currencySymbol: '£',
  fxPerGbp: 1,
  typicalSupermarkets: ['Aldi', 'Lidl', 'Asda', 'Tesco', 'Morrisons', "Sainsbury's"],
};

function readSavedPlannerLocationFromStorage(): PlannerLocationContext | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SAVED_PLANNER_LOCATION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlannerLocationContext;
    if (
      parsed &&
      typeof parsed.displayLabel === 'string' &&
      typeof parsed.currencySymbol === 'string' &&
      (parsed.permissionState === 'granted' || parsed.permissionState === 'manual')
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeSavedPlannerLocationToStorage(loc: PlannerLocationContext | null): void {
  try {
    if (!loc || loc.sourceMode === 'default') {
      localStorage.removeItem(STORAGE_KEY_SAVED_PLANNER_LOCATION);
      return;
    }
    localStorage.setItem(STORAGE_KEY_SAVED_PLANNER_LOCATION, JSON.stringify(loc));
  } catch {
    // Ignore storage quota errors
  }
}

type ShoppingCategoryFilterMode =
  | 'all'
  | 'herbs_only'
  | 'exclude_herbs'
  | ProIngredientCategory;

export const AiMealTrackerProPage: React.FC<AiMealTrackerProPageProps> = ({
  currentUserId,
  currentUserName,
  currentUserEmail,
  currentTeamName,
  isSignedIn,
  isRegisteredClient,
  userAccessTier = 'free',
  clientGoal,
  onNavigateToBasicMealTracker,
  onNavigateToFitnessHub,
  onOpenAuthModal,
  onOpenAccessUpgradeModal,
  onSyncMealToFirestore,
}) => {
  const isUnregisteredVisitorMode = !(isRegisteredClient ?? isSignedIn);
  const storageSuffix = isUnregisteredVisitorMode ? 'guest' : currentUserId || 'guest';

  const [questionnaireCompleted, setQuestionnaireCompleted] = useState<boolean>(() =>
    hasUserCompletedQuestionnaire(currentUserId)
  );

  useEffect(() => {
    const syncQ = () => {
      setQuestionnaireCompleted(hasUserCompletedQuestionnaire(currentUserId));
    };
    syncQ();
    window.addEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, syncQ);
    window.addEventListener('storage', syncQ);
    return () => {
      window.removeEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, syncQ);
      window.removeEventListener('storage', syncQ);
    };
  }, [currentUserId]);

  // Unique Visitor 3-Free-Tests tracking (matches AI Meal Scanner behaviour)
  const [freeVisitorTestsUsed, setFreeVisitorTestsUsed] = useState<number>(() =>
    readUniqueVisitorMealPlannerTries()
  );

  useEffect(() => {
    const syncCount = () => {
      const nextCount = readUniqueVisitorMealPlannerTries();
      setFreeVisitorTestsUsed(nextCount);
      if (nextCount < FREE_MEAL_PLANNER_MAX_TESTS) {
        setAllowViewingFinalVisitorPlan(false);
      }
    };
    window.addEventListener(FREE_MEAL_PLANNER_ACCESS_RESET_EVENT, syncCount);
    window.addEventListener(FREE_MEAL_PLANNER_TRIES_UPDATED_EVENT, syncCount);
    return () => {
      window.removeEventListener(FREE_MEAL_PLANNER_ACCESS_RESET_EVENT, syncCount);
      window.removeEventListener(FREE_MEAL_PLANNER_TRIES_UPDATED_EVENT, syncCount);
    };
  }, []);

  const [showMoreInfo, setShowMoreInfo] = useState<boolean>(true);

  const {
    isBannerVisible: isVisitorTrialBannerVisible,
    config: visitorTrialBannerConfig,
  } = useVisitorTrialBannerVisibility(
    'meal-tracker-pro',
    isUnregisteredVisitorMode
  );
  const effectiveMaxFreePlannerTests =
    visitorTrialBannerConfig.maxFreeTries || FREE_MEAL_PLANNER_MAX_TESTS;

  const [allowViewingFinalVisitorPlan, setAllowViewingFinalVisitorPlan] = useState<boolean>(false);

  const freeVisitorTestsRemaining = Math.max(
    0,
    effectiveMaxFreePlannerTests - freeVisitorTestsUsed
  );
  // Allow new unregistered visitors 3 complimentary 14-day meal plans before insisting on 7-Day Free Access or Membership.
  // Keep their 3rd generated plan viewable during the active session so they can explore recipes & shopping list.
  const isVisitorOutOfFreeTries = isUnregisteredVisitorMode && freeVisitorTestsRemaining <= 0;
  const isVisitorPlannerLocked = isVisitorOutOfFreeTries && !allowViewingFinalVisitorPlan;

  const triggerVisitorUpgradePrompt = () => {
    if (onOpenAccessUpgradeModal) {
      onOpenAccessUpgradeModal();
    } else if (onOpenAuthModal) {
      onOpenAuthModal('register');
    }
  };

  const consumeFreeVisitorPlannerTest = (): {
    allowed: boolean;
    usedNow: number;
    remainingNow: number;
  } => {
    if (!isUnregisteredVisitorMode) {
      return { allowed: true, usedNow: 0, remainingNow: effectiveMaxFreePlannerTests };
    }
    const currentUsed = readUniqueVisitorMealPlannerTries();
    if (currentUsed >= effectiveMaxFreePlannerTests) {
      setFreeVisitorTestsUsed(currentUsed);
      triggerVisitorUpgradePrompt();
      return { allowed: false, usedNow: currentUsed, remainingNow: 0 };
    }
    const nextUsed = currentUsed + 1;
    persistUniqueVisitorMealPlannerTries(nextUsed);
    setFreeVisitorTestsUsed(nextUsed);
    const remainingNow = Math.max(0, effectiveMaxFreePlannerTests - nextUsed);
    if (remainingNow === 0) {
      setAllowViewingFinalVisitorPlan(true);
    }
    return { allowed: true, usedNow: nextUsed, remainingNow };
  };

  // Questionnaire State
  const [fitnessGoal, setFitnessGoal] = useState<ProFitnessGoalId>(() =>
    mapClientGoalToProGoal(clientGoal)
  );
  const [dietaryType, setDietaryType] = useState<ProDietaryType>('meat_eater');
  const [bodyWeightKg, setBodyWeightKg] = useState<number>(() =>
    isGlobalTestDataClearedFlagActive() && !readUnifiedDailyMacroTargets(currentUserId).caloriesAssumed
      ? 0
      : 78
  );
  const [trainingDaysPerWeek, setTrainingDaysPerWeek] = useState<number>(() =>
    isGlobalTestDataClearedFlagActive() && !readUnifiedDailyMacroTargets(currentUserId).caloriesAssumed
      ? 0
      : 3
  );
  const [householdAdults, setHouseholdAdults] = useState<number>(1);
  const [isCustomCalorieOverride, setIsCustomCalorieOverride] = useState<boolean>(() => {
    const unified = readUnifiedDailyMacroTargets(currentUserId);
    return Boolean(unified.caloriesAssumed);
  });
  const [targetCalorieInput, setTargetCalorieInput] = useState<string>(() => {
    const unified = readUnifiedDailyMacroTargets(currentUserId);
    if (unified.caloriesAssumed && unified.caloriesKcal > 0) {
      return String(Math.min(5500, Math.max(1100, Math.round(unified.caloriesKcal))));
    }
    if (isGlobalTestDataClearedFlagActive()) {
      return '0';
    }
    return String(calculateRecommendedCaloriesKcal(mapClientGoalToProGoal(clientGoal), 78, 3));
  });
  const [allergies, setAllergies] = useState<string[]>([]);
  const [avoidedFoodGroups, setAvoidedFoodGroups] = useState<string[]>([]);
  const [customExclusionsText, setCustomExclusionsText] = useState<string>('');

  const [cuisinePreferences, setCuisinePreferences] = useState<CuisineStylePreference[]>(
    DEFAULT_PRO_CUISINE_PREFERENCES
  );

  const [meatPreferences, setMeatPreferences] = useState<MeatCutPreference[]>(
    DEFAULT_PRO_MEAT_PREFERENCES
  );
  const [meatQualityTier, setMeatQualityTier] = useState<MeatQualityTier>('standard');
  const [plannerLocation, setPlannerLocation] = useState<PlannerLocationContext>(
    () => readSavedPlannerLocationFromStorage() || DEFAULT_PLANNER_LOCATION
  );
  const [customMeatOptions, setCustomMeatOptions] = useState<CustomMeatOptionDefinition[]>([]);
  const [newMeatOptionName, setNewMeatOptionName] = useState<string>('');
  const [isAddingCustomMeat, setIsAddingCustomMeat] = useState<boolean>(false);
  const [isResetPlannerModalOpen, setIsResetPlannerModalOpen] = useState<boolean>(false);
  const [isLocationConsentModalOpen, setIsLocationConsentModalOpen] = useState<boolean>(false);
  const locationConsentResolverRef = useRef<((choice: 'allow' | 'skip' | 'cancel') => void) | null>(
    null
  );

  // Two-stage AI Flow State
  const [isInterpreting, setIsInterpreting] = useState<boolean>(false);
  const [stage1Interpretation, setStage1Interpretation] =
    useState<ProStage1Interpretation | null>(null);
  const [weeklyBudgetInput, setWeeklyBudgetInput] = useState<string>('48');
  const [isCustomBudgetOverride, setIsCustomBudgetOverride] = useState<boolean>(false);
  const isCustomBudgetOverrideRef = useRef<boolean>(false);
  useEffect(() => {
    isCustomBudgetOverrideRef.current = isCustomBudgetOverride;
  }, [isCustomBudgetOverride]);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState<boolean>(false);
  const [generatedPlan, setGeneratedPlan] = useState<ProGeneratedMealPlan | null>(null);
  const [isQuestionnaireCollapsed, setIsQuestionnaireCollapsed] = useState<boolean>(false);

  // Planner & Shopping View Controls
  const [plannerWeekView, setPlannerWeekView] = useState<'week1' | 'week2' | 'all14'>('week1');
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<
    'planner' | 'shopping' | 'stores' | 'saved_recipes'
  >('planner');
  const [shoppingWeekFilter, setShoppingWeekFilter] = useState<'week1' | 'week2' | 'both'>('week1');
  const [shoppingCategoryFilter, setShoppingCategoryFilter] =
    useState<ShoppingCategoryFilterMode>('all');

  // Checked Shopping Items
  const [checkedShopIds, setCheckedShopIds] = useState<Record<string, boolean>>({});

  // Saved Recipes Vault
  const [savedRecipes, setSavedRecipes] = useState<SavedProRecipeEntry[]>([]);

  // Active Recipe Inspection / Edit / AI Swap Modal
  const [selectedDayAndSlot, setSelectedDayAndSlot] = useState<{
    dayNumber: number;
    slot: ProMealSlot;
  } | null>(null);
  const [isEditingRecipeInline, setIsEditingRecipeInline] = useState<boolean>(false);
  const [editDraftTitle, setEditDraftTitle] = useState<string>('');
  const [editDraftCost, setEditDraftCost] = useState<string>('');
  const [editDraftCalories, setEditDraftCalories] = useState<string>('');
  const [editDraftProtein, setEditDraftProtein] = useState<string>('');
  const [editDraftCarbs, setEditDraftCarbs] = useState<string>('');
  const [editDraftFat, setEditDraftFat] = useState<string>('');
  const [editDraftIngredientsText, setEditDraftIngredientsText] = useState<string>('');
  const [editDraftStepsText, setEditDraftStepsText] = useState<string>('');
  const [applyEditToAllMatchingDays, setApplyEditToAllMatchingDays] = useState<boolean>(false);

  const [customSwapPrompt, setCustomSwapPrompt] = useState<string>('');
  const [isSwappingMeal, setIsSwappingMeal] = useState<boolean>(false);

  // Live Gemini Exact Dish Photo Cache & Loading State for Recipe & Method Popup
  const [dishImagesByKey, setDishImagesByKey] = useState<Record<string, string>>(() => {
    try {
      const raw = window.localStorage.getItem('collett_pro_gemini_dish_images_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return parsed as Record<string, string>;
        }
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });
  const [brokenDishImageUrls, setBrokenDishImageUrls] = useState<Record<string, boolean>>({});
  const [generatingDishImageKeys, setGeneratingDishImageKeys] = useState<Record<string, boolean>>({});
  const [failedDishImageKeys, setFailedDishImageKeys] = useState<Record<string, boolean>>({});

  const dishImagesByKeyRef = useRef<Record<string, string>>(dishImagesByKey);
  useEffect(() => {
    dishImagesByKeyRef.current = dishImagesByKey;
  }, [dishImagesByKey]);
  const brokenDishImageUrlsRef = useRef<Record<string, boolean>>(brokenDishImageUrls);
  useEffect(() => {
    brokenDishImageUrlsRef.current = brokenDishImageUrls;
  }, [brokenDishImageUrls]);
  const inFlightDishImageKeysRef = useRef<Set<string>>(new Set());

  const autoExcludedMeatIdsRef = useRef<Set<string>>(new Set());

  // Local Cheapest Stores Search & Schedule-Scoped Location
  const [localAreaQuery, setLocalAreaQuery] = useState<string>(
    () => readSavedPlannerLocationFromStorage()?.locationQuery || ''
  );
  const [isSearchingStores, setIsSearchingStores] = useState<boolean>(false);
  const [storeComparison, setStoreComparison] = useState<LocalStoreSearchResponse | null>(null);
  const [isDetectingGeo, setIsDetectingGeo] = useState<boolean>(false);
  const [isResolvingLocation, setIsResolvingLocation] = useState<boolean>(false);
  const [selectedStoreForList, setSelectedStoreForList] = useState<string | null>(null);
  const [isExportingXlsx, setIsExportingXlsx] = useState<boolean>(false);

  // Sequence guards & debounce timer for ultra-responsive dynamic budget / meat-cut / supermarket recalculation
  const planRecalcSeqRef = useRef<number>(0);
  const storesRecalcSeqRef = useRef<number>(0);
  const budgetInputDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (budgetInputDebounceRef.current) {
        clearTimeout(budgetInputDebounceRef.current);
      }
    };
  }, []);

  // Status Toast Banner
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'emerald' | 'blue' | 'amber';
    message: string;
    showPersonalLogLink?: boolean;
  } | null>(null);

  // +Log to Personal Meal Log Day & Meal-Time Prompt Modal State
  const [personalLogPromptTarget, setPersonalLogPromptTarget] = useState<{
    day: ProPlannerDay;
    meal: ProMealRecipe;
  } | null>(null);
  const [personalLogPlannerDayNumber, setPersonalLogPlannerDayNumber] = useState<number | 'custom'>(
    1
  );
  const [personalLogDateIso, setPersonalLogDateIso] = useState<string>(() =>
    formatLocalIsoFromOffset(0)
  );
  const [personalLogMealSlot, setPersonalLogMealSlot] = useState<MealSlotType>('Dinner');
  const [personalLogTimeLabel, setPersonalLogTimeLabel] = useState<string>('19:00');
  const [hasEditedPersonalLogClock, setHasEditedPersonalLogClock] = useState<boolean>(false);
  const [isSavingToPersonalLog, setIsSavingToPersonalLog] = useState<boolean>(false);
  const [lastLoggedPersonalMealNotice, setLastLoggedPersonalMealNotice] = useState<{
    mealTitle: string;
    dateIso: string;
    mealSlot: MealSlotType;
    timeLabel: string;
  } | null>(null);

  const quotaUserKey = useMemo(
    () => getClientQuotaUserKey(currentUserId, currentUserEmail),
    [currentUserId, currentUserEmail]
  );
  const [accessVersion, setAccessVersion] = useState<number>(0);
  useEffect(() => {
    const handleAccessUpdated = () => setAccessVersion((v) => v + 1);
    window.addEventListener(FT2_ACCESS_UPDATED_EVENT, handleAccessUpdated);
    window.addEventListener(REGISTERED_COOKIE_EVENT, handleAccessUpdated);
    window.addEventListener('storage', handleAccessUpdated);
    return () => {
      window.removeEventListener(FT2_ACCESS_UPDATED_EVENT, handleAccessUpdated);
      window.removeEventListener(REGISTERED_COOKIE_EVENT, handleAccessUpdated);
      window.removeEventListener('storage', handleAccessUpdated);
    };
  }, []);

  const accessEval = useMemo(() => {
    const cookieEmail = currentUserEmail || getRegisteredUserCookieInfo().email;
    return evaluateUserFitnessTracker2Access({
      uid: currentUserId,
      email: currentUserEmail,
      accessTier: userAccessTier,
      cookieRecognisedEmail: cookieEmail,
    });
  }, [currentUserId, currentUserEmail, userAccessTier, accessVersion]);

  const hasActivePlannerAccess = accessEval.hasAccess;
  const hasPrivilegedUnlimitedAccess =
    !isUnregisteredVisitorMode &&
    (userAccessTier === 'paid' ||
      userAccessTier === 'paying_user' ||
      userAccessTier === 'admin' ||
      userAccessTier === 'developer');
  const isRegisteredFreeTrialActive =
    accessEval.reason === 'free_14_day_trial_active';
  const [hasSubmittedPendingRequest, setHasSubmittedPendingRequest] = useState<boolean>(false);
  const isPlannerLockedForAccess = !hasActivePlannerAccess;
  const isAccessRequestPendingApproval =
    isPlannerLockedForAccess &&
    (accessEval.reason === 'locked_pending_request' ||
      accessEval.activeRequest?.status === 'pending' ||
      hasSubmittedPendingRequest);

  const [trialRegName, setTrialRegName] = useState<string>(() => {
    const cookieInfo = getRegisteredUserCookieInfo();
    const raw = (currentUserName || cookieInfo.displayName || '').trim();
    if (
      !raw ||
      raw === 'Coach Craig Collett (Trainer Admin)' ||
      raw === 'Coach Craig Collett' ||
      raw === 'Jake Collett (Admin)' ||
      raw === 'Jake Collett' ||
      raw === 'Registered Member' ||
      raw === 'Free User'
    ) {
      return '';
    }
    return raw;
  });
  const [trialRegEmail, setTrialRegEmail] = useState<string>(() => {
    const cookieInfo = getRegisteredUserCookieInfo();
    const candidate = (currentUserEmail || cookieInfo.email || '').trim();
    if (
      candidate &&
      candidate !== 'free.user@collettpt.co.uk' &&
      candidate.toLowerCase() !== 'jsc.pt.performance@gmail.com'
    ) {
      return candidate;
    }
    return '';
  });
  const [trialRegError, setTrialRegError] = useState<string | null>(null);
  const [trialRegSuccessNotice, setTrialRegSuccessNotice] = useState<string | null>(null);
  const [isSubmittingTrialRequest, setIsSubmittingTrialRequest] = useState<boolean>(false);

  const handleRequest7DayAccessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrialRegError(null);
    setTrialRegSuccessNotice(null);

    const cleanEmail = trialRegEmail.trim().toLowerCase();
    const cleanName = trialRegName.trim() || cleanEmail.split('@')[0] || 'New Client';

    if (!isValidEmailAddress(cleanEmail)) {
      setTrialRegError('Please enter a valid email address to request 7-Day Free Access.');
      return;
    }

    setIsSubmittingTrialRequest(true);
    try {
      let verificationEmailSent = false;
      try {
        await requestNewClientRegistrationEmail(cleanEmail, cleanName, true);
        verificationEmailSent = true;
      } catch {
        // Account may already exist; still record cookie and 7-day access request
      }
      setRegisteredUserCookie(cleanEmail, cleanName);

      const createdReq = submitFreeVisitor14DayAccessRequest({
        uid: currentUserId || `free_vis_${Date.now()}`,
        email: cleanEmail,
        displayName: cleanName,
        goalNote:
          'Requested 7-Day Free Access (AI Meal Scanner and AI Meal Planner for 7 days).',
        preferredMode: 'combined',
      });

      saveFitnessTracker2Mode('combined');
      setHasSubmittedPendingRequest(createdReq.status === 'pending');
      setAccessVersion((v) => v + 1);
      setTrialRegSuccessNotice(
        createdReq.status === 'approved'
          ? `Your 7-Day Free Access for ${createdReq.email} has been automatically approved! Both the AI Meal Scanner and the AI Meal Planner are unlocked for 7 days.`
          : verificationEmailSent
            ? `A verification email has been sent to ${createdReq.email}. As soon as you confirm your email address and set your password, your 7-Day Free Access will be automatically approved for both the AI Meal Scanner and AI Meal Planner!`
            : `Your 7-Day Free Access request for ${createdReq.email} is now pending approval — confirm your email address to automatically approve and unlock both the AI Meal Scanner and AI Meal Planner for 7 days.`
      );
    } catch (err) {
      setTrialRegError(
        err instanceof Error ? err.message : 'Unable to submit your 7-Day Free Access request.'
      );
    } finally {
      setIsSubmittingTrialRequest(false);
    }
  };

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
  const isFreeTrialFairUsageMode =
    !hasPrivilegedUnlimitedAccess && isRegisteredFreeTrialActive;
  const plannerEffectiveLimit = hasUnlimitedAiUsage
    ? 999999
    : (fairUsage?.mealPlanner.effectiveMonthlyLimit ?? 3);
  const plannerUsedCount = fairUsage?.mealPlanner.usedThisMonth ?? 0;
  const plannerRemainingCount = hasUnlimitedAiUsage
    ? 999999
    : (fairUsage?.mealPlanner.remainingThisMonth ??
      Math.max(0, plannerEffectiveLimit - plannerUsedCount));
  const swapEffectiveLimit = 999999;
  const swapUsedCount = fairUsage?.individualMealRegen.usedThisMonth ?? 0;
  const swapRemainingCount = 999999;

  const isPlannerFairUsageBlocked = hasUnlimitedAiUsage
    ? false
    : isUnregisteredVisitorMode && fairUsage
      ? !fairUsage.mealPlanner.allowed
      : false;
  const isSwapFairUsageBlocked = false;
  void isFreeTrialFairUsageMode;
  void plannerRemainingCount;
  void swapEffectiveLimit;
  void swapUsedCount;
  void swapRemainingCount;
  void isVisitorTrialBannerVisible;
  void isVisitorPlannerLocked;
  void allowViewingFinalVisitorPlan;
  void freeVisitorTestsUsed;

  // Load persisted plan, saved recipes, water log & shopping ticks
  useEffect(() => {
    try {
      const unified = readUnifiedDailyMacroTargets(currentUserId);
      const rawSaved = localStorage.getItem(`${STORAGE_KEY_SAVED_PRO_RECIPES}_${storageSuffix}`);
      if (rawSaved) {
        const parsed = JSON.parse(rawSaved);
        if (Array.isArray(parsed)) setSavedRecipes(parsed);
      }
      const rawChecked = localStorage.getItem(`${STORAGE_KEY_PRO_SHOP_CHECKED}_${storageSuffix}`);
      if (rawChecked) {
        const parsed = JSON.parse(rawChecked);
        if (parsed && typeof parsed === 'object') setCheckedShopIds(parsed);
      }
      const rawState = localStorage.getItem(`${STORAGE_KEY_PRO_STATE}_${storageSuffix}`);
      if (rawState) {
        const parsed = JSON.parse(rawState);
        if (parsed?.questionnaire) {
          const q = parsed.questionnaire as ProQuestionnaireInput;
          const loadedGoal = q.fitnessGoal || mapClientGoalToProGoal(clientGoal);
          const loadedWeight = q.bodyWeightKg || 78;
          const loadedTraining =
            typeof q.trainingDaysPerWeek === 'number' ? q.trainingDaysPerWeek : 3;
          if (q.fitnessGoal) setFitnessGoal(q.fitnessGoal);
          if (q.dietaryType) setDietaryType(q.dietaryType);
          if (q.bodyWeightKg) setBodyWeightKg(q.bodyWeightKg);
          if (typeof q.trainingDaysPerWeek === 'number')
            setTrainingDaysPerWeek(q.trainingDaysPerWeek);
          if (q.householdAdults) setHouseholdAdults(q.householdAdults);
          const autoRecKcal = calculateRecommendedCaloriesKcal(
            loadedGoal,
            loadedWeight,
            loadedTraining
          );
          if (unified.caloriesAssumed && unified.caloriesKcal > 0) {
            const syncedKcal = Math.min(5500, Math.max(1100, Math.round(unified.caloriesKcal)));
            setIsCustomCalorieOverride(Math.abs(syncedKcal - autoRecKcal) >= 10);
            setTargetCalorieInput(String(syncedKcal));
          } else if (
            typeof q.targetCaloriesKcal === 'number' &&
            Number.isFinite(q.targetCaloriesKcal) &&
            q.targetCaloriesKcal >= 1100 &&
            q.targetCaloriesKcal <= 5500 &&
            Math.abs(q.targetCaloriesKcal - autoRecKcal) >= 15
          ) {
            setIsCustomCalorieOverride(true);
            setTargetCalorieInput(String(Math.round(q.targetCaloriesKcal)));
          } else {
            setIsCustomCalorieOverride(false);
            setTargetCalorieInput(String(autoRecKcal));
          }
          if (Array.isArray(q.allergies)) setAllergies(q.allergies);
          if (Array.isArray(q.avoidedFoodGroups)) setAvoidedFoodGroups(q.avoidedFoodGroups);
          if (typeof q.customExclusionsText === 'string')
            setCustomExclusionsText(q.customExclusionsText);
          if (Array.isArray(q.cuisinePreferences) && q.cuisinePreferences.length > 0) {
            setCuisinePreferences(q.cuisinePreferences);
          }
          if (Array.isArray(q.meatPreferences) && q.meatPreferences.length > 0) {
            setMeatPreferences(q.meatPreferences);
          }
          if (q.meatQualityTier) {
            setMeatQualityTier(q.meatQualityTier);
          }
          if (q.plannerLocation && q.plannerLocation.sourceMode !== 'default') {
            setPlannerLocation(q.plannerLocation);
            if (q.plannerLocation.locationQuery) {
              setLocalAreaQuery(q.plannerLocation.locationQuery);
            }
          } else {
            const persistedLoc = readSavedPlannerLocationFromStorage();
            if (persistedLoc) {
              setPlannerLocation(persistedLoc);
              if (persistedLoc.locationQuery) {
                setLocalAreaQuery(persistedLoc.locationQuery);
              }
            }
          }
        }
        if (Array.isArray(parsed?.customMeatOptions)) {
          setCustomMeatOptions(parsed.customMeatOptions);
        } else if (Array.isArray(parsed?.questionnaire?.meatPreferences)) {
          const builtInIds = new Set(MEAT_PREFERENCE_OPTIONS.map((o) => o.meatId));
          const recoveredCustom: CustomMeatOptionDefinition[] = (
            parsed.questionnaire.meatPreferences as MeatCutPreference[]
          )
            .filter((m) => !builtInIds.has(m.meatId))
            .map((m) => ({
              meatId: m.meatId,
              label: m.label,
              costNote: m.costNote || inferMeatOrFishDescriptionFromName(m.label),
              isCustom: true as const,
            }));
          if (recoveredCustom.length > 0) {
            setCustomMeatOptions(recoveredCustom);
          }
        }
        if (parsed?.stage1Interpretation) {
          setStage1Interpretation(parsed.stage1Interpretation);
        }
        if (parsed?.weeklyBudgetInput) {
          setWeeklyBudgetInput(String(parsed.weeklyBudgetInput));
        }
        if (parsed?.generatedPlan) {
          setGeneratedPlan(ensureHerbsAndSpicesInPlan(parsed.generatedPlan));
          if (!isUnregisteredVisitorMode && currentUserId) {
            markUserRanAiMealPlanner(currentUserId);
          }
        }
        if (parsed?.storeComparison) {
          setStoreComparison(parsed.storeComparison);
        }
      } else if (unified.caloriesAssumed && unified.caloriesKcal > 0) {
        const syncedKcal = Math.min(5500, Math.max(1100, Math.round(unified.caloriesKcal)));
        setIsCustomCalorieOverride(true);
        setTargetCalorieInput(String(syncedKcal));
      } else if (isGlobalTestDataClearedFlagActive()) {
        setGeneratedPlan(null);
        setStage1Interpretation(null);
        setStoreComparison(null);
        setSavedRecipes([]);
        setCheckedShopIds({});
        setBodyWeightKg(0);
        setTrainingDaysPerWeek(0);
        setIsCustomCalorieOverride(false);
        setTargetCalorieInput('0');
      }
    } catch {
      // Ignore storage parse issues
    }
  }, [storageSuffix, currentUserId]);

  // Immediately clear all Pro Meal Planner data when the user clicks Clear All Test Data
  useEffect(() => {
    const handleAllCleared = () => {
      setGeneratedPlan(null);
      setStage1Interpretation(null);
      setStoreComparison(null);
      setSavedRecipes([]);
      setCheckedShopIds({});
      setBodyWeightKg(0);
      setTrainingDaysPerWeek(0);
      setIsCustomCalorieOverride(false);
      setTargetCalorieInput('0');
      setQuestionnaireCompleted(false);
    };
    window.addEventListener(ALL_TEST_DATA_CLEARED_EVENT, handleAllCleared);
    return () => {
      window.removeEventListener(ALL_TEST_DATA_CLEARED_EVENT, handleAllCleared);
    };
  }, []);

  // Listen for Macro & Calorie Goal updates made in AI Meal Scanner, Fitness Hub, or Client Profile
  useEffect(() => {
    const handleExternalMacroTargetSync = (evt?: Event) => {
      const customEvt = evt as CustomEvent<{ source?: string }> | undefined;
      if (customEvt?.detail?.source === 'meal_tracker_pro') return;
      const unified = readUnifiedDailyMacroTargets(currentUserId);
      if (!unified.caloriesAssumed || !(unified.caloriesKcal > 0)) return;
      const clampedKcal = Math.min(5500, Math.max(1100, Math.round(unified.caloriesKcal)));
      setIsCustomCalorieOverride(true);
      setTargetCalorieInput(String(clampedKcal));
      setStage1Interpretation((prev) =>
        prev
          ? {
              ...prev,
              dailyTargets: {
                ...prev.dailyTargets,
                caloriesKcal: clampedKcal,
                proteinGrams: unified.proteinGrams,
                carbsGrams: unified.carbsGrams,
                fatGrams: unified.fatGrams,
                fibreGrams: unified.fibreMinGrams,
              },
            }
          : prev
      );
    };
    window.addEventListener('collett-macro-targets-updated', handleExternalMacroTargetSync);
    window.addEventListener('storage', handleExternalMacroTargetSync);
    return () => {
      window.removeEventListener('collett-macro-targets-updated', handleExternalMacroTargetSync);
      window.removeEventListener('storage', handleExternalMacroTargetSync);
    };
  }, []);

  // Keep Section 05 Meat & Fish Preferences automatically unticked whenever excluded by Section 03 Allergies / Avoided Foods
  useEffect(() => {
    const builtInIdSet = new Set(MEAT_PREFERENCE_OPTIONS.map((o) => o.meatId));
    setMeatPreferences((prev) => {
      const next: MeatCutPreference[] = [];
      let changed = false;

      for (const mp of prev) {
        const excluded = isMeatOptionExcludedByAllergiesOrAvoided(
          mp.meatId,
          mp.label,
          allergies,
          avoidedFoodGroups,
          customExclusionsText
        );
        if (excluded) {
          changed = true;
          if (builtInIdSet.has(mp.meatId)) {
            autoExcludedMeatIdsRef.current.add(mp.meatId);
          }
        } else {
          next.push(mp);
        }
      }

      if (autoExcludedMeatIdsRef.current.size > 0) {
        for (const id of Array.from(autoExcludedMeatIdsRef.current)) {
          const defOpt = DEFAULT_PRO_MEAT_PREFERENCES.find((d) => d.meatId === id);
          if (!defOpt) {
            autoExcludedMeatIdsRef.current.delete(id);
            continue;
          }
          const stillExcluded = isMeatOptionExcludedByAllergiesOrAvoided(
            defOpt.meatId,
            defOpt.label,
            allergies,
            avoidedFoodGroups,
            customExclusionsText
          );
          if (!stillExcluded) {
            autoExcludedMeatIdsRef.current.delete(id);
            if (!next.some((item) => item.meatId === id)) {
              next.push(defOpt);
              changed = true;
            }
          }
        }
      }

      return changed ? next : prev;
    });
  }, [allergies, avoidedFoodGroups, customExclusionsText]);

  const recommendedCaloriesKcal = useMemo(
    () => calculateRecommendedCaloriesKcal(fitnessGoal, bodyWeightKg, trainingDaysPerWeek),
    [fitnessGoal, bodyWeightKg, trainingDaysPerWeek]
  );

  useEffect(() => {
    if (!isCustomCalorieOverride) {
      setTargetCalorieInput(String(recommendedCaloriesKcal));
    }
  }, [recommendedCaloriesKcal, isCustomCalorieOverride]);

  const effectiveTargetCaloriesKcal = useMemo(() => {
    if (!isCustomCalorieOverride) return recommendedCaloriesKcal;
    const parsed = Number(targetCalorieInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return recommendedCaloriesKcal;
    return Math.min(5500, Math.max(1100, Math.round(parsed)));
  }, [isCustomCalorieOverride, targetCalorieInput, recommendedCaloriesKcal]);

  const proDailyMacroTargets = useMemo(
    () =>
      computeProDailyMacroTargets({
        fitnessGoal,
        bodyWeightKg,
        trainingDaysPerWeek,
        targetCaloriesKcal: effectiveTargetCaloriesKcal,
      }),
    [fitnessGoal, bodyWeightKg, trainingDaysPerWeek, effectiveTargetCaloriesKcal]
  );

  const broadcastProMacroTargetsToApp = (params: {
    goal: ProFitnessGoalId;
    weightKg: number;
    workoutsPerWeek: number;
    caloriesKcal: number;
  }) => {
    const computed = computeProDailyMacroTargets({
      fitnessGoal: params.goal,
      bodyWeightKg: params.weightKg,
      trainingDaysPerWeek: params.workoutsPerWeek,
      targetCaloriesKcal: params.caloriesKcal,
    });
    if (questionnaireCompleted) {
      const mappedGoal = mapProFitnessGoalToPrimaryGoalType(params.goal);
      const mappedGoalLabel = getWorkoutGoalOptionByType(mappedGoal).label;
      markUserQuestionnaireCompleted(currentUserId, 'meal_tracker_pro_questionnaire', {
        workoutGoalType: mappedGoal,
        workoutGoalLabel: mappedGoalLabel,
      });
      syncUnifiedDailyMacroTargets({
        caloriesKcal: computed.caloriesKcal,
        proteinGrams: computed.proteinGrams,
        carbsGrams: computed.carbsGrams,
        fatGrams: computed.fatGrams,
        fibreMinGrams: computed.fibreGrams,
        selectedWorkoutGoal: mappedGoal,
        selectedWorkoutGoalLabel: mappedGoalLabel,
        userConfigured: true,
        source: 'meal_tracker_pro',
      });
    }
    setStage1Interpretation((prev) =>
      prev
        ? {
            ...prev,
            dailyTargets: {
              ...prev.dailyTargets,
              caloriesKcal: computed.caloriesKcal,
              proteinGrams: computed.proteinGrams,
              carbsGrams: computed.carbsGrams,
              fatGrams: computed.fatGrams,
              fibreGrams: computed.fibreGrams,
              waterLitres: computed.waterLitres,
            },
          }
        : prev
    );
  };

  const activeCurrencySymbol =
    generatedPlan?.currencySymbol ||
    storeComparison?.currencySymbol ||
    stage1Interpretation?.currencySymbol ||
    plannerLocation.currencySymbol ||
    '£';
  const activeCurrencyCode =
    generatedPlan?.currencyCode ||
    storeComparison?.currencyCode ||
    stage1Interpretation?.currencyCode ||
    plannerLocation.currencyCode ||
    'GBP';
  const activeLocationDisplayLabel =
    generatedPlan?.locationLabel ||
    storeComparison?.locationLabel ||
    stage1Interpretation?.locationLabel ||
    plannerLocation.displayLabel;
  const activeFxPerGbp =
    generatedPlan?.fxPerGbp ??
    storeComparison?.fxPerGbp ??
    stage1Interpretation?.fxPerGbp ??
    plannerLocation.fxPerGbp ??
    1;

  const currentQuestionnaire: ProQuestionnaireInput = useMemo(
    () => ({
      fitnessGoal,
      dietaryType,
      bodyWeightKg,
      trainingDaysPerWeek,
      targetCaloriesKcal: effectiveTargetCaloriesKcal,
      allergies,
      avoidedFoodGroups,
      customExclusionsText,
      cuisinePreferences,
      meatPreferences: dietaryType === 'meat_eater' ? meatPreferences : [],
      meatQualityTier,
      plannerLocation,
      householdAdults,
    }),
    [
      fitnessGoal,
      dietaryType,
      bodyWeightKg,
      trainingDaysPerWeek,
      effectiveTargetCaloriesKcal,
      allergies,
      avoidedFoodGroups,
      customExclusionsText,
      cuisinePreferences,
      meatPreferences,
      meatQualityTier,
      plannerLocation,
      householdAdults,
    ]
  );

  const persistProWorkspace = (
    nextStage1: ProStage1Interpretation | null,
    nextPlan: ProGeneratedMealPlan | null,
    nextStores: LocalStoreSearchResponse | null,
    budgetStr: string,
    overrideCustomMeats?: CustomMeatOptionDefinition[],
    overrideMeatPrefs?: MeatCutPreference[],
    overrideMeatQuality?: MeatQualityTier,
    overrideLocation?: PlannerLocationContext
  ) => {
    try {
      const questionnaireToSave: ProQuestionnaireInput = {
        ...currentQuestionnaire,
        ...(overrideMeatPrefs
          ? { meatPreferences: dietaryType === 'meat_eater' ? overrideMeatPrefs : [] }
          : {}),
        ...(overrideMeatQuality ? { meatQualityTier: overrideMeatQuality } : {}),
        ...(overrideLocation ? { plannerLocation: overrideLocation } : {}),
      };
      localStorage.setItem(
        `${STORAGE_KEY_PRO_STATE}_${storageSuffix}`,
        JSON.stringify({
          questionnaire: questionnaireToSave,
          customMeatOptions: overrideCustomMeats ?? customMeatOptions,
          stage1Interpretation: nextStage1,
          generatedPlan: nextPlan,
          storeComparison: nextStores,
          weeklyBudgetInput: budgetStr,
        })
      );
    } catch {
      // Ignore quota issues
    }
  };

  const toggleStringInArray = (list: string[], value: string, setter: (next: string[]) => void) => {
    if (list.includes(value)) {
      setter(list.filter((item) => item !== value));
    } else {
      setter([...list, value]);
    }
  };

  const toggleCuisineStyle = (styleId: string, label: string) => {
    const exists = cuisinePreferences.find((c) => c.styleId === styleId);
    if (exists) {
      if (cuisinePreferences.length <= 1) {
        setStatusBanner({
          tone: 'amber',
          message: 'Keep at least one food style selected so we can build your 14-day menu.',
        });
        return;
      }
      setCuisinePreferences(cuisinePreferences.filter((c) => c.styleId !== styleId));
    } else {
      setCuisinePreferences([...cuisinePreferences, { styleId, label, level: 'medium' }]);
    }
  };

  const updateCuisineLevel = (styleId: string, level: CuisinePreferenceLevel) => {
    setCuisinePreferences(
      cuisinePreferences.map((c) => (c.styleId === styleId ? { ...c, level } : c))
    );
  };

  const allMeatPreferenceOptions = useMemo(
    () => [
      ...MEAT_PREFERENCE_OPTIONS.map((m) => ({ ...m, isCustom: false as const })),
      ...customMeatOptions,
    ],
    [customMeatOptions]
  );

  const previewAssumedMeatDescription = useMemo(() => {
    const trimmed = newMeatOptionName.trim();
    if (!trimmed) return '';
    return inferMeatOrFishDescriptionFromName(trimmed);
  }, [newMeatOptionName]);

  const toggleMeatCut = (
    meatId: string,
    label: string,
    costNote?: string,
    isCustom?: boolean
  ) => {
    const excludedBySection3 = isMeatOptionExcludedByAllergiesOrAvoided(
      meatId,
      label,
      allergies,
      avoidedFoodGroups,
      customExclusionsText
    );
    const exists = meatPreferences.find((m) => m.meatId === meatId);
    if (!exists && excludedBySection3) {
      setStatusBanner({
        tone: 'amber',
        message: `"${label}" is currently excluded under Allergies / Foods to Avoid in section 03. Uncheck the exclusion there first to include it.`,
      });
      return;
    }
    if (exists) {
      if (meatPreferences.length <= 1) {
        setStatusBanner({
          tone: 'amber',
          message: 'Keep at least one preferred meat or fish selected, or switch to Vegetarian/Vegan.',
        });
        return;
      }
      autoExcludedMeatIdsRef.current.delete(meatId);
      const nextPrefs = meatPreferences.filter((m) => m.meatId !== meatId);
      setMeatPreferences(nextPrefs);
      persistProWorkspace(
        stage1Interpretation,
        generatedPlan,
        storeComparison,
        weeklyBudgetInput,
        customMeatOptions,
        nextPrefs
      );
    } else {
      const nextPrefs: MeatCutPreference[] = [
        ...meatPreferences,
        { meatId, label, level: 'regular', costNote, isCustom },
      ];
      setMeatPreferences(nextPrefs);
      persistProWorkspace(
        stage1Interpretation,
        generatedPlan,
        storeComparison,
        weeklyBudgetInput,
        customMeatOptions,
        nextPrefs
      );
    }
  };

  const updateMeatLevel = (meatId: string, level: MeatPreferenceLevel) => {
    const nextPrefs = meatPreferences.map((m) => (m.meatId === meatId ? { ...m, level } : m));
    setMeatPreferences(nextPrefs);
    persistProWorkspace(
      stage1Interpretation,
      generatedPlan,
      storeComparison,
      weeklyBudgetInput,
      customMeatOptions,
      nextPrefs
    );
  };

  const handleAddCustomMeatOrFishOption = async () => {
    const cleanLabel = newMeatOptionName.trim().replace(/\s+/g, ' ').slice(0, 65);
    if (!cleanLabel) return;

    const existingOption = allMeatPreferenceOptions.find(
      (opt) => opt.label.toLowerCase() === cleanLabel.toLowerCase()
    );
    if (existingOption) {
      if (!meatPreferences.some((m) => m.meatId === existingOption.meatId)) {
        const nextPrefs: MeatCutPreference[] = [
          ...meatPreferences,
          {
            meatId: existingOption.meatId,
            label: existingOption.label,
            level: 'regular',
            costNote: existingOption.costNote,
            isCustom: existingOption.isCustom,
          },
        ];
        setMeatPreferences(nextPrefs);
        persistProWorkspace(
          stage1Interpretation,
          generatedPlan,
          storeComparison,
          weeklyBudgetInput,
          customMeatOptions,
          nextPrefs
        );
      }
      setNewMeatOptionName('');
      setStatusBanner({
        tone: 'blue',
        message: `"${existingOption.label}" is now selected in your Meat & Fish Preferences.`,
      });
      return;
    }

    const slug = cleanLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36);
    const meatId = `custom_${slug || 'protein'}_${Date.now().toString(36)}`;
    const initialCostNote = inferMeatOrFishDescriptionFromName(cleanLabel);

    const newOption: CustomMeatOptionDefinition = {
      meatId,
      label: cleanLabel,
      costNote: initialCostNote,
      isCustom: true,
    };
    const nextCustomList = [...customMeatOptions, newOption];
    const nextPrefs: MeatCutPreference[] = [
      ...meatPreferences,
      {
        meatId,
        label: cleanLabel,
        level: 'regular',
        costNote: initialCostNote,
        isCustom: true,
      },
    ];

    setCustomMeatOptions(nextCustomList);
    setMeatPreferences(nextPrefs);
    setNewMeatOptionName('');
    persistProWorkspace(
      stage1Interpretation,
      generatedPlan,
      storeComparison,
      weeklyBudgetInput,
      nextCustomList,
      nextPrefs
    );

    setIsAddingCustomMeat(true);
    try {
      const res = await fetch('/api/meal-tracker-pro/describe-meat-option', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: cleanLabel }),
      });
      if (res.ok) {
        const data = (await res.json()) as { costNote?: string };
        const refinedNote = String(data?.costNote || '').trim();
        if (refinedNote) {
          setCustomMeatOptions((prev) => {
            const updated = prev.map((item) =>
              item.meatId === meatId ? { ...item, costNote: refinedNote } : item
            );
            setMeatPreferences((prevPrefs) => {
              const updatedPrefs = prevPrefs.map((p) =>
                p.meatId === meatId ? { ...p, costNote: refinedNote } : p
              );
              persistProWorkspace(
                stage1Interpretation,
                generatedPlan,
                storeComparison,
                weeklyBudgetInput,
                updated,
                updatedPrefs
              );
              return updatedPrefs;
            });
            return updated;
          });
        }
      }
    } catch {
      // Keep heuristic description on offline/timeout
    } finally {
      setIsAddingCustomMeat(false);
    }
  };

  const handleRemoveCustomMeatOption = (meatId: string) => {
    const nextCustom = customMeatOptions.filter((c) => c.meatId !== meatId);
    let nextPrefs = meatPreferences.filter((p) => p.meatId !== meatId);
    if (nextPrefs.length === 0) {
      nextPrefs = [
        { meatId: 'chicken_breast', label: 'Chicken Breast Fillets', level: 'primary' },
      ];
    }
    setCustomMeatOptions(nextCustom);
    setMeatPreferences(nextPrefs);
    persistProWorkspace(
      stage1Interpretation,
      generatedPlan,
      storeComparison,
      weeklyBudgetInput,
      nextCustom,
      nextPrefs
    );
  };

  // Fetch hashed IP fingerprint from backend so previously granted location is reused without re-prompting on the same IP
  const fetchCurrentClientIpHash = async (): Promise<string | null> => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const res = await fetch('/api/meal-tracker-pro/client-ip-fingerprint', {
          signal: controller.signal,
        });
        if (!res.ok) return null;
        const json = (await res.json()) as { ipHash?: string };
        return typeof json?.ipHash === 'string' && json.ipHash.trim() ? json.ipHash.trim() : null;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return null;
    }
  };

  // Resolve coordinates or city/postcode query to regional supermarkets, currency & produce assumptions
  const resolvePlannerLocationOnServer = async (params: {
    latitude?: number;
    longitude?: number;
    locationQuery?: string;
    countryCodeHint?: string;
    permissionState: PlannerLocationContext['permissionState'];
    sourceMode: PlannerLocationContext['sourceMode'];
    fallbackIpHash?: string | null;
  }): Promise<PlannerLocationContext | null> => {
    try {
      const res = await fetch('/api/meal-tracker-pro/resolve-location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: params.latitude,
          longitude: params.longitude,
          locationQuery: params.locationQuery,
          countryCodeHint: params.countryCodeHint,
        }),
      });
      if (!res.ok) return null;
      const payload = (await res.json()) as {
        location?: {
          locationQuery: string;
          displayLabel: string;
          city: string;
          region: string;
          countryCode: string;
          countryName: string;
          currencyCode: string;
          currencySymbol: string;
          fxPerGbp: number;
          latitude?: number;
          longitude?: number;
          supermarkets?: Array<{ storeName: string }>;
        };
        ipHash?: string;
      };
      const loc = payload?.location;
      if (!loc) return null;

      const resolvedCtx: PlannerLocationContext = {
        permissionState: params.permissionState,
        sourceMode: params.sourceMode,
        latitude: loc.latitude ?? params.latitude,
        longitude: loc.longitude ?? params.longitude,
        locationQuery: loc.locationQuery || params.locationQuery || loc.displayLabel,
        displayLabel: loc.displayLabel,
        city: loc.city,
        region: loc.region,
        countryCode: loc.countryCode,
        countryName: loc.countryName,
        currencyCode: loc.currencyCode,
        currencySymbol: loc.currencySymbol,
        fxPerGbp: loc.fxPerGbp,
        typicalSupermarkets: Array.isArray(loc.supermarkets)
          ? loc.supermarkets.map((s) => s.storeName)
          : undefined,
        savedIpHash: payload?.ipHash || params.fallbackIpHash || undefined,
        savedAtIso: new Date().toISOString(),
      };

      setPlannerLocation(resolvedCtx);
      setLocalAreaQuery(resolvedCtx.locationQuery || resolvedCtx.displayLabel);
      writeSavedPlannerLocationToStorage(resolvedCtx);
      return resolvedCtx;
    } catch {
      return null;
    }
  };

  const promptLocationConsentForSupermarkets = (): Promise<'allow' | 'skip' | 'cancel'> => {
    return new Promise((resolve) => {
      locationConsentResolverRef.current = resolve;
      setIsLocationConsentModalOpen(true);
    });
  };

  const handleResolveLocationConsent = (choice: 'allow' | 'skip' | 'cancel') => {
    setIsLocationConsentModalOpen(false);
    const resolver = locationConsentResolverRef.current;
    locationConsentResolverRef.current = null;
    if (resolver) {
      resolver(choice);
    }
  };

  // ONLY invoked when user clicks "Generate 14 Day Meal Planner":
  // Reuses previously saved location silently if user is still on the same IP / believed same location.
  // Otherwise explains that temporary geographical location access is needed to Find Local Supermarket Costs
  // and Stock Availability only, then requests browser geolocation if the user allows it.
  const ensureScheduleLocationOnGenerate = async (): Promise<{
    location: PlannerLocationContext;
    cancelled: boolean;
  }> => {
    const storedLoc = readSavedPlannerLocationFromStorage();
    const candidateLoc =
      plannerLocation.permissionState === 'granted' || plannerLocation.permissionState === 'manual'
        ? plannerLocation
        : storedLoc;

    const currentIpHash = await fetchCurrentClientIpHash();

    // If user previously shared or set their location AND is on the same IP (or IP check unavailable / manual area set),
    // skip asking for permission again and reuse their previous location directly.
    if (candidateLoc) {
      const sameIp = Boolean(
        candidateLoc.savedIpHash && currentIpHash && candidateLoc.savedIpHash === currentIpHash
      );
      const assumedSameLocation =
        sameIp ||
        !currentIpHash ||
        (candidateLoc.sourceMode === 'manual' && Boolean(candidateLoc.locationQuery.trim()));

      if (assumedSameLocation) {
        const refreshed: PlannerLocationContext =
          !candidateLoc.savedIpHash && currentIpHash
            ? { ...candidateLoc, savedIpHash: currentIpHash }
            : candidateLoc;
        setPlannerLocation(refreshed);
        if (refreshed.locationQuery || refreshed.displayLabel) {
          setLocalAreaQuery(refreshed.locationQuery || refreshed.displayLabel);
        }
        writeSavedPlannerLocationToStorage(refreshed);
        return { location: refreshed, cancelled: false };
      }
    }

    // First-time generation or IP address changed -> explain why temporary location access is needed first
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return { location: candidateLoc || DEFAULT_PLANNER_LOCATION, cancelled: false };
    }

    const consentChoice = await promptLocationConsentForSupermarkets();
    if (consentChoice === 'cancel') {
      return { location: candidateLoc || DEFAULT_PLANNER_LOCATION, cancelled: true };
    }
    if (consentChoice === 'skip') {
      return { location: candidateLoc || DEFAULT_PLANNER_LOCATION, cancelled: false };
    }

    setIsResolvingLocation(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 8500,
          maximumAge: 600000,
        });
      });

      const resolved = await resolvePlannerLocationOnServer({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        permissionState: 'granted',
        sourceMode: 'geolocation',
        fallbackIpHash: currentIpHash,
      });
      if (resolved) {
        return { location: resolved, cancelled: false };
      }
      return { location: candidateLoc || DEFAULT_PLANNER_LOCATION, cancelled: false };
    } catch (err) {
      const geoErr = err as GeolocationPositionError | undefined;
      if (candidateLoc) {
        const retained: PlannerLocationContext = {
          ...candidateLoc,
          savedIpHash: currentIpHash || candidateLoc.savedIpHash,
        };
        setPlannerLocation(retained);
        writeSavedPlannerLocationToStorage(retained);
        return { location: retained, cancelled: false };
      }
      const fallbackLoc: PlannerLocationContext = {
        ...DEFAULT_PLANNER_LOCATION,
        permissionState: geoErr?.code === 1 ? 'denied' : 'prompt',
      };
      setPlannerLocation(fallbackLoc);
      return { location: fallbackLoc, cancelled: false };
    } finally {
      setIsResolvingLocation(false);
    }
  };

  // Shared helper: Fetch local supermarket prices & stocked produce assumptions for a generated plan
  const fetchLocalStoresForPlan = async (
    plan: ProGeneratedMealPlan,
    locCtx: PlannerLocationContext,
    tierOverride?: MeatQualityTier,
    areaQueryOverride?: string,
    openStoresTab = false,
    options?: {
      fastRecalc?: boolean;
      weeklyBudgetGbp?: number;
    }
  ): Promise<LocalStoreSearchResponse | null> => {
    const reqSeq = ++storesRecalcSeqRef.current;
    const activeTier = tierOverride || plan.meatQualityTier || meatQualityTier;
    const effectiveQuery =
      (areaQueryOverride !== undefined ? areaQueryOverride : localAreaQuery).trim() ||
      locCtx.locationQuery ||
      locCtx.displayLabel ||
      'Rushden NN10';
    const useCoords =
      !areaQueryOverride &&
      typeof locCtx.latitude === 'number' &&
      typeof locCtx.longitude === 'number';

    setIsSearchingStores(true);
    if (openStoresTab) {
      setActiveWorkspaceTab('stores');
    }
    try {
      const response = await fetch('/api/meal-tracker-pro/search-local-stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationQuery: effectiveQuery,
          latitude: useCoords ? locCtx.latitude : undefined,
          longitude: useCoords ? locCtx.longitude : undefined,
          meatQualityTier: activeTier,
          dietaryType,
          weeklyBudgetGbp: options?.weeklyBudgetGbp ?? plan.weeklyBudgetGbp,
          skipLiveSearch: Boolean(options?.fastRecalc),
          shoppingList: plan.shoppingList,
        }),
      });
      if (!response.ok) return null;
      const data = (await response.json()) as LocalStoreSearchResponse;
      if (reqSeq !== storesRecalcSeqRef.current) {
        return null;
      }
      setStoreComparison(data);
      setSelectedStoreForList((prev) =>
        prev && data.stores.some((s) => s.storeName === prev) ? prev : null
      );

      // Sync Your Weekly Budget to exact cheapest local supermarket minimum unless user set a custom override
      let syncedPlan = plan;
      const cheapestStore = data.stores[0];
      if (cheapestStore && Number.isFinite(cheapestStore.fourteenDayBasketGbp)) {
        const exactMin14 = Math.round(cheapestStore.fourteenDayBasketGbp * 100) / 100;
        const exactMinWeekly = Math.round((exactMin14 / 2) * 100) / 100;
        if (!isCustomBudgetOverrideRef.current) {
          syncedPlan = {
            ...plan,
            weeklyBudgetGbp: exactMinWeekly,
            fourteenDayBudgetGbp: exactMin14,
            cheapestSupermarketName: cheapestStore.storeName,
            cheapestSupermarketWeeklyCostGbp: exactMinWeekly,
            cheapestSupermarket14DayCostGbp: exactMin14,
            cheapestSupermarketWeek1CostGbp: cheapestStore.week1BasketGbp,
            withinBudget: true,
          };
          setGeneratedPlan(syncedPlan);
          setWeeklyBudgetInput(exactMinWeekly.toFixed(2));
        } else {
          syncedPlan = {
            ...plan,
            cheapestSupermarketName: cheapestStore.storeName,
            cheapestSupermarketWeeklyCostGbp: exactMinWeekly,
            cheapestSupermarket14DayCostGbp: exactMin14,
            cheapestSupermarketWeek1CostGbp: cheapestStore.week1BasketGbp,
          };
          setGeneratedPlan(syncedPlan);
        }
      }

      persistProWorkspace(
        stage1Interpretation,
        syncedPlan,
        data,
        String(syncedPlan.weeklyBudgetGbp),
        undefined,
        undefined,
        activeTier,
        locCtx
      );
      if (openStoresTab) {
        const sym = data.currencySymbol || syncedPlan.currencySymbol || activeCurrencySymbol;
        setStatusBanner({
          tone: 'emerald',
          message: `Compared ${syncedPlan.shoppingList.length} ingredients across local supermarkets near ${data.locationLabel} — ${data.cheapestSingleStore} is cheapest at ${formatPlanMoney(data.cheapestSingleStoreWeekGbp, sym)} in Week 1.`,
        });
      }
      return data;
    } catch {
      if (openStoresTab && reqSeq === storesRecalcSeqRef.current) {
        setStatusBanner({
          tone: 'amber',
          message: 'Could not complete local supermarket price lookup — please retry.',
        });
      }
      return null;
    } finally {
      if (reqSeq === storesRecalcSeqRef.current) {
        setIsSearchingStores(false);
      }
    }
  };

  // Shared helper: Recalculate Budgeted 14-Day Plan, Recipes, Shopping List & Cheapest Local Supermarkets
  const runGenerateBudgeted14DayPlan = async (
    weeklyBudgetToUse: number,
    interpretationOverride?: ProStage1Interpretation | null,
    scrollTargetId = 'pro-results-workbench',
    options?: {
      locationOverride?: PlannerLocationContext;
      meatQualityOverride?: MeatQualityTier;
      autoLoadLocalStores?: boolean;
      isBudgetRecalculation?: boolean;
      preserveActiveTab?: boolean;
      scrollOnComplete?: boolean;
      fastStoreRecalc?: boolean;
      useCheapestMinimumBudget?: boolean;
    }
  ) => {
    const isBudgetRecalculation = Boolean(options?.isBudgetRecalculation);
    const useCheapestMinimumBudget = options?.useCheapestMinimumBudget !== false;
    if (isPlannerLockedForAccess) {
      setStatusBanner({
        tone: 'amber',
        message: isAccessRequestPendingApproval
          ? 'Your 7-Day Free Access request is pending approval. Once granted, you unlock 7 days of unlimited access to both the AI Meal Scanner and the AI Meal Planner.'
          : 'Please request 7-Day Free Access to unlock both the AI Meal Scanner and the AI Meal Planner.',
      });
      return;
    }
    if (!isBudgetRecalculation && isPlannerFairUsageBlocked && fairUsage) {
      setStatusBanner({
        tone: 'amber',
        message: fairUsage.mealPlanner.blockedMessage,
      });
      return;
    }
    const reqSeq = ++planRecalcSeqRef.current;
    const effectiveLoc = options?.locationOverride || plannerLocation;
    const effectiveTier = options?.meatQualityOverride || meatQualityTier;
    const fx = effectiveLoc.fxPerGbp || activeFxPerGbp || 1;
    const minBudgetLocal = Math.max(15, Math.round(15 * fx));
    const parsedWeekly = Math.max(minBudgetLocal, Number(weeklyBudgetToUse) || Math.round(48 * fx));
    const activeInterpretation =
      interpretationOverride !== undefined ? interpretationOverride : stage1Interpretation;
    const questionnairePayload: ProQuestionnaireInput = {
      ...currentQuestionnaire,
      meatQualityTier: effectiveTier,
      plannerLocation: effectiveLoc,
    };

    setIsGeneratingPlan(true);
    try {
      const response = await fetch('/api/meal-tracker-pro/generate-plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-jsc-user-key': quotaUserKey,
          'x-jsc-user-tier': effectiveQuotaTier,
        },
        body: JSON.stringify({
          questionnaire: questionnairePayload,
          weeklyBudgetGbp: parsedWeekly,
          variationSeed: Date.now() % 10000,
          isBudgetRecalculation,
          useCheapestMinimumBudget,
          quotaUserKey,
          userTier: effectiveQuotaTier,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as ProGeneratedMealPlan & {
        fairUsage?: FairUsageSnapshot;
        error?: string;
        errorCode?: string;
      };
      if (reqSeq !== planRecalcSeqRef.current) {
        return undefined;
      }
      if (payload?.fairUsage) {
        setFairUsage(payload.fairUsage);
      }
      if (response.status === 429 && payload?.errorCode === 'FAIR_USAGE_LIMIT_REACHED') {
        setStatusBanner({
          tone: 'amber',
          message:
            payload?.error ||
            'You have used your complimentary visitor previews. Register to unlock unlimited AI Meal Planner access during your 7-Day Free Access period.',
        });
        return;
      }
      if (!response.ok) {
        throw new Error(payload?.error || `Server returned ${response.status}`);
      }
      const plan = ensureHerbsAndSpicesInPlan(payload);
      const effectivePlanWeekly = useCheapestMinimumBudget
        ? plan.cheapestSupermarketWeeklyCostGbp || plan.weeklyBudgetGbp
        : parsedWeekly;
      if (useCheapestMinimumBudget) {
        setIsCustomBudgetOverride(false);
        isCustomBudgetOverrideRef.current = false;
        setWeeklyBudgetInput(effectivePlanWeekly.toFixed(2));
      }
      setGeneratedPlan(plan);
      if (!isBudgetRecalculation) {
        setStoreComparison(null);
        setSelectedStoreForList(null);
      }
      if (!options?.preserveActiveTab) {
        setActiveWorkspaceTab('planner');
      }
      persistProWorkspace(
        activeInterpretation,
        plan,
        isBudgetRecalculation ? storeComparison : null,
        useCheapestMinimumBudget ? effectivePlanWeekly.toFixed(2) : String(parsedWeekly),
        undefined,
        undefined,
        effectiveTier,
        effectiveLoc
      );
      markUserRanAiMealPlanner(currentUserId);
      const visitorUsageResult = isBudgetRecalculation ? null : consumeFreeVisitorPlannerTest();
      const updatedPlannerUsage = payload?.fairUsage?.mealPlanner;
      const planSym = plan.currencySymbol || effectiveLoc.currencySymbol || '£';
      const areaNote = plan.locationLabel ? ` tailored to ${plan.locationLabel}` : '';
      const cutLabel =
        dietaryType === 'meat_eater'
          ? ` · ${MEAT_QUALITY_TIERS.find((t) => t.id === effectiveTier)?.shortLabel || 'Everyday Value'}`
          : '';
      const cheapestStoreNote = plan.cheapestSupermarketName
        ? ` (${plan.cheapestSupermarketName} minimum)`
        : '';
      const baseSuccess = isBudgetRecalculation
        ? useCheapestMinimumBudget
          ? `Set Weekly Budget to ${formatPlanMoney(effectivePlanWeekly, planSym)}/wk${cheapestStoreNote}${cutLabel} and updated Shopping List & Cheapest Local Supermarkets${areaNote}.`
          : `Updated target budget to ${formatPlanMoney(parsedWeekly, planSym)}/wk${cutLabel} — see the 14-day meal planner adjustments below vs ${plan.cheapestSupermarketName || 'cheapest supermarket'} (${formatPlanMoney(plan.cheapestSupermarketWeeklyCostGbp || effectivePlanWeekly, planSym)}/wk).`
        : `Generated 14-Day Meal Plan${areaNote} & ${plan.shoppingList.length}-item Shopping List — minimum weekly cost at ${plan.cheapestSupermarketName || 'cheapest supermarket'} is ${formatPlanMoney(effectivePlanWeekly, planSym)}/week (${formatDateDdMmYyyy(plan.generatedAtIso)})!`;
      setStatusBanner({
        tone:
          visitorUsageResult && isUnregisteredVisitorMode
            ? visitorUsageResult.remainingNow === 0
              ? 'amber'
              : 'emerald'
            : !isBudgetRecalculation &&
                !hasPrivilegedUnlimitedAccess &&
                updatedPlannerUsage?.reminderActive
              ? 'amber'
              : 'emerald',
        message:
          visitorUsageResult && isUnregisteredVisitorMode
            ? `${baseSuccess} — Unique Visitor Trial: ${visitorUsageResult.usedNow} of ${effectiveMaxFreePlannerTests} free tries used (${visitorUsageResult.remainingNow} remaining).`
            : !isBudgetRecalculation &&
                !hasPrivilegedUnlimitedAccess &&
                updatedPlannerUsage?.policyNotice
              ? `${baseSuccess} — ${updatedPlannerUsage.policyNotice}`
              : baseSuccess,
      });

      // Automatically refresh local supermarket comparison for the updated scheduled meals & shopping list
      if (options?.autoLoadLocalStores !== false) {
        void fetchLocalStoresForPlan(plan, effectiveLoc, effectiveTier, undefined, false, {
          fastRecalc: options?.fastStoreRecalc ?? isBudgetRecalculation,
          weeklyBudgetGbp: parsedWeekly,
        });
      }

      if (options?.scrollOnComplete !== false) {
        setTimeout(() => {
          document
            .getElementById(scrollTargetId)
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
      }
      return plan;
    } catch {
      if (reqSeq === planRecalcSeqRef.current) {
        setStatusBanner({
          tone: 'amber',
          message: 'Unable to build your 14-day meal plan right now — please retry.',
        });
      }
      return null;
    } finally {
      if (reqSeq === planRecalcSeqRef.current) {
        setIsGeneratingPlan(false);
      }
    }
  };

  // Stage 1 + Auto Stage 2: Press "Generate 14 Day Meal Planner" -> Resolve location on-demand (reusing prior location if same IP),
  // interpret profile AND automatically recalculate Budgeted 14-Day Plan, Shopping List & Local Supermarket Prices
  const handleStage1InterpretQuestionnaire = async () => {
    if (isPlannerLockedForAccess) {
      setStatusBanner({
        tone: 'amber',
        message: isAccessRequestPendingApproval
          ? 'Your 7-Day Free Access request is pending approval before generating AI Meal Plans.'
          : 'Please request 7-Day Free Access to unlock both the AI Meal Scanner and the AI Meal Planner.',
      });
      return;
    }
    if (isPlannerFairUsageBlocked && fairUsage) {
      setStatusBanner({
        tone: 'amber',
        message: fairUsage.mealPlanner.blockedMessage,
      });
      return;
    }
    setStatusBanner(null);
    try {
      // Request temporary browser location ONLY now (on clicking Generate 14 Day Meal Planner),
      // explaining it is needed to Find Local Supermarket Costs and Stock Availability only,
      // and skipping the prompt if a previous location is saved for the same IP / believed same location.
      const locResult = await ensureScheduleLocationOnGenerate();
      if (locResult.cancelled) {
        return;
      }
      setIsInterpreting(true);
      const activeLoc = locResult.location;
      const questionnaireWithLoc: ProQuestionnaireInput = {
        ...currentQuestionnaire,
        plannerLocation: activeLoc,
      };

      const response = await fetch('/api/meal-tracker-pro/interpret-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-jsc-user-key': quotaUserKey,
          'x-jsc-user-tier': effectiveQuotaTier,
        },
        body: JSON.stringify({
          ...questionnaireWithLoc,
          quotaUserKey,
          userTier: effectiveQuotaTier,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as ProStage1Interpretation & {
        fairUsage?: FairUsageSnapshot;
        error?: string;
        errorCode?: string;
      };
      if (data?.fairUsage) {
        setFairUsage(data.fairUsage);
      }
      if (response.status === 429 && data?.errorCode === 'FAIR_USAGE_LIMIT_REACHED') {
        setStatusBanner({
          tone: 'amber',
          message:
            data?.error ||
            'You have used your complimentary visitor previews. Register to unlock unlimited AI Meal Planner access during your 7-Day Free Access period.',
        });
        return;
      }
      if (!response.ok) {
        setStatusBanner({
          tone: 'amber',
          message: data?.error || `Could not interpret profile (HTTP ${response.status}).`,
        });
        return;
      }
      const mappedProGoal = mapProFitnessGoalToPrimaryGoalType(
        currentQuestionnaire.fitnessGoal
      );
      const mappedProGoalLabel = getWorkoutGoalOptionByType(mappedProGoal).label;
      setStage1Interpretation(data);
      markUserQuestionnaireCompleted(currentUserId, 'meal_tracker_pro_questionnaire', {
        workoutGoalType: mappedProGoal,
        workoutGoalLabel: mappedProGoalLabel,
      });
      setQuestionnaireCompleted(true);

      if (data?.dailyTargets) {
        syncUnifiedDailyMacroTargets({
          caloriesKcal: data.dailyTargets.caloriesKcal,
          proteinGrams: data.dailyTargets.proteinGrams,
          carbsGrams: data.dailyTargets.carbsGrams,
          fatGrams: data.dailyTargets.fatGrams,
          fibreMinGrams: data.dailyTargets.fibreGrams,
          selectedWorkoutGoal: mappedProGoal,
          selectedWorkoutGoalLabel: mappedProGoalLabel,
          userConfigured: true,
          source: 'meal_tracker_pro',
        });
      }

      const fx = data.fxPerGbp || activeLoc.fxPerGbp || 1;
      const minBudgetLocal = Math.max(15, Math.round(22 * fx));
      const recommendedBudget = Math.max(
        minBudgetLocal,
        Number(data.recommendedWeeklyBudgetGbp) || Math.round(48 * fx)
      );
      const currencyChanged =
        Boolean(generatedPlan?.currencyCode) &&
        Boolean(data.currencyCode) &&
        generatedPlan?.currencyCode !== data.currencyCode;
      const effectiveBudget =
        generatedPlan && !currencyChanged
          ? Math.max(minBudgetLocal, Number(weeklyBudgetInput) || recommendedBudget)
          : recommendedBudget;
      const budgetStr = String(effectiveBudget);
      setWeeklyBudgetInput(budgetStr);

      setIsCustomBudgetOverride(false);
      isCustomBudgetOverrideRef.current = false;
      await runGenerateBudgeted14DayPlan(effectiveBudget, data, 'pro-results-workbench', {
        locationOverride: activeLoc,
        meatQualityOverride: meatQualityTier,
        autoLoadLocalStores: true,
        useCheapestMinimumBudget: true,
      });
    } catch {
      setStatusBanner({
        tone: 'amber',
        message: 'Could not reach the nutrition server — please try pressing Generate again.',
      });
    } finally {
      setIsInterpreting(false);
    }
  };

  // Confirmed Reset Meal Planner & Food Preferences
  const handleConfirmResetMealPlanner = () => {
    const defaultGoal = mapClientGoalToProGoal(clientGoal);
    const defaultWeight = 78;
    const defaultTraining = 3;
    const unified = readUnifiedDailyMacroTargets(currentUserId);

    setDietaryType('meat_eater');
    setAllergies([]);
    setAvoidedFoodGroups([]);
    setCustomExclusionsText('');
    autoExcludedMeatIdsRef.current.clear();
    setCuisinePreferences(DEFAULT_PRO_CUISINE_PREFERENCES);
    setMeatPreferences(DEFAULT_PRO_MEAT_PREFERENCES);
    setMeatQualityTier('standard');
    setCustomMeatOptions([]);
    setNewMeatOptionName('');
    setHouseholdAdults(1);
    setWeeklyBudgetInput('48');
    setIsCustomBudgetOverride(false);
    isCustomBudgetOverrideRef.current = false;

    if (unified.caloriesAssumed && unified.caloriesKcal > 0) {
      const clampedKcal = Math.min(5500, Math.max(1100, Math.round(unified.caloriesKcal)));
      setIsCustomCalorieOverride(true);
      setTargetCalorieInput(String(clampedKcal));
    } else {
      const recKcal = calculateRecommendedCaloriesKcal(defaultGoal, defaultWeight, defaultTraining);
      setFitnessGoal(defaultGoal);
      setBodyWeightKg(defaultWeight);
      setTrainingDaysPerWeek(defaultTraining);
      setIsCustomCalorieOverride(false);
      setTargetCalorieInput(String(recKcal));
    }

    setStage1Interpretation(null);
    setGeneratedPlan(null);
    setStoreComparison(null);
    setSelectedStoreForList(null);
    setCheckedShopIds({});
    setSelectedDayAndSlot(null);
    setIsQuestionnaireCollapsed(false);
    setIsResetPlannerModalOpen(false);

    try {
      localStorage.removeItem(`${STORAGE_KEY_PRO_STATE}_${storageSuffix}`);
      localStorage.removeItem(`${STORAGE_KEY_PRO_SHOP_CHECKED}_${storageSuffix}`);
    } catch {
      // ignore storage errors
    }

    setStatusBanner({
      tone: 'blue',
      message:
        'Your food preferences, dietary exclusions, meat cut quality, custom meat/fish options, and 14-day meal plan have been reset to defaults.',
    });
  };

  // Map suggested weekly budget tier <-> Meat Cut Quality deterministically
  const mapBudgetTierIdToMeatQuality = (
    tierId: 'saver' | 'balanced' | 'premium'
  ): MeatQualityTier => {
    if (tierId === 'premium') return 'premium_artisan';
    if (tierId === 'balanced') return 'butcher_choice';
    return 'standard';
  };

  const inferMeatQualityTierForBudget = (
    budgetNum: number,
    tiers?: ProBudgetTierSuggestion[]
  ): MeatQualityTier => {
    const activeTiers = tiers || stage1Interpretation?.suggestedBudgetTiers;
    const saver = activeTiers?.find((t) => t.id === 'saver')?.weeklyGbp;
    const balanced = activeTiers?.find((t) => t.id === 'balanced')?.weeklyGbp;
    const premium = activeTiers?.find((t) => t.id === 'premium')?.weeklyGbp;

    const fx = activeFxPerGbp || 1;
    const adults = Math.max(1, householdAdults);
    const saverRef = saver ?? Math.round(36 * adults * fx);
    const balancedRef = balanced ?? Math.round(52 * adults * fx);
    const premiumRef = premium ?? Math.round(72 * adults * fx);

    const lowerMid = (saverRef + balancedRef) / 2;
    const upperMid = (balancedRef + premiumRef) / 2;

    if (budgetNum < lowerMid) return 'standard';
    if (budgetNum < upperMid) return 'butcher_choice';
    return 'premium_artisan';
  };

  // Dynamic Tier Click: Smart Value Saver / Balanced Variety / Prime Cuts & Extra Variety
  // Updates Meat Cut Quality + 14-Day Plan + Shopping List + Cheapest Local Supermarkets,
  // and sets Your Weekly Budget to the exact minimum weekly cost from the cheapest supermarket!
  const handleSelectSuggestedBudgetTier = async (tier: ProBudgetTierSuggestion) => {
    if (budgetInputDebounceRef.current) {
      clearTimeout(budgetInputDebounceRef.current);
      budgetInputDebounceRef.current = null;
    }
    const nextMeatTier: MeatQualityTier =
      dietaryType === 'meat_eater'
        ? tier.recommendedMeatQualityTier || mapBudgetTierIdToMeatQuality(tier.id)
        : meatQualityTier;

    setIsCustomBudgetOverride(false);
    isCustomBudgetOverrideRef.current = false;
    setWeeklyBudgetInput(String(tier.weeklyGbp));
    if (dietaryType === 'meat_eater') {
      setMeatQualityTier(nextMeatTier);
    }

    await runGenerateBudgeted14DayPlan(
      tier.weeklyGbp,
      stage1Interpretation,
      'pro-results-workbench',
      {
        locationOverride: plannerLocation,
        meatQualityOverride: nextMeatTier,
        autoLoadLocalStores: true,
        isBudgetRecalculation: Boolean(generatedPlan),
        preserveActiveTab: true,
        scrollOnComplete: false,
        fastStoreRecalc: true,
        useCheapestMinimumBudget: true,
      }
    );
  };

  // Reset custom weekly budget back to the exact minimum cost from the cheapest local supermarket
  const handleResetToCheapestSupermarketBudget = async () => {
    if (budgetInputDebounceRef.current) {
      clearTimeout(budgetInputDebounceRef.current);
      budgetInputDebounceRef.current = null;
    }
    setIsCustomBudgetOverride(false);
    isCustomBudgetOverrideRef.current = false;
    const minWeekly = cheapestSupermarketMinimum.weeklyCost;
    if (minWeekly > 0) {
      setWeeklyBudgetInput(minWeekly.toFixed(2));
      if (generatedPlan) {
        setGeneratedPlan({
          ...generatedPlan,
          weeklyBudgetGbp: minWeekly,
          fourteenDayBudgetGbp: Math.round(minWeekly * 2 * 100) / 100,
          withinBudget: true,
          isCustomBudgetOverride: false,
        });
      }
    }
  };

  // Dynamic Custom Budget Input: keeps user's custom target budget, updates Meat Cut Quality if crossing tiers,
  // recalculates Shopping List & Cheapest Supermarkets, and displays concrete 14-day meal planner adjustments!
  const handleWeeklyBudgetInputChange = (rawValue: string) => {
    setWeeklyBudgetInput(rawValue);
    setIsCustomBudgetOverride(true);
    isCustomBudgetOverrideRef.current = true;
    if (budgetInputDebounceRef.current) {
      clearTimeout(budgetInputDebounceRef.current);
      budgetInputDebounceRef.current = null;
    }

    const parsed = Number(rawValue);
    const minBudgetLocal = Math.max(15, Math.round(15 * activeFxPerGbp));
    if (!Number.isFinite(parsed) || parsed < minBudgetLocal) {
      return;
    }

    const nextMeatTier: MeatQualityTier =
      dietaryType === 'meat_eater' ? inferMeatQualityTierForBudget(parsed) : meatQualityTier;
    if (dietaryType === 'meat_eater') {
      setMeatQualityTier(nextMeatTier);
    }

    if (generatedPlan || stage1Interpretation) {
      budgetInputDebounceRef.current = setTimeout(() => {
        budgetInputDebounceRef.current = null;
        void runGenerateBudgeted14DayPlan(
          parsed,
          stage1Interpretation,
          'pro-results-workbench',
          {
            locationOverride: plannerLocation,
            meatQualityOverride: nextMeatTier,
            autoLoadLocalStores: true,
            isBudgetRecalculation: Boolean(generatedPlan),
            preserveActiveTab: true,
            scrollOnComplete: false,
            fastStoreRecalc: true,
            useCheapestMinimumBudget: false,
          }
        );
      }, 420);
    }
  };

  // Stage 2: Confirm / Update Weekly Budget -> Recalculate budgeted 14-day meal plan, recipes, shopping list & cheapest supermarkets
  const handleStage2GenerateBudgetedPlan = async () => {
    if (budgetInputDebounceRef.current) {
      clearTimeout(budgetInputDebounceRef.current);
      budgetInputDebounceRef.current = null;
    }
    setStatusBanner(null);
    const minBudgetLocal = Math.max(15, Math.round(15 * activeFxPerGbp));
    const parsedWeekly = Math.max(
      minBudgetLocal,
      Number(weeklyBudgetInput) || Math.round(48 * activeFxPerGbp)
    );
    const syncedMeatTier: MeatQualityTier =
      dietaryType === 'meat_eater' ? inferMeatQualityTierForBudget(parsedWeekly) : meatQualityTier;
    if (dietaryType === 'meat_eater') {
      setMeatQualityTier(syncedMeatTier);
    }
    await runGenerateBudgeted14DayPlan(parsedWeekly, stage1Interpretation, 'pro-results-workbench', {
      locationOverride: plannerLocation,
      meatQualityOverride: syncedMeatTier,
      autoLoadLocalStores: true,
      isBudgetRecalculation: Boolean(generatedPlan),
      preserveActiveTab: true,
      scrollOnComplete: true,
      fastStoreRecalc: true,
      useCheapestMinimumBudget: !isCustomBudgetOverrideRef.current,
    });
  };

  // Quick Meat Cut Quality Switch inside Results Workbench / Cheapest Local Stores
  // Recalculates plan & shopping list for that cut quality and snaps Your Weekly Budget to the cheapest supermarket minimum
  const handleChangeMeatQualityInResults = async (nextTier: MeatQualityTier) => {
    if (budgetInputDebounceRef.current) {
      clearTimeout(budgetInputDebounceRef.current);
      budgetInputDebounceRef.current = null;
    }
    setMeatQualityTier(nextTier);
    setIsCustomBudgetOverride(false);
    isCustomBudgetOverrideRef.current = false;
    if (!generatedPlan) return;

    const matchingSuggestedTier = stage1Interpretation?.suggestedBudgetTiers?.find(
      (t) =>
        (t.recommendedMeatQualityTier || mapBudgetTierIdToMeatQuality(t.id)) === nextTier
    );
    const hintBudget =
      matchingSuggestedTier?.weeklyGbp ||
      Math.max(15, Number(weeklyBudgetInput) || generatedPlan.weeklyBudgetGbp);

    await runGenerateBudgeted14DayPlan(
      hintBudget,
      stage1Interpretation,
      'pro-results-workbench',
      {
        locationOverride: plannerLocation,
        meatQualityOverride: nextTier,
        autoLoadLocalStores: true,
        isBudgetRecalculation: true,
        preserveActiveTab: true,
        scrollOnComplete: false,
        fastStoreRecalc: true,
        useCheapestMinimumBudget: true,
      }
    );
  };

  // Search Local Cheapest Stores & Ingredient Prices (supports international cities e.g. "Sydney, Australia")
  const handleSearchLocalCheapestStores = async () => {
    if (!generatedPlan) return;
    if (isPlannerLockedForAccess) {
      triggerVisitorUpgradePrompt();
      return;
    }
    const trimmedArea = localAreaQuery.trim();
    let activeLoc = plannerLocation;

    if (
      trimmedArea &&
      trimmedArea.toLowerCase() !== (plannerLocation.locationQuery || '').trim().toLowerCase() &&
      trimmedArea.toLowerCase() !== (plannerLocation.displayLabel || '').trim().toLowerCase()
    ) {
      setIsSearchingStores(true);
      const resolved = await resolvePlannerLocationOnServer({
        locationQuery: trimmedArea,
        permissionState: 'manual',
        sourceMode: 'manual',
      });
      if (resolved) {
        activeLoc = resolved;
        // If country/currency changed (e.g. UK -> Sydney, Australia), also relocalise the 14-day meal plan & produce!
        if (
          generatedPlan.countryCode &&
          resolved.countryCode &&
          generatedPlan.countryCode !== resolved.countryCode
        ) {
          const prevFx = generatedPlan.fxPerGbp || 1;
          const nextFx = resolved.fxPerGbp || 1;
          const scaledBudget = Math.max(
            Math.round(22 * nextFx),
            Math.round((generatedPlan.weeklyBudgetGbp / prevFx) * nextFx)
          );
          setWeeklyBudgetInput(String(scaledBudget));
          const rebuiltPlan = await runGenerateBudgeted14DayPlan(
            scaledBudget,
            stage1Interpretation,
            'pro-results-workbench',
            {
              locationOverride: resolved,
              meatQualityOverride: meatQualityTier,
              autoLoadLocalStores: false,
            }
          );
          if (rebuiltPlan) {
            await fetchLocalStoresForPlan(
              rebuiltPlan,
              resolved,
              meatQualityTier,
              resolved.locationQuery || resolved.displayLabel,
              true
            );
          } else {
            setIsSearchingStores(false);
          }
          return;
        }
      }
    }

    await fetchLocalStoresForPlan(
      generatedPlan,
      activeLoc,
      meatQualityTier,
      trimmedArea || undefined,
      true
    );
  };

  const handleDownloadStoreShoppingExcel = async (storeNameOverride?: string | null) => {
    const activePlan = effectivePlanForExport || generatedPlan;
    if (!activePlan || !storeComparison) return;
    setIsExportingXlsx(true);
    try {
      await downloadSupermarketShoppingListXlsx({
        plan: activePlan,
        storeComparison,
        selectedStoreName: storeNameOverride ?? null,
        checkedShopIds,
      });
      setStatusBanner({
        tone: 'emerald',
        message: storeNameOverride
          ? `Downloaded interactive ${storeNameOverride} Shopping List (.xlsx) — tick purchases off in Column A as you shop!`
          : 'Downloaded interactive Supermarket Shopping List (.xlsx) — tick purchases off in Column A as you shop!',
      });
    } catch {
      setStatusBanner({
        tone: 'amber',
        message: 'Could not generate Excel shopping list — please try again.',
      });
    } finally {
      setIsExportingXlsx(false);
    }
  };

  const handleUseBrowserGeolocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatusBanner({
        tone: 'amber',
        message: 'Geolocation is not supported by this browser — enter your city, suburb, or postcode (e.g. Sydney, Australia).',
      });
      return;
    }
    setIsDetectingGeo(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const resolved = await resolvePlannerLocationOnServer({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            permissionState: 'granted',
            sourceMode: 'geolocation',
          });
          if (resolved && generatedPlan) {
            if (
              generatedPlan.countryCode &&
              resolved.countryCode &&
              generatedPlan.countryCode !== resolved.countryCode
            ) {
              const prevFx = generatedPlan.fxPerGbp || 1;
              const nextFx = resolved.fxPerGbp || 1;
              const scaledBudget = Math.max(
                Math.round(22 * nextFx),
                Math.round((generatedPlan.weeklyBudgetGbp / prevFx) * nextFx)
              );
              setWeeklyBudgetInput(String(scaledBudget));
              await runGenerateBudgeted14DayPlan(
                scaledBudget,
                stage1Interpretation,
                'pro-results-workbench',
                {
                  locationOverride: resolved,
                  meatQualityOverride: meatQualityTier,
                  autoLoadLocalStores: true,
                }
              );
            } else {
              await fetchLocalStoresForPlan(generatedPlan, resolved, meatQualityTier, undefined, true);
            }
          }
        } finally {
          setIsDetectingGeo(false);
        }
      },
      () => {
        setIsDetectingGeo(false);
        setStatusBanner({
          tone: 'amber',
          message:
            'Location permission declined — type any city, suburb, or postcode (e.g. Sydney, Australia) to compare local supermarkets.',
        });
      },
      { timeout: 8000 }
    );
  };

  // Toggle Shopping Item Checked
  const handleToggleShopChecked = (itemId: string) => {
    const next = { ...checkedShopIds, [itemId]: !checkedShopIds[itemId] };
    setCheckedShopIds(next);
    try {
      localStorage.setItem(
        `${STORAGE_KEY_PRO_SHOP_CHECKED}_${storageSuffix}`,
        JSON.stringify(next)
      );
    } catch {
      // ignore
    }
  };

  const handleSetHerbsCheckedState = (checkAll: boolean) => {
    if (!generatedPlan) return;
    const next = { ...checkedShopIds };
    generatedPlan.shoppingList.forEach((item) => {
      if (item.category === 'Herbs & Spices') {
        next[item.id] = checkAll;
      }
    });
    setCheckedShopIds(next);
    try {
      localStorage.setItem(
        `${STORAGE_KEY_PRO_SHOP_CHECKED}_${storageSuffix}`,
        JSON.stringify(next)
      );
    } catch {
      // ignore
    }
  };

  // Save / Unsave Recipe
  const isRecipeSaved = (recipe: ProMealRecipe): boolean =>
    savedRecipes.some(
      (r) => r.title.toLowerCase() === recipe.title.toLowerCase() && r.slot === recipe.slot
    );

  const handleToggleSaveRecipe = (recipe: ProMealRecipe) => {
    const exists = isRecipeSaved(recipe);
    let next: SavedProRecipeEntry[];
    if (exists) {
      next = savedRecipes.filter(
        (r) => !(r.title.toLowerCase() === recipe.title.toLowerCase() && r.slot === recipe.slot)
      );
      setStatusBanner({
        tone: 'blue',
        message: `Removed "${recipe.title}" from Saved Pro Recipes.`,
      });
    } else {
      const goalObj = PRO_FITNESS_GOALS.find((g) => g.id === fitnessGoal);
      const entry: SavedProRecipeEntry = {
        ...recipe,
        savedAtIso: new Date().toISOString(),
        sourceGoalLabel: goalObj?.label || 'Custom Plan',
        dietaryType,
        currencySymbol: activeCurrencySymbol,
      };
      next = [entry, ...savedRecipes];
      setStatusBanner({
        tone: 'emerald',
        message: `Saved "${recipe.title}" to your Saved Pro Recipes library!`,
      });
    }
    setSavedRecipes(next);
    try {
      localStorage.setItem(
        `${STORAGE_KEY_SAVED_PRO_RECIPES}_${storageSuffix}`,
        JSON.stringify(next)
      );
    } catch {
      // ignore
    }
  };

  const handleDeleteSavedRecipe = (id: string) => {
    const next = savedRecipes.filter((r) => r.id !== id);
    setSavedRecipes(next);
    try {
      localStorage.setItem(
        `${STORAGE_KEY_SAVED_PRO_RECIPES}_${storageSuffix}`,
        JSON.stringify(next)
      );
    } catch {
      // ignore
    }
  };

  // Open Recipe Modal & Prepare Edit Draft
  const activeModalDay = useMemo(() => {
    if (!generatedPlan || !selectedDayAndSlot) return null;
    return generatedPlan.days.find((d) => d.dayNumber === selectedDayAndSlot.dayNumber) || null;
  }, [generatedPlan, selectedDayAndSlot]);

  const activeModalRecipe = useMemo(() => {
    if (!activeModalDay || !selectedDayAndSlot) return null;
    return activeModalDay.meals[selectedDayAndSlot.slot];
  }, [activeModalDay, selectedDayAndSlot]);

  const getDishPhotoCacheKey = (meal: ProMealRecipe): string => {
    const ingSig = (meal.ingredients || [])
      .map((i) => i.name.trim().toLowerCase())
      .sort()
      .slice(0, 10)
      .join('+');
    return `${meal.title.trim().toLowerCase()}|${meal.cuisineStyle.trim().toLowerCase()}|${meal.primaryProtein.trim().toLowerCase()}|${ingSig}`;
  };

  const persistCachedDishImages = (nextMap: Record<string, string>) => {
    try {
      const entries = Object.entries(nextMap);
      const urlEntries = entries.filter(([, v]) => !v.startsWith('data:'));
      const dataEntries = entries.filter(([, v]) => v.startsWith('data:'));
      // Persist up to 300 compact server image URLs without dropping earlier days' photos
      const bounded = Object.fromEntries([
        ...urlEntries.slice(-300),
        ...dataEntries.slice(-4),
      ]);
      window.localStorage.setItem('collett_pro_gemini_dish_images_v1', JSON.stringify(bounded));
    } catch {
      try {
        const urlOnly = Object.entries(nextMap)
          .filter(([, v]) => !v.startsWith('data:'))
          .slice(-150);
        window.localStorage.setItem(
          'collett_pro_gemini_dish_images_v1',
          JSON.stringify(Object.fromEntries(urlOnly))
        );
      } catch {
        // ignore storage quota errors
      }
    }
  };

  const getDishPhotoForRecipe = (meal: ProMealRecipe): string | null => {
    const key = getDishPhotoCacheKey(meal);
    const cachedUrl = dishImagesByKey[key];
    if (cachedUrl && !brokenDishImageUrls[cachedUrl]) {
      return cachedUrl;
    }
    if (
      meal.dishImageUrl &&
      !meal.dishImageUrl.startsWith('data:image/svg+xml;utf8,') &&
      !brokenDishImageUrls[meal.dishImageUrl]
    ) {
      return meal.dishImageUrl;
    }
    return null;
  };

  const requestDishImageForMeal = async (
    meal: ProMealRecipe,
    options?: { forceRegenerate?: boolean }
  ): Promise<string | null> => {
    const forceRegenerate = Boolean(options?.forceRegenerate);
    const key = getDishPhotoCacheKey(meal);

    if (!forceRegenerate) {
      const existingCached = dishImagesByKeyRef.current[key];
      if (existingCached && !brokenDishImageUrlsRef.current[existingCached]) {
        return existingCached;
      }
      if (
        meal.dishImageUrl &&
        !meal.dishImageUrl.startsWith('data:image/svg+xml;utf8,') &&
        !brokenDishImageUrlsRef.current[meal.dishImageUrl]
      ) {
        return meal.dishImageUrl;
      }
      if (inFlightDishImageKeysRef.current.has(key)) {
        return null;
      }
    }

    inFlightDishImageKeysRef.current.add(key);
    setGeneratingDishImageKeys((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    setFailedDishImageKeys((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

    try {
      const response = await fetch('/api/meal-tracker-pro/generate-dish-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: meal.title,
          slot: meal.slot,
          cuisineStyle: meal.cuisineStyle,
          primaryProtein: meal.primaryProtein,
          forceRegenerate,
          ingredients: (meal.ingredients || []).map((i) => ({
            name: i.name,
            quantityLabel: i.quantityLabel,
            category: i.category,
          })),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        imageUrl?: string | null;
        error?: string;
      };
      if (response.ok && data?.imageUrl) {
        const nextUrl = data.imageUrl;
        setBrokenDishImageUrls((prev) => {
          if (!prev[nextUrl]) return prev;
          const next = { ...prev };
          delete next[nextUrl];
          brokenDishImageUrlsRef.current = next;
          return next;
        });
        setDishImagesByKey((prev) => {
          const next = { ...prev, [key]: nextUrl };
          dishImagesByKeyRef.current = next;
          persistCachedDishImages(next);
          return next;
        });
        return nextUrl;
      }
      setFailedDishImageKeys((prev) => ({ ...prev, [key]: true }));
      return null;
    } catch {
      setFailedDishImageKeys((prev) => ({ ...prev, [key]: true }));
      return null;
    } finally {
      inFlightDishImageKeysRef.current.delete(key);
      setGeneratingDishImageKeys((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleBrokenDishImage = (meal: ProMealRecipe, brokenUrl: string) => {
    const key = getDishPhotoCacheKey(meal);
    setBrokenDishImageUrls((prev) => {
      if (prev[brokenUrl]) return prev;
      const next = { ...prev, [brokenUrl]: true };
      brokenDishImageUrlsRef.current = next;
      return next;
    });
    setDishImagesByKey((prev) => {
      if (prev[key] !== brokenUrl) return prev;
      const next = { ...prev };
      delete next[key];
      dishImagesByKeyRef.current = next;
      persistCachedDishImages(next);
      return next;
    });
    // Self-heal stale/missing cached image files by regenerating cleanly on the server
    if (!inFlightDishImageKeysRef.current.has(key)) {
      void requestDishImageForMeal(meal, { forceRegenerate: true });
    }
  };

  // Automatically generate recipe-based photos for every meal in the 14-day plan,
  // prioritising the currently visible week first with controlled concurrency.
  useEffect(() => {
    if (!generatedPlan || !Array.isArray(generatedPlan.days) || generatedPlan.days.length === 0) {
      return;
    }
    let cancelled = false;
    const orderedDays =
      plannerWeekView === 'week2'
        ? [
            ...generatedPlan.days.filter((d) => d.weekNumber === 2),
            ...generatedPlan.days.filter((d) => d.weekNumber === 1),
          ]
        : [...generatedPlan.days];

    const seenKeys = new Set<string>();
    const queue: ProMealRecipe[] = [];
    for (const day of orderedDays) {
      for (const slot of ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const) {
        const meal = day.meals[slot];
        if (!meal) continue;
        const key = getDishPhotoCacheKey(meal);
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        const existingCached = dishImagesByKeyRef.current[key];
        const hasValidCached = Boolean(
          existingCached && !brokenDishImageUrlsRef.current[existingCached]
        );
        const hasValidInline = Boolean(
          meal.dishImageUrl &&
            !meal.dishImageUrl.startsWith('data:image/svg+xml;utf8,') &&
            !brokenDishImageUrlsRef.current[meal.dishImageUrl]
        );
        if (!hasValidCached && !hasValidInline) {
          queue.push(meal);
        }
      }
    }

    if (queue.length === 0) return;

    let cursor = 0;
    const WORKER_COUNT = 3;
    const runWorker = async () => {
      while (!cancelled) {
        const idx = cursor++;
        if (idx >= queue.length) break;
        const meal = queue[idx];
        await requestDishImageForMeal(meal);
      }
    };

    for (let w = 0; w < Math.min(WORKER_COUNT, queue.length); w++) {
      void runWorker();
    }

    return () => {
      cancelled = true;
    };
  }, [generatedPlan, plannerWeekView]);

  // Immediately prioritise generating the photo when opening or updating a recipe in the modal
  useEffect(() => {
    if (!activeModalRecipe) return;
    const key = getDishPhotoCacheKey(activeModalRecipe);
    const existingCached = dishImagesByKeyRef.current[key];
    const hasValidCached = Boolean(
      existingCached && !brokenDishImageUrlsRef.current[existingCached]
    );
    const hasValidInline = Boolean(
      activeModalRecipe.dishImageUrl &&
        !activeModalRecipe.dishImageUrl.startsWith('data:image/svg+xml;utf8,') &&
        !brokenDishImageUrlsRef.current[activeModalRecipe.dishImageUrl]
    );
    if (!hasValidCached && !hasValidInline) {
      void requestDishImageForMeal(activeModalRecipe);
    }
  }, [activeModalRecipe]);

  // Also ensure saved recipes load their dish photos when viewing the Saved Recipes tab
  useEffect(() => {
    if (activeWorkspaceTab !== 'saved_recipes' || savedRecipes.length === 0) return;
    let cancelled = false;
    const missing = savedRecipes.filter((rec) => {
      const key = getDishPhotoCacheKey(rec);
      const cached = dishImagesByKeyRef.current[key];
      const hasCached = Boolean(cached && !brokenDishImageUrlsRef.current[cached]);
      const hasInline = Boolean(
        rec.dishImageUrl &&
          !rec.dishImageUrl.startsWith('data:image/svg+xml;utf8,') &&
          !brokenDishImageUrlsRef.current[rec.dishImageUrl]
      );
      return !hasCached && !hasInline;
    });
    if (missing.length === 0) return;

    let idx = 0;
    const run = async () => {
      while (!cancelled && idx < missing.length) {
        const rec = missing[idx++];
        await requestDishImageForMeal(rec);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [activeWorkspaceTab, savedRecipes]);

  const activeModalDishPhotoUrl = useMemo(() => {
    if (!activeModalRecipe) return null;
    const key = getDishPhotoCacheKey(activeModalRecipe);
    const cachedUrl = dishImagesByKey[key];
    if (cachedUrl && !brokenDishImageUrls[cachedUrl]) {
      return cachedUrl;
    }
    if (
      activeModalRecipe.dishImageUrl &&
      !activeModalRecipe.dishImageUrl.startsWith('data:image/svg+xml;utf8,') &&
      !brokenDishImageUrls[activeModalRecipe.dishImageUrl]
    ) {
      return activeModalRecipe.dishImageUrl;
    }
    return null;
  }, [activeModalRecipe, dishImagesByKey, brokenDishImageUrls]);

  const openRecipeModal = (dayNumber: number, slot: ProMealSlot, startInEditMode = false) => {
    if (!generatedPlan) return;
    const day = generatedPlan.days.find((d) => d.dayNumber === dayNumber);
    if (!day) return;
    const meal = day.meals[slot];
    setSelectedDayAndSlot({ dayNumber, slot });
    setEditDraftTitle(meal.title);
    setEditDraftCost(meal.estimatedCostPerServingGbp.toFixed(2));
    setEditDraftCalories(String(meal.caloriesKcal));
    setEditDraftProtein(String(meal.proteinGrams));
    setEditDraftCarbs(String(meal.carbsGrams));
    setEditDraftFat(String(meal.fatGrams));
    setEditDraftIngredientsText(
      meal.ingredients
        .map(
          (i) =>
            `${i.name} | ${i.quantityLabel} | ${formatPlanMoney(i.estimatedPortionCostGbp, activeCurrencySymbol)}`
        )
        .join('\n')
    );
    setEditDraftStepsText(meal.cookingMethodSteps.join('\n'));
    setCustomSwapPrompt('');
    setIsEditingRecipeInline(startInEditMode);
    setLastLoggedPersonalMealNotice(null);
  };

  // Apply Updated Recipe into 14-Day Plan
  const updateRecipeAcrossPlan = (
    dayNumber: number,
    slot: ProMealSlot,
    newRecipe: ProMealRecipe,
    replaceMatchingTitles: boolean
  ) => {
    if (!generatedPlan) return;
    const targetDay = generatedPlan.days.find((d) => d.dayNumber === dayNumber);
    const oldTitle = targetDay?.meals[slot].title;

    const updatedDays = generatedPlan.days.map((d) => {
      const shouldReplace =
        d.dayNumber === dayNumber ||
        (replaceMatchingTitles && oldTitle && d.meals[slot].title === oldTitle);
      if (!shouldReplace) return d;
      const updatedDay: ProPlannerDay = {
        ...d,
        meals: {
          ...d.meals,
          [slot]: {
            ...newRecipe,
            id: `d${d.dayNumber}_${slot}_${Date.now()}`,
          },
        },
      };
      updatedDay.dailyTotals = recalcDayTotals(updatedDay, generatedPlan.householdAdults);
      return updatedDay;
    });

    const updatedPlan: ProGeneratedMealPlan = {
      ...generatedPlan,
      days: updatedDays,
    };
    setGeneratedPlan(updatedPlan);
    persistProWorkspace(stage1Interpretation, updatedPlan, storeComparison, weeklyBudgetInput);
  };

  const handleSaveInlineRecipeChanges = () => {
    if (!activeModalRecipe || !selectedDayAndSlot) return;

    const parsedIngredients = editDraftIngredientsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const parts = line.split('|').map((p) => p.trim());
        const existing = activeModalRecipe.ingredients[idx];
        const costNum = Number((parts[2] || '').replace(/[^0-9.]/g, ''));
        return {
          name: parts[0] || existing?.name || 'Ingredient',
          quantityLabel: parts[1] || existing?.quantityLabel || '100g',
          gramsOrMl: existing?.gramsOrMl || 100,
          category: existing?.category || ('Fresh Produce' as const),
          estimatedPortionCostGbp:
            !Number.isNaN(costNum) && costNum > 0
              ? Math.round(costNum * 100) / 100
              : existing?.estimatedPortionCostGbp || 0.35,
        };
      });

    const parsedSteps = editDraftStepsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const updatedRecipe: ProMealRecipe = {
      ...activeModalRecipe,
      title: editDraftTitle.trim() || activeModalRecipe.title,
      estimatedCostPerServingGbp: Math.max(
        0.2,
        Math.round((Number(editDraftCost) || activeModalRecipe.estimatedCostPerServingGbp) * 100) /
          100
      ),
      caloriesKcal: Math.max(80, Math.round(Number(editDraftCalories) || activeModalRecipe.caloriesKcal)),
      proteinGrams: Math.max(2, Math.round(Number(editDraftProtein) || activeModalRecipe.proteinGrams)),
      carbsGrams: Math.max(2, Math.round(Number(editDraftCarbs) || activeModalRecipe.carbsGrams)),
      fatGrams: Math.max(1, Math.round(Number(editDraftFat) || activeModalRecipe.fatGrams)),
      ingredients: parsedIngredients.length > 0 ? parsedIngredients : activeModalRecipe.ingredients,
      cookingMethodSteps:
        parsedSteps.length > 0 ? parsedSteps : activeModalRecipe.cookingMethodSteps,
      isUserEdited: true,
    };

    updateRecipeAcrossPlan(
      selectedDayAndSlot.dayNumber,
      selectedDayAndSlot.slot,
      updatedRecipe,
      applyEditToAllMatchingDays
    );
    setIsEditingRecipeInline(false);
    setStatusBanner({
      tone: 'emerald',
      message: `Updated recipe "${updatedRecipe.title}" in your 14-day planner.`,
    });
  };

  // AI Swap / Regenerate Individual Meal (strictly excluding meals within ±7 days)
  const handleAiSwapMeal = async () => {
    if (!activeModalRecipe || !selectedDayAndSlot) return;
    if (isPlannerLockedForAccess) {
      setStatusBanner({
        tone: 'amber',
        message: isAccessRequestPendingApproval
          ? 'Your 7-Day Free Access request is pending approval.'
          : 'Please request 7-Day Free Access to unlock AI Meal Planner swaps.',
      });
      return;
    }
    if (isSwapFairUsageBlocked && fairUsage) {
      setStatusBanner({
        tone: 'amber',
        message: fairUsage.individualMealRegen.blockedMessage,
      });
      return;
    }
    setIsSwappingMeal(true);
    try {
      const excludedMealTitles: string[] = [];
      if (generatedPlan) {
        generatedPlan.days.forEach((d) => {
          if (Math.abs(d.dayNumber - selectedDayAndSlot.dayNumber) <= 7) {
            (['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const).forEach((s) => {
              excludedMealTitles.push(d.meals[s].title);
            });
          }
        });
      }

      const response = await fetch('/api/meal-tracker-pro/swap-meal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-jsc-user-key': quotaUserKey,
          'x-jsc-user-tier': effectiveQuotaTier,
        },
        body: JSON.stringify({
          slot: selectedDayAndSlot.slot,
          currentMealTitle: activeModalRecipe.title,
          excludedMealTitles,
          customSwapRequest: customSwapPrompt,
          questionnaire: currentQuestionnaire,
          quotaUserKey,
          userTier: effectiveQuotaTier,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        recipe?: ProMealRecipe;
        fairUsage?: FairUsageSnapshot;
        error?: string;
        errorCode?: string;
      };
      if (data?.fairUsage) {
        setFairUsage(data.fairUsage);
      }
      if (response.status === 429 && data?.errorCode === 'FAIR_USAGE_LIMIT_REACHED') {
        setStatusBanner({
          tone: 'amber',
          message:
            data?.error ||
            'Register to unlock unlimited AI Meal Planner swaps during your 7-Day Free Access period.',
        });
        return;
      }
      if (!response.ok && !data?.recipe) {
        setStatusBanner({
          tone: 'amber',
          message: data?.error || 'Could not swap meal right now — please try again.',
        });
        return;
      }
      if (data?.recipe) {
        updateRecipeAcrossPlan(
          selectedDayAndSlot.dayNumber,
          selectedDayAndSlot.slot,
          data.recipe,
          false
        );
        setEditDraftTitle(data.recipe.title);
        setEditDraftCost(data.recipe.estimatedCostPerServingGbp.toFixed(2));
        setEditDraftCalories(String(data.recipe.caloriesKcal));
        setEditDraftProtein(String(data.recipe.proteinGrams));
        setEditDraftCarbs(String(data.recipe.carbsGrams));
        setEditDraftFat(String(data.recipe.fatGrams));
        setEditDraftIngredientsText(
          data.recipe.ingredients
            .map(
              (i) =>
                `${i.name} | ${i.quantityLabel} | ${formatPlanMoney(i.estimatedPortionCostGbp, activeCurrencySymbol)}`
            )
            .join('\n')
        );
        setEditDraftStepsText(data.recipe.cookingMethodSteps.join('\n'));
        setCustomSwapPrompt('');
        const swapNotice = !hasPrivilegedUnlimitedAccess
          ? data?.fairUsage?.individualMealRegen?.policyNotice
          : undefined;
        setStatusBanner({
          tone: swapNotice ? 'amber' : 'emerald',
          message: swapNotice
            ? `Swapped Day ${selectedDayAndSlot.dayNumber} ${selectedDayAndSlot.slot} to "${data.recipe.title}". — ${swapNotice}`
            : `Swapped Day ${selectedDayAndSlot.dayNumber} ${selectedDayAndSlot.slot} to "${data.recipe.title}".`,
        });
      }
    } catch {
      setStatusBanner({
        tone: 'amber',
        message: 'Could not swap meal right now — please try again.',
      });
    } finally {
      setIsSwappingMeal(false);
    }
  };

  // Apply a Saved Recipe into a target day (enforcing 7-day non-repetition rule)
  const handleSlotSavedRecipeIntoDay = (saved: SavedProRecipeEntry, targetDayNum: number) => {
    if (generatedPlan) {
      const savedLower = saved.title.trim().toLowerCase();
      const conflictDay = generatedPlan.days.find(
        (d) =>
          d.dayNumber !== targetDayNum &&
          Math.abs(d.dayNumber - targetDayNum) <= 7 &&
          (['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const).some(
            (s) => d.meals[s].title.trim().toLowerCase() === savedLower
          )
      );
      if (conflictDay) {
        setStatusBanner({
          tone: 'amber',
          message: `"${saved.title}" is already scheduled on Day ${conflictDay.dayNumber} — meals never repeat within 7 days. Pick a day at least 8 days apart!`,
        });
        return;
      }
    }

    updateRecipeAcrossPlan(targetDayNum, saved.slot, saved, false);
    setActiveWorkspaceTab('planner');
    setPlannerWeekView(targetDayNum <= 7 ? 'week1' : 'week2');
    setStatusBanner({
      tone: 'emerald',
      message: `Placed saved recipe "${saved.title}" into Day ${targetDayNum} (${saved.slot}).`,
    });
  };

  const openPersonalMealLogPrompt = (day: ProPlannerDay, meal: ProMealRecipe) => {
    const assumedDateIso = resolvePlannerDayDateIso(day);
    const assumedSlot: MealSlotType = meal.slot;
    const assumedClock = defaultClockTimeForMealSlot(assumedSlot);
    setPersonalLogPromptTarget({ day, meal });
    setPersonalLogPlannerDayNumber(day.dayNumber);
    setPersonalLogDateIso(assumedDateIso);
    setPersonalLogMealSlot(assumedSlot);
    setPersonalLogTimeLabel(assumedClock);
    setHasEditedPersonalLogClock(false);
  };

  const handleConfirmSaveToPersonalMealLog = async () => {
    if (!personalLogPromptTarget) return;
    const { day, meal } = personalLogPromptTarget;
    setIsSavingToPersonalLog(true);
    try {
      const resolvedPhoto = getDishPhotoForRecipe(meal);
      const safeDateIso = /^\d{4}-\d{2}-\d{2}$/.test(personalLogDateIso)
        ? personalLogDateIso
        : resolvePlannerDayDateIso(day);
      const safeTime = personalLogTimeLabel.trim() || defaultClockTimeForMealSlot(personalLogMealSlot);

      recordProMealToPersonalMealLog({
        meal,
        dateIso: safeDateIso,
        timeLabel: safeTime,
        mealSlot: personalLogMealSlot,
        dishPhotoUrl: resolvedPhoto,
        plannerDayNumber:
          typeof personalLogPlannerDayNumber === 'number'
            ? personalLogPlannerDayNumber
            : day.dayNumber,
        currentUserId,
        currentUserName,
        currentTeamName,
      });

      // Also sync to Firestore mealSchedules when signed in so Fitness Hub stays synced too
      if (isSignedIn && onSyncMealToFirestore) {
        try {
          await onSyncMealToFirestore({
            userId: currentUserId || 'client_personal_log',
            userName: currentUserName || 'Club Member',
            teamName: currentTeamName || 'Fat-Loss & Macro Titans',
            dateIso: safeDateIso,
            mealSlot: personalLogMealSlot,
            scheduleTitle: meal.title,
            itemsSummary: `[AI Meal Planner · ${formatPlanMoney(meal.estimatedCostPerServingGbp, activeCurrencySymbol)}] ${meal.ingredients
              .map((i) => `${i.name} (${i.quantityLabel})`)
              .join(', ')}`.slice(0, 490),
            caloriesKcal: meal.caloriesKcal,
            proteinGrams: meal.proteinGrams,
            carbsGrams: meal.carbsGrams,
            fatGrams: meal.fatGrams,
            fibreGrams: meal.fibreGrams,
            waterLitres: Math.round(day.waterTargetLitres || 3),
            sharedWithTeam: false,
            visibility: 'community',
          });
        } catch {
          // Local Personal Meal Log save already succeeded
        }
      }

      setPersonalLogPromptTarget(null);
      setLastLoggedPersonalMealNotice({
        mealTitle: meal.title,
        dateIso: safeDateIso,
        mealSlot: personalLogMealSlot,
        timeLabel: safeTime,
      });
      setStatusBanner({
        tone: 'emerald',
        message: `Saved "${meal.title}" for ${formatDateDdMmYyyy(safeDateIso)} (${personalLogMealSlot} · ${safeTime}) into your Personal & Network Shared Meal Log!`,
        showPersonalLogLink: true,
      });
    } finally {
      setIsSavingToPersonalLog(false);
    }
  };

  const visibleDays = useMemo(() => {
    if (!generatedPlan) return [];
    if (plannerWeekView === 'week1') return generatedPlan.days.filter((d) => d.weekNumber === 1);
    if (plannerWeekView === 'week2') return generatedPlan.days.filter((d) => d.weekNumber === 2);
    return generatedPlan.days;
  }, [generatedPlan, plannerWeekView]);

  const shoppingWeekItems = useMemo(() => {
    if (!generatedPlan) return [];
    return generatedPlan.shoppingList.filter((item) => {
      if (shoppingWeekFilter === 'week1') return item.week1Quantity > 0;
      if (shoppingWeekFilter === 'week2') return item.week2Quantity > 0;
      return true;
    });
  }, [generatedPlan, shoppingWeekFilter]);

  const shoppingCategories = useMemo(() => {
    if (!generatedPlan) return [];
    return Array.from(new Set(generatedPlan.shoppingList.map((i) => i.category)));
  }, [generatedPlan]);

  const visibleShoppingCategories = useMemo(() => {
    if (shoppingCategoryFilter === 'all') return shoppingCategories;
    if (shoppingCategoryFilter === 'herbs_only') {
      return shoppingCategories.filter((c) => c === 'Herbs & Spices');
    }
    if (shoppingCategoryFilter === 'exclude_herbs') {
      return shoppingCategories.filter((c) => c !== 'Herbs & Spices');
    }
    return shoppingCategories.filter(
      (c) => formatShoppingCategoryLabel(c) === formatShoppingCategoryLabel(shoppingCategoryFilter)
    );
  }, [shoppingCategories, shoppingCategoryFilter]);

  const herbsShoppingSummary = useMemo(() => {
    const herbItems = shoppingWeekItems.filter((i) => i.category === 'Herbs & Spices');
    const allHerbsInPlan =
      generatedPlan?.shoppingList.filter((i) => i.category === 'Herbs & Spices') || [];
    const checkedHerbs = allHerbsInPlan.filter((i) => Boolean(checkedShopIds[i.id]));
    const uncheckedHerbs = allHerbsInPlan.filter((i) => !checkedShopIds[i.id]);
    const totalHerbsCost = allHerbsInPlan.reduce((sum, i) => sum + i.total14DayCostGbp, 0);
    const checkedHerbsCost = checkedHerbs.reduce((sum, i) => sum + i.total14DayCostGbp, 0);
    const uncheckedHerbsCost = uncheckedHerbs.reduce((sum, i) => sum + i.total14DayCostGbp, 0);
    return {
      weekHerbItemsCount: herbItems.length,
      totalHerbsCount: allHerbsInPlan.length,
      checkedHerbsCount: checkedHerbs.length,
      allHerbsChecked:
        allHerbsInPlan.length > 0 && checkedHerbs.length === allHerbsInPlan.length,
      totalHerbsCost: Math.round(totalHerbsCost * 100) / 100,
      checkedHerbsCost: Math.round(checkedHerbsCost * 100) / 100,
      uncheckedHerbsCost: Math.round(uncheckedHerbsCost * 100) / 100,
    };
  }, [generatedPlan, shoppingWeekItems, checkedShopIds]);

  const dynamicShoppingTotals = useMemo(() => {
    if (!generatedPlan) {
      return {
        week1SpendGbp: 0,
        week2SpendGbp: 0,
        total14DaySpendGbp: 0,
        checkedWeek1SavedGbp: 0,
        checkedWeek2SavedGbp: 0,
        checked14DaySavedGbp: 0,
        checkedCount: 0,
        uncheckedCount: 0,
        estimated14DaySavingsGbp: 0,
        savingsPercentage: 0,
      };
    }

    let week1Spend = 0;
    let week2Spend = 0;
    let total14Spend = 0;
    let checkedWeek1Saved = 0;
    let checkedWeek2Saved = 0;
    let checked14Saved = 0;
    let checkedCount = 0;
    let uncheckedCount = 0;

    generatedPlan.shoppingList.forEach((item) => {
      if (checkedShopIds[item.id]) {
        checkedWeek1Saved += item.week1CostGbp;
        checkedWeek2Saved += item.week2CostGbp;
        checked14Saved += item.total14DayCostGbp;
        checkedCount += 1;
      } else {
        week1Spend += item.week1CostGbp;
        week2Spend += item.week2CostGbp;
        total14Spend += item.total14DayCostGbp;
        uncheckedCount += 1;
      }
    });

    const week1SpendGbp = Math.round(week1Spend * 100) / 100;
    const week2SpendGbp = Math.round(week2Spend * 100) / 100;
    const total14DaySpendGbp = Math.round(total14Spend * 100) / 100;
    const checkedWeek1SavedGbp = Math.round(checkedWeek1Saved * 100) / 100;
    const checkedWeek2SavedGbp = Math.round(checkedWeek2Saved * 100) / 100;
    const checked14DaySavedGbp = Math.round(checked14Saved * 100) / 100;

    const estimated14DaySavingsGbp = Math.max(
      0,
      Math.round((generatedPlan.typicalUnplanned14DaySpendGbp - total14DaySpendGbp) * 100) / 100
    );
    const savingsPercentage =
      generatedPlan.typicalUnplanned14DaySpendGbp > 0
        ? Math.max(
            0,
            Math.round(
              (estimated14DaySavingsGbp / generatedPlan.typicalUnplanned14DaySpendGbp) * 100
            )
          )
        : generatedPlan.savingsPercentage;

    return {
      week1SpendGbp,
      week2SpendGbp,
      total14DaySpendGbp,
      checkedWeek1SavedGbp,
      checkedWeek2SavedGbp,
      checked14DaySavedGbp,
      checkedCount,
      uncheckedCount,
      estimated14DaySavingsGbp,
      savingsPercentage,
    };
  }, [generatedPlan, checkedShopIds]);

  const effectivePlanForExport = useMemo<ProGeneratedMealPlan | null>(() => {
    if (!generatedPlan) return null;
    return {
      ...generatedPlan,
      week1EstimatedSpendGbp: dynamicShoppingTotals.week1SpendGbp,
      week2EstimatedSpendGbp: dynamicShoppingTotals.week2SpendGbp,
      total14DaySpendGbp: dynamicShoppingTotals.total14DaySpendGbp,
      estimated14DaySavingsGbp: dynamicShoppingTotals.estimated14DaySavingsGbp,
      savingsPercentage: dynamicShoppingTotals.savingsPercentage,
      shoppingList: generatedPlan.shoppingList.map((item) =>
        checkedShopIds[item.id]
          ? {
              ...item,
              week1CostGbp: 0,
              week2CostGbp: 0,
              total14DayCostGbp: 0,
              bulkSavingNote: `Owned in cupboard (${formatPlanMoney(0, activeCurrencySymbol)} to buy) · ${item.bulkSavingNote}`,
            }
          : item
      ),
    };
  }, [generatedPlan, dynamicShoppingTotals, checkedShopIds, activeCurrencySymbol]);

  const filteredRemainingSpendGbp = useMemo(() => {
    const allowedCats = new Set(visibleShoppingCategories);
    let total = 0;
    shoppingWeekItems.forEach((item) => {
      if (!allowedCats.has(item.category)) return;
      if (checkedShopIds[item.id]) return;
      const cost =
        shoppingWeekFilter === 'week1'
          ? item.week1CostGbp
          : shoppingWeekFilter === 'week2'
            ? item.week2CostGbp
            : item.total14DayCostGbp;
      total += cost;
    });
    return Math.round(total * 100) / 100;
  }, [shoppingWeekItems, visibleShoppingCategories, checkedShopIds, shoppingWeekFilter]);

  const parsedBudgetWeeklyNum = Math.max(10, Number(weeklyBudgetInput) || 48);

  // Exact minimum cost for the currently scheduled 14-day ingredients from the cheapest local supermarket
  const cheapestSupermarketMinimum = useMemo(() => {
    const cheapestStore = storeComparison?.stores?.[0];
    if (cheapestStore && cheapestStore.fourteenDayBasketGbp > 0) {
      const total14 = Math.round(cheapestStore.fourteenDayBasketGbp * 100) / 100;
      return {
        storeName: cheapestStore.storeName,
        week1Cost: Math.round(cheapestStore.week1BasketGbp * 100) / 100,
        fourteenDayCost: total14,
        weeklyCost: Math.round((total14 / 2) * 100) / 100,
      };
    }
    if (
      generatedPlan?.cheapestSupermarket14DayCostGbp &&
      generatedPlan.cheapestSupermarket14DayCostGbp > 0
    ) {
      return {
        storeName: generatedPlan.cheapestSupermarketName || 'Cheapest Local Supermarket',
        week1Cost:
          generatedPlan.cheapestSupermarketWeek1CostGbp ||
          Math.round((generatedPlan.cheapestSupermarket14DayCostGbp * 0.62) * 100) / 100,
        fourteenDayCost: generatedPlan.cheapestSupermarket14DayCostGbp,
        weeklyCost:
          generatedPlan.cheapestSupermarketWeeklyCostGbp ||
          Math.round((generatedPlan.cheapestSupermarket14DayCostGbp / 2) * 100) / 100,
      };
    }
    const fallback14 = generatedPlan?.total14DaySpendGbp || 0;
    return {
      storeName: 'Cheapest Local Supermarket',
      week1Cost: generatedPlan?.week1EstimatedSpendGbp || 0,
      fourteenDayCost: fallback14,
      weeklyCost: Math.round((fallback14 / 2) * 100) / 100,
    };
  }, [storeComparison, generatedPlan]);

  // Concrete, meal-specific 14-day planner adjustments whenever the user changes Your Weekly Budget away from the cheapest supermarket minimum
  const budgetAdjustmentPlan = useMemo(() => {
    if (!generatedPlan || cheapestSupermarketMinimum.weeklyCost <= 0) {
      return null;
    }
    const minWeekly = cheapestSupermarketMinimum.weeklyCost;
    const min14Day = cheapestSupermarketMinimum.fourteenDayCost;
    const storeName = cheapestSupermarketMinimum.storeName;
    const userWeekly = Math.round(parsedBudgetWeeklyNum * 100) / 100;
    const user14Day = Math.round(userWeekly * 2 * 100) / 100;
    const diffWeekly = Math.round((userWeekly - minWeekly) * 100) / 100;
    const diff14Day = Math.round((user14Day - min14Day) * 100) / 100;

    if (Math.abs(diffWeekly) <= 0.5) {
      return {
        mode: 'matched' as const,
        storeName,
        minWeekly,
        min14Day,
        userWeekly,
        user14Day,
        diffWeekly: 0,
        diff14Day: 0,
        totalEstimated14DaySaving: 0,
        canFullyBridge: true,
        adjustments: [] as Array<{
          id: string;
          title: string;
          detail: string;
          estimated14DaySaving: number;
          estimatedWeeklySaving: number;
          affectedMeals?: Array<{ dayNumber: number; slot: ProMealSlot; label: string }>;
          affectedItems?: string[];
          actionType?: 'downgrade_meat' | 'upgrade_meat_balanced' | 'upgrade_meat_premium' | 'check_herbs' | 'open_stores';
          actionLabel?: string;
        }>,
      };
    }

    if (diffWeekly < -0.5) {
      const shortfallWeekly = Math.round((minWeekly - userWeekly) * 100) / 100;
      const shortfall14Day = Math.round((min14Day - user14Day) * 100) / 100;
      const sym = activeCurrencySymbol;
      const adjustments: Array<{
        id: string;
        title: string;
        detail: string;
        estimated14DaySaving: number;
        estimatedWeeklySaving: number;
        affectedMeals?: Array<{ dayNumber: number; slot: ProMealSlot; label: string }>;
        affectedItems?: string[];
        actionType?: 'downgrade_meat' | 'upgrade_meat_balanced' | 'upgrade_meat_premium' | 'check_herbs' | 'open_stores';
        actionLabel?: string;
      }> = [];

      // 1. Cut quality step-down (if meat eater & above Everyday Value)
      if (dietaryType === 'meat_eater' && meatQualityTier !== 'standard') {
        const proteinSpend14 = generatedPlan.shoppingList
          .filter((i) => i.category === 'Proteins & Meat')
          .reduce((sum, i) => sum + i.total14DayCostGbp, 0);
        const currentMult =
          MEAT_QUALITY_TIERS.find((t) => t.id === meatQualityTier)?.multiplier || 1.32;
        const cutSaving14 = Math.max(
          2,
          Math.round(proteinSpend14 * (1 - 1 / currentMult) * 100) / 100
        );
        const currentLabel =
          MEAT_QUALITY_TIERS.find((t) => t.id === meatQualityTier)?.shortLabel || 'higher-tier';
        adjustments.push({
          id: 'adj_cut_quality',
          title: `Switch Meat Cut Quality from ${currentLabel} to Everyday Value`,
          detail: `Replaces premium-grade meat & fish packs across all 14 days with standard ${storeName} everyday packs while keeping the exact same calories and protein.`,
          estimated14DaySaving: cutSaving14,
          estimatedWeeklySaving: Math.round((cutSaving14 / 2) * 100) / 100,
          actionType: 'downgrade_meat',
          actionLabel: 'Switch to Everyday Value Cuts',
        });
      }

      // 2. Swap highest-cost scheduled main meals in the 14-day plan
      const scheduledMainMeals: Array<{
        dayNumber: number;
        slot: ProMealSlot;
        title: string;
        primaryProtein: string;
        cost: number;
      }> = [];
      generatedPlan.days.forEach((day) => {
        (['Lunch', 'Dinner'] as const).forEach((slot) => {
          const m = day.meals[slot];
          scheduledMainMeals.push({
            dayNumber: day.dayNumber,
            slot,
            title: m.title,
            primaryProtein: m.primaryProtein,
            cost: m.estimatedCostPerServingGbp * Math.max(1, generatedPlan.householdAdults),
          });
        });
      });
      scheduledMainMeals.sort((a, b) => b.cost - a.cost);
      const topExpensiveMeals = scheduledMainMeals.slice(0, 5);
      if (topExpensiveMeals.length > 0) {
        const mealSwapSaving14 = Math.max(
          3.5,
          Math.round(
            topExpensiveMeals.reduce((sum, m) => sum + Math.max(0.75, m.cost * 0.38), 0) * 100
          ) / 100
        );
        const swapSuggestion =
          dietaryType === 'meat_eater'
            ? 'chicken thighs, lean pork mince, tinned tuna, eggs, or red lentil dishes'
            : 'red lentil dahl, chickpea curry, black bean bowls, or oats & egg/tofu staples';
        adjustments.push({
          id: 'adj_expensive_meals',
          title: `Swap ${topExpensiveMeals.length} Highest-Cost Meals in Your 14-Day Schedule`,
          detail: `Click any meal below to AI-Swap it to lower-cost high-protein alternatives (${swapSuggestion}) while staying on your daily macro targets.`,
          estimated14DaySaving: mealSwapSaving14,
          estimatedWeeklySaving: Math.round((mealSwapSaving14 / 2) * 100) / 100,
          affectedMeals: topExpensiveMeals.map((m) => ({
            dayNumber: m.dayNumber,
            slot: m.slot,
            label: `Day ${m.dayNumber} ${m.slot}: ${m.title} (${formatPlanMoney(m.cost, sym)})`,
          })),
        });
      }

      // 3. Batch-cook & repeat dinners to eliminate partial packs
      const singleUseFreshPacks = generatedPlan.shoppingList
        .filter(
          (i) =>
            i.category !== 'Herbs & Spices' &&
            i.usedInMealsCount <= 2 &&
            i.total14DayCostGbp >= 1.5
        )
        .sort((a, b) => b.total14DayCostGbp - a.total14DayCostGbp)
        .slice(0, 5);
      if (singleUseFreshPacks.length > 0) {
        const batchSaving14 = Math.max(
          2.5,
          Math.round(
            singleUseFreshPacks.reduce((s, i) => s + i.total14DayCostGbp * 0.42, 0) * 100
          ) / 100
        );
        adjustments.push({
          id: 'adj_batch_repeat',
          title: 'Batch-Cook & Repeat 3–4 Dinners Across Week 1 & Week 2',
          detail: `Doubling 3 dinners (instead of 28 unique main dishes) eliminates partial packs for low-reuse items and cuts your 14-day ${storeName} trolley immediately.`,
          estimated14DaySaving: batchSaving14,
          estimatedWeeklySaving: Math.round((batchSaving14 / 2) * 100) / 100,
          affectedItems: singleUseFreshPacks.map(
            (i) => `${i.name} (${formatPlanMoney(i.total14DayCostGbp, sym)})`
          ),
        });
      }

      // 4. Switch top fresh produce / chilled items to frozen or value own-brand packs
      const priciestProduceChilled = generatedPlan.shoppingList
        .filter(
          (i) =>
            (i.category === 'Fresh Produce' || i.category === 'Dairy, Eggs & Chilled') &&
            i.total14DayCostGbp >= 1.6
        )
        .sort((a, b) => b.total14DayCostGbp - a.total14DayCostGbp)
        .slice(0, 4);
      if (priciestProduceChilled.length > 0) {
        const frozenSaving14 = Math.max(
          2.0,
          Math.round(
            priciestProduceChilled.reduce((s, i) => s + i.total14DayCostGbp * 0.28, 0) * 100
          ) / 100
        );
        adjustments.push({
          id: 'adj_frozen_value',
          title: 'Switch Priciest Fresh Produce & Chilled Lines to Frozen / Value Packs',
          detail: `Buying frozen veg/berries and ${storeName} everyday yoghurt/cheese in place of fresh specialty packs preserves nutrition at ~28% lower cost.`,
          estimated14DaySaving: frozenSaving14,
          estimatedWeeklySaving: Math.round((frozenSaving14 / 2) * 100) / 100,
          affectedItems: priciestProduceChilled.map(
            (i) => `${i.name} (${formatPlanMoney(i.total14DayCostGbp, sym)})`
          ),
        });
      }

      // 5. Storecupboard Herbs & Spices already owned
      if (herbsShoppingSummary.uncheckedHerbsCost > 0.5) {
        const herbSave = Math.round(herbsShoppingSummary.uncheckedHerbsCost * 100) / 100;
        adjustments.push({
          id: 'adj_herbs_owned',
          title: `Use ${herbsShoppingSummary.totalHerbsCount - herbsShoppingSummary.checkedHerbsCount} Herbs & Spices Already in Your Cupboard`,
          detail: `Ticking off pantry spices you already own immediately removes ${formatPlanMoney(herbSave, sym)} from your Week 1 shop.`,
          estimated14DaySaving: herbSave,
          estimatedWeeklySaving: Math.round((herbSave / 2) * 100) / 100,
          actionType: 'check_herbs',
          actionLabel: 'Mark All Herbs & Spices Owned',
        });
      }

      // 6. Split-shop between top 2 cheapest supermarkets
      if (storeComparison && storeComparison.extraSplitShopSaving14DayGbp >= 0.75) {
        const splitSave = Math.round(storeComparison.extraSplitShopSaving14DayGbp * 100) / 100;
        const secondStore = storeComparison.stores[1]?.storeName || 'a 2nd local grocer';
        adjustments.push({
          id: 'adj_split_shop',
          title: `Split-Shop Between ${storeName} & ${secondStore}`,
          detail: `Buying each ingredient at whichever of your local supermarkets prices it lowest saves an additional ${formatPlanMoney(splitSave, sym)} over 14 days.`,
          estimated14DaySaving: splitSave,
          estimatedWeeklySaving: Math.round((splitSave / 2) * 100) / 100,
          actionType: 'open_stores',
          actionLabel: 'View Split-Shop Prices',
        });
      }

      const rawTotalPotential14 =
        Math.round(adjustments.reduce((s, a) => s + a.estimated14DaySaving, 0) * 100) / 100;

      // 7. If shortfall is still larger than the adjustments above, add transparent whole-food staple shift advice
      if (rawTotalPotential14 < shortfall14Day) {
        const remainingGap14 = Math.round((shortfall14Day - rawTotalPotential14) * 100) / 100;
        adjustments.push({
          id: 'adj_staple_shift',
          title: 'Shift 4–6 Weekly Meals to High-Protein Whole-Food Staples',
          detail: `To close the remaining ${formatPlanMoney(remainingGap14, sym)} over 14 days (${formatPlanMoney(remainingGap14 / 2, sym)}/wk) without dropping below your ${stage1Interpretation?.dailyTargets.caloriesKcal ?? effectiveTargetCaloriesKcal} kcal target, replace 4–6 meat/fish dishes per week with bulk oats, eggs, red lentils, chickpeas, rice & frozen peas.`,
          estimated14DaySaving: remainingGap14,
          estimatedWeeklySaving: Math.round((remainingGap14 / 2) * 100) / 100,
        });
      }

      const totalEstimated14DaySaving =
        Math.round(adjustments.reduce((s, a) => s + a.estimated14DaySaving, 0) * 100) / 100;

      return {
        mode: 'reduce' as const,
        storeName,
        minWeekly,
        min14Day,
        userWeekly,
        user14Day,
        diffWeekly: -shortfallWeekly,
        diff14Day: -shortfall14Day,
        totalEstimated14DaySaving,
        canFullyBridge: rawTotalPotential14 >= shortfall14Day,
        adjustments,
      };
    }

    // Custom budget ABOVE cheapest supermarket minimum: show upgrades unlocked in the 14-day planner
    const surplusWeekly = diffWeekly;
    const surplus14Day = diff14Day;
    const sym = activeCurrencySymbol;
    const upgradeAdjustments: Array<{
      id: string;
      title: string;
      detail: string;
      estimated14DaySaving: number;
      estimatedWeeklySaving: number;
      affectedMeals?: Array<{ dayNumber: number; slot: ProMealSlot; label: string }>;
      affectedItems?: string[];
      actionType?: 'downgrade_meat' | 'upgrade_meat_balanced' | 'upgrade_meat_premium' | 'check_herbs' | 'open_stores';
      actionLabel?: string;
    }> = [];

    if (dietaryType === 'meat_eater' && meatQualityTier !== 'premium_artisan') {
      const nextUpgrade =
        meatQualityTier === 'standard' ? 'butcher_choice' : 'premium_artisan';
      const nextSpec = MEAT_QUALITY_TIERS.find((t) => t.id === nextUpgrade);
      upgradeAdjustments.push({
        id: 'upg_meat_cut',
        title: `Upgrade Meat Cut Quality to ${nextSpec?.shortLabel || 'Higher Welfare'}`,
        detail: `Your extra ${formatPlanMoney(surplusWeekly, sym)}/wk headroom lets you upgrade proteins across all 14 days to ${nextSpec?.label || 'higher-welfare cuts'}.`,
        estimated14DaySaving: surplus14Day,
        estimatedWeeklySaving: surplusWeekly,
        actionType:
          nextUpgrade === 'butcher_choice' ? 'upgrade_meat_balanced' : 'upgrade_meat_premium',
        actionLabel: `Upgrade to ${nextSpec?.shortLabel}`,
      });
    }

    const storesWithinUserBudget = (storeComparison?.stores || []).filter(
      (s) => s.fourteenDayBasketGbp / 2 <= userWeekly + 0.5
    );
    if (storesWithinUserBudget.length > 1) {
      upgradeAdjustments.push({
        id: 'upg_store_choice',
        title: `Shop All-in-One at ${storesWithinUserBudget.length} Local Supermarkets Within Budget`,
        detail: `You can complete your entire 14-day list in a single trip at any of these local stores without exceeding ${formatPlanMoney(userWeekly, sym)}/wk.`,
        estimated14DaySaving: surplus14Day,
        estimatedWeeklySaving: surplusWeekly,
        affectedItems: storesWithinUserBudget.map(
          (s) => `${s.storeName} (${formatPlanMoney(s.fourteenDayBasketGbp / 2, sym)}/wk)`
        ),
        actionType: 'open_stores',
        actionLabel: 'Compare Local Stores',
      });
    }

    upgradeAdjustments.push({
      id: 'upg_prime_meals',
      title: 'Add Extra Prime Fish, Steak or Organic Produce Across Your 14 Days',
      detail: `Use AI Swap on any Lunch or Dinner in the 14-day schedule to introduce extra wild-caught salmon, sirloin steak, lamb, or organic berries while staying inside ${formatPlanMoney(userWeekly, sym)}/wk.`,
      estimated14DaySaving: surplus14Day,
      estimatedWeeklySaving: surplusWeekly,
    });

    return {
      mode: 'upgrade' as const,
      storeName,
      minWeekly,
      min14Day,
      userWeekly,
      user14Day,
      diffWeekly: surplusWeekly,
      diff14Day: surplus14Day,
      totalEstimated14DaySaving: surplus14Day,
      canFullyBridge: true,
      adjustments: upgradeAdjustments,
    };
  }, [
    generatedPlan,
    storeComparison,
    cheapestSupermarketMinimum,
    parsedBudgetWeeklyNum,
    dietaryType,
    meatQualityTier,
    herbsShoppingSummary,
    activeCurrencySymbol,
    stage1Interpretation,
    effectiveTargetCaloriesKcal,
  ]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 bg-white">
      {/* Compact Top Header Bar matching AI Meal Scanner theme */}
      <header className="w-full flex flex-col gap-2.5 pb-4 border-b border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider text-rose-700 font-semibold">
            <ChefHat className="w-3.5 h-3.5 shrink-0" />
            <span>AI Meal Planner</span>
            <span aria-hidden="true">·</span>
            <span>14-Day Bespoke Menu, Recipes &amp; Smart Budget</span>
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
            {isPlannerLockedForAccess ? (
              <span className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-400 rounded-lg inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0">
                <Lock className="w-3.5 h-3.5 text-slate-950 shrink-0" />
                <span>
                  {isAccessRequestPendingApproval
                    ? '7-Day Free Access Pending Approval'
                    : 'Request 7-Day Free Access'}
                </span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setActiveWorkspaceTab('saved_recipes');
                  setTimeout(() => {
                    document
                      .getElementById('pro-saved-recipes-section')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 60);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Bookmark className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                <span>Saved Recipes ({savedRecipes.length})</span>
              </button>
            )}
            {onNavigateToBasicMealTracker && (
              <button
                type="button"
                onClick={onNavigateToBasicMealTracker}
                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Plate &amp; Barcode Scanner →</span>
              </button>
            )}
            {onNavigateToFitnessHub && (
              <button
                type="button"
                onClick={onNavigateToFitnessHub}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                Fitness Hub →
              </button>
            )}
          </div>
        </div>

        <h1 className="w-full font-display text-3xl font-bold text-slate-900 uppercase tracking-tight">
          AI Meal Planner — 14-Day Bespoke Meal, Recipe &amp; Budget Planner
        </h1>

        {showMoreInfo && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-1">
            <div className="lg:col-span-8">
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl">
                Detail your fitness goals, dietary lifestyle, allergies, favourite cuisines, and
                preferred cuts of meat. We interpret your{' '}
                <strong className="text-slate-900">daily calorie &amp; macro targets</strong>, align to
                your weekly grocery budget, build 14 days of step-by-step recipes, and compare local
                supermarket ingredient prices.
              </p>
            </div>
            <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="text-xs font-mono uppercase tracking-wider text-slate-500 font-semibold">
                Included in AI Meal Planner
              </div>
              <ul className="text-xs text-slate-700 space-y-1.5">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>Tailored 7 &amp; 14-Day Meal &amp; Recipe Plans</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Daily Calorie, Protein, Carb &amp; Fat Targets</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Local Cheapest Store &amp; Ingredient Price Search</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>Save, Swap, Edit &amp; Download Recipes + Shopping List</span>
                </li>
              </ul>
            </div>
          </div>
        )}
      </header>

      {/* REQUEST 7-DAY FREE ACCESS GATE (SHARED WITH AI MEAL SCANNER) */}
      {isPlannerLockedForAccess ? (
        <section className="max-w-3xl mx-auto rounded-2xl bg-white border-2 border-slate-900 shadow-xl overflow-hidden">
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
                <p className="text-xs text-slate-600 mt-0.5">
                  One request unlocks both the AI Meal Scanner and the AI Meal Planner for 7 days.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-mono uppercase text-slate-600 font-bold">Paying User</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">£12.99 / Month</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Unlimited AI Meal Planner, AI Meal Scanner, Run &amp; Cycle Trackers.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <p className="text-xs font-mono uppercase text-emerald-800 font-bold">
                  Paying Client (PT)
                </p>
                <p className="text-base font-bold text-emerald-950 mt-0.5">Free Unlimited</p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Included unlimited for active face-to-face PT clients.
                </p>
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

            <form
              onSubmit={handleRequest7DayAccessSubmit}
              className="space-y-4 bg-slate-50 p-5 rounded-xl border border-slate-200"
            >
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

                {onOpenAuthModal && (
                  <button
                    type="button"
                    onClick={() => onOpenAuthModal('signin')}
                    className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Already Registered? Sign In</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </section>
      ) : (
        <>
      {/* 7-Day Free Access Unlimited Badge (Fair Usage Policy removed) */}
      {isRegisteredFreeTrialActive && !hasPrivilegedUnlimitedAccess && (
        <section
          aria-label="7-Day Free Access Status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-emerald-950 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
        >
          <div className="flex items-center gap-2 font-semibold">
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              <strong>7-Day Free Access Active ({accessEval.daysRemaining ?? 7}d left):</strong>{' '}
              Enjoy unlimited AI Meal Planner generations, meal swaps, and shopping lists throughout your 7-day trial.
            </span>
          </div>
        </section>
      )}

      {/* Status Notification */}
      {statusBanner && (
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm font-medium ${
            statusBanner.tone === 'emerald'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : statusBanner.tone === 'blue'
                ? 'bg-sky-50 border-sky-300 text-sky-950'
                : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <span>{statusBanner.message}</span>
          <div className="flex items-center gap-2 shrink-0">
            {statusBanner.showPersonalLogLink && onNavigateToBasicMealTracker && (
              <button
                type="button"
                onClick={onNavigateToBasicMealTracker}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                View in Personal Meal Log →
              </button>
            )}
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="p-1 rounded hover:bg-black/5 cursor-pointer shrink-0"
              aria-label="Dismiss message"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          QUESTIONNAIRE SECTION (COLLAPSIBLE AFTER PLAN GENERATION)
          ===================================================================== */}
      <section
        id="pro-questionnaire-section"
        ref={(el) => {
          if (el && typeof window !== 'undefined') {
            const shouldReopen =
              window.sessionStorage.getItem('collett_reopen_pro_questionnaire') === '1';
            if (shouldReopen) {
              window.sessionStorage.removeItem('collett_reopen_pro_questionnaire');
              setIsQuestionnaireCollapsed(false);
              window.setTimeout(() => {
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 80);
            }
          }
        }}
        className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
      >
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Step 1 · Personal Dietary, Cuisine &amp; Goal Questionnaire
            </h2>
            <p className="text-xs text-slate-600">
              Complete the 5 preferences below, then press{' '}
              <strong>Generate 14 Day Meal Planner</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsResetPlannerModalOpen(true)}
              className="px-3.5 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Reset Meal Planner</span>
            </button>
            <button
              type="button"
              onClick={() => setIsQuestionnaireCollapsed((prev) => !prev)}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isQuestionnaireCollapsed ? 'Expand Questionnaire' : 'Collapse Questionnaire'}
            </button>
          </div>
        </div>

        {!isQuestionnaireCollapsed && (
          <div className="p-6 space-y-8">
            {/* Q1: Fitness Goal + Weight + Training Frequency */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                  01 · What is your primary fitness goal?
                </h3>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {questionnaireCompleted
                    ? `Synced Daily Targets: ${proDailyMacroTargets.caloriesKcal} kcal · ${proDailyMacroTargets.proteinGrams}g P · ${proDailyMacroTargets.carbsGrams}g C · ${proDailyMacroTargets.fatGrams}g F`
                    : 'Daily Targets: Not assumed yet — complete your Questionnaire to set personal targets'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {PRO_FITNESS_GOALS.map((goal) => {
                  const active = fitnessGoal === goal.id;
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => {
                        setFitnessGoal(goal.id);
                        const nextAutoKcal = calculateRecommendedCaloriesKcal(
                          goal.id,
                          bodyWeightKg,
                          trainingDaysPerWeek
                        );
                        const nextKcal = isCustomCalorieOverride
                          ? effectiveTargetCaloriesKcal
                          : nextAutoKcal;
                        if (!isCustomCalorieOverride) {
                          setTargetCalorieInput(String(nextAutoKcal));
                        }
                        broadcastProMacroTargetsToApp({
                          goal: goal.id,
                          weightKg: bodyWeightKg,
                          workoutsPerWeek: trainingDaysPerWeek,
                          caloriesKcal: nextKcal,
                        });
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-slate-950 text-white border-slate-950 shadow-xs'
                          : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div className="text-sm font-bold">{goal.label}</div>
                      <div
                        className={`text-xs mt-1 leading-snug ${
                          active ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {goal.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
                <label className="block bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="block text-xs font-semibold text-slate-700">
                    Current Body Weight (kg)
                  </span>
                  <input
                    type="number"
                    min={45}
                    max={180}
                    value={bodyWeightKg}
                    onChange={(e) => {
                      const nextWeight = Number(e.target.value) || 75;
                      setBodyWeightKg(nextWeight);
                      const nextAutoKcal = calculateRecommendedCaloriesKcal(
                        fitnessGoal,
                        nextWeight,
                        trainingDaysPerWeek
                      );
                      const nextKcal = isCustomCalorieOverride
                        ? effectiveTargetCaloriesKcal
                        : nextAutoKcal;
                      broadcastProMacroTargetsToApp({
                        goal: fitnessGoal,
                        weightKg: nextWeight,
                        workoutsPerWeek: trainingDaysPerWeek,
                        caloriesKcal: nextKcal,
                      });
                    }}
                    className="mt-1 w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono tabular-nums text-sm font-bold text-slate-900"
                  />
                </label>
                <label className="block bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="block text-xs font-semibold text-slate-700">
                    Workouts / Runs per Week
                  </span>
                  <select
                    value={trainingDaysPerWeek}
                    onChange={(e) => {
                      const nextDays = Number(e.target.value);
                      setTrainingDaysPerWeek(nextDays);
                      const nextAutoKcal = calculateRecommendedCaloriesKcal(
                        fitnessGoal,
                        bodyWeightKg,
                        nextDays
                      );
                      const nextKcal = isCustomCalorieOverride
                        ? effectiveTargetCaloriesKcal
                        : nextAutoKcal;
                      broadcastProMacroTargetsToApp({
                        goal: fitnessGoal,
                        weightKg: bodyWeightKg,
                        workoutsPerWeek: nextDays,
                        caloriesKcal: nextKcal,
                      });
                    }}
                    className="mt-1 w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono tabular-nums text-sm font-bold text-slate-900"
                  >
                    {[0, 1, 2, 3, 4, 5, 6, 7].map((d) => (
                      <option key={d} value={d}>
                        {d} {d === 1 ? 'day / week' : 'days / week'}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="pro-target-calories-input"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Target Calorie Intake (kcal)
                    </label>
                    {isCustomCalorieOverride ? (
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomCalorieOverride(false);
                          setTargetCalorieInput(String(recommendedCaloriesKcal));
                          broadcastProMacroTargetsToApp({
                            goal: fitnessGoal,
                            weightKg: bodyWeightKg,
                            workoutsPerWeek: trainingDaysPerWeek,
                            caloriesKcal: recommendedCaloriesKcal,
                          });
                        }}
                        className="text-[11px] font-semibold text-emerald-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Reset Auto ({recommendedCaloriesKcal})
                      </button>
                    ) : (
                      <span className="text-[11px] font-mono tabular-nums text-slate-500">
                        Auto-goal
                      </span>
                    )}
                  </div>
                  <input
                    id="pro-target-calories-input"
                    type="number"
                    min={1100}
                    max={5500}
                    step={25}
                    value={targetCalorieInput}
                    onChange={(e) => {
                      const rawVal = e.target.value;
                      setIsCustomCalorieOverride(true);
                      setTargetCalorieInput(rawVal);
                      const parsedNum = Number(rawVal);
                      if (Number.isFinite(parsedNum) && parsedNum >= 1100 && parsedNum <= 5500) {
                        broadcastProMacroTargetsToApp({
                          goal: fitnessGoal,
                          weightKg: bodyWeightKg,
                          workoutsPerWeek: trainingDaysPerWeek,
                          caloriesKcal: Math.round(parsedNum),
                        });
                      }
                    }}
                    onBlur={() => {
                      if (!targetCalorieInput.trim()) {
                        setIsCustomCalorieOverride(false);
                        setTargetCalorieInput(String(recommendedCaloriesKcal));
                        broadcastProMacroTargetsToApp({
                          goal: fitnessGoal,
                          weightKg: bodyWeightKg,
                          workoutsPerWeek: trainingDaysPerWeek,
                          caloriesKcal: recommendedCaloriesKcal,
                        });
                      } else {
                        const clamped = Math.min(
                          5500,
                          Math.max(1100, Math.round(Number(targetCalorieInput) || recommendedCaloriesKcal))
                        );
                        setTargetCalorieInput(String(clamped));
                        broadcastProMacroTargetsToApp({
                          goal: fitnessGoal,
                          weightKg: bodyWeightKg,
                          workoutsPerWeek: trainingDaysPerWeek,
                          caloriesKcal: clamped,
                        });
                      }
                    }}
                    className="mt-1 w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono tabular-nums text-sm font-bold text-slate-900"
                  />
                </div>
                <label className="block bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="block text-xs font-semibold text-slate-700">
                    People Eating This Plan
                  </span>
                  <select
                    value={householdAdults}
                    onChange={(e) => setHouseholdAdults(Number(e.target.value))}
                    className="mt-1 w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono tabular-nums text-sm font-bold text-slate-900"
                  >
                    <option value={1}>1 Person (Solo Prep)</option>
                    <option value={2}>2 Adults (Couple / Shared Shop)</option>
                    <option value={3}>3 Adults</option>
                    <option value={4}>4 Adults (Family Batch Prep)</option>
                  </select>
                </label>
              </div>
            </div>

            {/* Q2: Dietary Lifestyle */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                02 · Are you a Meat Eater, Vegetarian, or Vegan?
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {PRO_DIETARY_TYPES.map((dt) => {
                  const active = dietaryType === dt.id;
                  return (
                    <button
                      key={dt.id}
                      type="button"
                      onClick={() => setDietaryType(dt.id)}
                      className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-emerald-950 text-white border-emerald-700 shadow-xs'
                          : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-base font-bold">{dt.label}</span>
                        {active && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                      </div>
                      <p
                        className={`text-xs mt-1 leading-relaxed ${
                          active ? 'text-emerald-100' : 'text-slate-500'
                        }`}
                      >
                        {dt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Q3: Allergies & Avoided Food Groups */}
            <div className="space-y-4 pt-4 border-t border-slate-100">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                  03 · Food Allergies &amp; Food Groups You Would Like to Avoid
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select any allergens or disliked ingredients — every recipe and shopping list item
                  will automatically substitute safe alternatives.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  Food Allergies &amp; Intolerances (click all that apply):
                </div>
                <div className="flex flex-wrap gap-2">
                  {COMMON_ALLERGIES_LIST.map((item) => {
                    const selected = allergies.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleStringInArray(allergies, item, setAllergies)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          selected
                            ? 'bg-rose-700 text-white border-rose-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {selected ? `✓ Exclude ${item}` : item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  Food Groups or Ingredients to Avoid (optional):
                </div>
                <div className="flex flex-wrap gap-2">
                  {COMMON_AVOIDED_FOOD_GROUPS.map((item) => {
                    const selected = avoidedFoodGroups.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() =>
                          toggleStringInArray(avoidedFoodGroups, item, setAvoidedFoodGroups)
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          selected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {selected ? `✓ Avoid ${item}` : item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Any other specific allergies or foods to exclude? (comma separated)
                </label>
                <input
                  type="text"
                  value={customExclusionsText}
                  onChange={(e) => setCustomExclusionsText(e.target.value)}
                  placeholder="e.g. Aubergine, Prawns, Blue cheese, Artificial sweeteners..."
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
                />
              </div>
            </div>

            {/* Q4: Preferred Food Styles & Preference Level */}
            <div className="space-y-4 pt-4 border-t border-slate-100">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                  04 · Preferred Food Styles &amp; Level of Preference
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select your preferred cuisines and set each level (Love It, Regular, or
                  Occasional). Every meal across the week is a different recipe in line with your
                  chosen styles while sharing fresh packs to minimise food wastage.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {CUISINE_STYLE_OPTIONS.map((style) => {
                  const chosen = cuisinePreferences.find((c) => c.styleId === style.styleId);
                  return (
                    <div
                      key={style.styleId}
                      className={`p-3.5 rounded-xl border transition-all ${
                        chosen
                          ? 'bg-amber-50/50 border-slate-900'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => toggleCuisineStyle(style.styleId, style.label)}
                          className="text-left flex-1 cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-4 h-4 rounded border inline-flex items-center justify-center text-[10px] font-bold ${
                                chosen
                                  ? 'bg-slate-900 border-slate-900 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {chosen ? '✓' : ''}
                            </span>
                            <span className="text-sm font-bold text-slate-900">{style.label}</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1 pl-6">{style.sampleDishes}</p>
                        </button>
                      </div>

                      {chosen && (
                        <div className="mt-3 pl-6 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-600 mr-1">
                            Preference Level:
                          </span>
                          {(
                            [
                              { id: 'high', label: 'Love It (High)' },
                              { id: 'medium', label: 'Regular (Medium)' },
                              { id: 'occasional', label: 'Occasional' },
                            ] as const
                          ).map((lvl) => (
                            <button
                              key={lvl.id}
                              type="button"
                              onClick={() => updateCuisineLevel(style.styleId, lvl.id)}
                              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                                chosen.level === lvl.id
                                  ? 'bg-slate-900 text-amber-300'
                                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {lvl.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Q5: Meat Preferences (for Meat Eaters) */}
            {dietaryType === 'meat_eater' ? (
              <div className="space-y-4 pt-4 border-t border-slate-100">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                    05 · Specify Your Meat &amp; Fish Preferences &amp; Cut Quality
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Choose the meats and fish you enjoy most, plus the quality tier of meat &amp;
                    seafood cuts you prefer, so your 14-day schedule and local supermarket pricing
                    match how you actually shop.
                  </p>
                </div>

                {/* Add Custom Meat or Fish Option Input */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <label className="block text-xs font-semibold text-slate-800">
                    Add Additional Meat or Fish Option:
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newMeatOptionName}
                      onChange={(e) => setNewMeatOptionName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddCustomMeatOrFishOption();
                        }
                      }}
                      placeholder="e.g. Sea Bass Fillets, Smoked Mackerel, Venison Steak, Duck Breast..."
                      className="flex-1 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddCustomMeatOrFishOption()}
                      disabled={!newMeatOptionName.trim() || isAddingCustomMeat}
                      className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      {isAddingCustomMeat ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          <span>Adding...</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span>Add Meat / Fish Option</span>
                        </>
                      )}
                    </button>
                  </div>
                  {previewAssumedMeatDescription && (
                    <p className="text-xs text-emerald-900">
                      <span className="font-semibold">Assumed description:</span>{' '}
                      {previewAssumedMeatDescription}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {allMeatPreferenceOptions.map((meat) => {
                    const isExcluded = isMeatOptionExcludedByAllergiesOrAvoided(
                      meat.meatId,
                      meat.label,
                      allergies,
                      avoidedFoodGroups,
                      customExclusionsText
                    );
                    const chosen = !isExcluded
                      ? meatPreferences.find((m) => m.meatId === meat.meatId)
                      : undefined;
                    const displayedNote = chosen?.costNote || meat.costNote;
                    return (
                      <div
                        key={meat.meatId}
                        className={`p-3.5 rounded-xl border transition-all ${
                          isExcluded
                            ? 'bg-rose-50/40 border-rose-200 opacity-75'
                            : chosen
                              ? 'bg-emerald-50/50 border-emerald-800'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              toggleMeatCut(
                                meat.meatId,
                                meat.label,
                                meat.costNote,
                                meat.isCustom
                              )
                            }
                            className={`text-left flex-1 ${
                              isExcluded ? 'cursor-not-allowed' : 'cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center flex-wrap gap-2">
                              <span
                                className={`w-4 h-4 rounded border inline-flex items-center justify-center text-[10px] font-bold shrink-0 ${
                                  chosen
                                    ? 'bg-emerald-800 border-emerald-800 text-white'
                                    : isExcluded
                                      ? 'border-rose-300 bg-rose-100 text-rose-700'
                                      : 'border-slate-300 bg-white'
                                }`}
                              >
                                {chosen ? '✓' : isExcluded ? '✕' : ''}
                              </span>
                              <span
                                className={`text-sm font-bold ${
                                  isExcluded ? 'text-slate-500 line-through' : 'text-slate-900'
                                }`}
                              >
                                {meat.label}
                              </span>
                              {meat.isCustom && (
                                <span className="text-[11px] text-emerald-800 font-medium">
                                  · Custom
                                </span>
                              )}
                              {isExcluded && (
                                <span className="text-[10px] font-bold uppercase tracking-wide text-rose-700">
                                  Excluded via Allergies / Avoid
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-1 pl-6">{displayedNote}</p>
                          </button>

                          {meat.isCustom && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCustomMeatOption(meat.meatId)}
                              className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                              title={`Remove ${meat.label}`}
                              aria-label={`Remove ${meat.label}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {chosen && !isExcluded && (
                          <div className="mt-3 pl-6 flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-slate-600 mr-1">
                              Frequency:
                            </span>
                            {(
                              [
                                { id: 'primary', label: 'Primary Staple' },
                                { id: 'regular', label: 'Regular' },
                                { id: 'occasional', label: 'Occasional' },
                              ] as const
                            ).map((lvl) => (
                              <button
                                key={lvl.id}
                                type="button"
                                onClick={() => updateMeatLevel(meat.meatId, lvl.id)}
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                                  chosen.level === lvl.id
                                    ? 'bg-emerald-900 text-white'
                                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                {lvl.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Quality of Meat & Seafood Cuts Selector */}
                <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-900">
                      Quality of Meat &amp; Seafood Cuts
                    </span>
                    <span className="text-[11px] text-slate-600">
                      Adjusts recommended cuts &amp; local supermarket prices
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {MEAT_QUALITY_TIERS.map((tier) => {
                      const active = meatQualityTier === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setMeatQualityTier(tier.id)}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                            active
                              ? 'bg-slate-950 text-white border-slate-950 shadow-xs'
                              : 'bg-white text-slate-900 border-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold leading-snug">
                              {tier.shortLabel}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                active
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {tier.badgeText}
                            </span>
                          </div>
                          <p
                            className={`text-[11px] mt-1 leading-snug ${
                              active ? 'text-slate-300' : 'text-slate-600'
                            }`}
                          >
                            {tier.subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                <strong>
                  {dietaryType === 'vegan' ? '100% Vegan Mode Active:' : 'Vegetarian Mode Active:'}
                </strong>{' '}
                Meat &amp; fish options are strictly excluded. Every meal across the week is
                different for full variety while cross-using{' '}
                {dietaryType === 'vegan'
                  ? 'firm calcium-set tofu, split red lentils, chickpeas, black beans, butter beans, soya yoghurt, wholegrains, and seeds so nothing goes to waste.'
                  : 'free-range eggs, 0% Greek-style yoghurt, halloumi/paneer-style grill cheese, chickpeas, red lentils, black beans, and wholegrains so nothing goes to waste.'}
              </div>
            )}

            {/* Primary Generate 14 Day Meal Planner CTA */}
            <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-slate-600">
                <strong>Local Supermarket Schedule:</strong> Clicking{' '}
                <strong>Generate 14 Day Meal Planner</strong> asks for temporary access to your
                geographical location — needed to{' '}
                <strong>Find Local Supermarket Costs and Stock Availability only</strong> (reused
                automatically while your location is unchanged).
              </div>
              <button
                type="button"
                onClick={handleStage1InterpretQuestionnaire}
                disabled={
                  isResolvingLocation ||
                  isInterpreting ||
                  isGeneratingPlan ||
                  isPlannerFairUsageBlocked
                }
                className="px-6 py-3.5 rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-60 text-amber-300 font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm transition-colors"
              >
                {isResolvingLocation ? (
                  <>
                    <Navigation className="w-4 h-4 animate-pulse shrink-0" />
                    <span>Checking Local Supermarkets for This Schedule...</span>
                  </>
                ) : isInterpreting || isGeneratingPlan ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Recalculating 14-Day Plan &amp; Shopping List...</span>
                  </>
                ) : isPlannerFairUsageBlocked ? (
                  <>
                    <Info className="w-4 h-4 shrink-0" />
                    <span>
                      Register for 7-Day Free Access ({plannerUsedCount}/{plannerEffectiveLimit} free tries used)
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Generate 14 Day Meal Planner</span>
                    {isUnregisteredVisitorMode && !hasUnlimitedAiUsage && (
                      <span className="px-2 py-0.5 rounded bg-slate-800 border border-amber-400/40 text-amber-200 text-[11px] font-mono">
                        {`${freeVisitorTestsRemaining}/${effectiveMaxFreePlannerTests} free tries`}
                      </span>
                    )}
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          STAGE 1: AI INTERPRETATION + WEEKLY FOOD BUDGET (£) PROMPT
          ===================================================================== */}
      {stage1Interpretation && (
        <section
          id="pro-stage1-budget-step"
          className="bg-white rounded-2xl border-2 border-slate-900 shadow-sm overflow-hidden"
        >
          <div className="bg-slate-950 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              <h2 className="text-base sm:text-lg font-bold">
                Step 2 · AI Profile Interpretation &amp; Your 14-Day Weekly Grocery Budget
              </h2>
            </div>
            <span className="text-xs font-mono text-amber-300">
              {stage1Interpretation.profileHeadline}
            </span>
          </div>

          <div className="p-6 space-y-6">
            <p className="text-sm text-slate-700 leading-relaxed">
              {stage1Interpretation.aiSummaryParagraph}
            </p>

            {!questionnaireCompleted && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 font-medium">
                <strong>Planner Preview Only:</strong> You haven&apos;t completed your Questionnaire
                yet, so these sample plan figures are <strong>not</strong> assumed as your daily
                Calories, Sugar, Salt, or Protein limits on the AI Meal Scanner.
              </div>
            )}

            {/* Daily Macro Targets Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase text-slate-500">
                  Daily Calories
                </div>
                <div className="font-mono tabular-nums text-lg font-extrabold text-slate-900 mt-0.5">
                  {stage1Interpretation.dailyTargets.caloriesKcal} kcal
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase text-slate-500">Protein</div>
                <div className="font-mono tabular-nums text-lg font-extrabold text-emerald-700 mt-0.5">
                  {stage1Interpretation.dailyTargets.proteinGrams}g
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase text-slate-500">Carbs</div>
                <div className="font-mono tabular-nums text-lg font-extrabold text-slate-900 mt-0.5">
                  {stage1Interpretation.dailyTargets.carbsGrams}g
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase text-slate-500">
                  Healthy Fats
                </div>
                <div className="font-mono tabular-nums text-lg font-extrabold text-slate-900 mt-0.5">
                  {stage1Interpretation.dailyTargets.fatGrams}g
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase text-slate-500">Fibre Min</div>
                <div className="font-mono tabular-nums text-lg font-extrabold text-slate-900 mt-0.5">
                  {stage1Interpretation.dailyTargets.fibreGrams}g
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-bold text-slate-900 uppercase tracking-wide">
                  Cuisine &amp; Protein Interpretation
                </div>
                <p className="text-slate-700">{stage1Interpretation.cuisineMixSummary}</p>
                <p className="text-slate-700">{stage1Interpretation.meatStrategySummary}</p>
                {stage1Interpretation.dietaryComplianceNotes.map((note, idx) => (
                  <p key={idx} className="text-emerald-800 font-medium">
                    • {note}
                  </p>
                ))}
              </div>
            </div>

            {/* Weekly Food Budget Question */}
            <div className="p-5 rounded-2xl bg-amber-50/70 border border-amber-300 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    What is your weekly food budget ({activeCurrencySymbol} {activeCurrencyCode}) for
                    the next 14 days?
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Calibrated for <strong>{activeLocationDisplayLabel}</strong>. Your Weekly Budget
                    defaults to the <strong>minimum weekly cost from the cheapest supermarket</strong>{' '}
                    for your scheduled ingredients — edit it anytime to see exact adjustments needed
                    in your 14-day meal planner.
                  </p>
                </div>
                {(isGeneratingPlan || isSearchingStores) && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-semibold shrink-0">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Updating budget, shopping list &amp; cheapest stores...</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {stage1Interpretation.suggestedBudgetTiers.map((tier) => {
                  const linkedMeatTier =
                    tier.recommendedMeatQualityTier || mapBudgetTierIdToMeatQuality(tier.id);
                  const linkedMeatSpec = MEAT_QUALITY_TIERS.find((m) => m.id === linkedMeatTier);
                  const isSelected =
                    !isCustomBudgetOverride &&
                    (dietaryType === 'meat_eater'
                      ? meatQualityTier === linkedMeatTier
                      : Number(weeklyBudgetInput) === tier.weeklyGbp);
                  const displayedTierWeekly =
                    isSelected && cheapestSupermarketMinimum.weeklyCost > 0
                      ? cheapestSupermarketMinimum.weeklyCost
                      : tier.weeklyGbp;
                  const displayedTier14Day =
                    isSelected && cheapestSupermarketMinimum.fourteenDayCost > 0
                      ? cheapestSupermarketMinimum.fourteenDayCost
                      : tier.fourteenDayGbp;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => void handleSelectSuggestedBudgetTier(tier)}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-slate-950 text-white border-slate-950 shadow-sm'
                          : 'bg-white text-slate-900 border-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wide">
                          {tier.label}
                        </span>
                        <span className="font-mono tabular-nums text-base font-extrabold text-amber-500">
                          {formatPlanMoney(
                            displayedTierWeekly,
                            activeCurrencySymbol,
                            isSelected ? 2 : 0
                          )}
                          /wk
                        </span>
                      </div>
                      <div
                        className={`text-[11px] font-mono mt-0.5 flex flex-wrap items-center justify-between gap-1 ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        <span>
                          14-Day Min:{' '}
                          {formatPlanMoney(
                            displayedTier14Day,
                            activeCurrencySymbol,
                            isSelected ? 2 : 0
                          )}
                        </span>
                        {dietaryType === 'meat_eater' && linkedMeatSpec && (
                          <span
                            className={`font-sans font-bold ${
                              isSelected ? 'text-amber-300' : 'text-emerald-700'
                            }`}
                          >
                            {linkedMeatSpec.shortLabel}
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-xs mt-1.5 leading-snug ${
                          isSelected ? 'text-slate-200' : 'text-slate-600'
                        }`}
                      >
                        {tier.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">
                <div className="flex flex-wrap items-end gap-3">
                  <label className="block">
                    <span className="block text-xs font-bold text-slate-800 mb-1">
                      Your Weekly Budget ({activeCurrencySymbol} / week)
                    </span>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono font-bold text-slate-600 text-sm">
                        {activeCurrencySymbol}
                      </span>
                      <input
                        type="number"
                        min={15}
                        max={Math.round(600 * activeFxPerGbp)}
                        step="0.01"
                        value={weeklyBudgetInput}
                        onChange={(e) => handleWeeklyBudgetInputChange(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleStage2GenerateBudgetedPlan();
                          }
                        }}
                        className="pl-9 pr-3 py-2.5 w-40 rounded-xl border border-slate-400 bg-white font-mono tabular-nums text-base font-extrabold text-slate-900"
                      />
                    </div>
                  </label>
                  <div className="pb-1.5 text-xs text-slate-700 font-mono tabular-nums space-y-0.5">
                    <div>
                      = <strong>{formatPlanMoney(parsedBudgetWeeklyNum * 2, activeCurrencySymbol)}</strong>{' '}
                      total budget over <strong>14 days</strong> ({householdAdults}{' '}
                      {householdAdults === 1 ? 'person' : 'people'})
                    </div>
                    {cheapestSupermarketMinimum.weeklyCost > 0 && (
                      <div className="font-sans text-[11px] text-emerald-900 font-semibold flex flex-wrap items-center gap-2">
                        <span>
                          Cheapest Supermarket Minimum ({cheapestSupermarketMinimum.storeName}):{' '}
                          <strong className="font-mono">
                            {formatPlanMoney(
                              cheapestSupermarketMinimum.weeklyCost,
                              activeCurrencySymbol
                            )}
                            /wk
                          </strong>{' '}
                          ({formatPlanMoney(
                            cheapestSupermarketMinimum.fourteenDayCost,
                            activeCurrencySymbol
                          )}{' '}
                          / 14 days)
                        </span>
                        {isCustomBudgetOverride &&
                          Math.abs(parsedBudgetWeeklyNum - cheapestSupermarketMinimum.weeklyCost) >
                            0.5 && (
                            <button
                              type="button"
                              onClick={() => void handleResetToCheapestSupermarketBudget()}
                              className="underline text-amber-800 hover:text-slate-950 font-bold cursor-pointer"
                            >
                              Reset to Minimum
                            </button>
                          )}
                      </div>
                    )}
                    {dietaryType === 'meat_eater' && (
                      <div className="font-sans text-[11px] text-slate-600 font-medium">
                        Active Meat Cut Quality:{' '}
                        <strong className="text-slate-900">
                          {MEAT_QUALITY_TIERS.find((t) => t.id === meatQualityTier)?.shortLabel ||
                            'Everyday Value'}
                        </strong>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleStage2GenerateBudgetedPlan}
                  disabled={isGeneratingPlan || (!generatedPlan && isPlannerFairUsageBlocked)}
                  className="px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-xs transition-colors"
                >
                  {isGeneratingPlan ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>Calculating 14-Day Plan &amp; Shopping List...</span>
                    </>
                  ) : isPlannerFairUsageBlocked ? (
                    <>
                      <Info className="w-4 h-4 shrink-0" />
                      <span>
                        Register for 7-Day Free Access ({plannerUsedCount}/{plannerEffectiveLimit} free tries used)
                      </span>
                    </>
                  ) : (
                    <>
                      <PiggyBank className="w-4 h-4 shrink-0" />
                      <span>Calculate Budgeted 14-Day Plan &amp; Shopping List</span>
                      {isUnregisteredVisitorMode && !hasUnlimitedAiUsage && (
                        <span className="px-2 py-0.5 rounded bg-emerald-900/70 text-[11px] font-mono">
                          {`${freeVisitorTestsRemaining}/${effectiveMaxFreePlannerTests} free`}
                        </span>
                      )}
                    </>
                  )}
                </button>
              </div>

              {/* Dynamic 14-Day Meal Planner Adjustments Panel when user sets a custom budget different from Cheapest Supermarket Minimum */}
              {budgetAdjustmentPlan && budgetAdjustmentPlan.mode !== 'matched' && (
                <div
                  className={`rounded-xl border p-4 space-y-3 ${
                    budgetAdjustmentPlan.mode === 'reduce'
                      ? 'bg-white border-rose-300 shadow-2xs'
                      : 'bg-white border-emerald-300 shadow-2xs'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div>
                      <div
                        className={`text-xs font-extrabold uppercase tracking-wide ${
                          budgetAdjustmentPlan.mode === 'reduce'
                            ? 'text-rose-800'
                            : 'text-emerald-800'
                        }`}
                      >
                        {budgetAdjustmentPlan.mode === 'reduce'
                          ? `14-Day Meal Planner Adjustments Needed to Achieve ${formatPlanMoney(budgetAdjustmentPlan.userWeekly, activeCurrencySymbol)}/wk`
                          : `14-Day Meal Planner Upgrades Unlocked by Your ${formatPlanMoney(budgetAdjustmentPlan.userWeekly, activeCurrencySymbol)}/wk Budget`}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {budgetAdjustmentPlan.mode === 'reduce' ? (
                          <>
                            Your current 14-day ingredients cost a minimum of{' '}
                            <strong className="font-mono text-slate-900">
                              {formatPlanMoney(budgetAdjustmentPlan.minWeekly, activeCurrencySymbol)}/wk
                            </strong>{' '}
                            at <strong>{budgetAdjustmentPlan.storeName}</strong> (
                            {formatPlanMoney(budgetAdjustmentPlan.min14Day, activeCurrencySymbol)} / 14
                            days). To hit{' '}
                            <strong className="font-mono text-rose-800">
                              {formatPlanMoney(budgetAdjustmentPlan.userWeekly, activeCurrencySymbol)}/wk
                            </strong>
                            , you need to save{' '}
                            <strong className="font-mono text-rose-800">
                              {formatPlanMoney(
                                Math.abs(budgetAdjustmentPlan.diffWeekly),
                                activeCurrencySymbol
                              )}
                              /wk
                            </strong>{' '}
                            (
                            {formatPlanMoney(
                              Math.abs(budgetAdjustmentPlan.diff14Day),
                              activeCurrencySymbol
                            )}{' '}
                            over 14 days) using these adjustments:
                          </>
                        ) : (
                          <>
                            Your budget gives you{' '}
                            <strong className="font-mono text-emerald-800">
                              +
                              {formatPlanMoney(
                                budgetAdjustmentPlan.diffWeekly,
                                activeCurrencySymbol
                              )}
                              /wk
                            </strong>{' '}
                            (
                            +
                            {formatPlanMoney(
                              budgetAdjustmentPlan.diff14Day,
                              activeCurrencySymbol
                            )}{' '}
                            over 14 days) above the cheapest supermarket minimum (
                            <strong>{budgetAdjustmentPlan.storeName}</strong> at{' '}
                            <strong className="font-mono">
                              {formatPlanMoney(budgetAdjustmentPlan.minWeekly, activeCurrencySymbol)}/wk
                            </strong>
                            ):
                          </>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleResetToCheapestSupermarketBudget()}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Use {budgetAdjustmentPlan.storeName} Min (
                      {formatPlanMoney(budgetAdjustmentPlan.minWeekly, activeCurrencySymbol)}/wk)
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {budgetAdjustmentPlan.adjustments.map((adj) => (
                      <div
                        key={adj.id}
                        className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5 flex-1 min-w-[200px]">
                            <div className="text-xs font-bold text-slate-900">{adj.title}</div>
                            <p className="text-xs text-slate-600 leading-relaxed">{adj.detail}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {budgetAdjustmentPlan.mode === 'reduce' && (
                              <span className="font-mono tabular-nums text-xs font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-md">
                                Save ~{formatPlanMoney(adj.estimatedWeeklySaving, activeCurrencySymbol)}
                                /wk ({formatPlanMoney(adj.estimated14DaySaving, activeCurrencySymbol)} / 14d)
                              </span>
                            )}
                            {adj.actionType && adj.actionLabel && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (adj.actionType === 'downgrade_meat') {
                                    void handleChangeMeatQualityInResults('standard');
                                  } else if (adj.actionType === 'upgrade_meat_balanced') {
                                    void handleChangeMeatQualityInResults('butcher_choice');
                                  } else if (adj.actionType === 'upgrade_meat_premium') {
                                    void handleChangeMeatQualityInResults('premium_artisan');
                                  } else if (adj.actionType === 'check_herbs') {
                                    handleSetHerbsCheckedState(true);
                                  } else if (adj.actionType === 'open_stores') {
                                    setActiveWorkspaceTab('stores');
                                    document
                                      .getElementById('pro-results-workbench')
                                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                  }
                                }}
                                className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-amber-300 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                              >
                                {adj.actionLabel}
                              </button>
                            )}
                          </div>
                        </div>

                        {adj.affectedMeals && adj.affectedMeals.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {adj.affectedMeals.map((m) => (
                              <button
                                key={`${m.dayNumber}_${m.slot}`}
                                type="button"
                                onClick={() => openRecipeModal(m.dayNumber, m.slot, false)}
                                className="px-2 py-1 rounded-md bg-white hover:bg-amber-50 border border-slate-300 hover:border-amber-400 text-[11px] font-semibold text-slate-800 cursor-pointer transition-colors"
                                title="Click to open recipe & AI-Swap this meal to a lower-cost option"
                              >
                                {m.label} → Swap
                              </button>
                            ))}
                          </div>
                        )}

                        {adj.affectedItems && adj.affectedItems.length > 0 && (
                          <div className="text-[11px] text-slate-600 pt-0.5">
                            <span className="font-semibold text-slate-700">Key items: </span>
                            {adj.affectedItems.join(' · ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          STAGE 2 RESULTS WORKBENCH: 7/14-DAY PLANNER, SHOPPING, STORES, DOWNLOADS
          ===================================================================== */}
      {generatedPlan && (
        <div id="pro-results-workbench" className="space-y-6">
          {/* BUDGET, SAVINGS & DOWNLOAD CENTRE SUMMARY BAR */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-xs">
            {/* Active Regional Area & Cut Quality Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-700">
                <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  Local Schedule Area: <strong>{activeLocationDisplayLabel}</strong> (
                  <span className="font-mono font-bold">{activeCurrencyCode}</span>)
                </span>
              </div>
              {dietaryType === 'meat_eater' && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="workbench-meat-cut-quality"
                    className="font-semibold text-slate-600 whitespace-nowrap"
                  >
                    Meat Cut Quality:
                  </label>
                  <select
                    id="workbench-meat-cut-quality"
                    value={meatQualityTier}
                    disabled={isGeneratingPlan}
                    onChange={(e) =>
                      void handleChangeMeatQualityInResults(e.target.value as MeatQualityTier)
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 cursor-pointer"
                  >
                    {MEAT_QUALITY_TIERS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.shortLabel} ({t.badgeText})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">Your Weekly Budget</div>
                <div className="font-mono tabular-nums text-xl font-extrabold text-slate-900 mt-1">
                  {formatPlanMoney(
                    isCustomBudgetOverride
                      ? parsedBudgetWeeklyNum
                      : cheapestSupermarketMinimum.weeklyCost || generatedPlan.weeklyBudgetGbp,
                    activeCurrencySymbol
                  )}
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  {isCustomBudgetOverride
                    ? `Cheapest min: ${formatPlanMoney(cheapestSupermarketMinimum.weeklyCost, activeCurrencySymbol)}/wk (${cheapestSupermarketMinimum.storeName})`
                    : `Cheapest min · ${cheapestSupermarketMinimum.storeName}`}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">Week 1 Basket</div>
                <div className="font-mono tabular-nums text-xl font-extrabold text-slate-900 mt-1">
                  {formatPlanMoney(dynamicShoppingTotals.week1SpendGbp, activeCurrencySymbol)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                  {dynamicShoppingTotals.checkedWeek1SavedGbp > 0
                    ? `-${formatPlanMoney(dynamicShoppingTotals.checkedWeek1SavedGbp, activeCurrencySymbol)} owned in cupboard`
                    : 'Includes bulk staples'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">Week 2 Top-Up</div>
                <div className="font-mono tabular-nums text-xl font-extrabold text-emerald-700 mt-1">
                  {formatPlanMoney(dynamicShoppingTotals.week2SpendGbp, activeCurrencySymbol)}
                </div>
                <div className="text-[11px] text-emerald-700 mt-0.5 font-mono tabular-nums">
                  {dynamicShoppingTotals.checkedWeek2SavedGbp > 0
                    ? `-${formatPlanMoney(dynamicShoppingTotals.checkedWeek2SavedGbp, activeCurrencySymbol)} owned in cupboard`
                    : 'Carryover grains & tins'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">14-Day Total Spend</div>
                <div className="font-mono tabular-nums text-xl font-extrabold text-slate-900 mt-1">
                  {formatPlanMoney(dynamicShoppingTotals.total14DaySpendGbp, activeCurrencySymbol)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                  Avg{' '}
                  {formatPlanMoney(
                    dynamicShoppingTotals.total14DaySpendGbp / 14,
                    activeCurrencySymbol
                  )}{' '}
                  / day
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 col-span-2 lg:col-span-1">
                <div className="text-xs font-bold text-emerald-900">Est. 14-Day Savings</div>
                <div className="font-mono tabular-nums text-xl font-extrabold text-emerald-800 mt-1">
                  {formatPlanMoney(
                    dynamicShoppingTotals.estimated14DaySavingsGbp,
                    activeCurrencySymbol
                  )}{' '}
                  ({dynamicShoppingTotals.savingsPercentage}%)
                </div>
                <div className="text-[11px] text-emerald-800 mt-0.5">
                  vs{' '}
                  {formatPlanMoney(
                    generatedPlan.typicalUnplanned14DaySpendGbp,
                    activeCurrencySymbol,
                    0
                  )}{' '}
                  unplanned shop
                </div>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              {generatedPlan.budgetSummaryNote}
            </p>

            {/* Quick Actions: Search Cheapest Local Stores + Download Meal Planner & Shopping List */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={localAreaQuery}
                    onChange={(e) => setLocalAreaQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSearchLocalCheapestStores();
                      }
                    }}
                    placeholder="City, Suburb or Postcode (e.g. Sydney, Australia)"
                    className="pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 w-64 bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleUseBrowserGeolocation}
                  disabled={isDetectingGeo}
                  title="Temporary geographical location access — needed to Find Local Supermarket Costs and Stock Availability only"
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isDetectingGeo ? 'Locating...' : 'Refresh My Location'}
                </button>
                <button
                  type="button"
                  onClick={handleSearchLocalCheapestStores}
                  disabled={isSearchingStores}
                  className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {isSearchingStores ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>Searching Local Stores...</span>
                    </>
                  ) : (
                    <>
                      <Store className="w-3.5 h-3.5 shrink-0" />
                      <span>Search Cheapest Local Stores</span>
                    </>
                  )}
                </button>
              </div>

              {/* Download Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadMealPlanAndRecipesHtml(
                      effectivePlanForExport || generatedPlan,
                      currentQuestionnaire,
                      storeComparison
                    )
                  }
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Download Full Recipes &amp; Shopping Pack (.HTML)</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadShoppingListCsv(effectivePlanForExport || generatedPlan)}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Shopping CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadPlainTextMealAndShoppingPack(effectivePlanForExport || generatedPlan)
                  }
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Pocket .TXT</span>
                </button>
              </div>
            </div>
          </section>

          {/* 3. WORKSPACE NAVIGATION TABS */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('planner')}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeWorkspaceTab === 'planner'
                  ? 'bg-slate-950 text-amber-300'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ChefHat className="w-4 h-4 shrink-0" />
              <span>7/14 Day Recipe Planner</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('shopping')}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeWorkspaceTab === 'shopping'
                  ? 'bg-slate-950 text-amber-300'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>Shopping List and Costs</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveWorkspaceTab('stores');
                if (!storeComparison && !isSearchingStores) {
                  void handleSearchLocalCheapestStores();
                }
              }}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all shadow-sm ${
                activeWorkspaceTab === 'stores'
                  ? 'bg-gradient-to-r from-emerald-700 to-teal-700 text-white ring-2 ring-amber-400 shadow-md'
                  : 'bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-300 text-slate-950 border-2 border-amber-500 hover:from-amber-400 hover:to-yellow-400'
              }`}
            >
              <Store className="w-4 h-4 shrink-0" />
              <span>Cheapest Local Stores</span>
              <span
                className={`text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md ${
                  activeWorkspaceTab === 'stores'
                    ? 'bg-amber-300 text-slate-950'
                    : 'bg-slate-950 text-amber-300'
                }`}
              >
                Save {activeCurrencySymbol}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('saved_recipes')}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeWorkspaceTab === 'saved_recipes'
                  ? 'bg-slate-950 text-amber-300'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className="w-4 h-4 shrink-0" />
              <span>Saved Recipes ({savedRecipes.length})</span>
            </button>
          </div>

          {/* ===============================================================
              TAB A: 7 / 14-DAY MEAL & RECIPE PLANNER
              =============================================================== */}
          {activeWorkspaceTab === 'planner' && (
            <section className="space-y-4">
              <div className="space-y-3 bg-white p-4 rounded-xl border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs sm:text-sm text-slate-700">
                    Every meal is tailored to your goal,{' '}
                    <strong className="font-mono tabular-nums">
                      {stage1Interpretation?.dailyTargets.caloriesKcal ?? effectiveTargetCaloriesKcal}{' '}
                      kcal
                    </strong>{' '}
                    target &amp; preferences — strictly never repeating the same meal within the next
                    7 days while cross-using shared packs for minimal wastage. Click any meal for its{' '}
                    <strong>Full Recipe, Edit</strong> or <strong>AI Swap</strong>.
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'week1', label: 'Week 1 (Days 1–7)' },
                          { id: 'week2', label: 'Week 2 (Days 8–14)' },
                          { id: 'all14', label: 'Full 14-Day View' },
                        ] as const
                      ).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            setPlannerWeekView(v.id);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                            plannerWeekView === v.id
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                {visibleDays.map((day) => {
                  return (
                    <article
                      key={day.dayNumber}
                      data-day-number={day.dayNumber}
                      className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs"
                    >
                      <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <h3 className="text-base font-bold text-slate-900">{day.dayLabel}</h3>
                          <span className="text-xs font-mono tabular-nums text-slate-600">
                            {day.dailyTotals.caloriesKcal} kcal · P:{day.dailyTotals.proteinGrams}g
                            · C:{day.dailyTotals.carbsGrams}g · F:{day.dailyTotals.fatGrams}g ·
                            Fibre:{day.dailyTotals.fibreGrams}g
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono tabular-nums text-xs font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                            Est. Day Cost:{' '}
                            {formatPlanMoney(
                              day.dailyTotals.estimatedCostGbp,
                              activeCurrencySymbol
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                        {(['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const).map((slot) => {
                          const meal = day.meals[slot];
                          const saved = isRecipeSaved(meal);
                          const dishKey = getDishPhotoCacheKey(meal);
                          const exactGeminiPhotoUrl = getDishPhotoForRecipe(meal);
                          const isGeneratingThisPhoto = Boolean(generatingDishImageKeys[dishKey]);
                          const hasFailedThisPhoto = Boolean(failedDishImageKeys[dishKey]);
                          return (
                            <div
                              key={slot}
                              className="rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between gap-2.5 hover:border-slate-400 transition-colors bg-white"
                            >
                              <div>
                                {exactGeminiPhotoUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => openRecipeModal(day.dayNumber, slot, false)}
                                    className="relative w-full aspect-video bg-slate-900 overflow-hidden block cursor-pointer group"
                                    aria-label={`Open Recipe & Method for ${meal.title}`}
                                  >
                                    <img
                                      src={exactGeminiPhotoUrl}
                                      alt={meal.title}
                                      referrerPolicy="no-referrer"
                                      loading="lazy"
                                      onError={() => handleBrokenDishImage(meal, exactGeminiPhotoUrl)}
                                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                                    />
                                  </button>
                                ) : (
                                  <div
                                    onClick={() => openRecipeModal(day.dayNumber, slot, false)}
                                    className="relative w-full aspect-video bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 overflow-hidden flex flex-col items-center justify-center gap-1.5 px-3 text-center cursor-pointer"
                                  >
                                    {hasFailedThisPhoto ? (
                                      <>
                                        <ChefHat className="w-5 h-5 text-amber-300/80" />
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void requestDishImageForMeal(meal, {
                                              forceRegenerate: true,
                                            });
                                          }}
                                          className="px-2.5 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <RotateCcw className="w-3 h-3" />
                                          <span>Retry Meal Photo</span>
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        <Loader2
                                          className={`w-5 h-5 text-amber-300 ${
                                            isGeneratingThisPhoto ? 'animate-spin' : 'animate-pulse'
                                          }`}
                                        />
                                        <span className="text-[11px] font-semibold text-slate-200">
                                          {isGeneratingThisPhoto
                                            ? 'Generating recipe photo...'
                                            : 'Preparing recipe photo...'}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                )}

                                <div className="p-3.5 pb-0 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                      {slot} · {meal.cuisineStyle}
                                    </span>
                                    <span className="font-mono tabular-nums text-xs font-bold text-emerald-700">
                                      {formatPlanMoney(
                                        meal.estimatedCostPerServingGbp,
                                        activeCurrencySymbol
                                      )}
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => openRecipeModal(day.dayNumber, slot, false)}
                                    className="text-left text-sm font-bold text-slate-900 hover:text-emerald-800 leading-snug cursor-pointer"
                                  >
                                    {meal.title}
                                  </button>

                                  <div className="font-mono tabular-nums text-[11px] text-slate-600">
                                    {meal.caloriesKcal} kcal · P:{meal.proteinGrams}g · C:
                                    {meal.carbsGrams}g · F:{meal.fatGrams}g
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {meal.primaryProtein} · Prep {meal.prepMinutes}m · Cook{' '}
                                    {meal.cookMinutes}m
                                  </div>
                                </div>
                              </div>

                              <div className="px-3.5 pb-3 space-y-2">
                                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openRecipeModal(day.dayNumber, slot, false)}
                                    className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    Recipe &amp; Method
                                  </button>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => openRecipeModal(day.dayNumber, slot, true)}
                                      className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                                      title="Change or edit this meal"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleSaveRecipe(meal)}
                                      className={`p-1.5 rounded-md border cursor-pointer ${
                                        saved
                                          ? 'bg-amber-100 border-amber-400 text-amber-900'
                                          : 'border-slate-200 hover:bg-slate-100 text-slate-600'
                                      }`}
                                      title={saved ? 'Saved in Pro Recipes' : 'Save Recipe'}
                                    >
                                      {saved ? (
                                        <BookmarkCheck className="w-3.5 h-3.5" />
                                      ) : (
                                        <Bookmark className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                </div>

                                <p className="text-[10px] leading-snug text-slate-400 pt-1.5 border-t border-slate-100">
                                  Allergen notice: It is your responsibility to verify you are not
                                  allergic to any ingredients before consuming this meal as
                                  specified.
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* ===============================================================
              TAB B: WEEKLY SHOPPING LIST, COSTS & MONEY-SAVING TIPS
              =============================================================== */}
          {activeWorkspaceTab === 'shopping' && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      Itemised Weekly Shopping List &amp; Pack Costs
                    </h3>
                    <p className="text-xs text-slate-500">
                      Filter by category to view <strong>Herbs &amp; Spices</strong> separately from
                      main ingredients, and tick off items already in your kitchen.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        {
                          id: 'week1',
                          label: `Week 1 (${formatPlanMoney(dynamicShoppingTotals.week1SpendGbp, activeCurrencySymbol)})`,
                        },
                        {
                          id: 'week2',
                          label: `Week 2 (${formatPlanMoney(dynamicShoppingTotals.week2SpendGbp, activeCurrencySymbol)})`,
                        },
                        {
                          id: 'both',
                          label: `All 14 Days (${formatPlanMoney(dynamicShoppingTotals.total14DaySpendGbp, activeCurrencySymbol)})`,
                        },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setShoppingWeekFilter(f.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                          shoppingWeekFilter === f.id
                            ? 'bg-slate-950 text-amber-300'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Category Filter Bar: Separate Herbs & Spices vs Other Ingredients + Individual Aisles */}
                <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Category Filter
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-700">
                      {shoppingCategoryFilter === 'all' ? 'Adjusted Shopping Total:' : 'Filtered Unchecked Spend:'}{' '}
                      <strong className="text-emerald-800">
                        {formatPlanMoney(filteredRemainingSpendGbp, activeCurrencySymbol)}
                      </strong>
                      {herbsShoppingSummary.checkedHerbsCost > 0 &&
                        shoppingCategoryFilter !== 'exclude_herbs' &&
                        shoppingWeekFilter !== 'week2' && (
                          <span className="text-slate-500">
                            {' '}
                            · -{formatPlanMoney(herbsShoppingSummary.checkedHerbsCost, activeCurrencySymbol)}{' '}
                            herbs &amp; spices in cupboard
                          </span>
                        )}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShoppingCategoryFilter('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        shoppingCategoryFilter === 'all'
                          ? 'bg-slate-950 text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      All Items ({shoppingWeekItems.length})
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (shoppingWeekFilter === 'week2' && herbsShoppingSummary.weekHerbItemsCount === 0) {
                          setShoppingWeekFilter('both');
                        }
                        setShoppingCategoryFilter('herbs_only');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        shoppingCategoryFilter === 'herbs_only'
                          ? 'bg-amber-400 text-slate-950 border border-amber-500'
                          : 'bg-amber-50 border border-amber-300 text-amber-950 hover:bg-amber-100'
                      }`}
                    >
                      Herbs &amp; Spices Only ({herbsShoppingSummary.totalHerbsCount})
                    </button>

                    <button
                      type="button"
                      onClick={() => setShoppingCategoryFilter('exclude_herbs')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        shoppingCategoryFilter === 'exclude_herbs'
                          ? 'bg-emerald-800 text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Main Ingredients (Excl. Herbs &amp; Spices) (
                      {
                        shoppingWeekItems.filter((i) => i.category !== 'Herbs & Spices').length
                      }
                      )
                    </button>

                    {shoppingCategories
                      .filter((c) => c !== 'Herbs & Spices')
                      .map((cat) => {
                        const label = formatShoppingCategoryLabel(cat);
                        const count = shoppingWeekItems.filter(
                          (i) => formatShoppingCategoryLabel(i.category) === label
                        ).length;
                        if (count === 0 && shoppingCategoryFilter !== cat) return null;
                        const active =
                          shoppingCategoryFilter !== 'all' &&
                          shoppingCategoryFilter !== 'herbs_only' &&
                          shoppingCategoryFilter !== 'exclude_herbs' &&
                          formatShoppingCategoryLabel(shoppingCategoryFilter) === label;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setShoppingCategoryFilter(cat)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                              active
                                ? 'bg-slate-900 text-amber-300'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {label} ({count})
                          </button>
                        );
                      })}
                  </div>
                </div>

                {/* Spice Rack Quick-Check Bar when viewing All or Herbs & Spices */}
                {herbsShoppingSummary.totalHerbsCount > 0 &&
                  shoppingCategoryFilter !== 'exclude_herbs' && (
                    <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-slate-800">
                        <strong className="text-slate-950">
                          Cupboard Herbs &amp; Spices Check:
                        </strong>{' '}
                        {herbsShoppingSummary.totalHerbsCount} seasonings required ·{' '}
                        <strong className="font-mono tabular-nums text-emerald-900">
                          {formatPlanMoney(
                            herbsShoppingSummary.uncheckedHerbsCost,
                            activeCurrencySymbol
                          )}
                        </strong>{' '}
                        to buy ({herbsShoppingSummary.checkedHerbsCount}/
                        {herbsShoppingSummary.totalHerbsCount} ticked in cupboard
                        {herbsShoppingSummary.checkedHerbsCost > 0
                          ? ` · -${formatPlanMoney(herbsShoppingSummary.checkedHerbsCost, activeCurrencySymbol)} deducted from weekly total`
                          : ` · ${formatPlanMoney(herbsShoppingSummary.totalHerbsCost, activeCurrencySymbol)} if buying all jars`}
                        ).
                      </div>
                      <div className="flex items-center gap-2">
                        {shoppingCategoryFilter !== 'herbs_only' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (shoppingWeekFilter === 'week2') setShoppingWeekFilter('both');
                              setShoppingCategoryFilter('herbs_only');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-xs font-bold text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            View Herbs &amp; Spices Only
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleSetHerbsCheckedState(!herbsShoppingSummary.allHerbsChecked)
                          }
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {herbsShoppingSummary.allHerbsChecked
                            ? 'Untick Herbs & Spices'
                            : 'Tick All Owned in Cupboard'}
                        </button>
                      </div>
                    </div>
                  )}

                {shoppingWeekFilter === 'week2' && shoppingCategoryFilter === 'herbs_only' && (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-950">
                    <span>
                      <strong>
                        {formatPlanMoney(0, activeCurrencySymbol)} Week 2 Herb &amp; Spice Spend:
                      </strong>{' '}
                      All {herbsShoppingSummary.totalHerbsCount} herb &amp; spice jars from Week 1
                      carry over into Week 2 with plenty remaining.
                    </span>
                    <button
                      type="button"
                      onClick={() => setShoppingWeekFilter('week1')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-800 text-white font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Show Week 1 Herb &amp; Spice Jars
                    </button>
                  </div>
                )}

                {visibleShoppingCategories.map((cat) => {
                  const items = generatedPlan.shoppingList.filter((item) => {
                    if (item.category !== cat) return false;
                    if (shoppingWeekFilter === 'week1') return item.week1Quantity > 0;
                    if (shoppingWeekFilter === 'week2') return item.week2Quantity > 0;
                    return true;
                  });
                  if (items.length === 0) return null;

                  const isHerbsSection = cat === 'Herbs & Spices';
                  const rawCategorySubtotal = items.reduce((sum, item) => {
                    const c =
                      shoppingWeekFilter === 'week1'
                        ? item.week1CostGbp
                        : shoppingWeekFilter === 'week2'
                          ? item.week2CostGbp
                          : item.total14DayCostGbp;
                    return sum + c;
                  }, 0);
                  const categorySubtotal = items.reduce((sum, item) => {
                    if (checkedShopIds[item.id]) return sum;
                    const c =
                      shoppingWeekFilter === 'week1'
                        ? item.week1CostGbp
                        : shoppingWeekFilter === 'week2'
                          ? item.week2CostGbp
                          : item.total14DayCostGbp;
                    return sum + c;
                  }, 0);
                  const categoryOwnedDeduction =
                    Math.round(Math.max(0, rawCategorySubtotal - categorySubtotal) * 100) / 100;

                  return (
                    <div key={cat} className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h4
                          className={`text-xs font-bold uppercase tracking-wider ${
                            isHerbsSection ? 'text-amber-900' : 'text-slate-500'
                          }`}
                        >
                          {formatShoppingCategoryLabel(cat)} ({items.length})
                        </h4>
                        <span className="text-xs font-mono tabular-nums font-semibold text-slate-600">
                          Category Subtotal:{' '}
                          {formatPlanMoney(categorySubtotal, activeCurrencySymbol)}
                          {categoryOwnedDeduction > 0 && (
                            <span className="text-emerald-700">
                              {' '}
                              (-{formatPlanMoney(categoryOwnedDeduction, activeCurrencySymbol)}{' '}
                              owned)
                            </span>
                          )}
                        </span>
                      </div>
                      <div
                        className={`divide-y divide-slate-100 border rounded-xl overflow-hidden ${
                          isHerbsSection ? 'border-amber-300' : 'border-slate-200'
                        }`}
                      >
                        {items.map((item) => {
                          const checked = Boolean(checkedShopIds[item.id]);
                          const qty =
                            shoppingWeekFilter === 'week1'
                              ? item.week1Quantity
                              : shoppingWeekFilter === 'week2'
                                ? item.week2Quantity
                                : item.week1Quantity + item.week2Quantity;
                          const cost =
                            shoppingWeekFilter === 'week1'
                              ? item.week1CostGbp
                              : shoppingWeekFilter === 'week2'
                                ? item.week2CostGbp
                                : item.total14DayCostGbp;

                          return (
                            <div
                              key={item.id}
                              onClick={() => handleToggleShopChecked(item.id)}
                              className={`p-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-slate-50 opacity-60'
                                  : isHerbsSection
                                    ? 'bg-amber-50/25 hover:bg-amber-50/60'
                                    : 'bg-white hover:bg-slate-50/70'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <span
                                  className={`mt-0.5 w-4 h-4 rounded border inline-flex items-center justify-center text-[10px] font-bold shrink-0 ${
                                    checked
                                      ? 'bg-emerald-600 border-emerald-600 text-white'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  {checked ? '✓' : ''}
                                </span>
                                <div>
                                  <div
                                    className={`text-sm font-bold text-slate-900 ${
                                      checked ? 'line-through' : ''
                                    }`}
                                  >
                                    {item.name}{' '}
                                    <span className="font-normal text-xs text-slate-500">
                                      ({item.packSizeLabel})
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-emerald-800 mt-0.5">
                                    {item.bulkSavingNote}
                                  </div>
                                </div>
                              </div>

                              <div className="text-right font-mono tabular-nums shrink-0">
                                {checked ? (
                                  <>
                                    <div className="text-sm font-extrabold text-emerald-700">
                                      {formatPlanMoney(0, activeCurrencySymbol)}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      <span className="line-through">
                                        {formatPlanMoney(cost, activeCurrencySymbol)}
                                      </span>{' '}
                                      · In cupboard
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div className="text-sm font-extrabold text-slate-900">
                                      {formatPlanMoney(cost, activeCurrencySymbol)}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {qty}× {isHerbsSection ? 'jar' : 'pack'}
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Money-Saving Tips & Batch-Cooking Strategy Sidebar */}
              <div className="lg:col-span-4 space-y-4">
                <div className="bg-emerald-950 text-white rounded-2xl p-5 space-y-3 border border-emerald-700">
                  <div className="flex items-center gap-2 text-amber-300 text-xs font-mono uppercase font-bold">
                    <PiggyBank className="w-4 h-4 shrink-0" />
                    <span>Smart Money-Saving Tips</span>
                  </div>
                  <ul className="space-y-2.5 text-xs text-emerald-50 leading-relaxed">
                    {generatedPlan.moneySavingTips.map((tip, idx) => (
                      <li key={idx} className="pb-2.5 border-b border-emerald-800/70 last:border-none last:pb-0">
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                    14-Day Batch-Cooking Rhythm
                  </h4>
                  <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
                    {generatedPlan.batchCookingStrategy.map((step, idx) => (
                      <li key={idx}>• {step}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          )}

          {/* ===============================================================
              TAB C: CHEAPEST LOCAL STORES & INGREDIENT PRICE COMPARISON
              =============================================================== */}
          {activeWorkspaceTab === 'stores' && (
            <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Local Area Cheapest Supermarkets &amp; Ingredient Price Finder
                  </h3>
                  <p className="text-xs text-slate-600">
                    Comparing every ingredient in your 14-day meal plan across supermarkets near{' '}
                    <strong>
                      {storeComparison?.locationLabel || activeLocationDisplayLabel}
                    </strong>{' '}
                    ({activeCurrencyCode}).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {dietaryType === 'meat_eater' && (
                    <select
                      aria-label="Meat Cut Quality"
                      value={meatQualityTier}
                      disabled={isGeneratingPlan || isSearchingStores}
                      onChange={(e) =>
                        void handleChangeMeatQualityInResults(e.target.value as MeatQualityTier)
                      }
                      className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 cursor-pointer"
                    >
                      {MEAT_QUALITY_TIERS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.shortLabel}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={localAreaQuery}
                    onChange={(e) => setLocalAreaQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSearchLocalCheapestStores();
                      }
                    }}
                    placeholder="City, Suburb or Postcode (e.g. Sydney, Australia)"
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 w-56"
                  />
                  <button
                    type="button"
                    onClick={handleSearchLocalCheapestStores}
                    disabled={isSearchingStores}
                    className="px-4 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isSearchingStores ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>Comparing Prices...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                        <span>Update Area Prices</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {isSearchingStores && !storeComparison ? (
                <div className="py-12 text-center space-y-2">
                  <Loader2 className="w-7 h-7 animate-spin text-slate-900 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">
                    Searching local supermarkets and calculating basket totals for{' '}
                    {localAreaQuery || activeLocationDisplayLabel}...
                  </p>
                </div>
              ) : storeComparison ? (
                <>
                  {/* Split-Shop Highlight Banner */}
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs font-bold uppercase tracking-wider text-emerald-900 flex flex-wrap items-center gap-2">
                        <span>
                          Best Local Basket Strategy · {storeComparison.locationLabel}
                        </span>
                        {dietaryType === 'meat_eater' && (
                          <span className="font-mono text-[11px] text-emerald-800">
                            ·{' '}
                            {MEAT_QUALITY_TIERS.find(
                              (t) =>
                                t.id === (storeComparison.meatQualityTier || meatQualityTier)
                            )?.shortLabel || 'Everyday Value'}
                          </span>
                        )}
                        {(isSearchingStores || isGeneratingPlan) && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 normal-case">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Recalculating...</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-emerald-950">
                        {storeComparison.smartSplitShopSummary}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-xs text-emerald-800">Split-Shop Week 1</div>
                      <div className="text-xl font-extrabold text-emerald-950">
                        {formatPlanMoney(
                          storeComparison.smartSplitShopWeekGbp,
                          storeComparison.currencySymbol || activeCurrencySymbol
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Regional Stocked Produce & Meat Cut Assumptions */}
                  {storeComparison.localProduceAssumptions &&
                    storeComparison.localProduceAssumptions.length > 0 && (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-900">
                          Local Supermarket Produce &amp; Cut Assumptions (
                          {storeComparison.locationLabel})
                        </div>
                        <ul className="space-y-1 text-xs text-slate-700">
                          {storeComparison.localProduceAssumptions.map((note, nIdx) => (
                            <li key={nIdx}>• {note}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                  {/* Store Ranking Cards (Clickable to view & download single-supermarket shopping list) */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span>
                        Click any supermarket card below to switch from price comparison to that
                        supermarket&apos;s dedicated shopping list.
                      </span>
                      {selectedStoreForList && (
                        <button
                          type="button"
                          onClick={() => setSelectedStoreForList(null)}
                          className="text-xs font-bold text-sky-700 hover:text-sky-900 underline cursor-pointer"
                        >
                          Show All Supermarkets Comparison
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {storeComparison.stores.map((st, idx) => {
                        const isSelectedStore = selectedStoreForList === st.storeName;
                        const storeSym = storeComparison.currencySymbol || activeCurrencySymbol;
                        return (
                          <button
                            key={st.storeName}
                            type="button"
                            onClick={() =>
                              setSelectedStoreForList((prev) =>
                                prev === st.storeName ? null : st.storeName
                              )
                            }
                            className={`text-left w-full p-4 rounded-xl border transition-all cursor-pointer space-y-2.5 ${
                              isSelectedStore
                                ? 'border-2 border-slate-950 ring-2 ring-emerald-500/40 bg-emerald-50/70 shadow-sm'
                                : idx === 0
                                  ? 'border-2 border-emerald-600 bg-emerald-50/30 hover:border-emerald-700 hover:shadow-sm'
                                  : 'border-slate-200 bg-white hover:border-slate-400 hover:shadow-sm'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3 min-w-0">
                                <SupermarketLogo storeName={st.storeName} size="md" />
                                <div className="min-w-0">
                                  <div className="text-base font-extrabold text-slate-900 truncate">
                                    #{idx + 1} {st.storeName}
                                  </div>
                                  <div className="text-xs text-slate-500 leading-snug">
                                    {st.branchSummary} · {st.distanceNote}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right font-mono tabular-nums shrink-0">
                                <div className="text-base font-extrabold text-slate-900">
                                  {formatPlanMoney(st.week1BasketGbp, storeSym)}
                                </div>
                                <div className="text-[11px] text-slate-500">Week 1</div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-2 border-t border-slate-200/80">
                              <span className="text-slate-600">
                                14-Day Total:{' '}
                                <strong>{formatPlanMoney(st.fourteenDayBasketGbp, storeSym)}</strong>
                              </span>
                              {st.vsAverageSavingGbp > 0 && (
                                <span className="text-emerald-700 font-bold">
                                  Saves {formatPlanMoney(st.vsAverageSavingGbp, storeSym)}
                                </span>
                              )}
                            </div>

                            {st.stockedProduceAssumptions &&
                              st.stockedProduceAssumptions.length > 0 && (
                                <div className="text-[11px] text-slate-600 space-y-0.5 pt-1 border-t border-slate-100">
                                  {st.stockedProduceAssumptions.slice(0, 2).map((line, lIdx) => (
                                    <div key={lIdx} className="truncate">
                                      • {line}
                                    </div>
                                  ))}
                                </div>
                              )}

                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[11px] text-slate-600 line-clamp-1">
                                {st.highlightStrengths}
                              </p>
                              <span
                                className={`text-[11px] font-bold shrink-0 ${
                                  isSelectedStore ? 'text-emerald-800' : 'text-sky-700'
                                }`}
                              >
                                {isSelectedStore ? 'Selected ✓' : 'View List →'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Single Selected Supermarket Shopping List OR Multi-Supermarket Comparison Breakdown */}
                  {selectedStoreForList ? (
                    (() => {
                      const storeSym = storeComparison.currencySymbol || activeCurrencySymbol;
                      const activeStoreObj =
                        storeComparison.stores.find((s) => s.storeName === selectedStoreForList) ||
                        null;
                      const planShoppingByName = new Map(
                        (generatedPlan?.shoppingList || []).map((it) => [
                          it.name.trim().toLowerCase(),
                          it,
                        ])
                      );
                      const storeListRows = storeComparison.ingredientPrices.map((row, idx) => {
                        const matched = planShoppingByName.get(
                          row.ingredientName.trim().toLowerCase()
                        );
                        const unitPrice = Number(
                          row.pricesByStore[selectedStoreForList] ?? row.cheapestPriceGbp ?? 0
                        );
                        const week1Qty = matched ? matched.week1Quantity : 1;
                        const week2Qty = matched ? matched.week2Quantity : 1;
                        return {
                          id: matched?.id || `store_row_${idx}`,
                          matchedPlanId: matched?.id || null,
                          category: matched
                            ? formatShoppingCategoryLabel(matched.category)
                            : 'Grocery & Pantry',
                          ingredientName: row.ingredientName,
                          packSizeLabel: row.packSizeLabel,
                          week1Qty,
                          week2Qty,
                          unitPrice,
                          week1Subtotal: Math.round(unitPrice * week1Qty * 100) / 100,
                          checked: matched ? Boolean(checkedShopIds[matched.id]) : false,
                        };
                      });

                      return (
                        <div className="space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                            <div className="flex items-center gap-3">
                              <SupermarketLogo storeName={selectedStoreForList} size="md" />
                              <div>
                                <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                                  {selectedStoreForList} Shopping List ({storeListRows.length} Items)
                                </h4>
                                <p className="text-xs text-slate-600">
                                  {activeStoreObj
                                    ? `${activeStoreObj.branchSummary} · Est. Week 1: ${formatPlanMoney(activeStoreObj.week1BasketGbp, storeSym)} · 14-Day: ${formatPlanMoney(activeStoreObj.fourteenDayBasketGbp, storeSym)}`
                                    : `Tailored shopping list for ${selectedStoreForList}`}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedStoreForList(null)}
                                className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Back to Comparison
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDownloadStoreShoppingExcel(selectedStoreForList)
                                }
                                disabled={isExportingXlsx}
                                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                              >
                                {isExportingXlsx ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                ) : (
                                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>Download {selectedStoreForList} Shopping List (.XLSX)</span>
                              </button>
                            </div>
                          </div>

                          <div className="overflow-x-auto border border-slate-200 rounded-xl">
                            <table className="w-full text-xs text-left border-collapse">
                              <thead>
                                <tr className="bg-slate-950 text-white">
                                  <th className="p-2.5 font-semibold w-12 text-center">Bought</th>
                                  <th className="p-2.5 font-semibold">Category</th>
                                  <th className="p-2.5 font-semibold">Ingredient (Pack Size)</th>
                                  <th className="p-2.5 font-semibold text-right">Wk 1 Qty</th>
                                  <th className="p-2.5 font-semibold text-right">Wk 2 Qty</th>
                                  <th className="p-2.5 font-semibold text-right">
                                    {selectedStoreForList} Pack
                                  </th>
                                  <th className="p-2.5 font-semibold text-right">Wk 1 Total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200">
                                {storeListRows.map((row) => (
                                  <tr
                                    key={row.id}
                                    className={
                                      row.checked
                                        ? 'bg-emerald-50/50 text-slate-400'
                                        : 'hover:bg-slate-50 text-slate-800'
                                    }
                                  >
                                    <td className="p-2.5 text-center">
                                      {row.matchedPlanId ? (
                                        <input
                                          type="checkbox"
                                          checked={row.checked}
                                          onChange={() =>
                                            handleToggleShopChecked(row.matchedPlanId!)
                                          }
                                          aria-label={`Mark ${row.ingredientName} as bought`}
                                          className="w-4 h-4 accent-emerald-700 cursor-pointer"
                                        />
                                      ) : (
                                        <span className="text-slate-300">—</span>
                                      )}
                                    </td>
                                    <td className="p-2.5 text-[11px] font-semibold text-slate-500">
                                      {row.category}
                                    </td>
                                    <td
                                      className={`p-2.5 font-semibold ${
                                        row.checked ? 'line-through text-slate-400' : 'text-slate-900'
                                      }`}
                                    >
                                      {row.ingredientName}{' '}
                                      <span className="font-normal text-slate-500">
                                        ({row.packSizeLabel})
                                      </span>
                                    </td>
                                    <td className="p-2.5 font-mono tabular-nums text-right">
                                      {row.week1Qty}x
                                    </td>
                                    <td className="p-2.5 font-mono tabular-nums text-right">
                                      {row.week2Qty}x
                                    </td>
                                    <td className="p-2.5 font-mono tabular-nums text-right font-semibold text-slate-800">
                                      {formatPlanMoney(row.unitPrice, storeSym)}
                                    </td>
                                    <td className="p-2.5 font-mono tabular-nums text-right font-extrabold text-emerald-800">
                                      {formatPlanMoney(row.week1Subtotal, storeSym)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Tip: Click <strong>Download {selectedStoreForList} Shopping List (.XLSX)</strong> above to open an Excel checklist with a clickable{' '}
                            <strong>Collected?</strong> column so you can tick off every purchase in-store.
                          </p>
                        </div>
                      );
                    })()
                  ) : (
                    /* Item-by-Item Ingredient Price Comparison Table */
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900">
                            Per-Ingredient Pack Price Breakdown Across Local Supermarkets
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Download an Excel (.xlsx) checklist to tick off purchases in-store, or click any supermarket box above for a store-specific list.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDownloadStoreShoppingExcel(null)}
                          disabled={isExportingXlsx}
                          className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                        >
                          {isExportingXlsx ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>Download Shopping List (.XLSX)</span>
                        </button>
                      </div>
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-xs text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-950 text-white">
                              <th className="p-2.5 font-semibold">Ingredient (Pack Size)</th>
                              <th className="p-2.5 font-semibold">Cheapest At</th>
                              {storeComparison.stores.map((s) => (
                                <th key={s.storeName} className="p-2.5 font-semibold text-right">
                                  {s.storeName}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {storeComparison.ingredientPrices.map((row, rIdx) => {
                              const storeSym =
                                storeComparison.currencySymbol || activeCurrencySymbol;
                              return (
                                <tr key={rIdx} className="hover:bg-slate-50">
                                  <td className="p-2.5 font-semibold text-slate-900">
                                    {row.ingredientName}{' '}
                                    <span className="font-normal text-slate-500">
                                      ({row.packSizeLabel})
                                    </span>
                                  </td>
                                  <td className="p-2.5 font-bold text-emerald-800">
                                    {row.cheapestStore} (
                                    {formatPlanMoney(row.cheapestPriceGbp, storeSym)})
                                  </td>
                                  {storeComparison.stores.map((s) => {
                                    const val =
                                      row.pricesByStore[s.storeName] || row.cheapestPriceGbp;
                                    const isLowest = val <= row.cheapestPriceGbp + 0.005;
                                    return (
                                      <td
                                        key={s.storeName}
                                        className={`p-2.5 font-mono tabular-nums text-right ${
                                          isLowest
                                            ? 'font-extrabold text-emerald-700 bg-emerald-50/50'
                                            : 'text-slate-700'
                                        }`}
                                      >
                                        {formatPlanMoney(val, storeSym)}
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Web Grounding Sources if returned by Google Search Grounding */}
                  {storeComparison.groundingSources.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Verified Local Store Web Sources
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {storeComparison.groundingSources.map((src, idx) => (
                          <a
                            key={idx}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-sky-700 hover:underline bg-sky-50 border border-sky-200 rounded-md px-2.5 py-1"
                          >
                            {src.title}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : null}
            </section>
          )}
        </div>
      )}

      {/* =====================================================================
          SAVED PRO RECIPES VAULT (ALWAYS ACCESSIBLE WHEN TAB SELECTED OR NON-EMPTY)
          ===================================================================== */}
      {(activeWorkspaceTab === 'saved_recipes' || (!generatedPlan && savedRecipes.length > 0)) && (
        <section
          id="pro-saved-recipes-section"
          className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Your Saved Pro Recipes Library ({savedRecipes.length})
              </h3>
              <p className="text-xs text-slate-500">
                Keep your favourite generated or edited meals and slot them into any day of your
                14-day plan.
              </p>
            </div>
          </div>

          {savedRecipes.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No saved recipes yet — click the bookmark icon on any meal in your 14-day planner to
              save it here.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savedRecipes.map((rec) => {
                const savedPhotoUrl = getDishPhotoForRecipe(rec);
                return (
                <div
                  key={rec.id}
                  className="rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between bg-white"
                >
                  {savedPhotoUrl && (
                    <div className="relative w-full aspect-video bg-slate-900 overflow-hidden">
                      <img
                        src={savedPhotoUrl}
                        alt={rec.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={() => handleBrokenDishImage(rec, savedPhotoUrl)}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-bold uppercase">
                        {rec.slot} · {rec.cuisineStyle}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-emerald-700">
                        {formatPlanMoney(
                          rec.estimatedCostPerServingGbp,
                          rec.currencySymbol || activeCurrencySymbol
                        )}{' '}
                        / serving
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900">{rec.title}</h4>
                    <div className="font-mono tabular-nums text-xs text-slate-600">
                      {rec.caloriesKcal} kcal · P:{rec.proteinGrams}g · C:{rec.carbsGrams}g · F:
                      {rec.fatGrams}g
                      {rec.savedAtIso ? ` · Saved ${formatDateDdMmYyyy(rec.savedAtIso)}` : ''}
                    </div>
                    <p className="text-[10px] leading-snug text-slate-400 pt-1">
                      Allergen notice: You are responsible for ensuring you are not allergic to any
                      listed ingredients before consuming this meal as specified.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    {generatedPlan && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-slate-600">Use on:</span>
                        {[1, 2, 3, 8].map((dNum) => (
                          <button
                            key={dNum}
                            type="button"
                            onClick={() => handleSlotSavedRecipeIntoDay(rec, dNum)}
                            className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-900 hover:text-white text-xs font-semibold cursor-pointer"
                          >
                            Day {dNum}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedRecipe(rec.id)}
                      className="p-1.5 rounded hover:bg-rose-50 text-rose-600 cursor-pointer"
                      title="Remove saved recipe"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* =====================================================================
          MODAL: FULL RECIPE, COOKING METHOD, INLINE EDIT & AI SWAP MEAL
          ===================================================================== */}
      {activeModalDay && activeModalRecipe && selectedDayAndSlot && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="sticky top-0 bg-slate-950 text-white px-5 py-4 flex items-center justify-between gap-3 z-10">
              <div>
                <div className="text-xs font-mono text-amber-300 uppercase">
                  {activeModalDay.dayLabel} · {activeModalRecipe.slot} ·{' '}
                  {activeModalRecipe.cuisineStyle}
                </div>
                <h3 className="text-base sm:text-lg font-bold text-white leading-snug">
                  {activeModalRecipe.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDayAndSlot(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
                aria-label="Close recipe modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {(() => {
                const modalDishKey = getDishPhotoCacheKey(activeModalRecipe);
                const isModalPhotoGenerating = Boolean(generatingDishImageKeys[modalDishKey]);
                const hasModalPhotoFailed = Boolean(failedDishImageKeys[modalDishKey]);
                if (activeModalDishPhotoUrl) {
                  return (
                    <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                      <img
                        src={activeModalDishPhotoUrl}
                        alt={activeModalRecipe.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          handleBrokenDishImage(activeModalRecipe, activeModalDishPhotoUrl)
                        }
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 py-3 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-100 font-medium truncate">
                          {activeModalRecipe.cuisineStyle} · {activeModalRecipe.primaryProtein}
                        </span>
                        <button
                          type="button"
                          disabled={isModalPhotoGenerating}
                          onClick={() =>
                            void requestDishImageForMeal(activeModalRecipe, {
                              forceRegenerate: true,
                            })
                          }
                          className="px-2.5 py-1 rounded-md bg-black/60 hover:bg-black/80 border border-white/20 text-[11px] font-semibold text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {isModalPhotoGenerating ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3 h-3" />
                          )}
                          <span>{isModalPhotoGenerating ? 'Updating...' : 'Regenerate Photo'}</span>
                        </button>
                      </div>
                    </div>
                  );
                }
                return (
                  <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-slate-200 bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 px-5 py-6 text-white flex flex-col items-center justify-center gap-2.5 text-center">
                    {hasModalPhotoFailed ? (
                      <>
                        <ChefHat className="w-8 h-8 text-amber-300" />
                        <div className="text-sm font-bold text-white">{activeModalRecipe.title}</div>
                        <button
                          type="button"
                          onClick={() =>
                            void requestDishImageForMeal(activeModalRecipe, {
                              forceRegenerate: true,
                            })
                          }
                          className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Generate Meal Photo</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <Loader2 className="w-7 h-7 text-amber-300 animate-spin" />
                        <div className="text-sm font-bold text-white">
                          Generating photo for {activeModalRecipe.title}...
                        </div>
                        <p className="text-xs text-slate-300">
                          {activeModalRecipe.cuisineStyle} · {activeModalRecipe.primaryProtein}
                        </p>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* Macro + Cost Strip */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] uppercase text-slate-500 font-bold">Calories</div>
                  <div className="font-mono tabular-nums text-sm font-extrabold text-slate-900">
                    {activeModalRecipe.caloriesKcal}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] uppercase text-slate-500 font-bold">Protein</div>
                  <div className="font-mono tabular-nums text-sm font-extrabold text-emerald-700">
                    {activeModalRecipe.proteinGrams}g
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] uppercase text-slate-500 font-bold">Carbs</div>
                  <div className="font-mono tabular-nums text-sm font-extrabold text-slate-900">
                    {activeModalRecipe.carbsGrams}g
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] uppercase text-slate-500 font-bold">Fat</div>
                  <div className="font-mono tabular-nums text-sm font-extrabold text-slate-900">
                    {activeModalRecipe.fatGrams}g
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] uppercase text-slate-500 font-bold">Prep+Cook</div>
                  <div className="font-mono tabular-nums text-sm font-extrabold text-slate-900">
                    {activeModalRecipe.prepMinutes + activeModalRecipe.cookMinutes}m
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] uppercase text-emerald-800 font-bold">
                    Portion {activeCurrencySymbol}
                  </div>
                  <div className="font-mono tabular-nums text-sm font-extrabold text-emerald-800">
                    {formatPlanMoney(
                      activeModalRecipe.estimatedCostPerServingGbp,
                      activeCurrencySymbol
                    )}
                  </div>
                </div>
              </div>

              {/* Money-Saving Cue */}
              <div className="grid grid-cols-1 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950">
                  <strong className="flex items-center gap-1 text-emerald-900 mb-0.5">
                    <PiggyBank className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>Cost &amp; Batch-Prep Tip</span>
                  </strong>
                  {activeModalRecipe.moneySavingTip}
                </div>
              </div>

              {/* Action Toolbar: Save Recipe, Edit Inline, Sync to Schedule */}
              <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-slate-200">
                <button
                  type="button"
                  onClick={() => handleToggleSaveRecipe(activeModalRecipe)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    isRecipeSaved(activeModalRecipe)
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {isRecipeSaved(activeModalRecipe) ? (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Saved in Pro Recipes</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-3.5 h-3.5 shrink-0" />
                      <span>Save Recipe</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsEditingRecipeInline((prev) => !prev)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEditingRecipeInline ? 'View Read-Only Recipe' : 'Edit / Customise Recipe'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openPersonalMealLogPrompt(activeModalDay, activeModalRecipe)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Utensils className="w-3.5 h-3.5 shrink-0" />
                  <span>+Log to Personal Meal Log</span>
                </button>
              </div>

              {lastLoggedPersonalMealNotice && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      Recorded <strong>{lastLoggedPersonalMealNotice.mealTitle}</strong> for{' '}
                      <strong className="font-mono tabular-nums">
                        {formatDateDdMmYyyy(lastLoggedPersonalMealNotice.dateIso)}
                      </strong>{' '}
                      ({lastLoggedPersonalMealNotice.mealSlot} ·{' '}
                      {lastLoggedPersonalMealNotice.timeLabel}) in your Personal &amp; Network
                      Shared Meal Log.
                    </span>
                  </div>
                  {onNavigateToBasicMealTracker && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDayAndSlot(null);
                        onNavigateToBasicMealTracker();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      View in Personal Meal Log →
                    </button>
                  )}
                </div>
              )}

              {isEditingRecipeInline ? (
                <div className="space-y-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Customise Recipe Title, Macros, Ingredients &amp; Cooking Method
                  </div>
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">Meal Title</span>
                    <input
                      type="text"
                      value={editDraftTitle}
                      onChange={(e) => setEditDraftTitle(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-900"
                    />
                  </label>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">
                        Cost ({activeCurrencySymbol})
                      </span>
                      <input
                        type="number"
                        step="0.05"
                        value={editDraftCost}
                        onChange={(e) => setEditDraftCost(e.target.value)}
                        className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">Calories</span>
                      <input
                        type="number"
                        value={editDraftCalories}
                        onChange={(e) => setEditDraftCalories(e.target.value)}
                        className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">Protein (g)</span>
                      <input
                        type="number"
                        value={editDraftProtein}
                        onChange={(e) => setEditDraftProtein(e.target.value)}
                        className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">Carbs (g)</span>
                      <input
                        type="number"
                        value={editDraftCarbs}
                        onChange={(e) => setEditDraftCarbs(e.target.value)}
                        className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">Fat (g)</span>
                      <input
                        type="number"
                        value={editDraftFat}
                        onChange={(e) => setEditDraftFat(e.target.value)}
                        className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">
                      Ingredients (one per line: Name | Quantity | Cost)
                    </span>
                    <textarea
                      rows={4}
                      value={editDraftIngredientsText}
                      onChange={(e) => setEditDraftIngredientsText(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">
                      Cooking Method Steps (one step per line)
                    </span>
                    <textarea
                      rows={4}
                      value={editDraftStepsText}
                      onChange={(e) => setEditDraftStepsText(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                    />
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyEditToAllMatchingDays}
                      onChange={(e) => setApplyEditToAllMatchingDays(e.target.checked)}
                    />
                    <span>Update all matching batch-cooked days using this recipe</span>
                  </label>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingRecipeInline(false)}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveInlineRecipeChanges}
                      className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Save Recipe Changes
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Ingredients List (Separated into Main Ingredients & Herbs/Spices) */}
                  <div className="space-y-3">
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                        <Utensils className="w-3.5 h-3.5 text-slate-600" />
                        <span>Core Ingredients (1 Serving)</span>
                      </h4>
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                        {activeModalRecipe.ingredients
                          .filter((ing) => ing.category !== 'Herbs & Spices')
                          .map((ing, idx) => (
                            <div
                              key={idx}
                              className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-semibold text-slate-900">{ing.name}</span>
                              <span className="font-mono tabular-nums text-slate-600">
                                {ing.quantityLabel} ·{' '}
                                {formatPlanMoney(ing.estimatedPortionCostGbp, activeCurrencySymbol)}
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>

                    {activeModalRecipe.ingredients.some(
                      (ing) => ing.category === 'Herbs & Spices'
                    ) && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                          <span>Herbs &amp; Spices Required (Included in Shopping List)</span>
                        </h4>
                        <div className="divide-y divide-amber-100 border border-amber-300 bg-amber-50/30 rounded-xl">
                          {activeModalRecipe.ingredients
                            .filter((ing) => ing.category === 'Herbs & Spices')
                            .map((ing, idx) => (
                              <div
                                key={idx}
                                className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="font-semibold text-slate-900">{ing.name}</span>
                                <span className="font-mono tabular-nums text-slate-600">
                                  {ing.quantityLabel} ·{' '}
                                  {formatPlanMoney(
                                    ing.estimatedPortionCostGbp,
                                    activeCurrencySymbol
                                  )}
                                </span>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Step-by-Step Cooking Method */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-amber-600" />
                      <span>Step-by-Step Cooking Method</span>
                    </h4>
                    <ol className="space-y-2 text-xs sm:text-sm text-slate-700 list-decimal pl-5 leading-relaxed">
                      {activeModalRecipe.cookingMethodSteps.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ol>
                  </div>

                  {/* Discreet Allergen & Ingredient Responsibility Disclaimer */}
                  <div className="flex items-start gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-500">
                    <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>
                      It is your responsibility to check every listed ingredient, seasoning, and
                      pack label to ensure you are not allergic to any ingredient before preparing
                      or consuming this meal as the recipe specifies.
                    </span>
                  </div>
                </>
              )}

              {/* AI Swap / Change Meal Box */}
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-300 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-900">
                    Want a different dish for this {activeModalRecipe.slot}? Swap it with AI:
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={customSwapPrompt}
                    onChange={(e) => setCustomSwapPrompt(e.target.value)}
                    placeholder="Optional: e.g. 'Quick 10-min Chinese stir-fry' or 'Higher protein British dish'"
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={handleAiSwapMeal}
                    disabled={isSwappingMeal}
                    className="px-4 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 disabled:opacity-60 text-amber-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isSwappingMeal ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>Generating Swap...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                        <span>AI Swap Meal</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: +LOG TO PERSONAL MEAL LOG (DAY & MEAL TIME PROMPT)
          ===================================================================== */}
      {personalLogPromptTarget && (
        <div
          className="fixed inset-0 z-60 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="log-personal-meal-modal-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full overflow-hidden shadow-2xl">
            <div className="bg-slate-950 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                  AI Meal Scanner · Personal Meal Log
                </div>
                <h3
                  id="log-personal-meal-modal-title"
                  className="text-base font-bold text-white leading-snug"
                >
                  Save Meal to Personal Meal Log
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPersonalLogPromptTarget(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
                aria-label="Close save meal prompt"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs font-bold text-slate-900">
                  {personalLogPromptTarget.meal.title}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-600">
                  {personalLogPromptTarget.meal.caloriesKcal} kcal · P:
                  {personalLogPromptTarget.meal.proteinGrams}g · C:
                  {personalLogPromptTarget.meal.carbsGrams}g · F:
                  {personalLogPromptTarget.meal.fatGrams}g
                </div>
                <p className="text-[11px] text-emerald-800 pt-1">
                  Assumed from your 7/14-Day Planner:{' '}
                  <strong>
                    Day {personalLogPromptTarget.day.dayNumber} (
                    {formatDateDdMmYyyy(resolvePlannerDayDateIso(personalLogPromptTarget.day))}) ·{' '}
                    {personalLogPromptTarget.meal.slot}
                  </strong>
                  . Adjust below if saving for a different day or meal time.
                </p>
              </div>

              <div className="space-y-3">
                {generatedPlan && generatedPlan.days.length > 0 && (
                  <label className="block">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Planner Day Selection</span>
                    </span>
                    <select
                      value={String(personalLogPlannerDayNumber)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === 'custom') {
                          setPersonalLogPlannerDayNumber('custom');
                          return;
                        }
                        const dayNum = Number(raw);
                        setPersonalLogPlannerDayNumber(dayNum);
                        const matchedDay = generatedPlan.days.find((d) => d.dayNumber === dayNum);
                        if (matchedDay) {
                          setPersonalLogDateIso(resolvePlannerDayDateIso(matchedDay));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 font-mono tabular-nums"
                    >
                      {generatedPlan.days.map((d) => {
                        const dIso = resolvePlannerDayDateIso(d);
                        return (
                          <option key={d.dayNumber} value={String(d.dayNumber)}>
                            Day {d.dayNumber} · {formatDateDdMmYyyy(dIso)}
                            {d.dayNumber === personalLogPromptTarget.day.dayNumber
                              ? ' (Planner Entry Day)'
                              : ''}
                          </option>
                        );
                      })}
                      <option value="custom">Custom Calendar Date</option>
                    </select>
                  </label>
                )}

                <div>
                  <span className="block text-xs font-semibold text-slate-800 mb-1">
                    Date to Log Meal (DD-MM-YYYY)
                  </span>
                  <UkDateInput
                    value={personalLogDateIso}
                    onChange={(e) => {
                      const nextIso = e.target.value;
                      setPersonalLogDateIso(nextIso);
                      if (generatedPlan) {
                        const matchDay = generatedPlan.days.find(
                          (d) => resolvePlannerDayDateIso(d) === nextIso
                        );
                        setPersonalLogPlannerDayNumber(matchDay ? matchDay.dayNumber : 'custom');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                    aria-label="Date to save meal in Personal Meal Log"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1">
                      <Utensils className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Meal Time / Category</span>
                    </span>
                    <select
                      value={personalLogMealSlot}
                      onChange={(e) => {
                        const nextSlot = e.target.value as MealSlotType;
                        setPersonalLogMealSlot(nextSlot);
                        if (!hasEditedPersonalLogClock) {
                          setPersonalLogTimeLabel(defaultClockTimeForMealSlot(nextSlot));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                    >
                      {(
                        [
                          'Breakfast',
                          'Mid-Morning Fuel',
                          'Lunch',
                          'Pre/Post-Workout',
                          'Dinner',
                          'Snack',
                        ] as MealSlotType[]
                      ).map((slotOpt) => (
                        <option key={slotOpt} value={slotOpt}>
                          {slotOpt}
                          {slotOpt === personalLogPromptTarget.meal.slot ? ' (Assumed)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1">
                      <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Time of Day</span>
                    </span>
                    <input
                      type="time"
                      value={personalLogTimeLabel}
                      onChange={(e) => {
                        setHasEditedPersonalLogClock(true);
                        setPersonalLogTimeLabel(e.target.value);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono tabular-nums font-semibold text-slate-900"
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setPersonalLogPromptTarget(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSaveToPersonalMealLog}
                  disabled={isSavingToPersonalLog}
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSavingToPersonalLog ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Save to Personal Meal Log</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: RESET MEAL PLANNER CONFIRMATION
          ===================================================================== */}
      {isResetPlannerModalOpen && (
        <div
          className="fixed inset-0 z-60 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-meal-planner-modal-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full overflow-hidden shadow-2xl">
            <div className="bg-slate-950 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-rose-400 shrink-0" />
                <h3
                  id="reset-meal-planner-modal-title"
                  className="text-base font-bold text-white leading-snug"
                >
                  Reset Meal Planner?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsResetPlannerModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
                aria-label="Close reset confirmation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">
                Are you sure you want to reset your food preferences? This will restore your dietary
                type, allergies, avoided food groups, preferred cuisine styles, and meat &amp; fish
                selections to their defaults, and clear your current generated 14-day meal plan &amp;
                shopping list.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsResetPlannerModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmResetMealPlanner}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Yes, Reset Food Preferences</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* =====================================================================
          MODAL: TEMPORARY GEOGRAPHICAL LOCATION EXPLANATION (GENERATE PLAN)
          ===================================================================== */}
      {isLocationConsentModalOpen && (
        <div
          className="fixed inset-0 z-60 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="meal-planner-location-consent-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full overflow-hidden shadow-2xl">
            <div className="bg-slate-950 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                <h3
                  id="meal-planner-location-consent-title"
                  className="text-base font-bold text-white leading-snug"
                >
                  Temporary Geographical Location Access
                </h3>
              </div>
              <button
                type="button"
                onClick={() => handleResolveLocationConsent('cancel')}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
                aria-label="Close location request"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-950 leading-relaxed">
                Your geographical location is needed to{' '}
                <strong>Find Local Supermarket Costs and Stock Availability only</strong>.
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                This temporary access is only used to match your 14-day meal planner to nearby
                supermarkets, local ingredient prices, and stocked produce. If you prefer not to
                share your location, you can continue without it and enter a town, city, or postcode
                manually.
              </p>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => handleResolveLocationConsent('skip')}
                  className="px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Continue Without Location
                </button>
                <button
                  type="button"
                  onClick={() => handleResolveLocationConsent('allow')}
                  className="px-4 py-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5 shrink-0" />
                  <span>Allow Temporary Location &amp; Generate</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
