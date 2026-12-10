import * as THREE from 'three';
import {
  CompositingConfig,
  DEFAULT_COMPOSITING_CONFIG,
  DEFAULT_GEOMETRY_NODES_CONFIG,
  DEFAULT_TEXTURE_PAINT_BRUSH,
  GeometryNodesGraphConfig,
  MeshOperationId,
  StudioMaterialConfig,
} from '../types/studio';
import {
  AiFaceSelector,
  AiGeometryNodesSpec,
  AiMeshOpSpec,
  AiSculptStrokeSpec,
  AiTexturePaintStrokeSpec,
  AiUvOpSpec,
  CompositingPresetId,
  GeometryNodesPresetId,
  MaterialPresetId,
} from '../types/aiDirector';
import {
  bendGeometry,
  bevelGeometry,
  centerAndGroundGeometry,
  collapseSelectedEdges,
  deleteSelectedEdges,
  deleteSelectedFaces,
  deleteSelectedVertices,
  displaceNoiseGeometry,
  dissolveSelectedVertices,
  extrudeFaces,
  findEditableMesh,
  flipFaceNormals,
  getVertexClusters,
  insetFaces,
  mergeSelectedVertices,
  mirrorXGeometry,
  pokeFaces,
  smoothGeometry,
  solidifyGeometry,
  subdivideGeometry,
  subdivideSelectedFaces,
  taperGeometry,
  twistGeometry,
  applySculptBrush,
} from './modelerGeometry';
import {
  applyUvProjection,
  collectOwnMeshes,
  ensureUvAttribute,
  extractUvMeshSnapshot,
  fitUvHandlesToUnitSquare,
  packUvIslands,
} from './uvEditorEngine';
import {
  clearPaintTextureFromMesh,
  fillPaintTexture,
  getFirstPaintableMesh,
  paintStrokeAtUv,
} from './texturePaintEngine';
import { GEOMETRY_NODES_PRESETS } from './geometryNodesEngine';

export const MATERIAL_PRESET_MAP: Record<MaterialPresetId, Partial<StudioMaterialConfig>> = {
  chrome: {
    color: '#e2e8f0',
    metalness: 0.96,
    roughness: 0.12,
    clearcoat: 0.3,
    transmission: 0,
    texturePreset: 'brushed_metal',
  },
  gold: {
    color: '#f59e0b',
    metalness: 0.94,
    roughness: 0.16,
    clearcoat: 0.4,
    transmission: 0,
    texturePreset: 'none',
  },
  glass: {
    color: '#bae6fd',
    metalness: 0,
    roughness: 0.04,
    clearcoat: 1,
    transmission: 0.9,
    opacity: 1,
    texturePreset: 'none',
  },
  carbon: {
    color: '#334155',
    metalness: 0.35,
    roughness: 0.32,
    clearcoat: 0.85,
    transmission: 0,
    texturePreset: 'carbon_fiber',
  },
  wood: {
    color: '#b45309',
    metalness: 0,
    roughness: 0.42,
    clearcoat: 0.45,
    transmission: 0,
    texturePreset: 'wood_grain',
  },
  neon: {
    color: '#0ea5e9',
    metalness: 0.1,
    roughness: 0.25,
    emissive: '#38bdf8',
    emissiveIntensity: 1.6,
    transmission: 0,
    texturePreset: 'grid_tech',
  },
  marble_gold: {
    color: '#f8fafc',
    metalness: 0.12,
    roughness: 0.14,
    clearcoat: 0.78,
    transmission: 0,
    texturePreset: 'marble',
    bumpScale: 0.015,
  },
  brick: {
    color: '#e2e8f0',
    metalness: 0,
    roughness: 0.84,
    clearcoat: 0,
    transmission: 0,
    texturePreset: 'brick_masonry',
    bumpScale: 0.055,
  },
  terrazzo: {
    color: '#f8fafc',
    metalness: 0.05,
    roughness: 0.28,
    clearcoat: 0.5,
    transmission: 0,
    texturePreset: 'terrazzo',
    bumpScale: 0.02,
  },
  circuit: {
    color: '#cbd5e1',
    metalness: 0.48,
    roughness: 0.34,
    clearcoat: 0.4,
    emissive: '#10b981',
    emissiveIntensity: 0.35,
    texturePreset: 'circuit_board',
    bumpScale: 0.04,
  },
  concrete: {
    color: '#cbd5e1',
    metalness: 0,
    roughness: 0.9,
    clearcoat: 0,
    texturePreset: 'concrete_plaster',
    bumpScale: 0.048,
  },
  water: {
    color: '#38bdf8',
    metalness: 0.08,
    roughness: 0.06,
    clearcoat: 0.95,
    transmission: 0.65,
    opacity: 0.88,
    texturePreset: 'water_ripples',
    bumpScale: 0.045,
  },
  lava: {
    color: '#fb923c',
    metalness: 0.05,
    roughness: 0.65,
    emissive: '#f97316',
    emissiveIntensity: 1.4,
    texturePreset: 'lava_plasma',
    bumpScale: 0.05,
  },
  bark: {
    color: '#d6c3b3',
    metalness: 0,
    roughness: 0.92,
    clearcoat: 0,
    texturePreset: 'bark_organic',
    bumpScale: 0.06,
  },
  hex_cyber: {
    color: '#94a3b8',
    metalness: 0.62,
    roughness: 0.26,
    clearcoat: 0.65,
    emissive: '#0284c7',
    emissiveIntensity: 0.45,
    texturePreset: 'hex_scales',
    bumpScale: 0.045,
  },
};

