import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  AudioLines,
  Binary,
  BookmarkPlus,
  BookOpen,
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Frame,
  Gauge,
  Gift,
  Glasses,
  Globe,
  Heart,
  ImagePlus,
  Layers,
  Pause,
  Play,
  Scan,
  ScanLine,
  Shield,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  SunMedium,
  Volume2,
  VolumeX,
  Wand2,
  Zap,
} from 'lucide-react';
import { musicEngine } from './audio/musicEngine';
import { auth, testConnection } from './firebase';
import {
  checkIsCloudAdmin,
  deleteCustomDressFromCloud,
  deleteLiveCardFromCloud,
  deleteWishPageFromCloud,
  fetchCustomDressesFromCloud,
  fetchLiveCardsFromCloud,
  fetchPublicCloudConfig,
  fetchUserCardsFromCloud,
  fetchUserLooksFromCloud,
  fetchWishPagesFromCloud,
  publishPublicCloudConfig,
  pushCustomDressToCloud,
  pushLiveCardToCloud,
  pushUserCardToCloud,
  pushUserLookToCloud,
  pushWishPageToCloud,
  signInWithGoogleCloud,
  signOutCloud,
  type CloudUpiConfig,
} from './services/cloudSync';
import type { AdminVisualState } from './components/AdminConsoleModal';
import { AmbientEdgeGlow } from './components/AmbientEdgeGlow';
import { ClothSwapStudio } from './components/ClothSwapStudio';
import { FireworksCanvas, type FireworksCanvasHandle } from './components/FireworksCanvas';
import { GiftIntroOverlay } from './components/GiftIntroOverlay';
import { HologramStage } from './components/HologramStage';
import { HolographicSnowfall } from './components/HolographicSnowfall';
import { LightsSurpriseGiftsSection } from './components/LightsSurpriseGiftsSection';
import { LiveCardsGallery } from './components/LiveCardsGallery';
import { LookbookSection } from './components/LookbookSection';
import { MatrixNeonRain } from './components/MatrixNeonRain';
import { MusicConsole } from './components/MusicConsole';
import { HeaderMoreMenu } from './components/HeaderMoreMenu';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QrScannerModal } from './components/QrScannerModal';
import { VoiceGreetingControl } from './components/VoiceGreetingControl';
import type { VRStudioLaunchOptions } from './components/VRStudioImmersionModal';
import { WelcomeGirlsStudio } from './components/WelcomeGirlsStudio';
import { WishCardCreator } from './components/WishCardCreator';
import { WebCamGestureControl } from './components/WebCamGestureControl';
import { LaserChoreographyPanel, type LaserChoreographyConfig } from './components/LaserChoreographyPanel';
import type { ParsedQrPayload } from './utils/qrCardParser';
import {
  clampDressShade,
  DEFAULT_ADMIN_CONTROLS,
  DEFAULT_DRESS_SHADE,
  DEFAULT_LIVE_CARDS,
  DEFAULT_STUDIO_LIGHT,
  DEFAULT_WISH_PAGES,
  DRESS_PRESETS,
  getDressById,
  getFabricFinishById,
  getStageBackgroundById,
  HOLO_THEMES,
  STAGE_BACKGROUNDS,
  WISH_PRESETS,
  type AdminControlConfig,
  type AuraIntensity,
  type DressId,
  type DressShadeConfig,
  type FabricFinishId,
  type FestiveSymbolMode,
  type GreetingCardData,
  type HoloThemeId,
  type Language,
  type LiveGreetingCard,
  type NeonBorderConfig,
  type NeonBorderStyle,
  type SavedGreetingCard,
  type SavedLookPreset,
  type StageBackgroundId,
  type StudioLightConfig,
  type TrackId,
  type TrailShape,
  type WishCategory,
  type WishPage,
} from './types';
import {
  clearCustomBackgroundImage,
  compressBackgroundFileToDataUrl,
  deleteCustomDress,
  loadAllCustomDresses,
  loadCustomBackgroundImage,
  saveCustomBackgroundImage,
  saveCustomDress,
  sortCustomDresses,
  type CustomDressItem,
} from './utils/customDressStore';
import {
  clearCustomPhoto,
  loadSavedCustomPhoto,
  processCustomPhotoFile,
  saveCustomPhoto,
} from './utils/customPhoto';

// Opened only by a user action, and three of them pull in three.js, so they are
// kept out of the initial bundle.
const WebXRVRModal = lazy(() =>
  import('./components/WebXRVRModal').then((m) => ({ default: m.WebXRVRModal })),
);
const VRStudioImmersionModal = lazy(() =>
  import('./components/VRStudioImmersionModal').then((m) => ({ default: m.VRStudioImmersionModal })),
);
const DressShowcaseModal = lazy(() =>
  import('./components/DressShowcaseModal').then((m) => ({ default: m.DressShowcaseModal })),
);
const AdminConsoleModal = lazy(() =>
  import('./components/AdminConsoleModal').then((m) => ({ default: m.AdminConsoleModal })),
);

function computeTargetYear(): number {
  const now = new Date();
  // Celebrate the current year on Jan 1–2; otherwise count down to next Jan 1
  if (now.getMonth() === 0 && now.getDate() <= 2) {
    return now.getFullYear();
  }
  return now.getFullYear() + 1;
}

interface TimeRemaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  arrived: boolean;
}

function getTimeRemaining(targetYear: number): TimeRemaining {
  const target = new Date(targetYear, 0, 1, 0, 0, 0, 0).getTime();
  const diff = target - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, arrived: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, arrived: false };
}

function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

const LANG_CHOICE_STORAGE_KEY = 'holo-lang-choice';

function loadInitialCard(): GreetingCardData {
  const defaults: GreetingCardData = {
    recipient: '',
    sender: '',
    message: WISH_PRESETS[0].bodyEn,
    theme: 'sapphire',
    lang: 'en',
    dress: 'sapphire',
    dressShade: { ...DEFAULT_DRESS_SHADE },
  };

  if (typeof window === 'undefined') return defaults;

  try {
    const params = new URLSearchParams(window.location.search);
    const paramLang = params.get('lang') === 'hi' ? 'hi' : params.get('lang') === 'en' ? 'en' : null;
    const paramTheme = params.get('theme') as HoloThemeId | null;
    const validTheme: HoloThemeId =
      paramTheme && paramTheme in HOLO_THEMES ? paramTheme : defaults.theme;
    const paramDress = params.get('dress') as DressId | null;
    const isValidDress = (id?: string | null): id is DressId =>
      Boolean(id && DRESS_PRESETS.some((d) => d.id === id));

    const savedRaw = window.localStorage.getItem('holo-new-year-card');
    const saved = savedRaw ? (JSON.parse(savedRaw) as Partial<GreetingCardData>) : {};

    const hasShadeParams = params.has('hue') || params.has('sat');
    const resolvedShade: DressShadeConfig = hasShadeParams
      ? clampDressShade({
          hue: params.has('hue') ? Number(params.get('hue')) : 0,
          saturation: params.has('sat') ? Number(params.get('sat')) : 100,
        })
      : params.has('dress')
        ? { ...DEFAULT_DRESS_SHADE }
        : clampDressShade(saved.dressShade);

    // `saved.lang` is auto-persisted card state, not a choice, so it cannot
    // override the default language. Only the toggle records a real choice.
    const chosenLang = window.localStorage.getItem(LANG_CHOICE_STORAGE_KEY);
    const lang: Language =
      paramLang ?? (chosenLang === 'hi' || chosenLang === 'en' ? chosenLang : defaults.lang);

    // A saved message that is still one of the stock preset bodies is not user
    // content, so re-derive it in the active language instead of keeping the
    // previous default.
    const stockMessages = [WISH_PRESETS[0].bodyEn, WISH_PRESETS[0].bodyHi];
    const customMessage =
      saved.message && !stockMessages.includes(saved.message) ? saved.message : null;
    const defaultMessage = lang === 'hi' ? WISH_PRESETS[0].bodyHi : WISH_PRESETS[0].bodyEn;

    return {
      recipient: params.get('to') ?? saved.recipient ?? '',
      sender: params.get('from') ?? saved.sender ?? '',
      message: params.get('msg') ?? customMessage ?? defaultMessage,
      theme: paramTheme && paramTheme in HOLO_THEMES ? validTheme : saved.theme && saved.theme in HOLO_THEMES ? saved.theme : 'sapphire',
      lang,
      dress: isValidDress(paramDress)
        ? paramDress
        : isValidDress(saved.dress)
          ? saved.dress
          : 'sapphire',
      dressShade: resolvedShade,
      fabricFinish:
        saved.fabricFinish === 'satin' ||
        saved.fabricFinish === 'velvet' ||
        saved.fabricFinish === 'prism'
          ? saved.fabricFinish
          : 'sequin',
    };
  } catch {
    return defaults;
  }
}

const STUDIO_LIGHT_STORAGE_KEY = 'holo-studio-light-v1';
const LOOKBOOK_STORAGE_KEY = 'holo-saved-lookbook-v1';

function loadInitialStudioLight(): StudioLightConfig {
  if (typeof window === 'undefined') return DEFAULT_STUDIO_LIGHT;
  try {
    const raw = window.localStorage.getItem(STUDIO_LIGHT_STORAGE_KEY);
    if (!raw) return DEFAULT_STUDIO_LIGHT;
    const p = JSON.parse(raw) as Partial<StudioLightConfig>;
    return {
      azimuth: Number.isFinite(p.azimuth) ? Math.max(-180, Math.min(180, Number(p.azimuth))) : DEFAULT_STUDIO_LIGHT.azimuth,
      elevation: Number.isFinite(p.elevation) ? Math.max(10, Math.min(85, Number(p.elevation))) : DEFAULT_STUDIO_LIGHT.elevation,
      intensity: Number.isFinite(p.intensity) ? Math.max(0, Math.min(150, Number(p.intensity))) : DEFAULT_STUDIO_LIGHT.intensity,
      keyHex: typeof p.keyHex === 'string' && /^#[0-9a-f]{6}$/i.test(p.keyHex) ? p.keyHex : DEFAULT_STUDIO_LIGHT.keyHex,
      rimHex: typeof p.rimHex === 'string' && /^#[0-9a-f]{6}$/i.test(p.rimHex) ? p.rimHex : DEFAULT_STUDIO_LIGHT.rimHex,
      autoSweep: Boolean(p.autoSweep),
    };
  } catch {
    return DEFAULT_STUDIO_LIGHT;
  }
}

function loadInitialSavedLooks(): SavedLookPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOOKBOOK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedLookPreset[]).slice(0, 24) : [];
  } catch {
    return [];
  }
}

const SAVED_CARDS_STORAGE_KEY = 'holo-saved-cards-v1';
const WISH_PAGES_STORAGE_KEY = 'holo-wish-pages-v1';
const LIVE_CARDS_STORAGE_KEY = 'holo-live-cards-v1';
const ADMIN_CONTROLS_STORAGE_KEY = 'holo-admin-controls-v1';

function mergeDefaultLiveCards(list: LiveGreetingCard[]): LiveGreetingCard[] {
  const defaultById = new Map(DEFAULT_LIVE_CARDS.map((d) => [d.id, d]));
  const seenIds = new Set<string>();
  const hydrated = list.map((item) => {
    seenIds.add(item.id);
    const match = defaultById.get(item.id);
    if (!item.category && match?.category) {
      return { ...item, category: match.category };
    }
    return item;
  });
  const missingDefaults = DEFAULT_LIVE_CARDS.filter((d) => !seenIds.has(d.id));
  return [...hydrated, ...missingDefaults];
}

function loadInitialLiveCards(): LiveGreetingCard[] {
  if (typeof window === 'undefined') return DEFAULT_LIVE_CARDS;
  try {
    const raw = window.localStorage.getItem(LIVE_CARDS_STORAGE_KEY);
    if (!raw) return DEFAULT_LIVE_CARDS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return mergeDefaultLiveCards(parsed as LiveGreetingCard[]);
    }
    return DEFAULT_LIVE_CARDS;
  } catch {
    return DEFAULT_LIVE_CARDS;
  }
}

function loadInitialWishPages(): WishPage[] {
  if (typeof window === 'undefined') return DEFAULT_WISH_PAGES;
  try {
    const raw = window.localStorage.getItem(WISH_PAGES_STORAGE_KEY);
    if (!raw) return DEFAULT_WISH_PAGES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as WishPage[];
    }
    return DEFAULT_WISH_PAGES;
  } catch {
    return DEFAULT_WISH_PAGES;
  }
}

function loadInitialAdminControls(): AdminControlConfig {
  if (typeof window === 'undefined') return DEFAULT_ADMIN_CONTROLS;
  try {
    const params = new URLSearchParams(window.location.search);
    const bgParam = params.get('bg');
    const validBgParam = STAGE_BACKGROUNDS.some((b) => b.id === bgParam)
      ? (bgParam as StageBackgroundId)
      : null;

    const raw = window.localStorage.getItem(ADMIN_CONTROLS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<AdminControlConfig>) : {};
    const validSavedBg = STAGE_BACKGROUNDS.some((b) => b.id === parsed.backgroundId)
      ? (parsed.backgroundId as StageBackgroundId)
      : DEFAULT_ADMIN_CONTROLS.backgroundId;

    return {
      ...DEFAULT_ADMIN_CONTROLS,
      ...parsed,
      lockDress: typeof parsed.lockDress === 'boolean' ? parsed.lockDress : DEFAULT_ADMIN_CONTROLS.lockDress,
      removeBackground:
        typeof parsed.removeBackground === 'boolean'
          ? parsed.removeBackground
          : DEFAULT_ADMIN_CONTROLS.removeBackground,
      lockMusic: typeof parsed.lockMusic === 'boolean' ? parsed.lockMusic : DEFAULT_ADMIN_CONTROLS.lockMusic,
      lockReels: typeof parsed.lockReels === 'boolean' ? parsed.lockReels : DEFAULT_ADMIN_CONTROLS.lockReels,
      backgroundId: validBgParam ?? validSavedBg,
      customBgUrl:
        typeof parsed.customBgUrl === 'string' &&
        parsed.customBgUrl.trim().length <= 512 &&
        /^https:\/\/.+/i.test(parsed.customBgUrl.trim())
          ? parsed.customBgUrl.trim()
          : '',
    };
  } catch {
    return DEFAULT_ADMIN_CONTROLS;
  }
}

function loadInitialSavedCards(): SavedGreetingCard[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_CARDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedGreetingCard[]).slice(0, 30) : [];
  } catch {
    return [];
  }
}

const DEFAULT_NEON_BORDER: NeonBorderConfig = {
  style: 'pulse',
  color: 'theme',
  intensity: 'soft',
};

function loadInitialNeonBorder(): NeonBorderConfig {
  if (typeof window === 'undefined') return DEFAULT_NEON_BORDER;
  try {
    const raw = window.localStorage.getItem('holo-neon-border');
    if (!raw) return DEFAULT_NEON_BORDER;
    const parsed = JSON.parse(raw) as Partial<NeonBorderConfig>;
    const validStyles = ['off', 'pulse', 'prism', 'corners'];
    const validColors = ['theme', 'cyan', 'magenta', 'gold', 'emerald'];
    const validIntensities = ['soft', 'bright', 'ultra'];
    return {
      style: validStyles.includes(parsed.style ?? '') ? (parsed.style as NeonBorderStyle) : 'pulse',
      color: validColors.includes(parsed.color ?? '')
        ? (parsed.color as NeonBorderConfig['color'])
        : 'theme',
      intensity: validIntensities.includes(parsed.intensity ?? '')
        ? (parsed.intensity as NeonBorderConfig['intensity'])
        : 'bright',
    };
  } catch {
    return DEFAULT_NEON_BORDER;
  }
}

