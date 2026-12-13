import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Award,
  Check,
  Clock,
  Compass,
  Droplets,
  Edit3,
  Flag,
  Flame,
  Gauge,
  List,
  LocateFixed,
  Lock,
  MapPin,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Route,
  Save,
  Search,
  ShieldCheck,
  Square,
  Trash2,
  UserPlus,
  Wind,
  X,
} from 'lucide-react';
import {
  ActivityWeatherSnapshot,
  CommonExerciseName,
  RunCoordinatePoint,
  RunLogEntry,
  RunLogSource,
  SessionFootageClip,
} from '../types';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import {
  deleteFootageBlobsForClips,
  normalizeSessionFootageClips,
} from '../utils/sessionFootageStorage';
import {
  fetchActivityWeather,
  formatWeatherCompactSummary,
} from '../utils/weatherClient';
import { LiveSessionFootageRecorder, SessionFootageGallery } from './LiveSessionFootageRecorder';
import { LiveGpsRouteMap } from './LiveGpsRouteMap';
import { LiveCloudSecurityVideoBanner } from './LiveCloudSecurityVideoBanner';
import { SessionThreeWayComparisonPanel } from './SessionThreeWayComparisonPanel';
import { LiveTrackerEnhancementsBar } from './LiveTrackerEnhancementsBar';
import { RouteProgressionOverlayChart } from './RouteProgressionOverlayChart';
import { WeatherConditionIcon, WeatherEntryBadge } from './WeatherConditionBadge';
import { DiscardSessionConfirmModal } from './DiscardSessionConfirmModal';
import { enrichPointsWithDemElevations } from '../utils/routeUndulationTelemetry';
import {
  consumeGpsFreeTest,
  readVisitorFreeTrialState,
  subscribeVisitorFreeTrials,
  VisitorFreeTrialState,
} from '../utils/visitorFreePreviewTrials';
import {
  areRunsSameGeographicRoute,
  buildPlannedPointToPointRunEntry,
  buildSeedDemoRunLogs,
  calculateRunCaloriesBurned,
  captureBrowserGpsLocation,
  compareRunAgainstRoute,
  computeElevationGainMeters,
  computeGeoRouteSignature,
  computeRunKmSplits,
  downsampleRoutePoints,
  formatDurationHms,
  formatPaceMinPerKm,
  formatSignedTimeDelta,
  groupRunsByGeoRoute,
  haversineDistanceMeters,
  IRCHESTER_PARK_LOOP_WAYPOINTS,
  KNOWN_CLUB_RUN_LOCATIONS,
  RAUNDS_TEMPO_LOOP_WAYPOINTS,
  RunLocationInfo,
  shouldAcceptGpsSample,
  suggestRunNameFromLocations,
} from '../utils/runTracking';

const DEFAULT_STUDIO_CENTER = { lat: 52.2785, lng: -0.598 };

interface PolylineSpec {
  id: string;
  path: Array<{ lat: number; lng: number }>;
  strokeColor: string;
  strokeWeight: number;
  strokeOpacity: number;
  zIndex: number;
  dashed?: boolean;
}

export interface GpsRunTrackerPanelProps {
  currentUserId: string | null;
  currentUserName: string;
  isRegisteredClient: boolean;
  hasTrackerAccess?: boolean;
  bodyweightKg?: number | null;
  runLogs: RunLogEntry[];
  includeSeedDemoRuns?: boolean;
  onSaveRunLog: (entry: RunLogEntry, alsoLogWorkoutDiary: boolean) => Promise<void> | void;
  onRenameRunLog?: (
    runId: string,
    nextRouteName: string,
    nextNotes?: string
  ) => Promise<void> | void;
  onDeleteRunLog: (runId: string) => Promise<void> | void;
  onUpdateRunFootage?: (runId: string, clips: SessionFootageClip[]) => Promise<void> | void;
  onLogExerciseFallback?: (payload: {
    exerciseName: CommonExerciseName;
    dateIso: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
  }) => Promise<void> | void;
  onOpenAuthModal: (mode: 'signin' | 'register') => void;
  activeHubLiveRun?: RunLogEntry | null;
  runHistoryViewMode?: 'map' | 'list';
  onChangeRunHistoryViewMode?: (mode: 'map' | 'list') => void;
  setupRunTriggerTick?: number;
  onHubStartRunFromPoint?: (
    startPt: { lat: number; lng: number; altitudeMeters?: number; shortName?: string },
    routeName?: string
  ) => Promise<void> | void;
  onHubFinishRun?: () => Promise<void> | void;
  onHubDiscardRun?: () => void;
  isFinishingHubRun?: boolean;
  externalFreeTrialActive?: boolean;
  onActivateFreeTrial?: () => void;
  onCompleteFreeTrial?: () => void;
}

interface PlannedEndpointState {
  lat: number;
  lng: number;
  altitudeMeters?: number;
  accuracyMeters?: number;
  shortName: string;
  formattedAddress: string;
  captureMethod: 'gps' | 'map_click' | 'search' | 'preset';
}