export const COMPOSITING_LOOK_MAP: Record<CompositingPresetId, CompositingConfig> = {
  neutral: {
    ...DEFAULT_COMPOSITING_CONFIG,
    enabled: true,
    bloom: 0.15,
    exposure: 1.02,
    contrast: 1.04,
    saturation: 1.04,
    temperature: 0,
    vignette: 0.12,
    dofStrength: 0,
  },
  cinema_warm: {
    enabled: true,
    bloom: 0.38,
    exposure: 1.06,
    contrast: 1.16,
    saturation: 1.18,
    temperature: 0.35,
    vignette: 0.42,
    dofStrength: 0.35,
  },
  neon_bloom: {
    enabled: true,
    bloom: 0.72,
    exposure: 1.1,
    contrast: 1.22,
    saturation: 1.38,
    temperature: -0.25,
    vignette: 0.35,
    dofStrength: 0.2,
  },
  noir: {
    enabled: true,
    bloom: 0.22,
    exposure: 0.96,
    contrast: 1.38,
    saturation: 0.15,
    temperature: -0.1,
    vignette: 0.65,
    dofStrength: 0.4,
  },
  reset: {
    ...DEFAULT_COMPOSITING_CONFIG,
  },
};

export function resolveGeometryNodesConfig(
  spec?: GeometryNodesPresetId | AiGeometryNodesSpec | Partial<GeometryNodesGraphConfig>
): GeometryNodesGraphConfig {
  if (typeof spec === 'string') {
    const preset = GEOMETRY_NODES_PRESETS.find((p) => p.id === spec);
    return preset ? { ...preset.config } : { ...DEFAULT_GEOMETRY_NODES_CONFIG };
  }
  const presetId =
    spec && typeof spec === 'object' && 'preset' in spec && typeof spec.preset === 'string'
      ? spec.preset
      : undefined;
  const basePreset = presetId
    ? GEOMETRY_NODES_PRESETS.find((p) => p.id === presetId)?.config
    : undefined;
  const base = basePreset ?? DEFAULT_GEOMETRY_NODES_CONFIG;
  if (!spec || typeof spec !== 'object') return { ...base };
  const merged: GeometryNodesGraphConfig = {
    baseShape: spec.baseShape ?? base.baseShape,
    shapeDetail: typeof spec.shapeDetail === 'number' ? spec.shapeDetail : (base.shapeDetail ?? 1),
    subdivideEnabled: spec.subdivideEnabled ?? base.subdivideEnabled,
    subdivideLevel: spec.subdivideLevel ?? base.subdivideLevel,
    noiseEnabled: spec.noiseEnabled ?? base.noiseEnabled,
    noiseType: spec.noiseType ?? base.noiseType ?? 'trig',
    noiseSeed: typeof spec.noiseSeed === 'number' ? spec.noiseSeed : (base.noiseSeed ?? 1337),
    noiseAmp: typeof spec.noiseAmp === 'number' ? spec.noiseAmp : base.noiseAmp,
    noiseFreq: typeof spec.noiseFreq === 'number' ? spec.noiseFreq : base.noiseFreq,
    twistEnabled: spec.twistEnabled ?? base.twistEnabled,
    twistAngle: typeof spec.twistAngle === 'number' ? spec.twistAngle : base.twistAngle,
    taperEnabled: spec.taperEnabled ?? base.taperEnabled,
    taperAmount: typeof spec.taperAmount === 'number' ? spec.taperAmount : base.taperAmount,
    bendEnabled: spec.bendEnabled ?? base.bendEnabled,
    bendAngle: typeof spec.bendAngle === 'number' ? spec.bendAngle : base.bendAngle,
    bendAxis: spec.bendAxis ?? base.bendAxis ?? 'z',
    waveEnabled: spec.waveEnabled ?? base.waveEnabled ?? false,
    waveAmp: typeof spec.waveAmp === 'number' ? spec.waveAmp : (base.waveAmp ?? 0.16),
    waveFreq: typeof spec.waveFreq === 'number' ? spec.waveFreq : (base.waveFreq ?? 2.6),
    waveAxis: spec.waveAxis ?? base.waveAxis ?? 'x',
    spherifyEnabled: spec.spherifyEnabled ?? base.spherifyEnabled ?? false,
    spherifyAmount:
      typeof spec.spherifyAmount === 'number' ? spec.spherifyAmount : (base.spherifyAmount ?? 0.45),
    radialArrayEnabled: spec.radialArrayEnabled ?? base.radialArrayEnabled,
    arrayMode: spec.arrayMode ?? base.arrayMode ?? 'radial',
    radialCount: typeof spec.radialCount === 'number' ? spec.radialCount : base.radialCount,
    radialRadius: typeof spec.radialRadius === 'number' ? spec.radialRadius : base.radialRadius,
    arraySpacing: typeof spec.arraySpacing === 'number' ? spec.arraySpacing : (base.arraySpacing ?? 1.4),
    arrayGridCols:
      typeof spec.arrayGridCols === 'number' ? spec.arrayGridCols : (base.arrayGridCols ?? 3),
    arrayHeightStep:
      typeof spec.arrayHeightStep === 'number' ? spec.arrayHeightStep : (base.arrayHeightStep ?? 0.28),
    arrayJitter: typeof spec.arrayJitter === 'number' ? spec.arrayJitter : (base.arrayJitter ?? 0),
    arraySeed: typeof spec.arraySeed === 'number' ? spec.arraySeed : (base.arraySeed ?? 1337),
    solidifyEnabled: spec.solidifyEnabled ?? base.solidifyEnabled,
    solidifyThickness:
      typeof spec.solidifyThickness === 'number' ? spec.solidifyThickness : base.solidifyThickness,
    smoothEnabled: spec.smoothEnabled ?? base.smoothEnabled,
    smoothIterations:
      typeof spec.smoothIterations === 'number' ? spec.smoothIterations : base.smoothIterations,
    vertexGradientEnabled: spec.vertexGradientEnabled ?? base.vertexGradientEnabled ?? false,
    gradientColorLow: spec.gradientColorLow ?? base.gradientColorLow ?? '#1e3a8a',
    gradientColorHigh: spec.gradientColorHigh ?? base.gradientColorHigh ?? '#38bdf8',
  };
  return merged;
}

