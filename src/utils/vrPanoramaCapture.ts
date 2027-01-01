import * as THREE from 'three';

export type PanoramaCaptureMode = 'pano360' | 'wide';

export type CelebrationFrameId =
  | 'royal-gold'
  | 'holo-prism'
  | 'aurora-festival'
  | 'celebration-card'
  | 'none';

export interface CelebrationFramePreset {
  id: CelebrationFrameId;
  labelEn: string;
  labelHi: string;
  swatch: string;
  accentHex: string;
  secondaryHex: string;
}

export const CELEBRATION_FRAMES: CelebrationFramePreset[] = [
  {
    id: 'royal-gold',
    labelEn: 'Royal Gold',
    labelHi: 'रॉयल गोल्ड',
    swatch: 'linear-gradient(135deg, #b45309, #fde68a, #f59e0b)',
    accentHex: '#fbbf24',
    secondaryHex: '#fef08a',
  },
  {
    id: 'holo-prism',
    labelEn: 'Holo Neon',
    labelHi: 'होलो नियॉन',
    swatch: 'linear-gradient(135deg, #0ea5e9, #38bdf8, #e879f9)',
    accentHex: '#38bdf8',
    secondaryHex: '#e879f9',
  },
  {
    id: 'aurora-festival',
    labelEn: 'Starlight',
    labelHi: 'स्टारलाइट',
    swatch: 'linear-gradient(135deg, #7c3aed, #c084fc, #22d3ee)',
    accentHex: '#c084fc',
    secondaryHex: '#22d3ee',
  },
  {
    id: 'celebration-card',
    labelEn: 'Postcard',
    labelHi: 'पोस्टकार्ड',
    swatch: 'linear-gradient(135deg, #0f172a, #38bdf8, #fbbf24)',
    accentHex: '#7dd3fc',
    secondaryHex: '#fbbf24',
  },
  {
    id: 'none',
    labelEn: 'Clean',
    labelHi: 'क्लीन व्यू',
    swatch: 'linear-gradient(135deg, #1e293b, #475569)',
    accentHex: '#94a3b8',
    secondaryHex: '#cbd5e1',
  },
];

export interface FrameOverlayMeta {
  year: number;
  isHi: boolean;
  subjectLabel: string;
  subjectSub: string;
  recipient?: string;
  stationLabel: string;
  accentHex: string;
  mode: PanoramaCaptureMode;
  showCaption: boolean;
  customCaption?: string;
}

const _dirScratch = new THREE.Vector3();

/**
 * Captures a high-resolution raw panorama directly from the live Three.js scene
 * without flickering the visible canvas or disturbing active OrbitControls.
 */
