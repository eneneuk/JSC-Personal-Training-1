import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Dumbbell,
  Flame,
  Scale,
  Sparkles,
  Target,
  Utensils,
  X,
} from 'lucide-react';
import {
  ACTIVITY_MULTIPLIERS,
  BiologicalSex,
  calculateMacrosFromQuestionnaire,
  ClientGoalMacroProfile,
  DailyActivityTier,
  hasUserCompletedQuestionnaire,
  loadClientGoalMacroProfile,
  markUserQuestionnaireCompleted,
  PRIMARY_GOAL_METADATA,
  PrimaryGoalType,
  saveClientGoalMacroProfile,
  TrainingStyleFocus,
} from '../utils/clientGoalMacroProfile';

import {
  doesPopupPassFrequencyCheck,
  loadAutomatedPopupConfig,
  recordPopupImpression,
} from '../utils/automatedPopupSettings';
import {
  buildBespokeWeeklyRoutineForUser,
  loadWorkoutMasterConfig,
  WORKOUT_MASTER_UPDATED_EVENT,
} from '../utils/workoutMasterConfig';
import {
  ALL_DAYS_OF_WEEK,
  getDefaultSelectedTrainingDays,
  loadGlobalPreselectedExercises,
} from './ClientWorkoutRoutinePlannerTab';
import { MemberGoal } from '../types';

interface BasicMacroGoalQuestionnaireModalProps {
  currentUserId?: string | null;
  currentClientName?: string;
  isTrainerAdmin?: boolean;
  onSyncProfileToApp?: (profile: ClientGoalMacroProfile) => void;
}

export const BasicMacroGoalQuestionnaireModal: React.FC<
  BasicMacroGoalQuestionnaireModalProps