export function selectFaceIndicesBySelector(
  sourceGeo: THREE.BufferGeometry,
  selector: AiFaceSelector = 'top'
): number[] {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo;
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos) return [];
  const triCount = Math.floor(pos.count / 3);
  if (triCount === 0) return [];

  if (Array.isArray(selector)) {
    return selector.filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < triCount);
  }
  if (selector === 'all') {
    return Array.from({ length: triCount }, (_, i) => i);
  }

  const axisMap: Record<
    Exclude<AiFaceSelector, 'all' | number[]>,
    [number, number, number]
  > = {
    top: [0, 1, 0],
    bottom: [0, -1, 0],
    front: [0, 0, 1],
    back: [0, 0, -1],
    right: [1, 0, 0],
    left: [-1, 0, 0],
  };
  const targetDir = new THREE.Vector3(...(axisMap[selector] ?? [0, 1, 0]));
  const matched: number[] = [];
  let bestIdx = 0;
  let bestDot = -Infinity;

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const bi = t * 3;
    a.fromBufferAttribute(pos, bi);
    b.fromBufferAttribute(pos, bi + 1);
    c.fromBufferAttribute(pos, bi + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac);
    if (n.lengthSq() > 1e-8) n.normalize();
    const d = n.dot(targetDir);
    if (d > bestDot) {
      bestDot = d;
      bestIdx = t;
    }
    if (d >= 0.55) {
      matched.push(t);
    }
  }
  if (matched.length > 0) return matched;
  return [bestIdx];
}