export const GpsRunTrackerPanel: React.FC<GpsRunTrackerPanelProps> = ({
  currentUserId,
  currentUserName,
  isRegisteredClient,
  hasTrackerAccess = isRegisteredClient,
  bodyweightKg,
  runLogs,
  includeSeedDemoRuns = true,
  onSaveRunLog,
  onRenameRunLog,
  onDeleteRunLog,
  onUpdateRunFootage,
  onOpenAuthModal,
  activeHubLiveRun = null,
  runHistoryViewMode: controlledHistoryViewMode,
  onChangeRunHistoryViewMode,
  setupRunTriggerTick = 0,
  onHubStartRunFromPoint,
  onHubFinishRun,
  onHubDiscardRun,
  isFinishingHubRun = false,
}) => {
  const [freePreviewRuns, setFreePreviewRuns] = useState<RunLogEntry[]>([]);

  const canUseRunTracker = Boolean(hasTrackerAccess);
  const [internalHistoryViewMode, setInternalHistoryViewMode] = useState<'map' | 'list'>('map');
  const activeHistoryViewMode = controlledHistoryViewMode ?? internalHistoryViewMode;
  const setActiveHistoryViewMode = (mode: 'map' | 'list') => {
    setInternalHistoryViewMode(mode);
    onChangeRunHistoryViewMode?.(mode);
  };
  const [mapsApiKey, setMapsApiKey] = useState<string>(() => {
    return (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  });
  const [isLoadingMapsKey, setIsLoadingMapsKey] = useState<boolean>(false);

  useEffect(() => {
    if (mapsApiKey) return;
    let active = true;
    setIsLoadingMapsKey(true);
    fetch('/api/maps-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { apiKey?: string } | null) => {
        if (active && data?.apiKey) {
          setMapsApiKey(data.apiKey);
        }
      })
      .catch(() => {
        // ignore config fetch fallback error
      })
      .finally(() => {
        if (active) setIsLoadingMapsKey(false);
      });
    return () => {
      active = false;
    };
  }, [mapsApiKey]);

  // Bodyweight for accurate ACSM calorie burn calculation
  const effectiveWeightKg = Math.max(35, Math.min(250, Math.round(Number(bodyweightKg) || 76)));

  // Live GPS tracking state
  const [runStatus, setRunStatus] = useState<'idle' | 'running' | 'paused' | 'review'>('idle');
  const [runSource, setRunSource] = useState<RunLogSource>('gps_live');
  const [livePoints, setLivePoints] = useState<RunCoordinatePoint[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [liveDistanceMeters, setLiveDistanceMeters] = useState<number>(0);
  const [liveCurrentSpeedKmh, setLiveCurrentSpeedKmh] = useState<number>(0);
  const [liveMaxSpeedKmh, setLiveMaxSpeedKmh] = useState<number>(0);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [gpsPermissionState, setGpsPermissionState] = useState<
    'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable'
  >('idle');
  const [gpsStatusMessage, setGpsStatusMessage] = useState<string | null>(null);
  const [manualLaps, setManualLaps] = useState<Array<{ lap: number; distM: number; sec: number }>>(
    []
  );

  // Review & Save draft fields
  const [draftRouteName, setDraftRouteName] = useState<string>('');
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [alsoLogToWorkoutDiary, setAlsoLogToWorkoutDiary] = useState<boolean>(true);
  const [isSavingRun, setIsSavingRun] = useState<boolean>(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [liveWeather, setLiveWeather] = useState<ActivityWeatherSnapshot | null>(null);
  const [setupWeather, setSetupWeather] = useState<ActivityWeatherSnapshot | null>(null);
  const [liveClips, setLiveClips] = useState<SessionFootageClip[]>([]);

  // Cockpit mode: Live GPS Recorder vs Setup New Run (Start Point & Finish Point)
  const [cockpitMode, setCockpitMode] = useState<'live' | 'setup'>('live');
  const cockpitContainerRef = useRef<HTMLDivElement | null>(null);

  // Setup New Run (Start Point + Finish Point + Location-Assumed Name + Rename + Full Telemetry)
  const [plannedStart, setPlannedStart] = useState<PlannedEndpointState | null>({
    lat: IRCHESTER_PARK_LOOP_WAYPOINTS[0].lat,
    lng: IRCHESTER_PARK_LOOP_WAYPOINTS[0].lng,
    altitudeMeters: IRCHESTER_PARK_LOOP_WAYPOINTS[0].alt,
    shortName: 'Irchester Country Park',
    formattedAddress: 'Irchester Country Park, Wellingborough, UK',
    captureMethod: 'preset',
  });
  const [plannedFinish, setPlannedFinish] = useState<PlannedEndpointState | null>({
    lat: 52.28125,
    lng: -0.59565,
    altitudeMeters: 88,
    shortName: 'Woodland Ridge Trail',
    formattedAddress: 'Woodland Ridge Trail, Irchester, UK',
    captureMethod: 'preset',
  });
  const [startSearchQuery, setStartSearchQuery] = useState<string>('');
  const [finishSearchQuery, setFinishSearchQuery] = useState<string>('');
  const [isResolvingStartLoc, setIsResolvingStartLoc] = useState<boolean>(false);
  const [isResolvingFinishLoc, setIsResolvingFinishLoc] = useState<boolean>(false);
  const [mapPickTarget, setMapPickTarget] = useState<'start' | 'finish' | null>(null);
  const [setupLocationError, setSetupLocationError] = useState<string | null>(null);
  const [plannedRoutePath, setPlannedRoutePath] = useState<
    Array<{ lat: number; lng: number; altitudeMeters?: number }>
  >([]);
  const [plannedRouteDistanceM, setPlannedRouteDistanceM] = useState<number | null>(null);
  const [plannedRouteProvider, setPlannedRouteProvider] = useState<string>('geometric_fallback');
  const [assumedRunName, setAssumedRunName] = useState<string>(
    'Irchester Country Park → Woodland Ridge Trail'
  );
  const [setupRunNameInput, setSetupRunNameInput] = useState<string>(
    'Irchester Country Park → Woodland Ridge Trail'
  );
  const [hasUserRenamedSetupRun, setHasUserRenamedSetupRun] = useState<boolean>(false);
  const [setupDateIso, setSetupDateIso] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [setupStartTimeHhMm, setSetupStartTimeHhMm] = useState<string>('07:30');
  const [setupDurationMinutesInput, setSetupDurationMinutesInput] = useState<string>('24');
  const [setupCustomNotes, setSetupCustomNotes] = useState<string>('');
  const [setupIncludeWorkoutDiary, setSetupIncludeWorkoutDiary] = useState<boolean>(true);
  const [isPlanningRoute, setIsPlanningRoute] = useState<boolean>(false);
  const [isSavingSetupRun, setIsSavingSetupRun] = useState<boolean>(false);

  // Post-save inline run rename & delete confirmation state
  const [editingRunId, setEditingRunId] = useState<string | null>(null);
  const [editingRunNameDraft, setEditingRunNameDraft] = useState<string>('');
  const [isRenamingRunId, setIsRenamingRunId] = useState<string | null>(null);
  const [pendingRunDiscardModal, setPendingRunDiscardModal] = useState<{
    action: 'discard_hub' | 'discard_draft' | 'delete_saved';
    runId?: string;
    sessionTitle?: string;
    sessionMeta?: string;
    clipsCount?: number;
  } | null>(null);

  useEffect(() => {
    if (setupRunTriggerTick > 0) {
      setCockpitMode('setup');
      setActiveHistoryViewMode('map');
      window.setTimeout(() => {
        cockpitContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setupRunTriggerTick]);

  // Simulator controls for desktop preview without physical movement
  const [simCourse, setSimCourse] = useState<'irchester' | 'raunds'>('irchester');
  const [simPaceMultiplier, setSimPaceMultiplier] = useState<'steady' | 'fast_pb'>('fast_pb');

  const watchIdRef = useRef<number | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const runStartIsoRef = useRef<string>('');
  const latestPointsRef = useRef<RunCoordinatePoint[]>([]);
  const simStepIndexRef = useRef<number>(0);

  // Clean up geolocation watch / simulator timer on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (simTimerRef.current !== null) {
        window.clearInterval(simTimerRef.current);
      }
    };
  }, []);

  // 1-second stopwatch while runStatus === 'running'
  useEffect(() => {
    if (runStatus !== 'running') return;
    const tid = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(tid);
  }, [runStatus]);

  // Combine user's real saved runs + seed sample runs (when user hasn't cleared/recorded personal routes)
  const userRealRuns = useMemo(() => {
    if (!currentUserId) return runLogs;
    return runLogs.filter((r) => !r.userId || r.userId === currentUserId);
  }, [runLogs, currentUserId]);

  const seedDemoRuns = useMemo(() => {
    if (!includeSeedDemoRuns || userRealRuns.length >= 2) return [];
    return buildSeedDemoRunLogs(
      currentUserId || 'seed_runner',
      currentUserName || 'Club Runner',
      effectiveWeightKg
    );
  }, [includeSeedDemoRuns, userRealRuns.length, currentUserId, currentUserName, effectiveWeightKg]);

  const allDisplayedRuns = useMemo(() => {
    const byId: Record<string, RunLogEntry> = {};
    for (const s of seedDemoRuns) byId[s.id] = s;
    for (const r of userRealRuns) byId[r.id] = r;
    for (const p of freePreviewRuns) byId[p.id] = p;
    return Object.values(byId).sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso));
  }, [seedDemoRuns, userRealRuns, freePreviewRuns]);

  const geoRouteGroups = useMemo(() => groupRunsByGeoRoute(allDisplayedRuns), [allDisplayedRuns]);

  const [selectedRouteKey, setSelectedRouteKey] = useState<string>('');
  const [selectedRunId, setSelectedRunId] = useState<string>('');
  const [focusedMapClipId, setFocusedMapClipId] = useState<string | null>(null);
  const [focusMapClipNonce, setFocusMapClipNonce] = useState<number>(0);

  const handleFocusClipOnMap = (clip: SessionFootageClip) => {
    setActiveHistoryViewMode('map');
    setFocusedMapClipId(clip.id);
    setFocusMapClipNonce((n) => n + 1);
  };

  useEffect(() => {
    if (geoRouteGroups.length === 0) return;
    const validGroup =
      geoRouteGroups.find((g) => g.routeKey === selectedRouteKey) || geoRouteGroups[0];
    if (validGroup.routeKey !== selectedRouteKey) {
      setSelectedRouteKey(validGroup.routeKey);
    }
    const hasSelectedInGroup = validGroup.runsNewestFirst.some((r) => r.id === selectedRunId);
    if (!hasSelectedInGroup) {
      setSelectedRunId(validGroup.latestRun.id);
    }
  }, [geoRouteGroups, selectedRouteKey, selectedRunId]);

  const selectedComparison = useMemo(
    () => (selectedRunId ? compareRunAgainstRoute(selectedRunId, allDisplayedRuns) : null),
    [selectedRunId, allDisplayedRuns]
  );

  // Live telemetry calculations
  const liveAvgSpeedKmh = useMemo(() => {
    if (elapsedSeconds <= 0 || liveDistanceMeters <= 0) return 0;
    return Number((liveDistanceMeters / 1000 / (elapsedSeconds / 3600)).toFixed(2));
  }, [liveDistanceMeters, elapsedSeconds]);

  const liveAvgPaceSecPerKm = useMemo(() => {
    if (liveDistanceMeters < 20 || elapsedSeconds <= 0) return 0;
    return Math.round((elapsedSeconds / liveDistanceMeters) * 1000);
  }, [liveDistanceMeters, elapsedSeconds]);

  const liveCaloriesBurned = useMemo(
    () => calculateRunCaloriesBurned(liveDistanceMeters, elapsedSeconds, effectiveWeightKg),
    [liveDistanceMeters, elapsedSeconds, effectiveWeightKg]
  );

  const appendAcceptedCoordinate = (pt: RunCoordinatePoint) => {
    const prevList = latestPointsRef.current;
    const prevPt = prevList.length > 0 ? prevList[prevList.length - 1] : null;
    const check = shouldAcceptGpsSample(prevPt, pt);
    if (!check.accept) return;

    const nextList = [...prevList, pt];
    latestPointsRef.current = nextList;
    setLivePoints(nextList);

    if (prevPt) {
      const seg = check.segmentMeters;
      const instSpeedKmh = Number(
        (
          (typeof pt.speedMps === 'number' && pt.speedMps > 0 ? pt.speedMps : check.speedMps) *
          3.6
        ).toFixed(2)
      );
      setLiveDistanceMeters((d) => Math.round(d + seg));
      setLiveCurrentSpeedKmh(instSpeedKmh);
      setLiveMaxSpeedKmh((m) => Math.max(m, instSpeedKmh));
    }
  };

  const stopAllSensors = () => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (simTimerRef.current !== null) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
  };

  const handleRequestLocationCenter = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsPermissionState('unavailable');
      setGpsStatusMessage('Browser geolocation is unavailable on this device.');
      return;
    }
    setGpsPermissionState('requesting');
    setGpsStatusMessage('Requesting location permission from your phone/browser...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsPermissionState('granted');
        setGpsAccuracyMeters(Math.round(pos.coords.accuracy));
        const pt: RunCoordinatePoint = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          altitudeMeters:
            typeof pos.coords.altitude === 'number' ? pos.coords.altitude : undefined,
          accuracyMeters: pos.coords.accuracy,
          timestampMs: Date.now(),
        };
        if (runStatus === 'idle') {
          latestPointsRef.current = [pt];
          setLivePoints([pt]);
        }
        setGpsStatusMessage(
          `GPS lock acquired (±${Math.round(pos.coords.accuracy)}m accuracy). Ready to start your run.`
        );
      },
      (err) => {
        setGpsPermissionState('denied');
        setGpsStatusMessage(
          `Location access declined (${err.message}). Allow location permissions in browser settings or use the Desktop GPS Simulator.`
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  };

  const startLiveGpsWatch = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsPermissionState('unavailable');
      setGpsStatusMessage(
        'Phone/browser GPS is not supported here. Try the Desktop GPS Route Simulator below.'
      );
      return;
    }

    stopAllSensors();
    setRunSource('gps_live');
    setRunStatus('running');
    setSaveNotice(null);
    if (!runStartIsoRef.current) {
      runStartIsoRef.current = new Date().toISOString();
      latestPointsRef.current = [];
      setLivePoints([]);
      setElapsedSeconds(0);
      setLiveDistanceMeters(0);
      setLiveCurrentSpeedKmh(0);
      setLiveMaxSpeedKmh(0);
      setManualLaps([]);
    }

    setGpsPermissionState('requesting');
    setGpsStatusMessage('Connecting to device GPS satellites...');

    void fetchActivityWeather(DEFAULT_STUDIO_CENTER.lat, DEFAULT_STUDIO_CENTER.lng).then((w) => {
      setLiveWeather(w);
    });

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsPermissionState('granted');
        setGpsAccuracyMeters(Math.round(pos.coords.accuracy));
        setGpsStatusMessage(
          `Live GPS tracking active (±${Math.round(pos.coords.accuracy)}m accuracy)`
        );
        if (latestPointsRef.current.length === 0) {
          void fetchActivityWeather(pos.coords.latitude, pos.coords.longitude).then((w) => {
            setLiveWeather(w);
          });
        }
        appendAcceptedCoordinate({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          altitudeMeters:
            typeof pos.coords.altitude === 'number' ? pos.coords.altitude : undefined,
          accuracyMeters: pos.coords.accuracy,
          speedMps: typeof pos.coords.speed === 'number' && pos.coords.speed >= 0 ? pos.coords.speed : undefined,
          timestampMs: Date.now(),
        });
      },
      (err) => {
        setGpsPermissionState('denied');
        setGpsStatusMessage(
          `GPS signal error: ${err.message}. Check phone location permissions or switch to Desktop GPS Simulator.`
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1500,
        timeout: 12000,
      }
    );
  };

  const handleStartSimulatedRun = () => {
    stopAllSensors();
    const waypoints =
      simCourse === 'irchester' ? IRCHESTER_PARK_LOOP_WAYPOINTS : RAUNDS_TEMPO_LOOP_WAYPOINTS;
    const totalSimTicks = 28;
    const baseMsPerTick = simPaceMultiplier === 'fast_pb' ? 21500 : 27500;

    setRunSource('gps_simulated');
    setRunStatus('running');
    setSaveNotice(null);
    runStartIsoRef.current = new Date().toISOString();
    latestPointsRef.current = [];
    setLivePoints([]);
    setElapsedSeconds(0);
    setLiveDistanceMeters(0);
    setLiveCurrentSpeedKmh(0);
    setLiveMaxSpeedKmh(0);
    setManualLaps([]);
    simStepIndexRef.current = 0;

    const firstWp = waypoints[0];
    const startTs = Date.now();
    const seedPt: RunCoordinatePoint = {
      lat: firstWp.lat,
      lng: firstWp.lng,
      altitudeMeters: firstWp.alt,
      accuracyMeters: 5,
      timestampMs: startTs,
    };
    latestPointsRef.current = [seedPt];
    setLivePoints([seedPt]);
    setGpsPermissionState('granted');
    setGpsAccuracyMeters(5);
    void fetchActivityWeather(firstWp.lat, firstWp.lng).then((w) => {
      setLiveWeather(w);
    });
    setGpsStatusMessage(
      `Desktop GPS Simulator streaming along ${
        simCourse === 'irchester' ? 'Irchester Country Park Loop' : 'Raunds Studio Tempo Out-and-Back'
      }...`
    );

    simTimerRef.current = window.setInterval(() => {
      const nextStep = simStepIndexRef.current + 1;
      if (nextStep >= totalSimTicks) {
        stopAllSensors();
        setRunStatus('review');
        const suggestedName =
          simCourse === 'irchester'
            ? 'Irchester Country Park Loop'
            : 'Raunds Studio Tempo Out-and-Back';
        setDraftRouteName(suggestedName);
        setGpsStatusMessage('Simulated GPS route complete — review metrics & save to your account!');
        return;
      }

      simStepIndexRef.current = nextStep;
      const progress = nextStep / (totalSimTicks - 1);
      const exactIdx = progress * (waypoints.length - 1);
      const lo = Math.floor(exactIdx);
      const hi = Math.min(waypoints.length - 1, lo + 1);
      const frac = exactIdx - lo;
      const w0 = waypoints[lo];
      const w1 = waypoints[hi];

      const syntheticLat = Number((w0.lat + (w1.lat - w0.lat) * frac).toFixed(6));
      const syntheticLng = Number((w0.lng + (w1.lng - w0.lng) * frac).toFixed(6));
      const syntheticAlt = Number((w0.alt + (w1.alt - w0.alt) * frac).toFixed(1));
      const simTimestamp = startTs + nextStep * baseMsPerTick;

      const prevPt = latestPointsRef.current[latestPointsRef.current.length - 1];
      const segM = prevPt
        ? haversineDistanceMeters(prevPt, { lat: syntheticLat, lng: syntheticLng })
        : 0;
      const dtSec = baseMsPerTick / 1000;
      const speedKmh = Number(((segM / dtSec) * 3.6).toFixed(2));

      setElapsedSeconds(Math.round((simTimestamp - startTs) / 1000));
      setLiveDistanceMeters((prev) => Math.round(prev + segM));
      setLiveCurrentSpeedKmh(speedKmh);
      setLiveMaxSpeedKmh((prev) => Math.max(prev, speedKmh));

      const nextPt: RunCoordinatePoint = {
        lat: syntheticLat,
        lng: syntheticLng,
        altitudeMeters: syntheticAlt,
        accuracyMeters: 5,
        speedMps: segM / dtSec,
        timestampMs: simTimestamp,
      };
      const updated = [...latestPointsRef.current, nextPt];
      latestPointsRef.current = updated;
      setLivePoints(updated);
    }, 350);
  };

  const handlePauseResume = () => {
    if (runStatus === 'running') {
      stopAllSensors();
      setRunStatus('paused');
      setGpsStatusMessage('Run paused — resume whenever ready or click Stop Run.');
    } else if (runStatus === 'paused') {
      if (runSource === 'gps_live') {
        startLiveGpsWatch();
      } else {
        setRunStatus('running');
      }
    }
  };

  const handleFinishRun = () => {
    stopAllSensors();
    const basePoints: RunCoordinatePoint[] =
      livePoints.length >= 2
        ? livePoints
        : livePoints.length === 1
          ? [
              livePoints[0],
              {
                ...livePoints[0],
                timestampMs: Math.max(livePoints[0].timestampMs + 1000, Date.now()),
              },
            ]
          : [
              {
                lat: plannedStart?.lat ?? DEFAULT_STUDIO_CENTER.lat,
                lng: plannedStart?.lng ?? DEFAULT_STUDIO_CENTER.lng,
                altitudeMeters: plannedStart?.altitudeMeters,
                timestampMs: Date.now() - Math.max(1, elapsedSeconds) * 1000,
              },
              {
                lat: plannedStart?.lat ?? DEFAULT_STUDIO_CENTER.lat,
                lng: plannedStart?.lng ?? DEFAULT_STUDIO_CENTER.lng,
                altitudeMeters: plannedStart?.altitudeMeters,
                timestampMs: Date.now(),
              },
            ];

    if (livePoints.length < 2) {
      latestPointsRef.current = basePoints;
      setLivePoints(basePoints);
    }

    const previewRun: RunLogEntry = {
      id: 'draft_preview',
      userId: currentUserId || 'member',
      userName: currentUserName,
      dateIso: new Date().toISOString().slice(0, 10),
      startedAtIso: runStartIsoRef.current || new Date().toISOString(),
      endedAtIso: new Date().toISOString(),
      routeName: '',
      routeSignature: computeGeoRouteSignature(basePoints),
      startLat: basePoints[0].lat,
      startLng: basePoints[0].lng,
      endLat: basePoints[basePoints.length - 1].lat,
      endLng: basePoints[basePoints.length - 1].lng,
      distanceMeters: liveDistanceMeters,
      durationSeconds: Math.max(1, elapsedSeconds),
      avgSpeedKmh: liveAvgSpeedKmh,
      maxSpeedKmh: liveMaxSpeedKmh,
      avgPaceSecPerKm: liveAvgPaceSecPerKm,
      caloriesBurned: liveCaloriesBurned,
      bodyweightKgUsed: effectiveWeightKg,
      elevationGainM: computeElevationGainMeters(basePoints),
      points: basePoints,
      splits: computeRunKmSplits(basePoints),
      source: runSource,
      notes: '',
    };

    const matchedGroup = geoRouteGroups.find((g) =>
      areRunsSameGeographicRoute(previewRun, g.firstRun)
    );
    setDraftRouteName(
      matchedGroup?.routeName ||
        (runSource === 'gps_simulated'
          ? simCourse === 'irchester'
            ? 'Irchester Country Park Loop'
            : 'Raunds Studio Tempo Out-and-Back'
          : `Outdoor GPS Run · ${formatDateDdMmYyyy(new Date().toISOString().slice(0, 10))}`)
    );
    setRunStatus('review');
  };

  const handleDiscardDraftRun = () => {
    const clipsToDelete = liveClips;
    stopAllSensors();
    runStartIsoRef.current = '';
    latestPointsRef.current = [];
    setLivePoints([]);
    setElapsedSeconds(0);
    setLiveDistanceMeters(0);
    setLiveCurrentSpeedKmh(0);
    setLiveMaxSpeedKmh(0);
    setManualLaps([]);
    setLiveClips([]);
    setLiveWeather(null);
    setDraftRouteName('');
    setDraftNotes('');
    setPendingRunDiscardModal(null);
    setRunStatus('idle');
    setGpsStatusMessage('Run session discarded and unsaved GPS/video data deleted.');
    if (clipsToDelete.length > 0) {
      void deleteFootageBlobsForClips(clipsToDelete);
    }
  };

  // Detect whether current live/review trace matches a previously logged geographic route
  const matchedExistingRoutePreview = useMemo(() => {
    if (livePoints.length < 2 || liveDistanceMeters < 20) return null;
    const candidate: RunLogEntry = {
      id: 'preview_match',
      userId: currentUserId || 'member',
      userName: currentUserName,
      dateIso: new Date().toISOString().slice(0, 10),
      startedAtIso: new Date().toISOString(),
      endedAtIso: new Date().toISOString(),
      routeName: draftRouteName || 'Current Run',
      routeSignature: computeGeoRouteSignature(livePoints),
      startLat: livePoints[0].lat,
      startLng: livePoints[0].lng,
      endLat: livePoints[livePoints.length - 1].lat,
      endLng: livePoints[livePoints.length - 1].lng,
      distanceMeters: liveDistanceMeters,
      durationSeconds: Math.max(1, elapsedSeconds),
      avgSpeedKmh: liveAvgSpeedKmh,
      maxSpeedKmh: liveMaxSpeedKmh,
      avgPaceSecPerKm: liveAvgPaceSecPerKm,
      caloriesBurned: liveCaloriesBurned,
      bodyweightKgUsed: effectiveWeightKg,
      elevationGainM: 0,
      points: livePoints,
      splits: [],
      source: runSource,
      notes: '',
    };

    const match = geoRouteGroups.find((g) => areRunsSameGeographicRoute(candidate, g.firstRun));
    if (!match) return null;

    const normalizedBaselineSec = Math.round(
      (match.latestRun.durationSeconds / Math.max(1, match.latestRun.distanceMeters)) *
        Math.max(1, liveDistanceMeters)
    );
    const projectedDeltaSavedSec = normalizedBaselineSec - Math.max(1, elapsedSeconds);
    return {
      group: match,
      projectedDeltaSavedSec,
    };
  }, [
    livePoints,
    liveDistanceMeters,
    elapsedSeconds,
    liveAvgSpeedKmh,
    liveMaxSpeedKmh,
    liveAvgPaceSecPerKm,
    liveCaloriesBurned,
    effectiveWeightKg,
    runSource,
    draftRouteName,
    geoRouteGroups,
    currentUserId,
    currentUserName,
  ]);

  const handlePersistFinishedRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUseRunTracker) {
      onOpenAuthModal('register');
      return;
    }
    if (livePoints.length < 2) return;

    setIsSavingRun(true);
    try {
      const rawCompactPoints = downsampleRoutePoints(livePoints, 90);
      const enrichedTerrain = await enrichPointsWithDemElevations(rawCompactPoints);
      const compactPoints = enrichedTerrain.points;
      const safeDuration = Math.max(1, Math.round(elapsedSeconds));
      const safeDist = Math.max(1, Math.round(liveDistanceMeters));
      const avgSpeedKmh = Number((safeDist / 1000 / (safeDuration / 3600)).toFixed(2));
      const maxSpeedKmh = Math.max(avgSpeedKmh, Number(liveMaxSpeedKmh.toFixed(2)));
      const avgPaceSecPerKm = Math.round((safeDuration / safeDist) * 1000);
      const caloriesBurned = calculateRunCaloriesBurned(safeDist, safeDuration, effectiveWeightKg);
      const elevationGainM =
        enrichedTerrain.elevationGainM > 0
          ? enrichedTerrain.elevationGainM
          : computeElevationGainMeters(compactPoints);
      const splits =
        enrichedTerrain.splits.length > 0 ? enrichedTerrain.splits : computeRunKmSplits(livePoints);
      const nowIso = new Date().toISOString();
      const newId = `run_${(currentUserId || 'usr').slice(0, 8)}_${Date.now()}`;

      const matchedSig = matchedExistingRoutePreview?.group.routeKey;
      const lastCoord = compactPoints[compactPoints.length - 1];
      const finalWeather =
        liveWeather ||
        (await fetchActivityWeather(lastCoord.lat, lastCoord.lng));
      const newEntry: RunLogEntry = {
        id: newId,
        userId: currentUserId || 'collett_member',
        userName: currentUserName || 'Club Runner',
        dateIso: nowIso.slice(0, 10),
        startedAtIso: runStartIsoRef.current || nowIso,
        endedAtIso: nowIso,
        routeName: draftRouteName.trim() || 'Logged Outdoor Run',
        routeSignature: matchedSig || computeGeoRouteSignature(compactPoints),
        startLat: compactPoints[0].lat,
        startLng: compactPoints[0].lng,
        endLat: compactPoints[compactPoints.length - 1].lat,
        endLng: compactPoints[compactPoints.length - 1].lng,
        distanceMeters: safeDist,
        durationSeconds: safeDuration,
        avgSpeedKmh,
        maxSpeedKmh,
        avgPaceSecPerKm,
        caloriesBurned,
        bodyweightKgUsed: effectiveWeightKg,
        elevationGainM,
        points: compactPoints,
        splits,
        source: runSource,
        weather: finalWeather,
        ...(liveClips.length > 0 ? { footageClips: normalizeSessionFootageClips(liveClips) } : {}),
        notes: draftNotes.trim(),
      };

      if (!canUseRunTracker) {
        setGpsStatusMessage(
          isRegisteredClient
            ? 'Run Tracker locked: Your Free User account needs Admin Free 1-Week Trial approval (or £12.99/mo / PT).'
            : 'Run Tracker locked: Request access for a Free 1-Week Trial to save and track runs.'
        );
        onOpenAuthModal('register');
        return;
      }

      await onSaveRunLog(newEntry, alsoLogToWorkoutDiary);
      setSelectedRouteKey(newEntry.routeSignature);
      setSelectedRunId(newEntry.id);
      setSaveNotice(
        `Saved "${newEntry.routeName}" (${(safeDist / 1000).toFixed(2)} km · ${formatDurationHms(
          safeDuration
        )} · ${avgSpeedKmh.toFixed(1)} km/h · ${caloriesBurned} kcal) to your account!`
      );
      handleDiscardDraftRun();
    } finally {
      setIsSavingRun(false);
    }
  };

  // Setup Start & Finish Run: Resolve route geometry and assume run name from location info
  const startCoordKey = plannedStart
    ? `${plannedStart.lat.toFixed(5)},${plannedStart.lng.toFixed(5)}`
    : '';
  const finishCoordKey = plannedFinish
    ? `${plannedFinish.lat.toFixed(5)},${plannedFinish.lng.toFixed(5)}`
    : '';

  useEffect(() => {
    if (!plannedStart) return;
    let active = true;

    if (!plannedFinish) {
      setPlannedRoutePath([]);
      setPlannedRouteDistanceM(null);
      setIsPlanningRoute(false);
      const openFallbackName = suggestRunNameFromLocations({
        startLat: plannedStart.lat,
        startLng: plannedStart.lng,
        startLabel: plannedStart.shortName,
      });
      setAssumedRunName(openFallbackName);
      if (!hasUserRenamedSetupRun) {
        setSetupRunNameInput(openFallbackName);
      }

      fetch('/api/runs/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: plannedStart.lat, lng: plannedStart.lng }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((geoResp: { suggestedRunName?: string; startLocation?: RunLocationInfo } | null) => {
          if (!active || !geoResp) return;
          const startLocInfo = geoResp.startLocation;
          if (startLocInfo?.shortName && plannedStart.captureMethod !== 'search') {
            setPlannedStart((prev) =>
              prev
                ? {
                    ...prev,
                    shortName: startLocInfo.shortName,
                    formattedAddress: startLocInfo.formattedAddress || prev.formattedAddress,
                  }
                : prev
            );
          }
          const suggested =
            geoResp.suggestedRunName ||
            suggestRunNameFromLocations({
              startLat: plannedStart.lat,
              startLng: plannedStart.lng,
              startLabel: startLocInfo?.shortName || plannedStart.shortName,
            });
          setAssumedRunName(suggested);
          if (!hasUserRenamedSetupRun) {
            setSetupRunNameInput(suggested);
          }
        })
        .catch(() => {
          // Keep open fallback name
        });

      return () => {
        active = false;
      };
    }

    setIsPlanningRoute(true);

    const resolveRouteAndName = async () => {
      try {
        const [routeResp, geoResp] = await Promise.all([
          fetch('/api/runs/plan-route', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              startLat: plannedStart.lat,
              startLng: plannedStart.lng,
              endLat: plannedFinish.lat,
              endLng: plannedFinish.lng,
            }),
          }).then((r) => (r.ok ? r.json() : null)),
          fetch('/api/runs/reverse-geocode', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              lat: plannedStart.lat,
              lng: plannedStart.lng,
              endLat: plannedFinish.lat,
              endLng: plannedFinish.lng,
            }),
          }).then((r) => (r.ok ? r.json() : null)),
        ]);

        if (!active) return;

        if (routeResp && Array.isArray(routeResp.path)) {
          setPlannedRoutePath(routeResp.path);
          if (typeof routeResp.distanceMeters === 'number') {
            setPlannedRouteDistanceM(routeResp.distanceMeters);
          }
          if (routeResp.provider) {
            setPlannedRouteProvider(String(routeResp.provider));
          }
        }

        const startLocInfo = geoResp?.startLocation as RunLocationInfo | undefined;
        const finishLocInfo = geoResp?.finishLocation as RunLocationInfo | undefined;
        if (startLocInfo?.shortName && plannedStart.captureMethod !== 'search') {
          setPlannedStart((prev) =>
            prev
              ? {
                  ...prev,
                  shortName: startLocInfo.shortName,
                  formattedAddress: startLocInfo.formattedAddress || prev.formattedAddress,
                }
              : prev
          );
        }
        if (finishLocInfo?.shortName && plannedFinish.captureMethod !== 'search') {
          setPlannedFinish((prev) =>
            prev
              ? {
                  ...prev,
                  shortName: finishLocInfo.shortName,
                  formattedAddress: finishLocInfo.formattedAddress || prev.formattedAddress,
                }
              : prev
          );
        }

        const suggested =
          geoResp?.suggestedRunName ||
          suggestRunNameFromLocations({
            startLat: plannedStart.lat,
            startLng: plannedStart.lng,
            endLat: plannedFinish.lat,
            endLng: plannedFinish.lng,
            startLabel: startLocInfo?.shortName || plannedStart.shortName,
            finishLabel: finishLocInfo?.shortName || plannedFinish.shortName,
            distanceMeters:
              typeof routeResp?.distanceMeters === 'number' ? routeResp.distanceMeters : undefined,
          });
        setAssumedRunName(suggested);
        if (!hasUserRenamedSetupRun) {
          setSetupRunNameInput(suggested);
        }
      } catch {
        if (!active) return;
        const fallbackName = suggestRunNameFromLocations({
          startLat: plannedStart.lat,
          startLng: plannedStart.lng,
          endLat: plannedFinish.lat,
          endLng: plannedFinish.lng,
          startLabel: plannedStart.shortName,
          finishLabel: plannedFinish.shortName,
        });
        setAssumedRunName(fallbackName);
        if (!hasUserRenamedSetupRun) {
          setSetupRunNameInput(fallbackName);
        }
      } finally {
        if (active) setIsPlanningRoute(false);
      }
    };

    void resolveRouteAndName();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startCoordKey, finishCoordKey]);

  // Fetch initial weather for Setup Run start coordinate/time & Live Run anchor coordinate
  useEffect(() => {
    const targetLat = plannedStart?.lat ?? DEFAULT_STUDIO_CENTER.lat;
    const targetLng = plannedStart?.lng ?? DEFAULT_STUDIO_CENTER.lng;
    const targetIso = `${setupDateIso || new Date().toISOString().slice(0, 10)}T${
      setupStartTimeHhMm || '07:30'
    }:00.000Z`;
    let active = true;
    void fetchActivityWeather(targetLat, targetLng, targetIso).then((w) => {
      if (active) setSetupWeather(w);
    });
    return () => {
      active = false;
    };
  }, [plannedStart?.lat, plannedStart?.lng, setupDateIso, setupStartTimeHhMm]);

  useEffect(() => {
    const anchor = livePoints[livePoints.length - 1] || DEFAULT_STUDIO_CENTER;
    let active = true;
    void fetchActivityWeather(anchor.lat, anchor.lng).then((w) => {
      if (active) setLiveWeather(w);
    });
    if (runStatus !== 'running') return () => { active = false; };
    const intervalId = window.setInterval(() => {
      const pt = latestPointsRef.current[latestPointsRef.current.length - 1] || DEFAULT_STUDIO_CENTER;
      void fetchActivityWeather(pt.lat, pt.lng).then((w) => {
        if (active) setLiveWeather(w);
      });
    }, 300000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runStatus, livePoints.length === 1]);

  const plannedTelemetryPreview = useMemo(() => {
    if (!plannedStart || !plannedFinish) return null;
    const [hhStr, mmStr] = (setupStartTimeHhMm || '07:30').split(':');
    const hh = Math.max(0, Math.min(23, Number(hhStr) || 7));
    const mm = Math.max(0, Math.min(59, Number(mmStr) || 30));
    const parsedStart = new Date(
      `${setupDateIso || new Date().toISOString().slice(0, 10)}T${String(hh).padStart(
        2,
        '0'
      )}:${String(mm).padStart(2, '0')}:00`
    ).getTime();
    const startTimestampMs = Number.isFinite(parsedStart) ? parsedStart : Date.now() - 1800000;
    const durationMin = Math.max(1, Math.min(600, Number(setupDurationMinutesInput) || 20));
    const endTimestampMs = startTimestampMs + Math.round(durationMin * 60 * 1000);

    return buildPlannedPointToPointRunEntry({
      userId: currentUserId || 'collett_member',
      userName: currentUserName || 'Club Runner',
      startPoint: {
        lat: plannedStart.lat,
        lng: plannedStart.lng,
        altitudeMeters: plannedStart.altitudeMeters,
        accuracyMeters: plannedStart.accuracyMeters,
        label: plannedStart.shortName,
        formattedAddress: plannedStart.formattedAddress,
      },
      finishPoint: {
        lat: plannedFinish.lat,
        lng: plannedFinish.lng,
        altitudeMeters: plannedFinish.altitudeMeters,
        accuracyMeters: plannedFinish.accuracyMeters,
        label: plannedFinish.shortName,
        formattedAddress: plannedFinish.formattedAddress,
      },
      routePath: plannedRoutePath.length >= 2 ? plannedRoutePath : undefined,
      distanceMetersOverride: plannedRouteDistanceM,
      startTimestampMs,
      endTimestampMs,
      bodyweightKg: effectiveWeightKg,
      customRunName: setupRunNameInput.trim() || assumedRunName,
      customNotes: setupCustomNotes,
      source:
        plannedStart.captureMethod === 'gps' || plannedFinish.captureMethod === 'gps'
          ? 'gps_live'
          : 'manual_route',
    });
  }, [
    plannedStart,
    plannedFinish,
    setupDateIso,
    setupStartTimeHhMm,
    setupDurationMinutesInput,
    currentUserId,
    currentUserName,
    plannedRoutePath,
    plannedRouteDistanceM,
    effectiveWeightKg,
    setupRunNameInput,
    assumedRunName,
    setupCustomNotes,
  ]);

  const handleCaptureEndpointGps = async (target: 'start' | 'finish') => {
    setSetupLocationError(null);
    if (target === 'start') setIsResolvingStartLoc(true);
    else setIsResolvingFinishLoc(true);

    try {
      const gpsPt = await captureBrowserGpsLocation({
        enableHighAccuracy: true,
        timeout: 9000,
        maximumAge: 2000,
      });

      let labelShort = `GPS (${gpsPt.lat.toFixed(4)}, ${gpsPt.lng.toFixed(4)})`;
      let labelFull = `${gpsPt.lat.toFixed(5)}, ${gpsPt.lng.toFixed(5)}`;
      try {
        const resp = await fetch('/api/runs/reverse-geocode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat: gpsPt.lat, lng: gpsPt.lng }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { startLocation?: RunLocationInfo };
          if (data.startLocation?.shortName) {
            labelShort = data.startLocation.shortName;
            labelFull = data.startLocation.formattedAddress || labelShort;
          }
        }
      } catch {
        // use GPS coords label fallback
      }

      const nextEndpoint: PlannedEndpointState = {
        lat: gpsPt.lat,
        lng: gpsPt.lng,
        altitudeMeters: gpsPt.altitudeMeters,
        accuracyMeters: gpsPt.accuracyMeters,
        shortName: labelShort,
        formattedAddress: labelFull,
        captureMethod: 'gps',
      };

      if (target === 'start') {
        setPlannedStart(nextEndpoint);
      } else {
        setPlannedFinish(nextEndpoint);
      }
      setActiveHistoryViewMode('map');
    } catch (err) {
      setSetupLocationError(
        err instanceof Error
          ? `${target === 'start' ? 'Start' : 'Finish'} GPS failed: ${err.message}. You can drop a pin on the map or search an address.`
          : 'Unable to acquire GPS location.'
      );
    } finally {
      if (target === 'start') setIsResolvingStartLoc(false);
      else setIsResolvingFinishLoc(false);
    }
  };

  const handleSearchEndpointAddress = async (target: 'start' | 'finish') => {
    const query = (target === 'start' ? startSearchQuery : finishSearchQuery).trim();
    if (!query) {
      setSetupLocationError('Type a park, street, postcode, or "lat, lng" to search.');
      return;
    }
    setSetupLocationError(null);
    if (target === 'start') setIsResolvingStartLoc(true);
    else setIsResolvingFinishLoc(true);

    try {
      const resp = await fetch('/api/runs/geocode-address', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      const data = (await resp.json()) as { location?: RunLocationInfo; error?: string };
      if (!resp.ok || !data.location) {
        setSetupLocationError(data.error || `Location "${query}" not found.`);
        return;
      }

      const endpoint: PlannedEndpointState = {
        lat: data.location.lat,
        lng: data.location.lng,
        shortName: data.location.shortName,
        formattedAddress: data.location.formattedAddress,
        captureMethod: 'search',
      };
      if (target === 'start') {
        setPlannedStart(endpoint);
      } else {
        setPlannedFinish(endpoint);
      }
      setActiveHistoryViewMode('map');
    } catch {
      setSetupLocationError('Location lookup failed. Try clicking directly on the map instead.');
    } finally {
      if (target === 'start') setIsResolvingStartLoc(false);
      else setIsResolvingFinishLoc(false);
    }
  };

  const handleMapClickSetEndpoint = async (lat: number, lng: number) => {
    if (!mapPickTarget) return;
    const target = mapPickTarget;
    setMapPickTarget(null);
    setSetupLocationError(null);

    const immediateEndpoint: PlannedEndpointState = {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      shortName: `Point (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      formattedAddress: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      captureMethod: 'map_click',
    };
    if (target === 'start') {
      setPlannedStart(immediateEndpoint);
      setIsResolvingStartLoc(true);
    } else {
      setPlannedFinish(immediateEndpoint);
      setIsResolvingFinishLoc(true);
    }

    try {
      const resp = await fetch('/api/runs/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { startLocation?: RunLocationInfo };
        if (data.startLocation) {
          const updated: PlannedEndpointState = {
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
            shortName: data.startLocation.shortName,
            formattedAddress: data.startLocation.formattedAddress,
            captureMethod: 'map_click',
          };
          if (target === 'start') setPlannedStart(updated);
          else setPlannedFinish(updated);
        }
      }
    } catch {
      // Keep coordinate label fallback
    } finally {
      if (target === 'start') setIsResolvingStartLoc(false);
      else setIsResolvingFinishLoc(false);
    }
  };

  const handleSavePlannedSetupRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUseRunTracker) {
      onOpenAuthModal('register');
      return;
    }
    if (!plannedTelemetryPreview) return;

    setIsSavingSetupRun(true);
    try {
      const resolvedWeather =
        setupWeather ||
        (await fetchActivityWeather(
          plannedTelemetryPreview.startLat,
          plannedTelemetryPreview.startLng,
          plannedTelemetryPreview.startedAtIso
        ));
      const finalEntry: RunLogEntry = {
        ...plannedTelemetryPreview,
        routeName:
          (setupRunNameInput.trim() || assumedRunName || plannedTelemetryPreview.routeName).slice(
            0,
            100
          ),
        weather: resolvedWeather,
      };

      if (!canUseRunTracker) {
        setGpsStatusMessage(
          isRegisteredClient
            ? 'Run Tracker locked: Your Free User account needs Admin Free 1-Week Trial approval (or £12.99/mo / PT).'
            : 'Run Tracker locked: Request access for a Free 1-Week Trial to track and plot runs.'
        );
        onOpenAuthModal('register');
        return;
      }

      await onSaveRunLog(finalEntry, setupIncludeWorkoutDiary);
      setSelectedRouteKey(finalEntry.routeSignature);
      setSelectedRunId(finalEntry.id);
      setActiveHistoryViewMode('map');
      setSaveNotice(
        `Logged "${finalEntry.routeName}" (${(finalEntry.distanceMeters / 1000).toFixed(
          2
        )} km · ${formatDurationHms(finalEntry.durationSeconds)} · ${
          finalEntry.caloriesBurned
        } kcal · ${finalEntry.points.length} GPS pts · ${finalEntry.splits.length} splits)!`
      );
      setSetupCustomNotes('');
      setHasUserRenamedSetupRun(false);
    } finally {
      setIsSavingSetupRun(false);
    }
  };

  const handleSubmitInlineRenameRun = async (runId: string) => {
    const clean = editingRunNameDraft.trim().slice(0, 100);
    if (!clean || !onRenameRunLog) {
      setEditingRunId(null);
      return;
    }
    setIsRenamingRunId(runId);
    try {
      await onRenameRunLog(runId, clean);
      setSaveNotice(`Renamed run to "${clean}".`);
      setEditingRunId(null);
    } finally {
      setIsRenamingRunId(null);
    }
  };

  // Build Polylines & Fit Bounds for the interactive Google Map
  const mapDisplayState = useMemo(() => {
    if (cockpitMode === 'setup' && plannedStart && !plannedFinish) {
      const startCoord = {
        lat: plannedStart.lat,
        lng: plannedStart.lng,
        timestampMs: Date.now(),
      };
      return {
        mode: 'setup' as const,
        polylines: [] as PolylineSpec[],
        primaryRun: null as RunLogEntry | null,
        baselineRun: null as RunLogEntry | null,
        fitPoints: [{ lat: plannedStart.lat, lng: plannedStart.lng }],
        fitTriggerKey: `setup_open_${startCoordKey}`,
        startPoint: startCoord,
        endPoint: null as { lat: number; lng: number; timestampMs: number } | null,
      };
    }

    if (cockpitMode === 'setup' && plannedStart && plannedFinish) {
      const previewPts =
        plannedTelemetryPreview?.points && plannedTelemetryPreview.points.length >= 2
          ? plannedTelemetryPreview.points
          : [
              {
                lat: plannedStart.lat,
                lng: plannedStart.lng,
                timestampMs: Date.now() - 60000,
              },
              {
                lat: plannedFinish.lat,
                lng: plannedFinish.lng,
                timestampMs: Date.now(),
              },
            ];
      const latLngPath = previewPts.map((p) => ({ lat: p.lat, lng: p.lng }));
      return {
        mode: 'setup' as const,
        polylines: [
          {
            id: 'setup_planned_route',
            path: latLngPath,
            strokeColor: '#0284c7',
            strokeWeight: 5,
            strokeOpacity: 0.92,
            zIndex: 4,
          },
        ] as PolylineSpec[],
        primaryRun: plannedTelemetryPreview,
        baselineRun: null as RunLogEntry | null,
        fitPoints: latLngPath,
        fitTriggerKey: `setup_${startCoordKey}_${finishCoordKey}_${latLngPath.length}`,
        startPoint: previewPts[0],
        endPoint: previewPts[previewPts.length - 1],
      };
    }

    const isShowingPanelLive =
      (runStatus === 'running' || runStatus === 'paused' || runStatus === 'review') &&
      livePoints.length >= 2;

    if (activeHubLiveRun && activeHubLiveRun.status === 'tracking' && !isShowingPanelLive && activeHubLiveRun.points.length >= 1) {
      const hubPts = activeHubLiveRun.points.map((p) => ({ lat: p.lat, lng: p.lng }));
      const lines: PolylineSpec[] =
        hubPts.length >= 2
          ? [
              {
                id: `hub_live_${activeHubLiveRun.id}`,
                path: hubPts,
                strokeColor: '#059669',
                strokeWeight: 5,
                strokeOpacity: 0.95,
                zIndex: 4,
              },
            ]
          : [];
      return {
        mode: 'live' as const,
        polylines: lines,
        primaryRun: activeHubLiveRun,
        baselineRun: null as RunLogEntry | null,
        fitPoints: hubPts,
        fitTriggerKey: `hub_live_${hubPts.length}`,
        startPoint: activeHubLiveRun.points[0],
        endPoint:
          activeHubLiveRun.points.length >= 2
            ? activeHubLiveRun.points[activeHubLiveRun.points.length - 1]
            : null,
      };
    }

    if (isShowingPanelLive) {
      const lines: PolylineSpec[] = [
        {
          id: 'live_trace',
          path: livePoints.map((p) => ({ lat: p.lat, lng: p.lng })),
          strokeColor: '#059669',
          strokeWeight: 5,
          strokeOpacity: 0.95,
          zIndex: 3,
        },
      ];
      if (matchedExistingRoutePreview?.group.latestRun.points.length) {
        lines.unshift({
          id: 'matched_ghost',
          path: matchedExistingRoutePreview.group.latestRun.points.map((p) => ({
            lat: p.lat,
            lng: p.lng,
          })),
          strokeColor: '#6366f1',
          strokeWeight: 3,
          strokeOpacity: 0.65,
          zIndex: 1,
          dashed: true,
        });
      }
      return {
        mode: 'live' as const,
        polylines: lines,
        primaryRun: null as RunLogEntry | null,
        baselineRun: matchedExistingRoutePreview?.group.latestRun || null,
        fitPoints: livePoints.map((p) => ({ lat: p.lat, lng: p.lng })),
        fitTriggerKey: `live_${livePoints.length === 2 ? 'init' : Math.floor(livePoints.length / 5)}`,
        startPoint: livePoints[0],
        endPoint: livePoints[livePoints.length - 1],
      };
    }

    if (selectedComparison) {
      const lines: PolylineSpec[] = [];
      if (
        selectedComparison.previousRunOnRoute &&
        selectedComparison.previousRunOnRoute.points.length >= 2
      ) {
        lines.push({
          id: `prev_${selectedComparison.previousRunOnRoute.id}`,
          path: selectedComparison.previousRunOnRoute.points.map((p) => ({
            lat: p.lat,
            lng: p.lng,
          })),
          strokeColor: '#6366f1',
          strokeWeight: 3,
          strokeOpacity: 0.7,
          zIndex: 1,
          dashed: true,
        });
      }
      lines.push({
        id: `sel_${selectedComparison.selectedRun.id}`,
        path: selectedComparison.selectedRun.points.map((p) => ({ lat: p.lat, lng: p.lng })),
        strokeColor: '#059669',
        strokeWeight: 5,
        strokeOpacity: 0.95,
        zIndex: 3,
      });

      const pts = selectedComparison.selectedRun.points;
      return {
        mode: 'history' as const,
        polylines: lines,
        primaryRun: selectedComparison.selectedRun,
        baselineRun: selectedComparison.previousRunOnRoute,
        fitPoints: pts.map((p) => ({ lat: p.lat, lng: p.lng })),
        fitTriggerKey: `run_${selectedComparison.selectedRun.id}`,
        startPoint: pts[0] || null,
        endPoint: pts[pts.length - 1] || null,
      };
    }

    return {
      mode: 'idle' as const,
      polylines: [] as PolylineSpec[],
      primaryRun: null as RunLogEntry | null,
      baselineRun: null as RunLogEntry | null,
      fitPoints: livePoints.length > 0 ? [{ lat: livePoints[0].lat, lng: livePoints[0].lng }] : [],
      fitTriggerKey: livePoints.length > 0 ? 'gps_center' : 'default_idle',
      startPoint: livePoints[0] || null,
      endPoint: null as RunCoordinatePoint | null,
    };
  }, [
    cockpitMode,
    plannedStart,
    plannedFinish,
    plannedTelemetryPreview,
    startCoordKey,
    finishCoordKey,
    runStatus,
    livePoints,
    matchedExistingRoutePreview,
    selectedComparison,
    activeHubLiveRun,
  ]);

  // All displayed runs in chronological order for member Weekly / Monthly progression chart
  const allDisplayedRunsChronological = useMemo(
    () =>
      [...allDisplayedRuns].sort((a, b) =>
        (a.startedAtIso || a.dateIso).localeCompare(b.startedAtIso || b.dateIso)
      ),
    [allDisplayedRuns]
  );

  return (
    <div className="space-y-6">
      {/* Highlighted Live Cloud Security Video Service Banner (Visible to all current & prospective users) */}
      <LiveCloudSecurityVideoBanner
        activityType="running"
        isRegisteredClient={isRegisteredClient}
        hasTrackerAccess={canUseRunTracker}
        isLiveRecordingActive={runStatus === 'running' || Boolean(activeHubLiveRun)}
        clipsCount={liveClips.length || (selectedComparison?.selectedRun.footageClips?.length ?? 0)}
        onJumpToLiveRecorder={() => {
          setCockpitMode('live');
          cockpitContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        onOpenAuthModal={onOpenAuthModal}
      />

      {/* Registered + Approved Access Gate Banner */}
      {!canUseRunTracker && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider font-mono text-amber-900">
              <Lock className="w-3.5 h-3.5 text-amber-700" />
              <span>
                {isRegisteredClient
                  ? 'Free User · Awaiting Free 1-Week Trial Approval'
                  : 'Run Tracker Locked · Request Free 1-Week Trial'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-900">
              {isRegisteredClient
                ? 'Your Free User account needs Admin Free 1-Week Trial approval to unlock the Running GPS Tracker — or become a Paying User (£12.99/month) / Paying Client (PT) for unlimited access.'
                : 'Request access for a Free 1-Week Trial (7 days) to unlock the Run Tracker, Cycle Tracker, AI Meal Scanner, and AI Meal Planner.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuthModal('register')}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-emerald-400" />
              <span>Request Free 1-Week Trial</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAuthModal('signin')}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-xs font-bold cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      )}

      {saveNotice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{saveNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveNotice(null)}
            className="text-xs font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split Layout: Live GPS Run Cockpit / Setup Start & Finish Run + Google Map Canvas */}
      <div
        ref={cockpitContainerRef}
        className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"
      >
        {/* Left Column: Live Run Cockpit OR Setup Start & Finish Run */}
        <div className="xl:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-5 shadow-xs">
          {/* Cockpit Mode Selector Tabs */}
          <div
            role="tablist"
            aria-label="Run recorder mode"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={cockpitMode === 'setup'}
              onClick={() => {
                setCockpitMode('setup');
                setActiveHistoryViewMode('map');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                cockpitMode === 'setup'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-500" />
              <span>Setup Start &amp; Finish</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={cockpitMode === 'live'}
              onClick={() => {
                setMapPickTarget(null);
                setCockpitMode('live');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                cockpitMode === 'live'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5 text-emerald-500" />
              <span>Live GPS Recorder</span>
            </button>
          </div>

          {cockpitMode === 'setup' ? (
            <form onSubmit={handleSavePlannedSetupRun} className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 font-bold">
                    Full Telemetry Route Builder
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    Setup New Run: Start &amp; Finish Points
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-900 font-mono text-[10px] font-bold">
                  {isPlanningRoute
                    ? 'ROUTING...'
                    : plannedRouteProvider === 'google_routes'
                      ? 'GOOGLE ROUTES'
                      : 'READY'}
                </span>
              </div>

              {setupLocationError && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[11px]">
                  {setupLocationError}
                </div>
              )}

              {/* START POINT LOGGER */}
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-950 inline-flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-md bg-emerald-700 text-white font-mono text-[11px] font-bold inline-flex items-center justify-center">
                      S
                    </span>
                    <span>Start Point</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isResolvingStartLoc}
                      onClick={() => void handleCaptureEndpointGps('start')}
                      className="px-2 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <LocateFixed className="w-3 h-3" />
                      <span>{isResolvingStartLoc ? 'GPS...' : 'Current GPS'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveHistoryViewMode('map');
                        setMapPickTarget((prev) => (prev === 'start' ? null : 'start'));
                      }}
                      className={`px-2 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer border ${
                        mapPickTarget === 'start'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
                      }`}
                    >
                      <MapPin className="w-3 h-3 text-emerald-700" />
                      <span>{mapPickTarget === 'start' ? 'Click Map...' : 'Pick Map'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={startSearchQuery}
                    onChange={(e) => setStartSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSearchEndpointAddress('start');
                      }
                    }}
                    placeholder="Search start park, street, postcode or lat, lng"
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={isResolvingStartLoc}
                    onClick={() => void handleSearchEndpointAddress('start')}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Search className="w-3 h-3" />
                    <span>Set</span>
                  </button>
                </div>

                {plannedStart && (
                  <div className="text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2 bg-white/80 rounded-lg px-2.5 py-1.5 border border-emerald-200/70">
                    <span className="font-semibold text-slate-900 truncate">
                      {plannedStart.shortName}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {plannedStart.lat.toFixed(5)}, {plannedStart.lng.toFixed(5)}
                      {typeof plannedStart.accuracyMeters === 'number'
                        ? ` (±${Math.round(plannedStart.accuracyMeters)}m)`
                        : ''}
                    </span>
                  </div>
                )}
              </div>

              {/* FINISH POINT LOGGER */}
              <div className="p-3.5 rounded-xl border border-slate-300 bg-slate-50 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-md bg-slate-900 text-amber-300 font-mono text-[11px] font-bold inline-flex items-center justify-center">
                      F
                    </span>
                    <span>
                      Finish Point{' '}
                      <span className="font-normal text-[11px] text-slate-500">(Optional)</span>
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isResolvingFinishLoc}
                      onClick={() => void handleCaptureEndpointGps('finish')}
                      className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <LocateFixed className="w-3 h-3 text-emerald-400" />
                      <span>{isResolvingFinishLoc ? 'GPS...' : 'Current GPS'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveHistoryViewMode('map');
                        setMapPickTarget((prev) => (prev === 'finish' ? null : 'finish'));
                      }}
                      className={`px-2 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer border ${
                        mapPickTarget === 'finish'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
                      }`}
                    >
                      <Flag className="w-3 h-3 text-amber-600" />
                      <span>{mapPickTarget === 'finish' ? 'Click Map...' : 'Pick Map'}</span>
                    </button>
                    {plannedStart && (
                      <button
                        type="button"
                        onClick={() => {
                          setPlannedFinish({ ...plannedStart, captureMethod: 'preset' });
                          setActiveHistoryViewMode('map');
                        }}
                        className="px-2 py-1 rounded-md bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                        title="Finish at the Start coordinate to model a circular loop"
                      >
                        Loop
                      </button>
                    )}
                    {plannedFinish && (
                      <button
                        type="button"
                        onClick={() => {
                          setPlannedFinish(null);
                          setPlannedRoutePath([]);
                          setPlannedRouteDistanceM(null);
                          setFinishSearchQuery('');
                          setMapPickTarget(null);
                        }}
                        className="px-2 py-1 rounded-md bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold cursor-pointer"
                        title="Remove finish point and run freely until you press Stop Run"
                      >
                        No Finish
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={finishSearchQuery}
                    onChange={(e) => setFinishSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSearchEndpointAddress('finish');
                      }
                    }}
                    placeholder="Optional — leave blank to stop manually with Stop Run"
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={isResolvingFinishLoc}
                    onClick={() => void handleSearchEndpointAddress('finish')}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Search className="w-3 h-3" />
                    <span>Set</span>
                  </button>
                </div>

                {plannedFinish ? (
                  <div className="text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2 bg-white rounded-lg px-2.5 py-1.5 border border-slate-200">
                    <span className="font-semibold text-slate-900 truncate">
                      {plannedFinish.shortName}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {plannedFinish.lat.toFixed(5)}, {plannedFinish.lng.toFixed(5)}
                      {typeof plannedFinish.accuracyMeters === 'number'
                        ? ` (±${Math.round(plannedFinish.accuracyMeters)}m)`
                        : ''}
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                    No finish point set — start your run from the Start Point and simply press{' '}
                    <strong>Stop Run</strong> whenever you are done.
                  </div>
                )}

                {/* Quick Club Presets */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[10px] font-mono uppercase text-slate-500">Presets:</span>
                  {KNOWN_CLUB_RUN_LOCATIONS.map((loc) => (
                    <button
                      key={loc.name}
                      type="button"
                      onClick={() => {
                        const midWp = loc.waypoints[Math.floor(loc.waypoints.length / 2)];
                        setPlannedStart({
                          lat: loc.waypoints[0].lat,
                          lng: loc.waypoints[0].lng,
                          altitudeMeters: loc.waypoints[0].alt,
                          shortName: loc.name.replace(/\s+Loop$|\s+Circuit$/i, ''),
                          formattedAddress: `${loc.name}, Northamptonshire`,
                          captureMethod: 'preset',
                        });
                        setPlannedFinish({
                          lat: midWp.lat,
                          lng: midWp.lng,
                          altitudeMeters: midWp.alt,
                          shortName: `${loc.name.split(' ')[0]} Turnaround`,
                          formattedAddress: `${loc.name}, Northamptonshire`,
                          captureMethod: 'preset',
                        });
                        setActiveHistoryViewMode('map');
                      }}
                      className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 border border-slate-200 text-[10px] font-medium text-slate-700 cursor-pointer"
                    >
                      {loc.name.split(' ').slice(0, 2).join(' ')}
                    </button>
                  ))}
                </div>
              </div>

              {/* ASSUMED RUN NAME + RENAME */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="setup-run-name-input"
                    className="text-xs font-bold text-slate-800"
                  >
                    Run Name{' '}
                    <span className="font-normal text-[11px] text-emerald-700">
                      ({hasUserRenamedSetupRun ? 'Custom renamed' : 'Assumed from location'})
                    </span>
                  </label>
                  {hasUserRenamedSetupRun && (
                    <button
                      type="button"
                      onClick={() => {
                        setHasUserRenamedSetupRun(false);
                        setSetupRunNameInput(assumedRunName);
                      }}
                      className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Use Location Name</span>
                    </button>
                  )}
                </div>
                <input
                  id="setup-run-name-input"
                  type="text"
                  required
                  maxLength={100}
                  value={setupRunNameInput}
                  onChange={(e) => {
                    setHasUserRenamedSetupRun(true);
                    setSetupRunNameInput(e.target.value);
                  }}
                  placeholder={assumedRunName || 'Assumed from Start & Finish location'}
                  className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              {/* TIMING INPUTS */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                    Run Date
                  </label>
                  <input
                    type="date"
                    value={setupDateIso}
                    onChange={(e) => setSetupDateIso(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={setupStartTimeHhMm}
                    onChange={(e) => setSetupStartTimeHhMm(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={setupDurationMinutesInput}
                    onChange={(e) => setSetupDurationMinutesInput(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              {/* ALL CAPTURED TELEMETRY & DATA POINTS PREVIEW */}
              {plannedTelemetryPreview && (
                <div className="p-3.5 rounded-xl bg-slate-950 text-white space-y-2.5">
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                    <span>All Telemetry &amp; Data Points Ready</span>
                    <span>
                      {plannedTelemetryPreview.points.length} pts ·{' '}
                      {plannedTelemetryPreview.splits.length} splits
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400">Distance</div>
                      <div className="font-bold text-white">
                        {(plannedTelemetryPreview.distanceMeters / 1000).toFixed(2)} km
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Avg / Max Spd</div>
                      <div className="font-bold text-white">
                        {plannedTelemetryPreview.avgSpeedKmh.toFixed(1)} /{' '}
                        {plannedTelemetryPreview.maxSpeedKmh.toFixed(1)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Pace &amp; Elev</div>
                      <div className="font-bold text-emerald-300">
                        {formatPaceMinPerKm(plannedTelemetryPreview.avgPaceSecPerKm).replace(
                          ' /km',
                          ''
                        )}{' '}
                        · +{plannedTelemetryPreview.elevationGainM}m
                      </div>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
                    <span>
                      Est. Burn:{' '}
                      <strong className="text-amber-300">
                        {plannedTelemetryPreview.caloriesBurned} kcal
                      </strong>{' '}
                      (@{plannedTelemetryPreview.bodyweightKgUsed}kg)
                    </span>
                    <span className="truncate text-slate-400">
                      Sig: {plannedTelemetryPreview.routeSignature.slice(0, 22)}...
                    </span>
                  </div>
                  {setupWeather && (
                    <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-sky-300">
                      <span className="inline-flex items-center gap-1.5">
                        <WeatherConditionIcon
                          weather={setupWeather}
                          sizeClass="w-4 h-4"
                          fallbackColorClass="text-sky-300"
                        />
                        <span>
                          {Math.round(setupWeather.temperatureC)}°C {setupWeather.conditionText}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-2 text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <Wind className="w-3 h-3 text-sky-400" />
                          {Math.round(setupWeather.windSpeedKmh)} km/h {setupWeather.windCardinal}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Droplets className="w-3 h-3 text-sky-400" />
                          {Math.round(setupWeather.precipProbabilityPct)}% rain ·{' '}
                          {Math.round(setupWeather.humidityPct)}% RH
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Extra Notes (optional)
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={setupCustomNotes}
                  onChange={(e) => setSetupCustomNotes(e.target.value)}
                  placeholder="Surface, weather, interval goal..."
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={setupIncludeWorkoutDiary}
                  onChange={(e) => setSetupIncludeWorkoutDiary(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                <span>Also add to Daily Workout Diary</span>
              </label>

              {plannedFinish ? (
                <div className="space-y-2">
                  <button
                    id="gps-panel-save-setup-run-btn"
                    type="submit"
                    disabled={isSavingSetupRun || !plannedTelemetryPreview}
                    className="w-full py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {isSavingSetupRun
                        ? 'Saving Run & Data Points...'
                        : isRegisteredClient
                          ? 'Save & Log Planned Route'
                          : canUseRunTracker
                            ? 'Test Planned Route Free (1 Free View)'
                            : 'Only Free View Used · Sign In / Register'}
                    </span>
                  </button>
                  {plannedStart && (
                    <button
                      type="button"
                      disabled={!canUseRunTracker && activeHubLiveRun?.status !== 'tracking'}
                      onClick={() => {
                        if (!canUseRunTracker && activeHubLiveRun?.status !== 'tracking') {
                          onOpenAuthModal('register');
                          return;
                        }
                        if (activeHubLiveRun?.status === 'tracking' && onHubFinishRun) {
                          void onHubFinishRun();
                          return;
                        }
                        if (onHubStartRunFromPoint && isRegisteredClient) {
                          void onHubStartRunFromPoint(
                            {
                              lat: plannedStart.lat,
                              lng: plannedStart.lng,
                              altitudeMeters: plannedStart.altitudeMeters,
                              shortName: plannedStart.shortName,
                            },
                            setupRunNameInput.trim() || assumedRunName
                          );
                        } else {
                          setCockpitMode('live');
                          startLiveGpsWatch();
                        }
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {activeHubLiveRun?.status === 'tracking' ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current text-rose-400" />
                          <span>{isFinishingHubRun ? 'Stopping & Saving...' : 'Stop Run'}</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current text-emerald-400" />
                          <span>Start Live Run from Start Point</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {activeHubLiveRun?.status === 'tracking' && onHubFinishRun ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        id="gps-panel-stop-open-run-btn"
                        type="button"
                        disabled={isFinishingHubRun}
                        onClick={() => void onHubFinishRun()}
                        className="flex-1 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                      >
                        <Square className="w-4 h-4 fill-current" />
                        <span>{isFinishingHubRun ? 'Stopping & Saving...' : 'Stop Run'}</span>
                      </button>
                      {onHubDiscardRun && (
                        <button
                          type="button"
                          onClick={() =>
                            setPendingRunDiscardModal({
                              action: 'discard_hub',
                              sessionTitle: activeHubLiveRun?.routeName || 'Live GPS Run',
                              sessionMeta: `${((activeHubLiveRun?.distanceMeters || 0) / 1000).toFixed(2)} km · ${formatDurationHms(activeHubLiveRun?.durationSeconds || 0)}`,
                              clipsCount: activeHubLiveRun?.footageClips?.length || 0,
                            })
                          }
                          className="py-3 px-3 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          title="Discard active run and delete all captured data"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Discard</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      id="gps-panel-start-open-run-btn"
                      type="button"
                      disabled={!plannedStart || !canUseRunTracker}
                      onClick={() => {
                        if (!plannedStart) return;
                        if (!canUseRunTracker) {
                          onOpenAuthModal('register');
                          return;
                        }
                        if (onHubStartRunFromPoint && isRegisteredClient) {
                          void onHubStartRunFromPoint(
                            {
                              lat: plannedStart.lat,
                              lng: plannedStart.lng,
                              altitudeMeters: plannedStart.altitudeMeters,
                              shortName: plannedStart.shortName,
                            },
                            setupRunNameInput.trim() || assumedRunName
                          );
                        } else {
                          setCockpitMode('live');
                          startLiveGpsWatch();
                        }
                      }}
                      className="w-full py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Start Run (No Finish Point Required)</span>
                    </button>
                  )}
                </div>
              )}
            </form>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 font-semibold">
                    Live Telemetry Recorder
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    {runStatus === 'running'
                      ? runSource === 'gps_simulated'
                        ? 'Simulating GPS Run...'
                        : 'Live GPS Tracking Active'
                      : runStatus === 'paused'
                        ? 'Run Paused'
                        : runStatus === 'review'
                          ? 'Finish & Save Run to Account'
                          : 'Start a New Run'}
                  </h3>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-bold ${
                    runStatus === 'running'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : runStatus === 'review'
                        ? 'bg-amber-50 text-amber-900 border border-amber-200'
                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                  }`}
                >
                  {runStatus === 'running' && (
                    <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse mr-1.5" />
                  )}
                  {runStatus === 'running'
                    ? 'RECORDING'
                    : runStatus === 'paused'
                      ? 'PAUSED'
                      : runStatus === 'review'
                        ? 'READY TO SAVE'
                        : 'STANDBY'}
                </span>
              </div>

          {/* Real-Time Readouts */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-slate-950 text-white">
              <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                <Clock className="w-3 h-3 text-emerald-400" />
                <span>Elapsed Time</span>
              </div>
              <div className="text-xl sm:text-2xl font-mono font-bold tabular-nums mt-1">
                {formatDurationHms(elapsedSeconds)}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 text-white">
              <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                <Route className="w-3 h-3 text-emerald-400" />
                <span>Distance</span>
              </div>
              <div className="text-xl sm:text-2xl font-mono font-bold tabular-nums mt-1">
                {(liveDistanceMeters / 1000).toFixed(2)}{' '}
                <span className="text-xs font-normal text-slate-400">km</span>
              </div>
              <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                {((liveDistanceMeters / 1000) * 0.621371).toFixed(2)} mi
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 text-white col-span-2 sm:col-span-1">
              <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                <Flame className="w-3 h-3 text-amber-400" />
                <span>Calories Burned</span>
              </div>
              <div className="text-xl sm:text-2xl font-mono font-bold tabular-nums mt-1 text-amber-300">
                {liveCaloriesBurned}{' '}
                <span className="text-xs font-normal text-slate-400">kcal</span>
              </div>
              <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                @ {effectiveWeightKg}kg ACSM MET
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                <Gauge className="w-3 h-3 text-slate-700" />
                <span>Avg Speed</span>
              </div>
              <div className="text-base font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                {liveAvgSpeedKmh.toFixed(1)} km/h
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                <Activity className="w-3 h-3 text-emerald-700" />
                <span>Live Speed</span>
              </div>
              <div className="text-base font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                {liveCurrentSpeedKmh.toFixed(1)} km/h
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 col-span-2 sm:col-span-1">
              <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                <Compass className="w-3 h-3 text-indigo-700" />
                <span>Avg Pace</span>
              </div>
              <div className="text-base font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                {formatPaceMinPerKm(liveAvgPaceSecPerKm)}
              </div>
            </div>
          </div>

          {/* Live Local Weather Telemetry Strip */}
          {liveWeather && (
            <div className="px-3.5 py-2.5 rounded-xl bg-sky-50/70 border border-sky-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800">
              <div className="inline-flex items-center gap-2 font-semibold text-slate-900">
                <WeatherConditionIcon
                  weather={liveWeather}
                  sizeClass="w-5 h-5"
                  fallbackColorClass="text-sky-700"
                />
                <span className="font-mono tabular-nums">
                  {liveWeather.temperatureC.toFixed(1)}°C (Feels {liveWeather.feelsLikeC.toFixed(0)}°C)
                </span>
                <span className="text-slate-700">· {liveWeather.conditionText}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Wind className="w-3.5 h-3.5 text-sky-700" />
                  {liveWeather.windSpeedKmh.toFixed(0)} km/h {liveWeather.windCardinal}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-sky-700" />
                  {Math.round(liveWeather.humidityPct)}% RH · {Math.round(liveWeather.precipProbabilityPct)}% rain
                </span>
              </div>
            </div>
          )}

          {/* Live Geo Route Match Preview */}
          {matchedExistingRoutePreview && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-emerald-950 inline-flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-emerald-700" />
                  Matched Route: {matchedExistingRoutePreview.group.routeName}
                </span>
                <span className="font-mono font-bold text-emerald-800 tabular-nums">
                  {matchedExistingRoutePreview.projectedDeltaSavedSec >= 0
                    ? `${formatSignedTimeDelta(matchedExistingRoutePreview.projectedDeltaSavedSec)} pace`
                    : formatSignedTimeDelta(matchedExistingRoutePreview.projectedDeltaSavedSec)}
                </span>
              </div>
              <p className="text-[11px] text-emerald-900">
                GPS corridor matches {matchedExistingRoutePreview.group.runsChronological.length}{' '}
                previously logged run(s) on this route. Saving will update your route improvement
                history.
              </p>
            </div>
          )}

          {/* GPS Controls */}
          {runStatus === 'idle' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!canUseRunTracker}
                  onClick={startLiveGpsWatch}
                  className="flex-1 min-w-[180px] py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Play className="w-4 h-4" />
                  <span>Start GPS Run</span>
                </button>
                <button
                  type="button"
                  disabled={!canUseRunTracker}
                  onClick={handleRequestLocationCenter}
                  className="py-3 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  title="Locate current GPS coordinates before running"
                >
                  <LocateFixed className="w-4 h-4 text-emerald-700" />
                  <span>Locate Me</span>
                </button>
              </div>

              {/* Explicit Revocable Permission Notice */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  Location data is only requested on explicit click above and stops immediately
                  when you pause or finish. You can revoke location access anytime in your browser
                  settings.
                </span>
              </div>

              {/* Desktop / Stationary Testing Simulator */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700">
                  <span>Desktop Preview · Simulate Outdoor GPS Run</span>
                  <span className="font-mono text-slate-500">No phone movement needed</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={simCourse}
                    onChange={(e) => setSimCourse(e.target.value as 'irchester' | 'raunds')}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800"
                  >
                    <option value="irchester">Irchester Country Park Loop</option>
                    <option value="raunds">Raunds Studio Tempo Route</option>
                  </select>
                  <select
                    value={simPaceMultiplier}
                    onChange={(e) =>
                      setSimPaceMultiplier(e.target.value as 'steady' | 'fast_pb')
                    }
                    className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800"
                  >
                    <option value="fast_pb">Fast Tempo (PB Pace)</option>
                    <option value="steady">Steady Aerobic Pace</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={!canUseRunTracker}
                  onClick={handleStartSimulatedRun}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5 text-amber-400" />
                  <span>Run Simulated GPS Trace &amp; Compare Route Time</span>
                </button>
              </div>

              {canUseRunTracker && (
                <div className="pt-2 border-t border-slate-100">
                  <LiveSessionFootageRecorder
                    activityType="running"
                    userId={currentUserId}
                    routeName={draftRouteName || 'Outdoor GPS Run'}
                    liveSpeedKmh={liveAvgSpeedKmh}
                    liveDistanceMeters={liveDistanceMeters}
                    elapsedSeconds={elapsedSeconds}
                    extraTelemetryLabel={`${formatPaceMinPerKm(liveAvgPaceSecPerKm)} · ${liveCaloriesBurned} kcal`}
                    weather={liveWeather}
                    points={livePoints}
                    clips={liveClips}
                    compact={true}
                    onFocusClipOnMap={handleFocusClipOnMap}
                    onClipCaptured={(clip) =>
                      setLiveClips((prev) => normalizeSessionFootageClips([...prev, clip]))
                    }
                    onRemoveClip={(clipId) => {
                      const removed = liveClips.find((c) => c.id === clipId);
                      if (removed) void deleteFootageBlobsForClips([removed]);
                      setLiveClips((prev) => prev.filter((c) => c.id !== clipId));
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {(runStatus === 'running' || runStatus === 'paused') && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handlePauseResume}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {runStatus === 'running' ? (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>Pause Run</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>Resume</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setManualLaps((prev) => [
                      ...prev,
                      { lap: prev.length + 1, distM: liveDistanceMeters, sec: elapsedSeconds },
                    ])
                  }
                  className="py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold cursor-pointer"
                >
                  Lap ({manualLaps.length})
                </button>
                <button
                  type="button"
                  onClick={handleFinishRun}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current text-white" />
                  <span>Stop Run</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPendingRunDiscardModal({
                      action: 'discard_draft',
                      sessionTitle: draftRouteName || 'Live GPS Run Draft',
                      sessionMeta: `${(liveDistanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(elapsedSeconds)}`,
                      clipsCount: liveClips.length,
                    })
                  }
                  className="py-2.5 px-3 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  title="Discard current run and delete all captured data"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Discard</span>
                </button>
              </div>
              {manualLaps.length > 0 && (
                <div className="text-[11px] font-mono text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                  {manualLaps.map((l) => (
                    <span key={l.lap}>
                      Lap {l.lap}: {(l.distM / 1000).toFixed(2)}km @ {formatDurationHms(l.sec)}
                    </span>
                  ))}
                </div>
              )}
              <LiveTrackerEnhancementsBar
                activityType="running"
                isActiveTracking={runStatus === 'running'}
                liveDistanceMeters={liveDistanceMeters}
                liveSpeedKmh={liveAvgSpeedKmh}
                elapsedSeconds={elapsedSeconds}
                recordedClipsCount={liveClips.length}
              />
              <LiveSessionFootageRecorder
                activityType="running"
                userId={currentUserId}
                routeName={draftRouteName || 'Outdoor GPS Run'}
                liveSpeedKmh={liveAvgSpeedKmh}
                liveDistanceMeters={liveDistanceMeters}
                elapsedSeconds={elapsedSeconds}
                extraTelemetryLabel={`${formatPaceMinPerKm(liveAvgPaceSecPerKm)} · ${liveCaloriesBurned} kcal`}
                weather={liveWeather}
                points={livePoints}
                clips={liveClips}
                compact={true}
                onFocusClipOnMap={handleFocusClipOnMap}
                onClipCaptured={(clip) =>
                  setLiveClips((prev) => normalizeSessionFootageClips([...prev, clip]))
                }
                onRemoveClip={(clipId) => {
                  const removed = liveClips.find((c) => c.id === clipId);
                  if (removed) void deleteFootageBlobsForClips([removed]);
                  setLiveClips((prev) => prev.filter((c) => c.id !== clipId));
                }}
              />
            </div>
          )}

          {runStatus === 'review' && (
            <form onSubmit={handlePersistFinishedRun} className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Geographic Route Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={draftRouteName}
                  onChange={(e) => setDraftRouteName(e.target.value)}
                  placeholder="e.g., Irchester Country Park Loop"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Session Notes (optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="e.g., Strong negative split along last kilometer"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <SessionFootageGallery
                clips={liveClips}
                activityType="running"
                routeName={draftRouteName || 'Outdoor GPS Run'}
                userId={currentUserId}
                compact={true}
                routePoints={livePoints}
                sessionDistanceMeters={liveDistanceMeters}
                sessionDurationSeconds={elapsedSeconds}
                onFocusClipOnMap={handleFocusClipOnMap}
                onAttachClip={(clip) =>
                  setLiveClips((prev) => normalizeSessionFootageClips([...prev, clip]))
                }
                onRemoveClip={(clipId) => {
                  const removed = liveClips.find((c) => c.id === clipId);
                  if (removed) void deleteFootageBlobsForClips([removed]);
                  setLiveClips((prev) => prev.filter((c) => c.id !== clipId));
                }}
              />
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoLogToWorkoutDiary}
                  onChange={(e) => setAlsoLogToWorkoutDiary(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                <span>Also add to Daily Workout Diary as 5K Tempo / Track Run</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={isSavingRun}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {isSavingRun
                      ? 'Saving Run...'
                      : isRegisteredClient
                        ? 'Save Run to Account'
                        : 'Save Free Test Run to Preview (1 Only Free View)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPendingRunDiscardModal({
                      action: 'discard_draft',
                      sessionTitle: draftRouteName || 'Completed GPS Run Draft',
                      sessionMeta: `${(liveDistanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(elapsedSeconds)}`,
                      clipsCount: liveClips.length,
                    })
                  }
                  className="py-2.5 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  title="Discard unsaved run and delete all captured data"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Discard</span>
                </button>
              </div>
            </form>
          )}

          {gpsStatusMessage && (
            <div
              className={`p-3 rounded-xl text-xs border ${
                gpsPermissionState === 'denied'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              {gpsStatusMessage}
              {gpsAccuracyMeters !== null && gpsPermissionState === 'granted' && (
                <span className="ml-2 font-mono text-[11px] text-slate-500">
                  ({livePoints.length} pts)
                </span>
              )}
            </div>
          )}
            </>
          )}
        </div>

        {/* Right Column: Toggleable Run History (Route Map View vs List View) */}
        <div className="xl:col-span-7 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              {activeHistoryViewMode === 'map' ? (
                <MapPin className="w-4 h-4 text-emerald-700" />
              ) : (
                <List className="w-4 h-4 text-emerald-700" />
              )}
              <span>
                {activeHistoryViewMode === 'list'
                  ? `Previous Runs · Recorded Times (${allDisplayedRuns.length} entries)`
                  : mapDisplayState.mode === 'setup'
                    ? `Route Preview · ${setupRunNameInput || assumedRunName || 'Start → Finish'}`
                    : mapDisplayState.mode === 'live'
                      ? 'Live GPS Route & Ghost Comparison'
                      : selectedComparison
                        ? `${selectedComparison.routeGroup.routeName} · Geographical Route Map`
                        : 'GPS Route Map'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeHistoryViewMode === 'map' && (
                <div className="hidden sm:flex items-center gap-3 text-[11px] font-mono text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`w-3 h-1 rounded inline-block ${
                        mapDisplayState.mode === 'setup' ? 'bg-sky-600' : 'bg-emerald-600'
                      }`}
                    />
                    <span>
                      {mapDisplayState.mode === 'setup'
                        ? 'Planned Route'
                        : mapDisplayState.mode === 'live'
                          ? 'Current Run'
                          : 'Selected Run'}
                    </span>
                  </span>
                  {mapDisplayState.baselineRun && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-1 rounded bg-indigo-500 inline-block" />
                      <span>Previous Attempt</span>
                    </span>
                  )}
                </div>
              )}

              <div
                role="group"
                aria-label="Run history visualization toggle"
                className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/80 border border-slate-300/70"
              >
                <button
                  type="button"
                  onClick={() => setActiveHistoryViewMode('map')}
                  aria-pressed={activeHistoryViewMode === 'map'}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 transition-colors ${
                    activeHistoryViewMode === 'map'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  <Route className="w-3 h-3" />
                  <span>Route Map</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveHistoryViewMode('list')}
                  aria-pressed={activeHistoryViewMode === 'list'}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 transition-colors ${
                    activeHistoryViewMode === 'list'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  <List className="w-3 h-3" />
                  <span>Previous Runs</span>
                </button>
              </div>
            </div>
          </div>

          {activeHistoryViewMode === 'map' ? (
            <div className="p-2.5 sm:p-3 bg-slate-50/50">
              <LiveGpsRouteMap
                activityType="running"
                polylines={mapDisplayState.polylines}
                fitPoints={mapDisplayState.fitPoints}
                fitTriggerKey={mapDisplayState.fitTriggerKey}
                points={
                  mapDisplayState.mode === 'setup' && plannedTelemetryPreview
                    ? plannedTelemetryPreview.points
                    : mapDisplayState.mode === 'live'
                      ? mapDisplayState.primaryRun?.points || livePoints
                      : selectedComparison?.selectedRun.points || livePoints
                }
                distanceMeters={
                  mapDisplayState.mode === 'setup' && plannedTelemetryPreview
                    ? plannedTelemetryPreview.distanceMeters
                    : mapDisplayState.mode === 'live'
                      ? mapDisplayState.primaryRun?.distanceMeters || liveDistanceMeters || 1000
                      : selectedComparison?.selectedRun.distanceMeters || 1000
                }
                durationSeconds={
                  mapDisplayState.mode === 'setup' && plannedTelemetryPreview
                    ? plannedTelemetryPreview.durationSeconds
                    : mapDisplayState.mode === 'live'
                      ? mapDisplayState.primaryRun?.durationSeconds || Math.max(60, elapsedSeconds)
                      : selectedComparison?.selectedRun.durationSeconds || 300
                }
                sessionStartedAtIso={
                  mapDisplayState.mode === 'live'
                    ? mapDisplayState.primaryRun?.startedAtIso
                    : selectedComparison?.selectedRun.startedAtIso
                }
                footageClips={
                  mapDisplayState.mode === 'live'
                    ? mapDisplayState.primaryRun?.footageClips || liveClips
                    : selectedComparison?.selectedRun.footageClips || []
                }
                startPoint={
                  mapDisplayState.startPoint
                    ? {
                        lat: mapDisplayState.startPoint.lat,
                        lng: mapDisplayState.startPoint.lng,
                        label: 'Run Start',
                      }
                    : null
                }
                endPoint={
                  mapDisplayState.mode !== 'live' && mapDisplayState.endPoint
                    ? {
                        lat: mapDisplayState.endPoint.lat,
                        lng: mapDisplayState.endPoint.lng,
                        label: 'Run Finish',
                      }
                    : null
                }
                liveHeadPoint={
                  mapDisplayState.mode === 'live' && mapDisplayState.endPoint
                    ? {
                        lat: mapDisplayState.endPoint.lat,
                        lng: mapDisplayState.endPoint.lng,
                        label: 'Live Runner Position',
                      }
                    : null
                }
                defaultCenter={DEFAULT_STUDIO_CENTER}
                mapPickTarget={mapPickTarget === 'finish' ? 'end' : mapPickTarget}
                onMapClickLatLng={(lat, lng) => {
                  void handleMapClickSetEndpoint(lat, lng);
                }}
                focusedClipId={focusedMapClipId}
                focusClipNonce={focusMapClipNonce}
                mapsApiKey={isLoadingMapsKey ? undefined : mapsApiKey}
                heightClassName="h-[380px] sm:h-[430px]"
              />
            </div>
          ) : (
            <div className="run-log-comparison-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  Select any previous run below to inspect its{' '}
                  <strong className="text-slate-900">Route Map</strong> and compare against your{' '}
                  <strong className="text-emerald-800">Recent Previous &amp; Initial Baseline</strong>.
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveHistoryViewMode('map')}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Route className="w-3 h-3" />
                    <span>Route Map</span>
                  </button>
                </div>
              </div>

              {allDisplayedRuns.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 border border-slate-200 rounded-xl bg-slate-50">
                  No logged run history yet. Press Start Run to record your first GPS session.
                </div>
              ) : (
                <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-xl">
                  {allDisplayedRuns.map((run) => {
                    const isSelected = selectedComparison?.selectedRun.id === run.id;
                    const coordCount = Array.isArray(run.points) ? run.points.length : 0;
                    const isSeed = run.id.startsWith('seed_run_');
                    return (
                      <div
                        key={run.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (editingRunId === run.id) return;
                          setCockpitMode('live');
                          setSelectedRouteKey(run.routeSignature);
                          setSelectedRunId(run.id);
                          setActiveHistoryViewMode('map');
                        }}
                        onKeyDown={(e) => {
                          if (editingRunId === run.id) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setCockpitMode('live');
                            setSelectedRouteKey(run.routeSignature);
                            setSelectedRunId(run.id);
                            setActiveHistoryViewMode('map');
                          }
                        }}
                        className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-emerald-50/80 hover:bg-emerald-100/70'
                            : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5 flex-1">
                          {editingRunId === run.id ? (
                            <div
                              className="flex items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                maxLength={100}
                                value={editingRunNameDraft}
                                onChange={(e) => setEditingRunNameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleSubmitInlineRenameRun(run.id);
                                  } else if (e.key === 'Escape') {
                                    setEditingRunId(null);
                                  }
                                }}
                                className="flex-1 min-w-0 px-2 py-1 text-xs font-semibold border border-slate-300 rounded bg-white text-slate-900"
                                autoFocus
                              />
                              <button
                                type="button"
                                disabled={isRenamingRunId === run.id}
                                onClick={() => void handleSubmitInlineRenameRun(run.id)}
                                className="px-2 py-1 rounded bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingRunId(null)}
                                className="p-1 rounded bg-slate-200 text-slate-700 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {run.routeName}
                              </span>
                              {isSelected && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-mono font-bold">
                                  ACTIVE
                                </span>
                              )}
                              {isSeed && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-mono">
                                  SAMPLE
                                </span>
                              )}
                            </div>
                          )}
                          <div className="text-[11px] font-mono tabular-nums text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>
                              {formatDateDdMmYyyy(run.dateIso)} · {coordCount} GPS pts ·{' '}
                              {formatPaceMinPerKm(run.avgPaceSecPerKm)}
                            </span>
                            {run.weather && <WeatherEntryBadge weather={run.weather} />}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 font-mono text-xs tabular-nums shrink-0">
                          <div className="text-right mr-1">
                            <div className="font-bold text-slate-900">
                              {(run.distanceMeters / 1000).toFixed(2)} km
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {formatDurationHms(run.durationSeconds)} · {run.caloriesBurned} kcal
                            </div>
                          </div>
                          {!isSeed && onRenameRunLog && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingRunId(run.id);
                                setEditingRunNameDraft(run.routeName);
                              }}
                              className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-sans font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="Rename run"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Rename</span>
                            </button>
                          )}
                          {!isSeed && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPendingRunDiscardModal({
                                  action: 'delete_saved',
                                  runId: run.id,
                                  sessionTitle: run.routeName,
                                  sessionMeta: `${formatDateDdMmYyyy(run.dateIso)} · ${(run.distanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(run.durationSeconds)}`,
                                  clipsCount: run.footageClips?.length || 0,
                                });
                              }}
                              className="px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[10px] font-sans font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="Delete run and all associated GPS & video data"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          )}
                          <span className="px-2 py-1 rounded-md bg-slate-900 text-white text-[10px] font-sans font-bold">
                            Review on Map →
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Geographical Route Time Improvement Analytics */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 font-bold">
              Geographical Route Progression
            </span>
            <h3 className="text-lg font-bold text-slate-900">
              Time Improvements by Running Route
            </h3>
          </div>
          {geoRouteGroups.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {geoRouteGroups.map((group) => {
                const isSelected = selectedComparison?.routeGroup.routeKey === group.routeKey;
                return (
                  <button
                    key={group.routeKey}
                    type="button"
                    onClick={() => {
                      setSelectedRouteKey(group.routeKey);
                      setSelectedRunId(group.latestRun.id);
                    }}
                    className={`px-3 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                    }`}
                  >
                    <div className="font-bold">{group.routeName}</div>
                    <div
                      className={`text-[10px] font-mono tabular-nums ${
                        isSelected ? 'text-emerald-300' : 'text-slate-500'
                      }`}
                    >
                      {group.runsChronological.length} run
                      {group.runsChronological.length > 1 ? 's' : ''} ·{' '}
                      {(group.avgDistanceMeters / 1000).toFixed(2)}km
                      {group.runsChronological.length > 1 && group.totalImprovementVsFirstSec !== 0
                        ? ` · ${formatSignedTimeDelta(group.totalImprovementVsFirstSec)}`
                        : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {selectedComparison ? (
          <div className="space-y-6">
            {/* Always-On 3-Way Comparison: Current / Selected vs Recent Previous vs Initial */}
            <SessionThreeWayComparisonPanel
              key={selectedComparison.selectedRun.id}
              activityType="running"
              selectedSession={selectedComparison.selectedRun}
              routeChronologicalSessions={selectedComparison.routeGroup.runsChronological}
              allChronologicalSessions={allDisplayedRunsChronological}
              pbSession={selectedComparison.pbRunOnRoute}
              onSelectSessionId={(id) => {
                setSelectedRunId(id);
                setActiveHistoryViewMode('map');
              }}
            />

            {/* Chart + Km Splits */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <RouteProgressionOverlayChart
                variant="run"
                routeName={selectedComparison.routeGroup.routeName}
                chronologicalRouteSessions={selectedComparison.routeGroup.runsChronological}
                allMemberSessionsChronological={allDisplayedRunsChronological}
              />

              <div className="lg:col-span-5 border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="px-4 py-3 bg-slate-900 text-white text-xs font-bold flex items-center justify-between">
                  <span>Kilometre Split Improvements</span>
                  <span className="font-mono text-[11px] text-emerald-400">
                    {selectedComparison.previousRunOnRoute
                      ? `vs ${formatDateDdMmYyyy(selectedComparison.previousRunOnRoute.dateIso)}`
                      : 'Baseline Splits'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-mono uppercase text-slate-600">
                      <tr>
                        <th className="py-2 px-3">Split</th>
                        <th className="py-2 px-3">Time</th>
                        <th className="py-2 px-3">Pace</th>
                        <th className="py-2 px-3 text-right">Delta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {selectedComparison.kmSplitComparisons.map((sp) => (
                        <tr key={sp.kmIndex} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-bold text-slate-800">Km {sp.kmIndex}</td>
                          <td className="py-2 px-3 text-slate-900">
                            {formatDurationHms(sp.selectedSplitSec)}
                          </td>
                          <td className="py-2 px-3 text-slate-600">
                            {formatPaceMinPerKm(sp.selectedPaceSecPerKm)}
                          </td>
                          <td className="py-2 px-3 text-right font-bold">
                            {sp.deltaSeconds === null ? (
                              <span className="text-slate-400">—</span>
                            ) : sp.deltaSeconds < 0 ? (
                              <span className="text-emerald-700">{sp.deltaSeconds}s faster</span>
                            ) : sp.deltaSeconds > 0 ? (
                              <span className="text-amber-700">+{sp.deltaSeconds}s slower</span>
                            ) : (
                              <span className="text-slate-600">0s</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Historical Runs Table for Selected Route */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">
                  All Logged Runs on "{selectedComparison.routeGroup.routeName}"
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  Click any attempt to inspect map overlay &amp; split deltas
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900 text-white text-[11px] font-mono uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3.5">Date</th>
                      <th className="py-2.5 px-3.5">Distance</th>
                      <th className="py-2.5 px-3.5">Recorded Time</th>
                      <th className="py-2.5 px-3.5">vs Prev / Initial</th>
                      <th className="py-2.5 px-3.5">Avg Speed</th>
                      <th className="py-2.5 px-3.5">Pace</th>
                      <th className="py-2.5 px-3.5">Calories</th>
                      <th className="py-2.5 px-3.5">Weather &amp; Notes</th>
                      <th className="py-2.5 px-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedComparison.routeGroup.runsNewestFirst.map((r) => {
                      const isActive = r.id === selectedComparison.selectedRun.id;
                      const isPb = r.id === selectedComparison.pbRunOnRoute.id;
                      const isSeed = r.id.startsWith('seed_run_');
                      const chrono = selectedComparison.routeGroup.runsChronological;
                      const chronoIdx = chrono.findIndex((item) => item.id === r.id);
                      const prevRun = chronoIdx > 0 ? chrono[chronoIdx - 1] : null;
                      const initialRun = chrono[0] || null;
                      const deltaVsPrevSec = prevRun
                        ? Math.round(
                            (prevRun.avgPaceSecPerKm - r.avgPaceSecPerKm) *
                              (Math.max(100, r.distanceMeters) / 1000)
                          )
                        : null;
                      const deltaVsInitialSec =
                        initialRun && initialRun.id !== r.id
                          ? Math.round(
                              (initialRun.avgPaceSecPerKm - r.avgPaceSecPerKm) *
                                (Math.max(100, r.distanceMeters) / 1000)
                            )
                          : null;
                      return (
                        <tr
                          key={r.id}
                          onClick={() => setSelectedRunId(r.id)}
                          className={`cursor-pointer transition-colors ${
                            isActive ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2.5 px-3.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {formatDateDdMmYyyy(r.dateIso)}
                            {chronoIdx === 0 && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">
                                INITIAL
                              </span>
                            )}
                            {isPb && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                                PB
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 font-mono tabular-nums text-slate-800">
                            {(r.distanceMeters / 1000).toFixed(2)} km
                          </td>
                          <td className="py-2.5 px-3.5 font-mono font-bold tabular-nums text-slate-900">
                            {formatDurationHms(r.durationSeconds)}
                          </td>
                          <td className="py-2.5 px-3.5 font-mono text-[11px] tabular-nums whitespace-nowrap">
                            {deltaVsPrevSec === null ? (
                              <span className="text-slate-500 font-semibold">Initial Baseline</span>
                            ) : (
                              <div className="space-y-0.5">
                                <div
                                  className={
                                    deltaVsPrevSec > 0
                                      ? 'text-emerald-700 font-bold'
                                      : deltaVsPrevSec < 0
                                        ? 'text-amber-700 font-bold'
                                        : 'text-slate-600'
                                  }
                                >
                                  Prev: {formatSignedTimeDelta(deltaVsPrevSec)}
                                </div>
                                {deltaVsInitialSec !== null && (
                                  <div
                                    className={
                                      deltaVsInitialSec > 0
                                        ? 'text-emerald-800'
                                        : deltaVsInitialSec < 0
                                          ? 'text-amber-800'
                                          : 'text-slate-500'
                                    }
                                  >
                                    Init: {formatSignedTimeDelta(deltaVsInitialSec)}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 font-mono tabular-nums text-slate-800">
                            {r.avgSpeedKmh.toFixed(1)} km/h
                          </td>
                          <td className="py-2.5 px-3.5 font-mono tabular-nums text-slate-700">
                            {formatPaceMinPerKm(r.avgPaceSecPerKm)}
                          </td>
                          <td className="py-2.5 px-3.5 font-mono tabular-nums text-amber-800 font-semibold">
                            {r.caloriesBurned} kcal
                          </td>
                          <td className="py-2.5 px-3.5 text-slate-600 max-w-xs">
                            {r.weather && (
                              <div className="mb-0.5">
                                <WeatherEntryBadge weather={r.weather} />
                              </div>
                            )}
                            <div className="truncate">
                              {isSeed ? '[Sample Route] ' : ''}
                              {r.notes || (r.source === 'gps_live' ? 'Phone GPS' : 'Simulated GPS')}
                            </div>
                          </td>
                          <td
                            className="py-2.5 px-3.5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {!isSeed && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingRunDiscardModal({
                                    action: 'delete_saved',
                                    runId: r.id,
                                    sessionTitle: r.routeName,
                                    sessionMeta: `${formatDateDdMmYyyy(r.dateIso)} · ${(r.distanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(r.durationSeconds)}`,
                                    clipsCount: r.footageClips?.length || 0,
                                  })
                                }
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Delete logged run & all data"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>


            {!selectedComparison.selectedRun.id.startsWith('seed_run_') && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <SessionFootageGallery
                  clips={selectedComparison.selectedRun.footageClips || []}
                  activityType="running"
                  routeName={selectedComparison.selectedRun.routeName}
                  userId={currentUserId}
                  routePoints={selectedComparison.selectedRun.points}
                  sessionDistanceMeters={selectedComparison.selectedRun.distanceMeters}
                  sessionDurationSeconds={selectedComparison.selectedRun.durationSeconds}
                  sessionStartedAtIso={selectedComparison.selectedRun.startedAtIso}
                  onFocusClipOnMap={handleFocusClipOnMap}
                  onAttachClip={
                    onUpdateRunFootage
                      ? (clip) => {
                          const next = normalizeSessionFootageClips([
                            ...(selectedComparison.selectedRun.footageClips || []),
                            clip,
                          ]);
                          void onUpdateRunFootage(selectedComparison.selectedRun.id, next);
                        }
                      : undefined
                  }
                  onRemoveClip={
                    onUpdateRunFootage
                      ? (clipId) => {
                          const next = (selectedComparison.selectedRun.footageClips || []).filter(
                            (c) => c.id !== clipId
                          );
                          void onUpdateRunFootage(selectedComparison.selectedRun.id, next);
                        }
                      : undefined
                  }
                />
              </div>
            )}

          </div>
        ) : (
          <div className="p-8 text-center text-sm text-slate-500">
            No logged GPS runs yet. Press <strong>Start GPS Run</strong> or try the{' '}
            <strong>Simulated GPS Trace</strong> above to record your first route!
          </div>
        )}
      </div>
      <DiscardSessionConfirmModal
        isOpen={Boolean(pendingRunDiscardModal)}
        activityType="run"
        mode={pendingRunDiscardModal?.action === 'delete_saved' ? 'delete_saved' : 'discard_live'}
        sessionTitle={pendingRunDiscardModal?.sessionTitle}
        sessionMeta={pendingRunDiscardModal?.sessionMeta}
        clipsCount={pendingRunDiscardModal?.clipsCount ?? 0}
        onCancel={() => setPendingRunDiscardModal(null)}
        onConfirm={() => {
          if (!pendingRunDiscardModal) return;
          const modalState = pendingRunDiscardModal;
          setPendingRunDiscardModal(null);
          if (modalState.action === 'discard_hub') {
            onHubDiscardRun?.();
          } else if (modalState.action === 'discard_draft') {
            handleDiscardDraftRun();
          } else if (modalState.action === 'delete_saved' && modalState.runId) {
            if (editingRunId === modalState.runId) setEditingRunId(null);
            if (selectedRunId === modalState.runId) {
              setSelectedRunId('');
              setFocusedMapClipId(null);
            }
            void onDeleteRunLog(modalState.runId);
          }
        }}
      />
    </div>
  );
};
