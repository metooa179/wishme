import jsQR from 'jsqr';
import {
  clampDressShade,
  DEFAULT_DRESS_SHADE,
  DRESS_PRESETS,
  HOLO_THEMES,
  STAGE_BACKGROUNDS,
  WISH_PRESETS,
  type DressId,
  type GreetingCardData,
  type HoloThemeId,
  type Language,
  type StageBackgroundId,
  type WishPage,
} from '../types';

export type ParsedQrPayload =
  | {
      kind: 'wish-page';
      rawUrl: string;
      pageSlug: string;
      matchedPage: WishPage | null;
      card: GreetingCardData;
      backgroundId?: StageBackgroundId;
      giftIntro: boolean;
      querySearch: string;
    }
  | {
      kind: 'greeting-card';
      rawUrl: string;
      card: GreetingCardData;
      backgroundId?: StageBackgroundId;
      giftIntro: boolean;
      querySearch: string;
    }
  | {
      kind: 'external-url';
      rawUrl: string;
      hostname: string;
    }
  | {
      kind: 'invalid';
      rawUrl: string;
      reason: 'empty' | 'unsafe' | 'unrecognized';
    };

const UNSAFE_SCHEME_RE = /^(javascript|data|vbscript|file):/i;
const CARD_PARAM_KEYS = ['to', 'from', 'msg', 'theme', 'dress', 'lang', 'hue', 'sat', 'bg', 'gift'];

function extractSearchParams(trimmed: string): {
  params: URLSearchParams | null;
  safeUrl: string | null;
  hostname: string | null;
} {
  if (UNSAFE_SCHEME_RE.test(trimmed)) {
    return { params: null, safeUrl: null, hostname: null };
  }

  // Handle full HTTP(S) URLs
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { params: null, safeUrl: null, hostname: null };
      }
      return {
        params: parsed.searchParams,
        safeUrl: parsed.toString(),
        hostname: parsed.hostname,
      };
    } catch {
      return { params: null, safeUrl: null, hostname: null };
    }
  }

  // Handle relative query strings like "?to=..." or "/?page=..." or bare "to=...&theme=..."
  if (trimmed.startsWith('?') || trimmed.startsWith('/')) {
    const qIndex = trimmed.indexOf('?');
    const queryStr = qIndex >= 0 ? trimmed.slice(qIndex + 1) : '';
    if (!queryStr) {
      return { params: null, safeUrl: null, hostname: null };
    }
    return {
      params: new URLSearchParams(queryStr),
      safeUrl: `?${queryStr}`,
      hostname: typeof window !== 'undefined' ? window.location.hostname : 'wishme',
    };
  }

  if (trimmed.includes('=') && !trimmed.includes(' ')) {
    const candidate = new URLSearchParams(trimmed);
    const hasKnownKey =
      candidate.has('page') || CARD_PARAM_KEYS.some((key) => candidate.has(key));
    if (hasKnownKey) {
      return {
        params: candidate,
        safeUrl: `?${candidate.toString()}`,
        hostname: typeof window !== 'undefined' ? window.location.hostname : 'wishme',
      };
    }
  }

  return { params: null, safeUrl: null, hostname: null };
}

