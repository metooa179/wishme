import { useRef, useState } from 'react';
import {
  Gift,
  Music,
  RotateCcw,
  Sparkles,
  Sun,
  Wand2,
  Zap,
} from 'lucide-react';
import { musicEngine } from '../audio/musicEngine';
import type { HoloTheme, HoloThemeId, Language, TrackId } from '../types';
import { CardConfettiOverlay, type CardConfettiOverlayHandle } from './CardConfettiOverlay';
import { UpiPaymentCard } from './UpiPaymentCard';

interface LightsSurpriseGiftsSectionProps {
  theme: HoloTheme;
  lang: Language;
  year: number;
  onSetTheme: (themeId: HoloThemeId) => void;
  onSelectTrack: (trackId: TrackId) => void;
  onTriggerFireworks: (count?: number) => void;
  onOpenGiftIntro: () => void;
}

interface LightShowPreset {
  id: string;
  titleEn: string;
  titleHi: string;
  descEn: string;
  descHi: string;
  colors: [string, string, string];
  linkedTheme: HoloThemeId;
}

const LIGHT_SHOW_PRESETS: LightShowPreset[] = [
  {
    id: 'aurora-wave',
    titleEn: 'Aurora Light Wave',
    titleHi: 'ऑरोरा लाइट वेव',
    descEn: 'Flowing violet & cyan stage beams with chime',
    descHi: 'बैंगनी और सियान लाइट वेव्स व म्यूज़िकल चाइम',
    colors: ['#c084fc', '#22d3ee', '#e879f9'],
    linkedTheme: 'aurora',
  },
  {
    id: 'golden-gala',
    titleEn: 'Golden Gala Flash',
    titleHi: 'गोल्डन गाला फ़्लैश',
    descEn: 'Warm champagne spotlights & festive salvo',
    descHi: 'सुनहरी स्पॉटलाइट्स और शानदार आतिशबाज़ी',
    colors: ['#fbbf24', '#fde68a', '#f59e0b'],
    linkedTheme: 'champagne',
  },
  {
    id: 'cyber-laser',
    titleEn: 'Electric Blue Pulse',
    titleHi: 'इलेक्ट्रिक ब्लू पल्स',
    descEn: 'Sapphire holographic strobe sweep',
    descHi: 'सफ़ायर होलोग्राफिक लेज़र लाइट स्वीप',
    colors: ['#38bdf8', '#7dd3fc', '#60a5fa'],
    linkedTheme: 'sapphire',
  },
  {
    id: 'midnight-boom',
    titleEn: 'Midnight Rainbow Burst',
    titleHi: 'मिडनाइट रेनबो धमाका',
    descEn: 'Multi-colour lights surprise + 6 fireworks',
    descHi: 'रंग-बिरंगी लाइट्स सरप्राइज़ + 6 आतिशबाज़ी',
    colors: ['#38bdf8', '#f472b6', '#fde68a'],
    linkedTheme: 'sapphire',
  },
];

interface SurpriseGift {
  id: string;
  labelEn: string;
  labelHi: string;
  revealTitleEn: string;
  revealTitleHi: string;
  revealMsgEn: string;
  revealMsgHi: string;
  accentHex: string;
  actionType: 'fireworks' | 'theme-gold' | 'theme-aurora' | 'music' | 'gift-intro' | 'blessing';
}

