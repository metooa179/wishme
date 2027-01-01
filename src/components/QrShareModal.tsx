import { useEffect, useState } from 'react';
import { Check, Download, Link2, Sparkles, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { HoloTheme, Language } from '../types';

type QrFrameStyle = 'prism' | 'arch' | 'neon' | 'minimal';

interface FrameOption {
  id: QrFrameStyle;
  labelEn: string;
  labelHi: string;
}

const FRAME_OPTIONS: FrameOption[] = [
  { id: 'prism', labelEn: 'Prism Halo', labelHi: 'प्रिज़्म हेलो' },
  { id: 'arch', labelEn: 'Royal Corner', labelHi: 'रॉयल बॉर्डर' },
  { id: 'neon', labelEn: 'Cyber Pulse', labelHi: 'निऑन पल्स' },
  { id: 'minimal', labelEn: 'Starlight', labelHi: 'स्टारलाइट' },
];

interface QrShareModalProps {
  url: string;
  theme: HoloTheme;
  year: number;
  recipient: string;
  sender: string;
  lang: Language;
  onClose: () => void;
  onCelebrate: () => void;
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const inner = r * 0.3;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : inner;
    const ang = (i * Math.PI) / 4;
    const x = cx + Math.cos(ang) * rad;
    const y = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

export function QrShareModal({
  url,
  theme,
  year,
  recipient,
  sender,
  lang,
  onClose,
  onCelebrate,
}: QrShareModalProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [frameStyle, setFrameStyle] = useState<QrFrameStyle>('prism');
  const [downloading, setDownloading] = useState(false);

  const isHi = lang === 'hi';

  useEffect(() => {
    let active = true;
    setError(false);
    QRCode.toDataURL(url, {
      width: 640,
      margin: 3,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#040914',
        light: '#ffffff',
      },
    })
      .then((generated) => {
        if (active) setDataUrl(generated);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [url]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleDownloadQr = async () => {
    if (!dataUrl) return;
    setDownloading(true);
    try {
      const width = 800;
      const height = 980;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Obsidian backdrop + soft ambient theme bloom
      ctx.fillStyle = '#02050c';
      ctx.fillRect(0, 0, width, height);

      const bloom = ctx.createRadialGradient(width / 2, 460, 40, width / 2, 460, 460);
      bloom.addColorStop(0, `rgba(${theme.glowRgb}, 0.28)`);
      bloom.addColorStop(0.55, `rgba(${theme.secondaryRgb}, 0.1)`);
      bloom.addColorStop(1, 'rgba(2, 5, 12, 0)');
      ctx.fillStyle = bloom;
      ctx.fillRect(0, 0, width, height);

      // Frame container coordinates
      const fx = 100;
      const fy = 150;
      const fw = 600;
      const fh = 600;

      // Draw selected holographic frame around the QR card
      ctx.save();
      if (frameStyle === 'prism') {
        const grad = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
        grad.addColorStop(0, theme.accent);
        grad.addColorStop(0.5, theme.secondary);
        grad.addColorStop(1, theme.accentSoft);
        ctx.shadowColor = `rgba(${theme.glowRgb}, 0.7)`;
        ctx.shadowBlur = 32;
        ctx.strokeStyle = grad;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.roundRect(fx, fy, fw, fh, 36);
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(fx + 14, fy + 14, fw - 28, fh - 28, 26);
        ctx.stroke();
      } else if (frameStyle === 'arch') {
        ctx.strokeStyle = `rgba(${theme.glowRgb}, 0.65)`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(fx + 8, fy + 8, fw - 16, fh - 16, 22);
        ctx.stroke();

        // Ornate corner brackets
        const len = 62;
        ctx.strokeStyle = theme.accentSoft;
        ctx.lineWidth = 5;
        ctx.shadowColor = `rgba(${theme.glowRgb}, 0.85)`;
        ctx.shadowBlur = 18;
        const corners: Array<[number, number, number, number]> = [
          [fx, fy, 1, 1],
          [fx + fw, fy, -1, 1],
          [fx, fy + fh, 1, -1],
          [fx + fw, fy + fh, -1, -1],
        ];
        for (const [cx, cy, dx, dy] of corners) {
          ctx.beginPath();
          ctx.moveTo(cx, cy + dy * len);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx + dx * len, cy);
          ctx.stroke();
        }
      } else if (frameStyle === 'neon') {
        ctx.shadowColor = `rgba(${theme.glowRgb}, 0.95)`;
        ctx.shadowBlur = 42;
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.roundRect(fx, fy, fw, fh, 30);
        ctx.stroke();

        ctx.shadowColor = `rgba(${theme.secondaryRgb}, 0.9)`;
        ctx.shadowBlur = 24;
        ctx.strokeStyle = theme.secondary;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(fx - 12, fy - 12, fw + 24, fh + 24, 38);
        ctx.stroke();
      } else {
        // minimal starlight
        ctx.strokeStyle = `rgba(${theme.glowRgb}, 0.32)`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(fx + 10, fy + 10, fw - 20, fh - 20, 32);
        ctx.stroke();

        ctx.fillStyle = theme.accentSoft;
        ctx.shadowColor = `rgba(${theme.glowRgb}, 0.9)`;
        ctx.shadowBlur = 18;
        drawFourPointStar(ctx, fx + 24, fy + 24, 18);
        drawFourPointStar(ctx, fx + fw - 24, fy + 24, 14);
        drawFourPointStar(ctx, fx + 24, fy + fh - 24, 14);
        drawFourPointStar(ctx, fx + fw - 24, fy + fh - 24, 18);
      }
      ctx.restore();

      // White high-contrast quiet zone around QR code
      const pad = 44;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(fx + pad, fy + pad, fw - pad * 2, fh - pad * 2, 24);
      ctx.fill();

      const img = new Image();
      const loaded = await new Promise<boolean>((resolve) => {
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = dataUrl;
      });
      if (loaded) {
        const innerPad = pad + 18;
        ctx.drawImage(img, fx + innerPad, fy + innerPad, fw - innerPad * 2, fh - innerPad * 2);
      }

      // Header text
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f0f7ff';
      ctx.font = '600 44px "Cormorant Garamond", "Noto Sans Devanagari", Georgia, serif';
      const title = recipient.trim()
        ? isHi
          ? `प्रिय ${recipient.trim()}`
          : `For ${recipient.trim()}`
        : isHi
          ? `नव वर्ष ${year}`
          : `Happy New Year ${year}`;
      ctx.fillText(title, width / 2, 92, width - 120);

      // Footer caption
      ctx.fillStyle = '#cbe2fb';
      ctx.font = '400 24px "Outfit", "Noto Sans Devanagari", sans-serif';
      ctx.fillText(
        isHi ? 'स्कैन करें और होलोग्राफिक कार्ड खोलें' : 'Scan to open live holographic card',
        width / 2,
        828
      );

      if (sender.trim()) {
        ctx.fillStyle = theme.accentSoft;
        ctx.font = '500 24px "Outfit", "Noto Sans Devanagari", sans-serif';
        ctx.fillText(
          isHi ? `सप्रेम, ${sender.trim()}` : `With warm wishes, ${sender.trim()}`,
          width / 2,
          878
        );
      }

      const framedUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const safeName = (recipient.trim() || 'new-year').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      link.download = `holographic-qr-${year}-${frameStyle}-${safeName}.png`;
      link.href = framedUrl;
      link.click();
      onCelebrate();
    } finally {
      setDownloading(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback silent acknowledgment
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2400);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050c]/85 p-4 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div
        className="relative w-full max-w-sm rounded-2xl border border-white/15 bg-[#070e1d] p-6 text-center shadow-2xl"
        style={{
          boxShadow: `0 0 80px -24px rgba(${theme.glowRgb}, 0.5)`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          aria-label={isHi ? 'बंद करें' : 'Close QR modal'}
        >
          <X className="h-4 w-4" />
        </button>

        <h3 id="qr-modal-title" className="font-display text-2xl font-semibold text-white">
          {isHi ? 'स्कैन करें और कार्ड खोलें' : 'Scan to Open Card'}
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300/85">
          {recipient.trim()
            ? isHi
              ? `${recipient.trim()} के लिए होलोग्राफिक नव वर्ष ${year} कार्ड`
              : `Holographic New Year ${year} card for ${recipient.trim()}`
            : isHi
              ? `किसी भी फ़ोन कैमरे से स्कैन करके यह कार्ड तुरंत खोलें`
              : `Point any phone camera to open this holographic card instantly`}
        </p>

        {/* Glowing Holographic Frame Wrapper around the High-Contrast QR Card */}
        <div className="relative mx-auto mt-5 flex w-fit items-center justify-center">
          {/* Outer frame layer based on selected style */}
          {frameStyle === 'prism' && (
            <div
              className="rounded-[26px] p-[3px]"
              style={{
                background: `linear-gradient(135deg, ${theme.accent}, ${theme.secondary}, ${theme.accentSoft})`,
                boxShadow: `0 0 38px -6px rgba(${theme.glowRgb}, 0.72), 0 0 18px -4px rgba(${theme.secondaryRgb}, 0.45)`,
              }}
            >
              <div className="rounded-[23px] bg-[#070e1d] p-2">
                <div className="rounded-[18px] border border-white/20 p-1.5">
                  <div className="flex aspect-square w-52 items-center justify-center overflow-hidden rounded-xl bg-white p-2.5">
                    {error ? (
                      <p className="px-4 text-xs text-slate-600">
                        {isHi
                          ? 'QR कोड बनाने में समस्या आई। कृपया लिंक कॉपी करके भेजें।'
                          : 'Could not generate QR code. Please use Copy Link instead.'}
                      </p>
                    ) : dataUrl ? (
                      <img
                        src={dataUrl}
                        alt={isHi ? 'होलोग्राफिक ग्रीटिंग कार्ड QR कोड' : 'QR code for holographic greeting card'}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <p className="text-xs text-slate-500">
                        {isHi ? 'QR तैयार हो रहा है...' : 'Generating QR...'}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {frameStyle === 'arch' && (
            <div
              className="relative rounded-2xl border p-4"
              style={{
                borderColor: `rgba(${theme.glowRgb}, 0.45)`,
                boxShadow: `0 0 34px -8px rgba(${theme.glowRgb}, 0.55)`,
              }}
            >
              {/* Ornate glowing corner brackets */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -left-0.5 -top-0.5 h-6 w-6 rounded-tl-xl border-l-[3px] border-t-[3px]"
                style={{ borderColor: theme.accentSoft, boxShadow: `-4px -4px 14px -4px rgba(${theme.glowRgb}, 0.8)` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-0.5 -top-0.5 h-6 w-6 rounded-tr-xl border-r-[3px] border-t-[3px]"
                style={{ borderColor: theme.accentSoft, boxShadow: `4px -4px 14px -4px rgba(${theme.glowRgb}, 0.8)` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-[3px] border-l-[3px]"
                style={{ borderColor: theme.accentSoft, boxShadow: `-4px 4px 14px -4px rgba(${theme.glowRgb}, 0.8)` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-xl border-b-[3px] border-r-[3px]"
                style={{ borderColor: theme.accentSoft, boxShadow: `4px 4px 14px -4px rgba(${theme.glowRgb}, 0.8)` }}
              />
              <div className="flex aspect-square w-52 items-center justify-center overflow-hidden rounded-xl bg-white p-2.5">
                {error ? (
                  <p className="px-4 text-xs text-slate-600">
                    {isHi
                      ? 'QR कोड बनाने में समस्या आई। कृपया लिंक कॉपी करके भेजें।'
                      : 'Could not generate QR code. Please use Copy Link instead.'}
                  </p>
                ) : dataUrl ? (
                  <img
                    src={dataUrl}
                    alt={isHi ? 'होलोग्राफिक ग्रीटिंग कार्ड QR कोड' : 'QR code for holographic greeting card'}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <p className="text-xs text-slate-500">
                    {isHi ? 'QR तैयार हो रहा है...' : 'Generating QR...'}
                  </p>
                )}
              </div>
            </div>
          )}

          {frameStyle === 'neon' && (
            <div
              className="rounded-[28px] border-2 p-1.5"
              style={{
                borderColor: theme.secondary,
                boxShadow: `0 0 28px -2px rgba(${theme.secondaryRgb}, 0.65), inset 0 0 18px -4px rgba(${theme.secondaryRgb}, 0.45)`,
              }}
            >
              <div
                className="rounded-[22px] border-2 p-2.5"
                style={{
                  borderColor: theme.accent,
                  boxShadow: `0 0 26px -2px rgba(${theme.glowRgb}, 0.85), inset 0 0 14px -2px rgba(${theme.glowRgb}, 0.45)`,
                }}
              >
                <div className="flex aspect-square w-52 items-center justify-center overflow-hidden rounded-xl bg-white p-2.5">
                  {error ? (
                    <p className="px-4 text-xs text-slate-600">
                      {isHi
                        ? 'QR कोड बनाने में समस्या आई। कृपया लिंक कॉपी करके भेजें।'
                        : 'Could not generate QR code. Please use Copy Link instead.'}
                    </p>
                  ) : dataUrl ? (
                    <img
                      src={dataUrl}
                      alt={isHi ? 'होलोग्राफिक ग्रीटिंग कार्ड QR कोड' : 'QR code for holographic greeting card'}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <p className="text-xs text-slate-500">
                      {isHi ? 'QR तैयार हो रहा है...' : 'Generating QR...'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {frameStyle === 'minimal' && (
            <div
              className="relative rounded-3xl border p-3.5"
              style={{
                borderColor: `rgba(${theme.glowRgb}, 0.35)`,
                background: `radial-gradient(circle at center, rgba(${theme.glowRgb}, 0.22), rgba(2,5,12,0) 75%)`,
                boxShadow: `0 0 44px -10px rgba(${theme.glowRgb}, 0.55)`,
              }}
            >
              <Sparkles
                aria-hidden="true"
                className="pointer-events-none absolute -left-2 -top-2 h-5 w-5"
                style={{ color: theme.accentSoft, filter: `drop-shadow(0 0 8px rgba(${theme.glowRgb}, 0.9))` }}
              />
              <Sparkles
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-2 -right-2 h-5 w-5"
                style={{ color: theme.secondary, filter: `drop-shadow(0 0 8px rgba(${theme.secondaryRgb}, 0.9))` }}
              />
              <div className="flex aspect-square w-52 items-center justify-center overflow-hidden rounded-2xl bg-white p-2.5">
                {error ? (
                  <p className="px-4 text-xs text-slate-600">
                    {isHi
                      ? 'QR कोड बनाने में समस्या आई। कृपया लिंक कॉपी करके भेजें।'
                      : 'Could not generate QR code. Please use Copy Link instead.'}
                  </p>
                ) : dataUrl ? (
                  <img
                    src={dataUrl}
                    alt={isHi ? 'होलोग्राफिक ग्रीटिंग कार्ड QR कोड' : 'QR code for holographic greeting card'}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <p className="text-xs text-slate-500">
                    {isHi ? 'QR तैयार हो रहा है...' : 'Generating QR...'}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Holographic Frame Style Selector */}
        <div
          className="mt-5 grid grid-cols-2 gap-1.5"
          role="group"
          aria-label={isHi ? 'फ्रेम शैली चुनें' : 'Select holographic frame style'}
        >
          {FRAME_OPTIONS.map((opt) => {
            const active = frameStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFrameStyle(opt.id)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                  active
                    ? 'border-white/45 bg-white/14 text-white'
                    : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200'
                }`}
                style={
                  active
                    ? { boxShadow: `0 0 18px -6px rgba(${theme.glowRgb}, 0.7)` }
                    : undefined
                }
              >
                {isHi ? opt.labelHi : opt.labelEn}
              </button>
            );
          })}
        </div>

        {sender.trim() && (
          <p className="mt-3 text-xs font-medium" style={{ color: theme.accentSoft }}>
            {isHi ? `सप्रेम, ${sender.trim()}` : `With warm wishes, ${sender.trim()}`}
          </p>
        )}

        <div className="mt-4 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadQr}
            disabled={!dataUrl || downloading}
            className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-[#02050c] whitespace-nowrap transition-transform duration-150 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 active:scale-[0.98] disabled:opacity-50"
            style={{ backgroundColor: theme.accent }}
          >
            <Download className="h-4 w-4" />
            <span>
              {downloading
                ? isHi
                  ? 'तैयार...'
                  : 'Saving...'
                : isHi
                  ? 'QR डाउनलोड'
                  : 'Download QR'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-white whitespace-nowrap transition-colors hover:border-white/35 hover:bg-white/[0.09] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Link2 className="h-4 w-4" />}
            <span>{copied ? (isHi ? 'कॉपी हुआ!' : 'Copied!') : isHi ? 'लिंक कॉपी' : 'Copy Link'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
