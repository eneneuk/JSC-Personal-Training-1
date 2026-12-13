import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Gauge,
  Maximize2,
  Mountain,
  RefreshCw,
  Timer,
  X,
} from 'lucide-react';
import { RunCoordinatePoint, RunKmSplit, SessionFootageClip } from '../types';
import { formatDurationHms } from '../utils/runTracking';
import { buildRouteUndulationTelemetry } from '../utils/routeUndulationTelemetry';
import { Route3dUndulationViewer } from './Route3dUndulationViewer';

export interface Route3dOverviewCardProps {
  activityType: 'running' | 'cycling';
  routeName: string;
  subtitle?: string;
  points: RunCoordinatePoint[];
  distanceMeters: number;
  durationSeconds: number;
  splits?: RunKmSplit[];
  avgPowerWatts?: number;
  caloriesBurned?: number;
  bodyweightKg?: number;
  userId?: string | null;
  onCapture3dClip?: (clip: SessionFootageClip) => void;
  compact?: boolean;
}

function getSpeedStrokeHex(speedKmh: number, minSpeed: number, maxSpeed: number): string {
  const span = Math.max(0.5, maxSpeed - minSpeed);
  const t = Math.max(0, Math.min(1, (speedKmh - minSpeed) / span));
  if (t < 0.35) return '#fb923c';
  if (t < 0.7) return '#38bdf8';
  return '#34d399';
}

