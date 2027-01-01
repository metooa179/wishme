import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Flame,
  Gauge,
  Glasses,
  Heart,
  ImagePlus,
  Music,
  Rotate3d,
  Scan,
  Shirt,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react';
import {
  buildDressImageFilter,
  DEFAULT_STUDIO_LIGHT,
  DRESS_PRESETS,
  getDressById,
  getFabricFinishById,
  NEON_BORDER_COLORS,
  type AuraIntensity,
  type DressCategory,
  type DressId,
  type DressShadeConfig,
  type FabricFinishId,
  type FestiveSymbolMode,
  type HoloTheme,
  type HoloThemeId,
  type NeonBorderConfig,
  type NeonBorderIntensity,
  type NeonBorderStyle,
  type StudioLightConfig,
  type TrailShape,
} from '../types';
import { useGyroTilt } from '../utils/useGyroTilt';
import { CircularSpectrum } from './CircularSpectrum';
import { HoloVortexOverlay } from './HoloVortexOverlay';
import { NeonBorderFrame } from './NeonBorderFrame';

interface HologramStageProps {
  theme: HoloTheme;
  scanlinesEnabled: boolean;
  beamEnabled: boolean;
  chromaticEnabled?: boolean;
  glitchEnabled?: boolean;
  parallaxEnabled?: boolean;
  spectrumEnabled?: boolean;
  auraIntensity: AuraIntensity;
  symbolMode: FestiveSymbolMode;
  audioReactive: boolean;
  energy: number;
  speakingEnergy?: number;
  isPlaying: boolean;
  onAuraIntensityChange: (intensity: AuraIntensity) => void;
  onSymbolModeChange: (mode: FestiveSymbolMode) => void;
  onAudioReactiveChange: (enabled: boolean) => void;
  neonBorder: NeonBorderConfig;
  onNeonBorderChange: (next: NeonBorderConfig) => void;
  sparkSpeed?: number;
  onSparkSpeedChange?: (speed: number) => void;
  dressId?: DressId;
  dressShade?: DressShadeConfig;
  fabricFinish?: FabricFinishId;
  studioLight?: StudioLightConfig;
  customPhotoUrl?: string | null;
  dressLocked?: boolean;
  removeBackground?: boolean;
  onUploadCustomPhoto?: (file: File) => void;
  onClearCustomPhoto?: () => void;
  onDressChange?: (id: DressId) => void;
  onMatchTheme?: (themeId: HoloThemeId) => void;
  onOpenDressGallery?: () => void;
  onOpenVRMode?: () => void;
  onOpenLaserStudio?: () => void;
  onStageClick: (clientX: number, clientY: number) => void;
  onTrailMove?: (clientX: number, clientY: number) => void;
  trailShape?: TrailShape;
  onTrailShapeChange?: (shape: TrailShape) => void;
  laserColor?: string;
  onLaserColorChange?: (color: string) => void;
  strobeFrequency?: number;
  onStrobeFrequencyChange?: (freq: number) => void;
  recipient?: string;
  lang: 'en' | 'hi';
}

type SymbolKind = 'star' | 'diamond' | 'heart' | 'note';

interface AuraParticle {
  angle: number;
  radiusX: number;
  radiusY: number;
  heightRatio: number; // 0 = top, 1 = pedestal base
  riseSpeed: number;
  orbitSpeed: number;
  size: number;
  alpha: number;
  secondary: boolean;
  phase: number;
}

interface FestiveSymbol {
  kind: SymbolKind;
  xRatio: number; // 0..1 across stage width
  yRatio: number; // 0..1 across stage height
  vy: number;
  swayAmp: number;
  swaySpeed: number;
  phase: number;
  size: number;
  rotation: number;
  rotSpeed: number;
  alpha: number;
  secondary: boolean;
}

const AURA_COUNTS: Record<AuraIntensity, { particles: number; symbols: number; boost: number }> = {
  subtle: { particles: 26, symbols: 7, boost: 0.72 },
  balanced: { particles: 52, symbols: 13, boost: 1.0 },
  radiant: { particles: 84, symbols: 20, boost: 1.32 },
};

function pickSymbolKind(mode: FestiveSymbolMode, idx: number): SymbolKind {
  if (mode === 'stars') return idx % 2 === 0 ? 'star' : 'diamond';
  if (mode === 'hearts') return idx % 3 === 0 ? 'diamond' : 'heart';
  if (mode === 'music') return idx % 3 === 0 ? 'star' : 'note';
  // 'all' — balanced mix echoing the artwork's glowing star & heart plus celebration notes
  const pool: SymbolKind[] = ['star', 'heart', 'diamond', 'note'];
  return pool[idx % pool.length];
}

/** Keeps floating symbols mostly framing the hologram silhouette rather than blocking the face */
function randomEdgeXRatio(): number {
  const leftSide = Math.random() < 0.5;
  return leftSide ? 0.04 + Math.random() * 0.24 : 0.72 + Math.random() * 0.24;
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, r: number) {
  const inner = r * 0.28;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : inner;
    const ang = (i * Math.PI) / 4;
    const x = Math.cos(ang) * rad;
    const y = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawDiamond(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.15);
  ctx.lineTo(r * 0.7, 0);
  ctx.lineTo(0, r * 1.15);
  ctx.lineTo(-r * 0.7, 0);
  ctx.closePath();
}

function drawGlowingHeart(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  ctx.moveTo(0, r * 0.78);
  ctx.bezierCurveTo(-r * 1.25, r * 0.08, -r * 1.15, -r * 0.98, 0, -r * 0.34);
  ctx.bezierCurveTo(r * 1.15, -r * 0.98, r * 1.25, r * 0.08, 0, r * 0.78);
  ctx.closePath();
}

