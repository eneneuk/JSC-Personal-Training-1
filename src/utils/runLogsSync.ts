import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  commitWithOfflineResilience,
  db,
  handleFirestoreError,
  isFirestoreOfflineError,
  OFFLINE_CACHE_KEYS,
  OperationType,
  readOfflineCache,
  writeOfflineCache,
} from '../firebase';
import {
  ActivityWeatherSnapshot,
  BLUEPRINT_CONSTRAINTS,
  RunCoordinatePoint,
  RunKmSplit,
  RunLogEntry,
  sanitizeId,
  SessionFootageClip,
} from '../types';
import { computeGeoRouteSignature, downsampleRoutePoints } from './runTracking';
import { normalizeWeatherSnapshot } from './weatherClient';
import { normalizeSessionFootageClips } from './sessionFootageStorage';

export const RUN_LOGS_UPDATED_EVENT = 'collett-run-logs-updated';

export function normalizeRunLogForPersistence(
  raw: RunLogEntry,
  fallbackUserId?: string | null,
  fallbackUserName?: string | null
): RunLogEntry {
  let safePoints: RunCoordinatePoint[] = downsampleRoutePoints(
    (raw.points || []).filter(
      (pt) =>
        Number.isFinite(pt.lat) &&
        Number.isFinite(pt.lng) &&
        pt.lat >= -90 &&
        pt.lat <= 90 &&
        pt.lng >= -180 &&
        pt.lng <= 180
    ),
    90
  ).map((pt) => ({
    lat: Number(pt.lat.toFixed(6)),
    lng: Number(pt.lng.toFixed(6)),
    timestampMs: Math.max(0, Math.round(Number(pt.timestampMs) || Date.now())),
    ...(typeof pt.accuracyMeters === 'number' && Number.isFinite(pt.accuracyMeters)
      ? { accuracyMeters: Math.max(0, Math.min(5000, Math.round(pt.accuracyMeters))) }
      : {}),
    ...(typeof pt.altitudeMeters === 'number' && Number.isFinite(pt.altitudeMeters)
      ? { altitudeMeters: Math.max(-500, Math.min(10000, Number(pt.altitudeMeters.toFixed(1)))) }
      : {}),
    ...(typeof pt.speedMps === 'number' && Number.isFinite(pt.speedMps)
      ? { speedMps: Math.max(0, Math.min(25, Number(pt.speedMps.toFixed(2)))) }
      : {}),
  }));

  if (safePoints.length === 0) {
    const baseLat = Number((Number.isFinite(raw.startLat) ? raw.startLat : 52.27565).toFixed(6));
    const baseLng = Number((Number.isFinite(raw.startLng) ? raw.startLng : -0.60095).toFixed(6));
    const startMs = Date.parse(raw.startedAtIso || '') || Date.now() - 60000;
    const endMs = Date.parse(raw.endedAtIso || '') || startMs + 1000;
    safePoints = [
      { lat: baseLat, lng: baseLng, timestampMs: Math.max(0, startMs) },
      {
        lat: Number((Number.isFinite(raw.endLat) ? raw.endLat : baseLat).toFixed(6)),
        lng: Number((Number.isFinite(raw.endLng) ? raw.endLng : baseLng).toFixed(6)),
        timestampMs: Math.max(startMs + 1000, endMs),
      },
    ];
  } else if (safePoints.length === 1) {
    const first = safePoints[0];
    safePoints = [
      first,
      {
        lat: Number((Number.isFinite(raw.endLat) ? raw.endLat : first.lat).toFixed(6)),
        lng: Number((Number.isFinite(raw.endLng) ? raw.endLng : first.lng).toFixed(6)),
        timestampMs: Math.max(first.timestampMs + 1000, Date.parse(raw.endedAtIso || '') || first.timestampMs + 1000),
        ...(typeof first.accuracyMeters === 'number' ? { accuracyMeters: first.accuracyMeters } : {}),
        ...(typeof first.altitudeMeters === 'number' ? { altitudeMeters: first.altitudeMeters } : {}),
      },
    ];
  }

  const safeSplits: RunKmSplit[] = (raw.splits || [])
    .slice(0, BLUEPRINT_CONSTRAINTS.RUN_SPLITS_MAX)
    .map((sp, i) => ({
      kmIndex: Math.max(1, Math.round(Number(sp.kmIndex) || i + 1)),
      splitSeconds: Math.max(1, Math.round(Number(sp.splitSeconds) || 1)),
      paceSecPerKm: Math.max(0, Math.round(Number(sp.paceSecPerKm) || 0)),
      ...(typeof sp.elevationDeltaM === 'number' && Number.isFinite(sp.elevationDeltaM)
        ? { elevationDeltaM: Math.round(sp.elevationDeltaM) }
        : {}),
    }));

  const dateClean = BLUEPRINT_CONSTRAINTS.DATE_ISO_PATTERN.test(raw.dateIso || '')
    ? raw.dateIso
    : new Date().toISOString().slice(0, 10);

  const firstPt = safePoints[0];
  const lastPt = safePoints[safePoints.length - 1];

  const signature =
    raw.routeSignature && raw.routeSignature.length >= 3
      ? raw.routeSignature.slice(0, 120)
      : safePoints.length >= 2
        ? computeGeoRouteSignature(safePoints)
        : 'geo_manual_route';

  const normalizedWeather: ActivityWeatherSnapshot | undefined = raw.weather
    ? normalizeWeatherSnapshot(raw.weather)
    : undefined;
  const normalizedFootage = normalizeSessionFootageClips(raw.footageClips);

  return {
    id: sanitizeId(raw.id || `run_${Date.now()}`),
    userId: sanitizeId(raw.userId || fallbackUserId || auth.currentUser?.uid || 'collett_member'),
    userName: (raw.userName || fallbackUserName || 'Club Runner')
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX) || 'Club Runner',
    dateIso: dateClean,
    startedAtIso: (raw.startedAtIso || new Date().toISOString()).slice(0, 40),
    endedAtIso: (raw.endedAtIso || new Date().toISOString()).slice(0, 40),
    routeName:
      (raw.routeName || 'Logged GPS Run')
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX) || 'Logged GPS Run',
    routeSignature: signature,
    startLat: Number(firstPt.lat.toFixed(6)),
    startLng: Number(firstPt.lng.toFixed(6)),
    endLat: Number(lastPt.lat.toFixed(6)),
    endLng: Number(lastPt.lng.toFixed(6)),
    distanceMeters: Math.max(1, Math.min(200000, Math.round(Number(raw.distanceMeters) || 1))),
    durationSeconds: Math.max(1, Math.min(86400, Math.round(Number(raw.durationSeconds) || 1))),
    avgSpeedKmh: Math.max(0, Math.min(60, Number((Number(raw.avgSpeedKmh) || 0).toFixed(2)))),
    maxSpeedKmh: Math.max(0, Math.min(70, Number((Number(raw.maxSpeedKmh) || 0).toFixed(2)))),
    avgPaceSecPerKm: Math.max(0, Math.min(7200, Math.round(Number(raw.avgPaceSecPerKm) || 0))),
    caloriesBurned: Math.max(0, Math.min(20000, Math.round(Number(raw.caloriesBurned) || 0))),
    bodyweightKgUsed: Math.max(30, Math.min(300, Math.round(Number(raw.bodyweightKgUsed) || 75))),
    elevationGainM: Math.max(0, Math.min(10000, Math.round(Number(raw.elevationGainM) || 0))),
    points: safePoints,
    splits: safeSplits,
    source:
      raw.source === 'gps_live' || raw.source === 'gps_simulated' || raw.source === 'manual_route'
        ? raw.source
        : 'gps_live',
    ...(normalizedWeather ? { weather: normalizedWeather } : {}),
    ...(normalizedFootage.length > 0 ? { footageClips: normalizedFootage } : {}),
    notes: (raw.notes || '').trim().slice(0, BLUEPRINT_CONSTRAINTS.RUN_NOTES_MAX),
    status: 'completed',
    ...(typeof raw.startTimestampMs === 'number' && Number.isFinite(raw.startTimestampMs)
      ? { startTimestampMs: Math.round(raw.startTimestampMs) }
      : {}),
    ...(typeof raw.endTimestampMs === 'number' && Number.isFinite(raw.endTimestampMs)
      ? { endTimestampMs: Math.round(raw.endTimestampMs) }
      : {}),
  };
}

