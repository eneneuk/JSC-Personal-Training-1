import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Clock,
  Flame,
  Gauge,
  LocateFixed,
  MapPin,
  Navigation,
  Play,
  Square,
  TrendingUp,
  X,
} from 'lucide-react';
import { ActivityWeatherSnapshot, RunCoordinatePoint, RunLogEntry, RunLogSource } from '../types';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { fetchActivityWeather } from '../utils/weatherClient';
import { WeatherEntryBadge } from './WeatherConditionBadge';
import {
  calculateRunCaloriesBurned,
  computeElevationGainMeters,
  computeGeoRouteSignature,
  computeRunKmSplits,
  computeRunStaminaScore,
  downsampleRoutePoints,
  formatDurationHms,
  formatPaceMinPerKm,
  haversineDistanceMeters,
  KNOWN_CLUB_RUN_LOCATIONS,
  shouldAcceptGpsSample,
} from '../utils/runTracking';

export interface AerobicRunDwellPopupModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string | null;
  currentUserName: string;
  bodyweightKg?: number | null;
  existingRunLogs: RunLogEntry[];
  onSaveRunLog: (entry: RunLogEntry, alsoLogWorkoutDiary: boolean) => Promise<void> | void;
  onNavigateToAerobicSection: (locationName?: string) => void;
}

