import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Edit3,
  Eraser,
  FileText,
  Film,
  Glasses,
  Globe,
  ImagePlus,
  IndianRupee,
  LayoutDashboard,
  Link2,
  Lock,
  LogIn,
  LogOut,
  MailOpen,
  Music,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Rotate3d,
  RotateCcw,
  Shield,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  SunMedium,
  Trash2,
  Unlock,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  buildDressImageFilter,
  clampDressShade,
  DEFAULT_ADMIN_CONTROLS,
  DEFAULT_DRESS_SHADE,
  DEFAULT_LIVE_CARDS,
  DEFAULT_STUDIO_LIGHT,
  DEFAULT_WISH_PAGES,
  DRESS_PRESETS,
  FABRIC_FINISHES,
  getDressById,
  getFabricFinishById,
  HOLO_THEMES,
  NEON_BORDER_COLORS,
  STAGE_BACKGROUNDS,
  TRACKS,
  type AdminControlConfig,
  type AuraIntensity,
  type DressCategory,
  type DressId,
  type DressShadeConfig,
  type FabricFinishId,
  type FestiveSymbolMode,
  type GreetingCardData,
  type HoloTheme,
  type HoloThemeId,
  type Language,
  type LiveGreetingCard,
  type NeonBorderConfig,
  type NeonBorderIntensity,
  type NeonBorderStyle,
  type ReelFormatId,
  type SavedGreetingCard,
  type SavedLookPreset,
  type StageBackgroundId,
  type StudioLightConfig,
  type TrackId,
  type TrailShape,
  type WishCategory,
  type WishPage,
  type WishPreset,
} from '../types';
import { WELCOME_LOOKS } from './WelcomeGirlsStudio';
import { removeImageBackground } from '../utils/removeBackground';
import type { CustomDressItem } from '../utils/customDressStore';
import { AdminClothesSwapPanel } from './admin/AdminClothesSwapPanel';
import { AdminLiveCardsPanel } from './admin/AdminLiveCardsPanel';
import { AdminWishPagePreview } from './admin/AdminWishPagePreview';

type AdminTab = 'overview' | 'wishes' | 'livecards' | 'stage' | 'wardrobe' | 'lighting' | 'library' | 'backup';

const UPI_STORAGE_KEY = 'holo-upi-config-v1';
const ADMIN_PIN_HASH_KEY = 'holo-admin-pin-hash-v1';
const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

interface SavedUpiConfig {
  upiId: string;
  payeeName: string;
  amount: string;
  note: string;
}

export interface AdminVisualState {
  scanlinesEnabled: boolean;
  beamEnabled: boolean;
  edgeGlowEnabled: boolean;
  chromaticEnabled: boolean;
  glitchEnabled: boolean;
  matrixRainEnabled: boolean;
  snowfallEnabled: boolean;
  parallaxEnabled: boolean;
  spectrumEnabled: boolean;
  autoFireworks: boolean;
  sfxEnabled: boolean;
  audioReactive: boolean;
  auraIntensity: AuraIntensity;
  symbolMode: FestiveSymbolMode;
  trailShape: TrailShape;
  fxSpeed: number;
  neonBorder: NeonBorderConfig;
}