function resolveVertexClustersForFaces(
  sourceGeo: THREE.BufferGeometry,
  faceIndices: number[]
): number[] {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo;
  const clusters = getVertexClusters(geo);
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr || clusters.length === 0) return [];
  const idxToCluster = new Int32Array(posAttr.count);
  clusters.forEach((c) => c.indices.forEach((vi) => (idxToCluster[vi] = c.id)));
  const out = new Set<number>();
  for (const t of faceIndices) {
    const bi = t * 3;
    if (bi + 2 >= posAttr.count) continue;
    out.add(idxToCluster[bi]);
    out.add(idxToCluster[bi + 1]);
    out.add(idxToCluster[bi + 2]);
  }
  return Array.from(out);
}

export function applyStudioMeshOp(
  obj: THREE.Object3D,
  spec: AiMeshOpSpec,
  autoCenter = false
): { modified: boolean; resetPivot: boolean } {
  const mesh = findEditableMesh(obj);
  if (!mesh) return { modified: false, resetPivot: false };

  const cfg = typeof spec === 'string' ? { op: spec } : spec;
  const op: MeshOperationId = cfg.op;
  let modified = false;
  let resetPivot = false;

  if (op === 'subdivide') {
    const next = subdivideGeometry(mesh.geometry);
    mesh.geometry.dispose();
    mesh.geometry = next;
    modified = true;
  } else if (op === 'solidify') {
    const next = solidifyGeometry(mesh.geometry, cfg.amount ?? 0.12);
    mesh.geometry.dispose();
    mesh.geometry = next;
    modified = true;
  } else if (op === 'mirror_x') {
    const next = mirrorXGeometry(mesh.geometry);
    mesh.geometry.dispose();
    mesh.geometry = next;
    modified = true;
  } else if (op === 'bevel') {
    const next = bevelGeometry(mesh.geometry, cfg.amount ?? 0.08);
    mesh.geometry.dispose();
    mesh.geometry = next;
    modified = true;
  } else if (op === 'smooth') {
    smoothGeometry(mesh.geometry, cfg.strength ?? 0.42);
    modified = true;
  } else if (op === 'noise') {
    displaceNoiseGeometry(mesh.geometry, cfg.strength ?? 0.1, cfg.frequency ?? 2.6);
    modified = true;
  } else if (op === 'twist') {
    twistGeometry(mesh.geometry, cfg.angle ?? Math.PI * 0.5);
    modified = true;
  } else if (op === 'taper') {
    taperGeometry(mesh.geometry, cfg.amount ?? 0.35);
    modified = true;
  } else if (op === 'bend') {
    bendGeometry(mesh.geometry, cfg.angle ?? Math.PI * 0.38);
    modified = true;
  } else if (op === 'extrude_face') {
    const faces = selectFaceIndicesBySelector(mesh.geometry, cfg.faceSelector ?? 'top');
    if (faces.length > 0) {
      const next = extrudeFaces(mesh.geometry, faces, cfg.distance ?? 0.35);
      mesh.geometry.dispose();
      mesh.geometry = next;
      modified = true;
    }
  } else if (op === 'inset_face') {
    const faces = selectFaceIndicesBySelector(mesh.geometry, cfg.faceSelector ?? 'top');
    if (faces.length > 0) {
      const next = insetFaces(mesh.geometry, faces, cfg.ratio ?? 0.28);
      mesh.geometry.dispose();
      mesh.geometry = next;
      modified = true;
    }
  } else if (op === 'poke_face') {
    const faces = selectFaceIndicesBySelector(mesh.geometry, cfg.faceSelector ?? 'top');
    if (faces.length > 0) {
      const next = pokeFaces(mesh.geometry, faces, cfg.offset ?? 0.2);
      mesh.geometry.dispose();
      mesh.geometry = next;
      modified = true;
    }
  } else if (op === 'subdivide_faces') {
    const faces = selectFaceIndicesBySelector(mesh.geometry, cfg.faceSelector ?? 'all');
    if (faces.length > 0) {
      const next = subdivideSelectedFaces(mesh.geometry, faces);
      mesh.geometry.dispose();
      mesh.geometry = next;
      modified = true;
    }
  } else if (op === 'delete_face') {
    const faces = selectFaceIndicesBySelector(mesh.geometry, cfg.faceSelector ?? 'top');
    if (faces.length > 0) {
      const next = deleteSelectedFaces(mesh.geometry, faces);
      mesh.geometry.dispose();
      mesh.geometry = next;
      modified = true;
    }
  } else if (op === 'flip_normals') {
    const faces = cfg.faceSelector
      ? selectFaceIndicesBySelector(mesh.geometry, cfg.faceSelector)
      : undefined;
    const next = flipFaceNormals(mesh.geometry, faces);
    mesh.geometry.dispose();
    mesh.geometry = next;
    modified = true;
  } else if (op === 'center_pivot') {
    centerAndGroundGeometry(mesh.geometry);
    modified = true;
    resetPivot = true;
  } else {
    const vIds =
      Array.isArray(cfg.vertexIds) && cfg.vertexIds.length > 0
        ? cfg.vertexIds
        : resolveVertexClustersForFaces(
            mesh.geometry,
            selectFaceIndicesBySelector(mesh.geometry, cfg.faceSelector ?? 'top')
          );
    if (vIds.length > 0) {
      if (op === 'delete_vertices') {
        const next = deleteSelectedVertices(mesh.geometry, vIds);
        mesh.geometry.dispose();
        mesh.geometry = next;
        modified = true;
      } else if (op === 'dissolve_vertices') {
        const next = dissolveSelectedVertices(mesh.geometry, vIds);
        mesh.geometry.dispose();
        mesh.geometry = next;
        modified = true;
      } else if (op === 'merge_vertices' && vIds.length >= 2) {
        const next = mergeSelectedVertices(mesh.geometry, vIds);
        mesh.geometry.dispose();
        mesh.geometry = next;
        modified = true;
      } else if (op === 'delete_edges' && vIds.length >= 2) {
        const next = deleteSelectedEdges(mesh.geometry, vIds);
        mesh.geometry.dispose();
        mesh.geometry = next;
        modified = true;
      } else if (op === 'collapse_edges' && vIds.length >= 2) {
        const next = collapseSelectedEdges(mesh.geometry, vIds);
        mesh.geometry.dispose();
        mesh.geometry = next;
        modified = true;
      }
    }
  }

  if (modified) {
    ensureUvAttribute(mesh.geometry);
    if (autoCenter && op !== 'center_pivot') {
      centerAndGroundGeometry(mesh.geometry);
    }
  }

  return { modified, resetPivot };
}

