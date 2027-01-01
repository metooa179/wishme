import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Download,
  Glasses,
  Globe,
  Move,
  Palette,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Share2,
  Shirt,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { musicEngine } from '../audio/musicEngine';
import {
  DRESS_PRESETS,
  TRACKS,
  getDressById,
  type DressId,
  type HoloTheme,
  type Language,
  type StudioLightConfig,
  type TrackId,
} from '../types';
import { useGyroTilt } from '../utils/useGyroTilt';
import {
  CELEBRATION_FRAMES,
  captureStudioPanoramaCanvas,
  composeFramedPanorama,
  type CelebrationFrameId,
  type PanoramaCaptureMode,
} from '../utils/vrPanoramaCapture';
import { WELCOME_LOOKS } from './WelcomeGirlsStudio';

export interface VRStudioLaunchOptions {
  imagePath?: string;
  label?: string;
  countryLabel?: string;
  lightAzimuth?: number;
  lightElevation?: number;
  lightIntensity?: number;
  lightHex?: string;
  rimHex?: string;
  autoSweep?: boolean;
}

interface VRStudioImmersionModalProps {
  theme: HoloTheme;
  lang: Language;
  year: number;
  recipient: string;
  dressId: DressId;
  activeTrack: TrackId;
  isPlaying: boolean;
  initialOptions?: VRStudioLaunchOptions | null;
  onSelectTrack: (trackId: TrackId) => void;
  onTogglePlay: () => void;
  onDressChange: (id: DressId) => void;
  onLightSync?: (next: StudioLightConfig) => void;
  onClose: () => void;
}

type StudioStationId = 'center' | 'wardrobe' | 'girls' | 'lighting' | 'balcony';
type StudioDockTab = 'tour' | 'wardrobe' | 'girls' | 'lights' | 'fx';

interface StudioStation {
  id: StudioStationId;
  labelEn: string;
  labelHi: string;
  padPos: [number, number, number];
  camPos: [number, number, number];
  target: [number, number, number];
}

const STUDIO_STATIONS: StudioStation[] = [
  {
    id: 'center',
    labelEn: 'Center Stage',
    labelHi: 'मुख्य मंच',
    padPos: [0, 0.03, 5.2],
    camPos: [0, 1.85, 5.55],
    target: [0, 1.95, 0],
  },
  {
    id: 'wardrobe',
    labelEn: 'Couture Arc',
    labelHi: 'ड्रेस गैलरी',
    padPos: [-4.9, 0.03, -2.6],
    camPos: [-3.9, 1.95, -1.9],
    target: [-8.6, 2.15, -4.6],
  },
  {
    id: 'girls',
    labelEn: 'Global Hosts',
    labelHi: 'वेलकम गर्ल्स',
    padPos: [5.1, 0.03, -2.2],
    camPos: [4.2, 1.95, -1.6],
    target: [8.8, 2.15, -3.5],
  },
  {
    id: 'lighting',
    labelEn: 'Light Console',
    labelHi: 'लाइट कंसोल',
    padPos: [3.2, 0.03, 3.6],
    camPos: [3.6, 1.85, 4.4],
    target: [0.4, 2.2, 0.2],
  },
  {
    id: 'balcony',
    labelEn: 'Sky Balcony',
    labelHi: 'बालकनी व्यू',
    padPos: [0, 0.03, 9.1],
    camPos: [0, 4.95, 9.8],
    target: [0, 1.7, -1.0],
  },
];

const LIGHT_COLOR_SWATCHES = [
  { id: 'cyan', labelEn: 'Electric Blue', labelHi: 'इलेक्ट्रिक ब्लू', hex: '#38bdf8', rim: '#e879f9' },
  { id: 'gold', labelEn: 'Warm Gold', labelHi: 'सुनहरी रोशनी', hex: '#fbbf24', rim: '#38bdf8' },
  { id: 'rose', labelEn: 'Neon Rose', labelHi: 'नियॉन रोज़', hex: '#fb7185', rim: '#c084fc' },
  { id: 'aurora', labelEn: 'Violet Aurora', labelHi: 'वायलेट ऑरोरा', hex: '#c084fc', rim: '#22d3ee' },
  { id: 'ice', labelEn: 'Ice White', labelHi: 'बर्फ़ीली सफ़ेद', hex: '#f1f5f9', rim: '#38bdf8' },
  { id: 'emerald', labelEn: 'Emerald', labelHi: 'एमरल्ड', hex: '#34d399', rim: '#7dd3fc' },
];

const GLOBAL_HOSTS = WELCOME_LOOKS.filter((look) => !look.linkedDressId);

interface Burst3D {
  points: THREE.Points;
  velocities: Float32Array;
  material: THREE.PointsMaterial;
  age: number;
  maxAge: number;
}

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _dummy = new THREE.Object3D();
const _tempColor = new THREE.Color();
const _keyColor = new THREE.Color('#38bdf8');
const _rimColor = new THREE.Color('#e879f9');
const _raycaster = new THREE.Raycaster();
const _mouseNDC = new THREE.Vector2();
const _hitNormal = new THREE.Vector3(0, 1, 0);
const _upAxis = new THREE.Vector3(0, 0, 1);
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _moveDelta = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3(0, 1.85, 5.55);
const _desiredTarget = new THREE.Vector3(0, 1.95, 0);
const _tempVec = new THREE.Vector3();
const _tempMatrix = new THREE.Matrix4();

