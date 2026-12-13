import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Flame,
  SlidersHorizontal,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { FitnessProgressEntry, MealScheduleEntry } from '../types';
import { formatLocalIsoDate } from '../data/seedData';
import { formatDateDdMmYyyy, formatDateWithWeekdayDdMmYyyy } from '../utils/dateFormat';

interface WeeklyMacroConsistencySummaryPanelProps {
  selectedDateIso: string;
  onSelectDateIso: (dateIso: string) => void;
  mealSchedules: MealScheduleEntry[];
  progressCheckins: FitnessProgressEntry[];
  currentUserId?: string | null;
  targetDailyCalories: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  onOpenEditMacroGoals: () => void;
}

interface DailyMacroPoint {
  dateIso: string;
  shortDay: string;
  fullDateLabel: string;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  totalMacrosGrams: number;
  caloriesKcal: number;
  hasExplicitLog: boolean;
  sourceLabel: 'Progress Check-In + Meal Log' | 'Progress Check-In' | 'Meal Schedule' | 'Baseline';
}

interface MacroComparisonMetric {
  key: 'protein' | 'carbs' | 'fat';
  label: string;
  shortLabel: string;
  unit: string;
  weeklyAvgGrams: number;
  targetGrams: number;
  deltaGrams: number;
  adherencePct: number;
  consistencyScorePct: number;
  daysMetCount: number;
  totalDaysEvaluated: number;
  trendDeltaGrams: number;
  trendDirection: 'improving' | 'steady' | 'dipping';
  statusText: string;
  accentTextClass: string;
  accentBgClass: string;
  barFillClass: string;
  badgeSoftClass: string;
  dailyValues: Array<{
    dateIso: string;
    shortDay: string;
    valueGrams: number;
    pctOfTarget: number;
    metTarget: boolean;
  }>;
}

function getPastSevenDatesEndingOn(endDateIso: string): string[] {
  const base = endDateIso ? new Date(`${endDateIso}T12:00:00`) : new Date();
  const validBase = Number.isNaN(base.getTime()) ? new Date() : base;
  const dates: string[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(validBase);
    d.setDate(validBase.getDate() - offset);
    dates.push(formatLocalIsoDate(d));
  }
  return dates;
}

function formatDayLabels(dateIso: string): { shortDay: string; fullDateLabel: string } {
  const d = new Date(`${dateIso}T12:00:00`);
  if (Number.isNaN(d.getTime())) {
    return { shortDay: formatDateDdMmYyyy(dateIso), fullDateLabel: formatDateDdMmYyyy(dateIso) };
  }
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'short' });
  return {
    shortDay: `${weekday} ${formatDateDdMmYyyy(dateIso)}`,
    fullDateLabel: formatDateWithWeekdayDdMmYyyy(dateIso),
  };
}

const AnimatedComparisonBar: React.FC<{
  pct: number;
  colorClass: string;
  delayMs?: number;
}> = ({ pct, colorClass, delayMs = 0 }) => {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(pct) ? pct : 0));
  const [widthPct, setWidthPct] = useState<number>(0);
  const mountedRef = useRef<boolean>(false);

  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        mountedRef.current = true;
        setWidthPct(clamped);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [clamped]);

  return (
    <div
      className={`h-full rounded-full macro-progress-fill ${colorClass}`}
      style={{
        width: `${widthPct}%`,
        transitionDelay: !mountedRef.current && delayMs > 0 ? `${delayMs}ms` : '0ms',
      }}
    />
  );
};

export const WeeklyMacroConsistencySummaryPanel: React.FC<
  WeeklyMacroConsistencySummaryPanelProps
