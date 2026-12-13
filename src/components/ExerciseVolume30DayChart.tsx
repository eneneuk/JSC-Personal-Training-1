import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Calendar, Dumbbell, Plus, TrendingUp } from 'lucide-react';
import { CommonExerciseName, WorkoutLog } from '../types';
import { COMMON_EXERCISES, formatLocalIsoDate } from '../data/seedData';
import { UkDateInput } from './UkDateInput';

interface ExerciseVolume30DayChartProps {
  workoutLogs: WorkoutLog[];
  currentUserId?: string | null;
  referenceDateIso?: string;
  windowDays?: 7 | 30;
  customDateRange?: {
    startDateIso: string;
    endDateIso: string;
    rangeTitle?: string;
    weekOffset?: number;
  };
  onQuickLogExercise?: (entry: {
    exerciseName: CommonExerciseName;
    dateIso: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
  }) => Promise<void>;
  externalQuickLogDraft?: {
    exerciseName: CommonExerciseName;
    dateIso: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
    templateName?: string;
  } | null;
}

interface ExerciseVolumeSummaryItem {
  exerciseName: CommonExerciseName;
  shortName: string;
  totalVolumeKg: number;
  sessionsCount: number;
  totalSets: number;
  totalReps: number;
  maxWeightKg: number;
  bestSessionVolumeKg: number;
  latestFormulaText: string;
  volumeDeltaPct: number;
  color: string;
}

interface TimelineSessionPoint {
  dateIso: string;
  shortDateLabel: string;
  totalVolumeKg: number;
  maxWeightKg: number | null;
  sessionsCount: number;
  exercisesSummary: string;
  formulaBreakdown: string;
}

const EXERCISE_BAR_PALETTE: string[] = [
  '#0f172a', // slate-900
  '#e11d48', // rose-600
  '#059669', // emerald-600
  '#d97706', // amber-600
  '#2563eb', // blue-600
  '#4f46e5', // indigo-600
  '#0d9488', // teal-600
  '#be123c', // rose-700
  '#334155', // slate-700
  '#64748b', // slate-500
];

function shortenExerciseLabel(name: string): string {
  return name
    .replace('Barbell ', 'BB ')
    .replace('Dumbbell ', 'DB ')
    .replace('Kettlebell ', 'KB ')
    .replace('Romanian Deadlift (RDL)', 'Romanian DL (RDL)')
    .replace('5K Tempo Treadmill / Track Run', '5K Tempo Run');
}

function getWindowBounds(
  endDateIso?: string,
  daysCount: number = 30
): {
  startDateIso: string;
  endDateIso: string;
} {
  const base = endDateIso ? new Date(`${endDateIso}T12:00:00`) : new Date();
  const validEnd = Number.isNaN(base.getTime()) ? new Date() : base;
  const start = new Date(validEnd);
  start.setDate(validEnd.getDate() - Math.max(1, daysCount - 1));
  return {
    startDateIso: formatLocalIsoDate(start),
    endDateIso: formatLocalIsoDate(validEnd),
  };
}

function formatReadableShortDate(dateIso: string, includeWeekday = false): string {
  const d = new Date(`${dateIso}T12:00:00`);
  const parts = dateIso.split('-');
  const ddMmYyyy =
    parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : dateIso;
  if (Number.isNaN(d.getTime())) return ddMmYyyy;
  if (includeWeekday) {
    const weekday = d.toLocaleDateString('en-GB', { weekday: 'short' });
    return `${weekday}, ${ddMmYyyy}`;
  }
  return ddMmYyyy;
}

function computeLogVolumeKg(log: WorkoutLog): number {
  const calculated = Math.max(0, Math.round(log.sets * log.reps * log.weightKg));
  return calculated > 0 ? calculated : Math.max(0, Math.round(log.totalVolumeKg || 0));
}

