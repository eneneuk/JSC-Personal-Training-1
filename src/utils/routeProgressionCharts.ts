import { RunCoordinatePoint, RunKmSplit } from '../types';
import { formatDateDdMmYyyy } from './dateFormat';
import { computeRunKmSplits, formatDurationHms } from './runTracking';

export interface RouteProgressSessionLike {
  id: string;
  dateIso: string;
  startedAtIso: string;
  routeName: string;
  distanceMeters: number;
  durationSeconds: number;
  avgSpeedKmh: number;
  avgPaceSecPerKm: number;
  estimatedPowerWatts?: number;
  points: RunCoordinatePoint[];
  splits: RunKmSplit[];
}

export interface OverlaidAttemptMeta {
  slotKey: 'att0' | 'att1' | 'att2';
  attemptNumberOnRoute: number;
  id: string;
  label: string;
  shortLabel: string;
  dateDdMmYyyy: string;
  dateShort: string;
  isLatest: boolean;
  color: string;
  avgSpeedKmh: number;
  durationSeconds: number;
  durationDisplay: string;
  distanceKm: number;
  avgPaceSecPerKm: number;
  estimatedPowerWatts?: number;
}

export interface OverlaidCheckpointRow {
  checkpointLabel: string;
  distanceKm: number;
  att0_speedKmh?: number;
  att0_cumTimeMin?: number;
  att0_cumTimeHms?: string;
  att0_splitSec?: number;
  att1_speedKmh?: number;
  att1_cumTimeMin?: number;
  att1_cumTimeHms?: string;
  att1_splitSec?: number;
  att2_speedKmh?: number;
  att2_cumTimeMin?: number;
  att2_cumTimeHms?: string;
  att2_splitSec?: number;
}

export interface LastThreeOverlayResult {
  attempts: OverlaidAttemptMeta[];
  rows: OverlaidCheckpointRow[];
  speedGainOldestToLatestKmh: number | null;
  timeDeltaOldestToLatestSec: number | null;
}

export type MemberProgressGranularity = 'weekly' | 'monthly';

export interface MemberPeriodPoint {
  periodKey: string;
  periodLabel: string;
  sessionCount: number;
  avgSpeedKmh: number;
  bestSpeedKmh: number;
  avgDurationSeconds: number;
  avgDurationMin: number;
  avgDurationDisplay: string;
  bestDurationSeconds: number;
  bestDurationDisplay: string;
  totalDistanceKm: number;
  originalSpeedKmh: number;
  originalDurationSeconds: number;
  originalDurationMin: number;
  speedDeltaVsOriginalKmh: number;
  timeSavedVsOriginalSec: number;
}

export interface MemberProgressResult {
  granularity: MemberProgressGranularity;
  originalDateDdMmYyyy: string;
  originalRouteName: string;
  originalSpeedKmh: number;
  originalDurationSeconds: number;
  originalDurationMin: number;
  originalDurationDisplay: string;
  latestPeriodLabel: string;
  latestSpeedKmh: number;
  latestDurationSeconds: number;
  latestDurationDisplay: string;
  netSpeedGainKmh: number;
  netTimeSavedSec: number;
  tenureDays: number;
  totalSessions: number;
  points: MemberPeriodPoint[];
}

function getEffectiveSplits(session: RouteProgressSessionLike): RunKmSplit[] {
  if (session.splits && session.splits.length > 0) {
    return session.splits;
  }
  if (session.points && session.points.length >= 2) {
    const computed = computeRunKmSplits(session.points);
    if (computed.length > 0) return computed;
  }
  const distKm = Math.max(0.2, session.distanceMeters / 1000);
  const bucketCount = Math.max(1, Math.min(8, Math.round(distKm)));
  const perBucketSec = Math.max(1, Math.round(session.durationSeconds / bucketCount));
  const paceSec =
    session.avgPaceSecPerKm > 0
      ? session.avgPaceSecPerKm
      : Math.max(30, Math.round(session.durationSeconds / distKm));
  return Array.from({ length: bucketCount }, (_, i) => ({
    kmIndex: i + 1,
    splitSeconds: perBucketSec,
    paceSecPerKm: paceSec,
  }));
}

