import {
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isLikelyAdminEmail,
  OperationType,
} from '../firebase';
import {
  CARD_REACTIONS,
  clampDressShade,
  DEFAULT_ADMIN_CONTROLS,
  DEFAULT_STUDIO_LIGHT,
  DRESS_PRESETS,
  HOLO_THEMES,
  STAGE_BACKGROUNDS,
  type AdminControlConfig,
  type CardReactionItem,
  type CardReactionType,
  type CardReplyItem,
  type DressId,
  type FabricFinishId,
  type GreetingAudience,
  type GreetingCardData,
  type HoloThemeId,
  type LiveGreetingCard,
  type ReelFormatId,
  type SavedGreetingCard,
  type SavedLookPreset,
  type StageBackgroundId,
  type StudioLightConfig,
  type TrackId,
  type WishCategory,
  type WishPage,
  type WishPreset,
} from '../types';
import { compressDressForCloud, sortCustomDresses, type CustomDressItem } from '../utils/customDressStore';

export interface CloudUpiConfig {
  upiId: string;
  payeeName: string;
  amount: string;
  note: string;
}

export interface CloudPublicConfigPayload {
  card: Partial<GreetingCardData>;
  studioLight: StudioLightConfig;
  upi: CloudUpiConfig;
  adminControls: AdminControlConfig;
  updatedAtMs: number | null;
}

const VALID_FINISHES: FabricFinishId[] = ['sequin', 'satin', 'velvet', 'prism'];
const VALID_TRACKS: TrackId[] = ['auld', 'midnight', 'pulse'];
const VALID_REEL_FORMATS: ReelFormatId[] = ['reels', 'widescreen', 'square'];
const VALID_REEL_DURATIONS: Array<4 | 6 | 8> = [4, 6, 8];
const VALID_WISH_CATS: Array<Exclude<WishCategory, 'all'>> = ['love', 'prosperity', 'wisdom'];
const VALID_BACKGROUNDS: StageBackgroundId[] = STAGE_BACKGROUNDS.map((b) => b.id);

function sanitizeSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return cleaned || 'page';
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  return cleaned || `item-${Date.now()}`;
}

function sanitizeCardRefId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  return cleaned || 'card';
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function safeHex(v: unknown, fallback: string): string {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
}

function safeHttpsUrl(v: unknown): string {
  if (typeof v !== 'string') return '';
  const trimmed = v.trim();
  if (!trimmed || trimmed.length > 512) return '';
  return /^https:\/\/.+/i.test(trimmed) ? trimmed : '';
}

function timestampToMs(v: unknown): number {
  if (v && typeof v === 'object' && 'toMillis' in v && typeof (v as Timestamp).toMillis === 'function') {
    return (v as Timestamp).toMillis();
  }
  return Date.now();
}

