import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { KmUndulationSpeedD3Chart } from './KmUndulationSpeedD3Chart';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Gauge,
  Maximize2,
  Minimize2,
  Mountain,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Timer,
  TrendingUp,
  Video,
  Zap,
} from 'lucide-react';
import {
  BLUEPRINT_CONSTRAINTS,
  RunCoordinatePoint,
  RunKmSplit,
  sanitizeId,
  SessionFootageClip,
} from '../types';
import { formatDurationHms, formatPaceMinPerKm } from '../utils/runTracking';
import {
  buildRouteUndulationTelemetry,
  enrichPointsWithDemElevations,
  PerKmUndulationCorrelation,
  RouteUndulationSampleNode,
} from '../utils/routeUndulationTelemetry';
import {
  formatBytesReadable,
  pickSupportedVideoMimeType,
  saveFootageBlob,
} from '../utils/sessionFootageStorage';

export interface Route3dUndulationViewerProps {
  activityType: 'running' | 'cycling';
  routeName: string;
  subtitle?: string;
  points: RunCoordinatePoint[];
  distanceMeters: number;
  durationSeconds: number;
  splits?: RunKmSplit[];
  avgPowerWatts?: number;
  caloriesBurned?: number;
  bodyweightKg?: number;
  isLiveRecording?: boolean;
  initialSelectedKmIndex?: number | null;
  initialAutoRotate?: boolean;
  userId?: string | null;
  onCapture3dClip?: (clip: SessionFootageClip) => void;
}

type ColorEncodingMode = 'grade' | 'speed';
type CameraPresetKey = 'overview' | 'side_profile' | 'top_plan' | 'chase_pov' | 'selected_km';

const SOFTWARE_GL_REGEX = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;

function detectSoftwareWebGL(): { supported: boolean; isSoftwareGl: boolean } {
  if (typeof document === 'undefined') {
    return { supported: false, isSoftwareGl: true };
  }
  const probeCanvas = document.createElement('canvas');
  const gl =
    (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
    (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
  if (!gl) {
    return { supported: false, isSoftwareGl: true };
  }
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const rendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
  const isSoftwareGl = SOFTWARE_GL_REGEX.test(rendererName);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { supported: true, isSoftwareGl };
}

/**
 * Fires `cb` only after the previous draw call has actually retired in software
 * or hardware rasterizers, preventing CPU event-starvation on SwiftShader/llvmpipe.
 */
function afterDraw(renderer: THREE.WebGLRenderer, isSoftwareGl: boolean, cb: () => void): number | null {
  if (!isSoftwareGl) {
    return window.requestAnimationFrame(cb);
  }
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (typeof gl.fenceSync === 'function') {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (sync) {
      let timerId = 0;
      const poll = () => {
        if (gl.isContextLost()) {
          return;
        }
        const status = gl.clientWaitSync(sync, 0, 0);
        if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
          gl.deleteSync(sync);
          cb();
        } else {
          timerId = window.setTimeout(poll, 4);
        }
      };
      timerId = window.setTimeout(poll, 4);
      return timerId;
    }
  }
  return window.setTimeout(cb, 16);
}

function mapGradeToColor(gradePct: number, out: THREE.Color): void {
  const clamped = Math.max(-8, Math.min(8, gradePct));
  if (clamped < -3.5) {
    const t = Math.min(1, (-clamped - 3.5) / 4.5);
    out.setRGB(0.05 * (1 - t) + 0.08 * t, 0.68 * (1 - t) + 0.78 * t, 0.56 * (1 - t) + 0.96 * t);
  } else if (clamped < -0.9) {
    const t = (-clamped - 0.9) / 2.6;
    out.setRGB(0.22 * (1 - t) + 0.05 * t, 0.62 * (1 - t) + 0.68 * t, 0.78 * (1 - t) + 0.56 * t);
  } else if (clamped <= 0.9) {
    const t = (clamped + 0.9) / 1.8;
    out.setRGB(0.24 + t * 0.18, 0.58 + t * 0.06, 0.84 - t * 0.28);
  } else if (clamped <= 3.8) {
    const t = (clamped - 0.9) / 2.9;
    out.setRGB(0.42 * (1 - t) + 0.96 * t, 0.64 * (1 - t) + 0.58 * t, 0.56 * (1 - t) + 0.12 * t);
  } else {
    const t = Math.min(1, (clamped - 3.8) / 4.2);
    out.setRGB(0.96 * (1 - t) + 0.94 * t, 0.58 * (1 - t) + 0.22 * t, 0.12 * (1 - t) + 0.26 * t);
  }
}

function mapSpeedToColor(
  speedKmh: number,
  minSpeedKmh: number,
  maxSpeedKmh: number,
  out: THREE.Color
): void {
  const span = Math.max(0.5, maxSpeedKmh - minSpeedKmh);
  const t = Math.max(0, Math.min(1, (speedKmh - minSpeedKmh) / span));
  if (t < 0.5) {
    const u = t * 2;
    out.setRGB(0.92 * (1 - u) + 0.16 * u, 0.36 * (1 - u) + 0.72 * u, 0.22 * (1 - u) + 0.88 * u);
  } else {
    const u = (t - 0.5) * 2;
    out.setRGB(0.16 * (1 - u) + 0.12 * u, 0.72 * (1 - u) + 0.92 * u, 0.88 * (1 - u) + 0.54 * u);
  }
}

function createSignCanvasTexture(
  renderer: THREE.WebGLRenderer,
  primaryText: string,
  secondaryText: string,
  bgHex: string,
  accentHex: string,
  tertiaryText?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = tertiaryText ? 148 : 118;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const r = 18;
    ctx.fillStyle = bgHex;
    ctx.beginPath();
    ctx.moveTo(r, 6);
    ctx.lineTo(canvas.width - r, 6);
    ctx.quadraticCurveTo(canvas.width - 6, 6, canvas.width - 6, r);
    ctx.lineTo(canvas.width - 6, canvas.height - r);
    ctx.quadraticCurveTo(canvas.width - 6, canvas.height - 6, canvas.width - r, canvas.height - 6);
    ctx.lineTo(r, canvas.height - 6);
    ctx.quadraticCurveTo(6, canvas.height - 6, 6, canvas.height - r);
    ctx.lineTo(6, r);
    ctx.quadraticCurveTo(6, 6, r, 6);
    ctx.closePath();
    ctx.fill();

    ctx.lineWidth = 5;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 32px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(primaryText, canvas.width / 2, tertiaryText ? 36 : 42);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(secondaryText, canvas.width / 2, tertiaryText ? 76 : 82);

    if (tertiaryText) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(tertiaryText, canvas.width / 2, 114);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    const disposeSingleMat = (m: THREE.Material) => {
      const std = m as THREE.MeshStandardMaterial;
      if (std.map) std.map.dispose();
      if (std.emissiveMap) std.emissiveMap.dispose();
      m.dispose();
    };
    if (Array.isArray(mat)) {
      mat.forEach(disposeSingleMat);
    } else if (mat) {
      disposeSingleMat(mat);
    }
  });
}

