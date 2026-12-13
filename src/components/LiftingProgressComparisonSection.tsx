import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Calendar,
  Dumbbell,
  Flame,
  Layers,
  Minus,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CommonExerciseName, WorkoutLog } from '../types';
import { formatLocalIsoDate } from '../data/seedData';

export type LiftingComparisonGranularity = 'session' | 'day' | 'week';

interface LiftingProgressComparisonSectionProps {
  workoutLogs: WorkoutLog[];
  currentUserId?: string;
  selectedDateIso?: string;
  onSelectDateIso?: (dateIso: string) => void;
}

interface ComparisonPoint {
  id: string;
  label: string;
  fullLabel: string;
  dateIso: string;
  totalVolumeKg: number;
  previousVolumeKg: number;
  allTimeRecordBeforeOrAtKg: number;
  peakWeightKg: number;
  previousPeakWeightKg: number;
  totalSets: number;
  totalReps: number;
  exercisesCount: number;
  volumeDeltaKg: number;
  volumeDeltaPct: number;
  weightDeltaKg: number;
  isNewVolumeRecord: boolean;
  isNewWeightRecord: boolean;
  summaryText: string;
}

interface ExerciseRecordComparisonRow {
  exerciseName: string;
  sessionsCount: number;
  latestDateIso: string;
  latestSets: number;
  latestReps: number;
  latestWeightKg: number;
  latestVolumeKg: number;
  prevDateIso: string | null;
  prevSets: number | null;
  prevReps: number | null;
  prevWeightKg: number | null;
  prevVolumeKg: number | null;
  allTimeMaxWeightKg: number;
  allTimeMaxVolumeKg: number;
  allTimeBestDateIso: string;
  weightDiffVsPrevKg: number;
  volumeDiffVsPrevKg: number;
  volumeDiffVsPrevPct: number;
  isAtAllTimeWeightPb: boolean;
  isAtAllTimeVolumePb: boolean;
}

