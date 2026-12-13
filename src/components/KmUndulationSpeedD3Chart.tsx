import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { ArrowDownRight, ArrowUpRight, BarChart3, TrendingUp } from 'lucide-react';
import { formatDurationHms, formatPaceMinPerKm } from '../utils/runTracking';
import { PerKmUndulationCorrelation } from '../utils/routeUndulationTelemetry';

export interface KmUndulationSpeedD3ChartProps {
  activityType: 'running' | 'cycling';
  kmCorrelations: PerKmUndulationCorrelation[];
  selectedKmIndex: number | null;
  onSelectKm?: (kmIndex: number) => void;
  title?: string;
  compact?: boolean;
}

function computeGradeSpeedCorrelation(rows: PerKmUndulationCorrelation[]): {
  pearsonR: number | null;
  slopeKmhPerPct: number | null;
  climbAvgKmh: number | null;
  descentAvgKmh: number | null;
} {
  const climbs = rows.filter((r) => r.avgGradePct >= 0.8);
  const descents = rows.filter((r) => r.avgGradePct <= -0.8);
  const climbAvgKmh =
    climbs.length > 0
      ? Number((climbs.reduce((s, r) => s + r.speedKmh, 0) / climbs.length).toFixed(1))
      : null;
  const descentAvgKmh =
    descents.length > 0
      ? Number((descents.reduce((s, r) => s + r.speedKmh, 0) / descents.length).toFixed(1))
      : null;

  if (rows.length < 2) {
    return { pearsonR: null, slopeKmhPerPct: null, climbAvgKmh, descentAvgKmh };
  }

  const meanG = d3.mean(rows, (r) => r.avgGradePct) ?? 0;
  const meanS = d3.mean(rows, (r) => r.speedKmh) ?? 0;
  let num = 0;
  let denG = 0;
  let denS = 0;
  for (const r of rows) {
    const dg = r.avgGradePct - meanG;
    const ds = r.speedKmh - meanS;
    num += dg * ds;
    denG += dg * dg;
    denS += ds * ds;
  }

  if (denG < 1e-6 || denS < 1e-6) {
    return { pearsonR: null, slopeKmhPerPct: null, climbAvgKmh, descentAvgKmh };
  }
  const pearsonR = Number((num / Math.sqrt(denG * denS)).toFixed(2));
  const slopeKmhPerPct = Number((num / denG).toFixed(2));
  return { pearsonR, slopeKmhPerPct, climbAvgKmh, descentAvgKmh };
}