function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.24, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.58, 'rgba(255,255,255,0.2)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStudioFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, size / 2);
    bg.addColorStop(0, '#0c1830');
    bg.addColorStop(0.35, '#070f20');
    bg.addColorStop(0.75, '#040914');
    bg.addColorStop(1, '#02050c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric metallic studio rings
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
    ctx.lineWidth = 2;
    for (let r = 80; r < size / 2; r += 64) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Radial seam lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 80, cy + Math.sin(a) * 80);
      ctx.lineTo(cx + Math.cos(a) * (size / 2 - 8), cy + Math.sin(a) * (size / 2 - 8));
      ctx.stroke();
    }

    // Outer technical degree ticks
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const r0 = i % 6 === 0 ? size / 2 - 42 : size / 2 - 24;
      ctx.lineWidth = i % 6 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * (size / 2 - 10), cy + Math.sin(a) * (size / 2 - 10));
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createLabelTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  width = 512,
  height = 128,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(4, 10, 24, 0.86)';
    ctx.beginPath();
    ctx.roundRect(6, 6, width - 12, height - 12, 18);
    ctx.fill();

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(8, 8, width - 16, height - 16, 16);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 32px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, width / 2, subtitle ? height * 0.38 : height * 0.5, width - 36);

    if (subtitle) {
      ctx.fillStyle = accentHex;
      ctx.font = '600 21px system-ui, -apple-system, sans-serif';
      ctx.fillText(subtitle, width / 2, height * 0.72, width - 36);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function VRStudioImmersionModal({
  theme,
  lang,
  year,
  recipient,
  dressId,
  activeTrack,
  isPlaying,
  initialOptions,
  onSelectTrack,
  onTogglePlay,
  onDressChange,
  onLightSync,
  onClose,
}: VRStudioImmersionModalProps) {
  const isHi = lang === 'hi';
  const mountRef = useRef<HTMLDivElement | null>(null);

  const initialDress = getDressById(dressId);
  const [activeStation, setActiveStation] = useState<StudioStationId>('center');
  const [dockTab, setDockTab] = useState<StudioDockTab>('tour');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [subjectLabel, setSubjectLabel] = useState<string>(
    initialOptions?.label || (isHi ? initialDress.labelHi : initialDress.labelEn),
  );
  const [subjectSub, setSubjectSub] = useState<string>(
    initialOptions?.countryLabel || (isHi ? initialDress.styleHi : initialDress.styleEn),
  );
  const [activeImagePath, setActiveImagePath] = useState<string>(
    initialOptions?.imagePath || initialDress.imagePath,
  );

  const [lightAzimuth, setLightAzimuth] = useState<number>(initialOptions?.lightAzimuth ?? -42);
  const [lightElevation, setLightElevation] = useState<number>(initialOptions?.lightElevation ?? 48);
  const [lightIntensity, setLightIntensity] = useState<number>(initialOptions?.lightIntensity ?? 105);
  const [lightHex, setLightHex] = useState<string>(initialOptions?.lightHex ?? theme.accent);
  const [rimHex, setRimHex] = useState<string>(initialOptions?.rimHex ?? theme.secondary);
  const [autoSweepLight, setAutoSweepLight] = useState<boolean>(initialOptions?.autoSweep ?? false);

  // Sync studio light changes back to global app state (skip initial mount)
  const lightSyncReadyRef = useRef(false);
  useEffect(() => {
    if (!onLightSync) return;
    if (!lightSyncReadyRef.current) {
      lightSyncReadyRef.current = true;
      return;
    }
    onLightSync({
      azimuth: lightAzimuth,
      elevation: lightElevation,
      intensity: lightIntensity,
      keyHex: lightHex,
      rimHex,
      autoSweep: autoSweepLight,
    });
  }, [lightAzimuth, lightElevation, lightIntensity, lightHex, rimHex, autoSweepLight, onLightSync]);

  const [xrSupported, setXrSupported] = useState<boolean | null>(null);
  const [xrActive, setXrActive] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hoveredPrompt, setHoveredPrompt] = useState<string | null>(null);

  // Panoramic snapshot & celebratory frame state
  const [captureMode, setCaptureMode] = useState<PanoramaCaptureMode>('pano360');
  const [selectedFrame, setSelectedFrame] = useState<CelebrationFrameId>('royal-gold');
  const [showCaption, setShowCaption] = useState(true);
  const [customCaption, setCustomCaption] = useState('');
  const [isCapturing, setIsCapturing] = useState(false);
  const [flashActive, setFlashActive] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [snapshotPreviewUrl, setSnapshotPreviewUrl] = useState<string | null>(null);
  const [snapshotDims, setSnapshotDims] = useState<{ w: number; h: number } | null>(null);
  const [snapshotNotice, setSnapshotNotice] = useState<string | null>(null);
  const capturedRawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const captureSnapshotRef = useRef<((mode: PanoramaCaptureMode) => HTMLCanvasElement | null) | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const gyro = useGyroTilt({ maxGamma: 30, maxBeta: 26 });

  // Live mutable refs so UI changes update Three.js without re-mounting WebGL
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const gyroActiveRef = useRef(gyro.active);
  gyroActiveRef.current = gyro.active;
  const gyroTiltRef = gyro.tiltRef;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const lightStateRef = useRef({
    azimuth: lightAzimuth,
    elevation: lightElevation,
    intensity: lightIntensity,
    hex: lightHex,
    rimHex,
    autoSweep: autoSweepLight,
  });
  lightStateRef.current = {
    azimuth: lightAzimuth,
    elevation: lightElevation,
    intensity: lightIntensity,
    hex: lightHex,
    rimHex,
    autoSweep: autoSweepLight,
  };

  const onDressChangeRef = useRef(onDressChange);
  onDressChangeRef.current = onDressChange;
  const isHiRef = useRef(isHi);
  isHiRef.current = isHi;

  const teleportToStationRef = useRef<((id: StudioStationId) => void) | null>(null);
  const applyHeroSubjectRef = useRef<
    ((imagePath: string, title: string, subtitle: string, accentHex: string) => void) | null
  >(null);
  const launchFireworkRef = useRef<((count?: number) => void) | null>(null);
  const startXRRef = useRef<(() => Promise<void>) | null>(null);
  const endXRRef = useRef<(() => Promise<void>) | null>(null);
  const resetViewRef = useRef<(() => void) | null>(null);
  const moveHoldRef = useRef<{ f: number; b: number; l: number; r: number }>({
    f: 0,
    b: 0,
    l: 0,
    r: 0,
  });

  // Check real WebXR immersive-vr capability
  useEffect(() => {
    let alive = true;
    const nav = navigator as Navigator & {
      xr?: { isSessionSupported: (mode: string) => Promise<boolean> };
    };
    if (nav.xr && typeof nav.xr.isSessionSupported === 'function') {
      nav.xr
        .isSessionSupported('immersive-vr')
        .then((ok) => {
          if (alive) setXrSupported(ok);
        })
        .catch(() => {
          if (alive) setXrSupported(false);
        });
    } else {
      setXrSupported(false);
    }
    return () => {
      alive = false;
    };
  }, []);

  const getStationLabel = (id: StudioStationId) => {
    const st = STUDIO_STATIONS.find((s) => s.id === id) ?? STUDIO_STATIONS[0];
    return isHi ? st.labelHi : st.labelEn;
  };

  const renderFramedPreview = (
    rawCanvas: HTMLCanvasElement,
    frameId: CelebrationFrameId,
    mode: PanoramaCaptureMode,
    includeCaption: boolean,
    captionText: string,
  ) => {
    const framed = composeFramedPanorama(rawCanvas, frameId, {
      year,
      isHi,
      subjectLabel,
      subjectSub,
      recipient,
      stationLabel: getStationLabel(activeStation),
      accentHex: lightHex,
      mode,
      showCaption: includeCaption,
      customCaption: captionText,
    });
    setSnapshotDims({ w: framed.width, h: framed.height });
    setSnapshotPreviewUrl(framed.toDataURL('image/jpeg', 0.92));
  };

  const handleCapturePanorama = (requestedMode?: PanoramaCaptureMode) => {
    const modeToUse = requestedMode ?? captureMode;
    if (requestedMode && requestedMode !== captureMode) {
      setCaptureMode(requestedMode);
    }
    const captureFn = captureSnapshotRef.current;
    if (xrActive) {
      setStatusNotice(
        isHi
          ? 'पैनोरमिक फ़ोटो सेव करने के लिए पहले हेडसेट VR से बाहर आएँ।'
          : 'Exit headset VR first to save a high-resolution framed panorama.',
      );
      return;
    }
    if (!captureFn) {
      setStatusNotice(
        isHi
          ? 'स्टूडियो अभी तैयार हो रहा है — कृपया एक क्षण बाद फ़ोटो लें।'
          : 'Studio is still initializing — please try capturing again in a moment.',
      );
      return;
    }

    setIsCapturing(true);
    setSnapshotNotice(null);

    // Subtle shutter feedback (skip bright flash if reduced motion is preferred)
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduceMotion) {
      setFlashActive(true);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setFlashActive(false), 200);
    }
    musicEngine.playMidnightChime();

    // Let React paint shutter feedback before synchronous high-res capture
    window.requestAnimationFrame(() => {
      try {
        const raw = captureFn(modeToUse);
        if (!raw) throw new Error('empty-capture');
        capturedRawCanvasRef.current = raw;
        renderFramedPreview(raw, selectedFrame, modeToUse, showCaption, customCaption);
        setSnapshotOpen(true);
      } catch {
        setStatusNotice(
          isHi
            ? 'पैनोरमिक फ़ोटो लेने में समस्या आई — कृपया पुनः प्रयास करें।'
            : 'Could not capture panoramic snapshot — please try again.',
        );
      } finally {
        setIsCapturing(false);
      }
    });
  };

  const handleDownloadSnapshot = () => {
    const raw = capturedRawCanvasRef.current;
    if (!raw) return;
    const framed = composeFramedPanorama(raw, selectedFrame, {
      year,
      isHi,
      subjectLabel,
      subjectSub,
      recipient,
      stationLabel: getStationLabel(activeStation),
      accentHex: lightHex,
      mode: captureMode,
      showCaption,
      customCaption,
    });
    const fileName = `holo-vr-studio-${year}-${captureMode}-${selectedFrame}.png`;
    framed.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1200);
      setSnapshotNotice(isHi ? 'हाई-रेज़ PNG डाउनलोड हो गया!' : 'High-resolution PNG saved!');
    }, 'image/png');
  };

  const handleShareSnapshot = async () => {
    const raw = capturedRawCanvasRef.current;
    if (!raw) return;
    const framed = composeFramedPanorama(raw, selectedFrame, {
      year,
      isHi,
      subjectLabel,
      subjectSub,
      recipient,
      stationLabel: getStationLabel(activeStation),
      accentHex: lightHex,
      mode: captureMode,
      showCaption,
      customCaption,
    });
    framed.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `holo-vr-studio-${year}-${selectedFrame}.png`, {
        type: 'image/png',
      });
      const nav = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean;
      };
      if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
        try {
          await nav.share({
            title: isHi ? `होलोग्राफिक नव वर्ष ${year}` : `Holographic New Year ${year}`,
            text: isHi
              ? `3D VR होलोग्राम स्टूडियो पैनोरमिक फ़ोटो · ${subjectLabel}`
              : `3D VR Hologram Studio panorama · ${subjectLabel}`,
            files: [file],
          });
          return;
        } catch {
          // User cancelled share dialog
          return;
        }
      }
      setSnapshotNotice(
        isHi
          ? 'इस डिवाइस पर डायरेक्ट शेयर उपलब्ध नहीं है — डाउनलोड बटन से PNG सेव करें।'
          : 'Direct share unavailable on this browser — use Download PNG to save.',
      );
    }, 'image/png');
  };

  // Re-composite live preview instantly whenever frame or caption changes
  useEffect(() => {
    if (!snapshotOpen || !capturedRawCanvasRef.current) return;
    renderFramedPreview(
      capturedRawCanvasRef.current,
      selectedFrame,
      captureMode,
      showCaption,
      customCaption,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFrame, showCaption, customCaption, snapshotOpen]);

  // Clear shutter timer on unmount
  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  // ESC to close preview or modal, H to toggle dock, P to snap panorama
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        if (snapshotOpen) {
          setSnapshotOpen(false);
        } else if (!xrActive) {
          onClose();
        }
      }
      if (!snapshotOpen && (e.key === 'h' || e.key === 'H')) setDockCollapsed((v) => !v);
      if (!snapshotOpen && (e.key === 'p' || e.key === 'P')) handleCapturePanorama();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, xrActive, snapshotOpen, captureMode, selectedFrame, showCaption, customCaption, subjectLabel, activeStation, lightHex]);

  // Push hero image/name updates live onto center pedestal
  useEffect(() => {
    applyHeroSubjectRef.current?.(activeImagePath, subjectLabel, subjectSub, lightHex);
  }, [activeImagePath, subjectLabel, subjectSub, lightHex]);

  const handleSelectDress = (id: DressId) => {
    const preset = getDressById(id);
    onDressChange(id);
    setActiveImagePath(preset.imagePath);
    setSubjectLabel(isHi ? preset.labelHi : preset.labelEn);
    setSubjectSub(isHi ? preset.styleHi : preset.styleEn);
    setLightHex(preset.accentHex);
    musicEngine.playDressChangeShimmer();
  };

  const handleSelectHost = (hostId: string) => {
    const host = GLOBAL_HOSTS.find((h) => h.id === hostId);
    if (!host) return;
    setActiveImagePath(host.imagePath);
    setSubjectLabel(isHi ? host.nameHi : host.nameEn);
    setSubjectSub(`${host.nativeGreeting} · ${isHi ? host.countryHi : host.countryEn}`);
    setLightHex(host.accentHex);
    musicEngine.playDressChangeShimmer();
  };

  const handleStepWalk = (dir: 'f' | 'b' | 'l' | 'r', active: boolean) => {
    moveHoldRef.current[dir] = active ? 1 : 0;
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Detect software WebGL (SwiftShader/llvmpipe) to pace render cost gracefully
    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(
        isHiRef.current
          ? 'इस डिवाइस पर 3D WebGL सपोर्ट उपलब्ध नहीं है।'
          : '3D WebGL rendering is unavailable on this device.',
      );
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.xr.enabled = true;
    container.appendChild(renderer.domElement);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    const bgHex = '#030816';
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.022);

    // Procedural PBR Studio Reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Camera wrapped inside cameraRig so WebXR headset teleportation shifts the whole room view
    const cameraRig = new THREE.Group();
    const camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      140,
    );
    camera.position.set(0, 1.85, 5.55);
    cameraRig.add(camera);
    scene.add(cameraRig);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.95, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.0;
    controls.maxDistance = 12.2;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.enablePan = false;
    controls.update();

    let transitionActive = false;
    const onControlsStart = () => {
      transitionActive = false;
    };
    controls.addEventListener('start', onControlsStart);

    // Reusable resource tracking for clean disposal
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    const glowTex = trackTex(createSoftGlowTexture());
    const floorTex = trackTex(createStudioFloorTexture(maxAnisotropy));

    // --- LIGHTING RIG ---
    const hemiLight = new THREE.HemisphereLight('#7dd3fc', '#0b1224', 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.SpotLight(_keyColor.getHex(), 48, 30, Math.PI * 0.27, 0.55, 1.15);
    keyLight.position.set(-4.1, 5.8, 4.1);
    keyLight.target.position.set(0, 1.9, 0);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);
    scene.add(keyLight.target);

    const rimLight = new THREE.PointLight(_rimColor.getHex(), 18, 22, 1.5);
    rimLight.position.set(3.8, 3.6, -3.5);
    scene.add(rimLight);

    const fillBackLight = new THREE.PointLight('#38bdf8', 10, 26, 1.6);
    fillBackLight.position.set(-5.8, 2.8, -5.0);
    scene.add(fillBackLight);

    // --- STUDIO ARCHITECTURE (Radius 12.2m circular showcase room) ---
    const STUDIO_R = 12.2;
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        color: '#dbeafe',
        metalness: 0.72,
        roughness: 0.26,
      }),
    );
    const floorMesh = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(STUDIO_R, 72)), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    // Outer perimeter architectural curb & neon trim ring
    const curbMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#0b1428', metalness: 0.82, roughness: 0.34 }),
    );
    const curbMesh = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(STUDIO_R - 0.15, 0.28, 12, 72)),
      curbMat,
    );
    curbMesh.rotation.x = Math.PI / 2;
    curbMesh.position.y = 0.14;
    scene.add(curbMesh);

    const accentTrimMat = trackMat(
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72 }),
    );
    const floorGlowRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(STUDIO_R - 0.45, 0.045, 10, 96)),
      accentTrimMat,
    );
    floorGlowRing.rotation.x = Math.PI / 2;
    floorGlowRing.position.y = 0.06;
    scene.add(floorGlowRing);

    // 12 curved architectural wall ribs rising to an overhead circular light truss
    const ribMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#111d38', metalness: 0.86, roughness: 0.28 }),
    );
    const ribStripMat = trackMat(
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45 }),
    );
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(Math.cos(ang) * (STUDIO_R - 0.2), 0, Math.sin(ang) * (STUDIO_R - 0.2)),
        new THREE.Vector3(Math.cos(ang) * (STUDIO_R - 0.1), 5.6, Math.sin(ang) * (STUDIO_R - 0.1)),
        new THREE.Vector3(Math.cos(ang) * 6.2, 7.6, Math.sin(ang) * 6.2),
      );
      const ribGeo = trackGeo(new THREE.TubeGeometry(curve, 18, 0.16, 8, false));
      const rib = new THREE.Mesh(ribGeo, ribMat);
      scene.add(rib);

      const stripGeo = trackGeo(new THREE.TubeGeometry(curve, 18, 0.032, 6, false));
      const strip = new THREE.Mesh(stripGeo, ribStripMat);
      strip.position.y = -0.02;
      strip.scale.setScalar(0.985);
      scene.add(strip);
    }

    // Overhead circular studio truss & rail ring
    const trussMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.9, roughness: 0.24 }),
    );
    const upperTruss = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(6.2, 0.18, 12, 72)),
      trussMat,
    );
    upperTruss.rotation.x = Math.PI / 2;
    upperTruss.position.y = 7.45;
    scene.add(upperTruss);

    const railLightRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(6.05, 0.035, 8, 72)),
      accentTrimMat,
    );
    railLightRing.rotation.x = Math.PI / 2;
    railLightRing.position.y = 7.28;
    scene.add(railLightRing);

    // Physical lower studio wall panels (subtle tinted acoustic arcs)
    const wallBandGeo = trackGeo(
      new THREE.CylinderGeometry(STUDIO_R + 0.05, STUDIO_R + 0.05, 5.2, 64, 1, true),
    );
    const wallBandMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#060d1f',
        metalness: 0.4,
        roughness: 0.72,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.74,
      }),
    );
    const wallBand = new THREE.Mesh(wallBandGeo, wallBandMat);
    wallBand.position.y = 2.6;
    scene.add(wallBand);

    // Open starlight celebration sky dome overhead
    const starCount = 680;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const paletteHexes = ['#e0f2fe', '#7dd3fc', '#38bdf8', '#c084fc', '#fde68a'];
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.46; // upper dome hemisphere
      const rad = 32 + Math.random() * 28;
      starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * rad;
      starPositions[i * 3 + 1] = 4 + Math.cos(phi) * rad;
      starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * rad;
      _tempColor.set(paletteHexes[i % paletteHexes.length]);
      starColors[i * 3] = _tempColor.r;
      starColors[i * 3 + 1] = _tempColor.g;
      starColors[i * 3 + 2] = _tempColor.b;
    }
    const starGeo = trackGeo(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.48,
        map: glowTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // --- MOVING PHYSICAL OVERHEAD SPOTLIGHT FIXTURE ---
    const fixtureGroup = new THREE.Group();
    const yoke = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.64, 0.14, 0.18)),
      trussMat,
    );
    const lampBody = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.2, 0.28, 0.56, 16)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.85, roughness: 0.25 })),
    );
    lampBody.rotation.x = Math.PI / 2;
    lampBody.position.z = 0.24;
    const lampLensMat = trackMat(new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
    const lampLens = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.22, 18)),
      lampLensMat,
    );
    lampLens.position.z = 0.53;
    const beamConeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.1,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    const beamCone = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(2.15, 7.2, 24, 1, true)),
      beamConeMat,
    );
    beamCone.rotation.x = -Math.PI / 2;
    beamCone.position.z = 4.15;
    fixtureGroup.add(yoke, lampBody, lampLens, beamCone);
    scene.add(fixtureGroup);

    // --- CENTRAL COMPOSITE HERO HOLOGRAM PEDESTAL ---
    const pedestalGroup = new THREE.Group();
    const metalDark = trackMat(
      new THREE.MeshStandardMaterial({ color: '#091122', metalness: 0.88, roughness: 0.3 }),
    );
    const metalBright = trackMat(
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.94, roughness: 0.18 }),
    );
    const emitterLensMat = trackMat(
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.9 }),
    );

    const baseTier = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.95, 2.25, 0.22, 48)),
      metalDark,
    );
    baseTier.position.y = 0.11;
    baseTier.receiveShadow = !isSoftwareGl;

    const midTier = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.48, 1.72, 0.22, 48)),
      metalBright,
    );
    midTier.position.y = 0.32;
    midTier.castShadow = !isSoftwareGl;

    const emitterCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.18, 1.24, 0.08, 48)),
      emitterLensMat,
    );
    emitterCap.position.y = 0.45;

    // 12 instanced perimeter pedestal LEDs
    const ledGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.05, 0.08));
    const ledMat = trackMat(new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
    const ledInst = new THREE.InstancedMesh(ledGeo, ledMat, 12);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      _dummy.position.set(Math.cos(a) * 1.62, 0.44, Math.sin(a) * 1.62);
      _dummy.rotation.set(0, -a + Math.PI / 2, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      ledInst.setMatrixAt(i, _dummy.matrix);
    }
    ledInst.computeBoundingSphere();

    // Dual counter-rotating gyroscopic holo rings
    const gyroRingMatA = trackMat(
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72 }),
    );
    const gyroRingA = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.52, 0.022, 10, 64)),
      gyroRingMatA,
    );
    gyroRingA.rotation.x = Math.PI / 2;
    gyroRingA.position.y = 0.68;

    const gyroRingMatB = trackMat(
      new THREE.MeshBasicMaterial({ color: '#e879f9', transparent: true, opacity: 0.56 }),
    );
    const gyroRingB = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.82, 0.018, 10, 64)),
      gyroRingMatB,
    );
    gyroRingB.rotation.x = Math.PI * 0.42;
    gyroRingB.position.y = 2.05;

    // 32 instanced audio-reactive radial floor spectrum bars
    const specCount = 32;
    const specGeo = trackGeo(new THREE.BoxGeometry(0.11, 1, 0.16));
    const specMat = trackMat(
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.85 }),
    );
    const specInst = new THREE.InstancedMesh(specGeo, specMat, specCount);
    specInst.frustumCulled = false;

    // Rising volumetric cone beam
    const pedestalBeamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.09,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    const pedestalBeam = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.72, 1.12, 3.65, 36, 1, true)),
      pedestalBeamMat,
    );
    pedestalBeam.position.y = 2.25;

    // 90 rising holographic projector motes
    const moteCount = 90;
    const motePositions = new Float32Array(moteCount * 3);
    const moteSpeeds = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * 1.18;
      motePositions[i * 3] = Math.cos(a) * r;
      motePositions[i * 3 + 1] = 0.5 + Math.random() * 3.5;
      motePositions[i * 3 + 2] = Math.sin(a) * r;
      moteSpeeds[i] = 0.25 + Math.random() * 0.55;
    }
    const moteGeo = trackGeo(new THREE.BufferGeometry());
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = trackMat(
      new THREE.PointsMaterial({
        color: '#7dd3fc',
        size: 0.085,
        map: glowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const beamMotes = new THREE.Points(moteGeo, moteMat);

    // 320-particle 3D double-helix holographic dust vortex (swirls on outfit/host/color swap)
    const vortexCount = 320;
    const vortexPositions = new Float32Array(vortexCount * 3);
    const vortexColors = new Float32Array(vortexCount * 3);
    const vortexAngle = new Float32Array(vortexCount);
    const vortexHeight = new Float32Array(vortexCount);
    const vortexRadius = new Float32Array(vortexCount);
    const vortexSpeed = new Float32Array(vortexCount);
    const vortexRise = new Float32Array(vortexCount);
    const vortexPhase = new Float32Array(vortexCount);
    const vortexTint = new Uint8Array(vortexCount); // 0 key, 1 rim, 2 white starlight
    for (let i = 0; i < vortexCount; i++) {
      const strand = i % 3;
      const baseAngle = (i / vortexCount) * Math.PI * 10 + (strand === 1 ? Math.PI : 0);
      vortexAngle[i] = baseAngle;
      vortexHeight[i] = (i / vortexCount) * 3.9;
      vortexRadius[i] = strand === 2 ? 1.05 + Math.random() * 0.72 : 0.85 + Math.random() * 0.38;
      vortexSpeed[i] = strand === 2 ? 3.2 + Math.random() * 2.2 : 5.4 + Math.random() * 2.4;
      vortexRise[i] = 1.65 + Math.random() * 1.45;
      vortexPhase[i] = Math.random() * Math.PI * 2;
      vortexTint[i] = i % 5 === 0 ? 2 : i % 2 === 0 ? 0 : 1;
      vortexPositions[i * 3] = Math.cos(baseAngle) * vortexRadius[i];
      vortexPositions[i * 3 + 1] = 0.25 + vortexHeight[i];
      vortexPositions[i * 3 + 2] = Math.sin(baseAngle) * vortexRadius[i];
      vortexColors[i * 3] = 1;
      vortexColors[i * 3 + 1] = 1;
      vortexColors[i * 3 + 2] = 1;
    }
    const vortexGeo = trackGeo(new THREE.BufferGeometry());
    const vortexPosAttr = new THREE.BufferAttribute(vortexPositions, 3);
    const vortexColAttr = new THREE.BufferAttribute(vortexColors, 3);
    vortexGeo.setAttribute('position', vortexPosAttr);
    vortexGeo.setAttribute('color', vortexColAttr);
    const vortexMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.16,
        map: glowTex,
        vertexColors: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const vortexPoints = new THREE.Points(vortexGeo, vortexMat);
    vortexPoints.visible = false;
    vortexPoints.renderOrder = 6;

    const vortexRingMatA = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const vortexRingA = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.38, 0.028, 10, 72)),
      vortexRingMatA,
    );
    vortexRingA.rotation.x = Math.PI / 2;
    vortexRingA.visible = false;

    const vortexRingMatB = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const vortexRingB = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.56, 0.018, 10, 72)),
      vortexRingMatB,
    );
    vortexRingB.rotation.x = Math.PI / 2;
    vortexRingB.visible = false;

    // Multi-plane volumetric hologram figure
    const texLoader = new THREE.TextureLoader();
    texLoader.setCrossOrigin('anonymous');

    const initHeroTex = trackTex(texLoader.load(activeImagePath));
    initHeroTex.colorSpace = THREE.SRGBColorSpace;
    initHeroTex.anisotropy = maxAnisotropy;
    let currentHeroTex: THREE.Texture = initHeroTex;

    const holoGroup = new THREE.Group();
    holoGroup.position.y = 2.25;

    const holoPlaneGeo = trackGeo(new THREE.PlaneGeometry(2.15, 2.95));
    const holoMainMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: currentHeroTex,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const holoMain = new THREE.Mesh(holoPlaneGeo, holoMainMat);
    holoMain.renderOrder = 4;

    const holoBackGhostMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: currentHeroTex,
        color: '#38bdf8',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const holoBackGhost = new THREE.Mesh(holoPlaneGeo, holoBackGhostMat);
    holoBackGhost.position.z = -0.18;
    holoBackGhost.scale.set(1.045, 1.03, 1);
    holoBackGhost.renderOrder = 2;

    const holoFrontRimMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: currentHeroTex,
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const holoFrontRim = new THREE.Mesh(holoPlaneGeo, holoFrontRimMat);
    holoFrontRim.position.z = 0.14;
    holoFrontRim.scale.set(0.985, 0.985, 1);
    holoFrontRim.renderOrder = 5;

    holoGroup.add(holoBackGhost, holoMain, holoFrontRim);

    // Floating holographic nameplate above pedestal
    let currentBannerTex = createLabelTexture(
      subjectLabel,
      recipient ? `${subjectSub} · ${recipient}` : subjectSub,
      lightHex,
      640,
      148,
    );
    const bannerMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: currentBannerTex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const bannerMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.55, 0.59)), bannerMat);
    bannerMesh.position.y = 4.18;

    pedestalGroup.add(
      baseTier,
      midTier,
      emitterCap,
      ledInst,
      gyroRingA,
      gyroRingB,
      specInst,
      pedestalBeam,
      beamMotes,
      vortexPoints,
      vortexRingA,
      vortexRingB,
      holoGroup,
      bannerMesh,
    );
    scene.add(pedestalGroup);

    // --- INTERACTIVE RAYCAST TARGET LIST ---
    interface InteractiveTarget {
      mesh: THREE.Object3D;
      kind: 'teleport' | 'dress' | 'host' | 'lightOrb';
      label: string;
      stationId?: StudioStationId;
      dressId?: DressId;
      hostId?: string;
      lightHex?: string;
      rimHex?: string;
      accentObj?: THREE.Object3D;
    }
    const interactables: InteractiveTarget[] = [];

    // --- STATION 1: 5 GLOWING FLOOR TELEPORT PADS ---
    const padGeo = trackGeo(new THREE.RingGeometry(0.42, 0.62, 36));
    const padCoreGeo = trackGeo(new THREE.CircleGeometry(0.28, 32));
    const padRings: Array<{ id: StudioStationId; ringMat: THREE.MeshBasicMaterial; core: THREE.Mesh }> = [];
    for (const st of STUDIO_STATIONS) {
      const group = new THREE.Group();
      group.position.set(st.padPos[0], st.padPos[1], st.padPos[2]);

      const ringMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: st.id === 'center' ? '#ffffff' : '#38bdf8',
          transparent: true,
          opacity: st.id === 'center' ? 0.92 : 0.62,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
      );
      const ring = new THREE.Mesh(padGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;

      const coreMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const core = new THREE.Mesh(padCoreGeo, coreMat);
      core.rotation.x = -Math.PI / 2;
      core.position.y = 0.005;

      const hitDisk = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(0.75, 24)),
        trackMat(new THREE.MeshBasicMaterial({ visible: false })),
      );
      hitDisk.rotation.x = -Math.PI / 2;
      hitDisk.position.y = 0.02;

      group.add(ring, core, hitDisk);
      scene.add(group);
      padRings.push({ id: st.id, ringMat, core });
      interactables.push({
        mesh: hitDisk,
        kind: 'teleport',
        stationId: st.id,
        label: isHiRef.current ? `यहाँ जाएँ: ${st.labelHi}` : `Teleport: ${st.labelEn}`,
        accentObj: group,
      });
    }

    // --- STATION 2: 16-DRESS COUTURE WARDROBE ARC (West / Left-Back Wall) ---
    const podBackGeo = trackGeo(new THREE.BoxGeometry(1.12, 1.72, 0.09));
    const podBackMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#070f21', metalness: 0.78, roughness: 0.34 }),
    );
    const podImgGeo = trackGeo(new THREE.PlaneGeometry(0.98, 1.38));
    const podLabelGeo = trackGeo(new THREE.PlaneGeometry(1.06, 0.24));

    const wardrobeStartAngle = Math.PI * 0.72;
    const wardrobeEndAngle = Math.PI * 1.48;
    const wardrobeRadius = 10.1;

    DRESS_PRESETS.forEach((preset, idx) => {
      const t = DRESS_PRESETS.length > 1 ? idx / (DRESS_PRESETS.length - 1) : 0.5;
      const angle = wardrobeStartAngle + t * (wardrobeEndAngle - wardrobeStartAngle);
      const pod = new THREE.Group();
      const rowOffset = idx % 2 === 0 ? 0.0 : 0.65;
      pod.position.set(
        Math.cos(angle) * wardrobeRadius,
        1.78 + rowOffset,
        Math.sin(angle) * wardrobeRadius,
      );
      pod.lookAt(0, pod.position.y, 0);

      const back = new THREE.Mesh(podBackGeo, podBackMat);
      const frameEdge = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.16, 0.05, 0.12)),
        trackMat(new THREE.MeshBasicMaterial({ color: preset.accentHex })),
      );
      frameEdge.position.y = -0.84;

      const dTex = trackTex(texLoader.load(preset.imagePath));
      dTex.colorSpace = THREE.SRGBColorSpace;
      const imgMesh = new THREE.Mesh(
        podImgGeo,
        trackMat(new THREE.MeshBasicMaterial({ map: dTex, transparent: true })),
      );
      imgMesh.position.set(0, 0.1, 0.055);

      const lblTex = trackTex(
        createLabelTexture(isHiRef.current ? preset.labelHi : preset.labelEn, '', preset.accentHex, 256, 58),
      );
      const lblMesh = new THREE.Mesh(
        podLabelGeo,
        trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true })),
      );
      lblMesh.position.set(0, -0.71, 0.06);

      pod.add(back, frameEdge, imgMesh, lblMesh);
      scene.add(pod);
      interactables.push({
        mesh: imgMesh,
        kind: 'dress',
        dressId: preset.id,
        label: isHiRef.current ? `ड्रेस पहनें: ${preset.labelHi}` : `Equip Dress: ${preset.labelEn}`,
        accentObj: pod,
      });
    });

    // --- STATION 3: 8 GLOBAL WELCOME GIRLS GALLERY ARC (East / Right Wall) ---
    const hostBackGeo = trackGeo(new THREE.BoxGeometry(1.42, 2.08, 0.1));
    const hostImgGeo = trackGeo(new THREE.PlaneGeometry(1.26, 1.66));
    const hostLabelGeo = trackGeo(new THREE.PlaneGeometry(1.34, 0.3));
    const hostStartAngle = -Math.PI * 0.44;
    const hostEndAngle = Math.PI * 0.16;
    const hostRadius = 10.0;

    GLOBAL_HOSTS.forEach((host, idx) => {
      const t = GLOBAL_HOSTS.length > 1 ? idx / (GLOBAL_HOSTS.length - 1) : 0.5;
      const angle = hostStartAngle + t * (hostEndAngle - hostStartAngle);
      const frame = new THREE.Group();
      frame.position.set(
        Math.cos(angle) * hostRadius,
        2.12 + (idx % 2 === 0 ? 0.08 : -0.08),
        Math.sin(angle) * hostRadius,
      );
      frame.lookAt(0, frame.position.y, 0);

      const back = new THREE.Mesh(hostBackGeo, podBackMat);
      const bar = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.46, 0.055, 0.13)),
        trackMat(new THREE.MeshBasicMaterial({ color: host.accentHex })),
      );
      bar.position.y = 1.02;

      const hTex = trackTex(texLoader.load(host.imagePath));
      hTex.colorSpace = THREE.SRGBColorSpace;
      const imgMesh = new THREE.Mesh(
        hostImgGeo,
        trackMat(new THREE.MeshBasicMaterial({ map: hTex, transparent: true })),
      );
      imgMesh.position.set(0, 0.12, 0.06);

      const lblTex = trackTex(
        createLabelTexture(
          isHiRef.current ? host.countryHi : host.countryEn,
          host.nativeGreeting,
          host.accentHex,
          320,
          76,
        ),
      );
      const lblMesh = new THREE.Mesh(
        hostLabelGeo,
        trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true })),
      );
      lblMesh.position.set(0, -0.84, 0.065);

      frame.add(back, bar, imgMesh, lblMesh);
      scene.add(frame);
      interactables.push({
        mesh: imgMesh,
        kind: 'host',
        hostId: host.id,
        label: isHiRef.current ? `स्टेज पर बुलाएँ: ${host.nameHi}` : `Welcome Host: ${host.nameEn}`,
        accentObj: frame,
      });
    });

    // --- STATION 4: PHYSICAL LIGHTING RIG CONSOLE DESK ---
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(3.9, 0, 2.5);
    consoleGroup.lookAt(0, 0, 0);

    const deskBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.15, 0.88, 0.56)),
      metalDark,
    );
    deskBase.position.y = 0.44;
    const deskTop = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.26, 0.1, 0.72)),
      metalBright,
    );
    deskTop.position.set(0, 0.92, 0.04);
    deskTop.rotation.x = 0.24;
    consoleGroup.add(deskBase, deskTop);

    const orbGeo = trackGeo(new THREE.OctahedronGeometry(0.145, 1));
    const consoleOrbs: THREE.Mesh[] = [];
    LIGHT_COLOR_SWATCHES.forEach((swatch, idx) => {
      const orbMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: swatch.hex,
          emissive: swatch.hex,
          emissiveIntensity: 0.7,
          metalness: 0.25,
          roughness: 0.15,
        }),
      );
      const orb = new THREE.Mesh(orbGeo, orbMat);
      const xOff = -0.82 + idx * 0.33;
      orb.position.set(xOff, 1.18, 0.04);
      consoleGroup.add(orb);
      consoleOrbs.push(orb);
      interactables.push({
        mesh: orb,
        kind: 'lightOrb',
        lightHex: swatch.hex,
        rimHex: swatch.rim,
        label: isHiRef.current ? `लाइट रंग: ${swatch.labelHi}` : `Studio Light: ${swatch.labelEn}`,
        accentObj: orb,
      });
    });

    const consoleLabelTex = trackTex(
      createLabelTexture(
        isHiRef.current ? 'लाइटिंग कंट्रोल कंसोल' : 'Lighting Rig Console',
        isHiRef.current ? 'क्रिस्टल चुनकर लाइट रंग बदलें' : 'Tap any orb to shift studio light',
        '#38bdf8',
        460,
        104,
      ),
    );
    const consoleBanner = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.85, 0.42)),
      trackMat(new THREE.MeshBasicMaterial({ map: consoleLabelTex, transparent: true })),
    );
    consoleBanner.position.set(0, 1.56, 0);
    consoleGroup.add(consoleBanner);
    scene.add(consoleGroup);

    // --- 3D FIREWORKS IN SKYLIGHT DOME ---
    const bursts: Burst3D[] = [];
    const spawnFireworkBurst = (count = 1) => {
      for (let b = 0; b < count; b++) {
        const sparkN = 96;
        const pos = new Float32Array(sparkN * 3);
        const vel = new Float32Array(sparkN * 3);
        const col = new Float32Array(sparkN * 3);
        const ox = (Math.random() - 0.5) * 14;
        const oy = 9.5 + Math.random() * 6.5;
        const oz = -4 + (Math.random() - 0.5) * 14;
        const fwColors = themeRef.current.fireworkColors;
        const cHex = fwColors[Math.floor(Math.random() * fwColors.length)] || '#38bdf8';
        _tempColor.set(cHex);
        for (let i = 0; i < sparkN; i++) {
          pos[i * 3] = ox;
          pos[i * 3 + 1] = oy;
          pos[i * 3 + 2] = oz;
          const th = Math.random() * Math.PI * 2;
          const ph = Math.acos(2 * Math.random() - 1);
          const spd = 2.8 + Math.random() * 3.8;
          vel[i * 3] = Math.sin(ph) * Math.cos(th) * spd;
          vel[i * 3 + 1] = Math.cos(ph) * spd;
          vel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * spd;
          col[i * 3] = _tempColor.r;
          col[i * 3 + 1] = _tempColor.g;
          col[i * 3 + 2] = _tempColor.b;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const mat = new THREE.PointsMaterial({
          size: 0.34,
          map: glowTex,
          vertexColors: true,
          transparent: true,
          opacity: 1,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const pts = new THREE.Points(geo, mat);
        scene.add(pts);
        bursts.push({ points: pts, velocities: vel, material: mat, age: 0, maxAge: 2.2 });
      }
    };
    launchFireworkRef.current = spawnFireworkBurst;

    // --- WEBXR DUAL CONTROLLER LASERS & HIT RETICLE ---
    const reticle = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.06, 0.1, 24)),
      trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide })),
    );
    reticle.visible = false;
    scene.add(reticle);

    const laserGeo = trackGeo(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
    );
    const laserMat = trackMat(new THREE.LineBasicMaterial({ color: '#38bdf8' }));
    const controllers: THREE.XRTargetRaySpace[] = [];
    const laserLines: THREE.Line[] = [];
    const controllerHandlers: Array<{ ctrl: THREE.XRTargetRaySpace; onSelect: () => void }> = [];

    const raycastFromController = (ctrl: THREE.XRTargetRaySpace) => {
      _tempMatrix.identity().extractRotation(ctrl.matrixWorld);
      _raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
      _raycaster.ray.direction.set(0, 0, -1).applyMatrix4(_tempMatrix);
      const hits = _raycaster.intersectObjects(
        interactables.map((i) => i.mesh),
        false,
      );
      return hits[0] ?? null;
    };

    const activateTarget = (target: InteractiveTarget) => {
      if (target.kind === 'teleport' && target.stationId) {
        teleportToStation(target.stationId);
      } else if (target.kind === 'dress' && target.dressId) {
        const preset = getDressById(target.dressId);
        onDressChangeRef.current(preset.id);
        setActiveImagePath(preset.imagePath);
        setSubjectLabel(isHiRef.current ? preset.labelHi : preset.labelEn);
        setSubjectSub(isHiRef.current ? preset.styleHi : preset.styleEn);
        setLightHex(preset.accentHex);
        musicEngine.playDressChangeShimmer();
      } else if (target.kind === 'host' && target.hostId) {
        const host = GLOBAL_HOSTS.find((h) => h.id === target.hostId);
        if (host) {
          setActiveImagePath(host.imagePath);
          setSubjectLabel(isHiRef.current ? host.nameHi : host.nameEn);
          setSubjectSub(`${host.nativeGreeting} · ${isHiRef.current ? host.countryHi : host.countryEn}`);
          setLightHex(host.accentHex);
          musicEngine.playDressChangeShimmer();
        }
      } else if (target.kind === 'lightOrb' && target.lightHex) {
        setLightHex(target.lightHex);
        if (target.rimHex) setRimHex(target.rimHex);
        musicEngine.playDressChangeShimmer();
      }
    };

    const teleportToStation = (stationId: StudioStationId) => {
      const st = STUDIO_STATIONS.find((s) => s.id === stationId) ?? STUDIO_STATIONS[0];
      setActiveStation(st.id);
      if (renderer.xr.isPresenting) {
        // Move entire XR room rig to stand directly on the teleport pad facing inward
        cameraRig.position.set(st.padPos[0], 0, st.padPos[2]);
        const yawToCenter = Math.atan2(st.padPos[0], st.padPos[2]);
        cameraRig.rotation.y = yawToCenter;
      } else {
        _desiredCamPos.set(st.camPos[0], st.camPos[1], st.camPos[2]);
        _desiredTarget.set(st.target[0], st.target[1], st.target[2]);
        transitionActive = true;
      }
      for (const p of padRings) {
        p.ringMat.color.set(p.id === st.id ? '#ffffff' : lightStateRef.current.hex);
        p.ringMat.opacity = p.id === st.id ? 0.95 : 0.6;
      }
    };
    teleportToStationRef.current = teleportToStation;
    resetViewRef.current = () => teleportToStation('center');

    for (let i = 0; i < 2; i++) {
      const ctrl = renderer.xr.getController(i);
      const line = new THREE.Line(laserGeo, laserMat);
      line.scale.z = 8;
      ctrl.add(line);
      cameraRig.add(ctrl);
      controllers.push(ctrl);
      laserLines.push(line);

      const onSelect = () => {
        const hit = raycastFromController(ctrl);
        if (hit) {
          const item = interactables.find((it) => it.mesh === hit.object);
          if (item) {
            activateTarget(item);
            return;
          }
        }
        spawnFireworkBurst(2);
      };
      ctrl.addEventListener('selectstart', onSelect);
      controllerHandlers.push({ ctrl, onSelect });
    }

    // --- LIVE HERO SUBJECT TEXTURE & NAMEPLATE SWAPPER ---
    let disposed = false;
    let texReqToken = 0;
    let scanPulse = 0;
    let vortexEnergy = 0;
    let vortexTime = 0;
    let lastVortexLightHex = lightStateRef.current.hex.toLowerCase();
    const _vortexWhite = new THREE.Color('#f0f9ff');
    const triggerStudioVortex = () => {
      if (prefersReducedMotion) return;
      vortexEnergy = 1;
      vortexTime = 0;
      vortexPoints.visible = true;
      vortexRingA.visible = true;
      vortexRingB.visible = true;
    };
    applyHeroSubjectRef.current = (imagePath, title, subtitle, accentHex) => {
      const token = ++texReqToken;
      texLoader.load(imagePath, (nextTex) => {
        if (disposed || token !== texReqToken) {
          nextTex.dispose();
          return;
        }
        nextTex.colorSpace = THREE.SRGBColorSpace;
        nextTex.anisotropy = maxAnisotropy;
        const oldTex = currentHeroTex;
        currentHeroTex = nextTex;
        holoMainMat.map = nextTex;
        holoMainMat.needsUpdate = true;
        holoBackGhostMat.map = nextTex;
        holoBackGhostMat.needsUpdate = true;
        holoFrontRimMat.map = nextTex;
        holoFrontRimMat.needsUpdate = true;
        oldTex.dispose();
        scanPulse = 1;
        triggerStudioVortex();
      });

      const oldBanner = currentBannerTex;
      currentBannerTex = createLabelTexture(
        title,
        recipient ? `${subtitle} · ${recipient}` : subtitle,
        accentHex,
        640,
        148,
      );
      bannerMat.map = currentBannerTex;
      bannerMat.needsUpdate = true;
      oldBanner.dispose();
    };

    // --- WEBXR SESSION LAUNCH / END ---
    let currentXRSession: XRSession | null = null;
    startXRRef.current = async () => {
      const nav = navigator as Navigator & {
        xr?: {
          requestSession: (
            mode: string,
            opts?: { optionalFeatures?: string[] },
          ) => Promise<XRSession>;
        };
      };
      if (!nav.xr) {
        setStatusNotice(
          isHiRef.current
            ? 'इस ब्राउज़र में WebXR हेडसेट सपोर्ट नहीं है — 360° 3D वॉक मोड सक्रिय है।'
            : 'WebXR headset unavailable in this browser — explore freely with 360° walk mode.',
        );
        return;
      }
      try {
        const session = await nav.xr.requestSession('immersive-vr', {
          optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
        });
        currentXRSession = session;
        await renderer.xr.setSession(session);
        cameraRig.position.set(0, 0, 5.2);
        cameraRig.rotation.y = 0;
        setXrActive(true);
        setStatusNotice(null);
        session.addEventListener('end', () => {
          currentXRSession = null;
          cameraRig.position.set(0, 0, 0);
          cameraRig.rotation.y = 0;
          setXrActive(false);
        });
      } catch {
        setStatusNotice(
          isHiRef.current
            ? 'VR हेडसेट कनेक्ट नहीं मिला — माउस/WASD या गायरो से स्टूडियो में घूमें।'
            : 'No VR headset detected — explore using drag, WASD walk, or phone gyroscope.',
        );
      }
    };
    endXRRef.current = async () => {
      if (currentXRSession) {
        await currentXRSession.end().catch(() => undefined);
      }
    };

    // --- POINTER CLICK & HOVER RAYCAST (Non-XR) ---
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverLabel: string | null = null;
    let lastHoverTime = 0;

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (renderer.xr.isPresenting) return;
      const now = performance.now();
      if (now - lastHoverTime < 65) return; // throttle raycasting
      lastHoverTime = now;
      const rect = renderer.domElement.getBoundingClientRect();
      _mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_mouseNDC, camera);
      const hits = _raycaster.intersectObjects(
        interactables.map((i) => i.mesh),
        false,
      );
      if (hits.length > 0) {
        const hitItem = interactables.find((it) => it.mesh === hits[0].object);
        renderer.domElement.style.cursor = 'pointer';
        if (hitItem && hitItem.label !== lastHoverLabel) {
          lastHoverLabel = hitItem.label;
          setHoveredPrompt(hitItem.label);
        }
      } else {
        renderer.domElement.style.cursor = 'grab';
        if (lastHoverLabel !== null) {
          lastHoverLabel = null;
          setHoveredPrompt(null);
        }
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (renderer.xr.isPresenting) return;
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 8) return; // ignore orbit drags
      const rect = renderer.domElement.getBoundingClientRect();
      _mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_mouseNDC, camera);
      const hits = _raycaster.intersectObjects(
        interactables.map((i) => i.mesh),
        false,
      );
      if (hits.length > 0) {
        const item = interactables.find((it) => it.mesh === hits[0].object);
        if (item) activateTarget(item);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // --- KEYBOARD WASD / ARROW FREE WALK ---
    const heldKeys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        heldKeys.add(k);
        transitionActive = false;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // --- RESIZE HANDLER ---
    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // --- MAIN ANIMATION LOOP (Software WebGL Pacing Safe) ---
    let lastTime = performance.now();
    let elapsed = 0;
    let smoothedEnergy = 0;
    let fwTimer = 1.4;
    let sweepAz = lightStateRef.current.azimuth;
    let timeoutId = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            timeoutId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            timeoutId = window.setTimeout(cb, 80);
          }
        };
        timeoutId = window.setTimeout(poll, 5);
      } else {
        timeoutId = window.setTimeout(cb, 80);
      }
    };

    const stepFrame = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const rawEnergy = isPlayingRef.current
        ? musicEngine.getVisualizerData().energy
        : 0.08 + 0.05 * Math.sin(elapsed * 2.2);
      smoothedEnergy = THREE.MathUtils.damp(smoothedEnergy, rawEnergy, 8, dt);

      // Update dynamic directional studio light rig
      const ls = lightStateRef.current;
      if (ls.autoSweep && !prefersReducedMotion) {
        sweepAz = ((sweepAz + dt * 28 + 180) % 360) - 180;
      } else {
        sweepAz = THREE.MathUtils.damp(sweepAz, ls.azimuth, 7, dt);
      }
      const azRad = (sweepAz * Math.PI) / 180;
      const elRad = (ls.elevation * Math.PI) / 180;
      const rigDist = 6.2;
      const lx = Math.sin(azRad) * Math.cos(elRad) * rigDist;
      const lz = Math.cos(azRad) * Math.cos(elRad) * rigDist;
      const ly = Math.max(2.6, 1.8 + Math.sin(elRad) * 5.65);

      keyLight.position.set(lx, ly, lz);
      _keyColor.set(ls.hex);
      _rimColor.set(ls.rimHex);
      keyLight.color.copy(_keyColor);
      keyLight.intensity = 22 + (ls.intensity / 100) * 34;
      rimLight.color.copy(_rimColor);
      rimLight.intensity = 14 + smoothedEnergy * 12;

      fixtureGroup.position.set(lx * 0.94, Math.min(7.2, ly), lz * 0.94);
      fixtureGroup.lookAt(0, 2.05, 0);
      lampLensMat.color.copy(_keyColor);
      beamConeMat.color.copy(_keyColor);
      beamConeMat.opacity = 0.055 + (ls.intensity / 150) * 0.09;

      // Sync pedestal & architectural glow to current studio key/rim colors
      emitterLensMat.color.copy(_keyColor);
      ledMat.color.copy(_keyColor);
      gyroRingMatA.color.copy(_keyColor);
      gyroRingMatB.color.copy(_rimColor);
      pedestalBeamMat.color.copy(_keyColor);
      accentTrimMat.color.copy(_keyColor);
      ribStripMat.color.copy(_keyColor);
      moteMat.color.copy(_keyColor);
      specMat.color.copy(_keyColor);
      holoBackGhostMat.color.copy(_keyColor);

      // Trigger 3D vortex when studio light color changes
      const curHex = ls.hex.toLowerCase();
      if (curHex !== lastVortexLightHex) {
        lastVortexLightHex = curHex;
        triggerStudioVortex();
      }

      // Animate central hologram float, facing & scan pulse
      if (scanPulse > 0) {
        scanPulse = Math.max(0, scanPulse - dt * 2.4);
      }
      // Animate 3D swirling holographic particle dust vortex around pedestal
      if (vortexEnergy > 0.005) {
        vortexTime += dt;
        vortexEnergy = Math.max(0, vortexEnergy - dt * 0.56);
        const burst = 1 - vortexEnergy; // 0 -> 1 over burst
        const env = Math.min(1, burst / 0.14) * Math.pow(vortexEnergy, 1.15);
        const spread = 1 + burst * burst * 0.52;

        for (let i = 0; i < vortexCount; i++) {
          const rise = (vortexHeight[i] + vortexTime * vortexRise[i]) % 4.35;
          const hNorm = rise / 4.35;
          const cone = (0.68 + hNorm * 0.72) * spread;
          const theta = vortexAngle[i] + hNorm * Math.PI * 2.6 + vortexTime * vortexSpeed[i];
          const r = vortexRadius[i] * cone;
          vortexPosAttr.setXYZ(i, Math.cos(theta) * r, 0.25 + rise, Math.sin(theta) * r);

          const tw = 0.62 + 0.38 * Math.sin(vortexTime * 15 + vortexPhase[i]);
          const tc = vortexTint[i] === 2 ? _vortexWhite : vortexTint[i] === 0 ? _keyColor : _rimColor;
          vortexColAttr.setXYZ(i, tc.r * tw, tc.g * tw, tc.b * tw);
        }
        vortexPosAttr.needsUpdate = true;
        vortexColAttr.needsUpdate = true;
        vortexMat.opacity = Math.min(1, env * 0.96);
        vortexMat.size = 0.13 + env * 0.1;

        vortexRingMatA.color.copy(_keyColor);
        vortexRingMatA.opacity = env * 0.78;
        vortexRingA.position.y = 0.35 + burst * 3.85;
        vortexRingA.scale.setScalar(0.84 + burst * 0.42);
        vortexRingA.rotation.z = vortexTime * 2.6;

        vortexRingMatB.color.copy(_vortexWhite);
        vortexRingMatB.opacity = env * 0.55;
        vortexRingB.position.y = Math.max(0.35, 3.9 - burst * 3.1);
        vortexRingB.scale.setScalar(0.92 + Math.sin(burst * Math.PI) * 0.28);
        vortexRingB.rotation.z = -vortexTime * 2.2;
      } else if (vortexPoints.visible) {
        vortexEnergy = 0;
        vortexPoints.visible = false;
        vortexRingA.visible = false;
        vortexRingB.visible = false;
      }
      const floatY = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.45) * 0.075;
      holoGroup.position.y = 2.25 + floatY;
      holoGroup.lookAt(camera.position.x + cameraRig.position.x, holoGroup.position.y, camera.position.z + cameraRig.position.z);
      holoMainMat.opacity = 0.94 - scanPulse * 0.25;
      holoBackGhostMat.opacity = 0.34 + scanPulse * 0.32 + smoothedEnergy * 0.1;
      bannerMesh.position.y = 4.18 + floatY * 0.7;
      bannerMesh.lookAt(camera.position.x + cameraRig.position.x, bannerMesh.position.y, camera.position.z + cameraRig.position.z);

      // Rotate gyroscopic rings & pulse audio spectrum bars
      if (!prefersReducedMotion) {
        gyroRingA.rotation.z = elapsed * 0.45;
        gyroRingB.rotation.z = -elapsed * 0.32;
        gyroRingB.rotation.y = Math.sin(elapsed * 0.38) * 0.28;
        starField.rotation.y = elapsed * 0.008;
      }
      for (let i = 0; i < specCount; i++) {
        const a = (i / specCount) * Math.PI * 2;
        const wave = 0.5 + 0.5 * Math.sin(elapsed * 5.2 + i * 0.75);
        const h = 0.12 + wave * (0.38 + smoothedEnergy * 1.15);
        _dummy.position.set(Math.cos(a) * 2.15, h * 0.5, Math.sin(a) * 2.15);
        _dummy.rotation.set(0, -a, 0);
        _dummy.scale.set(1, h, 1);
        _dummy.updateMatrix();
        specInst.setMatrixAt(i, _dummy.matrix);
      }
      specInst.instanceMatrix.needsUpdate = true;

      // Gently spin lighting console crystal orbs
      consoleOrbs.forEach((orb, idx) => {
        orb.rotation.y = elapsed * 1.1 + idx * 0.9;
        const isCurrent = LIGHT_COLOR_SWATCHES[idx]?.hex.toLowerCase() === ls.hex.toLowerCase();
        orb.scale.setScalar(isCurrent ? 1.24 + Math.sin(elapsed * 4) * 0.06 : 0.95);
      });

      // Rising volumetric projector motes
      const mAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        let my = mAttr.getY(i) + moteSpeeds[i] * dt * (1 + smoothedEnergy * 0.8);
        if (my > 4.2) my = 0.48;
        mAttr.setY(i, my);
      }
      mAttr.needsUpdate = true;

      // Advance skylight dome fireworks
      fwTimer -= dt;
      if (fwTimer <= 0 && !prefersReducedMotion) {
        fwTimer = isPlayingRef.current ? 2.4 : 3.8;
        spawnFireworkBurst(1);
      }
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt;
        const attr = b.points.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let j = 0; j < attr.count; j++) {
          const vx = b.velocities[j * 3] * 0.975;
          const vy = b.velocities[j * 3 + 1] * 0.975 - 2.6 * dt;
          const vz = b.velocities[j * 3 + 2] * 0.975;
          b.velocities[j * 3] = vx;
          b.velocities[j * 3 + 1] = vy;
          b.velocities[j * 3 + 2] = vz;
          attr.setXYZ(
            j,
            attr.getX(j) + vx * dt,
            attr.getY(j) + vy * dt,
            attr.getZ(j) + vz * dt,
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

      // WebXR laser pointer hit detection
      if (renderer.xr.isPresenting) {
        let hitAny = false;
        for (let i = 0; i < controllers.length; i++) {
          const hit = raycastFromController(controllers[i]);
          if (hit) {
            hitAny = true;
            laserLines[i].scale.z = hit.distance;
            reticle.visible = true;
            reticle.position.copy(hit.point);
            if (hit.face) {
              _hitNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
              reticle.quaternion.setFromUnitVectors(_upAxis, _hitNormal);
            }
          } else {
            laserLines[i].scale.z = 8;
          }
        }
        if (!hitAny) reticle.visible = false;
      } else {
        // Non-XR smooth camera teleport transition
        if (transitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, 4.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, 4.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, 4.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, 4.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, 4.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, 4.5, dt);
          if (camera.position.distanceTo(_desiredCamPos) < 0.04) {
            transitionActive = false;
          }
        }

        // WASD / Arrow / Touch pad free-walk movement inside the circular studio
        const moveF =
          (heldKeys.has('w') || heldKeys.has('arrowup') ? 1 : 0) +
          moveHoldRef.current.f -
          (heldKeys.has('s') || heldKeys.has('arrowdown') ? 1 : 0) -
          moveHoldRef.current.b;
        const moveR =
          (heldKeys.has('d') || heldKeys.has('arrowright') ? 1 : 0) +
          moveHoldRef.current.r -
          (heldKeys.has('a') || heldKeys.has('arrowleft') ? 1 : 0) -
          moveHoldRef.current.l;

        if (moveF !== 0 || moveR !== 0) {
          camera.getWorldDirection(_camForward);
          _camForward.y = 0;
          if (_camForward.lengthSq() > 0.0001) _camForward.normalize();
          _camRight.crossVectors(_camForward, camera.up).normalize();
          _moveDelta.set(0, 0, 0);
          _moveDelta.addScaledVector(_camForward, moveF * 4.2 * dt);
          _moveDelta.addScaledVector(_camRight, moveR * 4.2 * dt);

          _tempVec.copy(camera.position).add(_moveDelta);
          const distFromCenter = Math.hypot(_tempVec.x, _tempVec.z);
          if (distFromCenter < 10.6 && distFromCenter > 2.4) {
            camera.position.add(_moveDelta);
            controls.target.add(_moveDelta);
          }
        }

        // Optional phone gyroscope hands-free look parallax
        if (gyroActiveRef.current) {
          const tx = gyroTiltRef.current.x;
          const ty = gyroTiltRef.current.y;
          controls.target.x = THREE.MathUtils.damp(controls.target.x, tx * 1.4, 5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, 1.95 - ty * 0.6, 5, dt);
        }

        controls.update();
      }

      renderer.render(scene, camera);
    };

    // Expose high-resolution panoramic capture straight from live Three.js scene
    captureSnapshotRef.current = (mode: PanoramaCaptureMode) => {
      if (disposed) return null;
      // Ensure central billboard & nameplate face viewer cleanly before snapping
      holoGroup.lookAt(
        camera.position.x + cameraRig.position.x,
        holoGroup.position.y,
        camera.position.z + cameraRig.position.z,
      );
      bannerMesh.lookAt(
        camera.position.x + cameraRig.position.x,
        bannerMesh.position.y,
        camera.position.z + cameraRig.position.z,
      );
      return captureStudioPanoramaCanvas({
        renderer,
        scene,
        camera,
        target: controls.target,
        mode,
        isSoftwareGl,
        hideObjects: [reticle, ...laserLines],
      });
    };

    if (isSoftwareGl) {
      const softwareTick = () => {
        if (disposed) return;
        stepFrame();
        afterDraw(softwareTick);
      };
      softwareTick();
    } else {
      renderer.setAnimationLoop(stepFrame);
    }

    return () => {
      disposed = true;
      captureSnapshotRef.current = null;
      window.clearTimeout(timeoutId);
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      controls.removeEventListener('start', onControlsStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      for (const h of controllerHandlers) {
        h.ctrl.removeEventListener('selectstart', h.onSelect);
      }
      if (currentXRSession) {
        void currentXRSession.end();
      }
      for (const b of bursts) {
        scene.remove(b.points);
        b.points.geometry.dispose();
        b.material.dispose();
      }
      controls.dispose();
      currentHeroTex.dispose();
      currentBannerTex.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [recipient]);

  return (
    <div className="fixed inset-0 z-50 bg-[#030816] text-white">
      {/* Isolated WebGL canvas mount (no backdrop-filter over WebGL) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {webglError && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-[#030816] px-6 text-center">
          <p className="font-display text-3xl font-semibold text-white">
            {isHi ? '3D स्टूडियो उपलब्ध नहीं है' : '3D Studio Unavailable'}
          </p>
          <p className="max-w-md text-sm text-slate-300">{webglError}</p>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg px-5 py-2.5 text-sm font-semibold text-[#02050c]"
            style={{ backgroundColor: lightHex }}
          >
            {isHi ? 'मुख्य मंच पर लौटें' : 'Back to Celebration Stage'}
          </button>
        </div>
      )}

      {/* Minimal Top Bar */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-4 px-5 py-4">
        <div>
          <p className="font-display text-xl font-semibold tracking-tight text-white">
            {isHi ? `3D VR होलोग्राम स्टूडियो · ${year}` : `3D VR Hologram Studio · ${year}`}
          </p>
          <p className="mt-0.5 text-xs text-slate-300/90">
            {xrActive
              ? isHi
                ? 'VR हेडसेट सक्रिय · ट्रिगर से टेलीपोर्ट या ड्रेस चुनें'
                : 'Headset VR Active · Trigger pads to teleport or equip'
              : hoveredPrompt
                ? hoveredPrompt
                : isHi
                  ? 'ड्रैग से देखें · WASD से चलें · फ़्लोर पैड पर क्लिक करके घूमें'
                  : 'Drag to look · WASD to walk · Click pads, dresses, hosts, or light orbs'}
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => (xrActive ? void endXRRef.current?.() : void startXRRef.current?.())}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors"
            style={{
              backgroundColor: xrActive ? '#ef4444' : lightHex,
              borderColor: xrActive ? '#ef4444' : lightHex,
              color: '#02050c',
            }}
          >
            <Glasses className="h-4 w-4" />
            <span>
              {xrActive
                ? isHi
                  ? 'VR बंद करें'
                  : 'Exit VR'
                : xrSupported
                  ? isHi
                    ? 'हेडसेट VR शुरू करें'
                    : 'Enter Headset VR'
                  : isHi
                    ? 'VR हेडसेट'
                    : 'Headset VR'}
            </span>
          </button>

          <button
            type="button"
            disabled={isCapturing}
            onClick={() => handleCapturePanorama()}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/25 bg-[#060d1c]/92 px-3 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:border-white/55 hover:bg-[#0e1933] disabled:opacity-60"
            style={{ borderColor: `${lightHex}88` }}
            title={isHi ? 'पैनोरमिक फ़ोटो लें (P)' : 'Capture Panoramic Snapshot (P)'}
          >
            <Camera className="h-3.5 w-3.5" style={{ color: lightHex }} />
            <span>
              {isCapturing
                ? isHi
                  ? 'कैप्चर...'
                  : 'Saving...'
                : isHi
                  ? 'पैनोरमा फ़ोटो'
                  : 'Capture Photo'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void gyro.toggle(isHi)}
            aria-pressed={gyro.active}
            className="hidden cursor-pointer items-center gap-1.5 rounded-lg border border-white/25 bg-[#060d1c]/92 px-3 py-2 text-xs font-medium text-white whitespace-nowrap transition-colors hover:border-white/50 sm:flex"
            style={gyro.active ? { borderColor: lightHex } : undefined}
          >
            <Compass className="h-3.5 w-3.5" style={{ color: gyro.active ? lightHex : '#94a3b8' }} />
            <span>{isHi ? 'गायरो' : 'Gyro'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/25 bg-[#060d1c]/92 px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap transition-colors hover:border-white/50 hover:bg-[#0e1933]"
          >
            <X className="h-4 w-4" />
            <span>{isHi ? 'बाहर निकलें' : 'Exit Studio'}</span>
          </button>
        </div>
      </div>

      {/* Subtle Shutter Flash Feedback */}
      {flashActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 bg-white/65 transition-opacity duration-200"
        />
      )}

      {/* Transient Notice */}
      {(statusNotice || gyro.notice) && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center px-4">
          <div className="rounded-lg border border-white/20 bg-[#060d1c]/94 px-4 py-2 text-xs text-slate-200">
            {statusNotice || gyro.notice}
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (solid rgba surface, zero backdrop-filter) */}
      <div
        className={`fixed bottom-4 left-1/2 z-20 w-[min(940px,95vw)] -translate-x-1/2 transition-transform duration-300 ${
          dockCollapsed ? 'translate-y-[calc(100%-36px)]' : 'translate-y-0'
        }`}
      >
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="flex cursor-pointer items-center gap-1.5 rounded-t-xl border border-b-0 border-white/20 bg-[#060d1c]/94 px-4 py-1.5 text-[11px] font-medium text-slate-200 hover:text-white"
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
        </div>

        <div className="rounded-2xl border border-white/18 bg-[#060d1c]/94 px-3.5 py-3 shadow-2xl">
          {/* Tab bar */}
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <div className="flex items-center gap-1 overflow-x-auto">
              {(
                [
                  { id: 'tour', Icon: Move, en: 'Explore', hi: 'घूमें' },
                  { id: 'wardrobe', Icon: Shirt, en: 'Dresses', hi: 'ड्रेसेस' },
                  { id: 'girls', Icon: Users, en: 'Hosts', hi: 'होस्ट' },
                  { id: 'lights', Icon: Sun, en: 'Lights', hi: 'लाइटिंग' },
                  { id: 'fx', Icon: Sparkles, en: 'FX & Music', hi: 'म्यूज़िक व FX' },
                ] as const
              ).map(({ id, Icon, en, hi }) => {
                const active = dockTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDockTab(id)}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      active ? 'bg-white/14 text-white' : 'text-slate-400 hover:bg-white/8 hover:text-white'
                    }`}
                    style={active ? { color: '#fff', boxShadow: `inset 0 -2px 0 ${lightHex}` } : undefined}
                  >
                    <Icon className="h-3.5 w-3.5" style={active ? { color: lightHex } : undefined} />
                    <span>{isHi ? hi : en}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden items-center gap-2 text-[11px] text-slate-400 sm:flex">
              <span className="max-w-[190px] truncate font-medium text-white">{subjectLabel}</span>
            </div>
          </div>

          {/* Tab 1: Teleport Stations + Quick Walk */}
          {dockTab === 'tour' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {STUDIO_STATIONS.map((st) => {
                  const active = activeStation === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => teleportToStationRef.current?.(st.id)}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-white/14 text-white'
                          : 'border-white/12 bg-white/[0.04] text-slate-300 hover:border-white/35 hover:text-white'
                      }`}
                      style={active ? { borderColor: lightHex } : undefined}
                    >
                      <Globe className="h-3 w-3" style={{ color: active ? lightHex : '#94a3b8' }} />
                      <span>{isHi ? st.labelHi : st.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1">
                {(
                  [
                    { dir: 'l', label: '←' },
                    { dir: 'f', label: '↑' },
                    { dir: 'b', label: '↓' },
                    { dir: 'r', label: '→' },
                  ] as const
                ).map((b) => (
                  <button
                    key={b.dir}
                    type="button"
                    aria-label={b.dir}
                    onPointerDown={() => handleStepWalk(b.dir, true)}
                    onPointerUp={() => handleStepWalk(b.dir, false)}
                    onPointerLeave={() => handleStepWalk(b.dir, false)}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/15 bg-white/[0.05] text-xs font-semibold text-white active:bg-white/20"
                  >
                    {b.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => resetViewRef.current?.()}
                  className="ml-1 flex h-7 cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2 text-[11px] text-slate-200 hover:border-white/35"
                  title={isHi ? 'व्यू रीसेट करें' : 'Reset View'}
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}

          {/* Tab 2: 16 Dresses Strip */}
          {dockTab === 'wardrobe' && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {DRESS_PRESETS.map((preset) => {
                const active = activeImagePath === preset.imagePath;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectDress(preset.id)}
                    className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                      active ? 'bg-white/14 text-white' : 'border-white/12 bg-white/[0.04] text-slate-300 hover:border-white/35'
                    }`}
                    style={active ? { borderColor: preset.accentHex } : undefined}
                  >
                    <img
                      src={preset.imagePath}
                      alt={preset.labelEn}
                      className="h-9 w-7 rounded object-cover"
                    />
                    <div className="pr-1">
                      <p className="text-[11px] font-semibold whitespace-nowrap text-white">
                        {isHi ? preset.labelHi : preset.labelEn}
                      </p>
                      <p className="text-[10px] whitespace-nowrap text-slate-400">
                        {isHi ? preset.styleHi : preset.styleEn}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Tab 3: Global Welcome Girls Strip */}
          {dockTab === 'girls' && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {GLOBAL_HOSTS.map((host) => {
                const active = activeImagePath === host.imagePath;
                return (
                  <button
                    key={host.id}
                    type="button"
                    onClick={() => handleSelectHost(host.id)}
                    className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                      active ? 'bg-white/14 text-white' : 'border-white/12 bg-white/[0.04] text-slate-300 hover:border-white/35'
                    }`}
                    style={active ? { borderColor: host.accentHex } : undefined}
                  >
                    <img
                      src={host.imagePath}
                      alt={host.nameEn}
                      className="h-9 w-7 rounded object-cover"
                    />
                    <div className="pr-1">
                      <p className="text-[11px] font-semibold whitespace-nowrap text-white">
                        {isHi ? host.nameHi : host.nameEn}
                      </p>
                      <p className="text-[10px] whitespace-nowrap text-slate-400">
                        {isHi ? host.countryHi : host.countryEn}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Tab 4: Overhead Lighting Rig Angle & Color Controls */}
          {dockTab === 'lights' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-center">
              <div className="flex flex-wrap items-center gap-1.5 sm:col-span-5">
                {LIGHT_COLOR_SWATCHES.map((sw) => {
                  const active = lightHex.toLowerCase() === sw.hex.toLowerCase();
                  return (
                    <button
                      key={sw.id}
                      type="button"
                      onClick={() => {
                        setLightHex(sw.hex);
                        setRimHex(sw.rim);
                      }}
                      title={isHi ? sw.labelHi : sw.labelEn}
                      aria-label={isHi ? sw.labelHi : sw.labelEn}
                      className={`h-6 w-6 cursor-pointer rounded-full border-2 transition-transform hover:scale-110 ${
                        active ? 'scale-110 border-white' : 'border-transparent opacity-80'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  );
                })}
                <label className="ml-1 flex cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2 py-1 text-[10px] text-slate-200">
                  <Palette className="h-3 w-3" style={{ color: lightHex }} />
                  <input
                    type="color"
                    value={lightHex}
                    onChange={(e) => setLightHex(e.target.value)}
                    className="h-3.5 w-4 cursor-pointer bg-transparent p-0"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setAutoSweepLight((v) => !v)}
                  className={`cursor-pointer rounded-md border px-2 py-1 text-[10px] font-semibold ${
                    autoSweepLight ? 'text-[#02050c]' : 'border-white/15 text-slate-200'
                  }`}
                  style={autoSweepLight ? { backgroundColor: lightHex, borderColor: lightHex } : undefined}
                >
                  {isHi ? 'ऑटो स्वीप' : 'Auto Sweep'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:col-span-7">
                <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
                  <span>
                    {isHi ? 'दिशा' : 'Angle'} {lightAzimuth}°
                  </span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={lightAzimuth}
                    onChange={(e) => {
                      setAutoSweepLight(false);
                      setLightAzimuth(Number(e.target.value));
                    }}
                    className="h-1.5 w-full cursor-pointer accent-sky-400"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
                  <span>
                    {isHi ? 'ऊँचाई' : 'Height'} {lightElevation}°
                  </span>
                  <input
                    type="range"
                    min={15}
                    max={82}
                    value={lightElevation}
                    onChange={(e) => setLightElevation(Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer accent-sky-400"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
                  <span>
                    {isHi ? 'चमक' : 'Power'} {lightIntensity}%
                  </span>
                  <input
                    type="range"
                    min={20}
                    max={150}
                    value={lightIntensity}
                    onChange={(e) => setLightIntensity(Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer accent-sky-400"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Tab 5: Music & Fireworks Controls */}
          {dockTab === 'fx' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#02050c] whitespace-nowrap"
                  style={{ backgroundColor: lightHex }}
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                  <span>{isPlaying ? (isHi ? 'रोकें' : 'Pause') : isHi ? 'चलाएँ' : 'Play'}</span>
                </button>
                {TRACKS.map((tr) => {
                  const active = activeTrack === tr.id;
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => onSelectTrack(tr.id)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                        active ? 'bg-white/14 text-white' : 'border-white/12 text-slate-300 hover:border-white/35'
                      }`}
                      style={active ? { borderColor: lightHex } : undefined}
                    >
                      {isHi ? tr.titleHi : tr.titleEn}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isCapturing}
                  onClick={() => handleCapturePanorama()}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap hover:bg-white/[0.12] disabled:opacity-60"
                  style={{ borderColor: `${lightHex}99`, backgroundColor: 'rgba(255,255,255,0.06)' }}
                >
                  <Camera className="h-3.5 w-3.5" style={{ color: lightHex }} />
                  <span>{isHi ? 'पैनोरमा फ़ोटो' : 'Snapshot'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => launchFireworkRef.current?.(4)}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.08] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap hover:border-white/45"
                >
                  <Sparkles className="h-3.5 w-3.5" style={{ color: lightHex }} />
                  <span>{isHi ? 'आतिशबाज़ी चलाएँ' : 'Launch Fireworks'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* High-Resolution Panoramic Snapshot Preview & Celebratory Frame Studio (no backdrop-filter over WebGL) */}
      {snapshotOpen && snapshotPreviewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isHi ? 'पैनोरमिक फ़ोटो प्रीव्यू' : 'Panoramic Snapshot Preview'}
          className="fixed inset-0 z-50 flex flex-col justify-between bg-[#030712]/96 p-4 sm:p-6"
        >
          {/* Preview Header */}
          <div className="mx-auto flex w-full max-w-[1160px] flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-white">
                {isHi ? 'पैनोरमिक फ़ोटो स्टूडियो' : 'Panoramic Studio Snapshot'}
              </h2>
              <p className="text-xs text-slate-400">
                {captureMode === 'pano360'
                  ? isHi
                    ? '360° इक्विरेक्टैंगुलर पैनोरमा'
                    : '360° Equirectangular Panorama'
                  : isHi
                    ? '21:9 सिनेमा वाइड व्यू'
                    : '21:9 Cinema Wide Panorama'}
                {snapshotDims ? ` · ${snapshotDims.w} × ${snapshotDims.h} px` : ''}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex rounded-lg border border-white/15 bg-white/[0.04] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => handleCapturePanorama('pano360')}
                  disabled={isCapturing}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                    captureMode === 'pano360'
                      ? 'text-[#02050c]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  style={captureMode === 'pano360' ? { backgroundColor: lightHex } : undefined}
                >
                  360° Pano
                </button>
                <button
                  type="button"
                  onClick={() => handleCapturePanorama('wide')}
                  disabled={isCapturing}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                    captureMode === 'wide'
                      ? 'text-[#02050c]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  style={captureMode === 'wide' ? { backgroundColor: lightHex } : undefined}
                >
                  21:9 Wide
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleCapturePanorama()}
                disabled={isCapturing}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white hover:border-white/45"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isCapturing ? 'animate-spin' : ''}`} />
                <span>{isHi ? 'फिर लें' : 'Retake'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSnapshotOpen(false);
                  setSnapshotNotice(null);
                }}
                className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/20 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white hover:border-white/45"
              >
                <X className="h-3.5 w-3.5" />
                <span>{isHi ? 'बंद करें' : 'Close'}</span>
              </button>
            </div>
          </div>

          {/* Center Framed Panorama Canvas Preview */}
          <div className="mx-auto my-4 flex min-h-0 w-full max-w-[1160px] flex-1 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-[#02050c] p-2 sm:p-4">
            <img
              src={snapshotPreviewUrl}
              alt={isHi ? 'होलोग्राम स्टूडियो पैनोरमिक फ़ोटो' : 'Hologram studio panoramic snapshot'}
              className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
            />
          </div>

          {/* Bottom Frame Picker, Caption & Download Controls */}
          <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-3 rounded-2xl border border-white/15 bg-[#060d1c] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  {isHi ? 'फ़्रेम:' : 'Frame:'}
                </span>
                {CELEBRATION_FRAMES.map((frame) => {
                  const active = selectedFrame === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => setSelectedFrame(frame.id)}
                      className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-white/14 text-white'
                          : 'border-white/12 bg-white/[0.03] text-slate-300 hover:border-white/35'
                      }`}
                      style={active ? { borderColor: frame.accentHex } : undefined}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-white/40"
                        style={{ background: frame.swatch }}
                      />
                      <span>{isHi ? frame.labelHi : frame.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleShareSnapshot}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap hover:border-white/45"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{isHi ? 'शेयर' : 'Share'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSnapshot}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-[#02050c] whitespace-nowrap transition-opacity hover:opacity-95"
                  style={{ backgroundColor: lightHex }}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isHi ? 'PNG डाउनलोड करें' : 'Download PNG'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2 border-t border-white/10 pt-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-300 whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={showCaption}
                    onChange={(e) => setShowCaption(e.target.checked)}
                    className="h-3.5 w-3.5 accent-sky-400"
                  />
                  <span>{isHi ? 'उत्सव शीर्षक दिखाएँ' : 'Show Celebration Title'}</span>
                </label>
                {showCaption && (
                  <input
                    type="text"
                    value={customCaption}
                    onChange={(e) => setCustomCaption(e.target.value)}
                    maxLength={72}
                    placeholder={
                      isHi
                        ? `नव वर्ष ${year} · 3D VR होलोग्राम स्टूडियो`
                        : `Happy New Year ${year} · 3D VR Hologram Studio`
                    }
                    className="min-w-[200px] flex-1 rounded-lg border border-white/15 bg-black/35 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                )}
              </div>
              {snapshotNotice && (
                <p className="text-xs font-medium whitespace-nowrap" style={{ color: lightHex }}>
                  {snapshotNotice}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