export const Route3dUndulationViewer: React.FC<Route3dUndulationViewerProps> = ({
  activityType,
  routeName,
  subtitle,
  points,
  distanceMeters,
  durationSeconds,
  splits,
  avgPowerWatts,
  caloriesBurned,
  bodyweightKg = 76,
  isLiveRecording = false,
  initialSelectedKmIndex = null,
  initialAutoRotate = false,
  userId,
  onCapture3dClip,
}) => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);

  const [enrichedPoints, setEnrichedPoints] = useState<RunCoordinatePoint[]>(points);
  const [verticalExaggeration, setVerticalExaggeration] = useState<number>(3);
  const [colorMode, setColorMode] = useState<ColorEncodingMode>('speed');
  const [selectedKmIndex, setSelectedKmIndex] = useState<number | null>(initialSelectedKmIndex);
  const [scrubProgress, setScrubProgress] = useState<number>(0);
  const [isPlayingFlyAlong, setIsPlayingFlyAlong] = useState<boolean>(false);
  const [isAutoRotating, setIsAutoRotating] = useState<boolean>(initialAutoRotate);
  const [isChaseCam, setIsChaseCam] = useState<boolean>(false);
  const [isExpandedTheater, setIsExpandedTheater] = useState<boolean>(false);
  const [isControlsCollapsed, setIsControlsCollapsed] = useState<boolean>(false);
  const [webglAvailable, setWebglAvailable] = useState<boolean>(true);
  const [isRecording3dClip, setIsRecording3dClip] = useState<boolean>(false);
  const [recording3dSecs, setRecording3dSecs] = useState<number>(0);
  const [clipSavedBanner, setClipSavedBanner] = useState<string | null>(null);

  const recorder3dRef = useRef<MediaRecorder | null>(null);
  const recorder3dTimerRef = useRef<number | null>(null);
  const recorder3dStartMsRef = useRef<number>(0);

  // Enrich coordinates with real SRTM/Copernicus DEM terrain elevations if GPS altitude was omitted
  const pointsFingerprint = useMemo(() => {
    if (!points || points.length === 0) return 'empty';
    const first = points[0];
    const last = points[points.length - 1];
    const hasAlts = points.filter((p) => typeof p.altitudeMeters === 'number').length;
    return `${points.length}_${first.lat.toFixed(5)},${first.lng.toFixed(5)}_${last.lat.toFixed(
      5
    )},${last.lng.toFixed(5)}_${hasAlts}`;
  }, [points]);

  useEffect(() => {
    let cancelled = false;
    setEnrichedPoints(points);
    if (!points || points.length < 2) return;

    void enrichPointsWithDemElevations(points).then((res) => {
      if (!cancelled && res.points.length >= 2) {
        setEnrichedPoints(res.points);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pointsFingerprint, points]);

  const telemetry = useMemo(
    () =>
      buildRouteUndulationTelemetry({
        activityType,
        routeName,
        points: enrichedPoints,
        distanceMeters,
        durationSeconds,
        splits,
        avgPowerWatts,
        caloriesBurned,
        bodyweightKg,
      }),
    [
      activityType,
      routeName,
      enrichedPoints,
      distanceMeters,
      durationSeconds,
      splits,
      avgPowerWatts,
      caloriesBurned,
      bodyweightKg,
    ]
  );

  // Reset scrubber when switching routes
  const routeSwitchKey = `${routeName}_${telemetry.summary.totalDistanceM}_${telemetry.summary.totalDurationSeconds}`;
  useEffect(() => {
    setSelectedKmIndex(initialSelectedKmIndex ?? null);
    setScrubProgress(isLiveRecording ? 1 : 0);
    setIsPlayingFlyAlong(false);
  }, [routeSwitchKey, isLiveRecording, initialSelectedKmIndex]);

  const activeNode: RouteUndulationSampleNode = useMemo(() => {
    const idx = Math.max(
      0,
      Math.min(
        telemetry.nodes.length - 1,
        Math.round(scrubProgress * (telemetry.nodes.length - 1))
      )
    );
    return telemetry.nodes[idx] || telemetry.nodes[0];
  }, [telemetry.nodes, scrubProgress]);

  const activeKmRow: PerKmUndulationCorrelation | null = useMemo(() => {
    const targetKm = selectedKmIndex ?? activeNode?.kmIndex ?? 1;
    return (
      telemetry.kmCorrelations.find((k) => k.kmIndex === targetKm) ||
      telemetry.kmCorrelations[0] ||
      null
    );
  }, [telemetry.kmCorrelations, selectedKmIndex, activeNode]);

  // Imperative Three.js controller refs so React state updates never recreate the WebGL context
  const sceneApiRef = useRef<{
    applyCameraPreset: (preset: CameraPresetKey, kmIdx?: number | null) => void;
    updateScrubberCursor: (progress: number) => void;
    getCanvasElement: () => HTMLCanvasElement | null;
    requestRender: () => void;
  } | null>(null);

  const scrubProgressRef = useRef<number>(scrubProgress);
  scrubProgressRef.current = scrubProgress;

  const isPlayingRef = useRef<boolean>(isPlayingFlyAlong);
  isPlayingRef.current = isPlayingFlyAlong;

  const isAutoRotatingRef = useRef<boolean>(isAutoRotating);
  isAutoRotatingRef.current = isAutoRotating;

  const isChaseCamRef = useRef<boolean>(isChaseCam);
  isChaseCamRef.current = isChaseCam;

  useEffect(() => {
    sceneApiRef.current?.requestRender();
  }, [isAutoRotating, isChaseCam, isExpandedTheater]);

  const onSelectKmFrom3dRef = useRef<(kmIdx: number) => void>(() => {});
  onSelectKmFrom3dRef.current = (kmIdx: number) => {
    setIsChaseCam(false);
    setSelectedKmIndex((prev) => (prev === kmIdx ? null : kmIdx));
    const row = telemetry.kmCorrelations.find((r) => r.kmIndex === kmIdx);
    if (row && telemetry.summary.totalDistanceKm > 0) {
      const midKm = (row.startDistKm + row.endDistKm) * 0.5;
      setScrubProgress(Math.max(0, Math.min(1, midKm / telemetry.summary.totalDistanceKm)));
    }
  };

  // Three.js WebGL initialization
  const threeCtxRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    routeRoot: THREE.Group;
    athletePod: THREE.Group;
    athleteDropLine: THREE.Line;
    billboardMeshes: THREE.Object3D[];
    kmHitTargets: Array<{ mesh: THREE.Object3D; kmIndex: number }>;
    curvePointsWorld: THREE.Vector3[];
    baseFloorY: number;
    isSoftwareGl: boolean;
    camAnim: {
      active: boolean;
      goalPos: THREE.Vector3;
      goalTarget: THREE.Vector3;
    };
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const glCheck = detectSoftwareWebGL();
    if (!glCheck.supported) {
      setWebglAvailable(false);
      return;
    }
    const { isSoftwareGl } = glCheck;

    const width = Math.max(280, host.clientWidth || 640);
    const height = Math.max(260, host.clientHeight || 420);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglAvailable(false);
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'block w-full h-full select-none cursor-grab active:cursor-grabbing';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const skyHorizonHex = 0x0b1220;
    scene.background = new THREE.Color(skyHorizonHex);
    scene.fog = new THREE.FogExp2(skyHorizonHex, 0.0024);

    // Studio IBL environment map via PMREMGenerator + RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 950);
    camera.position.set(22, 74, 118);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 18;
    controls.maxDistance = 360;
    controls.autoRotateSpeed = 1.65;
    controls.target.set(0, 10, 0);

    // Key + Hemisphere lighting rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.76);
    hemiLight.position.set(0, 120, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff3d6, 1.85);
    keyLight.position.set(65, 110, 75);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 10;
      keyLight.shadow.camera.far = 320;
      const d = 95;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.68);
    rimLight.position.set(-80, 55, -70);
    scene.add(rimLight);

    const routeRoot = new THREE.Group();
    scene.add(routeRoot);

    // Multi-part 3D Athlete Telemetry Cursor Pod
    const athletePod = new THREE.Group();
    const podAccentColor = activityType === 'cycling' ? 0x38bdf8 : 0x34d399;
    const podRingGeo = new THREE.TorusGeometry(2.05, 0.24, 12, 28);
    podRingGeo.rotateX(Math.PI / 2);
    const podRingMat = new THREE.MeshStandardMaterial({
      color: podAccentColor,
      emissive: podAccentColor,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.4,
    });
    athletePod.add(new THREE.Mesh(podRingGeo, podRingMat));

    const podCoreGeo = new THREE.CylinderGeometry(0.85, 1.1, 0.9, 20);
    const podCoreMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.3,
      metalness: 0.7,
    });
    const podCore = new THREE.Mesh(podCoreGeo, podCoreMat);
    podCore.position.y = 0.55;
    athletePod.add(podCore);

    const podMastGeo = new THREE.CylinderGeometry(0.14, 0.14, 4.2, 10);
    const podMastMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.25,
      metalness: 0.85,
    });
    const podMast = new THREE.Mesh(podMastGeo, podMastMat);
    podMast.position.y = 2.6;
    athletePod.add(podMast);

    const podChevronGeo = new THREE.ConeGeometry(0.95, 2.2, 16);
    podChevronGeo.rotateX(Math.PI / 2);
    const podChevronMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.35,
    });
    const podChevron = new THREE.Mesh(podChevronGeo, podChevronMat);
    podChevron.position.set(0, 1.4, 0.4);
    podChevron.name = 'headingChevron';
    athletePod.add(podChevron);

    const podBeaconGeo = new THREE.OctahedronGeometry(0.72, 1);
    const podBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: podAccentColor,
      emissiveIntensity: 0.6,
      roughness: 0.18,
      metalness: 0.2,
    });
    const podBeacon = new THREE.Mesh(podBeaconGeo, podBeaconMat);
    podBeacon.position.y = 4.95;
    athletePod.add(podBeacon);
    scene.add(athletePod);

    const dropPositions = new Float32Array(6);
    const dropGeo = new THREE.BufferGeometry();
    dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPositions, 3));
    const dropMat = new THREE.LineBasicMaterial({
      color: podAccentColor,
      transparent: true,
      opacity: 0.8,
    });
    const athleteDropLine = new THREE.Line(dropGeo, dropMat);
    scene.add(athleteDropLine);

    const camAnim = {
      active: false,
      goalPos: new THREE.Vector3(22, 74, 118),
      goalTarget: new THREE.Vector3(0, 10, 0),
    };

    const scratchPos = new THREE.Vector3();
    const scratchLook = new THREE.Vector3();
    const scratchChaseGoal = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    let isDisposed = false;
    let scheduledHandle: number | null = null;
    let isTickQueued = false;
    let lastTickMs = performance.now();

    const updatePodAtProgress = (progress: number, worldPts: THREE.Vector3[], floorY: number) => {
      if (worldPts.length < 2) return;
      const clamped = Math.max(0, Math.min(1, progress));
      const exact = clamped * (worldPts.length - 1);
      const lo = Math.floor(exact);
      const hi = Math.min(worldPts.length - 1, lo + 1);
      const frac = exact - lo;

      scratchPos.lerpVectors(worldPts[lo], worldPts[hi], frac);
      athletePod.position.copy(scratchPos);

      const lookIdx = Math.min(worldPts.length - 1, lo + 2);
      const backIdx = Math.max(0, lo - 1);
      scratchLook.subVectors(worldPts[lookIdx], worldPts[backIdx]);
      scratchLook.y = 0;
      if (scratchLook.lengthSq() > 0.0001) {
        scratchLook.normalize();
        athletePod.rotation.y = Math.atan2(scratchLook.x, scratchLook.z);
      }

      const posAttr = athleteDropLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, scratchPos.x, floorY, scratchPos.z);
      posAttr.setXYZ(1, scratchPos.x, scratchPos.y, scratchPos.z);
      posAttr.needsUpdate = true;
    };

    const tick = () => {
      isTickQueued = false;
      scheduledHandle = null;
      if (isDisposed) return;

      const nowMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastTickMs) / 1000));
      lastTickMs = nowMs;

      let needsAnotherFrame = false;

      if (isPlayingRef.current) {
        const nextProg = scrubProgressRef.current + dt * 0.095;
        if (nextProg >= 1) {
          scrubProgressRef.current = 1;
          setScrubProgress(1);
          setIsPlayingFlyAlong(false);
        } else {
          scrubProgressRef.current = nextProg;
          setScrubProgress(nextProg);
          needsAnotherFrame = true;
        }
        if (threeCtxRef.current) {
          updatePodAtProgress(
            scrubProgressRef.current,
            threeCtxRef.current.curvePointsWorld,
            threeCtxRef.current.baseFloorY
          );
        }
      }

      // Chase POV Camera smoothly tracks behind the 3D athlete pod along climbs/descents
      if (isChaseCamRef.current && threeCtxRef.current && threeCtxRef.current.curvePointsWorld.length >= 2) {
        const headingY = athletePod.rotation.y;
        const sinH = Math.sin(headingY);
        const cosH = Math.cos(headingY);
        scratchChaseGoal.set(
          athletePod.position.x - sinH * 24,
          athletePod.position.y + 13.5,
          athletePod.position.z - cosH * 24
        );
        camera.position.lerp(scratchChaseGoal, Math.min(1, dt * 5.2));
        controls.target.lerp(
          scratchPos.set(
            athletePod.position.x + sinH * 10,
            athletePod.position.y + 2.2,
            athletePod.position.z + cosH * 10
          ),
          Math.min(1, dt * 6.5)
        );
        if (isPlayingRef.current) {
          needsAnotherFrame = true;
        }
      } else if (camAnim.active) {
        const lambda = 7.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camAnim.goalPos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camAnim.goalPos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camAnim.goalPos.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camAnim.goalTarget.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camAnim.goalTarget.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camAnim.goalTarget.z, lambda, dt);

        const posErr = camera.position.distanceToSquared(camAnim.goalPos);
        const tgtErr = controls.target.distanceToSquared(camAnim.goalTarget);
        if (posErr < 0.08 && tgtErr < 0.08) {
          camera.position.copy(camAnim.goalPos);
          controls.target.copy(camAnim.goalTarget);
          camAnim.active = false;
        } else {
          needsAnotherFrame = true;
        }
      }

      controls.autoRotate = isAutoRotatingRef.current && !isChaseCamRef.current;
      const controlsChanged = controls.update();
      if ((controls.enableDamping && controlsChanged) || controls.autoRotate) {
        needsAnotherFrame = true;
      }

      // Billboard 1km speed signboards toward camera yaw so every 1km speed label stays crisp from any 360° angle!
      if (threeCtxRef.current && threeCtxRef.current.billboardMeshes.length > 0) {
        for (const signMesh of threeCtxRef.current.billboardMeshes) {
          signMesh.quaternion.copy(camera.quaternion);
        }
      }

      renderer.render(scene, camera);

      if (needsAnotherFrame && !isTickQueued && !isDisposed) {
        isTickQueued = true;
        scheduledHandle = afterDraw(renderer, isSoftwareGl, tick);
      }
    };

    const requestRender = () => {
      if (isDisposed || isTickQueued) return;
      lastTickMs = performance.now();
      isTickQueued = true;
      scheduledHandle = afterDraw(renderer, isSoftwareGl, tick);
    };

    const handleControlStart = () => {
      camAnim.active = false;
      if (isChaseCamRef.current) {
        setIsChaseCam(false);
      }
    };
    controls.addEventListener('start', handleControlStart);
    controls.addEventListener('change', requestRender);

    // Click picking on 1km milestone signs (guarded by <=5px pointer movement so orbit drags never click)
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      const ctx = threeCtxRef.current;
      if (!ctx || ctx.kmHitTargets.length === 0) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const meshes = ctx.kmHitTargets.map((t) => t.mesh);
      const hits = raycaster.intersectObjects(meshes, true);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const found = ctx.kmHitTargets.find(
          (t) => t.mesh === hitObj || t.mesh.children.includes(hitObj)
        );
        if (found) {
          onSelectKmFrom3dRef.current(found.kmIndex);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || isDisposed) return;
      const w = Math.max(240, Math.round(entry.contentRect.width));
      const h = Math.max(240, Math.round(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      requestRender();
    });
    resizeObserver.observe(host);

    threeCtxRef.current = {
      renderer,
      scene,
      camera,
      controls,
      routeRoot,
      athletePod,
      athleteDropLine,
      billboardMeshes: [],
      kmHitTargets: [],
      curvePointsWorld: [],
      baseFloorY: 0,
      isSoftwareGl,
      camAnim,
      requestRender,
    };

    sceneApiRef.current = {
      applyCameraPreset: (preset, kmIdx) => {
        const ctx = threeCtxRef.current;
        if (!ctx) return;
        if (preset === 'chase_pov') {
          setIsChaseCam(true);
          ctx.camAnim.active = false;
        } else {
          setIsChaseCam(false);
          if (preset === 'overview') {
            ctx.camAnim.goalTarget.set(0, 10, 0);
            ctx.camAnim.goalPos.set(22, 74, 118);
            ctx.camAnim.active = true;
          } else if (preset === 'side_profile') {
            ctx.camAnim.goalTarget.set(0, 12, 0);
            ctx.camAnim.goalPos.set(0, 26, 134);
            ctx.camAnim.active = true;
          } else if (preset === 'top_plan') {
            ctx.camAnim.goalTarget.set(0, 4, 0);
            ctx.camAnim.goalPos.set(0, 146, 8);
            ctx.camAnim.active = true;
          } else if (preset === 'selected_km' && typeof kmIdx === 'number') {
            const hit = ctx.kmHitTargets.find((k) => k.kmIndex === kmIdx);
            if (hit) {
              const worldP = new THREE.Vector3();
              hit.mesh.getWorldPosition(worldP);
              ctx.camAnim.goalTarget.set(worldP.x, Math.max(6, worldP.y * 0.65), worldP.z);
              ctx.camAnim.goalPos.set(worldP.x + 26, worldP.y + 32, worldP.z + 44);
              ctx.camAnim.active = true;
            }
          }
        }
        ctx.requestRender();
      },
      updateScrubberCursor: (progress) => {
        const ctx = threeCtxRef.current;
        if (!ctx) return;
        updatePodAtProgress(progress, ctx.curvePointsWorld, ctx.baseFloorY);
        ctx.requestRender();
      },
      getCanvasElement: () => threeCtxRef.current?.renderer.domElement || null,
      requestRender,
    };

    requestRender();

    return () => {
      isDisposed = true;
      if (scheduledHandle !== null) {
        window.cancelAnimationFrame(scheduledHandle);
        window.clearTimeout(scheduledHandle);
      }
      if (recorder3dTimerRef.current !== null) {
        window.clearInterval(recorder3dTimerRef.current);
      }
      try {
        if (recorder3dRef.current && recorder3dRef.current.state !== 'inactive') {
          recorder3dRef.current.stop();
        }
      } catch {
        // ignore unmount cleanup
      }
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('change', requestRender);
      controls.dispose();

      disposeObjectTree(routeRoot);
      disposeObjectTree(athletePod);
      dropGeo.dispose();
      dropMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
      threeCtxRef.current = null;
      sceneApiRef.current = null;
    };
  }, [activityType]);

  // Rebuild 3D terrain plinth, elevation curtain, route tube, Start/Finish beacons, and ALL 1km speed gates
  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx || telemetry.nodes.length < 2) return;

    const { renderer, routeRoot, isSoftwareGl } = ctx;
    disposeObjectTree(routeRoot);
    routeRoot.clear();
    ctx.kmHitTargets = [];
    ctx.billboardMeshes = [];

    const nodes = telemetry.nodes;

    let minX = nodes[0].localXM;
    let maxX = nodes[0].localXM;
    let minZ = nodes[0].localZM;
    let maxZ = nodes[0].localZM;
    let minAlt = nodes[0].altitudeM;
    let maxAlt = nodes[0].altitudeM;
    let minSpeed = nodes[0].speedKmh;
    let maxSpeed = nodes[0].speedKmh;

    for (const n of nodes) {
      if (n.localXM < minX) minX = n.localXM;
      if (n.localXM > maxX) maxX = n.localXM;
      if (n.localZM < minZ) minZ = n.localZM;
      if (n.localZM > maxZ) maxZ = n.localZM;
      if (n.altitudeM < minAlt) minAlt = n.altitudeM;
      if (n.altitudeM > maxAlt) maxAlt = n.altitudeM;
      if (n.speedKmh < minSpeed) minSpeed = n.speedKmh;
      if (n.speedKmh > maxSpeed) maxSpeed = n.speedKmh;
    }

    const spanXZ = Math.max(25, maxX - minX, maxZ - minZ);
    const targetWorldSpan = 92;
    const horizScale = targetWorldSpan / spanXZ;
    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;

    const rawElevSpan = Math.max(2, maxAlt - minAlt);
    const baseElevUnit = Math.min(0.45, Math.max(0.08, 7.5 / rawElevSpan));
    const vertScale = baseElevUnit * verticalExaggeration;
    const baseFloorY = 0;
    const ribbonLiftBase = 4.2;

    const worldPts: THREE.Vector3[] = nodes.map((n) => {
      const wx = (n.localXM - midX) * horizScale;
      const wz = (n.localZM - midZ) * horizScale;
      const wy = baseFloorY + ribbonLiftBase + (n.altitudeM - minAlt) * vertScale;
      return new THREE.Vector3(wx, wy, wz);
    });
    ctx.curvePointsWorld = worldPts;
    ctx.baseFloorY = baseFloorY;

    // 1. Contoured Topographic Datum Plinth + Grid
    const plinthW = Math.max(68, (maxX - minX) * horizScale + 30);
    const plinthD = Math.max(68, (maxZ - minZ) * horizScale + 30);
    const plinthGeo = new THREE.BoxGeometry(plinthW, 2.2, plinthD);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.85,
      metalness: 0.12,
    });
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    plinthMesh.position.set(0, baseFloorY - 1.1, 0);
    if (!isSoftwareGl) plinthMesh.receiveShadow = true;
    routeRoot.add(plinthMesh);

    const borderGeo = new THREE.EdgesGeometry(plinthGeo);
    const borderMat = new THREE.LineBasicMaterial({ color: 0x334155 });
    const borderLines = new THREE.LineSegments(borderGeo, borderMat);
    borderLines.position.copy(plinthMesh.position);
    routeRoot.add(borderLines);

    const gridSize = Math.max(plinthW, plinthD) - 4;
    const gridHelper = new THREE.GridHelper(gridSize, 18, 0x334155, 0x1e293b);
    gridHelper.position.set(0, baseFloorY + 0.04, 0);
    routeRoot.add(gridHelper);

    const northTex = createSignCanvasTexture(
      renderer,
      'NORTH ▲',
      `${minAlt.toFixed(0)}m DATUM`,
      '#0f172a',
      '#38bdf8'
    );
    const northCardGeo = new THREE.PlaneGeometry(11, 4.8);
    northCardGeo.rotateX(-Math.PI / 2);
    const northCardMat = new THREE.MeshBasicMaterial({ map: northTex, transparent: true });
    const northCard = new THREE.Mesh(northCardGeo, northCardMat);
    northCard.position.set(0, baseFloorY + 0.08, -plinthD * 0.5 + 4.5);
    routeRoot.add(northCard);

    // 2. Extruded 3D Undulation Curtain Wall
    const nCount = worldPts.length;
    const curtainPositions = new Float32Array(nCount * 2 * 3);
    const curtainColors = new Float32Array(nCount * 2 * 3);
    const curtainIndices: number[] = [];
    const tmpCol = new THREE.Color();

    for (let i = 0; i < nCount; i++) {
      const wp = worldPts[i];
      const node = nodes[i];
      if (colorMode === 'grade') {
        mapGradeToColor(node.gradePct, tmpCol);
      } else {
        mapSpeedToColor(node.speedKmh, minSpeed, maxSpeed, tmpCol);
      }

      const isInsideSelectedKm =
        selectedKmIndex === null || node.kmIndex === selectedKmIndex;
      const dimFactor = isInsideSelectedKm ? 1.0 : 0.32;

      const topOffset = i * 6;
      curtainPositions[topOffset] = wp.x;
      curtainPositions[topOffset + 1] = wp.y;
      curtainPositions[topOffset + 2] = wp.z;
      curtainColors[topOffset] = tmpCol.r * dimFactor;
      curtainColors[topOffset + 1] = tmpCol.g * dimFactor;
      curtainColors[topOffset + 2] = tmpCol.b * dimFactor;

      curtainPositions[topOffset + 3] = wp.x;
      curtainPositions[topOffset + 4] = baseFloorY + 0.06;
      curtainPositions[topOffset + 5] = wp.z;
      curtainColors[topOffset + 3] = tmpCol.r * 0.32 * dimFactor;
      curtainColors[topOffset + 4] = tmpCol.g * 0.32 * dimFactor;
      curtainColors[topOffset + 5] = tmpCol.b * 0.38 * dimFactor;

      if (i < nCount - 1) {
        const a = i * 2;
        const b = i * 2 + 1;
        const c = (i + 1) * 2;
        const d = (i + 1) * 2 + 1;
        curtainIndices.push(a, b, c, b, d, c);
      }
    }

    const curtainGeo = new THREE.BufferGeometry();
    curtainGeo.setAttribute('position', new THREE.BufferAttribute(curtainPositions, 3));
    curtainGeo.setAttribute('color', new THREE.BufferAttribute(curtainColors, 3));
    curtainGeo.setIndex(curtainIndices);
    curtainGeo.computeVertexNormals();

    const curtainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      roughness: 0.55,
      metalness: 0.08,
    });
    const curtainMesh = new THREE.Mesh(curtainGeo, curtainMat);
    routeRoot.add(curtainMesh);

    // 3. 3D Gradient-Colored Route Tube along CatmullRomCurve3
    const curve = new THREE.CatmullRomCurve3(worldPts, false, 'catmullrom', 0.25);
    const tubularSegments = Math.max(84, nCount * 2);
    const radialSegments = 10;
    const tubeGeo = new THREE.TubeGeometry(curve, tubularSegments, 0.62, radialSegments, false);
    const tubePosAttr = tubeGeo.getAttribute('position');
    const tubeColors = new Float32Array(tubePosAttr.count * 3);

    for (let ring = 0; ring <= tubularSegments; ring++) {
      const u = ring / tubularSegments;
      const nodeIdx = Math.min(nodes.length - 1, Math.round(u * (nodes.length - 1)));
      const node = nodes[nodeIdx];
      if (colorMode === 'grade') {
        mapGradeToColor(node.gradePct, tmpCol);
      } else {
        mapSpeedToColor(node.speedKmh, minSpeed, maxSpeed, tmpCol);
      }
      const isHighlighted = selectedKmIndex === null || node.kmIndex === selectedKmIndex;
      const boost = selectedKmIndex !== null && isHighlighted ? 1.2 : isHighlighted ? 1.0 : 0.34;

      for (let rad = 0; rad <= radialSegments; rad++) {
        const vIdx = (ring * (radialSegments + 1) + rad) * 3;
        if (vIdx + 2 < tubeColors.length) {
          tubeColors[vIdx] = Math.min(1, tmpCol.r * boost);
          tubeColors[vIdx + 1] = Math.min(1, tmpCol.g * boost);
          tubeColors[vIdx + 2] = Math.min(1, tmpCol.b * boost);
        }
      }
    }
    tubeGeo.setAttribute('color', new THREE.BufferAttribute(tubeColors, 3));

    const tubeMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.22,
    });
    const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    if (!isSoftwareGl) tubeMesh.castShadow = true;
    routeRoot.add(tubeMesh);

    // Selected 1km glowing highlight sleeve
    if (selectedKmIndex !== null) {
      const selectedPts = worldPts.filter((_, idx) => nodes[idx].kmIndex === selectedKmIndex);
      if (selectedPts.length >= 2) {
        const kmCurve = new THREE.CatmullRomCurve3(selectedPts, false, 'catmullrom', 0.25);
        const sleeveGeo = new THREE.TubeGeometry(kmCurve, 44, 1.02, 12, false);
        const sleeveMat = new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.5,
          transparent: true,
          opacity: 0.68,
          roughness: 0.22,
          metalness: 0.3,
        });
        routeRoot.add(new THREE.Mesh(sleeveGeo, sleeveMat));
      }
    }

    // 4. Composite Start & Finish Beacons
    const buildEndpointAssembly = (
      anchorPt: THREE.Vector3,
      title: string,
      subText: string,
      accentHexStr: string,
      accentHexNum: number
    ) => {
      const grp = new THREE.Group();
      grp.position.set(anchorPt.x, baseFloorY, anchorPt.z);
      const poleHeight = Math.max(6.5, anchorPt.y - baseFloorY + 8.5);

      const basePlinth = new THREE.Mesh(
        new THREE.CylinderGeometry(1.55, 1.9, 0.55, 20),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 })
      );
      basePlinth.position.y = 0.28;
      grp.add(basePlinth);

      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(1.25, 0.16, 10, 24).rotateX(Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: accentHexNum,
          emissive: accentHexNum,
          emissiveIntensity: 0.45,
          roughness: 0.25,
        })
      );
      collar.position.y = anchorPt.y - baseFloorY;
      grp.add(collar);

      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, poleHeight, 12),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85 })
      );
      mast.position.y = poleHeight * 0.5;
      grp.add(mast);

      const signTex = createSignCanvasTexture(renderer, title, subText, '#0f172a', accentHexStr);
      const signBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(8.4, 3.6),
        new THREE.MeshBasicMaterial({ map: signTex, transparent: true })
      );
      signBoard.position.set(0, poleHeight + 2.2, 0);
      grp.add(signBoard);
      ctx.billboardMeshes.push(signBoard);

      return grp;
    };

    const startNode = nodes[0];
    const endNode = nodes[nodes.length - 1];
    routeRoot.add(
      buildEndpointAssembly(
        worldPts[0],
        'START',
        `${startNode.altitudeM.toFixed(0)}m ASL`,
        '#34d399',
        0x10b981
      )
    );
    routeRoot.add(
      buildEndpointAssembly(
        worldPts[worldPts.length - 1],
        isLiveRecording ? 'LIVE NOW' : 'FINISH',
        `${telemetry.summary.avgSpeedKmh.toFixed(1)} km/h AVG`,
        '#fbbf24',
        0xf59e0b
      )
    );

    // 5. EVERY 1km Section Milestone Gate + Camera-Facing Speed Callout Billboard
    // Place each 1km speed flag at the midpoint of its 1km corridor (and boundary ring at its end)
    // so every single 1km section is clearly labeled with its associated speed when rotating in 3D!
    const totalKmCount = telemetry.kmCorrelations.length;
    const denseLabelStep = totalKmCount > 24 ? Math.ceil(totalKmCount / 24) : 1;

    telemetry.kmCorrelations.forEach((kmRow, idx) => {
      const midDistM = ((kmRow.startDistKm + kmRow.endDistKm) * 0.5) * 1000;
      const boundaryDistM = kmRow.endDistKm * 1000;

      let midNodeIdx = 0;
      let bestMidDiff = Infinity;
      let endNodeIdx = 0;
      let bestEndDiff = Infinity;

      for (let i = 0; i < nodes.length; i++) {
        const dm = Math.abs(nodes[i].distanceM - midDistM);
        if (dm < bestMidDiff) {
          bestMidDiff = dm;
          midNodeIdx = i;
        }
        const de = Math.abs(nodes[i].distanceM - boundaryDistM);
        if (de < bestEndDiff) {
          bestEndDiff = de;
          endNodeIdx = i;
        }
      }

      // Draw crisp 1km boundary ring right on the 3D route tube at the end of each full 1km
      if (!kmRow.isPartialLeg) {
        const boundaryAnchor = worldPts[endNodeIdx];
        const dividerRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.95, 0.14, 8, 20).rotateX(Math.PI / 2),
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0x38bdf8,
            emissiveIntensity: 0.45,
            roughness: 0.25,
          })
        );
        dividerRing.position.copy(boundaryAnchor);
        routeRoot.add(dividerRing);
      }

      const isSelectedKm = selectedKmIndex === kmRow.kmIndex;
      if (idx % denseLabelStep !== 0 && !isSelectedKm && idx !== totalKmCount - 1) return;

      const anchor = worldPts[midNodeIdx];
      const elevSign = kmRow.netElevationDeltaM >= 0 ? '+' : '';
      const accentHex = isSelectedKm
        ? '#fbbf24'
        : kmRow.avgGradePct >= 1.1
          ? '#fb923c'
          : kmRow.avgGradePct <= -1.1
            ? '#34d399'
            : '#38bdf8';
      const accentNum = isSelectedKm
        ? 0xfbbf24
        : kmRow.avgGradePct >= 1.1
          ? 0xf97316
          : kmRow.avgGradePct <= -1.1
            ? 0x10b981
            : 0x0ea5e9;

      const kmGroup = new THREE.Group();
      kmGroup.position.set(anchor.x, baseFloorY, anchor.z);
      // Stagger alternating odd/even post heights slightly so adjacent 1km speed signs never overlap when rotating
      const staggerLift = idx % 2 === 0 ? 4.4 : 6.6;
      const postHeight = Math.max(4.8, anchor.y - baseFloorY + (isSelectedKm ? 7.8 : staggerLift));

      const baseFoot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 1.1, 0.35, 14),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.5 })
      );
      baseFoot.position.y = 0.18;
      kmGroup.add(baseFoot);

      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.13, postHeight, 10),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 })
      );
      post.position.y = postHeight * 0.5;
      kmGroup.add(post);

      const routeRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.88, 0.14, 8, 20).rotateX(Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: accentNum,
          emissive: accentNum,
          emissiveIntensity: isSelectedKm ? 0.7 : 0.35,
          roughness: 0.3,
        })
      );
      routeRing.position.y = anchor.y - baseFloorY;
      kmGroup.add(routeRing);

      const topLine = kmRow.isPartialLeg
        ? `KM ${kmRow.kmIndex} (${(kmRow.segmentDistanceM / 1000).toFixed(1)}k)`
        : `KM ${kmRow.kmIndex}`;
      const speedLine = `${kmRow.speedKmh.toFixed(1)} km/h`;
      const detailLine =
        activityType === 'cycling' && typeof kmRow.estimatedPowerWatts === 'number'
          ? `${kmRow.estimatedPowerWatts}W · ${elevSign}${kmRow.netElevationDeltaM}m`
          : `${formatPaceMinPerKm(kmRow.paceSecPerKm)} · ${elevSign}${kmRow.netElevationDeltaM}m`;

      const badgeTex = createSignCanvasTexture(
        renderer,
        topLine,
        speedLine,
        isSelectedKm ? '#1e1b4b' : '#0f172a',
        accentHex,
        detailLine
      );
      const badgePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(isSelectedKm ? 9.2 : 7.4, isSelectedKm ? 4.3 : 3.45),
        new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true })
      );
      badgePlane.position.set(0, postHeight + 1.9, 0);
      kmGroup.add(badgePlane);
      ctx.billboardMeshes.push(badgePlane);

      routeRoot.add(kmGroup);
      ctx.kmHitTargets.push({ mesh: kmGroup, kmIndex: kmRow.kmIndex });
    });

    sceneApiRef.current?.updateScrubberCursor(scrubProgressRef.current);
    ctx.requestRender();
  }, [telemetry, verticalExaggeration, colorMode, selectedKmIndex, isLiveRecording, activityType]);

  // Sync manual slider scrubbing to the 3D athlete pod
  useEffect(() => {
    sceneApiRef.current?.updateScrubberCursor(scrubProgress);
  }, [scrubProgress]);

  const handleSelectKmRow = (kmIndex: number) => {
    const next = selectedKmIndex === kmIndex ? null : kmIndex;
    setIsChaseCam(false);
    setSelectedKmIndex(next);
    if (next !== null) {
      const row = telemetry.kmCorrelations.find((k) => k.kmIndex === next);
      if (row && telemetry.summary.totalDistanceKm > 0) {
        const midKm = (row.startDistKm + row.endDistKm) * 0.5;
        setScrubProgress(Math.max(0, Math.min(1, midKm / telemetry.summary.totalDistanceKm)));
      }
      window.setTimeout(() => {
        sceneApiRef.current?.applyCameraPreset('selected_km', next);
      }, 30);
    } else {
      sceneApiRef.current?.applyCameraPreset('overview');
    }
  };

  // Capture a 3D animated route fly-around video clip straight to the user's Profile footage vault
  const handleToggleRecord3dClip = () => {
    if (!onCapture3dClip) return;

    if (isRecording3dClip) {
      try {
        if (recorder3dRef.current && recorder3dRef.current.state !== 'inactive') {
          recorder3dRef.current.stop();
        }
      } catch {
        setIsRecording3dClip(false);
      }
      return;
    }

    const canvas = sceneApiRef.current?.getCanvasElement();
    if (!canvas || typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      setClipSavedBanner('3D video capture is unavailable in this browser.');
      return;
    }

    setClipSavedBanner(null);
    // Start 360° rotation + 3D athlete pod playback automatically so the recorded 3D video is dynamic
    if (scrubProgress >= 0.96) setScrubProgress(0);
    setIsPlayingFlyAlong(true);
    setIsAutoRotating(true);

    const stream = canvas.captureStream(24);
    const mimeType = pickSupportedVideoMimeType();
    const chunks: Blob[] = [];
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1800000 });
    } catch {
      recorder = new MediaRecorder(stream);
    }

    const startedMs = Date.now();
    recorder3dStartMsRef.current = startedMs;
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = async () => {
      if (recorder3dTimerRef.current !== null) {
        window.clearInterval(recorder3dTimerRef.current);
        recorder3dTimerRef.current = null;
      }
      setIsRecording3dClip(false);
      setRecording3dSecs(0);
      stream.getTracks().forEach((t) => t.stop());

      const durationSec = Math.max(1, Math.round((Date.now() - startedMs) / 1000));
      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType });
      if (blob.size < 128) return;

      const clipId = sanitizeId(`3d_${(userId || 'usr').slice(0, 6)}_${Date.now()}`);
      await saveFootageBlob(clipId, blob);

      const label = `${routeName || (activityType === 'cycling' ? 'Ride' : 'Run')} · 3D Route & 1km Speeds`.slice(
        0,
        BLUEPRINT_CONSTRAINTS.FOOTAGE_LABEL_MAX
      );
      onCapture3dClip({
        id: clipId,
        recordedAtIso: new Date(startedMs).toISOString(),
        durationSeconds: durationSec,
        mimeType: (recorder.mimeType || mimeType).slice(0, 80),
        sizeBytes: blob.size,
        source: 'telemetry_canvas',
        label,
      });
      setClipSavedBanner(
        `Saved 3D Route Rotation Video (${formatDurationHms(durationSec)}, ${formatBytesReadable(blob.size)}) to your Profile!`
      );
    };

    recorder3dRef.current = recorder;
    recorder.start(400);
    setIsRecording3dClip(true);
    setRecording3dSecs(0);
    recorder3dTimerRef.current = window.setInterval(() => {
      const elapsed = Math.max(1, Math.round((Date.now() - recorder3dStartMsRef.current) / 1000));
      setRecording3dSecs(elapsed);
      // Auto-finish at 10s so clips stay compact & crisp unless stopped earlier
      if (elapsed >= 10 && recorder.state !== 'inactive') {
        recorder.stop();
      }
    }, 500);
  };

  const maxSpeedAcrossKms = useMemo(
    () => Math.max(1, ...telemetry.kmCorrelations.map((k) => k.speedKmh)),
    [telemetry.kmCorrelations]
  );

  const maxAbsGradeAcrossKms = useMemo(
    () => Math.max(2, ...telemetry.kmCorrelations.map((k) => Math.abs(k.avgGradePct))),
    [telemetry.kmCorrelations]
  );

  const accentTheme =
    activityType === 'cycling'
      ? {
          badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
          btnActive: 'bg-sky-600 text-white border-sky-500',
          rowSelected: 'bg-sky-50/90 ring-1 ring-inset ring-sky-500',
          pillActive: 'bg-sky-600 text-white border-sky-500',
        }
      : {
          badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
          btnActive: 'bg-emerald-600 text-white border-emerald-500',
          rowSelected: 'bg-emerald-50/90 ring-1 ring-inset ring-emerald-600',
          pillActive: 'bg-emerald-600 text-white border-emerald-500',
        };

  return (
    <div
      className={
        isExpandedTheater
          ? 'fixed inset-0 z-50 overflow-y-auto bg-slate-950 p-2 sm:p-5'
          : 'w-full bg-white'
      }
    >
      <div
        className={
          isExpandedTheater
            ? 'mx-auto max-w-7xl overflow-hidden rounded-2xl border border-slate-700 bg-white shadow-2xl'
            : 'w-full bg-white'
        }
      >
        {/* 3D Spatial Viewport Stage */}
        <div
          className={`relative w-full bg-slate-950 overflow-hidden border-b border-slate-800 ${
            isExpandedTheater ? 'h-[520px] sm:h-[620px]' : 'h-[430px] sm:h-[490px]'
          }`}
        >
          {/* Isolated Three.js WebGL Mount Div (zero React children inside) */}
          <div ref={canvasHostRef} className="w-full h-full" />

          {!webglAvailable && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-950 text-slate-200 space-y-2">
              <Mountain className="w-8 h-8 text-amber-400" />
              <div className="text-sm font-bold">3D Terrain Canvas Unavailable in Current Browser</div>
              <p className="text-xs text-slate-400 max-w-md">
                All per-1km incline, decline, time, and speed correlation analytics remain interactive
                below.
              </p>
            </div>
          )}

          {/* Top-Left Live Scrubbed Telemetry Readout (solid semi-opaque dark surface — zero backdrop-blur) */}
          <div className="absolute top-3 left-3 right-3 sm:right-auto sm:max-w-md pointer-events-none bg-slate-950/92 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 truncate">
                  {subtitle ||
                    (activityType === 'cycling'
                      ? 'Interactive 3D Ride Rotation & Per-1km Speeds'
                      : 'Interactive 3D Run Rotation & Per-1km Speeds')}
                </div>
                <div className="text-xs sm:text-sm font-bold text-white truncate">{routeName}</div>
              </div>
              <span
                className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold shrink-0 ${
                  activeNode.gradePct >= 1.2
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : activeNode.gradePct <= -1.2
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : accentTheme.badge
                }`}
              >
                {activeNode.gradePct > 0 ? '+' : ''}
                {activeNode.gradePct.toFixed(1)}%{' '}
                {activeNode.gradePct >= 1.2
                  ? 'INCLINE'
                  : activeNode.gradePct <= -1.2
                    ? 'DECLINE'
                    : 'FLAT'}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-4 gap-2 pt-2 border-t border-slate-800/90 font-mono tabular-nums text-[11px]">
              <div>
                <div className="text-[9px] uppercase text-slate-400">Km {activeNode.kmIndex}</div>
                <div className="font-bold text-white">{activeNode.distanceKm.toFixed(2)} km</div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-slate-400">Speed</div>
                <div className="font-bold text-sky-300">{activeNode.speedKmh.toFixed(1)} km/h</div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-slate-400">Altitude</div>
                <div className="font-bold text-amber-300">{activeNode.altitudeM.toFixed(1)} m</div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-slate-400">
                  {activityType === 'cycling' && typeof activeNode.estimatedPowerW === 'number'
                    ? 'Est Power'
                    : 'Pace'}
                </div>
                <div className="font-bold text-emerald-300">
                  {activityType === 'cycling' && typeof activeNode.estimatedPowerW === 'number'
                    ? `${activeNode.estimatedPowerW} W`
                    : formatPaceMinPerKm(activeNode.paceSecPerKm)}
                </div>
              </div>
            </div>
          </div>

          {/* Top-Right Legend + Fullscreen Theater Button */}
          <div className="absolute top-3 right-3 flex items-start gap-2">
            <div className="hidden md:flex pointer-events-none flex-col gap-1 bg-slate-950/92 border border-slate-800 rounded-xl px-3 py-2 text-[10px] font-mono text-slate-300">
              <div className="uppercase tracking-wider text-slate-400 font-bold">
                {colorMode === 'grade' ? '3D Slope Color Key' : '3D 1km Speed Color Key'}
              </div>
              {colorMode === 'grade' ? (
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-cyan-400 inline-block" />
                    <span>Decline</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-blue-500 inline-block" />
                    <span>Flat</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" />
                    <span>Climb</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                    <span>Steep</span>
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-orange-500 inline-block" />
                    <span>Climb / Slower</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-sky-400 inline-block" />
                    <span>Cruise</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-400 inline-block" />
                    <span>Peak Speed</span>
                  </span>
                </div>
              )}
              <div className="text-[9px] text-amber-300/95">
                Drag to rotate 360° · Pinch/scroll zoom · Click any KM speed sign
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsExpandedTheater((v) => !v)}
              className="pointer-events-auto min-h-9 px-2.5 py-1.5 rounded-xl bg-slate-950/95 hover:bg-slate-900 border border-slate-700 text-slate-100 text-[11px] font-mono font-bold inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
              title={isExpandedTheater ? 'Exit expanded 3D view' : 'Expand fullscreen 3D rotation view'}
            >
              {isExpandedTheater ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Close Full 3D</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Expand 3D</span>
                </>
              )}
            </button>
          </div>

          {/* Unified Collapsible Bottom Control Dock (Zero backdrop-blur over WebGL) */}
          <div className="absolute bottom-3 left-3 right-3 flex flex-col items-center pointer-events-none">
            {isControlsCollapsed ? (
              <button
                type="button"
                onClick={() => setIsControlsCollapsed(false)}
                className="pointer-events-auto px-3.5 py-1.5 rounded-lg bg-slate-950/95 hover:bg-slate-900 border border-slate-700 text-slate-200 text-[11px] font-mono font-bold inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
                <span>▴ Show Controls</span>
              </button>
            ) : (
              <div className="pointer-events-auto w-full max-w-4xl bg-slate-950/95 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white shadow-xl space-y-2">
                {/* Row 1: Route Distance Scrubber + Play Fly-Along + 360° Auto-Rotate */}
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (scrubProgress >= 0.99) setScrubProgress(0);
                      setIsPlayingFlyAlong((p) => !p);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer ${accentTheme.btnActive}`}
                    title={isPlayingFlyAlong ? 'Pause 3D route trace' : 'Play 3D athlete along route'}
                  >
                    {isPlayingFlyAlong ? (
                      <>
                        <Pause className="w-3 h-3" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3" />
                        <span>Play 3D</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsChaseCam(false);
                      setIsAutoRotating((r) => !r);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                      isAutoRotating
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                    }`}
                    title="Continuously rotate the 3D terrain 360° to inspect every 1km speed flag"
                  >
                    <RefreshCw className={`w-3 h-3 ${isAutoRotating ? 'animate-spin' : ''}`} />
                    <span>{isAutoRotating ? 'Rotating 360°' : 'Rotate 360°'}</span>
                  </button>

                  <input
                    type="range"
                    min={0}
                    max={1000}
                    value={Math.round(scrubProgress * 1000)}
                    onChange={(e) => {
                      setIsPlayingFlyAlong(false);
                      setScrubProgress(Number(e.target.value) / 1000);
                    }}
                    aria-label="Scrub distance along 3D route"
                    className="flex-1 min-w-[120px] accent-amber-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                  />

                  <span className="text-[11px] font-mono tabular-nums text-slate-300 shrink-0">
                    {formatDurationHms(Math.round(activeNode.elapsedSeconds))} /{' '}
                    {formatDurationHms(telemetry.summary.totalDurationSeconds)}
                  </span>
                </div>

                {/* Row 2: Camera Presets, Relief Multiplier, Color Mode, Save 3D Video to Profile & Hide */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/90 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedKmIndex(null);
                        sceneApiRef.current?.applyCameraPreset('overview');
                      }}
                      className={`px-2 py-1 rounded font-semibold cursor-pointer ${
                        !isChaseCam && selectedKmIndex === null
                          ? 'bg-slate-700 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      3D Orbit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (scrubProgress >= 0.99) setScrubProgress(0);
                        setIsPlayingFlyAlong(true);
                        sceneApiRef.current?.applyCameraPreset('chase_pov');
                      }}
                      className={`px-2 py-1 rounded font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        isChaseCam
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                      title="Follow behind the runner/rider in 3D along every climb and descent"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Chase POV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => sceneApiRef.current?.applyCameraPreset('side_profile')}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                    >
                      Side Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => sceneApiRef.current?.applyCameraPreset('top_plan')}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Compass className="w-3 h-3" />
                      <span>Top Plan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedKmIndex(null);
                        setScrubProgress(0);
                        setIsPlayingFlyAlong(false);
                        setIsAutoRotating(false);
                        sceneApiRef.current?.applyCameraPreset('overview');
                      }}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                      title="Reset 3D camera and scrubber"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-mono uppercase text-slate-400">Relief:</span>
                    {[1, 3, 6, 10].map((mult) => (
                      <button
                        key={mult}
                        type="button"
                        onClick={() => setVerticalExaggeration(mult)}
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold border cursor-pointer ${
                          verticalExaggeration === mult
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                        }`}
                      >
                        {mult}×
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => setColorMode((m) => (m === 'grade' ? 'speed' : 'grade'))}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-mono text-[10px] font-semibold cursor-pointer"
                    >
                      Color: {colorMode === 'grade' ? 'Incline %' : 'Speed km/h'}
                    </button>

                    {onCapture3dClip && (
                      <button
                        type="button"
                        onClick={handleToggleRecord3dClip}
                        className={`px-2.5 py-0.5 rounded border font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                          isRecording3dClip
                            ? 'bg-rose-600 text-white border-rose-500'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                        }`}
                        title="Record a 3D animated route & speed video clip straight to your Profile"
                      >
                        {isRecording3dClip ? (
                          <>
                            <Square className="w-2.5 h-2.5 fill-current" />
                            <span>Stop 3D Rec ({recording3dSecs}s)</span>
                          </>
                        ) : (
                          <>
                            <Video className="w-3 h-3" />
                            <span>Save 3D Video to Profile</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsControlsCollapsed(true)}
                      className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-mono text-[10px] inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <ChevronDown className="w-3 h-3" />
                      <span>▾ Hide Controls</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {clipSavedBanner && (
          <div className="px-4 py-2.5 bg-emerald-950 text-emerald-200 border-b border-emerald-800 text-xs font-medium flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <Camera className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{clipSavedBanner}</span>
            </span>
            <button
              type="button"
              onClick={() => setClipSavedBanner(null)}
              className="text-[11px] font-mono text-emerald-300 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Quick Interactive 1km Speed Selector Strip (Tap any 1km to rotate & zoom 3D terrain to that exact 1km!) */}
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-300 font-bold">
              Interactive 1km Speed &amp; Incline Strip · Tap Any 1km to Focus &amp; Rotate in 3D ({telemetry.kmCorrelations.length} Splits)
            </span>
            {selectedKmIndex !== null && (
              <button
                type="button"
                onClick={() => handleSelectKmRow(selectedKmIndex)}
                className="px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 font-mono text-[10px] font-bold cursor-pointer"
              >
                Reset · Show Full Route
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {telemetry.kmCorrelations.map((kmRow) => {
              const isSel = selectedKmIndex === kmRow.kmIndex;
              const elevSign = kmRow.netElevationDeltaM >= 0 ? '+' : '';
              return (
                <button
                  key={kmRow.kmIndex}
                  type="button"
                  onClick={() => handleSelectKmRow(kmRow.kmIndex)}
                  className={`min-h-11 px-2.5 py-1.5 rounded-lg border text-left font-mono tabular-nums shrink-0 transition-colors cursor-pointer ${
                    isSel
                      ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                      : 'bg-slate-950/90 hover:bg-slate-800 text-slate-100 border-slate-700'
                  }`}
                >
                  <div className="text-[10px] font-bold flex items-center justify-between gap-2">
                    <span>Km {kmRow.kmIndex}</span>
                    <span
                      className={
                        isSel
                          ? 'text-slate-900'
                          : kmRow.avgGradePct >= 1.1
                            ? 'text-amber-300'
                            : kmRow.avgGradePct <= -1.1
                              ? 'text-emerald-300'
                              : 'text-sky-300'
                      }
                    >
                      {elevSign}
                      {kmRow.netElevationDeltaM}m
                    </span>
                  </div>
                  <div className="text-xs font-extrabold mt-0.5">
                    {kmRow.speedKmh.toFixed(1)} km/h
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Summary Undulation, Grade-Adjusted Pace (GAP) & Split Strategy KPI Strip */}
        <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-white border border-slate-200">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Total Ascent / Descent
              </div>
              <div className="mt-1 font-mono font-bold text-sm sm:text-base tabular-nums text-slate-900 flex items-center gap-2">
                <span className="text-amber-700 inline-flex items-center">
                  <ArrowUpRight className="w-3.5 h-3.5" />+{telemetry.summary.totalAscentM}m
                </span>
                <span className="text-slate-300">/</span>
                <span className="text-emerald-700 inline-flex items-center">
                  <ArrowDownRight className="w-3.5 h-3.5" />-{telemetry.summary.totalDescentM}m
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                Peak: +{telemetry.summary.steepestInclinePct}% / {telemetry.summary.steepestDeclinePct}%
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white border border-slate-200">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Grade-Adjusted Effort (GAP)
              </div>
              <div className="mt-1 font-mono font-bold text-sm sm:text-base tabular-nums text-slate-900 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{telemetry.summary.avgGradeAdjustedSpeedKmh.toFixed(1)} km/h eqv</span>
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                GAP {formatPaceMinPerKm(telemetry.summary.avgGradeAdjustedPaceSecPerKm)} (Actual{' '}
                {telemetry.summary.avgSpeedKmh.toFixed(1)} km/h)
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white border border-slate-200">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Pacing Consistency &amp; Split
              </div>
              <div className="mt-1 font-mono font-bold text-sm sm:text-base tabular-nums text-slate-900">
                {telemetry.summary.pacingConsistencyPct}% Steady
              </div>
              <div className="text-[11px] font-mono text-slate-600 mt-0.5 truncate">
                {telemetry.summary.splitStrategyLabel}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white border border-slate-200">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Fastest 1km &amp; Toughest Climb
              </div>
              <div className="mt-1 font-mono font-bold text-sm sm:text-base tabular-nums text-slate-900 flex items-center gap-1.5">
                <Award className="w-4 h-4 text-amber-500 shrink-0" />
                <span>
                  {telemetry.summary.fastestKmIndex !== null
                    ? `Km ${telemetry.summary.fastestKmIndex} · ${telemetry.summary.fastestKmSpeedKmh?.toFixed(1)} km/h`
                    : `${telemetry.summary.avgSpeedKmh.toFixed(1)} km/h`}
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                {telemetry.summary.toughestClimbKmIndex !== null
                  ? `Steepest: Km ${telemetry.summary.toughestClimbKmIndex} (+${telemetry.summary.toughestClimbGradePct}%)`
                  : `Incline avg: ${(telemetry.summary.inclineKmAvgSpeedKmh ?? telemetry.summary.avgSpeedKmh).toFixed(1)} km/h`}
              </div>
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-xl bg-slate-900 text-slate-100 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Mountain className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{telemetry.summary.undulationCorrelationInsight}</span>
            </div>
            {selectedKmIndex !== null && (
              <button
                type="button"
                onClick={() => handleSelectKmRow(selectedKmIndex)}
                className="px-2.5 py-1 rounded-md bg-amber-400 text-slate-950 font-mono text-[11px] font-bold shrink-0 cursor-pointer"
              >
                Showing Km {selectedKmIndex} in 3D · Show All
              </button>
            )}
          </div>
        </div>

        {/* Synchronized D3.js Per-1km Incline/Decline % & Speed Correlation Chart */}
        {telemetry.kmCorrelations.length >= 2 && (
          <div className="p-4 sm:p-5 border-b border-slate-200 bg-white">
            <KmUndulationSpeedD3Chart
              activityType={activityType}
              kmCorrelations={telemetry.kmCorrelations}
              selectedKmIndex={selectedKmIndex}
              onSelectKm={handleSelectKmRow}
              title={`Per-1km Incline/Decline % vs ${
                activityType === 'cycling' ? 'Ride' : 'Run'
              } Speed Correlation`}
            />
          </div>
        )}

        {/* Synchronized Per-1km Undulation <-> Time & Speed Correlation Table */}
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 font-bold">
                Per-1km Undulation &amp; Performance Correlation
              </div>
              <h4 className="text-sm font-bold text-slate-900">
                Click Any 1km Split to Highlight &amp; Rotate Its Corridor in 3D
              </h4>
            </div>
            {activeKmRow && (
              <div className="text-xs font-mono tabular-nums px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-800">
                <strong>{activeKmRow.label}:</strong>{' '}
                {formatDurationHms(activeKmRow.splitSeconds)} · {activeKmRow.speedKmh.toFixed(1)} km/h (GAP{' '}
                {activeKmRow.gradeAdjustedSpeedKmh.toFixed(1)} km/h) ·{' '}
                {activeKmRow.netElevationDeltaM >= 0 ? '+' : ''}
                {activeKmRow.netElevationDeltaM}m
              </div>
            )}
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-white text-[10px] font-mono uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">1km Split</th>
                  <th className="py-2.5 px-3">Terrain &amp; Grade</th>
                  <th className="py-2.5 px-3">Ascent / Descent</th>
                  <th className="py-2.5 px-3">
                    <span className="inline-flex items-center gap-1">
                      <Timer className="w-3 h-3 text-amber-400" />
                      <span>Time / 1km</span>
                    </span>
                  </th>
                  <th className="py-2.5 px-3">
                    <span className="inline-flex items-center gap-1">
                      <Gauge className="w-3 h-3 text-sky-400" />
                      <span>Speed / 1km</span>
                    </span>
                  </th>
                  <th className="py-2.5 px-3">GAP Effort</th>
                  {activityType === 'cycling' && (
                    <th className="py-2.5 px-3">
                      <span className="inline-flex items-center gap-1">
                        <Zap className="w-3 h-3 text-amber-300" />
                        <span>Power</span>
                      </span>
                    </th>
                  )}
                  <th className="py-2.5 px-3 text-right">Vs Avg Speed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                {telemetry.kmCorrelations.map((row) => {
                  const isSelected = selectedKmIndex === row.kmIndex;
                  const isScrubActive =
                    selectedKmIndex === null && activeNode.kmIndex === row.kmIndex;
                  const speedWidthPct = Math.max(
                    14,
                    Math.min(100, Math.round((row.speedKmh / maxSpeedAcrossKms) * 100))
                  );
                  const gradeWidthPct = Math.max(
                    8,
                    Math.min(100, Math.round((Math.abs(row.avgGradePct) / maxAbsGradeAcrossKms) * 100))
                  );

                  return (
                    <tr
                      key={row.kmIndex}
                      onClick={() => handleSelectKmRow(row.kmIndex)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? accentTheme.rowSelected
                          : isScrubActive
                            ? 'bg-amber-50/60 hover:bg-amber-50'
                            : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-sans font-bold text-slate-900 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{row.label}</span>
                          {isSelected && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 text-amber-300 text-[9px] font-mono">
                              3D FOCUS
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono font-normal text-slate-500">
                          {row.startAltM.toFixed(0)}m → {row.endAltM.toFixed(0)}m
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-bold ${
                              row.avgGradePct >= 1.1
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : row.avgGradePct <= -1.1
                                  ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {row.terrainClassification}
                          </span>
                          <span
                            className={`font-bold ${
                              row.avgGradePct >= 1.1
                                ? 'text-amber-800'
                                : row.avgGradePct <= -1.1
                                  ? 'text-emerald-800'
                                  : 'text-slate-700'
                            }`}
                          >
                            {row.avgGradePct >= 0 ? '+' : ''}
                            {row.avgGradePct.toFixed(1)}%
                          </span>
                        </div>
                        <svg
                          viewBox="0 0 100 6"
                          preserveAspectRatio="none"
                          className="w-24 h-1.5 bg-slate-100 rounded-sm overflow-hidden mt-1 block"
                          aria-hidden="true"
                        >
                          <rect
                            x="0"
                            y="0"
                            width={gradeWidthPct}
                            height="6"
                            className={
                              row.avgGradePct >= 1.1
                                ? 'fill-amber-500'
                                : row.avgGradePct <= -1.1
                                  ? 'fill-emerald-500'
                                  : 'fill-slate-400'
                            }
                          />
                        </svg>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="text-amber-800 font-semibold">+{row.ascentM}m</span>
                        <span className="text-slate-300 mx-1">/</span>
                        <span className="text-emerald-800 font-semibold">-{row.descentM}m</span>
                        <div className="text-[10px] text-slate-500">
                          Net: {row.netElevationDeltaM >= 0 ? '+' : ''}
                          {row.netElevationDeltaM}m
                        </div>
                      </td>

                      <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                        <div>{formatDurationHms(row.splitSeconds)}</div>
                        <div className="text-[10px] font-normal text-slate-500">
                          {formatPaceMinPerKm(row.paceSecPerKm)}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-bold text-slate-900">{row.speedKmh.toFixed(2)} km/h</div>
                        <svg
                          viewBox="0 0 100 6"
                          preserveAspectRatio="none"
                          className="w-24 h-1.5 bg-slate-100 rounded-sm overflow-hidden mt-1 block"
                          aria-hidden="true"
                        >
                          <rect
                            x="0"
                            y="0"
                            width={speedWidthPct}
                            height="6"
                            className={
                              activityType === 'cycling' ? 'fill-sky-600' : 'fill-emerald-600'
                            }
                          />
                        </svg>
                      </td>

                      <td className="py-2.5 px-3 text-indigo-900 font-semibold whitespace-nowrap">
                        <div>{row.gradeAdjustedSpeedKmh.toFixed(1)} km/h</div>
                        <div className="text-[10px] font-normal text-slate-500">
                          {formatPaceMinPerKm(row.gradeAdjustedPaceSecPerKm)}
                        </div>
                      </td>

                      {activityType === 'cycling' && (
                        <td className="py-2.5 px-3 font-bold text-indigo-800 whitespace-nowrap">
                          {row.estimatedPowerWatts ?? '—'} W
                        </td>
                      )}

                      <td className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                        {row.speedDeltaVsAvgKmh > 0.05 ? (
                          <span className="text-emerald-700">
                            +{row.speedDeltaVsAvgKmh.toFixed(2)} km/h
                          </span>
                        ) : row.speedDeltaVsAvgKmh < -0.05 ? (
                          <span className="text-amber-700">
                            {row.speedDeltaVsAvgKmh.toFixed(2)} km/h
                          </span>
                        ) : (
                          <span className="text-slate-500">0.00 km/h</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
