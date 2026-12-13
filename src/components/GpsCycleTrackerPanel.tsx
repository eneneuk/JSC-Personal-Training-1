import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bike,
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
  SlidersHorizontal,
  Square,
  Trash2,
  UserPlus,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  ActivityWeatherSnapshot,
  BikeAssumptions,
  BikeCategory,
  BLUEPRINT_CONSTRAINTS,
  CycleLogEntry,
  RunCoordinatePoint,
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
  captureBrowserGpsLocation,
  computeElevationGainMeters,
  computeGeoRouteSignature,
  computeRunKmSplits,
  downsampleRoutePoints,
  formatDurationHms,
  formatPaceMinPerKm,
  formatSignedTimeDelta,
  haversineDistanceMeters,
  RunLocationInfo,
} from '../utils/runTracking';
import {
  buildPlannedPointToPointCycleEntry,
  buildSeedDemoCycleLogs,
  calculateCyclingPowerAndCalories,
  compareCycleAgainstRoute,
  fetchBikeAssumptions,
  formatBikeMakeAndModel,
  groupCyclesByBikeProfile,
  groupCyclesByGeoRoute,
  inferLocalBikeAssumptions,
  KNOWN_CLUB_CYCLE_LOCATIONS,
  normalizeBikeAssumptions,
  parseBikeMakeAndModel,
  POPULAR_BIKE_PRESETS,
  readSavedDefaultBike,
  shouldAcceptCycleGpsSample,
  suggestCycleNameFromLocations,
  writeSavedDefaultBike,
} from '../utils/cycleTracking';

const DEFAULT_CYCLE_STUDIO_CENTER = { lat: 52.4582, lng: -0.521 };

interface PolylineSpec {
  id: string;
  path: Array<{ lat: number; lng: number }>;
  strokeColor: string;
  strokeWeight: number;
  strokeOpacity: number;
  zIndex: number;
  dashed?: boolean;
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

export interface GpsCycleTrackerPanelProps {
  currentUserId: string | null;
  currentUserName: string;
  isRegisteredClient: boolean;
  hasTrackerAccess?: boolean;
  bodyweightKg?: number | null;
  cycleLogs: CycleLogEntry[];
  includeSeedDemoRides?: boolean;
  onSaveCycleLog: (entry: CycleLogEntry) => Promise<void> | void;
  onRenameCycleLog?: (
    cycleId: string,
    nextRouteName: string,
    nextNotes?: string
  ) => Promise<void> | void;
  onDeleteCycleLog: (cycleId: string) => Promise<void> | void;
  onUpdateCycleFootage?: (cycleId: string, clips: SessionFootageClip[]) => Promise<void> | void;
  onOpenAuthModal: (mode: 'signin' | 'register') => void;
  activeHubLiveCycle?: CycleLogEntry | null;
  cycleHistoryViewMode?: 'map' | 'list';
  onChangeCycleHistoryViewMode?: (mode: 'map' | 'list') => void;
  setupCycleTriggerTick?: number;
  selectedBikeMake?: string;
  selectedBikeModel?: string;
  onBikeProfileUpdated?: (make: string, model: string, assumptions: BikeAssumptions) => void;
  onHubStartCycleFromPoint?: (
    startPt: { lat: number; lng: number; altitudeMeters?: number; shortName?: string },
    routeName?: string,
    bikeInput?: string
  ) => Promise<void> | void;
  onHubFinishCycle?: () => Promise<void> | void;
  onHubDiscardCycle?: () => void;
  isFinishingHubCycle?: boolean;
  externalFreeTrialActive?: boolean;
  onActivateFreeTrial?: () => void;
  onCompleteFreeTrial?: () => void;
}

const BIKE_CATEGORY_LABELS: Array<{ id: BikeCategory; label: string }> = [
  { id: 'road_aero', label: 'Aero / Race Road' },
  { id: 'road_endurance', label: 'Endurance Road' },
  { id: 'gravel', label: 'Gravel / All-Road' },
  { id: 'mtb', label: 'Mountain Bike (MTB)' },
  { id: 'hybrid_commuter', label: 'Hybrid / Commuter' },
  { id: 'folding_city', label: 'Folding City Bike' },
  { id: 'ebike', label: 'Electric Assist (E-Bike)' },
  { id: 'tt_triathlon', label: 'TT / Triathlon' },
];

export const GpsCycleTrackerPanel: React.FC<GpsCycleTrackerPanelProps> = ({
  currentUserId,
  currentUserName,
  isRegisteredClient,
  hasTrackerAccess = isRegisteredClient,
  bodyweightKg,
  cycleLogs,
  includeSeedDemoRides = true,
  onSaveCycleLog,
  onRenameCycleLog,
  onDeleteCycleLog,
  onUpdateCycleFootage,
  onOpenAuthModal,
  activeHubLiveCycle = null,
  cycleHistoryViewMode: controlledHistoryViewMode,
  onChangeCycleHistoryViewMode,
  setupCycleTriggerTick = 0,
  selectedBikeMake,
  selectedBikeModel,
  onBikeProfileUpdated,
  onHubStartCycleFromPoint,
  onHubFinishCycle,
  onHubDiscardCycle,
  isFinishingHubCycle = false,
}) => {
  const [visitorTrialState, setVisitorTrialState] = useState<VisitorFreeTrialState>(() =>
    readVisitorFreeTrialState()
  );
  useEffect(() => subscribeVisitorFreeTrials(setVisitorTrialState), []);
  const [hasCompletedFreeCycleTest, setHasCompletedFreeCycleTest] = useState<boolean>(false);
  const [freePreviewRides, setFreePreviewRides] = useState<CycleLogEntry[]>([]);

  useEffect(() => {
    if (hasTrackerAccess) {
      setHasCompletedFreeCycleTest(false);
    }
  }, [hasTrackerAccess]);

  const canUseCycleTracker = Boolean(hasTrackerAccess);
  const [internalHistoryViewMode, setInternalHistoryViewMode] = useState<'map' | 'list'>('map');
  const activeHistoryViewMode = controlledHistoryViewMode ?? internalHistoryViewMode;
  const setActiveHistoryViewMode = (mode: 'map' | 'list') => {
    setInternalHistoryViewMode(mode);
    onChangeCycleHistoryViewMode?.(mode);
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

  const effectiveWeightKg = Math.max(35, Math.min(250, Math.round(Number(bodyweightKg) || 76)));

  // Bike Make, Model & Mechanical Assumptions State
  const initialBikeProfile = useMemo(() => readSavedDefaultBike(), []);
  const [bikeMake, setBikeMake] = useState<string>(
    selectedBikeMake?.trim() || initialBikeProfile.make
  );
  const [bikeModel, setBikeModel] = useState<string>(
    selectedBikeModel?.trim() || initialBikeProfile.model
  );
  const [bikeMakeAndModelInput, setBikeMakeAndModelInput] = useState<string>(() =>
    formatBikeMakeAndModel(
      selectedBikeMake?.trim() || initialBikeProfile.make,
      selectedBikeModel?.trim() || initialBikeProfile.model
    )
  );
  const [bikeAssumptions, setBikeAssumptions] = useState<BikeAssumptions>(() =>
    selectedBikeMake || selectedBikeModel
      ? inferLocalBikeAssumptions(
          selectedBikeMake?.trim() || initialBikeProfile.make,
          selectedBikeModel?.trim() || initialBikeProfile.model
        )
      : initialBikeProfile.assumptions
  );
  const [isInferringBike, setIsInferringBike] = useState<boolean>(false);
  const [isEditingAssumptions, setIsEditingAssumptions] = useState<boolean>(false);

  useEffect(() => {
    const extMake = (selectedBikeMake || '').trim();
    const extModel = (selectedBikeModel || '').trim();
    if (!extMake && !extModel) return;
    if (extMake === bikeMake && extModel === bikeModel) return;
    const nextMake = extMake || bikeMake;
    const nextModel = extModel || bikeModel;
    setBikeMake(nextMake);
    setBikeModel(nextModel);
    setBikeMakeAndModelInput(formatBikeMakeAndModel(nextMake, nextModel));
    setBikeAssumptions(inferLocalBikeAssumptions(nextMake, nextModel));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBikeMake, selectedBikeModel]);

  const persistBikeProfile = (nextMake: string, nextModel: string, nextAssumptions: BikeAssumptions) => {
    writeSavedDefaultBike({ make: nextMake, model: nextModel, assumptions: nextAssumptions });
    onBikeProfileUpdated?.(nextMake, nextModel, nextAssumptions);
  };

  const handleBikeMakeAndModelDraftChange = (rawCombined: string) => {
    setBikeMakeAndModelInput(rawCombined);
    const parsed = parseBikeMakeAndModel(rawCombined, bikeMake || 'Trek', bikeModel || 'Domane SL 6');
    setBikeMake(parsed.make);
    setBikeModel(parsed.model);
    const localAssumptions = inferLocalBikeAssumptions(parsed.make, parsed.model);
    setBikeAssumptions(localAssumptions);
    persistBikeProfile(parsed.make, parsed.model, localAssumptions);
  };

  const handleAnalyzeBikeSpecs = async (
    overrideMake?: string,
    overrideModel?: string,
    overrideCombined?: string
  ) => {
    const parsedFromCombined =
      typeof overrideCombined === 'string'
        ? parseBikeMakeAndModel(overrideCombined, bikeMake, bikeModel)
        : overrideMake === undefined && overrideModel === undefined
          ? parseBikeMakeAndModel(bikeMakeAndModelInput, bikeMake, bikeModel)
          : null;

    const cleanMake =
      (overrideMake ?? parsedFromCombined?.make ?? bikeMake)
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX) || 'Trek';
    const cleanModel =
      (overrideModel ?? parsedFromCombined?.model ?? bikeModel)
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MODEL_MAX) || 'Domane SL 6';
    const combinedLabel = formatBikeMakeAndModel(cleanMake, cleanModel);

    setBikeMake(cleanMake);
    setBikeModel(cleanModel);
    setBikeMakeAndModelInput(combinedLabel);
    // Instant local baseline immediately so UI updates responsively
    const localFirst = inferLocalBikeAssumptions(cleanMake, cleanModel);
    setBikeAssumptions(localFirst);
    persistBikeProfile(cleanMake, cleanModel, localFirst);
    setIsInferringBike(true);
    try {
      const resolved = await fetchBikeAssumptions(cleanMake, cleanModel, effectiveWeightKg);
      setBikeAssumptions(resolved);
      persistBikeProfile(cleanMake, cleanModel, resolved);
    } finally {
      setIsInferringBike(false);
    }
  };

  const handleOverrideAssumptionField = (patch: Partial<BikeAssumptions>) => {
    const updated = normalizeBikeAssumptions(
      {
        ...bikeAssumptions,
        ...patch,
        inferredBy: 'user_custom',
      },
      bikeMake,
      bikeModel
    );
    setBikeAssumptions(updated);
    persistBikeProfile(bikeMake, bikeModel, updated);
  };

