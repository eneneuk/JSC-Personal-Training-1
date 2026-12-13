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
  BikeAssumptions,
  BLUEPRINT_CONSTRAINTS,
  CycleLogEntry,
  RunCoordinatePoint,
  RunKmSplit,
  sanitizeId,
  SessionFootageClip,
} from '../types';
import { computeGeoRouteSignature, downsampleRoutePoints } from './runTracking';
import {
  formatBikeMakeAndModel,
  normalizeBikeAssumptions,
  parseBikeMakeAndModel,
} from './cycleTracking';
import { normalizeWeatherSnapshot } from './weatherClient';
import { normalizeSessionFootageClips } from './sessionFootageStorage';

export const CYCLE_LOGS_UPDATED_EVENT = 'collett-cycle-logs-updated';
export const ACTIVE_LIVE_CYCLE_SESSION_KEY = 'collett_active_live_cycle_session_v1';

export function normalizeCycleLogForPersistence(
  raw: CycleLogEntry,
  fallbackUserId?: string | null,
  fallbackUserName?: string | null
): CycleLogEntry {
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
      ? { speedMps: Math.max(0, Math.min(45, Number(pt.speedMps.toFixed(2)))) }
      : {}),
  }));

  if (safePoints.length === 0) {
    const baseLat = Number((Number.isFinite(raw.startLat) ? raw.startLat : 52.4582).toFixed(6));
    const baseLng = Number((Number.isFinite(raw.startLng) ? raw.startLng : -0.521).toFixed(6));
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
        timestampMs: Math.max(
          first.timestampMs + 1000,
          Date.parse(raw.endedAtIso || '') || first.timestampMs + 1000
        ),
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
      : computeGeoRouteSignature(safePoints);

  const parsedBike =
    raw.bikeMakeAndModel && (!raw.bikeMake || !raw.bikeModel)
      ? parseBikeMakeAndModel(raw.bikeMakeAndModel)
      : null;
  const bikeMake =
    (raw.bikeMake || parsedBike?.make || 'Trek')
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX) || 'Trek';
  const bikeModel =
    (raw.bikeModel || parsedBike?.model || 'Domane SL 6')
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MODEL_MAX) || 'Domane SL 6';
  const bikeMakeAndModel = formatBikeMakeAndModel(bikeMake, bikeModel, raw.bikeMakeAndModel);
  const bikeAssumptions: BikeAssumptions = normalizeBikeAssumptions(
    raw.bikeAssumptions,
    bikeMake,
    bikeModel
  );
  const normalizedWeather: ActivityWeatherSnapshot | undefined = raw.weather
    ? normalizeWeatherSnapshot(raw.weather)
    : undefined;
  const normalizedFootage = normalizeSessionFootageClips(raw.footageClips);

  return {
    id: sanitizeId(raw.id || `cyc_${Date.now()}`),
    activityType: 'cycling',
    userId: sanitizeId(raw.userId || fallbackUserId || auth.currentUser?.uid || 'collett_member'),
    userName:
      (raw.userName || fallbackUserName || 'Club Cyclist')
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX) || 'Club Cyclist',
    dateIso: dateClean,
    startedAtIso: (raw.startedAtIso || new Date().toISOString()).slice(0, 40),
    endedAtIso: (raw.endedAtIso || new Date().toISOString()).slice(0, 40),
    routeName:
      (raw.routeName || 'Logged GPS Cycle Ride')
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX) || 'Logged GPS Cycle Ride',
    routeSignature: signature,
    startLat: Number(firstPt.lat.toFixed(6)),
    startLng: Number(firstPt.lng.toFixed(6)),
    endLat: Number(lastPt.lat.toFixed(6)),
    endLng: Number(lastPt.lng.toFixed(6)),
    distanceMeters: Math.max(1, Math.min(400000, Math.round(Number(raw.distanceMeters) || 1))),
    durationSeconds: Math.max(1, Math.min(86400, Math.round(Number(raw.durationSeconds) || 1))),
    avgSpeedKmh: Math.max(0, Math.min(90, Number((Number(raw.avgSpeedKmh) || 0).toFixed(2)))),
    maxSpeedKmh: Math.max(0, Math.min(130, Number((Number(raw.maxSpeedKmh) || 0).toFixed(2)))),
    avgPaceSecPerKm: Math.max(0, Math.min(7200, Math.round(Number(raw.avgPaceSecPerKm) || 0))),
    caloriesBurned: Math.max(0, Math.min(25000, Math.round(Number(raw.caloriesBurned) || 0))),
    estimatedPowerWatts: Math.max(
      0,
      Math.min(3000, Math.round(Number(raw.estimatedPowerWatts) || 0))
    ),
    bodyweightKgUsed: Math.max(30, Math.min(300, Math.round(Number(raw.bodyweightKgUsed) || 76))),
    elevationGainM: Math.max(0, Math.min(15000, Math.round(Number(raw.elevationGainM) || 0))),
    points: safePoints,
    splits: safeSplits,
    source:
      raw.source === 'gps_live' || raw.source === 'gps_simulated' || raw.source === 'manual_route'
        ? raw.source
        : 'gps_live',
    bikeMake,
    bikeModel,
    bikeMakeAndModel,
    bikeAssumptions,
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

export function readActiveCycleSession(): CycleLogEntry | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_LIVE_CYCLE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CycleLogEntry;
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

export function writeActiveCycleSession(session: CycleLogEntry | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(ACTIVE_LIVE_CYCLE_SESSION_KEY);
    } else {
      window.localStorage.setItem(ACTIVE_LIVE_CYCLE_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore quota errors
  }
}

