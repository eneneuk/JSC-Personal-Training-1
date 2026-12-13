import {
  ActivityWeatherSnapshot,
  BLUEPRINT_CONSTRAINTS,
  RunCoordinatePoint,
  RunKmSplit,
  RunLogEntry,
  RunLogSource,
  sanitizeId,
} from '../types';
import { buildRegionalFallbackWeather } from './weatherClient';

const EARTH_RADIUS_METERS = 6371000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computeTotalDistanceMeters(points: RunCoordinatePoint[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistanceMeters(points[i - 1], points[i]);
  }
  return Math.round(total);
}

/**
 * Rejects noisy GPS points (low accuracy, sub-2.5m stationary jitter, or teleport spikes > 13 m/s).
 */
export function shouldAcceptGpsSample(
  prevPoint: RunCoordinatePoint | null,
  nextPoint: RunCoordinatePoint
): { accept: boolean; segmentMeters: number; speedMps: number } {
  if (
    typeof nextPoint.accuracyMeters === 'number' &&
    nextPoint.accuracyMeters > 65
  ) {
    return { accept: false, segmentMeters: 0, speedMps: 0 };
  }

  if (!prevPoint) {
    return {
      accept: true,
      segmentMeters: 0,
      speedMps: typeof nextPoint.speedMps === 'number' ? nextPoint.speedMps : 0,
    };
  }

  const dist = haversineDistanceMeters(prevPoint, nextPoint);
  const dtSec = Math.max(0.5, (nextPoint.timestampMs - prevPoint.timestampMs) / 1000);
  const speedMps = dist / dtSec;

  // Reject impossible teleport spikes (> ~47 km/h)
  if (speedMps > 13.0) {
    return { accept: false, segmentMeters: 0, speedMps: 0 };
  }

  // Filter GPS drift while standing still
  if (dist < 2.5) {
    return { accept: false, segmentMeters: 0, speedMps: 0 };
  }

  return { accept: true, segmentMeters: dist, speedMps };
}

export function computeElevationGainMeters(points: RunCoordinatePoint[]): number {
  if (points.length < 2) return 0;
  let gain = 0;
  let anchorAlt: number | null = null;
  for (const pt of points) {
    if (typeof pt.altitudeMeters !== 'number' || !Number.isFinite(pt.altitudeMeters)) continue;
    if (anchorAlt === null) {
      anchorAlt = pt.altitudeMeters;
      continue;
    }
    const diff = pt.altitudeMeters - anchorAlt;
    if (diff >= 1.5) {
      gain += diff;
      anchorAlt = pt.altitudeMeters;
    } else if (diff <= -1.5) {
      anchorAlt = pt.altitudeMeters;
    }
  }
  return Math.round(Math.max(0, Math.min(10000, gain)));
}

/**
 * ACSM-based running & brisk walking calorie estimation:
 * calories = MET * bodyweightKg * (durationSeconds / 3600)
 */
export function calculateRunCaloriesBurned(
  distanceMeters: number,
  durationSeconds: number,
  bodyweightKg: number
): number {
  const safeWeight = Math.max(30, Math.min(300, Number(bodyweightKg) || 75));
  const safeDurationSec = Math.max(0, durationSeconds);
  if (safeDurationSec === 0) return 0;

  const durationHours = safeDurationSec / 3600;
  const speedKmh = distanceMeters / 1000 / Math.max(0.001, durationHours);

  let met = 3.5;
  if (speedKmh < 5) {
    met = Math.max(2.5, 2.5 + (speedKmh / 5) * 1.3);
  } else if (speedKmh < 8) {
    met = 3.8 + ((speedKmh - 5) / 3) * 4.5;
  } else if (speedKmh < 12) {
    met = 8.3 + ((speedKmh - 8) / 4) * 3.5;
  } else if (speedKmh < 16) {
    met = 11.8 + ((speedKmh - 12) / 4) * 3.2;
  } else {
    met = Math.min(17.5, 15.0 + (speedKmh - 16) * 0.5);
  }

  return Math.round(met * safeWeight * durationHours);
}

export function computeRunKmSplits(points: RunCoordinatePoint[]): RunKmSplit[] {
  if (points.length < 2) return [];
  const splits: RunKmSplit[] = [];
  let cumulativeDist = 0;
  let nextKmTarget = 1000;
  let kmIndex = 1;
  let splitStartMs = points[0].timestampMs;
  let splitStartAlt = points[0].altitudeMeters;

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const segDist = haversineDistanceMeters(prev, curr);
    const prevCumDist = cumulativeDist;
    cumulativeDist += segDist;

    while (cumulativeDist >= nextKmTarget && segDist > 0 && kmIndex <= 50) {
      const overshootRatio = (nextKmTarget - prevCumDist) / segDist;
      const crossingMs =
        prev.timestampMs + overshootRatio * (curr.timestampMs - prev.timestampMs);
      const splitSec = Math.max(12, Math.round((crossingMs - splitStartMs) / 1000));

      let elevDelta: number | undefined;
      if (typeof splitStartAlt === 'number' && typeof curr.altitudeMeters === 'number') {
        const interpolatedAlt =
          typeof prev.altitudeMeters === 'number'
            ? prev.altitudeMeters +
              overshootRatio * (curr.altitudeMeters - prev.altitudeMeters)
            : curr.altitudeMeters;
        elevDelta = Math.round(interpolatedAlt - splitStartAlt);
        splitStartAlt = interpolatedAlt;
      }

      splits.push({
        kmIndex,
        splitSeconds: splitSec,
        paceSecPerKm: splitSec,
        ...(typeof elevDelta === 'number' ? { elevationDeltaM: elevDelta } : {}),
      });

      kmIndex += 1;
      nextKmTarget += 1000;
      splitStartMs = crossingMs;
    }
  }

  // Record short/final partial leg (>= 120m or if zero full km splits yet)
  const last = points[points.length - 1];
  const remainderMeters = cumulativeDist - (kmIndex - 1) * 1000;
  if ((remainderMeters >= 120 || splits.length === 0) && cumulativeDist >= 25 && kmIndex <= 50) {
    const splitSec = Math.max(1, Math.round((last.timestampMs - splitStartMs) / 1000));
    const pacePerKm =
      remainderMeters > 0
        ? Math.max(12, Math.round((splitSec / remainderMeters) * 1000))
        : 0;
    let elevDelta: number | undefined;
    if (typeof splitStartAlt === 'number' && typeof last.altitudeMeters === 'number') {
      elevDelta = Math.round(last.altitudeMeters - splitStartAlt);
    }
    splits.push({
      kmIndex,
      splitSeconds: splitSec,
      paceSecPerKm: pacePerKm,
      ...(typeof elevDelta === 'number' ? { elevationDeltaM: elevDelta } : {}),
    });
  }

  return splits.slice(0, BLUEPRINT_CONSTRAINTS.RUN_SPLITS_MAX);
}

/**
 * Uniformly downsamples GPS trace to keep Firestore payloads lightweight (<= 100 points)
 * while always preserving exact start and end coordinates.
 */
export function downsampleRoutePoints(
  points: RunCoordinatePoint[],
  maxPoints = 90
): RunCoordinatePoint[] {
  if (points.length <= maxPoints) return points;
  if (maxPoints < 2) return points.slice(0, 2);

  const result: RunCoordinatePoint[] = [points[0]];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 1; i < maxPoints - 1; i++) {
    const idx = Math.round(i * step);
    if (idx > 0 && idx < points.length - 1) {
      result.push(points[idx]);
    }
  }
  result.push(points[points.length - 1]);
  return result;
}

/**
 * Computes a deterministic geographic fingerprint encoding start, midpoint, end grid cells
 * (~250m grid) and quantized distance bucket (per 250m) for fast geographical route grouping.
 */
export function computeGeoRouteSignature(points: RunCoordinatePoint[]): string {
  if (points.length === 0) return 'geo_0_0';
  const start = points[0];
  const mid = points[Math.floor(points.length / 2)];
  const end = points[points.length - 1];
  const distM = computeTotalDistanceMeters(points);
  const quantize = (n: number) => Math.round(n / 0.0025);
  const distBucket = Math.max(1, Math.round(distM / 250));
  return `geo_${quantize(start.lat)}_${quantize(start.lng)}_${quantize(mid.lat)}_${quantize(
    mid.lng
  )}_${quantize(end.lat)}_${quantize(end.lng)}_d${distBucket}`;
}

function sampleWaypoints(points: RunCoordinatePoint[], count = 5): RunCoordinatePoint[] {
  if (points.length <= count) return points;
  const out: RunCoordinatePoint[] = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.round((i / (count - 1)) * (points.length - 1));
    out.push(points[idx]);
  }
  return out;
}

