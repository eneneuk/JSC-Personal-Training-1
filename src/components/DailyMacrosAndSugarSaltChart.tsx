import React, { useEffect, useMemo, useState } from 'react';
import { Activity } from 'lucide-react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FitnessProgressEntry, MealScheduleEntry } from '../types';
import { formatLocalIsoDate } from '../data/seedData';
import {
  AI_MEALS_UPDATED_EVENT,
  ALL_TEST_DATA_CLEARED_EVENT,
  isGlobalTestDataClearedFlagActive,
} from '../utils/clientGoalMacroProfile';

export type IntakeTimeRangeOption = '7d' | '14d' | '21d' | '28d' | 'all';

interface DailyMacrosAndSugarSaltChartProps {
  mealDateIso: string;
  onSelectDateIso: (dateIso: string) => void;
  mealSchedules: MealScheduleEntry[];
  progressCheckins?: FitnessProgressEntry[];
  currentUserId?: string;
  targetDailyCalories: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  targetSugarMaxGrams?: number;
  targetSaltMaxGrams?: number;
  disableFallbackDemoData?: boolean;
}

interface DailyIntakePoint {
  dateIso: string;
  dayLabel: string;
  fullDateLabel: string;
  dailyCalories: number;
  targetCalories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  estimatedSugarGrams: number;
  estimatedSaltGrams: number;
  mealsCount: number;
  varianceKcal: number;
  isWithinTargetBand: boolean;
}

function parseSugarAndSaltFromSummary(summary: string): {
  sugar?: number;
  salt?: number;
} {
  if (!summary) return {};
  const sugarMatch = summary.match(/Sugars?:\s*([\d.]+)\s*g/i);
  const saltMatch = summary.match(/Salt:\s*([\d.]+)\s*g/i);
  return {
    sugar: sugarMatch ? parseFloat(sugarMatch[1]) : undefined,
    salt: saltMatch ? parseFloat(saltMatch[1]) : undefined,
  };
}

function estimateMealSugarAndSalt(meal: {
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  sugarGrams?: number;
  saltGrams?: number;
  scheduleTitle?: string;
  itemsSummary?: string;
}): { sugarGrams: number; saltGrams: number } {
  const parsedFromText = parseSugarAndSaltFromSummary(meal.itemsSummary || '');
  const textBlob = `${meal.scheduleTitle || ''} ${meal.itemsSummary || ''}`.toLowerCase();

  let sugar =
    typeof meal.sugarGrams === 'number' && meal.sugarGrams >= 0
      ? meal.sugarGrams
      : parsedFromText.sugar;

  if (sugar === undefined || Number.isNaN(sugar)) {
    const sweetFactor =
      /berry|berries|banana|fruit|honey|yogurt|granola|jam|sweet|chocolate|smoothie|juice|flapjack/.test(
        textBlob
      )
        ? 0.26
        : /rice|oats|potato|pasta|bread|sourdough/.test(textBlob)
          ? 0.14
          : 0.19;
    sugar = Math.max(1.5, Number(((meal.carbsGrams || 0) * sweetFactor).toFixed(1)));
  }

  let salt =
    typeof meal.saltGrams === 'number' && meal.saltGrams >= 0
      ? meal.saltGrams
      : parsedFromText.salt;

  if (salt === undefined || Number.isNaN(salt)) {
    const savouryFactor =
      /soy|bacon|sausage|cheese|curry|burger|pizza|steak|salmon|teriyaki|halloumi|wrap|sauce/.test(
        textBlob
      )
        ? 2.65
        : /oats|yogurt|shake|whey|berries|fruit/.test(textBlob)
          ? 1.35
          : 2.2;
    salt = Math.max(
      0.3,
      Number((((meal.caloriesKcal || 450) / 1000) * savouryFactor).toFixed(2))
    );
  }

  return {
    sugarGrams: Number(sugar.toFixed(1)),
    saltGrams: Number(salt.toFixed(2)),
  };
}

