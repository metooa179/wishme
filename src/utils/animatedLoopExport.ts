import {
  buildDressImageFilter,
  getDressById,
  HOLO_THEMES,
  WISH_PRESETS,
  type GreetingCardData,
} from '../types';

export type AnimatedLoopFormat = 'webp' | 'gif';
export type AnimatedLoopAspect = 'card' | 'square' | 'story';

interface AspectSpec {
  width: number;
  height: number;
  labelEn: string;
  labelHi: string;
}

export const LOOP_ASPECTS: Record<AnimatedLoopAspect, AspectSpec> = {
  card: { width: 400, height: 500, labelEn: '4:5 Card', labelHi: '4:5 कार्ड' },
  square: { width: 420, height: 420, labelEn: '1:1 Square', labelHi: '1:1 चौकोर' },
  story: { width: 360, height: 640, labelEn: '9:16 Story', labelHi: '9:16 स्टोरी' },
};

export interface AnimatedLoopOptions {
  card: GreetingCardData;
  year: number;
  format: AnimatedLoopFormat;
  aspect: AnimatedLoopAspect;
  customImageSrc?: string | null;
  durationSec?: number;
  fps?: number;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}

export interface AnimatedLoopResult {
  blob: Blob;
  filename: string;
  format: AnimatedLoopFormat;
  width: number;
  height: number;
  frameCount: number;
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

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

// ---------------------------------------------------------------------------
// 1. Standards-compliant Animated WebP RIFF/VP8X/ANIM/ANMF muxer
// ---------------------------------------------------------------------------

function writeU24LE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = val & 0xff;
  buf[offset + 1] = (val >> 8) & 0xff;
  buf[offset + 2] = (val >> 16) & 0xff;
}

function writeU32LE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = val & 0xff;
  buf[offset + 1] = (val >> 8) & 0xff;
  buf[offset + 2] = (val >> 16) & 0xff;
  buf[offset + 3] = (val >> 24) & 0xff;
}

function makeChunk(fourcc: string, payload: Uint8Array): Uint8Array {
  const pad = payload.length & 1;
  const out = new Uint8Array(8 + payload.length + pad);
  out[0] = fourcc.charCodeAt(0);
  out[1] = fourcc.charCodeAt(1);
  out[2] = fourcc.charCodeAt(2);
  out[3] = fourcc.charCodeAt(3);
  writeU32LE(out, 4, payload.length);
  out.set(payload, 8);
  return out;
}

function extractWebPImageChunks(bytes: Uint8Array): Uint8Array[] {
  // Verify RIFF....WEBP header
  if (
    bytes.length < 12 ||
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'RIFF' ||
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) !== 'WEBP'
  ) {
    throw new Error('Browser did not return a valid WebP frame.');
  }
  const chunks: Uint8Array[] = [];
  let pos = 12;
  while (pos + 8 <= bytes.length) {
    const tag = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
    const size =
      (bytes[pos + 4] |
        (bytes[pos + 5] << 8) |
        (bytes[pos + 6] << 16) |
        (bytes[pos + 7] << 24)) >>>
      0;
    const total = 8 + size + (size & 1);
    if (pos + total > bytes.length) break;
    if (tag === 'VP8 ' || tag === 'VP8L' || tag === 'ALPH') {
      chunks.push(bytes.slice(pos, pos + total));
    }
    pos += total;
  }
  if (chunks.length === 0) {
    throw new Error('Could not extract VP8/VP8L bitstream from WebP frame.');
  }
  return chunks;
}

