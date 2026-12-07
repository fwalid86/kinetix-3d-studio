import * as THREE from 'three';
import {
  BlenderWorkspaceId,
  CameraViewMode,
  EditSubMode,
  EnvironmentPreset,
  SceneNodeMeta,
  ScreenPreviewId,
  StudioMode,
  TransformMode,
  Vec3Tuple,
} from '../types/studio';
import {
  AiSceneContext,
  AiSceneContextKeyframeSummary,
  AiSceneContextNode,
  AiSceneContextSubPart,
  AiSpatialBoundsSummary,
  AiStoryboardSceneObjectSummary,
  AiStoryboardSceneSummary,
} from '../types/aiDirector';
import { SerializedProjectNode, StoryboardSceneRecord } from './projectStorage';
import { BUILTIN_ASSET_METRICS } from './assetMetrics';
import { computeObjectWorldBounds, listAvailableObjectSockets } from './spatialPlacement';
import { getObjectLocalBounds } from './realisticModels';

const round3 = (n: number): number => Number((Number.isFinite(n) ? n : 0).toFixed(3));

const roundVec3 = (v: Vec3Tuple): Vec3Tuple => [round3(v[0]), round3(v[1]), round3(v[2])];

function computeBoxFromLocalCorners(
  minL: Vec3Tuple,
  maxL: Vec3Tuple,
  worldMat: THREE.Matrix4
): AiSpatialBoundsSummary {
  const box = new THREE.Box3();
  const pt = new THREE.Vector3();
  for (let ix = 0; ix < 2; ix++) {
    const x = ix === 0 ? minL[0] : maxL[0];
    for (let iy = 0; iy < 2; iy++) {
      const y = iy === 0 ? minL[1] : maxL[1];
      for (let iz = 0; iz < 2; iz++) {
        const z = iz === 0 ? minL[2] : maxL[2];
        pt.set(x, y, z).applyMatrix4(worldMat);
        box.expandByPoint(pt);
      }
    }
  }
  const c = new THREE.Vector3();
  const s = new THREE.Vector3();
  box.getCenter(c);
  box.getSize(s);
  return {
    min: [round3(box.min.x), round3(box.min.y), round3(box.min.z)],
    max: [round3(box.max.x), round3(box.max.y), round3(box.max.z)],
    center: [round3(c.x), round3(c.y), round3(c.z)],
    size: [round3(s.x), round3(s.y), round3(s.z)],
  };
}

function unionBoundsList(boundsList: AiSpatialBoundsSummary[]): AiSpatialBoundsSummary | undefined {
  if (boundsList.length === 0) return undefined;
  const box = new THREE.Box3();
  for (const b of boundsList) {
    box.expandByPoint(new THREE.Vector3(b.min[0], b.min[1], b.min[2]));
    box.expandByPoint(new THREE.Vector3(b.max[0], b.max[1], b.max[2]));
  }
  if (box.isEmpty()) return undefined;
  const c = new THREE.Vector3();
  const s = new THREE.Vector3();
  box.getCenter(c);
  box.getSize(s);
  return {
    min: [round3(box.min.x), round3(box.min.y), round3(box.min.z)],
    max: [round3(box.max.x), round3(box.max.y), round3(box.max.z)],
    center: [round3(c.x), round3(c.y), round3(c.z)],
    size: [round3(s.x), round3(s.y), round3(s.z)],
  };
}

