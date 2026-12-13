import React from 'react';
import { Award, Clock, Flag, History, TrendingDown, TrendingUp } from 'lucide-react';
import { CycleLogEntry, RunLogEntry } from '../types';
import {
  formatDurationHms,
  formatPaceMinPerKm,
  formatSignedTimeDelta,
} from '../utils/runTracking';

type SessionLike = RunLogEntry | CycleLogEntry;

export interface SessionThreeWayComparisonPanelProps {
  activityType: 'running' | 'cycling';
  selectedSession: SessionLike;
  /** Chronological list of sessions on the same route (oldest -> newest) */
  routeChronologicalSessions: SessionLike[];
  /** Chronological list of ALL recorded sessions for this user (oldest -> newest) */
  allChronologicalSessions: SessionLike[];
  pbSession?: SessionLike | null;
  onSelectSessionId?: (sessionId: string) => void;
}

function formatDateDdMmYyyy(dateIso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateIso || '').trim());
  if (!m) return dateIso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function isCycleEntry(entry: SessionLike): entry is CycleLogEntry {
  return (entry as CycleLogEntry).activityType === 'cycling' || 'estimatedPowerWatts' in entry;
}

function computeNormalizedTimeSavedSec(
  current: SessionLike,
  reference: SessionLike
): number {
  if (current.distanceMeters <= 0 || reference.distanceMeters <= 0) {
    return reference.durationSeconds - current.durationSeconds;
  }
  const normalizedRefSec = Math.round(
    (reference.durationSeconds / reference.distanceMeters) * current.distanceMeters
  );
  return normalizedRefSec - current.durationSeconds;
}

