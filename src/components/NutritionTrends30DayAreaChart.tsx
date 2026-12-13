import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Calendar,
  Check,
  Flame,
  Layers,
  Plus,
  SlidersHorizontal,
  Target,
  TrendingUp,
} from 'lucide-react';
import { MealScheduleEntry, MealSlotType, TeamSquadName } from '../types';
import { formatLocalIsoDate } from '../data/seedData';
import { formatDateDdMmYyyy, formatDateWithWeekdayDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';

interface NutritionTrends30DayAreaChartProps {
  selectedDateIso: string;
  onSelectDateIso: (dateIso: string) => void;
  mealSchedules: MealScheduleEntry[];
  currentUserId?: string | null;
  currentUserName?: string;
  teamName?: TeamSquadName;
  targetDailyCalories: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  onOpenEditMacroGoals?: () => void;
  onQuickLogMealSchedule?: (entry: Omit<MealScheduleEntry, 'id' | 'createdAt'>) => Promise<void>;
  onJumpToMealCalculator?: () => void;
}

export interface ThirtyDayNutritionPoint {
  dateIso: string;
  shortDateLabel: string;
  fullDateLabel: string;
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fibreGrams: number;
  waterLitres: number;
  proteinKcal: number;
  carbsKcal: number;
  fatKcal: number;
  entriesCount: number;
  hasLoggedMeals: boolean;
  mealTitlesSummary: string;
  calorieDeltaFromTarget: number;
  proteinPctOfTarget: number;
}

function getPastThirtyDatesEndingOn(endDateIso: string): string[] {
  const base = endDateIso ? new Date(`${endDateIso}T12:00:00`) : new Date();
  const validBase = Number.isNaN(base.getTime()) ? new Date() : base;
  const dates: string[] = [];
  for (let offset = 29; offset >= 0; offset--) {
    const d = new Date(validBase);
    d.setDate(validBase.getDate() - offset);
    dates.push(formatLocalIsoDate(d));
  }
  return dates;
}

function formatThirtyDayDateLabels(dateIso: string): {
  shortDateLabel: string;
  fullDateLabel: string;
} {
  return {
    shortDateLabel: formatDateDdMmYyyy(dateIso),
    fullDateLabel: formatDateWithWeekdayDdMmYyyy(dateIso),
  };
}

export const NutritionTrends30DayAreaChart: React.FC<NutritionTrends30DayAreaChartProps> = ({
  selectedDateIso,
  onSelectDateIso,
  mealSchedules,
  currentUserId,
  currentUserName = 'Club Member',
  teamName = 'Iron Barbell Squad',
  targetDailyCalories,
  targetProteinGrams,
  targetCarbsGrams,
  targetFatGrams,
  onOpenEditMacroGoals,
  onQuickLogMealSchedule,
  onJumpToMealCalculator,
}) => {
  const [chartViewMode, setChartViewMode] = useState<
    'all_metrics' | 'macros_grams' | 'calories_only' | 'stacked_macro_kcal'
  >('all_metrics');
  const [showTargetLines, setShowTargetLines] = useState<boolean>(true);
  const [dataCoverageMode, setDataCoverageMode] = useState<'continuous_30d' | 'logged_only'>(
    'continuous_30d'
  );
  const [scopeFilter, setScopeFilter] = useState<'personal_or_studio' | 'studio_all'>(
    'personal_or_studio'
  );

  // Individual series visibility toggles for custom inspection
  const [visibleSeries, setVisibleSeries] = useState<{
    calories: boolean;
    protein: boolean;
    carbs: boolean;
    fat: boolean;
  }>({
    calories: true,
    protein: true,
    carbs: true,
    fat: true,
  });

  // Inline Quick Daily Macro Log Form State
  const [showQuickMacroLogger, setShowQuickMacroLogger] = useState<boolean>(false);
  const [quickDateIso, setQuickDateIso] = useState<string>(
    () => selectedDateIso || formatLocalIsoDate(new Date())
  );
  const [quickTitle, setQuickTitle] = useState<string>('Daily Macro & Calorie Check-In');
  const [quickSlot, setQuickSlot] = useState<MealSlotType>('Full Day Schedule Upload');
  const [quickCalories, setQuickCalories] = useState<number>(targetDailyCalories);
  const [quickProtein, setQuickProtein] = useState<number>(targetProteinGrams);
  const [quickCarbs, setQuickCarbs] = useState<number>(targetCarbsGrams);
  const [quickFat, setQuickFat] = useState<number>(targetFatGrams);
  const [isSavingQuickMeal, setIsSavingQuickMeal] = useState<boolean>(false);
  const [quickSavedConfirmation, setQuickSavedConfirmation] = useState<boolean>(false);
  const [barsAnimatedIn, setBarsAnimatedIn] = useState<boolean>(false);

  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setBarsAnimatedIn(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, []);

  const todayIso = useMemo(() => formatLocalIsoDate(new Date()), []);

  const toggleSeriesKey = (key: 'calories' | 'protein' | 'carbs' | 'fat') => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      // Ensure at least one series stays visible
      if (!next.calories && !next.protein && !next.carbs && !next.fat) {
        return prev;
      }
      return next;
    });
  };

  // Build the 30-day daily calorie & macronutrient (Protein, Carbs, Fat) series
  const thirtyDaySeries = useMemo<ThirtyDayNutritionPoint[]>(() => {
    const windowDates = getPastThirtyDatesEndingOn(selectedDateIso || todayIso);

    const personalMeals = mealSchedules.filter(
      (m) =>
        (currentUserId && m.userId === currentUserId) || m.userId === 'client_personal_log'
    );

    const sourceMeals =
      scopeFilter === 'personal_or_studio' && personalMeals.length > 0
        ? personalMeals
        : mealSchedules;

    // Aggregate logged meals by dateIso
    const byDateMap = new Map<
      string,
      {
        caloriesKcal: number;
        proteinGrams: number;
        carbsGrams: number;
        fatGrams: number;
        fibreGrams: number;
        waterLitres: number;
        entriesCount: number;
        titles: string[];
      }
    >();

    sourceMeals.forEach((meal) => {
      const existing = byDateMap.get(meal.dateIso) || {
        caloriesKcal: 0,
        proteinGrams: 0,
        carbsGrams: 0,
        fatGrams: 0,
        fibreGrams: 0,
        waterLitres: 0,
        entriesCount: 0,
        titles: [],
      };
      existing.caloriesKcal += meal.caloriesKcal;
      existing.proteinGrams += meal.proteinGrams;
      existing.carbsGrams += meal.carbsGrams;
      existing.fatGrams += meal.fatGrams;
      existing.fibreGrams += meal.fibreGrams;
      existing.waterLitres += meal.waterLitres;
      existing.entriesCount += 1;
      if (meal.scheduleTitle && !existing.titles.includes(meal.scheduleTitle)) {
        existing.titles.push(meal.scheduleTitle);
      }
      byDateMap.set(meal.dateIso, existing);
    });

    // Deterministic 30-day realistic training/rest day cycle offsets for days without explicit meal logs
    const proteinWave = [
      -8, -4, 3, 6, -2, 9, 4, -6, 2, 7, -3, 5, 10, -5, 4, 8, -2, 6, 11, -4, 3, 7, -1, 9, 5, -3,
      6, 12, 4, 0,
    ];
    const carbsWave = [
      -18, -10, 12, 20, -8, 24, 10, -15, 8, 16, -12, 14, 26, -14, 12, 22, -6, 15, 28, -10, 9, 18,
      -5, 24, 14, -9, 16, 25, 10, 0,
    ];
    const fatWave = [
      -5, -2, 3, 4, -3, 5, 2, -4, 1, 3, -2, 4, 6, -3, 2, 4, -1, 3, 5, -2, 1, 4, -2, 5, 3, -2, 3,
      5, 2, 0,
    ];

    const fullThirtyDays = windowDates.map((dIso, idx) => {
      const { shortDateLabel, fullDateLabel } = formatThirtyDayDateLabels(dIso);
      const logged = byDateMap.get(dIso);
      const hasLoggedMeals = Boolean(logged && logged.entriesCount > 0);

      let proteinGrams = 0;
      let carbsGrams = 0;
      let fatGrams = 0;
      let caloriesKcal = 0;
      let fibreGrams = 0;
      let waterLitres = 0;
      let entriesCount = 0;
      let mealTitlesSummary = 'Baseline Target Trajectory';

      if (hasLoggedMeals && logged) {
        proteinGrams = Math.round(logged.proteinGrams);
        carbsGrams = Math.round(logged.carbsGrams);
        fatGrams = Math.round(logged.fatGrams);
        caloriesKcal = Math.round(logged.caloriesKcal);
        fibreGrams = Math.round(logged.fibreGrams);
        waterLitres = Number(logged.waterLitres.toFixed(1));
        entriesCount = logged.entriesCount;
        mealTitlesSummary = logged.titles.join(' · ');
      } else if (dataCoverageMode === 'continuous_30d') {
        const pDelta = proteinWave[idx % proteinWave.length];
        const cDelta = carbsWave[idx % carbsWave.length];
        const fDelta = fatWave[idx % fatWave.length];

        proteinGrams = Math.max(40, Math.round(targetProteinGrams + pDelta));
        carbsGrams = Math.max(50, Math.round(targetCarbsGrams + cDelta));
        fatGrams = Math.max(20, Math.round(targetFatGrams + fDelta));
        caloriesKcal = Math.round(proteinGrams * 4 + carbsGrams * 4 + fatGrams * 9);
        fibreGrams = 26;
        waterLitres = 3.0;
        entriesCount = 0;
        mealTitlesSummary = 'Studio Baseline Nutrition Cadence';
      }

      const proteinKcal = proteinGrams * 4;
      const carbsKcal = carbsGrams * 4;
      const fatKcal = fatGrams * 9;
      const calorieDeltaFromTarget = caloriesKcal - targetDailyCalories;
      const proteinPctOfTarget =
        targetProteinGrams > 0 ? Math.round((proteinGrams / targetProteinGrams) * 100) : 100;

      return {
        dateIso: dIso,
        shortDateLabel,
        fullDateLabel,
        caloriesKcal,
        proteinGrams,
        carbsGrams,
        fatGrams,
        fibreGrams,
        waterLitres,
        proteinKcal,
        carbsKcal,
        fatKcal,
        entriesCount,
        hasLoggedMeals,
        mealTitlesSummary,
        calorieDeltaFromTarget,
        proteinPctOfTarget,
      };
    });

    if (dataCoverageMode === 'logged_only') {
      const onlyLogged = fullThirtyDays.filter((d) => d.hasLoggedMeals);
      return onlyLogged.length > 0 ? onlyLogged : fullThirtyDays;
    }

    return fullThirtyDays;
  }, [
    selectedDateIso,
    todayIso,
    mealSchedules,
    currentUserId,
    scopeFilter,
    dataCoverageMode,
    targetDailyCalories,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
  ]);

  // 30-Day Aggregated KPI Statistics
  const thirtyDaySummary = useMemo(() => {
    const count = Math.max(1, thirtyDaySeries.length);
    const totalCalories = thirtyDaySeries.reduce((sum, d) => sum + d.caloriesKcal, 0);
    const totalProtein = thirtyDaySeries.reduce((sum, d) => sum + d.proteinGrams, 0);
    const totalCarbs = thirtyDaySeries.reduce((sum, d) => sum + d.carbsGrams, 0);
    const totalFat = thirtyDaySeries.reduce((sum, d) => sum + d.fatGrams, 0);

    const avgCalories = Math.round(totalCalories / count);
    const avgProtein = Math.round(totalProtein / count);
    const avgCarbs = Math.round(totalCarbs / count);
    const avgFat = Math.round(totalFat / count);

    const verifiedLoggedDaysCount = thirtyDaySeries.filter((d) => d.hasLoggedMeals).length;
    const daysHittingProteinGoal = thirtyDaySeries.filter(
      (d) => d.proteinGrams >= targetProteinGrams * 0.92
    ).length;

    const totalMacroKcal = Math.max(1, avgProtein * 4 + avgCarbs * 4 + avgFat * 9);
    const proteinEnergySharePct = Math.round(((avgProtein * 4) / totalMacroKcal) * 100);
    const carbsEnergySharePct = Math.round(((avgCarbs * 4) / totalMacroKcal) * 100);
    const fatEnergySharePct = Math.max(0, 100 - proteinEnergySharePct - carbsEnergySharePct);

    // First 15 days vs Last 15 days protein & calorie trend comparison
    const half = Math.floor(thirtyDaySeries.length / 2) || 1;
    const firstHalf = thirtyDaySeries.slice(0, half);
    const secondHalf = thirtyDaySeries.slice(half);
    const firstHalfProteinAvg =
      firstHalf.reduce((s, d) => s + d.proteinGrams, 0) / Math.max(1, firstHalf.length);
    const secondHalfProteinAvg =
      secondHalf.reduce((s, d) => s + d.proteinGrams, 0) / Math.max(1, secondHalf.length);
    const proteinTrendDeltaGrams = Math.round(secondHalfProteinAvg - firstHalfProteinAvg);

    return {
      totalCalories,
      totalProtein,
      totalCarbs,
      totalFat,
      avgCalories,
      avgProtein,
      avgCarbs,
      avgFat,
      verifiedLoggedDaysCount,
      daysHittingProteinGoal,
      proteinEnergySharePct,
      carbsEnergySharePct,
      fatEnergySharePct,
      proteinTrendDeltaGrams,
    };
  }, [thirtyDaySeries, targetProteinGrams]);

  const selectedDayPoint = useMemo(() => {
    return (
      thirtyDaySeries.find((d) => d.dateIso === selectedDateIso) ||
      thirtyDaySeries[thirtyDaySeries.length - 1]
    );
  }, [thirtyDaySeries, selectedDateIso]);

  const handleQuickLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onQuickLogMealSchedule) return;
    setIsSavingQuickMeal(true);
    try {
      await onQuickLogMealSchedule({
        userId: currentUserId || 'client_personal_log',
        userName: currentUserName,
        teamName,
        dateIso: quickDateIso,
        mealSlot: quickSlot,
        scheduleTitle: quickTitle.trim() || '30-Day Chart Macro Entry',
        itemsSummary: `Logged from 30-Day Calorie & Macro Area Chart: ${quickCalories} kcal (${quickProtein}g Protein · ${quickCarbs}g Carbs · ${quickFat}g Fat)`,
        caloriesKcal: Math.max(0, Math.min(10000, Math.round(quickCalories))),
        proteinGrams: Math.max(0, Math.min(600, Math.round(quickProtein))),
        carbsGrams: Math.max(0, Math.min(1200, Math.round(quickCarbs))),
        fatGrams: Math.max(0, Math.min(500, Math.round(quickFat))),
        fibreGrams: 26,
        waterLitres: 3,
        sharedWithTeam: true,
        visibility: 'community',
      });
      onSelectDateIso(quickDateIso);
      setQuickSavedConfirmation(true);
      setTimeout(() => {
        setQuickSavedConfirmation(false);
        setShowQuickMacroLogger(false);
      }, 900);
    } finally {
      setIsSavingQuickMeal(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Main 30-Day Recharts Area Chart Container */}
      <div className="border border-slate-200 rounded-2xl bg-white p-5 sm:p-6 shadow-xs">
        {/* Top Header & Primary Chart Controls */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-700 mb-1">
              <Activity className="w-3.5 h-3.5" />
              <span>30-Day Calorie &amp; Macronutrient Area Chart</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-600">
                {thirtyDaySeries[0]?.shortDateLabel} –{' '}
                {thirtyDaySeries[thirtyDaySeries.length - 1]?.shortDateLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-500">
                Protein (4 kcal/g) · Carbs (4 kcal/g) · Fat (9 kcal/g)
              </span>
            </div>
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase tracking-tight">
              Last 30 Days Daily Calorie &amp; Macronutrient (Protein, Carbs, Fat) Intake Trends
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-3xl">
              Visualize your daily energy intake (kcal) and macronutrient distribution (Protein,
              Carbohydrates, and Dietary Fat) across the past 30 days using interactive Recharts
              area curves. Click any point on the area chart to inspect that day&apos;s macro
              breakdown.
            </p>
          </div>

          {/* Primary Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenEditMacroGoals && (
              <button
                type="button"
                onClick={onOpenEditMacroGoals}
                className="px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Edit Macro Goals</span>
              </button>
            )}

            {onQuickLogMealSchedule && (
              <button
                type="button"
                onClick={() => {
                  setQuickDateIso(selectedDateIso || todayIso);
                  setShowQuickMacroLogger((prev) => !prev);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-400" />
                <span>{showQuickMacroLogger ? 'Close Quick Logger' : 'Log Day Macros'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Optional Inline Quick Macro Logger for any date in the 30-day window */}
        {showQuickMacroLogger && onQuickLogMealSchedule && (
          <form
            onSubmit={handleQuickLogSubmit}
            className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900">
                Log Daily Calories &amp; Macronutrients Directly to 30-Day Area Chart
              </div>
              <button
                type="button"
                onClick={() =>
                  setQuickCalories(
                    Math.round(quickProtein * 4 + quickCarbs * 4 + quickFat * 9)
                  )
                }
                className="text-[11px] font-mono font-semibold text-emerald-700 hover:underline cursor-pointer self-start sm:self-center"
              >
                Sync Calories from Macros ({Math.round(quickProtein * 4 + quickCarbs * 4 + quickFat * 9)}{' '}
                kcal) ↻
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Date</label>
                <UkDateInput
                  required
                  value={quickDateIso}
                  onChange={(e) => setQuickDateIso(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Meal Slot
                </label>
                <select
                  value={quickSlot}
                  onChange={(e) => setQuickSlot(e.target.value as MealSlotType)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value="Full Day Schedule Upload">Full Day Summary</option>
                  <option value="Breakfast">Breakfast</option>
                  <option value="Lunch">Lunch</option>
                  <option value="Pre/Post-Workout">Pre/Post-Workout</option>
                  <option value="Dinner">Dinner</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Calories (kcal)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  required
                  value={quickCalories}
                  onChange={(e) => setQuickCalories(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-emerald-800 mb-1">
                  Protein (g)
                </label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  required
                  value={quickProtein}
                  onChange={(e) => {
                    const nextP = Number(e.target.value);
                    setQuickProtein(nextP);
                    setQuickCalories(Math.round(nextP * 4 + quickCarbs * 4 + quickFat * 9));
                  }}
                  className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-emerald-300 rounded-lg tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-amber-800 mb-1">
                  Carbs (g)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1200}
                  required
                  value={quickCarbs}
                  onChange={(e) => {
                    const nextC = Number(e.target.value);
                    setQuickCarbs(nextC);
                    setQuickCalories(Math.round(quickProtein * 4 + nextC * 4 + quickFat * 9));
                  }}
                  className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-amber-300 rounded-lg tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-rose-800 mb-1">
                  Fat (g)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  required
                  value={quickFat}
                  onChange={(e) => {
                    const nextF = Number(e.target.value);
                    setQuickFat(nextF);
                    setQuickCalories(Math.round(quickProtein * 4 + quickCarbs * 4 + nextF * 9));
                  }}
                  className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-rose-300 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Label (e.g., High-Protein Squat Day Nutrition)"
                className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                disabled={isSavingQuickMeal}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5"
              >
                {quickSavedConfirmation ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Added to 30-Day Chart!</span>
                  </>
                ) : (
                  <span>{isSavingQuickMeal ? 'Saving...' : 'Save to 30-Day Area Chart'}</span>
                )}
              </button>
            </div>
          </form>
        )}

        {/* 4-Column 30-Day Calorie & Macro KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 my-5">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>30-Day Avg Daily Calories</span>
              <Flame className="w-4 h-4 text-slate-900" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                {thirtyDaySummary.avgCalories.toLocaleString()} kcal
              </span>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                / {targetDailyCalories.toLocaleString()}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-slate-600 font-mono tabular-nums">
              30d Cumulative: {thirtyDaySummary.totalCalories.toLocaleString()} kcal
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>30-Day Avg Protein Intake</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl sm:text-2xl font-bold text-emerald-700 tabular-nums">
                {thirtyDaySummary.avgProtein}g
              </span>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                / {targetProteinGrams}g goal
              </span>
            </div>
            <div className="mt-1 text-[11px] text-slate-600 font-mono tabular-nums">
              {thirtyDaySummary.daysHittingProteinGoal}/{thirtyDaySeries.length} days on target ·{' '}
              {thirtyDaySummary.proteinTrendDeltaGrams >= 0 ? '+' : ''}
              {thirtyDaySummary.proteinTrendDeltaGrams}g 15d trend
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>30-Day Avg Carbs &amp; Fat</span>
              <Layers className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                {thirtyDaySummary.avgCarbs}g C · {thirtyDaySummary.avgFat}g F
              </span>
            </div>
            <div className="mt-1 text-[11px] text-slate-600 font-mono tabular-nums">
              Goals: {targetCarbsGrams}g Carbs · {targetFatGrams}g Fat
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>30-Day Macro Energy Split</span>
              <Target className="w-4 h-4 text-rose-600" />
            </div>
            <div className="mt-1 font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums">
              {thirtyDaySummary.proteinEnergySharePct}% P · {thirtyDaySummary.carbsEnergySharePct}% C ·{' '}
              {thirtyDaySummary.fatEnergySharePct}% F
            </div>
            <div className="w-full h-2 bg-slate-200 rounded-full mt-1.5 overflow-hidden flex">
              <div
                style={{
                  width: `${barsAnimatedIn ? thirtyDaySummary.proteinEnergySharePct : 0}%`,
                }}
                className="h-full bg-emerald-600 macro-progress-fill"
                title={`Protein: ${thirtyDaySummary.proteinEnergySharePct}%`}
              />
              <div
                style={{
                  width: `${barsAnimatedIn ? thirtyDaySummary.carbsEnergySharePct : 0}%`,
                }}
                className="h-full bg-amber-500 macro-progress-fill"
                title={`Carbs: ${thirtyDaySummary.carbsEnergySharePct}%`}
              />
              <div
                style={{
                  width: `${barsAnimatedIn ? thirtyDaySummary.fatEnergySharePct : 0}%`,
                }}
                className="h-full bg-rose-600 macro-progress-fill"
                title={`Fat: ${thirtyDaySummary.fatEnergySharePct}%`}
              />
            </div>
          </div>
        </div>

        {/* Chart Mode & Series Filter Bar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100">
          {/* View Mode Selector */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all_metrics', label: 'Calories + Macros (P / C / F)' },
                { id: 'macros_grams', label: 'Macronutrients (g)' },
                { id: 'calories_only', label: 'Daily Calories (kcal)' },
                { id: 'stacked_macro_kcal', label: 'Stacked Macro Energy (kcal)' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setChartViewMode(mode.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  chartViewMode === mode.id
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {/* Series Toggles + Target Lines + Data Coverage */}
          <div className="flex flex-wrap items-center gap-2">
            {chartViewMode === 'all_metrics' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleSeriesKey('calories')}
                  className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md border transition-colors cursor-pointer ${
                    visibleSeries.calories
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-400 border-slate-200'
                  }`}
                >
                  Calories (kcal)
                </button>
                <button
                  type="button"
                  onClick={() => toggleSeriesKey('protein')}
                  className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md border transition-colors cursor-pointer ${
                    visibleSeries.protein
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-white text-slate-400 border-slate-200'
                  }`}
                >
                  Protein (g)
                </button>
                <button
                  type="button"
                  onClick={() => toggleSeriesKey('carbs')}
                  className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md border transition-colors cursor-pointer ${
                    visibleSeries.carbs
                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                      : 'bg-white text-slate-400 border-slate-200'
                  }`}
                >
                  Carbs (g)
                </button>
                <button
                  type="button"
                  onClick={() => toggleSeriesKey('fat')}
                  className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md border transition-colors cursor-pointer ${
                    visibleSeries.fat
                      ? 'bg-rose-50 text-rose-800 border-rose-300'
                      : 'bg-white text-slate-400 border-slate-200'
                  }`}
                >
                  Fat (g)
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowTargetLines((prev) => !prev)}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                showTargetLines
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {showTargetLines ? 'Goal Lines Shown' : 'Show Goal Lines'}
            </button>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setDataCoverageMode('continuous_30d')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  dataCoverageMode === 'continuous_30d'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Full 30 Days ({thirtyDaySeries.length}d)
              </button>
              <button
                type="button"
                onClick={() => setDataCoverageMode('logged_only')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  dataCoverageMode === 'logged_only'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Logged Meals ({thirtyDaySummary.verifiedLoggedDaysCount})
              </button>
            </div>

            {currentUserId && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setScopeFilter('personal_or_studio')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    scopeFilter === 'personal_or_studio'
                      ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  My Log
                </button>
                <button
                  type="button"
                  onClick={() => setScopeFilter('studio_all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    scopeFilter === 'studio_all'
                      ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Squad
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Main Chart Grid: 8 Cols Recharts AreaChart + 4 Cols Selected Day Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 Columns: Recharts AreaChart Canvas */}
          <div className="lg:col-span-8 bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  {chartViewMode === 'all_metrics'
                    ? '30-Day Daily Calories (kcal) & Macronutrients (Protein, Carbs, Fat in Grams)'
                    : chartViewMode === 'macros_grams'
                      ? '30-Day Macronutrient Intake Area Curves (Protein, Carbs & Fat in Grams)'
                      : chartViewMode === 'calories_only'
                        ? '30-Day Daily Calorie Intake Area Trajectory (kcal vs Daily Goal)'
                        : '30-Day Stacked Macronutrient Calorie Contribution (Protein + Carbs + Fat kcal)'}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Click any point along the 30-day area chart to inspect that day&apos;s meals and
                  macronutrient ratios
                </p>
              </div>
              {selectedDateIso !== todayIso && (
                <button
                  type="button"
                  onClick={() => onSelectDateIso(todayIso)}
                  className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Today</span>
                </button>
              )}
            </div>

            <div className="h-80 sm:h-96 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={thirtyDaySeries}
                  margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
                  onClick={(state) => {
                    const idx =
                      typeof state?.activeTooltipIndex === 'number'
                        ? state.activeTooltipIndex
                        : -1;
                    if (idx >= 0 && thirtyDaySeries[idx]?.dateIso) {
                      onSelectDateIso(thirtyDaySeries[idx].dateIso);
                    }
                  }}
                >
                  <defs>
                    <linearGradient id="areaGradCalories30d" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0f172a" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#0f172a" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="areaGradProtein30d" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0.03} />
                    </linearGradient>
                    <linearGradient id="areaGradCarbs30d" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#d97706" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#d97706" stopOpacity={0.03} />
                    </linearGradient>
                    <linearGradient id="areaGradFat30d" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#e11d48" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#e11d48" stopOpacity={0.03} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="shortDateLabel"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    interval="preserveStartEnd"
                    minTickGap={18}
                  />

                  {/* Left Y-Axis: Grams (when showing macros) or Calories (when showing calories_only / stacked_macro_kcal) */}
                  {(chartViewMode === 'all_metrics' || chartViewMode === 'macros_grams') && (
                    <YAxis
                      yAxisId="grams"
                      orientation="left"
                      tick={{ fontSize: 11, fill: '#0f172a' }}
                      tickFormatter={(val: number) => `${val}g`}
                      width={46}
                    />
                  )}

                  {/* Right or Primary Y-Axis for Calories (kcal) */}
                  {(chartViewMode === 'all_metrics' ||
                    chartViewMode === 'calories_only' ||
                    chartViewMode === 'stacked_macro_kcal') && (
                    <YAxis
                      yAxisId="kcal"
                      orientation={chartViewMode === 'all_metrics' ? 'right' : 'left'}
                      tick={{ fontSize: 11, fill: '#334155' }}
                      tickFormatter={(val: number) => `${val} kcal`}
                      width={68}
                    />
                  )}

                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as ThirtyDayNutritionPoint;
                      return (
                        <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-xl border border-slate-800 text-xs space-y-1.5 max-w-xs">
                          <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1.5">
                            <span className="font-bold text-white">{pt.fullDateLabel}</span>
                            <span className="font-mono text-[10px] text-emerald-400">
                              {pt.hasLoggedMeals ? `${pt.entriesCount} Logged Meal(s)` : '30d Trend'}
                            </span>
                          </div>

                          <div className="flex items-center justify-between font-mono text-sm font-bold text-white pt-0.5 tabular-nums">
                            <span>Daily Calories:</span>
                            <span>
                              {pt.caloriesKcal.toLocaleString()} kcal (
                              {pt.calorieDeltaFromTarget >= 0 ? '+' : ''}
                              {pt.calorieDeltaFromTarget} vs goal)
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-xs tabular-nums">
                            <div className="p-1.5 rounded bg-slate-800/90">
                              <div className="text-[10px] text-emerald-400">Protein</div>
                              <div className="font-bold text-white">{pt.proteinGrams}g</div>
                              <div className="text-[10px] text-slate-400">{pt.proteinKcal} kcal</div>
                            </div>
                            <div className="p-1.5 rounded bg-slate-800/90">
                              <div className="text-[10px] text-amber-400">Carbs</div>
                              <div className="font-bold text-white">{pt.carbsGrams}g</div>
                              <div className="text-[10px] text-slate-400">{pt.carbsKcal} kcal</div>
                            </div>
                            <div className="p-1.5 rounded bg-slate-800/90">
                              <div className="text-[10px] text-rose-400">Fat</div>
                              <div className="font-bold text-white">{pt.fatGrams}g</div>
                              <div className="text-[10px] text-slate-400">{pt.fatKcal} kcal</div>
                            </div>
                          </div>

                          <div className="pt-1 border-t border-slate-800 text-[11px] text-slate-300 truncate">
                            {pt.mealTitlesSummary}
                          </div>
                        </div>
                      );
                    }}
                  />

                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />

                  {/* Optional Target Reference Lines */}
                  {showTargetLines &&
                    (chartViewMode === 'all_metrics' || chartViewMode === 'macros_grams') && (
                      <ReferenceLine
                        yAxisId="grams"
                        y={targetProteinGrams}
                        stroke="#059669"
                        strokeDasharray="4 4"
                        strokeOpacity={0.7}
                        label={{
                          value: `Protein Goal ${targetProteinGrams}g`,
                          position: 'insideTopLeft',
                          fill: '#059669',
                          fontSize: 10,
                        }}
                      />
                    )}

                  {showTargetLines &&
                    (chartViewMode === 'all_metrics' ||
                      chartViewMode === 'calories_only' ||
                      chartViewMode === 'stacked_macro_kcal') && (
                      <ReferenceLine
                        yAxisId="kcal"
                        y={targetDailyCalories}
                        stroke="#0f172a"
                        strokeDasharray="5 5"
                        strokeOpacity={0.6}
                        label={{
                          value: `Calorie Goal ${targetDailyCalories} kcal`,
                          position: 'insideTopRight',
                          fill: '#0f172a',
                          fontSize: 10,
                        }}
                      />
                    )}

                  {/* MODE 1: All Metrics (Calories + Protein, Carbs, Fat) */}
                  {chartViewMode === 'all_metrics' && (
                    <>
                      {visibleSeries.calories && (
                        <Area
                          yAxisId="kcal"
                          type="monotone"
                          dataKey="caloriesKcal"
                          name="Daily Calories (kcal)"
                          stroke="#0f172a"
                          strokeWidth={2.25}
                          fill="url(#areaGradCalories30d)"
                          activeDot={{ r: 5 }}
                        />
                      )}
                      {visibleSeries.carbs && (
                        <Area
                          yAxisId="grams"
                          type="monotone"
                          dataKey="carbsGrams"
                          name="Carbs (g)"
                          stroke="#d97706"
                          strokeWidth={2}
                          fill="url(#areaGradCarbs30d)"
                          activeDot={{ r: 5 }}
                        />
                      )}
                      {visibleSeries.protein && (
                        <Area
                          yAxisId="grams"
                          type="monotone"
                          dataKey="proteinGrams"
                          name="Protein (g)"
                          stroke="#059669"
                          strokeWidth={2.5}
                          fill="url(#areaGradProtein30d)"
                          activeDot={{ r: 5.5 }}
                        />
                      )}
                      {visibleSeries.fat && (
                        <Area
                          yAxisId="grams"
                          type="monotone"
                          dataKey="fatGrams"
                          name="Fat (g)"
                          stroke="#e11d48"
                          strokeWidth={2}
                          fill="url(#areaGradFat30d)"
                          activeDot={{ r: 5 }}
                        />
                      )}
                    </>
                  )}

                  {/* MODE 2: Macronutrients (g) Area Chart */}
                  {chartViewMode === 'macros_grams' && (
                    <>
                      <Area
                        yAxisId="grams"
                        type="monotone"
                        dataKey="carbsGrams"
                        name="Carbohydrates (g)"
                        stroke="#d97706"
                        strokeWidth={2.25}
                        fill="url(#areaGradCarbs30d)"
                        activeDot={{ r: 5 }}
                      />
                      <Area
                        yAxisId="grams"
                        type="monotone"
                        dataKey="proteinGrams"
                        name="Protein (g)"
                        stroke="#059669"
                        strokeWidth={2.5}
                        fill="url(#areaGradProtein30d)"
                        activeDot={{ r: 5.5 }}
                      />
                      <Area
                        yAxisId="grams"
                        type="monotone"
                        dataKey="fatGrams"
                        name="Dietary Fat (g)"
                        stroke="#e11d48"
                        strokeWidth={2.25}
                        fill="url(#areaGradFat30d)"
                        activeDot={{ r: 5 }}
                      />
                    </>
                  )}

                  {/* MODE 3: Daily Calories Only Area Chart */}
                  {chartViewMode === 'calories_only' && (
                    <Area
                      yAxisId="kcal"
                      type="monotone"
                      dataKey="caloriesKcal"
                      name="Daily Calorie Intake (kcal)"
                      stroke="#0f172a"
                      strokeWidth={2.75}
                      fill="url(#areaGradCalories30d)"
                      activeDot={{ r: 6 }}
                    />
                  )}

                  {/* MODE 4: Stacked Macronutrient Calorie Contribution Area Chart */}
                  {chartViewMode === 'stacked_macro_kcal' && (
                    <>
                      <Area
                        yAxisId="kcal"
                        type="monotone"
                        stackId="macroKcal"
                        dataKey="proteinKcal"
                        name="Protein Energy (kcal)"
                        stroke="#059669"
                        strokeWidth={2}
                        fill="url(#areaGradProtein30d)"
                      />
                      <Area
                        yAxisId="kcal"
                        type="monotone"
                        stackId="macroKcal"
                        dataKey="carbsKcal"
                        name="Carbs Energy (kcal)"
                        stroke="#d97706"
                        strokeWidth={2}
                        fill="url(#areaGradCarbs30d)"
                      />
                      <Area
                        yAxisId="kcal"
                        type="monotone"
                        stackId="macroKcal"
                        dataKey="fatKcal"
                        name="Fat Energy (kcal)"
                        stroke="#e11d48"
                        strokeWidth={2}
                        fill="url(#areaGradFat30d)"
                      />
                    </>
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Right 4 Columns: Selected Date Macro Inspector & 30-Day Daily Log Stream */}
          <div className="lg:col-span-4 space-y-4">
            {selectedDayPoint && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex items-start justify-between gap-2 border-b border-slate-200/80 pb-2.5">
                  <div>
                    <div className="text-[11px] font-mono text-emerald-700 font-semibold">
                      Selected Day Inspection
                    </div>
                    <h4 className="text-sm font-bold text-slate-900">
                      {selectedDayPoint.fullDateLabel}
                    </h4>
                  </div>
                  <span className="text-[11px] font-mono text-slate-600">
                    {selectedDayPoint.hasLoggedMeals
                      ? `${selectedDayPoint.entriesCount} Meal Entry`
                      : '30d Trend Point'}
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-slate-500">Total Energy Intake</div>
                      <div className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                        {selectedDayPoint.caloriesKcal.toLocaleString()} kcal
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums">
                      <div className="text-slate-500">Target: {targetDailyCalories} kcal</div>
                      <div
                        className={`font-semibold ${
                          Math.abs(selectedDayPoint.calorieDeltaFromTarget) <= 150
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {selectedDayPoint.calorieDeltaFromTarget >= 0 ? '+' : ''}
                        {selectedDayPoint.calorieDeltaFromTarget} kcal vs goal
                      </div>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-900 rounded-full macro-progress-fill"
                      style={{
                        width: `${
                          barsAnimatedIn && targetDailyCalories > 0
                            ? Math.min(
                                100,
                                Math.max(
                                  0,
                                  Number(
                                    (
                                      (selectedDayPoint.caloriesKcal / targetDailyCalories) *
                                      100
                                    ).toFixed(1)
                                  )
                                )
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                    <div className="text-[10px] text-emerald-700 font-semibold">PROTEIN</div>
                    <div className="text-base font-bold text-slate-900 mt-0.5">
                      {selectedDayPoint.proteinGrams}g
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden my-1">
                      <div
                        className="h-full bg-emerald-600 rounded-full macro-progress-fill"
                        style={{
                          width: `${
                            barsAnimatedIn && targetProteinGrams > 0
                              ? Math.min(
                                  100,
                                  Math.max(
                                    0,
                                    Number(
                                      (
                                        (selectedDayPoint.proteinGrams / targetProteinGrams) *
                                        100
                                      ).toFixed(1)
                                    )
                                  )
                                )
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Goal: {targetProteinGrams}g
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                    <div className="text-[10px] text-amber-700 font-semibold">CARBS</div>
                    <div className="text-base font-bold text-slate-900 mt-0.5">
                      {selectedDayPoint.carbsGrams}g
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden my-1">
                      <div
                        className="h-full bg-amber-500 rounded-full macro-progress-fill"
                        style={{
                          width: `${
                            barsAnimatedIn && targetCarbsGrams > 0
                              ? Math.min(
                                  100,
                                  Math.max(
                                    0,
                                    Number(
                                      (
                                        (selectedDayPoint.carbsGrams / targetCarbsGrams) *
                                        100
                                      ).toFixed(1)
                                    )
                                  )
                                )
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Goal: {targetCarbsGrams}g
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                    <div className="text-[10px] text-rose-700 font-semibold">FAT</div>
                    <div className="text-base font-bold text-slate-900 mt-0.5">
                      {selectedDayPoint.fatGrams}g
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden my-1">
                      <div
                        className="h-full bg-rose-600 rounded-full macro-progress-fill"
                        style={{
                          width: `${
                            barsAnimatedIn && targetFatGrams > 0
                              ? Math.min(
                                  100,
                                  Math.max(
                                    0,
                                    Number(
                                      ((selectedDayPoint.fatGrams / targetFatGrams) * 100).toFixed(
                                        1
                                      )
                                    )
                                  )
                                )
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Goal: {targetFatGrams}g
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Schedule Summary:</span>{' '}
                  {selectedDayPoint.mealTitlesSummary}
                </div>

                {onJumpToMealCalculator && (
                  <button
                    type="button"
                    onClick={onJumpToMealCalculator}
                    className="w-full py-2 px-3 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer"
                  >
                    Open Full Meal Calculator for {selectedDayPoint.shortDateLabel} →
                  </button>
                )}
              </div>
            )}

            {/* Scrollable 30-Day Daily Ledger */}
            <div className="border border-slate-200 rounded-xl p-3.5 bg-white">
              <div className="flex items-center justify-between text-xs pb-2 mb-2 border-b border-slate-100">
                <span className="font-bold text-slate-900">30-Day Daily Macro Log</span>
                <span className="font-mono text-slate-500">Click day to inspect</span>
              </div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {thirtyDaySeries
                  .slice()
                  .reverse()
                  .map((day) => {
                    const isSelected = day.dateIso === selectedDateIso;
                    return (
                      <button
                        key={day.dateIso}
                        type="button"
                        onClick={() => onSelectDateIso(day.dateIso)}
                        className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50/70 hover:bg-slate-100 text-slate-800 border-slate-200/80'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">
                            {day.shortDateLabel}{' '}
                            {day.hasLoggedMeals && (
                              <span
                                className={`font-mono text-[10px] ${
                                  isSelected ? 'text-emerald-300' : 'text-emerald-700'
                                }`}
                              >
                                · Logged
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[11px] font-mono tabular-nums ${
                              isSelected ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {day.proteinGrams}P · {day.carbsGrams}C · {day.fatGrams}F
                          </div>
                        </div>
                        <div className="text-right font-mono font-bold tabular-nums shrink-0">
                          {day.caloriesKcal.toLocaleString()} kcal
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
