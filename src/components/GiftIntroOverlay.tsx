import { useState } from 'react';
import { Gift, Sparkles } from 'lucide-react';
import type { HoloTheme, Language } from '../types';

interface GiftIntroOverlayProps {
  theme: HoloTheme;
  year: number;
  recipient: string;
  sender: string;
  lang: Language;
  mode?: 'capsule' | 'envelope';
  pageTitle?: string;
  subtitle?: string;
  onUnlock: () => void;
}

/**
 * Cinematic holographic surprise capsule or celebratory gift envelope reveal.
 * Capsule mode runs for `?gift=1` links; envelope mode runs automatically for personalized
 * `?page=<slug>` wish links unless `gift=0`.
 */
export function GiftIntroOverlay({
  theme,
  year,
  recipient,
  sender,
  lang,
  mode = 'capsule',
  pageTitle,
  subtitle,
  onUnlock,
}: GiftIntroOverlayProps) {
  const [opening, setOpening] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const isHi = lang === 'hi';

  const handleOpen = () => {
    if (opening || unlocking) return;
    if (mode === 'envelope') {
      setOpening(true);
      window.setTimeout(() => {
        setUnlocking(true);
        onUnlock();
      }, 620);
      return;
    }
    setUnlocking(true);
    onUnlock();
  };

  if (mode === 'envelope') {
    const recipientLabel = recipient.trim();
    const displayTitle =
      pageTitle?.trim() ||
      (recipientLabel
        ? isHi
          ? `${recipientLabel} के लिए विशेष शुभकामनाएँ`
          : `A Special Wish for ${recipientLabel}`
        : isHi
          ? `नव वर्ष ${year} का शुभकामना पत्र`
          : `New Year ${year} Wish Envelope`);

    const displaySub =
      subtitle?.trim() ||
      (isHi
        ? 'अपना व्यक्तिगत नव वर्ष कार्ड, संगीत और आतिशबाज़ी खोलने के लिए सील पर टैप करें।'
        : 'Tap the wax seal to open your personalized greeting, music, and fireworks.');

    return (
      <div
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#02050c]/96 px-5 text-center backdrop-blur-md transition-opacity duration-700 ${
          unlocking ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        {/* Ambient radial celebration glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[580px] w-[580px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
          style={{
            background: `radial-gradient(circle, rgba(${theme.glowRgb}, 0.34) 0%, rgba(${theme.secondaryRgb}, 0.14) 48%, rgba(2,5,12,0) 76%)`,
          }}
        />

        {/* Sender eyebrow */}
        <p className="relative mb-5 text-xs font-medium tracking-wider uppercase text-slate-300/90">
          {sender.trim()
            ? isHi
              ? `${sender.trim()} की ओर से`
              : `Sent with warmth by ${sender.trim()}`
            : isHi
              ? `होलोग्राफिक नव वर्ष ${year}`
              : `Holographic New Year ${year}`}
        </p>

        {/* Interactive 3D Envelope */}
        <button
          type="button"
          onClick={handleOpen}
          aria-label={isHi ? 'शुभकामना लिफाफा खोलें' : 'Open wish envelope'}
          className="group relative mx-auto w-full max-w-[360px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
          style={{ perspective: '1200px' }}
        >
          {/* Envelope body */}
          <div
            className="relative h-[228px] w-full overflow-visible rounded-2xl border transition-transform duration-300 group-hover:scale-[1.02] sm:h-[246px]"
            style={{
              background: `linear-gradient(155deg, rgba(12,20,40,0.96) 0%, rgba(5,9,20,0.98) 100%)`,
              borderColor: `rgba(${theme.glowRgb}, 0.55)`,
              boxShadow: `0 28px 70px -18px rgba(${theme.glowRgb}, 0.55), inset 0 1px 0 rgba(255,255,255,0.16)`,
            }}
          >
            {/* Emerging greeting card */}
            <div
              className="pointer-events-none absolute inset-x-4 top-3 bottom-3 flex flex-col items-center justify-center rounded-xl border border-white/25 px-5 py-4 text-center transition-all duration-500"
              style={{
                background: `linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(${theme.glowRgb}, 0.16) 100%)`,
                transform: opening ? 'translateY(-76px) scale(1.02)' : 'translateY(0px) scale(0.96)',
                opacity: opening ? 1 : 0.35,
                boxShadow: opening ? `0 18px 40px -10px rgba(${theme.glowRgb}, 0.5)` : 'none',
                backdropFilter: 'blur(8px)',
              }}
            >
              <Sparkles className="mb-1.5 h-5 w-5" style={{ color: theme.accentSoft }} />
              <p className="font-display text-2xl font-semibold text-white">
                {recipientLabel || `${year}`}
              </p>
              <p className="mt-1 line-clamp-2 text-[11px] text-slate-200/90">
                {isHi ? `नव वर्ष ${year} की हार्दिक शुभकामनाएँ` : `Happy New Year ${year}`}
              </p>
            </div>

            {/* Inner triangular envelope pocket sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
            >
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(to top right, rgba(${theme.glowRgb}, 0.18) 0%, transparent 48%)`,
                  clipPath: 'polygon(0 0, 50% 56%, 0 100%)',
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(to top left, rgba(${theme.secondaryRgb}, 0.18) 0%, transparent 48%)`,
                  clipPath: 'polygon(100% 0, 50% 56%, 100% 100%)',
                }}
              />
              <div
                className="absolute inset-0 border-t border-white/10"
                style={{
                  background: 'linear-gradient(180deg, rgba(16,26,52,0.92) 0%, rgba(7,12,26,0.98) 100%)',
                  clipPath: 'polygon(0 100%, 50% 48%, 100% 100%)',
                }}
              />
            </div>

            {/* Animated top flap */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[58%] origin-top rounded-t-2xl transition-transform duration-500 ease-out"
              style={{
                background: `linear-gradient(180deg, rgba(${theme.glowRgb}, 0.28) 0%, rgba(10,18,36,0.98) 88%)`,
                borderTop: `1px solid rgba(${theme.glowRgb}, 0.75)`,
                clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
                transform: opening ? 'rotateX(175deg)' : 'rotateX(0deg)',
                zIndex: opening ? 1 : 20,
              }}
            />

            {/* Recipient nameplate on lower pocket */}
            <div
              className={`pointer-events-none absolute inset-x-4 bottom-4 z-10 transition-opacity duration-300 ${
                opening ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-slate-400">
                {isHi ? 'प्राप्तकर्ता' : 'Addressed To'}
              </p>
              <p className="mt-0.5 truncate font-display text-2xl font-semibold text-white">
                {recipientLabel || (isHi ? 'प्रिय मित्र' : 'Special Guest')}
              </p>
            </div>

            {/* Center glowing wax/holo seal */}
            <span
              aria-hidden="true"
              className={`absolute left-1/2 top-[48%] z-30 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white/60 text-[#02050c] transition-all duration-300 group-hover:scale-110 ${
                opening ? 'scale-50 opacity-0' : 'scale-100 opacity-100'
              }`}
              style={{
                background: `radial-gradient(circle at 35% 30%, #ffffff 0%, ${theme.accentSoft} 32%, ${theme.accent} 100%)`,
                boxShadow: `0 0 34px rgba(${theme.glowRgb}, 0.75), 0 6px 18px rgba(0,0,0,0.45)`,
              }}
            >
              <Gift className="h-7 w-7 text-[#041024]" />
            </span>
          </div>
        </button>

        {/* Copy & direct open button */}
        <div className="relative mt-9 max-w-md space-y-2.5">
          <h2 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {displayTitle}
          </h2>
          <p className="text-sm leading-relaxed text-slate-300/85">{displaySub}</p>

          <div className="pt-3">
            <button
              type="button"
              onClick={handleOpen}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-7 py-3 text-sm font-semibold text-[#02050c] whitespace-nowrap transition-transform duration-150 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 active:scale-95"
              style={{
                backgroundColor: theme.accent,
                boxShadow: `0 0 36px -4px rgba(${theme.glowRgb}, 0.65)`,
              }}
            >
              <Sparkles className="h-4 w-4" />
              <span>{opening ? (isHi ? 'खुल रहा है...' : 'Opening...') : isHi ? 'लिफाफा खोलें' : 'Open Envelope'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#02050c] px-6 text-center transition-opacity duration-700 ${
        unlocking ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Ambient midnight halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
        style={{
          background: `radial-gradient(circle, rgba(${theme.glowRgb}, 0.28) 0%, rgba(${theme.secondaryRgb}, 0.12) 45%, rgba(2,5,12,0) 75%)`,
        }}
      />

      {/* Laser horizontal unlock sweep */}
      {unlocking && (
        <div
          aria-hidden="true"
          className="animate-holo-sweep pointer-events-none absolute inset-x-0 top-0 h-32"
          style={{
            background: `linear-gradient(to bottom, transparent, rgba(${theme.glowRgb}, 0.65), #ffffff, rgba(${theme.secondaryRgb}, 0.55), transparent)`,
          }}
        />
      )}

      {/* Glowing interactive holographic gift capsule */}
      <button
        type="button"
        onClick={handleOpen}
        className="group relative flex h-44 w-44 cursor-pointer items-center justify-center rounded-full transition-transform duration-300 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400 active:scale-95 sm:h-52 sm:w-52"
        aria-label={isHi ? 'सरप्राइज़ गिफ़्ट खोलें' : 'Open surprise gift'}
      >
        {/* Outer rotating orbit ring */}
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full border border-dashed transition-transform duration-700 group-hover:rotate-45"
          style={{
            borderColor: `rgba(${theme.glowRgb}, 0.65)`,
            animation: 'spin 14s linear infinite',
          }}
        />
        {/* Inner glowing halo */}
        <span
          aria-hidden="true"
          className="animate-ring-pulse absolute left-1/2 top-1/2 h-[82%] w-[82%] rounded-full border"
          style={{
            borderColor: `rgba(${theme.secondaryRgb}, 0.7)`,
            boxShadow: `0 0 60px rgba(${theme.glowRgb}, 0.45), inset 0 0 36px rgba(${theme.glowRgb}, 0.25)`,
          }}
        />
        <span
          className="relative flex h-24 w-24 items-center justify-center rounded-full border border-white/25 bg-[#071022]/90 backdrop-blur-md"
          style={{
            boxShadow: `0 0 40px rgba(${theme.glowRgb}, 0.5)`,
          }}
        >
          <Gift className="h-11 w-11 transition-transform duration-300 group-hover:scale-110" style={{ color: theme.accentSoft }} />
        </span>
      </button>

      <div className="relative mt-10 max-w-md space-y-3">
        <p className="text-xs font-medium tracking-wide text-slate-400">
          {sender.trim()
            ? isHi
              ? `${sender.trim()} की ओर से खास उपहार`
              : `A special surprise from ${sender.trim()}`
            : isHi
              ? `होलोग्राफिक नव वर्ष ${year}`
              : `Holographic New Year ${year}`}
        </p>

        <h2 className="font-display text-4xl font-semibold tracking-tight text-white sm:text-5xl">
          {recipient.trim()
            ? isHi
              ? `${recipient.trim()}, तैयार हैं?`
              : `For ${recipient.trim()}`
            : isHi
              ? `नव वर्ष ${year} का सरप्राइज़`
              : `Open Your ${year} Surprise`}
        </h2>

        <p className="text-sm leading-relaxed text-slate-300/85">
          {isHi
            ? 'होलोग्राम, आतिशबाज़ी और संगीत शुरू करने के लिए टैप करें।'
            : 'Tap to power up the hologram, launch sky fireworks, and start the celebration music.'}
        </p>

        <div className="pt-4">
          <button
            type="button"
            onClick={handleOpen}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-7 py-3 text-sm font-semibold text-[#02050c] whitespace-nowrap transition-transform duration-150 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 active:scale-95"
            style={{
              backgroundColor: theme.accent,
              boxShadow: `0 0 36px -4px rgba(${theme.glowRgb}, 0.65)`,
            }}
          >
            <Sparkles className="h-4 w-4" />
            <span>{isHi ? 'सरप्राइज़ खोलें' : 'Unlock 2027 Surprise'}</span>
          </button>
        </div>
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
