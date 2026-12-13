import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Award,
  Bike,
  Calendar,
  Check,
  Clock,
  Droplets,
  Edit3,
  Flame,
  Gauge,
  Layers,
  List,
  MapPin,
  Navigation,
  Play,
  Route,
  Search,
  Square,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CycleLogEntry, RunLogEntry, SessionFootageClip } from '../types';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { normalizeSessionFootageClips } from '../utils/sessionFootageStorage';
import { formatWeatherCompactSummary } from '../utils/weatherClient';
import { SessionFootageGallery } from './LiveSessionFootageRecorder';
import { LiveGpsRouteMap } from './LiveGpsRouteMap';
import { SessionThreeWayComparisonPanel } from './SessionThreeWayComparisonPanel';
import { WeatherConditionIcon, WeatherEntryBadge } from './WeatherConditionBadge';
import { DiscardSessionConfirmModal } from './DiscardSessionConfirmModal';
import {
  formatDurationHms,
  normalizeLocationKey,
  RunCompareBaselineKey,
  RunTimePeriodKey,
} from '../utils/runTracking';
import {
  type BikeProfileAggregate,
  buildSeedDemoCycleLogs,
  compareCycleLocationTimePeriods,
  computeCycleStaminaScore,
  formatBikeMakeAndModel,
  groupCyclesByBikeProfile,
  groupCyclesByNamedLocation,
  normalizeBikeProfileKey,
  parseBikeMakeAndModel,
  POPULAR_BIKE_PRESETS,
} from '../utils/cycleTracking';

const DEFAULT_CYCLE_MAP_CENTER = { lat: 52.4582, lng: -0.521 };
const ENTRY_OVERLAY_PALETTE = ['#0284c7', '#4f46e5', '#0d9488', '#d97706', '#9333ea'];

interface CyclePolylineSpec {
  id: string;
  path: Array<{ lat: number; lng: number }>;
  strokeColor: string;
  strokeWeight: number;
  strokeOpacity: number;
  zIndex: number;
  dashed?: boolean;
  onClick?: (clickedAt?: { lat: number; lng: number }) => void;
}

function buildCyclePolylineCoords(ride: CycleLogEntry | null): Array<{ lat: number; lng: number }> {
  if (!ride) return [];
  const validPts = Array.isArray(ride.points)
    ? ride.points
        .filter((pt) => Number.isFinite(pt.lat) && Number.isFinite(pt.lng))
        .map((pt) => ({ lat: pt.lat, lng: pt.lng }))
    : [];
  if (validPts.length >= 2) return validPts;
  const hasDistinctEndpoints =
    Number.isFinite(ride.startLat) &&
    Number.isFinite(ride.startLng) &&
    Number.isFinite(ride.endLat) &&
    Number.isFinite(ride.endLng) &&
    (Math.abs(ride.startLat - ride.endLat) > 0.00001 ||
      Math.abs(ride.startLng - ride.endLng) > 0.00001);
  if (hasDistinctEndpoints) {
    return [
      { lat: ride.startLat, lng: ride.startLng },
      { lat: ride.endLat, lng: ride.endLng },
    ];
  }
  if (validPts.length === 1) return validPts;
  if (Number.isFinite(ride.startLat) && Number.isFinite(ride.startLng)) {
    return [{ lat: ride.startLat, lng: ride.startLng }];
  }
  return [];
}

export interface CyclingPerformanceSectionProps {
  currentUserId: string | null;
  currentUserName: string;
  isRegisteredClient: boolean;
  bodyweightKg?: number | null;
  cycleLogs: CycleLogEntry[];
  runLogs?: RunLogEntry[];
  includeSeedDemoRides?: boolean;
  focusedLocationName?: string | null;
  onOpenLiveGpsMap: () => void;
  onRenameCycleLog?: (
    cycleId: string,
    nextRouteName: string,
    nextNotes?: string
  ) => Promise<void> | void;
  onDeleteCycleLog: (cycleId: string) => Promise<void> | void;
  onUpdateCycleFootage?: (cycleId: string, clips: SessionFootageClip[]) => Promise<void> | void;
  onOpenAuthModal: (mode: 'signin' | 'register') => void;
  gpsCycleTrackerSlot?: React.ReactNode;
  defaultOpenGpsTracker?: boolean;
  activeHubLiveCycle?: CycleLogEntry | null;
  isAcquiringStartGps?: boolean;
  isFinishingLiveCycle?: boolean;
  selectedBikeMake?: string;
  selectedBikeModel?: string;
  onSelectBikeForSession?: (make: string, model: string) => Promise<void> | void;
  onHubStartCycle?: (bikeMakeAndModel?: string) => Promise<void> | void;
  onHubFinishCycle?: () => Promise<void> | void;
  onHubDiscardCycle?: () => void;
  cycleHistoryViewMode?: 'map' | 'list';
  onChangeCycleHistoryViewMode?: (mode: 'map' | 'list') => void;
}

const PERIOD_OPTIONS: Array<{ id: RunTimePeriodKey; label: string }> = [
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: '90d', label: '90 Days' },
  { id: '180d', label: '6 Months' },
  { id: 'all', label: 'All Time' },
  { id: 'custom', label: 'Custom' },
];

const COMPARE_BASELINE_OPTIONS: Array<{ id: RunCompareBaselineKey; label: string }> = [
  { id: 'prior_period', label: 'Prior Equal Period' },
  { id: '90d', label: '90-Day Avg' },
  { id: 'all', label: 'All-Time Avg' },
  { id: 'first_vs_latest', label: 'Early Baseline' },
];

