import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  Lock,
  Maximize2,
  Palette,
  Pause,
  Play,
  Rotate3d,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  buildDressImageFilter,
  clampDressShade,
  DEFAULT_DRESS_SHADE,
  DRESS_PRESETS,
  type DressCategory,
  type DressId,
  type DressPreset,
  type DressShadeConfig,
  type HoloTheme,
  type HoloThemeId,
  type Language,
} from '../types';
import type { CustomDressItem } from '../utils/customDressStore';

type GalleryDressPreset = Omit<DressPreset, 'id'> & {
  id: string;
  isCustom?: boolean;
  customItem?: CustomDressItem;
};

interface DressShowcaseModalProps {
  currentDressId: DressId;
  currentDressShade?: DressShadeConfig;
  customDresses?: CustomDressItem[];
  theme: HoloTheme;
  lang: Language;
  dressLocked?: boolean;
  onApplyDress: (id: DressId, matchTheme?: HoloThemeId, shade?: DressShadeConfig) => void;
  onApplyCustomDress?: (item: CustomDressItem, shade?: DressShadeConfig) => void;
  onClose: () => void;
}

const _vec3 = new THREE.Vector3();
const _hitMouse = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _baseColor = new THREE.Color();
const _shiftedColor = new THREE.Color();
const _hslScratch = { h: 0, s: 0, l: 0 };

const HOLO_DRESS_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HOLO_DRESS_FRAGMENT_SHADER = `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uHueRad;
  uniform float uSaturation;
  varying vec2 vUv;

  vec3 applyHueRotate(vec3 col, float angleRad) {
    float cosA = cos(angleRad);
    float sinA = sin(angleRad);
    vec3 k = vec3(0.57735027);
    return col * cosA + cross(k, col) * sinA + k * dot(k, col) * (1.0 - cosA);
  }

  vec3 applySaturation(vec3 col, float sat) {
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    return mix(vec3(luma), col, sat);
  }

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    vec3 col = tex.rgb;
    if (abs(uHueRad) > 0.0005) {
      col = applyHueRotate(col, uHueRad);
    }
    col = applySaturation(col, uSaturation);
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), tex.a * uOpacity);
  }
`;

function computeShiftedHex(hex: string, hueDeg: number, satPct: number): string {
  if (hueDeg === 0 && satPct === 100) return hex;
  _baseColor.set(hex).getHSL(_hslScratch);
  const h = (_hslScratch.h + hueDeg / 360 + 10) % 1;
  const s = Math.max(0, Math.min(1, _hslScratch.s * (satPct / 100)));
  _shiftedColor.setHSL(h, s, Math.max(0.28, _hslScratch.l));
  return `#${_shiftedColor.getHexString()}`;
}