export function areRunsSameGeographicRoute(a: RunLogEntry, b: RunLogEntry): boolean {
  if (a.routeSignature && b.routeSignature && a.routeSignature === b.routeSignature) {
    return true;
  }

  const maxDist = Math.max(a.distanceMeters, b.distanceMeters, 1);
  const distDiffRatio = Math.abs(a.distanceMeters - b.distanceMeters) / maxDist;
  if (distDiffRatio > 0.25) return false;

  const startDist = haversineDistanceMeters(
    { lat: a.startLat, lng: a.startLng },
    { lat: b.startLat, lng: b.startLng }
  );
  const endDist = haversineDistanceMeters(
    { lat: a.endLat, lng: a.endLng },
    { lat: b.endLat, lng: b.endLng }
  );

  // Allow up to 300m start/end variance for GPS satellite lock or loop direction
  const sameEndpoints = startDist <= 300 && endDist <= 300;
  const reversedEndpoints =
    haversineDistanceMeters(
      { lat: a.startLat, lng: a.startLng },
      { lat: b.endLat, lng: b.endLng }
    ) <= 300 &&
    haversineDistanceMeters(
      { lat: a.endLat, lng: a.endLng },
      { lat: b.startLat, lng: b.startLng }
    ) <= 300;

  if (!sameEndpoints && !reversedEndpoints) return false;

  const ptsA = sampleWaypoints(a.points, 5);
  const ptsB = sampleWaypoints(b.points, 5);
  if (ptsA.length < 2 || ptsB.length < 2) return sameEndpoints;

  const pairCount = Math.min(ptsA.length, ptsB.length);
  let forwardSum = 0;
  let reverseSum = 0;
  for (let i = 0; i < pairCount; i++) {
    forwardSum += haversineDistanceMeters(ptsA[i], ptsB[i]);
    reverseSum += haversineDistanceMeters(ptsA[i], ptsB[pairCount - 1 - i]);
  }
  const avgCorridorDist = Math.min(forwardSum / pairCount, reverseSum / pairCount);
  return avgCorridorDist <= 240;
}

export interface RunKmSplitComparison {
  kmIndex: number;
  selectedSplitSec: number;
  baselineSplitSec: number | null;
  deltaSeconds: number | null; // negative = faster (improved), positive = slower
  selectedPaceSecPerKm: number;
}

export interface GeoRouteGroup {
  routeKey: string;
  routeName: string;
  runsChronological: RunLogEntry[];
  runsNewestFirst: RunLogEntry[];
  firstRun: RunLogEntry;
  latestRun: RunLogEntry;
  pbRun: RunLogEntry;
  avgDistanceMeters: number;
  totalImprovementVsFirstSec: number; // positive = improved (saved seconds)
  latestVsPreviousSec: number; // positive = improved vs immediately prior attempt
  improvementPctVsFirst: number;
}

export interface SelectedRunComparison {
  selectedRun: RunLogEntry;
  routeGroup: GeoRouteGroup;
  previousRunOnRoute: RunLogEntry | null;
  baselineFirstRun: RunLogEntry;
  pbRunOnRoute: RunLogEntry;
  isPersonalBest: boolean;
  timeSavedVsPreviousSec: number | null; // positive = faster
  timeSavedVsFirstSec: number | null; // positive = faster
  speedDeltaVsPreviousKmh: number | null;
  paceDeltaVsPreviousSecPerKm: number | null; // negative = faster pace
  kmSplitComparisons: RunKmSplitComparison[];
}

export function groupRunsByGeoRoute(runs: RunLogEntry[]): GeoRouteGroup[] {
  const clusters: RunLogEntry[][] = [];
  const chronological = runs
    .slice()
    .sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso));

  for (const run of chronological) {
    let matchedCluster: RunLogEntry[] | null = null;
    for (const cluster of clusters) {
      if (areRunsSameGeographicRoute(run, cluster[0])) {
        matchedCluster = cluster;
        break;
      }
    }
    if (matchedCluster) {
      matchedCluster.push(run);
    } else {
      clusters.push([run]);
    }
  }

  return clusters
    .map((cluster, idx) => {
      const sortedChrono = cluster
        .slice()
        .sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso));
      const newestFirst = sortedChrono.slice().reverse();
      const firstRun = sortedChrono[0];
      const latestRun = sortedChrono[sortedChrono.length - 1];
      const pbRun = sortedChrono.reduce((best, curr) => {
        // Fastest average pace (lowest seconds/km) or fastest duration when distances align
        if (curr.avgPaceSecPerKm > 0 && best.avgPaceSecPerKm > 0) {
          return curr.avgPaceSecPerKm < best.avgPaceSecPerKm ? curr : best;
        }
        return curr.durationSeconds < best.durationSeconds ? curr : best;
      }, sortedChrono[0]);

      const previousRun =
        sortedChrono.length >= 2 ? sortedChrono[sortedChrono.length - 2] : null;

      // Normalize duration to identical km distance if route distance varied slightly (±5%)
      const normalizeDurationForRef = (target: RunLogEntry, refDistM: number): number => {
        if (target.distanceMeters <= 0 || refDistM <= 0) return target.durationSeconds;
        return Math.round((target.durationSeconds / target.distanceMeters) * refDistM);
      };

      const normalizedFirstSec = normalizeDurationForRef(firstRun, latestRun.distanceMeters);
      const totalImprovementVsFirstSec =
        sortedChrono.length >= 2 ? normalizedFirstSec - latestRun.durationSeconds : 0;

      const latestVsPreviousSec = previousRun
        ? normalizeDurationForRef(previousRun, latestRun.distanceMeters) -
          latestRun.durationSeconds
        : 0;

      const improvementPctVsFirst =
        sortedChrono.length >= 2 && normalizedFirstSec > 0
          ? Number(((totalImprovementVsFirstSec / normalizedFirstSec) * 100).toFixed(1))
          : 0;

      const avgDistanceMeters = Math.round(
        sortedChrono.reduce((sum, r) => sum + r.distanceMeters, 0) / sortedChrono.length
      );

      return {
        routeKey: firstRun.routeSignature || `route_${idx}`,
        routeName: latestRun.routeName || firstRun.routeName || 'Logged Running Route',
        runsChronological: sortedChrono,
        runsNewestFirst: newestFirst,
        firstRun,
        latestRun,
        pbRun,
        avgDistanceMeters,
        totalImprovementVsFirstSec,
        latestVsPreviousSec,
        improvementPctVsFirst,
      };
    })
    .sort((a, b) => b.latestRun.startedAtIso.localeCompare(a.latestRun.startedAtIso));
}

export function compareRunAgainstRoute(
  selectedRunId: string,
  allRuns: RunLogEntry[]
): SelectedRunComparison | null {
  const groups = groupRunsByGeoRoute(allRuns);
  for (const group of groups) {
    const idx = group.runsChronological.findIndex((r) => r.id === selectedRunId);
    if (idx === -1) continue;

    const selectedRun = group.runsChronological[idx];
    const previousRunOnRoute = idx > 0 ? group.runsChronological[idx - 1] : null;
    const baselineFirstRun = group.firstRun;
    const isPersonalBest = group.pbRun.id === selectedRun.id;

    const normalizeDuration = (other: RunLogEntry): number => {
      if (other.distanceMeters <= 0 || selectedRun.distanceMeters <= 0) {
        return other.durationSeconds;
      }
      return Math.round(
        (other.durationSeconds / other.distanceMeters) * selectedRun.distanceMeters
      );
    };

    const timeSavedVsPreviousSec = previousRunOnRoute
      ? normalizeDuration(previousRunOnRoute) - selectedRun.durationSeconds
      : null;

    const timeSavedVsFirstSec =
      idx > 0 ? normalizeDuration(baselineFirstRun) - selectedRun.durationSeconds : null;

    const speedDeltaVsPreviousKmh = previousRunOnRoute
      ? Number((selectedRun.avgSpeedKmh - previousRunOnRoute.avgSpeedKmh).toFixed(2))
      : null;

    const paceDeltaVsPreviousSecPerKm = previousRunOnRoute
      ? selectedRun.avgPaceSecPerKm - previousRunOnRoute.avgPaceSecPerKm
      : null;

    const comparisonBaseline = previousRunOnRoute || (idx > 0 ? baselineFirstRun : null);
    const kmSplitComparisons: RunKmSplitComparison[] = selectedRun.splits.map((sp) => {
      const baseSplit = comparisonBaseline?.splits.find((b) => b.kmIndex === sp.kmIndex);
      return {
        kmIndex: sp.kmIndex,
        selectedSplitSec: sp.splitSeconds,
        baselineSplitSec: baseSplit ? baseSplit.splitSeconds : null,
        deltaSeconds: baseSplit ? sp.splitSeconds - baseSplit.splitSeconds : null,
        selectedPaceSecPerKm: sp.paceSecPerKm,
      };
    });

    return {
      selectedRun,
      routeGroup: group,
      previousRunOnRoute,
      baselineFirstRun,
      pbRunOnRoute: group.pbRun,
      isPersonalBest,
      timeSavedVsPreviousSec,
      timeSavedVsFirstSec,
      speedDeltaVsPreviousKmh,
      paceDeltaVsPreviousSecPerKm,
      kmSplitComparisons,
    };
  }
  return null;
}

