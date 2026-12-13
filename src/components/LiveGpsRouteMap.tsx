import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  APIProviderContext,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Clock, MapPin, Video } from 'lucide-react';
import { RunCoordinatePoint, SessionFootageClip } from '../types';
import { formatDurationHms } from '../utils/runTracking';
import {
  createFootageObjectUrl,
  formatFootageSourceLabel,
  formatSessionElapsedStamp,
  ResolvedClipMapPlacement,
  resolveClipMapPlacement,
} from '../utils/sessionFootageStorage';

export interface LiveGpsPolylineSpec {
  id: string;
  path: Array<{ lat: number; lng: number }>;
  strokeColor: string;
  strokeWeight: number;
  strokeOpacity: number;
  zIndex: number;
  dashed?: boolean;
  onClick?: (clickedAt?: { lat: number; lng: number }) => void;
}

export interface LiveGpsPinInfo {
  id: string;
  title: string;
  subtitle: string;
  position: { lat: number; lng: number };
}

export interface LiveGpsRouteMapProps {
  activityType: 'running' | 'cycling';
  polylines: LiveGpsPolylineSpec[];
  fitPoints: Array<{ lat: number; lng: number }>;
  fitTriggerKey?: string;
  startPoint?: { lat: number; lng: number; label?: string } | null;
  endPoint?: { lat: number; lng: number; label?: string } | null;
  liveHeadPoint?: { lat: number; lng: number; label?: string } | null;
  defaultCenter?: { lat: number; lng: number };
  mapPickTarget?: 'start' | 'end' | null;
  onMapClickLatLng?: (lat: number, lng: number) => void;
  activePinInfo?: LiveGpsPinInfo | null;
  onClosePinInfo?: () => void;
  points?: RunCoordinatePoint[];
  distanceMeters?: number;
  durationSeconds?: number;
  sessionStartedAtIso?: string;
  footageClips?: SessionFootageClip[];
  focusedClipId?: string | null;
  focusClipNonce?: number;
  mapsApiKey?: string;
  heightClassName?: string;
}

interface MappedClipEntry {
  clip: SessionFootageClip;
  placement: ResolvedClipMapPlacement;
}

let cachedLiveMapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
let pendingLiveMapsPromise: Promise<string> | null = null;

function fetchRuntimeMapsKeyOnce(): Promise<string> {
  if (cachedLiveMapsApiKey) return Promise.resolve(cachedLiveMapsApiKey);
  if (!pendingLiveMapsPromise) {
    pendingLiveMapsPromise = fetch('/api/maps-config')
      .then((res) => (res.ok ? res.json() : { apiKey: '' }))
      .then((payload: { apiKey?: string }) => {
        const key = typeof payload?.apiKey === 'string' ? payload.apiKey.trim() : '';
        if (key) cachedLiveMapsApiKey = key;
        return cachedLiveMapsApiKey;
      })
      .catch(() => '');
  }
  return pendingLiveMapsPromise;
}