interface NormalizedSegment {
  speedKmh: number;
  cumTimeSec: number;
  splitSec: number;
}

function normalizeSplitsToCount(
  rawSplits: RunKmSplit[],
  targetIntervalCount: number,
  fallbackSpeedKmh: number,
  totalDurationSec: number
): NormalizedSegment[] {
  if (targetIntervalCount <= 0) return [];
  if (rawSplits.length === 0) {
    return Array.from({ length: targetIntervalCount }, (_, i) => ({
      speedKmh: Number(fallbackSpeedKmh.toFixed(1)),
      cumTimeSec: Math.round(((i + 1) / targetIntervalCount) * totalDurationSec),
      splitSec: Math.max(1, Math.round(totalDurationSec / targetIntervalCount)),
    }));
  }

  // Convert raw splits into cumulative time & segment speed arrays
  let runningSec = 0;
  const splitEntries = rawSplits.map((sp) => {
    runningSec += Math.max(1, sp.splitSeconds);
    const speed =
      sp.paceSecPerKm > 0
        ? Math.min(95, Math.max(1.5, 3600 / sp.paceSecPerKm))
        : Math.max(1.5, fallbackSpeedKmh);
    return {
      speedKmh: speed,
      cumTimeSec: runningSec,
      splitSec: Math.max(1, sp.splitSeconds),
    };
  });

  // Scale cumulative times cleanly to exact session durationSeconds at Finish
  const scaleFactor =
    runningSec > 0 && totalDurationSec > 0 ? totalDurationSec / runningSec : 1;

  if (splitEntries.length === targetIntervalCount) {
    return splitEntries.map((item, idx) => ({
      speedKmh: Number(item.speedKmh.toFixed(1)),
      cumTimeSec:
        idx === targetIntervalCount - 1
          ? totalDurationSec
          : Math.round(item.cumTimeSec * scaleFactor),
      splitSec: Math.max(1, Math.round(item.splitSec * scaleFactor)),
    }));
  }

  // Bucket/resample when long rides (>10km) or slightly different split counts need aligning
  const result: NormalizedSegment[] = [];
  let prevCum = 0;
  for (let i = 0; i < targetIntervalCount; i++) {
    const startIdx = Math.floor((i * splitEntries.length) / targetIntervalCount);
    const endIdx = Math.max(
      startIdx + 1,
      Math.floor(((i + 1) * splitEntries.length) / targetIntervalCount)
    );
    const slice = splitEntries.slice(startIdx, Math.min(splitEntries.length, endIdx));
    const avgSpd =
      slice.reduce((acc, s) => acc + s.speedKmh, 0) / Math.max(1, slice.length);
    const lastInSlice = slice[slice.length - 1] || splitEntries[splitEntries.length - 1];
    const scaledCum =
      i === targetIntervalCount - 1
        ? totalDurationSec
        : Math.round(lastInSlice.cumTimeSec * scaleFactor);
    const segSec = Math.max(1, scaledCum - prevCum);
    prevCum = scaledCum;
    result.push({
      speedKmh: Number(avgSpd.toFixed(1)),
      cumTimeSec: scaledCum,
      splitSec: segSec,
    });
  }
  return result;
}

