import * as THREE from 'three';

// ============================================================================
// Pure Mathematical & Procedural 3D Generation Engine (Zero DOM Dependencies)
// ============================================================================

export type ProceduralNoiseType = 'trig' | 'fbm' | 'ridged' | 'voronoi';

export interface ProceduralTerrainOptions {
  sizeX?: number;
  sizeZ?: number;
  segmentsX?: number;
  segmentsZ?: number;
  height?: number;
  frequency?: number;
  octaves?: number;
  seed?: number;
  noiseType?: 'fbm' | 'ridged' | 'voronoi';
  terraceSteps?: number;
  islandFalloff?: number;
  vertexColors?: boolean;
  colorLow?: string;
  colorMid?: string;
  colorHigh?: string;
}

export interface ProceduralGearOptions {
  teeth?: number;
  outerRadius?: number;
  innerRadius?: number;
  boreRadius?: number;
  thickness?: number;
  bevelSize?: number;
}

export interface ProceduralHelixOptions {
  radius?: number;
  height?: number;
  turns?: number;
  tubeRadius?: number;
  doubleHelix?: boolean;
  taperTop?: number;
  segments?: number;
  radialSegments?: number;
}

export interface ProceduralArchOptions {
  span?: number;
  height?: number;
  depth?: number;
  thickness?: number;
  segments?: number;
  pointed?: boolean;
}

export interface ProceduralCrystalOptions {
  radius?: number;
  height?: number;
  sides?: number;
  tipHeight?: number;
  seed?: number;
  clusters?: number;
}

export interface ProceduralSweepOptions {
  steps?: number;
  closed?: boolean;
  closedCaps?: boolean;
  twistDeg?: number;
  taperStart?: number;
  taperEnd?: number;
}

export interface ProceduralLSystemTreeOptions {
  seed?: number;
  height?: number;
  trunkRadius?: number;
  branches?: number;
  depth?: number;
  spreadDeg?: number;
  droop?: number;
  leafClusters?: number;
  barkColor?: string;
  leafColor?: string;
  leafMode?: 'icosahedron' | 'faceted';
}

// ----------------------------------------------------------------------------
// 1. Seeded PRNG & Deterministic Spatial Hashing
// ----------------------------------------------------------------------------