function muxAnimatedWebP(
  frames: Uint8Array[],
  width: number,
  height: number,
  frameDelayMs: number
): Blob {
  // VP8X header chunk (10 bytes): Animation flag (0x02) + canvas size - 1
  const vp8xPayload = new Uint8Array(10);
  vp8xPayload[0] = 0x02; // Animation bit
  writeU24LE(vp8xPayload, 4, width - 1);
  writeU24LE(vp8xPayload, 7, height - 1);
  const vp8xChunk = makeChunk('VP8X', vp8xPayload);

  // ANIM chunk (6 bytes): background color BGRA + loop count (0 = infinite)
  const animPayload = new Uint8Array(6);
  animPayload[0] = 0x0c; // B
  animPayload[1] = 0x05; // G
  animPayload[2] = 0x02; // R
  animPayload[3] = 0xff; // A
  animPayload[4] = 0x00; // loopCount low
  animPayload[5] = 0x00; // loopCount high (infinite)
  const animChunk = makeChunk('ANIM', animPayload);

  const anmfChunks: Uint8Array[] = [];
  for (const frameBytes of frames) {
    const imgChunks = extractWebPImageChunks(frameBytes);
    let bitstreamLen = 0;
    for (const c of imgChunks) bitstreamLen += c.length;

    const anmfPayload = new Uint8Array(16 + bitstreamLen);
    // frame X/Y = 0,0
    writeU24LE(anmfPayload, 6, width - 1);
    writeU24LE(anmfPayload, 9, height - 1);
    writeU24LE(anmfPayload, 12, Math.max(10, Math.round(frameDelayMs)));
    anmfPayload[15] = 0x02; // blending = do not blend, dispose = none
    let off = 16;
    for (const c of imgChunks) {
      anmfPayload.set(c, off);
      off += c.length;
    }
    anmfChunks.push(makeChunk('ANMF', anmfPayload));
  }

  let bodySize = 4 + vp8xChunk.length + animChunk.length;
  for (const c of anmfChunks) bodySize += c.length;

  const out = new Uint8Array(8 + bodySize);
  out[0] = 0x52; // R
  out[1] = 0x49; // I
  out[2] = 0x46; // F
  out[3] = 0x46; // F
  writeU32LE(out, 4, bodySize);
  out[8] = 0x57; // W
  out[9] = 0x45; // E
  out[10] = 0x42; // B
  out[11] = 0x50; // P

  let offset = 12;
  out.set(vp8xChunk, offset);
  offset += vp8xChunk.length;
  out.set(animChunk, offset);
  offset += animChunk.length;
  for (const c of anmfChunks) {
    out.set(c, offset);
    offset += c.length;
  }

  return new Blob([out], { type: 'image/webp' });
}

function canvasToWebPBytes(canvas: HTMLCanvasElement, quality = 0.84): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob || blob.type !== 'image/webp') {
          reject(new Error('WebP encoding is not supported by this browser. Try GIF instead.'));
          return;
        }
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      },
      'image/webp',
      quality
    );
  });
}

// ---------------------------------------------------------------------------
// 2. Standards-compliant Animated GIF89a encoder (Median-Cut 256 + LZW)
// ---------------------------------------------------------------------------

interface RGB {
  r: number;
  g: number;
  b: number;
}

function buildMedianCutPalette(rgba: Uint8ClampedArray, maxColors = 256): Uint8Array {
  // Subsample pixels to keep quantization snappy (~12k samples per frame)
  const totalPixels = rgba.length / 4;
  const step = Math.max(1, Math.floor(totalPixels / 12000));
  const samples: RGB[] = [];
  for (let i = 0; i < totalPixels; i += step) {
    const o = i * 4;
    samples.push({ r: rgba[o], g: rgba[o + 1], b: rgba[o + 2] });
  }

  const buckets: RGB[][] = [samples];
  while (buckets.length < maxColors) {
    let splitIdx = -1;
    let maxRange = -1;
    let splitChannel: 'r' | 'g' | 'b' = 'r';

    for (let i = 0; i < buckets.length; i++) {
      const bkt = buckets[i];
      if (bkt.length < 2) continue;
      let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
      for (const p of bkt) {
        if (p.r < minR) minR = p.r;
        if (p.r > maxR) maxR = p.r;
        if (p.g < minG) minG = p.g;
        if (p.g > maxG) maxG = p.g;
        if (p.b < minB) minB = p.b;
        if (p.b > maxB) maxB = p.b;
      }
      const rRange = maxR - minR;
      const gRange = maxG - minG;
      const bRange = maxB - minB;
      const range = Math.max(rRange, gRange, bRange);
      if (range > maxRange) {
        maxRange = range;
        splitIdx = i;
        splitChannel = rRange >= gRange && rRange >= bRange ? 'r' : gRange >= bRange ? 'g' : 'b';
      }
    }

    if (splitIdx === -1 || maxRange <= 0) break;
    const target = buckets.splice(splitIdx, 1)[0];
    target.sort((a, b) => a[splitChannel] - b[splitChannel]);
    const mid = target.length >> 1;
    buckets.push(target.slice(0, mid), target.slice(mid));
  }

  const palette = new Uint8Array(maxColors * 3);
  for (let i = 0; i < buckets.length && i < maxColors; i++) {
    const bkt = buckets[i];
    if (bkt.length === 0) continue;
    let sr = 0, sg = 0, sb = 0;
    for (const p of bkt) {
      sr += p.r;
      sg += p.g;
      sb += p.b;
    }
    const len = bkt.length;
    palette[i * 3] = Math.round(sr / len);
    palette[i * 3 + 1] = Math.round(sg / len);
    palette[i * 3 + 2] = Math.round(sb / len);
  }
  return palette;
}