export function sortCycleLogsNewestFirst(rides: CycleLogEntry[]): CycleLogEntry[] {
  return rides.slice().sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso));
}

export function readStoredCycleLogs(): CycleLogEntry[] {
  const cached = readOfflineCache<CycleLogEntry[]>(OFFLINE_CACHE_KEYS.CYCLE_LOGS, []);
  if (!Array.isArray(cached)) return [];
  return sortCycleLogsNewestFirst(
    cached.filter((item) => item && Array.isArray(item.points) && item.points.length >= 2)
  );
}

export function writeStoredCycleLogs(rides: CycleLogEntry[]): CycleLogEntry[] {
  const sorted = sortCycleLogsNewestFirst(rides);
  writeOfflineCache(OFFLINE_CACHE_KEYS.CYCLE_LOGS, sorted);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CYCLE_LOGS_UPDATED_EVENT));
  }
  return sorted;
}

export function mergeCloudAndLocalCycleLogs(
  cloudRides: CycleLogEntry[],
  userId?: string | null
): CycleLogEntry[] {
  const local = readStoredCycleLogs();
  const byId: Record<string, CycleLogEntry> = {};
  for (const r of local) {
    if (!userId || r.userId === userId || !r.userId) {
      byId[r.id] = r;
    }
  }
  for (const r of cloudRides) {
    byId[r.id] = normalizeCycleLogForPersistence(r);
  }
  return writeStoredCycleLogs(Object.values(byId));
}

export async function syncSaveCycleLogToCloud(rawRide: CycleLogEntry): Promise<void> {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser || !firebaseUser.emailVerified) return;

  const clean = normalizeCycleLogForPersistence(
    rawRide,
    firebaseUser.uid,
    firebaseUser.displayName
  );
  if (clean.points.length < 2) return;

  const docRef = doc(db, 'cycleLogs', clean.id);
  try {
    await commitWithOfflineResilience(
      setDoc(docRef, {
        activityType: 'cycling',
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
        estimatedPowerWatts: clean.estimatedPowerWatts,
        bodyweightKgUsed: clean.bodyweightKgUsed,
        elevationGainM: clean.elevationGainM,
        points: clean.points,
        splits: clean.splits,
        source: clean.source,
        bikeMake: clean.bikeMake,
        bikeModel: clean.bikeModel,
        bikeAssumptions: clean.bikeAssumptions,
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
    handleFirestoreError(error, OperationType.WRITE, `cycleLogs/${clean.id}`);
  }
}

export async function syncDeleteCycleLogFromCloud(cycleIdRaw: string): Promise<void> {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser || !firebaseUser.emailVerified) return;

  const cycleId = sanitizeId(cycleIdRaw);
  if (!cycleId) return;

  try {
    await commitWithOfflineResilience(deleteDoc(doc(db, 'cycleLogs', cycleId)));
  } catch (error) {
    if (isFirestoreOfflineError(error)) return;
    handleFirestoreError(error, OperationType.DELETE, `cycleLogs/${cycleId}`);
  }
}

export async function syncUpdateCycleLogInCloud(
  cycleIdRaw: string,
  patch: {
    routeName?: string;
    notes?: string;
    bikeMake?: string;
    bikeModel?: string;
    bikeAssumptions?: BikeAssumptions;
  }
): Promise<void> {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser || !firebaseUser.emailVerified) return;

  const cycleId = sanitizeId(cycleIdRaw);
  if (!cycleId) return;

  const updatePayload: Record<string, unknown> = {};
  if (typeof patch.routeName === 'string' && patch.routeName.trim()) {
    updatePayload.routeName = patch.routeName
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX);
  }
  if (typeof patch.notes === 'string') {
    updatePayload.notes = patch.notes.trim().slice(0, BLUEPRINT_CONSTRAINTS.RUN_NOTES_MAX);
  }
  if (typeof patch.bikeMake === 'string' && patch.bikeMake.trim()) {
    updatePayload.bikeMake = patch.bikeMake.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX);
  }
  if (typeof patch.bikeModel === 'string' && patch.bikeModel.trim()) {
    updatePayload.bikeModel = patch.bikeModel.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MODEL_MAX);
  }
  if (patch.bikeAssumptions) {
    updatePayload.bikeAssumptions = normalizeBikeAssumptions(
      patch.bikeAssumptions,
      typeof patch.bikeMake === 'string' ? patch.bikeMake : 'Trek',
      typeof patch.bikeModel === 'string' ? patch.bikeModel : 'Domane SL 6'
    );
  }

  if (Object.keys(updatePayload).length === 0) return;

  try {
    await commitWithOfflineResilience(updateDoc(doc(db, 'cycleLogs', cycleId), updatePayload));
  } catch (error) {
    if (isFirestoreOfflineError(error)) return;
    handleFirestoreError(error, OperationType.UPDATE, `cycleLogs/${cycleId}`);
  }
}

export async function syncUpdateCycleFootageInCloud(
  cycleIdRaw: string,
  footageClips: SessionFootageClip[]
): Promise<void> {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser || !firebaseUser.emailVerified) return;

  const cycleId = sanitizeId(cycleIdRaw);
  if (!cycleId) return;

  const cleanClips = normalizeSessionFootageClips(footageClips);
  try {
    await commitWithOfflineResilience(
      updateDoc(doc(db, 'cycleLogs', cycleId), {
        footageClips: cleanClips,
      })
    );
  } catch (error) {
    if (isFirestoreOfflineError(error)) return;
    handleFirestoreError(error, OperationType.UPDATE, `cycleLogs/${cycleId}`);
  }
}