export function createSeededRng(seed = 1337): () => number {
  let a = (Math.floor(Number(seed) || 1337) >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2D(ix: number, iy: number, seed = 1337): number {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function hash3D(ix: number, iy: number, iz: number, seed = 1337): number {
  let h =
    Math.imul(ix | 0, 374761393) +
    Math.imul(iy | 0, 668265263) +
    Math.imul(iz | 0, 2147483647) +
    Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function quintic(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

const GRAD2: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const GRAD3: ReadonlyArray<readonly [number, number, number]> = [
  [1, 1, 0],
  [-1, 1, 0],
  [1, -1, 0],
  [-1, -1, 0],
  [1, 0, 1],
  [-1, 0, 1],
  [1, 0, -1],
  [-1, 0, -1],
  [0, 1, 1],
  [0, -1, 1],
  [0, 1, -1],
  [0, -1, -1],
];

// ----------------------------------------------------------------------------
// 2. Gradient Noise, FBM, Ridged Multifractal, Voronoi Cellular
// ----------------------------------------------------------------------------

/** Smooth 2D gradient noise in [-1, 1] */
export function noise2D(x: number, y: number, seed = 1337): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const dotCorner = (cx: number, cy: number, dx: number, dy: number) => {
    const idx = Math.floor(hash2D(cx, cy, seed) * GRAD2.length) % GRAD2.length;
    const g = GRAD2[idx];
    return g[0] * dx + g[1] * dy;
  };

  const n00 = dotCorner(xi, yi, xf, yf);
  const n10 = dotCorner(xi + 1, yi, xf - 1, yf);
  const n01 = dotCorner(xi, yi + 1, xf, yf - 1);
  const n11 = dotCorner(xi + 1, yi + 1, xf - 1, yf - 1);

  const u = quintic(xf);
  const v = quintic(yf);
  const nx0 = lerp(n00, n10, u);
  const nx1 = lerp(n01, n11, u);
  return Math.max(-1, Math.min(1, lerp(nx0, nx1, v) * 1.15));
}

/** Smooth 3D gradient noise in [-1, 1] */
export function noise3D(x: number, y: number, z: number, seed = 1337): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;

  const dotCorner = (cx: number, cy: number, cz: number, dx: number, dy: number, dz: number) => {
    const idx = Math.floor(hash3D(cx, cy, cz, seed) * GRAD3.length) % GRAD3.length;
    const g = GRAD3[idx];
    return g[0] * dx + g[1] * dy + g[2] * dz;
  };

  const u = quintic(xf);
  const v = quintic(yf);
  const w = quintic(zf);

  const c000 = dotCorner(xi, yi, zi, xf, yf, zf);
  const c100 = dotCorner(xi + 1, yi, zi, xf - 1, yf, zf);
  const c010 = dotCorner(xi, yi + 1, zi, xf, yf - 1, zf);
  const c110 = dotCorner(xi + 1, yi + 1, zi, xf - 1, yf - 1, zf);
  const c001 = dotCorner(xi, yi, zi + 1, xf, yf, zf - 1);
  const c101 = dotCorner(xi + 1, yi, zi + 1, xf - 1, yf, zf - 1);
  const c011 = dotCorner(xi, yi + 1, zi + 1, xf, yf - 1, zf - 1);
  const c111 = dotCorner(xi + 1, yi + 1, zi + 1, xf - 1, yf - 1, zf - 1);

  const x00 = lerp(c000, c100, u);
  const x10 = lerp(c010, c110, u);
  const x01 = lerp(c001, c101, u);
  const x11 = lerp(c011, c111, u);
  const y0 = lerp(x00, x10, v);
  const y1 = lerp(x01, x11, v);
  return Math.max(-1, Math.min(1, lerp(y0, y1, w)));
}

export function fbm2D(
  x: number,
  y: number,
  opts: { octaves?: number; lacunarity?: number; gain?: number; seed?: number } = {}
): number {
  const octaves = Math.max(1, Math.min(8, Math.round(opts.octaves ?? 4)));
  const lacunarity = opts.lacunarity ?? 2.04;
  const gain = opts.gain ?? 0.5;
  const seed = opts.seed ?? 1337;

  let amp = 0.5;
  let freq = 1.0;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2D(x * freq, y * freq, seed + i * 101);
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return norm > 0 ? sum / norm : 0;
}

export function fbm3D(
  x: number,
  y: number,
  z: number,
  opts: { octaves?: number; lacunarity?: number; gain?: number; seed?: number } = {}
): number {
  const octaves = Math.max(1, Math.min(8, Math.round(opts.octaves ?? 4)));
  const lacunarity = opts.lacunarity ?? 2.04;
  const gain = opts.gain ?? 0.5;
  const seed = opts.seed ?? 1337;

  let amp = 0.5;
  let freq = 1.0;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3D(x * freq, y * freq, z * freq, seed + i * 101);
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return norm > 0 ? sum / norm : 0;
}

/** Sharp alpine ridge noise normalized in [0, 1] */
export function ridgedFbm2D(
  x: number,
  y: number,
  opts: { octaves?: number; lacunarity?: number; gain?: number; seed?: number } = {}
): number {
  const octaves = Math.max(1, Math.min(8, Math.round(opts.octaves ?? 4)));
  const lacunarity = opts.lacunarity ?? 2.1;
  const gain = opts.gain ?? 0.52;
  const seed = opts.seed ?? 1337;

  let amp = 0.5;
  let freq = 1.0;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise2D(x * freq, y * freq, seed + i * 137));
    const ridge = n * n;
    sum += amp * ridge;
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return norm > 0 ? Math.max(0, Math.min(1, sum / norm)) : 0;
}

/** 3D ridged multifractal in [0, 1] */
export function ridgedFbm3D(
  x: number,
  y: number,
  z: number,
  opts: { octaves?: number; lacunarity?: number; gain?: number; seed?: number } = {}
): number {
  const octaves = Math.max(1, Math.min(8, Math.round(opts.octaves ?? 4)));
  const lacunarity = opts.lacunarity ?? 2.1;
  const gain = opts.gain ?? 0.52;
  const seed = opts.seed ?? 1337;

  let amp = 0.5;
  let freq = 1.0;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise3D(x * freq, y * freq, z * freq, seed + i * 137));
    sum += amp * (n * n);
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return norm > 0 ? Math.max(0, Math.min(1, sum / norm)) : 0;
}

/** 2D Voronoi cellular noise returning distance to closest (f1), second closest (f2), edge, and cellId */
export function voronoi2D(
  x: number,
  y: number,
  opts: { jitter?: number; seed?: number } = {}
): { f1: number; f2: number; edge: number; cellId: number } {
  const jitter = Math.max(0, Math.min(1, opts.jitter ?? 0.92));
  const seed = opts.seed ?? 1337;
  const xi = Math.floor(x);
  const yi = Math.floor(y);

  let f1 = Infinity;
  let f2 = Infinity;
  let cellId = 0;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = xi + dx;
      const cy = yi + dy;
      const jx = 0.5 + (hash2D(cx * 2, cy * 2, seed) - 0.5) * jitter;
      const jy = 0.5 + (hash2D(cx * 2 + 1, cy * 2 + 1, seed + 19) - 0.5) * jitter;
      const px = cx + jx - x;
      const py = cy + jy - y;
      const d = Math.hypot(px, py);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        cellId = hash2D(cx, cy, seed + 53);
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return { f1, f2, edge: Math.max(0, f2 - f1), cellId };
}

/** 3D Voronoi cellular noise returning f1, f2, edge, cellId */
export function voronoi3D(
  x: number,
  y: number,
  z: number,
  opts: { jitter?: number; seed?: number } = {}
): { f1: number; f2: number; edge: number; cellId: number } {
  const jitter = Math.max(0, Math.min(1, opts.jitter ?? 0.9));
  const seed = opts.seed ?? 1337;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);

  let f1 = Infinity;
  let f2 = Infinity;
  let cellId = 0;

  for (let dz = -1; dz <= 1; dz++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = xi + dx;
        const cy = yi + dy;
        const cz = zi + dz;
        const jx = 0.5 + (hash3D(cx * 3, cy * 3, cz * 3, seed) - 0.5) * jitter;
        const jy = 0.5 + (hash3D(cx * 3 + 1, cy * 3, cz * 3, seed + 17) - 0.5) * jitter;
        const jz = 0.5 + (hash3D(cx * 3, cy * 3 + 1, cz * 3, seed + 37) - 0.5) * jitter;
        const d = Math.hypot(cx + jx - x, cy + jy - y, cz + jz - z);
        if (d < f1) {
          f2 = f1;
          f1 = d;
          cellId = hash3D(cx, cy, cz, seed + 71);
        } else if (d < f2) {
          f2 = d;
        }
      }
    }
  }
  return { f1, f2, edge: Math.max(0, f2 - f1), cellId };
}