export function formatDurationHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatPaceMinPerKm(paceSecPerKm: number): string {
  if (!Number.isFinite(paceSecPerKm) || paceSecPerKm <= 0 || paceSecPerKm > 3600) {
    return '--:-- /km';
  }
  const mins = Math.floor(paceSecPerKm / 60);
  const secs = Math.round(paceSecPerKm % 60);
  return `${mins}:${String(secs).padStart(2, '0')} /km`;
}

export function formatSignedTimeDelta(secondsSaved: number): string {
  const abs = Math.abs(Math.round(secondsSaved));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const formatted = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  if (secondsSaved > 0) return `${formatted} faster`;
  if (secondsSaved < 0) return `${formatted} slower`;
  return '0s (equal)';
}

/**
 * Predefined realistic Irchester Country Park & Raunds Studio loop coordinates
 * used ONLY by the explicit "Desktop GPS Route Simulator" test button or starter demo view.
 */
export const IRCHESTER_PARK_LOOP_WAYPOINTS: Array<{ lat: number; lng: number; alt: number }> = [
  { lat: 52.27565, lng: -0.60095, alt: 78 },
  { lat: 52.27645, lng: -0.59885, alt: 80 },
  { lat: 52.27755, lng: -0.59645, alt: 83 },
  { lat: 52.27885, lng: -0.59455, alt: 86 },
  { lat: 52.28015, lng: -0.59395, alt: 89 },
  { lat: 52.28125, lng: -0.59565, alt: 88 },
  { lat: 52.28165, lng: -0.59835, alt: 85 },
  { lat: 52.28055, lng: -0.60095, alt: 82 },
  { lat: 52.27915, lng: -0.60265, alt: 80 },
  { lat: 52.27745, lng: -0.60295, alt: 78 },
  { lat: 52.27625, lng: -0.60205, alt: 77 },
  { lat: 52.27568, lng: -0.60105, alt: 78 },
];

export const RAUNDS_TEMPO_LOOP_WAYPOINTS: Array<{ lat: number; lng: number; alt: number }> = [
  { lat: 52.34515, lng: -0.54195, alt: 59 },
  { lat: 52.34635, lng: -0.53985, alt: 61 },
  { lat: 52.34745, lng: -0.53695, alt: 63 },
  { lat: 52.34855, lng: -0.53385, alt: 64 },
  { lat: 52.34785, lng: -0.53115, alt: 62 },
  { lat: 52.34625, lng: -0.53165, alt: 60 },
  { lat: 52.34495, lng: -0.53425, alt: 58 },
  { lat: 52.34445, lng: -0.53785, alt: 57 },
  { lat: 52.34510, lng: -0.54185, alt: 59 },
];

export const STANWICK_LAKES_LOOP_WAYPOINTS: Array<{ lat: number; lng: number; alt: number }> = [
  { lat: 52.33385, lng: -0.56945, alt: 42 },
  { lat: 52.33525, lng: -0.56655, alt: 42 },
  { lat: 52.33695, lng: -0.56245, alt: 43 },
  { lat: 52.33855, lng: -0.55825, alt: 44 },
  { lat: 52.33965, lng: -0.55465, alt: 43 },
  { lat: 52.33815, lng: -0.55295, alt: 42 },
  { lat: 52.33585, lng: -0.55535, alt: 41 },
  { lat: 52.33415, lng: -0.55975, alt: 41 },
  { lat: 52.33335, lng: -0.56485, alt: 41 },
  { lat: 52.33382, lng: -0.56935, alt: 42 },
];

export const KNOWN_CLUB_RUN_LOCATIONS: Array<{
  name: string;
  center: { lat: number; lng: number; alt: number };
  waypoints: Array<{ lat: number; lng: number; alt: number }>;
}> = [
  {
    name: 'Irchester Country Park Loop',
    center: { lat: 52.27565, lng: -0.60095, alt: 78 },
    waypoints: IRCHESTER_PARK_LOOP_WAYPOINTS,
  },
  {
    name: 'Raunds Studio Tempo Out-and-Back',
    center: { lat: 52.34515, lng: -0.54195, alt: 59 },
    waypoints: RAUNDS_TEMPO_LOOP_WAYPOINTS,
  },
  {
    name: 'Stanwick Lakes Stamina Circuit',
    center: { lat: 52.33385, lng: -0.56945, alt: 42 },
    waypoints: STANWICK_LAKES_LOOP_WAYPOINTS,
  },
];

function interpolateWaypoints(
  waypoints: Array<{ lat: number; lng: number; alt: number }>,
  totalSamples: number,
  startTimeMs: number,
  durationSeconds: number,
  jitterSeed: number
): RunCoordinatePoint[] {
  const pts: RunCoordinatePoint[] = [];
  for (let i = 0; i < totalSamples; i++) {
    const progress = i / Math.max(1, totalSamples - 1);
    const exactIdx = progress * (waypoints.length - 1);
    const lo = Math.floor(exactIdx);
    const hi = Math.min(waypoints.length - 1, lo + 1);
    const frac = exactIdx - lo;
    const w0 = waypoints[lo];
    const w1 = waypoints[hi];
    const jitterLat = Math.sin(i * 1.7 + jitterSeed) * 0.000035;
    const jitterLng = Math.cos(i * 1.3 + jitterSeed) * 0.000045;
    pts.push({
      lat: Number((w0.lat + (w1.lat - w0.lat) * frac + jitterLat).toFixed(6)),
      lng: Number((w0.lng + (w1.lng - w0.lng) * frac + jitterLng).toFixed(6)),
      altitudeMeters: Number((w0.alt + (w1.alt - w0.alt) * frac).toFixed(1)),
      accuracyMeters: 6,
      timestampMs: Math.round(startTimeMs + progress * durationSeconds * 1000),
    });
  }
  return pts;
}

export function buildSeedDemoRunLogs(userId: string, userName: string, bodyweightKg = 76): RunLogEntry[] {
  const now = Date.now();
  const buildFromTrace = (
    id: string,
    daysAgo: number,
    routeName: string,
    waypoints: Array<{ lat: number; lng: number; alt: number }>,
    durationSeconds: number,
    jitterSeed: number,
    notes: string
  ): RunLogEntry => {
    const startedMs = now - daysAgo * 86400000 - durationSeconds * 1000;
    const pts = interpolateWaypoints(waypoints, 36, startedMs, durationSeconds, jitterSeed);
    const distM = computeTotalDistanceMeters(pts);
    const durationHrs = Math.max(0.001, durationSeconds / 3600);
    const avgSpeedKmh = Number((distM / 1000 / durationHrs).toFixed(2));
    const maxSpeedKmh = Number((avgSpeedKmh * 1.18).toFixed(2));
    const avgPaceSecPerKm = distM > 0 ? Math.round((durationSeconds / distM) * 1000) : 0;
    const caloriesBurned = calculateRunCaloriesBurned(distM, durationSeconds, bodyweightKg);
    const elevationGainM = computeElevationGainMeters(pts);
    const splits = computeRunKmSplits(pts);
    const dateIso = new Date(startedMs).toISOString().slice(0, 10);

    const startedAtIso = new Date(startedMs).toISOString();
    return {
      id,
      userId,
      userName,
      dateIso,
      startedAtIso,
      endedAtIso: new Date(startedMs + durationSeconds * 1000).toISOString(),
      routeName,
      routeSignature: computeGeoRouteSignature(pts),
      startLat: pts[0].lat,
      startLng: pts[0].lng,
      endLat: pts[pts.length - 1].lat,
      endLng: pts[pts.length - 1].lng,
      distanceMeters: distM,
      durationSeconds,
      avgSpeedKmh,
      maxSpeedKmh,
      avgPaceSecPerKm,
      caloriesBurned,
      bodyweightKgUsed: bodyweightKg,
      elevationGainM,
      points: pts,
      splits,
      source: 'gps_simulated',
      weather: buildRegionalFallbackWeather(pts[0].lat, pts[0].lng, startedAtIso),
      notes,
    };
  };

  return [
    buildFromTrace(
      'seed_run_irchester_0',
      68,
      'Irchester Country Park Loop',
      IRCHESTER_PARK_LOOP_WAYPOINTS,
      892,
      0.5,
      'Initial base aerobic loop — steady zone 2 pace.'
    ),
    buildFromTrace(
      'seed_run_irchester_1',
      24,
      'Irchester Country Park Loop',
      IRCHESTER_PARK_LOOP_WAYPOINTS,
      820,
      1,
      'Monthly woodland progression loop · 72s faster than baseline.'
    ),
    buildFromTrace(
      'seed_run_irchester_2',
      12,
      'Irchester Country Park Loop',
      IRCHESTER_PARK_LOOP_WAYPOINTS,
      768,
      2,
      'Stronger middle kilometer push · +0.7 km/h speed progression.'
    ),
    buildFromTrace(
      'seed_run_irchester_3',
      3,
      'Irchester Country Park Loop',
      IRCHESTER_PARK_LOOP_WAYPOINTS,
      724,
      3,
      'Location PB! Negative splits on final climb back to trailhead.'
    ),
    buildFromTrace(
      'seed_run_raunds_0',
      48,
      'Raunds Studio Tempo Out-and-Back',
      RAUNDS_TEMPO_LOOP_WAYPOINTS,
      710,
      3.5,
      'Baseline studio threshold run around Raunds perimeter.'
    ),
    buildFromTrace(
      'seed_run_raunds_1',
      19,
      'Raunds Studio Tempo Out-and-Back',
      RAUNDS_TEMPO_LOOP_WAYPOINTS,
      664,
      4,
      'Evening tempo loop · steadier cadence and stronger aerobic recovery.'
    ),
    buildFromTrace(
      'seed_run_raunds_2',
      5,
      'Raunds Studio Tempo Out-and-Back',
      RAUNDS_TEMPO_LOOP_WAYPOINTS,
      618,
      4.5,
      'Fastest studio tempo effort — sustained anaerobic threshold hold.'
    ),
    buildFromTrace(
      'seed_run_stanwick_0',
      38,
      'Stanwick Lakes Stamina Circuit',
      STANWICK_LAKES_LOOP_WAYPOINTS,
      1040,
      5,
      'Endurance stamina builder around Stanwick Lakes flat trail.'
    ),
    buildFromTrace(
      'seed_run_stanwick_1',
      2,
      'Stanwick Lakes Stamina Circuit',
      STANWICK_LAKES_LOOP_WAYPOINTS,
      942,
      5.5,
      'Stamina PB! Held higher speed for entire lakes loop with strong finish.'
    ),
  ];
}