export default function App() {
  const targetYear = useMemo(() => computeTargetYear(), []);
  const fireworksRef = useRef<FireworksCanvasHandle | null>(null);

  const [card, setCard] = useState<GreetingCardData>(() => loadInitialCard());
  const [isPlaying, setIsPlaying] = useState(false);
  const [trackId, setTrackId] = useState<TrackId>('auld');
  const [volume, setVolume] = useState(0.65);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [autoFireworks, setAutoFireworks] = useState(true);
  const [scanlinesEnabled, setScanlinesEnabled] = useState(true);
  const [beamEnabled, setBeamEnabled] = useState(true);
  const [edgeGlowEnabled, setEdgeGlowEnabled] = useState(true);
  const [neonBorder, setNeonBorder] = useState<NeonBorderConfig>(() => loadInitialNeonBorder());
  const lastBorderStyleRef = useRef<Exclude<NeonBorderStyle, 'off'>>(
    neonBorder.style !== 'off' ? neonBorder.style : 'pulse'
  );
  const [chromaticEnabled, setChromaticEnabled] = useState(false);
  const [glitchEnabled, setGlitchEnabled] = useState(false);
  const [matrixRainEnabled, setMatrixRainEnabled] = useState(false);
  const [snowfallEnabled, setSnowfallEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem('holo-snowfall-enabled');
      if (saved === '0') return false;
      if (saved === '1') return true;
    } catch {
      // Ignore storage access errors
    }
    return true;
  });
  const [parallaxEnabled, setParallaxEnabled] = useState(true);
  const [spectrumEnabled, setSpectrumEnabled] = useState(true);
  const [fxSpeed, setFxSpeed] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    try {
      const saved = Number(window.localStorage.getItem('holo-fx-speed'));
      if (Number.isFinite(saved) && saved >= 0.25 && saved <= 2.5) return saved;
    } catch {
      // Ignore storage access errors
    }
    return 1;
  });
  const [auraIntensity, setAuraIntensity] = useState<AuraIntensity>('balanced');
  const [symbolMode, setSymbolMode] = useState<FestiveSymbolMode>('all');
  const [trailShape, setTrailShape] = useState<TrailShape>(() => {
    if (typeof window === 'undefined') return 'sparks';
    try {
      const saved = window.localStorage.getItem('holo-trail-shape');
      if (saved === 'stars' || saved === 'hearts' || saved === 'sparks') return saved;
    } catch {
      // Ignore storage access errors
    }
    return 'sparks';
  });
  const [audioReactive, setAudioReactive] = useState(true);
  const stageGridRef = useRef<HTMLDivElement | null>(null);
  const heroCopyRef = useRef<HTMLDivElement | null>(null);
  const parallaxRef = useRef(parallaxEnabled);
  parallaxRef.current = parallaxEnabled;
  const [audioEnergy, setAudioEnergy] = useState(0);
  const [speakingEnergy, setSpeakingEnergy] = useState(0);
  const [showGiftIntro, setShowGiftIntro] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const giftParam = params.get('gift');
    if (giftParam === '1') return true;
    if (giftParam === '0') return false;
    return Boolean(params.get('page')?.trim());
  });
  const [fromGiftParam, setFromGiftParam] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('gift') === '1';
  });
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [showVRMode, setShowVRMode] = useState(false);
  const [showLaserStudio, setShowLaserStudio] = useState(false);
  const [vrOverrideImage, setVrOverrideImage] = useState<string | null>(null);
  const [showVRStudio, setShowVRStudio] = useState(false);
  const [vrStudioOptions, setVrStudioOptions] = useState<VRStudioLaunchOptions | null>(null);
  const [showDressGallery, setShowDressGallery] = useState(false);
  const [showAdmin, setShowAdmin] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('admin') === '1';
  });
  const [liteMode, setLiteMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('holo-lite-mode-v1') === '1';
    } catch {
      return false;
    }
  });
  const savedFxBeforeLiteRef = useRef<{
    snowfallEnabled: boolean;
    matrixRainEnabled: boolean;
    parallaxEnabled: boolean;
    chromaticEnabled: boolean;
    glitchEnabled: boolean;
    spectrumEnabled: boolean;
    autoFireworks: boolean;
  } | null>(null);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [isCloudAdmin, setIsCloudAdmin] = useState(false);
  const [localAdminUnlocked, setLocalAdminUnlocked] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudMessage, setCloudMessage] = useState<string | null>(null);
  const [wishPages, setWishPages] = useState<WishPage[]>(() => loadInitialWishPages());
  const [liveCards, setLiveCards] = useState<LiveGreetingCard[]>(() => loadInitialLiveCards());
  const [customDresses, setCustomDresses] = useState<CustomDressItem[]>([]);
  const [customBgImageUrl, setCustomBgImageUrl] = useState<string | null>(null);
  const [dedicatedPageSlug, setDedicatedPageSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('page')?.trim().toLowerCase();
    return raw || null;
  });
  const [adminControls, setAdminControls] = useState<AdminControlConfig>(() => loadInitialAdminControls());
  const [activeWishPageId, setActiveWishPageId] = useState<string>(() => {
    const initialPages = loadInitialWishPages();
    const initialControls = loadInitialAdminControls();
    if (typeof window !== 'undefined') {
      const slugParam = new URLSearchParams(window.location.search).get('page')?.trim().toLowerCase();
      if (slugParam) {
        const match = initialPages.find((p) => p.slug.toLowerCase() === slugParam);
        if (match) return match.id;
      }
    }
    return initialPages.some((p) => p.id === initialControls.activeWishPageId)
      ? initialControls.activeWishPageId
      : initialPages[0]?.id ?? DEFAULT_WISH_PAGES[0].id;
  });
  const [studioTab, setStudioTab] = useState<'cloths' | 'hosts' | 'lookbook' | 'gifts'>('cloths');
  const [wishCategory, setWishCategory] = useState<WishCategory>('all');
  const [customTrackName, setCustomTrackName] = useState<string | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [studioLight, setStudioLight] = useState<StudioLightConfig>(() => loadInitialStudioLight());
  const [laserColor, setLaserColor] = useState<string>(() => {
    try {
      return window.localStorage.getItem('holo-laser-color') || '#38bdf8';
    } catch {
      return '#38bdf8';
    }
  });
  const [strobeFrequency, setStrobeFrequency] = useState<number>(() => {
    try {
      return Number(window.localStorage.getItem('holo-strobe-freq') || '0');
    } catch {
      return 0;
    }
  });
  const [savedLooks, setSavedLooks] = useState<SavedLookPreset[]>(() => loadInitialSavedLooks());
  const [savedCards, setSavedCards] = useState<SavedGreetingCard[]>(() => loadInitialSavedCards());
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string | null>(() => loadSavedCustomPhoto());
  const [heroSavedFlash, setHeroSavedFlash] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem('holo-laser-color', laserColor);
    } catch {}
  }, [laserColor]);

  useEffect(() => {
    try {
      window.localStorage.setItem('holo-strobe-freq', String(strobeFrequency));
    } catch {}
  }, [strobeFrequency]);

  const [timeLeft, setTimeLeft] = useState<TimeRemaining>(() => getTimeRemaining(targetYear));
  const [previewSeconds, setPreviewSeconds] = useState<number | null>(null);
  const [finaleActive, setFinaleActive] = useState(false);

  const activeWishPage = useMemo(
    () => wishPages.find((p) => p.id === activeWishPageId) ?? wishPages[0] ?? DEFAULT_WISH_PAGES[0],
    [wishPages, activeWishPageId]
  );
  const dedicatedWishPage = useMemo(
    () =>
      dedicatedPageSlug
        ? wishPages.find((p) => p.slug.toLowerCase() === dedicatedPageSlug) ?? null
        : null,
    [wishPages, dedicatedPageSlug]
  );
  const effectiveThemeId: HoloThemeId =
    dedicatedWishPage?.themeId && dedicatedWishPage.themeId in HOLO_THEMES
      ? dedicatedWishPage.themeId
      : card.theme;
  const effectiveBackgroundId: StageBackgroundId =
    dedicatedWishPage?.backgroundId ?? adminControls.backgroundId;
  const effectiveBgImageUrl =
    customBgImageUrl ||
    (adminControls.customBgUrl && /^https:\/\/.+/i.test(adminControls.customBgUrl)
      ? adminControls.customBgUrl
      : null);
  const theme = HOLO_THEMES[effectiveThemeId] ?? HOLO_THEMES.sapphire;
  const stageBg = getStageBackgroundById(effectiveBackgroundId);
  const isHi = card.lang === 'hi';
  const isAdminSession = isCloudAdmin || localAdminUnlocked;
  const dressLocked = adminControls.lockDress && !isAdminSession;
  const musicLocked = adminControls.lockMusic && !isAdminSession;
  const reelsLocked = adminControls.lockReels && !isAdminSession;
  const activeWishes = activeWishPage.wishes.length > 0 ? activeWishPage.wishes : WISH_PRESETS;

  // Persist greeting preferences quietly in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem('holo-new-year-card', JSON.stringify(card));
    } catch {
      // Ignore storage quota issues
    }
    document.documentElement.lang = card.lang;
    document.documentElement.style.setProperty('--holo-accent', theme.accent);
    document.documentElement.style.setProperty('--holo-secondary', theme.secondary);
  }, [card, theme]);

  // Persist mouse trail shape choice
  useEffect(() => {
    try {
      window.localStorage.setItem('holo-trail-shape', trailShape);
    } catch {
      // Ignore storage access errors
    }
  }, [trailShape]);

  // Persist winter snowfall overlay toggle
  useEffect(() => {
    try {
      window.localStorage.setItem('holo-snowfall-enabled', snowfallEnabled ? '1' : '0');
    } catch {
      // Ignore storage access errors
    }
  }, [snowfallEnabled]);

  // Persist neon border glow customization cleanly in localStorage
  useEffect(() => {
    if (neonBorder.style !== 'off') {
      lastBorderStyleRef.current = neonBorder.style;
    }
    try {
      window.localStorage.setItem('holo-neon-border', JSON.stringify(neonBorder));
    } catch {
      // Ignore storage quota issues
    }
  }, [neonBorder]);

  useEffect(() => {
    try {
      window.localStorage.setItem('holo-fx-speed', String(fxSpeed));
    } catch {
      // Ignore storage quota issues
    }
  }, [fxSpeed]);

  const handleToggleNeonBorder = useCallback(() => {
    setNeonBorder((prev) => ({
      ...prev,
      style: prev.style === 'off' ? lastBorderStyleRef.current : 'off',
    }));
  }, []);

  const handleSelectDress = useCallback((id: DressId) => {
    if (dressLocked) return;
    setCustomPhotoUrl(null);
    clearCustomPhoto();
    setCard((prev) => {
      if (prev.dress === id) return prev;
      musicEngine.playDressChangeShimmer();
      return { ...prev, dress: id };
    });
  }, [dressLocked]);

  const handleMatchTheme = useCallback((themeId: HoloThemeId) => {
    setCard((prev) => ({ ...prev, theme: themeId }));
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STUDIO_LIGHT_STORAGE_KEY, JSON.stringify(studioLight));
    } catch {
      // Ignore storage quota issues
    }
  }, [studioLight]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LOOKBOOK_STORAGE_KEY, JSON.stringify(savedLooks));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedLooks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_CARDS_STORAGE_KEY, JSON.stringify(savedCards));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedCards]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WISH_PAGES_STORAGE_KEY, JSON.stringify(wishPages));
    } catch {
      // Ignore storage quota issues
    }
  }, [wishPages]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ADMIN_CONTROLS_STORAGE_KEY, JSON.stringify(adminControls));
    } catch {
      // Ignore storage quota issues
    }
  }, [adminControls]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LIVE_CARDS_STORAGE_KEY, JSON.stringify(liveCards));
    } catch {
      // Ignore storage quota issues
    }
  }, [liveCards]);

  useEffect(() => {
    void loadAllCustomDresses().then((list) => {
      if (list.length > 0) {
        setCustomDresses((prev) => {
          const map = new Map<string, CustomDressItem>();
          for (const d of [...prev, ...list]) map.set(d.id, d);
          return sortCustomDresses(Array.from(map.values()));
        });
      }
    });
    void loadCustomBackgroundImage().then((bgUrl) => {
      if (bgUrl) setCustomBgImageUrl(bgUrl);
    });
  }, []);

  const handleAddCustomDress = useCallback(async (item: CustomDressItem) => {
    let finalItem = item;
    if (cloudUser && isCloudAdmin) {
      setCloudBusy(true);
      try {
        finalItem = await pushCustomDressToCloud(item);
        setCloudMessage(
          card.lang === 'hi'
            ? `"${item.labelHi}" सभी डिवाइस पर सिंक हो गई!`
            : `Synced "${item.labelEn}" across devices!`
        );
      } catch (err) {
        setCloudMessage(
          err instanceof Error
            ? err.message
            : card.lang === 'hi'
              ? 'क्लाउड सिंक नहीं हो पाया (डिवाइस पर सेव है)'
              : 'Saved locally (cloud sync failed)'
        );
      } finally {
        setCloudBusy(false);
      }
    }
    await saveCustomDress(finalItem);
    setCustomDresses((prev) => sortCustomDresses([finalItem, ...prev.filter((d) => d.id !== finalItem.id)]));
  }, [cloudUser, isCloudAdmin, card.lang]);

  const handleUpdateCustomDress = useCallback(async (item: CustomDressItem) => {
    let finalItem = item;
    if (cloudUser && isCloudAdmin) {
      setCloudBusy(true);
      try {
        finalItem = await pushCustomDressToCloud(item);
        setCloudMessage(
          card.lang === 'hi'
            ? `"${item.labelHi}" अपडेट व क्लाउड पर सिंक हो गई!`
            : `Updated & synced "${item.labelEn}"!`
        );
      } catch (err) {
        setCloudMessage(
          err instanceof Error
            ? err.message
            : card.lang === 'hi'
              ? 'डिवाइस पर अपडेट हुआ (क्लाउड सिंक असफल)'
              : 'Updated locally (cloud sync failed)'
        );
      } finally {
        setCloudBusy(false);
      }
    }
    await saveCustomDress(finalItem);
    setCustomDresses((prev) =>
      sortCustomDresses(prev.map((d) => (d.id === finalItem.id ? finalItem : d)))
    );
  }, [cloudUser, isCloudAdmin, card.lang]);

  const handleReorderCustomDresses = useCallback(async (next: CustomDressItem[]) => {
    const indexed = next.map((d, i) => ({ ...d, sortOrder: i }));
    setCustomDresses(indexed);
    await Promise.all(indexed.map((d) => saveCustomDress(d)));
    if (cloudUser && isCloudAdmin) {
      setCloudBusy(true);
      try {
        await Promise.all(
          indexed.map((d) =>
            pushCustomDressToCloud(d).catch(() => d)
          )
        );
        setCloudMessage(
          card.lang === 'hi' ? 'ड्रेस क्रम क्लाउड पर सिंक हो गया!' : 'Dress order synced across devices!'
        );
      } finally {
        setCloudBusy(false);
      }
    }
  }, [cloudUser, isCloudAdmin, card.lang]);

  const handleDeleteCustomDress = useCallback(async (id: string) => {
    await deleteCustomDress(id);
    setCustomDresses((prev) => prev.filter((d) => d.id !== id));
    if (cloudUser && isCloudAdmin) {
      try {
        await deleteCustomDressFromCloud(id);
      } catch {
        // Ignore cloud delete error when offline
      }
    }
  }, [cloudUser, isCloudAdmin]);

  const handleSyncAllDressesToCloud = useCallback(async () => {
    if (!cloudUser || !isCloudAdmin) return;
    setCloudBusy(true);
    let syncedCount = 0;
    try {
      const updated = await Promise.all(
        customDresses.map(async (d) => {
          if (d.cloudSynced) return d;
          try {
            const pushed = await pushCustomDressToCloud(d);
            await saveCustomDress(pushed);
            syncedCount += 1;
            return pushed;
          } catch {
            return d;
          }
        })
      );
      setCustomDresses(updated);
      setCloudMessage(
        card.lang === 'hi'
          ? `${syncedCount} ड्रेस क्लाउड पर सिंक हो गईं!`
          : `Synced ${syncedCount} custom dresses to cloud!`
      );
    } finally {
      setCloudBusy(false);
    }
  }, [cloudUser, isCloudAdmin, customDresses, card.lang]);

  const handleUploadCustomBg = useCallback(async (file: File) => {
    const dataUrl = await compressBackgroundFileToDataUrl(file, 1600);
    await saveCustomBackgroundImage(dataUrl);
    setCustomBgImageUrl(dataUrl);
  }, []);

  const handleClearCustomBg = useCallback(async () => {
    await clearCustomBackgroundImage();
    setCustomBgImageUrl(null);
  }, []);

  const handleApplyCustomDress = useCallback(
    (item: CustomDressItem, shade?: DressShadeConfig, finish?: FabricFinishId) => {
      setCustomPhotoUrl(item.imageDataUrl);
      saveCustomPhoto(item.imageDataUrl);
      if (shade || finish) {
        setCard((prev) => ({
          ...prev,
          ...(shade ? { dressShade: clampDressShade(shade) } : {}),
          ...(finish ? { fabricFinish: finish } : {}),
        }));
      }
      musicEngine.playDressChangeShimmer();
      fireworksRef.current?.launchSalvo(2);
    },
    []
  );

  const handleExitDedicatedPage = useCallback(() => {
    setDedicatedPageSlug(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('page');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const handleLoadLiveCardToStage = useCallback((lc: LiveGreetingCard) => {
    setCustomPhotoUrl(null);
    clearCustomPhoto();
    setCard((prev) => ({
      ...prev,
      recipient: lc.recipient,
      sender: lc.sender,
      message: lc.message,
      theme: lc.theme,
      dress: lc.dressId,
      lang: lc.lang,
    }));
    setAdminControls((prev) => ({ ...prev, backgroundId: lc.backgroundId }));
    musicEngine.playDressChangeShimmer();
    fireworksRef.current?.launchSalvo(4);
    document.getElementById('stage')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleOpenLiveCardAsGift = useCallback((lc: LiveGreetingCard) => {
    setCustomPhotoUrl(null);
    clearCustomPhoto();
    setCard((prev) => ({
      ...prev,
      recipient: lc.recipient,
      sender: lc.sender,
      message: lc.message,
      theme: lc.theme,
      dress: lc.dressId,
      lang: lc.lang,
    }));
    setAdminControls((prev) => ({ ...prev, backgroundId: lc.backgroundId }));
    setDedicatedPageSlug(null);
    setFromGiftParam(true);
    setShowGiftIntro(true);
    document.getElementById('stage')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleOpenScannedQr = useCallback(
    (payload: Extract<ParsedQrPayload, { kind: 'greeting-card' | 'wish-page' }>) => {
      setCustomPhotoUrl(null);
      clearCustomPhoto();
      setCard(payload.card);
      const nextBg = payload.backgroundId;
      if (nextBg) {
        setAdminControls((prev) => ({ ...prev, backgroundId: nextBg }));
      }

      if (payload.kind === 'wish-page') {
        setDedicatedPageSlug(payload.pageSlug);
        if (payload.matchedPage) {
          setActiveWishPageId(payload.matchedPage.id);
        }
        setFromGiftParam(false);
      } else {
        setDedicatedPageSlug(null);
        setFromGiftParam(payload.giftIntro);
      }

      if (typeof window !== 'undefined' && payload.querySearch) {
        window.history.replaceState(null, '', payload.querySearch);
      }

      setShowQrScanner(false);
      if (payload.giftIntro) {
        setShowGiftIntro(true);
      } else {
        musicEngine.playMidnightChime();
        fireworksRef.current?.launchSalvo(6);
        fireworksRef.current?.launchWordBurst(payload.card.recipient.trim() || String(targetYear));
      }
      document.getElementById('stage')?.scrollIntoView({ behavior: 'smooth' });
    },
    [targetYear]
  );

  const handleUpdateAdminControls = useCallback((patch: Partial<AdminControlConfig>) => {
    setAdminControls((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleApplyCustomPhotoDataUrl = useCallback((dataUrl: string) => {
    setCustomPhotoUrl(dataUrl);
    saveCustomPhoto(dataUrl);
    musicEngine.playDressChangeShimmer();
    fireworksRef.current?.launchSalvo(2);
  }, []);

  const handleUploadCustomPhoto = useCallback(async (file: File) => {
    if (dressLocked) return;
    try {
      const dataUrl = await processCustomPhotoFile(file);
      setCustomPhotoUrl(dataUrl);
      saveCustomPhoto(dataUrl);
      musicEngine.playDressChangeShimmer();
      fireworksRef.current?.launchSalvo(3);
    } catch {
      // Ignore invalid/unreadable files gracefully
    }
  }, [dressLocked]);

  const handleClearCustomPhoto = useCallback(() => {
    if (dressLocked) return;
    setCustomPhotoUrl(null);
    clearCustomPhoto();
    musicEngine.playDressChangeShimmer();
  }, [dressLocked]);

  const handleSaveCurrentCard = useCallback(() => {
    const entry: SavedGreetingCard = {
      id: `card-${Date.now()}`,
      card: {
        ...card,
        dressShade: clampDressShade(card.dressShade),
      },
      createdAt: Date.now(),
    };
    setSavedCards((prev) => [entry, ...prev].slice(0, 30));
    musicEngine.playMidnightChime();
    fireworksRef.current?.launchSalvo(2);
  }, [card]);

  const handleLoadSavedCard = useCallback((entry: SavedGreetingCard) => {
    setCard({
      ...entry.card,
      dressShade: clampDressShade(entry.card.dressShade),
    });
    musicEngine.playDressChangeShimmer();
    fireworksRef.current?.launchSalvo(3);
    document.getElementById('stage')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleDeleteSavedCard = useCallback((id: string) => {
    setSavedCards((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleClearAllLooks = useCallback(() => {
    setSavedLooks([]);
  }, []);

  const handleClearAllCards = useCallback(() => {
    setSavedCards([]);
  }, []);

  const handleUpdateVisual = useCallback((patch: Partial<AdminVisualState>) => {
    if (patch.scanlinesEnabled !== undefined) setScanlinesEnabled(patch.scanlinesEnabled);
    if (patch.beamEnabled !== undefined) setBeamEnabled(patch.beamEnabled);
    if (patch.edgeGlowEnabled !== undefined) setEdgeGlowEnabled(patch.edgeGlowEnabled);
    if (patch.chromaticEnabled !== undefined) setChromaticEnabled(patch.chromaticEnabled);
    if (patch.glitchEnabled !== undefined) setGlitchEnabled(patch.glitchEnabled);
    if (patch.matrixRainEnabled !== undefined) setMatrixRainEnabled(patch.matrixRainEnabled);
    if (patch.snowfallEnabled !== undefined) setSnowfallEnabled(patch.snowfallEnabled);
    if (patch.parallaxEnabled !== undefined) setParallaxEnabled(patch.parallaxEnabled);
    if (patch.spectrumEnabled !== undefined) setSpectrumEnabled(patch.spectrumEnabled);
    if (patch.autoFireworks !== undefined) setAutoFireworks(patch.autoFireworks);
    if (patch.sfxEnabled !== undefined) {
      setSfxEnabled(patch.sfxEnabled);
      musicEngine.setSfxEnabled(patch.sfxEnabled);
    }
    if (patch.audioReactive !== undefined) setAudioReactive(patch.audioReactive);
    if (patch.auraIntensity !== undefined) setAuraIntensity(patch.auraIntensity);
    if (patch.symbolMode !== undefined) setSymbolMode(patch.symbolMode);
    if (patch.trailShape !== undefined) setTrailShape(patch.trailShape);
    if (patch.fxSpeed !== undefined && Number.isFinite(patch.fxSpeed)) {
      setFxSpeed(Math.max(0.25, Math.min(2.5, patch.fxSpeed)));
    }
    if (patch.neonBorder !== undefined) setNeonBorder(patch.neonBorder);
  }, []);

  const handleImportBackup = useCallback(
    (payload: {
      card?: GreetingCardData;
      studioLight?: StudioLightConfig;
      savedLooks?: SavedLookPreset[];
      savedCards?: SavedGreetingCard[];
      visualState?: Partial<AdminVisualState>;
      wishPages?: WishPage[];
      liveCards?: LiveGreetingCard[];
      adminControls?: AdminControlConfig;
    }) => {
      if (payload.card && typeof payload.card === 'object') {
        const incoming = payload.card;
        const validTheme: HoloThemeId =
          incoming.theme && incoming.theme in HOLO_THEMES ? incoming.theme : 'sapphire';
        const validDress: DressId =
          incoming.dress && DRESS_PRESETS.some((d) => d.id === incoming.dress)
            ? incoming.dress
            : 'sapphire';
        const validFinish: FabricFinishId =
          incoming.fabricFinish === 'satin' ||
          incoming.fabricFinish === 'velvet' ||
          incoming.fabricFinish === 'prism'
            ? incoming.fabricFinish
            : 'sequin';
        setCard({
          recipient: typeof incoming.recipient === 'string' ? incoming.recipient : '',
          sender: typeof incoming.sender === 'string' ? incoming.sender : '',
          message: typeof incoming.message === 'string' ? incoming.message : '',
          theme: validTheme,
          lang: incoming.lang === 'en' ? 'en' : 'hi',
          dress: validDress,
          dressShade: clampDressShade(incoming.dressShade),
          fabricFinish: validFinish,
        });
      }

      if (payload.studioLight && typeof payload.studioLight === 'object') {
        const l = payload.studioLight;
        setStudioLight({
          azimuth: Number.isFinite(l.azimuth)
            ? Math.max(-180, Math.min(180, Number(l.azimuth)))
            : DEFAULT_STUDIO_LIGHT.azimuth,
          elevation: Number.isFinite(l.elevation)
            ? Math.max(10, Math.min(85, Number(l.elevation)))
            : DEFAULT_STUDIO_LIGHT.elevation,
          intensity: Number.isFinite(l.intensity)
            ? Math.max(0, Math.min(150, Number(l.intensity)))
            : DEFAULT_STUDIO_LIGHT.intensity,
          keyHex:
            typeof l.keyHex === 'string' && /^#[0-9a-f]{6}$/i.test(l.keyHex)
              ? l.keyHex
              : DEFAULT_STUDIO_LIGHT.keyHex,
          rimHex:
            typeof l.rimHex === 'string' && /^#[0-9a-f]{6}$/i.test(l.rimHex)
              ? l.rimHex
              : DEFAULT_STUDIO_LIGHT.rimHex,
          autoSweep: Boolean(l.autoSweep),
        });
      }

      if (Array.isArray(payload.savedLooks)) {
        setSavedLooks(payload.savedLooks.slice(0, 24));
      }

      if (Array.isArray(payload.savedCards)) {
        setSavedCards(payload.savedCards.slice(0, 30));
      }

      if (payload.visualState && typeof payload.visualState === 'object') {
        handleUpdateVisual(payload.visualState);
      }

      if (Array.isArray(payload.wishPages) && payload.wishPages.length > 0) {
        setWishPages(payload.wishPages.slice(0, 20));
        setActiveWishPageId(payload.wishPages[0].id);
      }

      if (Array.isArray(payload.liveCards) && payload.liveCards.length > 0) {
        setLiveCards(payload.liveCards.slice(0, 24));
      }

      if (payload.adminControls && typeof payload.adminControls === 'object') {
        setAdminControls((prev) => ({ ...prev, ...payload.adminControls }));
      }

      musicEngine.playMidnightChime();
      fireworksRef.current?.launchSalvo(3);
    },
    [handleUpdateVisual]
  );

  const handleResetAll = useCallback(() => {
    try {
      [
        'holo-new-year-card',
        STUDIO_LIGHT_STORAGE_KEY,
        LOOKBOOK_STORAGE_KEY,
        SAVED_CARDS_STORAGE_KEY,
        WISH_PAGES_STORAGE_KEY,
        LIVE_CARDS_STORAGE_KEY,
        ADMIN_CONTROLS_STORAGE_KEY,
        'holo-custom-photo-v1',
        'holo-neon-border',
        'holo-snowfall-enabled',
        'holo-fx-speed',
        'holo-trail-shape',
        'holo-upi-config-v1',
      ].forEach((key) => window.localStorage.removeItem(key));
      window.dispatchEvent(new Event('holo-upi-updated'));
    } catch {
      // Ignore storage errors
    }
    setWishPages(DEFAULT_WISH_PAGES);
    setLiveCards(DEFAULT_LIVE_CARDS);
    setAdminControls(DEFAULT_ADMIN_CONTROLS);
    setActiveWishPageId(DEFAULT_WISH_PAGES[0].id);
    setCard({
      recipient: '',
      sender: '',
      message: WISH_PRESETS[0].bodyHi,
      theme: 'sapphire',
      lang: 'hi',
      dress: 'sapphire',
      dressShade: { ...DEFAULT_DRESS_SHADE },
      fabricFinish: 'sequin',
    });
    setStudioLight({ ...DEFAULT_STUDIO_LIGHT });
    setSavedLooks([]);
    setSavedCards([]);
    setCustomPhotoUrl(null);
    setScanlinesEnabled(true);
    setBeamEnabled(true);
    setEdgeGlowEnabled(true);
    setNeonBorder({ ...DEFAULT_NEON_BORDER });
    setChromaticEnabled(false);
    setGlitchEnabled(false);
    setMatrixRainEnabled(false);
    setSnowfallEnabled(true);
    setParallaxEnabled(true);
    setSpectrumEnabled(true);
    setFxSpeed(1);
    setAuraIntensity('balanced');
    setSymbolMode('all');
    setTrailShape('sparks');
    setAudioReactive(true);
    setAutoFireworks(true);
    setSfxEnabled(true);
    musicEngine.setSfxEnabled(true);
    fireworksRef.current?.launchSalvo(2);
  }, []);

  // Keyboard shortcut Ctrl+Shift+A / Cmd+Shift+A toggles the Admin Console
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setShowAdmin((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const adminVisualState = useMemo<AdminVisualState>(
    () => ({
      scanlinesEnabled,
      beamEnabled,
      edgeGlowEnabled,
      chromaticEnabled,
      glitchEnabled,
      matrixRainEnabled,
      snowfallEnabled,
      parallaxEnabled,
      spectrumEnabled,
      autoFireworks,
      sfxEnabled,
      audioReactive,
      auraIntensity,
      symbolMode,
      trailShape,
      fxSpeed,
      neonBorder,
    }),
    [
      scanlinesEnabled,
      beamEnabled,
      edgeGlowEnabled,
      chromaticEnabled,
      glitchEnabled,
      matrixRainEnabled,
      snowfallEnabled,
      parallaxEnabled,
      spectrumEnabled,
      autoFireworks,
      sfxEnabled,
      audioReactive,
      auraIntensity,
      symbolMode,
      trailShape,
      fxSpeed,
      neonBorder,
    ]
  );

  // Apply Lite Speed Mode attribute and persist preference
  useEffect(() => {
    if (liteMode) {
      document.documentElement.setAttribute('data-lite-mode', 'true');
    } else {
      document.documentElement.removeAttribute('data-lite-mode');
    }
    try {
      window.localStorage.setItem('holo-lite-mode-v1', liteMode ? '1' : '0');
    } catch {
      // ignore storage issues
    }
  }, [liteMode]);

  const handleToggleLiteMode = useCallback(() => {
    const next = !liteMode;
    if (next) {
      savedFxBeforeLiteRef.current = {
        snowfallEnabled,
        matrixRainEnabled,
        parallaxEnabled,
        chromaticEnabled,
        glitchEnabled,
        spectrumEnabled,
        autoFireworks,
      };
      setSnowfallEnabled(false);
      setMatrixRainEnabled(false);
      setParallaxEnabled(false);
      setChromaticEnabled(false);
      setGlitchEnabled(false);
      setSpectrumEnabled(false);
      setAutoFireworks(false);
    } else {
      const restore = savedFxBeforeLiteRef.current;
      setSnowfallEnabled(restore?.snowfallEnabled ?? true);
      setMatrixRainEnabled(restore?.matrixRainEnabled ?? false);
      setParallaxEnabled(restore?.parallaxEnabled ?? true);
      setChromaticEnabled(restore?.chromaticEnabled ?? false);
      setGlitchEnabled(restore?.glitchEnabled ?? false);
      setSpectrumEnabled(restore?.spectrumEnabled ?? true);
      setAutoFireworks(restore?.autoFireworks ?? true);
    }
    setLiteMode(next);
  }, [
    liteMode,
    snowfallEnabled,
    matrixRainEnabled,
    parallaxEnabled,
    chromaticEnabled,
    glitchEnabled,
    spectrumEnabled,
    autoFireworks,
  ]);

  // Apply cloud public config helper
  const applyCloudPublicPayload = useCallback(
    (payload: NonNullable<Awaited<ReturnType<typeof fetchPublicCloudConfig>>>, forceAll: boolean) => {
      const params = new URLSearchParams(window.location.search);
      const hasUrlOverride =
        !forceAll &&
        (params.has('to') ||
          params.has('from') ||
          params.has('msg') ||
          params.has('theme') ||
          params.has('dress'));

      if (!hasUrlOverride) {
        setCard((prev) => ({
          ...prev,
          ...payload.card,
          dressShade: payload.card.dressShade ?? prev.dressShade,
        }));
        setStudioLight(payload.studioLight);
      }

      if (payload.adminControls) {
        setAdminControls(payload.adminControls);
        if (payload.adminControls.lockMusic) {
          setTrackId(payload.adminControls.fixedTrackId);
          setVolume(payload.adminControls.fixedVolume);
          setSfxEnabled(payload.adminControls.fixedSfxEnabled);
          musicEngine.setVolume(payload.adminControls.fixedVolume);
          musicEngine.setSfxEnabled(payload.adminControls.fixedSfxEnabled);
        }
        const slugParam = params.get('page')?.trim().toLowerCase();
        if (!slugParam) {
          setActiveWishPageId(payload.adminControls.activeWishPageId);
        }
      }

      if (payload.upi.upiId) {
        try {
          window.localStorage.setItem('holo-upi-config-v1', JSON.stringify(payload.upi));
          window.dispatchEvent(new Event('holo-upi-updated'));
        } catch {
          // ignore
        }
      }
    },
    []
  );

  // Boot Firebase connection check, Auth listener, and one-time public config + wish pages load
  useEffect(() => {
    void testConnection();

    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      if (!user) {
        setIsCloudAdmin(false);
        return;
      }
      void checkIsCloudAdmin(user)
        .then((ok) => setIsCloudAdmin(ok))
        .catch(() => setIsCloudAdmin(false));
    });

    void fetchPublicCloudConfig().then((payload) => {
      if (payload) {
        applyCloudPublicPayload(payload, false);
      }
    });

    void fetchWishPagesFromCloud().then((pages) => {
      if (pages.length > 0) {
        setWishPages(pages);
        const slugParam = new URLSearchParams(window.location.search).get('page')?.trim().toLowerCase();
        if (slugParam) {
          const match = pages.find((p) => p.slug.toLowerCase() === slugParam);
          if (match) setActiveWishPageId(match.id);
        }
      }
    });

    void fetchLiveCardsFromCloud().then((cards) => {
      if (cards.length > 0) {
        const hasAnyCategory = cards.some((c) => Boolean(c.category));
        setLiveCards(
          hasAnyCategory || cards.length > 3
            ? cards.map((c) => {
                if (c.category) return c;
                const match = DEFAULT_LIVE_CARDS.find((d) => d.id === c.id);
                return match?.category ? { ...c, category: match.category } : c;
              })
            : mergeDefaultLiveCards(cards)
        );
      }
    });

    void fetchCustomDressesFromCloud().then((cloudDresses) => {
      if (cloudDresses.length > 0) {
        setCustomDresses((prev) => {
          const map = new Map<string, CustomDressItem>();
          for (const d of prev) map.set(d.id, d);
          for (const cd of cloudDresses) {
            map.set(cd.id, cd);
            void saveCustomDress(cd);
          }
          return sortCustomDresses(Array.from(map.values()));
        });
      }
    });

    return () => unsub();
  }, [applyCloudPublicPayload]);

  const handleCloudSignIn = useCallback(async () => {
    setCloudBusy(true);
    setCloudMessage(null);
    try {
      const user = await signInWithGoogleCloud();
      const admin = await checkIsCloudAdmin(user);
      setIsCloudAdmin(admin);
      setCloudMessage(
        card.lang === 'hi'
          ? `साइन इन सफल: ${user.email ?? ''}`
          : `Signed in as ${user.email ?? ''}`
      );
    } catch (err) {
      setCloudMessage(
        err instanceof Error
          ? err.message
          : card.lang === 'hi'
            ? 'साइन इन असफल रहा।'
            : 'Sign-in failed.'
      );
    } finally {
      setCloudBusy(false);
    }
  }, [card.lang]);

  const handleCloudSignOut = useCallback(async () => {
    setCloudBusy(true);
    setCloudMessage(null);
    try {
      await signOutCloud();
      setIsCloudAdmin(false);
      setCloudMessage(card.lang === 'hi' ? 'साइन आउट हो गया।' : 'Signed out.');
    } finally {
      setCloudBusy(false);
    }
  }, [card.lang]);

  const handlePublishCloud = useCallback(
    async (upi: CloudUpiConfig) => {
      setCloudBusy(true);
      setCloudMessage(null);
      try {
        await publishPublicCloudConfig(card, studioLight, upi, adminControls);
        try {
          window.localStorage.setItem('holo-upi-config-v1', JSON.stringify(upi));
          window.dispatchEvent(new Event('holo-upi-updated'));
        } catch {
          // ignore
        }
        setCloudMessage(
          card.lang === 'hi'
            ? 'लाइव क्लाउड पर पब्लिश हो गया! अब सभी डिवाइस पर यही दिखेगा।'
            : 'Published live! Visitors on all devices now see this config.'
        );
        fireworksRef.current?.launchSalvo(3);
      } catch (err) {
        setCloudMessage(
          err instanceof Error
            ? err.message
            : card.lang === 'hi'
              ? 'पब्लिश करने में त्रुटि।'
              : 'Could not publish to cloud.'
        );
      } finally {
        setCloudBusy(false);
      }
    },
    [card, studioLight, adminControls]
  );

  const handlePublishWishPage = useCallback(
    async (page: WishPage, isDefault: boolean) => {
      setCloudBusy(true);
      setCloudMessage(null);
      try {
        await pushWishPageToCloud(page, isDefault);
        setCloudMessage(
          card.lang === 'hi'
            ? `"${page.titleHi}" पेज लाइव पब्लिश हो गया!`
            : `"${page.titleEn}" page published live!`
        );
      } catch (err) {
        setCloudMessage(
          err instanceof Error
            ? err.message
            : card.lang === 'hi'
              ? 'पेज पब्लिश नहीं हो पाया।'
              : 'Could not publish wish page.'
        );
      } finally {
        setCloudBusy(false);
      }
    },
    [card.lang]
  );

  const handleDeleteWishPageCloud = useCallback(async (pageId: string) => {
    try {
      await deleteWishPageFromCloud(pageId);
    } catch {
      // Ignore if not signed in or offline
    }
  }, []);

  const handlePublishLiveCard = useCallback(
    async (lc: LiveGreetingCard) => {
      setCloudBusy(true);
      setCloudMessage(null);
      try {
        await pushLiveCardToCloud(lc);
        setCloudMessage(
          card.lang === 'hi'
            ? `"${lc.recipient || 'Live Card'}" लाइव पब्लिश हो गया!`
            : `"${lc.recipient || 'Live Card'}" published live!`
        );
      } catch (err) {
        setCloudMessage(
          err instanceof Error
            ? err.message
            : card.lang === 'hi'
              ? 'लाइव कार्ड पब्लिश नहीं हो पाया।'
              : 'Could not publish live card.'
        );
      } finally {
        setCloudBusy(false);
      }
    },
    [card.lang]
  );

  const handleDeleteLiveCardCloud = useCallback(async (id: string) => {
    try {
      await deleteLiveCardFromCloud(id);
    } catch {
      // Ignore offline/auth failures
    }
  }, []);

  const handlePullCloud = useCallback(async () => {
    setCloudBusy(true);
    setCloudMessage(null);
    try {
      const payload = await fetchPublicCloudConfig();
      if (payload) {
        applyCloudPublicPayload(payload, true);
        setCloudMessage(
          card.lang === 'hi'
            ? 'क्लाउड से लेटेस्ट सेटिंग्स लोड हो गईं।'
            : 'Loaded latest live config from cloud.'
        );
      } else {
        setCloudMessage(
          card.lang === 'hi'
            ? 'क्लाउड में अभी कोई लाइव सेटिंग सेव नहीं है।'
            : 'No published cloud config found yet.'
        );
      }
    } finally {
      setCloudBusy(false);
    }
  }, [applyCloudPublicPayload, card.lang]);

  const handleSyncUserLibrary = useCallback(async () => {
    if (!cloudUser) return;
    setCloudBusy(true);
    setCloudMessage(null);
    try {
      // Push local items up (bounded) then pull merged cloud lists
      await Promise.all([
        ...savedLooks.slice(0, 12).map((l) => pushUserLookToCloud(l)),
        ...savedCards.slice(0, 12).map((c) => pushUserCardToCloud(c)),
      ]);
      const [cloudLooks, cloudCards] = await Promise.all([
        fetchUserLooksFromCloud(),
        fetchUserCardsFromCloud(),
      ]);
      if (cloudLooks.length > 0) setSavedLooks(cloudLooks);
      if (cloudCards.length > 0) setSavedCards(cloudCards);
      setCloudMessage(
        card.lang === 'hi'
          ? `सिंक पूरा: ${cloudLooks.length} लुक्स, ${cloudCards.length} कार्ड।`
          : `Synced ${cloudLooks.length} looks & ${cloudCards.length} cards.`
      );
    } catch (err) {
      setCloudMessage(
        err instanceof Error
          ? err.message
          : card.lang === 'hi'
            ? 'सिंक करने में समस्या आई।'
            : 'Sync failed.'
      );
    } finally {
      setCloudBusy(false);
    }
  }, [cloudUser, savedLooks, savedCards, card.lang]);

  const handleLightChange = useCallback((next: StudioLightConfig) => {
    setStudioLight((prev) => {
      if (
        prev.azimuth === next.azimuth &&
        prev.elevation === next.elevation &&
        prev.intensity === next.intensity &&
        prev.keyHex.toLowerCase() === next.keyHex.toLowerCase() &&
        prev.rimHex.toLowerCase() === next.rimHex.toLowerCase() &&
        prev.autoSweep === next.autoSweep
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  const handleShadeChange = useCallback((shade: DressShadeConfig) => {
    if (dressLocked) return;
    const clamped = clampDressShade(shade);
    setCard((prev) => ({ ...prev, dressShade: clamped }));
  }, [dressLocked]);

  const handleFinishChange = useCallback((finish: FabricFinishId) => {
    if (dressLocked) return;
    setCard((prev) => (prev.fabricFinish === finish ? prev : { ...prev, fabricFinish: finish }));
  }, [dressLocked]);

  const handleApplyDressFromGallery = useCallback(
    (id: DressId, matchTheme?: HoloThemeId, shade?: DressShadeConfig, finish?: FabricFinishId) => {
      if (dressLocked) return;
      setCustomPhotoUrl(null);
      clearCustomPhoto();
      setCard((prev) => {
        const nextShade = shade ? clampDressShade(shade) : clampDressShade(prev.dressShade);
        const prevShade = clampDressShade(prev.dressShade);
        const shadeChanged =
          prevShade.hue !== nextShade.hue || prevShade.saturation !== nextShade.saturation;
        const nextFinish = finish ?? prev.fabricFinish ?? 'sequin';
        if (prev.dress !== id || shadeChanged || prev.fabricFinish !== nextFinish) {
          musicEngine.playDressChangeShimmer();
        }
        return {
          ...prev,
          dress: id,
          theme: matchTheme ?? prev.theme,
          dressShade: nextShade,
          fabricFinish: nextFinish,
        };
      });
      fireworksRef.current?.launchSalvo(2);
    },
    [dressLocked]
  );

  const handleSaveLook = useCallback(
    (customName?: string, overrideDressId?: DressId, overrideShade?: DressShadeConfig, overrideFinish?: FabricFinishId) => {
      const dressId = overrideDressId ?? card.dress ?? 'sapphire';
      const shade = clampDressShade(overrideShade ?? card.dressShade);
      const finish = overrideFinish ?? card.fabricFinish ?? 'sequin';
      const dress = getDressById(dressId);
      const fin = getFabricFinishById(finish);
      const fallback = card.lang === 'hi'
        ? `${dress.labelHi} · ${fin.labelHi}`
        : `${dress.labelEn} · ${fin.labelEn}`;
      const preset: SavedLookPreset = {
        id: `look-${Date.now()}`,
        name: customName?.trim() || fallback,
        dressId,
        dressShade: shade,
        fabricFinish: finish,
        themeId: card.theme,
        light: { ...studioLight },
        createdAt: Date.now(),
      };
      setSavedLooks((prev) => [preset, ...prev].slice(0, 24));
      musicEngine.playMidnightChime();
      fireworksRef.current?.launchSalvo(2);
      setHeroSavedFlash(true);
      window.setTimeout(() => setHeroSavedFlash(false), 1800);
    },
    [card.dress, card.dressShade, card.fabricFinish, card.lang, card.theme, studioLight]
  );

  const handleApplyLookPreset = useCallback((preset: SavedLookPreset) => {
    setCard((prev) => ({
      ...prev,
      dress: dressLocked ? prev.dress : preset.dressId,
      dressShade: dressLocked ? prev.dressShade : clampDressShade(preset.dressShade),
      fabricFinish: dressLocked ? prev.fabricFinish : preset.fabricFinish,
      theme: preset.themeId,
    }));
    setStudioLight({ ...preset.light });
    musicEngine.playDressChangeShimmer();
    fireworksRef.current?.launchSalvo(4);
  }, [dressLocked]);

  const handleRenameLook = useCallback((id: string, name: string) => {
    setSavedLooks((prev) => prev.map((l) => (l.id === id ? { ...l, name } : l)));
  }, []);

  const handleDeleteLook = useCallback((id: string) => {
    setSavedLooks((prev) => prev.filter((l) => l.id !== id));
  }, []);

  const handleOpenLookInVR = useCallback((preset: SavedLookPreset) => {
    handleApplyLookPreset(preset);
    const dress = getDressById(preset.dressId);
    setVrStudioOptions({
      imagePath: dress.imagePath,
      label: preset.name,
      countryLabel: card.lang === 'hi' ? dress.styleHi : dress.styleEn,
      lightAzimuth: preset.light.azimuth,
      lightElevation: preset.light.elevation,
      lightIntensity: preset.light.intensity,
      lightHex: preset.light.keyHex,
      rimHex: preset.light.rimHex,
      autoSweep: preset.light.autoSweep,
    });
    setShowVRStudio(true);
  }, [card.lang, handleApplyLookPreset]);

  // Gentle full-stage 3D mouse parallax tilt so the entire stage container responds to cursor motion
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    const handleMove = (e: PointerEvent) => {
      if (!parallaxRef.current || prefersReduced) {
        targetX = 0;
        targetY = 0;
        return;
      }
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      targetX = Math.max(-1, Math.min(1, (e.clientX / w - 0.5) * 2));
      targetY = Math.max(-1, Math.min(1, (e.clientY / h - 0.5) * 2));
    };

    const handleReset = () => {
      targetX = 0;
      targetY = 0;
    };

    const tick = () => {
      if (!parallaxRef.current || prefersReduced) {
        targetX = 0;
        targetY = 0;
      }

      curX += (targetX - curX) * 0.085;
      curY += (targetY - curY) * 0.085;

      const nx = Math.abs(curX) < 0.0008 ? 0 : curX;
      const ny = Math.abs(curY) < 0.0008 ? 0 : curY;

      if (stageGridRef.current) {
        if (nx === 0 && ny === 0) {
          stageGridRef.current.style.transform = '';
        } else {
          stageGridRef.current.style.transform = `perspective(1500px) rotateX(${(-ny * 2.1).toFixed(3)}deg) rotateY(${(nx * 2.5).toFixed(3)}deg) translate3d(${(nx * 5).toFixed(2)}px, ${(ny * 4).toFixed(2)}px, 0)`;
        }
      }

      if (heroCopyRef.current) {
        if (nx === 0 && ny === 0) {
          heroCopyRef.current.style.transform = '';
        } else {
          heroCopyRef.current.style.transform = `translate3d(${(nx * 8).toFixed(2)}px, ${(ny * 6).toFixed(2)}px, 24px)`;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', handleReset);
    window.addEventListener('blur', handleReset);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handleMove);
      document.documentElement.removeEventListener('pointerleave', handleReset);
      window.removeEventListener('blur', handleReset);
    };
  }, []);

  // Live countdown ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeLeft(getTimeRemaining(targetYear));
    }, 1000);
    return () => window.clearInterval(id);
  }, [targetYear]);

  // Dramatic countdown preview to midnight finale
  useEffect(() => {
    if (previewSeconds === null) return;
    if (previewSeconds <= 0) {
      setPreviewSeconds(null);
      setFinaleActive(true);
      musicEngine.playMidnightChime();
      fireworksRef.current?.launchSalvo(9);
      fireworksRef.current?.triggerConfetti();
      fireworksRef.current?.launchWordBurst(card.recipient.trim() || String(targetYear));
      if (!isPlaying) {
        musicEngine.start(trackId);
        setIsPlaying(true);
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setPreviewSeconds((s) => (s !== null ? s - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [previewSeconds, isPlaying, trackId, card.recipient, targetYear]);

  // Clear finale banner cleanly after 7.5 seconds
  useEffect(() => {
    if (!finaleActive) return;
    const timer = window.setTimeout(() => setFinaleActive(false), 7500);
    return () => window.clearTimeout(timer);
  }, [finaleActive]);

  // Sample audio energy smoothly to pulse the hologram glow halo
  useEffect(() => {
    if (!isPlaying) {
      setAudioEnergy(0);
      return;
    }
    let raf = 0;
    const tick = () => {
      const { energy } = musicEngine.getVisualizerData();
      setAudioEnergy(energy);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [isPlaying]);

  useEffect(() => {
    return () => musicEngine.dispose();
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      musicEngine.stop();
      setIsPlaying(false);
    } else {
      musicEngine.setVolume(volume);
      musicEngine.setSfxEnabled(sfxEnabled);
      musicEngine.start(trackId);
      setIsPlaying(true);
      fireworksRef.current?.launchSalvo(3);
    }
  }, [isPlaying, trackId, volume, sfxEnabled]);

  const handleSelectTrack = useCallback((id: TrackId) => {
    if (musicLocked) return;
    setTrackId(id);
    musicEngine.setVolume(volume);
    musicEngine.setSfxEnabled(sfxEnabled);
    musicEngine.start(id);
    setIsPlaying(true);
  }, [musicLocked, volume, sfxEnabled]);

  const handleVolumeChange = useCallback((val: number) => {
    if (musicLocked) return;
    setVolume(val);
    musicEngine.setVolume(val);
  }, [musicLocked]);

  const handleToggleSfx = useCallback(() => {
    if (musicLocked) return;
    setSfxEnabled((prev) => {
      const next = !prev;
      musicEngine.setSfxEnabled(next);
      return next;
    });
  }, [musicLocked]);

  const handleUploadAudio = useCallback(
    (file: File) => {
      if (musicLocked) return;
      const displayName = musicEngine.loadCustomAudio(file);
      setCustomTrackName(displayName);
      setTrackId('custom');
      musicEngine.setVolume(volume);
      musicEngine.setSfxEnabled(sfxEnabled);
      musicEngine.start('custom');
      setIsPlaying(true);
      fireworksRef.current?.launchSalvo(4);
    },
    [musicLocked, volume, sfxEnabled]
  );

  const handleRemoveCustomAudio = useCallback(() => {
    const wasPlayingCustom = trackId === 'custom' && isPlaying;
    musicEngine.clearCustomAudio();
    setCustomTrackName(null);
    setTrackId('auld');
    if (wasPlayingCustom) {
      setIsPlaying(false);
    }
  }, [trackId, isPlaying]);

  const handleToggleLang = useCallback(() => {
    setCard((prev) => {
      const nextLang: Language = prev.lang === 'en' ? 'hi' : 'en';
      try {
        window.localStorage.setItem(LANG_CHOICE_STORAGE_KEY, nextLang);
      } catch {
        // ignore
      }
      const defaultEn = WISH_PRESETS[0].bodyEn;
      const defaultHi = WISH_PRESETS[0].bodyHi;
      const shouldSwapDefault =
        !prev.message.trim() || prev.message === defaultEn || prev.message === defaultHi;
      return {
        ...prev,
        lang: nextLang,
        message: shouldSwapDefault ? (nextLang === 'hi' ? defaultHi : defaultEn) : prev.message,
      };
    });
  }, []);

  const handleStageClick = useCallback((x: number, y: number) => {
    fireworksRef.current?.launchBurst(x, y);
  }, []);

  const handleLaunchCelebration = useCallback(() => {
    fireworksRef.current?.launchSalvo(5);
  }, []);

  const handleSkyNameShow = useCallback(() => {
    const label = card.recipient.trim() || String(targetYear);
    fireworksRef.current?.launchWordBurst(label);
    fireworksRef.current?.launchSalvo(3);
  }, [card.recipient, targetYear]);

  const handleUnlockGift = useCallback(() => {
    musicEngine.playPowerOnSweep();
    musicEngine.playShockwavePop();
    musicEngine.setVolume(volume);
    musicEngine.setSfxEnabled(sfxEnabled);

    window.setTimeout(() => {
      setShowGiftIntro(false);
      musicEngine.start(trackId);
      setIsPlaying(true);
      fireworksRef.current?.triggerConfetti();
      fireworksRef.current?.launchSalvo(6);
      fireworksRef.current?.launchWordBurst(card.recipient.trim() || String(targetYear));
    }, 680);
  }, [card.recipient, targetYear, trackId, volume, sfxEnabled]);

  const handlePreviewMidnight = useCallback(() => {
    setFinaleActive(false);
    setPreviewSeconds(5);
    fireworksRef.current?.launchSalvo(2);
  }, []);

  const countdownUnits = [
    { value: timeLeft.days, label: isHi ? 'दिन' : 'Days' },
    { value: timeLeft.hours, label: isHi ? 'घंटे' : 'Hours' },
    { value: timeLeft.minutes, label: isHi ? 'मिनट' : 'Minutes' },
    { value: timeLeft.seconds, label: isHi ? 'सेकंड' : 'Seconds' },
  ];

  return (
    <div
      className={`relative min-h-screen text-[#eaf3ff] ${effectiveBgImageUrl ? '' : (stageBg.animatedClass ?? '')}`}
      style={
        effectiveBgImageUrl
          ? {
              backgroundImage: `linear-gradient(180deg, rgba(2,5,12,0.58) 0%, rgba(2,5,12,0.72) 55%, rgba(2,5,12,0.88) 100%), url("${effectiveBgImageUrl}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundAttachment: 'fixed',
              backgroundColor: '#02050c',
            }
          : { background: stageBg.cssBackground, backgroundColor: stageBg.baseHex }
      }
    >
      <AmbientEdgeGlow
        theme={theme}
        isPlaying={isPlaying}
        enabled={edgeGlowEnabled}
        speakingEnergy={speakingEnergy}
      />

      {showGiftIntro && (
        <GiftIntroOverlay
          theme={theme}
          year={targetYear}
          recipient={dedicatedWishPage?.recipientName?.trim() || card.recipient}
          sender={card.sender}
          lang={card.lang}
          mode={dedicatedWishPage && !fromGiftParam ? 'envelope' : 'capsule'}
          pageTitle={
            dedicatedWishPage
              ? isHi
                ? dedicatedWishPage.titleHi
                : dedicatedWishPage.titleEn
              : undefined
          }
          subtitle={
            dedicatedWishPage
              ? isHi
                ? dedicatedWishPage.subtitleHi
                : dedicatedWishPage.subtitleEn
              : undefined
          }
          onUnlock={handleUnlockGift}
        />
      )}

      {showVRMode && (
        <Suspense fallback={null}>
          <WebXRVRModal
            theme={theme}
            lang={card.lang}
            year={targetYear}
            recipient={card.recipient}
            dressId={card.dress ?? 'sapphire'}
            overrideImagePath={vrOverrideImage ?? customPhotoUrl}
            onClearOverride={() => setVrOverrideImage(null)}
            onDressChange={dressLocked ? undefined : handleSelectDress}
            studioLight={studioLight}
            onStudioLightChange={handleLightChange}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            onClose={() => {
              setShowVRMode(false);
              setVrOverrideImage(null);
            }}
          />
        </Suspense>
      )}

      {showLaserStudio && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050c]/85 p-4 backdrop-blur-md"
          onClick={() => setShowLaserStudio(false)}
          role="dialog"
          aria-modal="true"
        >
          <div onClick={(e) => e.stopPropagation()}>
            <LaserChoreographyPanel
              lang={card.lang}
              theme={theme}
              config={{
                speed: fxSpeed,
                mode: audioReactive ? 'audio-reactive' : 'solid',
                color: laserColor,
                strobeFreq: strobeFrequency,
              }}
              onChange={(next) => {
                setFxSpeed(next.speed);
                setLaserColor(next.color);
                setStrobeFrequency(next.strobeFreq);
                setAudioReactive(next.mode === 'audio-reactive');
              }}
              onClose={() => setShowLaserStudio(false)}
            />
          </div>
        </div>
      )}

      {showVRStudio && (
        <Suspense fallback={null}>
          <VRStudioImmersionModal
            theme={theme}
            lang={card.lang}
            year={targetYear}
            recipient={card.recipient}
            dressId={card.dress ?? 'sapphire'}
            activeTrack={trackId}
            isPlaying={isPlaying}
            initialOptions={
              vrStudioOptions ?? {
                imagePath: customPhotoUrl ?? undefined,
                label: customPhotoUrl
                  ? card.lang === 'hi'
                    ? 'मेरी फ़ोटो'
                    : 'My Photo'
                  : undefined,
                lightAzimuth: studioLight.azimuth,
                lightElevation: studioLight.elevation,
                lightIntensity: studioLight.intensity,
                lightHex: studioLight.keyHex,
                rimHex: studioLight.rimHex,
                autoSweep: studioLight.autoSweep,
              }
            }
            onSelectTrack={handleSelectTrack}
            onTogglePlay={handleTogglePlay}
            onDressChange={handleSelectDress}
            onLightSync={handleLightChange}
            onClose={() => {
              setShowVRStudio(false);
              setVrStudioOptions(null);
            }}
          />
        </Suspense>
      )}

      {showDressGallery && (
        <Suspense fallback={null}>
          <DressShowcaseModal
            currentDressId={card.dress ?? 'sapphire'}
            currentDressShade={card.dressShade}
            customDresses={customDresses}
            theme={theme}
            lang={card.lang}
            dressLocked={dressLocked}
            onApplyDress={handleApplyDressFromGallery}
            onApplyCustomDress={(item, shade) => handleApplyCustomDress(item, shade)}
            onClose={() => setShowDressGallery(false)}
          />
        </Suspense>
      )}

      {showQrScanner && (
        <QrScannerModal
          theme={theme}
          lang={card.lang}
          currentCard={card}
          wishPages={wishPages}
          onClose={() => setShowQrScanner(false)}
          onOpenCardPayload={handleOpenScannedQr}
        />
      )}

      {showAdmin && (
        <Suspense fallback={null}>
          <AdminConsoleModal
            theme={theme}
            card={card}
            year={targetYear}
            isPlaying={isPlaying}
            trackId={trackId}
            volume={volume}
            visualState={adminVisualState}
            studioLight={studioLight}
            savedLooks={savedLooks}
            savedCards={savedCards}
            customPhotoUrl={customPhotoUrl}
            onClose={() => setShowAdmin(false)}
            onUpdateCard={setCard}
            onUpdateVisual={handleUpdateVisual}
            onUpdateLight={handleLightChange}
            onTogglePlay={handleTogglePlay}
            onSelectTrack={handleSelectTrack}
            onVolumeChange={handleVolumeChange}
            onUploadCustomPhoto={handleUploadCustomPhoto}
            onClearCustomPhoto={handleClearCustomPhoto}
            onSaveLook={(name) => handleSaveLook(name)}
            onApplyLook={handleApplyLookPreset}
            onRenameLook={handleRenameLook}
            onDeleteLook={handleDeleteLook}
            onClearAllLooks={handleClearAllLooks}
            onOpenLookInVR={handleOpenLookInVR}
            onSaveCurrentCard={handleSaveCurrentCard}
            onLoadSavedCard={handleLoadSavedCard}
            onDeleteSavedCard={handleDeleteSavedCard}
            onClearAllCards={handleClearAllCards}
            onImportBackup={handleImportBackup}
            onResetAll={handleResetAll}
            onLaunchFireworks={handleLaunchCelebration}
            onOpenGiftIntro={() => {
              setShowAdmin(false);
              setShowGiftIntro(true);
            }}
            onPreviewMidnight={() => {
              setShowAdmin(false);
              handlePreviewMidnight();
            }}
            onOpenVRStudio={() => {
              setShowAdmin(false);
              setVrStudioOptions(null);
              setShowVRStudio(true);
            }}
            onOpenVRMode={() => {
              setShowAdmin(false);
              setShowVRMode(true);
            }}
            onOpenDressGallery={() => {
              setShowAdmin(false);
              setShowDressGallery(true);
            }}
            liteMode={liteMode}
            onToggleLiteMode={handleToggleLiteMode}
            wishPages={wishPages}
            activeWishPageId={activeWishPageId}
            onUpdateWishPages={setWishPages}
            onSelectActiveWishPage={setActiveWishPageId}
            customDresses={customDresses}
            onAddCustomDress={handleAddCustomDress}
            onUpdateCustomDress={handleUpdateCustomDress}
            onReorderCustomDresses={handleReorderCustomDresses}
            onDeleteCustomDress={handleDeleteCustomDress}
            onApplyCustomDress={handleApplyCustomDress}
            onSyncAllDressesToCloud={handleSyncAllDressesToCloud}
            customBgImageUrl={customBgImageUrl}
            onUploadCustomBg={handleUploadCustomBg}
            onClearCustomBg={handleClearCustomBg}
            liveCards={liveCards}
            onUpdateLiveCards={setLiveCards}
            onPublishLiveCard={(lc) => void handlePublishLiveCard(lc)}
            onDeleteLiveCardCloud={(id) => void handleDeleteLiveCardCloud(id)}
            onLoadLiveCardToStage={handleLoadLiveCardToStage}
            adminControls={adminControls}
            onUpdateAdminControls={handleUpdateAdminControls}
            onApplyCustomPhotoDataUrl={handleApplyCustomPhotoDataUrl}
            onPublishWishPage={(page, isDefault) => void handlePublishWishPage(page, isDefault)}
            onDeleteWishPageCloud={(id) => void handleDeleteWishPageCloud(id)}
            onAdminUnlockChange={setLocalAdminUnlocked}
            cloudUser={cloudUser}
            isCloudAdmin={isCloudAdmin}
            cloudBusy={cloudBusy}
            cloudMessage={cloudMessage}
            onCloudSignIn={() => void handleCloudSignIn()}
            onCloudSignOut={() => void handleCloudSignOut()}
            onPublishCloud={(upi) => void handlePublishCloud(upi)}
            onPullCloud={() => void handlePullCloud()}
            onSyncUserLibrary={() => void handleSyncUserLibrary()}
          />
        </Suspense>
      )}

      {/* Luxury Obsidian-Glass Top Atelier Bar (3-zone hierarchy, <= 52px on mobile) */}
      <header
        className="sticky top-0 z-40 h-[52px] md:h-[60px] bg-[#02050c]/88 backdrop-blur-xl"
        style={{
          boxShadow: `0 14px 38px -18px rgba(0, 0, 0, 0.92), 0 0 28px -16px rgba(${theme.glowRgb}, 0.32)`,
        }}
      >
        {/* Top ultra-fine metallic champagne rim highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{
            background: `linear-gradient(90deg, transparent 4%, rgba(242,228,199,0.22) 24%, rgba(${theme.glowRgb}, 0.65) 50%, rgba(242,228,199,0.22) 76%, transparent 96%)`,
          }}
        />
        {/* Bottom hairline divider with subtle champagne glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px"
          style={{
            background: `linear-gradient(90deg, rgba(242,228,199,0.04) 0%, rgba(242,228,199,0.18) 28%, rgba(${theme.glowRgb}, 0.45) 50%, rgba(242,228,199,0.18) 72%, rgba(242,228,199,0.04) 100%)`,
          }}
        />

        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-8 px-5 lg:px-10">
          {/* Zone 1: Haute-Couture Brand Wordmark */}
          <a
            href="#stage"
            className="font-display bg-clip-text text-[22px] font-semibold tracking-[0.26em] text-transparent whitespace-nowrap shrink-0 transition-[filter,transform] duration-200 hover:brightness-110"
            style={{
              backgroundImage: `linear-gradient(115deg, #ffffff 0%, #f3e4c3 38%, ${theme.accentSoft} 72%, #ffffff 100%)`,
              filter: `drop-shadow(0 0 14px rgba(${theme.glowRgb}, 0.28))`,
            }}
          >
            WISHME
          </a>

          {/* Zone 2: 4 clean single-line editorial links */}
          <nav className="hidden items-center gap-8 text-[13px] font-medium tracking-[0.05em] text-slate-300/85 md:flex">
            {[
              ['#stage', isHi ? 'मंच' : 'Stage'],
              ['#studio', isHi ? 'स्टूडियो' : 'Studio'],
              ['#wishes', isHi ? 'शुभकामनाएँ' : 'Wishes'],
              ['#create', isHi ? 'कार्ड बनाएँ' : 'Create Card'],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="group relative py-1 whitespace-nowrap shrink-0 transition-colors duration-200 hover:text-white"
              >
                <span>{label}</span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-0.5 left-1/2 h-px w-0 -translate-x-1/2 transition-all duration-300 group-hover:w-full"
                  style={{ backgroundColor: theme.accentSoft }}
                />
              </a>
            ))}
          </nav>

          {/* Zone 3: Satin-Beveled Primary Action + Jewel-Glass Menu */}
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="hidden cursor-pointer items-center gap-2 rounded-xl border border-white/25 px-4 py-2 text-xs font-semibold tracking-[0.03em] text-[#03060f] whitespace-nowrap shrink-0 transition-[transform,filter,box-shadow] duration-200 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 active:scale-[0.97] sm:flex"
              style={{
                backgroundImage: `linear-gradient(135deg, #f7ecd5 0%, ${theme.accentSoft} 48%, ${theme.accent} 100%)`,
                boxShadow: `inset 0 1px 0 rgba(255,255,255,0.65), 0 6px 22px -6px rgba(${theme.glowRgb}, 0.6)`,
              }}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              <span>{isPlaying ? (isHi ? 'संगीत रोकें' : 'Pause Music') : (isHi ? 'संगीत चलाएँ' : 'Play Music')}</span>
            </button>

            <HeaderMoreMenu
              theme={theme}
              lang={card.lang}
              liteMode={liteMode}
              onToggleLiteMode={handleToggleLiteMode}
              onToggleLang={handleToggleLang}
              onOpenQrScanner={() => setShowQrScanner(true)}
              onOpenVRStudio={() => {
                setVrStudioOptions(null);
                setShowVRStudio(true);
              }}
              onOpenDressGallery={() => setShowDressGallery(true)}
              onOpenAdmin={() => setShowAdmin(true)}
            />
          </div>
        </div>
      </header>

      <OfflineIndicator lang={card.lang} />

      {/* Hero Stage: Full-viewport interactive hologram + live fireworks canvas */}
      <main>
        <section
          id="stage"
          onPointerMove={(e) => fireworksRef.current?.spawnTrail(e.clientX, e.clientY)}
          className="relative flex min-h-0 scroll-mt-14 w-full items-center overflow-hidden md:min-h-[calc(100vh-56px)]"
        >
          {/* Full-bleed live fireworks & hologram dust canvas */}
          <FireworksCanvas
            ref={fireworksRef}
            theme={theme}
            autoFireworks={autoFireworks}
            isPlaying={isPlaying}
            speed={fxSpeed}
            trailShape={trailShape}
          />

          {/* Optional Matrix neon digital rain overlay behind foreground controls */}
          {matrixRainEnabled && (
            <MatrixNeonRain
              theme={theme}
              energy={audioEnergy}
              isPlaying={isPlaying}
            />
          )}

          {/* Optional gentle holographic winter snowfall particle overlay */}
          {snowfallEnabled && (
            <HolographicSnowfall
              theme={theme}
              energy={audioEnergy}
              isPlaying={isPlaying}
              speed={fxSpeed}
            />
          )}

          {/* Subtle bottom fade merging hero seamlessly into midnight sections below */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24"
            style={{ background: `linear-gradient(to top, ${stageBg.baseHex}, transparent)` }}
          />

          <div
            ref={stageGridRef}
            className="relative z-10 mx-auto grid w-full max-w-[1280px] gap-5 px-4 py-5 will-change-transform sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-10 lg:px-10 lg:py-8"
            style={{ transformStyle: 'preserve-3d' }}
          >
            {/* Left / Dominant Focal Anchor: 3D Holographic Portrait */}
            <div className="order-1 lg:order-1 lg:col-span-7" style={{ transformStyle: 'preserve-3d' }}>
              <HologramStage
                theme={theme}
                scanlinesEnabled={scanlinesEnabled}
                beamEnabled={beamEnabled}
                chromaticEnabled={chromaticEnabled}
                glitchEnabled={glitchEnabled}
                parallaxEnabled={parallaxEnabled}
                spectrumEnabled={spectrumEnabled}
                auraIntensity={auraIntensity}
                symbolMode={symbolMode}
                audioReactive={audioReactive}
                energy={audioEnergy}
                speakingEnergy={speakingEnergy}
                isPlaying={isPlaying}
                onAuraIntensityChange={setAuraIntensity}
                onSymbolModeChange={setSymbolMode}
                onAudioReactiveChange={setAudioReactive}
                neonBorder={neonBorder}
                onNeonBorderChange={setNeonBorder}
                sparkSpeed={fxSpeed}
                onSparkSpeedChange={setFxSpeed}
                dressId={card.dress ?? 'sapphire'}
                dressShade={card.dressShade}
                fabricFinish={card.fabricFinish ?? 'sequin'}
                studioLight={studioLight}
                customPhotoUrl={customPhotoUrl}
                dressLocked={dressLocked}
                removeBackground={adminControls.removeBackground}
                onUploadCustomPhoto={handleUploadCustomPhoto}
                onClearCustomPhoto={handleClearCustomPhoto}
                onDressChange={handleSelectDress}
                onMatchTheme={handleMatchTheme}
                onOpenDressGallery={() => setShowDressGallery(true)}
                onOpenVRMode={() => setShowVRMode(true)}
                onOpenLaserStudio={() => setShowLaserStudio(true)}
                onStageClick={handleStageClick}
                onTrailMove={(x, y) => fireworksRef.current?.spawnTrail(x, y)}
                trailShape={trailShape}
                onTrailShapeChange={setTrailShape}
                laserColor={laserColor}
                onLaserColorChange={setLaserColor}
                strobeFrequency={strobeFrequency}
                onStrobeFrequencyChange={setStrobeFrequency}
                recipient={card.recipient}
                lang={card.lang}
              />
            </div>

            {/* Right Column: Greeting Typography, Live Countdown, Music & Holo Controls */}
            <div
              ref={heroCopyRef}
              className="order-2 flex flex-col gap-4 will-change-transform lg:order-2 lg:col-span-5 lg:gap-5"
            >
              <div>
                {dedicatedWishPage && (
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold text-[#02050c]"
                      style={{ backgroundColor: theme.accent }}
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>
                        {dedicatedWishPage.recipientName?.trim()
                          ? isHi
                            ? `विशेष: ${dedicatedWishPage.recipientName.trim()} के लिए`
                            : `For ${dedicatedWishPage.recipientName.trim()}`
                          : isHi
                            ? dedicatedWishPage.titleHi
                            : dedicatedWishPage.titleEn}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={handleExitDedicatedPage}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-black/35 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-white/35"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      <span>{isHi ? 'मुख्य पेज' : 'Full View'}</span>
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="h-px w-6"
                    style={{ backgroundColor: `${theme.accentSoft}99` }}
                  />
                  <p className="text-[11px] font-medium tracking-[0.12em] text-[#e6dac3]/85 sm:text-xs">
                    {dedicatedWishPage
                      ? isHi
                        ? dedicatedWishPage.titleHi
                        : dedicatedWishPage.titleEn
                      : isHi
                        ? `होलोग्राफिक उत्सव · ${targetYear}`
                        : `Holographic Celebration · ${targetYear}`}
                  </p>
                </div>

                <h1
                  className="mt-2 font-display font-semibold leading-[1.06] tracking-tight text-transparent bg-clip-text lg:mt-3"
                  style={{
                    fontSize: 'clamp(2rem, 4.2vw, 3.85rem)',
                    textWrap: 'balance',
                    backgroundImage: 'linear-gradient(180deg, #ffffff 28%, #f2e4c7 100%)',
                  }}
                >
                  {dedicatedWishPage?.recipientName?.trim()
                    ? isHi
                      ? `नव वर्ष ${targetYear} मुबारक, ${dedicatedWishPage.recipientName.trim()}`
                      : `Happy New Year ${targetYear}, ${dedicatedWishPage.recipientName.trim()}`
                    : finaleActive || timeLeft.arrived
                      ? isHi
                        ? `नव वर्ष ${targetYear} मुबारक`
                        : `Welcome ${targetYear}!`
                      : isHi
                        ? `नव वर्ष ${targetYear} की हार्दिक शुभकामनाएँ`
                        : `Happy New Year ${targetYear}`}
                </h1>

                <p className="mt-2.5 max-w-md text-sm leading-relaxed text-slate-200/85 sm:text-[15px] lg:mt-3.5">
                  {dedicatedWishPage
                    ? isHi
                      ? dedicatedWishPage.heroMessageHi ||
                        dedicatedWishPage.subtitleHi ||
                        card.message ||
                        WISH_PRESETS[0].bodyHi
                      : dedicatedWishPage.heroMessageEn ||
                        dedicatedWishPage.subtitleEn ||
                        card.message ||
                        WISH_PRESETS[0].bodyEn
                    : card.message || (isHi ? WISH_PRESETS[0].bodyHi : WISH_PRESETS[0].bodyEn)}
                </p>
              </div>

              {/* Dramatic Countdown Display (tabular-nums) */}
              <div className="border-y border-white/[0.09] py-3.5 lg:py-4">
                {previewSeconds !== null ? (
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-slate-400">
                        {isHi ? 'मध्यरात्रि आतिशबाज़ी शुरू होने में...' : 'Midnight finale launching in'}
                      </p>
                      <p
                        className="mt-1 font-mono text-4xl font-semibold tabular-nums lg:text-5xl"
                        style={{ color: theme.accentSoft }}
                      >
                        00:0{previewSeconds}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewSeconds(null)}
                      className="cursor-pointer rounded-xl border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
                    >
                      {isHi ? 'रद्द करें' : 'Cancel'}
                    </button>
                  </div>
                ) : timeLeft.arrived ? (
                  <div className="flex items-start gap-3">
                    <Sparkles className="mt-0.5 h-5 w-5 shrink-0" style={{ color: theme.accentSoft }} />
                    <div>
                      <p className="font-display text-lg font-semibold text-white sm:text-xl">
                        {isHi ? `नव वर्ष ${targetYear} का स्वागत है!` : `Welcome ${targetYear}!`}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400 sm:text-xs">
                        {isHi
                          ? 'उत्सव जारी है — आतिशबाज़ी और संगीत का आनंद लें।'
                          : 'The celebration is live — enjoy the fireworks and music.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-2 sm:gap-3">
                    {countdownUnits.map((unit) => (
                      <div key={unit.label} className="text-left">
                        <p
                          className="font-mono text-2xl font-semibold tabular-nums text-white sm:text-3xl lg:text-4xl"
                          style={{ textShadow: `0 0 22px rgba(${theme.glowRgb}, 0.22)` }}
                        >
                          {pad2(unit.value)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400 sm:text-xs">{unit.label}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Clean Primary Actions + One-Tap Language Switch */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-white/25 px-5 py-2.5 text-sm font-semibold tracking-[0.02em] text-[#03060f] whitespace-nowrap transition-[transform,filter,box-shadow] duration-200 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 active:scale-[0.98]"
                  style={{
                    backgroundImage: `linear-gradient(135deg, #f7ecd5 0%, ${theme.accentSoft} 48%, ${theme.accent} 100%)`,
                    boxShadow: `inset 0 1px 0 rgba(255,255,255,0.65), 0 8px 26px -6px rgba(${theme.glowRgb}, 0.55)`,
                  }}
                >
                  {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
                  <span>
                    {isPlaying
                      ? isHi
                        ? 'संगीत रोकें'
                        : 'Pause Music'
                      : isHi
                        ? 'संगीत चलाएँ'
                        : 'Play Music'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleLaunchCelebration}
                  className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-white/[0.13] bg-[#060c1a]/78 px-4 py-2.5 text-sm font-medium text-white whitespace-nowrap backdrop-blur-md transition-colors hover:border-white/30 hover:bg-[#0b152a]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                  style={{ boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.09)' }}
                >
                  <Sparkles className="h-4 w-4" style={{ color: theme.accentSoft }} />
                  <span>{isHi ? 'आतिशबाज़ी' : 'Fireworks'}</span>
                </button>
              </div>

              {/* Single Collapsible Controls Bar + Language Toggle */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setControlsOpen((v) => !v)}
                  aria-expanded={controlsOpen}
                  className="flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border border-white/[0.12] bg-[#060c1a]/75 px-3.5 py-2 text-xs font-medium text-slate-200 whitespace-nowrap backdrop-blur-md transition-colors hover:border-white/30 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                  style={{ boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)' }}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                  <span>{isHi ? 'प्रभाव और विकल्प' : 'Effects & Options'}</span>
                  {controlsOpen ? (
                    <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveLook()}
                  className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#060c1a]/75 px-3 py-2 text-xs font-medium text-slate-200 whitespace-nowrap backdrop-blur-md transition-colors hover:border-white/30 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                  style={{ boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)' }}
                >
                  {heroSavedFlash ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                  )}
                  <span>{heroSavedFlash ? (isHi ? 'सेव हुआ!' : 'Saved!') : (isHi ? 'लुक सेव करें' : 'Save Look')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowQrScanner(true)}
                  className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#060c1a]/75 px-3 py-2 text-xs font-medium text-slate-200 whitespace-nowrap backdrop-blur-md transition-colors hover:border-white/30 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                  style={{ boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)' }}
                >
                  <ScanLine className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                  <span>{isHi ? 'QR स्कैन' : 'Scan QR'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleLang}
                  className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#060c1a]/75 px-3 py-2 text-xs font-medium text-slate-300 whitespace-nowrap backdrop-blur-md transition-colors hover:border-white/30 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                  style={{ boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)' }}
                >
                  <Globe className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                  <span>{isHi ? 'English' : 'हिंदी'}</span>
                </button>
              </div>

              {controlsOpen && (
                <div
                  className="flex flex-col gap-4 rounded-2xl border border-white/[0.12] bg-[#060c1a]/92 p-4 backdrop-blur-xl"
                  style={{
                    boxShadow:
                      'inset 0 1px 0 rgba(255,255,255,0.10), 0 24px 56px -18px rgba(0,0,0,0.92)',
                  }}
                >
                  {/* Extra Celebration Modes */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSkyNameShow}
                      className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white whitespace-nowrap transition-colors hover:border-white/35 hover:bg-white/[0.1]"
                    >
                      <Wand2 className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                      <span>
                        {isHi
                          ? card.recipient.trim()
                            ? 'नाम वाली आतिशबाज़ी'
                            : 'आकाश में 2027'
                          : card.recipient.trim()
                            ? 'Sky Name Burst'
                            : 'Sky 2027 Burst'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handlePreviewMidnight}
                      className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-white/35 hover:text-white"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>{isHi ? 'मिडनाइट प्रीव्यू' : 'Preview Midnight'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowGiftIntro(true)}
                      className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-white/35 hover:text-white"
                    >
                      <Gift className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                      <span>{isHi ? 'गिफ़्ट इंट्रो' : 'Gift Intro'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowVRMode(true)}
                      className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.07] px-3 py-2 text-xs font-medium text-white whitespace-nowrap transition-colors hover:border-white/45 hover:bg-white/[0.14]"
                    >
                      <Glasses className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                      <span>{isHi ? 'VR / MR मोड' : 'Enter VR Mode'}</span>
                    </button>
                  </div>

                  {/* Glow theme swatches */}
                  <div className="flex flex-wrap items-center gap-2.5 border-t border-white/10 pt-3 text-xs">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      {isHi ? 'ग्लो रंग:' : 'Glow Color:'}
                    </span>
                    <div className="flex items-center gap-2">
                      {(Object.keys(HOLO_THEMES) as HoloThemeId[]).map((id) => {
                        const t = HOLO_THEMES[id];
                        const active = card.theme === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setCard((prev) => ({ ...prev, theme: id }))}
                            aria-label={isHi ? t.labelHi : t.labelEn}
                            title={isHi ? t.labelHi : t.labelEn}
                            className={`h-5 w-5 cursor-pointer rounded-full border-2 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${t.swatchClass} ${
                              active ? 'scale-110 border-white' : 'border-transparent opacity-70 hover:opacity-100'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Stage Background swatches + custom image upload */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-xs">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      {isHi ? 'बैकग्राउंड:' : 'Background:'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {STAGE_BACKGROUNDS.map((bg) => {
                        const active = !effectiveBgImageUrl && (adminControls.backgroundId ?? 'midnight') === bg.id;
                        return (
                          <button
                            key={bg.id}
                            type="button"
                            onClick={() => {
                              if (customBgImageUrl) void handleClearCustomBg();
                              handleUpdateAdminControls({
                                backgroundId: bg.id as StageBackgroundId,
                                customBgUrl: '',
                              });
                            }}
                            aria-label={isHi ? bg.labelHi : bg.labelEn}
                            title={isHi ? bg.labelHi : bg.labelEn}
                            className={`relative h-5 w-7 cursor-pointer rounded border-2 transition-transform hover:scale-110 ${
                              bg.animatedClass ?? ''
                            } ${
                              active ? 'scale-110 border-white' : 'border-white/15 opacity-75 hover:opacity-100'
                            }`}
                            style={{ background: bg.swatch }}
                          >
                            {bg.animated && (
                              <span className="pointer-events-none absolute right-0.5 top-0.5 h-1 w-1 rounded-full bg-white shadow" />
                            )}
                          </button>
                        );
                      })}
                      <label
                        title={isHi ? 'कस्टम बैकग्राउंड फ़ोटो अपलोड करें' : 'Upload custom background photo'}
                        className="flex h-5 cursor-pointer items-center gap-1 rounded border border-white/20 bg-white/[0.06] px-1.5 text-[10px] font-medium text-slate-200 hover:border-white/45"
                      >
                        <ImagePlus className="h-3 w-3" style={{ color: theme.accent }} />
                        <span>{isHi ? 'फ़ोटो' : 'Photo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadCustomBg(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {effectiveBgImageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            if (customBgImageUrl) void handleClearCustomBg();
                            if (adminControls.customBgUrl) handleUpdateAdminControls({ customBgUrl: '' });
                          }}
                          className="cursor-pointer rounded border border-rose-400/35 bg-rose-500/10 px-1.5 py-0.5 text-[10px] text-rose-200 hover:bg-rose-500/20"
                        >
                          {isHi ? 'हटाएँ' : 'Clear'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Cleanly grouped visual & projection toggles */}
                  <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-3 text-xs sm:grid-cols-2">
                    {/* Group 1: Projection & 3D Optics */}
                    <div className="rounded-lg border border-white/8 bg-black/25 p-2.5">
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {isHi ? 'प्रोजेक्शन और 3D' : 'Projection & 3D'}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <button
                          type="button"
                          aria-pressed={parallaxEnabled}
                          onClick={() => setParallaxEnabled((v) => !v)}
                          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors ${
                            parallaxEnabled ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <Box className="h-3.5 w-3.5" style={parallaxEnabled ? { color: theme.accent } : undefined} />
                          <span>{isHi ? '3D टिल्ट' : '3D Tilt'}</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={scanlinesEnabled}
                          onClick={() => setScanlinesEnabled((v) => !v)}
                          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors ${
                            scanlinesEnabled ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <ScanLine className="h-3.5 w-3.5" style={scanlinesEnabled ? { color: theme.accent } : undefined} />
                          <span>{isHi ? 'स्कैनलाइन' : 'Scanlines'}</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={beamEnabled}
                          onClick={() => setBeamEnabled((v) => !v)}
                          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors ${
                            beamEnabled ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <SunMedium className="h-3.5 w-3.5" style={beamEnabled ? { color: theme.accent } : undefined} />
                          <span>{isHi ? 'लाइट बीम' : 'Light Sweep'}</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={neonBorder.style !== 'off'}
                          onClick={handleToggleNeonBorder}
                          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors ${
                            neonBorder.style !== 'off' ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <Scan
                            className="h-3.5 w-3.5"
                            style={neonBorder.style !== 'off' ? { color: theme.accent } : undefined}
                          />
                          <span>{isHi ? 'नियॉन बॉर्डर' : 'Neon Border'}</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={edgeGlowEnabled}
                          onClick={() => setEdgeGlowEnabled((v) => !v)}
                          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors ${
                            edgeGlowEnabled ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <Frame className="h-3.5 w-3.5" style={edgeGlowEnabled ? { color: theme.accent } : undefined} />
                          <span>{isHi ? 'किनारे की रोशनी' : 'Edge Glow'}</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={chromaticEnabled}
                          onClick={() => setChromaticEnabled((v) => !v)}
                          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors ${
                            chromaticEnabled ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <Layers className="h-3.5 w-3.5" style={chromaticEnabled ? { color: theme.accent } : undefined} />
                          <span>{isHi ? 'क्रोमैटिक' : 'Chromatic'}</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={glitchEnabled}
                          onClick={() => setGlitchEnabled((v) => !v)}
                          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors ${
                            glitchEnabled ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <Zap className="h-3.5 w-3.5" style={glitchEnabled ? { color: theme.accent } : undefined} />
                          <span>{isHi ? 'ग्लिच' : 'Glitch FX'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Group 2: Atmosphere, Particles & Audio */}
                    <div className="rounded-lg border border-white/8 bg-black/25 p-2.5">
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {isHi ? 'माहौल और ध्वनि' : 'Atmosphere & Audio'}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <button
                          type="button"
                          aria-pressed={snowfallEnabled}
                          onClick={() => setSnowfallEnabled((v) => !v)}
                          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors ${
                            snowfallEnabled ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <Snowflake className="h-3.5 w-3.5" style={snowfallEnabled ? { color: theme.accent } : undefined} />
                          <span>{isHi ? 'हिमपात' : 'Snowfall'}</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={matrixRainEnabled}
                          onClick={() => setMatrixRainEnabled((v) => !v)}
                          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors ${
                            matrixRainEnabled ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <Binary className="h-3.5 w-3.5" style={matrixRainEnabled ? { color: theme.accent } : undefined} />
                          <span>{isHi ? 'मैट्रिक्स रेन' : 'Matrix Rain'}</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={autoFireworks}
                          onClick={() => setAutoFireworks((v) => !v)}
                          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors ${
                            autoFireworks ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <Sparkles className="h-3.5 w-3.5" style={autoFireworks ? { color: theme.accent } : undefined} />
                          <span>{isHi ? 'ऑटो आतिशबाज़ी' : 'Auto Show'}</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={spectrumEnabled}
                          onClick={() => setSpectrumEnabled((v) => !v)}
                          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors ${
                            spectrumEnabled ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <AudioLines
                            className="h-3.5 w-3.5"
                            style={spectrumEnabled ? { color: theme.accent } : undefined}
                          />
                          <span>{isHi ? 'स्पेक्ट्रम' : 'Spectrum'}</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={sfxEnabled}
                          onClick={handleToggleSfx}
                          className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors ${
                            sfxEnabled ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          {sfxEnabled ? (
                            <Volume2 className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                          ) : (
                            <VolumeX className="h-3.5 w-3.5" />
                          )}
                          <span>{isHi ? 'ध्वनि प्रभाव' : 'Boom SFX'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Interactive speed slider for fireworks & floating sparks */}
                  <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-3 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-300 whitespace-nowrap">
                      <Gauge className="h-3.5 w-3.5 shrink-0" style={{ color: theme.accent }} />
                      <span>{isHi ? 'आतिशबाज़ी और स्पार्क्स गति' : 'Motion & Sparks Speed'}</span>
                    </div>
                    <input
                      type="range"
                      min={0.25}
                      max={2.5}
                      step={0.05}
                      value={fxSpeed}
                      onChange={(e) => setFxSpeed(Number(e.target.value))}
                      aria-label={isHi ? 'आतिशबाज़ी और स्पार्क्स गति' : 'Fireworks and sparks speed'}
                      className="holo-range min-w-[130px] flex-1 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => setFxSpeed(1)}
                      title={isHi ? '1.0x सामान्य गति पर रीसेट करें' : 'Reset to 1.0x normal speed'}
                      className="min-w-[40px] cursor-pointer rounded-md border border-white/12 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] tabular-nums text-white transition-colors hover:border-white/30"
                    >
                      {fxSpeed.toFixed(2)}×
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Section 1: Synthesized Celebration Music Console + Voice Greeting */}
        <MusicConsole
          lang={card.lang}
          theme={theme}
          isPlaying={isPlaying}
          trackId={trackId}
          volume={volume}
          sfxEnabled={sfxEnabled}
          customTrackName={customTrackName}
          musicLocked={musicLocked}
          onTogglePlay={handleTogglePlay}
          onSelectTrack={handleSelectTrack}
          onVolumeChange={handleVolumeChange}
          onToggleSfx={handleToggleSfx}
          onUploadAudio={handleUploadAudio}
          onRemoveCustomAudio={handleRemoveCustomAudio}
        />

        <div className="mx-auto -mt-12 flex flex-wrap items-center justify-between gap-4 w-full max-w-[1160px] px-6 pb-12 lg:px-10">
          <VoiceGreetingControl
            lang={card.lang}
            theme={theme}
            recipient={card.recipient}
            sender={card.sender}
            message={card.message}
            year={targetYear}
            onSpeakingEnergy={setSpeakingEnergy}
            onCelebrate={() => fireworksRef.current?.launchSalvo(3)}
          />
          <WebCamGestureControl
            lang={card.lang}
            onWaveGesture={() => fireworksRef.current?.launchSalvo(4)}
            onSwipeLeft={() => {
              if (dressLocked) return;
              const idx = DRESS_PRESETS.findIndex((d) => d.id === (card.dress ?? 'sapphire'));
              const nextIdx = (idx + 1 + DRESS_PRESETS.length) % DRESS_PRESETS.length;
              handleSelectDress(DRESS_PRESETS[nextIdx].id);
              fireworksRef.current?.launchSalvo(2);
            }}
            onSwipeRight={() => {
              if (dressLocked) return;
              const idx = DRESS_PRESETS.findIndex((d) => d.id === (card.dress ?? 'sapphire'));
              const nextIdx = (idx - 1 + DRESS_PRESETS.length) % DRESS_PRESETS.length;
              handleSelectDress(DRESS_PRESETS[nextIdx].id);
              fireworksRef.current?.launchSalvo(2);
            }}
          />
        </div>

        {/* Section 2: Curated Bilingual New Year Wishes */}
        {(() => {
          const wishPageTheme = activeWishPage.themeId
            ? (HOLO_THEMES[activeWishPage.themeId] ?? theme)
            : theme;
          const wishPageBg = activeWishPage.backgroundId
            ? getStageBackgroundById(activeWishPage.backgroundId)
            : null;
          return (
        <section
          id="wishes"
          className="relative mx-auto w-full max-w-[1160px] scroll-mt-14 border-t border-white/[0.08] px-6 py-16 lg:px-10 lg:py-20"
          style={
            wishPageBg && activeWishPage.backgroundId !== 'midnight'
              ? { background: wishPageBg.cssBackground, borderRadius: '1.5rem' }
              : undefined
          }
        >
          <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-medium tracking-wide text-slate-400">
                {isHi ? '02. नए साल के संदेश' : '02. Season Blessings'}
              </p>
              {activeWishPage.recipientName?.trim() && (
                <p
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/35 px-3 py-1 text-xs font-semibold text-white"
                  style={{ borderColor: `${wishPageTheme.accent}66` }}
                >
                  <Sparkles className="h-3 w-3" style={{ color: wishPageTheme.accent }} />
                  <span>
                    {isHi
                      ? `विशेष: ${activeWishPage.recipientName.trim()} के लिए`
                      : `Dedicated to ${activeWishPage.recipientName.trim()}`}
                  </span>
                </p>
              )}
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                {isHi ? activeWishPage.titleHi : activeWishPage.titleEn}
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-slate-300/85">
              {isHi
                ? activeWishPage.subtitleHi || 'किसी भी संदेश पर क्लिक करें ताकि वह सीधे आपके होलोग्राफिक मंच और कार्ड में जुड़ जाए।'
                : activeWishPage.subtitleEn || 'Select any blessing below to project it onto the holographic stage and greeting card.'}
            </p>
          </div>

          {wishPages.length > 1 && (
            <div className="mb-6 flex flex-wrap items-center gap-2">
              {wishPages.map((p) => {
                const active = p.id === activeWishPage.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setActiveWishPageId(p.id);
                      setWishCategory('all');
                    }}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'border-white/45 bg-white/12 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-white'
                    }`}
                    style={active ? { borderColor: `${theme.accent}99` } : undefined}
                  >
                    {isHi ? p.titleHi : p.titleEn}
                  </button>
                );
              })}
            </div>
          )}

          {/* Quick-filter category tabs bar */}
          {(() => {
            const tabs: Array<{
              id: WishCategory;
              labelEn: string;
              labelHi: string;
              Icon: typeof Sparkles;
              count: number;
            }> = [
              {
                id: 'all',
                labelEn: 'All Blessings',
                labelHi: 'सभी संदेश',
                Icon: Sparkles,
                count: activeWishes.length,
              },
              {
                id: 'love',
                labelEn: 'Love',
                labelHi: 'प्रेम',
                Icon: Heart,
                count: activeWishes.filter((w) => w.category === 'love').length,
              },
              {
                id: 'prosperity',
                labelEn: 'Prosperity',
                labelHi: 'समृद्धि',
                Icon: Crown,
                count: activeWishes.filter((w) => w.category === 'prosperity').length,
              },
              {
                id: 'wisdom',
                labelEn: 'Wisdom',
                labelHi: 'विवेक',
                Icon: BookOpen,
                count: activeWishes.filter((w) => w.category === 'wisdom').length,
              },
            ];

            const categoryMeta = {
              love: { en: 'Love', hi: 'प्रेम' },
              prosperity: { en: 'Prosperity', hi: 'समृद्धि' },
              wisdom: { en: 'Wisdom', hi: 'विवेक' },
            } as const;

            const filteredWishes =
              wishCategory === 'all'
                ? activeWishes
                : activeWishes.filter((w) => w.category === wishCategory);

            return (
              <>
                <div
                  role="tablist"
                  aria-label={isHi ? 'शुभकामना श्रेणी चुनें' : 'Filter blessings by category'}
                  className="mb-10 flex flex-wrap items-center gap-6 border-b border-white/12"
                >
                  {tabs.map(({ id, labelEn, labelHi, Icon, count }) => {
                    const active = wishCategory === id;
                    return (
                      <button
                        key={id}
                        role="tab"
                        type="button"
                        aria-selected={active}
                        onClick={() => setWishCategory(id)}
                        className={`relative -mb-px flex cursor-pointer items-center gap-2 border-b-2 pb-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400 ${
                          active ? 'text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                        style={active ? { borderBottomColor: theme.accent } : undefined}
                      >
                        <Icon
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: active ? theme.accent : '#64748b' }}
                        />
                        <span>{isHi ? labelHi : labelEn}</span>
                        <span className="font-mono text-[11px] tabular-nums text-slate-500">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div
                  key={wishCategory}
                  role="tabpanel"
                  className="animate-dress-reveal grid gap-x-10 gap-y-12 md:grid-cols-3"
                >
                  {filteredWishes.map((wish, idx) => {
                    const text = isHi ? wish.bodyHi : wish.bodyEn;
                    const selected = card.message === text;
                    const catLabel = isHi
                      ? categoryMeta[wish.category].hi
                      : categoryMeta[wish.category].en;
                    return (
                      <button
                        key={wish.id}
                        type="button"
                        onClick={() => {
                          setCard((prev) => ({ ...prev, message: text }));
                          fireworksRef.current?.launchSalvo(2);
                        }}
                        className="group flex h-full cursor-pointer flex-col justify-between border-t border-white/15 pt-6 text-left transition-colors hover:border-white/45 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <p
                              className="font-mono text-xs tabular-nums"
                              style={{ color: selected ? theme.accent : '#64748b' }}
                            >
                              {String(idx + 1).padStart(2, '0')}
                            </p>
                            <span className="text-[11px] font-medium tracking-wide text-slate-400">
                              {catLabel}
                            </span>
                          </div>
                          <h3 className="mt-3 font-display text-2xl font-semibold text-white">
                            {isHi ? wish.titleHi : wish.titleEn}
                          </h3>
                          <p className="mt-3 text-sm leading-relaxed text-slate-300/85">{text}</p>
                        </div>
                        <p
                          className="mt-6 text-xs font-medium"
                          style={{ color: selected ? theme.accentSoft : '#94a3b8' }}
                        >
                          {selected
                            ? isHi
                              ? 'मंच पर प्रदर्शित'
                              : 'Active on stage'
                            : isHi
                              ? 'मंच पर दिखाएँ →'
                              : 'Project on stage →'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </>
            );
          })()}
        </section>
          );
        })()}

        {/* Section 2B: Multiple Live Greeting Cards Gallery */}
        <LiveCardsGallery
          cards={liveCards}
          lang={card.lang}
          accentColor={theme.accent}
          year={targetYear}
          trackId={trackId}
          adminControls={adminControls}
          cloudUser={cloudUser}
          isAdminSession={isAdminSession}
          onCloudSignIn={() => void handleCloudSignIn()}
          onSelectCard={handleLoadLiveCardToStage}
          onOpenCardAsGift={handleOpenLiveCardAsGift}
        />

        {/* Section 3: Unified Interactive Studio Hub (clean tabs instead of 4 stacked sections) */}
        <section id="studio" className="scroll-mt-14 border-t border-white/[0.08] bg-black/25">
          <div className="mx-auto max-w-[1160px] px-6 pt-16 lg:px-10">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium tracking-wide text-slate-400">
                  {isHi ? 'इंटरैक्टिव स्टूडियो' : 'Interactive Studio'}
                </p>
                <h2 className="mt-1 font-display text-3xl font-semibold text-white sm:text-4xl">
                  {isHi ? 'कस्टमाइज़, सेव और सेलिब्रेट करें' : 'Customize, Save & Celebrate'}
                </h2>
              </div>

              <div role="tablist" aria-label={isHi ? 'स्टूडियो टैब' : 'Studio sections'} className="flex flex-wrap items-center gap-5 border-b border-white/12 sm:border-b-0">
                {(
                  [
                    ['cloths', isHi ? 'क्लॉथ्स स्वैप' : 'Cloths Swap', Wand2, undefined],
                    ['hosts', isHi ? 'वेलकम गर्ल्स' : 'Welcome Hosts', Sparkles, undefined],
                    [
                      'lookbook',
                      isHi ? 'लुकबुक व कार्ड' : 'Lookbook',
                      BookOpen,
                      savedLooks.length + savedCards.length || undefined,
                    ],
                    ['gifts', isHi ? 'लाइट्स व गिफ़्ट्स' : 'Lights & Gifts', Gift, undefined],
                  ] as const
                ).map(([id, label, Icon, count]) => {
                  const active = studioTab === id;
                  return (
                    <button
                      key={id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setStudioTab(id)}
                      className={`relative flex cursor-pointer items-center gap-1.5 border-b-2 pb-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                        active ? 'text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                      style={active ? { borderBottomColor: theme.accent } : undefined}
                    >
                      <Icon
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: active ? theme.accent : '#64748b' }}
                      />
                      <span>{label}</span>
                      {count !== undefined && (
                        <span className="font-mono text-[11px] tabular-nums text-slate-500">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-2">
            {studioTab === 'cloths' && (
              <ClothSwapStudio
                currentDressId={card.dress ?? 'sapphire'}
                currentDressShade={card.dressShade}
                currentFinishId={card.fabricFinish ?? 'sequin'}
                customPhotoUrl={customPhotoUrl}
                customDresses={customDresses}
                theme={theme}
                lang={card.lang}
                dressLocked={dressLocked}
                onApplySwap={handleApplyDressFromGallery}
                onApplyCustomDress={handleApplyCustomDress}
                onApplyCompositePhoto={handleApplyCustomPhotoDataUrl}
                onShadeChange={handleShadeChange}
                onFinishChange={handleFinishChange}
                onSaveLook={(dId, shade, finish) => handleSaveLook(undefined, dId, shade, finish)}
                onOpenDressGallery={() => setShowDressGallery(true)}
              />
            )}

            {studioTab === 'hosts' && (
              <WelcomeGirlsStudio
                lang={card.lang}
                year={targetYear}
                recipient={card.recipient}
                activeTrack={trackId}
                isPlaying={isPlaying}
                audioEnergy={audioEnergy}
                onSelectTrack={handleSelectTrack}
                onTogglePlay={handleTogglePlay}
                onTriggerFireworks={(count = 4) => fireworksRef.current?.launchSalvo(count)}
                onApplyDressToStage={handleSelectDress}
                onApplyThemeToStage={handleMatchTheme}
                onOpenInVR={(imagePath) => {
                  setVrOverrideImage(imagePath);
                  setShowVRMode(true);
                }}
                syncedLight={studioLight}
                onLightChange={handleLightChange}
                onOpenVRStudio={(opts) => {
                  setVrStudioOptions(opts);
                  setShowVRStudio(true);
                }}
              />
            )}

            {studioTab === 'lookbook' && (
              <LookbookSection
                lang={card.lang}
                theme={theme}
                currentDressId={card.dress ?? 'sapphire'}
                currentShade={clampDressShade(card.dressShade)}
                currentFinish={card.fabricFinish ?? 'sequin'}
                currentThemeId={card.theme}
                currentLight={studioLight}
                customPhotoUrl={customPhotoUrl}
                savedLooks={savedLooks}
                savedCards={savedCards}
                onSaveCurrentLook={(name) => handleSaveLook(name)}
                onApplyLook={handleApplyLookPreset}
                onRenameLook={handleRenameLook}
                onDeleteLook={handleDeleteLook}
                onOpenLookInVR={handleOpenLookInVR}
                onSaveCurrentCard={handleSaveCurrentCard}
                onLoadSavedCard={handleLoadSavedCard}
                onDeleteSavedCard={handleDeleteSavedCard}
              />
            )}

            {studioTab === 'gifts' && (
              <LightsSurpriseGiftsSection
                theme={theme}
                lang={card.lang}
                year={targetYear}
                onSetTheme={handleMatchTheme}
                onSelectTrack={handleSelectTrack}
                onTriggerFireworks={(count = 4) => fireworksRef.current?.launchSalvo(count)}
                onOpenGiftIntro={() => setShowGiftIntro(true)}
              />
            )}
          </div>
        </section>

        {/* Section 5: Personalized Greeting Card Creator */}
        <div className="border-t border-white/[0.08]">
          <WishCardCreator
            card={card}
            year={targetYear}
            trackId={trackId}
            customPhotoUrl={customPhotoUrl}
            dressLocked={dressLocked}
            reelsLocked={reelsLocked}
            adminControls={adminControls}
            wishPresets={activeWishes}
            onChange={(next) => {
              if (dressLocked) {
                setCard((prev) => ({
                  ...next,
                  dress: prev.dress,
                  dressShade: prev.dressShade,
                  fabricFinish: prev.fabricFinish,
                }));
              } else {
                setCard(next);
              }
            }}
            onCelebrate={handleLaunchCelebration}
            onPreviewGift={() => setShowGiftIntro(true)}
            onOpenDressGallery={() => setShowDressGallery(true)}
            onSaveCardToHistory={handleSaveCurrentCard}
            onOpenQrScanner={() => setShowQrScanner(true)}
          />
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/[0.08] pt-10 pb-24 md:pb-10">
        <div className="mx-auto flex max-w-[1160px] flex-col items-center justify-between gap-4 px-6 text-xs text-slate-400 sm:flex-row lg:px-10">
          <p className="font-display text-base font-medium text-white">
            {isHi ? `होलोग्राफिक नव वर्ष ${targetYear}` : `Holographic New Year ${targetYear}`}
          </p>
          <p>
            {isHi
              ? 'खुशियों, सफलता और प्रेम से भरा नया साल मुबारक हो।'
              : 'May this New Year bring happiness, success, and love into your life.'}
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShowAdmin(true)}
              className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-400 transition-colors hover:text-white"
            >
              <Shield className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
              <span>{isHi ? 'एडमिन' : 'Admin'}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleLang}
              className="cursor-pointer font-medium text-slate-300 transition-colors hover:text-white"
            >
              {isHi ? 'Switch to English' : 'हिंदी में देखें'}
            </button>
          </div>
        </div>
      </footer>

      <MobileBottomNav
        theme={theme}
        lang={card.lang}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
      />
    </div>
  );
}
