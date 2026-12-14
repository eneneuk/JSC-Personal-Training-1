export type ProFitnessGoalId =
  | 'lose_weight'
  | 'build_strength'
  | 'lean_muscle'
  | 'endurance_fitness'
  | 'healthy_maintenance';

export type ProDietaryType = 'meat_eater' | 'vegetarian' | 'vegan';

export type CuisinePreferenceLevel = 'high' | 'medium' | 'occasional';

export type MeatPreferenceLevel = 'primary' | 'regular' | 'occasional';

export type MeatQualityTier = 'standard' | 'butcher_choice' | 'premium_artisan';

export interface MeatQualityTierSpec {
  id: MeatQualityTier;
  label: string;
  shortLabel: string;
  subtitle: string;
  multiplier: number;
  badgeText: string;
}

export const MEAT_QUALITY_TIERS: MeatQualityTierSpec[] = [
  {
    id: 'standard',
    label: 'Value & Everyday Cuts',
    shortLabel: 'Everyday Value',
    subtitle: 'Standard supermarket packs & saver proteins for lowest weekly cost',
    multiplier: 1.0,
    badgeText: '1.0× Baseline',
  },
  {
    id: 'butcher_choice',
    label: "Butcher's Choice · Free-Range & Grass-Fed",
    shortLabel: 'Free-Range & Grass-Fed',
    subtitle: 'Higher-welfare free-range poultry, grass-fed beef/lamb & sustainable fish',
    multiplier: 1.32,
    badgeText: '+32% Quality',
  },
  {
    id: 'premium_artisan',
    label: 'Premium Artisan · Organic & Dry-Aged',
    shortLabel: 'Organic & Dry-Aged',
    subtitle: 'Certified organic, pasture-raised heritage cuts, aged steaks & wild-caught seafood',
    multiplier: 1.68,
    badgeText: '+68% Prime',
  },
];

export interface PlannerLocationContext {
  permissionState: 'prompt' | 'granted' | 'denied' | 'manual';
  sourceMode: 'geolocation' | 'manual' | 'default';
  latitude?: number;
  longitude?: number;
  locationQuery: string;
  displayLabel: string;
  city?: string;
  region?: string;
  countryCode?: string;
  countryName?: string;
  currencyCode: string;
  currencySymbol: string;
  fxPerGbp: number;
  typicalSupermarkets?: string[];
  savedIpHash?: string;
  savedAtIso?: string;
}

export function formatPlanMoney(
  amount: number,
  currencySymbol = '£',
  decimals = 2
): string {
  const safeVal = Number.isFinite(amount) ? amount : 0;
  return `${currencySymbol}${safeVal.toFixed(decimals)}`;
}

export interface CuisineStylePreference {
  styleId: string;
  label: string;
  level: CuisinePreferenceLevel;
}

export interface MeatCutPreference {
  meatId: string;
  label: string;
  level: MeatPreferenceLevel;
  costNote?: string;
  isCustom?: boolean;
}

export interface CustomMeatOptionDefinition {
  meatId: string;
  label: string;
  costNote: string;
  isCustom: true;
}

export interface ProQuestionnaireInput {
  fitnessGoal: ProFitnessGoalId;
  dietaryType: ProDietaryType;
  bodyWeightKg: number;
  trainingDaysPerWeek: number;
  targetCaloriesKcal?: number;
  allergies: string[];
  avoidedFoodGroups: string[];
  customExclusionsText: string;
  cuisinePreferences: CuisineStylePreference[];
  meatPreferences: MeatCutPreference[];
  meatQualityTier?: MeatQualityTier;
  plannerLocation?: PlannerLocationContext;
  householdAdults: number;
}

export function calculateRecommendedCaloriesKcal(
  fitnessGoal: ProFitnessGoalId,
  bodyWeightKg: number,
  trainingDaysPerWeek: number
): number {
  const weight = Math.min(180, Math.max(45, Number(bodyWeightKg) || 78));
  const trainingDays = Math.min(7, Math.max(0, Number(trainingDaysPerWeek) || 3));
  const activityMultiplier = 26 + trainingDays * 1.4;
  let calories = Math.round(weight * activityMultiplier);

  switch (fitnessGoal) {
    case 'lose_weight':
      calories = Math.max(1350, calories - 380);
      break;
    case 'build_strength':
      calories = calories + 280;
      break;
    case 'lean_muscle':
      calories = calories + 140;
      break;
    case 'endurance_fitness':
      calories = calories + 240;
      break;
    case 'healthy_maintenance':
    default:
      break;
  }
  return Math.round(calories / 10) * 10;
}