  // Live GPS cycling tracking state
  const [rideStatus, setRideStatus] = useState<'idle' | 'riding' | 'paused' | 'review'>('idle');
  const [rideSource, setRideSource] = useState<RunLogSource>('gps_live');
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
  const [isSavingRide, setIsSavingRide] = useState<boolean>(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [liveWeather, setLiveWeather] = useState<ActivityWeatherSnapshot | null>(null);
  const [setupWeather, setSetupWeather] = useState<ActivityWeatherSnapshot | null>(null);
  const [liveClips, setLiveClips] = useState<SessionFootageClip[]>([]);

  // Cockpit mode: Live GPS Recorder vs Setup New Ride (Start Point & Finish Point)
  const [cockpitMode, setCockpitMode] = useState<'live' | 'setup'>('live');
  const cockpitContainerRef = useRef<HTMLDivElement | null>(null);

  // Setup New Ride (Start Point + Finish Point + Location-Assumed Name + Rename + Bike Physics)
  const [plannedStart, setPlannedStart] = useState<PlannedEndpointState | null>({
    lat: KNOWN_CLUB_CYCLE_LOCATIONS[0].waypoints[0].lat,
    lng: KNOWN_CLUB_CYCLE_LOCATIONS[0].waypoints[0].lng,
    altitudeMeters: KNOWN_CLUB_CYCLE_LOCATIONS[0].waypoints[0].alt,
    shortName: 'Oundle Barn',
    formattedAddress: 'Oundle, Northamptonshire, UK',
    captureMethod: 'preset',
  });
  const [plannedFinish, setPlannedFinish] = useState<PlannedEndpointState | null>({
    lat: KNOWN_CLUB_CYCLE_LOCATIONS[0].waypoints[3].lat,
    lng: KNOWN_CLUB_CYCLE_LOCATIONS[0].waypoints[3].lng,
    altitudeMeters: KNOWN_CLUB_CYCLE_LOCATIONS[0].waypoints[3].alt,
    shortName: 'Lyveden New Bield',
    formattedAddress: 'Lyveden New Bield, Oundle, UK',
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
  const [assumedRideName, setAssumedRideName] = useState<string>('Oundle Barn → Lyveden New Bield');
  const [setupRideNameInput, setSetupRideNameInput] = useState<string>(
    'Oundle Barn → Lyveden New Bield'
  );
  const [hasUserRenamedSetupRide, setHasUserRenamedSetupRide] = useState<boolean>(false);
  const [setupDateIso, setSetupDateIso] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [setupStartTimeHhMm, setSetupStartTimeHhMm] = useState<string>('08:00');
  const [setupDurationMinutesInput, setSetupDurationMinutesInput] = useState<string>('28');
  const [setupCustomNotes, setSetupCustomNotes] = useState<string>('');
  const [isPlanningRoute, setIsPlanningRoute] = useState<boolean>(false);
  const [isSavingSetupRide, setIsSavingSetupRide] = useState<boolean>(false);

  // Post-save inline ride rename & delete confirmation state
  const [editingRideId, setEditingRideId] = useState<string | null>(null);
  const [editingRideNameDraft, setEditingRideNameDraft] = useState<string>('');
  const [isRenamingRideId, setIsRenamingRideId] = useState<string | null>(null);
  const [pendingCycleDiscardModal, setPendingCycleDiscardModal] = useState<{
    action: 'discard_hub' | 'discard_draft' | 'delete_saved';
    rideId?: string;
    sessionTitle?: string;
    sessionMeta?: string;
    clipsCount?: number;
  } | null>(null);

  useEffect(() => {
    if (setupCycleTriggerTick > 0) {
      setCockpitMode('setup');
      setActiveHistoryViewMode('map');
      window.setTimeout(() => {
        cockpitContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setupCycleTriggerTick]);

  // Simulator controls for stationary desktop preview
  const [simCourse, setSimCourse] = useState<'oundle' | 'brampton'>('oundle');
  const [simEffortLevel, setSimEffortLevel] = useState<'steady' | 'fast_tempo'>('fast_tempo');

  const watchIdRef = useRef<number | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const rideStartIsoRef = useRef<string>('');
  const latestPointsRef = useRef<RunCoordinatePoint[]>([]);
  const simStepIndexRef = useRef<number>(0);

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

  useEffect(() => {
    if (rideStatus !== 'riding') return;
    const tid = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(tid);
  }, [rideStatus]);

  const userRealRides = useMemo(() => {
    if (!currentUserId) return cycleLogs;
    return cycleLogs.filter((r) => !r.userId || r.userId === currentUserId);
  }, [cycleLogs, currentUserId]);

  const seedDemoRides = useMemo(() => {
    if (!includeSeedDemoRides || userRealRides.length >= 2) return [];
    return buildSeedDemoCycleLogs(
      currentUserId || 'seed_cyclist',
      currentUserName || 'Club Cyclist',
      effectiveWeightKg
    );
  }, [includeSeedDemoRides, userRealRides.length, currentUserId, currentUserName, effectiveWeightKg]);

  const allDisplayedRides = useMemo(() => {
    const byId: Record<string, CycleLogEntry> = {};
    for (const s of seedDemoRides) byId[s.id] = s;
    for (const r of userRealRides) byId[r.id] = r;
    for (const p of freePreviewRides) byId[p.id] = p;
    return Object.values(byId).sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso));
  }, [seedDemoRides, userRealRides, freePreviewRides]);

  const geoRouteGroups = useMemo(() => groupCyclesByGeoRoute(allDisplayedRides), [allDisplayedRides]);
  const savedBikeSuggestions = useMemo(() => {
    const fromHistory = groupCyclesByBikeProfile(allDisplayedRides).map((b) => ({
      make: b.bikeMake,
      model: b.bikeModel,
      label: b.bikeName,
    }));
    const seen = new Set(fromHistory.map((item) => item.label.toLowerCase()));
    const merged = [...fromHistory];
    for (const preset of POPULAR_BIKE_PRESETS) {
      const full = `${preset.make} ${preset.model}`;
      if (!seen.has(full.toLowerCase())) {
        seen.add(full.toLowerCase());
        merged.push({ make: preset.make, model: preset.model, label: full });
      }
    }
    return merged;
  }, [allDisplayedRides]);

  const [selectedRouteKey, setSelectedRouteKey] = useState<string>('');
  const [selectedRideId, setSelectedRideId] = useState<string>('');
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
    const hasSelectedInGroup = validGroup.ridesNewestFirst.some((r) => r.id === selectedRideId);
    if (!hasSelectedInGroup) {
      setSelectedRideId(validGroup.latestRide.id);
    }
  }, [geoRouteGroups, selectedRouteKey, selectedRideId]);

  const selectedComparison = useMemo(
    () => (selectedRideId ? compareCycleAgainstRoute(selectedRideId, allDisplayedRides) : null),
    [selectedRideId, allDisplayedRides]
  );

  const liveAvgSpeedKmh = useMemo(() => {
    if (elapsedSeconds <= 0 || liveDistanceMeters <= 0) return 0;
    return Number((liveDistanceMeters / 1000 / (elapsedSeconds / 3600)).toFixed(2));
  }, [liveDistanceMeters, elapsedSeconds]);

  const liveElevationGainM = useMemo(() => computeElevationGainMeters(livePoints), [livePoints]);

  const livePowerAndCalories = useMemo(
    () =>
      calculateCyclingPowerAndCalories({
        distanceMeters: liveDistanceMeters,
        durationSeconds: elapsedSeconds,
        bodyweightKg: effectiveWeightKg,
        elevationGainM: liveElevationGainM,
        bikeAssumptions,
        windSpeedKmh: liveWeather?.windSpeedKmh,
      }),
    [
      liveDistanceMeters,
      elapsedSeconds,
      effectiveWeightKg,
      liveElevationGainM,
      bikeAssumptions,
      liveWeather?.windSpeedKmh,
    ]
  );

  const appendAcceptedCoordinate = (pt: RunCoordinatePoint) => {
    const prevList = latestPointsRef.current;
    const prevPt = prevList.length > 0 ? prevList[prevList.length - 1] : null;
    const check = shouldAcceptCycleGpsSample(prevPt, pt);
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
        if (rideStatus === 'idle') {
          latestPointsRef.current = [pt];
          setLivePoints([pt]);
        }
        setGpsStatusMessage(
          `GPS lock acquired (±${Math.round(pos.coords.accuracy)}m). Ready to ride your ${bikeMake} ${bikeModel}.`
        );
      },
      (err) => {
        setGpsPermissionState('denied');
        setGpsStatusMessage(
          `Location access declined (${err.message}). Allow location permissions in browser settings or use the Desktop Cycling Simulator.`
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  };

  const startLiveGpsWatch = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsPermissionState('unavailable');
      setGpsStatusMessage(
        'Phone/browser GPS is not supported here. Try the Desktop Cycling GPS Simulator below.'
      );
      return;
    }

    const resolvedBike = parseBikeMakeAndModel(bikeMakeAndModelInput, bikeMake, bikeModel);
    setBikeMake(resolvedBike.make);
    setBikeModel(resolvedBike.model);
    setBikeMakeAndModelInput(resolvedBike.combined);
    void handleAnalyzeBikeSpecs(resolvedBike.make, resolvedBike.model);

    stopAllSensors();
    setRideSource('gps_live');
    setRideStatus('riding');
    setSaveNotice(null);
    if (!rideStartIsoRef.current) {
      rideStartIsoRef.current = new Date().toISOString();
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

    void fetchActivityWeather(DEFAULT_CYCLE_STUDIO_CENTER.lat, DEFAULT_CYCLE_STUDIO_CENTER.lng).then(
      (w) => setLiveWeather(w)
    );

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsPermissionState('granted');
        setGpsAccuracyMeters(Math.round(pos.coords.accuracy));
        setGpsStatusMessage(
          `Live cycling GPS active (±${Math.round(pos.coords.accuracy)}m) · ${bikeMake} ${bikeModel}`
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
          speedMps:
            typeof pos.coords.speed === 'number' && pos.coords.speed >= 0
              ? Math.min(45, pos.coords.speed)
              : undefined,
          timestampMs: Date.now(),
        });
      },
      (err) => {
        setGpsPermissionState('denied');
        setGpsStatusMessage(
          `GPS signal error: ${err.message}. Check location permissions or switch to Desktop Cycling Simulator.`
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1500,
        timeout: 12000,
      }
    );
  };

  const handleStartSimulatedRide = () => {
    const resolvedBike = parseBikeMakeAndModel(bikeMakeAndModelInput, bikeMake, bikeModel);
    const syncedAssumptions = inferLocalBikeAssumptions(resolvedBike.make, resolvedBike.model);
    setBikeMake(resolvedBike.make);
    setBikeModel(resolvedBike.model);
    setBikeMakeAndModelInput(resolvedBike.combined);
    setBikeAssumptions(syncedAssumptions);
    persistBikeProfile(resolvedBike.make, resolvedBike.model, syncedAssumptions);

    stopAllSensors();
    const course =
      simCourse === 'oundle' ? KNOWN_CLUB_CYCLE_LOCATIONS[0] : KNOWN_CLUB_CYCLE_LOCATIONS[1];
    const waypoints = course.waypoints;
    const totalSimTicks = 28;
    // Calibrate simulated pace to typical bike category cruise speed adjusted by effort
    const baseExpectedKmh =
      (syncedAssumptions.expectedCruiseSpeedKmhMin + syncedAssumptions.expectedCruiseSpeedKmhMax) / 2;
    const targetSpeedKmh =
      simEffortLevel === 'fast_tempo' ? Math.max(22, baseExpectedKmh + 3.5) : Math.max(16, baseExpectedKmh - 2);
    // Roughly ~12 km route => ~1400-2000s simulated duration across 28 ticks
    const totalApproxDistM = 12200;
    const simTotalSec = Math.round(totalApproxDistM / (targetSpeedKmh / 3.6));
    const baseMsPerTick = Math.round((simTotalSec / totalSimTicks) * 1000);

    setRideSource('gps_simulated');
    setRideStatus('riding');
    setSaveNotice(null);
    rideStartIsoRef.current = new Date().toISOString();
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
    setGpsStatusMessage(`Desktop Cycling Simulator streaming along ${course.name}...`);

    simTimerRef.current = window.setInterval(() => {
      const nextStep = simStepIndexRef.current + 1;
      if (nextStep >= totalSimTicks) {
        stopAllSensors();
        setRideStatus('review');
        setDraftRouteName(course.name);
        setGpsStatusMessage(
          'Simulated cycling route complete — review power, calories & weather before saving!'
        );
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
      const dtSec = Math.max(1, baseMsPerTick / 1000);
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
        speedMps: Math.min(45, segM / dtSec),
        timestampMs: simTimestamp,
      };
      const updated = [...latestPointsRef.current, nextPt];
      latestPointsRef.current = updated;
      setLivePoints(updated);
    }, 350);
  };

