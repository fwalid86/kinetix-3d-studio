import * as THREE from 'three';
import { GeometryNodeBaseShape, GeometryNodesGraphConfig } from '../types/studio';
import {
  bendGeometry,
  centerAndGroundGeometry,
  createManualStarterGeometry,
  displaceNoiseGeometry,
  smoothGeometry,
  solidifyGeometry,
  subdivideGeometry,
  taperGeometry,
  twistGeometry,
} from './modelerGeometry';
import {
  applyAdvancedNoiseDisplacement,
  applyBendAxisDeform,
  applySpherifyDeform,
  applyVertexHeightGradient,
  applyWaveDeform,
  buildProceduralArchGeometry,
  buildProceduralCrystalGeometry,
  buildProceduralGearGeometry,
  buildProceduralHelixGeometry,
  buildProceduralTerrainGeometry,
  createSeededRng,
} from './procedural3d';
import { ensureUvAttribute } from './uvEditorEngine';

export interface GeometryNodesPreset {
  id: string;
  name: string;
  description: string;
  config: GeometryNodesGraphConfig;
}

export const GEOMETRY_NODES_PRESETS: GeometryNodesPreset[] = [
  {
    id: 'twisted_pillar',
    name: 'Pilar Puntir Arsitektur',
    description: 'Kubus subdivisi + Twist 140° + Taper meruncing',
    config: {
      baseShape: 'cube',
      shapeDetail: 1,
      subdivideEnabled: true,
      subdivideLevel: 2,
      noiseEnabled: false,
      noiseType: 'trig',
      noiseSeed: 1337,
      noiseAmp: 0.08,
      noiseFreq: 2.5,
      twistEnabled: true,
      twistAngle: 140,
      taperEnabled: true,
      taperAmount: 0.4,
      bendEnabled: false,
      bendAngle: 0,
      bendAxis: 'z',
      waveEnabled: false,
      waveAmp: 0.14,
      waveFreq: 2.6,
      waveAxis: 'x',
      spherifyEnabled: false,
      spherifyAmount: 0.4,
      radialArrayEnabled: false,
      arrayMode: 'radial',
      radialCount: 6,
      radialRadius: 1.4,
      solidifyEnabled: false,
      solidifyThickness: 0.08,
      smoothEnabled: false,
      smoothIterations: 1,
    },
  },
  {
    id: 'radial_crystal_crown',
    name: 'Mahkota Kristal Radial',
    description: 'Kerucut runcing digandakan melingkar 8× + Noise organik',
    config: {
      baseShape: 'cone',
      shapeDetail: 1,
      subdivideEnabled: true,
      subdivideLevel: 1,
      noiseEnabled: true,
      noiseType: 'trig',
      noiseSeed: 1337,
      noiseAmp: 0.1,
      noiseFreq: 3.1,
      twistEnabled: false,
      twistAngle: 0,
      taperEnabled: true,
      taperAmount: 0.25,
      bendEnabled: true,
      bendAngle: 35,
      bendAxis: 'z',
      waveEnabled: false,
      waveAmp: 0.14,
      waveFreq: 2.6,
      waveAxis: 'x',
      spherifyEnabled: false,
      spherifyAmount: 0.4,
      radialArrayEnabled: true,
      arrayMode: 'radial',
      radialCount: 8,
      radialRadius: 1.5,
      solidifyEnabled: false,
      solidifyThickness: 0.08,
      smoothEnabled: false,
      smoothIterations: 1,
    },
  },
  {
    id: 'organic_asteroid',
    name: 'Batu / Asteroid Prosedural',
    description: 'Icosahedron + FBM/Ridged Noise + Smooth permukaan',
    config: {
      baseShape: 'sphere',
      shapeDetail: 1,
      subdivideEnabled: true,
      subdivideLevel: 1,
      noiseEnabled: true,
      noiseType: 'fbm',
      noiseSeed: 404,
      noiseAmp: 0.24,
      noiseFreq: 2.8,
      twistEnabled: false,
      twistAngle: 0,
      taperEnabled: false,
      taperAmount: 0,
      bendEnabled: false,
      bendAngle: 0,
      bendAxis: 'z',
      waveEnabled: false,
      waveAmp: 0.14,
      waveFreq: 2.6,
      waveAxis: 'x',
      spherifyEnabled: false,
      spherifyAmount: 0.35,
      radialArrayEnabled: false,
      arrayMode: 'radial',
      radialCount: 6,
      radialRadius: 1.4,
      solidifyEnabled: false,
      solidifyThickness: 0.08,
      smoothEnabled: true,
      smoothIterations: 2,
    },
  },
  {
    id: 'wave_ribbon_shell',
    name: 'Cangkang Gelombang Melengkung',
    description: 'Plane + Wave Ripple + Solidify tebal + Bend',
    config: {
      baseShape: 'plane',
      shapeDetail: 1.25,
      subdivideEnabled: true,
      subdivideLevel: 2,
      noiseEnabled: true,
      noiseType: 'trig',
      noiseSeed: 1337,
      noiseAmp: 0.14,
      noiseFreq: 2.4,
      twistEnabled: false,
      twistAngle: 0,
      taperEnabled: false,
      taperAmount: 0,
      bendEnabled: true,
      bendAngle: 65,
      bendAxis: 'z',
      waveEnabled: true,
      waveAmp: 0.16,
      waveFreq: 3.4,
      waveAxis: 'radial',
      spherifyEnabled: false,
      spherifyAmount: 0.4,
      radialArrayEnabled: false,
      arrayMode: 'radial',
      radialCount: 6,
      radialRadius: 1.4,
      solidifyEnabled: true,
      solidifyThickness: 0.12,
      smoothEnabled: true,
      smoothIterations: 1,
    },
  },
  {
    id: 'procedural_terrain',
    name: 'Medan Pegunungan Prosedural',
    description: 'Terrain Ridged FBM + gradien ketinggian puncak salju',
    config: {
      baseShape: 'terrain',
      shapeDetail: 1.35,
      subdivideEnabled: false,
      subdivideLevel: 1,
      noiseEnabled: true,
      noiseType: 'ridged',
      noiseSeed: 777,
      noiseAmp: 0.28,
      noiseFreq: 1.4,
      twistEnabled: false,
      twistAngle: 0,
      taperEnabled: false,
      taperAmount: 0,
      bendEnabled: false,
      bendAngle: 0,
      bendAxis: 'z',
      waveEnabled: false,
      waveAmp: 0.12,
      waveFreq: 2.2,
      waveAxis: 'x',
      spherifyEnabled: false,
      spherifyAmount: 0.3,
      radialArrayEnabled: false,
      arrayMode: 'radial',
      radialCount: 6,
      radialRadius: 1.4,
      solidifyEnabled: false,
      solidifyThickness: 0.08,
      smoothEnabled: false,
      smoothIterations: 1,
      vertexGradientEnabled: true,
      gradientColorLow: '#2b5839',
      gradientColorHigh: '#e2e8f0',
    },
  },
  {
    id: 'precision_gear',
    name: 'Roda Gigi Mekanis (Gear)',
    description: 'Profil gigi presisi prosedural siap untuk mesin/jam',
    config: {
      baseShape: 'gear',
      shapeDetail: 1.15,
      subdivideEnabled: false,
      subdivideLevel: 1,
      noiseEnabled: false,
      noiseType: 'trig',
      noiseSeed: 1337,
      noiseAmp: 0.05,
      noiseFreq: 2.2,
      twistEnabled: false,
      twistAngle: 0,
      taperEnabled: false,
      taperAmount: 0,
      bendEnabled: false,
      bendAngle: 0,
      bendAxis: 'z',
      waveEnabled: false,
      waveAmp: 0.1,
      waveFreq: 2.2,
      waveAxis: 'x',
      spherifyEnabled: false,
      spherifyAmount: 0.25,
      radialArrayEnabled: false,
      arrayMode: 'radial',
      radialCount: 6,
      radialRadius: 1.4,
      solidifyEnabled: false,
      solidifyThickness: 0.08,
      smoothEnabled: false,
      smoothIterations: 1,
    },
  },
  {
    id: 'phyllotaxis_tower',
    name: 'Pola Fibonacci Phyllotaxis',
    description: 'Susunan golden-angle 137.5° organik menyerupai bunga/menara',
    config: {
      baseShape: 'crystal',
      shapeDetail: 0.9,
      subdivideEnabled: false,
      subdivideLevel: 1,
      noiseEnabled: false,
      noiseType: 'voronoi',
      noiseSeed: 99,
      noiseAmp: 0.08,
      noiseFreq: 2.5,
      twistEnabled: false,
      twistAngle: 0,
      taperEnabled: true,
      taperAmount: 0.35,
      bendEnabled: false,
      bendAngle: 0,
      bendAxis: 'z',
      waveEnabled: false,
      waveAmp: 0.12,
      waveFreq: 2.2,
      waveAxis: 'radial',
      spherifyEnabled: false,
      spherifyAmount: 0.3,
      radialArrayEnabled: true,
      arrayMode: 'phyllotaxis',
      radialCount: 20,
      radialRadius: 2.4,
      arraySpacing: 0.42,
      arrayHeightStep: 0.06,
      arrayJitter: 0.02,
      arraySeed: 99,
      solidifyEnabled: false,
      solidifyThickness: 0.08,
      smoothEnabled: false,
      smoothIterations: 1,
      vertexGradientEnabled: true,
      gradientColorLow: '#7c3aed',
      gradientColorHigh: '#f59e0b',
    },
  },
  {
    id: 'voronoi_crystal',
    name: 'Kristal Voronoi Bercahaya',
    description: 'Icosahedron + Voronoi Noise seluler + gradien energi',
    config: {
      baseShape: 'icosahedron',
      shapeDetail: 1.5,
      subdivideEnabled: false,
      subdivideLevel: 1,
      noiseEnabled: true,
      noiseType: 'voronoi',
      noiseSeed: 512,
      noiseAmp: 0.24,
      noiseFreq: 3.4,
      twistEnabled: true,
      twistAngle: 45,
      taperEnabled: false,
      taperAmount: 0.2,
      bendEnabled: false,
      bendAngle: 0,
      bendAxis: 'z',
      waveEnabled: false,
      waveAmp: 0.1,
      waveFreq: 2.5,
      waveAxis: 'x',
      spherifyEnabled: false,
      spherifyAmount: 0.35,
      radialArrayEnabled: false,
      arrayMode: 'radial',
      radialCount: 6,
      radialRadius: 1.4,
      solidifyEnabled: false,
      solidifyThickness: 0.08,
      smoothEnabled: false,
      smoothIterations: 1,
      vertexGradientEnabled: true,
      gradientColorLow: '#0f172a',
      gradientColorHigh: '#38bdf8',
    },
  },
  {
    id: 'spiral_stairs',
    name: 'Array Tangga Spiral Arsitektur',
    description: 'Kubus pipih digandakan spiral naik dengan ketinggian bertahap',
    config: {
      baseShape: 'cube',
      shapeDetail: 1,
      subdivideEnabled: false,
      subdivideLevel: 1,
      noiseEnabled: false,
      noiseType: 'trig',
      noiseSeed: 1337,
      noiseAmp: 0.08,
      noiseFreq: 2.2,
      twistEnabled: false,
      twistAngle: 0,
      taperEnabled: false,
      taperAmount: 0.2,
      bendEnabled: false,
      bendAngle: 0,
      bendAxis: 'z',
      waveEnabled: false,
      waveAmp: 0.1,
      waveFreq: 2.2,
      waveAxis: 'x',
      spherifyEnabled: false,
      spherifyAmount: 0.2,
      radialArrayEnabled: true,
      arrayMode: 'spiral',
      radialCount: 14,
      radialRadius: 1.8,
      arraySpacing: 1.4,
      arrayHeightStep: 0.26,
      arrayJitter: 0,
      arraySeed: 1337,
      solidifyEnabled: false,
      solidifyThickness: 0.08,
      smoothEnabled: false,
      smoothIterations: 1,
      vertexGradientEnabled: true,
      gradientColorLow: '#334155',
      gradientColorHigh: '#fbbf24',
    },
  },
  {
    id: 'helix_coil',
    name: 'Kumparan Helix & DNA',
    description: 'Tabung spiral prosedural meruncing ke puncak',
    config: {
      baseShape: 'helix',
      shapeDetail: 1.25,
      subdivideEnabled: false,
      subdivideLevel: 1,
      noiseEnabled: false,
      noiseType: 'fbm',
      noiseSeed: 1337,
      noiseAmp: 0.06,
      noiseFreq: 2.2,
      twistEnabled: false,
      twistAngle: 0,
      taperEnabled: true,
      taperAmount: 0.35,
      bendEnabled: false,
      bendAngle: 0,
      bendAxis: 'z',
      waveEnabled: false,
      waveAmp: 0.1,
      waveFreq: 2.2,
      waveAxis: 'x',
      spherifyEnabled: false,
      spherifyAmount: 0.2,
      radialArrayEnabled: false,
      arrayMode: 'radial',
      radialCount: 6,
      radialRadius: 1.4,
      solidifyEnabled: false,
      solidifyThickness: 0.08,
      smoothEnabled: false,
      smoothIterations: 1,
      vertexGradientEnabled: true,
      gradientColorLow: '#ec4899',
      gradientColorHigh: '#38bdf8',
    },
  },
];

