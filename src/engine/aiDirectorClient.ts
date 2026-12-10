import * as THREE from 'three';
import {
  AiActionScope,
  AiBannerSpec,
  AiChatMessage,
  AiGenerationStyle,
  AiKeyframeSpec,
  AiMeshOpSpec,
  AiModelPreference,
  AiSceneContext,
  AiScenePlan,
  AiSpawnObjectSpec,
  AiSpecialtyMode,
} from '../types/aiDirector';
import { UserGlbAssetRecord } from './glbLibraryClient';
import {
  CharacterActionId,
  EasingType,
  EnvironmentPreset,
  GeometryNodesGraphConfig,
  Keyframe,
  NodeKind,
  ProceduralTextureId,
  SCREEN_PREVIEW_PRESETS,
  ScreenPreviewId,
  StudioMaterialConfig,
  Vec3Tuple,
} from '../types/studio';
import {
  BUILTIN_ASSET_CATALOG,
  DEFAULT_MATERIAL_CONFIG,
  applyMaterialConfigToObject,
  buildBuiltinObject,
  buildPluginAssetObject,
} from './realisticModels';
import {
  buildGeometryFrom2DSketch,
  centerAndGroundGeometry,
} from './modelerGeometry';
import { evaluateGeometryNodesGraph } from './geometryNodesEngine';
import { ensureUvAttribute } from './uvEditorEngine';
import {
  MATERIAL_PRESET_MAP,
  applySculptStrokeToObject,
  applyStudioMeshOp,
  applyTexturePaintToObject,
  applyUvOpToObject,
  resolveGeometryNodesConfig,
} from './studioAutomationHelpers';

const VALID_EASINGS = new Set<EasingType>([
  'linear',
  'easeIn',
  'easeOut',
  'easeInOut',
  'bounce',
  'elastic',
  'custom',
]);

const VALID_ENVS = new Set<EnvironmentPreset>([
  'studio_dark',
  'studio_light',
  'daylight_world',
  'sunset_world',
  'night_world',
]);

const VALID_ACTIONS = new Set<CharacterActionId>([
  'none',
  'idle',
  'walk',
  'run',
  'wave',
  'talk',
  'point',
  'celebrate',
  'think',
  'work',
]);

const VALID_TEXTURES = new Set<ProceduralTextureId>([
  'none',
  'brushed_metal',
  'carbon_fiber',
  'wood_grain',
  'marble',
  'grid_tech',
  'checker',
  'voronoi_cells',
  'brick_masonry',
  'hex_scales',
  'terrazzo',
  'circuit_board',
  'concrete_plaster',
  'fabric_weave',
  'water_ripples',
  'lava_plasma',
  'bark_organic',
]);

const VALID_PREVIEWS = new Set<ScreenPreviewId>(SCREEN_PREVIEW_PRESETS.map((p) => p.id));

export function sanitizeVec3(val: unknown, fallback: Vec3Tuple): Vec3Tuple {
  if (!Array.isArray(val) || val.length < 3) return [...fallback];
  const x = Number(val[0]);
  const y = Number(val[1]);
  const z = Number(val[2]);
  return [
    Number.isFinite(x) ? x : fallback[0],
    Number.isFinite(y) ? y : fallback[1],
    Number.isFinite(z) ? z : fallback[2],
  ];
}

export function sanitizeEasing(val: unknown): EasingType {
  return typeof val === 'string' && VALID_EASINGS.has(val as EasingType)
    ? (val as EasingType)
    : 'easeInOut';
}

export function sanitizeEnvironment(val: unknown): EnvironmentPreset | undefined {
  return typeof val === 'string' && VALID_ENVS.has(val as EnvironmentPreset)
    ? (val as EnvironmentPreset)
    : undefined;
}

export function sanitizeCharacterAction(val: unknown): CharacterActionId | undefined {
  return typeof val === 'string' && VALID_ACTIONS.has(val as CharacterActionId)
    ? (val as CharacterActionId)
    : undefined;
}

export function sanitizeScreenPreview(val: unknown): ScreenPreviewId | undefined {
  return typeof val === 'string' && VALID_PREVIEWS.has(val as ScreenPreviewId)
    ? (val as ScreenPreviewId)
    : undefined;
}

