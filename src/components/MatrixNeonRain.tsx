import { useEffect, useRef } from 'react';
import type { HoloTheme } from '../types';

interface MatrixNeonRainProps {
  theme: HoloTheme;
  energy: number;
  isPlaying: boolean;
}

const GLYPHS = '0127アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホ✦◇';

/**
 * Full-bleed neon digital rain canvas overlay for the main holographic stage.
 * Automatically tints streams to the active hologram theme and subtly
 * accelerates falling columns with live music energy.
 */
export function MatrixNeonRain({ theme, energy, isPlaying }: MatrixNeonRainProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef(theme);
  const energyRef = useRef(energy);
  const playingRef = useRef(isPlaying);

  themeRef.current = theme;
  energyRef.current = energy;
  playingRef.current = isPlaying;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fontSize = 15;
    let width = 0;
    let height = 0;
    let columns = 0;
    let drops: number[] = [];
    let speeds: number[] = [];
    let secondaryMask: boolean[] = [];

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : window.innerWidth;
      const h = parent ? parent.clientHeight : window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = w;
      height = h;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      columns = Math.max(1, Math.floor(w / (fontSize * 1.45)));
      drops = Array.from({ length: columns }, () => Math.random() * (h / fontSize));
      speeds = Array.from({ length: columns }, () => 0.35 + Math.random() * 0.72);
      secondaryMask = Array.from({ length: columns }, () => Math.random() > 0.72);
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(3, (now - lastTime) / 16.667);
      lastTime = now;

      const t = themeRef.current;
      const pulse = playingRef.current ? energyRef.current : 0;

      // Soft translucent fade trail for sleek glowing tails
      ctx.fillStyle = 'rgba(2, 5, 12, 0.14)';
      ctx.fillRect(0, 0, width, height);

      ctx.font = `500 ${fontSize}px "JetBrains Mono", monospace`;
      ctx.textBaseline = 'top';

      for (let i = 0; i < columns; i++) {
        const x = i * fontSize * 1.45 + 6;
        const y = drops[i] * fontSize;
        const char = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        const useSecondary = secondaryMask[i];
        const rgb = useSecondary ? t.secondaryRgb : t.glowRgb;

        // Luminous leading character head
        const headAlpha = Math.min(0.95, 0.58 + pulse * 0.36);
        ctx.fillStyle = `rgba(235, 248, 255, ${headAlpha.toFixed(3)})`;
        ctx.fillText(char, x, y);

        // Glowing trailing glyph just behind the head
        const trailChar = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        const trailAlpha = Math.min(0.85, 0.38 + pulse * 0.38);
        ctx.fillStyle = `rgba(${rgb}, ${trailAlpha.toFixed(3)})`;
        ctx.fillText(trailChar, x, y - fontSize);

        if (!prefersReduced) {
          drops[i] += speeds[i] * (0.65 + pulse * 0.95) * dt * 0.45;
        } else {
          drops[i] += speeds[i] * 0.12 * dt;
        }

        if (y > height + fontSize * 4 && Math.random() > 0.95) {
          drops[i] = -Math.random() * 14;
          speeds[i] = 0.35 + Math.random() * 0.72;
          secondaryMask[i] = Math.random() > 0.72;
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
      style={{ mixBlendMode: 'screen' }}
    />
  );
}