export const SessionThreeWayComparisonPanel: React.FC<SessionThreeWayComparisonPanelProps> = ({
  activityType,
  selectedSession,
  routeChronologicalSessions,
  allChronologicalSessions,
  pbSession,
  onSelectSessionId,
}) => {
  const isCycle = activityType === 'cycling';
  const noun = isCycle ? 'Cycle' : 'Run';

  // Resolve Recent Previous: prefer immediate previous attempt on same route;
  // if none exists (first attempt on this route), fall back to immediately preceding session overall.
  const routeIdx = routeChronologicalSessions.findIndex((s) => s.id === selectedSession.id);
  const overallIdx = allChronologicalSessions.findIndex((s) => s.id === selectedSession.id);

  const previousOnRoute = routeIdx > 0 ? routeChronologicalSessions[routeIdx - 1] : null;
  const previousOverall =
    !previousOnRoute && overallIdx > 0 ? allChronologicalSessions[overallIdx - 1] : null;
  const recentPrevious = previousOnRoute || previousOverall;
  const recentPreviousScopeLabel = previousOnRoute
    ? 'Same Route · Prior Attempt'
    : previousOverall
      ? 'Most Recent Prior Session'
      : 'First Recorded Baseline';

  // Resolve Initial Baseline: prefer first chronological attempt on same route (if distinct from selected);
  // if only 1 attempt on this route, fall back to the user's very first recorded run/cycle overall.
  const firstOnRoute =
    routeChronologicalSessions.length > 0 ? routeChronologicalSessions[0] : null;
  const firstOverall =
    allChronologicalSessions.length > 0 ? allChronologicalSessions[0] : null;

  const initialBaseline =
    firstOnRoute && firstOnRoute.id !== selectedSession.id
      ? firstOnRoute
      : firstOverall && firstOverall.id !== selectedSession.id
        ? firstOverall
        : firstOnRoute || selectedSession;

  const isSelectedTheInitial = initialBaseline.id === selectedSession.id;
  const initialScopeLabel =
    firstOnRoute && initialBaseline.id === firstOnRoute.id
      ? isSelectedTheInitial
        ? 'This IS Your Initial Route Baseline'
        : 'Initial Route Baseline'
      : 'Initial First Session Recorded';

  const prevTimeDeltaSec = recentPrevious
    ? computeNormalizedTimeSavedSec(selectedSession, recentPrevious)
    : null;
  const prevSpeedDeltaKmh = recentPrevious
    ? Number((selectedSession.avgSpeedKmh - recentPrevious.avgSpeedKmh).toFixed(2))
    : null;

  const initialTimeDeltaSec = !isSelectedTheInitial
    ? computeNormalizedTimeSavedSec(selectedSession, initialBaseline)
    : null;
  const initialSpeedDeltaKmh = !isSelectedTheInitial
    ? Number((selectedSession.avgSpeedKmh - initialBaseline.avgSpeedKmh).toFixed(2))
    : null;
  const initialSpeedPct =
    !isSelectedTheInitial && initialBaseline.avgSpeedKmh > 0
      ? Number(
          (
            ((selectedSession.avgSpeedKmh - initialBaseline.avgSpeedKmh) /
              initialBaseline.avgSpeedKmh) *
            100
          ).toFixed(1)
        )
      : null;

  const accentBorder = isCycle ? 'border-sky-300' : 'border-emerald-300';
  const accentBg = isCycle ? 'bg-sky-50/70' : 'bg-emerald-50/70';
  const accentText = isCycle ? 'text-sky-800' : 'text-emerald-800';
  const accentBadge = isCycle
    ? 'bg-sky-700 text-white'
    : 'bg-emerald-700 text-white';

  const isCurrentPb = Boolean(pbSession && pbSession.id === selectedSession.id);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className={`text-[11px] font-mono uppercase tracking-wider font-bold ${accentText}`}>
            Always-On 3-Way Time Comparison
          </div>
          <h4 className="text-sm sm:text-base font-bold text-slate-900">
            Current {noun} vs Recent Previous vs Initial Baseline
          </h4>
        </div>
        {pbSession && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs font-mono font-bold tabular-nums">
            <Award className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
            <span>
              Route PB: {formatDurationHms(pbSession.durationSeconds)} (
              {pbSession.avgSpeedKmh.toFixed(1)} km/h
              {isCurrentPb ? ' · Current' : ` · ${formatDateDdMmYyyy(pbSession.dateIso)}`})
            </span>
          </div>
        )}
      </div>

      <div
        key={selectedSession.id}
        className="grid grid-cols-1 md:grid-cols-3 gap-3.5"
      >
        {/* CARD 1: CURRENT / SELECTED */}
        <div
          className={`run-log-comparison-card rounded-2xl border-2 ${accentBorder} ${accentBg} p-4 flex flex-col justify-between space-y-3`}
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${accentBadge}`}
              >
                <Clock className="w-3 h-3" />
                <span>Current / Selected {noun}</span>
              </span>
              <span className="text-[11px] font-mono font-semibold text-slate-600 tabular-nums">
                {formatDateDdMmYyyy(selectedSession.dateIso)}
              </span>
            </div>
            <div className="text-xs font-bold text-slate-900 truncate pt-0.5">
              {selectedSession.routeName}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-2xl sm:text-3xl font-mono font-extrabold tabular-nums text-slate-950">
              {formatDurationHms(selectedSession.durationSeconds)}
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs font-mono tabular-nums text-slate-700">
              <div className="rounded-lg bg-white/80 border border-slate-200/80 px-2.5 py-1.5">
                <div className="text-[10px] uppercase text-slate-500">Distance</div>
                <div className="font-bold text-slate-900">
                  {(selectedSession.distanceMeters / 1000).toFixed(2)} km
                </div>
              </div>
              <div className="rounded-lg bg-white/80 border border-slate-200/80 px-2.5 py-1.5">
                <div className="text-[10px] uppercase text-slate-500">
                  {isCycle ? 'Avg Speed' : 'Avg Pace'}
                </div>
                <div className="font-bold text-slate-900">
                  {isCycle
                    ? `${selectedSession.avgSpeedKmh.toFixed(1)} km/h`
                    : formatPaceMinPerKm(selectedSession.avgPaceSecPerKm)}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono text-slate-700 tabular-nums">
            <span>
              {isCycle && isCycleEntry(selectedSession)
                ? `${selectedSession.estimatedPowerWatts}W · ${selectedSession.bikeMake} ${selectedSession.bikeModel}`
                : `${selectedSession.avgSpeedKmh.toFixed(1)} km/h avg`}
            </span>
            <span className="font-bold text-slate-900">{selectedSession.caloriesBurned} kcal</span>
          </div>
        </div>

        {/* CARD 2: RECENT PREVIOUS */}
        <div
          className={`run-log-comparison-card rounded-2xl border p-4 flex flex-col justify-between space-y-3 ${
            prevTimeDeltaSec === null
              ? 'border-slate-200 bg-slate-50'
              : prevTimeDeltaSec >= 0
                ? 'border-emerald-200 bg-white'
                : 'border-amber-200 bg-white'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-mono font-bold uppercase">
                <History className="w-3 h-3 text-amber-300" />
                <span>Recent Previous {noun}</span>
              </span>
              {recentPrevious && (
                <span className="text-[11px] font-mono font-semibold text-slate-500 tabular-nums">
                  {formatDateDdMmYyyy(recentPrevious.dateIso)}
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono text-slate-500 truncate">
              {recentPreviousScopeLabel}
              {recentPrevious && !previousOnRoute ? ` · ${recentPrevious.routeName}` : ''}
            </div>
          </div>

          {recentPrevious && prevTimeDeltaSec !== null ? (
            <>
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-mono font-extrabold tabular-nums text-slate-900">
                    {formatDurationHms(recentPrevious.durationSeconds)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono font-bold tabular-nums ${
                      prevTimeDeltaSec >= 0
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {prevTimeDeltaSec >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5 text-amber-700" />
                    )}
                    <span>{formatSignedTimeDelta(prevTimeDeltaSec)}</span>
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs font-mono tabular-nums text-slate-700">
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                    <div className="text-[10px] uppercase text-slate-500">Prev Distance</div>
                    <div className="font-bold text-slate-900">
                      {(recentPrevious.distanceMeters / 1000).toFixed(2)} km
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                    <div className="text-[10px] uppercase text-slate-500">Speed Delta</div>
                    <div
                      className={`font-bold ${
                        (prevSpeedDeltaKmh ?? 0) >= 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {prevSpeedDeltaKmh !== null
                        ? `${prevSpeedDeltaKmh >= 0 ? '+' : ''}${prevSpeedDeltaKmh.toFixed(2)} km/h`
                        : '—'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] font-mono text-slate-600 tabular-nums">
                <span>
                  {isCycle
                    ? `${recentPrevious.avgSpeedKmh.toFixed(1)} km/h`
                    : formatPaceMinPerKm(recentPrevious.avgPaceSecPerKm)}
                </span>
                {onSelectSessionId && (
                  <button
                    type="button"
                    onClick={() => onSelectSessionId(recentPrevious.id)}
                    className="font-sans font-bold text-slate-900 hover:underline cursor-pointer"
                  >
                    Review on Map →
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="py-4 text-xs text-slate-500 space-y-1">
              <p className="font-semibold text-slate-700">No earlier {noun.toLowerCase()} logged yet.</p>
              <p>Complete your next {noun.toLowerCase()} to unlock direct Recent Previous deltas.</p>
            </div>
          )}
        </div>

        {/* CARD 3: INITIAL BASELINE */}
        <div
          className={`run-log-comparison-card rounded-2xl border p-4 flex flex-col justify-between space-y-3 ${
            isSelectedTheInitial
              ? 'border-indigo-200 bg-indigo-50/40'
              : (initialTimeDeltaSec ?? 0) >= 0
                ? 'border-indigo-200 bg-white'
                : 'border-amber-200 bg-white'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-700 text-white text-[10px] font-mono font-bold uppercase">
                <Flag className="w-3 h-3" />
                <span>Initial {noun}</span>
              </span>
              <span className="text-[11px] font-mono font-semibold text-slate-500 tabular-nums">
                {formatDateDdMmYyyy(initialBaseline.dateIso)}
              </span>
            </div>
            <div className="text-[11px] font-mono text-indigo-800 font-semibold truncate">
              {initialScopeLabel}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-mono font-extrabold tabular-nums text-slate-900">
                {formatDurationHms(initialBaseline.durationSeconds)}
              </span>
              {!isSelectedTheInitial && initialTimeDeltaSec !== null ? (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono font-bold tabular-nums ${
                    initialTimeDeltaSec >= 0
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {initialTimeDeltaSec >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5 text-amber-700" />
                  )}
                  <span>{formatSignedTimeDelta(initialTimeDeltaSec)}</span>
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-900 text-[11px] font-mono font-bold">
                  Starting Benchmark
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-xs font-mono tabular-nums text-slate-700">
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                <div className="text-[10px] uppercase text-slate-500">Initial Dist.</div>
                <div className="font-bold text-slate-900">
                  {(initialBaseline.distanceMeters / 1000).toFixed(2)} km
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                <div className="text-[10px] uppercase text-slate-500">Since Initial</div>
                <div
                  className={`font-bold ${
                    initialSpeedDeltaKmh === null
                      ? 'text-indigo-800'
                      : initialSpeedDeltaKmh >= 0
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                  }`}
                >
                  {initialSpeedDeltaKmh !== null
                    ? `${initialSpeedDeltaKmh >= 0 ? '+' : ''}${initialSpeedDeltaKmh.toFixed(1)} km/h${
                        initialSpeedPct !== null
                          ? ` (${initialSpeedPct >= 0 ? '+' : ''}${initialSpeedPct}%)`
                          : ''
                      }`
                    : 'Baseline'}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] font-mono text-slate-600 tabular-nums">
            <span>
              {isCycle
                ? `${initialBaseline.avgSpeedKmh.toFixed(1)} km/h`
                : formatPaceMinPerKm(initialBaseline.avgPaceSecPerKm)}
            </span>
            {!isSelectedTheInitial && onSelectSessionId && (
              <button
                type="button"
                onClick={() => onSelectSessionId(initialBaseline.id)}
                className="font-sans font-bold text-indigo-800 hover:underline cursor-pointer"
              >
                Review Initial →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
