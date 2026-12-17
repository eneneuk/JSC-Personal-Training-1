import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  MASTER_RECIPES,
  OTHER_SHELLFISH_VARIETIES,
  SPICE_CATALOG,
  inferServerMeatDescription,
  resolveMeatCutMetadata,
  sp,
  type DietaryType,
  type FitnessGoalId,
  type IngredientCategory,
  type MasterRecipeTemplate,
  type MealSlot,
  type MeatPref,
  type RecipeIngredientDef,
} from './mealTrackerProCatalog';
import {
  consumeFairUsageQuota,
  getFairUsageSnapshot,
  resolveQuotaPlanTier,
  resolveQuotaUserKey,
} from './fairUsageQuota';
import {
  MEAT_QUALITY_LABELS,
  MEAT_QUALITY_MULTIPLIER,
  applyMeatCutQualityPrefix,
  formatMoneyText,
  localizeNonMeatIngredientName,
  localizeTitleAndCopy,
  normaliseMeatQualityTier,
  resolveMealPlannerLocation,
  type MeatQualityTier,
  type ResolvedLocationProfile,
} from './mealPlannerLocalization';

interface CuisinePref {
  styleId: string;
  label: string;
  level: 'high' | 'medium' | 'occasional';
}

interface QuestionnairePayload {
  fitnessGoal?: FitnessGoalId | string;
  primaryGoal?: string;
  dietaryType?: DietaryType | string;
  dietaryFramework?: string;
  bodyWeightKg?: number;
  trainingDaysPerWeek?: number;
  targetCaloriesKcal?: number;
  dailyCaloriesTarget?: number;
  allergies?: string[];
  avoidedFoodGroups?: string[];
  customExclusionsText?: string;
  dislikedIngredients?: string;
  cuisinePreferences?: Array<CuisinePref | string>;
  meatPreferences?: MeatPref[];
  meatQualityTier?: MeatQualityTier | string;
  plannerLocation?: {
    latitude?: number;
    longitude?: number;
    locationQuery?: string;
    countryCode?: string;
  };
  householdAdults?: number;
}

const CUISINE_LABELS_BY_ID: Record<string, string> = {
  traditional_british: 'Traditional British',
  italian: 'Italian',
  indian: 'Indian',
  chinese: 'Chinese',
  mediterranean: 'Mediterranean',
  mexican: 'Mexican',
  thai_asian: 'Thai & South-East Asian',
  greek: 'Greek',
  middle_eastern: 'Middle Eastern',
  american_grill: 'American Smokehouse & Grill',
};

function stripJsonFences(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

async function withAiTimeout<T>(promise: Promise<T>, timeoutMs = 5500): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`AI call timed out after ${timeoutMs}ms`)),
      timeoutMs
    );
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

let primaryModelCooldownUntilMs = 0;
let liteModelCooldownUntilMs = 0;
let searchGroundingCooldownUntilMs = 0;

function isGeminiQuotaOrRateError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err || '');
  return (
    msg.includes('429') ||
    msg.includes('402') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.toLowerCase().includes('prepayment credits') ||
    msg.toLowerCase().includes('quota') ||
    msg.toLowerCase().includes('rate limit')
  );
}

const DEFAULT_ALL_MEAT_PREFS: MeatPref[] = [
  { meatId: 'chicken_breast', label: 'Chicken Breast Fillets', level: 'primary' },
  { meatId: 'chicken_thighs', label: 'Boneless Chicken Thighs', level: 'primary' },
  { meatId: 'lean_beef_mince', label: '5% Lean Beef Mince', level: 'primary' },
  { meatId: 'turkey_mince_breast', label: 'Lean Turkey Breast / Mince', level: 'regular' },
  { meatId: 'beef_steak', label: 'Rump / Sirloin Steak', level: 'regular' },
  { meatId: 'pork_loin', label: 'Lean Pork Loin Medallions', level: 'regular' },
  { meatId: 'lamb', label: 'Lamb (Lean Diced, Leg or Mince)', level: 'regular' },
  { meatId: 'tuna', label: 'Tuna (Fresh Steaks or Spring-Water Tins)', level: 'regular' },
  { meatId: 'salmon_fillets', label: 'Salmon Fillets', level: 'regular' },
  { meatId: 'white_fish_cod', label: 'Cod / Haddock / White Fish', level: 'regular' },
  { meatId: 'prawns', label: 'King Prawns', level: 'regular' },
  { meatId: 'other_shellfish', label: 'Other Shellfish', level: 'regular' },
];

function isServerMeatExcluded(
  meatId: string,
  label: string,
  allergies: string[],
  avoidedFoodGroups: string[],
  customExclusionsText: string
): boolean {
  const allergyLower = allergies.join(' | ').toLowerCase();
  const avoidedLower = avoidedFoodGroups.join(' | ').toLowerCase();
  const labelLower = label.trim().toLowerCase();
  const idLower = meatId.trim().toLowerCase();

  const isFish =
    idLower === 'tuna' ||
    idLower === 'salmon_fillets' ||
    idLower === 'white_fish_cod' ||
    /(fish|cod|haddock|salmon|tuna|trout|mackerel|sea\s*bass|seabass|bream|halibut|plaice|sole|pollock|sardine|herring)/.test(
      labelLower
    );
  const isOilyOrTuna =
    idLower === 'tuna' ||
    idLower === 'salmon_fillets' ||
    /(tuna|salmon|mackerel|sardine|herring|trout|oily fish)/.test(labelLower);
  const isShellfish =
    idLower === 'prawns' ||
    idLower === 'other_shellfish' ||
    /(shellfish|crustacean|mollusc|prawn|shrimp|scallop|crab|lobster|squid|calamari|mussel|clam|oyster|octopus|seafood)/.test(
      labelLower
    );
  const isPork = idLower === 'pork_loin' || /(pork|bacon|ham|gammon|chorizo|sausage)/.test(labelLower);
  const isRedMeat =
    idLower === 'lean_beef_mince' ||
    idLower === 'beef_steak' ||
    idLower === 'pork_loin' ||
    idLower === 'lamb' ||
    /(beef|steak|mince|lamb|pork|veal|venison|bison)/.test(labelLower);

  if (
    allergyLower
      .split('|')
      .map((s) => s.trim())
      .some((s) => s === 'fish' || (s.includes('fish') && !s.includes('shellfish'))) &&
    isFish
  ) {
    return true;
  }
  if ((allergyLower.includes('shellfish') || allergyLower.includes('crustacean')) && isShellfish) {
    return true;
  }
  if (avoidedLower.includes('pork') && isPork) return true;
  if (avoidedLower.includes('red meat') && isRedMeat) return true;
  if ((avoidedLower.includes('canned tuna') || avoidedLower.includes('oily fish')) && isOilyOrTuna) {
    return true;
  }

  const tokens = customExclusionsText
    .split(/[,;\n]+/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 2);
  for (const t of tokens) {
    if (labelLower.includes(t)) return true;
    if ((t === 'fish' || t === 'all fish') && isFish) return true;
    if ((t === 'shellfish' || t === 'seafood' || t === 'crustaceans') && isShellfish) return true;
    if ((t === 'red meat' || t === 'meat') && isRedMeat) return true;
    if (t === 'pork' && isPork) return true;
    if ((t === 'oily fish' || t === 'tuna') && isOilyOrTuna) return true;
    if ((t === 'beef' || t === 'steak') && (idLower === 'lean_beef_mince' || idLower === 'beef_steak')) {
      return true;
    }
    if (t === 'chicken' && (idLower === 'chicken_breast' || idLower === 'chicken_thighs')) {
      return true;
    }
    if (t === 'turkey' && idLower === 'turkey_mince_breast') return true;
    if (t === 'prawns' && idLower === 'prawns') return true;
  }
  return false;
}

async function generateJsonWithModelFallback(
  ai: GoogleGenAI,
  prompt: string,
  responseSchema: Record<string, unknown>,
  timeoutMs = 5000,
  preferLiteFirst = false
): Promise<string | null> {
  const now = Date.now();
  const modelsToTry: Array<{ model: string; useThinking: boolean }> = [];
  if (preferLiteFirst) {
    if (now >= liteModelCooldownUntilMs) {
      modelsToTry.push({ model: 'gemini-3.5-flash-lite', useThinking: false });
    }
    if (now >= primaryModelCooldownUntilMs) {
      modelsToTry.push({ model: 'gemini-4-hydrogen', useThinking: true });
    }
  } else {
    if (now >= primaryModelCooldownUntilMs) {
      modelsToTry.push({ model: 'gemini-4-hydrogen', useThinking: true });
    }
    if (now >= liteModelCooldownUntilMs) {
      modelsToTry.push({ model: 'gemini-3.5-flash-lite', useThinking: false });
    }
  }
  if (modelsToTry.length === 0) {
    modelsToTry.push({ model: 'gemini-3.5-flash-lite', useThinking: false });
  }

  for (const candidate of modelsToTry) {
    try {
      const response = await withAiTimeout(
        ai.models.generateContent({
          model: candidate.model,
          contents: prompt,
          config: {
            ...(candidate.useThinking
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema,
          },
        }),
        timeoutMs
      );
      if (response.text) {
        return response.text;
      }
    } catch (err) {
      if (isGeminiQuotaOrRateError(err)) {
        if (candidate.model === 'gemini-4-hydrogen') {
          primaryModelCooldownUntilMs = Date.now() + 5 * 60 * 1000;
        } else {
          liteModelCooldownUntilMs = Date.now() + 5 * 60 * 1000;
        }
      }
    }
  }
  return null;
}

interface NormalisedQuestionnaire {
  fitnessGoal: FitnessGoalId;
  dietaryType: DietaryType;
  bodyWeightKg: number;
  trainingDaysPerWeek: number;
  targetCaloriesKcal?: number;
  allergies: string[];
  avoidedFoodGroups: string[];
  customExclusionsText: string;
  cuisinePreferences: CuisinePref[];
  meatPreferences: MeatPref[];
  meatQualityTier: MeatQualityTier;
  plannerLocationInput?: {
    latitude?: number;
    longitude?: number;
    locationQuery?: string;
    countryCodeHint?: string;
  };
  householdAdults: number;
}

function mapCuisineEntry(raw: CuisinePref | string): CuisinePref | null {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase();
    const matchedEntry = Object.entries(CUISINE_LABELS_BY_ID).find(
      ([id, label]) => id === cleaned || label.toLowerCase() === cleaned
    );
    if (matchedEntry) {
      return { styleId: matchedEntry[0], label: matchedEntry[1], level: 'high' };
    }
    return null;
  }
  if (raw && typeof raw === 'object' && raw.styleId) {
    const styleId = String(raw.styleId);
    if (!CUISINE_LABELS_BY_ID[styleId]) return null;
    const level =
      raw.level === 'high' || raw.level === 'medium' || raw.level === 'occasional'
        ? raw.level
        : 'medium';
    return {
      styleId,
      label: raw.label || CUISINE_LABELS_BY_ID[styleId],
      level,
    };
  }
  return null;
}

function normaliseQuestionnaire(raw: QuestionnairePayload): NormalisedQuestionnaire {
  const rawGoal = String(raw.fitnessGoal || raw.primaryGoal || 'lose_weight').toLowerCase();
  let fitnessGoal: FitnessGoalId = 'lose_weight';
  if (rawGoal === 'build_strength' || rawGoal.includes('strength')) {
    fitnessGoal = 'build_strength';
  } else if (rawGoal === 'lean_muscle' || rawGoal.includes('muscle')) {
    fitnessGoal = 'lean_muscle';
  } else if (rawGoal === 'endurance_fitness' || rawGoal.includes('endurance')) {
    fitnessGoal = 'endurance_fitness';
  } else if (rawGoal === 'healthy_maintenance' || rawGoal.includes('maintenance') || rawGoal.includes('healthy')) {
    fitnessGoal = 'healthy_maintenance';
  } else {
    fitnessGoal = 'lose_weight';
  }

  const rawDiet = String(raw.dietaryType || raw.dietaryFramework || 'meat_eater').toLowerCase();
  const dietaryType: DietaryType =
    rawDiet === 'vegan'
      ? 'vegan'
      : rawDiet === 'vegetarian'
        ? 'vegetarian'
        : 'meat_eater';

  const rawTargetCal = Number(raw.targetCaloriesKcal ?? raw.dailyCaloriesTarget);
  const targetCaloriesKcal =
    Number.isFinite(rawTargetCal) && rawTargetCal >= 1150 && rawTargetCal <= 4800
      ? Math.round(rawTargetCal)
      : undefined;

  const parsedCuisines = Array.isArray(raw.cuisinePreferences)
    ? raw.cuisinePreferences.map(mapCuisineEntry).filter((c): c is CuisinePref => Boolean(c))
    : [];

  const normAllergies = Array.isArray(raw.allergies) ? raw.allergies.map(String) : [];
  const normAvoided = Array.isArray(raw.avoidedFoodGroups)
    ? raw.avoidedFoodGroups.map(String)
    : [];
  const normCustomExcl = String(
    raw.customExclusionsText || raw.dislikedIngredients || ''
  ).trim();

  const defaultSafeMeats = DEFAULT_ALL_MEAT_PREFS.filter(
    (mp) => !isServerMeatExcluded(mp.meatId, mp.label, normAllergies, normAvoided, normCustomExcl)
  );

  return {
    fitnessGoal,
    dietaryType,
    bodyWeightKg: Math.min(180, Math.max(45, Number(raw.bodyWeightKg) || 78)),
    trainingDaysPerWeek: Math.min(7, Math.max(0, Number(raw.trainingDaysPerWeek) || 3)),
    targetCaloriesKcal,
    allergies: normAllergies,
    avoidedFoodGroups: normAvoided,
    customExclusionsText: normCustomExcl,
    cuisinePreferences:
      parsedCuisines.length > 0
        ? parsedCuisines
        : [
            { styleId: 'traditional_british', label: 'Traditional British', level: 'high' },
            { styleId: 'italian', label: 'Italian', level: 'high' },
            { styleId: 'indian', label: 'Indian', level: 'medium' },
            { styleId: 'mediterranean', label: 'Mediterranean', level: 'medium' },
          ],
    meatPreferences:
      Array.isArray(raw.meatPreferences) && raw.meatPreferences.length > 0
        ? raw.meatPreferences
        : defaultSafeMeats.length > 0
          ? defaultSafeMeats
          : [{ meatId: 'chicken_breast', label: 'Chicken Breast Fillets', level: 'primary' }],
    meatQualityTier: normaliseMeatQualityTier(raw.meatQualityTier),
    plannerLocationInput: raw.plannerLocation
      ? {
          latitude: raw.plannerLocation.latitude,
          longitude: raw.plannerLocation.longitude,
          locationQuery: raw.plannerLocation.locationQuery,
          countryCodeHint: raw.plannerLocation.countryCode,
        }
      : undefined,
    householdAdults: Math.min(6, Math.max(1, Math.round(Number(raw.householdAdults) || 1))),
  };
}

function computeTargetsFromQuestionnaire(q: NormalisedQuestionnaire) {
  const weight = Math.min(180, Math.max(45, Number(q.bodyWeightKg) || 78));
  const trainingDays = Math.min(7, Math.max(0, Number(q.trainingDaysPerWeek) || 3));

  const activityMultiplier = 26 + trainingDays * 1.4;
  let autoCalories = Math.round(weight * activityMultiplier);
  let proteinPerKg = 1.9;
  let fatShare = 0.26;
  let waterBonus = 0.5;

  switch (q.fitnessGoal) {
    case 'lose_weight':
      autoCalories = Math.max(1350, autoCalories - 380);
      proteinPerKg = 2.1;
      fatShare = 0.26;
      waterBonus = 0.6;
      break;
    case 'build_strength':
      autoCalories = autoCalories + 280;
      proteinPerKg = 2.1;
      fatShare = 0.26;
      waterBonus = 0.75;
      break;
    case 'lean_muscle':
      autoCalories = autoCalories + 140;
      proteinPerKg = 2.1;
      fatShare = 0.25;
      waterBonus = 0.65;
      break;
    case 'endurance_fitness':
      autoCalories = autoCalories + 240;
      proteinPerKg = 1.75;
      fatShare = 0.23;
      waterBonus = 0.85;
      break;
    case 'healthy_maintenance':
    default:
      proteinPerKg = 1.75;
      fatShare = 0.28;
      waterBonus = 0.45;
      break;
  }

  const calories = q.targetCaloriesKcal
    ? Math.min(4800, Math.max(1200, Math.round(q.targetCaloriesKcal)))
    : Math.round(autoCalories / 10) * 10;

  if (q.dietaryType === 'vegan') {
    proteinPerKg = Math.max(1.7, proteinPerKg - 0.15);
  }

  // Ensure protein fits comfortably within user's target calorie intake (~22%..38% of kcal)
  const rawProtein = Math.round(weight * proteinPerKg);
  const maxProteinForCals = Math.round((calories * 0.37) / 4);
  const minProteinForCals = Math.round((calories * 0.22) / 4);
  const proteinGrams = Math.min(maxProteinForCals, Math.max(minProteinForCals, rawProtein));

  const fatGrams = Math.max(40, Math.round((calories * fatShare) / 9));
  const carbsGrams = Math.max(85, Math.round((calories - proteinGrams * 4 - fatGrams * 9) / 4));
  const fibreGrams = q.dietaryType === 'vegan' ? 36 : q.dietaryType === 'vegetarian' ? 33 : 30;

  const baseWaterLitres = weight * 0.033 + trainingDays * 0.12 + waterBonus;
  const waterLitres = Math.min(4.5, Math.max(2.3, Math.round(baseWaterLitres * 10) / 10));
  const waterGlasses250ml = Math.round((waterLitres * 1000) / 250);

  return {
    caloriesKcal: calories,
    proteinGrams,
    carbsGrams,
    fatGrams,
    fibreGrams,
    waterLitres,
    waterGlasses250ml,
  };
}

const DISH_IMAGE_CACHE_DIR = path.join(process.cwd(), 'data', 'dish-images');
const diskDishImageFilesByHash = new Map<string, string>();

interface CachedStoreLocationData {
  cachedAtMs: number;
  customBranchMap: Record<string, { branch: string; distance: string }>;
  aiProduceAssumptions: string[];
  groundingSources: Array<{ title: string; uri: string }>;
  aiTips: string[];
}
const STORE_BRANCH_CACHE_TTL_MS = 30 * 60 * 1000;
const storeBranchCacheByLocKey = new Map<string, CachedStoreLocationData>();