function quantizeFrame(rgba: Uint8ClampedArray, palette: Uint8Array, colorCount: number): Uint8Array {
  const pixelCount = rgba.length / 4;
  const indices = new Uint8Array(pixelCount);
  const cache = new Int16Array(32768);
  cache.fill(-1);

  for (let i = 0; i < pixelCount; i++) {
    const o = i * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let idx = cache[key];
    if (idx === -1) {
      let bestDist = 0x7fffffff;
      let bestIdx = 0;
      for (let c = 0; c < colorCount; c++) {
        const po = c * 3;
        const dr = r - palette[po];
        const dg = g - palette[po + 1];
        const db = b - palette[po + 2];
        const dist = dr * dr + dg * dg + db * db;
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = c;
          if (dist === 0) break;
        }
      }
      idx = bestIdx;
      cache[key] = bestIdx;
    }
    indices[i] = idx;
  }
  return indices;
}

function lzwEncode(indices: Uint8Array, minCodeSize = 8): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const maxTableSize = 4096;

  // Fast open-addressing hash table for (prefix << 8 | byte) -> code
  const tableSize = 8192;
  const keys = new Int32Array(tableSize);
  const vals = new Int16Array(tableSize);
  keys.fill(-1);

  const resetTable = () => {
    keys.fill(-1);
  };

  const out: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;
  const emitBits = (code: number, size: number) => {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      out.push(bitBuf & 0xff);
      bitBuf >>>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;

  emitBits(clearCode, codeSize);
  if (indices.length === 0) {
    emitBits(eoiCode, codeSize);
    if (bitCount > 0) out.push(bitBuf & 0xff);
    return new Uint8Array([minCodeSize, out.length, ...out, 0]);
  }
  let prefix = indices[0];

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const hashKey = (prefix << 8) | k;
    let slot = Math.imul(hashKey, 2654435761) >>> 19;
    let found = -1;
    while (keys[slot] !== -1) {
      if (keys[slot] === hashKey) {
        found = vals[slot];
        break;
      }
      slot = (slot + 1) & (tableSize - 1);
    }

    if (found !== -1) {
      prefix = found;
    } else {
      emitBits(prefix, codeSize);
      if (nextCode < maxTableSize) {
        keys[slot] = hashKey;
        vals[slot] = nextCode++;
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        emitBits(clearCode, codeSize);
        resetTable();
        codeSize = minCodeSize + 1;
        nextCode = eoiCode + 1;
      }
      prefix = k;
    }
  }

  emitBits(prefix, codeSize);
  emitBits(eoiCode, codeSize);
  if (bitCount > 0) {
    out.push(bitBuf & 0xff);
  }

  // Package into GIF sub-blocks of max 255 bytes
  const blocks: number[] = [minCodeSize];
  for (let i = 0; i < out.length; i += 255) {
    const len = Math.min(255, out.length - i);
    blocks.push(len);
    for (let j = 0; j < len; j++) {
      blocks.push(out[i + j]);
    }
  }
  blocks.push(0); // block terminator
  return new Uint8Array(blocks);
}

function writeU16LE(arr: number[], val: number): void {
  arr.push(val & 0xff, (val >> 8) & 0xff);
}