/**
 * Computes transparent Stamina Output Index based on distance covered and sustained speed/effort.
 */
export function computeRunStaminaScore(run: RunLogEntry): number {
  const distKm = Math.max(0.05, run.distanceMeters / 1000);
  const speed = Math.max(2, run.avgSpeedKmh || (distKm / Math.max(1 / 3600, run.durationSeconds / 3600)));
  const durationMins = Math.max(1, run.durationSeconds / 60);
  return Math.max(1, Math.round(distKm * speed * 1.65 + durationMins * 0.4));
}

export function normalizeLocationKey(name: string): string {
  return (name || 'Unnamed Run Location')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export interface RunLocationGroup {
  locationKey: string;
  locationName: string;
  runsChronological: RunLogEntry[];
  runsNewestFirst: RunLogEntry[];
  firstRun: RunLogEntry;
  latestRun: RunLogEntry;
  pbSpeedRun: RunLogEntry;
  avgSpeedKmh: number;
  avgDistanceMeters: number;
  totalDistanceMeters: number;
  totalCalories: number;
  speedDeltaVsFirstKmh: number;
  speedGainPctVsFirst: number;
  staminaDeltaPctVsFirst: number;
  paceImprovementSecPerKm: number; // positive = faster pace
  centerLat: number;
  centerLng: number;
}

export function groupRunsByNamedLocation(runs: RunLogEntry[]): RunLocationGroup[] {
  const byKey: Record<string, RunLogEntry[]> = {};
  for (const run of runs) {
    const cleanName = (run.routeName || '').trim() || `Location (${run.startLat.toFixed(3)}, ${run.startLng.toFixed(3)})`;
    const key = normalizeLocationKey(cleanName);
    if (!byKey[key]) byKey[key] = [];
    byKey[key].push(run);
  }

  return Object.entries(byKey)
    .map(([locationKey, items]) => {
      const chrono = items.slice().sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso));
      const newestFirst = chrono.slice().reverse();
      const firstRun = chrono[0];
      const latestRun = chrono[chrono.length - 1];
      const pbSpeedRun = chrono.reduce((best, r) => (r.avgSpeedKmh > best.avgSpeedKmh ? r : best), chrono[0]);

      const avgSpeedKmh = Number(
        (chrono.reduce((sum, r) => sum + (r.avgSpeedKmh || 0), 0) / chrono.length).toFixed(2)
      );
      const totalDistanceMeters = chrono.reduce((sum, r) => sum + (r.distanceMeters || 0), 0);
      const avgDistanceMeters = Math.round(totalDistanceMeters / chrono.length);
      const totalCalories = chrono.reduce((sum, r) => sum + (r.caloriesBurned || 0), 0);

      const speedDeltaVsFirstKmh =
        chrono.length >= 2 ? Number((latestRun.avgSpeedKmh - firstRun.avgSpeedKmh).toFixed(2)) : 0;
      const speedGainPctVsFirst =
        chrono.length >= 2 && firstRun.avgSpeedKmh > 0
          ? Number((((latestRun.avgSpeedKmh - firstRun.avgSpeedKmh) / firstRun.avgSpeedKmh) * 100).toFixed(1))
          : 0;

      const firstStamina = computeRunStaminaScore(firstRun);
      const latestStamina = computeRunStaminaScore(latestRun);
      const staminaDeltaPctVsFirst =
        chrono.length >= 2 && firstStamina > 0
          ? Number((((latestStamina - firstStamina) / firstStamina) * 100).toFixed(1))
          : 0;

      const paceImprovementSecPerKm =
        chrono.length >= 2 && firstRun.avgPaceSecPerKm > 0 && latestRun.avgPaceSecPerKm > 0
          ? Math.round(firstRun.avgPaceSecPerKm - latestRun.avgPaceSecPerKm)
          : 0;

      return {
        locationKey,
        locationName: latestRun.routeName || firstRun.routeName || 'Logged Run Location',
        runsChronological: chrono,
        runsNewestFirst: newestFirst,
        firstRun,
        latestRun,
        pbSpeedRun,
        avgSpeedKmh,
        avgDistanceMeters,
        totalDistanceMeters,
        totalCalories,
        speedDeltaVsFirstKmh,
        speedGainPctVsFirst,
        staminaDeltaPctVsFirst,
        paceImprovementSecPerKm,
        centerLat: latestRun.startLat,
        centerLng: latestRun.startLng,
      };
    })
    .sort((a, b) => b.latestRun.startedAtIso.localeCompare(a.latestRun.startedAtIso));
}

export type RunTimePeriodKey = '7d' | '30d' | '90d' | '180d' | 'all' | 'custom';
export type RunCompareBaselineKey = 'prior_period' | '90d' | 'all' | 'first_vs_latest';

export interface RunPeriodStatsSummary {
  label: string;
  runCount: number;
  totalDistanceKm: number;
  totalDurationSec: number;
  avgSpeedKmh: number;
  peakSpeedKmh: number;
  avgPaceSecPerKm: number;
  avgStaminaScore: number;
  totalCalories: number;
  avgCaloriesPerRun: number;
  longestRunSec: number;
}

export function getPeriodDaysCount(period: RunTimePeriodKey): number | null {
  switch (period) {
    case '7d':
      return 7;
    case '30d':
      return 30;
    case '90d':
      return 90;
    case '180d':
      return 180;
    default:
      return null;
  }
}

export function getTimePeriodLabel(period: RunTimePeriodKey): string {
  switch (period) {
    case '7d':
      return 'Last 7 Days';
    case '30d':
      return 'Last 30 Days';
    case '90d':
      return 'Last 90 Days';
    case '180d':
      return 'Last 6 Months';
    case 'custom':
      return 'Custom Date Range';
    case 'all':
    default:
      return 'All Time';
  }
}

export function filterRunsByTimePeriod(
  runs: RunLogEntry[],
  period: RunTimePeriodKey,
  customStartIso?: string,
  customEndIso?: string,
  referenceNowMs = Date.now()
): RunLogEntry[] {
  const days = getPeriodDaysCount(period);
  if (days !== null) {
    const cutoffMs = referenceNowMs - days * 86400000;
    return runs.filter((r) => {
      const ts = Date.parse(r.startedAtIso) || Date.parse(`${r.dateIso}T12:00:00Z`) || 0;
      return ts >= cutoffMs && ts <= referenceNowMs + 86400000;
    });
  }
  if (period === 'custom') {
    return runs.filter((r) => {
      if (customStartIso && r.dateIso < customStartIso) return false;
      if (customEndIso && r.dateIso > customEndIso) return false;
      return true;
    });
  }
  return runs.slice();
}