export interface ProBudgetTierSuggestion {
  id: 'saver' | 'balanced' | 'premium';
  label: string;
  weeklyGbp: number;
  fourteenDayGbp: number;
  description: string;
  recommendedMeatQualityTier?: MeatQualityTier;
}

export interface ProStage1Interpretation {
  profileHeadline: string;
  aiSummaryParagraph: string;
  dailyTargets: {
    caloriesKcal: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    fibreGrams: number;
    waterLitres: number;
    waterGlasses250ml: number;
  };
  hydrationGuidance: {
    headline: string;
    dailyLitres: number;
    scheduleTips: string[];
  };
  dietaryComplianceNotes: string[];
  cuisineMixSummary: string;
  meatStrategySummary: string;
  suggestedBudgetTiers: ProBudgetTierSuggestion[];
  recommendedWeeklyBudgetGbp: number;
  currencyCode?: string;
  currencySymbol?: string;
  fxPerGbp?: number;
  locationLabel?: string;
  countryCode?: string;
  meatQualityTier?: MeatQualityTier;
  localSupermarketAssumptions?: string[];
  usedLiveAi: boolean;
}

export type ProIngredientCategory =
  | 'Proteins & Meat'
  | 'Fresh Produce'
  | 'Dairy, Eggs & Chilled'
  | 'Grains, Rice & Bakery'
  | 'Tins & Storecupboard'
  | 'Tins, Spices & Storecupboard'
  | 'Herbs & Spices';

export function formatShoppingCategoryLabel(category: ProIngredientCategory | string): string {
  if (category === 'Tins, Spices & Storecupboard') {
    return 'Tins & Storecupboard';
  }
  return category;
}

export interface ProRecipeIngredient {
  name: string;
  quantityLabel: string;
  gramsOrMl: number;
  category: ProIngredientCategory;
  estimatedPortionCostGbp: number;
}

export type ProMealSlot = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';

export interface ProMealRecipe {
  id: string;
  slot: ProMealSlot;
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
  ingredients: ProRecipeIngredient[];
  cookingMethodSteps: string[];
  dishImageUrl?: string;
  isUserEdited?: boolean;
}

export interface ProPlannerDay {
  dayNumber: number; // 1..14
  weekNumber: 1 | 2;
  dayLabel: string; // e.g., "Day 1 · Monday"
  waterTargetLitres: number;
  waterEncouragementNote: string;
  meals: {
    Breakfast: ProMealRecipe;
    Lunch: ProMealRecipe;
    Dinner: ProMealRecipe;
    Snack: ProMealRecipe;
  };
  dailyTotals: {
    caloriesKcal: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    fibreGrams: number;
    estimatedCostGbp: number;
  };
}

export interface ProShoppingListItem {
  id: string;
  name: string;
  category: ProIngredientCategory;
  packSizeLabel: string;
  week1Quantity: number;
  week2Quantity: number;
  week1CostGbp: number;
  week2CostGbp: number;
  total14DayCostGbp: number;
  usedInMealsCount: number;
  bulkSavingNote: string;
}

export interface ProGeneratedMealPlan {
  generatedAtIso: string;
  weeklyBudgetGbp: number;
  fourteenDayBudgetGbp: number;
  householdAdults: number;
  week1EstimatedSpendGbp: number;
  week2EstimatedSpendGbp: number;
  total14DaySpendGbp: number;
  typicalUnplanned14DaySpendGbp: number;
  estimated14DaySavingsGbp: number;
  savingsPercentage: number;
  withinBudget: boolean;
  budgetSummaryNote: string;
  currencyCode?: string;
  currencySymbol?: string;
  fxPerGbp?: number;
  locationLabel?: string;
  countryCode?: string;
  meatQualityTier?: MeatQualityTier;
  cheapestSupermarketName?: string;
  cheapestSupermarketWeeklyCostGbp?: number;
  cheapestSupermarket14DayCostGbp?: number;
  cheapestSupermarketWeek1CostGbp?: number;
  isCustomBudgetOverride?: boolean;
  localSupermarketAssumptions?: string[];
  hydrationPlan: {
    dailyWaterLitres: number;
    dailyGlasses250ml: number;
    headline: string;
    checkpoints: string[];
  };
  moneySavingTips: string[];
  batchCookingStrategy: string[];
  days: ProPlannerDay[];
  shoppingList: ProShoppingListItem[];
  usedLiveAi: boolean;
}