const SURPRISE_GIFTS: SurpriseGift[] = [
  {
    id: 'gift-golden',
    labelEn: 'Golden Blessing Box',
    labelHi: 'सुनहरा आशीर्वाद बॉक्स',
    revealTitleEn: 'Golden Gala Unlocked!',
    revealTitleHi: 'गोल्डन गाला लाइट अनलॉक!',
    revealMsgEn: 'Wishing you golden opportunities, prosperity, and joy all year.',
    revealMsgHi: 'आपका पूरा साल सुनहरे अवसरों, सुख और समृद्धि से भरा रहे!',
    accentHex: '#fbbf24',
    actionType: 'theme-gold',
  },
  {
    id: 'gift-fireworks',
    labelEn: 'Skyburst Fireworks Gift',
    labelHi: 'आतिशबाज़ी सरप्राइज़ गिफ़्ट',
    revealTitleEn: 'Grand Salvo Launched!',
    revealTitleHi: 'भव्य आतिशबाज़ी शुरू!',
    revealMsgEn: 'Watch the sky illuminate with celebration sparks made for you.',
    revealMsgHi: 'आपके लिए आसमान चमकती आतिशबाज़ी से जगमगा उठा है!',
    accentHex: '#38bdf8',
    actionType: 'fireworks',
  },
  {
    id: 'gift-aurora',
    labelEn: 'Aurora Magic Box',
    labelHi: 'ऑरोरा मैजिक बॉक्स',
    revealTitleEn: 'Violet Aurora Glow Active',
    revealTitleHi: 'वायलेट ऑरोरा ग्लो सक्रिय',
    revealMsgEn: 'Step into a dreamy violet-cyan aura full of creative energy.',
    revealMsgHi: 'आपके मंच पर अब बैंगनी-सियान जादुई रोशनी चमक रही है।',
    accentHex: '#c084fc',
    actionType: 'theme-aurora',
  },
  {
    id: 'gift-music',
    labelEn: 'Midnight Beat Box',
    labelHi: 'मिडनाइट म्यूज़िक बॉक्स',
    revealTitleEn: 'Celebration Track Playing!',
    revealTitleHi: 'उत्सव की धुन बज रही है!',
    revealMsgEn: 'Feel the uplifting chimes and arpeggios for the countdown vibe.',
    revealMsgHi: 'जश्न की इस मधुर धुन के साथ नए साल का स्वागत करें।',
    accentHex: '#34d399',
    actionType: 'music',
  },
  {
    id: 'gift-portal',
    labelEn: 'VIP Gift Reveal Box',
    labelHi: 'VIP गिफ़्ट पोर्टल बॉक्स',
    revealTitleEn: 'Special Gift Experience Ready',
    revealTitleHi: 'स्पेशल गिफ़्ट अनुभव तैयार',
    revealMsgEn: 'Tap below to replay the holographic ribbon unbox intro.',
    revealMsgHi: 'फुल-स्क्रीन होलोग्राफिक गिफ़्ट अनबॉक्स अनुभव देखें।',
    accentHex: '#f472b6',
    actionType: 'gift-intro',
  },
  {
    id: 'gift-star',
    labelEn: 'Lucky Star 2027 Box',
    labelHi: 'लकी स्टार 2027 बॉक्स',
    revealTitleEn: 'Boundless Love & Health',
    revealTitleHi: 'असीम प्रेम और उत्तम स्वास्थ्य',
    revealMsgEn: 'May peace, bright laughter, and proud milestones shine every day.',
    revealMsgHi: 'शांति, मुस्कान और हर कदम पर सफलता हमेशा आपके साथ रहे।',
    accentHex: '#7dd3fc',
    actionType: 'blessing',
  },
];