function buildBaseNodeGeometry(
  shape: GeometryNodeBaseShape,
  detail = 1,
  cfg?: GeometryNodesGraphConfig
): THREE.BufferGeometry {
  const d = Math.max(0.25, Math.min(2.0, Number(detail) || 1));
  const basicShapes = new Set(['cube', 'sphere', 'cylinder', 'cone', 'torus', 'plane']);
  if (basicShapes.has(shape) && Math.abs(d - 1) < 0.06) {
    return createManualStarterGeometry(
      shape as 'cube' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'plane'
    );
  }

  let geo: THREE.BufferGeometry;
  if (shape === 'cube') {
    const seg = Math.max(1, Math.round(4 * d));
    geo = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg);
  } else if (shape === 'sphere') {
    geo = new THREE.SphereGeometry(0.65, Math.round(24 * d), Math.round(16 * d));
  } else if (shape === 'cylinder') {
    geo = new THREE.CylinderGeometry(0.5, 0.5, 1.4, Math.round(24 * d), Math.max(1, Math.round(4 * d)));
  } else if (shape === 'cone') {
    geo = new THREE.ConeGeometry(0.6, 1.5, Math.round(24 * d), Math.max(1, Math.round(4 * d)));
  } else if (shape === 'torus') {
    geo = new THREE.TorusGeometry(0.62, 0.22, Math.round(16 * d), Math.round(32 * d));
  } else if (shape === 'plane') {
    const seg = Math.max(2, Math.round(16 * d));
    geo = new THREE.PlaneGeometry(2.4, 2.4, seg, seg);
    geo.rotateX(-Math.PI / 2);
  } else if (shape === 'icosahedron') {
    geo = new THREE.IcosahedronGeometry(0.68, Math.max(0, Math.min(4, Math.round(d * 2))));
  } else if (shape === 'torus_knot') {
    geo = new THREE.TorusKnotGeometry(0.48, 0.15, Math.round(72 * d), Math.round(14 * d));
  } else if (shape === 'terrain') {
    const seg = Math.max(8, Math.min(96, Math.round(32 * d)));
    const nt =
      cfg?.noiseType === 'ridged' || cfg?.noiseType === 'voronoi' ? cfg.noiseType : 'fbm';
    geo = buildProceduralTerrainGeometry({
      sizeX: 6.4,
      sizeZ: 6.4,
      segmentsX: seg,
      segmentsZ: seg,
      height: 1.45,
      frequency: 0.48,
      seed: cfg?.noiseSeed ?? 1337,
      noiseType: nt,
      vertexColors: false,
    });
  } else if (shape === 'gear') {
    geo = buildProceduralGearGeometry({
      teeth: Math.max(6, Math.min(36, Math.round(14 * d))),
      outerRadius: 0.85,
      innerRadius: 0.66,
      boreRadius: 0.22,
      thickness: 0.26,
    });
  } else if (shape === 'helix') {
    geo = buildProceduralHelixGeometry({
      radius: 0.55,
      height: 2.0,
      turns: 2.5,
      tubeRadius: 0.1,
      segments: Math.round(72 * d),
    });
  } else if (shape === 'crystal') {
    geo = buildProceduralCrystalGeometry({
      radius: 0.42,
      height: 1.75,
      sides: 6,
      clusters: d >= 1.2 ? 3 : 1,
      seed: cfg?.noiseSeed ?? 1337,
    });
  } else if (shape === 'arch') {
    geo = buildProceduralArchGeometry({
      span: 2.0,
      height: 2.0,
      depth: 0.54,
      thickness: 0.32,
      segments: Math.max(8, Math.round(18 * d)),
    });
  } else {
    geo = createManualStarterGeometry('cube');
  }

  const out = geo.index ? geo.toNonIndexed() : geo;
  if (out !== geo) geo.dispose();
  if (!out.attributes.uv) {
    const pos = out.attributes.position;
    if (pos) {
      const uvs = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uvs[i * 2] = pos.getX(i) * 0.5 + 0.5;
        uvs[i * 2 + 1] = pos.getZ(i) * 0.5 + 0.5;
      }
      out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
  }
  out.computeVertexNormals();
  return out;
}

function mergeNonIndexedGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 1) return geos[0];
  let totalVerts = 0;
  let hasUv = true;
  let hasColor = true;
  for (const g of geos) {
    const pos = g.attributes.position;
    if (!pos) continue;
    totalVerts += pos.count;
    if (!g.attributes.uv) hasUv = false;
    if (!g.attributes.color) hasColor = false;
  }
  const positions = new Float32Array(totalVerts * 3);
  const uvs = hasUv ? new Float32Array(totalVerts * 2) : null;
  const colors = hasColor ? new Float32Array(totalVerts * 3) : null;
  let vCursor = 0;
  let uCursor = 0;
  let cCursor = 0;
  for (const g of geos) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute | undefined;
    const col = g.attributes.color as THREE.BufferAttribute | undefined;
    for (let i = 0; i < pos.count; i++) {
      positions[vCursor++] = pos.getX(i);
      positions[vCursor++] = pos.getY(i);
      positions[vCursor++] = pos.getZ(i);
      if (uvs && uv) {
        uvs[uCursor++] = uv.getX(i);
        uvs[uCursor++] = uv.getY(i);
      }
      if (colors && col) {
        colors[cCursor++] = col.getX(i);
        colors[cCursor++] = col.getY(i);
        colors[cCursor++] = col.getZ(i);
      }
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (uvs) out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

export function evaluateGeometryNodesGraph(cfg: GeometryNodesGraphConfig): {
  geometry: THREE.BufferGeometry;
  triangleCount: number;
  vertexCount: number;
  hasVertexColor: boolean;
} {
  let geo = buildBaseNodeGeometry(cfg.baseShape, cfg.shapeDetail ?? 1, cfg);

  // 1. Subdivide
  if (cfg.subdivideEnabled) {
    const passes = cfg.subdivideLevel === 2 ? 2 : 1;
    for (let i = 0; i < passes; i++) {
      const next = subdivideGeometry(geo);
      geo.dispose();
      geo = next;
    }
  }

  // 2. Noise displacement (trig / fbm / ridged / voronoi)
  if (cfg.noiseEnabled && Math.abs(cfg.noiseAmp) > 0.001) {
    const nType = cfg.noiseType ?? 'trig';
    if (nType === 'trig') {
      displaceNoiseGeometry(geo, cfg.noiseAmp, cfg.noiseFreq);
    } else {
      applyAdvancedNoiseDisplacement(geo, {
        type: nType,
        amp: cfg.noiseAmp,
        freq: cfg.noiseFreq,
        seed: cfg.noiseSeed ?? 1337,
      });
    }
  }

  // 3. Twist
  if (cfg.twistEnabled && Math.abs(cfg.twistAngle) > 0.5) {
    twistGeometry(geo, THREE.MathUtils.degToRad(cfg.twistAngle));
  }

  // 4. Taper
  if (cfg.taperEnabled && Math.abs(cfg.taperAmount) > 0.01) {
    taperGeometry(geo, cfg.taperAmount);
  }

  // 5. Bend (multi-axis x or z)
  if (cfg.bendEnabled && Math.abs(cfg.bendAngle) > 1) {
    if (cfg.bendAxis === 'x') {
      applyBendAxisDeform(geo, THREE.MathUtils.degToRad(cfg.bendAngle), 'x');
    } else {
      const rad = THREE.MathUtils.degToRad(Math.abs(cfg.bendAngle));
      if (cfg.bendAngle < 0) {
        geo.scale(-1, 1, 1);
        bendGeometry(geo, rad);
        geo.scale(-1, 1, 1);
      } else {
        bendGeometry(geo, rad);
      }
    }
  }

  // 6. Wave Deform
  if (cfg.waveEnabled && Math.abs(cfg.waveAmp ?? 0.16) > 0.001) {
    applyWaveDeform(geo, {
      amp: cfg.waveAmp ?? 0.16,
      freq: cfg.waveFreq ?? 2.6,
      axis: cfg.waveAxis ?? 'x',
    });
  }

  // 7. Spherify Deform
  if (cfg.spherifyEnabled && Math.abs(cfg.spherifyAmount ?? 0.45) > 0.01) {
    applySpherifyDeform(geo, cfg.spherifyAmount ?? 0.45);
  }

  // 8. Solidify
  if (cfg.solidifyEnabled && cfg.solidifyThickness > 0.005) {
    const next = solidifyGeometry(geo, cfg.solidifyThickness);
    geo.dispose();
    geo = next;
  }

  // 9. Smooth
  if (cfg.smoothEnabled) {
    const iters = Math.max(1, Math.min(4, Math.round(cfg.smoothIterations)));
    for (let i = 0; i < iters; i++) {
      smoothGeometry(geo, 0.38);
    }
  }

  // 10. Array / Scatter Instancer (radial | linear | grid | spiral | phyllotaxis)
  if (cfg.radialArrayEnabled && cfg.radialCount > 1) {
    const mode = cfg.arrayMode ?? 'radial';
    const count = Math.max(2, Math.min(36, Math.round(cfg.radialCount)));
    const rad = Math.max(0.2, Math.min(8, cfg.radialRadius || 1.4));
    const spacing = Math.max(0.2, Math.min(6, cfg.arraySpacing ?? rad));
    const heightStep = Number.isFinite(cfg.arrayHeightStep) ? cfg.arrayHeightStep! : 0.25;
    const cols = Math.max(2, Math.min(8, Math.round(cfg.arrayGridCols ?? Math.ceil(Math.sqrt(count)))));
    const jitter = Math.max(0, Math.min(1.5, cfg.arrayJitter ?? 0));
    const rng = createSeededRng(cfg.arraySeed ?? cfg.noiseSeed ?? 1337);

    const instances: THREE.BufferGeometry[] = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5)); // 137.508 deg

    for (let i = 0; i < count; i++) {
      const g = geo.clone();
      let tx = 0;
      let ty = 0;
      let tz = 0;
      let rotY = 0;
      let scaleMod = 1;

      if (mode === 'linear') {
        tx = (i - (count - 1) * 0.5) * spacing;
      } else if (mode === 'grid') {
        const rows = Math.ceil(count / cols);
        const col = i % cols;
        const row = Math.floor(i / cols);
        tx = (col - (cols - 1) * 0.5) * spacing;
        tz = (row - (rows - 1) * 0.5) * spacing;
      } else if (mode === 'spiral') {
        const angle = (i / Math.max(4, count * 0.5)) * Math.PI * 2;
        tx = Math.cos(angle) * rad;
        tz = Math.sin(angle) * rad;
        ty = i * heightStep;
        rotY = -angle;
      } else if (mode === 'phyllotaxis') {
        const angle = i * goldenAngle;
        const r = Math.sqrt(i + 0.5) * (spacing * 0.55);
        tx = Math.cos(angle) * r;
        tz = Math.sin(angle) * r;
        ty = i * (heightStep * 0.25);
        rotY = -angle;
        scaleMod = Math.max(0.45, 1 - (i / count) * 0.45);
      } else {
        const angle = (i / count) * Math.PI * 2;
        tx = Math.cos(angle) * rad;
        tz = Math.sin(angle) * rad;
        rotY = -angle;
      }

      if (jitter > 0.001) {
        tx += (rng() - 0.5) * jitter;
        tz += (rng() - 0.5) * jitter;
        rotY += (rng() - 0.5) * jitter * 0.8;
      }

      if (scaleMod !== 1) g.scale(scaleMod, scaleMod, scaleMod);
      g.rotateY(rotY);
      g.translate(tx, ty, tz);
      instances.push(g);
    }
    geo.dispose();
    geo = mergeNonIndexedGeometries(instances);
  }

  centerAndGroundGeometry(geo);

  // 11. Height Vertex Gradient
  if (cfg.vertexGradientEnabled) {
    applyVertexHeightGradient(
      geo,
      cfg.gradientColorLow || '#1e3a8a',
      cfg.gradientColorHigh || '#38bdf8'
    );
  }

  ensureUvAttribute(geo);
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const vertexCount = pos ? pos.count : 0;
  const triangleCount = Math.floor(vertexCount / 3);
  const hasVertexColor = Boolean(geo.attributes.color);
  return { geometry: geo, triangleCount, vertexCount, hasVertexColor };
}
