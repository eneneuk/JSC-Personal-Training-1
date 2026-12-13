import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider, APIProviderContext } from '@vis.gl/react-google-maps';
import {
  Activity,
  Award,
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
  buildSeedDemoRunLogs,
  compareLocationTimePeriods,
  computeRunStaminaScore,
  formatDurationHms,
  formatPaceMinPerKm,
  groupRunsByNamedLocation,
  normalizeLocationKey,
  RunCompareBaselineKey,
  RunTimePeriodKey,
} from '../utils/runTracking';

const DEFAULT_AEROBIC_MAP_CENTER = { lat: 52.2785, lng: -0.598 };
const ENTRY_OVERLAY_PALETTE = ['#0284c7', '#6366f1', '#d97706', '#9333ea', '#0d9488'];

interface AerobicPolylineSpec {
  id: string;
  path: Array<{ lat: number; lng: number }>;
  strokeColor: string;
  strokeWeight: number;
  strokeOpacity: number;
  zIndex: number;
  dashed?: boolean;
  onClick?: (clickedAt?: { lat: number; lng: number }) => void;
}

const SafeAerobicMapsProvider: React.FC<{
  apiKey: string;
  children: React.ReactNode;
}> = ({ apiKey, children }) => {
  const existingContext = useContext(APIProviderContext);
  if (existingContext) {
    return <>{children}</>;
  }
  return (
    <APIProvider apiKey={apiKey} version="beta">
      {children}
    </APIProvider>
  );
};

function buildRunPolylineCoords(run: RunLogEntry | null): Array<{ lat: number; lng: number }> {
  if (!run) return [];
  const validPts = Array.isArray(run.points)
    ? run.points
        .filter((pt) => Number.isFinite(pt.lat) && Number.isFinite(pt.lng))
        .map((pt) => ({ lat: pt.lat, lng: pt.lng }))
    : [];
  if (validPts.length >= 2) {
    return validPts;
  }
  const hasDistinctEndpoints =
    Number.isFinite(run.startLat) &&
    Number.isFinite(run.startLng) &&
    Number.isFinite(run.endLat) &&
    Number.isFinite(run.endLng) &&
    (Math.abs(run.startLat - run.endLat) > 0.00001 ||
      Math.abs(run.startLng - run.endLng) > 0.00001);
  if (hasDistinctEndpoints) {
    return [
      { lat: run.startLat, lng: run.startLng },
      { lat: run.endLat, lng: run.endLng },
    ];
  }
  if (validPts.length === 1) {
    return validPts;
  }
  if (Number.isFinite(run.startLat) && Number.isFinite(run.startLng)) {
    return [{ lat: run.startLat, lng: run.startLng }];
  }
  return [];
}