export function computePeriodStatsSummary(
  runs: RunLogEntry[],
  label: string
): RunPeriodStatsSummary {
  if (runs.length === 0) {
    return {
      label,
      runCount: 0,
      totalDistanceKm: 0,
      totalDurationSec: 0,
      avgSpeedKmh: 0,
      peakSpeedKmh: 0,
      avgPaceSecPerKm: 0,
      avgStaminaScore: 0,
      totalCalories: 0,
      avgCaloriesPerRun: 0,
      longestRunSec: 0,
    };
  }

  const totalDistanceM = runs.reduce((sum, r) => sum + (r.distanceMeters || 0), 0);
  const totalDurationSec = runs.reduce((sum, r) => sum + (r.durationSeconds || 0), 0);
  const avgSpeedKmh = Number(
    (runs.reduce((sum, r) => sum + (r.avgSpeedKmh || 0), 0) / runs.length).toFixed(2)
  );
  const peakSpeedKmh = Number(
    Math.max(...runs.map((r) => r.maxSpeedKmh || r.avgSpeedKmh || 0)).toFixed(2)
  );
  const validPaces = runs.filter((r) => r.avgPaceSecPerKm > 0);
  const avgPaceSecPerKm =
    validPaces.length > 0
      ? Math.round(validPaces.reduce((s, r) => s + r.avgPaceSecPerKm, 0) / validPaces.length)
      : 0;
  const avgStaminaScore = Math.round(
    runs.reduce((sum, r) => sum + computeRunStaminaScore(r), 0) / runs.length
  );
  const totalCalories = runs.reduce((sum, r) => sum + (r.caloriesBurned || 0), 0);
  const avgCaloriesPerRun = Math.round(totalCalories / runs.length);
  const longestRunSec = Math.max(...runs.map((r) => r.durationSeconds || 0));

  return {
    label,
    runCount: runs.length,
    totalDistanceKm: Number((totalDistanceM / 1000).toFixed(2)),
    totalDurationSec,
    avgSpeedKmh,
    peakSpeedKmh,
    avgPaceSecPerKm,
    avgStaminaScore,
    totalCalories,
    avgCaloriesPerRun,
    longestRunSec,
  };
}

export function compareLocationTimePeriods(
  runsAtLocation: RunLogEntry[],
  primaryPeriod: RunTimePeriodKey,
  compareMode: RunCompareBaselineKey,
  customStartIso?: string,
  customEndIso?: string,
  referenceNowMs = Date.now()
): {
  primaryRuns: RunLogEntry[];
  baselineRuns: RunLogEntry[];
  primary: RunPeriodStatsSummary;
  baseline: RunPeriodStatsSummary;
  speedDeltaKmh: number;
  speedPctChange: number;
  paceDeltaSecPerKm: number; // negative = faster
  staminaDeltaPts: number;
  staminaPctChange: number;
  caloriesDeltaAvg: number;
} {
  const chrono = runsAtLocation.slice().sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso));
  const primaryRuns = filterRunsByTimePeriod(
    chrono,
    primaryPeriod,
    customStartIso,
    customEndIso,
    referenceNowMs
  );

  let baselineRuns: RunLogEntry[] = [];
  let baselineLabel = 'All-Time Baseline';

  if (compareMode === 'first_vs_latest') {
    const first = chrono.slice(0, Math.max(1, Math.floor(chrono.length / 2)));
    baselineRuns = first;
    baselineLabel = 'Early Baseline Runs';
  } else if (compareMode === 'prior_period') {
    const days = getPeriodDaysCount(primaryPeriod);
    if (days !== null) {
      const endMs = referenceNowMs - days * 86400000;
      const startMs = endMs - days * 86400000;
      baselineRuns = chrono.filter((r) => {
        const ts = Date.parse(r.startedAtIso) || Date.parse(`${r.dateIso}T12:00:00Z`) || 0;
        return ts >= startMs && ts < endMs;
      });
      baselineLabel = `Prior ${days} Days`;
    } else {
      baselineRuns = chrono.slice(0, Math.max(1, Math.floor(chrono.length / 2)));
      baselineLabel = 'Earlier Half of History';
    }
  } else if (compareMode === '90d') {
    baselineRuns = filterRunsByTimePeriod(chrono, '90d', undefined, undefined, referenceNowMs);
    baselineLabel = '90-Day Benchmark';
  } else {
    baselineRuns = chrono;
    baselineLabel = 'All-Time Average';
  }

  // Fallback to first run if prior period had 0 runs so comparison always remains informative
  const effectiveBaselineRuns =
    baselineRuns.length > 0 ? baselineRuns : chrono.length > 0 ? [chrono[0]] : [];
  const effectiveBaselineLabel =
    baselineRuns.length > 0
      ? baselineLabel
      : chrono.length > 0
        ? `Earliest Run (${formatDateIsoShort(chrono[0].dateIso)})`
        : baselineLabel;

  const primary = computePeriodStatsSummary(primaryRuns, getTimePeriodLabel(primaryPeriod));
  const baseline = computePeriodStatsSummary(effectiveBaselineRuns, effectiveBaselineLabel);

  const speedDeltaKmh =
    primary.runCount > 0 && baseline.runCount > 0
      ? Number((primary.avgSpeedKmh - baseline.avgSpeedKmh).toFixed(2))
      : 0;
  const speedPctChange =
    primary.runCount > 0 && baseline.runCount > 0 && baseline.avgSpeedKmh > 0
      ? Number((((primary.avgSpeedKmh - baseline.avgSpeedKmh) / baseline.avgSpeedKmh) * 100).toFixed(1))
      : 0;
  const paceDeltaSecPerKm =
    primary.runCount > 0 && baseline.runCount > 0 && primary.avgPaceSecPerKm > 0 && baseline.avgPaceSecPerKm > 0
      ? Math.round(primary.avgPaceSecPerKm - baseline.avgPaceSecPerKm)
      : 0;
  const staminaDeltaPts =
    primary.runCount > 0 && baseline.runCount > 0
      ? primary.avgStaminaScore - baseline.avgStaminaScore
      : 0;
  const staminaPctChange =
    primary.runCount > 0 && baseline.runCount > 0 && baseline.avgStaminaScore > 0
      ? Number(
          (((primary.avgStaminaScore - baseline.avgStaminaScore) / baseline.avgStaminaScore) * 100).toFixed(1)
        )
      : 0;
  const caloriesDeltaAvg =
    primary.runCount > 0 && baseline.runCount > 0
      ? primary.avgCaloriesPerRun - baseline.avgCaloriesPerRun
      : 0;

  return {
    primaryRuns,
    baselineRuns: effectiveBaselineRuns,
    primary,
    baseline,
    speedDeltaKmh,
    speedPctChange,
    paceDeltaSecPerKm,
    staminaDeltaPts,
    staminaPctChange,
    caloriesDeltaAvg,
  };
}

function formatDateIsoShort(dateIso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateIso || '').trim());
  if (!m) return dateIso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function getLocalIsoDateFromMs(ms: number): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildGpsPointFromCoordinates(
  coords: {
    latitude: number;
    longitude: number;
    accuracy?: number | null;
    altitude?: number | null;
    speed?: number | null;
  },
  timestampMs = Date.now()
): RunCoordinatePoint {
  return {
    lat: Number(coords.latitude.toFixed(6)),
    lng: Number(coords.longitude.toFixed(6)),
    timestampMs: Math.max(0, Math.round(timestampMs)),
    ...(typeof coords.accuracy === 'number' && Number.isFinite(coords.accuracy)
      ? { accuracyMeters: Math.max(0, Math.min(5000, Math.round(coords.accuracy))) }
      : {}),
    ...(typeof coords.altitude === 'number' && Number.isFinite(coords.altitude)
      ? { altitudeMeters: Math.max(-500, Math.min(10000, Number(coords.altitude.toFixed(1)))) }
      : {}),
    ...(typeof coords.speed === 'number' && Number.isFinite(coords.speed) && coords.speed >= 0
      ? { speedMps: Math.max(0, Math.min(25, Number(coords.speed.toFixed(2)))) }
      : {}),
  };
}

/**
 * Captures the user's current GPS coordinate via the browser Geolocation API.
 */
export function captureBrowserGpsLocation(
  options: PositionOptions = {
    enableHighAccuracy: true,
    timeout: 8000,
    maximumAge: 3000,
  }
): Promise<RunCoordinatePoint> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Browser Geolocation API is unavailable on this device.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve(
          buildGpsPointFromCoordinates(position.coords, position.timestamp || Date.now())
        );
      },
      (geoError) => {
        const reason =
          geoError.code === 1
            ? 'Location permission was declined.'
            : geoError.code === 2
              ? 'GPS position unavailable.'
              : geoError.code === 3
                ? 'GPS request timed out.'
                : geoError.message || 'Unable to acquire GPS location.';
        reject(new Error(reason));
      },
      options
    );
  });
}

/**
 * Initializes a live tracking RunLogEntry session with captured start GPS coordinates and start timestamp.
 */
