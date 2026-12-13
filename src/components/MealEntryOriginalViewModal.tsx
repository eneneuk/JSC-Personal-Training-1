import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Edit3,
  Flame,
  Info,
  Lock,
  Maximize2,
  Plus,
  Save,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { MealSlotType } from '../types';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';
import type {
  AssumedMealIngredient,
  MealNutritionTotals,
  RecordedAiMealEntry,
} from './MealPhotoAiTracker';

interface DailyNutritionTargetsLite {
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  sugarMaxGrams: number;
  saltMaxGrams: number;
  fibreMinGrams: number;
  caloriesAssumed?: boolean;
}

interface MealEntryOriginalViewModalProps {
  entry: RecordedAiMealEntry | null;
  isOpen: boolean;
  onClose: () => void;
  dailyTargets: DailyNutritionTargetsLite;
  canRecordMeals: boolean;
  currentUserName: string;
  currentTeamName: string;
  repairPhotoUrl: (rawUrl: string | undefined, mealTitle?: string) => string;
  fallbackPhotoUrl: string;
  onSaveUpdatedEntry: (updatedEntry: RecordedAiMealEntry) => void;
  onLoadIntoMainWorkbench: (entry: RecordedAiMealEntry) => void;
  onRequestUnlockAccess: () => void;
  onEditTargets?: () => void;
}

const MODAL_TARGET_BAR_WIDTH_CLASSES = [
  'w-0',
  'w-[5%]',
  'w-[10%]',
  'w-[15%]',
  'w-[20%]',
  'w-[25%]',
  'w-[30%]',
  'w-[35%]',
  'w-[40%]',
  'w-[45%]',
  'w-[50%]',
  'w-[55%]',
  'w-[60%]',
  'w-[65%]',
  'w-[70%]',
  'w-[75%]',
  'w-[80%]',
  'w-[85%]',
  'w-[90%]',
  'w-[95%]',
  'w-full',
] as const;

function getModalTargetBarWidthClass(percent: number): string {
  const clamped = Math.min(100, Math.max(0, percent));
  const bucket = Math.min(20, Math.max(0, Math.round(clamped / 5)));
  return MODAL_TARGET_BAR_WIDTH_CLASSES[bucket];
}

function sumModalIngredients(ingredients: AssumedMealIngredient[]): MealNutritionTotals {
  const raw = ingredients.reduce(
    (acc, item) => ({
      caloriesKcal: acc.caloriesKcal + (Number(item.caloriesKcal) || 0),
      sugarGrams: acc.sugarGrams + (Number(item.sugarGrams) || 0),
      saltGrams: acc.saltGrams + (Number(item.saltGrams) || 0),
      proteinGrams: acc.proteinGrams + (Number(item.proteinGrams) || 0),
      carbsGrams: acc.carbsGrams + (Number(item.carbsGrams) || 0),
      fatGrams: acc.fatGrams + (Number(item.fatGrams) || 0),
      satFatGrams: acc.satFatGrams + (Number(item.satFatGrams) || 0),
      fibreGrams: acc.fibreGrams + (Number(item.fibreGrams) || 0),
    }),
    {
      caloriesKcal: 0,
      sugarGrams: 0,
      saltGrams: 0,
      proteinGrams: 0,
      carbsGrams: 0,
      fatGrams: 0,
      satFatGrams: 0,
      fibreGrams: 0,
    }
  );

  return {
    caloriesKcal: Math.round(raw.caloriesKcal),
    sugarGrams: Number(raw.sugarGrams.toFixed(1)),
    saltGrams: Number(raw.saltGrams.toFixed(2)),
    proteinGrams: Number(raw.proteinGrams.toFixed(1)),
    carbsGrams: Number(raw.carbsGrams.toFixed(1)),
    fatGrams: Number(raw.fatGrams.toFixed(1)),
    satFatGrams: Number(raw.satFatGrams.toFixed(1)),
    fibreGrams: Number(raw.fibreGrams.toFixed(1)),
  };
}

