import * as THREE from 'three';
import type { Callout3DConfig, Counter3DConfig, FlowArrow3DConfig } from '../types/studio';

export const DEFAULT_CALLOUT_CONFIG: Callout3DConfig = {
  title: 'FAKTA PENTING',
  subtitle: 'Label callout 3D menghadap kamera',
  accentColor: '#f59e0b',
  bgColor: '#0f172a',
  textColor: '#f8fafc',
  billboard: true,
  pointerEnabled: true,
};

export const DEFAULT_COUNTER_CONFIG: Counter3DConfig = {
  label: 'PERTUMBUHAN',
  startValue: 0,
  endValue: 85,
  prefix: '',
  suffix: '%',
  decimals: 0,
  startTime: 0.4,
  endTime: 3.6,
  accentColor: '#38bdf8',
  bgColor: '#0f172a',
  textColor: '#f8fafc',
  billboard: true,
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function paintCalloutCanvas(canvas: HTMLCanvasElement, cfg: Callout3DConfig) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const hasSub = Boolean(cfg.subtitle && cfg.subtitle.trim().length > 0);
  const padX = 36;
  const cardX = 22;
  const cardY = 26;
  const cardW = w - 44;
  const cardH = cfg.pointerEnabled ? h - 108 : h - 52;

  // Soft outer glow / shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 30);
  ctx.fillStyle = cfg.bgColor || '#0f172a';
  ctx.fill();
  ctx.restore();

  // Subtle top highlight overlay
  const grad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  grad.addColorStop(0, 'rgba(255,255,255,0.10)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.02)');
  grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 30);
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp accent border
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 30);
  ctx.lineWidth = 5;
  ctx.strokeStyle = cfg.accentColor || '#f59e0b';
  ctx.stroke();

  // Left accent bar
  drawRoundedRect(ctx, cardX + 20, cardY + 26, 14, cardH - 52, 7);
  ctx.fillStyle = cfg.accentColor || '#f59e0b';
  ctx.fill();

  // Pointer triangle & target dot at bottom center
  if (cfg.pointerEnabled) {
    const cx = w / 2;
    const tipY = cardY + cardH + 34;
    ctx.beginPath();
    ctx.moveTo(cx - 24, cardY + cardH - 2);
    ctx.lineTo(cx + 24, cardY + cardH - 2);
    ctx.lineTo(cx, tipY);
    ctx.closePath();
    ctx.fillStyle = cfg.bgColor || '#0f172a';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = cfg.accentColor || '#f59e0b';
    ctx.stroke();

    // Target dot
    ctx.beginPath();
    ctx.arc(cx, tipY + 24, 12, 0, Math.PI * 2);
    ctx.fillStyle = cfg.accentColor || '#f59e0b';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, tipY + 24, 21, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = cfg.accentColor || '#f59e0b';
    ctx.globalAlpha = 0.45;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Title text
  const textStartX = cardX + 56;
  const maxTextW = cardW - 56 - padX;
  const titleText = (cfg.title || 'CALLOUT').trim();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = cfg.textColor || '#f8fafc';

  let titleSize = hasSub ? 54 : 66;
  ctx.font = `800 ${titleSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
  while (titleSize > 28 && ctx.measureText(titleText).width > maxTextW) {
    titleSize -= 2;
    ctx.font = `800 ${titleSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
  }
  const titleY = hasSub ? cardY + cardH * 0.39 : cardY + cardH * 0.5;
  ctx.fillText(titleText, textStartX, titleY, maxTextW);

  // Subtitle text
  if (hasSub) {
    const sub = (cfg.subtitle ?? '').trim();
    let subSize = 32;
    ctx.font = `500 ${subSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
    while (subSize > 20 && ctx.measureText(sub).width > maxTextW) {
      subSize -= 2;
      ctx.font = `500 ${subSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
    }
    ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
    ctx.fillText(sub, textStartX, cardY + cardH * 0.72, maxTextW);
  }
}

export function createCallout3DObject(
  config: Partial<Callout3DConfig> = {},
  maxAniso = 4
): THREE.Group {
  const cfg: Callout3DConfig = { ...DEFAULT_CALLOUT_CONFIG, ...config };
  const group = new THREE.Group();
  group.name = 'callout_3d_root';

  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 320;
  paintCalloutCanvas(canvas, cfg);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAniso);
  texture.needsUpdate = true;

  const geo = new THREE.PlaneGeometry(2.55, 1.06);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'callout_3d_panel';
  mesh.position.y = 0.58;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  group.add(mesh);

  group.userData.widgetKind = 'callout_3d';
  group.userData.widgetCanvas = canvas;
  group.userData.widgetTexture = texture;
  group.userData.widgetHash = JSON.stringify(cfg);

  return group;
}

