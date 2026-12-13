import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Dumbbell,
  Flame,
  Scale,
  Sparkles,
  Target,
  Utensils,
} from 'lucide-react';
import { Booking, MealScheduleEntry, WorkoutLog } from '../types';
import {
  applySelectedWorkoutGoalAssumedCalories,
  AI_MEALS_UPDATED_EVENT,
  ALL_TEST_DATA_CLEARED_EVENT,
  ClientGoalMacroProfile,
  evaluateGoalVsMealsAndWorkouts,
  isGlobalTestDataClearedFlagActive,
  loadClientGoalMacroProfile,
  triggerMacroGoalQuestionnaire,
  WORKOUT_GOAL_SELECTOR_OPTIONS,
} from '../utils/clientGoalMacroProfile';

interface GoalMealWorkoutAssumptionsPanelProps {
  mealSchedules: MealScheduleEntry[];
  workoutLogs: WorkoutLog[];
  bookings?: Booking[];
  selectedDateIso: string;
  fallbackTargets?: {
    caloriesKcal: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
  };
  defaultExpanded?: boolean;
  extraMealRefreshTrigger?: number | string;
  currentUserId?: string | null;
  clientName?: string;
  includeSeededForRegistered?: boolean;
  isClearedBlankState?: boolean;
}

export const GoalMealWorkoutAssumptionsPanel: React.FC<
  GoalMealWorkoutAssumptionsPanelProps
