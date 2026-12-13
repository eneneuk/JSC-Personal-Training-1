import React, { useMemo } from 'react';
import {
  Calendar,
  Edit3,
  Eye,
  Lock,
  Share2,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import type {
  DailyNutritionTargets,
  MealCategoryFilter,
  MealLogTimeframe,
  RecordedAiMealEntry,
} from './MealPhotoAiTracker';

interface SegmentedMealLogViewProps {
  entries: RecordedAiMealEntry[];
  dailyTargets: DailyNutritionTargets;
  allUserEntriesCountForTimeframe: (tf: MealLogTimeframe) => number;
  timeframe: MealLogTimeframe;
  onChangeTimeframe: (tf: MealLogTimeframe) => void;
  categoryFilter: MealCategoryFilter;
  onResetCategoryFilter: () => void;
  dateFilter: string;
  onResetDateFilter: () => void;
  isRegisteredUser: boolean;
  canRecordMeals: boolean;
  currentUserName: string;
  currentTeamName: string;
  repairPhotoUrl: (rawUrl: string | undefined, mealTitle?: string) => string;
  fallbackPhotoUrl: string;
  onOpenEntryPopup: (entry: RecordedAiMealEntry) => void;
  onEditInWorkbench: (entry: RecordedAiMealEntry) => void;
  onDeleteEntry: (entryId: string) => void;
  onPromptRegister: () => void;
}

type CardDensityMode = 'comfortable' | 'medium' | 'compact' | 'dense' | 'micro';

interface DayGroup {
  dateIso: string;
  dayHeading: string;
  entries: RecordedAiMealEntry[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalSugar: number;
  totalSalt: number;
}

interface WeekGroup {
  weekIndex: number;
  title: string;
  startIso: string;
  endIso: string;
  entries: RecordedAiMealEntry[];
  totalCalories: number;
  totalProtein: number;
  totalSugar: number;
  totalSalt: number;
}

function getIsoOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

const TARGET_BAR_WIDTH_CLASSES = [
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

function getTargetBarWidthClass(percent: number): string {
  const clamped = Math.min(100, Math.max(0, percent));
  const bucket = Math.min(20, Math.max(0, Math.round(clamped / 5)));
  return TARGET_BAR_WIDTH_CLASSES[bucket];
}

function buildDayGroupsFromEntries(items: RecordedAiMealEntry[]): DayGroup[] {
  const map = new Map<string, RecordedAiMealEntry[]>();
  for (const item of items) {
    const list = map.get(item.dateIso) || [];
    list.push(item);
    map.set(item.dateIso, list);
  }

  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([dateIso, dayEntries]) => ({
      dateIso,
      dayHeading: formatDayHeading(dateIso),
      entries: dayEntries,
      totalCalories: Math.round(
        dayEntries.reduce((acc, e) => acc + (Number(e.totals.caloriesKcal) || 0), 0)
      ),
      totalProtein: Number(
        dayEntries.reduce((acc, e) => acc + (Number(e.totals.proteinGrams) || 0), 0).toFixed(1)
      ),
      totalCarbs: Number(
        dayEntries.reduce((acc, e) => acc + (Number(e.totals.carbsGrams) || 0), 0).toFixed(1)
      ),
      totalFat: Number(
        dayEntries.reduce((acc, e) => acc + (Number(e.totals.fatGrams) || 0), 0).toFixed(1)
      ),
      totalSugar: Number(
        dayEntries.reduce((acc, e) => acc + (Number(e.totals.sugarGrams) || 0), 0).toFixed(1)
      ),
      totalSalt: Number(
        dayEntries.reduce((acc, e) => acc + (Number(e.totals.saltGrams) || 0), 0).toFixed(2)
      ),
    }));
}

function formatDayHeading(dateIso: string): string {
  const tomorrowIso = getIsoOffset(1);
  const todayIso = getIsoOffset(0);
  const yesterdayIso = getIsoOffset(-1);
  const twoDaysAgoIso = getIsoOffset(-2);
  const formatted = formatDateDdMmYyyy(dateIso);

  const parsed = new Date(`${dateIso}T12:00:00`);
  const weekday = Number.isNaN(parsed.getTime())
    ? ''
    : parsed.toLocaleDateString('en-GB', { weekday: 'short' });

  if (dateIso === tomorrowIso) {
    return `Tomorrow · ${weekday ? `${weekday} ` : ''}${formatted}`;
  }
  if (dateIso === todayIso) {
    return `Today · ${weekday ? `${weekday} ` : ''}${formatted}`;
  }
  if (dateIso === yesterdayIso) {
    return `Yesterday · ${weekday ? `${weekday} ` : ''}${formatted}`;
  }
  if (dateIso === twoDaysAgoIso) {
    return `2 Days Ago · ${weekday ? `${weekday} ` : ''}${formatted}`;
  }
  return `${weekday ? `${weekday} · ` : ''}${formatted}`;
}

function formatShortDayMonth(dateIso: string): string {
  return formatDateDdMmYyyy(dateIso);
}

function getSugarSaltStatus(
  metric: 'sugar' | 'salt',
  grams: number,
  portionGrams: number
): 'Low' | 'Med' | 'High' {
  const safePortion = Math.max(100, portionGrams || 400);
  const per100g = (grams / safePortion) * 100;
  if (metric === 'sugar') {
    if (grams > 27 || per100g > 22.5) return 'High';
    if (per100g <= 5) return 'Low';
    return 'Med';
  }
  if (grams > 1.8 || per100g > 1.5) return 'High';
  if (per100g <= 0.3) return 'Low';
  return 'Med';
}

const TIMEFRAME_OPTIONS: {
  id: MealLogTimeframe;
  label: string;
  shortWindowNote: string;
}[] = [
  {
    id: 'today_yesterday',
    label: 'Today & Yesterday',
    shortWindowNote: 'Detailed Day Cards',
  },
  {
    id: 'last_3_days',
    label: 'Last 3 Days',
    shortWindowNote: '3-Day Segmented Cards',
  },
  {
    id: 'last_7_days',
    label: 'Last 7 Days',
    shortWindowNote: '7-Day Compact View',
  },
  {
    id: 'last_14_days',
    label: 'Last 14 Days',
    shortWindowNote: '2-Week Dense View',
  },
  {
    id: 'last_28_days',
    label: 'Last 28 Days',
    shortWindowNote: '4-Week Overview Tiles',
  },
];

export const SegmentedMealLogView: React.FC<SegmentedMealLogViewProps> = ({
  entries,
  dailyTargets,
  allUserEntriesCountForTimeframe,
  timeframe,
  onChangeTimeframe,
  categoryFilter,
  onResetCategoryFilter,
  dateFilter,
  onResetDateFilter,
  isRegisteredUser,
  canRecordMeals: _canRecordMeals,
  currentUserName,
  currentTeamName,
  repairPhotoUrl,
  fallbackPhotoUrl,
  onOpenEntryPopup,
  onEditInWorkbench,
  onDeleteEntry,
  onPromptRegister,
}) => {
  // Determine card density based on BOTH requested timeframe window AND number of visible entries
  const densityMode: CardDensityMode = useMemo(() => {
    if (dateFilter !== 'all') {
      return 'micro';
    }
    const count = entries.length;
    if (timeframe === 'last_28_days' || count > 42) {
      return 'micro';
    }
    if (timeframe === 'last_14_days' || count > 22) {
      return 'dense';
    }
    if (timeframe === 'last_7_days' || count > 13) {
      return 'compact';
    }
    if (timeframe === 'last_3_days' || count > 4) {
      return 'medium';
    }
    return 'comfortable';
  }, [timeframe, entries.length, dateFilter]);

  const sortedEntries = useMemo(() => {
    return [...entries].sort((a, b) => {
      if (a.dateIso !== b.dateIso) {
        return b.dateIso.localeCompare(a.dateIso);
      }
      return (a.timeLabel || '').localeCompare(b.timeLabel || '');
    });
  }, [entries]);

  // Day-by-Day groups (used for Today & Yesterday, Last 3 Days, Last 7 Days, or single-date filter)
  const dayGroups: DayGroup[] = useMemo(() => {
    return buildDayGroupsFromEntries(sortedEntries);
  }, [sortedEntries]);

  // Multi-Week groups (used when viewing Last 14 Days or Last 28 Days without a single-date override)
  const useWeeklySegmentation =
    dateFilter === 'all' && (timeframe === 'last_14_days' || timeframe === 'last_28_days');

  const weekGroups: WeekGroup[] = useMemo(() => {
    if (!useWeeklySegmentation) return [];
    const numWeeks = timeframe === 'last_28_days' ? 4 : 2;
    const groups: WeekGroup[] = [];

    for (let w = 0; w < numWeeks; w++) {
      const endOffset = -(w * 7);
      const startOffset = -(w * 7 + 6);
      const endIso = getIsoOffset(endOffset);
      const startIso = getIsoOffset(startOffset);

      const weekEntries = sortedEntries.filter((e) => {
        const withinUpperBound = w === 0 ? true : e.dateIso <= endIso;
        if (w === numWeeks - 1) {
          // Include any example entries slightly outside boundary if unregistered
          return withinUpperBound && (e.dateIso >= startIso || !isRegisteredUser);
        }
        return e.dateIso >= startIso && withinUpperBound;
      });

      const title =
        w === 0
          ? 'Week 1 · Current 7 Days'
          : w === 1
            ? 'Week 2 · Days 8–14'
            : w === 2
              ? 'Week 3 · Days 15–21'
              : 'Week 4 · Days 22–28';

      groups.push({
        weekIndex: w + 1,
        title,
        startIso,
        endIso,
        entries: weekEntries,
        totalCalories: Math.round(
          weekEntries.reduce((acc, e) => acc + (Number(e.totals.caloriesKcal) || 0), 0)
        ),
        totalProtein: Number(
          weekEntries.reduce((acc, e) => acc + (Number(e.totals.proteinGrams) || 0), 0).toFixed(1)
        ),
        totalSugar: Number(
          weekEntries.reduce((acc, e) => acc + (Number(e.totals.sugarGrams) || 0), 0).toFixed(1)
        ),
        totalSalt: Number(
          weekEntries.reduce((acc, e) => acc + (Number(e.totals.saltGrams) || 0), 0).toFixed(2)
        ),
      });
    }

    return groups;
  }, [useWeeklySegmentation, timeframe, sortedEntries, isRegisteredUser]);

  const activeTimeframeMeta =
    TIMEFRAME_OPTIONS.find((opt) => opt.id === timeframe) || TIMEFRAME_OPTIONS[0];

  // Render an individual entry card scaled to the active densityMode
  const renderMealEntryCard = (entry: RecordedAiMealEntry) => {
    const sugarStatus = getSugarSaltStatus(
      'sugar',
      entry.totals.sugarGrams,
      entry.estimatedPortionGrams
    );
    const saltStatus = getSugarSaltStatus(
      'salt',
      entry.totals.saltGrams,
      entry.estimatedPortionGrams
    );
    const photoSrc = repairPhotoUrl(entry.photoDataUrl, entry.mealTitle);
    const isSeedTestEntry =
      entry.id.startsWith('seed28_') ||
      entry.id.startsWith('seed_') ||
      entry.id.startsWith('test_');

    // 1. MICRO MODE (Last 28 Days or 17+ entries) — High-density scannable tile
    if (densityMode === 'micro') {
      return (
        <article
          key={entry.id}
          onClick={() => onOpenEntryPopup(entry)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenEntryPopup(entry);
            }
          }}
          className="group border border-slate-200 rounded-lg p-2.5 bg-white hover:border-amber-500 hover:bg-slate-50/70 transition-all cursor-pointer flex items-center gap-2.5 text-left"
        >
          <img
            src={photoSrc || fallbackPhotoUrl || undefined}
            alt={entry.mealTitle}
            referrerPolicy="no-referrer"
            onError={(e) => {
              if (e.currentTarget.src !== fallbackPhotoUrl) {
                e.currentTarget.src = fallbackPhotoUrl;
              }
            }}
            className="w-11 h-11 rounded-md object-cover bg-slate-900 shrink-0 border border-slate-200"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-500">
              <span className="truncate">
                {formatShortDayMonth(entry.dateIso)} · {entry.mealSlot}
                {isRegisteredUser && isSeedTestEntry ? ' · Test' : ''}
              </span>
              <span className="font-bold text-slate-900 shrink-0 tabular-nums">
                {entry.totals.caloriesKcal} kcal
              </span>
            </div>
            <h5 className="text-xs font-bold text-slate-900 truncate mt-0.5 group-hover:text-rose-700 transition-colors">
              {entry.mealTitle}
            </h5>
            <div className="flex items-center justify-between gap-1 mt-0.5 text-[10px] font-mono text-slate-600 tabular-nums">
              <span>
                <strong className="text-emerald-700">{entry.totals.proteinGrams}g P</strong> ·{' '}
                {entry.totals.carbsGrams}g C · {entry.totals.fatGrams}g F
              </span>
              <div
                className="flex items-center gap-1.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => onOpenEntryPopup(entry)}
                  className="text-rose-700 font-sans font-semibold opacity-80 group-hover:opacity-100 cursor-pointer"
                >
                  View →
                </button>
                {isRegisteredUser && (
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    className="p-0.5 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                    title={isSeedTestEntry ? 'Delete test meal entry' : 'Delete meal entry'}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </article>
      );
    }

    // 2. COMPACT (Last 7 Days) & DENSE (Last 14 Days) — Horizontal scannable cards with progressive size reduction
    if (densityMode === 'compact' || densityMode === 'dense') {
      const isDense14 = densityMode === 'dense';
      return (
        <article
          key={entry.id}
          onClick={() => onOpenEntryPopup(entry)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenEntryPopup(entry);
            }
          }}
          className={`group border border-slate-200 rounded-xl ${
            isDense14 ? 'p-2.5 gap-2' : 'p-3 gap-2.5'
          } bg-white hover:border-amber-500 transition-all cursor-pointer flex flex-col justify-between text-left`}
        >
          <div className="flex items-start gap-2.5">
            <img
              src={photoSrc || fallbackPhotoUrl || undefined}
              alt={entry.mealTitle}
              referrerPolicy="no-referrer"
              onError={(e) => {
                if (e.currentTarget.src !== fallbackPhotoUrl) {
                  e.currentTarget.src = fallbackPhotoUrl;
                }
              }}
              className={`${
                isDense14 ? 'w-12 h-12 rounded-md' : 'w-16 h-16 rounded-lg'
              } object-cover bg-slate-900 shrink-0 border border-slate-200`}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono text-slate-500">
                <span className="truncate">
                  {formatDateDdMmYyyy(entry.dateIso)} · {entry.mealSlot}
                </span>
                {!isDense14 && (
                  <span className="text-[10px] font-semibold text-slate-600 shrink-0">
                    {isRegisteredUser && isSeedTestEntry
                      ? 'Test Data'
                      : entry.userCorrected
                        ? 'Corrected'
                        : 'AI Assumed'}
                  </span>
                )}
              </div>
              <h5
                className={`${
                  isDense14 ? 'text-xs' : 'text-xs sm:text-sm'
                } font-bold text-slate-900 line-clamp-1 mt-0.5 group-hover:text-rose-700 transition-colors`}
              >
                {entry.mealTitle}
              </h5>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-slate-700 tabular-nums">
                <span className="font-bold text-slate-900">{entry.totals.caloriesKcal} kcal</span>
                <span aria-hidden="true">·</span>
                <span className="font-bold text-emerald-700">{entry.totals.proteinGrams}g P</span>
                <span aria-hidden="true">·</span>
                <span>{entry.totals.carbsGrams}g C</span>
                <span aria-hidden="true">·</span>
                <span>{entry.totals.fatGrams}g F</span>
              </div>
              <div className="mt-0.5 text-[10px] font-mono text-slate-500 tabular-nums">
                Sugar: {entry.totals.sugarGrams}g ({sugarStatus}) · Salt: {entry.totals.saltGrams}g (
                {saltStatus})
              </div>
            </div>
          </div>

          <div
            className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onOpenEntryPopup(entry)}
              className="text-[11px] font-bold text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{isDense14 ? 'AI View' : 'Open AI Meal View'}</span>
            </button>
            <div className="flex items-center gap-1.5">
              {isRegisteredUser && (
                <span className="text-[10px] font-mono text-emerald-700">
                  {isSeedTestEntry ? 'Test Data' : 'Hub Synced'}
                </span>
              )}
              {isRegisteredUser && (
                <button
                  type="button"
                  onClick={() => onDeleteEntry(entry.id)}
                  className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                  title={isSeedTestEntry ? 'Delete test meal entry' : 'Delete meal entry'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </article>
      );
    }

    // 3. MEDIUM MODE (Last 3 Days) & 4. COMFORTABLE MODE (Today & Yesterday)
    const isMedium = densityMode === 'medium';

    return (
      <article
        key={entry.id}
        onClick={() => onOpenEntryPopup(entry)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenEntryPopup(entry);
          }
        }}
        className="group border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col justify-between hover:border-amber-500 transition-all cursor-pointer text-left"
      >
        <div>
          <div className={`relative ${isMedium ? 'h-28' : 'h-36'} bg-slate-900 overflow-hidden`}>
            <img
              src={photoSrc || fallbackPhotoUrl || undefined}
              alt={entry.mealTitle}
              referrerPolicy="no-referrer"
              onError={(e) => {
                if (e.currentTarget.src !== fallbackPhotoUrl) {
                  e.currentTarget.src = fallbackPhotoUrl;
                }
              }}
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-mono text-white">
              <span>
                {entry.timeLabel} · {entry.mealSlot}
              </span>
              <span>
                {entry.userCorrected ? 'User Corrected' : 'AI Assumed'}
              </span>
            </div>
          </div>

          <div className={isMedium ? 'p-3 space-y-2.5' : 'p-4 space-y-3'}>
            <div className="flex items-start justify-between gap-2">
              <h5 className="text-sm font-bold text-slate-900 leading-snug group-hover:text-rose-700 transition-colors">
                {entry.mealTitle}
              </h5>
            </div>

            {/* Key Macro & Sugar/Salt Strip */}
            <div className="grid grid-cols-3 gap-2 p-2.5 bg-slate-50 rounded-lg font-mono text-xs tabular-nums">
              <div>
                <div className="text-[10px] text-slate-500 font-sans">Calories</div>
                <div className="font-bold text-slate-900">{entry.totals.caloriesKcal} kcal</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-sans">
                  Sugars ({sugarStatus})
                </div>
                <div className="font-bold text-slate-900">{entry.totals.sugarGrams}g</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-sans">
                  Salt ({saltStatus})
                </div>
                <div className="font-bold text-slate-900">{entry.totals.saltGrams}g</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-sans">Protein</div>
                <div className="font-bold text-emerald-700">{entry.totals.proteinGrams}g</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-sans">Carbs</div>
                <div className="font-bold text-slate-900">{entry.totals.carbsGrams}g</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-sans">Fat / Fibre</div>
                <div className="font-bold text-slate-900">
                  {entry.totals.fatGrams}g / {entry.totals.fibreGrams}g
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-600">
              <p className="text-[11px] text-slate-500 line-clamp-1">
                <strong className="text-slate-700">
                  Ingredients ({entry.ingredients.length}):
                </strong>{' '}
                {entry.ingredients.map((i) => `${i.name} (${i.weightGrams}g)`).join(' · ')}
              </p>
            </div>

            {!isMedium && (
              <div className="pt-1.5 border-t border-slate-100 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Share2 className="w-3 h-3 text-rose-600 shrink-0" />
                  <span>
                    {entry.recordedByUserName || currentUserName}&apos;s Log
                    {entry.sharedWithTeam ? ` · ${entry.teamName || currentTeamName}` : ''}
                  </span>
                </span>
                <span className="font-semibold text-rose-700 inline-flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Click to open AI Tracker View</span>
                </span>
              </div>
            )}
          </div>
        </div>

        <div
          className="px-3.5 py-2.5 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenEntryPopup(entry)}
              className="px-2.5 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>AI View</span>
            </button>
            <button
              type="button"
              onClick={() => onEditInWorkbench(entry)}
              className="px-2 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1 cursor-pointer"
              title="Load into top workbench"
            >
              <Edit3 className="w-3.5 h-3.5 text-rose-600" />
              <span>Edit</span>
            </button>
            {isRegisteredUser && (
              <span className="text-[11px] font-mono text-emerald-700">
                · {isSeedTestEntry ? 'Test Data' : 'Synced to Fitness Hub'}
              </span>
            )}
          </div>
          {isRegisteredUser && (
            <button
              type="button"
              onClick={() => onDeleteEntry(entry.id)}
              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
              title={isSeedTestEntry ? 'Delete test meal entry' : 'Delete meal entry'}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </article>
    );
  };

  const gridClassForDensity =
    dateFilter !== 'all'
      ? 'flex flex-col md:flex-row md:flex-nowrap items-stretch gap-2.5 overflow-x-auto pb-1 [&>*]:md:flex-1 [&>*]:md:min-w-[165px]'
      : densityMode === 'micro'
        ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5'
        : densityMode === 'dense'
          ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5'
          : densityMode === 'compact'
            ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3'
            : densityMode === 'medium'
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
              : 'grid grid-cols-1 md:grid-cols-2 gap-4';

  return (
    <div className="space-y-4">
      {/* Timeframe Segmentation Bar */}
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Meal Log Timeframe Segmentation">
          {TIMEFRAME_OPTIONS.map((opt) => {
            const isSelected = dateFilter === 'all' && timeframe === opt.id;
            const countInTf = isRegisteredUser
              ? allUserEntriesCountForTimeframe(opt.id)
              : entries.length;

            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  onResetDateFilter();
                  onChangeTimeframe(opt.id);
                }}
                className={`px-3 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span>{opt.label}</span>
                <span
                  className={`font-mono text-[11px] ${
                    isSelected ? 'text-amber-300' : 'text-slate-500'
                  }`}
                >
                  ({countInTf})
                </span>
              </button>
            );
          })}

          {isRegisteredUser && (
            <button
              type="button"
              role="tab"
              aria-selected={dateFilter === 'all' && timeframe === 'all'}
              onClick={() => {
                onResetDateFilter();
                onChangeTimeframe('all');
              }}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                dateFilter === 'all' && timeframe === 'all'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              All History ({allUserEntriesCountForTimeframe('all')})
            </button>
          )}
        </div>

        <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-2 shrink-0">
          {categoryFilter !== 'all' && (
            <>
              <span className="font-mono text-slate-800">
                Category: <strong>{categoryFilter}</strong>
              </span>
              <button
                type="button"
                onClick={onResetCategoryFilter}
                className="text-rose-700 font-semibold hover:underline cursor-pointer"
              >
                Show All
              </button>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="font-mono">
            View Density: <strong className="text-slate-900">{activeTimeframeMeta.shortWindowNote}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>Click any meal to open full AI view</span>
        </div>
      </div>

      {/* Unregistered User Segmentation Preview Banner */}
      {!isRegisteredUser && (
        <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">
                Example Meal Log Preview ({activeTimeframeMeta.label} Layout):
              </span>{' '}
              Unregistered visitors can preview the <strong>3 example meal entries</strong> below and switch between{' '}
              <strong>Today &amp; Yesterday, 3 Days, 7 Days, 14 Days, and 28 Days</strong> (and filter by meal category) to see how entries automatically organise and scale in size. Register an account to track Breakfasts, Lunches, Dinners, and Snacks!
            </div>
          </div>
          <button
            type="button"
            onClick={onPromptRegister}
            className="px-3.5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-amber-300" />
            <span>Register to Track Your Meals</span>
          </button>
        </div>
      )}

      {/* Segmented Entries Rendering */}
      {sortedEntries.length === 0 ? (
        <div className="p-8 text-center border border-slate-200 rounded-xl bg-slate-50 space-y-2">
          <p className="text-sm font-semibold text-slate-800">
            No {categoryFilter !== 'all' ? `${categoryFilter} ` : ''}entries recorded in{' '}
            {dateFilter !== 'all' ? formatDateDdMmYyyy(dateFilter) : activeTimeframeMeta.label} yet.
          </p>
          <p className="text-xs text-slate-500">
            {!isRegisteredUser && categoryFilter !== 'all' ? (
              <>
                The 3 visitor example plates are logged under <strong>Dinner</strong>. Register a free account to log and filter your own <strong>Breakfasts, Lunches, Dinners, and Snacks</strong>, or reset the category filter to view the 3 example plates.
              </>
            ) : (
              <>
                Switch to <strong>Last 3 Days</strong>, <strong>Last 7 Days</strong>, or <strong>Last 28 Days</strong> above, reset the category filter, or photograph a plate above to log today&apos;s meal.
              </>
            )}
          </p>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
            {categoryFilter !== 'all' && (
              <button
                type="button"
                onClick={onResetCategoryFilter}
                className="px-4 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Show All Meal Categories</span>
              </button>
            )}
            {timeframe === 'today_yesterday' && allUserEntriesCountForTimeframe('last_7_days') > 0 && (
              <button
                type="button"
                onClick={() => onChangeTimeframe('last_7_days')}
                className="px-4 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  View {allUserEntriesCountForTimeframe('last_7_days')} Entries in Last 7 Days
                </span>
              </button>
            )}
          </div>
        </div>
      ) : useWeeklySegmentation ? (
        /* 14-Day & 28-Day Weekly Segmented View */
        <div className="space-y-4">
          {weekGroups.map((wg) => (
            <div
              key={wg.weekIndex}
              className="border border-slate-200 rounded-xl bg-white overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-900">{wg.title}</span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-slate-600">
                    {formatDateDdMmYyyy(wg.startIso)} – {formatDateDdMmYyyy(wg.endIso)}
                  </span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-slate-700 font-semibold">
                    {wg.entries.length} {wg.entries.length === 1 ? 'meal' : 'meals'}
                  </span>
                </div>

                {wg.entries.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-700 tabular-nums">
                    <span>
                      Total: <strong className="text-slate-900">{wg.totalCalories} kcal</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-700 font-bold">{wg.totalProtein}g Protein</span>
                    <span aria-hidden="true">·</span>
                    <span>{wg.totalSugar}g Sugar</span>
                    <span aria-hidden="true">·</span>
                    <span>{wg.totalSalt}g Salt</span>
                  </div>
                )}
              </div>

              {wg.entries.length === 0 ? (
                <div className="px-4 py-3 text-xs text-slate-500 flex items-center justify-between gap-2">
                  <span>
                    {isRegisteredUser
                      ? 'No meals logged during this 7-day window.'
                      : 'Register an account to populate your historical 7-day meal blocks.'}
                  </span>
                </div>
              ) : (
                <div className="p-3.5 space-y-4">
                  {buildDayGroupsFromEntries(wg.entries).map((dg) => {
                    const calPct = Math.round(
                      (dg.totalCalories / Math.max(1, dailyTargets.caloriesKcal)) * 100
                    );
                    const proPct = Math.round(
                      (dg.totalProtein / Math.max(1, dailyTargets.proteinGrams)) * 100
                    );
                    const carbPct = Math.round(
                      (dg.totalCarbs / Math.max(1, dailyTargets.carbsGrams)) * 100
                    );
                    const fatPct = Math.round(
                      (dg.totalFat / Math.max(1, dailyTargets.fatGrams)) * 100
                    );
                    const sugarPct = Math.round(
                      (dg.totalSugar / Math.max(1, dailyTargets.sugarMaxGrams)) * 100
                    );
                    const saltPct = Math.round(
                      (dg.totalSalt / Math.max(0.1, dailyTargets.saltMaxGrams)) * 100
                    );

                    return (
                      <div key={dg.dateIso} className="space-y-2">
                        {/* Day Segment Header */}
                        <div className="px-3 py-1.5 rounded-lg bg-slate-100/80 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                            <Calendar className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            <span>{dg.dayHeading}</span>
                            <span className="text-slate-400 font-normal" aria-hidden="true">·</span>
                            <span className="text-[11px] font-mono font-semibold text-slate-600">
                              {dg.entries.length} {dg.entries.length === 1 ? 'meal' : 'meals'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-slate-700 tabular-nums">
                            <span>
                              Day Total: <strong className="text-slate-900">{dg.totalCalories} kcal</strong>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-emerald-700">{dg.totalProtein}g P</span>
                            <span aria-hidden="true">·</span>
                            <span>{dg.totalCarbs}g C</span>
                            <span aria-hidden="true">·</span>
                            <span>{dg.totalFat}g F</span>
                            <span className="hidden sm:inline" aria-hidden="true">·</span>
                            <span className="hidden sm:inline">
                              {dg.totalSugar}g Sugar / {dg.totalSalt}g Salt
                            </span>
                          </div>
                        </div>

                        {/* Percentage of Daily Intake Banner (Compact for 14/28-Day Views) */}
                        {dailyTargets.caloriesAssumed ? (
                          <div className="px-3 py-1.5 rounded-lg bg-slate-50/90 border border-slate-200/90 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                            <span className="font-sans font-semibold text-slate-600">
                              % of Daily Intake Target ({dailyTargets.caloriesKcal} kcal goal)
                            </span>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-700">
                              <span>
                                Calories:{' '}
                                <strong
                                  className={
                                    calPct > 105
                                      ? 'text-rose-700'
                                      : calPct >= 85
                                        ? 'text-emerald-700'
                                        : 'text-slate-900'
                                  }
                                >
                                  {calPct}%
                                </strong>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                Protein:{' '}
                                <strong
                                  className={
                                    proPct >= 90 ? 'text-emerald-700' : 'text-slate-900'
                                  }
                                >
                                  {proPct}%
                                </strong>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                Carbs:{' '}
                                <strong
                                  className={
                                    carbPct > 110 ? 'text-rose-700' : 'text-slate-900'
                                  }
                                >
                                  {carbPct}%
                                </strong>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                Fat:{' '}
                                <strong
                                  className={
                                    fatPct > 110 ? 'text-rose-700' : 'text-slate-900'
                                  }
                                >
                                  {fatPct}%
                                </strong>
                              </span>
                              <span className="hidden sm:inline" aria-hidden="true">·</span>
                              <span className="hidden sm:inline">
                                Sugar:{' '}
                                <strong className={sugarPct > 100 ? 'text-rose-700' : 'text-slate-800'}>
                                  {sugarPct}%
                                </strong>{' '}
                                / Salt:{' '}
                                <strong className={saltPct > 100 ? 'text-rose-700' : 'text-slate-800'}>
                                  {saltPct}%
                                </strong>
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="px-3 py-1.5 rounded-lg bg-amber-50/80 border border-amber-200/90 text-[11px] text-amber-900 font-medium">
                            Daily Calorie, Sugar, Salt &amp; Protein Targets: Not assumed yet — complete your Questionnaire or select a Workout Goal above.
                          </div>
                        )}

                        <div className={gridClassForDensity}>
                          {dg.entries.map((entry) => renderMealEntryCard(entry))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        /* Today & Yesterday, Last 3 Days, and Last 7 Days Day-by-Day Segmented View */
        <div className="space-y-5">
          {dayGroups.map((dg) => {
            const calPct = Math.round(
              (dg.totalCalories / Math.max(1, dailyTargets.caloriesKcal)) * 100
            );
            const proPct = Math.round(
              (dg.totalProtein / Math.max(1, dailyTargets.proteinGrams)) * 100
            );
            const carbPct = Math.round(
              (dg.totalCarbs / Math.max(1, dailyTargets.carbsGrams)) * 100
            );
            const fatPct = Math.round(
              (dg.totalFat / Math.max(1, dailyTargets.fatGrams)) * 100
            );
            const sugarPct = Math.round(
              (dg.totalSugar / Math.max(1, dailyTargets.sugarMaxGrams)) * 100
            );
            const saltPct = Math.round(
              (dg.totalSalt / Math.max(0.1, dailyTargets.saltMaxGrams)) * 100
            );

            const dayPercentMetrics = [
              {
                id: 'calories',
                label: 'Calories',
                percent: calPct,
                detail: `${dg.totalCalories} / ${dailyTargets.caloriesKcal} kcal`,
                textClass:
                  calPct > 105
                    ? 'text-rose-700'
                    : calPct >= 85
                      ? 'text-emerald-700'
                      : 'text-slate-900',
                barClass:
                  calPct > 105
                    ? 'bg-rose-600'
                    : calPct >= 85
                      ? 'bg-emerald-600'
                      : 'bg-sky-600',
              },
              {
                id: 'protein',
                label: 'Protein',
                percent: proPct,
                detail: `${dg.totalProtein}g / ${dailyTargets.proteinGrams}g P`,
                textClass:
                  proPct > 130
                    ? 'text-amber-700'
                    : proPct >= 90
                      ? 'text-emerald-700'
                      : 'text-slate-900',
                barClass:
                  proPct > 130
                    ? 'bg-amber-500'
                    : 'bg-emerald-600',
              },
              {
                id: 'carbs',
                label: 'Carbs',
                percent: carbPct,
                detail: `${dg.totalCarbs}g / ${dailyTargets.carbsGrams}g C`,
                textClass:
                  carbPct > 105
                    ? 'text-rose-700'
                    : carbPct >= 80
                      ? 'text-emerald-700'
                      : 'text-slate-900',
                barClass:
                  carbPct > 105
                    ? 'bg-rose-600'
                    : carbPct >= 80
                      ? 'bg-emerald-600'
                      : 'bg-sky-600',
              },
              {
                id: 'fat',
                label: 'Dietary Fat',
                percent: fatPct,
                detail: `${dg.totalFat}g / ${dailyTargets.fatGrams}g F`,
                textClass:
                  fatPct > 105
                    ? 'text-rose-700'
                    : fatPct >= 80
                      ? 'text-emerald-700'
                      : 'text-slate-900',
                barClass:
                  fatPct > 105
                    ? 'bg-rose-600'
                    : fatPct >= 80
                      ? 'bg-emerald-600'
                      : 'bg-sky-600',
              },
              {
                id: 'sugar',
                label: 'Sugar (Max)',
                percent: sugarPct,
                detail: `${dg.totalSugar}g / ≤${dailyTargets.sugarMaxGrams}g`,
                textClass:
                  sugarPct > 100
                    ? 'text-rose-700'
                    : sugarPct >= 80
                      ? 'text-amber-700'
                      : 'text-emerald-700',
                barClass:
                  sugarPct > 100
                    ? 'bg-rose-600'
                    : sugarPct >= 80
                      ? 'bg-amber-500'
                      : 'bg-emerald-600',
              },
              {
                id: 'salt',
                label: 'Salt (Max)',
                percent: saltPct,
                detail: `${dg.totalSalt}g / ≤${dailyTargets.saltMaxGrams}g`,
                textClass:
                  saltPct > 100
                    ? 'text-rose-700'
                    : saltPct >= 80
                      ? 'text-amber-700'
                      : 'text-emerald-700',
                barClass:
                  saltPct > 100
                    ? 'bg-rose-600'
                    : saltPct >= 80
                      ? 'bg-amber-500'
                      : 'bg-emerald-600',
              },
            ];

            return (
              <div key={dg.dateIso} className="space-y-2.5">
                <div className="space-y-1.5">
                  {/* Day Segment Header */}
                  <div className="px-3.5 py-2 rounded-lg bg-slate-100/80 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900">
                      <Calendar className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{dg.dayHeading}</span>
                      <span className="text-slate-400 font-normal" aria-hidden="true">·</span>
                      <span className="text-xs font-mono font-semibold text-slate-600">
                        {dg.entries.length} {dg.entries.length === 1 ? 'meal' : 'meals'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono text-slate-700 tabular-nums">
                      <span>
                        Day Total: <strong className="text-slate-900">{dg.totalCalories} kcal</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-emerald-700">{dg.totalProtein}g P</span>
                      <span aria-hidden="true">·</span>
                      <span>{dg.totalCarbs}g C</span>
                      <span aria-hidden="true">·</span>
                      <span>{dg.totalFat}g F</span>
                      <span className="hidden sm:inline" aria-hidden="true">·</span>
                      <span className="hidden sm:inline">
                        {dg.totalSugar}g Sugar / {dg.totalSalt}g Salt
                      </span>
                    </div>
                  </div>

                  {/* Percentage of Daily Intake Banner for Each Day */}
                  {dailyTargets.caloriesAssumed ? (
                    <div className="px-3.5 py-2.5 rounded-lg bg-white border border-slate-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-800">
                            % of Daily Intake Targets
                          </span>
                          <span className="text-slate-400" aria-hidden="true">·</span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            Goal: {dailyTargets.caloriesKcal} kcal · {dailyTargets.proteinGrams}g P ·{' '}
                            {dailyTargets.carbsGrams}g C · {dailyTargets.fatGrams}g F
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-slate-700 tabular-nums">
                          <span>
                            Daily Intake:{' '}
                            <strong
                              className={
                                calPct > 105
                                  ? 'text-rose-700'
                                  : calPct >= 85
                                    ? 'text-emerald-700'
                                    : 'text-slate-900'
                              }
                            >
                              {calPct}% kcal
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-emerald-700">{proPct}% P</span>
                          <span aria-hidden="true">·</span>
                          <span>{carbPct}% C</span>
                          <span aria-hidden="true">·</span>
                          <span>{fatPct}% F</span>
                          <span className="hidden sm:inline" aria-hidden="true">·</span>
                          <span className="hidden sm:inline">
                            {sugarPct}% Sugar / {saltPct}% Salt
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-0.5">
                        {dayPercentMetrics.map((metric) => (
                          <div
                            key={metric.id}
                            className="px-2.5 py-1.5 rounded-md bg-slate-50 border border-slate-100 space-y-1"
                          >
                            <div className="flex items-baseline justify-between gap-1">
                              <span className="text-[11px] font-semibold text-slate-700 truncate">
                                {metric.label}
                              </span>
                              <span
                                className={`text-xs font-mono font-extrabold tabular-nums shrink-0 ${metric.textClass}`}
                              >
                                {metric.percent}%
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${metric.barClass} ${getTargetBarWidthClass(
                                  metric.percent
                                )}`}
                              />
                            </div>
                            <div className="text-[10px] font-mono text-slate-500 tabular-nums truncate">
                              {metric.detail}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="px-3.5 py-2.5 rounded-lg bg-amber-50/80 border border-amber-200 text-xs text-amber-950 font-medium">
                      Daily Calorie, Sugar, Salt &amp; Protein Targets: Not assumed yet — complete
                      your Questionnaire or select a Workout Goal at the top of the AI Meal Scanner.
                    </div>
                  )}
                </div>

                {/* Scaled Meal Cards Grid */}
                <div className={gridClassForDensity}>
                  {dg.entries.map((entry) => renderMealEntryCard(entry))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
