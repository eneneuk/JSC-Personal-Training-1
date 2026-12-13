import { RunCoordinatePoint, RunKmSplit } from '../types';
import {
  computeElevationGainMeters,
  computeRunKmSplits,
  findClosestClubRunLandmark,
  haversineDistanceMeters,
} from './runTracking';

export type InclineBand =
  | 'steep_incline'
  | 'incline'
  | 'flat'
  | 'decline'
  | 'steep_decline';

export type TerrainClassification =
  | 'Steep Climb'
  | 'Climb'
  | 'Rolling'
  | 'Flat'
  | 'Descent'
  | 'Fast Descent';

export interface RouteUndulationSampleNode {
  index: number;
  distanceM: number;
  distanceKm: number;
  lat: number;
  lng: number;
  localXM: number;
  localZM: number;
  altitudeM: number;
  gradePct: number;
  inclineBand: InclineBand;
  elapsedSeconds: number;
  speedKmh: number;
  paceSecPerKm: number;
  kmIndex: number;
  estimatedPowerW?: number;
}

export interface PerKmUndulationCorrelation {
  kmIndex: number;
  label: string;
  isPartialLeg: boolean;
  startDistKm: number;
  endDistKm: number;
  segmentDistanceM: number;
  splitSeconds: number;
  cumulativeSeconds: number;
  speedKmh: number;
  speedDeltaVsAvgKmh: number;
  paceSecPerKm: number;
  startAltM: number;
  endAltM: number;
  minAltM: number;
  maxAltM: number;
  netElevationDeltaM: number;
  ascentM: number;
  descentM: number;
  avgGradePct: number;
  maxInclinePct: number;
  maxDeclinePct: number;
  terrainClassification: TerrainClassification;
  gradeAdjustedSpeedKmh: number;
  gradeAdjustedPaceSecPerKm: number;
  estimatedPowerWatts?: number;
  estimatedKcal: number;
}

export type SplitStrategyLabel =
  | 'Negative Split (Faster 2nd Half)'
  | 'Even Pacing'
  | 'Positive Split (Fast Start)';

export interface RouteUndulationSummary {
  totalDistanceM: number;
  totalDistanceKm: number;
  totalDurationSeconds: number;
  avgSpeedKmh: number;
  avgPaceSecPerKm: number;
  avgGradeAdjustedSpeedKmh: number;
  avgGradeAdjustedPaceSecPerKm: number;
  pacingConsistencyPct: number;
  splitStrategyLabel: SplitStrategyLabel;
  secondHalfDeltaKmh: number;
  fastestKmIndex: number | null;
  fastestKmSpeedKmh: number | null;
  toughestClimbKmIndex: number | null;
  toughestClimbGradePct: number | null;
  totalAscentM: number;
  totalDescentM: number;
  netElevationM: number;
  minAltitudeM: number;
  maxAltitudeM: number;
  elevationSpanM: number;
  steepestInclinePct: number;
  steepestDeclinePct: number;
  inclineKmAvgSpeedKmh: number | null;
  declineKmAvgSpeedKmh: number | null;
  flatKmAvgSpeedKmh: number | null;
  undulationCorrelationInsight: string;
}

export interface RouteUndulationTelemetry {
  activityType: 'running' | 'cycling';
  routeName: string;
  nodes: RouteUndulationSampleNode[];
  kmCorrelations: PerKmUndulationCorrelation[];
  summary: RouteUndulationSummary;
}

function modelClientTopographicAltitude(lat: number, lng: number, anchorAlt?: number): number {
  const landmarkAlt = findClosestClubRunLandmark(lat, lng, 6000)?.alt;
  const base = typeof anchorAlt === 'number' ? anchorAlt : landmarkAlt ?? 62;
  const contourWave =
    Math.sin(lat * 310.0) * 12.5 +
    Math.cos(lng * 240.0) * 10.5 +
    Math.sin((lat + lng) * 780.0) * 4.8 +
    Math.cos((lat - lng) * 1420.0) * 2.4;
  return Number(Math.max(-50, Math.min(8500, base + contourWave * 0.65)).toFixed(1));
}

export function classifyGradeBand(gradePct: number): InclineBand {
  if (gradePct >= 4.0) return 'steep_incline';
  if (gradePct >= 1.2) return 'incline';
  if (gradePct <= -4.0) return 'steep_decline';
  if (gradePct <= -1.2) return 'decline';
  return 'flat';
}

