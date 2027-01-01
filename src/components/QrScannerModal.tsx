import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ExternalLink,
  Gift,
  ImageUp,
  Link2,
  RefreshCw,
  ScanLine,
  Sparkles,
  SwitchCamera,
  X,
} from 'lucide-react';
import {
  getDressById,
  HOLO_THEMES,
  type GreetingCardData,
  type HoloTheme,
  type Language,
  type WishPage,
} from '../types';
import {
  decodeQrFromCanvas,
  decodeQrFromImageFile,
  parseScannedQrPayload,
  type ParsedQrPayload,
} from '../utils/qrCardParser';

interface QrScannerModalProps {
  theme: HoloTheme;
  lang: Language;
  currentCard: GreetingCardData;
  wishPages: WishPage[];
  onClose: () => void;
  onOpenCardPayload: (payload: Extract<ParsedQrPayload, { kind: 'greeting-card' | 'wish-page' }>) => void;
}

type ScanTab = 'camera' | 'upload';
type CameraState = 'idle' | 'starting' | 'active' | 'denied' | 'unavailable';

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export function QrScannerModal({
  theme,
  lang,
  currentCard,
  wishPages,
  onClose,
  onOpenCardPayload,
}: QrScannerModalProps) {
  const isHi = lang === 'hi';
  const [tab, setTab] = useState<ScanTab>('camera');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<CameraState>('idle');
  const [cameraErrorMsg, setCameraErrorMsg] = useState<string>('');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pastedLink, setPastedLink] = useState('');
  const [parsedResult, setParsedResult] = useState<ParsedQrPayload | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Close on Escape and always clean up camera/objectURL resources on unmount
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopCameraStream();
      if (uploadUrlRef.current) {
        URL.revokeObjectURL(uploadUrlRef.current);
      }
    };
  }, [onClose, stopCameraStream]);

  const handleDecodedString = useCallback(
    (rawText: string) => {
      const parsed = parseScannedQrPayload(rawText, wishPages, currentCard);
      stopCameraStream();
      setParsedResult(parsed);
    },
    [wishPages, currentCard, stopCameraStream]
  );

  // Start / manage live camera feed + periodic QR decoding loop
  useEffect(() => {
    if (tab !== 'camera' || parsedResult !== null) {
      stopCameraStream();
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraState('unavailable');
      setCameraErrorMsg(
        isHi
          ? 'इस ब्राउज़र में लाइव कैमरा उपलब्ध नहीं है। QR फ़ोटो अपलोड का उपयोग करें।'
          : 'Live camera is not available in this browser. Switch to QR Image Upload instead.'
      );
      return;
    }

    let cancelled = false;
    let rafTimer: number | null = null;
    let busyDecoding = false;

    const nativeDetector =
      typeof window !== 'undefined' && typeof window.BarcodeDetector === 'function'
        ? (() => {
            try {
              return new window.BarcodeDetector({ formats: ['qr_code'] });
            } catch {
              return null;
            }
          })()
        : null;

    const startCamera = async () => {
      setCameraState('starting');
      setCameraErrorMsg('');

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 960 },
            height: { ideal: 960 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraState('active');

        const scanFrame = async () => {
          if (cancelled || !videoRef.current) return;
          const video = videoRef.current;

          if (!busyDecoding && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
            busyDecoding = true;
            try {
              if (nativeDetector) {
                const codes = await nativeDetector.detect(video);
                const hit = codes.find((c) => c.rawValue && c.rawValue.trim().length > 0);
                if (hit?.rawValue && !cancelled) {
                  handleDecodedString(hit.rawValue);
                  return;
                }
              }

              // Fallback / universal jsQR frame decode
              const targetSize = 520;
              const minDim = Math.min(video.videoWidth, video.videoHeight);
              const sx = Math.round((video.videoWidth - minDim) / 2);
              const sy = Math.round((video.videoHeight - minDim) / 2);
              const canvas = scanCanvasRef.current ?? document.createElement('canvas');
              scanCanvasRef.current = canvas;
              canvas.width = targetSize;
              canvas.height = targetSize;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);
                const text = decodeQrFromCanvas(canvas);
                if (text && !cancelled) {
                  handleDecodedString(text);
                  return;
                }
              }
            } catch {
              // Ignore transient frame read error
            } finally {
              busyDecoding = false;
            }
          }

          if (!cancelled) {
            rafTimer = window.setTimeout(() => {
              void scanFrame();
            }, 140);
          }
        };

        rafTimer = window.setTimeout(() => {
          void scanFrame();
        }, 250);
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          setCameraState('denied');
          setCameraErrorMsg(
            isHi
              ? 'कैमरा अनुमति अस्वीकृत है। ब्राउज़र में अनुमति दें या QR फ़ोटो अपलोड करें।'
              : 'Camera access was denied. Allow permission or upload a QR photo instead.'
          );
        } else {
          setCameraState('unavailable');
          setCameraErrorMsg(
            isHi
              ? 'कैमरा चालू नहीं हो सका। आप QR कार्ड फ़ोटो अपलोड कर सकते हैं।'
              : 'Could not start camera on this device. You can upload a QR card photo instead.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (rafTimer !== null) window.clearTimeout(rafTimer);
      stopCameraStream();
    };
  }, [tab, facingMode, parsedResult, isHi, handleDecodedString, stopCameraStream]);

  const handleQrImageFile = async (file: File) => {
    setUploadBusy(true);
    setUploadError(null);
    if (uploadUrlRef.current) {
      URL.revokeObjectURL(uploadUrlRef.current);
    }
    const preview = URL.createObjectURL(file);
    uploadUrlRef.current = preview;
    setUploadPreviewUrl(preview);

    try {
      const decoded = await decodeQrFromImageFile(file);
      if (!decoded) {
        setUploadError(
          isHi
            ? 'इस फ़ोटो में कोई स्पष्ट QR कोड नहीं मिला। कृपया पूरी QR इमेज अपलोड करें।'
            : 'No readable QR code found in this image. Try a clearer crop of the QR code.'
        );
        return;
      }
      handleDecodedString(decoded);
    } catch {
      setUploadError(
        isHi ? 'फ़ोटो पढ़ने में त्रुटि हुई।' : 'Could not inspect this image file.'
      );
    } finally {
      setUploadBusy(false);
    }
  };

  const handleResetScan = () => {
    setParsedResult(null);
    setUploadError(null);
    if (uploadUrlRef.current) {
      URL.revokeObjectURL(uploadUrlRef.current);
      uploadUrlRef.current = null;
    }
    setUploadPreviewUrl(null);
  };

  const handleInspectPastedLink = () => {
    if (!pastedLink.trim()) return;
    handleDecodedString(pastedLink);
  };

  const renderPreviewCard = (payload: ParsedQrPayload) => {
    if (payload.kind === 'invalid') {
      return (
        <div className="mt-5 rounded-xl border border-rose-400/30 bg-rose-500/10 p-5 text-left">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white">
                {payload.reason === 'unsafe'
                  ? isHi
                    ? 'असुरक्षित लिंक ब्लॉक किया गया'
                    : 'Unsafe QR Payload Blocked'
                  : isHi
                    ? 'अमान्य ग्रीटिंग QR कोड'
                    : 'Unrecognized QR Code'}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {isHi
                  ? 'यह QR कोड मान्य WISHME ग्रीटिंग कार्ड या वेब लिंक नहीं है।'
                  : 'This QR code does not contain a valid WISHME greeting card link.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetScan}
            className="mt-4 flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/[0.06] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/[0.12]"
          >
            <RefreshCw className="h-4 w-4" />
            <span>{isHi ? 'फिर से स्कैन करें' : 'Scan Again'}</span>
          </button>
        </div>
      );
    }

    if (payload.kind === 'external-url') {
      return (
        <div className="mt-5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-5 text-left">
          <div className="flex items-start gap-3">
            <ExternalLink className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white">
                {isHi ? 'बाहरी वेबसाइट लिंक मिला' : 'External Link Detected'}
              </p>
              <p className="mt-1 truncate text-xs font-medium text-amber-200">{payload.hostname}</p>
              <p className="mt-1.5 break-all text-[11px] leading-relaxed text-slate-300/85">
                {payload.rawUrl}
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleResetScan}
              className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/[0.05] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-white/[0.1]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isHi ? 'फिर स्कैन करें' : 'Scan Again'}</span>
            </button>
            <a
              href={payload.rawUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-semibold text-[#02050c] transition-opacity hover:opacity-95"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{isHi ? 'लिंक खोलें' : 'Open Link'}</span>
            </a>
          </div>
        </div>
      );
    }

    const previewTheme = HOLO_THEMES[payload.card.theme] ?? theme;
    const previewDress = getDressById(payload.card.dress);
    const cardIsHi = payload.card.lang === 'hi';

    return (
      <div
        className="mt-5 rounded-2xl border border-white/15 bg-[#040a16] p-5 text-left"
        style={{
          boxShadow: `0 0 42px -16px rgba(${previewTheme.glowRgb}, 0.55)`,
        }}
      >
        {/* Unboxed clean metadata header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: previewTheme.accent }}
            />
            <span className="font-medium text-white">
              {isHi ? previewTheme.labelHi : previewTheme.labelEn}
            </span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>{isHi ? previewDress.labelHi : previewDress.labelEn}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>{cardIsHi ? 'हिंदी' : 'English'}</span>
          </div>
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
        </div>

        <div className="mt-4 border-t border-white/10 pt-4">
          <h4 className="font-display text-2xl font-semibold text-white">
            {payload.kind === 'wish-page' && payload.matchedPage
              ? cardIsHi
                ? payload.matchedPage.titleHi
                : payload.matchedPage.titleEn
              : payload.card.recipient
                ? isHi
                  ? `प्रिय ${payload.card.recipient}`
                  : `For ${payload.card.recipient}`
                : isHi
                  ? 'होलोग्राफिक नव वर्ष कार्ड'
                  : 'Holographic New Year Card'}
          </h4>

          {payload.kind === 'wish-page' && payload.card.recipient && (
            <p className="mt-1 text-xs font-medium" style={{ color: previewTheme.accentSoft }}>
              {isHi ? `प्राप्तकर्ता: ${payload.card.recipient}` : `Recipient: ${payload.card.recipient}`}
            </p>
          )}

          <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-slate-200/90">
            {payload.card.message}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
            {payload.card.sender && (
              <span style={{ color: previewTheme.accentSoft }}>
                {isHi ? `प्रेषक: ${payload.card.sender}` : `From: ${payload.card.sender}`}
              </span>
            )}
            {payload.giftIntro && (
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <Gift className="h-3.5 w-3.5" style={{ color: previewTheme.accent }} />
                <span>
                  {payload.kind === 'wish-page'
                    ? isHi
                      ? 'एनवेलप सरप्राइज़ शामिल'
                      : 'Includes Envelope Reveal'
                    : isHi
                      ? 'गिफ़्ट बॉक्स सरप्राइज़ शामिल'
                      : 'Includes Gift Box Reveal'}
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={handleResetScan}
            className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:border-white/35 hover:bg-white/[0.1]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isHi ? 'दूसरा स्कैन करें' : 'Scan Again'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenCardPayload(payload)}
            className="flex min-h-[44px] flex-[1.35] cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-[#02050c] whitespace-nowrap transition-transform duration-150 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 active:scale-[0.98]"
            style={{ backgroundColor: previewTheme.accent }}
          >
            <Sparkles className="h-4 w-4" />
            <span>{isHi ? 'ग्रीटिंग कार्ड खोलें' : 'Open Greeting Card'}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050c]/88 p-4 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-modal-title"
    >
      <div
        className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/15 bg-[#070e1d] p-5 text-center shadow-2xl sm:p-6"
        style={{
          boxShadow: `0 0 84px -24px rgba(${theme.glowRgb}, 0.55)`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3.5 top-3.5 flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          aria-label={isHi ? 'स्कैनर बंद करें' : 'Close QR scanner'}
        >
          <X className="h-4 w-4" />
        </button>

        <h3 id="qr-scanner-modal-title" className="font-display text-2xl font-semibold text-white">
          {isHi ? 'QR ग्रीटिंग कार्ड स्कैनर' : 'QR Greeting Scanner'}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-300/85">
          {isHi
            ? 'कैमरे से या सेव QR फ़ोटो अपलोड करके कोई भी कार्ड तुरंत खोलें'
            : 'Scan with your camera or upload a saved QR image to open any greeting card'}
        </p>

        {/* Scan Input Mode Tabs */}
        {!parsedResult && (
          <div
            role="tablist"
            aria-label={isHi ? 'स्कैन तरीका चुनें' : 'Select QR scan method'}
            className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#030711] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'camera'}
              onClick={() => {
                setTab('camera');
                setUploadError(null);
              }}
              className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                tab === 'camera'
                  ? 'bg-white/14 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              style={
                tab === 'camera'
                  ? { boxShadow: `0 0 18px -6px rgba(${theme.glowRgb}, 0.65)` }
                  : undefined
              }
            >
              <Camera className="h-3.5 w-3.5" style={{ color: tab === 'camera' ? theme.accent : undefined }} />
              <span>{isHi ? 'लाइव कैमरा' : 'Live Camera'}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'upload'}
              onClick={() => {
                setTab('upload');
                stopCameraStream();
              }}
              className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                tab === 'upload'
                  ? 'bg-white/14 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              style={
                tab === 'upload'
                  ? { boxShadow: `0 0 18px -6px rgba(${theme.glowRgb}, 0.65)` }
                  : undefined
              }
            >
              <ImageUp className="h-3.5 w-3.5" style={{ color: tab === 'upload' ? theme.accent : undefined }} />
              <span>{isHi ? 'QR फ़ोटो अपलोड' : 'Upload QR Image'}</span>
            </button>
          </div>
        )}

        {/* Scanned Result Preview */}
        {parsedResult ? (
          renderPreviewCard(parsedResult)
        ) : tab === 'camera' ? (
          <div className="mt-4">
            <div className="relative mx-auto aspect-square w-full max-w-[290px] overflow-hidden rounded-2xl border border-white/15 bg-[#02050c]">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`h-full w-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
              />

              {/* Animated holographic viewfinder overlay */}
              {cameraState === 'active' && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                  <div className="relative h-52 w-52">
                    <span
                      className="absolute left-0 top-0 h-7 w-7 rounded-tl-lg border-l-[3px] border-t-[3px]"
                      style={{ borderColor: theme.accent }}
                    />
                    <span
                      className="absolute right-0 top-0 h-7 w-7 rounded-tr-lg border-r-[3px] border-t-[3px]"
                      style={{ borderColor: theme.accent }}
                    />
                    <span
                      className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-lg border-b-[3px] border-l-[3px]"
                      style={{ borderColor: theme.accent }}
                    />
                    <span
                      className="absolute bottom-0 right-0 h-7 w-7 rounded-br-lg border-b-[3px] border-r-[3px]"
                      style={{ borderColor: theme.accent }}
                    />
                    <div
                      className="animate-qr-scan-line absolute inset-x-2 top-2 h-0.5 rounded-full"
                      style={{
                        backgroundColor: theme.accentSoft,
                        boxShadow: `0 0 14px rgba(${theme.glowRgb}, 0.95)`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Starting State */}
              {cameraState === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#02050c]/90 p-5">
                  <ScanLine className="h-8 w-8 animate-pulse" style={{ color: theme.accent }} />
                  <p className="text-xs font-medium text-slate-200">
                    {isHi ? 'कैमरा शुरू हो रहा है...' : 'Starting camera...'}
                  </p>
                </div>
              )}

              {/* Denied / Unavailable Fallback */}
              {(cameraState === 'denied' || cameraState === 'unavailable') && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#040914]/95 p-5 text-center">
                  <Camera className="h-8 w-8 text-slate-400" />
                  <p className="text-xs leading-relaxed text-slate-300">{cameraErrorMsg}</p>
                  <button
                    type="button"
                    onClick={() => setTab('upload')}
                    className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-[#02050c] transition-opacity hover:opacity-95"
                    style={{ backgroundColor: theme.accent }}
                  >
                    <ImageUp className="h-3.5 w-3.5" />
                    <span>{isHi ? 'QR फ़ोटो से खोलें' : 'Upload QR Image Instead'}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-white/35 hover:text-white"
              >
                <SwitchCamera className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
                <span>
                  {facingMode === 'environment'
                    ? isHi
                      ? 'फ्रंट कैमरा'
                      : 'Switch to Front'
                    : isHi
                      ? 'बैक कैमरा'
                      : 'Switch to Rear'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('upload')}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-white/35 hover:text-white"
              >
                <ImageUp className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                <span>{isHi ? 'गैलरी से चुनें' : 'Pick from Gallery'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void handleQrImageFile(dropped);
              }}
              className={`flex min-h-[190px] flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 transition-colors ${
                isDragging
                  ? 'border-sky-400 bg-sky-500/10'
                  : 'border-white/20 bg-[#030711] hover:border-white/35'
              }`}
            >
              {uploadPreviewUrl && (
                <img
                  src={uploadPreviewUrl}
                  alt={isHi ? 'अपलोड की गई QR इमेज' : 'Uploaded QR image'}
                  className="mb-3 h-24 w-24 rounded-lg border border-white/15 bg-white object-contain p-1"
                />
              )}

              <p className="text-xs font-medium text-slate-200">
                {uploadBusy
                  ? isHi
                    ? 'QR कोड पढ़ा जा रहा है...'
                    : 'Reading QR code...'
                  : isHi
                    ? 'डाउनलोड किया QR कार्ड या स्क्रीनशॉट चुनें'
                    : 'Choose a downloaded QR card or screenshot'}
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleQrImageFile(file);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadBusy}
                className="mt-3 flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-[#02050c] whitespace-nowrap transition-opacity hover:opacity-95 disabled:opacity-60"
                style={{ backgroundColor: theme.accent }}
              >
                <ImageUp className="h-3.5 w-3.5" />
                <span>{isHi ? 'QR इमेज चुनें' : 'Choose QR Image'}</span>
              </button>

              {uploadError && (
                <p className="mt-3 text-xs leading-relaxed text-rose-300">{uploadError}</p>
              )}
            </div>

            {/* Clean Paste Card Link fallback */}
            <div className="border-t border-white/10 pt-3.5 text-left">
              <label htmlFor="qr-paste-link" className="block text-[11px] font-medium text-slate-400">
                {isHi ? 'या कार्ड लिंक पेस्ट करें' : 'Or paste a greeting card link'}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="relative flex-1">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="qr-paste-link"
                    type="text"
                    value={pastedLink}
                    onChange={(e) => setPastedLink(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleInspectPastedLink();
                    }}
                    placeholder={isHi ? 'https://.../?to=...' : 'https://.../?to=...'}
                    className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#02050c] pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleInspectPastedLink}
                  disabled={!pastedLink.trim()}
                  className="min-h-[44px] cursor-pointer rounded-xl border border-white/20 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-white/[0.12] disabled:opacity-45"
                >
                  {isHi ? 'जाँचें' : 'Preview'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
