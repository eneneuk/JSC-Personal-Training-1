import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Utensils } from 'lucide-react';
import { MealScheduleEntry } from '../types';
import {
  AI_MEALS_UPDATED_EVENT,
  ALL_TEST_DATA_CLEARED_EVENT,
  buildClientMealUploadAssumptionsSummary,
  isGlobalTestDataClearedFlagActive,
} from '../utils/clientGoalMacroProfile';
import { formatDateDdMmYyyy } from '../utils/dateFormat';

interface ClientMealUploadAssumptionsCardProps {
  selectedDateIso: string;
  mealSchedules: MealScheduleEntry[];
  clientUserId?: string | null;
  clientName?: string;
  includeSeededForRegistered?: boolean;
  targetCaloriesKcal: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  onOpenAiMealTracker?: () => void;
  defaultExpanded?: boolean;
  isClearedBlankState?: boolean;
}

export const ClientMealUploadAssumptionsCard: React.FC<
  ClientMealUploadAssumptionsCardProps
> = ({
  selectedDateIso,
  mealSchedules,
  clientUserId = null,
  clientName = 'Club Member',
  includeSeededForRegistered = false,
  targetCaloriesKcal,
  targetProteinGrams,
  targetCarbsGrams,
  targetFatGrams,
  onOpenAiMealTracker,
  defaultExpanded = true,
  isClearedBlankState = false,
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);
  const [syncTick, setSyncTick] = useState<number>(0);

  useEffect(() => {
    const handleMealSync = () => setSyncTick((t) => t + 1);
    window.addEventListener(AI_MEALS_UPDATED_EVENT, handleMealSync);
    window.addEventListener(ALL_TEST_DATA_CLEARED_EVENT, handleMealSync);
    window.addEventListener('storage', handleMealSync);
    return () => {
      window.removeEventListener(AI_MEALS_UPDATED_EVENT, handleMealSync);
      window.removeEventListener(ALL_TEST_DATA_CLEARED_EVENT, handleMealSync);
      window.removeEventListener('storage', handleMealSync);
    };
  }, []);

  const isBlankCleared = Boolean(isClearedBlankState || isGlobalTestDataClearedFlagActive());

  const summary = useMemo(
    () =>
      buildClientMealUploadAssumptionsSummary({
        selectedDateIso,
        mealSchedules,
        clientUserId,
        clientName,
        includeSeededForRegistered: isBlankCleared ? false : includeSeededForRegistered,
        targetCaloriesKcal,
        targetProteinGrams,
        targetCarbsGrams,
        targetFatGrams,
      }),
    [
      selectedDateIso,
      mealSchedules,
      clientUserId,
      clientName,
      includeSeededForRegistered,
      isBlankCleared,
      targetCaloriesKcal,
      targetProteinGrams,
      targetCarbsGrams,
      targetFatGrams,
      syncTick,
    ]
  );

  if (
    isBlankCleared &&
    summary.uploadsForSelectedDate.length === 0 &&
    summary.uploadsLast7DaysCount === 0
  ) {
    return null;
  }

  const toneTextClass = (tone: 'emerald' | 'amber' | 'sky' | 'rose') => {
    switch (tone) {
      case 'emerald':
        return 'text-emerald-700';
      case 'amber':
        return 'text-amber-700';
      case 'sky':
        return 'text-sky-700';
      case 'rose':
        return 'text-rose-700';
    }
  };

  return (
    <section
      aria-label="AI Meal Upload Assumptions Synced to Fitness Hub"
      className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex flex-1 items-start sm:items-center gap-3 text-left cursor-pointer min-w-0"
        >
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Utensils className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span className="font-semibold text-emerald-700">
                AI Meal Upload Assumptions
              </span>
              <span aria-hidden="true">·</span>
              <span>Synced for {summary.clientLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatDateDdMmYyyy(selectedDateIso)}
              </span>
            </div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 mt-0.5 truncate">
              {summary.uploadsForSelectedDate.length > 0
                ? `${summary.uploadsForSelectedDate.length} Individual Upload${
                    summary.uploadsForSelectedDate.length === 1 ? '' : 's'
                  } Synced (${summary.selectedDateTotals.caloriesKcal.toLocaleString()} kcal · ${
                    summary.selectedDateTotals.proteinGrams
                  }g Protein · ${summary.selectedDateTotals.sugarGrams}g Sugar · ${
                    summary.selectedDateTotals.saltGrams
                  }g Salt)`
                : `No Meal Uploads on ${formatDateDdMmYyyy(selectedDateIso)} (${summary.uploadsLast7DaysCount} Synced in Last 7 Days)`}
            </h3>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenAiMealTracker && (
            <button
              type="button"
              onClick={onOpenAiMealTracker}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Open AI Meal Scanner →
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>{isExpanded ? 'Hide Assumptions' : 'View Assumptions'}</span>
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="p-5 space-y-5">
          {/* Derived Fitness Hub Assumptions Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {summary.derivedAssumptions.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                    {item.title}
                  </h4>
                  <span
                    className={`text-xs font-mono font-semibold tabular-nums ${toneTextClass(
                      item.tone
                    )}`}
                  >
                    {item.statusLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {item.assumptionDetail}
                </p>
                <p className="pt-2 border-t border-slate-200/80 text-xs font-medium text-slate-800">
                  Hub Guidance: {item.hubActionText}
                </p>
              </div>
            ))}
          </div>

          {/* Individual Meal Uploads Feeding Today's Assumptions */}
          {summary.uploadsForSelectedDate.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-800">
                  Individual Uploads Driving {formatDateDdMmYyyy(selectedDateIso)} Fitness Hub Totals
                </span>
                <span className="font-mono tabular-nums">
                  Main Meals: {summary.selectedDateTotals.mainMealsCount} · Snacks:{' '}
                  {summary.selectedDateTotals.snackCount} (
                  {summary.selectedDateTotals.snackCaloriesKcal} kcal)
                </span>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
                {summary.uploadsForSelectedDate.map((meal) => (
                  <div
                    key={meal.id}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {meal.photoDataUrl && (
                        <img
                          src={meal.photoDataUrl}
                          alt={meal.mealTitle}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-900"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
                          <span className="font-sans font-semibold text-slate-700">
                            {meal.mealSlot}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{meal.timeLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {meal.userCorrected ? 'User Verified' : 'AI Assumed'}
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-slate-900 truncate mt-0.5">
                          {meal.mealTitle}
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                          {meal.assumptionSummary}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-slate-700 shrink-0">
                      <span className="font-bold text-slate-900">
                        {meal.caloriesKcal} kcal
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-emerald-700">
                        {meal.proteinGrams}g P
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{meal.carbsGrams}g C</span>
                      <span aria-hidden="true">·</span>
                      <span>{meal.fatGrams}g F</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-500">
                        {meal.sugarGrams}g sugar / {meal.saltGrams}g salt
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