export interface LocalStoreBasketComparison {
  storeName: string;
  storeTier:
    | 'Value Discounter'
    | 'Big Four Supermarket'
    | 'Local Superstore'
    | 'Fresh Market & Independent'
    | 'Clubcard / Premium Grocer';
  branchSummary: string;
  distanceNote: string;
  week1BasketGbp: number;
  fourteenDayBasketGbp: number;
  vsAverageSavingGbp: number;
  matchedItemsCount: number;
  highlightStrengths: string;
  stockedProduceAssumptions?: string[];
}

export interface IngredientStorePriceRow {
  ingredientName: string;
  packSizeLabel: string;
  cheapestStore: string;
  cheapestPriceGbp: number;
  highestPriceGbp: number;
  pricesByStore: Record<string, number>;
}

export interface GroundingWebSource {
  title: string;
  uri: string;
}

export interface LocalStoreSearchResponse {
  locationLabel: string;
  countryCode?: string;
  currencyCode?: string;
  currencySymbol?: string;
  fxPerGbp?: number;
  meatQualityTier?: MeatQualityTier;
  searchedAtIso: string;
  cheapestSingleStore: string;
  cheapestSingleStoreWeekGbp: number;
  smartSplitShopWeekGbp: number;
  smartSplitShopSummary: string;
  extraSplitShopSaving14DayGbp: number;
  stores: LocalStoreBasketComparison[];
  ingredientPrices: IngredientStorePriceRow[];
  localMoneySavingTips: string[];
  localProduceAssumptions?: string[];
  groundingSources: GroundingWebSource[];
  usedLiveAi: boolean;
}

export interface SavedProRecipeEntry extends ProMealRecipe {
  savedAtIso: string;
  sourceGoalLabel: string;
  dietaryType: ProDietaryType;
  currencySymbol?: string;
}

export const PRO_FITNESS_GOALS: Array<{
  id: ProFitnessGoalId;
  label: string;
  subtitle: string;
  waterBonusLitres: number;
}> = [
  {
    id: 'lose_weight',
    label: 'Lose Weight & Fat Loss',
    subtitle: 'Calorie-controlled, high-satiety protein & fibre meals',
    waterBonusLitres: 0.5,
  },
  {
    id: 'build_strength',
    label: 'Build Strength & Power',
    subtitle: 'Performance carbs & high leucine protein for heavy lifts',
    waterBonusLitres: 0.7,
  },
  {
    id: 'lean_muscle',
    label: 'Lean Muscle & Recomp',
    subtitle: 'High protein intake with balanced smart carbohydrates',
    waterBonusLitres: 0.6,
  },
  {
    id: 'endurance_fitness',
    label: 'Endurance & Run Club',
    subtitle: 'Sustained glycogen refuelling & electrolyte hydration',
    waterBonusLitres: 0.8,
  },
  {
    id: 'healthy_maintenance',
    label: 'Healthy Energy & Balance',
    subtitle: 'Whole-food micronutrient density & steady daily energy',
    waterBonusLitres: 0.4,
  },
];

export const PRO_DIETARY_TYPES: Array<{
  id: ProDietaryType;
  label: string;
  description: string;
}> = [
  {
    id: 'meat_eater',
    label: 'Meat Eater',
    description: 'Includes poultry, lean red meats, fish, eggs & plant foods',
  },
  {
    id: 'vegetarian',
    label: 'Vegetarian',
    description: 'Meat-free & fish-free; includes eggs, Greek yoghurt, cheese & legumes',
  },
  {
    id: 'vegan',
    label: 'Vegan',
    description: '100% plant-based proteins: tofu, tempeh, lentils, chickpeas & beans',
  },
];