function getModalTrafficLight(
  metric: 'sugar' | 'salt' | 'fat' | 'satFat',
  grams: number,
  portionGrams: number
): { level: 'Low' | 'Medium' | 'High'; badgeClass: string } {
  const safePortion = Math.max(100, portionGrams || 400);
  const per100g = (grams / safePortion) * 100;

  if (metric === 'sugar') {
    if (grams > 27 || per100g > 22.5) {
      return { level: 'High', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' };
    }
    if (per100g <= 5) {
      return { level: 'Low', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    }
    return { level: 'Medium', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' };
  }

  if (metric === 'salt') {
    if (grams > 1.8 || per100g > 1.5) {
      return { level: 'High', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' };
    }
    if (per100g <= 0.3) {
      return { level: 'Low', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    }
    return { level: 'Medium', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' };
  }

  if (metric === 'satFat') {
    if (grams > 6 || per100g > 5) {
      return { level: 'High', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' };
    }
    if (per100g <= 1.5) {
      return { level: 'Low', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    }
    return { level: 'Medium', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' };
  }

  if (grams > 21 || per100g > 17.5) {
    return { level: 'High', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' };
  }
  if (per100g <= 3) {
    return { level: 'Low', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }
  return { level: 'Medium', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' };
}

export const MealEntryOriginalViewModal: React.FC<MealEntryOriginalViewModalProps> = ({
  entry,
  isOpen,
  onClose,
  dailyTargets,
  canRecordMeals,
  currentUserName,
  currentTeamName,
  repairPhotoUrl,
  fallbackPhotoUrl,
  onSaveUpdatedEntry,
  onLoadIntoMainWorkbench,
  onRequestUnlockAccess,
  onEditTargets,
}) => {
  const [mealTitle, setMealTitle] = useState<string>('');
  const [dateIso, setDateIso] = useState<string>('');
  const [timeLabel, setTimeLabel] = useState<string>('19:30');
  const [mealSlot, setMealSlot] = useState<MealSlotType>('Dinner');
  const [estimatedPortionGrams, setEstimatedPortionGrams] = useState<number>(450);
  const [ingredients, setIngredients] = useState<AssumedMealIngredient[]>([]);
  const [totals, setTotals] = useState<MealNutritionTotals>({
    caloriesKcal: 0,
    sugarGrams: 0,
    saltGrams: 0,
    proteinGrams: 0,
    carbsGrams: 0,
    fatGrams: 0,
    satFatGrams: 0,
    fibreGrams: 0,
  });
  const [userCorrected, setUserCorrected] = useState<boolean>(false);
  const [userCorrectionSummary, setUserCorrectionSummary] = useState<string>('');
  const [manualMacroOverride, setManualMacroOverride] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Add Missing Ingredient form state
  const [newIngName, setNewIngName] = useState<string>('');
  const [newIngWeightG, setNewIngWeightG] = useState<string>('50');
  const [newIngKcal, setNewIngKcal] = useState<string>('120');
  const [newIngSugarG, setNewIngSugarG] = useState<string>('1.0');
  const [newIngSaltG, setNewIngSaltG] = useState<string>('0.2');
  const [newIngProteinG, setNewIngProteinG] = useState<string>('8.0');

  useEffect(() => {
    if (entry && isOpen) {
      setMealTitle(entry.mealTitle);
      setDateIso(entry.dateIso);
      setTimeLabel(entry.timeLabel || '19:30');
      setMealSlot(entry.mealSlot);
      setEstimatedPortionGrams(entry.estimatedPortionGrams || 450);
      setIngredients(entry.ingredients.map((i) => ({ ...i })));
      setTotals({ ...entry.totals });
      setUserCorrected(Boolean(entry.userCorrected));
      setUserCorrectionSummary(entry.userCorrectionSummary || '');
      setManualMacroOverride(false);
      setSavedNotice(null);
    }
  }, [entry, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !entry) return null;

  const sugarTraffic = getModalTrafficLight('sugar', totals.sugarGrams, estimatedPortionGrams);
  const saltTraffic = getModalTrafficLight('salt', totals.saltGrams, estimatedPortionGrams);
  const fatTraffic = getModalTrafficLight('fat', totals.fatGrams, estimatedPortionGrams);
  const satFatTraffic = getModalTrafficLight('satFat', totals.satFatGrams, estimatedPortionGrams);

  const handleUpdateIngredientField = (
    ingId: string,
    field: keyof AssumedMealIngredient,
    rawValue: string
  ) => {
    setIngredients((prev) => {
      const updated = prev.map((item) => {
        if (item.id !== ingId) return item;
        if (field === 'name') {
          return { ...item, name: rawValue, userEdited: true };
        }
        const numericVal = Math.max(0, parseFloat(rawValue || '0') || 0);
        if (field === 'weightGrams') {
          const oldWeight = Math.max(1, item.weightGrams || 100);
          const ratio = numericVal / oldWeight;
          return {
            ...item,
            weightGrams: Math.round(numericVal),
            assumedAmount: `${Math.round(numericVal)}g (User Corrected)`,
            caloriesKcal: Math.round(item.caloriesKcal * ratio),
            sugarGrams: Number((item.sugarGrams * ratio).toFixed(1)),
            saltGrams: Number((item.saltGrams * ratio).toFixed(2)),
            proteinGrams: Number((item.proteinGrams * ratio).toFixed(1)),
            carbsGrams: Number((item.carbsGrams * ratio).toFixed(1)),
            fatGrams: Number((item.fatGrams * ratio).toFixed(1)),
            satFatGrams: Number((item.satFatGrams * ratio).toFixed(1)),
            fibreGrams: Number((item.fibreGrams * ratio).toFixed(1)),
            userEdited: true,
          };
        }
        return {
          ...item,
          [field]: numericVal,
          userEdited: true,
        };
      });
      const nextTotals = sumModalIngredients(updated);
      const nextWeight = updated.reduce((acc, i) => acc + (Number(i.weightGrams) || 0), 0);
      setTotals(nextTotals);
      setEstimatedPortionGrams(Math.max(10, Math.round(nextWeight)));
      setUserCorrected(true);
      return updated;
    });
  };

  const handleScalePortion = (multiplier: number) => {
    setIngredients((prev) => {
      const scaled = prev.map((item) => ({
        ...item,
        weightGrams: Math.max(1, Math.round(item.weightGrams * multiplier)),
        assumedAmount: `${Math.max(1, Math.round(item.weightGrams * multiplier))}g (${multiplier}x)`,
        caloriesKcal: Math.round(item.caloriesKcal * multiplier),
        sugarGrams: Number((item.sugarGrams * multiplier).toFixed(1)),
        saltGrams: Number((item.saltGrams * multiplier).toFixed(2)),
        proteinGrams: Number((item.proteinGrams * multiplier).toFixed(1)),
        carbsGrams: Number((item.carbsGrams * multiplier).toFixed(1)),
        fatGrams: Number((item.fatGrams * multiplier).toFixed(1)),
        satFatGrams: Number((item.satFatGrams * multiplier).toFixed(1)),
        fibreGrams: Number((item.fibreGrams * multiplier).toFixed(1)),
        userEdited: multiplier !== 1 ? true : item.userEdited,
      }));
      const nextTotals = sumModalIngredients(scaled);
      const nextWeight = scaled.reduce((acc, i) => acc + i.weightGrams, 0);
      setTotals(nextTotals);
      setEstimatedPortionGrams(Math.max(10, nextWeight));
      if (multiplier !== 1) {
        setUserCorrected(true);
      }
      return scaled;
    });
  };

  const handleRemoveIngredient = (ingId: string) => {
    setIngredients((prev) => {
      const filtered = prev.filter((i) => i.id !== ingId);
      const nextTotals = sumModalIngredients(filtered);
      const nextWeight = filtered.reduce((acc, i) => acc + i.weightGrams, 0);
      setTotals(nextTotals);
      setEstimatedPortionGrams(Math.max(10, nextWeight));
      setUserCorrected(true);
      return filtered;
    });
  };

  const handleAddIngredient = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newIngName.trim();
    if (!trimmed) return;
    const wt = Math.max(1, Math.round(parseFloat(newIngWeightG || '50') || 50));
    const kcal = Math.max(0, Math.round(parseFloat(newIngKcal || '0') || 0));
    const sugar = Math.max(0, Number((parseFloat(newIngSugarG || '0') || 0).toFixed(1)));
    const salt = Math.max(0, Number((parseFloat(newIngSaltG || '0') || 0).toFixed(2)));
    const protein = Math.max(0, Number((parseFloat(newIngProteinG || '0') || 0).toFixed(1)));

    const addedItem: AssumedMealIngredient = {
      id: `modal_ing_${Date.now()}`,
      name: trimmed,
      assumedAmount: `${wt}g (User Added)`,
      weightGrams: wt,
      caloriesKcal: kcal,
      sugarGrams: sugar,
      saltGrams: salt,
      proteinGrams: protein,
      carbsGrams: Math.max(0, Number(((kcal - protein * 4) / 8).toFixed(1))),
      fatGrams: Math.max(0, Number(((kcal - protein * 4) / 18).toFixed(1))),
      satFatGrams: 1.0,
      fibreGrams: 1.0,
      assumptionNote: 'Added directly by user in AI Meal View',
      userEdited: true,
    };

    setIngredients((prev) => {
      const next = [...prev, addedItem];
      const nextTotals = sumModalIngredients(next);
      const nextWeight = next.reduce((acc, i) => acc + i.weightGrams, 0);
      setTotals(nextTotals);
      setEstimatedPortionGrams(Math.max(10, nextWeight));
      return next;
    });
    setUserCorrected(true);
    setNewIngName('');
  };

  const buildUpdatedEntry = (): RecordedAiMealEntry => ({
    ...entry,
    mealTitle: mealTitle.trim() || entry.mealTitle,
    dateIso,
    timeLabel,
    mealSlot,
    estimatedPortionGrams,
    ingredients: ingredients.map((i) => ({ ...i })),
    totals: { ...totals },
    userCorrected,
    userCorrectionSummary:
      userCorrectionSummary.trim() ||
      (userCorrected ? 'User verified and adjusted AI assumptions in popup view' : entry.userCorrectionSummary),
  });

  const handleSaveClick = () => {
    if (!canRecordMeals) {
      onRequestUnlockAccess();
      return;
    }
    const updated = buildUpdatedEntry();
    onSaveUpdatedEntry(updated);
    setSavedNotice('Meal updates saved to your Personal Meal Log.');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="original-ai-meal-popup-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-6xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-amber-300">
              <span>AI MEAL SCANNER · FULL ASSUMPTIONS &amp; CORRECTION VIEW</span>
              <span aria-hidden="true">·</span>
              <span>{formatDateDdMmYyyy(dateIso)}</span>
              <span aria-hidden="true">·</span>
              <span>{timeLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{mealSlot}</span>
            </div>
            <h3
              id="original-ai-meal-popup-title"
              className="text-base sm:text-lg font-bold text-white truncate mt-0.5"
            >
              {mealTitle || entry.mealTitle}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const updated = buildUpdatedEntry();
                onLoadIntoMainWorkbench(updated);
                onClose();
              }}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Load in Main Workbench</span>
              <span className="sm:hidden">Workbench</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition-colors cursor-pointer"
              aria-label="Close AI Meal Scanner Popup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Two-Column Original AI Meal Scanner Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {savedNotice && (
            <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{savedNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setSavedNotice(null)}
                className="text-emerald-800 hover:underline text-[11px] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN (5 Cols): Step 1 — Photographed Plate, Timestamp & Log Metadata */}
            <div className="lg:col-span-5 border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50/60 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-slate-600 font-semibold">
                  Step 1 · Photographed Plate &amp; Meal Metadata
                </span>
                <span className="text-[11px] font-mono text-slate-600">
                  AI Confidence: <strong>{entry.aiConfidencePercent}%</strong>
                </span>
              </div>

              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 aspect-[16/10]">
                <img
                  src={
                    repairPhotoUrl(entry.photoDataUrl, mealTitle || entry.mealTitle) ||
                    fallbackPhotoUrl ||
                    undefined
                  }
                  alt={mealTitle || entry.mealTitle}
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (target.src !== fallbackPhotoUrl) {
                      target.src = fallbackPhotoUrl;
                    }
                  }}
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-950/80 backdrop-blur-xs px-3 py-1.5 rounded-lg text-[11px] font-mono text-white">
                  <span>
                    {formatDateDdMmYyyy(dateIso)} · {timeLabel} · {mealSlot}
                  </span>
                  <span>~{estimatedPortionGrams}g Portion</span>
                </div>
              </div>

              {/* Editable Date, Time & Meal Slot (identical to Original AI Meal Scanner) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Meal Date
                  </label>
                  <UkDateInput
                    value={dateIso}
                    onChange={(e) => {
                      setDateIso(e.target.value);
                      setUserCorrected(true);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Meal Time
                  </label>
                  <input
                    type="time"
                    value={timeLabel}
                    onChange={(e) => {
                      setTimeLabel(e.target.value);
                      setUserCorrected(true);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Meal Slot
                  </label>
                  <select
                    value={mealSlot}
                    onChange={(e) => {
                      setMealSlot(e.target.value as MealSlotType);
                      setUserCorrected(true);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium text-slate-900"
                  >
                    <option value="Breakfast">Breakfast</option>
                    <option value="Mid-Morning Fuel">Mid-Morning Fuel</option>
                    <option value="Lunch">Lunch</option>
                    <option value="Pre/Post-Workout">Pre/Post-Workout</option>
                    <option value="Dinner">Dinner</option>
                    <option value="Snack">Snack</option>
                  </select>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1.5 text-xs text-slate-600">
                <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <Clock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>Recorded Log Provenance</span>
                </div>
                <div className="flex items-start gap-1.5 text-[11px] leading-relaxed">
                  <Share2 className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                  <span>
                    Logged in <strong>{entry.recordedByUserName || currentUserName}&apos;s Personal Log</strong>
                    {entry.sharedWithMemberNames && entry.sharedWithMemberNames.length > 0
                      ? ` · Shared with ${entry.sharedWithMemberNames.join(', ')}`
                      : ''}
                    {entry.sharedWithTeam ? ` · ${entry.teamName || currentTeamName}` : ' · Private Entry'}
                  </span>
                </div>
              </div>

              {/* AI Personal Trainer Assessment Card */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                <div className="text-xs font-bold text-slate-900">
                  AI Personal Trainer Assessment of This Meal:
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {entry.coachingAssessment}
                </p>
                {entry.suggestedSwapOrTweak && (
                  <p className="text-xs font-medium text-rose-700">
                    Coach Tweak: {entry.suggestedSwapOrTweak}
                  </p>
                )}
              </div>

              {/* Meal Share of Daily Intake Targets Card */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">
                      Meal Share of Daily Intake Targets
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {dailyTargets.caloriesAssumed
                        ? 'Percentage of your daily macro & calorie targets represented by this meal'
                        : 'Complete your Questionnaire or select a Workout Goal to set daily targets'}
                    </p>
                  </div>
                  {onEditTargets && (
                    <button
                      type="button"
                      onClick={onEditTargets}
                      className="text-[11px] font-semibold text-rose-700 hover:text-rose-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Edit Targets
                    </button>
                  )}
                </div>

                {!dailyTargets.caloriesAssumed ? (
                  <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/80 text-xs text-amber-950 leading-relaxed">
                    No daily Calories, Sugar, Salt, or Protein limits have been assumed yet. Complete your
                    Questionnaire (or choose a Workout Goal on the AI Meal Scanner) to benchmark this meal against daily goals.
                  </div>
                ) : (
                <div className="divide-y divide-slate-100 border-y border-slate-100">
                  {[
                    {
                      id: 'calories',
                      label: 'Daily Calories Target (kcal)',
                      mealValue: `${totals.caloriesKcal} kcal`,
                      targetValue: `${dailyTargets.caloriesKcal} kcal`,
                      percent: Math.round(
                        (totals.caloriesKcal / Math.max(1, dailyTargets.caloriesKcal)) * 100
                      ),
                    },
                    {
                      id: 'carbs',
                      label: 'Daily Carbohydrates Target (g)',
                      mealValue: `${totals.carbsGrams}g`,
                      targetValue: `${dailyTargets.carbsGrams}g`,
                      percent: Math.round(
                        (totals.carbsGrams / Math.max(1, dailyTargets.carbsGrams)) * 100
                      ),
                    },
                    {
                      id: 'protein',
                      label: 'Daily Protein Target (g)',
                      mealValue: `${totals.proteinGrams}g`,
                      targetValue: `${dailyTargets.proteinGrams}g`,
                      percent: Math.round(
                        (totals.proteinGrams / Math.max(1, dailyTargets.proteinGrams)) * 100
                      ),
                    },
                    {
                      id: 'fat',
                      label: 'Daily Dietary Fat Target (g)',
                      mealValue: `${totals.fatGrams}g`,
                      targetValue: `${dailyTargets.fatGrams}g`,
                      percent: Math.round(
                        (totals.fatGrams / Math.max(1, dailyTargets.fatGrams)) * 100
                      ),
                    },
                  ].map((row) => {
                    const isOverDaily = row.percent > 100;
                    const isHighShare = row.percent >= 75 && row.percent <= 100;
                    const barColorClass = isOverDaily
                      ? 'bg-rose-600'
                      : isHighShare
                        ? 'bg-amber-500'
                        : 'bg-emerald-600';
                    const pctTextColorClass = isOverDaily
                      ? 'text-rose-700'
                      : isHighShare
                        ? 'text-amber-700'
                        : 'text-emerald-700';

                    return (
                      <div key={row.id} className="py-2.5 space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800">{row.label}</span>
                          <div className="font-mono tabular-nums text-right shrink-0">
                            <span className={`text-xs font-extrabold ${pctTextColorClass}`}>
                              {row.percent}%
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {' '}
                              · {row.mealValue} / {row.targetValue}
                            </span>
                          </div>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-opacity ${barColorClass} ${getModalTargetBarWidthClass(
                              row.percent
                            )}`}
                          />
                        </div>
                        {isOverDaily && (
                          <div className="text-[11px] text-rose-700 font-medium">
                            Exceeds full-day target on its own (+{row.percent - 100}%)
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN (7 Cols): Step 2 — AI Nutritional Assumptions & Interactive User Corrections */}
            <div className="lg:col-span-7 border border-slate-200 rounded-xl p-4 sm:p-6 bg-white space-y-5">
              {/* Workbench Header */}
              <div className="border-b border-slate-200 pb-3.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500">
                  <span className="uppercase tracking-wider font-semibold">
                    Step 2 · AI Nutritional Assumptions &amp; User Corrections
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={userCorrected ? 'text-emerald-700 font-semibold' : 'text-amber-800 font-semibold'}>
                    {userCorrected
                      ? 'User-Corrected Assumptions Applied'
                      : 'Initial AI Visual Assumptions (Editable)'}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    type="text"
                    value={mealTitle}
                    onChange={(e) => {
                      setMealTitle(e.target.value);
                      setUserCorrected(true);
                    }}
                    className="text-lg sm:text-xl font-bold text-slate-900 bg-transparent border-b border-dashed border-slate-300 focus:border-slate-900 focus:outline-none w-full"
                    aria-label="Editable Meal Title"
                  />
                  <Edit3 className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
              </div>

              {/* High-Contrast Nutritional Summary Strip */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Assumed Nutritional Content (Per Meal: ~{estimatedPortionGrams}g)
                  </span>
                  <button
                    type="button"
                    onClick={() => setManualMacroOverride((prev) => !prev)}
                    className="text-xs font-semibold text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>
                      {manualMacroOverride
                        ? 'Lock Manual Totals Override'
                        : 'Override Total Numbers Directly'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {/* Calories */}
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Calorific Content</span>
                      <Flame className="w-3.5 h-3.5 text-rose-600" />
                    </div>
                    {manualMacroOverride ? (
                      <input
                        type="number"
                        value={totals.caloriesKcal}
                        onChange={(e) => {
                          setTotals((p) => ({
                            ...p,
                            caloriesKcal: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                          }));
                          setUserCorrected(true);
                        }}
                        className="mt-1 w-full px-2 py-1 text-base font-mono font-bold bg-white border border-slate-300 rounded"
                      />
                    ) : (
                      <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                        {totals.caloriesKcal} <span className="text-xs font-normal">kcal</span>
                      </div>
                    )}
                    <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                      {dailyTargets.caloriesAssumed
                        ? `${Math.round((totals.caloriesKcal / Math.max(1, dailyTargets.caloriesKcal)) * 100)}% of ${dailyTargets.caloriesKcal} kcal/day`
                        : 'Complete Questionnaire to set calorie target'}
                    </div>
                  </div>

                  {/* Sugars */}
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500">
                      <span>Sugars</span>
                      <span className="text-[10px] font-mono font-bold text-slate-700">
                        {sugarTraffic.level}
                      </span>
                    </div>
                    {manualMacroOverride ? (
                      <input
                        type="number"
                        step="0.1"
                        value={totals.sugarGrams}
                        onChange={(e) => {
                          setTotals((p) => ({
                            ...p,
                            sugarGrams: Math.max(0, parseFloat(e.target.value || '0') || 0),
                          }));
                          setUserCorrected(true);
                        }}
                        className="mt-1 w-full px-2 py-1 text-base font-mono font-bold bg-white border border-slate-300 rounded"
                      />
                    ) : (
                      <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                        {totals.sugarGrams} <span className="text-xs font-normal">g</span>
                      </div>
                    )}
                    <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                      {dailyTargets.caloriesAssumed
                        ? `${Math.round((totals.sugarGrams / Math.max(1, dailyTargets.sugarMaxGrams)) * 100)}% of ${dailyTargets.sugarMaxGrams}g limit`
                        : 'Complete Questionnaire to set sugar limit'}
                    </div>
                  </div>

                  {/* Salt */}
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500">
                      <span>Salt</span>
                      <span className="text-[10px] font-mono font-bold text-slate-700">
                        {saltTraffic.level}
                      </span>
                    </div>
                    {manualMacroOverride ? (
                      <input
                        type="number"
                        step="0.05"
                        value={totals.saltGrams}
                        onChange={(e) => {
                          setTotals((p) => ({
                            ...p,
                            saltGrams: Math.max(0, parseFloat(e.target.value || '0') || 0),
                          }));
                          setUserCorrected(true);
                        }}
                        className="mt-1 w-full px-2 py-1 text-base font-mono font-bold bg-white border border-slate-300 rounded"
                      />
                    ) : (
                      <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                        {totals.saltGrams} <span className="text-xs font-normal">g</span>
                      </div>
                    )}
                    <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                      {dailyTargets.caloriesAssumed
                        ? `${Math.round((totals.saltGrams / Math.max(0.1, dailyTargets.saltMaxGrams)) * 100)}% of ${dailyTargets.saltMaxGrams}g UK max`
                        : 'Complete Questionnaire to set salt limit'}
                    </div>
                  </div>

                  {/* Protein */}
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Protein</span>
                      <span className="text-[10px] font-mono font-semibold text-emerald-700">
                        Recovery
                      </span>
                    </div>
                    {manualMacroOverride ? (
                      <input
                        type="number"
                        step="0.5"
                        value={totals.proteinGrams}
                        onChange={(e) => {
                          setTotals((p) => ({
                            ...p,
                            proteinGrams: Math.max(0, parseFloat(e.target.value || '0') || 0),
                          }));
                          setUserCorrected(true);
                        }}
                        className="mt-1 w-full px-2 py-1 text-base font-mono font-bold bg-white border border-slate-300 rounded"
                      />
                    ) : (
                      <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                        {totals.proteinGrams} <span className="text-xs font-normal">g</span>
                      </div>
                    )}
                    <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                      {dailyTargets.caloriesAssumed
                        ? `${Math.round((totals.proteinGrams / Math.max(1, dailyTargets.proteinGrams)) * 100)}% of ${dailyTargets.proteinGrams}g goal`
                        : 'Complete Questionnaire to set protein goal'}
                    </div>
                  </div>
                </div>

                {/* Secondary Row: Carbs, Total Fat, Sat Fat, Fibre */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="px-3 py-2 rounded-lg border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-xs text-slate-600">Carbs</span>
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {totals.carbsGrams}g
                    </span>
                  </div>
                  <div className="px-3 py-2 rounded-lg border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-xs text-slate-600">Fat ({fatTraffic.level})</span>
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {totals.fatGrams}g
                    </span>
                  </div>
                  <div className="px-3 py-2 rounded-lg border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-xs text-slate-600">Sat Fat ({satFatTraffic.level})</span>
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {totals.satFatGrams}g
                    </span>
                  </div>
                  <div className="px-3 py-2 rounded-lg border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-xs text-slate-600">Fibre</span>
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {totals.fibreGrams}g
                    </span>
                  </div>
                </div>
              </div>

              {/* Explicit AI Assumptions Box */}
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                    <Info className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>What the AI Assumed About Your Meal (Verify &amp; Correct Below):</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 shrink-0">
                    <span className="text-[11px] text-amber-900 font-medium mr-1">Portion Scale:</span>
                    {[
                      { value: 0.5, label: '0.5x' },
                      { value: 0.75, label: '0.75x' },
                      { value: 1, label: '1x' },
                      { value: 1.25, label: '1.25x' },
                      { value: 1.5, label: '1.5x' },
                      { value: 2.0, label: '2.0x' },
                    ].map(({ value, label }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => handleScalePortion(value)}
                        className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 rounded cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-amber-950 leading-relaxed">{entry.assumptionSummary}</p>
                {entry.keyAssumptionsList && entry.keyAssumptionsList.length > 0 && (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                    {entry.keyAssumptionsList.map((assump, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-amber-900 flex items-start gap-1.5 leading-snug"
                      >
                        <span className="font-mono text-amber-700 font-bold">•</span>
                        <span>{assump}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Interactive Assumed Ingredients Breakdown Table */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Assumed Ingredients Breakdown ({ingredients.length})
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    Edit any weight (g) to automatically scale calories, sugars &amp; salt
                  </span>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[580px]">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        <th className="py-2 px-3">Assumed Ingredient</th>
                        <th className="py-2 px-2 text-right">Weight (g)</th>
                        <th className="py-2 px-2 text-right">Calories</th>
                        <th className="py-2 px-2 text-right">Sugar (g)</th>
                        <th className="py-2 px-2 text-right">Salt (g)</th>
                        <th className="py-2 px-2 text-right">Protein (g)</th>
                        <th className="py-2 px-2 text-center">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {ingredients.map((ing) => (
                        <tr
                          key={ing.id}
                          className={ing.userEdited ? 'bg-emerald-50/40' : 'hover:bg-slate-50/80'}
                        >
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={ing.name}
                              onChange={(e) =>
                                handleUpdateIngredientField(ing.id, 'name', e.target.value)
                              }
                              className="w-full font-semibold text-slate-900 bg-transparent border-b border-transparent focus:border-slate-400 focus:outline-none"
                            />
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {ing.assumptionNote}
                              {ing.userEdited ? ' · Edited' : ''}
                            </div>
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              value={ing.weightGrams}
                              onChange={(e) =>
                                handleUpdateIngredientField(ing.id, 'weightGrams', e.target.value)
                              }
                              className="w-16 px-1.5 py-1 text-right font-mono tabular-nums bg-white border border-slate-200 rounded focus:border-slate-900"
                            />
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              value={ing.caloriesKcal}
                              onChange={(e) =>
                                handleUpdateIngredientField(ing.id, 'caloriesKcal', e.target.value)
                              }
                              className="w-16 px-1.5 py-1 text-right font-mono font-semibold tabular-nums bg-white border border-slate-200 rounded focus:border-slate-900"
                            />
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              step="0.1"
                              value={ing.sugarGrams}
                              onChange={(e) =>
                                handleUpdateIngredientField(ing.id, 'sugarGrams', e.target.value)
                              }
                              className="w-14 px-1.5 py-1 text-right font-mono tabular-nums bg-white border border-slate-200 rounded focus:border-slate-900"
                            />
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              step="0.05"
                              value={ing.saltGrams}
                              onChange={(e) =>
                                handleUpdateIngredientField(ing.id, 'saltGrams', e.target.value)
                              }
                              className="w-14 px-1.5 py-1 text-right font-mono tabular-nums bg-white border border-slate-200 rounded focus:border-slate-900"
                            />
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              step="0.5"
                              value={ing.proteinGrams}
                              onChange={(e) =>
                                handleUpdateIngredientField(ing.id, 'proteinGrams', e.target.value)
                              }
                              className="w-14 px-1.5 py-1 text-right font-mono tabular-nums bg-white border border-slate-200 rounded focus:border-slate-900"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveIngredient(ing.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                              title="Remove ingredient"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Add Missing Ingredient Row */}
                <form
                  onSubmit={handleAddIngredient}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-end gap-2"
                >
                  <div className="flex-1 min-w-[140px]">
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      Add Missing Ingredient
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Side Salad, Olive Oil..."
                      value={newIngName}
                      onChange={(e) => setNewIngName(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="w-16">
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      Wt (g)
                    </label>
                    <input
                      type="number"
                      value={newIngWeightG}
                      onChange={(e) => setNewIngWeightG(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="w-16">
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      kcal
                    </label>
                    <input
                      type="number"
                      value={newIngKcal}
                      onChange={(e) => setNewIngKcal(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="w-16">
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      Prot(g)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={newIngProteinG}
                      onChange={(e) => setNewIngProteinG(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </form>
              </div>

              {/* Correction Summary Note Input */}
              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1">
                  Optional Correction Note
                </label>
                <input
                  type="text"
                  value={userCorrectionSummary}
                  onChange={(e) => {
                    setUserCorrectionSummary(e.target.value);
                    setUserCorrected(true);
                  }}
                  placeholder="e.g., Used 5% lean mince, no extra oil added..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Modal Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Close Popup
            </button>
            <span className="text-xs text-slate-500">
              Assumptions sync automatically with your Fitness Hub
            </span>
          </div>

          <button
            type="button"
            onClick={handleSaveClick}
            className={`px-5 py-2 text-xs sm:text-sm font-bold rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer ${
              canRecordMeals
                ? 'bg-slate-900 hover:bg-slate-800 text-white'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 border border-amber-500'
            }`}
          >
            {canRecordMeals ? (
              <>
                <Save className="w-4 h-4" />
                <span>Save Meal &amp; Sync Assumptions to Fitness Hub</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>Register / Unlock to Save Meal Changes</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