const CanvasRouteFallback: React.FC<{
  polylines: LiveGpsPolylineSpec[];
  startPoint?: { lat: number; lng: number; label?: string } | null;
  endPoint?: { lat: number; lng: number; label?: string } | null;
  liveHeadPoint?: { lat: number; lng: number; label?: string } | null;
  heightClassName: string;
}> = ({ polylines, startPoint, endPoint, liveHeadPoint, heightClassName }) => {
  const allPts = useMemo(() => {
    const pts: Array<{ lat: number; lng: number }> = [];
    polylines.forEach((p) => p.path.forEach((pt) => pts.push(pt)));
    if (startPoint) pts.push({ lat: startPoint.lat, lng: startPoint.lng });
    if (endPoint) pts.push({ lat: endPoint.lat, lng: endPoint.lng });
    if (liveHeadPoint) pts.push({ lat: liveHeadPoint.lat, lng: liveHeadPoint.lng });
    return pts;
  }, [polylines, startPoint, endPoint, liveHeadPoint]);

  const bounds = useMemo(() => {
    if (allPts.length === 0) return null;
    const lats = allPts.map((p) => p.lat);
    const lngs = allPts.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    return {
      minLat,
      maxLat,
      minLng,
      maxLng,
      latSpan: Math.max(0.002, maxLat - minLat),
      lngSpan: Math.max(0.002, maxLng - minLng),
    };
  }, [allPts]);

  const toSvgCoord = (pt: { lat: number; lng: number }) => {
    if (!bounds) return { x: 200, y: 120 };
    const x = 36 + ((pt.lng - bounds.minLng) / bounds.lngSpan) * 328;
    const y = 204 - ((pt.lat - bounds.minLat) / bounds.latSpan) * 168;
    return { x, y };
  };

  return (
    <div
      className={`${heightClassName} w-full rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between p-4`}
    >
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span className="font-semibold inline-flex items-center gap-1.5 text-slate-800">
          <MapPin className="w-3.5 h-3.5 text-emerald-600" />
          <span>GPS Route &amp; Ghost Comparison Trace</span>
        </span>
        <span className="font-mono text-[11px] text-slate-500">
          {allPts.length} waypoints
        </span>
      </div>

      <div className="flex-1 flex items-center justify-center min-h-0 py-2">
        {allPts.length >= 1 ? (
          <svg viewBox="0 0 400 240" className="w-full h-full max-h-64 rounded-lg bg-white border border-slate-200">
            <defs>
              <pattern id="gps-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#f1f5f9" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="400" height="240" fill="url(#gps-grid)" />
            {polylines.map((poly) => {
              if (poly.path.length < 2) return null;
              const d = poly.path
                .map((pt, idx) => {
                  const c = toSvgCoord(pt);
                  return `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
                })
                .join(' ');
              return (
                <path
                  key={poly.id}
                  d={d}
                  fill="none"
                  stroke={poly.strokeColor}
                  strokeWidth={poly.strokeWeight}
                  strokeOpacity={poly.strokeOpacity}
                  strokeDasharray={poly.dashed ? '6 5' : undefined}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}
            {startPoint && (
              <g transform={`translate(${toSvgCoord(startPoint).x}, ${toSvgCoord(startPoint).y})`}>
                <circle r="7" fill="#059669" stroke="#ffffff" strokeWidth="2" />
                <text y="3" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="bold">
                  S
                </text>
              </g>
            )}
            {endPoint && (
              <g transform={`translate(${toSvgCoord(endPoint).x}, ${toSvgCoord(endPoint).y})`}>
                <circle r="7" fill="#0f172a" stroke="#ffffff" strokeWidth="2" />
                <text y="3" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="bold">
                  F
                </text>
              </g>
            )}
            {liveHeadPoint && (
              <g
                transform={`translate(${toSvgCoord(liveHeadPoint).x}, ${toSvgCoord(liveHeadPoint).y})`}
              >
                <circle r="7" fill="#f59e0b" stroke="#0f172a" strokeWidth="2" />
              </g>
            )}
          </svg>
        ) : (
          <div className="text-xs text-slate-500">Waiting for GPS coordinates…</div>
        )}
      </div>

      <div className="text-[11px] text-slate-500 text-center">
        Interactive Google Map renders automatically when a Maps API key is configured.
      </div>
    </div>
  );
};

function SelfContainedLiveMapsProvider({
  explicitKey,
  polylines,
  startPoint,
  endPoint,
  liveHeadPoint,
  heightClassName,
  children,
}: {
  explicitKey?: string;
  polylines: LiveGpsPolylineSpec[];
  startPoint?: { lat: number; lng: number; label?: string } | null;
  endPoint?: { lat: number; lng: number; label?: string } | null;
  liveHeadPoint?: { lat: number; lng: number; label?: string } | null;
  heightClassName: string;
  children: React.ReactNode;
}) {
  const existingCtx = useContext(APIProviderContext);
  const [resolvedKey, setResolvedKey] = useState<string>(
    () => (explicitKey || cachedLiveMapsApiKey || '').trim()
  );
  const [checkedKey, setCheckedKey] = useState<boolean>(
    () => Boolean(existingCtx || explicitKey || cachedLiveMapsApiKey)
  );

  useEffect(() => {
    if (existingCtx) {
      setCheckedKey(true);
      return;
    }
    if (explicitKey && explicitKey.trim()) {
      setResolvedKey(explicitKey.trim());
      setCheckedKey(true);
      return;
    }
    let active = true;
    void fetchRuntimeMapsKeyOnce().then((k) => {
      if (!active) return;
      setResolvedKey(k);
      setCheckedKey(true);
    });
    return () => {
      active = false;
    };
  }, [existingCtx, explicitKey]);

  if (existingCtx) {
    return <>{children}</>;
  }
  if (!checkedKey) {
    return (
      <div
        className={`${heightClassName} w-full flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-500`}
      >
        Initialising GPS Route Map…
      </div>
    );
  }
  if (!resolvedKey) {
    return (
      <CanvasRouteFallback
        polylines={polylines}
        startPoint={startPoint}
        endPoint={endPoint}
        liveHeadPoint={liveHeadPoint}
        heightClassName={heightClassName}
      />
    );
  }
  return (
    <APIProvider apiKey={resolvedKey} version="weekly">
      {children}
    </APIProvider>
  );
}

const PolylineOverlayAndBoundsSync: React.FC<{
  polylines: LiveGpsPolylineSpec[];
  fitPoints: Array<{ lat: number; lng: number }>;
  fitTriggerKey?: string;
  focusedTarget: { lat: number; lng: number; zoom?: number; nonce: number } | null;
}> = ({ polylines, fitPoints, fitTriggerKey, focusedTarget }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');
  const renderedPolysRef = useRef<Array<{ setMap: (m: unknown) => void }>>([]);
  const lastFitSigRef = useRef<string>('');

  useEffect(() => {
    if (!map || !mapsLib) return;

    renderedPolysRef.current.forEach((p) => p.setMap(null));
    renderedPolysRef.current = [];

    const cleanups: Array<() => void> = [];

    for (const spec of polylines) {
      if (!spec.path || spec.path.length < 2) continue;

      const polyOptions: NonNullable<ConstructorParameters<typeof mapsLib.Polyline>[0]> = {
        path: spec.path,
        geodesic: true,
        strokeColor: spec.strokeColor,
        strokeOpacity: spec.dashed ? 0 : spec.strokeOpacity,
        strokeWeight: spec.strokeWeight,
        zIndex: spec.zIndex,
        clickable: Boolean(spec.onClick),
      };

      if (spec.dashed) {
        polyOptions.icons = [
          {
            icon: {
              path: 'M 0,-1 0,1',
              strokeOpacity: spec.strokeOpacity || 0.75,
              strokeColor: spec.strokeColor,
              scale: Math.max(2.5, spec.strokeWeight),
            },
            offset: '0',
            repeat: '16px',
          },
        ];
      }

      const poly = new mapsLib.Polyline(polyOptions);
      poly.setMap(map);
      renderedPolysRef.current.push(poly);

      if (spec.onClick) {
        const listener = poly.addListener(
          'click',
          (ev: { latLng?: { lat: () => number; lng: () => number } }) => {
            const clickedAt = ev?.latLng
              ? { lat: ev.latLng.lat(), lng: ev.latLng.lng() }
              : undefined;
            spec.onClick?.(clickedAt);
          }
        );
        cleanups.push(() => listener.remove());
      }
    }

    return () => {
      cleanups.forEach((fn) => fn());
      renderedPolysRef.current.forEach((p) => p.setMap(null));
      renderedPolysRef.current = [];
    };
  }, [map, mapsLib, polylines]);

  useEffect(() => {
    if (!map || !coreLib || fitPoints.length === 0) return;
    const first = fitPoints[0];
    const last = fitPoints[fitPoints.length - 1];
    const sig = `${fitTriggerKey || 'auto'}:${fitPoints.length}:${first.lat.toFixed(4)},${first.lng.toFixed(4)}:${last.lat.toFixed(4)},${last.lng.toFixed(4)}`;
    if (sig === lastFitSigRef.current) return;
    lastFitSigRef.current = sig;

    if (fitPoints.length === 1) {
      map.panTo(first);
      map.setZoom(15);
      return;
    }

    const bounds = new coreLib.LatLngBounds();
    fitPoints.forEach((pt) => bounds.extend(pt));
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, 48);
    }
  }, [map, coreLib, fitPoints, fitTriggerKey]);

  useEffect(() => {
    if (!map || !focusedTarget) return;
    map.panTo({ lat: focusedTarget.lat, lng: focusedTarget.lng });
    if (focusedTarget.zoom) {
      map.setZoom(focusedTarget.zoom);
    }
  }, [map, focusedTarget]);

  return null;
};

export const LiveGpsRouteMap: React.FC<LiveGpsRouteMapProps> = ({
  polylines,
  fitPoints,
  fitTriggerKey,
  startPoint,
  endPoint,
  liveHeadPoint,
  defaultCenter = { lat: 52.2785, lng: -0.598 },
  mapPickTarget = null,
  onMapClickLatLng,
  activePinInfo = null,
  onClosePinInfo,
  points = [],
  distanceMeters = 1000,
  durationSeconds = 300,
  sessionStartedAtIso,
  footageClips = [],
  focusedClipId = null,
  focusClipNonce = 0,
  mapsApiKey,
  heightClassName = 'h-[360px] sm:h-[420px]',
}) => {
  const [openClipId, setOpenClipId] = useState<string | null>(null);
  const [openClipVideoUrl, setOpenClipVideoUrl] = useState<string | null>(null);
  const [loadingClipVideo, setLoadingClipVideo] = useState<boolean>(false);
  const [clipMissingBlobMsg, setClipMissingBlobMsg] = useState<string | null>(null);
  const [focusedTarget, setFocusedTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    nonce: number;
  } | null>(null);

  const mappedClips = useMemo<MappedClipEntry[]>(() => {
    if (!Array.isArray(footageClips) || footageClips.length === 0) return [];
    const list: MappedClipEntry[] = [];
    footageClips.forEach((clip, idx) => {
      const placement = resolveClipMapPlacement(
        clip,
        points,
        distanceMeters,
        durationSeconds,
        sessionStartedAtIso,
        idx,
        footageClips.length
      );
      if (placement) {
        list.push({ clip, placement });
      }
    });
    return list;
  }, [footageClips, points, distanceMeters, durationSeconds, sessionStartedAtIso]);

  useEffect(() => {
    let cancelled = false;

    if (!openClipId) {
      setOpenClipVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setClipMissingBlobMsg(null);
      setLoadingClipVideo(false);
      return;
    }

    setLoadingClipVideo(true);
    setClipMissingBlobMsg(null);

    void createFootageObjectUrl(openClipId).then((url) => {
      if (cancelled) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      setLoadingClipVideo(false);
      setOpenClipVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      if (!url) {
        setClipMissingBlobMsg(
          'Clip video blob is stored locally on the original recording device browser.'
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [openClipId]);

  useEffect(() => {
    if (!focusedClipId) return;
    const found = mappedClips.find((m) => m.clip.id === focusedClipId);
    if (!found) return;
    setOpenClipId(found.clip.id);
    setFocusedTarget({
      lat: found.placement.lat,
      lng: found.placement.lng,
      zoom: 17,
      nonce: Date.now() + focusClipNonce,
    });
  }, [focusedClipId, focusClipNonce, mappedClips]);

  const openClipEntry: MappedClipEntry | null = useMemo(() => {
    if (!openClipId) return null;
    return mappedClips.find((m) => m.clip.id === openClipId) || null;
  }, [openClipId, mappedClips]);

  return (
    <div className="space-y-2">
      {mapPickTarget && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] font-semibold text-indigo-950">
          Tap anywhere on the route map below to place your{' '}
          <span className="underline">{mapPickTarget === 'start' ? 'START' : 'FINISH'}</span>{' '}
          marker.
        </div>
      )}

      <div className={`${heightClassName} w-full relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100`}>
        <SelfContainedLiveMapsProvider
          explicitKey={mapsApiKey}
          polylines={polylines}
          startPoint={startPoint}
          endPoint={endPoint}
          liveHeadPoint={liveHeadPoint}
          heightClassName={heightClassName}
        >
          <GoogleMap
            defaultCenter={startPoint || defaultCenter}
            defaultZoom={14}
            mapId="DEMO_MAP_ID"
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={true}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={(ev) => {
              if (mapPickTarget && onMapClickLatLng && ev.detail.latLng) {
                onMapClickLatLng(ev.detail.latLng.lat, ev.detail.latLng.lng);
              }
            }}
            className="h-full w-full"
          >
            <PolylineOverlayAndBoundsSync
              polylines={polylines}
              fitPoints={fitPoints}
              fitTriggerKey={fitTriggerKey}
              focusedTarget={focusedTarget}
            />

            {startPoint && (
              <AdvancedMarker
                position={{ lat: startPoint.lat, lng: startPoint.lng }}
                title={startPoint.label || 'Route Start'}
                zIndex={30}
              >
                <Pin background="#059669" borderColor="#064e3b" glyphColor="#ffffff">
                  S
                </Pin>
              </AdvancedMarker>
            )}

            {endPoint && (
              <AdvancedMarker
                position={{ lat: endPoint.lat, lng: endPoint.lng }}
                title={endPoint.label || 'Route Finish'}
                zIndex={30}
              >
                <Pin background="#0f172a" borderColor="#020617" glyphColor="#ffffff">
                  F
                </Pin>
              </AdvancedMarker>
            )}

            {liveHeadPoint && (
              <AdvancedMarker
                position={{ lat: liveHeadPoint.lat, lng: liveHeadPoint.lng }}
                title={liveHeadPoint.label || 'Live GPS Position'}
                zIndex={45}
              >
                <div className="flex items-center gap-1 rounded-md border-2 border-white bg-amber-500 px-2 py-0.5 font-mono text-[10px] font-extrabold text-slate-950 shadow-md">
                  <span className="h-2 w-2 rounded-xs bg-slate-950" />
                  <span>LIVE</span>
                </div>
              </AdvancedMarker>
            )}

            {mappedClips.map(({ clip, placement }) => {
              const isOpened = openClipId === clip.id;
              const stamp = formatSessionElapsedStamp(placement.sessionElapsedSeconds);
              return (
                <AdvancedMarker
                  key={`clip-pin-${clip.id}`}
                  position={{ lat: placement.lat, lng: placement.lng }}
                  zIndex={isOpened ? 65 : 55}
                  onClick={() => setOpenClipId((prev) => (prev === clip.id ? null : clip.id))}
                >
                  <div
                    className={`flex items-center gap-1 rounded-lg border-2 px-2 py-1 font-mono text-[10px] font-extrabold shadow-md transition-transform cursor-pointer tabular-nums whitespace-nowrap ${
                      isOpened
                        ? 'scale-110 border-white bg-rose-600 text-white ring-2 ring-rose-300'
                        : 'border-white bg-slate-950 text-white hover:bg-rose-600'
                    }`}
                    title={`${clip.label} · Recorded @${stamp}`}
                  >
                    <Video className="h-3 w-3 text-amber-300" />
                    <span>@{stamp}</span>
                  </div>
                </AdvancedMarker>
              );
            })}

            {activePinInfo && !openClipEntry && (
              <InfoWindow
                position={activePinInfo.position}
                onCloseClick={() => onClosePinInfo?.()}
              >
                <div className="max-w-xs space-y-1 p-0.5 text-slate-900">
                  <p className="text-xs font-bold text-slate-900">{activePinInfo.title}</p>
                  <p className="text-[11px] text-slate-600">{activePinInfo.subtitle}</p>
                </div>
              </InfoWindow>
            )}

            {openClipEntry && (
              <InfoWindow
                position={{
                  lat: openClipEntry.placement.lat,
                  lng: openClipEntry.placement.lng,
                }}
                pixelOffset={[0, -28]}
                onCloseClick={() => setOpenClipId(null)}
              >
                <div className="w-64 sm:w-72 space-y-2 p-0.5 text-slate-900">
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                        <Clock className="h-2.5 w-2.5 text-amber-300" />@
                        {formatSessionElapsedStamp(openClipEntry.placement.sessionElapsedSeconds)}
                      </span>
                      <span className="font-mono text-[10px] font-semibold text-slate-600 tabular-nums">
                        Km {openClipEntry.placement.kmIndex} ·{' '}
                        {formatDurationHms(openClipEntry.clip.durationSeconds)}
                      </span>
                    </div>
                    <p className="truncate text-xs font-bold text-slate-900">
                      {openClipEntry.clip.label}
                    </p>
                  </div>

                  {loadingClipVideo ? (
                    <div className="flex h-36 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-medium text-slate-300">
                      Loading clip playback…
                    </div>
                  ) : openClipVideoUrl ? (
                    <video
                      src={openClipVideoUrl}
                      controls
                      autoPlay
                      playsInline
                      className="max-h-48 w-full rounded-lg bg-black"
                    />
                  ) : (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                      {clipMissingBlobMsg ||
                        'Video file stored locally on the recording browser.'}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>{formatFootageSourceLabel(openClipEntry.clip.source)}</span>
                    {typeof openClipEntry.placement.speedKmhAtCapture === 'number' && (
                      <span className="font-mono font-semibold text-slate-700 tabular-nums">
                        {openClipEntry.placement.speedKmhAtCapture.toFixed(1)} km/h
                      </span>
                    )}
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </SelfContainedLiveMapsProvider>
      </div>

      {mappedClips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-1 text-[11px]">
          <span className="font-semibold text-slate-700">Recorded Clip Pins:</span>
          {mappedClips.map(({ clip, placement }) => (
            <button
              key={`quick-clip-${clip.id}`}
              type="button"
              onClick={() => {
                setOpenClipId(clip.id);
                setFocusedTarget({
                  lat: placement.lat,
                  lng: placement.lng,
                  zoom: 17,
                  nonce: Date.now(),
                });
              }}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                openClipId === clip.id
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <Video className="h-2.5 w-2.5 text-rose-500" />
              <span>
                @{formatSessionElapsedStamp(placement.sessionElapsedSeconds)} (Km{' '}
                {placement.kmIndex})
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