// ----------------------------------------------------------------------------
// 3. Shared BufferGeometry Sanitation & Merging Utilities
// ----------------------------------------------------------------------------

function ensureCleanUvAndNonIndexed(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (nonIndexed !== geo) geo.dispose();

  const pos = nonIndexed.attributes.position as THREE.BufferAttribute | undefined;
  if (pos) {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        pos.setXYZ(i, Number.isFinite(x) ? x : 0, Number.isFinite(y) ? y : 0, Number.isFinite(z) ? z : 0);
      }
    }
    pos.needsUpdate = true;

    if (!nonIndexed.attributes.uv) {
      nonIndexed.computeBoundingBox();
      const bb = nonIndexed.boundingBox!;
      const dx = Math.max(1e-4, bb.max.x - bb.min.x);
      const dz = Math.max(1e-4, bb.max.z - bb.min.z);
      const uvs = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uvs[i * 2] = (pos.getX(i) - bb.min.x) / dx;
        uvs[i * 2 + 1] = (pos.getZ(i) - bb.min.z) / dz;
      }
      nonIndexed.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
  }

  nonIndexed.computeVertexNormals();
  nonIndexed.computeBoundingBox();
  nonIndexed.computeBoundingSphere();
  return nonIndexed;
}

export function mergeColoredGeometries(
  parts: Array<{ geo: THREE.BufferGeometry; color?: THREE.Color }>
): THREE.BufferGeometry {
  const cleanParts = parts.map((p) => ({
    geo: ensureCleanUvAndNonIndexed(p.geo),
    color: p.color,
  }));

  let totalVerts = 0;
  for (const p of cleanParts) {
    totalVerts += p.geo.attributes.position?.count ?? 0;
  }

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);

  let vCur = 0;
  let uCur = 0;
  let cCur = 0;

  for (const { geo, color } of cleanParts) {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
    const col = geo.attributes.color as THREE.BufferAttribute | undefined;
    const fallbackColor = color ?? new THREE.Color('#ffffff');

    for (let i = 0; i < pos.count; i++) {
      positions[vCur++] = pos.getX(i);
      positions[vCur++] = pos.getY(i);
      positions[vCur++] = pos.getZ(i);

      if (uv) {
        uvs[uCur++] = uv.getX(i);
        uvs[uCur++] = uv.getY(i);
      } else {
        uvs[uCur++] = 0;
        uvs[uCur++] = 0;
      }

      if (col) {
        colors[cCur++] = col.getX(i);
        colors[cCur++] = col.getY(i);
        colors[cCur++] = col.getZ(i);
      } else {
        colors[cCur++] = fallbackColor.r;
        colors[cCur++] = fallbackColor.g;
        colors[cCur++] = fallbackColor.b;
      }
    }
    geo.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

// ----------------------------------------------------------------------------
// 4. Procedural Geometry Generators
// ----------------------------------------------------------------------------

/** Deterministic terrain height sampler (returns height in [0, height]) */
export function sampleTerrainHeight(
  x: number,
  z: number,
  opts: ProceduralTerrainOptions = {}
): number {
  const height = Math.max(0.05, Number(opts.height) || 2.4);
  const freq = Math.max(0.02, Number(opts.frequency) || 0.22);
  const octaves = Math.max(1, Math.min(7, Math.round(opts.octaves ?? 4)));
  const seed = Number(opts.seed) || 1337;
  const noiseType = opts.noiseType ?? 'fbm';
  const sizeX = Math.max(1, Number(opts.sizeX) || 16);
  const sizeZ = Math.max(1, Number(opts.sizeZ) || 16);

  let hNorm = 0;
  if (noiseType === 'ridged') {
    hNorm = ridgedFbm2D(x * freq, z * freq, { octaves, seed });
    hNorm = Math.pow(hNorm, 1.35);
  } else if (noiseType === 'voronoi') {
    const v = voronoi2D(x * freq * 1.4, z * freq * 1.4, { seed });
    hNorm = Math.max(0, Math.min(1, 1 - v.f1 * 0.95));
  } else {
    const n = fbm2D(x * freq, z * freq, { octaves, seed });
    hNorm = Math.max(0, Math.min(1, n * 0.5 + 0.5));
  }

  // Optional island radial falloff
  const falloff = Math.max(0, Math.min(1, Number(opts.islandFalloff) || 0));
  if (falloff > 0.001) {
    const rx = x / (sizeX * 0.5);
    const rz = z / (sizeZ * 0.5);
    const radial = Math.min(1, Math.hypot(rx, rz));
    const mask = Math.max(0, 1 - Math.pow(radial, 2.2));
    hNorm = lerp(hNorm, hNorm * mask, falloff);
  }

  // Optional stepped terracing
  const terraceSteps = Math.round(Number(opts.terraceSteps) || 0);
  if (terraceSteps >= 2) {
    const step = Math.floor(hNorm * terraceSteps) / terraceSteps;
    const rem = hNorm * terraceSteps - Math.floor(hNorm * terraceSteps);
    hNorm = step + Math.pow(rem, 3) / terraceSteps;
  }

  return hNorm * height;
}

export function buildProceduralTerrainGeometry(
  opts: ProceduralTerrainOptions = {}
): THREE.BufferGeometry {
  const sizeX = Math.max(1, Math.min(120, Number(opts.sizeX) || 16));
  const sizeZ = Math.max(1, Math.min(120, Number(opts.sizeZ) || 16));
  const segX = Math.max(4, Math.min(128, Math.round(opts.segmentsX ?? 48)));
  const segZ = Math.max(4, Math.min(128, Math.round(opts.segmentsZ ?? 48)));
  const height = Math.max(0.05, Number(opts.height) || 2.4);

  const plane = new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ);
  plane.rotateX(-Math.PI / 2);

  const pos = plane.attributes.position as THREE.BufferAttribute;
  const ys = new Float32Array(pos.count);
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sampleTerrainHeight(x, z, { ...opts, sizeX, sizeZ, height });
    ys[i] = y;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    pos.setY(i, y);
  }
  pos.needsUpdate = true;

  const spanY = Math.max(1e-4, maxY - minY);
  const useColors = opts.vertexColors !== false;
  if (useColors) {
    const cLow = new THREE.Color(opts.colorLow || '#2e5c3b');
    const cMid = new THREE.Color(opts.colorMid || '#6b7280');
    const cHigh = new THREE.Color(opts.colorHigh || '#f1f5f9');
    const colors = new Float32Array(pos.count * 3);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = (ys[i] - minY) / spanY;
      if (t < 0.55) {
        tmp.copy(cLow).lerp(cMid, t / 0.55);
      } else {
        tmp.copy(cMid).lerp(cHigh, (t - 0.55) / 0.45);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    plane.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  return ensureCleanUvAndNonIndexed(plane);
}

export function buildProceduralGearGeometry(
  opts: ProceduralGearOptions = {}
): THREE.BufferGeometry {
  const teeth = Math.max(6, Math.min(48, Math.round(opts.teeth ?? 16)));
  const outerR = Math.max(0.25, Math.min(8, Number(opts.outerRadius) || 1.0));
  const innerR = Math.max(
    outerR * 0.4,
    Math.min(outerR * 0.94, Number(opts.innerRadius) || outerR * 0.78)
  );
  const boreR = Math.max(0, Math.min(innerR * 0.72, Number(opts.boreRadius) ?? outerR * 0.24));
  const thickness = Math.max(0.04, Math.min(3, Number(opts.thickness) || 0.26));
  const bevelSize = Math.max(0, Math.min(0.06, Number(opts.bevelSize) ?? 0.015));

  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.16;
    const a2 = a0 + step * 0.3;
    const a3 = a0 + step * 0.52;
    const a4 = a0 + step * 0.66;

    const p0x = Math.cos(a0) * innerR;
    const p0y = Math.sin(a0) * innerR;
    if (i === 0) shape.moveTo(p0x, p0y);
    else shape.lineTo(p0x, p0y);

    shape.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    shape.lineTo(Math.cos(a4) * innerR, Math.sin(a4) * innerR);
  }
  shape.closePath();

  if (boreR > 0.02) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, boreR, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevelSize > 0.002,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -thickness * 0.5);
  return ensureCleanUvAndNonIndexed(geo);
}