export function parseScannedQrPayload(
  rawText: string,
  wishPages: WishPage[],
  fallbackCard?: GreetingCardData
): ParsedQrPayload {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { kind: 'invalid', rawUrl: rawText, reason: 'empty' };
  }

  if (UNSAFE_SCHEME_RE.test(trimmed)) {
    return { kind: 'invalid', rawUrl: trimmed, reason: 'unsafe' };
  }

  const { params, safeUrl, hostname } = extractSearchParams(trimmed);
  if (!params || !safeUrl) {
    return { kind: 'invalid', rawUrl: trimmed, reason: 'unrecognized' };
  }

  const pageSlug = params.get('page')?.trim().toLowerCase() ?? '';
  const hasCardParams = CARD_PARAM_KEYS.some((key) => params.has(key));

  if (!pageSlug && !hasCardParams) {
    if (/^https?:\/\//i.test(safeUrl) && hostname) {
      return {
        kind: 'external-url',
        rawUrl: safeUrl,
        hostname,
      };
    }
    return { kind: 'invalid', rawUrl: trimmed, reason: 'unrecognized' };
  }

  const matchedPage = pageSlug
    ? wishPages.find((p) => p.slug.toLowerCase() === pageSlug) ?? null
    : null;

  const baseLang: Language =
    params.get('lang') === 'en'
      ? 'en'
      : params.get('lang') === 'hi'
        ? 'hi'
        : fallbackCard?.lang ?? 'en';

  const rawTheme = params.get('theme') as HoloThemeId | null;
  const resolvedTheme: HoloThemeId =
    rawTheme && rawTheme in HOLO_THEMES
      ? rawTheme
      : matchedPage?.themeId && matchedPage.themeId in HOLO_THEMES
        ? matchedPage.themeId
        : fallbackCard?.theme ?? 'sapphire';

  const rawDress = params.get('dress') as DressId | null;
  const resolvedDress: DressId =
    rawDress && DRESS_PRESETS.some((d) => d.id === rawDress)
      ? rawDress
      : fallbackCard?.dress ?? 'sapphire';

  const hasShade = params.has('hue') || params.has('sat');
  const resolvedShade = hasShade
    ? clampDressShade({
        hue: params.has('hue') ? Number(params.get('hue')) : 0,
        saturation: params.has('sat') ? Number(params.get('sat')) : 100,
      })
    : { ...DEFAULT_DRESS_SHADE };

  const rawBg = params.get('bg');
  const resolvedBg: StageBackgroundId | undefined =
    rawBg && STAGE_BACKGROUNDS.some((b) => b.id === rawBg)
      ? (rawBg as StageBackgroundId)
      : matchedPage?.backgroundId;

  const defaultMessage =
    baseLang === 'hi' ? WISH_PRESETS[0].bodyHi : WISH_PRESETS[0].bodyEn;

  const pageMessage = matchedPage
    ? baseLang === 'hi'
      ? matchedPage.heroMessageHi || matchedPage.subtitleHi
      : matchedPage.heroMessageEn || matchedPage.subtitleEn
    : '';

  const resolvedCard: GreetingCardData = {
    recipient: params.get('to')?.trim() ?? matchedPage?.recipientName?.trim() ?? '',
    sender: params.get('from')?.trim() ?? '',
    message: params.get('msg')?.trim() || pageMessage || defaultMessage,
    theme: resolvedTheme,
    lang: baseLang,
    dress: resolvedDress,
    dressShade: resolvedShade,
    fabricFinish: fallbackCard?.fabricFinish ?? 'sequin',
  };

  const giftParam = params.get('gift');
  const giftIntro =
    giftParam === '1' ? true : giftParam === '0' ? false : Boolean(pageSlug);

  const cleanParams = new URLSearchParams();
  if (pageSlug) {
    cleanParams.set('page', pageSlug);
  }
  if (resolvedCard.recipient) cleanParams.set('to', resolvedCard.recipient);
  if (resolvedCard.sender) cleanParams.set('from', resolvedCard.sender);
  if (params.get('msg')?.trim()) cleanParams.set('msg', resolvedCard.message);
  cleanParams.set('theme', resolvedCard.theme);
  cleanParams.set('lang', resolvedCard.lang);
  cleanParams.set('dress', resolvedCard.dress ?? 'sapphire');
  if (resolvedBg) cleanParams.set('bg', resolvedBg);
  if (resolvedCard.dressShade && (resolvedCard.dressShade.hue !== 0 || resolvedCard.dressShade.saturation !== 100)) {
    cleanParams.set('hue', String(resolvedCard.dressShade.hue));
    cleanParams.set('sat', String(resolvedCard.dressShade.saturation));
  }
  cleanParams.set('gift', giftIntro ? '1' : '0');

  const querySearch = `?${cleanParams.toString()}`;

  if (pageSlug) {
    return {
      kind: 'wish-page',
      rawUrl: safeUrl,
      pageSlug,
      matchedPage,
      card: resolvedCard,
      backgroundId: resolvedBg,
      giftIntro,
      querySearch,
    };
  }

  return {
    kind: 'greeting-card',
    rawUrl: safeUrl,
    card: resolvedCard,
    backgroundId: resolvedBg,
    giftIntro,
    querySearch,
  };
}

export function decodeQrFromCanvas(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width === 0 || canvas.height === 0) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const result = jsQR(imgData.data, imgData.width, imgData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return result?.data ?? null;
}

export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image'));
      el.src = objectUrl;
    });

    const maxEdge = 1280;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    // Pass 1: Full image scan
    const direct = decodeQrFromCanvas(canvas);
    if (direct) return direct;

    // Pass 2: Central square crop fallback (helps on framed WISHME QR cards)
    const side = Math.round(Math.min(width, height) * 0.72);
    if (side >= 80) {
      const sx = Math.round((width - side) / 2);
      const sy = Math.round((height - side) * 0.44);
      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = side;
      cropCanvas.height = side;
      const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
      if (cropCtx) {
        cropCtx.fillStyle = '#ffffff';
        cropCtx.fillRect(0, 0, side, side);
        cropCtx.drawImage(canvas, sx, sy, side, side, 0, 0, side, side);
        const cropped = decodeQrFromCanvas(cropCanvas);
        if (cropped) return cropped;
      }
    }

    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
