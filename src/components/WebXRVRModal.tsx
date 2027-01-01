import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Columns2,
  Compass,
  Eye,
  Glasses,
  Maximize2,
  Minimize2,
  Orbit,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Shirt,
  Sparkles,
  SunMedium,
  Video,
  X,
} from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { musicEngine } from '../audio/musicEngine';
import {
  DRESS_PRESETS,
  getDressById,
  type DressId,
  type HoloTheme,
  type Language,
  type StudioLightConfig,
} from '../types';
import { useGyroTilt } from '../utils/useGyroTilt';

export type WebXRStageMode = 'vr' | 'stereo' | 'mr';

interface WebXRVRModalProps {
  theme: HoloTheme;
  lang: Language;
  year: number;
  recipient: string;
  dressId?: DressId;
  overrideImagePath?: string | null;
  onClearOverride?: () => void;
  onDressChange?: (id: DressId) => void;
  studioLight?: StudioLightConfig;
  onStudioLightChange?: (next: StudioLightConfig) => void;
  initialMode?: WebXRStageMode;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onClose: () => void;
}

interface Burst3D {
  points: THREE.Points;
  velocities: Float32Array;
  material: THREE.PointsMaterial;
  age: number;
  maxAge: number;
}

interface SparklerBurst3D {
  points: THREE.Points;
  velocities: Float32Array;
  material: THREE.PointsMaterial;
  age: number;
  maxAge: number;
}

// Pre-allocated scratch helpers (zero GC in render loop)
const _dummy = new THREE.Object3D();
const _tempColor = new THREE.Color();
const _vrLightColor = new THREE.Color();
const _vrWarmWhite = new THREE.Color('#fff2dd');
const _vrHemiSky = new THREE.Color('#b6d8ff');
const _vrChampagne = new THREE.Color('#f7ecd5');
const _tempMatrix = new THREE.Matrix4();
const _raycaster = new THREE.Raycaster();
const _mouseNDC = new THREE.Vector2();
const _hitNormal = new THREE.Vector3(0, 1, 0);
const _upAxis = new THREE.Vector3(0, 0, 1);
const _sparkPos = new THREE.Vector3();
const _rayClosest = new THREE.Vector3();
const _pushDir = new THREE.Vector3();

const VR_LIGHT_COLOR_PRESETS: Array<{
  id: string;
  hex: string;
  labelEn: string;
  labelHi: string;
}> = [
  { id: 'champagne', hex: '#f7ecd5', labelEn: 'Champagne', labelHi: 'शैम्पेन' },
  { id: 'sapphire', hex: '#38bdf8', labelEn: 'Electric Blue', labelHi: 'इलेक्ट्रिक ब्लू' },
  { id: 'violet', hex: '#c084fc', labelEn: 'Violet', labelHi: 'वायलेट' },
  { id: 'rose', hex: '#fb7185', labelEn: 'Crimson Rose', labelHi: 'क्रिमसन रोज़' },
  { id: 'emerald', hex: '#34d399', labelEn: 'Emerald', labelHi: 'एमरल्ड' },
  { id: 'amber', hex: '#fbbf24', labelEn: 'Amber Gold', labelHi: 'गोल्ड' },
];

function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.22, 'rgba(255,255,255,0.88)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

type StarfieldPresetId = 'sapphire' | 'purple' | 'gold';

interface StarfieldPalette {
  id: StarfieldPresetId;
  labelEn: string;
  labelHi: string;
  swatch: string;
  accentHex: string;
  bgHex: string;
  farColors: string[];
  twinkleColors: string[];
  nebulaColors: [string, string, string];
  nebulaOpacities: [number, number, number];
}

const STARFIELD_PALETTES: StarfieldPalette[] = [
  {
    id: 'sapphire',
    labelEn: 'Cosmic Sapphire',
    labelHi: 'कॉस्मिक नीलम',
    swatch: 'linear-gradient(135deg, #0ea5e9, #3b82f6 55%, #dbeeff)',
    accentHex: '#38bdf8',
    bgHex: '#020612',
    farColors: ['#e0f2fe', '#7dd3fc', '#38bdf8', '#93c5fd', '#bae6fd'],
    twinkleColors: ['#38bdf8', '#60a5fa', '#e0f2fe'],
    nebulaColors: ['#0284c7', '#2563eb', '#38bdf8'],
    nebulaOpacities: [0.16, 0.14, 0.11],
  },
  {
    id: 'purple',
    labelEn: 'Neon Purple',
    labelHi: 'नियॉन बैंगनी',
    swatch: 'linear-gradient(135deg, #7c3aed, #c084fc 55%, #f0abfc)',
    accentHex: '#d946ef',
    bgHex: '#080214',
    farColors: ['#f3e8ff', '#d8b4fe', '#c084fc', '#e879f9', '#a78bfa'],
    twinkleColors: ['#e879f9', '#c084fc', '#fae8ff'],
    nebulaColors: ['#9333ea', '#e879f9', '#6d28d9'],
    nebulaOpacities: [0.18, 0.15, 0.12],
  },
  {
    id: 'gold',
    labelEn: 'Golden Starlight',
    labelHi: 'सुनहरी तारामंडल',
    swatch: 'linear-gradient(135deg, #d97706, #fbbf24 55%, #fef3c7)',
    accentHex: '#fbbf24',
    bgHex: '#0c0702',
    farColors: ['#fffbeb', '#fde68a', '#fbbf24', '#fdba74', '#ffffff'],
    twinkleColors: ['#fbbf24', '#fde68a', '#fff7ed'],
    nebulaColors: ['#d97706', '#f59e0b', '#fbbf24'],
    nebulaOpacities: [0.15, 0.13, 0.1],
  },
];

