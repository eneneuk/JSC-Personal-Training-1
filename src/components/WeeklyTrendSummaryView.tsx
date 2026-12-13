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
  Plus,
  Scale,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { FitnessProgressEntry, MealScheduleEntry, TeamSquadName } from '../types';
import { formatLocalIsoDate } from '../data/seedData';
import { formatDateDdMmYyyy, formatDateWithWeekdayDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';
import {
  ALL_TEST_DATA_CLEARED_EVENT,
  isGlobalTestDataClearedFlagActive,
} from '../utils/clientGoalMacroProfile';

interface WeeklyTrendSummaryViewProps {
  selectedDateIso: string;
  onSelectDateIso: (dateIso: string) => void;
  mealSchedules: MealScheduleEntry[];
  progressCheckins: FitnessProgressEntry[];
  currentUserId?: string | null;
  currentUserName?: string;
  teamName?: TeamSquadName;
  currentWeightKg: number;
  targetWeightKg: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  targetDailyCalories: number;
  onQuickLogCheckin?: (entry: Omit<FitnessProgressEntry, 'id' | 'createdAt'>) => Promise<void>;
  disableFallbackDemoData?: boolean;
}

interface SevenDayPoint {
  dateIso: string;
  shortLabel: string;
  weekdayLabel: string;
  bodyweightKg: number;
  totalMacrosGrams: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  caloriesKcal: number;
  benchmarkLiftKg: number;
  readinessScore: number;
  checkinNote: string;
  hasCheckinRecord: boolean;
  hasLoggedMeals: boolean;
  hasLoggedWeight: boolean;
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

function formatShortDateLabel(dateIso: string): { shortLabel: string; weekdayLabel: string } {
  return {
    shortLabel: formatDateDdMmYyyy(dateIso),
    weekdayLabel: formatDateWithWeekdayDdMmYyyy(dateIso),
  };
}

function parseMacroMentionFromNote(noteText: string): number | null {
  if (!noteText) return null;
  const match = noteText.match(/(\d{2,4})\s*g\s*total\s*macros/i);
  if (match) {
    const val = Number(match[1]);
    if (val >= 50 && val <= 2500) return val;
  }
  return null;
}

export const WeeklyTrendSummaryView: React.FC<WeeklyTrendSummaryViewProps> = ({
  selectedDateIso,
  onSelectDateIso,
  mealSchedules,
  progressCheckins,
  currentUserId,
  currentUserName = 'Club Member',
  teamName = 'Iron Barbell Squad',
  currentWeightKg,
  targetWeightKg,
  targetProteinGrams,
  targetCarbsGrams,
  targetFatGrams,
  targetDailyCalories,
  onQuickLogCheckin,
  disableFallbackDemoData = false,
}) => {
  const [chartMode, setChartMode] = useState<
    'weight_and_total_macros' | 'macro_breakdown_area' | 'bodyweight_only'
  >('weight_and_total_macros');
  const [showTargetLines, setShowTargetLines] = useState<boolean>(true);
  const [showQuickCheckinForm, setShowQuickCheckinForm] = useState<boolean>(false);
  const [clearedTick, setClearedTick] = useState<number>(0);

  useEffect(() => {
    const bump = () => setClearedTick((t) => t + 1);
    window.addEventListener(ALL_TEST_DATA_CLEARED_EVENT, bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(ALL_TEST_DATA_CLEARED_EVENT, bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  const effectiveDisableFallback = Boolean(
    disableFallbackDemoData || isGlobalTestDataClearedFlagActive()
  );

  // Quick Check-In Logger Form State
  const [quickWeightKg, setQuickWeightKg] = useState<number>(
    effectiveDisableFallback ? currentWeightKg || 0 : currentWeightKg || 81
  );
  const [quickProteinG, setQuickProteinG] = useState<number>(
    effectiveDisableFallback ? targetProteinGrams || 0 : targetProteinGrams || 180
  );
  const [quickCarbsG, setQuickCarbsG] = useState<number>(
    effectiveDisableFallback ? targetCarbsGrams || 0 : targetCarbsGrams || 230
  );
  const [quickFatG, setQuickFatG] = useState<number>(
    effectiveDisableFallback ? targetFatGrams || 0 : targetFatGrams || 68
  );
  const [quickLiftKg, setQuickLiftKg] = useState<number>(effectiveDisableFallback ? 0 : 155);
  const [isSavingQuickCheckin, setIsSavingQuickCheckin] = useState<boolean>(false);
  const [quickSavedConfirmation, setQuickSavedConfirmation] = useState<boolean>(false);

  const todayIso = useMemo(() => formatLocalIsoDate(new Date()), []);
  const targetTotalMacrosGrams = targetProteinGrams + targetCarbsGrams + targetFatGrams;

  const sevenDaySeries = useMemo<SevenDayPoint[]>(() => {
    const windowDates = getPastSevenDatesEndingOn(selectedDateIso || todayIso);

    // Filter user check-ins if user has personal check-ins, otherwise merge/fall back to historical studio check-ins
    const userCheckins = currentUserId
      ? progressCheckins.filter(
          (p) => p.userId === currentUserId || p.userId === 'client_personal_log'
        )
      : [];
    const activeCheckins = (
      userCheckins.length >= 3
        ? userCheckins
        : [...progressCheckins, ...userCheckins]
    )
      .slice()
      .sort((a, b) => a.dateIso.localeCompare(b.dateIso));

    // Filter user meals if user has personal meal logs, otherwise merge/fall back to studio schedules
    const userMeals = currentUserId
      ? mealSchedules.filter(
          (m) => m.userId === currentUserId || m.userId === 'client_personal_log'
        )
      : [];
    const activeMeals = userMeals.length > 0 ? [...mealSchedules, ...userMeals] : mealSchedules;

    // Aggregate meals by dateIso
    const mealMap = new Map<
      string,
      { protein: number; carbs: number; fat: number; calories: number; count: number }
    >();
    activeMeals.forEach((m) => {
      const prev = mealMap.get(m.dateIso) || {
        protein: 0,
        carbs: 0,
        fat: 0,
        calories: 0,
        count: 0,
      };
      // If multiple entries exist for same date, prefer latest or accumulate slots
      if (m.mealSlot === 'Full Day Schedule Upload' && prev.count > 0) {
        prev.protein = m.proteinGrams;
        prev.carbs = m.carbsGrams;
        prev.fat = m.fatGrams;
        prev.calories = m.caloriesKcal;
      } else {
        prev.protein += m.proteinGrams;
        prev.carbs += m.carbsGrams;
        prev.fat += m.fatGrams;
        prev.calories += m.caloriesKcal;
      }
      prev.count += 1;
      mealMap.set(m.dateIso, prev);
    });

    // Map historical progress check-ins by dateIso (latest check-in for a given date wins)
    const checkinMap = new Map<string, FitnessProgressEntry>();
    activeCheckins.forEach((c) => {
      checkinMap.set(c.dateIso, c);
    });

    // Build known weight anchors from historical progress check-ins for smooth interpolation
    const anchorWeights: Array<{ idx: number; weight: number }> = [];
    windowDates.forEach((dIso, idx) => {
      const checkin = checkinMap.get(dIso);
      if (checkin && checkin.bodyweightKg > 0) {
        anchorWeights.push({ idx, weight: Number(checkin.bodyweightKg.toFixed(1)) });
      }
    });

    const baseWeight = currentWeightKg > 0 ? currentWeightKg : 82;

    return windowDates.map((dIso, idx) => {
      const { shortLabel, weekdayLabel } = formatShortDateLabel(dIso);
      const checkin = checkinMap.get(dIso);
      const mealEntry = mealMap.get(dIso);

      // 1. Body Weight from historical progress check-in data
      let dayWeight = checkin && checkin.bodyweightKg > 0 ? Number(checkin.bodyweightKg.toFixed(1)) : undefined;
      const hasLoggedWeight = typeof dayWeight === 'number';

      if (typeof dayWeight !== 'number') {
        if (anchorWeights.length >= 2) {
          const before = [...anchorWeights].reverse().find((a) => a.idx < idx);
          const after = anchorWeights.find((a) => a.idx > idx);
          if (before && after) {
            const ratio = (idx - before.idx) / (after.idx - before.idx);
            dayWeight = Number(
              (before.weight + ratio * (after.weight - before.weight)).toFixed(1)
            );
          } else if (before) {
            dayWeight = before.weight;
          } else if (after) {
            dayWeight = after.weight;
          }
        } else if (anchorWeights.length === 1) {
          const single = anchorWeights[0];
          const drift = (single.idx - idx) * 0.15;
          dayWeight = Number((single.weight + drift).toFixed(1));
        } else if (effectiveDisableFallback) {
          dayWeight = 0;
        } else {
          const direction =
            targetWeightKg < baseWeight ? 0.15 : targetWeightKg > baseWeight ? -0.15 : 0;
          dayWeight = Number((baseWeight + (6 - idx) * direction).toFixed(1));
        }
      }

      // 2. Total Macro Intake & P/C/F from historical progress check-ins (and correlated meal schedules)
      const hasCheckinMacros = Boolean(
        checkin &&
          (typeof checkin.proteinGrams === 'number' ||
            typeof checkin.carbsGrams === 'number' ||
            typeof checkin.fatGrams === 'number' ||
            typeof checkin.totalMacrosGrams === 'number')
      );
      const hasLoggedMeals = Boolean(mealEntry && mealEntry.count > 0);
      const waveOffsets = [-6, 4, -3, 8, -5, 10, 0];
      const delta = waveOffsets[idx % waveOffsets.length];

      let proteinGrams = 0;
      let carbsGrams = 0;
      let fatGrams = 0;
      let caloriesKcal = 0;

      if (hasCheckinMacros && checkin) {
        proteinGrams = Math.round(checkin.proteinGrams ?? mealEntry?.protein ?? targetProteinGrams);
        carbsGrams = Math.round(checkin.carbsGrams ?? mealEntry?.carbs ?? targetCarbsGrams);
        fatGrams = Math.round(checkin.fatGrams ?? mealEntry?.fat ?? targetFatGrams);
        caloriesKcal = Math.round(
          checkin.caloriesKcal ??
            mealEntry?.calories ??
            proteinGrams * 4 + carbsGrams * 4 + fatGrams * 9
        );
      } else if (hasLoggedMeals && mealEntry) {
        proteinGrams = Math.round(mealEntry.protein);
        carbsGrams = Math.round(mealEntry.carbs);
        fatGrams = Math.round(mealEntry.fat);
        caloriesKcal = Math.round(mealEntry.calories);
      } else {
        const noteMacroTotal = checkin ? parseMacroMentionFromNote(checkin.note) : null;
        if (noteMacroTotal) {
          proteinGrams = Math.round(noteMacroTotal * 0.38);
          carbsGrams = Math.round(noteMacroTotal * 0.48);
          fatGrams = Math.max(20, noteMacroTotal - proteinGrams - carbsGrams);
          caloriesKcal = Math.round(proteinGrams * 4 + carbsGrams * 4 + fatGrams * 9);
        } else if (
          effectiveDisableFallback ||
          (targetProteinGrams <= 0 && targetCarbsGrams <= 0 && targetFatGrams <= 0)
        ) {
          proteinGrams = 0;
          carbsGrams = 0;
          fatGrams = 0;
          caloriesKcal = 0;
        } else {
          proteinGrams = Math.max(40, Math.round(targetProteinGrams + delta));
          carbsGrams = Math.max(50, Math.round(targetCarbsGrams + delta * 1.5));
          fatGrams = Math.max(20, Math.round(targetFatGrams + Math.round(delta * 0.4)));
          caloriesKcal = Math.round(proteinGrams * 4 + carbsGrams * 4 + fatGrams * 9);
        }
      }

      const totalMacrosGrams =
        checkin?.totalMacrosGrams && checkin.totalMacrosGrams > 0 && !hasLoggedMeals
          ? Math.round(checkin.totalMacrosGrams)
          : proteinGrams + carbsGrams + fatGrams;

      return {
        dateIso: dIso,
        shortLabel,
        weekdayLabel,
        bodyweightKg: dayWeight!,
        totalMacrosGrams,
        proteinGrams,
        carbsGrams,
        fatGrams,
        caloriesKcal,
        benchmarkLiftKg: checkin?.benchmarkLiftKg ?? (effectiveDisableFallback ? 0 : 150),
        readinessScore: checkin?.readinessScore ?? (effectiveDisableFallback ? 0 : 8),
        checkinNote:
          checkin?.note ||
          (effectiveDisableFallback
            ? 'No check-in logged yet'
            : `Historical check-in: ${dayWeight!.toFixed(1)}kg bodyweight · ${totalMacrosGrams}g total macros (${proteinGrams}P / ${carbsGrams}C / ${fatGrams}F)`),
        hasCheckinRecord: Boolean(checkin),
        hasLoggedMeals,
        hasLoggedWeight,
      };
    });
  }, [
    selectedDateIso,
    todayIso,
    mealSchedules,
    progressCheckins,
    currentUserId,
    currentWeightKg,
    targetWeightKg,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
    effectiveDisableFallback,
    clearedTick,
  ]);

  const summaryStats = useMemo(() => {
    const first = sevenDaySeries[0];
    const last = sevenDaySeries[sevenDaySeries.length - 1];
    const weightChangeKg =
      first && last ? Number((last.bodyweightKg - first.bodyweightKg).toFixed(1)) : 0;

    const count = Math.max(1, sevenDaySeries.length);
    const avgTotalMacros = Math.round(
      sevenDaySeries.reduce((sum, d) => sum + d.totalMacrosGrams, 0) / count
    );
    const avgProtein = Math.round(
      sevenDaySeries.reduce((sum, d) => sum + d.proteinGrams, 0) / count
    );
    const avgCarbs = Math.round(
      sevenDaySeries.reduce((sum, d) => sum + d.carbsGrams, 0) / count
    );
    const avgFat = Math.round(sevenDaySeries.reduce((sum, d) => sum + d.fatGrams, 0) / count);
    const avgCalories = Math.round(
      sevenDaySeries.reduce((sum, d) => sum + d.caloriesKcal, 0) / count
    );

    const minWeight = Math.min(...sevenDaySeries.map((d) => d.bodyweightKg), targetWeightKg);
    const maxWeight = Math.max(...sevenDaySeries.map((d) => d.bodyweightKg), targetWeightKg);
    const checkinsCount = sevenDaySeries.filter((d) => d.hasCheckinRecord).length;

    return {
      startWeightKg: first?.bodyweightKg ?? currentWeightKg,
      endWeightKg: last?.bodyweightKg ?? currentWeightKg,
      weightChangeKg,
      avgTotalMacros,
      avgProtein,
      avgCarbs,
      avgFat,
      avgCalories,
      checkinsCount,
      weightDomainMin: Math.floor(minWeight - 1.5),
      weightDomainMax: Math.ceil(maxWeight + 1.5),
    };
  }, [sevenDaySeries, currentWeightKg, targetWeightKg]);

  const handleQuickLogCheckinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onQuickLogCheckin) return;
    setIsSavingQuickCheckin(true);
    try {
      const totalMacros = Math.round(quickProteinG + quickCarbsG + quickFatG);
      const kcal = Math.round(quickProteinG * 4 + quickCarbsG * 4 + quickFatG * 9);
      await onQuickLogCheckin({
        userId: currentUserId || 'client_personal_log',
        userName: currentUserName,
        teamName,
        dateIso: selectedDateIso || todayIso,
        bodyweightKg: Math.max(30, Math.min(300, Math.round(quickWeightKg))),
        benchmarkLiftKg: Math.max(0, Math.min(500, Math.round(quickLiftKg))),
        fiveKmTimeSeconds: 1440,
        weeklySessionsCount: 4,
        readinessScore: 9,
        proteinGrams: Math.round(quickProteinG),
        carbsGrams: Math.round(quickCarbsG),
        fatGrams: Math.round(quickFatG),
        totalMacrosGrams: totalMacros,
        caloriesKcal: kcal,
        note: `7-Day Check-In Log: ${quickWeightKg}kg BW · ${totalMacros}g total macros (${quickProteinG}g P / ${quickCarbsG}g C / ${quickFatG}g F)`,
        sharedWithTeam: true,
        visibility: 'community',
      });
      setQuickSavedConfirmation(true);
      window.setTimeout(() => {
        setQuickSavedConfirmation(false);
        setShowQuickCheckinForm(false);
      }, 900);
    } finally {
      setIsSavingQuickCheckin(false);
    }
  };

  const hasAnyRealTrendData = sevenDaySeries.some(
    (d) => d.hasCheckinRecord || d.hasLoggedMeals || d.hasLoggedWeight
  );

  if (effectiveDisableFallback && !hasAnyRealTrendData) {
    return (
      <div
        id="seven-day-weight-macro-area-chart"
        className="mb-8 border border-slate-200 rounded-xl bg-white p-6 shadow-xs text-center space-y-1.5"
      >
        <h3 className="text-base font-bold text-slate-900">
          7-Day Body Weight &amp; Total Macro Intake Trend
        </h3>
        <p className="text-xs text-slate-500">
          No body weight check-ins or nutrition logs recorded yet.
        </p>
      </div>
    );
  }

  return (
    <div
      id="seven-day-weight-macro-area-chart"
      className="mb-8 border border-slate-200 rounded-xl bg-white p-5 sm:p-6 shadow-xs"
    >
      {/* Header Row & Interactive Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-700 mb-1">
            <span>7-Day Historical Progress Check-In Area Chart</span>
            <span aria-hidden="true">·</span>
            <span>
              {sevenDaySeries[0]?.weekdayLabel} –{' '}
              {sevenDaySeries[sevenDaySeries.length - 1]?.weekdayLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">
              {summaryStats.checkinsCount} Check-In Records Active
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>
              7-Day Body Weight &amp; Total Macro Intake Trend (Recharts AreaChart)
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">
            Visualizes your 7-day trajectory for Body Weight (kg) alongside Total Macro Intake (g =
            Protein + Carbs + Fat) pulled from your historical progress check-in data and daily
            nutrition logs.
          </p>
        </div>

        {/* Interactive Mode Switcher & Target Reference Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setChartMode('weight_and_total_macros')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                chartMode === 'weight_and_total_macros'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Body Weight + Total Macros
            </button>
            <button
              type="button"
              onClick={() => setChartMode('macro_breakdown_area')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                chartMode === 'macro_breakdown_area'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              P / C / F + Weight Areas
            </button>
            <button
              type="button"
              onClick={() => setChartMode('bodyweight_only')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                chartMode === 'bodyweight_only'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Body Weight Focus
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowTargetLines((prev) => !prev)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              showTargetLines
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {showTargetLines ? 'Targets Shown' : 'Show Targets'}
          </button>

          {onQuickLogCheckin && (
            <button
              type="button"
              onClick={() => setShowQuickCheckinForm((prev) => !prev)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-400" />
              <span>Log Check-In</span>
            </button>
          )}

          {selectedDateIso !== todayIso && (
            <button
              type="button"
              onClick={() => onSelectDateIso(todayIso)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Reset to Today</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Quick Progress Check-In Logger (when toggled) */}
      {showQuickCheckinForm && onQuickLogCheckin && (
        <form
          onSubmit={handleQuickLogCheckinSubmit}
          className="mt-4 p-4 rounded-xl bg-slate-900 text-white border border-slate-800 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                Historical Progress Check-In Snapshot ({selectedDateIso || todayIso})
              </span>
              <h4 className="text-sm font-bold text-white">
                Log Body Weight &amp; Daily Macro Intake to 7-Day AreaChart
              </h4>
            </div>
            <span className="text-xs font-mono text-slate-300">
              Total Macros: {Math.round(quickProteinG + quickCarbsG + quickFatG)}g
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <div>
              <label className="block text-[10px] font-mono text-slate-300">DATE</label>
              <UkDateInput
                value={selectedDateIso || todayIso}
                onChange={(e) => onSelectDateIso(e.target.value)}
                className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono bg-slate-800 border border-slate-700 rounded text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-emerald-300">
                BODY WEIGHT (kg)
              </label>
              <input
                type="number"
                min={30}
                max={300}
                value={quickWeightKg}
                onChange={(e) => setQuickWeightKg(Number(e.target.value))}
                className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono font-bold bg-slate-800 border border-slate-700 rounded text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-emerald-300">PROTEIN (g)</label>
              <input
                type="number"
                min={10}
                max={500}
                value={quickProteinG}
                onChange={(e) => setQuickProteinG(Number(e.target.value))}
                className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono font-bold bg-slate-800 border border-slate-700 rounded text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-amber-300">CARBS (g)</label>
              <input
                type="number"
                min={10}
                max={1000}
                value={quickCarbsG}
                onChange={(e) => setQuickCarbsG(Number(e.target.value))}
                className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono font-bold bg-slate-800 border border-slate-700 rounded text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-rose-300">FAT (g)</label>
              <input
                type="number"
                min={5}
                max={400}
                value={quickFatG}
                onChange={(e) => setQuickFatG(Number(e.target.value))}
                className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono font-bold bg-slate-800 border border-slate-700 rounded text-white"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={isSavingQuickCheckin}
                className="w-full py-1.5 px-3 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded font-mono transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
              >
                {quickSavedConfirmation ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Saved!</span>
                  </>
                ) : (
                  <span>{isSavingQuickCheckin ? 'Saving...' : 'Save Check-In'}</span>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 4-Column 7-Day Check-In Trend KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 my-5">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>7-Day Body Weight Trend</span>
            <Scale className="w-4 h-4 text-slate-700" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
              {summaryStats.endWeightKg.toFixed(1)} kg
            </span>
            <span
              className={`text-xs font-mono font-semibold inline-flex items-center gap-0.5 ${
                summaryStats.weightChangeKg <= 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {summaryStats.weightChangeKg <= 0 ? (
                <TrendingDown className="w-3.5 h-3.5" />
              ) : (
                <TrendingUp className="w-3.5 h-3.5" />
              )}
              {summaryStats.weightChangeKg > 0 ? '+' : ''}
              {summaryStats.weightChangeKg.toFixed(1)} kg
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            Start: {summaryStats.startWeightKg.toFixed(1)}kg · Goal: {targetWeightKg}kg
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>7-Day Avg Total Macro Intake</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
              {summaryStats.avgTotalMacros}g
            </span>
            <span className="text-xs font-mono text-slate-500">
              / {targetTotalMacrosGrams}g target
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            {summaryStats.avgTotalMacros - targetTotalMacrosGrams >= 0 ? '+' : ''}
            {summaryStats.avgTotalMacros - targetTotalMacrosGrams}g/day vs combined P+C+F goal
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>7-Day Avg Macro Split (P / C / F)</span>
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5 font-mono">
            <span className="text-base font-bold text-emerald-700 tabular-nums">
              {summaryStats.avgProtein}P
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-base font-bold text-amber-700 tabular-nums">
              {summaryStats.avgCarbs}C
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-base font-bold text-rose-700 tabular-nums">
              {summaryStats.avgFat}F
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            Goal: {targetProteinGrams}P · {targetCarbsGrams}C · {targetFatGrams}F
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>7-Day Avg Energy From Check-Ins</span>
            <Flame className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
              {summaryStats.avgCalories.toLocaleString()} kcal
            </span>
            <span className="text-xs font-mono text-slate-500">
              / {targetDailyCalories} kcal
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            {Math.round((summaryStats.avgCalories / Math.max(1, targetDailyCalories)) * 100)}% of
            daily energy goal
          </div>
        </div>
      </div>

      {/* Recharts 7-Day AreaChart Canvas */}
      <div className="w-full h-80 sm:h-96 bg-white border border-slate-200/80 rounded-xl p-3 sm:p-4">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={sevenDaySeries}
            margin={{ top: 14, right: 18, left: 4, bottom: 8 }}
            onClick={(state) => {
              const idx =
                typeof state?.activeTooltipIndex === 'number'
                  ? state.activeTooltipIndex
                  : -1;
              if (idx >= 0 && sevenDaySeries[idx]?.dateIso) {
                onSelectDateIso(sevenDaySeries[idx].dateIso);
              }
            }}
          >
            <defs>
              <linearGradient id="gradTotalMacros7d" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#d4af37" stopOpacity={0.38} />
                <stop offset="95%" stopColor="#d4af37" stopOpacity={0.04} />
              </linearGradient>
              <linearGradient id="gradBodyweight7d" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#090806" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#090806" stopOpacity={0.03} />
              </linearGradient>
              <linearGradient id="gradProtein7d" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#d4af37" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#d4af37" stopOpacity={0.03} />
              </linearGradient>
              <linearGradient id="gradCarbs7d" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#b48608" stopOpacity={0.32} />
                <stop offset="95%" stopColor="#b48608" stopOpacity={0.03} />
              </linearGradient>
              <linearGradient id="gradFat7d" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#6b4c04" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#6b4c04" stopOpacity={0.03} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd1" />
            <XAxis
              dataKey="shortLabel"
              tick={{ fontSize: 12, fill: '#4a4236', fontWeight: 600 }}
              axisLine={{ stroke: '#d4c8b2' }}
              tickLine={{ stroke: '#d4c8b2' }}
            />

            {chartMode !== 'bodyweight_only' && (
              <YAxis
                yAxisId="macros"
                orientation="left"
                tick={{ fontSize: 11, fill: '#8c6505', fontWeight: 600 }}
                axisLine={{ stroke: '#d4c8b2' }}
                tickLine={{ stroke: '#d4c8b2' }}
                unit="g"
                width={52}
              />
            )}

            <YAxis
              yAxisId="weight"
              orientation={chartMode === 'bodyweight_only' ? 'left' : 'right'}
              domain={[summaryStats.weightDomainMin, summaryStats.weightDomainMax]}
              tick={{ fontSize: 11, fill: '#090806', fontWeight: 700 }}
              axisLine={{ stroke: '#9c8f79' }}
              tickLine={{ stroke: '#9c8f79' }}
              unit="kg"
              width={54}
            />

            <Tooltip
              contentStyle={{
                backgroundColor: '#090806',
                borderColor: '#d4af37',
                borderRadius: '0.75rem',
                color: '#ffffff',
                fontSize: '12px',
              }}
              labelStyle={{ color: '#fbbf24', fontWeight: 700, marginBottom: '4px' }}
              formatter={(value: unknown, name: unknown) => {
                const num = Number(value);
                const label = String(name);
                if (label.includes('Body Weight') || label.includes('Bodyweight')) {
                  return [`${num.toFixed(1)} kg`, label];
                }
                return [`${Math.round(num)} g`, label];
              }}
              labelFormatter={(_label, payload) => {
                const point = payload?.[0]?.payload as SevenDayPoint | undefined;
                if (!point) return String(_label);
                return `${point.weekdayLabel} · ${point.caloriesKcal} kcal (${point.proteinGrams}g P / ${point.carbsGrams}g C / ${point.fatGrams}g F)`;
              }}
            />

            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} iconType="circle" />

            {/* Optional Target Reference Lines */}
            {showTargetLines && chartMode === 'weight_and_total_macros' && (
              <ReferenceLine
                yAxisId="macros"
                y={targetTotalMacrosGrams}
                stroke="#b48608"
                strokeDasharray="4 4"
                strokeOpacity={0.65}
                label={{
                  value: `Target Total Macros ${targetTotalMacrosGrams}g`,
                  position: 'insideTopLeft',
                  fill: '#8c6505',
                  fontSize: 10,
                }}
              />
            )}

            {showTargetLines && chartMode === 'macro_breakdown_area' && (
              <ReferenceLine
                yAxisId="macros"
                y={targetProteinGrams}
                stroke="#b48608"
                strokeDasharray="4 4"
                strokeOpacity={0.6}
                label={{
                  value: `Protein Goal ${targetProteinGrams}g`,
                  position: 'insideTopLeft',
                  fill: '#8c6505',
                  fontSize: 10,
                }}
              />
            )}

            {showTargetLines && (
              <ReferenceLine
                yAxisId="weight"
                y={targetWeightKg}
                stroke="#090806"
                strokeDasharray="5 5"
                strokeOpacity={0.55}
                label={{
                  value: `Goal Weight ${targetWeightKg}kg`,
                  position: 'insideBottomRight',
                  fill: '#090806',
                  fontSize: 10,
                }}
              />
            )}

            {/* Total Macro Intake Area (Protein + Carbs + Fat combined) */}
            {chartMode === 'weight_and_total_macros' && (
              <Area
                yAxisId="macros"
                type="monotone"
                dataKey="totalMacrosGrams"
                name="Total Macro Intake (P+C+F g)"
                stroke="#d4af37"
                strokeWidth={2.75}
                fill="url(#gradTotalMacros7d)"
                dot={{ r: 4, fill: '#d4af37', strokeWidth: 1.5, stroke: '#ffffff' }}
                activeDot={{ r: 6 }}
              />
            )}

            {/* Individual P / C / F Areas when breakdown mode is selected */}
            {chartMode === 'macro_breakdown_area' && (
              <>
                <Area
                  yAxisId="macros"
                  type="monotone"
                  dataKey="carbsGrams"
                  name="Carbs (g)"
                  stroke="#b48608"
                  strokeWidth={2.25}
                  fill="url(#gradCarbs7d)"
                  dot={{ r: 3.5, fill: '#b48608', strokeWidth: 1.5, stroke: '#ffffff' }}
                  activeDot={{ r: 5.5 }}
                />
                <Area
                  yAxisId="macros"
                  type="monotone"
                  dataKey="proteinGrams"
                  name="Protein (g)"
                  stroke="#d4af37"
                  strokeWidth={2.5}
                  fill="url(#gradProtein7d)"
                  dot={{ r: 3.5, fill: '#d4af37', strokeWidth: 1.5, stroke: '#ffffff' }}
                  activeDot={{ r: 5.5 }}
                />
                <Area
                  yAxisId="macros"
                  type="monotone"
                  dataKey="fatGrams"
                  name="Fat (g)"
                  stroke="#6b4c04"
                  strokeWidth={2.25}
                  fill="url(#gradFat7d)"
                  dot={{ r: 3.5, fill: '#6b4c04', strokeWidth: 1.5, stroke: '#ffffff' }}
                  activeDot={{ r: 5.5 }}
                />
              </>
            )}

            {/* Body Weight (kg) Area from Historical Progress Check-Ins */}
            <Area
              yAxisId="weight"
              type="monotone"
              dataKey="bodyweightKg"
              name="Body Weight (kg)"
              stroke="#090806"
              strokeWidth={3}
              fill="url(#gradBodyweight7d)"
              dot={{ r: 4.5, fill: '#090806', strokeWidth: 2, stroke: '#ffffff' }}
              activeDot={{ r: 6.5 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* 7-Day Historical Progress Check-In Daily Cards Strip */}
      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 mb-2">
          <span>
            Historical 7-Day Check-In Breakdown (Click any day to inspect check-in weight &amp;
            total macros)
          </span>
          <span className="font-mono">Selected Date: {formatDateDdMmYyyy(selectedDateIso)}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {sevenDaySeries.map((day) => {
            const isSelected = day.dateIso === selectedDateIso;
            return (
              <button
                key={day.dateIso}
                type="button"
                onClick={() => onSelectDateIso(day.dateIso)}
                className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span>{day.shortLabel}</span>
                  <span
                    className={`font-mono ${
                      isSelected ? 'text-emerald-300' : 'text-slate-900 font-bold'
                    }`}
                  >
                    {day.bodyweightKg.toFixed(1)}kg
                  </span>
                </div>
                <div
                  className={`mt-1 text-[11px] font-mono font-semibold ${
                    isSelected ? 'text-white' : 'text-emerald-700'
                  }`}
                >
                  {day.totalMacrosGrams}g Macros
                </div>
                <div
                  className={`mt-0.5 text-[10px] font-mono ${
                    isSelected ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {day.proteinGrams}P · {day.carbsGrams}C · {day.fatGrams}F
                </div>
                <div
                  className={`mt-0.5 text-[10px] font-mono ${
                    isSelected ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {day.caloriesKcal} kcal · {day.benchmarkLiftKg}kg Lift
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
