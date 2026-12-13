import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flame,
  SlidersHorizontal,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  FitnessProgressEntry,
  MealScheduleEntry,
  MemberProfile,
  WorkoutLog,
} from '../types';
import { formatLocalIsoDate } from '../data/seedData';
import { AiMacroConsistencyCoachPanel } from './AiMacroConsistencyCoachPanel';
import { ConsistencyStreakBadgePanel } from './ConsistencyStreakBadgePanel';
import { WeeklyConsistencyScoreChart } from './WeeklyConsistencyScoreChart';
import { WeeklyMacroConsistencySummaryPanel } from './WeeklyMacroConsistencySummaryPanel';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';
import { syncUnifiedDailyMacroTargets } from '../utils/clientGoalMacroProfile';

const HUB_MACRO_TARGETS_STORAGE_KEY = 'collett_client_hub_macro_targets_v1';

interface MobileFitnessHubQuickSheetProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  members: MemberProfile[];
  mealSchedules: MealScheduleEntry[];
  workoutLogs: WorkoutLog[];
  progressCheckins: FitnessProgressEntry[];
  onCreateMealSchedule?: (
    entry: Omit<MealScheduleEntry, 'id' | 'createdAt'>
  ) => Promise<void>;
  onNavigateToFullFitnessHub: () => void;
}

interface SmoothQuickBarFillProps {
  pct: number;
  colorClass: string;
  delayMs?: number;
}

const SmoothQuickBarFill: React.FC<SmoothQuickBarFillProps> = ({
  pct,
  colorClass,
  delayMs = 0,
}) => {
  const clampedTarget = Math.min(100, Math.max(0, Number.isFinite(pct) ? pct : 0));
  const [renderedWidth, setRenderedWidth] = useState<number>(0);
  const hasMountedRef = React.useRef<boolean>(false);

  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        hasMountedRef.current = true;
        setRenderedWidth(clampedTarget);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [clampedTarget]);

  return (
    <div
      className={`h-full rounded-full macro-progress-fill ${colorClass}`}
      style={{
        width: `${renderedWidth}%`,
        transitionDelay: !hasMountedRef.current && delayMs > 0 ? `${delayMs}ms` : '0ms',
      }}
    />
  );
};

