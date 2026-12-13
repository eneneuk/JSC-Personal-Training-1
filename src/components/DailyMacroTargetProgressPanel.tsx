import React, { useEffect, useState } from 'react';
import { Calendar, Check, RotateCcw, Save, SlidersHorizontal, Target } from 'lucide-react';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';
import {
  computeBalancedMacrosForCalories,
  syncUnifiedDailyMacroTargets,
} from '../utils/clientGoalMacroProfile';

export interface DailyMacroTargets {
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
}

export interface DailyMacroIntake {
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  waterLitres?: number;
  entriesCount: number;
}

interface DailyMacroTargetProgressPanelProps {
  selectedDateIso: string;
  onSelectDateIso: (dateIso: string) => void;
  availableDates: string[];
  targetDailyCalories: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  onOpenEditMacroGoalsModal?: () => void;
  onOpenClientProfileMacroGoals?: () => void;
  onUpdateMacroTargets: (targets: {
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    caloriesKcal: number;
  }) => void;
  onPersistMacroTargets?: (targets: {
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    caloriesKcal: number;
  }) => Promise<void>;
  loggedIntakeForSelectedDate: DailyMacroIntake;
  draftIntakePreview: {
    caloriesKcal: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
  };
  isSavingTargets?: boolean;
}

const MACRO_GOAL_PRESETS: {
  id: string;
  label: string;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
}[] = [
  {
    id: 'strength_build',
    label: 'Strength & Barbell (185P / 250C / 75F)',
    proteinGrams: 185,
    carbsGrams: 250,
    fatGrams: 75,
  },
  {
    id: 'fat_loss_cut',
    label: 'Lean Fat Loss (175P / 160C / 55F)',
    proteinGrams: 175,
    carbsGrams: 160,
    fatGrams: 55,
  },
  {
    id: 'hyrox_conditioning',
    label: 'Hyrox & Conditioning (170P / 290C / 65F)',
    proteinGrams: 170,
    carbsGrams: 290,
    fatGrams: 65,
  },
  {
    id: 'balanced_recomp',
    label: 'Balanced Recomp (175P / 230C / 70F)',
    proteinGrams: 175,
    carbsGrams: 230,
    fatGrams: 70,
  },
];

function computeImpliedCalories(proteinG: number, carbsG: number, fatG: number): number {
  return Math.round(proteinG * 4 + carbsG * 4 + fatG * 9);
}

function getMacroStatusInfo(actual: number, target: number): {
  statusLabel: string;
  remainingText: string;
  barColorClass: string;
  textColorClass: string;
} {
  const safeTarget = Math.max(1, target);
  const ratio = actual / safeTarget;
  const diff = Math.round(target - actual);

  if (ratio >= 0.9 && ratio <= 1.1) {
    return {
      statusLabel: 'On Target',
      remainingText: diff >= 0 ? `${diff}g left` : `+${Math.abs(diff)}g over`,
      barColorClass: 'bg-emerald-600',
      textColorClass: 'text-emerald-700',
    };
  }

  if (ratio > 1.1) {
    return {
      statusLabel: 'Over Target',
      remainingText: `+${Math.abs(diff)}g over target`,
      barColorClass: 'bg-rose-600',
      textColorClass: 'text-rose-700',
    };
  }

  return {
    statusLabel: 'In Progress',
    remainingText: `${Math.max(0, diff)}g remaining`,
    barColorClass: 'bg-amber-500',
    textColorClass: 'text-slate-600',
  };
}

interface SmoothMacroProgressBarFillProps {
  pct: number;
  colorClass: string;
  delayMs?: number;
}