export function buildLastThreeAttemptsOverlay(
  chronologicalRouteSessions: RouteProgressSessionLike[],
  variant: 'run' | 'cycle'
): LastThreeOverlayResult {
  if (!chronologicalRouteSessions || chronologicalRouteSessions.length === 0) {
    return {
      attempts: [],
      rows: [],
      speedGainOldestToLatestKmh: null,
      timeDeltaOldestToLatestSec: null,
    };
  }

  const totalOnRoute = chronologicalRouteSessions.length;
  const lastThree = chronologicalRouteSessions.slice(-3);
  const startAttemptNumber = totalOnRoute - lastThree.length + 1;

  // Pick distinct high-contrast colors readable on both pure-white and pure-black surfaces
  const getColorForIndex = (idx: number, count: number): string => {
    if (count === 1) return variant === 'run' ? '#10b981' : '#0ea5e9';
    if (count === 2) {
      return idx === 0
        ? '#8b5cf6'
        : variant === 'run'
          ? '#10b981'
          : '#0ea5e9';
    }
    if (idx === 0) return '#64748b'; // Oldest of last 3 (Slate)
    if (idx === 1) return '#8b5cf6'; // Previous attempt (Violet)
    return variant === 'run' ? '#10b981' : '#0ea5e9'; // Latest attempt (Emerald / Sky)
  };

  const slotKeys: Array<'att0' | 'att1' | 'att2'> = ['att0', 'att1', 'att2'];

  const attempts: OverlaidAttemptMeta[] = lastThree.map((s, idx) => {
    const ddMm = formatDateDdMmYyyy(s.dateIso);
    const isLatest = idx === lastThree.length - 1;
    const num = startAttemptNumber + idx;
    const roleTag = isLatest
      ? 'Latest'
      : idx === lastThree.length - 2
        ? 'Previous'
        : '3rd Last';
    return {
      slotKey: slotKeys[idx],
      attemptNumberOnRoute: num,
      id: s.id,
      label: `${roleTag} (#${num} · ${ddMm.slice(0, 5)})`,
      shortLabel: `#${num} (${ddMm.slice(0, 5)})`,
      dateDdMmYyyy: ddMm,
      dateShort: ddMm.slice(0, 5),
      isLatest,
      color: getColorForIndex(idx, lastThree.length),
      avgSpeedKmh: s.avgSpeedKmh,
      durationSeconds: s.durationSeconds,
      durationDisplay: formatDurationHms(s.durationSeconds),
      distanceKm: Number((s.distanceMeters / 1000).toFixed(2)),
      avgPaceSecPerKm: s.avgPaceSecPerKm,
      estimatedPowerWatts: s.estimatedPowerWatts,
    };
  });

  const rawSplitsPerAttempt = lastThree.map((s) => getEffectiveSplits(s));
  const rawMaxSplits = Math.max(1, ...rawSplitsPerAttempt.map((arr) => arr.length));
  // Keep X-axis readable on long cycling routes by capping aligned intervals to 10
  const alignedIntervalCount = Math.min(10, rawMaxSplits);

  const normalizedPerAttempt = lastThree.map((s, idx) =>
    normalizeSplitsToCount(
      rawSplitsPerAttempt[idx],
      alignedIntervalCount,
      s.avgSpeedKmh,
      s.durationSeconds
    )
  );

  const avgRouteKm =
    lastThree.reduce((sum, s) => sum + s.distanceMeters / 1000, 0) / lastThree.length;

  const rows: OverlaidCheckpointRow[] = [];

  // Anchor Start (0 km): elapsed time = 0:00, opening speed = interval 1 speed
  const startRow: OverlaidCheckpointRow = {
    checkpointLabel: 'Start',
    distanceKm: 0,
  };
  attempts.forEach((meta, idx) => {
    const firstSeg = normalizedPerAttempt[idx][0];
    if (!firstSeg) return;
    if (meta.slotKey === 'att0') {
      startRow.att0_speedKmh = firstSeg.speedKmh;
      startRow.att0_cumTimeMin = 0;
      startRow.att0_cumTimeHms = '00:00';
      startRow.att0_splitSec = 0;
    } else if (meta.slotKey === 'att1') {
      startRow.att1_speedKmh = firstSeg.speedKmh;
      startRow.att1_cumTimeMin = 0;
      startRow.att1_cumTimeHms = '00:00';
      startRow.att1_splitSec = 0;
    } else {
      startRow.att2_speedKmh = firstSeg.speedKmh;
      startRow.att2_cumTimeMin = 0;
      startRow.att2_cumTimeHms = '00:00';
      startRow.att2_splitSec = 0;
    }
  });
  rows.push(startRow);

  // Add each aligned checkpoint across route distance
  for (let i = 0; i < alignedIntervalCount; i++) {
    const isFinal = i === alignedIntervalCount - 1;
    const approxKm = Number((((i + 1) / alignedIntervalCount) * avgRouteKm).toFixed(1));
    const checkpointLabel = isFinal
      ? `Finish (${avgRouteKm.toFixed(1)}km)`
      : rawMaxSplits <= 10 && i < rawMaxSplits - 1
        ? `Km ${i + 1}`
        : `${approxKm}km`;

    const row: OverlaidCheckpointRow = {
      checkpointLabel,
      distanceKm: isFinal ? Number(avgRouteKm.toFixed(2)) : approxKm,
    };

    attempts.forEach((meta, idx) => {
      const seg = normalizedPerAttempt[idx][i];
      if (!seg) return;
      const cumMin = Number((seg.cumTimeSec / 60).toFixed(2));
      const cumHms = formatDurationHms(seg.cumTimeSec);
      if (meta.slotKey === 'att0') {
        row.att0_speedKmh = seg.speedKmh;
        row.att0_cumTimeMin = cumMin;
        row.att0_cumTimeHms = cumHms;
        row.att0_splitSec = seg.splitSec;
      } else if (meta.slotKey === 'att1') {
        row.att1_speedKmh = seg.speedKmh;
        row.att1_cumTimeMin = cumMin;
        row.att1_cumTimeHms = cumHms;
        row.att1_splitSec = seg.splitSec;
      } else {
        row.att2_speedKmh = seg.speedKmh;
        row.att2_cumTimeMin = cumMin;
        row.att2_cumTimeHms = cumHms;
        row.att2_splitSec = seg.splitSec;
      }
    });

    rows.push(row);
  }

  const oldestOfWindow = attempts[0];
  const latest = attempts[attempts.length - 1];
  const speedGainOldestToLatestKmh =
    attempts.length >= 2
      ? Number((latest.avgSpeedKmh - oldestOfWindow.avgSpeedKmh).toFixed(2))
      : null;
  const timeDeltaOldestToLatestSec =
    attempts.length >= 2
      ? oldestOfWindow.durationSeconds - latest.durationSeconds
      : null;

  return {
    attempts,
    rows,
    speedGainOldestToLatestKmh,
    timeDeltaOldestToLatestSec,
  };
}