export const MobileFitnessHubQuickSheet: React.FC<MobileFitnessHubQuickSheetProps> = ({
  isOpen,
  onClose,
  currentUser,
  members,
  mealSchedules,
  workoutLogs,
  progressCheckins,
  onCreateMealSchedule,
  onNavigateToFullFitnessHub,
}) => {
  const myProfile = useMemo(
    () => members.find((m) => m.uid === currentUser?.uid) || null,
    [members, currentUser]
  );

  const todayIso = useMemo(() => formatLocalIsoDate(new Date()), []);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(todayIso);
  const [activeSubView, setActiveSubView] = useState<
    'all' | 'macros' | 'consistency'
  >('all');

  // Target Macros synced with localStorage & profile
  const [targetDailyCalories, setTargetDailyCalories] = useState<number>(2350);
  const [targetProteinGrams, setTargetProteinGrams] = useState<number>(175);
  const [targetCarbsGrams, setTargetCarbsGrams] = useState<number>(230);
  const [targetFatGrams, setTargetFatGrams] = useState<number>(70);

  const [isEditingTargets, setIsEditingTargets] = useState<boolean>(false);
  const [draftCalories, setDraftCalories] = useState<number>(2350);
  const [draftProtein, setDraftProtein] = useState<number>(175);
  const [draftCarbs, setDraftCarbs] = useState<number>(230);
  const [draftFat, setDraftFat] = useState<number>(70);
  const [savedTargetsToast, setSavedTargetsToast] = useState<boolean>(false);

  const loadStoredState = React.useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedMacros = window.localStorage.getItem(HUB_MACRO_TARGETS_STORAGE_KEY);
      if (savedMacros) {
        const parsed = JSON.parse(savedMacros);
        const kcal =
          myProfile?.targetDailyCalories || Number(parsed.caloriesKcal) || 2350;
        const p =
          myProfile?.targetProteinGrams || Number(parsed.proteinGrams) || 175;
        const c =
          myProfile?.targetCarbsGrams || Number(parsed.carbsGrams) || 230;
        const f = myProfile?.targetFatGrams || Number(parsed.fatGrams) || 70;
        setTargetDailyCalories(kcal);
        setTargetProteinGrams(p);
        setTargetCarbsGrams(c);
        setTargetFatGrams(f);
      } else if (myProfile) {
        if (myProfile.targetDailyCalories)
          setTargetDailyCalories(myProfile.targetDailyCalories);
        if (myProfile.targetProteinGrams)
          setTargetProteinGrams(myProfile.targetProteinGrams);
        if (myProfile.targetCarbsGrams)
          setTargetCarbsGrams(myProfile.targetCarbsGrams);
        if (myProfile.targetFatGrams) setTargetFatGrams(myProfile.targetFatGrams);
      }
    } catch {
      // ignore storage errors
    }
  }, [myProfile]);

  useEffect(() => {
    if (isOpen) {
      loadStoredState();
    }
  }, [isOpen, loadStoredState]);

  useEffect(() => {
    const handleSync = () => loadStoredState();
    window.addEventListener('collett-macro-targets-updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('collett-macro-targets-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, [loadStoredState]);

  // Compute daily meal nutrition totals for selectedDateIso
  const selectedDayNutrition = useMemo(() => {
    const activeUid = currentUser?.uid || 'client_personal_log';
    const myMeals = mealSchedules.filter(
      (m) => m.userId === activeUid || m.userId === 'client_personal_log'
    );
    const relevantMeals =
      myMeals.length > 0
        ? myMeals
        : currentUser
          ? mealSchedules.filter(
              (m) =>
                m.userId === currentUser.uid ||
                m.userId === 'client_personal_log' ||
                m.sharedWithTeam
            )
          : mealSchedules;

    const entriesForDay = relevantMeals.filter((m) => m.dateIso === selectedDateIso);
    return entriesForDay.reduce(
      (acc, item) => {
        acc.caloriesKcal += item.caloriesKcal;
        acc.proteinGrams += item.proteinGrams;
        acc.carbsGrams += item.carbsGrams;
        acc.fatGrams += item.fatGrams;
        acc.fibreGrams += item.fibreGrams;
        acc.waterLitres += item.waterLitres;
        acc.entriesCount += 1;
        return acc;
      },
      {
        caloriesKcal: 0,
        proteinGrams: 0,
        carbsGrams: 0,
        fatGrams: 0,
        fibreGrams: 0,
        waterLitres: 0,
        entriesCount: 0,
      }
    );
  }, [mealSchedules, currentUser, selectedDateIso]);

  const handleOpenEditTargets = () => {
    setDraftCalories(targetDailyCalories);
    setDraftProtein(targetProteinGrams);
    setDraftCarbs(targetCarbsGrams);
    setDraftFat(targetFatGrams);
    setIsEditingTargets(true);
  };

  const handleSaveMacroTargets = (e: React.FormEvent) => {
    e.preventDefault();
    const kcal = Math.max(800, Math.min(8000, Math.round(draftCalories)));
    const p = Math.max(20, Math.min(500, Math.round(draftProtein)));
    const c = Math.max(20, Math.min(1000, Math.round(draftCarbs)));
    const f = Math.max(10, Math.min(400, Math.round(draftFat)));

    setTargetDailyCalories(kcal);
    setTargetProteinGrams(p);
    setTargetCarbsGrams(c);
    setTargetFatGrams(f);

    syncUnifiedDailyMacroTargets({
      caloriesKcal: kcal,
      proteinGrams: p,
      carbsGrams: c,
      fatGrams: f,
      userConfigured: true,
      source: 'mobile_quick_sheet',
    });

    setSavedTargetsToast(true);
    setTimeout(() => {
      setSavedTargetsToast(false);
      setIsEditingTargets(false);
    }, 800);
  };

  const handleShiftSelectedDate = (daysDelta: number) => {
    const [y, m, d] = selectedDateIso.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    dt.setDate(dt.getDate() + daysDelta);
    setSelectedDateIso(formatLocalIsoDate(dt));
  };

  if (!isOpen) return null;

  const calPct = Math.round(
    (selectedDayNutrition.caloriesKcal / Math.max(1, targetDailyCalories)) * 100
  );
  const proPct = Math.round(
    (selectedDayNutrition.proteinGrams / Math.max(1, targetProteinGrams)) * 100
  );
  const carbPct = Math.round(
    (selectedDayNutrition.carbsGrams / Math.max(1, targetCarbsGrams)) * 100
  );
  const fatPct = Math.round(
    (selectedDayNutrition.fatGrams / Math.max(1, targetFatGrams)) * 100
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-fitness-hub-sheet-title"
    >
      <div className="bg-white w-full max-w-3xl rounded-t-2xl md:rounded-2xl border border-slate-200 shadow-2xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Sticky Sheet Header */}
        <div className="bg-slate-900 text-white px-4 py-3.5 flex items-center justify-between gap-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-rose-600/20 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="quick-fitness-hub-sheet-title"
                  className="text-sm sm:text-base font-extrabold tracking-tight truncate"
                >
                  Quick Fitness Hub
                </h2>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider">
                  Instant Access
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                Daily Macros • 7-Day &amp; 4-Week Consistency
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateToFullFitnessHub();
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold border border-slate-700 transition-colors cursor-pointer"
            >
              <span>Full Hub</span>
              <ExternalLink className="w-3.5 h-3.5 text-rose-400" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Quick Fitness Hub"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-Navigation Filter Pills + Date Selector Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200">
            {(
              [
                { id: 'all', label: 'All-in-One' },
                { id: 'macros', label: 'Macros' },
                { id: 'consistency', label: 'Weekly Trends' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubView(tab.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  activeSubView === tab.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Date Switcher for Macros */}
          <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => handleShiftSelectedDate(-1)}
              className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
              title="Previous day"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <UkDateInput
              value={selectedDateIso}
              onChange={(e) =>
                setSelectedDateIso(e.target.value || todayIso)
              }
              aria-label="Select date for macros"
              className="text-xs font-bold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
            />
            <button
              type="button"
              onClick={() => handleShiftSelectedDate(1)}
              className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
              title="Next day"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            {selectedDateIso !== todayIso && (
              <button
                type="button"
                onClick={() => setSelectedDateIso(todayIso)}
                className="ml-1 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold cursor-pointer"
              >
                Today
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Content Area */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 flex-1 pb-20 md:pb-6">
          {/* 1. DAILY MACROS SECTION */}
          {(activeSubView === 'all' || activeSubView === 'macros') && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Daily Calories &amp; Macronutrients ({formatDateDdMmYyyy(selectedDateIso)})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {selectedDayNutrition.entriesCount} meal schedule{' '}
                      {selectedDayNutrition.entriesCount === 1 ? 'entry' : 'entries'} logged for
                      this date
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    isEditingTargets ? setIsEditingTargets(false) : handleOpenEditTargets()
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-rose-600" />
                  <span>{isEditingTargets ? 'Cancel Edit' : 'Edit Targets'}</span>
                </button>
              </div>

              {isEditingTargets && (
                <form
                  onSubmit={handleSaveMacroTargets}
                  className="mb-4 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-rose-600" />
                      Update Daily Macro Targets
                    </span>
                    {savedTargetsToast && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        <Check className="w-3 h-3" /> Targets Saved
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Calories (kcal)
                      </label>
                      <input
                        type="number"
                        min={800}
                        max={8000}
                        value={draftCalories}
                        onChange={(e) => setDraftCalories(Number(e.target.value) || 0)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Protein (g)
                      </label>
                      <input
                        type="number"
                        min={20}
                        max={500}
                        value={draftProtein}
                        onChange={(e) => setDraftProtein(Number(e.target.value) || 0)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Carbs (g)
                      </label>
                      <input
                        type="number"
                        min={20}
                        max={1000}
                        value={draftCarbs}
                        onChange={(e) => setDraftCarbs(Number(e.target.value) || 0)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Fat (g)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={400}
                        value={draftFat}
                        onChange={(e) => setDraftFat(Number(e.target.value) || 0)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Save Macro Goals
                    </button>
                  </div>
                </form>
              )}

              {/* 4 Macro Progress Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Calories */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-bold text-slate-700">Calories</span>
                    <span className="font-extrabold text-slate-900">
                      {selectedDayNutrition.caloriesKcal.toLocaleString()}{' '}
                      <span className="text-slate-400 font-normal">
                        / {targetDailyCalories.toLocaleString()} kcal ({calPct}%)
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                    <SmoothQuickBarFill
                      pct={calPct}
                      colorClass="bg-gradient-to-r from-rose-500 to-orange-500"
                    />
                  </div>
                </div>

                {/* Protein */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-bold text-emerald-800">Protein</span>
                    <span className="font-extrabold text-slate-900">
                      {selectedDayNutrition.proteinGrams}g{' '}
                      <span className="text-slate-400 font-normal">
                        / {targetProteinGrams}g ({proPct}%)
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                    <SmoothQuickBarFill
                      pct={proPct}
                      colorClass="bg-gradient-to-r from-emerald-500 to-teal-500"
                      delayMs={60}
                    />
                  </div>
                </div>

                {/* Carbs */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-bold text-amber-800">Carbohydrates</span>
                    <span className="font-extrabold text-slate-900">
                      {selectedDayNutrition.carbsGrams}g{' '}
                      <span className="text-slate-400 font-normal">
                        / {targetCarbsGrams}g ({carbPct}%)
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                    <SmoothQuickBarFill
                      pct={carbPct}
                      colorClass="bg-gradient-to-r from-amber-500 to-yellow-500"
                      delayMs={120}
                    />
                  </div>
                </div>

                {/* Fat */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-bold text-indigo-800">Dietary Fat</span>
                    <span className="font-extrabold text-slate-900">
                      {selectedDayNutrition.fatGrams}g{' '}
                      <span className="text-slate-400 font-normal">
                        / {targetFatGrams}g ({fatPct}%)
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                    <SmoothQuickBarFill
                      pct={fatPct}
                      colorClass="bg-gradient-to-r from-indigo-500 to-violet-500"
                      delayMs={180}
                    />
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 2. WEEKLY CONSISTENCY TRENDS SECTION */}
          {(activeSubView === 'all' || activeSubView === 'consistency') && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Weekly Macro &amp; Habit Consistency Trends
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      7-day macro averages vs targets &amp; 4-week habit score breakdown
                    </p>
                  </div>
                </div>
              </div>

              {/* Automatic 7-Day 'Consistency Streak' Badge */}
              <ConsistencyStreakBadgePanel
                selectedDateIso={selectedDateIso}
                onSelectDateIso={setSelectedDateIso}
                mealSchedules={mealSchedules}
                progressCheckins={progressCheckins}
                targetDailyCalories={targetDailyCalories}
                targetProteinGrams={targetProteinGrams}
                targetCarbsGrams={targetCarbsGrams}
                targetFatGrams={targetFatGrams}
                currentUserId={currentUser?.uid || null}
                compact
              />

              {/* 7-Day Average Macro Intake vs Target Goals Summary Panel */}
              <WeeklyMacroConsistencySummaryPanel
                selectedDateIso={selectedDateIso}
                onSelectDateIso={setSelectedDateIso}
                mealSchedules={mealSchedules}
                progressCheckins={progressCheckins}
                currentUserId={currentUser?.uid || null}
                targetDailyCalories={targetDailyCalories}
                targetProteinGrams={targetProteinGrams}
                targetCarbsGrams={targetCarbsGrams}
                targetFatGrams={targetFatGrams}
                onOpenEditMacroGoals={() => {
                  setActiveSubView('macros');
                  handleOpenEditTargets();
                }}
              />

              {/* AI-Powered 7-Day Macro Consistency Coach */}
              <AiMacroConsistencyCoachPanel
                selectedDateIso={selectedDateIso}
                mealSchedules={mealSchedules}
                progressCheckins={progressCheckins}
                currentUserId={currentUser?.uid || null}
                clientName={
                  myProfile?.displayName ||
                  currentUser?.displayName ||
                  currentUser?.email?.split('@')[0] ||
                  'Club Member'
                }
                goal={myProfile?.goal || 'Strength Training'}
                specificGoalTarget={
                  myProfile?.specificGoalTarget ||
                  'Hit daily macro targets and build lean strength'
                }
                teamName={myProfile?.teamName || 'Iron Barbell Squad'}
                targetDailyCalories={targetDailyCalories}
                targetProteinGrams={targetProteinGrams}
                targetCarbsGrams={targetCarbsGrams}
                targetFatGrams={targetFatGrams}
                onOpenEditMacroGoals={() => {
                  setActiveSubView('macros');
                  handleOpenEditTargets();
                }}
                onCreateMealSchedule={onCreateMealSchedule}
                compact
              />

              {/* 4-Week Consistency Score Bar Chart */}
              <WeeklyConsistencyScoreChart
                selectedDateIso={selectedDateIso}
                onSelectDateIso={setSelectedDateIso}
                mealSchedules={mealSchedules}
                workoutLogs={workoutLogs}
                progressCheckins={progressCheckins}
                currentUserId={currentUser?.uid || null}
                targetDailyCalories={targetDailyCalories}
                targetProteinGrams={targetProteinGrams}
                targetCarbsGrams={targetCarbsGrams}
                targetFatGrams={targetFatGrams}
              />
            </section>
          )}
        </div>

        {/* Bottom Sticky Action Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Award className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="truncate">
              Synced live with your Collett Fitness Hub profile
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateToFullFitnessHub();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <span>Open Full Fitness Hub</span>
              <ExternalLink className="w-3.5 h-3.5 text-rose-400" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
