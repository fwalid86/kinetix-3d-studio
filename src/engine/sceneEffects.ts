import * as THREE from 'three';
import { ParticlePresetId, SceneEffectsConfig, Vec3Tuple } from '../types/studio';

const MAX_PARTICLES = 420;

interface ParticleSeed {
  x: number;
  y: number;
  z: number;
  speed: number;
  phase: number;
  drift: number;
  colorIdx: number;
}

const CONFETTI_COLORS = [
  new THREE.Color('#f59e0b'),
  new THREE.Color('#38bdf8'),
  new THREE.Color('#ec4899'),
  new THREE.Color('#34d399'),
  new THREE.Color('#a78bfa'),
  new THREE.Color('#fde047'),
];

const SPARK_COLORS = [
  new THREE.Color('#fde047'),
  new THREE.Color('#fb923c'),
  new THREE.Color('#f97316'),
  new THREE.Color('#ef4444'),
];

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.82)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export interface StudioParticleHandle {
  points: THREE.Points;
  seeds: ParticleSeed[];
  lastPreset: ParticlePresetId;
  dispose: () => void;
}

export function createStudioParticleSystem(): StudioParticleHandle {
  const rand = seededRandom(20261204);
  const seeds: ParticleSeed[] = [];
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);

  for (let i = 0; i < MAX_PARTICLES; i++) {
    const x = (rand() - 0.5) * 18;
    const y = rand() * 10;
    const z = (rand() - 0.5) * 18;
    seeds.push({
      x,
      y,
      z,
      speed: 0.65 + rand() * 0.9,
      phase: rand() * Math.PI * 2,
      drift: 0.35 + rand() * 0.85,
      colorIdx: Math.floor(rand() * 12),
    });
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    colors[i * 3] = 1;
    colors[i * 3 + 1] = 1;
    colors[i * 3 + 2] = 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setDrawRange(0, 0);

  const sprite = createSoftParticleTexture();
  const mat = new THREE.PointsMaterial({
    size: 0.16,
    map: sprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.NormalBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.name = '__kinetix_particles';
  points.frustumCulled = false;
  points.visible = false;
  points.userData.isHelperMesh = true;

  return {
    points,
    seeds,
    lastPreset: 'none',
    dispose: () => {
      geo.dispose();
      mat.dispose();
      sprite.dispose();
    },
  };
}

function wrap(val: number, min: number, max: number): number {
  const span = max - min;
  return ((((val - min) % span) + span) % span) + min;
}

/**
 * Updates particle positions deterministically for an exact timeline `time`
 * so viewport scrubbing, playback, and frame-by-frame video export match identically.
 */
export function updateStudioParticleSystem(
  handle: StudioParticleHandle,
  config: SceneEffectsConfig | undefined,
  time: number
): void {
  const preset: ParticlePresetId = config?.particlePreset ?? 'none';
  const intensity = Math.max(0.2, Math.min(2.0, config?.particleIntensity ?? 1.0));
  const geo = handle.points.geometry;
  const mat = handle.points.material as THREE.PointsMaterial;

  if (preset === 'none') {
    handle.points.visible = false;
    handle.lastPreset = 'none';
    return;
  }

  handle.points.visible = true;
  const activeCount = Math.min(MAX_PARTICLES, Math.max(30, Math.round(210 * intensity)));
  geo.setDrawRange(0, activeCount);

  if (handle.lastPreset !== preset) {
    const colAttr = geo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const s = handle.seeds[i];
      let c: THREE.Color;
      if (preset === 'confetti') {
        c = CONFETTI_COLORS[s.colorIdx % CONFETTI_COLORS.length];
      } else if (preset === 'sparks') {
        c = SPARK_COLORS[s.colorIdx % SPARK_COLORS.length];
      } else if (preset === 'rain') {
        c = new THREE.Color('#bae6fd');
      } else if (preset === 'snow') {
        c = new THREE.Color('#f8fafc');
      } else if (preset === 'bubbles') {
        c = s.colorIdx % 3 === 0 ? new THREE.Color('#e0f2fe') : new THREE.Color('#38bdf8');
      } else if (preset === 'smoke') {
        c = s.colorIdx % 2 === 0 ? new THREE.Color('#cbd5e1') : new THREE.Color('#94a3b8');
      } else {
        // dust
        c = s.colorIdx % 2 === 0 ? new THREE.Color('#fef3c7') : new THREE.Color('#fde68a');
      }
      colAttr.setXYZ(i, c.r, c.g, c.b);
    }
    colAttr.needsUpdate = true;

    if (preset === 'dust') {
      mat.size = 0.14;
      mat.opacity = 0.65;
      mat.blending = THREE.AdditiveBlending;
    } else if (preset === 'rain') {
      mat.size = 0.11;
      mat.opacity = 0.72;
      mat.blending = THREE.NormalBlending;
    } else if (preset === 'snow') {
      mat.size = 0.2;
      mat.opacity = 0.88;
      mat.blending = THREE.NormalBlending;
    } else if (preset === 'sparks') {
      mat.size = 0.22;
      mat.opacity = 0.95;
      mat.blending = THREE.AdditiveBlending;
    } else if (preset === 'bubbles') {
      mat.size = 0.24;
      mat.opacity = 0.78;
      mat.blending = THREE.AdditiveBlending;
    } else if (preset === 'smoke') {
      mat.size = 0.72;
      mat.opacity = 0.26;
      mat.blending = THREE.NormalBlending;
    } else {
      // confetti
      mat.size = 0.28;
      mat.opacity = 0.95;
      mat.blending = THREE.NormalBlending;
    }
    mat.needsUpdate = true;
    handle.lastPreset = preset;
  }

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < activeCount; i++) {
    const s = handle.seeds[i];
    let x = s.x;
    let y = s.y;
    let z = s.z;

    if (preset === 'dust') {
      x = wrap(s.x + Math.sin(time * 0.45 * s.speed + s.phase) * 0.85, -9, 9);
      y = wrap(s.y + time * 0.28 * s.speed, 0.2, 8.5);
      z = wrap(s.z + Math.cos(time * 0.38 * s.speed + s.phase) * 0.85, -9, 9);
    } else if (preset === 'rain') {
      x = wrap(s.x - time * 1.4 * s.speed, -9, 9);
      y = wrap(s.y - time * 9.5 * s.speed, 0, 11);
      z = s.z;
    } else if (preset === 'snow') {
      x = wrap(s.x + Math.sin(time * 1.15 * s.drift + s.phase) * 0.9 + time * 0.25, -9, 9);
      y = wrap(s.y - time * 1.45 * s.speed, 0, 10.5);
      z = wrap(s.z + Math.cos(time * 0.95 * s.drift + s.phase) * 0.9, -9, 9);
    } else if (preset === 'sparks') {
      const spread = 0.55;
      x = wrap(s.x * spread + Math.sin(time * 3.1 * s.drift + s.phase) * 0.55, -5.5, 5.5);
      y = wrap(s.y + time * 3.4 * s.speed, 0.05, 8.2);
      z = wrap(s.z * spread + Math.cos(time * 2.7 * s.drift + s.phase) * 0.55, -5.5, 5.5);
    } else if (preset === 'bubbles') {
      const spread = 0.65;
      x = wrap(s.x * spread + Math.sin(time * 2.1 * s.drift + s.phase) * 0.42, -6.5, 6.5);
      y = wrap(s.y + time * 1.65 * s.speed, 0.1, 9.0);
      z = wrap(s.z * spread + Math.cos(time * 1.8 * s.drift + s.phase) * 0.42, -6.5, 6.5);
    } else if (preset === 'smoke') {
      const spread = 0.72;
      x = wrap(s.x * spread + Math.sin(time * 0.55 * s.drift + s.phase) * 1.15 + time * 0.28, -8, 8);
      y = wrap(s.y + time * 0.95 * s.speed, 0.15, 9.2);
      z = wrap(s.z * spread + Math.cos(time * 0.48 * s.drift + s.phase) * 1.15, -8, 8);
    } else {
      // confetti
      x = wrap(s.x * 0.72 + Math.sin(time * 2.4 * s.drift + s.phase) * 0.85, -7, 7);
      y = wrap(s.y - time * 2.15 * s.speed, 0.1, 10.5);
      z = wrap(s.z * 0.72 + Math.cos(time * 2.0 * s.drift + s.phase) * 0.85, -7, 7);
    }

    posAttr.setXYZ(i, x, y, z);
  }
  posAttr.needsUpdate = true;
}