export function applySculptStrokeToObject(
  obj: THREE.Object3D,
  stroke: AiSculptStrokeSpec
): boolean {
  const mesh = findEditableMesh(obj);
  if (!mesh || !mesh.geometry) return false;

  const pt = new THREE.Vector3(stroke.point[0], stroke.point[1], stroke.point[2]);
  if (stroke.worldSpace) {
    mesh.updateWorldMatrix(true, false);
    mesh.worldToLocal(pt);
  }

  const nrm = stroke.normal
    ? new THREE.Vector3(stroke.normal[0], stroke.normal[1], stroke.normal[2]).normalize()
    : pt.clone().lengthSq() > 1e-6
    ? pt.clone().normalize()
    : new THREE.Vector3(0, 1, 0);

  applySculptBrush(
    mesh.geometry,
    pt,
    nrm,
    stroke.brush,
    typeof stroke.radius === 'number' ? Math.max(0.05, Math.min(3, stroke.radius)) : 0.45,
    typeof stroke.strength === 'number' ? Math.max(0.01, Math.min(0.6, stroke.strength)) : 0.08,
    Boolean(stroke.mirrorX)
  );
  return true;
}

export function applyUvOpToObject(obj: THREE.Object3D, uvOp: AiUvOpSpec): boolean {
  const meshes = collectOwnMeshes(obj);
  if (meshes.length === 0) return false;

  let changed = false;
  for (const entry of meshes) {
    if (uvOp.projection) {
      applyUvProjection(entry.mesh.geometry, uvOp.projection);
      changed = true;
    }
    if (uvOp.pack) {
      packUvIslands(entry.mesh.geometry, uvOp.packPadding ?? 0.025);
      changed = true;
    }
    if (uvOp.fit) {
      const snap = extractUvMeshSnapshot(entry.mesh.geometry);
      const allHandles = new Set(snap.vertices.map((v) => v.id));
      fitUvHandlesToUnitSquare(
        entry.mesh.geometry,
        snap,
        allHandles,
        uvOp.fitPadding ?? 0.02,
        uvOp.preserveAspect ?? false
      );
      changed = true;
    }
  }
  return changed;
}