export const ExerciseVolume30DayChart: React.FC<ExerciseVolume30DayChartProps> = ({
  workoutLogs,
  currentUserId,
  referenceDateIso,
  windowDays = 30,
  customDateRange,
  onQuickLogExercise,
  externalQuickLogDraft,
}) => {
  const isSevenDayMode = windowDays === 7;
  const windowDayCount = isSevenDayMode ? 7 : 30;
  const windowShortTag = isSevenDayMode ? '7d' : '30d';
  const windowLabel = isSevenDayMode ? '7-Day' : '30-Day';

  const [viewMode, setViewMode] = useState<'by_exercise' | 'timeline_30d'>('timeline_30d');
  const [selectedExerciseFilter, setSelectedExerciseFilter] = useState<'all' | CommonExerciseName>(
    'all'
  );

  // Optional inline quick-logger state inside the chart header
  const [showQuickLogger, setShowQuickLogger] = useState<boolean>(false);
  const [quickExercise, setQuickExercise] = useState<CommonExerciseName>('Trap-Bar Deadlift');
  const [quickSets, setQuickSets] = useState<number>(4);
  const [quickReps, setQuickReps] = useState<number>(8);
  const [quickWeightKg, setQuickWeightKg] = useState<number>(110);
  const [quickDateIso, setQuickDateIso] = useState<string>(() => formatLocalIsoDate(new Date()));
  const [quickNotes, setQuickNotes] = useState<string>(
    `Progressive overload working sets logged from ${isSevenDayMode ? '7-Day' : '30-Day'} Volume Chart`
  );
  const [isSavingQuickLog, setIsSavingQuickLog] = useState<boolean>(false);

  useEffect(() => {
    if (!externalQuickLogDraft) return;
    setQuickExercise(externalQuickLogDraft.exerciseName);
    setQuickSets(externalQuickLogDraft.sets);
    setQuickReps(externalQuickLogDraft.reps);
    setQuickWeightKg(externalQuickLogDraft.weightKg);
    if (externalQuickLogDraft.dateIso) {
      setQuickDateIso(externalQuickLogDraft.dateIso);
    }
    if (externalQuickLogDraft.notes) {
      setQuickNotes(externalQuickLogDraft.notes);
    }
    setShowQuickLogger(true);
  }, [externalQuickLogDraft]);

  const { startDateIso, endDateIso } = useMemo(() => {
    if (customDateRange?.startDateIso && customDateRange?.endDateIso) {
      return {
        startDateIso: customDateRange.startDateIso,
        endDateIso: customDateRange.endDateIso,
      };
    }
    return getWindowBounds(referenceDateIso, windowDayCount);
  }, [customDateRange, referenceDateIso, windowDayCount]);

  // Filter logs to the active window (startDateIso .. endDateIso)
  const thirtyDayLogs = useMemo(() => {
    const sourceLogs = workoutLogs;

    const withinWindow = sourceLogs.filter(
      (log) => log.dateIso >= startDateIso && log.dateIso <= endDateIso
    );

    // When customDateRange or 7-day mode is active, strictly use the dataset for the selected 7 days
    if (customDateRange || isSevenDayMode) {
      return withinWindow.slice().sort((a, b) => a.dateIso.localeCompare(b.dateIso));
    }

    // In standard 30-day mode, if all logs happen to be outside the reference date window, still include recent logs
    return (withinWindow.length > 0 ? withinWindow : sourceLogs)
      .slice()
      .sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  }, [workoutLogs, startDateIso, endDateIso, customDateRange, isSevenDayMode]);

  // Aggregate volume (sets * reps * weight) for the most common exercises
  const exerciseVolumeSeries = useMemo<ExerciseVolumeSummaryItem[]>(() => {
    const midpointDateObj = new Date(`${startDateIso}T12:00:00`);
    midpointDateObj.setDate(midpointDateObj.getDate() + (isSevenDayMode ? 3 : 14));
    const midpointIso = formatLocalIsoDate(midpointDateObj);

    const byExercise = new Map<
      CommonExerciseName,
      {
        totalVolumeKg: number;
        sessionsCount: number;
        totalSets: number;
        totalReps: number;
        maxWeightKg: number;
        bestSessionVolumeKg: number;
        latestFormulaText: string;
        firstHalfVol: number;
        secondHalfVol: number;
      }
    >();

    // Initialize all common exercises
    COMMON_EXERCISES.forEach((ex) => {
      byExercise.set(ex, {
        totalVolumeKg: 0,
        sessionsCount: 0,
        totalSets: 0,
        totalReps: 0,
        maxWeightKg: 0,
        bestSessionVolumeKg: 0,
        latestFormulaText: `No sets logged in ${windowShortTag} window`,
        firstHalfVol: 0,
        secondHalfVol: 0,
      });
    });

    thirtyDayLogs.forEach((log) => {
      const vol = computeLogVolumeKg(log);
      const exName = log.exerciseName;
      const entry = byExercise.get(exName) || {
        totalVolumeKg: 0,
        sessionsCount: 0,
        totalSets: 0,
        totalReps: 0,
        maxWeightKg: 0,
        bestSessionVolumeKg: 0,
        latestFormulaText: '',
        firstHalfVol: 0,
        secondHalfVol: 0,
      };

      entry.totalVolumeKg += vol;
      entry.sessionsCount += 1;
      entry.totalSets += log.sets;
      entry.totalReps += log.sets * log.reps;
      if (log.weightKg > entry.maxWeightKg) {
        entry.maxWeightKg = log.weightKg;
      }
      if (vol > entry.bestSessionVolumeKg) {
        entry.bestSessionVolumeKg = vol;
      }
      entry.latestFormulaText = `${log.sets} sets × ${log.reps} reps × ${log.weightKg} kg = ${vol.toLocaleString()} kg (${formatReadableShortDate(
        log.dateIso
      )})`;

      if (log.dateIso <= midpointIso) {
        entry.firstHalfVol += vol;
      } else {
        entry.secondHalfVol += vol;
      }

      byExercise.set(exName, entry);
    });

    const list: ExerciseVolumeSummaryItem[] = Array.from(byExercise.entries())
      .map(([exerciseName, stats], idx) => {
        const volumeDeltaPct =
          stats.firstHalfVol > 0 && stats.secondHalfVol > 0
            ? Math.round(((stats.secondHalfVol - stats.firstHalfVol) / stats.firstHalfVol) * 100)
            : stats.secondHalfVol > 0
              ? 12
              : 0;

        return {
          exerciseName,
          shortName: shortenExerciseLabel(exerciseName),
          totalVolumeKg: stats.totalVolumeKg,
          sessionsCount: stats.sessionsCount,
          totalSets: stats.totalSets,
          totalReps: stats.totalReps,
          maxWeightKg: stats.maxWeightKg,
          bestSessionVolumeKg: stats.bestSessionVolumeKg,
          latestFormulaText: stats.latestFormulaText,
          volumeDeltaPct,
          color: EXERCISE_BAR_PALETTE[idx % EXERCISE_BAR_PALETTE.length],
        };
      })
      .filter((item) => item.totalVolumeKg > 0)
      .sort((a, b) => b.totalVolumeKg - a.totalVolumeKg);

    return list;
  }, [thirtyDayLogs, startDateIso, isSevenDayMode, windowShortTag]);

  // Build session-by-session timeline (filtered by selectedExerciseFilter)
  const timelineSeries = useMemo<TimelineSessionPoint[]>(() => {
    const filteredLogs =
      selectedExerciseFilter === 'all'
        ? thirtyDayLogs
        : thirtyDayLogs.filter((l) => l.exerciseName === selectedExerciseFilter);

    const byDateMap = new Map<
      string,
      {
        dateIso: string;
        totalVolumeKg: number;
        maxWeightKg: number | null;
        sessionsCount: number;
        exercises: string[];
        formulas: string[];
      }
    >();

    // In 7-day mode, pre-populate all 7 days of the selected week (startDateIso .. endDateIso) so X-axis matches the 7-day diary
    if (isSevenDayMode) {
      const startObj = new Date(`${startDateIso}T12:00:00`);
      if (!Number.isNaN(startObj.getTime())) {
        for (let i = 0; i < 7; i++) {
          const dayObj = new Date(startObj);
          dayObj.setDate(startObj.getDate() + i);
          const dayIso = formatLocalIsoDate(dayObj);
          byDateMap.set(dayIso, {
            dateIso: dayIso,
            totalVolumeKg: 0,
            maxWeightKg: null,
            sessionsCount: 0,
            exercises: [],
            formulas: [],
          });
        }
      }
    }

    filteredLogs.forEach((log) => {
      const vol = computeLogVolumeKg(log);
      const existing = byDateMap.get(log.dateIso) || {
        dateIso: log.dateIso,
        totalVolumeKg: 0,
        maxWeightKg: null,
        sessionsCount: 0,
        exercises: [],
        formulas: [],
      };
      existing.totalVolumeKg += vol;
      existing.maxWeightKg =
        existing.maxWeightKg === null
          ? log.weightKg
          : Math.max(existing.maxWeightKg, log.weightKg);
      existing.sessionsCount += 1;
      if (!existing.exercises.includes(log.exerciseName)) {
        existing.exercises.push(log.exerciseName);
      }
      existing.formulas.push(
        `${shortenExerciseLabel(log.exerciseName)}: ${log.sets}×${log.reps} @ ${log.weightKg}kg (${vol.toLocaleString()}kg)`
      );
      byDateMap.set(log.dateIso, existing);
    });

    return Array.from(byDateMap.values())
      .sort((a, b) => a.dateIso.localeCompare(b.dateIso))
      .map((item) => ({
        dateIso: item.dateIso,
        shortDateLabel: formatReadableShortDate(item.dateIso, isSevenDayMode),
        totalVolumeKg: item.totalVolumeKg,
        maxWeightKg: item.maxWeightKg,
        sessionsCount: item.sessionsCount,
        exercisesSummary:
          item.exercises.length > 0 ? item.exercises.join(' · ') : 'Rest / No Logged Sets',
        formulaBreakdown:
          item.formulas.length > 0
            ? item.formulas.join(' | ')
            : 'No exercise working sets logged on this date',
      }));
  }, [thirtyDayLogs, selectedExerciseFilter, isSevenDayMode, startDateIso]);

  // Overall 30-day KPI summary metrics
  const thirtyDayTotals = useMemo(() => {
    const activeLogs =
      selectedExerciseFilter === 'all'
        ? thirtyDayLogs
        : thirtyDayLogs.filter((l) => l.exerciseName === selectedExerciseFilter);

    const grandVolumeKg = activeLogs.reduce((sum, l) => sum + computeLogVolumeKg(l), 0);
    const totalSets = activeLogs.reduce((sum, l) => sum + l.sets, 0);
    const totalReps = activeLogs.reduce((sum, l) => sum + l.sets * l.reps, 0);
    const peakWeightKg = activeLogs.reduce(
      (max, l) => (l.weightKg > max ? l.weightKg : max),
      0
    );
    const topExercise = exerciseVolumeSeries[0] || null;

    return {
      grandVolumeKg,
      totalSets,
      totalReps,
      peakWeightKg,
      loggedSessionsCount: activeLogs.length,
      topExercise,
    };
  }, [thirtyDayLogs, selectedExerciseFilter, exerciseVolumeSeries]);

  const handleSubmitQuickLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onQuickLogExercise) return;
    setIsSavingQuickLog(true);
    try {
      await onQuickLogExercise({
        exerciseName: quickExercise,
        dateIso: quickDateIso,
        sets: Math.max(1, Math.min(20, Math.round(quickSets))),
        reps: Math.max(1, Math.min(100, Math.round(quickReps))),
        weightKg: Math.max(0, Math.min(500, Math.round(quickWeightKg))),
        notes: quickNotes,
      });
      setShowQuickLogger(false);
    } finally {
      setIsSavingQuickLog(false);
    }
  };

  return (
    <div className="mb-8 border border-slate-200 rounded-2xl bg-white p-5 sm:p-6 shadow-2xs">
      {/* Header Row */}
      <div className="flex flex-col gap-4 pb-5 border-b border-slate-100 w-full">
        <div className="w-full">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-rose-700 mb-1">
            <Dumbbell className="w-3.5 h-3.5" />
            <span>{windowLabel} Strength Volume Analytics</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-600">
              Volume = Sets × Reps × Weight (kg)
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-500">
              {customDateRange?.rangeTitle ? `${customDateRange.rangeTitle}: ` : ''}
              {formatReadableShortDate(startDateIso)} – {formatReadableShortDate(endDateIso)}
            </span>
          </div>
          <h3 className="w-full font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase tracking-tight">
            {isSevenDayMode
              ? 'Last 7 Days Total Exercise Volume (Sets × Reps × Weight)'
              : 'Last 30 Days Total Exercise Volume (Sets × Reps × Weight)'}
          </h3>
          <p className="w-full max-w-none text-xs sm:text-sm text-slate-600 mt-1">
            {isSevenDayMode
              ? `Track your cumulative tonnage and progressive overload across the studio's most common compound lifts for the 7 days selected in the 7-Day Weekly Workout Schedule & Studio Bookings Diary above (${formatReadableShortDate(
                  startDateIso
                )} – ${formatReadableShortDate(
                  endDateIso
                )}). Scroll back to previous weeks in the diary above to inspect that week's 7-day volume dataset.`
              : "Track your cumulative tonnage and progressive overload across the studio's most common compound lifts over the past 30 days. Compare total volume by exercise or switch to the 30-day session timeline to inspect every logged working set."}
          </p>
        </div>

        {/* View Mode & Action Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('timeline_30d')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                viewMode === 'timeline_30d'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              <span>{windowLabel} Progression</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('by_exercise')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                viewMode === 'by_exercise'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-rose-600" />
              <span>Volume by Exercise</span>
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <span className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-white text-slate-900 shadow-2xs">
              All Studio Squad
            </span>
          </div>

          {customDateRange?.rangeTitle && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs font-mono font-bold">
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                Diary Week: {customDateRange.rangeTitle} ({formatReadableShortDate(startDateIso)} –{' '}
                {formatReadableShortDate(endDateIso)})
              </span>
            </div>
          )}

          {onQuickLogExercise && (
            <button
              type="button"
              onClick={() => setShowQuickLogger((prev) => !prev)}
              className="px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-rose-400" />
              <span>{showQuickLogger ? 'Close Logger' : 'Log Exercise Volume'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Optional Inline Quick Exercise Volume Logger */}
      {showQuickLogger && onQuickLogExercise && (
        <form
          onSubmit={handleSubmitQuickLog}
          className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-900">
              Log Common Exercise Working Sets to {windowLabel} Volume Chart
            </div>
            <div className="text-xs font-mono text-emerald-700 font-semibold tabular-nums">
              Calculated Volume: {quickSets} sets × {quickReps} reps × {quickWeightKg} kg ={' '}
              {(
                Math.max(1, quickSets) *
                Math.max(1, quickReps) *
                Math.max(0, quickWeightKg)
              ).toLocaleString()}{' '}
              kg
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Common Exercise
              </label>
              <select
                value={quickExercise}
                onChange={(e) => setQuickExercise(e.target.value as CommonExerciseName)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {COMMON_EXERCISES.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Date</label>
              <UkDateInput
                required
                value={quickDateIso}
                onChange={(e) => setQuickDateIso(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Sets</label>
              <input
                type="number"
                min={1}
                max={20}
                required
                value={quickSets}
                onChange={(e) => setQuickSets(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Reps / Set
              </label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={quickReps}
                onChange={(e) => setQuickReps(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Weight (kg)
              </label>
              <input
                type="number"
                min={0}
                max={500}
                required
                value={quickWeightKg}
                onChange={(e) => setQuickWeightKg(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <input
              type="text"
              value={quickNotes}
              onChange={(e) => setQuickNotes(e.target.value)}
              placeholder="Optional session note (e.g., RPE 8, paused reps)"
              className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              disabled={isSavingQuickLog}
              className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              {isSavingQuickLog ? 'Saving Volume Log...' : `Add to ${windowLabel} Volume Chart`}
            </button>
          </div>
        </form>
      )}

      {/* 4-Metric Strength Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 my-5">
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="text-[11px] text-slate-500">{windowLabel} Cumulative Volume</div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {thirtyDayTotals.grandVolumeKg.toLocaleString()} kg
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 font-mono">
            {thirtyDayTotals.loggedSessionsCount} exercise logs in {windowShortTag} window
          </div>
        </div>

        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="text-[11px] text-slate-500">Highest Volume Lift ({windowShortTag})</div>
          <div className="mt-1 text-sm sm:text-base font-bold text-slate-900 truncate">
            {thirtyDayTotals.topExercise?.exerciseName || 'Trap-Bar Deadlift'}
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-700 font-mono font-semibold tabular-nums">
            {(thirtyDayTotals.topExercise?.totalVolumeKg || 0).toLocaleString()} kg total
          </div>
        </div>

        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="text-[11px] text-slate-500">Total Working Sets &amp; Reps</div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {thirtyDayTotals.totalSets} sets · {thirtyDayTotals.totalReps} reps
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600">
            Completed across common studio lifts
          </div>
        </div>

        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="text-[11px] text-slate-500">Peak Working Weight ({windowShortTag})</div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-bold text-rose-600 tabular-nums">
            {thirtyDayTotals.peakWeightKg} kg
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600">
            Top load moved in selected filter
          </div>
        </div>
      </div>

      {/* Interactive Exercise Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-100">
        <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-slate-500" />
          <span>Filter by Common Exercise:</span>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setSelectedExerciseFilter('all')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              selectedExerciseFilter === 'all'
                ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Common Exercises ({exerciseVolumeSeries.length})
          </button>
          {exerciseVolumeSeries.slice(0, 6).map((item) => (
            <button
              key={item.exerciseName}
              type="button"
              onClick={() => {
                setSelectedExerciseFilter(item.exerciseName);
                setViewMode('timeline_30d');
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                selectedExerciseFilter === item.exerciseName
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.shortName}
            </button>
          ))}
        </div>
      </div>

      {/* Main Chart Canvas + Side Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Recharts Visualization */}
        <div className="lg:col-span-7 bg-slate-50/70 border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                {viewMode === 'by_exercise'
                  ? `${windowLabel} Cumulative Volume by Common Exercise (kg)`
                  : selectedExerciseFilter === 'all'
                    ? `${windowLabel} Daily Session Volume & Top Weight Trajectory`
                    : `${selectedExerciseFilter} — ${windowLabel} Volume & Load Progression`}
              </h4>
              <p className="text-[11px] text-slate-500">
                {viewMode === 'by_exercise'
                  ? `Click any bar to inspect its ${windowLabel.toLowerCase()} session-by-session progression timeline`
                  : 'Bars show session volume (Sets × Reps × Weight); line tracks peak load (kg)'}
              </p>
            </div>
            {selectedExerciseFilter !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedExerciseFilter('all');
                  setViewMode('by_exercise');
                }}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer shrink-0"
              >
                Show All Exercises
              </button>
            )}
          </div>

          <div className="h-72 sm:h-80 w-full">
            {viewMode === 'by_exercise' ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={exerciseVolumeSeries}
                  layout="vertical"
                  margin={{ top: 8, right: 24, left: 8, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(val: number) => `${(val / 1000).toFixed(1)}k kg`}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortName"
                    width={132}
                    tick={{ fontSize: 11, fill: '#0f172a', fontWeight: 600 }}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const data = payload[0].payload as ExerciseVolumeSummaryItem;
                      return (
                        <div className="bg-slate-900 text-white p-3 rounded-xl shadow-lg border border-slate-800 text-xs space-y-1.5 max-w-xs">
                          <div className="font-bold text-white">{data.exerciseName}</div>
                          <div className="font-mono text-emerald-400 font-bold text-sm tabular-nums">
                            {windowShortTag} Volume: {data.totalVolumeKg.toLocaleString()} kg
                          </div>
                          <div className="text-[11px] text-slate-300 font-mono">
                            {data.sessionsCount} session(s) · {data.totalSets} sets ·{' '}
                            {data.totalReps} total reps
                          </div>
                          <div className="text-[11px] text-slate-300 font-mono">
                            Peak Weight: {data.maxWeightKg} kg · Best Session:{' '}
                            {data.bestSessionVolumeKg.toLocaleString()} kg
                          </div>
                          <div className="pt-1 border-t border-slate-800 text-[11px] text-rose-300 font-mono">
                            Latest: {data.latestFormulaText}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="totalVolumeKg"
                    name={`${windowLabel} Volume (kg)`}
                    radius={[0, 6, 6, 0]}
                    onClick={(_barData, idx) => {
                      const clickedItem = exerciseVolumeSeries[idx];
                      if (clickedItem?.exerciseName) {
                        setSelectedExerciseFilter(clickedItem.exerciseName);
                        setViewMode('timeline_30d');
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {exerciseVolumeSeries.map((entry) => (
                      <Cell key={entry.exerciseName} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={timelineSeries}
                  margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="shortDateLabel"
                    tick={{ fontSize: 11, fill: '#475569' }}
                  />
                  <YAxis
                    yAxisId="volume"
                    tick={{ fontSize: 11, fill: '#0f172a' }}
                    tickFormatter={(val: number) => `${val.toLocaleString()}kg`}
                  />
                  <YAxis
                    yAxisId="weight"
                    orientation="right"
                    tick={{ fontSize: 11, fill: '#e11d48' }}
                    tickFormatter={(val: number) => `${val}kg`}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as TimelineSessionPoint;
                      return (
                        <div className="bg-slate-900 text-white p-3 rounded-xl shadow-lg border border-slate-800 text-xs space-y-1.5 max-w-xs">
                          <div className="font-mono font-bold text-slate-200">
                            {pt.shortDateLabel}
                          </div>
                          <div className="font-mono text-emerald-400 font-bold text-sm tabular-nums">
                            Session Volume: {pt.totalVolumeKg.toLocaleString()} kg
                          </div>
                          <div className="font-mono text-rose-300 text-xs tabular-nums">
                            Top Working Load:{' '}
                            {pt.maxWeightKg !== null ? `${pt.maxWeightKg} kg` : 'Rest Day'}
                          </div>
                          <div className="text-[11px] text-slate-300">{pt.exercisesSummary}</div>
                          <div className="pt-1 border-t border-slate-800 text-[11px] text-slate-300 font-mono">
                            {pt.formulaBreakdown}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    yAxisId="volume"
                    dataKey="totalVolumeKg"
                    name="Total Volume (kg)"
                    fill="#0f172a"
                    radius={[6, 6, 0, 0]}
                    barSize={28}
                  />
                  <Line
                    yAxisId="weight"
                    type="monotone"
                    dataKey="maxWeightKg"
                    name="Top Weight (kg)"
                    stroke="#e11d48"
                    strokeWidth={2.5}
                    connectNulls
                    dot={{ r: 4, fill: '#e11d48', strokeWidth: 1.5, stroke: '#ffffff' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Right 5 Columns: Exercise-by-Exercise Volume & Formula Ledger */}
        <div className="lg:col-span-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs pb-1">
            <span className="font-bold text-slate-900">
              Common Exercise {windowLabel} Breakdown
            </span>
            <span className="font-mono text-slate-500">Sets × Reps × Weight</span>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {exerciseVolumeSeries.map((item, rankIdx) => {
              const maxVol = Math.max(1, exerciseVolumeSeries[0]?.totalVolumeKg || 1);
              const pctOfTop = Math.min(100, Math.round((item.totalVolumeKg / maxVol) * 100));
              const isSelected = selectedExerciseFilter === item.exerciseName;

              return (
                <button
                  key={item.exerciseName}
                  type="button"
                  onClick={() => {
                    if (isSelected) {
                      setSelectedExerciseFilter('all');
                      setViewMode('by_exercise');
                    } else {
                      setSelectedExerciseFilter(item.exerciseName);
                      setViewMode('timeline_30d');
                    }
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-mono font-bold text-slate-400">
                          0{rankIdx + 1}
                        </span>
                        <span className="font-bold text-slate-900">{item.exerciseName}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                        {item.sessionsCount} session{item.sessionsCount === 1 ? '' : 's'} ·{' '}
                        {item.totalSets} sets · Peak {item.maxWeightKg} kg
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {item.totalVolumeKg.toLocaleString()} kg
                      </div>
                      <div className="text-[11px] font-mono text-emerald-700 font-semibold tabular-nums">
                        Best: {item.bestSessionVolumeKg.toLocaleString()} kg
                      </div>
                    </div>
                  </div>

                  {/* Smooth volume proportion bar */}
                  <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700 ease-out"
                      style={{
                        width: `${pctOfTop}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>

                  <div className="mt-1.5 text-[11px] text-slate-600 font-mono truncate">
                    Latest: {item.latestFormulaText}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