> = ({ currentUserId, currentClientName, isTrainerAdmin = false, onSyncProfileToApp }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [triggerSource, setTriggerSource] = useState<
    'registration' | 'session_booking' | 'manual'
  >('manual');
  const [clientName, setClientName] = useState<string>(currentClientName || '');
  const [bookedSessionTitle, setBookedSessionTitle] = useState<string>('');
  const [savedSuccessStep, setSavedSuccessStep] = useState(false);

  // Form fields
  const [primaryGoal, setPrimaryGoal] = useState<PrimaryGoalType>('lose_weight');
  const [selectedGoals, setSelectedGoals] = useState<PrimaryGoalType[]>(['lose_weight']);
  const [workoutMasterConfig, setWorkoutMasterConfig] = useState(() => loadWorkoutMasterConfig());
  const [specificGoalStatement, setSpecificGoalStatement] = useState<string>('');
  const [sex, setSex] = useState<BiologicalSex>('male');
  const [age, setAge] = useState<number>(34);
  const [heightCm, setHeightCm] = useState<number>(175);
  const [currentWeightKg, setCurrentWeightKg] = useState<number>(82);
  const [targetWeightKg, setTargetWeightKg] = useState<number>(75);
  const [activityTier, setActivityTier] = useState<DailyActivityTier>('lightly_active');
  const [weeklyWorkoutTarget, setWeeklyWorkoutTarget] = useState<number>(3);
  const [trainingFocus, setTrainingFocus] = useState<TrainingStyleFocus>(
    'fat_loss_metcon'
  );

  // Optional custom macro overrides
  const [useCustomMacroOverride, setUseCustomMacroOverride] = useState(false);
  const [customCalories, setCustomCalories] = useState<number>(2100);
  const [customProtein, setCustomProtein] = useState<number>(165);
  const [customCarbs, setCustomCarbs] = useState<number>(195);
  const [customFat, setCustomFat] = useState<number>(65);
  const [calorieAdjustmentWeeks, setCalorieAdjustmentWeeks] = useState<1 | 2 | 3 | 4>(2);

  useEffect(() => {
    const syncWm = () => setWorkoutMasterConfig(loadWorkoutMasterConfig());
    window.addEventListener(WORKOUT_MASTER_UPDATED_EVENT, syncWm);
    return () => window.removeEventListener(WORKOUT_MASTER_UPDATED_EVENT, syncWm);
  }, []);

  const hydrateFromExisting = (existing: ClientGoalMacroProfile | null) => {
    if (!existing) return;
    setPrimaryGoal(existing.primaryGoal);
    setSelectedGoals(
      Array.isArray(existing.selectedGoals) && existing.selectedGoals.length > 0
        ? existing.selectedGoals
        : [existing.primaryGoal]
    );
    setSpecificGoalStatement(existing.specificGoalStatement || '');
    setSex(existing.sex);
    setAge(existing.age);
    setHeightCm(existing.heightCm);
    setCurrentWeightKg(existing.currentWeightKg);
    setTargetWeightKg(existing.targetWeightKg);
    setActivityTier(existing.activityTier);
    setWeeklyWorkoutTarget(existing.weeklyWorkoutTarget);
    setTrainingFocus(existing.trainingFocus);
    setCustomCalories(existing.targetCaloriesKcal);
    setCustomProtein(existing.targetProteinGrams);
    setCustomCarbs(existing.targetCarbsGrams);
    setCustomFat(existing.targetFatGrams);
  };

  useEffect(() => {
    const existing = loadClientGoalMacroProfile();
    if (existing) {
      hydrateFromExisting(existing);
    }
  }, []);

  useEffect(() => {
    const handleOpenEvent = (event: Event) => {
      const customEvt = event as CustomEvent<{
        triggerSource?: 'registration' | 'session_booking' | 'manual';
        clientName?: string;
        bookedSessionTitle?: string;
        forceOpen?: boolean;
      }>;
      const detail = customEvt.detail || {};
      const src = detail.triggerSource || 'manual';

      // Never auto-open for Admin users unless explicitly opened/previewed from the Admin Panel (forceOpen)
      if (isTrainerAdmin && !detail.forceOpen) {
        return;
      }

      // Never open the "What is your goal" questionnaire when a client books sessions
      if (src === 'session_booking') {
        return;
      }

      if (!detail.forceOpen && src === 'registration') {
        if (hasUserCompletedQuestionnaire(currentUserId)) {
          return;
        }
        const popupConfig = loadAutomatedPopupConfig();
        const rule = popupConfig.rules.basic_macro_goal_questionnaire;
        if (!popupConfig.masterEnabled || !rule || !rule.enabled) {
          return;
        }
        if (rule.triggerType === 'manual_only') {
          return;
        }
        if (rule.triggerType === 'on_booking') {
          return;
        }
        if (!doesPopupPassFrequencyCheck(rule)) {
          return;
        }

        const delayMs = Math.max(0, (rule.delaySeconds || 0) * 1000);
        window.setTimeout(() => {
          if (hasUserCompletedQuestionnaire(currentUserId)) {
            return;
          }
          const existing = loadClientGoalMacroProfile();
          if (existing) {
            hydrateFromExisting(existing);
          }
          setTriggerSource(src);
          if (detail.clientName) {
            setClientName(detail.clientName);
          } else if (currentClientName) {
            setClientName(currentClientName);
          }
          setBookedSessionTitle(detail.bookedSessionTitle || '');
          setSavedSuccessStep(false);
          recordPopupImpression('basic_macro_goal_questionnaire');
          setIsOpen(true);
          if (rule.autoCloseSeconds > 0) {
            window.setTimeout(() => {
              setIsOpen(false);
            }, rule.autoCloseSeconds * 1000);
          }
        }, delayMs);
        return;
      }

      const existing = loadClientGoalMacroProfile();
      if (existing) {
        hydrateFromExisting(existing);
      }
      setTriggerSource(src);
      if (detail.clientName) {
        setClientName(detail.clientName);
      } else if (currentClientName) {
        setClientName(currentClientName);
      }
      setBookedSessionTitle(detail.bookedSessionTitle || '');
      setSavedSuccessStep(false);
      setIsOpen(true);
    };

    window.addEventListener(
      'collett-open-macro-goal-questionnaire',
      handleOpenEvent as EventListener
    );
    return () => {
      window.removeEventListener(
        'collett-open-macro-goal-questionnaire',
        handleOpenEvent as EventListener
      );
    };
  }, [currentUserId, currentClientName, isTrainerAdmin]);

  const recommendation = useMemo(
    () =>
      calculateMacrosFromQuestionnaire({
        primaryGoal,
        selectedGoals,
        specificGoalStatement,
        sex,
        age,
        heightCm,
        currentWeightKg,
        targetWeightKg,
        activityTier,
        weeklyWorkoutTarget,
        trainingFocus,
      }),
    [
      primaryGoal,
      selectedGoals,
      specificGoalStatement,
      sex,
      age,
      heightCm,
      currentWeightKg,
      targetWeightKg,
      activityTier,
      weeklyWorkoutTarget,
      trainingFocus,
    ]
  );

  const exampleWorkoutPreview = useMemo(() => {
    const mappedGoals = Array.from(
      new Set(selectedGoals.map((g) => PRIMARY_GOAL_METADATA[g].memberGoalCategory))
    ) as MemberGoal[];
    const trainingDays = getDefaultSelectedTrainingDays(Number(weeklyWorkoutTarget) || 3);
    const plan = buildBespokeWeeklyRoutineForUser({
      profile: {
        uid: currentUserId || 'preview_user',
        displayName: clientName || currentClientName || 'Member',
        sex: sex === 'female' ? 'Female' : 'Male',
        age: Number(age) || 34,
        heightCm: Number(heightCm) || 175,
        baselineWeightKg: Number(currentWeightKg) || 78,
        primaryGoal: mappedGoals[0] || 'Strength Training',
        selectedGoals: mappedGoals,
        preferredTrainingDaysPerWeek: Number(weeklyWorkoutTarget) || 3,
      },
      trainingDays,
      selectedGoalsOverride: mappedGoals,
      config: workoutMasterConfig,
      catalog: loadGlobalPreselectedExercises(),
    });
    const activeDays = ALL_DAYS_OF_WEEK.filter(
      (d) => trainingDays.includes(d) && (plan[d]?.exercises?.length || 0) > 0
    );
    return {
      mappedGoals,
      trainingDays,
      days: activeDays.map((d) => plan[d]),
    };
  }, [
    selectedGoals,
    weeklyWorkoutTarget,
    currentUserId,
    clientName,
    currentClientName,
    sex,
    age,
    heightCm,
    currentWeightKg,
    workoutMasterConfig,
  ]);

  // Keep custom macro fields synced with recommendation when override is off
  useEffect(() => {
    if (!useCustomMacroOverride) {
      setCustomCalories(recommendation.targetCaloriesKcal);
      setCustomProtein(recommendation.targetProteinGrams);
      setCustomCarbs(recommendation.targetCarbsGrams);
      setCustomFat(recommendation.targetFatGrams);
    }
  }, [recommendation, useCustomMacroOverride]);

  const handleSelectGoal = (goal: PrimaryGoalType) => {
    const allowMultiple = workoutMasterConfig.questionnaireSettings.allowMultipleGoals;
    const maxGoals = Math.max(1, workoutMasterConfig.questionnaireSettings.maxSelectableGoals);

    if (!allowMultiple) {
      setPrimaryGoal(goal);
      setSelectedGoals([goal]);
    } else {
      setSelectedGoals((prev) => {
        if (prev.includes(goal)) {
          if (prev.length <= 1) return prev;
          const next = prev.filter((g) => g !== goal);
          setPrimaryGoal(next[0]);
          return next;
        }
        if (prev.length >= maxGoals) {
          const next = [...prev.slice(0, maxGoals - 1), goal];
          setPrimaryGoal(next[0]);
          return next;
        }
        const next = [...prev, goal];
        if (next.length === 1) setPrimaryGoal(goal);
        return next;
      });
    }

    setTrainingFocus(PRIMARY_GOAL_METADATA[goal].defaultTrainingFocus);
    if (goal === 'lose_weight' && targetWeightKg >= currentWeightKg) {
      setTargetWeightKg(Math.max(48, Math.round(currentWeightKg - 5)));
    } else if (goal === 'build_muscle' && targetWeightKg <= currentWeightKg) {
      setTargetWeightKg(Math.round(currentWeightKg + 4));
    } else if (goal === 'body_recomp') {
      setTargetWeightKg(currentWeightKg);
    }
  };

  const handleSaveQuestionnaire = (e: React.FormEvent) => {
    e.preventDefault();
    const finalCalories = useCustomMacroOverride
      ? Math.max(1100, Number(customCalories) || recommendation.targetCaloriesKcal)
      : recommendation.targetCaloriesKcal;
    const finalProtein = useCustomMacroOverride
      ? Math.max(50, Number(customProtein) || recommendation.targetProteinGrams)
      : recommendation.targetProteinGrams;
    const finalCarbs = useCustomMacroOverride
      ? Math.max(40, Number(customCarbs) || recommendation.targetCarbsGrams)
      : recommendation.targetCarbsGrams;
    const finalFat = useCustomMacroOverride
      ? Math.max(25, Number(customFat) || recommendation.targetFatGrams)
      : recommendation.targetFatGrams;

    const goalMeta = PRIMARY_GOAL_METADATA[primaryGoal];
    const effectiveGoals =
      selectedGoals.length > 0 ? selectedGoals : [primaryGoal];
    const effectiveMemberGoals = Array.from(
      new Set(effectiveGoals.map((g) => PRIMARY_GOAL_METADATA[g].memberGoalCategory))
    ) as MemberGoal[];
    const autoGoalStatement =
      specificGoalStatement.trim() ||
      `${recommendation.specificGoalLabel}: ${currentWeightKg}kg → ${targetWeightKg}kg (${weeklyWorkoutTarget} workouts/week, ${finalCalories} kcal & ${finalProtein}g protein/day)`;

    const profile: ClientGoalMacroProfile = {
      completedAt:
        loadClientGoalMacroProfile()?.completedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      triggerSource,
      clientName: clientName || currentClientName || 'Member',
      primaryGoal,
      selectedGoals: effectiveGoals,
      selectedMemberGoals: effectiveMemberGoals,
      memberGoalCategory: goalMeta.memberGoalCategory,
      specificGoalLabel: recommendation.specificGoalLabel,
      specificGoalStatement: autoGoalStatement,
      sex,
      age: Number(age) || 34,
      heightCm: Number(heightCm) || 175,
      currentWeightKg: Number(currentWeightKg) || 78,
      targetWeightKg: Number(targetWeightKg) || 74,
      activityTier,
      weeklyWorkoutTarget: Number(weeklyWorkoutTarget) || 3,
      trainingFocus,
      bmrKcal: recommendation.bmrKcal,
      maintenanceTdeeKcal: recommendation.maintenanceTdeeKcal,
      dailyCalorieDeltaKcal: recommendation.dailyCalorieDeltaKcal,
      targetCaloriesKcal: finalCalories,
      targetProteinGrams: finalProtein,
      targetCarbsGrams: finalCarbs,
      targetFatGrams: finalFat,
      targetWaterLitres: recommendation.targetWaterLitres,
      proteinPerKg:
        Math.round((finalProtein / Math.max(40, currentWeightKg)) * 10) / 10,
      estimatedWorkoutBurnPerSessionKcal:
        recommendation.estimatedWorkoutBurnPerSessionKcal,
    };

    saveClientGoalMacroProfile(profile);
    markUserQuestionnaireCompleted(currentUserId, 'macro_goal_questionnaire', {
      workoutGoalType: primaryGoal,
      workoutGoalLabel: recommendation.specificGoalLabel,
    });
    if (onSyncProfileToApp) {
      onSyncProfileToApp(profile);
    }
    setSavedSuccessStep(true);
  };

  if (!isOpen) return null;

  const finalDisplayCalories = useCustomMacroOverride
    ? customCalories
    : recommendation.targetCaloriesKcal;
  const finalDisplayProtein = useCustomMacroOverride
    ? customProtein
    : recommendation.targetProteinGrams;
  const finalDisplayCarbs = useCustomMacroOverride
    ? customCarbs
    : recommendation.targetCarbsGrams;
  const finalDisplayFat = useCustomMacroOverride
    ? customFat
    : recommendation.targetFatGrams;

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-zinc-950/85 p-3 sm:p-5 backdrop-blur-md overflow-y-auto">
      <div className="relative my-auto w-full max-w-4xl rounded-3xl border border-amber-500/40 bg-zinc-900 text-white shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="border-b border-zinc-800 bg-gradient-to-r from-amber-500/15 via-emerald-500/10 to-zinc-900 px-6 py-5 flex items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              {triggerSource === 'registration'
                ? 'Welcome Registration Step · Complete Your Macros & Goal Profile'
                : triggerSource === 'session_booking'
                ? `Session Booked${bookedSessionTitle ? ` (${bookedSessionTitle})` : ''} · Calibrate Your Macros & Goal`
                : 'Personal Macro & Specific Goal Questionnaire'}
            </div>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-white">
              {clientName ? `${clientName}'s ` : ''}Goal, Calorie & Macro Baseline Questionnaire
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-zinc-300 max-w-3xl">
              Complete this quick profile so we can calculate your exact daily{' '}
              <strong className="text-amber-300">Calories, Protein, Carbs & Fats</strong> and
              automatically evaluate how your <strong className="text-emerald-300">Meal Uploads</strong> and{' '}
              <strong className="text-sky-300">Workout Diary</strong> compare against your goal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="rounded-xl border border-zinc-700 bg-zinc-800/80 p-2 text-zinc-400 hover:border-zinc-600 hover:text-white transition"
            title="Close questionnaire"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {savedSuccessStep ? (
          <div className="p-6 sm:p-8 space-y-6">
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 flex items-start gap-4">
              <CheckCircle2 className="h-7 w-7 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h3 className="text-lg font-black uppercase tracking-tight text-white">
                  Macros & Specific Goal Assumptions Locked In!
                </h3>
                <p className="text-sm text-zinc-200 leading-relaxed">
                  Your daily targets have been synced across{' '}
                  <strong className="text-amber-300">Fitness Tracker</strong> and the{' '}
                  <strong className="text-emerald-300">AI Meal Scanner</strong>. Every meal you upload and workout you log will now be benchmarked against these assumptions:
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-amber-500/30 bg-zinc-950/80 p-3.5 text-center">
                <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  Daily Calories
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-amber-400">
                  {finalDisplayCalories.toLocaleString()}
                </p>
                <p className="text-[11px] text-zinc-500">kcal / day</p>
              </div>
              <div className="rounded-2xl border border-rose-500/30 bg-zinc-950/80 p-3.5 text-center">
                <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  Daily Protein
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-rose-400">
                  {finalDisplayProtein}g
                </p>
                <p className="text-[11px] text-zinc-500">
                  ~{Math.round((finalDisplayProtein / Math.max(40, currentWeightKg)) * 10) / 10}g / kg
                </p>
              </div>
              <div className="rounded-2xl border border-sky-500/30 bg-zinc-950/80 p-3.5 text-center">
                <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  Daily Carbs
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-sky-400">
                  {finalDisplayCarbs}g
                </p>
                <p className="text-[11px] text-zinc-500">Glycogen fuel</p>
              </div>
              <div className="rounded-2xl border border-amber-400/30 bg-zinc-950/80 p-3.5 text-center">
                <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  Daily Fat
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-amber-300">
                  {finalDisplayFat}g
                </p>
                <p className="text-[11px] text-zinc-500">Hormone balance</p>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 space-y-3">
              <p className="text-xs font-black uppercase tracking-widest text-amber-400">
                Active Goal Assumptions Applied To Your Meal Uploads & Workout Diary
              </p>
              <ul className="space-y-2.5 text-xs sm:text-sm text-zinc-200">
                {recommendation.baselineAssumptionsSummary.map((line, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-1 h-2 w-2 rounded-full bg-amber-400 shrink-0" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSavedSuccessStep(false)}
                className="rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:bg-zinc-700"
              >
                Adjust Answers
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-xl bg-amber-500 px-6 py-2.5 text-xs font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-400 shadow-lg shadow-amber-500/20"
              >
                Continue to App & Trackers
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSaveQuestionnaire}
            className="max-h-[80vh] overflow-y-auto p-5 sm:p-6 space-y-6"
          >
            {/* STEP 1: Specific Goal Selection (Supports Multiple Goals) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-amber-400">
                  <Target className="h-4 w-4" />
                  {workoutMasterConfig.questionnaireSettings.allowMultipleGoals
                    ? `1. Select Your Fitness & Physique Goals (Pick 1 to ${workoutMasterConfig.questionnaireSettings.maxSelectableGoals})`
                    : '1. What Is Your Primary Fitness & Physique Goal?'}
                </label>
                <span className="text-[11px] text-zinc-400">
                  {selectedGoals.length > 1
                    ? `${selectedGoals.length} goals blended — reshapes calories & your Example Workout Routine`
                    : 'Sets your calorie delta, protein & bespoke Workout Diary'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(Object.keys(PRIMARY_GOAL_METADATA) as PrimaryGoalType[]).map(
                  (goalKey) => {
                    const meta = PRIMARY_GOAL_METADATA[goalKey];
                    const goalIdx = selectedGoals.indexOf(goalKey);
                    const active = goalIdx !== -1;
                    return (
                      <button
                        key={goalKey}
                        type="button"
                        onClick={() => handleSelectGoal(goalKey)}
                        className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                          active
                            ? 'border-amber-500 bg-amber-500/15 shadow-lg shadow-amber-500/10'
                            : 'border-zinc-800 bg-zinc-950/70 hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-white">
                            {meta.label}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {active && (
                              <span className="rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase bg-emerald-500 text-zinc-950">
                                {goalIdx === 0 ? 'Primary' : 'Blended'}
                              </span>
                            )}
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-black uppercase ${
                                active
                                  ? 'bg-amber-500 text-zinc-950'
                                  : 'bg-zinc-800 text-zinc-400'
                              }`}
                            >
                              {meta.calorieDelta >= 0
                                ? `+${meta.calorieDelta} kcal`
                                : `${meta.calorieDelta} kcal`}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                          {meta.description}
                        </p>
                      </button>
                    );
                  }
                )}
              </div>

              <div className="pt-1">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                  Specific Personal Goal Target (Optional — e.g. "Drop 6kg for holiday & hit 100kg bench press")
                </label>
                <input
                  type="text"
                  value={specificGoalStatement}
                  onChange={(e) => setSpecificGoalStatement(e.target.value)}
                  placeholder="e.g., Lose 6kg of body fat while keeping muscle & training 3x/week"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-amber-300">
                    Variable Calorie Adjustment Time Period (1 / 2 / 3 / 4 Weeks)
                  </label>
                  <span className="text-[11px] text-zinc-400">
                    Calories will be adjusted frequently across this cycle
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {([1, 2, 3, 4] as const).map((weeks) => {
                    const active = calorieAdjustmentWeeks === weeks;
                    return (
                      <button
                        key={weeks}
                        type="button"
                        onClick={() => setCalorieAdjustmentWeeks(weeks)}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-amber-500 bg-amber-500/20 text-white shadow-sm'
                            : 'border-zinc-800 bg-zinc-950/80 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs sm:text-sm font-black">
                            {weeks} {weeks === 1 ? 'Week' : 'Weeks'}
                          </span>
                          {active && (
                            <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-black uppercase text-zinc-950">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[10px] text-zinc-400">
                          {weeks === 1
                            ? 'Rapid weekly calorie recalibration'
                            : `${weeks}-week dynamic calorie review block`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* STEP 2: Body Stats & Physiology */}
            <div className="space-y-3 border-t border-zinc-800 pt-5">
              <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-emerald-400">
                <Scale className="h-4 w-4" />
                2. Body Metrics & Physiology (For BMR & Protein/kg Calculation)
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                    Sex
                  </label>
                  <select
                    value={sex}
                    onChange={(e) => setSex(e.target.value as BiologicalSex)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-semibold text-white focus:border-amber-500 focus:outline-none"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                    Age (Years)
                  </label>
                  <input
                    type="number"
                    min={16}
                    max={95}
                    value={age}
                    onChange={(e) => setAge(Number(e.target.value))}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-semibold text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                    Height (cm)
                  </label>
                  <input
                    type="number"
                    min={135}
                    max={225}
                    value={heightCm}
                    onChange={(e) => setHeightCm(Number(e.target.value))}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-semibold text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                    Current Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={40}
                    max={220}
                    value={currentWeightKg}
                    onChange={(e) => setCurrentWeightKg(Number(e.target.value))}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-semibold text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] font-bold text-amber-300 mb-1">
                    Goal Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={40}
                    max={220}
                    value={targetWeightKg}
                    onChange={(e) => setTargetWeightKg(Number(e.target.value))}
                    className="w-full rounded-xl border border-amber-500/50 bg-zinc-950 px-3 py-2.5 text-sm font-semibold text-amber-300 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* STEP 3: Daily Activity & Weekly Training Schedule */}
            <div className="space-y-3 border-t border-zinc-800 pt-5">
              <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-sky-400">
                <Dumbbell className="h-4 w-4" />
                3. Daily Lifestyle Activity & Weekly Workout Diary Target
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                    Daytime Activity Level
                  </label>
                  <select
                    value={activityTier}
                    onChange={(e) =>
                      setActivityTier(e.target.value as DailyActivityTier)
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-semibold text-white focus:border-amber-500 focus:outline-none"
                  >
                    {(
                      Object.keys(ACTIVITY_MULTIPLIERS) as DailyActivityTier[]
                    ).map((tier) => (
                      <option key={tier} value={tier}>
                        {ACTIVITY_MULTIPLIERS[tier].label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    {ACTIVITY_MULTIPLIERS[activityTier].detail}
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                    Workouts / PT Sessions Per Week
                  </label>
                  <select
                    value={weeklyWorkoutTarget}
                    onChange={(e) =>
                      setWeeklyWorkoutTarget(Number(e.target.value))
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-semibold text-white focus:border-amber-500 focus:outline-none"
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <option key={n} value={n}>
                        {n} Session{n === 1 ? '' : 's'} / Week
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Used to benchmark your Workout Diary consistency
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                    Primary Training Style
                  </label>
                  <select
                    value={trainingFocus}
                    onChange={(e) =>
                      setTrainingFocus(e.target.value as TrainingStyleFocus)
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-semibold text-white focus:border-amber-500 focus:outline-none"
                  >
                    <option value="hypertrophy_strength">
                      Resistance, Hypertrophy & Strength
                    </option>
                    <option value="fat_loss_metcon">
                      Fat-Loss Conditioning & Circuit PT
                    </option>
                    <option value="hybrid_pt_running">
                      Hybrid Strength + Running / Cardio
                    </option>
                    <option value="endurance_cardio">
                      Endurance, 5K/10K & Aerobic Output
                    </option>
                  </select>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Est. ~{recommendation.estimatedWorkoutBurnPerSessionKcal} kcal burned per session
                  </p>
                </div>
              </div>
            </div>

            {/* STEP 4: Live Calculated Macros & Goal Assumptions Preview */}
            <div className="rounded-2xl border border-amber-500/40 bg-zinc-950/90 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flame className="h-5 w-5 text-amber-400" />
                  <h3 className="text-sm font-black uppercase tracking-wider text-white">
                    4. Your Calculated Daily Macro Targets & Goal Assumptions
                  </h3>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCustomMacroOverride}
                    onChange={(e) => setUseCustomMacroOverride(e.target.checked)}
                    className="rounded border-zinc-600 bg-zinc-800 text-amber-500 focus:ring-amber-500"
                  />
                  <span>Fine-tune macro numbers manually</span>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-amber-500/30 bg-zinc-900 p-3">
                  <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                    Daily Calories (kcal)
                  </p>
                  {useCustomMacroOverride ? (
                    <input
                      type="number"
                      value={customCalories}
                      onChange={(e) => setCustomCalories(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-amber-500/50 bg-zinc-950 px-2.5 py-1 text-lg font-black text-amber-400"
                    />
                  ) : (
                    <p className="mt-1 font-display text-2xl font-bold text-amber-400">
                      {recommendation.targetCaloriesKcal.toLocaleString()} kcal
                    </p>
                  )}
                  <p className="text-[11px] text-zinc-400">
                    TDEE ~{recommendation.maintenanceTdeeKcal} kcal (
                    {recommendation.dailyCalorieDeltaKcal >= 0
                      ? `+${recommendation.dailyCalorieDeltaKcal}`
                      : recommendation.dailyCalorieDeltaKcal}
                    )
                  </p>
                </div>

                <div className="rounded-xl border border-rose-500/30 bg-zinc-900 p-3">
                  <p className="text-[10px] font-black uppercase tracking-wider text-rose-300">
                    Protein Target (g)
                  </p>
                  {useCustomMacroOverride ? (
                    <input
                      type="number"
                      value={customProtein}
                      onChange={(e) => setCustomProtein(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-rose-500/50 bg-zinc-950 px-2.5 py-1 text-lg font-black text-rose-400"
                    />
                  ) : (
                    <p className="mt-1 font-display text-2xl font-bold text-rose-400">
                      {recommendation.targetProteinGrams}g
                    </p>
                  )}
                  <p className="text-[11px] text-zinc-400">
                    {recommendation.proteinPerKg}g/kg lean protection
                  </p>
                </div>

                <div className="rounded-xl border border-sky-500/30 bg-zinc-900 p-3">
                  <p className="text-[10px] font-black uppercase tracking-wider text-sky-300">
                    Carbohydrates (g)
                  </p>
                  {useCustomMacroOverride ? (
                    <input
                      type="number"
                      value={customCarbs}
                      onChange={(e) => setCustomCarbs(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-sky-500/50 bg-zinc-950 px-2.5 py-1 text-lg font-black text-sky-400"
                    />
                  ) : (
                    <p className="mt-1 font-display text-2xl font-bold text-sky-400">
                      {recommendation.targetCarbsGrams}g
                    </p>
                  )}
                  <p className="text-[11px] text-zinc-400">
                    Workout & glycogen fuel
                  </p>
                </div>

                <div className="rounded-xl border border-amber-400/30 bg-zinc-900 p-3">
                  <p className="text-[10px] font-black uppercase tracking-wider text-amber-200">
                    Dietary Fats (g)
                  </p>
                  {useCustomMacroOverride ? (
                    <input
                      type="number"
                      value={customFat}
                      onChange={(e) => setCustomFat(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-amber-400/50 bg-zinc-950 px-2.5 py-1 text-lg font-black text-amber-300"
                    />
                  ) : (
                    <p className="mt-1 font-display text-2xl font-bold text-amber-300">
                      {recommendation.targetFatGrams}g
                    </p>
                  )}
                  <p className="text-[11px] text-zinc-400">
                    Essential hormone &amp; joint support
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-emerald-400">
                  <Utensils className="h-3.5 w-3.5" />
                  <Activity className="h-3.5 w-3.5" />
                  <span>
                    How We Compare Your Meal Uploads & Workout Diary Thereafter:
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-zinc-300">
                  {recommendation.baselineAssumptionsSummary.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Dynamic Example Bespoke Workout Routine Preview */}
              <div className="rounded-xl border border-amber-500/35 bg-zinc-900/95 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-amber-300">
                    <Dumbbell className="h-3.5 w-3.5" />
                    <span>
                      Example Bespoke {exampleWorkoutPreview.trainingDays.length}-Day Workout Diary Preview (
                      {exampleWorkoutPreview.mappedGoals.join(' + ')})
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-400">
                    {sex === 'female' ? 'Female' : 'Male'} · {currentWeightKg}kg · {heightCm}cm
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {exampleWorkoutPreview.days.slice(0, 4).map((dayItem) => (
                    <div
                      key={dayItem.day}
                      className="rounded-lg border border-zinc-800 bg-zinc-950/90 p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-mono font-bold uppercase text-amber-400">
                          {dayItem.day}
                        </span>
                        <span className="text-[10px] text-zinc-400 truncate max-w-[190px]">
                          {dayItem.focusTitle}
                        </span>
                      </div>
                      <ul className="space-y-0.5 text-[11px] text-zinc-300 font-mono">
                        {dayItem.exercises.slice(0, 3).map((ex) => (
                          <li key={ex.id} className="truncate">
                            • {ex.title} ({ex.sets}×{ex.reps}{' '}
                            {ex.weightKg > 0 ? `@ ${ex.weightKg}kg` : 'Pace'})
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-xl border border-zinc-700 bg-zinc-800/80 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-300 hover:bg-zinc-800"
              >
                Skip For Now
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-xs sm:text-sm font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-400 transition shadow-lg shadow-amber-500/25"
              >
                <CheckCircle2 className="h-4 w-4" />
                Save My Macros & Activate Goal Assumptions
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
