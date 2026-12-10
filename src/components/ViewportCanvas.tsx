import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  AudioClip,
  CameraViewMode,
  CompositingConfig,
  EditSubMode,
  EnvironmentPreset,
  ObjectSocketId,
  OrbitPivotMode,
  SCREEN_PREVIEW_PRESETS,
  SceneEffectsConfig,
  SceneLightingConfig,
  SceneNodeMeta,
  ScreenPreviewId,
  SculptBrushMode,
  StudioMode,
  SubtitleConfig,
  SubtitleCue,
  TexturePaintBrushConfig,
  TransformMode,
  TransformSpace,
  Vec3Tuple,
  sanitizeLightingConfig,
} from '../types/studio';
import { evaluateNodeAtTime, buildMotionPathLine } from '../engine/animationEngine';
import { areFrameDimsEqual, isVec3Close } from '../engine/reactStateGuards';
import { applyCharacterRigAnimation } from '../engine/characterAnimation';
import {
  DEFAULT_CALLOUT_CONFIG,
  DEFAULT_COUNTER_CONFIG,
  DEFAULT_FLOW_ARROW_CONFIG,
  DEFAULT_PIE_CHART_CONFIG,
  updateAnimatedCounterAtTime,
  updateCallout3DTexture,
  updateFlowArrowAtTime,
  updatePieChart3DAtTime,
} from '../engine/explainerWidgets';
import {
  applyAnimatedMaterialOverrides,
  applyPivotDeltaToObject,
  getObjectLocalBounds,
} from '../engine/realisticModels';
import {
  computeLookAtOrbitLocalOffset,
  computeObjectDescendantPath,
  computeObjectLookAtWorldPoint,
  evaluateSceneLookAtConstraints,
  resolveObjectSocketGroup,
  worldPointToObjectLocalSurface,
} from '../engine/spatialPlacement';
import { updateRealisticTreeWind } from '../engine/realisticTree';
import { isExplainerStoryPropId, updateExplainerDynamicRig } from '../engine/explainerDioramas';
import { setSculptDemoHelpersVisible, updateSculptDemoRig } from '../engine/sculptDemoRig';
import { computeVoiceoverAmplitudeAtTime } from '../engine/proceduralSfx';
import {
  StageContactShadowHandle,
  StudioParticleHandle,
  computeCameraShakeOffset,
  createStageContactShadowPlane,
  createStudioParticleSystem,
  updateStageContactShadowPlane,
  updateStudioParticleSystem,
} from '../engine/sceneEffects';
import {
  EdgeCluster,
  GrabSculptSession,
  VertexCluster,
  applyGrabSculptDelta,
  applySculptBrush,
  createGrabSculptSession,
  findEditableMesh,
  getClusterIdsForFaces,
  getCoplanarQuadIndices,
  getUniqueEdges,
  getVertexClusters,
  subdivideLocalBrushArea,
  transformClusterGroup,
} from '../engine/modelerGeometry';
import { ExportFrameDriver } from '../engine/videoExporter';
import { createContactShadowTexture, createSkyDomeTexture } from '../engine/proceduralTextures';
import { collectOwnMeshes, ensureUvAttribute } from '../engine/uvEditorEngine';
import { fillPaintTexture, paintStrokeAtUv } from '../engine/texturePaintEngine';
import {
  createWebGLRendererWithFallback,
  disposeThreeSceneSubtree,
  isWebGLContextLost,
  probeWebGLCapabilities,
} from '../engine/webglContext';
import {
  MarqueeRectPx,
  MarqueeSelectMode,
  computeAdaptiveEditHandleSizes,
  isPointInNdcRect,
  isProjectedBoxInMarquee,
  mergeMultiSelectIds,
  normalizeMarqueeRect,
  screenRectToNdcBounds,
  segmentIntersectsRect2D,
} from '../engine/marqueeSelection';

export interface ViewportHandle {
  registerObject: (id: string, obj: THREE.Object3D, clips?: THREE.AnimationClip[]) => void;
  setObjectAnimations: (
    id: string,
    clips: THREE.AnimationClip[],
    options?: { clipName?: string; speed?: number; loop?: boolean }
  ) => void;
  updateObjectClipPlayback: (
    id: string,
    options?: { clipName?: string; speed?: number; loop?: boolean }
  ) => void;
  removeObject: (id: string) => void;
  setObjectParent: (
    childId: string,
    parentId: string | null,
    keepWorldTransform?: boolean,
    socket?: ObjectSocketId
  ) => { position: Vec3Tuple; rotation: Vec3Tuple; scale: Vec3Tuple } | null;
  shiftObjectPivotToWorld: (
    id: string,
    worldPoint: Vec3Tuple
  ) => { position: Vec3Tuple; pivotDelta: Vec3Tuple } | null;
  getObjectLocalBounds: (
    id: string
  ) => { min: Vec3Tuple; max: Vec3Tuple; center: Vec3Tuple } | null;
  convertWorldPointToNodeLocal: (id: string, worldPoint: Vec3Tuple) => Vec3Tuple | null;
  computeLookAtOrbitOffset: (nodeId: string, targetId: string) => Vec3Tuple | null;
  clearScene: () => void;
  getObject: (id: string) => THREE.Object3D | undefined;
  getObjectClips: (id: string) => THREE.AnimationClip[] | undefined;
  getAllSceneGroup: () => THREE.Group | null;
  focusObject: (id: string) => void;
  focusSelection: () => void;
  focusCursor3D: () => void;
  setOrbitTarget: (target: Vec3Tuple, frameDistance?: number | 'auto') => void;
  getOrbitTarget: () => Vec3Tuple;
  getSelectionWorldCenter: () => Vec3Tuple | null;
  setCameraPreset: (preset: 'perspective' | 'front' | 'top' | 'side' | 'cinematic') => void;
  refreshEditHandles: () => void;
  pushGeoSnapshot: (id: string) => void;
  captureMeshGeometry: (id: string) => THREE.BufferGeometry | null;
  restoreMeshGeometry: (id: string, geo: THREE.BufferGeometry) => boolean;
  undoGeo: (id: string) => boolean;
  redoGeo: (id: string) => boolean;
  selectAllSubElements: () => void;
  requestRender: () => void;
  applyLightingImmediate: (preset: EnvironmentPreset, cfg: SceneLightingConfig) => void;
  getExportDriver: (
    getOverride?: () => {
      nodes: SceneNodeMeta[];
      cameraViewMode: CameraViewMode;
      effectsConfig?: SceneEffectsConfig;
      audioClips?: AudioClip[];
    } | null
  ) => ExportFrameDriver | null;
  takePngSnapshot: () => void;
  captureCompositedDataUrl: () => Promise<string | null>;
  captureDiagnosticAngleDataUrl: (angle: 'top_iso' | 'side_alt' | 'front_34') => Promise<string | null>;
  getPreviewPixelSize: () => { width: number; height: number };
}

interface ViewportCanvasProps {
  nodes: SceneNodeMeta[];
  selectedId: string | null;
  selectedIds?: string[];
  studioMode: StudioMode;
  editSubMode: EditSubMode;
  transformMode: TransformMode;
  transformSpace?: TransformSpace;
  cameraViewMode: CameraViewMode;
  environmentPreset: EnvironmentPreset;
  lightingConfig: SceneLightingConfig;
  sculptBrush: SculptBrushMode;
  sculptRadius: number;
  sculptStrength: number;
  sculptDyntopo?: boolean;
  proportionalRadius: number;
  selectedFaceIndices: number[];
  selectedVertexIds: number[];
  selectQuad: boolean;
  mirrorX: boolean;
  snapGrid: boolean;
  polyDrawPoints: Vec3Tuple[];
  polyDrawElevation: number;
  showGrid: boolean;
  showMotionPath: boolean;
  screenPreview: ScreenPreviewId;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  loopPlayback: boolean;
  playbackSpeed: number;
  onTimeUpdate: (newTime: number) => void;
  onPlaybackStop: () => void;
  onSelectNode: (id: string | null, additive?: boolean) => void;
  onSelectNodes?: (ids: string[], mode: MarqueeSelectMode) => void;
  boxSelectMode?: boolean;
  onTransformCommit: (id: string, pos: Vec3Tuple, rot: Vec3Tuple, scale: Vec3Tuple) => void;
  onMultiTransformCommit?: (
    updates: Array<{ id: string; position: Vec3Tuple; rotation: Vec3Tuple; scale: Vec3Tuple }>
  ) => void;
  onDropAssetKey: (assetKey: string, worldPos: Vec3Tuple) => void;
  onDropExternalFiles: (files: FileList, worldPos: Vec3Tuple) => void;
  onFacesSelected: (faceIndices: number[]) => void;
  onVertexIdsSelected: (vertexIds: number[]) => void;
  onPolyPointAdd: (pt: Vec3Tuple) => void;
  onGeometryMutated: () => void;
  onGeoCommit?: (nodeId: string, prevGeometry: THREE.BufferGeometry, label: string) => void;
  cursor3D: Vec3Tuple;
  placeCursorMode: boolean;
  onSetCursor3D: (pos: Vec3Tuple) => void;
  orbitPivotMode?: OrbitPivotMode;
  placeOrbitPivotMode?: boolean;
  onOrbitPivotModeChange?: (mode: OrbitPivotMode) => void;
  onOrbitTargetChange?: (target: Vec3Tuple) => void;
  onPickOrbitPivotPoint?: (point: Vec3Tuple) => void;
  pickLookAtSurfaceMode?: boolean;
  onPickLookAtSurface?: (
    targetNodeId: string,
    localPoint: Vec3Tuple,
    meshPath?: number[]
  ) => void;
  onDirectorCameraMove?: (cameraNodeId: string, pos: Vec3Tuple, target: Vec3Tuple) => void;
  showSafeZone?: boolean;
  subtitles?: SubtitleCue[];
  subtitleConfig?: SubtitleConfig;
  audioClips?: AudioClip[];
  effectsConfig?: SceneEffectsConfig;
  stagedPoseNodeIds?: string[];
  stagedMaterialNodeIds?: string[];
  texturePaintActive?: boolean;
  texturePaintBrush?: TexturePaintBrushConfig;
  onTexturePaintMutated?: () => void;
  compositingConfig?: CompositingConfig;
  onWebGLInfo?: (isSoftwareGl: boolean, maxAniso: number) => void;
  onWebGLReinitialized?: () => void;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _quatA = new THREE.Quaternion();
const _mat4A = new THREE.Matrix4();
const _mat4B = new THREE.Matrix4();
const _colorSel = new THREE.Color('#22d3ee');
const _colorDef = new THREE.Color('#f59e0b');
const _colorEdgeDef = new THREE.Color('#94a3b8');
const _mouse = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export const ViewportCanvas = React.forwardRef<ViewportHandle, ViewportCanvasProps>(
  (
    {
      nodes,
      selectedId,
      selectedIds,
      studioMode,
      editSubMode,
      transformMode,
      transformSpace = 'world',
      cameraViewMode,
      environmentPreset,
      lightingConfig,
      sculptBrush,
      sculptRadius,
      sculptStrength,
      sculptDyntopo = false,
      proportionalRadius,
      selectedFaceIndices,
      selectedVertexIds,
      selectQuad,
      mirrorX,
      snapGrid,
      polyDrawPoints,
      polyDrawElevation,
      showGrid,
      showMotionPath,
      screenPreview,
      currentTime,
      duration,
      isPlaying,
      loopPlayback,
      playbackSpeed,
      onTimeUpdate,
      onPlaybackStop,
      onSelectNode,
      onSelectNodes,
      boxSelectMode = false,
      onTransformCommit,
      onMultiTransformCommit,
      onDropAssetKey,
      onDropExternalFiles,
      onFacesSelected,
      onVertexIdsSelected,
      onPolyPointAdd,
      onGeometryMutated,
      onGeoCommit,
      cursor3D,
      placeCursorMode,
      onSetCursor3D,
      orbitPivotMode = 'free',
      placeOrbitPivotMode = false,
      onOrbitPivotModeChange,
      onOrbitTargetChange,
      onPickOrbitPivotPoint,
      pickLookAtSurfaceMode = false,
      onPickLookAtSurface,
      onDirectorCameraMove,
      showSafeZone = false,
      subtitles = [],
      subtitleConfig,
      audioClips = [],
      effectsConfig,
      stagedPoseNodeIds = [],
      stagedMaterialNodeIds = [],
      texturePaintActive = false,
      texturePaintBrush,
      onTexturePaintMutated,
      compositingConfig,
      onWebGLInfo,
      onWebGLReinitialized,
    },
    ref
  ) => {
    const stageWrapperRef = useRef<HTMLDivElement>(null);
    const frameBoxRef = useRef<HTMLDivElement>(null);
    const canvasMountRef = useRef<HTMLDivElement>(null);

    const [isDragOver, setIsDragOver] = useState(false);
    const [marqueeUi, setMarqueeUi] = useState<{
      rect: MarqueeRectPx;
      mode: MarqueeSelectMode;
    } | null>(null);
    const [contextLost, setContextLost] = useState(false);
    const [webglInitError, setWebglInitError] = useState<string | null>(null);
    const [initRetryTick, setInitRetryTick] = useState(0);
    const [frameDims, setFrameDims] = useState<{ w: number; h: number }>({ w: 960, h: 600 });

    const engineRef = useRef<{
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      renderer: THREE.WebGLRenderer;
      controls: OrbitControls;
      transformControls: TransformControls;
      userRoot: THREE.Group;
      objectMap: Map<string, THREE.Object3D>;
      mixerMap: Map<string, THREE.AnimationMixer>;
      clipsMap: Map<string, THREE.AnimationClip[]>;
      undoMap: Map<string, THREE.BufferGeometry[]>;
      redoMap: Map<string, THREE.BufferGeometry[]>;
      gridHelper: THREE.GridHelper;
      axesHelper: THREE.AxesHelper;
      objectPivotAxes: THREE.AxesHelper;
      motionPathGroup: THREE.Group;
      editOverlayGroup: THREE.Group;
      polyOverlayGroup: THREE.Group;
      cursor3DGroup: THREE.Group;
      orbitPivotGroup: THREE.Group;
      lookAtHelperGroup: THREE.Group;
      lookAtLine: THREE.Line;
      lookAtPin: THREE.Group;
      selectionOverlayGroup: THREE.Group;
      vertexProxy: THREE.Object3D;
      multiProxy: THREE.Object3D;
      sculptRing: THREE.Mesh;
      clusters: VertexCluster[];
      edges: EdgeCluster[];
      activeClusterIds: number[];
      dragStartBasePositions: THREE.Vector3[];
      dragStartPivotLocal: THREE.Vector3;
      dragStartProxyMatInv: THREE.Matrix4;
      isDraggingSubObj: boolean;
      pendingGeoCommit: {
        nodeId: string;
        prevGeo: THREE.BufferGeometry;
        label: string;
        dirty: boolean;
      } | null;
      isDraggingMultiObj: boolean;
      multiDragStartProxyMatInv: THREE.Matrix4;
      multiDragStartProxyPos: THREE.Vector3;
      multiDragStartProxyQuatInv: THREE.Quaternion;
      multiDragStartProxyScale: THREE.Vector3;
      multiDragStartObjects: Array<{
        id: string;
        obj: THREE.Object3D;
        startWorldMatrix: THREE.Matrix4;
        startWorldPos: THREE.Vector3;
        startWorldQuat: THREE.Quaternion;
        startLocalScale: THREE.Vector3;
        parentWorldInv: THREE.Matrix4;
        parentWorldQuatInv: THREE.Quaternion;
      }>;
      floor: THREE.Mesh;
      skyDome: THREE.Mesh;
      hemi: THREE.HemisphereLight;
      keyLight: THREE.DirectionalLight;
      rimLight: THREE.DirectionalLight;
      softbox: THREE.RectAreaLight | null;
      contactShadowPlane: THREE.Mesh;
      stageContactShadow: StageContactShadowHandle;
      particles: StudioParticleHandle;
      isSoftwareGl: boolean;
      maxAniso: number;
      requestRender: () => void;
      isExporting: boolean;
    } | null>(null);

    const effectiveSelectedIds = selectedIds ?? (selectedId ? [selectedId] : []);

    const propsRef = useRef({
      nodes,
      selectedId,
      selectedIds: effectiveSelectedIds,
      studioMode,
      editSubMode,
      transformMode,
      transformSpace,
      cameraViewMode,
      sculptBrush,
      sculptRadius,
      sculptStrength,
      sculptDyntopo,
      proportionalRadius,
      selectedFaceIndices,
      selectedVertexIds,
      selectQuad,
      mirrorX,
      snapGrid,
      polyDrawPoints,
      polyDrawElevation,
      currentTime,
      duration,
      isPlaying,
      loopPlayback,
      playbackSpeed,
      onTimeUpdate,
      onPlaybackStop,
      onSelectNode,
      onSelectNodes,
      boxSelectMode,
      onTransformCommit,
      onMultiTransformCommit,
      onDropAssetKey,
      onDropExternalFiles,
      onFacesSelected,
      onVertexIdsSelected,
      onPolyPointAdd,
      onGeometryMutated,
      onGeoCommit,
      cursor3D,
      placeCursorMode,
      onSetCursor3D,
      orbitPivotMode,
      placeOrbitPivotMode,
      onOrbitPivotModeChange,
      onOrbitTargetChange,
      onPickOrbitPivotPoint,
      pickLookAtSurfaceMode,
      onPickLookAtSurface,
      onDirectorCameraMove,
      audioClips,
      effectsConfig,
      texturePaintActive,
      texturePaintBrush,
      onTexturePaintMutated,
      compositingConfig,
      onWebGLReinitialized,
    });
    propsRef.current = {
      nodes,
      selectedId,
      selectedIds: effectiveSelectedIds,
      studioMode,
      editSubMode,
      transformMode,
      transformSpace,
      cameraViewMode,
      sculptBrush,
      sculptRadius,
      sculptStrength,
      sculptDyntopo,
      proportionalRadius,
      selectedFaceIndices,
      selectedVertexIds,
      selectQuad,
      mirrorX,
      snapGrid,
      polyDrawPoints,
      polyDrawElevation,
      currentTime,
      duration,
      isPlaying,
      loopPlayback,
      playbackSpeed,
      onTimeUpdate,
      onPlaybackStop,
      onSelectNode,
      onSelectNodes,
      boxSelectMode,
      onTransformCommit,
      onMultiTransformCommit,
      onDropAssetKey,
      onDropExternalFiles,
      onFacesSelected,
      onVertexIdsSelected,
      onPolyPointAdd,
      onGeometryMutated,
      onGeoCommit,
      cursor3D,
      placeCursorMode,
      onSetCursor3D,
      orbitPivotMode,
      placeOrbitPivotMode,
      onOrbitPivotModeChange,
      onOrbitTargetChange,
      onPickOrbitPivotPoint,
      pickLookAtSurfaceMode,
      onPickLookAtSurface,
      onDirectorCameraMove,
      audioClips,
      effectsConfig,
      texturePaintActive,
      texturePaintBrush,
      onTexturePaintMutated,
      compositingConfig,
      onWebGLReinitialized,
    };

    const isUserMovingDirectorRef = useRef(false);
    const directorSyncTimerRef = useRef<number | null>(null);
    const isUserOrbitingRef = useRef(false);
    const orbitStartTargetRef = useRef(new THREE.Vector3(0, 0.9, 0));
    const pivotFlashUntilRef = useRef(0);
    const pivotFlashTimerRef = useRef<number | null>(null);
    const lastNotifiedTargetRef = useRef<Vec3Tuple>([0, 0.9, 0]);
    const wasGizmoDraggingRef = useRef(false);
    const gizmoDragEndAtRef = useRef(0);
    const cursorClickSuppressOrbitRef = useRef(false);
    const singleDragStartScaleSignRef = useRef<[number, number, number]>([1, 1, 1]);

    const isObjectEffectivelyVisible = (obj: THREE.Object3D, stopAt?: THREE.Object3D | null): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (!cur.visible) return false;
        if (cur.userData?.isHelperMesh || cur.userData?.isStudioHelper) return false;
        if (cur === stopAt) break;
        cur = cur.parent;
      }
      return true;
    };

    const clampScaleVectorSafe = (scale: THREE.Vector3, signs?: [number, number, number]) => {
      const minMag = 0.02;
      const sx = signs ? signs[0] : scale.x < 0 ? -1 : 1;
      const sy = signs ? signs[1] : scale.y < 0 ? -1 : 1;
      const sz = signs ? signs[2] : scale.z < 0 ? -1 : 1;
      if (Math.abs(scale.x) < minMag || (signs && scale.x * sx <= 0)) scale.x = sx * minMag;
      if (Math.abs(scale.y) < minMag || (signs && scale.y * sy <= 0)) scale.y = sy * minMag;
      if (Math.abs(scale.z) < minMag || (signs && scale.z * sz <= 0)) scale.z = sz * minMag;
    };

    const notifyOrbitTarget = (override?: Vec3Tuple) => {
      const eng = engineRef.current;
      if (!eng) return;
      const t: Vec3Tuple = override ?? [
        Number(eng.controls.target.x.toFixed(3)),
        Number(eng.controls.target.y.toFixed(3)),
        Number(eng.controls.target.z.toFixed(3)),
      ];
      const prev = lastNotifiedTargetRef.current;
      if (
        Math.abs(t[0] - prev[0]) > 0.002 ||
        Math.abs(t[1] - prev[1]) > 0.002 ||
        Math.abs(t[2] - prev[2]) > 0.002
      ) {
        lastNotifiedTargetRef.current = t;
        propsRef.current.onOrbitTargetChange?.(t);
      }
    };

    const computeSelectionCenterVec = (): THREE.Vector3 | null => {
      const eng = engineRef.current;
      if (!eng) return null;
      const p = propsRef.current;
      if (p.studioMode === 'model_edit' && p.selectedId && eng.activeClusterIds.length > 0) {
        const mesh = findEditableMesh(eng.objectMap.get(p.selectedId) ?? null);
        if (mesh) {
          mesh.updateWorldMatrix(true, false);
          const localBox = new THREE.Box3();
          for (const cid of eng.activeClusterIds) {
            if (eng.clusters[cid]) localBox.expandByPoint(eng.clusters[cid].position);
          }
          if (!localBox.isEmpty()) {
            const centroid = localBox.getCenter(new THREE.Vector3());
            centroid.applyMatrix4(mesh.matrixWorld);
            return centroid;
          }
        }
      }
      if (p.selectedIds.length === 0) return null;
      eng.userRoot.updateMatrixWorld(true);
      const box = new THREE.Box3();
      let hasAny = false;
      const fallback = new THREE.Vector3();
      let fallbackCount = 0;
      for (const id of p.selectedIds) {
        const obj = eng.objectMap.get(id);
        if (!obj) continue;
        obj.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(obj);
        if (!b.isEmpty()) {
          box.union(b);
          hasAny = true;
        } else {
          obj.getWorldPosition(_vec3B);
          fallback.add(_vec3B);
          fallbackCount++;
        }
      }
      if (hasAny) return box.getCenter(new THREE.Vector3());
      if (fallbackCount > 0) return fallback.divideScalar(fallbackCount);
      return null;
    };

    const flashOrbitPivotMarker = (ms = 1400) => {
      pivotFlashUntilRef.current = performance.now() + ms;
      if (pivotFlashTimerRef.current !== null) {
        window.clearTimeout(pivotFlashTimerRef.current);
      }
      pivotFlashTimerRef.current = window.setTimeout(() => {
        pivotFlashTimerRef.current = null;
        engineRef.current?.requestRender();
      }, ms + 60);
    };

    const pushGeoSnapshotInternal = (id: string) => {
      const eng = engineRef.current;
      if (!eng) return;
      const mesh = findEditableMesh(eng.objectMap.get(id) ?? null);
      if (!mesh) return;
      const stack = eng.undoMap.get(id) ?? [];
      stack.push(mesh.geometry.clone());
      if (stack.length > 25) {
        const dropped = stack.shift();
        dropped?.dispose();
      }
      eng.undoMap.set(id, stack);
      const redo = eng.redoMap.get(id);
      if (redo) {
        redo.forEach((g) => g.dispose());
        eng.redoMap.set(id, []);
      }
    };

