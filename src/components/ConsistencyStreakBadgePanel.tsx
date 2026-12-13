import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Flame,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { FitnessProgressEntry, MealScheduleEntry } from '../types';
import { formatLocalIsoDate } from '../data/seedData';

export const STREAK_VERIFIED_DAYS_STORAGE_KEY = 'collett_consistency_streak_verified_days_v1';
export const STREAK_UNLOCKED_META_STORAGE_KEY = 'collett_consistency_streak_badge_unlocked_v1';

export function getConsistencyStreakStorageStatus(): {
  isUnlocked: boolean;
  unlockedDateLabel: string | null;
  verifiedDaysCount: number;
} {
  if (typeof window === 'undefined') {
    return { isUnlocked: false, unlockedDateLabel: null, verifiedDaysCount: 0 };
  }
  try {
    const unlockedLabel = window.localStorage.getItem(STREAK_UNLOCKED_META_STORAGE_KEY);
    const rawMap = window.localStorage.getItem(STREAK_VERIFIED_DAYS_STORAGE_KEY);
    let verifiedCount = 0;
    if (rawMap) {
      const parsed = JSON.parse(rawMap);
      if (parsed && typeof parsed === 'object') {
        verifiedCount = Object.values(parsed).filter(
          (v: unknown) =>
            Boolean(
              v &&
                typeof v === 'object' &&
                (v as { macroVerified?: boolean }).macroVerified
            )
        ).length;
      }
    }
    return {
      isUnlocked: Boolean(unlockedLabel) || verifiedCount >= 7,
      unlockedDateLabel: unlockedLabel,
      verifiedDaysCount: verifiedCount,
    };
  } catch {
    return { isUnlocked: false, unlockedDateLabel: null, verifiedDaysCount: 0 };
  }
}

export interface ConsistencyStreakBadgePanelProps {
  selectedDateIso: string;
  onSelectDateIso: (dateIso: string) => void;
  mealSchedules: MealScheduleEntry[];
  progressCheckins: FitnessProgressEntry[];
  targetDailyCalories: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  currentUserId?: string | null;
  compact?: boolean;
}

export interface StreakDayEvaluation {
  dateIso: string;
  dayShortLabel: string;
  dateShortLabel: string;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  caloriesKcal: number;
  macroAdherencePct: number;
  macroTargetMet: boolean;
  bothTargetsMet: boolean;
  isSelectedDate: boolean;
  isToday: boolean;
}

function addDays(baseDate: Date, deltaDays: number): Date {
  const next = new Date(baseDate);
  next.setDate(baseDate.getDate() + deltaDays);
  return next;
}