export function initializeLiveRunLogEntry(params: {
  userId?: string | null;
  userName?: string | null;
  startPoint: RunCoordinatePoint;
  startTimestampMs?: number;
  routeName?: string;
  bodyweightKg?: number | null;
  source?: RunLogSource;
  weather?: ActivityWeatherSnapshot;
  notes?: string;
}): RunLogEntry {
  const startTimestampMs = Math.max(1, Math.round(params.startTimestampMs ?? Date.now()));
  const startedAtIso = new Date(startTimestampMs).toISOString();
  const dateIso = getLocalIsoDateFromMs(startTimestampMs);
  const safeWeight = Math.max(35, Math.min(250, Math.round(Number(params.bodyweightKg) || 76)));
  const cleanUserId = sanitizeId(params.userId || 'collett_member');
  const cleanUserName =
    (params.userName || 'Club Runner').trim().slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX) ||
    'Club Runner';
  const cleanRouteName =
    (params.routeName || `Outdoor GPS Run · ${formatDateIsoShort(dateIso)}`)
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX) || 'Outdoor GPS Run';

  return {
    id: sanitizeId(`run_${cleanUserId.slice(0, 8)}_${startTimestampMs}`),
    userId: cleanUserId,
    userName: cleanUserName,
    dateIso,
    startedAtIso,
    endedAtIso: startedAtIso,
    startTimestampMs,
    status: 'tracking',
    routeName: cleanRouteName,
    routeSignature: 'geo_live_session',
    startLat: Number(params.startPoint.lat.toFixed(6)),
    startLng: Number(params.startPoint.lng.toFixed(6)),
    endLat: Number(params.startPoint.lat.toFixed(6)),
    endLng: Number(params.startPoint.lng.toFixed(6)),
    distanceMeters: 0,
    durationSeconds: 0,
    avgSpeedKmh: 0,
    maxSpeedKmh: 0,
    avgPaceSecPerKm: 0,
    caloriesBurned: 0,
    bodyweightKgUsed: safeWeight,
    elevationGainM: 0,
    points: [params.startPoint],
    splits: [],
    source: params.source || 'gps_live',
    ...(params.weather ? { weather: params.weather } : {}),
    notes: (params.notes || '').trim().slice(0, BLUEPRINT_CONSTRAINTS.RUN_NOTES_MAX),
  };
}

/**
 * Appends a validated GPS sample to an in-progress RunLogEntry session and updates live telemetry.
 */
export function appendPointToLiveRunEntry(
  session: RunLogEntry,
  nextPoint: RunCoordinatePoint,
  nowMs = Date.now(),
  bypassDriftFilter = false
): { entry: RunLogEntry; accepted: boolean } {
  const prevPt = session.points.length > 0 ? session.points[session.points.length - 1] : null;
  let segmentMeters = 0;
  let sampleSpeedKmh = 0;

  if (!bypassDriftFilter) {
    const check = shouldAcceptGpsSample(prevPt, nextPoint);
    if (!check.accept) {
      return { entry: session, accepted: false };
    }
    segmentMeters = check.segmentMeters;
    const rawMps =
      typeof nextPoint.speedMps === 'number' && nextPoint.speedMps > 0
        ? nextPoint.speedMps
        : check.speedMps;
    sampleSpeedKmh = Number(Math.min(70, rawMps * 3.6).toFixed(2));
  } else if (prevPt) {
    segmentMeters = haversineDistanceMeters(prevPt, nextPoint);
    const dtSec = Math.max(1, (nextPoint.timestampMs - prevPt.timestampMs) / 1000);
    sampleSpeedKmh = Number(Math.min(70, (segmentMeters / dtSec) * 3.6).toFixed(2));
  }

  const nextPoints = [...session.points, nextPoint];
  const nextDistMeters = Math.max(
    Math.round((session.distanceMeters || 0) + segmentMeters),
    computeTotalDistanceMeters(nextPoints)
  );
  const startMs =
    session.startTimestampMs || Date.parse(session.startedAtIso) || nowMs - 1000;
  const elapsedSec = Math.max(1, Math.round((nowMs - startMs) / 1000));
  const durationHours = Math.max(0.00028, elapsedSec / 3600);
  const avgSpeedKmh = Number(Math.min(60, nextDistMeters / 1000 / durationHours).toFixed(2));
  const maxSpeedKmh = Number(Math.max(session.maxSpeedKmh || 0, avgSpeedKmh, sampleSpeedKmh).toFixed(2));
  const avgPaceSecPerKm =
    nextDistMeters >= 15 ? Math.min(7200, Math.round((elapsedSec / nextDistMeters) * 1000)) : 0;
  const caloriesBurned = calculateRunCaloriesBurned(
    nextDistMeters,
    elapsedSec,
    session.bodyweightKgUsed || 76
  );

  return {
    accepted: true,
    entry: {
      ...session,
      endLat: nextPoint.lat,
      endLng: nextPoint.lng,
      distanceMeters: nextDistMeters,
      durationSeconds: elapsedSec,
      avgSpeedKmh,
      maxSpeedKmh,
      avgPaceSecPerKm,
      caloriesBurned,
      elevationGainM: computeElevationGainMeters(nextPoints),
      points: nextPoints,
    },
  };
}

/**
 * Finalizes a live RunLogEntry session with the captured finish GPS location, calculates total distance,
 * total duration, running pace/speed, and standard ACSM running calories burned.
 */
export function finalizeLiveRunLogEntry(params: {
  session: RunLogEntry;
  finalPoint?: RunCoordinatePoint | null;
  endTimestampMs?: number;
  routeName?: string;
  notes?: string;
  bodyweightKg?: number | null;
  elapsedSecondsOverride?: number;
  weather?: ActivityWeatherSnapshot;
}): RunLogEntry {
  const { session } = params;
  const endTimestampMs = Math.max(1, Math.round(params.endTimestampMs ?? Date.now()));
  const startMs =
    session.startTimestampMs || Date.parse(session.startedAtIso) || endTimestampMs - 1000;
  const durationSeconds = Math.max(
    1,
    Math.min(
      86400,
      Math.round(
        typeof params.elapsedSecondsOverride === 'number' && params.elapsedSecondsOverride > 0
          ? params.elapsedSecondsOverride
          : (endTimestampMs - startMs) / 1000
      )
    )
  );

  let rawPoints = Array.isArray(session.points) ? session.points.slice() : [];
  if (params.finalPoint) {
    const last = rawPoints[rawPoints.length - 1];
    const distToLast = last ? haversineDistanceMeters(last, params.finalPoint) : 0;
    if (!last || distToLast >= 1 || params.finalPoint.timestampMs > last.timestampMs) {
      rawPoints.push({
        ...params.finalPoint,
        timestampMs: Math.max(last ? last.timestampMs + 1000 : startMs, endTimestampMs),
      });
    }
  }

  if (rawPoints.length === 0) {
    const fallbackLat = Number.isFinite(session.startLat) ? session.startLat : 52.27565;
    const fallbackLng = Number.isFinite(session.startLng) ? session.startLng : -0.60095;
    rawPoints = [
      { lat: fallbackLat, lng: fallbackLng, timestampMs: startMs },
      { lat: fallbackLat, lng: fallbackLng, timestampMs: Math.max(startMs + 1000, endTimestampMs) },
    ];
  } else if (rawPoints.length === 1) {
    const first = rawPoints[0];
    rawPoints = [
      first,
      {
        lat: params.finalPoint?.lat ?? first.lat,
        lng: params.finalPoint?.lng ?? first.lng,
        timestampMs: Math.max(first.timestampMs + 1000, endTimestampMs),
        ...(typeof first.altitudeMeters === 'number' ? { altitudeMeters: first.altitudeMeters } : {}),
        ...(typeof first.accuracyMeters === 'number' ? { accuracyMeters: first.accuracyMeters } : {}),
      },
    ];
  }

  const tracedDistanceMeters = computeTotalDistanceMeters(rawPoints);
  const rawDistanceMeters = Math.max(
    tracedDistanceMeters,
    Math.round(Number(session.distanceMeters) || 0)
  );
  // Firestore requires >= 1m integer; keep true distance for speed/calories when >= 1m
  const distanceMeters = Math.max(1, Math.min(200000, rawDistanceMeters || 1));

  const durationHours = Math.max(0.00028, durationSeconds / 3600);
  const avgSpeedKmh =
    rawDistanceMeters >= 1
      ? Number(Math.min(60, distanceMeters / 1000 / durationHours).toFixed(2))
      : 0;
  const maxSpeedKmh = Number(
    Math.min(70, Math.max(avgSpeedKmh, Number(session.maxSpeedKmh) || avgSpeedKmh)).toFixed(2)
  );
  const avgPaceSecPerKm =
    rawDistanceMeters >= 10
      ? Math.min(7200, Math.round((durationSeconds / distanceMeters) * 1000))
      : 0;
  const weightKg = Math.max(
    35,
    Math.min(250, Math.round(Number(params.bodyweightKg ?? session.bodyweightKgUsed) || 76))
  );
  const caloriesBurned = calculateRunCaloriesBurned(
    rawDistanceMeters >= 1 ? distanceMeters : 0,
    durationSeconds,
    weightKg
  );
  const elevationGainM = computeElevationGainMeters(rawPoints);
  const compactPoints = downsampleRoutePoints(rawPoints, 90);
  const splits = computeRunKmSplits(rawPoints);
  const startClock = new Date(startMs).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const endClock = new Date(endTimestampMs).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const resolvedRouteName =
    (params.routeName || session.routeName || `Outdoor GPS Run · ${formatDateIsoShort(session.dateIso)}`)
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX) || 'Outdoor GPS Run';

  const resolvedNotes =
    (
      params.notes ||
      session.notes ||
      `GPS tracked ${startClock}–${endClock} · ${(distanceMeters / 1000).toFixed(2)} km · ${caloriesBurned} kcal`
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.RUN_NOTES_MAX);

  return {
    ...session,
    endedAtIso: new Date(endTimestampMs).toISOString(),
    startTimestampMs: startMs,
    endTimestampMs,
    status: 'completed',
    routeName: resolvedRouteName,
    routeSignature: computeGeoRouteSignature(compactPoints),
    startLat: compactPoints[0].lat,
    startLng: compactPoints[0].lng,
    endLat: compactPoints[compactPoints.length - 1].lat,
    endLng: compactPoints[compactPoints.length - 1].lng,
    distanceMeters,
    durationSeconds,
    avgSpeedKmh,
    maxSpeedKmh,
    avgPaceSecPerKm,
    caloriesBurned,
    bodyweightKgUsed: weightKg,
    elevationGainM,
    points: compactPoints,
    splits,
    ...(params.weather ? { weather: params.weather } : session.weather ? { weather: session.weather } : {}),
    notes: resolvedNotes,
  };
}

