import { buildDressImageFilter, type DressShadeConfig } from '../types';

export interface TryOnTransform {
  xPct: number; // -50 to 50 (% offset from horizontal center)
  yPct: number; // -50 to 50 (% offset from vertical center)
  scale: number; // 0.35 to 1.8
  rotateDeg: number; // -35 to 35
  opacity: number; // 0.25 to 1
  brightness: number; // 50 to 150 (%)
  contrast: number; // 60 to 150 (%)
}

export const DEFAULT_TRYON_TRANSFORM: TryOnTransform = {
  xPct: 0,
  yPct: 8,
  scale: 0.92,
  rotateDeg: 0,
  opacity: 0.96,
  brightness: 100,
  contrast: 104,
};

export interface PhotoLightingResult {
  brightness: number;
  contrast: number;
  avgLuma: number;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image.'));
    img.src = src;
  });
}

/**
 * Samples average scene luminance and contrast from a base photo so overlaid
 * dress garments can be balanced automatically to match the photo's lighting.
 */
export async function analyzePhotoLighting(src: string): Promise<PhotoLightingResult> {
  const img = await loadImg(src);
  const w = 96;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { brightness: 100, contrast: 104, avgLuma: 120 };

  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  let sum = 0;
  let sumSq = 0;
  const n = w * h;
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    sum += luma;
    sumSq += luma * luma;
  }
  const avgLuma = sum / Math.max(1, n);
  const variance = Math.max(0, sumSq / Math.max(1, n) - avgLuma * avgLuma);
  const stdDev = Math.sqrt(variance);

  // Map dark photos (~45 luma) down toward 76% brightness, bright photos (~190 luma) up toward 122%
  const brightness = Math.round(Math.max(66, Math.min(132, 68 + (avgLuma / 255) * 68)));
  const contrast = Math.round(Math.max(90, Math.min(124, 92 + (stdDev / 100) * 32)));
  return { brightness, contrast, avgLuma: Math.round(avgLuma) };
}

export interface CompositeRenderOptions {
  baseImageSrc: string;
  dressImageSrc: string;
  transform: TryOnTransform;
  finishCssFilter: string;
  shade: DressShadeConfig;
  tintOverlay: string;
  width?: number;
  height?: number;
}

/**
 * Renders a crisp portrait composite PNG combining the user's photo (or base outfit)
 * with the aligned, color-shifted, lighting-matched dress garment.
 */
export async function renderTryOnCompositeDataUrl({
  baseImageSrc,
  dressImageSrc,
  transform,
  finishCssFilter,
  shade,
  tintOverlay,
  width = 900,
  height = 1200,
}: CompositeRenderOptions): Promise<string> {
  const [baseImg, dressImg] = await Promise.all([loadImg(baseImageSrc), loadImg(dressImageSrc)]);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  ctx.fillStyle = '#02050c';
  ctx.fillRect(0, 0, width, height);

  // Draw base photo using object-cover framing
  const baseAspect = baseImg.naturalWidth / Math.max(1, baseImg.naturalHeight);
  const boxAspect = width / height;
  let bw = width;
  let bh = height;
  let bx = 0;
  let by = 0;
  if (baseAspect > boxAspect) {
    bw = height * baseAspect;
    bx = (width - bw) / 2;
  } else {
    bh = width / baseAspect;
    by = (height - bh) * 0.2;
  }
  ctx.drawImage(baseImg, bx, by, bw, bh);

  // Draw aligned dress cutout with fabric hue/sat, finish, and lighting match
  const dressAspect = dressImg.naturalWidth / Math.max(1, dressImg.naturalHeight);
  let dw = width * transform.scale;
  let dh = dw / dressAspect;
  if (dh > height * transform.scale * 1.15) {
    dh = height * transform.scale;
    dw = dh * dressAspect;
  }

  const cx = width * 0.5 + (transform.xPct / 100) * width;
  const cy = height * 0.5 + (transform.yPct / 100) * height;

  const baseFilter = buildDressImageFilter(finishCssFilter, shade);
  const combinedFilter =
    baseFilter === 'none'
      ? `brightness(${transform.brightness}%) contrast(${transform.contrast}%)`
      : `${baseFilter} brightness(${transform.brightness}%) contrast(${transform.contrast}%)`;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((transform.rotateDeg * Math.PI) / 180);
  ctx.globalAlpha = Math.max(0.15, Math.min(1, transform.opacity));
  ctx.filter = combinedFilter;
  ctx.drawImage(dressImg, -dw / 2, -dh / 2, dw, dh);
  ctx.filter = 'none';

  if (tintOverlay && tintOverlay !== 'transparent') {
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = tintOverlay;
    ctx.fillRect(-dw / 2, -dh / 2, dw, dh);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();

  return canvas.toDataURL('image/png');
}
