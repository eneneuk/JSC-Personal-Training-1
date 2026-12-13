import {
  BLUEPRINT_CONSTRAINTS,
  RunCoordinatePoint,
  sanitizeId,
  SessionFootageClip,
  SessionFootageSource,
} from '../types';

const DB_NAME = 'collett_session_footage_v1';
const DB_VERSION = 1;
const STORE_NAME = 'clips';

const memoryFallbackBlobs = new Map<string, Blob>();

function openFootageDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveFootageBlob(clipId: string, blob: Blob): Promise<void> {
  const safeId = sanitizeId(clipId);
  memoryFallbackBlobs.set(safeId, blob);

  const db = await openFootageDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        id: safeId,
        blob,
        updatedAtMs: Date.now(),
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadFootageBlob(clipId: string): Promise<Blob | null> {
  const safeId = sanitizeId(clipId);
  const mem = memoryFallbackBlobs.get(safeId);
  if (mem) return mem;

  const db = await openFootageDb();
  if (!db) return null;

  return new Promise<Blob | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(safeId);
      req.onsuccess = () => {
        const rec = req.result as { id: string; blob?: Blob } | undefined;
        if (rec?.blob instanceof Blob) {
          memoryFallbackBlobs.set(safeId, rec.blob);
          resolve(rec.blob);
        } else {
          resolve(null);
        }
        db.close();
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteFootageBlob(clipId: string): Promise<void> {
  const safeId = sanitizeId(clipId);
  memoryFallbackBlobs.delete(safeId);

  const db = await openFootageDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(safeId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function deleteFootageBlobsForClips(
  clips?: SessionFootageClip[] | null
): Promise<void> {
  if (!Array.isArray(clips) || clips.length === 0) return;
  await Promise.all(
    clips
      .filter((clip): clip is SessionFootageClip => Boolean(clip && clip.id))
      .map((clip) => deleteFootageBlob(clip.id))
  );
}

export async function createFootageObjectUrl(clipId: string): Promise<string | null> {
  if (typeof URL === 'undefined') return null;
  const blob = await loadFootageBlob(clipId);
  if (!blob) return null;
  return URL.createObjectURL(blob);
}

export function formatBytesReadable(sizeBytes: number): string {
  const safe = Math.max(0, Number(sizeBytes) || 0);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatSessionElapsedStamp(seconds?: number): string {
  const safe = Math.max(0, Math.round(Number(seconds) || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function pickSupportedVideoMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'video/webm';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // keep scanning
    }
  }
  return 'video/webm';
}

export function formatFootageSourceLabel(source: SessionFootageSource): string {
  switch (source) {
    case 'camera_hud_composite':
      return 'Live Camera + HUD';
    case 'camera_live':
      return 'Live Camera POV';
    case 'telemetry_canvas':
      return 'HUD Route Cam';
    case 'uploaded_video':
      return 'Uploaded Video';
    default:
      return 'Session Video';
  }
}

export function normalizeSessionFootageClips(
  rawClips?: SessionFootageClip[] | null
): SessionFootageClip[] {
  if (!Array.isArray(rawClips) || rawClips.length === 0) return [];
  const validSources: SessionFootageSource[] = [
    'camera_live',
    'camera_hud_composite',
    'telemetry_canvas',
    'uploaded_video',
  ];
  const seen = new Set<string>();
  const cleaned: SessionFootageClip[] = [];

  for (const raw of rawClips) {
    if (!raw || typeof raw !== 'object') continue;
    const id = sanitizeId(raw.id || `clip_${Date.now()}`);
    if (seen.has(id)) continue;
    seen.add(id);

    const source: SessionFootageSource = validSources.includes(raw.source)
      ? raw.source
      : 'camera_live';
    const label =
      (raw.label || formatFootageSourceLabel(source))
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.FOOTAGE_LABEL_MAX) || 'Session Footage';

    const entry: SessionFootageClip = {
      id,
      recordedAtIso: (raw.recordedAtIso || new Date().toISOString()).slice(0, 40),
      durationSeconds: Math.max(1, Math.min(86400, Math.round(Number(raw.durationSeconds) || 1))),
      mimeType: (raw.mimeType || 'video/webm').trim().slice(0, 80) || 'video/webm',
      sizeBytes: Math.max(1, Math.min(524288000, Math.round(Number(raw.sizeBytes) || 1))),
      source,
      label,
    };

    if (typeof raw.lat === 'number' && Number.isFinite(raw.lat) && typeof raw.lng === 'number' && Number.isFinite(raw.lng)) {
      entry.lat = Number(Math.max(-90, Math.min(90, raw.lat)).toFixed(6));
      entry.lng = Number(Math.max(-180, Math.min(180, raw.lng)).toFixed(6));
    }
    if (typeof raw.altitudeMeters === 'number' && Number.isFinite(raw.altitudeMeters)) {
      entry.altitudeMeters = Number(Math.max(-500, Math.min(10000, raw.altitudeMeters)).toFixed(1));
    }
    if (typeof raw.sessionElapsedSeconds === 'number' && Number.isFinite(raw.sessionElapsedSeconds)) {
      entry.sessionElapsedSeconds = Math.max(0, Math.min(86400, Math.round(raw.sessionElapsedSeconds)));
    }
    if (typeof raw.distanceMeters === 'number' && Number.isFinite(raw.distanceMeters)) {
      entry.distanceMeters = Math.max(0, Math.min(400000, Math.round(raw.distanceMeters)));
    }
    if (typeof raw.kmIndex === 'number' && Number.isFinite(raw.kmIndex)) {
      entry.kmIndex = Math.max(1, Math.min(100, Math.round(raw.kmIndex)));
    }
    if (typeof raw.speedKmhAtCapture === 'number' && Number.isFinite(raw.speedKmhAtCapture)) {
      entry.speedKmhAtCapture = Number(Math.max(0, Math.min(150, raw.speedKmhAtCapture)).toFixed(1));
    }

    cleaned.push(entry);

    if (cleaned.length >= BLUEPRINT_CONSTRAINTS.FOOTAGE_CLIPS_MAX) break;
  }

  return cleaned;
}

export interface ResolvedClipMapPlacement {
  lat: number;
  lng: number;
  altitudeMeters?: number;
  kmIndex: number;
  distanceMeters: number;
  sessionElapsedSeconds: number;
  speedKmhAtCapture?: number;
  isExactGeotag: boolean;
}

function haversineMetersBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function resolveClipMapPlacement(
  clip: SessionFootageClip,
  points: RunCoordinatePoint[],
  totalDistanceMeters = 0,
  totalDurationSeconds = 0,
  sessionStartedAtIso?: string,
  clipIndex = 0,
  totalClipsCount = 1
): ResolvedClipMapPlacement | null {
  const hasExplicitCoords =
    typeof clip.lat === 'number' &&
    Number.isFinite(clip.lat) &&
    typeof clip.lng === 'number' &&
    Number.isFinite(clip.lng);

  let resolvedElapsed =
    typeof clip.sessionElapsedSeconds === 'number' && Number.isFinite(clip.sessionElapsedSeconds)
      ? Math.max(0, Math.round(clip.sessionElapsedSeconds))
      : undefined;

  if (resolvedElapsed === undefined && sessionStartedAtIso) {
    const startMs = new Date(sessionStartedAtIso).getTime();
    const clipMs = new Date(clip.recordedAtIso).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(clipMs) && clipMs >= startMs) {
      resolvedElapsed = Math.min(
        Math.max(1, totalDurationSeconds || 86400),
        Math.round((clipMs - startMs) / 1000)
      );
    }
  }

  if (hasExplicitCoords) {
    const dist =
      typeof clip.distanceMeters === 'number' && Number.isFinite(clip.distanceMeters)
        ? clip.distanceMeters
        : 0;
    const kmIdx =
      typeof clip.kmIndex === 'number' && Number.isFinite(clip.kmIndex)
        ? clip.kmIndex
        : Math.max(1, Math.floor(dist / 1000) + 1);
    return {
      lat: clip.lat as number,
      lng: clip.lng as number,
      altitudeMeters: clip.altitudeMeters,
      kmIndex: kmIdx,
      distanceMeters: dist,
      sessionElapsedSeconds: resolvedElapsed ?? 0,
      speedKmhAtCapture: clip.speedKmhAtCapture,
      isExactGeotag: true,
    };
  }

  if (!Array.isArray(points) || points.length === 0) {
    return null;
  }

  if (points.length === 1) {
    return {
      lat: points[0].lat,
      lng: points[0].lng,
      altitudeMeters: points[0].altitudeMeters,
      kmIndex: clip.kmIndex ?? 1,
      distanceMeters: clip.distanceMeters ?? 0,
      sessionElapsedSeconds: resolvedElapsed ?? 0,
      speedKmhAtCapture: clip.speedKmhAtCapture,
      isExactGeotag: false,
    };
  }

  // Compute cumulative distance along route points
  const cumMeters: number[] = [0];
  for (let i = 1; i < points.length; i += 1) {
    cumMeters.push(
      cumMeters[i - 1] +
        haversineMetersBetween(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng)
    );
  }
  const routeLenM = Math.max(1, cumMeters[cumMeters.length - 1] || totalDistanceMeters || 1000);

  let ratio = 0.5;
  if (typeof clip.distanceMeters === 'number' && totalDistanceMeters > 0) {
    ratio = Math.max(0, Math.min(1, clip.distanceMeters / totalDistanceMeters));
  } else if (resolvedElapsed !== undefined && totalDurationSeconds > 0) {
    ratio = Math.max(0, Math.min(1, resolvedElapsed / totalDurationSeconds));
  } else {
    // Parse "Km N" hint from label if present, else space clips evenly along route
    const kmMatch = clip.label.match(/km\s*(\d+)/i);
    if (kmMatch && totalDistanceMeters > 0) {
      const hintedKm = Math.max(1, Number(kmMatch[1]) || 1);
      ratio = Math.max(0.05, Math.min(0.95, ((hintedKm - 0.5) * 1000) / totalDistanceMeters));
    } else {
      ratio = (clipIndex + 1) / (Math.max(1, totalClipsCount) + 1);
    }
  }

  const targetM = ratio * routeLenM;
  let segIdx = 0;
  for (let i = 1; i < cumMeters.length; i += 1) {
    if (cumMeters[i] >= targetM) {
      segIdx = i - 1;
      break;
    }
    segIdx = i - 1;
  }
  const pA = points[segIdx];
  const pB = points[Math.min(points.length - 1, segIdx + 1)];
  const segSpan = Math.max(0.001, cumMeters[Math.min(cumMeters.length - 1, segIdx + 1)] - cumMeters[segIdx]);
  const t = Math.max(0, Math.min(1, (targetM - cumMeters[segIdx]) / segSpan));

  const lat = Number((pA.lat + (pB.lat - pA.lat) * t).toFixed(6));
  const lng = Number((pA.lng + (pB.lng - pA.lng) * t).toFixed(6));
  const alt =
    typeof pA.altitudeMeters === 'number' && typeof pB.altitudeMeters === 'number'
      ? Number((pA.altitudeMeters + (pB.altitudeMeters - pA.altitudeMeters) * t).toFixed(1))
      : pA.altitudeMeters ?? pB.altitudeMeters;

  const estDist =
    clip.distanceMeters ?? Math.round(ratio * Math.max(routeLenM, totalDistanceMeters));
  const estElapsed =
    resolvedElapsed ?? Math.round(ratio * Math.max(0, totalDurationSeconds));

  return {
    lat,
    lng,
    altitudeMeters: clip.altitudeMeters ?? alt,
    kmIndex: clip.kmIndex ?? Math.max(1, Math.floor(estDist / 1000) + 1),
    distanceMeters: estDist,
    sessionElapsedSeconds: estElapsed,
    speedKmhAtCapture: clip.speedKmhAtCapture,
    isExactGeotag: false,
  };
}