  const handlePauseResume = () => {
    if (rideStatus === 'riding') {
      stopAllSensors();
      setRideStatus('paused');
      setGpsStatusMessage('Ride paused — resume whenever ready or click Stop Ride.');
    } else if (rideStatus === 'paused') {
      if (rideSource === 'gps_live') {
        startLiveGpsWatch();
      } else {
        setRideStatus('riding');
      }
    }
  };

  const handleFinishRide = () => {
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
                lat: plannedStart?.lat ?? DEFAULT_CYCLE_STUDIO_CENTER.lat,
                lng: plannedStart?.lng ?? DEFAULT_CYCLE_STUDIO_CENTER.lng,
                altitudeMeters: plannedStart?.altitudeMeters,
                timestampMs: Date.now() - Math.max(1, elapsedSeconds) * 1000,
              },
              {
                lat: plannedStart?.lat ?? DEFAULT_CYCLE_STUDIO_CENTER.lat,
                lng: plannedStart?.lng ?? DEFAULT_CYCLE_STUDIO_CENTER.lng,
                altitudeMeters: plannedStart?.altitudeMeters,
                timestampMs: Date.now(),
              },
            ];
    if (livePoints.length < 2) {
      latestPointsRef.current = basePoints;
      setLivePoints(basePoints);
    }

    const previewCourseName =
      simCourse === 'oundle'
        ? KNOWN_CLUB_CYCLE_LOCATIONS[0].name
        : KNOWN_CLUB_CYCLE_LOCATIONS[1].name;

    const previewSig = computeGeoRouteSignature(basePoints);
    const matchedGroup = geoRouteGroups.find((g) => g.routeKey === previewSig);
    setDraftRouteName(
      matchedGroup?.routeName ||
        (rideSource === 'gps_simulated'
          ? previewCourseName
          : `Outdoor Cycle · ${formatDateDdMmYyyy(new Date().toISOString().slice(0, 10))}`)
    );
    setRideStatus('review');
  };

  const handleDiscardDraftRide = () => {
    const clipsToDelete = liveClips;
    stopAllSensors();
    rideStartIsoRef.current = '';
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
    setPendingCycleDiscardModal(null);
    setRideStatus('idle');
    setGpsStatusMessage('Ride session discarded and unsaved GPS/video data deleted.');
    if (clipsToDelete.length > 0) {
      void deleteFootageBlobsForClips(clipsToDelete);
    }
  };

  const handlePersistFinishedRide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUseCycleTracker) {
      onOpenAuthModal('register');
      return;
    }
    if (livePoints.length < 2) return;

    setIsSavingRide(true);
    try {
      const rawCompactPoints = downsampleRoutePoints(livePoints, 90).map((pt) => ({
        ...pt,
        ...(typeof pt.speedMps === 'number'
          ? { speedMps: Math.max(0, Math.min(45, Number(pt.speedMps.toFixed(2)))) }
          : {}),
      }));
      const enrichedTerrain = await enrichPointsWithDemElevations(rawCompactPoints);
      const compactPoints = enrichedTerrain.points;
      const safeDuration = Math.max(1, Math.round(elapsedSeconds));
      const safeDist = Math.max(1, Math.min(400000, Math.round(liveDistanceMeters)));
      const avgSpeedKmh = Number(
        Math.min(90, safeDist / 1000 / Math.max(0.00028, safeDuration / 3600)).toFixed(2)
      );
      const maxSpeedKmh = Math.min(
        130,
        Math.max(avgSpeedKmh, Number(liveMaxSpeedKmh.toFixed(2)))
      );
      const avgPaceSecPerKm =
        safeDist >= 15 ? Math.min(7200, Math.round((safeDuration / safeDist) * 1000)) : 0;
      const elevationGainM =
        enrichedTerrain.elevationGainM > 0
          ? enrichedTerrain.elevationGainM
          : computeElevationGainMeters(compactPoints);
      const splits =
        enrichedTerrain.splits.length > 0 ? enrichedTerrain.splits : computeRunKmSplits(livePoints);
      const nowIso = new Date().toISOString();
      const newId = `cyc_${(currentUserId || 'usr').slice(0, 8)}_${Date.now()}`;
      const lastCoord = compactPoints[compactPoints.length - 1];
      const finalWeather =
        liveWeather || (await fetchActivityWeather(lastCoord.lat, lastCoord.lng));
      const parsedBike = parseBikeMakeAndModel(bikeMakeAndModelInput, bikeMake, bikeModel);
      const cleanMake =
        parsedBike.make.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX) || 'Trek';
      const cleanModel =
        parsedBike.model.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MODEL_MAX) || 'Domane SL 6';
      const cleanCombined = formatBikeMakeAndModel(cleanMake, cleanModel);
      const cleanAssumptions = normalizeBikeAssumptions(bikeAssumptions, cleanMake, cleanModel);
      persistBikeProfile(cleanMake, cleanModel, cleanAssumptions);
      const perf = calculateCyclingPowerAndCalories({
        distanceMeters: safeDist,
        durationSeconds: safeDuration,
        bodyweightKg: effectiveWeightKg,
        elevationGainM,
        bikeAssumptions: cleanAssumptions,
        windSpeedKmh: finalWeather?.windSpeedKmh,
      });

      const newEntry: CycleLogEntry = {
        id: newId,
        activityType: 'cycling',
        userId: currentUserId || 'collett_member',
        userName: currentUserName || 'Club Cyclist',
        dateIso: nowIso.slice(0, 10),
        startedAtIso: rideStartIsoRef.current || nowIso,
        endedAtIso: nowIso,
        routeName: draftRouteName.trim() || 'Logged Outdoor Ride',
        routeSignature: computeGeoRouteSignature(compactPoints),
        startLat: compactPoints[0].lat,
        startLng: compactPoints[0].lng,
        endLat: lastCoord.lat,
        endLng: lastCoord.lng,
        distanceMeters: safeDist,
        durationSeconds: safeDuration,
        avgSpeedKmh,
        maxSpeedKmh,
        avgPaceSecPerKm,
        caloriesBurned: perf.caloriesBurned,
        estimatedPowerWatts: perf.estimatedPowerWatts,
        bodyweightKgUsed: effectiveWeightKg,
        elevationGainM,
        points: compactPoints,
        splits,
        source: rideSource,
        bikeMake: cleanMake,
        bikeModel: cleanModel,
        bikeMakeAndModel: cleanCombined,
        bikeAssumptions: cleanAssumptions,
        weather: finalWeather,
        ...(liveClips.length > 0 ? { footageClips: normalizeSessionFootageClips(liveClips) } : {}),
        notes:
          draftNotes.trim() ||
          `${cleanCombined} (${cleanAssumptions.categoryLabel}) · ${perf.estimatedPowerWatts}W`,
      };

      if (!canUseCycleTracker) {
        setGpsStatusMessage(
          isRegisteredClient
            ? 'Cycle Tracker locked: Your Free User account needs Admin Free 1-Week Trial approval (or £12.99/mo / PT).'
            : 'Cycle Tracker locked: Request access for a Free 1-Week Trial to save and track rides.'
        );
        onOpenAuthModal('register');
        return;
      }

      await onSaveCycleLog(newEntry);
      setSelectedRouteKey(newEntry.routeSignature);
      setSelectedRideId(newEntry.id);
      setSaveNotice(
        `Saved ride "${newEntry.routeName}" on ${cleanMake} ${cleanModel} (${(
          safeDist / 1000
        ).toFixed(2)} km · ${formatDurationHms(safeDuration)} · ${perf.estimatedPowerWatts}W · ${
          perf.caloriesBurned
        } kcal)!`
      );
      handleDiscardDraftRide();
    } finally {
      setIsSavingRide(false);
    }
  };

  // Setup Start & Finish Ride: BICYCLE travel mode routing & reverse geocode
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
      const openFallbackName = suggestCycleNameFromLocations({
        startLat: plannedStart.lat,
        startLng: plannedStart.lng,
        startLabel: plannedStart.shortName,
      });
      setAssumedRideName(openFallbackName);
      if (!hasUserRenamedSetupRide) {
        setSetupRideNameInput(openFallbackName);
      }

      fetch('/api/runs/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: plannedStart.lat,
          lng: plannedStart.lng,
          activityType: 'cycling',
        }),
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
            suggestCycleNameFromLocations({
              startLat: plannedStart.lat,
              startLng: plannedStart.lng,
              startLabel: startLocInfo?.shortName || plannedStart.shortName,
            });
          setAssumedRideName(suggested);
          if (!hasUserRenamedSetupRide) {
            setSetupRideNameInput(suggested);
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
              travelMode: 'BICYCLE',
              activityType: 'cycling',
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
              activityType: 'cycling',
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
          suggestCycleNameFromLocations({
            startLat: plannedStart.lat,
            startLng: plannedStart.lng,
            endLat: plannedFinish.lat,
            endLng: plannedFinish.lng,
            startLabel: startLocInfo?.shortName || plannedStart.shortName,
            finishLabel: finishLocInfo?.shortName || plannedFinish.shortName,
            distanceMeters:
              typeof routeResp?.distanceMeters === 'number' ? routeResp.distanceMeters : undefined,
          });
        setAssumedRideName(suggested);
        if (!hasUserRenamedSetupRide) {
          setSetupRideNameInput(suggested);
        }
      } catch {
        if (!active) return;
        const fallbackName = suggestCycleNameFromLocations({
          startLat: plannedStart.lat,
          startLng: plannedStart.lng,
          endLat: plannedFinish.lat,
          endLng: plannedFinish.lng,
          startLabel: plannedStart.shortName,
          finishLabel: plannedFinish.shortName,
        });
        setAssumedRideName(fallbackName);
        if (!hasUserRenamedSetupRide) {
          setSetupRideNameInput(fallbackName);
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

  // Real-time & Planned Weather Fetches
  useEffect(() => {
    const targetLat = plannedStart?.lat ?? DEFAULT_CYCLE_STUDIO_CENTER.lat;
    const targetLng = plannedStart?.lng ?? DEFAULT_CYCLE_STUDIO_CENTER.lng;
    const targetIso = `${setupDateIso || new Date().toISOString().slice(0, 10)}T${
      setupStartTimeHhMm || '08:00'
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
    const anchor = livePoints[livePoints.length - 1] || DEFAULT_CYCLE_STUDIO_CENTER;
    let active = true;
    void fetchActivityWeather(anchor.lat, anchor.lng).then((w) => {
      if (active) setLiveWeather(w);
    });
    if (rideStatus !== 'riding') {
      return () => {
        active = false;
      };
    }
    const intervalId = window.setInterval(() => {
      const pt =
        latestPointsRef.current[latestPointsRef.current.length - 1] || DEFAULT_CYCLE_STUDIO_CENTER;
      void fetchActivityWeather(pt.lat, pt.lng).then((w) => {
        if (active) setLiveWeather(w);
      });
    }, 300000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rideStatus, livePoints.length === 1]);

  const plannedTelemetryPreview = useMemo(() => {
    if (!plannedStart || !plannedFinish) return null;
    const [hhStr, mmStr] = (setupStartTimeHhMm || '08:00').split(':');
    const hh = Math.max(0, Math.min(23, Number(hhStr) || 8));
    const mm = Math.max(0, Math.min(59, Number(mmStr) || 0));
    const parsedStart = new Date(
      `${setupDateIso || new Date().toISOString().slice(0, 10)}T${String(hh).padStart(
        2,
        '0'
      )}:${String(mm).padStart(2, '0')}:00`
    ).getTime();
    const startTimestampMs = Number.isFinite(parsedStart) ? parsedStart : Date.now() - 1800000;
    const durationMin = Math.max(1, Math.min(600, Number(setupDurationMinutesInput) || 28));
    const endTimestampMs = startTimestampMs + Math.round(durationMin * 60 * 1000);

    return buildPlannedPointToPointCycleEntry({
      userId: currentUserId || 'collett_member',
      userName: currentUserName || 'Club Cyclist',
      startPoint: {
        lat: plannedStart.lat,
        lng: plannedStart.lng,
        altitudeMeters: plannedStart.altitudeMeters,
        label: plannedStart.shortName,
      },
      finishPoint: {
        lat: plannedFinish.lat,
        lng: plannedFinish.lng,
        altitudeMeters: plannedFinish.altitudeMeters,
        label: plannedFinish.shortName,
      },
      routePath: plannedRoutePath.length >= 2 ? plannedRoutePath : undefined,
      distanceMetersOverride: plannedRouteDistanceM,
      startTimestampMs,
      endTimestampMs,
      bodyweightKg: effectiveWeightKg,
      bikeMake,
      bikeModel,
      bikeAssumptions,
      weather: setupWeather || undefined,
      customRideName: setupRideNameInput.trim() || assumedRideName,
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
    bikeMake,
    bikeModel,
    bikeAssumptions,
    setupWeather,
    setupRideNameInput,
    assumedRideName,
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
          body: JSON.stringify({ lat: gpsPt.lat, lng: gpsPt.lng, activityType: 'cycling' }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { startLocation?: RunLocationInfo };
          if (data.startLocation?.shortName) {
            labelShort = data.startLocation.shortName;
            labelFull = data.startLocation.formattedAddress || labelShort;
          }
        }
      } catch {
        // fallback to coordinates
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

      if (target === 'start') setPlannedStart(nextEndpoint);
      else setPlannedFinish(nextEndpoint);
      setActiveHistoryViewMode('map');
    } catch (err) {
      setSetupLocationError(
        err instanceof Error
          ? `${target === 'start' ? 'Start' : 'Finish'} GPS failed: ${err.message}. Drop a pin on the map or search an address.`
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
      setSetupLocationError('Type a town, lane, postcode, or "lat, lng" to search.');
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
      if (target === 'start') setPlannedStart(endpoint);
      else setPlannedFinish(endpoint);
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
        body: JSON.stringify({ lat, lng, activityType: 'cycling' }),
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

  const handleSavePlannedSetupRide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUseCycleTracker) {
      onOpenAuthModal('register');
      return;
    }
    if (!plannedTelemetryPreview) return;

    setIsSavingSetupRide(true);
    try {
      const resolvedWeather =
        setupWeather ||
        (await fetchActivityWeather(
          plannedTelemetryPreview.startLat,
          plannedTelemetryPreview.startLng,
          plannedTelemetryPreview.startedAtIso
        ));
      const parsedBike = parseBikeMakeAndModel(bikeMakeAndModelInput, bikeMake, bikeModel);
      const resolvedBikeAssumptions = normalizeBikeAssumptions(
        bikeAssumptions,
        parsedBike.make,
        parsedBike.model
      );
      persistBikeProfile(parsedBike.make, parsedBike.model, resolvedBikeAssumptions);
      const finalEntry: CycleLogEntry = {
        ...plannedTelemetryPreview,
        bikeMake: parsedBike.make,
        bikeModel: parsedBike.model,
        bikeMakeAndModel: parsedBike.combined,
        bikeAssumptions: resolvedBikeAssumptions,
        routeName:
          (setupRideNameInput.trim() || assumedRideName || plannedTelemetryPreview.routeName).slice(
            0,
            100
          ),
        weather: resolvedWeather,
      };

      if (!canUseCycleTracker) {
        setGpsStatusMessage(
          isRegisteredClient
            ? 'Cycle Tracker locked: Your Free User account needs Admin Free 1-Week Trial approval (or £12.99/mo / PT).'
            : 'Cycle Tracker locked: Request access for a Free 1-Week Trial to track and plot rides.'
        );
        onOpenAuthModal('register');
        return;
      }

      await onSaveCycleLog(finalEntry);
      setSelectedRouteKey(finalEntry.routeSignature);
      setSelectedRideId(finalEntry.id);
      setActiveHistoryViewMode('map');
      setSaveNotice(
        `Logged "${finalEntry.routeName}" (${finalEntry.bikeMake} ${finalEntry.bikeModel} · ${(
          finalEntry.distanceMeters / 1000
        ).toFixed(2)} km · ${finalEntry.estimatedPowerWatts}W · ${finalEntry.caloriesBurned} kcal)!`
      );
      setSetupCustomNotes('');
      setHasUserRenamedSetupRide(false);
    } finally {
      setIsSavingSetupRide(false);
    }
  };

  const handleSubmitInlineRenameRide = async (cycleId: string) => {
    const clean = editingRideNameDraft.trim().slice(0, 100);
    if (!clean || !onRenameCycleLog) {
      setEditingRideId(null);
      return;
    }
    setIsRenamingRideId(cycleId);
    try {
      await onRenameCycleLog(cycleId, clean);
      setSaveNotice(`Renamed ride to "${clean}".`);
      setEditingRideId(null);
    } finally {
      setIsRenamingRideId(null);
    }
  };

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
        primaryRide: null as CycleLogEntry | null,
        baselineRide: null as CycleLogEntry | null,
        fitPoints: [{ lat: plannedStart.lat, lng: plannedStart.lng }],
        fitTriggerKey: `setup_open_cyc_${startCoordKey}`,
        startPoint: startCoord,
        endPoint: null as { lat: number; lng: number; timestampMs: number } | null,
      };
    }

    if (cockpitMode === 'setup' && plannedStart && plannedFinish) {
      const previewPts =
        plannedTelemetryPreview?.points && plannedTelemetryPreview.points.length >= 2
          ? plannedTelemetryPreview.points
          : [
              { lat: plannedStart.lat, lng: plannedStart.lng, timestampMs: Date.now() - 60000 },
              { lat: plannedFinish.lat, lng: plannedFinish.lng, timestampMs: Date.now() },
            ];
      const latLngPath = previewPts.map((p) => ({ lat: p.lat, lng: p.lng }));
      return {
        mode: 'setup' as const,
        polylines: [
          {
            id: 'setup_planned_cycle',
            path: latLngPath,
            strokeColor: '#0284c7',
            strokeWeight: 5,
            strokeOpacity: 0.94,
            zIndex: 4,
          },
        ] as PolylineSpec[],
        primaryRide: plannedTelemetryPreview,
        baselineRide: null as CycleLogEntry | null,
        fitPoints: latLngPath,
        fitTriggerKey: `setup_cyc_${startCoordKey}_${finishCoordKey}_${latLngPath.length}`,
        startPoint: previewPts[0],
        endPoint: previewPts[previewPts.length - 1],
      };
    }

    const isShowingPanelLive =
      (rideStatus === 'riding' || rideStatus === 'paused' || rideStatus === 'review') &&
      livePoints.length >= 2;

    if (
      activeHubLiveCycle &&
      activeHubLiveCycle.status === 'tracking' &&
      !isShowingPanelLive &&
      activeHubLiveCycle.points.length >= 1
    ) {
      const hubPts = activeHubLiveCycle.points.map((p) => ({ lat: p.lat, lng: p.lng }));
      return {
        mode: 'live' as const,
        polylines:
          hubPts.length >= 2
            ? [
                {
                  id: `hub_live_cyc_${activeHubLiveCycle.id}`,
                  path: hubPts,
                  strokeColor: '#0284c7',
                  strokeWeight: 5,
                  strokeOpacity: 0.95,
                  zIndex: 4,
                },
              ]
            : [],
        primaryRide: activeHubLiveCycle,
        baselineRide: null as CycleLogEntry | null,
        fitPoints: hubPts,
        fitTriggerKey: `hub_live_cyc_${hubPts.length}`,
        startPoint: activeHubLiveCycle.points[0],
        endPoint:
          activeHubLiveCycle.points.length >= 2
            ? activeHubLiveCycle.points[activeHubLiveCycle.points.length - 1]
            : null,
      };
    }

    if (isShowingPanelLive) {
      return {
        mode: 'live' as const,
        polylines: [
          {
            id: 'live_cycle_trace',
            path: livePoints.map((p) => ({ lat: p.lat, lng: p.lng })),
            strokeColor: '#0284c7',
            strokeWeight: 5,
            strokeOpacity: 0.95,
            zIndex: 3,
          },
        ],
        primaryRide: null as CycleLogEntry | null,
        baselineRide: null as CycleLogEntry | null,
        fitPoints: livePoints.map((p) => ({ lat: p.lat, lng: p.lng })),
        fitTriggerKey: `live_cyc_${livePoints.length === 2 ? 'init' : Math.floor(livePoints.length / 5)}`,
        startPoint: livePoints[0],
        endPoint: livePoints[livePoints.length - 1],
      };
    }

    if (selectedComparison) {
      const lines: PolylineSpec[] = [];
      if (
        selectedComparison.previousRideOnRoute &&
        selectedComparison.previousRideOnRoute.points.length >= 2
      ) {
        lines.push({
          id: `prev_cyc_${selectedComparison.previousRideOnRoute.id}`,
          path: selectedComparison.previousRideOnRoute.points.map((p) => ({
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
        id: `sel_cyc_${selectedComparison.selectedRide.id}`,
        path: selectedComparison.selectedRide.points.map((p) => ({ lat: p.lat, lng: p.lng })),
        strokeColor: '#0284c7',
        strokeWeight: 5,
        strokeOpacity: 0.95,
        zIndex: 3,
      });

      const pts = selectedComparison.selectedRide.points;
      return {
        mode: 'history' as const,
        polylines: lines,
        primaryRide: selectedComparison.selectedRide,
        baselineRide: selectedComparison.previousRideOnRoute,
        fitPoints: pts.map((p) => ({ lat: p.lat, lng: p.lng })),
        fitTriggerKey: `cyc_${selectedComparison.selectedRide.id}`,
        startPoint: pts[0] || null,
        endPoint: pts[pts.length - 1] || null,
      };
    }

    return {
      mode: 'idle' as const,
      polylines: [] as PolylineSpec[],
      primaryRide: null as CycleLogEntry | null,
      baselineRide: null as CycleLogEntry | null,
      fitPoints: livePoints.length > 0 ? [{ lat: livePoints[0].lat, lng: livePoints[0].lng }] : [],
      fitTriggerKey: livePoints.length > 0 ? 'gps_center_cyc' : 'default_idle_cyc',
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
    rideStatus,
    livePoints,
    selectedComparison,
    activeHubLiveCycle,
  ]);

  const allDisplayedRidesChronological = useMemo(
    () =>
      [...allDisplayedRides].sort((a, b) =>
        (a.startedAtIso || a.dateIso).localeCompare(b.startedAtIso || b.dateIso)
      ),
    [allDisplayedRides]
  );

  return (
    <div id="gps-cycle-tracker-panel" className="space-y-6">
      {/* Highlighted Live Cloud Security Video Service Banner (Visible to all current & prospective users) */}
      <LiveCloudSecurityVideoBanner
        activityType="cycling"
        isRegisteredClient={isRegisteredClient}
        hasTrackerAccess={canUseCycleTracker}
        isLiveRecordingActive={rideStatus === 'riding' || Boolean(activeHubLiveCycle)}
        clipsCount={liveClips.length || (selectedComparison?.selectedRide.footageClips?.length ?? 0)}
        onJumpToLiveRecorder={() => {
          setCockpitMode('live');
          cockpitContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        onOpenAuthModal={onOpenAuthModal}
      />

      {/* Bike Make & Model Profiler + Intelligent Assumptions Panel */}
      <div className="rounded-2xl border-2 border-sky-200 bg-white p-5 space-y-4 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-sky-700 font-bold">
              <Bike className="w-3.5 h-3.5" />
              <span>Your Bike Setup &amp; Physics Assumptions</span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              What Bike Are You Riding? ({bikeMake} {bikeModel})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-md bg-sky-50 border border-sky-200 text-sky-900 font-mono text-[11px] font-bold">
              {bikeAssumptions.categoryLabel}
            </span>
            <span className="px-2 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-mono text-[10px] font-semibold">
              {bikeAssumptions.inferredBy === 'gemini_ai'
                ? 'AI Bike Profile'
                : bikeAssumptions.inferredBy === 'user_custom'
                  ? 'Custom Override'
                  : 'Catalog Assumptions'}
            </span>
            <button
              type="button"
              onClick={() => setIsEditingAssumptions((v) => !v)}
              className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{isEditingAssumptions ? 'Hide Fine-Tune' : 'Fine-Tune Specs'}</span>
            </button>
          </div>
        </div>

        {/* Bike Make and Model Input Row + Presets */}
        <datalist id="cycle-bike-make-model-suggestions">
          {savedBikeSuggestions.map((b) => (
            <option key={b.label} value={b.label} />
          ))}
        </datalist>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-6">
            <label
              htmlFor="cycle-bike-make-model-input"
              className="block text-xs font-bold text-slate-800 mb-1"
            >
              Bike Make and Model
            </label>
            <input
              id="cycle-bike-make-model-input"
              type="text"
              list="cycle-bike-make-model-suggestions"
              maxLength={140}
              value={bikeMakeAndModelInput}
              onChange={(e) => handleBikeMakeAndModelDraftChange(e.target.value)}
              onBlur={() => {
                if (bikeMakeAndModelInput.trim()) {
                  void handleAnalyzeBikeSpecs(undefined, undefined, bikeMakeAndModelInput);
                }
              }}
              placeholder="e.g., Specialized Tarmac SL7, Trek Domane SL 6, Canyon Grizl CF SL"
              className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
            />
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-500">
              <span>Make: {bikeMake}</span>
              <span>·</span>
              <span>Model: {bikeModel}</span>
            </div>
          </div>
          <div className="lg:col-span-3">
            <button
              type="button"
              disabled={isInferringBike}
              onClick={() => void handleAnalyzeBikeSpecs(undefined, undefined, bikeMakeAndModelInput)}
              className="w-full py-2 px-3 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap mb-4"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>{isInferringBike ? 'Inferring Specs...' : 'Apply Bike Specs'}</span>
            </button>
          </div>
          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Quick Bike Presets
            </label>
            <select
              value=""
              onChange={(e) => {
                const idx = Number(e.target.value);
                if (!Number.isFinite(idx) || !POPULAR_BIKE_PRESETS[idx]) return;
                const preset = POPULAR_BIKE_PRESETS[idx];
                void handleAnalyzeBikeSpecs(preset.make, preset.model);
              }}
              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50 text-slate-900 font-medium mb-4"
            >
              <option value="">Choose a bike preset...</option>
              {POPULAR_BIKE_PRESETS.map((p, idx) => (
                <option key={`${p.make}-${p.model}`} value={idx}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Assumed Mechanical Telemetry Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[10px] font-mono uppercase text-slate-500">Est. Bike Mass</div>
            <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
              {bikeAssumptions.estimatedBikeWeightKg.toFixed(1)} kg
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[10px] font-mono uppercase text-slate-500">Tyres / Crr</div>
            <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
              {bikeAssumptions.tireWidthMm}mm · {bikeAssumptions.rollingResistanceCrr.toFixed(4)}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[10px] font-mono uppercase text-slate-500">Aero Drag (CdA)</div>
            <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
              {bikeAssumptions.dragAreaCdaM2.toFixed(3)} m²
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[10px] font-mono uppercase text-slate-500">Cruise Band</div>
            <div className="text-sm font-mono font-bold text-sky-900 tabular-nums mt-0.5">
              {bikeAssumptions.expectedCruiseSpeedKmhMin}–{bikeAssumptions.expectedCruiseSpeedKmhMax}{' '}
              km/h
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[10px] font-mono uppercase text-slate-500">Burn Factor</div>
            <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
              ×{bikeAssumptions.calorieMultiplierFactor.toFixed(2)} MET
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[10px] font-mono uppercase text-slate-500">Motor Assist</div>
            <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
              {bikeAssumptions.ebikeAssistReductionPct > 0
                ? `${bikeAssumptions.ebikeAssistReductionPct}% E-Assist`
                : '0% (Human Only)'}
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-600 bg-sky-50/60 border border-sky-100 rounded-xl px-3.5 py-2.5">
          <strong className="text-sky-950">Assumption Basis:</strong>{' '}
          {bikeAssumptions.assumptionRationale}
        </p>

        {isEditingAssumptions && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase text-slate-600 mb-1">
                Category
              </label>
              <select
                value={bikeAssumptions.bikeCategory}
                onChange={(e) => {
                  const cat = e.target.value as BikeCategory;
                  const next = inferLocalBikeAssumptions(bikeMake, bikeModel, cat);
                  setBikeAssumptions({ ...next, inferredBy: 'user_custom' });
                  persistBikeProfile(bikeMake, bikeModel, { ...next, inferredBy: 'user_custom' });
                }}
                className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
              >
                {BIKE_CATEGORY_LABELS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-slate-600 mb-1">
                Bike Weight (kg)
              </label>
              <input
                type="number"
                step="0.2"
                min={4}
                max={40}
                value={bikeAssumptions.estimatedBikeWeightKg}
                onChange={(e) =>
                  handleOverrideAssumptionField({ estimatedBikeWeightKg: Number(e.target.value) })
                }
                className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-slate-600 mb-1">
                Tyre Width (mm)
              </label>
              <input
                type="number"
                min={20}
                max={120}
                value={bikeAssumptions.tireWidthMm}
                onChange={(e) =>
                  handleOverrideAssumptionField({ tireWidthMm: Number(e.target.value) })
                }
                className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-slate-600 mb-1">
                Drag CdA (m²)
              </label>
              <input
                type="number"
                step="0.01"
                min={0.18}
                max={0.85}
                value={bikeAssumptions.dragAreaCdaM2}
                onChange={(e) =>
                  handleOverrideAssumptionField({ dragAreaCdaM2: Number(e.target.value) })
                }
                className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-slate-600 mb-1">
                Calorie Factor
              </label>
              <input
                type="number"
                step="0.05"
                min={0.2}
                max={1.8}
                value={bikeAssumptions.calorieMultiplierFactor}
                onChange={(e) =>
                  handleOverrideAssumptionField({ calorieMultiplierFactor: Number(e.target.value) })
                }
                className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-slate-600 mb-1">
                E-Assist (%)
              </label>
              <input
                type="number"
                min={0}
                max={90}
                value={bikeAssumptions.ebikeAssistReductionPct}
                onChange={(e) =>
                  handleOverrideAssumptionField({
                    ebikeAssistReductionPct: Number(e.target.value),
                  })
                }
                className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-mono"
              />
            </div>
          </div>
        )}
      </div>

      {/* Registered + Approved Access Gate Banner */}
      {!canUseCycleTracker && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider font-mono text-amber-900">
              <Lock className="w-3.5 h-3.5 text-amber-700" />
              <span>
                {isRegisteredClient
                  ? 'Free User · Awaiting Free 1-Week Trial Approval'
                  : 'Cycle Tracker Locked · Request Free 1-Week Trial'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-900">
              {isRegisteredClient
                ? 'Your Free User account needs Admin Free 1-Week Trial approval to unlock the Cycling GPS Tracker — or become a Paying User (£12.99/month) / Paying Client (PT) for unlimited access.'
                : 'Request access for a Free 1-Week Trial (7 days) to unlock the Cycle Tracker, Run Tracker, AI Meal Scanner, and AI Meal Planner.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuthModal('register')}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-sky-400" />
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
        <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 flex items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-sky-700 shrink-0" />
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

      {/* Main Split Layout: Live Ride Cockpit / Setup Start & Finish Ride + Google Map Canvas */}
      <div
        ref={cockpitContainerRef}
        className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"
      >
        {/* Left 5 Columns: Live Recorder OR Setup Start & Finish */}
        <div className="xl:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-5 shadow-xs">
          <div
            role="tablist"
            aria-label="Cycle recorder mode"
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
              <MapPin className="w-3.5 h-3.5 text-sky-400" />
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
              <LocateFixed className="w-3.5 h-3.5 text-sky-400" />
              <span>Live GPS Recorder</span>
            </button>
          </div>

          {cockpitMode === 'setup' ? (
            <form onSubmit={handleSavePlannedSetupRide} className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-sky-700 font-bold">
                    Bicycle Telemetry Route Builder
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    Setup New Ride: Start &amp; Finish Points
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-900 font-mono text-[10px] font-bold">
                  {isPlanningRoute
                    ? 'ROUTING...'
                    : plannedRouteProvider === 'google_routes'
                      ? 'BIKE ROUTES'
                      : 'READY'}
                </span>
              </div>

              {setupLocationError && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[11px]">
                  {setupLocationError}
                </div>
              )}

              {/* START POINT LOGGER */}
              <div className="p-3.5 rounded-xl border border-sky-200 bg-sky-50/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-sky-950 inline-flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-md bg-sky-700 text-white font-mono text-[11px] font-bold inline-flex items-center justify-center">
                      S
                    </span>
                    <span>Start Point</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isResolvingStartLoc}
                      onClick={() => void handleCaptureEndpointGps('start')}
                      className="px-2 py-1 rounded-md bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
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
                      <MapPin className="w-3 h-3 text-sky-700" />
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
                    placeholder="Search start town, lane, postcode or lat, lng"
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
                  <div className="text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2 bg-white/80 rounded-lg px-2.5 py-1.5 border border-sky-200/70">
                    <span className="font-semibold text-slate-900 truncate">
                      {plannedStart.shortName}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {plannedStart.lat.toFixed(5)}, {plannedStart.lng.toFixed(5)}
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
                      <LocateFixed className="w-3 h-3 text-sky-400" />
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
                        title="Remove finish point and ride freely until you press Stop Ride"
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
                    placeholder="Optional — leave blank to stop manually with Stop Ride"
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
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] text-sky-900 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5">
                    No finish point set — start your ride from the Start Point and simply press{' '}
                    <strong>Stop Ride</strong> whenever you are done.
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[10px] font-mono uppercase text-slate-500">Presets:</span>
                  {KNOWN_CLUB_CYCLE_LOCATIONS.map((loc) => (
                    <button
                      key={loc.name}
                      type="button"
                      onClick={() => {
                        const midWp = loc.waypoints[Math.floor(loc.waypoints.length / 2)];
                        setPlannedStart({
                          lat: loc.waypoints[0].lat,
                          lng: loc.waypoints[0].lng,
                          altitudeMeters: loc.waypoints[0].alt,
                          shortName: loc.name.replace(/\s+Loop$|\s+Circuit$|\s+Trail$/i, ''),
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

              {/* BIKE MAKE AND MODEL FOR THIS PLANNED SESSION */}
              <div className="p-3 rounded-xl border border-sky-200 bg-sky-50/50 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="setup-ride-bike-make-model-input"
                    className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5"
                  >
                    <Bike className="w-3.5 h-3.5 text-sky-700" />
                    <span>Bike Make and Model</span>
                  </label>
                  <span className="text-[10px] font-mono font-bold text-sky-800">
                    {bikeAssumptions.categoryLabel}
                  </span>
                </div>
                <input
                  id="setup-ride-bike-make-model-input"
                  type="text"
                  required
                  list="cycle-bike-make-model-suggestions"
                  maxLength={140}
                  value={bikeMakeAndModelInput}
                  onChange={(e) => handleBikeMakeAndModelDraftChange(e.target.value)}
                  onBlur={() => {
                    if (bikeMakeAndModelInput.trim()) {
                      void handleAnalyzeBikeSpecs(undefined, undefined, bikeMakeAndModelInput);
                    }
                  }}
                  placeholder="e.g., Specialized Tarmac SL7, Trek Domane SL 6"
                  className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
                />
              </div>

              {/* ASSUMED RIDE NAME + RENAME */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="setup-cycle-name-input"
                    className="text-xs font-bold text-slate-800"
                  >
                    Ride Name{' '}
                    <span className="font-normal text-[11px] text-sky-700">
                      ({hasUserRenamedSetupRide ? 'Custom renamed' : 'Assumed from location'})
                    </span>
                  </label>
                  {hasUserRenamedSetupRide && (
                    <button
                      type="button"
                      onClick={() => {
                        setHasUserRenamedSetupRide(false);
                        setSetupRideNameInput(assumedRideName);
                      }}
                      className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Use Location Name</span>
                    </button>
                  )}
                </div>
                <input
                  id="setup-cycle-name-input"
                  type="text"
                  required
                  maxLength={100}
                  value={setupRideNameInput}
                  onChange={(e) => {
                    setHasUserRenamedSetupRide(true);
                    setSetupRideNameInput(e.target.value);
                  }}
                  placeholder={assumedRideName || 'Assumed from Start & Finish location'}
                  className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
                />
              </div>

              {/* TIMING INPUTS */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                    Ride Date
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

              {/* TELEMETRY & WEATHER PREVIEW */}
              {plannedTelemetryPreview && (
                <div className="p-3.5 rounded-xl bg-slate-950 text-white space-y-2.5">
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-sky-400">
                    <span>
                      {bikeMake} {bikeModel} Telemetry Ready
                    </span>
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
                      <div className="text-[10px] text-slate-400">Est. Power &amp; Elev</div>
                      <div className="font-bold text-sky-300">
                        {plannedTelemetryPreview.estimatedPowerWatts}W · +
                        {plannedTelemetryPreview.elevationGainM}m
                      </div>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
                    <span>
                      Est. Burn:{' '}
                      <strong className="text-amber-300">
                        {plannedTelemetryPreview.caloriesBurned} kcal
                      </strong>{' '}
                      (@{plannedTelemetryPreview.bodyweightKgUsed}kg rider +{' '}
                      {bikeAssumptions.estimatedBikeWeightKg}kg bike)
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
                          {Math.round(setupWeather.precipProbabilityPct)}% rain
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
                  placeholder="Surface, wind feel, cadence target..."
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>

              {plannedFinish ? (
                <div className="space-y-2">
                  <button
                    id="gps-panel-save-setup-cycle-btn"
                    type="submit"
                    disabled={isSavingSetupRide || !plannedTelemetryPreview}
                    className="w-full py-3 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {isSavingSetupRide
                        ? 'Saving Ride & Bike Telemetry...'
                        : isRegisteredClient
                          ? 'Save & Log Planned Route'
                          : canUseCycleTracker
                            ? 'Test Planned Ride Free (1 Free View)'
                            : 'Only Free View Used · Sign In / Register'}
                    </span>
                  </button>
                  {plannedStart && (
                    <button
                      type="button"
                      disabled={!canUseCycleTracker && activeHubLiveCycle?.status !== 'tracking'}
                      onClick={() => {
                        if (!canUseCycleTracker && activeHubLiveCycle?.status !== 'tracking') {
                          onOpenAuthModal('register');
                          return;
                        }
                        if (activeHubLiveCycle?.status === 'tracking' && onHubFinishCycle) {
                          void onHubFinishCycle();
                          return;
                        }
                        if (onHubStartCycleFromPoint && isRegisteredClient) {
                          void onHubStartCycleFromPoint(
                            {
                              lat: plannedStart.lat,
                              lng: plannedStart.lng,
                              altitudeMeters: plannedStart.altitudeMeters,
                              shortName: plannedStart.shortName,
                            },
                            setupRideNameInput.trim() || assumedRideName,
                            bikeMakeAndModelInput
                          );
                        } else {
                          setCockpitMode('live');
                          startLiveGpsWatch();
                        }
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {activeHubLiveCycle?.status === 'tracking' ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current text-rose-400" />
                          <span>{isFinishingHubCycle ? 'Stopping & Saving...' : 'Stop Ride'}</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current text-sky-400" />
                          <span>Start Live Ride from Start Point</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {activeHubLiveCycle?.status === 'tracking' && onHubFinishCycle ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        id="gps-panel-stop-open-cycle-btn"
                        type="button"
                        disabled={isFinishingHubCycle}
                        onClick={() => void onHubFinishCycle()}
                        className="flex-1 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                      >
                        <Square className="w-4 h-4 fill-current" />
                        <span>{isFinishingHubCycle ? 'Stopping & Saving...' : 'Stop Ride'}</span>
                      </button>
                      {onHubDiscardCycle && (
                        <button
                          type="button"
                          onClick={() =>
                            setPendingCycleDiscardModal({
                              action: 'discard_hub',
                              sessionTitle: activeHubLiveCycle?.routeName || 'Live GPS Ride',
                              sessionMeta: `${((activeHubLiveCycle?.distanceMeters || 0) / 1000).toFixed(2)} km · ${formatDurationHms(activeHubLiveCycle?.durationSeconds || 0)}`,
                              clipsCount: activeHubLiveCycle?.footageClips?.length || 0,
                            })
                          }
                          className="py-3 px-3 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          title="Discard active ride and delete all captured data"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Discard</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      id="gps-panel-start-open-cycle-btn"
                      type="button"
                      disabled={!plannedStart || !canUseCycleTracker}
                      onClick={() => {
                        if (!plannedStart) return;
                        if (!canUseCycleTracker) {
                          onOpenAuthModal('register');
                          return;
                        }
                        if (onHubStartCycleFromPoint && isRegisteredClient) {
                          void onHubStartCycleFromPoint(
                            {
                              lat: plannedStart.lat,
                              lng: plannedStart.lng,
                              altitudeMeters: plannedStart.altitudeMeters,
                              shortName: plannedStart.shortName,
                            },
                            setupRideNameInput.trim() || assumedRideName,
                            bikeMakeAndModelInput
                          );
                        } else {
                          setCockpitMode('live');
                          startLiveGpsWatch();
                        }
                      }}
                      className="w-full py-3 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Start Ride (No Finish Point Required)</span>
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
                    Live Cycling Telemetry
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    {rideStatus === 'riding'
                      ? rideSource === 'gps_simulated'
                        ? 'Simulating GPS Ride...'
                        : 'Live Cycling GPS Active'
                      : rideStatus === 'paused'
                        ? 'Ride Paused'
                        : rideStatus === 'review'
                          ? 'Finish & Save Ride to Account'
                          : 'Start a New Bike Ride'}
                  </h3>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-bold ${
                    rideStatus === 'riding'
                      ? 'bg-sky-50 text-sky-800 border border-sky-200'
                      : rideStatus === 'review'
                        ? 'bg-amber-50 text-amber-900 border border-amber-200'
                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                  }`}
                >
                  {rideStatus === 'riding' && (
                    <span className="inline-block w-2 h-2 rounded-full bg-sky-500 animate-pulse mr-1.5" />
                  )}
                  {rideStatus === 'riding'
                    ? 'RIDING'
                    : rideStatus === 'paused'
                      ? 'PAUSED'
                      : rideStatus === 'review'
                        ? 'READY TO SAVE'
                        : 'STANDBY'}
                </span>
              </div>

              {/* Real-Time Cycling Readouts */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-slate-950 text-white">
                  <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    <Clock className="w-3 h-3 text-sky-400" />
                    <span>Elapsed Time</span>
                  </div>
                  <div className="text-xl sm:text-2xl font-mono font-bold tabular-nums mt-1">
                    {formatDurationHms(elapsedSeconds)}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 text-white">
                  <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    <Route className="w-3 h-3 text-sky-400" />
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
                    {livePowerAndCalories.caloriesBurned}{' '}
                    <span className="text-xs font-normal text-slate-400">kcal</span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                    {bikeAssumptions.ebikeAssistReductionPct > 0
                      ? `-${bikeAssumptions.ebikeAssistReductionPct}% E-Assist`
                      : `${bikeAssumptions.categoryLabel}`}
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
                    <Activity className="w-3 h-3 text-sky-700" />
                    <span>Live Speed</span>
                  </div>
                  <div className="text-base font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                    {liveCurrentSpeedKmh.toFixed(1)} km/h
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 col-span-2 sm:col-span-1">
                  <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    <Zap className="w-3 h-3 text-indigo-700" />
                    <span>Est. Power</span>
                  </div>
                  <div className="text-base font-mono font-bold tabular-nums text-indigo-900 mt-0.5">
                    {livePowerAndCalories.estimatedPowerWatts} W
                  </div>
                </div>
              </div>

              {/* Real-Time Local Weather Strip */}
              {liveWeather && (
                <div className="px-3.5 py-2.5 rounded-xl bg-sky-50/70 border border-sky-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800">
                  <div className="inline-flex items-center gap-2 font-semibold text-slate-900">
                    <WeatherConditionIcon
                      weather={liveWeather}
                      sizeClass="w-5 h-5"
                      fallbackColorClass="text-sky-700"
                    />
                    <span className="font-mono tabular-nums">
                      {liveWeather.temperatureC.toFixed(1)}°C (Feels{' '}
                      {liveWeather.feelsLikeC.toFixed(0)}°C)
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
                      {Math.round(liveWeather.humidityPct)}% RH ·{' '}
                      {Math.round(liveWeather.precipProbabilityPct)}% rain
                    </span>
                  </div>
                </div>
              )}

              {/* GPS Controls */}
              {rideStatus === 'idle' && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-sky-50/60 border border-sky-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="session-start-bike-make-model-input"
                        className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5"
                      >
                        <Bike className="w-3.5 h-3.5 text-sky-700" />
                        <span>Bike Make and Model</span>
                      </label>
                      <span className="px-2 py-0.5 rounded bg-white border border-sky-200 text-[10px] font-mono font-bold text-sky-900">
                        {bikeAssumptions.categoryLabel} · {bikeAssumptions.estimatedBikeWeightKg} kg
                      </span>
                    </div>
                    <input
                      id="session-start-bike-make-model-input"
                      type="text"
                      list="cycle-bike-make-model-suggestions"
                      maxLength={140}
                      value={bikeMakeAndModelInput}
                      onChange={(e) => handleBikeMakeAndModelDraftChange(e.target.value)}
                      onBlur={() => {
                        if (bikeMakeAndModelInput.trim()) {
                          void handleAnalyzeBikeSpecs(undefined, undefined, bikeMakeAndModelInput);
                        }
                      }}
                      placeholder="Enter Bike Make and Model (e.g., Specialized Tarmac SL7)"
                      className="w-full px-3 py-2 text-xs font-semibold border border-sky-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    />
                    <p className="text-[11px] text-slate-600">
                      Saved to this ride&apos;s <span className="font-mono font-semibold">CycleLogEntry</span> and aggregated under your Bike Profile analytics.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!canUseCycleTracker}
                      onClick={startLiveGpsWatch}
                      className="flex-1 min-w-[180px] py-3 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Play className="w-4 h-4" />
                      <span>Start GPS Ride</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canUseCycleTracker}
                      onClick={handleRequestLocationCenter}
                      className="py-3 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <LocateFixed className="w-4 h-4 text-sky-700" />
                      <span>Locate Me</span>
                    </button>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                    <span>
                      Location data is requested only on explicit start and stops immediately when
                      you pause or finish your ride.
                    </span>
                  </div>

                  {/* Desktop Cycling GPS Simulator */}
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700">
                      <span>Desktop Preview · Simulate Cycling Route</span>
                      <span className="font-mono text-slate-500">Speed matched to bike specs</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={simCourse}
                        onChange={(e) => setSimCourse(e.target.value as 'oundle' | 'brampton')}
                        className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800"
                      >
                        <option value="oundle">Oundle &amp; Lyveden Road Loop</option>
                        <option value="brampton">Brampton Valley Gravel Trail</option>
                      </select>
                      <select
                        value={simEffortLevel}
                        onChange={(e) =>
                          setSimEffortLevel(e.target.value as 'steady' | 'fast_tempo')
                        }
                        className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800"
                      >
                        <option value="fast_tempo">Fast Endurance Effort</option>
                        <option value="steady">Steady Zone 2 Cruise</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={!canUseCycleTracker}
                      onClick={handleStartSimulatedRide}
                      className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5 text-sky-400" />
                      <span>Run Simulated Cycling Trace &amp; Compare Speed</span>
                    </button>
                  </div>

                  {canUseCycleTracker && (
                    <div className="pt-2 border-t border-slate-100">
                      <LiveSessionFootageRecorder
                        activityType="cycling"
                        userId={currentUserId}
                        routeName={draftRouteName || 'Outdoor Bike Ride'}
                        liveSpeedKmh={liveAvgSpeedKmh}
                        liveDistanceMeters={liveDistanceMeters}
                        elapsedSeconds={elapsedSeconds}
                        extraTelemetryLabel={`${livePowerAndCalories.estimatedPowerWatts}W · ${bikeMake} ${bikeModel}`}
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

              {(rideStatus === 'riding' || rideStatus === 'paused') && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handlePauseResume}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {rideStatus === 'riding' ? (
                        <>
                          <Pause className="w-4 h-4" />
                          <span>Pause Ride</span>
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
                      onClick={handleFinishRide}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current text-white" />
                      <span>Stop Ride</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingCycleDiscardModal({
                          action: 'discard_draft',
                          sessionTitle: draftRouteName || 'Live GPS Ride Draft',
                          sessionMeta: `${(liveDistanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(elapsedSeconds)}`,
                          clipsCount: liveClips.length,
                        })
                      }
                      className="py-2.5 px-3 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      title="Discard current ride and delete all captured data"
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
                    activityType="cycling"
                    isActiveTracking={rideStatus === 'riding'}
                    liveDistanceMeters={liveDistanceMeters}
                    liveSpeedKmh={liveAvgSpeedKmh}
                    elapsedSeconds={elapsedSeconds}
                    recordedClipsCount={liveClips.length}
                  />
                  <LiveSessionFootageRecorder
                    activityType="cycling"
                    userId={currentUserId}
                    routeName={draftRouteName || 'Outdoor Bike Ride'}
                    liveSpeedKmh={liveAvgSpeedKmh}
                    liveDistanceMeters={liveDistanceMeters}
                    elapsedSeconds={elapsedSeconds}
                    extraTelemetryLabel={`${livePowerAndCalories.estimatedPowerWatts}W · ${bikeMake} ${bikeModel}`}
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

              {rideStatus === 'review' && (
                <form onSubmit={handlePersistFinishedRide} className="space-y-3 pt-1">
                  <div>
                    <label
                      htmlFor="review-ride-bike-make-model-input"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Bike Make and Model
                    </label>
                    <input
                      id="review-ride-bike-make-model-input"
                      type="text"
                      required
                      list="cycle-bike-make-model-suggestions"
                      maxLength={140}
                      value={bikeMakeAndModelInput}
                      onChange={(e) => handleBikeMakeAndModelDraftChange(e.target.value)}
                      placeholder="e.g., Specialized Tarmac SL7"
                      className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Cycling Route Name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={draftRouteName}
                      onChange={(e) => setDraftRouteName(e.target.value)}
                      placeholder="e.g., Oundle & Lyveden Road Loop"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ride Notes (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={draftNotes}
                      onChange={(e) => setDraftNotes(e.target.value)}
                      placeholder="e.g., Smooth headwind push along ridge"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <SessionFootageGallery
                    clips={liveClips}
                    activityType="cycling"
                    routeName={draftRouteName || 'Outdoor Bike Ride'}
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
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={isSavingRide}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {isSavingRide
                          ? 'Saving Ride...'
                          : isRegisteredClient
                            ? 'Save Ride to Account'
                            : 'Save Free Test Ride to Preview (1 Only Free View)'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingCycleDiscardModal({
                          action: 'discard_draft',
                          sessionTitle: draftRouteName || 'Completed GPS Ride Draft',
                          sessionMeta: `${(liveDistanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(elapsedSeconds)}`,
                          clipsCount: liveClips.length,
                        })
                      }
                      className="py-2.5 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      title="Discard unsaved ride and delete all captured data"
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

        {/* Right 7 Columns: Toggleable Cycle History (Route Map View vs List View) */}
        <div className="xl:col-span-7 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              {activeHistoryViewMode === 'map' ? (
                <MapPin className="w-4 h-4 text-sky-700" />
              ) : (
                <List className="w-4 h-4 text-sky-700" />
              )}
              <span>
                {activeHistoryViewMode === 'list'
                  ? `Cycling History · List View (${allDisplayedRides.length} entries)`
                  : mapDisplayState.mode === 'setup'
                    ? `Route Preview · ${setupRideNameInput || assumedRideName || 'Start → Finish'}`
                    : mapDisplayState.mode === 'live'
                      ? 'Live Cycling GPS Route'
                      : selectedComparison
                        ? `${selectedComparison.routeGroup.routeName} · Cycling Route Map`
                        : 'Cycling Route Map'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeHistoryViewMode === 'map' && (
                <div className="hidden sm:flex items-center gap-3 text-[11px] font-mono text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-1 rounded bg-sky-600 inline-block" />
                    <span>
                      {mapDisplayState.mode === 'setup'
                        ? 'Planned Route'
                        : mapDisplayState.mode === 'live'
                          ? 'Current Ride'
                          : 'Selected Ride'}
                    </span>
                  </span>
                  {mapDisplayState.baselineRide && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-1 rounded bg-indigo-500 inline-block" />
                      <span>Previous Attempt</span>
                    </span>
                  )}
                </div>
              )}

              <div
                role="group"
                aria-label="Cycling history view toggle"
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
                  <span>Previous Rides</span>
                </button>
              </div>
            </div>
          </div>

          {activeHistoryViewMode === 'map' ? (
            <div className="p-2.5 sm:p-3 bg-slate-50/50">
              <LiveGpsRouteMap
                activityType="cycling"
                polylines={mapDisplayState.polylines}
                fitPoints={mapDisplayState.fitPoints}
                fitTriggerKey={mapDisplayState.fitTriggerKey}
                points={
                  mapDisplayState.mode === 'setup' && plannedTelemetryPreview
                    ? plannedTelemetryPreview.points
                    : mapDisplayState.mode === 'live'
                      ? mapDisplayState.primaryRide?.points || livePoints
                      : selectedComparison?.selectedRide.points || livePoints
                }
                distanceMeters={
                  mapDisplayState.mode === 'setup' && plannedTelemetryPreview
                    ? plannedTelemetryPreview.distanceMeters
                    : mapDisplayState.mode === 'live'
                      ? mapDisplayState.primaryRide?.distanceMeters || liveDistanceMeters || 5000
                      : selectedComparison?.selectedRide.distanceMeters || 5000
                }
                durationSeconds={
                  mapDisplayState.mode === 'setup' && plannedTelemetryPreview
                    ? plannedTelemetryPreview.durationSeconds
                    : mapDisplayState.mode === 'live'
                      ? mapDisplayState.primaryRide?.durationSeconds || Math.max(60, elapsedSeconds)
                      : selectedComparison?.selectedRide.durationSeconds || 900
                }
                sessionStartedAtIso={
                  mapDisplayState.mode === 'live'
                    ? mapDisplayState.primaryRide?.startedAtIso
                    : selectedComparison?.selectedRide.startedAtIso
                }
                footageClips={
                  mapDisplayState.mode === 'live'
                    ? mapDisplayState.primaryRide?.footageClips || liveClips
                    : selectedComparison?.selectedRide.footageClips || []
                }
                startPoint={
                  mapDisplayState.startPoint
                    ? {
                        lat: mapDisplayState.startPoint.lat,
                        lng: mapDisplayState.startPoint.lng,
                        label: 'Ride Start',
                      }
                    : null
                }
                endPoint={
                  mapDisplayState.mode !== 'live' && mapDisplayState.endPoint
                    ? {
                        lat: mapDisplayState.endPoint.lat,
                        lng: mapDisplayState.endPoint.lng,
                        label: 'Ride Finish',
                      }
                    : null
                }
                liveHeadPoint={
                  mapDisplayState.mode === 'live' && mapDisplayState.endPoint
                    ? {
                        lat: mapDisplayState.endPoint.lat,
                        lng: mapDisplayState.endPoint.lng,
                        label: 'Live Cyclist Position',
                      }
                    : null
                }
                defaultCenter={DEFAULT_CYCLE_STUDIO_CENTER}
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
                  Click any previous ride below to review its{' '}
                  <strong className="text-slate-900">Route Map</strong> and compare against your{' '}
                  <strong className="text-sky-800">Recent Previous &amp; Initial Baseline</strong>.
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

              {allDisplayedRides.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 border border-slate-200 rounded-xl bg-slate-50">
                  No logged cycling rides yet. Press Start GPS Ride to record your first route.
                </div>
              ) : (
                <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-xl">
                  {allDisplayedRides.map((ride) => {
                    const isSelected = selectedComparison?.selectedRide.id === ride.id;
                    const coordCount = Array.isArray(ride.points) ? ride.points.length : 0;
                    const isSeed = ride.id.startsWith('seed_cycle_');
                    return (
                      <div
                        key={ride.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (editingRideId === ride.id) return;
                          setCockpitMode('live');
                          setSelectedRouteKey(ride.routeSignature);
                          setSelectedRideId(ride.id);
                          setActiveHistoryViewMode('map');
                        }}
                        onKeyDown={(e) => {
                          if (editingRideId === ride.id) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setCockpitMode('live');
                            setSelectedRouteKey(ride.routeSignature);
                            setSelectedRideId(ride.id);
                            setActiveHistoryViewMode('map');
                          }
                        }}
                        className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isSelected ? 'bg-sky-50/80 hover:bg-sky-100/70' : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5 flex-1">
                          {editingRideId === ride.id ? (
                            <div
                              className="flex items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                maxLength={100}
                                value={editingRideNameDraft}
                                onChange={(e) => setEditingRideNameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleSubmitInlineRenameRide(ride.id);
                                  } else if (e.key === 'Escape') {
                                    setEditingRideId(null);
                                  }
                                }}
                                className="flex-1 min-w-0 px-2 py-1 text-xs font-semibold border border-slate-300 rounded bg-white text-slate-900"
                                autoFocus
                              />
                              <button
                                type="button"
                                disabled={isRenamingRideId === ride.id}
                                onClick={() => void handleSubmitInlineRenameRide(ride.id)}
                                className="px-2 py-1 rounded bg-sky-700 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingRideId(null)}
                                className="p-1 rounded bg-slate-200 text-slate-700 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {ride.routeName}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-900 text-[10px] font-mono font-semibold">
                                {ride.bikeMake} {ride.bikeModel}
                              </span>
                              {isSelected && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-700 text-white text-[10px] font-mono font-bold">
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
                              {formatDateDdMmYyyy(ride.dateIso)} · {coordCount} GPS pts ·{' '}
                              {ride.avgSpeedKmh.toFixed(1)} km/h · {ride.estimatedPowerWatts}W
                            </span>
                            {ride.weather && <WeatherEntryBadge weather={ride.weather} />}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 font-mono text-xs tabular-nums shrink-0">
                          <div className="text-right mr-1">
                            <div className="font-bold text-slate-900">
                              {(ride.distanceMeters / 1000).toFixed(2)} km
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {formatDurationHms(ride.durationSeconds)} · {ride.caloriesBurned} kcal
                            </div>
                          </div>
                          {!isSeed && onRenameCycleLog && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingRideId(ride.id);
                                setEditingRideNameDraft(ride.routeName);
                              }}
                              className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-sans font-bold inline-flex items-center gap-1 cursor-pointer"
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
                                setPendingCycleDiscardModal({
                                  action: 'delete_saved',
                                  rideId: ride.id,
                                  sessionTitle: ride.routeName,
                                  sessionMeta: `${formatDateDdMmYyyy(ride.dateIso)} · ${(ride.distanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(ride.durationSeconds)}`,
                                  clipsCount: ride.footageClips?.length || 0,
                                });
                              }}
                              className="px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[10px] font-sans font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="Delete ride and all associated GPS & video data"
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

      {/* Geographical Cycling Route Progression */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-sky-700 font-bold">
              Geographical Cycling Route Progression
            </span>
            <h3 className="text-lg font-bold text-slate-900">
              Speed, Power &amp; Time Improvements by Cycling Route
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
                      setSelectedRideId(group.latestRide.id);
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
                        isSelected ? 'text-sky-300' : 'text-slate-500'
                      }`}
                    >
                      {group.ridesChronological.length} ride
                      {group.ridesChronological.length > 1 ? 's' : ''} ·{' '}
                      {(group.avgDistanceMeters / 1000).toFixed(2)}km
                      {group.ridesChronological.length > 1 && group.totalImprovementVsFirstSec !== 0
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
              key={selectedComparison.selectedRide.id}
              activityType="cycling"
              selectedSession={selectedComparison.selectedRide}
              routeChronologicalSessions={selectedComparison.routeGroup.ridesChronological}
              allChronologicalSessions={allDisplayedRidesChronological}
              pbSession={selectedComparison.pbRideOnRoute}
              onSelectSessionId={(id) => {
                setSelectedRideId(id);
                setActiveHistoryViewMode('map');
              }}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <RouteProgressionOverlayChart
                variant="cycle"
                routeName={selectedComparison.routeGroup.routeName}
                chronologicalRouteSessions={selectedComparison.routeGroup.ridesChronological}
                allMemberSessionsChronological={allDisplayedRidesChronological}
              />

              <div className="lg:col-span-5 border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="px-4 py-3 bg-slate-900 text-white text-xs font-bold flex items-center justify-between">
                  <span>Kilometre Split Improvements</span>
                  <span className="font-mono text-[11px] text-sky-400">
                    {selectedComparison.previousRideOnRoute
                      ? `vs ${formatDateDdMmYyyy(selectedComparison.previousRideOnRoute.dateIso)}`
                      : 'Baseline Splits'}
                  </span>
                </div>
                <div className="overflow-x-auto max-h-56">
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
                              <span className="text-sky-700">{sp.deltaSeconds}s faster</span>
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

            {/* Historical Rides Table for Selected Route */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">
                  All Logged Rides on &ldquo;{selectedComparison.routeGroup.routeName}&rdquo;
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
                      <th className="py-2.5 px-3.5">Bike Make &amp; Model</th>
                      <th className="py-2.5 px-3.5">Distance</th>
                      <th className="py-2.5 px-3.5">Recorded Time</th>
                      <th className="py-2.5 px-3.5">vs Prev / Initial</th>
                      <th className="py-2.5 px-3.5">Avg Speed</th>
                      <th className="py-2.5 px-3.5">Est. Power</th>
                      <th className="py-2.5 px-3.5">Calories</th>
                      <th className="py-2.5 px-3.5">Weather &amp; Notes</th>
                      <th className="py-2.5 px-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedComparison.routeGroup.ridesNewestFirst.map((r) => {
                      const isActive = r.id === selectedComparison.selectedRide.id;
                      const isPb = r.id === selectedComparison.pbRideOnRoute.id;
                      const isSeed = r.id.startsWith('seed_cycle_');
                      const chrono = selectedComparison.routeGroup.ridesChronological;
                      const chronoIdx = chrono.findIndex((item) => item.id === r.id);
                      const prevRide = chronoIdx > 0 ? chrono[chronoIdx - 1] : null;
                      const initialRide = chrono[0] || null;
                      const deltaVsPrevSec = prevRide
                        ? Math.round(
                            (prevRide.avgPaceSecPerKm - r.avgPaceSecPerKm) *
                              (Math.max(100, r.distanceMeters) / 1000)
                          )
                        : null;
                      const deltaVsInitialSec =
                        initialRide && initialRide.id !== r.id
                          ? Math.round(
                              (initialRide.avgPaceSecPerKm - r.avgPaceSecPerKm) *
                                (Math.max(100, r.distanceMeters) / 1000)
                            )
                          : null;
                      return (
                        <tr
                          key={r.id}
                          onClick={() => setSelectedRideId(r.id)}
                          className={`cursor-pointer transition-colors ${
                            isActive ? 'bg-sky-50/70' : 'hover:bg-slate-50'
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
                          <td className="py-2.5 px-3.5 font-semibold text-slate-800 whitespace-nowrap">
                            {r.bikeMake} {r.bikeModel}
                            <div className="text-[10px] font-mono text-slate-500">
                              {r.bikeAssumptions.categoryLabel}
                            </div>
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
                                      ? 'text-sky-700 font-bold'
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
                                        ? 'text-sky-800'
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
                          <td className="py-2.5 px-3.5 font-mono font-bold tabular-nums text-indigo-800">
                            {r.estimatedPowerWatts} W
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
                              {isSeed ? '[Sample Ride] ' : ''}
                              {r.notes}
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
                                  setPendingCycleDiscardModal({
                                    action: 'delete_saved',
                                    rideId: r.id,
                                    sessionTitle: r.routeName,
                                    sessionMeta: `${formatDateDdMmYyyy(r.dateIso)} · ${(r.distanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(r.durationSeconds)}`,
                                    clipsCount: r.footageClips?.length || 0,
                                  })
                                }
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Delete logged ride & all data"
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


            {!selectedComparison.selectedRide.id.startsWith('seed_cycle_') && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <SessionFootageGallery
                  clips={selectedComparison.selectedRide.footageClips || []}
                  activityType="cycling"
                  routeName={selectedComparison.selectedRide.routeName}
                  userId={currentUserId}
                  routePoints={selectedComparison.selectedRide.points}
                  sessionDistanceMeters={selectedComparison.selectedRide.distanceMeters}
                  sessionDurationSeconds={selectedComparison.selectedRide.durationSeconds}
                  sessionStartedAtIso={selectedComparison.selectedRide.startedAtIso}
                  onFocusClipOnMap={handleFocusClipOnMap}
                  onAttachClip={
                    onUpdateCycleFootage
                      ? (clip) => {
                          const next = normalizeSessionFootageClips([
                            ...(selectedComparison.selectedRide.footageClips || []),
                            clip,
                          ]);
                          void onUpdateCycleFootage(selectedComparison.selectedRide.id, next);
                        }
                      : undefined
                  }
                  onRemoveClip={
                    onUpdateCycleFootage
                      ? (clipId) => {
                          const next = (selectedComparison.selectedRide.footageClips || []).filter(
                            (c) => c.id !== clipId
                          );
                          void onUpdateCycleFootage(selectedComparison.selectedRide.id, next);
                        }
                      : undefined
                  }
                />
              </div>
            )}

          </div>
        ) : (
          <div className="p-8 text-center text-sm text-slate-500">
            No logged GPS rides yet. Press <strong>Start GPS Ride</strong> or try the{' '}
            <strong>Simulated Cycling Trace</strong> above to record your first route!
          </div>
        )}
      </div>
      <DiscardSessionConfirmModal
        isOpen={Boolean(pendingCycleDiscardModal)}
        activityType="cycle"
        mode={pendingCycleDiscardModal?.action === 'delete_saved' ? 'delete_saved' : 'discard_live'}
        sessionTitle={pendingCycleDiscardModal?.sessionTitle}
        sessionMeta={pendingCycleDiscardModal?.sessionMeta}
        clipsCount={pendingCycleDiscardModal?.clipsCount ?? 0}
        onCancel={() => setPendingCycleDiscardModal(null)}
        onConfirm={() => {
          if (!pendingCycleDiscardModal) return;
          const modalState = pendingCycleDiscardModal;
          setPendingCycleDiscardModal(null);
          if (modalState.action === 'discard_hub') {
            onHubDiscardCycle?.();
          } else if (modalState.action === 'discard_draft') {
            handleDiscardDraftRide();
          } else if (modalState.action === 'delete_saved' && modalState.rideId) {
            if (editingRideId === modalState.rideId) setEditingRideId(null);
            if (selectedRideId === modalState.rideId) {
              setSelectedRideId('');
              setFocusedMapClipId(null);
            }
            void onDeleteCycleLog(modalState.rideId);
          }
        }}
      />
    </div>
  );
};