export function applyTexturePaintToObject(
  obj: THREE.Object3D,
  baseColorHex: string,
  maxAnisotropy: number,
  opts: {
    fillColor?: string;
    strokes?: AiTexturePaintStrokeSpec[];
    reset?: boolean;
    material?: StudioMaterialConfig;
  }
): boolean {
  const mesh = getFirstPaintableMesh(obj);
  if (!mesh) return false;
  ensureUvAttribute(mesh.geometry);

  if (opts.reset && opts.material) {
    clearPaintTextureFromMesh(
      mesh,
      opts.material.color || baseColorHex,
      opts.material.texturePreset ?? 'none',
      maxAnisotropy
    );
    return true;
  }

  let painted = false;
  if (typeof opts.fillColor === 'string' && /^#/.test(opts.fillColor)) {
    fillPaintTexture(mesh, opts.fillColor, baseColorHex, maxAnisotropy);
    painted = true;
  }

  if (Array.isArray(opts.strokes)) {
    for (const s of opts.strokes) {
      paintStrokeAtUv(
        mesh,
        s.u0,
        s.v0,
        s.u1 ?? s.u0,
        s.v1 ?? s.v0,
        {
          ...DEFAULT_TEXTURE_PAINT_BRUSH,
          mode: s.mode ?? 'draw',
          color: s.color ?? '#f59e0b',
          radius: typeof s.radius === 'number' ? Math.max(2, Math.min(96, s.radius)) : 18,
          opacity: typeof s.opacity === 'number' ? Math.max(0.05, Math.min(1, s.opacity)) : 0.9,
          hardness: typeof s.hardness === 'number' ? Math.max(0.05, Math.min(1, s.hardness)) : 0.75,
        },
        baseColorHex,
        maxAnisotropy
      );
      painted = true;
    }
  }
  return painted;
}

export function cloneOwnObject3D(source: THREE.Object3D): THREE.Object3D {
  const clone = source.clone(false);
  const cloneMesh = clone as THREE.Mesh;
  if (cloneMesh.isMesh) {
    if (cloneMesh.geometry) {
      cloneMesh.geometry = cloneMesh.geometry.clone();
    }
    if (Array.isArray(cloneMesh.material)) {
      cloneMesh.material = cloneMesh.material.map((m) => (m ? m.clone() : m));
    } else if (cloneMesh.material) {
      cloneMesh.material = cloneMesh.material.clone();
    }
  }
  for (const ch of source.children) {
    if (ch.userData?.nodeId || ch.userData?.isHelperMesh) continue;
    clone.add(cloneOwnObject3D(ch));
  }
  return clone;
}