export function sanitizeMaterialPatch(
  patch: AiSpawnObjectSpec['material']
): Partial<StudioMaterialConfig> {
  if (!patch || typeof patch !== 'object') return {};
  const out: Partial<StudioMaterialConfig> = {};
  if (typeof patch.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(patch.color.trim())) {
    out.color = patch.color.trim();
  }
  if (typeof patch.emissive === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(patch.emissive.trim())) {
    out.emissive = patch.emissive.trim();
  }
  if (typeof patch.roughness === 'number' && Number.isFinite(patch.roughness)) {
    out.roughness = Math.max(0, Math.min(1, patch.roughness));
  }
  if (typeof patch.metalness === 'number' && Number.isFinite(patch.metalness)) {
    out.metalness = Math.max(0, Math.min(1, patch.metalness));
  }
  if (typeof patch.clearcoat === 'number' && Number.isFinite(patch.clearcoat)) {
    out.clearcoat = Math.max(0, Math.min(1, patch.clearcoat));
  }
  if (typeof patch.transmission === 'number' && Number.isFinite(patch.transmission)) {
    out.transmission = Math.max(0, Math.min(1, patch.transmission));
  }
  if (typeof patch.opacity === 'number' && Number.isFinite(patch.opacity)) {
    out.opacity = Math.max(0.05, Math.min(1, patch.opacity));
  }
  if (typeof patch.emissiveIntensity === 'number' && Number.isFinite(patch.emissiveIntensity)) {
    out.emissiveIntensity = Math.max(0, Math.min(8, patch.emissiveIntensity));
  }
  if (typeof patch.wireframe === 'boolean') out.wireframe = patch.wireframe;
  if (typeof patch.flatShading === 'boolean') out.flatShading = patch.flatShading;
  if (typeof patch.doubleSided === 'boolean') out.doubleSided = patch.doubleSided;
  if (typeof patch.texturePreset === 'string' && VALID_TEXTURES.has(patch.texturePreset as ProceduralTextureId)) {
    out.texturePreset = patch.texturePreset as ProceduralTextureId;
  }
  if (typeof patch.uvRepeatX === 'number' && Number.isFinite(patch.uvRepeatX)) {
    out.uvRepeatX = Math.max(0.05, Math.min(32, patch.uvRepeatX));
  }
  if (typeof patch.uvRepeatY === 'number' && Number.isFinite(patch.uvRepeatY)) {
    out.uvRepeatY = Math.max(0.05, Math.min(32, patch.uvRepeatY));
  }
  if (typeof patch.uvOffsetX === 'number' && Number.isFinite(patch.uvOffsetX)) {
    out.uvOffsetX = Math.max(-10, Math.min(10, patch.uvOffsetX));
  }
  if (typeof patch.uvOffsetY === 'number' && Number.isFinite(patch.uvOffsetY)) {
    out.uvOffsetY = Math.max(-10, Math.min(10, patch.uvOffsetY));
  }
  if (typeof patch.uvRotationDeg === 'number' && Number.isFinite(patch.uvRotationDeg)) {
    out.uvRotationDeg = Math.max(-360, Math.min(360, patch.uvRotationDeg));
  }
  if (typeof patch.bumpScale === 'number' && Number.isFinite(patch.bumpScale)) {
    out.bumpScale = Math.max(0, Math.min(0.25, patch.bumpScale));
  }
  if (typeof patch.uvAutoScale === 'boolean') out.uvAutoScale = patch.uvAutoScale;
  return out;
}