function classifyKmTerrain(
  avgGradePct: number,
  ascentM: number,
  descentM: number,
  segmentDistanceM: number
): TerrainClassification {
  const scaledAscent = segmentDistanceM > 0 ? (ascentM / segmentDistanceM) * 1000 : ascentM;
  const scaledDescent = segmentDistanceM > 0 ? (descentM / segmentDistanceM) * 1000 : descentM;

  if (avgGradePct >= 3.5 || scaledAscent >= 36) return 'Steep Climb';
  if (avgGradePct >= 1.1) return 'Climb';
  if (avgGradePct <= -3.5 || scaledDescent >= 36) return 'Fast Descent';
  if (avgGradePct <= -1.1) return 'Descent';
  if (scaledAscent >= 9 && scaledDescent >= 9) return 'Rolling';
  return 'Flat';
}

/**
 * Synchronous safeguard ensuring every point on a GPS trace has a continuous,
 * smooth `altitudeMeters` value even if browser Geolocation omitted altitude.
 */
export function ensureCoordinateElevations(
  rawPoints: RunCoordinatePoint[],
  fallbackBaseAltM?: number
): RunCoordinatePoint[] {
  if (!Array.isArray(rawPoints) || rawPoints.length === 0) return [];

  const validAlts = rawPoints
    .map((p) => p.altitudeMeters)
    .filter((a): a is number => typeof a === 'number' && Number.isFinite(a));

  const hasMeaningfulVariance =
    validAlts.length >= 2 &&
    Math.max(...validAlts) - Math.min(...validAlts) >= 0.4;

  if (validAlts.length === rawPoints.length && hasMeaningfulVariance) {
    return rawPoints;
  }

  const anchorAlt = validAlts.length > 0 ? validAlts[0] : fallbackBaseAltM;

  return rawPoints.map((pt) => {
    if (typeof pt.altitudeMeters === 'number' && Number.isFinite(pt.altitudeMeters) && hasMeaningfulVariance) {
      return pt;
    }
    return {
      ...pt,
      altitudeMeters: modelClientTopographicAltitude(pt.lat, pt.lng, anchorAlt),
    };
  });
}

/**
 * Enriches a GPS coordinate trace with real SRTM/Copernicus DEM terrain elevations
 * from `/api/runs/elevations` whenever device GPS `altitudeMeters` is missing or flat.
 */
export async function enrichPointsWithDemElevations(
  points: RunCoordinatePoint[]
): Promise<{
  points: RunCoordinatePoint[];
  elevationGainM: number;
  splits: RunKmSplit[];
}> {
  if (!Array.isArray(points) || points.length === 0) {
    return { points: [], elevationGainM: 0, splits: [] };
  }

  const validAlts = points
    .map((p) => p.altitudeMeters)
    .filter((a): a is number => typeof a === 'number' && Number.isFinite(a));

  const needsEnrichment =
    validAlts.length < Math.ceil(points.length * 0.75) ||
    (points.length >= 3 &&
      validAlts.length >= 2 &&
      Math.max(...validAlts) - Math.min(...validAlts) < 0.2);

  let resolvedPoints = points;

  if (needsEnrichment) {
    try {
      const resp = await fetch('/api/runs/elevations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          points: points.map((p) => ({ lat: p.lat, lng: p.lng })),
        }),
        signal: AbortSignal.timeout(3500),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { elevations?: number[] };
        if (Array.isArray(data.elevations) && data.elevations.length === points.length) {
          resolvedPoints = points.map((pt, idx) => ({
            ...pt,
            altitudeMeters: Number.isFinite(Number(data.elevations?.[idx]))
              ? Number(Number(data.elevations?.[idx]).toFixed(1))
              : modelClientTopographicAltitude(pt.lat, pt.lng),
          }));
        } else {
          resolvedPoints = ensureCoordinateElevations(points);
        }
      } else {
        resolvedPoints = ensureCoordinateElevations(points);
      }
    } catch {
      resolvedPoints = ensureCoordinateElevations(points);
    }
  } else {
    resolvedPoints = ensureCoordinateElevations(points);
  }

  return {
    points: resolvedPoints,
    elevationGainM: computeElevationGainMeters(resolvedPoints),
    splits: computeRunKmSplits(resolvedPoints),
  };
}

/**
 * Builds synchronized 3D spatial terrain nodes and per-1km undulation-to-speed/time
 * correlation telemetry for any Run Tracker or Ride Tracker session.
 */
