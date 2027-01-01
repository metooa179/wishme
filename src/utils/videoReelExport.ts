import { createReelAudioStream } from '../audio/reelAudioSynth';
import {
  buildDressImageFilter,
  getDressById,
  HOLO_THEMES,
  WISH_PRESETS,
  type GreetingCardData,
  type TrackId,
} from '../types';

export type ReelFormat = 'reels' | 'widescreen' | 'square';
export type ReelCaptionStyle = 'cinematic' | 'bold-glow' | 'minimal' | 'gold-serif';

interface ReelDimensions {
  width: number;
  height: number;
  label: string;
}

const FORMAT_SIZES: Record<ReelFormat, ReelDimensions> = {
  reels: { width: 720, height: 1280, label: '9:16 Reels / Status' },
  widescreen: { width: 1280, height: 720, label: '16:9 Widescreen' },
  square: { width: 720, height: 720, label: '1:1 Square' },
};

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  isDiamond?: boolean;
}

function drawDiamondSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.9);
  ctx.quadraticCurveTo(0, 0, r * 1.9, 0);
  ctx.quadraticCurveTo(0, 0, 0, r * 1.9);
  ctx.quadraticCurveTo(0, 0, -r * 1.9, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r * 1.9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

interface AmbientStar {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  drift: number;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function pickBestMimeType(withAudio: boolean): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', ext: 'webm' };
  }
  const candidates: Array<{ mimeType: string; ext: string }> = withAudio
    ? [
        { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
        { mimeType: 'video/mp4', ext: 'mp4' },
        { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
        { mimeType: 'video/webm', ext: 'webm' },
      ]
    : [
        { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
        { mimeType: 'video/mp4', ext: 'mp4' },
        { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
        { mimeType: 'video/webm', ext: 'webm' },
      ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: '', ext: 'webm' };
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    } else {
      line = candidate;
    }
  }
  if (line) {
    if (lines.length < maxLines) {
      lines.push(line);
    }
  }
  return lines.slice(0, maxLines);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export interface VideoReelOptions {
  card: GreetingCardData;
  year: number;
  format: ReelFormat;
  durationSec?: number;
  customImageSrc?: string | null;
  includeAudio?: boolean;
  trackId?: TrackId;
  captionStyle?: ReelCaptionStyle;
  enableZoom?: boolean;
  sparkleBursts?: boolean;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}

export interface VideoReelResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  hasAudio: boolean;
}

export function isVideoReelSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function'
  );
}

