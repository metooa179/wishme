import { useEffect, useRef } from 'react';
import { musicEngine } from '../audio/musicEngine';
import type { HoloTheme } from '../types';

interface AmbientEdgeGlowProps {
  theme: HoloTheme;
  isPlaying: boolean;
  enabled: boolean;
  speakingEnergy?: number;
}

/**
 * Full-viewport ambient edge vignette that pulses smoothly in rhythm with
 * live Web Audio bass/treble energy and voice greeting playback.
 * Uses direct DOM style updates inside rAF for buttery 60fps reactivity.
 */
export function AmbientEdgeGlow({
  theme,
  isPlaying,
  enabled,
  speakingEnergy = 0,
}: AmbientEdgeGlowProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const topEdgeRef = useRef<HTMLDivElement | null>(null);
  const bottomEdgeRef = useRef<HTMLDivElement | null>(null);
  const leftEdgeRef = useRef<HTMLDivElement | null>(null);
  const rightEdgeRef = useRef<HTMLDivElement | null>(null);
  const perimeterRef = useRef<HTMLDivElement | null>(null);

  const themeRef = useRef(theme);
  const playingRef = useRef(isPlaying);
  const enabledRef = useRef(enabled);
  const speakingRef = useRef(speakingEnergy);

  themeRef.current = theme;
  playingRef.current = isPlaying;
  enabledRef.current = enabled;
  speakingRef.current = speakingEnergy;

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothHigh = 0;
    let phase = 0;

    const tick = () => {
      phase += 0.025;
      const t = themeRef.current;
      const active = enabledRef.current;
      const playing = playingRef.current;
      const speaking = speakingRef.current;

      let targetBass = 0;
      let targetMid = 0;
      let targetHigh = 0;

      if (active && (playing || speaking > 0.04)) {
        if (playing) {
          const { bars, energy } = musicEngine.getVisualizerData();
          const bassSlice = bars.slice(0, 6);
          const midSlice = bars.slice(6, 15);
          const highSlice = bars.slice(15, 24);

          const avg = (arr: number[]) =>
            arr.length ? arr.reduce((sum, v) => sum + v, 0) / arr.length : 0;

          targetBass = Math.min(1, Math.max(energy * 0.9, avg(bassSlice) * 1.18));
          targetMid = Math.min(1, Math.max(energy * 0.72, avg(midSlice) * 1.12));
          targetHigh = Math.min(1, Math.max(energy * 0.55, avg(highSlice) * 1.35));
        }

        if (speaking > 0.04) {
          targetBass = Math.max(targetBass, speaking * 0.9);
          targetMid = Math.max(targetMid, speaking * 0.85);
          targetHigh = Math.max(targetHigh, speaking * 0.75);
        }
      }

      if (prefersReduced) {
        const calm = Math.max(targetBass, targetMid) * 0.45;
        smoothBass += (calm - smoothBass) * 0.06;
        smoothMid += (calm - smoothMid) * 0.06;
        smoothHigh += (calm - smoothHigh) * 0.06;
      } else {
        // Musical envelope: snappy attack on beat peaks, smooth glowing tail
        smoothBass += (targetBass - smoothBass) * (targetBass > smoothBass ? 0.36 : 0.085);
        smoothMid += (targetMid - smoothMid) * (targetMid > smoothMid ? 0.3 : 0.09);
        smoothHigh += (targetHigh - smoothHigh) * (targetHigh > smoothHigh ? 0.34 : 0.1);
      }

      const combined = Math.max(smoothBass, smoothMid, smoothHigh);
      const drift = prefersReduced ? 0 : Math.sin(phase) * 0.03;

      if (frameRef.current) {
        frameRef.current.style.opacity = combined > 0.004 ? '1' : '0';
      }

      // Bottom edge carries the deepest bass punch
      if (bottomEdgeRef.current) {
        const alpha = Math.min(0.46, smoothBass * 0.42 + drift * smoothBass);
        const reach = Math.round(140 + smoothBass * 120);
        bottomEdgeRef.current.style.background = `linear-gradient(to top, rgba(${t.glowRgb}, ${alpha.toFixed(3)}) 0%, rgba(${t.secondaryRgb}, ${(alpha * 0.38).toFixed(3)}) 40%, rgba(2,5,12,0) 100%)`;
        bottomEdgeRef.current.style.height = `${reach}px`;
      }

      // Top edge shimmers with upper harmonics / treble
      if (topEdgeRef.current) {
        const alpha = Math.min(0.32, smoothHigh * 0.28 + smoothMid * 0.08);
        const reach = Math.round(95 + smoothHigh * 95);
        topEdgeRef.current.style.background = `linear-gradient(to bottom, rgba(${t.secondaryRgb}, ${alpha.toFixed(3)}) 0%, rgba(${t.glowRgb}, ${(alpha * 0.35).toFixed(3)}) 45%, rgba(2,5,12,0) 100%)`;
        topEdgeRef.current.style.height = `${reach}px`;
      }

      // Left edge pulses subtly with bass + mid blend
      if (leftEdgeRef.current) {
        const alpha = Math.min(0.36, smoothBass * 0.2 + smoothMid * 0.18);
        const reach = Math.round(110 + smoothMid * 115);
        leftEdgeRef.current.style.background = `linear-gradient(to right, rgba(${t.glowRgb}, ${alpha.toFixed(3)}) 0%, rgba(${t.secondaryRgb}, ${(alpha * 0.3).toFixed(3)}) 42%, rgba(2,5,12,0) 100%)`;
        leftEdgeRef.current.style.width = `${reach}px`;
      }

      // Right edge alternates slightly toward secondary hue for stereo depth
      if (rightEdgeRef.current) {
        const alpha = Math.min(0.36, smoothMid * 0.22 + smoothHigh * 0.16);
        const reach = Math.round(110 + smoothBass * 105);
        rightEdgeRef.current.style.background = `linear-gradient(to left, rgba(${t.secondaryRgb}, ${alpha.toFixed(3)}) 0%, rgba(${t.glowRgb}, ${(alpha * 0.32).toFixed(3)}) 42%, rgba(2,5,12,0) 100%)`;
        rightEdgeRef.current.style.width = `${reach}px`;
      }

      // Crisp inner holographic perimeter shimmer + soft inset bloom
      if (perimeterRef.current) {
        const edgeAlpha = Math.min(0.55, combined * 0.52);
        const blur = Math.round(18 + smoothBass * 46);
        const spread = Math.round(2 + smoothBass * 10);
        perimeterRef.current.style.boxShadow = `inset 0 0 ${blur}px ${spread}px rgba(${t.glowRgb}, ${(edgeAlpha * 0.65).toFixed(3)}), inset 0 0 ${Math.round(blur * 0.5)}px 0 rgba(${t.secondaryRgb}, ${(smoothHigh * 0.38).toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div
      ref={frameRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 transition-opacity duration-300"
      style={{ opacity: 0 }}
    >
      <div ref={topEdgeRef} className="absolute inset-x-0 top-0" />
      <div ref={bottomEdgeRef} className="absolute inset-x-0 bottom-0" />
      <div ref={leftEdgeRef} className="absolute inset-y-0 left-0" />
      <div ref={rightEdgeRef} className="absolute inset-y-0 right-0" />
      <div ref={perimeterRef} className="absolute inset-0" />
    </div>
  );
}