export interface RunLocationInfo {
  lat: number;
  lng: number;
  shortName: string;
  formattedAddress: string;
  locality?: string;
  streetName?: string;
  landmark?: string;
  provider?: 'google_maps' | 'local_fallback';
}

export function findClosestClubRunLandmark(
  lat: number,
  lng: number,
  maxDistanceMeters = 1200
): { name: string; distanceMeters: number; alt: number } | null {
  let best: { name: string; distanceMeters: number; alt: number } | null = null;
  for (const loc of KNOWN_CLUB_RUN_LOCATIONS) {
    const dist = haversineDistanceMeters({ lat, lng }, loc.center);
    if (dist <= maxDistanceMeters && (!best || dist < best.distanceMeters)) {
      best = { name: loc.name, distanceMeters: Math.round(dist), alt: loc.center.alt };
    }
  }
  return best;
}

export function suggestRunNameFromLocations(params: {
  startLat: number;
  startLng: number;
  endLat?: number | null;
  endLng?: number | null;
  startLabel?: string | null;
  finishLabel?: string | null;
  distanceMeters?: number | null;
}): string {
  const {
    startLat,
    startLng,
    endLat,
    endLng,
    startLabel,
    finishLabel,
    distanceMeters,
  } = params;

  const hasFinish =
    typeof endLat === 'number' &&
    Number.isFinite(endLat) &&
    typeof endLng === 'number' &&
    Number.isFinite(endLng);

  const startEndGapMeters = hasFinish
    ? haversineDistanceMeters({ lat: startLat, lng: startLng }, { lat: endLat!, lng: endLng! })
    : 0;

  const isLoop = hasFinish && startEndGapMeters <= 250;

  const cleanStart = (startLabel || '').trim();
  const cleanFinish = (finishLabel || '').trim();

  const knownStart = findClosestClubRunLandmark(startLat, startLng, 450);
  const startBase =
    cleanStart && !/^Run\s*\(/i.test(cleanStart)
      ? cleanStart
      : knownStart?.name || `${startLat.toFixed(4)}, ${startLng.toFixed(4)}`;

  if (!hasFinish || isLoop) {
    if (knownStart && startBase === knownStart.name) {
      return knownStart.name.slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX);
    }
    const alreadyLoop = /\b(loop|circuit|park|trail|run|out-and-back)\b/i.test(startBase);
    const loopName = alreadyLoop ? `${startBase} Loop` : `${startBase} Run Loop`;
    return loopName.slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX);
  }

  const knownFinish = findClosestClubRunLandmark(endLat!, endLng!, 450);
  const finishBase =
    cleanFinish && !/^Run\s*\(/i.test(cleanFinish)
      ? cleanFinish
      : knownFinish?.name || `${endLat!.toFixed(4)}, ${endLng!.toFixed(4)}`;

  if (normalizeLocationKey(startBase) === normalizeLocationKey(finishBase)) {
    const distTag =
      typeof distanceMeters === 'number' && distanceMeters >= 100
        ? ` (${(distanceMeters / 1000).toFixed(1)} km)`
        : '';
    return `${startBase}${distTag}`.slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX);
  }

  const combined = `${startBase} → ${finishBase}`;
  if (combined.length <= BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX) {
    return combined;
  }
  const halfBudget = Math.floor((BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX - 3) / 2);
  return `${startBase.slice(0, halfBudget).trim()} → ${finishBase
    .slice(0, halfBudget)
    .trim()}`.slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX);
}

/**
 * Decodes a Google encoded polyline string into geographic coordinates.
 */
export function decodeEncodedPolyline(encoded: string): Array<{ lat: number; lng: number }> {
  const points: Array<{ lat: number; lng: number }> = [];
  if (!encoded || typeof encoded !== 'string') return points;

  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      if (index >= encoded.length) break;
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push({
      lat: Number((lat / 1e5).toFixed(6)),
      lng: Number((lng / 1e5).toFixed(6)),
    });
  }

  return points;
}

/**
 * Generates an interpolated multi-point coordinate path with altitudes & timestamps between
 * a start point and finish point (or along supplied route geometry waypoints).
 */
export function buildInterpolatedPathPoints(params: {
  startPoint: { lat: number; lng: number; altitudeMeters?: number; accuracyMeters?: number };
  finishPoint: { lat: number; lng: number; altitudeMeters?: number; accuracyMeters?: number };
  routePath?: Array<{ lat: number; lng: number; altitudeMeters?: number }>;
  startTimestampMs: number;
  endTimestampMs: number;
  totalSampleCount?: number;
}): RunCoordinatePoint[] {
  const {
    startPoint,
    finishPoint,
    routePath,
    startTimestampMs,
    endTimestampMs,
    totalSampleCount = 24,
  } = params;

  const safeStartMs = Math.max(1, Math.round(startTimestampMs));
  const safeEndMs = Math.max(safeStartMs + 1000, Math.round(endTimestampMs));
  const durationSec = Math.max(1, (safeEndMs - safeStartMs) / 1000);

  const gapMeters = haversineDistanceMeters(startPoint, finishPoint);
  const startAlt =
    typeof startPoint.altitudeMeters === 'number'
      ? startPoint.altitudeMeters
      : findClosestClubRunLandmark(startPoint.lat, startPoint.lng, 5000)?.alt ?? 62;
  const finishAlt =
    typeof finishPoint.altitudeMeters === 'number'
      ? finishPoint.altitudeMeters
      : findClosestClubRunLandmark(finishPoint.lat, finishPoint.lng, 5000)?.alt ?? startAlt + 4;

  let basePath: Array<{ lat: number; lng: number; altitudeMeters?: number }> = [];
  if (Array.isArray(routePath) && routePath.length >= 2) {
    basePath = routePath;
  } else if (gapMeters <= 200) {
    // If start & finish are at the same spot (loop), generate a realistic circular ~2.4km park loop
    const closestKnown = findClosestClubRunLandmark(startPoint.lat, startPoint.lng, 500);
    if (closestKnown) {
      const found = KNOWN_CLUB_RUN_LOCATIONS.find((l) => l.name === closestKnown.name);
      if (found) {
        const dLat = startPoint.lat - found.waypoints[0].lat;
        const dLng = startPoint.lng - found.waypoints[0].lng;
        basePath = found.waypoints.map((w) => ({
          lat: Number((w.lat + dLat).toFixed(6)),
          lng: Number((w.lng + dLng).toFixed(6)),
          altitudeMeters: w.alt,
        }));
      }
    }
    if (basePath.length < 2) {
      const loopRadiusDegLat = 0.0034; // ~380m radius -> ~2.4km loop
      const loopRadiusDegLng = 0.0052;
      const steps = 16;
      basePath = [];
      for (let i = 0; i <= steps; i++) {
        const theta = (i / steps) * Math.PI * 2;
        const lat =
          i === 0 || i === steps
            ? startPoint.lat
            : Number((startPoint.lat + (1 - Math.cos(theta)) * loopRadiusDegLat).toFixed(6));
        const lng =
          i === 0 || i === steps
            ? startPoint.lng
            : Number((startPoint.lng + Math.sin(theta) * loopRadiusDegLng).toFixed(6));
        basePath.push({
          lat,
          lng,
          altitudeMeters: Number((startAlt + Math.sin(theta / 2) * 8).toFixed(1)),
        });
      }
    }
  } else {
    // Smooth point-to-point interpolation between Start and Finish
    const count = Math.max(8, Math.min(48, totalSampleCount));
    basePath = [];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const waveAlt = Math.sin(t * Math.PI) * 5;
      basePath.push({
        lat: Number((startPoint.lat + (finishPoint.lat - startPoint.lat) * t).toFixed(6)),
        lng: Number((startPoint.lng + (finishPoint.lng - startPoint.lng) * t).toFixed(6)),
        altitudeMeters: Number((startAlt + (finishAlt - startAlt) * t + waveAlt).toFixed(1)),
      });
    }
  }

  // Ensure exact endpoints
  basePath[0] = {
    lat: Number(startPoint.lat.toFixed(6)),
    lng: Number(startPoint.lng.toFixed(6)),
    altitudeMeters: startAlt,
  };
  basePath[basePath.length - 1] = {
    lat: Number(finishPoint.lat.toFixed(6)),
    lng: Number(finishPoint.lng.toFixed(6)),
    altitudeMeters: finishAlt,
  };

  // Compute cumulative segment distances to assign monotonically increasing timestamps & speedMps
  const cumDists: number[] = [0];
  let totalDist = 0;
  for (let i = 1; i < basePath.length; i++) {
    totalDist += haversineDistanceMeters(basePath[i - 1], basePath[i]);
    cumDists.push(totalDist);
  }
  const avgSpeedMps = Math.max(0.8, Math.min(10, totalDist / durationSec));

  const out: RunCoordinatePoint[] = basePath.map((pt, idx) => {
    const progress =
      totalDist > 0 ? cumDists[idx] / totalDist : idx / Math.max(1, basePath.length - 1);
    const ts = Math.round(safeStartMs + progress * (safeEndMs - safeStartMs));
    const alt =
      typeof pt.altitudeMeters === 'number'
        ? pt.altitudeMeters
        : Number((startAlt + (finishAlt - startAlt) * progress + Math.sin(progress * Math.PI) * 4).toFixed(1));
    const acc =
      idx === 0 && typeof startPoint.accuracyMeters === 'number'
        ? startPoint.accuracyMeters
        : idx === basePath.length - 1 && typeof finishPoint.accuracyMeters === 'number'
          ? finishPoint.accuracyMeters
          : 6;
    return {
      lat: Number(pt.lat.toFixed(6)),
      lng: Number(pt.lng.toFixed(6)),
      timestampMs: ts,
      accuracyMeters: Math.max(1, Math.min(5000, Math.round(acc))),
      altitudeMeters: Math.max(-500, Math.min(10000, Number(alt.toFixed(1)))),
      speedMps: Number(Math.max(0, Math.min(25, avgSpeedMps)).toFixed(2)),
    };
  });

  return downsampleRoutePoints(out, 90);
}