export const COMMON_ALLERGIES_LIST: string[] = [
  'Peanuts & Tree Nuts',
  'Dairy / Cow’s Milk',
  'Gluten / Wheat',
  'Eggs',
  'Shellfish & Crustaceans',
  'Fish',
  'Soy / Soya',
  'Sesame',
  'Mustard',
  'Celery',
];

export const COMMON_AVOIDED_FOOD_GROUPS: string[] = [
  'Mushrooms',
  'Spicy Chilli / Hot Peppers',
  'Pork Products',
  'Red Meat',
  'Canned Tuna / Oily Fish',
  'White Bread & Refined Pasta',
  'Beans & Lentils',
  'Coriander',
  'Olives & Capers',
  'Added Refined Sugar',
];

export const CUISINE_STYLE_OPTIONS: Array<{
  styleId: string;
  label: string;
  sampleDishes: string;
}> = [
  {
    styleId: 'traditional_british',
    label: 'Traditional British',
    sampleDishes: 'Roast trays, cottage pie, bangers & mash, hearty stews',
  },
  {
    styleId: 'italian',
    label: 'Italian',
    sampleDishes: 'Rich ragu, pesto pasta, baked gnocchi, Tuscantraybakes',
  },
  {
    styleId: 'indian',
    label: 'Indian',
    sampleDishes: 'Tikka masala, protein dhal, tandoori bowls, rogan josh',
  },
  {
    styleId: 'chinese',
    label: 'Chinese',
    sampleDishes: 'Ginger & spring onion stir-fry, black bean bowls, egg fried rice',
  },
  {
    styleId: 'mediterranean',
    label: 'Mediterranean',
    sampleDishes: 'Lemon herb grill, roasted peppers, couscous & olive bowls',
  },
  {
    styleId: 'mexican',
    label: 'Mexican',
    sampleDishes: 'Fajita bowls, chipotle chilli, black bean & lime rice wraps',
  },
  {
    styleId: 'thai_asian',
    label: 'Thai & South-East Asian',
    sampleDishes: 'Thai green curry, satay noodles, lemongrass rice bowls',
  },
  {
    styleId: 'greek',
    label: 'Greek',
    sampleDishes: 'Souvlaki skewers, tzatziki flatbreads, oregano lemon potatoes',
  },
  {
    styleId: 'middle_eastern',
    label: 'Middle Eastern',
    sampleDishes: 'Harissa roast bowls, shakshuka, spiced kofta & hummus plates',
  },
  {
    styleId: 'american_grill',
    label: 'American Smokehouse & Grill',
    sampleDishes: 'BBQ pulled protein bowls, smash burger plates, sweet potato wedges',
  },
];

export const MEAT_PREFERENCE_OPTIONS: Array<{
  meatId: string;
  label: string;
  costNote: string;
}> = [
  {
    meatId: 'chicken_breast',
    label: 'Chicken Breast Fillets',
    costNote: 'Leanest protein · High value bulk packs',
  },
  {
    meatId: 'chicken_thighs',
    label: 'Boneless Chicken Thighs',
    costNote: 'Best budget saver · Juicy for curries & traybakes',
  },
  {
    meatId: 'lean_beef_mince',
    label: '5% Lean Beef Mince',
    costNote: 'Versatile batch-cook staple for ragu, chilli & pie',
  },
  {
    meatId: 'turkey_mince_breast',
    label: 'Lean Turkey Breast / Mince',
    costNote: 'Ultra-high protein, low fat & budget friendly',
  },
  {
    meatId: 'beef_steak',
    label: 'Rump / Sirloin Steak',
    costNote: 'High iron & creatine · Best for 1–2 feature dinners',
  },
  {
    meatId: 'pork_loin',
    label: 'Lean Pork Loin Medallions',
    costNote: 'Low cost per kg · Great for stir-fries & roasts',
  },
  {
    meatId: 'lamb',
    label: 'Lamb (Lean Diced, Leg or Mince)',
    costNote: 'Rich iron & B12 · Ideal for Greek, Indian & British dishes',
  },
  {
    meatId: 'tuna',
    label: 'Tuna (Fresh Steaks or Spring-Water Tins)',
    costNote: 'Ultra-lean high protein · Great for pasta, salads & bowls',
  },
  {
    meatId: 'salmon_fillets',
    label: 'Salmon Fillets',
    costNote: 'Rich Omega-3s · Frozen fillets cut cost by 35%',
  },
  {
    meatId: 'white_fish_cod',
    label: 'Cod / Haddock / White Fish',
    costNote: 'Light, fast-cooking & ultra-lean protein',
  },
  {
    meatId: 'prawns',
    label: 'King Prawns',
    costNote: 'Quick stir-fry & pasta protein',
  },
  {
    meatId: 'other_shellfish',
    label: 'Other Shellfish',
    costNote: 'Mussels, scallops, crab, squid & clams · Ultra-lean coastal protein',
  },
];