/**
 * Deterministic handheld / impact camera shake offset evaluated at `time`.
 */
export function computeCameraShakeOffset(
  time: number,
  amount: number,
  speed = 6
): Vec3Tuple {
  const amp = Math.max(0, Math.min(1, amount));
  if (amp <= 0.001) return [0, 0, 0];
  const spd = Math.max(1, Math.min(15, speed));
  const t = time * spd;
  const scale = amp * 0.24;
  const dx = (Math.sin(t * 1.73) * 0.6 + Math.sin(t * 4.19 + 1.1) * 0.4) * scale;
  const dy = (Math.cos(t * 2.11 + 0.5) * 0.6 + Math.sin(t * 5.07 + 2.3) * 0.4) * scale * 0.85;
  const dz = Math.sin(t * 1.31 + 2.7) * scale * 0.35;
  return [dx, dy, dz];
}

export interface StageContactShadowHandle {
  mesh: THREE.Mesh;
  dispose: () => void;
}

function createStageContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const g = ctx.createRadialGradient(half, half, size * 0.04, half, half, size * 0.48);
    g.addColorStop(0, 'rgba(2, 6, 23, 0.92)');
    g.addColorStop(0.28, 'rgba(2, 6, 23, 0.58)');
    g.addColorStop(0.62, 'rgba(2, 6, 23, 0.18)');
    g.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Software-WebGL-safe radial contact shadow plane placed slightly above ground (y = 0.015).
 */