/**
 * Builds a complete, richly annotated RunLogEntry from Setup Start & Finish points,
 * capturing all telemetry, splits, elevation, ACSM calories, coordinates, and assumed/edited run name.
 */
export function buildPlannedPointToPointRunEntry(params: {
  userId?: string | null;
  userName?: string | null;
  startPoint: {
    lat: number;
    lng: number;
    altitudeMeters?: number;
    accuracyMeters?: number;
    label?: string;
    formattedAddress?: string;
  };
  finishPoint: {
    lat: number;
    lng: number;
    altitudeMeters?: number;
    accuracyMeters?: number;
    label?: string;
    formattedAddress?: string;
  };
  routePath?: Array<{ lat: number; lng: number; altitudeMeters?: number }>;
  distanceMetersOverride?: number | null;
  startTimestampMs: number;
  endTimestampMs: number;
  bodyweightKg?: number | null;
  customRunName?: string | null;
  customNotes?: string | null;
  source?: RunLogSource;
  elevationGainOverrideM?: number | null;
  weather?: ActivityWeatherSnapshot;
}): RunLogEntry {
  const safeStartMs = Math.max(1, Math.round(params.startTimestampMs));
  const safeEndMs = Math.max(safeStartMs + 1000, Math.round(params.endTimestampMs));
  const durationSeconds = Math.max(1, Math.min(86400, Math.round((safeEndMs - safeStartMs) / 1000)));
  const dateIso = getLocalIsoDateFromMs(safeStartMs);

  const points = buildInterpolatedPathPoints({
    startPoint: params.startPoint,
    finishPoint: params.finishPoint,
    routePath: params.routePath,
    startTimestampMs: safeStartMs,
    endTimestampMs: safeEndMs,
    totalSampleCount: 28,
  });

  const computedPathDistM = computeTotalDistanceMeters(points);
  const directGapM = Math.round(
    haversineDistanceMeters(params.startPoint, params.finishPoint)
  );
  const distanceMeters = Math.max(
    1,
    Math.min(
      200000,
      Math.round(
        typeof params.distanceMetersOverride === 'number' && params.distanceMetersOverride > 0
          ? params.distanceMetersOverride
          : Math.max(computedPathDistM, directGapM, 1)
      )
    )
  );

  // Re-calibrate point speedMps to match final distanceMeters / durationSeconds
  const calibratedMps = Math.max(0, Math.min(25, distanceMeters / durationSeconds));
  const finalPoints = points.map((p, idx) => ({
    ...p,
    speedMps: Number(
      Math.min(25, calibratedMps * (0.94 + Math.sin(idx * 0.6) * 0.12)).toFixed(2)
    ),
  }));

  const durationHours = Math.max(0.00028, durationSeconds / 3600);
  const avgSpeedKmh = Number(Math.min(60, distanceMeters / 1000 / durationHours).toFixed(2));
  const maxSpeedKmh = Number(Math.min(70, Math.max(avgSpeedKmh, avgSpeedKmh * 1.14)).toFixed(2));
  const avgPaceSecPerKm =
    distanceMeters >= 10
      ? Math.min(7200, Math.round((durationSeconds / distanceMeters) * 1000))
      : 0;
  const weightKg = Math.max(
    35,
    Math.min(250, Math.round(Number(params.bodyweightKg) || 76))
  );
  const caloriesBurned = calculateRunCaloriesBurned(distanceMeters, durationSeconds, weightKg);
  const elevationGainM =
    typeof params.elevationGainOverrideM === 'number' && params.elevationGainOverrideM >= 0
      ? Math.round(Math.min(10000, params.elevationGainOverrideM))
      : computeElevationGainMeters(finalPoints);
  const splits = computeRunKmSplits(finalPoints);

  const assumedName = suggestRunNameFromLocations({
    startLat: params.startPoint.lat,
    startLng: params.startPoint.lng,
    endLat: params.finishPoint.lat,
    endLng: params.finishPoint.lng,
    startLabel: params.startPoint.label,
    finishLabel: params.finishPoint.label,
    distanceMeters,
  });

  const routeName =
    (params.customRunName || assumedName)
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX) || assumedName;

  const startClock = new Date(safeStartMs).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const endClock = new Date(safeEndMs).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const startLocationText =
    params.startPoint.label || `${params.startPoint.lat.toFixed(4)},${params.startPoint.lng.toFixed(4)}`;
  const finishLocationText =
    params.finishPoint.label || `${params.finishPoint.lat.toFixed(4)},${params.finishPoint.lng.toFixed(4)}`;

  const autoNotes = `${startLocationText} → ${finishLocationText} · ${startClock}–${endClock} · ${(
    distanceMeters / 1000
  ).toFixed(2)}km · +${elevationGainM}m · ${caloriesBurned}kcal`;

  const notes = (
    params.customNotes?.trim() ? `${params.customNotes.trim()} · ${autoNotes}` : autoNotes
  )
    .trim()
    .slice(0, BLUEPRINT_CONSTRAINTS.RUN_NOTES_MAX);

  const cleanUserId = sanitizeId(params.userId || 'collett_member');
  const cleanUserName =
    (params.userName || 'Club Runner').trim().slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX) ||
    'Club Runner';

  return {
    id: sanitizeId(`run_${cleanUserId.slice(0, 8)}_${Date.now()}`),
    userId: cleanUserId,
    userName: cleanUserName,
    dateIso,
    startedAtIso: new Date(safeStartMs).toISOString(),
    endedAtIso: new Date(safeEndMs).toISOString(),
    startTimestampMs: safeStartMs,
    endTimestampMs: safeEndMs,
    status: 'completed',
    routeName,
    routeSignature: computeGeoRouteSignature(finalPoints),
    startLat: finalPoints[0].lat,
    startLng: finalPoints[0].lng,
    endLat: finalPoints[finalPoints.length - 1].lat,
    endLng: finalPoints[finalPoints.length - 1].lng,
    distanceMeters,
    durationSeconds,
    avgSpeedKmh,
    maxSpeedKmh,
    avgPaceSecPerKm,
    caloriesBurned,
    bodyweightKgUsed: weightKg,
    elevationGainM,
    points: finalPoints,
    splits,
    source: params.source || 'manual_route',
    ...(params.weather ? { weather: params.weather } : {}),
    notes,
  };
}