export function sanitizeKeyframes(
  specs: AiKeyframeSpec[] | undefined,
  duration: number,
  makeId: (prefix: string) => string
): Keyframe[] {
  if (!Array.isArray(specs) || specs.length === 0) return [];
  return specs
    .filter((k) => k && typeof k.time === 'number' && Number.isFinite(k.time))
    .map((k, idx) => {
      const hasBezier = Array.isArray(k.cubicBezier) && k.cubicBezier.length >= 4;
      const cubicBezier: [number, number, number, number] | undefined = hasBezier
        ? [
            Math.max(0, Math.min(1, Number(k.cubicBezier![0]) || 0.25)),
            Math.max(-1, Math.min(2, Number(k.cubicBezier![1]) || 0.1)),
            Math.max(0, Math.min(1, Number(k.cubicBezier![2]) || 0.25)),
            Math.max(-1, Math.min(2, Number(k.cubicBezier![3]) || 1)),
          ]
        : undefined;
      return {
        id: makeId(`aikf${idx}`),
        time: Number(Math.max(0, Math.min(duration, k.time)).toFixed(2)),
        position: Array.isArray(k.position) ? sanitizeVec3(k.position, [0, 0, 0]) : undefined,
        rotation: Array.isArray(k.rotation) ? sanitizeVec3(k.rotation, [0, 0, 0]) : undefined,
        scale: Array.isArray(k.scale) ? sanitizeVec3(k.scale, [1, 1, 1]) : undefined,
        opacity:
          typeof k.opacity === 'number' && Number.isFinite(k.opacity)
            ? Math.max(0, Math.min(1, k.opacity))
            : undefined,
        emissiveIntensity:
          typeof k.emissiveIntensity === 'number' && Number.isFinite(k.emissiveIntensity)
            ? Math.max(0, Math.min(8, k.emissiveIntensity))
            : undefined,
        color:
          typeof k.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(k.color.trim())
            ? k.color.trim()
            : undefined,
        visible: typeof k.visible === 'boolean' ? k.visible : undefined,
        cameraTarget: Array.isArray(k.cameraTarget)
          ? sanitizeVec3(k.cameraTarget, [0, 0.9, 0])
          : undefined,
        cameraFov:
          typeof k.cameraFov === 'number' && Number.isFinite(k.cameraFov)
            ? Math.max(18, Math.min(90, k.cameraFov))
            : undefined,
        easing: sanitizeEasing(k.easing),
        ...(cubicBezier ? { cubicBezier } : {}),
      };
    })
    .sort((a, b) => a.time - b.time);
}

export function createCustomBannerMesh(
  spec: AiBannerSpec,
  maxAnisotropy = 4
): { object: THREE.Mesh; defaultMat: StudioMaterialConfig } {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const bgStart = spec.bgColor && /^#/.test(spec.bgColor) ? spec.bgColor : '#0f172a';
  const bgEnd = spec.bgColorEnd && /^#/.test(spec.bgColorEnd) ? spec.bgColorEnd : '#1e293b';
  const accent = spec.accentColor && /^#/.test(spec.accentColor) ? spec.accentColor : '#f59e0b';
  const textCol = spec.textColor && /^#/.test(spec.textColor) ? spec.textColor : '#f8fafc';

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Rounded card background
  const pad = 28;
  const r = 42;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;
  ctx.beginPath();
  ctx.roundRect(pad, pad, w, h, r);
  const grad = ctx.createLinearGradient(pad, pad, pad + w, pad + h);
  grad.addColorStop(0, bgStart);
  grad.addColorStop(1, bgEnd);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 8;
  ctx.strokeStyle = accent;
  ctx.stroke();

  // Accent bar
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(canvas.width / 2 - 90, 118, 180, 10, 5);
  ctx.fill();

  // Main title (auto-fit font size)
  const title = (spec.title || 'KINETIX 3D').slice(0, 40);
  let fontSize = title.length > 22 ? 56 : title.length > 14 ? 76 : 96;
  ctx.font = `800 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
  while (ctx.measureText(title).width > w - 110 && fontSize > 32) {
    fontSize -= 4;
    ctx.font = `800 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
  }
  ctx.fillStyle = textCol;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width / 2, spec.subtitle ? 245 : 272);

  if (spec.subtitle) {
    const sub = spec.subtitle.slice(0, 68);
    ctx.font = '500 34px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText(sub, canvas.width / 2, 344, w - 120);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(maxAnisotropy, 8);
  texture.needsUpdate = true;

  const planeW = typeof spec.width === 'number' && spec.width > 0.3 ? Math.min(20, spec.width) : 4.2;
  const planeH = typeof spec.height === 'number' && spec.height > 0.3 ? Math.min(12, spec.height) : 2.1;

  const geo = new THREE.PlaneGeometry(planeW, planeH);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);

  return {
    object: mesh,
    defaultMat: {
      ...DEFAULT_MATERIAL_CONFIG,
      color: '#ffffff',
      doubleSided: true,
    },
  };
}

