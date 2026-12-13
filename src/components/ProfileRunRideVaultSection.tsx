import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bike,
  Camera,
  Film,
  Gauge,
  MapPin,
  Navigation,
  ShieldCheck,
  Smartphone,
  Timer,
  Trash2,
  Video,
  Zap,
} from 'lucide-react';
import {
  CycleLogEntry,
  RunLogEntry,
  SessionFootageClip,
} from '../types';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { formatDurationHms, formatPaceMinPerKm } from '../utils/runTracking';
import { normalizeSessionFootageClips } from '../utils/sessionFootageStorage';
import {
  LiveSessionFootageRecorder,
  SessionFootageGallery,
} from './LiveSessionFootageRecorder';
import { LiveGpsRouteMap } from './LiveGpsRouteMap';
import { DiscardSessionConfirmModal } from './DiscardSessionConfirmModal';

export interface ProfileRunRideVaultSectionProps {
  selectedClientUid: string;
  selectedClientName: string;
  currentUserUid?: string | null;
  isViewingOwnProfile: boolean;
  bodyweightKg?: number;
  runLogs: RunLogEntry[];
  cycleLogs: CycleLogEntry[];
  onUpdateRunFootage?: (runId: string, clips: SessionFootageClip[]) => Promise<void> | void;
  onUpdateCycleFootage?: (cycleId: string, clips: SessionFootageClip[]) => Promise<void> | void;
  onDeleteRunLog?: (runId: string) => Promise<void> | void;
  onDeleteCycleLog?: (cycleId: string) => Promise<void> | void;
  onNavigateToFitnessTracker?: () => void;
}

type VaultFilterMode = 'all' | 'runs' | 'rides' | 'with_video';

type UnifiedProfileActivityItem =
  | { kind: 'run'; dateIso: string; startedAtIso: string; entry: RunLogEntry }
  | { kind: 'ride'; dateIso: string; startedAtIso: string; entry: CycleLogEntry };