function getTierAdjustedStoreMultiplier(
  baseMultiplier: number,
  storeTier: string,
  meatQualityTier: MeatQualityTier,
  isProteinItem: boolean
): number {
  if (!isProteinItem) return baseMultiplier;
  const isDiscount = storeTier === 'Value Discounter';
  const isPremium =
    storeTier === 'Clubcard / Premium Grocer' || storeTier === 'Fresh Market & Independent';
  if (meatQualityTier === 'standard') {
    return isDiscount ? baseMultiplier * 0.96 : baseMultiplier;
  }
  if (meatQualityTier === 'butcher_choice') {
    if (isDiscount) return baseMultiplier * 1.04;
    if (isPremium) return baseMultiplier * 0.96;
    return baseMultiplier * 0.97;
  }
  // premium_artisan: specialty & quality grocers offer competitive organic/dry-aged ranges
  if (isDiscount) return baseMultiplier * 1.12;
  if (isPremium) return baseMultiplier * 0.91;
  return baseMultiplier * 0.99;
}

function computeCheapestStoreBasketBaseline(
  items: Array<{
    name: string;
    category?: string;
    week1Quantity: number;
    week2Quantity: number;
    week1CostGbp: number;
  }>,
  loc: ResolvedLocationProfile,
  meatQualityTier: MeatQualityTier
): {
  storeName: string;
  week1CostGbp: number;
  fourteenDayCostGbp: number;
  weeklyCostGbp: number;
} {
  const fx = loc.fxPerGbp || 1;
  const supermarkets = loc.supermarkets || [];
  if (supermarkets.length === 0 || items.length === 0) {
    const raw14 = roundMoney(items.reduce((s, i) => s + (i.week1CostGbp || 0), 0));
    return {
      storeName: supermarkets[0]?.storeName || 'Local Supermarket',
      week1CostGbp: raw14,
      fourteenDayCostGbp: raw14,
      weeklyCostGbp: roundMoney(raw14 / 2),
    };
  }

  let best = {
    storeName: supermarkets[0].storeName,
    week1CostGbp: Number.POSITIVE_INFINITY,
    fourteenDayCostGbp: Number.POSITIVE_INFINITY,
    weeklyCostGbp: Number.POSITIVE_INFINITY,
  };

  supermarkets.forEach((spItem, sIdx) => {
    let week1Basket = 0;
    let week2Basket = 0;
    items.forEach((item, idx) => {
      const unitBase =
        item.week1Quantity > 0
          ? item.week1CostGbp / item.week1Quantity
          : Math.max(roundMoney(0.65 * fx), item.week1CostGbp || roundMoney(1.25 * fx));
      const isProteinItem =
        item.category === 'Proteins & Meat' ||
        /(chicken|turkey|beef|steak|sirloin|lamb|pork|salmon|cod|tuna|prawn|shrimp|fish|mince|fillet)/i.test(
          item.name
        );
      const effectiveStoreMult = getTierAdjustedStoreMultiplier(
        spItem.multiplier,
        spItem.storeTier,
        meatQualityTier,
        isProteinItem
      );
      const itemJitter = (idx + sIdx) % 3 === 0 ? -0.025 : (idx + sIdx) % 3 === 1 ? 0.02 : 0;
      const unitPrice = Math.max(
        roundMoney(0.35 * fx),
        roundMoney(unitBase * (effectiveStoreMult + itemJitter))
      );
      week1Basket += unitPrice * (item.week1Quantity || 1);
      week2Basket += unitPrice * (item.week2Quantity || 0);
    });
    const w1 = roundMoney(week1Basket);
    const total14 = roundMoney(week1Basket + week2Basket);
    if (total14 < best.fourteenDayCostGbp) {
      best = {
        storeName: spItem.storeName,
        week1CostGbp: w1,
        fourteenDayCostGbp: total14,
        weeklyCostGbp: roundMoney(total14 / 2),
      };
    }
  });

  return best;
}

function initPersistentDishImageCache(): void {
  try {
    fs.mkdirSync(DISH_IMAGE_CACHE_DIR, { recursive: true });
    const files = fs.readdirSync(DISH_IMAGE_CACHE_DIR);
    for (const file of files) {
      const m = /^([a-f0-9]{24})\.(png|jpg|jpeg|webp)$/i.exec(file);
      if (m) {
        diskDishImageFilesByHash.set(m[1].toLowerCase(), file);
      }
    }
  } catch {
    // Non-fatal fallback if directory cannot be inspected
  }
}

initPersistentDishImageCache();

function buildDishImageCacheKey(params: {
  title: string;
  cuisineStyle: string;
  primaryProtein: string;
  ingredients?: Array<{ name?: string; item?: string }>;
}): string {
  const normalizedIngredientSig = (params.ingredients || [])
    .map((i) => String(i?.name || i?.item || '').trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .slice(0, 10)
    .join('+');

  return `${params.title.trim().toLowerCase()}|${params.cuisineStyle.trim().toLowerCase()}|${params.primaryProtein.trim().toLowerCase()}|${normalizedIngredientSig}`;
}

function getDishImageHash(cacheKey: string): string {
  return crypto.createHash('sha256').update(cacheKey).digest('hex').slice(0, 24);
}

function resolveCachedDishImageUrl(params: {
  title: string;
  cuisineStyle: string;
  primaryProtein: string;
  ingredients?: Array<{ name?: string; item?: string }>;
}): string | undefined {
  const hash = getDishImageHash(buildDishImageCacheKey(params));
  const existingFilename = diskDishImageFilesByHash.get(hash);
  if (existingFilename) {
    return `/api/meal-tracker-pro/dish-images/${existingFilename}`;
  }
  for (const ext of ['webp', 'jpg', 'jpeg', 'png']) {
    const candidate = `${hash}.${ext}`;
    try {
      if (fs.existsSync(path.join(DISH_IMAGE_CACHE_DIR, candidate))) {
        diskDishImageFilesByHash.set(hash, candidate);
        return `/api/meal-tracker-pro/dish-images/${candidate}`;
      }
    } catch {
      // ignore fs errors
    }
  }
  return undefined;
}

function extToMime(ext: string): string {
  const e = ext.toLowerCase();
  if (e === 'webp') return 'image/webp';
  if (e === 'jpg' || e === 'jpeg') return 'image/jpeg';
  return 'image/png';
}

function mimeToExt(mime: string): string {
  const m = String(mime || '').toLowerCase();
  if (m.includes('webp')) return 'webp';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  return 'png';
}

const inFlightDishImageGenerations = new Map<string, Promise<string | null>>();
let activeDishImageCalls = 0;
const MAX_CONCURRENT_DISH_IMAGE_CALLS = 4;
const dishImageSlotWaiters: Array<() => void> = [];

async function withDishImageConcurrencySlot<T>(task: () => Promise<T>): Promise<T> {
  if (activeDishImageCalls >= MAX_CONCURRENT_DISH_IMAGE_CALLS) {
    await new Promise<void>((resolve) => {
      dishImageSlotWaiters.push(resolve);
    });
  }
  activeDishImageCalls += 1;
  try {
    return await task();
  } finally {
    activeDishImageCalls -= 1;
    const next = dishImageSlotWaiters.shift();
    if (next) next();
  }
}

function extractGeneratedImageFromInteraction(interaction: unknown): {
  data: string;
  mimeType: string;
} | null {
  const obj = interaction as {
    output_image?: { data?: string; mime_type?: string };
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string; mime_type?: string }>;
    }>;
  } | null;

  if (obj?.output_image?.data) {
    return {
      data: obj.output_image.data,
      mimeType: obj.output_image.mime_type || 'image/png',
    };
  }
  for (const step of obj?.steps ?? []) {
    if (step?.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block?.type === 'image' && block.data) {
          return {
            data: block.data,
            mimeType: block.mime_type || 'image/png',
          };
        }
      }
    }
  }
  return null;
}

function buildRecipeDishPhotoPrompt(params: {
  title: string;
  slot?: string;
  cuisineStyle: string;
  primaryProtein: string;
  ingredients: Array<{ name: string; quantityLabel?: string }>;
}): string {
  const ingredientList = params.ingredients
    .slice(0, 9)
    .map((i) => (i.quantityLabel ? `${i.name} (${i.quantityLabel})` : i.name))
    .join(', ');
  const slotContext = params.slot ? `${params.slot} dish` : 'meal';
  return [
    `Appetising, ultra-realistic editorial food photography of "${params.title}" — a freshly prepared ${params.cuisineStyle} ${slotContext}.`,
    params.primaryProtein ? `Primary protein featured clearly on the plate: ${params.primaryProtein}.` : '',
    ingredientList ? `Visible freshly cooked recipe ingredients: ${ingredientList}.` : '',
    'Served on a clean stoneware plate or ceramic bowl on a warm natural wood or matte slate kitchen surface, soft directional natural daylight from the side, crisp textures, subtle steam on warm dishes, shallow depth of field, 45-degree dining angle, horizontal 16:9 framing.',
    'Strictly food only: no text, no labels, no logos, no watermarks, no calories overlay, no hands, no borders.',
  ]
    .filter(Boolean)
    .join(' ');
}

type CarbVariantStyle = 'standard' | 'rice' | 'potato' | 'couscous' | 'wrap' | 'penne';

const CARB_VARIANT_DEFS: Record<
  Exclude<CarbVariantStyle, 'standard'>,
  {
    ingredient: RecipeIngredientDef;
    titleSuffix: string;
    stepNote: string;
  }
> = {
  rice: {
    ingredient: {
      name: 'Long Grain / Basmati Rice',
      quantityLabel: '80g dry',
      gramsOrMl: 80,
      category: 'Grains, Rice & Bakery',
      estimatedPortionCostGbp: 0.14,
      packSizeLabel: '1kg bag',
      packPriceGbp: 1.75,
      packGramsOrMl: 1000,
      isStarchyCarb: true,
    },
    titleSuffix: 'with Steamed Basmati Rice',
    stepNote: 'Serve piping hot over fluffy steamed basmati rice.',
  },
  potato: {
    ingredient: {
      name: 'British Maris Piper Potatoes',
      quantityLabel: '240g',
      gramsOrMl: 240,
      category: 'Fresh Produce',
      estimatedPortionCostGbp: 0.23,
      packSizeLabel: '2kg bag',
      packPriceGbp: 1.85,
      packGramsOrMl: 2000,
      isStarchyCarb: true,
    },
    titleSuffix: 'with Crispy Herb Roast Potatoes',
    stepNote: 'Plate alongside golden oven-crisped Maris Piper potatoes.',
  },
  couscous: {
    ingredient: {
      name: 'Wholewheat Couscous',
      quantityLabel: '75g dry',
      gramsOrMl: 75,
      category: 'Grains, Rice & Bakery',
      estimatedPortionCostGbp: 0.15,
      packSizeLabel: '500g pack',
      packPriceGbp: 0.99,
      packGramsOrMl: 500,
      allergenTags: ['gluten'],
      isStarchyCarb: true,
    },
    titleSuffix: 'over Fluffy Herb Couscous',
    stepNote: 'Fluff kettle-hydrated wholewheat couscous with a fork and spoon the dish on top.',
  },
  wrap: {
    ingredient: {
      name: 'Wholewheat Tortilla Wraps',
      quantityLabel: '2 wraps (90g)',
      gramsOrMl: 90,
      category: 'Grains, Rice & Bakery',
      estimatedPortionCostGbp: 0.23,
      packSizeLabel: '8-pack (480g)',
      packPriceGbp: 1.19,
      packGramsOrMl: 480,
      allergenTags: ['gluten'],
      isStarchyCarb: true,
    },
    titleSuffix: 'Flatbread Wraps',
    stepNote: 'Fold generously into warmed wholewheat flatbread wraps and toast briefly in a dry skillet.',
  },
  penne: {
    ingredient: {
      name: 'Wholewheat Penne Pasta',
      quantityLabel: '80g dry',
      gramsOrMl: 80,
      category: 'Grains, Rice & Bakery',
      estimatedPortionCostGbp: 0.14,
      packSizeLabel: '500g bag',
      packPriceGbp: 0.85,
      packGramsOrMl: 500,
      allergenTags: ['gluten'],
      isStarchyCarb: true,
    },
    titleSuffix: 'Wholewheat Penne Bake',
    stepNote: 'Toss through al dente wholewheat penne pasta so every piece is coated.',
  },
};

function getGoalMultipliers(goal: FitnessGoalId): {
  proteinMult: number;
  carbMult: number;
  vegMult: number;
  goalLabel: string;
} {
  switch (goal) {
    case 'lose_weight':
      return {
        proteinMult: 1.14,
        carbMult: 0.8,
        vegMult: 1.24,
        goalLabel: 'High-satiety fat-loss',
      };
    case 'build_strength':
      return {
        proteinMult: 1.15,
        carbMult: 1.2,
        vegMult: 1.05,
        goalLabel: 'Strength & power fuel',
      };
    case 'lean_muscle':
      return {
        proteinMult: 1.17,
        carbMult: 1.04,
        vegMult: 1.1,
        goalLabel: 'Lean muscle recomp',
      };
    case 'endurance_fitness':
      return {
        proteinMult: 1.02,
        carbMult: 1.26,
        vegMult: 1.08,
        goalLabel: 'Endurance glycogen',
      };
    case 'healthy_maintenance':
    default:
      return {
        proteinMult: 1.0,
        carbMult: 1.0,
        vegMult: 1.05,
        goalLabel: 'Balanced wholefood energy',
      };
  }
}