export function applyAiMeshOpsToObject(
  obj: THREE.Object3D,
  ops: AiMeshOpSpec[] | undefined
): boolean {
  if (!Array.isArray(ops) || ops.length === 0) return false;
  let modified = false;
  for (const op of ops.slice(0, 8)) {
    const res = applyStudioMeshOp(obj, op, false);
    if (res.modified) modified = true;
  }
  return modified;
}

function applyPostGeometryAndPaintSpecs(
  obj: THREE.Object3D,
  spec: AiSpawnObjectSpec,
  baseMat: StudioMaterialConfig,
  maxAnisotropy: number
): boolean {
  let modified = false;
  if (applyAiMeshOpsToObject(obj, spec.meshOps)) {
    modified = true;
  }
  if (Array.isArray(spec.sculptStrokes)) {
    for (const stroke of spec.sculptStrokes.slice(0, 16)) {
      if (applySculptStrokeToObject(obj, stroke)) {
        modified = true;
      }
    }
  }
  if (spec.uvOp && applyUvOpToObject(obj, spec.uvOp)) {
    modified = true;
  }
  if (spec.paintFill || (Array.isArray(spec.paintStrokes) && spec.paintStrokes.length > 0)) {
    applyTexturePaintToObject(obj, baseMat.color, maxAnisotropy, {
      fillColor: spec.paintFill,
      strokes: spec.paintStrokes,
      material: baseMat,
    });
  }
  return modified;
}

