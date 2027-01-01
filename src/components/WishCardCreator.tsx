import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Download,
  Film,
  Gift,
  Link2,
  Lock,
  MessageCircle,
  Music,
  PartyPopper,
  QrCode,
  Rotate3d,
  ScanLine,
  Share2,
  Smartphone,
  Sparkles,
  VolumeX,
  X,
} from 'lucide-react';
import {
  buildDressImageFilter,
  clampDressShade,
  DEFAULT_ADMIN_CONTROLS,
  DRESS_PRESETS,
  getDressById,
  HOLO_THEMES,
  WISH_PRESETS,
  type AdminControlConfig,
  type GreetingCardData,
  type HoloThemeId,
  type TrackId,
  type WishPreset,
} from '../types';
import {
  capturePreviewCardPng,
  downloadGreetingPoster,
  type PosterFormat,
} from '../utils/posterExport';
import {
  canNativeShareBlob,
  canNativeShareLink,
  exportGreetingVideoReel,
  isVideoReelSupported,
  nativeShareFile,
  nativeShareLink,
  triggerBlobDownload,
  type ReelCaptionStyle,
  type ReelFormat,
} from '../utils/videoReelExport';
import {
  exportAnimatedGreetingLoop,
  LOOP_ASPECTS,
  type AnimatedLoopAspect,
  type AnimatedLoopFormat,
} from '../utils/animatedLoopExport';
import { CardConfettiOverlay, type CardConfettiOverlayHandle } from './CardConfettiOverlay';
import { QrShareModal } from './QrShareModal';

interface WishCardCreatorProps {
  card: GreetingCardData;
  year: number;
  trackId?: TrackId;
  customPhotoUrl?: string | null;
  dressLocked?: boolean;
  reelsLocked?: boolean;
  adminControls?: AdminControlConfig;
  wishPresets?: WishPreset[];
  onChange: (next: GreetingCardData) => void;
  onCelebrate: () => void;
  onPreviewGift: () => void;
  onOpenDressGallery?: () => void;
  onSaveCardToHistory?: () => void;
  onOpenQrScanner?: () => void;
}