export const KmUndulationSpeedD3Chart: React.FC<KmUndulationSpeedD3ChartProps> = ({
  activityType,
  kmCorrelations,
  selectedKmIndex,
  onSelectKm,
  title,
  compact = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [chartWidth, setChartWidth] = useState<number>(640);
  const [hoveredKm, setHoveredKm] = useState<PerKmUndulationCorrelation | null>(null);
  const [showGapLine, setShowGapLine] = useState<boolean>(true);

  const stats = useMemo(
    () => computeGradeSpeedCorrelation(kmCorrelations),
    [kmCorrelations]
  );

  // Measure container width responsively
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = Math.max(300, Math.floor(el.getBoundingClientRect().width));
      setChartWidth(next);
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(updateWidth);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Render D3 dual-axis chart: Incline/Decline % diverging bars + Speed (km/h) & GAP lines
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || kmCorrelations.length === 0) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const height = compact ? 210 : 256;
    const margin = { top: 18, right: 52, bottom: 32, left: 48 };
    const innerWidth = Math.max(180, chartWidth - margin.left - margin.right);
    const innerHeight = Math.max(110, height - margin.top - margin.bottom);

    svg.attr('viewBox', `0 0 ${chartWidth} ${height}`).attr('height', height);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const x = d3
      .scaleBand<string>()
      .domain(kmCorrelations.map((d) => `Km ${d.kmIndex}`))
      .range([0, innerWidth])
      .padding(0.28);

    const maxAbsGrade = Math.max(
      2.5,
      d3.max(kmCorrelations, (d) => Math.abs(d.avgGradePct)) ?? 3
    );
    const gradeLimit = Math.ceil((maxAbsGrade * 1.18) * 2) / 2;

    const yGrade = d3
      .scaleLinear()
      .domain([-gradeLimit, gradeLimit])
      .range([innerHeight, 0]);

    const speedValues = kmCorrelations.flatMap((d) => [d.speedKmh, d.gradeAdjustedSpeedKmh]);
    const minSpd = Math.max(0, (d3.min(speedValues) ?? 8) - 2);
    const maxSpd = (d3.max(speedValues) ?? 20) + 2;

    const ySpeed = d3
      .scaleLinear()
      .domain([minSpd, maxSpd])
      .nice()
      .range([innerHeight, 0]);

    // Subtle horizontal gridlines aligned with speed axis
    g.append('g')
      .attr('class', 'd3-grid')
      .call(
        d3
          .axisLeft(yGrade)
          .ticks(5)
          .tickSize(-innerWidth)
          .tickFormat(() => '')
      )
      .call((grid) => {
        grid.select('.domain').remove();
        grid
          .selectAll('line')
          .attr('stroke', '#e2e8f0')
          .attr('stroke-dasharray', '3,3');
      });

    // Zero-grade baseline
    const zeroY = yGrade(0);
    g.append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', zeroY)
      .attr('y2', zeroY)
      .attr('stroke', '#64748b')
      .attr('stroke-width', 1.25)
      .attr('stroke-dasharray', '4,3');

    // Diverging Incline (+) / Decline (-) Grade % Bars
    const barsGroup = g.append('g').attr('class', 'd3-grade-bars');

    barsGroup
      .selectAll('rect')
      .data(kmCorrelations)
      .join('rect')
      .attr('x', (d) => x(`Km ${d.kmIndex}`) ?? 0)
      .attr('width', x.bandwidth())
      .attr('y', (d) => (d.avgGradePct >= 0 ? yGrade(d.avgGradePct) : zeroY))
      .attr('height', (d) => Math.max(3, Math.abs(yGrade(d.avgGradePct) - zeroY)))
      .attr('rx', 3)
      .attr('fill', (d) => {
        if (d.avgGradePct >= 3.0) return '#e11d48'; // steep climb
        if (d.avgGradePct >= 0.8) return '#f59e0b'; // incline
        if (d.avgGradePct <= -3.0) return '#2563eb'; // steep descent
        if (d.avgGradePct <= -0.8) return '#06b6d4'; // decline
        return '#94a3b8'; // flat
      })
      .attr('fill-opacity', (d) =>
        selectedKmIndex === null || selectedKmIndex === d.kmIndex ? 0.78 : 0.28
      )
      .attr('stroke', (d) =>
        selectedKmIndex === d.kmIndex ? '#0f172a' : 'transparent'
      )
      .attr('stroke-width', (d) => (selectedKmIndex === d.kmIndex ? 2 : 0))
      .style('cursor', onSelectKm ? 'pointer' : 'default')
      .on('mouseenter', (_ev, d) => setHoveredKm(d))
      .on('mouseleave', () => setHoveredKm(null))
      .on('click', (_ev, d) => onSelectKm?.(d.kmIndex));

    // Grade % value labels inside/above bars when space permits
    if (x.bandwidth() >= 24) {
      barsGroup
        .selectAll('text')
        .data(kmCorrelations)
        .join('text')
        .attr('x', (d) => (x(`Km ${d.kmIndex}`) ?? 0) + x.bandwidth() / 2)
        .attr('y', (d) =>
          d.avgGradePct >= 0
            ? Math.max(10, yGrade(d.avgGradePct) - 4)
            : Math.min(innerHeight - 4, yGrade(d.avgGradePct) + 11)
        )
        .attr('text-anchor', 'middle')
        .attr('font-family', 'JetBrains Mono, monospace')
        .attr('font-size', '9px')
        .attr('font-weight', '700')
        .attr('fill', (d) =>
          d.avgGradePct >= 0.8 ? '#92400e' : d.avgGradePct <= -0.8 ? '#0e7490' : '#475569'
        )
        .text((d) => `${d.avgGradePct >= 0 ? '+' : ''}${d.avgGradePct.toFixed(1)}%`);
    }

    // Optional Grade-Adjusted Speed (GAP) comparison curve
    if (showGapLine && kmCorrelations.length >= 2) {
      const gapLine = d3
        .line<PerKmUndulationCorrelation>()
        .x((d) => (x(`Km ${d.kmIndex}`) ?? 0) + x.bandwidth() / 2)
        .y((d) => ySpeed(d.gradeAdjustedSpeedKmh))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(kmCorrelations)
        .attr('fill', 'none')
        .attr('stroke', '#6366f1')
        .attr('stroke-width', 2)
        .attr('stroke-dasharray', '5,4')
        .attr('d', gapLine);
    }

    // Primary Actual Speed (km/h) line & area tint
    const speedStrokeHex = activityType === 'cycling' ? '#0284c7' : '#059669';
    if (kmCorrelations.length >= 2) {
      const speedLine = d3
        .line<PerKmUndulationCorrelation>()
        .x((d) => (x(`Km ${d.kmIndex}`) ?? 0) + x.bandwidth() / 2)
        .y((d) => ySpeed(d.speedKmh))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(kmCorrelations)
        .attr('fill', 'none')
        .attr('stroke', speedStrokeHex)
        .attr('stroke-width', 3)
        .attr('d', speedLine);
    }

    // Interactive Speed Dots per 1km
    g.append('g')
      .selectAll('circle')
      .data(kmCorrelations)
      .join('circle')
      .attr('cx', (d) => (x(`Km ${d.kmIndex}`) ?? 0) + x.bandwidth() / 2)
      .attr('cy', (d) => ySpeed(d.speedKmh))
      .attr('r', (d) => (selectedKmIndex === d.kmIndex ? 6.5 : 4.5))
      .attr('fill', (d) => (selectedKmIndex === d.kmIndex ? '#f59e0b' : speedStrokeHex))
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 2)
      .style('cursor', onSelectKm ? 'pointer' : 'default')
      .on('mouseenter', (_ev, d) => setHoveredKm(d))
      .on('mouseleave', () => setHoveredKm(null))
      .on('click', (_ev, d) => onSelectKm?.(d.kmIndex));

    // Bottom X Axis (Km 1, Km 2, ...)
    const step = kmCorrelations.length > 14 ? Math.ceil(kmCorrelations.length / 10) : 1;
    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(
        d3
          .axisBottom(x)
          .tickValues(
            kmCorrelations
              .filter((_, idx) => idx % step === 0 || idx === kmCorrelations.length - 1)
              .map((d) => `Km ${d.kmIndex}`)
          )
      )
      .call((ax) => {
        ax.select('.domain').attr('stroke', '#cbd5e1');
        ax.selectAll('line').attr('stroke', '#cbd5e1');
        ax.selectAll('text')
          .attr('font-family', 'JetBrains Mono, monospace')
          .attr('font-size', '10px')
          .attr('fill', '#475569');
      });

    // Left Y Axis: Incline / Decline Grade %
    g.append('g')
      .call(
        d3
          .axisLeft(yGrade)
          .ticks(5)
          .tickFormat((val) => {
            const num = Number(val);
            return `${num > 0 ? '+' : ''}${num.toFixed(1)}%`;
          })
      )
      .call((ax) => {
        ax.select('.domain').attr('stroke', '#cbd5e1');
        ax.selectAll('line').attr('stroke', '#cbd5e1');
        ax.selectAll('text')
          .attr('font-family', 'JetBrains Mono, monospace')
          .attr('font-size', '10px')
          .attr('fill', '#b45309');
      });

    // Right Y Axis: Speed (km/h)
    g.append('g')
      .attr('transform', `translate(${innerWidth},0)`)
      .call(
        d3
          .axisRight(ySpeed)
          .ticks(5)
          .tickFormat((val) => `${Number(val).toFixed(0)} kph`)
      )
      .call((ax) => {
        ax.select('.domain').attr('stroke', '#cbd5e1');
        ax.selectAll('line').attr('stroke', '#cbd5e1');
        ax.selectAll('text')
          .attr('font-family', 'JetBrains Mono, monospace')
          .attr('font-size', '10px')
          .attr('fill', speedStrokeHex);
      });
  }, [kmCorrelations, chartWidth, selectedKmIndex, activityType, showGapLine, compact, onSelectKm]);

  if (kmCorrelations.length === 0) return null;

  const activeFocusKm =
    hoveredKm ||
    (selectedKmIndex !== null
      ? kmCorrelations.find((k) => k.kmIndex === selectedKmIndex) || null
      : null);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-slate-500 font-bold">
            <BarChart3 className="h-3.5 w-3.5 text-amber-600" />
            <span>D3.js Undulation vs Speed Correlation</span>
          </div>
          <h4 className="text-sm font-bold text-slate-900 mt-0.5">
            {title || 'Incline / Decline Grade (%) Alongside Speed (km/h) per 1km'}
          </h4>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-500 inline-block" />
            <span>Incline +%</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-cyan-500 inline-block" />
            <span>Decline -%</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className={`h-0.5 w-4 inline-block ${
                activityType === 'cycling' ? 'bg-sky-600' : 'bg-emerald-600'
              }`}
            />
            <span>Speed (km/h)</span>
          </span>
          <button
            type="button"
            onClick={() => setShowGapLine((v) => !v)}
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold cursor-pointer ${
              showGapLine
                ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                : 'border-slate-200 bg-slate-50 text-slate-500'
            }`}
          >
            <TrendingUp className="h-2.5 w-2.5" />
            <span>GAP Effort</span>
          </button>
        </div>
      </div>

      {/* Quantitative Undulation Impact Summary */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-700 tabular-nums border-y border-slate-100 py-1.5">
        {stats.slopeKmhPerPct !== null && (
          <span>
            Grade Sensitivity:{' '}
            <strong className="text-slate-900">
              {stats.slopeKmhPerPct > 0 ? '+' : ''}
              {stats.slopeKmhPerPct.toFixed(2)} km/h
            </strong>{' '}
            per +1% slope
            {stats.pearsonR !== null ? ` (r = ${stats.pearsonR})` : ''}
          </span>
        )}
        {stats.climbAvgKmh !== null && (
          <span className="inline-flex items-center gap-1 text-amber-800">
            <ArrowUpRight className="h-3 w-3" />
            Climbs avg <strong>{stats.climbAvgKmh.toFixed(1)} km/h</strong>
          </span>
        )}
        {stats.descentAvgKmh !== null && (
          <span className="inline-flex items-center gap-1 text-sky-800">
            <ArrowDownRight className="h-3 w-3" />
            Descents avg <strong>{stats.descentAvgKmh.toFixed(1)} km/h</strong>
          </span>
        )}
      </div>

      {/* Responsive D3 SVG Canvas */}
      <div ref={containerRef} className="w-full overflow-hidden">
        <svg ref={svgRef} className="w-full block select-none" />
      </div>

      {/* Interactive Hovered / Selected 1km Telemetry Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono tabular-nums">
        {activeFocusKm ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-slate-900 font-bold">
              <span>{activeFocusKm.label}</span>
              <span className="text-slate-300">·</span>
              <span
                className={
                  activeFocusKm.avgGradePct >= 0.8
                    ? 'text-amber-700'
                    : activeFocusKm.avgGradePct <= -0.8
                      ? 'text-sky-700'
                      : 'text-slate-700'
                }
              >
                {activeFocusKm.avgGradePct >= 0 ? '+' : ''}
                {activeFocusKm.avgGradePct.toFixed(1)}% ({activeFocusKm.terrainClassification})
              </span>
              <span className="text-slate-300">·</span>
              <span>
                +{activeFocusKm.ascentM}m / -{activeFocusKm.descentM}m
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-slate-800">
              <span>
                Speed: <strong>{activeFocusKm.speedKmh.toFixed(2)} km/h</strong>
              </span>
              <span>
                Split: <strong>{formatDurationHms(activeFocusKm.splitSeconds)}</strong> (
                {formatPaceMinPerKm(activeFocusKm.paceSecPerKm)})
              </span>
              <span className="text-indigo-800">
                GAP: <strong>{activeFocusKm.gradeAdjustedSpeedKmh.toFixed(1)} km/h</strong>
              </span>
              {activityType === 'cycling' && activeFocusKm.estimatedPowerWatts ? (
                <span className="text-amber-800">
                  <strong>{activeFocusKm.estimatedPowerWatts} W</strong>
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <span className="text-slate-500 font-sans">
            Hover or click any 1km bar/node in the D3 chart above to inspect exact grade % vs speed telemetry and isolate it on the 3D terrain map.
          </span>
        )}
      </div>
    </div>
  );
};