export function inferMeatOrFishDescriptionFromName(rawName: string): string {
  const n = rawName.trim().toLowerCase();
  if (!n) return 'Custom protein cut · Tailored into your 14-day lunch & dinner rotation';

  if (/(mackerel|sardine|pilchard|herring|kipper|trout|anchov|sprat)/.test(n)) {
    return 'Rich Omega-3 oily fish · High vitamin D & smart budget value';
  }
  if (/(tuna|swordfish|marlin|ahi)/.test(n)) {
    return 'Meaty high-protein fish · Ultra-lean for steaks, salads & bowls';
  }
  if (
    /(sea\s*bass|seabass|bream|halibut|plaice|sole|pollock|coley|monkfish|tilapia|hake|haddock|cod|turbot|snapper|barramundi|catfish|pangasius|fish)/.test(
      n
    )
  ) {
    return 'Delicate flaky white fish · Fast pan-sear & ultra-lean protein';
  }
  if (/(shellfish|scallop|crab|lobster|squid|calamari|mussel|clam|oyster|octopus|crayfish|langoustine|shrimp|seafood)/.test(n)) {
    return 'Lean coastal shellfish · High protein-to-calorie ratio & trace minerals';
  }
  if (/(venison|bison|buffalo|elk|ostrich|kangaroo|boar|rabbit|pheasant|partridge|grouse|game)/.test(n)) {
    return 'Ultra-lean game meat · Rich in iron & B12 with low saturated fat';
  }
  if (/(duck|goose|guinea\s*fowl)/.test(n)) {
    return 'Rich culinary poultry · Best pan-seared crispy for feature dinners';
  }
  if (/(sausage|chipolata|chorizo|bacon|gammon|pancetta|ham|salami)/.test(n)) {
    return 'Savoury seasoned cut · High-flavour pairing for traybakes & breakfasts';
  }
  if (/(brisket|shin|short\s*rib|oxtail|shoulder|pulled|belly|shank|cheek|stewing|braising)/.test(n)) {
    return 'Slow-cook batch-prep cut · Tenderises richly for multi-day bowls & stews';
  }
  if (/(liver|kidney|heart|offal)/.test(n)) {
    return 'Micronutrient powerhouse · Ultra-low cost per kg & high iron/B12';
  }
  if (/(mince|meatball|burger|kofta|patty)/.test(n)) {
    return 'Versatile batch-cook staple · Ideal for ragu, chilli & spiced bowls';
  }
  if (/(ribeye|sirloin|fillet|rump|bavette|flank|onglet|t-bone|steak|chop|cutlet|medallion|tenderloin)/.test(n)) {
    return 'Prime butcher cut · High iron & leucine · Best for 1–2 feature dinners';
  }
  if (/(chicken|turkey|poultry|wing|drumstick|thigh|breast)/.test(n)) {
    return 'Lean everyday poultry cut · High protein & great for batch roasting';
  }
  if (/(beef|veal|lamb|mutton|goat|pork)/.test(n)) {
    return 'Hearty red-meat protein · Rich flavour for roasts, curries & stir-fries';
  }
  return 'Custom high-protein selection · Woven into your 14-day lunches & dinners';
}