function collectNamedSubParts(rootObj: THREE.Object3D): AiSceneContextSubPart[] {
  const parts: AiSceneContextSubPart[] = [];
  rootObj.updateWorldMatrix(true, true);
  const invRoot = rootObj.matrixWorld.clone().invert();
  const tmpLocalPos = new THREE.Vector3();
  const tmpWorldPos = new THREE.Vector3();
  const tmpMatLocal = new THREE.Matrix4();

  const walk = (cur: THREE.Object3D) => {
    if (parts.length >= 16) return;
    for (const ch of cur.children) {
      if (parts.length >= 16) break;
      if (ch.userData?.nodeId || ch.userData?.isHelperMesh) continue;

      if (ch.name && ch.name.trim()) {
        const wb = computeObjectWorldBounds(ch);
        ch.getWorldPosition(tmpWorldPos);
        tmpMatLocal.multiplyMatrices(invRoot, ch.matrixWorld);
        tmpLocalPos.setFromMatrixPosition(tmpMatLocal);
        parts.push({
          name: ch.name.trim().slice(0, 48),
          localPosition: [round3(tmpLocalPos.x), round3(tmpLocalPos.y), round3(tmpLocalPos.z)],
          worldPosition: [round3(tmpWorldPos.x), round3(tmpWorldPos.y), round3(tmpWorldPos.z)],
          size: wb.hasGeometry ? wb.size : [0, 0, 0],
        });
      }
      walk(ch);
    }
  };
  walk(rootObj);
  return parts;
}

function summarizeKeyframes(meta: SceneNodeMeta): AiSceneContextKeyframeSummary[] | undefined {
  if (!Array.isArray(meta.keyframes) || meta.keyframes.length === 0) return undefined;
  const sorted = [...meta.keyframes].sort((a, b) => a.time - b.time).slice(0, 16);
  return sorted.map((kf) => ({
    time: round3(kf.time),
    ...(kf.position ? { position: roundVec3(kf.position) } : {}),
    ...(kf.rotation ? { rotation: roundVec3(kf.rotation) } : {}),
    ...(kf.scale ? { scale: roundVec3(kf.scale) } : {}),
  }));
}

function computeMetaFallbackBounds(
  meta: SceneNodeMeta,
  worldMat: THREE.Matrix4,
  serializedParts?: SerializedProjectNode['serializedParts']
): AiSpatialBoundsSummary | undefined {
  if (serializedParts && serializedParts.length > 0) {
    const localBox = new THREE.Box3();
    let hasVerts = false;
    const partMat = new THREE.Matrix4();
    const partQ = new THREE.Quaternion();
    const pt = new THREE.Vector3();

    for (const p of serializedParts) {
      partQ.setFromEuler(new THREE.Euler(p.rotation[0], p.rotation[1], p.rotation[2], 'XYZ'));
      partMat.compose(
        new THREE.Vector3(p.position[0], p.position[1], p.position[2]),
        partQ,
        new THREE.Vector3(p.scale[0], p.scale[1], p.scale[2])
      );
      const arr = p.positions;
      for (let i = 0; i + 2 < arr.length; i += 3) {
        pt.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix4(partMat);
        localBox.expandByPoint(pt);
        hasVerts = true;
      }
    }
    if (hasVerts && !localBox.isEmpty()) {
      const minL: Vec3Tuple = [localBox.min.x, localBox.min.y, localBox.min.z];
      const maxL: Vec3Tuple = [localBox.max.x, localBox.max.y, localBox.max.z];
      return computeBoxFromLocalCorners(minL, maxL, worldMat);
    }
  }

  const metric = BUILTIN_ASSET_METRICS[meta.assetKey];
  if (metric && (metric.size[0] > 0 || metric.size[1] > 0 || metric.size[2] > 0)) {
    const pv = meta.pivotOffset ?? [0, 0, 0];
    const minL: Vec3Tuple = [
      metric.min[0] - pv[0],
      metric.min[1] - pv[1],
      metric.min[2] - pv[2],
    ];
    const maxL: Vec3Tuple = [
      metric.max[0] - pv[0],
      metric.max[1] - pv[1],
      metric.max[2] - pv[2],
    ];
    return computeBoxFromLocalCorners(minL, maxL, worldMat);
  }
  return undefined;
}

