import { buildDressImageFilter, getDressById, HOLO_THEMES, type GreetingCardData } from '../types';

export type PosterFormat = 'feed' | 'story';

/**
 * Generates a high-resolution shareable PNG poster combining the user's holographic
 * New Year portrait with their personalized recipient name, wish message, and theme glow.
 * Supports both 'feed' (1080×1350, 4:5) and 'story' (1080×1920, 9:16 WhatsApp Status / IG Story).
 */
export async function downloadGreetingPoster(
  card: GreetingCardData,
  year: number,
  format: PosterFormat = 'feed',
  customImageSrc?: string | null
): Promise<void> {
  const isStory = format === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const theme = HOLO_THEMES[card.theme];

  // Deep obsidian background
  ctx.fillStyle = '#02050c';
  ctx.fillRect(0, 0, width, height);

  // Ambient theme halo
  const haloY = isStory ? height * 0.42 : height * 0.36;
  const halo = ctx.createRadialGradient(width * 0.5, haloY, 40, width * 0.5, haloY, isStory ? 760 : 680);
  halo.addColorStop(0, `rgba(${theme.glowRgb}, 0.28)`);
  halo.addColorStop(0.55, `rgba(${theme.secondaryRgb}, 0.1)`);
  halo.addColorStop(1, 'rgba(2, 5, 12, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative starry specks for 9:16 story framing
  if (isStory) {
    for (let i = 0; i < 65; i++) {
      const sx = (i * 197) % width;
      const sy = (i * 313) % height;
      const sr = (i % 3) + 1;
      ctx.fillStyle = i % 2 === 0 ? `rgba(${theme.glowRgb}, 0.35)` : 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const dress = getDressById(card.dress);
  const baseFilter = dress.id === 'sapphire' ? theme.imageFilter : 'none';
  const effectiveFilter = buildDressImageFilter(baseFilter, card.dressShade);

  // Load the selected holographic dress portrait
  const img = new Image();
  img.crossOrigin = 'anonymous';
  const imageSrc = customImageSrc || dress.imagePath;
  const loaded = await new Promise<boolean>((resolve) => {
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = imageSrc;
  });

  const imgSize = isStory ? 960 : 860;
  const imgY = isStory ? 220 : 64;
  if (loaded) {
    const x = (width - imgSize) / 2;
    ctx.save();
    if (effectiveFilter !== 'none') {
      ctx.filter = effectiveFilter;
    }
    ctx.drawImage(img, x, imgY, imgSize, imgSize);
    ctx.restore();

    // Soft bottom vignette fade so text sits crisply below the pedestal
    const fade = ctx.createLinearGradient(0, imgY + imgSize - 180, 0, imgY + imgSize + 20);
    fade.addColorStop(0, 'rgba(2, 5, 12, 0)');
    fade.addColorStop(1, 'rgba(2, 5, 12, 1)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, imgY + imgSize - 180, width, 240);
  }

  // Subtle top corner hairline accent
  ctx.strokeStyle = `rgba(${theme.glowRgb}, 0.35)`;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(42, 42, width - 84, height - 84);

  // Story top year header
  ctx.textAlign = 'center';
  if (isStory) {
    ctx.fillStyle = theme.accentSoft;
    ctx.font = '500 30px "Outfit", "Noto Sans Devanagari", sans-serif';
    ctx.fillText(
      card.lang === 'hi' ? `होलोग्राफिक नव वर्ष ${year}` : `Holographic New Year ${year}`,
      width / 2,
      145
    );
  }

  // Recipient heading
  const headingY = isStory ? 1310 : 990;
  const heading = card.recipient.trim()
    ? card.lang === 'hi'
      ? `प्रिय ${card.recipient.trim()}, नया साल ${year} मुबारक`
      : `Happy New Year ${year}, ${card.recipient.trim()}`
    : card.lang === 'hi'
      ? `नव वर्ष ${year} की हार्दिक शुभकामनाएँ`
      : `Happy New Year ${year}`;

  ctx.fillStyle = '#f0f7ff';
  ctx.font = '600 48px "Cormorant Garamond", "Noto Sans Devanagari", Georgia, serif';
  ctx.fillText(heading, width / 2, headingY, width - 160);

  // Divider line
  ctx.strokeStyle = `rgba(${theme.glowRgb}, 0.55)`;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 120, headingY + 34);
  ctx.lineTo(width / 2 + 120, headingY + 34);
  ctx.stroke();

  // Wrapped message copy
  ctx.fillStyle = '#cbe2fb';
  ctx.font = '400 30px "Outfit", "Noto Sans Devanagari", sans-serif';
  const maxWidth = width - 190;
  const words = card.message.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const lineHeight = 46;
  const startY = headingY + 98;
  lines.slice(0, isStory ? 5 : 4).forEach((line, idx) => {
    ctx.fillText(line, width / 2, startY + idx * lineHeight);
  });

  // Sender signature
  if (card.sender.trim()) {
    ctx.fillStyle = theme.accentSoft;
    ctx.font = '500 28px "Outfit", "Noto Sans Devanagari", sans-serif';
    const sig =
      card.lang === 'hi' ? `सप्रेम, ${card.sender.trim()}` : `With warm wishes, ${card.sender.trim()}`;
    ctx.fillText(sig, width / 2, isStory ? 1740 : 1265);
  }

  // Trigger download
  const url = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  const safeName = (card.recipient.trim() || 'new-year').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  link.download = `holographic-new-year-${year}-${format}-${safeName}.png`;
  link.href = url;
  link.click();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Captures the live personalized greeting card preview as a crisp, high-resolution
 * PNG directly in the browser — including theme glow, rounded card border, loaded fonts,
 * and any live holographic confetti currently flying over the preview canvas.
 */
export async function capturePreviewCardPng(
  card: GreetingCardData,
  year: number,
  confettiCanvas?: HTMLCanvasElement | null,
  customImageSrc?: string | null
): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if font readiness check fails
    }
  }

  // Export at crisp high resolution matching the preview card proportions (2× retina feel)
  const pad = 48;
  const cardW = 1080;
  const cardH = 1240;
  const canvas = document.createElement('canvas');
  canvas.width = cardW + pad * 2;
  canvas.height = cardH + pad * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const theme = HOLO_THEMES[card.theme];
  const isHi = card.lang === 'hi';

  // Deep dark outer frame backing so rounded card corners & ambient glow render beautifully
  ctx.fillStyle = '#02050c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer ambient holographic drop shadow behind the card
  ctx.save();
  ctx.shadowColor = `rgba(${theme.glowRgb}, 0.42)`;
  ctx.shadowBlur = 52;
  ctx.fillStyle = '#02050c';
  drawRoundedRect(ctx, pad, pad, cardW, cardH, 36);
  ctx.fill();
  ctx.restore();

  // Clip interior to rounded card shape
  ctx.save();
  drawRoundedRect(ctx, pad, pad, cardW, cardH, 36);
  ctx.clip();

  // Card interior radial holographic glow matching WishCardCreator preview
  ctx.fillStyle = '#02050c';
  ctx.fillRect(pad, pad, cardW, cardH);

  const glow = ctx.createRadialGradient(
    pad + cardW * 0.5,
    pad + cardH * 0.34,
    24,
    pad + cardW * 0.5,
    pad + cardH * 0.34,
    cardW * 0.62
  );
  glow.addColorStop(0, `rgba(${theme.glowRgb}, 0.24)`);
  glow.addColorStop(0.48, `rgba(${theme.secondaryRgb}, 0.08)`);
  glow.addColorStop(1, 'rgba(2, 5, 12, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(pad, pad, cardW, cardH);

  const dress = getDressById(card.dress);
  const baseFilter = dress.id === 'sapphire' ? theme.imageFilter : 'none';
  const effectiveFilter = buildDressImageFilter(baseFilter, card.dressShade);

  // Load and draw the selected holographic dress portrait
  const img = new Image();
  img.crossOrigin = 'anonymous';
  const imageSrc = customImageSrc || dress.imagePath;
  const loaded = await new Promise<boolean>((resolve) => {
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = imageSrc;
  });

  if (loaded) {
    const imgSize = 620;
    const imgX = pad + (cardW - imgSize) / 2;
    const imgY = pad + 72;

    // Composite artwork via offscreen canvas so radial edge fade matches .holo-image-mask seamlessly
    const off = document.createElement('canvas');
    off.width = imgSize;
    off.height = imgSize;
    const octx = off.getContext('2d');
    if (octx) {
      if (effectiveFilter !== 'none') {
        octx.filter = effectiveFilter;
      }
      octx.drawImage(img, 0, 0, imgSize, imgSize);
      octx.filter = 'none';
      octx.globalCompositeOperation = 'destination-in';
      const mask = octx.createRadialGradient(
        imgSize * 0.5,
        imgSize * 0.48,
        imgSize * 0.24,
        imgSize * 0.5,
        imgSize * 0.48,
        imgSize * 0.5
      );
      mask.addColorStop(0, 'rgba(0, 0, 0, 1)');
      mask.addColorStop(0.68, 'rgba(0, 0, 0, 0.9)');
      mask.addColorStop(1, 'rgba(0, 0, 0, 0)');
      octx.fillStyle = mask;
      octx.fillRect(0, 0, imgSize, imgSize);

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(off, imgX, imgY);
      ctx.restore();
    }
  }

  // Recipient heading
  const centerX = pad + cardW / 2;
  const headingY = pad + 790;
  const heading = card.recipient.trim()
    ? isHi
      ? `प्रिय ${card.recipient.trim()}, नया साल ${year} मुबारक`
      : `Happy New Year ${year}, ${card.recipient.trim()}`
    : isHi
      ? `नव वर्ष ${year} की हार्दिक शुभकामनाएँ`
      : `Happy New Year ${year}`;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 58px "Cormorant Garamond", "Noto Sans Devanagari", Georgia, serif';
  ctx.fillText(heading, centerX, headingY, cardW - 140);

  // Glowing divider line
  ctx.fillStyle = `rgba(${theme.glowRgb}, 0.65)`;
  ctx.fillRect(centerX - 80, headingY + 34, 160, 2);

  // Wrapped personal message
  ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
  ctx.font = '400 30px "Outfit", "Noto Sans Devanagari", sans-serif';
  const maxWidth = cardW - 180;
  const text = card.message.trim() || (isHi
    ? 'यह नया साल आपके जीवन के हर पल में अपार खुशियाँ, उज्ज्वल सफलता और सच्चा प्रेम लेकर आए।'
    : 'May this New Year bring boundless happiness, bright success, and heartfelt love into every moment of your life.');
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  lines.slice(0, 5).forEach((ln, idx) => {
    ctx.fillText(ln, centerX, headingY + 102 + idx * 48);
  });

  // Sender signature
  if (card.sender.trim()) {
    ctx.fillStyle = theme.accentSoft;
    ctx.font = '500 26px "Outfit", "Noto Sans Devanagari", sans-serif';
    ctx.fillText(
      isHi ? `सप्रेम, ${card.sender.trim()}` : `With warm wishes, ${card.sender.trim()}`,
      centerX,
      pad + cardH - 86
    );
  }

  // Composite live flying holographic confetti directly into the captured PNG if active
  if (confettiCanvas && confettiCanvas.width > 0 && confettiCanvas.height > 0) {
    try {
      ctx.drawImage(confettiCanvas, pad, pad, cardW, cardH);
    } catch {
      // Ignore if canvas cannot be drawn
    }
  }

  ctx.restore();

  // Crisp glowing card border outline
  ctx.strokeStyle = `rgba(${theme.glowRgb}, 0.32)`;
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, pad, pad, cardW, cardH, 36);
  ctx.stroke();

  // Download crisp PNG via Blob URL for reliable memory cleanup
  const safeName = (card.recipient.trim() || 'new-year').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const filename = `holographic-card-preview-${year}-${safeName}.png`;

  await new Promise<void>((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        const url = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = filename;
        link.href = url;
        link.click();
        resolve();
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = filename;
      link.href = url;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      resolve();
    }, 'image/png');
  });
}
