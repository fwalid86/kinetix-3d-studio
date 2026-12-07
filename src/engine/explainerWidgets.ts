import * as THREE from 'three';
import type {
  Callout3DConfig,
  Counter3DConfig,
  FlowArrow3DConfig,
  PieChart3DConfig,
} from '../types/studio';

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

export const DEFAULT_PIE_CHART_CONFIG: PieChart3DConfig = {
  title: 'DISTRIBUSI STATISTIK',
  slices: [
    { label: 'Teknologi', value: 38, color: '#38bdf8' },
    { label: 'Edukasi', value: 28, color: '#34d399' },
    { label: 'Kreatif', value: 21, color: '#f59e0b' },
    { label: 'Lainnya', value: 13, color: '#f472b6' },
  ],
  startTime: 0.3,
  drawDuration: 2.0,
  highlightMode: 'auto_cycle',
  highlightDuration: 1.8,
  activeSliceIndex: 0,
  donutRatio: 0.56,
  showPercentages: true,
  showLegend: true,
  accentColor: '#38bdf8',
  bgColor: '#0f172a',
  textColor: '#f8fafc',
  billboard: true,
};

export function clonePieChartConfig(cfg?: Partial<PieChart3DConfig>): PieChart3DConfig {
  const baseSlices =
    Array.isArray(cfg?.slices) && cfg.slices.length > 0
      ? cfg.slices
      : DEFAULT_PIE_CHART_CONFIG.slices;
  return {
    ...DEFAULT_PIE_CHART_CONFIG,
    ...(cfg ?? {}),
    slices: baseSlices.map((s) => ({
      label: String(s.label || 'Bagian'),
      value: Math.max(0.1, Number(s.value) || 0),
      color: s.color || '#38bdf8',
    })),
  };
}

interface PieEvalState {
  drawProgress: number;
  activeIdx: number;
  popAmount: number;
}

function evaluatePieStateAtTime(cfg: PieChart3DConfig, time: number): PieEvalState {
  const startT = Number.isFinite(cfg.startTime) ? Math.max(0, cfg.startTime) : 0.3;
  const drawDur = Number.isFinite(cfg.drawDuration) ? Math.max(0.1, cfg.drawDuration) : 2.0;
  const rawDraw = Math.max(0, Math.min(1, (time - startT) / drawDur));
  const drawProgress = 1 - Math.pow(1 - rawDraw, 3);

  const count = cfg.slices.length;
  let activeIdx = -1;
  let popAmount = 0;

  if (count > 0) {
    if (cfg.highlightMode === 'auto_cycle') {
      const cycleStart = startT + drawDur;
      if (time >= cycleStart) {
        const elapsed = time - cycleStart;
        const slotDur = Math.max(0.35, Number(cfg.highlightDuration) || 1.8);
        activeIdx = Math.floor(elapsed / slotDur) % count;
        const u = (elapsed % slotDur) / slotDur;
        if (u < 0.18) {
          const p = u / 0.18;
          popAmount = 1 - Math.pow(1 - p, 3);
        } else if (u <= 0.86) {
          popAmount = 1;
        } else {
          const p = (1 - u) / 0.14;
          popAmount = Math.max(0, 1 - Math.pow(1 - p, 2));
        }
      }
    } else if (cfg.highlightMode === 'manual') {
      const idx = Math.round(cfg.activeSliceIndex);
      if (idx >= 0 && idx < count && drawProgress > 0.8) {
        activeIdx = idx;
        popAmount = Math.min(1, (drawProgress - 0.8) / 0.2);
      }
    }
  }

  return { drawProgress, activeIdx, popAmount };
}