export async function exportGreetingVideoReel({
  card,
  year,
  format,
  durationSec = 6,
  customImageSrc,
  includeAudio = true,
  trackId = 'midnight',
  captionStyle = 'cinematic',
  enableZoom = true,
  sparkleBursts = true,
  onProgress,
  signal,
}: VideoReelOptions): Promise<VideoReelResult> {
  if (!isVideoReelSupported()) {
    throw new Error('Video recording is not supported in this browser.');
  }

  const { width, height } = FORMAT_SIZES[format];
  const theme = HOLO_THEMES[card.theme];
  const dress = getDressById(card.dress);
  const portraitSrc = customImageSrc || dress.imagePath;
  const img = await loadImage(portraitSrc);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  const fps = 30;
  const videoStream = canvas.captureStream(fps);
  const audioHandle = includeAudio ? createReelAudioStream(trackId, durationSec) : null;
  let hasAudio = Boolean(audioHandle);

  const combinedStream = new MediaStream();
  videoStream.getVideoTracks().forEach((tr) => combinedStream.addTrack(tr));
  if (audioHandle) {
    combinedStream.addTrack(audioHandle.audioTrack);
  }

  let picked = pickBestMimeType(hasAudio);
  const makeRecorder = (streamToRecord: MediaStream, mime: string) => {
    const opts: MediaRecorderOptions = {
      videoBitsPerSecond: format === 'widescreen' ? 3_800_000 : 3_200_000,
    };
    if (mime) opts.mimeType = mime;
    if (hasAudio && streamToRecord.getAudioTracks().length > 0) {
      opts.audioBitsPerSecond = 128_000;
    }
    return new MediaRecorder(streamToRecord, opts);
  };

  let recorder: MediaRecorder;
  let activeStream: MediaStream = combinedStream;
  try {
    recorder = makeRecorder(combinedStream, picked.mimeType);
  } catch {
    // Graceful fallback to video-only if browser rejects muxed audio codec
    audioHandle?.stop();
    hasAudio = false;
    picked = pickBestMimeType(false);
    activeStream = videoStream;
    recorder = makeRecorder(videoStream, picked.mimeType);
  }

  const { mimeType, ext } = picked;
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  // Seed deterministic ambient stars
  const stars: AmbientStar[] = Array.from({ length: 78 }, (_, i) => ({
    x: ((i * 197.3) % 100) / 100,
    y: ((i * 313.7) % 100) / 100,
    r: 0.8 + (i % 4) * 0.65,
    phase: i * 0.71,
    speed: 1.5 + (i % 5) * 0.45,
    drift: 0.008 + (i % 3) * 0.004,
  }));

  const palette = [theme.accent, theme.accentSoft, theme.secondary, '#ffffff', '#fde047'];
  const sparks: Spark[] = [];

  const spawnBurst = (bx: number, by: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.28;
      const spd = 85 + Math.random() * 210;
      sparks.push({
        x: bx,
        y: by,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.85 + Math.random() * 0.55,
        color: palette[i % palette.length],
        size: 1.6 + Math.random() * 2.2,
        isDiamond: sparkleBursts && i % 4 === 0,
      });
    }
  };

  // Pre-seed soft diamond bokeh sparkles orbiting portrait
  const glintSeeds = Array.from({ length: 14 }, (_, i) => ({
    angle: (Math.PI * 2 * i) / 14,
    radiusScale: 0.58 + (i % 3) * 0.14,
    phase: i * 1.13,
    size: 3.5 + (i % 4) * 1.8,
  }));

  const isHi = card.lang === 'hi';
  const headline = isHi ? `नव वर्ष ${year}` : `Happy New Year ${year}`;
  const defaultMsg = isHi ? WISH_PRESETS[0].bodyHi : WISH_PRESETS[0].bodyEn;
  const message = (card.message || defaultMsg).trim();
  const recipient = card.recipient.trim();
  const sender = card.sender.trim();
  const imageFilter = customImageSrc
    ? 'none'
    : buildDressImageFilter(
        dress.id === 'sapphire' ? theme.imageFilter : 'none',
        card.dressShade
      );

  // Schedule burst intervals cleanly
  const burstTimes = [0.15, 0.9, 1.75, 2.6, 3.45, 4.35, 5.15];
  let nextBurstIdx = 0;

  // Frame drawing helper
  const drawFrame = (tSec: number, dt: number) => {
    const progress = Math.min(1, tSec / durationSec);

    // Spawn scheduled celebratory bursts
    while (nextBurstIdx < burstTimes.length && tSec >= burstTimes[nextBurstIdx]) {
      const bx = width * (0.18 + ((nextBurstIdx * 0.37) % 0.64));
      const by = height * (0.14 + ((nextBurstIdx * 0.23) % 0.38));
      spawnBurst(bx, by, 34);
      nextBurstIdx++;
    }

    // 1. Deep midnight background gradient
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#040a1a');
    bg.addColorStop(0.52, '#02050c');
    bg.addColorStop(1, '#060c1f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // 2. Pulsing holographic radial aura
    const pulse = 0.85 + Math.sin(tSec * 2.6) * 0.15;
    const auraX = format === 'widescreen' ? width * 0.28 : width * 0.5;
    const auraY = format === 'widescreen' ? height * 0.5 : format === 'square' ? height * 0.38 : height * 0.36;
    const auraR = Math.max(width, height) * 0.52 * pulse;
    const aura = ctx.createRadialGradient(auraX, auraY, 10, auraX, auraY, auraR);
    aura.addColorStop(0, `rgba(${theme.glowRgb}, 0.34)`);
    aura.addColorStop(0.55, `rgba(${theme.glowRgb}, 0.08)`);
    aura.addColorStop(1, 'rgba(2,5,12,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);

    // 3. Twinkling stars & dust
    for (const s of stars) {
      const sy = ((s.y - tSec * s.drift) % 1 + 1) % 1;
      const alpha = 0.25 + 0.7 * (0.5 + 0.5 * Math.sin(tSec * s.speed + s.phase));
      ctx.fillStyle = `rgba(234,243,255,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x * width, sy * height, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Portrait card layout
    let pX = 0;
    let pY = 0;
    let pW = 0;
    let pH = 0;

    if (format === 'reels') {
      pW = width * 0.62;
      pH = pW * 1.24;
      pX = (width - pW) / 2;
      pY = height * 0.16 + Math.sin(tSec * 2.1) * 7;
    } else if (format === 'widescreen') {
      pH = height * 0.76;
      pW = pH * 0.8;
      pX = width * 0.08;
      pY = (height - pH) / 2 + Math.sin(tSec * 2.1) * 6;
    } else {
      pW = width * 0.42;
      pH = pW * 1.18;
      pX = (width - pW) / 2;
      pY = height * 0.12 + Math.sin(tSec * 2.1) * 5;
    }

    // Rotating orbital holo rings behind portrait
    ctx.save();
    ctx.translate(pX + pW / 2, pY + pH / 2);
    ctx.strokeStyle = `rgba(${theme.glowRgb}, 0.35)`;
    ctx.lineWidth = 2;
    ctx.rotate(tSec * 0.38);
    ctx.beginPath();
    ctx.ellipse(0, 0, pW * 0.68, pW * 0.24, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.rotate(-tSec * 0.72 + Math.PI / 3);
    ctx.strokeStyle = `${theme.accentSoft}66`;
    ctx.beginPath();
    ctx.ellipse(0, 0, pW * 0.64, pW * 0.21, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Glowing portrait frame
    ctx.save();
    ctx.shadowColor = theme.accent;
    ctx.shadowBlur = 32;
    drawRoundedRectPath(ctx, pX, pY, pW, pH, 24);
    ctx.fillStyle = 'rgba(4, 10, 24, 0.88)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = `rgba(${theme.glowRgb}, 0.85)`;
    ctx.stroke();
    ctx.restore();

    // Clip and render portrait photo
    ctx.save();
    drawRoundedRectPath(ctx, pX + 2, pY + 2, pW - 4, pH - 4, 22);
    ctx.clip();
    if (img) {
      ctx.filter = imageFilter;
      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const boxAspect = pW / pH;
      const easedProg = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
      const zoom = enableZoom ? 1 + 0.12 * easedProg : 1;
      let dw = pW;
      let dh = pH;
      let dx = pX;
      let dy = pY;
      if (imgAspect > boxAspect) {
        dw = pH * imgAspect;
        dx = pX - (dw - pW) * 0.5;
      } else {
        dh = pW / imgAspect;
        dy = pY - (dh - pH) * 0.16;
      }
      const zoomedW = dw * zoom;
      const zoomedH = dh * zoom;
      const zoomedX = dx - (zoomedW - dw) * 0.5;
      const zoomedY = dy - (zoomedH - dh) * (0.28 + easedProg * 0.08);
      ctx.drawImage(img, zoomedX, zoomedY, zoomedW, zoomedH);
      ctx.filter = 'none';
    }
    // Sweeping holographic scan beam
    const beamY = pY + ((tSec * 0.45) % 1) * (pH + 80) - 40;
    const beamGrad = ctx.createLinearGradient(0, beamY - 26, 0, beamY + 26);
    beamGrad.addColorStop(0, 'rgba(255,255,255,0)');
    beamGrad.addColorStop(0.5, `rgba(${theme.glowRgb}, 0.34)`);
    beamGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(pX, beamY - 26, pW, 52);

    // Subtle scanlines
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let y = pY; y < pY + pH; y += 6) {
      ctx.fillRect(pX, y, pW, 1);
    }
    ctx.restore();

    // 5. Fireworks & diamond sparkle bursts layer
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sparks.splice(i, 1);
        continue;
      }
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 170 * dt;
      sp.vx *= 0.98;
      const a = 1 - sp.life / sp.maxLife;
      if (sp.isDiamond) {
        drawDiamondSparkle(ctx, sp.x, sp.y, sp.size * (0.7 + 0.8 * a), sp.color, a);
      } else {
        ctx.globalAlpha = Math.max(0, a);
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    if (sparkleBursts) {
      const pcx = pX + pW / 2;
      const pcy = pY + pH / 2;
      for (const g of glintSeeds) {
        const twinkle = Math.pow(0.5 + 0.5 * Math.sin(tSec * 3.8 + g.phase), 2);
        if (twinkle < 0.18) continue;
        const gx = pcx + Math.cos(g.angle + tSec * 0.18) * (pW * g.radiusScale);
        const gy = pcy + Math.sin(g.angle + tSec * 0.18) * (pH * g.radiusScale * 0.82);
        drawDiamondSparkle(
          ctx,
          gx,
          gy,
          g.size * (0.65 + 0.6 * twinkle),
          captionStyle === 'gold-serif' ? '#fde68a' : theme.accentSoft,
          twinkle * 0.85
        );
      }
    }

    // 6. Crisp typography block (4 caption styles)
    ctx.save();
    const fadeIn = Math.min(1, tSec / 0.6);
    const fadeOut = progress > 0.9 ? Math.max(0, (1 - progress) / 0.1) : 1;
    ctx.globalAlpha = Math.min(1, fadeIn * 0.96 + 0.04) * Math.max(0.25, fadeOut);

    const isGold = captionStyle === 'gold-serif';
    const isBoldGlow = captionStyle === 'bold-glow';
    const isMinimal = captionStyle === 'minimal';

    const titleColor = isGold ? '#fef3c7' : '#ffffff';
    const accentTextColor = isGold ? '#fbbf24' : theme.accent;
    const softTextColor = isGold ? '#fde68a' : theme.accentSoft;
    const glowColor = isGold ? '#f59e0b' : theme.accent;
    const headlineShadowBlur = isBoldGlow ? 38 : isMinimal ? 0 : isGold ? 28 : 22;
    const headlineWeight = isMinimal ? '500' : isBoldGlow ? '800' : '700';
    const headlineFontFamily = isBoldGlow
      ? '"Outfit", "Noto Sans Devanagari", sans-serif'
      : '"Cormorant Garamond", "Noto Sans Devanagari", serif';

    const drawRecipientBadge = (label: string, cx: number, cy: number, fontSize: number, align: CanvasTextAlign) => {
      ctx.font = `600 ${fontSize}px "Outfit", "Noto Sans Devanagari", sans-serif`;
      if (isBoldGlow) {
        const metrics = ctx.measureText(label);
        const padX = 22;
        const boxW = metrics.width + padX * 2;
        const boxH = fontSize + 18;
        const bx = align === 'center' ? cx - boxW / 2 : cx;
        const by = cy - fontSize - 2;
        ctx.save();
        drawRoundedRectPath(ctx, bx, by, boxW, boxH, 999);
        ctx.fillStyle = `rgba(${theme.glowRgb}, 0.24)`;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = accentTextColor;
        ctx.stroke();
        ctx.restore();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, bx + boxW / 2, cy);
        ctx.textAlign = align;
      } else {
        ctx.fillStyle = accentTextColor;
        ctx.fillText(label, cx, cy);
      }
    };

    const drawGoldDivider = (cx: number, y: number, halfW: number) => {
      if (!isGold) return;
      ctx.save();
      const grad = ctx.createLinearGradient(cx - halfW, y, cx + halfW, y);
      grad.addColorStop(0, 'rgba(251,191,36,0)');
      grad.addColorStop(0.5, '#fbbf24');
      grad.addColorStop(1, 'rgba(251,191,36,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - halfW, y);
      ctx.lineTo(cx + halfW, y);
      ctx.stroke();
      ctx.restore();
    };

    if (format === 'widescreen') {
      const tx = width * 0.44;
      const maxTW = width * 0.48;
      ctx.textAlign = 'left';

      ctx.font = '600 17px "JetBrains Mono", monospace';
      ctx.fillStyle = softTextColor;
      ctx.fillText(isHi ? `होलोग्राफिक उत्सव · ${year}` : `HOLOGRAPHIC EDITION · ${year}`, tx, height * 0.22);

      ctx.font = `${headlineWeight} ${isMinimal ? 56 : 66}px ${headlineFontFamily}`;
      ctx.fillStyle = titleColor;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = headlineShadowBlur;
      ctx.fillText(headline, tx, height * 0.34);
      ctx.shadowBlur = 0;

      if (isGold) drawGoldDivider(tx + 120, height * 0.375, 120);

      if (recipient) {
        drawRecipientBadge(isHi ? `प्रिय ${recipient}` : `For ${recipient}`, tx, height * 0.45, 27, 'left');
      }

      ctx.font = `${isMinimal ? '300' : '400'} 26px "Outfit", "Noto Sans Devanagari", sans-serif`;
      ctx.fillStyle = isGold ? '#fef9c3' : '#dce8fb';
      const lines = wrapTextLines(ctx, message, maxTW, 4);
      let ly = recipient ? height * 0.55 : height * 0.48;
      for (const l of lines) {
        ctx.fillText(l, tx, ly);
        ly += 38;
      }

      if (sender) {
        ctx.font = '600 22px "Outfit", "Noto Sans Devanagari", sans-serif';
        ctx.fillStyle = softTextColor;
        ctx.fillText(isHi ? `— ${sender} की ओर से` : `— With love, ${sender}`, tx, height * 0.80);
      }
    } else if (format === 'reels') {
      const cx = width / 2;
      ctx.textAlign = 'center';

      ctx.font = '600 17px "JetBrains Mono", monospace';
      ctx.fillStyle = softTextColor;
      ctx.fillText(isHi ? `होलोग्राफिक उत्सव` : `HOLOGRAPHIC EDITION`, cx, height * 0.082);

      ctx.font = `${headlineWeight} ${isMinimal ? 48 : 54}px ${headlineFontFamily}`;
      ctx.fillStyle = titleColor;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = headlineShadowBlur;
      ctx.fillText(headline, cx, height * 0.13);
      ctx.shadowBlur = 0;

      const textStart = pY + pH + 72;
      if (isGold) drawGoldDivider(cx, textStart - 34, 140);
      if (recipient) {
        drawRecipientBadge(isHi ? `प्रिय ${recipient}` : `Dear ${recipient}`, cx, textStart, 31, 'center');
      }

      ctx.font = `${isMinimal ? '300' : '400'} 28px "Outfit", "Noto Sans Devanagari", sans-serif`;
      ctx.fillStyle = isGold ? '#fef9c3' : '#e2eeff';
      const lines = wrapTextLines(ctx, message, width * 0.82, 4);
      let ly = textStart + (recipient ? 58 : 10);
      for (const l of lines) {
        ctx.fillText(l, cx, ly);
        ly += 42;
      }

      if (sender) {
        ctx.font = '600 24px "Outfit", "Noto Sans Devanagari", sans-serif';
        ctx.fillStyle = softTextColor;
        ctx.fillText(isHi ? `— ${sender}` : `— ${sender}`, cx, height * 0.90);
      }

      ctx.font = '500 15px "JetBrains Mono", monospace';
      ctx.fillStyle = isGold ? 'rgba(253,230,138,0.65)' : 'rgba(203,213,225,0.6)';
      ctx.fillText(`HOLOGRAPHIC NEW YEAR ${year}`, cx, height * 0.955);
    } else {
      const cx = width / 2;
      ctx.textAlign = 'center';

      ctx.font = `${headlineWeight} ${isMinimal ? 38 : 42}px ${headlineFontFamily}`;
      ctx.fillStyle = titleColor;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = headlineShadowBlur;
      ctx.fillText(headline, cx, height * 0.08);
      ctx.shadowBlur = 0;

      const textStart = pY + pH + 46;
      if (isGold) drawGoldDivider(cx, textStart - 24, 95);
      if (recipient) {
        drawRecipientBadge(isHi ? `प्रिय ${recipient}` : `For ${recipient}`, cx, textStart, 23, 'center');
      }

      ctx.font = `${isMinimal ? '300' : '400'} 22px "Outfit", "Noto Sans Devanagari", sans-serif`;
      ctx.fillStyle = isGold ? '#fef9c3' : '#e2eeff';
      const lines = wrapTextLines(ctx, message, width * 0.84, 3);
      let ly = textStart + (recipient ? 42 : 6);
      for (const l of lines) {
        ctx.fillText(l, cx, ly);
        ly += 31;
      }

      if (sender) {
        ctx.font = '600 20px "Outfit", "Noto Sans Devanagari", sans-serif';
        ctx.fillStyle = softTextColor;
        ctx.fillText(isHi ? `— ${sender}` : `— ${sender}`, cx, height * 0.94);
      }
    }
    ctx.restore();

    // Crisp neon outer border shimmer
    ctx.save();
    ctx.strokeStyle = `rgba(${theme.glowRgb}, ${0.35 + 0.25 * Math.sin(tSec * 3.1)})`;
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, width - 20, height - 20);
    ctx.restore();
  };

  return new Promise<VideoReelResult>((resolve, reject) => {
    let stopped = false;
    let rafId = 0;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      activeStream.getTracks().forEach((tr) => tr.stop());
      videoStream.getTracks().forEach((tr) => tr.stop());
      audioHandle?.stop();
    };

    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          if (stopped) return;
          stopped = true;
          try {
            recorder.stop();
          } catch {
            // ignore
          }
          cleanup();
          reject(new Error('Export cancelled.'));
        },
        { once: true }
      );
    }

    recorder.onerror = () => {
      if (stopped) return;
      stopped = true;
      cleanup();
      reject(new Error('Recording failed.'));
    };

    recorder.onstop = () => {
      if (stopped) return;
      stopped = true;
      cleanup();
      const finalType = mimeType || 'video/webm';
      const blob = new Blob(chunks, { type: finalType });
      const safeName = `New-Year-${year}-Reel-${format}.${ext}`;
      onProgress?.(100);
      resolve({ blob, filename: safeName, mimeType: finalType, hasAudio });
    };

    drawFrame(0, 0.016);
    recorder.start(120);
    const startTime = performance.now();
    let lastTime = startTime;

    const tick = (now: number) => {
      if (stopped) return;
      const elapsed = (now - startTime) / 1000;
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
      lastTime = now;

      drawFrame(elapsed, dt);
      onProgress?.(Math.min(99, Math.round((elapsed / durationSec) * 100)));

      if (elapsed >= durationSec) {
        try {
          recorder.stop();
        } catch {
          stopped = true;
          cleanup();
          reject(new Error('Could not finalize video.'));
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function canNativeShareLink(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export function canNativeShareBlob(blob: Blob, filename: string): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare !== 'function' || typeof File === 'undefined') return false;
  try {
    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function nativeShareLink(title: string, text: string, url: string): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (!canNativeShareLink()) return 'unsupported';
  try {
    await navigator.share({ title, text, url });
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    return 'unsupported';
  }
}

export async function nativeShareFile(
  blob: Blob,
  filename: string,
  title: string,
  text?: string
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (!canNativeShareBlob(blob, filename)) return 'unsupported';
  try {
    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
    await navigator.share({ title, text, files: [file] });
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    return 'unsupported';
  }
}
