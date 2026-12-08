import * as THREE from 'three';
import { ProceduralTextureId } from '../types/studio';

const textureCache = new Map<string, THREE.CanvasTexture>();

function createCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function getProceduralTexture(
  id: ProceduralTextureId,
  maxAnisotropy = 4
): THREE.CanvasTexture | null {
  if (id === 'none') return null;
  if (textureCache.has(id)) {
    return textureCache.get(id)!;
  }

  const [canvas, ctx] = createCanvas(512);

  if (id === 'brushed_metal') {
    ctx.fillStyle = '#c8cdd5';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y++) {
      const v = 185 + Math.floor(Math.sin(y * 0.65) * 14 + (Math.random() - 0.5) * 24);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(0, y, 512, 1);
    }
  } else if (id === 'carbon_fiber') {
    ctx.fillStyle = '#14171d';
    ctx.fillRect(0, 0, 512, 512);
    const step = 16;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const odd = ((x / step) + (y / step)) % 2 === 0;
        const grad = ctx.createLinearGradient(x, y, x + step, y + step);
        if (odd) {
          grad.addColorStop(0, '#2a303c');
          grad.addColorStop(1, '#12151a');
        } else {
          grad.addColorStop(0, '#181c23');
          grad.addColorStop(1, '#313846');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, step - 1, step - 1);
      }
    }
  } else if (id === 'wood_grain') {
    ctx.fillStyle = '#7c4e2d';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 2) {
      const wave = Math.sin(y * 0.04) * 18 + Math.sin(y * 0.13) * 6;
      const shade = Math.floor((Math.sin((y + wave) * 0.18) + 1) * 18);
      ctx.fillStyle = `rgb(${112 + shade}, ${68 + Math.floor(shade * 0.7)}, ${38 + Math.floor(shade * 0.4)})`;
      ctx.fillRect(0, y, 512, 2);
    }
  } else if (id === 'marble') {
    ctx.fillStyle = '#e7e8ea';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(110, 118, 130, 0.35)';
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.lineWidth = 1 + Math.random() * 3;
      let px = Math.random() * 512;
      let py = 0;
      ctx.moveTo(px, py);
      for (let seg = 0; seg < 16; seg++) {
        px += (Math.random() - 0.45) * 64;
        py += 36;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (id === 'grid_tech') {
    ctx.fillStyle = '#161b24';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#2d3748';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 508, 508);
  } else if (id === 'checker') {
    const sq = 64;
    for (let y = 0; y < 512; y += sq) {
      for (let x = 0; x < 512; x += sq) {
        ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#e2e8f0' : '#334155';
        ctx.fillRect(x, y, sq, sq);
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.userData = { ...(texture.userData || {}), isProceduralPreset: true, presetId: id };
  texture.needsUpdate = true;

  textureCache.set(id, texture);
  return texture;
}

export function createClockDialTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const key = 'clock_dial_special';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = createCanvas(512);
  const cx = 256;
  const cy = 256;

  const bg = ctx.createRadialGradient(cx, cy, 20, cx, cy, 250);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(0.85, '#e2e8f0');
  bg.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, 252, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const rOuter = 224;
    const rInner = isHour ? 196 : 212;
    ctx.strokeStyle = isHour ? '#0f172a' : '#64748b';
    ctx.lineWidth = isHour ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.stroke();
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 30px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let h = 1; h <= 12; h++) {
    const angle = (h / 12) * Math.PI * 2 - Math.PI / 2;
    const r = 166;
    ctx.fillText(String(h), cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
  }

  ctx.fillStyle = '#b45309';
  ctx.font = '600 16px Plus Jakarta Sans, sans-serif';
  ctx.fillText('CHRONOGRAPH', cx, cy - 64);
  ctx.fillStyle = '#475569';
  ctx.font = '500 13px JetBrains Mono, monospace';
  ctx.fillText('AUTOMATIC', cx, cy + 72);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const key = 'contact_shadow_radial';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = createCanvas(256);
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export function createHumanSkinTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const key = 'human_skin_procedural';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = createCanvas(512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#e8b99a');
  grad.addColorStop(0.5, '#dfab89');
  grad.addColorStop(1, '#d39b78');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle organic skin micro-variation / pores
  for (let i = 0; i < 3200; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 23421.6312) % 1;
    const px = Math.abs(x) * 512;
    const py = Math.abs(y) * 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(180, 108, 76, 0.08)' : 'rgba(255, 224, 200, 0.09)';
    ctx.fillRect(px, py, 2, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export function createHumanEyeTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const key = 'human_eye_iris';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = createCanvas(256);
  const cx = 128;
  const cy = 128;

  // Sclera base
  const sclera = ctx.createRadialGradient(cx, cy, 40, cx, cy, 128);
  sclera.addColorStop(0, '#ffffff');
  sclera.addColorStop(0.75, '#f1f5f9');
  sclera.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = sclera;
  ctx.fillRect(0, 0, 256, 256);

  // Outer dark limbal ring
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.fillStyle = '#1e293b';
  ctx.fill();

  // Warm hazel-brown iris gradient
  const iris = ctx.createRadialGradient(cx, cy, 14, cx, cy, 58);
  iris.addColorStop(0, '#92400e');
  iris.addColorStop(0.55, '#475569');
  iris.addColorStop(1, '#1e293b');
  ctx.beginPath();
  ctx.arc(cx, cy, 57, 0, Math.PI * 2);
  ctx.fillStyle = iris;
  ctx.fill();

  // Radial iris fibers
  ctx.strokeStyle = 'rgba(217, 159, 98, 0.38)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20);
    ctx.lineTo(cx + Math.cos(a) * 55, cy + Math.sin(a) * 55);
    ctx.stroke();
  }

  // Deep pupil
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#05070a';
  ctx.fill();

  // Crisp studio catchlight
  ctx.beginPath();
  ctx.arc(cx - 16, cy - 16, 8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export function createFabricWeaveTexture(baseHex = '#1e293b', maxAnisotropy = 4): THREE.CanvasTexture {
  const key = `fabric_weave_${baseHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = createCanvas(256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.09)';
  for (let i = 2; i < 256; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(0, i);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export function createSkyDomeTexture(
  mode: 'daylight' | 'sunset' | 'night' = 'daylight'
): THREE.CanvasTexture {
  const key = `sky_dome_${mode}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (mode === 'daylight') {
    grad.addColorStop(0.0, '#1d6ec1');
    grad.addColorStop(0.28, '#4fa3e3');
    grad.addColorStop(0.46, '#9cd2f5');
    grad.addColorStop(0.52, '#e3f2fc');
    grad.addColorStop(0.58, '#c5dff0');
    grad.addColorStop(1.0, '#6e8ea3');
  } else if (mode === 'sunset') {
    grad.addColorStop(0.0, '#172554');
    grad.addColorStop(0.24, '#4c1d95');
    grad.addColorStop(0.42, '#db2777');
    grad.addColorStop(0.5, '#fb923c');
    grad.addColorStop(0.56, '#fde68a');
    grad.addColorStop(1.0, '#1e293b');
  } else {
    grad.addColorStop(0.0, '#020617');
    grad.addColorStop(0.26, '#0b1633');
    grad.addColorStop(0.46, '#132447');
    grad.addColorStop(0.54, '#1b2f52');
    grad.addColorStop(1.0, '#090e1a');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  if (mode === 'night') {
    // Twinkling procedural starfield
    for (let i = 0; i < 420; i++) {
      const sx = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * 1024;
      const sy = Math.abs((Math.sin(i * 78.233) * 23421.6312) % 1) * 245;
      const r = i % 11 === 0 ? 1.8 : i % 3 === 0 ? 1.1 : 0.7;
      ctx.fillStyle = i % 7 === 0 ? 'rgba(186,230,253,0.92)' : 'rgba(255,255,255,0.78)';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Soft moon disc & halo
    const moonGlow = ctx.createRadialGradient(290, 130, 6, 290, 130, 95);
    moonGlow.addColorStop(0, 'rgba(241,245,249,1)');
    moonGlow.addColorStop(0.2, 'rgba(191,219,254,0.55)');
    moonGlow.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, 1024, 512);
  } else {
    // Soft sun glow
    const sunX = mode === 'daylight' ? 760 : 720;
    const sunY = mode === 'daylight' ? 175 : 238;
    const sunGlow = ctx.createRadialGradient(
      sunX,
      sunY,
      8,
      sunX,
      sunY,
      mode === 'daylight' ? 140 : 210
    );
    if (mode === 'daylight') {
      sunGlow.addColorStop(0, 'rgba(255, 253, 240, 1)');
      sunGlow.addColorStop(0.18, 'rgba(255, 246, 210, 0.72)');
      sunGlow.addColorStop(0.55, 'rgba(255, 241, 200, 0.18)');
      sunGlow.addColorStop(1, 'rgba(255, 241, 200, 0)');
    } else {
      sunGlow.addColorStop(0, 'rgba(255, 248, 220, 1)');
      sunGlow.addColorStop(0.16, 'rgba(253, 186, 116, 0.85)');
      sunGlow.addColorStop(0.55, 'rgba(251, 113, 133, 0.25)');
      sunGlow.addColorStop(1, 'rgba(251, 113, 133, 0)');
    }
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, 1024, 512);

    // Wispy high-altitude cloud bands
    ctx.fillStyle =
      mode === 'daylight' ? 'rgba(255, 255, 255, 0.28)' : 'rgba(254, 215, 170, 0.24)';
    for (let i = 0; i < 42; i++) {
      const cx = (Math.sin(i * 41.7) * 0.5 + 0.5) * 1024;
      const cy = 115 + (Math.cos(i * 19.3) * 0.5 + 0.5) * 125;
      const rx = 38 + (i % 5) * 24;
      const ry = 7 + (i % 3) * 5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export function createAsphaltRoadTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const key = 'world_asphalt_road';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = createCanvas(512);
  ctx.fillStyle = '#2b303a';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * 512;
    const y = Math.abs((Math.sin(i * 78.233) * 23421.6312) % 1) * 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(x, y, 2, 2);
  }

  // White shoulder edge lines
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(26, 0, 12, 512);
  ctx.fillRect(474, 0, 12, 512);

  // Dashed amber centerline
  ctx.fillStyle = '#f59e0b';
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(249, y, 14, 54);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 10);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export function createBuildingFacadeTexture(
  glassHex = '#38bdf8',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const key = `building_facade_${glassHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = createCanvas(512);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 8;
  const rows = 12;
  const cw = 512 / cols;
  const rh = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const seed = Math.sin(r * 31.7 + c * 17.3) * 43758.5453;
      const frac = Math.abs(seed % 1);
      const gx = c * cw + 5;
      const gy = r * rh + 6;
      const gw = cw - 10;
      const gh = rh - 11;

      const wg = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
      if (frac > 0.78) {
        // Warm sunlit / interior lit office
        wg.addColorStop(0, '#fef3c7');
        wg.addColorStop(1, '#f59e0b');
      } else if (frac > 0.35) {
        wg.addColorStop(0, glassHex);
        wg.addColorStop(1, '#1e3a5f');
      } else {
        wg.addColorStop(0, '#475569');
        wg.addColorStop(1, '#0f172a');
      }
      ctx.fillStyle = wg;
      ctx.fillRect(gx, gy, gw, gh);

      // Subtle diagonal sky specular reflection
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(gx + 2, gy + 2, gw * 0.4, 4);
    }
  }

  // Horizontal concrete slab spandrels
  ctx.fillStyle = '#e2e8f0';
  for (let r = 0; r <= rows; r++) {
    ctx.fillRect(0, r * rh - 2, 512, 5);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export function createGrassTerrainTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const key = 'world_grass_micro';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = createCanvas(512);
  ctx.fillStyle = '#e6ece4';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 8000; i++) {
    const x = Math.abs((Math.sin(i * 19.19) * 31991.73) % 1) * 512;
    const y = Math.abs((Math.sin(i * 53.71) * 14923.31) % 1) * 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(60,90,55,0.10)';
    ctx.fillRect(x, y, 3, 3);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(18, 18);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export function create2DMotionBannerTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const key = 'motion_2d_banner_card';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 1024, 512);
  const r = 44;
  const x = 36;
  const y = 56;
  const w = 952;
  const h = 400;

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();

  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.lineWidth = 8;
  const borderGrad = ctx.createLinearGradient(x, y, x + w, y);
  borderGrad.addColorStop(0, '#f59e0b');
  borderGrad.addColorStop(0.5, '#f43f5e');
  borderGrad.addColorStop(1, '#38bdf8');
  ctx.strokeStyle = borderGrad;
  ctx.stroke();

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(108, 128, 84, 14);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 28px Plus Jakarta Sans, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MOTION GRAPHICS · 2D STUDIO', 212, 144);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 108px Outfit, sans-serif';
  ctx.fillText('KINETIX 2D', 106, 268);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 32px Plus Jakarta Sans, sans-serif';
  ctx.fillText('Animasi Vektor · Keyframe · Elastic Easing', 108, 336);

  const dotColors = ['#f59e0b', '#f43f5e', '#38bdf8', '#10b981'];
  dotColors.forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(124 + i * 44, 396, 11, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}