export const DailyMacrosAndSugarSaltChart: React.FC<DailyMacrosAndSugarSaltChartProps> = ({
  mealDateIso,
  onSelectDateIso,
  mealSchedules,
  progressCheckins = [],
  currentUserId,
  targetDailyCalories,
  targetProteinGrams,
  targetCarbsGrams,
  targetFatGrams,
  targetSugarMaxGrams = 45,
  targetSaltMaxGrams = 6,
  disableFallbackDemoData = false,
}) => {
  const [timeRange, setTimeRange] = useState<IntakeTimeRangeOption>('7d');
  const [chartStyle, setChartStyle] = useState<'grouped_bars' | 'area_lines'>('area_lines');
  const [syncTick, setSyncTick] = useState<number>(0);

  useEffect(() => {
    const bump = () => setSyncTick((t) => t + 1);
    window.addEventListener(AI_MEALS_UPDATED_EVENT, bump);
    window.addEventListener(ALL_TEST_DATA_CLEARED_EVENT, bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(AI_MEALS_UPDATED_EVENT, bump);
      window.removeEventListener(ALL_TEST_DATA_CLEARED_EVENT, bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  const effectiveDisableFallback = Boolean(
    disableFallbackDemoData || isGlobalTestDataClearedFlagActive()
  );

  const [visibleSeries, setVisibleSeries] = useState<{
    calories: boolean;
    protein: boolean;
    carbs: boolean;
    fats: boolean;
    sugar: boolean;
    salt: boolean;
  }>({
    calories: true,
    protein: true,
    carbs: true,
    fats: true,
    sugar: true,
    salt: true,
  });

  const toggleSeries = (key: keyof typeof visibleSeries) => {
    setVisibleSeries((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const chartData = useMemo(() => {
    const anchorDate = mealDateIso ? new Date(`${mealDateIso}T12:00:00`) : new Date();
    const validAnchor = Number.isNaN(anchorDate.getTime()) ? new Date() : anchorDate;

    const activeUid = currentUserId || 'client_personal_log';
    const userMeals = mealSchedules.filter(
      (m) => m.userId === activeUid || m.userId === 'client_personal_log'
    );
    const sourceMeals = userMeals.length > 0 ? [...mealSchedules, ...userMeals] : mealSchedules;

    // Also include AI Meal Scanner localStorage meals so any photo-scanned meals with sugar/salt are reflected
    let aiPhotoMeals: Array<{
      id: string;
      dateIso: string;
      mealTitle: string;
      totals?: {
        caloriesKcal?: number;
        proteinGrams?: number;
        carbsGrams?: number;
        fatGrams?: number;
        sugarGrams?: number;
        saltGrams?: number;
      };
    }> = [];

    if (typeof window !== 'undefined' && !effectiveDisableFallback) {
      try {
        const rawAi = window.localStorage.getItem('collett_ai_photo_meal_logs_v3');
        if (rawAi) {
          const parsed = JSON.parse(rawAi);
          if (Array.isArray(parsed)) {
            aiPhotoMeals = parsed;
          }
        }
      } catch {
        // ignore storage errors
      }
    }

    const uniqueMeals = Array.from(new Map(sourceMeals.map((m) => [m.id, m])).values());
    const byDateMeals = new Map<
      string,
      {
        calories: number;
        protein: number;
        carbs: number;
        fat: number;
        sugar: number;
        salt: number;
        count: number;
        titlesSet: Set<string>;
      }
    >();

    const datesWithPersonalMeals = new Set(userMeals.map((m) => m.dateIso));

    uniqueMeals.forEach((m) => {
      const isPersonal = m.userId === activeUid || m.userId === 'client_personal_log';
      if (datesWithPersonalMeals.has(m.dateIso) && !isPersonal) return;

      const cur = byDateMeals.get(m.dateIso) || {
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        sugar: 0,
        salt: 0,
        count: 0,
        titlesSet: new Set<string>(),
      };

      const est = estimateMealSugarAndSalt(m);
      cur.calories += Number(m.caloriesKcal) || 0;
      cur.protein += Number(m.proteinGrams) || 0;
      cur.carbs += Number(m.carbsGrams) || 0;
      cur.fat += Number(m.fatGrams) || 0;
      cur.sugar += est.sugarGrams;
      cur.salt += est.saltGrams;
      cur.count += 1;
      if (m.scheduleTitle) cur.titlesSet.add(m.scheduleTitle.trim().toLowerCase());
      byDateMeals.set(m.dateIso, cur);
    });

    aiPhotoMeals.forEach((aiMeal) => {
      if (!aiMeal?.dateIso || !aiMeal?.totals) return;
      const cleanTitle = (aiMeal.mealTitle || '').trim().toLowerCase();
      const cur = byDateMeals.get(aiMeal.dateIso) || {
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        sugar: 0,
        salt: 0,
        count: 0,
        titlesSet: new Set<string>(),
      };
      if (cleanTitle && cur.titlesSet.has(cleanTitle)) return;

      const kcal = Number(aiMeal.totals.caloriesKcal) || 0;
      const p = Number(aiMeal.totals.proteinGrams) || 0;
      const c = Number(aiMeal.totals.carbsGrams) || 0;
      const f = Number(aiMeal.totals.fatGrams) || 0;
      const est = estimateMealSugarAndSalt({
        caloriesKcal: kcal,
        proteinGrams: p,
        carbsGrams: c,
        fatGrams: f,
        sugarGrams: aiMeal.totals.sugarGrams,
        saltGrams: aiMeal.totals.saltGrams,
        scheduleTitle: aiMeal.mealTitle,
      });

      cur.calories += kcal;
      cur.protein += p;
      cur.carbs += c;
      cur.fat += f;
      cur.sugar += est.sugarGrams;
      cur.salt += est.saltGrams;
      cur.count += 1;
      if (cleanTitle) cur.titlesSet.add(cleanTitle);
      byDateMeals.set(aiMeal.dateIso, cur);
    });

    // Determine number of days to display based on timeRange
    let totalDays = 7;
    if (timeRange === '14d') totalDays = 14;
    else if (timeRange === '21d') totalDays = 21;
    else if (timeRange === '28d') totalDays = 28;
    else if (timeRange === 'all') {
      const allKnownDates = [
        ...Array.from(byDateMeals.keys()),
        ...progressCheckins.map((p) => p.dateIso),
      ]
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));

      if (allKnownDates.length > 0) {
        const earliest = new Date(`${allKnownDates[0]}T12:00:00`);
        if (!Number.isNaN(earliest.getTime())) {
          const diffDays = Math.ceil(
            (validAnchor.getTime() - earliest.getTime()) / (1000 * 60 * 60 * 24)
          );
          totalDays = Math.min(90, Math.max(35, diffDays + 1));
        } else {
          totalDays = 35;
        }
      } else {
        totalDays = 35;
      }
    }

    const fallbackPatternOffsets = [
      -60, 45, -25, 80, -35, 20, 0, -45, 65, -15, 30, -50, 40, -10,
    ];

    const points: DailyIntakePoint[] = [];

    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(validAnchor);
      d.setDate(validAnchor.getDate() - i);
      const dateIso = formatLocalIsoDate(d);
      const dayShort = d.toLocaleDateString('en-GB', { weekday: 'short' });

      const logged = byDateMeals.get(dateIso);
      const checkinForDay = progressCheckins.find((p) => p.dateIso === dateIso);

      let dailyCalories = 0;
      let proteinG = 0;
      let carbsG = 0;
      let fatG = 0;
      let sugarG = 0;
      let saltG = 0;
      let mealsCount = 0;

      if (logged && logged.calories > 0) {
        dailyCalories = Math.round(logged.calories);
        proteinG = Math.round(logged.protein);
        carbsG = Math.round(logged.carbs);
        fatG = Math.round(logged.fat);
        sugarG = Number(logged.sugar.toFixed(1));
        saltG = Number(logged.salt.toFixed(2));
        mealsCount = logged.count;
      } else if (checkinForDay && checkinForDay.caloriesKcal && checkinForDay.caloriesKcal > 0) {
        dailyCalories = Math.round(checkinForDay.caloriesKcal);
        proteinG = Math.round(checkinForDay.proteinGrams || targetProteinGrams);
        carbsG = Math.round(checkinForDay.carbsGrams || targetCarbsGrams);
        fatG = Math.round(checkinForDay.fatGrams || targetFatGrams);
        const est = estimateMealSugarAndSalt({
          caloriesKcal: dailyCalories,
          proteinGrams: proteinG,
          carbsGrams: carbsG,
          fatGrams: fatG,
        });
        sugarG = est.sugarGrams;
        saltG = est.saltGrams;
        mealsCount = 1;
      } else if (effectiveDisableFallback || targetDailyCalories <= 0) {
        dailyCalories = 0;
        proteinG = 0;
        carbsG = 0;
        fatG = 0;
        sugarG = 0;
        saltG = 0;
        mealsCount = 0;
      } else {
        const delta =
          fallbackPatternOffsets[(totalDays - 1 - i) % fallbackPatternOffsets.length] || 0;
        dailyCalories = Math.max(1200, Math.round(targetDailyCalories + delta));
        proteinG = Math.max(40, Math.round(targetProteinGrams + Math.round(delta / 12)));
        carbsG = Math.max(50, Math.round(targetCarbsGrams + Math.round(delta / 8)));
        fatG = Math.max(20, Math.round(targetFatGrams + Math.round(delta / 25)));
        sugarG = Number(Math.max(14, carbsG * 0.18 + (delta % 7) * 0.6).toFixed(1));
        saltG = Number(Math.max(2.4, (dailyCalories / 1000) * 2.25 + (delta % 5) * 0.08).toFixed(2));
        mealsCount = 1;
      }

      const varianceKcal =
        targetDailyCalories > 0 && mealsCount > 0 ? dailyCalories - targetDailyCalories : 0;
      const isWithinTargetBand =
        targetDailyCalories > 0 &&
        mealsCount > 0 &&
        Math.abs(varianceKcal) <= targetDailyCalories * 0.1;

      const ddMmYyyy = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
      points.push({
        dateIso,
        dayLabel: totalDays > 14 ? ddMmYyyy : `${dayShort} ${ddMmYyyy}`,
        fullDateLabel: `${dayShort}, ${ddMmYyyy}`,
        dailyCalories,
        targetCalories: targetDailyCalories,
        proteinGrams: proteinG,
        carbsGrams: carbsG,
        fatGrams: fatG,
        estimatedSugarGrams: sugarG,
        estimatedSaltGrams: saltG,
        mealsCount,
        varianceKcal,
        isWithinTargetBand,
      });
    }

    const count = Math.max(1, points.length);
    const avgCalories = Math.round(points.reduce((s, p) => s + p.dailyCalories, 0) / count);
    const avgProtein = Math.round(points.reduce((s, p) => s + p.proteinGrams, 0) / count);
    const avgCarbs = Math.round(points.reduce((s, p) => s + p.carbsGrams, 0) / count);
    const avgFat = Math.round(points.reduce((s, p) => s + p.fatGrams, 0) / count);
    const avgSugar = Number(
      (points.reduce((s, p) => s + p.estimatedSugarGrams, 0) / count).toFixed(1)
    );
    const avgSalt = Number(
      (points.reduce((s, p) => s + p.estimatedSaltGrams, 0) / count).toFixed(2)
    );
    const daysOnTarget = points.filter((pt) => pt.isWithinTargetBand).length;

    return {
      points,
      totalDays: points.length,
      avgCalories,
      avgProtein,
      avgCarbs,
      avgFat,
      avgSugar,
      avgSalt,
      daysOnTarget,
    };
  }, [
    mealDateIso,
    mealSchedules,
    progressCheckins,
    currentUserId,
    targetDailyCalories,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
    timeRange,
    effectiveDisableFallback,
    syncTick,
  ]);

  const hasAnyLoggedData = chartData.points.some(
    (pt) => pt.mealsCount > 0 || pt.dailyCalories > 0
  );

  if (effectiveDisableFallback && !hasAnyLoggedData) {
    return (
      <div
        id="daily-calories-7day-chart"
        className="border border-slate-200 rounded-xl p-6 bg-white shadow-xs text-center space-y-1.5"
      >
        <h3 className="text-base font-bold text-slate-900">
          Daily Calories, Protein, Carbs &amp; Fats Intake
        </h3>
        <p className="text-xs text-slate-500">
          No nutrition intake data recorded yet. Record a meal to populate this chart.
        </p>
      </div>
    );
  }

  const rangeLabelText =
    timeRange === '7d'
      ? '7-Day'
      : timeRange === '14d'
        ? '14-Day'
        : timeRange === '21d'
          ? '21-Day'
          : timeRange === '28d'
            ? '28-Day'
            : `All-Time (${chartData.totalDays}d)`;

  return (
    <div
      id="daily-calories-7day-chart"
      className="border border-slate-200 rounded-xl p-5 sm:p-6 bg-white shadow-xs space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-700 font-semibold">
            <Activity className="w-3.5 h-3.5 shrink-0" />
            <span>{rangeLabelText} Calorie, Macro, Sugar &amp; Salt Intake Trend</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-600 bg-slate-100 px-2 py-0.5 rounded font-normal">
              {rangeLabelText} Avg: {chartData.avgCalories.toLocaleString()} kcal ·{' '}
              {chartData.avgProtein}g P · {chartData.avgCarbs}g C · {chartData.avgFat}g F
            </span>
            <span className="font-mono tabular-nums text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded font-normal">
              Est. Sugar: {chartData.avgSugar}g/d · Est. Salt: {chartData.avgSalt}g/d
            </span>
            <span className="font-mono tabular-nums text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded font-normal">
              {chartData.daysOnTarget}/{chartData.totalDays} days within ±10% of{' '}
              {targetDailyCalories.toLocaleString()} kcal
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
            Daily Calories, Protein, Carbs &amp; Fats Intake
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Displays all four daily intake groups (
            <strong className="text-slate-700">Calories, Protein, Carbs &amp; Fats</strong>) along
            with dotted trend lines for{' '}
            <strong className="text-rose-700">Estimated Sugar (g)</strong> and{' '}
            <strong className="text-sky-700">Estimated Salt (g)</strong>.
          </p>
        </div>

        {/* Time Range Selector (7d, 14d, 21d, 28d, All Time) + Chart Mode Toggle */}
        <div className="flex flex-wrap items-center gap-2 self-start xl:self-center">
          <div
            className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100 p-0.5"
            role="group"
            aria-label="Select intake graph timeframe"
          >
            {(
              [
                { id: '7d', label: '7 Days' },
                { id: '14d', label: '14 Days' },
                { id: '21d', label: '21 Days' },
                { id: '28d', label: '28 Days' },
                { id: 'all', label: 'All Time' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeRange(opt.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  timeRange === opt.id
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setChartStyle('area_lines')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                chartStyle === 'area_lines'
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Area &amp; Dotted Lines
            </button>
            <button
              type="button"
              onClick={() => setChartStyle('grouped_bars')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                chartStyle === 'grouped_bars'
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              4-Group Bars + Dotted
            </button>
          </div>
        </div>
      </div>

      {/* Interactive 4-Group + 2 Dotted Lines Legend & Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <button
          type="button"
          onClick={() => toggleSeries('calories')}
          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
            visibleSeries.calories
              ? 'bg-emerald-50/70 border-emerald-300 text-slate-900'
              : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-900">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 shrink-0" />
              1. Calories
            </span>
            <span className="text-[10px] font-mono text-emerald-700">Left Axis</span>
          </div>
          <div className="font-mono text-sm font-extrabold text-slate-900 mt-1 tabular-nums">
            {chartData.avgCalories.toLocaleString()} kcal
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            Target: {targetDailyCalories.toLocaleString()} kcal
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleSeries('protein')}
          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
            visibleSeries.protein
              ? 'bg-blue-50/70 border-blue-300 text-slate-900'
              : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-900">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 shrink-0" />
              2. Protein
            </span>
            <span className="text-[10px] font-mono text-blue-700">Grams</span>
          </div>
          <div className="font-mono text-sm font-extrabold text-slate-900 mt-1 tabular-nums">
            {chartData.avgProtein}g / day
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            Target: {targetProteinGrams}g
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleSeries('carbs')}
          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
            visibleSeries.carbs
              ? 'bg-amber-50/70 border-amber-300 text-slate-900'
              : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 shrink-0" />
              3. Carbs
            </span>
            <span className="text-[10px] font-mono text-amber-700">Grams</span>
          </div>
          <div className="font-mono text-sm font-extrabold text-slate-900 mt-1 tabular-nums">
            {chartData.avgCarbs}g / day
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            Target: {targetCarbsGrams}g
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleSeries('fats')}
          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
            visibleSeries.fats
              ? 'bg-violet-50/70 border-violet-300 text-slate-900'
              : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-violet-900">
              <span className="w-2.5 h-2.5 rounded-xs bg-violet-600 shrink-0" />
              4. Fats
            </span>
            <span className="text-[10px] font-mono text-violet-700">Grams</span>
          </div>
          <div className="font-mono text-sm font-extrabold text-slate-900 mt-1 tabular-nums">
            {chartData.avgFat}g / day
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            Target: {targetFatGrams}g
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleSeries('sugar')}
          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
            visibleSeries.sugar
              ? 'bg-rose-50/80 border-rose-300 text-slate-900'
              : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-900">
              <span className="w-4 border-t-2 border-dotted border-rose-600 shrink-0" />
              Est. Sugar
            </span>
            <span className="text-[10px] font-mono text-rose-700">Dotted</span>
          </div>
          <div className="font-mono text-sm font-extrabold text-rose-700 mt-1 tabular-nums">
            {chartData.avgSugar}g / day
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            Max Ref: {targetSugarMaxGrams}g/d
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleSeries('salt')}
          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
            visibleSeries.salt
              ? 'bg-sky-50/80 border-sky-300 text-slate-900'
              : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-900">
              <span className="w-4 border-t-2 border-dotted border-sky-600 shrink-0" />
              Est. Salt
            </span>
            <span className="text-[10px] font-mono text-sky-700">Dotted</span>
          </div>
          <div className="font-mono text-sm font-extrabold text-sky-700 mt-1 tabular-nums">
            {chartData.avgSalt}g / day
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            UK Limit: {targetSaltMaxGrams}g/d
          </div>
        </button>
      </div>

      {/* Recharts Composed Graph: 4 Daily Groups (Calories, Protein, Carbs, Fats) + Dotted Sugar & Salt Lines */}
      <div className="h-72 sm:h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData.points}
            margin={{ top: 14, right: 12, left: 0, bottom: 4 }}
          >
            <defs>
              <linearGradient id="intakeCaloriesFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#d4af37" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#d4af37" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd1" vertical={false} />
            <XAxis
              dataKey="dayLabel"
              tick={{ fontSize: 11, fill: '#4a4236' }}
              axisLine={{ stroke: '#d4c8b2' }}
              tickLine={false}
              interval={chartData.totalDays > 21 ? 2 : chartData.totalDays > 14 ? 1 : 0}
            />
            {/* Left Y-Axis: Calories (kcal) */}
            <YAxis
              yAxisId="kcal"
              orientation="left"
              tick={{ fontSize: 11, fill: '#8c6505' }}
              axisLine={{ stroke: '#d4c8b2' }}
              tickLine={false}
              width={58}
              tickFormatter={(val: number) => `${val}`}
              domain={[
                0,
                (dataMax: number) =>
                  Math.max(
                    Math.ceil((Math.max(dataMax, targetDailyCalories) + 300) / 200) * 200,
                    2600
                  ),
              ]}
            />
            {/* Right Y-Axis: Macros & Sugar (grams) */}
            <YAxis
              yAxisId="grams"
              orientation="right"
              tick={{ fontSize: 11, fill: '#4a4236' }}
              axisLine={{ stroke: '#d4c8b2' }}
              tickLine={false}
              width={48}
              unit="g"
              domain={[
                0,
                (dataMax: number) =>
                  Math.max(
                    Math.ceil(
                      (Math.max(dataMax, targetCarbsGrams, targetProteinGrams) + 30) / 25
                    ) * 25,
                    260
                  ),
              ]}
            />
            {/* Dedicated Salt Axis so the dotted Salt line (typically 3g-8g) renders clearly across the chart */}
            <YAxis yAxisId="salt" orientation="right" hide domain={[0, 14]} />

            <Tooltip
              contentStyle={{
                backgroundColor: '#090806',
                border: '1px solid #d4af37',
                borderRadius: '10px',
                color: '#ffffff',
                fontSize: '12px',
              }}
              itemStyle={{ fontWeight: 600 }}
              labelStyle={{ color: '#fbbf24', marginBottom: '6px', fontWeight: 700 }}
              formatter={(value: unknown, name: unknown) => {
                const num = Number(value) || 0;
                const key = String(name);
                if (key === 'dailyCalories' || key === 'Calories') {
                  return [`${num.toLocaleString()} kcal (Target ${targetDailyCalories} kcal)`, '1. Calories'];
                }
                if (key === 'proteinGrams' || key === 'Protein') {
                  return [`${num}g (Target ${targetProteinGrams}g)`, '2. Protein'];
                }
                if (key === 'carbsGrams' || key === 'Carbs') {
                  return [`${num}g (Target ${targetCarbsGrams}g)`, '3. Carbs'];
                }
                if (key === 'fatGrams' || key === 'Fats') {
                  return [`${num}g (Target ${targetFatGrams}g)`, '4. Fats'];
                }
                if (key === 'estimatedSugarGrams' || key === 'Est. Sugar (Dotted)') {
                  return [`${num}g (Max ref ${targetSugarMaxGrams}g)`, 'Est. Sugar (Dotted)'];
                }
                if (key === 'estimatedSaltGrams' || key === 'Est. Salt (Dotted)') {
                  return [`${num}g (UK limit ${targetSaltMaxGrams}g)`, 'Est. Salt (Dotted)'];
                }
                return [`${num}`, key];
              }}
              labelFormatter={(_label, payload) => {
                const item = payload?.[0]?.payload as DailyIntakePoint | undefined;
                if (!item) return String(_label);
                const diffSign =
                  item.varianceKcal >= 0 ? `+${item.varianceKcal}` : `${item.varianceKcal}`;
                return `${item.fullDateLabel} · ${item.mealsCount} meal(s) · ${diffSign} kcal vs target`;
              }}
            />

            {visibleSeries.calories && (
              <ReferenceLine
                yAxisId="kcal"
                y={targetDailyCalories}
                stroke="#b48608"
                strokeDasharray="6 4"
                strokeWidth={1.5}
                label={{
                  value: `Target ${targetDailyCalories} kcal`,
                  position: 'insideTopLeft',
                  fill: '#8c6505',
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
            )}

            {/* 4 Daily Intake Groups: Grouped Bars OR Area/Lines */}
            {chartStyle === 'grouped_bars' ? (
              <>
                {visibleSeries.calories && (
                  <Bar
                    yAxisId="kcal"
                    dataKey="dailyCalories"
                    name="Calories"
                    fill="#d4af37"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                  />
                )}
                {visibleSeries.protein && (
                  <Bar
                    yAxisId="grams"
                    dataKey="proteinGrams"
                    name="Protein"
                    fill="#090806"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={18}
                  />
                )}
                {visibleSeries.carbs && (
                  <Bar
                    yAxisId="grams"
                    dataKey="carbsGrams"
                    name="Carbs"
                    fill="#b48608"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={18}
                  />
                )}
                {visibleSeries.fats && (
                  <Bar
                    yAxisId="grams"
                    dataKey="fatGrams"
                    name="Fats"
                    fill="#4a4236"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={18}
                  />
                )}
              </>
            ) : (
              <>
                {visibleSeries.calories && (
                  <Area
                    yAxisId="kcal"
                    type="monotone"
                    dataKey="dailyCalories"
                    name="Calories"
                    stroke="#d4af37"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#intakeCaloriesFill)"
                    dot={{ r: 3, fill: '#d4af37' }}
                  />
                )}
                {visibleSeries.protein && (
                  <Line
                    yAxisId="grams"
                    type="monotone"
                    dataKey="proteinGrams"
                    name="Protein"
                    stroke="#090806"
                    strokeWidth={2.25}
                    dot={{ r: 3, fill: '#090806' }}
                  />
                )}
                {visibleSeries.carbs && (
                  <Line
                    yAxisId="grams"
                    type="monotone"
                    dataKey="carbsGrams"
                    name="Carbs"
                    stroke="#b48608"
                    strokeWidth={2.25}
                    dot={{ r: 3, fill: '#b48608' }}
                  />
                )}
                {visibleSeries.fats && (
                  <Line
                    yAxisId="grams"
                    type="monotone"
                    dataKey="fatGrams"
                    name="Fats"
                    stroke="#4a4236"
                    strokeWidth={2.25}
                    dot={{ r: 3, fill: '#4a4236' }}
                  />
                )}
              </>
            )}

            {/* Dotted Line 1: Estimated Sugar Intake (g) */}
            {visibleSeries.sugar && (
              <Line
                yAxisId="grams"
                type="monotone"
                dataKey="estimatedSugarGrams"
                name="Est. Sugar (Dotted)"
                stroke="#8c6505"
                strokeWidth={2.5}
                strokeDasharray="3 4"
                dot={{ r: 3.5, fill: '#8c6505', stroke: '#ffffff', strokeWidth: 1.5 }}
                activeDot={{ r: 5.5, fill: '#6b4c04', stroke: '#ffffff', strokeWidth: 2 }}
              />
            )}

            {/* Dotted Line 2: Estimated Salt Intake (g) */}
            {visibleSeries.salt && (
              <Line
                yAxisId="salt"
                type="monotone"
                dataKey="estimatedSaltGrams"
                name="Est. Salt (Dotted)"
                stroke="#1f1b16"
                strokeWidth={2.5}
                strokeDasharray="2 4"
                dot={{ r: 3.5, fill: '#1f1b16', stroke: '#ffffff', strokeWidth: 1.5 }}
                activeDot={{ r: 5.5, fill: '#090806', stroke: '#ffffff', strokeWidth: 2 }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Interactive Day Selector & Full 4-Group + Sugar/Salt Breakdown Strip */}
      <div className="space-y-2 pt-2 border-t border-slate-100">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
          <span>
            Showing {chartData.totalDays} days ({rangeLabelText}) · Click any day card to inspect or
            edit meals
          </span>
          <span>Dotted lines: Est. Sugar (gold) &amp; Est. Salt (obsidian)</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 max-h-64 overflow-y-auto pr-0.5">
          {chartData.points.map((pt) => {
            const isSelected = pt.dateIso === mealDateIso;
            return (
              <button
                key={pt.dateIso}
                type="button"
                onClick={() => onSelectDateIso(pt.dateIso)}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                    : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`font-mono text-[10px] uppercase font-bold ${
                      isSelected ? 'text-emerald-300' : 'text-slate-500'
                    }`}
                  >
                    {pt.dayLabel}
                  </span>
                  <span
                    className={`text-[9px] font-mono px-1 rounded ${
                      isSelected
                        ? 'bg-slate-800 text-slate-300'
                        : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {pt.mealsCount}m
                  </span>
                </div>

                <div
                  className={`font-mono text-sm font-bold tabular-nums mt-0.5 ${
                    isSelected ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {pt.dailyCalories.toLocaleString()} kcal
                </div>

                <div
                  className={`font-mono text-[10px] tabular-nums mt-0.5 ${
                    isSelected ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {pt.proteinGrams}P · {pt.carbsGrams}C · {pt.fatGrams}F
                </div>

                <div
                  className={`font-mono text-[9px] tabular-nums mt-0.5 pt-0.5 border-t ${
                    isSelected
                      ? 'border-slate-800 text-rose-300'
                      : 'border-slate-200/80 text-rose-700'
                  }`}
                >
                  Sug: {pt.estimatedSugarGrams}g · Salt: {pt.estimatedSaltGrams}g
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