function paintPieChartCanvas(
  canvas: HTMLCanvasElement,
  cfg: PieChart3DConfig,
  state: PieEvalState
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

  // Outer shadow & dark glass panel
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fillStyle = cfg.bgColor || '#0f172a';
  ctx.fill();
  ctx.restore();

  const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  grad.addColorStop(0, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fillStyle = grad;
  ctx.fill();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.lineWidth = 4;
  ctx.strokeStyle = cfg.accentColor || '#38bdf8';
  ctx.stroke();

  // Header title
  const titleText = (cfg.title || 'DISTRIBUSI STATISTIK').trim().toUpperCase();
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = '800 30px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = cfg.textColor || '#f8fafc';
  ctx.fillText(titleText, cardX + 38, cardY + 50, cardW - 76);

  // Subtle accent underline
  drawRoundedRect(ctx, cardX + 38, cardY + 74, 96, 5, 2.5);
  ctx.fillStyle = cfg.accentColor || '#38bdf8';
  ctx.fill();
  ctx.restore();

  const slices = cfg.slices.length > 0 ? cfg.slices : DEFAULT_PIE_CHART_CONFIG.slices;
  const total = slices.reduce((acc, s) => acc + Math.max(0.01, Number(s.value) || 0), 0);

  const hasLegend = cfg.showLegend;
  const cx = hasLegend ? cardX + cardW * 0.30 : cardX + cardW * 0.5;
  const cy = cardY + cardH * 0.56;
  const outerR = hasLegend ? 168 : 185;
  const donutRatio = Math.max(0, Math.min(0.74, Number(cfg.donutRatio) || 0));
  const innerR = donutRatio >= 0.2 ? outerR * donutRatio : 0;

  // Base background ring track
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  if (innerR > 0) {
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2, true);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.restore();

  const totalSweep = Math.PI * 2 * state.drawProgress;
  let startAngle = -Math.PI / 2;
  let accumulated = 0;

  // Precompute slice spans
  const sliceGeoms = slices.map((s, idx) => {
    const val = Math.max(0.01, Number(s.value) || 0);
    const pct = (val / total) * 100;
    const targetSpan = (val / total) * Math.PI * 2;
    const visSpan = Math.max(0, Math.min(targetSpan, totalSweep - accumulated));
    const sStart = startAngle;
    const sEnd = sStart + visSpan;
    startAngle += targetSpan;
    accumulated += targetSpan;
    return {
      idx,
      slice: s,
      val,
      pct,
      sStart,
      sEnd,
      visSpan,
    };
  });

  // Draw non-active slices first, then active slice on top for clean glow & explosion
  const drawOrder = [
    ...sliceGeoms.filter((g) => g.idx !== state.activeIdx),
    ...sliceGeoms.filter((g) => g.idx === state.activeIdx),
  ];

  for (const g of drawOrder) {
    if (g.visSpan <= 0.002) continue;
    const isActive = g.idx === state.activeIdx && state.popAmount > 0.01;
    const midAngle = g.sStart + g.visSpan / 2;
    const explodeDist = isActive ? 22 * state.popAmount : 0;
    const scx = cx + Math.cos(midAngle) * explodeDist;
    const scy = cy + Math.sin(midAngle) * explodeDist;
    const rOut = outerR + (isActive ? 10 * state.popAmount : 0);
    const rIn = innerR;

    ctx.save();
    if (state.activeIdx >= 0 && !isActive && state.popAmount > 0.01) {
      ctx.globalAlpha = 1 - 0.45 * state.popAmount;
    }

    if (isActive) {
      ctx.shadowColor = g.slice.color;
      ctx.shadowBlur = 26 * state.popAmount;
    }

    ctx.beginPath();
    if (rIn > 0) {
      ctx.arc(scx, scy, rOut, g.sStart, g.sEnd, false);
      ctx.arc(scx, scy, rIn, g.sEnd, g.sStart, true);
    } else {
      ctx.moveTo(scx, scy);
      ctx.arc(scx, scy, rOut, g.sStart, g.sEnd, false);
    }
    ctx.closePath();
    ctx.fillStyle = g.slice.color || '#38bdf8';
    ctx.fill();

    // Slice separator / active outline
    ctx.lineWidth = isActive ? 4 : 3;
    ctx.strokeStyle = isActive ? '#ffffff' : cfg.bgColor || '#0f172a';
    ctx.stroke();
    ctx.restore();

    // Percentage tag inside slice when large enough
    if (cfg.showPercentages && g.visSpan > 0.34 && state.drawProgress > 0.2) {
      const labelR = rIn > 0 ? (rIn + rOut) / 2 : rOut * 0.64;
      const lx = scx + Math.cos(midAngle) * labelR;
      const ly = scy + Math.sin(midAngle) * labelR;
      const shownPct = Math.round(g.pct * state.drawProgress);

      ctx.save();
      if (state.activeIdx >= 0 && !isActive && state.popAmount > 0.01) {
        ctx.globalAlpha = 1 - 0.4 * state.popAmount;
      }
      ctx.font = isActive
        ? '900 26px "Inter", "Segoe UI", system-ui, sans-serif'
        : '800 22px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${shownPct}%`, lx, ly);
      ctx.restore();
    }
  }

  // Donut center readout (shows highlighted slice clearly!)
  if (innerR > 0) {
    const activeGeom =
      state.activeIdx >= 0 && state.popAmount > 0.15 ? sliceGeoms[state.activeIdx] : null;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (activeGeom) {
      ctx.font = `900 ${Math.round(innerR * 0.52)}px "Inter", "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = activeGeom.slice.color || cfg.textColor || '#f8fafc';
      ctx.fillText(`${Math.round(activeGeom.pct)}%`, cx, cy - 10, innerR * 1.65);

      ctx.font = '700 21px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = cfg.textColor || '#f8fafc';
      ctx.fillText(activeGeom.slice.label.toUpperCase(), cx, cy + 28, innerR * 1.7);
    } else {
      const pctDone = Math.round(state.drawProgress * 100);
      ctx.font = `900 ${Math.round(innerR * 0.48)}px "Inter", "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = cfg.textColor || '#f8fafc';
      ctx.fillText(`${pctDone}%`, cx, cy - 10, innerR * 1.65);

      ctx.font = '700 20px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = cfg.accentColor || '#38bdf8';
      ctx.fillText('TOTAL', cx, cy + 26, innerR * 1.65);
    }
    ctx.restore();
  }

  // Right-side interactive legend highlighting the active slice
  if (hasLegend) {
    const legX = cardX + cardW * 0.56;
    const legW = cardW * 0.40;
    const maxVisible = Math.min(slices.length, 6);
    const legTop = cardY + 106;
    const availH = cardH - 134;
    const rowGap = 12;
    const rowH = Math.min(62, Math.floor((availH - rowGap * (maxVisible - 1)) / maxVisible));

    for (let i = 0; i < maxVisible; i++) {
      const g = sliceGeoms[i];
      const ry = legTop + i * (rowH + rowGap);
      const isActive = i === state.activeIdx && state.popAmount > 0.1;

      ctx.save();
      if (state.activeIdx >= 0 && !isActive && state.popAmount > 0.1) {
        ctx.globalAlpha = 1 - 0.35 * state.popAmount;
      }

      drawRoundedRect(ctx, legX, ry, legW, rowH, 14);
      ctx.fillStyle = isActive ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.04)';
      ctx.fill();

      ctx.lineWidth = isActive ? 3 : 1.5;
      ctx.strokeStyle = isActive ? g.slice.color : 'rgba(255,255,255,0.12)';
      ctx.stroke();

      // Left color indicator bar / dot
      drawRoundedRect(ctx, legX + 12, ry + 11, 10, rowH - 22, 5);
      ctx.fillStyle = g.slice.color;
      ctx.fill();

      // Label
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = isActive
        ? '800 23px "Inter", "Segoe UI", system-ui, sans-serif'
        : '600 21px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = cfg.textColor || '#f8fafc';
      ctx.fillText(g.slice.label, legX + 34, ry + rowH / 2, legW - 132);

      // Percentage right-aligned
      ctx.textAlign = 'right';
      ctx.font = '800 24px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = isActive ? g.slice.color : '#cbd5e1';
      ctx.fillText(`${Math.round(g.pct * state.drawProgress)}%`, legX + legW - 16, ry + rowH / 2);
      ctx.restore();
    }
  }
}

