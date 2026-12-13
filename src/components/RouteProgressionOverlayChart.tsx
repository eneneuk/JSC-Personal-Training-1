import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDurationHms, formatSignedTimeDelta } from '../utils/runTracking';
import {
  buildLastThreeAttemptsOverlay,
  buildMemberPeriodProgress,
  MemberPeriodPoint,
  MemberProgressGranularity,
  OverlaidAttemptMeta,
  OverlaidCheckpointRow,
  RouteProgressSessionLike,
} from '../utils/routeProgressionCharts';

export interface RouteProgressionOverlayChartProps {
  variant: 'run' | 'cycle';
  routeName: string;
  chronologicalRouteSessions: RouteProgressSessionLike[];
  allMemberSessionsChronological: RouteProgressSessionLike[];
}

type ProgressionChartTab = 'last3_overlay' | 'member_progress';
type OverlayMetricFilter = 'both' | 'speed' | 'time';
type MemberProgressScope = 'this_route' | 'all_member';

interface OverlayTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: Array<{ payload?: OverlaidCheckpointRow }>;
  attempts: OverlaidAttemptMeta[];
  metricFilter: OverlayMetricFilter;
}

const LastThreeOverlayTooltip: React.FC<OverlayTooltipProps> = ({
  active,
  label,
  payload,
  attempts,
  metricFilter,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  // Render newest attempt first inside tooltip for immediate comparison
  const ordered = [...attempts].reverse();

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-950/95 px-3.5 py-2.5 text-xs text-white shadow-xl backdrop-blur-xs min-w-[230px] space-y-2">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1.5">
        <span className="font-bold text-amber-300">{String(label ?? row.checkpointLabel)}</span>
        <span className="font-mono text-[10px] text-slate-400">
          {metricFilter === 'both'
            ? 'Speed & Elapsed Time'
            : metricFilter === 'speed'
              ? 'Segment Speed'
              : 'Elapsed Time'}
        </span>
      </div>
      <div className="space-y-1.5">
        {ordered.map((meta) => {
          const spd =
            meta.slotKey === 'att0'
              ? row.att0_speedKmh
              : meta.slotKey === 'att1'
                ? row.att1_speedKmh
                : row.att2_speedKmh;
          const timeHms =
            meta.slotKey === 'att0'
              ? row.att0_cumTimeHms
              : meta.slotKey === 'att1'
                ? row.att1_cumTimeHms
                : row.att2_cumTimeHms;
          const splitSec =
            meta.slotKey === 'att0'
              ? row.att0_splitSec
              : meta.slotKey === 'att1'
                ? row.att1_splitSec
                : row.att2_splitSec;

          if (spd === undefined && timeHms === undefined) return null;

          return (
            <div key={meta.id} className="flex items-center justify-between gap-4 font-mono text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-sans font-semibold text-slate-200">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: meta.color }}
                />
                <span>{meta.label}</span>
              </span>
              <span className="text-right tabular-nums text-white">
                {spd !== undefined ? `${spd.toFixed(1)} km/h` : '—'}
                {' · '}
                <span className="text-amber-300">{timeHms ?? '—'}</span>
                {splitSec && splitSec > 0 ? (
                  <span className="text-slate-400 text-[10px]">
                    {' '}
                    (+{formatDurationHms(splitSec)})
                  </span>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface MemberTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: MemberPeriodPoint }>;
  sessionNounPlural: string;
}

const MemberProgressTooltip: React.FC<MemberTooltipProps> = ({
  active,
  payload,
  sessionNounPlural,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-950/95 px-3.5 py-2.5 text-xs text-white shadow-xl min-w-[240px] space-y-1.5">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1.5">
        <span className="font-bold text-amber-300">{pt.periodLabel}</span>
        <span className="font-mono text-[10px] text-slate-300">
          {pt.sessionCount} {pt.sessionCount === 1 ? sessionNounPlural.slice(0, -1) : sessionNounPlural}{' '}
          · {pt.totalDistanceKm.toFixed(1)} km
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] pt-0.5">
        <span className="text-slate-400 font-sans">Period Avg Speed:</span>
        <span className="text-right font-bold text-white tabular-nums">
          {pt.avgSpeedKmh.toFixed(1)} km/h{' '}
          <span className={pt.speedDeltaVsOriginalKmh >= 0 ? 'text-emerald-400' : 'text-amber-400'}>
            ({pt.speedDeltaVsOriginalKmh >= 0 ? '+' : ''}
            {pt.speedDeltaVsOriginalKmh.toFixed(1)})
          </span>
        </span>

        <span className="text-slate-400 font-sans">Avg Time:</span>
        <span className="text-right font-bold text-white tabular-nums">
          {pt.avgDurationDisplay}{' '}
          <span className={pt.timeSavedVsOriginalSec >= 0 ? 'text-emerald-400' : 'text-amber-400'}>
            ({formatSignedTimeDelta(pt.timeSavedVsOriginalSec)})
          </span>
        </span>

        <span className="text-slate-400 font-sans">Original Baseline:</span>
        <span className="text-right text-amber-300 tabular-nums">
          {pt.originalSpeedKmh.toFixed(1)} km/h · {formatDurationHms(pt.originalDurationSeconds)}
        </span>

        <span className="text-slate-400 font-sans">Period Best:</span>
        <span className="text-right text-slate-300 tabular-nums">
          {pt.bestSpeedKmh.toFixed(1)} km/h · {pt.bestDurationDisplay}
        </span>
      </div>
    </div>
  );
};

export const RouteProgressionOverlayChart: React.FC<RouteProgressionOverlayChartProps> = ({
  variant,
  routeName,
  chronologicalRouteSessions,
  allMemberSessionsChronological,
}) => {
  const [activeTab, setActiveTab] = useState<ProgressionChartTab>('last3_overlay');
  const [overlayMetricFilter, setOverlayMetricFilter] = useState<OverlayMetricFilter>('both');
  const [granularity, setGranularity] = useState<MemberProgressGranularity>('weekly');
  const [memberScope, setMemberScope] = useState<MemberProgressScope>('this_route');

  const sessionWord = variant === 'run' ? 'run' : 'ride';
  const sessionWordPlural = variant === 'run' ? 'runs' : 'rides';
  const accentColor = variant === 'run' ? '#10b981' : '#0ea5e9';

  const overlayData = useMemo(
    () => buildLastThreeAttemptsOverlay(chronologicalRouteSessions, variant),
    [chronologicalRouteSessions, variant]
  );

  const memberProgressData = useMemo(() => {
    const sourceSessions =
      memberScope === 'this_route' && chronologicalRouteSessions.length > 0
        ? chronologicalRouteSessions
        : allMemberSessionsChronological;
    return buildMemberPeriodProgress(sourceSessions, granularity);
  }, [
    memberScope,
    chronologicalRouteSessions,
    allMemberSessionsChronological,
    granularity,
  ]);

  return (
    <div className="lg:col-span-7 border border-slate-200 rounded-xl p-4 bg-white space-y-3">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            Completion Time &amp; Speed Across Attempts on This Route
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {activeTab === 'last3_overlay'
              ? `Overlaying your last ${overlayData.attempts.length} ${sessionWord}${
                  overlayData.attempts.length === 1 ? '' : 's'
                } on ${routeName} — solid = Speed (km/h), dashed = Elapsed Time (min).`
              : `Your overall progress from Original Day-1 baseline grouped ${
                  granularity === 'weekly' ? 'weekly' : 'monthly'
                } (${memberScope === 'this_route' ? routeName : `All Member ${sessionWordPlural}`}).`}
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 shrink-0 self-start sm:self-center">
          <button
            type="button"
            onClick={() => setActiveTab('last3_overlay')}
            className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
              activeTab === 'last3_overlay'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Last 3 Attempts Overlay
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('member_progress')}
            className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
              activeTab === 'member_progress'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Weekly / Monthly Progress
          </button>
        </div>
      </div>

      {/* TAB 1: LAST 3 ATTEMPTS OVERLAY */}
      {activeTab === 'last3_overlay' && (
        <div className="space-y-3">
          {/* Metric Filter + Attempt Legend Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {overlayData.attempts.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-mono tabular-nums"
                >
                  <span
                    className="inline-block w-3 h-1 rounded-full shrink-0"
                    style={{ backgroundColor: att.color }}
                  />
                  <span className="font-bold text-slate-900">{att.label}</span>
                  <span className="text-slate-600">
                    {att.avgSpeedKmh.toFixed(1)} km/h · {att.durationDisplay}
                  </span>
                </div>
              ))}
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold shrink-0">
              <button
                type="button"
                onClick={() => setOverlayMetricFilter('both')}
                className={`px-2 py-1 rounded cursor-pointer ${
                  overlayMetricFilter === 'both'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Speed + Time
              </button>
              <button
                type="button"
                onClick={() => setOverlayMetricFilter('speed')}
                className={`px-2 py-1 rounded cursor-pointer ${
                  overlayMetricFilter === 'speed'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Speed Only
              </button>
              <button
                type="button"
                onClick={() => setOverlayMetricFilter('time')}
                className={`px-2 py-1 rounded cursor-pointer ${
                  overlayMetricFilter === 'time'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Time Only
              </button>
            </div>
          </div>

          {overlayData.attempts.length >= 2 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-mono">
              <span className="text-slate-600 font-sans">
                <strong className="text-slate-900">Key:</strong> Solid lines = Speed (km/h, left) ·
                Dashed lines = Cumulative Completion Time (min, right)
              </span>
              <span className="font-bold text-emerald-700 tabular-nums">
                Latest vs {overlayData.attempts[0].shortLabel}:{' '}
                {(overlayData.speedGainOldestToLatestKmh ?? 0) >= 0 ? '+' : ''}
                {(overlayData.speedGainOldestToLatestKmh ?? 0).toFixed(2)} km/h ·{' '}
                {formatSignedTimeDelta(overlayData.timeDeltaOldestToLatestSec ?? 0)}
              </span>
            </div>
          )}

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={overlayData.rows} margin={{ top: 8, right: 8, left: 0, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="checkpointLabel"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  stroke="#cbd5e1"
                />
                {overlayMetricFilter !== 'time' && (
                  <YAxis
                    yAxisId="speed"
                    tick={{ fontSize: 11, fill: '#0284c7' }}
                    stroke="#cbd5e1"
                    domain={['auto', 'auto']}
                    unit=" km/h"
                    width={62}
                  />
                )}
                {overlayMetricFilter !== 'speed' && (
                  <YAxis
                    yAxisId="time"
                    orientation={overlayMetricFilter === 'time' ? 'left' : 'right'}
                    tick={{ fontSize: 11, fill: '#8b5cf6' }}
                    stroke="#cbd5e1"
                    domain={[0, 'auto']}
                    unit="m"
                    width={46}
                  />
                )}
                <Tooltip
                  content={
                    <LastThreeOverlayTooltip
                      attempts={overlayData.attempts}
                      metricFilter={overlayMetricFilter}
                    />
                  }
                />

                {overlayMetricFilter !== 'time' &&
                  overlayData.attempts.map((meta) => (
                    <Line
                      key={`${meta.id}_speed`}
                      yAxisId="speed"
                      type="monotone"
                      dataKey={`${meta.slotKey}_speedKmh`}
                      name={`${meta.label} Speed`}
                      stroke={meta.color}
                      strokeWidth={meta.isLatest ? 3 : 2}
                      dot={{ r: meta.isLatest ? 4 : 3, fill: meta.color }}
                      activeDot={{ r: 5.5 }}
                      connectNulls
                    />
                  ))}

                {overlayMetricFilter !== 'speed' &&
                  overlayData.attempts.map((meta) => (
                    <Line
                      key={`${meta.id}_time`}
                      yAxisId="time"
                      type="monotone"
                      dataKey={`${meta.slotKey}_cumTimeMin`}
                      name={`${meta.label} Time`}
                      stroke={meta.color}
                      strokeDasharray="5 4"
                      strokeOpacity={meta.isLatest ? 0.95 : 0.78}
                      strokeWidth={meta.isLatest ? 2.5 : 1.75}
                      dot={{
                        r: meta.isLatest ? 3.5 : 2.5,
                        fill: '#ffffff',
                        stroke: meta.color,
                        strokeWidth: 2,
                      }}
                      activeDot={{ r: 5 }}
                      connectNulls
                    />
                  ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* TAB 2: OVERALL MEMBER PROGRESS OVER TIME (ORIGINAL BASELINE + WEEKLY/MONTHLY) */}
      {activeTab === 'member_progress' && memberProgressData && (
        <div className="space-y-3">
          {/* Controls: Weekly/Monthly & Route/All Member Scope */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setGranularity('weekly')}
                className={`px-2.5 py-1 rounded cursor-pointer ${
                  granularity === 'weekly'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Weekly Progress
              </button>
              <button
                type="button"
                onClick={() => setGranularity('monthly')}
                className={`px-2.5 py-1 rounded cursor-pointer ${
                  granularity === 'monthly'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly Progress
              </button>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setMemberScope('this_route')}
                className={`px-2.5 py-1 rounded cursor-pointer ${
                  memberScope === 'this_route'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                This Route Only
              </button>
              <button
                type="button"
                onClick={() => setMemberScope('all_member')}
                className={`px-2.5 py-1 rounded cursor-pointer ${
                  memberScope === 'all_member'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Member {variant === 'run' ? 'Runs' : 'Rides'}
              </button>
            </div>
          </div>

          {/* Original vs Current Baseline Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-800 font-bold">
                Original Baseline ({memberProgressData.originalDateDdMmYyyy})
              </div>
              <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                {memberProgressData.originalSpeedKmh.toFixed(1)} km/h ·{' '}
                {memberProgressData.originalDurationDisplay}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold">
                Latest ({memberProgressData.latestPeriodLabel})
              </div>
              <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                {memberProgressData.latestSpeedKmh.toFixed(1)} km/h ·{' '}
                {memberProgressData.latestDurationDisplay}
              </div>
            </div>

            <div
              className={`rounded-lg border px-3 py-2 ${
                memberProgressData.netSpeedGainKmh >= 0 || memberProgressData.netTimeSavedSec >= 0
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-600 font-bold">
                Member Gain ({memberProgressData.tenureDays}d · {memberProgressData.totalSessions}{' '}
                {memberProgressData.totalSessions === 1 ? sessionWord : sessionWordPlural})
              </div>
              <div className="text-sm font-mono font-bold text-emerald-700 tabular-nums mt-0.5">
                {memberProgressData.netSpeedGainKmh >= 0 ? '+' : ''}
                {memberProgressData.netSpeedGainKmh.toFixed(2)} km/h ·{' '}
                {formatSignedTimeDelta(memberProgressData.netTimeSavedSec)}
              </div>
            </div>
          </div>

          {/* Chart: Weekly/Monthly Speed & Time vs Original Baselines */}
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={memberProgressData.points}
                margin={{ top: 10, right: 8, left: 0, bottom: 2 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="periodLabel"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  stroke="#cbd5e1"
                />
                <YAxis
                  yAxisId="speed"
                  tick={{ fontSize: 11, fill: accentColor }}
                  stroke="#cbd5e1"
                  domain={['auto', 'auto']}
                  unit=" km/h"
                  width={62}
                />
                <YAxis
                  yAxisId="time"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#8b5cf6' }}
                  stroke="#cbd5e1"
                  domain={['auto', 'auto']}
                  unit="m"
                  width={46}
                />
                <Tooltip
                  content={<MemberProgressTooltip sessionNounPlural={sessionWordPlural} />}
                />
                <ReferenceLine
                  yAxisId="speed"
                  y={memberProgressData.originalSpeedKmh}
                  stroke="#d97706"
                  strokeDasharray="4 4"
                  label={{
                    value: `Orig ${memberProgressData.originalSpeedKmh.toFixed(1)} km/h`,
                    position: 'insideTopLeft',
                    fill: '#d97706',
                    fontSize: 10,
                  }}
                />
                {/* Dotted Original Baselines across timeline */}
                <Line
                  yAxisId="speed"
                  type="monotone"
                  dataKey="originalSpeedKmh"
                  stroke="#d97706"
                  strokeDasharray="3 3"
                  strokeWidth={1.5}
                  dot={false}
                  name="Original Speed"
                />
                <Line
                  yAxisId="time"
                  type="monotone"
                  dataKey="originalDurationMin"
                  stroke="#94a3b8"
                  strokeDasharray="3 3"
                  strokeWidth={1.5}
                  dot={false}
                  name="Original Time"
                />
                {/* Actual Weekly / Monthly Avg Speed & Time Curves */}
                <Line
                  yAxisId="speed"
                  type="monotone"
                  dataKey="avgSpeedKmh"
                  stroke={accentColor}
                  strokeWidth={2.75}
                  dot={{ r: 4, fill: accentColor }}
                  activeDot={{ r: 5.5 }}
                  name="Period Avg Speed"
                />
                <Line
                  yAxisId="time"
                  type="monotone"
                  dataKey="avgDurationMin"
                  stroke="#8b5cf6"
                  strokeDasharray="5 4"
                  strokeWidth={2.25}
                  dot={{ r: 3.5, fill: '#ffffff', stroke: '#8b5cf6', strokeWidth: 2 }}
                  activeDot={{ r: 5 }}
                  name="Period Avg Time"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] font-mono text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-3 h-0.5"
                style={{ backgroundColor: accentColor }}
              />
              <span>Period Avg Speed (km/h, left)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-0.5 border-t-2 border-dashed border-[#8b5cf6]" />
              <span>Period Avg Completion Time (min, right)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-0.5 border-t-2 border-dashed border-[#d97706]" />
              <span>Original Day-1 Speed</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-0.5 border-t-2 border-dashed border-[#94a3b8]" />
              <span>Original Day-1 Time</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