export const ProfileRunRideVaultSection: React.FC<ProfileRunRideVaultSectionProps> = ({
  selectedClientUid,
  selectedClientName,
  currentUserUid,
  isViewingOwnProfile,
  runLogs,
  cycleLogs,
  onUpdateRunFootage,
  onUpdateCycleFootage,
  onDeleteRunLog,
  onDeleteCycleLog,
  onNavigateToFitnessTracker,
}) => {
  const [filterMode, setFilterMode] = useState<VaultFilterMode>('all');
  const [openRecorderSessionId, setOpenRecorderSessionId] = useState<string | null>(null);
  const [openTerrainMapSessionId, setOpenTerrainMapSessionId] = useState<string | null>(null);
  const [focusedVaultClipId, setFocusedVaultClipId] = useState<string | null>(null);
  const [focusedVaultClipNonce, setFocusedVaultClipNonce] = useState<number>(0);
  const [pendingDeleteSession, setPendingDeleteSession] = useState<{
    id: string;
    isRun: boolean;
    routeName: string;
    sessionMeta: string;
    clipsCount: number;
  } | null>(null);

  // Filter runs & rides belonging to this profile (plus personal/local entries when viewing own profile)
  const clientRuns = useMemo(() => {
    const ownIds = new Set<string>([selectedClientUid]);
    if (isViewingOwnProfile) {
      if (currentUserUid) ownIds.add(currentUserUid);
      ownIds.add('collett_personal_user');
      ownIds.add('guest_runner');
    }
    const matched = runLogs.filter(
      (r) => ownIds.has(r.userId) || (isViewingOwnProfile && r.id.startsWith('seed_run_'))
    );
    return matched.length > 0 ? matched : isViewingOwnProfile ? runLogs : [];
  }, [runLogs, selectedClientUid, currentUserUid, isViewingOwnProfile]);

  const clientRides = useMemo(() => {
    const ownIds = new Set<string>([selectedClientUid]);
    if (isViewingOwnProfile) {
      if (currentUserUid) ownIds.add(currentUserUid);
      ownIds.add('collett_personal_user');
      ownIds.add('guest_cyclist');
    }
    const matched = cycleLogs.filter(
      (c) => ownIds.has(c.userId) || (isViewingOwnProfile && c.id.startsWith('seed_cycle_'))
    );
    return matched.length > 0 ? matched : isViewingOwnProfile ? cycleLogs : [];
  }, [cycleLogs, selectedClientUid, currentUserUid, isViewingOwnProfile]);

  const unifiedSessions: UnifiedProfileActivityItem[] = useMemo(() => {
    const combined: UnifiedProfileActivityItem[] = [
      ...clientRuns.map((entry) => ({
        kind: 'run' as const,
        dateIso: entry.dateIso,
        startedAtIso: entry.startedAtIso || entry.dateIso,
        entry,
      })),
      ...clientRides.map((entry) => ({
        kind: 'ride' as const,
        dateIso: entry.dateIso,
        startedAtIso: entry.startedAtIso || entry.dateIso,
        entry,
      })),
    ];
    combined.sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso));
    return combined;
  }, [clientRuns, clientRides]);

  const filteredSessions = useMemo(() => {
    if (filterMode === 'runs') return unifiedSessions.filter((s) => s.kind === 'run');
    if (filterMode === 'rides') return unifiedSessions.filter((s) => s.kind === 'ride');
    if (filterMode === 'with_video') {
      return unifiedSessions.filter((s) => (s.entry.footageClips?.length || 0) > 0);
    }
    return unifiedSessions;
  }, [unifiedSessions, filterMode]);

  const vaultKpis = useMemo(() => {
    const totalRunKm = clientRuns.reduce((sum, r) => sum + r.distanceMeters / 1000, 0);
    const totalRideKm = clientRides.reduce((sum, c) => sum + c.distanceMeters / 1000, 0);
    const totalClips =
      clientRuns.reduce((sum, r) => sum + (r.footageClips?.length || 0), 0) +
      clientRides.reduce((sum, c) => sum + (c.footageClips?.length || 0), 0);
    return {
      runCount: clientRuns.length,
      rideCount: clientRides.length,
      totalRunKm,
      totalRideKm,
      totalClips,
    };
  }, [clientRuns, clientRides]);

  const launchTrackerWithIntent = (intent: 'mobile_run' | 'mobile_ride') => {
    try {
      window.sessionStorage.setItem('jsc_launch_visual_tracker_intent', intent);
    } catch {
      // ignore storage quota
    }
    onNavigateToFitnessTracker?.();
  };

  return (
    <div className="space-y-6">
      {/* Header & Mobile Visual Run/Ride Quick Launch Card */}
      <div className="rounded-2xl border-2 border-slate-900 bg-slate-950 p-5 sm:p-6 text-white shadow-md space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-amber-300 font-bold">
              <Smartphone className="w-3.5 h-3.5" />
              <span>Collett PT Cloud Security Video Vault (Firebase) · Included With All Subscriptions</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-white">
              {selectedClientName}&rsquo;s Recorded Runs, Rides &amp; Live Cloud Security Videos
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-3xl">
              Record outdoor runs and cycles live in real time and sync your feed directly to the{' '}
              <strong>JSC Personal Training Cloud (Firebase)</strong>. Review your GPS route maps, compare recorded times, and replay your stored security footage anytime.
            </p>
          </div>

          {onNavigateToFitnessTracker && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => launchTrackerWithIntent('mobile_run')}
                className="min-h-11 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-sm"
              >
                <Camera className="w-4 h-4" />
                <span>Record Mobile Run</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => launchTrackerWithIntent('mobile_ride')}
                className="min-h-11 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-sm"
              >
                <Video className="w-4 h-4" />
                <span>Record Mobile Ride</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-800 font-mono tabular-nums">
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5">
            <div className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5" />
              <span>Logged Runs</span>
            </div>
            <div className="mt-1 text-lg font-extrabold text-white">
              {vaultKpis.runCount} · {vaultKpis.totalRunKm.toFixed(1)} km
            </div>
          </div>

          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5">
            <div className="text-[10px] uppercase tracking-wider text-sky-400 font-bold flex items-center gap-1.5">
              <Bike className="w-3.5 h-3.5" />
              <span>Logged Rides</span>
            </div>
            <div className="mt-1 text-lg font-extrabold text-white">
              {vaultKpis.rideCount} · {vaultKpis.totalRideKm.toFixed(1)} km
            </div>
          </div>

          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5">
            <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5" />
              <span>Profile Video Clips</span>
            </div>
            <div className="mt-1 text-lg font-extrabold text-white">
              {vaultKpis.totalClips} {vaultKpis.totalClips === 1 ? 'Recording' : 'Recordings'}
            </div>
          </div>

          <div className="rounded-xl bg-slate-900 border border-emerald-500/30 p-3.5">
            <div className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Cloud Security Sync</span>
            </div>
            <div className="mt-1 text-sm font-extrabold text-white">
              Firebase Active
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl border border-slate-200 p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All Sessions (${unifiedSessions.length})` },
              { id: 'runs', label: `Runs (${clientRuns.length})` },
              { id: 'rides', label: `Rides (${clientRides.length})` },
              { id: 'with_video', label: `With Mobile Video (${vaultKpis.totalClips})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`min-h-10 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                filterMode === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-500 px-2">
          Open GPS Route Map or replay Collett PT Cloud security videos on any session
        </span>
      </div>

      {/* Session Cards Grid */}
      {filteredSessions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
          <Camera className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900">
            No Matching Run or Ride Recordings Yet
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Start a Run or Ride on your mobile in the Fitness Tracker and tap Record Live HUD Video or Mobile Camera App to store your visual session right here on your Profile.
          </p>
          {onNavigateToFitnessTracker && (
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => launchTrackerWithIntent('mobile_run')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Start Mobile Visual Run →
              </button>
              <button
                type="button"
                onClick={() => launchTrackerWithIntent('mobile_ride')}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
              >
                Start Mobile Visual Ride →
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {filteredSessions.map((item) => {
            const isRun = item.kind === 'run';
            const entry = item.entry;
            const clips = entry.footageClips || [];
            const isRecorderOpen = openRecorderSessionId === entry.id;
            const canPersistFootage = isRun
              ? Boolean(onUpdateRunFootage) && !entry.id.startsWith('seed_run_')
              : Boolean(onUpdateCycleFootage) && !entry.id.startsWith('seed_cycle_');

            const handleAppendClip = (newClip: SessionFootageClip) => {
              const next = normalizeSessionFootageClips([...clips, newClip]);
              if (isRun && onUpdateRunFootage) {
                void onUpdateRunFootage(entry.id, next);
              } else if (!isRun && onUpdateCycleFootage) {
                void onUpdateCycleFootage(entry.id, next);
              }
            };

            const handleDeleteClip = (clipId: string) => {
              const next = clips.filter((c) => c.id !== clipId);
              if (isRun && onUpdateRunFootage) {
                void onUpdateRunFootage(entry.id, next);
              } else if (!isRun && onUpdateCycleFootage) {
                void onUpdateCycleFootage(entry.id, next);
              }
            };

            return (
              <div
                key={`${item.kind}_${entry.id}`}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3.5">
                  {/* Card Header */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider font-extrabold ${
                            isRun
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              : 'bg-sky-100 text-sky-900 border border-sky-300'
                          }`}
                        >
                          {isRun ? (
                            <>
                              <Navigation className="w-3 h-3" />
                              <span>Run Log</span>
                            </>
                          ) : (
                            <>
                              <Bike className="w-3 h-3" />
                              <span>Ride Log</span>
                            </>
                          )}
                        </span>
                        <span className="text-xs font-mono text-slate-500 tabular-nums">
                          {formatDateDdMmYyyy(entry.dateIso)}
                        </span>
                        {clips.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-300">
                            <Film className="w-3 h-3" />
                            <span>
                              {clips.length} {clips.length === 1 ? 'Video' : 'Videos'}
                            </span>
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mt-1 truncate">
                        {entry.routeName}
                      </h3>
                      {!isRun && (
                        <div className="text-[11px] font-mono text-slate-500">
                          Bike: {(entry as CycleLogEntry).bikeMake} {(entry as CycleLogEntry).bikeModel}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenTerrainMapSessionId((prev) =>
                            prev === entry.id ? null : entry.id
                          )
                        }
                        className={`min-h-9 px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                          openTerrainMapSessionId === entry.id
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800'
                        }`}
                      >
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          {openTerrainMapSessionId === entry.id
                            ? 'Hide Route Map'
                            : 'GPS Route & Clips Map'}
                        </span>
                      </button>

                      {canPersistFootage && (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenRecorderSessionId((prev) =>
                              prev === entry.id ? null : entry.id
                            )
                          }
                          className={`min-h-9 px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                            isRecorderOpen
                              ? 'bg-slate-900 text-white'
                              : isRun
                                ? 'bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-950'
                                : 'bg-sky-50 hover:bg-sky-100 border border-sky-300 text-sky-950'
                          }`}
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>{isRecorderOpen ? 'Hide Recorder' : 'Record Video'}</span>
                        </button>
                      )}

                      {((isRun && onDeleteRunLog && !entry.id.startsWith('seed_run_')) ||
                        (!isRun && onDeleteCycleLog && !entry.id.startsWith('seed_cycle_'))) && (
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDeleteSession({
                              id: entry.id,
                              isRun,
                              routeName: entry.routeName,
                              sessionMeta: `${formatDateDdMmYyyy(entry.dateIso)} · ${(entry.distanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(entry.durationSeconds)}`,
                              clipsCount: clips.length,
                            })
                          }
                          className="min-h-9 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          title={`Delete ${isRun ? 'run' : 'ride'} and all data`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {openTerrainMapSessionId === entry.id && (
                    <LiveGpsRouteMap
                      activityType={isRun ? 'running' : 'cycling'}
                      polylines={
                        entry.points.length >= 2
                          ? [
                              {
                                id: `vault_${entry.id}`,
                                path: entry.points.map((p) => ({ lat: p.lat, lng: p.lng })),
                                strokeColor: isRun ? '#059669' : '#0284c7',
                                strokeWeight: 5,
                                strokeOpacity: 0.95,
                                zIndex: 4,
                              },
                            ]
                          : []
                      }
                      fitPoints={entry.points.map((p) => ({ lat: p.lat, lng: p.lng }))}
                      fitTriggerKey={`vault_${entry.id}`}
                      points={entry.points}
                      distanceMeters={entry.distanceMeters}
                      durationSeconds={entry.durationSeconds}
                      sessionStartedAtIso={entry.startedAtIso}
                      footageClips={clips}
                      startPoint={
                        entry.points.length > 0
                          ? { lat: entry.points[0].lat, lng: entry.points[0].lng, label: 'Start' }
                          : null
                      }
                      endPoint={
                        entry.points.length >= 2
                          ? {
                              lat: entry.points[entry.points.length - 1].lat,
                              lng: entry.points[entry.points.length - 1].lng,
                              label: 'Finish',
                            }
                          : null
                      }
                      focusedClipId={
                        openTerrainMapSessionId === entry.id ? focusedVaultClipId : null
                      }
                      focusClipNonce={focusedVaultClipNonce}
                      heightClassName="h-[340px] sm:h-[380px]"
                    />
                  )}


                  {/* Session Metric Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums text-xs">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                      <div className="text-[10px] uppercase text-slate-500">Distance</div>
                      <div className="font-bold text-slate-900 mt-0.5">
                        {(entry.distanceMeters / 1000).toFixed(2)} km
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                      <div className="text-[10px] uppercase text-slate-500 inline-flex items-center gap-1">
                        <Gauge className="w-3 h-3 text-sky-600" />
                        <span>Avg Speed</span>
                      </div>
                      <div className="font-bold text-slate-900 mt-0.5">
                        {entry.avgSpeedKmh.toFixed(1)} km/h
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                      <div className="text-[10px] uppercase text-slate-500 inline-flex items-center gap-1">
                        <Timer className="w-3 h-3 text-amber-600" />
                        <span>Duration</span>
                      </div>
                      <div className="font-bold text-slate-900 mt-0.5">
                        {formatDurationHms(entry.durationSeconds)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                      <div className="text-[10px] uppercase text-slate-500 inline-flex items-center gap-1">
                        {isRun ? (
                          <>
                            <ArrowUpRight className="w-3 h-3 text-emerald-600" />
                            <span>Pace &amp; Burn</span>
                          </>
                        ) : (
                          <>
                            <Zap className="w-3 h-3 text-indigo-600" />
                            <span>Power &amp; Burn</span>
                          </>
                        )}
                      </div>
                      <div className="font-bold text-slate-900 mt-0.5">
                        {isRun
                          ? `${formatPaceMinPerKm(entry.avgPaceSecPerKm)} · ${entry.caloriesBurned} kcal`
                          : `${(entry as CycleLogEntry).estimatedPowerWatts}W · ${entry.caloriesBurned} kcal`}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mobile Visual Footage Recorder Drawer or Saved Video Gallery */}
                <div className="pt-2 border-t border-slate-100 space-y-3">
                  {isRecorderOpen && canPersistFootage ? (
                    <LiveSessionFootageRecorder
                      activityType={isRun ? 'running' : 'cycling'}
                      userId={currentUserUid || selectedClientUid}
                      routeName={entry.routeName}
                      liveSpeedKmh={entry.avgSpeedKmh}
                      liveDistanceMeters={entry.distanceMeters}
                      elapsedSeconds={entry.durationSeconds}
                      extraTelemetryLabel={
                        isRun
                          ? `${formatPaceMinPerKm(entry.avgPaceSecPerKm)} · ${entry.caloriesBurned} kcal`
                          : `${(entry as CycleLogEntry).estimatedPowerWatts}W · ${(entry as CycleLogEntry).bikeMake}`
                      }
                      weather={entry.weather}
                      points={entry.points}
                      clips={clips}
                      compact={true}
                      titleLabel={`Record Mobile Video for "${entry.routeName}"`}
                      onFocusClipOnMap={(clip) => {
                        setOpenTerrainMapSessionId(entry.id);
                        setFocusedVaultClipId(clip.id);
                        setFocusedVaultClipNonce((n) => n + 1);
                      }}
                      onClipCaptured={handleAppendClip}
                      onRemoveClip={handleDeleteClip}
                    />
                  ) : (
                    <SessionFootageGallery
                      clips={clips}
                      activityType={isRun ? 'running' : 'cycling'}
                      routeName={entry.routeName}
                      userId={currentUserUid || selectedClientUid}
                      compact={true}
                      routePoints={entry.points}
                      sessionDistanceMeters={entry.distanceMeters}
                      sessionDurationSeconds={entry.durationSeconds}
                      sessionStartedAtIso={entry.startedAtIso}
                      onFocusClipOnMap={(clip) => {
                        setOpenTerrainMapSessionId(entry.id);
                        setFocusedVaultClipId(clip.id);
                        setFocusedVaultClipNonce((n) => n + 1);
                      }}
                      onAttachClip={canPersistFootage ? handleAppendClip : undefined}
                      onRemoveClip={canPersistFootage ? handleDeleteClip : undefined}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <DiscardSessionConfirmModal
        isOpen={Boolean(pendingDeleteSession)}
        activityType={pendingDeleteSession?.isRun ? 'run' : 'cycle'}
        mode="delete_saved"
        sessionTitle={pendingDeleteSession?.routeName}
        sessionMeta={pendingDeleteSession?.sessionMeta}
        clipsCount={pendingDeleteSession?.clipsCount ?? 0}
        onCancel={() => setPendingDeleteSession(null)}
        onConfirm={() => {
          if (!pendingDeleteSession) return;
          const target = pendingDeleteSession;
          setPendingDeleteSession(null);
          if (openRecorderSessionId === target.id) setOpenRecorderSessionId(null);
          if (openTerrainMapSessionId === target.id) setOpenTerrainMapSessionId(null);
          if (target.isRun) {
            void onDeleteRunLog?.(target.id);
          } else {
            void onDeleteCycleLog?.(target.id);
          }
        }}
      />
    </div>
  );
};