export const ACTIVE_LIVE_RUN_SESSION_KEY = 'collett_active_live_run_session_v1';

export function readActiveRunSession(): RunLogEntry | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_LIVE_RUN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RunLogEntry;
    if (
      !parsed ||
      typeof parsed.id !== 'string' ||
      !Array.isArray(parsed.points) ||
      parsed.points.length === 0 ||
      (parsed.status !== 'tracking' && parsed.status !== 'paused')
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeActiveRunSession(session: RunLogEntry | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(ACTIVE_LIVE_RUN_SESSION_KEY);
    } else {
      window.localStorage.setItem(ACTIVE_LIVE_RUN_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function sortRunLogsNewestFirst(runs: RunLogEntry[]): RunLogEntry[] {
  return runs.slice().sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso));
}

export function readStoredRunLogs(): RunLogEntry[] {
  const cached = readOfflineCache<RunLogEntry[]>(OFFLINE_CACHE_KEYS.RUN_LOGS, []);
  if (!Array.isArray(cached)) return [];
  return sortRunLogsNewestFirst(
    cached.filter((item) => item && Array.isArray(item.points) && item.points.length >= 2)
  );
}

export function writeStoredRunLogs(runs: RunLogEntry[]): RunLogEntry[] {
  const sorted = sortRunLogsNewestFirst(runs);
  writeOfflineCache(OFFLINE_CACHE_KEYS.RUN_LOGS, sorted);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RUN_LOGS_UPDATED_EVENT));
  }
  return sorted;
}

