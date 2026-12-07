import * as THREE from 'three';
import { GeometryNodesGraphConfig } from '../types/studio';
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
      subdivideEnabled: true,
      subdivideLevel: 2,
      noiseEnabled: false,
      noiseAmp: 0.08,
      noiseFreq: 2.5,
      twistEnabled: true,
      twistAngle: 140,
      taperEnabled: true,
      taperAmount: 0.4,
      bendEnabled: false,
      bendAngle: 0,
      radialArrayEnabled: false,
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
      subdivideEnabled: true,
      subdivideLevel: 1,
      noiseEnabled: true,
      noiseAmp: 0.1,
      noiseFreq: 3.1,
      twistEnabled: false,
      twistAngle: 0,
      taperEnabled: true,
      taperAmount: 0.25,
      bendEnabled: true,
      bendAngle: 35,
      radialArrayEnabled: true,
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
    description: 'Bola subdivisi + Noise Displace + Smooth permukaan',
    config: {
      baseShape: 'sphere',
      subdivideEnabled: true,
      subdivideLevel: 1,
      noiseEnabled: true,
      noiseAmp: 0.22,
      noiseFreq: 2.8,
      twistEnabled: false,
      twistAngle: 0,
      taperEnabled: false,
      taperAmount: 0,
      bendEnabled: false,
      bendAngle: 0,
      radialArrayEnabled: false,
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
    description: 'Plane + Subdivide 2× + Noise + Solidify tebal + Bend',
    config: {
      baseShape: 'plane',
      subdivideEnabled: true,
      subdivideLevel: 2,
      noiseEnabled: true,
      noiseAmp: 0.16,
      noiseFreq: 2.4,
      twistEnabled: false,
      twistAngle: 0,
      taperEnabled: false,
      taperAmount: 0,
      bendEnabled: true,
      bendAngle: 65,
      radialArrayEnabled: false,
      radialCount: 6,
      radialRadius: 1.4,
      solidifyEnabled: true,
      solidifyThickness: 0.12,
      smoothEnabled: true,
      smoothIterations: 1,
    },
  },
];

function cloneWithRotationAndTranslate(
  source: THREE.BufferGeometry,
  angleY: number,
  tx: number,
  tz: number
): THREE.BufferGeometry {
  const g = source.clone();
  g.rotateY(angleY);
  g.translate(tx, 0, tz);
  return g;
}

function mergeNonIndexedGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 1) return geos[0];
  let totalVerts = 0;
  let hasUv = true;
  for (const g of geos) {
    const pos = g.attributes.position;
    if (!pos) continue;
    totalVerts += pos.count;
    if (!g.attributes.uv) hasUv = false;
  }
  const positions = new Float32Array(totalVerts * 3);
  const uvs = hasUv ? new Float32Array(totalVerts * 2) : null;
  let vCursor = 0;
  let uCursor = 0;
  for (const g of geos) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute | undefined;
    for (let i = 0; i < pos.count; i++) {
      positions[vCursor++] = pos.getX(i);
      positions[vCursor++] = pos.getY(i);
      positions[vCursor++] = pos.getZ(i);
      if (uvs && uv) {
        uvs[uCursor++] = uv.getX(i);
        uvs[uCursor++] = uv.getY(i);
      }
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (uvs) out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

export function evaluateGeometryNodesGraph(cfg: GeometryNodesGraphConfig): {
  geometry: THREE.BufferGeometry;
  triangleCount: number;
  vertexCount: number;
} {
  let geo = createManualStarterGeometry(cfg.baseShape);

  // 1. Subdivide
  if (cfg.subdivideEnabled) {
    const passes = cfg.subdivideLevel === 2 ? 2 : 1;
    for (let i = 0; i < passes; i++) {
      const next = subdivideGeometry(geo);
      geo.dispose();
      geo = next;
    }
  }

  // 2. Noise displacement
  if (cfg.noiseEnabled && Math.abs(cfg.noiseAmp) > 0.001) {
    displaceNoiseGeometry(geo, cfg.noiseAmp, cfg.noiseFreq);
  }

  // 3. Twist
  if (cfg.twistEnabled && Math.abs(cfg.twistAngle) > 0.5) {
    twistGeometry(geo, THREE.MathUtils.degToRad(cfg.twistAngle));
  }

  // 4. Taper
  if (cfg.taperEnabled && Math.abs(cfg.taperAmount) > 0.01) {
    taperGeometry(geo, cfg.taperAmount);
  }

  // 5. Bend (handle negative angles cleanly by mirroring sign)
  if (cfg.bendEnabled && Math.abs(cfg.bendAngle) > 1) {
    const rad = THREE.MathUtils.degToRad(Math.abs(cfg.bendAngle));
    if (cfg.bendAngle < 0) {
      geo.scale(-1, 1, 1);
      bendGeometry(geo, rad);
      geo.scale(-1, 1, 1);
    } else {
      bendGeometry(geo, rad);
    }
  }

  // 6. Solidify
  if (cfg.solidifyEnabled && cfg.solidifyThickness > 0.005) {
    const next = solidifyGeometry(geo, cfg.solidifyThickness);
    geo.dispose();
    geo = next;
  }

  // 7. Smooth
  if (cfg.smoothEnabled) {
    const iters = Math.max(1, Math.min(4, Math.round(cfg.smoothIterations)));
    for (let i = 0; i < iters; i++) {
      smoothGeometry(geo, 0.38);
    }
  }

  // 8. Radial Array Instancer
  if (cfg.radialArrayEnabled && cfg.radialCount > 1) {
    const count = Math.max(2, Math.min(12, Math.round(cfg.radialCount)));
    const rad = Math.max(0.2, Math.min(5, cfg.radialRadius));
    const instances: THREE.BufferGeometry[] = [];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const tx = Math.cos(angle) * rad;
      const tz = Math.sin(angle) * rad;
      instances.push(cloneWithRotationAndTranslate(geo, -angle, tx, tz));
    }
    geo.dispose();
    geo = mergeNonIndexedGeometries(instances);
  }

  centerAndGroundGeometry(geo);
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const vertexCount = pos ? pos.count : 0;
  const triangleCount = Math.floor(vertexCount / 3);
  return { geometry: geo, triangleCount, vertexCount };
}