export function captureStudioPanoramaCanvas(params: {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  target: THREE.Vector3;
  mode: PanoramaCaptureMode;
  isSoftwareGl: boolean;
  hideObjects?: THREE.Object3D[];
}): HTMLCanvasElement {
  const { renderer, scene, camera, target, mode, isSoftwareGl, hideObjects = [] } = params;

  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevPixelRatio = renderer.getPixelRatio();
  const prevTarget = renderer.getRenderTarget();
  const prevShadowAuto = renderer.shadowMap.autoUpdate;
  const prevVisibility = hideObjects.map((o) => o.visible);

  // Temporarily hide laser rays / reticles / hidden UI helpers during snapshot
  hideObjects.forEach((o) => {
    o.visible = false;
  });

  const outCanvas = document.createElement('canvas');

  let cubeRT: THREE.WebGLCubeRenderTarget | null = null;
  let equiGeo: THREE.PlaneGeometry | null = null;
  let equiMat: THREE.ShaderMaterial | null = null;
  let tempCamera: THREE.PerspectiveCamera | null = null;

  try {
    if (mode === 'wide') {
      const outW = isSoftwareGl ? 1600 : 2560;
      const outH = isSoftwareGl ? 680 : 1080;
      outCanvas.width = outW;
      outCanvas.height = outH;

      tempCamera = camera.clone();
      tempCamera.aspect = outW / outH;
      // Slightly tighten vertical FOV so the wide panoramic ratio feels grand without stretching
      tempCamera.fov = Math.max(46, Math.min(62, camera.fov * 0.88));
      tempCamera.updateProjectionMatrix();

      renderer.setRenderTarget(null);
      renderer.setPixelRatio(1);
      renderer.setSize(outW, outH, false);
      renderer.render(scene, tempCamera);

      const ctx = outCanvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(renderer.domElement, 0, 0, outW, outH);
      }
      return outCanvas;
    }

    // True 360° equirectangular panorama from the viewer's current position
    const outW = isSoftwareGl ? 1536 : 2560;
    const outH = isSoftwareGl ? 768 : 1280;
    const faceSize = isSoftwareGl ? 512 : 1024;
    outCanvas.width = outW;
    outCanvas.height = outH;

    // Align horizontal center of the panorama with whatever the user is looking at
    _dirScratch.subVectors(target, camera.position);
    const yawOffset = Math.atan2(_dirScratch.x, -_dirScratch.z);

    cubeRT = new THREE.WebGLCubeRenderTarget(faceSize, {
      type: THREE.UnsignedByteType,
      generateMipmaps: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const cubeCam = new THREE.CubeCamera(0.1, 140, cubeRT);
    camera.getWorldPosition(cubeCam.position);
    // Keep camera inside the open studio floor bounds
    cubeCam.position.y = Math.max(1.2, cubeCam.position.y);

    renderer.shadowMap.autoUpdate = false;
    cubeCam.update(renderer, scene);

    equiGeo = new THREE.PlaneGeometry(2, 2);
    equiMat = new THREE.ShaderMaterial({
      uniforms: {
        uCubeMap: { value: cubeRT.texture },
        uYawOffset: { value: yawOffset },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform samplerCube uCubeMap;
        uniform float uYawOffset;
        varying vec2 vUv;
        const float PI = 3.14159265359;
        void main() {
          float lon = (vUv.x - 0.5) * 2.0 * PI + uYawOffset;
          float lat = (vUv.y - 0.5) * PI;
          vec3 dir = vec3(
            cos(lat) * sin(lon),
            sin(lat),
            -cos(lat) * cos(lon)
          );
          vec4 tex = textureCube(uCubeMap, dir);
          gl_FragColor = vec4(tex.rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    const equiScene = new THREE.Scene();
    const equiMesh = new THREE.Mesh(equiGeo, equiMat);
    equiScene.add(equiMesh);
    const equiCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    renderer.setRenderTarget(null);
    renderer.setPixelRatio(1);
    renderer.setSize(outW, outH, false);
    renderer.render(equiScene, equiCam);

    const ctx = outCanvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(renderer.domElement, 0, 0, outW, outH);
    }
    return outCanvas;
  } finally {
    // Restore renderer & scene cleanly in the exact same synchronous tick
    hideObjects.forEach((o, idx) => {
      o.visible = prevVisibility[idx];
    });
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.setPixelRatio(prevPixelRatio);
    renderer.setSize(Math.max(1, prevSize.x), Math.max(1, prevSize.y), false);
    renderer.render(scene, camera);

    if (cubeRT) cubeRT.dispose();
    if (equiGeo) equiGeo.dispose();
    if (equiMat) equiMat.dispose();
    void tempCamera;
  }
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string,
  alpha = 1,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFireworkEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  colorA: string,
  colorB: string,
) {
  ctx.save();
  const rays = 14;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const len = i % 2 === 0 ? radius : radius * 0.62;
    const grad = ctx.createLinearGradient(
      cx,
      cy,
      cx + Math.cos(a) * len,
      cy + Math.sin(a) * len,
    );
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.55, i % 2 === 0 ? colorA : colorB);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = i % 2 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (radius * 0.14), cy + Math.sin(a) * (radius * 0.14));
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();

    ctx.fillStyle = i % 2 === 0 ? colorB : colorA;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * len, cy + Math.sin(a) * len, i % 2 === 0 ? 2.8 : 2, 0, Math.PI * 2);
    ctx.fill();
  }
  drawFourPointStar(ctx, cx, cy, radius * 0.24, radius * 0.08, '#ffffff', 0.95);
  ctx.restore();
}

function drawCornerFiligree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sx: number,
  sy: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, size);
  ctx.lineTo(0, 0);
  ctx.lineTo(size, 0);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, size * 0.72);
  ctx.lineTo(14, 14);
  ctx.lineTo(size * 0.72, 14);
  ctx.stroke();

  drawFourPointStar(ctx, 18, 18, 13, 4.5, color, 0.96);
  ctx.restore();
}