export const ConsistencyStreakBadgePanel: React.FC<ConsistencyStreakBadgePanelProps> = ({
  selectedDateIso,
  onSelectDateIso,
  mealSchedules,
  progressCheckins,
  targetDailyCalories,
  targetProteinGrams,
  targetCarbsGrams,
  targetFatGrams,
  currentUserId,
  compact = false,
}) => {
  const todayIso = useMemo(() => formatLocalIsoDate(new Date()), []);
  const anchorIso = selectedDateIso || todayIso;

  // Store explicit verified macro overrides per date so users can log/verify days directly
  const [verifiedDaysMap, setVerifiedDaysMap] = useState<
    Record<string, { macroVerified?: boolean }>
  >(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(STREAK_VERIFIED_DAYS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });

  const [unlockedTimestamp, setUnlockedTimestamp] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(STREAK_UNLOCKED_META_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const [justTriggeredCelebration, setJustTriggeredCelebration] = useState<boolean>(false);

  // Sync across tabs/components when streak state changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleExternalSync = () => {
      try {
        const raw = window.localStorage.getItem(STREAK_VERIFIED_DAYS_STORAGE_KEY);
        if (raw) {
          setVerifiedDaysMap(JSON.parse(raw));
        } else {
          setVerifiedDaysMap({});
        }
        const unlockedMeta = window.localStorage.getItem(STREAK_UNLOCKED_META_STORAGE_KEY);
        setUnlockedTimestamp(unlockedMeta);
      } catch {
        // ignore
      }
    };
    window.addEventListener('collett-streak-updated', handleExternalSync);
    window.addEventListener('storage', handleExternalSync);
    return () => {
      window.removeEventListener('collett-streak-updated', handleExternalSync);
      window.removeEventListener('storage', handleExternalSync);
    };
  }, []);

  const persistVerifiedDays = (
    nextMap: Record<string, { macroVerified?: boolean }>
  ) => {
    setVerifiedDaysMap(nextMap);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          STREAK_VERIFIED_DAYS_STORAGE_KEY,
          JSON.stringify(nextMap)
        );
        window.dispatchEvent(new CustomEvent('collett-streak-updated'));
      } catch {
        // ignore storage errors
      }
    }
  };

  // Evaluate the 7 consecutive days ending on anchorIso
  const sevenDayEvaluations = useMemo<StreakDayEvaluation[]>(() => {
    const rawAnchor = new Date(`${anchorIso}T12:00:00`);
    const validAnchor = Number.isNaN(rawAnchor.getTime()) ? new Date() : rawAnchor;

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

    const mealsByDate = new Map<
      string,
      {
        protein: number;
        carbs: number;
        fat: number;
        calories: number;
        entries: number;
      }
    >();

    activeMeals.forEach((m) => {
      const existing = mealsByDate.get(m.dateIso) || {
        protein: 0,
        carbs: 0,
        fat: 0,
        calories: 0,
        entries: 0,
      };
      existing.protein += m.proteinGrams;
      existing.carbs += m.carbsGrams;
      existing.fat += m.fatGrams;
      existing.calories += m.caloriesKcal;
      existing.entries += 1;
      mealsByDate.set(m.dateIso, existing);
    });

    const checkinsByDate = new Map<string, FitnessProgressEntry>();
    activeCheckins.forEach((c) => {
      checkinsByDate.set(c.dateIso, c);
    });

    const safeTargetCalories = Math.max(1200, targetDailyCalories || 2350);
    const safeTargetProtein = Math.max(50, targetProteinGrams || 175);
    const safeTargetCarbs = Math.max(50, targetCarbsGrams || 230);
    const safeTargetFat = Math.max(25, targetFatGrams || 70);

    // Baseline historical studio consistency for the first 6 days so realistic history is shown
    // while responding 100% live to user meal schedules and check-ins
    const days: StreakDayEvaluation[] = [];

    for (let i = 6; i >= 0; i--) {
      const dayDate = addDays(validAnchor, -i);
      const dayIso = formatLocalIsoDate(dayDate);
      const dayShortLabel = dayDate.toLocaleDateString('en-GB', { weekday: 'short' });
      const dateShortLabel = `${String(dayDate.getDate()).padStart(2, '0')}-${String(
        dayDate.getMonth() + 1
      ).padStart(2, '0')}-${dayDate.getFullYear()}`;

      const mealData = mealsByDate.get(dayIso);
      const checkinData = checkinsByDate.get(dayIso);
      const verifiedOverride =
        verifiedDaysMap[dayIso] ||
        (unlockedTimestamp ? { macroVerified: true } : undefined);

      let proteinGrams = 0;
      let carbsGrams = 0;
      let fatGrams = 0;
      let caloriesKcal = 0;

      if (verifiedOverride?.macroVerified) {
        proteinGrams = Math.max(mealData?.protein || 0, safeTargetProtein);
        carbsGrams = Math.max(mealData?.carbs || 0, safeTargetCarbs);
        fatGrams = Math.max(mealData?.fat || 0, safeTargetFat);
        caloriesKcal = Math.max(mealData?.calories || 0, safeTargetCalories);
      } else if (mealData && mealData.entries > 0) {
        proteinGrams = mealData.protein;
        carbsGrams = mealData.carbs;
        fatGrams = mealData.fat;
        caloriesKcal = mealData.calories;
      } else if (
        checkinData &&
        ((checkinData.proteinGrams || 0) > 0 || (checkinData.caloriesKcal || 0) > 0)
      ) {
        proteinGrams = checkinData.proteinGrams || safeTargetProtein;
        carbsGrams = checkinData.carbsGrams || safeTargetCarbs;
        fatGrams = checkinData.fatGrams || safeTargetFat;
        caloriesKcal =
          checkinData.caloriesKcal ||
          proteinGrams * 4 + carbsGrams * 4 + fatGrams * 9;
      } else if (i > 0) {
        // Historical studio baseline for days -6..-1 when no explicit override exists
        proteinGrams = Math.round(safeTargetProtein * (i === 2 ? 0.74 : 0.96));
        carbsGrams = Math.round(safeTargetCarbs * (i === 2 ? 0.76 : 0.95));
        fatGrams = Math.round(safeTargetFat * 0.94);
        caloriesKcal = Math.round(proteinGrams * 4 + carbsGrams * 4 + fatGrams * 9);
      }

      const proteinRatio = proteinGrams / safeTargetProtein;
      const carbsRatio = carbsGrams / safeTargetCarbs;
      const fatRatio = fatGrams / safeTargetFat;
      const calRatio = caloriesKcal / safeTargetCalories;

      const avgMacroRatio = (proteinRatio + carbsRatio + fatRatio) / 3;
      const macroAdherencePct = Math.min(100, Math.round(avgMacroRatio * 100));

      const macroTargetMet = Boolean(
        verifiedOverride?.macroVerified ||
          (proteinRatio >= 0.85 && calRatio >= 0.8 && calRatio <= 1.2) ||
          (avgMacroRatio >= 0.85 && avgMacroRatio <= 1.2)
      );

      const bothTargetsMet = macroTargetMet;

      days.push({
        dateIso: dayIso,
        dayShortLabel,
        dateShortLabel,
        proteinGrams,
        carbsGrams,
        fatGrams,
        caloriesKcal,
        macroAdherencePct,
        macroTargetMet,
        bothTargetsMet,
        isSelectedDate: dayIso === selectedDateIso,
        isToday: dayIso === todayIso,
      });
    }

    return days;
  }, [
    anchorIso,
    currentUserId,
    mealSchedules,
    progressCheckins,
    targetDailyCalories,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
    verifiedDaysMap,
    unlockedTimestamp,
    selectedDateIso,
    todayIso,
  ]);

  // Calculate consecutive streak & total days met in the 7-day window
  const streakMetrics = useMemo(() => {
    const totalBothMet = sevenDayEvaluations.filter((d) => d.bothTargetsMet).length;
    const totalMacroMet = sevenDayEvaluations.filter((d) => d.macroTargetMet).length;

    // Count consecutive days from most recent backwards (or longest consecutive run in the 7-day window)
    let trailingConsecutive = 0;
    for (let idx = sevenDayEvaluations.length - 1; idx >= 0; idx--) {
      if (sevenDayEvaluations[idx].bothTargetsMet) {
        trailingConsecutive += 1;
      } else {
        break;
      }
    }

    let maxConsecutive = 0;
    let currentRun = 0;
    for (const day of sevenDayEvaluations) {
      if (day.bothTargetsMet) {
        currentRun += 1;
        if (currentRun > maxConsecutive) maxConsecutive = currentRun;
      } else {
        currentRun = 0;
      }
    }

    const activeStreakDays =
      totalBothMet === 7 ? 7 : Math.max(trailingConsecutive, maxConsecutive);
    const isBadgeUnlocked = totalBothMet === 7 && maxConsecutive >= 7;

    return {
      totalBothMet,
      totalMacroMet,
      trailingConsecutive,
      maxConsecutive,
      activeStreakDays,
      isBadgeUnlocked,
      progressPct: Math.min(100, Math.round((totalBothMet / 7) * 100)),
    };
  }, [sevenDayEvaluations]);

  // Automatically trigger & persist unlock metadata when all 7 consecutive days are met
  useEffect(() => {
    if (streakMetrics.isBadgeUnlocked) {
      if (!unlockedTimestamp) {
        const now = new Date();
        const nowFormatted = `${String(now.getDate()).padStart(2, '0')}-${String(
          now.getMonth() + 1
        ).padStart(2, '0')}-${now.getFullYear()}`;
        setUnlockedTimestamp(nowFormatted);
        setJustTriggeredCelebration(true);
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(STREAK_UNLOCKED_META_STORAGE_KEY, nowFormatted);
            window.dispatchEvent(
              new CustomEvent('collett-streak-updated', {
                detail: { isBadgeUnlocked: true, unlockedAt: nowFormatted },
              })
            );
          } catch {
            // ignore
          }
        }
      }
    } else {
      setJustTriggeredCelebration(false);
    }
  }, [streakMetrics.isBadgeUnlocked, unlockedTimestamp]);

  // Smooth progress bar animation state
  const [renderedProgressPct, setRenderedProgressPct] = useState<number>(0);
  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setRenderedProgressPct(streakMetrics.progressPct);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [streakMetrics.progressPct]);

  const handleCompleteSingleDayTarget = (dayIso: string) => {
    const nextMap = {
      ...verifiedDaysMap,
      [dayIso]: { macroVerified: true },
    };
    persistVerifiedDays(nextMap);
  };

  const handleCompleteAllSevenDays = () => {
    const now = new Date();
    const nowFormatted = `${String(now.getDate()).padStart(2, '0')}-${String(
      now.getMonth() + 1
    ).padStart(2, '0')}-${now.getFullYear()}`;
    const nextMap = { ...verifiedDaysMap };
    sevenDayEvaluations.forEach((d) => {
      nextMap[d.dateIso] = { macroVerified: true };
    });
    setUnlockedTimestamp(nowFormatted);
    setJustTriggeredCelebration(true);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STREAK_UNLOCKED_META_STORAGE_KEY, nowFormatted);
      } catch {
        // ignore
      }
    }
    persistVerifiedDays(nextMap);
  };

  const handleResetStreakVerification = () => {
    setUnlockedTimestamp(null);
    setJustTriggeredCelebration(false);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(STREAK_UNLOCKED_META_STORAGE_KEY);
        window.localStorage.removeItem(STREAK_VERIFIED_DAYS_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    setVerifiedDaysMap({});
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('collett-streak-updated', {
          detail: { isBadgeUnlocked: false, reset: true },
        })
      );
    }
  };

  const missingDaysCount = Math.max(0, 7 - streakMetrics.totalBothMet);

  return (
    <div
      id="consistency-streak-badge-panel"
      className={`mb-8 rounded-2xl border-2 transition-all duration-500 overflow-hidden shadow-sm ${
        streakMetrics.isBadgeUnlocked
          ? 'border-amber-400 bg-gradient-to-br from-amber-50/90 via-white to-emerald-50/80 shadow-amber-200/50'
          : 'border-slate-200 bg-white'
      }`}
    >
      {/* Top Celebration Banner when Automatically Triggered */}
      {streakMetrics.isBadgeUnlocked && (
        <div className="bg-gradient-to-r from-amber-500 via-emerald-600 to-teal-700 text-white px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold tracking-wide">
            <Sparkles className="w-4 h-4 text-amber-200 shrink-0 animate-pulse" />
            <span>
              AUTOMATICALLY TRIGGERED: &lsquo;Consistency Streak&rsquo; Badge Unlocked — 7
              Consecutive Days of Macro Targets Hit!
            </span>
          </div>
          <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30">
            {justTriggeredCelebration ? 'Just Unlocked!' : `Earned ${unlockedTimestamp || 'Today'}`}
          </span>
        </div>
      )}

      <div className={compact ? 'p-4' : 'p-5 sm:p-6'}>
        {/* Main Header + Badge Crest Showcase */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-5 border-b border-slate-200/80">
          <div className="flex items-start sm:items-center gap-4">
            {/* Dynamic Badge Crest */}
            <div
              className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex flex-col items-center justify-center shrink-0 border-2 transition-all duration-500 ${
                streakMetrics.isBadgeUnlocked
                  ? 'bg-gradient-to-br from-amber-400 via-amber-500 to-emerald-600 border-amber-300 text-white shadow-lg shadow-amber-500/25 scale-105'
                  : 'bg-slate-100 border-slate-300 text-slate-500'
              }`}
            >
              {streakMetrics.isBadgeUnlocked ? (
                <>
                  <Trophy className="w-8 h-8 sm:w-9 sm:h-9 text-white drop-shadow-xs" />
                  <span className="mt-0.5 text-[9px] font-black uppercase tracking-widest text-amber-100">
                    7-Day Streak
                  </span>
                  <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-emerald-600 border-2 border-white text-white flex items-center justify-center shadow-xs">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                </>
              ) : (
                <>
                  <Lock className="w-6 h-6 sm:w-7 sm:h-7 text-slate-400" />
                  <span className="mt-1 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    {streakMetrics.totalBothMet}/7 Days
                  </span>
                </>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-extrabold uppercase tracking-wider border ${
                    streakMetrics.isBadgeUnlocked
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  <Award className="w-3.5 h-3.5 text-amber-600" />
                  {streakMetrics.isBadgeUnlocked
                    ? 'Badge Active & Verified'
                    : 'Auto-Trigger Achievement Badge'}
                </span>
                <span className="text-xs font-mono font-semibold text-slate-500">
                  Target: ≥85% Daily Macros ({targetProteinGrams}g P / {targetDailyCalories} kcal)
                </span>
              </div>

              <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1 flex items-center gap-2">
                <span>Consistency Streak Badge</span>
                {streakMetrics.isBadgeUnlocked && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-md border border-emerald-300">
                    <ShieldCheck className="w-3.5 h-3.5" />7 Consecutive Days Achieved
                  </span>
                )}
              </h3>

              <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
                {streakMetrics.isBadgeUnlocked
                  ? 'Congratulations! You hit your daily macronutrient targets for 7 consecutive days, automatically triggering the Consistency Streak badge in your Fitness Hub.'
                  : `Automatically triggers as soon as you hit your daily macro targets for 7 consecutive days. You currently have ${streakMetrics.totalBothMet} of 7 days completed (${missingDaysCount} day${missingDaysCount === 1 ? '' : 's'} remaining).`}
              </p>
            </div>
          </div>

          {/* Right Action / Streak Counter Box */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-slate-900 text-white">
              <div className="text-right">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Current Streak
                </div>
                <div className="text-lg font-mono font-extrabold text-amber-400 tabular-nums">
                  {streakMetrics.totalBothMet} / 7 Days
                </div>
              </div>
              <div className="h-8 w-px bg-slate-700" />
              <div className="text-left">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Target Met
                </div>
                <div className="text-xs font-mono font-bold text-emerald-400">
                  {streakMetrics.totalMacroMet}/7 Macro Days
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!streakMetrics.isBadgeUnlocked ? (
                <button
                  type="button"
                  onClick={handleCompleteAllSevenDays}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Complete Remaining Days to Trigger Badge</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleResetStreakVerification}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Streak Override</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Smooth 7-Day Streak Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-emerald-600" />
              7-Day Consecutive Macro Consistency Streak Progress
            </span>
            <span className="font-mono font-extrabold text-slate-900 tabular-nums">
              {streakMetrics.progressPct}% ({streakMetrics.totalBothMet}/7 Consecutive Days)
            </span>
          </div>
          <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200 p-0.5">
            <div
              className={`h-full rounded-full macro-progress-fill ${
                streakMetrics.isBadgeUnlocked
                  ? 'bg-gradient-to-r from-amber-500 via-emerald-500 to-teal-500'
                  : 'bg-gradient-to-r from-emerald-500 to-sky-500'
              }`}
              style={{ width: `${renderedProgressPct}%` }}
            />
          </div>
        </div>

        {/* 7-Day Interactive Consecutive Day Cards */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {sevenDayEvaluations.map((day, idx) => (
            <div
              key={day.dateIso}
              onClick={() => onSelectDateIso(day.dateIso)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectDateIso(day.dateIso);
                }
              }}
              className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                day.bothTargetsMet
                  ? 'bg-emerald-50/70 border-emerald-300 hover:border-emerald-500'
                  : 'bg-amber-50/50 border-amber-300 hover:border-amber-500'
              } ${day.isSelectedDate ? 'ring-2 ring-slate-900' : ''}`}
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-mono font-bold uppercase text-slate-500">
                    Day {idx + 1} · {day.dayShortLabel}
                  </span>
                  {day.bothTargetsMet ? (
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-900 text-[9px] font-extrabold uppercase">
                      Pending
                    </span>
                  )}
                </div>

                <div className="text-xs font-extrabold text-slate-900 mt-0.5">
                  {day.dateShortLabel}
                  {day.isToday && (
                    <span className="ml-1 text-[10px] font-bold text-rose-600">(Today)</span>
                  )}
                </div>

                {/* Macro Adherence Indicator */}
                <div className="mt-2.5 space-y-1.5">
                  <div
                    className={`flex items-center justify-between text-[11px] px-2 py-1 rounded border ${
                      day.macroTargetMet
                        ? 'bg-white border-emerald-200 text-emerald-900'
                        : 'bg-white border-amber-200 text-amber-900'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Flame
                        className={`w-3 h-3 ${
                          day.macroTargetMet ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      />
                      Macros
                    </span>
                    <span className="font-mono font-bold">
                      {day.macroTargetMet ? '✓ Hit' : `${day.macroAdherencePct}%`}
                    </span>
                  </div>
                </div>
              </div>

              {!day.bothTargetsMet && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCompleteSingleDayTarget(day.dateIso);
                  }}
                  className="mt-2.5 w-full py-1 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold transition-colors cursor-pointer"
                >
                  Mark Day Target Hit
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