export function LightsSurpriseGiftsSection({
  theme,
  lang,
  year,
  onSetTheme,
  onSelectTrack,
  onTriggerFireworks,
  onOpenGiftIntro,
}: LightsSurpriseGiftsSectionProps) {
  const isHi = lang === 'hi';
  const [openedIds, setOpenedIds] = useState<string[]>([]);
  const [activeShow, setActiveShow] = useState<LightShowPreset | null>(null);
  const [sweepKey, setSweepKey] = useState(0);
  const [lastGiftNote, setLastGiftNote] = useState<string | null>(null);
  const confettiRef = useRef<CardConfettiOverlayHandle | null>(null);
  const showTimerRef = useRef<number | null>(null);

  const handleTriggerLightShow = (preset: LightShowPreset) => {
    setActiveShow(preset);
    setSweepKey((k) => k + 1);
    onSetTheme(preset.linkedTheme);
    musicEngine.playPowerOnSweep();
    onTriggerFireworks(preset.id === 'midnight-boom' ? 6 : 3);
    confettiRef.current?.burst(preset.colors);

    if (showTimerRef.current) window.clearTimeout(showTimerRef.current);
    showTimerRef.current = window.setTimeout(() => {
      setActiveShow(null);
    }, 2400);
  };

  const handleOpenGift = (gift: SurpriseGift) => {
    if (!openedIds.includes(gift.id)) {
      setOpenedIds((prev) => [...prev, gift.id]);
    }
    musicEngine.playMidnightChime();
    confettiRef.current?.burst([gift.accentHex, '#ffffff', theme.accent, theme.secondary]);
    setLastGiftNote(isHi ? gift.revealTitleHi : gift.revealTitleEn);

    if (gift.actionType === 'fireworks') {
      onTriggerFireworks(5);
    } else if (gift.actionType === 'theme-gold') {
      onSetTheme('champagne');
    } else if (gift.actionType === 'theme-aurora') {
      onSetTheme('aurora');
    } else if (gift.actionType === 'music') {
      onSelectTrack('midnight');
    } else if (gift.actionType === 'gift-intro') {
      onOpenGiftIntro();
    } else {
      onTriggerFireworks(2);
    }
  };

  const handleResealAll = () => {
    setOpenedIds([]);
    setLastGiftNote(null);
  };

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <section
      id="lights-gifts"
      className="relative mx-auto w-full max-w-[1160px] border-t border-white/[0.08] px-6 py-20 lg:px-10"
    >
      {/* Full-viewport ambient lights surprise overlay (non-blocking, reduced-motion safe) */}
      {activeShow && !prefersReducedMotion && (
        <div
          key={sweepKey}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
        >
          <div
            className="absolute inset-0 animate-pulse opacity-35"
            style={{
              background: `radial-gradient(circle at 20% 25%, ${activeShow.colors[0]}88, transparent 48%), radial-gradient(circle at 80% 30%, ${activeShow.colors[1]}88, transparent 50%), radial-gradient(circle at 50% 80%, ${activeShow.colors[2]}66, transparent 52%)`,
            }}
          />
          <div
            className="absolute inset-x-0 top-0 h-1.5"
            style={{
              background: `linear-gradient(90deg, ${activeShow.colors[0]}, ${activeShow.colors[1]}, ${activeShow.colors[2]})`,
              boxShadow: `0 0 28px ${activeShow.colors[0]}`,
            }}
          />
        </div>
      )}

      {/* Confetti overlay anchored across the section */}
      <CardConfettiOverlay ref={confettiRef} />

      {/* Section Header */}
      <div className="mb-10 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-slate-400">
            {isHi ? '04. लाइट्स सरप्राइज़, गिफ़्ट्स और UPI' : '04. Lights Surprise, Gifts & UPI'}
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {isHi ? 'रोशनी का सरप्राइज़ और उपहार बॉक्स' : 'Trigger Light Surprises & Unbox Gifts'}
          </h2>
        </div>
        <p className="max-w-md text-sm leading-relaxed text-slate-300/85">
          {isHi
            ? 'रंगीन लाइट शो चालू करें, 6 रहस्यमयी गिफ़्ट बॉक्स खोलें और नीचे अपना लाइव UPI शगुन लिंक व QR कोड बनाएँ।'
            : 'Launch full-stage light shows, unbox 6 interactive surprise gifts, and share your custom UPI gift link and QR code below.'}
        </p>
      </div>

      {/* Part A: Interactive Lights Surprise Bar */}
      <div className="mb-10 rounded-2xl border border-white/12 bg-[#070e1d]/80 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sun className="h-4 w-4" style={{ color: theme.accent }} />
            <span>{isHi ? 'लाइट्स सरप्राइज़ शो' : 'Instant Lights Surprise Shows'}</span>
          </div>
          {activeShow && (
            <span className="text-xs font-medium" style={{ color: activeShow.colors[0] }}>
              {isHi ? `सक्रिय: ${activeShow.titleHi}` : `Playing: ${activeShow.titleEn}`}
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {LIGHT_SHOW_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleTriggerLightShow(preset)}
              className="group flex cursor-pointer flex-col items-start gap-2 rounded-xl border border-white/12 bg-[#030816]/80 p-4 text-left transition-all hover:border-white/40 hover:bg-white/[0.06]"
            >
              <div className="flex w-full items-center justify-between">
                <div className="flex items-center gap-1">
                  {preset.colors.map((c, idx) => (
                    <span
                      key={idx}
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: c, boxShadow: `0 0 10px ${c}88` }}
                    />
                  ))}
                </div>
                <Zap className="h-3.5 w-3.5 text-slate-400 transition-colors group-hover:text-white" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  {isHi ? preset.titleHi : preset.titleEn}
                </p>
                <p className="mt-0.5 text-xs leading-snug text-slate-400">
                  {isHi ? preset.descHi : preset.descEn}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Part B: 6 Unboxable Surprise Gifts Grid */}
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Gift className="h-4 w-4" style={{ color: theme.accent }} />
            <span>
              {isHi
                ? `सरप्राइज़ गिफ़्ट बॉक्स (${openedIds.length}/${SURPRISE_GIFTS.length} खुले)`
                : `Mystery Surprise Gifts (${openedIds.length}/${SURPRISE_GIFTS.length} opened)`}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {lastGiftNote && (
              <span className="text-xs font-medium" style={{ color: theme.accentSoft }}>
                {lastGiftNote}
              </span>
            )}
            {openedIds.length > 0 && (
              <button
                type="button"
                onClick={handleResealAll}
                className="flex cursor-pointer items-center gap-1 text-xs text-slate-400 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{isHi ? 'फिर से पैक करें' : 'Reseal Gifts'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SURPRISE_GIFTS.map((gift) => {
            const isOpen = openedIds.includes(gift.id);
            return (
              <button
                key={gift.id}
                type="button"
                onClick={() => handleOpenGift(gift)}
                className="group relative flex min-h-[156px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border p-5 text-left transition-all hover:scale-[1.01]"
                style={{
                  borderColor: isOpen ? `${gift.accentHex}99` : 'rgba(255,255,255,0.12)',
                  background: isOpen
                    ? `linear-gradient(145deg, rgba(7,15,34,0.95), ${gift.accentHex}1f)`
                    : 'rgba(6, 12, 26, 0.85)',
                }}
              >
                <div className="flex items-center justify-between">
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15"
                    style={{ backgroundColor: `${gift.accentHex}22` }}
                  >
                    {gift.actionType === 'music' ? (
                      <Music className="h-5 w-5" style={{ color: gift.accentHex }} />
                    ) : isOpen ? (
                      <Sparkles className="h-5 w-5" style={{ color: gift.accentHex }} />
                    ) : (
                      <Gift className="h-5 w-5" style={{ color: gift.accentHex }} />
                    )}
                  </div>
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: isOpen ? gift.accentHex : '#94a3b8' }}
                  >
                    {isOpen
                      ? isHi
                        ? 'खुल गया'
                        : 'Opened'
                      : isHi
                        ? 'टैप करें'
                        : 'Tap to Unbox'}
                  </span>
                </div>

                <div className="mt-4">
                  <h3 className="font-display text-lg font-semibold text-white">
                    {isOpen
                      ? isHi
                        ? gift.revealTitleHi
                        : gift.revealTitleEn
                      : isHi
                        ? gift.labelHi
                        : gift.labelEn}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300/85">
                    {isOpen
                      ? isHi
                        ? gift.revealMsgHi
                        : gift.revealMsgEn
                      : isHi
                        ? 'इस चमकते बॉक्स को खोलकर अपना नया साल सरप्राइज़ पाएँ।'
                        : 'Click to unwrap this holographic surprise gift & trigger stage effects.'}
                  </p>
                </div>

                {!isOpen && (
                  <div className="mt-3 flex items-center gap-1 text-[11px] font-medium text-slate-400 transition-colors group-hover:text-white">
                    <Wand2 className="h-3 w-3" style={{ color: gift.accentHex }} />
                    <span>{isHi ? 'सरप्राइज़ खोलें →' : 'Reveal Surprise →'}</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Part C: Live UPI Payment Link & Scannable QR Code Generator */}
      <UpiPaymentCard theme={theme} lang={lang} year={year} />
    </section>
  );
}