function buildSerializedWorldMatrices(
  items: SerializedProjectNode[]
): Map<string, THREE.Matrix4> {
  const itemById = new Map(items.map((it) => [it.meta.id, it.meta]));
  const memo = new Map<string, THREE.Matrix4>();
  const visiting = new Set<string>();

  const resolveWorld = (id: string): THREE.Matrix4 => {
    const existing = memo.get(id);
    if (existing) return existing;
    const meta = itemById.get(id);
    if (!meta || visiting.has(id)) return new THREE.Matrix4();
    visiting.add(id);

    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(meta.rotation[0], meta.rotation[1], meta.rotation[2], 'XYZ')
    );
    const localMat = new THREE.Matrix4().compose(
      new THREE.Vector3(meta.position[0], meta.position[1], meta.position[2]),
      q,
      new THREE.Vector3(meta.scale[0], meta.scale[1], meta.scale[2])
    );

    const worldMat =
      meta.parentId && itemById.has(meta.parentId)
        ? new THREE.Matrix4().multiplyMatrices(resolveWorld(meta.parentId), localMat)
        : localMat;

    visiting.delete(id);
    memo.set(id, worldMat);
    return worldMat;
  };

  for (const it of items) {
    resolveWorld(it.meta.id);
  }
  return memo;
}

export interface BuildProjectSpatialContextInput {
  projectTitle: string;
  duration: number;
  currentTime: number;
  environmentPreset: EnvironmentPreset;
  screenPreview: ScreenPreviewId;
  cameraViewMode: CameraViewMode;
  activeWorkspace?: BlenderWorkspaceId;
  studioMode?: StudioMode;
  editSubMode?: EditSubMode;
  transformMode?: TransformMode;
  compositingEnabled?: boolean;
  cursor3D: Vec3Tuple;
  selectedId: string | null;
  selectedIds?: string[];
  nodes: SceneNodeMeta[];
  getObject?: (id: string) => THREE.Object3D | undefined;
  sceneRoot?: THREE.Object3D | null;
  storyboardScenes?: StoryboardSceneRecord[];
  activeStoryboardSceneId?: string | null;
}