export const Route3dOverviewCard: React.FC<Route3dOverviewCardProps> = ({
  activityType,
  routeName,
  subtitle,
  points,
  distanceMeters,
  durationSeconds,
  splits,
  avgPowerWatts,
  caloriesBurned,
  bodyweightKg = 76,
  userId,
  onCapture3dClip,
  compact = false,
}) => {
  const overviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [is3dModalOpen, setIs3dModalOpen] = useState(false);
  const [focusedKmForModal, setFocusedKmForModal] = useState<number | null>(null);

  const telemetry = useMemo(
    () =>
      buildRouteUndulationTelemetry({
        activityType,
        routeName,
        points,
        distanceMeters,
        durationSeconds,
        splits,
        avgPowerWatts,
        caloriesBurned,
        bodyweightKg,
      }),
    [
      activityType,
      routeName,
      points,
      distanceMeters,
      durationSeconds,
      splits,
      avgPowerWatts,
      caloriesBurned,
      bodyweightKg,
    ]
  );

  // Render crisp isometric 3D overview image onto lightweight 2D canvas with 1km + speed markers
  useEffect(() => {
    const canvas = overviewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Studio dark backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#090f1d');
    bgGrad.addColorStop(1, '#111c33');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const nodes = telemetry.nodes;
    if (nodes.length < 2) return;

    let minX = nodes[0].localXM;
    let maxX = nodes[0].localXM;
    let minZ = nodes[0].localZM;
    let maxZ = nodes[0].localZM;
    let minAlt = nodes[0].altitudeM;
    let maxAlt = nodes[0].altitudeM;
    let minSpeed = nodes[0].speedKmh;
    let maxSpeed = nodes[0].speedKmh;

    for (const n of nodes) {
      if (n.localXM < minX) minX = n.localXM;
      if (n.localXM > maxX) maxX = n.localXM;
      if (n.localZM < minZ) minZ = n.localZM;
      if (n.localZM > maxZ) maxZ = n.localZM;
      if (n.altitudeM < minAlt) minAlt = n.altitudeM;
      if (n.altitudeM > maxAlt) maxAlt = n.altitudeM;
      if (n.speedKmh < minSpeed) minSpeed = n.speedKmh;
      if (n.speedKmh > maxSpeed) maxSpeed = n.speedKmh;
    }

    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;
    const spanXZ = Math.max(25, maxX - minX, maxZ - minZ);
    const elevSpan = Math.max(2, maxAlt - minAlt);

    const yaw = -0.62;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const pitchScaleZ = 0.52;
    const stageScale = (Math.min(w * 0.66, h * 0.76)) / 1.45;
    const centerScreenX = w * 0.5;
    const centerScreenY = h * 0.64;

    const projectIso = (nx: number, ny: number, nz: number): { sx: number; sy: number } => {
      const rx = nx * cosY - nz * sinY;
      const rz = nx * sinY + nz * cosY;
      return {
        sx: centerScreenX + rx * stageScale,
        sy: centerScreenY + rz * stageScale * pitchScaleZ - ny * (h * 0.28),
      };
    };

    // 1. Isometric 3D Plinth Deck & Perspective Grid
    const deckHalf = 0.66;
    const pTL = projectIso(-deckHalf, 0, -deckHalf);
    const pTR = projectIso(deckHalf, 0, -deckHalf);
    const pBR = projectIso(deckHalf, 0, deckHalf);
    const pBL = projectIso(-deckHalf, 0, deckHalf);

    // Extruded plinth skirt for 3D depth
    const plinthDepthPx = 14;
    ctx.fillStyle = '#070d19';
    ctx.beginPath();
    ctx.moveTo(pBL.sx, pBL.sy);
    ctx.lineTo(pBR.sx, pBR.sy);
    ctx.lineTo(pTR.sx, pTR.sy);
    ctx.lineTo(pTR.sx, pTR.sy + plinthDepthPx);
    ctx.lineTo(pBR.sx, pBR.sy + plinthDepthPx);
    ctx.lineTo(pBL.sx, pBL.sy + plinthDepthPx);
    ctx.closePath();
    ctx.fill();

    // Plinth top face
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pTL.sx, pTL.sy);
    ctx.lineTo(pTR.sx, pTR.sy);
    ctx.lineTo(pBR.sx, pBR.sy);
    ctx.lineTo(pBL.sx, pBL.sy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Grid lines on isometric deck
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.36)';
    ctx.lineWidth = 1;
    const gridDivs = 8;
    for (let g = 1; g < gridDivs; g++) {
      const u = -deckHalf + (g / gridDivs) * (deckHalf * 2);
      const a1 = projectIso(u, 0, -deckHalf);
      const a2 = projectIso(u, 0, deckHalf);
      ctx.beginPath();
      ctx.moveTo(a1.sx, a1.sy);
      ctx.lineTo(a2.sx, a2.sy);
      ctx.stroke();

      const b1 = projectIso(-deckHalf, 0, u);
      const b2 = projectIso(deckHalf, 0, u);
      ctx.beginPath();
      ctx.moveTo(b1.sx, b1.sy);
      ctx.lineTo(b2.sx, b2.sy);
      ctx.stroke();
    }

    // 2. Project route points (top elevated ribbon + datum floor shadow)
    const projectedPts = nodes.map((n) => {
      const nx = ((n.localXM - midX) / spanXZ) * 0.96;
      const nz = ((n.localZM - midZ) / spanXZ) * 0.96;
      const ny = 0.12 + ((n.altitudeM - minAlt) / elevSpan) * 0.78;
      return {
        top: projectIso(nx, ny, nz),
        floor: projectIso(nx, 0.01, nz),
        node: n,
      };
    });

    // 3. Extruded 3D Elevation Curtain Quads
    for (let i = 0; i < projectedPts.length - 1; i++) {
      const p0 = projectedPts[i];
      const p1 = projectedPts[i + 1];
      const strokeHex = getSpeedStrokeHex(p0.node.speedKmh, minSpeed, maxSpeed);

      ctx.fillStyle =
        strokeHex === '#34d399'
          ? 'rgba(52, 211, 153, 0.24)'
          : strokeHex === '#38bdf8'
            ? 'rgba(56, 189, 248, 0.24)'
            : 'rgba(251, 146, 60, 0.24)';
      ctx.beginPath();
      ctx.moveTo(p0.floor.sx, p0.floor.sy);
      ctx.lineTo(p0.top.sx, p0.top.sy);
      ctx.lineTo(p1.top.sx, p1.top.sy);
      ctx.lineTo(p1.floor.sx, p1.floor.sy);
      ctx.closePath();
      ctx.fill();
    }

    // 4. Elevated 3D Route Ribbon (speed-colored segments)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < projectedPts.length - 1; i++) {
      const p0 = projectedPts[i];
      const p1 = projectedPts[i + 1];
      ctx.strokeStyle = getSpeedStrokeHex(p0.node.speedKmh, minSpeed, maxSpeed);
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(p0.top.sx, p0.top.sy);
      ctx.lineTo(p1.top.sx, p1.top.sy);
      ctx.stroke();
    }

    // 5. 1km Milestone Speed Flags on the 3D Overview Image
    const kmRows = telemetry.kmCorrelations;
    const maxBadgesOnThumb = 8;
    const step = Math.max(1, Math.ceil(kmRows.length / maxBadgesOnThumb));

    kmRows.forEach((kmRow, idx) => {
      if (idx % step !== 0 && idx !== kmRows.length - 1) return;
      const midDistM = ((kmRow.startDistKm + kmRow.endDistKm) * 0.5) * 1000;
      let bestIdx = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < nodes.length; i++) {
        const d = Math.abs(nodes[i].distanceM - midDistM);
        if (d < bestDiff) {
          bestDiff = d;
          bestIdx = i;
        }
      }
      const anchor = projectedPts[bestIdx];
      const pinLift = idx % 2 === 0 ? 22 : 36;
      const flagX = anchor.top.sx;
      const flagY = Math.max(26, anchor.top.sy - pinLift);

      // Flag mast
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.8)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(anchor.top.sx, anchor.top.sy);
      ctx.lineTo(flagX, flagY);
      ctx.stroke();

      // Node dot on 3D ribbon
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(anchor.top.sx, anchor.top.sy, 3.6, 0, Math.PI * 2);
      ctx.fill();

      // Compact 1km + speed label box
      const tagText = `Km ${kmRow.kmIndex} · ${kmRow.speedKmh.toFixed(1)}kph`;
      ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      const tw = ctx.measureText(tagText).width + 12;
      const th = 19;
      const bx = Math.max(8, Math.min(w - tw - 8, flagX - tw * 0.5));
      const by = flagY - th;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = activityType === 'cycling' ? '#38bdf8' : '#34d399';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, th, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagText, bx + tw * 0.5, by + th * 0.52);
    });

    // Start & Finish beacons
    const pStart = projectedPts[0].top;
    const pEnd = projectedPts[projectedPts.length - 1].top;
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(pStart.sx, pStart.sy, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(pEnd.sx, pEnd.sy, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }, [telemetry, activityType]);

  const openInteractive3d = (kmIdx: number | null = null) => {
    setFocusedKmForModal(kmIdx);
    setIs3dModalOpen(true);
  };

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-sm">
        {/* Clickable 3D Overview Image */}
        <button
          type="button"
          onClick={() => openInteractive3d(null)}
          className="group relative block w-full text-left cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400"
          title="Click 3D Overview Image to rotate 360° in 3D and inspect each 1km speed"
        >
          <canvas
            ref={overviewCanvasRef}
            width={760}
            height={compact ? 230 : 280}
            className={`block w-full object-cover transition-transform duration-200 group-hover:scale-[1.01] ${
              compact ? 'h-48 sm:h-52' : 'h-56 sm:h-64'
            }`}
          />

          {/* Top-Left Route Title & Stats */}
          <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-start justify-between gap-2">
            <div className="rounded-lg border border-slate-700/90 bg-slate-950/90 px-2.5 py-1.5 max-w-[72%]">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold">
                <Mountain className="h-3 w-3 shrink-0" />
                <span>3D Terrain &amp; 1km Speed Overview</span>
              </div>
              <div className="truncate text-xs font-bold text-white mt-0.5">{routeName}</div>
              {subtitle && (
                <div className="truncate text-[10px] font-mono text-slate-400">{subtitle}</div>
              )}
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/70 bg-amber-400 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 shadow-md group-hover:bg-amber-300 transition-colors">
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Click to Rotate in 3D</span>
              <Maximize2 className="h-3 w-3" />
            </span>
          </div>

          {/* Bottom Summary Metrics Overlay */}
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/90 px-3 py-1.5 font-mono text-[11px] tabular-nums">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold text-white">
                {telemetry.summary.totalDistanceKm.toFixed(2)} km
              </span>
              <span className="inline-flex items-center gap-1 text-sky-300 font-bold">
                <Gauge className="h-3 w-3" />
                {telemetry.summary.avgSpeedKmh.toFixed(1)} km/h
              </span>
              <span className="inline-flex items-center gap-1 text-slate-300">
                <Timer className="h-3 w-3 text-amber-400" />
                {formatDurationHms(telemetry.summary.totalDurationSeconds)}
              </span>
              <span className="inline-flex items-center gap-0.5 text-amber-300">
                <ArrowUpRight className="h-3 w-3" />+{telemetry.summary.totalAscentM}m
              </span>
            </div>
            <span className="text-[10px] text-emerald-300 font-semibold">
              {telemetry.kmCorrelations.length} × 1km Speed Splits →
            </span>
          </div>
        </button>

        {/* Single-Line Scrollable 1km Speed Quick-Jump Strip */}
        <div className="border-t border-slate-800 bg-slate-900 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold shrink-0 mr-1">
            1km Speeds:
          </span>
          {telemetry.kmCorrelations.map((kmRow) => (
            <button
              key={kmRow.kmIndex}
              type="button"
              onClick={() => openInteractive3d(kmRow.kmIndex)}
              className="px-2 py-1 rounded-md border border-slate-700 bg-slate-950 hover:border-amber-400 hover:bg-slate-800 text-[11px] font-mono tabular-nums text-slate-200 shrink-0 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              title={`Open 3D view focused on Km ${kmRow.kmIndex} (${kmRow.speedKmh.toFixed(1)} km/h)`}
            >
              <span className="font-bold text-amber-300">Km {kmRow.kmIndex}</span>
              <span className="font-bold text-white">{kmRow.speedKmh.toFixed(1)} km/h</span>
              <span
                className={`text-[10px] ${
                  kmRow.netElevationDeltaM >= 2
                    ? 'text-amber-400'
                    : kmRow.netElevationDeltaM <= -2
                      ? 'text-emerald-400'
                      : 'text-slate-400'
                }`}
              >
                {kmRow.netElevationDeltaM >= 0 ? '+' : ''}
                {kmRow.netElevationDeltaM}m
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Interactive 360° 3D Rotation & Per-1km Speed Explorer Modal */}
      {is3dModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`Interactive 3D Route Rotation — ${routeName}`}
        >
          <div className="my-auto w-full max-w-6xl max-h-[94vh] overflow-y-auto rounded-2xl border border-slate-700 bg-white shadow-2xl">
            <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 px-4 py-3 text-white">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold">
                  Interactive 360° 3D Terrain Rotation · Per-1km Speed &amp; Undulation Explorer
                </div>
                <h3 className="truncate text-sm sm:text-base font-bold text-white">{routeName}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIs3dModalOpen(false)}
                className="min-h-10 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>Close 3D View</span>
              </button>
            </div>

            <Route3dUndulationViewer
              activityType={activityType}
              routeName={routeName}
              subtitle={subtitle}
              points={points}
              distanceMeters={distanceMeters}
              durationSeconds={durationSeconds}
              splits={splits}
              avgPowerWatts={avgPowerWatts}
              caloriesBurned={caloriesBurned}
              bodyweightKg={bodyweightKg}
              initialSelectedKmIndex={focusedKmForModal}
              initialAutoRotate={focusedKmForModal === null}
              userId={userId}
              onCapture3dClip={onCapture3dClip}
            />
          </div>
        </div>
      )}
    </>
  );
};
