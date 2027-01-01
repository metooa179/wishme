import React, { useEffect, useRef } from 'react';

interface HoloVortexOverlayProps {
  /** Increment (>0) to launch a swirling holographic particle dust vortex burst. */
  triggerKey: number;
  /** Primary glow color (hex/CSS color) matching the dress or theme. */
  primaryColor: string;
  /** Secondary orbital ribbon/dust color. */
  secondaryColor?: string;
  /** Bright starlight highlight color. */
  accentColor?: string;
  /** Optional className override for positioning. */
  className?: string;
  /** Burst duration in milliseconds (default 1550ms). */
  durationMs?: number;
  /** Particle density (default 156). */
  particleCount?: number;
}

interface VortexParticle {
  angle: number;
  baseRadius: number;
  heightNorm: number; // 0 (bottom) -> 1 (top)
  speed: number;
  riseSpeed: number;
  size: number;
  twinklePhase: number;
  strand: number; // 0 or 1 for double-helix + 2 for ambient dust
  tintMix: number; // 0 primary, 1 secondary, 2 accent
  radialJitter: number;
}

const MAX_DPR = 2;

function parseHexToRgb(input: string, fallback: [number, number, number]): [number, number, number] {
  const s = (input || '').trim();
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (hexMatch) {
    let h = hexMatch[1];
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgbMatch = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(s);
  if (rgbMatch) {
    return [
      Math.max(0, Math.min(255, Math.round(Number(rgbMatch[1])))),
      Math.max(0, Math.min(255, Math.round(Number(rgbMatch[2])))),
      Math.max(0, Math.min(255, Math.round(Number(rgbMatch[3])))),
    ];
  }
  return fallback;
}

function makeSprite(rgb: [number, number, number]): HTMLCanvasElement {
  const size = 32;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (g) {
    const half = size / 2;
    const grad = g.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, `rgba(255,255,255,1)`);
    grad.addColorStop(0.24, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.92)`);
    grad.addColorStop(0.58, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.30)`);
    grad.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  return c;
}

/**
 * Lightweight Canvas2D double-helix holographic particle dust vortex overlay.
 * Fires on `triggerKey` increments (>0), respects `prefers-reduced-motion: reduce`,
 * uses zero per-frame allocations, and renders with additive holographic blending.
 */