function adaptTemplateForAllergiesAndPrefs(
  template: MasterRecipeTemplate,
  q: NormalisedQuestionnaire,
  options: {
    overrideMeatId?: string;
    targetSlotCaloriesKcal: number;
    carbVariant?: CarbVariantStyle;
    useVegetarianCheeseVariant?: boolean;
    shellfishVariantIndex?: number;
    perAdultWeeklyGbp?: number;
    loc?: ResolvedLocationProfile;
  }
): {
  recipe: {
    id: string;
    slot: MealSlot;
    title: string;
    cuisineStyle: string;
    primaryProtein: string;
    prepMinutes: number;
    cookMinutes: number;
    servingsBatchNote: string;
    estimatedCostPerServingGbp: number;
    caloriesKcal: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    fibreGrams: number;
    hydrationPairingNote: string;
    moneySavingTip: string;
    ingredients: Array<{
      name: string;
      quantityLabel: string;
      gramsOrMl: number;
      category: IngredientCategory;
      estimatedPortionCostGbp: number;
    }>;
    cookingMethodSteps: string[];
  };
  rawPackMeta: RecipeIngredientDef[];
} {
  const {
    overrideMeatId,
    targetSlotCaloriesKcal,
    carbVariant = 'standard',
    useVegetarianCheeseVariant = false,
    shellfishVariantIndex = 0,
    perAdultWeeklyGbp,
    loc,
  } = options;
  const meatQualityTier = q.meatQualityTier;
  const meatMult = q.dietaryType === 'meat_eater' ? MEAT_QUALITY_MULTIPLIER[meatQualityTier] : 1.0;
  const fx = loc?.fxPerGbp ?? 1.0;
  const countryCode = loc?.countryCode || 'GB';

  const allExclusionsLower = [
    ...q.allergies,
    ...q.avoidedFoodGroups,
    ...q.customExclusionsText
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean),
  ]
    .join(' | ')
    .toLowerCase();

  const avoidGluten =
    allExclusionsLower.includes('gluten') ||
    allExclusionsLower.includes('wheat') ||
    allExclusionsLower.includes('coeliac');
  const avoidDairy =
    q.dietaryType === 'vegan' ||
    allExclusionsLower.includes('dairy') ||
    allExclusionsLower.includes('milk') ||
    allExclusionsLower.includes('lactose');
  const avoidSoy = allExclusionsLower.includes('soy');
  const avoidNuts =
    allExclusionsLower.includes('nut') || allExclusionsLower.includes('peanut');
  const avoidSpicy =
    allExclusionsLower.includes('chilli') || allExclusionsLower.includes('spicy');
  const avoidCoriander = allExclusionsLower.includes('coriander');

  let title = template.title;
  let primaryProtein = template.primaryProtein;
  let cookingSteps = [...template.cookingMethodSteps];

  // Apply optional carb base variation when generating extra unique dishes inside a single favourite cuisine
  let workingIngredients = template.ingredients.map((i) => ({ ...i }));
  if (carbVariant !== 'standard' && CARB_VARIANT_DEFS[carbVariant]) {
    const carbSpec = CARB_VARIANT_DEFS[carbVariant];
    const starchyIdx = workingIngredients.findIndex(
      (ing) =>
        ing.isStarchyCarb ||
        ing.category === 'Grains, Rice & Bakery' ||
        ing.name.toLowerCase().includes('potato')
    );
    if (starchyIdx !== -1 && workingIngredients[starchyIdx].name !== carbSpec.ingredient.name) {
      workingIngredients[starchyIdx] = { ...carbSpec.ingredient };
      title = title
        .replace(
          /\s*(with|over|&)\s*(Wholewheat Penne|Steamed Rice|Basmati Rice|Pilau Basmati|Fluffy Rice|Couscous Salad|Couscous Bowl|Couscous|Wok Noodles|Noodle Bowl|Noodles|Crispy Potato Wedges|Roast Potatoes|Crispy Potatoes|Crushed Maris Pipers|Baby Potatoes|Baked Jacket Potato|Wholewheat Roti Wrap|Flatbread Wrap|Burrito Wrap|Grill Wrap).*$/i,
          ''
        )
        .trim();
      title = `${title} ${carbSpec.titleSuffix}`;
      cookingSteps = [
        ...cookingSteps.slice(0, Math.max(1, cookingSteps.length - 1)),
        carbSpec.stepNote,
      ];
    }
  }

  const combinedTemplateIngredients: RecipeIngredientDef[] = [
    ...workingIngredients,
    ...(template.spiceIngredients || [sp('mixed_herbs', '1 tsp (2g)', 2)]),
  ];

  const matchedNativeShellfish =
    template.meatId === 'other_shellfish' && overrideMeatId === 'other_shellfish'
      ? OTHER_SHELLFISH_VARIETIES.find(
          (v) =>
            !v.excludePattern.test(allExclusionsLower) &&
            (v.ingredientName.toLowerCase() === template.primaryProtein.toLowerCase() ||
              template.title.toLowerCase().includes(v.varietyId === 'crab' ? 'crab' : v.varietyId))
        )
      : undefined;

  const resolvedTargetMeat =
    matchedNativeShellfish ||
    resolveMeatCutMetadata(overrideMeatId, q.meatPreferences, {
      cuisineId: template.cuisineId,
      rotationIndex: shellfishVariantIndex,
      perAdultWeeklyGbp,
      excludedTextLower: allExclusionsLower,
    });
  const goalMult = getGoalMultipliers(q.fitnessGoal);

  // Step 1: Adapt ingredients for Diet, Meat/Fish Cut, Allergies & Goal Ratios
  const goalShapedIngredients: RecipeIngredientDef[] = combinedTemplateIngredients.map((ing) => {
    let copy: RecipeIngredientDef = {
      ...ing,
      category:
        ing.category === 'Tins, Spices & Storecupboard'
          ? 'Tins & Storecupboard'
          : ing.category,
    };

    if (copy.category === 'Herbs & Spices') {
      if (avoidSpicy) {
        if (copy.name === 'Thai Green Curry Herb Paste') {
          copy = {
            ...SPICE_CATALOG.lemongrass_herb_paste,
            quantityLabel: copy.quantityLabel,
            gramsOrMl: copy.gramsOrMl,
          };
        } else if (copy.name === 'Smoked Paprika') {
          copy = {
            ...SPICE_CATALOG.sweet_paprika,
            quantityLabel: copy.quantityLabel,
            gramsOrMl: copy.gramsOrMl,
          };
        }
      }
      if (avoidCoriander && copy.name === 'Ground Coriander') {
        copy = {
          ...SPICE_CATALOG.cumin,
          quantityLabel: copy.quantityLabel,
          gramsOrMl: copy.gramsOrMl,
        };
      }
      return copy;
    }

    // Substitute user's chosen Meat, Fish, or Shellfish cut (including Lamb, Tuna, Salmon, Other Shellfish & Custom cuts)
    if (
      q.dietaryType === 'meat_eater' &&
      resolvedTargetMeat &&
      ing.category === 'Proteins & Meat' &&
      template.meatId
    ) {
      if (!matchedNativeShellfish) {
        title = title.replace(
          /Chicken Breast|Chicken Thighs?|5% Lean Beef|Lean Turkey|Lean Lamb|Lean Pork Loin|Flaky White Cod|Omega-3 Salmon|King Prawn|Lean Tuna|Rope-Grown Mussels|Garlic-Herb Mussels|King Scallops?|Squid & Calamari|Devon Crab Meat|Crab Meat|Other Shellfish/i,
          resolvedTargetMeat.shortTitleName
        );
      }
      if (
        template.id === 'dn_british_lean_cottage_pie' &&
        /lamb/i.test(resolvedTargetMeat.shortTitleName)
      ) {
        title = title.replace(/Cottage Pie/i, "Shepherd's Pie");
      }
      if (
        !matchedNativeShellfish &&
        (resolvedTargetMeat.family === 'fish' || resolvedTargetMeat.family === 'seafood')
      ) {
        const targetNoun = resolvedTargetMeat.family === 'seafood' ? 'shellfish' : 'fish';
        cookingSteps = cookingSteps.map((step) =>
          step
            .replace(/brown the protein thoroughly/gi, `gently pan-sear or steam the ${targetNoun}`)
            .replace(/Brown the protein/g, `Pan-sear or steam the seasoned ${targetNoun}`)
            .replace(
              /until golden and cooked through/gi,
              `until the ${targetNoun} is tender and cooked through`
            )
            .replace(/until cooked through/gi, `until the ${targetNoun} is just cooked through`)
        );
      }
      const localisedCutName = applyMeatCutQualityPrefix(
        resolvedTargetMeat.ingredientName,
        meatQualityTier,
        countryCode
      );
      primaryProtein = localisedCutName;
      copy = {
        ...copy,
        name: localisedCutName,
        packSizeLabel: resolvedTargetMeat.packSizeLabel,
        packPriceGbp: roundMoney(resolvedTargetMeat.packPriceGbp * meatMult),
        packGramsOrMl: resolvedTargetMeat.packGramsOrMl,
        estimatedPortionCostGbp: roundMoney(resolvedTargetMeat.costPer165g * meatMult),
      };
    } else if (copy.category !== 'Proteins & Meat') {
      copy = {
        ...copy,
        name: localizeNonMeatIngredientName(copy.name, countryCode),
      };
    }

    // Vegetarian Paneer / Grill Cheese enrichment on selected vegetarian dishes so Vegetarians get authentic dairy proteins alongside eggs & legumes
    if (
      q.dietaryType === 'vegetarian' &&
      !avoidDairy &&
      useVegetarianCheeseVariant &&
      copy.name.includes('Tofu')
    ) {
      copy = {
        ...copy,
        name: 'Reduced-Fat Paneer / Grill Cheese',
        category: 'Dairy, Eggs & Chilled',
        packSizeLabel: '225g block',
        packPriceGbp: 1.99,
        packGramsOrMl: 225,
        gramsOrMl: 115,
        quantityLabel: '115g cubed',
        estimatedPortionCostGbp: 1.02,
        allergenTags: ['dairy'],
      };
      title = title.replace(/Crispy Tofu|Golden Tofu|Tofu Steak|Tofu/gi, 'Golden Grill Cheese');
      primaryProtein = 'Reduced-Fat Paneer / Grill Cheese';
      cookingSteps = cookingSteps.map((s) => s.replace(/tofu/gi, 'grill cheese'));
    }

    // Allergy substitutions
    if (avoidNuts && copy.allergenTags?.includes('nuts')) {
      copy = {
        ...copy,
        name: 'Pumpkin & Chia Seed Mix',
        packSizeLabel: '250g pouch',
        packPriceGbp: 2.29,
        packGramsOrMl: 250,
        estimatedPortionCostGbp: roundMoney((copy.gramsOrMl / 250) * 2.29),
        allergenTags: [],
      };
      title = title.replace(/Peanut Butter|Peanut/gi, 'Toasted Seed');
      primaryProtein = primaryProtein.replace(/Peanut Butter|Peanut/gi, 'Toasted Seed');
      cookingSteps = cookingSteps.map((s) => s.replace(/peanut butter/gi, 'toasted pumpkin-chia seeds'));
    }

    if (avoidGluten && copy.allergenTags?.includes('gluten')) {
      const lowerName = copy.name.toLowerCase();
      if (lowerName.includes('pasta') || lowerName.includes('penne')) {
        copy = {
          ...copy,
          name: 'Gluten-Free Brown Rice Penne Pasta',
          packSizeLabel: '500g GF bag',
          packPriceGbp: 1.35,
          estimatedPortionCostGbp: roundMoney(copy.estimatedPortionCostGbp + 0.09),
        };
        title = title.replace(/Wholewheat Penne/gi, 'Gluten-Free Penne');
      } else if (lowerName.includes('couscous')) {
        copy = {
          ...copy,
          name: 'Fluffy Quinoa & Basmati Grain Mix (GF)',
          packSizeLabel: '500g GF bag',
          packPriceGbp: 1.65,
          estimatedPortionCostGbp: roundMoney(copy.estimatedPortionCostGbp + 0.1),
        };
        title = title.replace(/Couscous/gi, 'Quinoa & Rice');
      } else if (lowerName.includes('noodle')) {
        copy = {
          ...copy,
          name: 'Gluten-Free Flat Rice Noodles',
          packSizeLabel: '300g GF pack',
          packPriceGbp: 1.39,
          estimatedPortionCostGbp: roundMoney(copy.estimatedPortionCostGbp + 0.08),
        };
        title = title.replace(/Wok Noodles|Noodles/gi, 'Rice Noodles');
      } else if (lowerName.includes('wrap')) {
        copy = {
          ...copy,
          name: 'Gluten-Free Soft Corn & Seed Wraps',
          packSizeLabel: '6-pack GF wraps (360g)',
          packPriceGbp: 1.89,
          packGramsOrMl: 360,
          estimatedPortionCostGbp: roundMoney(copy.estimatedPortionCostGbp + 0.12),
        };
        title = title.replace(/Wholewheat Roti Wrap|Wholewheat Tortilla|Tortilla Wrap/gi, 'GF Corn Wrap');
      } else if (lowerName.includes('oats')) {
        copy = {
          ...copy,
          name: 'Certified Gluten-Free Porridge Oats',
          packSizeLabel: '500g GF bag',
          packPriceGbp: 1.49,
          packGramsOrMl: 500,
          estimatedPortionCostGbp: roundMoney(copy.estimatedPortionCostGbp + 0.08),
        };
      } else if (lowerName.includes('loaf') || lowerName.includes('sourdough')) {
        copy = {
          ...copy,
          name: 'Gluten-Free Seeded Loaf',
          packSizeLabel: '535g GF loaf',
          packPriceGbp: 2.15,
          packGramsOrMl: 535,
          estimatedPortionCostGbp: roundMoney(copy.estimatedPortionCostGbp + 0.14),
        };
        title = title.replace(/Sourdough Toast|Wholemeal Toast|Sourdough/gi, 'Gluten-Free Seeded Toast');
      }
    }

    if (
      avoidDairy &&
      (copy.allergenTags?.includes('dairy') || copy.allergenTags?.includes('dairy_optional'))
    ) {
      const lowerName = copy.name.toLowerCase();
      if (lowerName.includes('yoghurt')) {
        copy = {
          ...copy,
          name: avoidSoy
            ? 'Unsweetened Coconut Cultured Pot'
            : 'High-Protein Unsweetened Soya Yoghurt',
          packSizeLabel: '500g pot',
          packPriceGbp: 1.65,
          packGramsOrMl: 500,
          estimatedPortionCostGbp: roundMoney((copy.gramsOrMl / 500) * 1.65),
        };
        title = title.replace(
          /Greek Strained Yoghurt|Greek Yoghurt/gi,
          'Plant-Protein Cultured Yoghurt'
        );
      } else if (lowerName.includes('milk')) {
        copy = {
          ...copy,
          name: 'Unsweetened Calcium-Fortified Oat / Plant Milk',
          packSizeLabel: '1L carton',
          packPriceGbp: 1.35,
          packGramsOrMl: 1000,
        };
      }
    }

    if (avoidSoy && copy.allergenTags?.includes('soy')) {
      copy = {
        ...copy,
        name: 'Chickpea & Fava Bean Firm Protein Block (Soy-Free)',
        packSizeLabel: '300g block',
        packPriceGbp: 2.15,
        packGramsOrMl: 300,
        estimatedPortionCostGbp: 0.95,
      };
      title = title.replace(/Tofu/gi, 'Chickpea Protein');
      primaryProtein = primaryProtein.replace(/Tofu/gi, 'Chickpea Protein');
    }

    // Apply goal-specific ingredient shaping
    const isProteinItem =
      copy.category === 'Proteins & Meat' ||
      /egg|yoghurt|cheese|lentil|chickpea|bean/i.test(copy.name);
    const isStarchy =
      Boolean(copy.isStarchyCarb) ||
      copy.category === 'Grains, Rice & Bakery' ||
      /potato|banana/i.test(copy.name);
    const isNonStarchyVeg = copy.category === 'Fresh Produce' && !isStarchy;

    const groupFactor = isProteinItem
      ? goalMult.proteinMult
      : isStarchy
        ? goalMult.carbMult
        : isNonStarchyVeg
          ? goalMult.vegMult
          : 1.0;

    return {
      ...copy,
      gramsOrMl: Math.max(10, Math.round(copy.gramsOrMl * groupFactor)),
      estimatedPortionCostGbp: roundMoney(copy.estimatedPortionCostGbp * groupFactor),
    };
  });

  if (avoidSpicy) {
    title = title.replace(/Spiced|Chipotle|Tikka|Cajun/gi, 'Mild Herb');
  }

  // Step 2: Calibrate accurately to the user's Target Slot Calorie Intake & Goal Macro Balance
  const goalProteinBase = template.proteinGrams * goalMult.proteinMult;
  const goalCarbsBase = template.carbsGrams * goalMult.carbMult;
  const goalFatBase =
    template.fatGrams * (q.fitnessGoal === 'lose_weight' ? 0.92 : 1.0);
  const goalCaloriesBase = Math.max(
    130,
    goalProteinBase * 4 + goalCarbsBase * 4 + goalFatBase * 9
  );

  const exactCalorieScale = Math.min(
    2.4,
    Math.max(0.52, targetSlotCaloriesKcal / goalCaloriesBase)
  );

  const finalIngredients: RecipeIngredientDef[] = goalShapedIngredients.map((item) => {
    if (item.category === 'Herbs & Spices') {
      return {
        ...item,
        packPriceGbp: roundMoney(item.packPriceGbp * fx),
        estimatedPortionCostGbp: roundMoney(item.estimatedPortionCostGbp * fx),
      };
    }
    const scaledGrams = Math.max(12, Math.round(item.gramsOrMl * exactCalorieScale));
    const unitSuffix = item.quantityLabel.includes('ml') ? 'ml' : 'g';
    const scaledCost = Math.max(
      roundMoney(0.05 * fx),
      roundMoney(item.estimatedPortionCostGbp * exactCalorieScale * fx)
    );
    return {
      ...item,
      gramsOrMl: scaledGrams,
      quantityLabel: `${scaledGrams}${unitSuffix}`,
      packPriceGbp: roundMoney(item.packPriceGbp * fx),
      estimatedPortionCostGbp: scaledCost,
    };
  });

  const finalProtein = Math.max(6, Math.round(goalProteinBase * exactCalorieScale));
  const finalFat = Math.max(3, Math.round(goalFatBase * exactCalorieScale));
  const targetKcalRounded = Math.max(120, Math.round(goalCaloriesBase * exactCalorieScale));
  const finalCarbs = Math.max(
    6,
    Math.round((targetKcalRounded - finalProtein * 4 - finalFat * 9) / 4)
  );
  const finalCalories = finalProtein * 4 + finalCarbs * 4 + finalFat * 9;
  const finalFibre = Math.max(
    2,
    Math.round(template.fibreGrams * ((goalMult.carbMult + goalMult.vegMult) / 2) * exactCalorieScale)
  );

  const totalCost = roundMoney(
    finalIngredients.reduce((acc, item) => acc + item.estimatedPortionCostGbp, 0)
  );

  const recipeIngredientsList = finalIngredients.map((i) => ({
    name: i.name,
    quantityLabel: i.quantityLabel,
    gramsOrMl: i.gramsOrMl,
    category: i.category,
    estimatedPortionCostGbp: i.estimatedPortionCostGbp,
  }));

  const finalTitle = loc ? localizeTitleAndCopy(title, loc, meatQualityTier) : title;
  const finalBatchNote = loc
    ? localizeTitleAndCopy(
        `${goalMult.goalLabel} portion (${finalCalories} kcal) · ${template.servingsBatchNote}`,
        loc,
        meatQualityTier
      )
    : `${goalMult.goalLabel} portion (${finalCalories} kcal) · ${template.servingsBatchNote}`;
  const finalHydrationNote = loc
    ? localizeTitleAndCopy(template.hydrationPairingNote, loc, meatQualityTier)
    : template.hydrationPairingNote;
  const finalSavingTip = loc
    ? localizeTitleAndCopy(template.moneySavingTip, loc, meatQualityTier)
    : template.moneySavingTip;
  const finalSteps = loc
    ? cookingSteps.map((s) => localizeTitleAndCopy(s, loc, meatQualityTier))
    : cookingSteps;

  const cachedDishImageUrl = resolveCachedDishImageUrl({
    title: finalTitle,
    cuisineStyle: template.cuisineLabel,
    primaryProtein,
    ingredients: recipeIngredientsList,
  });

  return {
    recipe: {
      id: `${template.id}_${overrideMeatId || 'diet'}_${carbVariant}`,
      slot: template.slot,
      title: finalTitle,
      cuisineStyle: template.cuisineLabel,
      primaryProtein,
      prepMinutes: template.prepMinutes,
      cookMinutes: template.cookMinutes,
      servingsBatchNote: finalBatchNote,
      estimatedCostPerServingGbp: totalCost,
      caloriesKcal: finalCalories,
      proteinGrams: finalProtein,
      carbsGrams: finalCarbs,
      fatGrams: finalFat,
      fibreGrams: finalFibre,
      hydrationPairingNote: finalHydrationNote,
      moneySavingTip: finalSavingTip,
      ingredients: recipeIngredientsList,
      cookingMethodSteps: finalSteps,
      ...(cachedDishImageUrl ? { dishImageUrl: cachedDishImageUrl } : {}),
    },
    rawPackMeta: finalIngredients,
  };
}

// Proportional slot allocator using Largest Remainder so weekly slot counts strictly reflect user preference weights
function allocateWeightedQuotas<T extends { id: string; weight: number }>(
  items: T[],
  totalSlots: number
): string[] {
  if (items.length === 0) return [];
  if (items.length === 1) return Array(totalSlots).fill(items[0].id);

  const totalWeight = items.reduce((s, item) => s + item.weight, 0);
  const rawQuotas = items.map((item) => {
    const exact = (item.weight / totalWeight) * totalSlots;
    const minGuaranteed = items.length <= totalSlots ? 1 : 0;
    const floorVal = Math.max(minGuaranteed, Math.floor(exact));
    return {
      id: item.id,
      weight: item.weight,
      count: floorVal,
      remainder: exact - Math.floor(exact),
    };
  });

  let currentSum = rawQuotas.reduce((s, q) => s + q.count, 0);
  while (currentSum > totalSlots) {
    rawQuotas.sort((a, b) => b.count - a.count || a.weight - b.weight);
    if (rawQuotas[0].count > 1) {
      rawQuotas[0].count -= 1;
      currentSum -= 1;
    } else {
      break;
    }
  }
  while (currentSum < totalSlots) {
    rawQuotas.sort((a, b) => b.remainder - a.remainder || b.weight - a.weight);
    for (const q of rawQuotas) {
      if (currentSum >= totalSlots) break;
      q.count += 1;
      currentSum += 1;
    }
  }

  // Interleave items evenly across the week so consecutive slots don't clump the same cuisine or same protein
  const buckets = rawQuotas.map((q) => ({ id: q.id, remaining: q.count, total: q.count }));
  const sequence: string[] = [];
  for (let step = 0; step < totalSlots; step++) {
    const lastId = sequence[sequence.length - 1];
    buckets.sort(
      (a, b) => b.remaining / Math.max(1, b.total) - a.remaining / Math.max(1, a.total) || b.remaining - a.remaining
    );
    const pick =
      buckets.find((b) => b.remaining > 0 && b.id !== lastId) ||
      buckets.find((b) => b.remaining > 0) ||
      buckets[0];
    sequence.push(pick.id);
    pick.remaining = Math.max(0, pick.remaining - 1);
  }

  return sequence;
}