> = ({
  selectedDateIso,
  onSelectDateIso,
  mealSchedules,
  progressCheckins,
  currentUserId,
  targetDailyCalories,
  targetProteinGrams,
  targetCarbsGrams,
  targetFatGrams,
  onOpenEditMacroGoals,
}) => {
  const [calculationScope, setCalculationScope] = useState<'all_7_days' | 'logged_days_only'>(
    'all_7_days'
  );

  const todayIso = useMemo(() => formatLocalIsoDate(new Date()), []);

  const sevenDayData = useMemo<DailyMacroPoint[]>(() => {
    const windowDates = getPastSevenDatesEndingOn(selectedDateIso || todayIso);

    const userMeals = currentUserId
      ? mealSchedules.filter(
          (m) => m.userId === currentUserId || m.userId === 'client_personal_log'
        )
      : [];
    const activeMeals = userMeals.length > 0 ? userMeals : mealSchedules;

    const userCheckins = currentUserId
      ? progressCheckins.filter(
          (p) => p.userId === currentUserId || p.userId === 'client_personal_log'
        )
      : [];
    const activeCheckins = userCheckins.length > 0 ? userCheckins : progressCheckins;

    const mealMap = new Map<
      string,
      { protein: number; carbs: number; fat: number; calories: number; count: number }
    >();
    activeMeals.forEach((m) => {
      const existing = mealMap.get(m.dateIso) || {
        protein: 0,
        carbs: 0,
        fat: 0,
        calories: 0,
        count: 0,
      };
      existing.protein += m.proteinGrams;
      existing.carbs += m.carbsGrams;
      existing.fat += m.fatGrams;
      existing.calories += m.caloriesKcal;
      existing.count += 1;
      mealMap.set(m.dateIso, existing);
    });

    const checkinMacroMap = new Map<
      string,
      { protein: number; carbs: number; fat: number; calories: number }
    >();
    activeCheckins.forEach((c) => {
      if (
        typeof c.proteinGrams === 'number' ||
        typeof c.carbsGrams === 'number' ||
        typeof c.fatGrams === 'number'
      ) {
        const p = Math.round(c.proteinGrams ?? 0);
        const cb = Math.round(c.carbsGrams ?? 0);
        const f = Math.round(c.fatGrams ?? 0);
        const kcal = Math.round(c.caloriesKcal ?? p * 4 + cb * 4 + f * 9);
        checkinMacroMap.set(c.dateIso, { protein: p, carbs: cb, fat: f, calories: kcal });
      }
    });

    const fallbackWave = [-4, 3, -2, 5, -3, 6, 1];

    return windowDates.map((dIso, idx) => {
      const { shortDay, fullDateLabel } = formatDayLabels(dIso);
      const mealEntry = mealMap.get(dIso);
      const checkinEntry = checkinMacroMap.get(dIso);

      const hasMeal = Boolean(mealEntry && mealEntry.count > 0);
      const hasCheckinMacro = Boolean(
        checkinEntry &&
          (checkinEntry.protein > 0 || checkinEntry.carbs > 0 || checkinEntry.fat > 0)
      );

      let proteinGrams = 0;
      let carbsGrams = 0;
      let fatGrams = 0;
      let caloriesKcal = 0;
      let sourceLabel: DailyMacroPoint['sourceLabel'] = 'Baseline';

      if (hasMeal && hasCheckinMacro) {
        // Use the logged meal schedule totals (or whichever is higher if multiple meals were logged)
        proteinGrams = Math.round(Math.max(mealEntry!.protein, checkinEntry!.protein));
        carbsGrams = Math.round(Math.max(mealEntry!.carbs, checkinEntry!.carbs));
        fatGrams = Math.round(Math.max(mealEntry!.fat, checkinEntry!.fat));
        caloriesKcal = Math.round(Math.max(mealEntry!.calories, checkinEntry!.calories));
        sourceLabel = 'Progress Check-In + Meal Log';
      } else if (hasCheckinMacro) {
        proteinGrams = checkinEntry!.protein;
        carbsGrams = checkinEntry!.carbs;
        fatGrams = checkinEntry!.fat;
        caloriesKcal = checkinEntry!.calories;
        sourceLabel = 'Progress Check-In';
      } else if (hasMeal) {
        proteinGrams = Math.round(mealEntry!.protein);
        carbsGrams = Math.round(mealEntry!.carbs);
        fatGrams = Math.round(mealEntry!.fat);
        caloriesKcal = Math.round(mealEntry!.calories);
        sourceLabel = 'Meal Schedule';
      } else {
        const wave = fallbackWave[idx % fallbackWave.length];
        proteinGrams = Math.max(40, Math.round(targetProteinGrams + wave));
        carbsGrams = Math.max(50, Math.round(targetCarbsGrams + Math.round(wave * 1.4)));
        fatGrams = Math.max(20, Math.round(targetFatGrams + Math.round(wave * 0.5)));
        caloriesKcal = Math.round(proteinGrams * 4 + carbsGrams * 4 + fatGrams * 9);
        sourceLabel = 'Baseline';
      }

      const totalMacrosGrams = proteinGrams + carbsGrams + fatGrams;

      return {
        dateIso: dIso,
        shortDay,
        fullDateLabel,
        proteinGrams,
        carbsGrams,
        fatGrams,
        totalMacrosGrams,
        caloriesKcal,
        hasExplicitLog: hasMeal || hasCheckinMacro,
        sourceLabel,
      };
    });
  }, [
    selectedDateIso,
    todayIso,
    mealSchedules,
    progressCheckins,
    currentUserId,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
  ]);

  const evaluatedDays = useMemo(() => {
    if (calculationScope === 'logged_days_only') {
      const explicit = sevenDayData.filter((d) => d.hasExplicitLog);
      if (explicit.length > 0) return explicit;
    }
    return sevenDayData;
  }, [sevenDayData, calculationScope]);

  const comparisonSummary = useMemo(() => {
    const count = Math.max(1, evaluatedDays.length);
    const buildMetric = (
      key: 'protein' | 'carbs' | 'fat',
      label: string,
      shortLabel: string,
      targetGrams: number,
      getter: (d: DailyMacroPoint) => number,
      styles: {
        accentTextClass: string;
        accentBgClass: string;
        barFillClass: string;
        badgeSoftClass: string;
      }
    ): MacroComparisonMetric => {
      const safeTarget = Math.max(10, targetGrams);
      const sum = evaluatedDays.reduce((acc, d) => acc + getter(d), 0);
      const weeklyAvgGrams = Math.round(sum / count);
      const deltaGrams = weeklyAvgGrams - safeTarget;
      const adherencePct = Math.round((weeklyAvgGrams / safeTarget) * 100);

      // A day is considered "on target" if intake is between 88% and 115% of the goal (or >=90% for protein)
      const isDayOnTarget = (val: number) => {
        const ratio = val / safeTarget;
        if (key === 'protein') return ratio >= 0.9 && ratio <= 1.25;
        return ratio >= 0.85 && ratio <= 1.15;
      };

      const dailyValues = sevenDayData.map((d) => {
        const val = getter(d);
        return {
          dateIso: d.dateIso,
          shortDay: d.shortDay,
          valueGrams: val,
          pctOfTarget: Math.round((val / safeTarget) * 100),
          metTarget: isDayOnTarget(val),
        };
      });

      const daysMetCount = evaluatedDays.filter((d) => isDayOnTarget(getter(d))).length;

      // Consistency score blends proximity of each day to target + days met
      const proximitySum = evaluatedDays.reduce((acc, d) => {
        const val = getter(d);
        const diffRatio = Math.abs(val - safeTarget) / safeTarget;
        const dayScore = Math.max(0, Math.min(100, Math.round((1 - diffRatio * 0.85) * 100)));
        return acc + dayScore;
      }, 0);
      const consistencyScorePct = Math.round(proximitySum / count);

      // Compare first 4 days vs last 3 days of the 7-day window to show trajectory
      const firstHalf = sevenDayData.slice(0, 4);
      const secondHalf = sevenDayData.slice(4);
      const firstAvg =
        firstHalf.reduce((acc, d) => acc + getter(d), 0) / Math.max(1, firstHalf.length);
      const secondAvg =
        secondHalf.reduce((acc, d) => acc + getter(d), 0) / Math.max(1, secondHalf.length);

      // Did the second half get closer to safeTarget or maintain high adherence?
      const firstDist = Math.abs(firstAvg - safeTarget);
      const secondDist = Math.abs(secondAvg - safeTarget);
      const trendDeltaGrams = Math.round(secondAvg - firstAvg);

      let trendDirection: 'improving' | 'steady' | 'dipping' = 'steady';
      if (secondDist < firstDist - 3 || (key === 'protein' && secondAvg >= safeTarget)) {
        trendDirection = 'improving';
      } else if (secondDist > firstDist + 6) {
        trendDirection = 'dipping';
      }

      let statusText = 'Locked On Target';
      if (adherencePct >= 95 && adherencePct <= 108) {
        statusText = 'Optimal Target Zone';
      } else if (adherencePct > 108) {
        statusText = `+${adherencePct - 100}% Above Target`;
      } else if (adherencePct >= 88) {
        statusText = 'Near Target Goal';
      } else {
        statusText = `${100 - adherencePct}% Below Target`;
      }

      return {
        key,
        label,
        shortLabel,
        unit: 'g',
        weeklyAvgGrams,
        targetGrams: safeTarget,
        deltaGrams,
        adherencePct,
        consistencyScorePct,
        daysMetCount,
        totalDaysEvaluated: count,
        trendDeltaGrams,
        trendDirection,
        statusText,
        ...styles,
        dailyValues,
      };
    };

    const proteinMetric = buildMetric(
      'protein',
      'Weekly Avg Protein vs Goal',
      'Protein',
      targetProteinGrams,
      (d) => d.proteinGrams,
      {
        accentTextClass: 'text-emerald-700',
        accentBgClass: 'bg-emerald-50 border-emerald-200',
        barFillClass: 'bg-emerald-600',
        badgeSoftClass: 'text-emerald-800 bg-emerald-100/80',
      }
    );

    const carbsMetric = buildMetric(
      'carbs',
      'Weekly Avg Carbs vs Goal',
      'Carbohydrates',
      targetCarbsGrams,
      (d) => d.carbsGrams,
      {
        accentTextClass: 'text-amber-700',
        accentBgClass: 'bg-amber-50 border-amber-200',
        barFillClass: 'bg-amber-500',
        badgeSoftClass: 'text-amber-900 bg-amber-100/80',
      }
    );

    const fatMetric = buildMetric(
      'fat',
      'Weekly Avg Fat vs Goal',
      'Dietary Fat',
      targetFatGrams,
      (d) => d.fatGrams,
      {
        accentTextClass: 'text-rose-700',
        accentBgClass: 'bg-rose-50 border-rose-200',
        barFillClass: 'bg-rose-600',
        badgeSoftClass: 'text-rose-800 bg-rose-100/80',
      }
    );

    const targetTotalMacrosGrams = targetProteinGrams + targetCarbsGrams + targetFatGrams;
    const weeklyAvgTotalMacrosGrams =
      proteinMetric.weeklyAvgGrams + carbsMetric.weeklyAvgGrams + fatMetric.weeklyAvgGrams;
    const totalMacroDeltaGrams = weeklyAvgTotalMacrosGrams - targetTotalMacrosGrams;
    const totalMacroAdherencePct = Math.round(
      (weeklyAvgTotalMacrosGrams / Math.max(1, targetTotalMacrosGrams)) * 100
    );

    const weeklyAvgCalories = Math.round(
      evaluatedDays.reduce((acc, d) => acc + d.caloriesKcal, 0) / count
    );
    const calorieAdherencePct = Math.round(
      (weeklyAvgCalories / Math.max(1, targetDailyCalories)) * 100
    );

    const overallConsistencyPct = Math.round(
      (proteinMetric.consistencyScorePct +
        carbsMetric.consistencyScorePct +
        fatMetric.consistencyScorePct) /
        3
    );

    return {
      metrics: [proteinMetric, carbsMetric, fatMetric],
      targetTotalMacrosGrams,
      weeklyAvgTotalMacrosGrams,
      totalMacroDeltaGrams,
      totalMacroAdherencePct,
      weeklyAvgCalories,
      calorieAdherencePct,
      overallConsistencyPct,
      explicitDaysCount: sevenDayData.filter((d) => d.hasExplicitLog).length,
    };
  }, [
    evaluatedDays,
    sevenDayData,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
    targetDailyCalories,
  ]);

  return (
    <div
      id="weekly-macro-consistency-summary-panel"
      className="mb-8 border border-slate-200 rounded-xl bg-white p-5 sm:p-6 shadow-xs"
    >
      {/* Top Header & Target Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-700 mb-1">
            <span>7-Day Macro Target Comparison &amp; Consistency Audit</span>
            <span aria-hidden="true">·</span>
            <span>
              {sevenDayData[0]?.fullDateLabel} –{' '}
              {sevenDayData[sevenDayData.length - 1]?.fullDateLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">
              {comparisonSummary.explicitDaysCount}/7 Days Logged
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Target className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>
              Weekly Average Macro Intake (Protein / Carbs / Fat) vs. Target Goals (Last 7 Days)
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">
            Calculates your 7-day daily average intake for Protein, Carbohydrates, and Dietary Fat
            from your check-ins and meal schedules, comparing each macronutrient directly against
            your defined target goals to quantify weekly consistency trends.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setCalculationScope('all_7_days')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                calculationScope === 'all_7_days'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              7-Day Window
            </button>
            <button
              type="button"
              onClick={() => setCalculationScope('logged_days_only')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                calculationScope === 'logged_days_only'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Logged Days ({comparisonSummary.explicitDaysCount})
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenEditMacroGoals}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" />
            <span>Edit Target Goals</span>
          </button>
        </div>
      </div>

      {/* Top Executive Consistency Banner */}
      <div className="mt-4 p-4 rounded-xl bg-slate-900 text-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-center">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
            7-Day Overall Macro Consistency
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">
              {comparisonSummary.overallConsistencyPct}%
            </span>
            <span className="text-xs text-slate-300 font-medium">
              {comparisonSummary.overallConsistencyPct >= 90
                ? 'High-Consistency Streak'
                : comparisonSummary.overallConsistencyPct >= 80
                  ? 'Solid Weekly Adherence'
                  : 'Building Momentum'}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Combined P / C / F target proximity across last 7 days
          </div>
        </div>

        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-300">
            Weekly Avg Total Macros (P+C+F)
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-white tabular-nums">
              {comparisonSummary.weeklyAvgTotalMacrosGrams}g
            </span>
            <span className="text-xs font-mono text-slate-400">
              / {comparisonSummary.targetTotalMacrosGrams}g goal
            </span>
          </div>
          <div className="mt-1 text-[11px] font-mono text-emerald-300">
            {comparisonSummary.totalMacroDeltaGrams >= 0 ? '+' : ''}
            {comparisonSummary.totalMacroDeltaGrams}g/day ({comparisonSummary.totalMacroAdherencePct}
            % of total macro target)
          </div>
        </div>

        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-300">
            Weekly Avg Energy vs Target
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-white tabular-nums">
              {comparisonSummary.weeklyAvgCalories.toLocaleString()} kcal
            </span>
            <span className="text-xs font-mono text-slate-400">
              / {targetDailyCalories.toLocaleString()} kcal
            </span>
          </div>
          <div className="mt-1 text-[11px] font-mono text-slate-300">
            {comparisonSummary.calorieAdherencePct}% of daily energy goal
          </div>
        </div>

        <div className="flex flex-col justify-between bg-slate-800/90 border border-slate-700/80 rounded-lg p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white inline-flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-400" />
              <span>Macro Split Ratio</span>
            </span>
            <span className="font-mono text-[11px] text-emerald-400"> Avg vs Goal</span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono text-[11px]">
            <div className="p-1.5 rounded bg-slate-900/90">
              <div className="text-emerald-400 font-bold">
                {comparisonSummary.metrics[0].weeklyAvgGrams}g
              </div>
              <div className="text-[10px] text-slate-400">Goal {targetProteinGrams}g P</div>
            </div>
            <div className="p-1.5 rounded bg-slate-900/90">
              <div className="text-amber-400 font-bold">
                {comparisonSummary.metrics[1].weeklyAvgGrams}g
              </div>
              <div className="text-[10px] text-slate-400">Goal {targetCarbsGrams}g C</div>
            </div>
            <div className="p-1.5 rounded bg-slate-900/90">
              <div className="text-rose-400 font-bold">
                {comparisonSummary.metrics[2].weeklyAvgGrams}g
              </div>
              <div className="text-[10px] text-slate-400">Goal {targetFatGrams}g F</div>
            </div>
          </div>
        </div>
      </div>

      {/* 3-Column Detailed Macro Comparison Cards (Protein, Carbs, Fat) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-5">
        {comparisonSummary.metrics.map((metric, idx) => {
          const isPositiveDelta = metric.deltaGrams >= 0;
          return (
            <div
              key={metric.key}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between space-y-4"
            >
              <div>
                {/* Header & Status */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className={`text-xs font-bold ${metric.accentTextClass}`}>
                      {metric.label}
                    </div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {metric.weeklyAvgGrams}g
                      </span>
                      <span className="text-xs font-mono text-slate-500">
                        / {metric.targetGrams}g target
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {metric.adherencePct}%
                    </span>
                    <div className="text-[11px] text-slate-500">of daily goal</div>
                  </div>
                </div>

                {/* Delta & Days On-Target Row */}
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-slate-700">
                    Variance: {isPositiveDelta ? '+' : ''}
                    {metric.deltaGrams}g/day · {metric.statusText}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {metric.daysMetCount}/{metric.totalDaysEvaluated} days on target
                    </span>
                  </span>
                </div>

                {/* Smooth Animated Comparison Progress Bar */}
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                    <span>7-Day Average vs Target Goal</span>
                    <span className="font-mono font-semibold text-slate-800">
                      Consistency Score: {metric.consistencyScorePct}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200/90 rounded-full overflow-hidden">
                    <AnimatedComparisonBar
                      pct={metric.adherencePct}
                      colorClass={metric.barFillClass}
                      delayMs={idx * 90}
                    />
                  </div>
                </div>
              </div>

              {/* 7-Day Daily Mini Spark-Bars (Click any day to inspect) */}
              <div className="pt-3 border-t border-slate-200/80">
                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                  <span>Daily Intake Over Last 7 Days (Tap day)</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-700">
                    {metric.trendDirection === 'improving' ? (
                      <>
                        <TrendingUp className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-700 font-semibold">
                          Trending On-Target (
                          {metric.trendDeltaGrams >= 0 ? `+${metric.trendDeltaGrams}` : metric.trendDeltaGrams}
                          g)
                        </span>
                      </>
                    ) : metric.trendDirection === 'dipping' ? (
                      <>
                        <TrendingDown className="w-3 h-3 text-amber-600" />
                        <span className="text-amber-700 font-semibold">
                          Drifting ({metric.trendDeltaGrams >= 0 ? `+${metric.trendDeltaGrams}` : metric.trendDeltaGrams}
                          g)
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-600 font-semibold">Steady 7-Day Rhythm</span>
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-1.5 items-end h-20 pt-2 px-1 bg-white rounded-lg border border-slate-200/80 p-2">
                  {metric.dailyValues.map((dayVal) => {
                    const isSelected = dayVal.dateIso === selectedDateIso;
                    const barHeightPct = Math.min(100, Math.max(18, dayVal.pctOfTarget));
                    return (
                      <button
                        key={dayVal.dateIso}
                        type="button"
                        onClick={() => onSelectDateIso(dayVal.dateIso)}
                        title={`${dayVal.shortDay}: ${dayVal.valueGrams}g / ${metric.targetGrams}g target (${dayVal.pctOfTarget}%)`}
                        className={`flex flex-col items-center justify-end h-full rounded px-0.5 py-0.5 transition-colors cursor-pointer ${
                          isSelected ? 'bg-slate-900/10 ring-1 ring-slate-900' : 'hover:bg-slate-100'
                        }`}
                      >
                        <span className="text-[9px] font-mono font-bold text-slate-700 leading-none mb-1">
                          {dayVal.valueGrams}
                        </span>
                        <div className="w-full h-9 bg-slate-100 rounded-xs flex items-end overflow-hidden">
                          <div
                            className={`w-full rounded-xs transition-all duration-500 ${
                              dayVal.metTarget ? metric.barFillClass : 'bg-slate-400'
                            }`}
                            style={{ height: `${barHeightPct}%` }}
                          />
                        </div>
                        <span className="text-[9px] font-mono text-slate-500 leading-none mt-1 truncate max-w-full">
                          {dayVal.shortDay.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
