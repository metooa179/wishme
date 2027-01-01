import { useEffect, useRef } from 'react';
import type { HoloTheme } from '../types';

interface HolographicSnowfallProps {
  theme: HoloTheme;
  energy: number;
  isPlaying: boolean;
  speed?: number;
}

interface Snowflake {
  x: number;
  y: number;
  radius: number;
  vy: number;
  swayAmp: number;
  swaySpeed: number;
  swayPhase: number;
  twinklePhase: number;
  twinkleSpeed: number;
  alpha: number;
  rotation: number;
  rotSpeed: number;
  depth: number; // 0 = far bokeh, 1 = mid, 2 = near crystal
  kind: 'dot' | 'crystal';
  tint: 'white' | 'primary' | 'secondary';
}

function drawCrystalFlake(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.moveTo(0, 0);
    ctx.lineTo(cos * r, sin * r);

    // Tiny delicate chevron branch near the tip
    const bx = cos * (r * 0.62);
    const by = sin * (r * 0.62);
    const branchLen = r * 0.34;
    ctx.moveTo(bx, by);
    ctx.lineTo(
      bx + Math.cos(angle + Math.PI / 5) * branchLen,
      by + Math.sin(angle + Math.PI / 5) * branchLen
    );
    ctx.moveTo(bx, by);
    ctx.lineTo(
      bx + Math.cos(angle - Math.PI / 5) * branchLen,
      by + Math.sin(angle - Math.PI / 5) * branchLen
    );
  }
  ctx.stroke();
}

/**
 * Gentle layered holographic snowfall overlay across the full stage.
 * Combines soft icy bokeh flecks with delicate rotating six-point crystal
 * flakes tinted subtly with the active celebration theme.
 */
export function HolographicSnowfall({
  theme,
  energy,
  isPlaying,
  speed = 1,
}: HolographicSnowfallProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef(theme);
  const energyRef = useRef(energy);
  const playingRef = useRef(isPlaying);
  const speedRef = useRef(speed);

  themeRef.current = theme;
  energyRef.current = energy;
  playingRef.current = isPlaying;
  speedRef.current = speed;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let flakes: Snowflake[] = [];

    const createFlake = (scatterY: boolean): Snowflake => {
      const roll = Math.random();
      const depth = roll < 0.5 ? 0 : roll < 0.84 ? 1 : 2;
      const isCrystal = depth === 2 ? Math.random() > 0.25 : depth === 1 && Math.random() > 0.72;
      const tintRoll = Math.random();
      const tint: Snowflake['tint'] =
        tintRoll < 0.58 ? 'white' : tintRoll < 0.86 ? 'primary' : 'secondary';

      const baseRadius =
        depth === 0
          ? 1.1 + Math.random() * 1.3
          : depth === 1
            ? isCrystal
              ? 4.0 + Math.random() * 2.2
              : 2.0 + Math.random() * 1.6
            : isCrystal
              ? 6.0 + Math.random() * 3.4
              : 3.1 + Math.random() * 2.0;

      return {
        x: Math.random() * Math.max(width, 1),
        y: scatterY ? Math.random() * Math.max(height, 1) : -16 - Math.random() * 48,
        radius: baseRadius,
        vy:
          depth === 0
            ? 0.28 + Math.random() * 0.28
            : depth === 1
              ? 0.5 + Math.random() * 0.42
              : 0.78 + Math.random() * 0.55,
        swayAmp: depth === 0 ? 10 + Math.random() * 12 : 18 + Math.random() * 24,
        swaySpeed: 0.42 + Math.random() * 0.55,
        swayPhase: Math.random() * Math.PI * 2,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 1.0 + Math.random() * 1.8,
        alpha: depth === 0 ? 0.34 + Math.random() * 0.28 : depth === 1 ? 0.52 + Math.random() * 0.3 : 0.68 + Math.random() * 0.28,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.012,
        depth,
        kind: isCrystal ? 'crystal' : 'dot',
        tint,
      };
    };

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : window.innerWidth;
      const h = parent ? parent.clientHeight : window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, w);
      height = Math.max(1, h);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = Math.max(46, Math.min(115, Math.round((width * height) / 11500)));
      flakes = Array.from({ length: targetCount }, () => createFlake(true));
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const renderFrame = (now: number) => {
      const dt = Math.min(2.8, (now - lastTime) / 16.667);
      lastTime = now;
      const spd = Math.max(0.35, Math.min(1.8, 0.65 + speedRef.current * 0.35));
      elapsed += dt * 0.016 * spd;

      const t = themeRef.current;
      const pulse = playingRef.current ? energyRef.current : 0;
      const windX = Math.sin(elapsed * 0.38) * 0.28;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];

        if (!prefersReduced) {
          const sway = Math.sin(elapsed * f.swaySpeed + f.swayPhase) * 0.24;
          f.x += (sway + windX * (0.4 + f.depth * 0.3)) * dt * spd;
          f.y += f.vy * (0.85 + pulse * 0.25) * dt * spd;
          f.rotation += f.rotSpeed * dt * spd;

          if (f.y > height + 24) {
            flakes[i] = createFlake(false);
            continue;
          }
          if (f.x < -28) f.x = width + 24;
          if (f.x > width + 28) f.x = -24;
        }

        const shimmer = 0.72 + 0.28 * Math.sin(elapsed * f.twinkleSpeed + f.twinklePhase);
        const alpha = Math.min(0.95, f.alpha * shimmer * (0.9 + pulse * 0.25));
        const rgb =
          f.tint === 'white' ? '238, 248, 255' : f.tint === 'primary' ? t.glowRgb : t.secondaryRgb;

        if (f.kind === 'crystal') {
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.rotation);
          ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = f.depth === 2 ? 1.15 : 0.9;
          ctx.lineCap = 'round';
          drawCrystalFlake(ctx, f.radius);
          // Crisp tiny glowing heart
          ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(0.8, f.radius * 0.16), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // Soft translucent winter bokeh halo + bright snow center
          const haloRadius = f.radius * (f.depth === 0 ? 2.1 : 2.5);
          const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, haloRadius);
          grad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
          grad.addColorStop(0.4, `rgba(${rgb}, ${(alpha * 0.55).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(f.x, f.y, haloRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
      style={{ mixBlendMode: 'screen' }}
    />
  );
}