export function buildProceduralHelixGeometry(
  opts: ProceduralHelixOptions = {}
): THREE.BufferGeometry {
  const radius = Math.max(0.15, Math.min(6, Number(opts.radius) || 0.75));
  const height = Math.max(0.4, Math.min(18, Number(opts.height) || 2.8));
  const turns = Math.max(0.5, Math.min(12, Number(opts.turns) || 3));
  const tubeRadius = Math.max(0.02, Math.min(0.6, Number(opts.tubeRadius) || 0.11));
  const doubleHelix = Boolean(opts.doubleHelix);
  const taperTop = Math.max(0.15, Math.min(2, Number(opts.taperTop) || 1));
  const segments = Math.max(24, Math.min(240, Math.round(opts.segments ?? Math.round(turns * 36))));
  const radialSegments = Math.max(6, Math.min(24, Math.round(opts.radialSegments ?? 10)));

  const buildStrand = (phaseOffset: number): THREE.BufferGeometry => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = t * turns * Math.PI * 2 + phaseOffset;
      const r = radius * lerp(1, taperTop, t);
      pts.push(new THREE.Vector3(Math.cos(angle) * r, t * height, Math.sin(angle) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, segments, tubeRadius, radialSegments, false);
  };

  if (!doubleHelix) {
    return ensureCleanUvAndNonIndexed(buildStrand(0));
  }

  const g1 = buildStrand(0);
  const g2 = buildStrand(Math.PI);
  return mergeColoredGeometries([{ geo: g1 }, { geo: g2 }]);
}