export function createStageContactShadowPlane(): StageContactShadowHandle {
  const geo = new THREE.PlaneGeometry(16, 16);
  const tex = createStageContactShadowTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = '__kinetix_stage_contact_shadow';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.015;
  mesh.visible = false;
  mesh.userData.isHelperMesh = true;
  mesh.userData.isStage = true;

  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

export function updateStageContactShadowPlane(
  handle: StageContactShadowHandle,
  config: SceneEffectsConfig | undefined
): void {
  const enabled = Boolean(config?.contactShadow);
  handle.mesh.visible = enabled;
  if (!enabled) return;
  const opacity = Math.max(0.1, Math.min(0.85, config?.contactShadowOpacity ?? 0.42));
  const mat = handle.mesh.material as THREE.MeshBasicMaterial;
  mat.opacity = opacity;
}

/**
 * Draws the radial cinematic soft-focus / vignette overlay onto a 2D export canvas,
 * matching the live ViewportCanvas preview without using backdrop-filter.
 */
export function drawCinematicVignetteOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: SceneEffectsConfig | undefined
): void {
  if (!config?.dofEnabled) return;
  const strength = Math.max(0, Math.min(1, config.dofStrength ?? 0.45));
  if (strength <= 0.005) return;

  const cx = width * 0.5;
  const cy = height * 0.48;
  const rx = width * 0.5;
  const ry = height * 0.52;
  const maxR = Math.max(rx, ry);
  const clearStop = Math.max(0.15, Math.min(0.65, (52 - strength * 16) / 100));
  const midAlpha = strength * 0.24;
  const edgeAlpha = Math.min(0.92, strength * 0.78);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx / maxR, ry / maxR);
  const grad = ctx.createRadialGradient(0, 0, maxR * clearStop, 0, 0, maxR * 1.18);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0)');
  grad.addColorStop(0.55, `rgba(2, 6, 23, ${midAlpha.toFixed(3)})`);
  grad.addColorStop(1, `rgba(2, 6, 23, ${edgeAlpha.toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(-maxR * 1.3, -maxR * 1.3, maxR * 2.6, maxR * 2.6);
  ctx.restore();
}


