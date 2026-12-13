import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  Clock,
  Cloud,
  Download,
  Eye,
  EyeOff,
  Film,
  MapPin,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Square,
  Timer,
  Trash2,
  Upload,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  ActivityWeatherSnapshot,
  BLUEPRINT_CONSTRAINTS,
  RunCoordinatePoint,
  sanitizeId,
  SessionFootageClip,
  SessionFootageSource,
} from '../types';
import { formatDurationHms } from '../utils/runTracking';
import {
  createFootageObjectUrl,
  deleteFootageBlob,
  formatBytesReadable,
  formatFootageSourceLabel,
  formatSessionElapsedStamp,
  pickSupportedVideoMimeType,
  resolveClipMapPlacement,
  saveFootageBlob,
} from '../utils/sessionFootageStorage';

export interface LiveSessionFootageRecorderProps {
  activityType: 'running' | 'cycling';
  userId?: string | null;
  routeName: string;
  liveSpeedKmh: number;
  liveDistanceMeters: number;
  elapsedSeconds: number;
  extraTelemetryLabel?: string;
  weather?: ActivityWeatherSnapshot | null;
  points: RunCoordinatePoint[];
  clips: SessionFootageClip[];
  onClipCaptured: (clip: SessionFootageClip) => void;
  onRemoveClip: (clipId: string) => void;
  onFocusClipOnMap?: (clip: SessionFootageClip) => void;
  compact?: boolean;
  isRegisteredClient?: boolean;
  titleLabel?: string;
  autoOpenPreviewTrigger?: number;
  onOpenProfileVault?: () => void;
}

interface CaptureGeotagSnapshot {
  lat?: number;
  lng?: number;
  altitudeMeters?: number;
  sessionElapsedSeconds: number;
  distanceMeters: number;
  kmIndex: number;
  speedKmhAtCapture: number;
}

function formatShortDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}

async function probeVideoFileDurationSeconds(file: File): Promise<number> {
  try {
    return await new Promise<number>((resolve) => {
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      const objectUrl = URL.createObjectURL(file);
      probe.onloadedmetadata = () => {
        const secs = Number.isFinite(probe.duration) ? Math.max(1, Math.round(probe.duration)) : 5;
        URL.revokeObjectURL(objectUrl);
        resolve(secs);
      };
      probe.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(5);
      };
      probe.src = objectUrl;
    });
  } catch {
    return 5;
  }
}

async function resolveFallbackDevicePosition(): Promise<{
  lat: number;
  lng: number;
  altitudeMeters?: number;
} | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  return new Promise((resolve) => {
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 1800);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          altitudeMeters:
            typeof pos.coords.altitude === 'number' && Number.isFinite(pos.coords.altitude)
              ? Number(pos.coords.altitude.toFixed(1))
              : undefined,
        });
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        resolve(null);
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 1600 }
    );
  });
}