function formatTimeHhMm(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function getSourceReadableLabel(source: CycleLogEntry['source']): string {
  switch (source) {
    case 'gps_live':
      return 'Live GPS';
    case 'gps_simulated':
      return 'Club Cycle Route';
    case 'manual_route':
    default:
      return 'Start/Finish Setup';
  }
}

export const CyclingPerformanceSection: React.FC<CyclingPerformanceSectionProps> = ({
  currentUserId,
  currentUserName,
  isRegisteredClient,
  bodyweightKg,
  cycleLogs,
  runLogs,
  includeSeedDemoRides = true,
  focusedLocationName,
  onOpenLiveGpsMap,
  onRenameCycleLog,
  onDeleteCycleLog,
  onUpdateCycleFootage,
  onOpenAuthModal,
  gpsCycleTrackerSlot,
  defaultOpenGpsTracker = true,
  activeHubLiveCycle = null,
  isAcquiringStartGps = false,
  isFinishingLiveCycle = false,
  selectedBikeMake = 'Trek',
  selectedBikeModel = 'Domane SL 6',
  onSelectBikeForSession,
  onHubStartCycle,
  onHubFinishCycle,
  onHubDiscardCycle,
  cycleHistoryViewMode: controlledHistoryViewMode,
  onChangeCycleHistoryViewMode,
}) => {
  const [isGpsCycleTrackerOpen, setIsGpsCycleTrackerOpen] =
    useState<boolean>(defaultOpenGpsTracker);
  const [renamingRideId, setRenamingRideId] = useState<string | null>(null);
  const [renamingRideDraft, setRenamingRideDraft] = useState<string>('');
  const [pendingCycleDiscardModal, setPendingCycleDiscardModal] = useState<{
    mode: 'discard_live' | 'delete_saved';
    rideId?: string;
    sessionTitle?: string;
    sessionMeta?: string;
    clipsCount?: number;
  } | null>(null);
  const [sessionBikeMakeAndModelDraft, setSessionBikeMakeAndModelDraft] = useState<string>(() =>
    formatBikeMakeAndModel(selectedBikeMake, selectedBikeModel)
  );
  const [selectedBikeFilterKey, setSelectedBikeFilterKey] = useState<string>('all');
  const effectiveWeightKg = Math.max(35, Math.min(250, Math.round(Number(bodyweightKg) || 76)));

  useEffect(() => {
    setSessionBikeMakeAndModelDraft(formatBikeMakeAndModel(selectedBikeMake, selectedBikeModel));
  }, [selectedBikeMake, selectedBikeModel]);

  const userRealRides = useMemo(() => {
    if (!currentUserId) return cycleLogs;
    return cycleLogs.filter((r) => !r.userId || r.userId === currentUserId);
  }, [cycleLogs, currentUserId]);

  const seedRides = useMemo(() => {
    if (!includeSeedDemoRides) return [];
    if (userRealRides.length >= 2) return [];
    return buildSeedDemoCycleLogs(
      currentUserId || 'seed_cyclist',
      currentUserName || 'Club Cyclist',
      effectiveWeightKg
    );
  }, [includeSeedDemoRides, userRealRides.length, currentUserId, currentUserName, effectiveWeightKg]);

  const allRides = useMemo(() => {
    const mapById: Record<string, CycleLogEntry> = {};
    for (const s of seedRides) mapById[s.id] = s;
    for (const r of userRealRides) mapById[r.id] = r;
    return Object.values(mapById).sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso));
  }, [seedRides, userRealRides]);

  const bikeProfiles = useMemo<BikeProfileAggregate[]>(
    () => groupCyclesByBikeProfile(allRides),
    [allRides]
  );

  useEffect(() => {
    if (
      selectedBikeFilterKey !== 'all' &&
      !bikeProfiles.some((b) => b.bikeKey === selectedBikeFilterKey)
    ) {
      setSelectedBikeFilterKey('all');
    }
  }, [bikeProfiles, selectedBikeFilterKey]);

  const activeSelectedBikeProfile = useMemo(
    () => bikeProfiles.find((b) => b.bikeKey === selectedBikeFilterKey) || null,
    [bikeProfiles, selectedBikeFilterKey]
  );

  const bikeInputSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const bp of bikeProfiles) {
      const k = bp.bikeName.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        list.push(bp.bikeName);
      }
    }
    for (const preset of POPULAR_BIKE_PRESETS) {
      const label = formatBikeMakeAndModel(preset.make, preset.model);
      const k = label.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        list.push(label);
      }
    }
    return list;
  }, [bikeProfiles]);

  const locationGroups = useMemo(() => groupCyclesByNamedLocation(allRides), [allRides]);

  const [locationSearchQuery, setLocationSearchQuery] = useState<string>('');
  const [selectedLocationKey, setSelectedLocationKey] = useState<string>('');
  const [chartMetricMode, setChartMetricMode] = useState<
    'speed_power' | 'speed_stamina' | 'distance_cal'
  >('speed_power');

  const [primaryPeriod, setPrimaryPeriod] = useState<RunTimePeriodKey>('30d');
  const [compareBaseline, setCompareBaseline] = useState<RunCompareBaselineKey>('prior_period');
  const [customStartIso, setCustomStartIso] = useState<string>('');
  const [customEndIso, setCustomEndIso] = useState<string>('');

  const mapCardRef = useRef<HTMLDivElement | null>(null);
  const [mapsApiKey, setMapsApiKey] = useState<string>(() => {
    return (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  });
  const [isLoadingMapsKey, setIsLoadingMapsKey] = useState<boolean>(false);
  const [selectedEntryId, setSelectedEntryId] = useState<string>('');
  const [internalCycleHistoryViewMode, setInternalCycleHistoryViewMode] = useState<'map' | 'list'>(
    'map'
  );
  const cycleHistoryViewMode = controlledHistoryViewMode ?? internalCycleHistoryViewMode;
  const setCycleHistoryViewMode = (mode: 'map' | 'list') => {
    setInternalCycleHistoryViewMode(mode);
    onChangeCycleHistoryViewMode?.(mode);
  };
  const [mapOverlayMode, setMapOverlayMode] = useState<
    'selected_entry' | 'period_entries' | 'all_location_entries' | 'all_logged_entries'
  >('selected_entry');
  const [activePinInfo, setActivePinInfo] = useState<{
    id: string;
    title: string;
    subtitle: string;
    position: { lat: number; lng: number };
  } | null>(null);
  const [focusedMapClipId, setFocusedMapClipId] = useState<string | null>(null);
  const [focusMapClipNonce, setFocusMapClipNonce] = useState<number>(0);

  const handleFocusClipOnMap = (clip: SessionFootageClip) => {
    setCycleHistoryViewMode('map');
    setFocusedMapClipId(clip.id);
    setFocusMapClipNonce((n) => n + 1);
  };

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
        // ignore config fallback error
      })
      .finally(() => {
        if (active) setIsLoadingMapsKey(false);
      });
    return () => {
      active = false;
    };
  }, [mapsApiKey]);

  useEffect(() => {
    if (focusedLocationName) {
      const targetKey = normalizeLocationKey(focusedLocationName);
      const match = locationGroups.find((g) => g.locationKey === targetKey);
      if (match) {
        setSelectedLocationKey(match.locationKey);
        return;
      }
    }
    if (locationGroups.length > 0) {
      const stillValid = locationGroups.some((g) => g.locationKey === selectedLocationKey);
      if (!stillValid) {
        setSelectedLocationKey(locationGroups[0].locationKey);
      }
    }
  }, [locationGroups, focusedLocationName, selectedLocationKey]);

  const filteredLocations = useMemo(() => {
    const q = locationSearchQuery.trim().toLowerCase();
    if (!q) return locationGroups;
    return locationGroups.filter(
      (g) =>
        g.locationName.toLowerCase().includes(q) ||
        g.ridesNewestFirst.some(
          (r) =>
            r.dateIso.includes(q) ||
            formatDateDdMmYyyy(r.dateIso).includes(q) ||
            `${r.bikeMake} ${r.bikeModel}`.toLowerCase().includes(q)
        )
    );
  }, [locationGroups, locationSearchQuery]);

  const activeLocationGroup = useMemo(() => {
    return (
      locationGroups.find((g) => g.locationKey === selectedLocationKey) ||
      locationGroups[0] ||
      null
    );
  }, [locationGroups, selectedLocationKey]);

  useEffect(() => {
    if (!activeLocationGroup) {
      setSelectedEntryId('');
      setActivePinInfo(null);
      return;
    }
    const existsInGroup = activeLocationGroup.ridesNewestFirst.some(
      (r) => r.id === selectedEntryId
    );
    if (!existsInGroup) {
      setSelectedEntryId(activeLocationGroup.latestRide.id);
      setActivePinInfo(null);
    }
  }, [activeLocationGroup, selectedEntryId]);

  const selectedEntryRide = useMemo(() => {
    if (!activeLocationGroup) return null;
    return (
      activeLocationGroup.ridesNewestFirst.find((r) => r.id === selectedEntryId) ||
      activeLocationGroup.latestRide ||
      null
    );
  }, [activeLocationGroup, selectedEntryId]);

  const periodComparison = useMemo(() => {
    if (!activeLocationGroup) return null;
    const base = compareCycleLocationTimePeriods(
      activeLocationGroup.ridesChronological,
      primaryPeriod,
      compareBaseline,
      customStartIso || undefined,
      customEndIso || undefined
    );
    const primaryTyped = base.primaryRuns as unknown as CycleLogEntry[];
    const baselineTyped = base.baselineRuns as unknown as CycleLogEntry[];
    const primaryAvgWatts =
      primaryTyped.length > 0
        ? Math.round(
            primaryTyped.reduce((s, r) => s + (r.estimatedPowerWatts || 0), 0) / primaryTyped.length
          )
        : 0;
    const baselineAvgWatts =
      baselineTyped.length > 0
        ? Math.round(
            baselineTyped.reduce((s, r) => s + (r.estimatedPowerWatts || 0), 0) /
              baselineTyped.length
          )
        : 0;
    return {
      ...base,
      primaryRides: primaryTyped,
      baselineRides: baselineTyped,
      primaryAvgWatts,
      baselineAvgWatts,
      wattsDeltaAvg: primaryAvgWatts - baselineAvgWatts,
    };
  }, [activeLocationGroup, primaryPeriod, compareBaseline, customStartIso, customEndIso]);

  const entryMapState = useMemo(() => {
    if (!activeLocationGroup || !selectedEntryRide) {
      return {
        polylines: [] as CyclePolylineSpec[],
        fitPoints: [] as Array<{ lat: number; lng: number }>,
        fitTriggerKey: 'empty',
        startPoint: null as { lat: number; lng: number } | null,
        endPoint: null as { lat: number; lng: number } | null,
        pointCount: 0,
        previousEntryRide: null as CycleLogEntry | null,
      };
    }

    const chrono = activeLocationGroup.ridesChronological;
    const chronoIdx = chrono.findIndex((r) => r.id === selectedEntryRide.id);
    const previousEntryRide = chronoIdx > 0 ? chrono[chronoIdx - 1] : null;
    const selectedCoords = buildCyclePolylineCoords(selectedEntryRide);
    const polylines: CyclePolylineSpec[] = [];
    let fitPoints: Array<{ lat: number; lng: number }> = selectedCoords;

    if (
      mapOverlayMode === 'all_location_entries' ||
      mapOverlayMode === 'period_entries' ||
      mapOverlayMode === 'all_logged_entries'
    ) {
      const targetRides =
        mapOverlayMode === 'all_logged_entries'
          ? allRides
          : mapOverlayMode === 'period_entries' &&
              periodComparison &&
              periodComparison.primaryRides.length > 0
            ? periodComparison.primaryRides
            : activeLocationGroup.ridesChronological;

      const multiBoundsPts: Array<{ lat: number; lng: number }> = [];
      targetRides.forEach((ride, idx) => {
        const coords = buildCyclePolylineCoords(ride);
        if (coords.length > 0) multiBoundsPts.push(...coords);
        if (coords.length >= 2) {
          const isActive = ride.id === selectedEntryRide.id;
          polylines.push({
            id: `cyc_${mapOverlayMode}_${ride.id}`,
            path: coords,
            strokeColor: isActive
              ? '#0284c7'
              : ENTRY_OVERLAY_PALETTE[idx % ENTRY_OVERLAY_PALETTE.length],
            strokeWeight: isActive ? 5.5 : 3,
            strokeOpacity: isActive ? 0.96 : 0.72,
            zIndex: isActive ? 5 : 2,
            onClick: (clickedAt) => {
              const targetLocKey = normalizeLocationKey(
                (ride.routeName || '').trim() ||
                  `Ride (${ride.startLat.toFixed(3)}, ${ride.startLng.toFixed(3)})`
              );
              setSelectedLocationKey(targetLocKey);
              setSelectedEntryId(ride.id);
              const midCoord = coords[Math.floor(coords.length / 2)] || coords[0];
              setActivePinInfo({
                id: `poly_cyc_${ride.id}`,
                title: `${ride.routeName} · ${formatBikeMakeAndModel(
                  ride.bikeMake,
                  ride.bikeModel,
                  ride.bikeMakeAndModel
                )}`,
                subtitle: `${formatDateDdMmYyyy(ride.dateIso)} · ${(
                  ride.distanceMeters / 1000
                ).toFixed(2)} km in ${formatDurationHms(
                  ride.durationSeconds
                )} · ${ride.avgSpeedKmh.toFixed(1)} km/h · ${ride.estimatedPowerWatts}W${
                  ride.weather ? ` · ${formatWeatherCompactSummary(ride.weather)}` : ''
                }`,
                position: clickedAt || midCoord,
              });
            },
          });
        }
      });
      if (multiBoundsPts.length > 0) fitPoints = multiBoundsPts;
    } else {
      if (previousEntryRide) {
        const prevCoords = buildCyclePolylineCoords(previousEntryRide);
        if (prevCoords.length >= 2) {
          polylines.push({
            id: `prev_cyc_${previousEntryRide.id}`,
            path: prevCoords,
            strokeColor: '#6366f1',
            strokeWeight: 3,
            strokeOpacity: 0.65,
            zIndex: 1,
            dashed: true,
          });
        }
      }
      if (selectedCoords.length >= 2) {
        polylines.push({
          id: `selected_cyc_${selectedEntryRide.id}`,
          path: selectedCoords,
          strokeColor: '#0284c7',
          strokeWeight: 5,
          strokeOpacity: 0.95,
          zIndex: 4,
          onClick: (clickedAt) => {
            const midCoord =
              selectedCoords[Math.floor(selectedCoords.length / 2)] || selectedCoords[0];
            setActivePinInfo({
              id: `poly_cyc_${selectedEntryRide.id}`,
              title: `${selectedEntryRide.routeName} · ${formatBikeMakeAndModel(
                selectedEntryRide.bikeMake,
                selectedEntryRide.bikeModel,
                selectedEntryRide.bikeMakeAndModel
              )}`,
              subtitle: `${formatDateDdMmYyyy(selectedEntryRide.dateIso)} · ${(
                selectedEntryRide.distanceMeters / 1000
              ).toFixed(2)} km in ${formatDurationHms(
                selectedEntryRide.durationSeconds
              )} · ${selectedEntryRide.estimatedPowerWatts}W${
                selectedEntryRide.weather
                  ? ` · ${formatWeatherCompactSummary(selectedEntryRide.weather)}`
                  : ''
              }`,
              position: clickedAt || midCoord,
            });
          },
        });
      }
    }

    return {
      polylines,
      fitPoints,
      fitTriggerKey: `cyc_${activeLocationGroup.locationKey}_${selectedEntryRide.id}_${mapOverlayMode}_${primaryPeriod}`,
      startPoint: selectedCoords[0] || null,
      endPoint: selectedCoords.length >= 2 ? selectedCoords[selectedCoords.length - 1] : null,
      pointCount: selectedEntryRide.points?.length || selectedCoords.length,
      previousEntryRide,
    };
  }, [activeLocationGroup, selectedEntryRide, mapOverlayMode, periodComparison, primaryPeriod, allRides]);

  const handleSelectEntryForMap = (rideId: string, scrollIntoView = false) => {
    setSelectedEntryId(rideId);
    setActivePinInfo(null);
    setCycleHistoryViewMode('map');
    if (scrollIntoView) {
      window.requestAnimationFrame(() => {
        mapCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };

  const handleJumpToRideOnMap = (ride: CycleLogEntry) => {
    const locKey = normalizeLocationKey(
      (ride.routeName || '').trim() || `Ride (${ride.startLat.toFixed(3)}, ${ride.startLng.toFixed(3)})`
    );
    setSelectedLocationKey(locKey);
    setSelectedEntryId(ride.id);
    setActivePinInfo(null);
    setCycleHistoryViewMode('map');
    window.requestAnimationFrame(() => {
      mapCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const ridesForProgressionChart = useMemo(() => {
    if (!activeSelectedBikeProfile) return allRides;
    return activeSelectedBikeProfile.ridesChronological;
  }, [allRides, activeSelectedBikeProfile]);

  const overallProgressionChartData = useMemo(() => {
    return ridesForProgressionChart.map((ride, index) => ({
      indexLabel: `#${index + 1} · ${formatDateDdMmYyyy(ride.dateIso).slice(0, 5)}`,
      dateLocation: `${formatDateDdMmYyyy(ride.dateIso)} · ${ride.routeName} (${formatBikeMakeAndModel(
        ride.bikeMake,
        ride.bikeModel,
        ride.bikeMakeAndModel
      )})`,
      speedKmh: Number(ride.avgSpeedKmh.toFixed(2)),
      watts: ride.estimatedPowerWatts,
      staminaScore: computeCycleStaminaScore(ride),
      distanceKm: Number((ride.distanceMeters / 1000).toFixed(2)),
      calories: ride.caloriesBurned,
    }));
  }, [ridesForProgressionChart]);

  const locationChartData = useMemo(() => {
    if (!activeLocationGroup) return [];
    return activeLocationGroup.ridesChronological.map((ride, idx) => ({
      rideLabel: `Ride ${idx + 1} (${formatDateDdMmYyyy(ride.dateIso).slice(0, 5)})`,
      fullDate: `${formatDateDdMmYyyy(ride.dateIso)} · ${formatTimeHhMm(ride.startedAtIso)} (${ride.bikeMake} ${ride.bikeModel})`,
      speedKmh: Number(ride.avgSpeedKmh.toFixed(2)),
      watts: ride.estimatedPowerWatts,
      staminaScore: computeCycleStaminaScore(ride),
    }));
  }, [activeLocationGroup]);

  const overallMetrics = useMemo(() => {
    if (allRides.length === 0) {
      return {
        totalRides: 0,
        totalLocations: 0,
        latestVsFirstSpeedPct: 0,
        avgWatts: 0,
        peakSpeedKmh: 0,
        totalCalories: 0,
        longestDurationSec: 0,
        totalDistanceKm: 0,
      };
    }
    const first = allRides[0];
    const latest = allRides[allRides.length - 1];
    const latestVsFirstSpeedPct =
      allRides.length >= 2 && first.avgSpeedKmh > 0
        ? Number((((latest.avgSpeedKmh - first.avgSpeedKmh) / first.avgSpeedKmh) * 100).toFixed(1))
        : 0;
    const avgWatts = Math.round(
      allRides.reduce((s, r) => s + (r.estimatedPowerWatts || 0), 0) / allRides.length
    );
    const peakSpeedKmh = Number(Math.max(...allRides.map((r) => r.avgSpeedKmh || 0)).toFixed(1));
    const totalCalories = allRides.reduce((s, r) => s + (r.caloriesBurned || 0), 0);
    const longestDurationSec = Math.max(...allRides.map((r) => r.durationSeconds || 0));
    const totalDistanceKm = Number(
      (allRides.reduce((s, r) => s + (r.distanceMeters || 0), 0) / 1000).toFixed(1)
    );
    return {
      totalRides: allRides.length,
      totalLocations: locationGroups.length,
      latestVsFirstSpeedPct,
      avgWatts,
      peakSpeedKmh,
      totalCalories,
      longestDurationSec,
      totalDistanceKm,
    };
  }, [allRides, locationGroups.length]);

  const isShowingSeedSamples = seedRides.length > 0 && userRealRides.length < 2;

  return (
    <section
      id="cycling-performance-section"
      className="space-y-6"
      aria-labelledby="cycling-performance-heading"
    >
      {/* Top Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-sky-700 font-bold flex flex-wrap items-center gap-2">
              <Bike className="w-3.5 h-3.5 text-sky-700" />
              <span>Cycling Endurance &amp; Bike Telemetry</span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-500 font-normal">
                Segmented from Running · Location, Bike Specs &amp; Weather
              </span>
            </div>
            <h2
              id="cycling-performance-heading"
              className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
            >
              Cycling Endurance &amp; Route Map
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              Separate cycling workspace logging bike make/model assumptions, estimated wattage,
              real-time weather conditions, and route speed gains across Northamptonshire rides.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (gpsCycleTrackerSlot) {
                  setIsGpsCycleTrackerOpen((prev) => !prev);
                } else {
                  onOpenLiveGpsMap();
                }
              }}
              aria-expanded={gpsCycleTrackerSlot ? isGpsCycleTrackerOpen : undefined}
              className={`px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                gpsCycleTrackerSlot && isGpsCycleTrackerOpen
                  ? 'border-sky-600 bg-sky-50 hover:bg-sky-100 text-sky-950'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
              }`}
            >
              <Navigation className="w-4 h-4 text-sky-700" />
              <span>
                {gpsCycleTrackerSlot
                  ? isGpsCycleTrackerOpen
                    ? 'Hide GPS Cycle Tracker'
                    : 'Open GPS Cycle Tracker'
                  : 'Open GPS Cycle Map'}
              </span>
            </button>
            {activeHubLiveCycle?.status === 'tracking' && onHubFinishCycle ? (
              <div className="inline-flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isFinishingLiveCycle}
                  onClick={() => void onHubFinishCycle()}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current text-white" />
                  <span>{isFinishingLiveCycle ? 'Stopping Ride...' : 'Stop Ride'}</span>
                </button>
                {onHubDiscardCycle && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingCycleDiscardModal({
                        mode: 'discard_live',
                        sessionTitle: activeHubLiveCycle.routeName || 'Live GPS Ride',
                        sessionMeta: `${((activeHubLiveCycle.distanceMeters || 0) / 1000).toFixed(2)} km · ${formatDurationHms(activeHubLiveCycle.durationSeconds || 0)}`,
                        clipsCount: activeHubLiveCycle.footageClips?.length || 0,
                      })
                    }
                    className="px-3 py-2.5 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    title="Discard live ride and delete all captured data"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Discard</span>
                  </button>
                )}
              </div>
            ) : onHubStartCycle ? (
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <datalist id="analytics-bike-make-model-suggestions">
                  {bikeInputSuggestions.map((label) => (
                    <option key={label} value={label} />
                  ))}
                </datalist>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="analytics-start-bike-make-model-input"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
                  >
                    Bike Make and Model
                  </label>
                  <input
                    id="analytics-start-bike-make-model-input"
                    type="text"
                    list="analytics-bike-make-model-suggestions"
                    maxLength={140}
                    value={sessionBikeMakeAndModelDraft}
                    onChange={(e) => setSessionBikeMakeAndModelDraft(e.target.value)}
                    onBlur={() => {
                      const parsed = parseBikeMakeAndModel(
                        sessionBikeMakeAndModelDraft,
                        selectedBikeMake,
                        selectedBikeModel
                      );
                      setSessionBikeMakeAndModelDraft(parsed.combined);
                      void onSelectBikeForSession?.(parsed.make, parsed.model);
                    }}
                    placeholder="e.g. Trek Domane SL 6"
                    className="w-48 sm:w-56 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
                  />
                </div>
                <button
                  type="button"
                  disabled={isAcquiringStartGps}
                  onClick={() => void onHubStartCycle(sessionBikeMakeAndModelDraft)}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current text-sky-400" />
                  <span>{isAcquiringStartGps ? 'Capturing GPS...' : 'Start Ride'}</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {isShowingSeedSamples && (
          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span>
              Showing sample progressive bike rides across Oundle, Brampton Valley &amp; Stanwick so
              you can inspect bike physics assumptions and period comparisons immediately.
            </span>
            <span className="font-mono text-[11px] text-sky-800 font-semibold">
              Rider basis: {effectiveWeightKg} kg
            </span>
          </div>
        )}
      </div>

      {/* Embedded GPS Cycle Tracker Slot */}
      {gpsCycleTrackerSlot && isGpsCycleTrackerOpen && (
        <div
          id="cycling-default-gps-cycle-tracker"
          aria-label="GPS Cycle Tracker"
          className="space-y-2"
        >
          {gpsCycleTrackerSlot}
        </div>
      )}

      {/* Global Cycling KPI Strip */}
      <div
        key={`cycling-kpi-${overallMetrics.totalRides}`}
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <div className="run-log-comparison-card rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
            Logged Volume
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {overallMetrics.totalRides} rides
          </div>
          <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
            {overallMetrics.totalLocations} routes · {overallMetrics.totalDistanceKm} km
          </div>
        </div>

        <div className="run-log-comparison-card rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-sky-700" />
            <span>Speed Progression</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {overallMetrics.latestVsFirstSpeedPct >= 0 ? '+' : ''}
            {overallMetrics.latestVsFirstSpeedPct}%
          </div>
          <div className="mt-1 text-xs text-slate-600">Latest ride speed vs earliest baseline</div>
        </div>

        <div className="run-log-comparison-card rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-indigo-700" />
            <span>Avg Estimated Power</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {overallMetrics.avgWatts} W
          </div>
          <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
            Longest ride: {formatDurationHms(overallMetrics.longestDurationSec)}
          </div>
        </div>

        <div className="run-log-comparison-card rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-600" />
            <span>Peak Speed &amp; Burn</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {overallMetrics.peakSpeedKmh.toFixed(1)} km/h
          </div>
          <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
            {overallMetrics.totalCalories.toLocaleString()} kcal cumulative
          </div>
        </div>
      </div>

      {/* Bike Profile — Cumulative Per-Bike Analytics Section */}
      <div
        id="cycling-bike-profile-section"
        aria-labelledby="cycling-bike-profile-heading"
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-sky-800">Cumulative Garage Analytics</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {bikeProfiles.length} {bikeProfiles.length === 1 ? 'bike' : 'bikes'} tracked
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {overallMetrics.totalDistanceKm.toFixed(1)} km total
              </span>
            </div>
            <h3
              id="cycling-bike-profile-heading"
              className="text-lg sm:text-xl font-bold tracking-tight text-slate-900"
            >
              Bike Profile
            </h3>
            <p className="text-xs text-slate-600 max-w-2xl">
              Cumulative distance, ride hours, duration-weighted speed, estimated wattage, elevation
              gain, and calorie output aggregated for each specific bike make and model.
            </p>
          </div>

          {bikeProfiles.length > 0 && (
            <div
              role="group"
              aria-label="Filter cycling analytics by bike"
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0"
            >
              <button
                type="button"
                onClick={() => setSelectedBikeFilterKey('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  selectedBikeFilterKey === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Bikes ({allRides.length})
              </button>
              {bikeProfiles.map((bp) => (
                <button
                  key={bp.bikeKey}
                  type="button"
                  onClick={() =>
                    setSelectedBikeFilterKey((prev) => (prev === bp.bikeKey ? 'all' : bp.bikeKey))
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    selectedBikeFilterKey === bp.bikeKey
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {bp.bikeName} ({bp.ridesCount})
                </button>
              ))}
            </div>
          )}
        </div>

        {bikeProfiles.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              No bikes logged yet in your cycling history.
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Enter your Bike Make and Model above and start a cycling session to build cumulative
              per-bike mileage, speed, power, and calorie analytics.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {bikeProfiles.map((bike, idx) => {
                const isFilteredToThisBike = selectedBikeFilterKey === bike.bikeKey;
                const isSelectedForNextSession =
                  normalizeBikeProfileKey(selectedBikeMake, selectedBikeModel) === bike.bikeKey;
                const clampedShareWidth = Math.max(4, Math.min(100, bike.shareOfTotalDistancePct));

                return (
                  <div
                    key={bike.bikeKey}
                    data-bike-profile-card={bike.bikeKey}
                    className={`rounded-xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${
                      isFilteredToThisBike
                        ? 'border-sky-600 bg-sky-50/30'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                            <span>{bike.bikeAssumptions.categoryLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {bike.ridesCount} {bike.ridesCount === 1 ? 'ride' : 'rides'}
                            </span>
                            {idx === 0 && bikeProfiles.length > 1 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-sky-800">Primary Bike</span>
                              </>
                            )}
                          </div>
                          <h4 className="text-base sm:text-lg font-bold text-slate-900 truncate mt-0.5">
                            {bike.bikeName}
                          </h4>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono text-sm font-bold text-sky-800 tabular-nums">
                            {bike.shareOfTotalDistancePct}%
                          </div>
                          <div className="text-[11px] text-slate-500">distance share</div>
                        </div>
                      </div>

                      {/* Share Bar without inline styles */}
                      <svg
                        className="w-full h-1.5 rounded-full overflow-hidden bg-slate-100 block"
                        role="img"
                        aria-label={`${bike.bikeName} accounts for ${bike.shareOfTotalDistancePct}% of cumulative cycling distance`}
                      >
                        <rect
                          x="0"
                          y="0"
                          width={`${clampedShareWidth}%`}
                          height="100%"
                          rx="3"
                          className="fill-sky-600"
                        />
                      </svg>

                      {/* Cumulative Stats Grid */}
                      <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-2 border-t border-slate-100">
                        <div>
                          <div className="text-[11px] text-slate-500">Cumulative Distance</div>
                          <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                            {bike.totalDistanceKm.toFixed(2)} km
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            Longest {(bike.longestRideMeters / 1000).toFixed(2)} km ·{' '}
                            {bike.uniqueRoutesCount}{' '}
                            {bike.uniqueRoutesCount === 1 ? 'route' : 'routes'}
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] text-slate-500">Cumulative Ride Time</div>
                          <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                            {formatDurationHms(bike.totalDurationSeconds)}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            Longest {formatDurationHms(bike.longestRideDurationSeconds)}
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] text-slate-500">Weighted Avg Speed</div>
                          <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                            {bike.weightedAvgSpeedKmh.toFixed(1)} km/h
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            Best {bike.bestRideAvgSpeedKmh.toFixed(1)} · Max{' '}
                            {bike.peakMaxSpeedKmh.toFixed(1)} km/h
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] text-slate-500">Avg Power &amp; Energy</div>
                          <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                            {bike.avgPowerWatts} W
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            Peak {bike.peakRideAvgPowerWatts} W ·{' '}
                            {bike.totalCaloriesBurned.toLocaleString()} kcal
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px] text-slate-600">
                        <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
                          <span>Cumulative Elevation: +{bike.totalElevationGainM} m</span>
                          <span>
                            {formatDateDdMmYyyy(bike.firstRideDateIso)} –{' '}
                            {formatDateDdMmYyyy(bike.latestRideDateIso)}
                          </span>
                        </div>
                        <div className="text-slate-500 font-mono tabular-nums truncate">
                          Specs: {bike.bikeAssumptions.estimatedBikeWeightKg} kg ·{' '}
                          {bike.bikeAssumptions.tireWidthMm}mm tyres · Crr{' '}
                          {bike.bikeAssumptions.rollingResistanceCrr} · CdA{' '}
                          {bike.bikeAssumptions.dragAreaCdaM2} m²
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedBikeFilterKey((prev) =>
                            prev === bike.bikeKey ? 'all' : bike.bikeKey
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          isFilteredToThisBike
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                        }`}
                      >
                        {isFilteredToThisBike ? 'Showing Bike Rides' : 'Filter Analytics'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSessionBikeMakeAndModelDraft(bike.bikeName);
                          void onSelectBikeForSession?.(bike.bikeMake, bike.bikeModel);
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          isSelectedForNextSession
                            ? 'bg-sky-700 text-white border-sky-700'
                            : 'bg-white hover:bg-sky-50 text-sky-900 border-sky-200'
                        }`}
                      >
                        {isSelectedForNextSession ? 'Active Session Bike' : 'Use for Next Ride'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Selected Bike Filtered Ride Breakdown */}
            {activeSelectedBikeProfile && (
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-800">
                    Logged Rides on {activeSelectedBikeProfile.bikeName} (
                    {activeSelectedBikeProfile.ridesCount})
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedBikeFilterKey('all')}
                    className="text-xs font-semibold text-sky-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Reset to All Bikes
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3 font-medium">Date</th>
                        <th className="py-2 px-3 font-medium">Route</th>
                        <th className="py-2 px-3 text-right font-medium">Distance</th>
                        <th className="py-2 px-3 text-right font-medium">Duration</th>
                        <th className="py-2 px-3 text-right font-medium">Avg Speed</th>
                        <th className="py-2 px-3 text-right font-medium">Est. Power</th>
                        <th className="py-2 px-3 text-right font-medium">Calories</th>
                        <th className="py-2 pl-3 text-right font-medium">Route Map</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {activeSelectedBikeProfile.ridesNewestFirst.map((ride) => (
                        <tr key={ride.id} className="hover:bg-slate-50/80">
                          <td className="py-2 pr-3 whitespace-nowrap text-slate-700">
                            {formatDateDdMmYyyy(ride.dateIso)}
                          </td>
                          <td className="py-2 px-3 font-sans font-semibold text-slate-900">
                            {ride.routeName}
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                            {(ride.distanceMeters / 1000).toFixed(2)} km
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700 whitespace-nowrap">
                            {formatDurationHms(ride.durationSeconds)}
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                            {ride.avgSpeedKmh.toFixed(2)} km/h
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-indigo-800 whitespace-nowrap">
                            {ride.estimatedPowerWatts} W
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700 whitespace-nowrap">
                            {ride.caloriesBurned} kcal
                          </td>
                          <td className="py-2 pl-3 text-right whitespace-nowrap font-sans">
                            <button
                              type="button"
                              onClick={() => handleJumpToRideOnMap(ride)}
                              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                            >
                              Inspect Polyline
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Cumulative Bike Comparison Matrix when 2+ Bikes are Tracked */}
            {bikeProfiles.length >= 2 && (
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">
                  Cumulative Bike Comparison Matrix
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3 font-medium">Bike Make and Model</th>
                        <th className="py-2 px-3 font-medium">Category</th>
                        <th className="py-2 px-3 text-right font-medium">Rides</th>
                        <th className="py-2 px-3 text-right font-medium">Total Distance</th>
                        <th className="py-2 px-3 text-right font-medium">Total Time</th>
                        <th className="py-2 px-3 text-right font-medium">Avg Speed</th>
                        <th className="py-2 px-3 text-right font-medium">Avg Power</th>
                        <th className="py-2 px-3 text-right font-medium">Elevation</th>
                        <th className="py-2 px-3 text-right font-medium">Calories</th>
                        <th className="py-2 pl-3 text-right font-medium">Latest Map</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {bikeProfiles.map((bp) => (
                        <tr key={`matrix_${bp.bikeKey}`} className="hover:bg-slate-50/80">
                          <td className="py-2.5 pr-3 font-sans font-bold text-slate-900 whitespace-nowrap">
                            {bp.bikeName}
                          </td>
                          <td className="py-2.5 px-3 font-sans text-slate-600 whitespace-nowrap">
                            {bp.bikeAssumptions.categoryLabel}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-800 whitespace-nowrap">
                            {bp.ridesCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                            {bp.totalDistanceKm.toFixed(2)} km ({bp.shareOfTotalDistancePct}%)
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                            {formatDurationHms(bp.totalDurationSeconds)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                            {bp.weightedAvgSpeedKmh.toFixed(1)} km/h
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-indigo-800 whitespace-nowrap">
                            {bp.avgPowerWatts} W
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                            +{bp.totalElevationGainM} m
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                            {bp.totalCaloriesBurned.toLocaleString()} kcal
                          </td>
                          <td className="py-2.5 pl-3 text-right whitespace-nowrap font-sans">
                            <button
                              type="button"
                              onClick={() => handleJumpToRideOnMap(bp.ridesNewestFirst[0])}
                              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                            >
                              Map Latest
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Main Analytics */}
      {allRides.length > 0 && (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Progressive Cycling View · Speed, Power &amp; Stamina Over Time
                </h3>
                <p className="text-xs text-slate-500">
                  {activeSelectedBikeProfile
                    ? `Filtered to ${activeSelectedBikeProfile.bikeName} (${activeSelectedBikeProfile.ridesCount} chronological rides).`
                    : 'Every recorded ride plotted chronologically (independent of your run logs).'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setChartMetricMode('speed_power')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    chartMetricMode === 'speed_power'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Speed &amp; Power (W)
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetricMode('speed_stamina')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    chartMetricMode === 'speed_stamina'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Speed &amp; Stamina
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetricMode('distance_cal')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    chartMetricMode === 'distance_cal'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Distance &amp; Calories
                </button>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={overallProgressionChartData}
                  margin={{ top: 10, right: 18, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="indexLabel"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    stroke="#cbd5e1"
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    stroke="#cbd5e1"
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    stroke="#cbd5e1"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '10px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                    labelFormatter={(_label, payload) => {
                      const item = payload?.[0]?.payload as { dateLocation?: string } | undefined;
                      return item?.dateLocation || '';
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      String(value ?? ''),
                      String(name ?? ''),
                    ]}
                  />
                  {chartMetricMode === 'speed_power' && (
                    <>
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="speedKmh"
                        name="Avg Speed (km/h)"
                        stroke="#0284c7"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#0284c7' }}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="watts"
                        name="Est. Power (W)"
                        stroke="#4f46e5"
                        strokeWidth={2}
                        dot={{ r: 3.5, fill: '#4f46e5' }}
                      />
                    </>
                  )}
                  {chartMetricMode === 'speed_stamina' && (
                    <>
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="speedKmh"
                        name="Avg Speed (km/h)"
                        stroke="#0284c7"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#0284c7' }}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="staminaScore"
                        name="Cycling Stamina Index"
                        stroke="#0f172a"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        dot={{ r: 3.5, fill: '#0f172a' }}
                      />
                    </>
                  )}
                  {chartMetricMode === 'distance_cal' && (
                    <>
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="distanceKm"
                        name="Distance (km)"
                        stroke="#0284c7"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#0284c7' }}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="calories"
                        name="Calories Burned (kcal)"
                        stroke="#d97706"
                        strokeWidth={2}
                        dot={{ r: 3.5, fill: '#d97706' }}
                      />
                    </>
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT 4 COLS: Cycling Locations */}
            <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
              <div className="space-y-1">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                  Cycling Locations ({locationGroups.length})
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  Click a Route to Compare Periods
                </h3>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={locationSearchQuery}
                  onChange={(e) => setLocationSearchQuery(e.target.value)}
                  placeholder="Filter routes, bikes or dates..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
                {filteredLocations.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500 border border-slate-200 rounded-xl bg-slate-50">
                    No logged cycling routes match &ldquo;{locationSearchQuery}&rdquo;.
                  </div>
                ) : (
                  filteredLocations.map((loc) => {
                    const isSelected = activeLocationGroup?.locationKey === loc.locationKey;
                    const improvedSpeed = loc.speedDeltaVsFirstKmh > 0;
                    return (
                      <button
                        key={loc.locationKey}
                        type="button"
                        onClick={() => setSelectedLocationKey(loc.locationKey)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white hover:bg-slate-50 text-slate-900 border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Bike
                              className={`w-4 h-4 shrink-0 ${
                                isSelected ? 'text-sky-400' : 'text-sky-700'
                              }`}
                            />
                            <span className="font-bold text-sm truncate">{loc.locationName}</span>
                          </div>
                          <span
                            className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                              isSelected ? 'text-sky-300' : 'text-slate-700'
                            }`}
                          >
                            {loc.ridesChronological.length} rides
                          </span>
                        </div>

                        <div
                          className={`text-xs font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5 ${
                            isSelected ? 'text-slate-300' : 'text-slate-600'
                          }`}
                        >
                          <span>Latest: {formatDateDdMmYyyy(loc.latestRide.dateIso)}</span>
                          <span>·</span>
                          <span>Best: {loc.pbSpeedRide.avgSpeedKmh.toFixed(1)} km/h</span>
                          <span>·</span>
                          <span>{loc.avgPowerWatts}W avg</span>
                          {loc.ridesChronological.length >= 2 && (
                            <>
                              <span>·</span>
                              <span
                                className={
                                  isSelected
                                    ? improvedSpeed
                                      ? 'text-sky-300 font-semibold'
                                      : 'text-amber-300'
                                    : improvedSpeed
                                      ? 'text-sky-700 font-semibold'
                                      : 'text-slate-700'
                                }
                              >
                                {loc.speedDeltaVsFirstKmh >= 0 ? '+' : ''}
                                {loc.speedDeltaVsFirstKmh.toFixed(2)} km/h
                              </span>
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* RIGHT 8 COLS: Location Period Comparison & Map */}
            <div className="lg:col-span-8 space-y-5">
              {activeLocationGroup && periodComparison && (
                <>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-sky-700 font-bold flex flex-wrap items-center gap-2">
                          <span>Selected Cycling Location</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500 font-normal tabular-nums">
                            {activeLocationGroup.centerLat.toFixed(4)},{' '}
                            {activeLocationGroup.centerLng.toFixed(4)}
                          </span>
                        </div>
                        <h3 className="text-xl font-bold text-slate-900">
                          {activeLocationGroup.locationName}
                        </h3>
                        <p className="text-xs text-slate-600 font-mono tabular-nums">
                          {activeLocationGroup.ridesChronological.length} rides from{' '}
                          {formatDateDdMmYyyy(activeLocationGroup.firstRide.dateIso)} to{' '}
                          {formatDateDdMmYyyy(activeLocationGroup.latestRide.dateIso)} · Stamina gain{' '}
                          <strong className="text-sky-700">
                            {activeLocationGroup.staminaDeltaPctVsFirst >= 0 ? '+' : ''}
                            {activeLocationGroup.staminaDeltaPctVsFirst}%
                          </strong>
                        </p>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 shrink-0">
                        <Award className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>
                          Peak Speed:{' '}
                          <strong className="text-slate-900">
                            {activeLocationGroup.pbSpeedRide.avgSpeedKmh.toFixed(2)} km/h
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-500 font-semibold">
                          1. Target Time Period
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {PERIOD_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setPrimaryPeriod(opt.id)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                                primaryPeriod === opt.id
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-500 font-semibold">
                          2. Compare Against
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {COMPARE_BASELINE_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setCompareBaseline(opt.id)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                                compareBaseline === opt.id
                                  ? 'bg-sky-700 text-white border-sky-700'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {primaryPeriod === 'custom' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-mono uppercase text-slate-600">
                            From Date
                          </label>
                          <input
                            type="date"
                            value={customStartIso}
                            onChange={(e) => setCustomStartIso(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-mono uppercase text-slate-600">
                            To Date
                          </label>
                          <input
                            type="date"
                            value={customEndIso}
                            onChange={(e) => setCustomEndIso(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                      </div>
                    )}

                    {/* Animated Comparison Cards & Matrix */}
                    <div
                      key={`cyc-${activeLocationGroup.locationKey}-${primaryPeriod}-${compareBaseline}-${customStartIso}-${customEndIso}`}
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                        <div className="run-log-comparison-card p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                            <span>Avg Speed Delta</span>
                            <Gauge className="w-3.5 h-3.5 text-sky-700" />
                          </div>
                          <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                            {periodComparison.primary.runCount > 0
                              ? `${periodComparison.primary.avgSpeedKmh.toFixed(2)} km/h`
                              : '—'}
                          </div>
                          <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                            <span className="text-slate-500">
                              vs{' '}
                              {periodComparison.baseline.runCount > 0
                                ? `${periodComparison.baseline.avgSpeedKmh.toFixed(2)}`
                                : '—'}
                            </span>
                            <span
                              className={`font-bold inline-flex items-center gap-0.5 ${
                                periodComparison.speedDeltaKmh > 0
                                  ? 'text-sky-700'
                                  : periodComparison.speedDeltaKmh < 0
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                              }`}
                            >
                              {periodComparison.speedDeltaKmh > 0 ? (
                                <TrendingUp className="w-3 h-3" />
                              ) : periodComparison.speedDeltaKmh < 0 ? (
                                <TrendingDown className="w-3 h-3" />
                              ) : null}
                              {periodComparison.primary.runCount > 0
                                ? `${periodComparison.speedDeltaKmh >= 0 ? '+' : ''}${periodComparison.speedDeltaKmh.toFixed(2)} km/h`
                                : 'No rides'}
                            </span>
                          </div>
                        </div>

                        <div className="run-log-comparison-card p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                            <span>Est. Power Shift</span>
                            <Zap className="w-3.5 h-3.5 text-indigo-700" />
                          </div>
                          <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                            {periodComparison.primary.runCount > 0
                              ? `${periodComparison.primaryAvgWatts} W`
                              : '—'}
                          </div>
                          <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                            <span className="text-slate-500">
                              vs{' '}
                              {periodComparison.baseline.runCount > 0
                                ? `${periodComparison.baselineAvgWatts}W`
                                : '—'}
                            </span>
                            <span
                              className={`font-bold ${
                                periodComparison.wattsDeltaAvg > 0
                                  ? 'text-sky-700'
                                  : periodComparison.wattsDeltaAvg < 0
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                              }`}
                            >
                              {periodComparison.primary.runCount > 0
                                ? `${periodComparison.wattsDeltaAvg >= 0 ? '+' : ''}${periodComparison.wattsDeltaAvg}W`
                                : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="run-log-comparison-card p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                            <span>Stamina Index</span>
                            <Activity className="w-3.5 h-3.5 text-sky-700" />
                          </div>
                          <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                            {periodComparison.primary.runCount > 0
                              ? periodComparison.primary.avgStaminaScore
                              : '—'}
                          </div>
                          <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                            <span className="text-slate-500">
                              vs{' '}
                              {periodComparison.baseline.runCount > 0
                                ? periodComparison.baseline.avgStaminaScore
                                : '—'}
                            </span>
                            <span
                              className={`font-bold ${
                                periodComparison.staminaDeltaPts > 0
                                  ? 'text-sky-700'
                                  : periodComparison.staminaDeltaPts < 0
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                              }`}
                            >
                              {periodComparison.primary.runCount > 0
                                ? `${periodComparison.staminaDeltaPts >= 0 ? '+' : ''}${periodComparison.staminaDeltaPts}`
                                : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="run-log-comparison-card p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                            <span>Volume &amp; Burn</span>
                            <Flame className="w-3.5 h-3.5 text-amber-600" />
                          </div>
                          <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                            {periodComparison.primary.totalDistanceKm.toFixed(2)} km
                          </div>
                          <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                            <span className="text-slate-500">
                              {periodComparison.primary.runCount} rides ·{' '}
                              {periodComparison.primary.avgCaloriesPerRun} kcal
                            </span>
                            <span className="font-bold text-slate-700">
                              {periodComparison.caloriesDeltaAvg >= 0 ? '+' : ''}
                              {periodComparison.caloriesDeltaAvg} kcal
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Period Comparison Matrix */}
                      <div className="run-log-comparison-card overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-900 text-white text-[11px] font-mono uppercase tracking-wider">
                            <tr>
                              <th className="py-2.5 px-3.5">Metric</th>
                              <th className="py-2.5 px-3.5 text-right">
                                {periodComparison.primary.label}
                              </th>
                              <th className="py-2.5 px-3.5 text-right text-slate-300">
                                {periodComparison.baseline.label}
                              </th>
                              <th className="py-2.5 px-3.5 text-right">Period Change</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                            <tr className="hover:bg-slate-50">
                              <td className="py-2.5 px-3.5 font-sans font-semibold text-slate-900">
                                Rides Completed
                              </td>
                              <td className="py-2.5 px-3.5 text-right font-bold text-slate-900">
                                {periodComparison.primary.runCount}
                              </td>
                              <td className="py-2.5 px-3.5 text-right text-slate-600">
                                {periodComparison.baseline.runCount}
                              </td>
                              <td className="py-2.5 px-3.5 text-right text-slate-700">
                                {periodComparison.primary.runCount -
                                  periodComparison.baseline.runCount >=
                                0
                                  ? '+'
                                  : ''}
                                {periodComparison.primary.runCount -
                                  periodComparison.baseline.runCount}{' '}
                                rides
                              </td>
                            </tr>
                            <tr className="hover:bg-slate-50">
                              <td className="py-2.5 px-3.5 font-sans font-semibold text-slate-900">
                                Average Speed
                              </td>
                              <td className="py-2.5 px-3.5 text-right font-bold text-slate-900">
                                {periodComparison.primary.runCount > 0
                                  ? `${periodComparison.primary.avgSpeedKmh.toFixed(2)} km/h`
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-3.5 text-right text-slate-600">
                                {periodComparison.baseline.runCount > 0
                                  ? `${periodComparison.baseline.avgSpeedKmh.toFixed(2)} km/h`
                                  : '—'}
                              </td>
                              <td
                                className={`py-2.5 px-3.5 text-right font-bold ${
                                  periodComparison.speedDeltaKmh > 0
                                    ? 'text-sky-700'
                                    : periodComparison.speedDeltaKmh < 0
                                      ? 'text-amber-700'
                                      : 'text-slate-600'
                                }`}
                              >
                                {periodComparison.primary.runCount > 0
                                  ? `${periodComparison.speedDeltaKmh >= 0 ? '+' : ''}${periodComparison.speedDeltaKmh.toFixed(2)} km/h`
                                  : 'No rides'}
                              </td>
                            </tr>
                            <tr className="hover:bg-slate-50">
                              <td className="py-2.5 px-3.5 font-sans font-semibold text-slate-900">
                                Est. Average Power
                              </td>
                              <td className="py-2.5 px-3.5 text-right font-bold text-indigo-800">
                                {periodComparison.primary.runCount > 0
                                  ? `${periodComparison.primaryAvgWatts} W`
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-3.5 text-right text-slate-600">
                                {periodComparison.baseline.runCount > 0
                                  ? `${periodComparison.baselineAvgWatts} W`
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-3.5 text-right font-bold text-slate-700">
                                {periodComparison.wattsDeltaAvg >= 0 ? '+' : ''}
                                {periodComparison.wattsDeltaAvg} W
                              </td>
                            </tr>
                            <tr className="hover:bg-slate-50">
                              <td className="py-2.5 px-3.5 font-sans font-semibold text-slate-900">
                                Total Distance
                              </td>
                              <td className="py-2.5 px-3.5 text-right font-bold text-slate-900">
                                {periodComparison.primary.totalDistanceKm.toFixed(2)} km
                              </td>
                              <td className="py-2.5 px-3.5 text-right text-slate-600">
                                {periodComparison.baseline.totalDistanceKm.toFixed(2)} km
                              </td>
                              <td className="py-2.5 px-3.5 text-right text-slate-700">
                                {(
                                  periodComparison.primary.totalDistanceKm -
                                  periodComparison.baseline.totalDistanceKm
                                ).toFixed(2)}{' '}
                                km
                              </td>
                            </tr>
                            <tr className="hover:bg-slate-50">
                              <td className="py-2.5 px-3.5 font-sans font-semibold text-slate-900">
                                Avg Calories / Ride
                              </td>
                              <td className="py-2.5 px-3.5 text-right font-bold text-slate-900">
                                {periodComparison.primary.avgCaloriesPerRun} kcal
                              </td>
                              <td className="py-2.5 px-3.5 text-right text-slate-600">
                                {periodComparison.baseline.avgCaloriesPerRun} kcal
                              </td>
                              <td className="py-2.5 px-3.5 text-right text-slate-700">
                                {periodComparison.caloriesDeltaAvg >= 0 ? '+' : ''}
                                {periodComparison.caloriesDeltaAvg} kcal
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>

                  {/* Always-On 3-Way Comparison: Current / Selected vs Recent Previous vs Initial */}
                  {selectedEntryRide && (
                    <SessionThreeWayComparisonPanel
                      key={`cycle-3way-${selectedEntryRide.id}`}
                      activityType="cycling"
                      selectedSession={selectedEntryRide}
                      routeChronologicalSessions={activeLocationGroup.ridesChronological}
                      allChronologicalSessions={allRides}
                      onSelectSessionId={(id) => handleSelectEntryForMap(id, false)}
                    />
                  )}

                  {/* Toggleable Cycle History Explorer: Route Map View vs List View */}
                  <div
                    ref={mapCardRef}
                    id="cycling-entry-google-map"
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs"
                  >
                    <div className="px-5 py-4 border-b border-slate-100 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-sky-700 font-bold flex items-center gap-1.5">
                          {cycleHistoryViewMode === 'map' ? (
                            <MapPin className="w-3.5 h-3.5 text-sky-700" />
                          ) : (
                            <List className="w-3.5 h-3.5 text-sky-700" />
                          )}
                          <span>
                            {cycleHistoryViewMode === 'map'
                              ? 'Cycling History · Google Maps Polyline Route'
                              : `Previous Rides · ${activeLocationGroup.ridesNewestFirst.length} Entries`}
                          </span>
                        </div>
                        <h4 className="text-sm sm:text-base font-bold text-slate-900">
                          {cycleHistoryViewMode === 'map' && selectedEntryRide
                            ? `${activeLocationGroup.locationName} — ${formatDateDdMmYyyy(
                                selectedEntryRide.dateIso
                              )} (${selectedEntryRide.bikeMake} ${selectedEntryRide.bikeModel})`
                            : `Recorded Rides at ${activeLocationGroup.locationName} (${activeLocationGroup.ridesNewestFirst.length})`}
                        </h4>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div
                          role="group"
                          aria-label="Cycling history view mode"
                          className="inline-flex items-center p-1 rounded-xl bg-slate-200/80 border border-slate-300/70"
                        >
                          <button
                            type="button"
                            onClick={() => setCycleHistoryViewMode('map')}
                            aria-pressed={cycleHistoryViewMode === 'map'}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                              cycleHistoryViewMode === 'map'
                                ? 'bg-slate-900 text-white shadow-xs'
                                : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                            }`}
                          >
                            <Route className="w-3.5 h-3.5" />
                            <span>Route Map</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCycleHistoryViewMode('list')}
                            aria-pressed={cycleHistoryViewMode === 'list'}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                              cycleHistoryViewMode === 'list'
                                ? 'bg-slate-900 text-white shadow-xs'
                                : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                            }`}
                          >
                            <List className="w-3.5 h-3.5" />
                            <span>Previous Rides</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {cycleHistoryViewMode === 'map' ? (
                      <div>
                        <div className="px-4 py-2.5 border-b border-slate-100 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mr-1">
                              Entries:
                            </span>
                            {activeLocationGroup.ridesNewestFirst.map((entry, idx) => {
                              const isSelectedEntry = selectedEntryRide?.id === entry.id;
                              return (
                                <button
                                  key={entry.id}
                                  type="button"
                                  onClick={() => handleSelectEntryForMap(entry.id, false)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border cursor-pointer transition-colors ${
                                    isSelectedEntry
                                      ? 'bg-sky-700 text-white border-sky-700'
                                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  #{activeLocationGroup.ridesNewestFirst.length - idx} ·{' '}
                                  {formatDateDdMmYyyy(entry.dateIso)} ·{' '}
                                  {(entry.distanceMeters / 1000).toFixed(2)}km (
                                  {entry.estimatedPowerWatts}W)
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setMapOverlayMode('selected_entry')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1 ${
                                mapOverlayMode === 'selected_entry'
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <Route className="w-3 h-3" />
                              <span>Selected Entry</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setMapOverlayMode('period_entries')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1 ${
                                mapOverlayMode === 'period_entries'
                                  ? 'bg-indigo-700 text-white border-indigo-700'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <Calendar className="w-3 h-3" />
                              <span>In Period ({periodComparison.primaryRides.length})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setMapOverlayMode('all_location_entries')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1 ${
                                mapOverlayMode === 'all_location_entries'
                                  ? 'bg-sky-700 text-white border-sky-700'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <Layers className="w-3 h-3" />
                              <span>Location ({activeLocationGroup.ridesNewestFirst.length})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setMapOverlayMode('all_logged_entries')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1 ${
                                mapOverlayMode === 'all_logged_entries'
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <MapPin className="w-3 h-3" />
                              <span>All Logged Rides ({allRides.length})</span>
                            </button>
                          </div>
                        </div>

                        <div className="p-2.5 sm:p-3 bg-slate-50/50">
                          <LiveGpsRouteMap
                            activityType="cycling"
                            polylines={entryMapState.polylines}
                            fitPoints={entryMapState.fitPoints}
                            fitTriggerKey={entryMapState.fitTriggerKey}
                            activePinInfo={activePinInfo}
                            onClosePinInfo={() => setActivePinInfo(null)}
                            points={selectedEntryRide?.points || []}
                            distanceMeters={selectedEntryRide?.distanceMeters || 5000}
                            durationSeconds={selectedEntryRide?.durationSeconds || 900}
                            sessionStartedAtIso={selectedEntryRide?.startedAtIso}
                            footageClips={selectedEntryRide?.footageClips || []}
                            startPoint={
                              entryMapState.startPoint
                                ? {
                                    lat: entryMapState.startPoint.lat,
                                    lng: entryMapState.startPoint.lng,
                                    label: 'Ride Start',
                                  }
                                : null
                            }
                            endPoint={
                              entryMapState.endPoint
                                ? {
                                    lat: entryMapState.endPoint.lat,
                                    lng: entryMapState.endPoint.lng,
                                    label: 'Ride Finish',
                                  }
                                : null
                            }
                            defaultCenter={DEFAULT_CYCLE_MAP_CENTER}
                            focusedClipId={focusedMapClipId}
                            focusClipNonce={focusMapClipNonce}
                            mapsApiKey={isLoadingMapsKey ? undefined : mapsApiKey}
                            heightClassName="h-[360px] sm:h-[400px]"
                          />
                        </div>

                        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-3 h-1 rounded bg-sky-600 inline-block" />
                              <span>
                                {selectedEntryRide
                                  ? `${selectedEntryRide.bikeMake} ${selectedEntryRide.bikeModel} (${(
                                      selectedEntryRide.distanceMeters / 1000
                                    ).toFixed(2)} km @ ${selectedEntryRide.avgSpeedKmh.toFixed(
                                      1
                                    )} km/h · ${selectedEntryRide.estimatedPowerWatts}W)`
                                  : '—'}
                              </span>
                            </span>
                            {selectedEntryRide?.weather && (
                              <WeatherEntryBadge weather={selectedEntryRide.weather} />
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div
                        key={`cycle-history-list-panel-${activeLocationGroup.locationKey}`}
                        className="run-log-comparison-card p-5 sm:p-6 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-slate-500">
                            Click any cycling entry to open Route Map View and inspect its GPS
                            polyline.
                          </p>
                          <span className="text-xs font-mono text-slate-500 tabular-nums inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>
                              Period: {periodComparison.primary.label} (
                              {periodComparison.primaryRides.length} in window)
                            </span>
                          </span>
                        </div>

                        <div className="overflow-x-auto border border-slate-200 rounded-xl">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-900 text-white text-[11px] font-mono uppercase tracking-wider">
                              <tr>
                                <th className="py-2.5 px-3">Date &amp; Time</th>
                                <th className="py-2.5 px-3">Route, Bike &amp; Weather</th>
                                <th className="py-2.5 px-3 text-right">Distance</th>
                                <th className="py-2.5 px-3 text-right">Duration</th>
                                <th className="py-2.5 px-3 text-right">Avg Speed</th>
                                <th className="py-2.5 px-3 text-right">Est. Power</th>
                                <th className="py-2.5 px-3 text-right">Calories</th>
                                <th className="py-2.5 px-3 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                              {activeLocationGroup.ridesNewestFirst.map((ride) => {
                                const isSeed = ride.id.startsWith('seed_cycle_');
                                const isViewingRoute = selectedEntryRide?.id === ride.id;
                                const coordCount = buildCyclePolylineCoords(ride).length;

                                return (
                                  <tr
                                    key={ride.id}
                                    onClick={() => handleSelectEntryForMap(ride.id, true)}
                                    className={`cursor-pointer transition-colors ${
                                      isViewingRoute
                                        ? 'bg-sky-100/70 hover:bg-sky-100'
                                        : 'hover:bg-slate-50'
                                    }`}
                                  >
                                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-900">
                                      <div className="font-bold flex items-center gap-1.5">
                                        <span>{formatDateDdMmYyyy(ride.dateIso)}</span>
                                        {isViewingRoute && (
                                          <span className="px-1.5 py-0.5 rounded bg-sky-700 text-white text-[10px] font-bold">
                                            SELECTED
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                                        <Clock className="w-3 h-3" />
                                        <span>
                                          {formatTimeHhMm(ride.startedAtIso)}–
                                          {formatTimeHhMm(ride.endedAtIso)}
                                        </span>
                                      </div>
                                    </td>
                                    <td
                                      className="py-2.5 px-3 font-sans"
                                      onClick={(e) => {
                                        if (renamingRideId === ride.id) e.stopPropagation();
                                      }}
                                    >
                                      {renamingRideId === ride.id ? (
                                        <div className="flex items-center gap-1">
                                          <input
                                            type="text"
                                            maxLength={100}
                                            value={renamingRideDraft}
                                            onChange={(e) => setRenamingRideDraft(e.target.value)}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') {
                                                e.preventDefault();
                                                const clean = renamingRideDraft.trim();
                                                if (clean && onRenameCycleLog) {
                                                  void onRenameCycleLog(ride.id, clean);
                                                }
                                                setRenamingRideId(null);
                                              } else if (e.key === 'Escape') {
                                                setRenamingRideId(null);
                                              }
                                            }}
                                            className="px-2 py-1 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-900 min-w-[140px]"
                                            autoFocus
                                          />
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const clean = renamingRideDraft.trim();
                                              if (clean && onRenameCycleLog) {
                                                void onRenameCycleLog(ride.id, clean);
                                              }
                                              setRenamingRideId(null);
                                            }}
                                            className="p-1 rounded bg-sky-700 text-white cursor-pointer"
                                          >
                                            <Check className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setRenamingRideId(null)}
                                            className="p-1 rounded bg-slate-200 text-slate-700 cursor-pointer"
                                          >
                                            <X className="w-3 h-3" />
                                          </button>
                                        </div>
                                      ) : (
                                        <>
                                          <div className="font-semibold text-slate-900">
                                            {ride.routeName}
                                          </div>
                                          <div className="text-[11px] text-slate-600 font-mono">
                                            {formatBikeMakeAndModel(
                                              ride.bikeMake,
                                              ride.bikeModel,
                                              ride.bikeMakeAndModel
                                            )}{' '}
                                            ({ride.bikeAssumptions.categoryLabel}) ·{' '}
                                            {getSourceReadableLabel(ride.source)} · {coordCount}{' '}
                                            coords
                                          </div>
                                          {ride.weather && (
                                            <div className="text-[11px] text-sky-800 font-mono inline-flex items-center gap-2 mt-0.5">
                                              <span className="inline-flex items-center gap-1">
                                                <WeatherConditionIcon
                                                  weather={ride.weather}
                                                  sizeClass="w-4 h-4"
                                                  fallbackColorClass="text-sky-700"
                                                />
                                                {Math.round(ride.weather.temperatureC)}°C{' '}
                                                {ride.weather.conditionText}
                                              </span>
                                              <span className="inline-flex items-center gap-1 text-slate-600">
                                                <Wind className="w-3 h-3 text-sky-600" />
                                                {Math.round(ride.weather.windSpeedKmh)} km/h{' '}
                                                {ride.weather.windCardinal}
                                              </span>
                                              <span className="inline-flex items-center gap-1 text-slate-500">
                                                <Droplets className="w-3 h-3 text-sky-600" />
                                                {Math.round(ride.weather.precipProbabilityPct)}%
                                              </span>
                                            </div>
                                          )}
                                        </>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                                      {(ride.distanceMeters / 1000).toFixed(2)} km
                                    </td>
                                    <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                                      {formatDurationHms(ride.durationSeconds)}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                                      {ride.avgSpeedKmh.toFixed(2)} km/h
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-bold text-indigo-800 whitespace-nowrap">
                                      {ride.estimatedPowerWatts} W
                                    </td>
                                    <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                                      {ride.caloriesBurned} kcal
                                    </td>
                                    <td
                                      className="py-2.5 px-3 text-right whitespace-nowrap"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleSelectEntryForMap(ride.id, true)}
                                          className={`px-2 py-1 rounded text-[10px] font-sans font-bold cursor-pointer ${
                                            isViewingRoute
                                              ? 'bg-sky-700 text-white'
                                              : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                                          }`}
                                        >
                                          Map Route
                                        </button>
                                        {!isSeed && onRenameCycleLog && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setRenamingRideId(ride.id);
                                              setRenamingRideDraft(ride.routeName);
                                            }}
                                            className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                                            title="Rename ride"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        {!isSeed && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setPendingCycleDiscardModal({
                                                mode: 'delete_saved',
                                                rideId: ride.id,
                                                sessionTitle: ride.routeName,
                                                sessionMeta: `${formatDateDdMmYyyy(ride.dateIso)} · ${(ride.distanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(ride.durationSeconds)}`,
                                                clipsCount: ride.footageClips?.length || 0,
                                              })
                                            }
                                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                            title="Delete recorded ride & all data"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Per-Location Speed & Power Chart */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
                    <div>
                      <h4 className="text-sm sm:text-base font-bold text-slate-900">
                        {activeLocationGroup.locationName} · Ride-by-Ride Speed &amp; Power Trend
                      </h4>
                      <p className="text-xs text-slate-500">
                        Comparing cycling speed (km/h) and assumed drivetrain wattage across logged
                        attempts.
                      </p>
                    </div>
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={locationChartData}
                          margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis
                            dataKey="rideLabel"
                            tick={{ fontSize: 11, fill: '#475569' }}
                            stroke="#cbd5e1"
                          />
                          <YAxis
                            yAxisId="left"
                            tick={{ fontSize: 11, fill: '#475569' }}
                            stroke="#cbd5e1"
                          />
                          <YAxis
                            yAxisId="right"
                            orientation="right"
                            tick={{ fontSize: 11, fill: '#4f46e5' }}
                            stroke="#cbd5e1"
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#0f172a',
                              borderColor: '#334155',
                              borderRadius: '10px',
                              color: '#f8fafc',
                              fontSize: '12px',
                            }}
                            labelFormatter={(_label, payload) => {
                              const item = payload?.[0]?.payload as
                                | { fullDate?: string }
                                | undefined;
                              return item?.fullDate || '';
                            }}
                          />
                          <Line
                            yAxisId="left"
                            type="monotone"
                            dataKey="speedKmh"
                            name="Avg Speed (km/h)"
                            stroke="#0284c7"
                            strokeWidth={2.5}
                            dot={{ r: 4, fill: '#0284c7' }}
                          />
                          <Line
                            yAxisId="right"
                            type="monotone"
                            dataKey="watts"
                            name="Est. Power (W)"
                            stroke="#4f46e5"
                            strokeWidth={2}
                            dot={{ r: 3.5, fill: '#4f46e5' }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>


                  {selectedEntryRide && !selectedEntryRide.id.startsWith('seed_cycle_') && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-5">
                      <SessionFootageGallery
                        clips={selectedEntryRide.footageClips || []}
                        activityType="cycling"
                        routeName={selectedEntryRide.routeName}
                        userId={currentUserId}
                        routePoints={selectedEntryRide.points}
                        sessionDistanceMeters={selectedEntryRide.distanceMeters}
                        sessionDurationSeconds={selectedEntryRide.durationSeconds}
                        sessionStartedAtIso={selectedEntryRide.startedAtIso}
                        onFocusClipOnMap={handleFocusClipOnMap}
                        onAttachClip={
                          onUpdateCycleFootage
                            ? (clip) => {
                                const next = normalizeSessionFootageClips([
                                  ...(selectedEntryRide.footageClips || []),
                                  clip,
                                ]);
                                void onUpdateCycleFootage(selectedEntryRide.id, next);
                              }
                            : undefined
                        }
                        onRemoveClip={
                          onUpdateCycleFootage
                            ? (clipId) => {
                                const next = (selectedEntryRide.footageClips || []).filter(
                                  (c) => c.id !== clipId
                                );
                                void onUpdateCycleFootage(selectedEntryRide.id, next);
                              }
                            : undefined
                        }
                      />
                    </div>
                  )}

                </>
              )}
            </div>
          </div>
        </>
      )}
      <DiscardSessionConfirmModal
        isOpen={Boolean(pendingCycleDiscardModal)}
        activityType="cycle"
        mode={pendingCycleDiscardModal?.mode || 'delete_saved'}
        sessionTitle={pendingCycleDiscardModal?.sessionTitle}
        sessionMeta={pendingCycleDiscardModal?.sessionMeta}
        clipsCount={pendingCycleDiscardModal?.clipsCount ?? 0}
        onCancel={() => setPendingCycleDiscardModal(null)}
        onConfirm={() => {
          if (!pendingCycleDiscardModal) return;
          const modalState = pendingCycleDiscardModal;
          setPendingCycleDiscardModal(null);
          if (modalState.mode === 'discard_live') {
            onHubDiscardCycle?.();
          } else if (modalState.rideId) {
            if (renamingRideId === modalState.rideId) setRenamingRideId(null);
            if (selectedEntryId === modalState.rideId) {
              setSelectedEntryId('');
              setActivePinInfo(null);
              setFocusedMapClipId(null);
            }
            void onDeleteCycleLog(modalState.rideId);
          }
        }}
      />
    </section>
  );
};
