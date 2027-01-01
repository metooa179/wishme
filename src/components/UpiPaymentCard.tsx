import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  IndianRupee,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import QRCode from 'qrcode';
import type { HoloTheme, Language } from '../types';

interface UpiPaymentCardProps {
  theme: HoloTheme;
  lang: Language;
  year: number;
}

interface SavedUpiConfig {
  upiId: string;
  payeeName: string;
  amount: string;
  note: string;
}

const STORAGE_KEY = 'holo-upi-config-v1';
const PRESET_AMOUNTS = ['51', '101', '251', '501', '1100'];
const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

function loadSavedUpi(): SavedUpiConfig {
  if (typeof window === 'undefined') {
    return { upiId: '', payeeName: '', amount: '101', note: 'New Year 2027 Celebration Gift' };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { upiId: '', payeeName: '', amount: '101', note: 'New Year 2027 Celebration Gift' };
    }
    const parsed = JSON.parse(raw) as Partial<SavedUpiConfig>;
    return {
      upiId: typeof parsed.upiId === 'string' ? parsed.upiId : '',
      payeeName: typeof parsed.payeeName === 'string' ? parsed.payeeName : '',
      amount: typeof parsed.amount === 'string' ? parsed.amount : '101',
      note: typeof parsed.note === 'string' ? parsed.note : 'New Year 2027 Celebration Gift',
    };
  } catch {
    return { upiId: '', payeeName: '', amount: '101', note: 'New Year 2027 Celebration Gift' };
  }
}