function applyShiftedColor(target: THREE.Color, baseHex: string, hueDeg: number, satPct: number): void {
  if (hueDeg === 0 && satPct === 100) {
    target.set(baseHex);
    return;
  }
  _baseColor.set(baseHex).getHSL(_hslScratch);
  const h = (_hslScratch.h + hueDeg / 360 + 10) % 1;
  const s = Math.max(0, Math.min(1, _hslScratch.s * (satPct / 100)));
  target.setHSL(h, s, _hslScratch.l);
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createSoftGlowSprite(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorGlowTexture(accentHex: string): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const grad = ctx.createRadialGradient(cx, cx, 12, cx, cx, cx);
    grad.addColorStop(0, `${accentHex}38`);
    grad.addColorStop(0.45, 'rgba(14, 165, 233, 0.14)');
    grad.addColorStop(0.76, 'rgba(2, 5, 12, 0.05)');
    grad.addColorStop(1, 'rgba(2, 5, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
    ctx.lineWidth = 2;
    for (const r of [118, 178, 224]) {
      ctx.beginPath();
      ctx.arc(cx, cx, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNameplateTexture(preset: DressPreset, isHi: boolean): THREE.CanvasTexture {
  const w = 512;
  const h = 112;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);

    // Subtle crisp dark translucent glass plaque
    ctx.fillStyle = 'rgba(4, 10, 22, 0.86)';
    ctx.strokeStyle = `${preset.accentHex}cc`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(14, 10, w - 28, h - 20, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 32px "Outfit", "Noto Sans Devanagari", sans-serif';
    ctx.fillText(isHi ? preset.labelHi : preset.labelEn, w / 2, h / 2 - 13, w - 60);

    ctx.fillStyle = preset.accentHex;
    ctx.font = '500 20px "Outfit", "Noto Sans Devanagari", sans-serif';
    ctx.fillText(isHi ? preset.styleHi : preset.styleEn, w / 2, h / 2 + 20, w - 60);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function shortestAngleDiff(current: number, target: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

interface SparkleBurst {
  id: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  size: number;
  color: string;
}

const TWINKLE_ANCHORS = [
  { top: '-5px', left: '12%', size: 11, delay: '0ms' },
  { top: '-6px', right: '14%', size: 13, delay: '220ms' },
  { bottom: '-4px', left: '24%', size: 9, delay: '420ms' },
  { bottom: '-5px', right: '8%', size: 11, delay: '640ms' },
] as const;

function FourPointSparkle({ size, color }: { size: number; color: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="block"
    >
      <path
        d="M12 1L14.6 9.4L23 12L14.6 14.6L12 23L9.4 14.6L1 12L9.4 9.4L12 1Z"
        fill={color}
      />
      <path
        d="M12 5.5L13.3 10.7L18.5 12L13.3 13.3L12 18.5L10.7 13.3L5.5 12L10.7 10.7L12 5.5Z"
        fill="#ffffff"
        fillOpacity="0.92"
      />
    </svg>
  );
}

interface DressGalleryCardProps {
  preset: DressPreset;
  active: boolean;
  dimmed: boolean;
  isHi: boolean;
  accentHex: string;
  imageFilter: string;
  onSelect: () => void;
}

function DressGalleryCard({
  preset,
  active,
  dimmed,
  isHi,
  accentHex,
  imageFilter,
  onSelect,
}: DressGalleryCardProps) {
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const burstCounterRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const [bursts, setBursts] = useState<SparkleBurst[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const emitSparkles = (clientX: number, clientY: number, count = 6) => {
    const el = cardRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(6, Math.min(rect.width - 6, clientX - rect.left));
    const y = Math.max(6, Math.min(rect.height - 6, clientY - rect.top));
    const palette = [accentHex, '#ffffff', preset.accentHex, '#e0f2fe'];
    const batch: SparkleBurst[] = [];
    for (let i = 0; i < count; i++) {
      burstCounterRef.current += 1;
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
      const dist = 16 + Math.random() * 20;
      batch.push({
        id: burstCounterRef.current,
        x,
        y,
        tx: Math.cos(angle) * dist,
        ty: Math.sin(angle) * dist - 4,
        size: 8 + Math.random() * 6,
        color: palette[i % palette.length],
      });
    }
    const batchIds = new Set(batch.map((b) => b.id));
    setBursts((prev) => [...prev.slice(-12), ...batch]);
    const tid = window.setTimeout(() => {
      setBursts((prev) => prev.filter((item) => !batchIds.has(item.id)));
      timersRef.current = timersRef.current.filter((t) => t !== tid);
    }, 650);
    timersRef.current.push(tid);
  };

  const handlePointerEnter = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const el = cardRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      el.style.setProperty('--my', `${e.clientY - rect.top}px`);
    }
    emitSparkles(e.clientX, e.clientY, 5);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.clientX === 0 && e.clientY === 0 && cardRef.current) {
      const rect = cardRef.current.getBoundingClientRect();
      emitSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2, 7);
    } else {
      emitSparkles(e.clientX, e.clientY, 7);
    }
    onSelect();
  };

  const cardStyle = {
    '--card-accent': accentHex,
    borderColor: active ? `${accentHex}d9` : undefined,
  } as CSSProperties;

  return (
    <button
      ref={cardRef}
      type="button"
      onClick={handleClick}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      aria-pressed={active}
      style={cardStyle}
      className={`dress-gallery-card group flex cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-left text-[11px] font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
        active
          ? 'bg-white/15 text-white'
          : dimmed
            ? 'border-white/8 bg-black/35 text-slate-500 hover:border-white/25 hover:text-slate-200'
            : 'border-white/14 bg-[#091224]/92 text-slate-200 hover:border-white/40 hover:bg-[#101e38] hover:text-white'
      }`}
    >
      {/* Clipped interior glow + diagonal sheen */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
      >
        <span className="dress-card-glow absolute inset-0" />
        <span className="dress-card-sheen absolute inset-y-0 left-0 w-1/2" />
      </span>

      {/* Staggered twinkling corner sparkles on hover */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0">
        {TWINKLE_ANCHORS.map((anchor, idx) => (
          <span
            key={idx}
            className="dress-card-twinkle absolute"
            style={
              {
                top: 'top' in anchor ? anchor.top : undefined,
                bottom: 'bottom' in anchor ? anchor.bottom : undefined,
                left: 'left' in anchor ? anchor.left : undefined,
                right: 'right' in anchor ? anchor.right : undefined,
                '--sparkle-delay': anchor.delay,
              } as CSSProperties
            }
          >
            <FourPointSparkle size={anchor.size} color={idx % 2 === 0 ? accentHex : '#ffffff'} />
          </span>
        ))}
      </span>

      {/* Dynamic pointer-enter / click burst sparkles */}
      {bursts.length > 0 && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-visible">
          {bursts.map((b) => (
            <span
              key={b.id}
              className="dress-sparkle-particle absolute"
              style={
                {
                  left: `${b.x}px`,
                  top: `${b.y}px`,
                  '--tx': `${b.tx.toFixed(1)}px`,
                  '--ty': `${b.ty.toFixed(1)}px`,
                } as CSSProperties
              }
            >
              <FourPointSparkle size={b.size} color={b.color} />
            </span>
          ))}
        </span>
      )}

      {/* Compact outfit thumbnail */}
      <span
        className="relative z-[1] h-7 w-7 shrink-0 overflow-hidden rounded-lg border bg-[#02050c] transition-transform duration-200 group-hover:scale-105"
        style={{ borderColor: active ? accentHex : 'rgba(255,255,255,0.22)' }}
      >
        <img
          src={preset.imagePath}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover object-top"
          style={active && imageFilter !== 'none' ? { filter: imageFilter } : undefined}
        />
      </span>

      <span className="relative z-[1] flex items-center gap-1.5 pr-1">
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full border border-white/40"
          style={{ background: active ? accentHex : preset.swatch }}
        />
        <span>{isHi ? preset.labelHi : preset.labelEn}</span>
      </span>
    </button>
  );
}

export function DressShowcaseModal({
  currentDressId,
  currentDressShade,
  customDresses = [],
  theme,
  lang,
  dressLocked = false,
  onApplyDress,
  onApplyCustomDress,
  onClose,
}: DressShowcaseModalProps) {
  const isHi = lang === 'hi';
  const mountRef = useRef<HTMLDivElement | null>(null);

  const allPresets: GalleryDressPreset[] = [
    ...customDresses.map((cd) => ({
      id: cd.id,
      imagePath: cd.imageDataUrl,
      labelEn: cd.labelEn,
      labelHi: cd.labelHi,
      styleEn: cd.styleEn,
      styleHi: cd.styleHi,
      category: cd.category,
      accentHex: cd.accentHex,
      swatch: `linear-gradient(135deg, ${cd.accentHex}, #0f172a)`,
      recommendedTheme: 'sapphire' as HoloThemeId,
      isCustom: true,
      customItem: cd,
    })),
    ...DRESS_PRESETS,
  ];
  const presetListKey = allPresets.map((p) => p.id).join('|');
  const allPresetsRef = useRef<GalleryDressPreset[]>(allPresets);
  allPresetsRef.current = allPresets;

  const initialIdx = Math.max(
    0,
    allPresets.findIndex((d) => d.id === currentDressId)
  );
  const initialShade = clampDressShade(currentDressShade);
  const [selectedIndex, setSelectedIndex] = useState(initialIdx);
  const [category, setCategory] = useState<DressCategory>('all');
  const [autoRotate, setAutoRotate] = useState(true);
  const [closeup, setCloseup] = useState(false);
  const [matchGlowOnApply, setMatchGlowOnApply] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [hueShift, setHueShift] = useState(initialShade.hue);
  const [saturation, setSaturation] = useState(initialShade.saturation);
  const [webglError, setWebglError] = useState<string | null>(null);

  const selectedIndexRef = useRef(selectedIndex);
  const categoryRef = useRef(category);
  const autoRotateRef = useRef(autoRotate);
  const closeupRef = useRef(closeup);
  const hueShiftRef = useRef(hueShift);
  const saturationRef = useRef(saturation);
  const userDraggingRef = useRef(false);
  const hoveredPodIndexRef = useRef(-1);
  const carouselAngleRef = useRef(0);
  const camTransitionRef = useRef(false);
  const onSelectFrom3DRef = useRef<(idx: number) => void>(() => undefined);

  const initialIdxRef = useRef(initialIdx);
  const isHiRef = useRef(isHi);
  const themeAccentRef = useRef(theme.accent);
  const themeAccentSoftRef = useRef(theme.accentSoft);
  selectedIndexRef.current = selectedIndex;
  categoryRef.current = category;
  autoRotateRef.current = autoRotate;
  closeupRef.current = closeup;
  hueShiftRef.current = hueShift;
  saturationRef.current = saturation;
  isHiRef.current = isHi;
  onSelectFrom3DRef.current = (idx: number) => {
    setSelectedIndex(idx);
    setAutoRotate(false);
  };

  const selectedDress = allPresets[selectedIndex] ?? allPresets[0];
  const isShadeModified = hueShift !== 0 || saturation !== 100;
  const activePreviewAccent = computeShiftedHex(selectedDress.accentHex, hueShift, saturation);
  const isAlreadyApplied =
    !selectedDress.isCustom &&
    selectedDress.id === currentDressId &&
    hueShift === initialShade.hue &&
    saturation === initialShade.saturation;

  const matchingIndices =
    category === 'all'
      ? allPresets.map((_, i) => i)
      : allPresets.map((d, i) => (d.category === category ? i : -1)).filter((i) => i >= 0);

  const stepSelection = (delta: number) => {
    setAutoRotate(false);
    const pool = matchingIndices.length > 0 ? matchingIndices : allPresets.map((_, i) => i);
    const curPos = pool.indexOf(selectedIndex);
    const nextPos = curPos === -1 ? 0 : (curPos + delta + pool.length) % pool.length;
    setSelectedIndex(pool[nextPos]);
  };

  // Switch focus automatically if current dress falls outside the chosen category filter
  const handleSelectCategory = (nextCat: DressCategory) => {
    setCategory(nextCat);
    if (nextCat === 'all') return;
    if (allPresets[selectedIndex]?.category !== nextCat) {
      const firstMatch = allPresets.findIndex((d) => d.category === nextCat);
      if (firstMatch >= 0) {
        setSelectedIndex(firstMatch);
        setAutoRotate(false);
      }
    }
  };

  // Keyboard shortcuts: Esc close, ArrowLeft/Right browse outfits, Space toggle rotate, H toggle dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepSelection(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepSelection(1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoRotate((v) => !v);
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Trigger camera transition glide whenever closeup mode toggles
  useEffect(() => {
    camTransitionRef.current = true;
  }, [closeup]);

  // Lock body scroll while the full-screen 3D modal gallery is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Initialize Three.js 3D Rotating Holographic Wardrobe Carousel once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(
        isHiRef.current
          ? 'इस ब्राउज़र में 3D WebGL उपलब्ध नहीं है।'
          : '3D WebGL preview is unavailable in this browser.'
      );
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x020612, 1);

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#020612');
    scene.fog = new THREE.FogExp2('#020612', 0.048);

    // Procedural Studio Environment Map for crisp metallic podium reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const galleryPresets = allPresetsRef.current;
    const radius = Math.max(4.65, (galleryPresets.length * 2.95) / (Math.PI * 2));
    const wideCamZ = radius + 5.95;
    const closeCamZ = radius + 3.25;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(0, 2.55, wideCamZ);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = Math.max(4.6, radius + 0.4);
    controls.maxDistance = radius + 9.85;
    controls.minPolarAngle = 0.72;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(0, 1.85, 0);
    controls.update();

    const onControlsStart = () => {
      userDraggingRef.current = true;
      camTransitionRef.current = false;
    };
    const onControlsEnd = () => {
      userDraggingRef.current = false;
    };
    controls.addEventListener('start', onControlsStart);
    controls.addEventListener('end', onControlsEnd);

    // Warm / Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#bfe2ff', '#1e1b4b', 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff2dc', 2.0);
    keyLight.position.set(6, 11, 8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(themeAccentRef.current, 1.45);
    rimLight.position.set(-7, 6, -6);
    scene.add(rimLight);

    // Disposables registry
    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Main dark reflective gallery floor + radial holographic floor glow decal
    const floorGeo = track(new THREE.CircleGeometry(16, 64));
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        color: '#050b18',
        roughness: 0.28,
        metalness: 0.72,
      })
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const floorGlowTex = track(createFloorGlowTexture(themeAccentRef.current));
    const floorGlowGeo = track(new THREE.PlaneGeometry(18, 18));
    const floorGlowMat = track(
      new THREE.MeshBasicMaterial({
        map: floorGlowTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const floorGlow = new THREE.Mesh(floorGlowGeo, floorGlowMat);
    floorGlow.rotation.x = -Math.PI / 2;
    floorGlow.position.y = 0.02;
    scene.add(floorGlow);

    // Grand central architectural runway halo ring
    const runwayRingGeo = track(new THREE.RingGeometry(4.3, 4.95, 72));
    const runwayRingMat = track(
      new THREE.MeshBasicMaterial({
        color: themeAccentRef.current,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const runwayRing = new THREE.Mesh(runwayRingGeo, runwayRingMat);
    runwayRing.rotation.x = -Math.PI / 2;
    runwayRing.position.y = 0.03;
    scene.add(runwayRing);

    // Central luminous spire core anchoring the carousel visually
    const coreGroup = new THREE.Group();
    const coreBaseGeo = track(new THREE.CylinderGeometry(1.05, 1.38, 0.22, 48));
    const metalDark = track(
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.34,
        metalness: 0.88,
      })
    );
    const metalChrome = track(
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.14,
        metalness: 0.96,
      })
    );
    const coreBase = new THREE.Mesh(coreBaseGeo, metalDark);
    coreBase.position.y = 0.11;
    coreGroup.add(coreBase);

    const coreRingGeo = track(new THREE.TorusGeometry(1.16, 0.028, 12, 64));
    const coreRingMat = track(
      new THREE.MeshBasicMaterial({
        color: themeAccentRef.current,
        transparent: true,
        opacity: 0.62,
      })
    );
    const coreRing = new THREE.Mesh(coreRingGeo, coreRingMat);
    coreRing.rotation.x = Math.PI / 2;
    coreRing.position.y = 0.22;
    coreGroup.add(coreRing);

    const coreOrbGeo = track(new THREE.OctahedronGeometry(0.32, 1));
    const coreOrbMat = track(
      new THREE.MeshStandardMaterial({
        color: themeAccentSoftRef.current,
        emissive: themeAccentRef.current,
        emissiveIntensity: 0.75,
        roughness: 0.15,
        metalness: 0.8,
        wireframe: true,
      })
    );
    const coreOrb = new THREE.Mesh(coreOrbGeo, coreOrbMat);
    coreOrb.position.y = 1.55;
    coreGroup.add(coreOrb);
    scene.add(coreGroup);

    // Circular carousel group holding all composite dress showcase pods
    const carouselGroup = new THREE.Group();
    const stepAngle = (Math.PI * 2) / galleryPresets.length;
    carouselAngleRef.current = -initialIdxRef.current * stepAngle;
    carouselGroup.rotation.y = carouselAngleRef.current;
    scene.add(carouselGroup);

    const texLoader = new THREE.TextureLoader();
    texLoader.setCrossOrigin('anonymous');

    // Shared pod geometries for efficiency & low memory footprint
    const podBaseGeo = track(new THREE.CylinderGeometry(0.95, 1.18, 0.18, 40));
    const podCollarGeo = track(new THREE.CylinderGeometry(0.84, 0.94, 0.1, 40));
    const podLensGeo = track(new THREE.CircleGeometry(0.76, 40));
    const podTrimGeo = track(new THREE.TorusGeometry(0.94, 0.024, 12, 48));
    const beamConeGeo = track(new THREE.ConeGeometry(1.18, 2.8, 36, 1, true));
    const holoPlaneGeo = track(new THREE.PlaneGeometry(2.55, 2.55));
    const frameBackGeo = track(new THREE.PlaneGeometry(2.68, 2.68));
    const nameplateGeo = track(new THREE.PlaneGeometry(1.75, 0.38));

    interface PodEntry {
      group: THREE.Group;
      portraitGroup: THREE.Group;
      holoMat: THREE.ShaderMaterial;
      frameMat: THREE.MeshBasicMaterial;
      beamMat: THREE.MeshBasicMaterial;
      emitterMat: THREE.MeshBasicMaterial;
      trimMat: THREE.MeshBasicMaterial;
      nameMat: THREE.MeshBasicMaterial;
      proxyMesh: THREE.Mesh;
      baseAngle: number;
      preset: GalleryDressPreset;
    }

    const pods: PodEntry[] = [];
    const clickableMeshes: THREE.Object3D[] = [];

    galleryPresets.forEach((preset, i) => {
      const baseAngle = i * stepAngle;
      const podGroup = new THREE.Group();
      podGroup.position.set(Math.sin(baseAngle) * radius, 0, Math.cos(baseAngle) * radius);
      podGroup.rotation.y = baseAngle;

      // 1. Dark metallic lower plinth
      const baseMesh = new THREE.Mesh(podBaseGeo, metalDark);
      baseMesh.position.y = 0.09;
      baseMesh.receiveShadow = !isSoftwareGl;
      baseMesh.castShadow = !isSoftwareGl;
      podGroup.add(baseMesh);

      // 2. Brushed chrome upper collar
      const collarMesh = new THREE.Mesh(podCollarGeo, metalChrome);
      collarMesh.position.y = 0.22;
      podGroup.add(collarMesh);

      // 3. Glowing emitter ring lens on podium top
      const emitterMat = track(
        new THREE.MeshBasicMaterial({
          color: preset.accentHex,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
        })
      );
      const lensMesh = new THREE.Mesh(podLensGeo, emitterMat);
      lensMesh.rotation.x = -Math.PI / 2;
      lensMesh.position.y = 0.275;
      podGroup.add(lensMesh);

      // 4. Colored glowing rim torus
      const trimMat = track(
        new THREE.MeshBasicMaterial({
          color: preset.accentHex,
          transparent: true,
          opacity: 0.8,
        })
      );
      const trimMesh = new THREE.Mesh(podTrimGeo, trimMat);
      trimMesh.rotation.x = Math.PI / 2;
      trimMesh.position.y = 0.19;
      podGroup.add(trimMesh);

      // 5. Inverted soft holographic projection beam cone
      const beamMat = track(
        new THREE.MeshBasicMaterial({
          color: preset.accentHex,
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const beamCone = new THREE.Mesh(beamConeGeo, beamMat);
      beamCone.rotation.x = Math.PI;
      beamCone.position.y = 1.65;
      podGroup.add(beamCone);

      // 6. Floating portrait assembly with double-sided hologram + edge glow frame + overhead badge
      const portraitGroup = new THREE.Group();
      portraitGroup.position.y = 1.68;

      const dressTex = track(texLoader.load(preset.imagePath));
      // Keep raw sRGB values so GLSL hue-rotate & saturate match CSS Stage/PNG filters exactly
      dressTex.colorSpace = THREE.NoColorSpace;
      dressTex.anisotropy = maxAniso;

      const holoMat = track(
        new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: dressTex },
            uOpacity: { value: 0.96 },
            uHueRad: { value: 0 },
            uSaturation: { value: 1 },
          },
          vertexShader: HOLO_DRESS_VERTEX_SHADER,
          fragmentShader: HOLO_DRESS_FRAGMENT_SHADER,
          transparent: true,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const holoMesh = new THREE.Mesh(holoPlaneGeo, holoMat);
      holoMesh.renderOrder = 2;
      portraitGroup.add(holoMesh);

      // Subtle glowing backing edge plate (gives solid depth when viewing from side angles)
      const frameMat = track(
        new THREE.MeshBasicMaterial({
          color: preset.accentHex,
          transparent: true,
          opacity: 0.08,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      const framePlate = new THREE.Mesh(frameBackGeo, frameMat);
      framePlate.position.z = -0.025;
      portraitGroup.add(framePlate);

      // Overhead crisp nameplate placard
      const nameTex = track(createNameplateTexture(preset as DressPreset, isHiRef.current));
      nameTex.anisotropy = maxAniso;
      const nameMat = track(
        new THREE.MeshBasicMaterial({
          map: nameTex,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const namePlate = new THREE.Mesh(nameplateGeo, nameMat);
      namePlate.position.set(0, 1.56, 0.06);
      namePlate.renderOrder = 3;
      portraitGroup.add(namePlate);

      podGroup.add(portraitGroup);

      // Invisible simplified raycasting proxy box for fast, reliable click picking
      const proxyGeo = track(new THREE.BoxGeometry(2.5, 3.4, 0.6));
      const proxyMat = track(new THREE.MeshBasicMaterial({ visible: false }));
      const proxyMesh = new THREE.Mesh(proxyGeo, proxyMat);
      proxyMesh.position.y = 1.75;
      proxyMesh.userData.podIndex = i;
      podGroup.add(proxyMesh);
      clickableMeshes.push(proxyMesh);

      carouselGroup.add(podGroup);
      pods.push({
        group: podGroup,
        portraitGroup,
        holoMat,
        frameMat,
        beamMat,
        emitterMat,
        trimMat,
        nameMat,
        proxyMesh,
        baseAngle,
        preset,
      });
    });

    // Ambient floating stardust orbiting the showcase gallery (Instanced-style single Points draw call)
    const dustCount = 260;
    const dustPos = new Float32Array(dustCount * 3);
    const dustColors = new Float32Array(dustCount * 3);
    const tmpColor = new THREE.Color();
    for (let i = 0; i < dustCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.6 + Math.random() * 8.2;
      dustPos[i * 3] = Math.cos(a) * r;
      dustPos[i * 3 + 1] = 0.2 + Math.random() * 5.2;
      dustPos[i * 3 + 2] = Math.sin(a) * r;
      const pHex = galleryPresets[i % galleryPresets.length].accentHex;
      tmpColor.set(pHex).lerp(new THREE.Color('#ffffff'), 0.45);
      dustColors[i * 3] = tmpColor.r;
      dustColors[i * 3 + 1] = tmpColor.g;
      dustColors[i * 3 + 2] = tmpColor.b;
    }
    const dustGeo = track(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustColors, 3));
    const glowSpriteTex = track(createSoftGlowSprite());
    const dustMat = track(
      new THREE.PointsMaterial({
        size: 0.14,
        map: glowSpriteTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Pre-warm shaders on real GPU devices
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycast click handler distinguishing quick click from orbit drag
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return; // Ignore orbit drags
      const rect = renderer.domElement.getBoundingClientRect();
      _hitMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _hitMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_hitMouse, camera);
      const hits = _raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData.podIndex;
        if (typeof idx === 'number') {
          onSelectFrom3DRef.current(idx);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Subtle hover cursor pointer feedback (throttled for smooth performance)
    let lastHoverCheck = 0;
    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 60 || userDraggingRef.current) return;
      lastHoverCheck = now;
      const rect = renderer.domElement.getBoundingClientRect();
      _hitMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _hitMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_hitMouse, camera);
      const hits = _raycaster.intersectObjects(clickableMeshes, false);
      const hitIdx = hits.length > 0 ? hits[0].object.userData.podIndex : -1;
      hoveredPodIndexRef.current = typeof hitIdx === 'number' ? hitIdx : -1;
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };
    const onPointerLeave = () => {
      hoveredPodIndexRef.current = -1;
    };
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    const onResize = () => {
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Smooth animation loop with software-WebGL pacing guard
    let frameId = 0;
    let isDisposed = false;
    const clock = new THREE.Clock();
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (isDisposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      // Gently rotate carousel continuously in showcase mode, or damp smoothly toward selected dress
      if (autoRotateRef.current && !userDraggingRef.current && !prefersReduced) {
        carouselAngleRef.current -= delta * 0.22;
      } else {
        const targetAngle = -selectedIndexRef.current * stepAngle;
        const diff = shortestAngleDiff(carouselAngleRef.current, targetAngle);
        carouselAngleRef.current += diff * (1 - Math.exp(-7.5 * delta));
      }
      carouselGroup.rotation.y = carouselAngleRef.current;

      // Smoothly glide camera between wide gallery and close-up dress inspection
      if (camTransitionRef.current && !userDraggingRef.current) {
        const wantCloseup = closeupRef.current;
        const targetPos = _vec3.set(0, wantCloseup ? 2.0 : 2.55, wantCloseup ? closeCamZ : wideCamZ);
        camera.position.lerp(targetPos, 1 - Math.exp(-5.5 * delta));
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          wantCloseup ? 1.85 : 1.8,
          5.5,
          delta
        );
        if (camera.position.distanceTo(targetPos) < 0.04) {
          camTransitionRef.current = false;
        }
      }

      // Spin central holographic crystal & ambient stardust
      coreOrb.rotation.y = elapsed * 0.55;
      coreOrb.rotation.x = Math.sin(elapsed * 0.4) * 0.22;
      dustPoints.rotation.y = elapsed * 0.045;

      // Animate individual dress pods: highlight selected, gently dim non-matching category filters
      const activeIdx = selectedIndexRef.current;
      const activeCat = categoryRef.current;
      const curCarouselYaw = carouselGroup.rotation.y;

      pods.forEach((pod, idx) => {
        const isSelected = idx === activeIdx;
        const isHovered = idx === hoveredPodIndexRef.current;
        const matchesCat = activeCat === 'all' || pod.preset.category === activeCat;

        const targetScale =
          (isSelected ? 1.15 : matchesCat ? 0.94 : 0.78) + (isHovered && !prefersReduced ? 0.05 : 0);
        const s = THREE.MathUtils.damp(pod.group.scale.x, targetScale, 8, delta);
        pod.group.scale.setScalar(s);

        const floatY = prefersReduced ? 0 : Math.sin(elapsed * 1.6 + idx * 1.1) * 0.055;
        const hoverBounceY =
          isHovered && !prefersReduced ? 0.09 + Math.sin(elapsed * 5.2) * 0.025 : 0;
        pod.portraitGroup.position.y = THREE.MathUtils.damp(
          pod.portraitGroup.position.y,
          (isSelected ? 1.82 : 1.64) + floatY + hoverBounceY,
          7,
          delta
        );

        // Keep holographic portrait billboards gently angled toward the viewer for crisp readability
        pod.portraitGroup.rotation.y = -curCarouselYaw - pod.baseAngle;

        const targetOpacity = isSelected ? 1 : isHovered ? 0.95 : matchesCat ? 0.76 : 0.22;
        const curOpacity = THREE.MathUtils.damp(
          pod.holoMat.uniforms.uOpacity.value as number,
          targetOpacity,
          7,
          delta
        );
        pod.holoMat.uniforms.uOpacity.value = curOpacity;

        // Live GPU hue & saturation fine-tuning on the active outfit (smoothly damp back on others)
        const targetHueRad = isSelected ? (hueShiftRef.current * Math.PI) / 180 : 0;
        const targetSat = isSelected ? saturationRef.current / 100 : 1;
        pod.holoMat.uniforms.uHueRad.value = THREE.MathUtils.damp(
          pod.holoMat.uniforms.uHueRad.value as number,
          targetHueRad,
          12,
          delta
        );
        pod.holoMat.uniforms.uSaturation.value = THREE.MathUtils.damp(
          pod.holoMat.uniforms.uSaturation.value as number,
          targetSat,
          12,
          delta
        );

        // Shift podium glow accents live to match the active outfit's fine-tuned shade
        const podHue = isSelected ? hueShiftRef.current : 0;
        const podSat = isSelected ? saturationRef.current : 100;
        applyShiftedColor(pod.emitterMat.color, pod.preset.accentHex, podHue, podSat);
        applyShiftedColor(pod.trimMat.color, pod.preset.accentHex, podHue, podSat);
        applyShiftedColor(pod.beamMat.color, pod.preset.accentHex, podHue, podSat);
        applyShiftedColor(pod.frameMat.color, pod.preset.accentHex, podHue, podSat);

        pod.nameMat.opacity = THREE.MathUtils.damp(
          pod.nameMat.opacity,
          isSelected ? 0.98 : matchesCat ? 0.68 : 0.16,
          7,
          delta
        );
        pod.beamMat.opacity = THREE.MathUtils.damp(
          pod.beamMat.opacity,
          isSelected ? 0.28 : matchesCat ? 0.1 : 0.03,
          6.5,
          delta
        );
        pod.frameMat.opacity = THREE.MathUtils.damp(
          pod.frameMat.opacity,
          isSelected ? 0.16 : 0.04,
          6.5,
          delta
        );
        pod.emitterMat.opacity = THREE.MathUtils.damp(
          pod.emitterMat.opacity,
          isSelected ? 0.95 : matchesCat ? 0.55 : 0.18,
          6.5,
          delta
        );
        pod.trimMat.opacity = THREE.MathUtils.damp(
          pod.trimMat.opacity,
          isSelected ? 1 : matchesCat ? 0.6 : 0.2,
          6.5,
          delta
        );
      });

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlsStart);
      controls.removeEventListener('end', onControlsEnd);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      disposables.forEach((d) => d.dispose());
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [presetListKey]);

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-[#020612]"
      role="dialog"
      aria-modal="true"
      aria-label={isHi ? '3D होलोग्राफिक ड्रेस गैलरी' : '3D Holographic Dress Showcase Gallery'}
    >
      {/* Isolated Full-Viewport WebGL Canvas Container (zero backdrop-filter overlays over canvas) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {webglError && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center p-6 text-center text-sm text-amber-200">
          <div className="rounded-xl border border-amber-400/30 bg-[#070e1d] px-6 py-4">
            {webglError}
          </div>
        </div>
      )}

      {/* Minimal Top Bar — Solid rgba surface, zero viewport occlusion */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-4 px-5 py-4 sm:px-7">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/15 bg-[#050b18]/92 px-4 py-2.5">
          <Rotate3d className="h-4 w-4 shrink-0" style={{ color: activePreviewAccent }} />
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-semibold leading-tight text-white">
              {isHi ? '3D ड्रेस शोकेस गैलरी' : '3D Dress Showcase'}
            </h2>
            <p className="truncate text-[11px] text-slate-300">
              {isHi
                ? 'ड्रैग कर घुमाएँ · किसी भी ड्रेस पर क्लिक करें'
                : 'Drag to orbit · Click any outfit to focus'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={isHi ? 'बंद करें' : 'Close 3D gallery'}
          className="pointer-events-auto flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/18 bg-[#050b18]/92 px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap transition-colors hover:border-white/40 hover:bg-[#0d1933]"
        >
          <X className="h-4 w-4" />
          <span className="hidden sm:inline">{isHi ? 'बंद करें' : 'Close'}</span>
        </button>
      </div>

      {/* Collapsible Unified Bottom Control Dock (solid rgba, zero backdrop-blur over WebGL) */}
      <div className="fixed bottom-5 left-1/2 z-20 flex w-[min(920px,94vw)] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="mb-1.5 flex cursor-pointer items-center gap-1.5 rounded-t-lg border border-b-0 border-white/15 bg-[#050b18]/92 px-3.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:text-white"
        >
          {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          <span>
            {dockCollapsed
              ? isHi
                ? 'नियंत्रण दिखाएँ'
                : 'Show Controls'
              : isHi
                ? 'नियंत्रण छिपाएँ'
                : 'Hide Controls'}
          </span>
        </button>

        {!dockCollapsed && (
          <div className="flex w-full flex-col gap-3 rounded-2xl border border-white/15 bg-[#050b18]/94 px-4 py-3.5 sm:px-5">
            {/* Row 1: Category Filter · Active Outfit Readout · Rotation / Zoom / Apply */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Category Segmented Control */}
              <div
                className="flex items-center gap-1 rounded-lg border border-white/12 bg-[#02050c]/85 p-0.5 text-xs"
                role="group"
                aria-label={isHi ? 'श्रेणी चुनें' : 'Filter outfits by style'}
              >
                {(
                  [
                    { id: 'all', en: 'All', hi: 'सभी' },
                    { id: 'western', en: 'Western', hi: 'वेस्टर्न' },
                    { id: 'traditional', en: 'Traditional', hi: 'पारंपरिक' },
                  ] as const
                ).map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectCategory(cat.id)}
                      className={`cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                        active ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {isHi ? cat.hi : cat.en}
                    </button>
                  );
                })}
              </div>

              {/* Navigation Arrows + Selected Outfit Info */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stepSelection(-1)}
                  aria-label={isHi ? 'पिछली ड्रेस' : 'Previous dress'}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.05] text-white transition-colors hover:border-white/35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="min-w-[140px] text-center">
                  <p className="truncate text-sm font-semibold text-white">
                    {isHi ? selectedDress.labelHi : selectedDress.labelEn}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {isHi ? selectedDress.styleHi : selectedDress.styleEn} · {selectedIndex + 1}/
                    {allPresets.length}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => stepSelection(1)}
                  aria-label={isHi ? 'अगली ड्रेस' : 'Next dress'}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.05] text-white transition-colors hover:border-white/35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Playback, Close-Up & Primary Apply CTA */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:border-white/35"
                >
                  {autoRotate ? (
                    <Pause className="h-3.5 w-3.5" style={{ color: selectedDress.accentHex }} />
                  ) : (
                    <Play className="h-3.5 w-3.5" style={{ color: selectedDress.accentHex }} />
                  )}
                  <span>{autoRotate ? (isHi ? 'रोकें' : 'Pause') : isHi ? 'घुमाएँ' : 'Spin'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCloseup((v) => !v)}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:border-white/35"
                >
                  {closeup ? (
                    <Maximize2 className="h-3.5 w-3.5 text-slate-300" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" style={{ color: selectedDress.accentHex }} />
                  )}
                  <span>{closeup ? (isHi ? 'पूरा व्यू' : 'Gallery') : isHi ? 'ज़ूम' : 'Close-Up'}</span>
                </button>

                <button
                  type="button"
                  disabled={dressLocked}
                  onClick={() => {
                    if (dressLocked) return;
                    if (selectedDress.isCustom && selectedDress.customItem && onApplyCustomDress) {
                      onApplyCustomDress(selectedDress.customItem, { hue: hueShift, saturation });
                    } else {
                      onApplyDress(
                        selectedDress.id as DressId,
                        matchGlowOnApply ? selectedDress.recommendedTheme : undefined,
                        { hue: hueShift, saturation }
                      );
                    }
                    onClose();
                  }}
                  className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-transform ${
                    dressLocked
                      ? 'cursor-not-allowed border border-amber-400/35 bg-amber-400/15 text-amber-200'
                      : 'cursor-pointer text-[#02050c] hover:opacity-95 active:scale-[0.98]'
                  }`}
                  style={!dressLocked ? { backgroundColor: activePreviewAccent } : undefined}
                >
                  {dressLocked ? <Lock className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                  <span>
                    {dressLocked
                      ? isHi
                        ? 'केवल Admin'
                        : 'Admin Only'
                      : isAlreadyApplied
                        ? isHi
                          ? 'मंच पर सक्रिय'
                          : 'Active on Stage'
                        : isHi
                          ? 'मंच पर लागू करें'
                          : 'Apply to Stage'}
                  </span>
                </button>
              </div>
            </div>

            {/* Row 2: Live Hue & Saturation Color Fine-Tuning Sliders */}
            <div
              className="flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-white/10 pt-2.5 text-xs"
              role="group"
              aria-label={isHi ? 'आउटफिट रंग और सैचुरेशन नियंत्रक' : 'Outfit hue and saturation color tuner'}
            >
              <div className="flex items-center gap-1.5 text-slate-200 whitespace-nowrap">
                <Palette className="h-3.5 w-3.5 shrink-0" style={{ color: activePreviewAccent }} />
                <span className="font-medium">{isHi ? 'रंग ट्यूनर:' : 'Outfit Shade:'}</span>
              </div>

              {/* Hue rotation slider */}
              <div className="flex min-w-[190px] flex-1 items-center gap-2.5">
                <label
                  htmlFor="dress-hue-slider"
                  className="text-[11px] text-slate-300 whitespace-nowrap"
                >
                  {isHi ? 'ह्यू' : 'Hue'}
                </label>
                <input
                  id="dress-hue-slider"
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={hueShift}
                  onChange={(e) => setHueShift(Number(e.target.value))}
                  aria-label={isHi ? 'आउटफिट ह्यू रंग बदलें' : 'Adjust outfit hue rotation'}
                  className="holo-hue-range min-w-[100px] flex-1 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setHueShift(0)}
                  title={isHi ? '0° पर रीसेट करें' : 'Reset hue to 0°'}
                  className="min-w-[44px] cursor-pointer rounded border border-white/12 bg-black/35 px-1.5 py-0.5 text-right font-mono text-[11px] tabular-nums text-white transition-colors hover:border-white/35"
                >
                  {hueShift > 0 ? `+${hueShift}°` : `${hueShift}°`}
                </button>
              </div>

              {/* Saturation slider */}
              <div className="flex min-w-[190px] flex-1 items-center gap-2.5">
                <label
                  htmlFor="dress-sat-slider"
                  className="text-[11px] text-slate-300 whitespace-nowrap"
                >
                  {isHi ? 'सैचुरेशन' : 'Saturation'}
                </label>
                <input
                  id="dress-sat-slider"
                  type="range"
                  min={0}
                  max={200}
                  step={1}
                  value={saturation}
                  onChange={(e) => setSaturation(Number(e.target.value))}
                  aria-label={isHi ? 'आउटफिट रंग तीव्रता बदलें' : 'Adjust outfit saturation'}
                  className="holo-sat-range min-w-[100px] flex-1 cursor-pointer"
                  style={{
                    background: `linear-gradient(to right, #64748b 0%, ${computeShiftedHex(
                      selectedDress.accentHex,
                      hueShift,
                      100
                    )} 55%, ${computeShiftedHex(selectedDress.accentHex, hueShift, 180)} 100%)`,
                  }}
                />
                <button
                  type="button"
                  onClick={() => setSaturation(100)}
                  title={isHi ? '100% पर रीसेट करें' : 'Reset saturation to 100%'}
                  className="min-w-[44px] cursor-pointer rounded border border-white/12 bg-black/35 px-1.5 py-0.5 text-right font-mono text-[11px] tabular-nums text-white transition-colors hover:border-white/35"
                >
                  {saturation}%
                </button>
              </div>

              {/* Reset shade button */}
              <button
                type="button"
                disabled={!isShadeModified}
                onClick={() => {
                  setHueShift(DEFAULT_DRESS_SHADE.hue);
                  setSaturation(DEFAULT_DRESS_SHADE.saturation);
                }}
                className="flex cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-white/35 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{isHi ? 'रीसेट' : 'Reset'}</span>
              </button>
            </div>

            {/* Row 2: Quick Outfit Selector Strip + Match Glow Checkbox */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 pt-2.5 sm:flex-nowrap">
              <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pb-1">
                {allPresets.map((preset, idx) => {
                  const active = idx === selectedIndex;
                  const dimmed = category !== 'all' && preset.category !== category;
                  const cardAccent = active ? activePreviewAccent : preset.accentHex;
                  const thumbFilter = active
                    ? buildDressImageFilter('none', { hue: hueShift, saturation })
                    : 'none';
                  return (
                    <DressGalleryCard
                      key={preset.id}
                      preset={preset as DressPreset}
                      active={active}
                      dimmed={dimmed}
                      isHi={isHi}
                      accentHex={cardAccent}
                      imageFilter={thumbFilter}
                      onSelect={() => {
                        setSelectedIndex(idx);
                        setAutoRotate(false);
                      }}
                    />
                  );
                })}
              </div>

              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={matchGlowOnApply}
                  onChange={(e) => setMatchGlowOnApply(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/25 bg-[#02050c] accent-sky-400"
                />
                <Sparkles className="h-3 w-3" style={{ color: selectedDress.accentHex }} />
                <span>{isHi ? 'लागू करते समय ग्लो मैच करें' : 'Match stage glow'}</span>
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