export function updateCallout3DTexture(obj: THREE.Object3D, cfg: Callout3DConfig) {
  const merged: Callout3DConfig = { ...DEFAULT_CALLOUT_CONFIG, ...cfg };
  const hash = JSON.stringify(merged);
  if (obj.userData.widgetHash === hash) return;

  const canvas = obj.userData.widgetCanvas as HTMLCanvasElement | undefined;
  const texture = obj.userData.widgetTexture as THREE.CanvasTexture | undefined;
  if (!canvas || !texture) return;

  paintCalloutCanvas(canvas, merged);
  texture.needsUpdate = true;
  obj.userData.widgetHash = hash;
}

export function formatCounterValueAtTime(cfg: Counter3DConfig, time: number): string {
  const startT = Number.isFinite(cfg.startTime) ? cfg.startTime : 0;
  const endT = Number.isFinite(cfg.endTime) ? Math.max(startT + 0.01, cfg.endTime) : startT + 2;
  const rawU = (time - startT) / (endT - startT);
  const u = Math.max(0, Math.min(1, rawU));
  // Ease-out cubic for satisfying count-up finish
  const eased = 1 - Math.pow(1 - u, 3);
  const val = cfg.startValue + (cfg.endValue - cfg.startValue) * eased;
  const decimals = Math.max(0, Math.min(4, Math.round(cfg.decimals ?? 0)));

  const formatted = val.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return `${cfg.prefix ?? ''}${formatted}${cfg.suffix ?? ''}`;
}