export function buildProceduralArchGeometry(
  opts: ProceduralArchOptions = {}
): THREE.BufferGeometry {
  const span = Math.max(0.6, Math.min(16, Number(opts.span) || 2.4));
  const height = Math.max(0.6, Math.min(16, Number(opts.height) || 2.4));
  const depth = Math.max(0.1, Math.min(8, Number(opts.depth) || 0.65));
  const thickness = Math.max(0.08, Math.min(span * 0.4, Number(opts.thickness) || 0.36));
  const segs = Math.max(8, Math.min(48, Math.round(opts.segments ?? 20)));

  const halfOuter = span * 0.5;
  const halfInner = Math.max(0.1, halfOuter - thickness);
  const legH = Math.max(0.1, height - halfOuter);
  const pointedBoost = opts.pointed ? thickness * 0.45 : 0;

  const shape = new THREE.Shape();
  shape.moveTo(-halfOuter, 0);
  shape.lineTo(-halfInner, 0);
  shape.lineTo(-halfInner, legH);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const angle = Math.PI * (1 - t);
    const x = Math.cos(angle) * halfInner;
    const y = legH + Math.sin(angle) * halfInner + pointedBoost * Math.sin(t * Math.PI);
    shape.lineTo(x, y);
  }

  shape.lineTo(halfInner, 0);
  shape.lineTo(halfOuter, 0);
  shape.lineTo(halfOuter, legH);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const angle = t * Math.PI;
    const x = Math.cos(angle) * halfOuter;
    const y = legH + Math.sin(angle) * halfOuter + pointedBoost * Math.sin(t * Math.PI);
    shape.lineTo(x, y);
  }

  shape.lineTo(-halfOuter, legH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth * 0.5);
  return ensureCleanUvAndNonIndexed(geo);
}

export function buildProceduralCrystalGeometry(
  opts: ProceduralCrystalOptions = {}
): THREE.BufferGeometry {
  const radius = Math.max(0.12, Math.min(4, Number(opts.radius) || 0.42));
  const height = Math.max(0.3, Math.min(10, Number(opts.height) || 1.9));
  const sides = Math.max(5, Math.min(12, Math.round(opts.sides ?? 6)));
  const tipHeight = Math.max(0.1, Math.min(height * 0.55, Number(opts.tipHeight) || height * 0.34));
  const seed = Number(opts.seed) || 1337;
  const clusters = Math.max(1, Math.min(7, Math.round(opts.clusters ?? 1)));
  const rng = createSeededRng(seed);

  const buildSingleShard = (
    r: number,
    h: number,
    tipH: number,
    localSeed: number
  ): THREE.BufferGeometry => {
    const shardRng = createSeededRng(localSeed);
    const bodyH = Math.max(0.1, h - tipH);
    const ringBottom: Array<[number, number, number]> = [];
    const ringMid: Array<[number, number, number]> = [];

    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + (shardRng() - 0.5) * 0.16;
      const rb = r * (0.85 + shardRng() * 0.3);
      const rm = r * (0.76 + shardRng() * 0.28);
      const ym = bodyH * (0.9 + shardRng() * 0.18);
      ringBottom.push([Math.cos(a) * rb, 0, Math.sin(a) * rb]);
      ringMid.push([Math.cos(a) * rm, ym, Math.sin(a) * rm]);
    }
    const apex: [number, number, number] = [
      (shardRng() - 0.5) * r * 0.22,
      h,
      (shardRng() - 0.5) * r * 0.22,
    ];
    const bottomCenter: [number, number, number] = [0, 0, 0];

    const positions: number[] = [];
    const pushTri = (
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number]
    ) => {
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    };

    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      // Side quad (CCW outward)
      pushTri(ringBottom[i], ringMid[i], ringMid[next]);
      pushTri(ringBottom[i], ringMid[next], ringBottom[next]);
      // Pyramid tip
      pushTri(ringMid[i], apex, ringMid[next]);
      // Base cap (downward normal)
      pushTri(bottomCenter, ringBottom[i], ringBottom[next]);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return ensureCleanUvAndNonIndexed(g);
  };

  if (clusters === 1) {
    return buildSingleShard(radius, height, tipHeight, seed);
  }

  const parts: Array<{ geo: THREE.BufferGeometry }> = [];
  parts.push({ geo: buildSingleShard(radius, height, tipHeight, seed) });
  for (let i = 1; i < clusters; i++) {
    const scaleH = 0.45 + rng() * 0.45;
    const scaleR = 0.5 + rng() * 0.35;
    const sub = buildSingleShard(radius * scaleR, height * scaleH, tipHeight * scaleH, seed + i * 97);
    const angle = (i / (clusters - 1)) * Math.PI * 2 + rng() * 0.4;
    const tilt = 0.22 + rng() * 0.38;
    sub.rotateZ(Math.cos(angle) * tilt);
    sub.rotateX(Math.sin(angle) * tilt);
    sub.translate(Math.cos(angle) * radius * 0.72, 0, Math.sin(angle) * radius * 0.72);
    parts.push({ geo: sub });
  }
  return mergeColoredGeometries(parts);
}