export function createPieChart3DObject(
  config: Partial<PieChart3DConfig> = {},
  maxAniso = 4
): THREE.Group {
  const cfg = clonePieChartConfig(config);
  const group = new THREE.Group();
  group.name = 'pie_chart_3d_root';

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 560;
  const previewState = evaluatePieStateAtTime(cfg, cfg.startTime + cfg.drawDuration);
  paintPieChartCanvas(canvas, cfg, previewState);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAniso);
  texture.needsUpdate = true;

  const geo = new THREE.PlaneGeometry(3.2, 1.75);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'pie_chart_3d_panel';
  mesh.position.y = 0.92;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  group.add(mesh);

  group.userData.widgetKind = 'pie_chart_3d';
  group.userData.widgetCanvas = canvas;
  group.userData.widgetTexture = texture;
  group.userData.lastPieKey = '';

  return group;
}

export function updatePieChart3DAtTime(
  obj: THREE.Object3D,
  cfg: PieChart3DConfig,
  time: number
) {
  const merged = clonePieChartConfig(cfg);
  const state = evaluatePieStateAtTime(merged, time);
  const drawStep = Math.round(state.drawProgress * 120);
  const popStep = Math.round(state.popAmount * 40);
  const slicesSig = merged.slices.map((s) => `${s.label}:${s.value}:${s.color}`).join(',');
  const key = `${drawStep}|${state.activeIdx}|${popStep}|${merged.title}|${merged.donutRatio}|${merged.showPercentages}|${merged.showLegend}|${merged.bgColor}|${merged.textColor}|${merged.accentColor}|${slicesSig}`;

  if (obj.userData.lastPieKey === key) return;

  const canvas = obj.userData.widgetCanvas as HTMLCanvasElement | undefined;
  const texture = obj.userData.widgetTexture as THREE.CanvasTexture | undefined;
  if (!canvas || !texture) return;

  paintPieChartCanvas(canvas, merged, state);
  texture.needsUpdate = true;
  obj.userData.lastPieKey = key;
}