function paintCounterCanvas(
  canvas: HTMLCanvasElement,
  cfg: Counter3DConfig,
  displayText: string,
  progress: number
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const cardX = 24;
  const cardY = 24;
  const cardW = w - 48;
  const cardH = h - 48;

  // Shadow & background
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.58)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fillStyle = cfg.bgColor || '#0f172a';
  ctx.fill();
  ctx.restore();

  // Gradient sheen
  const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  grad.addColorStop(0, 'rgba(255,255,255,0.09)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fillStyle = grad;
  ctx.fill();

  // Border
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.lineWidth = 5;
  ctx.strokeStyle = cfg.accentColor || '#38bdf8';
  ctx.stroke();

  // Label at top
  const label = (cfg.label || '').trim().toUpperCase();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (label) {
    ctx.font = '700 30px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = cfg.accentColor || '#38bdf8';
    ctx.fillText(label, w / 2, cardY + 62, cardW - 72);
  }

  // Big counter number
  let numSize = 114;
  const maxNumW = cardW - 64;
  ctx.font = `900 ${numSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
  while (numSize > 42 && ctx.measureText(displayText).width > maxNumW) {
    numSize -= 4;
    ctx.font = `900 ${numSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
  }
  ctx.fillStyle = cfg.textColor || '#f8fafc';
  ctx.fillText(displayText, w / 2, label ? cardY + cardH * 0.56 : cardY + cardH * 0.48, maxNumW);

  // Subtle animated progress bar at bottom
  const barX = cardX + 46;
  const barW = cardW - 92;
  const barH = 12;
  const barY = cardY + cardH - 36;

  drawRoundedRect(ctx, barX, barY, barW, barH, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();

  const fillW = Math.max(barH, barW * Math.max(0, Math.min(1, progress)));
  drawRoundedRect(ctx, barX, barY, fillW, barH, 6);
  ctx.fillStyle = cfg.accentColor || '#38bdf8';
  ctx.fill();
}

export function createAnimatedCounterObject(
  config: Partial<Counter3DConfig> = {},
  maxAniso = 4
): THREE.Group {
  const cfg: Counter3DConfig = { ...DEFAULT_COUNTER_CONFIG, ...config };
  const group = new THREE.Group();
  group.name = 'counter_3d_root';

  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 340;
  const initialText = formatCounterValueAtTime(cfg, cfg.endTime);
  paintCounterCanvas(canvas, cfg, initialText, 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAniso);
  texture.needsUpdate = true;

  const geo = new THREE.PlaneGeometry(2.45, 1.08);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'counter_3d_panel';
  mesh.position.y = 0.58;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  group.add(mesh);

  group.userData.widgetKind = 'counter_3d';
  group.userData.widgetCanvas = canvas;
  group.userData.widgetTexture = texture;
  group.userData.lastCounterKey = `${initialText}|100|${cfg.label}|${cfg.accentColor}|${cfg.bgColor}|${cfg.textColor}`;

  return group;
}

export function updateAnimatedCounterAtTime(
  obj: THREE.Object3D,
  cfg: Counter3DConfig,
  time: number
) {
  const merged: Counter3DConfig = { ...DEFAULT_COUNTER_CONFIG, ...cfg };
  const startT = Number.isFinite(merged.startTime) ? merged.startTime : 0;
  const endT = Number.isFinite(merged.endTime) ? Math.max(startT + 0.01, merged.endTime) : startT + 2;
  const rawU = Math.max(0, Math.min(1, (time - startT) / (endT - startT)));
  const eased = 1 - Math.pow(1 - rawU, 3);
  const displayText = formatCounterValueAtTime(merged, time);
  const barStep = Math.round(eased * 100);
  const key = `${displayText}|${barStep}|${merged.label}|${merged.accentColor}|${merged.bgColor}|${merged.textColor}`;

  if (obj.userData.lastCounterKey === key) return;

  const canvas = obj.userData.widgetCanvas as HTMLCanvasElement | undefined;
  const texture = obj.userData.widgetTexture as THREE.CanvasTexture | undefined;
  if (!canvas || !texture) return;

  paintCounterCanvas(canvas, merged, displayText, eased);
  texture.needsUpdate = true;
  obj.userData.lastCounterKey = key;
}

export const DEFAULT_FLOW_ARROW_CONFIG: FlowArrow3DConfig = {
  length: 3.2,
  thickness: 0.42,
  color: '#38bdf8',
  bgColor: '#0c2340',
  speed: 1.4,
  style: 'chevron',
  showHead: true,
  label: '',
};

function paintFlowArrowCanvas(
  canvas: HTMLCanvasElement,
  cfg: FlowArrow3DConfig,
  phase: number
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const headW = cfg.showHead ? Math.round(h * 0.92) : 0;
  const shaftX = 12;
  const shaftW = w - shaftX - headW - 10;
  const shaftH = Math.round(h * 0.46);
  const shaftY = Math.round((h - shaftH) / 2);
  const cy = h / 2;

  // Track backdrop
  ctx.save();
  drawRoundedRect(ctx, shaftX, shaftY, shaftW, shaftH, shaftH / 2);
  ctx.fillStyle = cfg.bgColor || '#0c2340';
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = cfg.color || '#38bdf8';
  ctx.globalAlpha = 0.55;
  ctx.stroke();
  ctx.restore();

  // Clip animated pattern inside shaft
  ctx.save();
  drawRoundedRect(ctx, shaftX + 4, shaftY + 4, Math.max(8, shaftW - 8), Math.max(8, shaftH - 8), shaftH / 2);
  ctx.clip();

  const step = 64;
  const normPhase = ((phase % 1) + 1) % 1;
  const offset = normPhase * step;
  const col = cfg.color || '#38bdf8';

  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  ctx.shadowColor = col;
  ctx.shadowBlur = 14;

  if (cfg.style === 'dots') {
    const r = Math.max(7, shaftH * 0.25);
    for (let x = shaftX - step + offset; x < shaftX + shaftW + step; x += step) {
      ctx.beginPath();
      ctx.arc(x, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (cfg.style === 'dashed') {
    const dashW = step * 0.56;
    const dashH = Math.max(10, shaftH * 0.44);
    for (let x = shaftX - step + offset; x < shaftX + shaftW + step; x += step) {
      drawRoundedRect(ctx, x, cy - dashH / 2, dashW, dashH, dashH / 2);
      ctx.fill();
    }
  } else {
    // chevron
    ctx.lineWidth = Math.max(10, shaftH * 0.22);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const halfH = shaftH * 0.34;
    const dir = (cfg.speed ?? 1) < 0 ? -1 : 1;
    const tipDx = 18 * dir;
    for (let x = shaftX - step + offset; x < shaftX + shaftW + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x - tipDx, cy - halfH);
      ctx.lineTo(x + tipDx, cy);
      ctx.lineTo(x - tipDx, cy + halfH);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Arrow head
  if (cfg.showHead) {
    const baseX = shaftX + shaftW - 6;
    const tipX = w - 10;
    const pulse = 0.85 + 0.15 * Math.sin(normPhase * Math.PI * 2);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(baseX, Math.round(h * 0.14));
    ctx.lineTo(tipX, cy);
    ctx.lineTo(baseX, Math.round(h * 0.86));
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.globalAlpha = pulse;
    ctx.shadowColor = col;
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.restore();
  }

  // Optional label pill centered above shaft
  const lbl = (cfg.label ?? '').trim();
  if (lbl) {
    ctx.save();
    ctx.font = '800 28px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textW = Math.min(shaftW - 24, ctx.measureText(lbl).width);
    const pillW = textW + 28;
    const pillH = 38;
    const pillX = shaftX + shaftW / 2 - pillW / 2;
    const pillY = Math.max(2, shaftY - pillH - 4);
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 12);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = col;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(lbl, shaftX + shaftW / 2, pillY + pillH / 2, shaftW - 36);
    ctx.restore();
  }
}

export function createFlowArrow3DObject(
  config: Partial<FlowArrow3DConfig> = {},
  maxAniso = 4
): THREE.Group {
  const cfg: FlowArrow3DConfig = { ...DEFAULT_FLOW_ARROW_CONFIG, ...config };
  const group = new THREE.Group();
  group.name = 'flow_arrow_3d_root';

  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  paintFlowArrowCanvas(canvas, cfg, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAniso);
  texture.needsUpdate = true;

  const len = Math.max(0.6, cfg.length);
  const thick = Math.max(0.15, cfg.thickness);
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Crossed planes (front + top) so the flow arrow reads clearly from both side & elevated angles
  const frontMesh = new THREE.Mesh(geo, mat);
  frontMesh.name = 'flow_arrow_3d_front';
  frontMesh.scale.set(len, thick * 1.9, 1);
  frontMesh.position.y = thick * 0.95;
  group.add(frontMesh);

  const topMesh = new THREE.Mesh(geo, mat);
  topMesh.name = 'flow_arrow_3d_top';
  topMesh.rotation.x = -Math.PI / 2;
  topMesh.scale.set(len, thick * 1.9, 1);
  topMesh.position.y = thick * 0.95;
  topMesh.visible = !cfg.label;
  group.add(topMesh);

  group.userData.widgetKind = 'flow_arrow_3d';
  group.userData.widgetCanvas = canvas;
  group.userData.widgetTexture = texture;
  group.userData.frontMesh = frontMesh;
  group.userData.topMesh = topMesh;
  group.userData.lastFlowKey = '';

  return group;
}

export function updateFlowArrowAtTime(
  obj: THREE.Object3D,
  cfg: FlowArrow3DConfig,
  time: number
) {
  const merged: FlowArrow3DConfig = { ...DEFAULT_FLOW_ARROW_CONFIG, ...cfg };
  const phase = time * (merged.speed ?? 1.4);
  const phaseStep = Math.round((((phase % 1) + 1) % 1) * 48);
  const len = Math.max(0.6, Math.min(12, merged.length || 3.2));
  const thick = Math.max(0.15, Math.min(2, merged.thickness || 0.42));

  const frontMesh = obj.userData.frontMesh as THREE.Mesh | undefined;
  const topMesh = obj.userData.topMesh as THREE.Mesh | undefined;
  if (frontMesh) {
    frontMesh.scale.set(len, thick * 1.9, 1);
    frontMesh.position.y = thick * 0.95;
  }
  if (topMesh) {
    topMesh.scale.set(len, thick * 1.9, 1);
    topMesh.position.y = thick * 0.95;
    topMesh.visible = !(merged.label && merged.label.trim().length > 0);
  }

  const key = `${phaseStep}|${merged.color}|${merged.bgColor}|${merged.style}|${merged.showHead}|${merged.speed < 0 ? -1 : 1}|${merged.label ?? ''}`;
  if (obj.userData.lastFlowKey === key) return;

  const canvas = obj.userData.widgetCanvas as HTMLCanvasElement | undefined;
  const texture = obj.userData.widgetTexture as THREE.CanvasTexture | undefined;
  if (!canvas || !texture) return;

  paintFlowArrowCanvas(canvas, merged, phase);
  texture.needsUpdate = true;
  obj.userData.lastFlowKey = key;
}