export function WebXRVRModal({
  theme,
  lang,
  year,
  recipient,
  dressId,
  overrideImagePath,
  onClearOverride,
  onDressChange,
  studioLight,
  onStudioLightChange,
  initialMode = 'vr',
  isPlaying,
  onTogglePlay,
  onClose,
}: WebXRVRModalProps) {
  const isHi = lang === 'hi';
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const themeRef = useRef(theme);
  const playingRef = useRef(isPlaying);
  themeRef.current = theme;
  playingRef.current = isPlaying;

  const [isFullscreen, setIsFullscreen] = useState(false);

  const [xrMode, setXrMode] = useState<WebXRStageMode>(initialMode);
  const xrModeRef = useRef<WebXRStageMode>(initialMode);
  xrModeRef.current = xrMode;

  const [xrSupported, setXrSupported] = useState<boolean | null>(null);
  const [arSupported, setArSupported] = useState<boolean | null>(null);
  const [xrActive, setXrActive] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [xrMessage, setXrMessage] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [webglLost, setWebglLost] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [autoOrbit, setAutoOrbit] = useState(false);
  const autoOrbitRef = useRef(false);
  autoOrbitRef.current = autoOrbit;
  const [cameraPreset, setCameraPreset] = useState<'front' | 'hero' | 'room'>('front');
  const [starfieldPreset, setStarfieldPreset] = useState<StarfieldPresetId>('sapphire');
  const starfieldPresetRef = useRef<StarfieldPresetId>('sapphire');
  starfieldPresetRef.current = starfieldPreset;

  const [vrLightColor, setVrLightColor] = useState<string>(
    () => studioLight?.keyHex || theme.accent
  );
  const vrLightColorRef = useRef<string>(vrLightColor);
  vrLightColorRef.current = vrLightColor;

  const [vrLightLevel, setVrLightLevel] = useState<number>(() =>
    studioLight ? Math.max(20, Math.min(200, Math.round(studioLight.intensity))) : 100
  );
  const vrLightLevelRef = useRef<number>(vrLightLevel);
  vrLightLevelRef.current = vrLightLevel;

  useEffect(() => {
    if (!studioLight) return;
    if (studioLight.keyHex) {
      setVrLightColor(studioLight.keyHex);
    }
    if (Number.isFinite(studioLight.intensity)) {
      setVrLightLevel((prev) => {
        const synced = Math.max(20, Math.min(200, Math.round(studioLight.intensity)));
        // Keep VR boost above 150% if user explicitly boosted inside VR
        return prev > 150 && synced === 150 ? prev : synced;
      });
    }
  }, [studioLight]);

  const updateVrLighting = (nextColor: string, nextLevel: number) => {
    const clampedLevel = Math.max(20, Math.min(200, Math.round(nextLevel)));
    setVrLightColor(nextColor);
    vrLightColorRef.current = nextColor;
    setVrLightLevel(clampedLevel);
    vrLightLevelRef.current = clampedLevel;
    if (studioLight && onStudioLightChange) {
      onStudioLightChange({
        ...studioLight,
        keyHex: nextColor,
        intensity: Math.max(0, Math.min(150, clampedLevel)),
      });
    }
  };

  const gyro = useGyroTilt({ maxGamma: 28, maxBeta: 26 });
  const gyroActiveRef = useRef(gyro.active);
  gyroActiveRef.current = gyro.active;
  const gyroTiltDataRef = gyro.tiltRef;

  const launchFireworkRef = useRef<(() => void) | null>(null);
  const startXRRef = useRef<((mode?: WebXRStageMode) => Promise<void>) | null>(null);
  const endXRRef = useRef<(() => Promise<void>) | null>(null);
  const applyModeToSceneRef = useRef<((mode: WebXRStageMode) => void) | null>(null);
  const applyStarfieldPaletteRef = useRef<((id: StarfieldPresetId) => void) | null>(null);
  const applyDressTextureRef = useRef<((imagePath: string) => void) | null>(null);
  const applyCameraPresetRef = useRef<((preset: 'front' | 'hero' | 'room') => void) | null>(null);

  const stopCameraFeed = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const startCameraFeed = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setXrMessage(
        isHi
          ? 'कैमरा उपलब्ध नहीं है — पारदर्शी होलोग्राम प्रीव्यू सक्रिय है।'
          : 'Camera feed unavailable — showing transparent holographic preview.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraActive(true);
    } catch {
      setXrMessage(
        isHi
          ? 'असली कमरे पर प्रोजेक्शन के लिए कैमरा अनुमति दें।'
          : 'Allow camera access to project the hologram onto your real room.'
      );
    }
  };

  // Stop camera cleanly on unmount
  useEffect(() => {
    return () => {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Check real WebXR VR & Mixed Reality (immersive-ar) headset capability
  useEffect(() => {
    let active = true;
    const nav = navigator as Navigator & {
      xr?: { isSessionSupported: (mode: string) => Promise<boolean> };
    };
    if (nav.xr && typeof nav.xr.isSessionSupported === 'function') {
      nav.xr
        .isSessionSupported('immersive-vr')
        .then((ok) => {
          if (active) setXrSupported(ok);
        })
        .catch(() => {
          if (active) setXrSupported(false);
        });
      nav.xr
        .isSessionSupported('immersive-ar')
        .then((ok) => {
          if (active) setArSupported(ok);
        })
        .catch(() => {
          if (active) setArSupported(false);
        });
    } else {
      setXrSupported(false);
      setArSupported(false);
    }
    return () => {
      active = false;
    };
  }, []);

  // Keep Three.js background/floor visibility synced with MR toggle
  useEffect(() => {
    applyModeToSceneRef.current?.(xrMode);
  }, [xrMode]);

  // Apply starfield color palette updates live in-place without recreating WebGL
  useEffect(() => {
    applyStarfieldPaletteRef.current?.(starfieldPreset);
  }, [starfieldPreset]);

  // Swap the 3D hologram portrait texture in-place when dress or welcome girl changes
  const activeDress = getDressById(dressId);
  const resolvedHoloPath = overrideImagePath || activeDress.imagePath;
  const dressPathRef = useRef(resolvedHoloPath);
  dressPathRef.current = resolvedHoloPath;
  useEffect(() => {
    applyDressTextureRef.current?.(resolvedHoloPath);
  }, [resolvedHoloPath]);

  // Keyboard shortcut: H collapses dock, F toggles fullscreen, Escape exits VR view
  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key.toLowerCase() === 'h') setDockCollapsed((v) => !v);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      }
    } catch {
      // Fullscreen may be blocked inside embedded frames
    }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL strictly for rendering cost parameters
    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#02050c');
    scene.fog = new THREE.FogExp2('#02050c', 0.032);

    let viewportWidth = container.clientWidth || window.innerWidth;
    let viewportHeight = container.clientHeight || window.innerHeight;
    let wasStereoRendering = false;

    const camera = new THREE.PerspectiveCamera(
      62,
      (xrModeRef.current === 'stereo' ? viewportWidth / 2 : viewportWidth) /
        Math.max(1, viewportHeight),
      0.1,
      140
    );
    camera.position.set(0, 1.85, 5.2);
    const stereoCam = new THREE.StereoCamera();
    stereoCam.eyeSep = 0.064;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(
        isHi
          ? 'इस डिवाइस या ब्राउज़र में 3D/WebGL उपलब्ध नहीं है।'
          : '3D WebGL rendering could not start on this browser or device.'
      );
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(viewportWidth, viewportHeight);
    renderer.setClearColor(0x02050c, 1);
    renderer.xr.enabled = true;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => {
      setWebglLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Studio reflection map for metallic pedestal bevels
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.75, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.4;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    let isUserOrbiting = false;
    let camTransitionActive = false;
    const camGoalPos = new THREE.Vector3(0, 1.85, 5.2);
    const camGoalTarget = new THREE.Vector3(0, 1.75, 0);
    const _orbitOffset = new THREE.Vector3();

    const onOrbitStart = () => {
      isUserOrbiting = true;
      camTransitionActive = false;
      if (autoOrbitRef.current) {
        setAutoOrbit(false);
      }
    };
    const onOrbitEnd = () => {
      isUserOrbiting = false;
    };
    controls.addEventListener('start', onOrbitStart);
    controls.addEventListener('end', onOrbitEnd);

    applyCameraPresetRef.current = (preset: 'front' | 'hero' | 'room') => {
      if (preset === 'front') {
        camGoalPos.set(0, 1.85, 5.2);
        camGoalTarget.set(0, 1.75, 0);
      } else if (preset === 'hero') {
        camGoalPos.set(1.65, 1.05, 4.15);
        camGoalTarget.set(0, 2.05, 0);
      } else {
        camGoalPos.set(-3.4, 3.25, 7.1);
        camGoalTarget.set(0, 1.85, 0);
      }
      camTransitionActive = true;
    };

    const primaryHex = new THREE.Color(themeRef.current.accent);
    const secondaryHex = new THREE.Color(themeRef.current.secondary);

    // Warm/cool lighting rig
    const hemi = new THREE.HemisphereLight('#b6d8ff', '#070b18', 0.75);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff2dd', 1.45);
    keyLight.position.set(4, 9, 6);
    scene.add(keyLight);

    const holoPoint = new THREE.PointLight(primaryHex, 6.5, 16, 1.6);
    holoPoint.position.set(0, 0.8, 0.4);
    scene.add(holoPoint);

    const rimPoint = new THREE.PointLight(secondaryHex, 3.8, 18, 1.8);
    rimPoint.position.set(0, 4.2, -3.2);
    scene.add(rimPoint);

    // Ground reflective plane + subtle polar grid
    const floorGeo = new THREE.CircleGeometry(36, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#040914',
      metalness: 0.72,
      roughness: 0.32,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    scene.add(floor);

    const grid = new THREE.PolarGridHelper(18, 16, 10, 64, primaryHex.clone(), '#11223d');
    grid.position.y = 0.015;
    scene.add(grid);

    // Composite multi-part holographic projector pedestal (bottom-center grounded at y=0)
    const pedestalGroup = new THREE.Group();
    const metalDark = new THREE.MeshStandardMaterial({
      color: '#0b1426',
      metalness: 0.9,
      roughness: 0.24,
    });
    const metalTrim = new THREE.MeshStandardMaterial({
      color: '#3a5678',
      metalness: 0.95,
      roughness: 0.16,
    });
    const emitterMat = new THREE.MeshStandardMaterial({
      color: primaryHex,
      emissive: primaryHex,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.1,
    });

    const baseTier = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.98, 0.18, 48), metalDark);
    baseTier.position.y = 0.09;
    pedestalGroup.add(baseTier);

    const midTier = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.66, 0.14, 48), metalTrim);
    midTier.position.y = 0.25;
    pedestalGroup.add(midTier);

    const innerCap = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.24, 0.08, 48), metalDark);
    innerCap.position.y = 0.34;
    pedestalGroup.add(innerCap);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.03, 48), emitterMat);
    lens.position.y = 0.385;
    pedestalGroup.add(lens);

    // Instanced illuminated bezel lights around the pedestal edge
    const lightCount = 24;
    const ledGeo = new THREE.BoxGeometry(0.14, 0.05, 0.09);
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: primaryHex,
      emissiveIntensity: 2.6,
      roughness: 0.25,
    });
    const ledInst = new THREE.InstancedMesh(ledGeo, ledMat, lightCount);
    for (let i = 0; i < lightCount; i++) {
      const ang = (i / lightCount) * Math.PI * 2;
      _dummy.position.set(Math.cos(ang) * 1.54, 0.26, Math.sin(ang) * 1.54);
      _dummy.rotation.set(0, -ang + Math.PI / 2, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      ledInst.setMatrixAt(i, _dummy.matrix);
    }
    ledInst.instanceMatrix.needsUpdate = true;
    ledInst.computeBoundingSphere();
    pedestalGroup.add(ledInst);

    scene.add(pedestalGroup);

    // Counter-rotating holographic orbital energy rings
    const ringGeoA = new THREE.TorusGeometry(1.92, 0.022, 12, 96);
    const ringMatA = new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringA = new THREE.Mesh(ringGeoA, ringMatA);
    ringA.rotation.x = Math.PI / 2;
    ringA.position.y = 0.44;
    scene.add(ringA);

    const ringGeoB = new THREE.TorusGeometry(1.36, 0.018, 12, 72);
    const ringMatB = new THREE.MeshBasicMaterial({
      color: secondaryHex,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringB = new THREE.Mesh(ringGeoB, ringMatB);
    ringB.rotation.x = Math.PI / 2;
    ringB.position.y = 0.56;
    scene.add(ringB);

    // Volumetric translucent projection cone rising upward
    const beamGeo = new THREE.ConeGeometry(2.1, 3.6, 48, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beamCone = new THREE.Mesh(beamGeo, beamMat);
    beamCone.rotation.x = Math.PI; // inverted cone expanding upward
    beamCone.position.y = 2.15;
    scene.add(beamCone);

    // Main floating holographic portrait artwork plane (wrapped in billboard group so 360° orbit always stays vivid)
    const texLoader = new THREE.TextureLoader();
    texLoader.setCrossOrigin('anonymous');
    let currentHoloTexture: THREE.Texture = texLoader.load(
      dressPathRef.current,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      },
      undefined,
      () => {
        setXrMessage(
          isHi
            ? 'होलोग्राम इमेज लोड नहीं हो सकी — डिफ़ॉल्ट ड्रेस चुनें।'
            : 'Could not load custom hologram image — try selecting an outfit below.'
        );
      }
    );
    currentHoloTexture.colorSpace = THREE.SRGBColorSpace;
    currentHoloTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const holoGroup = new THREE.Group();
    holoGroup.position.set(0, 2.02, 0);
    scene.add(holoGroup);

    const holoPlaneGeo = new THREE.PlaneGeometry(3.2, 3.2);
    const holoPlaneMat = new THREE.MeshBasicMaterial({
      map: currentHoloTexture,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const holoPlane = new THREE.Mesh(holoPlaneGeo, holoPlaneMat);
    holoPlane.position.set(0, 0, 0);
    holoGroup.add(holoPlane);

    // Rear volumetric depth ghost shell (shared texture, zero extra VRAM) for real 3D thickness when orbiting
    const holoBackGhostMat = new THREE.MeshBasicMaterial({
      map: currentHoloTexture,
      color: primaryHex,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const holoBackGhost = new THREE.Mesh(holoPlaneGeo, holoBackGhostMat);
    holoBackGhost.position.set(0, -0.015, -0.18);
    holoBackGhost.scale.set(1.045, 1.045, 1);
    holoGroup.add(holoBackGhost);

    // Thin forward holographic parallax sheen slice for volumetric pop-out depth
    const holoFrontRimMat = new THREE.MeshBasicMaterial({
      map: currentHoloTexture,
      color: secondaryHex,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const holoFrontRim = new THREE.Mesh(holoPlaneGeo, holoFrontRimMat);
    holoFrontRim.position.set(0, 0.01, 0.14);
    holoFrontRim.scale.set(0.99, 0.99, 1);
    holoGroup.add(holoFrontRim);

    // Rising volumetric projector energy motes flowing inside the inverted beam cone
    const beamMoteCount = 90;
    const beamMotePos = new Float32Array(beamMoteCount * 3);
    const beamMoteMeta = Array.from({ length: beamMoteCount }, () => {
      const y = 0.25 + Math.random() * 3.55;
      return {
        angle: Math.random() * Math.PI * 2,
        radialFrac: 0.15 + Math.random() * 0.78,
        y,
        rise: 0.35 + Math.random() * 0.55,
        swirl: (Math.random() - 0.5) * 0.9,
      };
    });
    for (let i = 0; i < beamMoteCount; i++) {
      const m = beamMoteMeta[i];
      const coneR = (0.32 + (m.y / 3.8) * 1.35) * m.radialFrac;
      beamMotePos[i * 3] = Math.cos(m.angle) * coneR;
      beamMotePos[i * 3 + 1] = m.y;
      beamMotePos[i * 3 + 2] = Math.sin(m.angle) * coneR;
    }
    const beamMoteGeo = new THREE.BufferGeometry();
    beamMoteGeo.setAttribute('position', new THREE.BufferAttribute(beamMotePos, 3));
    const beamMoteMat = new THREE.PointsMaterial({
      color: primaryHex,
      size: 0.065,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beamMotes = new THREE.Points(beamMoteGeo, beamMoteMat);
    scene.add(beamMotes);

    // Curved procedural greeting banner overhead in 3D space (horizontally un-mirrored for inner BackSide arc)
    const bannerCanvas = document.createElement('canvas');
    bannerCanvas.width = 1024;
    bannerCanvas.height = 180;
    const bctx = bannerCanvas.getContext('2d');
    if (bctx) {
      bctx.clearRect(0, 0, bannerCanvas.width, bannerCanvas.height);
      bctx.textAlign = 'center';
      bctx.textBaseline = 'middle';
      bctx.fillStyle = themeRef.current.accentSoft;
      bctx.shadowColor = themeRef.current.accent;
      bctx.shadowBlur = 24;
      bctx.font = '600 66px "Cormorant Garamond", Georgia, serif';
      const title = recipient.trim()
        ? `Happy New Year ${year}, ${recipient.trim()}`
        : `Happy New Year ${year}`;
      bctx.fillText(title, bannerCanvas.width / 2, bannerCanvas.height / 2, 960);
    }
    const bannerTex = new THREE.CanvasTexture(bannerCanvas);
    bannerTex.colorSpace = THREE.SRGBColorSpace;
    bannerTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    bannerTex.wrapS = THREE.RepeatWrapping;
    bannerTex.repeat.x = -1;
    bannerTex.offset.x = 1;
    const bannerGeo = new THREE.CylinderGeometry(5.6, 5.6, 1.05, 48, 1, true, -0.58, 1.16);
    const bannerMat = new THREE.MeshBasicMaterial({
      map: bannerTex,
      transparent: true,
      opacity: 0.92,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
    bannerMesh.position.set(0, 4.35, 0);
    bannerMesh.rotation.y = Math.PI;
    scene.add(bannerMesh);

    // Procedural glowing radial sprite shared across stars, sparks, aura & firework bursts
    const glowSpriteTex = createSoftGlowTexture();

    // Ground reflective caustic aura beneath the projector pedestal
    const causticGeo = new THREE.PlaneGeometry(7.6, 7.6);
    const causticMat = new THREE.MeshBasicMaterial({
      map: glowSpriteTex,
      color: '#f2e4c7',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const causticDisc = new THREE.Mesh(causticGeo, causticMat);
    causticDisc.rotation.x = -Math.PI / 2;
    causticDisc.position.y = 0.022;
    scene.add(causticDisc);

    // Volumetric vertical champagne optical scan ring gliding smoothly around the hologram portrait
    const scanRingGeo = new THREE.TorusGeometry(1.16, 0.015, 10, 72);
    const scanRingMat = new THREE.MeshBasicMaterial({
      color: '#f7ecd5',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const scanRing = new THREE.Mesh(scanRingGeo, scanRingMat);
    scanRing.rotation.x = Math.PI / 2;
    scanRing.position.y = 1.9;
    scene.add(scanRing);

    // Architectural Champagne-Glass Sanctuary Orbital Arches framing the 360° VR stage
    const sanctuaryGroup = new THREE.Group();
    const archGeoA = new THREE.TorusGeometry(4.45, 0.018, 12, 120);
    const archMatA = new THREE.MeshBasicMaterial({
      color: '#f2e4c7',
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const archMeshA = new THREE.Mesh(archGeoA, archMatA);
    archMeshA.position.y = 2.2;
    archMeshA.rotation.set(0.28, 0.2, 0.16);
    sanctuaryGroup.add(archMeshA);

    const archGeoB = new THREE.TorusGeometry(5.15, 0.014, 10, 120);
    const archMatB = new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const archMeshB = new THREE.Mesh(archGeoB, archMatB);
    archMeshB.position.y = 2.25;
    archMeshB.rotation.set(-0.24, 0.45, -0.22);
    sanctuaryGroup.add(archMeshB);

    const archGeoC = new THREE.TorusGeometry(6.0, 0.015, 10, 120);
    const archMatC = new THREE.MeshBasicMaterial({
      color: secondaryHex,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const archMeshC = new THREE.Mesh(archGeoC, archMatC);
    archMeshC.position.y = 2.15;
    archMeshC.rotation.set(Math.PI / 2 - 0.12, 0, 0.08);
    sanctuaryGroup.add(archMeshC);
    scene.add(sanctuaryGroup);

    // Enhanced Multi-Layer 3D Starfield Backdrop (hidden in MR pass-through)
    const starFieldGroup = new THREE.Group();

    // Layer 1: Deep vertex-colored cosmic dome (1800 stars)
    const farStarCount = 1800;
    const farStarPositions = new Float32Array(farStarCount * 3);
    const farStarColors = new Float32Array(farStarCount * 3);
    const farStarBrightness = new Float32Array(farStarCount);
    for (let i = 0; i < farStarCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 1.12 - 0.12); // full upper dome + subtle horizon wrap
      const r = 24 + Math.random() * 44;
      farStarPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      farStarPositions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) - 0.5;
      farStarPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      farStarBrightness[i] = 0.55 + Math.random() * 0.45;
    }
    const farStarGeo = new THREE.BufferGeometry();
    farStarGeo.setAttribute('position', new THREE.BufferAttribute(farStarPositions, 3));
    farStarGeo.setAttribute('color', new THREE.BufferAttribute(farStarColors, 3));
    const farStarMat = new THREE.PointsMaterial({
      size: 0.36,
      map: glowSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const farStars = new THREE.Points(farStarGeo, farStarMat);
    starFieldGroup.add(farStars);

    // Layer 2: Brighter hero twinkling stars that gently shimmer with the music
    const twinkleCount = 260;
    const twinklePositions = new Float32Array(twinkleCount * 3);
    const twinkleColors = new Float32Array(twinkleCount * 3);
    const twinkleBaseColors = new Float32Array(twinkleCount * 3);
    const twinkleMeta = Array.from({ length: twinkleCount }, (_, i) => {
      const tint = i % 3 === 0 ? primaryHex : i % 3 === 1 ? secondaryHex : new THREE.Color('#fff5d6');
      return {
        phase: Math.random() * Math.PI * 2,
        speed: 1.4 + Math.random() * 2.8,
        tint,
      };
    });
    for (let i = 0; i < twinkleCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.88 + 0.12);
      const r = 20 + Math.random() * 28;
      twinklePositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      twinklePositions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 1.2;
      twinklePositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = twinkleMeta[i].tint;
      twinkleBaseColors[i * 3] = c.r;
      twinkleBaseColors[i * 3 + 1] = c.g;
      twinkleBaseColors[i * 3 + 2] = c.b;
      twinkleColors[i * 3] = c.r;
      twinkleColors[i * 3 + 1] = c.g;
      twinkleColors[i * 3 + 2] = c.b;
    }
    const twinkleGeo = new THREE.BufferGeometry();
    twinkleGeo.setAttribute('position', new THREE.BufferAttribute(twinklePositions, 3));
    twinkleGeo.setAttribute('color', new THREE.BufferAttribute(twinkleColors, 3));
    const twinkleMat = new THREE.PointsMaterial({
      size: 0.72,
      map: glowSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const twinkleStars = new THREE.Points(twinkleGeo, twinkleMat);
    starFieldGroup.add(twinkleStars);

    // Layer 3: Subtle ambient cosmic nebula clouds framing the horizon
    const nebulaSprites: THREE.Sprite[] = [];
    const nebulaConfigs = [
      { pos: [-14, 10, -24], scale: 26, color: primaryHex, opacity: 0.14 },
      { pos: [16, 12, -26], scale: 28, color: secondaryHex, opacity: 0.12 },
      { pos: [0, 15, -32], scale: 34, color: primaryHex, opacity: 0.1 },
    ];
    for (const nc of nebulaConfigs) {
      const nMat = new THREE.SpriteMaterial({
        map: glowSpriteTex,
        color: nc.color,
        transparent: true,
        opacity: nc.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(nMat);
      sprite.position.set(nc.pos[0], nc.pos[1], nc.pos[2]);
      sprite.scale.set(nc.scale, nc.scale * 0.65, 1);
      starFieldGroup.add(sprite);
      nebulaSprites.push(sprite);
    }

    scene.add(starFieldGroup);

    // 280-particle 3D double-helix holographic dust vortex around central hologram
    const xrVortexCount = 280;
    const xrVortexPos = new Float32Array(xrVortexCount * 3);
    const xrVortexCol = new Float32Array(xrVortexCount * 3);
    const xrVortexAngle = new Float32Array(xrVortexCount);
    const xrVortexHeight = new Float32Array(xrVortexCount);
    const xrVortexRadius = new Float32Array(xrVortexCount);
    const xrVortexSpeed = new Float32Array(xrVortexCount);
    const xrVortexRise = new Float32Array(xrVortexCount);
    const xrVortexPhase = new Float32Array(xrVortexCount);
    const xrVortexTint = new Uint8Array(xrVortexCount); // 0 primary, 1 secondary, 2 white
    for (let i = 0; i < xrVortexCount; i++) {
      const strand = i % 3;
      const baseAngle = (i / xrVortexCount) * Math.PI * 10 + (strand === 1 ? Math.PI : 0);
      xrVortexAngle[i] = baseAngle;
      xrVortexHeight[i] = (i / xrVortexCount) * 3.85;
      xrVortexRadius[i] = strand === 2 ? 1.15 + Math.random() * 0.85 : 0.92 + Math.random() * 0.42;
      xrVortexSpeed[i] = strand === 2 ? 3.1 + Math.random() * 2.1 : 5.2 + Math.random() * 2.3;
      xrVortexRise[i] = 1.65 + Math.random() * 1.45;
      xrVortexPhase[i] = Math.random() * Math.PI * 2;
      xrVortexTint[i] = i % 5 === 0 ? 2 : i % 2 === 0 ? 0 : 1;
      xrVortexPos[i * 3] = Math.cos(baseAngle) * xrVortexRadius[i];
      xrVortexPos[i * 3 + 1] = 0.25 + xrVortexHeight[i];
      xrVortexPos[i * 3 + 2] = Math.sin(baseAngle) * xrVortexRadius[i];
      xrVortexCol[i * 3] = 1;
      xrVortexCol[i * 3 + 1] = 1;
      xrVortexCol[i * 3 + 2] = 1;
    }
    const xrVortexGeo = new THREE.BufferGeometry();
    const xrVortexPosAttr = new THREE.BufferAttribute(xrVortexPos, 3);
    const xrVortexColAttr = new THREE.BufferAttribute(xrVortexCol, 3);
    xrVortexGeo.setAttribute('position', xrVortexPosAttr);
    xrVortexGeo.setAttribute('color', xrVortexColAttr);
    const xrVortexMat = new THREE.PointsMaterial({
      size: 0.19,
      map: glowSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const xrVortexPoints = new THREE.Points(xrVortexGeo, xrVortexMat);
    xrVortexPoints.visible = false;
    scene.add(xrVortexPoints);

    const xrVortexRingGeoA = new THREE.TorusGeometry(1.52, 0.032, 10, 72);
    const xrVortexRingMatA = new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const xrVortexRingA = new THREE.Mesh(xrVortexRingGeoA, xrVortexRingMatA);
    xrVortexRingA.rotation.x = Math.PI / 2;
    xrVortexRingA.visible = false;
    scene.add(xrVortexRingA);

    const xrVortexRingGeoB = new THREE.TorusGeometry(1.74, 0.02, 10, 72);
    const xrVortexRingMatB = new THREE.MeshBasicMaterial({
      color: '#f0f9ff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const xrVortexRingB = new THREE.Mesh(xrVortexRingGeoB, xrVortexRingMatB);
    xrVortexRingB.rotation.x = Math.PI / 2;
    xrVortexRingB.visible = false;
    scene.add(xrVortexRingB);

    const _xrVortexWhite = new THREE.Color('#f0f9ff');
    let xrVortexEnergy = 0;
    let xrVortexTime = 0;

    // Interactive floating ambient firework sparks drifting around the stage
    const floatingSparkCount = 150;
    const sparkPositions = new Float32Array(floatingSparkCount * 3);
    const sparkColors = new Float32Array(floatingSparkCount * 3);
    const sparkMeta = Array.from({ length: floatingSparkCount }, (_, i) => {
      const angle = Math.random() * Math.PI * 2;
      const radius = 2.0 + Math.random() * 8.5;
      const y = 0.6 + Math.random() * 6.8;
      const tint =
        i % 3 === 0
          ? new THREE.Color('#ffe8a3')
          : i % 3 === 1
            ? new THREE.Color(themeRef.current.accentSoft)
            : secondaryHex.clone();
      return {
        x: Math.cos(angle) * radius,
        y,
        z: Math.sin(angle) * radius,
        vx: (Math.random() - 0.5) * 0.18,
        vy: 0.22 + Math.random() * 0.36,
        vz: (Math.random() - 0.5) * 0.18,
        phase: Math.random() * Math.PI * 2,
        tint,
        excited: 0,
      };
    });
    for (let i = 0; i < floatingSparkCount; i++) {
      const sm = sparkMeta[i];
      sparkPositions[i * 3] = sm.x;
      sparkPositions[i * 3 + 1] = sm.y;
      sparkPositions[i * 3 + 2] = sm.z;
      sparkColors[i * 3] = sm.tint.r;
      sparkColors[i * 3 + 1] = sm.tint.g;
      sparkColors[i * 3 + 2] = sm.tint.b;
    }
    const floatingSparkGeo = new THREE.BufferGeometry();
    floatingSparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
    floatingSparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3));
    const floatingSparkMat = new THREE.PointsMaterial({
      size: 0.24,
      map: glowSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const floatingSparks = new THREE.Points(floatingSparkGeo, floatingSparkMat);
    floatingSparks.frustumCulled = false;
    scene.add(floatingSparks);

    // Orbiting rising holographic aura particles
    const auraCount = 180;
    const auraPositions = new Float32Array(auraCount * 3);
    const auraMeta = Array.from({ length: auraCount }, () => ({
      angle: Math.random() * Math.PI * 2,
      radius: 1.0 + Math.random() * 2.2,
      y: Math.random() * 4.2,
      speed: 0.35 + Math.random() * 0.75,
      orbit: (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.45),
    }));
    const auraGeo = new THREE.BufferGeometry();
    auraGeo.setAttribute('position', new THREE.BufferAttribute(auraPositions, 3));
    const auraMat = new THREE.PointsMaterial({
      color: primaryHex,
      size: 0.2,
      map: glowSpriteTex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraPoints = new THREE.Points(auraGeo, auraMat);
    scene.add(auraPoints);

    // Live 3D firework bursts
    const bursts: Burst3D[] = [];
    const spawnFireworkBurst = () => {
      const count = 90;
      const positions = new Float32Array(count * 3);
      const velocities = new Float32Array(count * 3);
      const angle = Math.random() * Math.PI * 2;
      const dist = 6 + Math.random() * 7;
      const ox = Math.cos(angle) * dist;
      const oy = 4.2 + Math.random() * 4.6;
      const oz = -4 - Math.random() * 8;

      for (let i = 0; i < count; i++) {
        positions[i * 3] = ox;
        positions[i * 3 + 1] = oy;
        positions[i * 3 + 2] = oz;

        const u = Math.random() * 2 - 1;
        const t = Math.random() * Math.PI * 2;
        const s = Math.sqrt(1 - u * u);
        const speed = 1.8 + Math.random() * 3.4;
        velocities[i * 3] = s * Math.cos(t) * speed;
        velocities[i * 3 + 1] = u * speed;
        velocities[i * 3 + 2] = s * Math.sin(t) * speed;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const useSecondary = Math.random() > 0.45;
      _tempColor.set(useSecondary ? themeRef.current.secondary : themeRef.current.accent);
      const mat = new THREE.PointsMaterial({
        color: _tempColor.clone(),
        size: 0.34,
        map: glowSpriteTex,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const pts = new THREE.Points(geo, mat);
      scene.add(pts);
      bursts.push({ points: pts, velocities, material: mat, age: 0, maxAge: 2.3 });
      musicEngine.playFireworkBurst(0.6);
    };

    launchFireworkRef.current = spawnFireworkBurst;

    // Interactive 3D sparkler bursts ignited at exact raycast hit points
    const sparklers: SparklerBurst3D[] = [];
    const interactiveTargets: THREE.Object3D[] = [
      holoPlane,
      beamCone,
      bannerMesh,
      baseTier,
      midTier,
      innerCap,
      lens,
    ];
    let lastSparklerAudioAt = 0;

    const spawnSparklerAt = (point: THREE.Vector3, count = 42) => {
      const positions = new Float32Array(count * 3);
      const velocities = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = point.x;
        positions[i * 3 + 1] = point.y;
        positions[i * 3 + 2] = point.z;

        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI;
        const speed = 0.8 + Math.random() * 2.4;
        velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
        velocities[i * 3 + 1] = Math.abs(Math.cos(phi)) * speed * 1.15 + 0.55;
        velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pick = Math.random();
      _tempColor.set(
        pick > 0.62
          ? '#fff3b0'
          : pick > 0.3
            ? themeRef.current.accentSoft
            : themeRef.current.secondary
      );
      const mat = new THREE.PointsMaterial({
        color: _tempColor.clone(),
        size: 0.18,
        map: glowSpriteTex,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const pts = new THREE.Points(geo, mat);
      scene.add(pts);
      sparklers.push({ points: pts, velocities, material: mat, age: 0, maxAge: 0.85 });

      const now = performance.now();
      if (now - lastSparklerAudioAt > 260) {
        lastSparklerAudioAt = now;
        musicEngine.playFireworkBurst(0.28);
      }
    };

    // Glowing hover reticle ring shown when controller ray or pointer aims at the stage
    const reticleGeo = new THREE.TorusGeometry(0.11, 0.014, 12, 32);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: '#fff6c2',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const reticle = new THREE.Mesh(reticleGeo, reticleMat);
    reticle.visible = false;
    scene.add(reticle);

    const reticleCoreGeo = new THREE.SphereGeometry(0.032, 12, 12);
    const reticleCoreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const reticleCore = new THREE.Mesh(reticleCoreGeo, reticleCoreMat);
    reticle.add(reticleCore);

    // WebXR headset session start / end handlers + controller laser pointers
    let currentXRSession: XRSession | null = null;
    const activeTriggers = [false, false];
    const laserLines: THREE.Line[] = [];
    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -1),
    ]);
    const laserMat = new THREE.LineBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
    });

    const controller0 = renderer.xr.getController(0);
    const controller1 = renderer.xr.getController(1);
    const controllers = [controller0, controller1];

    const raycastFromController = (ctrl: THREE.Object3D): THREE.Intersection | null => {
      _tempMatrix.identity().extractRotation(ctrl.matrixWorld);
      _raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
      _raycaster.ray.direction.set(0, 0, -1).applyMatrix4(_tempMatrix);
      const hits = _raycaster.intersectObjects(interactiveTargets, false);
      return hits.length > 0 ? hits[0] : null;
    };

    const controllerHandlers = controllers.map((ctrl, idx) => {
      const line = new THREE.Line(laserGeo, laserMat);
      line.name = `xr-laser-${idx}`;
      line.scale.z = 8;
      ctrl.add(line);
      laserLines.push(line);

      const onSelectStart = () => {
        activeTriggers[idx] = true;
        const hit = raycastFromController(ctrl);
        if (hit) {
          spawnSparklerAt(hit.point, 56);
        } else {
          spawnFireworkBurst();
        }
      };
      const onSelectEnd = () => {
        activeTriggers[idx] = false;
      };
      ctrl.addEventListener('selectstart', onSelectStart);
      ctrl.addEventListener('selectend', onSelectEnd);
      scene.add(ctrl);
      return { ctrl, onSelectStart, onSelectEnd };
    });

    // Track active interaction ray so nearby floating firework sparks swirl & flare
    let pointerRayActive = false;
    const pointerRay = new THREE.Ray();

    const setRaycasterFromPointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      _mouseNDC.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

      if (xrModeRef.current === 'stereo') {
        const isLeft = relX < 0.5;
        _mouseNDC.x = (isLeft ? relX * 2 : (relX - 0.5) * 2) * 2 - 1;
        camera.updateMatrixWorld();
        stereoCam.update(camera);
        const eyeCam = isLeft ? stereoCam.cameraL : stereoCam.cameraR;
        eyeCam.matrixWorld.copy(eyeCam.matrix);
        _raycaster.setFromCamera(_mouseNDC, eyeCam);
      } else {
        _mouseNDC.x = relX * 2 - 1;
        _raycaster.setFromCamera(_mouseNDC, camera);
      }
    };

    // Desktop / mobile 3D preview pointer raycast sparkler interaction
    let pointerDownPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (renderer.xr.isPresenting) return;
      const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moveDist > 8) return; // ignore orbit drag gestures
      setRaycasterFromPointer(e);
      const hits = _raycaster.intersectObjects(interactiveTargets, false);
      if (hits.length > 0) {
        spawnSparklerAt(hits[0].point, 62);
      } else {
        // Igniting floating sparks anywhere in the 3D sky spawns an instant sparkler flare
        _sparkPos.copy(_raycaster.ray.origin).addScaledVector(_raycaster.ray.direction, 6.8);
        spawnSparklerAt(_sparkPos, 54);
      }
    };
    let lastHoverRaycast = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (renderer.xr.isPresenting) return;
      const now = performance.now();
      if (now - lastHoverRaycast < 40) return;
      lastHoverRaycast = now;
      setRaycasterFromPointer(e);
      pointerRay.copy(_raycaster.ray);
      pointerRayActive = true;
      const hits = _raycaster.intersectObjects(interactiveTargets, false);
      if (hits.length > 0) {
        reticle.visible = true;
        reticle.position.copy(hits[0].point);
        if (hits[0].face) {
          _hitNormal.copy(hits[0].face.normal).transformDirection(hits[0].object.matrixWorld);
          reticle.quaternion.setFromUnitVectors(_upAxis, _hitNormal);
        }
        renderer.domElement.style.cursor = 'crosshair';
      } else {
        reticle.visible = false;
        renderer.domElement.style.cursor = 'grab';
      }
    };
    const onPointerLeave = () => {
      pointerRayActive = false;
    };
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const vrBgColor = new THREE.Color('#020612');
    const vrFog = new THREE.FogExp2('#020612', 0.032);

    // Pre-allocated buffers for zero-GC smooth crossfade between cosmic backdrops
    const PALETTE_FADE_DURATION = 0.85;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fromBgColor = new THREE.Color('#020612');
    const targetBgColor = new THREE.Color('#020612');
    const fromFarColors = new Float32Array(farStarCount * 3);
    const targetFarColors = new Float32Array(farStarCount * 3);
    const fromTwinkleColors = new Float32Array(twinkleCount * 3);
    const targetTwinkleColors = new Float32Array(twinkleCount * 3);
    const fromNebulaColors = nebulaSprites.map(() => new THREE.Color());
    const targetNebulaColors = nebulaSprites.map(() => new THREE.Color());
    const fromNebulaOpacities = new Float32Array(nebulaSprites.length);
    const targetNebulaOpacities = new Float32Array(nebulaSprites.length);
    let paletteFadeProgress = 1;
    let paletteInitialized = false;

    const farColAttrInit = farStarGeo.getAttribute('color') as THREE.BufferAttribute;

    const applyStarfieldPalette = (presetId: StarfieldPresetId) => {
      const palette =
        STARFIELD_PALETTES.find((p) => p.id === presetId) ?? STARFIELD_PALETTES[0];

      const farPaletteColors = palette.farColors.map((hex) => new THREE.Color(hex));
      const twinklePaletteColors = palette.twinkleColors.map((hex) => new THREE.Color(hex));
      const shouldSnap = !paletteInitialized || prefersReducedMotion;

      if (shouldSnap) {
        paletteInitialized = true;
        paletteFadeProgress = 1;

        vrBgColor.set(palette.bgHex);
        fromBgColor.copy(vrBgColor);
        targetBgColor.copy(vrBgColor);
        vrFog.color.copy(vrBgColor);
        if (xrModeRef.current !== 'mr') {
          scene.background = vrBgColor;
          scene.fog = vrFog;
          renderer.setClearColor(vrBgColor.getHex(), 1);
        }

        for (let i = 0; i < farStarCount; i++) {
          const tint = farPaletteColors[i % farPaletteColors.length];
          const bright = farStarBrightness[i];
          const r = tint.r * bright;
          const g = tint.g * bright;
          const b = tint.b * bright;
          const o = i * 3;
          fromFarColors[o] = targetFarColors[o] = r;
          fromFarColors[o + 1] = targetFarColors[o + 1] = g;
          fromFarColors[o + 2] = targetFarColors[o + 2] = b;
          farColAttrInit.setXYZ(i, r, g, b);
        }
        farColAttrInit.needsUpdate = true;

        for (let i = 0; i < twinkleCount; i++) {
          const c = twinklePaletteColors[i % twinklePaletteColors.length];
          twinkleMeta[i].tint = c;
          const o = i * 3;
          fromTwinkleColors[o] = targetTwinkleColors[o] = twinkleBaseColors[o] = c.r;
          fromTwinkleColors[o + 1] = targetTwinkleColors[o + 1] = twinkleBaseColors[o + 1] = c.g;
          fromTwinkleColors[o + 2] = targetTwinkleColors[o + 2] = twinkleBaseColors[o + 2] = c.b;
        }

        nebulaSprites.forEach((sprite, idx) => {
          const mat = sprite.material as THREE.SpriteMaterial;
          const hex = palette.nebulaColors[idx % palette.nebulaColors.length];
          const op = palette.nebulaOpacities[idx % palette.nebulaOpacities.length];
          mat.color.set(hex);
          mat.opacity = op;
          fromNebulaColors[idx].copy(mat.color);
          targetNebulaColors[idx].copy(mat.color);
          fromNebulaOpacities[idx] = targetNebulaOpacities[idx] = op;
        });
        return;
      }

      // Snapshot the current rendered colors so rapid switches crossfade seamlessly mid-flight
      fromBgColor.copy(vrBgColor);
      targetBgColor.set(palette.bgHex);

      for (let i = 0; i < farStarCount; i++) {
        const o = i * 3;
        fromFarColors[o] = farColAttrInit.getX(i);
        fromFarColors[o + 1] = farColAttrInit.getY(i);
        fromFarColors[o + 2] = farColAttrInit.getZ(i);

        const tint = farPaletteColors[i % farPaletteColors.length];
        const bright = farStarBrightness[i];
        targetFarColors[o] = tint.r * bright;
        targetFarColors[o + 1] = tint.g * bright;
        targetFarColors[o + 2] = tint.b * bright;
      }

      for (let i = 0; i < twinkleCount; i++) {
        const o = i * 3;
        fromTwinkleColors[o] = twinkleBaseColors[o];
        fromTwinkleColors[o + 1] = twinkleBaseColors[o + 1];
        fromTwinkleColors[o + 2] = twinkleBaseColors[o + 2];

        const c = twinklePaletteColors[i % twinklePaletteColors.length];
        twinkleMeta[i].tint = c;
        targetTwinkleColors[o] = c.r;
        targetTwinkleColors[o + 1] = c.g;
        targetTwinkleColors[o + 2] = c.b;
      }

      nebulaSprites.forEach((sprite, idx) => {
        const mat = sprite.material as THREE.SpriteMaterial;
        fromNebulaColors[idx].copy(mat.color);
        targetNebulaColors[idx].set(palette.nebulaColors[idx % palette.nebulaColors.length]);
        fromNebulaOpacities[idx] = mat.opacity;
        targetNebulaOpacities[idx] = palette.nebulaOpacities[idx % palette.nebulaOpacities.length];
      });

      paletteFadeProgress = 0;
      if (!shouldSnap) {
        xrVortexEnergy = 1;
        xrVortexTime = 0;
        xrVortexPoints.visible = true;
        xrVortexRingA.visible = true;
        xrVortexRingB.visible = true;
      }
    };

    applyStarfieldPaletteRef.current = applyStarfieldPalette;
    applyStarfieldPalette(starfieldPresetRef.current);

    let dressRequestToken = 0;
    let isDisposed = false;
    let softwareTimerId = 0;
    let useSoftwareLoop = isSoftwareGl;
    applyDressTextureRef.current = (imagePath: string) => {
      const reqId = ++dressRequestToken;
      texLoader.load(
        imagePath,
        (nextTex) => {
          if (isDisposed || reqId !== dressRequestToken) {
            nextTex.dispose();
            return;
          }
          nextTex.colorSpace = THREE.SRGBColorSpace;
          nextTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
          const prevTex = currentHoloTexture;
          currentHoloTexture = nextTex;
          holoPlaneMat.map = nextTex;
          holoPlaneMat.needsUpdate = true;
          holoBackGhostMat.map = nextTex;
          holoBackGhostMat.needsUpdate = true;
          holoFrontRimMat.map = nextTex;
          holoFrontRimMat.needsUpdate = true;
          prevTex.dispose();
          if (!prefersReducedMotion) {
            xrVortexEnergy = 1;
            xrVortexTime = 0;
            xrVortexPoints.visible = true;
            xrVortexRingA.visible = true;
            xrVortexRingB.visible = true;
          }
        },
        undefined,
        () => {
          if (!isDisposed && reqId === dressRequestToken) {
            setXrMessage(
              isHi
                ? 'चुनी गई इमेज लोड नहीं हो सकी।'
                : 'Unable to load the selected hologram image.'
            );
          }
        }
      );
    };

    const applyModeToScene = (mode: WebXRStageMode) => {
      const isMR = mode === 'mr';
      const isStereo = mode === 'stereo' && !renderer.xr.isPresenting;
      camera.aspect =
        (isStereo ? viewportWidth / 2 : viewportWidth) / Math.max(1, viewportHeight);
      camera.updateProjectionMatrix();

      if (!isStereo) {
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, viewportWidth, viewportHeight);
        wasStereoRendering = false;
      }

      holoPlaneMat.opacity = isMR ? 1 : 0.96;

      if (isMR) {
        scene.background = null;
        scene.fog = null;
        renderer.setClearColor(0x000000, 0);
        floor.visible = false;
        grid.visible = false;
        starFieldGroup.visible = false;
        sanctuaryGroup.visible = false;
        causticDisc.visible = false;
      } else {
        scene.background = vrBgColor;
        scene.fog = vrFog;
        renderer.setClearColor(vrBgColor.getHex(), 1);
        floor.visible = true;
        grid.visible = true;
        starFieldGroup.visible = true;
        sanctuaryGroup.visible = true;
        causticDisc.visible = true;
      }
    };
    applyModeToSceneRef.current = applyModeToScene;
    applyModeToScene(xrModeRef.current);

    startXRRef.current = async (requestedMode?: WebXRStageMode) => {
      setXrMessage(null);
      const targetMode = requestedMode ?? xrModeRef.current;
      const sessionType = targetMode === 'mr' ? 'immersive-ar' : 'immersive-vr';
      const nav = navigator as Navigator & {
        xr?: {
          requestSession: (mode: string, init?: Record<string, unknown>) => Promise<XRSession>;
        };
      };
      if (!nav.xr) {
        if (targetMode === 'mr') {
          setXrMessage(
            isHi
              ? 'MR हेडसेट नहीं मिला — आपके कैमरे के साथ पास-थ्रू प्रीव्यू चालू है।'
              : 'No MR headset detected — using live camera pass-through preview.'
          );
        } else {
          if (!gyroActiveRef.current) {
            void gyro.start(isHi);
          }
          setXrMode('stereo');
          setXrMessage(
            isHi
              ? 'WebXR हेडसेट नहीं मिला — कार्डबोर्ड स्टीरियो 3D VR मोड चालू कर दिया गया है!'
              : 'No WebXR headset detected — activated Dual-Eye Stereo VR for mobile Cardboard viewers!'
          );
        }
        return;
      }
      try {
        const sessionOptions =
          sessionType === 'immersive-ar'
            ? { optionalFeatures: ['local-floor', 'hit-test', 'hand-tracking'] }
            : { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] };
        const session = await nav.xr.requestSession(sessionType, sessionOptions);
        currentXRSession = session;
        applyModeToScene(targetMode === 'mr' ? 'mr' : 'vr');
        if (targetMode === 'mr') {
          stopCameraFeed();
        }
        if (useSoftwareLoop) {
          useSoftwareLoop = false;
          window.clearTimeout(softwareTimerId);
          renderer.setAnimationLoop(tick);
        }
        session.addEventListener('end', () => {
          currentXRSession = null;
          setXrActive(false);
          applyModeToScene(xrModeRef.current);
          if (isSoftwareGl && !isDisposed) {
            useSoftwareLoop = true;
            renderer.setAnimationLoop(null);
            softwareTick();
          }
        });
        await renderer.xr.setSession(session);
        setXrActive(true);
        spawnFireworkBurst();
      } catch {
        if (targetMode === 'mr') {
          setXrMessage(
            isHi
              ? 'AR/MR सेशन शुरू नहीं हो सका — कैमरा पास-थ्रू प्रीव्यू जारी है।'
              : 'Could not start headset MR session — continuing live camera pass-through.'
          );
        } else {
          setXrMode('stereo');
          setXrMessage(
            isHi
              ? 'हेडसेट WebXR उपलब्ध नहीं — स्टीरियो VR डुअल-आई मोड सक्रिय किया गया है!'
              : 'WebXR headset session unavailable — switched to Dual-Eye Stereo VR mode!'
          );
        }
      }
    };

    endXRRef.current = async () => {
      if (currentXRSession) {
        await currentXRSession.end();
        currentXRSession = null;
        setXrActive(false);
      }
    };

    // Pre-compile shaders for instant smoothness on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Launch welcoming 3D burst
    spawnFireworkBurst();

    const handleResize = () => {
      if (!container || isDisposed) return;
      viewportWidth = container.clientWidth || window.innerWidth;
      viewportHeight = Math.max(1, container.clientHeight || window.innerHeight);
      const isStereo = xrModeRef.current === 'stereo' && !renderer.xr.isPresenting;
      camera.aspect =
        (isStereo ? viewportWidth / 2 : viewportWidth) / viewportHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(viewportWidth, viewportHeight);
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    const clock = new THREE.Clock();
    let autoFireworkTimer = 0;
    let smoothedEnergy = 0;

    const tick = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const { energy } = playingRef.current ? musicEngine.getVisualizerData() : { energy: 0 };
      smoothedEnergy += (energy - smoothedEnergy) * (energy > smoothedEnergy ? 0.35 : 0.08);

      // Apply live VR lighting color & level smoothly in-place (zero allocations)
      const levelFactor = Math.max(0.2, Math.min(2.0, vrLightLevelRef.current / 100));
      _vrLightColor.set(vrLightColorRef.current);

      hemi.color.copy(_vrHemiSky).lerp(_vrLightColor, 0.35);
      hemi.intensity = 0.72 * levelFactor;

      keyLight.color.copy(_vrWarmWhite).lerp(_vrLightColor, 0.42);
      keyLight.intensity = 1.45 * levelFactor;

      holoPoint.color.copy(_vrLightColor);
      holoPoint.intensity = (6.2 + smoothedEnergy * 8.5) * levelFactor;

      rimPoint.color.copy(_vrLightColor).lerp(secondaryHex, 0.3);
      rimPoint.intensity = 3.8 * levelFactor;

      renderer.toneMappingExposure = 0.78 + levelFactor * 0.34;

      emitterMat.color.copy(_vrLightColor);
      emitterMat.emissive.copy(_vrLightColor);
      emitterMat.emissiveIntensity = (2.0 + smoothedEnergy * 2.2) * levelFactor;

      ledMat.emissive.copy(_vrLightColor);
      ledMat.emissiveIntensity = 2.6 * levelFactor;

      beamMat.color.copy(_vrLightColor);
      beamMat.opacity = Math.min(0.45, (0.12 + smoothedEnergy * 0.14) * levelFactor);

      ringMatA.color.copy(_vrLightColor);
      ringMatA.opacity = Math.min(0.95, 0.72 * (0.45 + 0.55 * levelFactor));
      ringA.rotation.z = elapsed * 0.35;
      ringB.rotation.z = -elapsed * 0.52;
      ringA.scale.setScalar(1 + smoothedEnergy * 0.09);
      ringB.scale.setScalar(1 + Math.sin(elapsed * 2.2) * 0.03 + smoothedEnergy * 0.11);

      // Gently float holographic billboard group & orient toward viewer across 360° orbit
      const floatY = 2.02 + Math.sin(elapsed * 1.4) * 0.08;
      holoGroup.position.y = floatY;
      holoGroup.lookAt(camera.position.x, floatY, camera.position.z);
      holoBackGhostMat.color.copy(_vrLightColor);
      holoBackGhostMat.opacity = (0.24 + smoothedEnergy * 0.16) * (0.55 + 0.45 * levelFactor);
      holoFrontRimMat.opacity = (0.13 + smoothedEnergy * 0.11) * (0.55 + 0.45 * levelFactor);

      // Animate vertical champagne optical scan ring & sanctuary architectural arches
      const scanWave = 0.5 + 0.5 * Math.sin(elapsed * 1.05);
      scanRing.position.y = 0.58 + scanWave * 2.95;
      scanRing.scale.setScalar(0.86 + Math.sin(scanWave * Math.PI) * 0.26 + smoothedEnergy * 0.08);
      scanRingMat.color.copy(_vrChampagne).lerp(_vrLightColor, 0.55);
      scanRingMat.opacity = Math.min(
        0.9,
        (0.26 + Math.sin(scanWave * Math.PI) * 0.22 + smoothedEnergy * 0.25) * (0.45 + 0.55 * levelFactor)
      );
      causticMat.color.copy(_vrChampagne).lerp(_vrLightColor, 0.65);
      causticMat.opacity = Math.min(0.65, (0.2 + smoothedEnergy * 0.24) * levelFactor);
      causticDisc.scale.setScalar(1 + smoothedEnergy * 0.16);

      if (sanctuaryGroup.visible) {
        archMeshA.rotation.y = elapsed * 0.09;
        archMeshB.rotation.y = -elapsed * 0.07;
        archMeshC.rotation.z = elapsed * 0.06;
        archMatA.opacity = Math.min(0.6, (0.22 + smoothedEnergy * 0.16) * (0.45 + 0.55 * levelFactor));
        archMatB.color.copy(_vrLightColor);
        archMatB.opacity = Math.min(0.58, (0.18 + smoothedEnergy * 0.14) * (0.45 + 0.55 * levelFactor));
      }

      // Advance rising volumetric beam motes inside the emitter cone
      const moteAttr = beamMoteGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < beamMoteCount; i++) {
        const m = beamMoteMeta[i];
        m.y += m.rise * dt * (1 + smoothedEnergy * 1.4);
        m.angle += m.swirl * dt;
        if (m.y > 3.85) m.y = 0.22;
        const coneR = (0.32 + (m.y / 3.8) * 1.35) * m.radialFrac;
        moteAttr.setXYZ(i, Math.cos(m.angle) * coneR, m.y, Math.sin(m.angle) * coneR);
      }
      moteAttr.needsUpdate = true;
      beamMoteMat.color.copy(_vrLightColor);
      beamMoteMat.opacity = Math.min(0.98, (0.52 + smoothedEnergy * 0.35) * (0.45 + 0.55 * levelFactor));
      auraMat.color.copy(_vrLightColor);
      auraMat.opacity = Math.min(0.95, 0.85 * (0.45 + 0.55 * levelFactor));

      // Animate 3D swirling holographic particle dust vortex on dress / palette change
      if (xrVortexEnergy > 0.005) {
        xrVortexTime += dt;
        xrVortexEnergy = Math.max(0, xrVortexEnergy - dt * 0.56);
        const burst = 1 - xrVortexEnergy;
        const env = Math.min(1, burst / 0.14) * Math.pow(xrVortexEnergy, 1.15);
        const spread = 1 + burst * burst * 0.54;

        for (let i = 0; i < xrVortexCount; i++) {
          const rise = (xrVortexHeight[i] + xrVortexTime * xrVortexRise[i]) % 4.4;
          const hNorm = rise / 4.4;
          const cone = (0.7 + hNorm * 0.78) * spread;
          const theta = xrVortexAngle[i] + hNorm * Math.PI * 2.6 + xrVortexTime * xrVortexSpeed[i];
          const r = xrVortexRadius[i] * cone;
          xrVortexPosAttr.setXYZ(i, Math.cos(theta) * r, 0.25 + rise, Math.sin(theta) * r);

          const tw = 0.62 + 0.38 * Math.sin(xrVortexTime * 15 + xrVortexPhase[i]);
          const tc = xrVortexTint[i] === 2 ? _xrVortexWhite : xrVortexTint[i] === 0 ? primaryHex : secondaryHex;
          xrVortexColAttr.setXYZ(i, tc.r * tw, tc.g * tw, tc.b * tw);
        }
        xrVortexPosAttr.needsUpdate = true;
        xrVortexColAttr.needsUpdate = true;
        xrVortexMat.opacity = Math.min(1, env * 0.96);
        xrVortexMat.size = 0.16 + env * 0.12;

        xrVortexRingMatA.color.copy(primaryHex);
        xrVortexRingMatA.opacity = env * 0.76;
        xrVortexRingA.position.y = 0.32 + burst * 3.85;
        xrVortexRingA.scale.setScalar(0.84 + burst * 0.46);
        xrVortexRingA.rotation.z = xrVortexTime * 2.5;

        xrVortexRingMatB.color.copy(_xrVortexWhite);
        xrVortexRingMatB.opacity = env * 0.54;
        xrVortexRingB.position.y = Math.max(0.32, 3.85 - burst * 3.15);
        xrVortexRingB.scale.setScalar(0.92 + Math.sin(burst * Math.PI) * 0.3);
        xrVortexRingB.rotation.z = -xrVortexTime * 2.1;
      } else if (xrVortexPoints.visible) {
        xrVortexEnergy = 0;
        xrVortexPoints.visible = false;
        xrVortexRingA.visible = false;
        xrVortexRingB.visible = false;
      }

      // Camera presets, 360° auto-orbit, and hands-free gyroscope parallax (all paused cleanly if user drags)
      if (!renderer.xr.isPresenting) {
        if (!isUserOrbiting) {
          if (camTransitionActive) {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, camGoalPos.x, 5.5, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, camGoalPos.y, 5.5, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, camGoalPos.z, 5.5, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, camGoalTarget.x, 5.5, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, camGoalTarget.y, 5.5, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, camGoalTarget.z, 5.5, dt);
            if (camera.position.distanceTo(camGoalPos) < 0.04) {
              camTransitionActive = false;
            }
          } else if (autoOrbitRef.current && !prefersReducedMotion) {
            _orbitOffset.copy(camera.position).sub(controls.target);
            const rotAngle = dt * 0.32;
            const cosA = Math.cos(rotAngle);
            const sinA = Math.sin(rotAngle);
            const nx = _orbitOffset.x * cosA - _orbitOffset.z * sinA;
            const nz = _orbitOffset.x * sinA + _orbitOffset.z * cosA;
            _orbitOffset.x = nx;
            _orbitOffset.z = nz;
            camera.position.copy(controls.target).add(_orbitOffset);
          } else if (gyroActiveRef.current && gyroTiltDataRef.current.hasReading) {
            const dist = camera.position.distanceTo(controls.target);
            const targetAzimuth = gyroTiltDataRef.current.x * 0.62;
            const targetElevation = 0.06 + gyroTiltDataRef.current.y * 0.24;
            const tx = Math.sin(targetAzimuth) * Math.cos(targetElevation) * dist;
            const ty = controls.target.y + Math.sin(targetElevation) * dist;
            const tz = Math.cos(targetAzimuth) * Math.cos(targetElevation) * dist;
            camera.position.x += (tx - camera.position.x) * 0.08;
            camera.position.y += (ty - camera.position.y) * 0.08;
            camera.position.z += (tz - camera.position.z) * 0.08;
          }
        }
        controls.update();
      }

      // Advance orbiting aura particles
      const auraAttr = auraGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < auraCount; i++) {
        const m = auraMeta[i];
        m.angle += m.orbit * dt * (1 + smoothedEnergy * 2.1);
        m.y += m.speed * dt * (1 + smoothedEnergy * 1.8);
        if (m.y > 4.2) m.y = 0.35;
        const cone = 0.72 + (m.y / 4.2) * 0.55;
        auraAttr.setXYZ(
          i,
          Math.cos(m.angle) * m.radius * cone,
          m.y,
          Math.sin(m.angle) * m.radius * cone
        );
      }
      auraAttr.needsUpdate = true;

      // Smoothly crossfade cosmic backdrop colors (sky, fog, deep stars, twinkle stars, nebulae)
      if (paletteFadeProgress < 1) {
        paletteFadeProgress = Math.min(1, paletteFadeProgress + dt / PALETTE_FADE_DURATION);
        const t = paletteFadeProgress;
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

        vrBgColor.lerpColors(fromBgColor, targetBgColor, ease);
        vrFog.color.copy(vrBgColor);
        if (xrModeRef.current !== 'mr') {
          scene.background = vrBgColor;
          scene.fog = vrFog;
          renderer.setClearColor(vrBgColor.getHex(), 1);
        }

        for (let i = 0; i < farStarCount; i++) {
          const o = i * 3;
          farColAttrInit.setXYZ(
            i,
            fromFarColors[o] + (targetFarColors[o] - fromFarColors[o]) * ease,
            fromFarColors[o + 1] + (targetFarColors[o + 1] - fromFarColors[o + 1]) * ease,
            fromFarColors[o + 2] + (targetFarColors[o + 2] - fromFarColors[o + 2]) * ease
          );
        }
        farColAttrInit.needsUpdate = true;

        for (let i = 0; i < twinkleCount; i++) {
          const o = i * 3;
          twinkleBaseColors[o] =
            fromTwinkleColors[o] + (targetTwinkleColors[o] - fromTwinkleColors[o]) * ease;
          twinkleBaseColors[o + 1] =
            fromTwinkleColors[o + 1] + (targetTwinkleColors[o + 1] - fromTwinkleColors[o + 1]) * ease;
          twinkleBaseColors[o + 2] =
            fromTwinkleColors[o + 2] + (targetTwinkleColors[o + 2] - fromTwinkleColors[o + 2]) * ease;
        }

        for (let i = 0; i < nebulaSprites.length; i++) {
          const mat = nebulaSprites[i].material as THREE.SpriteMaterial;
          mat.color.lerpColors(fromNebulaColors[i], targetNebulaColors[i], ease);
          mat.opacity =
            fromNebulaOpacities[i] + (targetNebulaOpacities[i] - fromNebulaOpacities[i]) * ease;
        }
      }

      // Gently drift & twinkle 3D starfield backdrop
      if (starFieldGroup.visible) {
        farStars.rotation.y = elapsed * 0.014;
        twinkleStars.rotation.y = elapsed * 0.019;
        const tColAttr = twinkleGeo.getAttribute('color') as THREE.BufferAttribute;
        for (let i = 0; i < twinkleCount; i++) {
          const tm = twinkleMeta[i];
          const pulseVal = 0.55 + 0.45 * Math.sin(elapsed * tm.speed + tm.phase) + smoothedEnergy * 0.35;
          tColAttr.setXYZ(
            i,
            Math.min(1, twinkleBaseColors[i * 3] * pulseVal),
            Math.min(1, twinkleBaseColors[i * 3 + 1] * pulseVal),
            Math.min(1, twinkleBaseColors[i * 3 + 2] * pulseVal)
          );
        }
        tColAttr.needsUpdate = true;
        twinkleMat.size = 0.68 + smoothedEnergy * 0.24;
      }

      // Advance interactive floating firework sparks with pointer/controller ray swirl
      const fPosAttr = floatingSparkGeo.getAttribute('position') as THREE.BufferAttribute;
      const fColAttr = floatingSparkGeo.getAttribute('color') as THREE.BufferAttribute;
      const rayActive = !renderer.xr.isPresenting && pointerRayActive;
      for (let i = 0; i < floatingSparkCount; i++) {
        const sm = sparkMeta[i];
        sm.x += (sm.vx + Math.sin(elapsed * 0.9 + sm.phase) * 0.14) * dt * (1 + smoothedEnergy * 1.4);
        sm.y += sm.vy * dt * (1 + smoothedEnergy * 1.7);
        sm.z += (sm.vz + Math.cos(elapsed * 0.8 + sm.phase) * 0.14) * dt * (1 + smoothedEnergy * 1.4);

        if (sm.y > 7.6) {
          sm.y = 0.4;
          const ang = Math.random() * Math.PI * 2;
          const rad = 2.0 + Math.random() * 8.5;
          sm.x = Math.cos(ang) * rad;
          sm.z = Math.sin(ang) * rad;
        }

        // Interactive proximity glow & outward burst deflection near cursor/pointer ray
        let flare = 0;
        if (rayActive) {
          _sparkPos.set(sm.x, sm.y, sm.z);
          pointerRay.closestPointToPoint(_sparkPos, _rayClosest);
          const dist = _sparkPos.distanceTo(_rayClosest);
          if (dist < 1.65 && dist > 0.001) {
            _pushDir.subVectors(_sparkPos, _rayClosest).normalize();
            const force = (1.65 - dist) * 2.1;
            sm.x += _pushDir.x * force * dt;
            sm.y += _pushDir.y * force * dt;
            sm.z += _pushDir.z * force * dt;
            flare = (1.65 - dist) / 1.65;
          }
        }
        sm.excited = Math.max(flare, sm.excited - dt * 1.8);
        const bright = 0.62 + 0.35 * Math.sin(elapsed * 4.2 + sm.phase) + sm.excited * 1.1 + smoothedEnergy * 0.45;
        fPosAttr.setXYZ(i, sm.x, sm.y, sm.z);
        fColAttr.setXYZ(
          i,
          Math.min(1, sm.tint.r * bright + sm.excited * 0.35),
          Math.min(1, sm.tint.g * bright + sm.excited * 0.32),
          Math.min(1, sm.tint.b * bright + sm.excited * 0.15)
        );
      }
      fPosAttr.needsUpdate = true;
      fColAttr.needsUpdate = true;
      floatingSparkMat.size = 0.22 + smoothedEnergy * 0.1;

      // Auto-launch 3D fireworks every few seconds
      autoFireworkTimer += dt;
      if (autoFireworkTimer > (playingRef.current ? 2.1 : 3.2)) {
        autoFireworkTimer = 0;
        spawnFireworkBurst();
      }

      // WebXR controller raycasting + continuous sparkler trail when holding trigger
      if (renderer.xr.isPresenting) {
        let anyHit = false;
        for (let i = 0; i < controllers.length; i++) {
          const hit = raycastFromController(controllers[i]);
          if (hit) {
            anyHit = true;
            laserLines[i].scale.z = hit.distance;
            reticle.visible = true;
            reticle.position.copy(hit.point);
            if (hit.face) {
              _hitNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
              reticle.quaternion.setFromUnitVectors(_upAxis, _hitNormal);
            }
            if (activeTriggers[i]) {
              spawnSparklerAt(hit.point, 18);
            }
          } else {
            laserLines[i].scale.z = 8;
          }
        }
        if (!anyHit) reticle.visible = false;
      }

      if (reticle.visible) {
        const rs = 0.92 + Math.sin(elapsed * 9) * 0.12 + smoothedEnergy * 0.25;
        reticle.scale.setScalar(rs);
      }

      // Advance active interactive sparklers
      for (let i = sparklers.length - 1; i >= 0; i--) {
        const sp = sparklers[i];
        sp.age += dt;
        const attr = sp.points.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let j = 0; j < attr.count; j++) {
          const vx = sp.velocities[j * 3] * 0.96;
          const vy = sp.velocities[j * 3 + 1] * 0.96 - 4.4 * dt;
          const vz = sp.velocities[j * 3 + 2] * 0.96;
          sp.velocities[j * 3] = vx;
          sp.velocities[j * 3 + 1] = vy;
          sp.velocities[j * 3 + 2] = vz;
          attr.setXYZ(
            j,
            attr.getX(j) + vx * dt,
            attr.getY(j) + vy * dt,
            attr.getZ(j) + vz * dt
          );
        }
        attr.needsUpdate = true;
        const fade = Math.max(0, 1 - sp.age / sp.maxAge);
        sp.material.opacity = fade * (0.78 + 0.22 * Math.sin(elapsed * 32 + i));
        if (sp.age >= sp.maxAge) {
          scene.remove(sp.points);
          sp.points.geometry.dispose();
          sp.material.dispose();
          sparklers.splice(i, 1);
        }
      }

      // Advance active 3D firework bursts
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt;
        const attr = b.points.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let j = 0; j < attr.count; j++) {
          const vx = b.velocities[j * 3] * 0.985;
          const vy = b.velocities[j * 3 + 1] * 0.985 - 1.9 * dt;
          const vz = b.velocities[j * 3 + 2] * 0.985;
          b.velocities[j * 3] = vx;
          b.velocities[j * 3 + 1] = vy;
          b.velocities[j * 3 + 2] = vz;
          attr.setXYZ(
            j,
            attr.getX(j) + vx * dt,
            attr.getY(j) + vy * dt,
            attr.getZ(j) + vz * dt
          );
        }
        attr.needsUpdate = true;
        b.material.opacity = Math.max(0, 1 - b.age / b.maxAge);

        if (b.age >= b.maxAge) {
          scene.remove(b.points);
          b.points.geometry.dispose();
          b.material.dispose();
          bursts.splice(i, 1);
        }
      }

      if (xrModeRef.current === 'stereo' && !renderer.xr.isPresenting) {
        camera.updateMatrixWorld();
        stereoCam.update(camera);
        const halfW = Math.floor(viewportWidth / 2);
        const rightW = viewportWidth - halfW;
        renderer.setScissorTest(true);

        renderer.setScissor(0, 0, halfW, viewportHeight);
        renderer.setViewport(0, 0, halfW, viewportHeight);
        renderer.render(scene, stereoCam.cameraL);

        renderer.setScissor(halfW, 0, rightW, viewportHeight);
        renderer.setViewport(halfW, 0, rightW, viewportHeight);
        renderer.render(scene, stereoCam.cameraR);
        wasStereoRendering = true;
      } else {
        if (wasStereoRendering) {
          renderer.setScissorTest(false);
          renderer.setViewport(0, 0, viewportWidth, viewportHeight);
          wasStereoRendering = false;
        }
        renderer.render(scene, camera);
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (isDisposed || !useSoftwareLoop) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            softwareTimerId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            softwareTimerId = window.setTimeout(cb, 80);
          }
        };
        softwareTimerId = window.setTimeout(poll, 5);
      } else {
        softwareTimerId = window.setTimeout(cb, 80);
      }
    };

    const softwareTick = () => {
      if (isDisposed || !useSoftwareLoop) return;
      tick();
      afterDraw(softwareTick);
    };

    if (isSoftwareGl) {
      softwareTick();
    } else {
      renderer.setAnimationLoop(tick);
    }

    return () => {
      isDisposed = true;
      window.clearTimeout(softwareTimerId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.removeEventListener('start', onOrbitStart);
      controls.removeEventListener('end', onOrbitEnd);
      renderer.setAnimationLoop(null);
      if (currentXRSession) {
        void currentXRSession.end();
      }
      controls.dispose();
      for (const h of controllerHandlers) {
        h.ctrl.removeEventListener('selectstart', h.onSelectStart);
        h.ctrl.removeEventListener('selectend', h.onSelectEnd);
      }

      for (const sp of sparklers) {
        sp.points.geometry.dispose();
        sp.material.dispose();
      }
      laserGeo.dispose();
      laserMat.dispose();
      reticleGeo.dispose();
      reticleMat.dispose();
      reticleCoreGeo.dispose();
      reticleCoreMat.dispose();
      for (const b of bursts) {
        b.points.geometry.dispose();
        b.material.dispose();
      }
      floorGeo.dispose();
      floorMat.dispose();
      grid.geometry.dispose();
      if (Array.isArray(grid.material)) {
        grid.material.forEach((m) => m.dispose());
      } else {
        grid.material.dispose();
      }
      causticGeo.dispose();
      causticMat.dispose();
      scanRingGeo.dispose();
      scanRingMat.dispose();
      archGeoA.dispose();
      archMatA.dispose();
      archGeoB.dispose();
      archMatB.dispose();
      archGeoC.dispose();
      archMatC.dispose();
      baseTier.geometry.dispose();
      midTier.geometry.dispose();
      innerCap.geometry.dispose();
      lens.geometry.dispose();
      ledGeo.dispose();
      ledMat.dispose();
      metalDark.dispose();
      metalTrim.dispose();
      emitterMat.dispose();
      ringGeoA.dispose();
      ringMatA.dispose();
      ringGeoB.dispose();
      ringMatB.dispose();
      beamGeo.dispose();
      beamMat.dispose();
      beamMoteGeo.dispose();
      beamMoteMat.dispose();
      isDisposed = true;
      applyDressTextureRef.current = null;
      applyCameraPresetRef.current = null;
      holoPlaneGeo.dispose();
      holoPlaneMat.dispose();
      holoBackGhostMat.dispose();
      holoFrontRimMat.dispose();
      currentHoloTexture.dispose();
      bannerGeo.dispose();
      bannerMat.dispose();
      bannerTex.dispose();
      farStarGeo.dispose();
      farStarMat.dispose();
      twinkleGeo.dispose();
      twinkleMat.dispose();
      for (const ns of nebulaSprites) {
        ns.material.dispose();
      }
      floatingSparkGeo.dispose();
      floatingSparkMat.dispose();
      xrVortexGeo.dispose();
      xrVortexMat.dispose();
      xrVortexRingGeoA.dispose();
      xrVortexRingMatA.dispose();
      xrVortexRingGeoB.dispose();
      xrVortexRingMatB.dispose();
      glowSpriteTex.dispose();
      auraGeo.dispose();
      auraMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [year, recipient, isHi]);

  const handleSwitchMode = async (next: WebXRStageMode) => {
    setXrMessage(null);
    if (next === 'stereo' && !gyro.active) {
      // Request motion permission synchronously on the tap gesture before any await
      void gyro.start(isHi);
    }
    if (xrActive && next !== xrMode) {
      await endXRRef.current?.();
    }
    setXrMode(next);
    if (next === 'mr') {
      if (!xrActive) {
        await startCameraFeed();
      }
    } else {
      stopCameraFeed();
    }
  };

  return (
    <div ref={rootRef} className="fixed inset-0 z-50 bg-[#02050c] text-white">
      {/* Optional real-world rear camera feed behind the transparent WebGL canvas for MR Pass-Through preview */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        aria-hidden="true"
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          xrMode === 'mr' && cameraActive && !xrActive ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Dedicated isolated WebGL canvas container (touch-none prevents mobile browser scroll stealing) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full touch-none select-none" />

      {/* Dual-Eye Cardboard VR optical center septum & soft vignette overlay */}
      {xrMode === 'stereo' && !xrActive && !webglError && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[5] grid grid-cols-2"
        >
          <div
            className="relative border-r border-white/20"
            style={{
              boxShadow: 'inset 0 0 64px 10px rgba(2,5,12,0.72)',
            }}
          >
            <span className="absolute top-20 left-4 text-[10px] font-medium tracking-[0.18em] text-white/35 uppercase">
              L
            </span>
          </div>
          <div
            className="relative"
            style={{
              boxShadow: 'inset 0 0 64px 10px rgba(2,5,12,0.72)',
            }}
          >
            <span className="absolute top-20 right-4 text-[10px] font-medium tracking-[0.18em] text-white/35 uppercase">
              R
            </span>
          </div>
        </div>
      )}

      {webglLost && !webglError && (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#02050c]/95 px-6 text-center">
          <p className="font-display text-2xl font-semibold text-[#f7ecd5]">
            {isHi ? '3D दृश्य रीस्टोर हो रहा है...' : 'Restoring 3D Stage Context...'}
          </p>
          <p className="max-w-sm text-xs text-slate-300">
            {isHi
              ? 'ग्राफ़िक्स ड्राइवर से कनेक्शन पुनः स्थापित किया जा रहा है।'
              : 'Reconnecting the WebGL hologram renderer cleanly.'}
          </p>
        </div>
      )}

      {webglError && (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#02050c] px-6 text-center">
          <p className="font-display text-3xl font-semibold text-[#f7ecd5]">
            {isHi ? '3D दृश्य उपलब्ध नहीं है' : '3D View Unavailable'}
          </p>
          <p className="max-w-md text-sm text-slate-300">{webglError}</p>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg px-5 py-2.5 text-sm font-semibold text-[#02050c]"
            style={{ backgroundColor: theme.accent }}
          >
            {isHi ? 'मुख्य मंच पर लौटें' : 'Back to Celebration Stage'}
          </button>
        </div>
      )}

      {/* Minimal top bar title, fullscreen & exit (solid obsidian rgba surface, zero backdrop-filter over WebGL) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-10 flex items-center justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4">
        <div className="min-w-0 rounded-2xl border border-[#f2e4c7]/20 bg-[#060c1a]/94 px-3.5 py-2 shadow-[inset_0_1px_0_rgba(247,236,213,0.14)]">
          <p className="font-display truncate text-lg font-semibold tracking-tight text-[#f7ecd5] sm:text-xl">
            {xrMode === 'mr'
              ? isHi
                ? `मिक्स्ड रियलिटी पास-थ्रू · ${year}`
                : `Mixed Reality Pass-Through · ${year}`
              : xrMode === 'stereo'
                ? isHi
                  ? `स्टीरियो VR कार्डबोर्ड · ${year}`
                  : `Dual-Eye Stereo VR · ${year}`
                : isHi
                  ? `होलोग्राम 360° VR मंच · ${year}`
                  : `Hologram 360° VR Stage · ${year}`}
          </p>
          <p className="truncate text-[11px] text-slate-300/90 sm:text-xs">
            {xrActive
              ? xrMode === 'mr'
                ? isHi
                  ? 'MR पास-थ्रू सक्रिय'
                  : 'Headset MR Pass-Through Active'
                : isHi
                  ? 'VR हेडसेट सक्रिय'
                  : 'Headset VR Active'
              : xrMode === 'stereo'
                ? isHi
                  ? 'VR बॉक्स / कार्डबोर्ड में फ़ोन रखें · चारों ओर देखने के लिए घुमाएँ'
                  : 'Place phone in Cardboard / VR viewer · Tilt or drag to orbit'
                : xrMode === 'mr'
                  ? cameraActive
                    ? isHi
                      ? 'असली कमरे पर होलोग्राम प्रोजेक्ट · ड्रैग करके घुमाएँ'
                      : 'Live Room Pass-Through · Drag to position'
                    : arSupported
                      ? isHi
                        ? 'AR/MR हेडसेट तैयार · पास-थ्रू शुरू करें'
                        : 'MR Headset Ready · Launch Pass-Through'
                      : isHi
                        ? 'पारदर्शी होलोग्राम प्रीव्यू मोड'
                        : 'Transparent MR Preview Mode'
                  : xrSupported
                    ? isHi
                      ? 'VR हेडसेट तैयार · चारों ओर देखने के लिए ड्रैग करें'
                      : 'VR Headset Ready · Drag to look around'
                    : isHi
                      ? '360° 3D प्रीव्यू मोड · चारों ओर देखने के लिए ड्रैग करें'
                      : '360° 3D Preview · Drag to orbit & zoom'}
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? (isHi ? 'फ़ुलस्क्रीन बंद करें' : 'Exit Fullscreen') : (isHi ? 'फ़ुलस्क्रीन VR' : 'Fullscreen VR')}
            title={isFullscreen ? (isHi ? 'फ़ुलस्क्रीन बंद करें' : 'Exit Fullscreen') : (isHi ? 'फ़ुलस्क्रीन VR' : 'Fullscreen VR')}
            className="flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.16] bg-[#060c1a]/92 px-3 py-2 text-xs font-medium text-slate-200 whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition-all hover:border-white/35 hover:bg-[#0e1933] hover:text-white"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span className="hidden sm:inline">
              {isFullscreen ? (isHi ? 'सामान्य' : 'Window') : isHi ? 'फ़ुलस्क्रीन' : 'Fullscreen'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.16] bg-[#060c1a]/92 px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition-all hover:border-white/35 hover:bg-[#0e1933]"
          >
            <X className="h-4 w-4" />
            <span>{isHi ? 'बाहर निकलें' : 'Exit View'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock (solid obsidian rgba surface, zero backdrop-filter over WebGL) */}
      <div className="fixed bottom-4 left-1/2 z-10 flex w-[min(95vw,780px)] -translate-x-1/2 flex-col items-center sm:bottom-5">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="mb-1.5 flex cursor-pointer items-center gap-1 rounded-t-xl border border-b-0 border-white/[0.14] bg-[#060c1a]/94 px-3.5 py-1 text-[11px] font-medium text-slate-200 whitespace-nowrap hover:text-white"
        >
          {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          <span>
            {dockCollapsed
              ? isHi
                ? 'कंट्रोल दिखाएँ'
                : 'Show Controls'
              : isHi
                ? 'कंट्रोल छुपाएँ'
                : 'Hide Controls'}
          </span>
        </button>

        {!dockCollapsed && (
          <div
            className="flex max-h-[46vh] w-full flex-wrap items-center justify-center gap-2 overflow-y-auto rounded-2xl border border-[#f2e4c7]/20 bg-[#060c1a]/94 px-3.5 py-3 sm:max-h-none sm:gap-2.5 sm:px-4"
            style={{
              boxShadow:
                'inset 0 1px 0 rgba(247,236,213,0.14), 0 24px 56px -18px rgba(0,0,0,0.92)',
            }}
          >
            {/* 360° VR vs Dual-Eye Stereo VR vs Mixed Reality Pass-Through segmented toggle */}
            <div
              className="flex items-center gap-1 rounded-xl border border-[#f2e4c7]/14 bg-black/45 p-0.5"
              role="group"
              aria-label={isHi ? 'रियलिटी मोड' : 'Reality mode'}
            >
              <button
                type="button"
                onClick={() => void handleSwitchMode('vr')}
                className={`flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors sm:px-3 ${
                  xrMode === 'vr'
                    ? 'bg-white/[0.14] text-[#f7ecd5] shadow-[inset_0_1px_0_rgba(247,236,213,0.16)]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Glasses className="h-3.5 w-3.5" />
                <span>{isHi ? '360° VR' : 'VR 360°'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSwitchMode('stereo')}
                className={`flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors sm:px-3 ${
                  xrMode === 'stereo'
                    ? 'bg-white/[0.14] text-[#f7ecd5] shadow-[inset_0_1px_0_rgba(247,236,213,0.16)]'
                    : 'text-slate-400 hover:text-white'
                }`}
                title={isHi ? 'VR हेडसेट / कार्डबोर्ड स्प्लिट-स्क्रीन' : 'Side-by-side Dual-Eye Stereo VR for Cardboard viewers'}
              >
                <Columns2
                  className="h-3.5 w-3.5"
                  style={xrMode === 'stereo' ? { color: theme.accentSoft } : undefined}
                />
                <span>{isHi ? 'स्टीरियो VR' : 'Stereo VR'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSwitchMode('mr')}
                className={`flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors sm:px-3 ${
                  xrMode === 'mr'
                    ? 'bg-white/[0.14] text-[#f7ecd5] shadow-[inset_0_1px_0_rgba(247,236,213,0.16)]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Camera className="h-3.5 w-3.5" style={xrMode === 'mr' ? { color: theme.accent } : undefined} />
                <span>{isHi ? 'MR कैमरा' : 'MR Room'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (xrActive) {
                  void endXRRef.current?.();
                } else {
                  void startXRRef.current?.(xrMode);
                }
              }}
              className="flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl px-4 py-1.5 text-xs font-semibold text-[#02050c] whitespace-nowrap transition-transform hover:opacity-95 active:scale-95"
              style={{
                background: `linear-gradient(135deg, #fffdf8, ${theme.accentSoft})`,
                boxShadow: `inset 0 1px 0 rgba(255,255,255,0.75), 0 10px 24px -10px ${theme.accent}aa`,
              }}
            >
              <Eye className="h-4 w-4" />
              <span>
                {xrActive
                  ? xrMode === 'mr'
                    ? isHi
                      ? 'MR बंद करें'
                      : 'Exit Headset MR'
                    : isHi
                      ? 'हेडसेट VR बंद करें'
                      : 'Exit Headset VR'
                  : xrMode === 'mr'
                    ? isHi
                      ? 'MR पास-थ्रू शुरू करें'
                      : 'Enter Pass-Through'
                    : isHi
                      ? 'हेडसेट VR लॉन्च'
                      : 'Launch Headset VR'}
              </span>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#f2e4c7]/16 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap hover:bg-white/[0.12]"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              <span>{isPlaying ? (isHi ? 'संगीत रोकें' : 'Pause Music') : (isHi ? 'संगीत चलाएँ' : 'Play Music')}</span>
            </button>

            <button
              type="button"
              onClick={() => launchFireworkRef.current?.()}
              className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#f2e4c7]/16 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap hover:bg-white/[0.12]"
            >
              <Sparkles className="h-3.5 w-3.5" style={{ color: '#f7ecd5' }} />
              <span>{isHi ? '3D आतिशबाज़ी' : 'Launch 3D Fireworks'}</span>
            </button>

            <button
              type="button"
              aria-pressed={autoOrbit}
              onClick={() => setAutoOrbit((v) => !v)}
              className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
              style={{
                borderColor: autoOrbit ? 'rgba(242,228,199,0.55)' : 'rgba(242,228,199,0.16)',
                backgroundColor: autoOrbit ? 'rgba(242,228,199,0.14)' : 'rgba(255,255,255,0.06)',
                color: autoOrbit ? '#f7ecd5' : '#e6dac3',
              }}
              title={isHi ? '360° ऑटो ऑर्बिट घुमाव' : 'Smooth 360° Sanctuary Auto-Orbit'}
            >
              <Orbit className="h-3.5 w-3.5" />
              <span>{autoOrbit ? (isHi ? '360° घूम रहा है' : '360° Spin On') : isHi ? '360° घुमाएँ' : '360° Spin'}</span>
            </button>

            <button
              type="button"
              aria-pressed={gyro.active}
              onClick={() => void gyro.toggle(isHi)}
              className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
              style={{
                borderColor: gyro.active ? `${theme.accent}bb` : 'rgba(242,228,199,0.16)',
                backgroundColor: gyro.active ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.06)',
                color: '#ffffff',
              }}
              title={isHi ? 'फ़ोन झुकाकर 360° 3D देखें' : 'Tilt phone hands-free to orbit hologram'}
            >
              <Compass className="h-3.5 w-3.5" style={gyro.active ? { color: theme.accent } : undefined} />
              <span>{gyro.active ? (isHi ? 'गायरो चालू' : 'Gyro On') : isHi ? 'गायरो' : 'Gyro Tilt'}</span>
            </button>

            {/* Camera Angle Presets */}
            <div
              className="flex items-center gap-1 rounded-xl border border-[#f2e4c7]/14 bg-black/45 p-0.5"
              role="group"
              aria-label={isHi ? 'कैमरा एंगल' : 'Camera angle preset'}
            >
              <span className="hidden sm:inline-flex items-center gap-1 px-2 text-[11px] text-slate-400">
                <Video className="h-3 w-3 text-[#f2e4c7]/80" />
              </span>
              {(
                [
                  { id: 'front', en: 'Front', hi: 'सामने' },
                  { id: 'hero', en: 'Low Hero', hi: 'लो एंगल' },
                  { id: 'room', en: 'Sanctuary', hi: 'पूरा मंच' },
                ] as const
              ).map((p) => {
                const active = cameraPreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setCameraPreset(p.id);
                      applyCameraPresetRef.current?.(p.id);
                    }}
                    className={`flex min-h-[34px] cursor-pointer items-center rounded-lg px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#f2e4c7]/18 text-[#f7ecd5]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {isHi ? p.hi : p.en}
                  </button>
                );
              })}
            </div>
            {gyro.notice && (
              <p className="w-full text-center text-[11px] text-amber-200/85">{gyro.notice}</p>
            )}

            {/* 3D Starfield Backdrop Color Customization Panel */}
            <div
              className="flex w-full flex-wrap items-center justify-center gap-2 border-t border-white/12 pt-2.5"
              role="group"
              aria-label={isHi ? '3D तारामंडल रंग थीम' : '3D starfield color palette'}
            >
              <span className="mr-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-300 whitespace-nowrap">
                <Palette className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                <span>{isHi ? 'तारामंडल रंग:' : 'Starfield Backdrop:'}</span>
              </span>

              {STARFIELD_PALETTES.map((palette) => {
                const active = starfieldPreset === palette.id;
                return (
                  <button
                    key={palette.id}
                    type="button"
                    onClick={() => {
                      setStarfieldPreset(palette.id);
                      if (xrMode === 'mr') {
                        void handleSwitchMode('vr');
                      }
                    }}
                    aria-pressed={active}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-all duration-500 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                      active
                        ? 'bg-white/14 text-white'
                        : 'border-white/12 bg-black/30 text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                    style={
                      active
                        ? {
                            borderColor: `${palette.accentHex}99`,
                            boxShadow: `0 0 18px -6px ${palette.accentHex}`,
                          }
                        : undefined
                    }
                  >
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 shrink-0 rounded-full border border-white/40"
                      style={{ background: palette.swatch }}
                    />
                    <span>{isHi ? palette.labelHi : palette.labelEn}</span>
                  </button>
                );
              })}
            </div>

            {/* VR Stage Lighting Color & Brightness Level Controls */}
            <div
              className="flex w-full flex-col gap-2.5 border-t border-[#f2e4c7]/14 pt-2.5 sm:flex-row sm:items-center sm:justify-between"
              role="group"
              aria-label={isHi ? 'VR लाइटिंग रंग और स्तर' : 'VR stage lighting color and level'}
            >
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                <span className="mr-1 flex items-center gap-1.5 text-[11px] font-medium text-[#f7ecd5] whitespace-nowrap">
                  <SunMedium className="h-3.5 w-3.5" style={{ color: vrLightColor }} />
                  <span>{isHi ? 'VR लाइट रंग:' : 'VR Light Color:'}</span>
                </span>

                {VR_LIGHT_COLOR_PRESETS.map((preset) => {
                  const active = vrLightColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateVrLighting(preset.hex, vrLightLevel)}
                      aria-pressed={active}
                      aria-label={isHi ? preset.labelHi : preset.labelEn}
                      title={isHi ? preset.labelHi : preset.labelEn}
                      className={`flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-white/[0.14] text-white'
                          : 'border-white/12 bg-black/35 text-slate-300 hover:border-white/30 hover:text-white'
                      }`}
                      style={
                        active
                          ? {
                              borderColor: `${preset.hex}cc`,
                              boxShadow: `0 0 14px -5px ${preset.hex}`,
                            }
                          : undefined
                      }
                    >
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 shrink-0 rounded-full border border-white/50"
                        style={{ backgroundColor: preset.hex }}
                      />
                      <span className="hidden md:inline">{isHi ? preset.labelHi : preset.labelEn}</span>
                    </button>
                  );
                })}

                <label
                  className="flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/14 bg-black/40 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-white/30"
                  title={isHi ? 'अपना कस्टम लाइट रंग चुनें' : 'Pick any custom VR light color'}
                >
                  <input
                    type="color"
                    value={/^#[0-9a-f]{6}$/i.test(vrLightColor) ? vrLightColor : '#38bdf8'}
                    onChange={(e) => updateVrLighting(e.target.value, vrLightLevel)}
                    aria-label={isHi ? 'कस्टम VR लाइट रंग' : 'Custom VR lighting color'}
                    className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <span>{isHi ? 'कस्टम' : 'Custom'}</span>
                </label>
              </div>

              <div className="flex items-center justify-center gap-2.5 sm:min-w-[230px]">
                <label
                  htmlFor="vr-light-level-slider"
                  className="text-[11px] font-medium text-[#f2e4c7]/90 whitespace-nowrap"
                >
                  {isHi ? 'लाइट लेवल' : 'Level'}
                </label>
                <input
                  id="vr-light-level-slider"
                  type="range"
                  min={20}
                  max={200}
                  step={5}
                  value={vrLightLevel}
                  onChange={(e) => updateVrLighting(vrLightColor, Number(e.target.value))}
                  aria-label={isHi ? 'VR लाइटिंग चमक स्तर' : 'VR lighting brightness level'}
                  className="h-1.5 w-28 cursor-pointer accent-[#f7ecd5] sm:w-32"
                />
                <span className="min-w-[38px] text-right font-mono text-[11px] font-semibold text-[#f7ecd5] tabular-nums">
                  {vrLightLevel}%
                </span>
                <button
                  type="button"
                  onClick={() => updateVrLighting(theme.accent, 100)}
                  title={isHi ? 'डिफ़ॉल्ट लाइटिंग पर रीसेट करें' : 'Reset VR lighting to theme default'}
                  aria-label={isHi ? 'लाइटिंग रीसेट' : 'Reset VR lighting'}
                  className="flex min-h-[30px] min-w-[30px] cursor-pointer items-center justify-center rounded-lg border border-[#f2e4c7]/16 bg-white/[0.06] text-slate-300 transition-colors hover:border-[#f2e4c7]/40 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Holographic Dress Switcher inside VR Bottom Dock */}
            {onDressChange && (
              <div
                className="flex w-full items-center gap-1.5 overflow-x-auto border-t border-white/12 pt-2.5 pb-0.5"
                role="group"
                aria-label={isHi ? '3D ड्रेस बदलें' : 'Change 3D dress outfit'}
              >
                <span className="mr-1 flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-slate-300 whitespace-nowrap">
                  <Shirt className="h-3.5 w-3.5" style={{ color: activeDress.accentHex }} />
                  <span>{isHi ? 'ड्रेस:' : 'Outfit:'}</span>
                </span>
                {DRESS_PRESETS.map((dress) => {
                  const active = activeDress.id === dress.id;
                  return (
                    <button
                      key={dress.id}
                      type="button"
                      onClick={() => {
                        onClearOverride?.();
                        onDressChange(dress.id);
                      }}
                      aria-pressed={active}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                        active
                          ? 'bg-white/14 text-white'
                          : 'border-white/12 bg-black/30 text-slate-300 hover:border-white/30 hover:text-white'
                      }`}
                      style={
                        active
                          ? {
                              borderColor: `${dress.accentHex}99`,
                              boxShadow: `0 0 14px -5px ${dress.accentHex}`,
                            }
                          : undefined
                      }
                    >
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/40"
                        style={{ background: dress.swatch }}
                      />
                      <span>{isHi ? dress.labelHi : dress.labelEn}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {xrMessage && (
              <p className="w-full pt-1 text-center text-[11px] text-amber-300">{xrMessage}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