function getBucketForDateIso(
  dateIso: string,
  granularity: MemberProgressGranularity
): { key: string; label: string } {
  const safeIso = dateIso && /^\d{4}-\d{2}-\d{2}/.test(dateIso)
    ? dateIso.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const parsed = new Date(`${safeIso}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return { key: safeIso, label: safeIso };
  }

  if (granularity === 'monthly') {
    const key = safeIso.slice(0, 7);
    const label = parsed.toLocaleDateString('en-GB', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    return { key, label };
  }

  // Weekly bucket anchored to Monday (ISO week start)
  const day = parsed.getUTCDay(); // 0=Sun, 1=Mon...
  const diffToMon = (day + 6) % 7;
  parsed.setUTCDate(parsed.getUTCDate() - diffToMon);
  const key = parsed.toISOString().slice(0, 10);
  const label = `Wk ${parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  })}`;
  return { key, label };
}

export function buildMemberPeriodProgress(
  sessions: RouteProgressSessionLike[],
  granularity: MemberProgressGranularity
): MemberProgressResult | null {
  if (!sessions || sessions.length === 0) return null;

  const chronological = [...sessions].sort((a, b) =>
    (a.startedAtIso || a.dateIso).localeCompare(b.startedAtIso || b.dateIso)
  );

  const first = chronological[0];
  const last = chronological[chronological.length - 1];
  const firstMs = new Date(first.startedAtIso || `${first.dateIso}T12:00:00Z`).getTime();
  const lastMs = new Date(last.startedAtIso || `${last.dateIso}T12:00:00Z`).getTime();
  const tenureDays =
    Number.isFinite(firstMs) && Number.isFinite(lastMs)
      ? Math.max(1, Math.round(Math.max(0, lastMs - firstMs) / 86400000) + 1)
      : 1;

  const originalSpeedKmh = Number(first.avgSpeedKmh.toFixed(2));
  const originalDurationSeconds = Math.max(1, Math.round(first.durationSeconds));
  const originalDurationMin = Number((originalDurationSeconds / 60).toFixed(2));

  const bucketMap = new Map<
    string,
    { label: string; items: RouteProgressSessionLike[] }
  >();

  for (const s of chronological) {
    const { key, label } = getBucketForDateIso(s.dateIso, granularity);
    const existing = bucketMap.get(key);
    if (existing) {
      existing.items.push(s);
    } else {
      bucketMap.set(key, { label, items: [s] });
    }
  }

  const sortedKeys = Array.from(bucketMap.keys()).sort();
  const points: MemberPeriodPoint[] = sortedKeys.map((key) => {
    const group = bucketMap.get(key)!;
    const count = group.items.length;
    const avgSpeed =
      group.items.reduce((sum, item) => sum + item.avgSpeedKmh, 0) / count;
    const bestSpeed = Math.max(...group.items.map((item) => item.avgSpeedKmh));
    const avgDurSec = Math.round(
      group.items.reduce((sum, item) => sum + item.durationSeconds, 0) / count
    );
    const bestDurSec = Math.min(...group.items.map((item) => item.durationSeconds));
    const totalDistKm = group.items.reduce(
      (sum, item) => sum + item.distanceMeters / 1000,
      0
    );
    const avgSpeedRounded = Number(avgSpeed.toFixed(2));
    return {
      periodKey: key,
      periodLabel: group.label,
      sessionCount: count,
      avgSpeedKmh: avgSpeedRounded,
      bestSpeedKmh: Number(bestSpeed.toFixed(2)),
      avgDurationSeconds: avgDurSec,
      avgDurationMin: Number((avgDurSec / 60).toFixed(2)),
      avgDurationDisplay: formatDurationHms(avgDurSec),
      bestDurationSeconds: bestDurSec,
      bestDurationDisplay: formatDurationHms(bestDurSec),
      totalDistanceKm: Number(totalDistKm.toFixed(2)),
      originalSpeedKmh,
      originalDurationSeconds,
      originalDurationMin,
      speedDeltaVsOriginalKmh: Number((avgSpeedRounded - originalSpeedKmh).toFixed(2)),
      timeSavedVsOriginalSec: originalDurationSeconds - avgDurSec,
    };
  });

  const latestPeriod = points[points.length - 1];

  return {
    granularity,
    originalDateDdMmYyyy: formatDateDdMmYyyy(first.dateIso),
    originalRouteName: first.routeName,
    originalSpeedKmh,
    originalDurationSeconds,
    originalDurationMin,
    originalDurationDisplay: formatDurationHms(originalDurationSeconds),
    latestPeriodLabel: latestPeriod.periodLabel,
    latestSpeedKmh: latestPeriod.avgSpeedKmh,
    latestDurationSeconds: latestPeriod.avgDurationSeconds,
    latestDurationDisplay: latestPeriod.avgDurationDisplay,
    netSpeedGainKmh: Number((latestPeriod.avgSpeedKmh - originalSpeedKmh).toFixed(2)),
    netTimeSavedSec: originalDurationSeconds - latestPeriod.avgDurationSeconds,
    tenureDays,
    totalSessions: chronological.length,
    points,
  };
}