export interface AerobicStaminaTrainingSectionProps {
  currentUserId: string | null;
  currentUserName: string;
  isRegisteredClient: boolean;
  bodyweightKg?: number | null;
  runLogs: RunLogEntry[];
  cycleLogs?: CycleLogEntry[];
  includeSeedDemoRuns?: boolean;
  focusedLocationName?: string | null;
  onOpenStartRunPopup: () => void;
  onOpenLiveGpsMap: () => void;
  onRenameRunLog?: (
    runId: string,
    nextRouteName: string,
    nextNotes?: string
  ) => Promise<void> | void;
  onDeleteRunLog: (runId: string) => Promise<void> | void;
  onUpdateRunFootage?: (runId: string, clips: SessionFootageClip[]) => Promise<void> | void;
  onOpenAuthModal: (mode: 'signin' | 'register') => void;
  gpsRunTrackerSlot?: React.ReactNode;
  defaultOpenGpsTracker?: boolean;
  activeHubLiveRun?: RunLogEntry | null;
  isAcquiringStartGps?: boolean;
  isFinishingLiveRun?: boolean;
  onHubStartRun?: () => Promise<void> | void;
  onHubFinishRun?: () => Promise<void> | void;
  onHubDiscardRun?: () => void;
  runHistoryViewMode?: 'map' | 'list';
  onChangeRunHistoryViewMode?: (mode: 'map' | 'list') => void;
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

function getSourceReadableLabel(source: RunLogEntry['source']): string {
  switch (source) {
    case 'gps_live':
      return 'Live GPS';
    case 'gps_simulated':
      return 'Club Route Log';
    case 'manual_route':
    default:
      return 'Quick Time/Loc Log';
  }
}

export const AerobicStaminaTrainingSection: React.FC<AerobicStaminaTrainingSectionProps> = ({
  currentUserId,
  currentUserName,
  isRegisteredClient,
  bodyweightKg,
  runLogs,
  cycleLogs,
  includeSeedDemoRuns = true,
  focusedLocationName,
  onOpenStartRunPopup,
  onOpenLiveGpsMap,
  onRenameRunLog,
  onDeleteRunLog,
  onUpdateRunFootage,
  onOpenAuthModal,
  gpsRunTrackerSlot,
  defaultOpenGpsTracker = true,
  activeHubLiveRun = null,
  isAcquiringStartGps = false,
  isFinishingLiveRun = false,
  onHubStartRun,
  onHubFinishRun,
  onHubDiscardRun,
  runHistoryViewMode: controlledRunHistoryViewMode,
  onChangeRunHistoryViewMode,
}) => {
  const [isGpsRunTrackerOpen, setIsGpsRunTrackerOpen] = useState<boolean>(defaultOpenGpsTracker);
  const [renamingRunId, setRenamingRunId] = useState<string | null>(null);
  const [renamingRunDraft, setRenamingRunDraft] = useState<string>('');
  const [pendingRunDiscardModal, setPendingRunDiscardModal] = useState<{
    mode: 'discard_live' | 'delete_saved';
    runId?: string;
    sessionTitle?: string;
    sessionMeta?: string;
    clipsCount?: number;
  } | null>(null);
  const effectiveWeightKg = Math.max(35, Math.min(250, Math.round(Number(bodyweightKg) || 76)));

  const userRealRuns = useMemo(() => {
    if (!currentUserId) return runLogs;
    return runLogs.filter((r) => !r.userId || r.userId === currentUserId);
  }, [runLogs, currentUserId]);

  const seedRuns = useMemo(() => {
    if (!includeSeedDemoRuns) return [];
    // Include starter progression runs until user logs at least 2 personal runs at different dates
    if (userRealRuns.length >= 2) return [];
    return buildSeedDemoRunLogs(
      currentUserId || 'seed_runner',
      currentUserName || 'Club Runner',
      effectiveWeightKg
    );
  }, [includeSeedDemoRuns, userRealRuns.length, currentUserId, currentUserName, effectiveWeightKg]);

  const allRuns = useMemo(() => {
    const mapById: Record<string, RunLogEntry> = {};
    for (const s of seedRuns) mapById[s.id] = s;
    for (const r of userRealRuns) mapById[r.id] = r;
    return Object.values(mapById).sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso));
  }, [seedRuns, userRealRuns]);

  const locationGroups = useMemo(() => groupRunsByNamedLocation(allRuns), [allRuns]);

  const [locationSearchQuery, setLocationSearchQuery] = useState<string>('');
  const [selectedLocationKey, setSelectedLocationKey] = useState<string>('');
  const [chartMetricMode, setChartMetricMode] = useState<'speed_stamina' | 'pace' | 'distance_cal'>(
    'speed_stamina'
  );

  // Time-period comparison controls
  const [primaryPeriod, setPrimaryPeriod] = useState<RunTimePeriodKey>('30d');
  const [compareBaseline, setCompareBaseline] = useState<RunCompareBaselineKey>('prior_period');
  const [customStartIso, setCustomStartIso] = useState<string>('');
  const [customEndIso, setCustomEndIso] = useState<string>('');

  // Embedded Google Maps Route Polyline state for logged run entries
  const mapCardRef = useRef<HTMLDivElement | null>(null);
  const [mapsApiKey, setMapsApiKey] = useState<string>(() => {
    return (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  });
  const [isLoadingMapsKey, setIsLoadingMapsKey] = useState<boolean>(false);
  const [selectedEntryId, setSelectedEntryId] = useState<string>('');
  const [internalRunHistoryViewMode, setInternalRunHistoryViewMode] = useState<'map' | 'list'>('map');
  const runHistoryViewMode = controlledRunHistoryViewMode ?? internalRunHistoryViewMode;
  const setRunHistoryViewMode = (mode: 'map' | 'list') => {
    setInternalRunHistoryViewMode(mode);
    onChangeRunHistoryViewMode?.(mode);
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
    setRunHistoryViewMode('map');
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

  // Auto-select focused location (from popup completion) or default newest location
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
        g.runsNewestFirst.some((r) => r.dateIso.includes(q) || formatDateDdMmYyyy(r.dateIso).includes(q))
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
    const existsInGroup = activeLocationGroup.runsNewestFirst.some(
      (r) => r.id === selectedEntryId
    );
    if (!existsInGroup) {
      setSelectedEntryId(activeLocationGroup.latestRun.id);
      setActivePinInfo(null);
    }
  }, [activeLocationGroup, selectedEntryId]);

  const selectedEntryRun = useMemo(() => {
    if (!activeLocationGroup) return null;
    return (
      activeLocationGroup.runsNewestFirst.find((r) => r.id === selectedEntryId) ||
      activeLocationGroup.latestRun ||
      null
    );
  }, [activeLocationGroup, selectedEntryId]);

  const periodComparison = useMemo(() => {
    if (!activeLocationGroup) return null;
    return compareLocationTimePeriods(
      activeLocationGroup.runsChronological,
      primaryPeriod,
      compareBaseline,
      customStartIso || undefined,
      customEndIso || undefined
    );
  }, [activeLocationGroup, primaryPeriod, compareBaseline, customStartIso, customEndIso]);

  const entryMapState = useMemo(() => {
    if (!activeLocationGroup || !selectedEntryRun) {
      return {
        polylines: [] as AerobicPolylineSpec[],
        fitPoints: [] as Array<{ lat: number; lng: number }>,
        fitTriggerKey: 'empty',
        startPoint: null as { lat: number; lng: number } | null,
        endPoint: null as { lat: number; lng: number } | null,
        pointCount: 0,
        previousEntryRun: null as RunLogEntry | null,
      };
    }

    const chrono = activeLocationGroup.runsChronological;
    const chronoIdx = chrono.findIndex((r) => r.id === selectedEntryRun.id);
    const previousEntryRun = chronoIdx > 0 ? chrono[chronoIdx - 1] : null;
    const selectedCoords = buildRunPolylineCoords(selectedEntryRun);
    const polylines: AerobicPolylineSpec[] = [];
    let fitPoints: Array<{ lat: number; lng: number }> = selectedCoords;

    if (
      mapOverlayMode === 'all_location_entries' ||
      mapOverlayMode === 'period_entries' ||
      mapOverlayMode === 'all_logged_entries'
    ) {
      const targetRuns =
        mapOverlayMode === 'all_logged_entries'
          ? allRuns
          : mapOverlayMode === 'period_entries' &&
              periodComparison &&
              periodComparison.primaryRuns.length > 0
            ? periodComparison.primaryRuns
            : activeLocationGroup.runsChronological;

      const multiBoundsPts: Array<{ lat: number; lng: number }> = [];
      targetRuns.forEach((run, idx) => {
        const coords = buildRunPolylineCoords(run);
        if (coords.length > 0) {
          multiBoundsPts.push(...coords);
        }
        if (coords.length >= 2) {
          const isActive = run.id === selectedEntryRun.id;
          polylines.push({
            id: `${mapOverlayMode}_${run.id}`,
            path: coords,
            strokeColor: isActive
              ? '#059669'
              : ENTRY_OVERLAY_PALETTE[idx % ENTRY_OVERLAY_PALETTE.length],
            strokeWeight: isActive ? 5.5 : 3,
            strokeOpacity: isActive ? 0.96 : 0.72,
            zIndex: isActive ? 5 : 2,
            onClick: (clickedAt) => {
              const targetLocKey = normalizeLocationKey(
                (run.routeName || '').trim() ||
                  `Location (${run.startLat.toFixed(3)}, ${run.startLng.toFixed(3)})`
              );
              setSelectedLocationKey(targetLocKey);
              setSelectedEntryId(run.id);
              const midCoord = coords[Math.floor(coords.length / 2)] || coords[0];
              setActivePinInfo({
                id: `poly_${run.id}`,
                title: run.routeName,
                subtitle: `${formatDateDdMmYyyy(run.dateIso)} · ${(
                  run.distanceMeters / 1000
                ).toFixed(2)} km in ${formatDurationHms(run.durationSeconds)} · ${run.avgSpeedKmh.toFixed(
                  1
                )} km/h (${coords.length} coords)${
                  run.weather ? ` · ${formatWeatherCompactSummary(run.weather)}` : ''
                }`,
                position: clickedAt || midCoord,
              });
            },
          });
        }
      });
      if (multiBoundsPts.length > 0) {
        fitPoints = multiBoundsPts;
      }
    } else {
      if (previousEntryRun) {
        const prevCoords = buildRunPolylineCoords(previousEntryRun);
        if (prevCoords.length >= 2) {
          polylines.push({
            id: `prev_entry_${previousEntryRun.id}`,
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
          id: `selected_entry_${selectedEntryRun.id}`,
          path: selectedCoords,
          strokeColor: '#059669',
          strokeWeight: 5,
          strokeOpacity: 0.95,
          zIndex: 4,
          onClick: (clickedAt) => {
            const midCoord =
              selectedCoords[Math.floor(selectedCoords.length / 2)] || selectedCoords[0];
            setActivePinInfo({
              id: `poly_${selectedEntryRun.id}`,
              title: selectedEntryRun.routeName,
              subtitle: `${formatDateDdMmYyyy(selectedEntryRun.dateIso)} · ${(
                selectedEntryRun.distanceMeters / 1000
              ).toFixed(2)} km in ${formatDurationHms(
                selectedEntryRun.durationSeconds
              )} (${selectedCoords.length} coords)${
                selectedEntryRun.weather
                  ? ` · ${formatWeatherCompactSummary(selectedEntryRun.weather)}`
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
      fitTriggerKey: `${activeLocationGroup.locationKey}_${selectedEntryRun.id}_${mapOverlayMode}_${primaryPeriod}`,
      startPoint: selectedCoords[0] || null,
      endPoint:
        selectedCoords.length >= 2 ? selectedCoords[selectedCoords.length - 1] : null,
      pointCount: selectedEntryRun.points?.length || selectedCoords.length,
      previousEntryRun,
    };
  }, [activeLocationGroup, selectedEntryRun, mapOverlayMode, periodComparison, primaryPeriod, allRuns]);

  const handleSelectEntryForMap = (runId: string, scrollIntoView = false) => {
    setSelectedEntryId(runId);
    setActivePinInfo(null);
    setRunHistoryViewMode('map');
    if (scrollIntoView) {
      window.requestAnimationFrame(() => {
        mapCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };

  // Overall chronological telemetry data across ALL logged runs
  const overallProgressionChartData = useMemo(() => {
    return allRuns.map((run, index) => {
      const stamina = computeRunStaminaScore(run);
      return {
        indexLabel: `#${index + 1} · ${formatDateDdMmYyyy(run.dateIso).slice(0, 5)}`,
        dateLocation: `${formatDateDdMmYyyy(run.dateIso)} · ${run.routeName}`,
        speedKmh: Number(run.avgSpeedKmh.toFixed(2)),
        staminaScore: stamina,
        paceMinPerKm: run.avgPaceSecPerKm > 0 ? Number((run.avgPaceSecPerKm / 60).toFixed(2)) : 0,
        distanceKm: Number((run.distanceMeters / 1000).toFixed(2)),
        calories: run.caloriesBurned,
      };
    });
  }, [allRuns]);

  // Selected location progressive chart data
  const locationChartData = useMemo(() => {
    if (!activeLocationGroup) return [];
    return activeLocationGroup.runsChronological.map((run, idx) => ({
      runLabel: `Run ${idx + 1} (${formatDateDdMmYyyy(run.dateIso).slice(0, 5)})`,
      fullDate: `${formatDateDdMmYyyy(run.dateIso)} · ${formatTimeHhMm(run.startedAtIso)}`,
      speedKmh: Number(run.avgSpeedKmh.toFixed(2)),
      peakSpeedKmh: Number(run.maxSpeedKmh.toFixed(2)),
      staminaScore: computeRunStaminaScore(run),
      paceMinPerKm: run.avgPaceSecPerKm > 0 ? Number((run.avgPaceSecPerKm / 60).toFixed(2)) : 0,
      distanceKm: Number((run.distanceMeters / 1000).toFixed(2)),
      durationMin: Number((run.durationSeconds / 60).toFixed(1)),
    }));
  }, [activeLocationGroup]);

  // Global summary metrics
  const overallMetrics = useMemo(() => {
    if (allRuns.length === 0) {
      return {
        totalRuns: 0,
        totalLocations: 0,
        latestVsFirstSpeedPct: 0,
        staminaPctGain: 0,
        bestPaceSecPerKm: 0,
        totalCalories: 0,
        longestDurationSec: 0,
        totalDistanceKm: 0,
      };
    }
    const first = allRuns[0];
    const latest = allRuns[allRuns.length - 1];
    const firstStamina = computeRunStaminaScore(first);
    const latestStamina = computeRunStaminaScore(latest);
    const latestVsFirstSpeedPct =
      allRuns.length >= 2 && first.avgSpeedKmh > 0
        ? Number((((latest.avgSpeedKmh - first.avgSpeedKmh) / first.avgSpeedKmh) * 100).toFixed(1))
        : 0;
    const staminaPctGain =
      allRuns.length >= 2 && firstStamina > 0
        ? Number((((latestStamina - firstStamina) / firstStamina) * 100).toFixed(1))
        : 0;
    const validPaces = allRuns.filter((r) => r.avgPaceSecPerKm > 0).map((r) => r.avgPaceSecPerKm);
    const bestPaceSecPerKm = validPaces.length > 0 ? Math.min(...validPaces) : 0;
    const totalCalories = allRuns.reduce((s, r) => s + (r.caloriesBurned || 0), 0);
    const longestDurationSec = Math.max(...allRuns.map((r) => r.durationSeconds || 0));
    const totalDistanceKm = Number(
      (allRuns.reduce((s, r) => s + (r.distanceMeters || 0), 0) / 1000).toFixed(1)
    );
    return {
      totalRuns: allRuns.length,
      totalLocations: locationGroups.length,
      latestVsFirstSpeedPct,
      staminaPctGain,
      bestPaceSecPerKm,
      totalCalories,
      longestDurationSec,
      totalDistanceKm,
    };
  }, [allRuns, locationGroups.length]);

  const isShowingSeedSamples = seedRuns.length > 0 && userRealRuns.length < 2;

  const sectionContent = (
    <section
      id="aerobic-stamina-training"
      className="space-y-6"
      aria-labelledby="aerobic-stamina-heading"
    >
      {/* Top Bar Contract: Context Left + Max 2 Action Buttons Right */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 font-bold flex flex-wrap items-center gap-2">
              <Activity className="w-3.5 h-3.5 text-emerald-700" />
              <span>Running GPS Tracker</span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-500 font-normal">
                Location &amp; Date Run Telemetry · Period Comparisons
              </span>
            </div>
            <h2
              id="aerobic-stamina-heading"
              className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
            >
              Running GPS Tracker
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              Track every run by exact location and date, monitor progressive gains in speed and
              stamina over time, and click any run location to compare metrics across custom time
              periods.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (gpsRunTrackerSlot) {
                  setIsGpsRunTrackerOpen((prev) => !prev);
                } else {
                  onOpenLiveGpsMap();
                }
              }}
              aria-expanded={gpsRunTrackerSlot ? isGpsRunTrackerOpen : undefined}
              className={`px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                gpsRunTrackerSlot && isGpsRunTrackerOpen
                  ? 'border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-950'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
              }`}
            >
              <Navigation className="w-4 h-4 text-emerald-700" />
              <span>
                {gpsRunTrackerSlot
                  ? isGpsRunTrackerOpen
                    ? 'Hide GPS Run Tracker'
                    : 'Open GPS Run Tracker'
                  : 'Open Live GPS Map'}
              </span>
            </button>
            {activeHubLiveRun?.status === 'tracking' && onHubFinishRun ? (
              <div className="inline-flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isFinishingLiveRun}
                  onClick={() => void onHubFinishRun()}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current text-white" />
                  <span>{isFinishingLiveRun ? 'Stopping Run...' : 'Stop Run'}</span>
                </button>
                {onHubDiscardRun && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingRunDiscardModal({
                        mode: 'discard_live',
                        sessionTitle: activeHubLiveRun.routeName || 'Live GPS Run',
                        sessionMeta: `${((activeHubLiveRun.distanceMeters || 0) / 1000).toFixed(2)} km · ${formatDurationHms(activeHubLiveRun.durationSeconds || 0)}`,
                        clipsCount: activeHubLiveRun.footageClips?.length || 0,
                      })
                    }
                    className="px-3 py-2.5 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    title="Discard live run and delete all captured data"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Discard</span>
                  </button>
                )}
              </div>
            ) : onHubStartRun ? (
              <button
                type="button"
                disabled={isAcquiringStartGps}
                onClick={() => void onHubStartRun()}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current text-emerald-400" />
                <span>{isAcquiringStartGps ? 'Capturing GPS...' : 'Start Run'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!isRegisteredClient) {
                    onOpenAuthModal('register');
                    return;
                  }
                  onOpenStartRunPopup();
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current text-emerald-400" />
                <span>{isRegisteredClient ? 'Start / Finish Run Popup' : 'Sign In to Log Runs'}</span>
              </button>
            )}
          </div>
        </div>

        {isShowingSeedSamples && (
          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span>
              Showing sample progressive runs across 3 Northamptonshire locations (last 68 days) so
              you can test period comparisons immediately.
            </span>
            <span className="font-mono text-[11px] text-emerald-800 font-semibold">
              Bodyweight basis: {effectiveWeightKg} kg
            </span>
          </div>
        )}
      </div>

      {/* Live GPS Run Tracker — Open by Default on the Aerobic/Stamina Training Page */}
      {gpsRunTrackerSlot && isGpsRunTrackerOpen && (
        <div
          id="aerobic-default-gps-run-tracker"
          aria-label="GPS Run Tracker"
          className="space-y-2"
        >
          {gpsRunTrackerSlot}
        </div>
      )}

      {/* Global KPI Telemetry Strip (Single-Elevation Flat Grid, Tabular Numerals) */}
      <div
        key={`aerobic-kpi-${overallMetrics.totalRuns}`}
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <div className="run-log-comparison-card rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
            Logged Volume
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {overallMetrics.totalRuns} runs
          </div>
          <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
            {overallMetrics.totalLocations} locations · {overallMetrics.totalDistanceKm} km
          </div>
        </div>

        <div className="run-log-comparison-card rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-emerald-700" />
            <span>Speed Progression</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {overallMetrics.latestVsFirstSpeedPct >= 0 ? '+' : ''}
            {overallMetrics.latestVsFirstSpeedPct}%
          </div>
          <div className="mt-1 text-xs text-slate-600">Latest run speed vs earliest baseline</div>
        </div>

        <div className="run-log-comparison-card rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
            <span>Stamina Output Gain</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {overallMetrics.staminaPctGain >= 0 ? '+' : ''}
            {overallMetrics.staminaPctGain}%
          </div>
          <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
            Longest effort: {formatDurationHms(overallMetrics.longestDurationSec)}
          </div>
        </div>

        <div className="run-log-comparison-card rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-600" />
            <span>Best Pace &amp; Burn</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatPaceMinPerKm(overallMetrics.bestPaceSecPerKm)}
          </div>
          <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
            {overallMetrics.totalCalories.toLocaleString()} kcal cumulative
          </div>
        </div>
      </div>

      {/* Empty State */}
      {allRuns.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-4">
          <Route className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-lg font-bold text-slate-900">No Aerobic Runs Recorded Yet</h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Start a tracked run to log your location, start/finish time, speed, stamina output,
              and calories burned.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenStartRunPopup}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Log First Run</span>
          </button>
        </div>
      ) : (
        <>
          {/* Progressive Multi-Run Timeline Chart Across All Runs */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Progressive Run View · Speed &amp; Stamina Over Time
                </h3>
                <p className="text-xs text-slate-500">
                  Every recorded run plotted chronologically across your locations.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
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
                  onClick={() => setChartMetricMode('pace')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    chartMetricMode === 'pace'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Pace (min/km)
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
                      const item = payload?.[0]?.payload as
                        | { dateLocation?: string }
                        | undefined;
                      return item?.dateLocation || '';
                    }}
                    formatter={(value: unknown, name: unknown) => [String(value ?? ''), String(name ?? '')]}
                  />
                  {chartMetricMode === 'speed_stamina' && (
                    <>
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="speedKmh"
                        name="Avg Speed (km/h)"
                        stroke="#16a34a"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#16a34a' }}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="staminaScore"
                        name="Stamina Index"
                        stroke="#0f172a"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        dot={{ r: 3.5, fill: '#0f172a' }}
                      />
                    </>
                  )}
                  {chartMetricMode === 'pace' && (
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="paceMinPerKm"
                      name="Avg Pace (min/km — lower is faster)"
                      stroke="#dc2626"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#dc2626' }}
                    />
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

          {/* Clickable Run Location Selector + Time Period Comparison Workbench */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT 4 COLS: Clickable Individual Run Locations */}
            <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
              <div className="space-y-1">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                  Run Locations ({locationGroups.length})
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  Click a Location to Compare Periods
                </h3>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={locationSearchQuery}
                  onChange={(e) => setLocationSearchQuery(e.target.value)}
                  placeholder="Filter locations or dates..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
                {filteredLocations.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500 border border-slate-200 rounded-xl bg-slate-50">
                    No logged locations match &ldquo;{locationSearchQuery}&rdquo;.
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
                            <MapPin
                              className={`w-4 h-4 shrink-0 ${
                                isSelected ? 'text-emerald-400' : 'text-emerald-700'
                              }`}
                            />
                            <span className="font-bold text-sm truncate">{loc.locationName}</span>
                          </div>
                          <span
                            className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                              isSelected ? 'text-emerald-300' : 'text-slate-700'
                            }`}
                          >
                            {loc.runsChronological.length} runs
                          </span>
                        </div>

                        <div
                          className={`text-xs font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5 ${
                            isSelected ? 'text-slate-300' : 'text-slate-600'
                          }`}
                        >
                          <span>Latest: {formatDateDdMmYyyy(loc.latestRun.dateIso)}</span>
                          <span>·</span>
                          <span>Best: {loc.pbSpeedRun.avgSpeedKmh.toFixed(1)} km/h</span>
                          {loc.runsChronological.length >= 2 && (
                            <>
                              <span>·</span>
                              <span
                                className={
                                  isSelected
                                    ? improvedSpeed
                                      ? 'text-emerald-300 font-semibold'
                                      : 'text-amber-300'
                                    : improvedSpeed
                                      ? 'text-emerald-700 font-semibold'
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

            {/* RIGHT 8 COLS: Selected Location Statistics & Time-Period Comparison */}
            <div className="lg:col-span-8 space-y-5">
              {activeLocationGroup && periodComparison && (
                <>
                  {/* Location Summary & Time Period Filter Controls */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 font-bold flex flex-wrap items-center gap-2">
                          <span>Selected Run Location</span>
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
                          {activeLocationGroup.runsChronological.length} runs logged from{' '}
                          {formatDateDdMmYyyy(activeLocationGroup.firstRun.dateIso)} to{' '}
                          {formatDateDdMmYyyy(activeLocationGroup.latestRun.dateIso)} · Stamina gain{' '}
                          <strong className="text-emerald-700">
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
                            {activeLocationGroup.pbSpeedRun.avgSpeedKmh.toFixed(2)} km/h
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* Period A & Comparison Period Controls */}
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
                                  ? 'bg-emerald-700 text-white border-emerald-700'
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

                    {/* Animated Run Statistical Comparison Cards & Matrix (Fade-in-Slide on Period Switch) */}
                    <div
                      key={`${activeLocationGroup.locationKey}-${primaryPeriod}-${compareBaseline}-${customStartIso}-${customEndIso}`}
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                        <div className="run-log-comparison-card p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                            <span>Avg Speed Delta</span>
                            <Gauge className="w-3.5 h-3.5 text-emerald-700" />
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
                                  ? 'text-emerald-700'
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
                                : 'No runs'}
                            </span>
                          </div>
                        </div>

                        <div className="run-log-comparison-card p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                            <span>Pace Shift</span>
                            <Clock className="w-3.5 h-3.5 text-indigo-700" />
                          </div>
                          <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                            {periodComparison.primary.runCount > 0
                              ? formatPaceMinPerKm(periodComparison.primary.avgPaceSecPerKm)
                              : '—'}
                          </div>
                          <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                            <span className="text-slate-500">
                              vs{' '}
                              {periodComparison.baseline.runCount > 0
                                ? formatPaceMinPerKm(periodComparison.baseline.avgPaceSecPerKm)
                                : '—'}
                            </span>
                            <span
                              className={`font-bold ${
                                periodComparison.paceDeltaSecPerKm < 0
                                  ? 'text-emerald-700'
                                  : periodComparison.paceDeltaSecPerKm > 0
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                              }`}
                            >
                              {periodComparison.primary.runCount > 0
                                ? `${periodComparison.paceDeltaSecPerKm < 0 ? '' : '+'}${periodComparison.paceDeltaSecPerKm}s/km`
                                : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="run-log-comparison-card p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                            <span>Stamina Index</span>
                            <Activity className="w-3.5 h-3.5 text-emerald-700" />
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
                                  ? 'text-emerald-700'
                                  : periodComparison.staminaDeltaPts < 0
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                              }`}
                            >
                              {periodComparison.primary.runCount > 0
                                ? `${periodComparison.staminaDeltaPts >= 0 ? '+' : ''}${periodComparison.staminaDeltaPts} (${periodComparison.staminaPctChange >= 0 ? '+' : ''}${periodComparison.staminaPctChange}%)`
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
                              {periodComparison.primary.runCount} runs ·{' '}
                              {periodComparison.primary.avgCaloriesPerRun} kcal
                            </span>
                            <span className="font-bold text-slate-700">
                              {periodComparison.caloriesDeltaAvg >= 0 ? '+' : ''}
                              {periodComparison.caloriesDeltaAvg} kcal
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Period Comparison Matrix Table */}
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
                                Runs Completed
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
                                runs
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
                                    ? 'text-emerald-700'
                                    : periodComparison.speedDeltaKmh < 0
                                      ? 'text-amber-700'
                                      : 'text-slate-600'
                                }`}
                              >
                                {periodComparison.primary.runCount > 0
                                  ? `${periodComparison.speedDeltaKmh >= 0 ? '+' : ''}${periodComparison.speedDeltaKmh.toFixed(2)} km/h (${periodComparison.speedPctChange >= 0 ? '+' : ''}${periodComparison.speedPctChange}%)`
                                  : 'No runs in window'}
                              </td>
                            </tr>
                            <tr className="hover:bg-slate-50">
                              <td className="py-2.5 px-3.5 font-sans font-semibold text-slate-900">
                                Average Pace
                              </td>
                              <td className="py-2.5 px-3.5 text-right font-bold text-slate-900">
                                {periodComparison.primary.runCount > 0
                                  ? formatPaceMinPerKm(periodComparison.primary.avgPaceSecPerKm)
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-3.5 text-right text-slate-600">
                                {periodComparison.baseline.runCount > 0
                                  ? formatPaceMinPerKm(periodComparison.baseline.avgPaceSecPerKm)
                                  : '—'}
                              </td>
                              <td
                                className={`py-2.5 px-3.5 text-right font-bold ${
                                  periodComparison.paceDeltaSecPerKm < 0
                                    ? 'text-emerald-700'
                                    : periodComparison.paceDeltaSecPerKm > 0
                                      ? 'text-amber-700'
                                      : 'text-slate-600'
                                }`}
                              >
                                {periodComparison.primary.runCount > 0
                                  ? periodComparison.paceDeltaSecPerKm === 0
                                    ? '0s /km'
                                    : `${periodComparison.paceDeltaSecPerKm < 0 ? '' : '+'}${periodComparison.paceDeltaSecPerKm}s /km`
                                  : '—'}
                              </td>
                            </tr>
                            <tr className="hover:bg-slate-50">
                              <td className="py-2.5 px-3.5 font-sans font-semibold text-slate-900">
                                Stamina Score (Avg)
                              </td>
                              <td className="py-2.5 px-3.5 text-right font-bold text-slate-900">
                                {periodComparison.primary.runCount > 0
                                  ? periodComparison.primary.avgStaminaScore
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-3.5 text-right text-slate-600">
                                {periodComparison.baseline.runCount > 0
                                  ? periodComparison.baseline.avgStaminaScore
                                  : '—'}
                              </td>
                              <td
                                className={`py-2.5 px-3.5 text-right font-bold ${
                                  periodComparison.staminaDeltaPts > 0
                                    ? 'text-emerald-700'
                                    : periodComparison.staminaDeltaPts < 0
                                      ? 'text-amber-700'
                                      : 'text-slate-600'
                                }`}
                              >
                                {periodComparison.primary.runCount > 0
                                  ? `${periodComparison.staminaDeltaPts >= 0 ? '+' : ''}${periodComparison.staminaDeltaPts} (${periodComparison.staminaPctChange >= 0 ? '+' : ''}${periodComparison.staminaPctChange}%)`
                                  : '—'}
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
                                Avg Calories / Run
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
                  {selectedEntryRun && (
                    <SessionThreeWayComparisonPanel
                      key={`aerobic-3way-${selectedEntryRun.id}`}
                      activityType="running"
                      selectedSession={selectedEntryRun}
                      routeChronologicalSessions={activeLocationGroup.runsChronological}
                      allChronologicalSessions={allRuns}
                      onSelectSessionId={(id) => handleSelectEntryForMap(id, false)}
                    />
                  )}

                  {/* Toggleable Run History Explorer: Route Map View (Polyline) vs List View */}
                  <div
                    ref={mapCardRef}
                    id="aerobic-entry-google-map"
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs"
                  >
                    <div className="px-5 py-4 border-b border-slate-100 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 font-bold flex items-center gap-1.5">
                          {runHistoryViewMode === 'map' ? (
                            <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <List className="w-3.5 h-3.5 text-emerald-700" />
                          )}
                          <span>
                            {runHistoryViewMode === 'map'
                              ? 'Run History · Google Maps Polyline Route'
                              : `Previous Runs · ${activeLocationGroup.runsNewestFirst.length} Entries`}
                          </span>
                        </div>
                        <h4 className="text-sm sm:text-base font-bold text-slate-900">
                          {runHistoryViewMode === 'map' && selectedEntryRun
                            ? `${activeLocationGroup.locationName} — ${formatDateDdMmYyyy(
                                selectedEntryRun.dateIso
                              )}`
                            : `Recorded Runs at ${activeLocationGroup.locationName} (${activeLocationGroup.runsNewestFirst.length})`}
                        </h4>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div
                          role="group"
                          aria-label="Run history view mode"
                          className="inline-flex items-center p-1 rounded-xl bg-slate-200/80 border border-slate-300/70"
                        >
                          <button
                            type="button"
                            onClick={() => setRunHistoryViewMode('map')}
                            aria-pressed={runHistoryViewMode === 'map'}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                              runHistoryViewMode === 'map'
                                ? 'bg-slate-900 text-white shadow-xs'
                                : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                            }`}
                          >
                            <Route className="w-3.5 h-3.5" />
                            <span>Route Map</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRunHistoryViewMode('list')}
                            aria-pressed={runHistoryViewMode === 'list'}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                              runHistoryViewMode === 'list'
                                ? 'bg-slate-900 text-white shadow-xs'
                                : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                            }`}
                          >
                            <List className="w-3.5 h-3.5" />
                            <span>Previous Runs</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {runHistoryViewMode === 'map' ? (
                      <div key="run-history-map-panel">
                        {/* Entry selector & map polyline overlay controls */}
                        <div className="px-4 py-2.5 border-b border-slate-100 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mr-1">
                              Entries:
                            </span>
                            {activeLocationGroup.runsNewestFirst.map((entry, idx) => {
                              const isSelectedEntry = selectedEntryRun?.id === entry.id;
                              const coordLen = buildRunPolylineCoords(entry).length;
                              return (
                                <button
                                  key={entry.id}
                                  type="button"
                                  onClick={() => handleSelectEntryForMap(entry.id, false)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border cursor-pointer transition-colors ${
                                    isSelectedEntry
                                      ? 'bg-emerald-700 text-white border-emerald-700'
                                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  #{activeLocationGroup.runsNewestFirst.length - idx} ·{' '}
                                  {formatDateDdMmYyyy(entry.dateIso)} ·{' '}
                                  {(entry.distanceMeters / 1000).toFixed(2)}km ({coordLen} pts)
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
                              <span>In Period ({periodComparison.primaryRuns.length})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setMapOverlayMode('all_location_entries')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1 ${
                                mapOverlayMode === 'all_location_entries'
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <Layers className="w-3 h-3" />
                              <span>Location ({activeLocationGroup.runsNewestFirst.length})</span>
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
                              <span>All Logged Runs ({allRuns.length})</span>
                            </button>
                          </div>
                        </div>

                        <div className="p-2.5 sm:p-3 bg-slate-50/50">
                          <LiveGpsRouteMap
                            activityType="running"
                            polylines={entryMapState.polylines}
                            fitPoints={entryMapState.fitPoints}
                            fitTriggerKey={entryMapState.fitTriggerKey}
                            activePinInfo={activePinInfo}
                            onClosePinInfo={() => setActivePinInfo(null)}
                            points={selectedEntryRun?.points || []}
                            distanceMeters={selectedEntryRun?.distanceMeters || 1000}
                            durationSeconds={selectedEntryRun?.durationSeconds || 300}
                            sessionStartedAtIso={selectedEntryRun?.startedAtIso}
                            footageClips={selectedEntryRun?.footageClips || []}
                            startPoint={
                              entryMapState.startPoint
                                ? {
                                    lat: entryMapState.startPoint.lat,
                                    lng: entryMapState.startPoint.lng,
                                    label: 'Run Start',
                                  }
                                : null
                            }
                            endPoint={
                              entryMapState.endPoint
                                ? {
                                    lat: entryMapState.endPoint.lat,
                                    lng: entryMapState.endPoint.lng,
                                    label: 'Run Finish',
                                  }
                                : null
                            }
                            defaultCenter={DEFAULT_AEROBIC_MAP_CENTER}
                            focusedClipId={focusedMapClipId}
                            focusClipNonce={focusMapClipNonce}
                            mapsApiKey={isLoadingMapsKey ? undefined : mapsApiKey}
                            heightClassName="h-[360px] sm:h-[400px]"
                          />
                        </div>

                        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-3 h-1 rounded bg-emerald-600 inline-block" />
                              <span>
                                Selected Entry ({entryMapState.pointCount} GPS pts ·{' '}
                                {selectedEntryRun
                                  ? `${(selectedEntryRun.distanceMeters / 1000).toFixed(
                                      2
                                    )} km @ ${selectedEntryRun.avgSpeedKmh.toFixed(1)} km/h`
                                  : '—'}
                                )
                              </span>
                            </span>
                            {selectedEntryRun?.weather && (
                              <WeatherEntryBadge weather={selectedEntryRun.weather} />
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div
                        key={`run-history-list-panel-${activeLocationGroup.locationKey}`}
                        className="run-log-comparison-card p-5 sm:p-6 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-slate-500">
                            Click any run entry to switch to Route Map View and highlight its GPS polyline.
                          </p>
                          <span className="text-xs font-mono text-slate-500 tabular-nums inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>
                              Showing period: {periodComparison.primary.label} (
                              {periodComparison.primaryRuns.length} in window)
                            </span>
                          </span>
                        </div>

                        <div className="overflow-x-auto border border-slate-200 rounded-xl">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-900 text-white text-[11px] font-mono uppercase tracking-wider">
                              <tr>
                                <th className="py-2.5 px-3">Date &amp; Time</th>
                                <th className="py-2.5 px-3">Location &amp; Route Pts</th>
                                <th className="py-2.5 px-3 text-right">Distance</th>
                                <th className="py-2.5 px-3 text-right">Duration</th>
                                <th className="py-2.5 px-3 text-right">Avg Speed</th>
                                <th className="py-2.5 px-3 text-right">Pace</th>
                                <th className="py-2.5 px-3 text-right">Stamina</th>
                                <th className="py-2.5 px-3 text-right">Calories</th>
                                <th className="py-2.5 px-3 text-right">Progression</th>
                                <th className="py-2.5 px-3 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                              {activeLocationGroup.runsNewestFirst.map((run) => {
                                const chronoIdx = activeLocationGroup.runsChronological.findIndex(
                                  (r) => r.id === run.id
                                );
                                const prevRun =
                                  chronoIdx > 0
                                    ? activeLocationGroup.runsChronological[chronoIdx - 1]
                                    : null;
                                const speedDiff = prevRun
                                  ? Number((run.avgSpeedKmh - prevRun.avgSpeedKmh).toFixed(2))
                                  : null;
                                const inSelectedPeriod = periodComparison.primaryRuns.some(
                                  (r) => r.id === run.id
                                );
                                const isSeed = run.id.startsWith('seed_run_');
                                const isViewingRoute = selectedEntryRun?.id === run.id;
                                const coordCount = buildRunPolylineCoords(run).length;

                                return (
                                  <tr
                                    key={run.id}
                                    onClick={() => handleSelectEntryForMap(run.id, true)}
                                    className={`cursor-pointer transition-colors ${
                                      isViewingRoute
                                        ? 'bg-emerald-100/70 hover:bg-emerald-100'
                                        : inSelectedPeriod
                                          ? 'bg-emerald-50/40 hover:bg-emerald-50/80'
                                          : 'hover:bg-slate-50'
                                    }`}
                                  >
                                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-900">
                                      <div className="font-bold flex items-center gap-1.5">
                                        <span>{formatDateDdMmYyyy(run.dateIso)}</span>
                                        {isViewingRoute && (
                                          <span className="px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-bold">
                                            SELECTED
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                                        <Clock className="w-3 h-3" />
                                        <span>
                                          {formatTimeHhMm(run.startedAtIso)}–
                                          {formatTimeHhMm(run.endedAtIso)}
                                        </span>
                                      </div>
                                    </td>
                                    <td
                                      className="py-2.5 px-3 font-sans"
                                      onClick={(e) => {
                                        if (renamingRunId === run.id) e.stopPropagation();
                                      }}
                                    >
                                      {renamingRunId === run.id ? (
                                        <div className="flex items-center gap-1">
                                          <input
                                            type="text"
                                            maxLength={100}
                                            value={renamingRunDraft}
                                            onChange={(e) => setRenamingRunDraft(e.target.value)}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') {
                                                e.preventDefault();
                                                const clean = renamingRunDraft.trim();
                                                if (clean && onRenameRunLog) {
                                                  void onRenameRunLog(run.id, clean);
                                                }
                                                setRenamingRunId(null);
                                              } else if (e.key === 'Escape') {
                                                setRenamingRunId(null);
                                              }
                                            }}
                                            className="px-2 py-1 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-900 min-w-[140px]"
                                            autoFocus
                                          />
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const clean = renamingRunDraft.trim();
                                              if (clean && onRenameRunLog) {
                                                void onRenameRunLog(run.id, clean);
                                              }
                                              setRenamingRunId(null);
                                            }}
                                            className="p-1 rounded bg-emerald-700 text-white cursor-pointer"
                                            title="Save run name"
                                          >
                                            <Check className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setRenamingRunId(null)}
                                            className="p-1 rounded bg-slate-200 text-slate-700 cursor-pointer"
                                            title="Cancel rename"
                                          >
                                            <X className="w-3 h-3" />
                                          </button>
                                        </div>
                                      ) : (
                                        <>
                                          <div className="font-semibold text-slate-900">
                                            {run.routeName}
                                          </div>
                                          <div className="text-[11px] text-slate-500 font-mono">
                                            {getSourceReadableLabel(run.source)} · {coordCount} coords
                                            {inSelectedPeriod ? ' · In period' : ''}
                                          </div>
                                          {run.weather && (
                                            <div className="text-[11px] text-sky-800 font-mono inline-flex items-center gap-2 mt-0.5">
                                              <span className="inline-flex items-center gap-1">
                                                <WeatherConditionIcon
                                                  weather={run.weather}
                                                  sizeClass="w-4 h-4"
                                                  fallbackColorClass="text-sky-700"
                                                />
                                                {Math.round(run.weather.temperatureC)}°C {run.weather.conditionText}
                                              </span>
                                              <span className="inline-flex items-center gap-1 text-slate-600">
                                                <Wind className="w-3 h-3 text-sky-600" />
                                                {Math.round(run.weather.windSpeedKmh)} km/h {run.weather.windCardinal}
                                              </span>
                                              <span className="inline-flex items-center gap-1 text-slate-500">
                                                <Droplets className="w-3 h-3 text-sky-600" />
                                                {Math.round(run.weather.precipProbabilityPct)}%
                                              </span>
                                            </div>
                                          )}
                                        </>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                                      {(run.distanceMeters / 1000).toFixed(2)} km
                                    </td>
                                    <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                                      {formatDurationHms(run.durationSeconds)}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                                      {run.avgSpeedKmh.toFixed(2)} km/h
                                    </td>
                                    <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                                      {formatPaceMinPerKm(run.avgPaceSecPerKm)}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-bold text-emerald-800 whitespace-nowrap">
                                      {computeRunStaminaScore(run)}
                                    </td>
                                    <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                                      {run.caloriesBurned} kcal
                                    </td>
                                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                      {speedDiff === null ? (
                                        <span className="text-slate-500">Baseline</span>
                                      ) : (
                                        <span
                                          className={`font-bold ${
                                            speedDiff >= 0 ? 'text-emerald-700' : 'text-amber-700'
                                          }`}
                                        >
                                          {speedDiff >= 0 ? '+' : ''}
                                          {speedDiff.toFixed(2)} km/h
                                        </span>
                                      )}
                                    </td>
                                    <td
                                      className="py-2.5 px-3 text-right whitespace-nowrap"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleSelectEntryForMap(run.id, true)}
                                          className={`px-2 py-1 rounded text-[10px] font-sans font-bold cursor-pointer ${
                                            isViewingRoute
                                              ? 'bg-emerald-700 text-white'
                                              : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                                          }`}
                                          title="Open this run polyline in Route Map View"
                                        >
                                          Map Route
                                        </button>
                                        {!isSeed && onRenameRunLog && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setRenamingRunId(run.id);
                                              setRenamingRunDraft(run.routeName);
                                            }}
                                            className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                                            title="Rename run"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        {!isSeed ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setPendingRunDiscardModal({
                                                mode: 'delete_saved',
                                                runId: run.id,
                                                sessionTitle: run.routeName,
                                                sessionMeta: `${formatDateDdMmYyyy(run.dateIso)} · ${(run.distanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(run.durationSeconds)}`,
                                                clipsCount: run.footageClips?.length || 0,
                                              })
                                            }
                                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                            title="Delete recorded run & all data"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        ) : null}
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

                  {/* Per-Location Progressive Speed & Stamina Trend Chart */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm sm:text-base font-bold text-slate-900">
                          {activeLocationGroup.locationName} · Run-by-Run Speed &amp; Stamina Trend
                        </h4>
                        <p className="text-xs text-slate-500">
                          Visualising speed increase and stamina consistency across each session at
                          this location.
                        </p>
                      </div>
                    </div>

                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={locationChartData}
                          margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis
                            dataKey="runLabel"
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
                              const item = payload?.[0]?.payload as
                                | { fullDate?: string }
                                | undefined;
                              return item?.fullDate || '';
                            }}
                            formatter={(value: unknown, name: unknown) => [String(value ?? ''), String(name ?? '')]}
                          />
                          <Line
                            yAxisId="left"
                            type="monotone"
                            dataKey="speedKmh"
                            name="Avg Speed (km/h)"
                            stroke="#16a34a"
                            strokeWidth={2.5}
                            dot={{ r: 4, fill: '#16a34a' }}
                          />
                          <Line
                            yAxisId="right"
                            type="monotone"
                            dataKey="staminaScore"
                            name="Stamina Score"
                            stroke="#0f172a"
                            strokeWidth={2}
                            dot={{ r: 3.5, fill: '#0f172a' }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>


                  {selectedEntryRun && !selectedEntryRun.id.startsWith('seed_run_') && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-5">
                      <SessionFootageGallery
                        clips={selectedEntryRun.footageClips || []}
                        activityType="running"
                        routeName={selectedEntryRun.routeName}
                        userId={currentUserId}
                        routePoints={selectedEntryRun.points}
                        sessionDistanceMeters={selectedEntryRun.distanceMeters}
                        sessionDurationSeconds={selectedEntryRun.durationSeconds}
                        sessionStartedAtIso={selectedEntryRun.startedAtIso}
                        onFocusClipOnMap={handleFocusClipOnMap}
                        onAttachClip={
                          onUpdateRunFootage
                            ? (clip) => {
                                const next = normalizeSessionFootageClips([
                                  ...(selectedEntryRun.footageClips || []),
                                  clip,
                                ]);
                                void onUpdateRunFootage(selectedEntryRun.id, next);
                              }
                            : undefined
                        }
                        onRemoveClip={
                          onUpdateRunFootage
                            ? (clipId) => {
                                const next = (selectedEntryRun.footageClips || []).filter(
                                  (c) => c.id !== clipId
                                );
                                void onUpdateRunFootage(selectedEntryRun.id, next);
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
        isOpen={Boolean(pendingRunDiscardModal)}
        activityType="run"
        mode={pendingRunDiscardModal?.mode || 'delete_saved'}
        sessionTitle={pendingRunDiscardModal?.sessionTitle}
        sessionMeta={pendingRunDiscardModal?.sessionMeta}
        clipsCount={pendingRunDiscardModal?.clipsCount ?? 0}
        onCancel={() => setPendingRunDiscardModal(null)}
        onConfirm={() => {
          if (!pendingRunDiscardModal) return;
          const modalState = pendingRunDiscardModal;
          setPendingRunDiscardModal(null);
          if (modalState.mode === 'discard_live') {
            onHubDiscardRun?.();
          } else if (modalState.runId) {
            if (renamingRunId === modalState.runId) setRenamingRunId(null);
            if (selectedEntryId === modalState.runId) {
              setSelectedEntryId('');
              setActivePinInfo(null);
              setFocusedMapClipId(null);
            }
            void onDeleteRunLog(modalState.runId);
          }
        }}
      />
    </section>
  );

  return mapsApiKey ? (
    <SafeAerobicMapsProvider apiKey={mapsApiKey}>{sectionContent}</SafeAerobicMapsProvider>
  ) : (
    sectionContent
  );
};
