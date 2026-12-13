import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { Booking, WorkoutLog } from '../types';
import { formatDateDdMmYyyy } from '../utils/dateFormat';

export interface MonthlyWorkoutContributionHeatmapD3Props {
  workoutLogs: WorkoutLog[];
  bookings?: Booking[];
  currentUserId?: string | null;
  selectedDateIso: string;
  onSelectDateIso?: (dateIso: string) => void;
}

interface DayContributionDatum {
  date: Date;
  dateIso: string;
  dayOfMonth: number;
  dayOfWeekMonZero: number; // 0 = Mon ... 6 = Sun
  workoutCount: number;
  totalSets: number;
  totalReps: number;
  totalVolumeKg: number;
  confirmedBookingsCount: number;
  exerciseNames: string[];
  isSelected: boolean;
  isToday: boolean;
}

type HeatmapMetricMode = 'frequency' | 'sets' | 'volume';

const DAY_LABELS_MON_FIRST = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function formatLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const MonthlyWorkoutContributionHeatmapD3: React.FC<
  MonthlyWorkoutContributionHeatmapD3Props
> = ({
  workoutLogs,
  bookings = [],
  currentUserId,
  selectedDateIso,
  onSelectDateIso,
}) => {
  const [displayedMonthDate, setDisplayedMonthDate] = useState<Date>(() => {
    const parsed = selectedDateIso ? new Date(`${selectedDateIso}T12:00:00`) : new Date();
    if (Number.isNaN(parsed.getTime())) {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), 1, 12, 0, 0);
    }
    return new Date(parsed.getFullYear(), parsed.getMonth(), 1, 12, 0, 0);
  });

  const [metricMode, setMetricMode] = useState<HeatmapMetricMode>('frequency');
  const [hoveredDateIso, setHoveredDateIso] = useState<string | null>(null);

  const relevantWorkoutLogs = useMemo(() => {
    if (!currentUserId) return workoutLogs;
    const mine = workoutLogs.filter((log) => log.userId === currentUserId);
    return mine.length > 0 ? mine : workoutLogs;
  }, [workoutLogs, currentUserId]);

  const relevantBookings = useMemo(() => {
    if (!currentUserId) return bookings.filter((b) => b.status === 'confirmed');
    const mine = bookings.filter(
      (b) =>
        b.status === 'confirmed' &&
        (b.userId === currentUserId || b.partnerId === currentUserId)
    );
    return mine.length > 0
      ? mine
      : bookings.filter((b) => b.status === 'confirmed');
  }, [bookings, currentUserId]);

  const {
    monthDays,
    leadingEmptySlots,
    trailingEmptySlots,
    monthLabel,
    maxMetricVal,
    monthlySummary,
  } = useMemo(() => {
    const year = displayedMonthDate.getFullYear();
    const month = displayedMonthDate.getMonth();
    const firstDayOfMonth = new Date(year, month, 1, 12, 0, 0);
    const lastDayOfMonth = new Date(year, month + 1, 0, 12, 0, 0);
    const daysInMonthCount = lastDayOfMonth.getDate();

    const firstDayMonZero = (firstDayOfMonth.getDay() + 6) % 7;
    const todayIso = formatLocalIso(new Date());

    const logsByDate = new Map<string, WorkoutLog[]>();
    for (const log of relevantWorkoutLogs) {
      if (!log.dateIso) continue;
      const list = logsByDate.get(log.dateIso) || [];
      list.push(log);
      logsByDate.set(log.dateIso, list);
    }

    const bookingsByDate = new Map<string, number>();
    for (const bk of relevantBookings) {
      const slotDateIso = bk.dateIso;
      if (!slotDateIso) continue;
      bookingsByDate.set(slotDateIso, (bookingsByDate.get(slotDateIso) || 0) + 1);
    }

    const days: DayContributionDatum[] = [];
    for (let dayNum = 1; dayNum <= daysInMonthCount; dayNum += 1) {
      const dateObj = new Date(year, month, dayNum, 12, 0, 0);
      const dateIso = formatLocalIso(dateObj);
      const dayOfWeekMonZero = (dateObj.getDay() + 6) % 7;

      const dayLogs = logsByDate.get(dateIso) || [];
      const confirmedBookingsCount = bookingsByDate.get(dateIso) || 0;

      const workoutCount = dayLogs.length + confirmedBookingsCount;
      const totalSets = dayLogs.reduce((acc, item) => acc + (Number(item.sets) || 0), 0);
      const totalReps = dayLogs.reduce(
        (acc, item) => acc + (Number(item.sets) || 0) * (Number(item.reps) || 0),
        0
      );
      const totalVolumeKg = dayLogs.reduce(
        (acc, item) => acc + (Number(item.totalVolumeKg) || 0),
        0
      );
      const uniqueExercises = Array.from(
        new Set(dayLogs.map((l) => l.exerciseName).filter(Boolean))
      );

      days.push({
        date: dateObj,
        dateIso,
        dayOfMonth: dayNum,
        dayOfWeekMonZero,
        workoutCount,
        totalSets,
        totalReps,
        totalVolumeKg,
        confirmedBookingsCount,
        exerciseNames: uniqueExercises,
        isSelected: dateIso === selectedDateIso,
        isToday: dateIso === todayIso,
      });
    }

    const totalCells = firstDayMonZero + days.length;
    const trailing = (7 - (totalCells % 7)) % 7;

    let maxVal = 1;
    for (const d of days) {
      const v =
        metricMode === 'sets'
          ? d.totalSets
          : metricMode === 'volume'
            ? d.totalVolumeKg
            : d.workoutCount;
      if (v > maxVal) maxVal = v;
    }

    const activeDaysCount = days.filter((d) => d.workoutCount > 0).length;
    const totalWorkoutsInMonth = days.reduce((acc, d) => acc + d.workoutCount, 0);
    const totalSetsInMonth = days.reduce((acc, d) => acc + d.totalSets, 0);
    const totalVolumeInMonth = days.reduce((acc, d) => acc + d.totalVolumeKg, 0);

    let longestStreak = 0;
    let currentStreak = 0;
    for (const d of days) {
      if (d.workoutCount > 0) {
        currentStreak += 1;
        if (currentStreak > longestStreak) longestStreak = currentStreak;
      } else {
        currentStreak = 0;
      }
    }

    const peakDay =
      days.reduce<DayContributionDatum | null>((best, cur) => {
        if (!best || cur.workoutCount > best.workoutCount) return cur;
        return best;
      }, null) || null;

    const formatter = new Intl.DateTimeFormat('en-GB', {
      month: 'long',
      year: 'numeric',
    });

    return {
      monthDays: days,
      leadingEmptySlots: firstDayMonZero,
      trailingEmptySlots: trailing,
      monthLabel: formatter.format(firstDayOfMonth),
      maxMetricVal: maxVal,
      monthlySummary: {
        activeDaysCount,
        daysInMonthCount,
        consistencyPct: Math.round((activeDaysCount / Math.max(1, daysInMonthCount)) * 100),
        totalWorkoutsInMonth,
        totalSetsInMonth,
        totalVolumeInMonth,
        longestStreak,
        peakDay,
      },
    };
  }, [displayedMonthDate, relevantWorkoutLogs, relevantBookings, selectedDateIso, metricMode]);

  const getMetricValue = (d: DayContributionDatum): number => {
    if (metricMode === 'sets') return d.totalSets;
    if (metricMode === 'volume') return d.totalVolumeKg;
    return d.workoutCount;
  };

  const getIntensityLevel = (d: DayContributionDatum): 0 | 1 | 2 | 3 | 4 => {
    const val = getMetricValue(d);
    if (val <= 0) return 0;
    if (metricMode === 'frequency') {
      if (val === 1) return 1;
      if (val === 2) return 2;
      if (val === 3) return 3;
      return 4;
    }
    const ratio = val / Math.max(1, maxMetricVal);
    if (ratio <= 0.25) return 1;
    if (ratio <= 0.55) return 2;
    if (ratio <= 0.85) return 3;
    return 4;
  };

  const getIntensityCellClasses = (level: 0 | 1 | 2 | 3 | 4): string => {
    switch (level) {
      case 1:
        return 'bg-amber-50 border-amber-200 text-slate-900 hover:border-amber-400';
      case 2:
        return 'bg-amber-100 border-amber-300 text-slate-900 hover:border-amber-500';
      case 3:
        return 'bg-amber-300 border-amber-500 text-slate-950 hover:border-slate-900';
      case 4:
        return 'bg-slate-900 border-slate-900 text-amber-300 hover:bg-slate-800';
      default:
        return 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-400 hover:text-slate-800';
    }
  };

  const formatCompactCellMetric = (d: DayContributionDatum): string => {
    if (metricMode === 'sets') {
      return d.totalSets > 0 ? `${d.totalSets}s` : '';
    }
    if (metricMode === 'volume') {
      if (d.totalVolumeKg <= 0) return '';
      return d.totalVolumeKg >= 1000
        ? `${(d.totalVolumeKg / 1000).toFixed(1)}k`
        : `${d.totalVolumeKg}`;
    }
    return d.workoutCount > 0 ? `${d.workoutCount}` : '';
  };

  const activeInspectedDay = useMemo(() => {
    if (hoveredDateIso) {
      const hovered = monthDays.find((d) => d.dateIso === hoveredDateIso);
      if (hovered) return hovered;
    }
    return (
      monthDays.find((d) => d.dateIso === selectedDateIso) ||
      monthDays.find((d) => d.workoutCount > 0) ||
      monthDays[0] ||
      null
    );
  }, [hoveredDateIso, monthDays, selectedDateIso]);

  const handleShiftMonth = (deltaMonths: number) => {
    setDisplayedMonthDate(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + deltaMonths, 1, 12, 0, 0)
    );
    setHoveredDateIso(null);
  };

  const handleJumpToCurrentMonth = () => {
    const now = new Date();
    setDisplayedMonthDate(new Date(now.getFullYear(), now.getMonth(), 1, 12, 0, 0));
    setHoveredDateIso(null);
  };

  return (
    <div className="border border-slate-200 rounded-2xl p-4 sm:p-5 bg-white shadow-xs space-y-4">
      {/* Compact Header Bar matching WeeklySevenDayDiaryRow */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Calendar className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Monthly Workout Consistency</span>
            </h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {monthLabel} · {monthlySummary.activeDaysCount}/{monthlySummary.daysInMonthCount}{' '}
              active days ({monthlySummary.consistencyPct}%)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Metric Segmented Switcher */}
          <div
            className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200"
            role="tablist"
            aria-label="Heatmap metric"
          >
            {(
              [
                { key: 'frequency', label: 'Sessions' },
                { key: 'sets', label: 'Sets' },
                { key: 'volume', label: 'Volume' },
              ] as Array<{ key: HeatmapMetricMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={metricMode === opt.key}
                onClick={() => setMetricMode(opt.key)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  metricMode === opt.key
                    ? 'bg-slate-900 text-amber-300 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Compact Month Navigation */}
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => handleShiftMonth(-1)}
              className="p-1.5 rounded-md hover:bg-white text-slate-700 transition-colors cursor-pointer"
              title="Previous Month"
              aria-label="Previous Month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleJumpToCurrentMonth}
              className="px-2.5 py-1 rounded-md hover:bg-white text-xs font-mono font-semibold text-slate-800 whitespace-nowrap transition-colors cursor-pointer"
              title="Jump to current month"
            >
              {monthLabel}
            </button>
            <button
              type="button"
              onClick={() => handleShiftMonth(1)}
              className="p-1.5 rounded-md hover:bg-white text-slate-700 transition-colors cursor-pointer"
              title="Next Month"
              aria-label="Next Month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Compact Two-Column Body: 7-Column Calendar Heatmap + Side Summary & Day Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Compact 7-Column Calendar Heatmap */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {DAY_LABELS_MON_FIRST.map((dayName) => (
              <div
                key={dayName}
                className="text-[11px] font-mono font-semibold text-slate-500 pb-0.5"
              >
                {dayName}
              </div>
            ))}

            {Array.from({ length: leadingEmptySlots }).map((_, idx) => (
              <div
                key={`lead-${idx}`}
                aria-hidden="true"
                className="h-10 sm:h-11 rounded-lg bg-slate-50/40 border border-dashed border-slate-200/70"
              />
            ))}

            {monthDays.map((day) => {
              const level = getIntensityLevel(day);
              const compactVal = formatCompactCellMetric(day);
              const isInspected = activeInspectedDay?.dateIso === day.dateIso;

              return (
                <button
                  key={day.dateIso}
                  type="button"
                  onMouseEnter={() => setHoveredDateIso(day.dateIso)}
                  onMouseLeave={() => setHoveredDateIso(null)}
                  onFocus={() => setHoveredDateIso(day.dateIso)}
                  onClick={() => {
                    setHoveredDateIso(day.dateIso);
                    onSelectDateIso?.(day.dateIso);
                  }}
                  aria-label={`${formatDateDdMmYyyy(day.dateIso)}: ${day.workoutCount} workouts, ${day.totalSets} sets, ${day.totalVolumeKg} kg volume`}
                  className={`relative h-10 sm:h-11 rounded-lg border px-1.5 py-1 flex flex-col items-start justify-between text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${getIntensityCellClasses(
                    level
                  )} ${
                    day.isSelected
                      ? 'ring-2 ring-slate-900 ring-offset-1'
                      : isInspected
                        ? 'ring-1 ring-amber-500'
                        : ''
                  }`}
                >
                  <div className="w-full flex items-center justify-between leading-none">
                    <span className="font-mono text-[11px] font-bold tabular-nums">
                      {String(day.dayOfMonth).padStart(2, '0')}
                    </span>
                    {day.isToday && (
                      <span
                        className={`text-[9px] font-mono font-bold ${
                          level === 4 ? 'text-amber-300' : 'text-amber-700'
                        }`}
                      >
                        Today
                      </span>
                    )}
                  </div>
                  <span
                    className={`font-mono text-[10px] leading-none tabular-nums truncate w-full ${
                      compactVal ? 'font-bold opacity-95' : 'opacity-45'
                    }`}
                  >
                    {compactVal || '—'}
                  </span>
                </button>
              );
            })}

            {Array.from({ length: trailingEmptySlots }).map((_, idx) => (
              <div
                key={`trail-${idx}`}
                aria-hidden="true"
                className="h-10 sm:h-11 rounded-lg bg-slate-50/40 border border-dashed border-slate-200/70"
              />
            ))}
          </div>

          {/* Compact Scale Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
            <div className="flex items-center gap-1.5 font-mono">
              <span>Less</span>
              <span
                className="w-3.5 h-3.5 rounded-sm bg-slate-50 border border-slate-200 inline-block"
                title="0 sessions (Rest)"
              />
              <span
                className="w-3.5 h-3.5 rounded-sm bg-amber-50 border border-amber-200 inline-block"
                title="Light activity"
              />
              <span
                className="w-3.5 h-3.5 rounded-sm bg-amber-100 border border-amber-300 inline-block"
                title="Moderate activity"
              />
              <span
                className="w-3.5 h-3.5 rounded-sm bg-amber-300 border border-amber-500 inline-block"
                title="High activity"
              />
              <span
                className="w-3.5 h-3.5 rounded-sm bg-slate-900 border border-slate-900 inline-block"
                title="Peak day"
              />
              <span>More</span>
            </div>
            <span>Select any day to sync with diary</span>
          </div>
        </div>

        {/* Right: Monthly Metrics + Selected/Hovered Day Inspector */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50/70 divide-y divide-slate-200">
          {/* 2x2 Compact KPI Grid */}
          <div className="grid grid-cols-2 divide-x divide-slate-200">
            <div className="p-3">
              <div className="text-[11px] text-slate-500 font-medium">Active Days</div>
              <div className="font-mono text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {monthlySummary.activeDaysCount}{' '}
                <span className="text-xs font-normal text-slate-500">
                  / {monthlySummary.daysInMonthCount}
                </span>
              </div>
              <div className="text-[11px] text-amber-700 font-medium tabular-nums">
                {monthlySummary.consistencyPct}% consistency
              </div>
            </div>

            <div className="p-3">
              <div className="text-[11px] text-slate-500 font-medium">Sessions Logged</div>
              <div className="font-mono text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {monthlySummary.totalWorkoutsInMonth}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                {monthlySummary.totalSetsInMonth} working sets
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-200">
            <div className="p-3">
              <div className="text-[11px] text-slate-500 font-medium">Best Streak</div>
              <div className="font-mono text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {monthlySummary.longestStreak}{' '}
                <span className="text-xs font-normal text-slate-500">
                  {monthlySummary.longestStreak === 1 ? 'day' : 'days'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">Consecutive active days</div>
            </div>

            <div className="p-3">
              <div className="text-[11px] text-slate-500 font-medium">Monthly Volume</div>
              <div className="font-mono text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {monthlySummary.totalVolumeInMonth.toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500">kg</span>
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {monthlySummary.peakDay && monthlySummary.peakDay.workoutCount > 0
                  ? `Peak: ${formatDateDdMmYyyy(monthlySummary.peakDay.dateIso)}`
                  : 'No volume logged yet'}
              </div>
            </div>
          </div>

          {/* Day Breakdown Footer */}
          {activeInspectedDay && (
            <div className="p-3.5 space-y-2 bg-white rounded-b-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900 font-mono tabular-nums">
                  {formatDateDdMmYyyy(activeInspectedDay.dateIso)}
                  {activeInspectedDay.isSelected ? ' · Selected' : ''}
                </div>
                {onSelectDateIso && activeInspectedDay.dateIso !== selectedDateIso && (
                  <button
                    type="button"
                    onClick={() => onSelectDateIso(activeInspectedDay.dateIso)}
                    className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-amber-300 text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer"
                  >
                    Sync Date
                  </button>
                )}
              </div>

              <div className="text-xs text-slate-700 font-mono tabular-nums">
                {activeInspectedDay.workoutCount === 0
                  ? 'Rest day · 0 workouts logged'
                  : `${activeInspectedDay.workoutCount} ${
                      activeInspectedDay.workoutCount === 1 ? 'session' : 'sessions'
                    } · ${activeInspectedDay.totalSets} sets · ${activeInspectedDay.totalVolumeKg.toLocaleString()} kg`}
              </div>

              {activeInspectedDay.exerciseNames.length > 0 && (
                <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                  {activeInspectedDay.exerciseNames.join(' · ')}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
