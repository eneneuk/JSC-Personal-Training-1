import React, { useMemo, useState } from 'react';
import {
  Activity,
  Bike,
  CloudSun,
  Gauge,
  Mountain,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CycleLogEntry, RunLogEntry } from '../types';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { formatDurationHms, formatPaceMinPerKm, formatSignedTimeDelta } from '../utils/runTracking';
import {
  analyzeCycleRouteVariance,
  analyzeRunRouteVariance,
  RouteVarianceDriver,
} from '../utils/routeVarianceAnalysis';

interface RouteVarianceAnalysisPanelProps {
  activityType: 'running' | 'cycling';
  runs?: RunLogEntry[];
  rides?: CycleLogEntry[];
  selectedSessionId?: string | null;
  onSelectSessionId?: (id: string) => void;
}

function getDriverIcon(category: RouteVarianceDriver['category'], activityType: 'running' | 'cycling') {
  switch (category) {
    case 'terrain':
      return Mountain;
    case 'weather':
      return CloudSun;
    case 'equipment':
      return activityType === 'cycling' ? Bike : Gauge;
    case 'pacing':
    default:
      return Activity;
  }
}

export const RouteVarianceAnalysisPanel: React.FC<RouteVarianceAnalysisPanelProps> = ({
  activityType,
  runs = [],
  rides = [],
  selectedSessionId,
  onSelectSessionId,
}) => {
  const [chartTab, setChartTab] = useState<'splits' | 'attempts'>('splits');

  const analysis = useMemo(() => {
    if (activityType === 'cycling') {
      return analyzeCycleRouteVariance(rides, selectedSessionId);
    }
    return analyzeRunRouteVariance(runs, selectedSessionId);
  }, [activityType, runs, rides, selectedSessionId]);

  if (!analysis) {
    return null;
  }

  const accentStroke = activityType === 'cycling' ? '#0284c7' : '#059669';
  const netDelta = analysis.netRouteSpeedChangeKmh;
  const halfShift = analysis.halfShiftPct ?? 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
      {/* Header & View Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            {netDelta === null ? (
              <Activity className="h-3.5 w-3.5 text-slate-600" />
            ) : netDelta >= 0 ? (
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
            )}
            <span>
              Individual Route Increases &amp; Decreases · {analysis.routeName}
            </span>
          </div>
          <h4 className="text-base font-bold text-slate-900">{analysis.headlineSummary}</h4>
          <p className="text-xs text-slate-500">
            Attempt #{analysis.selectedAttemptNumber} of {analysis.attemptCount} logged on this route ·{' '}
            {analysis.pacingLabel}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setChartTab('splits')}
            className={`rounded-lg px-3 py-1 transition-colors ${
              chartTab === 'splits'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            KM Split Variance
          </button>
          <button
            type="button"
            onClick={() => setChartTab('attempts')}
            className={`rounded-lg px-3 py-1 transition-colors ${
              chartTab === 'attempts'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Route Attempts ({analysis.attemptCount})
          </button>
        </div>
      </div>

      {/* Unboxed 4-metric KPI strip with crisp hairline dividers */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:divide-x sm:divide-slate-200">
        <div className="space-y-0.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Route Speed Delta
          </p>
          <p
            className={`font-mono text-xl font-bold tabular-nums ${
              netDelta === null
                ? 'text-slate-900'
                : netDelta >= 0
                  ? 'text-emerald-700'
                  : 'text-rose-700'
            }`}
          >
            {netDelta === null
              ? `${analysis.selectedAvgSpeedKmh.toFixed(1)} km/h`
              : `${netDelta >= 0 ? '+' : ''}${netDelta.toFixed(1)} km/h`}
          </p>
          <p className="text-[11px] text-slate-500">
            {analysis.netRouteTimeSavedSec !== null
              ? `${formatSignedTimeDelta(analysis.netRouteTimeSavedSec)} vs #1`
              : 'Baseline route attempt'}
          </p>
        </div>

        <div className="space-y-0.5 sm:pl-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            2nd Half Shift
          </p>
          <p
            className={`font-mono text-xl font-bold tabular-nums ${
              halfShift >= 1.5
                ? 'text-emerald-700'
                : halfShift <= -1.5
                  ? 'text-rose-700'
                  : 'text-slate-900'
            }`}
          >
            {halfShift >= 0 ? `+${halfShift.toFixed(1)}%` : `${halfShift.toFixed(1)}%`}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {analysis.firstHalfAvgKmh?.toFixed(1) ?? '--'} → {analysis.secondHalfAvgKmh?.toFixed(1) ?? '--'} km/h
          </p>
        </div>

        <div className="space-y-0.5 sm:pl-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Fastest Surge Split
          </p>
          <p className="font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {analysis.strongestSurgeSplit
              ? `${analysis.strongestSurgeSplit.speedKmh.toFixed(1)} km/h`
              : '--'}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {analysis.strongestSurgeSplit
              ? `${analysis.strongestSurgeSplit.kmLabel} · ${analysis.strongestSurgeSplit.elevationDeltaM >= 0 ? '+' : ''}${analysis.strongestSurgeSplit.elevationDeltaM}m elev`
              : 'No split data'}
          </p>
        </div>

        <div className="space-y-0.5 sm:pl-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Steepest Drop Split
          </p>
          <p className="font-mono text-xl font-bold text-rose-700 tabular-nums">
            {analysis.biggestDropSplit
              ? `${analysis.biggestDropSplit.speedKmh.toFixed(1)} km/h`
              : '--'}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {analysis.biggestDropSplit
              ? `${analysis.biggestDropSplit.kmLabel} · ${analysis.biggestDropSplit.elevationDeltaM >= 0 ? '+' : ''}${analysis.biggestDropSplit.elevationDeltaM}m elev`
              : 'No split data'}
          </p>
        </div>
      </div>

      {/* Primary Chart */}
      <div className="h-56 w-full rounded-xl border border-slate-100 bg-slate-50/50 p-3">
        {chartTab === 'splits' ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={analysis.splitBreakdown} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="kmLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                yAxisId="speed"
                tick={{ fontSize: 11, fill: '#64748b' }}
                domain={['auto', 'auto']}
                unit=" km/h"
              />
              <YAxis
                yAxisId="elev"
                orientation="right"
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                unit="m"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#1e293b',
                  borderRadius: '0.75rem',
                  color: '#f8fafc',
                  fontSize: '12px',
                }}
                formatter={(value: unknown, name?: string | number) => {
                  const key = String(name ?? '');
                  if (key === 'speedKmh') return [`${Number(value).toFixed(1)} km/h`, 'Split Speed'];
                  if (key === 'elevationDeltaM') return [`${Number(value) >= 0 ? '+' : ''}${value} m`, 'Elevation Δ'];
                  if (key === 'estimatedWatts') return [`${value} W`, 'Est. Power'];
                  return [String(value ?? ''), key];
                }}
              />
              <Bar
                yAxisId="elev"
                dataKey="elevationDeltaM"
                fill="#cbd5e1"
                radius={[4, 4, 0, 0]}
                barSize={18}
                name="elevationDeltaM"
              />
              <Line
                yAxisId="speed"
                type="monotone"
                dataKey="speedKmh"
                stroke={accentStroke}
                strokeWidth={2.5}
                dot={{ r: 4, fill: accentStroke }}
                activeDot={{ r: 6 }}
                name="speedKmh"
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={analysis.attemptTimeline.map((a) => ({
                ...a,
                attemptTag: `#${a.attemptNumber} (${formatDateDdMmYyyy(a.dateIso).slice(0, 5)})`,
              }))}
              margin={{ top: 8, right: 12, left: -10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="attemptTag" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                yAxisId="speed"
                tick={{ fontSize: 11, fill: '#64748b' }}
                domain={['auto', 'auto']}
                unit=" km/h"
              />
              {activityType === 'cycling' && (
                <YAxis
                  yAxisId="watts"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  unit="W"
                />
              )}
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#1e293b',
                  borderRadius: '0.75rem',
                  color: '#f8fafc',
                  fontSize: '12px',
                }}
              />
              {activityType === 'cycling' && (
                <Bar
                  yAxisId="watts"
                  dataKey="estimatedPowerWatts"
                  fill="#bae6fd"
                  radius={[4, 4, 0, 0]}
                  barSize={20}
                  name="Est. Power (W)"
                />
              )}
              <Line
                yAxisId="speed"
                type="monotone"
                dataKey="avgSpeedKmh"
                stroke={accentStroke}
                strokeWidth={2.5}
                dot={{ r: 4, fill: accentStroke }}
                name="Avg Speed (km/h)"
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Explanatory Understanding Drivers */}
      <div className="space-y-2.5">
        <h5 className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Understanding Route Increases &amp; Decreases
        </h5>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {analysis.drivers.map((drv, idx) => {
            const IconComp = getDriverIcon(drv.category, activityType);
            const dirLabel =
              drv.direction === 'increase'
                ? 'Increase Driver'
                : drv.direction === 'decrease'
                  ? 'Decrease Driver'
                  : 'Steady Factor';
            const dirColor =
              drv.direction === 'increase'
                ? 'text-emerald-700'
                : drv.direction === 'decrease'
                  ? 'text-rose-700'
                  : 'text-slate-600';

            return (
              <div
                key={`${drv.category}_${idx}`}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <IconComp className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                    <span>{drv.title}</span>
                  </div>
                  <span className={`font-mono text-[10px] font-bold uppercase ${dirColor}`}>
                    {dirLabel}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{drv.explanation}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Compact KM Split Breakdown Table + Attempt History Selector */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Split</th>
                <th className="px-3 py-2">Speed</th>
                <th className="px-3 py-2">vs Avg</th>
                <th className="px-3 py-2">Elev Δ</th>
                <th className="px-3 py-2">
                  {activityType === 'cycling' ? 'Power' : 'Pace'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {analysis.splitBreakdown.map((sp) => (
                <tr key={sp.kmIndex} className="hover:bg-slate-50/70">
                  <td className="px-3 py-1.5 font-sans font-semibold text-slate-800">
                    {sp.kmLabel}
                  </td>
                  <td className="px-3 py-1.5 text-slate-900">{sp.speedKmh.toFixed(1)} km/h</td>
                  <td
                    className={`px-3 py-1.5 font-semibold ${
                      sp.speedDeltaVsSessionAvgKmh > 0.25
                        ? 'text-emerald-700'
                        : sp.speedDeltaVsSessionAvgKmh < -0.25
                          ? 'text-rose-700'
                          : 'text-slate-600'
                    }`}
                  >
                    {sp.speedDeltaVsSessionAvgKmh >= 0 ? '+' : ''}
                    {sp.speedDeltaVsSessionAvgKmh.toFixed(1)}
                  </td>
                  <td className="px-3 py-1.5 text-slate-600">
                    {sp.elevationDeltaM >= 0 ? '+' : ''}
                    {sp.elevationDeltaM}m
                  </td>
                  <td className="px-3 py-1.5 text-slate-700">
                    {activityType === 'cycling'
                      ? `${sp.estimatedWatts ?? '--'}W`
                      : formatPaceMinPerKm(sp.paceSecPerKm)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Attempt</th>
                <th className="px-3 py-2">Speed</th>
                <th className="px-3 py-2">Δ Prev</th>
                <th className="px-3 py-2">Time</th>
                <th className="px-3 py-2">Conditions / Gear</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {analysis.attemptTimeline.map((att) => {
                const isSelected = att.id === analysis.selectedSessionId;
                return (
                  <tr
                    key={att.id}
                    onClick={() => onSelectSessionId?.(att.id)}
                    className={`${onSelectSessionId ? 'cursor-pointer' : ''} ${
                      isSelected ? 'bg-slate-900/5 font-semibold' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="px-3 py-1.5 font-sans text-slate-800">
                      #{att.attemptNumber} · {formatDateDdMmYyyy(att.dateIso)}
                    </td>
                    <td className="px-3 py-1.5 text-slate-900">{att.avgSpeedKmh.toFixed(1)} km/h</td>
                    <td
                      className={`px-3 py-1.5 font-semibold ${
                        att.speedDeltaVsPrevAttemptKmh === null
                          ? 'text-slate-400'
                          : att.speedDeltaVsPrevAttemptKmh >= 0
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {att.speedDeltaVsPrevAttemptKmh === null
                        ? 'Base'
                        : `${att.speedDeltaVsPrevAttemptKmh >= 0 ? '+' : ''}${att.speedDeltaVsPrevAttemptKmh.toFixed(1)}`}
                    </td>
                    <td className="px-3 py-1.5 text-slate-700">
                      {formatDurationHms(att.durationSeconds)}
                    </td>
                    <td className="px-3 py-1.5 font-sans text-[11px] text-slate-600">
                      {att.bikeLabel ? `${att.bikeLabel} · ` : ''}
                      {att.weatherSummary}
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