/** Sweeps any closed 2D profile along a 3D CatmullRom spline using twist-free parallel transport */
export function buildProceduralSweepGeometry(
  profile2D: Array<[number, number] | { x: number; y: number }>,
  path3D: Array<[number, number, number] | { x: number; y: number; z: number }>,
  opts: ProceduralSweepOptions = {}
): THREE.BufferGeometry {
  const cleanProf = profile2D
    .map((p): [number, number] => (Array.isArray(p) ? [Number(p[0]) || 0, Number(p[1]) || 0] : [Number(p.x) || 0, Number(p.y) || 0]))
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  const fallbackProf: Array<[number, number]> =
    cleanProf.length >= 3
      ? cleanProf
      : [
          [-0.15, -0.15],
          [0.15, -0.15],
          [0.15, 0.15],
          [-0.15, 0.15],
        ];

  const cleanPath = path3D
    .map((p) =>
      Array.isArray(p)
        ? new THREE.Vector3(Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0)
        : new THREE.Vector3(Number(p.x) || 0, Number(p.y) || 0, Number(p.z) || 0)
    )
    .filter((v) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z));

  if (cleanPath.length < 2) {
    cleanPath.push(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 2, 0));
  }

  const closed = Boolean(opts.closed);
  const closedCaps = opts.closedCaps !== false && !closed;
  const steps = Math.max(8, Math.min(180, Math.round(opts.steps ?? cleanPath.length * 10)));
  const twistRad = THREE.MathUtils.degToRad(Number(opts.twistDeg) || 0);
  const taperStart = Math.max(0.05, Math.min(4, Number(opts.taperStart ?? 1)));
  const taperEnd = Math.max(0.05, Math.min(4, Number(opts.taperEnd ?? 1)));

  const curve = new THREE.CatmullRomCurve3(cleanPath, closed);
  const profLen = fallbackProf.length;

  // Compute parallel-transport frames along the curve
  const framesPoints: THREE.Vector3[] = [];
  const tangents: THREE.Vector3[] = [];
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    framesPoints.push(curve.getPointAt(t));
    tangents.push(curve.getTangentAt(t).normalize());
  }

  const t0 = tangents[0];
  const ref = Math.abs(t0.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const n0 = new THREE.Vector3().crossVectors(ref, t0).normalize();
  const b0 = new THREE.Vector3().crossVectors(t0, n0).normalize();
  normals.push(n0);
  binormals.push(b0);

  const qRot = new THREE.Quaternion();
  for (let i = 1; i <= steps; i++) {
    const prevT = tangents[i - 1];
    const curT = tangents[i];
    qRot.setFromUnitVectors(prevT, curT);
    const nextN = normals[i - 1].clone().applyQuaternion(qRot).normalize();
    const nextB = new THREE.Vector3().crossVectors(curT, nextN).normalize();
    normals.push(nextN);
    binormals.push(nextB);
  }

  const rings: THREE.Vector3[][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const center = framesPoints[i];
    const n = normals[i];
    const b = binormals[i];
    const twist = twistRad * t;
    const cosTw = Math.cos(twist);
    const sinTw = Math.sin(twist);
    const scale = lerp(taperStart, taperEnd, t);

    const ring: THREE.Vector3[] = [];
    for (let j = 0; j < profLen; j++) {
      const px = fallbackProf[j][0] * scale;
      const py = fallbackProf[j][1] * scale;
      const rx = px * cosTw - py * sinTw;
      const ry = px * sinTw + py * cosTw;
      const v = center.clone().addScaledVector(n, rx).addScaledVector(b, ry);
      ring.push(v);
    }
    rings.push(ring);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const pushVert = (v: THREE.Vector3, u: number, vCoord: number) => {
    positions.push(v.x, v.y, v.z);
    uvs.push(u, vCoord);
  };

  for (let i = 0; i < steps; i++) {
    const v0 = i / steps;
    const v1 = (i + 1) / steps;
    for (let j = 0; j < profLen; j++) {
      const nextJ = (j + 1) % profLen;
      const u0 = j / profLen;
      const u1 = (j + 1) / profLen;

      const a = rings[i][j];
      const b = rings[i][nextJ];
      const c = rings[i + 1][nextJ];
      const d = rings[i + 1][j];

      pushVert(a, u0, v0);
      pushVert(b, u1, v0);
      pushVert(c, u1, v1);

      pushVert(a, u0, v0);
      pushVert(c, u1, v1);
      pushVert(d, u0, v1);
    }
  }

  if (closedCaps) {
    const startC = framesPoints[0];
    const endC = framesPoints[steps];
    for (let j = 0; j < profLen; j++) {
      const nextJ = (j + 1) % profLen;
      pushVert(startC, 0.5, 0.5);
      pushVert(rings[0][nextJ], j / profLen, 0);
      pushVert(rings[0][j], (j + 1) / profLen, 0);

      pushVert(endC, 0.5, 0.5);
      pushVert(rings[steps][j], j / profLen, 1);
      pushVert(rings[steps][nextJ], (j + 1) / profLen, 1);
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return ensureCleanUvAndNonIndexed(out);
}

/** Recursive stochastic L-System 3D tree with tapered bark limbs and clustered foliage */
export function buildProceduralLSystemTreeGeometry(
  opts: ProceduralLSystemTreeOptions = {}
): THREE.BufferGeometry {
  const seed = Number(opts.seed) || 1337;
  const rng = createSeededRng(seed);
  const height = Math.max(1.2, Math.min(18, Number(opts.height) || 4.2));
  const trunkRadius = Math.max(0.04, Math.min(1.2, Number(opts.trunkRadius) || height * 0.065));
  const branches = Math.max(2, Math.min(5, Math.round(opts.branches ?? 3)));
  const maxDepth = Math.max(1, Math.min(4, Math.round(opts.depth ?? 3)));
  const spreadRad = THREE.MathUtils.degToRad(Math.max(15, Math.min(75, Number(opts.spreadDeg) ?? 38)));
  const droop = Number(opts.droop) || 0.06;
  const leafClusters = Math.max(1, Math.min(4, Math.round(opts.leafClusters ?? 2)));
  const barkCol = new THREE.Color(opts.barkColor || '#5c4028');
  const leafBaseCol = new THREE.Color(opts.leafColor || '#3b7a3e');
  const leafDetail = opts.leafMode === 'faceted' ? 0 : 1;

  const parts: Array<{ geo: THREE.BufferGeometry; color: THREE.Color }> = [];
  const leafTips: Array<{ pos: THREE.Vector3; radius: number }> = [];

  const up = new THREE.Vector3(0, 1, 0);

  const growBranch = (
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    len: number,
    radBottom: number,
    depth: number
  ) => {
    const dirNorm = dir.clone().normalize();
    const radTop = Math.max(radBottom * (depth === 0 ? 0.68 : 0.62), 0.015);
    const tip = origin.clone().addScaledVector(dirNorm, len);

    const radialSegs = depth === 0 ? 10 : depth === 1 ? 8 : 6;
    const segGeo = new THREE.CylinderGeometry(radTop, radBottom, len, radialSegs, 1);
    segGeo.translate(0, len * 0.5, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(up, dirNorm);
    const mat = new THREE.Matrix4().compose(origin, q, new THREE.Vector3(1, 1, 1));
    segGeo.applyMatrix4(mat);

    const branchShade = barkCol.clone().multiplyScalar(0.9 + depth * 0.07);
    parts.push({ geo: segGeo, color: branchShade });

    if (depth >= maxDepth) {
      leafTips.push({ pos: tip, radius: height * (0.14 + rng() * 0.08) });
      return;
    }

    // Build orthonormal basis around branch direction
    const ref = Math.abs(dirNorm.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3().crossVectors(ref, dirNorm).normalize();
    const bitangent = new THREE.Vector3().crossVectors(dirNorm, tangent).normalize();

    const baseAz = rng() * Math.PI * 2;
    const childCount = depth === 0 ? branches : Math.max(2, branches - (rng() > 0.65 ? 1 : 0));
    for (let i = 0; i < childCount; i++) {
      const az = baseAz + (i / childCount) * Math.PI * 2 + (rng() - 0.5) * 0.55;
      const pitch = spreadRad * (0.72 + rng() * 0.45);
      const radialDir = tangent
        .clone()
        .multiplyScalar(Math.cos(az))
        .addScaledVector(bitangent, Math.sin(az));
      const childDir = dirNorm
        .clone()
        .multiplyScalar(Math.cos(pitch))
        .addScaledVector(radialDir, Math.sin(pitch))
        .add(new THREE.Vector3(0, -droop * depth, 0))
        .normalize();

      const startT = depth === 0 ? 0.68 + rng() * 0.32 : 0.78 + rng() * 0.22;
      const childOrigin = origin.clone().addScaledVector(dirNorm, len * startT);
      const childLen = len * (0.62 + rng() * 0.14);
      growBranch(childOrigin, childDir, childLen, radTop * (0.78 + rng() * 0.15), depth + 1);
    }
  };

  growBranch(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3((rng() - 0.5) * 0.08, 1, (rng() - 0.5) * 0.08),
    height * 0.46,
    trunkRadius,
    0
  );

  for (const tip of leafTips) {
    for (let c = 0; c < leafClusters; c++) {
      const r = tip.radius * (0.72 + rng() * 0.55);
      const canopy = new THREE.IcosahedronGeometry(r, leafDetail);
      const cPos = canopy.attributes.position as THREE.BufferAttribute;
      for (let vi = 0; vi < cPos.count; vi++) {
        const vx = cPos.getX(vi);
        const vy = cPos.getY(vi);
        const vz = cPos.getZ(vi);
        const warp = 1 + noise3D(vx * 2.1, vy * 2.1, vz * 2.1, seed + c * 31) * 0.22;
        cPos.setXYZ(vi, vx * warp, vy * (0.78 + rng() * 0.08) * warp, vz * warp);
      }
      const offX = c === 0 ? 0 : (rng() - 0.5) * tip.radius * 1.1;
      const offY = c === 0 ? 0 : (rng() - 0.35) * tip.radius * 0.65;
      const offZ = c === 0 ? 0 : (rng() - 0.5) * tip.radius * 1.1;
      canopy.translate(tip.pos.x + offX, tip.pos.y + offY, tip.pos.z + offZ);
      const hueShift = (rng() - 0.5) * 0.06;
      const shade = leafBaseCol.clone().offsetHSL(hueShift, 0.04, (rng() - 0.35) * 0.08);
      parts.push({ geo: canopy, color: shade });
    }
  }

  return mergeColoredGeometries(parts);
}

// ----------------------------------------------------------------------------
// 5. Procedural Geometry Deformers & Color Gradients
// ----------------------------------------------------------------------------

export function applyAdvancedNoiseDisplacement(
  geo: THREE.BufferGeometry,
  opts: { type?: ProceduralNoiseType; amp: number; freq: number; seed?: number }
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos || Math.abs(opts.amp) < 1e-5) return;
  geo.computeVertexNormals();
  const norm = geo.attributes.normal as THREE.BufferAttribute | undefined;

  const type = opts.type ?? 'fbm';
  const amp = opts.amp;
  const freq = Math.max(0.05, opts.freq || 2.2);
  const seed = opts.seed ?? 1337;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    let sample = 0;
    if (type === 'trig') {
      sample =
        Math.sin(x * freq + 0.7) * Math.cos(y * freq - 0.4) * Math.sin(z * freq + 1.1) +
        0.5 * Math.sin((x + y + z) * freq * 1.7);
      sample *= 0.67;
    } else if (type === 'ridged') {
      sample = ridgedFbm3D(x * freq * 0.55, y * freq * 0.55, z * freq * 0.55, { octaves: 4, seed }) * 2 - 1;
    } else if (type === 'voronoi') {
      const v = voronoi3D(x * freq * 0.7, y * freq * 0.7, z * freq * 0.7, { seed });
      sample = 1 - Math.min(1.5, v.f1) * 1.3;
    } else {
      sample = fbm3D(x * freq * 0.55, y * freq * 0.55, z * freq * 0.55, { octaves: 4, seed });
    }

    const offset = sample * amp;
    if (norm) {
      const nx = norm.getX(i);
      const ny = norm.getY(i);
      const nz = norm.getZ(i);
      pos.setXYZ(i, x + nx * offset, y + ny * offset, z + nz * offset);
    } else {
      pos.setY(i, y + offset);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

export function applyWaveDeform(
  geo: THREE.BufferGeometry,
  opts: { amp?: number; freq?: number; axis?: 'x' | 'z' | 'radial'; phase?: number }
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos) return;
  const amp = opts.amp ?? 0.25;
  if (Math.abs(amp) < 1e-5) return;
  const freq = opts.freq ?? 2.4;
  const axis = opts.axis ?? 'x';
  const phase = opts.phase ?? 0;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let dy = 0;
    if (axis === 'radial') {
      const r = Math.hypot(x, z);
      dy = Math.sin(r * freq + phase) * amp;
    } else if (axis === 'z') {
      dy = Math.sin(z * freq + phase) * amp;
    } else {
      dy = Math.sin(x * freq + phase) * amp;
    }
    pos.setY(i, y + dy);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

export function applySpherifyDeform(geo: THREE.BufferGeometry, amount = 0.5): void {
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos || Math.abs(amount) < 1e-4) return;
  const amt = Math.max(-0.5, Math.min(1, amount));
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const center = new THREE.Vector3();
  bb.getCenter(center);
  const size = new THREE.Vector3();
  bb.getSize(size);
  const targetRadius = Math.max(0.05, (size.x + size.y + size.z) / 6);

  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).sub(center);
    const len = v.length();
    if (len > 1e-5) {
      const sphereV = v.clone().multiplyScalar(targetRadius / len);
      v.lerp(sphereV, amt).add(center);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

export function applyBendAxisDeform(
  geo: THREE.BufferGeometry,
  angleRad: number,
  axis: 'x' | 'z' = 'z'
): void {
  if (Math.abs(angleRad) < 1e-4) return;
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos) return;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const h = Math.max(1e-4, bb.max.y - bb.min.y);
  const minY = bb.min.y;
  const radius = h / angleRad;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (y - minY) / h;
    const theta = t * angleRad;
    if (axis === 'x') {
      const r = radius - z;
      const nz = radius - Math.cos(theta) * r;
      const ny = minY + Math.sin(theta) * r;
      pos.setXYZ(i, x, ny, nz);
    } else {
      const r = radius - x;
      const nx = radius - Math.cos(theta) * r;
      const ny = minY + Math.sin(theta) * r;
      pos.setXYZ(i, nx, ny, z);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

export function applyVertexHeightGradient(
  geo: THREE.BufferGeometry,
  lowHex = '#1e3a8a',
  highHex = '#38bdf8'
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos) return;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const minY = bb.min.y;
  const span = Math.max(1e-4, bb.max.y - minY);

  const cLow = new THREE.Color(lowHex);
  const cHigh = new THREE.Color(highHex);
  const tmp = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, (pos.getY(i) - minY) / span));
    tmp.copy(cLow).lerp(cHigh, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
