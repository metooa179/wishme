import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Download,
  Eraser,
  ImagePlus,
  Lock,
  Move,
  Palette,
  RefreshCw,
  RotateCcw,
  Shirt,
  Shuffle,
  Sparkles,
  SunMedium,
  Wand2,
  X,
} from 'lucide-react';
import { musicEngine } from '../audio/musicEngine';
import { HoloVortexOverlay } from './HoloVortexOverlay';
import {
  buildDressImageFilter,
  DRESS_PRESETS,
  FABRIC_FINISHES,
  getDressById,
  getFabricFinishById,
  type DressCategory,
  type DressId,
  type DressShadeConfig,
  type FabricFinishId,
  type HoloTheme,
  type HoloThemeId,
  type Language,
} from '../types';
import type { CustomDressItem } from '../utils/customDressStore';
import { removeImageBackground } from '../utils/removeBackground';
import {
  analyzePhotoLighting,
  DEFAULT_TRYON_TRANSFORM,
  renderTryOnCompositeDataUrl,
  type TryOnTransform,
} from '../utils/dressTryOnComposite';

interface SwapOutfitChoice {
  key: string;
  isCustom: boolean;
  id: string;
  labelEn: string;
  labelHi: string;
  category: Exclude<DressCategory, 'all'>;
  imagePath: string;
  accentHex: string;
  recommendedTheme: HoloThemeId;
  customItem?: CustomDressItem;
}

interface ClothSwapStudioProps {
  currentDressId: DressId;
  currentDressShade?: DressShadeConfig;
  currentFinishId?: FabricFinishId;
  customPhotoUrl?: string | null;
  customDresses?: CustomDressItem[];
  theme: HoloTheme;
  lang: Language;
  dressLocked?: boolean;
  onApplySwap: (id: DressId, matchTheme?: HoloThemeId, shade?: DressShadeConfig, finish?: FabricFinishId) => void;
  onApplyCustomDress?: (item: CustomDressItem, shade?: DressShadeConfig, finish?: FabricFinishId) => void;
  onApplyCompositePhoto?: (dataUrl: string) => void;
  onShadeChange?: (shade: DressShadeConfig) => void;
  onFinishChange?: (finish: FabricFinishId) => void;
  onSaveLook?: (dressId: DressId, shade: DressShadeConfig, finish: FabricFinishId) => void;
  onOpenDressGallery: () => void;
}

interface ColourSwatch {
  id: string;
  labelEn: string;
  labelHi: string;
  swatch: string;
  hue: number;
  saturation: number;
  tintOverlay: string;
}

const FABRIC_COLOR_SWATCHES: ColourSwatch[] = [
  { id: 'original', labelEn: 'Original', labelHi: 'असली रंग', swatch: 'linear-gradient(135deg, #38bdf8, #818cf8)', hue: 0, saturation: 100, tintOverlay: 'transparent' },
  { id: 'sapphire', labelEn: 'Sapphire', labelHi: 'नीलम ब्लू', swatch: 'linear-gradient(135deg, #0284c7, #38bdf8)', hue: -12, saturation: 122, tintOverlay: 'rgba(56, 189, 248, 0.12)' },
  { id: 'crimson', labelEn: 'Ruby Red', labelHi: 'रूबी लाल', swatch: 'linear-gradient(135deg, #991b1b, #f43f5e)', hue: 145, saturation: 138, tintOverlay: 'rgba(244, 63, 94, 0.12)' },
  { id: 'emerald', labelEn: 'Emerald', labelHi: 'एमरल्ड हरा', swatch: 'linear-gradient(135deg, #065f46, #34d399)', hue: -65, saturation: 128, tintOverlay: 'rgba(52, 211, 153, 0.11)' },
  { id: 'gold', labelEn: 'Royal Gold', labelHi: 'रॉयल गोल्ड', swatch: 'linear-gradient(135deg, #b45309, #fde68a)', hue: -145, saturation: 120, tintOverlay: 'rgba(251, 191, 36, 0.14)' },
  { id: 'violet', labelEn: 'Violet', labelHi: 'बैंगनी', swatch: 'linear-gradient(135deg, #6d28d9, #e879f9)', hue: 58, saturation: 130, tintOverlay: 'rgba(192, 132, 252, 0.13)' },
  { id: 'rose', labelEn: 'Rose Gold', labelHi: 'रोज़ गोल्ड', swatch: 'linear-gradient(135deg, #be185d, #fbcfe8)', hue: 112, saturation: 105, tintOverlay: 'rgba(244, 114, 182, 0.14)' },
  { id: 'pearl', labelEn: 'Silver Pearl', labelHi: 'सिल्वर पर्ल', swatch: 'linear-gradient(135deg, #64748b, #f8fafc)', hue: 0, saturation: 28, tintOverlay: 'rgba(241, 245, 249, 0.12)' },
];