export function buildObjectFromAiSpec(
  spec: AiSpawnObjectSpec,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): {
  object: THREE.Object3D;
  defaultMat: StudioMaterialConfig;
  kind: NodeKind;
  assetKey: string;
  hasCustomGeometry: boolean;
  geometryNodesConfig?: GeometryNodesGraphConfig;
} {
  // 1. Custom 2D text banner
  if (spec.customBanner && spec.customBanner.title) {
    const built = createCustomBannerMesh(spec.customBanner, maxAnisotropy);
    return {
      object: built.object,
      defaultMat: built.defaultMat,
      kind: 'shape2d',
      assetKey: 'banner_2d',
      hasCustomGeometry: false,
    };
  }

  // 2. Custom multi-part composite 3D model
  if (Array.isArray(spec.customParts) && spec.customParts.length > 0) {
    const normalizeGeom = (
      raw: unknown
    ): 'box' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'capsule' | null => {
      if (typeof raw !== 'string') return null;
      const g = raw.toLowerCase().replace(/geometry$/i, '').replace(/[_-\s]/g, '');
      if (g === 'box' || g === 'cube' || g === 'plane' || g === 'rect') return 'box';
      if (g === 'sphere' || g === 'ball' || g === 'icosahedron' || g === 'dodecahedron') return 'sphere';
      if (g === 'cylinder' || g === 'tube' || g === 'pipe' || g === 'disc') return 'cylinder';
      if (g === 'cone' || g === 'pyramid') return 'cone';
      if (g === 'torus' || g === 'ring' || g === 'donut' || g === 'torusknot') return 'torus';
      if (g === 'capsule' || g === 'pill') return 'capsule';
      return null;
    };

    const validParts = spec.customParts
      .map((p) => {
        if (!p || typeof p !== 'object') return null;
        const geometry = normalizeGeom(p.geometry);
        if (!geometry) return null;
        const rawArgs = Array.isArray(p.args)
          ? p.args.map(Number).filter((n) => Number.isFinite(n) && n > 0)
          : undefined;
        return {
          geometry,
          args: rawArgs && rawArgs.length > 0 ? rawArgs : undefined,
          position: p.position ? sanitizeVec3(p.position, [0, 0, 0]) : undefined,
          rotation: p.rotation ? sanitizeVec3(p.rotation, [0, 0, 0]) : undefined,
          scale: p.scale ? sanitizeVec3(p.scale, [1, 1, 1]) : undefined,
          color: typeof p.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(p.color.trim())
            ? p.color.trim()
            : '#cbd5e1',
          roughness: typeof p.roughness === 'number' && Number.isFinite(p.roughness)
            ? Math.max(0, Math.min(1, p.roughness))
            : 0.35,
          metalness: typeof p.metalness === 'number' && Number.isFinite(p.metalness)
            ? Math.max(0, Math.min(1, p.metalness))
            : 0.25,
          emissive: typeof p.emissive === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(p.emissive.trim())
            ? p.emissive.trim()
            : undefined,
          emissiveIntensity:
            typeof p.emissiveIntensity === 'number' && Number.isFinite(p.emissiveIntensity)
              ? Math.max(0, Math.min(8, p.emissiveIntensity))
              : 0,
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null)
      .slice(0, 48);

    if (validParts.length > 0) {
      const built = buildPluginAssetObject(
        {
          key: 'ai_composite',
          name: spec.name,
          description: 'Model 3D kustom dibuat oleh AI Director',
          type: 'composite',
          parts: validParts,
        },
        maxAnisotropy
      );
      // Preserve individual per-part colors, roughness, metalness, and emissive glow!
      return {
        object: built.object,
        defaultMat: built.defaultMat,
        kind: 'custom_mesh',
        assetKey: 'ai_composite',
        hasCustomGeometry: true,
      };
    }
  }

  // 3. Custom 2D sketch (extrude / lathe / flat polygon)
  if (spec.customSketch && Array.isArray(spec.customSketch.points) && spec.customSketch.points.length >= 3) {
    const sk = spec.customSketch;
    const pts = sk.points
      .filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)))
      .map((p) => ({
        x: Math.max(-2.5, Math.min(2.5, Number(p.x))),
        y: Math.max(-2.5, Math.min(2.5, Number(p.y))),
      }));

    const modeMap = {
      lathe: 'lathe3d' as const,
      plane: 'shape2d' as const,
      extrude: 'extrude3d' as const,
    };
    const buildMode = modeMap[sk.mode] ?? 'extrude3d';
    const geo = buildGeometryFrom2DSketch(pts, {
      mode: buildMode,
      smoothSpline: buildMode === 'lathe3d',
      extrudeDepth: typeof sk.depth === 'number' ? Math.max(0.05, Math.min(4, sk.depth)) : 0.3,
      bevelSize: sk.bevel === false ? 0 : 0.03,
      bevelThickness: sk.bevel === false ? 0 : 0.03,
      latheSegments: typeof sk.segments === 'number' ? Math.max(12, Math.min(64, Math.round(sk.segments))) : 32,
      tubeRadius: 0.1,
    });
    centerAndGroundGeometry(geo);
    const matPatch = sanitizeMaterialPatch(spec.material);
    const nextMat: StudioMaterialConfig = {
      ...DEFAULT_MATERIAL_CONFIG,
      color: '#e2e8f0',
      doubleSided: buildMode === 'shape2d',
      ...matPatch,
    };
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshPhysicalMaterial({
        color: nextMat.color,
        roughness: nextMat.roughness,
        metalness: nextMat.metalness,
        side: nextMat.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      })
    );
    mesh.castShadow = buildMode !== 'shape2d';
    mesh.receiveShadow = true;
    applyMaterialConfigToObject(mesh, nextMat, isSoftwareGl, maxAnisotropy, true);
    applyAiMeshOpsToObject(mesh, spec.meshOps);
    return {
      object: mesh,
      defaultMat: nextMat,
      kind: buildMode === 'shape2d' ? 'shape2d' : 'custom_mesh',
      assetKey: `ai_sketch_${buildMode}`,
      hasCustomGeometry: true,
    };
  }

  // 3.5 Geometry Nodes procedural mesh
  if (spec.geometryNodes) {
    const resolvedCfg = resolveGeometryNodesConfig(spec.geometryNodes);
    const evaluated = evaluateGeometryNodesGraph(resolvedCfg);
    ensureUvAttribute(evaluated.geometry);
    const presetPatch = spec.materialPreset ? MATERIAL_PRESET_MAP[spec.materialPreset] : undefined;
    const matPatch = sanitizeMaterialPatch(spec.material);
    const nextMat: StudioMaterialConfig = {
      ...DEFAULT_MATERIAL_CONFIG,
      color: evaluated.hasVertexColor ? '#ffffff' : '#14b8a6',
      roughness: evaluated.hasVertexColor ? 0.55 : 0.28,
      metalness: evaluated.hasVertexColor ? 0.08 : 0.25,
      ...(presetPatch ?? {}),
      ...matPatch,
    };
    const mesh = new THREE.Mesh(
      evaluated.geometry,
      new THREE.MeshPhysicalMaterial({
        color: nextMat.color,
        roughness: nextMat.roughness,
        metalness: nextMat.metalness,
        vertexColors: evaluated.hasVertexColor,
      })
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    applyMaterialConfigToObject(mesh, nextMat, isSoftwareGl, maxAnisotropy, true);
    applyPostGeometryAndPaintSpecs(mesh, spec, nextMat, maxAnisotropy);
    return {
      object: mesh,
      defaultMat: nextMat,
      kind: 'custom_mesh',
      assetKey: 'geometry_nodes',
      hasCustomGeometry: true,
      geometryNodesConfig: resolvedCfg,
    };
  }

  // 3.8 Local imported 3D model (/models/*.glb|fbx|obj|gltf|stl|ply)
  if (
    typeof spec.assetKey === 'string' &&
    /^\/models\/(?:user\/)?[a-zA-Z0-9_-]{1,80}\.(glb|gltf|fbx|obj|stl|ply)$/i.test(
      spec.assetKey.trim()
    )
  ) {
    const grp = new THREE.Group();
    grp.name = spec.name || 'Model_3D';
    return {
      object: grp,
      defaultMat: { ...DEFAULT_MATERIAL_CONFIG },
      kind: 'imported',
      assetKey: spec.assetKey.trim(),
      hasCustomGeometry: false,
    };
  }

  // 4. Group container node
  if (spec.assetKey === 'group') {
    const grp = new THREE.Group();
    grp.name = spec.name || 'Grup 3D';
    return {
      object: grp,
      defaultMat: { ...DEFAULT_MATERIAL_CONFIG },
      kind: 'group',
      assetKey: 'group',
      hasCustomGeometry: false,
    };
  }

  // 5. Built-in catalog asset (fallback to 'box' if unknown key)
  const catalogMatch = BUILTIN_ASSET_CATALOG.find((c) => c.key === spec.assetKey);
  const resolvedKey = catalogMatch ? catalogMatch.key : 'box';
  const built = buildBuiltinObject(resolvedKey, isSoftwareGl, maxAnisotropy);
  const presetPatch = spec.materialPreset ? MATERIAL_PRESET_MAP[spec.materialPreset] : undefined;
  const matPatch = sanitizeMaterialPatch(spec.material);
  const nextMat: StudioMaterialConfig = {
    ...built.defaultMat,
    ...(presetPatch ?? {}),
    ...matPatch,
  };
  if ((presetPatch || Object.keys(matPatch).length > 0) && resolvedKey !== 'banner_2d') {
    applyMaterialConfigToObject(built.object, nextMat, isSoftwareGl, maxAnisotropy, true);
  }
  const hasCustomGeometry = applyPostGeometryAndPaintSpecs(
    built.object,
    spec,
    nextMat,
    maxAnisotropy
  );

  return {
    object: built.object,
    defaultMat: nextMat,
    kind: catalogMatch?.category ?? 'primitive',
    assetKey: resolvedKey,
    hasCustomGeometry,
  };
}