function encodeAnimatedGif(
  framesRgba: Uint8ClampedArray[],
  width: number,
  height: number,
  delayCentiseconds: number,
  onEncodeProgress?: (pct: number) => void
): Blob {
  const parts: Uint8Array[] = [];
  const header: number[] = [];

  // GIF89a header
  'GIF89a'.split('').forEach((c) => header.push(c.charCodeAt(0)));
  // Logical screen descriptor
  writeU16LE(header, width);
  writeU16LE(header, height);
  header.push(0x70, 0x00, 0x00); // No global color table (each frame uses adaptive local palette)

  // NETSCAPE2.0 looping extension (infinite loop = 0)
  header.push(0x21, 0xff, 0x0b);
  'NETSCAPE2.0'.split('').forEach((c) => header.push(c.charCodeAt(0)));
  header.push(0x03, 0x01, 0x00, 0x00, 0x00);
  parts.push(new Uint8Array(header));

  const colorCount = 256;
  const total = framesRgba.length;

  for (let i = 0; i < total; i++) {
    const rgba = framesRgba[i];
    const palette = buildMedianCutPalette(rgba, colorCount);
    const indices = quantizeFrame(rgba, palette, colorCount);
    const lzw = lzwEncode(indices, 8);

    const frameHeader: number[] = [];
    // Graphic Control Extension
    frameHeader.push(0x21, 0xf9, 0x04, 0x04);
    writeU16LE(frameHeader, Math.max(2, delayCentiseconds));
    frameHeader.push(0x00, 0x00);

    // Image Descriptor with Local Color Table (256 colors -> size byte 0x87)
    frameHeader.push(0x2c);
    writeU16LE(frameHeader, 0);
    writeU16LE(frameHeader, 0);
    writeU16LE(frameHeader, width);
    writeU16LE(frameHeader, height);
    frameHeader.push(0x87);

    parts.push(new Uint8Array(frameHeader));
    parts.push(palette);
    parts.push(lzw);

    onEncodeProgress?.((i + 1) / total);
  }

  parts.push(new Uint8Array([0x3b])); // GIF trailer
  return new Blob(parts as BlobPart[], { type: 'image/gif' });
}

// ---------------------------------------------------------------------------
// 3. Seamless 3-Second Hologram Loop Renderer
// ---------------------------------------------------------------------------