export const HoloVortexOverlay: React.FC<HoloVortexOverlayProps> = ({
  triggerKey,
  primaryColor,
  secondaryColor = '#38bdf8',
  accentColor = '#f0f9ff',
  className = '',
  durationMs = 1550,
  particleCount = 156,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const particlesRef = useRef<VortexParticle[]>([]);
  const colorsRef = useRef<{
    primary: [number, number, number];
    secondary: [number, number, number];
    accent: [number, number, number];
  }>({
    primary: [56, 189, 248],
    secondary: [167, 139, 250],
    accent: [240, 249, 255],
  });
  const spritesRef = useRef<{
    primary: HTMLCanvasElement;
    secondary: HTMLCanvasElement;
    accent: HTMLCanvasElement;
  } | null>(null);
  const lastTriggerRef = useRef<number>(0);

  // Keep particle pool sized once per particleCount change.
  useEffect(() => {
    const pool: VortexParticle[] = new Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      const r = Math.random();
      const strand = r < 0.42 ? 0 : r < 0.84 ? 1 : 2;
      pool[i] = {
        angle: strand === 0 ? Math.random() * Math.PI * 2 : strand === 1 ? Math.random() * Math.PI * 2 + Math.PI : Math.random() * Math.PI * 2,
        baseRadius: strand === 2 ? 0.58 + Math.random() * 0.46 : 0.42 + Math.random() * 0.24,
        heightNorm: Math.random(),
        speed: strand === 2 ? 2.1 + Math.random() * 2.2 : 3.9 + Math.random() * 2.5,
        riseSpeed: strand === 2 ? 0.35 + Math.random() * 0.4 : 0.52 + Math.random() * 0.48,
        size: strand === 2 ? 5 + Math.random() * 9 : 7 + Math.random() * 14,
        twinklePhase: Math.random() * Math.PI * 2,
        strand,
        tintMix: i % 5 === 0 ? 2 : i % 2 === 0 ? 0 : 1,
        radialJitter: (Math.random() - 0.5) * 0.14,
      };
    }
    particlesRef.current = pool;
  }, [particleCount]);

  // Rebuild tiny additive radial sprites only when colors change.
  useEffect(() => {
    const p = parseHexToRgb(primaryColor, [56, 189, 248]);
    const s = parseHexToRgb(secondaryColor, [167, 139, 250]);
    const a = parseHexToRgb(accentColor, [240, 249, 255]);
    colorsRef.current = { primary: p, secondary: s, accent: a };
    spritesRef.current = {
      primary: makeSprite(p),
      secondary: makeSprite(s),
      accent: makeSprite(a),
    };
  }, [primaryColor, secondaryColor, accentColor]);

  // Keep canvas DPI-synced to its parent container.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      sizeRef.current = { w, h };
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  // Trigger vortex animation burst whenever triggerKey increments above 0.
  useEffect(() => {
    if (triggerKey <= 0 || triggerKey === lastTriggerRef.current) return;
    lastTriggerRef.current = triggerKey;

    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    // Re-seed particle vertical distribution so every burst erupts cleanly from the waist/base upward.
    const pool = particlesRef.current;
    for (let i = 0; i < pool.length; i++) {
      pool[i].heightNorm = (i / pool.length) * 0.92 + Math.random() * 0.08;
      pool[i].angle = (i * 0.61803398875 * Math.PI * 2) + (pool[i].strand === 1 ? Math.PI : 0);
    }

    startTimeRef.current = performance.now();

    const draw = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const t = Math.min(1, elapsed / durationMs);
      const { w, h } = sizeRef.current;

      ctx.clearRect(0, 0, w, h);

      if (t >= 1) {
        rafRef.current = null;
        return;
      }

      // Smooth cinematic envelope: fast swirl-in, strong mid-peak, gentle upward dissipation.
      const fadeIn = Math.min(1, t / 0.16);
      const fadeOut = t < 0.56 ? 1 : Math.pow(Math.max(0, 1 - (t - 0.56) / 0.44), 1.45);
      const envelope = fadeIn * fadeOut;

      const cx = w * 0.5;
      const baseRadiusPx = Math.min(w, h) * 0.44;
      const topY = h * 0.06;
      const bottomY = h * 0.94;
      const spanY = bottomY - topY;
      const tSec = elapsed * 0.001;

      const { primary, secondary, accent } = colorsRef.current;
      const sprites = spritesRef.current;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // 1) Delicate rising holographic swirl ribbons (front + back arcs)
      const ribbonCount = 3;
      const ribbonSteps = 44;
      for (let r = 0; r < ribbonCount; r++) {
        const phaseOffset = (r / ribbonCount) * Math.PI * 2;
        const rgb = r === 0 ? primary : r === 1 ? secondary : accent;
        const alpha = (r === 2 ? 0.28 : 0.42) * envelope;
        ctx.beginPath();
        for (let s = 0; s <= ribbonSteps; s++) {
          const u = s / ribbonSteps; // 0 bottom -> 1 top
          const waveY = bottomY - u * spanY;
          const coneScale = 0.58 + 0.55 * Math.pow(u, 0.85) + 0.18 * Math.sin(t * Math.PI);
          const theta = u * Math.PI * 3.4 - tSec * (5.2 + r * 0.65) + phaseOffset;
          const rx = baseRadiusPx * coneScale;
          const px = cx + Math.cos(theta) * rx;
          const py = waveY + Math.sin(theta) * rx * 0.13;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(3)})`;
        ctx.lineWidth = r === 2 ? 1.15 : 2.1;
        ctx.stroke();
      }

      // 2) Rising luminous horizontal scan halo following the vortex crest
      const haloProgress = Math.pow(t, 0.78);
      const haloY = bottomY - haloProgress * spanY;
      const haloRx = baseRadiusPx * (0.72 + 0.28 * Math.sin(t * Math.PI));
      const haloRy = haloRx * 0.18;
      ctx.beginPath();
      ctx.ellipse(cx, haloY, haloRx, haloRy, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${accent[0]},${accent[1]},${accent[2]},${(0.48 * envelope).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(cx, haloY, haloRx * 1.12, haloRy * 1.25, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${primary[0]},${primary[1]},${primary[2]},${(0.28 * envelope).toFixed(3)})`;
      ctx.lineWidth = 5.5;
      ctx.stroke();

      // 3) Double-helix spiraling holographic particle dust
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const rise = (p.heightNorm + tSec * p.riseSpeed) % 1;
        // Funnel widens smoothly as dust rises and bursts gently outward near the end
        const burstSpread = 1 + Math.pow(t, 1.9) * 0.48;
        const cone = (0.46 + 0.72 * Math.pow(rise, 0.9)) * burstSpread;
        const theta = p.angle + rise * Math.PI * 2.8 + tSec * p.speed;
        const depth = Math.sin(theta); // -1 back -> +1 front
        const rPx = baseRadiusPx * (p.baseRadius + p.radialJitter) * cone;

        const px = cx + Math.cos(theta) * rPx;
        const py = bottomY - rise * spanY + depth * rPx * 0.15;

        const twinkle = 0.55 + 0.45 * Math.sin(tSec * 14 + p.twinklePhase);
        const depthAlpha = 0.42 + 0.58 * ((depth + 1) * 0.5);
        const vertFade = Math.sin(rise * Math.PI);
        const alpha = Math.max(0, Math.min(1, envelope * depthAlpha * (0.35 + 0.65 * vertFade) * twinkle));
        if (alpha < 0.03) continue;

        const drawSize = p.size * (0.62 + 0.58 * ((depth + 1) * 0.5)) * (0.85 + 0.35 * (1 - t));
        const half = drawSize * 0.5;
        ctx.globalAlpha = alpha;

        if (sprites) {
          const sp = p.tintMix === 2 ? sprites.accent : p.tintMix === 0 ? sprites.primary : sprites.secondary;
          ctx.drawImage(sp, px - half, py - half, drawSize, drawSize);
        } else {
          const c = p.tintMix === 2 ? accent : p.tintMix === 0 ? primary : secondary;
          ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1, half * 0.35), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
  }, [triggerKey, durationMs]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-20 h-full w-full ${className}`}
    />
  );
};