export function buildAiProjectSceneContext(
  input: BuildProjectSpatialContextInput
): AiSceneContext {
  input.sceneRoot?.updateMatrixWorld(true);

  const nodeNameById = new Map(input.nodes.map((n) => [n.id, n.name]));
  const childrenByParentId = new Map<string, string[]>();
  for (const n of input.nodes) {
    if (n.parentId) {
      const arr = childrenByParentId.get(n.parentId) ?? [];
      arr.push(n.name);
      childrenByParentId.set(n.parentId, arr);
    }
  }

  const worldMatFallback = buildSerializedWorldMatrices(
    input.nodes.map((meta) => ({ meta }))
  );

  const activeBoundsList: AiSpatialBoundsSummary[] = [];
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const tmpScale = new THREE.Vector3();

  const contextNodes: AiSceneContextNode[] = input.nodes.map((n) => {
    const obj = input.getObject?.(n.id);
    const wb = obj ? computeObjectWorldBounds(obj) : null;
    const lb = obj ? getObjectLocalBounds(obj) : null;

    let worldPosition: Vec3Tuple;
    let worldRotation: Vec3Tuple | undefined;
    let worldScale: Vec3Tuple | undefined;
    let worldBounds: AiSpatialBoundsSummary | undefined;

    if (obj) {
      obj.updateWorldMatrix(true, true);
      obj.matrixWorld.decompose(tmpPos, tmpQuat, tmpScale);
      tmpEuler.setFromQuaternion(tmpQuat, 'XYZ');
      worldPosition = wb ? wb.worldPosition : [round3(tmpPos.x), round3(tmpPos.y), round3(tmpPos.z)];
      worldRotation = [round3(tmpEuler.x), round3(tmpEuler.y), round3(tmpEuler.z)];
      worldScale = [round3(tmpScale.x), round3(tmpScale.y), round3(tmpScale.z)];
      if (wb && wb.hasGeometry) {
        worldBounds = {
          min: wb.min,
          max: wb.max,
          center: wb.center,
          size: wb.size,
        };
      } else {
        worldBounds = computeMetaFallbackBounds(n, obj.matrixWorld);
      }
    } else {
      const fallbackMat = worldMatFallback.get(n.id) ?? new THREE.Matrix4();
      fallbackMat.decompose(tmpPos, tmpQuat, tmpScale);
      tmpEuler.setFromQuaternion(tmpQuat, 'XYZ');
      worldPosition = [round3(tmpPos.x), round3(tmpPos.y), round3(tmpPos.z)];
      worldRotation = [round3(tmpEuler.x), round3(tmpEuler.y), round3(tmpEuler.z)];
      worldScale = [round3(tmpScale.x), round3(tmpScale.y), round3(tmpScale.z)];
      worldBounds = computeMetaFallbackBounds(n, fallbackMat);
    }

    if (n.visible && worldBounds && (worldBounds.size[0] > 0 || worldBounds.size[1] > 0 || worldBounds.size[2] > 0)) {
      activeBoundsList.push(worldBounds);
    }

    let localBounds: AiSpatialBoundsSummary | undefined;
    if (lb) {
      localBounds = {
        min: [round3(lb.min[0]), round3(lb.min[1]), round3(lb.min[2])],
        max: [round3(lb.max[0]), round3(lb.max[1]), round3(lb.max[2])],
        center: [round3(lb.center[0]), round3(lb.center[1]), round3(lb.center[2])],
        size: [
          round3(lb.max[0] - lb.min[0]),
          round3(lb.max[1] - lb.min[1]),
          round3(lb.max[2] - lb.min[2]),
        ],
      };
    } else {
      const metric = BUILTIN_ASSET_METRICS[n.assetKey];
      if (metric) {
        const pv = n.pivotOffset ?? [0, 0, 0];
        localBounds = {
          min: [round3(metric.min[0] - pv[0]), round3(metric.min[1] - pv[1]), round3(metric.min[2] - pv[2])],
          max: [round3(metric.max[0] - pv[0]), round3(metric.max[1] - pv[1]), round3(metric.max[2] - pv[2])],
          center: [
            round3((metric.min[0] + metric.max[0]) * 0.5 - pv[0]),
            round3((metric.min[1] + metric.max[1]) * 0.5 - pv[1]),
            round3((metric.min[2] + metric.max[2]) * 0.5 - pv[2]),
          ],
          size: metric.size,
        };
      }
    }

    const subParts = obj ? collectNamedSubParts(obj) : [];
    const sockets = obj ? listAvailableObjectSockets(obj) : [];
    const keyframes = summarizeKeyframes(n);
    const childrenNames = childrenByParentId.get(n.id);

    return {
      id: n.id,
      name: n.name,
      kind: n.kind,
      assetKey: n.assetKey,
      ...(n.parentId
        ? {
            parentId: n.parentId,
            parentName: nodeNameById.get(n.parentId),
            ...(n.parentSocket ? { parentSocket: n.parentSocket } : {}),
          }
        : {}),
      ...(sockets.length > 0 ? { sockets } : {}),
      ...(childrenNames && childrenNames.length > 0 ? { childrenNames } : {}),
      ...(n.lookAtTargetId
        ? {
            lookAtTargetId: n.lookAtTargetId,
            lookAtTargetName: nodeNameById.get(n.lookAtTargetId),
          }
        : {}),
      visible: n.visible,
      ...(n.locked ? { locked: true } : {}),
      position: roundVec3(n.position),
      worldPosition,
      ...(localBounds ? { localBounds } : {}),
      ...(worldBounds ? { worldBounds } : {}),
      ...(n.pivotOffset ? { pivotOffset: roundVec3(n.pivotOffset) } : {}),
      rotation: roundVec3(n.rotation),
      worldRotation,
      scale: roundVec3(n.scale),
      worldScale,
      color: n.material.color,
      keyframeCount: n.keyframes.length,
      ...(keyframes ? { keyframes } : {}),
      ...(subParts.length > 0 ? { subParts } : {}),
      ...(n.cameraTarget ? { cameraTarget: roundVec3(n.cameraTarget) } : {}),
      ...(n.cameraFov !== undefined ? { cameraFov: round3(n.cameraFov) } : {}),
      ...(n.characterAction ? { characterAction: n.characterAction } : {}),
      ...(n.characterSpeed !== undefined ? { characterSpeed: round3(n.characterSpeed) } : {}),
    };
  });

  const sceneBounds = unionBoundsList(activeBoundsList);

  let storyboardSummary: AiStoryboardSceneSummary[] | undefined;
  if (Array.isArray(input.storyboardScenes) && input.storyboardScenes.length > 0) {
    storyboardSummary = input.storyboardScenes.map((sc) => {
      const isActive = sc.id === input.activeStoryboardSceneId;
      if (isActive) {
        return {
          id: sc.id,
          title: sc.title,
          isActive: true,
          duration: input.duration,
          environmentPreset: input.environmentPreset,
          nodeCount: contextNodes.length,
          ...(sceneBounds ? { sceneBounds } : {}),
          nodes: contextNodes.map((cn): AiStoryboardSceneObjectSummary => ({
            id: cn.id,
            name: cn.name,
            kind: cn.kind,
            assetKey: cn.assetKey,
            ...(cn.parentName ? { parentName: cn.parentName } : {}),
            position: cn.position,
            worldPosition: cn.worldPosition ?? cn.position,
            rotation: cn.rotation,
            scale: cn.scale,
            ...(cn.worldBounds ? { worldBounds: cn.worldBounds } : {}),
            keyframeCount: cn.keyframeCount,
          })),
        };
      }

      const scNameById = new Map(sc.nodes.map((it) => [it.meta.id, it.meta.name]));
      const worldMats = buildSerializedWorldMatrices(sc.nodes);
      const scBoundsList: AiSpatialBoundsSummary[] = [];

      const scNodes: AiStoryboardSceneObjectSummary[] = sc.nodes.map((item) => {
        const m = item.meta;
        const wMat = worldMats.get(m.id) ?? new THREE.Matrix4();
        wMat.decompose(tmpPos, tmpQuat, tmpScale);
        const wPos: Vec3Tuple = [round3(tmpPos.x), round3(tmpPos.y), round3(tmpPos.z)];
        const wb = computeMetaFallbackBounds(m, wMat, item.serializedParts);
        if (m.visible && wb && (wb.size[0] > 0 || wb.size[1] > 0 || wb.size[2] > 0)) {
          scBoundsList.push(wb);
        }
        return {
          id: m.id,
          name: m.name,
          kind: m.kind,
          assetKey: m.assetKey,
          ...(m.parentId ? { parentName: scNameById.get(m.parentId) } : {}),
          position: roundVec3(m.position),
          worldPosition: wPos,
          rotation: roundVec3(m.rotation),
          scale: roundVec3(m.scale),
          ...(wb ? { worldBounds: wb } : {}),
          keyframeCount: m.keyframes.length,
        };
      });

      const scSceneBounds = unionBoundsList(scBoundsList);
      return {
        id: sc.id,
        title: sc.title,
        isActive: false,
        duration: sc.duration,
        environmentPreset: sc.environmentPreset,
        nodeCount: scNodes.length,
        ...(scSceneBounds ? { sceneBounds: scSceneBounds } : {}),
        nodes: scNodes,
      };
    });
  }

  return {
    projectTitle: input.projectTitle,
    duration: input.duration,
    currentTime: Number(input.currentTime.toFixed(2)),
    environmentPreset: input.environmentPreset,
    screenPreview: input.screenPreview,
    cameraViewMode: input.cameraViewMode,
    activeWorkspace: input.activeWorkspace,
    studioMode: input.studioMode,
    editSubMode: input.editSubMode,
    transformMode: input.transformMode,
    compositingEnabled: input.compositingEnabled,
    cursor3D: roundVec3(input.cursor3D),
    selectedId: input.selectedId,
    selectedIds: input.selectedIds,
    totalNodesCount: contextNodes.length,
    ...(sceneBounds ? { sceneBounds } : {}),
    nodes: contextNodes,
    ...(storyboardSummary ? { storyboardScenes: storyboardSummary } : {}),
  };
}