export function mergeCloudAndLocalRunLogs(
  cloudRuns: RunLogEntry[],
  userId?: string | null
): RunLogEntry[] {
  const local = readStoredRunLogs();
  const byId: Record<string, RunLogEntry> = {};
  for (const r of local) {
    if (!userId || r.userId === userId || !r.userId) {
      byId[r.id] = r;
    }
  }
  for (const r of cloudRuns) {
    byId[r.id] = normalizeRunLogForPersistence(r);
  }
  return writeStoredRunLogs(Object.values(byId));
}

export async function syncSaveRunLogToCloud(rawRun: RunLogEntry): Promise<void> {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser || !firebaseUser.emailVerified) return;

  const clean = normalizeRunLogForPersistence(
    rawRun,
    firebaseUser.uid,
    firebaseUser.displayName
  );
  if (clean.points.length < 2) return;

  const docRef = doc(db, 'runLogs', clean.id);
  try {
    await commitWithOfflineResilience(
      setDoc(docRef, {
        userId: firebaseUser.uid,
        userName: clean.userName,
        dateIso: clean.dateIso,
        startedAtIso: clean.startedAtIso,
        endedAtIso: clean.endedAtIso,
        routeName: clean.routeName,
        routeSignature: clean.routeSignature,
        startLat: clean.startLat,
        startLng: clean.startLng,
        endLat: clean.endLat,
        endLng: clean.endLng,
        distanceMeters: clean.distanceMeters,
        durationSeconds: clean.durationSeconds,
        avgSpeedKmh: clean.avgSpeedKmh,
        maxSpeedKmh: clean.maxSpeedKmh,
        avgPaceSecPerKm: clean.avgPaceSecPerKm,
        caloriesBurned: clean.caloriesBurned,
        bodyweightKgUsed: clean.bodyweightKgUsed,
        elevationGainM: clean.elevationGainM,
        points: clean.points,
        splits: clean.splits,
        source: clean.source,
        ...(clean.weather ? { weather: clean.weather } : {}),
        ...(clean.footageClips && clean.footageClips.length > 0
          ? { footageClips: clean.footageClips }
          : {}),
        notes: clean.notes,
        createdAt: serverTimestamp(),
      })
    );
  } catch (error) {
    if (isFirestoreOfflineError(error)) return;
    handleFirestoreError(error, OperationType.WRITE, `runLogs/${clean.id}`);
  }
}

export async function syncDeleteRunLogFromCloud(runIdRaw: string): Promise<void> {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser || !firebaseUser.emailVerified) return;

  const runId = sanitizeId(runIdRaw);
  if (!runId) return;

  try {
    await commitWithOfflineResilience(deleteDoc(doc(db, 'runLogs', runId)));
  } catch (error) {
    if (isFirestoreOfflineError(error)) return;
    handleFirestoreError(error, OperationType.DELETE, `runLogs/${runId}`);
  }
}

export async function syncRenameRunLogInCloud(
  runIdRaw: string,
  nextRouteName: string,
  nextNotes?: string
): Promise<void> {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser || !firebaseUser.emailVerified) return;

  const runId = sanitizeId(runIdRaw);
  if (!runId) return;

  const cleanRouteName = nextRouteName
    .trim()
    .slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX);
  if (!cleanRouteName) return;

  const updatePayload: { routeName: string; notes?: string } = {
    routeName: cleanRouteName,
  };
  if (typeof nextNotes === 'string') {
    updatePayload.notes = nextNotes.trim().slice(0, BLUEPRINT_CONSTRAINTS.RUN_NOTES_MAX);
  }

  try {
    await commitWithOfflineResilience(updateDoc(doc(db, 'runLogs', runId), updatePayload));
  } catch (error) {
    if (isFirestoreOfflineError(error)) return;
    handleFirestoreError(error, OperationType.UPDATE, `runLogs/${runId}`);
  }
}

export async function syncUpdateRunFootageInCloud(
  runIdRaw: string,
  footageClips: SessionFootageClip[]
): Promise<void> {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser || !firebaseUser.emailVerified) return;

  const runId = sanitizeId(runIdRaw);
  if (!runId) return;

  const cleanClips = normalizeSessionFootageClips(footageClips);
  try {
    await commitWithOfflineResilience(
      updateDoc(doc(db, 'runLogs', runId), {
        footageClips: cleanClips,
      })
    );
  } catch (error) {
    if (isFirestoreOfflineError(error)) return;
    handleFirestoreError(error, OperationType.UPDATE, `runLogs/${runId}`);
  }
}