> = ({
  mealSchedules,
  workoutLogs,
  bookings = [],
  selectedDateIso,
  fallbackTargets,
  defaultExpanded = false,
  extraMealRefreshTrigger,
  currentUserId = null,
  clientName,
  includeSeededForRegistered = false,
  isClearedBlankState = false,
}) => {
  const [profile, setProfile] = useState<ClientGoalMacroProfile | null>(() =>
    loadClientGoalMacroProfile()
  );
  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const syncProfile = () => {
      setProfile(loadClientGoalMacroProfile());
      setRefreshTick((t) => t + 1);
    };
    window.addEventListener('collett-goal-macro-profile-updated', syncProfile);
    window.addEventListener('collett-macro-targets-updated', syncProfile);
    window.addEventListener(AI_MEALS_UPDATED_EVENT, syncProfile);
    window.addEventListener(ALL_TEST_DATA_CLEARED_EVENT, syncProfile);
    window.addEventListener('storage', syncProfile);
    return () => {
      window.removeEventListener(
        'collett-goal-macro-profile-updated',
        syncProfile
      );
      window.removeEventListener('collett-macro-targets-updated', syncProfile);
      window.removeEventListener(AI_MEALS_UPDATED_EVENT, syncProfile);
      window.removeEventListener(ALL_TEST_DATA_CLEARED_EVENT, syncProfile);
      window.removeEventListener('storage', syncProfile);
    };
  }, []);

  const isBlankCleared = Boolean(isClearedBlankState || isGlobalTestDataClearedFlagActive());

  const evaluation = useMemo(
    () =>
      evaluateGoalVsMealsAndWorkouts({
        profile,
        mealSchedules,
        workoutLogs,
        bookings,
        selectedDateIso,
        currentUserId,
        clientName,
        includeSeededForRegistered: isBlankCleared ? false : includeSeededForRegistered,
        fallbackTargets,
      }),
    [
      profile,
      mealSchedules,
      workoutLogs,
      bookings,
      selectedDateIso,
      currentUserId,
      clientName,
      includeSeededForRegistered,
      isBlankCleared,
      fallbackTargets,
      refreshTick,
      extraMealRefreshTrigger,
    ]
  );

  if (
    isBlankCleared &&
    !profile &&
    evaluation.loggedMealsCount === 0 &&
    evaluation.workoutsLoggedLast7Days === 0 &&
    !evaluation.hasConfiguredTargets
  ) {
    return null;
  }

  const toneBadgeClasses = (tone: 'emerald' | 'amber' | 'sky' | 'rose') => {
    switch (tone) {
      case 'emerald':
        return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
      case 'amber':
        return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
      case 'sky':
        return 'border-sky-500/40 bg-sky-500/15 text-sky-300';
      case 'rose':
        return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
    }
  };

  const toneCardClasses = (tone: 'emerald' | 'amber' | 'sky' | 'rose') => {
    switch (tone) {
      case 'emerald':
        return 'border-emerald-500/30 bg-emerald-950/15';
      case 'amber':
        return 'border-amber-500/30 bg-amber-950/15';
      case 'sky':
        return 'border-sky-500/30 bg-sky-950/15';
      case 'rose':
        return 'border-rose-500/30 bg-rose-950/15';
    }
  };

  return (
    <div className="rounded-3xl border border-amber-500/35 bg-zinc-900/90 shadow-xl overflow-hidden">
      {/* Top Collapsible Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-amber-500/12 via-emerald-500/8 to-zinc-900 border-b border-zinc-800/80">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex flex-1 items-start sm:items-center gap-3 text-left cursor-pointer"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/15 text-amber-400">
            <Target className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                Goal Assumptions · Meal Uploads vs Workout Diary
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                  evaluation.hasConfiguredTargets
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-500/40 bg-amber-500/15 text-amber-300 animate-pulse'
                }`}
              >
                {evaluation.hasConfiguredTargets
                  ? `Goal: ${evaluation.goalLabel}`
                  : 'Workout Goal & Calories Pending (Complete Questionnaire)'}
              </span>
            </div>
            <p className="mt-0.5 text-xs sm:text-sm font-bold text-white">
              {evaluation.overallAlignmentHeadline}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              triggerMacroGoalQuestionnaire({
                triggerSource: 'manual',
                forceOpen: true,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/15 px-3.5 py-2 text-[11px] font-black uppercase tracking-wider text-amber-300 hover:bg-amber-500 hover:text-zinc-950 transition cursor-pointer"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            {evaluation.hasProfile
              ? 'Update Goal & Macro Questionnaire'
              : 'Complete Macro & Goal Questionnaire'}
          </button>
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs font-semibold text-zinc-200 hover:text-white transition cursor-pointer"
            aria-label="Toggle Goal Assumptions Panel"
          >
            <span>{isExpanded ? 'Close' : 'Open Goal Assumptions'}</span>
            {isExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="p-5 space-y-5">
          {/* Prompt Banner if questionnaire or Workout Goal hasn't been selected yet */}
          {!evaluation.hasProfile && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4" />
                    Personalise Your Goal &amp; Macro Assumptions
                  </p>
                  <p className="text-xs text-zinc-300">
                    {evaluation.hasConfiguredTargets ? (
                      <>
                        Using your selected Workout Goal target:{' '}
                        <strong className="text-white">
                          {evaluation.targetCaloriesKcal} kcal &amp;{' '}
                          {evaluation.targetProteinGrams}g protein/day
                        </strong>
                        . Complete your full Questionnaire anytime to fine-tune BMR/TDEE and
                        workout schedule.
                      </>
                    ) : (
                      <>
                        We do not assume your daily required calories until you select a{' '}
                        <strong className="text-white">Workout Goal</strong> below or complete
                        your Questionnaire.
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    triggerMacroGoalQuestionnaire({
                      triggerSource: 'manual',
                      forceOpen: true,
                    })
                  }
                  className="shrink-0 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-400 transition cursor-pointer"
                >
                  Start Questionnaire
                </button>
              </div>

              {!evaluation.hasConfiguredTargets && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {WORKOUT_GOAL_SELECTOR_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        applySelectedWorkoutGoalAssumedCalories(opt.id, {
                          userId: currentUserId,
                          weeklyWorkoutTarget: opt.defaultTrainingDaysPerWeek,
                          source: 'goal_assumptions_panel',
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-amber-400/50 bg-zinc-950/70 hover:bg-amber-400 hover:text-zinc-950 text-xs font-bold text-amber-200 transition cursor-pointer"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Top Metric Comparison Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3.5">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-zinc-400">
                <span>Meal Calories vs Goal</span>
                <Flame className="h-3.5 w-3.5 text-amber-400" />
              </div>
              <p className="mt-1 font-display text-xl font-bold text-white">
                {evaluation.consumedCaloriesKcal.toLocaleString()}{' '}
                <span className="text-xs font-normal text-zinc-400">
                  {evaluation.hasConfiguredTargets
                    ? `/ ${evaluation.targetCaloriesKcal.toLocaleString()} kcal`
                    : 'kcal logged (goal pending)'}
                </span>
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                {evaluation.loggedMealsCount} meal
                {evaluation.loggedMealsCount === 1 ? '' : 's'} logged (
                {evaluation.photoMealsCount} photo scan
                {evaluation.photoMealsCount === 1 ? '' : 's'})
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3.5">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-zinc-400">
                <span>Protein vs Goal Target</span>
                <Utensils className="h-3.5 w-3.5 text-rose-400" />
              </div>
              <p className="mt-1 font-display text-xl font-bold text-white">
                {evaluation.consumedProteinGrams}g{' '}
                <span className="text-xs font-normal text-zinc-400">
                  {evaluation.hasConfiguredTargets
                    ? `/ ${evaluation.targetProteinGrams}g`
                    : '(goal pending)'}
                </span>
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                {evaluation.hasConfiguredTargets
                  ? `Actual: ${evaluation.proteinPerKgActual}g/kg (Target: ${evaluation.proteinPerKgTarget}g/kg)`
                  : `Actual: ${evaluation.proteinPerKgActual}g/kg`}
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3.5">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-zinc-400">
                <span>Workout Diary Output</span>
                <Dumbbell className="h-3.5 w-3.5 text-sky-400" />
              </div>
              <p className="mt-1 font-display text-xl font-bold text-white">
                {evaluation.setsCompletedToday} Sets{' '}
                <span className="text-xs font-normal text-zinc-400">
                  · ~{evaluation.estimatedExerciseBurnTodayKcal} kcal burn
                </span>
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                7-Day Frequency: {evaluation.workoutsLoggedLast7Days}/
                {evaluation.weeklyWorkoutTarget} sessions
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3.5">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-zinc-400">
                <span>Goal Weight Trajectory</span>
                <Scale className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <p className="mt-1 font-display text-xl font-bold text-white">
                {profile
                  ? `${profile.currentWeightKg}kg → ${profile.targetWeightKg}kg`
                  : evaluation.goalLabel}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Net vs TDEE+Workouts:{' '}
                {evaluation.netCalorieBalanceTodayKcal >= 0
                  ? `+${evaluation.netCalorieBalanceTodayKcal}`
                  : evaluation.netCalorieBalanceTodayKcal}{' '}
                kcal
              </p>
            </div>
          </div>

          {/* 4 Goal Assumption Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {evaluation.goalAssumptionCards.map((card) => (
              <div
                key={card.id}
                className={`rounded-2xl border p-4 space-y-2 ${toneCardClasses(
                  card.tone
                )}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5 text-amber-400" />
                    {card.title}
                  </h4>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${toneBadgeClasses(
                      card.tone
                    )}`}
                  >
                    {card.verdictBadge}
                  </span>
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed">
                  {card.assumptionText}
                </p>
                <p className="text-[11px] font-semibold text-amber-300/95 border-t border-white/10 pt-2">
                  Coach Assumption Advice: {card.recommendationText}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
