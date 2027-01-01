import { useEffect, useRef } from 'react';
import { musicEngine } from '../audio/musicEngine';
import { NEON_BORDER_COLORS, type HoloTheme, type NeonBorderColor } from '../types';

interface CircularSpectrumProps {
  theme: HoloTheme;
  borderColor?: NeonBorderColor;
  isPlaying: boolean;
  speakingEnergy?: number;
  enabled: boolean;
  speed?: number;
}

const BAR_COUNT = 72; // 36 mirrored symmetrically for balanced holographic geometry

function sampleMirroredBin(bars: number[], index: number): number {
  const half = BAR_COUNT / 2;
  const distFromBottom = index < half ? index : BAR_COUNT - 1 - index;
  const t = distFromBottom / Math.max(1, half - 1);
  const srcPos = t * Math.max(0, bars.length - 1);
  const i0 = Math.floor(srcPos);
  const i1 = Math.min(bars.length - 1, i0 + 1);
  const frac = srcPos - i0;
  return bars[i0] * (1 - frac) + bars[i1] * frac;
}

/**
 * High-DPI Canvas 2D circular frequency spectrum visualizer framing the holographic
 * stage border. Drives smooth 60fps FFT bars, inner bass ring, and falling peak sparks
 * directly inside rAF with zero React re-renders.
 */