export async function signInWithGoogleCloud(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutCloud(): Promise<void> {
  await signOut(auth);
}

export async function checkIsCloudAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (isLikelyAdminEmail(user.email, user.emailVerified)) return true;
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPublicCloudConfig(): Promise<CloudPublicConfigPayload | null> {
  const path = 'publicConfig/app';
  try {
    const snap = await getDoc(doc(db, 'publicConfig', 'app'));
    if (!snap.exists()) return null;
    const d = snap.data();
    const theme: HoloThemeId =
      typeof d.theme === 'string' && d.theme in HOLO_THEMES ? (d.theme as HoloThemeId) : 'sapphire';
    const lang = d.lang === 'en' ? 'en' : 'hi';
    const dress: DressId =
      typeof d.dress === 'string' && DRESS_PRESETS.some((p) => p.id === d.dress)
        ? (d.dress as DressId)
        : 'sapphire';
    const fabricFinish: FabricFinishId = VALID_FINISHES.includes(d.fabricFinish)
      ? d.fabricFinish
      : 'sequin';

    return {
      card: {
        recipient: typeof d.recipient === 'string' ? d.recipient.slice(0, 64) : '',
        sender: typeof d.sender === 'string' ? d.sender.slice(0, 64) : '',
        message: typeof d.message === 'string' ? d.message.slice(0, 280) : '',
        theme,
        lang,
        dress,
        dressShade: clampDressShade({
          hue: clampNum(d.dressHue, -180, 180, 0),
          saturation: clampNum(d.dressSat, 0, 200, 100),
        }),
        fabricFinish,
      },
      studioLight: {
        azimuth: clampNum(d.lightAzimuth, -180, 180, DEFAULT_STUDIO_LIGHT.azimuth),
        elevation: clampNum(d.lightElevation, 10, 85, DEFAULT_STUDIO_LIGHT.elevation),
        intensity: clampNum(d.lightIntensity, 0, 150, DEFAULT_STUDIO_LIGHT.intensity),
        keyHex: safeHex(d.lightKeyHex, DEFAULT_STUDIO_LIGHT.keyHex),
        rimHex: safeHex(d.lightRimHex, DEFAULT_STUDIO_LIGHT.rimHex),
        autoSweep: Boolean(d.lightAutoSweep),
      },
      upi: {
        upiId: typeof d.upiId === 'string' ? d.upiId.slice(0, 120) : '',
        payeeName: typeof d.payeeName === 'string' ? d.payeeName.slice(0, 80) : '',
        amount: typeof d.upiAmount === 'string' ? d.upiAmount.slice(0, 16) : '101',
        note: typeof d.upiNote === 'string' ? d.upiNote.slice(0, 100) : 'New Year 2027 Celebration Gift',
      },
      adminControls: {
        lockDress: typeof d.lockDress === 'boolean' ? d.lockDress : DEFAULT_ADMIN_CONTROLS.lockDress,
        removeBackground:
          typeof d.removeBackground === 'boolean'
            ? d.removeBackground
            : DEFAULT_ADMIN_CONTROLS.removeBackground,
        lockMusic: typeof d.lockMusic === 'boolean' ? d.lockMusic : DEFAULT_ADMIN_CONTROLS.lockMusic,
        lockReels: typeof d.lockReels === 'boolean' ? d.lockReels : DEFAULT_ADMIN_CONTROLS.lockReels,
        fixedTrackId: VALID_TRACKS.includes(d.fixedTrackId)
          ? (d.fixedTrackId as TrackId)
          : DEFAULT_ADMIN_CONTROLS.fixedTrackId,
        fixedVolume: clampNum(d.fixedVolume, 0, 1, DEFAULT_ADMIN_CONTROLS.fixedVolume),
        fixedSfxEnabled:
          typeof d.fixedSfxEnabled === 'boolean'
            ? d.fixedSfxEnabled
            : DEFAULT_ADMIN_CONTROLS.fixedSfxEnabled,
        fixedReelFormat: VALID_REEL_FORMATS.includes(d.fixedReelFormat)
          ? (d.fixedReelFormat as ReelFormatId)
          : DEFAULT_ADMIN_CONTROLS.fixedReelFormat,
        fixedReelDurationSec: VALID_REEL_DURATIONS.includes(Number(d.fixedReelDurationSec) as 4 | 6 | 8)
          ? (Number(d.fixedReelDurationSec) as 4 | 6 | 8)
          : DEFAULT_ADMIN_CONTROLS.fixedReelDurationSec,
        fixedReelIncludeAudio:
          typeof d.fixedReelIncludeAudio === 'boolean'
            ? d.fixedReelIncludeAudio
            : DEFAULT_ADMIN_CONTROLS.fixedReelIncludeAudio,
        fixedReelTrackId: VALID_TRACKS.includes(d.fixedReelTrackId)
          ? (d.fixedReelTrackId as TrackId)
          : DEFAULT_ADMIN_CONTROLS.fixedReelTrackId,
        activeWishPageId:
          typeof d.activeWishPageId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(d.activeWishPageId)
            ? d.activeWishPageId
            : DEFAULT_ADMIN_CONTROLS.activeWishPageId,
        backgroundId: VALID_BACKGROUNDS.includes(d.backgroundId)
          ? (d.backgroundId as StageBackgroundId)
          : DEFAULT_ADMIN_CONTROLS.backgroundId,
        customBgUrl: safeHttpsUrl(d.customBgUrl),
      },
      updatedAtMs: d.updatedAt ? timestampToMs(d.updatedAt) : null,
    };
  } catch (error) {
    // Gracefully fall back to local defaults if offline or rule prevents read
    if (error instanceof Error && error.message.includes('the client is offline')) {
      return null;
    }
    return null;
  }
}

export async function publishPublicCloudConfig(
  card: GreetingCardData,
  studioLight: StudioLightConfig,
  upi: CloudUpiConfig,
  adminControls: AdminControlConfig = DEFAULT_ADMIN_CONTROLS
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google first to publish cloud config.');
  }
  const shade = clampDressShade(card.dressShade);
  const path = 'publicConfig/app';
  const payload = {
    recipient: (card.recipient || '').slice(0, 64),
    sender: (card.sender || '').slice(0, 64),
    message: (card.message || '').slice(0, 280),
    theme: card.theme in HOLO_THEMES ? card.theme : 'sapphire',
    lang: card.lang === 'en' ? 'en' : 'hi',
    dress: DRESS_PRESETS.some((p) => p.id === card.dress) ? card.dress : 'sapphire',
    dressHue: Math.round(clampNum(shade.hue, -180, 180, 0)),
    dressSat: Math.round(clampNum(shade.saturation, 0, 200, 100)),
    fabricFinish: VALID_FINISHES.includes(card.fabricFinish ?? 'sequin')
      ? (card.fabricFinish ?? 'sequin')
      : 'sequin',
    lightAzimuth: Math.round(clampNum(studioLight.azimuth, -180, 180, DEFAULT_STUDIO_LIGHT.azimuth)),
    lightElevation: Math.round(clampNum(studioLight.elevation, 10, 85, DEFAULT_STUDIO_LIGHT.elevation)),
    lightIntensity: Math.round(clampNum(studioLight.intensity, 0, 150, DEFAULT_STUDIO_LIGHT.intensity)),
    lightKeyHex: safeHex(studioLight.keyHex, DEFAULT_STUDIO_LIGHT.keyHex),
    lightRimHex: safeHex(studioLight.rimHex, DEFAULT_STUDIO_LIGHT.rimHex),
    lightAutoSweep: Boolean(studioLight.autoSweep),
    upiId: (upi.upiId || '').slice(0, 120),
    payeeName: (upi.payeeName || '').slice(0, 80),
    upiAmount: (upi.amount || '').slice(0, 16),
    upiNote: (upi.note || '').slice(0, 100),
    lockDress: Boolean(adminControls.lockDress),
    removeBackground: Boolean(adminControls.removeBackground),
    lockMusic: Boolean(adminControls.lockMusic),
    lockReels: Boolean(adminControls.lockReels),
    fixedTrackId: VALID_TRACKS.includes(adminControls.fixedTrackId)
      ? adminControls.fixedTrackId
      : DEFAULT_ADMIN_CONTROLS.fixedTrackId,
    fixedVolume: Number(clampNum(adminControls.fixedVolume, 0, 1, DEFAULT_ADMIN_CONTROLS.fixedVolume).toFixed(2)),
    fixedSfxEnabled: Boolean(adminControls.fixedSfxEnabled),
    fixedReelFormat: VALID_REEL_FORMATS.includes(adminControls.fixedReelFormat)
      ? adminControls.fixedReelFormat
      : DEFAULT_ADMIN_CONTROLS.fixedReelFormat,
    fixedReelDurationSec: VALID_REEL_DURATIONS.includes(adminControls.fixedReelDurationSec)
      ? adminControls.fixedReelDurationSec
      : DEFAULT_ADMIN_CONTROLS.fixedReelDurationSec,
    fixedReelIncludeAudio: Boolean(adminControls.fixedReelIncludeAudio),
    fixedReelTrackId: VALID_TRACKS.includes(adminControls.fixedReelTrackId)
      ? adminControls.fixedReelTrackId
      : DEFAULT_ADMIN_CONTROLS.fixedReelTrackId,
    activeWishPageId: sanitizeId(adminControls.activeWishPageId || DEFAULT_ADMIN_CONTROLS.activeWishPageId),
    backgroundId: VALID_BACKGROUNDS.includes(adminControls.backgroundId)
      ? adminControls.backgroundId
      : DEFAULT_ADMIN_CONTROLS.backgroundId,
    customBgUrl: safeHttpsUrl(adminControls.customBgUrl),
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'publicConfig', 'app'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushUserLookToCloud(look: SavedLookPreset): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const lookId = sanitizeId(look.id);
  const path = `users/${user.uid}/looks/${lookId}`;
  const shade = clampDressShade(look.dressShade);
  try {
    await setDoc(doc(db, 'users', user.uid, 'looks', lookId), {
      ownerId: user.uid,
      name: (look.name || 'Saved Look').slice(0, 80),
      dressId: sanitizeId(look.dressId).slice(0, 48),
      hue: Math.round(clampNum(shade.hue, -180, 180, 0)),
      saturation: Math.round(clampNum(shade.saturation, 0, 200, 100)),
      fabricFinish: VALID_FINISHES.includes(look.fabricFinish) ? look.fabricFinish : 'sequin',
      themeId: look.themeId in HOLO_THEMES ? look.themeId : 'sapphire',
      lightAzimuth: Math.round(clampNum(look.light.azimuth, -180, 180, DEFAULT_STUDIO_LIGHT.azimuth)),
      lightElevation: Math.round(clampNum(look.light.elevation, 10, 85, DEFAULT_STUDIO_LIGHT.elevation)),
      lightIntensity: Math.round(clampNum(look.light.intensity, 0, 150, DEFAULT_STUDIO_LIGHT.intensity)),
      lightKeyHex: safeHex(look.light.keyHex, DEFAULT_STUDIO_LIGHT.keyHex),
      lightRimHex: safeHex(look.light.rimHex, DEFAULT_STUDIO_LIGHT.rimHex),
      lightAutoSweep: Boolean(look.light.autoSweep),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserLookFromCloud(lookId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeId(lookId);
  const path = `users/${user.uid}/looks/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'looks', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserLooksFromCloud(): Promise<SavedLookPreset[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = `users/${user.uid}/looks`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'looks'),
      where('ownerId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(24)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: typeof data.name === 'string' ? data.name : 'Saved Look',
        dressId: DRESS_PRESETS.some((p) => p.id === data.dressId)
          ? (data.dressId as DressId)
          : 'sapphire',
        dressShade: clampDressShade({
          hue: clampNum(data.hue, -180, 180, 0),
          saturation: clampNum(data.saturation, 0, 200, 100),
        }),
        fabricFinish: VALID_FINISHES.includes(data.fabricFinish) ? data.fabricFinish : 'sequin',
        themeId: data.themeId in HOLO_THEMES ? (data.themeId as HoloThemeId) : 'sapphire',
        light: {
          azimuth: clampNum(data.lightAzimuth, -180, 180, DEFAULT_STUDIO_LIGHT.azimuth),
          elevation: clampNum(data.lightElevation, 10, 85, DEFAULT_STUDIO_LIGHT.elevation),
          intensity: clampNum(data.lightIntensity, 0, 150, DEFAULT_STUDIO_LIGHT.intensity),
          keyHex: safeHex(data.lightKeyHex, DEFAULT_STUDIO_LIGHT.keyHex),
          rimHex: safeHex(data.lightRimHex, DEFAULT_STUDIO_LIGHT.rimHex),
          autoSweep: Boolean(data.lightAutoSweep),
        },
        createdAt: timestampToMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function pushUserCardToCloud(entry: SavedGreetingCard): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const cardId = sanitizeId(entry.id);
  const path = `users/${user.uid}/cards/${cardId}`;
  const shade = clampDressShade(entry.card.dressShade);
  try {
    await setDoc(doc(db, 'users', user.uid, 'cards', cardId), {
      ownerId: user.uid,
      recipient: (entry.card.recipient || '').slice(0, 64),
      sender: (entry.card.sender || '').slice(0, 64),
      message: (entry.card.message || '').slice(0, 280),
      theme: entry.card.theme in HOLO_THEMES ? entry.card.theme : 'sapphire',
      lang: entry.card.lang === 'en' ? 'en' : 'hi',
      dress: DRESS_PRESETS.some((p) => p.id === entry.card.dress) ? entry.card.dress : 'sapphire',
      hue: Math.round(clampNum(shade.hue, -180, 180, 0)),
      saturation: Math.round(clampNum(shade.saturation, 0, 200, 100)),
      fabricFinish: VALID_FINISHES.includes(entry.card.fabricFinish ?? 'sequin')
        ? (entry.card.fabricFinish ?? 'sequin')
        : 'sequin',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserCardFromCloud(cardId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeId(cardId);
  const path = `users/${user.uid}/cards/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'cards', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserCardsFromCloud(): Promise<SavedGreetingCard[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = `users/${user.uid}/cards`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'cards'),
      where('ownerId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        card: {
          recipient: typeof data.recipient === 'string' ? data.recipient : '',
          sender: typeof data.sender === 'string' ? data.sender : '',
          message: typeof data.message === 'string' ? data.message : '',
          theme: data.theme in HOLO_THEMES ? (data.theme as HoloThemeId) : 'sapphire',
          lang: data.lang === 'en' ? 'en' : 'hi',
          dress: DRESS_PRESETS.some((p) => p.id === data.dress)
            ? (data.dress as DressId)
            : 'sapphire',
          dressShade: clampDressShade({
            hue: clampNum(data.hue, -180, 180, 0),
            saturation: clampNum(data.saturation, 0, 200, 100),
          }),
          fabricFinish: VALID_FINISHES.includes(data.fabricFinish) ? data.fabricFinish : 'sequin',
        },
        createdAt: timestampToMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchWishPagesFromCloud(): Promise<WishPage[]> {
  try {
    const q = query(collection(db, 'wishPages'), limit(20));
    const snap = await getDocs(q);
    const pages: WishPage[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      if (typeof data.slug !== 'string' || typeof data.titleEn !== 'string' || typeof data.titleHi !== 'string') {
        continue;
      }
      const rawWishes = Array.isArray(data.wishes) ? data.wishes : [];
      const wishes: WishPreset[] = rawWishes.slice(0, 18).map((w: Record<string, unknown>, idx: number) => ({
        id: typeof w?.id === 'string' && w.id ? w.id.slice(0, 48) : `wish-${idx}`,
        category: VALID_WISH_CATS.includes(w?.category as Exclude<WishCategory, 'all'>)
          ? (w.category as Exclude<WishCategory, 'all'>)
          : 'love',
        titleEn: typeof w?.titleEn === 'string' ? w.titleEn.slice(0, 80) : 'New Year Wish',
        titleHi: typeof w?.titleHi === 'string' ? w.titleHi.slice(0, 80) : 'नव वर्ष शुभकामना',
        bodyEn: typeof w?.bodyEn === 'string' ? w.bodyEn.slice(0, 280) : '',
        bodyHi: typeof w?.bodyHi === 'string' ? w.bodyHi.slice(0, 280) : '',
      }));
      pages.push({
        id: d.id,
        slug: sanitizeSlug(data.slug),
        recipientName: typeof data.recipientName === 'string' ? data.recipientName.slice(0, 64) : '',
        themeId: typeof data.themeId === 'string' && data.themeId in HOLO_THEMES ? (data.themeId as HoloThemeId) : undefined,
        backgroundId: VALID_BACKGROUNDS.includes(data.backgroundId) ? (data.backgroundId as StageBackgroundId) : undefined,
        titleEn: data.titleEn.slice(0, 80),
        titleHi: data.titleHi.slice(0, 80),
        subtitleEn: typeof data.subtitleEn === 'string' ? data.subtitleEn.slice(0, 160) : undefined,
        subtitleHi: typeof data.subtitleHi === 'string' ? data.subtitleHi.slice(0, 160) : undefined,
        heroMessageEn: typeof data.heroMessageEn === 'string' ? data.heroMessageEn.slice(0, 280) : undefined,
        heroMessageHi: typeof data.heroMessageHi === 'string' ? data.heroMessageHi.slice(0, 280) : undefined,
        wishes,
      });
    }
    return pages;
  } catch {
    return [];
  }
}

export async function pushWishPageToCloud(page: WishPage, isDefault = false): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google first to publish wish pages.');
  }
  const pageId = sanitizeId(page.id);
  const path = `wishPages/${pageId}`;
  const wishes = page.wishes.slice(0, 18).map((w, idx) => ({
    id: sanitizeId(w.id || `w-${idx}`).slice(0, 48),
    category: VALID_WISH_CATS.includes(w.category) ? w.category : 'love',
    titleEn: (w.titleEn || 'Wish').slice(0, 80),
    titleHi: (w.titleHi || 'शुभकामना').slice(0, 80),
    bodyEn: (w.bodyEn || '').slice(0, 280),
    bodyHi: (w.bodyHi || '').slice(0, 280),
  }));
  const payload = {
    slug: sanitizeSlug(page.slug || page.id),
    recipientName: (page.recipientName || '').slice(0, 64),
    themeId: page.themeId && page.themeId in HOLO_THEMES ? page.themeId : 'sapphire',
    backgroundId: VALID_BACKGROUNDS.includes(page.backgroundId ?? 'midnight')
      ? (page.backgroundId ?? 'midnight')
      : 'midnight',
    titleEn: (page.titleEn || 'New Year Wishes').slice(0, 80),
    titleHi: (page.titleHi || 'नव वर्ष शुभकामनाएँ').slice(0, 80),
    subtitleEn: (page.subtitleEn || '').slice(0, 160),
    subtitleHi: (page.subtitleHi || '').slice(0, 160),
    heroMessageEn: (page.heroMessageEn || '').slice(0, 280),
    heroMessageHi: (page.heroMessageHi || '').slice(0, 280),
    wishes,
    isDefault,
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'wishPages', pageId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteWishPageFromCloud(pageId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeId(pageId);
  const path = `wishPages/${safeId}`;
  try {
    await deleteDoc(doc(db, 'wishPages', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_AUDIENCES: GreetingAudience[] = ['love', 'family', 'friends', 'relatives'];

export async function fetchLiveCardsFromCloud(): Promise<LiveGreetingCard[]> {
  try {
    const q = query(collection(db, 'liveCards'), limit(24));
    const snap = await getDocs(q);
    const list: LiveGreetingCard[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      if (typeof data.message !== 'string') continue;
      list.push({
        id: d.id,
        category: VALID_AUDIENCES.includes(data.category)
          ? (data.category as GreetingAudience)
          : undefined,
        recipient: typeof data.recipient === 'string' ? data.recipient.slice(0, 64) : '',
        sender: typeof data.sender === 'string' ? data.sender.slice(0, 64) : '',
        message: data.message.slice(0, 280),
        theme: typeof data.theme === 'string' && data.theme in HOLO_THEMES ? (data.theme as HoloThemeId) : 'sapphire',
        backgroundId: VALID_BACKGROUNDS.includes(data.backgroundId)
          ? (data.backgroundId as StageBackgroundId)
          : 'midnight',
        dressId: DRESS_PRESETS.some((p) => p.id === data.dressId) ? (data.dressId as DressId) : 'sapphire',
        lang: data.lang === 'en' ? 'en' : 'hi',
        featured: Boolean(data.featured),
        createdAt: data.updatedAt ? timestampToMs(data.updatedAt) : Date.now(),
      });
    }
    return list;
  } catch {
    return [];
  }
}

export async function pushLiveCardToCloud(card: LiveGreetingCard): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google first to publish live greeting cards.');
  }
  const cardId = sanitizeId(card.id);
  const path = `liveCards/${cardId}`;
  const payload = {
    category: card.category && VALID_AUDIENCES.includes(card.category) ? card.category : 'family',
    recipient: (card.recipient || '').slice(0, 64),
    sender: (card.sender || '').slice(0, 64),
    message: (card.message || '').slice(0, 280),
    theme: card.theme in HOLO_THEMES ? card.theme : 'sapphire',
    backgroundId: VALID_BACKGROUNDS.includes(card.backgroundId) ? card.backgroundId : 'midnight',
    dressId: DRESS_PRESETS.some((p) => p.id === card.dressId) ? card.dressId : 'sapphire',
    lang: card.lang === 'en' ? 'en' : 'hi',
    featured: Boolean(card.featured),
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'liveCards', cardId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteLiveCardFromCloud(cardId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeId(cardId);
  const path = `liveCards/${safeId}`;
  try {
    await deleteDoc(doc(db, 'liveCards', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCustomDressesFromCloud(): Promise<CustomDressItem[]> {
  try {
    const q = query(collection(db, 'customDresses'), limit(30));
    const snap = await getDocs(q);
    const list: CustomDressItem[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      if (typeof data.imageDataUrl !== 'string' || !data.imageDataUrl) continue;
      list.push({
        id: d.id,
        labelEn: typeof data.labelEn === 'string' ? data.labelEn.slice(0, 48) : 'Custom Dress',
        labelHi: typeof data.labelHi === 'string' ? data.labelHi.slice(0, 48) : 'कस्टम ड्रेस',
        styleEn: typeof data.styleEn === 'string' ? data.styleEn.slice(0, 48) : 'Custom Outfit',
        styleHi: typeof data.styleHi === 'string' ? data.styleHi.slice(0, 48) : 'कस्टम ड्रेस',
        category: data.category === 'traditional' ? 'traditional' : 'western',
        accentHex: safeHex(data.accentHex, '#38bdf8'),
        imageDataUrl: data.imageDataUrl,
        hasCutout: Boolean(data.hasCutout),
        sortOrder:
          typeof data.sortOrder === 'number' && Number.isFinite(data.sortOrder)
            ? Math.max(0, Math.min(10000, Math.round(data.sortOrder)))
            : undefined,
        cloudSynced: true,
        createdAt: data.updatedAt ? timestampToMs(data.updatedAt) : Date.now(),
      });
    }
    return sortCustomDresses(list);
  } catch {
    return [];
  }
}

export async function pushCustomDressToCloud(item: CustomDressItem): Promise<CustomDressItem> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google first to sync custom dresses across devices.');
  }
  const dressId = sanitizeId(item.id);
  const path = `customDresses/${dressId}`;
  const compactImg = await compressDressForCloud(item.imageDataUrl, 420_000);
  const payload = {
    labelEn: (item.labelEn || 'Custom Dress').slice(0, 48),
    labelHi: (item.labelHi || item.labelEn || 'कस्टम ड्रेस').slice(0, 48),
    styleEn: (item.styleEn || 'Custom Outfit').slice(0, 48),
    styleHi: (item.styleHi || 'कस्टम ड्रेस').slice(0, 48),
    category: item.category === 'traditional' ? 'traditional' : 'western',
    accentHex: safeHex(item.accentHex, '#38bdf8'),
    imageDataUrl: compactImg,
    hasCutout: Boolean(item.hasCutout),
    ...(typeof item.sortOrder === 'number' && Number.isFinite(item.sortOrder)
      ? { sortOrder: Math.max(0, Math.min(10000, Math.round(item.sortOrder))) }
      : {}),
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'customDresses', dressId), payload);
    return {
      ...item,
      id: dressId,
      imageDataUrl: compactImg,
      cloudSynced: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCustomDressFromCloud(dressId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeId(dressId);
  const path = `customDresses/${safeId}`;
  try {
    await deleteDoc(doc(db, 'customDresses', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_REACTION_KINDS: CardReactionType[] = CARD_REACTIONS.map((r) => r.id);

export async function fetchCardReactionsFromCloud(cardId?: string): Promise<CardReactionItem[]> {
  try {
    const q = cardId
      ? query(
          collection(db, 'cardReactions'),
          where('cardId', '==', sanitizeCardRefId(cardId)),
          limit(80)
        )
      : query(collection(db, 'cardReactions'), limit(160));
    const snap = await getDocs(q);
    const list: CardReactionItem[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      if (
        typeof data.cardId !== 'string' ||
        typeof data.ownerId !== 'string' ||
        !VALID_REACTION_KINDS.includes(data.reaction as CardReactionType)
      ) {
        continue;
      }
      list.push({
        id: d.id,
        cardId: data.cardId.slice(0, 80),
        ownerId: data.ownerId.slice(0, 128),
        reaction: data.reaction as CardReactionType,
        createdAt: timestampToMs(data.createdAt),
        updatedAt: timestampToMs(data.updatedAt),
      });
    }
    return list;
  } catch {
    return [];
  }
}

export async function toggleCardReactionInCloud(
  cardId: string,
  reaction: CardReactionType
): Promise<{ status: 'created' | 'updated' | 'removed'; item?: CardReactionItem; docId: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with Google first to react to virtual greeting cards.');
  }
  const safeCardId = sanitizeCardRefId(cardId);
  const safeReaction: CardReactionType = VALID_REACTION_KINDS.includes(reaction)
    ? reaction
    : 'heart';
  const docId = `${safeCardId}__${user.uid}`;
  const docRef = doc(db, 'cardReactions', docId);
  const path = `cardReactions/${docId}`;

  try {
    const snap = await getDoc(docRef);
    const now = Date.now();
    if (snap.exists()) {
      const existingReaction = snap.data()?.reaction;
      if (existingReaction === safeReaction) {
        await deleteDoc(docRef);
        return { status: 'removed', docId };
      }
      await updateDoc(docRef, {
        reaction: safeReaction,
        updatedAt: serverTimestamp(),
      });
      return {
        status: 'updated',
        docId,
        item: {
          id: docId,
          cardId: safeCardId,
          ownerId: user.uid,
          reaction: safeReaction,
          createdAt: timestampToMs(snap.data()?.createdAt),
          updatedAt: now,
        },
      };
    }

    await setDoc(docRef, {
      cardId: safeCardId,
      ownerId: user.uid,
      reaction: safeReaction,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      status: 'created',
      docId,
      item: {
        id: docId,
        cardId: safeCardId,
        ownerId: user.uid,
        reaction: safeReaction,
        createdAt: now,
        updatedAt: now,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCardRepliesFromCloud(cardId?: string): Promise<CardReplyItem[]> {
  try {
    const q = cardId
      ? query(
          collection(db, 'cardReplies'),
          where('cardId', '==', sanitizeCardRefId(cardId)),
          limit(50)
        )
      : query(collection(db, 'cardReplies'), limit(120));
    const snap = await getDocs(q);
    const list: CardReplyItem[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      if (
        typeof data.cardId !== 'string' ||
        typeof data.ownerId !== 'string' ||
        typeof data.authorName !== 'string' ||
        typeof data.message !== 'string'
      ) {
        continue;
      }
      list.push({
        id: d.id,
        cardId: data.cardId.slice(0, 80),
        ownerId: data.ownerId.slice(0, 128),
        authorName: data.authorName.slice(0, 48),
        relation: typeof data.relation === 'string' && data.relation.trim() ? data.relation.slice(0, 32) : undefined,
        message: data.message.slice(0, 240),
        createdAt: timestampToMs(data.createdAt),
      });
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function addCardReplyInCloud(
  cardId: string,
  payload: { authorName: string; relation?: string; message: string }
): Promise<CardReplyItem> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with Google first to sign a wish reply.');
  }
  const safeCardId = sanitizeCardRefId(cardId);
  const cleanName = (payload.authorName || user.displayName || 'Well-wisher').trim().slice(0, 48);
  const cleanRelation = (payload.relation || '').trim().slice(0, 32);
  const cleanMessage = (payload.message || '').trim().slice(0, 240);
  if (!cleanName || !cleanMessage) {
    throw new Error('Author name and wish message are required.');
  }

  const replyId = sanitizeId(
    `${safeCardId}-${user.uid.slice(0, 8)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `cardReplies/${replyId}`;

  try {
    await setDoc(doc(db, 'cardReplies', replyId), {
      cardId: safeCardId,
      ownerId: user.uid,
      authorName: cleanName,
      ...(cleanRelation ? { relation: cleanRelation } : {}),
      message: cleanMessage,
      createdAt: serverTimestamp(),
    });
    return {
      id: replyId,
      cardId: safeCardId,
      ownerId: user.uid,
      authorName: cleanName,
      ...(cleanRelation ? { relation: cleanRelation } : {}),
      message: cleanMessage,
      createdAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCardReplyFromCloud(replyId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = sanitizeId(replyId);
  const path = `cardReplies/${safeId}`;
  try {
    await deleteDoc(doc(db, 'cardReplies', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