function scatterCelebrationSparkles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  margin: number,
  colors: string[],
  count: number,
) {
  // Deterministic pseudo-random scatter so live frame switching doesn't flicker
  let seed = 202701;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    const edge = i % 4;
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = rand() * w;
      y = rand() * margin * 1.45;
    } else if (edge === 1) {
      x = rand() * w;
      y = h - rand() * margin * 1.45;
    } else if (edge === 2) {
      x = rand() * margin * 1.5;
      y = rand() * h;
    } else {
      x = w - rand() * margin * 1.5;
      y = rand() * h;
    }
    const c = colors[i % colors.length];
    if (i % 3 === 0) {
      drawFourPointStar(ctx, x, y, 5 + rand() * 10, 2 + rand() * 3, c, 0.65 + rand() * 0.35);
    } else {
      ctx.save();
      ctx.globalAlpha = 0.55 + rand() * 0.4;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, 2 + rand() * 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

/**
 * Composites a custom celebratory frame and typography over the raw panoramic capture.
 * Returns a fresh canvas ready for instant preview or PNG download.
 */
export function composeFramedPanorama(
  rawCanvas: HTMLCanvasElement,
  frameId: CelebrationFrameId,
  meta: FrameOverlayMeta,
): HTMLCanvasElement {
  const isPostcard = frameId === 'celebration-card';
  const rawW = rawCanvas.width;
  const rawH = rawCanvas.height;

  const padX = isPostcard ? Math.round(rawW * 0.032) : 0;
  const padTop = isPostcard ? Math.round(rawH * 0.05) : 0;
  const padBottom = isPostcard ? Math.round(rawH * 0.19) : 0;

  const outW = rawW + padX * 2;
  const outH = rawH + padTop + padBottom;
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  const s = Math.max(0.65, rawW / 2560); // scale factor relative to 2560px baseline
  const defaultTitle = meta.isHi
    ? `नव वर्ष ${meta.year} · 3D VR होलोग्राम स्टूडियो`
    : `Happy New Year ${meta.year} · 3D VR Hologram Studio`;
  const titleText = (meta.customCaption?.trim() || defaultTitle).slice(0, 72);
  const subParts = [meta.subjectLabel, meta.stationLabel];
  if (meta.recipient?.trim()) {
    subParts.push(meta.isHi ? `${meta.recipient.trim()} के लिए` : `For ${meta.recipient.trim()}`);
  }
  const subText = subParts.filter(Boolean).join('  ·  ');
  const modeTag = meta.mode === 'pano360' ? '360° PANO' : '21:9 CINEMA';

  // Background matte for postcard frame
  if (isPostcard) {
    const matteGrad = ctx.createLinearGradient(0, 0, outW, outH);
    matteGrad.addColorStop(0, '#040a18');
    matteGrad.addColorStop(0.5, '#081229');
    matteGrad.addColorStop(1, '#040914');
    ctx.fillStyle = matteGrad;
    ctx.fillRect(0, 0, outW, outH);
  }

  // Draw raw panoramic studio capture
  ctx.drawImage(rawCanvas, padX, padTop, rawW, rawH);

  // Subtle corner watermark even for Clean mode
  if (frameId === 'none') {
    if (meta.showCaption) {
      const grad = ctx.createLinearGradient(0, outH - 130 * s, 0, outH);
      grad.addColorStop(0, 'rgba(2, 6, 18, 0)');
      grad.addColorStop(1, 'rgba(2, 6, 18, 0.72)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, outH - 130 * s, outW, 130 * s);

      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = `600 ${Math.round(30 * s)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(titleText, 48 * s, outH - 54 * s);

      ctx.fillStyle = meta.accentHex || '#38bdf8';
      ctx.font = `600 ${Math.round(22 * s)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(`${modeTag}  ·  ${meta.subjectLabel}`, outW - 48 * s, outH - 54 * s);
    }
    return out;
  }

  // --- ROYAL GOLD GALA ---
  if (frameId === 'royal-gold') {
    const m = Math.round(34 * s);
    const topV = ctx.createLinearGradient(0, 0, 0, 150 * s);
    topV.addColorStop(0, 'rgba(8, 5, 2, 0.76)');
    topV.addColorStop(1, 'rgba(8, 5, 2, 0)');
    ctx.fillStyle = topV;
    ctx.fillRect(0, 0, outW, 150 * s);

    const botV = ctx.createLinearGradient(0, outH - 210 * s, 0, outH);
    botV.addColorStop(0, 'rgba(8, 5, 2, 0)');
    botV.addColorStop(1, 'rgba(8, 5, 2, 0.88)');
    ctx.fillStyle = botV;
    ctx.fillRect(0, outH - 210 * s, outW, 210 * s);

    const goldGrad = ctx.createLinearGradient(0, 0, outW, outH);
    goldGrad.addColorStop(0, '#fde68a');
    goldGrad.addColorStop(0.28, '#f59e0b');
    goldGrad.addColorStop(0.5, '#fef3c7');
    goldGrad.addColorStop(0.75, '#d97706');
    goldGrad.addColorStop(1, '#fde68a');

    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = Math.round(12 * s);
    ctx.strokeRect(m, m, outW - m * 2, outH - m * 2);

    ctx.lineWidth = Math.round(3 * s);
    ctx.strokeRect(m + 20 * s, m + 20 * s, outW - (m + 20 * s) * 2, outH - (m + 20 * s) * 2);

    const cSize = Math.round(112 * s);
    drawCornerFiligree(ctx, m + 26 * s, m + 26 * s, 1, 1, cSize, '#fde68a');
    drawCornerFiligree(ctx, outW - m - 26 * s, m + 26 * s, -1, 1, cSize, '#fde68a');
    drawCornerFiligree(ctx, m + 26 * s, outH - m - 26 * s, 1, -1, cSize, '#fde68a');
    drawCornerFiligree(ctx, outW - m - 26 * s, outH - m - 26 * s, -1, -1, cSize, '#fde68a');

    scatterCelebrationSparkles(
      ctx,
      outW,
      outH,
      m + 42 * s,
      ['#fde68a', '#fbbf24', '#ffffff', '#f59e0b'],
      44,
    );

    if (meta.showCaption) {
      // Top-center crest badge
      ctx.fillStyle = '#fde68a';
      ctx.font = `700 ${Math.round(22 * s)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`✦  ${modeTag}  ·  ${meta.year}  ✦`, outW / 2, m + 56 * s);

      // Bottom gala headline
      ctx.fillStyle = '#fef3c7';
      ctx.shadowColor = 'rgba(245, 158, 11, 0.55)';
      ctx.shadowBlur = 18 * s;
      ctx.font = `700 ${Math.round(52 * s)}px Georgia, "Times New Roman", serif`;
      ctx.fillText(titleText, outW / 2, outH - m - 98 * s);
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#fde68a';
      ctx.font = `500 ${Math.round(26 * s)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(subText, outW / 2, outH - m - 46 * s);
    }
    return out;
  }

  // --- HOLO CYBER NEON ---
  if (frameId === 'holo-prism') {
    const m = Math.round(30 * s);
    const botV = ctx.createLinearGradient(0, outH - 190 * s, 0, outH);
    botV.addColorStop(0, 'rgba(2, 6, 20, 0)');
    botV.addColorStop(1, 'rgba(2, 6, 20, 0.86)');
    ctx.fillStyle = botV;
    ctx.fillRect(0, outH - 190 * s, outW, 190 * s);

    const neonGrad = ctx.createLinearGradient(0, 0, outW, outH);
    neonGrad.addColorStop(0, '#38bdf8');
    neonGrad.addColorStop(0.5, '#22d3ee');
    neonGrad.addColorStop(1, '#e879f9');

    ctx.save();
    ctx.strokeStyle = neonGrad;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 20 * s;
    ctx.lineWidth = Math.round(7 * s);
    ctx.strokeRect(m, m, outW - m * 2, outH - m * 2);
    ctx.restore();

    // Inner dashed HUD guide
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
    ctx.lineWidth = Math.round(2 * s);
    ctx.setLineDash([16 * s, 14 * s]);
    ctx.strokeRect(m + 20 * s, m + 20 * s, outW - (m + 20 * s) * 2, outH - (m + 20 * s) * 2);
    ctx.restore();

    // Compass ticks for 360° panoramic feel
    if (meta.mode === 'pano360') {
      ctx.fillStyle = 'rgba(125, 211, 252, 0.88)';
      ctx.font = `600 ${Math.round(18 * s)}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ['0°', '90°', '180°', '270°', '360°'].forEach((deg, idx) => {
        const px = m + 40 * s + (idx / 4) * (outW - (m + 40 * s) * 2);
        ctx.fillRect(px - 1, m + 6 * s, 2, 16 * s);
        ctx.fillText(deg, px, m + 28 * s);
      });
    }

    // Thick cyan/magenta HUD corner brackets
    const bLen = Math.round(96 * s);
    const corners: Array<[number, number, number, number, string]> = [
      [m, m, 1, 1, '#38bdf8'],
      [outW - m, m, -1, 1, '#e879f9'],
      [m, outH - m, 1, -1, '#e879f9'],
      [outW - m, outH - m, -1, -1, '#38bdf8'],
    ];
    for (const [cx, cy, sx, sy, col] of corners) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, sy);
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.round(12 * s);
      ctx.beginPath();
      ctx.moveTo(0, bLen);
      ctx.lineTo(0, 0);
      ctx.lineTo(bLen, 0);
      ctx.stroke();
      ctx.restore();
    }

    if (meta.showCaption) {
      // Pill tag top-right
      ctx.fillStyle = 'rgba(6, 13, 28, 0.85)';
      ctx.beginPath();
      ctx.roundRect(outW - m - 230 * s, m + 56 * s, 198 * s, 44 * s, 10 * s);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2 * s;
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = `700 ${Math.round(20 * s)}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(modeTag, outW - m - 131 * s, m + 78 * s);

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.font = `700 ${Math.round(48 * s)}px system-ui, -apple-system, sans-serif`;
      ctx.shadowColor = 'rgba(56, 189, 248, 0.6)';
      ctx.shadowBlur = 16 * s;
      ctx.fillText(titleText, m + 42 * s, outH - m - 88 * s);
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#7dd3fc';
      ctx.font = `600 ${Math.round(25 * s)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(subText, m + 42 * s, outH - m - 38 * s);
    }
    return out;
  }

  // --- STARLIGHT AURORA ---
  if (frameId === 'aurora-festival') {
    const m = Math.round(32 * s);
    const botV = ctx.createLinearGradient(0, outH - 220 * s, 0, outH);
    botV.addColorStop(0, 'rgba(10, 4, 24, 0)');
    botV.addColorStop(1, 'rgba(10, 4, 24, 0.88)');
    ctx.fillStyle = botV;
    ctx.fillRect(0, outH - 220 * s, outW, 220 * s);

    const auroraGrad = ctx.createLinearGradient(0, 0, outW, 0);
    auroraGrad.addColorStop(0, '#c084fc');
    auroraGrad.addColorStop(0.35, '#22d3ee');
    auroraGrad.addColorStop(0.7, '#f472b6');
    auroraGrad.addColorStop(1, '#fde68a');
    ctx.strokeStyle = auroraGrad;
    ctx.lineWidth = Math.round(14 * s);
    ctx.strokeRect(m, m, outW - m * 2, outH - m * 2);

    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = Math.round(2.5 * s);
    ctx.strokeRect(m + 20 * s, m + 20 * s, outW - (m + 20 * s) * 2, outH - (m + 20 * s) * 2);

    // Firework starburst emblems in all 4 corners
    const fr = Math.round(78 * s);
    drawFireworkEmblem(ctx, m + 88 * s, m + 88 * s, fr, '#fde68a', '#c084fc');
    drawFireworkEmblem(ctx, outW - m - 88 * s, m + 88 * s, fr, '#22d3ee', '#f472b6');
    drawFireworkEmblem(ctx, m + 88 * s, outH - m - 88 * s, fr * 0.9, '#f472b6', '#fde68a');
    drawFireworkEmblem(ctx, outW - m - 88 * s, outH - m - 88 * s, fr * 0.9, '#fde68a', '#22d3ee');

    scatterCelebrationSparkles(
      ctx,
      outW,
      outH,
      m + 60 * s,
      ['#fde68a', '#c084fc', '#22d3ee', '#f9a8d4', '#ffffff'],
      56,
    );

    if (meta.showCaption) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(192, 132, 252, 0.72)';
      ctx.shadowBlur = 22 * s;
      ctx.font = `700 ${Math.round(52 * s)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(titleText, outW / 2, outH - m - 102 * s);
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#e9d5ff';
      ctx.font = `500 ${Math.round(26 * s)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(`${subText}  ·  ${modeTag}`, outW / 2, outH - m - 48 * s);
    }
    return out;
  }

  // --- POSTCARD KEEPSAKE ---
  ctx.strokeStyle = meta.accentHex || '#38bdf8';
  ctx.lineWidth = Math.round(4 * s);
  ctx.strokeRect(padX - 4 * s, padTop - 4 * s, rawW + 8 * s, rawH + 8 * s);

  drawCornerFiligree(ctx, padX + 20 * s, padTop + 20 * s, 1, 1, Math.round(70 * s), '#fde68a');
  drawCornerFiligree(ctx, padX + rawW - 20 * s, padTop + 20 * s, -1, 1, Math.round(70 * s), '#fde68a');

  if (meta.showCaption) {
    const bandCenterY = padTop + rawH + padBottom * 0.52;
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = Math.round(2 * s);
    ctx.beginPath();
    ctx.moveTo(padX + 40 * s, padTop + rawH + 26 * s);
    ctx.lineTo(padX + rawW - 40 * s, padTop + rawH + 26 * s);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(48 * s)}px Georgia, "Times New Roman", serif`;
    ctx.fillText(titleText, padX + 44 * s, bandCenterY - 22 * s);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `500 ${Math.round(25 * s)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(subText, padX + 44 * s, bandCenterY + 34 * s);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fde68a';
    ctx.font = `700 ${Math.round(30 * s)}px ui-monospace, monospace`;
    ctx.fillText(`${modeTag}  ·  ${meta.year}`, padX + rawW - 44 * s, bandCenterY - 12 * s);

    ctx.fillStyle = meta.accentHex || '#38bdf8';
    ctx.font = `600 ${Math.round(22 * s)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(
      meta.isHi ? '✦  होलोग्राफिक उत्सव स्मृति  ✦' : '✦  Holographic Celebration Keepsake  ✦',
      padX + rawW - 44 * s,
      bandCenterY + 34 * s,
    );
  }

  return out;
}