export function CircularSpectrum({
  theme,
  borderColor = 'theme',
  isPlaying,
  speakingEnergy = 0,
  enabled,
  speed = 1,
}: CircularSpectrumProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef(theme);
  const borderColorRef = useRef(borderColor);
  const playingRef = useRef(isPlaying);
  const speakingRef = useRef(speakingEnergy);
  const enabledRef = useRef(enabled);
  const speedRef = useRef(speed);

  themeRef.current = theme;
  borderColorRef.current = borderColor;
  playingRef.current = isPlaying;
  speakingRef.current = speakingEnergy;
  enabledRef.current = enabled;
  speedRef.current = speed;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const smoothValues = new Float32Array(BAR_COUNT);
    const peakValues = new Float32Array(BAR_COUNT);
    let smoothBass = 0;
    let phase = 0;
    let rotation = 0;
    let rafId = 0;

    const render = () => {
      const active = enabledRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;

      if (w > 0 && h > 0) {
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        if (active) {
          const spd = Math.max(0.25, Math.min(2.5, speedRef.current));
          phase += prefersReduced ? 0.01 : 0.028 * spd;
          if (!prefersReduced) {
            rotation += 0.0018 * spd;
          }

          const t = themeRef.current;
          const borderPreset = NEON_BORDER_COLORS.find((c) => c.id === borderColorRef.current);
          const primaryRgb = borderPreset?.primaryRgb ?? t.glowRgb;
          const secondaryRgb = borderPreset?.secondaryRgb ?? t.secondaryRgb;
          const playing = playingRef.current;
          const speaking = speakingRef.current;

          const { bars, energy } = playing
            ? musicEngine.getVisualizerData()
            : { bars: [] as number[], energy: 0 };

          const bassRaw = playing
            ? Math.min(
                1,
                Math.max(
                  energy * 1.15,
                  bars.length >= 4 ? (bars[0] + bars[1] + bars[2] + bars[3]) * 0.3 : 0
                )
              )
            : 0;
          const combinedBass = Math.max(bassRaw, speaking * 0.92);
          smoothBass += (combinedBass - smoothBass) * (combinedBass > smoothBass ? 0.34 : 0.08);

          const cx = w * 0.5;
          const cy = h * 0.5;
          const minDim = Math.min(w, h);
          const baseRadius = minDim * 0.405 + smoothBass * 4;
          const maxBarLen = minDim * 0.064;

          // Subtle rotating ambient baseline ring echoing the holographic emitter
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${primaryRgb}, ${(0.14 + smoothBass * 0.34).toFixed(3)})`;
          ctx.lineWidth = 1 + smoothBass * 1.4;
          ctx.shadowColor = `rgba(${primaryRgb}, ${(0.22 + smoothBass * 0.38).toFixed(3)})`;
          ctx.shadowBlur = 8 + smoothBass * 14;
          ctx.stroke();

          // Precision timepiece harmonic guide track
          ctx.shadowBlur = 0;
          ctx.setLineDash([1.5, 9]);
          ctx.lineDashOffset = -phase * 7;
          ctx.beginPath();
          ctx.arc(cx, cy, baseRadius - 6, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${secondaryRgb}, ${(0.1 + smoothBass * 0.2).toFixed(3)})`;
          ctx.lineWidth = 0.85;
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();

          // Mirrored radial frequency spectrum bars
          ctx.lineCap = 'round';
          const barWidth = Math.max(1.8, Math.min(3.4, (2 * Math.PI * baseRadius) / (BAR_COUNT * 2.4)));
          const angleStep = (Math.PI * 2) / BAR_COUNT;

          for (let i = 0; i < BAR_COUNT; i++) {
            let target = 0;
            if (playing && bars.length > 0) {
              target = sampleMirroredBin(bars, i);
              // Give highs a crisp delicate boost so the whole circle dances dynamically
              const half = BAR_COUNT / 2;
              const highLift = 1 + (Math.abs(i - half) / half) * 0.22;
              target = Math.min(1, target * highLift);
            }
            if (speaking > 0.04) {
              const voiceWave = 0.5 + 0.5 * Math.sin(phase * 3.1 + i * 0.42);
              target = Math.max(target, speaking * (0.48 + voiceWave * 0.46));
            }
            if (!playing && speaking <= 0.04) {
              // Serene minimal harmonic idle wave so the ring looks alive even before playback
              target = prefersReduced
                ? 0.055
                : 0.035 + 0.03 * (0.5 + 0.5 * Math.sin(phase * 1.4 + i * 0.35));
            }

            const prev = smoothValues[i];
            const coeff = target > prev ? 0.38 : 0.11;
            const cur = prev + (target - prev) * coeff;
            smoothValues[i] = cur;

            // Peak-hold glowing tip drifting gently back to baseline
            if (cur >= peakValues[i]) {
              peakValues[i] = cur;
            } else {
              peakValues[i] = Math.max(cur, peakValues[i] - (prefersReduced ? 0.02 : 0.011));
            }

            // Start angle at bottom (PI/2) so deepest bass frames the hologram pedestal symmetrically
            const angle = Math.PI / 2 + rotation + i * angleStep;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);

            const len = Math.max(2.5, cur * maxBarLen);
            const x1 = cx + cos * baseRadius;
            const y1 = cy + sin * baseRadius;
            const x2 = cx + cos * (baseRadius + len);
            const y2 = cy + sin * (baseRadius + len);

            const blend = 0.5 + 0.5 * Math.sin(angle - phase * 0.5);
            const alpha = Math.min(0.95, (playing || speaking > 0.04 ? 0.36 : 0.24) + cur * 0.65);

            const grad = ctx.createLinearGradient(x1, y1, x2, y2);
            grad.addColorStop(
              0,
              `rgba(${blend > 0.5 ? primaryRgb : secondaryRgb}, ${(alpha * 0.72).toFixed(3)})`
            );
            grad.addColorStop(
              0.68,
              `rgba(${blend > 0.5 ? secondaryRgb : primaryRgb}, ${alpha.toFixed(3)})`
            );
            grad.addColorStop(1, `rgba(255, 255, 255, ${Math.min(0.95, alpha * 0.92).toFixed(3)})`);

            ctx.strokeStyle = grad;
            ctx.lineWidth = barWidth;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            // Subtle peak-hold star dot hovering beyond active energetic spikes
            if (peakValues[i] > 0.14) {
              const peakDist = baseRadius + peakValues[i] * maxBarLen + 5;
              const px = cx + cos * peakDist;
              const py = cy + sin * peakDist;
              const peakAlpha = Math.min(0.92, peakValues[i] * 0.85);
              ctx.fillStyle = `rgba(255, 255, 255, ${peakAlpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(px, py, Math.max(1.1, barWidth * 0.52), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute -inset-[2%] z-10 h-[104%] w-[104%] sm:-inset-[3%] sm:h-[106%] sm:w-[106%]"
    />
  );
}