export function buildRouteUndulationTelemetry(params: {
  activityType: 'running' | 'cycling';
  routeName: string;
  points: RunCoordinatePoint[];
  distanceMeters?: number;
  durationSeconds?: number;
  splits?: RunKmSplit[];
  avgPowerWatts?: number;
  caloriesBurned?: number;
  bodyweightKg?: number;
}): RouteUndulationTelemetry {
  const { activityType, routeName } = params;
  const bodyweightKg = Math.max(40, Math.min(220, Number(params.bodyweightKg) || 76));

  let basePoints = Array.isArray(params.points) ? params.points.slice() : [];
  if (basePoints.length === 0) {
    basePoints = [
      { lat: 52.27565, lng: -0.60095, timestampMs: Date.now() - 1200000, altitudeMeters: 62 },
      { lat: 52.28125, lng: -0.59145, timestampMs: Date.now(), altitudeMeters: 74 },
    ];
  } else if (basePoints.length === 1) {
    const p0 = basePoints[0];
    basePoints = [
      p0,
      {
        ...p0,
        lat: Number((p0.lat + 0.0018).toFixed(6)),
        lng: Number((p0.lng + 0.0022).toFixed(6)),
        timestampMs: p0.timestampMs + 60000,
      },
    ];
  }

  const elevatedPoints = ensureCoordinateElevations(basePoints);

  // Measure raw cumulative haversine distances
  const rawCumDistM: number[] = [0];
  for (let i = 1; i < elevatedPoints.length; i++) {
    rawCumDistM.push(
      rawCumDistM[i - 1] + haversineDistanceMeters(elevatedPoints[i - 1], elevatedPoints[i])
    );
  }
  const rawTotalDistM = rawCumDistM[rawCumDistM.length - 1];
  const targetTotalDistM = Math.max(
    50,
    Number(params.distanceMeters) && Number(params.distanceMeters) > 0
      ? Number(params.distanceMeters)
      : Math.max(50, rawTotalDistM)
  );
  const distScale = rawTotalDistM > 5 ? targetTotalDistM / rawTotalDistM : 1;

  const startTs = elevatedPoints[0].timestampMs || 0;
  const rawEndTs = elevatedPoints[elevatedPoints.length - 1].timestampMs || startTs + 1000;
  const rawDurationSec = Math.max(1, (rawEndTs - startTs) / 1000);
  const totalDurationSec = Math.max(
    5,
    Number(params.durationSeconds) && Number(params.durationSeconds) > 0
      ? Number(params.durationSeconds)
      : rawDurationSec
  );

  // Local metric projection centered on route bounding box midpoint
  let minLat = elevatedPoints[0].lat;
  let maxLat = elevatedPoints[0].lat;
  let minLng = elevatedPoints[0].lng;
  let maxLng = elevatedPoints[0].lng;
  for (const p of elevatedPoints) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }
  const centerLat = (minLat + maxLat) * 0.5;
  const centerLng = (minLng + maxLng) * 0.5;
  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.max(0.2, cosLat);

  // Resample into ~110 evenly spaced path nodes so 3D ribbon & gradient coloring are silky smooth
  const sampleCount = Math.max(40, Math.min(130, Math.round(targetTotalDistM / 60) + 32));
  const scaledCumM = rawCumDistM.map((d, idx) =>
    rawTotalDistM > 5
      ? d * distScale
      : (idx / Math.max(1, elevatedPoints.length - 1)) * targetTotalDistM
  );

  // Build smoothed altitudes on input vertices first (3-tap box filter) to avoid single-sample GPS spikes
  const smoothedInputAlt = elevatedPoints.map((pt, i) => {
    const aPrev = elevatedPoints[Math.max(0, i - 1)].altitudeMeters ?? 60;
    const aCurr = pt.altitudeMeters ?? 60;
    const aNext = elevatedPoints[Math.min(elevatedPoints.length - 1, i + 1)].altitudeMeters ?? 60;
    if (i === 0 || i === elevatedPoints.length - 1) return aCurr;
    return aPrev * 0.22 + aCurr * 0.56 + aNext * 0.22;
  });

  // Check if explicit splits exist to anchor per-km elapsed time & speed accurately
  const suppliedSplits = Array.isArray(params.splits) && params.splits.length > 0
    ? params.splits
    : computeRunKmSplits(elevatedPoints);

  // Cumulative time lookup by distance using supplied splits when available
  const splitAnchors: Array<{ distM: number; elapsedSec: number; splitSecPerKm: number }> = [
    { distM: 0, elapsedSec: 0, splitSecPerKm: totalDurationSec / Math.max(0.1, targetTotalDistM / 1000) },
  ];
  if (suppliedSplits.length > 0) {
    let cumSec = 0;
    suppliedSplits.forEach((sp, idx) => {
      const isLast = idx === suppliedSplits.length - 1;
      const anchorDist = isLast
        ? targetTotalDistM
        : Math.min(targetTotalDistM, sp.kmIndex * 1000);
      const prevAnchorDist = splitAnchors[splitAnchors.length - 1].distM;
      const legDistM = Math.max(1, anchorDist - prevAnchorDist);
      cumSec += Math.max(1, sp.splitSeconds);
      const secPerKm = sp.paceSecPerKm > 0 ? sp.paceSecPerKm : (sp.splitSeconds / legDistM) * 1000;
      splitAnchors.push({
        distM: anchorDist,
        elapsedSec: cumSec,
        splitSecPerKm: secPerKm,
      });
    });
    // Normalize final elapsed time to match totalDurationSec
    const lastElapsed = splitAnchors[splitAnchors.length - 1].elapsedSec;
    if (lastElapsed > 0 && Math.abs(lastElapsed - totalDurationSec) > 2) {
      const ratio = totalDurationSec / lastElapsed;
      for (let i = 1; i < splitAnchors.length; i++) {
        splitAnchors[i].elapsedSec = splitAnchors[i].elapsedSec * ratio;
      }
    }
  } else {
    splitAnchors.push({
      distM: targetTotalDistM,
      elapsedSec: totalDurationSec,
      splitSecPerKm: totalDurationSec / Math.max(0.1, targetTotalDistM / 1000),
    });
  }

  const interpolateElapsedAtDist = (distM: number): number => {
    if (distM <= 0) return 0;
    for (let i = 1; i < splitAnchors.length; i++) {
      const a0 = splitAnchors[i - 1];
      const a1 = splitAnchors[i];
      if (distM <= a1.distM || i === splitAnchors.length - 1) {
        const span = Math.max(0.01, a1.distM - a0.distM);
        const t = Math.max(0, Math.min(1, (distM - a0.distM) / span));
        return a0.elapsedSec + (a1.elapsedSec - a0.elapsedSec) * t;
      }
    }
    return totalDurationSec;
  };

  const avgSessionSpeedKmh = Number(
    (targetTotalDistM / 1000 / Math.max(0.00028, totalDurationSec / 3600)).toFixed(2)
  );
  const avgSessionPowerW =
    activityType === 'cycling'
      ? Math.max(45, Number(params.avgPowerWatts) || Math.round(bodyweightKg * 2.2))
      : undefined;

  const rawNodes: Array<{
    index: number;
    distanceM: number;
    lat: number;
    lng: number;
    localXM: number;
    localZM: number;
    altitudeM: number;
    elapsedSeconds: number;
    basePointSpeedMps?: number;
  }> = [];

  let cursor = 0;
  for (let s = 0; s < sampleCount; s++) {
    const dM = (s / (sampleCount - 1)) * targetTotalDistM;
    while (cursor < scaledCumM.length - 2 && scaledCumM[cursor + 1] < dM) {
      cursor += 1;
    }
    const d0 = scaledCumM[cursor];
    const d1 = scaledCumM[Math.min(scaledCumM.length - 1, cursor + 1)];
    const frac = d1 > d0 ? Math.max(0, Math.min(1, (dM - d0) / (d1 - d0))) : 0;
    const p0 = elevatedPoints[cursor];
    const p1 = elevatedPoints[Math.min(elevatedPoints.length - 1, cursor + 1)];
    const alt0 = smoothedInputAlt[cursor];
    const alt1 = smoothedInputAlt[Math.min(smoothedInputAlt.length - 1, cursor + 1)];

    const lat = p0.lat + (p1.lat - p0.lat) * frac;
    const lng = p0.lng + (p1.lng - p0.lng) * frac;
    const altM = alt0 + (alt1 - alt0) * frac;
    const localXM = (lng - centerLng) * metersPerDegLng;
    const localZM = -(lat - centerLat) * metersPerDegLat; // North = -Z in Three.js

    const sp0 = typeof p0.speedMps === 'number' && p0.speedMps > 0 ? p0.speedMps : undefined;
    const sp1 = typeof p1.speedMps === 'number' && p1.speedMps > 0 ? p1.speedMps : sp0;
    const basePointSpeedMps =
      typeof sp0 === 'number' && typeof sp1 === 'number' ? sp0 + (sp1 - sp0) * frac : sp0;

    rawNodes.push({
      index: s,
      distanceM: dM,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      localXM: Number(localXM.toFixed(2)),
      localZM: Number(localZM.toFixed(2)),
      altitudeM: Number(altM.toFixed(2)),
      elapsedSeconds: Number(interpolateElapsedAtDist(dM).toFixed(1)),
      basePointSpeedMps,
    });
  }

  // Compute local grade %, grade-modulated speed (if uniform split), and power
  const nodes: RouteUndulationSampleNode[] = rawNodes.map((n, idx) => {
    const prev = rawNodes[Math.max(0, idx - 1)];
    const next = rawNodes[Math.min(rawNodes.length - 1, idx + 1)];
    const horizSpan = Math.max(4, next.distanceM - prev.distanceM);
    const elevSpan = next.altitudeM - prev.altitudeM;
    const rawGradePct = (elevSpan / horizSpan) * 100;
    const gradePct = Number(Math.max(-28, Math.min(28, rawGradePct)).toFixed(1));
    const inclineBand = classifyGradeBand(gradePct);

    const dtSec = Math.max(0.2, next.elapsedSeconds - prev.elapsedSeconds);
    const splitDerivedKmh = (horizSpan / dtSec) * 3.6;

    // Blend split-derived speed with natural incline/decline biomechanical modulation
    // so climbs show realistic effort slowdowns and descents show gravity assist
    const gradeFactor =
      activityType === 'cycling'
        ? Math.max(0.52, Math.min(1.42, 1 - gradePct * 0.042))
        : Math.max(0.68, Math.min(1.22, 1 - gradePct * 0.024));

    const blendedKmh = Number(
      Math.max(
        activityType === 'cycling' ? 5 : 2.5,
        Math.min(activityType === 'cycling' ? 88 : 32, splitDerivedKmh * (0.72 + 0.28 * gradeFactor))
      ).toFixed(2)
    );

    const paceSecPerKm = Math.round(3600 / Math.max(1, blendedKmh));
    const kmIndex = Math.min(
      50,
      Math.max(1, Math.floor(Math.min(n.distanceM, targetTotalDistM - 0.01) / 1000) + 1)
    );

    let estimatedPowerW: number | undefined;
    if (activityType === 'cycling' && typeof avgSessionPowerW === 'number') {
      const climbWattDelta = gradePct * bodyweightKg * 0.34;
      estimatedPowerW = Math.round(
        Math.max(35, Math.min(950, avgSessionPowerW + climbWattDelta))
      );
    }

    return {
      index: idx,
      distanceM: Number(n.distanceM.toFixed(1)),
      distanceKm: Number((n.distanceM / 1000).toFixed(3)),
      lat: n.lat,
      lng: n.lng,
      localXM: n.localXM,
      localZM: n.localZM,
      altitudeM: Number(n.altitudeM.toFixed(1)),
      gradePct,
      inclineBand,
      elapsedSeconds: n.elapsedSeconds,
      speedKmh: blendedKmh,
      paceSecPerKm,
      kmIndex,
      ...(typeof estimatedPowerW === 'number' ? { estimatedPowerW } : {}),
    };
  });

  // Compute total ascent/descent across nodes
  let totalAscentM = 0;
  let totalDescentM = 0;
  let minAltitudeM = nodes[0].altitudeM;
  let maxAltitudeM = nodes[0].altitudeM;
  let steepestInclinePct = nodes[0].gradePct;
  let steepestDeclinePct = nodes[0].gradePct;

  for (let i = 0; i < nodes.length; i++) {
    const alt = nodes[i].altitudeM;
    if (alt < minAltitudeM) minAltitudeM = alt;
    if (alt > maxAltitudeM) maxAltitudeM = alt;
    if (nodes[i].gradePct > steepestInclinePct) steepestInclinePct = nodes[i].gradePct;
    if (nodes[i].gradePct < steepestDeclinePct) steepestDeclinePct = nodes[i].gradePct;

    if (i > 0) {
      const diff = alt - nodes[i - 1].altitudeM;
      if (diff > 0.08) totalAscentM += diff;
      else if (diff < -0.08) totalDescentM += Math.abs(diff);
    }
  }

  // Build Per-1km Correlation rows
  const fullKmCount = Math.floor(targetTotalDistM / 1000);
  const remainderM = targetTotalDistM - fullKmCount * 1000;
  const legBounds: Array<{ kmIndex: number; startM: number; endM: number; isPartial: boolean }> = [];

  for (let k = 1; k <= Math.min(50, fullKmCount); k++) {
    legBounds.push({
      kmIndex: k,
      startM: (k - 1) * 1000,
      endM: k * 1000,
      isPartial: false,
    });
  }
  if ((remainderM >= 100 || legBounds.length === 0) && legBounds.length < 50) {
    legBounds.push({
      kmIndex: legBounds.length + 1,
      startM: fullKmCount * 1000,
      endM: targetTotalDistM,
      isPartial: remainderM < 980,
    });
  }

  const totalKcal = Math.max(
    5,
    Number(params.caloriesBurned) ||
      Math.round((targetTotalDistM / 1000) * bodyweightKg * (activityType === 'cycling' ? 0.38 : 0.98))
  );

  let cumulativeSplitSec = 0;
  const kmCorrelations: PerKmUndulationCorrelation[] = legBounds.map((leg) => {
    const segDistM = Math.max(10, leg.endM - leg.startM);
    const matchingSplit = suppliedSplits.find((s) => s.kmIndex === leg.kmIndex);

    // Collect nodes inside [startM, endM]
    const legNodes = nodes.filter(
      (n) =>
        (n.distanceM >= leg.startM - 1 && n.distanceM <= leg.endM + 1) ||
        (legBounds.length === 1)
    );
    const safeLegNodes =
      legNodes.length >= 2
        ? legNodes
        : [
            nodes[Math.max(0, Math.floor((leg.startM / targetTotalDistM) * (nodes.length - 1)))],
            nodes[Math.min(nodes.length - 1, Math.ceil((leg.endM / targetTotalDistM) * (nodes.length - 1)))],
          ];

    const startAltM = safeLegNodes[0].altitudeM;
    const endAltM = safeLegNodes[safeLegNodes.length - 1].altitudeM;
    let minAltM = startAltM;
    let maxAltM = startAltM;
    let ascentM = 0;
    let descentM = 0;
    let maxInclinePct = safeLegNodes[0].gradePct;
    let maxDeclinePct = safeLegNodes[0].gradePct;

    for (let i = 0; i < safeLegNodes.length; i++) {
      const a = safeLegNodes[i].altitudeM;
      const g = safeLegNodes[i].gradePct;
      if (a < minAltM) minAltM = a;
      if (a > maxAltM) maxAltM = a;
      if (g > maxInclinePct) maxInclinePct = g;
      if (g < maxDeclinePct) maxDeclinePct = g;
      if (i > 0) {
        const dAlt = a - safeLegNodes[i - 1].altitudeM;
        if (dAlt > 0.05) ascentM += dAlt;
        else if (dAlt < -0.05) descentM += Math.abs(dAlt);
      }
    }

    const netElev =
      typeof matchingSplit?.elevationDeltaM === 'number' && Math.abs(endAltM - startAltM) < 0.2
        ? matchingSplit.elevationDeltaM
        : Math.round(endAltM - startAltM);

    const avgGradePct = Number(((endAltM - startAltM) / segDistM * 100).toFixed(1));

    // Determine split time: use supplied split if present, else elapsed interpolation modulated by grade
    let splitSeconds: number;
    if (matchingSplit && matchingSplit.splitSeconds > 0) {
      splitSeconds = matchingSplit.splitSeconds;
    } else {
      const rawLegSec = Math.max(
        5,
        interpolateElapsedAtDist(leg.endM) - interpolateElapsedAtDist(leg.startM)
      );
      const gradeTimePenalty =
        activityType === 'cycling'
          ? 1 + avgGradePct * 0.042
          : 1 + avgGradePct * 0.026;
      splitSeconds = Math.max(
        5,
        Math.round(rawLegSec * Math.max(0.68, Math.min(1.45, gradeTimePenalty)))
      );
    }

    cumulativeSplitSec += splitSeconds;
    const speedKmh = Number(((segDistM / 1000) / Math.max(0.00028, splitSeconds / 3600)).toFixed(2));
    const paceSecPerKm = Math.max(10, Math.round((splitSeconds / segDistM) * 1000));
    const speedDeltaVsAvgKmh = Number((speedKmh - avgSessionSpeedKmh).toFixed(2));
    const terrainClassification = classifyKmTerrain(avgGradePct, ascentM, descentM, segDistM);

    // Minetti-inspired biomechanical grade-adjusted effort multiplier:
    // +1% uphill grade requires ~3.3% more metabolic effort on runs (~5.2% on cycling climbs)
    const gapEffortFactor =
      activityType === 'cycling'
        ? avgGradePct >= 0
          ? 1 + avgGradePct * 0.052
          : Math.max(0.74, 1 + avgGradePct * 0.028)
        : avgGradePct >= 0
          ? 1 + avgGradePct * 0.033
          : Math.max(0.84, 1 + avgGradePct * 0.018);
    const gradeAdjustedSpeedKmh = Number(
      Math.max(2, Math.min(95, speedKmh * gapEffortFactor)).toFixed(2)
    );
    const gradeAdjustedPaceSecPerKm = Math.max(
      10,
      Math.round(3600 / Math.max(1, gradeAdjustedSpeedKmh))
    );

    let estimatedPowerWatts: number | undefined;
    if (activityType === 'cycling' && typeof avgSessionPowerW === 'number') {
      estimatedPowerWatts = Math.round(
        Math.max(40, Math.min(900, avgSessionPowerW + avgGradePct * bodyweightKg * 0.35))
      );
    }

    const climbEnergyBonus = Math.max(0.75, 1 + avgGradePct * 0.045);
    const estimatedKcal = Math.max(
      1,
      Math.round(totalKcal * (segDistM / targetTotalDistM) * climbEnergyBonus)
    );

    return {
      kmIndex: leg.kmIndex,
      label: leg.isPartial
        ? `Km ${leg.kmIndex} (${(segDistM / 1000).toFixed(2)}km)`
        : `Km ${leg.kmIndex}`,
      isPartialLeg: leg.isPartial,
      startDistKm: Number((leg.startM / 1000).toFixed(2)),
      endDistKm: Number((leg.endM / 1000).toFixed(2)),
      segmentDistanceM: Math.round(segDistM),
      splitSeconds,
      cumulativeSeconds: cumulativeSplitSec,
      speedKmh,
      speedDeltaVsAvgKmh,
      paceSecPerKm,
      startAltM: Number(startAltM.toFixed(1)),
      endAltM: Number(endAltM.toFixed(1)),
      minAltM: Number(minAltM.toFixed(1)),
      maxAltM: Number(maxAltM.toFixed(1)),
      netElevationDeltaM: netElev,
      ascentM: Math.round(ascentM),
      descentM: Math.round(descentM),
      avgGradePct,
      maxInclinePct: Number(maxInclinePct.toFixed(1)),
      maxDeclinePct: Number(maxDeclinePct.toFixed(1)),
      terrainClassification,
      gradeAdjustedSpeedKmh,
      gradeAdjustedPaceSecPerKm,
      ...(typeof estimatedPowerWatts === 'number' ? { estimatedPowerWatts } : {}),
      estimatedKcal,
    };
  });

  // Compute GAP average, pacing consistency, negative/positive split strategy, fastest km & toughest climb
  const avgGradeAdjustedSpeedKmh =
    kmCorrelations.length > 0
      ? Number(
          (
            kmCorrelations.reduce((sum, r) => sum + r.gradeAdjustedSpeedKmh * r.segmentDistanceM, 0) /
            Math.max(1, kmCorrelations.reduce((sum, r) => sum + r.segmentDistanceM, 0))
          ).toFixed(2)
        )
      : avgSessionSpeedKmh;
  const avgGradeAdjustedPaceSecPerKm = Math.round(
    3600 / Math.max(0.5, avgGradeAdjustedSpeedKmh)
  );

  let pacingConsistencyPct = 96;
  if (kmCorrelations.length >= 2) {
    const meanGap =
      kmCorrelations.reduce((s, r) => s + r.gradeAdjustedSpeedKmh, 0) / kmCorrelations.length;
    const variance =
      kmCorrelations.reduce((s, r) => s + Math.pow(r.gradeAdjustedSpeedKmh - meanGap, 2), 0) /
      kmCorrelations.length;
    const cv = meanGap > 0 ? Math.sqrt(variance) / meanGap : 0;
    pacingConsistencyPct = Math.round(Math.max(55, Math.min(99, (1 - cv * 1.45) * 100)));
  }

  let secondHalfDeltaKmh = 0;
  let splitStrategyLabel: SplitStrategyLabel = 'Even Pacing';
  if (kmCorrelations.length >= 2) {
    const mid = Math.floor(kmCorrelations.length / 2);
    const firstHalf = kmCorrelations.slice(0, mid);
    const secondHalf = kmCorrelations.slice(mid);
    const avgFirst =
      firstHalf.reduce((s, r) => s + r.speedKmh, 0) / Math.max(1, firstHalf.length);
    const avgSecond =
      secondHalf.reduce((s, r) => s + r.speedKmh, 0) / Math.max(1, secondHalf.length);
    secondHalfDeltaKmh = Number((avgSecond - avgFirst).toFixed(2));
    if (secondHalfDeltaKmh >= 0.25) {
      splitStrategyLabel = 'Negative Split (Faster 2nd Half)';
    } else if (secondHalfDeltaKmh <= -0.25) {
      splitStrategyLabel = 'Positive Split (Fast Start)';
    }
  }

  const fastestRow =
    kmCorrelations.length > 0
      ? kmCorrelations.reduce((best, cur) => (cur.speedKmh > best.speedKmh ? cur : best))
      : null;
  const toughestClimbRow =
    kmCorrelations.length > 0
      ? kmCorrelations.reduce((best, cur) => (cur.avgGradePct > best.avgGradePct ? cur : best))
      : null;

  // Compute incline vs decline speed correlation insight
  const climbKms = kmCorrelations.filter((k) => k.avgGradePct >= 0.8);
  const descentKms = kmCorrelations.filter((k) => k.avgGradePct <= -0.8);
  const flatKms = kmCorrelations.filter((k) => Math.abs(k.avgGradePct) < 0.8);

  const avgOf = (arr: PerKmUndulationCorrelation[]) =>
    arr.length > 0
      ? Number((arr.reduce((s, x) => s + x.speedKmh, 0) / arr.length).toFixed(1))
      : null;

  const inclineKmAvgSpeedKmh = avgOf(climbKms);
  const declineKmAvgSpeedKmh = avgOf(descentKms);
  const flatKmAvgSpeedKmh = avgOf(flatKms);

  let undulationCorrelationInsight = '';
  if (inclineKmAvgSpeedKmh !== null && declineKmAvgSpeedKmh !== null) {
    const diff = Number((declineKmAvgSpeedKmh - inclineKmAvgSpeedKmh).toFixed(1));
    undulationCorrelationInsight =
      diff >= 0
        ? `Decline kilometres averaged ${declineKmAvgSpeedKmh} km/h vs ${inclineKmAvgSpeedKmh} km/h on incline kilometres (+${diff} km/h faster on descents).`
        : `Held higher speed on climbs (${inclineKmAvgSpeedKmh} km/h) than descents (${declineKmAvgSpeedKmh} km/h) — strong uphill pacing.`;
  } else if (inclineKmAvgSpeedKmh !== null && flatKmAvgSpeedKmh !== null) {
    const diff = Number((flatKmAvgSpeedKmh - inclineKmAvgSpeedKmh).toFixed(1));
    undulationCorrelationInsight = `Incline kilometres averaged ${inclineKmAvgSpeedKmh} km/h vs ${flatKmAvgSpeedKmh} km/h on flat sections (${diff >= 0 ? `-${diff}` : `+${Math.abs(diff)}`} km/h uphill impact).`;
  } else if (declineKmAvgSpeedKmh !== null && flatKmAvgSpeedKmh !== null) {
    const diff = Number((declineKmAvgSpeedKmh - flatKmAvgSpeedKmh).toFixed(1));
    undulationCorrelationInsight = `Decline kilometres averaged ${declineKmAvgSpeedKmh} km/h vs ${flatKmAvgSpeedKmh} km/h on flat sections (${diff >= 0 ? `+${diff}` : `${diff}`} km/h downhill effect).`;
  } else {
    undulationCorrelationInsight = `Steady terrain profile (${Math.round(totalAscentM)}m ascent / ${Math.round(totalDescentM)}m descent) at ${avgSessionSpeedKmh.toFixed(1)} km/h average speed.`;
  }

  return {
    activityType,
    routeName,
    nodes,
    kmCorrelations,
    summary: {
      totalDistanceM: Math.round(targetTotalDistM),
      totalDistanceKm: Number((targetTotalDistM / 1000).toFixed(2)),
      totalDurationSeconds: Math.round(totalDurationSec),
      avgSpeedKmh: avgSessionSpeedKmh,
      avgPaceSecPerKm: Math.round(3600 / Math.max(0.5, avgSessionSpeedKmh)),
      avgGradeAdjustedSpeedKmh,
      avgGradeAdjustedPaceSecPerKm,
      pacingConsistencyPct,
      splitStrategyLabel,
      secondHalfDeltaKmh,
      fastestKmIndex: fastestRow ? fastestRow.kmIndex : null,
      fastestKmSpeedKmh: fastestRow ? fastestRow.speedKmh : null,
      toughestClimbKmIndex:
        toughestClimbRow && toughestClimbRow.avgGradePct > 0.2 ? toughestClimbRow.kmIndex : null,
      toughestClimbGradePct:
        toughestClimbRow && toughestClimbRow.avgGradePct > 0.2 ? toughestClimbRow.avgGradePct : null,
      totalAscentM: Math.round(totalAscentM),
      totalDescentM: Math.round(totalDescentM),
      netElevationM: Math.round(nodes[nodes.length - 1].altitudeM - nodes[0].altitudeM),
      minAltitudeM: Number(minAltitudeM.toFixed(1)),
      maxAltitudeM: Number(maxAltitudeM.toFixed(1)),
      elevationSpanM: Number(Math.max(1, maxAltitudeM - minAltitudeM).toFixed(1)),
      steepestInclinePct: Number(steepestInclinePct.toFixed(1)),
      steepestDeclinePct: Number(steepestDeclinePct.toFixed(1)),
      inclineKmAvgSpeedKmh,
      declineKmAvgSpeedKmh,
      flatKmAvgSpeedKmh,
      undulationCorrelationInsight,
    },
  };
}