function formatClockHms(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function getLocalDateIso(ms = Date.now()): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const AerobicRunDwellPopupModal: React.FC<AerobicRunDwellPopupModalProps> = ({
  isOpen,
  onClose,
  currentUserId,
  currentUserName,
  bodyweightKg,
  existingRunLogs,
  onSaveRunLog,
  onNavigateToAerobicSection,
}) => {
  const effectiveWeightKg = Math.max(35, Math.min(250, Math.round(Number(bodyweightKg) || 76)));

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [stage, setStage] = useState<'ready' | 'running' | 'completed'>('ready');

  const knownLocationOptions = useMemo(() => {
    const names = new Set<string>();
    KNOWN_CLUB_RUN_LOCATIONS.forEach((loc) => names.add(loc.name));
    existingRunLogs.forEach((r) => {
      if (r.routeName && r.routeName.trim()) {
        names.add(r.routeName.trim());
      }
    });
    return Array.from(names).slice(0, 6);
  }, [existingRunLogs]);

  const [locationName, setLocationName] = useState<string>(
    () => existingRunLogs[0]?.routeName || KNOWN_CLUB_RUN_LOCATIONS[0].name
  );
  const [capturedCoord, setCapturedCoord] = useState<{
    lat: number;
    lng: number;
    accuracyMeters?: number;
    altitudeMeters?: number;
  } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'locked' | 'fallback'>('idle');
  const [gpsFeedback, setGpsFeedback] = useState<string>('');

  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [endedAtMs, setEndedAtMs] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [recordedPoints, setRecordedPoints] = useState<RunCoordinatePoint[]>([]);
  const [liveDistanceMeters, setLiveDistanceMeters] = useState<number>(0);
  const [maxSpeedKmh, setMaxSpeedKmh] = useState<number>(0);
  const [alsoLogDiary, setAlsoLogDiary] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [savedEntry, setSavedEntry] = useState<RunLogEntry | null>(null);
  const [liveWeather, setLiveWeather] = useState<ActivityWeatherSnapshot | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const pointsRef = useRef<RunCoordinatePoint[]>([]);
  const simStepRef = useRef<number>(0);

  // Live clock tick while popup is visible
  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  // Run stopwatch while stage === 'running'
  useEffect(() => {
    if (!isOpen || stage !== 'running') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, stage]);

  // Clean up geolocation watch on unmount or close
  const stopGpsWatch = () => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopGpsWatch();
    };
  }, []);

  // Silently auto-capture coordinates when modal opens if geolocation permission is already granted
  useEffect(() => {
    if (!isOpen || capturedCoord) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          if (status.state === 'granted') {
            requestCurrentGpsLocation(true);
          }
        })
        .catch(() => {
          // ignore permissions check failure
        });
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const preset =
      KNOWN_CLUB_RUN_LOCATIONS.find(
        (l) => l.name.toLowerCase() === locationName.trim().toLowerCase()
      ) || KNOWN_CLUB_RUN_LOCATIONS[0];
    const lat = capturedCoord?.lat ?? preset.center.lat;
    const lng = capturedCoord?.lng ?? preset.center.lng;
    let cancelled = false;
    void fetchActivityWeather(lat, lng).then((w) => {
      if (!cancelled) setLiveWeather(w);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, capturedCoord?.lat, capturedCoord?.lng, locationName]);

  const inferClosestPreset = (lat: number, lng: number): string | null => {
    let bestName: string | null = null;
    let bestDist = Infinity;
    for (const club of KNOWN_CLUB_RUN_LOCATIONS) {
      const dist = haversineDistanceMeters({ lat, lng }, club.center);
      if (dist < 1800 && dist < bestDist) {
        bestDist = dist;
        bestName = club.name;
      }
    }
    return bestName;
  };

  const requestCurrentGpsLocation = (silent = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const preset =
        KNOWN_CLUB_RUN_LOCATIONS.find((l) => l.name === locationName) ||
        KNOWN_CLUB_RUN_LOCATIONS[0];
      setCapturedCoord({ lat: preset.center.lat, lng: preset.center.lng, altitudeMeters: preset.center.alt });
      setGpsStatus('fallback');
      setGpsFeedback('GPS sensor unavailable on device — using selected route coordinates.');
      return;
    }

    if (!silent) {
      setGpsStatus('locating');
      setGpsFeedback('Requesting GPS fix from device...');
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy, altitude } = pos.coords;
        setCapturedCoord({
          lat: Number(latitude.toFixed(6)),
          lng: Number(longitude.toFixed(6)),
          accuracyMeters: Number.isFinite(accuracy) ? Math.round(accuracy) : undefined,
          altitudeMeters:
            typeof altitude === 'number' && Number.isFinite(altitude)
              ? Number(altitude.toFixed(1))
              : undefined,
        });
        setGpsStatus('locked');
        const matched = inferClosestPreset(latitude, longitude);
        if (matched && (!locationName.trim() || KNOWN_CLUB_RUN_LOCATIONS.some((c) => c.name === locationName))) {
          setLocationName(matched);
        }
        setGpsFeedback(
          `GPS locked (${latitude.toFixed(4)}, ${longitude.toFixed(4)} · ±${Math.round(accuracy || 10)}m)`
        );
      },
      () => {
        const preset =
          KNOWN_CLUB_RUN_LOCATIONS.find((l) => l.name === locationName) ||
          KNOWN_CLUB_RUN_LOCATIONS[0];
        setCapturedCoord({
          lat: preset.center.lat,
          lng: preset.center.lng,
          altitudeMeters: preset.center.alt,
        });
        setGpsStatus('fallback');
        setGpsFeedback('Location access declined — locked to selected club run coordinates.');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
    );
  };

  const appendLivePoint = (pt: RunCoordinatePoint) => {
    const prevList = pointsRef.current;
    const prevPt = prevList.length > 0 ? prevList[prevList.length - 1] : null;
    if (prevPt) {
      const check = shouldAcceptGpsSample(prevPt, pt);
      if (!check.accept) return;
      const distDelta = check.segmentMeters;
      const spdKmh = Number((check.speedMps * 3.6).toFixed(2));
      setLiveDistanceMeters((d) => Math.round(d + distDelta));
      setMaxSpeedKmh((m) => Math.max(m, spdKmh));
    }
    const nextList = [...prevList, pt];
    pointsRef.current = nextList;
    setRecordedPoints(nextList);
  };

  const handleStartRun = () => {
    const startMs = Date.now();
    const chosenPreset =
      KNOWN_CLUB_RUN_LOCATIONS.find(
        (l) => l.name.toLowerCase() === locationName.trim().toLowerCase()
      ) || KNOWN_CLUB_RUN_LOCATIONS[0];

    const startLat = capturedCoord?.lat ?? chosenPreset.center.lat;
    const startLng = capturedCoord?.lng ?? chosenPreset.center.lng;
    const initialPt: RunCoordinatePoint = {
      lat: startLat,
      lng: startLng,
      timestampMs: startMs,
      ...(capturedCoord?.accuracyMeters ? { accuracyMeters: capturedCoord.accuracyMeters } : {}),
      ...(typeof capturedCoord?.altitudeMeters === 'number'
        ? { altitudeMeters: capturedCoord.altitudeMeters }
        : { altitudeMeters: chosenPreset.center.alt }),
    };

    if (!capturedCoord) {
      setCapturedCoord({
        lat: startLat,
        lng: startLng,
        altitudeMeters: chosenPreset.center.alt,
      });
    }

    pointsRef.current = [initialPt];
    simStepRef.current = 1;
    setRecordedPoints([initialPt]);
    setStartedAtMs(startMs);
    setEndedAtMs(null);
    setElapsedSeconds(1);
    setLiveDistanceMeters(0);
    setMaxSpeedKmh(0);
    setSavedEntry(null);
    setStage('running');

    void fetchActivityWeather(startLat, startLng).then((w) => {
      setLiveWeather(w);
    });

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      setGpsStatus('locating');
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const { latitude, longitude, accuracy, altitude, speed } = pos.coords;
          setGpsStatus('locked');
          setGpsFeedback(
            `Live GPS active (${latitude.toFixed(4)}, ${longitude.toFixed(4)} · ±${Math.round(accuracy || 8)}m)`
          );
          setCapturedCoord({
            lat: Number(latitude.toFixed(6)),
            lng: Number(longitude.toFixed(6)),
            accuracyMeters: Number.isFinite(accuracy) ? Math.round(accuracy) : undefined,
            altitudeMeters:
              typeof altitude === 'number' && Number.isFinite(altitude)
                ? Number(altitude.toFixed(1))
                : undefined,
          });
          appendLivePoint({
            lat: Number(latitude.toFixed(6)),
            lng: Number(longitude.toFixed(6)),
            timestampMs: pos.timestamp || Date.now(),
            ...(Number.isFinite(accuracy) ? { accuracyMeters: Math.round(accuracy) } : {}),
            ...(typeof altitude === 'number' && Number.isFinite(altitude)
              ? { altitudeMeters: Number(altitude.toFixed(1)) }
              : {}),
            ...(typeof speed === 'number' && Number.isFinite(speed) && speed >= 0
              ? { speedMps: Number(speed.toFixed(2)) }
              : {}),
          });
        },
        () => {
          setGpsStatus('fallback');
          setGpsFeedback('GPS signal paused — stopwatch running with route anchor.');
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 2000 }
      );
    }
  };

  // Optional desktop test step helper so users testing indoors can log realistic distance/speed
  const handleRecordDemoWaypointStep = () => {
    if (stage !== 'running') return;
    const preset =
      KNOWN_CLUB_RUN_LOCATIONS.find(
        (l) => l.name.toLowerCase() === locationName.trim().toLowerCase()
      ) || KNOWN_CLUB_RUN_LOCATIONS[0];
    const stepIdx = simStepRef.current % preset.waypoints.length;
    const wp = preset.waypoints[stepIdx];
    simStepRef.current += 1;

    const pt: RunCoordinatePoint = {
      lat: wp.lat,
      lng: wp.lng,
      altitudeMeters: wp.alt,
      accuracyMeters: 6,
      timestampMs: Date.now(),
    };

    const prevList = pointsRef.current;
    const prevPt = prevList[prevList.length - 1];
    const segM = prevPt ? Math.max(180, Math.round(haversineDistanceMeters(prevPt, pt))) : 250;
    const nextList = [...prevList, pt];
    pointsRef.current = nextList;
    setRecordedPoints(nextList);
    setLiveDistanceMeters((d) => d + segM);
    setMaxSpeedKmh((m) => Math.max(m, 11.4));
    setElapsedSeconds((s) => Math.max(s + 52, s));
  };

  const handleFinishRun = async () => {
    stopGpsWatch();
    const finishMs = Date.now();
    const startMs = startedAtMs || finishMs - Math.max(1000, elapsedSeconds * 1000);
    const finalDurationSec = Math.max(1, elapsedSeconds || Math.round((finishMs - startMs) / 1000));

    let pts = pointsRef.current.slice();
    if (pts.length === 0) {
      const fallbackLat = capturedCoord?.lat ?? KNOWN_CLUB_RUN_LOCATIONS[0].center.lat;
      const fallbackLng = capturedCoord?.lng ?? KNOWN_CLUB_RUN_LOCATIONS[0].center.lng;
      pts = [
        { lat: fallbackLat, lng: fallbackLng, timestampMs: startMs },
        { lat: fallbackLat, lng: fallbackLng, timestampMs: finishMs },
      ];
    } else if (pts.length === 1) {
      const p0 = pts[0];
      pts = [
        p0,
        {
          lat: capturedCoord?.lat ?? p0.lat,
          lng: capturedCoord?.lng ?? p0.lng,
          timestampMs: Math.max(p0.timestampMs + 1000, finishMs),
          ...(typeof p0.altitudeMeters === 'number' ? { altitudeMeters: p0.altitudeMeters } : {}),
        },
      ];
    }

    const finalDistanceMeters = Math.max(1, liveDistanceMeters);
    const durationHrs = Math.max(0.00028, finalDurationSec / 3600);
    const avgSpeedKmh = Number(Math.min(60, finalDistanceMeters / 1000 / durationHrs).toFixed(2));
    const effectiveMaxSpeedKmh = Number(
      Math.max(avgSpeedKmh, Math.min(70, maxSpeedKmh || avgSpeedKmh)).toFixed(2)
    );
    const avgPaceSecPerKm =
      finalDistanceMeters >= 10
        ? Math.min(7200, Math.round((finalDurationSec / finalDistanceMeters) * 1000))
        : 0;
    const caloriesBurned = calculateRunCaloriesBurned(
      finalDistanceMeters,
      finalDurationSec,
      effectiveWeightKg
    );
    const elevationGainM = computeElevationGainMeters(pts);
    const compactPoints = downsampleRoutePoints(pts, 90);
    const splits = computeRunKmSplits(compactPoints);
    const cleanRouteName = locationName.trim() || 'Logged Aerobic Run Location';
    const source: RunLogSource = gpsStatus === 'locked' ? 'gps_live' : 'manual_route';

    setIsSaving(true);
    try {
      const resolvedWeather =
        liveWeather ||
        (await fetchActivityWeather(
          compactPoints[0].lat,
          compactPoints[0].lng,
          new Date(startMs).toISOString()
        ));

      const newEntry: RunLogEntry = {
        id: `run_${(currentUserId || 'usr').slice(0, 8)}_${finishMs}`,
        userId: currentUserId || 'collett_member',
        userName: currentUserName || 'Club Runner',
        dateIso: getLocalDateIso(startMs),
        startedAtIso: new Date(startMs).toISOString(),
        endedAtIso: new Date(finishMs).toISOString(),
        routeName: cleanRouteName,
        routeSignature: computeGeoRouteSignature(compactPoints),
        startLat: compactPoints[0].lat,
        startLng: compactPoints[0].lng,
        endLat: compactPoints[compactPoints.length - 1].lat,
        endLng: compactPoints[compactPoints.length - 1].lng,
        distanceMeters: finalDistanceMeters,
        durationSeconds: finalDurationSec,
        avgSpeedKmh,
        maxSpeedKmh: effectiveMaxSpeedKmh,
        avgPaceSecPerKm,
        caloriesBurned,
        bodyweightKgUsed: effectiveWeightKg,
        elevationGainM,
        points: compactPoints,
        splits,
        source,
        weather: resolvedWeather,
        notes: `Quick-logged via Aerobic/Stamina Popup · ${formatClockHms(startMs)}–${formatClockHms(finishMs)}`,
      };

      await onSaveRunLog(newEntry, alsoLogDiary);
      setEndedAtMs(finishMs);
      setSavedEntry(newEntry);
      setStage('completed');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  const liveAvgSpeedKmh =
    elapsedSeconds > 0 && liveDistanceMeters > 0
      ? Number((liveDistanceMeters / 1000 / (elapsedSeconds / 3600)).toFixed(2))
      : 0;
  const livePaceSecPerKm =
    liveDistanceMeters >= 20 && elapsedSeconds > 0
      ? Math.round((elapsedSeconds / liveDistanceMeters) * 1000)
      : 0;
  const liveCalories = calculateRunCaloriesBurned(
    liveDistanceMeters,
    elapsedSeconds,
    effectiveWeightKg
  );

  const todayIso = getLocalDateIso(nowMs);
  const priorAtSameLocation = existingRunLogs
    .filter(
      (r) =>
        r.routeName.trim().toLowerCase() === (savedEntry?.routeName || locationName).trim().toLowerCase() &&
        r.id !== savedEntry?.id
    )
    .sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso));
  const previousRunSameLoc = priorAtSameLocation[0] || null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aerobic-dwell-popup-title"
    >
      <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
        {/* Top Slate Instrument Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-start justify-between gap-3 border-b border-slate-800">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-emerald-400">
              {stage === 'running' ? (
                <span className="inline-flex items-center gap-1.5 font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Live Run Recording Active</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-bold">
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Aerobic / Stamina Training</span>
                </span>
              )}
              <span className="text-slate-500">·</span>
              <span className="text-slate-300 tabular-nums">{formatDateDdMmYyyy(todayIso)}</span>
              <span className="text-slate-500">·</span>
              <span className="text-white font-bold tabular-nums">{formatClockHms(nowMs)}</span>
            </div>
            <h2 id="aerobic-dwell-popup-title" className="text-lg sm:text-xl font-bold tracking-tight">
              {stage === 'ready'
                ? 'Log Your Run Time & Location'
                : stage === 'running'
                  ? 'Run Session In Progress'
                  : 'Run Recorded to Your Account'}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              if (stage === 'running') {
                stopGpsWatch();
              }
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Close run popup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Live Timestamp + Location Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="space-y-1">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-600" />
                <span>{stage === 'running' && startedAtMs ? 'Run Start Time' : 'Current Local Time'}</span>
              </div>
              <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                {formatDateDdMmYyyy(todayIso)} ·{' '}
                {stage === 'running' && startedAtMs
                  ? formatClockHms(startedAtMs)
                  : formatClockHms(nowMs)}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                  <span>GPS Coordinates</span>
                </span>
                {stage === 'ready' && (
                  <button
                    type="button"
                    onClick={() => requestCurrentGpsLocation(false)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                  >
                    <LocateFixed className="w-3 h-3" />
                    <span>{gpsStatus === 'locating' ? 'Locating...' : 'Detect GPS'}</span>
                  </button>
                )}
              </div>
              <div className="font-mono text-xs sm:text-sm font-semibold text-slate-900 tabular-nums truncate">
                {capturedCoord
                  ? `${capturedCoord.lat.toFixed(5)}, ${capturedCoord.lng.toFixed(5)}`
                  : 'Ready to lock GPS on Start'}
              </div>
              {gpsFeedback && (
                <p className="text-[11px] text-slate-500 truncate">{gpsFeedback}</p>
              )}
            </div>
            {liveWeather && (
              <div className="sm:col-span-2 pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                <WeatherEntryBadge weather={liveWeather} />
              </div>
            )}
          </div>

          {/* STAGE 1: READY TO START */}
          {stage === 'ready' && (
            <>
              <div className="space-y-2.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Run Location Name (Logged by Location &amp; Date)
                </label>
                <input
                  type="text"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  maxLength={95}
                  placeholder="e.g. Irchester Country Park Loop or Home 5K Route"
                  className="w-full px-3.5 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {knownLocationOptions.map((loc) => {
                    const isSelected = loc.toLowerCase() === locationName.trim().toLowerCase();
                    return (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => setLocationName(loc)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {loc}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={alsoLogDiary}
                  onChange={(e) => setAlsoLogDiary(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>Also add completed run to Daily Fitness Diary ({effectiveWeightKg} kg bodyweight for kcal calc)</span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  Not Right Now
                </button>
                <button
                  type="button"
                  onClick={handleStartRun}
                  className="px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Run</span>
                </button>
              </div>
            </>
          )}

          {/* STAGE 2: LIVE RECORDING -> FINISH RUN */}
          {stage === 'running' && (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Location: <strong className="text-slate-900">{locationName.trim() || 'Active Route'}</strong>
                  </span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {recordedPoints.length} GPS pts
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-900 text-white">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                      Elapsed Time
                    </div>
                    <div className="font-mono text-xl font-bold tabular-nums mt-0.5 text-emerald-400">
                      {formatDurationHms(elapsedSeconds)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 bg-white">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                      Distance
                    </div>
                    <div className="font-mono text-xl font-bold tabular-nums text-slate-900 mt-0.5">
                      {(liveDistanceMeters / 1000).toFixed(2)} <span className="text-xs font-normal">km</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 bg-white">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                      Avg Speed
                    </div>
                    <div className="font-mono text-xl font-bold tabular-nums text-slate-900 mt-0.5">
                      {liveAvgSpeedKmh.toFixed(1)} <span className="text-xs font-normal">km/h</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 bg-white">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                      Calories
                    </div>
                    <div className="font-mono text-xl font-bold tabular-nums text-slate-900 mt-0.5">
                      {liveCalories} <span className="text-xs font-normal">kcal</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                  <span className="font-mono tabular-nums">
                    Pace: <strong className="text-slate-900">{formatPaceMinPerKm(livePaceSecPerKm)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={handleRecordDemoWaypointStep}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                    title="Simulate moving along the next GPS segment when testing indoors on desktop"
                  >
                    <Navigation className="w-3 h-3 text-emerald-700" />
                    <span>+250m GPS Split (Desktop Test)</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    stopGpsWatch();
                    setStage('ready');
                  }}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel Run
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleFinishRun}
                  className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>{isSaving ? 'Saving Run...' : 'Stop Run'}</span>
                </button>
              </div>
            </>
          )}

          {/* STAGE 3: COMPLETED SUMMARY */}
          {stage === 'completed' && savedEntry && (
            <>
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 space-y-2">
                <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                  <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Saved at {savedEntry.routeName} · {formatDateDdMmYyyy(savedEntry.dateIso)}
                  </span>
                </div>
                <p className="text-xs text-emerald-800 font-mono tabular-nums">
                  Start {startedAtMs ? formatClockHms(startedAtMs) : '--:--'} · Finish{' '}
                  {endedAtMs ? formatClockHms(endedAtMs) : '--:--'} · Stamina Score{' '}
                  <strong>{computeRunStaminaScore(savedEntry)}</strong>
                </p>
                {savedEntry.weather && (
                  <div className="pt-1">
                    <WeatherEntryBadge weather={savedEntry.weather} />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-[10px] font-mono uppercase text-slate-500">Distance</div>
                  <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {(savedEntry.distanceMeters / 1000).toFixed(2)} km
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-[10px] font-mono uppercase text-slate-500">Duration</div>
                  <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {formatDurationHms(savedEntry.durationSeconds)}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-[10px] font-mono uppercase text-slate-500 flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-emerald-700" />
                    <span>Avg Speed</span>
                  </div>
                  <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {savedEntry.avgSpeedKmh.toFixed(1)} km/h
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-[10px] font-mono uppercase text-slate-500 flex items-center gap-1">
                    <Flame className="w-3 h-3 text-amber-600" />
                    <span>Calories</span>
                  </div>
                  <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {savedEntry.caloriesBurned} kcal
                  </div>
                </div>
              </div>

              {previousRunSameLoc && (
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <TrendingUp className="w-4 h-4 text-emerald-700" />
                    <span>Compared to previous run at this location ({formatDateDdMmYyyy(previousRunSameLoc.dateIso)}):</span>
                  </span>
                  <span className="font-mono font-bold tabular-nums text-slate-900">
                    {savedEntry.avgSpeedKmh - previousRunSameLoc.avgSpeedKmh >= 0 ? '+' : ''}
                    {(savedEntry.avgSpeedKmh - previousRunSameLoc.avgSpeedKmh).toFixed(2)} km/h
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setStage('ready');
                    onClose();
                  }}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetLoc = savedEntry.routeName;
                    setStage('ready');
                    onClose();
                    onNavigateToAerobicSection(targetLoc);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  <span>Compare Location Progress in Running GPS Tracker</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