const AI_PROMPT_HISTORY_KEY = 'kinetix_ai_prompt_history_v1';
const AI_MODEL_PREF_KEY = 'kinetix_ai_model_pref_v1';
const AI_PROMPT_HISTORY_LIMIT = 100;
const AI_REQUEST_TIMEOUT_MS = 90000;

export function loadAiModelPreference(): AiModelPreference {
  try {
    const raw = window.localStorage.getItem(AI_MODEL_PREF_KEY);
    if (raw === 'auto' || raw === 'gemini_lite' || raw === 'free_alt') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'auto';
}

export function saveAiModelPreference(pref: AiModelPreference): void {
  try {
    window.localStorage.setItem(AI_MODEL_PREF_KEY, pref);
  } catch {
    // Ignore storage errors
  }
}

export function formatAiModelLabel(modelUsed?: string): string {
  if (!modelUsed) return '';
  if (modelUsed.startsWith('openai:')) return `OpenAI (${modelUsed.slice('openai:'.length)})`;
  if (modelUsed.startsWith('groq:')) return `Groq (${modelUsed.slice('groq:'.length)})`;
  if (modelUsed.startsWith('cerebras:')) return `Cerebras (${modelUsed.slice('cerebras:'.length)})`;
  if (modelUsed.startsWith('openrouter:')) return `OpenRouter Free`;
  return modelUsed;
}

export interface StoredAiPromptHistoryEntry {
  text: string;
  timestamp: number;
  scope?: AiActionScope;
}

export function loadAiPromptHistory(): StoredAiPromptHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(AI_PROMPT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is StoredAiPromptHistoryEntry =>
          Boolean(item) &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0 &&
          typeof item.timestamp === 'number'
      )
      .slice(-AI_PROMPT_HISTORY_LIMIT);
  } catch {
    return [];
  }
}