function extractClientIpFingerprint(req: Request): string {
  const cfIp = req.headers['cf-connecting-ip'];
  const xff = req.headers['x-forwarded-for'];
  const xReal = req.headers['x-real-ip'];
  let rawIp = '';
  if (typeof cfIp === 'string' && cfIp.trim()) {
    rawIp = cfIp.trim();
  } else if (typeof xff === 'string' && xff.trim()) {
    rawIp = xff.split(',')[0]?.trim() || '';
  } else if (Array.isArray(xff) && xff[0]) {
    rawIp = String(xff[0]).split(',')[0]?.trim() || '';
  } else if (typeof xReal === 'string' && xReal.trim()) {
    rawIp = xReal.trim();
  } else {
    rawIp = req.ip || req.socket?.remoteAddress || 'unknown';
  }
  const normalizedIp = rawIp.replace(/^::ffff:/i, '').trim().toLowerCase() || 'unknown';
  return crypto
    .createHash('sha256')
    .update(`jsc-meal-planner-ip-v1:${normalizedIp}`)
    .digest('hex')
    .slice(0, 24);
}

export function registerMealTrackerProRoutes(
  app: Express,
  getAiClient: () => GoogleGenAI | null
): void {
  // =========================================================================
  // 0. RESOLVE USER LOCATION & IP FINGERPRINT EXCLUSIVELY FOR THIS SCHEDULE
  // =========================================================================
  app.get('/api/meal-tracker-pro/client-ip-fingerprint', (req: Request, res: Response) => {
    res.status(200).json({ ipHash: extractClientIpFingerprint(req) });
  });

  app.post('/api/meal-tracker-pro/resolve-location', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        latitude?: number;
        longitude?: number;
        locationQuery?: string;
        countryCodeHint?: string;
      };
      const resolved = await resolveMealPlannerLocation(body);
      res.status(200).json({
        location: resolved,
        ipHash: extractClientIpFingerprint(req),
      });
    } catch {
      res.status(500).json({ error: 'Unable to resolve meal planner location right now.' });
    }
  });

  // =========================================================================
  // 1. STAGE 1: INTERPRET QUESTIONNAIRE + HYDRATION + SUGGEST WEEKLY BUDGET
  // =========================================================================
  app.post('/api/meal-tracker-pro/interpret-profile', async (req: Request, res: Response) => {
    const userKey = resolveQuotaUserKey(req);
    const planTier = resolveQuotaPlanTier(req);
    const fairUsagePrecheck = getFairUsageSnapshot(userKey, planTier);
    if (!fairUsagePrecheck.mealPlanner.allowed) {
      res.status(429).json({
        errorCode: 'FAIR_USAGE_LIMIT_REACHED',
        error: fairUsagePrecheck.mealPlanner.blockedMessage,
        fairUsage: fairUsagePrecheck,
      });
      return;
    }

    const q = normaliseQuestionnaire((req.body || {}) as QuestionnairePayload);
    const loc = await resolveMealPlannerLocation(q.plannerLocationInput);
    const targets = computeTargetsFromQuestionnaire(q);

    const adults = q.householdAdults;
    const dietMultiplier =
      q.dietaryType === 'vegan' ? 0.88 : q.dietaryType === 'vegetarian' ? 0.92 : 1.0;
    const isMeat = q.dietaryType === 'meat_eater';
    const saverMeatFactor = isMeat ? 0.58 + 0.42 * MEAT_QUALITY_MULTIPLIER.standard : 1.0;
    const balancedMeatFactor = isMeat ? 0.58 + 0.42 * MEAT_QUALITY_MULTIPLIER.butcher_choice : 1.0;
    const premiumMeatFactor = isMeat ? 0.58 + 0.42 * MEAT_QUALITY_MULTIPLIER.premium_artisan : 1.0;

    const saverWeekly = Math.round(36 * adults * dietMultiplier * saverMeatFactor * loc.fxPerGbp);
    const balancedWeekly = Math.round(
      46 * adults * dietMultiplier * balancedMeatFactor * loc.fxPerGbp
    );
    const premiumWeekly = Math.round(
      56 * adults * dietMultiplier * premiumMeatFactor * loc.fxPerGbp
    );
    const recommendedWeeklyBudgetGbp =
      q.meatQualityTier === 'premium_artisan'
        ? premiumWeekly
        : q.meatQualityTier === 'butcher_choice'
          ? balancedWeekly
          : saverWeekly;

    const highStyles = q.cuisinePreferences
      .filter((c) => c.level === 'high')
      .map((c) => c.label);
    const otherStyles = q.cuisinePreferences
      .filter((c) => c.level !== 'high')
      .map((c) => `${c.label} (${c.level})`);

    const cuisineMixSummary =
      highStyles.length > 0
        ? `Strictly building your menu around ${highStyles.join(', ')} as headline flavours${
            otherStyles.length > 0 ? `, rotated with ${otherStyles.join(', ')}` : ''
          } — with every meal different across the week.`
        : `Varied weekly rotation strictly across ${q.cuisinePreferences.map((c) => `${c.label} (${c.level})`).join(', ')}.`;

    const meatStrategySummary =
      q.dietaryType === 'meat_eater'
        ? `Lunches and dinners anchored around ${MEAT_QUALITY_LABELS[q.meatQualityTier]} cuts (${q.meatPreferences
            .map((m) => `${m.label} (${m.level})`)
            .join(', ')}) calibrated for supermarkets in ${loc.displayLabel} (${loc.supermarkets
            .map((s) => s.storeName)
            .slice(0, 4)
            .join(', ')}), cross-using whole packs across distinct dishes to minimise food waste.`
        : q.dietaryType === 'vegetarian'
          ? `100% Vegetarian rotation tailored to ${loc.displayLabel} grocers across free-range eggs, high-protein natural yoghurt, reduced-fat grill cheese/paneer, chickpeas, red lentils & beans.`
          : `100% Plant-Based Vegan rotation tailored to ${loc.displayLabel} grocers combining extra-firm tofu, split red lentils, black beans, cannellini beans, chickpeas & seeds.`;

    const allExclusions = [
      ...q.allergies,
      ...q.avoidedFoodGroups,
      ...(q.customExclusionsText ? [q.customExclusionsText] : []),
    ];

    const fallbackInterpretation = {
      profileHeadline: `${
        q.fitnessGoal === 'lose_weight'
          ? 'High-Satiety Fat-Loss'
          : q.fitnessGoal === 'build_strength'
            ? 'Strength & Power Performance'
            : q.fitnessGoal === 'lean_muscle'
              ? 'Lean Muscle Recomp'
              : q.fitnessGoal === 'endurance_fitness'
                ? 'Endurance & Stamina'
                : 'Balanced Whole-Food Energy'
      } · ${
        q.dietaryType === 'meat_eater'
          ? `Custom Meat & Fish (${MEAT_QUALITY_LABELS[q.meatQualityTier]})`
          : q.dietaryType === 'vegetarian'
            ? 'Vegetarian'
            : '100% Vegan'
      } · ${targets.caloriesKcal} kcal/day`,
      aiSummaryParagraph: `Calibrated for your ${q.fitnessGoal.replace('_', ' ')} goal, ${q.bodyWeightKg}kg weight, ${q.trainingDaysPerWeek} weekly sessions, and ${q.dietaryType.replace('_', ' ')} profile at ${targets.caloriesKcal} kcal and ${targets.proteinGrams}g protein per day, paired with a ${targets.waterLitres.toFixed(1)}L daily hydration target. Local grocery assumptions and stocked produce are tailored for ${loc.displayLabel} (${loc.currencyCode}) across ${loc.supermarkets.map((s) => s.storeName).slice(0, 4).join(', ')}.`,
      dailyTargets: targets,
      hydrationGuidance: {
        headline: `Target ${targets.waterLitres.toFixed(1)} Litres (${targets.waterGlasses250ml} × 250ml glasses) of water every single day`,
        dailyLitres: targets.waterLitres,
        scheduleTips: [
          '07:30 Morning Kickstart: Drink 500ml water immediately on waking before tea/coffee to rehydrate overnight fluid loss.',
          'Pre-Meal Satiety Rule: Drink 400–500ml water 15 minutes before Lunch and Dinner to boost digestion and curb cravings.',
          `Training Window (${q.trainingDaysPerWeek} days/wk): Sip an extra 500–750ml water across your training session.`,
          'Evening Taper: Complete your final glass 60–90 minutes before bed so sleep quality stays uninterrupted.',
        ],
      },
      dietaryComplianceNotes:
        allExclusions.length > 0
          ? [
              `Strictly excluding & substituting safe alternatives for: ${allExclusions.join(', ')}.`,
              ...loc.produceAssumptions,
            ]
          : [
              'No specific food allergies flagged — full whole-food variety enabled.',
              ...loc.produceAssumptions,
            ],
      cuisineMixSummary,
      meatStrategySummary,
      suggestedBudgetTiers: [
        {
          id: 'saver' as const,
          label: 'Smart Value Saver',
          weeklyGbp: saverWeekly,
          fourteenDayGbp: saverWeekly * 2,
          recommendedMeatQualityTier: 'standard' as MeatQualityTier,
          description: isMeat
            ? `Everyday Value cuts, bulk packs & lowest-cost staples across ${loc.supermarkets[0]?.storeName || 'local discount'} & regional grocers`
            : `Value bulk packs & zero-waste pack cross-utilisation across ${loc.supermarkets[0]?.storeName || 'local discount'} & regional grocers`,
        },
        {
          id: 'balanced' as const,
          label: 'Balanced Variety (Recommended)',
          weeklyGbp: balancedWeekly,
          fourteenDayGbp: balancedWeekly * 2,
          recommendedMeatQualityTier: 'butcher_choice' as MeatQualityTier,
          description: isMeat
            ? `Free-Range & Grass-Fed (Butcher's Choice) cuts with full weekly recipe variety in ${loc.currencyCode} (${loc.currencySymbol})`
            : `Full weekly recipe variety & fresh local produce in ${loc.currencyCode} (${loc.currencySymbol})`,
        },
        {
          id: 'premium' as const,
          label: 'Prime Cuts & Extra Variety',
          weeklyGbp: premiumWeekly,
          fourteenDayGbp: premiumWeekly * 2,
          recommendedMeatQualityTier: 'premium_artisan' as MeatQualityTier,
          description: isMeat
            ? `Organic & Dry-Aged (Premium Artisan) prime cuts, wild-caught seafood & specialty local market produce`
            : `Organic & specialty local market produce with extra chef-inspired recipe variety`,
        },
      ],
      recommendedWeeklyBudgetGbp,
      currencyCode: loc.currencyCode,
      currencySymbol: loc.currencySymbol,
      fxPerGbp: loc.fxPerGbp,
      locationLabel: loc.displayLabel,
      countryCode: loc.countryCode,
      meatQualityTier: q.meatQualityTier,
      localSupermarketAssumptions: loc.produceAssumptions,
      usedLiveAi: false,
    };

    const ai = getAiClient();
    if (!ai) {
      res.status(200).json(fallbackInterpretation);
      return;
    }

    try {
      const prompt = `You are the Senior Performance Nutritionist for JSC PT & Performance.
Interpret this client's AI Meal Planner questionnaire before they confirm their weekly food budget in ${loc.currencyCode} (${loc.currencySymbol}) for the next 14 days:
- Client Local Supermarket Area (for this schedule only): ${loc.displayLabel} (Local chains: ${loc.localStoreSearchContextHint})
- Fitness Goal: ${q.fitnessGoal}
- Diet Type: ${q.dietaryType}
- Selected Meat Cut Quality Tier: ${q.dietaryType === 'meat_eater' ? MEAT_QUALITY_LABELS[q.meatQualityTier] : 'N/A (Meat-Free)'}
- Weight: ${q.bodyWeightKg}kg | Training Days/Week: ${q.trainingDaysPerWeek} | Household Adults: ${q.householdAdults}
- Daily Calorie & Macro Targets: ${targets.caloriesKcal} kcal, ${targets.proteinGrams}g protein, ${targets.carbsGrams}g carbs, ${targets.fatGrams}g fat, ${targets.waterLitres}L daily water target
- Allergies & Avoided Foods: ${allExclusions.join(', ') || 'None'}
- Preferred Food Styles (with priority): ${q.cuisinePreferences.map((c) => `${c.label}:${c.level}`).join(', ')}
- Meat & Fish Preferences: ${q.dietaryType === 'meat_eater' ? q.meatPreferences.map((m) => `${m.label}:${m.level}`).join(', ') : 'N/A (Meat-Free)'}

Write concise, encouraging English tailored to ${loc.displayLabel} (use ${loc.currencySymbol}, ${loc.currencyCode}, Litres, and local supermarket produce references where natural). Highlight how every meal across the week will be varied to match their ${q.cuisinePreferences.map((c) => c.label).join(', ')} preferences, ${MEAT_QUALITY_LABELS[q.meatQualityTier]} selection, and ${targets.caloriesKcal} kcal target while sharing fresh ingredients to minimise food waste.`;

      const rawText = await generateJsonWithModelFallback(
        ai,
        prompt,
        {
          type: Type.OBJECT,
          properties: {
            profileHeadline: { type: Type.STRING },
            aiSummaryParagraph: { type: Type.STRING },
            hydrationHeadline: { type: Type.STRING },
            hydrationScheduleTips: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            cuisineMixSummary: { type: Type.STRING },
            meatStrategySummary: { type: Type.STRING },
          },
          required: [
            'profileHeadline',
            'aiSummaryParagraph',
            'hydrationHeadline',
            'hydrationScheduleTips',
            'cuisineMixSummary',
            'meatStrategySummary',
          ],
        },
        5000
      );

      if (!rawText) {
        res.status(200).json(fallbackInterpretation);
        return;
      }

      const parsed = JSON.parse(stripJsonFences(rawText));
      res.status(200).json({
        ...fallbackInterpretation,
        profileHeadline: String(
          parsed.profileHeadline || fallbackInterpretation.profileHeadline
        ).slice(0, 110),
        aiSummaryParagraph: String(
          parsed.aiSummaryParagraph || fallbackInterpretation.aiSummaryParagraph
        ).slice(0, 520),
        hydrationGuidance: {
          headline: String(
            parsed.hydrationHeadline || fallbackInterpretation.hydrationGuidance.headline
          ).slice(0, 140),
          dailyLitres: targets.waterLitres,
          scheduleTips:
            Array.isArray(parsed.hydrationScheduleTips) && parsed.hydrationScheduleTips.length >= 3
              ? parsed.hydrationScheduleTips.map((t: unknown) => String(t)).slice(0, 4)
              : fallbackInterpretation.hydrationGuidance.scheduleTips,
        },
        cuisineMixSummary: String(
          parsed.cuisineMixSummary || fallbackInterpretation.cuisineMixSummary
        ).slice(0, 240),
        meatStrategySummary: String(
          parsed.meatStrategySummary || fallbackInterpretation.meatStrategySummary
        ).slice(0, 240),
        usedLiveAi: true,
      });
    } catch {
      res.status(200).json(fallbackInterpretation);
    }
  });

  // =========================================================================
  // 2. STAGE 2: GENERATE BUDGETED 14-DAY PLAN, RECIPES & SHOPPING LIST
  //    - Strict Goal + Target Calorie Calibration per meal & day
  //    - Strict Dietary Type (Meat Eater / Vegetarian / Vegan)
  //    - Strict Preferred Food Styles & Preference Levels
  //    - Strict Meat & Fish Preferences (including Lamb, Tuna & Custom Cuts)
  //    - 28 Distinct Meals every 7-Day Week + Core Pack Cross-Use for Min Waste
  // =========================================================================
  app.post('/api/meal-tracker-pro/generate-plan', async (req: Request, res: Response) => {
    const userKey = resolveQuotaUserKey(req);
    const planTier = resolveQuotaPlanTier(req);
    const body = (req.body || {}) as {
      questionnaire?: QuestionnairePayload & { weeklyBudgetGbp?: number };
      weeklyBudgetGbp?: number;
      variationSeed?: number;
      isBudgetRecalculation?: boolean;
      useCheapestMinimumBudget?: boolean;
    };
    const isBudgetRecalculation = Boolean(body.isBudgetRecalculation);

    let latestFairUsage: ReturnType<typeof getFairUsageSnapshot>;
    if (isBudgetRecalculation) {
      latestFairUsage = getFairUsageSnapshot(userKey, planTier);
    } else {
      const plannerQuota = consumeFairUsageQuota(userKey, 'mealPlanner', planTier);
      if (!plannerQuota.allowed) {
        res.status(429).json({
          errorCode: 'FAIR_USAGE_LIMIT_REACHED',
          error: plannerQuota.snapshot.mealPlanner.blockedMessage,
          fairUsage: plannerQuota.snapshot,
        });
        return;
      }
      latestFairUsage = plannerQuota.snapshot;
    }

    const q = normaliseQuestionnaire(body.questionnaire || {});
    const loc = await resolveMealPlannerLocation(q.plannerLocationInput);
    const sym = loc.currencySymbol;
    const fx = loc.fxPerGbp;
    const meatMult =
      q.dietaryType === 'meat_eater' ? MEAT_QUALITY_MULTIPLIER[q.meatQualityTier] : 1.0;
    const meatBudgetFactor = q.dietaryType === 'meat_eater' ? 0.58 + 0.42 * meatMult : 1.0;

    const targets = computeTargetsFromQuestionnaire(q);
    const adults = q.householdAdults;
    const rawBudget = body.weeklyBudgetGbp ?? body.questionnaire?.weeklyBudgetGbp;
    const useCheapestMinimumBudget =
      body.useCheapestMinimumBudget !== undefined
        ? Boolean(body.useCheapestMinimumBudget)
        : rawBudget === undefined;
    const minBudgetLocal = Math.max(15, Math.round(15 * fx));
    const maxBudgetLocal = Math.round(600 * fx);
    const defaultBudgetLocal = Math.round(48 * adults * meatBudgetFactor * fx);
    let weeklyBudgetGbp = Math.min(
      maxBudgetLocal,
      Math.max(minBudgetLocal, roundMoney(Number(rawBudget) || defaultBudgetLocal))
    );
    let fourteenDayBudgetGbp = roundMoney(weeklyBudgetGbp * 2);
    const seedOffset = Math.max(0, Math.abs(Math.floor(Number(body.variationSeed) || 0)));

    const rotateArray = <T>(arr: T[], shift: number): T[] => {
      if (arr.length <= 1) return [...arr];
      const k = ((shift % arr.length) + arr.length) % arr.length;
      if (k === 0) return [...arr];
      return [...arr.slice(k), ...arr.slice(0, k)];
    };

    const allergyTextLower = q.allergies.join(' | ').toLowerCase();
    const avoidedTextLower = [...q.avoidedFoodGroups, q.customExclusionsText]
      .join(' | ')
      .toLowerCase();

    const avoidEggs = q.dietaryType === 'vegan' || allergyTextLower.includes('egg') || avoidedTextLower.includes('egg');
    const avoidBeans = avoidedTextLower.includes('beans') || avoidedTextLower.includes('lentils');
    const hasFishAllergy = allergyTextLower.includes('fish') && !allergyTextLower.includes('shellfish');
    const hasShellfishAllergy =
      allergyTextLower.includes('shellfish') ||
      allergyTextLower.includes('crustacean') ||
      allergyTextLower.includes('mollusc') ||
      avoidedTextLower.includes('shellfish') ||
      avoidedTextLower.includes('crustacean');

    // Calorie split per daily slot summing to 100% of targets.caloriesKcal
    const slotCalorieTargets: Record<MealSlot, number> = {
      Breakfast: Math.round(targets.caloriesKcal * 0.24),
      Lunch: Math.round(targets.caloriesKcal * 0.31),
      Dinner: Math.round(targets.caloriesKcal * 0.34),
      Snack:
        targets.caloriesKcal -
        Math.round(targets.caloriesKcal * 0.24) -
        Math.round(targets.caloriesKcal * 0.31) -
        Math.round(targets.caloriesKcal * 0.34),
    };

    const selectedCuisineSet = new Set(q.cuisinePreferences.map((c) => c.styleId));

    // 1. Build Breakfast pool (14+ distinct options per diet)
    let breakfastPool = MASTER_RECIPES.filter((r) => {
      if (r.slot !== 'Breakfast') return false;
      if (!r.allowedDiets.includes(q.dietaryType)) return false;
      if (avoidEggs && r.ingredients.some((i) => i.allergenTags?.includes('eggs'))) return false;
      if (avoidBeans && q.dietaryType !== 'vegan' && r.ingredients.some((i) => /chickpea|bean|lentil/i.test(i.name))) {
        return false;
      }
      return true;
    });
    if (breakfastPool.length === 0) {
      breakfastPool = MASTER_RECIPES.filter(
        (r) => r.slot === 'Breakfast' && r.allowedDiets.includes(q.dietaryType)
      );
    }
    breakfastPool = rotateArray(breakfastPool, seedOffset % Math.max(1, breakfastPool.length));
    breakfastPool = [...breakfastPool].sort((a, b) => {
      const aMatch = selectedCuisineSet.has(a.cuisineId) ? 1 : 0;
      const bMatch = selectedCuisineSet.has(b.cuisineId) ? 1 : 0;
      return bMatch - aMatch;
    });

    // 2. Build Snack pool (14+ distinct options per diet)
    let snackPool = MASTER_RECIPES.filter((r) => {
      if (r.slot !== 'Snack') return false;
      if (!r.allowedDiets.includes(q.dietaryType)) return false;
      if (avoidEggs && r.ingredients.some((i) => i.allergenTags?.includes('eggs'))) return false;
      if (avoidBeans && q.dietaryType !== 'vegan' && r.ingredients.some((i) => /chickpea|bean|lentil/i.test(i.name))) {
        return false;
      }
      return true;
    });
    if (snackPool.length === 0) {
      snackPool = MASTER_RECIPES.filter(
        (r) => r.slot === 'Snack' && r.allowedDiets.includes(q.dietaryType)
      );
    }
    snackPool = rotateArray(snackPool, (seedOffset * 3) % Math.max(1, snackPool.length));
    snackPool = [...snackPool].sort((a, b) => {
      const aMatch = selectedCuisineSet.has(a.cuisineId) ? 1 : 0;
      const bMatch = selectedCuisineSet.has(b.cuisineId) ? 1 : 0;
      return bMatch - aMatch;
    });

    // 3. Allocate 28 Main Meal Cuisine Slots across 14 days strictly from user's Preferred Food Styles
    const cuisineWeights = q.cuisinePreferences.map((c) => ({
      id: c.styleId,
      weight: c.level === 'high' ? 5 : c.level === 'medium' ? 3 : 1,
    }));
    const week1CuisineSlots = rotateArray(
      allocateWeightedQuotas(cuisineWeights, 14),
      seedOffset % 14
    );
    const week2CuisineSlots = rotateArray(week1CuisineSlots, 3 + (seedOffset % 5));
    const cuisineSequence28 = [...week1CuisineSlots, ...week2CuisineSlots];

    // 4. Allocate 28 Meat & Fish Slots across 14 days for Meat Eaters
    const perAdultWeekly = weeklyBudgetGbp / adults;
    const perAdultWeeklyGbpEquiv = perAdultWeekly / Math.max(0.5, fx);
    let meatSequence28: Array<string | undefined> = Array(28).fill(undefined);
    if (q.dietaryType === 'meat_eater') {
      const safeMeatPrefs = q.meatPreferences.filter((mp) => {
        const meta = resolveMeatCutMetadata(mp.meatId, q.meatPreferences);
        if (!meta) return false;
        if (hasFishAllergy && meta.family === 'fish') return false;
        if (hasShellfishAllergy && meta.family === 'seafood') return false;
        if (
          isServerMeatExcluded(
            mp.meatId,
            mp.label,
            q.allergies,
            q.avoidedFoodGroups,
            q.customExclusionsText
          )
        ) {
          return false;
        }
        return true;
      });
      const activeMeatPrefs =
        safeMeatPrefs.length > 0
          ? safeMeatPrefs
          : [{ meatId: 'chicken_breast', label: 'Chicken Breast Fillets', level: 'primary' as const }];

      const meatWeights = activeMeatPrefs.map((mp) => {
        const isPremium = ['beef_steak', 'lamb', 'salmon_fillets', 'prawns'].includes(mp.meatId);
        const baseWeight = mp.level === 'primary' ? 5 : mp.level === 'regular' ? 3 : 1;
        return {
          id: mp.meatId,
          weight:
            isPremium && q.meatQualityTier === 'standard'
              ? Math.max(1, baseWeight - 1)
              : isPremium && q.meatQualityTier === 'premium_artisan'
                ? baseWeight + 1
                : baseWeight,
        };
      });

      const week1MeatSlots = rotateArray(
        allocateWeightedQuotas(meatWeights, 14),
        (seedOffset * 2) % 14
      );
      const week2MeatSlots = rotateArray(week1MeatSlots, 5 + (seedOffset % 5));
      meatSequence28 = [...week1MeatSlots, ...week2MeatSlots];
    }

    // Unified 14-day rolling non-repetition tracker across ALL 4 daily slots.
    // Rule: If a meal appears on dayIndex `d`, it must NEVER appear again on `d` or `d+1 .. d+7` (min gap >= 8 days).
    const lastUsedDayByTitle = new Map<string, number>();
    const usedMainTemplateIds14 = new Map<string, number>();

    const canUseTitleOnDay = (normTitle: string, dayIndex: number, requireBrandNew: boolean): boolean => {
      const lastDay = lastUsedDayByTitle.get(normTitle);
      if (lastDay === undefined) return true;
      if (requireBrandNew) return false;
      return dayIndex - lastDay >= 8;
    };

    const registerUsedTitle = (title: string, dayIndex: number) => {
      lastUsedDayByTitle.set(title.trim().toLowerCase(), dayIndex);
    };

    const breakfastSnackStyleTouches = [
      'with Toasted Pumpkin & Chia Crunch',
      'with Warm Cinnamon Fruit Swirl',
      'with Crushed Seed & Herb Garnish',
      'with Crisp Apple & Toasted Oat Topping',
    ];

    const pickSlotFromPool = (
      pool: MasterRecipeTemplate[],
      slot: 'Breakfast' | 'Snack',
      dayIndex: number
    ) => {
      const targetCal = slotCalorieTargets[slot];
      const rotated = rotateArray(pool, dayIndex);

      // Pass 1: Completely unused across all 14 days
      // Pass 2: Not used within the last 7 days (dayIndex - lastDay >= 8)
      for (const requireBrandNew of [true, false]) {
        for (const tpl of rotated) {
          const adapted = adaptTemplateForAllergiesAndPrefs(tpl, q, {
            targetSlotCaloriesKcal: targetCal,
            loc,
          });
          const norm = adapted.recipe.title.trim().toLowerCase();
          if (canUseTitleOnDay(norm, dayIndex, requireBrandNew)) {
            registerUsedTitle(adapted.recipe.title, dayIndex);
            return adapted;
          }
        }
      }

      // Pass 3: Culinary prep variation if severe allergy exclusions shrank pool below 8 items
      for (let v = 0; v < rotated.length * breakfastSnackStyleTouches.length; v++) {
        const tpl = rotated[v % rotated.length];
        const touch = breakfastSnackStyleTouches[Math.floor(v / rotated.length) % breakfastSnackStyleTouches.length];
        const adapted = adaptTemplateForAllergiesAndPrefs(tpl, q, {
          targetSlotCaloriesKcal: targetCal,
          loc,
        });
        const customTitle = `${adapted.recipe.title} ${touch}`;
        if (canUseTitleOnDay(customTitle.trim().toLowerCase(), dayIndex, false)) {
          registerUsedTitle(customTitle, dayIndex);
          return {
            ...adapted,
            recipe: {
              ...adapted.recipe,
              title: customTitle,
            },
          };
        }
      }

      const fallbackAdapted = adaptTemplateForAllergiesAndPrefs(rotated[0], q, {
        targetSlotCaloriesKcal: targetCal,
        loc,
      });
      const fallbackTitle = `${fallbackAdapted.recipe.title} (Day ${dayIndex + 1} Special)`;
      registerUsedTitle(fallbackTitle, dayIndex);
      return {
        ...fallbackAdapted,
        recipe: {
          ...fallbackAdapted.recipe,
          title: fallbackTitle,
        },
      };
    };

    const carbRotationVariants: CarbVariantStyle[] = [
      'standard',
      'rice',
      'potato',
      'couscous',
      'wrap',
      'penne',
    ];

    const culinaryStyleTouches = [
      'with Charred Bell Peppers & Spinach',
      'with Garlic-Herb Roasted Greens',
      'with Blistered Cherry Tomatoes & Herbs',
      'with Caramelised Onion & Crisp Broccoli',
    ];

    let otherShellfishOccurrenceCount = 0;

    const pickUniqueMainMealForDay = (
      slot: 'Lunch' | 'Dinner',
      dayIndex: number,
      targetCuisineId: string,
      targetMeatId: string | undefined,
      slotCalTarget: number,
      slotCounter: number
    ) => {
      const shellfishRotationIndex =
        targetMeatId === 'other_shellfish' ? otherShellfishOccurrenceCount++ : slotCounter;
      const targetMeatMeta = resolveMeatCutMetadata(targetMeatId, q.meatPreferences, {
        cuisineId: targetCuisineId,
        rotationIndex: shellfishRotationIndex,
        perAdultWeeklyGbp: perAdultWeeklyGbpEquiv,
        excludedTextLower: `${allergyTextLower} | ${avoidedTextLower}`,
      });

      let cuisineTemplates = MASTER_RECIPES.filter(
        (r) =>
          (r.slot === 'Lunch' || r.slot === 'Dinner') &&
          r.cuisineId === targetCuisineId &&
          r.allowedDiets.includes(q.dietaryType) &&
          (targetMeatId === 'other_shellfish' || r.meatId !== 'other_shellfish')
      );
      if (avoidBeans && q.dietaryType === 'meat_eater') {
        const beanFree = cuisineTemplates.filter(
          (r) => !r.ingredients.some((i) => /chickpea|bean|lentil/i.test(i.name))
        );
        if (beanFree.length > 0) cuisineTemplates = beanFree;
      }
      if (cuisineTemplates.length === 0) {
        cuisineTemplates = MASTER_RECIPES.filter(
          (r) =>
            (r.slot === 'Lunch' || r.slot === 'Dinner') &&
            r.allowedDiets.includes(q.dietaryType) &&
            (targetMeatId === 'other_shellfish' || r.meatId !== 'other_shellfish')
        );
      }

      const rotatedBase = rotateArray(
        cuisineTemplates,
        (seedOffset + slotCounter) % Math.max(1, cuisineTemplates.length)
      );

      const rankedTemplates = [...rotatedBase].sort((a, b) => {
        const aLast = usedMainTemplateIds14.get(a.id);
        const bLast = usedMainTemplateIds14.get(b.id);
        const aFresh = aLast === undefined ? 2 : dayIndex - aLast >= 8 ? 1 : 0;
        const bFresh = bLast === undefined ? 2 : dayIndex - bLast >= 8 ? 1 : 0;
        if (aFresh !== bFresh) return bFresh - aFresh;

        if (targetMeatId === 'other_shellfish') {
          const aNativeShellfish = a.meatId === 'other_shellfish' ? 1 : 0;
          const bNativeShellfish = b.meatId === 'other_shellfish' ? 1 : 0;
          if (aNativeShellfish !== bNativeShellfish) return bNativeShellfish - aNativeShellfish;
        }

        const aFamilyOk =
          !targetMeatMeta || !a.compatibleMeatFamilies || a.compatibleMeatFamilies.includes(targetMeatMeta.family)
            ? 1
            : 0;
        const bFamilyOk =
          !targetMeatMeta || !b.compatibleMeatFamilies || b.compatibleMeatFamilies.includes(targetMeatMeta.family)
            ? 1
            : 0;
        if (aFamilyOk !== bFamilyOk) return bFamilyOk - aFamilyOk;

        const aSlotMatch = a.slot === slot ? 1 : 0;
        const bSlotMatch = b.slot === slot ? 1 : 0;
        return bSlotMatch - aSlotMatch;
      });

      const rotatedCarbVariants = rotateArray(
        carbRotationVariants,
        (seedOffset + Math.floor(slotCounter / 2)) % carbRotationVariants.length
      );

      // Pass 1: Completely brand-new meal title across all 14 days
      // Pass 2: Meal title not repeated within the last 7 days (dayIndex - lastDay >= 8)
      for (const requireBrandNew of [true, false]) {
        for (const variant of rotatedCarbVariants) {
          for (const tpl of rankedTemplates) {
            for (const vegCheese of q.dietaryType === 'vegetarian'
              ? [slotCounter % 2 === 1, slotCounter % 2 === 0]
              : [false]) {
              const candidate = adaptTemplateForAllergiesAndPrefs(tpl, q, {
                overrideMeatId: targetMeatId,
                targetSlotCaloriesKcal: slotCalTarget,
                carbVariant: variant,
                useVegetarianCheeseVariant: vegCheese,
                shellfishVariantIndex: shellfishRotationIndex,
                perAdultWeeklyGbp: perAdultWeeklyGbpEquiv,
                loc,
              });
              const normTitle = candidate.recipe.title.trim().toLowerCase();
              if (canUseTitleOnDay(normTitle, dayIndex, requireBrandNew)) {
                registerUsedTitle(candidate.recipe.title, dayIndex);
                usedMainTemplateIds14.set(tpl.id, dayIndex);
                return {
                  ...candidate,
                  recipe: {
                    ...candidate.recipe,
                    slot,
                  },
                };
              }
            }
          }
        }
      }

      // Pass 3: If user selected 1 single cuisine + 1 single meat across all 28 main slots, pair with distinct culinary veg/herb finishes
      for (const touch of culinaryStyleTouches) {
        for (const variant of rotatedCarbVariants) {
          for (const tpl of rankedTemplates) {
            const baseCandidate = adaptTemplateForAllergiesAndPrefs(tpl, q, {
              overrideMeatId: targetMeatId,
              targetSlotCaloriesKcal: slotCalTarget,
              carbVariant: variant,
              shellfishVariantIndex: shellfishRotationIndex,
              perAdultWeeklyGbp: perAdultWeeklyGbpEquiv,
              loc,
            });
            const styledTitle = `${baseCandidate.recipe.title} ${touch}`;
            if (canUseTitleOnDay(styledTitle.trim().toLowerCase(), dayIndex, false)) {
              registerUsedTitle(styledTitle, dayIndex);
              usedMainTemplateIds14.set(tpl.id, dayIndex);
              return {
                ...baseCandidate,
                recipe: {
                  ...baseCandidate.recipe,
                  slot,
                  title: styledTitle,
                },
              };
            }
          }
        }
      }

      const baseFallback = adaptTemplateForAllergiesAndPrefs(rankedTemplates[0], q, {
        overrideMeatId: targetMeatId,
        targetSlotCaloriesKcal: slotCalTarget,
        carbVariant: rotatedCarbVariants[0],
        shellfishVariantIndex: shellfishRotationIndex,
        perAdultWeeklyGbp: perAdultWeeklyGbpEquiv,
        loc,
      });
      const uniqueTitle = `${baseFallback.recipe.title} (Chef's Day ${dayIndex + 1} ${slot})`;
      registerUsedTitle(uniqueTitle, dayIndex);
      return {
        ...baseFallback,
        recipe: {
          ...baseFallback.recipe,
          slot,
          title: uniqueTitle,
        },
      };
    };

    // Aggregate shopping list ingredients across Week 1 (Days 1-7) and Week 2 (Days 8-14)
    interface AggregatedBucket {
      name: string;
      category: IngredientCategory;
      packSizeLabel: string;
      packPriceGbp: number;
      packGramsOrMl: number;
      week1Grams: number;
      week2Grams: number;
      usedInMealsCount: number;
    }
    const shoppingBuckets = new Map<string, AggregatedBucket>();

    const recordIngredientsIntoWeek = (rawMeta: RecipeIngredientDef[], weekNumber: 1 | 2) => {
      rawMeta.forEach((item) => {
        const key = item.name.toLowerCase();
        const existing = shoppingBuckets.get(key) || {
          name: item.name,
          category: item.category,
          packSizeLabel: item.packSizeLabel,
          packPriceGbp: item.packPriceGbp,
          packGramsOrMl: item.packGramsOrMl,
          week1Grams: 0,
          week2Grams: 0,
          usedInMealsCount: 0,
        };
        const householdAmount = item.gramsOrMl * adults;
        if (weekNumber === 1) {
          existing.week1Grams += householdAmount;
        } else {
          existing.week2Grams += householdAmount;
        }
        existing.usedInMealsCount += 1;
        shoppingBuckets.set(key, existing);
      });
    };

    const shopDrinkAmt = formatMoneyText(roundMoney(1.8 * fx), sym);
    const waterDayNotes = [
      'Start the week strong: 500ml water on waking + 500ml before each main meal.',
      'Keep a 1L bottle filled at your desk — finish Bottle #1 before 1pm, Bottle #2 before 5pm.',
      'Mid-week recovery check: pale straw hydration keeps training strength & focus sharp.',
      `Add a slice of lemon or cucumber to chilled tap water instead of ${shopDrinkAmt} shop drinks.`,
      'Friday fakeaway night: drink 500ml cool water alongside spiced evening dishes.',
      'Weekend active day / Parkrun: add an extra 500ml water across your morning session.',
      'Sunday reset: sip 500ml water while checking remaining grains & spices for zero waste.',
    ];

    const planStartDate = new Date();
    planStartDate.setHours(12, 0, 0, 0);

    const days = [];
    for (let i = 0; i < 14; i++) {
      const dayNumber = i + 1;
      const weekNumber: 1 | 2 = dayNumber <= 7 ? 1 : 2;
      const dayInWeekIdx = i % 7;

      const dayDate = new Date(planStartDate);
      dayDate.setDate(planStartDate.getDate() + i);
      const dayName = dayDate.toLocaleDateString('en-GB', { weekday: 'long' });
      const dd = String(dayDate.getDate()).padStart(2, '0');
      const mm = String(dayDate.getMonth() + 1).padStart(2, '0');
      const yyyy = dayDate.getFullYear();
      const dateDdMmYyyy = `${dd}-${mm}-${yyyy}`;

      const lunchCuisine = cuisineSequence28[i * 2];
      let dinnerCuisine = cuisineSequence28[i * 2 + 1];
      if (dinnerCuisine === lunchCuisine && q.cuisinePreferences.length > 1) {
        const swapIdx = cuisineSequence28.findIndex(
          (c, idx) => idx > i * 2 + 1 && c !== lunchCuisine
        );
        if (swapIdx !== -1) {
          const tmp = cuisineSequence28[swapIdx];
          cuisineSequence28[swapIdx] = dinnerCuisine;
          dinnerCuisine = tmp;
        }
      }

      const lunchMeat = meatSequence28[i * 2];
      let dinnerMeat = meatSequence28[i * 2 + 1];
      if (
        q.dietaryType === 'meat_eater' &&
        dinnerMeat &&
        dinnerMeat === lunchMeat &&
        new Set(meatSequence28.filter(Boolean)).size > 1
      ) {
        const swapMeatIdx = meatSequence28.findIndex(
          (m, idx) => idx > i * 2 + 1 && m !== lunchMeat
        );
        if (swapMeatIdx !== -1) {
          const tmpM = meatSequence28[swapMeatIdx];
          meatSequence28[swapMeatIdx] = dinnerMeat;
          dinnerMeat = tmpM;
        }
      }

      const bfAdapted = pickSlotFromPool(breakfastPool, 'Breakfast', i);
      const lnAdapted = pickUniqueMainMealForDay(
        'Lunch',
        i,
        lunchCuisine,
        lunchMeat,
        slotCalorieTargets.Lunch,
        i * 2
      );
      const dnAdapted = pickUniqueMainMealForDay(
        'Dinner',
        i,
        dinnerCuisine,
        dinnerMeat,
        slotCalorieTargets.Dinner,
        i * 2 + 1
      );
      const snAdapted = pickSlotFromPool(snackPool, 'Snack', i);

      recordIngredientsIntoWeek(bfAdapted.rawPackMeta, weekNumber);
      recordIngredientsIntoWeek(lnAdapted.rawPackMeta, weekNumber);
      recordIngredientsIntoWeek(dnAdapted.rawPackMeta, weekNumber);
      recordIngredientsIntoWeek(snAdapted.rawPackMeta, weekNumber);

      const dailyCalories =
        bfAdapted.recipe.caloriesKcal +
        lnAdapted.recipe.caloriesKcal +
        dnAdapted.recipe.caloriesKcal +
        snAdapted.recipe.caloriesKcal;
      const dailyProtein =
        bfAdapted.recipe.proteinGrams +
        lnAdapted.recipe.proteinGrams +
        dnAdapted.recipe.proteinGrams +
        snAdapted.recipe.proteinGrams;
      const dailyCarbs =
        bfAdapted.recipe.carbsGrams +
        lnAdapted.recipe.carbsGrams +
        dnAdapted.recipe.carbsGrams +
        snAdapted.recipe.carbsGrams;
      const dailyFat =
        bfAdapted.recipe.fatGrams +
        lnAdapted.recipe.fatGrams +
        dnAdapted.recipe.fatGrams +
        snAdapted.recipe.fatGrams;
      const dailyFibre =
        bfAdapted.recipe.fibreGrams +
        lnAdapted.recipe.fibreGrams +
        dnAdapted.recipe.fibreGrams +
        snAdapted.recipe.fibreGrams;
      const dailyCost = roundMoney(
        (bfAdapted.recipe.estimatedCostPerServingGbp +
          lnAdapted.recipe.estimatedCostPerServingGbp +
          dnAdapted.recipe.estimatedCostPerServingGbp +
          snAdapted.recipe.estimatedCostPerServingGbp) *
          adults
      );

      days.push({
        dayNumber,
        weekNumber,
        dayLabel: `Day ${dayNumber} · ${dayName} (${dateDdMmYyyy})`,
        waterTargetLitres: targets.waterLitres,
        waterEncouragementNote: waterDayNotes[dayInWeekIdx],
        meals: {
          Breakfast: { ...bfAdapted.recipe, id: `d${dayNumber}_bf_${bfAdapted.recipe.id}` },
          Lunch: { ...lnAdapted.recipe, id: `d${dayNumber}_ln_${lnAdapted.recipe.id}` },
          Dinner: { ...dnAdapted.recipe, id: `d${dayNumber}_dn_${dnAdapted.recipe.id}` },
          Snack: { ...snAdapted.recipe, id: `d${dayNumber}_sn_${snAdapted.recipe.id}` },
        },
        dailyTotals: {
          caloriesKcal: dailyCalories,
          proteinGrams: dailyProtein,
          carbsGrams: dailyCarbs,
          fatGrams: dailyFat,
          fibreGrams: dailyFibre,
          estimatedCostGbp: dailyCost,
        },
      });
    }

    // Build itemised shopping list with pack counts & smart storecupboard carryover
    let rawShoppingList = Array.from(shoppingBuckets.values()).map((b, idx) => {
      const totalGrams = b.week1Grams + b.week2Grams;
      const totalPacksNeeded = Math.max(1, Math.ceil(totalGrams / Math.max(1, b.packGramsOrMl)));
      const week1Packs =
        b.category === 'Herbs & Spices'
          ? Math.max(1, Math.ceil(totalGrams / Math.max(1, b.packGramsOrMl)))
          : b.week1Grams > 0
            ? Math.max(1, Math.ceil(b.week1Grams / Math.max(1, b.packGramsOrMl)))
            : 0;
      const week2Packs =
        b.category === 'Herbs & Spices' ? 0 : Math.max(0, totalPacksNeeded - week1Packs);

      const week1CostGbp = roundMoney(week1Packs * b.packPriceGbp);
      const week2CostGbp = roundMoney(week2Packs * b.packPriceGbp);
      const total14DayCostGbp = roundMoney(week1CostGbp + week2CostGbp);

      const bulkSavingNote =
        b.category === 'Herbs & Spices'
          ? `1 jar seasons ${b.usedInMealsCount} ${b.usedInMealsCount === 1 ? 'dish' : 'dishes'} across 14 days (${sym}0 in Week 2) — tick off if already in your spice rack`
          : week2Packs === 0
            ? `Week 1 pack covers all ${b.usedInMealsCount} varied meals across both weeks (${sym}0 in Week 2)`
            : `Cross-used across ${b.usedInMealsCount} different meals — minimal leftover waste`;

      return {
        id: `shop_${idx + 1}`,
        name: b.name,
        category: b.category,
        packSizeLabel: b.packSizeLabel,
        week1Quantity: week1Packs,
        week2Quantity: week2Packs,
        week1CostGbp,
        week2CostGbp,
        total14DayCostGbp,
        usedInMealsCount: b.usedInMealsCount,
        bulkSavingNote,
      };
    });

    const categoryOrder: IngredientCategory[] = [
      'Proteins & Meat',
      'Fresh Produce',
      'Dairy, Eggs & Chilled',
      'Grains, Rice & Bakery',
      'Tins & Storecupboard',
      'Tins, Spices & Storecupboard',
      'Herbs & Spices',
    ];
    rawShoppingList.sort(
      (a, b) => categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category)
    );

    // Calculate true cheapest local supermarket minimum for these exact ingredients & cut quality
    const cheapestBaseline = computeCheapestStoreBasketBaseline(
      rawShoppingList,
      loc,
      q.meatQualityTier
    );

    if (useCheapestMinimumBudget) {
      weeklyBudgetGbp = cheapestBaseline.weeklyCostGbp;
      fourteenDayBudgetGbp = cheapestBaseline.fourteenDayCostGbp;
    }

    const week1EstimatedSpendGbp = roundMoney(
      rawShoppingList.reduce((s, i) => s + i.week1CostGbp, 0)
    );
    const week2EstimatedSpendGbp = roundMoney(
      rawShoppingList.reduce((s, i) => s + i.week2CostGbp, 0)
    );
    const total14DaySpendGbp = roundMoney(week1EstimatedSpendGbp + week2EstimatedSpendGbp);

    const typicalUnplanned14DaySpendGbp = roundMoney(
      Math.max(total14DaySpendGbp * 1.34, 152 * adults * meatBudgetFactor * fx)
    );
    const estimated14DaySavingsGbp = roundMoney(
      Math.max(12 * fx, typicalUnplanned14DaySpendGbp - cheapestBaseline.fourteenDayCostGbp)
    );
    const savingsPercentage = Math.round(
      (estimated14DaySavingsGbp / typicalUnplanned14DaySpendGbp) * 100
    );
    const withinBudget = cheapestBaseline.fourteenDayCostGbp <= fourteenDayBudgetGbp + 0.5;

    const herbsCount = rawShoppingList.filter((i) => i.category === 'Herbs & Spices').length;
    const spiceTrimLow = Math.round(4 * fx);
    const spiceTrimHigh = Math.round(8 * fx);
    const drinkSave14d = Math.round(18 * fx);

    let moneySavingTips = [
      `28 Distinct Weekly Meals, Shared Core Basket: Every breakfast, lunch, dinner, and snack in your 7-day rotation is a different dish, yet all ${rawShoppingList.length} shopping items (including ${herbsCount} herbs & spices) cross-use the same fresh packs suited to ${loc.displayLabel} supermarkets so nothing goes to waste.`,
      `Cheapest Local Supermarket Minimum (${cheapestBaseline.storeName}): Buying these exact ${MEAT_QUALITY_LABELS[q.meatQualityTier]} ingredients at ${cheapestBaseline.storeName} costs ${formatMoneyText(cheapestBaseline.weeklyCostGbp, sym)}/wk (${formatMoneyText(cheapestBaseline.fourteenDayCostGbp, sym)} over 14 days).`,
      `Spice Rack Audit First: Tick off any of the ${herbsCount} Herbs & Spices jars you already own using the Shopping List category filter to trim ${sym}${spiceTrimLow}–${sym}${spiceTrimHigh} off Week 1 immediately.`,
      `Week 1 Storecupboard Carryover: Rolled oats, 1kg rice, wholewheat pasta, couscous, seeds, and spices bought in Week 1 (${formatMoneyText(week1EstimatedSpendGbp, sym)}) carry into Week 2 (${formatMoneyText(week2EstimatedSpendGbp, sym)}).`,
      `Tap Hydration Advantage: Hitting your ${targets.waterLitres.toFixed(1)}L daily water target with a reusable bottle replaces ${sym}${drinkSave14d}+ of convenience drinks across 14 days.`,
    ];

    let budgetSummaryNote = useCheapestMinimumBudget
      ? `Your weekly budget is set to the minimum cost for these scheduled ${MEAT_QUALITY_LABELS[q.meatQualityTier]} ingredients at ${cheapestBaseline.storeName} (${formatMoneyText(cheapestBaseline.weeklyCostGbp, sym)}/wk · ${formatMoneyText(cheapestBaseline.fourteenDayCostGbp, sym)} over 14 days) — saving an estimated ${formatMoneyText(estimated14DaySavingsGbp, sym)} (${savingsPercentage}%) vs unplanned food spend.`
      : withinBudget
        ? `At ${cheapestBaseline.storeName}, your scheduled 14-day ingredients cost ${formatMoneyText(cheapestBaseline.weeklyCostGbp, sym)}/wk (${formatMoneyText(cheapestBaseline.fourteenDayCostGbp, sym)} / 14 days), sitting ${formatMoneyText(Math.max(0, roundMoney(fourteenDayBudgetGbp - cheapestBaseline.fourteenDayCostGbp)), sym)} under your ${formatMoneyText(weeklyBudgetGbp, sym)}/wk target.`
        : `Your custom target (${formatMoneyText(weeklyBudgetGbp, sym)}/wk) is ${formatMoneyText(roundMoney(cheapestBaseline.weeklyCostGbp - weeklyBudgetGbp), sym)}/wk below the cheapest supermarket minimum (${cheapestBaseline.storeName} at ${formatMoneyText(cheapestBaseline.weeklyCostGbp, sym)}/wk) — review the meal-planner adjustments below to close the gap.`;

    let usedLiveAi = false;
    const ai = getAiClient();
    if (ai && !isBudgetRecalculation) {
      try {
        const aiPrompt = `You are a Smart-Budget Sports Nutritionist for JSC PT & Performance serving a client in ${loc.displayLabel}.
Client 14-Day Plan Summary:
- Local Supermarket Region (this schedule only): ${loc.displayLabel} (${loc.localStoreSearchContextHint})
- Currency: ${loc.currencyCode} (${sym})
- Meat Cut Quality Tier: ${q.dietaryType === 'meat_eater' ? MEAT_QUALITY_LABELS[q.meatQualityTier] : 'Meat-Free'}
- Goal: ${q.fitnessGoal}, Target Calories: ${targets.caloriesKcal} kcal/day, Diet: ${q.dietaryType}
- Weekly Budget: ${formatMoneyText(weeklyBudgetGbp, sym)}/wk (${formatMoneyText(fourteenDayBudgetGbp, sym)} for 14 days)
- Calculated Plan Cost: Week 1 ${formatMoneyText(week1EstimatedSpendGbp, sym)}, Week 2 ${formatMoneyText(week2EstimatedSpendGbp, sym)}, 14-Day Total ${formatMoneyText(total14DaySpendGbp, sym)}
- Local Produce Stocked: ${loc.produceAssumptions.join(' ')}
- Cuisines chosen: ${q.cuisinePreferences.map((c) => `${c.label} (${c.level})`).join(', ')}
- Proteins chosen: ${q.dietaryType === 'meat_eater' ? q.meatPreferences.map((m) => `${m.label} (${m.level})`).join(', ') : q.dietaryType}

Return 5 sharp, practical local supermarket money-saving & zero-waste tips tailored specifically to ${loc.displayLabel} supermarkets (${loc.localStoreSearchContextHint}) and ${loc.currencySymbol} pricing, explaining how cooking different meals from shared fresh packs eliminates waste, plus a 2-sentence budget summary note.`;

        const aiRawText = await generateJsonWithModelFallback(
          ai,
          aiPrompt,
          {
            type: Type.OBJECT,
            properties: {
              budgetSummaryNote: { type: Type.STRING },
              moneySavingTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['budgetSummaryNote', 'moneySavingTips'],
          },
          5000,
          true
        );
        if (aiRawText) {
          const parsed = JSON.parse(stripJsonFences(aiRawText));
          if (parsed.budgetSummaryNote) {
            budgetSummaryNote = String(parsed.budgetSummaryNote).slice(0, 440);
          }
          if (Array.isArray(parsed.moneySavingTips) && parsed.moneySavingTips.length >= 4) {
            moneySavingTips = parsed.moneySavingTips.map((t: unknown) => String(t)).slice(0, 6);
          }
          usedLiveAi = true;
        }
      } catch {
        // Keep deterministic local budget summary & zero-waste tips
      }
    }

    res.status(200).json({
      generatedAtIso: new Date().toISOString(),
      weeklyBudgetGbp,
      fourteenDayBudgetGbp,
      householdAdults: adults,
      week1EstimatedSpendGbp,
      week2EstimatedSpendGbp,
      total14DaySpendGbp,
      typicalUnplanned14DaySpendGbp,
      estimated14DaySavingsGbp,
      savingsPercentage,
      withinBudget,
      budgetSummaryNote,
      currencyCode: loc.currencyCode,
      currencySymbol: loc.currencySymbol,
      fxPerGbp: loc.fxPerGbp,
      locationLabel: loc.displayLabel,
      countryCode: loc.countryCode,
      meatQualityTier: q.meatQualityTier,
      cheapestSupermarketName: cheapestBaseline.storeName,
      cheapestSupermarketWeeklyCostGbp: cheapestBaseline.weeklyCostGbp,
      cheapestSupermarket14DayCostGbp: cheapestBaseline.fourteenDayCostGbp,
      cheapestSupermarketWeek1CostGbp: cheapestBaseline.week1CostGbp,
      isCustomBudgetOverride: !useCheapestMinimumBudget,
      localSupermarketAssumptions: loc.produceAssumptions,
      hydrationPlan: {
        dailyWaterLitres: targets.waterLitres,
        dailyGlasses250ml: targets.waterGlasses250ml,
        headline: `Daily Water Intake Target: ${targets.waterLitres.toFixed(1)} Litres (${targets.waterGlasses250ml} × 250ml glasses)`,
        checkpoints: [
          'Morning Wake-Up: 500ml water within 15 minutes of waking',
          'Mid-Morning & Pre-Lunch: 750ml water before 13:00',
          'Afternoon & Training Window: 1,000ml water between 13:00 and 18:00',
          `Evening Dinner & Wind-Down: Final ${Math.max(0.4, roundMoney(targets.waterLitres - 2.25)).toFixed(2)}L with dinner`,
        ],
      },
      moneySavingTips,
      batchCookingStrategy: [
        'Smart Pack Splitting (Day 1): Divide bulk protein packs into single-meal portions on arrival — use half fresh in Days 1–3 across two different cuisines and freeze the rest for Days 4–7.',
        'Shared Veg Prep (20 mins): Wash & dice bell peppers, onions, and carrots once into airtight tubs ready to drop into stir-fries, curries, wraps, and traybakes with zero trimmings wasted.',
        'Carryover Audit (Day 7): Check remaining rolled oats, basmati rice, pasta, seeds & spice jars before starting your lighter Week 2 top-up shop.',
      ],
      days,
      shoppingList: rawShoppingList,
      usedLiveAi,
      fairUsage: latestFairUsage,
    });
  });

  // =========================================================================
  // 3. LOCAL CHEAPEST STORES & INGREDIENT PRICE COMPARISON (WITH SEARCH GROUNDING)
  // =========================================================================
  app.post('/api/meal-tracker-pro/search-local-stores', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      locationQuery?: string;
      latitude?: number;
      longitude?: number;
      meatQualityTier?: MeatQualityTier | string;
      dietaryType?: DietaryType | string;
      weeklyBudgetGbp?: number;
      skipLiveSearch?: boolean;
      shoppingList?: Array<{
        name: string;
        category?: string;
        packSizeLabel: string;
        week1Quantity: number;
        week2Quantity: number;
        week1CostGbp: number;
      }>;
    };

    const loc = await resolveMealPlannerLocation({
      latitude: body.latitude,
      longitude: body.longitude,
      locationQuery: body.locationQuery,
    });
    const meatQualityTier = normaliseMeatQualityTier(body.meatQualityTier);
    const sym = loc.currencySymbol;
    const fx = loc.fxPerGbp;
    const meatMult =
      body.dietaryType === 'vegetarian' || body.dietaryType === 'vegan'
        ? 1.0
        : MEAT_QUALITY_MULTIPLIER[meatQualityTier];

    const fallbackChickenName = applyMeatCutQualityPrefix(
      'British Chicken Breast Fillets',
      meatQualityTier,
      loc.countryCode
    );
    const fallbackOatsName = localizeNonMeatIngredientName('Scottish Rolled Porridge Oats', loc.countryCode);

    const items =
      Array.isArray(body.shoppingList) && body.shoppingList.length > 0
        ? body.shoppingList
        : [
            {
              name: fallbackChickenName,
              category: 'Proteins & Meat',
              packSizeLabel: '1kg saver pack',
              week1Quantity: 1,
              week2Quantity: 1,
              week1CostGbp: roundMoney(6.29 * meatMult * fx),
            },
            {
              name: fallbackOatsName,
              category: 'Grains, Rice & Bakery',
              packSizeLabel: '1kg bag',
              week1Quantity: 1,
              week2Quantity: 0,
              week1CostGbp: roundMoney(0.95 * fx),
            },
          ];

    const storeProfiles = loc.supermarkets.map((s) => ({
      ...s,
      defaultBranch: `${s.defaultBranchPrefix} — ${loc.displayLabel}`,
    }));

    const locCacheKey = `${loc.countryCode}|${loc.displayLabel.toLowerCase()}`;
    const cachedLocData = storeBranchCacheByLocKey.get(locCacheKey);
    const hasFreshBranchCache =
      Boolean(cachedLocData) &&
      Date.now() - (cachedLocData?.cachedAtMs || 0) < STORE_BRANCH_CACHE_TTL_MS;

    let customBranchMap: Record<string, { branch: string; distance: string }> =
      hasFreshBranchCache && cachedLocData ? { ...cachedLocData.customBranchMap } : {};
    let aiItemPrices: Record<string, Record<string, number>> = {};
    let aiProduceAssumptions: string[] =
      hasFreshBranchCache && cachedLocData ? [...cachedLocData.aiProduceAssumptions] : [];
    let groundingSources: Array<{ title: string; uri: string }> =
      hasFreshBranchCache && cachedLocData ? [...cachedLocData.groundingSources] : [];
    let aiTips: string[] = hasFreshBranchCache && cachedLocData ? [...cachedLocData.aiTips] : [];
    let usedLiveAi = hasFreshBranchCache;

    const ai = getAiClient();
    const shouldRunLiveSearch =
      Boolean(ai) &&
      !body.skipLiveSearch &&
      !hasFreshBranchCache &&
      Date.now() >= searchGroundingCooldownUntilMs;

    if (shouldRunLiveSearch && ai) {
      try {
        const storeListStr = storeProfiles.map((s) => s.storeName).join(', ');
        const keyItemsForSearch = items
          .slice(0, 10)
          .map((it) => `${it.name} (${it.packSizeLabel})`)
          .join('; ');
        const branchTemplateLines = storeProfiles
          .map(
            (s) =>
              `    "${s.storeName}": { "branch": "Closest real store suburb/street near ${loc.displayLabel}", "distance": "${loc.countryCode === 'GB' || loc.countryCode === 'US' ? 'e.g. 1.2 miles' : 'e.g. 1.5 km'}" }`
          )
          .join(',\n');

        const searchPrompt = `Search for the closest real branches and current supermarket pack prices in ${loc.displayLabel} (${loc.countryName}) across these local chains: ${storeListStr}.
Client meat & seafood cut quality preference: ${MEAT_QUALITY_LABELS[meatQualityTier]}.
Currency: ${loc.currencyCode} (${sym}).
Scheduled shopping list sample items to price check in ${loc.currencyCode}: ${keyItemsForSearch}.

Return ONLY a valid JSON object (no markdown fences) with this exact structure:
{
  "branches": {
${branchTemplateLines}
  },
  "itemPrices": {
    "Ingredient Name": { "Store Name": 6.50 }
  },
  "stockedProduceAssumptions": [
    "2-3 short notes describing local produce varieties & meat/seafood lines typically stocked at ${storeListStr} in ${loc.city || loc.displayLabel}"
  ],
  "localTips": ["Tip 1 specific to shopping at local stores near ${loc.displayLabel}", "Tip 2"]
}`;

        const groundingModel =
          Date.now() >= primaryModelCooldownUntilMs ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite';

        const response = await withAiTimeout(
          ai.models.generateContent({
            model: groundingModel,
            contents: searchPrompt,
            config: {
              tools: [{ googleSearch: {} }],
            },
          }),
          6800
        );

        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        chunks.forEach((chunk) => {
          const web = (chunk as { web?: { uri?: string; title?: string } }).web;
          if (web?.uri) {
            groundingSources.push({
              title: String(web.title || web.uri).slice(0, 80),
              uri: String(web.uri),
            });
          }
        });
        groundingSources = groundingSources
          .filter((v, idx, arr) => arr.findIndex((x) => x.uri === v.uri) === idx)
          .slice(0, 5);

        const rawText = stripJsonFences(response.text || '');
        const jsonStart = rawText.indexOf('{');
        const jsonEnd = rawText.lastIndexOf('}');
        if (jsonStart !== -1 && jsonEnd > jsonStart) {
          const parsed = JSON.parse(rawText.slice(jsonStart, jsonEnd + 1));
          if (parsed.branches && typeof parsed.branches === 'object') {
            customBranchMap = parsed.branches;
          }
          if (parsed.itemPrices && typeof parsed.itemPrices === 'object') {
            aiItemPrices = parsed.itemPrices;
          }
          if (Array.isArray(parsed.stockedProduceAssumptions)) {
            aiProduceAssumptions = parsed.stockedProduceAssumptions
              .map((t: unknown) => String(t))
              .filter(Boolean)
              .slice(0, 4);
          }
          if (Array.isArray(parsed.localTips)) {
            aiTips = parsed.localTips.map((t: unknown) => String(t)).slice(0, 3);
          }
        }
        usedLiveAi = true;
        storeBranchCacheByLocKey.set(locCacheKey, {
          cachedAtMs: Date.now(),
          customBranchMap,
          aiProduceAssumptions,
          groundingSources,
          aiTips,
        });
      } catch (err) {
        if (isGeminiQuotaOrRateError(err)) {
          searchGroundingCooldownUntilMs = Date.now() + 10 * 60 * 1000;
        }
      }
    }

    const ingredientPrices = items.map((item, idx) => {
      const unitBase =
        item.week1Quantity > 0
          ? item.week1CostGbp / item.week1Quantity
          : Math.max(roundMoney(0.65 * fx), item.week1CostGbp || roundMoney(1.25 * fx));
      const isProteinItem =
        item.category === 'Proteins & Meat' ||
        /(chicken|turkey|beef|steak|sirloin|lamb|pork|salmon|cod|tuna|prawn|shrimp|fish|mince|fillet)/i.test(
          item.name
        );

      // Try fuzzy match from live Search Grounding itemPrices (only when freshly fetched for this tier)
      const aiRowKey = Object.keys(aiItemPrices).find(
        (k) =>
          k.toLowerCase() === item.name.toLowerCase() ||
          item.name.toLowerCase().includes(k.toLowerCase()) ||
          k.toLowerCase().includes(item.name.toLowerCase())
      );
      const aiStorePrices = aiRowKey ? aiItemPrices[aiRowKey] : undefined;

      const pricesByStore: Record<string, number> = {};
      let cheapestStore = storeProfiles[0]?.storeName || 'Local Grocer';
      let cheapestPriceGbp = 99999;
      let highestPriceGbp = 0;

      storeProfiles.forEach((spItem, sIdx) => {
        const aiCandidate = aiStorePrices ? Number(aiStorePrices[spItem.storeName]) : NaN;
        const plausibleAiPrice =
          Number.isFinite(aiCandidate) &&
          aiCandidate >= unitBase * 0.55 &&
          aiCandidate <= unitBase * 2.15;

        const effectiveStoreMult = getTierAdjustedStoreMultiplier(
          spItem.multiplier,
          spItem.storeTier,
          meatQualityTier,
          isProteinItem
        );
        const itemJitter = (idx + sIdx) % 3 === 0 ? -0.025 : (idx + sIdx) % 3 === 1 ? 0.02 : 0;
        const unitPrice = plausibleAiPrice
          ? roundMoney(aiCandidate)
          : Math.max(
              roundMoney(0.35 * fx),
              roundMoney(unitBase * (effectiveStoreMult + itemJitter))
            );
        pricesByStore[spItem.storeName] = unitPrice;
        if (unitPrice < cheapestPriceGbp) {
          cheapestPriceGbp = unitPrice;
          cheapestStore = spItem.storeName;
        }
        if (unitPrice > highestPriceGbp) {
          highestPriceGbp = unitPrice;
        }
      });

      return {
        ingredientName: item.name,
        packSizeLabel: item.packSizeLabel,
        cheapestStore,
        cheapestPriceGbp,
        highestPriceGbp,
        pricesByStore,
      };
    });

    const stores = storeProfiles.map((spItem) => {
      let week1Basket = 0;
      let week2Basket = 0;
      items.forEach((item, idx) => {
        const unitPrice = ingredientPrices[idx].pricesByStore[spItem.storeName];
        week1Basket += unitPrice * (item.week1Quantity || 1);
        week2Basket += unitPrice * (item.week2Quantity || 0);
      });
      const week1BasketGbp = roundMoney(week1Basket);
      const fourteenDayBasketGbp = roundMoney(week1Basket + week2Basket);
      const branchInfo = customBranchMap[spItem.storeName];

      return {
        storeName: spItem.storeName,
        storeTier: spItem.storeTier,
        branchSummary: branchInfo?.branch
          ? `${spItem.storeName} — ${branchInfo.branch}`
          : spItem.defaultBranch,
        distanceNote: branchInfo?.distance || spItem.distanceNote,
        week1BasketGbp,
        fourteenDayBasketGbp,
        vsAverageSavingGbp: 0,
        matchedItemsCount: items.length,
        highlightStrengths: spItem.highlightStrengths,
        stockedProduceAssumptions: spItem.stockedProduceAssumptions,
      };
    });

    stores.sort((a, b) => a.fourteenDayBasketGbp - b.fourteenDayBasketGbp);
    const highest14Day = stores[stores.length - 1]?.fourteenDayBasketGbp || 0;
    stores.forEach((s) => {
      s.vsAverageSavingGbp = roundMoney(Math.max(0, highest14Day - s.fourteenDayBasketGbp));
    });

    let splitWeek1 = 0;
    let splitWeek2 = 0;
    items.forEach((item, idx) => {
      const bestUnit = ingredientPrices[idx].cheapestPriceGbp;
      splitWeek1 += bestUnit * (item.week1Quantity || 1);
      splitWeek2 += bestUnit * (item.week2Quantity || 0);
    });
    const smartSplitShopWeekGbp = roundMoney(splitWeek1);
    const smartSplit14Day = roundMoney(splitWeek1 + splitWeek2);
    const cheapestSingle = stores[0];
    const extraSplitShopSaving14DayGbp = roundMoney(
      Math.max(0.5 * fx, cheapestSingle.fourteenDayBasketGbp - smartSplit14Day)
    );

    const combinedProduceAssumptions =
      aiProduceAssumptions.length > 0
        ? [...aiProduceAssumptions, ...loc.produceAssumptions].slice(0, 5)
        : loc.produceAssumptions;

    res.status(200).json({
      locationLabel: loc.displayLabel,
      countryCode: loc.countryCode,
      currencyCode: loc.currencyCode,
      currencySymbol: loc.currencySymbol,
      fxPerGbp: loc.fxPerGbp,
      meatQualityTier,
      searchedAtIso: new Date().toISOString(),
      cheapestSingleStore: cheapestSingle.storeName,
      cheapestSingleStoreWeekGbp: cheapestSingle.week1BasketGbp,
      smartSplitShopWeekGbp,
      smartSplitShopSummary: `Shop core proteins, oats & veg at ${stores[0].storeName}, then pick up yoghurt, spices & specialty cuts (${MEAT_QUALITY_LABELS[meatQualityTier]}) at ${stores[1]?.storeName || stores[0].storeName} to save an extra ${formatMoneyText(extraSplitShopSaving14DayGbp, sym)} over 14 days.`,
      extraSplitShopSaving14DayGbp,
      stores,
      ingredientPrices,
      localMoneySavingTips: [
        ...aiTips,
        `Shopping your full 14-day list at ${cheapestSingle.storeName} in ${loc.city || loc.displayLabel} saves ${formatMoneyText(cheapestSingle.vsAverageSavingGbp, sym)} compared with the highest-priced local supermarket.`,
        `Check late-evening markdowns on chilled ${MEAT_QUALITY_LABELS[meatQualityTier]} cuts and freeze portions on arrival to protect your ${loc.currencyCode} budget.`,
      ].slice(0, 4),
      localProduceAssumptions: combinedProduceAssumptions,
      groundingSources,
      usedLiveAi,
    });
  });

  // =========================================================================
  // 4. SWAP / REGENERATE INDIVIDUAL MEAL RECIPE WITHIN BUDGET & PREFERENCES
  // =========================================================================
  app.post('/api/meal-tracker-pro/swap-meal', async (req: Request, res: Response) => {
    const userKey = resolveQuotaUserKey(req);
    const planTier = resolveQuotaPlanTier(req);
    const swapQuota = consumeFairUsageQuota(userKey, 'individualMealRegen', planTier);
    if (!swapQuota.allowed) {
      res.status(429).json({
        errorCode: 'FAIR_USAGE_LIMIT_REACHED',
        error: swapQuota.snapshot.individualMealRegen.blockedMessage,
        fairUsage: swapQuota.snapshot,
      });
      return;
    }
    const latestFairUsage = swapQuota.snapshot;

    const body = (req.body || {}) as {
      slot?: MealSlot;
      currentMealTitle?: string;
      excludedMealTitles?: string[];
      customSwapRequest?: string;
      questionnaire?: QuestionnairePayload;
    };

    const q = normaliseQuestionnaire(body.questionnaire || {});
    const loc = await resolveMealPlannerLocation(q.plannerLocationInput);
    const targets = computeTargetsFromQuestionnaire(q);
    const slot: MealSlot =
      body.slot && ['Breakfast', 'Lunch', 'Dinner', 'Snack'].includes(body.slot)
        ? body.slot
        : 'Dinner';
    const currentTitleLower = String(body.currentMealTitle || '').trim().toLowerCase();
    const excludedLowerSet = new Set<string>(
      [
        currentTitleLower,
        ...(Array.isArray(body.excludedMealTitles) ? body.excludedMealTitles : []).map((t) =>
          String(t || '').trim().toLowerCase()
        ),
      ].filter(Boolean)
    );
    const customRequest = String(body.customSwapRequest || '').trim();

    const slotCalTarget =
      slot === 'Breakfast'
        ? Math.round(targets.caloriesKcal * 0.24)
        : slot === 'Lunch'
          ? Math.round(targets.caloriesKcal * 0.31)
          : slot === 'Dinner'
            ? Math.round(targets.caloriesKcal * 0.34)
            : Math.round(targets.caloriesKcal * 0.11);

    const selectedCuisineIds = new Set(q.cuisinePreferences.map((c) => c.styleId));
    const swapAllergiesLower = [...q.allergies, ...q.avoidedFoodGroups, q.customExclusionsText]
      .join(' | ')
      .toLowerCase();
    const swapHasShellfishExcl =
      swapAllergiesLower.includes('shellfish') ||
      swapAllergiesLower.includes('crustacean') ||
      swapAllergiesLower.includes('mollusc');
    const safeSwapMeatPrefs = q.meatPreferences.filter((mp) => {
      const meta = resolveMeatCutMetadata(mp.meatId, q.meatPreferences);
      if (!meta) return false;
      if (swapHasShellfishExcl && meta.family === 'seafood') return false;
      return true;
    });
    const activeSwapMeatPrefs =
      safeSwapMeatPrefs.length > 0
        ? safeSwapMeatPrefs
        : [{ meatId: 'chicken_breast', label: 'Chicken Breast Fillets', level: 'primary' as const }];

    const wantsShellfishCustom = /shellfish|mussel|scallop|squid|calamari|crab|clam|seafood/i.test(
      customRequest
    );
    const preferredMeatId =
      q.dietaryType === 'meat_eater'
        ? wantsShellfishCustom &&
          !swapHasShellfishExcl &&
          activeSwapMeatPrefs.some((m) => m.meatId === 'other_shellfish')
          ? 'other_shellfish'
          : activeSwapMeatPrefs[Math.floor(Math.random() * activeSwapMeatPrefs.length)]?.meatId
        : undefined;
    const swapShellfishIdx = Math.floor(Math.random() * OTHER_SHELLFISH_VARIETIES.length);

    let candidates = MASTER_RECIPES.filter(
      (r) =>
        r.slot === slot &&
        r.allowedDiets.includes(q.dietaryType) &&
        (slot === 'Breakfast' || slot === 'Snack' || selectedCuisineIds.has(r.cuisineId)) &&
        (preferredMeatId === 'other_shellfish' || r.meatId !== 'other_shellfish') &&
        !excludedLowerSet.has(r.title.toLowerCase())
    );
    if (candidates.length === 0) {
      candidates = MASTER_RECIPES.filter(
        (r) =>
          r.slot === slot &&
          r.allowedDiets.includes(q.dietaryType) &&
          (preferredMeatId === 'other_shellfish' || r.meatId !== 'other_shellfish') &&
          !excludedLowerSet.has(r.title.toLowerCase())
      );
    }

    let fallbackAdapted: ReturnType<typeof adaptTemplateForAllergiesAndPrefs>['recipe'] | null =
      null;
    const shuffledCandidates = [...candidates].sort(() => Math.random() - 0.5);
    for (const cand of shuffledCandidates) {
      const adapted = adaptTemplateForAllergiesAndPrefs(cand, q, {
        overrideMeatId: preferredMeatId,
        targetSlotCaloriesKcal: slotCalTarget,
        shellfishVariantIndex: swapShellfishIdx,
        loc,
      }).recipe;
      if (!excludedLowerSet.has(adapted.title.trim().toLowerCase())) {
        fallbackAdapted = adapted;
        break;
      }
    }
    if (!fallbackAdapted) {
      const baseTpl =
        shuffledCandidates[0] || MASTER_RECIPES.find((r) => r.slot === slot)!;
      const baseRec = adaptTemplateForAllergiesAndPrefs(baseTpl, q, {
        overrideMeatId: preferredMeatId,
        targetSlotCaloriesKcal: slotCalTarget,
        shellfishVariantIndex: swapShellfishIdx,
        loc,
      }).recipe;
      fallbackAdapted = {
        ...baseRec,
        title: `${baseRec.title} (Chef's Fresh Swap)`,
      };
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(200).json({
        recipe: {
          ...fallbackAdapted,
          id: `swap_${Date.now()}`,
        },
        usedLiveAi: false,
        fairUsage: latestFairUsage,
      });
      return;
    }

    try {
      const recentListForPrompt = Array.from(excludedLowerSet).slice(0, 24).join('; ');
      const prompt = `Generate 1 budget-friendly ${slot} recipe for JSC PT AI Meal Planner tailored to supermarkets in ${loc.displayLabel}.
- Local Area & Supermarkets: ${loc.displayLabel} (${loc.localStoreSearchContextHint})
- Currency for prices: ${loc.currencyCode} (${loc.currencySymbol})
- Meat Cut Quality Tier: ${q.dietaryType === 'meat_eater' ? MEAT_QUALITY_LABELS[q.meatQualityTier] : 'Meat-Free'}
- Replace current meal (do NOT repeat): "${body.currentMealTitle || 'None'}"
- Strictly NEVER repeat any meal scheduled within 7 days: ${recentListForPrompt || 'None'}
- User Custom Request: "${customRequest || 'Give me a different tasty high-protein alternative using stocked local supermarket staples to minimise waste'}"
- Fitness Goal: ${q.fitnessGoal}
- Diet: ${q.dietaryType}
- Strictly Exclude Allergies/Foods: ${[...q.allergies, ...q.avoidedFoodGroups, q.customExclusionsText].filter(Boolean).join(', ') || 'None'}
- Preferred Cuisines (strictly match one of these): ${q.cuisinePreferences.map((c) => `${c.label} (${c.level})`).join(', ')}
- Preferred Meats/Fish (if meat_eater): ${q.dietaryType === 'meat_eater' ? q.meatPreferences.map((m) => `${m.label} (${m.level})`).join(', ') : 'None - strictly meat-free & fish-free'}
- Target Calories for this ${slot}: ~${slotCalTarget} kcal
- IMPORTANT: Express estimatedCostPerServingGbp and estimatedPortionCostGbp numerically in ${loc.currencyCode} (${loc.currencySymbol}). Use locally stocked produce names for ${loc.displayLabel}. Include herbs & spices with category "Herbs & Spices". Other valid categories: "Proteins & Meat", "Fresh Produce", "Grains, Rice & Bakery", "Dairy, Eggs & Chilled", "Tins & Storecupboard".
- Include a specific water hydration pairing cue and a local ${loc.displayLabel} supermarket zero-waste tip.`;

      const aiRawText = await generateJsonWithModelFallback(
        ai,
        prompt,
        {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            cuisineStyle: { type: Type.STRING },
            primaryProtein: { type: Type.STRING },
            prepMinutes: { type: Type.NUMBER },
            cookMinutes: { type: Type.NUMBER },
            servingsBatchNote: { type: Type.STRING },
            estimatedCostPerServingGbp: { type: Type.NUMBER },
            caloriesKcal: { type: Type.NUMBER },
            proteinGrams: { type: Type.NUMBER },
            carbsGrams: { type: Type.NUMBER },
            fatGrams: { type: Type.NUMBER },
            fibreGrams: { type: Type.NUMBER },
            hydrationPairingNote: { type: Type.STRING },
            moneySavingTip: { type: Type.STRING },
            ingredients: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  quantityLabel: { type: Type.STRING },
                  gramsOrMl: { type: Type.NUMBER },
                  category: { type: Type.STRING },
                  estimatedPortionCostGbp: { type: Type.NUMBER },
                },
                required: [
                  'name',
                  'quantityLabel',
                  'gramsOrMl',
                  'category',
                  'estimatedPortionCostGbp',
                ],
              },
            },
            cookingMethodSteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            'title',
            'cuisineStyle',
            'primaryProtein',
            'prepMinutes',
            'cookMinutes',
            'servingsBatchNote',
            'estimatedCostPerServingGbp',
            'caloriesKcal',
            'proteinGrams',
            'carbsGrams',
            'fatGrams',
            'fibreGrams',
            'hydrationPairingNote',
            'moneySavingTip',
            'ingredients',
            'cookingMethodSteps',
          ],
        },
        5500
      );

      if (!aiRawText) {
        res.status(200).json({
          recipe: {
            ...fallbackAdapted,
            id: `swap_${Date.now()}`,
          },
          usedLiveAi: false,
          fairUsage: latestFairUsage,
        });
        return;
      }

      const parsed = JSON.parse(stripJsonFences(aiRawText));
      const validCategories: IngredientCategory[] = [
        'Proteins & Meat',
        'Fresh Produce',
        'Grains, Rice & Bakery',
        'Dairy, Eggs & Chilled',
        'Tins & Storecupboard',
        'Tins, Spices & Storecupboard',
        'Herbs & Spices',
      ];

      const rawAiTitle = String(parsed.title || '').trim();
      const safeSwappedTitle =
        rawAiTitle && !excludedLowerSet.has(rawAiTitle.toLowerCase())
          ? rawAiTitle.slice(0, 120)
          : fallbackAdapted.title;

      const aiIngredients = Array.isArray(parsed.ingredients)
        ? parsed.ingredients.map((ing: Record<string, unknown>) => ({
            name: String(ing.name || 'Wholefood Ingredient'),
            quantityLabel: String(ing.quantityLabel || '100g'),
            gramsOrMl: Math.max(1, Math.round(Number(ing.gramsOrMl) || 100)),
            category: validCategories.includes(ing.category as IngredientCategory)
              ? (ing.category as IngredientCategory)
              : 'Fresh Produce',
            estimatedPortionCostGbp: roundMoney(
              Math.max(0.03, Number(ing.estimatedPortionCostGbp) || 0.35)
            ),
          }))
        : fallbackAdapted.ingredients;

      const aiCuisine = String(parsed.cuisineStyle || fallbackAdapted.cuisineStyle);
      const aiProtein = String(parsed.primaryProtein || fallbackAdapted.primaryProtein);
      const cachedSwapPhoto = resolveCachedDishImageUrl({
        title: safeSwappedTitle,
        cuisineStyle: aiCuisine,
        primaryProtein: aiProtein,
        ingredients: aiIngredients,
      });

      res.status(200).json({
        recipe: {
          id: `swap_${Date.now()}`,
          slot,
          title: safeSwappedTitle,
          cuisineStyle: aiCuisine,
          primaryProtein: aiProtein,
          prepMinutes: Math.max(2, Math.round(Number(parsed.prepMinutes) || 8)),
          cookMinutes: Math.max(0, Math.round(Number(parsed.cookMinutes) || 12)),
          servingsBatchNote: String(
            parsed.servingsBatchNote || fallbackAdapted.servingsBatchNote
          ),
          estimatedCostPerServingGbp: roundMoney(
            Math.max(
              0.35,
              Number(parsed.estimatedCostPerServingGbp) || fallbackAdapted.estimatedCostPerServingGbp
            )
          ),
          caloriesKcal: Math.max(120, Math.round(Number(parsed.caloriesKcal) || slotCalTarget)),
          proteinGrams: Math.max(6, Math.round(Number(parsed.proteinGrams) || 30)),
          carbsGrams: Math.max(5, Math.round(Number(parsed.carbsGrams) || 45)),
          fatGrams: Math.max(2, Math.round(Number(parsed.fatGrams) || 12)),
          fibreGrams: Math.max(2, Math.round(Number(parsed.fibreGrams) || 7)),
          hydrationPairingNote: String(
            parsed.hydrationPairingNote || fallbackAdapted.hydrationPairingNote
          ),
          moneySavingTip: String(parsed.moneySavingTip || fallbackAdapted.moneySavingTip),
          ingredients: aiIngredients,
          cookingMethodSteps:
            Array.isArray(parsed.cookingMethodSteps) && parsed.cookingMethodSteps.length > 0
              ? parsed.cookingMethodSteps.map((s: unknown) => String(s))
              : fallbackAdapted.cookingMethodSteps,
          ...(cachedSwapPhoto ? { dishImageUrl: cachedSwapPhoto } : {}),
        },
        usedLiveAi: true,
        fairUsage: latestFairUsage,
      });
    } catch {
      res.status(200).json({
        recipe: {
          ...fallbackAdapted,
          id: `swap_${Date.now()}`,
        },
        usedLiveAi: false,
        fairUsage: latestFairUsage,
      });
    }
  });

  // =========================================================================
  // 5. ASSUME BRIEF DESCRIPTION FOR USER-ADDED MEAT OR FISH OPTION
  // =========================================================================
  app.post('/api/meal-tracker-pro/describe-meat-option', async (req: Request, res: Response) => {
    const body = (req.body || {}) as { label?: string };
    const cleanLabel = String(body.label || '').trim().slice(0, 70);
    if (!cleanLabel) {
      res.status(400).json({ error: 'Please provide a meat or fish name.' });
      return;
    }

    const fallbackNote = inferServerMeatDescription(cleanLabel);
    const ai = getAiClient();
    if (!ai) {
      res.status(200).json({ label: cleanLabel, costNote: fallbackNote, usedLiveAi: false });
      return;
    }

    try {
      const prompt = `You write short UK nutrition & grocery descriptions for meat and fish cuts in JSC PT AI Meal Planner.
Match the exact style and length (6 to 11 words, separated by " · ") of these examples:
- "Chicken Breast Fillets" -> "Leanest protein · High value bulk packs"
- "Boneless Chicken Thighs" -> "Best budget saver · Juicy for curries & traybakes"
- "Lamb (Lean Diced, Leg or Mince)" -> "Rich iron & B12 · Ideal for Greek, Indian & British dishes"
- "Tuna (Fresh Steaks or Spring-Water Tins)" -> "Ultra-lean high protein · Great for pasta, salads & bowls"
- "Salmon Fillets" -> "Rich Omega-3s · Frozen fillets cut cost by 35%"

Write a brief assumed description in UK English for: "${cleanLabel}".`;

      const aiRawText = await generateJsonWithModelFallback(
        ai,
        prompt,
        {
          type: Type.OBJECT,
          properties: {
            costNote: { type: Type.STRING },
          },
          required: ['costNote'],
        },
        3800,
        true
      );

      if (aiRawText) {
        const parsed = JSON.parse(stripJsonFences(aiRawText));
        const candidate = String(parsed.costNote || '').trim();
        if (candidate.length >= 8 && candidate.length <= 95) {
          res.status(200).json({ label: cleanLabel, costNote: candidate, usedLiveAi: true });
          return;
        }
      }
      res.status(200).json({ label: cleanLabel, costNote: fallbackNote, usedLiveAi: false });
    } catch {
      res.status(200).json({ label: cleanLabel, costNote: fallbackNote, usedLiveAi: false });
    }
  });

  // =========================================================================
  // 5b. SERVE PERSISTENT CACHED DISH IMAGE FILES WITH LONG-LIVED HTTP CACHING
  // =========================================================================
  app.get('/api/meal-tracker-pro/dish-images/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '').trim();
    const match = /^([a-f0-9]{24})\.(png|jpg|jpeg|webp)$/i.exec(filename);
    if (!match) {
      res.status(404).end();
      return;
    }
    const filePath = path.join(DISH_IMAGE_CACHE_DIR, filename);
    if (!fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', extToMime(match[2]));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  // =========================================================================
  // 6. GENERATE & CACHE RECIPE-ACCURATE DISH PHOTO VIA GEMINI INTERACTIONS API
  // =========================================================================
  app.post('/api/meal-tracker-pro/generate-dish-image', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      title?: string;
      slot?: string;
      cuisineStyle?: string;
      primaryProtein?: string;
      forceRegenerate?: boolean;
      ingredients?: Array<{ name?: string; quantityLabel?: string; category?: string; item?: string }>;
    };

    const title = String(body.title || '').trim().slice(0, 140);
    if (!title) {
      res.status(400).json({ imageUrl: null, error: 'Missing dish title.' });
      return;
    }

    const slot = String(body.slot || '').trim().slice(0, 30);
    const cuisineStyle = String(body.cuisineStyle || 'Healthy British').trim().slice(0, 60);
    const primaryProtein = String(body.primaryProtein || '').trim().slice(0, 80);
    const forceRegenerate = Boolean(body.forceRegenerate);

    const parsedIngredients = Array.isArray(body.ingredients)
      ? body.ingredients
          .map((i) => ({
            name: String(i?.name || i?.item || '').trim(),
            quantityLabel: String(i?.quantityLabel || '').trim(),
          }))
          .filter((i) => Boolean(i.name))
      : [];

    const cacheParams = {
      title,
      cuisineStyle,
      primaryProtein,
      ingredients: parsedIngredients,
    };

    if (!forceRegenerate) {
      const existingUrl = resolveCachedDishImageUrl(cacheParams);
      if (existingUrl) {
        res.status(200).json({
          imageUrl: existingUrl,
          cached: true,
        });
        return;
      }
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        imageUrl: null,
        cached: false,
        error: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const hash = getDishImageHash(buildDishImageCacheKey(cacheParams));

    const runGeneration = async (): Promise<string | null> => {
      const prompt = buildRecipeDishPhotoPrompt({
        title,
        slot,
        cuisineStyle,
        primaryProtein,
        ingredients: parsedIngredients,
      });

      const attemptOnce = async (): Promise<{ data: string; mimeType: string } | null> => {
        const interaction = await withAiTimeout(
          ai.interactions.create({
            model: 'gemini-3.1-flash-lite-image',
            input: prompt,
            response_format: {
              type: 'image',
              aspect_ratio: '16:9',
            },
            store: false,
          }),
          38000
        );
        return extractGeneratedImageFromInteraction(interaction);
      };

      let generated: { data: string; mimeType: string } | null = null;
      let lastErr: unknown = null;

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          generated = await withDishImageConcurrencySlot(attemptOnce);
          if (generated?.data) break;
        } catch (err) {
          lastErr = err;
          const isAuthOrInvalid =
            err instanceof Error &&
            (err.message.includes('API_KEY_INVALID') || err.message.includes('PERMISSION_DENIED'));
          if (isAuthOrInvalid) break;
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 1100));
          }
        }
      }

      if (!generated?.data) {
        if (lastErr) {
          console.error('[AI Meal Planner Dish Image] Generation failed:', lastErr);
        }
        return null;
      }

      const ext = mimeToExt(generated.mimeType);
      const filename = `${hash}.${ext}`;
      const filePath = path.join(DISH_IMAGE_CACHE_DIR, filename);
      try {
        fs.mkdirSync(DISH_IMAGE_CACHE_DIR, { recursive: true });
        // Remove any previous cached extension for this hash if regenerating
        for (const oldExt of ['png', 'jpg', 'jpeg', 'webp']) {
          if (oldExt !== ext) {
            const oldPath = path.join(DISH_IMAGE_CACHE_DIR, `${hash}.${oldExt}`);
            if (fs.existsSync(oldPath)) {
              fs.unlinkSync(oldPath);
            }
          }
        }
        fs.writeFileSync(filePath, Buffer.from(generated.data, 'base64'));
        diskDishImageFilesByHash.set(hash, filename);
        return `/api/meal-tracker-pro/dish-images/${filename}${forceRegenerate ? `?v=${Date.now()}` : ''}`;
      } catch (fsErr) {
        console.error('[AI Meal Planner Dish Image] Failed to persist disk cache:', fsErr);
        return `data:${generated.mimeType};base64,${generated.data}`;
      }
    };

    try {
      let pending = !forceRegenerate ? inFlightDishImageGenerations.get(hash) : undefined;
      if (!pending) {
        pending = runGeneration().finally(() => {
          if (inFlightDishImageGenerations.get(hash) === pending) {
            inFlightDishImageGenerations.delete(hash);
          }
        });
        inFlightDishImageGenerations.set(hash, pending);
      }

      const imageUrl = await pending;
      if (!imageUrl) {
        res.status(502).json({
          imageUrl: null,
          cached: false,
          error: 'Could not generate a dish photo right now. Please try again.',
        });
        return;
      }

      res.status(200).json({
        imageUrl,
        cached: false,
      });
    } catch (err) {
      console.error('[AI Meal Planner Dish Image] Unexpected error:', err);
      res.status(502).json({
        imageUrl: null,
        cached: false,
        error: err instanceof Error ? err.message : 'Dish photo generation failed.',
      });
    }
  });
}