const SmoothMacroProgressBarFill: React.FC<SmoothMacroProgressBarFillProps> = ({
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

export const DailyMacroTargetProgressPanel: React.FC<DailyMacroTargetProgressPanelProps> = ({
  selectedDateIso,
  onSelectDateIso,
  availableDates,
  targetDailyCalories,
  targetProteinGrams,
  targetCarbsGrams,
  targetFatGrams,
  onOpenEditMacroGoalsModal,
  onOpenClientProfileMacroGoals,
  onUpdateMacroTargets,
  onPersistMacroTargets,
  loggedIntakeForSelectedDate,
  draftIntakePreview,
  isSavingTargets = false,
}) => {
  const [includeDraftWhenNoLogs, setIncludeDraftWhenNoLogs] = useState<boolean>(true);
  const [savedFeedback, setSavedFeedback] = useState<boolean>(false);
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

  const hasLoggedEntriesOnDate = loggedIntakeForSelectedDate.entriesCount > 0;
  const useDraftFallback = !hasLoggedEntriesOnDate && includeDraftWhenNoLogs;

  const currentProtein = hasLoggedEntriesOnDate
    ? loggedIntakeForSelectedDate.proteinGrams
    : useDraftFallback
      ? draftIntakePreview.proteinGrams
      : 0;
  const currentCarbs = hasLoggedEntriesOnDate
    ? loggedIntakeForSelectedDate.carbsGrams
    : useDraftFallback
      ? draftIntakePreview.carbsGrams
      : 0;
  const currentFat = hasLoggedEntriesOnDate
    ? loggedIntakeForSelectedDate.fatGrams
    : useDraftFallback
      ? draftIntakePreview.fatGrams
      : 0;

  const impliedCaloriesFromMacros = computeImpliedCalories(
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams
  );
  const targetCalories =
    targetDailyCalories > 0 ? targetDailyCalories : impliedCaloriesFromMacros;
  const currentCalories = hasLoggedEntriesOnDate
    ? loggedIntakeForSelectedDate.caloriesKcal
    : useDraftFallback
      ? draftIntakePreview.caloriesKcal
      : computeImpliedCalories(currentProtein, currentCarbs, currentFat);

  const handleCaloriesChange = (rawValue: string) => {
    const parsedCalories = Math.max(800, Math.min(8000, Math.round(Number(rawValue) || 2200)));
    const balanced = computeBalancedMacrosForCalories(parsedCalories, {
      proteinGrams: targetProteinGrams,
      carbsGrams: targetCarbsGrams,
      fatGrams: targetFatGrams,
    });
    const payload = {
      proteinGrams: balanced.proteinGrams,
      carbsGrams: balanced.carbsGrams,
      fatGrams: balanced.fatGrams,
      caloriesKcal: balanced.caloriesKcal,
    };
    onUpdateMacroTargets(payload);
    syncUnifiedDailyMacroTargets({
      ...payload,
      userConfigured: true,
      source: 'daily_macro_panel_calories',
    });
    setSavedFeedback(false);
  };

  const handleMacroChange = (
    field: 'proteinGrams' | 'carbsGrams' | 'fatGrams',
    rawValue: string
  ) => {
    const parsed = Math.max(10, Math.min(1200, Math.round(Number(rawValue) || 0)));
    const nextProtein = field === 'proteinGrams' ? parsed : targetProteinGrams;
    const nextCarbs = field === 'carbsGrams' ? parsed : targetCarbsGrams;
    const nextFat = field === 'fatGrams' ? parsed : targetFatGrams;
    const nextCalories = computeImpliedCalories(nextProtein, nextCarbs, nextFat);

    const payload = {
      proteinGrams: nextProtein,
      carbsGrams: nextCarbs,
      fatGrams: nextFat,
      caloriesKcal: nextCalories,
    };
    onUpdateMacroTargets(payload);
    syncUnifiedDailyMacroTargets({
      ...payload,
      userConfigured: true,
      source: 'daily_macro_panel_macro',
    });
    setSavedFeedback(false);
  };

  const handleApplyPreset = (preset: (typeof MACRO_GOAL_PRESETS)[number]) => {
    const nextCalories = computeImpliedCalories(
      preset.proteinGrams,
      preset.carbsGrams,
      preset.fatGrams
    );
    const payload = {
      proteinGrams: preset.proteinGrams,
      carbsGrams: preset.carbsGrams,
      fatGrams: preset.fatGrams,
      caloriesKcal: nextCalories,
    };
    onUpdateMacroTargets(payload);
    syncUnifiedDailyMacroTargets({
      ...payload,
      userConfigured: true,
      source: 'daily_macro_panel_preset',
    });
    setSavedFeedback(false);
  };

  const handleSaveClick = async () => {
    const nextCalories =
      targetDailyCalories > 0
        ? targetDailyCalories
        : computeImpliedCalories(targetProteinGrams, targetCarbsGrams, targetFatGrams);
    const payload = {
      proteinGrams: targetProteinGrams,
      carbsGrams: targetCarbsGrams,
      fatGrams: targetFatGrams,
      caloriesKcal: nextCalories,
    };
    syncUnifiedDailyMacroTargets({
      ...payload,
      userConfigured: true,
      source: 'daily_macro_panel_save',
    });
    if (onPersistMacroTargets) {
      await onPersistMacroTargets(payload);
    }
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 3000);
  };

  const macroRows = [
    {
      key: 'proteinGrams' as const,
      label: 'Daily Protein',
      roleText: 'Muscle Repair & Synthesis (4 kcal/g)',
      current: currentProtein,
      target: targetProteinGrams,
      min: 20,
      max: 500,
      accentBar: 'bg-emerald-600',
    },
    {
      key: 'carbsGrams' as const,
      label: 'Daily Carbohydrates',
      roleText: 'Barbell & Conditioning Fuel (4 kcal/g)',
      current: currentCarbs,
      target: targetCarbsGrams,
      min: 20,
      max: 1000,
      accentBar: 'bg-amber-500',
    },
    {
      key: 'fatGrams' as const,
      label: 'Daily Dietary Fat',
      roleText: 'Hormonal & Joint Recovery (9 kcal/g)',
      current: currentFat,
      target: targetFatGrams,
      min: 10,
      max: 400,
      accentBar: 'bg-rose-600',
    },
  ];

  const caloriePct =
    targetCalories > 0 ? Math.min(100, Math.round((currentCalories / targetCalories) * 100)) : 0;
  const calorieDiff = targetCalories - currentCalories;

  return (
    <div className="mb-8 border border-slate-200 rounded-xl p-5 sm:p-6 bg-white space-y-6">
      {/* Header Row: Title & Selected Date Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
            <span className="font-semibold text-emerald-700">Daily Macro Target Setter</span>
            <span aria-hidden="true">·</span>
            <span>Intake vs Target Progress</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Selected Date: {formatDateDdMmYyyy(selectedDateIso)}</span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-slate-900">
            Daily Target Macros (Calories, Protein, Carbs, Fat) &amp; Selected Date Intake Progress
          </h3>
        </div>

        {/* Date Picker, Edit Macro Goals Button & Quick Logged Date Switcher */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenEditMacroGoalsModal && (
            <button
              type="button"
              onClick={onOpenEditMacroGoalsModal}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Edit Macro Goals</span>
            </button>
          )}

          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-600 shrink-0" />
            <label htmlFor="hub-macro-date-select" className="text-xs font-medium text-slate-700">
              Selected Date:
            </label>
            <UkDateInput
              id="hub-macro-date-select"
              value={selectedDateIso}
              onChange={(e) => onSelectDateIso(e.target.value)}
              className="text-xs font-mono font-bold text-slate-900 bg-transparent focus:outline-none tabular-nums"
            />
          </div>

          {availableDates.length > 0 && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {availableDates.slice(-4).map((dIso) => (
                <button
                  key={dIso}
                  type="button"
                  onClick={() => onSelectDateIso(dIso)}
                  className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    selectedDateIso === dIso
                      ? 'bg-slate-900 text-white font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {formatDateDdMmYyyy(dIso)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Two-Column Split: Left = Set Daily Target Macros | Right = Current Intake vs Target Progress Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 5 Columns: Set Daily Target Macros (Calories, Protein, Carbs, Fat) */}
        <div className="lg:col-span-5 p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-slate-700 shrink-0" />
                <h4 className="text-sm font-bold text-slate-900">
                  1. Set Your Daily Macro &amp; Calorie Goals
                </h4>
              </div>
              <div className="flex items-center gap-2">
                {onOpenClientProfileMacroGoals && (
                  <button
                    type="button"
                    onClick={onOpenClientProfileMacroGoals}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    <span>Complete in Client Profile →</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleApplyPreset(MACRO_GOAL_PRESETS[3])}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Quick Coaching Preset Buttons */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-slate-500">
                Quick Coaching Macro Presets:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {MACRO_GOAL_PRESETS.map((preset) => {
                  const isSelected =
                    targetProteinGrams === preset.proteinGrams &&
                    targetCarbsGrams === preset.carbsGrams &&
                    targetFatGrams === preset.fatGrams;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className={`px-2.5 py-1.5 text-left text-[11px] font-medium rounded-lg border transition-colors cursor-pointer truncate ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Direct Numeric Inputs + Range Sliders for Calories, Protein, Carbs, Fat */}
            <div className="space-y-3 pt-1">
              {/* Manual Daily Calories Input */}
              <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label
                      htmlFor="target-input-caloriesKcal"
                      className="block text-xs font-bold text-slate-900"
                    >
                      Daily Calories Target (kcal)
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Implied from macros: {impliedCaloriesFromMacros.toLocaleString()} kcal
                      {targetCalories !== impliedCaloriesFromMacros && (
                        <button
                          type="button"
                          onClick={() => handleCaloriesChange(String(impliedCaloriesFromMacros))}
                          className="ml-1.5 text-emerald-700 underline hover:text-emerald-800 cursor-pointer font-semibold"
                        >
                          Sync
                        </button>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      id="target-input-caloriesKcal"
                      type="number"
                      min={800}
                      max={8000}
                      step={25}
                      value={targetCalories}
                      onChange={(e) => handleCaloriesChange(e.target.value)}
                      className="w-24 px-2.5 py-1 text-right text-sm font-mono font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none tabular-nums"
                    />
                    <span className="text-xs font-mono text-slate-500">kcal</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={1000}
                  max={5000}
                  step={25}
                  value={Math.min(5000, Math.max(1000, targetCalories))}
                  onChange={(e) => handleCaloriesChange(e.target.value)}
                  aria-label="Daily Calories slider"
                  className="w-full accent-slate-900 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                />
              </div>

              {macroRows.map((m) => (
                <div
                  key={m.key}
                  className="p-3 bg-white border border-slate-200 rounded-lg space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <label
                        htmlFor={`target-input-${m.key}`}
                        className="block text-xs font-bold text-slate-900"
                      >
                        {m.label} Target (g)
                      </label>
                      <span className="text-[11px] text-slate-500">{m.roleText}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        id={`target-input-${m.key}`}
                        type="number"
                        min={m.min}
                        max={m.max}
                        value={m.target}
                        onChange={(e) => handleMacroChange(m.key, e.target.value)}
                        className="w-20 px-2.5 py-1 text-right text-sm font-mono font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none tabular-nums"
                      />
                      <span className="text-xs font-mono text-slate-500">g</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={m.min}
                    max={m.max}
                    step={5}
                    value={Math.min(m.max, Math.max(m.min, m.target))}
                    onChange={(e) => handleMacroChange(m.key, e.target.value)}
                    aria-label={`${m.label} slider`}
                    className="w-full accent-slate-900 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Daily Calorie Summary & Save Button */}
          <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] text-slate-500">Active Daily Calorie Target</div>
              <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                {targetCalories.toLocaleString()} kcal/day
              </div>
            </div>
            <button
              type="button"
              disabled={isSavingTargets}
              onClick={handleSaveClick}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {savedFeedback ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Targets Saved</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isSavingTargets ? 'Saving...' : 'Save Macro Targets'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right 7 Columns: Progress Bars for Current Intake vs Daily Target on Selected Date */}
        <div className="lg:col-span-7 p-4 sm:p-5 bg-white border border-slate-200 rounded-xl flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-emerald-700 shrink-0" />
                  <h4 className="text-sm font-bold text-slate-900">
                    2. Current Intake vs. Daily Target ({formatDateDdMmYyyy(selectedDateIso)})
                  </h4>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {hasLoggedEntriesOnDate
                    ? `Showing accumulated intake from ${loggedIntakeForSelectedDate.entriesCount} logged meal schedule(s) on ${formatDateDdMmYyyy(selectedDateIso)}.`
                    : useDraftFallback
                      ? `No saved logs on ${formatDateDdMmYyyy(selectedDateIso)} yet — previewing your active meal calculator intake below.`
                      : `No saved meal schedules logged for ${formatDateDdMmYyyy(selectedDateIso)} yet (0g intake).`}
                </p>
              </div>

              {!hasLoggedEntriesOnDate && (
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={includeDraftWhenNoLogs}
                    onChange={(e) => setIncludeDraftWhenNoLogs(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Include calculator preview</span>
                </label>
              )}
            </div>

            {/* Individual Macro Progress Bars (Protein, Carbs, Fat) */}
            <div className="space-y-4">
              {macroRows.map((macro, rowIdx) => {
                const safeTarget = Math.max(1, macro.target);
                const rawPct = Math.round((macro.current / safeTarget) * 100);
                const clampedWidthPct = Math.min(
                  100,
                  Math.max(0, Number(((macro.current / safeTarget) * 100).toFixed(1)))
                );
                const statusInfo = getMacroStatusInfo(macro.current, macro.target);

                return (
                  <div
                    key={macro.key}
                    className="p-3.5 bg-slate-50 border border-slate-200/90 rounded-xl space-y-2"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{macro.label}</span>
                        <span className="text-xs text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className={`text-xs font-semibold ${statusInfo.textColorClass}`}>
                          {statusInfo.statusLabel}
                        </span>
                      </div>

                      <div className="flex items-baseline gap-2 font-mono tabular-nums">
                        <span className="text-base font-bold text-slate-900">
                          {macro.current}g
                        </span>
                        <span className="text-xs text-slate-500">/ {macro.target}g target</span>
                        <span className="text-xs font-semibold text-slate-700">({rawPct}%)</span>
                      </div>
                    </div>

                    {/* Visual Progress Bar */}
                    <div
                      className="w-full h-3 bg-slate-200 rounded-full overflow-hidden"
                      role="progressbar"
                      aria-valuenow={macro.current}
                      aria-valuemin={0}
                      aria-valuemax={macro.target}
                      aria-label={`${macro.label} intake progress`}
                    >
                      <SmoothMacroProgressBarFill
                        pct={clampedWidthPct}
                        colorClass={macro.accentBar}
                        delayMs={rowIdx * 65}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                      <span>
                        Intake: {macro.current * (macro.key === 'fatGrams' ? 9 : 4)} kcal
                      </span>
                      <span>{statusInfo.remainingText}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Total Daily Calories Summary Bar */}
          <div className="p-3.5 bg-slate-900 text-white rounded-xl space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="text-xs font-semibold text-emerald-400">
                Total Daily Energy (Implied from Macro Targets)
              </div>
              <div className="font-mono text-sm font-bold tabular-nums">
                {currentCalories.toLocaleString()} / {targetCalories.toLocaleString()} kcal (
                {caloriePct}%)
              </div>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <SmoothMacroProgressBarFill
                pct={
                  targetCalories > 0
                    ? Math.min(100, Math.max(0, Number(((currentCalories / targetCalories) * 100).toFixed(1))))
                    : 0
                }
                colorClass="bg-emerald-400"
                delayMs={195}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 tabular-nums">
              <span>
                Target Split: {targetProteinGrams}g P · {targetCarbsGrams}g C · {targetFatGrams}g F
              </span>
              <span>
                {calorieDiff >= 0
                  ? `${calorieDiff.toLocaleString()} kcal remaining`
                  : `+${Math.abs(calorieDiff).toLocaleString()} kcal over target`}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