    const clearGroupChildren = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        const ch = grp.children[0];
        grp.remove(ch);
        if ((ch as THREE.Mesh).geometry) (ch as THREE.Mesh).geometry.dispose();
        const mat = (ch as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      }
    };

    const rebuildPolyOverlay = () => {
      const eng = engineRef.current;
      if (!eng) return;
      clearGroupChildren(eng.polyOverlayGroup);

      const { studioMode: mode, polyDrawPoints: pts, polyDrawElevation: elev } = propsRef.current;
      if (mode !== 'poly_draw') return;

      // Elevation reference guide grid ring
      if (Math.abs(elev) > 0.01) {
        const planeGuide = new THREE.GridHelper(14, 14, '#38bdf8', '#1e293b');
        planeGuide.position.y = elev;
        (planeGuide.material as THREE.Material).transparent = true;
        (planeGuide.material as THREE.Material).opacity = 0.25;
        eng.polyOverlayGroup.add(planeGuide);
      }

      if (pts.length === 0) return;

      const vecs = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const sphereGeo = new THREE.SphereGeometry(0.06, 12, 12);
      const sphereMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
      const inst = new THREE.InstancedMesh(sphereGeo, sphereMat, vecs.length);
      const dummy = new THREE.Object3D();
      vecs.forEach((v, i) => {
        dummy.position.copy(v);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, i === 0 ? _colorSel : _colorDef);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.frustumCulled = false;
      eng.polyOverlayGroup.add(inst);

      if (vecs.length >= 2) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(vecs);
        const lineMat = new THREE.LineBasicMaterial({ color: '#38bdf8' });
        eng.polyOverlayGroup.add(new THREE.Line(lineGeo, lineMat));
      }
    };

    const syncSubObjGizmo = () => {
      const eng = engineRef.current;
      if (!eng) return;
      const {
        studioMode: mode,
        editSubMode: subMode,
        transformMode: tMode,
        transformSpace: tSpace,
        selectedId: selId,
        selectedFaceIndices: selFaces,
        selectedVertexIds: selVerts,
      } = propsRef.current;

      if (mode !== 'model_edit' || !selId) {
        eng.activeClusterIds = [];
        return;
      }
      const mesh = findEditableMesh(eng.objectMap.get(selId) ?? null);
      if (!mesh) {
        eng.activeClusterIds = [];
        return;
      }

      let activeIds: number[] = [];
      if (subMode === 'face') {
        activeIds = getClusterIdsForFaces(mesh.geometry, eng.clusters, selFaces);
      } else {
        activeIds = selVerts.filter((id) => id >= 0 && id < eng.clusters.length);
      }
      eng.activeClusterIds = activeIds;

      if (activeIds.length > 0 && !eng.isDraggingSubObj) {
        const localBox = new THREE.Box3();
        activeIds.forEach((cid) => {
          if (eng.clusters[cid]) localBox.expandByPoint(eng.clusters[cid].position);
        });
        if (!localBox.isEmpty()) {
          localBox.getCenter(_vec3A);
        } else {
          _vec3A.set(0, 0, 0);
        }
        mesh.updateWorldMatrix(true, false);
        eng.vertexProxy.position.copy(_vec3A).applyMatrix4(mesh.matrixWorld);
        if (tSpace === 'normal') {
          const avgNormal = new THREE.Vector3();
          const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
          const normAttr = mesh.geometry.attributes.normal as THREE.BufferAttribute | undefined;
          const idxAttr = mesh.geometry.index;
          if (subMode === 'face' && selFaces.length > 0) {
            const a = new THREE.Vector3();
            const b = new THREE.Vector3();
            const c = new THREE.Vector3();
            const e1 = new THREE.Vector3();
            const e2 = new THREE.Vector3();
            const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
            for (const fIdx of selFaces) {
              if (fIdx < 0 || fIdx >= triCount) continue;
              const i0 = idxAttr ? idxAttr.getX(fIdx * 3) : fIdx * 3;
              const i1 = idxAttr ? idxAttr.getX(fIdx * 3 + 1) : fIdx * 3 + 1;
              const i2 = idxAttr ? idxAttr.getX(fIdx * 3 + 2) : fIdx * 3 + 2;
              a.fromBufferAttribute(posAttr, i0);
              b.fromBufferAttribute(posAttr, i1);
              c.fromBufferAttribute(posAttr, i2);
              e1.subVectors(b, a);
              e2.subVectors(c, a);
              avgNormal.add(e1.cross(e2));
            }
          } else if (normAttr) {
            for (const cid of activeIds) {
              const cl = eng.clusters[cid];
              if (!cl) continue;
              for (const vi of cl.indices) {
                avgNormal.x += normAttr.getX(vi);
                avgNormal.y += normAttr.getY(vi);
                avgNormal.z += normAttr.getZ(vi);
              }
            }
          }
          const nMat = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
          avgNormal.applyMatrix3(nMat);
          if (avgNormal.lengthSq() > 1e-8) {
            avgNormal.normalize();
            eng.vertexProxy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), avgNormal);
          } else {
            mesh.getWorldQuaternion(_quatA);
            eng.vertexProxy.quaternion.copy(_quatA);
          }
        } else if (tSpace === 'local') {
          mesh.getWorldQuaternion(_quatA);
          eng.vertexProxy.quaternion.copy(_quatA);
        } else {
          eng.vertexProxy.quaternion.identity();
        }
        eng.vertexProxy.scale.set(1, 1, 1);
        eng.vertexProxy.updateMatrixWorld();
        eng.transformControls.attach(eng.vertexProxy);
        eng.transformControls.setMode(tMode);
        eng.transformControls.setSpace(tSpace === 'world' ? 'world' : 'local');
      } else if (activeIds.length === 0) {
        if (eng.transformControls.object === eng.vertexProxy) {
          eng.transformControls.detach();
        }
      }
    };

    const rebuildEditHandles = () => {
      const eng = engineRef.current;
      if (!eng) return;

      clearGroupChildren(eng.editOverlayGroup);
      eng.clusters = [];
      eng.edges = [];

      const {
        studioMode: mode,
        editSubMode: subMode,
        selectedId: selId,
        selectedFaceIndices: selFaces,
        selectedVertexIds: selVerts,
      } = propsRef.current;

      if (mode !== 'model_edit' || !selId) return;

      const selectedObj = eng.objectMap.get(selId);
      const mesh = findEditableMesh(selectedObj ?? null);
      if (!mesh) return;

      mesh.updateWorldMatrix(true, false);
      mesh.geometry.computeBoundingSphere();
      const localRadius = mesh.geometry.boundingSphere?.radius ?? 1;
      const worldScale = _vec3A.setFromMatrixScale(mesh.matrixWorld);
      const maxScale = Math.max(
        Math.abs(worldScale.x),
        Math.abs(worldScale.y),
        Math.abs(worldScale.z),
        0.01
      );
      const sizes = computeAdaptiveEditHandleSizes(localRadius * maxScale);

      // 1. Subtle 1px Wireframe cage overlay
      const wireGeo = new THREE.WireframeGeometry(mesh.geometry);
      const wireMat = new THREE.LineBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: subMode === 'edge' ? sizes.cageOpacityEdge : sizes.cageOpacityDefault,
        depthWrite: false,
      });
      const wire = new THREE.LineSegments(wireGeo, wireMat);
      wire.applyMatrix4(mesh.matrixWorld);
      eng.editOverlayGroup.add(wire);

      const clusters = getVertexClusters(mesh.geometry);
      eng.clusters = clusters;

      // 2. Highlighted Face Overlay
      if (subMode === 'face' && selFaces.length > 0) {
        const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
        const idxAttr = mesh.geometry.index;
        const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
        const selVertsArr: number[] = [];
        selFaces.forEach((fIdx) => {
          if (fIdx < 0 || fIdx >= triCount) return;
          for (let k = 0; k < 3; k++) {
            const vi = idxAttr ? idxAttr.getX(fIdx * 3 + k) : fIdx * 3 + k;
            selVertsArr.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
          }
        });
        if (selVertsArr.length > 0) {
          const fGeo = new THREE.BufferGeometry();
          fGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(selVertsArr), 3));
          const fMat = new THREE.MeshBasicMaterial({
            color: '#f59e0b',
            transparent: true,
            opacity: 0.48,
            side: THREE.DoubleSide,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          });
          const fMesh = new THREE.Mesh(fGeo, fMat);
          fMesh.applyMatrix4(mesh.matrixWorld);
          eng.editOverlayGroup.add(fMesh);
        }
      }

      // 3. Slim Adaptive Vertex Handles
      if (subMode === 'vertex' && clusters.length > 0) {
        const selSet = new Set(selVerts);
        const cap = Math.min(clusters.length, 1600);
        const sphereGeo = new THREE.SphereGeometry(sizes.vertexRadius, 10, 10);
        const sphereMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
        const inst = new THREE.InstancedMesh(sphereGeo, sphereMat, cap);
        inst.userData.isVertexHandles = true;
        const dummy = new THREE.Object3D();
        for (let i = 0; i < cap; i++) {
          _vec3A.copy(clusters[i].position).applyMatrix4(mesh.matrixWorld);
          dummy.position.copy(_vec3A);
          dummy.scale.setScalar(selSet.has(i) ? sizes.vertexSelectedScale : 1);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          inst.setColorAt(i, selSet.has(i) ? _colorSel : _colorDef);
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
        inst.frustumCulled = false;
        eng.editOverlayGroup.add(inst);
      }

      // 4. Crisp 1px Edge Lines + Slim Highlight + Invisible Click Hit Proxy
      if (subMode === 'edge') {
        const edges = getUniqueEdges(mesh.geometry, clusters);
        eng.edges = edges;
        const selSet = new Set(selVerts);
        const cap = Math.min(edges.length, 1600);
        if (cap > 0) {
          const linePositions = new Float32Array(cap * 6);
          const lineColors = new Float32Array(cap * 6);
          const selectedEdges: number[] = [];

          for (let i = 0; i < cap; i++) {
            const e = edges[i];
            _vec3A.copy(e.posA).applyMatrix4(mesh.matrixWorld);
            _vec3B.copy(e.posB).applyMatrix4(mesh.matrixWorld);
            const off = i * 6;
            linePositions[off] = _vec3A.x;
            linePositions[off + 1] = _vec3A.y;
            linePositions[off + 2] = _vec3A.z;
            linePositions[off + 3] = _vec3B.x;
            linePositions[off + 4] = _vec3B.y;
            linePositions[off + 5] = _vec3B.z;

            const isEdgeSel = selSet.has(e.clusterA) && selSet.has(e.clusterB);
            if (isEdgeSel) selectedEdges.push(i);
            const c = isEdgeSel ? _colorSel : _colorEdgeDef;
            lineColors[off] = c.r;
            lineColors[off + 1] = c.g;
            lineColors[off + 2] = c.b;
            lineColors[off + 3] = c.r;
            lineColors[off + 4] = c.g;
            lineColors[off + 5] = c.b;
          }

          const lineGeo = new THREE.BufferGeometry();
          lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
          lineGeo.setAttribute('color', new THREE.BufferAttribute(lineColors, 3));
          const lineMat = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.92,
            depthWrite: false,
          });
          const edgeLines = new THREE.LineSegments(lineGeo, lineMat);
          edgeLines.frustumCulled = false;
          edgeLines.renderOrder = 2;
          eng.editOverlayGroup.add(edgeLines);

          if (selectedEdges.length > 0) {
            const selCylGeo = new THREE.CylinderGeometry(
              sizes.selectedEdgeRadius,
              sizes.selectedEdgeRadius,
              1,
              6
            );
            const selCylMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });
            const selInst = new THREE.InstancedMesh(selCylGeo, selCylMat, selectedEdges.length);
            const dummy = new THREE.Object3D();
            selectedEdges.forEach((edgeIdx, idx) => {
              const e = edges[edgeIdx];
              _vec3A.copy(e.posA).applyMatrix4(mesh.matrixWorld);
              _vec3B.copy(e.posB).applyMatrix4(mesh.matrixWorld);
              _vec3C.subVectors(_vec3B, _vec3A);
              const len = Math.max(0.001, _vec3C.length());
              dummy.position.addVectors(_vec3A, _vec3B).multiplyScalar(0.5);
              _vec3C.normalize();
              _quatA.setFromUnitVectors(_upAxis, _vec3C);
              dummy.quaternion.copy(_quatA);
              dummy.scale.set(1, len, 1);
              dummy.updateMatrix();
              selInst.setMatrixAt(idx, dummy.matrix);
            });
            selInst.instanceMatrix.needsUpdate = true;
            selInst.computeBoundingSphere();
            selInst.frustumCulled = false;
            selInst.renderOrder = 3;
            eng.editOverlayGroup.add(selInst);
          }

          // Invisible click hit collider so thin 1px edges remain effortless to click
          const hitCylGeo = new THREE.CylinderGeometry(
            sizes.edgeHitRadius,
            sizes.edgeHitRadius,
            1,
            6
          );
          const hitCylMat = new THREE.MeshBasicMaterial({
            transparent: true,
            opacity: 0,
            depthWrite: false,
            colorWrite: false,
          });
          const hitInst = new THREE.InstancedMesh(hitCylGeo, hitCylMat, cap);
          hitInst.userData.isEdgeHandles = true;
          const hitDummy = new THREE.Object3D();
          for (let i = 0; i < cap; i++) {
            const e = edges[i];
            _vec3A.copy(e.posA).applyMatrix4(mesh.matrixWorld);
            _vec3B.copy(e.posB).applyMatrix4(mesh.matrixWorld);
            _vec3C.subVectors(_vec3B, _vec3A);
            const len = Math.max(0.001, _vec3C.length());
            hitDummy.position.addVectors(_vec3A, _vec3B).multiplyScalar(0.5);
            _vec3C.normalize();
            _quatA.setFromUnitVectors(_upAxis, _vec3C);
            hitDummy.quaternion.copy(_quatA);
            hitDummy.scale.set(1, len, 1);
            hitDummy.updateMatrix();
            hitInst.setMatrixAt(i, hitDummy.matrix);
          }
          hitInst.instanceMatrix.needsUpdate = true;
          hitInst.computeBoundingSphere();
          hitInst.frustumCulled = false;
          hitInst.renderOrder = -1;
          eng.editOverlayGroup.add(hitInst);
        }
      }

      syncSubObjGizmo();
    };

    // Initialize WebGL once (or on explicit user retry)
    useEffect(() => {
      const mount = canvasMountRef.current;
      if (!mount) return;

      const caps = probeWebGLCapabilities(document);
      if (!caps.available) {
        setWebglInitError(
          caps.reason ??
            'WebGL context could not be created because the browser blocked or lost WebGL access.'
        );
        setContextLost(true);
        mount.innerHTML = '';
        return;
      }

      const isSoftwareGl = caps.isSoftwareGl;

      const rendererResult = createWebGLRendererWithFallback(
        (opts) => new THREE.WebGLRenderer(opts),
        isSoftwareGl
      );

      if (!rendererResult.renderer) {
        setWebglInitError(
          rendererResult.errorMessage ??
            'WebGL context could not be created because the browser blocked or lost WebGL access.'
        );
        setContextLost(true);
        mount.innerHTML = '';
        return;
      }

      const renderer = rendererResult.renderer;
      setWebglInitError(null);
      setContextLost(false);

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      mount.innerHTML = '';
      mount.appendChild(renderer.domElement);

      const maxAniso = Math.max(1, renderer.capabilities.getMaxAnisotropy());
      onWebGLInfo?.(isSoftwareGl, maxAniso);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0f1218');
      scene.fog = new THREE.FogExp2('#0f1218', 0.018);

      try {
        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
        pmremGenerator.dispose();
      } catch {
        // Ignore if WebGL context drops during PMREM bake
      }

      const hemi = new THREE.HemisphereLight('#bae6fd', '#1e293b', 0.65);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight('#fff5e6', 2.2);
      keyLight.position.set(7, 11, 7);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -9;
      keyLight.shadow.camera.right = 9;
      keyLight.shadow.camera.top = 9;
      keyLight.shadow.camera.bottom = -9;
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 30;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight('#60a5fa', 0.85);
      rimLight.position.set(-7, 6, -8);
      scene.add(rimLight);

      let softbox: THREE.RectAreaLight | null = null;
      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        softbox = new THREE.RectAreaLight('#ffffff', 0.85, 5, 3);
        softbox.position.set(-5, 5.5, 4);
        softbox.lookAt(0, 1, 0);
        scene.add(softbox);
      }

      const floorGeo = new THREE.PlaneGeometry(80, 80);
      const floorMat = new THREE.MeshStandardMaterial({
        color: '#12161e',
        roughness: 0.85,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.005;
      floor.receiveShadow = true;
      floor.userData.isStage = true;
      scene.add(floor);

      const skyDome = new THREE.Mesh(
        new THREE.SphereGeometry(210, 32, 20),
        new THREE.MeshBasicMaterial({
          map: createSkyDomeTexture('daylight'),
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
        })
      );
      skyDome.visible = false;
      skyDome.userData.isStage = true;
      scene.add(skyDome);

      const contactShadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(6, 6),
        new THREE.MeshBasicMaterial({
          map: createContactShadowTexture(),
          transparent: true,
          depthWrite: false,
          opacity: 0.42,
        })
      );
      contactShadowPlane.rotation.x = -Math.PI / 2;
      contactShadowPlane.position.y = 0.002;
      contactShadowPlane.userData.isStage = true;
      scene.add(contactShadowPlane);

      const stageContactShadow = createStageContactShadowPlane();
      scene.add(stageContactShadow.mesh);

      const particles = createStudioParticleSystem();
      scene.add(particles.points);

      const gridHelper = new THREE.GridHelper(32, 32, '#334155', '#1e2430');
      gridHelper.position.y = 0.004;
      scene.add(gridHelper);

      const axesHelper = new THREE.AxesHelper(1.5);
      axesHelper.position.y = 0.01;
      scene.add(axesHelper);

      const objectPivotAxes = new THREE.AxesHelper(1.0);
      objectPivotAxes.name = 'ObjectPivotAxesHelper';
      objectPivotAxes.userData.isHelperMesh = true;
      objectPivotAxes.userData.isStudioHelper = true;
      objectPivotAxes.renderOrder = 930;
      const objAxesMat = objectPivotAxes.material as THREE.LineBasicMaterial;
      objAxesMat.depthTest = false;
      objAxesMat.transparent = true;
      objAxesMat.opacity = 0.88;
      objectPivotAxes.visible = false;
      scene.add(objectPivotAxes);

      const userRoot = new THREE.Group();
      userRoot.name = 'UserSceneRoot';
      scene.add(userRoot);

      const motionPathGroup = new THREE.Group();
      scene.add(motionPathGroup);

      const editOverlayGroup = new THREE.Group();
      scene.add(editOverlayGroup);

      const polyOverlayGroup = new THREE.Group();
      scene.add(polyOverlayGroup);

      // Blender-style 3D Cursor (centered red & white ring + symmetric XYZ crosshair, depth-readable)
      const cursor3DGroup = new THREE.Group();
      cursor3DGroup.name = 'Blender3DCursor';
      cursor3DGroup.userData.isStudioHelper = true;
      const segsCount = 12;
      for (let i = 0; i < segsCount; i++) {
        const a0 = (i / segsCount) * Math.PI * 2;
        const arcLen = (Math.PI * 2) / segsCount;
        const ringSeg = new THREE.Mesh(
          new THREE.RingGeometry(0.24, 0.31, 6, 1, a0, arcLen),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#ef4444' : '#ffffff',
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.92,
            depthTest: false,
          })
        );
        ringSeg.rotation.x = -Math.PI / 2;
        ringSeg.renderOrder = 940;
        cursor3DGroup.add(ringSeg);
      }
      const crossPts = [
        new THREE.Vector3(-0.44, 0, 0),
        new THREE.Vector3(0.44, 0, 0),
        new THREE.Vector3(0, -0.44, 0),
        new THREE.Vector3(0, 0.44, 0),
        new THREE.Vector3(0, 0, -0.44),
        new THREE.Vector3(0, 0, 0.44),
      ];
      const crossGeo = new THREE.BufferGeometry().setFromPoints(crossPts);
      const crossLine = new THREE.LineSegments(
        crossGeo,
        new THREE.LineBasicMaterial({
          color: '#f8fafc',
          transparent: true,
          opacity: 0.92,
          depthTest: false,
        })
      );
      crossLine.renderOrder = 940;
      cursor3DGroup.add(crossLine);
      const cursorDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 10, 10),
        new THREE.MeshBasicMaterial({
          color: '#ef4444',
          transparent: true,
          opacity: 0.95,
          depthTest: false,
        })
      );
      cursorDot.renderOrder = 941;
      cursor3DGroup.add(cursorDot);
      cursor3DGroup.position.set(cursor3D[0], cursor3D[1], cursor3D[2]);
      scene.add(cursor3DGroup);

      // Blender-style Orbit Pivot Marker (cyan target ring + golden center dot + subtle axes)
      const orbitPivotGroup = new THREE.Group();
      orbitPivotGroup.name = 'OrbitPivotMarker';
      const pivotRingMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
      });
      const pivotRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.84, 28), pivotRingMat);
      pivotRing.rotation.x = -Math.PI / 2;
      pivotRing.renderOrder = 950;
      orbitPivotGroup.add(pivotRing);

      const pivotVertRing = new THREE.Mesh(
        new THREE.RingGeometry(0.68, 0.84, 28),
        new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.38,
          depthTest: false,
        })
      );
      pivotVertRing.renderOrder = 950;
      orbitPivotGroup.add(pivotVertRing);

      const pivotCrossPts = [
        new THREE.Vector3(-1.15, 0, 0),
        new THREE.Vector3(1.15, 0, 0),
        new THREE.Vector3(0, -0.95, 0),
        new THREE.Vector3(0, 0.95, 0),
        new THREE.Vector3(0, 0, -1.15),
        new THREE.Vector3(0, 0, 1.15),
      ];
      const pivotCross = new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(pivotCrossPts),
        new THREE.LineBasicMaterial({
          color: '#7dd3fc',
          transparent: true,
          opacity: 0.82,
          depthTest: false,
        })
      );
      pivotCross.renderOrder = 951;
      orbitPivotGroup.add(pivotCross);

      const pivotCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 12),
        new THREE.MeshBasicMaterial({
          color: '#f59e0b',
          transparent: true,
          opacity: 0.95,
          depthTest: false,
        })
      );
      pivotCore.renderOrder = 952;
      orbitPivotGroup.add(pivotCore);
      orbitPivotGroup.position.set(0, 0.9, 0);
      orbitPivotGroup.visible = false;
      scene.add(orbitPivotGroup);

      // LookAt Surface Aim Line & Reticle Marker (studio helper only, excluded from exports)
      const lookAtHelperGroup = new THREE.Group();
      lookAtHelperGroup.name = 'LookAtSurfaceHelper';
      lookAtHelperGroup.userData.isStudioHelper = true;
      const lookAtLineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, 1),
      ]);
      const lookAtLine = new THREE.Line(
        lookAtLineGeo,
        new THREE.LineBasicMaterial({
          color: '#22d3ee',
          transparent: true,
          opacity: 0.78,
          depthTest: false,
        })
      );
      lookAtLine.renderOrder = 945;
      lookAtHelperGroup.add(lookAtLine);

      const lookAtPin = new THREE.Group();
      const lookAtRing = new THREE.Mesh(
        new THREE.RingGeometry(0.11, 0.16, 20),
        new THREE.MeshBasicMaterial({
          color: '#22d3ee',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
          depthTest: false,
        })
      );
      lookAtRing.renderOrder = 946;
      lookAtPin.add(lookAtRing);
      const lookAtDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 10, 10),
        new THREE.MeshBasicMaterial({
          color: '#fbbf24',
          transparent: true,
          opacity: 0.96,
          depthTest: false,
        })
      );
      lookAtDot.renderOrder = 947;
      lookAtPin.add(lookAtDot);
      lookAtHelperGroup.add(lookAtPin);
      lookAtHelperGroup.visible = false;
      scene.add(lookAtHelperGroup);

      const selectionOverlayGroup = new THREE.Group();
      scene.add(selectionOverlayGroup);

      const vertexProxy = new THREE.Object3D();
      scene.add(vertexProxy);

      const multiProxy = new THREE.Object3D();
      scene.add(multiProxy);

      const sculptRing = new THREE.Mesh(
        new THREE.RingGeometry(0.92, 1.0, 32),
        new THREE.MeshBasicMaterial({ color: '#f59e0b', side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      sculptRing.visible = false;
      scene.add(sculptRing);

      const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
      camera.position.set(5.2, 3.6, 6.2);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.target.set(0, 0.9, 0);
      controls.minPolarAngle = 0.04;
      controls.maxPolarAngle = Math.PI * 0.85;
      controls.minDistance = 0.6;
      controls.maxDistance = 45;

      const transformControls = new TransformControls(camera, renderer.domElement);
      const tcHelper = transformControls.getHelper();
      scene.add(tcHelper);

      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let disposed = false;

      const afterDraw = (cb: () => void) => {
        if (disposed) return;
        const gl = renderer.getContext() as WebGL2RenderingContext | null;
        if (isWebGLContextLost(gl) || !gl || typeof gl.fenceSync !== 'function') {
          if (!isWebGLContextLost(gl) && !disposed) {
            frameId = window.setTimeout(cb, 80);
          } else {
            renderBusy = false;
          }
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed || isWebGLContextLost(gl)) {
            if (sync) {
              try {
                gl.deleteSync(sync);
              } catch {
                // ignore
              }
            }
            renderBusy = false;
            return;
          }
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const requestRender = () => {
        if (disposed || engineRef.current?.isExporting) return;
        const gl = renderer.getContext();
        if (isWebGLContextLost(gl)) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed || isWebGLContextLost(renderer.getContext())) {
            renderBusy = false;
            return;
          }
          renderDirty = false;
          controls.update();
          // Orient billboard explainer widgets smoothly toward active camera
          const curEng = engineRef.current;
          if (curEng) {
            const pProps = propsRef.current;
            const hasDirectorCam = pProps.nodes.some((n) => n.kind === 'camera');
            const isDirectorCam =
              pProps.cameraViewMode === 'director' &&
              hasDirectorCam &&
              pProps.studioMode === 'animate';
            const showPivotNow =
              !curEng.isExporting &&
              !isDirectorCam &&
              pProps.cameraViewMode === 'orbit' &&
              (pProps.orbitPivotMode !== 'free' ||
                Boolean(pProps.placeOrbitPivotMode) ||
                isUserOrbitingRef.current ||
                performance.now() < pivotFlashUntilRef.current);
            curEng.orbitPivotGroup.visible = showPivotNow;
            if (showPivotNow) {
              curEng.orbitPivotGroup.position.copy(controls.target);
              const camDist = camera.position.distanceTo(controls.target);
              curEng.orbitPivotGroup.scale.setScalar(
                Math.max(0.14, Math.min(3.2, camDist * 0.036))
              );
            }
            if (curEng.cursor3DGroup.visible) {
              const curDist = camera.position.distanceTo(curEng.cursor3DGroup.position);
              curEng.cursor3DGroup.scale.setScalar(
                Math.max(0.28, Math.min(2.6, curDist * 0.11))
              );
            }
            const selObjAxesTarget =
              !curEng.isExporting &&
              !isDirectorCam &&
              pProps.studioMode === 'animate' &&
              pProps.selectedIds.length === 1
                ? curEng.objectMap.get(pProps.selectedIds[0])
                : undefined;
            if (selObjAxesTarget && isObjectEffectivelyVisible(selObjAxesTarget, curEng.userRoot)) {
              selObjAxesTarget.updateMatrixWorld(true);
              selObjAxesTarget.getWorldPosition(curEng.objectPivotAxes.position);
              if (pProps.transformSpace !== 'world') {
                selObjAxesTarget.getWorldQuaternion(curEng.objectPivotAxes.quaternion);
              } else {
                curEng.objectPivotAxes.quaternion.identity();
              }
              const axDist = camera.position.distanceTo(curEng.objectPivotAxes.position);
              curEng.objectPivotAxes.scale.setScalar(
                Math.max(0.32, Math.min(2.8, axDist * 0.14))
              );
              curEng.objectPivotAxes.visible = true;
            } else {
              curEng.objectPivotAxes.visible = false;
            }
            const selLookAtNode =
              !curEng.isExporting &&
              !isDirectorCam &&
              pProps.studioMode === 'animate' &&
              pProps.selectedId
                ? pProps.nodes.find(
                    (n) =>
                      n.id === pProps.selectedId &&
                      Boolean(n.lookAtTargetId) &&
                      n.lookAtTargetId !== n.id
                  ) ??
                  pProps.nodes.find(
                    (n) =>
                      n.lookAtTargetId === pProps.selectedId &&
                      n.id !== pProps.selectedId
                  )
                : undefined;
            const selLookAtSrc = selLookAtNode ? curEng.objectMap.get(selLookAtNode.id) : undefined;
            const selLookAtTgt =
              selLookAtNode && selLookAtNode.lookAtTargetId
                ? curEng.objectMap.get(selLookAtNode.lookAtTargetId)
                : undefined;
            if (selLookAtNode && selLookAtSrc && selLookAtTgt) {
              curEng.userRoot.updateMatrixWorld(true);
              selLookAtSrc.getWorldPosition(_vec3B);
              computeObjectLookAtWorldPoint(
                selLookAtTgt,
                _vec3A,
                selLookAtNode.lookAtTargetLocalPoint,
                selLookAtNode.lookAtTargetMeshPath,
                {
                  surfaceMode: selLookAtNode.lookAtSurfaceMode,
                  observerWorldPos: _vec3B,
                }
              );
              const linePosAttr = curEng.lookAtLine.geometry.getAttribute(
                'position'
              ) as THREE.BufferAttribute;
              linePosAttr.setXYZ(0, _vec3B.x, _vec3B.y, _vec3B.z);
              linePosAttr.setXYZ(1, _vec3A.x, _vec3A.y, _vec3A.z);
              linePosAttr.needsUpdate = true;
              curEng.lookAtLine.geometry.computeBoundingSphere();
              curEng.lookAtPin.position.copy(_vec3A);
              curEng.lookAtPin.quaternion.copy(camera.quaternion);
              const pinDist = camera.position.distanceTo(_vec3A);
              curEng.lookAtPin.scale.setScalar(Math.max(0.24, Math.min(2.2, pinDist * 0.12)));
              curEng.lookAtHelperGroup.visible = true;
            } else {
              curEng.lookAtHelperGroup.visible = false;
            }
            const pNodes = pProps.nodes;
            for (let i = 0; i < pNodes.length; i++) {
              const n = pNodes[i];
              const isBillboard =
                (n.assetKey === 'callout_3d' && (n.customCallout?.billboard ?? true)) ||
                (n.assetKey === 'counter_3d' && (n.customCounter?.billboard ?? true)) ||
                (n.assetKey === 'pie_chart_3d' && (n.customPieChart?.billboard ?? true));
              if (isBillboard) {
                const o = curEng.objectMap.get(n.id);
                if (o) {
                  if (o.parent && o.parent !== curEng.userRoot) {
                    o.parent.getWorldQuaternion(_quatA);
                    o.quaternion.copy(_quatA).invert().multiply(camera.quaternion);
                  } else {
                    o.quaternion.copy(camera.quaternion);
                  }
                }
              }
            }
          }
          try {
            renderer.render(scene, camera);
          } catch {
            renderBusy = false;
            return;
          }
          const done = () => {
            renderBusy = false;
            if (renderDirty && !disposed) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      if (!isSoftwareGl) {
        try {
          renderer.compile(scene, camera);
        } catch {
          // Non-fatal if pre-compile is interrupted
        }
      }

      const commitDirectorCameraNow = () => {
        const p = propsRef.current;
        if (p.cameraViewMode !== 'director' || p.studioMode !== 'animate') return;
        const camNode = p.nodes.find((n) => n.kind === 'camera');
        if (!camNode || camNode.locked) return;
        const pos: Vec3Tuple = [
          Number(camera.position.x.toFixed(3)),
          Number(camera.position.y.toFixed(3)),
          Number(camera.position.z.toFixed(3)),
        ];
        const tgt: Vec3Tuple = [
          Number(controls.target.x.toFixed(3)),
          Number(controls.target.y.toFixed(3)),
          Number(controls.target.z.toFixed(3)),
        ];
        const camObj = engineRef.current?.objectMap.get(camNode.id);
        if (camObj) {
          camObj.position.set(pos[0], pos[1], pos[2]);
          camObj.lookAt(tgt[0], tgt[1], tgt[2]);
        }
        p.onDirectorCameraMove?.(camNode.id, pos, tgt);
      };

      const onControlsStart = () => {
        const p = propsRef.current;
        orbitStartTargetRef.current.copy(controls.target);
        isUserOrbitingRef.current = true;
        if (p.cameraViewMode === 'director' && p.studioMode === 'animate') {
          isUserMovingDirectorRef.current = true;
          if (directorSyncTimerRef.current !== null) {
            window.clearTimeout(directorSyncTimerRef.current);
            directorSyncTimerRef.current = null;
          }
          if (p.isPlaying) {
            p.onPlaybackStop();
          }
        } else {
          requestRender();
        }
      };

      const onControlsChange = () => {
        const p = propsRef.current;
        if (
          isUserMovingDirectorRef.current &&
          p.cameraViewMode === 'director' &&
          p.studioMode === 'animate'
        ) {
          const camNode = p.nodes.find((n) => n.kind === 'camera');
          if (camNode && !camNode.locked) {
            const camObj = engineRef.current?.objectMap.get(camNode.id);
            if (camObj) {
              camObj.position.copy(camera.position);
              camObj.lookAt(controls.target);
            }
          }
        }
        requestRender();
      };

      const onControlsEnd = () => {
        const p = propsRef.current;
        isUserOrbitingRef.current = false;
        if (p.cameraViewMode === 'director' && p.studioMode === 'animate') {
          commitDirectorCameraNow();
          isUserMovingDirectorRef.current = false;
        } else if (p.cameraViewMode === 'orbit') {
          const movedTarget =
            controls.target.distanceToSquared(orbitStartTargetRef.current) > 1e-4;
          if (movedTarget && p.orbitPivotMode && p.orbitPivotMode !== 'free') {
            p.onOrbitPivotModeChange?.('free');
          }
          flashOrbitPivotMarker(1100);
          notifyOrbitTarget();
          requestRender();
        }
      };

      const onWheelDirector = () => {
        const p = propsRef.current;
        if (p.cameraViewMode !== 'director' || p.studioMode !== 'animate') return;
        const camNode = p.nodes.find((n) => n.kind === 'camera');
        if (!camNode || camNode.locked) return;
        isUserMovingDirectorRef.current = true;
        if (p.isPlaying) p.onPlaybackStop();
        if (directorSyncTimerRef.current !== null) {
          window.clearTimeout(directorSyncTimerRef.current);
        }
        directorSyncTimerRef.current = window.setTimeout(() => {
          directorSyncTimerRef.current = null;
          commitDirectorCameraNow();
          isUserMovingDirectorRef.current = false;
        }, 180);
      };

      controls.addEventListener('start', onControlsStart);
      controls.addEventListener('change', onControlsChange);
      controls.addEventListener('end', onControlsEnd);
      renderer.domElement.addEventListener('wheel', onWheelDirector, { passive: true });

      transformControls.addEventListener('dragging-changed', (event) => {
        controls.enabled = !event.value;
        const eng = engineRef.current;
        if (!eng) return;

        const {
          studioMode: mode,
          selectedId: selId,
          selectedIds: selIds,
          nodes: curNodes,
          onTransformCommit: commit,
          onMultiTransformCommit: multiCommit,
        } = propsRef.current;

        if (event.value) {
          wasGizmoDraggingRef.current = true;
          if (mode === 'animate' && transformControls.object === eng.multiProxy && selIds.length >= 2) {
            eng.isDraggingMultiObj = true;
            eng.multiProxy.updateMatrixWorld();
            eng.multiDragStartProxyMatInv.copy(eng.multiProxy.matrixWorld).invert();
            eng.multiDragStartProxyPos.copy(eng.multiProxy.position);
            eng.multiDragStartProxyQuatInv.copy(eng.multiProxy.quaternion).invert();
            eng.multiDragStartProxyScale.copy(eng.multiProxy.scale);
            eng.multiDragStartObjects = [];
            const selSet = new Set(selIds);
            const nodeMap = new Map(curNodes.map((n) => [n.id, n]));
            eng.userRoot.updateMatrixWorld(true);
            for (const id of selIds) {
              const meta = nodeMap.get(id);
              const obj = eng.objectMap.get(id);
              if (!obj || !meta || meta.locked) continue;
              // Skip if an ancestor node is also in the multi-selection (ancestor drag already moves descendants)
              let hasSelectedAncestor = false;
              let cursor = meta.parentId;
              const seen = new Set<string>();
              while (cursor && !seen.has(cursor)) {
                if (selSet.has(cursor)) {
                  hasSelectedAncestor = true;
                  break;
                }
                seen.add(cursor);
                cursor = nodeMap.get(cursor)?.parentId;
              }
              if (hasSelectedAncestor) continue;
              obj.updateMatrixWorld(true);
              const parentObj = obj.parent ?? eng.userRoot;
              parentObj.updateMatrixWorld(true);
              const startWorldPos = new THREE.Vector3();
              const startWorldQuat = new THREE.Quaternion();
              obj.getWorldPosition(startWorldPos);
              obj.getWorldQuaternion(startWorldQuat);
              const parentWorldQuatInv = new THREE.Quaternion();
              parentObj.getWorldQuaternion(parentWorldQuatInv).invert();
              eng.multiDragStartObjects.push({
                id,
                obj,
                startWorldMatrix: obj.matrixWorld.clone(),
                startWorldPos,
                startWorldQuat,
                startLocalScale: obj.scale.clone(),
                parentWorldInv: parentObj.matrixWorld.clone().invert(),
                parentWorldQuatInv,
              });
            }
          } else if (
            mode === 'model_edit' &&
            selId &&
            eng.activeClusterIds.length > 0 &&
            transformControls.object === eng.vertexProxy
          ) {
            const mesh = findEditableMesh(eng.objectMap.get(selId) ?? null);
            if (mesh) {
              pushGeoSnapshotInternal(selId);
              eng.pendingGeoCommit?.prevGeo.dispose();
              eng.pendingGeoCommit = {
                nodeId: selId,
                prevGeo: mesh.geometry.clone(),
                label: 'Edit Vertex/Face',
                dirty: false,
              };
              eng.isDraggingSubObj = true;
              eng.vertexProxy.updateMatrixWorld();
              eng.dragStartProxyMatInv.copy(eng.vertexProxy.matrixWorld).invert();
              eng.dragStartBasePositions = eng.clusters.map((c) => c.position.clone());
              const localBox = new THREE.Box3();
              eng.activeClusterIds.forEach((cid) => {
                if (eng.clusters[cid]) localBox.expandByPoint(eng.clusters[cid].position);
              });
              if (!localBox.isEmpty()) {
                localBox.getCenter(eng.dragStartPivotLocal);
              } else {
                eng.dragStartPivotLocal.set(0, 0, 0);
              }
            }
          } else if (mode === 'animate' && transformControls.object) {
            const o = transformControls.object;
            singleDragStartScaleSignRef.current = [
              o.scale.x < 0 ? -1 : 1,
              o.scale.y < 0 ? -1 : 1,
              o.scale.z < 0 ? -1 : 1,
            ];
          }
          return;
        }

        // Drag finished
        gizmoDragEndAtRef.current = performance.now();
        eng.isDraggingSubObj = false;
        if (eng.isDraggingMultiObj) {
          eng.isDraggingMultiObj = false;
          const updates = eng.multiDragStartObjects.map(({ id, obj }) => ({
            id,
            position: [
              Number(obj.position.x.toFixed(3)),
              Number(obj.position.y.toFixed(3)),
              Number(obj.position.z.toFixed(3)),
            ] as Vec3Tuple,
            rotation: [
              Number(obj.rotation.x.toFixed(3)),
              Number(obj.rotation.y.toFixed(3)),
              Number(obj.rotation.z.toFixed(3)),
            ] as Vec3Tuple,
            scale: [
              Number(obj.scale.x.toFixed(3)),
              Number(obj.scale.y.toFixed(3)),
              Number(obj.scale.z.toFixed(3)),
            ] as Vec3Tuple,
          }));
          eng.multiDragStartObjects = [];
          if (updates.length > 0) {
            if (multiCommit) {
              multiCommit(updates);
            } else {
              updates.forEach((u) => commit(u.id, u.position, u.rotation, u.scale));
            }
          }
          return;
        }

        if (mode === 'animate' && (selId || eng.transformControls.object)) {
          const attachedId =
            (eng.transformControls.object?.userData?.nodeId as string | undefined) || selId;
          const obj = attachedId ? eng.objectMap.get(attachedId) : undefined;
          if (attachedId && obj) {
            commit(
              attachedId,
              [Number(obj.position.x.toFixed(3)), Number(obj.position.y.toFixed(3)), Number(obj.position.z.toFixed(3))],
              [Number(obj.rotation.x.toFixed(3)), Number(obj.rotation.y.toFixed(3)), Number(obj.rotation.z.toFixed(3))],
              [Number(obj.scale.x.toFixed(3)), Number(obj.scale.y.toFixed(3)), Number(obj.scale.z.toFixed(3))]
            );
          }
        } else if (mode === 'model_edit') {
          if (eng.pendingGeoCommit) {
            if (eng.pendingGeoCommit.dirty) {
              propsRef.current.onGeoCommit?.(
                eng.pendingGeoCommit.nodeId,
                eng.pendingGeoCommit.prevGeo,
                eng.pendingGeoCommit.label
              );
            } else {
              eng.pendingGeoCommit.prevGeo.dispose();
            }
            eng.pendingGeoCommit = null;
          }
          rebuildEditHandles();
          propsRef.current.onGeometryMutated();
        }
      });

      transformControls.addEventListener('change', () => {
        const eng = engineRef.current;
        if (!eng) return;
        const {
          studioMode: mode,
          selectedId: selId,
          proportionalRadius: propRad,
          mirrorX: mir,
          snapGrid: snp,
        } = propsRef.current;

        if (mode === 'animate' && eng.isDraggingMultiObj && eng.multiDragStartObjects.length > 0) {
          clampScaleVectorSafe(eng.multiProxy.scale, [1, 1, 1]);
          eng.multiProxy.updateMatrixWorld();

          const proxyScale = _vec3C.set(
            eng.multiProxy.scale.x / Math.max(0.001, eng.multiDragStartProxyScale.x),
            eng.multiProxy.scale.y / Math.max(0.001, eng.multiDragStartProxyScale.y),
            eng.multiProxy.scale.z / Math.max(0.001, eng.multiDragStartProxyScale.z)
          );
          const deltaQuat = new THREE.Quaternion()
            .copy(eng.multiProxy.quaternion)
            .multiply(eng.multiDragStartProxyQuatInv);
          const relQuat = new THREE.Quaternion();
          const axVec = new THREE.Vector3();

          for (const item of eng.multiDragStartObjects) {
            // Shear-free pivot-relative world position
            _vec3A
              .subVectors(item.startWorldPos, eng.multiDragStartProxyPos)
              .applyQuaternion(eng.multiDragStartProxyQuatInv)
              .multiply(proxyScale)
              .applyQuaternion(eng.multiProxy.quaternion)
              .add(eng.multiProxy.position);
            _vec3A.applyMatrix4(item.parentWorldInv);
            item.obj.position.copy(_vec3A);

            // Shear-free rotation
            _quatA.copy(deltaQuat).multiply(item.startWorldQuat);
            item.obj.quaternion.copy(item.parentWorldQuatInv).multiply(_quatA);

            // Shear-free projected scale along object's local axes relative to proxy space
            relQuat.copy(eng.multiDragStartProxyQuatInv).multiply(item.startWorldQuat);
            const rx = axVec.set(1, 0, 0).applyQuaternion(relQuat);
            const sx = Math.hypot(rx.x * proxyScale.x, rx.y * proxyScale.y, rx.z * proxyScale.z);
            const ry = axVec.set(0, 1, 0).applyQuaternion(relQuat);
            const sy = Math.hypot(ry.x * proxyScale.x, ry.y * proxyScale.y, ry.z * proxyScale.z);
            const rz = axVec.set(0, 0, 1).applyQuaternion(relQuat);
            const sz = Math.hypot(rz.x * proxyScale.x, rz.y * proxyScale.y, rz.z * proxyScale.z);
            item.obj.scale.set(
              item.startLocalScale.x * sx,
              item.startLocalScale.y * sy,
              item.startLocalScale.z * sz
            );
            item.obj.updateMatrixWorld();
          }
          const curNodes = propsRef.current.nodes;
          if (curNodes.some((n) => Boolean(n.lookAtTargetId))) {
            eng.userRoot.updateMatrixWorld(true);
            evaluateSceneLookAtConstraints(
              curNodes,
              (id) => eng.objectMap.get(id),
              {
                skipOrbitIds: new Set(eng.multiDragStartObjects.map((it) => it.id)),
              }
            );
          }
          for (const child of eng.selectionOverlayGroup.children) {
            if (child instanceof THREE.BoxHelper) {
              child.update();
            }
          }
          requestRender();
          return;
        }

        if (
          mode === 'animate' &&
          !eng.isDraggingMultiObj &&
          transformControls.dragging &&
          transformControls.mode === 'scale' &&
          transformControls.object &&
          transformControls.object !== eng.multiProxy &&
          transformControls.object !== eng.vertexProxy
        ) {
          clampScaleVectorSafe(transformControls.object.scale, singleDragStartScaleSignRef.current);
          transformControls.object.updateMatrixWorld();
        }

        if (
          mode === 'model_edit' &&
          eng.isDraggingSubObj &&
          eng.activeClusterIds.length > 0 &&
          selId &&
          transformControls.object === eng.vertexProxy
        ) {
          const mesh = findEditableMesh(eng.objectMap.get(selId) ?? null);
          if (mesh) {
            clampScaleVectorSafe(eng.vertexProxy.scale, [1, 1, 1]);
            mesh.updateWorldMatrix(true, false);
            eng.vertexProxy.updateMatrixWorld();
            // deltaWorld = vertexProxy.matrixWorld * dragStartProxyMatInv
            _mat4A.multiplyMatrices(eng.vertexProxy.matrixWorld, eng.dragStartProxyMatInv);
            // deltaLocal = inv(meshWorld) * deltaWorld * meshWorld
            _mat4B.copy(mesh.matrixWorld).invert().multiply(_mat4A).multiply(mesh.matrixWorld);

            transformClusterGroup(
              mesh.geometry,
              eng.clusters,
              eng.dragStartBasePositions,
              eng.activeClusterIds,
              eng.dragStartPivotLocal,
              _mat4B,
              propRad,
              mir,
              snp ? 0.1 : 0
            );
            if (eng.pendingGeoCommit) {
              eng.pendingGeoCommit.dirty = true;
            }
          }
        }
        if (mode === 'animate' && !eng.isDraggingSubObj) {
          const curNodes = propsRef.current.nodes;
          if (curNodes.some((n) => Boolean(n.lookAtTargetId))) {
            eng.userRoot.updateMatrixWorld(true);
            const draggedNodeId =
              transformControls.dragging &&
              typeof transformControls.object?.userData?.nodeId === 'string'
                ? (transformControls.object.userData.nodeId as string)
                : undefined;
            evaluateSceneLookAtConstraints(
              curNodes,
              (id) => eng.objectMap.get(id),
              {
                skipOrbitIds: draggedNodeId ? new Set([draggedNodeId]) : undefined,
              }
            );
          }
          for (const child of eng.selectionOverlayGroup.children) {
            if (child instanceof THREE.BoxHelper) {
              child.update();
            }
          }
        }
        requestRender();
      });

      const raycaster = new THREE.Raycaster();
      let isSculpting = false;
      let activeGrabSession: GrabSculptSession | null = null;
      let pendingSculptCommit: { nodeId: string; prevGeo: THREE.BufferGeometry } | null = null;
      let isTexturePainting = false;
      let activePaintMesh: THREE.Mesh | null = null;
      let lastPaintUv: { u: number; v: number } | null = null;
      let lastPaintNotifyAt = 0;
      let pointerDownPos = { x: 0, y: 0 };

      const updateRayFromEvent = (ev: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        _mouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        _mouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(_mouse, camera);
      };

      const doTexturePaintHit = (hit: THREE.Intersection, isStart: boolean) => {
        const eng = engineRef.current;
        const {
          selectedId: selId,
          nodes: curNodes,
          texturePaintBrush: brush,
          onTexturePaintMutated: notifyPaint,
        } = propsRef.current;
        if (!eng || !selId || !brush || !hit.uv) return;
        const mesh = hit.object as THREE.Mesh;
        const nodeMeta = curNodes.find((n) => n.id === selId);
        const baseColor = nodeMeta?.material.color ?? '#d4d8e1';

        if (isStart && brush.mode === 'fill') {
          fillPaintTexture(mesh, brush.color, baseColor, eng.maxAniso);
          lastPaintUv = { u: hit.uv.x, v: hit.uv.y };
          requestRender();
          notifyPaint?.();
          return;
        }

        const u0 = !isStart && lastPaintUv ? lastPaintUv.u : hit.uv.x;
        const v0 = !isStart && lastPaintUv ? lastPaintUv.v : hit.uv.y;
        paintStrokeAtUv(mesh, u0, v0, hit.uv.x, hit.uv.y, brush, baseColor, eng.maxAniso);
        lastPaintUv = { u: hit.uv.x, v: hit.uv.y };
        requestRender();

        const now = performance.now();
        if (now - lastPaintNotifyAt > 85) {
          lastPaintNotifyAt = now;
          notifyPaint?.();
        }
      };

      const doSculptAtPointer = (ev: PointerEvent) => {
        const eng = engineRef.current;
        const {
          selectedId: selId,
          sculptBrush: brush,
          sculptRadius: rad,
          sculptStrength: str,
          sculptDyntopo: dyntopo,
          mirrorX: mir,
        } = propsRef.current;
        if (!eng || !selId) return;
        const mesh = findEditableMesh(eng.objectMap.get(selId) ?? null);
        if (!mesh) return;

        if (brush === 'grab' && activeGrabSession) {
          updateRayFromEvent(ev);
          const worldDragPt = new THREE.Vector3();
          if (raycaster.ray.intersectPlane(activeGrabSession.dragPlane, worldDragPt)) {
            mesh.updateWorldMatrix(true, false);
            const inv = mesh.matrixWorld.clone().invert();
            const localDragPt = worldDragPt.clone().applyMatrix4(inv);
            applyGrabSculptDelta(mesh.geometry, activeGrabSession, localDragPt);
            eng.sculptRing.visible = true;
            eng.sculptRing.position.copy(worldDragPt);
            eng.sculptRing.scale.setScalar(rad);
            requestRender();
          }
          return;
        }

        updateRayFromEvent(ev);
        const hits = raycaster.intersectObject(mesh, false);
        const hit = hits[0];
        const hitFace = hit?.face;
        if (hit && hitFace) {
          eng.sculptRing.visible = true;
          eng.sculptRing.position.copy(hit.point).addScaledVector(hitFace.normal, 0.015);
          eng.sculptRing.scale.setScalar(rad);
          eng.sculptRing.lookAt(hit.point.clone().add(hitFace.normal));

          mesh.updateWorldMatrix(true, false);
          const inv = mesh.matrixWorld.clone().invert();
          const localPt = hit.point.clone().applyMatrix4(inv);
          const normalMat = new THREE.Matrix3().getNormalMatrix(inv);
          const localNorm = hitFace.normal.clone().applyMatrix3(normalMat).normalize();

          if (dyntopo && brush !== 'smooth' && brush !== 'grab') {
            const mirrorPt =
              mir && Math.abs(localPt.x) > 0.02
                ? new THREE.Vector3(-localPt.x, localPt.y, localPt.z)
                : undefined;
            const subdivided = subdivideLocalBrushArea(
              mesh.geometry,
              localPt,
              rad,
              36000,
              mirrorPt
            );
            if (subdivided) {
              mesh.geometry.dispose();
              mesh.geometry = subdivided;
            }
          }

          applySculptBrush(mesh.geometry, localPt, localNorm, brush, rad, str, mir);
          requestRender();
        } else {
          eng.sculptRing.visible = false;
          requestRender();
        }
      };

      const onPointerDown = (ev: PointerEvent) => {
        pointerDownPos = { x: ev.clientX, y: ev.clientY };
        const {
          studioMode: mode,
          selectedId: selId,
          texturePaintActive: paintOn,
          sculptBrush: brush,
          sculptRadius: rad,
          mirrorX: mir,
        } = propsRef.current;
        if (paintOn && ev.button === 0 && selId) {
          const eng = engineRef.current;
          const rootObj = eng ? eng.objectMap.get(selId) ?? null : null;
          const ownMeshes = collectOwnMeshes(rootObj).map((m) => {
            ensureUvAttribute(m.mesh.geometry);
            return m.mesh;
          });
          if (ownMeshes.length > 0) {
            updateRayFromEvent(ev);
            const hits = raycaster.intersectObjects(ownMeshes, false);
            if (hits.length > 0 && hits[0].uv) {
              isTexturePainting = true;
              activePaintMesh = hits[0].object as THREE.Mesh;
              lastPaintUv = null;
              controls.enabled = false;
              doTexturePaintHit(hits[0], true);
              return;
            }
          }
        }
        if (mode === 'sculpt' && ev.button === 0 && selId) {
          const eng = engineRef.current;
          const mesh = eng ? findEditableMesh(eng.objectMap.get(selId) ?? null) : null;
          if (eng && mesh) {
            updateRayFromEvent(ev);
            const hits = raycaster.intersectObject(mesh, false);
            if (hits.length > 0) {
              pushGeoSnapshotInternal(selId);
              pendingSculptCommit?.prevGeo.dispose();
              pendingSculptCommit = { nodeId: selId, prevGeo: mesh.geometry.clone() };
              isSculpting = true;
              controls.enabled = false;
              if (brush === 'grab') {
                mesh.updateWorldMatrix(true, false);
                const inv = mesh.matrixWorld.clone().invert();
                const localPt = hits[0].point.clone().applyMatrix4(inv);
                const camDir = new THREE.Vector3();
                camera.getWorldDirection(camDir);
                activeGrabSession = createGrabSculptSession(
                  mesh.geometry,
                  localPt,
                  hits[0].point,
                  camDir,
                  rad,
                  mir
                );
                if (activeGrabSession) {
                  eng.sculptRing.visible = true;
                  eng.sculptRing.position.copy(hits[0].point);
                  eng.sculptRing.scale.setScalar(rad);
                  eng.requestRender();
                }
              } else {
                activeGrabSession = null;
                doSculptAtPointer(ev);
              }
            }
          }
        }
      };

      const onPointerMove = (ev: PointerEvent) => {
        if (isTexturePainting && propsRef.current.texturePaintActive && activePaintMesh) {
          updateRayFromEvent(ev);
          const hits = raycaster.intersectObject(activePaintMesh, false);
          if (hits.length > 0 && hits[0].uv) {
            doTexturePaintHit(hits[0], false);
          }
          return;
        }
        if (propsRef.current.studioMode !== 'sculpt') return;
        if (isSculpting) {
          doSculptAtPointer(ev);
        } else {
          const eng = engineRef.current;
          const selId = propsRef.current.selectedId;
          const mesh = selId && eng ? findEditableMesh(eng.objectMap.get(selId) ?? null) : null;
          if (eng && mesh) {
            updateRayFromEvent(ev);
            const hits = raycaster.intersectObject(mesh, false);
            const hit = hits[0];
            const hitFace = hit?.face;
            if (hit && hitFace) {
              eng.sculptRing.visible = true;
              eng.sculptRing.position.copy(hit.point).addScaledVector(hitFace.normal, 0.015);
              eng.sculptRing.scale.setScalar(propsRef.current.sculptRadius);
              eng.sculptRing.lookAt(hit.point.clone().add(hitFace.normal));
            } else {
              eng.sculptRing.visible = false;
            }
            requestRender();
          }
        }
      };

      let marqueeDrag: {
        startClientX: number;
        startClientY: number;
        curClientX: number;
        curClientY: number;
        mode: MarqueeSelectMode;
        altHeld: boolean;
        moved: boolean;
      } | null = null;
      let suppressNextClickUp = false;

      const evaluateMarqueeSelection = (
        rectPx: MarqueeRectPx,
        mode: MarqueeSelectMode,
        altHeld: boolean
      ) => {
        const eng = engineRef.current;
        if (!eng) return;
        const containerRect = renderer.domElement.getBoundingClientRect();
        if (containerRect.width < 2 || containerRect.height < 2) return;
        const ndcBounds = screenRectToNdcBounds(rectPx, containerRect);
        const p = propsRef.current;

        camera.updateMatrixWorld(true);
        camera.updateProjectionMatrix();

        if (p.studioMode === 'model_edit' && p.selectedId) {
          const mesh = findEditableMesh(eng.objectMap.get(p.selectedId) ?? null);
          if (!mesh) return;
          mesh.updateWorldMatrix(true, false);

          if (p.editSubMode === 'vertex') {
            const hitClusters: number[] = [];
            const tmp = new THREE.Vector3();
            for (let i = 0; i < eng.clusters.length; i++) {
              tmp.copy(eng.clusters[i].position).applyMatrix4(mesh.matrixWorld).project(camera);
              if (isPointInNdcRect(tmp.x, tmp.y, tmp.z, ndcBounds)) {
                hitClusters.push(i);
              }
            }
            const next = mergeMultiSelectIds(p.selectedVertexIds, hitClusters, mode);
            p.onVertexIdsSelected(next);
            return;
          }

          if (p.editSubMode === 'edge') {
            const edges =
              eng.edges.length > 0 ? eng.edges : getUniqueEdges(mesh.geometry, eng.clusters);
            const projected = eng.clusters.map((c) => {
              const v = c.position.clone().applyMatrix4(mesh.matrixWorld).project(camera);
              return { x: v.x, y: v.y, z: v.z };
            });
            const hitClusterIds: number[] = [];
            for (const e of edges) {
              const pa = projected[e.clusterA];
              const pb = projected[e.clusterB];
              if (!pa || !pb) continue;
              if (pa.z < -1 || pa.z > 1 || pb.z < -1 || pb.z > 1) continue;
              if (segmentIntersectsRect2D(pa.x, pa.y, pb.x, pb.y, ndcBounds)) {
                hitClusterIds.push(e.clusterA, e.clusterB);
              }
            }
            const next = mergeMultiSelectIds(p.selectedVertexIds, hitClusterIds, mode);
            p.onVertexIdsSelected(next);
            return;
          }

          if (p.editSubMode === 'face') {
            const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
            const idxAttr = mesh.geometry.index;
            const triCount = idxAttr
              ? Math.floor(idxAttr.count / 3)
              : Math.floor(posAttr.count / 3);
            const va = new THREE.Vector3();
            const vb = new THREE.Vector3();
            const vc = new THREE.Vector3();
            const centroid = new THREE.Vector3();
            const hitFaceSet = new Set<number>();

            for (let f = 0; f < triCount; f++) {
              const ia = idxAttr ? idxAttr.getX(f * 3) : f * 3;
              const ib = idxAttr ? idxAttr.getX(f * 3 + 1) : f * 3 + 1;
              const ic = idxAttr ? idxAttr.getX(f * 3 + 2) : f * 3 + 2;
              va.fromBufferAttribute(posAttr, ia).applyMatrix4(mesh.matrixWorld);
              vb.fromBufferAttribute(posAttr, ib).applyMatrix4(mesh.matrixWorld);
              vc.fromBufferAttribute(posAttr, ic).applyMatrix4(mesh.matrixWorld);
              centroid.copy(va).add(vb).add(vc).divideScalar(3);

              va.project(camera);
              vb.project(camera);
              vc.project(camera);
              centroid.project(camera);

              const hit =
                isPointInNdcRect(centroid.x, centroid.y, centroid.z, ndcBounds) ||
                isPointInNdcRect(va.x, va.y, va.z, ndcBounds) ||
                isPointInNdcRect(vb.x, vb.y, vb.z, ndcBounds) ||
                isPointInNdcRect(vc.x, vc.y, vc.z, ndcBounds);

              if (hit && !hitFaceSet.has(f)) {
                if (p.selectQuad) {
                  for (const qf of getCoplanarQuadIndices(mesh.geometry, f)) {
                    hitFaceSet.add(qf);
                  }
                } else {
                  hitFaceSet.add(f);
                }
              }
            }
            const next = mergeMultiSelectIds(
              p.selectedFaceIndices,
              Array.from(hitFaceSet),
              mode
            );
            p.onFacesSelected(next);
            return;
          }
          return;
        }

        if (p.studioMode === 'animate') {
          eng.userRoot.updateMatrixWorld(true);
          const nodeMap = new Map(p.nodes.map((n) => [n.id, n]));
          const hitNodeIds: string[] = [];
          const hitSet = new Set<string>();
          const box = new THREE.Box3();
          const tmpVec = new THREE.Vector3();

          const resolveTargetId = (nodeId: string): string => {
            if (altHeld) return nodeId;
            let outermostGroupId: string | null = null;
            const visited = new Set<string>();
            let curId: string | undefined = nodeId;
            while (curId && !visited.has(curId)) {
              visited.add(curId);
              const meta = nodeMap.get(curId);
              if (!meta) break;
              if (meta.kind === 'group') {
                outermostGroupId = meta.id;
              }
              curId = meta.parentId;
            }
            return outermostGroupId ?? nodeId;
          };

          for (const meta of p.nodes) {
            if (!meta.visible || meta.kind === 'group') continue;
            const obj = eng.objectMap.get(meta.id);
            if (!obj || !obj.visible) continue;
            obj.updateMatrixWorld(true);
            box.setFromObject(obj);

            let isHit = false;
            if (!box.isEmpty()) {
              const { min, max } = box;
              const corners = [
                new THREE.Vector3(min.x, min.y, min.z),
                new THREE.Vector3(min.x, min.y, max.z),
                new THREE.Vector3(min.x, max.y, min.z),
                new THREE.Vector3(min.x, max.y, max.z),
                new THREE.Vector3(max.x, min.y, min.z),
                new THREE.Vector3(max.x, min.y, max.z),
                new THREE.Vector3(max.x, max.y, min.z),
                new THREE.Vector3(max.x, max.y, max.z),
              ].map((c) => {
                c.project(camera);
                return { x: c.x, y: c.y, z: c.z };
              });
              box.getCenter(tmpVec).project(camera);
              isHit = isProjectedBoxInMarquee(
                corners,
                { x: tmpVec.x, y: tmpVec.y, z: tmpVec.z },
                ndcBounds
              );
            } else {
              obj.getWorldPosition(tmpVec).project(camera);
              isHit = isPointInNdcRect(tmpVec.x, tmpVec.y, tmpVec.z, ndcBounds);
            }

            if (isHit) {
              const targetId = resolveTargetId(meta.id);
              if (!hitSet.has(targetId)) {
                hitSet.add(targetId);
                hitNodeIds.push(targetId);
              }
            }
          }

          if (p.onSelectNodes) {
            p.onSelectNodes(hitNodeIds, mode);
          } else if (mode === 'replace') {
            if (hitNodeIds.length === 0) {
              p.onSelectNode(null, false);
            } else {
              p.onSelectNode(hitNodeIds[0], false);
              for (let i = 1; i < hitNodeIds.length; i++) {
                p.onSelectNode(hitNodeIds[i], true);
              }
            }
          }
        }
      };

      const onWindowPointerMoveMarquee = (ev: PointerEvent) => {
        if (!marqueeDrag) return;
        marqueeDrag.curClientX = ev.clientX;
        marqueeDrag.curClientY = ev.clientY;
        const dist = Math.hypot(
          ev.clientX - marqueeDrag.startClientX,
          ev.clientY - marqueeDrag.startClientY
        );
        if (dist > 4) {
          marqueeDrag.moved = true;
          const cRect = renderer.domElement.getBoundingClientRect();
          const norm = normalizeMarqueeRect(
            marqueeDrag.startClientX - cRect.left,
            marqueeDrag.startClientY - cRect.top,
            ev.clientX - cRect.left,
            ev.clientY - cRect.top
          );
          setMarqueeUi({ rect: norm, mode: marqueeDrag.mode });
        }
      };

      const onWindowPointerUpMarquee = (ev: PointerEvent) => {
        if (!marqueeDrag) return;
        const drag = marqueeDrag;
        marqueeDrag = null;
        window.removeEventListener('pointermove', onWindowPointerMoveMarquee);
        window.removeEventListener('pointerup', onWindowPointerUpMarquee);
        controls.enabled = true;
        setMarqueeUi(null);

        const dist = Math.hypot(
          ev.clientX - drag.startClientX,
          ev.clientY - drag.startClientY
        );
        if (drag.moved || dist > 5) {
          suppressNextClickUp = true;
          window.setTimeout(() => {
            suppressNextClickUp = false;
          }, 0);
          const normClient = normalizeMarqueeRect(
            drag.startClientX,
            drag.startClientY,
            ev.clientX,
            ev.clientY
          );
          evaluateMarqueeSelection(normClient, drag.mode, drag.altHeld);
        }
      };

      const onPointerDownCapture = (ev: PointerEvent) => {
        const p = propsRef.current;
        if (transformControls.axis || transformControls.dragging) {
          wasGizmoDraggingRef.current = true;
          return;
        }
        wasGizmoDraggingRef.current = false;

        const isCursorClick =
          (ev.shiftKey && ev.button === 2) || (p.placeCursorMode && ev.button === 0);
        const isOrbitPivotClick =
          p.cameraViewMode === 'orbit' &&
          ((p.placeOrbitPivotMode && ev.button === 0) || (ev.altKey && ev.shiftKey && ev.button === 0));
        const isPickLookAtSurfaceClick = Boolean(p.pickLookAtSurfaceMode && ev.button === 0);
        if (isCursorClick || isOrbitPivotClick || isPickLookAtSurfaceClick) {
          cursorClickSuppressOrbitRef.current = true;
          controls.enabled = false;
          return;
        }

        if (ev.button !== 0) return;
        if (
          p.texturePaintActive ||
          p.placeCursorMode ||
          p.placeOrbitPivotMode ||
          p.pickLookAtSurfaceMode
        )
          return;
        if (p.studioMode !== 'animate' && p.studioMode !== 'model_edit') return;

        const wantsMarquee = Boolean(p.boxSelectMode) || (ev.shiftKey && !ev.altKey);
        if (!wantsMarquee) return;

        const mode: MarqueeSelectMode = p.boxSelectMode
          ? ev.altKey
            ? 'subtract'
            : ev.shiftKey
            ? 'add'
            : 'replace'
          : 'add';

        controls.enabled = false;
        marqueeDrag = {
          startClientX: ev.clientX,
          startClientY: ev.clientY,
          curClientX: ev.clientX,
          curClientY: ev.clientY,
          mode,
          altHeld: ev.altKey,
          moved: false,
        };
        window.addEventListener('pointermove', onWindowPointerMoveMarquee);
        window.addEventListener('pointerup', onWindowPointerUpMarquee);
      };

      const onPointerUp = (ev: PointerEvent) => {
        if (cursorClickSuppressOrbitRef.current) {
          cursorClickSuppressOrbitRef.current = false;
          controls.enabled = true;
        }
        if (suppressNextClickUp) {
          suppressNextClickUp = false;
          return;
        }
        if (isTexturePainting) {
          isTexturePainting = false;
          activePaintMesh = null;
          lastPaintUv = null;
          controls.enabled = true;
          propsRef.current.onTexturePaintMutated?.();
          return;
        }
        if (isSculpting) {
          isSculpting = false;
          activeGrabSession = null;
          controls.enabled = true;
          if (pendingSculptCommit) {
            propsRef.current.onGeoCommit?.(
              pendingSculptCommit.nodeId,
              pendingSculptCommit.prevGeo,
              'Sculpt Mesh'
            );
            pendingSculptCommit = null;
          }
          propsRef.current.onGeometryMutated();
          return;
        }
        if (
          wasGizmoDraggingRef.current ||
          transformControls.dragging ||
          transformControls.axis !== null ||
          performance.now() - gizmoDragEndAtRef.current < 120
        ) {
          wasGizmoDraggingRef.current = false;
          return;
        }
        const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
        if (dist > 5) return;

        const eng = engineRef.current;
        if (!eng) return;
        updateRayFromEvent(ev);

        // Place Blender-style 3D Cursor via Shift + Right-Click OR active 3D Cursor Tool + Left-Click
        if ((ev.shiftKey && ev.button === 2) || (propsRef.current.placeCursorMode && ev.button === 0)) {
          const hitMeshes = raycaster
            .intersectObjects(eng.userRoot.children, true)
            .filter((h) => isObjectEffectivelyVisible(h.object, eng.userRoot));
          const snap = propsRef.current.snapGrid;
          let pt: THREE.Vector3 | null = null;
          if (hitMeshes.length > 0) {
            pt = hitMeshes[0].point;
          } else {
            const groundHit = new THREE.Vector3();
            if (raycaster.ray.intersectPlane(_groundPlane, groundHit)) {
              pt = groundHit;
            }
          }
          if (pt) {
            const clampXZ = (v: number) => Math.max(-72, Math.min(72, v));
            const clampY = (v: number) => Math.max(-5, Math.min(50, v));
            const cx = snap ? Number((Math.round(clampXZ(pt.x) * 4) / 4).toFixed(2)) : Number(clampXZ(pt.x).toFixed(2));
            const cy = snap ? Number((Math.round(clampY(pt.y) * 4) / 4).toFixed(2)) : Number(clampY(pt.y).toFixed(2));
            const cz = snap ? Number((Math.round(clampXZ(pt.z) * 4) / 4).toFixed(2)) : Number(clampXZ(pt.z).toFixed(2));
            propsRef.current.onSetCursor3D([cx, cy, cz]);
          }
          return;
        }

        // Pick surface point as Orbit Pivot via active tool OR Alt + Shift + Left-Click
        if (
          propsRef.current.cameraViewMode === 'orbit' &&
          ((propsRef.current.placeOrbitPivotMode && ev.button === 0) ||
            (ev.altKey && ev.shiftKey && ev.button === 0))
        ) {
          const hitMeshes = raycaster
            .intersectObjects(eng.userRoot.children, true)
            .filter((h) => isObjectEffectivelyVisible(h.object, eng.userRoot));
          const snap = propsRef.current.snapGrid;
          let pt: THREE.Vector3 | null = null;
          if (hitMeshes.length > 0) {
            pt = hitMeshes[0].point;
          } else {
            const groundHit = new THREE.Vector3();
            if (raycaster.ray.intersectPlane(_groundPlane, groundHit)) {
              pt = groundHit;
            }
          }
          if (pt) {
            const clampXZ = (v: number) => Math.max(-72, Math.min(72, v));
            const clampY = (v: number) => Math.max(-5, Math.min(50, v));
            const tx = snap ? Number((Math.round(clampXZ(pt.x) * 4) / 4).toFixed(2)) : Number(clampXZ(pt.x).toFixed(2));
            const ty = snap ? Number((Math.round(clampY(pt.y) * 4) / 4).toFixed(2)) : Number(clampY(pt.y).toFixed(2));
            const tz = snap ? Number((Math.round(clampXZ(pt.z) * 4) / 4).toFixed(2)) : Number(clampXZ(pt.z).toFixed(2));
            eng.controls.target.set(tx, ty, tz);
            eng.controls.update();
            eng.orbitPivotGroup.position.set(tx, ty, tz);
            flashOrbitPivotMarker(1800);
            notifyOrbitTarget([tx, ty, tz]);
            propsRef.current.onPickOrbitPivotPoint?.([tx, ty, tz]);
            eng.requestRender();
          }
          return;
        }

        // Pick specific surface point on target object for LookAt constraint
        if (propsRef.current.pickLookAtSurfaceMode && ev.button === 0) {
          const targets = Array.from(eng.objectMap.values());
          const hits = raycaster
            .intersectObjects(targets, true)
            .filter((h) => isObjectEffectivelyVisible(h.object, eng.userRoot));
          for (const hit of hits) {
            let curr: THREE.Object3D | null = hit.object;
            while (curr && !curr.userData.nodeId) {
              curr = curr.parent;
            }
            const hitNodeId = curr?.userData.nodeId as string | undefined;
            if (!hitNodeId || hitNodeId === propsRef.current.selectedId) continue;
            const targetRoot = eng.objectMap.get(hitNodeId);
            if (!targetRoot) continue;
            const meshPath = computeObjectDescendantPath(targetRoot, hit.object);
            const anchorObj = meshPath ? hit.object : targetRoot;
            anchorObj.updateWorldMatrix(true, false);
            const localVec = anchorObj.worldToLocal(hit.point.clone());
            const localPt: Vec3Tuple = [
              Number(localVec.x.toFixed(5)),
              Number(localVec.y.toFixed(5)),
              Number(localVec.z.toFixed(5)),
            ];
            propsRef.current.onPickLookAtSurface?.(
              hitNodeId,
              localPt,
              meshPath && meshPath.length > 0 ? meshPath : undefined
            );
            return;
          }
          return;
        }

        // Poly-Pen 3D Plotting Mode
        if (propsRef.current.studioMode === 'poly_draw' && ev.button === 0) {
          const elevPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -propsRef.current.polyDrawElevation);
          const hitPt = new THREE.Vector3();
          if (raycaster.ray.intersectPlane(elevPlane, hitPt)) {
            const snap = propsRef.current.snapGrid;
            const px = snap ? Math.round(hitPt.x * 10) / 10 : Number(hitPt.x.toFixed(2));
            const py = Number(propsRef.current.polyDrawElevation.toFixed(2));
            const pz = snap ? Math.round(hitPt.z * 10) / 10 : Number(hitPt.z.toFixed(2));
            propsRef.current.onPolyPointAdd([px, py, pz]);
          }
          return;
        }

        // Blender Edit Mode Sub-Object Picking
        if (propsRef.current.studioMode === 'model_edit') {
          const {
            editSubMode: subMode,
            selectedId: selId,
            selectedFaceIndices: curFaces,
            selectedVertexIds: curVerts,
            selectQuad: useQuad,
          } = propsRef.current;
          const mesh = findEditableMesh(eng.objectMap.get(selId || '') ?? null);
          if (!mesh) return;

          if (subMode === 'vertex') {
            const handleObj = eng.editOverlayGroup.children.find((c) => c.userData.isVertexHandles);
            if (handleObj) {
              const vHits = raycaster.intersectObject(handleObj, false);
              if (vHits.length > 0 && vHits[0].instanceId !== undefined) {
                const cid = vHits[0].instanceId;
                const next = ev.shiftKey
                  ? curVerts.includes(cid)
                    ? curVerts.filter((id) => id !== cid)
                    : [...curVerts, cid]
                  : [cid];
                propsRef.current.onVertexIdsSelected(next);
                return;
              }
            }
          } else if (subMode === 'edge') {
            const edgeObj = eng.editOverlayGroup.children.find((c) => c.userData.isEdgeHandles);
            if (edgeObj) {
              const eHits = raycaster.intersectObject(edgeObj, false);
              if (eHits.length > 0 && eHits[0].instanceId !== undefined) {
                const edge = eng.edges[eHits[0].instanceId];
                if (edge) {
                  const pair = [edge.clusterA, edge.clusterB];
                  const next = ev.shiftKey
                    ? Array.from(new Set([...curVerts, ...pair]))
                    : pair;
                  propsRef.current.onVertexIdsSelected(next);
                  return;
                }
              }
            }
          } else if (subMode === 'face') {
            const fHits = raycaster.intersectObject(mesh, false);
            let chosenHit = fHits[0];
            if (fHits.length > 1) {
              mesh.updateWorldMatrix(true, false);
              const normalMat = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
              const frontHit = fHits.find((h) => {
                if (!h.face) return false;
                _vec3A.copy(h.face.normal).applyMatrix3(normalMat).normalize();
                return _vec3A.dot(raycaster.ray.direction) < 0;
              });
              if (frontHit) chosenHit = frontHit;
            }
            const clickedFace = chosenHit?.faceIndex;
            if (typeof clickedFace === 'number') {
              const group = useQuad ? getCoplanarQuadIndices(mesh.geometry, clickedFace) : [clickedFace];
              const next = ev.shiftKey
                ? group.every((g) => curFaces.includes(g))
                  ? curFaces.filter((f) => !group.includes(f))
                  : Array.from(new Set([...curFaces, ...group]))
                : group;
              propsRef.current.onFacesSelected(next);
              return;
            }
          }
          return;
        }

        // Standard Animate mode object selection (Shift / Ctrl / Cmd for multi-select; Alt+Click or double-click drills into grouped children)
        const additive = ev.shiftKey || ev.ctrlKey || ev.metaKey;
        const targets = Array.from(eng.objectMap.values());
        const hits = raycaster
          .intersectObjects(targets, true)
          .filter((h) => isObjectEffectivelyVisible(h.object, eng.userRoot));
        if (hits.length > 0) {
          let curr: THREE.Object3D | null = hits[0].object;
          while (curr && !curr.userData.nodeId) {
            curr = curr.parent;
          }
          const hitNodeId = curr?.userData.nodeId as string | undefined;
          if (hitNodeId) {
            let targetSelectId = hitNodeId;
            if (!ev.altKey) {
              const nodeMap = new Map(propsRef.current.nodes.map((n) => [n.id, n]));
              let outermostGroupId: string | null = null;
              const visited = new Set<string>();
              let curId: string | undefined = hitNodeId;
              while (curId && !visited.has(curId)) {
                visited.add(curId);
                const meta = nodeMap.get(curId);
                if (!meta) break;
                if (meta.kind === 'group') {
                  outermostGroupId = meta.id;
                }
                curId = meta.parentId;
              }
              if (outermostGroupId && outermostGroupId !== hitNodeId) {
                const activeSel = propsRef.current.selectedIds;
                const alreadyInsideGroup =
                  activeSel.includes(outermostGroupId) ||
                  activeSel.some((sid) => visited.has(sid));
                const shouldDrillDown = ev.detail >= 2 && alreadyInsideGroup;
                if (!shouldDrillDown) {
                  targetSelectId = outermostGroupId;
                }
              }
            }
            propsRef.current.onSelectNode(targetSelectId, additive);
            return;
          }
        }
        if (!additive) {
          propsRef.current.onSelectNode(null, false);
        }
      };

      const onPointerCancel = () => {
        if (cursorClickSuppressOrbitRef.current) {
          cursorClickSuppressOrbitRef.current = false;
          controls.enabled = true;
        }
        wasGizmoDraggingRef.current = false;
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDownCapture, { capture: true });
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointercancel', onPointerCancel);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        renderBusy = false;
        setContextLost(true);
      };
      const onContextRestored = () => {
        setContextLost(false);
        setWebglInitError(null);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      engineRef.current = {
        scene,
        camera,
        renderer,
        controls,
        transformControls,
        userRoot,
        objectMap: new Map(),
        mixerMap: new Map(),
        clipsMap: new Map(),
        undoMap: new Map(),
        redoMap: new Map(),
        gridHelper,
        axesHelper,
        objectPivotAxes,
        motionPathGroup,
        editOverlayGroup,
        polyOverlayGroup,
        cursor3DGroup,
        orbitPivotGroup,
        lookAtHelperGroup,
        lookAtLine,
        lookAtPin,
        selectionOverlayGroup,
        vertexProxy,
        multiProxy,
        sculptRing,
        clusters: [],
        edges: [],
        activeClusterIds: [],
        dragStartBasePositions: [],
        dragStartPivotLocal: new THREE.Vector3(),
        dragStartProxyMatInv: new THREE.Matrix4(),
        isDraggingSubObj: false,
        pendingGeoCommit: null,
        isDraggingMultiObj: false,
        multiDragStartProxyMatInv: new THREE.Matrix4(),
        multiDragStartProxyPos: new THREE.Vector3(),
        multiDragStartProxyQuatInv: new THREE.Quaternion(),
        multiDragStartProxyScale: new THREE.Vector3(1, 1, 1),
        multiDragStartObjects: [],
        floor,
        skyDome,
        hemi,
        keyLight,
        rimLight,
        softbox,
        contactShadowPlane,
        stageContactShadow,
        particles,
        isSoftwareGl,
        maxAniso,
        requestRender,
        isExporting: false,
      };

      if (initRetryTick > 0) {
        propsRef.current.onWebGLReinitialized?.();
      }
      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('pointermove', onWindowPointerMoveMarquee);
        window.removeEventListener('pointerup', onWindowPointerUpMarquee);
        renderer.domElement.removeEventListener('pointerdown', onPointerDownCapture, { capture: true });
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        renderer.domElement.removeEventListener('wheel', onWheelDirector);
        controls.removeEventListener('start', onControlsStart);
        controls.removeEventListener('change', onControlsChange);
        controls.removeEventListener('end', onControlsEnd);
        if (directorSyncTimerRef.current !== null) {
          window.clearTimeout(directorSyncTimerRef.current);
          directorSyncTimerRef.current = null;
        }
        if (pivotFlashTimerRef.current !== null) {
          window.clearTimeout(pivotFlashTimerRef.current);
          pivotFlashTimerRef.current = null;
        }
        engineRef.current = null;
        if (scene.environment) {
          scene.environment.dispose();
          scene.environment = null;
        }
        disposeThreeSceneSubtree(scene);
        stageContactShadow.dispose();
        particles.dispose();
        controls.dispose();
        transformControls.dispose();
        renderer.dispose();
        mount.innerHTML = '';
      };
    }, [initRetryTick]);

    // Environment / Sky / Lighting / Exposure / Fog switching in real time
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;

      const isWorld =
        environmentPreset === 'daylight_world' ||
        environmentPreset === 'sunset_world' ||
        environmentPreset === 'night_world';

      const skyMat = eng.skyDome.material as THREE.MeshBasicMaterial;
      const floorMat = eng.floor.material as THREE.MeshStandardMaterial;

      if (isWorld) {
        const mode =
          environmentPreset === 'daylight_world'
            ? 'daylight'
            : environmentPreset === 'sunset_world'
            ? 'sunset'
            : 'night';
        eng.scene.background = new THREE.Color(
          mode === 'daylight' ? '#9cd2f5' : mode === 'sunset' ? '#4c1d4b' : '#050c1d'
        );
        skyMat.map = createSkyDomeTexture(mode);
        skyMat.needsUpdate = true;
        eng.skyDome.visible = true;
        eng.floor.visible = false;
        eng.contactShadowPlane.visible = false;

        eng.keyLight.shadow.camera.left = -42;
        eng.keyLight.shadow.camera.right = 42;
        eng.keyLight.shadow.camera.top = 42;
        eng.keyLight.shadow.camera.bottom = -42;
        eng.keyLight.shadow.camera.far = 140;
        eng.camera.far = 420;
        eng.controls.maxDistance = 115;
      } else {
        const isLightStudio = environmentPreset === 'studio_light';
        eng.scene.background = new THREE.Color(isLightStudio ? '#e2e8f0' : '#0f1218');
        floorMat.color.set(isLightStudio ? '#dbe2ea' : '#12161e');
        floorMat.needsUpdate = true;
        eng.skyDome.visible = false;
        eng.floor.visible = true;
        const safeLighting = sanitizeLightingConfig(lightingConfig, environmentPreset);
        eng.contactShadowPlane.visible =
          safeLighting.shadowsEnabled && safeLighting.keyIntensity > 0.01;
        (eng.contactShadowPlane.material as THREE.MeshBasicMaterial).opacity = isLightStudio
          ? 0.22
          : 0.42;

        eng.keyLight.shadow.camera.left = -10;
        eng.keyLight.shadow.camera.right = 10;
        eng.keyLight.shadow.camera.top = 10;
        eng.keyLight.shadow.camera.bottom = -10;
        eng.keyLight.shadow.camera.far = 36;
        eng.camera.far = 200;
        eng.controls.maxDistance = 45;
      }

      const safeLighting = sanitizeLightingConfig(lightingConfig, environmentPreset);
      // Apply live spherical sun / key light position
      const elevRad = THREE.MathUtils.degToRad(
        Math.max(5, Math.min(85, safeLighting.sunElevation))
      );
      const azimRad = THREE.MathUtils.degToRad(safeLighting.sunAzimuth);
      const radius = isWorld ? 62 : 14;
      const horiz = Math.cos(elevRad) * radius;
      eng.keyLight.position.set(
        Math.sin(azimRad) * horiz,
        Math.sin(elevRad) * radius,
        Math.cos(azimRad) * horiz
      );
      eng.keyLight.color.set(safeLighting.keyColor);
      eng.keyLight.intensity = safeLighting.keyIntensity;
      eng.keyLight.castShadow = !eng.isSoftwareGl && safeLighting.shadowsEnabled;
      eng.keyLight.shadow.camera.updateProjectionMatrix();

      // Rotate sky dome slightly with sun azimuth so sky sun aligns loosely with key light
      eng.skyDome.rotation.y = azimRad - 0.7;

      // Opposite rim / back light
      const rimRadius = isWorld ? 48 : 11;
      eng.rimLight.position.set(
        -Math.sin(azimRad) * rimRadius,
        isWorld ? 22 : 6.5,
        -Math.cos(azimRad) * rimRadius
      );
      eng.rimLight.color.set(safeLighting.rimColor);
      eng.rimLight.intensity = safeLighting.rimIntensity;

      if (eng.softbox) {
        eng.softbox.intensity = isWorld
          ? 0
          : Math.min(1.1, Math.max(0, safeLighting.keyIntensity * 0.38));
      }

      // Hemisphere ambient sky/ground light
      eng.hemi.color.set(safeLighting.hemiSkyColor);
      eng.hemi.groundColor.set(safeLighting.hemiGroundColor);
      eng.hemi.intensity = safeLighting.hemiIntensity;

      // Tone mapping exposure & IBL reflection intensity
      eng.renderer.toneMappingExposure = safeLighting.exposure;
      eng.scene.environmentIntensity = safeLighting.envIntensity;

      // Atmospheric Fog
      eng.scene.fog = safeLighting.fogEnabled
        ? new THREE.FogExp2(safeLighting.fogColor, safeLighting.fogDensity)
        : null;

      eng.camera.updateProjectionMatrix();
      eng.requestRender();
    }, [environmentPreset, lightingConfig]);

    // Sync Blender-style 3D Cursor position
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.cursor3DGroup.position.set(cursor3D[0], cursor3D[1], cursor3D[2]);
      eng.requestRender();
    }, [cursor3D]);

    // Resize & Device Screen Preview Framing
    useEffect(() => {
      const wrapper = stageWrapperRef.current;
      const eng = engineRef.current;
      if (!wrapper || !eng) return;

      let lastTargetW = -1;
      let lastTargetH = -1;

      const updateSize = () => {
        const rect = wrapper.getBoundingClientRect();
        const availW = Math.max(240, rect.width - (screenPreview === 'full' ? 0 : 48));
        const availH = Math.max(200, rect.height - (screenPreview === 'full' ? 0 : 48));

        let targetW = Math.floor(availW);
        let targetH = Math.floor(availH);

        const preset = SCREEN_PREVIEW_PRESETS.find((p) => p.id === screenPreview);
        if (preset && preset.width > 0 && preset.height > 0) {
          const aspect = preset.width / preset.height;
          if (availW / availH > aspect) {
            targetH = Math.floor(availH);
            targetW = Math.floor(targetH * aspect);
          } else {
            targetW = Math.floor(availW);
            targetH = Math.floor(targetW / aspect);
          }
        }

        if (targetW === lastTargetW && targetH === lastTargetH) {
          return;
        }
        lastTargetW = targetW;
        lastTargetH = targetH;

        setFrameDims((prev) => {
          const next = { w: targetW, h: targetH };
          return areFrameDimsEqual(prev, next) ? prev : next;
        });
        if (!eng.isExporting) {
          eng.camera.aspect = targetW / Math.max(1, targetH);
          eng.camera.updateProjectionMatrix();
          eng.renderer.setSize(targetW, targetH, false);
          eng.requestRender();
        }
      };

      updateSize();
      const ro = new ResizeObserver(updateSize);
      ro.observe(wrapper);
      return () => ro.disconnect();
    }, [screenPreview]);

    // Sync grid, transform mode/space/snap, selection, edit handles, and poly draw overlay
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;

      eng.gridHelper.visible = showGrid;
      eng.axesHelper.visible = showGrid;
      eng.sculptRing.visible = false;

      eng.transformControls.setSpace(transformSpace === 'world' ? 'world' : 'local');
      eng.transformControls.setTranslationSnap(snapGrid ? 0.25 : null);
      eng.transformControls.setRotationSnap(snapGrid ? THREE.MathUtils.degToRad(15) : null);
      eng.transformControls.setScaleSnap(snapGrid ? 0.1 : null);

      if (eng.transformControls.dragging || eng.isDraggingMultiObj || eng.isDraggingSubObj) {
        eng.requestRender();
        return;
      }

      const hasDirectorCam = nodes.some((n) => n.kind === 'camera');
      const isDirectorActive = cameraViewMode === 'director' && hasDirectorCam && studioMode === 'animate';
      // Keep OrbitControls enabled in Kamera Sinema (Director) mode so user can freely orbit/pan/zoom the cinema camera
      eng.controls.enabled = true;

      // Rebuild multi-select wireframe BoxHelpers
      while (eng.selectionOverlayGroup.children.length > 0) {
        const ch = eng.selectionOverlayGroup.children[0];
        eng.selectionOverlayGroup.remove(ch);
        if (ch instanceof THREE.BoxHelper) {
          ch.dispose();
        }
      }

      if (
        studioMode === 'animate' &&
        effectiveSelectedIds.length > 0 &&
        !isDirectorActive &&
        !texturePaintActive
      ) {
        const selSet = new Set(effectiveSelectedIds);
        const nodeMap = new Map(nodes.map((n) => [n.id, n]));
        const unlockedEntries: Array<{ id: string; obj: THREE.Object3D }> = [];
        eng.userRoot.updateMatrixWorld(true);
        for (const id of effectiveSelectedIds) {
          const obj = eng.objectMap.get(id);
          const meta = nodeMap.get(id);
          if (!obj || !meta) continue;
          let hasSelectedAncestor = false;
          let cursor = meta.parentId;
          const seen = new Set<string>();
          while (cursor && !seen.has(cursor)) {
            if (selSet.has(cursor)) {
              hasSelectedAncestor = true;
              break;
            }
            seen.add(cursor);
            cursor = nodeMap.get(cursor)?.parentId;
          }
          if (!meta.locked && !hasSelectedAncestor) {
            unlockedEntries.push({ id, obj });
          }
          if (obj.visible && (effectiveSelectedIds.length >= 2 || meta.kind === 'group')) {
            let showBox = true;
            if (meta.kind === 'group') {
              obj.updateMatrixWorld(true);
              const bounds = new THREE.Box3().setFromObject(obj);
              showBox = !bounds.isEmpty();
            }
            if (showBox) {
              const boxColor =
                id === selectedId
                  ? meta.kind === 'group' && effectiveSelectedIds.length === 1
                    ? 0x38bdf8
                    : 0xf59e0b
                  : 0x22d3ee;
              const helper = new THREE.BoxHelper(obj, boxColor);
              eng.selectionOverlayGroup.add(helper);
            }
          }
        }

        if (unlockedEntries.length === 1) {
          eng.transformControls.attach(unlockedEntries[0].obj);
          eng.transformControls.setMode(transformMode);
          eng.transformControls.setSpace(transformSpace === 'world' ? 'world' : 'local');
        } else if (unlockedEntries.length >= 2) {
          const combinedBox = new THREE.Box3();
          const fallbackCenter = new THREE.Vector3();
          let fallbackCount = 0;
          for (const e of unlockedEntries) {
            e.obj.updateMatrixWorld(true);
            const b = new THREE.Box3().setFromObject(e.obj);
            if (!b.isEmpty()) {
              combinedBox.union(b);
            } else {
              e.obj.getWorldPosition(_vec3B);
              fallbackCenter.add(_vec3B);
              fallbackCount++;
            }
          }
          if (!combinedBox.isEmpty()) {
            combinedBox.getCenter(_vec3A);
          } else if (fallbackCount > 0) {
            _vec3A.copy(fallbackCenter).divideScalar(fallbackCount);
          } else {
            _vec3A.set(0, 0, 0);
          }
          eng.multiProxy.position.copy(_vec3A);
          if (transformSpace !== 'world') {
            unlockedEntries[0].obj.getWorldQuaternion(_quatA);
            eng.multiProxy.quaternion.copy(_quatA);
          } else {
            eng.multiProxy.quaternion.identity();
          }
          eng.multiProxy.scale.set(1, 1, 1);
          eng.multiProxy.updateMatrixWorld();
          eng.transformControls.attach(eng.multiProxy);
          eng.transformControls.setMode(transformMode);
          eng.transformControls.setSpace(transformSpace === 'world' ? 'world' : 'local');
        } else {
          eng.transformControls.detach();
        }
      } else if (studioMode !== 'model_edit') {
        eng.transformControls.detach();
      }

      rebuildEditHandles();
      rebuildPolyOverlay();
      eng.requestRender();
    }, [
      selectedId,
      selectedIds,
      studioMode,
      editSubMode,
      transformMode,
      transformSpace,
      snapGrid,
      showGrid,
      nodes,
      cameraViewMode,
      selectedFaceIndices,
      selectedVertexIds,
      polyDrawPoints,
      polyDrawElevation,
      texturePaintActive,
    ]);

    // Sync OrbitControls left mouse button when Box Select tool is active
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const allowBoxLeftDrag =
        Boolean(boxSelectMode) &&
        !placeCursorMode &&
        !placeOrbitPivotMode &&
        !pickLookAtSurfaceMode &&
        !texturePaintActive &&
        (studioMode === 'animate' || studioMode === 'model_edit');
      eng.controls.mouseButtons.LEFT = allowBoxLeftDrag
        ? (null as unknown as THREE.MOUSE)
        : THREE.MOUSE.ROTATE;
      if (!allowBoxLeftDrag) {
        setMarqueeUi(null);
      }
    }, [boxSelectMode, placeCursorMode, placeOrbitPivotMode, pickLookAtSurfaceMode, texturePaintActive, studioMode]);

    // Apply keyframe timeline evaluation at currentTime
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;

      const activeCamState: {
        eval: { pos: Vec3Tuple; target: Vec3Tuple; fov: number } | null;
        nodeId: string | null;
      } = { eval: null, nodeId: null };
      const isDirectorActive = cameraViewMode === 'director' && studioMode === 'animate';

      // Sync parent-child hierarchy from node.parentId (for project load, storyboard switch, undo/redo)
      let hierarchyChanged = false;
      nodes.forEach((node) => {
        const obj = eng.objectMap.get(node.id);
        if (!obj) return;
        const parentRoot = node.parentId ? eng.objectMap.get(node.parentId) : undefined;
        const socketGroup =
          parentRoot && node.parentSocket
            ? resolveObjectSocketGroup(parentRoot, node.parentSocket)
            : undefined;
        const desiredParent = socketGroup ?? parentRoot ?? eng.userRoot;
        if (desiredParent !== obj && obj.parent !== desiredParent) {
          desiredParent.add(obj);
          hierarchyChanged = true;
        }
      });
      if (hierarchyChanged) {
        eng.userRoot.updateMatrixWorld(true);
      }

      nodes.forEach((node) => {
        const obj = eng.objectMap.get(node.id);
        if (!obj) return;

        const isDraggedObject =
          eng.transformControls.dragging &&
          (eng.transformControls.object === obj ||
            (eng.isDraggingMultiObj && eng.multiDragStartObjects.some((it) => it.id === node.id)));

        const isStagedPose = !isPlaying && stagedPoseNodeIds.includes(node.id);
        const isStagedMaterial = !isPlaying && stagedMaterialNodeIds.includes(node.id);
        let travelDistance = 0;
        let steerAngle = 0;
        if (node.keyframes.length > 0 && studioMode === 'animate') {
          const ev = evaluateNodeAtTime(node, currentTime);
          travelDistance = ev.travelDistance ?? 0;
          steerAngle = ev.steerAngle ?? 0;
          if (!isDraggedObject) {
            if (!isStagedPose) {
              obj.position.set(ev.position[0], ev.position[1], ev.position[2]);
              obj.rotation.set(ev.rotation[0], ev.rotation[1], ev.rotation[2]);
              obj.scale.set(ev.scale[0], ev.scale[1], ev.scale[2]);
              obj.visible = ev.visible ?? node.visible;
            } else {
              obj.position.set(node.position[0], node.position[1], node.position[2]);
              obj.rotation.set(node.rotation[0], node.rotation[1], node.rotation[2]);
              obj.scale.set(node.scale[0], node.scale[1], node.scale[2]);
              obj.visible = node.visible;
            }
          }
          if (
            !isStagedMaterial &&
            ev.hasMaterialTrack &&
            node.kind !== 'camera' &&
            node.kind !== 'light' &&
            node.kind !== 'group'
          ) {
            applyAnimatedMaterialOverrides(
              obj,
              ev.opacity,
              ev.emissiveIntensity,
              ev.color,
              node.kind !== 'realistic' &&
                node.assetKey !== 'callout_3d' &&
                node.assetKey !== 'counter_3d' &&
                node.assetKey !== 'flow_arrow_3d' &&
                node.assetKey !== 'pie_chart_3d' &&
                node.assetKey !== 'svg_extrude_3d' &&
                !node.assetKey?.startsWith('explainer_kit_') &&
                !isExplainerStoryPropId(node.assetKey) &&
                !node.assetKey?.startsWith('diorama_')
            );
          }

          if (node.kind === 'camera') {
            const tgt = isStagedPose
              ? (node.cameraTarget ?? [0, 0.9, 0])
              : (ev.cameraTarget ?? node.cameraTarget ?? [0, 0.9, 0]);
            if (!isDraggedObject) obj.lookAt(tgt[0], tgt[1], tgt[2]);
            if (isDirectorActive && !activeCamState.eval) {
              activeCamState.eval = {
                pos: isStagedPose ? node.position : ev.position,
                target: tgt,
                fov: isStagedPose
                  ? (node.cameraFov ?? 45)
                  : (ev.cameraFov ?? node.cameraFov ?? 45),
              };
              activeCamState.nodeId = node.id;
              obj.visible = false;
            }
          }
        } else {
          if (!isDraggedObject) {
            obj.position.set(node.position[0], node.position[1], node.position[2]);
            obj.rotation.set(node.rotation[0], node.rotation[1], node.rotation[2]);
            obj.scale.set(node.scale[0], node.scale[1], node.scale[2]);
            obj.visible = node.visible;
          }

          if (node.kind === 'camera') {
            const tgt = node.cameraTarget ?? [0, 0.9, 0];
            if (!isDraggedObject) obj.lookAt(tgt[0], tgt[1], tgt[2]);
            if (isDirectorActive && !activeCamState.eval) {
              activeCamState.eval = {
                pos: node.position,
                target: tgt,
                fov: node.cameraFov ?? 45,
              };
              activeCamState.nodeId = node.id;
              obj.visible = false;
            }
          }
        }

        const mixer = eng.mixerMap.get(node.id);
        if (mixer) {
          mixer.setTime(currentTime);
        }

        if (obj.userData?.humanRig) {
          const animT = studioMode === 'animate' ? currentTime : 0;
          const lipAmp =
            node.lipSyncEnabled && studioMode === 'animate'
              ? computeVoiceoverAmplitudeAtTime(animT, audioClips)
              : 0;
          applyCharacterRigAnimation(
            obj,
            node.characterAction ?? 'none',
            node.characterSpeed ?? 1,
            animT,
            lipAmp
          );
        }

        if (obj.userData?.explainerAnimRig) {
          updateExplainerDynamicRig(
            obj,
            studioMode === 'animate' ? currentTime : 0,
            travelDistance,
            steerAngle
          );
        }

        if (obj.userData?.sculptDemoRig) {
          if (studioMode === 'animate' && !node.hasCustomGeometry) {
            updateSculptDemoRig(obj, currentTime);
          } else {
            setSculptDemoHelpersVisible(obj, false);
          }
        }

        if (node.assetKey === 'callout_3d' || node.customCallout) {
          updateCallout3DTexture(obj, node.customCallout ?? DEFAULT_CALLOUT_CONFIG);
        } else if (node.assetKey === 'counter_3d' || node.customCounter) {
          updateAnimatedCounterAtTime(obj, node.customCounter ?? DEFAULT_COUNTER_CONFIG, currentTime);
        } else if (node.assetKey === 'flow_arrow_3d' || node.customFlowArrow) {
          updateFlowArrowAtTime(obj, node.customFlowArrow ?? DEFAULT_FLOW_ARROW_CONFIG, currentTime);
        } else if (node.assetKey === 'pie_chart_3d' || node.customPieChart) {
          updatePieChart3DAtTime(obj, node.customPieChart ?? DEFAULT_PIE_CHART_CONFIG, currentTime);
        } else if (node.assetKey === 'realistic_tree_hd') {
          updateRealisticTreeWind(obj, currentTime, (node.position[0] + node.position[2]) * 0.7);
        }
      });

      // Pass 2: Evaluate LookAt orbit + orientation constraints in world space after parent/child transforms & keyframes
      eng.userRoot.updateMatrixWorld(true);
      const draggedOrbitNodeId =
        eng.transformControls.dragging &&
        typeof eng.transformControls.object?.userData?.nodeId === 'string'
          ? (eng.transformControls.object.userData.nodeId as string)
          : undefined;
      evaluateSceneLookAtConstraints(nodes, (id) => eng.objectMap.get(id), {
        skipOrbitIds: draggedOrbitNodeId ? new Set([draggedOrbitNodeId]) : undefined,
        onOriented: (node, worldTarget) => {
          if (
            node.kind === 'camera' &&
            isDirectorActive &&
            activeCamState.eval &&
            activeCamState.nodeId === node.id
          ) {
            activeCamState.eval.target = [
              Number(worldTarget.x.toFixed(3)),
              Number(worldTarget.y.toFixed(3)),
              Number(worldTarget.z.toFixed(3)),
            ];
          }
        },
      });

      if (activeCamState.eval !== null && !isUserMovingDirectorRef.current) {
        const cam = activeCamState.eval;
        const [sx, sy, sz] = computeCameraShakeOffset(
          currentTime,
          effectsConfig?.cameraShake ?? 0,
          effectsConfig?.cameraShakeSpeed ?? 6
        );
        eng.camera.position.set(cam.pos[0] + sx, cam.pos[1] + sy, cam.pos[2] + sz);
        eng.camera.lookAt(cam.target[0] + sx * 0.45, cam.target[1] + sy * 0.45, cam.target[2]);
        eng.controls.target.set(cam.target[0], cam.target[1], cam.target[2]);
        if (Math.abs(eng.camera.fov - cam.fov) > 0.05) {
          eng.camera.fov = cam.fov;
          eng.camera.updateProjectionMatrix();
        }
      }

      updateStageContactShadowPlane(eng.stageContactShadow, effectsConfig);
      updateStudioParticleSystem(eng.particles, effectsConfig, currentTime);

      while (eng.motionPathGroup.children.length > 0) {
        const ch = eng.motionPathGroup.children[0] as THREE.Line;
        eng.motionPathGroup.remove(ch);
        ch.geometry.dispose();
      }
      if (showMotionPath && !isDirectorActive && studioMode === 'animate') {
        const pathTargets = nodes.filter((n) => n.id === selectedId || n.kind === 'camera');
        pathTargets.forEach((n) => {
          const line = buildMotionPathLine(n);
          if (line) eng.motionPathGroup.add(line);
        });
      }

      for (const child of eng.selectionOverlayGroup.children) {
        if (child instanceof THREE.BoxHelper) {
          child.update();
        }
      }
      eng.requestRender();
    }, [currentTime, nodes, selectedId, showMotionPath, cameraViewMode, studioMode, effectsConfig, audioClips, stagedPoseNodeIds, stagedMaterialNodeIds, isPlaying]);

    // Sync Orbit Pivot Target automatically when orbitPivotMode is 'selected', 'cursor', or 'origin'
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const hasDirectorCam = nodes.some((n) => n.kind === 'camera');
      const isDirectorActive =
        cameraViewMode === 'director' && hasDirectorCam && studioMode === 'animate';
      if (cameraViewMode !== 'orbit' || isDirectorActive || isUserOrbitingRef.current) {
        eng.requestRender();
        return;
      }

      const curTarget: Vec3Tuple = [
        eng.controls.target.x,
        eng.controls.target.y,
        eng.controls.target.z,
      ];

      if (orbitPivotMode === 'cursor') {
        if (!isVec3Close(curTarget, cursor3D)) {
          eng.controls.target.set(cursor3D[0], cursor3D[1], cursor3D[2]);
          eng.controls.update();
          notifyOrbitTarget([cursor3D[0], cursor3D[1], cursor3D[2]]);
          eng.requestRender();
        }
      } else if (orbitPivotMode === 'origin') {
        const origin: Vec3Tuple = [0, 0, 0];
        if (!isVec3Close(curTarget, origin)) {
          eng.controls.target.set(0, 0, 0);
          eng.controls.update();
          notifyOrbitTarget(origin);
          eng.requestRender();
        }
      } else if (orbitPivotMode === 'selected') {
        const c = computeSelectionCenterVec();
        if (c) {
          const desired: Vec3Tuple = [c.x, c.y, c.z];
          if (!isVec3Close(curTarget, desired)) {
            eng.controls.target.copy(c);
            eng.controls.update();
            notifyOrbitTarget();
            eng.requestRender();
          }
        }
      } else {
        eng.requestRender();
      }
    }, [
      orbitPivotMode,
      placeOrbitPivotMode,
      cursor3D,
      selectedId,
      selectedIds,
      studioMode,
      editSubMode,
      selectedFaceIndices,
      selectedVertexIds,
      nodes,
      cameraViewMode,
      currentTime,
    ]);

    // Smooth Keyboard Camera Movement (WASD / Arrow keys / Q-E, Shift for boost) in Kamera Sinema mode
    useEffect(() => {
      if (cameraViewMode !== 'director' || studioMode !== 'animate') return;

      const pressed = new Set<string>();
      let rafId = 0;
      let lastTs = 0;
      const moveKeys = new Set([
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'KeyQ',
        'KeyE',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
      ]);
      const fwd = new THREE.Vector3();
      const right = new THREE.Vector3();
      const delta = new THREE.Vector3();

      const isTypingTarget = (target: EventTarget | null) => {
        const el = target as HTMLElement | null;
        if (!el) return false;
        const tag = el.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
      };

      const commitCam = () => {
        const eng = engineRef.current;
        const p = propsRef.current;
        if (!eng) return;
        const camNode = p.nodes.find((n) => n.kind === 'camera');
        if (!camNode || camNode.locked) return;
        const pos: Vec3Tuple = [
          Number(eng.camera.position.x.toFixed(3)),
          Number(eng.camera.position.y.toFixed(3)),
          Number(eng.camera.position.z.toFixed(3)),
        ];
        const tgt: Vec3Tuple = [
          Number(eng.controls.target.x.toFixed(3)),
          Number(eng.controls.target.y.toFixed(3)),
          Number(eng.controls.target.z.toFixed(3)),
        ];
        p.onDirectorCameraMove?.(camNode.id, pos, tgt);
      };

      const tick = (ts: number) => {
        if (pressed.size === 0) {
          rafId = 0;
          return;
        }
        const eng = engineRef.current;
        const p = propsRef.current;
        if (!eng || p.cameraViewMode !== 'director' || p.studioMode !== 'animate') {
          pressed.clear();
          isUserMovingDirectorRef.current = false;
          rafId = 0;
          return;
        }

        const dt = Math.min(0.08, Math.max(0.004, (ts - lastTs) / 1000));
        lastTs = ts;

        const boost = pressed.has('ShiftLeft') || pressed.has('ShiftRight') ? 2.6 : 1.0;
        const dist = eng.camera.position.distanceTo(eng.controls.target);
        const speed = Math.max(2.2, Math.min(18, dist * 0.72)) * boost;

        eng.camera.getWorldDirection(fwd);
        fwd.y = 0;
        if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
        fwd.normalize();
        right.crossVectors(fwd, _upAxis).normalize();

        delta.set(0, 0, 0);
        if (pressed.has('KeyW') || pressed.has('ArrowUp')) delta.add(fwd);
        if (pressed.has('KeyS') || pressed.has('ArrowDown')) delta.sub(fwd);
        if (pressed.has('KeyD') || pressed.has('ArrowRight')) delta.add(right);
        if (pressed.has('KeyA') || pressed.has('ArrowLeft')) delta.sub(right);
        if (pressed.has('KeyE')) delta.y += 1;
        if (pressed.has('KeyQ')) delta.y -= 1;

        if (delta.lengthSq() > 0) {
          delta.normalize().multiplyScalar(speed * dt);
          eng.camera.position.add(delta);
          eng.controls.target.add(delta);

          const camNode = p.nodes.find((n) => n.kind === 'camera');
          if (camNode && !camNode.locked) {
            const camObj = eng.objectMap.get(camNode.id);
            if (camObj) {
              camObj.position.copy(eng.camera.position);
              camObj.lookAt(eng.controls.target);
            }
          }
          eng.requestRender();
        }

        rafId = requestAnimationFrame(tick);
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          if (pressed.size > 0) pressed.add(e.code);
          return;
        }
        if (!moveKeys.has(e.code)) return;

        const p = propsRef.current;
        const camNode = p.nodes.find((n) => n.kind === 'camera');
        if (!camNode || camNode.locked) return;

        e.preventDefault();
        if (p.isPlaying) p.onPlaybackStop();
        isUserMovingDirectorRef.current = true;
        if (e.shiftKey) pressed.add('ShiftLeft');
        pressed.add(e.code);

        if (!rafId) {
          lastTs = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      };

      const onKeyUp = (e: KeyboardEvent) => {
        const hadMove = pressed.has(e.code);
        pressed.delete(e.code);
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          pressed.delete('ShiftLeft');
          pressed.delete('ShiftRight');
        }
        const stillMoving = Array.from(pressed).some((k) => moveKeys.has(k));
        if (hadMove && !stillMoving) {
          pressed.clear();
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          if (isUserMovingDirectorRef.current) {
            commitCam();
            isUserMovingDirectorRef.current = false;
          }
        }
      };

      const onBlur = () => {
        if (pressed.size > 0 || isUserMovingDirectorRef.current) {
          pressed.clear();
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          commitCam();
          isUserMovingDirectorRef.current = false;
        }
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
        if (rafId) cancelAnimationFrame(rafId);
        isUserMovingDirectorRef.current = false;
      };
    }, [cameraViewMode, studioMode]);

    // Playback loop (paced on software WebGL via afterDraw)
    useEffect(() => {
      const eng = engineRef.current;
      if (!isPlaying || !eng) return;

      let active = true;
      let timerId = 0;
      let lastPerf = performance.now();
      let simTime = propsRef.current.currentTime;

      const step = () => {
        if (!active) return;
        const now = performance.now();
        const dt = Math.min(0.1, (now - lastPerf) / 1000) * propsRef.current.playbackSpeed;
        lastPerf = now;

        simTime += dt;
        const dur = propsRef.current.duration;
        if (simTime >= dur) {
          if (propsRef.current.loopPlayback) {
            simTime = simTime % dur;
          } else {
            simTime = dur;
            propsRef.current.onTimeUpdate(simTime);
            propsRef.current.onPlaybackStop();
            return;
          }
        }

        propsRef.current.onTimeUpdate(simTime);

        if (eng.isSoftwareGl) {
          const gl = eng.renderer.getContext() as WebGL2RenderingContext | null;
          if (isWebGLContextLost(gl)) {
            timerId = window.setTimeout(step, 120);
            return;
          }
          const sync = gl && typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
          if (sync && gl) gl.flush();
          const poll = () => {
            if (!active) return;
            if (isWebGLContextLost(gl)) {
              if (sync && gl) {
                try {
                  gl.deleteSync(sync);
                } catch {
                  // ignore
                }
              }
              timerId = window.setTimeout(step, 120);
              return;
            }
            const st = sync && gl ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl?.SIGNALED;
            if (sync && gl && st === gl.UNSIGNALED) {
              timerId = window.setTimeout(poll, 5);
            } else {
              if (sync && gl) gl.deleteSync(sync);
              timerId = window.setTimeout(step, 80);
            }
          };
          timerId = window.setTimeout(poll, 5);
        } else {
          timerId = requestAnimationFrame(step);
        }
      };

      timerId = requestAnimationFrame(step);
      return () => {
        active = false;
        cancelAnimationFrame(timerId);
        clearTimeout(timerId);
      };
    }, [isPlaying]);

    useImperativeHandle(ref, () => ({
      registerObject: (id, obj, clips) => {
        const eng = engineRef.current;
        if (!eng) return;
        const prev = eng.objectMap.get(id);
        if (prev && prev !== obj) {
          if (eng.transformControls.object === prev) eng.transformControls.detach();
          prev.parent?.remove(prev);
        }
        eng.mixerMap.delete(id);
        eng.clipsMap.delete(id);

        obj.userData.nodeId = id;
        if (obj.parent !== eng.userRoot) {
          eng.userRoot.add(obj);
        }
        eng.objectMap.set(id, obj);

        if (clips && clips.length > 0) {
          eng.clipsMap.set(id, clips);
          const mixer = new THREE.AnimationMixer(obj);
          const action = mixer.clipAction(clips[0]);
          action.play();
          mixer.setTime(propsRef.current.currentTime);
          eng.mixerMap.set(id, mixer);
        }
        eng.requestRender();
      },
      setObjectAnimations: (id, clips, options) => {
        const eng = engineRef.current;
        if (!eng) return;
        const obj = eng.objectMap.get(id);
        if (!obj) return;
        eng.mixerMap.delete(id);
        if (clips && clips.length > 0) {
          eng.clipsMap.set(id, clips);
          const wanted = options?.clipName?.trim().toLowerCase();
          const chosen =
            (wanted
              ? clips.find((c) => (c.name || '').trim().toLowerCase() === wanted) ??
                clips.find((c) => (c.name || '').trim().toLowerCase().includes(wanted))
              : undefined) ?? clips[0];
          const mixer = new THREE.AnimationMixer(obj);
          const action = mixer.clipAction(chosen);
          if (options?.loop === false) {
            action.setLoop(THREE.LoopOnce, 1);
            action.clampWhenFinished = true;
          } else {
            action.setLoop(THREE.LoopRepeat, Infinity);
          }
          if (typeof options?.speed === 'number' && Number.isFinite(options.speed)) {
            action.timeScale = Math.max(-5, Math.min(5, options.speed));
          }
          action.play();
          mixer.setTime(propsRef.current.currentTime);
          eng.mixerMap.set(id, mixer);
        } else {
          eng.clipsMap.delete(id);
        }
        eng.requestRender();
      },
      updateObjectClipPlayback: (id, options) => {
        const eng = engineRef.current;
        if (!eng) return;
        const obj = eng.objectMap.get(id);
        const clips = eng.clipsMap.get(id);
        if (!obj || !clips || clips.length === 0) return;
        eng.mixerMap.delete(id);
        const wanted = options?.clipName?.trim().toLowerCase();
        const chosen =
          (wanted
            ? clips.find((c) => (c.name || '').trim().toLowerCase() === wanted) ??
              clips.find((c) => (c.name || '').trim().toLowerCase().includes(wanted))
            : undefined) ?? clips[0];
        const mixer = new THREE.AnimationMixer(obj);
        const action = mixer.clipAction(chosen);
        if (options?.loop === false) {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        } else {
          action.setLoop(THREE.LoopRepeat, Infinity);
        }
        if (typeof options?.speed === 'number' && Number.isFinite(options.speed)) {
          action.timeScale = Math.max(-5, Math.min(5, options.speed));
        }
        action.play();
        mixer.setTime(propsRef.current.currentTime);
        eng.mixerMap.set(id, mixer);
        eng.requestRender();
      },
      removeObject: (id) => {
        const eng = engineRef.current;
        if (!eng) return;
        const obj = eng.objectMap.get(id);
        if (obj) {
          if (eng.transformControls.object === obj) eng.transformControls.detach();
          obj.parent?.remove(obj);
          eng.objectMap.delete(id);
        }
        eng.mixerMap.delete(id);
        eng.clipsMap.delete(id);
        eng.requestRender();
      },
      setObjectParent: (childId, parentId, keepWorldTransform = true, socket) => {
        const eng = engineRef.current;
        if (!eng) return null;
        const child = eng.objectMap.get(childId);
        if (!child) return null;
        const parentRoot = parentId ? eng.objectMap.get(parentId) : undefined;
        const socketGroup =
          parentRoot && socket ? resolveObjectSocketGroup(parentRoot, socket) : undefined;
        const targetParent = socketGroup ?? parentRoot ?? eng.userRoot;
        if (!targetParent || targetParent === child) return null;
        // Guard against cycles (cannot attach ancestor inside its own descendant)
        let cursor: THREE.Object3D | null = targetParent;
        while (cursor) {
          if (cursor === child) return null;
          cursor = cursor.parent;
        }
        eng.userRoot.updateMatrixWorld(true);
        if (keepWorldTransform) {
          targetParent.attach(child);
        } else if (child.parent !== targetParent) {
          targetParent.add(child);
        }
        child.updateMatrixWorld(true);
        eng.requestRender();
        return {
          position: [
            Number(child.position.x.toFixed(3)),
            Number(child.position.y.toFixed(3)),
            Number(child.position.z.toFixed(3)),
          ],
          rotation: [
            Number(child.rotation.x.toFixed(3)),
            Number(child.rotation.y.toFixed(3)),
            Number(child.rotation.z.toFixed(3)),
          ],
          scale: [
            Number(child.scale.x.toFixed(3)),
            Number(child.scale.y.toFixed(3)),
            Number(child.scale.z.toFixed(3)),
          ],
        };
      },
      shiftObjectPivotToWorld: (id, worldPoint) => {
        const eng = engineRef.current;
        if (!eng) return null;
        const obj = eng.objectMap.get(id);
        if (!obj) return null;
        eng.userRoot.updateMatrixWorld(true);
        const worldTarget = new THREE.Vector3(worldPoint[0], worldPoint[1], worldPoint[2]);
        const deltaLocalVec = obj.worldToLocal(worldTarget.clone());
        const deltaLocal: Vec3Tuple = [
          Number(deltaLocalVec.x.toFixed(4)),
          Number(deltaLocalVec.y.toFixed(4)),
          Number(deltaLocalVec.z.toFixed(4)),
        ];
        if (deltaLocalVec.lengthSq() >= 1e-10) {
          applyPivotDeltaToObject(obj, deltaLocal);
          const parent = obj.parent ?? eng.userRoot;
          const nextLocalPos = parent.worldToLocal(worldTarget.clone());
          obj.position.copy(nextLocalPos);
          obj.updateMatrixWorld(true);
        }
        rebuildEditHandles();
        eng.requestRender();
        return {
          position: [
            Number(obj.position.x.toFixed(3)),
            Number(obj.position.y.toFixed(3)),
            Number(obj.position.z.toFixed(3)),
          ],
          pivotDelta: deltaLocal,
        };
      },
      getObjectLocalBounds: (id) => {
        const eng = engineRef.current;
        if (!eng) return null;
        const obj = eng.objectMap.get(id);
        if (!obj) return null;
        return getObjectLocalBounds(obj);
      },
      convertWorldPointToNodeLocal: (id, worldPoint) => {
        const eng = engineRef.current;
        if (!eng) return null;
        const obj = eng.objectMap.get(id);
        if (!obj) return null;
        eng.userRoot.updateMatrixWorld(true);
        const local = worldPointToObjectLocalSurface(obj, worldPoint);
        return [
          Number(local[0].toFixed(5)),
          Number(local[1].toFixed(5)),
          Number(local[2].toFixed(5)),
        ];
      },
      computeLookAtOrbitOffset: (nodeId, targetId) => {
        const eng = engineRef.current;
        if (!eng) return null;
        const obj = eng.objectMap.get(nodeId);
        const targetObj = eng.objectMap.get(targetId);
        if (!obj || !targetObj) return null;
        eng.userRoot.updateMatrixWorld(true);
        return computeLookAtOrbitLocalOffset(obj, targetObj);
      },
      clearScene: () => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.transformControls.detach();
        eng.objectMap.forEach((obj) => {
          obj.parent?.remove(obj);
        });
        eng.objectMap.clear();
        eng.mixerMap.clear();
        eng.clipsMap.clear();
        eng.undoMap.clear();
        eng.redoMap.clear();
        eng.requestRender();
      },
      getObject: (id) => engineRef.current?.objectMap.get(id),
      getObjectClips: (id) => engineRef.current?.clipsMap.get(id),
      getAllSceneGroup: () => engineRef.current?.userRoot ?? null,
      focusObject: (id) => {
        const eng = engineRef.current;
        if (!eng) return;
        const p = propsRef.current;

        const center = new THREE.Vector3();
        const sphere = new THREE.Sphere();
        let framedSubElements = false;

        if (p.studioMode === 'model_edit' && id === p.selectedId && eng.activeClusterIds.length > 0) {
          const mesh = findEditableMesh(eng.objectMap.get(id) ?? null);
          if (mesh) {
            mesh.updateWorldMatrix(true, false);
            const subBox = new THREE.Box3();
            for (const cid of eng.activeClusterIds) {
              if (eng.clusters[cid]) {
                _vec3A.copy(eng.clusters[cid].position).applyMatrix4(mesh.matrixWorld);
                subBox.expandByPoint(_vec3A);
              }
            }
            if (!subBox.isEmpty()) {
              subBox.getCenter(center);
              subBox.getBoundingSphere(sphere);
              sphere.radius = Math.max(0.45, sphere.radius);
              framedSubElements = true;
            }
          }
        }

        if (!framedSubElements) {
          const obj = eng.objectMap.get(id);
          if (!obj) return;
          obj.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(obj);
          if (box.isEmpty()) {
            obj.getWorldPosition(center);
            sphere.radius = 1.0;
          } else {
            box.getCenter(center);
            box.getBoundingSphere(sphere);
          }
        }

        const radius = Math.max(0.55, Math.min(40, sphere.radius));
        const fovRad = THREE.MathUtils.degToRad(eng.camera.fov || 45);
        const aspect = Math.max(0.5, eng.camera.aspect || 1.6);
        const hFovRad = 2 * Math.atan(Math.tan(fovRad / 2) * aspect);
        const limitingFov = Math.min(fovRad, hFovRad);
        const rawDist = (radius / Math.sin(limitingFov / 2)) * 1.38;
        const dist = Math.max(
          eng.controls.minDistance + 1.2,
          Math.min(eng.controls.maxDistance * 0.88, rawDist)
        );

        // Frame along current viewing direction (or default 3/4 diagonal if straight overhead/coincident)
        const dir = eng.camera.position.clone().sub(eng.controls.target);
        if (dir.lengthSq() < 0.01) {
          dir.set(0.65, 0.42, 0.72);
        }
        dir.normalize();
        // Keep a pleasant elevated framing angle above ground
        dir.y = Math.max(0.24, Math.min(0.62, dir.y));
        dir.normalize();

        eng.controls.target.copy(center);
        eng.camera.position.copy(center).addScaledVector(dir, dist);
        eng.camera.lookAt(center);
        eng.controls.update();
        flashOrbitPivotMarker(1400);
        notifyOrbitTarget();
        eng.requestRender();
      },
      focusSelection: () => {
        const eng = engineRef.current;
        if (!eng) return;
        const p = propsRef.current;
        if (p.studioMode === 'model_edit' && p.selectedId) {
          const mesh = findEditableMesh(eng.objectMap.get(p.selectedId) ?? null);
          if (mesh && eng.activeClusterIds.length > 0) {
            mesh.updateWorldMatrix(true, false);
            const subBox = new THREE.Box3();
            for (const cid of eng.activeClusterIds) {
              if (eng.clusters[cid]) {
                _vec3A.copy(eng.clusters[cid].position).applyMatrix4(mesh.matrixWorld);
                subBox.expandByPoint(_vec3A);
              }
            }
            if (!subBox.isEmpty()) {
              const center = subBox.getCenter(new THREE.Vector3());
              const sphere = subBox.getBoundingSphere(new THREE.Sphere());
              const radius = Math.max(0.45, Math.min(40, sphere.radius));
              const fovRad = THREE.MathUtils.degToRad(eng.camera.fov || 45);
              const aspect = Math.max(0.5, eng.camera.aspect || 1.6);
              const limitingFov = Math.min(fovRad, 2 * Math.atan(Math.tan(fovRad / 2) * aspect));
              const dist = Math.max(
                eng.controls.minDistance + 0.9,
                Math.min(eng.controls.maxDistance * 0.88, (radius / Math.sin(limitingFov / 2)) * 1.45)
              );
              const dir = eng.camera.position.clone().sub(eng.controls.target);
              if (dir.lengthSq() < 0.01) dir.set(0.65, 0.42, 0.72);
              dir.normalize();
              eng.controls.target.copy(center);
              eng.camera.position.copy(center).addScaledVector(dir, dist);
              eng.camera.lookAt(center);
              eng.controls.update();
              flashOrbitPivotMarker(1400);
              notifyOrbitTarget();
              eng.requestRender();
              return;
            }
          }
        }
        if (p.selectedIds.length >= 2) {
          eng.userRoot.updateMatrixWorld(true);
          const box = new THREE.Box3();
          for (const id of p.selectedIds) {
            const o = eng.objectMap.get(id);
            if (!o) continue;
            o.updateMatrixWorld(true);
            const b = new THREE.Box3().setFromObject(o);
            if (!b.isEmpty()) box.union(b);
          }
          if (!box.isEmpty()) {
            const center = box.getCenter(new THREE.Vector3());
            const sphere = box.getBoundingSphere(new THREE.Sphere());
            const radius = Math.max(0.6, Math.min(45, sphere.radius));
            const fovRad = THREE.MathUtils.degToRad(eng.camera.fov || 45);
            const aspect = Math.max(0.5, eng.camera.aspect || 1.6);
            const limitingFov = Math.min(fovRad, 2 * Math.atan(Math.tan(fovRad / 2) * aspect));
            const dist = Math.max(
              eng.controls.minDistance + 1.2,
              Math.min(eng.controls.maxDistance * 0.88, (radius / Math.sin(limitingFov / 2)) * 1.38)
            );
            const dir = eng.camera.position.clone().sub(eng.controls.target);
            if (dir.lengthSq() < 0.01) dir.set(0.65, 0.42, 0.72);
            dir.y = Math.max(0.24, Math.min(0.62, dir.y));
            dir.normalize();
            eng.controls.target.copy(center);
            eng.camera.position.copy(center).addScaledVector(dir, dist);
            eng.camera.lookAt(center);
            eng.controls.update();
            flashOrbitPivotMarker(1400);
            notifyOrbitTarget();
            eng.requestRender();
            return;
          }
        }
        if (p.selectedId) {
          const obj = eng.objectMap.get(p.selectedId);
          if (obj) {
            obj.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(obj);
            const center = new THREE.Vector3();
            const sphere = new THREE.Sphere();
            if (box.isEmpty()) {
              obj.getWorldPosition(center);
              sphere.radius = 1.0;
            } else {
              box.getCenter(center);
              box.getBoundingSphere(sphere);
            }
            const radius = Math.max(0.55, Math.min(40, sphere.radius));
            const fovRad = THREE.MathUtils.degToRad(eng.camera.fov || 45);
            const aspect = Math.max(0.5, eng.camera.aspect || 1.6);
            const limitingFov = Math.min(fovRad, 2 * Math.atan(Math.tan(fovRad / 2) * aspect));
            const dist = Math.max(
              eng.controls.minDistance + 1.2,
              Math.min(eng.controls.maxDistance * 0.88, (radius / Math.sin(limitingFov / 2)) * 1.38)
            );
            const dir = eng.camera.position.clone().sub(eng.controls.target);
            if (dir.lengthSq() < 0.01) dir.set(0.65, 0.42, 0.72);
            dir.normalize();
            dir.y = Math.max(0.24, Math.min(0.62, dir.y));
            dir.normalize();
            eng.controls.target.copy(center);
            eng.camera.position.copy(center).addScaledVector(dir, dist);
            eng.camera.lookAt(center);
            eng.controls.update();
            flashOrbitPivotMarker(1400);
            notifyOrbitTarget();
            eng.requestRender();
          }
        }
      },
      focusCursor3D: () => {
        const eng = engineRef.current;
        if (!eng) return;
        const c = propsRef.current.cursor3D;
        const center = new THREE.Vector3(c[0], c[1], c[2]);
        const curDist = eng.camera.position.distanceTo(eng.controls.target);
        const dist = Math.max(2.8, Math.min(eng.controls.maxDistance * 0.8, curDist || 7.5));
        const dir = eng.camera.position.clone().sub(eng.controls.target);
        if (dir.lengthSq() < 0.01) dir.set(0.65, 0.42, 0.72);
        dir.normalize();
        eng.controls.target.copy(center);
        eng.camera.position.copy(center).addScaledVector(dir, dist);
        eng.camera.lookAt(center);
        eng.controls.update();
        flashOrbitPivotMarker(1500);
        notifyOrbitTarget([c[0], c[1], c[2]]);
        eng.requestRender();
      },
      setOrbitTarget: (target, frameDistance) => {
        const eng = engineRef.current;
        if (!eng) return;
        const center = new THREE.Vector3(target[0], target[1], target[2]);
        if (frameDistance !== undefined) {
          const curDist = eng.camera.position.distanceTo(eng.controls.target);
          const dist =
            frameDistance === 'auto'
              ? Math.max(3.2, Math.min(eng.controls.maxDistance * 0.8, curDist || 7.5))
              : Math.max(eng.controls.minDistance + 0.5, Math.min(eng.controls.maxDistance * 0.9, frameDistance));
          const dir = eng.camera.position.clone().sub(eng.controls.target);
          if (dir.lengthSq() < 0.01) dir.set(0.65, 0.42, 0.72);
          dir.normalize();
          eng.camera.position.copy(center).addScaledVector(dir, dist);
        }
        eng.controls.target.copy(center);
        eng.camera.lookAt(center);
        eng.controls.update();
        flashOrbitPivotMarker(1500);
        notifyOrbitTarget([
          Number(center.x.toFixed(3)),
          Number(center.y.toFixed(3)),
          Number(center.z.toFixed(3)),
        ]);
        eng.requestRender();
      },
      getOrbitTarget: () => {
        const eng = engineRef.current;
        if (!eng) return [0, 0.9, 0];
        return [
          Number(eng.controls.target.x.toFixed(3)),
          Number(eng.controls.target.y.toFixed(3)),
          Number(eng.controls.target.z.toFixed(3)),
        ];
      },
      getSelectionWorldCenter: () => {
        const v = computeSelectionCenterVec();
        if (!v) return null;
        return [
          Number(v.x.toFixed(2)),
          Number(v.y.toFixed(2)),
          Number(v.z.toFixed(2)),
        ];
      },
      setCameraPreset: (preset) => {
        const eng = engineRef.current;
        if (!eng) return;
        const pivotMode = propsRef.current.orbitPivotMode ?? 'free';
        if (pivotMode !== 'free' && preset !== 'cinematic') {
          const cx = eng.controls.target.x;
          const cy = eng.controls.target.y;
          const cz = eng.controls.target.z;
          const dist = Math.max(
            4.5,
            Math.min(26, eng.camera.position.distanceTo(eng.controls.target) || 8)
          );
          if (preset === 'front') {
            eng.camera.position.set(cx, cy + dist * 0.06, cz + dist);
          } else if (preset === 'top') {
            eng.camera.position.set(cx, cy + dist, cz + 0.01);
          } else if (preset === 'side') {
            eng.camera.position.set(cx + dist, cy + dist * 0.06, cz);
          } else {
            eng.camera.position.set(cx + dist * 0.62, cy + dist * 0.42, cz + dist * 0.72);
          }
          eng.camera.fov = 45;
          eng.camera.updateProjectionMatrix();
          eng.controls.update();
          flashOrbitPivotMarker(1200);
          eng.requestRender();
          return;
        }
        if (preset === 'front') {
          eng.camera.position.set(0, 1.5, 8);
          eng.controls.target.set(0, 1, 0);
        } else if (preset === 'top') {
          eng.camera.position.set(0, 10, 0.01);
          eng.controls.target.set(0, 0, 0);
        } else if (preset === 'side') {
          eng.camera.position.set(8, 1.5, 0);
          eng.controls.target.set(0, 1, 0);
        } else if (preset === 'cinematic') {
          eng.camera.position.set(4.5, 2.2, 5.2);
          eng.controls.target.set(0, 1.1, 0);
        } else {
          eng.camera.position.set(5.2, 3.6, 6.2);
          eng.controls.target.set(0, 0.9, 0);
        }
        eng.camera.fov = 45;
        eng.camera.updateProjectionMatrix();
        eng.controls.update();
        notifyOrbitTarget();
        eng.requestRender();
      },
      refreshEditHandles: () => {
        rebuildEditHandles();
        engineRef.current?.requestRender();
      },
      pushGeoSnapshot: (id) => {
        pushGeoSnapshotInternal(id);
      },
      captureMeshGeometry: (id) => {
        const eng = engineRef.current;
        if (!eng) return null;
        const mesh = findEditableMesh(eng.objectMap.get(id) ?? null);
        return mesh ? mesh.geometry.clone() : null;
      },
      restoreMeshGeometry: (id, geo) => {
        const eng = engineRef.current;
        if (!eng) return false;
        const mesh = findEditableMesh(eng.objectMap.get(id) ?? null);
        if (!mesh) return false;
        mesh.geometry.dispose();
        mesh.geometry = geo.clone();
        rebuildEditHandles();
        eng.requestRender();
        return true;
      },
      undoGeo: (id) => {
        const eng = engineRef.current;
        if (!eng) return false;
        const stack = eng.undoMap.get(id);
        const mesh = findEditableMesh(eng.objectMap.get(id) ?? null);
        if (!stack || stack.length === 0 || !mesh) return false;
        const prevGeo = stack.pop()!;
        const redo = eng.redoMap.get(id) ?? [];
        redo.push(mesh.geometry.clone());
        eng.redoMap.set(id, redo);
        mesh.geometry.dispose();
        mesh.geometry = prevGeo;
        rebuildEditHandles();
        eng.requestRender();
        return true;
      },
      redoGeo: (id) => {
        const eng = engineRef.current;
        if (!eng) return false;
        const redo = eng.redoMap.get(id);
        const mesh = findEditableMesh(eng.objectMap.get(id) ?? null);
        if (!redo || redo.length === 0 || !mesh) return false;
        const nextGeo = redo.pop()!;
        const stack = eng.undoMap.get(id) ?? [];
        stack.push(mesh.geometry.clone());
        eng.undoMap.set(id, stack);
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        rebuildEditHandles();
        eng.requestRender();
        return true;
      },
      selectAllSubElements: () => {
        const eng = engineRef.current;
        const selId = propsRef.current.selectedId;
        const subMode = propsRef.current.editSubMode;
        if (!eng || !selId) return;
        const mesh = findEditableMesh(eng.objectMap.get(selId) ?? null);
        if (!mesh) return;
        if (subMode === 'face') {
          const posAttr = mesh.geometry.attributes.position;
          const triCount = mesh.geometry.index
            ? Math.floor(mesh.geometry.index.count / 3)
            : Math.floor(posAttr.count / 3);
          propsRef.current.onFacesSelected(Array.from({ length: triCount }, (_, i) => i));
        } else {
          propsRef.current.onVertexIdsSelected(eng.clusters.map((c) => c.id));
        }
      },
      requestRender: () => engineRef.current?.requestRender(),
      getPreviewPixelSize: () => ({ width: frameDims.w, height: frameDims.h }),
      captureCompositedDataUrl: async () => {
        const eng = engineRef.current;
        if (!eng || isWebGLContextLost(eng.renderer.getContext())) return null;
        const prevTc = eng.transformControls.getHelper().visible;
        const prevCur = eng.cursor3DGroup.visible;
        const prevPivot = eng.orbitPivotGroup.visible;
        const prevLookAt = eng.lookAtHelperGroup.visible;
        const prevSel = eng.selectionOverlayGroup.visible;
        const prevObjAxes = eng.objectPivotAxes.visible;
        eng.transformControls.getHelper().visible = false;
        eng.cursor3DGroup.visible = false;
        eng.orbitPivotGroup.visible = false;
        eng.lookAtHelperGroup.visible = false;
        eng.selectionOverlayGroup.visible = false;
        eng.objectPivotAxes.visible = false;
        eng.renderer.render(eng.scene, eng.camera);

        const src = eng.renderer.domElement;
        const outCanvas = document.createElement('canvas');
        outCanvas.width = Math.max(1, src.width);
        outCanvas.height = Math.max(1, src.height);
        const ctx = outCanvas.getContext('2d');
        const comp = propsRef.current.compositingConfig;
        if (ctx) {
          if (comp?.enabled) {
            const tempFilter =
              comp.temperature > 0.02
                ? ` sepia(${(comp.temperature * 0.35).toFixed(2)})`
                : comp.temperature < -0.02
                ? ` hue-rotate(${Math.round(comp.temperature * 18)}deg)`
                : '';
            ctx.filter = `brightness(${comp.exposure}) contrast(${comp.contrast}) saturate(${comp.saturation})${tempFilter}`;
            ctx.drawImage(src, 0, 0, outCanvas.width, outCanvas.height);
            ctx.filter = 'none';

            if (comp.bloom > 0.01) {
              ctx.save();
              ctx.globalCompositeOperation = 'screen';
              ctx.globalAlpha = Math.min(0.65, comp.bloom * 0.55);
              ctx.filter = `blur(${Math.round(8 + comp.bloom * 16)}px) brightness(${(1 + comp.bloom * 0.4).toFixed(2)})`;
              ctx.drawImage(src, 0, 0, outCanvas.width, outCanvas.height);
              ctx.restore();
            }

            const edgeVal = Math.max(comp.vignette, comp.dofStrength * 0.65);
            if (edgeVal > 0.01) {
              const cx = outCanvas.width / 2;
              const cy = outCanvas.height / 2;
              const r = Math.hypot(cx, cy);
              const grad = ctx.createRadialGradient(cx, cy, r * 0.36, cx, cy, r);
              grad.addColorStop(0, 'rgba(2,6,23,0)');
              grad.addColorStop(1, `rgba(2,6,23,${Math.min(0.85, edgeVal * 0.78).toFixed(3)})`);
              ctx.fillStyle = grad;
              ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
            }
          } else {
            ctx.drawImage(src, 0, 0, outCanvas.width, outCanvas.height);
          }
        }

        eng.transformControls.getHelper().visible = prevTc;
        eng.cursor3DGroup.visible = prevCur;
        eng.orbitPivotGroup.visible = prevPivot;
        eng.lookAtHelperGroup.visible = prevLookAt;
        eng.selectionOverlayGroup.visible = prevSel;
        eng.objectPivotAxes.visible = prevObjAxes;
        eng.requestRender();
        return outCanvas.toDataURL('image/png');
      },
      captureDiagnosticAngleDataUrl: async (angle: 'top_iso' | 'side_alt' | 'front_34') => {
        const eng = engineRef.current;
        if (!eng || isWebGLContextLost(eng.renderer.getContext())) return null;
        const src = eng.renderer.domElement;
        const aspect = Math.max(0.25, (src.width || 1) / Math.max(1, src.height || 1));

        // Frame core non-ground scene bounds so huge terrain slabs don't push the QA camera miles away
        const coreBox = new THREE.Box3();
        const fallbackBox = new THREE.Box3();
        const tmpBox = new THREE.Box3();
        eng.userRoot.updateWorldMatrix(true, true);
        eng.userRoot.children.forEach((child) => {
          if (!child.visible || child.userData?.isStudioHelper) return;
          tmpBox.setFromObject(child);
          if (tmpBox.isEmpty()) return;
          fallbackBox.union(tmpBox);
          const sz = tmpBox.getSize(new THREE.Vector3());
          const isHugeFlatGround = Math.max(sz.x, sz.z) > 16 && sz.y < 1.2;
          if (!isHugeFlatGround) {
            coreBox.union(tmpBox);
          }
        });
        const targetBox = coreBox.isEmpty() ? fallbackBox : coreBox;
        if (targetBox.isEmpty()) return null;

        const center = targetBox.getCenter(new THREE.Vector3());
        const size = targetBox.getSize(new THREE.Vector3());
        const radius = Math.max(0.9, Math.min(18, size.length() * 0.55));
        const dist = radius / Math.sin(THREE.MathUtils.degToRad(21));

        const qaCam = new THREE.PerspectiveCamera(42, aspect, 0.05, Math.max(200, dist * 8));
        if (angle === 'top_iso') {
          qaCam.position.set(center.x + dist * 0.52, center.y + dist * 0.88, center.z + dist * 0.52);
        } else if (angle === 'front_34') {
          qaCam.position.set(
            center.x + dist * 0.62,
            center.y + Math.max(0.5, size.y * 0.35) + dist * 0.32,
            center.z + dist * 0.72
          );
        } else {
          // Place on the opposite side of the active camera horizontally so inverted/hidden faces are revealed
          const activeOffset = eng.camera.position.clone().sub(center);
          const sideSign = activeOffset.x >= 0 ? -1 : 1;
          qaCam.position.set(
            center.x + sideSign * dist * 0.88,
            center.y + Math.max(0.6, size.y * 0.45) + dist * 0.28,
            center.z + (activeOffset.z >= 0 ? 1 : -1) * dist * 0.42
          );
        }
        qaCam.lookAt(center);
        qaCam.updateMatrixWorld(true);

        const prevTc = eng.transformControls.getHelper().visible;
        const prevCur = eng.cursor3DGroup.visible;
        const prevPivot = eng.orbitPivotGroup.visible;
        const prevLookAt = eng.lookAtHelperGroup.visible;
        const prevSel = eng.selectionOverlayGroup.visible;
        const prevObjAxes = eng.objectPivotAxes.visible;
        eng.transformControls.getHelper().visible = false;
        eng.cursor3DGroup.visible = false;
        eng.orbitPivotGroup.visible = false;
        eng.lookAtHelperGroup.visible = false;
        eng.selectionOverlayGroup.visible = false;
        eng.objectPivotAxes.visible = false;

        eng.renderer.render(eng.scene, qaCam);
        const dataUrl = src.toDataURL('image/png');

        // Restore live view immediately with zero flicker or camera state mutation
        eng.transformControls.getHelper().visible = prevTc;
        eng.cursor3DGroup.visible = prevCur;
        eng.orbitPivotGroup.visible = prevPivot;
        eng.lookAtHelperGroup.visible = prevLookAt;
        eng.selectionOverlayGroup.visible = prevSel;
        eng.objectPivotAxes.visible = prevObjAxes;
        eng.renderer.render(eng.scene, eng.camera);
        return dataUrl;
      },
      takePngSnapshot: () => {
        const eng = engineRef.current;
        if (!eng || isWebGLContextLost(eng.renderer.getContext())) return;
        const prevTc = eng.transformControls.getHelper().visible;
        const prevCur = eng.cursor3DGroup.visible;
        const prevPivot = eng.orbitPivotGroup.visible;
        const prevLookAt = eng.lookAtHelperGroup.visible;
        const prevSel = eng.selectionOverlayGroup.visible;
        const prevObjAxes = eng.objectPivotAxes.visible;
        eng.transformControls.getHelper().visible = false;
        eng.cursor3DGroup.visible = false;
        eng.orbitPivotGroup.visible = false;
        eng.lookAtHelperGroup.visible = false;
        eng.selectionOverlayGroup.visible = false;
        eng.objectPivotAxes.visible = false;
        eng.renderer.render(eng.scene, eng.camera);

        const src = eng.renderer.domElement;
        const outCanvas = document.createElement('canvas');
        outCanvas.width = Math.max(1, src.width);
        outCanvas.height = Math.max(1, src.height);
        const ctx = outCanvas.getContext('2d');
        const comp = propsRef.current.compositingConfig;
        if (ctx) {
          if (comp?.enabled) {
            const tempFilter =
              comp.temperature > 0.02
                ? ` sepia(${(comp.temperature * 0.35).toFixed(2)})`
                : comp.temperature < -0.02
                ? ` hue-rotate(${Math.round(comp.temperature * 18)}deg)`
                : '';
            ctx.filter = `brightness(${comp.exposure}) contrast(${comp.contrast}) saturate(${comp.saturation})${tempFilter}`;
            ctx.drawImage(src, 0, 0, outCanvas.width, outCanvas.height);
            ctx.filter = 'none';
            if (comp.bloom > 0.01) {
              ctx.save();
              ctx.globalCompositeOperation = 'screen';
              ctx.globalAlpha = Math.min(0.65, comp.bloom * 0.55);
              ctx.filter = `blur(${Math.round(8 + comp.bloom * 16)}px) brightness(${(1 + comp.bloom * 0.4).toFixed(2)})`;
              ctx.drawImage(src, 0, 0, outCanvas.width, outCanvas.height);
              ctx.restore();
            }
            const edgeVal = Math.max(comp.vignette, comp.dofStrength * 0.65);
            if (edgeVal > 0.01) {
              const cx = outCanvas.width / 2;
              const cy = outCanvas.height / 2;
              const r = Math.hypot(cx, cy);
              const grad = ctx.createRadialGradient(cx, cy, r * 0.36, cx, cy, r);
              grad.addColorStop(0, 'rgba(2,6,23,0)');
              grad.addColorStop(1, `rgba(2,6,23,${Math.min(0.85, edgeVal * 0.78).toFixed(3)})`);
              ctx.fillStyle = grad;
              ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
            }
          } else {
            ctx.drawImage(src, 0, 0, outCanvas.width, outCanvas.height);
          }
        }

        outCanvas.toBlob((blob) => {
          eng.transformControls.getHelper().visible = prevTc;
          eng.cursor3DGroup.visible = prevCur;
          eng.orbitPivotGroup.visible = prevPivot;
          eng.lookAtHelperGroup.visible = prevLookAt;
          eng.selectionOverlayGroup.visible = prevSel;
          eng.objectPivotAxes.visible = prevObjAxes;
          eng.requestRender();
          if (blob) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `kinetix-snapshot-${Date.now()}.png`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }
        }, 'image/png');
      },
      applyLightingImmediate: (preset: EnvironmentPreset, cfg: SceneLightingConfig) => {
        const eng = engineRef.current;
        if (!eng) return;
        const isWorld =
          preset === 'daylight_world' ||
          preset === 'sunset_world' ||
          preset === 'night_world';
        if (isWorld) {
          const skyMode =
            preset === 'sunset_world'
              ? 'sunset'
              : preset === 'night_world'
              ? 'night'
              : 'daylight';
          const skyMat = eng.skyDome.material as THREE.MeshBasicMaterial;
          if (skyMat.map) skyMat.map.dispose();
          skyMat.map = createSkyDomeTexture(skyMode);
          skyMat.needsUpdate = true;
          eng.skyDome.visible = true;
          eng.floor.visible = false;
          eng.contactShadowPlane.visible = false;
          eng.scene.background = new THREE.Color(cfg.fogColor);
        } else {
          eng.skyDome.visible = false;
          eng.floor.visible = true;
          eng.contactShadowPlane.visible = cfg.shadowsEnabled && cfg.keyIntensity > 0.01;
          const isLight = preset === 'studio_light';
          eng.scene.background = new THREE.Color(isLight ? '#e2e8f0' : '#0f1218');
          const fm = eng.floor.material as THREE.MeshStandardMaterial;
          fm.color.set(isLight ? '#cbd5e1' : '#12161e');
        }
        const elev = THREE.MathUtils.degToRad(cfg.sunElevation);
        const azim = THREE.MathUtils.degToRad(cfg.sunAzimuth);
        const dist = 18;
        eng.keyLight.position.set(
          Math.cos(elev) * Math.sin(azim) * dist,
          Math.max(2, Math.sin(elev) * dist),
          Math.cos(elev) * Math.cos(azim) * dist
        );
        eng.keyLight.color.set(cfg.keyColor);
        eng.keyLight.intensity = cfg.keyIntensity;
        eng.keyLight.castShadow = !eng.isSoftwareGl && cfg.shadowsEnabled;
        eng.hemi.color.set(cfg.hemiSkyColor);
        eng.hemi.groundColor.set(cfg.hemiGroundColor);
        eng.hemi.intensity = cfg.hemiIntensity;
        eng.rimLight.color.set(cfg.rimColor);
        eng.rimLight.intensity = cfg.rimIntensity;
        if (eng.softbox) {
          eng.softbox.intensity = isWorld
            ? 0
            : Math.min(1.1, Math.max(0, cfg.keyIntensity * 0.38));
        }
        eng.renderer.toneMappingExposure = cfg.exposure;
        eng.scene.environmentIntensity = cfg.envIntensity;
        eng.scene.fog = cfg.fogEnabled
          ? new THREE.FogExp2(cfg.fogColor, cfg.fogDensity)
          : null;
      },
      getExportDriver: (getOverride): ExportFrameDriver | null => {
        const eng = engineRef.current;
        if (!eng) return null;
        const prevSize = { w: frameDims.w, h: frameDims.h };
        const prevGrid = eng.gridHelper.visible;
        const prevAxes = eng.axesHelper.visible;
        const prevTcVis = eng.transformControls.getHelper().visible;
        const prevPathVis = eng.motionPathGroup.visible;
        const prevCurVis = eng.cursor3DGroup.visible;
        const prevPivotVis = eng.orbitPivotGroup.visible;
        const prevLookAtVis = eng.lookAtHelperGroup.visible;
        const prevSelVis = eng.selectionOverlayGroup.visible;
        const prevObjAxesVis = eng.objectPivotAxes.visible;

        return {
          getCanvas: () => eng.renderer.domElement,
          renderFrameAtTime: (t, width, height, cleanRender) => {
            eng.isExporting = true;
            if (cleanRender) {
              eng.gridHelper.visible = false;
              eng.axesHelper.visible = false;
              eng.transformControls.getHelper().visible = false;
              eng.motionPathGroup.visible = false;
              eng.cursor3DGroup.visible = false;
              eng.orbitPivotGroup.visible = false;
              eng.lookAtHelperGroup.visible = false;
              eng.selectionOverlayGroup.visible = false;
              eng.objectPivotAxes.visible = false;
            }
            eng.camera.aspect = width / height;
            eng.camera.updateProjectionMatrix();
            eng.renderer.setSize(width, height, false);

            const ov = getOverride?.() ?? null;
            const activeNodes = ov ? ov.nodes : propsRef.current.nodes;
            const useDirector = (ov ? ov.cameraViewMode : propsRef.current.cameraViewMode) === 'director';
            const fx = ov ? ov.effectsConfig : propsRef.current.effectsConfig;
            const activeAudio = ov?.audioClips ?? propsRef.current.audioClips;

            const exportCamState: {
              eval: { pos: Vec3Tuple; target: Vec3Tuple; fov: number } | null;
              nodeId: string | null;
            } = { eval: null, nodeId: null };

            let exportHierarchyChanged = false;
            activeNodes.forEach((node) => {
              const obj = eng.objectMap.get(node.id);
              if (!obj) return;
              const parentRoot = node.parentId ? eng.objectMap.get(node.parentId) : undefined;
              const socketGroup =
                parentRoot && node.parentSocket
                  ? resolveObjectSocketGroup(parentRoot, node.parentSocket)
                  : undefined;
              const desiredParent = socketGroup ?? parentRoot ?? eng.userRoot;
              if (desiredParent !== obj && obj.parent !== desiredParent) {
                desiredParent.add(obj);
                exportHierarchyChanged = true;
              }
            });
            if (exportHierarchyChanged) {
              eng.userRoot.updateMatrixWorld(true);
            }

            activeNodes.forEach((node) => {
              const obj = eng.objectMap.get(node.id);
              if (!obj) return;
              let travelDistance = 0;
              let steerAngle = 0;
              if (node.keyframes.length > 0) {
                const ev = evaluateNodeAtTime(node, t);
                travelDistance = ev.travelDistance ?? 0;
                steerAngle = ev.steerAngle ?? 0;
                obj.position.set(ev.position[0], ev.position[1], ev.position[2]);
                obj.rotation.set(ev.rotation[0], ev.rotation[1], ev.rotation[2]);
                obj.scale.set(ev.scale[0], ev.scale[1], ev.scale[2]);
                obj.visible = ev.visible ?? node.visible;
                if (ev.hasMaterialTrack && node.kind !== 'camera' && node.kind !== 'light' && node.kind !== 'group') {
                  applyAnimatedMaterialOverrides(
                    obj,
                    ev.opacity,
                    ev.emissiveIntensity,
                    ev.color,
                    node.kind !== 'realistic' &&
                      node.assetKey !== 'callout_3d' &&
                      node.assetKey !== 'counter_3d' &&
                      node.assetKey !== 'flow_arrow_3d' &&
                      node.assetKey !== 'pie_chart_3d' &&
                      node.assetKey !== 'svg_extrude_3d' &&
                      !node.assetKey?.startsWith('explainer_kit_') &&
                      !isExplainerStoryPropId(node.assetKey) &&
                      !node.assetKey?.startsWith('diorama_')
                  );
                }
                if (node.kind === 'camera') {
                  const tgt = ev.cameraTarget ?? node.cameraTarget ?? [0, 0.9, 0];
                  obj.lookAt(tgt[0], tgt[1], tgt[2]);
                  if (useDirector && !exportCamState.eval) {
                    exportCamState.eval = {
                      pos: ev.position,
                      target: tgt,
                      fov: ev.cameraFov ?? node.cameraFov ?? 45,
                    };
                    exportCamState.nodeId = node.id;
                    obj.visible = false;
                  }
                }
              } else {
                obj.position.set(node.position[0], node.position[1], node.position[2]);
                obj.rotation.set(node.rotation[0], node.rotation[1], node.rotation[2]);
                obj.scale.set(node.scale[0], node.scale[1], node.scale[2]);
                obj.visible = node.visible;
                if (node.kind === 'camera') {
                  const tgt = node.cameraTarget ?? [0, 0.9, 0];
                  obj.lookAt(tgt[0], tgt[1], tgt[2]);
                  if (useDirector && !exportCamState.eval) {
                    exportCamState.eval = {
                      pos: node.position,
                      target: tgt,
                      fov: node.cameraFov ?? 45,
                    };
                    exportCamState.nodeId = node.id;
                    obj.visible = false;
                  }
                }
              }
              const mixer = eng.mixerMap.get(node.id);
              if (mixer) mixer.setTime(t);
              if (obj.userData?.humanRig) {
                const lipAmp = node.lipSyncEnabled
                  ? computeVoiceoverAmplitudeAtTime(t, activeAudio)
                  : 0;
                applyCharacterRigAnimation(
                  obj,
                  node.characterAction ?? 'none',
                  node.characterSpeed ?? 1,
                  t,
                  lipAmp
                );
              }
              if (obj.userData?.explainerAnimRig) {
                updateExplainerDynamicRig(obj, t, travelDistance, steerAngle);
              }
              if (obj.userData?.sculptDemoRig) {
                updateSculptDemoRig(obj, t);
              }
              if (node.assetKey === 'callout_3d' || node.customCallout) {
                updateCallout3DTexture(obj, node.customCallout ?? DEFAULT_CALLOUT_CONFIG);
              } else if (node.assetKey === 'counter_3d' || node.customCounter) {
                updateAnimatedCounterAtTime(obj, node.customCounter ?? DEFAULT_COUNTER_CONFIG, t);
              } else if (node.assetKey === 'flow_arrow_3d' || node.customFlowArrow) {
                updateFlowArrowAtTime(obj, node.customFlowArrow ?? DEFAULT_FLOW_ARROW_CONFIG, t);
              } else if (node.assetKey === 'pie_chart_3d' || node.customPieChart) {
                updatePieChart3DAtTime(obj, node.customPieChart ?? DEFAULT_PIE_CHART_CONFIG, t);
              } else if (node.assetKey === 'realistic_tree_hd') {
                updateRealisticTreeWind(obj, t, (node.position[0] + node.position[2]) * 0.7);
              }
            });

            eng.userRoot.updateMatrixWorld(true);
            evaluateSceneLookAtConstraints(activeNodes, (id) => eng.objectMap.get(id), {
              onOriented: (node, worldTarget) => {
                if (
                  node.kind === 'camera' &&
                  useDirector &&
                  exportCamState.eval &&
                  exportCamState.nodeId === node.id
                ) {
                  exportCamState.eval.target = [
                    Number(worldTarget.x.toFixed(3)),
                    Number(worldTarget.y.toFixed(3)),
                    Number(worldTarget.z.toFixed(3)),
                  ];
                }
              },
            });

            if (exportCamState.eval !== null) {
              const c = exportCamState.eval;
              const [sx, sy, sz] = computeCameraShakeOffset(
                t,
                fx?.cameraShake ?? 0,
                fx?.cameraShakeSpeed ?? 6
              );
              eng.camera.position.set(c.pos[0] + sx, c.pos[1] + sy, c.pos[2] + sz);
              eng.camera.lookAt(c.target[0] + sx * 0.45, c.target[1] + sy * 0.45, c.target[2]);
              eng.camera.fov = c.fov;
              eng.camera.updateProjectionMatrix();
            }

            // Orient billboard widgets toward the updated export camera before drawing
            activeNodes.forEach((node) => {
              const isBillboard =
                (node.assetKey === 'callout_3d' && (node.customCallout?.billboard ?? true)) ||
                (node.assetKey === 'counter_3d' && (node.customCounter?.billboard ?? true)) ||
                (node.assetKey === 'pie_chart_3d' && (node.customPieChart?.billboard ?? true));
              if (isBillboard) {
                const obj = eng.objectMap.get(node.id);
                if (obj) {
                  if (obj.parent && obj.parent !== eng.userRoot) {
                    obj.parent.getWorldQuaternion(_quatA);
                    obj.quaternion.copy(_quatA).invert().multiply(eng.camera.quaternion);
                  } else {
                    obj.quaternion.copy(eng.camera.quaternion);
                  }
                }
              }
            });

            updateStageContactShadowPlane(eng.stageContactShadow, fx);
            updateStudioParticleSystem(eng.particles, fx, t);

            eng.renderer.render(eng.scene, eng.camera);
          },
          restoreAfterExport: () => {
            eng.isExporting = false;
            eng.gridHelper.visible = prevGrid;
            eng.axesHelper.visible = prevAxes;
            eng.transformControls.getHelper().visible = prevTcVis;
            eng.motionPathGroup.visible = prevPathVis;
            eng.cursor3DGroup.visible = prevCurVis;
            eng.orbitPivotGroup.visible = prevPivotVis;
            eng.lookAtHelperGroup.visible = prevLookAtVis;
            eng.selectionOverlayGroup.visible = prevSelVis;
            eng.objectPivotAxes.visible = prevObjAxesVis;
            eng.camera.aspect = prevSize.w / Math.max(1, prevSize.h);
            eng.camera.updateProjectionMatrix();
            eng.renderer.setSize(prevSize.w, prevSize.h, false);
            eng.requestRender();
          },
        };
      },
    }));

    const raycastDropPoint = (clientX: number, clientY: number): Vec3Tuple => {
      const eng = engineRef.current;
      if (!eng) return [0, 0, 0];
      const rect = eng.renderer.domElement.getBoundingClientRect();
      _mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      const rc = new THREE.Raycaster();
      rc.setFromCamera(_mouse, eng.camera);

      // Prefer surface hit on terrain / meshes first so objects sit flush on hills, docks & roofs
      const meshHits = rc
        .intersectObjects(eng.userRoot.children, true)
        .filter((h) => isObjectEffectivelyVisible(h.object, eng.userRoot));
      if (meshHits.length > 0) {
        const p = meshHits[0].point;
        return [
          Number(Math.max(-72, Math.min(72, p.x)).toFixed(2)),
          Number(Math.max(-5, Math.min(50, p.y)).toFixed(2)),
          Number(Math.max(-72, Math.min(72, p.z)).toFixed(2)),
        ];
      }

      const hit = new THREE.Vector3();
      if (rc.ray.intersectPlane(_groundPlane, hit)) {
        return [
          Number(Math.max(-72, Math.min(72, hit.x)).toFixed(2)),
          0,
          Number(Math.max(-72, Math.min(72, hit.z)).toFixed(2)),
        ];
      }
      return [0, 0, 0];
    };

    const activePreset = SCREEN_PREVIEW_PRESETS.find((p) => p.id === screenPreview);
    const isFramed = screenPreview !== 'full';

    const compFilterStyle =
      compositingConfig?.enabled
        ? [
            `brightness(${compositingConfig.exposure})`,
            `contrast(${compositingConfig.contrast})`,
            `saturate(${compositingConfig.saturation})`,
            compositingConfig.temperature > 0.02
              ? `sepia(${(compositingConfig.temperature * 0.35).toFixed(2)})`
              : compositingConfig.temperature < -0.02
              ? `hue-rotate(${Math.round(compositingConfig.temperature * 18)}deg)`
              : '',
          ]
            .filter(Boolean)
            .join(' ')
        : undefined;

    const compEdgeStrength = compositingConfig?.enabled
      ? Math.max(compositingConfig.vignette, compositingConfig.dofStrength * 0.65)
      : 0;
    const effectiveEdgeStrength = Math.max(
      effectsConfig?.dofEnabled ? Math.max(0, Math.min(1, effectsConfig.dofStrength ?? 0.45)) : 0,
      compEdgeStrength
    );

    return (
      <div
        ref={stageWrapperRef}
        data-testid="viewport-canvas-stage"
        data-webgl-status={webglInitError ? 'error' : contextLost ? 'lost' : 'ready'}
        className={`relative flex-1 h-full flex items-center justify-center bg-[#0b0d12] overflow-hidden ${
          placeCursorMode ||
          placeOrbitPivotMode ||
          pickLookAtSurfaceMode ||
          texturePaintActive ||
          boxSelectMode
            ? 'cursor-crosshair'
            : ''
        }`}
        onContextMenu={(e) => {
          if (e.shiftKey) e.preventDefault();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const pos = raycastDropPoint(e.clientX, e.clientY);
          const assetKey = e.dataTransfer.getData('application/x-kinetix-asset');
          if (assetKey) {
            onDropAssetKey(assetKey, pos);
            return;
          }
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            onDropExternalFiles(e.dataTransfer.files, pos);
          }
        }}
      >
        <div
          ref={frameBoxRef}
          style={{ width: `${frameDims.w}px`, height: `${frameDims.h}px` }}
          className={`relative transition-all duration-150 overflow-hidden ${
            isFramed
              ? activePreset?.isMobileFrame
                ? 'rounded-[28px] border-[6px] border-[#252b38] shadow-2xl ring-1 ring-white/10'
                : 'rounded-lg border border-white/15 shadow-2xl'
              : ''
          }`}
        >
          <div
            ref={canvasMountRef}
            style={compFilterStyle ? { filter: compFilterStyle } : undefined}
            className="w-full h-full"
          />

          {/* Compositing Glare / Bloom Soft Screen Glow */}
          {compositingConfig?.enabled && compositingConfig.bloom > 0.02 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[4] mix-blend-screen"
              style={{
                opacity: Math.min(0.65, compositingConfig.bloom * 0.55),
                background:
                  'radial-gradient(circle at 50% 45%, rgba(255,244,214,0.45) 0%, rgba(167,139,250,0.18) 45%, rgba(0,0,0,0) 78%)',
              }}
            />
          )}

          {/* Cinematic Soft Focus / Compositing Vignette Overlay (GPU & software-WebGL safe, no backdrop-filter) */}
          {effectiveEdgeStrength > 0.01 && (() => {
            const strength = Math.max(0, Math.min(1, effectiveEdgeStrength));
            const edgeAlpha = (strength * 0.72).toFixed(3);
            const midAlpha = (strength * 0.22).toFixed(3);
            const clearStop = Math.round(52 - strength * 16);
            return (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[5]"
                style={{
                  background: `radial-gradient(ellipse at 50% 48%, rgba(2,6,23,0) ${clearStop}%, rgba(2,6,23,${midAlpha}) 76%, rgba(2,6,23,${edgeAlpha}) 100%)`,
                  boxShadow: `inset 0 0 ${Math.round(36 + strength * 84)}px rgba(2,6,23,${(strength * 0.55).toFixed(3)})`,
                }}
              />
            );
          })()}

          {/* Live Animated Reels / Shorts Subtitle Overlay */}
          {subtitleConfig?.enabled &&
            subtitles.length > 0 &&
            (() => {
              const activeCue = subtitles.find(
                (c) => currentTime >= c.startTime && currentTime <= c.endTime
              );
              if (!activeCue || !activeCue.text.trim()) return null;
              const rawText =
                subtitleConfig.style === 'karaoke_bold'
                  ? activeCue.text.toUpperCase()
                  : activeCue.text;
              const words = rawText.split(/\s+/).filter(Boolean);
              const span = Math.max(0.05, activeCue.endTime - activeCue.startTime);
              const prog = Math.max(0, Math.min(0.999, (currentTime - activeCue.startTime) / span));
              const activeWordIdx = Math.floor(prog * words.length);
              const scale = Math.min(frameDims.w / 1080, frameDims.h / 1080);
              const pxSize = Math.max(13, Math.round(subtitleConfig.fontSize * Math.max(0.32, scale) * 1.15));

              return (
                <div
                  style={{ top: `${subtitleConfig.yPercent}%` }}
                  className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-[88%] flex justify-center z-10 text-center"
                >
                  <div
                    style={{
                      fontSize: `${pxSize}px`,
                      lineHeight: 1.22,
                      color: subtitleConfig.textColor,
                      textShadow:
                        subtitleConfig.style === 'box_modern'
                          ? 'none'
                          : '0 2px 6px rgba(0,0,0,0.95), -2px -2px 0 rgba(0,0,0,0.9), 2px -2px 0 rgba(0,0,0,0.9), -2px 2px 0 rgba(0,0,0,0.9), 2px 2px 0 rgba(0,0,0,0.9)',
                    }}
                    className={`font-black tracking-tight break-words ${
                      subtitleConfig.style === 'box_modern'
                        ? 'px-3.5 py-1.5 rounded-xl bg-[#0a0e17]/85 border border-white/10'
                        : ''
                    }`}
                  >
                    {words.map((w, idx) => (
                      <span
                        key={`${activeCue.id}-${idx}`}
                        style={{
                          color:
                            subtitleConfig.style === 'karaoke_bold' && idx === activeWordIdx
                              ? subtitleConfig.accentColor
                              : subtitleConfig.textColor,
                        }}
                        className={
                          subtitleConfig.style === 'karaoke_bold' && idx === activeWordIdx
                            ? 'inline-block mx-[0.14em] scale-105 transition-transform'
                            : 'inline-block mx-[0.14em]'
                        }
                      >
                        {w}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })()}

          {/* Reels / YouTube Shorts 9:16 Safe-Zone Guide Overlay */}
          {showSafeZone && (
            <div className="pointer-events-none absolute inset-0 z-10">
              {/* Top Header Danger Zone */}
              <div className="absolute top-0 left-0 right-0 h-[12%] bg-rose-500/12 border-b border-dashed border-rose-400/60 flex items-end justify-center pb-0.5">
                <span className="text-[9px] font-mono text-rose-200/90 bg-black/50 px-1 rounded">
                  Area Atas (Judul / Live)
                </span>
              </div>
              {/* Right Action Buttons Danger Zone */}
              <div className="absolute top-[42%] right-0 bottom-[22%] w-[16%] bg-rose-500/12 border-l border-t border-dashed border-rose-400/60 flex items-center justify-center">
                <span className="text-[8px] font-mono text-rose-200/90 -rotate-90 whitespace-nowrap">
                  Like / Komen / Share
                </span>
              </div>
              {/* Bottom Caption Danger Zone */}
              <div className="absolute bottom-0 left-0 right-0 h-[22%] bg-rose-500/12 border-t border-dashed border-rose-400/60 flex items-start justify-center pt-0.5">
                <span className="text-[9px] font-mono text-rose-200/90 bg-black/50 px-1 rounded">
                  Area Bawah (Caption & Audio Reels/Shorts)
                </span>
              </div>
              {/* Inner Safe Rectangle */}
              <div className="absolute top-[12%] bottom-[22%] left-[5%] right-[16%] border border-dashed border-emerald-400/70 rounded-sm">
                <span className="absolute top-1 left-1.5 text-[9px] font-mono text-emerald-300 bg-black/55 px-1 rounded">
                  SAFE ZONE 9:16
                </span>
              </div>
            </div>
          )}

          {screenPreview === 'phone_portrait' && (
            <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 w-24 h-4 rounded-full bg-[#090b0f] border border-white/10 z-10" />
          )}

          {isFramed && activePreset && (
            <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded bg-black/70 text-[11px] font-mono text-slate-300 border border-white/10 z-10 whitespace-nowrap">
              {activePreset.label} · {activePreset.width}×{activePreset.height}
            </div>
          )}

          {cameraViewMode === 'director' &&
            studioMode === 'animate' &&
            nodes.some((n) => n.kind === 'camera') && (
              <div className="pointer-events-none absolute bottom-2.5 left-3 px-2.5 py-1 rounded bg-[#12161f]/90 border border-amber-500/30 text-[10px] text-slate-300 z-10 hidden sm:flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                <span>Mouse: Orbit / Zoom / Pan · WASD / Panah / Q-E: Gerak · Shift: Cepat</span>
              </div>
            )}

          {marqueeUi && marqueeUi.rect.width > 2 && marqueeUi.rect.height > 2 && (
            <div
              data-testid="viewport-marquee-box"
              style={{
                left: `${marqueeUi.rect.left}px`,
                top: `${marqueeUi.rect.top}px`,
                width: `${marqueeUi.rect.width}px`,
                height: `${marqueeUi.rect.height}px`,
              }}
              className={`pointer-events-none absolute z-20 border-[1.5px] border-dashed ${
                marqueeUi.mode === 'subtract'
                  ? 'border-amber-400 bg-amber-500/15'
                  : 'border-sky-400 bg-sky-400/15'
              }`}
            >
              <span
                className={`absolute -top-5 left-0 px-1.5 py-0.5 rounded text-[9px] font-mono whitespace-nowrap shadow ${
                  marqueeUi.mode === 'subtract'
                    ? 'bg-amber-500/90 text-slate-950'
                    : 'bg-sky-500/90 text-slate-950'
                }`}
              >
                {marqueeUi.mode === 'add'
                  ? '+ Tambah Seleksi'
                  : marqueeUi.mode === 'subtract'
                  ? '- Kurangi Seleksi'
                  : 'Seleksi Kotak'}
              </span>
            </div>
          )}

          {isDragOver && (
            <div className="pointer-events-none absolute inset-0 border-2 border-dashed border-amber-400 bg-amber-500/10 flex items-center justify-center z-20">
              <div className="px-4 py-2 rounded-lg bg-[#11141b] border border-amber-400/60 text-sm font-medium text-amber-200">
                Lepaskan di sini untuk menempatkan objek 3D
              </div>
            </div>
          )}

          {(contextLost || webglInitError) && (
            <div
              role="alert"
              className="absolute inset-0 bg-[#0d0f14] flex flex-col items-center justify-center gap-3 z-30 text-center p-6"
            >
              <p className="text-sm font-semibold text-slate-200">
                {webglInitError
                  ? 'Viewport 3D WebGL Tidak Dapat Dimuat'
                  : 'Konteks WebGL Terputus'}
              </p>
              <p className="text-xs text-slate-400 max-w-md leading-relaxed">
                {webglInitError
                  ? 'Browser sempat memblokir atau gagal membuat konteks WebGL (umumnya setelah context loss berulang). Coba pulihkan viewport atau muat ulang tab browser.'
                  : 'Menunggu pemulihan akselerasi grafis... Jika tidak pulih otomatis, klik pulihkan di bawah.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setWebglInitError(null);
                    setContextLost(false);
                    setInitRetryTick((n) => n + 1);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0d0f14] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Coba Pulihkan WebGL
                </button>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                >
                  Muat Ulang Halaman
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);
ViewportCanvas.displayName = 'ViewportCanvas';
