export interface RemoveBackgroundOptions {
  /** Color distance tolerance (10..110). Higher removes more background shades. */
  tolerance?: number;
  /** Soft edge feathering width around threshold (8..40). */
  feather?: number;
  /** Max output edge size in px to keep processing fast and storage lightweight. */
  maxSize?: number;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for background removal.'));
    img.src = src;
  });
}

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Removes edge-connected background pixels (dark studio backdrops, white sheets,
 * or solid colors) using a corner-sampled BFS flood fill with feathered alpha edges.
 * Interior pixels that match the background color remain intact.
 */
export async function removeImageBackground(
  imageSrc: string,
  { tolerance = 46, feather = 22, maxSize = 960 }: RemoveBackgroundOptions = {}
): Promise<string> {
  const img = await loadImageElement(imageSrc);
  const scale = Math.min(1, maxSize / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Sample average color from the 4 corners (5x5 patches)
  const samples: Array<[number, number, number]> = [];
  const samplePatch = (sx: number, sy: number) => {
    const xEnd = Math.min(w, sx + 5);
    const yEnd = Math.min(h, sy + 5);
    for (let y = sy; y < yEnd; y++) {
      for (let x = sx; x < xEnd; x++) {
        const i = (y * w + x) * 4;
        if (data[i + 3] > 20) {
          samples.push([data[i], data[i + 1], data[i + 2]]);
        }
      }
    }
  };
  samplePatch(0, 0);
  samplePatch(Math.max(0, w - 5), 0);
  samplePatch(0, Math.max(0, h - 5));
  samplePatch(Math.max(0, w - 5), Math.max(0, h - 5));

  if (samples.length === 0) {
    // Already transparent
    return canvas.toDataURL('image/png');
  }

  let avgR = 0;
  let avgG = 0;
  let avgB = 0;
  for (const [r, g, b] of samples) {
    avgR += r;
    avgG += g;
    avgB += b;
  }
  avgR /= samples.length;
  avgG /= samples.length;
  avgB /= samples.length;

  const hardCutoff = Math.max(8, tolerance);
  const softLimit = hardCutoff + Math.max(6, feather);

  // BFS flood fill from all border pixels so enclosed dress areas stay untouched
  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    const i = idx * 4;
    if (data[i + 3] <= 10) {
      visited[idx] = 1;
      queue[tail++] = idx;
      return;
    }
    const dist = colorDist(data[i], data[i + 1], data[i + 2], avgR, avgG, avgB);
    if (dist <= softLimit) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    const i = idx * 4;
    const dist = colorDist(data[i], data[i + 1], data[i + 2], avgR, avgG, avgB);

    if (dist <= hardCutoff) {
      data[i + 3] = 0;
      if (x > 0) pushIfBg(x - 1, y);
      if (x + 1 < w) pushIfBg(x + 1, y);
      if (y > 0) pushIfBg(x, y - 1);
      if (y + 1 < h) pushIfBg(x, y + 1);
    } else if (dist <= softLimit) {
      // Smooth feathered alpha edge without continuing deeply into subject
      const ratio = (dist - hardCutoff) / (softLimit - hardCutoff);
      data[i + 3] = Math.round(data[i + 3] * Math.min(1, Math.max(0, ratio * ratio)));
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}