export function saveAiPromptHistoryEntry(
  text: string,
  scope?: AiActionScope,
  timestamp = Date.now()
): StoredAiPromptHistoryEntry[] {
  const clean = text.trim();
  if (!clean) return loadAiPromptHistory();
  const prev = loadAiPromptHistory().filter((entry) => entry.text.trim() !== clean);
  const next = [...prev, { text: clean, timestamp, ...(scope ? { scope } : {}) }].slice(
    -AI_PROMPT_HISTORY_LIMIT
  );
  try {
    window.localStorage.setItem(AI_PROMPT_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearAiPromptHistory(): void {
  try {
    window.localStorage.removeItem(AI_PROMPT_HISTORY_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface AiViewportImagePayload {
  mimeType: 'image/jpeg' | 'image/png';
  data: string;
}

export interface AiVisualVerifyResult {
  ok: boolean;
  issueSummary?: string;
  fixPlan?: AiScenePlan;
  hasRemainingDiagnostics?: boolean;
}

/**
 * Downscales and compresses a captured viewport data URL into a lightweight JPEG
 * suitable for fast multimodal vision calls without exceeding payload limits.
 */
export async function compressViewportSnapshotDataUrl(
  dataUrl: string | null | undefined,
  maxDim = 960,
  quality = 0.76
): Promise<AiViewportImagePayload | undefined> {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return undefined;
  }
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load error'));
      el.src = dataUrl;
    });
    const srcW = img.naturalWidth || img.width || 640;
    const srcH = img.naturalHeight || img.height || 360;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const dstW = Math.max(160, Math.round(srcW * scale));
    const dstH = Math.max(120, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, dstW, dstH);
    const jpegUrl = canvas.toDataURL('image/jpeg', quality);
    const base64 = jpegUrl.split(',')[1];
    if (!base64) return undefined;
    return { mimeType: 'image/jpeg', data: base64 };
  } catch {
    return undefined;
  }
}

export interface AiScenePlanResponseMeta {
  plan: AiScenePlan;
  modelUsed?: string;
  usedFallback?: boolean;
  plannedFirst?: boolean;
  referenceSources?: Array<{ title: string; uri: string }>;
  importedModels?: UserGlbAssetRecord[];
}

export async function requestAiScenePlanWithMeta(
  prompt: string,
  sceneContext: AiSceneContext,
  history: AiChatMessage[],
  actionScope: AiActionScope = 'auto',
  generationStyle: AiGenerationStyle = 'auto',
  viewportImage?: AiViewportImagePayload,
  modelPreference: AiModelPreference = loadAiModelPreference(),
  planFirst: boolean | 'auto' = 'auto',
  searchReferences: boolean | 'auto' = 'auto',
  searchOnlineGlb: boolean | 'auto' | 'off' = 'auto',
  specialty: AiSpecialtyMode = 'auto',
  isNewChat = false
): Promise<AiScenePlanResponseMeta> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), AI_REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch('/api/ai/director', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        prompt,
        sceneContext,
        actionScope,
        generationStyle,
        modelPreference,
        planFirst,
        searchReferences,
        searchOnlineGlb,
        specialty,
        isNewChat,
        ...(viewportImage ? { viewportImage } : {}),
        history: history
          .filter((m) => !m.error)
          .slice(-6)
          .map((m) => ({ role: m.role, text: m.text })),
      }),
    });

    const rawBody = await res.text().catch(() => '');
    let data: Record<string, unknown> | null = null;
    if (rawBody.trim()) {
      try {
        const parsed = JSON.parse(rawBody);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          data = parsed as Record<string, unknown>;
        }
      } catch {
        data = null;
      }
    }

    if (!res.ok) {
      const serverErr = typeof data?.error === 'string' && data.error.trim() ? data.error.trim() : '';
      throw new Error(serverErr || `Permintaan AI gagal (HTTP ${res.status}).`);
    }

    if (!data) {
      const looksLikeHtml = /^\s*</.test(rawBody);
      throw new Error(
        looksLikeHtml
          ? 'Server sedang memuat ulang atau mengembalikan halaman HTML. Silakan klik Coba Lagi.'
          : 'Respons server AI kosong atau terputus. Silakan klik Coba Lagi.'
      );
    }

    const planCandidate =
      data.plan && typeof data.plan === 'object' && !Array.isArray(data.plan)
        ? data.plan
        : typeof data.mode === 'string'
        ? data
        : null;

    if (!planCandidate) {
      const serverErr = typeof data.error === 'string' && data.error.trim() ? data.error.trim() : '';
      throw new Error(serverErr || 'Format respons AI tidak valid.');
    }

    const resolvedData = {
      ...data,
      plan: planCandidate,
    } as {
      plan: AiScenePlan;
      modelUsed?: string;
      usedFallback?: boolean;
      plannedFirst?: boolean;
      referenceSources?: unknown;
      importedModels?: unknown;
    };
    const rawSources = Array.isArray(resolvedData.referenceSources) ? resolvedData.referenceSources : [];
    const referenceSources = rawSources
      .filter(
        (s: unknown): s is { title: string; uri: string } =>
          Boolean(s) &&
          typeof s === 'object' &&
          typeof (s as { uri?: unknown }).uri === 'string' &&
          /^https?:\/\//i.test((s as { uri: string }).uri)
      )
      .map((s: { title: string; uri: string }) => ({
        title: typeof s.title === 'string' && s.title.trim() ? s.title.trim() : s.uri,
        uri: s.uri,
      }))
      .slice(0, 5);
    const importedModels = Array.isArray(resolvedData.importedModels)
      ? (resolvedData.importedModels as UserGlbAssetRecord[])
      : undefined;
    return {
      plan: resolvedData.plan,
      modelUsed: typeof resolvedData.modelUsed === 'string' ? resolvedData.modelUsed : undefined,
      usedFallback: Boolean(resolvedData.usedFallback),
      plannedFirst: Boolean(resolvedData.plannedFirst),
      referenceSources: referenceSources.length > 0 ? referenceSources : undefined,
      importedModels: importedModels && importedModels.length > 0 ? importedModels : undefined,
    };
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Permintaan AI timeout (melebihi 90 detik). Klik Coba Lagi untuk mengulang.');
    }
    if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
      throw new Error('Koneksi ke server AI gagal atau terputus. Periksa koneksi lalu klik Coba Lagi.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function requestAiScenePlan(
  prompt: string,
  sceneContext: AiSceneContext,
  history: AiChatMessage[],
  actionScope: AiActionScope = 'auto',
  generationStyle: AiGenerationStyle = 'auto',
  viewportImage?: AiViewportImagePayload,
  modelPreference: AiModelPreference = loadAiModelPreference()
): Promise<AiScenePlan> {
  const res = await requestAiScenePlanWithMeta(
    prompt,
    sceneContext,
    history,
    actionScope,
    generationStyle,
    viewportImage,
    modelPreference
  );
  return res.plan;
}

export async function verifyAiScenePlan(params: {
  prompt: string;
  sceneContext: AiSceneContext;
  viewportImage?: AiViewportImagePayload;
  extraViewportImages?: AiViewportImagePayload[];
  diagnostics?: Array<{ severity: string; code: string; nodeName?: string; message: string }>;
  previousScriptCode?: string;
  preferFreeModel?: boolean;
  repairRound?: number;
  previousIssues?: string[];
}): Promise<AiVisualVerifyResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch('/api/ai/director/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      return { ok: true };
    }
    const data = (await res.json().catch(() => ({}))) as Partial<AiVisualVerifyResult>;
    if (data && data.ok === false && data.fixPlan && typeof data.fixPlan === 'object') {
      return {
        ok: false,
        issueSummary: typeof data.issueSummary === 'string' ? data.issueSummary : undefined,
        fixPlan: data.fixPlan,
      };
    }
    return {
      ok: true,
      hasRemainingDiagnostics: Boolean(data?.hasRemainingDiagnostics),
    };
  } catch {
    return { ok: true };
  } finally {
    window.clearTimeout(timeoutId);
  }
}