export const SessionFootageGallery: React.FC<{
  clips: SessionFootageClip[];
  onRemoveClip?: (clipId: string) => void;
  onAttachClip?: (clip: SessionFootageClip) => void;
  onFocusClipOnMap?: (clip: SessionFootageClip) => void;
  onOpenProfileVault?: () => void;
  activityType: 'running' | 'cycling';
  routeName: string;
  userId?: string | null;
  compact?: boolean;
  routePoints?: RunCoordinatePoint[];
  sessionDistanceMeters?: number;
  sessionDurationSeconds?: number;
  sessionStartedAtIso?: string;
}> = ({
  clips,
  onRemoveClip,
  onAttachClip,
  onFocusClipOnMap,
  onOpenProfileVault,
  activityType,
  routeName,
  userId,
  compact = false,
  routePoints = [],
  sessionDistanceMeters = 0,
  sessionDurationSeconds = 0,
  sessionStartedAtIso,
}) => {
  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [activeVideoUrl, setActiveVideoUrl] = useState<string | null>(null);
  const [loadingClipId, setLoadingClipId] = useState<string | null>(null);
  const [missingBlobNotice, setMissingBlobNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (activeVideoUrl) {
        URL.revokeObjectURL(activeVideoUrl);
      }
    };
  }, [activeVideoUrl]);

  const handleTogglePlay = async (clip: SessionFootageClip) => {
    setMissingBlobNotice(null);
    if (activeClipId === clip.id) {
      if (activeVideoUrl) URL.revokeObjectURL(activeVideoUrl);
      setActiveClipId(null);
      setActiveVideoUrl(null);
      return;
    }

    setLoadingClipId(clip.id);
    const url = await createFootageObjectUrl(clip.id);
    setLoadingClipId(null);
    if (!url) {
      setMissingBlobNotice(
        'Video file is stored locally on the recording device browser. Re-attach or record on this device to play inline.'
      );
      return;
    }
    if (activeVideoUrl) URL.revokeObjectURL(activeVideoUrl);
    setActiveVideoUrl(url);
    setActiveClipId(clip.id);
  };

  const handleDownloadClip = async (clip: SessionFootageClip) => {
    setMissingBlobNotice(null);
    const url = await createFootageObjectUrl(clip.id);
    if (!url) {
      setMissingBlobNotice('Local video blob is not present on this browser for download.');
      return;
    }
    const ext = clip.mimeType.includes('mp4') ? 'mp4' : 'webm';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeId(routeName || activityType)}_${clip.id}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleIngestVideoFile = async (
    file: File | undefined,
    sourceOverride: SessionFootageSource,
    defaultSuffix: string
  ) => {
    if (!file || !onAttachClip) return;
    if (clips.length >= BLUEPRINT_CONSTRAINTS.FOOTAGE_CLIPS_MAX) return;

    const clipId = sanitizeId(`clip_${(userId || 'usr').slice(0, 6)}_${Date.now()}`);
    const durationSeconds = await probeVideoFileDurationSeconds(file);

    const lastPt = routePoints.length > 0 ? routePoints[routePoints.length - 1] : null;
    const fallbackGeo = !lastPt ? await resolveFallbackDevicePosition() : null;
    const lat = lastPt ? Number(lastPt.lat.toFixed(6)) : fallbackGeo?.lat;
    const lng = lastPt ? Number(lastPt.lng.toFixed(6)) : fallbackGeo?.lng;
    const altitudeMeters =
      typeof lastPt?.altitudeMeters === 'number'
        ? Number(lastPt.altitudeMeters.toFixed(1))
        : fallbackGeo?.altitudeMeters;

    const distM = Math.max(0, Math.round(sessionDistanceMeters || 0));
    const kmIdx = Math.max(1, Math.min(100, Math.floor(distM / 1000) + 1));
    const elapsedSec = Math.max(0, Math.min(86400, Math.round(sessionDurationSeconds || 0)));

    await saveFootageBlob(clipId, file);
    const attachedClip: SessionFootageClip = {
      id: clipId,
      recordedAtIso: new Date().toISOString(),
      durationSeconds: Math.max(1, Math.min(86400, durationSeconds)),
      mimeType: (file.type || 'video/mp4').slice(0, 80),
      sizeBytes: Math.max(1, file.size),
      source: sourceOverride,
      label: (file.name.replace(/\.[^.]+$/, '') || `${routeName} ${defaultSuffix}`).slice(
        0,
        BLUEPRINT_CONSTRAINTS.FOOTAGE_LABEL_MAX
      ),
      sessionElapsedSeconds: elapsedSec,
      distanceMeters: distM,
      kmIndex: kmIdx,
    };
    if (typeof lat === 'number' && typeof lng === 'number') {
      attachedClip.lat = lat;
      attachedClip.lng = lng;
    }
    if (typeof altitudeMeters === 'number') {
      attachedClip.altitudeMeters = altitudeMeters;
    }
    onAttachClip(attachedClip);
  };

  const activeClip = clips.find((c) => c.id === activeClipId) || null;
  const activeClipPlacement = activeClip
    ? resolveClipMapPlacement(
        activeClip,
        routePoints,
        sessionDistanceMeters,
        sessionDurationSeconds,
        sessionStartedAtIso,
        Math.max(0, clips.findIndex((c) => c.id === activeClip.id)),
        clips.length
      )
    : null;

  if (clips.length === 0 && !onAttachClip) {
    return null;
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-800">
          <Film className="h-3.5 w-3.5 text-slate-600" />
          <span>
            Collett PT Cloud Security Footage ({clips.length}/{BLUEPRINT_CONSTRAINTS.FOOTAGE_CLIPS_MAX})
          </span>
          {clips.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
              <Cloud className="h-3 w-3 text-emerald-700" />
              Synced to Collett PT Cloud (Firebase)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onAttachClip && clips.length < BLUEPRINT_CONSTRAINTS.FOOTAGE_CLIPS_MAX && (
            <>
              <input
                ref={mobileCameraInputRef}
                type="file"
                accept="video/*"
                capture="environment"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  void handleIngestVideoFile(f, 'camera_live', 'Mobile POV');
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => mobileCameraInputRef.current?.click()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors cursor-pointer whitespace-nowrap ${
                  activityType === 'cycling'
                    ? 'bg-sky-600 hover:bg-sky-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
                title="Record directly using your mobile phone camera and geotag to this route"
              >
                <Smartphone className="h-3 w-3" />
                <span>Mobile Cam Record</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  void handleIngestVideoFile(f, 'uploaded_video', 'POV Video');
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="h-3 w-3" />
                <span>Attach Video</span>
              </button>
            </>
          )}

          {onOpenProfileVault && clips.length > 0 && (
            <button
              type="button"
              onClick={onOpenProfileVault}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-900 bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>View on Profile</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {missingBlobNotice && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
          {missingBlobNotice}
        </p>
      )}

      {activeClip && activeVideoUrl && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3 py-1.5 text-[11px] text-slate-300">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="truncate font-semibold text-white">{activeClip.label}</span>
              <span className="font-mono text-[10px] text-emerald-300 tabular-nums">
                @{formatSessionElapsedStamp(activeClipPlacement?.sessionElapsedSeconds ?? activeClip.sessionElapsedSeconds)}
              </span>
              {activeClipPlacement && (
                <span className="font-mono text-[10px] text-sky-300 tabular-nums">
                  Km {activeClipPlacement.kmIndex} · {activeClipPlacement.lat.toFixed(4)}, {activeClipPlacement.lng.toFixed(4)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {onFocusClipOnMap && (
                <button
                  type="button"
                  onClick={() => onFocusClipOnMap(activeClip)}
                  className="inline-flex items-center gap-1 rounded bg-sky-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-sky-500 cursor-pointer whitespace-nowrap"
                >
                  <MapPin className="h-2.5 w-2.5" />
                  Locate on Map
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (activeVideoUrl) URL.revokeObjectURL(activeVideoUrl);
                  setActiveVideoUrl(null);
                  setActiveClipId(null);
                }}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-3 w-3" />
                Close
              </button>
            </div>
          </div>
          <video
            src={activeVideoUrl || undefined}
            controls
            autoPlay
            playsInline
            className={compact ? 'max-h-64 w-full bg-black' : 'max-h-96 w-full bg-black'}
          />
        </div>
      )}

      {clips.length > 0 && (
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {clips.map((clip, idx) => {
            const isPlaying = activeClipId === clip.id;
            const placement = resolveClipMapPlacement(
              clip,
              routePoints,
              sessionDistanceMeters,
              sessionDurationSeconds,
              sessionStartedAtIso,
              idx,
              clips.length
            );
            const sessionStamp = formatSessionElapsedStamp(
              placement?.sessionElapsedSeconds ?? clip.sessionElapsedSeconds ?? 0
            );
            const kmNum = placement?.kmIndex ?? clip.kmIndex;

            return (
              <div
                key={clip.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-xs font-semibold text-slate-900">{clip.label}</p>
                    <span className="inline-flex items-center gap-1 rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                      <Clock className="h-2.5 w-2.5 text-amber-300" />@{sessionStamp}
                    </span>
                    {typeof kmNum === 'number' && (
                      <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 tabular-nums">
                        Km {kmNum}
                      </span>
                    )}
                    {placement && (
                      <span
                        className="inline-flex items-center gap-0.5 rounded bg-sky-50 border border-sky-200 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-900 tabular-nums"
                        title={
                          placement.isExactGeotag
                            ? 'Exact GPS coordinates captured during recording'
                            : 'Interpolated along route GPS corridor by timestamp'
                        }
                      >
                        <MapPin className="h-2.5 w-2.5 text-sky-600" />
                        {placement.lat.toFixed(4)}, {placement.lng.toFixed(4)}
                        {typeof placement.altitudeMeters === 'number'
                          ? ` · ${Math.round(placement.altitudeMeters)}m`
                          : ''}
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {formatFootageSourceLabel(clip.source)} · {formatDurationHms(clip.durationSeconds)} ·{' '}
                    {formatBytesReadable(clip.sizeBytes)} · {formatShortDateTime(clip.recordedAtIso)}
                    {typeof clip.speedKmhAtCapture === 'number'
                      ? ` · ${clip.speedKmhAtCapture.toFixed(1)} km/h`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {onFocusClipOnMap && placement && (
                    <button
                      type="button"
                      onClick={() => onFocusClipOnMap(clip)}
                      title="Focus route map on this clip's GPS location and play inline"
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-900 hover:bg-sky-100 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <MapPin className="h-3 w-3 text-sky-600" />
                      <span>Pin on Map</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleTogglePlay(clip)}
                    disabled={loadingClipId === clip.id}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      isPlaying
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {isPlaying ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    {loadingClipId === clip.id ? 'Loading' : isPlaying ? 'Stop' : 'Play'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadClip(clip)}
                    title="Download video"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  {onRemoveClip && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (activeClipId === clip.id && activeVideoUrl) {
                          URL.revokeObjectURL(activeVideoUrl);
                          setActiveVideoUrl(null);
                          setActiveClipId(null);
                        }
                        await deleteFootageBlob(clip.id);
                        onRemoveClip(clip.id);
                      }}
                      title="Delete clip"
                      className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const LiveSessionFootageRecorder: React.FC<LiveSessionFootageRecorderProps> = ({
  activityType,
  userId,
  routeName,
  liveSpeedKmh,
  liveDistanceMeters,
  elapsedSeconds,
  extraTelemetryLabel,
  weather,
  points,
  clips,
  onClipCaptured,
  onRemoveClip,
  onFocusClipOnMap,
  compact = false,
  titleLabel,
  autoOpenPreviewTrigger = 0,
  onOpenProfileVault,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [autoStopTargetSec, setAutoStopTargetSec] = useState<number | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [frameOrientation, setFrameOrientation] = useState<'portrait' | 'landscape'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'portrait' : 'landscape'
  );
  const [includeHudOverlay, setIncludeHudOverlay] = useState(true);
  const [includeAudio, setIncludeAudio] = useState(false);
  const [captureMode, setCaptureMode] = useState<'camera_hud_composite' | 'telemetry_canvas'>(
    'camera_hud_composite'
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [lastSavedNotice, setLastSavedNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElemRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const recordStartMsRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const autoStopTimeoutRef = useRef<number | null>(null);
  const captureSnapshotRef = useRef<CaptureGeotagSnapshot | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileNativeInputRef = useRef<HTMLInputElement | null>(null);

  const telemetryRef = useRef({
    activityType,
    routeName,
    liveSpeedKmh,
    liveDistanceMeters,
    elapsedSeconds,
    extraTelemetryLabel,
    weather,
    points,
    includeHudOverlay,
    facingMode,
  });

  useEffect(() => {
    telemetryRef.current = {
      activityType,
      routeName,
      liveSpeedKmh,
      liveDistanceMeters,
      elapsedSeconds,
      extraTelemetryLabel,
      weather,
      points,
      includeHudOverlay,
      facingMode,
    };
  }, [
    activityType,
    routeName,
    liveSpeedKmh,
    liveDistanceMeters,
    elapsedSeconds,
    extraTelemetryLabel,
    weather,
    points,
    includeHudOverlay,
    facingMode,
  ]);

  const cleanupStreams = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoStopTimeoutRef.current !== null) {
      window.clearTimeout(autoStopTimeoutRef.current);
      autoStopTimeoutRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoElemRef.current) {
      videoElemRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore unmount cleanup
      }
      cleanupStreams();
    };
  }, []);

  const buildLiveGeotagSnapshot = async (): Promise<CaptureGeotagSnapshot> => {
    const cur = telemetryRef.current;
    const lastPt = cur.points.length > 0 ? cur.points[cur.points.length - 1] : null;
    const fallbackGeo = !lastPt ? await resolveFallbackDevicePosition() : null;
    const distM = Math.max(0, Math.min(400000, Math.round(cur.liveDistanceMeters || 0)));
    const kmIdx = Math.max(1, Math.min(100, Math.floor(distM / 1000) + 1));
    const sessionSec = Math.max(0, Math.min(86400, Math.round(cur.elapsedSeconds || 0)));

    return {
      lat: lastPt ? Number(lastPt.lat.toFixed(6)) : fallbackGeo?.lat,
      lng: lastPt ? Number(lastPt.lng.toFixed(6)) : fallbackGeo?.lng,
      altitudeMeters:
        typeof lastPt?.altitudeMeters === 'number'
          ? Number(lastPt.altitudeMeters.toFixed(1))
          : fallbackGeo?.altitudeMeters,
      sessionElapsedSeconds: sessionSec,
      distanceMeters: distM,
      kmIndex: kmIdx,
      speedKmhAtCapture: Number(Math.max(0, Math.min(150, cur.liveSpeedKmh || 0)).toFixed(1)),
    };
  };

  const drawFrameLoop = (hasLiveVideo: boolean, sourceType: SessionFootageSource) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const render = () => {
      const t = telemetryRef.current;
      const w = canvas.width;
      const h = canvas.height;
      const isPortrait = h > w;
      ctx.clearRect(0, 0, w, h);

      const vid = videoElemRef.current;
      if (hasLiveVideo && vid && vid.readyState >= 2) {
        const vw = vid.videoWidth || w;
        const vh = vid.videoHeight || h;
        const scale = Math.max(w / vw, h / vh);
        const dw = vw * scale;
        const dh = vh * scale;
        const dx = (w - dw) / 2;
        const dy = (h - dh) / 2;
        if (t.facingMode === 'user') {
          ctx.save();
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(vid, dx, dy, dw, dh);
          ctx.restore();
        } else {
          ctx.drawImage(vid, dx, dy, dw, dh);
        }
      } else {
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#090f1d');
        grad.addColorStop(1, '#17253d');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.lineWidth = 1;
        for (let gx = 48; gx < w; gx += 64) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
          ctx.stroke();
        }
        for (let gy = 48; gy < h; gy += 64) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.stroke();
        }

        if (t.points.length >= 2) {
          const lats = t.points.map((p) => p.lat);
          const lngs = t.points.map((p) => p.lng);
          const minLat = Math.min(...lats);
          const maxLat = Math.max(...lats);
          const minLng = Math.min(...lngs);
          const maxLng = Math.max(...lngs);
          const spanLat = Math.max(0.0005, maxLat - minLat);
          const spanLng = Math.max(0.0005, maxLng - minLng);
          const padX = isPortrait ? 64 : 130;
          const padY = isPortrait ? 130 : 85;
          const plotW = w - padX * 2;
          const plotH = h - (isPortrait ? 310 : 190);

          ctx.strokeStyle = t.activityType === 'cycling' ? '#38bdf8' : '#34d399';
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          t.points.forEach((p, idx) => {
            const x = padX + ((p.lng - minLng) / spanLng) * plotW;
            const y = padY + plotH - ((p.lat - minLat) / spanLat) * plotH;
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();

          const lastPt = t.points[t.points.length - 1];
          const lx = padX + ((lastPt.lng - minLng) / spanLng) * plotW;
          const ly = padY + plotH - ((lastPt.lat - minLat) / spanLat) * plotH;
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(lx, ly, 8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
          ctx.font = 'bold 18px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('LIVE GPS GEOTAG & SPEED HUD STREAMING', w / 2, h / 2 - 12);
          ctx.textAlign = 'start';
        }
      }

      if (t.includeHudOverlay || sourceType === 'telemetry_canvas') {
        const currentKmSplit = Math.max(1, Math.floor(t.liveDistanceMeters / 1000) + 1);
        const latestPoint = t.points.length > 0 ? t.points[t.points.length - 1] : null;
        const lastAlt =
          latestPoint && typeof latestPoint.altitudeMeters === 'number'
            ? Math.round(latestPoint.altitudeMeters)
            : null;

        // Top HUD Banner: Activity + Route + Current KM Split Badge
        ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
        ctx.beginPath();
        ctx.roundRect(18, 18, w - 36, 48, 10);
        ctx.fill();

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(38, 42, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 15px system-ui, -apple-system, sans-serif';
        const activityTag = t.activityType === 'cycling' ? 'COLLETT PT LIVE CYCLE' : 'COLLETT PT LIVE RUN';
        const weatherTag = t.weather ? ` · ${Math.round(t.weather.temperatureC)}°C` : '';
        ctx.fillText(
          `${activityTag} · ${(t.routeName || 'Live Session').slice(0, isPortrait ? 14 : 24)}${weatherTag}`,
          54,
          47
        );

        // Right-aligned KM split + timestamp + cloud pill inside top bar
        const kmTag = `KM ${currentKmSplit} · @${formatSessionElapsedStamp(t.elapsedSeconds)} · FIREBASE CLOUD`;
        ctx.font = 'bold 12px ui-monospace, SFMono-Regular, monospace';
        const kmTagW = ctx.measureText(kmTag).width + 18;
        ctx.fillStyle = t.activityType === 'cycling' ? '#0284c7' : '#059669';
        ctx.beginPath();
        ctx.roundRect(w - 28 - kmTagW, 27, kmTagW, 30, 7);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(kmTag, w - 19 - kmTagW, 46);

        // GPS Coordinate Geotag Pill under top banner
        if (latestPoint) {
          const geoText = `GPS ${latestPoint.lat.toFixed(5)}, ${latestPoint.lng.toFixed(5)} · LIVE SECURITY FEED`;
          ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
          const geoW = ctx.measureText(geoText).width + 20;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.beginPath();
          ctx.roundRect(18, 72, geoW, 24, 6);
          ctx.fill();
          ctx.fillStyle = '#7dd3fc';
          ctx.fillText(geoText, 28, 88);
        }

        // Corner Mini GPS Trace Box when shooting live camera video
        if (hasLiveVideo && t.points.length >= 2) {
          const boxW = isPortrait ? 132 : 165;
          const boxH = isPortrait ? 92 : 104;
          const bx = w - boxW - 18;
          const by = 74;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(bx, by, boxW, boxH, 10);
          ctx.fill();
          ctx.stroke();

          const lats = t.points.map((p) => p.lat);
          const lngs = t.points.map((p) => p.lng);
          const minLat = Math.min(...lats);
          const maxLat = Math.max(...lats);
          const minLng = Math.min(...lngs);
          const maxLng = Math.max(...lngs);
          const sLat = Math.max(0.0003, maxLat - minLat);
          const sLng = Math.max(0.0003, maxLng - minLng);

          ctx.strokeStyle = t.activityType === 'cycling' ? '#38bdf8' : '#34d399';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          t.points.forEach((pt, idx) => {
            const px = bx + 12 + ((pt.lng - minLng) / sLng) * (boxW - 24);
            const py = by + boxH - 14 - ((pt.lat - minLat) / sLat) * (boxH - 28);
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();
        }

        // Bottom Telemetry Cockpit Strip
        const stripH = isPortrait ? 128 : 82;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
        ctx.beginPath();
        ctx.roundRect(18, h - stripH - 16, w - 36, stripH, 12);
        ctx.fill();

        if (isPortrait) {
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 11px system-ui, sans-serif';
          ctx.fillText('LIVE SPEED', 34, h - stripH + 8);
          ctx.fillText('DISTANCE', w / 2 + 12, h - stripH + 8);
          ctx.fillText('TIMESTAMP', 34, h - 64);
          ctx.fillText(lastAlt !== null ? `ALT ${lastAlt}m` : 'EFFORT', w / 2 + 12, h - 64);

          ctx.fillStyle = '#ffffff';
          ctx.font = '700 24px ui-monospace, SFMono-Regular, monospace';
          ctx.fillText(`${t.liveSpeedKmh.toFixed(1)} km/h`, 34, h - stripH + 36);
          ctx.fillText(`${(t.liveDistanceMeters / 1000).toFixed(2)} km`, w / 2 + 12, h - stripH + 36);
          ctx.font = '700 20px ui-monospace, SFMono-Regular, monospace';
          ctx.fillText(formatDurationHms(t.elapsedSeconds), 34, h - 38);
          ctx.fillStyle = t.activityType === 'cycling' ? '#38bdf8' : '#34d399';
          ctx.font = '700 15px system-ui, sans-serif';
          ctx.fillText((t.extraTelemetryLabel || 'Live GPS').slice(0, 20), w / 2 + 12, h - 40);
        } else {
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 11px system-ui, sans-serif';
          ctx.fillText('LIVE SPEED', 36, h - 72);
          ctx.fillText('DISTANCE', 225, h - 72);
          ctx.fillText('SESSION TIMESTAMP', 405, h - 72);
          ctx.fillText(
            lastAlt !== null
              ? `ALT ${lastAlt}m · ${t.activityType === 'cycling' ? 'POWER' : 'PACE'}`
              : t.activityType === 'cycling'
                ? 'POWER / BIKE'
                : 'PACE / EFFORT',
            585,
            h - 72
          );

          ctx.fillStyle = '#ffffff';
          ctx.font = '700 24px ui-monospace, SFMono-Regular, monospace';
          ctx.fillText(`${t.liveSpeedKmh.toFixed(1)} km/h`, 36, h - 42);
          ctx.fillText(`${(t.liveDistanceMeters / 1000).toFixed(2)} km`, 225, h - 42);
          ctx.fillText(formatDurationHms(t.elapsedSeconds), 405, h - 42);
          ctx.font = '700 16px system-ui, sans-serif';
          ctx.fillStyle = t.activityType === 'cycling' ? '#38bdf8' : '#34d399';
          ctx.fillText((t.extraTelemetryLabel || 'Live GPS').slice(0, 28), 585, h - 44);
        }
      }

      rafRef.current = requestAnimationFrame(render);
    };

    rafRef.current = requestAnimationFrame(render);
  };

  const openViewfinderPreview = async () => {
    if (isRecording) return;
    setStatusNotice(null);
    cleanupStreams();

    let acquiredStream: MediaStream | null = null;
    if (captureMode === 'camera_hud_composite' && navigator.mediaDevices?.getUserMedia) {
      try {
        acquiredStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode,
            width: { ideal: frameOrientation === 'portrait' ? 720 : 1280 },
            height: { ideal: frameOrientation === 'portrait' ? 1280 : 720 },
          },
          audio: false,
        });
      } catch {
        acquiredStream = null;
        setStatusNotice(
          'Mobile camera permission unavailable — showing live Telemetry Route HUD preview (or tap Mobile Camera App to capture natively).'
        );
      }
    }

    const hasVideo = Boolean(acquiredStream && acquiredStream.getVideoTracks().length > 0);
    if (hasVideo && videoElemRef.current && acquiredStream) {
      streamRef.current = acquiredStream;
      videoElemRef.current.srcObject = acquiredStream;
      try {
        await videoElemRef.current.play();
      } catch {
        // ignore autoplay race
      }
    }

    setIsPreviewOpen(true);
    drawFrameLoop(hasVideo, hasVideo ? 'camera_hud_composite' : 'telemetry_canvas');
  };

  const closeViewfinderPreview = () => {
    if (isRecording) return;
    cleanupStreams();
    setIsPreviewOpen(false);
  };

  useEffect(() => {
    if (autoOpenPreviewTrigger > 0 && !isRecording) {
      void openViewfinderPreview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenPreviewTrigger]);

  const stopRecording = () => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      } else {
        cleanupStreams();
        setIsRecording(false);
        setIsPreviewOpen(false);
        setAutoStopTargetSec(null);
      }
    } catch {
      cleanupStreams();
      setIsRecording(false);
      setIsPreviewOpen(false);
      setAutoStopTargetSec(null);
    }
  };

  const startRecording = async (options?: { autoStopSeconds?: number }) => {
    setStatusNotice(null);
    setLastSavedNotice(null);

    if (clips.length >= BLUEPRINT_CONSTRAINTS.FOOTAGE_CLIPS_MAX) {
      setStatusNotice(
        `Maximum ${BLUEPRINT_CONSTRAINTS.FOOTAGE_CLIPS_MAX} video clips per session reached.`
      );
      return;
    }

    if (typeof MediaRecorder === 'undefined' || !canvasRef.current) {
      setStatusNotice(
        'In-browser MediaRecorder unavailable — tap Mobile Camera App to record with your phone camera.'
      );
      return;
    }

    cleanupStreams();

    // Capture precise start timestamp & live GPS coordinates immediately
    captureSnapshotRef.current = await buildLiveGeotagSnapshot();

    let acquiredCameraStream: MediaStream | null = null;
    let resolvedSource: SessionFootageSource = includeHudOverlay
      ? 'camera_hud_composite'
      : 'camera_live';

    if (captureMode === 'camera_hud_composite') {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        try {
          acquiredCameraStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode,
              width: { ideal: frameOrientation === 'portrait' ? 720 : 1280 },
              height: { ideal: frameOrientation === 'portrait' ? 1280 : 720 },
            },
            audio: includeAudio,
          });
        } catch {
          acquiredCameraStream = null;
          resolvedSource = 'telemetry_canvas';
          setStatusNotice(
            'Camera unavailable or declined — recording geotagged Live Telemetry HUD Route Cam instead.'
          );
        }
      } else {
        resolvedSource = 'telemetry_canvas';
        setStatusNotice('No camera hardware detected — recording geotagged Live Telemetry HUD Route Cam.');
      }
    } else {
      resolvedSource = 'telemetry_canvas';
    }

    const hasLiveVideo = Boolean(
      acquiredCameraStream && acquiredCameraStream.getVideoTracks().length > 0
    );
    if (hasLiveVideo && videoElemRef.current && acquiredCameraStream) {
      videoElemRef.current.srcObject = acquiredCameraStream;
      try {
        await videoElemRef.current.play();
      } catch {
        // muted inline play
      }
    }

    setIsPreviewOpen(true);
    drawFrameLoop(hasLiveVideo, resolvedSource);

    const canvasStream = canvasRef.current.captureStream(24);
    const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    if (acquiredCameraStream) {
      acquiredCameraStream.getAudioTracks().forEach((track) => combinedTracks.push(track));
    }
    const composedStream = new MediaStream(combinedTracks);
    streamRef.current = new MediaStream([
      ...combinedTracks,
      ...(acquiredCameraStream ? acquiredCameraStream.getTracks() : []),
    ]);

    const mimeType = pickSupportedVideoMimeType();
    chunksRef.current = [];
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(composedStream, {
        mimeType,
        videoBitsPerSecond: 1500000,
      });
    } catch {
      recorder = new MediaRecorder(composedStream);
    }

    const startedAtMs = Date.now();
    recordStartMsRef.current = startedAtMs;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = async () => {
      const finalDurationSec = Math.max(
        1,
        Math.round((Date.now() - recordStartMsRef.current) / 1000)
      );
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType });
      chunksRef.current = [];
      cleanupStreams();
      setIsRecording(false);
      setIsPreviewOpen(false);
      setRecordingSeconds(0);
      setAutoStopTargetSec(null);

      if (blob.size < 64) {
        setStatusNotice('Recording was too short to save.');
        return;
      }

      const snap = captureSnapshotRef.current;
      const latestPt =
        telemetryRef.current.points.length > 0
          ? telemetryRef.current.points[telemetryRef.current.points.length - 1]
          : null;
      const resolvedLat = snap?.lat ?? (latestPt ? Number(latestPt.lat.toFixed(6)) : undefined);
      const resolvedLng = snap?.lng ?? (latestPt ? Number(latestPt.lng.toFixed(6)) : undefined);
      const resolvedAlt =
        snap?.altitudeMeters ??
        (typeof latestPt?.altitudeMeters === 'number'
          ? Number(latestPt.altitudeMeters.toFixed(1))
          : undefined);
      const resolvedElapsed =
        snap?.sessionElapsedSeconds ??
        Math.max(0, Math.min(86400, Math.round(telemetryRef.current.elapsedSeconds || 0)));
      const resolvedDist =
        snap?.distanceMeters ??
        Math.max(0, Math.min(400000, Math.round(telemetryRef.current.liveDistanceMeters || 0)));
      const currentKm =
        snap?.kmIndex ?? Math.max(1, Math.min(100, Math.floor(resolvedDist / 1000) + 1));
      const resolvedSpeed =
        snap?.speedKmhAtCapture ??
        Number(Math.max(0, Math.min(150, telemetryRef.current.liveSpeedKmh || 0)).toFixed(1));

      const clipId = sanitizeId(`vid_${(userId || 'usr').slice(0, 6)}_${Date.now()}`);
      await saveFootageBlob(clipId, blob);

      const clipLabel = `${routeName || (activityType === 'cycling' ? 'Ride' : 'Run')} · Km ${currentKm} @${formatSessionElapsedStamp(resolvedElapsed)} (${resolvedSpeed.toFixed(1)} kph)`.slice(
        0,
        BLUEPRINT_CONSTRAINTS.FOOTAGE_LABEL_MAX
      );

      const newClip: SessionFootageClip = {
        id: clipId,
        recordedAtIso: new Date(startedAtMs).toISOString(),
        durationSeconds: Math.min(86400, finalDurationSec),
        mimeType: (recorder.mimeType || mimeType).slice(0, 80),
        sizeBytes: blob.size,
        source: resolvedSource,
        label: clipLabel,
        sessionElapsedSeconds: resolvedElapsed,
        distanceMeters: resolvedDist,
        kmIndex: currentKm,
        speedKmhAtCapture: resolvedSpeed,
      };
      if (typeof resolvedLat === 'number' && typeof resolvedLng === 'number') {
        newClip.lat = resolvedLat;
        newClip.lng = resolvedLng;
      }
      if (typeof resolvedAlt === 'number') {
        newClip.altitudeMeters = resolvedAlt;
      }

      onClipCaptured(newClip);
      const geoSuffix =
        typeof resolvedLat === 'number' && typeof resolvedLng === 'number'
          ? ` pinned at ${resolvedLat.toFixed(4)}, ${resolvedLng.toFixed(4)}`
          : '';
      setLastSavedNotice(
        `Captured & synced "${clipLabel}" (${formatDurationHms(finalDurationSec)})${geoSuffix} to the JSC Personal Training Cloud (Firebase) & Route Map.`
      );
    };

    mediaRecorderRef.current = recorder;
    recorder.start(500);
    setIsRecording(true);
    setRecordingSeconds(0);
    const autoSec = options?.autoStopSeconds ?? null;
    setAutoStopTargetSec(autoSec);

    timerRef.current = window.setInterval(() => {
      setRecordingSeconds(Math.max(1, Math.round((Date.now() - recordStartMsRef.current) / 1000)));
    }, 500);

    if (autoSec && autoSec > 0) {
      autoStopTimeoutRef.current = window.setTimeout(() => {
        stopRecording();
      }, autoSec * 1000);
    }
  };

  const handleVideoFileCaptured = async (
    file: File | undefined,
    sourceType: SessionFootageSource,
    labelSuffix: string
  ) => {
    if (!file) return;
    if (clips.length >= BLUEPRINT_CONSTRAINTS.FOOTAGE_CLIPS_MAX) {
      setStatusNotice(`Maximum ${BLUEPRINT_CONSTRAINTS.FOOTAGE_CLIPS_MAX} clips reached.`);
      return;
    }

    const snap = await buildLiveGeotagSnapshot();
    const clipId = sanitizeId(`mob_${(userId || 'usr').slice(0, 6)}_${Date.now()}`);
    const durationSeconds = await probeVideoFileDurationSeconds(file);

    await saveFootageBlob(clipId, file);
    const fallbackLabel = `${routeName || (activityType === 'cycling' ? 'Ride' : 'Run')} · Km ${snap.kmIndex} @${formatSessionElapsedStamp(snap.sessionElapsedSeconds)} ${labelSuffix}`;
    const cleanName = file.name.replace(/\.[^.]+$/, '');
    const resolvedLabel = (
      sourceType === 'camera_live' ? fallbackLabel : cleanName || fallbackLabel
    ).slice(0, BLUEPRINT_CONSTRAINTS.FOOTAGE_LABEL_MAX);

    const clip: SessionFootageClip = {
      id: clipId,
      recordedAtIso: new Date().toISOString(),
      durationSeconds: Math.min(86400, durationSeconds),
      mimeType: (file.type || 'video/mp4').slice(0, 80),
      sizeBytes: Math.max(1, file.size),
      source: sourceType,
      label: resolvedLabel,
      sessionElapsedSeconds: snap.sessionElapsedSeconds,
      distanceMeters: snap.distanceMeters,
      kmIndex: snap.kmIndex,
      speedKmhAtCapture: snap.speedKmhAtCapture,
    };
    if (typeof snap.lat === 'number' && typeof snap.lng === 'number') {
      clip.lat = snap.lat;
      clip.lng = snap.lng;
    }
    if (typeof snap.altitudeMeters === 'number') {
      clip.altitudeMeters = snap.altitudeMeters;
    }

    onClipCaptured(clip);
    setLastSavedNotice(
      `Captured & synced "${clip.label}" (${formatBytesReadable(file.size)}) to the JSC Personal Training Cloud (Firebase) & Route Map.`
    );
  };

  const canvasWidth = frameOrientation === 'portrait' ? 540 : 960;
  const canvasHeight = frameOrientation === 'portrait' ? 960 : 540;
  const latestCoords = points.length > 0 ? points[points.length - 1] : null;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
      {/* Collett PT Cloud Personal Security Callout */}
      <div className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-bold">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>
            JSC Personal Training Cloud Security Service · Included With All Subscriptions
          </span>
        </div>
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-amber-300">
          <Cloud className="h-3 w-3 shrink-0" />
          <span>{isRecording ? 'LIVE SYNCING TO FIREBASE' : 'REAL-TIME FIREBASE STORAGE'}</span>
        </span>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Camera className="h-4 w-4 text-slate-800" />
            <h5 className="text-xs sm:text-sm font-bold tracking-tight text-slate-900">
              {titleLabel ||
                (activityType === 'cycling'
                  ? 'Video Record My Cycle · Live Real-Time Cloud Sync'
                  : 'Video Record My Run · Live Real-Time Cloud Sync')}
            </h5>
            {isRecording && (
              <span className="inline-flex items-center gap-1.5 rounded bg-rose-600 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                <span className="h-2 w-2 rounded-xs bg-white animate-pulse" />
                LIVE CLOUD REC {formatDurationHms(recordingSeconds)}
                {autoStopTargetSec ? ` / 00:${String(autoStopTargetSec).padStart(2, '0')}` : ''}
              </span>
            )}
            {latestCoords && (
              <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-900 tabular-nums">
                <MapPin className="h-2.5 w-2.5 text-sky-700" />
                {latestCoords.lat.toFixed(4)}, {latestCoords.lng.toFixed(4)} · @
                {formatSessionElapsedStamp(elapsedSeconds)}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-700">
            Record your external outdoor {activityType === 'cycling' ? 'cycle' : 'run'} live in real
            time — your live feed, GPS coordinates, and timestamped clips upload and store securely
            in the <strong>JSC Personal Training Cloud (Firebase)</strong> for personal safety (
            {clips.length}/{BLUEPRINT_CONSTRAINTS.FOOTAGE_CLIPS_MAX} clips).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!isRecording ? (
            <>
              <button
                type="button"
                onClick={() => void startRecording()}
                className={`min-h-10 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap ${
                  activityType === 'cycling'
                    ? 'bg-sky-600 hover:bg-sky-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                <span>
                  {activityType === 'cycling'
                    ? 'Record My Cycle Live'
                    : 'Record My Run Live'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void startRecording({ autoStopSeconds: 10 })}
                className="min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap"
                title="Record an automatic 10-second geotagged security clip synced to Firebase and pinned on your route map"
              >
                <Timer className="h-3.5 w-3.5 text-amber-700" />
                <span>10s Cloud Clip</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Stop &amp; Sync to Cloud ({formatDurationHms(recordingSeconds)})</span>
            </button>
          )}

          {/* Native Mobile Camera Capture (iOS / Android Camera Roll direct launch) */}
          <input
            ref={mobileNativeInputRef}
            type="file"
            accept="video/*"
            capture="environment"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleVideoFileCaptured(f, 'camera_live', 'Mobile Cam');
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => mobileNativeInputRef.current?.click()}
            disabled={isRecording}
            className="min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-slate-900 bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            title="Open native mobile phone camera to record video and pin to current GPS location"
          >
            <Smartphone className="h-3.5 w-3.5 text-amber-300" />
            <span>Mobile Camera App</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleVideoFileCaptured(f, 'uploaded_video', 'Clip');
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isRecording}
            className="min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload</span>
          </button>
        </div>
      </div>

      {/* Mobile Viewfinder & Telemetry Burn-In Controls */}
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        {!isRecording && (
          <button
            type="button"
            onClick={() => (isPreviewOpen ? closeViewfinderPreview() : void openViewfinderPreview())}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold cursor-pointer whitespace-nowrap ${
              isPreviewOpen
                ? 'border-amber-400 bg-amber-50 text-amber-950'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isPreviewOpen ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            <span>{isPreviewOpen ? 'Close Viewfinder' : 'Preview Camera'}</span>
          </button>
        )}

        <button
          type="button"
          disabled={isRecording}
          onClick={() =>
            setFrameOrientation((o) => (o === 'portrait' ? 'landscape' : 'portrait'))
          }
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          title="Switch between vertical 9:16 mobile portrait and 16:9 widescreen"
        >
          <Smartphone className="h-3 w-3 text-slate-600" />
          <span>{frameOrientation === 'portrait' ? '9:16 Mobile Vertical' : '16:9 Landscape'}</span>
        </button>

        <button
          type="button"
          disabled={isRecording}
          onClick={() =>
            setCaptureMode((m) =>
              m === 'camera_hud_composite' ? 'telemetry_canvas' : 'camera_hud_composite'
            )
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          {captureMode === 'camera_hud_composite' ? (
            <>
              <Camera className="h-3 w-3 text-slate-600" />
              <span>Camera + GPS HUD</span>
            </>
          ) : (
            <>
              <VideoOff className="h-3 w-3 text-slate-600" />
              <span>GPS Route HUD Only</span>
            </>
          )}
        </button>

        {captureMode === 'camera_hud_composite' && (
          <button
            type="button"
            disabled={isRecording}
            onClick={() => setFacingMode((f) => (f === 'environment' ? 'user' : 'environment'))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-3 w-3 text-slate-500" />
            <span>{facingMode === 'environment' ? 'Rear Cam' : 'Front Cam'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setIncludeHudOverlay((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium cursor-pointer whitespace-nowrap ${
            includeHudOverlay
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-600'
          }`}
        >
          <Check className="h-3 w-3" />
          <span>Burn-in GPS, Timestamp &amp; 1km HUD</span>
        </button>

        <button
          type="button"
          disabled={isRecording}
          onClick={() => setIncludeAudio((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          {includeAudio ? (
            <Mic className="h-3 w-3 text-emerald-600" />
          ) : (
            <MicOff className="h-3 w-3 text-slate-400" />
          )}
          <span>{includeAudio ? 'Mic On' : 'Mic Muted'}</span>
        </button>
      </div>

      {/* Live viewfinder canvas (always mounted so captureStream works reliably; shown when previewing or recording) */}
      <video ref={videoElemRef} muted playsInline className="hidden" />
      <div
        className={
          isRecording || isPreviewOpen
            ? 'overflow-hidden rounded-xl border border-slate-800 bg-slate-950 flex justify-center'
            : 'hidden'
        }
      >
        <canvas
          ref={canvasRef}
          width={canvasWidth}
          height={canvasHeight}
          className={
            frameOrientation === 'portrait'
              ? compact
                ? 'max-h-72 w-auto object-contain'
                : 'max-h-96 w-auto object-contain'
              : compact
                ? 'aspect-video max-h-56 w-full object-contain'
                : 'aspect-video max-h-80 w-full object-contain'
          }
        />
      </div>

      {statusNotice && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800">
          {statusNotice}
        </p>
      )}
      {lastSavedNotice && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-900">
          <span>{lastSavedNotice}</span>
          {onOpenProfileVault && (
            <button
              type="button"
              onClick={onOpenProfileVault}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
            >
              <span>View on My Profile</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {clips.length > 0 && (
        <SessionFootageGallery
          clips={clips}
          onRemoveClip={onRemoveClip}
          onFocusClipOnMap={onFocusClipOnMap}
          onOpenProfileVault={onOpenProfileVault}
          activityType={activityType}
          routeName={routeName}
          userId={userId}
          compact={compact}
          routePoints={points}
          sessionDistanceMeters={liveDistanceMeters}
          sessionDurationSeconds={elapsedSeconds}
        />
      )}
    </div>
  );
};