function drawMusicNote(ctx: CanvasRenderingContext2D, r: number) {
  // Delicate eighth-note head + stem + curved flag
  ctx.beginPath();
  ctx.ellipse(-r * 0.2, r * 0.42, r * 0.36, r * 0.26, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(r * 0.12, r * 0.34);
  ctx.lineTo(r * 0.12, -r * 0.78);
  ctx.quadraticCurveTo(r * 0.82, -r * 0.56, r * 0.62, -r * 0.05);
  ctx.stroke();
}

export function HologramStage({
  theme,
  scanlinesEnabled,
  beamEnabled,
  chromaticEnabled = false,
  glitchEnabled = false,
  parallaxEnabled = true,
  spectrumEnabled = true,
  auraIntensity,
  symbolMode,
  audioReactive,
  energy,
  speakingEnergy = 0,
  isPlaying,
  onAuraIntensityChange,
  onSymbolModeChange,
  onAudioReactiveChange,
  neonBorder,
  onNeonBorderChange,
  sparkSpeed = 1,
  onSparkSpeedChange,
  dressId = 'sapphire',
  dressShade,
  fabricFinish = 'sequin',
  studioLight,
  customPhotoUrl,
  dressLocked = false,
  removeBackground = false,
  onUploadCustomPhoto,
  onClearCustomPhoto,
  onDressChange,
  onMatchTheme,
  onOpenDressGallery,
  onOpenVRMode,
  onOpenLaserStudio,
  onStageClick,
  onTrailMove,
  trailShape = 'sparks',
  onTrailShapeChange,
  laserColor = '#38bdf8',
  onLaserColorChange,
  strobeFrequency = 0,
  onStrobeFrequencyChange,
  recipient,
  lang,
}: HologramStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tiltFrameRef = useRef<HTMLDivElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);
  const depthGridRef = useRef<HTMLDivElement | null>(null);
  const prismBeamRef = useRef<HTMLDivElement | null>(null);
  const ringsRef = useRef<HTMLDivElement | null>(null);
  const borderLayerRef = useRef<HTMLDivElement | null>(null);
  const artworkLayerRef = useRef<HTMLDivElement | null>(null);
  const fxLayerRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const captionRef = useRef<HTMLDivElement | null>(null);
  const auraCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [showAuraControls, setShowAuraControls] = useState(false);
  const [showBorderControls, setShowBorderControls] = useState(false);
  const [showDressControls, setShowDressControls] = useState(false);
  const [deepParallax, setDeepParallax] = useState(false);
  const [dressCategory, setDressCategory] = useState<DressCategory>('all');
  const [dressScanKey, setDressScanKey] = useState(0);
  const prevDressRef = useRef<DressId>(dressId);
  const gyro = useGyroTilt({ maxGamma: 26, maxBeta: 24 });
  const gyroActiveRef = useRef(gyro.active);
  gyroActiveRef.current = gyro.active;
  const deepParallaxRef = useRef(deepParallax);
  deepParallaxRef.current = deepParallax;

  // Interactive drag-to-tilt impulse refs (works cleanly on touch & mouse without blocking scroll)
  const dragStateRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    moved: false,
    offsetX: 0,
    offsetY: 0,
    suppressClickUntil: 0,
  });

  // Interactive click-to-ripple water wave distortion state & refs
  const rawFilterId = useId();
  const rippleFilterId = `holo-water-ripple-${rawFilterId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const turbRef = useRef<SVGFETurbulenceElement | null>(null);
  const dispRef = useRef<SVGFEDisplacementMapElement | null>(null);
  const rippleRafRef = useRef<number | null>(null);
  const rippleStartRef = useRef<number>(0);
  const rippleCounterRef = useRef<number>(0);
  const rippleTimersRef = useRef<number[]>([]);
  const [rippleActive, setRippleActive] = useState(false);
  const [waterRipples, setWaterRipples] = useState<
    Array<{ id: number; xPct: number; yPct: number; color: string }>
  >([]);

  const activeDress = getDressById(dressId);
  const activeFinish = getFabricFinishById(fabricFinish);
  const activeLight = studioLight ?? DEFAULT_STUDIO_LIGHT;
  const activePortraitSrc = customPhotoUrl || activeDress.imagePath;
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const prevPhotoRef = useRef<string | null | undefined>(customPhotoUrl);
  const baseFilterCombined = [
    !customPhotoUrl && activeDress.id === 'sapphire' ? theme.imageFilter : '',
    activeFinish.cssFilter,
  ]
    .filter(Boolean)
    .join(' ');
  const effectiveImageFilter = buildDressImageFilter(
    baseFilterCombined || 'none',
    dressShade
  );
  const filteredDresses =
    dressCategory === 'all'
      ? DRESS_PRESETS
      : DRESS_PRESETS.filter((d) => d.category === dressCategory);

  const [vortexKey, setVortexKey] = useState(0);
  const prevThemeIdRef = useRef(theme.id);
  const prevFinishRef = useRef(fabricFinish);
  const prevLightHexRef = useRef(activeLight.keyHex.toLowerCase());
  const prevShadeRef = useRef(`${dressShade?.hue ?? 0}:${dressShade?.saturation ?? 100}`);
  const shadeVortexTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (prevDressRef.current !== dressId) {
      prevDressRef.current = dressId;
      setImgFailed(false);
      setDressScanKey((k) => k + 1);
      setVortexKey((k) => k + 1);
    }
  }, [dressId]);

  useEffect(() => {
    if (prevThemeIdRef.current !== theme.id) {
      prevThemeIdRef.current = theme.id;
      setVortexKey((k) => k + 1);
    }
  }, [theme.id]);

  useEffect(() => {
    if (prevFinishRef.current !== fabricFinish) {
      prevFinishRef.current = fabricFinish;
      setVortexKey((k) => k + 1);
    }
  }, [fabricFinish]);

  useEffect(() => {
    const hex = activeLight.keyHex.toLowerCase();
    if (prevLightHexRef.current !== hex) {
      prevLightHexRef.current = hex;
      setVortexKey((k) => k + 1);
    }
  }, [activeLight.keyHex]);

  useEffect(() => {
    if (prevPhotoRef.current !== customPhotoUrl) {
      prevPhotoRef.current = customPhotoUrl;
      setImgFailed(false);
      setDressScanKey((k) => k + 1);
      setVortexKey((k) => k + 1);
    }
  }, [customPhotoUrl]);

  useEffect(() => {
    const sig = `${dressShade?.hue ?? 0}:${dressShade?.saturation ?? 100}`;
    if (prevShadeRef.current === sig) return;
    prevShadeRef.current = sig;
    if (shadeVortexTimerRef.current !== null) {
      window.clearTimeout(shadeVortexTimerRef.current);
    }
    shadeVortexTimerRef.current = window.setTimeout(() => {
      setVortexKey((k) => k + 1);
      shadeVortexTimerRef.current = null;
    }, 150);
    return () => {
      if (shadeVortexTimerRef.current !== null) {
        window.clearTimeout(shadeVortexTimerRef.current);
      }
    };
  }, [dressShade?.hue, dressShade?.saturation]);

  useEffect(() => {
    const timers = rippleTimersRef.current;
    return () => {
      if (rippleRafRef.current !== null) {
        window.cancelAnimationFrame(rippleRafRef.current);
      }
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const triggerWaterRipple = useCallback(
    (clientX: number, clientY: number) => {
      const stageEl = artworkLayerRef.current ?? containerRef.current;
      if (!stageEl) return;
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const rect = stageEl.getBoundingClientRect();
      const xPct = Math.max(4, Math.min(96, ((clientX - rect.left) / Math.max(rect.width, 1)) * 100));
      const yPct = Math.max(4, Math.min(96, ((clientY - rect.top) / Math.max(rect.height, 1)) * 100));

      if (prefersReduced) return;

      // Spawn concentric visual water-wave rings at the exact click point
      rippleCounterRef.current += 1;
      const id = rippleCounterRef.current;
      const rippleColor = activeDress.id === 'sapphire' ? theme.accent : activeDress.accentHex;
      setWaterRipples((prev) => [...prev.slice(-3), { id, xPct, yPct, color: rippleColor }]);
      const tid = window.setTimeout(() => {
        setWaterRipples((prev) => prev.filter((r) => r.id !== id));
        rippleTimersRef.current = rippleTimersRef.current.filter((t) => t !== tid);
      }, 1350);
      rippleTimersRef.current.push(tid);

      // Kick off real-time SVG feTurbulence + feDisplacementMap water refraction wave
      rippleStartRef.current = performance.now();
      setRippleActive(true);

      const durationMs = 1150;
      const step = (now: number) => {
        const elapsed = now - rippleStartRef.current;
        const t = Math.min(1, elapsed / durationMs);
        const envelope = Math.pow(1 - t, 1.85);
        const wave = Math.sin(t * Math.PI * 5.2);
        const scale = (14 + 14 * Math.abs(wave)) * envelope * (0.78 + 0.22 * Math.cos(t * Math.PI * 2.1));
        const freqX = 0.015 + 0.013 * Math.sin(t * Math.PI * 3.4);
        const freqY = 0.021 + 0.014 * Math.cos(t * Math.PI * 2.8);

        if (turbRef.current) {
          turbRef.current.setAttribute(
            'baseFrequency',
            `${freqX.toFixed(4)} ${freqY.toFixed(4)}`
          );
        }
        if (dispRef.current) {
          dispRef.current.setAttribute('scale', (t >= 1 ? 0 : scale).toFixed(2));
        }

        if (t < 1) {
          rippleRafRef.current = window.requestAnimationFrame(step);
        } else {
          rippleRafRef.current = null;
          setRippleActive(false);
        }
      };

      if (rippleRafRef.current !== null) {
        window.cancelAnimationFrame(rippleRafRef.current);
      }
      rippleRafRef.current = window.requestAnimationFrame(step);
    },
    [activeDress.accentHex, activeDress.id, theme.accent]
  );

  const handleStagePreviewClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (performance.now() < dragStateRef.current.suppressClickUntil) {
        return;
      }
      triggerWaterRipple(e.clientX, e.clientY);
      onStageClick(e.clientX, e.clientY);
    },
    [onStageClick, triggerWaterRipple]
  );

  const handleCycleDress = useCallback(
    (delta: number) => {
      if (!onDressChange) return;
      const idx = DRESS_PRESETS.findIndex((d) => d.id === activeDress.id);
      const nextIdx = (idx + delta + DRESS_PRESETS.length) % DRESS_PRESETS.length;
      onDressChange(DRESS_PRESETS[nextIdx].id);
    },
    [activeDress.id, onDressChange]
  );

  const handleRandomDress = useCallback(() => {
    if (!onDressChange) return;
    const pool = DRESS_PRESETS.filter((d) => d.id !== activeDress.id);
    const chosen = pool[Math.floor(Math.random() * pool.length)] ?? DRESS_PRESETS[0];
    onDressChange(chosen.id);
  }, [activeDress.id, onDressChange]);

  const combinedEnergy = Math.min(1, Math.max(audioReactive && isPlaying ? energy : 0, speakingEnergy));

  // Refs allow the 60fps animation loops to react instantaneously without React re-renders
  const themeRef = useRef(theme);
  const energyRef = useRef(combinedEnergy);
  const playingRef = useRef(isPlaying || speakingEnergy > 0.05);
  const reactiveRef = useRef(audioReactive || speakingEnergy > 0.05);
  const intensityRef = useRef(auraIntensity);
  const symbolModeRef = useRef(symbolMode);
  const parallaxRef = useRef(parallaxEnabled);
  const sparkSpeedRef = useRef(sparkSpeed);

  themeRef.current = theme;
  energyRef.current = combinedEnergy;
  playingRef.current = isPlaying || speakingEnergy > 0.05;
  reactiveRef.current = audioReactive || speakingEnergy > 0.05;
  intensityRef.current = auraIntensity;
  symbolModeRef.current = symbolMode;
  parallaxRef.current = parallaxEnabled;
  sparkSpeedRef.current = sparkSpeed;

  const isHi = lang === 'hi';

  // Silky 60fps spring-smoothed 3D mouse & gyroscope parallax across separated Z-depth planes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let targetX = 0; // normalized -1..1
    let targetY = 0; // normalized -1..1
    let currentX = 0;
    let currentY = 0;
    let pointerActive = false;
    let rafId = 0;

    const handlePointerMove = (e: PointerEvent) => {
      if (!parallaxRef.current || prefersReduced) {
        targetX = 0;
        targetY = 0;
        return;
      }
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      targetX = Math.max(-1, Math.min(1, (e.clientX / w - 0.5) * 2));
      targetY = Math.max(-1, Math.min(1, (e.clientY / h - 0.5) * 2));
      pointerActive = true;
    };

    const resetTilt = () => {
      targetX = 0;
      targetY = 0;
      pointerActive = false;
    };

    const tick = () => {
      if (!parallaxRef.current || prefersReduced) {
        targetX = 0;
        targetY = 0;
      } else if (gyroActiveRef.current && gyro.tiltRef.current.hasReading && !pointerActive) {
        targetX = gyro.tiltRef.current.x;
        targetY = gyro.tiltRef.current.y;
      }

      // Smooth spring lerp so cursor swings & touch drags feel weighty and holographic
      const drag = dragStateRef.current;
      if (!drag.active) {
        drag.offsetX *= 0.94;
        drag.offsetY *= 0.94;
        if (Math.abs(drag.offsetX) < 0.002) drag.offsetX = 0;
        if (Math.abs(drag.offsetY) < 0.002) drag.offsetY = 0;
      }

      const depthBoost = deepParallaxRef.current ? 1.48 : 1.0;
      const desiredX = Math.max(-1.25, Math.min(1.25, targetX * depthBoost + drag.offsetX));
      const desiredY = Math.max(-1.25, Math.min(1.25, targetY * depthBoost + drag.offsetY));

      const ease = 0.095;
      currentX += (desiredX - currentX) * ease;
      currentY += (desiredY - currentY) * ease;

      const nx = Math.abs(currentX) < 0.0008 ? 0 : currentX;
      const ny = Math.abs(currentY) < 0.0008 ? 0 : currentY;

      const rotY = nx * 12.2;
      const rotX = -ny * 10.2;
      const shiftX = nx * 11;
      const shiftY = ny * 8.5;
      const mag = Math.min(1, Math.hypot(nx, ny));

      if (tiltFrameRef.current) {
        tiltFrameRef.current.style.transform = `translate3d(${shiftX.toFixed(2)}px, ${shiftY.toFixed(2)}px, 0) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
      }

      // Deepest layer moves opposite cursor direction to anchor 3D depth perception
      if (haloRef.current) {
        haloRef.current.style.transform = `translate3d(${(-nx * 30).toFixed(2)}px, ${(-ny * 26).toFixed(2)}px, -68px) scale(${(1 + mag * 0.05).toFixed(3)})`;
      }

      // Subtle optical spatial lattice matrix deep inside the vitrine
      if (depthGridRef.current) {
        depthGridRef.current.style.transform = `translate3d(${(-nx * 14).toFixed(2)}px, ${(-ny * 11).toFixed(2)}px, -24px) scale(1.04)`;
      }

      // Volumetric champagne-hued projection light cone rising from emitter base
      if (prismBeamRef.current) {
        prismBeamRef.current.style.transform = `translateX(-50%) translate3d(${(-nx * 10).toFixed(2)}px, 0, -10px) skewX(${(nx * 5.2).toFixed(2)}deg)`;
      }

      // Floor holographic projector rings float just behind the pedestal
      if (ringsRef.current) {
        ringsRef.current.style.transform = `translateX(-50%) translate3d(${(nx * 14).toFixed(2)}px, ${(ny * 8).toFixed(2)}px, -16px) rotateX(72deg)`;
      }

      // Architectural glass rim & circular spectrum frame the front bezel cleanly
      if (borderLayerRef.current) {
        borderLayerRef.current.style.transform = `translate3d(${(nx * 9).toFixed(2)}px, ${(ny * 7).toFixed(2)}px, 40px)`;
      }

      // Main holographic portrait occupies the focal center plane inside the vitrine
      if (artworkLayerRef.current) {
        artworkLayerRef.current.style.transform = `translate3d(${(nx * 8).toFixed(2)}px, ${(ny * 6).toFixed(2)}px, 30px)`;
      }

      // Optical scanlines, sweep beam, and specular reflection sit on a forward glass plane
      if (fxLayerRef.current) {
        fxLayerRef.current.style.transform = `translate3d(${(nx * 10).toFixed(2)}px, ${(ny * 7).toFixed(2)}px, 44px)`;
      }

      // Cursor-tracking holographic specular light sheen gliding over the stage
      if (sheenRef.current) {
        const sheenX = 50 + nx * 38;
        const sheenY = 50 + ny * 38;
        const sheenOpacity = parallaxRef.current && !prefersReduced ? 0.14 + mag * 0.34 : 0;
        const t = themeRef.current;
        sheenRef.current.style.opacity = sheenOpacity.toFixed(3);
        sheenRef.current.style.background = `radial-gradient(circle at ${sheenX.toFixed(1)}% ${sheenY.toFixed(1)}%, rgba(247,236,213,0.22) 0%, rgba(${t.glowRgb}, 0.14) 24%, rgba(${t.secondaryRgb}, 0.06) 44%, rgba(2,5,12,0) 68%)`;
      }

      // Floating aura particles & festive symbols drift closest to the viewer
      if (auraCanvasRef.current) {
        auraCanvasRef.current.style.transform = `translate3d(${(nx * 18).toFixed(2)}px, ${(ny * 13).toFixed(2)}px, 56px)`;
      }

      // Recipient dedication plaque glides subtly below the stage vitrine
      if (captionRef.current) {
        captionRef.current.style.transform = `translate3d(${(nx * 5).toFixed(2)}px, ${(ny * 3).toFixed(2)}px, 0)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', resetTilt);
    window.addEventListener('blur', resetTilt);

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      document.documentElement.removeEventListener('pointerleave', resetTilt);
      window.removeEventListener('blur', resetTilt);
    };
  }, [gyro.tiltRef]);

  const handleStagePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!parallaxRef.current) return;
    dragStateRef.current.active = true;
    dragStateRef.current.pointerId = e.pointerId;
    dragStateRef.current.startX = e.clientX;
    dragStateRef.current.startY = e.clientY;
    dragStateRef.current.moved = false;
  }, []);

  const handleMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      onTrailMove?.(e.clientX, e.clientY);
      const drag = dragStateRef.current;
      if (drag.active && drag.pointerId === e.pointerId) {
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        if (Math.hypot(dx, dy) > 8) {
          drag.moved = true;
        }
        const stageW = containerRef.current?.clientWidth || 360;
        drag.offsetX = Math.max(-1.05, Math.min(1.05, (dx / (stageW * 0.42)) * 1.1));
        drag.offsetY = Math.max(-0.85, Math.min(0.85, (dy / (stageW * 0.42)) * 0.9));
      }
    },
    [onTrailMove]
  );

  const handleStagePointerUpOrCancel = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (drag.active && drag.pointerId === e.pointerId) {
      if (drag.moved) {
        drag.suppressClickUntil = performance.now() + 180;
      }
      drag.active = false;
      drag.pointerId = -1;
    }
  }, []);

  // Audio-reactive holographic aura particles + floating festive symbols canvas loop
  useEffect(() => {
    const canvas = auraCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let particles: AuraParticle[] = [];
    let symbols: FestiveSymbol[] = [];
    let builtIntensity: AuraIntensity | null = null;
    let builtSymbolMode: FestiveSymbolMode | null = null;

    const rebuildEntities = (intensity: AuraIntensity, symMode: FestiveSymbolMode) => {
      const cfg = AURA_COUNTS[intensity];
      particles = Array.from({ length: cfg.particles }, (_, i) => ({
        angle: Math.random() * Math.PI * 2,
        radiusX: 0.24 + Math.random() * 0.24,
        radiusY: 0.05 + Math.random() * 0.06,
        heightRatio: Math.random(),
        riseSpeed: 0.0014 + Math.random() * 0.0028,
        orbitSpeed: (0.006 + Math.random() * 0.014) * (i % 2 === 0 ? 1 : -1),
        size: 1.1 + Math.random() * 2.4,
        alpha: 0.25 + Math.random() * 0.58,
        secondary: Math.random() > 0.62,
        phase: Math.random() * Math.PI * 2,
      }));

      symbols =
        symMode === 'none'
          ? []
          : Array.from({ length: cfg.symbols }, (_, i) => ({
              kind: pickSymbolKind(symMode, i),
              xRatio: randomEdgeXRatio(),
              yRatio: 0.08 + Math.random() * 0.84,
              vy: -(0.0007 + Math.random() * 0.0013),
              swayAmp: 0.01 + Math.random() * 0.018,
              swaySpeed: 0.012 + Math.random() * 0.018,
              phase: Math.random() * Math.PI * 2,
              size: 7 + Math.random() * 8.5,
              rotation: (Math.random() - 0.5) * 0.5,
              rotSpeed: (Math.random() - 0.5) * 0.012,
              alpha: 0.42 + Math.random() * 0.42,
              secondary: i % 3 === 1,
            }));

      builtIntensity = intensity;
      builtSymbolMode = symMode;
    };

    rebuildEntities(intensityRef.current, symbolModeRef.current);

    let rafId = 0;
    let time = 0;
    let smoothedEnergy = 0;

    const render = () => {
      const spd = Math.max(0.1, Math.min(3, sparkSpeedRef.current));
      time += spd;
      const curIntensity = intensityRef.current;
      const curSymMode = symbolModeRef.current;
      if (curIntensity !== builtIntensity || curSymMode !== builtSymbolMode) {
        rebuildEntities(curIntensity, curSymMode);
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w > 0 && h > 0) {
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const t = themeRef.current;
        const cfg = AURA_COUNTS[curIntensity];
        const rawEnergy = reactiveRef.current && playingRef.current ? energyRef.current : 0;
        // Smooth attack / gentle release so pulses feel musical rather than jittery
        smoothedEnergy += (rawEnergy - smoothedEnergy) * (rawEnergy > smoothedEnergy ? 0.35 : 0.09);

        const pulse = smoothedEnergy * cfg.boost;
        const centerX = w * 0.5;

        // 1. Subtle audio-reactive concentric pulse wave emanating from pedestal base
        const baseY = h * 0.87;
        const ringCount = curIntensity === 'radiant' ? 3 : curIntensity === 'balanced' ? 2 : 1;
        for (let r = 0; r < ringCount; r++) {
          const waveCycle = ((time * 0.008 + r / ringCount) % 1);
          const rx = w * (0.2 + waveCycle * (0.26 + pulse * 0.1));
          const ry = rx * 0.21;
          const ringAlpha = (1 - waveCycle) * (0.14 + pulse * 0.34) * cfg.boost;
          ctx.strokeStyle = `rgba(${r % 2 === 0 ? t.glowRgb : t.secondaryRgb}, ${Math.min(0.65, ringAlpha).toFixed(3)})`;
          ctx.lineWidth = 1 + pulse * 1.4;
          ctx.beginPath();
          ctx.ellipse(centerX, baseY, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 2. Orbiting & rising holographic aura particles
        for (const p of particles) {
          if (!prefersReduced) {
            p.angle += p.orbitSpeed * spd * (1 + pulse * 2.1);
            p.heightRatio -= p.riseSpeed * spd * (1 + pulse * 2.4);
            if (p.heightRatio < 0.04) {
              p.heightRatio = 0.94;
              p.angle = Math.random() * Math.PI * 2;
            }
          }

          // Taper orbit slightly inward at the top to echo the conical hologram projection beam
          const coneScale = 0.68 + Math.sin(p.heightRatio * Math.PI * 0.9) * 0.44;
          const expand = 1 + pulse * 0.26;
          const x = centerX + Math.cos(p.angle) * w * p.radiusX * coneScale * expand;
          const y = h * p.heightRatio + Math.sin(p.angle) * h * p.radiusY * 0.55;

          const depthAlpha = 0.52 + 0.48 * Math.sin(p.angle); // bright in front, softer behind
          const verticalFade = Math.sin(p.heightRatio * Math.PI);
          const twinkle = 0.72 + 0.28 * Math.sin(time * 0.06 + p.phase);
          const alpha = Math.min(
            0.95,
            p.alpha * depthAlpha * Math.max(0.25, verticalFade) * twinkle * (0.85 + pulse * 0.9)
          );
          const drawSize = p.size * (0.85 + depthAlpha * 0.35 + pulse * 0.85);
          const rgb = p.secondary ? t.secondaryRgb : t.glowRgb;

          // Soft halo
          const halo = ctx.createRadialGradient(x, y, 0, x, y, drawSize * 3.2);
          halo.addColorStop(0, `rgba(${rgb}, ${(alpha * 0.62).toFixed(3)})`);
          halo.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(x, y, drawSize * 3.2, 0, Math.PI * 2);
          ctx.fill();

          // Crisp core speck
          ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.9).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0.8, drawSize * 0.55), 0, Math.PI * 2);
          ctx.fill();
        }

        // 3. Floating audio-reactive festive symbols framing the hologram
        for (const s of symbols) {
          if (!prefersReduced) {
            s.yRatio += s.vy * spd * (1 + pulse * 2.2);
            s.phase += s.swaySpeed * spd * (1 + pulse * 1.1);
            s.rotation += s.rotSpeed * spd * (1 + pulse * 1.8);
            if (s.yRatio < 0.04) {
              s.yRatio = 0.92;
              s.xRatio = randomEdgeXRatio();
            }
          }

          const x = (s.xRatio + Math.sin(s.phase) * s.swayAmp) * w;
          const y = s.yRatio * h;
          const edgeFade = Math.min(1, Math.sin(s.yRatio * Math.PI) * 1.35);
          const scale = 1 + pulse * 0.48 + 0.08 * Math.sin(time * 0.05 + s.phase);
          const alpha = Math.min(0.96, s.alpha * edgeFade * (0.76 + pulse * 0.85));
          const rgb = s.secondary ? t.secondaryRgb : t.glowRgb;

          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(s.rotation);
          ctx.scale(scale, scale);
          ctx.shadowColor = `rgba(${rgb}, ${Math.min(1, alpha + 0.15).toFixed(3)})`;
          ctx.shadowBlur = 10 + pulse * 18;
          ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
          ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.72).toFixed(3)})`;
          ctx.lineWidth = 1.45;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          if (s.kind === 'star') {
            drawFourPointStar(ctx, s.size);
            ctx.fill();
            ctx.stroke();
          } else if (s.kind === 'diamond') {
            drawDiamond(ctx, s.size * 0.78);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(1.2, s.size * 0.16), 0, Math.PI * 2);
            ctx.fill();
          } else if (s.kind === 'heart') {
            drawGlowingHeart(ctx, s.size * 0.85);
            ctx.stroke();
          } else if (s.kind === 'note') {
            drawMusicNote(ctx, s.size * 0.92);
          }

          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const reactiveEnergy = combinedEnergy;
  const laserColorPresets = [
    { id: 'cyan', hex: '#22d3ee', labelEn: 'Cyan', labelHi: 'सियान' },
    { id: 'magenta', hex: '#f472b6', labelEn: 'Magenta', labelHi: 'मैजेंटा' },
    { id: 'gold', hex: '#fbbf24', labelEn: 'Gold', labelHi: 'गोल्ड' },
    { id: 'emerald', hex: '#34d399', labelEn: 'Emerald', labelHi: 'एमरल्ड' },
    { id: 'violet', hex: '#c084fc', labelEn: 'Violet', labelHi: 'वायलेट' },
    { id: 'theme', hex: theme.accent, labelEn: 'Theme', labelHi: 'थीम' },
  ];

  const strobeOptions = [
    { id: 0, labelEn: 'Off', labelHi: 'बंद' },
    { id: 1, labelEn: '1x Beat', labelHi: '1x बीट' },
    { id: 2, labelEn: '2x Rapid', labelHi: '2x तीव्र' },
    { id: 4, labelEn: '4x Hyper', labelHi: '4x हाइपर' },
    { id: 8, labelEn: '8x Max', labelHi: '8x मैक्स' },
  ];

  const effectiveLaserHex = laserColor || theme.accent;
  const laserRgb = (() => {
    const clean = effectiveLaserHex.replace('#', '');
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      if (!isNaN(r) && !isNaN(g) && !isNaN(b)) return `${r}, ${g}, ${b}`;
    }
    return theme.glowRgb;
  })();

  const strobeMultiplier =
    (strobeFrequency ?? 0) > 0 && (isPlaying || speakingEnergy > 0.05) && combinedEnergy > 0.02
      ? Math.sin(performance.now() * 0.016 * (strobeFrequency ?? 0) * (0.8 + combinedEnergy * 3.2)) > 0.15
        ? 1.85
        : 0.25
      : 1.0;

  const auraOpacity = Math.min(
    0.9,
    (auraIntensity === 'radiant' ? 0.52 : auraIntensity === 'subtle' ? 0.24 : 0.36) +
      reactiveEnergy * 0.55
  );

  const auraOptions: Array<{ id: AuraIntensity; labelEn: string; labelHi: string }> = [
    { id: 'subtle', labelEn: 'Subtle', labelHi: 'हल्का' },
    { id: 'balanced', labelEn: 'Balanced', labelHi: 'मध्यम' },
    { id: 'radiant', labelEn: 'Radiant', labelHi: 'तीव्र' },
  ];

  const symbolOptions: Array<{
    id: FestiveSymbolMode;
    labelEn: string;
    labelHi: string;
    icon: typeof Sparkles;
  }> = [
    { id: 'all', labelEn: 'Mix', labelHi: 'मिक्स', icon: Sparkles },
    { id: 'stars', labelEn: 'Stars', labelHi: 'सितारे', icon: Star },
    { id: 'hearts', labelEn: 'Hearts', labelHi: 'दिल', icon: Heart },
    { id: 'music', labelEn: 'Notes', labelHi: 'संगीत', icon: Music },
    { id: 'none', labelEn: 'Off', labelHi: 'बंद', icon: Flame },
  ];

  const trailOptions: Array<{
    id: TrailShape;
    labelEn: string;
    labelHi: string;
    icon: typeof Sparkles;
  }> = [
    { id: 'stars', labelEn: 'Stars', labelHi: 'सितारे', icon: Star },
    { id: 'hearts', labelEn: 'Hearts', labelHi: 'दिल', icon: Heart },
    { id: 'sparks', labelEn: 'Digital Sparks', labelHi: 'डिजिटल स्पार्क', icon: Zap },
  ];

  const borderStyleOptions: Array<{ id: NeonBorderStyle; labelEn: string; labelHi: string }> = [
    { id: 'off', labelEn: 'Off', labelHi: 'बंद' },
    { id: 'pulse', labelEn: 'Pulse', labelHi: 'पल्स' },
    { id: 'prism', labelEn: 'Prism', labelHi: 'प्रिज्म' },
    { id: 'corners', labelEn: 'Corners', labelHi: 'कॉर्नर' },
  ];

  const borderIntensityOptions: Array<{
    id: NeonBorderIntensity;
    labelEn: string;
    labelHi: string;
  }> = [
    { id: 'soft', labelEn: 'Soft', labelHi: 'हल्का' },
    { id: 'bright', labelEn: 'Bright', labelHi: 'चमकीला' },
    { id: 'ultra', labelEn: 'Ultra', labelHi: 'तीव्र' },
  ];

  const activeBorderColor =
    NEON_BORDER_COLORS.find((c) => c.id === neonBorder.color)?.primaryHex ?? theme.accent;

  return (
    <div className="relative flex w-full flex-col items-center">
      {/* Hidden SVG water-wave refraction filter applied only while a click ripple is active */}
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        className="pointer-events-none fixed h-0 w-0 overflow-hidden"
      >
        <defs>
          <filter
            id={rippleFilterId}
            x="-12%"
            y="-12%"
            width="124%"
            height="124%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              ref={turbRef}
              type="fractalNoise"
              baseFrequency="0.018 0.024"
              numOctaves="2"
              seed="7"
              result="waterNoise"
            />
            <feDisplacementMap
              ref={dispRef}
              in="SourceGraphic"
              in2="waterNoise"
              scale="0"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <div
        ref={containerRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleMove}
        onPointerUp={handleStagePointerUpOrCancel}
        onPointerCancel={handleStagePointerUpOrCancel}
        onClick={handleStagePreviewClick}
        className="relative flex w-full cursor-pointer select-none flex-col items-center justify-center touch-pan-y"
        style={{ perspective: '1250px', transformStyle: 'preserve-3d' }}
        title={
          isHi
            ? 'ड्रैग करें या वॉटर रिपल और आतिशबाज़ी के लिए क्लिक करें'
            : 'Drag for 3D angle or click for water ripple & fireworks'
        }
      >
        {/* Ambient volumetric halo behind the hologram (deep parallax plane) */}
        <div
          ref={haloRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[48%] h-[84%] w-[88%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl will-change-transform transition-opacity duration-200"
          style={{
            background: `radial-gradient(ellipse at center, rgba(${theme.glowRgb}, ${auraOpacity}) 0%, rgba(242, 228, 199, ${auraOpacity * 0.22}) 38%, rgba(${theme.secondaryRgb}, ${auraOpacity * 0.36}) 56%, rgba(2,5,12,0) 78%)`,
          }}
        />

        {/* Separate vertical float wrapper so CSS float animation never overrides 3D tilt transform */}
        <div className="relative aspect-square w-full max-w-[540px] animate-holo-float sm:max-w-[580px] lg:max-w-[620px]">
          {/* Interactive 3D parallax tilting holographic frame */}
          <div
            ref={tiltFrameRef}
            className="relative h-full w-full will-change-transform"
            style={{
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Interactive customizable neon glow border & circular frequency spectrum framing the holographic stage */}
            <div
              ref={borderLayerRef}
              className="pointer-events-none absolute inset-0 z-20 will-change-transform"
              style={{ transformStyle: 'preserve-3d' }}
            >
              <CircularSpectrum
                theme={theme}
                borderColor={neonBorder.color}
                isPlaying={isPlaying}
                speakingEnergy={speakingEnergy}
                enabled={spectrumEnabled}
                speed={sparkSpeed}
              />
              <NeonBorderFrame config={neonBorder} theme={theme} energy={reactiveEnergy} />
            </div>

            {/* Volumetric Champagne-Sapphire Prism Projection Beam rising from the emitter plinth */}
            <div
              ref={prismBeamRef}
              aria-hidden="true"
              className="pointer-events-none absolute bottom-[8%] left-1/2 h-[84%] w-[82%] -translate-x-1/2 will-change-transform transition-opacity duration-200"
              style={{
                opacity: (0.3 + reactiveEnergy * 0.42) * strobeMultiplier,
                mixBlendMode: 'screen',
                clipPath: 'polygon(30% 100%, 70% 100%, 96% 4%, 4% 4%)',
                background: `linear-gradient(to top, rgba(${laserRgb},0.38) 0%, rgba(${laserRgb},0.24) 34%, rgba(${theme.secondaryRgb},0.12) 68%, transparent 100%)`,
              }}
            />

            {/* Floor projector holographic rings & champagne glass plinth aligned with pedestal base */}
            <div
              ref={ringsRef}
              aria-hidden="true"
              className="pointer-events-none absolute bottom-[2.5%] left-1/2 h-[19%] w-[88%] -translate-x-1/2 will-change-transform"
              style={{ transform: 'translateX(-50%) rotateX(72deg)' }}
            >
              <div
                className="animate-ring-pulse absolute left-1/2 top-1/2 h-full w-full rounded-full border"
                style={{
                  borderColor: `rgba(242, 228, 199, ${0.32 + reactiveEnergy * 0.34})`,
                  boxShadow: `0 0 ${Math.round(34 + reactiveEnergy * 42)}px rgba(${theme.glowRgb}, ${0.38 + reactiveEnergy * 0.35})`,
                }}
              />
              <div
                className="absolute left-1/2 top-1/2 h-[76%] w-[76%] -translate-x-1/2 -translate-y-1/2 rounded-full border"
                style={{
                  borderColor: `rgba(${theme.glowRgb}, ${0.46 + reactiveEnergy * 0.4})`,
                  background: `radial-gradient(ellipse at center, rgba(${theme.glowRgb}, ${0.14 + reactiveEnergy * 0.16}) 0%, rgba(6,12,26,0.35) 68%, transparent 100%)`,
                }}
              />
              <div
                className="absolute left-1/2 top-1/2 h-[44%] w-[44%] -translate-x-1/2 -translate-y-1/2 rounded-full border"
                style={{
                  borderColor: 'rgba(247, 236, 213, 0.42)',
                }}
              />
            </div>

            {/* Main Hologram Artwork (focal center 3D plane inside obsidian-champagne glass vitrine) */}
            <div
              ref={artworkLayerRef}
              className="relative h-full w-full overflow-hidden rounded-[28px] will-change-transform"
              style={{
                background:
                  'radial-gradient(ellipse 78% 72% at 50% 42%, rgba(247,236,213,0.03) 0%, rgba(6,12,26,0.46) 66%, rgba(2,5,12,0.78) 100%)',
                boxShadow:
                  'inset 0 1px 0 rgba(242,228,199,0.16), inset 0 0 0 1px rgba(242,228,199,0.09), 0 32px 72px -26px rgba(0,0,0,0.92)',
              }}
            >
              {/* Deep background micro-lattice plane moving independently for multi-layer 3D parallax */}
              <div
                ref={depthGridRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-30 will-change-transform"
                style={{
                  backgroundImage:
                    'radial-gradient(rgba(242, 228, 199, 0.24) 1px, transparent 1px)',
                  backgroundSize: '26px 26px',
                  maskImage: 'radial-gradient(circle at 50% 48%, black 22%, transparent 78%)',
                  WebkitMaskImage: 'radial-gradient(circle at 50% 48%, black 22%, transparent 78%)',
                }}
              />
              {!imgFailed ? (
                <div
                  className="relative h-full w-full"
                  style={
                    rippleActive
                      ? { filter: `url(#${rippleFilterId})`, mixBlendMode: 'screen' }
                      : undefined
                  }
                >
                  {/* Chromatic aberration optical RGB split layers reacting to beat energy */}
                  {chromaticEnabled && (
                    <>
                      <img
                        src={activePortraitSrc}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="holo-image-mask pointer-events-none absolute inset-0 h-full w-full object-contain opacity-65 transition-transform duration-100"
                        style={{
                          transform: `translate3d(${-(3.5 + reactiveEnergy * 6.5).toFixed(1)}px, 0, 0)`,
                          filter: 'hue-rotate(155deg) saturate(2.2) contrast(1.15)',
                          mixBlendMode: 'screen',
                        }}
                      />
                      <img
                        src={activePortraitSrc}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="holo-image-mask pointer-events-none absolute inset-0 h-full w-full object-contain opacity-60 transition-transform duration-100"
                        style={{
                          transform: `translate3d(${(3.5 + reactiveEnergy * 6.5).toFixed(1)}px, 0, 0)`,
                          filter: 'hue-rotate(-145deg) saturate(2.4) contrast(1.15)',
                          mixBlendMode: 'screen',
                        }}
                      />
                    </>
                  )}

                  <img
                    key={customPhotoUrl ? 'custom-photo' : activeDress.id}
                    src={activePortraitSrc}
                    alt={
                      customPhotoUrl
                        ? isHi
                          ? 'आपकी अपलोड की गई होलोग्राफिक फ़ोटो'
                          : 'Your uploaded holographic photo'
                        : isHi
                          ? `होलोग्राफिक नव वर्ष 2027 — ${activeDress.labelHi}`
                          : `Holographic Happy New Year 2027 — ${activeDress.labelEn}`
                    }
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    draggable={false}
                    className={`holo-image-mask h-full w-full object-contain transition-[filter] duration-500 ${
                      dressScanKey > 0 ? 'animate-dress-reveal' : ''
                    } ${glitchEnabled ? 'animate-holo-glitch' : 'animate-holo-flicker'}`}
                    style={{
                      filter: `${effectiveImageFilter} drop-shadow(0 0 ${Math.round(18 + reactiveEnergy * 28)}px rgba(${theme.glowRgb}, ${0.42 + reactiveEnergy * 0.35}))`,
                      mixBlendMode: customPhotoUrl || removeBackground ? 'normal' : 'screen',
                    }}
                  />

                  {/* Holographic materialization scan beam on outfit change */}
                  {dressScanKey > 0 && (
                    <div
                      key={`scan-${dressScanKey}`}
                      aria-hidden="true"
                      className="holo-image-mask pointer-events-none absolute inset-0 overflow-hidden"
                    >
                      <div
                        className="animate-dress-scan absolute inset-x-0 top-0 h-28"
                        style={{
                          background: `linear-gradient(to bottom, transparent 0%, ${activeDress.accentHex}33 42%, rgba(255,255,255,0.68) 50%, ${activeDress.accentHex}44 58%, transparent 100%)`,
                          boxShadow: `0 0 28px ${activeDress.accentHex}`,
                        }}
                      />
                    </div>
                  )}

                  {/* Synced fabric finish sheen & directional studio lighting wash */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage: activeFinish.overlayStyle,
                      opacity: 0.72,
                      mixBlendMode: 'screen',
                    }}
                  />
                  {studioLight && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 transition-[background-image] duration-200"
                      style={{
                        mixBlendMode: 'screen',
                        opacity: Math.max(0.08, Math.min(0.45, activeLight.intensity / 280)),
                        backgroundImage: `radial-gradient(circle at ${Math.round(50 + Math.sin((activeLight.azimuth * Math.PI) / 180) * 40)}% ${Math.round(52 - (activeLight.elevation / 90) * 38)}%, ${activeLight.keyHex}aa 0%, transparent 56%), radial-gradient(circle at ${Math.round(50 - Math.sin((activeLight.azimuth * Math.PI) / 180) * 38)}% 72%, ${activeLight.rimHex}66 0%, transparent 52%)`,
                      }}
                    />
                  )}

                  {/* Swirling holographic particle dust vortex on dress/color/theme changes */}
                  <HoloVortexOverlay
                    triggerKey={vortexKey}
                    primaryColor={studioLight ? activeLight.keyHex : activeDress.id === 'sapphire' ? theme.accent : activeDress.accentHex}
                    secondaryColor={studioLight ? activeLight.rimHex : theme.secondary}
                    accentColor="#f0f9ff"
                  />

                  {/* Glitch horizontal slice distortion layers */}
                  {glitchEnabled && (
                    <>
                      <img
                        src={activePortraitSrc}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="holo-image-mask animate-holo-glitch-slice-a pointer-events-none absolute inset-0 h-full w-full object-contain"
                        style={{
                          filter: 'hue-rotate(150deg) saturate(2.6) brightness(1.3)',
                          mixBlendMode: 'screen',
                        }}
                      />
                      <img
                        src={activePortraitSrc}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="holo-image-mask animate-holo-glitch-slice-b pointer-events-none absolute inset-0 h-full w-full object-contain"
                        style={{
                          filter: 'hue-rotate(-135deg) saturate(2.6) brightness(1.25)',
                          mixBlendMode: 'screen',
                        }}
                      />
                    </>
                  )}
                </div>
              ) : (
                <div
                  className="flex h-full w-full flex-col items-center justify-center gap-4 text-center"
                  style={{
                    background: `radial-gradient(circle, rgba(${theme.glowRgb}, 0.2) 0%, rgba(2,5,12,0) 70%)`,
                  }}
                >
                  <Sparkles className="h-12 w-12" style={{ color: theme.accent }} />
                  <p className="font-display text-4xl font-semibold text-white">Happy New Year 2027</p>
                  <p className="max-w-xs text-sm text-sky-200/80">
                    May this New Year bring happiness, success and love in your life.
                  </p>
                </div>
              )}

              {/* Concentric expanding water-wave ripple rings & caustic flash at click origin */}
              {waterRipples.length > 0 && (
                <div
                  aria-hidden="true"
                  className="holo-image-mask pointer-events-none absolute inset-0 z-10 overflow-hidden"
                >
                  {waterRipples.map((r) => (
                    <div key={r.id}>
                      <span
                        className="animate-holo-water-flash absolute h-24 w-24 rounded-full"
                        style={{
                          left: `${r.xPct}%`,
                          top: `${r.yPct}%`,
                          background: `radial-gradient(circle, rgba(255,255,255,0.65) 0%, ${r.color}66 36%, transparent 72%)`,
                          mixBlendMode: 'screen',
                        }}
                      />
                      <span
                        className="animate-holo-water-ring absolute rounded-full border"
                        style={{
                          left: `${r.xPct}%`,
                          top: `${r.yPct}%`,
                          borderColor: `${r.color}ee`,
                          boxShadow: `0 0 18px ${r.color}99, inset 0 0 12px rgba(255,255,255,0.45)`,
                          mixBlendMode: 'screen',
                        }}
                      />
                      <span
                        className="animate-holo-water-ring absolute rounded-full border"
                        style={{
                          left: `${r.xPct}%`,
                          top: `${r.yPct}%`,
                          animationDelay: '130ms',
                          borderColor: 'rgba(255,255,255,0.82)',
                          boxShadow: `0 0 14px ${r.color}88`,
                          mixBlendMode: 'screen',
                        }}
                      />
                      <span
                        className="animate-holo-water-ring absolute rounded-full border"
                        style={{
                          left: `${r.xPct}%`,
                          top: `${r.yPct}%`,
                          animationDelay: '260ms',
                          borderColor: `${theme.secondary}cc`,
                          boxShadow: `0 0 12px ${theme.secondary}66`,
                          mixBlendMode: 'screen',
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Forward optical glass plane: scanlines, light sweep & cursor-tracking specular sheen */}
            <div
              ref={fxLayerRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-[28px] will-change-transform"
            >
              {/* Optional authentic holographic scanlines */}
              {scanlinesEnabled && !imgFailed && (
                <div className="holo-scanlines holo-image-mask absolute inset-0 opacity-60" />
              )}

              {/* Slow volumetric vertical light sweep beam */}
              {beamEnabled && !imgFailed && (
                <div className="holo-image-mask absolute inset-0 overflow-hidden">
                  <div
                    className="animate-holo-sweep absolute inset-x-0 top-0 h-28"
                    style={{
                      background: `linear-gradient(to bottom, transparent 0%, rgba(${theme.glowRgb}, 0.16) 45%, rgba(255,255,255,0.22) 50%, rgba(${theme.glowRgb}, 0.14) 55%, transparent 100%)`,
                    }}
                  />
                </div>
              )}

              {/* Dynamic holographic specular glass sheen tracking cursor tilt */}
              <div
                ref={sheenRef}
                className="holo-image-mask absolute inset-0 transition-opacity duration-200"
                style={{ opacity: 0, mixBlendMode: 'screen' }}
              />
            </div>

            {/* High-DPI Canvas overlay: Audio-reactive aura particles & floating festive symbols (nearest 3D plane) */}
            <canvas
              ref={auraCanvasRef}
              aria-hidden="true"
              className="pointer-events-none absolute -inset-[5%] h-[110%] w-[110%] will-change-transform"
            />
          </div>
        </div>
      </div>

      {/* Editorial Champagne Dedication Plaque cleanly spaced beneath the stage vitrine */}
      {recipient && recipient.trim() && (
        <div
          ref={captionRef}
          className="mt-4 flex max-w-[92%] items-center justify-center gap-3 text-center will-change-transform"
        >
          <span
            aria-hidden="true"
            className="h-px w-8 sm:w-12"
            style={{
              background: `linear-gradient(to right, transparent, ${theme.accentSoft}88)`,
            }}
          />
          <p className="font-display text-base italic tracking-wide text-[#f2e8d4] sm:text-lg">
            {isHi ? 'सप्रेम भेंट · ' : 'Dedicated to '}
            <span className="not-italic font-semibold" style={{ color: theme.accentSoft }}>
              {recipient.trim()}
            </span>
          </p>
          <span
            aria-hidden="true"
            className="h-px w-8 sm:w-12"
            style={{
              background: `linear-gradient(to left, transparent, ${theme.accentSoft}88)`,
            }}
          />
        </div>
      )}

      {/* Unified Mobile-First Obsidian-Champagne Stage Dock (All Customization Controls Visible) */}
      <div className="mt-4 flex w-full flex-col items-center gap-2.5">
        <div
          onClick={(e) => e.stopPropagation()}
          className="inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl border border-[#f2e4c7]/20 bg-[#060c1a]/90 p-1.5 backdrop-blur-xl"
          style={{
            boxShadow:
              'inset 0 1px 0 rgba(247,236,213,0.14), 0 18px 42px -16px rgba(0,0,0,0.92)',
          }}
        >
          {onUploadCustomPhoto && !dressLocked && (
            <>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onUploadCustomPhoto(file);
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  photoInputRef.current?.click();
                }}
                className={`flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                  customPhotoUrl
                    ? 'bg-white/[0.1] text-[#f7ecd5]'
                    : 'text-[#e6dac3] hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <ImagePlus className="h-3.5 w-3.5 shrink-0" style={{ color: '#f2e4c7' }} />
                <span>
                  {customPhotoUrl
                    ? isHi
                      ? 'फ़ोटो बदलें'
                      : 'Replace Photo'
                    : isHi
                      ? 'अपनी फ़ोटो'
                      : 'Upload Photo'}
                </span>
              </button>
              {customPhotoUrl && onClearCustomPhoto && (
                <button
                  type="button"
                  aria-label={isHi ? 'अपनी फ़ोटो हटाएँ' : 'Remove custom photo'}
                  title={isHi ? 'ड्रेस पोर्ट्रेट पर लौटें' : 'Reset to dress portrait'}
                  onClick={(e) => {
                    e.stopPropagation();
                    onClearCustomPhoto();
                  }}
                  className="flex min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[36px] cursor-pointer items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-rose-500/15 hover:text-rose-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <span aria-hidden="true" className="hidden sm:inline-block mx-0.5 h-4 w-px bg-[#f2e4c7]/15" />
            </>
          )}

          {onDressChange && !dressLocked && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDressControls((v) => {
                    const next = !v;
                    if (next) {
                      setShowAuraControls(false);
                      setShowBorderControls(false);
                    }
                    return next;
                  });
                }}
                aria-expanded={showDressControls}
                className={`flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                  showDressControls
                    ? 'bg-white/[0.11] text-[#f7ecd5] shadow-[inset_0_1px_0_rgba(247,236,213,0.18)]'
                    : 'text-[#e6dac3] hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <Shirt className="h-3.5 w-3.5 shrink-0" style={{ color: activeDress.accentHex }} />
                <span>{isHi ? 'ड्रेस बदलें' : 'Change Dress'}</span>
                {showDressControls ? (
                  <ChevronUp className="h-3 w-3 text-slate-400" />
                ) : (
                  <ChevronDown className="h-3 w-3 text-slate-400" />
                )}
              </button>
              <span aria-hidden="true" className="hidden sm:inline-block mx-0.5 h-4 w-px bg-[#f2e4c7]/15" />
            </>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowAuraControls((v) => {
                const next = !v;
                if (next) {
                  setShowBorderControls(false);
                  setShowDressControls(false);
                }
                return next;
              });
            }}
            aria-expanded={showAuraControls}
            className={`flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-all sm:px-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
              showAuraControls
                ? 'bg-white/[0.11] text-[#f7ecd5] shadow-[inset_0_1px_0_rgba(247,236,213,0.18)]'
                : 'text-[#e6dac3] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" style={{ color: '#f2e4c7' }} />
            <span className="sm:hidden">{isHi ? 'ऑरा' : 'Aura'}</span>
            <span className="hidden sm:inline">{isHi ? 'ऑरा व ट्रेल' : 'Aura & Trails'}</span>
            {showAuraControls ? (
              <ChevronUp className="h-3 w-3 text-slate-400" />
            ) : (
              <ChevronDown className="h-3 w-3 text-slate-400" />
            )}
          </button>

          <span aria-hidden="true" className="hidden sm:inline-block mx-0.5 h-4 w-px bg-[#f2e4c7]/15" />

          <button
            type="button"
            aria-pressed={gyro.active}
            onClick={(e) => {
              e.stopPropagation();
              void gyro.toggle(isHi);
            }}
            className={`flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-all sm:px-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
              gyro.active
                ? 'bg-white/[0.11] text-[#f7ecd5] shadow-[inset_0_1px_0_rgba(247,236,213,0.18)]'
                : 'text-[#e6dac3]/85 hover:bg-white/[0.06] hover:text-white'
            }`}
            title={isHi ? 'फ़ोन झुकाकर 3D गहराई देखें' : 'Tilt phone hands-free for 3D depth'}
          >
            <Compass
              className="h-3.5 w-3.5 shrink-0"
              style={gyro.active ? { color: '#f2e4c7' } : { color: '#94a3b8' }}
            />
            <span>{isHi ? 'गायरो' : 'Gyro'}</span>
          </button>

          <span aria-hidden="true" className="hidden sm:inline-block mx-0.5 h-4 w-px bg-[#f2e4c7]/15" />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowBorderControls((v) => {
                const next = !v;
                if (next) {
                  setShowAuraControls(false);
                  setShowDressControls(false);
                }
                return next;
              });
            }}
            aria-expanded={showBorderControls}
            className={`flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-all sm:px-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
              showBorderControls
                ? 'bg-white/[0.11] text-[#f7ecd5] shadow-[inset_0_1px_0_rgba(247,236,213,0.18)]'
                : neonBorder.style !== 'off'
                  ? 'text-[#f7ecd5] hover:bg-white/[0.06]'
                  : 'text-[#e6dac3]/85 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Scan
              className="h-3.5 w-3.5 shrink-0"
              style={
                neonBorder.style !== 'off' ? { color: activeBorderColor } : { color: '#94a3b8' }
              }
            />
            <span className="sm:hidden">{isHi ? 'फ्रेम' : 'Frame'}</span>
            <span className="hidden sm:inline">{isHi ? 'बॉर्डर फ्रेम' : 'Frame Rim'}</span>
            {showBorderControls ? (
              <ChevronUp className="h-3 w-3 text-slate-400" />
            ) : (
              <ChevronDown className="h-3 w-3 text-slate-400" />
            )}
          </button>

          {onOpenVRMode && (
            <>
              <span aria-hidden="true" className="hidden sm:inline-block mx-0.5 h-4 w-px bg-[#f2e4c7]/15" />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenVRMode();
                }}
                className="flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#f2e4c7]/35 bg-[#f2e4c7]/12 px-3 py-1.5 text-xs font-semibold text-[#f7ecd5] whitespace-nowrap transition-all hover:border-[#f2e4c7]/60 hover:bg-[#f2e4c7]/20 active:scale-[0.98] sm:px-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                style={{
                  boxShadow: `inset 0 1px 0 rgba(247,236,213,0.22), 0 0 18px -6px ${theme.accent}70`,
                }}
                title={
                  isHi
                    ? '360° VR, स्टीरियो कार्डबोर्ड व MR होलोग्राम मंच खोलें'
                    : 'Enter 360° VR, Dual-Eye Stereo VR & Mixed Reality Stage'
                }
              >
                <Glasses className="h-3.5 w-3.5 shrink-0" style={{ color: '#f7ecd5' }} />
                <span>{isHi ? 'VR मंच' : 'VR Stage'}</span>
              </button>
            </>
          )}

          {onOpenLaserStudio && (
            <>
              <span aria-hidden="true" className="hidden sm:inline-block mx-0.5 h-4 w-px bg-[#f2e4c7]/15" />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenLaserStudio();
                }}
                className="flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 whitespace-nowrap transition-all hover:border-sky-400/70 hover:bg-sky-500/25 active:scale-[0.98] sm:px-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                style={{
                  boxShadow: `inset 0 1px 0 rgba(56,189,248,0.25), 0 0 18px -6px rgba(56,189,248,0.5)`,
                }}
                title={isHi ? 'लेज़र कोरियोग्राफी स्टूडियो खोलें' : 'Open Laser Choreography Studio'}
              >
                <Zap className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span>{isHi ? 'लेज़र FX' : 'Laser FX'}</span>
              </button>
            </>
          )}
        </div>

        <p className="text-center text-[11px] tracking-[0.04em] text-[#e6dac3]/70">
          {isHi
            ? '3D एंगल के लिए स्लाइड करें · आतिशबाज़ी के लिए मंच पर टैप करें'
            : 'Drag for 3D angle · Tap stage for fireworks'}
        </p>
      </div>

      {/* Collapsible holographic wardrobe / dress changer panel */}
      {showDressControls && onDressChange && !dressLocked && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3 w-full max-w-[620px] rounded-2xl border border-white/[0.12] bg-[#060c1a]/92 px-4 py-4 text-xs backdrop-blur-xl"
          style={{
            boxShadow:
              'inset 0 1px 0 rgba(255,255,255,0.10), 0 24px 56px -18px rgba(0,0,0,0.92)',
          }}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            {/* Category filter segmented control */}
            <div
              className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#02050c]/60 p-0.5"
              role="group"
              aria-label={isHi ? 'ड्रेस श्रेणी' : 'Dress category'}
            >
              {(
                [
                  { id: 'all', en: 'All (6)', hi: 'सभी (6)' },
                  { id: 'western', en: 'Western', hi: 'वेस्टर्न' },
                  { id: 'traditional', en: 'Traditional', hi: 'पारंपरिक' },
                ] as const
              ).map((cat) => {
                const active = dressCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setDressCategory(cat.id)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-400 ${
                      active ? 'bg-white/14 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {isHi ? cat.hi : cat.en}
                  </button>
                );
              })}
            </div>

            {/* Quick wardrobe navigation controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCycleDress(-1)}
                aria-label={isHi ? 'पिछली ड्रेस' : 'Previous dress'}
                title={isHi ? 'पिछली ड्रेस' : 'Previous dress'}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/12 bg-white/[0.04] text-slate-200 transition-colors hover:border-white/30 hover:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleCycleDress(1)}
                aria-label={isHi ? 'अगली ड्रेस' : 'Next dress'}
                title={isHi ? 'अगली ड्रेस' : 'Next dress'}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/12 bg-white/[0.04] text-slate-200 transition-colors hover:border-white/30 hover:text-white"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRandomDress}
                className="flex cursor-pointer items-center gap-1 rounded-md border border-white/12 bg-white/[0.04] px-2.5 py-1 font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-white/30 hover:text-white"
              >
                <Shuffle className="h-3 w-3" style={{ color: activeDress.accentHex }} />
                <span>{isHi ? 'रैंडम' : 'Random'}</span>
              </button>
              {onMatchTheme && (
                <button
                  type="button"
                  onClick={() => onMatchTheme(activeDress.recommendedTheme)}
                  className="flex cursor-pointer items-center gap-1 rounded-md border border-white/12 bg-white/[0.04] px-2.5 py-1 font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-white/30 hover:text-white"
                >
                  <Sparkles className="h-3 w-3" style={{ color: activeDress.accentHex }} />
                  <span>{isHi ? 'ग्लो मैच' : 'Match Glow'}</span>
                </button>
              )}
              {onOpenDressGallery && (
                <button
                  type="button"
                  onClick={onOpenDressGallery}
                  className="flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 font-semibold text-white whitespace-nowrap transition-colors hover:bg-white/14"
                  style={{
                    borderColor: `${activeDress.accentHex}88`,
                    backgroundColor: 'rgba(255,255,255,0.08)',
                  }}
                >
                  <Rotate3d className="h-3 w-3" style={{ color: activeDress.accentHex }} />
                  <span>{isHi ? '3D गैलरी' : '3D Showcase'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Portrait thumbnail grid */}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {filteredDresses.map((dress) => {
              const active = activeDress.id === dress.id;
              return (
                <button
                  key={dress.id}
                  type="button"
                  onClick={() => onDressChange(dress.id)}
                  aria-pressed={active}
                  className={`group flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border p-1.5 text-center transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                    active
                      ? 'bg-white/12 text-white'
                      : 'border-white/10 bg-[#02050c]/60 text-slate-300 hover:border-white/30 hover:text-white'
                  }`}
                  style={
                    active
                      ? {
                          borderColor: `${dress.accentHex}cc`,
                          boxShadow: `0 0 18px -6px ${dress.accentHex}`,
                        }
                      : undefined
                  }
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden rounded-md bg-[#02050c]">
                    <img
                      src={dress.imagePath}
                      alt={isHi ? dress.labelHi : dress.labelEn}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      style={{ objectPosition: '36% 18%' }}
                    />
                  </div>
                  <div className="w-full min-w-0">
                    <p className="truncate text-[11px] font-medium leading-tight">
                      {isHi ? dress.labelHi : dress.labelEn}
                    </p>
                    <p className="truncate text-[10px] leading-tight text-slate-400">
                      {isHi ? dress.styleHi : dress.styleEn}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible customization bar for the interactive stage rim lighting */}
      {showBorderControls && (
        <div
          className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2.5 rounded-2xl border border-white/[0.12] bg-[#060c1a]/92 px-4 py-3.5 text-xs backdrop-blur-xl"
          style={{
            boxShadow:
              'inset 0 1px 0 rgba(255,255,255,0.10), 0 24px 56px -18px rgba(0,0,0,0.92)',
          }}
        >
          {/* Style selector */}
          <div
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#02050c]/60 p-0.5"
            role="group"
            aria-label={isHi ? 'नियॉन बॉर्डर स्टाइल' : 'Neon border style'}
          >
            {borderStyleOptions.map((opt) => {
              const active = neonBorder.style === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onNeonBorderChange({ ...neonBorder, style: opt.id });
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-400 ${
                    active ? 'bg-white/14 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {isHi ? opt.labelHi : opt.labelEn}
                </button>
              );
            })}
          </div>

          {/* Color swatches */}
          <div
            className="flex items-center gap-1.5"
            role="group"
            aria-label={isHi ? 'बॉर्डर रंग' : 'Border color'}
          >
            <span className="mr-0.5 text-slate-400">{isHi ? 'रंग:' : 'Color:'}</span>
            {NEON_BORDER_COLORS.map((swatch) => {
              const active = neonBorder.color === swatch.id;
              return (
                <button
                  key={swatch.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onNeonBorderChange({
                      ...neonBorder,
                      color: swatch.id,
                      style: neonBorder.style === 'off' ? 'pulse' : neonBorder.style,
                    });
                  }}
                  aria-label={isHi ? swatch.labelHi : swatch.labelEn}
                  title={isHi ? swatch.labelHi : swatch.labelEn}
                  className={`h-5 w-5 cursor-pointer rounded-full border-2 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                    active ? 'scale-110 border-white' : 'border-transparent opacity-75 hover:opacity-100'
                  } ${neonBorder.style === 'off' ? 'opacity-50' : ''}`}
                  style={{ background: swatch.swatchHex }}
                />
              );
            })}
          </div>

          {/* Glow intensity selector */}
          <div
            className={`flex items-center gap-1 rounded-lg border border-white/10 bg-[#02050c]/60 p-0.5 transition-opacity ${
              neonBorder.style === 'off' ? 'opacity-55' : ''
            }`}
            role="group"
            aria-label={isHi ? 'चमक तीव्रता' : 'Glow intensity'}
          >
            {borderIntensityOptions.map((opt) => {
              const active = neonBorder.intensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onNeonBorderChange({
                      ...neonBorder,
                      intensity: opt.id,
                      style: neonBorder.style === 'off' ? 'pulse' : neonBorder.style,
                    });
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-400 ${
                    active ? 'bg-white/14 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {isHi ? opt.labelHi : opt.labelEn}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible customization bar for holographic aura particles & floating festive symbols */}
      {showAuraControls && (
        <div
          className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2.5 rounded-2xl border border-white/[0.12] bg-[#060c1a]/92 px-4 py-3.5 text-xs backdrop-blur-xl"
          style={{
            boxShadow:
              'inset 0 1px 0 rgba(255,255,255,0.10), 0 24px 56px -18px rgba(0,0,0,0.92)',
          }}
        >
          {/* Aura density segmented control */}
          <div
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#02050c]/60 p-0.5"
            role="group"
            aria-label={isHi ? 'ऑरा तीव्रता' : 'Aura intensity'}
          >
            {auraOptions.map((opt) => {
              const active = auraIntensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAuraIntensityChange(opt.id);
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-400 ${
                    active ? 'bg-white/14 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {isHi ? opt.labelHi : opt.labelEn}
                </button>
              );
            })}
          </div>

          {/* Floating festive symbols selector */}
          <div
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#02050c]/60 p-0.5"
            role="group"
            aria-label={isHi ? 'उत्सव प्रतीक' : 'Floating symbols'}
          >
            {symbolOptions.map((opt) => {
              const active = symbolMode === opt.id;
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSymbolModeChange(opt.id);
                  }}
                  className={`flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-400 ${
                    active ? 'bg-white/14 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                  title={isHi ? opt.labelHi : opt.labelEn}
                >
                  <Icon
                    className="h-3 w-3 shrink-0"
                    style={active ? { color: theme.accent } : undefined}
                  />
                  <span>{isHi ? opt.labelHi : opt.labelEn}</span>
                </button>
              );
            })}
          </div>

          {/* Mouse particle trail shape selector */}
          {onTrailShapeChange && (
            <div
              className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#02050c]/60 p-0.5"
              role="group"
              aria-label={isHi ? 'माउस ट्रेल आकार' : 'Mouse particle trail shape'}
            >
              <span className="px-2 text-[11px] font-medium text-slate-400 whitespace-nowrap">
                {isHi ? 'ट्रेल:' : 'Trail:'}
              </span>
              {trailOptions.map((opt) => {
                const active = trailShape === opt.id;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={(e) => {
                      e.stopPropagation();
                      onTrailShapeChange(opt.id);
                    }}
                    className={`flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-400 ${
                      active ? 'bg-white/14 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title={isHi ? opt.labelHi : opt.labelEn}
                  >
                    <Icon
                      className="h-3 w-3 shrink-0"
                      style={active ? { color: theme.accent } : undefined}
                    />
                    <span>{isHi ? opt.labelHi : opt.labelEn}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Audio beat reactivity + Deep 3D depth toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAudioReactiveChange(!audioReactive);
            }}
            className={`flex min-h-[38px] cursor-pointer items-center gap-1.5 whitespace-nowrap font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
              audioReactive ? 'text-white' : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <Music
              className="h-3.5 w-3.5"
              style={audioReactive ? { color: theme.accent } : undefined}
            />
            <span>
              {isHi
                ? audioReactive
                  ? 'बीट सिंक चालू'
                  : 'बीट सिंक बंद'
                : audioReactive
                  ? 'Beat Sync On'
                  : 'Beat Sync Off'}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={deepParallax}
            onClick={(e) => {
              e.stopPropagation();
              setDeepParallax((d) => !d);
            }}
            className={`flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 whitespace-nowrap font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
              deepParallax
                ? 'border-[#f2e4c7]/45 bg-[#f2e4c7]/14 text-[#f7ecd5]'
                : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
            }`}
          >
            <Rotate3d
              className="h-3.5 w-3.5"
              style={deepParallax ? { color: '#f7ecd5' } : undefined}
            />
            <span>{isHi ? (deepParallax ? 'डीप 3D' : '3D गहराई') : deepParallax ? 'Deep 3D' : 'Standard 3D'}</span>
          </button>

          {/* Interactive Laser Beam Color & Audio-Reactive Strobe Frequency */}
          {onLaserColorChange && (
            <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="flex items-center gap-1 text-[11px] font-medium text-slate-300">
                  <Zap className="h-3.5 w-3.5" style={{ color: effectiveLaserHex }} />
                  <span>{isHi ? 'लेज़र रंग:' : 'Laser Color:'}</span>
                </span>
                {laserColorPresets.map((swatch) => {
                  const active = effectiveLaserHex.toLowerCase() === (swatch.hex || theme.accent).toLowerCase();
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onLaserColorChange(swatch.hex || theme.accent);
                      }}
                      aria-label={isHi ? swatch.labelHi : swatch.labelEn}
                      title={isHi ? swatch.labelHi : swatch.labelEn}
                      className={`flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border-2 transition-transform hover:scale-110 ${
                        active ? 'scale-110 border-white shadow-md' : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: swatch.hex || theme.accent }}
                    />
                  );
                })}
                <label className="flex cursor-pointer items-center gap-1 rounded-md border border-white/14 bg-black/40 px-2 py-0.5 text-[11px] text-slate-200 hover:border-white/30">
                  <input
                    type="color"
                    value={/^#[0-9a-f]{6}$/i.test(effectiveLaserHex) ? effectiveLaserHex : '#38bdf8'}
                    onChange={(e) => {
                      e.stopPropagation();
                      onLaserColorChange(e.target.value);
                    }}
                    className="h-3.5 w-3.5 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <span>{isHi ? 'कस्टम' : 'Custom'}</span>
                </label>
              </div>

              {onStrobeFrequencyChange && (
                <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#02050c]/60 p-0.5">
                  <span className="px-1.5 text-[11px] text-slate-400">{isHi ? 'स्ट्रोब:' : 'Strobe:'}</span>
                  {strobeOptions.map((opt) => {
                    const active = strobeFrequency === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onStrobeFrequencyChange(opt.id);
                        }}
                        className={`cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          active ? 'bg-white/14 text-white' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {isHi ? opt.labelHi : opt.labelEn}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Compact fireworks & floating sparks speed slider */}
          {onSparkSpeedChange && (
            <div
              className="flex items-center gap-2 border-t border-white/10 pt-2 sm:border-l sm:border-t-0 sm:pl-3.5 sm:pt-0"
              onClick={(e) => e.stopPropagation()}
            >
              <Gauge className="h-3.5 w-3.5 shrink-0" style={{ color: theme.accent }} />
              <span className="whitespace-nowrap text-slate-400">
                {isHi ? 'गति:' : 'Speed:'}
              </span>
              <input
                type="range"
                min={0.25}
                max={2.5}
                step={0.05}
                value={sparkSpeed}
                onChange={(e) => onSparkSpeedChange(Number(e.target.value))}
                aria-label={isHi ? 'आतिशबाज़ी और स्पार्क्स गति' : 'Fireworks and sparks speed'}
                className="holo-range w-24 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => onSparkSpeedChange(1)}
                title={isHi ? 'सामान्य गति (1.0x) पर रीसेट करें' : 'Reset to normal speed (1.0x)'}
                className="min-w-[34px] cursor-pointer text-right font-mono text-[11px] tabular-nums text-white transition-colors hover:text-sky-300"
              >
                {sparkSpeed.toFixed(1)}×
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