export function isMeatOptionExcludedByAllergiesOrAvoided(
  meatId: string,
  label: string,
  allergies: string[],
  avoidedFoodGroups: string[],
  customExclusionsText = ''
): boolean {
  const allergyLower = allergies.join(' | ').toLowerCase();
  const avoidedLower = avoidedFoodGroups.join(' | ').toLowerCase();
  const labelLower = label.trim().toLowerCase();
  const idLower = meatId.trim().toLowerCase();

  const isFishItem =
    idLower === 'tuna' ||
    idLower === 'salmon_fillets' ||
    idLower === 'white_fish_cod' ||
    /(fish|cod|haddock|salmon|tuna|trout|mackerel|sea\s*bass|seabass|bream|halibut|plaice|sole|pollock|coley|monkfish|tilapia|hake|turbot|snapper|sardine|pilchard|herring|kipper|anchov|swordfish)/.test(
      labelLower
    );

  const isOilyFishOrTunaItem =
    idLower === 'tuna' ||
    idLower === 'salmon_fillets' ||
    /(tuna|salmon|mackerel|sardine|pilchard|herring|kipper|trout|anchov|oily fish)/.test(
      labelLower
    );

  const isShellfishItem =
    idLower === 'prawns' ||
    idLower === 'other_shellfish' ||
    /(shellfish|crustacean|mollusc|prawn|shrimp|scallop|crab|lobster|squid|calamari|mussel|clam|oyster|octopus|crayfish|langoustine|seafood)/.test(
      labelLower
    );

  const isPorkItem =
    idLower === 'pork_loin' ||
    /(pork|bacon|ham|gammon|chorizo|pancetta|salami|sausage|chipolata)/.test(labelLower);

  const isRedMeatItem =
    idLower === 'lean_beef_mince' ||
    idLower === 'beef_steak' ||
    idLower === 'pork_loin' ||
    idLower === 'lamb' ||
    /(beef|steak|mince|lamb|mutton|pork|veal|venison|bison|goat|ribeye|sirloin|rump|brisket|gammon|bacon)/.test(
      labelLower
    );

  if (allergyLower.includes('fish') && !allergyLower.includes('shellfish') && isFishItem) {
    return true;
  }
  if (
    (allergyLower.includes('fish') && allergyLower.split('|').some((p) => p.trim() === 'fish')) &&
    isFishItem
  ) {
    return true;
  }
  if ((allergyLower.includes('shellfish') || allergyLower.includes('crustacean')) && isShellfishItem) {
    return true;
  }
  if (avoidedLower.includes('pork') && isPorkItem) {
    return true;
  }
  if (avoidedLower.includes('red meat') && isRedMeatItem) {
    return true;
  }
  if ((avoidedLower.includes('canned tuna') || avoidedLower.includes('oily fish')) && isOilyFishOrTunaItem) {
    return true;
  }

  const customTokens = customExclusionsText
    .split(/[,;\n]+/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 2);

  for (const token of customTokens) {
    if (labelLower.includes(token)) return true;
    if ((token === 'fish' || token === 'all fish') && isFishItem) return true;
    if ((token === 'shellfish' || token === 'crustaceans' || token === 'seafood') && isShellfishItem) {
      return true;
    }
    if ((token === 'red meat' || token === 'meat') && isRedMeatItem) return true;
    if (token === 'pork' && isPorkItem) return true;
    if ((token === 'oily fish' || token === 'tuna') && isOilyFishOrTunaItem) return true;
    if ((token === 'white fish' || token === 'cod' || token === 'haddock') && idLower === 'white_fish_cod') {
      return true;
    }
    if ((token === 'beef' || token === 'steak') && (idLower === 'lean_beef_mince' || idLower === 'beef_steak')) {
      return true;
    }
    if (token === 'chicken' && (idLower === 'chicken_breast' || idLower === 'chicken_thighs')) {
      return true;
    }
    if (token === 'turkey' && idLower === 'turkey_mince_breast') return true;
    if (token === 'prawns' && idLower === 'prawns') return true;
    if (
      (token === 'mussels' ||
        token === 'scallops' ||
        token === 'crab' ||
        token === 'squid' ||
        token === 'calamari' ||
        token === 'clams') &&
      idLower === 'other_shellfish' &&
      customTokens.some((t) => t === 'shellfish')
    ) {
      return true;
    }
  }

  return false;
}