export function UpiPaymentCard({ theme, lang, year }: UpiPaymentCardProps) {
  const isHi = lang === 'hi';
  const [config, setConfig] = useState<SavedUpiConfig>(() => loadSavedUpi());
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloadMsg, setDownloadMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota issues
    }
  }, [config]);

  useEffect(() => {
    const syncFromStorage = () => setConfig(loadSavedUpi());
    window.addEventListener('holo-upi-updated', syncFromStorage);
    return () => window.removeEventListener('holo-upi-updated', syncFromStorage);
  }, []);

  const trimmedUpi = config.upiId.trim();
  const isValidUpi = UPI_ID_REGEX.test(trimmedUpi);
  const cleanAmount = config.amount.replace(/[^0-9.]/g, '').trim();
  const numericAmount = Number(cleanAmount);
  const hasValidAmount = cleanAmount.length > 0 && Number.isFinite(numericAmount) && numericAmount > 0;

  const upiLink = useMemo(() => {
    if (!isValidUpi) return '';
    const params = new URLSearchParams();
    params.set('pa', trimmedUpi);
    params.set('pn', config.payeeName.trim() || `New Year ${year} Gift`);
    params.set('cu', 'INR');
    if (hasValidAmount) {
      params.set('am', numericAmount.toFixed(2).replace(/\.00$/, ''));
    }
    if (config.note.trim()) {
      params.set('tn', config.note.trim().slice(0, 60));
    }
    return `upi://pay?${params.toString()}`;
  }, [isValidUpi, trimmedUpi, config.payeeName, config.note, hasValidAmount, numericAmount, year]);

  useEffect(() => {
    if (!upiLink) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(upiLink, {
      width: 520,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#040914', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiLink]);

  const handleCopy = async () => {
    if (!upiLink) return;
    try {
      await navigator.clipboard.writeText(upiLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setDownloadMsg(isHi ? 'लिंक कॉपी नहीं हो पाया — ऊपर से चुनें।' : 'Copy failed — select link manually.');
    }
  };

  const handleDownloadQrCard = () => {
    if (!qrDataUrl || !isValidUpi) return;
    const img = new Image();
    img.onload = () => {
      const w = 720;
      const h = 920;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#040914');
      bg.addColorStop(1, '#0c1a34');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 6;
      ctx.strokeRect(26, 26, w - 52, h - 52);

      ctx.fillStyle = '#fde68a';
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        isHi ? `✦ नव वर्ष ${year} · UPI उपहार QR ✦` : `✦ New Year ${year} · UPI Gift QR ✦`,
        w / 2,
        88,
      );

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 36px system-ui, -apple-system, sans-serif';
      ctx.fillText(config.payeeName.trim() || (isHi ? 'उपहार स्वीकारकर्ता' : 'Celebration Host'), w / 2, 146, w - 90);

      // White card behind QR for flawless scanner contrast
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(130, 192, 460, 460, 26);
      ctx.fill();
      ctx.drawImage(img, 152, 214, 416, 416);

      ctx.fillStyle = theme.accent;
      ctx.font = '700 42px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        hasValidAmount ? `₹${numericAmount.toFixed(0)}` : isHi ? 'इच्छानुसार राशि' : 'Any Amount',
        w / 2,
        724,
      );

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 24px ui-monospace, monospace';
      ctx.fillText(trimmedUpi, w / 2, 774, w - 90);

      if (config.note.trim()) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 21px system-ui, -apple-system, sans-serif';
        ctx.fillText(config.note.trim().slice(0, 48), w / 2, 822, w - 90);
      }

      ctx.fillStyle = '#64748b';
      ctx.font = '500 18px system-ui, -apple-system, sans-serif';
      ctx.fillText('GPay · PhonePe · Paytm · BHIM', w / 2, 868);

      c.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `upi-gift-qr-${year}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 1200);
        setDownloadMsg(isHi ? 'UPI QR कार्ड डाउनलोड हो गया!' : 'UPI QR card saved!');
        window.setTimeout(() => setDownloadMsg(null), 2200);
      }, 'image/png');
    };
    img.src = qrDataUrl;
  };

  return (
    <div
      id="upi-payment"
      className="mt-10 rounded-2xl border border-white/15 bg-[#070f21]/85 p-5 sm:p-7"
    >
      <div className="mb-6 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-slate-400">
            <QrCode className="h-3.5 w-3.5" style={{ color: theme.accent }} />
            <span>{isHi ? 'UPI उपहार और शगुन भुगतान' : 'UPI Gift Link & Payment QR'}</span>
          </p>
          <h3 className="mt-1.5 font-display text-2xl font-semibold text-white sm:text-3xl">
            {isHi ? 'तुरंत UPI लिंक और QR कोड बनाएँ' : 'Generate Your UPI Payment Link & QR'}
          </h3>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span>
            {isHi
              ? 'आपके डिवाइस में ही सुरक्षित — GPay, PhonePe, Paytm, BHIM सपोर्ट'
              : 'Saved locally only — works with GPay, PhonePe, Paytm & BHIM'}
          </span>
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
        {/* Form Inputs */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs text-slate-300">
              <span className="font-medium">
                {isHi ? 'आपकी UPI ID *' : 'Your UPI ID *'}
              </span>
              <input
                type="text"
                value={config.upiId}
                onChange={(e) => setConfig((prev) => ({ ...prev, upiId: e.target.value }))}
                placeholder="yourname@upi"
                autoComplete="off"
                className="rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 font-mono text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
              />
              {trimmedUpi.length > 0 && !isValidUpi && (
                <span className="text-[11px] text-rose-400">
                  {isHi ? 'सही UPI ID डालें (उदा. name@okaxis)' : 'Enter a valid UPI ID (e.g. name@okaxis)'}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-slate-300">
              <span className="font-medium">
                {isHi ? 'नाम (Payee Name)' : 'Recipient / Payee Name'}
              </span>
              <input
                type="text"
                value={config.payeeName}
                onChange={(e) => setConfig((prev) => ({ ...prev, payeeName: e.target.value }))}
                placeholder={isHi ? 'उदा. आपका नाम' : 'e.g. Celebration Host'}
                className="rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </label>
          </div>

          {/* Preset Shagun Amounts */}
          <div>
            <p className="mb-2 text-xs font-medium text-slate-300">
              {isHi ? 'शगुन / उपहार राशि (₹ INR)' : 'Gift / Shagun Amount (₹ INR)'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_AMOUNTS.map((amt) => {
                const active = config.amount === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, amount: amt }))}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                      active ? 'text-[#02050c]' : 'border-white/15 bg-white/[0.04] text-slate-200 hover:border-white/40'
                    }`}
                    style={active ? { backgroundColor: theme.accent, borderColor: theme.accent } : undefined}
                  >
                    ₹{amt}
                  </button>
                );
              })}
              <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-black/35 px-2.5 py-1">
                <IndianRupee className="h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  inputMode="decimal"
                  value={config.amount}
                  onChange={(e) => setConfig((prev) => ({ ...prev, amount: e.target.value }))}
                  placeholder={isHi ? 'राशि' : 'Custom'}
                  className="w-20 bg-transparent font-mono text-xs text-white placeholder-slate-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <label className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span className="font-medium">
              {isHi ? 'भुगतान संदेश (Note)' : 'Payment Note'}
            </span>
            <input
              type="text"
              value={config.note}
              maxLength={60}
              onChange={(e) => setConfig((prev) => ({ ...prev, note: e.target.value }))}
              placeholder={isHi ? 'नव वर्ष 2027 शगुन' : 'New Year 2027 Celebration Gift'}
              className="rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </label>

          {/* Direct UPI Deep Link & Copy Controls */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <a
              href={isValidUpi ? upiLink : undefined}
              aria-disabled={!isValidUpi}
              onClick={(e) => {
                if (!isValidUpi) e.preventDefault();
              }}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap transition-opacity ${
                isValidUpi
                  ? 'cursor-pointer text-[#02050c] hover:opacity-95'
                  : 'cursor-not-allowed bg-white/10 text-slate-500'
              }`}
              style={isValidUpi ? { backgroundColor: theme.accent } : undefined}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{isHi ? 'UPI ऐप से भुगतान करें' : 'Open UPI App to Pay'}</span>
            </a>

            <button
              type="button"
              disabled={!isValidUpi}
              onClick={handleCopy}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2.5 text-xs font-semibold text-white whitespace-nowrap hover:border-white/45 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>
                {copied ? (isHi ? 'लिंक कॉपी हुआ!' : 'Link Copied!') : isHi ? 'UPI लिंक कॉपी करें' : 'Copy UPI Link'}
              </span>
            </button>

            <button
              type="button"
              disabled={!qrDataUrl}
              onClick={handleDownloadQrCard}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2.5 text-xs font-semibold text-white whitespace-nowrap hover:border-white/45 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
              <span>{isHi ? 'QR कार्ड डाउनलोड' : 'Download QR'}</span>
            </button>
          </div>

          {upiLink && (
            <p className="break-all rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-mono text-[10px] text-slate-400">
              {upiLink}
            </p>
          )}
          {downloadMsg && (
            <p className="text-xs font-medium" style={{ color: theme.accent }}>
              {downloadMsg}
            </p>
          )}
        </div>

        {/* Live Scannable QR Preview */}
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/12 bg-[#040a18] p-5 text-center lg:col-span-5">
          {qrDataUrl ? (
            <>
              <div className="rounded-2xl bg-white p-3 shadow-2xl">
                <img
                  src={qrDataUrl}
                  alt={isHi ? 'UPI भुगतान QR कोड' : 'UPI payment QR code'}
                  className="h-48 w-48 sm:h-52 sm:w-52"
                />
              </div>
              <p className="mt-4 text-sm font-semibold text-white">
                {config.payeeName.trim() || (isHi ? 'UPI उपहार भुगतान' : 'UPI Gift Payment')}
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-400">{trimmedUpi}</p>
              <p className="mt-2 font-display text-2xl font-semibold" style={{ color: theme.accent }}>
                {hasValidAmount ? `₹${numericAmount.toFixed(0)}` : isHi ? 'इच्छानुसार राशि' : 'Any Amount'}
              </p>
            </>
          ) : (
            <div className="flex h-60 flex-col items-center justify-center gap-3 px-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04]">
                <QrCode className="h-8 w-8 text-slate-500" />
              </div>
              <p className="text-sm font-medium text-white">
                {isHi ? 'QR कोड देखने के लिए UPI ID दर्ज करें' : 'Enter your UPI ID to generate live QR'}
              </p>
              <p className="max-w-xs text-xs text-slate-400">
                {isHi
                  ? 'उदाहरण: name@okhdfcbank या mobile@ybl — तुरंत स्कैन करने योग्य QR बनेगा।'
                  : 'Example: name@okhdfcbank or mobile@ybl — instant scannable QR appears here.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
