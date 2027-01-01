import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { musicEngine } from '../audio/musicEngine';
import type { HoloTheme, TrailShape } from '../types';

export interface FireworksCanvasHandle {
  launchBurst: (clientX?: number, clientY?: number) => void;
  launchSalvo: (count?: number) => void;
  launchWordBurst: (text: string) => void;
  spawnTrail: (clientX: number, clientY: number) => void;
  triggerConfetti: () => void;
}

interface FireworksCanvasProps {
  theme: HoloTheme;
  autoFireworks: boolean;
  isPlaying: boolean;
  speed?: number;
  trailShape?: TrailShape;
}

interface Star {
  x: number;
  y: number;
  radius: number;
  baseAlpha: number;
  phase: number;
  speed: number;
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
}

interface Shell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  color: string;
  size: number;
  gravity: number;
  prevX: number;
  prevY: number;
  twinkle: boolean;
}

interface WordSpark {
  x: number;
  y: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  holdFrames: number;
  alpha: number;
  phase: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface TrailDust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  shape: TrailShape;
  rotation: number;
  rotSpeed: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  rotSpeed: number;
  color: string;
  alpha: number;
  tiltPhase: number;
}

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
}

export const FireworksCanvas = forwardRef<FireworksCanvasHandle, FireworksCanvasProps>(
  function FireworksCanvas(
    { theme, autoFireworks, isPlaying, speed = 1, trailShape = 'sparks' },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const themeRef = useRef(theme);
    const autoRef = useRef(autoFireworks);
    const playingRef = useRef(isPlaying);
    const speedRef = useRef(speed);
    const trailShapeRef = useRef<TrailShape>(trailShape);

    themeRef.current = theme;
    autoRef.current = autoFireworks;
    playingRef.current = isPlaying;
    speedRef.current = speed;
    trailShapeRef.current = trailShape;

    const shellsRef = useRef<Shell[]>([]);
    const sparksRef = useRef<Spark[]>([]);
    const wordSparksRef = useRef<WordSpark[]>([]);
    const shockwavesRef = useRef<Shockwave[]>([]);
    const trailsRef = useRef<TrailDust[]>([]);
    const confettiRef = useRef<ConfettiPiece[]>([]);
    const timersRef = useRef<number[]>([]);

    const spawnShockwave = (x: number, y: number, color?: string, maxRadius = 190) => {
      shockwavesRef.current.push({
        x,
        y,
        radius: 10,
        maxRadius,
        alpha: 0.9,
        color: color ?? themeRef.current.accent,
      });
    };

    const explodeAt = (x: number, y: number, customColor?: string, userTriggered = false) => {
      const canvas = canvasRef.current;
      const w = canvas ? Math.max(1, canvas.clientWidth) : 1;
      const pan = Math.max(-0.85, Math.min(0.85, (x / w - 0.5) * 1.7));

      const colors = themeRef.current.fireworkColors;
      const primary = customColor ?? colors[Math.floor(Math.random() * colors.length)];
      const secondary = colors[Math.floor(Math.random() * colors.length)];
      const count = 48 + Math.floor(Math.random() * 28);
      const baseSpeed = 2.4 + Math.random() * 2.1;

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = baseSpeed * (0.55 + Math.random() * 0.65);
        sparksRef.current.push({
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.013,
          color: i % 3 === 0 ? secondary : primary,
          size: 1.4 + Math.random() * 1.9,
          gravity: 0.045,
          twinkle: Math.random() > 0.55,
        });
      }

      // Inner crisp star ring
      const innerCount = 16;
      for (let i = 0; i < innerCount; i++) {
        const angle = (Math.PI * 2 * i) / innerCount;
        const speed = baseSpeed * 0.42;
        sparksRef.current.push({
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 0.95,
          decay: 0.019 + Math.random() * 0.01,
          color: '#ffffff',
          size: 1.2 + Math.random() * 1.1,
          gravity: 0.025,
          twinkle: true,
        });
      }

      spawnShockwave(x, y, primary, 135);
      musicEngine.playFireworkBurst(
        userTriggered ? 0.92 + Math.random() * 0.16 : 0.65 + Math.random() * 0.35,
        pan,
        'burst',
        userTriggered
      );
    };

    const launchShell = (targetX?: number, targetY?: number, userTriggered = false) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const startX =
        targetX !== undefined ? targetX + (Math.random() - 0.5) * 40 : w * (0.14 + Math.random() * 0.72);
      const startY = h + 10;
      const destY =
        targetY !== undefined
          ? Math.max(h * 0.1, Math.min(h * 0.62, targetY))
          : h * (0.14 + Math.random() * 0.34);
      const dx = targetX !== undefined ? (targetX - startX) * 0.018 : (Math.random() - 0.5) * 1.4;
      const distance = Math.max(120, startY - destY);
      const vy = -Math.sqrt(2 * 0.08 * distance);
      const colors = themeRef.current.fireworkColors;

      shellsRef.current.push({
        x: startX,
        y: startY,
        vx: dx,
        vy,
        targetY: destY,
        color: colors[Math.floor(Math.random() * colors.length)],
        trail: [],
      });

      // Synchronize ascending rocket whoosh with actual kinematics and speed slider
      const pan = Math.max(-0.85, Math.min(0.85, (startX / Math.max(1, w) - 0.5) * 1.7));
      const framesToApex = Math.abs(vy) / 0.08;
      const spd = Math.max(0.25, Math.min(2.5, speedRef.current));
      const flightSeconds = framesToApex / (60 * spd);
      musicEngine.playFireworkLaunch(pan, flightSeconds, userTriggered);
    };

    const createWordBurst = (rawText: string) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) return;

      const text = rawText.trim().slice(0, 18) || '2027';

      // Sample crisp letter coordinates from an offscreen canvas
      const off = document.createElement('canvas');
      const offW = Math.min(920, Math.max(420, Math.floor(w * 0.85)));
      const offH = 190;
      off.width = offW;
      off.height = offH;
      const octx = off.getContext('2d');
      if (!octx) return;

      const baseFontSize = text.length > 10 ? 78 : text.length > 6 ? 104 : 132;
      const fontSize = Math.min(baseFontSize, Math.floor((offW / Math.max(3, text.length)) * 1.55));
      octx.fillStyle = '#ffffff';
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      octx.font = `700 ${fontSize}px "Outfit", "Noto Sans Devanagari", system-ui, sans-serif`;
      octx.fillText(text, offW / 2, offH / 2);

      const pixels = octx.getImageData(0, 0, offW, offH).data;
      const points: Array<{ x: number; y: number }> = [];
      const step = text.length > 10 ? 6 : 7;

      for (let y = 0; y < offH; y += step) {
        for (let x = 0; x < offW; x += step) {
          const alpha = pixels[(y * offW + x) * 4 + 3];
          if (alpha > 150) {
            points.push({ x, y });
          }
        }
      }

      // Cap total points so frame rate stays silky 60fps even on long names
      const maxPoints = 260;
      const stride = Math.max(1, Math.ceil(points.length / maxPoints));
      const sampled = points.filter((_, idx) => idx % stride === 0);

      const originX = w / 2;
      const originY = Math.max(120, h * 0.25);
      const colors = themeRef.current.fireworkColors;

      // Clear previous word burst softly so letters stay crisp & readable
      wordSparksRef.current = [];

      sampled.forEach((pt, idx) => {
        const tx = originX + (pt.x - offW / 2);
        const ty = originY + (pt.y - offH / 2);
        wordSparksRef.current.push({
          x: originX + (Math.random() - 0.5) * 28,
          y: originY + 26 + (Math.random() - 0.5) * 20,
          tx,
          ty,
          vx: (Math.random() - 0.5) * 2,
          vy: (Math.random() - 0.5) * 2,
          color: idx % 4 === 0 ? '#ffffff' : colors[idx % colors.length],
          size: 1.8 + Math.random() * 1.4,
          age: 0,
          holdFrames: 145 + Math.floor(Math.random() * 35),
          alpha: 1,
          phase: Math.random() * Math.PI * 2,
        });
      });

      spawnShockwave(originX, originY, themeRef.current.accentSoft, Math.min(w * 0.42, 340));
      spawnShockwave(originX, originY, themeRef.current.secondary, Math.min(w * 0.3, 240));
      musicEngine.playFireworkBurst(1.0, 0, 'grand', true);
    };

    const spawnConfetti = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const colors = [...themeRef.current.fireworkColors, '#fde68a', '#38bdf8', '#f0abfc'];

      for (let i = 0; i < 95; i++) {
        const fromCenter = i % 2 === 0;
        const x = fromCenter ? w * 0.5 : w * (0.2 + Math.random() * 0.6);
        const y = fromCenter ? h * 0.42 : -15 - Math.random() * 60;
        const angle = fromCenter ? -Math.PI / 2 + (Math.random() - 0.5) * 1.9 : Math.PI / 2 + (Math.random() - 0.5) * 0.5;
        const speed = fromCenter ? 4 + Math.random() * 8 : 2 + Math.random() * 3.5;

        confettiRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (fromCenter ? 2.5 : 0),
          w: 5 + Math.random() * 6,
          h: 3 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.24,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1,
          tiltPhase: Math.random() * Math.PI * 2,
        });
      }
    };

    useImperativeHandle(ref, () => ({
      launchBurst: (clientX?: number, clientY?: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        if (clientX !== undefined && clientY !== undefined) {
          const x = clientX - rect.left;
          const y = clientY - rect.top;
          if (y >= 0 && y <= rect.height) {
            explodeAt(x, y, undefined, true);
            return;
          }
        }
        launchShell(undefined, undefined, true);
      },
      launchSalvo: (count = 5) => {
        for (let i = 0; i < count; i++) {
          const tid = window.setTimeout(() => launchShell(undefined, undefined, true), i * 240);
          timersRef.current.push(tid);
        }
      },
      launchWordBurst: (text: string) => {
        createWordBurst(text);
      },
      spawnTrail: (clientX: number, clientY: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;
        const shape = trailShapeRef.current;
        const colors = themeRef.current.fireworkColors;
        const count = shape === 'sparks' ? 2 : 1;
        for (let i = 0; i < count; i++) {
          if (trailsRef.current.length > 96) trailsRef.current.shift();
          const isHeart = shape === 'hearts';
          const isStar = shape === 'stars';
          trailsRef.current.push({
            x: x + (Math.random() - 0.5) * 10,
            y: y + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * (isHeart ? 0.75 : 1.15),
            vy: (Math.random() - 0.5) * 0.75 - (isHeart ? 0.85 : 0.35),
            size: isHeart
              ? 4.6 + Math.random() * 2.8
              : isStar
                ? 4.2 + Math.random() * 3.0
                : 2.2 + Math.random() * 2.4,
            alpha: 0.92,
            color: colors[Math.floor(Math.random() * colors.length)],
            shape,
            rotation: (Math.random() - 0.5) * (isHeart ? 0.6 : Math.PI),
            rotSpeed: (Math.random() - 0.5) * (isHeart ? 0.03 : 0.09),
          });
        }
      },
      triggerConfetti: () => {
        spawnConfetti();
      },
    }));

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
      let stars: Star[] = [];
      let motes: Mote[] = [];

      const seedBackdrop = () => {
        stars = Array.from({ length: Math.min(130, Math.floor((width * height) / 11000)) }, () => ({
          x: Math.random() * width,
          y: Math.random() * height * 0.85,
          radius: 0.6 + Math.random() * 1.4,
          baseAlpha: 0.18 + Math.random() * 0.52,
          phase: Math.random() * Math.PI * 2,
          speed: 0.008 + Math.random() * 0.022,
        }));

        motes = Array.from({ length: 42 }, () => ({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.28,
          vy: -(0.18 + Math.random() * 0.42),
          size: 0.8 + Math.random() * 2.1,
          alpha: 0.16 + Math.random() * 0.45,
          color: Math.random() > 0.35 ? themeRef.current.accent : themeRef.current.secondary,
        }));
      };

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        canvas.width = Math.max(1, Math.floor(width * dpr));
        canvas.height = Math.max(1, Math.floor(height * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        seedBackdrop();
      };

      resize();
      window.addEventListener('resize', resize);

      let frameId = 0;
      let autoTimer = 0;
      let time = 0;

      // Welcoming distant bursts shortly after mount
      if (!prefersReduced) {
        timersRef.current.push(window.setTimeout(() => launchShell(width * 0.22, height * 0.26), 450));
        timersRef.current.push(window.setTimeout(() => launchShell(width * 0.78, height * 0.22), 1000));
      }

      const draw = () => {
        const spd = Math.max(0.1, Math.min(3, speedRef.current));
        time += spd;
        const t = themeRef.current;
        const audio = musicEngine.getVisualizerData();
        const energyBoost = playingRef.current ? audio.energy * 0.42 : 0;

        ctx.clearRect(0, 0, width, height);

        // Ambient deep glow pools driven subtly by music energy
        const leftGlow = ctx.createRadialGradient(
          width * 0.25,
          height * 0.25,
          10,
          width * 0.25,
          height * 0.25,
          Math.max(width, height) * 0.55
        );
        leftGlow.addColorStop(0, `rgba(${t.glowRgb}, ${0.09 + energyBoost * 0.18})`);
        leftGlow.addColorStop(1, 'rgba(2, 5, 12, 0)');
        ctx.fillStyle = leftGlow;
        ctx.fillRect(0, 0, width, height);

        const rightGlow = ctx.createRadialGradient(
          width * 0.78,
          height * 0.3,
          10,
          width * 0.78,
          height * 0.3,
          Math.max(width, height) * 0.48
        );
        rightGlow.addColorStop(0, `rgba(${t.secondaryRgb}, ${0.07 + energyBoost * 0.14})`);
        rightGlow.addColorStop(1, 'rgba(2, 5, 12, 0)');
        ctx.fillStyle = rightGlow;
        ctx.fillRect(0, 0, width, height);

        // Twinkling stars
        for (const s of stars) {
          s.phase += s.speed * spd;
          const alpha = s.baseAlpha * (0.55 + 0.45 * Math.sin(s.phase));
          ctx.fillStyle = `rgba(226, 242, 255, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Rising holographic light motes / floating sparks
        for (const m of motes) {
          if (!prefersReduced) {
            m.x += m.vx * spd;
            m.y += m.vy * spd * (1 + energyBoost * 1.4);
            if (m.y < -10) {
              m.y = height + 10;
              m.x = Math.random() * width;
            }
            if (m.x < -10) m.x = width + 10;
            if (m.x > width + 10) m.x = -10;
          }
          const colorRgb = hexToRgb(m.color === t.secondary ? t.secondary : t.accent);
          ctx.fillStyle = `rgba(${colorRgb}, ${(m.alpha + energyBoost * 0.25).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
          ctx.fill();
        }

        // Auto fireworks interval scaled smoothly with speed slider
        if (autoRef.current && !prefersReduced) {
          autoTimer += spd;
          const interval = playingRef.current ? 78 : 112;
          if (autoTimer >= interval) {
            autoTimer = Math.floor(Math.random() * 24);
            launchShell();
          }
        }

        // Expanding shockwave rings
        const nextWaves: Shockwave[] = [];
        for (const w of shockwavesRef.current) {
          w.radius += ((w.maxRadius - w.radius) * 0.08 + 1.8) * spd;
          w.alpha -= 0.024 * spd;
          if (w.alpha > 0.02) {
            const rgb = hexToRgb(w.color);
            ctx.strokeStyle = `rgba(${rgb}, ${(w.alpha * 0.72).toFixed(3)})`;
            ctx.lineWidth = 2.2 * w.alpha + 0.5;
            ctx.beginPath();
            ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
            ctx.stroke();
            nextWaves.push(w);
          }
        }
        shockwavesRef.current = nextWaves;

        // Magic cursor / touch particle trail (stars, hearts, or digital sparks)
        const trailShrink = Math.pow(0.974, spd);
        const nextTrails: TrailDust[] = [];
        for (const tr of trailsRef.current) {
          tr.x += tr.vx * spd;
          tr.y += tr.vy * spd;
          tr.rotation += tr.rotSpeed * spd;
          tr.alpha -= (tr.shape === 'sparks' ? 0.034 : 0.026) * spd;
          tr.size *= trailShrink;
          if (tr.alpha > 0.03) {
            const rgb = hexToRgb(tr.color);
            ctx.save();
            ctx.translate(tr.x, tr.y);
            ctx.rotate(tr.rotation);

            if (tr.shape === 'stars') {
              const r = tr.size;
              const inner = r * 0.32;
              ctx.fillStyle = `rgba(${rgb}, ${tr.alpha.toFixed(3)})`;
              ctx.beginPath();
              for (let k = 0; k < 8; k++) {
                const rad = k % 2 === 0 ? r : inner;
                const ang = (k * Math.PI) / 4;
                const px = Math.cos(ang) * rad;
                const py = Math.sin(ang) * rad;
                if (k === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
              ctx.closePath();
              ctx.fill();
              // Crisp white specular core
              ctx.fillStyle = `rgba(255, 255, 255, ${(tr.alpha * 0.88).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(0, 0, Math.max(0.8, r * 0.24), 0, Math.PI * 2);
              ctx.fill();
            } else if (tr.shape === 'hearts') {
              const r = tr.size * 0.92;
              ctx.fillStyle = `rgba(${rgb}, ${tr.alpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(0, r * 0.72);
              ctx.bezierCurveTo(-r * 1.25, r * 0.04, -r * 1.12, -r * 0.95, 0, -r * 0.32);
              ctx.bezierCurveTo(r * 1.12, -r * 0.95, r * 1.25, r * 0.04, 0, r * 0.72);
              ctx.closePath();
              ctx.fill();
              ctx.strokeStyle = `rgba(255, 255, 255, ${(tr.alpha * 0.45).toFixed(3)})`;
              ctx.lineWidth = 0.8;
              ctx.stroke();
            } else {
              // Crisp digital sparks: elongated diamond streak + glowing core
              const ang = Math.atan2(tr.vy, tr.vx);
              ctx.rotate(-tr.rotation + ang);
              const len = tr.size * 2.2;
              const thick = tr.size * 0.58;
              ctx.fillStyle = `rgba(${rgb}, ${tr.alpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(len, 0);
              ctx.lineTo(0, thick);
              ctx.lineTo(-len * 0.75, 0);
              ctx.lineTo(0, -thick);
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = `rgba(255, 255, 255, ${(tr.alpha * 0.9).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(len * 0.15, 0, Math.max(0.7, thick * 0.55), 0, Math.PI * 2);
              ctx.fill();
            }

            ctx.restore();
            nextTrails.push(tr);
          }
        }
        trailsRef.current = nextTrails;

        // Launching firework shells
        const remainingShells: Shell[] = [];
        for (const sh of shellsRef.current) {
          sh.trail.push({ x: sh.x, y: sh.y });
          if (sh.trail.length > 9) sh.trail.shift();

          sh.x += sh.vx * spd;
          sh.y += sh.vy * spd;
          sh.vy += 0.08 * spd;

          const rgb = hexToRgb(sh.color);
          for (let i = 0; i < sh.trail.length; i++) {
            const p = sh.trail[i];
            const ratio = i / sh.trail.length;
            ctx.fillStyle = `rgba(${rgb}, ${(ratio * 0.55).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 1.8 * ratio + 0.5, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(sh.x, sh.y, 2.2, 0, Math.PI * 2);
          ctx.fill();

          if (sh.y <= sh.targetY || sh.vy >= 0) {
            explodeAt(sh.x, sh.y, sh.color);
          } else {
            remainingShells.push(sh);
          }
        }
        shellsRef.current = remainingShells;

        // Firework radial sparks
        const sparkDrag = Math.pow(0.985, spd);
        const remainingSparks: Spark[] = [];
        ctx.lineCap = 'round';
        for (const sp of sparksRef.current) {
          sp.prevX = sp.x;
          sp.prevY = sp.y;
          sp.vx *= sparkDrag;
          sp.vy = sp.vy * sparkDrag + sp.gravity * spd;
          sp.x += sp.vx * spd;
          sp.y += sp.vy * spd;
          sp.alpha -= sp.decay * spd;

          if (sp.alpha > 0.02) {
            const twinkleFactor = sp.twinkle && Math.floor(time) % 5 === 0 ? 0.45 : 1;
            const alpha = Math.max(0, Math.min(1, sp.alpha * twinkleFactor));
            const rgb = hexToRgb(sp.color);

            ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = sp.size;
            ctx.beginPath();
            ctx.moveTo(sp.prevX, sp.prevY);
            ctx.lineTo(sp.x, sp.y);
            ctx.stroke();

            remainingSparks.push(sp);
          }
        }
        sparksRef.current = remainingSparks;

        // Sky Name / Word Fireworks!
        const wordEase = 1 - Math.pow(1 - 0.12, spd);
        const nextWordSparks: WordSpark[] = [];
        for (const ws of wordSparksRef.current) {
          ws.age += spd;
          if (ws.age < ws.holdFrames) {
            // Ease smoothly into letter formation and shimmer in place
            ws.x += (ws.tx - ws.x) * wordEase;
            ws.y += (ws.ty - ws.y) * wordEase;
            ws.alpha = Math.min(1, ws.age / 14);
          } else {
            // Gracefully dissolve downward with soft firework gravity
            ws.x += ws.vx * 0.35 * spd;
            ws.y += (ws.vy * 0.25 + 0.65) * spd;
            ws.vy += 0.032 * spd;
            ws.alpha -= 0.015 * spd;
          }

          if (ws.alpha > 0.02) {
            const twinkle = 0.72 + 0.28 * Math.sin(time * 0.16 + ws.phase);
            const alpha = ws.alpha * twinkle;
            const rgb = hexToRgb(ws.color);

            // Soft starlight glow
            ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.36).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(ws.x, ws.y, ws.size * 2.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(ws.x, ws.y, ws.size * 0.78, 0, Math.PI * 2);
            ctx.fill();

            nextWordSparks.push(ws);
          }
        }
        wordSparksRef.current = nextWordSparks;

        // Holographic confetti shower
        const nextConfetti: ConfettiPiece[] = [];
        for (const c of confettiRef.current) {
          c.vx *= sparkDrag;
          c.vy += 0.12 * spd;
          c.x += (c.vx + Math.sin(time * 0.08 + c.tiltPhase) * 0.7) * spd;
          c.y += c.vy * spd;
          c.rot += c.rotSpeed * spd;
          if (c.y > height * 0.75) {
            c.alpha -= 0.018 * spd;
          }
          if (c.alpha > 0.02 && c.y < height + 30) {
            const rgb = hexToRgb(c.color);
            ctx.save();
            ctx.translate(c.x, c.y);
            ctx.rotate(c.rot);
            ctx.fillStyle = `rgba(${rgb}, ${c.alpha.toFixed(3)})`;
            ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
            ctx.restore();
            nextConfetti.push(c);
          }
        }
        confettiRef.current = nextConfetti;

        // Synchronized subtle audio bars along the bottom horizon
        if (playingRef.current && audio.bars.length > 0) {
          const barCount = audio.bars.length;
          const totalWidth = Math.min(width * 0.46, 520);
          const startX = (width - totalWidth) / 2;
          const gap = 5;
          const barW = Math.max(2, (totalWidth - gap * (barCount - 1)) / barCount);
          const baseY = height - 6;

          for (let i = 0; i < barCount; i++) {
            const val = audio.bars[i];
            const barH = Math.max(3, val * 42);
            const x = startX + i * (barW + gap);
            const grad = ctx.createLinearGradient(0, baseY - barH, 0, baseY);
            grad.addColorStop(0, `rgba(${t.secondaryRgb}, ${(0.25 + val * 0.55).toFixed(3)})`);
            grad.addColorStop(1, `rgba(${t.glowRgb}, ${(0.18 + val * 0.45).toFixed(3)})`);
            ctx.fillStyle = grad;
            ctx.fillRect(x, baseY - barH, barW, barH);
          }
        }

        frameId = window.requestAnimationFrame(draw);
      };

      frameId = window.requestAnimationFrame(draw);

      return () => {
        window.cancelAnimationFrame(frameId);
        window.removeEventListener('resize', resize);
        for (const tid of timersRef.current) {
          window.clearTimeout(tid);
        }
        timersRef.current = [];
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
    );
  }
);