export function WishCardCreator({
  card,
  year,
  trackId = 'midnight',
  customPhotoUrl,
  dressLocked = false,
  reelsLocked = false,
  adminControls = DEFAULT_ADMIN_CONTROLS,
  wishPresets,
  onChange,
  onCelebrate,
  onPreviewGift,
  onOpenDressGallery,
  onSaveCardToHistory,
  onOpenQrScanner,
}: WishCardCreatorProps) {
  const effectivePresets = wishPresets && wishPresets.length > 0 ? wishPresets : WISH_PRESETS;
  const [copied, setCopied] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState<PosterFormat | null>(null);
  const [includeGiftIntro, setIncludeGiftIntro] = useState(true);
  const [showQrModal, setShowQrModal] = useState(false);
  const [confettiFlash, setConfettiFlash] = useState(false);
  const [capturingPreview, setCapturingPreview] = useState(false);
  const [capturedPreview, setCapturedPreview] = useState(false);
  const [savedCardFlash, setSavedCardFlash] = useState(false);
  const [exportTab, setExportTab] = useState<'poster' | 'video' | 'loop'>('poster');
  const [reelFormat, setReelFormat] = useState<ReelFormat>('reels');
  const [includeReelAudio, setIncludeReelAudio] = useState(true);
  const [reelCaptionStyle, setReelCaptionStyle] = useState<ReelCaptionStyle>('cinematic');
  const [reelEnableZoom, setReelEnableZoom] = useState(true);
  const [reelSparkleBursts, setReelSparkleBursts] = useState(true);
  const [reelProgress, setReelProgress] = useState<number | null>(null);
  const [reelStatus, setReelStatus] = useState<string | null>(null);
  const [reelPreview, setReelPreview] = useState<{
    url: string;
    filename: string;
    sizeKb: number;
    blob: Blob;
    hasAudio: boolean;
  } | null>(null);
  const reelAbortRef = useRef<AbortController | null>(null);
  const reelPreviewUrlRef = useRef<string | null>(null);

  const [loopFormat, setLoopFormat] = useState<AnimatedLoopFormat>('webp');
  const [loopAspect, setLoopAspect] = useState<AnimatedLoopAspect>('card');
  const [loopProgress, setLoopProgress] = useState<number | null>(null);
  const [loopStatus, setLoopStatus] = useState<string | null>(null);
  const [loopError, setLoopError] = useState<string | null>(null);
  const [loopPreview, setLoopPreview] = useState<{
    url: string;
    filename: string;
    sizeKb: number;
    blob: Blob;
    format: AnimatedLoopFormat;
  } | null>(null);
  const loopAbortRef = useRef<AbortController | null>(null);
  const loopPreviewUrlRef = useRef<string | null>(null);

  const confettiRef = useRef<CardConfettiOverlayHandle | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const capturedTimerRef = useRef<number | null>(null);

  const theme = HOLO_THEMES[card.theme];
  const activeDress = getDressById(card.dress);
  const effectiveImageFilter = buildDressImageFilter(
    activeDress.id === 'sapphire' ? theme.imageFilter : 'none',
    card.dressShade
  );
  const isHi = card.lang === 'hi';
  const videoSupported = isVideoReelSupported();
  const linkShareSupported = canNativeShareLink();

  const activeReelTrackLabel =
    trackId === 'auld'
      ? isHi ? 'ऑल्ड लैंग साइन' : 'Auld Lang Syne'
      : trackId === 'pulse'
        ? isHi ? 'होलो पल्स' : 'Holo Pulse'
        : isHi ? 'मिडनाइट चाइम्स' : 'Midnight Chimes';

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      if (capturedTimerRef.current !== null) {
        window.clearTimeout(capturedTimerRef.current);
      }
      reelAbortRef.current?.abort();
      loopAbortRef.current?.abort();
      if (reelPreviewUrlRef.current) {
        URL.revokeObjectURL(reelPreviewUrlRef.current);
      }
      if (loopPreviewUrlRef.current) {
        URL.revokeObjectURL(loopPreviewUrlRef.current);
      }
    };
  }, []);

  const handleGenerateLoop = async () => {
    if (loopProgress !== null) return;
    setLoopStatus(null);
    setLoopError(null);
    setLoopProgress(0);
    const controller = new AbortController();
    loopAbortRef.current = controller;
    try {
      const result = await exportAnimatedGreetingLoop({
        card,
        year,
        format: loopFormat,
        aspect: loopAspect,
        customImageSrc: customPhotoUrl,
        durationSec: 3,
        fps: 12,
        onProgress: (pct) => setLoopProgress(pct),
        signal: controller.signal,
      });

      if (loopPreviewUrlRef.current) {
        URL.revokeObjectURL(loopPreviewUrlRef.current);
      }
      const url = URL.createObjectURL(result.blob);
      loopPreviewUrlRef.current = url;
      const sizeKb = Math.max(1, Math.round(result.blob.size / 1024));
      setLoopPreview({
        url,
        filename: result.filename,
        sizeKb,
        blob: result.blob,
        format: result.format,
      });
      triggerBlobDownload(result.blob, result.filename);
      setLoopStatus(
        isHi
          ? `${result.format.toUpperCase()} लूप डाउनलोड हुआ (${sizeKb} KB)`
          : `Saved ${result.format.toUpperCase()} loop (${sizeKb} KB)`
      );
      onCelebrate();
    } catch (err) {
      if (!controller.signal.aborted) {
        setLoopError(
          err instanceof Error
            ? err.message
            : isHi
              ? 'एनिमेटेड लूप बनाने में समस्या आई।'
              : 'Could not generate animated loop.'
        );
      }
    } finally {
      loopAbortRef.current = null;
      setLoopProgress(null);
    }
  };

  const handleExportVideoReel = async () => {
    if (reelProgress !== null) return;
    setReelStatus(null);
    setReelProgress(0);
    const controller = new AbortController();
    reelAbortRef.current = controller;
    const activeFormat: ReelFormat = reelsLocked ? adminControls.fixedReelFormat : reelFormat;
    const activeDuration = reelsLocked ? adminControls.fixedReelDurationSec : 6;
    const activeIncludeAudio = reelsLocked ? adminControls.fixedReelIncludeAudio : includeReelAudio;
    const activeTrack: TrackId = reelsLocked ? adminControls.fixedReelTrackId : trackId;
    try {
      const result = await exportGreetingVideoReel({
        card,
        year,
        format: activeFormat,
        durationSec: activeDuration,
        customImageSrc: customPhotoUrl,
        includeAudio: activeIncludeAudio,
        trackId: activeTrack,
        captionStyle: reelCaptionStyle,
        enableZoom: reelEnableZoom,
        sparkleBursts: reelSparkleBursts,
        onProgress: (pct) => setReelProgress(pct),
        signal: controller.signal,
      });
      if (reelPreviewUrlRef.current) {
        URL.revokeObjectURL(reelPreviewUrlRef.current);
      }
      const url = URL.createObjectURL(result.blob);
      reelPreviewUrlRef.current = url;
      const sizeKb = Math.max(1, Math.round(result.blob.size / 1024));
      setReelPreview({
        url,
        filename: result.filename,
        sizeKb,
        blob: result.blob,
        hasAudio: result.hasAudio,
      });
      triggerBlobDownload(result.blob, result.filename);
      setReelStatus(
        isHi
          ? `${result.hasAudio ? 'म्यूज़िक के साथ ' : ''}रील डाउनलोड हुई (${sizeKb} KB)`
          : `Saved reel${result.hasAudio ? ' with music' : ''} (${sizeKb} KB)`
      );
      onCelebrate();
    } catch (err) {
      if (!controller.signal.aborted) {
        setReelStatus(
          err instanceof Error
            ? err.message
            : isHi
              ? 'वीडियो बनाने में समस्या आई।'
              : 'Could not export video reel.'
        );
      }
    } finally {
      reelAbortRef.current = null;
      setReelProgress(null);
    }
  };

  const handleCapturePreview = async () => {
    if (capturingPreview) return;
    setCapturingPreview(true);
    try {
      await capturePreviewCardPng(card, year, confettiRef.current?.getCanvas(), customPhotoUrl);
      setCapturedPreview(true);
      onCelebrate();
      if (capturedTimerRef.current !== null) {
        window.clearTimeout(capturedTimerRef.current);
      }
      capturedTimerRef.current = window.setTimeout(() => {
        setCapturedPreview(false);
      }, 2200);
    } finally {
      setCapturingPreview(false);
    }
  };

  const handleConfettiBurst = () => {
    confettiRef.current?.burst(theme.fireworkColors);
    setConfettiFlash(true);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setConfettiFlash(false);
    }, 620);
  };

  const shareQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (card.recipient.trim()) params.set('to', card.recipient.trim());
    if (card.sender.trim()) params.set('from', card.sender.trim());
    if (card.message.trim()) params.set('msg', card.message.trim());
    params.set('theme', card.theme);
    params.set('lang', card.lang);
    if (card.dress && card.dress !== 'sapphire') params.set('dress', card.dress);
    const shade = clampDressShade(card.dressShade);
    if (shade.hue !== 0) params.set('hue', String(shade.hue));
    if (shade.saturation !== 100) params.set('sat', String(shade.saturation));
    if (includeGiftIntro) params.set('gift', '1');
    return params.toString();
  }, [card, includeGiftIntro]);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}${window.location.pathname}?${shareQuery}`;
  }, [shareQuery]);

  const whatsappUrl = useMemo(() => {
    const greetingLine = card.recipient.trim()
      ? isHi
        ? `प्रिय ${card.recipient.trim()}, नया साल ${year} मुबारक!`
        : `Happy New Year ${year}, ${card.recipient.trim()}!`
      : isHi
        ? `नव वर्ष ${year} की हार्दिक शुभकामनाएँ!`
        : `Happy New Year ${year}!`;
    const wishLine = card.message.trim() || (isHi ? WISH_PRESETS[0].bodyHi : WISH_PRESETS[0].bodyEn);
    const fromLine = card.sender.trim()
      ? isHi
        ? `\n— सप्रेम, ${card.sender.trim()}`
        : `\n— With warm wishes, ${card.sender.trim()}`
      : '';
    const ctaLine = isHi
      ? `\n\nअपना होलोग्राफिक सरप्राइज़ देखें:\n${shareUrl}`
      : `\n\nOpen your live holographic surprise:\n${shareUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(`${greetingLine}\n${wishLine}${fromLine}${ctaLine}`)}`;
  }, [card, isHi, year, shareUrl]);

  const handleCopyLink = async () => {
    window.history.replaceState(null, '', `?${shareQuery}`);

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onCelebrate();
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    }
  };

  const handleNativeShareLink = async () => {
    window.history.replaceState(null, '', `?${shareQuery}`);
    const title = isHi ? `नव वर्ष ${year} की शुभकामनाएँ` : `Happy New Year ${year}`;
    const text = card.recipient.trim()
      ? isHi
        ? `प्रिय ${card.recipient.trim()}, आपका होलोग्राफिक सरप्राइज़ तैयार है!`
        : `${card.recipient.trim()}, open your holographic New Year surprise!`
      : isHi
        ? 'अपना होलोग्राफिक न्यू ईयर सरप्राइज़ देखें!'
        : 'Open your holographic New Year surprise!';
    const result = await nativeShareLink(title, text, shareUrl);
    if (result === 'shared') {
      onCelebrate();
    }
  };

  const handleDownload = async (format: PosterFormat) => {
    setDownloadingFormat(format);
    try {
      await downloadGreetingPoster(card, year, format, customPhotoUrl);
      onCelebrate();
    } finally {
      setDownloadingFormat(null);
    }
  };

  const previewHeading = card.recipient.trim()
    ? isHi
      ? `प्रिय ${card.recipient.trim()}, नया साल ${year} मुबारक`
      : `Happy New Year ${year}, ${card.recipient.trim()}`
    : isHi
      ? `नव वर्ष ${year} की हार्दिक शुभकामनाएँ`
      : `Happy New Year ${year}`;

  return (
    <section
      id="create"
      className="relative mx-auto w-full max-w-[1160px] px-6 py-20 lg:px-10"
    >
      <div className="mb-10 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-slate-400">
            {isHi ? '03. व्यक्तिगत शुभकामना कार्ड' : '03. Personalized Greeting Card'}
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {isHi ? 'अपना होलोग्राफिक कार्ड बनाएँ और साझा करें' : 'Create & Share Your Holographic Wish'}
          </h2>
        </div>
        <p className="max-w-md text-sm leading-relaxed text-slate-300/85">
          {isHi
            ? 'नाम और संदेश जोड़ें, पोस्टर डाउनलोड करें या सीधा होलोग्राफिक लिंक भेजें।'
            : 'Add a name and personal wish, download a high-resolution PNG card, or share a live holographic link.'}
        </p>
      </div>

      <div className="grid gap-10 lg:grid-cols-12 lg:items-stretch">
        {/* Form controls */}
        <div className="flex flex-col justify-between gap-6 rounded-2xl border border-white/10 bg-[#070e1d]/80 p-6 md:p-8 lg:col-span-6">
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-2">
                <span className="text-xs font-medium text-slate-300">
                  {isHi ? 'किसे भेजना है (नाम)' : 'Recipient Name'}
                </span>
                <input
                  type="text"
                  maxLength={48}
                  value={card.recipient}
                  onChange={(e) => onChange({ ...card, recipient: e.target.value })}
                  placeholder={isHi ? 'जैसे: प्रिय मित्र' : 'e.g. Aarav & Family'}
                  className="rounded-lg border border-white/15 bg-[#02050c]/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-2">
                <span className="text-xs font-medium text-slate-300">
                  {isHi ? 'आपका नाम' : 'From (Your Name)'}
                </span>
                <input
                  type="text"
                  maxLength={48}
                  value={card.sender}
                  onChange={(e) => onChange({ ...card, sender: e.target.value })}
                  placeholder={isHi ? 'जैसे: गौतम' : 'e.g. Gautam'}
                  className="rounded-lg border border-white/15 bg-[#02050c]/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-slate-300">
                {isHi ? 'त्वरित शुभकामना चुनें' : 'Quick Wish Presets'}
              </span>
              <div className="flex flex-wrap gap-2">
                {effectivePresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...card,
                        message: isHi ? preset.bodyHi : preset.bodyEn,
                      })
                    }
                    className="cursor-pointer rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-white/30 hover:bg-white/[0.09] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                  >
                    {isHi ? preset.titleHi : preset.titleEn}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-2">
              <span className="text-xs font-medium text-slate-300">
                {isHi ? 'आपका संदेश' : 'Greeting Message'}
              </span>
              <textarea
                rows={4}
                maxLength={240}
                value={card.message}
                onChange={(e) => onChange({ ...card, message: e.target.value })}
                placeholder={
                  isHi
                    ? 'अपनी हार्दिक शुभकामनाएँ यहाँ लिखें...'
                    : 'Write your heartfelt New Year message...'
                }
                className="resize-none rounded-lg border border-white/15 bg-[#02050c]/70 px-3.5 py-2.5 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </label>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-slate-300">
                {isHi ? 'होलोग्राम रंग थीम' : 'Hologram Color Theme'}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {(Object.keys(HOLO_THEMES) as HoloThemeId[]).map((id) => {
                  const t = HOLO_THEMES[id];
                  const active = card.theme === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChange({ ...card, theme: id })}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                        active
                          ? 'border-white/40 bg-white/12 text-white'
                          : 'border-white/10 bg-transparent text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <span className={`h-2.5 w-2.5 rounded-full ${t.swatchClass}`} aria-hidden="true" />
                      <span>{isHi ? t.labelHi : t.labelEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  {isHi ? 'ड्रेस चुनें (होलोग्राफिक वॉर्डरोब)' : 'Choose Dress Outfit'}
                </span>
                {onOpenDressGallery && (
                  <button
                    type="button"
                    onClick={onOpenDressGallery}
                    className="flex cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-white whitespace-nowrap transition-colors hover:border-white/35 hover:bg-white/[0.12]"
                  >
                    <Rotate3d className="h-3 w-3" style={{ color: activeDress.accentHex }} />
                    <span>{isHi ? '3D शोकेस देखें' : '3D Showcase'}</span>
                  </button>
                )}
              </div>
              {dressLocked ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3.5 py-2.5 text-xs text-amber-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="truncate">
                      {isHi
                        ? `${activeDress.labelHi} — ड्रेस केवल Admin बदल सकता है`
                        : `${activeDress.labelEn} — Outfit locked by Admin`}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {DRESS_PRESETS.map((dress) => {
                    const active = activeDress.id === dress.id;
                    return (
                      <button
                        key={dress.id}
                        type="button"
                        onClick={() => onChange({ ...card, dress: dress.id })}
                        aria-pressed={active}
                        title={isHi ? dress.labelHi : dress.labelEn}
                        className={`group flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                          active
                            ? 'bg-white/12 text-white'
                            : 'border-white/10 bg-[#02050c]/60 text-slate-300 hover:border-white/30 hover:text-white'
                        }`}
                        style={
                          active
                            ? {
                                borderColor: `${dress.accentHex}cc`,
                                boxShadow: `0 0 14px -5px ${dress.accentHex}`,
                              }
                            : undefined
                        }
                      >
                        <div className="relative aspect-[4/5] w-full overflow-hidden rounded bg-[#02050c]">
                          <img
                            src={dress.imagePath}
                            alt={isHi ? dress.labelHi : dress.labelEn}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            style={{ objectPosition: '36% 18%' }}
                          />
                        </div>
                        <span className="w-full truncate text-center text-[10px] font-medium leading-tight">
                          {isHi ? dress.labelHi : dress.labelEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-4 border-t border-white/10 pt-5">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={includeGiftIntro}
                onChange={(e) => setIncludeGiftIntro(e.target.checked)}
                className="h-4 w-4 rounded border-white/25 bg-[#02050c] accent-sky-400"
              />
              <span>
                {isHi
                  ? 'लिंक खोलने पर पहले सरप्राइज़ गिफ़्ट बॉक्स दिखाएँ'
                  : 'Open shared link as a Surprise Gift Box reveal'}
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onCelebrate}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-[#04140a] whitespace-nowrap transition-transform duration-150 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 active:scale-[0.98]"
              >
                <MessageCircle className="h-4 w-4 fill-current" />
                <span>{isHi ? 'WhatsApp पर भेजें' : 'Share on WhatsApp'}</span>
              </a>

              {linkShareSupported && (
                <button
                  type="button"
                  onClick={() => void handleNativeShareLink()}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/[0.08] px-3.5 py-2.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:border-white/40 hover:bg-white/[0.14]"
                >
                  <Share2 className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                  <span>{isHi ? 'शेयर करें' : 'Share'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyLink}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-white/35 hover:text-white"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Link2 className="h-3.5 w-3.5" />}
                <span>{copied ? (isHi ? 'कॉपी हुआ!' : 'Copied!') : isHi ? 'लिंक कॉपी' : 'Copy Link'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  window.history.replaceState(null, '', `?${shareQuery}`);
                  setShowQrModal(true);
                  onCelebrate();
                }}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-white/35 hover:text-white"
              >
                <QrCode className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                <span>{isHi ? 'QR कोड' : 'QR'}</span>
              </button>

              {onOpenQrScanner && (
                <button
                  type="button"
                  onClick={onOpenQrScanner}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-white/35 hover:text-white"
                >
                  <ScanLine className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                  <span>{isHi ? 'QR स्कैन' : 'Scan QR'}</span>
                </button>
              )}

              {onSaveCardToHistory && (
                <button
                  type="button"
                  onClick={() => {
                    onSaveCardToHistory();
                    setSavedCardFlash(true);
                    window.setTimeout(() => setSavedCardFlash(false), 1800);
                  }}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-white/35 hover:text-white"
                >
                  {savedCardFlash ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                  )}
                  <span>{savedCardFlash ? (isHi ? 'सेव हुआ!' : 'Saved!') : isHi ? 'सेव कार्ड' : 'Save'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onPreviewGift}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 bg-transparent px-3.5 py-2.5 text-xs font-medium text-slate-300 whitespace-nowrap transition-colors hover:border-white/35 hover:text-white"
              >
                <Gift className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                <span>{isHi ? 'गिफ़्ट प्रीव्यू' : 'Gift Preview'}</span>
              </button>
            </div>

            {/* Single compact tabbed Export panel */}
            <div className="mt-1 rounded-xl border border-white/12 bg-white/[0.025] p-4">
              <div role="tablist" aria-label={isHi ? 'डाउनलोड विकल्प' : 'Export format'} className="mb-3.5 flex flex-wrap items-center gap-5 border-b border-white/10">
                {(
                  [
                    ['poster', isHi ? 'पोस्टर (PNG)' : 'Poster PNG', Download],
                    ...(videoSupported
                      ? ([['video', isHi ? 'वीडियो रील (6s)' : 'Video Reel (6s)', Film]] as const)
                      : []),
                    ['loop', isHi ? 'लूप (WebP/GIF)' : 'Loop (WebP/GIF)', Sparkles],
                  ] as const
                ).map(([id, label, Icon]) => {
                  const active = exportTab === id;
                  return (
                    <button
                      key={id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setExportTab(id)}
                      className={`relative -mb-px flex cursor-pointer items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                        active ? 'text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                      style={active ? { borderBottomColor: theme.accent } : undefined}
                    >
                      <Icon className="h-3.5 w-3.5" style={{ color: active ? theme.accent : '#64748b' }} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {exportTab === 'poster' && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDownload('story')}
                    disabled={downloadingFormat !== null}
                    className="flex cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-[#02050c] whitespace-nowrap transition-transform hover:opacity-95 active:scale-[0.98] disabled:opacity-60"
                    style={{ backgroundColor: theme.accent }}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>
                      {downloadingFormat === 'story'
                        ? isHi
                          ? 'तैयार हो रहा है...'
                          : 'Creating...'
                        : isHi
                          ? 'स्टोरी / स्टेटस (9:16)'
                          : 'Story / Status (9:16)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload('feed')}
                    disabled={downloadingFormat !== null}
                    className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white whitespace-nowrap transition-colors hover:border-white/35 hover:bg-white/[0.09] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {downloadingFormat === 'feed'
                        ? isHi
                          ? 'तैयार हो रहा है...'
                          : 'Creating...'
                        : isHi
                          ? 'फ़ीड पोस्टर (4:5)'
                          : 'Feed Poster (4:5)'}
                    </span>
                  </button>
                </div>
              )}

              {exportTab === 'video' && videoSupported && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          ['reels', '9:16 Reels', '9:16 रील'],
                          ['widescreen', '16:9 Wide', '16:9 वाइड'],
                          ['square', '1:1 Square', '1:1 चौकोर'],
                        ] as Array<[ReelFormat, string, string]>
                      ).map(([fmt, labelEn, labelHi]) => {
                        const effectiveFmt = reelsLocked ? adminControls.fixedReelFormat : reelFormat;
                        const active = effectiveFmt === fmt;
                        return (
                          <button
                            key={fmt}
                            type="button"
                            disabled={reelProgress !== null || reelsLocked}
                            onClick={() => !reelsLocked && setReelFormat(fmt)}
                            className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                              active
                                ? 'border-white/45 bg-white/15 text-white'
                                : 'border-white/10 bg-transparent text-slate-400 hover:text-white'
                            }`}
                          >
                            {isHi ? labelHi : labelEn}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={reelProgress !== null || reelsLocked}
                      onClick={() => !reelsLocked && setIncludeReelAudio((v) => !v)}
                      aria-pressed={reelsLocked ? adminControls.fixedReelIncludeAudio : includeReelAudio}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                        (reelsLocked ? adminControls.fixedReelIncludeAudio : includeReelAudio)
                          ? 'border-white/35 bg-white/12 text-white'
                          : 'border-white/10 bg-transparent text-slate-400 hover:text-white'
                      }`}
                    >
                      {(reelsLocked ? adminControls.fixedReelIncludeAudio : includeReelAudio) ? (
                        <Music className="h-3 w-3" style={{ color: theme.accent }} />
                      ) : (
                        <VolumeX className="h-3 w-3 text-slate-400" />
                      )}
                      <span>
                        {(reelsLocked ? adminControls.fixedReelIncludeAudio : includeReelAudio)
                          ? `${activeReelTrackLabel}`
                          : isHi ? 'साइलेंट' : 'Muted'}
                      </span>
                    </button>
                  </div>

                  {/* Caption style + Motion & Sparkle FX */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-0.5 text-[10px] font-medium text-slate-400">
                        {isHi ? 'कैप्शन:' : 'Style:'}
                      </span>
                      {(
                        [
                          ['cinematic', 'Cinematic', 'सिनेमैटिक'],
                          ['bold-glow', 'Bold Glow', 'बोल्ड ग्लो'],
                          ['minimal', 'Minimal', 'मिनिमल'],
                          ['gold-serif', 'Gold Serif', 'गोल्ड सेरिफ़'],
                        ] as Array<[ReelCaptionStyle, string, string]>
                      ).map(([styleId, en, hi]) => {
                        const active = reelCaptionStyle === styleId;
                        return (
                          <button
                            key={styleId}
                            type="button"
                            disabled={reelProgress !== null}
                            onClick={() => setReelCaptionStyle(styleId)}
                            className={`cursor-pointer rounded-md border px-2 py-1 text-[10px] font-medium whitespace-nowrap transition-colors disabled:opacity-50 ${
                              active
                                ? 'border-white/50 bg-white/15 text-white'
                                : 'border-white/10 bg-transparent text-slate-400 hover:text-white'
                            }`}
                          >
                            {isHi ? hi : en}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={reelProgress !== null}
                        aria-pressed={reelEnableZoom}
                        onClick={() => setReelEnableZoom((v) => !v)}
                        className={`cursor-pointer rounded-md border px-2 py-1 text-[10px] font-medium transition-colors disabled:opacity-50 ${
                          reelEnableZoom
                            ? 'border-sky-400/50 bg-sky-400/15 text-sky-100'
                            : 'border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {isHi ? 'ज़ूम मोशन' : 'Ken Burns Zoom'}
                      </button>
                      <button
                        type="button"
                        disabled={reelProgress !== null}
                        aria-pressed={reelSparkleBursts}
                        onClick={() => setReelSparkleBursts((v) => !v)}
                        className={`flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition-colors disabled:opacity-50 ${
                          reelSparkleBursts
                            ? 'border-amber-300/50 bg-amber-300/15 text-amber-100'
                            : 'border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{isHi ? 'स्पार्कल' : 'Sparkles'}</span>
                      </button>
                    </div>
                  </div>
                  {reelsLocked && (
                    <p className="flex items-center gap-1.5 text-[11px] text-amber-200/90">
                      <Lock className="h-3 w-3 shrink-0" />
                      <span>
                        {isHi
                          ? `रील सेटिंग्स Admin द्वारा फिक्स (${adminControls.fixedReelDurationSec}s)`
                          : `Reel preset fixed by Admin (${adminControls.fixedReelDurationSec}s)`}
                      </span>
                    </p>
                  )}

                  {reelProgress !== null ? (
                    <div className="flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full transition-[width] duration-150"
                          style={{ width: `${reelProgress}%`, backgroundColor: theme.accent }}
                        />
                      </div>
                      <span className="font-mono text-xs tabular-nums text-white">{reelProgress}%</span>
                      <button
                        type="button"
                        onClick={() => reelAbortRef.current?.abort()}
                        className="flex cursor-pointer items-center gap-1 rounded-md border border-white/20 px-2 py-1 text-[11px] text-slate-300 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                        <span>{isHi ? 'रोकें' : 'Cancel'}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleExportVideoReel()}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-[#02050c] whitespace-nowrap transition-transform hover:opacity-95 active:scale-[0.98]"
                        style={{ backgroundColor: theme.accent }}
                      >
                        <Film className="h-3.5 w-3.5" />
                        <span>
                          {(reelsLocked ? adminControls.fixedReelIncludeAudio : includeReelAudio)
                            ? isHi
                              ? `म्यूज़िक रील बनाएँ (${reelsLocked ? adminControls.fixedReelDurationSec : 6}s)`
                              : `Create Music Reel (${reelsLocked ? adminControls.fixedReelDurationSec : 6}s)`
                            : isHi ? 'वीडियो रील डाउनलोड करें' : 'Download Video Reel'}
                        </span>
                      </button>
                      {reelStatus && (
                        <span className="text-[11px] font-medium text-emerald-300">{reelStatus}</span>
                      )}
                    </div>
                  )}

                  {reelPreview && (
                    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-[#02050c]/75 p-2.5">
                      <video
                        src={reelPreview.url}
                        controls
                        playsInline
                        loop
                        className="h-20 w-auto max-w-[110px] rounded border border-white/15 bg-black object-contain"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">{reelPreview.filename}</p>
                        <p className="text-[11px] text-slate-400">
                          {reelPreview.sizeKb} KB · 6s ·{' '}
                          {reelPreview.hasAudio
                            ? isHi ? 'म्यूज़िक सहित' : 'With Music'
                            : isHi ? 'म्यूज़िक रहित' : 'No Audio'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {canNativeShareBlob(reelPreview.blob, reelPreview.filename) && (
                          <button
                            type="button"
                            onClick={() =>
                              void nativeShareFile(
                                reelPreview.blob,
                                reelPreview.filename,
                                isHi ? `नव वर्ष ${year} रील` : `New Year ${year} Reel`
                              )
                            }
                            className="flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold text-[#02050c]"
                            style={{ backgroundColor: theme.accent }}
                          >
                            <Share2 className="h-3 w-3" />
                            <span>{isHi ? 'शेयर' : 'Share'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => triggerBlobDownload(reelPreview.blob, reelPreview.filename)}
                          className="cursor-pointer rounded-md bg-white/12 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20"
                        >
                          {isHi ? 'सेव' : 'Save'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {exportTab === 'loop' && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 p-0.5">
                      {(
                        [
                          ['webp', 'WebP · HD'],
                          ['gif', 'GIF'],
                        ] as Array<[AnimatedLoopFormat, string]>
                      ).map(([fmt, label]) => {
                        const active = loopFormat === fmt;
                        return (
                          <button
                            key={fmt}
                            type="button"
                            disabled={loopProgress !== null}
                            onClick={() => setLoopFormat(fmt)}
                            className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                              active ? 'bg-white/18 text-white' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(Object.keys(LOOP_ASPECTS) as AnimatedLoopAspect[]).map((asp) => {
                        const spec = LOOP_ASPECTS[asp];
                        const active = loopAspect === asp;
                        return (
                          <button
                            key={asp}
                            type="button"
                            disabled={loopProgress !== null}
                            onClick={() => setLoopAspect(asp)}
                            className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors disabled:opacity-50 ${
                              active
                                ? 'border-white/45 bg-white/15 text-white'
                                : 'border-white/10 bg-transparent text-slate-400 hover:text-white'
                            }`}
                          >
                            {isHi ? spec.labelHi : spec.labelEn}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {loopProgress !== null ? (
                    <div className="flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full transition-[width] duration-150"
                          style={{ width: `${loopProgress}%`, backgroundColor: theme.accentSoft }}
                        />
                      </div>
                      <span className="font-mono text-xs tabular-nums text-white">{loopProgress}%</span>
                      <button
                        type="button"
                        onClick={() => loopAbortRef.current?.abort()}
                        className="flex cursor-pointer items-center gap-1 rounded-md border border-white/20 px-2 py-1 text-[11px] text-slate-300 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                        <span>{isHi ? 'रोकें' : 'Cancel'}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleGenerateLoop()}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-[#02050c] whitespace-nowrap transition-transform hover:opacity-95 active:scale-[0.98]"
                        style={{ backgroundColor: theme.accentSoft }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>
                          {isHi
                            ? `3s ${loopFormat.toUpperCase()} लूप डाउनलोड करें`
                            : `Download 3s ${loopFormat.toUpperCase()} Loop`}
                        </span>
                      </button>
                      {loopStatus && (
                        <span className="text-[11px] font-medium text-emerald-300">{loopStatus}</span>
                      )}
                      {loopError && (
                        <span className="text-[11px] font-medium text-rose-300">{loopError}</span>
                      )}
                    </div>
                  )}

                  {loopPreview && (
                    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-[#02050c]/75 p-2.5">
                      <img
                        src={loopPreview.url}
                        alt={isHi ? 'एनिमेटेड लूप प्रीव्यू' : 'Animated loop preview'}
                        className="h-16 w-auto max-w-[84px] rounded border border-white/15 object-contain"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">{loopPreview.filename}</p>
                        <p className="text-[11px] text-slate-400">
                          {loopPreview.format.toUpperCase()} · {loopPreview.sizeKb} KB · 3s ∞
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {canNativeShareBlob(loopPreview.blob, loopPreview.filename) && (
                          <button
                            type="button"
                            onClick={() =>
                              void nativeShareFile(
                                loopPreview.blob,
                                loopPreview.filename,
                                isHi ? `नव वर्ष ${year} एनिमेटेड कार्ड` : `New Year ${year} Loop`
                              )
                            }
                            className="flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold text-[#02050c]"
                            style={{ backgroundColor: theme.accentSoft }}
                          >
                            <Share2 className="h-3 w-3" />
                            <span>{isHi ? 'शेयर' : 'Share'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => triggerBlobDownload(loopPreview.blob, loopPreview.filename)}
                          className="cursor-pointer rounded-md bg-white/12 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20"
                        >
                          {isHi ? 'सेव' : 'Save'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Live Holographic Card Preview */}
        <div
          className="relative flex flex-col items-center justify-between overflow-hidden rounded-2xl border bg-[#02050c] p-6 text-center transition-[border-color,box-shadow] duration-300 lg:col-span-6"
          style={{
            borderColor: confettiFlash ? `rgba(${theme.glowRgb}, 0.75)` : 'rgba(255, 255, 255, 0.15)',
            boxShadow: confettiFlash
              ? `0 0 84px -18px rgba(${theme.glowRgb}, 0.7), inset 0 0 38px -12px rgba(${theme.secondaryRgb}, 0.45)`
              : `0 0 70px -28px rgba(${theme.glowRgb}, 0.35)`,
          }}
        >
          {/* Direct preview action toolbar: High-res PNG capture + Instant Confetti burst */}
          <div className="absolute right-3.5 top-3.5 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={handleCapturePreview}
              disabled={capturingPreview}
              aria-label={isHi ? 'प्रीव्यू कार्ड PNG डाउनलोड करें' : 'Download card preview as high-resolution PNG'}
              title={isHi ? 'हाई-रेज़ PNG सेव करें' : 'Save High-Res PNG'}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 bg-[#070e1d]/80 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm whitespace-nowrap transition-all duration-150 hover:border-white/45 hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 active:scale-95 disabled:opacity-60"
            >
              {capturedPreview ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Download className="h-3.5 w-3.5" style={{ color: theme.accent }} />
              )}
              <span>
                {capturingPreview
                  ? isHi
                    ? 'सेव हो रहा...'
                    : 'Saving...'
                  : capturedPreview
                    ? isHi
                      ? 'PNG सेव हुआ'
                      : 'Saved PNG'
                    : isHi
                      ? 'PNG सेव करें'
                      : 'Save PNG'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleConfettiBurst}
              aria-label={isHi ? 'होलोग्राफिक कन्फ़ेटी बर्स्ट चलाएँ' : 'Trigger holographic confetti burst'}
              title={isHi ? 'कन्फ़ेटी बर्स्ट चलाएँ' : 'Burst Confetti'}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 bg-[#070e1d]/80 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm whitespace-nowrap transition-all duration-150 hover:border-white/45 hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 active:scale-95"
              style={{
                boxShadow: confettiFlash
                  ? `0 0 22px rgba(${theme.glowRgb}, 0.65)`
                  : `0 0 18px -6px rgba(${theme.glowRgb}, 0.45)`,
              }}
            >
              <PartyPopper className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
              <span>{isHi ? 'कन्फ़ेटी' : 'Confetti'}</span>
            </button>
          </div>

          {/* Direct multi-colored holographic confetti overlay canvas */}
          <CardConfettiOverlay ref={confettiRef} />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 34%, rgba(${theme.glowRgb}, 0.2), rgba(${theme.secondaryRgb}, 0.06) 48%, rgba(2,5,12,0) 76%)`,
            }}
          />

          <div className="relative w-full max-w-[300px]">
            <img
              key={customPhotoUrl ? 'custom-photo' : activeDress.id}
              src={customPhotoUrl || activeDress.imagePath}
              alt={
                customPhotoUrl
                  ? isHi
                    ? 'आपकी अपलोड की गई फ़ोटो'
                    : 'Your uploaded photo preview'
                  : isHi
                    ? `होलोग्राफिक कार्ड पूर्वावलोकन — ${activeDress.labelHi}`
                    : `Holographic greeting card preview — ${activeDress.labelEn}`
              }
              referrerPolicy="no-referrer"
              className="holo-image-mask animate-dress-reveal mx-auto aspect-square w-full object-contain transition-[filter] duration-500"
              style={{
                filter: effectiveImageFilter,
                mixBlendMode: customPhotoUrl ? 'normal' : 'screen',
              }}
            />
          </div>

          <div className="relative mt-2 max-w-md space-y-3 pb-2">
            <h3 className="font-display text-2xl font-semibold text-white sm:text-3xl" style={{ textWrap: 'balance' }}>
              {previewHeading}
            </h3>
            <div
              className="mx-auto h-px w-20"
              style={{ backgroundColor: `rgba(${theme.glowRgb}, 0.6)` }}
            />
            <p className="text-sm leading-relaxed text-sky-100/85">
              {card.message || (isHi ? WISH_PRESETS[0].bodyHi : WISH_PRESETS[0].bodyEn)}
            </p>
            {card.sender.trim() && (
              <p className="pt-1 text-xs font-medium" style={{ color: theme.accentSoft }}>
                {isHi ? `सप्रेम, ${card.sender.trim()}` : `With warm wishes, ${card.sender.trim()}`}
              </p>
            )}
          </div>
        </div>
      </div>

      {showQrModal && (
        <QrShareModal
          url={shareUrl}
          theme={theme}
          year={year}
          recipient={card.recipient}
          sender={card.sender}
          lang={card.lang}
          onClose={() => setShowQrModal(false)}
          onCelebrate={onCelebrate}
        />
      )}
    </section>
  );
}