interface AdminConsoleModalProps {
  theme: HoloTheme;
  card: GreetingCardData;
  year: number;
  isPlaying: boolean;
  trackId: TrackId;
  volume: number;
  visualState: AdminVisualState;
  studioLight: StudioLightConfig;
  savedLooks: SavedLookPreset[];
  savedCards: SavedGreetingCard[];
  customPhotoUrl: string | null;
  onClose: () => void;
  onUpdateCard: (next: GreetingCardData) => void;
  onUpdateVisual: (patch: Partial<AdminVisualState>) => void;
  onUpdateLight: (next: StudioLightConfig) => void;
  onTogglePlay: () => void;
  onSelectTrack: (id: TrackId) => void;
  onVolumeChange: (v: number) => void;
  onUploadCustomPhoto: (file: File) => void;
  onClearCustomPhoto: () => void;
  onSaveLook: (name?: string) => void;
  onApplyLook: (preset: SavedLookPreset) => void;
  onRenameLook: (id: string, name: string) => void;
  onDeleteLook: (id: string) => void;
  onClearAllLooks: () => void;
  onOpenLookInVR: (preset: SavedLookPreset) => void;
  onSaveCurrentCard: () => void;
  onLoadSavedCard: (entry: SavedGreetingCard) => void;
  onDeleteSavedCard: (id: string) => void;
  onClearAllCards: () => void;
  onImportBackup: (payload: {
    card?: GreetingCardData;
    studioLight?: StudioLightConfig;
    savedLooks?: SavedLookPreset[];
    savedCards?: SavedGreetingCard[];
    visualState?: Partial<AdminVisualState>;
    wishPages?: WishPage[];
    liveCards?: LiveGreetingCard[];
    adminControls?: AdminControlConfig;
  }) => void;
  onResetAll: () => void;
  onLaunchFireworks: () => void;
  onOpenGiftIntro: () => void;
  onPreviewMidnight: () => void;
  onOpenVRStudio: () => void;
  onOpenVRMode: () => void;
  onOpenDressGallery: () => void;
  liteMode?: boolean;
  onToggleLiteMode?: () => void;
  wishPages?: WishPage[];
  activeWishPageId?: string;
  onUpdateWishPages?: (next: WishPage[]) => void;
  onSelectActiveWishPage?: (pageId: string) => void;
  customDresses?: CustomDressItem[];
  onAddCustomDress?: (item: CustomDressItem) => Promise<void>;
  onUpdateCustomDress?: (item: CustomDressItem) => Promise<void>;
  onReorderCustomDresses?: (next: CustomDressItem[]) => Promise<void>;
  onDeleteCustomDress?: (id: string) => Promise<void>;
  onApplyCustomDress?: (item: CustomDressItem) => void;
  onSyncAllDressesToCloud?: () => Promise<void>;
  customBgImageUrl?: string | null;
  onUploadCustomBg?: (file: File) => Promise<void>;
  onClearCustomBg?: () => Promise<void>;
  liveCards?: LiveGreetingCard[];
  onUpdateLiveCards?: (next: LiveGreetingCard[]) => void;
  onPublishLiveCard?: (card: LiveGreetingCard) => void;
  onDeleteLiveCardCloud?: (id: string) => void;
  onLoadLiveCardToStage?: (card: LiveGreetingCard) => void;
  adminControls?: AdminControlConfig;
  onUpdateAdminControls?: (patch: Partial<AdminControlConfig>) => void;
  onApplyCustomPhotoDataUrl?: (dataUrl: string) => void;
  onPublishWishPage?: (page: WishPage, isDefault: boolean) => void;
  onDeleteWishPageCloud?: (pageId: string) => void;
  onAdminUnlockChange?: (unlocked: boolean) => void;
  cloudUser?: User | null;
  isCloudAdmin?: boolean;
  cloudBusy?: boolean;
  cloudMessage?: string | null;
  onCloudSignIn?: () => void;
  onCloudSignOut?: () => void;
  onPublishCloud?: (upi: SavedUpiConfig) => void;
  onPullCloud?: () => void;
  onSyncUserLibrary?: () => void;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readUpiConfig(): SavedUpiConfig {
  const fallback: SavedUpiConfig = {
    upiId: '',
    payeeName: '',
    amount: '101',
    note: 'New Year 2027 Celebration Gift',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(UPI_STORAGE_KEY);
    if (!raw) return fallback;
    const p = JSON.parse(raw) as Partial<SavedUpiConfig>;
    return {
      upiId: typeof p.upiId === 'string' ? p.upiId : '',
      payeeName: typeof p.payeeName === 'string' ? p.payeeName : '',
      amount: typeof p.amount === 'string' ? p.amount : '101',
      note: typeof p.note === 'string' ? p.note : fallback.note,
    };
  } catch {
    return fallback;
  }
}

const KEY_LIGHT_SWATCHES = ['#38bdf8', '#fbbf24', '#f472b6', '#34d399', '#c084fc', '#fb7185', '#e2e8f0'];

export function AdminConsoleModal({
  theme,
  card,
  year,
  isPlaying,
  trackId,
  volume,
  visualState,
  studioLight,
  savedLooks,
  savedCards,
  customPhotoUrl,
  onClose,
  onUpdateCard,
  onUpdateVisual,
  onUpdateLight,
  onTogglePlay,
  onSelectTrack,
  onVolumeChange,
  onUploadCustomPhoto,
  onClearCustomPhoto,
  onSaveLook,
  onApplyLook,
  onRenameLook,
  onDeleteLook,
  onClearAllLooks,
  onOpenLookInVR,
  onSaveCurrentCard,
  onLoadSavedCard,
  onDeleteSavedCard,
  onClearAllCards,
  onImportBackup,
  onResetAll,
  onLaunchFireworks,
  onOpenGiftIntro,
  onPreviewMidnight,
  onOpenVRStudio,
  onOpenVRMode,
  onOpenDressGallery,
  liteMode = false,
  onToggleLiteMode,
  wishPages = DEFAULT_WISH_PAGES,
  activeWishPageId = DEFAULT_WISH_PAGES[0].id,
  onUpdateWishPages,
  onSelectActiveWishPage,
  customDresses = [],
  onAddCustomDress,
  onUpdateCustomDress,
  onReorderCustomDresses,
  onDeleteCustomDress,
  onApplyCustomDress,
  onSyncAllDressesToCloud,
  customBgImageUrl = null,
  onUploadCustomBg,
  onClearCustomBg,
  liveCards = DEFAULT_LIVE_CARDS,
  onUpdateLiveCards,
  onPublishLiveCard,
  onDeleteLiveCardCloud,
  onLoadLiveCardToStage,
  adminControls = DEFAULT_ADMIN_CONTROLS,
  onUpdateAdminControls,
  onApplyCustomPhotoDataUrl,
  onPublishWishPage,
  onDeleteWishPageCloud,
  onAdminUnlockChange,
  cloudUser = null,
  isCloudAdmin = false,
  cloudBusy = false,
  cloudMessage = null,
  onCloudSignIn,
  onCloudSignOut,
  onPublishCloud,
  onPullCloud,
  onSyncUserLibrary,
}: AdminConsoleModalProps) {
  const isHi = card.lang === 'hi';
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [dressFilter, setDressFilter] = useState<DressCategory>('all');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [editingLookId, setEditingLookId] = useState<string | null>(null);
  const [editingLookName, setEditingLookName] = useState('');
  const [newLookName, setNewLookName] = useState('');
  const [copiedCardId, setCopiedCardId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Wish Pages editor state
  const [selectedPageId, setSelectedPageId] = useState<string>(
    wishPages.some((p) => p.id === activeWishPageId) ? activeWishPageId : wishPages[0]?.id ?? 'main-2027'
  );
  const [copiedPageSlug, setCopiedPageSlug] = useState<string | null>(null);
  const [newWishDraft, setNewWishDraft] = useState<Omit<WishPreset, 'id'>>({
    category: 'love',
    titleEn: '',
    titleHi: '',
    bodyEn: '',
    bodyHi: '',
  });

  // Smart Background Remover state
  const [bgTolerance, setBgTolerance] = useState(34);
  const [bgWorking, setBgWorking] = useState(false);
  const [bgPreviewUrl, setBgPreviewUrl] = useState<string | null>(null);
  const [customBgUrlDraft, setCustomBgUrlDraft] = useState<string>(adminControls.customBgUrl ?? '');

  useEffect(() => {
    setCustomBgUrlDraft(adminControls.customBgUrl ?? '');
  }, [adminControls.customBgUrl]);

  // UPI editor state
  const [upi, setUpi] = useState<SavedUpiConfig>(() => readUpiConfig());
  const isValidUpi = upi.upiId.trim() === '' || UPI_ID_REGEX.test(upi.upiId.trim());

  // Optional user-configured local SHA-256 PIN lock (zero hardcoded secrets)
  const [storedPinHash, setStoredPinHash] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ADMIN_PIN_HASH_KEY);
    } catch {
      return null;
    }
  });
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return !window.localStorage.getItem(ADMIN_PIN_HASH_KEY);
    } catch {
      return true;
    }
  });
  const [pinInput, setPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const noteTimerRef = useRef<number | null>(null);

  const flashNote = (msg: string) => {
    setStatusNote(msg);
    if (noteTimerRef.current !== null) window.clearTimeout(noteTimerRef.current);
    noteTimerRef.current = window.setTimeout(() => setStatusNote(null), 2400);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      if (noteTimerRef.current !== null) window.clearTimeout(noteTimerRef.current);
    };
  }, [onClose]);

  const activeDress = getDressById(card.dress);
  const activeFinish = getFabricFinishById(card.fabricFinish);
  const activeShade = clampDressShade(card.dressShade);

  const editingPage =
    wishPages.find((p) => p.id === selectedPageId) ?? wishPages[0] ?? DEFAULT_WISH_PAGES[0];

  useEffect(() => {
    onAdminUnlockChange?.(unlocked);
  }, [unlocked, onAdminUnlockChange]);

  const filteredDresses = useMemo(
    () => (dressFilter === 'all' ? DRESS_PRESETS : DRESS_PRESETS.filter((d) => d.category === dressFilter)),
    [dressFilter]
  );

  const slugify = (raw: string) =>
    raw
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64) || `page-${Date.now().toString(36)}`;

  const updatePageById = (id: string, patch: Partial<WishPage>) => {
    if (!onUpdateWishPages) return;
    onUpdateWishPages(wishPages.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleCreateWishPage = () => {
    if (!onUpdateWishPages) return;
    const idx = wishPages.length + 1;
    const id = `page-${Date.now().toString(36)}`;
    const nextPage: WishPage = {
      id,
      slug: `wishes-${idx}`,
      titleEn: `New Year Wishes ${idx}`,
      titleHi: `शुभकामना पेज ${idx}`,
      subtitleEn: 'Special curated wishes for your celebration.',
      subtitleHi: 'आपके अपनों के लिए विशेष शुभकामनाएँ।',
      wishes: [
        {
          id: `w-${Date.now().toString(36)}`,
          category: 'love',
          titleEn: 'Joy & Peace',
          titleHi: 'खुशियाँ और शांति',
          bodyEn: 'Wishing you a radiant year filled with love, health, and laughter.',
          bodyHi: 'आपको प्रेम, उत्तम स्वास्थ्य और खुशियों से भरे नव वर्ष की शुभकामनाएँ।',
        },
      ],
    };
    onUpdateWishPages([...wishPages, nextPage]);
    setSelectedPageId(id);
    flashNote(isHi ? 'नया Wishes पेज बन गया!' : 'New wishes page created!');
  };

  const handleDuplicateWishPage = (page: WishPage) => {
    if (!onUpdateWishPages) return;
    const id = `page-${Date.now().toString(36)}`;
    const copy: WishPage = {
      ...page,
      id,
      slug: slugify(`${page.slug}-copy`),
      titleEn: `${page.titleEn} (Copy)`.slice(0, 80),
      titleHi: `${page.titleHi} (कॉपी)`.slice(0, 80),
      wishes: page.wishes.map((w, i) => ({ ...w, id: `w-${Date.now().toString(36)}-${i}` })),
    };
    onUpdateWishPages([...wishPages, copy]);
    setSelectedPageId(id);
    flashNote(isHi ? 'पेज डुप्लीकेट हो गया!' : 'Page duplicated!');
  };

  const handleDeleteWishPage = (pageId: string) => {
    if (!onUpdateWishPages || wishPages.length <= 1) {
      flashNote(isHi ? 'कम से कम 1 पेज रहना ज़रूरी है' : 'Keep at least 1 wishes page');
      return;
    }
    const next = wishPages.filter((p) => p.id !== pageId);
    onUpdateWishPages(next);
    if (selectedPageId === pageId) setSelectedPageId(next[0].id);
    if (activeWishPageId === pageId) onSelectActiveWishPage?.(next[0].id);
    onDeleteWishPageCloud?.(pageId);
    flashNote(isHi ? 'पेज हटा दिया गया' : 'Wish page deleted');
  };

  const handleAddWishToPage = () => {
    if (!onUpdateWishPages) return;
    if (editingPage.wishes.length >= 18) {
      flashNote(isHi ? 'एक पेज में अधिकतम 18 शुभकामनाएँ' : 'Max 18 wishes per page');
      return;
    }
    if (!newWishDraft.titleEn.trim() && !newWishDraft.titleHi.trim()) {
      flashNote(isHi ? 'शीर्षक लिखें' : 'Enter a wish title');
      return;
    }
    const wish: WishPreset = {
      id: `w-${Date.now().toString(36)}`,
      category: newWishDraft.category,
      titleEn: (newWishDraft.titleEn.trim() || newWishDraft.titleHi.trim()).slice(0, 80),
      titleHi: (newWishDraft.titleHi.trim() || newWishDraft.titleEn.trim()).slice(0, 80),
      bodyEn: (newWishDraft.bodyEn.trim() || newWishDraft.bodyHi.trim()).slice(0, 280),
      bodyHi: (newWishDraft.bodyHi.trim() || newWishDraft.bodyEn.trim()).slice(0, 280),
    };
    updatePageById(editingPage.id, { wishes: [...editingPage.wishes, wish] });
    setNewWishDraft({ category: 'love', titleEn: '', titleHi: '', bodyEn: '', bodyHi: '' });
    flashNote(isHi ? 'शुभकामना जुड़ गई!' : 'Wish added to page!');
  };

  const handleDeleteWishFromPage = (wishId: string) => {
    updatePageById(editingPage.id, {
      wishes: editingPage.wishes.filter((w) => w.id !== wishId),
    });
  };

  const handleCopyWishPageLink = async (page: WishPage) => {
    const params = new URLSearchParams(window.location.search);
    params.set('page', page.slug);
    const url = `${window.location.origin}${window.location.pathname}?${params.toString()}#wishes`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore clipboard failure
    }
    setCopiedPageSlug(page.slug);
    window.setTimeout(() => setCopiedPageSlug((cur) => (cur === page.slug ? null : cur)), 1800);
    flashNote(isHi ? 'पेज लिंक कॉपी हो गया!' : 'Wish page link copied!');
  };

  const handleRunBgRemoval = async () => {
    const src = customPhotoUrl || activeDress.imagePath;
    setBgWorking(true);
    try {
      const cutoutUrl = await removeImageBackground(src, { tolerance: bgTolerance, feather: 14, maxSize: 960 });
      setBgPreviewUrl(cutoutUrl);
      onApplyCustomPhotoDataUrl?.(cutoutUrl);
      onUpdateAdminControls?.({ removeBackground: true });
      flashNote(isHi ? 'बैकग्राउंड हट गया!' : 'Background removed!');
    } catch {
      flashNote(isHi ? 'इस इमेज का बैकग्राउंड नहीं हट पाया' : 'Could not remove background on this image');
    } finally {
      setBgWorking(false);
    }
  };

  const handleSaveUpi = () => {
    if (!isValidUpi) {
      flashNote(isHi ? 'कृपया सही UPI ID दर्ज करें' : 'Please enter a valid UPI ID');
      return;
    }
    try {
      window.localStorage.setItem(UPI_STORAGE_KEY, JSON.stringify(upi));
      window.dispatchEvent(new Event('holo-upi-updated'));
      flashNote(isHi ? 'UPI सेटिंग्स सेव और लाइव सिंक हो गईं!' : 'UPI settings saved & synced live!');
    } catch {
      flashNote(isHi ? 'ब्राउज़र स्टोरेज में सेव नहीं हो पाया' : 'Could not save to local storage');
    }
  };

  const handleClearUpi = () => {
    const blank: SavedUpiConfig = {
      upiId: '',
      payeeName: '',
      amount: '101',
      note: `New Year ${year} Celebration Gift`,
    };
    setUpi(blank);
    try {
      window.localStorage.setItem(UPI_STORAGE_KEY, JSON.stringify(blank));
      window.dispatchEvent(new Event('holo-upi-updated'));
      flashNote(isHi ? 'UPI कॉन्फ़िगरेशन हटा दिया गया' : 'UPI configuration cleared');
    } catch {
      // Ignore
    }
  };

  const handleExportBackup = () => {
    const backup = {
      version: 1,
      exportedAt: new Date().toISOString(),
      card,
      studioLight,
      visualState,
      savedLooks,
      savedCards,
      wishPages,
      liveCards,
      adminControls,
      upi,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `holo-newyear-${year}-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashNote(isHi ? 'JSON बैकअप डाउनलोड हो गया!' : 'JSON backup downloaded!');
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Invalid backup format');
      }
      onImportBackup({
        card: parsed.card && typeof parsed.card === 'object' ? (parsed.card as GreetingCardData) : undefined,
        studioLight:
          parsed.studioLight && typeof parsed.studioLight === 'object'
            ? (parsed.studioLight as StudioLightConfig)
            : undefined,
        savedLooks: Array.isArray(parsed.savedLooks) ? (parsed.savedLooks as SavedLookPreset[]) : undefined,
        savedCards: Array.isArray(parsed.savedCards) ? (parsed.savedCards as SavedGreetingCard[]) : undefined,
        visualState:
          parsed.visualState && typeof parsed.visualState === 'object'
            ? (parsed.visualState as Partial<AdminVisualState>)
            : undefined,
        wishPages: Array.isArray(parsed.wishPages) ? (parsed.wishPages as WishPage[]) : undefined,
        liveCards: Array.isArray(parsed.liveCards) ? (parsed.liveCards as LiveGreetingCard[]) : undefined,
        adminControls:
          parsed.adminControls && typeof parsed.adminControls === 'object'
            ? (parsed.adminControls as AdminControlConfig)
            : undefined,
      });
      if (parsed.upi && typeof parsed.upi === 'object') {
        const u = parsed.upi as Partial<SavedUpiConfig>;
        const cleanUpi: SavedUpiConfig = {
          upiId: typeof u.upiId === 'string' ? u.upiId : '',
          payeeName: typeof u.payeeName === 'string' ? u.payeeName : '',
          amount: typeof u.amount === 'string' ? u.amount : '101',
          note: typeof u.note === 'string' ? u.note : '',
        };
        setUpi(cleanUpi);
        window.localStorage.setItem(UPI_STORAGE_KEY, JSON.stringify(cleanUpi));
        window.dispatchEvent(new Event('holo-upi-updated'));
      }
      flashNote(isHi ? 'बैकअप सफलतापूर्वक रीस्टोर हो गया!' : 'Backup restored successfully!');
    } catch {
      flashNote(isHi ? 'अमान्य JSON बैकअप फ़ाइल' : 'Invalid JSON backup file');
    }
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPinInput.trim();
    if (trimmed.length < 4 || trimmed.length > 12) {
      setPinError(isHi ? 'PIN कम से कम 4 अक्षर/अंक का होना चाहिए' : 'PIN must be 4–12 characters');
      return;
    }
    const hash = await sha256Hex(trimmed);
    try {
      window.localStorage.setItem(ADMIN_PIN_HASH_KEY, hash);
      setStoredPinHash(hash);
      setNewPinInput('');
      setPinError(null);
      flashNote(isHi ? 'स्थानीय Admin PIN सेट हो गया!' : 'Local Admin PIN enabled!');
    } catch {
      setPinError(isHi ? 'PIN सेव नहीं हो पाया' : 'Could not save PIN');
    }
  };

  const handleRemovePin = () => {
    try {
      window.localStorage.removeItem(ADMIN_PIN_HASH_KEY);
    } catch {
      // Ignore
    }
    setStoredPinHash(null);
    setUnlocked(true);
    setPinError(null);
    flashNote(isHi ? 'Admin PIN लॉक हटा दिया गया' : 'Admin PIN lock removed');
  };

  const handleUnlockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storedPinHash) {
      setUnlocked(true);
      return;
    }
    const hash = await sha256Hex(pinInput.trim());
    if (hash === storedPinHash) {
      setUnlocked(true);
      setPinInput('');
      setPinError(null);
    } else {
      setPinError(isHi ? 'गलत PIN — फिर कोशिश करें' : 'Incorrect PIN — please try again');
    }
  };

  const handleCopyCardLink = async (entry: SavedGreetingCard) => {
    const c = entry.card;
    const params = new URLSearchParams();
    if (c.recipient.trim()) params.set('to', c.recipient.trim());
    if (c.sender.trim()) params.set('from', c.sender.trim());
    if (c.message.trim()) params.set('msg', c.message.trim());
    params.set('theme', c.theme);
    params.set('lang', c.lang);
    if (c.dress && c.dress !== 'sapphire') params.set('dress', c.dress);
    const s = clampDressShade(c.dressShade);
    if (s.hue !== 0) params.set('hue', String(s.hue));
    if (s.saturation !== 100) params.set('sat', String(s.saturation));
    params.set('gift', '1');
    const url = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore clipboard failure
    }
    setCopiedCardId(entry.id);
    window.setTimeout(() => setCopiedCardId((cur) => (cur === entry.id ? null : cur)), 1800);
  };

  const tabs: Array<{ id: AdminTab; en: string; hi: string; Icon: typeof LayoutDashboard }> = [
    { id: 'overview', en: 'Overview & Themes', hi: 'ओवरव्यू व थीम', Icon: LayoutDashboard },
    { id: 'wishes', en: 'Wish Pages', hi: 'Wishes पेज', Icon: FileText },
    { id: 'livecards', en: 'Live Cards', hi: 'लाइव कार्ड्स', Icon: MailOpen },
    { id: 'stage', en: 'FX, Music & Reels', hi: 'FX, संगीत व रील', Icon: SlidersHorizontal },
    { id: 'wardrobe', en: 'Clothes Swap & BG', hi: 'क्लॉथ्स स्वैप व BG', Icon: Shirt },
    { id: 'lighting', en: 'Directional Lights', hi: 'लाइटिंग कंट्रोल', Icon: SunMedium },
    { id: 'library', en: 'Lookbook & Cards', hi: 'लुकबुक व कार्ड्स', Icon: Bookmark },
    { id: 'backup', en: 'UPI, Backup & PIN', hi: 'UPI, बैकअप व PIN', Icon: Shield },
  ];

  // Lock screen when user has configured their own local PIN
  if (!unlocked) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
        <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#060c1a] p-6 shadow-2xl">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5" style={{ color: theme.accent }} />
              <h2 className="font-display text-xl font-semibold text-white">
                {isHi ? 'Admin लॉक है' : 'Admin Console Locked'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mb-4 text-xs text-slate-400">
            {isHi
              ? 'इस डिवाइस पर सेट किया गया अपना स्थानीय PIN दर्ज करें।'
              : 'Enter the local PIN you configured on this device.'}
          </p>
          <form onSubmit={handleUnlockPin} className="space-y-3">
            <input
              type="password"
              value={pinInput}
              autoFocus
              onChange={(e) => {
                setPinInput(e.target.value);
                setPinError(null);
              }}
              placeholder={isHi ? 'PIN दर्ज करें...' : 'Enter PIN...'}
              className="w-full rounded-xl border border-white/20 bg-black/40 px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
            />
            {pinError && <p className="text-xs text-rose-400">{pinError}</p>}
            <button
              type="submit"
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#02050c] hover:opacity-90"
              style={{ backgroundColor: theme.accent }}
            >
              <Unlock className="h-4 w-4" />
              <span>{isHi ? 'अनलॉक करें' : 'Unlock Admin'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isHi ? 'स्टूडियो एडमिन कंट्रोल सेंटर' : 'Studio Admin Control Center'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050c]/88 p-2 sm:p-5 backdrop-blur-md"
    >
      <div className="flex h-full max-h-[92vh] w-full max-w-[1260px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#050b18] shadow-2xl">
        {/* Top bar */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/[0.06]"
              style={{ color: theme.accent }}
            >
              <Shield className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-semibold text-white sm:text-xl">
                {isHi ? `स्टूडियो एडमिन पैनल · ${year}` : `Studio Admin Center · ${year}`}
              </h2>
              <p className="truncate text-[11px] text-slate-400">
                {isHi ? 'सभी फ़ीचर्स का लाइव कंट्रोल और बैकअप' : 'Live control for every stage feature, preset, and backup'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {statusNote && (
              <span
                className="hidden rounded-lg border px-2.5 py-1 text-[11px] font-medium text-white sm:inline-flex"
                style={{ borderColor: `${theme.accent}88`, backgroundColor: 'rgba(255,255,255,0.06)' }}
              >
                {statusNote}
              </span>
            )}
            <button
              type="button"
              onClick={handleExportBackup}
              className="hidden cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/35 hover:text-white md:flex"
            >
              <Download className="h-3.5 w-3.5" style={{ color: theme.accent }} />
              <span>{isHi ? 'बैकअप' : 'Export'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white hover:border-white/40"
            >
              <X className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isHi ? 'बंद करें' : 'Close'}</span>
            </button>
          </div>
        </div>

        {/* Body: Sidebar tabs + Workspace */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 bg-[#030712] p-2 md:w-56 md:flex-col md:border-r md:border-b-0 md:p-3">
            {tabs.map(({ id, en, hi, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium whitespace-nowrap transition-colors ${
                    active ? 'bg-white/12 text-white' : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                  }`}
                  style={active ? { boxShadow: `inset 2px 0 0 ${theme.accent}` } : undefined}
                >
                  <Icon className="h-4 w-4 shrink-0" style={{ color: active ? theme.accent : '#64748b' }} />
                  <span>{isHi ? hi : en}</span>
                </button>
              );
            })}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Real live inventory counts */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                    <p className="text-[11px] text-slate-400">{isHi ? 'ड्रेस कलेक्शन' : 'Outfits'}</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-white">{DRESS_PRESETS.length + customDresses.length}</p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      {isHi ? `${customDresses.length} कस्टम · ${WELCOME_LOOKS.length} होस्ट्स` : `${customDresses.length} custom · ${WELCOME_LOOKS.length} hosts`}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                    <p className="text-[11px] text-slate-400">{isHi ? 'सेव किए गए लुक' : 'Saved Looks'}</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-white">{savedLooks.length}</p>
                    <p className="mt-0.5 text-[10px] text-slate-500">{isHi ? '4 सिग्नेचर प्रीसेट शामिल' : '+4 Signature Presets'}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                    <p className="text-[11px] text-slate-400">{isHi ? 'सेव कार्ड हिस्ट्री' : 'Saved Cards'}</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-white">{savedCards.length}</p>
                    <p className="mt-0.5 text-[10px] text-slate-500">{isHi ? 'ब्राउज़र में सुरक्षित' : 'Stored locally'}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                    <p className="text-[11px] text-slate-400">{isHi ? 'UPI पेमेंट QR' : 'UPI QR Status'}</p>
                    <p className="mt-1 text-base font-semibold text-white">
                      {upi.upiId.trim() && isValidUpi
                        ? isHi ? 'सक्रिय' : 'Configured'
                        : isHi ? 'सेट नहीं' : 'Not Set'}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-slate-500">
                      {upi.upiId.trim() || (isHi ? 'UPI टैब से जोड़ें' : 'Add in UPI tab')}
                    </p>
                  </div>
                </div>

                {/* Live Greeting Content Editor */}
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      {isHi ? 'लाइव मुख्य संदेश और थीम' : 'Live Hero Greeting & Theme'}
                    </h3>
                    <div className="flex items-center gap-1.5">
                      {(['hi', 'en'] as Language[]).map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => onUpdateCard({ ...card, lang: l })}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                            card.lang === l ? 'border-white/40 bg-white/15 text-white' : 'border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          {l === 'hi' ? 'हिंदी' : 'English'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-xs text-slate-300">
                      <span>{isHi ? 'प्राप्तकर्ता का नाम (To)' : 'Recipient Name (To)'}</span>
                      <input
                        type="text"
                        value={card.recipient}
                        onChange={(e) => onUpdateCard({ ...card, recipient: e.target.value })}
                        placeholder={isHi ? 'जैसे: प्रिया / परिवार' : 'e.g. Priya / Family'}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5 text-xs text-slate-300">
                      <span>{isHi ? 'प्रेषक का नाम (From)' : 'Sender Name (From)'}</span>
                      <input
                        type="text"
                        value={card.sender}
                        onChange={(e) => onUpdateCard({ ...card, sender: e.target.value })}
                        placeholder={isHi ? 'आपका नाम...' : 'Your name...'}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                  </div>

                  <label className="mt-4 flex flex-col gap-1.5 text-xs text-slate-300">
                    <span>{isHi ? 'शुभकामना संदेश' : 'Greeting Message'}</span>
                    <textarea
                      rows={3}
                      value={card.message}
                      onChange={(e) => onUpdateCard({ ...card, message: e.target.value })}
                      className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
                    />
                  </label>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-400">{isHi ? 'ग्लो थीम (6):' : 'Glow Theme (6):'}</span>
                    {(Object.keys(HOLO_THEMES) as HoloThemeId[]).map((id) => {
                      const t = HOLO_THEMES[id];
                      const active = card.theme === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onUpdateCard({ ...card, theme: id })}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                            active ? 'border-white/50 bg-white/12 text-white' : 'border-white/12 text-slate-400 hover:text-white'
                          }`}
                        >
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.accent }} />
                          <span>{isHi ? t.labelHi : t.labelEn}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-4 space-y-3 border-t border-white/10 pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-400">
                        {isHi
                          ? `स्टेज बैकग्राउंड (${STAGE_BACKGROUNDS.length} — लाइव एनिमेटेड सहित):`
                          : `Stage Background (${STAGE_BACKGROUNDS.length} incl. Animated):`}
                      </span>
                      {onUploadCustomBg && (
                        <div className="flex items-center gap-1.5">
                          <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/20 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-white hover:border-white/40">
                            <ImagePlus className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                            <span>{isHi ? 'अपनी बैकग्राउंड फ़ोटो' : 'Upload Custom BG'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  void onUploadCustomBg(f).then(() => {
                                    flashNote(isHi ? 'कस्टम बैकग्राउंड सेट हो गया!' : 'Custom background applied!');
                                  });
                                }
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {customBgImageUrl && onClearCustomBg && (
                            <button
                              type="button"
                              onClick={() => {
                                void onClearCustomBg().then(() => {
                                  flashNote(isHi ? 'कस्टम बैकग्राउंड हट गया' : 'Custom background cleared');
                                });
                              }}
                              className="cursor-pointer rounded-lg border border-rose-400/35 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-200 hover:bg-rose-500/20"
                            >
                              {isHi ? 'हटाएँ' : 'Clear BG'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {customBgImageUrl && (
                      <div className="flex items-center gap-2.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-100">
                        <img
                          src={customBgImageUrl}
                          alt="Custom stage background"
                          className="h-8 w-12 rounded border border-white/20 object-cover"
                        />
                        <span>
                          {isHi
                            ? 'आपकी अपलोड की हुई कस्टम बैकग्राउंड फ़ोटो केवल इस डिवाइस पर सक्रिय है।'
                            : 'Local uploaded background is active on this device only.'}
                        </span>
                      </div>
                    )}

                    {/* Cross-device HTTPS Custom Background URL */}
                    <div className="rounded-xl border border-sky-400/20 bg-black/30 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[11px] font-medium text-sky-200">
                          <Link2 className="h-3.5 w-3.5" />
                          <span>
                            {isHi
                              ? 'सभी डिवाइस पर सिंक होने वाला बैकग्राउंड URL (HTTPS)'
                              : 'Cross-Device Background URL (HTTPS)'}
                          </span>
                        </span>
                        {adminControls.customBgUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setCustomBgUrlDraft('');
                              onUpdateAdminControls?.({ customBgUrl: '' });
                              flashNote(isHi ? 'क्लाउड बैकग्राउंड URL हटाया गया' : 'Synced background URL cleared');
                            }}
                            className="cursor-pointer rounded border border-rose-400/35 px-2 py-0.5 text-[10px] text-rose-200 hover:bg-rose-500/15"
                          >
                            {isHi ? 'हटाएँ' : 'Clear URL'}
                          </button>
                        )}
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="url"
                          value={customBgUrlDraft}
                          onChange={(e) => setCustomBgUrlDraft(e.target.value)}
                          placeholder="https://example.com/stage-bg.jpg"
                          className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = customBgUrlDraft.trim();
                            if (trimmed && !/^https:\/\/.+/i.test(trimmed)) {
                              flashNote(isHi ? 'केवल https:// लिंक ही मान्य है' : 'Only https:// URLs are allowed');
                              return;
                            }
                            if (trimmed.length > 512) {
                              flashNote(isHi ? 'URL बहुत लंबा है (अधिकतम 512 अक्षर)' : 'URL must be 512 chars or fewer');
                              return;
                            }
                            if (trimmed && customBgImageUrl && onClearCustomBg) {
                              void onClearCustomBg();
                            }
                            onUpdateAdminControls?.({ customBgUrl: trimmed });
                            flashNote(
                              trimmed
                                ? isHi
                                  ? 'HTTPS बैकग्राउंड लागू! सभी के लिए Publish Cloud दबाएँ।'
                                  : 'HTTPS background applied! Press Publish Cloud to sync.'
                                : isHi
                                  ? 'कस्टम URL हटाया गया'
                                  : 'Custom URL cleared'
                            );
                          }}
                          className="shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold text-[#02050c]"
                          style={{ backgroundColor: theme.accent }}
                        >
                          {isHi ? 'URL लागू करें' : 'Apply URL'}
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        {isHi
                          ? 'नोट: Publish Cloud दबाने पर यह HTTPS बैकग्राउंड सभी विज़िटर्स के डिवाइस पर दिखेगा। लोकल फ़ोटो अपलोड केवल इसी डिवाइस पर रहता है।'
                          : 'Note: Press Publish Cloud to sync this HTTPS URL across all visitor devices. Local uploads stay on this device.'}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {STAGE_BACKGROUNDS.map((bg) => {
                        const active =
                          !customBgImageUrl &&
                          !adminControls.customBgUrl &&
                          (adminControls.backgroundId ?? 'midnight') === bg.id;
                        return (
                          <button
                            key={bg.id}
                            type="button"
                            onClick={() => {
                              if (customBgImageUrl && onClearCustomBg) void onClearCustomBg();
                              onUpdateAdminControls?.({
                                backgroundId: bg.id as StageBackgroundId,
                                customBgUrl: '',
                              });
                              flashNote(isHi ? `बैकग्राउंड बदला: ${bg.labelHi}` : `Background: ${bg.labelEn}`);
                            }}
                            className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs ${
                              active ? 'border-white/60 bg-white/12 text-white' : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/30'
                            }`}
                          >
                            <span
                              className={`h-5 w-5 shrink-0 rounded-md border border-white/25 ${bg.animatedClass ?? ''}`}
                              style={{ background: bg.swatch }}
                            />
                            <span className="min-w-0 flex-1 truncate text-[11px]">
                              {isHi ? bg.labelHi : bg.labelEn}
                            </span>
                            {bg.animated && (
                              <span className="shrink-0 rounded bg-sky-400/20 px-1 py-0.5 text-[8px] font-bold uppercase text-sky-200">
                                {isHi ? 'लाइव' : 'Live'}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Quick Live Triggers */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onLaunchFireworks}
                    className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white hover:border-white/40"
                  >
                    <Sparkles className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                    <span>{isHi ? 'आतिशबाज़ी चलाएँ' : 'Trigger Fireworks'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onPreviewMidnight();
                    }}
                    className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white hover:border-white/40"
                  >
                    <Sparkles className="h-3.5 w-3.5" style={{ color: theme.secondary }} />
                    <span>{isHi ? 'मिडनाइट प्रीव्यू' : 'Preview Midnight'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenGiftIntro();
                    }}
                    className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white hover:border-white/40"
                  >
                    <Palette className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                    <span>{isHi ? 'गिफ़्ट इंट्रो खोलें' : 'Launch Gift Intro'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenVRStudio();
                    }}
                    className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white hover:border-white/40"
                  >
                    <Globe className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                    <span>{isHi ? 'VR स्टूडियो खोलें' : 'Open VR Studio'}</span>
                  </button>
                  {onToggleLiteMode && (
                    <button
                      type="button"
                      onClick={onToggleLiteMode}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium ${
                        liteMode
                          ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                          : 'border-white/20 bg-white/[0.06] text-white hover:border-white/40'
                      }`}
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>
                        {liteMode
                          ? isHi
                            ? 'स्पीड मोड: चालू'
                            : 'Lite Speed Mode: ON'
                          : isHi
                            ? 'स्पीड मोड: बंद'
                            : 'Lite Speed Mode: OFF'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'wishes' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-white">
                      {isHi ? 'मल्टीपल Wishes पेज मैनेजर' : 'Multiple Wishes Pages Manager'}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {isHi
                        ? 'परिवार, दोस्तों या अलग-अलग अवसरों के लिए अलग शुभकामना पेज बनाएँ और शेयर लिंक कॉपी करें।'
                        : 'Create separate wish pages for family, friends, or events and share each with its own link.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleCreateWishPage}
                      className="flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#02050c]"
                      style={{ backgroundColor: theme.accent }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{isHi ? 'नया पेज' : 'New Page'}</span>
                    </button>
                    {cloudUser && isCloudAdmin && onPublishWishPage && (
                      <button
                        type="button"
                        onClick={() => onPublishWishPage(editingPage, activeWishPageId === editingPage.id)}
                        disabled={cloudBusy}
                        className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-400/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 disabled:opacity-50"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{isHi ? 'पेज लाइव पब्लिश करें' : 'Publish Page Live'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Page selector strip */}
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {wishPages.map((p) => {
                    const selected = p.id === editingPage.id;
                    const isActiveDefault = p.id === activeWishPageId;
                    return (
                      <div
                        key={p.id}
                        className={`rounded-xl border p-3 transition-colors ${
                          selected ? 'border-white/45 bg-white/10' : 'border-white/10 bg-[#070e1d]/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedPageId(p.id)}
                          className="w-full cursor-pointer text-left"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-semibold text-white">
                              {isHi ? p.titleHi : p.titleEn}
                            </span>
                            {isActiveDefault && (
                              <span
                                className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#02050c]"
                                style={{ backgroundColor: theme.accent }}
                              >
                                {isHi ? 'डिफ़ॉल्ट' : 'Active'}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-slate-400">
                            ?page={p.slug} · {p.wishes.length} {isHi ? 'संदेश' : 'wishes'}
                          </p>
                        </button>
                        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/10 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectActiveWishPage?.(p.id);
                              onUpdateAdminControls?.({ activeWishPageId: p.id });
                              flashNote(isHi ? 'मुख्य पेज बदल गया!' : 'Default page updated!');
                            }}
                            className="cursor-pointer rounded-lg border border-white/15 px-2 py-1 text-[10px] text-slate-200 hover:border-white/40"
                          >
                            {isHi ? 'डिफ़ॉल्ट सेट करें' : 'Set Default'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyWishPageLink(p)}
                            className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-[10px] text-slate-200 hover:border-white/40"
                          >
                            {copiedPageSlug === p.slug ? <Check className="h-3 w-3 text-emerald-300" /> : <Link2 className="h-3 w-3" />}
                            <span>{copiedPageSlug === p.slug ? (isHi ? 'कॉपी!' : 'Copied') : (isHi ? 'लिंक' : 'Link')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateWishPage(p)}
                            className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-[10px] text-slate-200 hover:border-white/40"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          {wishPages.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteWishPage(p.id)}
                              className="ml-auto cursor-pointer rounded-lg border border-rose-400/35 px-2 py-1 text-[10px] text-rose-300 hover:bg-rose-500/15"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Page metadata editor */}
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5 space-y-4">
                  <h4 className="text-sm font-semibold text-white">
                    {isHi ? 'पेज सेटिंग्स संपादित करें' : 'Edit Selected Page'}
                  </h4>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>{isHi ? 'किसके लिए नाम (Recipient)' : 'Page For (Recipient Name)'}</span>
                      <input
                        type="text"
                        value={editingPage.recipientName ?? ''}
                        onChange={(e) => updatePageById(editingPage.id, { recipientName: e.target.value.slice(0, 64) })}
                        placeholder={isHi ? 'जैसे: राहुल / शर्मा परिवार' : 'e.g. Rahul / Sharma Family'}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>URL Slug (?page=...)</span>
                      <input
                        type="text"
                        value={editingPage.slug}
                        onChange={(e) => updatePageById(editingPage.id, { slug: slugify(e.target.value) })}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>{isHi ? 'शीर्षक (हिंदी)' : 'Title (Hindi)'}</span>
                      <input
                        type="text"
                        value={editingPage.titleHi}
                        onChange={(e) => updatePageById(editingPage.id, { titleHi: e.target.value })}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>{isHi ? 'शीर्षक (English)' : 'Title (English)'}</span>
                      <input
                        type="text"
                        value={editingPage.titleEn}
                        onChange={(e) => updatePageById(editingPage.id, { titleEn: e.target.value })}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>{isHi ? 'उपशीर्षक (हिंदी)' : 'Subtitle (Hindi)'}</span>
                      <input
                        type="text"
                        value={editingPage.subtitleHi ?? ''}
                        onChange={(e) => updatePageById(editingPage.id, { subtitleHi: e.target.value })}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>{isHi ? 'उपशीर्षक (English)' : 'Subtitle (English)'}</span>
                      <input
                        type="text"
                        value={editingPage.subtitleEn ?? ''}
                        onChange={(e) => updatePageById(editingPage.id, { subtitleEn: e.target.value })}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                  </div>

                  {/* Per-page Theme & Background */}
                  <div className="space-y-2 border-t border-white/10 pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-slate-400 mr-1">{isHi ? 'पेज थीम:' : 'Page Theme:'}</span>
                      {(Object.keys(HOLO_THEMES) as HoloThemeId[]).map((tid) => {
                        const t = HOLO_THEMES[tid];
                        const active = (editingPage.themeId ?? 'sapphire') === tid;
                        return (
                          <button
                            key={tid}
                            type="button"
                            onClick={() => updatePageById(editingPage.id, { themeId: tid })}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${
                              active ? 'border-white/55 bg-white/12 text-white' : 'border-white/10 text-slate-400'
                            }`}
                          >
                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.accent }} />
                            <span>{isHi ? t.labelHi : t.labelEn}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="space-y-1">
                      <span className="text-xs text-slate-400">{isHi ? 'पेज बैकग्राउंड:' : 'Page Background:'}</span>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {STAGE_BACKGROUNDS.map((bg) => {
                          const active = (editingPage.backgroundId ?? 'midnight') === bg.id;
                          return (
                            <button
                              key={bg.id}
                              type="button"
                              onClick={() => updatePageById(editingPage.id, { backgroundId: bg.id as StageBackgroundId })}
                              className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10px] ${
                                active ? 'border-white/60 bg-white/12 text-white' : 'border-white/10 text-slate-400'
                              }`}
                            >
                              <span className="h-3.5 w-3.5 shrink-0 rounded border border-white/25" style={{ background: bg.swatch }} />
                              <span className="truncate">{isHi ? bg.labelHi : bg.labelEn}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Desktop / Mobile Page Preview */}
                <AdminWishPagePreview page={editingPage} isHi={isHi} />

                {/* Add Wish + Existing Wishes List */}
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-white">
                      {isHi ? `पेज की शुभकामनाएँ (${editingPage.wishes.length}/18)` : `Wishes on this Page (${editingPage.wishes.length}/18)`}
                    </h4>
                  </div>
                  <div className="grid gap-2.5 rounded-xl border border-white/10 bg-black/25 p-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={newWishDraft.titleHi}
                      onChange={(e) => setNewWishDraft({ ...newWishDraft, titleHi: e.target.value })}
                      placeholder={isHi ? 'शीर्षक (हिंदी)...' : 'Title (Hindi)...'}
                      className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newWishDraft.titleEn}
                      onChange={(e) => setNewWishDraft({ ...newWishDraft, titleEn: e.target.value })}
                      placeholder={isHi ? 'शीर्षक (English)...' : 'Title (English)...'}
                      className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={newWishDraft.bodyHi}
                      onChange={(e) => setNewWishDraft({ ...newWishDraft, bodyHi: e.target.value })}
                      placeholder={isHi ? 'संदेश (हिंदी)...' : 'Message (Hindi)...'}
                      className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={newWishDraft.bodyEn}
                      onChange={(e) => setNewWishDraft({ ...newWishDraft, bodyEn: e.target.value })}
                      placeholder={isHi ? 'संदेश (English)...' : 'Message (English)...'}
                      className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
                      <select
                        value={newWishDraft.category}
                        onChange={(e) =>
                          setNewWishDraft({ ...newWishDraft, category: e.target.value as Exclude<WishCategory, 'all'> })
                        }
                        className="rounded-lg border border-white/15 bg-[#070e1d] px-3 py-1.5 text-xs text-white focus:outline-none"
                      >
                        <option value="love">{isHi ? 'प्रेम (Love)' : 'Love'}</option>
                        <option value="prosperity">{isHi ? 'समृद्धि (Prosperity)' : 'Prosperity'}</option>
                        <option value="wisdom">{isHi ? 'शांति/विवेक (Wisdom)' : 'Wisdom'}</option>
                      </select>
                      <button
                        type="button"
                        onClick={handleAddWishToPage}
                        className="flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-[#02050c]"
                        style={{ backgroundColor: theme.accent }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{isHi ? 'शुभकामना जोड़ें' : 'Add Wish'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {editingPage.wishes.map((w) => (
                      <div key={w.id} className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-semibold text-white">
                              {isHi ? w.titleHi : w.titleEn}
                            </span>
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] capitalize text-slate-300">
                              {w.category}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">
                            {isHi ? w.bodyHi : w.bodyEn}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteWishFromPage(w.id)}
                          aria-label="Delete wish"
                          className="shrink-0 cursor-pointer rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'livecards' && (
              <AdminLiveCardsPanel
                theme={theme}
                isHi={isHi}
                liveCards={liveCards}
                cloudUserExists={Boolean(cloudUser)}
                isCloudAdmin={isCloudAdmin}
                cloudBusy={cloudBusy}
                onUpdateLiveCards={(next) => onUpdateLiveCards?.(next)}
                onPublishLiveCard={onPublishLiveCard}
                onDeleteLiveCardCloud={onDeleteLiveCardCloud}
                onLoadLiveCardToStage={(lc) => {
                  onLoadLiveCardToStage?.(lc);
                  onClose();
                }}
                onFlashNote={flashNote}
              />
            )}

            {activeTab === 'stage' && (
              <div className="space-y-6">
                {/* Visual FX Toggles */}
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5">
                  <h3 className="mb-3 text-sm font-semibold text-white">
                    {isHi ? 'दृश्य प्रभाव और ओवरले टॉगल' : 'Visual Effects & Layer Toggles'}
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                    {(
                      [
                        ['parallaxEnabled', '3D Tilt', '3D टिल्ट'],
                        ['scanlinesEnabled', 'Scanlines', 'स्कैनलाइन'],
                        ['beamEnabled', 'Light Sweep', 'लाइट बीम'],
                        ['edgeGlowEnabled', 'Edge Glow', 'किनारे की रोशनी'],
                        ['chromaticEnabled', 'Chromatic RGB', 'क्रोमैटिक'],
                        ['glitchEnabled', 'Glitch FX', 'ग्लिच इफ़ेक्ट'],
                        ['snowfallEnabled', 'Snowfall', 'हिमपात'],
                        ['matrixRainEnabled', 'Matrix Rain', 'मैट्रिक्स रेन'],
                        ['autoFireworks', 'Auto Fireworks', 'ऑटो आतिशबाज़ी'],
                        ['spectrumEnabled', 'Audio Spectrum', 'ऑडियो स्पेक्ट्रम'],
                        ['audioReactive', 'Audio Reactive', 'ऑडियो रिएक्टिव'],
                        ['sfxEnabled', 'Boom SFX', 'ध्वनि प्रभाव'],
                      ] as Array<[keyof AdminVisualState, string, string]>
                    ).map(([key, en, hi]) => {
                      const on = Boolean(visualState[key]);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => onUpdateVisual({ [key]: !on })}
                          className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                            on ? 'border-white/40 bg-white/12 text-white' : 'border-white/10 bg-black/25 text-slate-400 hover:text-white'
                          }`}
                        >
                          <span>{isHi ? hi : en}</span>
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: on ? theme.accent : '#334155' }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Neon Border, Aura & Motion */}
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5 space-y-4">
                    <h3 className="text-sm font-semibold text-white">
                      {isHi ? 'नियॉन बॉर्डर कॉन्फ़िग' : 'Neon Border Configuration'}
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(['off', 'pulse', 'prism', 'corners'] as NeonBorderStyle[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            onUpdateVisual({ neonBorder: { ...visualState.neonBorder, style: st } })
                          }
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs capitalize ${
                            visualState.neonBorder.style === st
                              ? 'border-white/45 bg-white/14 text-white'
                              : 'border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {NEON_BORDER_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            onUpdateVisual({ neonBorder: { ...visualState.neonBorder, color: c.id } })
                          }
                          title={isHi ? c.labelHi : c.labelEn}
                          className={`h-6 w-6 cursor-pointer rounded-full border-2 ${
                            visualState.neonBorder.color === c.id ? 'scale-110 border-white' : 'border-transparent opacity-70'
                          }`}
                          style={{ background: c.swatchHex }}
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['soft', 'bright', 'ultra'] as NeonBorderIntensity[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() =>
                            onUpdateVisual({ neonBorder: { ...visualState.neonBorder, intensity: lvl } })
                          }
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs capitalize ${
                            visualState.neonBorder.intensity === lvl
                              ? 'border-white/45 bg-white/14 text-white'
                              : 'border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5 space-y-4">
                    <h3 className="text-sm font-semibold text-white">
                      {isHi ? 'ऑरा, स्पार्क्स और स्पीड' : 'Aura, Symbols & Speed'}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-slate-400 mr-1">{isHi ? 'ऑरा:' : 'Aura:'}</span>
                      {(['subtle', 'balanced', 'radiant'] as AuraIntensity[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => onUpdateVisual({ auraIntensity: lvl })}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 capitalize ${
                            visualState.auraIntensity === lvl
                              ? 'border-white/45 bg-white/14 text-white'
                              : 'border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-slate-400 mr-1">{isHi ? 'प्रतीक:' : 'Symbols:'}</span>
                      {(['all', 'stars', 'hearts', 'music', 'none'] as FestiveSymbolMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onUpdateVisual({ symbolMode: m })}
                          className={`cursor-pointer rounded-lg border px-2 py-1 capitalize ${
                            visualState.symbolMode === m
                              ? 'border-white/45 bg-white/14 text-white'
                              : 'border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-slate-400 mr-1">{isHi ? 'कर्सर ट्रेल:' : 'Trail:'}</span>
                      {(['sparks', 'stars', 'hearts'] as TrailShape[]).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => onUpdateVisual({ trailShape: s })}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 capitalize ${
                            visualState.trailShape === s
                              ? 'border-white/45 bg-white/14 text-white'
                              : 'border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <div className="flex justify-between">
                        <span>{isHi ? 'इफ़ेक्ट स्पीड' : 'FX Speed'}</span>
                        <span className="font-mono text-slate-400">{visualState.fxSpeed.toFixed(2)}×</span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={2.5}
                        step={0.05}
                        value={visualState.fxSpeed}
                        onChange={(e) => onUpdateVisual({ fxSpeed: Number(e.target.value) })}
                        className="h-1.5 w-full cursor-pointer accent-sky-400"
                      />
                    </label>
                  </div>
                </div>

                {/* Live Music Console Control */}
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Music className="h-4 w-4" style={{ color: theme.accent }} />
                      <h3 className="text-sm font-semibold text-white">
                        {isHi ? 'संगीत और वॉल्यूम कंट्रोल' : 'Audio & Track Controller'}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={onTogglePlay}
                      className="flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-[#02050c]"
                      style={{ backgroundColor: theme.accent }}
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                      <span>{isPlaying ? (isHi ? 'रोकें' : 'Pause') : (isHi ? 'चलाएँ' : 'Play')}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {TRACKS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSelectTrack(t.id)}
                        className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs ${
                          trackId === t.id ? 'border-white/45 bg-white/14 text-white' : 'border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {isHi ? t.titleHi : t.titleEn}
                      </button>
                    ))}
                  </div>
                  <label className="mt-4 flex flex-col gap-1 text-xs text-slate-300">
                    <div className="flex justify-between">
                      <span>{isHi ? 'वॉल्यूम' : 'Volume'}</span>
                      <span className="font-mono text-slate-400">{Math.round(volume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={volume}
                      onChange={(e) => onVolumeChange(Number(e.target.value))}
                      className="h-1.5 w-full cursor-pointer accent-sky-400"
                    />
                  </label>
                </div>

                {/* Admin Fixed Music & Reels Controls */}
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border border-white/15 bg-[#070e1d]/90 p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Lock className="h-4 w-4" style={{ color: theme.accent }} />
                        <h3 className="text-sm font-semibold text-white">
                          {isHi ? 'म्यूज़िक फिक्स / लॉक (Admin)' : 'Fix & Lock Music (Admin)'}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateAdminControls?.({ lockMusic: !adminControls.lockMusic })
                        }
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          adminControls.lockMusic
                            ? 'border-amber-400/70 bg-amber-400/20 text-amber-200'
                            : 'border-white/15 text-slate-300'
                        }`}
                      >
                        {adminControls.lockMusic ? (isHi ? 'लॉक्ड' : 'Locked') : isHi ? 'अनलॉक्ड' : 'Unlocked'}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {isHi
                        ? 'लॉक होने पर विज़िटर केवल Play/Pause कर सकेंगे; ट्रैक, वॉल्यूम और MP3 अपलोड फिक्स रहेगा।'
                        : 'When locked, visitors can only Play/Pause; track, volume, SFX, and upload stay fixed.'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {TRACKS.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            onUpdateAdminControls?.({ fixedTrackId: t.id });
                            onSelectTrack(t.id);
                          }}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs ${
                            adminControls.fixedTrackId === t.id
                              ? 'border-white/50 bg-white/15 text-white'
                              : 'border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          {isHi ? t.titleHi : t.titleEn}
                        </button>
                      ))}
                    </div>
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <div className="flex justify-between">
                        <span>{isHi ? 'डिफ़ॉल्ट वॉल्यूम' : 'Fixed Default Volume'}</span>
                        <span className="font-mono text-slate-400">{Math.round(adminControls.fixedVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={adminControls.fixedVolume}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          onUpdateAdminControls?.({ fixedVolume: v });
                          onVolumeChange(v);
                        }}
                        className="h-1.5 w-full cursor-pointer accent-sky-400"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const nextSfx = !adminControls.fixedSfxEnabled;
                        onUpdateAdminControls?.({ fixedSfxEnabled: nextSfx });
                        onUpdateVisual({ sfxEnabled: nextSfx });
                      }}
                      className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs ${
                        adminControls.fixedSfxEnabled
                          ? 'border-white/40 bg-white/12 text-white'
                          : 'border-white/10 text-slate-400'
                      }`}
                    >
                      {isHi ? 'आतिशबाज़ी SFX: ' : 'Firework SFX: '}
                      {adminControls.fixedSfxEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="rounded-2xl border border-white/15 bg-[#070e1d]/90 p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Film className="h-4 w-4" style={{ color: theme.secondary }} />
                        <h3 className="text-sm font-semibold text-white">
                          {isHi ? 'रील्स फिक्स / लॉक (Admin)' : 'Fix & Lock Reels (Admin)'}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateAdminControls?.({ lockReels: !adminControls.lockReels })
                        }
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          adminControls.lockReels
                            ? 'border-amber-400/70 bg-amber-400/20 text-amber-200'
                            : 'border-white/15 text-slate-300'
                        }`}
                      >
                        {adminControls.lockReels ? (isHi ? 'लॉक्ड' : 'Locked') : isHi ? 'अनलॉक्ड' : 'Unlocked'}
                      </button>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-400 mr-1">{isHi ? 'फ़ॉर्मैट:' : 'Format:'}</span>
                        {(['reels', 'widescreen', 'square'] as ReelFormatId[]).map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => onUpdateAdminControls?.({ fixedReelFormat: fmt })}
                            className={`cursor-pointer rounded-lg border px-2.5 py-1 capitalize ${
                              adminControls.fixedReelFormat === fmt
                                ? 'border-white/50 bg-white/15 text-white'
                                : 'border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            {fmt === 'reels' ? '9:16' : fmt === 'widescreen' ? '16:9' : '1:1'}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-400 mr-1">{isHi ? 'अवधि:' : 'Duration:'}</span>
                        {([4, 6, 8] as Array<4 | 6 | 8>).map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => onUpdateAdminControls?.({ fixedReelDurationSec: sec })}
                            className={`cursor-pointer rounded-lg border px-2.5 py-1 ${
                              adminControls.fixedReelDurationSec === sec
                                ? 'border-white/50 bg-white/15 text-white'
                                : 'border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-400 mr-1">{isHi ? 'रील संगीत:' : 'Reel Track:'}</span>
                        {TRACKS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onUpdateAdminControls?.({ fixedReelTrackId: t.id })}
                            className={`cursor-pointer rounded-lg border px-2 py-1 ${
                              adminControls.fixedReelTrackId === t.id
                                ? 'border-white/50 bg-white/15 text-white'
                                : 'border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            {isHi ? t.titleHi : t.titleEn}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateAdminControls?.({ fixedReelIncludeAudio: !adminControls.fixedReelIncludeAudio })
                        }
                        className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs ${
                          adminControls.fixedReelIncludeAudio
                            ? 'border-white/40 bg-white/12 text-white'
                            : 'border-white/10 text-slate-400'
                        }`}
                      >
                        {isHi ? 'रील में ऑडियो शामिल: ' : 'Reel Audio: '}
                        {adminControls.fixedReelIncludeAudio ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'wardrobe' && (
              <div className="space-y-6">
                {/* Admin Dress Book Lock & Background Removal */}
                <div className="rounded-2xl border border-amber-400/25 bg-[#070e1d]/90 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                        <Lock className="h-4 w-4 text-amber-300" />
                        <span>{isHi ? 'ड्रेस बुक लॉक और बैकग्राउंड हटाएँ (केवल Admin)' : 'Dress Book Lock & Background Remover (Admin Only)'}</span>
                      </h3>
                      <p className="mt-1 text-xs text-slate-400">
                        {isHi
                          ? 'जब लॉक चालू हो तो मुख्य पेज, ड्रेस बुक और कार्ड से केवल Admin ही ड्रेस बदल या बैकग्राउंड हटा सकता है।'
                          : 'When locked, only Admin can change dresses, upload portraits, or remove backgrounds.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateAdminControls?.({ lockDress: !adminControls.lockDress })}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                          adminControls.lockDress
                            ? 'border-amber-400/70 bg-amber-400/20 text-amber-100'
                            : 'border-white/20 bg-white/[0.05] text-slate-200'
                        }`}
                      >
                        {adminControls.lockDress ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        <span>
                          {adminControls.lockDress
                            ? isHi ? 'ड्रेस लॉक: चालू (Admin Only)' : 'Dress Lock: ON'
                            : isHi ? 'ड्रेस लॉक: बंद' : 'Dress Lock: OFF'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateAdminControls?.({ removeBackground: !adminControls.removeBackground })
                        }
                        className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                          adminControls.removeBackground
                            ? 'border-sky-400/70 bg-sky-400/20 text-sky-100'
                            : 'border-white/20 bg-white/[0.05] text-slate-200'
                        }`}
                      >
                        <Eraser className="h-3.5 w-3.5" />
                        <span>
                          {adminControls.removeBackground
                            ? isHi ? 'स्टेज बैकग्राउंड: हटा हुआ' : 'Cutout Mode: ON'
                            : isHi ? 'स्टेज बैकग्राउंड: चालू' : 'Cutout Mode: OFF'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Smart Cutout Tool */}
                  <div className="flex flex-col gap-4 rounded-xl border border-white/10 bg-black/30 p-3.5 sm:flex-row sm:items-center">
                    <div
                      className="h-24 w-20 shrink-0 overflow-hidden rounded-lg border border-white/20"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)',
                        backgroundSize: '12px 12px',
                        backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
                        backgroundColor: '#0f172a',
                      }}
                    >
                      <img
                        src={bgPreviewUrl || customPhotoUrl || activeDress.imagePath}
                        alt="Cutout preview"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="flex-1 space-y-2.5">
                      <label className="flex flex-col gap-1 text-xs text-slate-300">
                        <div className="flex justify-between">
                          <span>{isHi ? 'बैकग्राउंड हटाने की सटीकता (Tolerance)' : 'Background Removal Tolerance'}</span>
                          <span className="font-mono text-slate-400">{bgTolerance}</span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={90}
                          value={bgTolerance}
                          onChange={(e) => setBgTolerance(Number(e.target.value))}
                          className="h-1.5 w-full cursor-pointer accent-sky-400"
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleRunBgRemoval()}
                          disabled={bgWorking}
                          className="flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#02050c] disabled:opacity-50"
                          style={{ backgroundColor: theme.accent }}
                        >
                          <Eraser className="h-3.5 w-3.5" />
                          <span>
                            {bgWorking
                              ? isHi ? 'हटा रहे हैं...' : 'Removing...'
                              : isHi ? 'फ़ोटो का बैकग्राउंड हटाएँ' : 'Remove Image Background'}
                          </span>
                        </button>
                        {(bgPreviewUrl || customPhotoUrl) && (
                          <button
                            type="button"
                            onClick={() => {
                              setBgPreviewUrl(null);
                              onClearCustomPhoto();
                              onUpdateAdminControls?.({ removeBackground: false });
                              flashNote(isHi ? 'ओरिजिनल पोर्ट्रेट वापस आ गया' : 'Original portrait restored');
                            }}
                            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 px-3 py-2 text-xs text-slate-200 hover:border-white/40"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>{isHi ? 'ओरिजिनल वापस लाएँ' : 'Restore Original'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Unlimited Custom Dresses & Clothes Swap Technology */}
                <AdminClothesSwapPanel
                  theme={theme}
                  card={card}
                  isHi={isHi}
                  customPhotoUrl={customPhotoUrl}
                  customDresses={customDresses}
                  onAddCustomDress={async (item) => {
                    if (onAddCustomDress) await onAddCustomDress(item);
                  }}
                  onUpdateCustomDress={
                    onUpdateCustomDress
                      ? async (item) => {
                          await onUpdateCustomDress(item);
                        }
                      : undefined
                  }
                  onReorderCustomDresses={
                    onReorderCustomDresses
                      ? async (next) => {
                          await onReorderCustomDresses(next);
                        }
                      : undefined
                  }
                  onDeleteCustomDress={async (id) => {
                    if (onDeleteCustomDress) await onDeleteCustomDress(id);
                  }}
                  onApplyCustomDress={(item) => {
                    onApplyCustomDress?.(item);
                  }}
                  onUpdateCard={onUpdateCard}
                  onClearCustomPhoto={onClearCustomPhoto}
                  onFlashNote={flashNote}
                  cloudSyncEnabled={Boolean(cloudUser && isCloudAdmin)}
                  cloudBusy={cloudBusy}
                  onSyncAllDressesToCloud={onSyncAllDressesToCloud}
                />

                {/* Custom Photo Manager */}
                <div className="flex flex-col gap-4 rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-[#02050c]">
                      <img
                        src={customPhotoUrl || activeDress.imagePath}
                        alt="Active portrait"
                        className="h-full w-full object-contain"
                        style={{
                          filter: buildDressImageFilter(activeFinish.cssFilter, activeShade),
                        }}
                      />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        {customPhotoUrl
                          ? isHi ? 'कस्टम फ़ोटो सक्रिय है' : 'Custom Photo Active'
                          : isHi ? 'ड्रेस पोर्ट्रेट सक्रिय है' : 'Dress Portrait Active'}
                      </h3>
                      <p className="mt-1 text-xs text-slate-400">
                        {isHi
                          ? `${activeDress.labelHi} · ${activeFinish.labelHi}`
                          : `${activeDress.labelEn} · ${activeFinish.labelEn}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          onUploadCustomPhoto(f);
                          flashNote(isHi ? 'फ़ोटो अपडेट हो गई!' : 'Custom photo updated!');
                        }
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#02050c]"
                      style={{ backgroundColor: theme.accent }}
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>{customPhotoUrl ? (isHi ? 'फ़ोटो बदलें' : 'Replace Photo') : (isHi ? 'अपनी फ़ोटो अपलोड करें' : 'Upload Photo')}</span>
                    </button>
                    {customPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          onClearCustomPhoto();
                          flashNote(isHi ? 'ड्रेस पोर्ट्रेट रीस्टोर हो गया' : 'Reset to dress portrait');
                        }}
                        className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-400/40 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{isHi ? 'हटाएँ' : 'Remove'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDressGallery();
                      }}
                      className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white hover:border-white/35"
                    >
                      <Rotate3d className="h-3.5 w-3.5" />
                      <span>{isHi ? '3D गैलरी' : '3D Gallery'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenVRMode();
                      }}
                      className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white hover:border-white/35"
                    >
                      <Glasses className="h-3.5 w-3.5" />
                      <span>WebXR</span>
                    </button>
                  </div>
                </div>

                {/* Shade & Fabric Finish */}
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <div className="flex justify-between">
                        <span>{isHi ? 'रंग (Hue)' : 'Colour Hue'}</span>
                        <span className="font-mono text-slate-400">{activeShade.hue}°</span>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        value={activeShade.hue}
                        onChange={(e) =>
                          onUpdateCard({
                            ...card,
                            dressShade: clampDressShade({ ...activeShade, hue: Number(e.target.value) }),
                          })
                        }
                        className="h-1.5 w-full cursor-pointer accent-sky-400"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <div className="flex justify-between">
                        <span>{isHi ? 'गहराई (Saturation)' : 'Saturation'}</span>
                        <span className="font-mono text-slate-400">{activeShade.saturation}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={200}
                        value={activeShade.saturation}
                        onChange={(e) =>
                          onUpdateCard({
                            ...card,
                            dressShade: clampDressShade({ ...activeShade, saturation: Number(e.target.value) }),
                          })
                        }
                        className="h-1.5 w-full cursor-pointer accent-sky-400"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-400">{isHi ? 'फ़ैब्रिक फ़िनिश:' : 'Fabric Finish:'}</span>
                    {FABRIC_FINISHES.map((fin) => (
                      <button
                        key={fin.id}
                        type="button"
                        onClick={() => onUpdateCard({ ...card, fabricFinish: fin.id as FabricFinishId })}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs ${
                          (card.fabricFinish ?? 'sequin') === fin.id
                            ? 'border-white/45 bg-white/14 text-white'
                            : 'border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {isHi ? fin.labelHi : fin.labelEn}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCard({
                          ...card,
                          dressShade: { ...DEFAULT_DRESS_SHADE },
                          fabricFinish: 'sequin',
                        })
                      }
                      className="ml-auto cursor-pointer text-xs text-slate-400 hover:text-white"
                    >
                      {isHi ? 'शेड रीसेट' : 'Reset Shade'}
                    </button>
                  </div>
                </div>

                {/* All 16 Dresses Selector */}
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      {isHi ? 'सभी 16 ड्रेस चुनें' : 'All 16 Outfits'}
                    </h3>
                    <div className="flex gap-1.5 text-xs">
                      {(['all', 'western', 'traditional'] as DressCategory[]).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setDressFilter(cat)}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 capitalize ${
                            dressFilter === cat
                              ? 'border-white/45 bg-white/14 text-white'
                              : 'border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                    {filteredDresses.map((d) => {
                      const active = activeDress.id === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            onClearCustomPhoto();
                            onUpdateCard({ ...card, dress: d.id as DressId });
                          }}
                          className={`cursor-pointer overflow-hidden rounded-xl border text-left transition-all ${
                            active ? 'border-white/60 bg-white/12' : 'border-white/10 bg-black/30 hover:border-white/30'
                          }`}
                          style={active ? { borderColor: d.accentHex } : undefined}
                        >
                          <div className="aspect-[3/4] w-full overflow-hidden bg-[#02050c]">
                            <img src={d.imagePath} alt={d.labelEn} className="h-full w-full object-contain" />
                          </div>
                          <p className="truncate px-1.5 py-1 text-[10px] font-medium text-white">
                            {isHi ? d.labelHi : d.labelEn}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'lighting' && (
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5 lg:col-span-5 flex flex-col items-center justify-center">
                  <div
                    className="relative h-56 w-56 rounded-full border border-white/15 bg-[#02050c]"
                    style={{
                      backgroundImage: `radial-gradient(circle at ${50 + Math.sin((studioLight.azimuth * Math.PI) / 180) * 38}% ${50 - (studioLight.elevation / 90) * 38}%, ${studioLight.keyHex}66 0%, transparent 56%), radial-gradient(circle at ${50 - Math.sin((studioLight.azimuth * Math.PI) / 180) * 34}% 65%, ${studioLight.rimHex}3d 0%, transparent 52%)`,
                    }}
                  >
                    <div
                      aria-hidden="true"
                      className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-lg"
                      style={{
                        left: `${50 + Math.sin((studioLight.azimuth * Math.PI) / 180) * 38}%`,
                        top: `${50 - (studioLight.elevation / 90) * 38}%`,
                        backgroundColor: studioLight.keyHex,
                        boxShadow: `0 0 18px ${studioLight.keyHex}`,
                      }}
                    />
                    <span className="absolute inset-0 flex items-center justify-center font-mono text-xs text-slate-300">
                      {Math.round(studioLight.azimuth)}° / {Math.round(studioLight.elevation)}°
                    </span>
                  </div>
                  <p className="mt-4 text-xs text-slate-400">
                    {isHi ? 'यह लाइटिंग सभी मंचों और VR स्टूडियो में लाइव सिंक होती है' : 'Synced live to Main Stage, Welcome Girls & VR Studio'}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5 space-y-4 lg:col-span-7">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white">
                      {isHi ? 'डायरेक्शनल लाइट कंट्रोल' : 'Directional Light Controls'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onUpdateLight(DEFAULT_STUDIO_LIGHT)}
                      className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-slate-300 hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{isHi ? 'रीसेट' : 'Reset'}</span>
                    </button>
                  </div>

                  <label className="flex flex-col gap-1 text-xs text-slate-300">
                    <div className="flex justify-between">
                      <span>{isHi ? 'कोण (Azimuth)' : 'Angle (Azimuth)'}</span>
                      <span className="font-mono text-slate-400">{Math.round(studioLight.azimuth)}°</span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={studioLight.azimuth}
                      onChange={(e) => onUpdateLight({ ...studioLight, azimuth: Number(e.target.value) })}
                      className="h-1.5 w-full cursor-pointer accent-sky-400"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs text-slate-300">
                    <div className="flex justify-between">
                      <span>{isHi ? 'ऊँचाई (Elevation)' : 'Height (Elevation)'}</span>
                      <span className="font-mono text-slate-400">{Math.round(studioLight.elevation)}°</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={85}
                      value={studioLight.elevation}
                      onChange={(e) => onUpdateLight({ ...studioLight, elevation: Number(e.target.value) })}
                      className="h-1.5 w-full cursor-pointer accent-sky-400"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs text-slate-300">
                    <div className="flex justify-between">
                      <span>{isHi ? 'चमक (Intensity)' : 'Intensity'}</span>
                      <span className="font-mono text-slate-400">{Math.round(studioLight.intensity)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={150}
                      value={studioLight.intensity}
                      onChange={(e) => onUpdateLight({ ...studioLight, intensity: Number(e.target.value) })}
                      className="h-1.5 w-full cursor-pointer accent-sky-400"
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400">{isHi ? 'मुख्य रंग:' : 'Key:'}</span>
                      {KEY_LIGHT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => onUpdateLight({ ...studioLight, keyHex: hex })}
                          className={`h-5 w-5 cursor-pointer rounded-full border-2 ${
                            studioLight.keyHex.toLowerCase() === hex ? 'scale-110 border-white' : 'border-transparent opacity-75'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <input
                        type="color"
                        value={studioLight.keyHex}
                        onChange={(e) => onUpdateLight({ ...studioLight, keyHex: e.target.value })}
                        className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400">{isHi ? 'रिम रंग:' : 'Rim:'}</span>
                      <input
                        type="color"
                        value={studioLight.rimHex}
                        onChange={(e) => onUpdateLight({ ...studioLight, rimHex: e.target.value })}
                        className="h-6 w-8 cursor-pointer rounded border border-white/20 bg-transparent"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onUpdateLight({ ...studioLight, autoSweep: !studioLight.autoSweep })}
                    className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-medium ${
                      studioLight.autoSweep ? 'border-white/45 bg-white/14 text-white' : 'border-white/12 text-slate-400 hover:text-white'
                    }`}
                  >
                    {studioLight.autoSweep
                      ? isHi ? 'ऑटो स्वीप चालू है' : 'Auto Sweep: ON'
                      : isHi ? 'ऑटो स्वीप बंद है' : 'Auto Sweep: OFF'}
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'library' && (
              <div className="space-y-6">
                {/* Saved Looks Manager */}
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5">
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <h3 className="text-sm font-semibold text-white">
                      {isHi ? `सेव किए गए लुक (${savedLooks.length})` : `Saved Looks (${savedLooks.length})`}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={newLookName}
                        onChange={(e) => setNewLookName(e.target.value)}
                        placeholder={isHi ? 'नया लुक नाम...' : 'Preset name...'}
                        className="rounded-lg border border-white/15 bg-black/35 px-3 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onSaveLook(newLookName.trim() || undefined);
                          setNewLookName('');
                          flashNote(isHi ? 'लुक सेव हो गया!' : 'Look saved!');
                        }}
                        className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold text-[#02050c]"
                        style={{ backgroundColor: theme.accent }}
                      >
                        {isHi ? '+ वर्तमान लुक सेव' : '+ Save Current'}
                      </button>
                      {savedLooks.length > 0 && (
                        <button
                          type="button"
                          onClick={onClearAllLooks}
                          className="cursor-pointer rounded-lg border border-rose-400/40 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/10"
                        >
                          {isHi ? 'सभी हटाएँ' : 'Clear All'}
                        </button>
                      )}
                    </div>
                  </div>

                  {savedLooks.length === 0 ? (
                    <p className="text-xs text-slate-400">{isHi ? 'अभी कोई कस्टम लुक सेव नहीं है।' : 'No custom saved looks yet.'}</p>
                  ) : (
                    <div className="space-y-2">
                      {savedLooks.map((l) => {
                        const d = getDressById(l.dressId);
                        const fin = getFabricFinishById(l.fabricFinish);
                        const isEdit = editingLookId === l.id;
                        return (
                          <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 p-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <img src={d.imagePath} alt={l.name} className="h-11 w-9 rounded bg-[#02050c] object-contain" />
                              <div className="min-w-0">
                                {isEdit ? (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="text"
                                      value={editingLookName}
                                      onChange={(e) => setEditingLookName(e.target.value)}
                                      className="rounded border border-white/25 bg-black/50 px-2 py-0.5 text-xs text-white"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (editingLookName.trim()) onRenameLook(l.id, editingLookName.trim());
                                        setEditingLookId(null);
                                      }}
                                      className="cursor-pointer rounded bg-white/15 p-1 text-white"
                                    >
                                      <Check className="h-3 w-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <p className="truncate text-xs font-semibold text-white">{l.name}</p>
                                )}
                                <p className="text-[10px] text-slate-400">
                                  {isHi ? d.labelHi : d.labelEn} · {isHi ? fin.labelHi : fin.labelEn} · {Math.round(l.light.azimuth)}°/{Math.round(l.light.elevation)}°
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onApplyLook(l)}
                                className="cursor-pointer rounded-lg bg-white/12 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20"
                              >
                                {isHi ? 'लागू करें' : 'Apply'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenLookInVR(l);
                                }}
                                className="cursor-pointer rounded-lg border border-white/15 p-1.5 text-slate-200 hover:text-white"
                                title="VR Studio"
                              >
                                <Globe className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLookId(l.id);
                                  setEditingLookName(l.name);
                                }}
                                className="cursor-pointer rounded-lg border border-white/15 p-1.5 text-slate-300 hover:text-white"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteLook(l.id)}
                                className="cursor-pointer rounded-lg border border-white/15 p-1.5 text-rose-300 hover:border-rose-400/50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Saved Cards Manager */}
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MailOpen className="h-4 w-4" style={{ color: theme.accent }} />
                      <h3 className="text-sm font-semibold text-white">
                        {isHi ? `सेव कार्ड हिस्ट्री (${savedCards.length})` : `Saved Greeting Cards (${savedCards.length})`}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSaveCurrentCard();
                          flashNote(isHi ? 'वर्तमान कार्ड सेव हुआ!' : 'Current card saved!');
                        }}
                        className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold text-[#02050c]"
                        style={{ backgroundColor: theme.accent }}
                      >
                        {isHi ? '+ कार्ड सेव' : '+ Save Current'}
                      </button>
                      {savedCards.length > 0 && (
                        <button
                          type="button"
                          onClick={onClearAllCards}
                          className="cursor-pointer rounded-lg border border-rose-400/40 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/10"
                        >
                          {isHi ? 'सभी हटाएँ' : 'Clear All'}
                        </button>
                      )}
                    </div>
                  </div>
                  {savedCards.length === 0 ? (
                    <p className="text-xs text-slate-400">{isHi ? 'अभी कोई कार्ड सेव नहीं है।' : 'No saved greeting cards yet.'}</p>
                  ) : (
                    <div className="space-y-2">
                      {savedCards.map((entry) => (
                        <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 p-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-white">
                              {entry.card.recipient.trim() || (isHi ? 'प्रिय मित्र' : 'New Year Greeting')}
                              {entry.card.sender.trim() ? ` · ${entry.card.sender.trim()}` : ''}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">{entry.card.message}</p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onLoadSavedCard(entry);
                                onClose();
                              }}
                              className="cursor-pointer rounded-lg bg-white/12 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20"
                            >
                              {isHi ? 'लोड करें' : 'Load'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyCardLink(entry)}
                              className="cursor-pointer rounded-lg border border-white/15 p-1.5 text-slate-200 hover:text-white"
                            >
                              {copiedCardId === entry.id ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Link2 className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSavedCard(entry.id)}
                              className="cursor-pointer rounded-lg border border-white/15 p-1.5 text-rose-300 hover:border-rose-400/50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'backup' && (
              <div className="space-y-6">
                {/* Firebase Cloud Sync & Google Sign-In */}
                <div className="rounded-2xl border border-white/15 bg-[#070e1d]/90 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {cloudUser ? (
                        <Cloud className="h-4 w-4" style={{ color: theme.accent }} />
                      ) : (
                        <CloudOff className="h-4 w-4 text-slate-400" />
                      )}
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          {isHi ? 'Firebase क्लाउड सिंक' : 'Firebase Cloud Sync'}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          {cloudUser
                            ? `${cloudUser.email ?? 'Signed in'}${isCloudAdmin ? (isHi ? ' · एडमिन सत्यापित' : ' · Admin Verified') : ''}`
                            : isHi
                              ? 'सभी डिवाइस पर ग्रीटिंग, ड्रेस, लाइट और UPI लाइव सिंक करने के लिए साइन इन करें।'
                              : 'Sign in with Google to publish live config to all devices and sync your library.'}
                        </p>
                      </div>
                    </div>

                    {cloudUser ? (
                      onCloudSignOut && (
                        <button
                          type="button"
                          onClick={onCloudSignOut}
                          disabled={cloudBusy}
                          className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/40 hover:text-white disabled:opacity-50"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>{isHi ? 'साइन आउट' : 'Sign Out'}</span>
                        </button>
                      )
                    ) : (
                      onCloudSignIn && (
                        <button
                          type="button"
                          onClick={onCloudSignIn}
                          disabled={cloudBusy}
                          className="flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-[#02050c] disabled:opacity-50"
                          style={{ backgroundColor: theme.accent }}
                        >
                          <LogIn className="h-3.5 w-3.5" />
                          <span>{isHi ? 'Google से साइन इन' : 'Sign in with Google'}</span>
                        </button>
                      )
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {onPullCloud && (
                      <button
                        type="button"
                        onClick={onPullCloud}
                        disabled={cloudBusy}
                        className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white hover:border-white/40 disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${cloudBusy ? 'animate-spin' : ''}`} />
                        <span>{isHi ? 'क्लाउड से लोड करें' : 'Pull Live Config'}</span>
                      </button>
                    )}
                    {cloudUser && onSyncUserLibrary && (
                      <button
                        type="button"
                        onClick={onSyncUserLibrary}
                        disabled={cloudBusy}
                        className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white hover:border-white/40 disabled:opacity-50"
                      >
                        <Cloud className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                        <span>{isHi ? 'लुक्स व कार्ड सिंक करें' : 'Sync Looks & Cards'}</span>
                      </button>
                    )}
                    {cloudUser && isCloudAdmin && onPublishCloud && (
                      <button
                        type="button"
                        onClick={() => onPublishCloud(upi)}
                        disabled={cloudBusy}
                        className="flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-[#02050c] disabled:opacity-50"
                        style={{ backgroundColor: theme.accent }}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{isHi ? 'सभी के लिए लाइव पब्लिश करें' : 'Publish Live to All Devices'}</span>
                      </button>
                    )}
                  </div>

                  {cloudMessage && (
                    <p className="text-[11px] font-medium text-emerald-300">{cloudMessage}</p>
                  )}
                </div>

                {/* Live UPI Payment Manager */}
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <IndianRupee className="h-4 w-4" style={{ color: theme.accent }} />
                    <h3 className="text-sm font-semibold text-white">
                      {isHi ? 'UPI पेमेंट QR सेटिंग्स' : 'UPI Gift Payment Settings'}
                    </h3>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>UPI ID</span>
                      <input
                        type="text"
                        value={upi.upiId}
                        onChange={(e) => setUpi({ ...upi, upiId: e.target.value })}
                        placeholder="name@upi"
                        className={`rounded-xl border bg-black/35 px-3 py-2 text-sm text-white focus:outline-none ${
                          isValidUpi ? 'border-white/15 focus:border-sky-400' : 'border-rose-400/70'
                        }`}
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>{isHi ? 'प्राप्तकर्ता का नाम' : 'Payee Name'}</span>
                      <input
                        type="text"
                        value={upi.payeeName}
                        onChange={(e) => setUpi({ ...upi, payeeName: e.target.value })}
                        placeholder={isHi ? 'नाम...' : 'Your name...'}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>{isHi ? 'डिफ़ॉल्ट राशि (₹)' : 'Default Amount (₹)'}</span>
                      <input
                        type="text"
                        value={upi.amount}
                        onChange={(e) => setUpi({ ...upi, amount: e.target.value })}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>{isHi ? 'भुगतान नोट' : 'Payment Note'}</span>
                      <input
                        type="text"
                        value={upi.note}
                        onChange={(e) => setUpi({ ...upi, note: e.target.value })}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSaveUpi}
                      className="cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-[#02050c]"
                      style={{ backgroundColor: theme.accent }}
                    >
                      {isHi ? 'UPI सेव व सिंक करें' : 'Save & Sync UPI Live'}
                    </button>
                    <button
                      type="button"
                      onClick={handleClearUpi}
                      className="cursor-pointer rounded-xl border border-white/15 px-3.5 py-2 text-xs text-slate-300 hover:text-white"
                    >
                      {isHi ? 'UPI हटाएँ' : 'Clear UPI'}
                    </button>
                  </div>
                </div>

                {/* JSON Backup Export / Import */}
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-white">
                    {isHi ? 'बैकअप एक्सपोर्ट और इम्पोर्ट (JSON)' : 'Full Backup Export & Restore (JSON)'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {isHi
                      ? 'अपनी सभी सेटिंग्स, लुकबुक प्रीसेट्स, कार्ड हिस्ट्री, लाइटिंग और UPI कॉन्फ़िग को फाइल में डाउनलोड या वापस लोड करें।'
                      : 'Download or restore all studio settings, Lookbook presets, saved cards, lighting rig, and UPI config.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleExportBackup}
                      className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white hover:border-white/45"
                    >
                      <Download className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                      <span>{isHi ? 'JSON डाउनलोड करें' : 'Download Backup JSON'}</span>
                    </button>
                    <input
                      ref={importInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleImportFile(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => importInputRef.current?.click()}
                      className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white hover:border-white/45"
                    >
                      <Upload className="h-3.5 w-3.5" style={{ color: theme.secondary }} />
                      <span>{isHi ? 'बैकअप इम्पोर्ट करें' : 'Restore Backup JSON'}</span>
                    </button>
                  </div>
                </div>

                {/* Optional Local Admin PIN Lock */}
                <div className="rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4" style={{ color: theme.accentSoft }} />
                    <h3 className="text-sm font-semibold text-white">
                      {isHi ? 'वैकल्पिक स्थानीय Admin PIN लॉक' : 'Optional Local Admin PIN Lock'}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-400">
                    {storedPinHash
                      ? isHi
                        ? 'इस डिवाइस पर Admin PIN लॉक सक्रिय है (SHA-256 हैश)।'
                        : 'A local PIN lock is enabled on this device (stored as a SHA-256 hash).'
                      : isHi
                        ? 'अपना खुद का स्थानीय PIN सेट करें ताकि साझा डिवाइस पर कोई आपकी सेटिंग्स न बदले।'
                        : 'Set your own local PIN to lock this Admin panel on shared devices.'}
                  </p>
                  {storedPinHash ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setUnlocked(false)}
                        className="cursor-pointer rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white"
                      >
                        {isHi ? 'अभी लॉक करें' : 'Lock Now'}
                      </button>
                      <button
                        type="button"
                        onClick={handleRemovePin}
                        className="cursor-pointer rounded-xl border border-rose-400/40 px-3.5 py-2 text-xs font-medium text-rose-300"
                      >
                        {isHi ? 'PIN हटाएँ' : 'Remove PIN'}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleSetPin} className="flex flex-wrap items-center gap-2">
                      <input
                        type="password"
                        value={newPinInput}
                        onChange={(e) => {
                          setNewPinInput(e.target.value);
                          setPinError(null);
                        }}
                        placeholder={isHi ? 'नया PIN (4–12 अंक)...' : 'New PIN (4–12 chars)...'}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold text-[#02050c]"
                        style={{ backgroundColor: theme.accent }}
                      >
                        {isHi ? 'PIN सेट करें' : 'Enable PIN'}
                      </button>
                      {pinError && <p className="w-full text-xs text-rose-400">{pinError}</p>}
                    </form>
                  )}
                </div>

                {/* Reset All */}
                <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-rose-200">
                      {isHi ? 'पूरा ऐप रीसेट करें' : 'Reset Everything'}
                    </h3>
                    <p className="mt-0.5 text-xs text-rose-200/70">
                      {isHi
                        ? 'सभी लोकल सेटिंग्स, लुकबुक, कार्ड्स और कस्टम फ़ोटो डिफ़ॉल्ट पर लौट आएँगे।'
                        : 'Restores default look, lighting, FX, and removes local saved looks, cards, and photo.'}
                    </p>
                  </div>
                  {confirmReset ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onResetAll();
                          setConfirmReset(false);
                          flashNote(isHi ? 'ऐप रीसेट हो गया' : 'App reset to defaults');
                        }}
                        className="cursor-pointer rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        {isHi ? 'हाँ, रीसेट करें' : 'Confirm Reset'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="cursor-pointer rounded-xl border border-white/20 px-3 py-2 text-xs text-slate-200"
                      >
                        {isHi ? 'रद्द करें' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="cursor-pointer rounded-xl border border-rose-400/50 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/15"
                    >
                      {isHi ? 'फैक्टरी रीसेट' : 'Factory Reset'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
