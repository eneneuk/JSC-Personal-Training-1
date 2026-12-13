import type { RecordedAiMealEntry } from '../components/MealPhotoAiTracker';

type SeedMealTemplate = Omit<
  RecordedAiMealEntry,
  'id' | 'dateIso' | 'timeLabel' | 'mealSlot' | 'createdAtMs'
>;

function getIsoDateOffsetLocal(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function deterministicHash(seed: number): number {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return x >>> 0;
}

const HEALTHY_BREAKFAST_TEMPLATES: SeedMealTemplate[] = [
  {
    mealTitle: 'Creamy Greek Yogurt, Fresh Mixed Berries & Chia Seed Breakfast',
    photoDataUrl: '/assets/meals/healthy_greek_yogurt_breakfast.jpg',
    estimatedPortionGrams: 330,
    aiConfidencePercent: 96,
    assumptionSummary:
      'AI assumed a standard healthy diet high-protein breakfast featuring thick strained Greek yogurt topped with fresh blueberries, raspberries, sliced strawberries, chia seeds, and toasted pumpkin seeds.',
    keyAssumptionsList: [
      'Assumed 200g strained 0% fat Greek yogurt base for lean morning protein',
      'Assumed 95g mixed fresh berries (blueberries, raspberries & sliced strawberries)',
      'Assumed 15g organic chia seeds & 20g toasted pumpkin seeds for omega-3s and fibre',
      'Assumed zero refined syrups or added table sugar',
    ],
    ingredients: [
      {
        id: 'ing_bf_greek_yogurt',
        name: 'Thick Strained Greek Yogurt',
        assumedAmount: '200g serving',
        weightGrams: 200,
        caloriesKcal: 118,
        sugarGrams: 6.4,
        saltGrams: 0.18,
        proteinGrams: 20.6,
        carbsGrams: 7.2,
        fatGrams: 0.4,
        satFatGrams: 0.2,
        fibreGrams: 0,
        assumptionNote: 'Standard healthy high-protein strained Greek yogurt',
      },
      {
        id: 'ing_bf_mixed_berries',
        name: 'Fresh Blueberries, Raspberries & Strawberries',
        assumedAmount: '95g fresh berries',
        weightGrams: 95,
        caloriesKcal: 46,
        sugarGrams: 6.0,
        saltGrams: 0.01,
        proteinGrams: 0.9,
        carbsGrams: 9.8,
        fatGrams: 0.3,
        satFatGrams: 0,
        fibreGrams: 3.4,
        assumptionNote: 'Whole antioxidant-rich berries with natural fruit sugars',
      },
      {
        id: 'ing_bf_chia_pumpkin',
        name: 'Chia Seeds & Toasted Pumpkin Seeds',
        assumedAmount: '35g mixed seeds',
        weightGrams: 35,
        caloriesKcal: 186,
        sugarGrams: 0.2,
        saltGrams: 0.02,
        proteinGrams: 7.7,
        carbsGrams: 7.4,
        fatGrams: 13.1,
        satFatGrams: 1.9,
        fibreGrams: 6.6,
        assumptionNote: 'Nutrient-dense healthy fats, magnesium, and soluble fibre',
      },
    ],
    totals: {
      caloriesKcal: 350,
      sugarGrams: 12.6,
      saltGrams: 0.21,
      proteinGrams: 29.2,
      carbsGrams: 24.4,
      fatGrams: 13.8,
      satFatGrams: 2.1,
      fibreGrams: 10.0,
    },
    coachingAssessment:
      'Ideal AI-assumed standard healthy breakfast (350 kcal, 29.2g protein, 10.0g fibre, 0.21g salt). High protein and soluble fibre stabilise morning blood glucose and keep hunger low through lunch.',
    suggestedSwapOrTweak:
      'Add 30g rolled oats before morning strength training days if you want an extra 110 kcal of slow-release carbohydrates.',
    userCorrected: false,
    isSnack: false,
  },
  {
    mealTitle: 'Poached Free-Range Eggs & Smashed Avocado on Wholegrain Sourdough',
    photoDataUrl: '/assets/meals/poached_eggs_avocado_sourdough.jpg',
    estimatedPortionGrams: 315,
    aiConfidencePercent: 95,
    assumptionSummary:
      'AI assumed a balanced standard healthy breakfast of two poached free-range eggs over smashed ripe Hass avocado and cherry vine tomatoes on toasted seeded wholegrain sourdough.',
    keyAssumptionsList: [
      'Assumed 2 medium poached free-range eggs (~110g) cooked in water with zero frying oil',
      'Assumed 85g smashed ripe Hass avocado seasoned with lemon and cracked black pepper',
      'Assumed 1 thick slice (80g) toasted seeded wholegrain artisan sourdough',
      'Assumed 40g halved cherry vine tomatoes',
    ],
    ingredients: [
      {
        id: 'ing_bf_poached_eggs',
        name: 'Two Poached Medium Free-Range Eggs',
        assumedAmount: '110g (2 eggs)',
        weightGrams: 110,
        caloriesKcal: 156,
        sugarGrams: 0.6,
        saltGrams: 0.35,
        proteinGrams: 13.2,
        carbsGrams: 1.1,
        fatGrams: 10.6,
        satFatGrams: 3.1,
        fibreGrams: 0,
        assumptionNote: 'Poached in simmering water with runny golden yolks',
      },
      {
        id: 'ing_bf_avocado',
        name: 'Smashed Ripe Hass Avocado',
        assumedAmount: '85g (~half avocado)',
        weightGrams: 85,
        caloriesKcal: 162,
        sugarGrams: 0.6,
        saltGrams: 0.12,
        proteinGrams: 1.7,
        carbsGrams: 1.8,
        fatGrams: 15.1,
        satFatGrams: 2.1,
        fibreGrams: 5.6,
        assumptionNote: 'Monounsaturated healthy fats and potassium',
      },
      {
        id: 'ing_bf_sourdough',
        name: 'Toasted Seeded Wholegrain Sourdough',
        assumedAmount: '80g thick slice',
        weightGrams: 80,
        caloriesKcal: 198,
        sugarGrams: 1.2,
        saltGrams: 0.64,
        proteinGrams: 7.6,
        carbsGrams: 36.8,
        fatGrams: 1.3,
        satFatGrams: 0.2,
        fibreGrams: 3.3,
        assumptionNote: 'Slow-fermented wholegrain sourdough bread',
      },
      {
        id: 'ing_bf_tomatoes',
        name: 'Halved Cherry Vine Tomatoes & Herbs',
        assumedAmount: '40g garnish',
        weightGrams: 40,
        caloriesKcal: 12,
        sugarGrams: 1.0,
        saltGrams: 0.01,
        proteinGrams: 0.4,
        carbsGrams: 1.5,
        fatGrams: 0.1,
        satFatGrams: 0,
        fibreGrams: 0.5,
        assumptionNote: 'Fresh vine tomatoes and cracked black pepper',
      },
    ],
    totals: {
      caloriesKcal: 528,
      sugarGrams: 3.4,
      saltGrams: 1.12,
      proteinGrams: 22.9,
      carbsGrams: 41.2,
      fatGrams: 27.1,
      satFatGrams: 5.4,
      fibreGrams: 9.4,
    },
    coachingAssessment:
      'Balanced whole-food savoury breakfast (528 kcal, 22.9g protein, 9.4g fibre, 3.4g sugar). Combines complete egg amino acids, slow-digesting sourdough carbs, and heart-healthy monounsaturated fats.',
    suggestedSwapOrTweak:
      'Add 50g smoked turkey breast or a third poached egg white to push morning protein above 30g.',
    userCorrected: false,
    isSnack: false,
  },
];

const THREE_EXAMPLE_MAIN_MEALS: SeedMealTemplate[] = [
  {
    mealTitle: 'Slow-Cooked Beef Bolognese with Rigatoni & Parmesan',
    photoDataUrl: '/assets/meals/spaghetti_bolognese.jpg',
    estimatedPortionGrams: 510,
    aiConfidencePercent: 96,
    assumptionSummary:
      'User verified 5% lean beef mince was used instead of standard 12% mince, reducing fat by 12g while maintaining 54.6g protein.',
    keyAssumptionsList: [
      'User Corrected: 180g cooked 5% extra-lean beef mince',
      'Assumed 210g cooked rigatoni pasta',
      'Assumed 95g rich tomato & mirepoix ragu sauce',
      'Assumed 25g freshly grated Parmigiano-Reggiano',
    ],
    ingredients: [
      {
        id: 'ing_seed_bol_beef',
        name: '5% Extra-Lean Beef Mince',
        assumedAmount: '180g cooked weight',
        weightGrams: 180,
        caloriesKcal: 260,
        sugarGrams: 0,
        saltGrams: 0.5,
        proteinGrams: 38.5,
        carbsGrams: 0,
        fatGrams: 10.5,
        satFatGrams: 4.2,
        fibreGrams: 0,
        assumptionNote: 'Lean 5% mince',
      },
      {
        id: 'ing_seed_bol_pasta',
        name: 'Cooked Durum Wheat Rigatoni Pasta',
        assumedAmount: '210g cooked pasta',
        weightGrams: 210,
        caloriesKcal: 332,
        sugarGrams: 1.2,
        saltGrams: 0.05,
        proteinGrams: 11.4,
        carbsGrams: 68.5,
        fatGrams: 1.8,
        satFatGrams: 0.3,
        fibreGrams: 3.6,
        assumptionNote: 'Standard pasta portion',
      },
      {
        id: 'ing_seed_bol_sauce',
        name: 'Slow-Simmered Tomato, Onion & Carrot Ragu',
        assumedAmount: '95g sauce',
        weightGrams: 95,
        caloriesKcal: 68,
        sugarGrams: 5.8,
        saltGrams: 0.48,
        proteinGrams: 1.6,
        carbsGrams: 9.2,
        fatGrams: 2.6,
        satFatGrams: 0.4,
        fibreGrams: 2.1,
        assumptionNote: 'Homemade passata & soffritto',
      },
      {
        id: 'ing_seed_bol_parm',
        name: 'Grated Parmigiano-Reggiano Cheese',
        assumedAmount: '25g topping',
        weightGrams: 25,
        caloriesKcal: 102,
        sugarGrams: 0.1,
        saltGrams: 0.42,
        proteinGrams: 8.1,
        carbsGrams: 0.8,
        fatGrams: 7.3,
        satFatGrams: 4.8,
        fibreGrams: 0,
        assumptionNote: 'Aged Italian parmesan',
      },
    ],
    totals: {
      caloriesKcal: 762,
      sugarGrams: 7.1,
      saltGrams: 1.45,
      proteinGrams: 59.6,
      carbsGrams: 78.5,
      fatGrams: 22.2,
      satFatGrams: 9.7,
      fibreGrams: 5.7,
    },
    coachingAssessment:
      'Superb lean athletic pasta meal after switching to 5% beef mince (762 kcal, 59.6g protein, controlled 1.45g salt). Ideal post-workout glycogen & muscle recovery plate.',
    suggestedSwapOrTweak: 'Spot on! Adding steamed tenderstem broccoli boosts fibre above 9g.',
    userCorrected: true,
    isSnack: false,
  },
  {
    mealTitle: 'Authentic Spaghetti alla Carbonara with Crispy Guanciale',
    photoDataUrl: '/assets/meals/spaghetti_carbonara.jpg',
    estimatedPortionGrams: 460,
    aiConfidencePercent: 94,
    assumptionSummary:
      'AI identified traditional Roman spaghetti carbonara coated in glossy egg yolk and Pecorino Romano emulsion with crispy cubed guanciale and cracked black pepper.',
    keyAssumptionsList: [
      'Assumed 200g cooked spaghetti pasta',
      'Assumed 70g crispy rendered guanciale cubes',
      'Assumed 2 egg yolks + 1 whole egg sauce emulsion (~65g)',
      'Assumed 30g grated Pecorino Romano & coarse black pepper',
    ],
    ingredients: [
      {
        id: 'ing_seed_carb_pasta',
        name: 'Cooked Durum Wheat Spaghetti',
        assumedAmount: '200g cooked weight',
        weightGrams: 200,
        caloriesKcal: 320,
        sugarGrams: 1.1,
        saltGrams: 0.04,
        proteinGrams: 11.0,
        carbsGrams: 65.8,
        fatGrams: 1.6,
        satFatGrams: 0.3,
        fibreGrams: 3.2,
        assumptionNote: 'Al dente spaghetti',
      },
      {
        id: 'ing_seed_carb_guan',
        name: 'Crispy Rendered Guanciale',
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
        assumptionNote: 'Cured Italian pork jowl',
      },
      {
        id: 'ing_seed_carb_eggs',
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
        assumptionNote: 'Traditional creamy egg emulsion',
      },
      {
        id: 'ing_seed_carb_pec',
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
        assumptionNote: 'Aged sheep-milk cheese & pepper',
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
      'Rich traditional Roman pasta dish (945 kcal, 43.8g protein, 1.6g sugar, 2.59g salt). High energy density from guanciale and Pecorino Romano.',
    suggestedSwapOrTweak:
      'Drain half the rendered guanciale fat before tossing the pasta to trim ~150 kcal.',
    userCorrected: false,
    isSnack: false,
  },
];

const DAILY_SNACK_TEMPLATES: SeedMealTemplate[] = [
  {
    mealTitle: 'Baked Rolled Oatmeal, Honey & Pumpkin Seed Breakfast Bar',
    photoDataUrl: '/assets/meals/oatmeal_honey_breakfast_bar.jpg',
    estimatedPortionGrams: 52,
    aiConfidencePercent: 95,
    assumptionSummary:
      'AI recognised a single-portion baked wholegrain rolled oatmeal snack bar bound with blossom honey and pumpkin seeds (~52g bar).',
    keyAssumptionsList: [
      'Assumed 1 standard 52g baked wholegrain rolled oat & seed snack bar',
      'Assumed 34g wholegrain rolled oats providing slow-release carbs and beta-glucan fibre',
      'Assumed 9g blossom honey & 9g pumpkin seeds and golden flax',
    ],
    ingredients: [
      {
        id: 'ing_snack_oats',
        name: 'Baked Wholegrain Rolled Oats',
        assumedAmount: '34g rolled oats',
        weightGrams: 34,
        caloriesKcal: 128,
        sugarGrams: 0.4,
        saltGrams: 0.02,
        proteinGrams: 3.8,
        carbsGrams: 21.8,
        fatGrams: 2.6,
        satFatGrams: 0.5,
        fibreGrams: 3.1,
        assumptionNote: 'Wholegrain oat base',
      },
      {
        id: 'ing_snack_honey_seeds',
        name: 'Blossom Honey & Toasted Pumpkin Seeds',
        assumedAmount: '18g binder & seeds',
        weightGrams: 18,
        caloriesKcal: 86,
        sugarGrams: 9.2,
        saltGrams: 0.16,
        proteinGrams: 1.6,
        carbsGrams: 8.0,
        fatGrams: 5.2,
        satFatGrams: 0.9,
        fibreGrams: 0.5,
        assumptionNote: 'Natural honey binder and roasted pumpkin seeds',
      },
    ],
    totals: {
      caloriesKcal: 214,
      sugarGrams: 9.6,
      saltGrams: 0.18,
      proteinGrams: 5.4,
      carbsGrams: 29.8,
      fatGrams: 7.8,
      satFatGrams: 1.4,
      fibreGrams: 3.6,
    },
    coachingAssessment:
      'Convenient pre-session or mid-morning energy snack (214 kcal, 29.8g carbs, 3.6g fibre). Useful glycogen top-up before lifting or cardio.',
    suggestedSwapOrTweak:
      'Pair with black coffee or 150g fat-free yogurt if you want higher protein satiety.',
    userCorrected: false,
    isSnack: true,
  },
  {
    mealTitle: 'Hand-Cooked Sea Salt Potato Crisps',
    photoDataUrl: '/assets/meals/sea_salt_hand_cooked_crisps.jpg',
    estimatedPortionGrams: 40,
    aiConfidencePercent: 94,
    assumptionSummary:
      'AI identified a single-serving snack bowl (~40g) of crunchy hand-cooked sea salt potato crisps cooked in high-oleic sunflower oil.',
    keyAssumptionsList: [
      'Assumed 40g standard individual snack serving of hand-cooked crisps',
      'Assumed skin-on British potatoes cooked in sunflower oil',
      'Assumed 0.52g flaky sea salt seasoning across the portion',
    ],
    ingredients: [
      {
        id: 'ing_snack_crisps',
        name: 'Hand-Cooked Sea Salt Potato Crisps',
        assumedAmount: '40g snack bowl',
        weightGrams: 40,
        caloriesKcal: 206,
        sugarGrams: 0.3,
        saltGrams: 0.52,
        proteinGrams: 2.5,
        carbsGrams: 21.6,
        fatGrams: 12.2,
        satFatGrams: 1.1,
        fibreGrams: 1.8,
        assumptionNote: 'Single snack packet equivalent (~40g)',
      },
    ],
    totals: {
      caloriesKcal: 206,
      sugarGrams: 0.3,
      saltGrams: 0.52,
      proteinGrams: 2.5,
      carbsGrams: 21.6,
      fatGrams: 12.2,
      satFatGrams: 1.1,
      fibreGrams: 1.8,
    },
    coachingAssessment:
      'Portion-controlled savoury snack (206 kcal, 0.52g salt, 0.3g sugar). Serving in a small bowl prevents mindless eating from a large sharing bag.',
    suggestedSwapOrTweak:
      'Swap 2–3 times per week for air-popped salted popcorn or roasted edamame to halve fat intake.',
    userCorrected: false,
    isSnack: true,
  },
  {
    mealTitle: 'Crisp Sliced Red Apple & Roasted Whole Almonds',
    photoDataUrl: '/assets/meals/apple_almonds_healthy_snack.jpg',
    estimatedPortionGrams: 165,
    aiConfidencePercent: 96,
    assumptionSummary:
      'AI recognised a clean whole-food snack plate with sliced red gala apple wedges (~135g) and a small handful of roasted whole almonds (~30g).',
    keyAssumptionsList: [
      'Assumed 1 medium sliced red apple (~135g edible wedges)',
      'Assumed ~22–24 whole dry-roasted unsalted almonds (30g)',
      'Assumed zero added salt, caramel, or coatings',
    ],
    ingredients: [
      {
        id: 'ing_snack_apple',
        name: 'Fresh Sliced Red Apple Wedges',
        assumedAmount: '135g (1 medium apple)',
        weightGrams: 135,
        caloriesKcal: 70,
        sugarGrams: 13.8,
        saltGrams: 0.01,
        proteinGrams: 0.4,
        carbsGrams: 18.6,
        fatGrams: 0.2,
        satFatGrams: 0,
        fibreGrams: 3.2,
        assumptionNote: 'Crisp skin-on apple wedges with pectin fibre',
      },
      {
        id: 'ing_snack_almonds',
        name: 'Whole Dry-Roasted Almonds',
        assumedAmount: '30g (~23 almonds)',
        weightGrams: 30,
        caloriesKcal: 174,
        sugarGrams: 1.3,
        saltGrams: 0.01,
        proteinGrams: 6.4,
        carbsGrams: 6.0,
        fatGrams: 15.0,
        satFatGrams: 1.2,
        fibreGrams: 3.7,
        assumptionNote: 'Healthy vitamin E, magnesium, and plant protein',
      },
    ],
    totals: {
      caloriesKcal: 244,
      sugarGrams: 15.1,
      saltGrams: 0.02,
      proteinGrams: 6.8,
      carbsGrams: 24.6,
      fatGrams: 15.2,
      satFatGrams: 1.2,
      fibreGrams: 6.9,
    },
    coachingAssessment:
      'Nutrient-rich whole-food snack (244 kcal, 6.8g protein, 6.9g fibre, virtually zero salt). Excellent afternoon bridge between lunch and evening training.',
    suggestedSwapOrTweak:
      'Great everyday habit — keeps micronutrients and daily fibre comfortably on target.',
    userCorrected: false,
    isSnack: true,
  },
];

const TWO_BOILED_EGGS_TEMPLATE: SeedMealTemplate = {
  mealTitle: 'Two Medium Boiled Free-Range Eggs',
  photoDataUrl: '/assets/meals/two_boiled_eggs_snack.jpg',
  estimatedPortionGrams: 110,
  aiConfidencePercent: 98,
  assumptionSummary:
    'AI identified two medium peeled boiled free-range eggs (~110g total) sliced in half and lightly seasoned with flaky sea salt and cracked black pepper.',
  keyAssumptionsList: [
    'Assumed 2 medium boiled free-range eggs (2 × 55g peeled weight = 110g)',
    'Assumed soft-to-medium set golden yolks with zero cooking butter or oil',
    'Assumed a light pinch (~0.1g) of flaky sea salt & cracked black pepper',
  ],
  ingredients: [
    {
      id: 'ing_boiled_eggs_pair',
      name: 'Two Boiled Free-Range Whole Eggs',
      assumedAmount: '110g (2 medium eggs)',
      weightGrams: 110,
      caloriesKcal: 156,
      sugarGrams: 0.6,
      saltGrams: 0.36,
      proteinGrams: 13.2,
      carbsGrams: 1.1,
      fatGrams: 10.6,
      satFatGrams: 3.1,
      fibreGrams: 0,
      assumptionNote: 'Complete bioavailable protein, choline, and vitamin D',
    },
  ],
  totals: {
    caloriesKcal: 156,
    sugarGrams: 0.6,
    saltGrams: 0.36,
    proteinGrams: 13.2,
    carbsGrams: 1.1,
    fatGrams: 10.6,
    satFatGrams: 3.1,
    fibreGrams: 0,
  },
  coachingAssessment:
    'High-satiety, high-bioavailability protein snack (156 kcal, 13.2g complete protein, 0.6g sugar). Zero ultra-processed ingredients and effortless leucine hit between main meals.',
  suggestedSwapOrTweak:
    'Ideal recovery booster — keep pre-boiled free-range eggs chilled in the fridge for busy training days.',
  userCorrected: false,
  isSnack: true,
};

// Days (0 = Today down to 27 = 27 days ago) that include the 2 Boiled Eggs snack.
// Consecutive day gaps: 0->2 (2d), 2->5 (3d), 5->9 (4d), 9->12 (3d), 12->16 (4d), 16->18 (2d), 18->21 (3d), 21->25 (4d), 25->27 (2d) — strictly every 2–4 days!
const BOILED_EGG_DAY_AGES = new Set<number>([0, 2, 5, 9, 12, 16, 18, 21, 25, 27]);

const BREAKFAST_TIMES = ['07:35', '07:50', '08:05', '08:20'];
const MORNING_SNACK_TIMES = ['10:30', '10:45', '11:00'];
const BOILED_EGGS_TIMES = ['11:35', '14:15', '14:30'];
const LUNCH_TIMES = ['12:45', '13:05', '13:20', '13:35'];
const AFTERNOON_SNACK_TIMES = ['15:45', '16:05', '16:20'];
const DINNER_TIMES = ['19:15', '19:40', '20:00', '20:15'];

function cloneTemplateWithEntryFields(
  template: SeedMealTemplate,
  params: {
    id: string;
    dateIso: string;
    timeLabel: string;
    mealSlot: RecordedAiMealEntry['mealSlot'];
    createdAtMs: number;
  }
): RecordedAiMealEntry {
  return {
    ...template,
    id: params.id,
    dateIso: params.dateIso,
    timeLabel: params.timeLabel,
    mealSlot: params.mealSlot,
    createdAtMs: params.createdAtMs,
    ingredients: template.ingredients.map((ing, idx) => ({
      ...ing,
      id: `${params.id}_ing_${idx}`,
    })),
    totals: { ...template.totals },
  };
}

const HEALTHY_MAIN_MEAL_TEMPLATES: SeedMealTemplate[] = [
  {
    mealTitle: 'Herb-Grilled Chicken Breast, Quinoa, Roasted Sweet Potato & Broccoli',
    photoDataUrl: '/assets/meals/grilled_chicken_quinoa_bowl.jpg',
    estimatedPortionGrams: 455,
    aiConfidencePercent: 97,
    assumptionSummary:
      'AI recognised a balanced healthy main meal of sliced herb-grilled skinless chicken breast with fluffy tri-colour quinoa, roasted sweet potato cubes, and steamed tenderstem broccoli drizzled with extra virgin olive oil and lemon.',
    keyAssumptionsList: [
      'Assumed 165g cooked skinless herb-grilled chicken breast (~51g lean complete protein)',
      'Assumed 125g cooked tri-colour quinoa & 95g oven-roasted sweet potato cubes',
      'Assumed 70g steamed tenderstem broccoli with 5ml lemon & herb olive oil dressing',
    ],
    ingredients: [
      {
        id: 'ing_hm_chk_breast',
        name: 'Herb-Grilled Skinless Chicken Breast',
        assumedAmount: '165g cooked fillet',
        weightGrams: 165,
        caloriesKcal: 272,
        sugarGrams: 0,
        saltGrams: 0.42,
        proteinGrams: 51.2,
        carbsGrams: 0,
        fatGrams: 5.9,
        satFatGrams: 1.6,
        fibreGrams: 0,
        assumptionNote: 'Chargrilled with oregano, garlic, and lemon juice',
      },
      {
        id: 'ing_hm_chk_quinoa',
        name: 'Cooked Tri-Colour Wholegrain Quinoa',
        assumedAmount: '125g cooked portion',
        weightGrams: 125,
        caloriesKcal: 150,
        sugarGrams: 1.1,
        saltGrams: 0.08,
        proteinGrams: 5.5,
        carbsGrams: 26.6,
        fatGrams: 2.4,
        satFatGrams: 0.3,
        fibreGrams: 3.5,
        assumptionNote: 'Slow-release wholegrain complex carbohydrate',
      },
      {
        id: 'ing_hm_chk_sweetpot',
        name: 'Oven-Roasted Sweet Potato Cubes',
        assumedAmount: '95g roasted cubes',
        weightGrams: 95,
        caloriesKcal: 92,
        sugarGrams: 5.2,
        saltGrams: 0.22,
        proteinGrams: 1.6,
        carbsGrams: 20.1,
        fatGrams: 0.6,
        satFatGrams: 0.1,
        fibreGrams: 3.0,
        assumptionNote: 'Beta-carotene rich complex carbs',
      },
      {
        id: 'ing_hm_chk_broc_oil',
        name: 'Steamed Tenderstem Broccoli & Lemon Olive Oil',
        assumedAmount: '70g greens + 5ml EVOO',
        weightGrams: 70,
        caloriesKcal: 68,
        sugarGrams: 1.3,
        saltGrams: 0.14,
        proteinGrams: 2.6,
        carbsGrams: 3.1,
        fatGrams: 5.2,
        satFatGrams: 0.7,
        fibreGrams: 2.6,
        assumptionNote: 'Steamed greens with light cold-pressed olive oil drizzle',
      },
    ],
    totals: {
      caloriesKcal: 582,
      sugarGrams: 7.6,
      saltGrams: 0.86,
      proteinGrams: 60.9,
      carbsGrams: 49.8,
      fatGrams: 14.1,
      satFatGrams: 2.7,
      fibreGrams: 9.1,
    },
    coachingAssessment:
      'Gold-standard lean athletic main meal (582 kcal, 60.9g protein, 9.1g fibre, low 0.86g salt). Delivers high leucine for muscle repair alongside low-GI carbohydrates and micronutrients.',
    suggestedSwapOrTweak:
      'Ideal baseline healthy plate — increase quinoa by 60g on heavy lower-body or Hyrox days.',
    userCorrected: false,
    isSnack: false,
  },
  {
    mealTitle: 'Pan-Seared Lean Sirloin Steak, Herb New Potatoes & Steamed Green Beans',
    photoDataUrl: '/assets/meals/sirloin_steak_new_potatoes.jpg',
    estimatedPortionGrams: 465,
    aiConfidencePercent: 96,
    assumptionSummary:
      'AI identified medium-rare trimmed beef sirloin steak medallions with halved herb-roasted baby new potatoes, steamed fine green beans, and roasted cherry vine tomatoes.',
    keyAssumptionsList: [
      'Assumed 175g cooked fat-trimmed sirloin steak (~49g complete protein, rich in iron & creatine)',
      'Assumed 160g halved skin-on baby new potatoes roasted with fresh rosemary',
      'Assumed 130g steamed fine green beans and blistered cherry tomatoes',
    ],
    ingredients: [
      {
        id: 'ing_hm_stk_sirloin',
        name: 'Trimmed Pan-Seared Beef Sirloin Steak',
        assumedAmount: '175g cooked weight',
        weightGrams: 175,
        caloriesKcal: 358,
        sugarGrams: 0,
        saltGrams: 0.58,
        proteinGrams: 49.0,
        carbsGrams: 0,
        fatGrams: 17.5,
        satFatGrams: 7.2,
        fibreGrams: 0,
        assumptionNote: 'Visible rind fat trimmed prior to searing',
      },
      {
        id: 'ing_hm_stk_potatoes',
        name: 'Skin-On Rosemary Baby New Potatoes',
        assumedAmount: '160g halved potatoes',
        weightGrams: 160,
        caloriesKcal: 158,
        sugarGrams: 1.9,
        saltGrams: 0.36,
        proteinGrams: 3.4,
        carbsGrams: 31.8,
        fatGrams: 2.1,
        satFatGrams: 0.3,
        fibreGrams: 3.4,
        assumptionNote: 'High-satiety potassium-rich whole potatoes',
      },
      {
        id: 'ing_hm_stk_beans_tom',
        name: 'Steamed Fine Green Beans & Blistered Vine Tomatoes',
        assumedAmount: '130g vegetables + herb oil',
        weightGrams: 130,
        caloriesKcal: 76,
        sugarGrams: 3.6,
        saltGrams: 0.18,
        proteinGrams: 2.3,
        carbsGrams: 6.8,
        fatGrams: 4.4,
        satFatGrams: 0.6,
        fibreGrams: 3.8,
        assumptionNote: 'Lightly dressed with olive oil and cracked black pepper',
      },
    ],
    totals: {
      caloriesKcal: 592,
      sugarGrams: 5.5,
      saltGrams: 1.12,
      proteinGrams: 54.7,
      carbsGrams: 38.6,
      fatGrams: 24.0,
      satFatGrams: 8.1,
      fibreGrams: 7.2,
    },
    coachingAssessment:
      'Nutrient-dense whole-food dinner (592 kcal, 54.7g protein, 1.12g salt, 7.2g fibre). Excellent natural dietary iron, zinc, B12, and creatine to support strength recovery.',
    suggestedSwapOrTweak:
      'Well-balanced macros — keep visible steak fat trimmed to hold saturated fat comfortably in check.',
    userCorrected: false,
    isSnack: false,
  },
  {
    mealTitle: 'Oven-Baked Lemon & Herb Cod Fillet, Baby Potatoes & Charred Asparagus',
    photoDataUrl: '/assets/meals/lemon_herb_cod_asparagus.jpg',
    estimatedPortionGrams: 440,
    aiConfidencePercent: 96,
    assumptionSummary:
      'AI recognised a light, high-protein healthy fish main meal featuring flaky oven-baked Atlantic cod fillet with lemon and parsley, boiled skin-on baby potatoes, charred green asparagus spears, and vine tomatoes.',
    keyAssumptionsList: [
      'Assumed 190g baked Atlantic cod loin fillet (~41g ultra-lean marine protein)',
      'Assumed 140g boiled skin-on baby potatoes with fresh parsley',
      'Assumed 110g charred asparagus spears & cherry tomatoes with 6ml extra virgin olive oil',
    ],
    ingredients: [
      {
        id: 'ing_hm_cod_fillet',
        name: 'Oven-Baked Lemon & Parsley Atlantic Cod Fillet',
        assumedAmount: '190g baked fillet',
        weightGrams: 190,
        caloriesKcal: 198,
        sugarGrams: 0,
        saltGrams: 0.48,
        proteinGrams: 41.4,
        carbsGrams: 0,
        fatGrams: 2.2,
        satFatGrams: 0.4,
        fibreGrams: 0,
        assumptionNote: 'Baked in parchment with lemon slices and fresh herbs',
      },
      {
        id: 'ing_hm_cod_potatoes',
        name: 'Steamed Skin-On Baby Potatoes',
        assumedAmount: '140g serving',
        weightGrams: 140,
        caloriesKcal: 112,
        sugarGrams: 1.5,
        saltGrams: 0.18,
        proteinGrams: 2.8,
        carbsGrams: 24.4,
        fatGrams: 0.4,
        satFatGrams: 0.1,
        fibreGrams: 2.8,
        assumptionNote: 'Clean unrefined starch for steady energy',
      },
      {
        id: 'ing_hm_cod_asp_oil',
        name: 'Charred Asparagus Spears, Vine Tomatoes & Extra Virgin Olive Oil',
        assumedAmount: '110g veg + 8ml EVOO',
        weightGrams: 110,
        caloriesKcal: 108,
        sugarGrams: 2.8,
        saltGrams: 0.22,
        proteinGrams: 2.6,
        carbsGrams: 4.5,
        fatGrams: 8.6,
        satFatGrams: 1.2,
        fibreGrams: 3.1,
        assumptionNote: 'Heart-healthy monounsaturated olive oil finish',
      },
    ],
    totals: {
      caloriesKcal: 418,
      sugarGrams: 4.3,
      saltGrams: 0.88,
      proteinGrams: 46.8,
      carbsGrams: 28.9,
      fatGrams: 11.2,
      satFatGrams: 1.7,
      fibreGrams: 5.9,
    },
    coachingAssessment:
      'Ultra-lean, calorie-efficient main meal (418 kcal, 46.8g protein, only 1.7g saturated fat and 0.88g salt). Ideal on rest days or fat-loss deficit days to hit protein targets effortlessly.',
    suggestedSwapOrTweak:
      'On high-volume training days, add 50g crusty sourdough or extra baby potatoes for +120 kcal carbs.',
    userCorrected: false,
    isSnack: false,
  },
  {
    mealTitle: 'Mediterranean Grilled Halloumi, Spiced Chickpea & Wholewheat Couscous',
    photoDataUrl: '/assets/meals/mediterranean_chickpea_couscous.jpg',
    estimatedPortionGrams: 430,
    aiConfidencePercent: 95,
    assumptionSummary:
      'AI identified a vibrant Mediterranean healthy lunch with golden griddled halloumi slices, roasted spiced chickpeas, chargrilled courgette ribbons, red pepper, and herbed wholewheat couscous.',
    keyAssumptionsList: [
      'Assumed 75g griddled Cypriot light/standard halloumi slices',
      'Assumed 110g roasted spiced chickpeas & 135g cooked wholewheat couscous',
      'Assumed 110g chargrilled courgette, roasted red pepper, and fresh mint',
    ],
    ingredients: [
      {
        id: 'ing_hm_med_halloumi',
        name: 'Golden Griddled Halloumi Slices',
        assumedAmount: '75g griddled cheese',
        weightGrams: 75,
        caloriesKcal: 232,
        sugarGrams: 1.4,
        saltGrams: 1.42,
        proteinGrams: 16.5,
        carbsGrams: 1.8,
        fatGrams: 17.6,
        satFatGrams: 11.2,
        fibreGrams: 0,
        assumptionNote: 'Dry-griddled slices for protein and calcium',
      },
      {
        id: 'ing_hm_med_chickpeas',
        name: 'Roasted Cumin & Paprika Chickpeas',
        assumedAmount: '110g drained & roasted',
        weightGrams: 110,
        caloriesKcal: 156,
        sugarGrams: 2.2,
        saltGrams: 0.18,
        proteinGrams: 8.6,
        carbsGrams: 21.4,
        fatGrams: 3.4,
        satFatGrams: 0.4,
        fibreGrams: 6.8,
        assumptionNote: 'High prebiotic soluble fibre and plant protein',
      },
      {
        id: 'ing_hm_med_couscous',
        name: 'Herbed Wholewheat Couscous & Chargrilled Mediterranean Veg',
        assumedAmount: '245g couscous & veg',
        weightGrams: 245,
        caloriesKcal: 218,
        sugarGrams: 4.8,
        saltGrams: 0.24,
        proteinGrams: 7.4,
        carbsGrams: 38.6,
        fatGrams: 3.6,
        satFatGrams: 0.5,
        fibreGrams: 5.4,
        assumptionNote: 'Wholewheat couscous with courgette, pepper, and parsley',
      },
    ],
    totals: {
      caloriesKcal: 606,
      sugarGrams: 8.4,
      saltGrams: 1.84,
      proteinGrams: 32.5,
      carbsGrams: 61.8,
      fatGrams: 24.6,
      satFatGrams: 12.1,
      fibreGrams: 12.2,
    },
    coachingAssessment:
      'High-fibre Mediterranean vegetarian main meal (606 kcal, 32.5g protein, 12.2g fibre). Superb gut-health diversity from chickpeas, wholewheat grains, and roasted vegetables.',
    suggestedSwapOrTweak:
      'Using reduced-fat halloumi trims ~55 kcal and ~0.35g salt while adding 3g extra protein.',
    userCorrected: false,
    isSnack: false,
  },
  {
    mealTitle: 'Lean Turkey & Black Bean Chilli with Steamed Basmati Rice & Avocado',
    photoDataUrl: '/assets/meals/lean_turkey_chilli_rice.jpg',
    estimatedPortionGrams: 485,
    aiConfidencePercent: 97,
    assumptionSummary:
      'AI recognised a high-protein healthy main meal of 2% extra-lean turkey breast and black bean tomato chilli served alongside fluffy steamed white basmati rice, sliced avocado, and fresh coriander.',
    keyAssumptionsList: [
      'Assumed 235g rich 2% lean turkey mince & black bean chilli con carne',
      'Assumed 190g cooked steamed fluffy basmati rice',
      'Assumed 60g sliced ripe avocado, fresh lime wedge, and coriander leaves',
    ],
    ingredients: [
      {
        id: 'ing_hm_trk_chilli',
        name: '2% Extra-Lean Turkey Breast & Black Bean Chilli',
        assumedAmount: '235g ladle portion',
        weightGrams: 235,
        caloriesKcal: 278,
        sugarGrams: 4.6,
        saltGrams: 0.88,
        proteinGrams: 40.8,
        carbsGrams: 18.4,
        fatGrams: 4.2,
        satFatGrams: 1.0,
        fibreGrams: 6.6,
        assumptionNote: 'Simmered in crushed tomatoes, cumin, smoked paprika, and black beans',
      },
      {
        id: 'ing_hm_trk_rice',
        name: 'Steamed Fluffy Basmati Rice',
        assumedAmount: '190g cooked rice',
        weightGrams: 190,
        caloriesKcal: 236,
        sugarGrams: 0.2,
        saltGrams: 0.06,
        proteinGrams: 5.2,
        carbsGrams: 51.8,
        fatGrams: 0.6,
        satFatGrams: 0.1,
        fibreGrams: 1.4,
        assumptionNote: 'Clean post-training glycogen replenishment',
      },
      {
        id: 'ing_hm_trk_avocado',
        name: 'Sliced Fresh Avocado, Coriander & Lime',
        assumedAmount: '60g garnish',
        weightGrams: 60,
        caloriesKcal: 108,
        sugarGrams: 0.5,
        saltGrams: 0.04,
        proteinGrams: 1.2,
        carbsGrams: 1.4,
        fatGrams: 10.2,
        satFatGrams: 1.5,
        fibreGrams: 3.8,
        assumptionNote: 'Healthy monounsaturated fats for fat-soluble vitamin absorption',
      },
    ],
    totals: {
      caloriesKcal: 622,
      sugarGrams: 5.3,
      saltGrams: 0.98,
      proteinGrams: 47.2,
      carbsGrams: 71.6,
      fatGrams: 15.0,
      satFatGrams: 2.6,
      fibreGrams: 11.8,
    },
    coachingAssessment:
      'High-performance athletic main meal (622 kcal, 47.2g protein, 71.6g carbs, 11.8g fibre, low 0.98g salt). Combines ultra-lean poultry protein, legume fibre, and fast-digesting basmati carbs.',
    suggestedSwapOrTweak:
      'Spot-on post-workout recovery meal — hits protein, fibre, and potassium simultaneously.',
    userCorrected: false,
    isSnack: false,
  },
];

// Days (0 = Today down to 27 = 27 days ago) where ONE of the 2 daily main meals randomly features
// one of the 3 classic example meals (Pizza, Bolognese, Carbonara) alongside the varied healthy diet.
const CLASSIC_EXAMPLE_MEAL_DAYS = new Set<number>([1, 4, 7, 11, 14, 18, 22, 26]);

/**
 * Generates 28 days of realistic registered-user test data (Today through 27 days ago):
 * - 1 Healthy AI-assumed Breakfast per day
 * - 2 Main Meals per day (Lunch & Dinner) featuring a varied healthy diet with real photographs,
 *   while keeping the 3 original example meals randomly on selected days across the 28-day window
 * - 2 Snacks per day (with real snack photographs)
 * - 2 Boiled Eggs randomly added every 2–4 days (with real boiled eggs photograph)
 */
export function buildRegistered28DayTestMeals(): RecordedAiMealEntry[] {
  const entries: RecordedAiMealEntry[] = [];
  const nowMs = Date.now();

  for (let dayAge = 0; dayAge < 28; dayAge++) {
    const daysOffset = -dayAge;
    const dateIso = getIsoDateOffsetLocal(daysOffset);
    const h1 = deterministicHash(dayAge * 31 + 7);
    const h2 = deterministicHash(dayAge * 53 + 19);
    const h3 = deterministicHash(dayAge * 79 + 41);

    // 1. Breakfast (AI assumed standard healthy breakfast)
    const breakfastIdx = (dayAge + (h1 % 2)) % HEALTHY_BREAKFAST_TEMPLATES.length;
    const breakfastTime = BREAKFAST_TIMES[h1 % BREAKFAST_TIMES.length];
    entries.push(
      cloneTemplateWithEntryFields(HEALTHY_BREAKFAST_TEMPLATES[breakfastIdx], {
        id: `seed28_v3_d${dayAge}_breakfast`,
        dateIso,
        timeLabel: breakfastTime,
        mealSlot: 'Breakfast',
        createdAtMs: nowMs - dayAge * 86400000 - 12 * 3600000,
      })
    );

    // 2. Snack #1 (Mid-Morning Snack)
    const snack1Idx = h2 % DAILY_SNACK_TEMPLATES.length;
    const snack1Time = MORNING_SNACK_TIMES[h2 % MORNING_SNACK_TIMES.length];
    entries.push(
      cloneTemplateWithEntryFields(DAILY_SNACK_TEMPLATES[snack1Idx], {
        id: `seed28_v3_d${dayAge}_snack1`,
        dateIso,
        timeLabel: snack1Time,
        mealSlot: 'Snack',
        createdAtMs: nowMs - dayAge * 86400000 - 9 * 3600000,
      })
    );

    // Select 2 distinct healthy main meals for this day
    const healthyPrimaryIdx = (dayAge * 2 + (h1 % 3)) % HEALTHY_MAIN_MEAL_TEMPLATES.length;
    const healthySecondaryIdx =
      (healthyPrimaryIdx + 1 + (h2 % (HEALTHY_MAIN_MEAL_TEMPLATES.length - 1))) %
      HEALTHY_MAIN_MEAL_TEMPLATES.length;

    // On selected random days (~8 of the 28 days), keep one of the classic example meals (Bolognese, Carbonara — never Pepperoni Pizza)
    const includeClassicExampleToday = CLASSIC_EXAMPLE_MEAL_DAYS.has(dayAge);
    const classicExampleIdx =
      dayAge === 1 ? 0 : dayAge === 4 ? 1 : (dayAge + h3) % THREE_EXAMPLE_MAIN_MEALS.length;
    const placeClassicAtDinner = h2 % 3 !== 0;

    const lunchTemplate =
      includeClassicExampleToday && !placeClassicAtDinner
        ? THREE_EXAMPLE_MAIN_MEALS[classicExampleIdx]
        : HEALTHY_MAIN_MEAL_TEMPLATES[healthyPrimaryIdx];

    const dinnerTemplate =
      includeClassicExampleToday && placeClassicAtDinner
        ? THREE_EXAMPLE_MAIN_MEALS[classicExampleIdx]
        : HEALTHY_MAIN_MEAL_TEMPLATES[healthySecondaryIdx];

    // 3. Lunch (Varied healthy main meal, or occasional classic example meal)
    const lunchTime = LUNCH_TIMES[h1 % LUNCH_TIMES.length];
    entries.push(
      cloneTemplateWithEntryFields(lunchTemplate, {
        id: `seed28_v3_d${dayAge}_lunch`,
        dateIso,
        timeLabel: lunchTime,
        mealSlot: 'Lunch',
        createdAtMs: nowMs - dayAge * 86400000 - 7 * 3600000,
      })
    );

    // 4. Optional 2 Boiled Eggs every 2–4 days
    if (BOILED_EGG_DAY_AGES.has(dayAge)) {
      const eggsTime = BOILED_EGGS_TIMES[h3 % BOILED_EGGS_TIMES.length];
      entries.push(
        cloneTemplateWithEntryFields(TWO_BOILED_EGGS_TEMPLATE, {
          id: `seed28_v3_d${dayAge}_boiled_eggs`,
          dateIso,
          timeLabel: eggsTime,
          mealSlot: 'Snack',
          createdAtMs: nowMs - dayAge * 86400000 - 5.5 * 3600000,
        })
      );
    }

    // 5. Snack #2 (Afternoon Snack — distinct from Snack #1)
    const snack2Idx = (snack1Idx + 1 + (h3 % 2)) % DAILY_SNACK_TEMPLATES.length;
    const snack2Time = AFTERNOON_SNACK_TIMES[h3 % AFTERNOON_SNACK_TIMES.length];
    entries.push(
      cloneTemplateWithEntryFields(DAILY_SNACK_TEMPLATES[snack2Idx], {
        id: `seed28_v3_d${dayAge}_snack2`,
        dateIso,
        timeLabel: snack2Time,
        mealSlot: 'Snack',
        createdAtMs: nowMs - dayAge * 86400000 - 4 * 3600000,
      })
    );

    // 6. Dinner (Varied healthy main meal, or occasional classic example meal)
    const dinnerTime = DINNER_TIMES[h2 % DINNER_TIMES.length];
    entries.push(
      cloneTemplateWithEntryFields(dinnerTemplate, {
        id: `seed28_v3_d${dayAge}_dinner`,
        dateIso,
        timeLabel: dinnerTime,
        mealSlot: 'Dinner',
        createdAtMs: nowMs - dayAge * 86400000 - 1 * 3600000,
      })
    );
  }

  return entries;
}
