import React, { useEffect, useRef, useState } from 'react';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';
import {
  Camera,
  Check,
  Edit3,
  Flame,
  Info,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  MealScheduleEntry,
  MealSlotType,
  MemberProfile,
  TeamSquadName,
} from '../types';
import {
  AssumedMealIngredient,
  MealNutritionTotals,
} from './MealPhotoAiTracker';
import { auth, loadLocalEmailAccounts, UserAccessTier } from '../firebase';
import { getClientQuotaUserKey } from '../utils/fairUsageClient';
import { evaluateUserFitnessTracker2Access } from '../utils/fitnessTracker2Access';

interface MealPhotoAiDetailModalProps {
  meal: MealScheduleEntry | null;
  isOpen: boolean;
  onClose: () => void;
  onSaveUpdatedMeal: (
    mealId: string,
    updatedEntry: Omit<MealScheduleEntry, 'id' | 'createdAt'> & { id?: string }
  ) => Promise<void> | void;
  currentUserId?: string;
  currentUserName?: string;
  currentUserAccessTier?: UserAccessTier;
  currentTeamName?: TeamSquadName;
  members?: MemberProfile[];
  dailyTargets?: {
    caloriesKcal: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    sugarMaxGrams?: number;
    saltMaxGrams?: number;
    fibreMinGrams?: number;
    caloriesAssumed?: boolean;
  };
}

function escapeSvgXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function createSampleMealSvgDataUrl(
  title: string,
  subtitle: string,
  bgStart: string,
  bgEnd: string,
  accentColor: string
): string {
  const safeTitle = escapeSvgXml(title.slice(0, 42));
  const safeSubtitle = escapeSvgXml(subtitle.slice(0, 48));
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
    <line x1="0" y1="84" x2="640" y2="84" stroke="#ffffff" stroke-opacity="0.05" stroke-width="1" />
    <line x1="0" y1="336" x2="640" y2="336" stroke="#ffffff" stroke-opacity="0.05" stroke-width="1" />
    <circle cx="320" cy="212" r="142" fill="#0f172a" fill-opacity="0.45" />
    <circle cx="320" cy="206" r="136" fill="url(#plateGlow)" stroke="#e2e8f0" stroke-width="6" />
    <circle cx="320" cy="206" r="108" fill="none" stroke="#cbd5e1" stroke-width="1.5" stroke-dasharray="4 4" />
    <ellipse cx="268" cy="228" rx="56" ry="44" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2" />
    <rect x="278" y="132" width="116" height="64" rx="22" transform="rotate(14 336 164)" fill="${accentColor}" stroke="#7f1d1d" stroke-opacity="0.35" stroke-width="2" />
    <circle cx="372" cy="238" r="22" fill="#15803d" />
    <circle cx="352" cy="252" r="18" fill="#16a34a" />
    <circle cx="390" cy="254" r="16" fill="#22c55e" />
    <rect x="70" y="20" width="500" height="36" rx="18" fill="#0f172a" fill-opacity="0.76" />
    <text x="320" y="43" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="15" font-weight="700">${safeTitle}</text>
    <text x="320" y="392" text-anchor="middle" fill="#e2e8f0" font-family="monospace" font-size="12" font-weight="600">${safeSubtitle}</text>
  </svg>`;
  if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
    try {
      return `data:image/svg+xml;base64,${window.btoa(unescape(encodeURIComponent(svg)))}`;
    } catch {
      // fall through
    }
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface SamplePresetPlate {
  id: string;
  label: string;
  mealSlot: MealSlotType;
  userHint: string;
  photoDataUrl: string;
  estimatedPortionGrams: number;
  aiConfidencePercent: number;
  assumptionSummary: string;
  keyAssumptionsList: string[];
  ingredients: AssumedMealIngredient[];
  coachingAssessment: string;
  suggestedSwapOrTweak: string;
}

const MODAL_SAMPLE_PRESET_MEALS: SamplePresetPlate[] = [
  {
    id: 'stone_baked_pepperoni_pizza',
    label: 'Stone-Baked Pepperoni & Mozzarella Pizza',
    mealSlot: 'Dinner',
    userHint:
      '12-inch stone-baked pizza with tomato marinara, mozzarella cheese and spicy pepperoni',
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
    coachingAssessment:
      'Substantial single meal (1,430 kcal, 73.6g fat, 31.7g sat fat, 4.75g salt) that crosses the single-meal calorie alert. Delivers 67.9g protein but accounts for nearly 80% of daily recommended sodium.',
    suggestedSwapOrTweak:
      'Share half the pizza (4 slices = ~715 kcal) and pair with a fresh rocket salad or grilled chicken breast strips to cut saturated fat and salt in half.',
  },
  {
    id: 'spaghetti_bolognese',
    label: 'Slow-Cooked Beef Bolognese with Rigatoni & Parmesan',
    mealSlot: 'Dinner',
    userHint:
      'Classic Italian beef Bolognese ragu served over al dente rigatoni pasta with freshly grated Parmesan cheese',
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
    coachingAssessment:
      'Balanced, high-protein Italian dinner (53.3g protein, 76.3g carbs) ideal for glycogen replenishment and recovery after an evening Hyrox or lifting session.',
    suggestedSwapOrTweak:
      'Opt for 5% fat beef mince or weigh pasta dry (75g) to trim ~140 kcal while keeping over 50g protein.',
  },
  {
    id: 'spaghetti_carbonara',
    label: 'Authentic Spaghetti alla Carbonara with Crispy Guanciale',
    mealSlot: 'Dinner',
    userHint:
      'Traditional Roman spaghetti alla carbonara with crispy guanciale, creamy egg yolks, Pecorino Romano and cracked black pepper',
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
    coachingAssessment:
      'Traditional high-energy Roman plate (945 kcal, 43.8g protein, 56.1g fat) crossing the 900 kcal threshold due to rich guanciale fats and pecorino cheese. Very low in sugars (1.6g).',
    suggestedSwapOrTweak:
      'Reduce the guanciale portion to 45g or dab off excess rendered fat with kitchen towel to save ~160 kcal and ~0.6g salt without sacrificing authentic flavour.',
  },
];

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

  if (grams > 21 || per100g > 17.5) {
    return { level: 'High', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' };
  }
  if (per100g <= 3) {
    return { level: 'Low', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }
  return { level: 'Medium', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' };
}

function buildIngredientsFromMealEntry(meal: MealScheduleEntry): {
  ingredients: AssumedMealIngredient[];
  estimatedPortionGrams: number;
  assumptionSummary: string;
  keyAssumptionsList: string[];
  coachingAssessment: string;
  suggestedSwapOrTweak: string;
} {
  const totalKcal = Math.max(50, meal.caloriesKcal || 520);
  const totalProt = Math.max(0, meal.proteinGrams || 38);
  const totalCarbs = Math.max(0, meal.carbsGrams || 48);
  const totalFat = Math.max(0, meal.fatGrams || 16);
  const totalFibre = Math.max(0, meal.fibreGrams || 6);
  const totalSugar =
    typeof meal.sugarGrams === 'number'
      ? meal.sugarGrams
      : Number(Math.max(2, Math.round(totalCarbs * 0.16)).toFixed(1));
  const totalSalt =
    typeof meal.saltGrams === 'number'
      ? meal.saltGrams
      : Math.max(0.4, Number((totalKcal / 450).toFixed(2)));
  const totalSatFat = Number((totalFat * 0.28).toFixed(1));

  // Parse comma/plus/bullet-separated components from itemsSummary or scheduleTitle
  const rawSummary = (meal.itemsSummary || meal.scheduleTitle || 'Balanced Meal Plate')
    .replace(/^AI Analysis:\s*/i, '')
    .split('—')[0]
    .trim();

  const parts = rawSummary
    .split(/[,+·•]|\band\b|\bwith\b/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)
    .slice(0, 4);

  const labels =
    parts.length >= 2
      ? parts
      : [
          `${meal.scheduleTitle || 'Primary Protein & Base'} (Main Portion)`,
          'Carbohydrate / Grain / Side Portion',
          'Vegetables, Greens & Cooking Dressing',
        ];

  const count = labels.length;
  const weights =
    count === 2
      ? [0.62, 0.38]
      : count === 3
        ? [0.5, 0.32, 0.18]
        : [0.44, 0.28, 0.16, 0.12];

  const basePortionGrams = Math.max(
    260,
    Math.round((totalProt + totalCarbs + totalFat) * 3.2)
  );

  const built: AssumedMealIngredient[] = labels.map((label, idx) => {
    const share = weights[idx] ?? 1 / count;
    const isLast = idx === count - 1;
    const weightGrams = Math.max(25, Math.round(basePortionGrams * share));
    return {
      id: `ft2_ing_${meal.id}_${idx}`,
      name: label.charAt(0).toUpperCase() + label.slice(1),
      assumedAmount: `${weightGrams}g portion`,
      weightGrams,
      caloriesKcal: isLast ? 0 : Math.round(totalKcal * share),
      sugarGrams: isLast ? 0 : Number((totalSugar * share).toFixed(1)),
      saltGrams: isLast ? 0 : Number((totalSalt * share).toFixed(2)),
      proteinGrams: isLast ? 0 : Number((totalProt * share).toFixed(1)),
      carbsGrams: isLast ? 0 : Number((totalCarbs * share).toFixed(1)),
      fatGrams: isLast ? 0 : Number((totalFat * share).toFixed(1)),
      satFatGrams: isLast ? 0 : Number((totalSatFat * share).toFixed(1)),
      fibreGrams: isLast ? 0 : Number((totalFibre * share).toFixed(1)),
      assumptionNote:
        idx === 0
          ? 'Primary protein & calorie driver'
          : idx === 1
            ? 'Secondary carbohydrate / energy source'
            : 'Accompanying side / dressing assumption',
    };
  });

  // Balance final ingredient so sum equals exact meal totals
  if (built.length > 0) {
    const lastIdx = built.length - 1;
    const partial = sumIngredients(built.slice(0, lastIdx));
    built[lastIdx] = {
      ...built[lastIdx],
      caloriesKcal: Math.max(0, totalKcal - partial.caloriesKcal),
      sugarGrams: Math.max(0, Number((totalSugar - partial.sugarGrams).toFixed(1))),
      saltGrams: Math.max(0, Number((totalSalt - partial.saltGrams).toFixed(2))),
      proteinGrams: Math.max(0, Number((totalProt - partial.proteinGrams).toFixed(1))),
      carbsGrams: Math.max(0, Number((totalCarbs - partial.carbsGrams).toFixed(1))),
      fatGrams: Math.max(0, Number((totalFat - partial.fatGrams).toFixed(1))),
      satFatGrams: Math.max(0, Number((totalSatFat - partial.satFatGrams).toFixed(1))),
      fibreGrams: Math.max(0, Number((totalFibre - partial.fibreGrams).toFixed(1))),
    };
  }

  return {
    ingredients: built,
    estimatedPortionGrams: built.reduce((s, i) => s + i.weightGrams, 0),
    assumptionSummary: `AI breakdown for "${meal.scheduleTitle}" (${meal.mealSlot} on ${formatDateDdMmYyyy(meal.dateIso)}): ${meal.itemsSummary || 'Estimated portion weights, macronutrients, sugar, and salt from your recorded meal entry.'}`,
    keyAssumptionsList: [
      `Total recorded energy: ${totalKcal} kcal across ~${basePortionGrams}g total plate weight`,
      `Protein bolus: ${totalProt}g protein · ${totalCarbs}g carbs · ${totalFat}g fat`,
      `Estimated ${totalSugar}g total sugars and ${totalSalt}g salt (editable below)`,
    ],
    coachingAssessment: `This ${meal.mealSlot.toLowerCase()} provides ${totalProt}g protein and ${totalKcal} kcal. You can adjust any individual ingredient weight, calorie, sugar, salt, or macro figure below and save your updated meal record.`,
    suggestedSwapOrTweak:
      'Click any ingredient weight or macro value in the table above to refine the AI assumptions, or upload/snap a new plate photo on the left.',
  };
}

export const MealPhotoAiDetailModal: React.FC<MealPhotoAiDetailModalProps> = ({
  meal,
  isOpen,
  onClose,
  onSaveUpdatedMeal,
  currentUserId = 'client_personal_log',
  currentUserName = 'Club Member',
  currentUserAccessTier,
  currentTeamName = 'Fat-Loss & Macro Titans',
  members = [],
  dailyTargets = {
    caloriesKcal: 2300,
    proteinGrams: 175,
    carbsGrams: 225,
    fatGrams: 72,
    sugarMaxGrams: 45,
    saltMaxGrams: 6.0,
    fibreMinGrams: 28,
  },
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);

  const [selectedDateIso, setSelectedDateIso] = useState<string>('');
  const [selectedTimeLabel, setSelectedTimeLabel] = useState<string>('12:30');
  const [selectedMealSlot, setSelectedMealSlot] = useState<MealSlotType>('Lunch');
  const [mealTitle, setMealTitle] = useState<string>('');
  const [userContextHint, setUserContextHint] = useState<string>('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoMimeType, setPhotoMimeType] = useState<string>('image/jpeg');
  const [uploadedFileLabel, setUploadedFileLabel] = useState<string>('Recorded Meal Plate');
  const [estimatedPortionGrams, setEstimatedPortionGrams] = useState<number>(420);
  const [aiConfidencePercent, setAiConfidencePercent] = useState<number>(91);
  const [assumptionSummary, setAssumptionSummary] = useState<string>('');
  const [keyAssumptionsList, setKeyAssumptionsList] = useState<string[]>([]);
  const [ingredients, setIngredients] = useState<AssumedMealIngredient[]>([]);
  const [totals, setTotals] = useState<MealNutritionTotals>({
    caloriesKcal: 520,
    sugarGrams: 8.5,
    saltGrams: 1.4,
    proteinGrams: 42,
    carbsGrams: 48,
    fatGrams: 16,
    satFatGrams: 4.5,
    fibreGrams: 6,
  });
  const [coachingAssessment, setCoachingAssessment] = useState<string>('');
  const [suggestedSwapOrTweak, setSuggestedSwapOrTweak] = useState<string>('');
  const [userCorrected, setUserCorrected] = useState<boolean>(false);
  const [manualMacroOverride, setManualMacroOverride] = useState<boolean>(false);
  const [userCorrectionNote, setUserCorrectionNote] = useState<string>('');

  // Add Missing Ingredient state
  const [newIngName, setNewIngName] = useState<string>('');
  const [newIngWeightG, setNewIngWeightG] = useState<string>('50');
  const [newIngKcal, setNewIngKcal] = useState<string>('85');
  const [newIngSugarG, setNewIngSugarG] = useState<string>('1.0');
  const [newIngSaltG, setNewIngSaltG] = useState<string>('0.3');
  const [newIngProteinG, setNewIngProteinG] = useState<string>('6.0');

  // Sharing state
  const [shareWithSquadTeam, setShareWithSquadTeam] = useState<boolean>(true);
  const [selectedNetworkMemberIds, setSelectedNetworkMemberIds] = useState<string[]>([]);

  // AI loading & camera states
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState<boolean>(false);
  const [isRecalculatingWithAi, setIsRecalculatingWithAi] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [isRequestingCamera, setIsRequestingCamera] = useState<boolean>(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [modalNotice, setModalNotice] = useState<string | null>(null);

  const stopLiveCameraStream = () => {
    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((t) => t.stop());
      activeStreamRef.current = null;
    }
    setIsCameraOpen(false);
    setIsRequestingCamera(false);
  };

  useEffect(() => {
    return () => {
      stopLiveCameraStream();
    };
  }, []);

  // Populate state whenever a meal is opened
  useEffect(() => {
    if (!meal || !isOpen) return;
    stopLiveCameraStream();
    setSelectedDateIso(meal.dateIso || new Date().toISOString().slice(0, 10));
    setSelectedTimeLabel('12:30');
    setSelectedMealSlot(meal.mealSlot || 'Lunch');
    setMealTitle(meal.scheduleTitle || 'Recorded Meal');
    setUserContextHint(meal.itemsSummary || '');
    setShareWithSquadTeam(Boolean(meal.sharedWithTeam ?? true));
    setSelectedNetworkMemberIds(meal.sharedWithMemberIds || []);
    setManualMacroOverride(false);
    setUserCorrected(false);
    setUserCorrectionNote('');
    setModalNotice(null);

    const fallbackSvg = createSampleMealSvgDataUrl(
      meal.scheduleTitle || 'Recorded Meal Plate',
      `${meal.mealSlot.toUpperCase()} · ${meal.caloriesKcal} KCAL · ${meal.proteinGrams}G PROTEIN`,
      '#0f172a',
      '#1e293b',
      '#10b981'
    );
    setPhotoDataUrl(meal.photoDataUrl || fallbackSvg);
    setUploadedFileLabel(
      meal.photoDataUrl ? 'Uploaded Meal Photo' : 'AI Plate Visualisation · Click Upload to Replace'
    );

    const parsed = buildIngredientsFromMealEntry(meal);
    setIngredients(parsed.ingredients);
    setEstimatedPortionGrams(parsed.estimatedPortionGrams);
    setAssumptionSummary(parsed.assumptionSummary);
    setKeyAssumptionsList(parsed.keyAssumptionsList);
    setCoachingAssessment(parsed.coachingAssessment);
    setSuggestedSwapOrTweak(parsed.suggestedSwapOrTweak);
    setTotals(sumIngredients(parsed.ingredients));
  }, [meal, isOpen]);

  // Recalculate totals when ingredients change (unless manualMacroOverride is locked on)
  useEffect(() => {
    if (!manualMacroOverride && ingredients.length > 0) {
      setTotals(sumIngredients(ingredients));
      const totalWt = ingredients.reduce((s, i) => s + (Number(i.weightGrams) || 0), 0);
      if (totalWt > 0) {
        setEstimatedPortionGrams(Math.round(totalWt));
      }
    }
  }, [ingredients, manualMacroOverride]);

  if (!isOpen || !meal) return null;

  const sugarMax = dailyTargets.sugarMaxGrams ?? 45;
  const saltMax = dailyTargets.saltMaxGrams ?? 6.0;
  const sugarTraffic = getUkTrafficLight('sugar', totals.sugarGrams, estimatedPortionGrams);
  const saltTraffic = getUkTrafficLight('salt', totals.saltGrams, estimatedPortionGrams);
  const fatTraffic = getUkTrafficLight('fat', totals.fatGrams, estimatedPortionGrams);
  const satFatTraffic = getUkTrafficLight('satFat', totals.satFatGrams, estimatedPortionGrams);

  const networkPeers = members.filter((m) => m.uid !== currentUserId);

  const toggleSelectNetworkMember = (uid: string) => {
    setSelectedNetworkMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSelectSamplePreset = (preset: SamplePresetPlate) => {
    setSelectedMealSlot(preset.mealSlot);
    setMealTitle(preset.label);
    setUserContextHint(preset.userHint);
    setPhotoDataUrl(preset.photoDataUrl);
    setUploadedFileLabel(`Sample Plate: ${preset.label}`);
    setEstimatedPortionGrams(preset.estimatedPortionGrams);
    setAiConfidencePercent(preset.aiConfidencePercent);
    setAssumptionSummary(preset.assumptionSummary);
    setKeyAssumptionsList(preset.keyAssumptionsList);
    setIngredients(preset.ingredients.map((i) => ({ ...i })));
    setCoachingAssessment(preset.coachingAssessment);
    setSuggestedSwapOrTweak(preset.suggestedSwapOrTweak);
    setManualMacroOverride(false);
    setUserCorrected(true);
    setModalNotice(`Loaded sample plate "${preset.label}" — review or tweak ingredients and click Save.`);
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) {
        setPhotoDataUrl(dataUrl);
        setPhotoMimeType(file.type || 'image/jpeg');
        setUploadedFileLabel(file.name || 'Uploaded Meal Image');
        setUserCorrected(true);
        void handleAnalyzeWithAi(dataUrl, file.type || 'image/jpeg', userContextHint);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleOpenLiveCamera = async (facing: 'environment' | 'user' = 'environment') => {
    setCameraFacingMode(facing);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      fileInputRef.current?.click();
      return;
    }
    try {
      setIsRequestingCamera(true);
      if (activeStreamRef.current) {
        activeStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing } },
        audio: false,
      });
      activeStreamRef.current = stream;
      setIsCameraOpen(true);
      setIsRequestingCamera(false);
      window.setTimeout(() => {
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          void liveVideoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setIsRequestingCamera(false);
      setIsCameraOpen(false);
      fileInputRef.current?.click();
    }
  };

  const handleCaptureFrameFromLiveCamera = () => {
    const video = liveVideoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const capturedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
    stopLiveCameraStream();
    setPhotoDataUrl(capturedDataUrl);
    setPhotoMimeType('image/jpeg');
    setUploadedFileLabel(`Camera Capture (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`);
    setUserCorrected(true);
    void handleAnalyzeWithAi(capturedDataUrl, 'image/jpeg', userContextHint);
  };

  const handleAnalyzeWithAi = async (
    overridePhotoUrl?: string,
    overrideMime?: string,
    overrideHint?: string
  ) => {
    setIsAnalyzingPhoto(true);
    setModalNotice(null);
    const activePhoto = overridePhotoUrl ?? photoDataUrl;
    const activeMime = overrideMime ?? photoMimeType;
    const rawHint = (overrideHint ?? userContextHint) || '';
    const activeHint =
      rawHint ||
      (mealTitle &&
      !mealTitle.toLowerCase().includes('recognis') &&
      !mealTitle.toLowerCase().includes('new meal') &&
      !mealTitle.toLowerCase().includes('photo')
        ? mealTitle
        : '');

    try {
      const base64Image =
        activePhoto && activePhoto.startsWith('data:image/') && !activePhoto.startsWith('data:image/svg')
          ? activePhoto.split(',')[1] || ''
          : '';

      const email = auth?.currentUser?.email || undefined;
      const uid = currentUserId || auth?.currentUser?.uid;
      const quotaUserKey = getClientQuotaUserKey(uid, email);
      const resolvedTier: UserAccessTier = (() => {
        if (currentUserAccessTier) return currentUserAccessTier;
        const accounts = loadLocalEmailAccounts();
        const match = accounts.find(
          (a) =>
            (uid && a.uid === uid) ||
            (email && a.email.toLowerCase() === email.toLowerCase())
        );
        return match?.accessTier || 'free';
      })();
      const modalAccessEval = evaluateUserFitnessTracker2Access({
        uid,
        email,
        accessTier: resolvedTier,
        cookieRecognisedEmail: email,
      });
      const isPrivilegedTier =
        resolvedTier === 'paid' ||
        resolvedTier === 'paying_user' ||
        resolvedTier === 'admin' ||
        resolvedTier === 'developer';
      const isRegisteredModalUser = Boolean(auth?.currentUser || email);
      const effectiveQuotaTier = isPrivilegedTier
        ? 'unlimited'
        : isRegisteredModalUser && modalAccessEval.reason === 'free_14_day_trial_active'
          ? 'free_14_day_trial'
          : 'unregistered_visitor';

      const response = await fetch('/api/meals/analyze-photo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-jsc-user-key': quotaUserKey,
          'x-jsc-user-tier': effectiveQuotaTier,
        },
        body: JSON.stringify({
          imageBase64: base64Image || undefined,
          mimeType: activeMime,
          mealSlot: selectedMealSlot,
          userContextHint: activeHint,
          userContextNote: activeHint,
          quotaUserKey,
          userTier: effectiveQuotaTier,
        }),
      });

      const parsedResponse = await response.json().catch(() => ({}));
      if (response.status === 429 && parsedResponse?.errorCode === 'FAIR_USAGE_LIMIT_REACHED') {
        setModalNotice(
          parsedResponse?.error ||
            'You have used your complimentary visitor previews. Register to unlock unlimited AI Meal Scanner access during your 7-Day Free Access period.'
        );
        setIsAnalyzingPhoto(false);
        return;
      }

      if (!response.ok && base64Image) {
        setModalNotice(
          parsedResponse?.error || `Live Gemini AI analysis failed (HTTP ${response.status}).`
        );
        setIsAnalyzingPhoto(false);
        return;
      }

      if (response.ok) {
        const data = parsedResponse;
        if (data && data.mealTitle) {
          setMealTitle(
            String(data.mealTitle)
              .replace(/\s*\([^)]*analysis[^)]*\)/gi, '')
              .replace(/\s*\([^)]*plate[^)]*\)/gi, '')
              .replace(/\s*\([^)]*dish[^)]*\)/gi, '')
              .trim()
          );
          if (typeof data.estimatedPortionGrams === 'number') {
            setEstimatedPortionGrams(data.estimatedPortionGrams);
          }
          if (typeof data.aiConfidencePercent === 'number') {
            setAiConfidencePercent(data.aiConfidencePercent);
          }
          if (data.assumptionSummary) {
            setAssumptionSummary(String(data.assumptionSummary));
          }
          if (Array.isArray(data.keyAssumptionsList)) {
            setKeyAssumptionsList(data.keyAssumptionsList.map(String));
          }
          if (Array.isArray(data.ingredients) && data.ingredients.length > 0) {
            const mappedIngs: AssumedMealIngredient[] = data.ingredients.map(
              (raw: Record<string, unknown>, idx: number) => ({
                id: `ai_ing_${Date.now()}_${idx}`,
                name: String(raw.name || `Ingredient ${idx + 1}`),
                assumedAmount: String(raw.assumedAmount || `${raw.weightGrams || 100}g`),
                weightGrams: Number(raw.weightGrams) || 100,
                caloriesKcal: Math.round(Number(raw.caloriesKcal) || 120),
                sugarGrams: Number(Number(raw.sugarGrams || 0).toFixed(1)),
                saltGrams: Number(Number(raw.saltGrams || 0).toFixed(2)),
                proteinGrams: Number(Number(raw.proteinGrams || 0).toFixed(1)),
                carbsGrams: Number(Number(raw.carbsGrams || 0).toFixed(1)),
                fatGrams: Number(Number(raw.fatGrams || 0).toFixed(1)),
                satFatGrams: Number(Number(raw.satFatGrams || 0).toFixed(1)),
                fibreGrams: Number(Number(raw.fibreGrams || 0).toFixed(1)),
                assumptionNote: String(raw.assumptionNote || 'AI visual estimate'),
              })
            );
            setIngredients(mappedIngs);
            setManualMacroOverride(false);
          }
          if (data.coachingAssessment) {
            setCoachingAssessment(String(data.coachingAssessment));
          }
          if (data.suggestedSwapOrTweak) {
            setSuggestedSwapOrTweak(String(data.suggestedSwapOrTweak));
          }
          setUserCorrected(true);
          setModalNotice('Gemini AI plate analysis complete — review or edit any values below and click Save.');
          setIsAnalyzingPhoto(false);
          return;
        }
      }
    } catch {
      // Fallback to local smart recalculation below
    }

    // Fallback smart update from context hint
    if (activeHint.trim().length > 0) {
      setAssumptionSummary(
        `Updated AI nutritional assumptions incorporating your note: "${activeHint.trim()}".`
      );
      setUserCorrected(true);
      setModalNotice('Updated AI assumptions from your plate photo & context note.');
    }
    setIsAnalyzingPhoto(false);
  };

  const handleScaleEntireMealPortion = (scaleFactor: number) => {
    setIngredients((prev) =>
      prev.map((ing) => ({
        ...ing,
        weightGrams: Math.max(1, Math.round(ing.weightGrams * scaleFactor)),
        caloriesKcal: Math.max(0, Math.round(ing.caloriesKcal * scaleFactor)),
        sugarGrams: Number((ing.sugarGrams * scaleFactor).toFixed(1)),
        saltGrams: Number((ing.saltGrams * scaleFactor).toFixed(2)),
        proteinGrams: Number((ing.proteinGrams * scaleFactor).toFixed(1)),
        carbsGrams: Number((ing.carbsGrams * scaleFactor).toFixed(1)),
        fatGrams: Number((ing.fatGrams * scaleFactor).toFixed(1)),
        satFatGrams: Number((ing.satFatGrams * scaleFactor).toFixed(1)),
        fibreGrams: Number((ing.fibreGrams * scaleFactor).toFixed(1)),
        userEdited: true,
      }))
    );
    setManualMacroOverride(false);
    setUserCorrected(true);
  };

  const handleUpdateIngredientField = (
    id: string,
    field:
      | 'name'
      | 'weightGrams'
      | 'caloriesKcal'
      | 'sugarGrams'
      | 'saltGrams'
      | 'proteinGrams',
    rawValue: string
  ) => {
    setIngredients((prev) =>
      prev.map((ing) => {
        if (ing.id !== id) return ing;
        if (field === 'name') {
          return { ...ing, name: rawValue, userEdited: true };
        }
        const numVal = Math.max(0, parseFloat(rawValue || '0') || 0);
        if (field === 'weightGrams') {
          const oldWeight = Math.max(1, ing.weightGrams || 100);
          const ratio = numVal / oldWeight;
          return {
            ...ing,
            weightGrams: Math.round(numVal),
            assumedAmount: `${Math.round(numVal)}g (User adjusted)`,
            caloriesKcal: Math.round(ing.caloriesKcal * ratio),
            sugarGrams: Number((ing.sugarGrams * ratio).toFixed(1)),
            saltGrams: Number((ing.saltGrams * ratio).toFixed(2)),
            proteinGrams: Number((ing.proteinGrams * ratio).toFixed(1)),
            carbsGrams: Number((ing.carbsGrams * ratio).toFixed(1)),
            fatGrams: Number((ing.fatGrams * ratio).toFixed(1)),
            satFatGrams: Number((ing.satFatGrams * ratio).toFixed(1)),
            fibreGrams: Number((ing.fibreGrams * ratio).toFixed(1)),
            userEdited: true,
          };
        }
        return {
          ...ing,
          [field]:
            field === 'caloriesKcal'
              ? Math.round(numVal)
              : field === 'saltGrams'
                ? Number(numVal.toFixed(2))
                : Number(numVal.toFixed(1)),
          userEdited: true,
        };
      })
    );
    setManualMacroOverride(false);
    setUserCorrected(true);
  };

  const handleRemoveIngredient = (id: string) => {
    setIngredients((prev) => prev.filter((i) => i.id !== id));
    setManualMacroOverride(false);
    setUserCorrected(true);
  };

  const handleAddMissingIngredient = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newIngName.trim();
    if (!cleanName) return;
    const wt = Math.max(1, parseInt(newIngWeightG || '50', 10));
    const kcal = Math.max(0, parseInt(newIngKcal || '80', 10));
    const sug = Math.max(0, parseFloat(newIngSugarG || '0'));
    const salt = Math.max(0, parseFloat(newIngSaltG || '0'));
    const prot = Math.max(0, parseFloat(newIngProteinG || '0'));
    const remainingKcalAfterProt = Math.max(0, kcal - prot * 4);
    const estCarbs = Number(Math.max(sug, (remainingKcalAfterProt * 0.55) / 4).toFixed(1));
    const estFat = Number(Math.max(0, (remainingKcalAfterProt * 0.45) / 9).toFixed(1));

    const newItem: AssumedMealIngredient = {
      id: `custom_ing_${Date.now()}`,
      name: cleanName,
      assumedAmount: `${wt}g (Added by user)`,
      weightGrams: wt,
      caloriesKcal: kcal,
      sugarGrams: Number(sug.toFixed(1)),
      saltGrams: Number(salt.toFixed(2)),
      proteinGrams: Number(prot.toFixed(1)),
      carbsGrams: estCarbs,
      fatGrams: estFat,
      satFatGrams: Number((estFat * 0.3).toFixed(1)),
      fibreGrams: 1.2,
      assumptionNote: 'User-added ingredient',
      userEdited: true,
    };

    setIngredients((prev) => [...prev, newItem]);
    setNewIngName('');
    setManualMacroOverride(false);
    setUserCorrected(true);
  };

  const handleAiRecalculateCorrections = async () => {
    if (!userCorrectionNote.trim()) return;
    setIsRecalculatingWithAi(true);
    const noteLower = userCorrectionNote.toLowerCase();

    window.setTimeout(() => {
      setIngredients((prev) =>
        prev.map((ing) => {
          const nameLower = ing.name.toLowerCase();
          if (
            (noteLower.includes('no oil') ||
              noteLower.includes('air-fried') ||
              noteLower.includes('air fried') ||
              noteLower.includes('spray')) &&
            (nameLower.includes('oil') || nameLower.includes('butter'))
          ) {
            return {
              ...ing,
              name: `${ing.name} (Air-Fried / 1-Cal Spray)`,
              caloriesKcal: 8,
              fatGrams: 0.8,
              satFatGrams: 0.1,
              userEdited: true,
            };
          }
          if (
            (noteLower.includes('sugar-free') || noteLower.includes('zero sugar')) &&
            (nameLower.includes('honey') ||
              nameLower.includes('glaze') ||
              nameLower.includes('syrup') ||
              nameLower.includes('sauce'))
          ) {
            return {
              ...ing,
              name: `${ing.name} (Sugar-Free Corrected)`,
              sugarGrams: 0.4,
              caloriesKcal: Math.max(10, Math.round(ing.caloriesKcal * 0.3)),
              carbsGrams: Number((ing.carbsGrams * 0.25).toFixed(1)),
              userEdited: true,
            };
          }
          return ing;
        })
      );
      setAssumptionSummary(
        `Applied your correction ("${userCorrectionNote.trim()}") — recalculated ingredient weights, calories, sugars, and salt.`
      );
      setUserCorrected(true);
      setIsRecalculatingWithAi(false);
      setModalNotice('Recalculated totals with your natural-language correction.');
    }, 350);
  };

  const handleSaveChanges = async () => {
    setIsSaving(true);
    try {
      const ingredientNamesSummary =
        ingredients.length > 0
          ? ingredients
              .map((i) => `${i.name} (${i.weightGrams}g · ${i.caloriesKcal} kcal)`)
              .join(', ')
          : userContextHint.trim() || meal.itemsSummary;

      const selectedPeers = members.filter((m) => selectedNetworkMemberIds.includes(m.uid));

      await onSaveUpdatedMeal(meal.id, {
        id: meal.id,
        userId: meal.userId || currentUserId,
        userName: meal.userName || currentUserName,
        teamName: meal.teamName || currentTeamName,
        dateIso: selectedDateIso || meal.dateIso,
        mealSlot: selectedMealSlot,
        scheduleTitle: mealTitle.trim() || meal.scheduleTitle || 'Recorded Meal',
        itemsSummary: ingredientNamesSummary.slice(0, 490),
        caloriesKcal: Math.max(0, Math.round(totals.caloriesKcal)),
        proteinGrams: Math.max(0, Math.round(totals.proteinGrams)),
        carbsGrams: Math.max(0, Math.round(totals.carbsGrams)),
        fatGrams: Math.max(0, Math.round(totals.fatGrams)),
        fibreGrams: Math.max(0, Math.round(totals.fibreGrams)),
        waterLitres: meal.waterLitres || 0,
        sharedWithTeam: shareWithSquadTeam,
        visibility: 'community',
        sharedWithMemberIds: selectedNetworkMemberIds,
        sharedWithMemberNames: selectedPeers.map((p) => p.displayName),
        sugarGrams: totals.sugarGrams,
        saltGrams: totals.saltGrams,
        photoDataUrl,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Photograph Your Plate for AI Analysis — Edit Recorded Meal"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="my-4 w-full max-w-7xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
      >
        {/* Top Modal Header Bar */}
        <div className="bg-slate-900 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
              <Camera className="w-3.5 h-3.5 text-rose-400" />
              <span>Photograph Your Plate for AI Analysis · Interactive Meal Editor</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              {mealTitle || meal.scheduleTitle} ({formatDateDdMmYyyy(selectedDateIso)} · {selectedMealSlot})
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSaveChanges()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving Changes...' : 'Save Changes to Meal'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>Close</span>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {modalNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-medium">
                <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{modalNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setModalNotice(null)}
                className="text-xs font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* FULL STEP 1 & STEP 2 WORKBENCH GRID */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN (5 Cols): Step 1 — Photograph Your Plate for AI Analysis + Personal Log & Network Sharing Destination */}
            <div className="lg:col-span-5 space-y-5">
              <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/60 space-y-4">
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

                {/* Photo Preview Frame or Active Camera Stream */}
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
                              void handleOpenLiveCamera(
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
                          src={photoDataUrl}
                          alt={mealTitle || 'Meal photo'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400 p-4 text-center bg-slate-900">
                          <Camera className="w-7 h-7 text-slate-500" />
                          <span className="text-xs font-medium text-slate-300">
                            No meal photo attached yet
                          </span>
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

                {/* Hidden File Input */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoFileChange}
                  className="hidden"
                />

                {/* Camera & Upload Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isRequestingCamera}
                    onClick={() => void handleOpenLiveCamera('environment')}
                    className="py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>
                      {isRequestingCamera ? 'Requesting Camera...' : 'Take Meal Photo'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="py-2.5 px-4 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-slate-700 shrink-0" />
                    <span>Upload Meal Image</span>
                  </button>
                </div>

                {/* Quick-Test Sample Meal Photographs */}
                <div className="space-y-1.5 pt-1">
                  <div className="text-xs font-semibold text-slate-700">
                    Or load a sample photographed meal plate:
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {MODAL_SAMPLE_PRESET_MEALS.map((preset) => (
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

                {/* Date, Time, Meal Slot & Optional Context Note */}
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Meal Date
                      </label>
                      <UkDateInput
                        value={selectedDateIso}
                        onChange={(e) => {
                          setSelectedDateIso(e.target.value);
                          setUserCorrected(true);
                        }}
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
                        onChange={(e) => setSelectedTimeLabel(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Meal Slot
                      </label>
                      <select
                        value={selectedMealSlot}
                        onChange={(e) => {
                          setSelectedMealSlot(e.target.value as MealSlotType);
                          setUserCorrected(true);
                        }}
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

                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Optional Context Note for AI (e.g., cooking method, restaurant vs homemade, sauces)
                    </label>
                    <input
                      type="text"
                      value={userContextHint}
                      onChange={(e) => {
                        setUserContextHint(e.target.value);
                        setUserCorrected(true);
                      }}
                      placeholder="e.g., Air-fried chicken breast, low-salt soy glaze, 180g cooked rice..."
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      disabled={isAnalyzingPhoto}
                      onClick={() => void handleAnalyzeWithAi()}
                      className="w-full py-2.5 px-4 text-xs sm:text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      {isAnalyzingPhoto ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Scanning Photo &amp; Generating AI Assumptions...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>Analyse Meal Photo with AI</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isSaving || isAnalyzingPhoto}
                      onClick={() => void handleSaveChanges()}
                      className="w-full py-2.5 px-4 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {isSaving
                          ? 'Saving Updated Meal...'
                          : `Save Updated Meal Data (${totals.caloriesKcal} kcal · ${totals.proteinGrams}g P)`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Personal Log & Network Sharing Destination (Underneath Section 1) */}
              <div className="p-4 sm:p-5 rounded-xl border border-slate-200 bg-slate-50/90 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Share2 className="w-4 h-4 text-rose-600 shrink-0" />
                    <span className="text-xs sm:text-sm font-bold text-slate-900">
                      Personal Log &amp; Network Sharing Destination
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-700 font-semibold">
                    Saved to {currentUserName}&apos;s Log
                  </span>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareWithSquadTeam}
                    onChange={(e) => setShareWithSquadTeam(e.target.checked)}
                    className="rounded border-slate-300 text-slate-900"
                  />
                  <span>Share with my Training Squad ({currentTeamName})</span>
                </label>

                {networkPeers.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-200/80">
                    <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Share &amp; record this updated meal with network members:</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {networkPeers.map((peer) => {
                        const isSelected = selectedNetworkMemberIds.includes(peer.uid);
                        return (
                          <button
                            key={peer.uid}
                            type="button"
                            onClick={() => toggleSelectNetworkMember(peer.uid)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                              isSelected
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <Check
                              className={`w-3 h-3 ${
                                isSelected ? 'text-emerald-400' : 'text-transparent'
                              }`}
                            />
                            <span>{peer.displayName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN (7 Cols): Step 2 — AI Nutritional Assumptions & Interactive User Correction Workbench */}
            <div className="lg:col-span-7 border border-slate-200 rounded-xl p-5 bg-white space-y-5">
              {/* Workbench Header & Editable Meal Title */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="w-full">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 font-semibold">
                      Step 2 · AI Nutritional Assumptions &amp; User Corrections
                    </span>
                    {userCorrected ? (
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
              </div>

              {/* High-Contrast Nutritional Summary Strip */}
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
                          setTotals((p) => ({ ...p, caloriesKcal: nextKcal }));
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
                        : 'Complete Questionnaire to set calorie target'}
                    </div>
                  </div>

                  {/* Sugars */}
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
                        ? `${Math.round((totals.sugarGrams / Math.max(1, sugarMax)) * 100)}% of ${sugarMax}g daily limit`
                        : 'Complete Questionnaire to set sugar limit'}
                    </div>
                  </div>

                  {/* Salt */}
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
                        ? `${Math.round((totals.saltGrams / Math.max(0.5, saltMax)) * 100)}% of ${saltMax}g UK max`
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
                        : 'Complete Questionnaire to set protein goal'}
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
                        onChange={(e) => {
                          setTotals((p) => ({
                            ...p,
                            carbsGrams: Math.max(0, parseFloat(e.target.value || '0')),
                          }));
                          setUserCorrected(true);
                        }}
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
                        onChange={(e) => {
                          setTotals((p) => ({
                            ...p,
                            fatGrams: Math.max(0, parseFloat(e.target.value || '0')),
                          }));
                          setUserCorrected(true);
                        }}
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
                        onChange={(e) => {
                          setTotals((p) => ({
                            ...p,
                            satFatGrams: Math.max(0, parseFloat(e.target.value || '0')),
                          }));
                          setUserCorrected(true);
                        }}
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
                        onChange={(e) => {
                          setTotals((p) => ({
                            ...p,
                            fibreGrams: Math.max(0, parseFloat(e.target.value || '0')),
                          }));
                          setUserCorrected(true);
                        }}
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
                    <span className="text-[11px] text-amber-900 font-medium mr-1">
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

              {/* Interactive Assumed Ingredients Table */}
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
                  <table className="w-full text-left border-collapse min-w-[620px]">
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
                  <div className="flex-1 min-w-[140px]">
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

              {/* Natural-Language Correction Box */}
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
                    disabled={isRecalculatingWithAi}
                    onClick={() => void handleAiRecalculateCorrections()}
                    className="px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <RotateCcw
                      className={`w-3.5 h-3.5 ${isRecalculatingWithAi ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {isRecalculatingWithAi
                        ? 'Recalculating...'
                        : 'Recalculate Totals with AI'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Coaching Assessment & Save Footer */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                <div className="text-xs font-bold text-slate-900">
                  AI Personal Trainer Assessment of This Meal:
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{coachingAssessment}</p>
                <p className="text-xs font-medium text-rose-700">
                  Coach Tweak: {suggestedSwapOrTweak}
                </p>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-500">
                  Saving updates this recorded meal in your{' '}
                  <strong className="text-emerald-800">Fitness Tracker Meal Log</strong> and{' '}
                  <strong className="text-slate-800">Personal Daily Food Tracker</strong>.
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSaveChanges()}
                    className="px-6 py-2.5 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Save className="w-4 h-4 text-white" />
                    <span>
                      {isSaving ? 'Saving Changes...' : 'Save Changes to Recorded Meal'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
