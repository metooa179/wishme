import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Sparkles, Hand, X, Zap } from 'lucide-react';
import type { Language } from '../types';

interface WebCamGestureControlProps {
  lang: Language;
  onWaveGesture: () => void;
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
}

export function WebCamGestureControl({
  lang,
  onWaveGesture,
  onSwipeLeft,
  onSwipeRight,
}: WebCamGestureControlProps) {
  const isHi = lang === 'hi';
  const [active, setActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gestureStatus, setGestureStatus] = useState<string>(
    isHi ? 'वेव या स्वाइप करने के लिए तैयार' : 'Ready for wave & swipe'
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const prevFrameDataRef = useRef<Uint8ClampedArray | null>(null);
  const lastActionTimeRef = useRef<number>(0);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setActive(false);
    setGestureStatus(isHi ? 'वेव या स्वाइप करने के लिए तैयार' : 'Ready for wave & swipe');
  }, [isHi]);

  const startCamera = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg(
        isHi
          ? 'इस ब्राउज़र में कैमरा उपलब्ध नहीं है।'
          : 'Camera is not available in this browser.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setActive(true);
      runGestureAnalysis();
    } catch {
      setErrorMsg(
        isHi
          ? 'कैमरा अनुमति अस्वीकृत या उपलब्ध नहीं है।'
          : 'Camera permission denied or unavailable.'
      );
    }
  };

  const runGestureAnalysis = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const w = 120;
    const h = 90;
    canvas.width = w;
    canvas.height = h;

    let frameCount = 0;

    const analyze = () => {
      if (!streamRef.current || video.paused || video.ended) return;

      frameCount++;
      // Analyze every 3rd frame for high performance & low CPU
      if (frameCount % 3 === 0) {
        try {
          ctx.drawImage(video, 0, 0, w, h);
          const imgData = ctx.getImageData(0, 0, w, h);
          const curr = imgData.data;
          const prev = prevFrameDataRef.current;

          if (prev && prev.length === curr.length) {
            let diffSum = 0;
            let motionXWeighted = 0;
            let totalPixels = 0;

            const step = 4; // Sample every 4th pixel for speed
            for (let y = 0; y < h; y += step) {
              for (let x = 0; x < w; x += step) {
                const i = (y * w + x) * 4;
                const rDiff = Math.abs(curr[i] - prev[i]);
                const gDiff = Math.abs(curr[i + 1] - prev[i + 1]);
                const bDiff = Math.abs(curr[i + 2] - prev[i + 2]);
                const delta = (rDiff + gDiff + bDiff) / 3;

                if (delta > 28) {
                  diffSum += delta;
                  motionXWeighted += (x - w / 2) * delta;
                  totalPixels++;
                }
              }
            }

            const now = performance.now();
            if (now - lastActionTimeRef.current > 1200) {
              // Wave gesture: large sudden overall motion
              if (totalPixels > 220 && diffSum > 14000) {
                lastActionTimeRef.current = now;
                setGestureStatus(isHi ? 'वेव डिटेक्ट हुआ! आतिशबाज़ी!' : 'Wave detected! Fireworks!');
                onWaveGesture();
              }
              // Swipe gesture: directional horizontal motion
              else if (Math.abs(motionXWeighted) > 180000 && totalPixels > 110) {
                lastActionTimeRef.current = now;
                if (motionXWeighted > 0) {
                  setGestureStatus(isHi ? 'दाएं स्वाइप! ड्रेस बदलें' : 'Swipe Right! Change Dress');
                  onSwipeRight();
                } else {
                  setGestureStatus(isHi ? 'बाएं स्वाइप! ड्रेस बदलें' : 'Swipe Left! Change Dress');
                  onSwipeLeft();
                }
              }
            }
          }

          // Save current frame for next diff
          prevFrameDataRef.current = new Uint8ClampedArray(curr);
        } catch {
          // Ignore cross-origin or canvas security warnings
        }
      }

      rafRef.current = requestAnimationFrame(analyze);
    };

    rafRef.current = requestAnimationFrame(analyze);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return (
    <div className="relative">
      <video ref={videoRef} className="hidden" playsInline muted />
      <canvas ref={canvasRef} className="hidden" />

      {!active ? (
        <button
          type="button"
          onClick={startCamera}
          className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-400/10 px-3 py-1.5 text-xs font-semibold text-sky-200 whitespace-nowrap transition-all hover:border-sky-400/60 hover:bg-sky-400/20 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          title={isHi ? 'कैमरा वेव और स्वाइप जेस्चर चालू करें' : 'Enable webcam hand wave & swipe gestures'}
        >
          <Hand className="h-3.5 w-3.5 shrink-0 text-sky-400 animate-pulse" />
          <span>{isHi ? 'जेस्चर कंट्रोल' : 'Gesture Control'}</span>
        </button>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-sky-400/40 bg-[#060c1a]/95 px-3 py-1 text-xs text-slate-200 backdrop-blur-md shadow-[0_0_20px_-4px_rgba(56,189,248,0.4)]">
          <div className="flex items-center gap-1.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-sky-500" />
            </span>
            <span className="font-medium text-sky-300">{gestureStatus}</span>
          </div>
          <button
            type="button"
            onClick={stopCamera}
            className="ml-1 cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            title={isHi ? 'जेस्चर बंद करें' : 'Stop gestures'}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="absolute top-full mt-1.5 right-0 z-30 w-64 rounded-xl border border-rose-500/30 bg-[#070e1d]/95 p-2 text-[11px] text-rose-300 shadow-xl backdrop-blur-md">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