export async function exportAnimatedGreetingLoop({
  card,
  year,
  format,
  aspect,
  customImageSrc,
  durationSec = 3,
  fps = 12,
  onProgress,
  signal,
}: AnimatedLoopOptions): Promise<AnimatedLoopResult> {
  const { width, height } = LOOP_ASPECTS[aspect];
  const theme = HOLO_THEMES[card.theme];
  const dress = getDressById(card.dress);
  const portraitSrc = customImageSrc || dress.imagePath;
  const img = await loadImage(portraitSrc);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: format === 'gif' });
  if (!ctx) {
    throw new Error('Could not initialize Canvas 2D context.');
  }

  const totalFrames = Math.max(12, Math.round(durationSec * fps));
  const frameDelayMs = Math.round(1000 / fps);
  const isHi = card.lang === 'hi';
  const headline = isHi ? `नव वर्ष ${year}` : `Happy New Year ${year}`;
  const defaultMsg = isHi ? WISH_PRESETS[0].bodyHi : WISH_PRESETS[0].bodyEn;
  const message = (card.message || defaultMsg).trim();
  const recipient = card.recipient.trim();
  const sender = card.sender.trim();
  const imageFilter = customImageSrc
    ? 'none'
    : buildDressImageFilter(dress.id === 'sapphire' ? theme.imageFilter : 'none', card.dressShade);

  // Deterministic dust motes that loop seamlessly over phase ∈ [0, 1)
  const stars = Array.from({ length: 46 }, (_, i) => ({
    x: ((i * 173.3) % 100) / 100,
    baseY: ((i * 257.1) % 100) / 100,
    r: 0.9 + (i % 3) * 0.75,
    twinkleOffset: (i * Math.PI * 2) / 11,
    cycles: (i % 2) + 1,
  }));

  // 3 seamless firework bursts spaced around the 3-second loop
  const bursts = [
    { x: 0.22, y: 0.16, start: 0.0, dur: 0.52, color: theme.accent },
    { x: 0.80, y: 0.20, start: 0.34, dur: 0.52, color: theme.secondary },
    { x: 0.52, y: 0.11, start: 0.64, dur: 0.52, color: '#fde047' },
  ];

  const renderPhase = (phase: number) => {
    const theta = phase * Math.PI * 2;

    // 1. Midnight cosmic gradient
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#040a1a');
    bg.addColorStop(0.55, '#02050c');
    bg.addColorStop(1, '#070e24');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // 2. Seamless breathing holographic aura
    const pulse = 0.88 + Math.sin(theta) * 0.12;
    const aura = ctx.createRadialGradient(
      width * 0.5,
      height * (aspect === 'story' ? 0.36 : 0.38),
      8,
      width * 0.5,
      height * (aspect === 'story' ? 0.36 : 0.38),
      Math.max(width, height) * 0.56 * pulse
    );
    aura.addColorStop(0, `rgba(${theme.glowRgb}, 0.38)`);
    aura.addColorStop(0.5, `rgba(${theme.glowRgb}, 0.1)`);
    aura.addColorStop(1, 'rgba(2,5,12,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);

    // 3. Looping twinkling stars & dust
    for (const s of stars) {
      const sy = ((s.baseY - phase * s.cycles) % 1 + 1) % 1;
      const alpha = 0.25 + 0.72 * (0.5 + 0.5 * Math.sin(theta * s.cycles + s.twinkleOffset));
      ctx.fillStyle = `rgba(234,243,255,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x * width, sy * height, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Looping firework sparkles
    for (const b of bursts) {
      const local = ((phase - b.start) % 1 + 1) % 1;
      if (local <= b.dur) {
        const bp = local / b.dur;
        const bx = b.x * width;
        const by = b.y * height;
        const radius = 10 + bp * width * 0.22;
        const fade = Math.sin(bp * Math.PI);
        ctx.save();
        ctx.globalAlpha = Math.max(0, fade * 0.9);
        ctx.fillStyle = b.color;
        const sparkCount = 16;
        for (let k = 0; k < sparkCount; k++) {
          const ang = (Math.PI * 2 * k) / sparkCount + bp * 0.2;
          const sx = bx + Math.cos(ang) * radius;
          const sy = by + Math.sin(ang) * radius + bp * bp * 26;
          ctx.beginPath();
          ctx.arc(sx, sy, 2.2 * (1 - bp * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 5. Portrait frame geometry
    let pW = 0;
    let pH = 0;
    let pY = 0;
    const floatY = Math.sin(theta) * 5;

    if (aspect === 'story') {
      pW = width * 0.66;
      pH = pW * 1.24;
      pY = height * 0.16 + floatY;
    } else if (aspect === 'square') {
      pW = width * 0.46;
      pH = pW * 1.18;
      pY = height * 0.13 + floatY;
    } else {
      pW = width * 0.56;
      pH = pW * 1.18;
      pY = height * 0.14 + floatY;
    }
    const pX = (width - pW) / 2;

    // Rotating orbital holo rings (full 360° per loop!)
    ctx.save();
    ctx.translate(width / 2, pY + pH / 2);
    ctx.strokeStyle = `rgba(${theme.glowRgb}, 0.42)`;
    ctx.lineWidth = 1.6;
    ctx.rotate(theta * 0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, pW * 0.69, pW * 0.24, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `${theme.accentSoft}66`;
    ctx.rotate(-theta + Math.PI / 3);
    ctx.beginPath();
    ctx.ellipse(0, 0, pW * 0.64, pW * 0.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Glowing portrait card
    ctx.save();
    ctx.shadowColor = theme.accent;
    ctx.shadowBlur = 22;
    drawRoundedRectPath(ctx, pX, pY, pW, pH, 16);
    ctx.fillStyle = '#040a18';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(${theme.glowRgb}, ${0.7 + 0.28 * Math.sin(theta)})`;
    ctx.stroke();
    ctx.restore();

    // Clip portrait image + sweeping scanline beam
    ctx.save();
    drawRoundedRectPath(ctx, pX + 2, pY + 2, pW - 4, pH - 4, 14);
    ctx.clip();
    if (img) {
      ctx.filter = imageFilter;
      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const boxAspect = pW / pH;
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
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.filter = 'none';
    }

    // Sweeping beam loops smoothly from top to bottom
    const beamY = pY - 26 + phase * (pH + 52);
    const beam = ctx.createLinearGradient(0, beamY - 20, 0, beamY + 20);
    beam.addColorStop(0, 'rgba(255,255,255,0)');
    beam.addColorStop(0.5, `rgba(${theme.glowRgb}, 0.36)`);
    beam.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(pX, beamY - 20, pW, 40);

    // Subtle scanlines
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = pY; y < pY + pH; y += 5) {
      ctx.fillRect(pX, y, pW, 1);
    }
    ctx.restore();

    // 6. Bilingual Typography
    ctx.save();
    ctx.textAlign = 'center';
    const cx = width / 2;

    // Headline
    ctx.font = `700 ${aspect === 'story' ? 30 : 28}px "Cormorant Garamond", "Noto Sans Devanagari", serif`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = theme.accent;
    ctx.shadowBlur = 16;
    ctx.fillText(headline, cx, height * (aspect === 'story' ? 0.105 : 0.088));
    ctx.shadowBlur = 0;

    const textY = pY + pH + (aspect === 'story' ? 42 : aspect === 'square' ? 30 : 36);
    if (recipient) {
      ctx.font = `600 ${aspect === 'square' ? 16 : 18}px "Outfit", "Noto Sans Devanagari", sans-serif`;
      ctx.fillStyle = theme.accent;
      ctx.fillText(isHi ? `प्रिय ${recipient}` : `For ${recipient}`, cx, textY);
    }

    ctx.font = `400 ${aspect === 'square' ? 13 : 15}px "Outfit", "Noto Sans Devanagari", sans-serif`;
    ctx.fillStyle = '#dce8fb';
    const lines = wrapTextLines(ctx, message, width * 0.84, aspect === 'story' ? 4 : 2);
    let ly = textY + (recipient ? 24 : 4);
    const stepY = aspect === 'square' ? 18 : 22;
    for (const l of lines) {
      ctx.fillText(l, cx, ly);
      ly += stepY;
    }

    if (sender) {
      ctx.font = `600 ${aspect === 'square' ? 12 : 14}px "Outfit", "Noto Sans Devanagari", sans-serif`;
      ctx.fillStyle = theme.accentSoft;
      ctx.fillText(isHi ? `— ${sender}` : `— ${sender}`, cx, height - (aspect === 'story' ? 42 : 24));
    }

    // Subtle pulsing neon border
    ctx.strokeStyle = `rgba(${theme.glowRgb}, ${0.35 + 0.3 * Math.sin(theta)})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, width - 10, height - 10);
    ctx.restore();
  };

  if (format === 'webp') {
    const frames: Uint8Array[] = [];
    for (let i = 0; i < totalFrames; i++) {
      if (signal?.aborted) throw new Error('Export cancelled.');
      renderPhase(i / totalFrames);
      const bytes = await canvasToWebPBytes(canvas, 0.84);
      frames.push(bytes);
      onProgress?.(Math.round(((i + 1) / totalFrames) * 95));
      await new Promise((r) => setTimeout(r, 0));
    }
    const blob = muxAnimatedWebP(frames, width, height, frameDelayMs);
    onProgress?.(100);
    return {
      blob,
      filename: `New-Year-${year}-Loop-${aspect}.webp`,
      format: 'webp',
      width,
      height,
      frameCount: totalFrames,
    };
  }

  // Animated GIF89a
  const rgbaFrames: Uint8ClampedArray[] = [];
  for (let i = 0; i < totalFrames; i++) {
    if (signal?.aborted) throw new Error('Export cancelled.');
    renderPhase(i / totalFrames);
    const imgData = ctx.getImageData(0, 0, width, height);
    rgbaFrames.push(new Uint8ClampedArray(imgData.data));
    onProgress?.(Math.round(((i + 1) / totalFrames) * 45));
    await new Promise((r) => setTimeout(r, 0));
  }

  const delayCs = Math.max(2, Math.round(frameDelayMs / 10));
  const blob = encodeAnimatedGif(rgbaFrames, width, height, delayCs, (p) => {
    if (signal?.aborted) throw new Error('Export cancelled.');
    onProgress?.(45 + Math.round(p * 55));
  });
  onProgress?.(100);
  return {
    blob,
    filename: `New-Year-${year}-Loop-${aspect}.gif`,
    format: 'gif',
    width,
    height,
    frameCount: totalFrames,
  };
}
