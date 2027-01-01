import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { musicEngine } from '../audio/musicEngine';

export interface CardConfettiOverlayHandle {
  burst: (themeColors?: string[]) => void;
  getCanvas: () => HTMLCanvasElement | null;
}

type ConfettiShape = 'ribbon' | 'star' | 'circle' | 'diamond';

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  rot: number;
  rotSpeed: number;
  tilt: number;
  tiltSpeed: number;
  wobblePhase: number;
  color: string;
  shimmer: boolean;
  shape: ConfettiShape;
  alpha: number;
  decay: number;
  gravity: number;
}

const HOLO_PALETTE = [
  '#38bdf8', // electric sky
  '#e879f9', // neon magenta
  '#c084fc', // prism violet
  '#22d3ee', // cyber cyan
  '#fbbf24', // champagne gold
  '#34d399', // emerald prism
  '#fb7185', // coral rose
  '#fde68a', // warm starlight
  '#f0abfc', // lavender shimmer
  '#ffffff', // pure holo glint
];

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '255, 255, 255';
  const num = parseInt(clean, 16);
  return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, r: number) {
  const inner = r * 0.34;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : inner;
    const ang = (i * Math.PI) / 4;
    const x = Math.cos(ang) * rad;
    const y = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/**
 * Self-sleeping high-DPI Canvas 2D overlay rendering multi-colored holographic
 * confetti bursts directly over the greeting card preview container.
 */
export const CardConfettiOverlay = forwardRef<CardConfettiOverlayHandle>(
  function CardConfettiOverlay(_props, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const piecesRef = useRef<ConfettiPiece[]>([]);
    const rafRef = useRef<number | null>(null);
    const timeRef = useRef(0);

    const startLoop = () => {
      if (rafRef.current !== null) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const step = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;

        if (w <= 0 || h <= 0) {
          rafRef.current = null;
          return;
        }

        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        timeRef.current += 1;
        const t = timeRef.current;
        const next: ConfettiPiece[] = [];

        for (const p of piecesRef.current) {
          if (prefersReduced) {
            p.alpha -= p.decay * 1.4;
          } else {
            p.vx *= 0.982;
            p.vy = p.vy * 0.986 + p.gravity;
            p.x += p.vx + Math.sin(t * 0.085 + p.wobblePhase) * 0.55;
            p.y += p.vy;
            p.rot += p.rotSpeed;
            p.tilt += p.tiltSpeed;
            if (p.y > h * 0.7 || p.vy > 0.5) {
              p.alpha -= p.decay;
            }
          }

          if (p.alpha <= 0.02 || p.y > h + 28 || p.x < -30 || p.x > w + 30) {
            continue;
          }

          const rgb = hexToRgb(p.color);
          const flip = prefersReduced ? 1 : Math.cos(p.tilt);
          const glint = p.shimmer ? 0.75 + 0.25 * Math.abs(Math.sin(t * 0.16 + p.tilt)) : 1;
          const drawAlpha = Math.max(0, Math.min(1, p.alpha * glint));

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);

          if (p.shape === 'ribbon') {
            ctx.scale(1, Math.max(0.18, Math.abs(flip)));
            ctx.fillStyle = `rgba(${rgb}, ${drawAlpha.toFixed(3)})`;
            const rw = p.size * p.aspect;
            const rh = p.size;
            ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
            // Crisp holographic foil highlight strip
            if (p.shimmer && flip > 0.2) {
              ctx.fillStyle = `rgba(255, 255, 255, ${(drawAlpha * 0.55).toFixed(3)})`;
              ctx.fillRect(-rw / 2, -rh * 0.16, rw, rh * 0.28);
            }
          } else if (p.shape === 'star') {
            ctx.shadowColor = `rgba(${rgb}, ${(drawAlpha * 0.85).toFixed(3)})`;
            ctx.shadowBlur = 8;
            ctx.fillStyle = `rgba(${rgb}, ${drawAlpha.toFixed(3)})`;
            drawFourPointStar(ctx, p.size * 0.85);
            ctx.fill();
            ctx.fillStyle = `rgba(255, 255, 255, ${(drawAlpha * 0.78).toFixed(3)})`;
            drawFourPointStar(ctx, p.size * 0.42);
            ctx.fill();
          } else if (p.shape === 'diamond') {
            ctx.scale(Math.max(0.3, Math.abs(flip)), 1);
            ctx.fillStyle = `rgba(${rgb}, ${drawAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(0, -p.size * 0.72);
            ctx.lineTo(p.size * 0.45, 0);
            ctx.lineTo(0, p.size * 0.72);
            ctx.lineTo(-p.size * 0.45, 0);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(${rgb}, ${drawAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.36, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
          next.push(p);
        }

        piecesRef.current = next;

        if (next.length > 0) {
          rafRef.current = window.requestAnimationFrame(step);
        } else {
          ctx.clearRect(0, 0, w, h);
          rafRef.current = null;
        }
      };

      rafRef.current = window.requestAnimationFrame(step);
    };

    useImperativeHandle(ref, () => ({
      burst: (themeColors?: string[]) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const w = canvas.clientWidth || 420;
        const h = canvas.clientHeight || 480;
        const palette = themeColors?.length ? [...HOLO_PALETTE, ...themeColors] : HOLO_PALETTE;
        const shapes: ConfettiShape[] = ['ribbon', 'ribbon', 'star', 'diamond', 'circle'];

        // Prevent runaway particle counts during rapid joyful tapping
        if (piecesRef.current.length > 260) {
          piecesRef.current.splice(0, piecesRef.current.length - 180);
        }

        const spawnCannon = (originX: number, originY: number, baseAngle: number, count: number) => {
          for (let i = 0; i < count; i++) {
            const spread = 1.05;
            const angle = baseAngle + (Math.random() - 0.5) * spread;
            const speed = 4.6 + Math.random() * 8.2;
            const shape = shapes[Math.floor(Math.random() * shapes.length)];
            piecesRef.current.push({
              x: originX + (Math.random() - 0.5) * 14,
              y: originY + (Math.random() - 0.5) * 10,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              size: shape === 'star' ? 6.5 + Math.random() * 5.5 : 5 + Math.random() * 5.5,
              aspect: 1.45 + Math.random() * 0.9,
              rot: Math.random() * Math.PI * 2,
              rotSpeed: (Math.random() - 0.5) * 0.24,
              tilt: Math.random() * Math.PI * 2,
              tiltSpeed: 0.08 + Math.random() * 0.16,
              wobblePhase: Math.random() * Math.PI * 2,
              color: palette[Math.floor(Math.random() * palette.length)],
              shimmer: Math.random() > 0.35,
              shape,
              alpha: 1,
              decay: 0.0085 + Math.random() * 0.009,
              gravity: 0.15 + Math.random() * 0.07,
            });
          }
        };

        // Twin corner cannons + center holographic star burst
        spawnCannon(w * 0.12, h * 0.88, -Math.PI * 0.36, 36);
        spawnCannon(w * 0.88, h * 0.88, -Math.PI * 0.64, 36);
        spawnCannon(w * 0.5, h * 0.38, -Math.PI / 2, 32);

        musicEngine.playFireworkBurst(0.46, 0, 'burst', true);
        startLoop();
      },
      getCanvas: () => canvasRef.current,
    }));

    useEffect(() => {
      return () => {
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        piecesRef.current = [];
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
      />
    );
  }
);
