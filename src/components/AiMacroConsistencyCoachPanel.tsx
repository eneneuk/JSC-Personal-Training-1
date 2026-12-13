import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Flame,
  MessageSquare,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  FitnessProgressEntry,
  MealScheduleEntry,
  MealSlotType,
  MemberGoal,
  TeamSquadName,
} from '../types';
import { formatLocalIsoDate } from '../data/seedData';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import {
  ALL_TEST_DATA_CLEARED_EVENT,
  isGlobalTestDataClearedFlagActive,
} from '../utils/clientGoalMacroProfile';

interface AiMacroConsistencyCoachPanelProps {
  selectedDateIso: string;
  mealSchedules: MealScheduleEntry[];
  progressCheckins: FitnessProgressEntry[];
  currentUserId?: string | null;
  clientName?: string;
  goal?: MemberGoal;
  specificGoalTarget?: string;
  teamName?: TeamSquadName;
  targetDailyCalories: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  onOpenEditMacroGoals?: () => void;
  onCreateMealSchedule?: (
    entry: Omit<MealScheduleEntry, 'id' | 'createdAt'>
  ) => Promise<void>;
  compact?: boolean;
  disableFallbackDemoData?: boolean;
}

interface SevenDayMacroPoint {
  dateIso: string;
  shortDay: string;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  caloriesKcal: number;
  sourceLabel: string;
}

interface MacroGapDetail {
  status: 'on_target' | 'under_target' | 'over_target';
  weeklyAvgGrams: number;
  targetGrams: number;
  deltaGrams: number;
  coachNote: string;
  specificFoodFix: string;
}

interface SuggestedMealAddition {
  title: string;
  slot: MealSlotType;
  itemsText: string;
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
}

interface ActionPlanStep {
  title: string;
  category: 'protein' | 'carbs' | 'fat' | 'timing';
  impactLabel: string;
  instruction: string;
  suggestedMealAddition?: SuggestedMealAddition;
}

interface AiMacroCoachResponse {
  usedLiveAi?: boolean;
  overallConsistencyScore: number;
  headlineVerdict: string;
  coachSummary: string;
  macroGapAnalysis: {
    protein: MacroGapDetail;
    carbs: MacroGapDetail;
    fat: MacroGapDetail;
  };
  actionPlanSteps: ActionPlanStep[];
  nextSevenDaysChallenge: string;
}

type CoachingFocusOption =
  | 'balanced_all_macros'
  | 'hit_protein_target'
  | 'optimise_training_carbs'
  | 'trim_excess_fats'
  | 'lock_7_day_streak';

const COACHING_FOCUS_OPTIONS: Array<{
  id: CoachingFocusOption;
  label: string;
  shortDescription: string;
}> = [
  {
    id: 'balanced_all_macros',
    label: 'All-Macro Precision',
    shortDescription: 'Align P / C / F & kcal simultaneously',
  },
  {
    id: 'hit_protein_target',
    label: 'Hit Protein Target',
    shortDescription: 'Close daily protein gaps for lean muscle',
  },
  {
    id: 'optimise_training_carbs',
    label: 'Fuel Workouts (Carbs)',
    shortDescription: 'Time carbs around strength & running',
  },
  {
    id: 'trim_excess_fats',
    label: 'Control Fats & Oils',
    shortDescription: 'Trim hidden calorie creep from fats',
  },
  {
    id: 'lock_7_day_streak',
    label: '7-Day Streak Strategy',
    shortDescription: 'Hit every macro target all week',
  },
];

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