export function ClothSwapStudio({
  currentDressId,
  currentDressShade,
  currentFinishId,
  customPhotoUrl,
  customDresses = [],
  theme,
  lang,
  dressLocked = false,
  onApplySwap,
  onApplyCustomDress,
  onApplyCompositePhoto,
  onShadeChange,
  onFinishChange,
  onSaveLook,
  onOpenDressGallery,
}: ClothSwapStudioProps) {
  const isHi = lang === 'hi';

  const allOutfits = useMemo<SwapOutfitChoice[]>(() => {
    const customList: SwapOutfitChoice[] = customDresses.map((cd) => ({
      key: `custom:${cd.id}`,
      isCustom: true,
      id: cd.id,
      labelEn: cd.labelEn,
      labelHi: cd.labelHi,
      category: cd.category,
      imagePath: cd.imageDataUrl,
      accentHex: cd.accentHex,
      recommendedTheme: 'sapphire',
      customItem: cd,
    }));
    const builtinList: SwapOutfitChoice[] = DRESS_PRESETS.map((d) => ({
      key: `builtin:${d.id}`,
      isCustom: false,
      id: d.id,
      labelEn: d.labelEn,
      labelHi: d.labelHi,
      category: d.category,
      imagePath: d.imagePath,
      accentHex: d.accentHex,
      recommendedTheme: d.recommendedTheme,
    }));
    return [...customList, ...builtinList];
  }, [customDresses]);

  const [baseKey, setBaseKey] = useState<string>(`builtin:${currentDressId}`);
  const [swapKey, setSwapKey] = useState<string>(
    `builtin:${DRESS_PRESETS.find((d) => d.id !== currentDressId)?.id ?? DRESS_PRESETS[1].id}`,
  );
  const [category, setCategory] = useState<DressCategory>('all');
  const [hue, setHue] = useState<number>(currentDressShade?.hue ?? 0);
  const [saturation, setSaturation] = useState<number>(currentDressShade?.saturation ?? 100);
  const [tintOverlay, setTintOverlay] = useState<string>('transparent');
  const [activeSwatchId, setActiveSwatchId] = useState<string>('original');
  const [finishId, setFinishId] = useState<FabricFinishId>(currentFinishId ?? 'sequin');
  const [splitPercent, setSplitPercent] = useState<number>(52);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [appliedFlash, setAppliedFlash] = useState<boolean>(false);
  const [savedFlash, setSavedFlash] = useState<boolean>(false);
  const [pickerTarget, setPickerTarget] = useState<'swap' | 'base'>('swap');

  // Smart On-Device Dress Try-On state (works offline with zero API key)
  const [studioMode, setStudioMode] = useState<'compare' | 'tryon'>('compare');
  const [tryOnPhotoUrl, setTryOnPhotoUrl] = useState<string | null>(null);
  const [tryOnCutoutUrl, setTryOnCutoutUrl] = useState<string | null>(null);
  const [tryOnAutoCutout, setTryOnAutoCutout] = useState(true);
  const [tryOnCutoutTolerance, setTryOnCutoutTolerance] = useState(38);
  const [tryOnCutoutBusy, setTryOnCutoutBusy] = useState(false);
  const [tryOnTransform, setTryOnTransform] = useState<TryOnTransform>(DEFAULT_TRYON_TRANSFORM);
  const [tryOnStatus, setTryOnStatus] = useState<string | null>(null);
  const [tryOnExporting, setTryOnExporting] = useState(false);
  const [tryOnPeekOriginal, setTryOnPeekOriginal] = useState(false);
  const tryOnFileInputRef = useRef<HTMLInputElement | null>(null);
  const tryOnFrameRef = useRef<HTMLDivElement | null>(null);
  const tryOnDragRef = useRef<{
    startX: number;
    startY: number;
    origXPct: number;
    origYPct: number;
  } | null>(null);

  const compareRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const scanRafRef = useRef<number | null>(null);
  const shadeVortexTimerRef = useRef<number | null>(null);
  const [vortexKey, setVortexKey] = useState<number>(0);

  const triggerVortex = () => setVortexKey((k) => k + 1);

  const scheduleShadeVortex = () => {
    if (shadeVortexTimerRef.current !== null) {
      window.clearTimeout(shadeVortexTimerRef.current);
    }
    shadeVortexTimerRef.current = window.setTimeout(() => {
      setVortexKey((k) => k + 1);
      shadeVortexTimerRef.current = null;
    }, 160);
  };

  useEffect(() => {
    if (!customPhotoUrl) {
      setBaseKey(`builtin:${currentDressId}`);
    } else {
      const matched = customDresses.find((d) => d.imageDataUrl === customPhotoUrl);
      if (matched) setBaseKey(`custom:${matched.id}`);
    }
  }, [currentDressId, customPhotoUrl, customDresses]);

  useEffect(() => {
    if (currentFinishId && currentFinishId !== finishId) {
      setFinishId(currentFinishId);
    }
  }, [currentFinishId]);

  useEffect(() => {
    if (currentDressShade) {
      setHue(currentDressShade.hue);
      setSaturation(currentDressShade.saturation);
    }
  }, [currentDressShade?.hue, currentDressShade?.saturation]);

  useEffect(() => {
    return () => {
      if (scanRafRef.current) cancelAnimationFrame(scanRafRef.current);
      if (shadeVortexTimerRef.current !== null) {
        window.clearTimeout(shadeVortexTimerRef.current);
      }
    };
  }, []);

  const fallbackDress = getDressById(currentDressId);
  const baseDress =
    allOutfits.find((d) => d.key === baseKey) ??
    ({
      key: `builtin:${fallbackDress.id}`,
      isCustom: false,
      id: fallbackDress.id,
      labelEn: fallbackDress.labelEn,
      labelHi: fallbackDress.labelHi,
      category: fallbackDress.category,
      imagePath: customPhotoUrl || fallbackDress.imagePath,
      accentHex: fallbackDress.accentHex,
      recommendedTheme: fallbackDress.recommendedTheme,
    } satisfies SwapOutfitChoice);
  const swapDress = allOutfits.find((d) => d.key === swapKey) ?? allOutfits[0];
  const activeFinish = getFabricFinishById(finishId);

  // Auto-generate clean transparent garment cutout when in Smart Try-On mode
  useEffect(() => {
    if (studioMode !== 'tryon') return;
    if (!tryOnAutoCutout) {
      setTryOnCutoutUrl(null);
      return;
    }
    let cancelled = false;
    setTryOnCutoutBusy(true);
    void removeImageBackground(swapDress.imagePath, {
      tolerance: tryOnCutoutTolerance,
      feather: 18,
      maxSize: 900,
    })
      .then((cutout) => {
        if (!cancelled) setTryOnCutoutUrl(cutout);
      })
      .catch(() => {
        if (!cancelled) setTryOnCutoutUrl(null);
      })
      .finally(() => {
        if (!cancelled) setTryOnCutoutBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studioMode, swapDress.imagePath, tryOnAutoCutout, tryOnCutoutTolerance]);

  const activeTryOnBase = tryOnPhotoUrl || baseDress.imagePath;
  const activeTryOnGarment = tryOnAutoCutout && tryOnCutoutUrl ? tryOnCutoutUrl : swapDress.imagePath;

  const flashTryOnStatus = (msg: string) => {
    setTryOnStatus(msg);
    window.setTimeout(() => setTryOnStatus((cur) => (cur === msg ? null : cur)), 2400);
  };

  const handleUploadTryOnPhoto = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      setTryOnPhotoUrl(dataUrl);
      setStudioMode('tryon');
      try {
        const lit = await analyzePhotoLighting(dataUrl);
        setTryOnTransform((prev) => ({
          ...prev,
          brightness: lit.brightness,
          contrast: lit.contrast,
        }));
        flashTryOnStatus(
          isHi
            ? `फ़ोटो लोड और लाइटिंग ऑटो-मैच (${lit.brightness}%)!`
            : `Photo loaded & lighting matched (${lit.brightness}%)!`
        );
      } catch {
        flashTryOnStatus(isHi ? 'फ़ोटो लोड हो गई!' : 'Photo loaded!');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAutoMatchLighting = async () => {
    try {
      const lit = await analyzePhotoLighting(activeTryOnBase);
      setTryOnTransform((prev) => ({
        ...prev,
        brightness: lit.brightness,
        contrast: lit.contrast,
      }));
      flashTryOnStatus(
        isHi
          ? `लाइटिंग मैच हो गई (${lit.brightness}% चमक)`
          : `Lighting matched (${lit.brightness}% brightness)`
      );
    } catch {
      flashTryOnStatus(isHi ? 'लाइटिंग सैंपल नहीं हो सकी' : 'Could not sample photo lighting');
    }
  };

  const applyFitPreset = (preset: 'full' | 'waist' | 'saree' | 'reset') => {
    if (preset === 'full') {
      setTryOnTransform((prev) => ({ ...prev, xPct: 0, yPct: 10, scale: 0.94, rotateDeg: 0, opacity: 0.98 }));
    } else if (preset === 'waist') {
      setTryOnTransform((prev) => ({ ...prev, xPct: 0, yPct: 2, scale: 0.78, rotateDeg: 0, opacity: 0.96 }));
    } else if (preset === 'saree') {
      setTryOnTransform((prev) => ({ ...prev, xPct: 0, yPct: 12, scale: 1.0, rotateDeg: 0, opacity: 0.96 }));
    } else {
      setTryOnTransform(DEFAULT_TRYON_TRANSFORM);
    }
    triggerVortex();
  };

  const handleExportTryOn = async (applyToStage: boolean) => {
    if (tryOnExporting) return;
    setTryOnExporting(true);
    try {
      const dataUrl = await renderTryOnCompositeDataUrl({
        baseImageSrc: activeTryOnBase,
        dressImageSrc: activeTryOnGarment,
        transform: tryOnTransform,
        finishCssFilter: activeFinish.cssFilter,
        shade: { hue, saturation },
        tintOverlay,
      });
      if (applyToStage && onApplyCompositePhoto && !dressLocked) {
        onApplyCompositePhoto(dataUrl);
        musicEngine.playDressChangeShimmer();
        setAppliedFlash(true);
        window.setTimeout(() => setAppliedFlash(false), 1800);
        flashTryOnStatus(isHi ? 'फिट की गई ड्रेस मुख्य मंच पर लगी!' : 'Fitted look applied to stage!');
      } else {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `dress-tryon-${swapDress.id}.png`;
        a.click();
        flashTryOnStatus(isHi ? 'कंपोज़िट PNG डाउनलोड हो गया!' : 'Saved fitted portrait PNG!');
      }
    } catch {
      flashTryOnStatus(
        isHi ? 'इस इमेज पर एक्सपोर्ट नहीं हो पाया (CORS या फ़ॉर्मेट)' : 'Could not export composite image'
      );
    } finally {
      setTryOnExporting(false);
    }
  };

  const filteredDresses =
    category === 'all' ? allOutfits : allOutfits.filter((d) => d.category === category);

  const swappedFilter = buildDressImageFilter(activeFinish.cssFilter, { hue, saturation });

  const updateSplitFromClientX = (clientX: number) => {
    const el = compareRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPercent(Math.max(4, Math.min(96, Math.round(pct))));
  };

  const handleTriggerScanSwap = () => {
    if (scanRafRef.current) cancelAnimationFrame(scanRafRef.current);
    musicEngine.playDressChangeShimmer();
    triggerVortex();
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setSplitPercent(96);
      return;
    }
    setIsScanning(true);
    const start = performance.now();
    const duration = 1150;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Smooth ease-in-out sweep revealing the swapped dress from left to right
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setSplitPercent(Math.round(6 + eased * 88));
      if (t < 1) {
        scanRafRef.current = requestAnimationFrame(tick);
      } else {
        setIsScanning(false);
        scanRafRef.current = null;
      }
    };
    scanRafRef.current = requestAnimationFrame(tick);
  };

  const handleRandomSwap = () => {
    const pool = allOutfits.filter((d) => d.key !== swapKey);
    const nextDress = pool[Math.floor(Math.random() * pool.length)] ?? allOutfits[0];
    const nextSwatch =
      FABRIC_COLOR_SWATCHES[Math.floor(Math.random() * FABRIC_COLOR_SWATCHES.length)];
    const nextFinish = FABRIC_FINISHES[Math.floor(Math.random() * FABRIC_FINISHES.length)];
    setSwapKey(nextDress.key);
    setActiveSwatchId(nextSwatch.id);
    setHue(nextSwatch.hue);
    setSaturation(nextSwatch.saturation);
    setTintOverlay(nextSwatch.tintOverlay);
    setFinishId(nextFinish.id);
    handleTriggerScanSwap();
  };

  const handleSelectSwatch = (sw: ColourSwatch) => {
    setActiveSwatchId(sw.id);
    setHue(sw.hue);
    setSaturation(sw.saturation);
    setTintOverlay(sw.tintOverlay);
    onShadeChange?.({ hue: sw.hue, saturation: sw.saturation });
    musicEngine.playDressChangeShimmer();
    triggerVortex();
  };

  const handleApplyToStage = () => {
    if (swapDress.isCustom && swapDress.customItem && onApplyCustomDress) {
      onApplyCustomDress(swapDress.customItem, { hue, saturation }, finishId);
      setBaseKey(swapDress.key);
    } else if (!swapDress.isCustom) {
      onApplySwap(swapDress.id as DressId, swapDress.recommendedTheme, { hue, saturation }, finishId);
      setBaseKey(swapDress.key);
    }
    setAppliedFlash(true);
    window.setTimeout(() => setAppliedFlash(false), 1800);
  };

  const handleSaveLook = () => {
    const saveId = (swapDress.isCustom ? currentDressId : (swapDress.id as DressId));
    onSaveLook?.(saveId, { hue, saturation }, finishId);
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1800);
  };

  return (
    <section
      id="cloth-swap"
      className="relative mx-auto w-full max-w-[1160px] border-t border-white/[0.08] px-6 py-20 lg:px-10"
    >
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-slate-400">
            {isHi ? '03. होलोग्राफिक क्लॉथ्स स्वैप व स्मार्ट ट्राई-ऑन' : '03. Holographic Cloths Swap & Smart Try-On'}
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {isHi ? 'पलक झपकते ड्रेस और रंग बदलें' : 'Swap Outfits & Try Dresses On Photos'}
          </h2>
        </div>

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-white/15 bg-black/40 p-1 text-xs">
            <button
              type="button"
              onClick={() => setStudioMode('compare')}
              className={`cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                studioMode === 'compare' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
              }`}
              style={studioMode === 'compare' ? { boxShadow: `inset 0 0 0 1px ${theme.accent}66` } : undefined}
            >
              {isHi ? 'कंपेयर स्वैप' : 'Compare & Swap'}
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('tryon')}
              className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                studioMode === 'tryon' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
              }`}
              style={studioMode === 'tryon' ? { boxShadow: `inset 0 0 0 1px ${theme.accent}66` } : undefined}
            >
              <Sparkles className="h-3.5 w-3.5" style={{ color: theme.accent }} />
              <span>{isHi ? 'स्मार्ट ट्राई-ऑन' : 'Smart Try-On'}</span>
            </button>
          </div>
        </div>
      </div>

      <input
        ref={tryOnFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadTryOnPhoto(f);
          e.target.value = '';
        }}
      />

      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left: Compare Laser Swap OR Smart Photo Try-On Stage */}
        <div className="lg:col-span-5">
          {studioMode === 'compare' ? (
            <>
              <div
                ref={compareRef}
                onPointerDown={(e) => {
                  draggingRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateSplitFromClientX(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (!draggingRef.current) return;
                  updateSplitFromClientX(e.clientX);
                }}
                onPointerUp={(e) => {
                  draggingRef.current = false;
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }}
                className="relative mx-auto aspect-[3/4] w-full max-w-[400px] cursor-ew-resize overflow-hidden rounded-2xl border border-white/15 bg-[#02050c] select-none touch-none shadow-2xl"
              >
                {/* Base / Original dress layer (clipped to right side of laser seam) */}
                <img
                  src={baseDress.imagePath}
                  alt={baseDress.labelEn}
                  draggable={false}
                  className="absolute inset-0 h-full w-full object-contain"
                  style={{ clipPath: `inset(0 0 0 ${splitPercent}%)` }}
                />

                {/* Swapped dress clipped by interactive laser scan line */}
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                >
                  <img
                    src={swapDress.imagePath}
                    alt={swapDress.labelEn}
                    draggable={false}
                    className="h-full w-full object-contain transition-[filter] duration-150"
                    style={{ filter: swappedFilter }}
                  />
                  {/* Color tint + fabric finish overlay */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 mix-blend-screen"
                    style={{ backgroundColor: tintOverlay }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundImage: activeFinish.overlayStyle }}
                  />
                </div>

                {/* Glowing holographic scan divider seam */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 z-10 w-[3px]"
                  style={{
                    left: `${splitPercent}%`,
                    transform: 'translateX(-50%)',
                    background: `linear-gradient(180deg, transparent, ${theme.accent}, #ffffff, ${theme.secondary}, transparent)`,
                    boxShadow: `0 0 18px ${theme.accent}, 0 0 32px ${theme.secondary}`,
                  }}
                >
                  <div
                    className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#040a18] text-white shadow-lg"
                    style={{ boxShadow: `0 0 18px ${theme.accent}` }}
                  >
                    <RefreshCw className={`h-4 w-4 ${isScanning ? 'animate-spin' : ''}`} />
                  </div>
                </div>

                {/* Swirling holographic particle dust vortex on dress/color/finish changes */}
                <HoloVortexOverlay
                  triggerKey={vortexKey}
                  primaryColor={swapDress.accentHex}
                  secondaryColor={theme.accent}
                  accentColor="#f0f9ff"
                />

                {/* Corner labels */}
                <div className="pointer-events-none absolute top-3 left-3 rounded-lg bg-[#040a18]/86 px-2.5 py-1 text-[11px] font-semibold text-white border border-white/15">
                  {isHi ? `स्वैप: ${swapDress.labelHi}` : `Swap: ${swapDress.labelEn}`}
                </div>
                <div className="pointer-events-none absolute top-3 right-3 rounded-lg bg-[#040a18]/86 px-2.5 py-1 text-[11px] font-medium text-slate-300 border border-white/15">
                  {isHi ? `मूल: ${baseDress.labelHi}` : `Base: ${baseDress.labelEn}`}
                </div>
                <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between rounded-lg bg-[#040a18]/86 px-3 py-1.5 text-[11px] text-slate-200 border border-white/12">
                  <span>{isHi ? activeFinish.labelHi : activeFinish.labelEn}</span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {splitPercent}% · H{hue > 0 ? `+${hue}` : hue}° · S{saturation}%
                  </span>
                </div>
              </div>

              {/* Action Row under Preview */}
              <div className="mx-auto mt-4 flex max-w-[400px] flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleTriggerScanSwap}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:border-white/45"
                >
                  <Wand2 className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                  <span>{isHi ? 'ऑटो स्कैन स्वैप' : 'Auto Scan Swap'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRandomSwap}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:border-white/45"
                >
                  <Shuffle className="h-3.5 w-3.5" style={{ color: theme.secondary }} />
                  <span>{isHi ? 'रैंडम' : 'Surprise'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => tryOnFileInputRef.current?.click()}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-400/10 px-3.5 py-2 text-xs font-medium text-sky-100 hover:bg-sky-400/18"
                >
                  <ImagePlus className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                  <span>{isHi ? 'अपनी फ़ोटो पर स्मार्ट ट्राई-ऑन करें' : 'Upload Your Photo for Smart Try-On'}</span>
                </button>
                <button
                  type="button"
                  disabled={dressLocked}
                  onClick={() => !dressLocked && handleApplyToStage()}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-transform ${
                    dressLocked
                      ? 'cursor-not-allowed border border-amber-400/35 bg-amber-400/10 text-amber-200'
                      : 'cursor-pointer text-[#02050c] hover:opacity-95 active:scale-[0.99]'
                  }`}
                  style={!dressLocked ? { backgroundColor: theme.accent } : undefined}
                >
                  {dressLocked ? (
                    <Lock className="h-4 w-4" />
                  ) : appliedFlash ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>
                    {dressLocked
                      ? isHi
                        ? 'केवल Admin बदल सकता है'
                        : 'Admin Only'
                      : appliedFlash
                        ? isHi
                          ? 'मंच पर लागू हुआ!'
                          : 'Applied!'
                        : isHi
                          ? 'मंच पर लगाएँ'
                          : 'Apply to Stage'}
                  </span>
                </button>
                {onSaveLook && (
                  <button
                    type="button"
                    onClick={handleSaveLook}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.06] px-3.5 py-2.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:border-white/50 hover:bg-white/[0.12]"
                  >
                    {savedFlash ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <BookmarkPlus className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />}
                    <span>{savedFlash ? (isHi ? 'सेव हुआ!' : 'Saved!') : (isHi ? 'सेव लुक' : 'Save Look')}</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Interactive On-Device Smart Try-On Stage */}
              <div
                ref={tryOnFrameRef}
                onPointerDown={(e) => {
                  if (tryOnPeekOriginal) return;
                  tryOnDragRef.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    origXPct: tryOnTransform.xPct,
                    origYPct: tryOnTransform.yPct,
                  };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const drag = tryOnDragRef.current;
                  const el = tryOnFrameRef.current;
                  if (!drag || !el) return;
                  const rect = el.getBoundingClientRect();
                  const dxPct = ((e.clientX - drag.startX) / Math.max(1, rect.width)) * 100;
                  const dyPct = ((e.clientY - drag.startY) / Math.max(1, rect.height)) * 100;
                  setTryOnTransform((prev) => ({
                    ...prev,
                    xPct: Math.max(-50, Math.min(50, Math.round(drag.origXPct + dxPct))),
                    yPct: Math.max(-50, Math.min(50, Math.round(drag.origYPct + dyPct))),
                  }));
                }}
                onPointerUp={(e) => {
                  tryOnDragRef.current = null;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }}
                className="relative mx-auto aspect-[3/4] w-full max-w-[400px] cursor-move overflow-hidden rounded-2xl border border-white/20 bg-[#02050c] select-none touch-none shadow-2xl"
              >
                {/* Base Photo */}
                <img
                  src={activeTryOnBase}
                  alt="Base portrait"
                  draggable={false}
                  className="absolute inset-0 h-full w-full object-cover"
                />

                {/* Overlaid Fitted Dress Cutout */}
                {!tryOnPeekOriginal && (
                  <div
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    style={{
                      transform: `translate(${tryOnTransform.xPct}%, ${tryOnTransform.yPct}%) scale(${tryOnTransform.scale}) rotate(${tryOnTransform.rotateDeg}deg)`,
                      opacity: tryOnTransform.opacity,
                    }}
                  >
                    <img
                      src={activeTryOnGarment}
                      alt={swapDress.labelEn}
                      draggable={false}
                      className="max-h-full max-w-full object-contain"
                      style={{
                        filter: `${swappedFilter === 'none' ? '' : `${swappedFilter} `}brightness(${tryOnTransform.brightness}%) contrast(${tryOnTransform.contrast}%)`,
                      }}
                    />
                  </div>
                )}

                <HoloVortexOverlay
                  triggerKey={vortexKey}
                  primaryColor={swapDress.accentHex}
                  secondaryColor={theme.accent}
                  accentColor="#f0f9ff"
                />

                {/* Top hint badge */}
                <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#040a18]/85 px-2.5 py-1 text-[10px] font-medium text-white">
                  <Move className="h-3 w-3" style={{ color: theme.accent }} />
                  <span>
                    {tryOnCutoutBusy
                      ? isHi ? 'कटआउट बन रहा...' : 'Removing BG...'
                      : isHi ? 'ड्रेस खींचकर सेट करें' : 'Drag dress to fit'}
                  </span>
                </div>

                {/* Peek Original toggle */}
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setTryOnPeekOriginal((v) => !v)}
                  className={`absolute top-3 right-3 cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors ${
                    tryOnPeekOriginal
                      ? 'border-sky-300 bg-sky-400/25 text-white'
                      : 'border-white/20 bg-[#040a18]/85 text-slate-200 hover:border-white/45'
                  }`}
                >
                  {tryOnPeekOriginal ? (isHi ? 'ड्रेस दिखाएँ' : 'Show Fit') : (isHi ? 'मूल फ़ोटो' : 'Original')}
                </button>

                {tryOnStatus && (
                  <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-lg border border-emerald-400/35 bg-[#040a18]/92 px-3 py-1.5 text-center text-[11px] font-medium text-emerald-200">
                    {tryOnStatus}
                  </div>
                )}
              </div>

              {/* Compact On-Device Fit Controls */}
              <div className="mx-auto mt-4 max-w-[400px] space-y-3 rounded-2xl border border-white/12 bg-[#070e1d]/85 p-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => tryOnFileInputRef.current?.click()}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.08] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:border-white/40"
                  >
                    <ImagePlus className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                    <span>{tryOnPhotoUrl ? (isHi ? 'फ़ोटो बदलें' : 'Change Photo') : (isHi ? 'फ़ोटो अपलोड करें' : 'Upload Photo')}</span>
                  </button>
                  {tryOnPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => setTryOnPhotoUrl(null)}
                      title={isHi ? 'अपलोड फ़ोटो हटाएँ' : 'Remove photo'}
                      className="cursor-pointer rounded-lg border border-white/15 p-1.5 text-slate-300 hover:bg-rose-500/20 hover:text-rose-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleAutoMatchLighting()}
                    className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/30 bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-100 hover:bg-amber-400/20"
                  >
                    <SunMedium className="h-3.5 w-3.5" />
                    <span>{isHi ? 'ऑटो लाइट' : 'Match Light'}</span>
                  </button>
                </div>

                {/* 1-tap Fit Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['full', 'Full Gown', 'फुल गाउन'],
                      ['waist', 'Waist-Up', 'कमर तक'],
                      ['saree', 'Drape', 'ड्रेप'],
                      ['reset', 'Reset', 'रीसेट'],
                    ] as const
                  ).map(([id, en, hi]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => applyFitPreset(id)}
                      className="flex cursor-pointer items-center gap-1 rounded-md border border-white/12 bg-black/30 px-2 py-1 text-[10px] font-medium text-slate-200 hover:border-white/35"
                    >
                      {id === 'reset' && <RotateCcw className="h-2.5 w-2.5" />}
                      <span>{isHi ? hi : en}</span>
                    </button>
                  ))}
                  <label className="ml-auto flex cursor-pointer items-center gap-1 text-[10px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={tryOnAutoCutout}
                      onChange={(e) => setTryOnAutoCutout(e.target.checked)}
                      className="accent-sky-400"
                    />
                    <Eraser className="h-3 w-3 text-sky-300" />
                    <span>{isHi ? 'ऑटो कटआउट' : 'BG Cutout'}</span>
                  </label>
                </div>

                {/* Sliders */}
                <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[10px] text-slate-300">
                  <label className="space-y-0.5">
                    <div className="flex justify-between">
                      <span>{isHi ? 'साइज़' : 'Scale'}</span>
                      <span className="font-mono text-slate-400">{Math.round(tryOnTransform.scale * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={35}
                      max={175}
                      value={Math.round(tryOnTransform.scale * 100)}
                      onChange={(e) => setTryOnTransform((p) => ({ ...p, scale: Number(e.target.value) / 100 }))}
                      className="h-1.5 w-full cursor-pointer accent-sky-400"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <div className="flex justify-between">
                      <span>{isHi ? 'झुकाव' : 'Rotate'}</span>
                      <span className="font-mono text-slate-400">{tryOnTransform.rotateDeg}°</span>
                    </div>
                    <input
                      type="range"
                      min={-30}
                      max={30}
                      value={tryOnTransform.rotateDeg}
                      onChange={(e) => setTryOnTransform((p) => ({ ...p, rotateDeg: Number(e.target.value) }))}
                      className="h-1.5 w-full cursor-pointer accent-sky-400"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <div className="flex justify-between">
                      <span>{isHi ? 'चमक' : 'Brightness'}</span>
                      <span className="font-mono text-slate-400">{tryOnTransform.brightness}%</span>
                    </div>
                    <input
                      type="range"
                      min={55}
                      max={145}
                      value={tryOnTransform.brightness}
                      onChange={(e) => setTryOnTransform((p) => ({ ...p, brightness: Number(e.target.value) }))}
                      className="h-1.5 w-full cursor-pointer accent-sky-400"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <div className="flex justify-between">
                      <span>{isHi ? 'अपारदर्शिता' : 'Opacity'}</span>
                      <span className="font-mono text-slate-400">{Math.round(tryOnTransform.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={100}
                      value={Math.round(tryOnTransform.opacity * 100)}
                      onChange={(e) => setTryOnTransform((p) => ({ ...p, opacity: Number(e.target.value) / 100 }))}
                      className="h-1.5 w-full cursor-pointer accent-sky-400"
                    />
                  </label>
                  {tryOnAutoCutout && (
                    <label className="col-span-2 space-y-0.5">
                      <div className="flex justify-between">
                        <span>{isHi ? 'कटआउट सफ़ाई (Tolerance)' : 'Cutout Cleanliness'}</span>
                        <span className="font-mono text-slate-400">{tryOnCutoutTolerance}</span>
                      </div>
                      <input
                        type="range"
                        min={14}
                        max={85}
                        value={tryOnCutoutTolerance}
                        onChange={(e) => setTryOnCutoutTolerance(Number(e.target.value))}
                        className="h-1.5 w-full cursor-pointer accent-sky-400"
                      />
                    </label>
                  )}
                </div>

                {/* Save / Apply Buttons */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={tryOnExporting}
                    onClick={() => void handleExportTryOn(false)}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.08] px-3 py-2 text-xs font-semibold text-white hover:border-white/45 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                    <span>{isHi ? 'PNG सेव करें' : 'Save PNG'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={dressLocked || tryOnExporting || !onApplyCompositePhoto}
                    onClick={() => void handleExportTryOn(true)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap ${
                      dressLocked || !onApplyCompositePhoto
                        ? 'cursor-not-allowed border border-amber-400/35 bg-amber-400/10 text-amber-200'
                        : 'cursor-pointer text-[#02050c] hover:opacity-95'
                    }`}
                    style={!dressLocked && onApplyCompositePhoto ? { backgroundColor: theme.accent } : undefined}
                  >
                    {dressLocked ? <Lock className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                    <span>{dressLocked ? (isHi ? 'Admin लॉक' : 'Admin Only') : (isHi ? 'मंच पर लगाएँ' : 'Apply to Stage')}</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right: Wardrobe Picker + Colour & Fabric Technology Controls */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {/* Dress Selection Card */}
          <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Shirt className="h-4 w-4" style={{ color: theme.accent }} />
                <span className="text-sm font-semibold text-white">
                  {isHi
                    ? `ड्रेस चुनें (${allOutfits.length} डिज़ाइन${customDresses.length > 0 ? ` · ${customDresses.length} कस्टम` : ''})`
                    : `Select Outfit to Swap (${allOutfits.length} Designs${customDresses.length > 0 ? ` · ${customDresses.length} Custom` : ''})`}
                </span>
              </div>

              <div className="flex rounded-lg border border-white/12 bg-black/30 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPickerTarget('swap')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                    pickerTarget === 'swap' ? 'bg-white/16 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {isHi ? 'नई ड्रेस' : 'Swap Dress'}
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTarget('base')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                    pickerTarget === 'base' ? 'bg-white/16 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {isHi ? 'मूल ड्रेस' : 'Base Dress'}
                </button>
              </div>
            </div>

            {/* Category filter */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px]">
                {(
                  [
                    { id: 'all', en: 'All', hi: 'सभी' },
                    { id: 'western', en: 'Western', hi: 'वेस्टर्न' },
                    { id: 'traditional', en: 'Traditional', hi: 'ट्रेडिशनल' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 font-medium transition-colors ${
                      category === cat.id
                        ? 'bg-white/12 text-white'
                        : 'border-white/10 text-slate-400 hover:border-white/30 hover:text-white'
                    }`}
                    style={category === cat.id ? { borderColor: theme.accent } : undefined}
                  >
                    {isHi ? cat.hi : cat.en}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onOpenDressGallery}
                className="cursor-pointer text-[11px] font-medium hover:underline"
                style={{ color: theme.accentSoft }}
              >
                {isHi ? '3D गैलरी खोलें →' : 'Open 3D Gallery →'}
              </button>
            </div>

            {/* Scrollable thumbnail grid */}
            <div className="grid max-h-[248px] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-6">
              {filteredDresses.map((preset) => {
                const isSelected =
                  pickerTarget === 'swap' ? preset.key === swapKey : preset.key === baseKey;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => {
                      if (pickerTarget === 'swap') {
                        setSwapKey(preset.key);
                        handleTriggerScanSwap();
                      } else {
                        setBaseKey(preset.key);
                      }
                    }}
                    className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border text-left transition-all ${
                      isSelected
                        ? 'border-sky-400 bg-white/12 ring-1 ring-sky-400/50'
                        : 'border-white/10 bg-[#02050c]/60 hover:border-white/35'
                    }`}
                    style={isSelected ? { borderColor: preset.accentHex } : undefined}
                  >
                    {preset.isCustom && (
                      <span
                        className="absolute left-1 top-1 z-10 rounded px-1 py-0.5 text-[8px] font-bold uppercase tracking-wide text-[#02050c]"
                        style={{ backgroundColor: preset.accentHex }}
                      >
                        {isHi ? 'नई' : 'New'}
                      </span>
                    )}
                    <div className="aspect-[3/4] w-full overflow-hidden">
                      <img
                        src={preset.imagePath}
                        alt={preset.labelEn}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <p className="truncate px-1.5 py-1 text-[10px] font-medium text-white">
                      {isHi ? preset.labelHi : preset.labelEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Real-Time Fabric Colour & Finish Technology */}
          <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <Palette className="h-4 w-4" style={{ color: theme.accent }} />
              <span className="text-sm font-semibold text-white">
                {isHi ? 'फ़ैब्रिक रंग और शाइन कंट्रोल' : 'Fabric Colour & Sheen Controls'}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {FABRIC_COLOR_SWATCHES.map((sw) => {
                const active = activeSwatchId === sw.id;
                return (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => handleSelectSwatch(sw)}
                    className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border p-2 transition-colors ${
                      active ? 'bg-white/12 text-white' : 'border-white/10 text-slate-400 hover:border-white/30'
                    }`}
                    style={active ? { borderColor: theme.accent } : undefined}
                  >
                    <span
                      className="h-5 w-5 rounded-full border border-white/40"
                      style={{ background: sw.swatch }}
                    />
                    <span className="max-w-full truncate text-[9px] font-medium">
                      {isHi ? sw.labelHi : sw.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <div className="flex justify-between">
                  <span>{isHi ? 'कपड़े का रंग (Hue)' : 'Dress Colour Hue'}</span>
                  <span className="font-mono text-[11px] text-slate-400">{hue}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={hue}
                  onChange={(e) => {
                    const nextHue = Number(e.target.value);
                    setActiveSwatchId('custom');
                    setHue(nextHue);
                    onShadeChange?.({ hue: nextHue, saturation });
                    scheduleShadeVortex();
                  }}
                  className="h-1.5 w-full cursor-pointer accent-sky-400"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <div className="flex justify-between">
                  <span>{isHi ? 'रंग गहराई (Saturation)' : 'Colour Richness'}</span>
                  <span className="font-mono text-[11px] text-slate-400">{saturation}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={saturation}
                  onChange={(e) => {
                    const nextSat = Number(e.target.value);
                    setActiveSwatchId('custom');
                    setSaturation(nextSat);
                    onShadeChange?.({ hue, saturation: nextSat });
                    scheduleShadeVortex();
                  }}
                  className="h-1.5 w-full cursor-pointer accent-sky-400"
                />
              </label>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-slate-400">
                {isHi ? 'फ़िनिश:' : 'Fabric Finish:'}
              </span>
              {FABRIC_FINISHES.map((fin) => {
                const active = finishId === fin.id;
                return (
                  <button
                    key={fin.id}
                    type="button"
                    onClick={() => {
                      setFinishId(fin.id);
                      onFinishChange?.(fin.id);
                      triggerVortex();
                    }}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active ? 'bg-white/14 text-white' : 'border-white/12 text-slate-400 hover:border-white/35 hover:text-white'
                    }`}
                    style={active ? { borderColor: theme.accent } : undefined}
                  >
                    {isHi ? fin.labelHi : fin.labelEn}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