function getMondayOfIsoDate(dateIso: string): string {
  const parsed = new Date(`${dateIso}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  const day = parsed.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  parsed.setDate(parsed.getDate() + diffToMonday);
  return formatLocalIsoDate(parsed);
}

function formatShortDate(dateIso: string): string {
  const parts = dateIso.split('-');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  const parsed = new Date(`${dateIso}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  return `${String(parsed.getDate()).padStart(2, '0')}-${String(
    parsed.getMonth() + 1
  ).padStart(2, '0')}-${parsed.getFullYear()}`;
}

function formatWeekRangeLabel(mondayIso: string): { short: string; full: string } {
  const start = new Date(`${mondayIso}T12:00:00`);
  if (Number.isNaN(start.getTime())) {
    return { short: formatShortDate(mondayIso), full: formatShortDate(mondayIso) };
  }
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const sShort = `${String(start.getDate()).padStart(2, '0')}/${String(
    start.getMonth() + 1
  ).padStart(2, '0')}/${start.getFullYear()}`;
  const eShort = `${String(end.getDate()).padStart(2, '0')}/${String(
    end.getMonth() + 1
  ).padStart(2, '0')}/${end.getFullYear()}`;
  return {
    short: `W/C ${sShort}`,
    full: `${sShort} – ${eShort}`,
  };
}

export const LiftingProgressComparisonSection: React.FC<
  LiftingProgressComparisonSectionProps
> = ({ workoutLogs, currentUserId, onSelectDateIso }) => {
  const [granularity, setGranularity] = useState<LiftingComparisonGranularity>('session');
  const [selectedExerciseFilter, setSelectedExerciseFilter] = useState<string>('ALL');

  // Prefer the current user's logs when available, otherwise use all available workout logs
  const activeLogs = useMemo(() => {
    if (currentUserId) {
      const mine = workoutLogs.filter((w) => w.userId === currentUserId);
      if (mine.length >= 3) return mine;
    }
    return workoutLogs;
  }, [workoutLogs, currentUserId]);

  // Distinct exercises present in the logs for the filter dropdown
  const availableExercises = useMemo(() => {
    const set = new Set<string>();
    activeLogs.forEach((w) => {
      if (w.exerciseName) set.add(w.exerciseName);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeLogs]);

  // Filtered logs based on exercise selector
  const filteredLogs = useMemo(() => {
    if (selectedExerciseFilter === 'ALL') return activeLogs;
    return activeLogs.filter((w) => w.exerciseName === selectedExerciseFilter);
  }, [activeLogs, selectedExerciseFilter]);

  // Build Per-Session, Per-Day, and Per-Week comparison series
  const comparisonData = useMemo(() => {
    // Sort chronological ascending (oldest -> newest) so we can compute running previous records & PBs
    const sortedAsc = [...filteredLogs].sort((a, b) => {
      const dateCmp = a.dateIso.localeCompare(b.dateIso);
      if (dateCmp !== 0) return dateCmp;
      return a.id.localeCompare(b.id);
    });

    // 1. PER SESSION SERIES
    // When "ALL" exercises is selected, group entries logged on the same date + workout session,
    // or treat each distinct exercise session entry in chronological order.
    const sessionPoints: ComparisonPoint[] = [];
    let runningBestSessionVol = 0;
    let runningBestSessionWeight = 0;

    sortedAsc.forEach((log, idx) => {
      const vol = Math.round(
        Number(log.totalVolumeKg) ||
          (Number(log.sets) || 0) * (Number(log.reps) || 0) * (Number(log.weightKg) || 0)
      );
      const weight = Number(log.weightKg) || 0;
      const sets = Number(log.sets) || 0;
      const reps = Number(log.reps) || 0;

      // Compare with the previous session (if filtering by ALL, compare with previous entry of the SAME exercise if available, or immediately prior session)
      const prevSameExercise =
        idx > 0
          ? [...sortedAsc.slice(0, idx)]
              .reverse()
              .find((prev) => prev.exerciseName === log.exerciseName) || sortedAsc[idx - 1]
          : null;

      const prevVol = prevSameExercise
        ? Math.round(
            Number(prevSameExercise.totalVolumeKg) ||
              (Number(prevSameExercise.sets) || 0) *
                (Number(prevSameExercise.reps) || 0) *
                (Number(prevSameExercise.weightKg) || 0)
          )
        : vol;
      const prevWeight = prevSameExercise ? Number(prevSameExercise.weightKg) || 0 : weight;

      const isNewVolPb = vol > runningBestSessionVol && runningBestSessionVol > 0;
      const isNewWeightPb = weight > runningBestSessionWeight && runningBestSessionWeight > 0;

      runningBestSessionVol = Math.max(runningBestSessionVol, vol);
      runningBestSessionWeight = Math.max(runningBestSessionWeight, weight);

      const volDelta = idx === 0 ? 0 : vol - prevVol;
      const volDeltaPct =
        idx === 0 || prevVol <= 0 ? 0 : Number(((volDelta / prevVol) * 100).toFixed(1));
      const weightDelta = idx === 0 ? 0 : Number((weight - prevWeight).toFixed(1));

      const shortEx = log.exerciseName.split(' ').slice(0, 2).join(' ');
      sessionPoints.push({
        id: log.id,
        label: `${formatShortDate(log.dateIso)} · ${shortEx}`,
        fullLabel: `${formatShortDate(log.dateIso)} — ${log.exerciseName}`,
        dateIso: log.dateIso,
        totalVolumeKg: vol,
        previousVolumeKg: prevVol,
        allTimeRecordBeforeOrAtKg: runningBestSessionVol,
        peakWeightKg: weight,
        previousPeakWeightKg: prevWeight,
        totalSets: sets,
        totalReps: sets * reps,
        exercisesCount: 1,
        volumeDeltaKg: volDelta,
        volumeDeltaPct: volDeltaPct,
        weightDeltaKg: weightDelta,
        isNewVolumeRecord: isNewVolPb,
        isNewWeightRecord: isNewWeightPb,
        summaryText: `${sets} sets × ${reps} reps @ ${weight}kg`,
      });
    });

    // 2. PER DAY SERIES
    const byDayMap = new Map<
      string,
      {
        dateIso: string;
        totalVolumeKg: number;
        peakWeightKg: number;
        totalSets: number;
        totalReps: number;
        exercisesCount: number;
        exerciseNames: string[];
      }
    >();

    sortedAsc.forEach((log) => {
      const vol = Math.round(
        Number(log.totalVolumeKg) ||
          (Number(log.sets) || 0) * (Number(log.reps) || 0) * (Number(log.weightKg) || 0)
      );
      const weight = Number(log.weightKg) || 0;
      const sets = Number(log.sets) || 0;
      const reps = Number(log.reps) || 0;

      const cur = byDayMap.get(log.dateIso) || {
        dateIso: log.dateIso,
        totalVolumeKg: 0,
        peakWeightKg: 0,
        totalSets: 0,
        totalReps: 0,
        exercisesCount: 0,
        exerciseNames: [],
      };
      cur.totalVolumeKg += vol;
      cur.peakWeightKg = Math.max(cur.peakWeightKg, weight);
      cur.totalSets += sets;
      cur.totalReps += sets * reps;
      cur.exercisesCount += 1;
      if (!cur.exerciseNames.includes(log.exerciseName)) {
        cur.exerciseNames.push(log.exerciseName);
      }
      byDayMap.set(log.dateIso, cur);
    });

    const dayPoints: ComparisonPoint[] = [];
    let runningBestDayVol = 0;
    let runningBestDayWeight = 0;

    Array.from(byDayMap.values())
      .sort((a, b) => a.dateIso.localeCompare(b.dateIso))
      .forEach((dayItem, idx, arr) => {
        const prevDay = idx > 0 ? arr[idx - 1] : null;
        const prevVol = prevDay ? prevDay.totalVolumeKg : dayItem.totalVolumeKg;
        const prevWeight = prevDay ? prevDay.peakWeightKg : dayItem.peakWeightKg;

        const isNewVolPb =
          dayItem.totalVolumeKg > runningBestDayVol && runningBestDayVol > 0;
        const isNewWeightPb =
          dayItem.peakWeightKg > runningBestDayWeight && runningBestDayWeight > 0;

        runningBestDayVol = Math.max(runningBestDayVol, dayItem.totalVolumeKg);
        runningBestDayWeight = Math.max(runningBestDayWeight, dayItem.peakWeightKg);

        const volDelta = prevDay ? dayItem.totalVolumeKg - prevVol : 0;
        const volDeltaPct =
          !prevDay || prevVol <= 0 ? 0 : Number(((volDelta / prevVol) * 100).toFixed(1));
        const weightDelta = prevDay
          ? Number((dayItem.peakWeightKg - prevWeight).toFixed(1))
          : 0;

        dayPoints.push({
          id: `day_${dayItem.dateIso}`,
          label: formatShortDate(dayItem.dateIso),
          fullLabel: `${formatShortDate(dayItem.dateIso)} · ${dayItem.exercisesCount} exercise(s)`,
          dateIso: dayItem.dateIso,
          totalVolumeKg: dayItem.totalVolumeKg,
          previousVolumeKg: prevVol,
          allTimeRecordBeforeOrAtKg: runningBestDayVol,
          peakWeightKg: dayItem.peakWeightKg,
          previousPeakWeightKg: prevWeight,
          totalSets: dayItem.totalSets,
          totalReps: dayItem.totalReps,
          exercisesCount: dayItem.exercisesCount,
          volumeDeltaKg: volDelta,
          volumeDeltaPct: volDeltaPct,
          weightDeltaKg: weightDelta,
          isNewVolumeRecord: isNewVolPb,
          isNewWeightRecord: isNewWeightPb,
          summaryText: dayItem.exerciseNames.slice(0, 2).join(', '),
        });
      });

    // 3. PER WEEK SERIES
    const byWeekMap = new Map<
      string,
      {
        mondayIso: string;
        totalVolumeKg: number;
        peakWeightKg: number;
        totalSets: number;
        totalReps: number;
        exercisesCount: number;
        trainingDaysSet: Set<string>;
      }
    >();

    sortedAsc.forEach((log) => {
      const mondayIso = getMondayOfIsoDate(log.dateIso);
      const vol = Math.round(
        Number(log.totalVolumeKg) ||
          (Number(log.sets) || 0) * (Number(log.reps) || 0) * (Number(log.weightKg) || 0)
      );
      const weight = Number(log.weightKg) || 0;
      const sets = Number(log.sets) || 0;
      const reps = Number(log.reps) || 0;

      const cur = byWeekMap.get(mondayIso) || {
        mondayIso,
        totalVolumeKg: 0,
        peakWeightKg: 0,
        totalSets: 0,
        totalReps: 0,
        exercisesCount: 0,
        trainingDaysSet: new Set<string>(),
      };
      cur.totalVolumeKg += vol;
      cur.peakWeightKg = Math.max(cur.peakWeightKg, weight);
      cur.totalSets += sets;
      cur.totalReps += sets * reps;
      cur.exercisesCount += 1;
      cur.trainingDaysSet.add(log.dateIso);
      byWeekMap.set(mondayIso, cur);
    });

    const weekPoints: ComparisonPoint[] = [];
    let runningBestWeekVol = 0;
    let runningBestWeekWeight = 0;

    Array.from(byWeekMap.values())
      .sort((a, b) => a.mondayIso.localeCompare(b.mondayIso))
      .forEach((wk, idx, arr) => {
        const prevWk = idx > 0 ? arr[idx - 1] : null;
        const prevVol = prevWk ? prevWk.totalVolumeKg : wk.totalVolumeKg;
        const prevWeight = prevWk ? prevWk.peakWeightKg : wk.peakWeightKg;

        const isNewVolPb = wk.totalVolumeKg > runningBestWeekVol && runningBestWeekVol > 0;
        const isNewWeightPb =
          wk.peakWeightKg > runningBestWeekWeight && runningBestWeekWeight > 0;

        runningBestWeekVol = Math.max(runningBestWeekVol, wk.totalVolumeKg);
        runningBestWeekWeight = Math.max(runningBestWeekWeight, wk.peakWeightKg);

        const volDelta = prevWk ? wk.totalVolumeKg - prevVol : 0;
        const volDeltaPct =
          !prevWk || prevVol <= 0 ? 0 : Number(((volDelta / prevVol) * 100).toFixed(1));
        const weightDelta = prevWk
          ? Number((wk.peakWeightKg - prevWeight).toFixed(1))
          : 0;

        const labels = formatWeekRangeLabel(wk.mondayIso);
        weekPoints.push({
          id: `week_${wk.mondayIso}`,
          label: labels.short,
          fullLabel: `Week of ${labels.full} (${wk.trainingDaysSet.size} training days · ${wk.exercisesCount} logged sets/entries)`,
          dateIso: wk.mondayIso,
          totalVolumeKg: wk.totalVolumeKg,
          previousVolumeKg: prevVol,
          allTimeRecordBeforeOrAtKg: runningBestWeekVol,
          peakWeightKg: wk.peakWeightKg,
          previousPeakWeightKg: prevWeight,
          totalSets: wk.totalSets,
          totalReps: wk.totalReps,
          exercisesCount: wk.exercisesCount,
          volumeDeltaKg: volDelta,
          volumeDeltaPct: volDeltaPct,
          weightDeltaKg: weightDelta,
          isNewVolumeRecord: isNewVolPb,
          isNewWeightRecord: isNewWeightPb,
          summaryText: `${wk.trainingDaysSet.size} active day(s) · ${wk.exercisesCount} exercises`,
        });
      });

    return {
      sessionPoints: sessionPoints.slice(-16),
      dayPoints: dayPoints.slice(-14),
      weekPoints: weekPoints.slice(-12),
      bestSessionVol: runningBestSessionVol,
      bestDayVol: runningBestDayVol,
      bestWeekVol: runningBestWeekVol,
      bestSingleLiftKg: runningBestSessionWeight,
    };
  }, [filteredLogs]);

  // Exercise-by-Exercise Comparison Table (Latest vs Previous vs All-Time PB)
  const exerciseComparisonRows = useMemo<ExerciseRecordComparisonRow[]>(() => {
    const grouped = new Map<CommonExerciseName | string, WorkoutLog[]>();
    activeLogs.forEach((log) => {
      const list = grouped.get(log.exerciseName) || [];
      list.push(log);
      grouped.set(log.exerciseName, list);
    });

    const rows: ExerciseRecordComparisonRow[] = [];
    grouped.forEach((logsForEx, exerciseName) => {
      const sortedDesc = [...logsForEx].sort((a, b) => b.dateIso.localeCompare(a.dateIso));
      const latest = sortedDesc[0];
      const prev = sortedDesc.length > 1 ? sortedDesc[1] : null;

      const latestVol = Math.round(
        Number(latest.totalVolumeKg) ||
          (Number(latest.sets) || 0) * (Number(latest.reps) || 0) * (Number(latest.weightKg) || 0)
      );
      const prevVol = prev
        ? Math.round(
            Number(prev.totalVolumeKg) ||
              (Number(prev.sets) || 0) * (Number(prev.reps) || 0) * (Number(prev.weightKg) || 0)
          )
        : null;

      let maxWeight = 0;
      let maxVol = 0;
      let bestDate = latest.dateIso;

      logsForEx.forEach((l) => {
        const w = Number(l.weightKg) || 0;
        const v = Math.round(
          Number(l.totalVolumeKg) ||
            (Number(l.sets) || 0) * (Number(l.reps) || 0) * (Number(l.weightKg) || 0)
        );
        if (w >= maxWeight) {
          maxWeight = w;
          bestDate = l.dateIso;
        }
        if (v > maxVol) {
          maxVol = v;
        }
      });

      const weightDiff = prev ? Number((latest.weightKg - prev.weightKg).toFixed(1)) : 0;
      const volDiff = prev && prevVol !== null ? latestVol - prevVol : 0;
      const volDiffPct =
        prev && prevVol && prevVol > 0 ? Number(((volDiff / prevVol) * 100).toFixed(1)) : 0;

      rows.push({
        exerciseName,
        sessionsCount: logsForEx.length,
        latestDateIso: latest.dateIso,
        latestSets: latest.sets,
        latestReps: latest.reps,
        latestWeightKg: latest.weightKg,
        latestVolumeKg: latestVol,
        prevDateIso: prev ? prev.dateIso : null,
        prevSets: prev ? prev.sets : null,
        prevReps: prev ? prev.reps : null,
        prevWeightKg: prev ? prev.weightKg : null,
        prevVolumeKg: prevVol,
        allTimeMaxWeightKg: maxWeight,
        allTimeMaxVolumeKg: maxVol,
        allTimeBestDateIso: bestDate,
        weightDiffVsPrevKg: weightDiff,
        volumeDiffVsPrevKg: volDiff,
        volumeDiffVsPrevPct: volDiffPct,
        isAtAllTimeWeightPb: latest.weightKg >= maxWeight && maxWeight > 0,
        isAtAllTimeVolumePb: latestVol >= maxVol && maxVol > 0,
      });
    });

    return rows.sort((a, b) => b.latestDateIso.localeCompare(a.latestDateIso));
  }, [activeLogs]);

  const activeSeries =
    granularity === 'session'
      ? comparisonData.sessionPoints
      : granularity === 'day'
        ? comparisonData.dayPoints
        : comparisonData.weekPoints;

  const latestSession =
    comparisonData.sessionPoints[comparisonData.sessionPoints.length - 1] || null;
  const latestDay = comparisonData.dayPoints[comparisonData.dayPoints.length - 1] || null;
  const latestWeek = comparisonData.weekPoints[comparisonData.weekPoints.length - 1] || null;

  const activeRecordBenchmarkKg =
    granularity === 'session'
      ? comparisonData.bestSessionVol
      : granularity === 'day'
        ? comparisonData.bestDayVol
        : comparisonData.bestWeekVol;

  return (
    <div
      id="ft2-lifting-progress-comparison"
      className="border border-slate-200 rounded-2xl p-5 sm:p-6 bg-white shadow-xs space-y-6"
    >
      {/* Section Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-rose-700">
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            <span>Progressive Overload &amp; Historical Record Benchmark</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
              All-Time Peak Lift: {comparisonData.bestSingleLiftKg} kg
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Lifting Progress — Session, Daily &amp; Weekly Load vs Previous Records
          </h2>
          <p className="text-xs text-slate-500">
            Track how much weight and total volume you are lifting{' '}
            <strong className="text-slate-700">per session, per day, and per week</strong>{' '}
            directly compared against your previous sessions and all-time Personal Bests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start xl:self-center">
          {/* Exercise Filter */}
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="ft2-progress-exercise-filter"
              className="text-xs font-semibold text-slate-600 whitespace-nowrap"
            >
              Exercise:
            </label>
            <select
              id="ft2-progress-exercise-filter"
              value={selectedExerciseFilter}
              onChange={(e) => setSelectedExerciseFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-900 cursor-pointer"
            >
              <option value="ALL">All Logged Exercises ({activeLogs.length})</option>
              {availableExercises.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>
          </div>

          {/* Granularity Selector: Per Session | Per Day | Per Week */}
          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
            role="group"
            aria-label="Select lifting comparison granularity"
          >
            {(
              [
                { id: 'session', label: 'Per Session' },
                { id: 'day', label: 'Per Day' },
                { id: 'week', label: 'Per Week' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGranularity(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                  granularity === tab.id
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 Head-to-Head Comparison Summary Cards (Per Session, Per Day, Per Week, All-Time PB) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Per Session Comparison */}
        <div
          onClick={() => setGranularity('session')}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            granularity === 'session'
              ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
              : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-900'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[11px] font-mono uppercase tracking-wider font-bold ${
                granularity === 'session' ? 'text-emerald-400' : 'text-slate-500'
              }`}
            >
              Per Session vs Previous
            </span>
            <Dumbbell
              className={`w-4 h-4 ${
                granularity === 'session' ? 'text-emerald-400' : 'text-slate-700'
              }`}
            />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums">
            {latestSession ? `${latestSession.totalVolumeKg.toLocaleString()} kg` : '0 kg'}
          </div>
          {latestSession && (
            <>
              <div className="mt-1 flex items-center gap-1.5 text-xs font-mono">
                <span
                  className={`inline-flex items-center gap-0.5 font-bold ${
                    latestSession.volumeDeltaKg >= 0
                      ? granularity === 'session'
                        ? 'text-emerald-300'
                        : 'text-emerald-700'
                      : granularity === 'session'
                        ? 'text-amber-300'
                        : 'text-amber-700'
                  }`}
                >
                  {latestSession.volumeDeltaKg > 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : latestSession.volumeDeltaKg < 0 ? (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  ) : (
                    <Minus className="w-3.5 h-3.5" />
                  )}
                  {latestSession.volumeDeltaKg >= 0
                    ? `+${latestSession.volumeDeltaKg.toLocaleString()} kg`
                    : `${latestSession.volumeDeltaKg.toLocaleString()} kg`}{' '}
                  ({latestSession.volumeDeltaPct >= 0 ? '+' : ''}
                  {latestSession.volumeDeltaPct}%)
                </span>
                <span
                  className={`text-[11px] ${
                    granularity === 'session' ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  vs prev ({latestSession.previousVolumeKg.toLocaleString()} kg)
                </span>
              </div>
              <div
                className={`mt-1.5 pt-1.5 border-t text-[11px] font-mono truncate ${
                  granularity === 'session'
                    ? 'border-slate-800 text-slate-300'
                    : 'border-slate-200 text-slate-500'
                }`}
              >
                Record Session: {comparisonData.bestSessionVol.toLocaleString()} kg ·{' '}
                {latestSession.summaryText}
              </div>
            </>
          )}
        </div>

        {/* Card 2: Per Day Comparison */}
        <div
          onClick={() => setGranularity('day')}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            granularity === 'day'
              ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
              : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-900'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[11px] font-mono uppercase tracking-wider font-bold ${
                granularity === 'day' ? 'text-emerald-400' : 'text-slate-500'
              }`}
            >
              Per Day vs Previous Day
            </span>
            <Calendar
              className={`w-4 h-4 ${
                granularity === 'day' ? 'text-emerald-400' : 'text-slate-700'
              }`}
            />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums">
            {latestDay ? `${latestDay.totalVolumeKg.toLocaleString()} kg` : '0 kg'}
          </div>
          {latestDay && (
            <>
              <div className="mt-1 flex items-center gap-1.5 text-xs font-mono">
                <span
                  className={`inline-flex items-center gap-0.5 font-bold ${
                    latestDay.volumeDeltaKg >= 0
                      ? granularity === 'day'
                        ? 'text-emerald-300'
                        : 'text-emerald-700'
                      : granularity === 'day'
                        ? 'text-amber-300'
                        : 'text-amber-700'
                  }`}
                >
                  {latestDay.volumeDeltaKg > 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : latestDay.volumeDeltaKg < 0 ? (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  ) : (
                    <Minus className="w-3.5 h-3.5" />
                  )}
                  {latestDay.volumeDeltaKg >= 0
                    ? `+${latestDay.volumeDeltaKg.toLocaleString()} kg`
                    : `${latestDay.volumeDeltaKg.toLocaleString()} kg`}{' '}
                  ({latestDay.volumeDeltaPct >= 0 ? '+' : ''}
                  {latestDay.volumeDeltaPct}%)
                </span>
                <span
                  className={`text-[11px] ${
                    granularity === 'day' ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  vs prior day ({latestDay.previousVolumeKg.toLocaleString()} kg)
                </span>
              </div>
              <div
                className={`mt-1.5 pt-1.5 border-t text-[11px] font-mono ${
                  granularity === 'day'
                    ? 'border-slate-800 text-slate-300'
                    : 'border-slate-200 text-slate-500'
                }`}
              >
                Record Day: {comparisonData.bestDayVol.toLocaleString()} kg ·{' '}
                {latestDay.totalSets} sets ({formatShortDate(latestDay.dateIso)})
              </div>
            </>
          )}
        </div>

        {/* Card 3: Per Week Comparison */}
        <div
          onClick={() => setGranularity('week')}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            granularity === 'week'
              ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
              : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-900'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[11px] font-mono uppercase tracking-wider font-bold ${
                granularity === 'week' ? 'text-emerald-400' : 'text-slate-500'
              }`}
            >
              Per Week vs Last Week
            </span>
            <Layers
              className={`w-4 h-4 ${
                granularity === 'week' ? 'text-emerald-400' : 'text-slate-700'
              }`}
            />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums">
            {latestWeek ? `${latestWeek.totalVolumeKg.toLocaleString()} kg` : '0 kg'}
          </div>
          {latestWeek && (
            <>
              <div className="mt-1 flex items-center gap-1.5 text-xs font-mono">
                <span
                  className={`inline-flex items-center gap-0.5 font-bold ${
                    latestWeek.volumeDeltaKg >= 0
                      ? granularity === 'week'
                        ? 'text-emerald-300'
                        : 'text-emerald-700'
                      : granularity === 'week'
                        ? 'text-amber-300'
                        : 'text-amber-700'
                  }`}
                >
                  {latestWeek.volumeDeltaKg > 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : latestWeek.volumeDeltaKg < 0 ? (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  ) : (
                    <Minus className="w-3.5 h-3.5" />
                  )}
                  {latestWeek.volumeDeltaKg >= 0
                    ? `+${latestWeek.volumeDeltaKg.toLocaleString()} kg`
                    : `${latestWeek.volumeDeltaKg.toLocaleString()} kg`}{' '}
                  ({latestWeek.volumeDeltaPct >= 0 ? '+' : ''}
                  {latestWeek.volumeDeltaPct}%)
                </span>
                <span
                  className={`text-[11px] ${
                    granularity === 'week' ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  vs prev wk ({latestWeek.previousVolumeKg.toLocaleString()} kg)
                </span>
              </div>
              <div
                className={`mt-1.5 pt-1.5 border-t text-[11px] font-mono ${
                  granularity === 'week'
                    ? 'border-slate-800 text-slate-300'
                    : 'border-slate-200 text-slate-500'
                }`}
              >
                Record Week: {comparisonData.bestWeekVol.toLocaleString()} kg ·{' '}
                {latestWeek.summaryText}
              </div>
            </>
          )}
        </div>

        {/* Card 4: All-Time Personal Best Records Summary */}
        <div className="p-4 rounded-xl border border-amber-300 bg-gradient-to-br from-amber-50 via-white to-emerald-50/40 text-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-amber-900">
              All-Time Lifting Records
            </span>
            <Trophy className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {comparisonData.bestSingleLiftKg} kg{' '}
            <span className="text-xs font-semibold text-amber-800">Peak Lift</span>
          </div>
          <div className="mt-1 text-xs font-mono text-emerald-800 font-semibold">
            {
              exerciseComparisonRows.filter(
                (r) => r.weightDiffVsPrevKg > 0 || r.volumeDiffVsPrevKg > 0
              ).length
            }
            /{exerciseComparisonRows.length} exercises up vs prev record
          </div>
          <div className="mt-1.5 pt-1.5 border-t border-amber-200/80 text-[11px] font-mono text-slate-600">
            PB Session: {comparisonData.bestSessionVol.toLocaleString()} kg · PB Week:{' '}
            {comparisonData.bestWeekVol.toLocaleString()} kg
          </div>
        </div>
      </div>

      {/* Visual Chart: Current Lifted Load vs Previous Record & Peak Working Weight */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-bold text-slate-900">
              {granularity === 'session'
                ? 'Per-Session Lifting Volume vs Previous Session Record'
                : granularity === 'day'
                  ? 'Daily Total Lifting Volume vs Previous Training Day'
                  : 'Weekly Total Lifting Volume vs Previous Week'}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-800">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
              Current Lifted Volume (kg)
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-600">
              <span className="w-4 border-t-2 border-dashed border-slate-500 inline-block" />
              Previous Record Volume (kg)
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-rose-700">
              <span className="w-3 h-0.5 bg-rose-600 inline-block" />
              Peak Weight Lifted (kg)
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            All-Time {granularity === 'session' ? 'Session' : granularity === 'day' ? 'Day' : 'Week'}{' '}
            Record: <strong className="text-slate-900">{activeRecordBenchmarkKg.toLocaleString()} kg</strong>
          </span>
        </div>

        <div className="h-64 sm:h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={activeSeries}
              margin={{ top: 14, right: 12, left: 0, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                yAxisId="volume"
                orientation="left"
                tick={{ fontSize: 11, fill: '#047857' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
                width={62}
                tickFormatter={(val: number) => `${val.toLocaleString()}kg`}
              />
              <YAxis
                yAxisId="weight"
                orientation="right"
                tick={{ fontSize: 11, fill: '#be123c' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
                width={48}
                unit="kg"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '10px',
                  color: '#f8fafc',
                  fontSize: '12px',
                }}
                labelFormatter={(_label, payload) => {
                  const pt = payload?.[0]?.payload as ComparisonPoint | undefined;
                  if (!pt) return String(_label);
                  const sign = pt.volumeDeltaKg >= 0 ? '+' : '';
                  return `${pt.fullLabel} · ${sign}${pt.volumeDeltaKg.toLocaleString()} kg (${sign}${pt.volumeDeltaPct}%) vs previous`;
                }}
                formatter={(value: unknown, name: unknown) => {
                  const num = Number(value) || 0;
                  const key = String(name);
                  if (key === 'totalVolumeKg' || key === 'Current Volume') {
                    return [`${num.toLocaleString()} kg`, 'Current Lifted Volume'];
                  }
                  if (key === 'previousVolumeKg' || key === 'Previous Record Volume') {
                    return [`${num.toLocaleString()} kg`, 'Previous Comparable Record'];
                  }
                  if (key === 'peakWeightKg' || key === 'Peak Weight') {
                    return [`${num} kg`, 'Peak Working Weight'];
                  }
                  return [`${num.toLocaleString()} kg`, key];
                }}
              />
              {activeRecordBenchmarkKg > 0 && (
                <ReferenceLine
                  yAxisId="volume"
                  y={activeRecordBenchmarkKg}
                  stroke="#d97706"
                  strokeDasharray="5 5"
                  strokeWidth={1.5}
                  label={{
                    value: `All-Time Record: ${activeRecordBenchmarkKg.toLocaleString()} kg`,
                    position: 'insideTopLeft',
                    fill: '#b45309',
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                />
              )}
              <Bar
                yAxisId="volume"
                dataKey="totalVolumeKg"
                name="Current Volume"
                fill="#059669"
                radius={[5, 5, 0, 0]}
                maxBarSize={36}
              />
              <Line
                yAxisId="volume"
                type="monotone"
                dataKey="previousVolumeKg"
                name="Previous Record Volume"
                stroke="#64748b"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={{ r: 3, fill: '#64748b' }}
              />
              <Line
                yAxisId="weight"
                type="monotone"
                dataKey="peakWeightKg"
                name="Peak Weight"
                stroke="#e11d48"
                strokeWidth={2.25}
                dot={{ r: 3.5, fill: '#e11d48', stroke: '#ffffff', strokeWidth: 1.5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Exercise-by-Exercise Latest vs Previous Session & All-Time PB Comparison Table */}
      <div className="space-y-3 pt-2 border-t border-slate-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-rose-600" />
              <span>
                Exercise-by-Exercise Comparison: Latest Lift vs Previous Record &amp; All-Time PB
              </span>
            </h3>
            <p className="text-xs text-slate-500">
              Compares your most recent logged session for each exercise directly against the prior
              session and your all-time Personal Best.
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            Click any row to filter chart above
          </span>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white text-[11px] font-mono uppercase tracking-wider">
                <th className="py-2.5 px-3">Exercise</th>
                <th className="py-2.5 px-3">Latest Session</th>
                <th className="py-2.5 px-3">Previous Record</th>
                <th className="py-2.5 px-3">Change vs Previous</th>
                <th className="py-2.5 px-3">All-Time Personal Best</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {exerciseComparisonRows.map((row) => {
                const isSelectedFilter = selectedExerciseFilter === row.exerciseName;
                return (
                  <tr
                    key={row.exerciseName}
                    onClick={() => {
                      setSelectedExerciseFilter(
                        selectedExerciseFilter === row.exerciseName ? 'ALL' : row.exerciseName
                      );
                      if (onSelectDateIso) onSelectDateIso(row.latestDateIso);
                    }}
                    className={`cursor-pointer transition-colors ${
                      isSelectedFilter ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span>{row.exerciseName}</span>
                        {row.isAtAllTimeWeightPb && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 font-mono text-[10px] font-bold">
                            PB Weight
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {row.sessionsCount} logged session{row.sessionsCount === 1 ? '' : 's'}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 font-mono tabular-nums">
                      <div className="font-bold text-slate-900">
                        {row.latestSets} × {row.latestReps} @ {row.latestWeightKg} kg
                      </div>
                      <div className="text-[11px] text-emerald-700 font-semibold">
                        {row.latestVolumeKg.toLocaleString()} kg vol · {formatShortDate(row.latestDateIso)}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 font-mono tabular-nums">
                      {row.prevDateIso ? (
                        <>
                          <div className="text-slate-700 font-medium">
                            {row.prevSets} × {row.prevReps} @ {row.prevWeightKg} kg
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {(row.prevVolumeKg || 0).toLocaleString()} kg vol · {formatShortDate(row.prevDateIso)}
                          </div>
                        </>
                      ) : (
                        <span className="text-slate-400 text-[11px]">
                          First recorded baseline
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 font-mono tabular-nums">
                      {row.prevDateIso ? (
                        <div className="space-y-0.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[11px] ${
                              row.volumeDiffVsPrevKg > 0 || row.weightDiffVsPrevKg > 0
                                ? 'bg-emerald-100 text-emerald-900'
                                : row.volumeDiffVsPrevKg < 0
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {row.weightDiffVsPrevKg >= 0
                              ? `+${row.weightDiffVsPrevKg} kg load`
                              : `${row.weightDiffVsPrevKg} kg load`}{' '}
                            ·{' '}
                            {row.volumeDiffVsPrevKg >= 0
                              ? `+${row.volumeDiffVsPrevKg.toLocaleString()} kg vol`
                              : `${row.volumeDiffVsPrevKg.toLocaleString()} kg vol`}{' '}
                            ({row.volumeDiffVsPrevPct >= 0 ? '+' : ''}
                            {row.volumeDiffVsPrevPct}%)
                          </span>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px]">
                          <Flame className="w-3 h-3 text-rose-500" />
                          Baseline Set
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 font-mono tabular-nums">
                      <div className="font-bold text-slate-900">
                        {row.allTimeMaxWeightKg} kg max load
                      </div>
                      <div className="text-[11px] text-amber-800 font-semibold">
                        {row.allTimeMaxVolumeKg.toLocaleString()} kg best vol ({formatShortDate(row.allTimeBestDateIso)})
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