function formatShortDay(dateIso: string): string {
  const d = new Date(`${dateIso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return formatDateDdMmYyyy(dateIso);
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'short' });
  return `${weekday} ${formatDateDdMmYyyy(dateIso)}`;
}

export const AiMacroConsistencyCoachPanel: React.FC<AiMacroConsistencyCoachPanelProps> = ({
  selectedDateIso,
  mealSchedules,
  progressCheckins,
  currentUserId,
  clientName = 'Club Member',
  goal = 'Strength Training',
  specificGoalTarget = 'Hit daily macro targets and build lean strength',
  teamName = 'Iron Barbell Squad',
  targetDailyCalories,
  targetProteinGrams,
  targetCarbsGrams,
  targetFatGrams,
  onOpenEditMacroGoals,
  onCreateMealSchedule,
  compact = false,
  disableFallbackDemoData = false,
}) => {
  const todayIso = useMemo(() => formatLocalIsoDate(new Date()), []);
  const [coachingFocus, setCoachingFocus] = useState<CoachingFocusOption>('balanced_all_macros');
  const [customQuestion, setCustomQuestion] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [coachReview, setCoachReview] = useState<AiMacroCoachResponse | null>(null);
  const [loggedStepIdx, setLoggedStepIdx] = useState<number | null>(null);
  const [isLoggingMealStep, setIsLoggingMealStep] = useState<number | null>(null);
  const [clearedTick, setClearedTick] = useState<number>(0);

  useEffect(() => {
    const handleCleared = () => {
      setCoachReview(null);
      setClearedTick((t) => t + 1);
    };
    window.addEventListener(ALL_TEST_DATA_CLEARED_EVENT, handleCleared);
    window.addEventListener('storage', handleCleared);
    return () => {
      window.removeEventListener(ALL_TEST_DATA_CLEARED_EVENT, handleCleared);
      window.removeEventListener('storage', handleCleared);
    };
  }, []);

  const effectiveDisableFallback = Boolean(
    disableFallbackDemoData || isGlobalTestDataClearedFlagActive()
  );

  // Build 7-day macro series from mealSchedules + progressCheckins
  const sevenDaySeries = useMemo<SevenDayMacroPoint[]>(() => {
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

    const checkinMap = new Map<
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
        checkinMap.set(c.dateIso, { protein: p, carbs: cb, fat: f, calories: kcal });
      }
    });

    const fallbackWave = [-4, 3, -2, 5, -3, 6, 1];

    return windowDates.map((dIso, idx) => {
      const shortDay = formatShortDay(dIso);
      const mealEntry = mealMap.get(dIso);
      const checkinEntry = checkinMap.get(dIso);
      const hasMeal = Boolean(mealEntry && mealEntry.count > 0);
      const hasCheckin = Boolean(
        checkinEntry &&
          (checkinEntry.protein > 0 || checkinEntry.carbs > 0 || checkinEntry.fat > 0)
      );

      let proteinGrams = 0;
      let carbsGrams = 0;
      let fatGrams = 0;
      let caloriesKcal = 0;
      let sourceLabel = 'Baseline';

      if (hasMeal && hasCheckin) {
        proteinGrams = Math.round(Math.max(mealEntry!.protein, checkinEntry!.protein));
        carbsGrams = Math.round(Math.max(mealEntry!.carbs, checkinEntry!.carbs));
        fatGrams = Math.round(Math.max(mealEntry!.fat, checkinEntry!.fat));
        caloriesKcal = Math.round(Math.max(mealEntry!.calories, checkinEntry!.calories));
        sourceLabel = 'Check-In + Meals';
      } else if (hasCheckin) {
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
      } else if (effectiveDisableFallback || targetDailyCalories <= 0) {
        proteinGrams = 0;
        carbsGrams = 0;
        fatGrams = 0;
        caloriesKcal = 0;
        sourceLabel = 'No logs yet';
      } else {
        const wave = fallbackWave[idx % fallbackWave.length];
        proteinGrams = Math.max(40, Math.round(targetProteinGrams + wave));
        carbsGrams = Math.max(50, Math.round(targetCarbsGrams + Math.round(wave * 1.4)));
        fatGrams = Math.max(20, Math.round(targetFatGrams + Math.round(wave * 0.5)));
        caloriesKcal = Math.round(proteinGrams * 4 + carbsGrams * 4 + fatGrams * 9);
        sourceLabel = 'Baseline';
      }

      return {
        dateIso: dIso,
        shortDay,
        proteinGrams,
        carbsGrams,
        fatGrams,
        caloriesKcal,
        sourceLabel,
      };
    });
  }, [
    selectedDateIso,
    todayIso,
    mealSchedules,
    progressCheckins,
    currentUserId,
    effectiveDisableFallback,
    clearedTick,
    targetDailyCalories,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
  ]);

  const hasAnyLoggedMacroData = sevenDaySeries.some(
    (d) =>
      d.sourceLabel !== 'No logs yet' &&
      (d.caloriesKcal > 0 || d.proteinGrams > 0 || d.carbsGrams > 0 || d.fatGrams > 0)
  );

  // Compute 7-day averages & consistency score
  const sevenDayAverages = useMemo(() => {
    const count = Math.max(1, sevenDaySeries.length);
    const sumP = sevenDaySeries.reduce((acc, d) => acc + d.proteinGrams, 0);
    const sumC = sevenDaySeries.reduce((acc, d) => acc + d.carbsGrams, 0);
    const sumF = sevenDaySeries.reduce((acc, d) => acc + d.fatGrams, 0);
    const sumKcal = sevenDaySeries.reduce((acc, d) => acc + d.caloriesKcal, 0);

    const avgP = Math.round(sumP / count);
    const avgC = Math.round(sumC / count);
    const avgF = Math.round(sumF / count);
    const avgKcal = Math.round(sumKcal / count);

    const scoreFor = (val: number, target: number) => {
      if (target <= 0 || val <= 0) return 0;
      const diffRatio = Math.abs(val - target) / target;
      return Math.max(0, Math.min(100, Math.round((1 - diffRatio) * 100)));
    };

    const pScore = scoreFor(avgP, targetProteinGrams);
    const cScore = scoreFor(avgC, targetCarbsGrams);
    const fScore = scoreFor(avgF, targetFatGrams);
    const consistencyScorePct = Math.round((pScore + cScore + fScore) / 3);

    const daysOnTarget = sevenDaySeries.filter((d) => {
      if (targetProteinGrams <= 0 || targetCarbsGrams <= 0 || targetFatGrams <= 0) return false;
      if (d.proteinGrams <= 0 && d.carbsGrams <= 0 && d.fatGrams <= 0) return false;
      const pOk = d.proteinGrams >= targetProteinGrams * 0.85;
      const cOk =
        d.carbsGrams >= targetCarbsGrams * 0.78 && d.carbsGrams <= targetCarbsGrams * 1.22;
      const fOk = d.fatGrams >= targetFatGrams * 0.75 && d.fatGrams <= targetFatGrams * 1.25;
      return pOk && cOk && fOk;
    }).length;

    return {
      proteinGrams: avgP,
      carbsGrams: avgC,
      fatGrams: avgF,
      caloriesKcal: avgKcal,
      consistencyScorePct,
      daysOnTarget,
      deltaProtein: avgP - targetProteinGrams,
      deltaCarbs: avgC - targetCarbsGrams,
      deltaFat: avgF - targetFatGrams,
      deltaCalories: avgKcal - targetDailyCalories,
    };
  }, [
    sevenDaySeries,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
    targetDailyCalories,
  ]);

  const fetchAiCoachReview = useCallback(
    async (focusOverride?: CoachingFocusOption, questionOverride?: string) => {
      setIsGenerating(true);
      const activeFocus = focusOverride || coachingFocus;
      const activeQuestion =
        questionOverride !== undefined ? questionOverride : customQuestion;

      try {
        const response = await fetch('/api/fitness-hub/macro-coach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sevenDaySeries,
            averages: sevenDayAverages,
            targets: {
              targetDailyCalories,
              targetProteinGrams,
              targetCarbsGrams,
              targetFatGrams,
            },
            clientContext: {
              clientName,
              goal,
              specificGoalTarget,
              coachingFocus: activeFocus,
              customQuestion: activeQuestion,
            },
          }),
        });

        if (!response.ok) {
          throw new Error('Failed to generate AI Macro Coach review');
        }
        const data: AiMacroCoachResponse = await response.json();
        setCoachReview(data);
      } catch {
        // Local fallback if network request fails
        const dp = sevenDayAverages.deltaProtein;
        const dc = sevenDayAverages.deltaCarbs;
        const df = sevenDayAverages.deltaFat;
        setCoachReview({
          usedLiveAi: false,
          overallConsistencyScore: sevenDayAverages.consistencyScorePct,
          headlineVerdict: `7-Day Macro Consistency (${sevenDayAverages.consistencyScorePct}%): Tailored Target Adjustment Plan`,
          coachSummary: `${clientName}, over the past 7 days your intake averaged ${sevenDayAverages.caloriesKcal} kcal (${sevenDayAverages.proteinGrams}g P / ${sevenDayAverages.carbsGrams}g C / ${sevenDayAverages.fatGrams}g F) compared against your ${targetDailyCalories} kcal target (${targetProteinGrams}g P / ${targetCarbsGrams}g C / ${targetFatGrams}g F).`,
          macroGapAnalysis: {
            protein: {
              status: Math.abs(dp) <= 10 ? 'on_target' : dp < 0 ? 'under_target' : 'over_target',
              weeklyAvgGrams: sevenDayAverages.proteinGrams,
              targetGrams: targetProteinGrams,
              deltaGrams: dp,
              coachNote:
                dp < -10
                  ? `Averaging ${Math.abs(dp)}g/day below your ${targetProteinGrams}g protein goal.`
                  : `Averaging ${sevenDayAverages.proteinGrams}g/day against your ${targetProteinGrams}g goal.`,
              specificFoodFix:
                dp < -10
                  ? `Add 200g 0% Greek Skyr + 1 scoop whey (+${Math.abs(dp)}g protein) post-training.`
                  : 'Keep anchoring 35g–45g lean protein across 4 daily feedings.',
            },
            carbs: {
              status: Math.abs(dc) <= 15 ? 'on_target' : dc < 0 ? 'under_target' : 'over_target',
              weeklyAvgGrams: sevenDayAverages.carbsGrams,
              targetGrams: targetCarbsGrams,
              deltaGrams: dc,
              coachNote: `Averaging ${sevenDayAverages.carbsGrams}g/day vs ${targetCarbsGrams}g target.`,
              specificFoodFix:
                dc < -15
                  ? `Add +${Math.abs(dc)}g carbs (70g oats or 160g cooked jasmine rice) pre-workout.`
                  : dc > 15
                    ? `Trim ${dc}g refined carbs from rest-day evening meals.`
                    : 'Keep timing 60% of carbohydrates around your training window.',
            },
            fat: {
              status: Math.abs(df) <= 7 ? 'on_target' : df < 0 ? 'under_target' : 'over_target',
              weeklyAvgGrams: sevenDayAverages.fatGrams,
              targetGrams: targetFatGrams,
              deltaGrams: df,
              coachNote: `Averaging ${sevenDayAverages.fatGrams}g/day vs ${targetFatGrams}g target.`,
              specificFoodFix:
                df > 7
                  ? `Switch to 1-cal spray oil when cooking to save ~${df * 9} kcal/day.`
                  : 'Prioritise omega-3 rich salmon, whole eggs, and avocado within your fat budget.',
            },
          },
          actionPlanSteps: [
            {
              title: 'Anchor Your Daily Protein Target First',
              category: 'protein',
              impactLabel: `${targetProteinGrams}g Protein Goal`,
              instruction: `Ensure breakfast and lunch each deliver at least ${Math.round(targetProteinGrams / 4)}g protein so you never have to chase macros late at night.`,
              suggestedMealAddition: {
                title: 'Coach AI Protein Bridge: Skyr & Whey Pot',
                slot: 'Pre/Post-Workout',
                itemsText: '200g 0% Icelandic Skyr, 30g Whey Isolate, 80g Blueberries',
                caloriesKcal: 260,
                proteinGrams: 42,
                carbsGrams: 16,
                fatGrams: 2,
              },
            },
          ],
          nextSevenDaysChallenge: `Hit within ±8% of ${targetProteinGrams}g P / ${targetCarbsGrams}g C / ${targetFatGrams}g F for at least 5 of the next 7 days.`,
        });
      } finally {
        setIsGenerating(false);
      }
    },
    [
      coachingFocus,
      customQuestion,
      sevenDaySeries,
      sevenDayAverages,
      targetDailyCalories,
      targetProteinGrams,
      targetCarbsGrams,
      targetFatGrams,
      clientName,
      goal,
      specificGoalTarget,
    ]
  );

  // Clear any stale AI review when test data is cleared with no real logs
  useEffect(() => {
    if (effectiveDisableFallback && !hasAnyLoggedMacroData) {
      setCoachReview(null);
    }
  }, [effectiveDisableFallback, hasAnyLoggedMacroData]);

  // Auto-generate initial tailored coaching review on first load ONLY when real or non-cleared data exists
  useEffect(() => {
    if (effectiveDisableFallback && (!hasAnyLoggedMacroData || targetDailyCalories <= 0)) {
      return;
    }
    if (!coachReview && !isGenerating) {
      void fetchAiCoachReview();
    }
  }, [
    coachReview,
    isGenerating,
    fetchAiCoachReview,
    effectiveDisableFallback,
    hasAnyLoggedMacroData,
    targetDailyCalories,
  ]);

  const handleLogSuggestedMealAddition = async (
    addition: SuggestedMealAddition,
    stepIdx: number
  ) => {
    if (!onCreateMealSchedule) return;
    setIsLoggingMealStep(stepIdx);
    try {
      await onCreateMealSchedule({
        userId: currentUserId || 'client_personal_log',
        userName: clientName,
        teamName,
        dateIso: selectedDateIso || todayIso,
        mealSlot: addition.slot || 'Pre/Post-Workout',
        scheduleTitle: addition.title,
        itemsSummary: addition.itemsText,
        caloriesKcal: addition.caloriesKcal,
        proteinGrams: addition.proteinGrams,
        carbsGrams: addition.carbsGrams,
        fatGrams: addition.fatGrams,
        fibreGrams: 5,
        waterLitres: 0,
        sharedWithTeam: false,
        visibility: 'community',
      });
      setLoggedStepIdx(stepIdx);
      window.setTimeout(() => setLoggedStepIdx(null), 4000);
    } finally {
      setIsLoggingMealStep(null);
    }
  };

  const renderStatusBadge = (status: 'on_target' | 'under_target' | 'over_target') => {
    if (status === 'on_target') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold uppercase tracking-wider">
          <Check className="w-3 h-3" />
          On Target
        </span>
      );
    }
    if (status === 'under_target') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-extrabold uppercase tracking-wider">
          <TrendingDown className="w-3 h-3" />
          Under Target
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-extrabold uppercase tracking-wider">
        <TrendingUp className="w-3 h-3" />
        Over Target
      </span>
    );
  };

  if (effectiveDisableFallback && !hasAnyLoggedMacroData) {
    return (
      <div
        id="ai-macro-consistency-coach-panel"
        className={`rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xs p-6 text-center space-y-1.5 ${
          compact ? 'mb-4' : 'mb-8'
        }`}
      >
        <h3 className="text-base font-bold text-slate-900">
          Tailored 7-Day Macro Consistency Review &amp; Target Action Plan
        </h3>
        <p className="text-xs text-slate-500">
          No 7-day macro data available yet. Log meals and set your daily macro targets to generate
          your tailored coaching review.
        </p>
      </div>
    );
  }

  return (
    <div
      id="ai-macro-consistency-coach-panel"
      className={`rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xs overflow-hidden ${
        compact ? 'mb-4' : 'mb-8'
      }`}
    >
      {/* Top Header Banner */}
      <div className="p-4 sm:p-6 border-b border-slate-200 bg-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-extrabold uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-rose-600" />
                AI-Powered 7-Day Macro Consistency Coach
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-mono font-bold">
                7-Day Score: {sevenDayAverages.consistencyScorePct}% ({sevenDayAverages.daysOnTarget}/7 Days Aligned)
              </span>
              {coachReview?.usedLiveAi && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-mono">
                  Live Gemini Coach Analysis
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
              Tailored 7-Day Macro Consistency Review &amp; Target Action Plan
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
              Audits your last 7 days of logged Protein, Carbs, Fat, and Calorie consistency against
              your personal goals ({targetProteinGrams}g P · {targetCarbsGrams}g C · {targetFatGrams}g F ·{' '}
              {targetDailyCalories.toLocaleString()} kcal) and prescribes exact food &amp; portion
              adjustments.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenEditMacroGoals && (
              <button
                type="button"
                onClick={onOpenEditMacroGoals}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-rose-600" />
                <span>Adjust Macro Targets</span>
              </button>
            )}
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void fetchAiCoachReview()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
              <span>{isGenerating ? 'Reviewing 7-Day Macros...' : 'Refresh AI Coach Review'}</span>
            </button>
          </div>
        </div>

        {/* Coaching Focus Selector & Optional Question Bar */}
        <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-7">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Select Coaching Priority Focus:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COACHING_FOCUS_OPTIONS.map((opt) => {
                const active = coachingFocus === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setCoachingFocus(opt.id);
                      void fetchAiCoachReview(opt.id, customQuestion);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                      active
                        ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300 hover:text-slate-900'
                    }`}
                    title={opt.shortDescription}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchAiCoachReview(coachingFocus, customQuestion);
            }}
            className="lg:col-span-5 flex items-center gap-2"
          >
            <div className="relative flex-1">
              <MessageSquare className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={customQuestion}
                onChange={(e) => setCustomQuestion(e.target.value)}
                placeholder="Ask AI Coach (e.g., How do I hit 175g protein on busy days?)"
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-rose-500"
              />
            </div>
            <button
              type="submit"
              disabled={isGenerating}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold shrink-0 cursor-pointer transition-colors"
            >
              Ask Coach
            </button>
          </form>
        </div>
      </div>

      {/* Main Coaching Body */}
      <div className="p-4 sm:p-6 space-y-5 bg-white">
        {/* Executive Verdict Banner */}
        {coachReview && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-600 shrink-0" />
                <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                  {coachReview.headlineVerdict}
                </h4>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {coachReview.coachSummary}
              </p>
            </div>

            <div className="sm:text-right shrink-0 bg-white border border-slate-200 rounded-xl px-4 py-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                7-Day Avg vs Target Kcal
              </div>
              <div className="text-base font-black font-mono text-slate-900 mt-0.5">
                {sevenDayAverages.caloriesKcal.toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500">
                  / {targetDailyCalories.toLocaleString()} kcal
                </span>
              </div>
              <div
                className={`text-[11px] font-mono font-bold ${
                  Math.abs(sevenDayAverages.deltaCalories) <= 120
                    ? 'text-emerald-700'
                    : sevenDayAverages.deltaCalories < 0
                      ? 'text-amber-700'
                      : 'text-rose-700'
                }`}
              >
                {sevenDayAverages.deltaCalories >= 0
                  ? `+${sevenDayAverages.deltaCalories}`
                  : sevenDayAverages.deltaCalories}{' '}
                kcal/day avg delta
              </div>
            </div>
          </div>
        )}

        {/* 3-Column Macro Gap & Tailored Fix Cards (Protein / Carbs / Fat) */}
        {coachReview && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(
              [
                {
                  key: 'protein',
                  title: 'Protein Consistency',
                  accentBorder: 'border-rose-200',
                  accentText: 'text-rose-700',
                  detail: coachReview.macroGapAnalysis.protein,
                },
                {
                  key: 'carbs',
                  title: 'Carbohydrate Consistency',
                  accentBorder: 'border-amber-200',
                  accentText: 'text-amber-700',
                  detail: coachReview.macroGapAnalysis.carbs,
                },
                {
                  key: 'fat',
                  title: 'Dietary Fat Consistency',
                  accentBorder: 'border-indigo-200',
                  accentText: 'text-indigo-700',
                  detail: coachReview.macroGapAnalysis.fat,
                },
              ] as const
            ).map((card) => {
              const d = card.detail;
              const deltaSign = d.deltaGrams >= 0 ? `+${d.deltaGrams}g` : `${d.deltaGrams}g`;
              return (
                <div
                  key={card.key}
                  className={`rounded-xl bg-white border ${card.accentBorder} p-4 flex flex-col justify-between space-y-3 shadow-2xs`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-extrabold uppercase tracking-wider ${card.accentText}`}>
                        {card.title}
                      </span>
                      {renderStatusBadge(d.status)}
                    </div>

                    <div className="flex items-baseline justify-between bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
                      <div>
                        <span className="text-[10px] font-mono uppercase text-slate-500 block">
                          7-Day Avg / Goal
                        </span>
                        <span className="text-base font-black font-mono text-slate-900">
                          {d.weeklyAvgGrams}g{' '}
                          <span className="text-xs font-normal text-slate-500">
                            / {d.targetGrams}g
                          </span>
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] font-mono uppercase text-slate-500 block">
                          Daily Gap
                        </span>
                        <span
                          className={`text-xs font-mono font-extrabold ${
                            d.status === 'on_target'
                              ? 'text-emerald-700'
                              : d.status === 'under_target'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {deltaSign}/day
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{d.coachNote}</p>
                  </div>

                  <div className="pt-2.5 border-t border-slate-200">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 mb-1 flex items-center gap-1">
                      <Target className="w-3 h-3" />
                      <span>Tailored Macro Adjustment:</span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900 leading-snug">
                      {d.specificFoodFix}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Actionable Coaching Steps + 1-Click Add to Personal Daily Food Tracker */}
        {coachReview && coachReview.actionPlanSteps.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-mono uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-rose-600" />
                <span>Actionable 7-Day Macro Adjustments (One-Click Tracker Logging)</span>
              </h4>
              <span className="text-[11px] text-slate-500">
                Tailored to {goal}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              {coachReview.actionPlanSteps.map((step, idx) => (
                <div
                  key={`${step.title}-${idx}`}
                  className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-white border border-slate-200 text-rose-700 font-mono text-[10px] font-bold">
                        Step {idx + 1} · {step.impactLabel}
                      </span>
                    </div>
                    <h5 className="text-xs sm:text-sm font-extrabold text-slate-900">
                      {step.title}
                    </h5>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {step.instruction}
                    </p>
                  </div>

                  {step.suggestedMealAddition && onCreateMealSchedule && (
                    <div className="pt-2.5 border-t border-slate-200 space-y-2">
                      <div className="text-[11px] bg-white border border-slate-200 rounded-lg p-2">
                        <div className="font-bold text-emerald-800">
                          {step.suggestedMealAddition.title}
                        </div>
                        <div className="text-[10px] font-mono text-slate-600 mt-0.5">
                          {step.suggestedMealAddition.caloriesKcal} kcal ·{' '}
                          {step.suggestedMealAddition.proteinGrams}g P ·{' '}
                          {step.suggestedMealAddition.carbsGrams}g C ·{' '}
                          {step.suggestedMealAddition.fatGrams}g F
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isLoggingMealStep === idx}
                        onClick={() =>
                          void handleLogSuggestedMealAddition(step.suggestedMealAddition!, idx)
                        }
                        className={`w-full py-2 px-3 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          loggedStepIdx === idx
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white border border-emerald-300'
                        }`}
                      >
                        {loggedStepIdx === idx ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Added to {formatDateDdMmYyyy(selectedDateIso)} Food Tracker!</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Macro Fix to Personal Food Tracker</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Next 7 Days Challenge Footer */}
        {coachReview?.nextSevenDaysChallenge && (
          <div className="rounded-xl bg-rose-50/70 border border-rose-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <Sparkles className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                <strong className="text-slate-900">Next 7-Day Coach Challenge:</strong>{' '}
                {coachReview.nextSevenDaysChallenge}
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-500 shrink-0">
              Window ending {formatDateDdMmYyyy(selectedDateIso)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
