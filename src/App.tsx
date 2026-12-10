import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  BookOpen,
  Camera,
  Clapperboard,
  Code2,
  Eye,
  FilePlus2,
  FileText,
  Film,
  FolderOpen,
  Grid3X3,
  Home,
  Keyboard,
  Laptop,
  Maximize2,
  Mic,
  Monitor,
  Package,
  Save,
  Smartphone,
  Sparkles,
  Square,
  Tablet,
  Undo2,
  Redo2,
  Zap,
} from 'lucide-react';
import {
  AudioClip,
  BlenderWorkspaceId,
  CameraViewMode,
  CompositingConfig,
  DEFAULT_COMPOSITING_CONFIG,
  DEFAULT_EFFECTS_CONFIG,
  DEFAULT_GEOMETRY_NODES_CONFIG,
  DEFAULT_SUBTITLE_CONFIG,
  DEFAULT_TEXTURE_PAINT_BRUSH,
  EditSubMode,
  EnvironmentPreset,
  GeometryNodesGraphConfig,
  ObjectSocketId,
  Keyframe,
  LIGHTING_PRESETS,
  LookAtSurfaceMode,
  MeshOperationId,
  OrbitPivotMode,
  PolyDrawOutputMode,
  SCREEN_PREVIEW_PRESETS,
  SceneEffectsConfig,
  SceneLightingConfig,
  SceneNodeMeta,
  ScreenPreviewId,
  SculptBrushMode,
  StudioMaterialConfig,
  StudioMode,
  StudioPluginDefinition,
  SubtitleConfig,
  SubtitleCue,
  TexturePaintBrushConfig,
  TransformMode,
  TransformSpace,
  TtsProviderId,
  Vec3Tuple,
  VideoExportConfig,
  normalizeEnvironmentPreset,
  sanitizeLightingConfig,
} from './types/studio';
import { areWebglCapsEqual } from './engine/reactStateGuards';
import { MarqueeSelectMode, mergeMultiSelectIds } from './engine/marqueeSelection';
import {
  BUILTIN_ASSET_CATALOG,
  DEFAULT_MATERIAL_CONFIG,
  applyMaterialConfigToObject,
  applyPivotAnchorToObject,
  applyPivotDeltaToObject,
  buildBuiltinObject,
  buildPluginAssetObject,
  computePivotAnchorLocalDelta,
} from './engine/realisticModels';
import {
  exportObjectAsGLB,
  exportObjectAsOBJ,
  exportObjectAsSTL,
  importThreeAssetFromFile,
  importThreeAssetFromUrl,
} from './engine/assetLoaders';
import {
  ManualStarterKind,
  Point2D,
  SketchBuildOptions,
  applySculptBrush,
  bendGeometry,
  bevelGeometry,
  buildGeometryFrom2DSketch,
  buildGeometryFrom3DPoints,
  collapseSelectedEdges,
  createManualStarterGeometry,
  deleteSelectedEdges,
  deleteSelectedFaces,
  deleteSelectedVertices,
  displaceNoiseGeometry,
  dissolveSelectedVertices,
  extrudeFacesWithInfo,
  findEditableMesh,
  flipFaceNormals,
  insetFaces,
  loopCutGeometry,
  mergeObjectsToGeometry,
  mergeSelectedVertices,
  mirrorXGeometry,
  pokeFaces,
  smoothGeometry,
  solidifyGeometry,
  subdivideGeometry,
  subdivideLocalBrushArea,
  subdivideSelectedFaces,
  subdivideSmoothGeometry,
  taperGeometry,
  twistGeometry,
} from './engine/modelerGeometry';
import {
  autoRigStaticHumanoid,
  buildSplitModelParts,
  removeAutoRigHumanoid,
} from './engine/autoRigHumanoid';
import {
  MotionPresetId,
  evaluateNodeAtTime,
  generateMotionPresetKeyframes,
} from './engine/animationEngine';
import {
  loadStoredPlugins,
  parsePluginInput,
  saveStoredPlugins,
} from './engine/pluginSystem';
import { exportAnimationVideo } from './engine/videoExporter';
import {
  SAMPLE_PROJECTS,
  SampleProjectAudioPreset,
  SampleProjectId,
} from './engine/sampleProjects';
import { createSculptDemoObject } from './engine/sculptDemoRig';
import {
  UvProjectionMode,
  applyUvProjection,
  collectOwnMeshes,
  ensureUvAttribute,
  extractUvMeshSnapshot,
  fitUvHandlesToUnitSquare,
  packUvIslands,
  rotateUvHandles,
  scaleUvHandles,
  translateUvHandles,
} from './engine/uvEditorEngine';
import { evaluateGeometryNodesGraph } from './engine/geometryNodesEngine';
import {
  clearPaintTextureFromMesh,
  downloadPaintTexturePng,
  getFirstPaintableMesh,
} from './engine/texturePaintEngine';
import {
  computeBgmDuckingMultiplier,
  generateProceduralBgm,
  generateProceduralSfx,
} from './engine/proceduralSfx';
import {
  DEFAULT_BUNDLED_SFX_CATALOG,
  loadBundledSfxAsDataUrl,
} from './engine/defaultSfxPack';
import {
  COMPOSITING_LOOK_MAP,
  MATERIAL_PRESET_MAP,
  applySculptStrokeToObject,
  applyTexturePaintToObject,
  applyUvOpToObject,
  resolveGeometryNodesConfig,
} from './engine/studioAutomationHelpers';
import {
  DEFAULT_CALLOUT_CONFIG,
  DEFAULT_COUNTER_CONFIG,
  DEFAULT_FLOW_ARROW_CONFIG,
  DEFAULT_PIE_CHART_CONFIG,
  clonePieChartConfig,
  updateAnimatedCounterAtTime,
  updateCallout3DTexture,
  updateFlowArrowAtTime,
  updatePieChart3DAtTime,
} from './engine/explainerWidgets';
import {
  ActiveSessionState,
  KinetixProjectData,
  SerializedProjectNode,
  StoryboardSceneRecord,
  clearAutosaveDraft,
  deleteProjectFromBrowserStorage,
  downloadProjectJson,
  loadActiveSessionState,
  loadAutosaveDraft,
  loadSavedProjectsList,
  parseProjectJsonText,
  rebuildObjectFromProjectNode,
  saveActiveSessionState,
  saveAutosaveDraft,
  saveProjectToBrowserStorage,
  serializeObjectParts,
} from './engine/projectStorage';
import {
  exportProjectZipBundle,
  importProjectZipBundle,
} from './engine/projectZipBundle';
import { HomeScreen } from './components/HomeScreen';
import { FarmerTutorialPage } from './components/FarmerTutorialPage';
import {
  TUTORIAL_ROUTE_PATH,
  isTutorialLocation,
} from './engine/farmerTutorialKinematics';
import {
  ProjectLoadingOverlay,
  ProjectLoadingState,
} from './components/ProjectLoadingOverlay';
import { ShortcutsModal } from './components/ShortcutsModal';
import {
  PersonalAssetItem,
  deletePersonalAsset,
  downloadPersonalAssetJson,
  loadPersonalAssets,
  parsePersonalAssetJson,
  savePersonalAsset,
} from './engine/personalAssetLibrary';
import { ViewportCanvas, ViewportHandle } from './components/ViewportCanvas';
import { OrbitPivotHud } from './components/OrbitPivotHud';
import { AssetSidebar } from './components/AssetSidebar';
import { InspectorSidebar } from './components/InspectorSidebar';
import { TimelineDock } from './components/TimelineDock';
import { ExportModal } from './components/ExportModal';
import { PluginModal } from './components/PluginModal';
import { ProjectModal, ProjectModalTab } from './components/ProjectModal';
import { AiDirectorModal } from './components/AiDirectorModal';
import { AudioSubtitlePanel } from './components/AudioSubtitlePanel';
import { GeneratedStoryboardPlan, StoryboardPanel } from './components/StoryboardPanel';
import { ScriptEditorPanel } from './components/ScriptEditorPanel';
import { AiPromptModal } from './components/AiPromptModal';
import { UvEditorModal } from './components/UvEditorModal';
import { ExplainerStudioPanel } from './components/ExplainerStudioPanel';
import {
  ExplainerPropKitId,
  SmartLayoutMode,
  buildAutoCameraFocusKeyframes,
  buildExplainerPropKit,
  buildExtrudedSvgGroup,
  buildStaggerEntranceKeyframes,
  computeAutoLayoutTransforms,
  parseSvgMarkupToOutlines,
} from './engine/explainerFastBuilder';
import {
  BulkDuplicatePattern,
  EXPLAINER_DIORAMAS,
  EXPLAINER_STORY_PROPS,
  ExplainerDioramaId,
  ExplainerStoryPropId,
  ManualStoryboardSceneDraft,
  buildExplainerDiorama,
  buildExplainerStoryProp,
  computeBulkDuplicateTransforms,
  isExplainerStoryPropId,
} from './engine/explainerDioramas';
import { WorkspaceBar } from './components/WorkspaceBar';
import { TexturePaintPanel } from './components/TexturePaintPanel';
import { ShadingNodeEditor } from './components/ShadingNodeEditor';
import { CompositingPanel } from './components/CompositingPanel';
import { RenderingPanel } from './components/RenderingPanel';
import { GeometryNodesPanel } from './components/GeometryNodesPanel';
import {
  WorkspaceToolHeader,
  WorkspaceToolbar,
  WorkspaceToolbarProps,
} from './components/WorkspaceToolbar';
import { ExternalAiPromptMode } from './engine/aiPromptExporter';
import {
  ScriptExecutionResult,
  ScriptHostContext,
  executeStudioScript,
} from './engine/scriptEngine';
import {
  autoGenerateSubtitleCues,
  decodeAudioDataUrl,
  generateTtsAudio,
} from './engine/audioSubtitleEngine';
import { GlbLibraryModal } from './components/GlbLibraryModal';
import { UserGlbAssetRecord, fetchGlbLibrary } from './engine/glbLibraryClient';
import {
  AiActionScope,
  AiChatMessage,
  AiDeleteObjectSpec,
  AiGenerationStyle,
  AiModelPreference,
  AiRelativePlacementSpec,
  AiScenePlan,
  AiSpecialtyMode,
  AiStudioActionId,
  AiTtsVoiceoverSpec,
  AiUpdateObjectSpec,
  PivotAnchorMode,
} from './types/aiDirector';
import {
  AiViewportImagePayload,
  applyAiMeshOpsToObject,
  buildObjectFromAiSpec,
  compressViewportSnapshotDataUrl,
  formatAiModelLabel,
  loadAiModelPreference,
  requestAiScenePlanWithMeta,
  sanitizeCharacterAction,
  sanitizeEnvironment,
  sanitizeKeyframes,
  sanitizeMaterialPatch,
  sanitizeScreenPreview,
  sanitizeVec3,
  saveAiModelPreference,
  verifyAiScenePlan,
} from './engine/aiDirectorClient';
import {
  CursorSnapAlignMode,
  computeObjectLookAtWorldPoint,
  computeObjectWorldBounds,
  evaluateSceneLookAtConstraints,
  orientObjectLookAt,
  placeObjectOnFloor,
  placeObjectRelativeTo,
  resolveSceneOverlaps,
  runSpatialIntegrityDiagnostics,
  setObjectWorldPosition,
  snapObjectsToWorldCursor,
} from './engine/spatialPlacement';
import {
  JointRotationLimits,
  runAnimationSanityDiagnostics,
  sanitizeAllArticulatedNodeAnimations,
} from './engine/jointConstraints';
import { buildAiProjectSceneContext } from './engine/projectSpatialContext';

function makeId(prefix = 'node') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function collectNodeIdsWithDescendants(rootIds: string[], allNodes: SceneNodeMeta[]): string[] {
  const result = new Set<string>(rootIds);
  let added = true;
  while (added) {
    added = false;
    for (const n of allNodes) {
      if (n.parentId && result.has(n.parentId) && !result.has(n.id)) {
        result.add(n.id);
        added = true;
      }
    }
  }
  return Array.from(result);
}

function resolveAiDeleteIds(
  specs: AiDeleteObjectSpec[],
  nodeList: SceneNodeMeta[],
  curSelectedId: string | null,
  curSelectedIds: string[]
): string[] {
  const matchedRoots = new Set<string>();
  const idSet = new Set(nodeList.map((n) => n.id));
  for (const del of specs) {
    if (!del || typeof del !== 'object') continue;
    if (del.deleteAll) {
      nodeList.forEach((n) => matchedRoots.add(n.id));
      continue;
    }
    if (del.targetSelected) {
      const sel = curSelectedIds.length > 0 ? curSelectedIds : curSelectedId ? [curSelectedId] : [];
      sel.forEach((id) => {
        if (idSet.has(id)) matchedRoots.add(id);
      });
    }
    if (del.targetId && idSet.has(del.targetId)) {
      matchedRoots.add(del.targetId);
      continue;
    }
    if (del.targetName && typeof del.targetName === 'string') {
      const needle = del.targetName.trim().toLowerCase();
      if (needle) {
        const exactMatches = nodeList.filter((n) => n.name.trim().toLowerCase() === needle);
        const partialMatches =
          exactMatches.length > 0
            ? exactMatches
            : nodeList.filter((n) => n.name.toLowerCase().includes(needle));
        if (del.matchAll) {
          partialMatches.forEach((m) => matchedRoots.add(m.id));
        } else if (exactMatches.length > 0) {
          exactMatches.forEach((m) => matchedRoots.add(m.id));
        } else if (partialMatches.length > 0) {
          matchedRoots.add(partialMatches[0].id);
        }
      }
    } else if (del.targetKind || del.targetAssetKey) {
      const matches = nodeList.filter(
        (n) =>
          (!del.targetKind || n.kind === del.targetKind) &&
          (!del.targetAssetKey || n.assetKey === del.targetAssetKey)
      );
      if (del.matchAll !== false) {
        matches.forEach((m) => matchedRoots.add(m.id));
      } else if (matches.length > 0) {
        matchedRoots.add(matches[0].id);
      }
    }
  }
  return collectNodeIdsWithDescendants(Array.from(matchedRoots), nodeList);
}

export default function App() {
  const viewportRef = useRef<ViewportHandle>(null);

  const [nodes, setNodes] = useState<SceneNodeMeta[]>([]);
  const nodesRef = useRef<SceneNodeMeta[]>([]);
  nodesRef.current = nodes;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;
  const selectedIdsRef = useRef<string[]>([]);
  selectedIdsRef.current = selectedIds;
  const multiSelectSyncSkipRef = useRef(false);
  const lastSelectedIdRef = useRef<string | null>(null);

  // Global Scene + Geometry Undo / Redo History (up to 40 chronological snapshots + cached removed Three.js objects)
  type CachedSceneObjectRef = {
    object: THREE.Object3D;
    clips?: THREE.AnimationClip[];
  };
  type SceneHistorySnapshot = {
    nodes: SceneNodeMeta[];
    selectedId: string | null;
    selectedIds: string[];
    studioMode?: StudioMode;
    stagedPoseNodeIds?: string[];
    stagedMaterialNodeIds?: string[];
    environmentPreset?: EnvironmentPreset;
    lightingConfig?: SceneLightingConfig;
    effectsConfig?: SceneEffectsConfig;
    compositingConfig?: CompositingConfig;
    duration?: number;
    showGrid?: boolean;
    objectRefs?: Map<string, CachedSceneObjectRef>;
    geoEdit?: {
      nodeId: string;
      geometry: THREE.BufferGeometry;
    };
    label: string;
  };
  const sceneUndoStackRef = useRef<SceneHistorySnapshot[]>([]);
  const sceneRedoStackRef = useRef<SceneHistorySnapshot[]>([]);
  const deletedObjectCacheRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const lastDebouncedHistoryAtRef = useRef<number>(0);
  const [historyCounts, setHistoryCounts] = useState<{ undo: number; redo: number }>({
    undo: 0,
    redo: 0,
  });

  const [plugins, setPlugins] = useState<StudioPluginDefinition[]>(() => loadStoredPlugins());

  // Studio Modes & Tools
  const [studioMode, setStudioMode] = useState<StudioMode>('animate');
  const studioModeRef = useRef<StudioMode>('animate');
  studioModeRef.current = studioMode;
  const handleMeshOpRef = useRef<(op: MeshOperationId) => void>(() => {});
  const switchWorkspaceRef = useRef<(ws: BlenderWorkspaceId) => void>(() => {});
  const sceneUndoRef = useRef<() => void>(() => {});
  const sceneRedoRef = useRef<() => void>(() => {});
  const lightingConfigHistoryRef = useRef<SceneLightingConfig>({ ...LIGHTING_PRESETS.studio_dark });
  const effectsConfigHistoryRef = useRef<SceneEffectsConfig>({ ...DEFAULT_EFFECTS_CONFIG });
  const showGridHistoryRef = useRef<boolean>(true);
  const environmentPresetHistoryRef = useRef<EnvironmentPreset>('studio_dark');
  const compositingConfigHistoryRef = useRef<CompositingConfig>(DEFAULT_COMPOSITING_CONFIG);
  const durationHistoryRef = useRef<number>(8);
  const stagedPoseHistoryRef = useRef<string[]>([]);
  const stagedMaterialHistoryRef = useRef<string[]>([]);

  const cloneNodesSnapshot = (list: SceneNodeMeta[]): SceneNodeMeta[] =>
    JSON.parse(JSON.stringify(list)) as SceneNodeMeta[];

  const commitNodes = useCallback(
    (updater: SceneNodeMeta[] | ((prev: SceneNodeMeta[]) => SceneNodeMeta[])) => {
      const next = typeof updater === 'function' ? updater(nodesRef.current) : updater;
      nodesRef.current = next;
      setNodes(next);
      return next;
    },
    []
  );

  const applySelectionState = useCallback((nextIds: string[], nextPrimary: string | null) => {
    multiSelectSyncSkipRef.current = nextPrimary !== selectedIdRef.current;
    selectedIdsRef.current = nextIds;
    selectedIdRef.current = nextPrimary;
    setSelectedIds(nextIds);
    setSelectedId(nextPrimary);
    lastSelectedIdRef.current = nextPrimary;
  }, []);

  const captureCurrentSceneSnapshot = useCallback(
    (
      label: string,
      geoEdit?: { nodeId: string; geometry: THREE.BufferGeometry }
    ): SceneHistorySnapshot => {
      const objectRefs = new Map<string, CachedSceneObjectRef>();
      const vp = viewportRef.current;
      if (vp) {
        for (const n of nodesRef.current) {
          const obj = vp.getObject(n.id);
          if (obj) {
            objectRefs.set(n.id, {
              object: obj,
              clips: vp.getObjectClips(n.id),
            });
          }
        }
      }
      return {
        nodes: cloneNodesSnapshot(nodesRef.current),
        selectedId: selectedIdRef.current,
        selectedIds: [...selectedIdsRef.current],
        studioMode: studioModeRef.current,
        stagedPoseNodeIds: [...stagedPoseHistoryRef.current],
        stagedMaterialNodeIds: [...stagedMaterialHistoryRef.current],
        environmentPreset: environmentPresetHistoryRef.current,
        lightingConfig: { ...lightingConfigHistoryRef.current },
        effectsConfig: { ...effectsConfigHistoryRef.current },
        compositingConfig: { ...compositingConfigHistoryRef.current },
        duration: durationHistoryRef.current,
        showGrid: showGridHistoryRef.current,
        objectRefs,
        ...(geoEdit ? { geoEdit } : {}),
        label,
      };
    },
    []
  );

  const resetSceneHistory = useCallback(() => {
    sceneUndoStackRef.current.forEach((s) => {
      s.geoEdit?.geometry.dispose();
      s.objectRefs?.clear();
    });
    sceneRedoStackRef.current.forEach((s) => {
      s.geoEdit?.geometry.dispose();
      s.objectRefs?.clear();
    });
    sceneUndoStackRef.current = [];
    sceneRedoStackRef.current = [];
    deletedObjectCacheRef.current.clear();
    lastDebouncedHistoryAtRef.current = 0;
    setHistoryCounts({ undo: 0, redo: 0 });
  }, []);

  const pushSceneHistory = useCallback(
    (
      label: string,
      debounceMs = 0,
      geoEdit?: { nodeId: string; geometry: THREE.BufferGeometry }
    ) => {
      const now = Date.now();
      if (debounceMs > 0 && !geoEdit && now - lastDebouncedHistoryAtRef.current < debounceMs) {
        return;
      }
      if (debounceMs > 0 && !geoEdit) {
        lastDebouncedHistoryAtRef.current = now;
      } else {
        lastDebouncedHistoryAtRef.current = 0;
      }
      const snap = captureCurrentSceneSnapshot(label, geoEdit);
      const stack = sceneUndoStackRef.current;
      stack.push(snap);
      if (stack.length > 40) {
        const dropped = stack.shift();
        dropped?.geoEdit?.geometry.dispose();
        dropped?.objectRefs?.clear();
      }
      sceneRedoStackRef.current.forEach((s) => {
        s.geoEdit?.geometry.dispose();
        s.objectRefs?.clear();
      });
      sceneRedoStackRef.current = [];
      setHistoryCounts({ undo: stack.length, redo: 0 });
    },
    [captureCurrentSceneSnapshot]
  );
  const [editSubMode, setEditSubMode] = useState<EditSubMode>('face');
  const [transformMode, setTransformMode] = useState<TransformMode>('translate');
  const [transformSpace, setTransformSpace] = useState<TransformSpace>('world');
  const [cameraViewMode, setCameraViewMode] = useState<CameraViewMode>('orbit');
  const [environmentPreset, setEnvironmentPreset] = useState<EnvironmentPreset>('studio_dark');
  const environmentPresetRef = useRef<EnvironmentPreset>('studio_dark');
  environmentPresetRef.current = environmentPreset;
  environmentPresetHistoryRef.current = environmentPreset;
  const [lightingConfig, setLightingConfig] = useState<SceneLightingConfig>(() => ({
    ...LIGHTING_PRESETS.studio_dark,
  }));
  lightingConfigHistoryRef.current = lightingConfig;
  const [activeSampleId, setActiveSampleId] = useState<SampleProjectId>('custom_project');
  const [sculptBrush, setSculptBrush] = useState<SculptBrushMode>('grab');
  const [sculptRadius, setSculptRadius] = useState(0.45);
  const [sculptStrength, setSculptStrength] = useState(0.06);
  const [sculptDyntopo, setSculptDyntopo] = useState(true);
  const [proportionalRadius, setProportionalRadius] = useState(0.35);
  const [selectedFaceIndices, setSelectedFaceIndices] = useState<number[]>([]);
  const [selectedVertexIds, setSelectedVertexIds] = useState<number[]>([]);
  const [selectQuad, setSelectQuad] = useState(true);
  const [mirrorX, setMirrorX] = useState(false);
  const [snapGrid, setSnapGrid] = useState(false);
  const [extrudeDist, setExtrudeDist] = useState(0.35);
  const [insetRatio, setInsetRatio] = useState(0.28);
  const [polyDrawPoints, setPolyDrawPoints] = useState<Vec3Tuple[]>([]);
  const [polyDrawElevation, setPolyDrawElevation] = useState(0);
  const [polyDrawOutput, setPolyDrawOutput] = useState<PolyDrawOutputMode>('tube');
  const [polyDrawParam, setPolyDrawParam] = useState(0.18);

  // Viewport & Preview
  const [screenPreview, setScreenPreview] = useState<ScreenPreviewId>('full');
  const [showGrid, setShowGrid] = useState(true);
  showGridHistoryRef.current = showGrid;
  const [showMotionPath, setShowMotionPath] = useState(true);
  const [cursor3D, setCursor3D] = useState<Vec3Tuple>([0, 0, 0]);
  const cursor3DRef = useRef<Vec3Tuple>([0, 0, 0]);
  cursor3DRef.current = cursor3D;
  const [placeCursorMode, setPlaceCursorMode] = useState(false);
  const [boxSelectMode, setBoxSelectMode] = useState(false);
  const [orbitPivotMode, setOrbitPivotMode] = useState<OrbitPivotMode>('free');
  const [orbitTarget, setOrbitTarget] = useState<Vec3Tuple>([0, 0.9, 0]);
  const [placeOrbitPivotMode, setPlaceOrbitPivotMode] = useState(false);
  const [pickLookAtSurfaceMode, setPickLookAtSurfaceMode] = useState(false);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [timelineCollapsed, setTimelineCollapsed] = useState(false);

  // Playback & Timeline
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(8);
  const durationRef = useRef<number>(8);
  durationRef.current = duration;
  durationHistoryRef.current = duration;
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopPlayback, setLoopPlayback] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [autoKey, setAutoKey] = useState(false);
  const [stagedPoseNodeIds, setStagedPoseNodeIds] = useState<string[]>([]);
  const stagedPoseNodeIdsRef = useRef<string[]>([]);
  stagedPoseNodeIdsRef.current = stagedPoseNodeIds;
  stagedPoseHistoryRef.current = stagedPoseNodeIds;
  const [stagedMaterialNodeIds, setStagedMaterialNodeIds] = useState<string[]>([]);
  const stagedMaterialNodeIdsRef = useRef<string[]>([]);
  stagedMaterialNodeIdsRef.current = stagedMaterialNodeIds;
  stagedMaterialHistoryRef.current = stagedMaterialNodeIds;

  // Modals, Saved Projects & Toast Feedback
  const initialSessionRef = useRef<ActiveSessionState | null | undefined>(undefined);
  if (initialSessionRef.current === undefined) {
    initialSessionRef.current = loadActiveSessionState();
  }
  const hasRestoredInitialSessionRef = useRef<boolean>(false);
  const [currentProjectId, setCurrentProjectId] = useState<string>(() => makeId('proj'));
  const [currentProjectTitle, setCurrentProjectTitle] = useState('Workspace Kosong');
  const [savedProjects, setSavedProjects] = useState<KinetixProjectData[]>(() => loadSavedProjectsList());
  const [autosaveDraft, setAutosaveDraft] = useState<KinetixProjectData | null>(() => loadAutosaveDraft());
  const [showHomeScreen, setShowHomeScreen] = useState<boolean>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('autostart') === '1') return false;
    } catch {
      // ignore URL parsing errors
    }
    return !(initialSessionRef.current?.inEditor);
  });
  const [showTutorialPage, setShowTutorialPage] = useState<boolean>(() =>
    isTutorialLocation(window.location.pathname, window.location.search, window.location.hash)
  );
  const openTutorialPage = useCallback(() => {
    setIsPlaying(false);
    setShowTutorialPage(true);
    try {
      if (window.location.pathname !== TUTORIAL_ROUTE_PATH) {
        window.history.pushState({ page: 'tutorial-petani-sawah' }, '', TUTORIAL_ROUTE_PATH);
      }
    } catch {
      // ignore history errors
    }
  }, []);
  const closeTutorialPage = useCallback(() => {
    setShowTutorialPage(false);
    try {
      if (isTutorialLocation(window.location.pathname, window.location.search, window.location.hash)) {
        window.history.pushState({ page: 'studio' }, '', '/');
      }
    } catch {
      // ignore history errors
    }
  }, []);
  useEffect(() => {
    const onPopState = () => {
      setShowTutorialPage(
        isTutorialLocation(window.location.pathname, window.location.search, window.location.hash)
      );
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [projectModalTab, setProjectModalTab] = useState<ProjectModalTab>('load');
  const [exportOpen, setExportOpen] = useState(false);
  const [exportInitialScope, setExportInitialScope] = useState<'active' | 'storyboard'>('active');
  const [personalAssets, setPersonalAssets] = useState<PersonalAssetItem[]>(() =>
    loadPersonalAssets()
  );
  const [pluginOpen, setPluginOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiLoadingPhase, setAiLoadingPhase] = useState<'generating' | 'verifying'>('generating');
  const [aiRepairStatus, setAiRepairStatus] = useState<string | null>(null);
  const [aiVisualQaEnabled, setAiVisualQaEnabled] = useState(true);
  const [aiPlanFirstEnabled, setAiPlanFirstEnabled] = useState(true);
  const [aiSearchRefEnabled, setAiSearchRefEnabled] = useState(false);
  const [aiOnlineGlbEnabled, setAiOnlineGlbEnabled] = useState(true);
  const pendingGlbLoadsRef = useRef<Set<Promise<void>>>(new Set());
  const trackGlbLoadPromise = useCallback((p: Promise<unknown>) => {
    const wrapped = p.then(
      () => undefined,
      () => undefined
    );
    pendingGlbLoadsRef.current.add(wrapped);
    void wrapped.finally(() => {
      pendingGlbLoadsRef.current.delete(wrapped);
    });
    return wrapped;
  }, []);
  const waitForPendingGlbLoads = useCallback(async (timeoutMs = 3500) => {
    const pending = Array.from(pendingGlbLoadsRef.current);
    if (pending.length === 0) return;
    await Promise.race([
      Promise.allSettled(pending),
      new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
    ]);
  }, []);
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([]);
  const aiNewChatRef = useRef(false);
  const [aiActionScope, setAiActionScope] = useState<AiActionScope>('auto');
  const [aiGenerationStyle, setAiGenerationStyle] = useState<AiGenerationStyle>('auto');
  const [aiSpecialty, setAiSpecialty] = useState<AiSpecialtyMode>('auto');
  const [aiModelPreference, setAiModelPreference] = useState<AiModelPreference>(() =>
    loadAiModelPreference()
  );
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const [audioClips, setAudioClips] = useState<AudioClip[]>([]);
  const audioClipsRef = useRef<AudioClip[]>([]);
  audioClipsRef.current = audioClips;
  const [subtitles, setSubtitles] = useState<SubtitleCue[]>([]);
  const subtitlesRef = useRef<SubtitleCue[]>([]);
  subtitlesRef.current = subtitles;
  const [subtitleConfig, setSubtitleConfig] = useState<SubtitleConfig>(() => ({
    ...DEFAULT_SUBTITLE_CONFIG,
  }));
  const [effectsConfig, setEffectsConfig] = useState<SceneEffectsConfig>(() => ({
    ...DEFAULT_EFFECTS_CONFIG,
  }));
  effectsConfigHistoryRef.current = effectsConfig;
  const [storyboardOpen, setStoryboardOpen] = useState(false);
  const [glbLibraryOpen, setGlbLibraryOpen] = useState(false);
  const [glbLibraryTab, setGlbLibraryTab] = useState<'user' | 'bundled' | 'online'>('user');
  const [glbLibraryItems, setGlbLibraryItems] = useState<UserGlbAssetRecord[]>([]);
  const glbLibraryItemsRef = useRef<UserGlbAssetRecord[]>([]);
  glbLibraryItemsRef.current = glbLibraryItems;
  const [glbLibraryLoading, setGlbLibraryLoading] = useState(false);
  const [scriptOpen, setScriptOpen] = useState(false);
  const [explainerPanelOpen, setExplainerPanelOpen] = useState(false);
  const spawnFocusTimerRef = useRef<number | null>(null);
  const [uvEditorOpen, setUvEditorOpen] = useState(false);
  const [activeWorkspace, setActiveWorkspace] = useState<BlenderWorkspaceId>('layout');
  const [compositingConfig, setCompositingConfig] = useState<CompositingConfig>(() => ({
    ...DEFAULT_COMPOSITING_CONFIG,
  }));
  const compositingConfigRef = useRef<CompositingConfig>(DEFAULT_COMPOSITING_CONFIG);
  compositingConfigRef.current = compositingConfig;
  compositingConfigHistoryRef.current = compositingConfig;
  const [texturePaintBrush, setTexturePaintBrush] = useState<TexturePaintBrushConfig>(() => ({
    ...DEFAULT_TEXTURE_PAINT_BRUSH,
  }));
  const [texturePaintEpoch, setTexturePaintEpoch] = useState(0);
  const [uvToolbarEpoch, setUvToolbarEpoch] = useState(0);
  const [geometryNodesConfig, setGeometryNodesConfig] = useState<GeometryNodesGraphConfig>(() => ({
    ...DEFAULT_GEOMETRY_NODES_CONFIG,
  }));
  const geometryNodesConfigRef = useRef<GeometryNodesGraphConfig>(geometryNodesConfig);
  geometryNodesConfigRef.current = geometryNodesConfig;
  const [inspectorTabSignal, setInspectorTabSignal] = useState<{
    tab: 'properties' | 'lighting' | 'blender';
    seq: number;
  }>({ tab: 'properties', seq: 0 });
  const [aiPromptOpen, setAiPromptOpen] = useState(false);
  const [aiPromptMode, setAiPromptMode] = useState<ExternalAiPromptMode>('full_project');
  const [storyboardScenes, setStoryboardScenes] = useState<StoryboardSceneRecord[]>([]);
  const [activeStoryboardSceneId, setActiveStoryboardSceneId] = useState<string | null>(null);
  const [storyboardPlayingAll, setStoryboardPlayingAll] = useState(false);
  const [storyboardBusySceneId, setStoryboardBusySceneId] = useState<string | null>(null);
  const [storyboardBusyAction, setStoryboardBusyAction] = useState<'ai_3d' | 'tts' | null>(null);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [audioSyncEpoch, setAudioSyncEpoch] = useState(0);
  const currentTimeRef = useRef(0);
  const lastAudioTimeRef = useRef(0);
  const sampleLoadSeqRef = useRef(0);
  const projectLoadDismissTimerRef = useRef<number | null>(null);
  const [projectLoading, setProjectLoading] = useState<ProjectLoadingState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [webglCaps, setWebglCaps] = useState({ isSoftwareGl: false, maxAniso: 4 });

  // Track manual seeks or loop wrap-arounds to re-sync Web Audio timeline playback
  useEffect(() => {
    const prev = lastAudioTimeRef.current;
    currentTimeRef.current = currentTime;
    lastAudioTimeRef.current = currentTime;
    if (isPlaying && audioClips.some((c) => !c.muted)) {
      const jumpedBackward = currentTime < prev - 0.15;
      const jumpedForward = currentTime > prev + 0.6;
      if (jumpedBackward || jumpedForward) {
        setAudioSyncEpoch((e) => e + 1);
      }
    }
  }, [currentTime, isPlaying, audioClips]);

  // Discard unkeyed staged viewport poses/materials whenever the user scrubs the timeline or starts playback
  useEffect(() => {
    setStagedPoseNodeIds((prev) => (prev.length === 0 ? prev : []));
    setStagedMaterialNodeIds((prev) => (prev.length === 0 ? prev : []));
  }, [currentTime, isPlaying]);

  // Synchronized Web Audio API playback during studio timeline playback
  useEffect(() => {
    const activeClips = audioClips.filter((c) => !c.muted);
    if (!isPlaying || activeClips.length === 0) return;

    let cancelled = false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const sources: AudioBufferSourceNode[] = [];
    const startTimelineAt = currentTimeRef.current;
    const rate = Math.max(0.25, Math.min(4, playbackSpeed || 1));

    (async () => {
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const anchorWall = ctx.currentTime;
        const decoded = await Promise.all(
          activeClips.map(async (clip) => {
            try {
              const buffer = await decodeAudioDataUrl(clip.dataUrl);
              return { clip, buffer };
            } catch {
              return null;
            }
          })
        );
        if (cancelled) return;

        const decodeElapsedTimeline = (ctx.currentTime - anchorWall) * rate;
        const nowTimeline = startTimelineAt + decodeElapsedTimeline;

        for (const item of decoded) {
          if (!item) continue;
          const { clip, buffer } = item;
          const clipEnd = clip.startTime + buffer.duration;
          if (clipEnd <= nowTimeline + 0.02) continue;

          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.playbackRate.value = rate;

          const gain = ctx.createGain();
          const baseVol = Math.max(0, Math.min(1.5, clip.volume));
          const hasVo = activeClips.some((c) => c.kind === 'voiceover' && !c.muted && c.duration > 0);
          if (clip.kind === 'bgm' && clip.autoDuck !== false && hasVo) {
            const schedStart = ctx.currentTime;
            const remainingTimeline = Math.max(0.2, clipEnd - nowTimeline);
            const stepTl = 0.05;
            const steps = Math.min(2400, Math.ceil(remainingTimeline / stepTl) + 1);
            gain.gain.setValueAtTime(
              baseVol * computeBgmDuckingMultiplier(nowTimeline, clip, activeClips),
              schedStart
            );
            for (let s = 1; s < steps; s++) {
              const tlT = nowTimeline + s * stepTl;
              const wallT = schedStart + (s * stepTl) / rate;
              gain.gain.linearRampToValueAtTime(
                baseVol * computeBgmDuckingMultiplier(tlT, clip, activeClips),
                wallT
              );
            }
          } else {
            gain.gain.value = baseVol;
          }
          src.connect(gain);
          gain.connect(ctx.destination);

          if (clip.startTime >= nowTimeline) {
            const delaySec = (clip.startTime - nowTimeline) / rate;
            src.start(ctx.currentTime + delaySec, 0);
          } else {
            const offsetSec = nowTimeline - clip.startTime;
            if (offsetSec < buffer.duration) {
              src.start(ctx.currentTime, offsetSec);
            }
          }
          sources.push(src);
        }
      } catch {
        // Autoplay restriction before user interaction is safely ignored
      }
    })();

    return () => {
      cancelled = true;
      for (const s of sources) {
        try {
          s.stop();
        } catch {
          // already stopped
        }
      }
      ctx.close().catch(() => {});
    };
  }, [isPlaying, playbackSpeed, audioClips, audioSyncEpoch]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Helper to spawn any built-in or plugin asset into Three.js + React state
  const spawnAsset = useCallback(
    (
      assetKey: string,
      position: Vec3Tuple = [0, 0, 0],
      customKeyframes?: Keyframe[],
      customName?: string
    ): string | null => {
      const vp = viewportRef.current;
      if (!vp) return null;

      let object: THREE.Object3D;
      let defaultMat: StudioMaterialConfig;
      let kind: SceneNodeMeta['kind'] = 'primitive';
      let name = customName || assetKey;

      if (assetKey.startsWith('plugin:')) {
        const [, pluginId, pAssetKey] = assetKey.split(':');
        const pl = plugins.find((p) => p.id === pluginId);
        const assetDef = pl?.assets.find((a) => a.key === pAssetKey);
        if (!assetDef) return null;
        const built = buildPluginAssetObject(assetDef, webglCaps.maxAniso);
        object = built.object;
        defaultMat = built.defaultMat;
        kind = 'plugin';
        name = customName || assetDef.name;
      } else {
        const cat = BUILTIN_ASSET_CATALOG.find((c) => c.key === assetKey);
        const built = buildBuiltinObject(assetKey, webglCaps.isSoftwareGl, webglCaps.maxAniso);
        object = built.object;
        defaultMat = built.defaultMat;
        kind = cat?.category || 'primitive';
        name = customName || cat?.name || assetKey;
      }

      const id = makeId('obj');
      const finalPosition: Vec3Tuple =
        Math.abs(position[1]) < 0.001 && object.position.y > 0.01
          ? [position[0], Number(object.position.y.toFixed(2)), position[2]]
          : position;
      object.position.set(finalPosition[0], finalPosition[1], finalPosition[2]);
      vp.registerObject(id, object);

      const newNode: SceneNodeMeta = {
        id,
        name,
        kind,
        assetKey,
        visible: true,
        locked: false,
        position: finalPosition,
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        material: defaultMat,
        lightColor: kind === 'light' ? defaultMat.color : undefined,
        lightIntensity:
          assetKey === 'spot_light'
            ? 6
            : assetKey === 'area_light'
            ? 5
            : assetKey === 'directional_light'
            ? 2.4
            : kind === 'light'
            ? 4
            : undefined,
        lightDistance: assetKey === 'point_light' ? 25 : assetKey === 'spot_light' ? 35 : undefined,
        lightAngle: assetKey === 'spot_light' ? 36 : undefined,
        lightPenumbra: assetKey === 'spot_light' ? 0.4 : undefined,
        lightCastShadow: kind === 'light' && assetKey !== 'area_light' ? true : undefined,
        cameraTarget: kind === 'camera' ? [0, 0.9, 0] : undefined,
        cameraFov: kind === 'camera' ? 45 : undefined,
        characterAction: assetKey === 'realistic_human' ? 'idle' : undefined,
        characterSpeed: assetKey === 'realistic_human' ? 1.0 : undefined,
        lipSyncEnabled: assetKey === 'realistic_human' ? false : undefined,
        customCallout: assetKey === 'callout_3d' ? { ...DEFAULT_CALLOUT_CONFIG } : undefined,
        customCounter: assetKey === 'counter_3d' ? { ...DEFAULT_COUNTER_CONFIG } : undefined,
        customFlowArrow: assetKey === 'flow_arrow_3d' ? { ...DEFAULT_FLOW_ARROW_CONFIG } : undefined,
        customPieChart: assetKey === 'pie_chart_3d' ? clonePieChartConfig() : undefined,
        keyframes: customKeyframes || [],
      };

      commitNodes((prev) => [...prev, newNode]);
      applySelectionState([id], id);

      // Immediately switch to Orbit Editor & center/zoom camera onto the newly added object
      setCameraViewMode('orbit');
      setIsPlaying(false);
      window.setTimeout(() => {
        viewportRef.current?.focusObject(id);
      }, 40);

      return id;
    },
    [applySelectionState, commitNodes, plugins, webglCaps]
  );

  // =========================================================================
  // 100% AI-Free Explainer Fast-Builder Handlers
  // =========================================================================
  const handleSpawnSvgIcon3D = useCallback(
    (opts: {
      name: string;
      svgMarkup: string;
      depth: number;
      bevel: boolean;
      overrideColor?: string;
    }) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const layers = parseSvgMarkupToOutlines(
        opts.svgMarkup,
        opts.overrideColor || '#f59e0b',
        1.45
      );
      if (layers.length === 0) {
        showToast('Kode SVG tidak memiliki path/bentuk yang dapat diekstrusi.');
        return;
      }
      pushSceneHistory(`Tambah Ikon 3D: ${opts.name}`);
      const { object, primaryProceduralSpec } = buildExtrudedSvgGroup(layers, {
        depth: opts.depth,
        bevel: opts.bevel,
        overrideColor: opts.overrideColor,
        name: opts.name,
      });
      const id = makeId('svg3d');
      const pos: Vec3Tuple = [...cursor3D];
      object.position.set(pos[0], pos[1], pos[2]);
      vp.registerObject(id, object);

      const baseColor = opts.overrideColor || layers[0]?.color || '#f59e0b';
      const newNode: SceneNodeMeta = {
        id,
        name: opts.name,
        kind: 'custom_mesh',
        assetKey: 'svg_extrude_3d',
        visible: true,
        locked: false,
        position: pos,
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        material: {
          ...DEFAULT_MATERIAL_CONFIG,
          color: baseColor,
          roughness: 0.36,
          metalness: 0.16,
        },
        proceduralGeometry: primaryProceduralSpec ?? undefined,
        hasCustomGeometry: true,
        keyframes: [],
      };
      commitNodes((prev) => [...prev, newNode]);
      applySelectionState([id], id);
      setCameraViewMode('orbit');
      setIsPlaying(false);
      if (spawnFocusTimerRef.current !== null) {
        window.clearTimeout(spawnFocusTimerRef.current);
      }
      spawnFocusTimerRef.current = window.setTimeout(() => {
        spawnFocusTimerRef.current = null;
        viewportRef.current?.focusObject(id);
      }, 40);
      showToast(`Ikon 3D "${opts.name}" ditambahkan ke panggung`);
    },
    [applySelectionState, commitNodes, cursor3D, pushSceneHistory, showToast]
  );

  const handleSpawnExplainerPropKit = useCallback(
    (kitId: ExplainerPropKitId, accentColor?: string) => {
      const vp = viewportRef.current;
      if (!vp) return;
      pushSceneHistory(`Tambah Kit Explainer: ${kitId}`);
      const group = buildExplainerPropKit(kitId, accentColor);
      const id = makeId('kit');
      const pos: Vec3Tuple = [...cursor3D];
      group.position.set(pos[0], pos[1], pos[2]);
      vp.registerObject(id, group);

      const newNode: SceneNodeMeta = {
        id,
        name: group.name || kitId,
        kind: 'custom_mesh',
        assetKey: `explainer_kit_${kitId}`,
        visible: true,
        locked: false,
        position: pos,
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        material: { ...DEFAULT_MATERIAL_CONFIG, roughness: 0.42, metalness: 0.2 },
        hasCustomGeometry: true,
        keyframes: [],
      };
      commitNodes((prev) => [...prev, newNode]);
      applySelectionState([id], id);
      setCameraViewMode('orbit');
      setIsPlaying(false);
      if (spawnFocusTimerRef.current !== null) {
        window.clearTimeout(spawnFocusTimerRef.current);
      }
      spawnFocusTimerRef.current = window.setTimeout(() => {
        spawnFocusTimerRef.current = null;
        viewportRef.current?.focusObject(id);
      }, 40);
      showToast(`"${newNode.name}" ditambahkan`);
    },
    [applySelectionState, commitNodes, cursor3D, pushSceneHistory, showToast]
  );

  const measureNodeRestBounds = useCallback(
    (vp: ViewportHandle, node: SceneNodeMeta) => {
      const obj = vp.getObject(node.id);
      if (!obj) return null;
      const prevPos = obj.position.clone();
      const prevRot = obj.rotation.clone();
      const prevScale = obj.scale.clone();
      const prevVis = obj.visible;
      obj.position.set(node.position[0], node.position[1], node.position[2]);
      obj.rotation.set(node.rotation[0], node.rotation[1], node.rotation[2]);
      obj.scale.set(node.scale[0], node.scale[1], node.scale[2]);
      obj.visible = true;
      const bounds = computeObjectWorldBounds(obj);
      obj.position.copy(prevPos);
      obj.rotation.copy(prevRot);
      obj.scale.copy(prevScale);
      obj.visible = prevVis;
      obj.updateMatrixWorld(true);
      return bounds;
    },
    []
  );

  const handleApplySmartLayout = useCallback(
    (mode: SmartLayoutMode, spacing: number, targetNodeIds?: string[]) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const curNodes = nodesRef.current;
      const targetSet = targetNodeIds && targetNodeIds.length > 0 ? new Set(targetNodeIds) : null;
      const targets = curNodes.filter(
        (n) =>
          n.kind !== 'light' &&
          n.kind !== 'camera' &&
          n.visible &&
          (!targetSet || targetSet.has(n.id))
      );
      if (targets.length === 0) return;

      pushSceneHistory('Tata Rapi Otomatis');
      const layoutInputs = targets.map((n) => {
        const b = measureNodeRestBounds(vp, n);
        return {
          id: n.id,
          position: n.position,
          boundsMinY: b?.hasGeometry ? b.min[1] : n.position[1],
          sizeX: b?.hasGeometry ? Math.max(0.5, b.size[0]) : 1,
          sizeZ: b?.hasGeometry ? Math.max(0.5, b.size[2]) : 1,
        };
      });
      const results = computeAutoLayoutTransforms(layoutInputs, mode, spacing);
      const posMap = new Map(results.map((r) => [r.id, r.position]));
      commitNodes((prev) =>
        prev.map((n) => {
          const nextPos = posMap.get(n.id);
          if (!nextPos) return n;
          const obj = vp.getObject(n.id);
          if (obj) {
            obj.position.set(nextPos[0], nextPos[1], nextPos[2]);
            obj.updateMatrixWorld(true);
          }
          return { ...n, position: nextPos };
        })
      );

      // Compute combined span so orbit camera frames all laid-out objects clearly
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      results.forEach((r) => {
        if (r.position[0] < minX) minX = r.position[0];
        if (r.position[0] > maxX) maxX = r.position[0];
        if (r.position[2] < minZ) minZ = r.position[2];
        if (r.position[2] > maxZ) maxZ = r.position[2];
      });
      const centerX = Number.isFinite(minX) ? (minX + maxX) * 0.5 : 0;
      const centerZ = Number.isFinite(minZ) ? (minZ + maxZ) * 0.5 : 0;
      const span = Math.max(2.2, Math.hypot(maxX - minX, maxZ - minZ) + 2.4);
      if (spawnFocusTimerRef.current !== null) {
        window.clearTimeout(spawnFocusTimerRef.current);
        spawnFocusTimerRef.current = null;
      }
      setIsPlaying(false);
      setCameraViewMode('orbit');
      vp.setOrbitTarget([centerX, 0.85, centerZ], Math.max(7.2, span * 1.35));
      vp.requestRender();
      showToast(`${results.length} objek dirapikan (${mode})`);
    },
    [commitNodes, measureNodeRestBounds, pushSceneHistory, showToast]
  );

  const handleApplyMotionAtPlayhead = useCallback(
    (nodeId: string, preset: MotionPresetId, startTime: number, animDur: number) => {
      const target = nodesRef.current.find((n) => n.id === nodeId);
      if (!target) return;
      pushSceneHistory(`Animasi ${preset}`);
      setStudioMode('animate');
      setStagedPoseNodeIds((prev) => prev.filter((x) => x !== nodeId));
      setStagedMaterialNodeIds((prev) => prev.filter((x) => x !== nodeId));
      const newKfs = generateMotionPresetKeyframes(target, preset, animDur, startTime);
      const isPathChoreo =
        preset === 'walk_a_to_b' ||
        preset === 'drive_turn_curve' ||
        preset === 'fly_passby' ||
        preset === 'fly_orbit';
      const isFlyingChoreo = preset === 'fly_passby' || preset === 'fly_orbit';
      const isHumanoidTarget =
        target.assetKey === 'realistic_human' || Boolean(target.autoRigHumanoid);

      commitNodes((prev) =>
        prev.map((n) => {
          if (n.id !== nodeId) return n;
          const endTime = newKfs[newKfs.length - 1]?.time ?? startTime + animDur;
          const kept = n.keyframes.filter(
            (k) => k.time < startTime - 0.05 || k.time > endTime + 0.05
          );
          return {
            ...n,
            ...(isPathChoreo
              ? {
                  smoothPath: true,
                  autoOrientPath: true,
                  autoBank: isFlyingChoreo,
                  ...(preset === 'walk_a_to_b' && isHumanoidTarget
                    ? { characterAction: 'walk' as const }
                    : {}),
                }
              : {}),
            keyframes: [...kept, ...newKfs].sort((a, b) => a.time - b.time),
          };
        })
      );
      const maxEnd = Math.max(duration, ...newKfs.map((k) => k.time));
      if (maxEnd > duration) setDuration(Math.min(180, Math.ceil(maxEnd)));
      setCurrentTime(startTime);
      setIsPlaying(true);
      showToast(`Animasi "${preset}" diterapkan mulai ${startTime.toFixed(2)}s`);
    },
    [commitNodes, duration, pushSceneHistory, showToast]
  );

  const handleApplyStaggerEntrance = useCallback(
    (
      nodeIds: string[],
      preset: MotionPresetId,
      startTime: number,
      stepDelay: number,
      animDuration: number,
      customTimes?: number[]
    ) => {
      const targetSet = new Set(nodeIds);
      const targets = nodesRef.current.filter((n) => targetSet.has(n.id));
      if (targets.length === 0) return;

      pushSceneHistory('Stagger Animasi Berurutan');
      const targetIds = targets.map((t) => t.id);
      setStagedPoseNodeIds((prev) => prev.filter((x) => !targetIds.includes(x)));
      setStagedMaterialNodeIds((prev) => prev.filter((x) => !targetIds.includes(x)));

      const kfMap = buildStaggerEntranceKeyframes(targets, {
        preset,
        startTime,
        stepDelay,
        animDuration,
        customTimes,
      });

      let maxT = duration;
      Object.values(kfMap).forEach((kfs) => {
        kfs.forEach((k) => {
          if (k.time > maxT) maxT = k.time;
        });
      });
      if (maxT > duration) setDuration(Math.min(180, Math.ceil(maxT + 0.5)));

      commitNodes((prev) =>
        prev.map((n) => (kfMap[n.id] ? { ...n, keyframes: kfMap[n.id] } : n))
      );
      setCurrentTime(0);
      setIsPlaying(true);
      showToast(`${targets.length} objek dianimasikan berurutan`);
    },
    [commitNodes, duration, pushSceneHistory, showToast]
  );

  const handleApplyAutoCameraFocus = useCallback(
    (stops: Array<{ nodeId: string; startTime: number; holdDuration: number }>, fov = 44) => {
      const vp = viewportRef.current;
      if (!vp || stops.length === 0) return;

      pushSceneHistory('Buat Auto-Kamera Fokus');
      const curNodes = nodesRef.current;
      const focusStops = stops
        .map((st) => {
          const nd = curNodes.find((n) => n.id === st.nodeId);
          if (!nd) return null;
          const b = measureNodeRestBounds(vp, nd);
          const center: Vec3Tuple = b?.hasGeometry
            ? b.center
            : [nd.position[0], nd.position[1] + 0.75, nd.position[2]];
          const radius = b?.hasGeometry
            ? Math.max(0.85, Math.hypot(b.size[0], b.size[1], b.size[2]) * 0.5)
            : 1.2;
          return {
            nodeId: nd.id,
            center,
            radius,
            startTime: st.startTime,
            holdDuration: st.holdDuration,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (focusStops.length === 0) return;

      const camKfs = buildAutoCameraFocusKeyframes(focusStops, { fov });
      const lastCamTime = camKfs[camKfs.length - 1]?.time ?? duration;
      if (lastCamTime > duration) setDuration(Math.min(180, Math.ceil(lastCamTime + 0.5)));

      const existingCam = curNodes.find((n) => n.kind === 'camera');
      if (existingCam) {
        commitNodes((prev) =>
          prev.map((n) =>
            n.id === existingCam.id
              ? {
                  ...n,
                  keyframes: camKfs,
                  position: camKfs[0]?.position ?? n.position,
                  cameraTarget: camKfs[0]?.cameraTarget ?? n.cameraTarget,
                  cameraFov: fov,
                }
              : n
          )
        );
      } else {
        const camId = makeId('cam');
        const built = buildBuiltinObject('director_camera', webglCaps.isSoftwareGl, webglCaps.maxAniso);
        const startPos: Vec3Tuple = camKfs[0]?.position ?? [0, 2.2, 6];
        built.object.position.set(startPos[0], startPos[1], startPos[2]);
        vp.registerObject(camId, built.object);
        const newCam: SceneNodeMeta = {
          id: camId,
          name: 'Kamera Sutradara',
          kind: 'camera',
          assetKey: 'director_camera',
          visible: true,
          locked: false,
          position: startPos,
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          material: built.defaultMat,
          cameraTarget: camKfs[0]?.cameraTarget ?? [0, 0.8, 0],
          cameraFov: fov,
          keyframes: camKfs,
        };
        commitNodes((prev) => [...prev, newCam]);
      }

      setCameraViewMode('director');
      setCurrentTime(0);
      setIsPlaying(true);
      vp.requestRender();
      showToast(`Kamera Sutradara otomatis menyusuri ${focusStops.length} objek`);
    },
    [commitNodes, duration, measureNodeRestBounds, pushSceneHistory, showToast, webglCaps]
  );

  const handleBuildVoiceDrivenTimeline = useCallback(
    (opts: {
      cues: SubtitleCue[];
      audioClips: AudioClip[];
      syncObjectsEntrance: boolean;
      syncAutoCamera: boolean;
      animatePresenter: boolean;
      entrancePreset: MotionPresetId;
    }) => {
      const vp = viewportRef.current;
      if (!vp || opts.cues.length === 0) return;

      pushSceneHistory('Bangun Timeline Explainer Otomatis');
      setSubtitles(opts.cues);
      setSubtitleConfig((prev) => ({ ...prev, enabled: true }));

      if (opts.audioClips.length > 0) {
        setAudioClips((prev) => [
          ...prev.filter((c) => c.kind !== 'voiceover'),
          ...opts.audioClips,
        ]);
      }

      const maxCueEnd = Math.max(...opts.cues.map((c) => c.endTime), 4);
      setDuration(Math.min(180, Math.ceil(maxCueEnd + 0.6)));

      const curNodes = nodesRef.current;
      const stageObjs = curNodes.filter(
        (n) => n.kind !== 'light' && n.kind !== 'camera' && n.visible && n.assetKey !== 'realistic_human'
      );

      let updatedNodes = curNodes.map((n) => {
        if (opts.animatePresenter && n.assetKey === 'realistic_human') {
          return {
            ...n,
            characterAction: 'talk' as const,
            lipSyncEnabled: true,
          };
        }
        return n;
      });

      if (opts.syncObjectsEntrance && stageObjs.length > 0) {
        const customTimes = stageObjs.map((_, idx) => {
          const cue = opts.cues[Math.min(idx, opts.cues.length - 1)];
          return cue ? cue.startTime : idx * 1.5;
        });
        const kfMap = buildStaggerEntranceKeyframes(stageObjs, {
          preset: opts.entrancePreset,
          animDuration: 0.75,
          customTimes,
        });
        updatedNodes = updatedNodes.map((n) =>
          kfMap[n.id] ? { ...n, keyframes: kfMap[n.id] } : n
        );
      }

      if (opts.syncAutoCamera && stageObjs.length > 0) {
        const focusStops = opts.cues.map((cue, idx) => {
          const nd = stageObjs[idx % stageObjs.length];
          const b = measureNodeRestBounds(vp, nd);
          const center: Vec3Tuple = b?.hasGeometry
            ? b.center
            : [nd.position[0], nd.position[1] + 0.75, nd.position[2]];
          const radius = b?.hasGeometry
            ? Math.max(0.85, Math.hypot(b.size[0], b.size[1], b.size[2]) * 0.5)
            : 1.2;
          return {
            nodeId: nd.id,
            center,
            radius,
            startTime: cue.startTime,
            holdDuration: Math.max(0.8, cue.endTime - cue.startTime),
          };
        });
        const camKfs = buildAutoCameraFocusKeyframes(focusStops, { fov: 44 });
        const existingCam = updatedNodes.find((n) => n.kind === 'camera');
        if (existingCam) {
          updatedNodes = updatedNodes.map((n) =>
            n.id === existingCam.id
              ? {
                  ...n,
                  keyframes: camKfs,
                  position: camKfs[0]?.position ?? n.position,
                  cameraTarget: camKfs[0]?.cameraTarget ?? n.cameraTarget,
                  cameraFov: 44,
                }
              : n
          );
        } else {
          const camId = makeId('cam');
          const built = buildBuiltinObject('director_camera', webglCaps.isSoftwareGl, webglCaps.maxAniso);
          const startPos: Vec3Tuple = camKfs[0]?.position ?? [0, 2.2, 6];
          built.object.position.set(startPos[0], startPos[1], startPos[2]);
          vp.registerObject(camId, built.object);
          updatedNodes.push({
            id: camId,
            name: 'Kamera Sutradara',
            kind: 'camera',
            assetKey: 'director_camera',
            visible: true,
            locked: false,
            position: startPos,
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            material: built.defaultMat,
            cameraTarget: camKfs[0]?.cameraTarget ?? [0, 0.8, 0],
            cameraFov: 44,
            keyframes: camKfs,
          });
        }
        setCameraViewMode('director');
      }

      commitNodes(updatedNodes);
      setCurrentTime(0);
      setIsPlaying(true);
      vp.requestRender();
      showToast(
        `Timeline Explainer siap (${opts.cues.length} segmen${opts.audioClips.length > 0 ? ' + suara TTS' : ''})`
      );
    },
    [commitNodes, measureNodeRestBounds, pushSceneHistory, showToast, webglCaps]
  );

  const clearProjectLoadDismissTimer = useCallback(() => {
    if (projectLoadDismissTimerRef.current !== null) {
      window.clearTimeout(projectLoadDismissTimerRef.current);
      projectLoadDismissTimerRef.current = null;
    }
  }, []);

  const dismissProjectLoading = useCallback(() => {
    clearProjectLoadDismissTimer();
    setProjectLoading(null);
  }, [clearProjectLoadDismissTimer]);

  const finishProjectLoading = useCallback(
    (
      loadSeq: number,
      title: string,
      totalAssets: number,
      hadErrors = false,
      downloadedBytes?: number,
      totalBytes?: number
    ) => {
      if (sampleLoadSeqRef.current !== loadSeq) return;
      clearProjectLoadDismissTimer();
      window.requestAnimationFrame(() => {
        if (sampleLoadSeqRef.current !== loadSeq) return;
        setProjectLoading({
          loadSeq,
          title,
          phaseLabel: hadErrors
            ? 'Proyek dimuat (sebagian aset gagal)'
            : 'Proyek siap dijalankan!',
          detailLabel:
            totalAssets > 0
              ? `${totalAssets} model 3D & animasi aktif di viewport`
              : 'Geometri, kamera, & timeline aktif',
          percent: 100,
          completedAssets: totalAssets,
          totalAssets,
          downloadedBytes,
          totalBytes,
          status: 'completed',
        });
        projectLoadDismissTimerRef.current = window.setTimeout(() => {
          projectLoadDismissTimerRef.current = null;
          setProjectLoading((curr) =>
            curr && curr.loadSeq === loadSeq ? null : curr
          );
        }, 420);
      });
    },
    [clearProjectLoadDismissTimer]
  );

  const hydrateBundledGlbNode = useCallback(
    (
      nodeId: string,
      assetUrl: string,
      targetMaxDim: number | undefined,
      loadSeq: number,
      options?: {
        materialOverride?: Partial<StudioMaterialConfig>;
        defaultMat?: StudioMaterialConfig;
        onDownloadProgress?: (ratio: number, loadedBytes: number, totalBytes: number) => void;
        onPhaseChange?: (phase: 'downloading' | 'parsing') => void;
      }
    ): Promise<boolean> => {
      return importThreeAssetFromUrl(assetUrl, {
        targetMaxDim: targetMaxDim ?? 12,
        onDownloadProgress: options?.onDownloadProgress,
        onPhaseChange: options?.onPhaseChange,
      })
        .then((res) => {
          if (sampleLoadSeqRef.current !== loadSeq) return false;
          const vp = viewportRef.current;
          if (!vp) return false;
          const hostObj = vp.getObject(nodeId);
          if (!hostObj) return false;
          hostObj.add(res.object);
          if (options?.materialOverride && options?.defaultMat) {
            const ov = options.materialOverride;
            applyMaterialConfigToObject(
              res.object,
              {
                ...options.defaultMat,
                ...ov,
                ...(ov.uvAutoScale === undefined &&
                (ov.uvRepeatX !== undefined || ov.uvRepeatY !== undefined)
                  ? { uvAutoScale: false }
                  : {}),
              },
              webglCaps.isSoftwareGl,
              webglCaps.maxAniso,
              true
            );
          }
          const existingMeta = nodesRef.current.find((n) => n.id === nodeId);
          if (res.clips.length > 0) {
            vp.setObjectAnimations(nodeId, res.clips, {
              clipName: existingMeta?.activeClip,
              speed: existingMeta?.animationSpeed,
            });
            setNodes((prev) =>
              prev.map((n) =>
                n.id === nodeId
                  ? {
                      ...n,
                      animationClips: res.clips.map((c) => c.name || 'Animasi'),
                      activeClip: n.activeClip || res.clips[0]?.name || 'Animasi',
                    }
                  : n
              )
            );
          }
          if (existingMeta?.autoRigHumanoid) {
            const matchedLib = glbLibraryItemsRef.current.find((it) => it.url === assetUrl);
            autoRigStaticHumanoid(hostObj, {
              frontAxis: matchedLib?.frontAxis ?? '+z',
              initialAction: existingMeta.characterAction ?? 'walk',
              initialSpeed: existingMeta.characterSpeed ?? 1,
              initialTime: currentTimeRef.current,
            });
          }
          vp.requestRender();
          return true;
        })
        .catch((err) => {
          if (sampleLoadSeqRef.current === loadSeq) {
            console.warn('[Bundled GLB Load Error]', assetUrl, err);
          }
          return false;
        });
    },
    [webglCaps]
  );

  const runProjectLoadProgress = useCallback(
    (
      loadSeq: number,
      title: string,
      nodeCount: number,
      durationSec: number,
      pendingGlbTasks: Array<{
        nodeId: string;
        assetUrl: string;
        assetName: string;
        targetMaxDim?: number;
        materialOverride?: Partial<StudioMaterialConfig>;
        defaultMat?: StudioMaterialConfig;
      }>
    ) => {
      clearProjectLoadDismissTimer();

      if (pendingGlbTasks.length === 0) {
        setProjectLoading({
          loadSeq,
          title,
          phaseLabel: 'Membangun geometri & material 3D...',
          detailLabel: `${nodeCount} objek · ${durationSec}s timeline`,
          percent: 25,
          completedAssets: 0,
          totalAssets: 0,
          status: 'loading',
        });
        window.setTimeout(() => {
          if (sampleLoadSeqRef.current !== loadSeq) return;
          setProjectLoading({
            loadSeq,
            title,
            phaseLabel: 'Menyelaraskan kamera & timeline...',
            detailLabel: `${nodeCount} objek · menyiapkan render viewport`,
            percent: 72,
            completedAssets: 0,
            totalAssets: 0,
            status: 'loading',
          });
        }, 110);
        window.setTimeout(() => {
          finishProjectLoading(loadSeq, title, 0);
        }, 230);
        return;
      }

      const total = pendingGlbTasks.length;
      const ratios = new Float32Array(total);
      const urlByteMap = new Map<string, { loaded: number; total: number }>();
      let completedCount = 0;
      let errorCount = 0;
      let lastCommittedPercent = 16;
      let latestPhaseLabel = 'Mengunduh & mendekode aset 3D (.glb)...';
      let latestDetailLabel = `Mempersiapkan ${total} model 3D...`;

      const computeBytes = () => {
        let downloaded = 0;
        let expected = 0;
        urlByteMap.forEach((v) => {
          downloaded += v.loaded;
          expected += v.total;
        });
        return { downloaded, expected };
      };

      const commitProgress = (force = false) => {
        if (sampleLoadSeqRef.current !== loadSeq) return;
        let sum = 0;
        for (let i = 0; i < total; i++) sum += ratios[i];
        const avg = sum / total;
        const nextPercent = Math.min(98, Math.max(16, Math.round(16 + avg * 82)));
        if (!force && nextPercent <= lastCommittedPercent) return;
        lastCommittedPercent = nextPercent;
        const { downloaded, expected } = computeBytes();
        setProjectLoading({
          loadSeq,
          title,
          phaseLabel: latestPhaseLabel,
          detailLabel: latestDetailLabel,
          percent: nextPercent,
          completedAssets: completedCount,
          totalAssets: total,
          downloadedBytes: expected > 0 ? downloaded : undefined,
          totalBytes: expected > 0 ? expected : undefined,
          status: 'loading',
        });
      };

      setProjectLoading({
        loadSeq,
        title,
        phaseLabel: latestPhaseLabel,
        detailLabel: latestDetailLabel,
        percent: 16,
        completedAssets: 0,
        totalAssets: total,
        status: 'loading',
      });

      const taskPromises = pendingGlbTasks.map((task, idx) =>
        hydrateBundledGlbNode(task.nodeId, task.assetUrl, task.targetMaxDim, loadSeq, {
          materialOverride: task.materialOverride,
          defaultMat: task.defaultMat,
          onDownloadProgress: (ratio, loadedBytes, totalBytes) => {
            if (sampleLoadSeqRef.current !== loadSeq) return;
            urlByteMap.set(task.assetUrl, { loaded: loadedBytes, total: totalBytes });
            const weighted = Math.min(0.82, ratio * 0.82);
            if (weighted > ratios[idx]) {
              ratios[idx] = weighted;
            }
            latestPhaseLabel = 'Mengunduh model 3D (.glb)...';
            latestDetailLabel = `Mengunduh: ${task.assetName}`;
            commitProgress(false);
          },
          onPhaseChange: (phase) => {
            if (sampleLoadSeqRef.current !== loadSeq) return;
            if (phase === 'parsing') {
              ratios[idx] = Math.max(ratios[idx], 0.88);
              latestPhaseLabel = 'Mendekode geometri & tekstur 3D...';
              latestDetailLabel = `Memproses: ${task.assetName}`;
              commitProgress(true);
            }
          },
        }).then((ok) => {
          if (sampleLoadSeqRef.current !== loadSeq) return;
          ratios[idx] = 1;
          completedCount += 1;
          if (!ok) errorCount += 1;
          latestPhaseLabel =
            completedCount < total
              ? 'Memuat aset 3D ke scene...'
              : 'Menyelesaikan render scene 3D...';
          latestDetailLabel = ok
            ? `Selesai: ${task.assetName} (${completedCount}/${total})`
            : `Lewati aset bermasalah: ${task.assetName}`;
          commitProgress(true);
        })
      );

      void Promise.all(taskPromises).then(() => {
        if (sampleLoadSeqRef.current !== loadSeq) return;
        const { downloaded, expected } = computeBytes();
        finishProjectLoading(
          loadSeq,
          title,
          total,
          errorCount > 0,
          expected > 0 ? downloaded : undefined,
          expected > 0 ? expected : undefined
        );
      });
    },
    [clearProjectLoadDismissTimer, finishProjectLoading, hydrateBundledGlbNode]
  );

  // Load any Sample Project with Dynamic Camera Choreography
  const loadSampleProject = useCallback(
    (projectId: SampleProjectId) => {
      const vp = viewportRef.current;
      const bp = SAMPLE_PROJECTS.find((p) => p.id === projectId);
      if (!vp || !bp) return;

      const loadSeq = ++sampleLoadSeqRef.current;
      vp.clearScene();
      resetSceneHistory();
      setStagedPoseNodeIds([]);
      setStagedMaterialNodeIds([]);
      const builtNodes: SceneNodeMeta[] = [];
      const refToNodeId = new Map<string, string>();
      const pendingParents: Array<{ childId: string; parentRefId: string }> = [];
      const pendingLookAts: Array<{
        nodeId: string;
        targetRefId: string;
        surfaceMode?: LookAtSurfaceMode;
        localPoint?: Vec3Tuple;
        meshPath?: number[];
        orbitEnabled?: boolean;
        orbitLocalOffset?: Vec3Tuple;
      }> = [];
      const pendingGlbTasks: Array<{
        nodeId: string;
        assetUrl: string;
        assetName: string;
        targetMaxDim?: number;
        materialOverride?: Partial<StudioMaterialConfig>;
        defaultMat?: StudioMaterialConfig;
      }> = [];
      let camNodeId: string | null = null;

      bp.items.forEach((item) => {
        const isGroup = item.kind === 'group' || item.assetKey === 'group';
        const isBundledGlb = Boolean(item.assetUrl);
        const built =
          isGroup || isBundledGlb
            ? {
                object: new THREE.Group(),
                defaultMat: { ...DEFAULT_MATERIAL_CONFIG },
              }
            : item.sculptTimelineSpec
            ? {
                object: createSculptDemoObject(
                  item.sculptTimelineSpec,
                  webglCaps.isSoftwareGl,
                  webglCaps.maxAniso
                ),
                defaultMat: {
                  ...DEFAULT_MATERIAL_CONFIG,
                  ...item.sculptTimelineSpec.baseMaterial,
                },
              }
            : buildBuiltinObject(item.assetKey, webglCaps.isSoftwareGl, webglCaps.maxAniso);
        if (isGroup || isBundledGlb) built.object.name = item.name;
        const id = makeId('obj');
        if (item.refId) refToNodeId.set(item.refId, id);
        if (item.pivotOffset) {
          applyPivotDeltaToObject(built.object, item.pivotOffset);
        }
        const itemVisible = item.visible ?? true;
        built.object.visible = itemVisible;
        built.object.position.set(item.position[0], item.position[1], item.position[2]);
        if (item.rotation) built.object.rotation.set(item.rotation[0], item.rotation[1], item.rotation[2]);
        if (item.scale) built.object.scale.set(item.scale[0], item.scale[1], item.scale[2]);
        const nextMat: StudioMaterialConfig = item.materialOverride
          ? {
              ...built.defaultMat,
              ...item.materialOverride,
              ...(item.materialOverride.uvAutoScale === undefined &&
              (item.materialOverride.uvRepeatX !== undefined ||
                item.materialOverride.uvRepeatY !== undefined ||
                item.uvEdits)
                ? { uvAutoScale: false }
                : {}),
            }
          : item.uvEdits
          ? { ...built.defaultMat, uvAutoScale: false }
          : built.defaultMat;
        if ((item.materialOverride || item.uvEdits) && !isGroup && !isBundledGlb && !item.sculptTimelineSpec) {
          const preserveMultiPartColors =
            item.kind === 'realistic' && item.materialOverride?.color === undefined && !item.uvEdits;
          applyMaterialConfigToObject(
            built.object,
            nextMat,
            webglCaps.isSoftwareGl,
            webglCaps.maxAniso,
            !preserveMultiPartColors,
            preserveMultiPartColors ? item.materialOverride : undefined
          );
        }

        if (item.customCallout) {
          updateCallout3DTexture(built.object, item.customCallout);
        }
        if (item.customCounter) {
          updateAnimatedCounterAtTime(built.object, item.customCounter, 0);
        }

        let hasEditedUvs = false;
        if (item.uvEdits) {
          const uvSpec = item.uvEdits;
          const ownMeshes = collectOwnMeshes(built.object);
          for (const { mesh } of ownMeshes) {
            const geo = mesh.geometry;
            if (uvSpec.projection) {
              applyUvProjection(geo, uvSpec.projection);
            }
            if (uvSpec.packIslands) {
              packUvIslands(geo);
            }
            if (uvSpec.fitUnitSquare) {
              const snap = extractUvMeshSnapshot(geo);
              fitUvHandlesToUnitSquare(geo, snap, new Set());
            }
            if (uvSpec.rotateDeg) {
              const snap = extractUvMeshSnapshot(geo);
              rotateUvHandles(geo, snap, new Set(), (uvSpec.rotateDeg * Math.PI) / 180);
            }
            if (uvSpec.scale) {
              const snap = extractUvMeshSnapshot(geo);
              scaleUvHandles(geo, snap, new Set(), uvSpec.scale[0], uvSpec.scale[1], 0, 0);
            }
            if (uvSpec.offset) {
              const snap = extractUvMeshSnapshot(geo);
              translateUvHandles(geo, snap, new Set(), uvSpec.offset[0], uvSpec.offset[1]);
            }
            hasEditedUvs = true;
          }
        }

        let hasEditedSculpt = false;
        if (item.sculptEdits) {
          const sc = item.sculptEdits;
          const ownMeshes = collectOwnMeshes(built.object);
          for (const { mesh } of ownMeshes) {
            if (sc.subdivide && sc.subdivide > 0) {
              const passes = Math.min(2, sc.subdivide);
              for (let s = 0; s < passes; s++) {
                const subGeo = subdivideGeometry(mesh.geometry);
                mesh.geometry.dispose();
                mesh.geometry = subGeo;
              }
            }
            const geo = mesh.geometry;
            if (sc.noise) {
              displaceNoiseGeometry(geo, sc.noise.amplitude, sc.noise.frequency);
            }
            if (sc.strokes && sc.strokes.length > 0) {
              for (const st of sc.strokes) {
                const reps = Math.max(1, st.repeat ?? 1);
                const pt = new THREE.Vector3(st.point[0], st.point[1], st.point[2]);
                const nrm = new THREE.Vector3(st.normal[0], st.normal[1], st.normal[2]).normalize();
                for (let r = 0; r < reps; r++) {
                  applySculptBrush(
                    geo,
                    pt,
                    nrm,
                    st.mode,
                    st.radius,
                    st.strength,
                    Boolean(st.mirrorX)
                  );
                }
              }
            }
            if (sc.smooth) {
              const iters = Math.max(1, sc.smooth.iterations ?? 1);
              for (let k = 0; k < iters; k++) {
                smoothGeometry(geo, sc.smooth.factor);
              }
            }
            hasEditedSculpt = true;
          }
        }

        vp.registerObject(id, built.object);
        if (item.assetUrl) {
          pendingGlbTasks.push({
            nodeId: id,
            assetUrl: item.assetUrl,
            assetName: item.name,
            targetMaxDim: item.targetMaxDim,
            materialOverride: item.materialOverride,
            defaultMat: built.defaultMat,
          });
        }

        const kfs: Keyframe[] = item.keyframes.map((k, idx) => ({
          ...k,
          id: makeId(`kf${idx}`),
        }));

        const node: SceneNodeMeta = {
          id,
          name: item.name,
          kind: item.kind,
          assetKey: item.assetKey,
          assetMaxDim: item.targetMaxDim,
          visible: itemVisible,
          locked: item.locked ?? false,
          position: item.position,
          rotation: item.rotation ?? [0, 0, 0],
          scale: item.scale ?? [1, 1, 1],
          pivotOffset: item.pivotOffset ? ([...item.pivotOffset] as Vec3Tuple) : undefined,
          material: nextMat,
          hasCustomGeometry: hasEditedUvs || hasEditedSculpt ? true : undefined,
          cameraTarget: item.cameraTarget,
          cameraFov: item.cameraFov,
          characterAction: item.characterAction,
          characterSpeed: item.characterSpeed,
          lipSyncEnabled: item.lipSyncEnabled,
          customCallout: item.customCallout ? { ...item.customCallout } : undefined,
          customCounter: item.customCounter ? { ...item.customCounter } : undefined,
          sculptTimelineSpec: item.sculptTimelineSpec,
          keyframes: kfs,
        };
        builtNodes.push(node);
        if (item.parentRefId) pendingParents.push({ childId: id, parentRefId: item.parentRefId });
        if (item.lookAtTargetRefId) {
          pendingLookAts.push({
            nodeId: id,
            targetRefId: item.lookAtTargetRefId,
            surfaceMode: item.lookAtSurfaceMode,
            localPoint: item.lookAtTargetLocalPoint,
            meshPath: item.lookAtTargetMeshPath,
            orbitEnabled: item.lookAtOrbitEnabled,
            orbitLocalOffset: item.lookAtOrbitLocalOffset,
          });
        }
        if (item.kind === 'camera') camNodeId = id;
      });

      const nodeById = new Map(builtNodes.map((n) => [n.id, n]));
      pendingParents.forEach(({ childId, parentRefId }) => {
        const parentId = refToNodeId.get(parentRefId);
        const childNode = nodeById.get(childId);
        if (parentId && childNode) {
          childNode.parentId = parentId;
          vp.setObjectParent(childId, parentId, false);
        }
      });
      pendingLookAts.forEach(
        ({ nodeId, targetRefId, surfaceMode, localPoint, meshPath, orbitEnabled, orbitLocalOffset }) => {
          const targetId = refToNodeId.get(targetRefId);
          const node = nodeById.get(nodeId);
          if (targetId && node) {
            node.lookAtTargetId = targetId;
            if (surfaceMode) node.lookAtSurfaceMode = surfaceMode;
            if (localPoint) node.lookAtTargetLocalPoint = [...localPoint] as Vec3Tuple;
            if (meshPath) node.lookAtTargetMeshPath = [...meshPath];
            if (orbitEnabled) {
              node.lookAtOrbitEnabled = true;
              node.lookAtOrbitLocalOffset = orbitLocalOffset
                ? ([...orbitLocalOffset] as Vec3Tuple)
                : vp.computeLookAtOrbitOffset(nodeId, targetId) ?? undefined;
            }
          }
        }
      );

      const nextEnv: EnvironmentPreset = bp.environment ?? 'studio_dark';
      const is2DProject = projectId === 'motion_2d_showcase';
      const preferredHeroId =
        projectId === 'uv_mapping_showcase'
          ? refToNodeId.get('uv_box_atlas')
          : projectId === 'compositing_neon_showcase'
          ? refToNodeId.get('comp_plasma_core')
          : projectId === 'sculpting_clay_showcase'
          ? refToNodeId.get('sculpt_creature_head')
          : projectId === 'sculpting_process_demo'
          ? refToNodeId.get('sculpt_demo_hero')
          : projectId === 'cartoon_2d_in_3d_world'
          ? refToNodeId.get('cartoon_hero')
          : projectId === 'demo_lookat_permukaan_2m'
          ? refToNodeId.get('kubus_1')
          : undefined;
      setNodes(builtNodes);
      setSelectedId(preferredHeroId || camNodeId || builtNodes[0]?.id || null);
      setActiveSampleId(projectId);
      setEnvironmentPreset(nextEnv);
      setLightingConfig({
        ...LIGHTING_PRESETS[nextEnv],
        ...(is2DProject ? { fogEnabled: false } : {}),
      });
      setShowGrid((nextEnv === 'studio_dark' || nextEnv === 'studio_light') && !is2DProject);
      setCurrentProjectId(makeId('proj'));
      setCurrentProjectTitle(bp.title);
      setStudioMode(bp.recommendedWorkspace === 'sculpting' ? 'sculpt' : 'animate');
      setSelectedFaceIndices([]);
      setSelectedVertexIds([]);
      setDuration(bp.duration);
      setCurrentTime(0);

      const immediateAudio: AudioClip[] = [];
      if (bp.audioPresets?.bgm) {
        const bgmSpec = bp.audioPresets.bgm;
        const bgmAsset = generateProceduralBgm(bgmSpec.style, bp.duration);
        immediateAudio.push({
          id: makeId('bgm'),
          name: bgmSpec.name ?? bgmAsset.name,
          kind: 'bgm',
          dataUrl: bgmAsset.dataUrl,
          startTime: 0,
          duration: bgmAsset.duration,
          volume: bgmSpec.volume ?? 0.55,
          muted: false,
          autoDuck: true,
          duckLevel: bgmSpec.duckLevel ?? 0.24,
          provider: 'sfx_builtin',
        });
      }
      if (bp.audioPresets?.sfx && bp.audioPresets.sfx.length > 0) {
        bp.audioPresets.sfx.forEach((sfxSpec, sIdx) => {
          const sfxAsset = generateProceduralSfx(sfxSpec.id);
          immediateAudio.push({
            id: makeId(`sfx${sIdx}`),
            name: sfxSpec.name ?? sfxAsset.name,
            kind: 'sfx',
            dataUrl: sfxAsset.dataUrl,
            startTime: sfxSpec.startTime,
            duration: sfxAsset.duration,
            volume: sfxSpec.volume ?? 0.85,
            muted: false,
            provider: 'sfx_builtin',
          });
        });
      }
      setAudioClips(immediateAudio);

      if (bp.audioPresets?.voiceover) {
        const voSpec = bp.audioPresets.voiceover;
        const voVoice = voSpec.voice ?? 'id-ID-ArdiNeural';
        void generateTtsAudio({
          provider: 'edge_free',
          text: voSpec.text,
          voice: voVoice,
          rate: 1.0,
        })
          .then((ttsRes) => {
            if (sampleLoadSeqRef.current !== loadSeq) return;
            const voClip: AudioClip = {
              id: makeId('vo'),
              name: voSpec.name ?? 'Voiceover Narator AI',
              kind: 'voiceover',
              dataUrl: ttsRes.dataUrl,
              startTime: voSpec.startTime ?? 0.4,
              duration: ttsRes.duration,
              volume: voSpec.volume ?? 1.05,
              muted: false,
              provider: 'edge_free',
              voiceName: ttsRes.voice,
              sourceText: voSpec.text,
            };
            setAudioClips((prev) => [...prev, voClip]);
            setAudioSyncEpoch((e) => e + 1);
            showToast('Voiceover narator AI aktif & disinkronkan dengan BGM!');
          })
          .catch(() => {
            if (sampleLoadSeqRef.current !== loadSeq) return;
            showToast('Musik latar & 5 SFX aktif (TTS narator butuh koneksi server)');
          });
      }

      const builtSubtitles: SubtitleCue[] =
        bp.subtitles && bp.subtitles.length > 0
          ? bp.subtitles.map((cue, idx) => ({
              ...cue,
              id: makeId(`sub${idx}`),
            }))
          : [];
      setSubtitles(builtSubtitles);
      if (builtSubtitles.length > 0) {
        setSubtitleConfig((prev) => ({ ...prev, enabled: true }));
      }
      setEffectsConfig({ ...DEFAULT_EFFECTS_CONFIG });
      setCompositingConfig(
        bp.compositingConfig
          ? { ...bp.compositingConfig }
          : { ...DEFAULT_COMPOSITING_CONFIG }
      );
      if (bp.recommendedWorkspace === 'compositing') {
        setActiveWorkspace('compositing');
        setLeftCollapsed(true);
        setRightCollapsed(true);
        setTimelineCollapsed(true);
        setUvEditorOpen(false);
        setScriptOpen(false);
      } else if (bp.recommendedWorkspace === 'sculpting') {
        setActiveWorkspace('sculpting');
        setLeftCollapsed(false);
        setRightCollapsed(false);
        setTimelineCollapsed(true);
        setUvEditorOpen(false);
        setScriptOpen(false);
        setMirrorX(true);
        setInspectorTabSignal((s) => ({ tab: 'blender', seq: s.seq + 1 }));
      } else if (bp.recommendedWorkspace === 'animation') {
        setActiveWorkspace('animation');
        setLeftCollapsed(false);
        setRightCollapsed(false);
        setTimelineCollapsed(false);
        setUvEditorOpen(false);
        setScriptOpen(false);
      } else if (bp.recommendedWorkspace) {
        setActiveWorkspace(bp.recommendedWorkspace);
      } else {
        setActiveWorkspace('layout');
        setLeftCollapsed(false);
        setRightCollapsed(false);
        setTimelineCollapsed(false);
      }
      if (bp.storyboardScenes && bp.storyboardScenes.length > 0) {
        const buildSceneAudio = (
          audioSpec: SampleProjectAudioPreset | undefined,
          sceneDuration: number
        ): AudioClip[] => {
          const clips: AudioClip[] = [];
          if (audioSpec?.bgm) {
            const bgmAsset = generateProceduralBgm(audioSpec.bgm.style, sceneDuration);
            clips.push({
              id: makeId('bgm'),
              name: audioSpec.bgm.name ?? bgmAsset.name,
              kind: 'bgm',
              dataUrl: bgmAsset.dataUrl,
              startTime: 0,
              duration: bgmAsset.duration,
              volume: audioSpec.bgm.volume ?? 0.5,
              muted: false,
              autoDuck: true,
              duckLevel: audioSpec.bgm.duckLevel ?? 0.24,
              provider: 'sfx_builtin',
            });
          }
          if (audioSpec?.sfx && audioSpec.sfx.length > 0) {
            audioSpec.sfx.forEach((sfxSpec, sIdx) => {
              const sfxAsset = generateProceduralSfx(sfxSpec.id);
              clips.push({
                id: makeId(`sfx${sIdx}`),
                name: sfxSpec.name ?? sfxAsset.name,
                kind: 'sfx',
                dataUrl: sfxAsset.dataUrl,
                startTime: sfxSpec.startTime,
                duration: sfxAsset.duration,
                volume: sfxSpec.volume ?? 0.85,
                muted: false,
                provider: 'sfx_builtin',
              });
            });
          }
          return clips;
        };

        const nowIso = new Date().toISOString();
        const scene1Serialized: SerializedProjectNode[] = builtNodes.map((meta) => {
          const isBanner = Boolean(meta.customBanner) || meta.assetKey === 'banner_2d';
          const isBundledGlb =
            meta.kind === 'imported' && meta.assetKey.startsWith('/models/') && !meta.hasCustomGeometry;
          const needsParts =
            !isBanner &&
            !isBundledGlb &&
            (meta.hasCustomGeometry ||
              meta.kind === 'custom_mesh' ||
              meta.kind === 'shape2d' ||
              meta.kind === 'imported');
          const obj = vp.getObject(meta.id);
          return {
            meta,
            serializedParts: needsParts && obj ? serializeObjectParts(obj) : undefined,
          };
        });

        const builtStoryboardScenes: StoryboardSceneRecord[] = bp.storyboardScenes.map(
          (sbSpec, sIdx) => {
            const sbId = makeId(`sb${sIdx}`);
            if (sIdx === 0 && !sbSpec.items) {
              return {
                id: sbId,
                title: sbSpec.title,
                duration: sbSpec.duration ?? bp.duration,
                narrationScript: sbSpec.narrationScript ?? '',
                visualPrompt: sbSpec.visualPrompt ?? '',
                cameraViewMode: sbSpec.cameraViewMode ?? (camNodeId ? 'director' : 'orbit'),
                environmentPreset: nextEnv,
                lightingConfig: {
                  ...LIGHTING_PRESETS[nextEnv],
                  ...(is2DProject ? { fogEnabled: false } : {}),
                },
                effectsConfig: { ...DEFAULT_EFFECTS_CONFIG },
                showGrid: (nextEnv === 'studio_dark' || nextEnv === 'studio_light') && !is2DProject,
                nodes: scene1Serialized,
                audioClips: immediateAudio,
                subtitles: builtSubtitles,
                subtitleConfig: {
                  ...DEFAULT_SUBTITLE_CONFIG,
                  enabled: builtSubtitles.length > 0,
                },
                updatedAt: nowIso,
              };
            }

            const sbEnv: EnvironmentPreset = sbSpec.environment ?? nextEnv;
            const sbDur = sbSpec.duration ?? 6;
            const sbItems = sbSpec.items ?? [];
            let sbHasCamera = false;
            const sbNodes: SerializedProjectNode[] = sbItems.map((it) => {
              if (it.kind === 'camera') sbHasCamera = true;
              const nodeMeta: SceneNodeMeta = {
                id: makeId('obj'),
                name: it.name,
                kind: it.kind,
                assetKey: it.assetKey,
                assetMaxDim: it.targetMaxDim,
                visible: it.visible ?? true,
                locked: it.locked ?? false,
                position: it.position,
                rotation: it.rotation ?? [0, 0, 0],
                scale: it.scale ?? [1, 1, 1],
                pivotOffset: it.pivotOffset ? ([...it.pivotOffset] as Vec3Tuple) : undefined,
                material: it.materialOverride
                  ? {
                      ...DEFAULT_MATERIAL_CONFIG,
                      ...it.materialOverride,
                      ...(it.materialOverride.uvAutoScale === undefined &&
                      (it.materialOverride.uvRepeatX !== undefined ||
                        it.materialOverride.uvRepeatY !== undefined ||
                        it.uvEdits)
                        ? { uvAutoScale: false }
                        : {}),
                    }
                  : it.uvEdits
                  ? { ...DEFAULT_MATERIAL_CONFIG, uvAutoScale: false }
                  : { ...DEFAULT_MATERIAL_CONFIG },
                cameraTarget: it.cameraTarget,
                cameraFov: it.cameraFov,
                characterAction: it.characterAction,
                characterSpeed: it.characterSpeed,
                lipSyncEnabled: it.lipSyncEnabled,
                customCallout: it.customCallout ? { ...it.customCallout } : undefined,
                customCounter: it.customCounter ? { ...it.customCounter } : undefined,
                keyframes: it.keyframes.map((k, kIdx) => ({
                  ...k,
                  id: makeId(`kf${kIdx}`),
                })),
              };
              return { meta: nodeMeta };
            });

            const sbSubtitles: SubtitleCue[] =
              sbSpec.subtitles && sbSpec.subtitles.length > 0
                ? sbSpec.subtitles.map((cue, cIdx) => ({
                    ...cue,
                    id: makeId(`sub${cIdx}`),
                  }))
                : [];

            return {
              id: sbId,
              title: sbSpec.title,
              duration: sbDur,
              narrationScript: sbSpec.narrationScript ?? '',
              visualPrompt: sbSpec.visualPrompt ?? '',
              cameraViewMode: sbSpec.cameraViewMode ?? (sbHasCamera ? 'director' : 'orbit'),
              environmentPreset: sbEnv,
              lightingConfig: { ...LIGHTING_PRESETS[sbEnv] },
              effectsConfig: { ...DEFAULT_EFFECTS_CONFIG },
              showGrid: sbEnv === 'studio_dark' || sbEnv === 'studio_light',
              nodes: sbNodes,
              audioClips: buildSceneAudio(sbSpec.audioPresets, sbDur),
              subtitles: sbSubtitles,
              subtitleConfig: {
                ...DEFAULT_SUBTITLE_CONFIG,
                enabled: sbSubtitles.length > 0,
              },
              updatedAt: nowIso,
            };
          }
        );

        setStoryboardScenes(builtStoryboardScenes);
        setActiveStoryboardSceneId(builtStoryboardScenes[0]?.id ?? null);
        setStoryboardPlayingAll(false);
      } else {
        setStoryboardScenes([]);
        setActiveStoryboardSceneId(null);
        setStoryboardPlayingAll(false);
      }
      if (bp.screenPreview) {
        setScreenPreview(bp.screenPreview);
      }
      if (bp.recommendedWorkspace === 'sculpting') {
        setCameraViewMode('orbit');
        setIsPlaying(false);
      } else {
        setCameraViewMode(camNodeId ? 'director' : 'orbit');
        setIsPlaying(true);
      }
      if (projectId === 'demo_lookat_permukaan_2m') {
        setTransformMode('rotate');
        vp.setCameraPreset('perspective');
        vp.setOrbitTarget([0, 0.65, 0], 6.2);
      }
      runProjectLoadProgress(loadSeq, bp.title, builtNodes.length, bp.duration, pendingGlbTasks);
      if (bp.storyboardScenes && bp.storyboardScenes.length >= 2) {
        showToast(
          `Demo "${bp.title}" siap (${bp.storyboardScenes.length} scene). Buka panel Storyboard untuk Putar Semua!`
        );
      } else {
        showToast(`Memuat proyek "${bp.title}"`);
      }
    },
    [webglCaps, showToast, runProjectLoadProgress]
  );

  const syncLightObjectProps = useCallback(
    (obj: THREE.Object3D, node: SceneNodeMeta) => {
      if (node.kind !== 'light') return;
      obj.traverse((c) => {
        if ((c as THREE.Light).isLight) {
          const l = c as THREE.Light;
          if (node.lightColor) l.color.set(node.lightColor);
          if (node.lightIntensity !== undefined) l.intensity = node.lightIntensity;
          if ('distance' in l && node.lightDistance !== undefined) {
            (l as THREE.PointLight | THREE.SpotLight).distance = node.lightDistance;
          }
          if ('angle' in l && node.lightAngle !== undefined) {
            (l as THREE.SpotLight).angle = THREE.MathUtils.degToRad(node.lightAngle);
          }
          if ('penumbra' in l && node.lightPenumbra !== undefined) {
            (l as THREE.SpotLight).penumbra = node.lightPenumbra;
          }
          if ('castShadow' in l && node.lightCastShadow !== undefined) {
            l.castShadow = !webglCaps.isSoftwareGl && node.lightCastShadow;
          }
        } else if ((c as THREE.Mesh).isMesh && node.lightColor) {
          const bm = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
          if (bm && bm.isMeshBasicMaterial) bm.color.set(node.lightColor);
        }
      });
    },
    [webglCaps.isSoftwareGl]
  );

  const enqueueBundledSfxClip = useCallback(
    (
      rawQuery: string,
      startTime = 0,
      volume = 0.85,
      onClipCreated?: (clip: AudioClip) => void
    ): boolean => {
      const q = String(rawQuery || '').trim().toLowerCase();
      if (!q) return false;
      const spec =
        DEFAULT_BUNDLED_SFX_CATALOG.find(
          (s) => s.id.toLowerCase() === q || s.fileName.toLowerCase() === q
        ) ??
        DEFAULT_BUNDLED_SFX_CATALOG.find(
          (s) =>
            s.id.toLowerCase().includes(q) ||
            s.label.toLowerCase().includes(q) ||
            s.description.toLowerCase().includes(q)
        );
      if (!spec) return false;
      const st = Math.max(0, Number(startTime) || 0);
      const vol = Math.max(0, Math.min(1.5, Number(volume) || 0.85));
      loadBundledSfxAsDataUrl(spec)
        .then(({ dataUrl, duration: clipDur }) => {
          const clip: AudioClip = {
            id: makeId('sfx'),
            name: spec.label,
            kind: 'sfx',
            dataUrl,
            startTime: st,
            duration: clipDur,
            volume: vol,
            muted: false,
            provider: 'sfx_bundled',
          };
          setAudioClips((prev) => [...prev, clip]);
          onClipCreated?.(clip);
        })
        .catch(() => {
          // ignore offline/broken single SFX fetch
        });
      return true;
    },
    []
  );

  const enqueueSfxSpec = useCallback(
    (
      rawId: string,
      startTime = 0,
      volume = 0.85,
      onSyncClip?: (clip: AudioClip) => void
    ): boolean => {
      const idStr = String(rawId || '').trim();
      if (!idStr) return false;
      const proceduralSet = new Set(['whoosh', 'pop', 'ding', 'tick', 'impact', 'swoosh']);
      if (proceduralSet.has(idStr)) {
        const sfx = generateProceduralSfx(
          idStr as 'whoosh' | 'pop' | 'ding' | 'tick' | 'impact' | 'swoosh'
        );
        const clip: AudioClip = {
          id: makeId('sfx'),
          name: sfx.name,
          kind: 'sfx',
          dataUrl: sfx.dataUrl,
          startTime: Math.max(0, Number(startTime) || 0),
          duration: sfx.duration,
          volume: Math.max(0, Math.min(1.5, Number(volume) || 0.85)),
          muted: false,
          provider: 'sfx_builtin',
        };
        setAudioClips((prev) => [...prev, clip]);
        onSyncClip?.(clip);
        return true;
      }
      return enqueueBundledSfxClip(idStr, startTime, volume, onSyncClip);
    },
    [enqueueBundledSfxClip]
  );

  const enqueueAiTtsVoiceovers = useCallback(
    async (specs: AiTtsVoiceoverSpec[] | undefined) => {
      if (!Array.isArray(specs) || specs.length === 0) return;
      const normalizeProvider = (raw?: string): TtsProviderId => {
        const key = String(raw || '').trim().toLowerCase();
        if (key === 'gemini_lite') return 'gemini_lite';
        if (key === 'gemini_pro' || key === 'gemini_flash') return 'gemini_pro';
        if (key === 'openai_paid' || key === 'openai') return 'openai_paid';
        if (key === 'elevenlabs_paid' || key === 'elevenlabs') return 'elevenlabs_paid';
        return 'edge_free';
      };
      const defaultVoiceFor = (prov: TtsProviderId): string => {
        if (prov === 'gemini_lite' || prov === 'gemini_pro') return 'Kore';
        if (prov === 'openai_paid') return 'nova';
        if (prov === 'elevenlabs_paid') return '21m00Tcm4TlvDq8ikWAM';
        return 'id-ID-ArdiNeural';
      };
      for (const spec of specs.slice(0, 6)) {
        const clean = typeof spec?.text === 'string' ? spec.text.trim() : '';
        if (!clean) continue;
        const provider = normalizeProvider(spec.provider);
        const voice = spec.voice?.trim() || defaultVoiceFor(provider);
        try {
          const res = await generateTtsAudio({
            provider,
            text: clean,
            voice,
          });
          const clip: AudioClip = {
            id: makeId('vo'),
            name: `VO: ${clean.slice(0, 22)}${clean.length > 22 ? '...' : ''}`,
            kind: 'voiceover',
            dataUrl: res.dataUrl,
            startTime: Math.max(0, Number(spec.startTime) || 0),
            duration: res.duration,
            volume: Math.max(0, Math.min(1.5, Number(spec.volume) || 1.0)),
            muted: false,
            provider,
            voiceName: res.voice,
            sourceText: clean,
          };
          setAudioClips((prev) => [...prev, clip]);
        } catch (err) {
          console.warn('[AI TTS Voiceover]', err);
        }
      }
    },
    []
  );

  const buildStudioScriptHost = useCallback(
    (opts: {
      vp: ViewportHandle;
      initialNodes: SceneNodeMeta[];
      selectedIds: string[];
      initialDuration?: number;
      cacheDeleted: (id: string) => void;
      onStateTrack?: {
        nodesUpdated?: (nextNodes: SceneNodeMeta[], nextSelected: string[]) => void;
        durationChanged?: (sec: number) => void;
        envChanged?: (env: EnvironmentPreset, lighting: SceneLightingConfig) => void;
        lightingChanged?: (lighting: SceneLightingConfig) => void;
        camModeChanged?: (mode: CameraViewMode) => void;
        previewChanged?: (preview: ScreenPreviewId) => void;
        effectsChanged?: (patch: Partial<SceneEffectsConfig>) => void;
        compositingChanged?: (patch: Partial<CompositingConfig>) => void;
        audioClipAdded?: (clip: AudioClip) => void;
        subtitleAdded?: (cue: SubtitleCue) => void;
        subtitlesCleared?: () => void;
        subtitleConfigChanged?: (patch: Partial<SubtitleConfig>) => void;
        gridChanged?: (enabled: boolean) => void;
        workspaceOrModeOverridden?: () => void;
      };
    }): ScriptHostContext => {
      const { vp, initialNodes, selectedIds: selIds, cacheDeleted, onStateTrack } = opts;
      let localModeOverridden = false;
      return {
        initialNodes,
        selectedIds: selIds,
        duration: opts.initialDuration ?? durationRef.current,
        cursor3D: [...cursor3DRef.current] as Vec3Tuple,
        isSoftwareGl: webglCaps.isSoftwareGl,
        maxAniso: webglCaps.maxAniso,
        clearViewport: () => vp.clearScene(),
        registerObject: (id, obj) => vp.registerObject(id, obj),
        removeObject: (id) => {
          cacheDeleted(id);
          vp.removeObject(id);
        },
        getObject: (id) => vp.getObject(id),
        setObjectParent: (cid, pid, preserve = true, socket) =>
          vp.setObjectParent(cid, pid, preserve, socket),
        shiftObjectPivotToWorld: (id, wp) => vp.shiftObjectPivotToWorld(id, wp),
        getObjectLocalBounds: (id) => vp.getObjectLocalBounds(id),
        syncLightProps: (obj, node) => syncLightObjectProps(obj, node),
        commitNodes: (nextNodes, nextSelected) => {
          onStateTrack?.nodesUpdated?.(nextNodes, nextSelected);
          const nextPrimary = nextSelected[0] ?? nextNodes[0]?.id ?? null;
          multiSelectSyncSkipRef.current = true;
          nodesRef.current = nextNodes;
          selectedIdsRef.current = nextSelected;
          selectedIdRef.current = nextPrimary;
          setNodes(nextNodes);
          setSelectedIds(nextSelected);
          setSelectedId(nextPrimary);
          lastSelectedIdRef.current = nextPrimary;
          if (!localModeOverridden) {
            setStudioMode('animate');
          }
          setSelectedFaceIndices([]);
          setSelectedVertexIds([]);
          setUvToolbarEpoch((e) => e + 1);
          setTexturePaintEpoch((e) => e + 1);
        },
        setDuration: (sec) => {
          onStateTrack?.durationChanged?.(sec);
          setDuration(sec);
        },
        setCurrentTime: (sec) => setCurrentTime(sec),
        setIsPlaying: (playing) => setIsPlaying(playing),
        setEnvironment: (preset) => {
          const safeEnv = normalizeEnvironmentPreset(preset);
          const nextLight = sanitizeLightingConfig(LIGHTING_PRESETS[safeEnv], safeEnv);
          onStateTrack?.envChanged?.(safeEnv, nextLight);
          setEnvironmentPreset(safeEnv);
          setLightingConfig(nextLight);
        },
        setLightingConfig: (patch) => {
          setLightingConfig((prev) => {
            const next = sanitizeLightingConfig({ ...prev, ...patch }, environmentPresetRef.current);
            onStateTrack?.lightingChanged?.(next);
            return next;
          });
        },
        setCompositingConfig: (patch) => {
          onStateTrack?.compositingChanged?.(patch);
          setCompositingConfig((prev) => ({ ...prev, ...patch }));
        },
        setGeometryNodesConfig: (cfg) => {
          setGeometryNodesConfig((prev) => ({
            ...prev,
            ...cfg,
          }));
        },
        setWorkspace: (ws) => {
          localModeOverridden = true;
          onStateTrack?.workspaceOrModeOverridden?.();
          switchWorkspaceRef.current(ws);
        },
        setStudioMode: (mode) => {
          localModeOverridden = true;
          onStateTrack?.workspaceOrModeOverridden?.();
          setStudioMode(mode);
        },
        setEditSubMode: (sub) => {
          setEditSubMode(sub);
          setSelectedFaceIndices([]);
          setSelectedVertexIds([]);
        },
        setTransformMode: (mode) => setTransformMode(mode),
        setCameraViewMode: (mode) => {
          onStateTrack?.camModeChanged?.(mode);
          setCameraViewMode(mode);
        },
        setCameraPreset: (preset) => {
          setCameraViewMode('orbit');
          vp.setCameraPreset(preset);
        },
        focusObject: (id) => vp.focusObject(id),
        setCursor3D: (pos) => setCursor3D(pos),
        setMirrorX: (enabled) => setMirrorX(enabled),
        setSnapGrid: (enabled) => setSnapGrid(enabled),
        setShowGrid: (enabled) => {
          onStateTrack?.gridChanged?.(enabled);
          setShowGrid(enabled);
        },
        setShowMotionPath: (enabled) => setShowMotionPath(enabled),
        setShowSafeZone: (enabled) => setShowSafeZone(enabled),
        setLoopPlayback: (enabled) => setLoopPlayback(enabled),
        setAutoKey: (enabled) => setAutoKey(enabled),
        setZenMode: (enabled) => {
          setLeftCollapsed(enabled);
          setRightCollapsed(enabled);
          setTimelineCollapsed(enabled);
        },
        setSculptBrushState: ({ brush, radius, strength }) => {
          if (brush) setSculptBrush(brush);
          if (typeof radius === 'number' && Number.isFinite(radius)) setSculptRadius(radius);
          if (typeof strength === 'number' && Number.isFinite(strength)) setSculptStrength(strength);
        },
        setPaintBrushState: (patch) =>
          setTexturePaintBrush((prev) => ({ ...prev, ...patch })),
        setScreenPreview: (preview) => {
          onStateTrack?.previewChanged?.(preview);
          setScreenPreview(preview);
        },
        setEffectsConfig: (patch) => {
          onStateTrack?.effectsChanged?.(patch);
          setEffectsConfig((prev) => ({ ...prev, ...patch }));
        },
        addAudioClip: (clip) => {
          onStateTrack?.audioClipAdded?.(clip);
          setAudioClips((prev) => [...prev, clip]);
        },
        addBundledSfx: (sfxId, startTime = 0, volume = 0.85) =>
          enqueueBundledSfxClip(sfxId, startTime, volume, onStateTrack?.audioClipAdded),
        setSubtitleConfig: (patch) => {
          onStateTrack?.subtitleConfigChanged?.(patch);
          setSubtitleConfig((prev) => ({ ...prev, ...patch }));
        },
        addSubtitle: (cue) => {
          onStateTrack?.subtitleAdded?.(cue);
          setSubtitles((prev) => [...prev, cue].sort((a, b) => a.startTime - b.startTime));
          setSubtitleConfig((prev) => ({ ...prev, enabled: true }));
        },
        clearSubtitles: () => {
          onStateTrack?.subtitlesCleared?.();
          setSubtitles([]);
        },
        loadGlbModel: (nodeId, url, opts) => {
          const maxDim =
            typeof opts?.maxDim === 'number' && Number.isFinite(opts.maxDim)
              ? Math.max(0.1, Math.min(50, opts.maxDim))
              : 2.2;
          trackGlbLoadPromise(
            importThreeAssetFromUrl(url, { targetMaxDim: maxDim })
              .then((res) => {
                const liveVp = viewportRef.current;
                if (!liveVp) return;
                const hostObj = liveVp.getObject(nodeId);
                if (!hostObj) return;
                hostObj.add(res.object);
                const existingMeta = nodesRef.current.find((n) => n.id === nodeId);
                if (res.clips.length > 0) {
                  liveVp.setObjectAnimations(nodeId, res.clips, {
                    clipName: opts?.clip,
                    speed: opts?.speed,
                    loop: opts?.loop,
                  });
                  const wanted = opts?.clip?.trim().toLowerCase();
                  const matchedClip =
                    (wanted
                      ? res.clips.find((c) => (c.name || '').trim().toLowerCase() === wanted) ??
                        res.clips.find((c) => (c.name || '').trim().toLowerCase().includes(wanted))
                      : undefined) ?? res.clips[0];
                  const clipNames = res.clips.map((c) => c.name || 'Animasi');
                  const activeClipName = matchedClip?.name || clipNames[0];
                  nodesRef.current = nodesRef.current.map((n) =>
                    n.id === nodeId
                      ? { ...n, animationClips: clipNames, activeClip: activeClipName }
                      : n
                  );
                  setNodes(nodesRef.current);
                }
                if (opts?.autoRigHumanoid || existingMeta?.autoRigHumanoid) {
                  const matchedLib = glbLibraryItemsRef.current.find((it) => it.url === url);
                  const nextAction =
                    opts?.characterAction ?? existingMeta?.characterAction ?? 'walk';
                  const nextSpeed =
                    opts?.characterSpeed ?? existingMeta?.characterSpeed ?? 1;
                  const rigRes = autoRigStaticHumanoid(hostObj, {
                    frontAxis: matchedLib?.frontAxis ?? '+z',
                    initialAction: nextAction,
                    initialSpeed: nextSpeed,
                    initialTime: currentTimeRef.current,
                  });
                  if (rigRes?.ok) {
                    nodesRef.current = nodesRef.current.map((n) =>
                      n.id === nodeId
                        ? {
                            ...n,
                            autoRigHumanoid: true,
                            characterAction: nextAction,
                            characterSpeed: nextSpeed,
                          }
                        : n
                    );
                    setNodes(nodesRef.current);
                  }
                }
                liveVp.requestRender();
              })
              .catch((err) => {
                console.warn('[Script GLB Load Error]', url, err);
              })
          );
        },
        capturePng: () => vp.takePngSnapshot(),
        openVideoExport: () => setExportOpen(true),
        requestRender: () => vp.requestRender(),
      };
    },
    [enqueueBundledSfxClip, syncLightObjectProps, webglCaps.isSoftwareGl, webglCaps.maxAniso]
  );

  const applyAiScenePlan = useCallback(
    (
      plan: AiScenePlan,
      scope: AiActionScope = 'auto',
      options?: {
        preserveAudio?: boolean;
        preserveSubtitles?: boolean;
        preserveProjectTitle?: boolean;
        seedAudioClips?: AudioClip[];
        seedSubtitles?: SubtitleCue[];
      }
    ): string => {
      const vp = viewportRef.current;
      if (!vp || plan.mode === 'chat_only') return '';

      const keepAudio = Boolean(options?.preserveAudio);
      const keepSubtitles = Boolean(options?.preserveSubtitles);
      const keepProjectMeta = Boolean(options?.preserveProjectTitle);
      const baseAudioForPreserve = options?.seedAudioClips ?? audioClipsRef.current;
      const baseSubsForPreserve = options?.seedSubtitles ?? subtitlesRef.current;

      const nextDuration =
        typeof plan.duration === 'number' && Number.isFinite(plan.duration)
          ? Math.max(2, Math.min(60, Math.round(plan.duration)))
          : duration;

      const isReplace =
        scope === 'new_project'
          ? true
          : scope === 'current_project'
          ? false
          : plan.mode === 'replace_scene';

      pushSceneHistory(isReplace ? 'AI Studio: Scene Baru' : 'AI Studio: Edit Scene', 0);

      // Safely auto-save the currently open custom/AI project before creating a brand-new project
      if (isReplace && activeSampleId === 'custom_project' && nodesRef.current.length > 0) {
        const prevSnapshot: KinetixProjectData = {
          format: 'kinetix3d-project',
          version: 1,
          id: currentProjectId,
          title: currentProjectTitle.trim() || 'Project Kinetix 3D',
          updatedAt: new Date().toISOString(),
          duration,
          cameraViewMode,
          environmentPreset,
          lightingConfig,
          effectsConfig,
          compositingConfig: compositingConfigRef.current,
          showGrid,
          screenPreview,
          audioClips,
          subtitles,
          subtitleConfig,
          nodes: nodesRef.current.map((meta) => {
            const isBanner = Boolean(meta.customBanner) || meta.assetKey === 'banner_2d';
            const isBundledGlb =
              meta.kind === 'imported' && meta.assetKey.startsWith('/models/') && !meta.hasCustomGeometry;
            const needsParts =
              !isBanner &&
              !isBundledGlb &&
              (meta.hasCustomGeometry ||
                meta.kind === 'custom_mesh' ||
                meta.kind === 'shape2d' ||
                meta.kind === 'imported');
            const obj = vp.getObject(meta.id);
            return {
              meta,
              serializedParts: needsParts && obj ? serializeObjectParts(obj) : undefined,
            };
          }),
        };
        if (saveProjectToBrowserStorage(prevSnapshot).ok) {
          setSavedProjects(loadSavedProjectsList());
        }
      }

      const cacheDeletedObject = (id: string) => {
        const obj = vp.getObject(id);
        if (!obj) return;
        const cache = deletedObjectCacheRef.current;
        cache.set(id, obj);
        if (cache.size > 60) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey) cache.delete(oldestKey);
        }
      };

      // Shared helper to apply workspace, UI toggles, compositing, audio/BGM/subtitles, and studio actions
      const applySharedPlanControls = (opts: {
        activeNodes: SceneNodeMeta[];
        selectedNodeId: string | null;
        effectsTarget: SceneEffectsConfig;
        compositingTarget: CompositingConfig;
        subtitlesTarget: SubtitleCue[];
        subConfigTarget: SubtitleConfig;
        audioClipsTarget: AudioClip[];
      }): {
        effects: SceneEffectsConfig;
        compositing: CompositingConfig;
        subtitles: SubtitleCue[];
        subConfig: SubtitleConfig;
        audioClips: AudioClip[];
        showGridResolved: boolean;
      } => {
        let nextEffects = { ...opts.effectsTarget };
        if (plan.effects && typeof plan.effects === 'object') {
          nextEffects = { ...nextEffects, ...plan.effects };
          setEffectsConfig(nextEffects);
        }

        let nextCompositing = { ...opts.compositingTarget };
        if (plan.compositing && typeof plan.compositing === 'object') {
          const { preset, ...restComp } = plan.compositing;
          const presetPatch = preset ? COMPOSITING_LOOK_MAP[preset] ?? {} : {};
          nextCompositing = { ...nextCompositing, ...presetPatch, ...restComp };
          setCompositingConfig(nextCompositing);
        }

        let resolvedShowGrid = showGrid;
        if (typeof plan.showGrid === 'boolean') {
          resolvedShowGrid = plan.showGrid;
          setShowGrid(plan.showGrid);
        }
        if (typeof plan.showMotionPath === 'boolean') setShowMotionPath(plan.showMotionPath);
        if (typeof plan.showSafeZone === 'boolean') setShowSafeZone(plan.showSafeZone);
        if (Array.isArray(plan.cursor3D)) {
          setCursor3D(sanitizeVec3(plan.cursor3D, cursor3DRef.current));
        }
        if (typeof plan.mirrorX === 'boolean') setMirrorX(plan.mirrorX);
        if (typeof plan.snapGrid === 'boolean') setSnapGrid(plan.snapGrid);
        if (typeof plan.loopPlayback === 'boolean') setLoopPlayback(plan.loopPlayback);
        if (typeof plan.autoKey === 'boolean') setAutoKey(plan.autoKey);
        if (typeof plan.zenMode === 'boolean') {
          setLeftCollapsed(plan.zenMode);
          setRightCollapsed(plan.zenMode);
          setTimelineCollapsed(plan.zenMode);
        }

        if (plan.workspace) {
          switchWorkspaceRef.current(plan.workspace);
        }
        if (plan.studioMode) {
          setStudioMode(plan.studioMode);
        }
        if (plan.editSubMode) {
          setEditSubMode(plan.editSubMode);
          setSelectedFaceIndices([]);
          setSelectedVertexIds([]);
        }
        if (plan.transformMode) {
          setTransformMode(plan.transformMode);
        }
        if (plan.cameraPreset) {
          setCameraViewMode('orbit');
          vp.setCameraPreset(plan.cameraPreset);
        }

        let nextSubConfig = { ...opts.subConfigTarget };
        if (plan.subtitleConfig && typeof plan.subtitleConfig === 'object') {
          nextSubConfig = { ...nextSubConfig, ...plan.subtitleConfig };
          setSubtitleConfig(nextSubConfig);
        }

        let nextSubtitles = [...opts.subtitlesTarget];
        if (!keepSubtitles && Array.isArray(plan.subtitles) && plan.subtitles.length > 0) {
          const addedCues: SubtitleCue[] = plan.subtitles
            .filter((s) => s && typeof s.text === 'string' && s.text.trim())
            .map((s) => {
              const st = Math.max(0, Number(s.startTime) || 0);
              const en = Math.max(st + 0.25, Number(s.endTime) || st + 1.8);
              return {
                id: makeId('sub'),
                startTime: st,
                endTime: en,
                text: s.text.trim(),
              };
            });
          if (addedCues.length > 0) {
            nextSubtitles = (isReplace ? addedCues : [...nextSubtitles, ...addedCues]).sort(
              (a, b) => a.startTime - b.startTime
            );
            nextSubConfig = { ...nextSubConfig, enabled: true };
            subtitlesRef.current = nextSubtitles;
            setSubtitles(nextSubtitles);
            setSubtitleConfig(nextSubConfig);
          }
        }

        const nextAudioClips = [...opts.audioClipsTarget];
        if (Array.isArray(plan.sfx) && plan.sfx.length > 0) {
          for (const sfxSpec of plan.sfx.slice(0, 12)) {
            if (!sfxSpec?.id) continue;
            enqueueSfxSpec(sfxSpec.id, sfxSpec.startTime ?? 0, sfxSpec.volume ?? 0.85, (clip) => {
              nextAudioClips.push(clip);
            });
          }
        }

        if (Array.isArray(plan.bgm) && plan.bgm.length > 0) {
          for (const bgmSpec of plan.bgm.slice(0, 2)) {
            const bgmStyle = bgmSpec.style === 'tech_pulse' ? 'tech_pulse' : 'uplifting_ambient';
            const bgmDur = Math.max(2, Math.min(45, Number(bgmSpec.duration) || nextDuration));
            const bgm = generateProceduralBgm(bgmStyle, bgmDur);
            const clip: AudioClip = {
              id: makeId('bgm'),
              name: bgm.name,
              kind: 'bgm',
              dataUrl: bgm.dataUrl,
              startTime: Math.max(0, Number(bgmSpec.startTime) || 0),
              duration: bgm.duration,
              volume: Math.max(0, Math.min(1.5, Number(bgmSpec.volume) || 0.45)),
              muted: false,
              provider: 'bgm_builtin',
              autoDuck: bgmSpec.autoDuck ?? true,
              duckLevel: bgmSpec.duckLevel ?? 0.22,
            };
            nextAudioClips.push(clip);
            setAudioClips((prev) => [...prev, clip]);
          }
        }

        if (Array.isArray(plan.actions) && plan.actions.length > 0) {
          const targetId = opts.selectedNodeId ?? opts.activeNodes[0]?.id ?? null;
          for (const act of plan.actions as AiStudioActionId[]) {
            if (act === 'undo_scene') {
              window.setTimeout(() => sceneUndoRef.current(), 40);
            } else if (act === 'redo_scene') {
              window.setTimeout(() => sceneRedoRef.current(), 40);
            } else if (act === 'undo_geo' && targetId) {
              vp.undoGeo(targetId);
            } else if (act === 'capture_png') {
              window.setTimeout(() => viewportRef.current?.takePngSnapshot(), 90);
            } else if (act === 'open_video_export') {
              setExportOpen(true);
            }
          }
        }

        return {
          effects: nextEffects,
          compositing: nextCompositing,
          subtitles: nextSubtitles,
          subConfig: nextSubConfig,
          audioClips: nextAudioClips,
          showGridResolved: resolvedShowGrid,
        };
      };

      // Pre-apply declarative deleteObjects on modify_scene so both Path A (scriptCode) and Path B (JSON) honor deletions
      const currentSceneNodes = nodesRef.current;
      const currentSelectedId = selectedIdRef.current;
      const currentSelectedIds = selectedIdsRef.current;
      let preDeletedIds: string[] = [];
      let baseNodesAfterDelete: SceneNodeMeta[] = isReplace ? [] : [...currentSceneNodes];
      let baseSelectedAfterDelete: string[] = isReplace ? [] : [...currentSelectedIds];
      if (!isReplace && Array.isArray(plan.deleteObjects) && plan.deleteObjects.length > 0) {
        preDeletedIds = resolveAiDeleteIds(
          plan.deleteObjects,
          currentSceneNodes,
          currentSelectedId,
          currentSelectedIds
        );
        if (preDeletedIds.length > 0) {
          const delSet = new Set(preDeletedIds);
          preDeletedIds.forEach((id) => {
            cacheDeletedObject(id);
            vp.removeObject(id);
          });
          baseNodesAfterDelete = currentSceneNodes
            .filter((n) => !delSet.has(n.id))
            .map((n) =>
              n.lookAtTargetId && delSet.has(n.lookAtTargetId)
                ? {
                    ...n,
                    lookAtTargetId: undefined,
                    lookAtSurfaceMode: undefined,
                    lookAtTargetLocalPoint: undefined,
                    lookAtTargetMeshPath: undefined,
                    lookAtOrbitEnabled: undefined,
                    lookAtOrbitLocalOffset: undefined,
                  }
                : n
            );
          baseSelectedAfterDelete = currentSelectedIds.filter((id) => !delSet.has(id));
        }
      }

      // Path A: Articulated 3D Script execution (kx.* + bpy.* + THREE.*)
      const rawScript = typeof plan.scriptCode === 'string' ? plan.scriptCode.trim() : '';
      if (rawScript.length > 0) {
        let codeToRun = rawScript;
        if (isReplace) {
          nodesRef.current.forEach((n) => cacheObjectForUndo(n.id));
          vp.clearScene();
          if (!keepAudio) {
            audioClipsRef.current = [];
            setAudioClips([]);
          }
          if (!keepSubtitles) {
            subtitlesRef.current = [];
            setSubtitles([]);
          }
        } else {
          // Never wipe existing objects when modifying/adding to current project
          codeToRun = codeToRun.replace(/\b(?:kx|kinetix)\.clear\s*\(\s*\)\s*;?/g, '');
        }
        if (keepSubtitles) {
          codeToRun = codeToRun.replace(/\b(?:kx|kinetix)\.clearSubtitles\s*\(\s*\)\s*;?/g, '');
        }

        let scriptNodes: SceneNodeMeta[] = isReplace ? [] : [...baseNodesAfterDelete];
        let scriptSelected: string[] = isReplace ? [] : [...baseSelectedAfterDelete];
        let scriptDur = nextDuration;
        let scriptEnv: EnvironmentPreset = sanitizeEnvironment(plan.environment) ?? environmentPreset;
        let scriptLighting: SceneLightingConfig = sanitizeEnvironment(plan.environment)
          ? sanitizeLightingConfig(plan.lighting, scriptEnv)
          : plan.lighting && typeof plan.lighting === 'object'
          ? sanitizeLightingConfig({ ...lightingConfig, ...plan.lighting }, scriptEnv)
          : lightingConfig;
        let scriptCamMode: CameraViewMode = cameraViewMode;
        let scriptPreview: ScreenPreviewId = sanitizeScreenPreview(plan.screenPreview) ?? screenPreview;
        let scriptEffects: SceneEffectsConfig = effectsConfig;
        let scriptCompositing: CompositingConfig = compositingConfigRef.current;
        let scriptAudioClips: AudioClip[] =
          isReplace && !keepAudio ? [] : [...baseAudioForPreserve];
        let scriptSubtitles: SubtitleCue[] =
          isReplace && !keepSubtitles ? [] : [...baseSubsForPreserve];
        let scriptSubConfig = subtitleConfig;
        let scriptShowGrid = showGrid;

        if (nextDuration !== duration) setDuration(nextDuration);
        if (sanitizeEnvironment(plan.environment) || (plan.lighting && typeof plan.lighting === 'object')) {
          setEnvironmentPreset(scriptEnv);
          setLightingConfig(scriptLighting);
        }

        const scriptHost = buildStudioScriptHost({
          vp,
          initialNodes: isReplace ? [] : baseNodesAfterDelete,
          selectedIds: isReplace ? [] : baseSelectedAfterDelete,
          initialDuration: nextDuration,
          cacheDeleted: cacheDeletedObject,
          onStateTrack: {
            nodesUpdated: (nextN, nextS) => {
              scriptNodes = nextN;
              scriptSelected = nextS;
            },
            durationChanged: (sec) => {
              scriptDur = sec;
            },
            envChanged: (env, lgt) => {
              scriptEnv = env;
              scriptLighting = lgt;
            },
            lightingChanged: (lgt) => {
              scriptLighting = lgt;
            },
            camModeChanged: (m) => {
              scriptCamMode = m;
            },
            previewChanged: (p) => {
              scriptPreview = p;
            },
            effectsChanged: (patch) => {
              scriptEffects = { ...scriptEffects, ...patch };
            },
            compositingChanged: (patch) => {
              scriptCompositing = { ...scriptCompositing, ...patch };
            },
            audioClipAdded: (clip) => {
              scriptAudioClips.push(clip);
            },
            subtitleAdded: (cue) => {
              scriptSubtitles = [...scriptSubtitles, cue].sort((a, b) => a.startTime - b.startTime);
              scriptSubConfig = { ...scriptSubConfig, enabled: true };
            },
            subtitlesCleared: () => {
              scriptSubtitles = [];
            },
            subtitleConfigChanged: (patch) => {
              scriptSubConfig = { ...scriptSubConfig, ...patch };
            },
            gridChanged: (g) => {
              scriptShowGrid = g;
            },
          },
        });

        const scriptRes = executeStudioScript(codeToRun, scriptHost);

        if (scriptRes.ok) {
          // Optional declarative geometryNodes passed alongside scriptCode
          if (plan.geometryNodes && typeof plan.geometryNodes === 'object') {
            const resolvedGn = resolveGeometryNodesConfig(plan.geometryNodes);
            setGeometryNodesConfig((prev) => ({ ...prev, ...resolvedGn }));
            const evalGn = evaluateGeometryNodesGraph(resolvedGn);
            const targetName = plan.geometryNodes.applyToTargetName?.trim().toLowerCase();
            const targetNode = targetName
              ? scriptNodes.find((n) => n.name.toLowerCase().includes(targetName))
              : plan.geometryNodes.spawnNew === false
              ? scriptNodes.find((n) => n.id === (scriptSelected[0] ?? ''))
              : undefined;
            if (targetNode) {
              const tObj = vp.getObject(targetNode.id);
              const tMesh = findEditableMesh(tObj ?? null);
              if (tMesh) {
                ensureUvAttribute(evalGn.geometry);
                tMesh.geometry.dispose();
                tMesh.geometry = evalGn.geometry;
                if (tObj) {
                  const nextMat = evalGn.hasVertexColor && targetNode.material.color === '#14b8a6'
                    ? { ...targetNode.material, color: '#ffffff' }
                    : targetNode.material;
                  applyMaterialConfigToObject(tObj, nextMat, webglCaps.isSoftwareGl, webglCaps.maxAniso, true);
                  scriptNodes = scriptNodes.map((n) =>
                    n.id === targetNode.id
                      ? { ...n, hasCustomGeometry: true, geometryNodesConfig: { ...resolvedGn }, material: nextMat }
                      : n
                  );
                } else {
                  scriptNodes = scriptNodes.map((n) =>
                    n.id === targetNode.id
                      ? { ...n, hasCustomGeometry: true, geometryNodesConfig: { ...resolvedGn } }
                      : n
                  );
                }
                nodesRef.current = scriptNodes;
                setNodes(scriptNodes);
              }
            } else {
              ensureUvAttribute(evalGn.geometry);
              const gnMatCfg: StudioMaterialConfig = {
                ...DEFAULT_MATERIAL_CONFIG,
                color: evalGn.hasVertexColor ? '#ffffff' : '#14b8a6',
                roughness: evalGn.hasVertexColor ? 0.55 : 0.28,
                metalness: evalGn.hasVertexColor ? 0.08 : 0.25,
              };
              const gnMesh = new THREE.Mesh(
                evalGn.geometry,
                new THREE.MeshPhysicalMaterial({
                  color: gnMatCfg.color,
                  roughness: gnMatCfg.roughness,
                  metalness: gnMatCfg.metalness,
                  vertexColors: evalGn.hasVertexColor,
                })
              );
              gnMesh.castShadow = true;
              gnMesh.receiveShadow = true;
              const gnId = makeId('geonode');
              const pos = [...cursor3DRef.current] as Vec3Tuple;
              gnMesh.position.set(pos[0], pos[1], pos[2]);
              vp.registerObject(gnId, gnMesh);
              const gnNode: SceneNodeMeta = {
                id: gnId,
                name: plan.geometryNodes.name?.trim() || `GeoNodes_${resolvedGn.baseShape}`,
                kind: 'custom_mesh',
                assetKey: 'geometry_nodes',
                visible: true,
                locked: false,
                position: pos,
                rotation: [0, 0, 0],
                scale: [1, 1, 1],
                material: gnMatCfg,
                keyframes: [],
                hasCustomGeometry: true,
                geometryNodesConfig: { ...resolvedGn },
              };
              scriptNodes = [...scriptNodes, gnNode];
              nodesRef.current = scriptNodes;
              setNodes(scriptNodes);
            }
          }

          // Auto-separate overlapping newly created root objects using Box3 bounds (unless script already resolved)
          const baseRootIdSet = new Set(baseNodesAfterDelete.map((n) => n.id));
          const movableScriptRootIds = isReplace
            ? undefined
            : new Set(
                scriptNodes
                  .filter((n) => !n.parentId && !n.locked && !baseRootIdSet.has(n.id))
                  .map((n) => n.id)
              );
          const scriptProtectedIds = new Set(scriptRes.protectedNodeIds ?? []);
          let scriptOverlapFixed = 0;
          if (
            (!scriptRes.calledResolveOverlaps || Boolean(plan.geometryNodes)) &&
            (isReplace || (movableScriptRootIds && movableScriptRootIds.size > 0))
          ) {
            vp.getAllSceneGroup()?.updateMatrixWorld(true);
            const overlapRes = resolveSceneOverlaps(scriptNodes, (id) => vp.getObject(id), {
              minGap: 0.35,
              movableNodeIds: movableScriptRootIds,
              protectedNodeIds: scriptProtectedIds,
            });
            scriptOverlapFixed = overlapRes.movedCount;
            if (scriptOverlapFixed > 0) {
              nodesRef.current = scriptNodes;
              setNodes(scriptNodes);
            }
          }

          const explicitPreview = sanitizeScreenPreview(plan.screenPreview);
          if (explicitPreview) {
            scriptPreview = explicitPreview;
            setScreenPreview(explicitPreview);
          }
          const hasCam = scriptNodes.some((n) => n.kind === 'camera');
          if (plan.cameraViewMode === 'director' && hasCam) {
            scriptCamMode = 'director';
            setCameraViewMode('director');
          } else if (plan.cameraViewMode === 'orbit') {
            scriptCamMode = 'orbit';
            setCameraViewMode('orbit');
          }
          if (typeof plan.autoPlay === 'boolean') {
            setIsPlaying(plan.autoPlay);
          } else if (isReplace && !plan.workspace && !plan.studioMode) {
            setIsPlaying(true);
          }

          const sharedApplied = applySharedPlanControls({
            activeNodes: scriptNodes,
            selectedNodeId: scriptSelected[0] ?? scriptNodes[0]?.id ?? null,
            effectsTarget: scriptEffects,
            compositingTarget: scriptCompositing,
            subtitlesTarget: scriptSubtitles,
            subConfigTarget: scriptSubConfig,
            audioClipsTarget: scriptAudioClips,
          });
          scriptEffects = sharedApplied.effects;
          scriptCompositing = sharedApplied.compositing;
          scriptSubtitles = sharedApplied.subtitles;
          scriptSubConfig = sharedApplied.subConfig;
          scriptAudioClips = sharedApplied.audioClips;
          if (typeof plan.showGrid === 'boolean') {
            scriptShowGrid = sharedApplied.showGridResolved;
          }

          const isForkingSample = !isReplace && activeSampleId !== 'custom_project';
          const resolvedProjectId = keepProjectMeta
            ? currentProjectId
            : isReplace || isForkingSample
            ? makeId('proj')
            : currentProjectId;
          const resolvedTitle = keepProjectMeta
            ? currentProjectTitle
            : isReplace
            ? plan.projectTitle?.trim() || 'Scene AI Studio'
            : plan.projectTitle?.trim() ||
              (isForkingSample ? `${currentProjectTitle} (AI)` : currentProjectTitle);

          setActiveSampleId('custom_project');
          if (!keepProjectMeta) {
            setCurrentProjectId(resolvedProjectId);
            setCurrentProjectTitle(resolvedTitle);
          }
          vp.requestRender();

          let autoSaved = false;
          if (scriptNodes.length > 0) {
            const snapshot: KinetixProjectData = {
              format: 'kinetix3d-project',
              version: 1,
              id: resolvedProjectId,
              title: resolvedTitle,
              updatedAt: new Date().toISOString(),
              duration: scriptDur,
              cameraViewMode: scriptCamMode,
              environmentPreset: scriptEnv,
              lightingConfig: scriptLighting,
              effectsConfig: scriptEffects,
              compositingConfig: scriptCompositing,
              showGrid: scriptShowGrid,
              screenPreview: scriptPreview,
              audioClips: scriptAudioClips,
              subtitles: scriptSubtitles,
              subtitleConfig: scriptSubConfig,
              nodes: scriptNodes.map((meta) => {
                const isBanner = Boolean(meta.customBanner) || meta.assetKey === 'banner_2d';
                const isBundledGlb =
                  meta.kind === 'imported' && meta.assetKey.startsWith('/models/') && !meta.hasCustomGeometry;
                const needsParts =
                  !isBanner &&
                  !isBundledGlb &&
                  (meta.hasCustomGeometry ||
                    meta.kind === 'custom_mesh' ||
                    meta.kind === 'shape2d' ||
                    meta.kind === 'imported');
                const obj = vp.getObject(meta.id);
                return {
                  meta,
                  serializedParts: needsParts && obj ? serializeObjectParts(obj) : undefined,
                };
              }),
            };
            if (saveProjectToBrowserStorage(snapshot).ok) {
              autoSaved = true;
              setSavedProjects(loadSavedProjectsList());
            }
          }

          const totalRemovedInScript = preDeletedIds.length + scriptRes.removedCount;
          const parts: string[] = [];
          parts.push(isReplace ? 'Scene baru (Rigging 3D)' : 'Rigging 3D');
          if (totalRemovedInScript > 0) parts.push(`-${totalRemovedInScript} dihapus`);
          parts.push(`${scriptNodes.length} objek terkonfirmasi`);
          if (scriptRes.topologySummary && scriptRes.topologySummary.totalTriangles > 0) {
            parts.push(`${scriptRes.topologySummary.totalTriangles.toLocaleString()} Δ`);
            if (scriptRes.topologySummary.repairedCount > 0) {
              parts.push(`${scriptRes.topologySummary.repairedCount} winding diperbaiki`);
            }
          }
          if (scriptOverlapFixed > 0) parts.push(`${scriptOverlapFixed} tumpang-tindih dirapikan`);
          if (autoSaved) parts.push('tersimpan otomatis');
          return parts.join(' · ');
        }

        // If script failed and there's no JSON spawn fallback, surface clear error
        if (!Array.isArray(plan.spawnObjects) || plan.spawnObjects.length === 0) {
          throw new Error(`Script AI gagal dijalankan: ${scriptRes.errorMessage ?? 'kesalahan sintaks'}`);
        }
        console.warn('[AI Director] scriptCode gagal, beralih ke spawnObjects:', scriptRes.errorMessage);
      }

      // Path B: Declarative JSON plan (spawnObjects / updateObjects / deleteObjects + full studio controls)
      if (nextDuration !== duration) setDuration(nextDuration);

      let workingNodes: SceneNodeMeta[] = isReplace ? [] : [...baseNodesAfterDelete];
      if (isReplace) {
        nodesRef.current.forEach((n) => cacheObjectForUndo(n.id));
        vp.clearScene();
        if (!keepAudio) {
          audioClipsRef.current = [];
          setAudioClips([]);
        }
        if (!keepSubtitles) {
          subtitlesRef.current = [];
          setSubtitles([]);
        }
      }

      const deletedCount = preDeletedIds.length;
      let updatedCount = 0;
      let spawnedCount = 0;
      let totalKeyframes = 0;
      let camNodeId: string | null = null;
      let lastSpawnedId: string | null = null;
      const touchedNodeIds = new Set<string>();

      const findNodeBestMatch = (
        list: SceneNodeMeta[],
        targetId?: string,
        targetName?: string
      ): SceneNodeMeta | undefined => {
        if (targetId) {
          const byId = list.find((n) => n.id === targetId);
          if (byId) return byId;
        }
        const q = targetName?.trim().toLowerCase();
        if (!q) return undefined;
        const exact = list.find((n) => n.name.trim().toLowerCase() === q);
        if (exact) return exact;
        const partials = list
          .filter((n) => n.name.toLowerCase().includes(q))
          .sort((a, b) => a.name.length - b.name.length);
        return partials[0];
      };

      const resolveUpdateRuleTargets = (
        u: AiUpdateObjectSpec,
        list: SceneNodeMeta[]
      ): SceneNodeMeta[] => {
        if (u.targetId) {
          const hit = list.find((n) => n.id === u.targetId);
          return hit ? [hit] : [];
        }
        if (u.targetSelected) {
          const selSet = new Set(
            baseSelectedAfterDelete.length > 0
              ? baseSelectedAfterDelete
              : selectedId
              ? [selectedId]
              : []
          );
          return list.filter((n) => selSet.has(n.id));
        }
        const q = u.targetName?.trim().toLowerCase();
        if (!q) return [];
        const exactMatches = list.filter((n) => n.name.trim().toLowerCase() === q);
        if (exactMatches.length > 0) {
          return u.matchAll ? exactMatches : [exactMatches[0]];
        }
        const partialMatches = list
          .filter((n) => n.name.toLowerCase().includes(q))
          .sort((a, b) => a.name.length - b.name.length);
        if (partialMatches.length === 0) return [];
        return u.matchAll ? partialMatches : [partialMatches[0]];
      };

      const shiftKeyframesDelta = (
        kfs: Keyframe[],
        oldPos: Vec3Tuple,
        newPos: Vec3Tuple
      ): Keyframe[] => {
        if (kfs.length === 0) return kfs;
        const dx = newPos[0] - oldPos[0];
        const dy = newPos[1] - oldPos[1];
        const dz = newPos[2] - oldPos[2];
        if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4 && Math.abs(dz) < 1e-4) {
          return kfs;
        }
        return kfs.map((k) => ({
          ...k,
          position: k.position
            ? ([
                Number((k.position[0] + dx).toFixed(3)),
                Number((k.position[1] + dy).toFixed(3)),
                Number((k.position[2] + dz).toFixed(3)),
              ] as Vec3Tuple)
            : undefined,
        }));
      };

      interface PendingParentOp {
        childId: string;
        parentName: string;
        parentSocket?: ObjectSocketId;
        preserveWorld: boolean;
        hasDirectLocalPos?: boolean;
        isUpdate: boolean;
        hasExplicitKfs: boolean;
      }
      interface PendingLookAtOp {
        nodeId: string;
        targetName: string;
        hadExplicitCamTarget: boolean;
      }
      interface PendingSpatialOp {
        nodeId: string;
        isUpdate: boolean;
        oldPosBeforeAll: Vec3Tuple;
        worldPosition?: Vec3Tuple;
        relativePlacement?: AiRelativePlacementSpec;
        snapToFloor?: boolean;
        floorY?: number;
        motionPreset?: MotionPresetId;
        hadExplicitKfs: boolean;
      }

      const pendingParents: PendingParentOp[] = [];
      const pendingLookAts: PendingLookAtOp[] = [];
      const pendingSpatialOps: PendingSpatialOp[] = [];

      const pendingChildPivotShifts: Array<{ parentId: string; childShift: Vec3Tuple }> = [];

      // 2. Update existing objects (modify_scene)
      if (!isReplace && Array.isArray(plan.updateObjects) && plan.updateObjects.length > 0) {
        const updateTrack = new Map<string, AiUpdateObjectSpec>();
        for (const u of plan.updateObjects) {
          const targets = resolveUpdateRuleTargets(u, workingNodes);
          for (const t of targets) {
            updateTrack.set(t.id, u);
            touchedNodeIds.add(t.id);
          }
        }

        workingNodes = workingNodes.map((n) => {
          const match = updateTrack.get(n.id);
          if (!match) return n;

          const obj = vp.getObject(n.id);
          const oldPos: Vec3Tuple = [...n.position];
          const matPresetPatch = match.materialPreset
            ? MATERIAL_PRESET_MAP[match.materialPreset] ?? {}
            : {};
          const nextMatPatch = sanitizeMaterialPatch(match.material);
          const combinedMatPatch = { ...matPresetPatch, ...nextMatPatch };
          const hasMatChange = Object.keys(combinedMatPatch).length > 0;
          const nextMat = hasMatChange ? { ...n.material, ...combinedMatPatch } : n.material;

          const hasExplicitKfs = Array.isArray(match.keyframes) && match.keyframes.length > 0;
          let nextKfs = n.keyframes;
          if (hasExplicitKfs) {
            nextKfs = sanitizeKeyframes(match.keyframes, nextDuration, makeId);
            totalKeyframes += nextKfs.length;
          }

          let nextPivotOffset = n.pivotOffset;
          let pivotCompensatedPos: Vec3Tuple | null = null;
          if ((Array.isArray(match.pivotOffset) || match.pivotAnchor) && obj) {
            // Reset to rest pose first so pivot math never uses stale animated transforms
            obj.position.set(n.position[0], n.position[1], n.position[2]);
            obj.rotation.set(n.rotation[0], n.rotation[1], n.rotation[2]);
            obj.scale.set(n.scale[0], n.scale[1], n.scale[2]);
            obj.updateWorldMatrix(true, true);

            let localTarget: Vec3Tuple | null = null;
            if (Array.isArray(match.pivotOffset)) {
              localTarget = sanitizeVec3(match.pivotOffset, [0, 0, 0]);
            } else if (match.pivotAnchor) {
              localTarget = computePivotAnchorLocalDelta(obj, match.pivotAnchor as PivotAnchorMode);
            }
            if (localTarget) {
              const worldTarget = obj.localToWorld(
                new THREE.Vector3(localTarget[0], localTarget[1], localTarget[2])
              );
              const shiftRes = vp.shiftObjectPivotToWorld(n.id, [
                worldTarget.x,
                worldTarget.y,
                worldTarget.z,
              ]);
              if (shiftRes) {
                pivotCompensatedPos = shiftRes.position;
                const prevPv = n.pivotOffset ?? [0, 0, 0];
                nextPivotOffset = [
                  Number((prevPv[0] + shiftRes.pivotDelta[0]).toFixed(4)),
                  Number((prevPv[1] + shiftRes.pivotDelta[1]).toFixed(4)),
                  Number((prevPv[2] + shiftRes.pivotDelta[2]).toFixed(4)),
                ];
                if (
                  Math.abs(shiftRes.pivotDelta[0]) > 1e-5 ||
                  Math.abs(shiftRes.pivotDelta[1]) > 1e-5 ||
                  Math.abs(shiftRes.pivotDelta[2]) > 1e-5
                ) {
                  pendingChildPivotShifts.push({
                    parentId: n.id,
                    childShift: shiftRes.pivotDelta,
                  });
                }
              }
            }
          }

          const hasDirectLocalPos = Boolean(match.localPosition || match.position);
          const nextPos: Vec3Tuple = match.localPosition
            ? sanitizeVec3(match.localPosition, pivotCompensatedPos ?? n.position)
            : match.position
            ? sanitizeVec3(match.position, pivotCompensatedPos ?? n.position)
            : pivotCompensatedPos ?? n.position;
          const nextRot: Vec3Tuple = match.rotation ? sanitizeVec3(match.rotation, n.rotation) : n.rotation;
          const nextScale: Vec3Tuple = match.scale ? sanitizeVec3(match.scale, n.scale) : n.scale;

          if (
            !hasExplicitKfs &&
            !match.motionPreset &&
            (hasDirectLocalPos || pivotCompensatedPos !== null) &&
            nextKfs.length > 0
          ) {
            nextKfs = shiftKeyframesDelta(nextKfs, oldPos, nextPos);
          }

          let nextJointLimits: JointRotationLimits | undefined = n.jointLimits;
          if (match.jointLimits && typeof match.jointLimits === 'object') {
            const jMin = sanitizeVec3(match.jointLimits.min, [-Math.PI, -Math.PI, -Math.PI]);
            const jMax = sanitizeVec3(match.jointLimits.max, [Math.PI, Math.PI, Math.PI]);
            nextJointLimits = {
              min: [Math.min(jMin[0], jMax[0]), Math.min(jMin[1], jMax[1]), Math.min(jMin[2], jMax[2])],
              max: [Math.max(jMin[0], jMax[0]), Math.max(jMin[1], jMax[1]), Math.max(jMin[2], jMax[2])],
            };
          }

          const updated: SceneNodeMeta = {
            ...n,
            name: typeof match.name === 'string' && match.name.trim() ? match.name.trim() : n.name,
            pivotOffset: nextPivotOffset,
            jointLimits: nextJointLimits,
            visible: typeof match.visible === 'boolean' ? match.visible : n.visible,
            locked: typeof match.locked === 'boolean' ? match.locked : n.locked,
            smoothPath: typeof match.smoothPath === 'boolean' ? match.smoothPath : n.smoothPath,
            position: nextPos,
            rotation: nextRot,
            scale: nextScale,
            material: nextMat,
            characterAction:
              sanitizeCharacterAction(match.characterAction) ?? n.characterAction,
            characterSpeed:
              typeof match.characterSpeed === 'number' && Number.isFinite(match.characterSpeed)
                ? Math.max(0.3, Math.min(2.5, match.characterSpeed))
                : n.characterSpeed,
            lightColor:
              typeof match.lightColor === 'string' && /^#/.test(match.lightColor)
                ? match.lightColor
                : n.lightColor,
            lightIntensity:
              typeof match.lightIntensity === 'number' && Number.isFinite(match.lightIntensity)
                ? Math.max(0, Math.min(40, match.lightIntensity))
                : n.lightIntensity,
            lightDistance:
              typeof match.lightDistance === 'number' && Number.isFinite(match.lightDistance)
                ? Math.max(1, Math.min(200, match.lightDistance))
                : n.lightDistance,
            lightAngle:
              typeof match.lightAngle === 'number' && Number.isFinite(match.lightAngle)
                ? Math.max(5, Math.min(85, match.lightAngle))
                : n.lightAngle,
            lightPenumbra:
              typeof match.lightPenumbra === 'number' && Number.isFinite(match.lightPenumbra)
                ? Math.max(0, Math.min(1, match.lightPenumbra))
                : n.lightPenumbra,
            lightCastShadow:
              typeof match.lightCastShadow === 'boolean'
                ? match.lightCastShadow
                : n.lightCastShadow,
            cameraTarget: match.cameraTarget
              ? sanitizeVec3(match.cameraTarget, n.cameraTarget ?? [0, 0.9, 0])
              : n.cameraTarget,
            cameraFov:
              typeof match.cameraFov === 'number' && Number.isFinite(match.cameraFov)
                ? Math.max(18, Math.min(90, match.cameraFov))
                : n.cameraFov,
            keyframes: nextKfs,
          };

          if (obj) {
            obj.position.set(updated.position[0], updated.position[1], updated.position[2]);
            obj.rotation.set(updated.rotation[0], updated.rotation[1], updated.rotation[2]);
            obj.scale.set(updated.scale[0], updated.scale[1], updated.scale[2]);
            obj.visible = updated.visible;
            obj.updateMatrixWorld(true);
            if (hasMatChange && updated.kind !== 'light' && updated.kind !== 'camera') {
              applyMaterialConfigToObject(obj, nextMat, webglCaps.isSoftwareGl, webglCaps.maxAniso, true);
            }
            if (match.geometryNodes && typeof match.geometryNodes === 'object') {
              const gnCfg = resolveGeometryNodesConfig(match.geometryNodes);
              setGeometryNodesConfig((prev) => ({ ...prev, ...gnCfg }));
              const gnRes = evaluateGeometryNodesGraph(gnCfg);
              const tMesh = findEditableMesh(obj);
              if (tMesh) {
                ensureUvAttribute(gnRes.geometry);
                tMesh.geometry.dispose();
                tMesh.geometry = gnRes.geometry;
                updated.hasCustomGeometry = true;
                updated.geometryNodesConfig = { ...gnCfg };
                applyMaterialConfigToObject(obj, updated.material, webglCaps.isSoftwareGl, webglCaps.maxAniso, true);
              }
            }
            if (applyAiMeshOpsToObject(obj, match.meshOps)) {
              updated.hasCustomGeometry = true;
            }
            if (Array.isArray(match.sculptStrokes)) {
              for (const stroke of match.sculptStrokes.slice(0, 16)) {
                if (applySculptStrokeToObject(obj, stroke)) {
                  updated.hasCustomGeometry = true;
                }
              }
            }
            if (match.uvOp && applyUvOpToObject(obj, match.uvOp)) {
              updated.hasCustomGeometry = true;
              setUvToolbarEpoch((e) => e + 1);
            }
            if (
              match.paintFill ||
              (Array.isArray(match.paintStrokes) && match.paintStrokes.length > 0)
            ) {
              applyTexturePaintToObject(obj, nextMat.color, webglCaps.maxAniso, {
                fillColor: match.paintFill,
                strokes: match.paintStrokes,
                material: nextMat,
              });
              setTexturePaintEpoch((e) => e + 1);
            }
            syncLightObjectProps(obj, updated);
          }

          if (typeof match.parentName === 'string' || match.parentSocket !== undefined) {
            const existingParentName =
              typeof match.parentName === 'string'
                ? match.parentName.trim()
                : n.parentId
                ? currentSceneNodes.find((x) => x.id === n.parentId)?.name ?? ''
                : '';
            if (existingParentName || typeof match.parentName === 'string') {
              pendingParents.push({
                childId: updated.id,
                parentName: existingParentName,
                parentSocket: match.parentSocket,
                preserveWorld: !hasDirectLocalPos && match.parentSocket === undefined,
                hasDirectLocalPos,
                isUpdate: true,
                hasExplicitKfs,
              });
            }
          }
          if (typeof match.lookAtTargetName === 'string' && match.lookAtTargetName.trim()) {
            pendingLookAts.push({
              nodeId: updated.id,
              targetName: match.lookAtTargetName.trim(),
              hadExplicitCamTarget: Boolean(match.cameraTarget),
            });
          }

          const explicitWorldPos =
            match.worldPosition && !match.localPosition
              ? sanitizeVec3(match.worldPosition, updated.position)
              : match.useCursorPosition
              ? ([...cursor3D] as Vec3Tuple)
              : undefined;

          if (
            explicitWorldPos ||
            match.relativePlacement ||
            typeof match.snapToFloor === 'boolean' ||
            (match.motionPreset && !hasExplicitKfs)
          ) {
            pendingSpatialOps.push({
              nodeId: updated.id,
              isUpdate: true,
              oldPosBeforeAll: updated.position,
              worldPosition: explicitWorldPos,
              relativePlacement: match.relativePlacement,
              snapToFloor: match.snapToFloor,
              floorY: match.floorY,
              motionPreset: match.motionPreset,
              hadExplicitKfs: hasExplicitKfs,
            });
          }

          updatedCount++;
          return updated;
        });

        if (pendingChildPivotShifts.length > 0) {
          const shiftMap = new Map(pendingChildPivotShifts.map((s) => [s.parentId, s.childShift]));
          workingNodes = workingNodes.map((node) => {
            if (!node.parentId || node.parentSocket) return node;
            const cs = shiftMap.get(node.parentId);
            if (!cs) return node;
            const shiftedPos: Vec3Tuple = [
              Number((node.position[0] - cs[0]).toFixed(3)),
              Number((node.position[1] - cs[1]).toFixed(3)),
              Number((node.position[2] - cs[2]).toFixed(3)),
            ];
            const chObj = vp.getObject(node.id);
            if (chObj) {
              chObj.position.set(shiftedPos[0], shiftedPos[1], shiftedPos[2]);
              chObj.updateMatrixWorld(true);
            }
            return {
              ...node,
              position: shiftedPos,
              keyframes:
                node.keyframes.length > 0
                  ? shiftKeyframesDelta(node.keyframes, [0, 0, 0], [-cs[0], -cs[1], -cs[2]])
                  : node.keyframes,
            };
          });
        }
      }

      // 3. Spawn new objects (with optional parentName, pivotOffset, relativePlacement, snapToFloor, lookAtTargetName, smoothPath)
      if (Array.isArray(plan.spawnObjects) && plan.spawnObjects.length > 0) {
        for (const spec of plan.spawnObjects.slice(0, 48)) {
          const built = buildObjectFromAiSpec(spec, webglCaps.isSoftwareGl, webglCaps.maxAniso);
          const id = makeId('ai');
          const kfs = sanitizeKeyframes(spec.keyframes, nextDuration, makeId);
          totalKeyframes += kfs.length;

          const hasDirectLocalSpawn = Boolean(spec.localPosition !== undefined || spec.position !== undefined);
          const hasExplicitSpawnPos =
            spec.useCursorPosition ||
            hasDirectLocalSpawn ||
            spec.worldPosition !== undefined;
          const defaultObjPos: Vec3Tuple = spec.parentSocket
            ? [0, 0, 0]
            : [
                Number(built.object.position.x.toFixed(3)),
                Number(built.object.position.y.toFixed(3)),
                Number(built.object.position.z.toFixed(3)),
              ];
          const firstKfPos = kfs.find((k) => Boolean(k.position))?.position;
          const pos: Vec3Tuple = spec.useCursorPosition
            ? [...cursor3D]
            : spec.parentName && spec.parentSocket && !hasDirectLocalSpawn
            ? [0, 0, 0]
            : hasExplicitSpawnPos
            ? sanitizeVec3(spec.localPosition ?? spec.position ?? spec.worldPosition, [0, 0, 0])
            : firstKfPos
            ? ([...firstKfPos] as Vec3Tuple)
            : defaultObjPos;
          const rot: Vec3Tuple = sanitizeVec3(spec.rotation, [0, 0, 0]);
          const scl: Vec3Tuple = sanitizeVec3(spec.scale, [1, 1, 1]);
          let pivotOffset = Array.isArray(spec.pivotOffset)
            ? sanitizeVec3(spec.pivotOffset, [0, 0, 0])
            : undefined;

          if (pivotOffset) {
            applyPivotDeltaToObject(built.object, pivotOffset);
          } else if (spec.pivotAnchor) {
            const pv = applyPivotAnchorToObject(built.object, spec.pivotAnchor as PivotAnchorMode);
            if (pv) pivotOffset = pv;
          }
          built.object.position.set(pos[0], pos[1], pos[2]);
          built.object.rotation.set(rot[0], rot[1], rot[2]);
          built.object.scale.set(scl[0], scl[1], scl[2]);
          built.object.updateMatrixWorld(true);

          const isLight = built.kind === 'light';
          const isCam = built.kind === 'camera';
          const isHuman = built.assetKey === 'realistic_human';

          let spawnJointLimits: JointRotationLimits | undefined;
          if (spec.jointLimits && typeof spec.jointLimits === 'object') {
            const jMin = sanitizeVec3(spec.jointLimits.min, [-Math.PI, -Math.PI, -Math.PI]);
            const jMax = sanitizeVec3(spec.jointLimits.max, [Math.PI, Math.PI, Math.PI]);
            spawnJointLimits = {
              min: [Math.min(jMin[0], jMax[0]), Math.min(jMin[1], jMax[1]), Math.min(jMin[2], jMax[2])],
              max: [Math.max(jMin[0], jMax[0]), Math.max(jMin[1], jMax[1]), Math.max(jMin[2], jMax[2])],
            };
          }

          const newNode: SceneNodeMeta = {
            id,
            name: (spec.name || built.assetKey).slice(0, 60),
            kind: built.kind,
            assetKey: built.assetKey,
            parentSocket: spec.parentSocket,
            pivotOffset,
            jointLimits: spawnJointLimits,
            smoothPath: spec.smoothPath ? true : undefined,
            visible: true,
            locked: Boolean(spec.locked),
            position: pos,
            rotation: rot,
            scale: scl,
            material: built.defaultMat,
            hasCustomGeometry: built.hasCustomGeometry || undefined,
            geometryNodesConfig: built.geometryNodesConfig,
            autoRigHumanoid: spec.autoRigHumanoid ? true : undefined,
            characterAction:
              isHuman || spec.autoRigHumanoid
                ? sanitizeCharacterAction(spec.characterAction) ??
                  (spec.autoRigHumanoid ? 'walk' : 'idle')
                : undefined,
            characterSpeed:
              isHuman || spec.autoRigHumanoid
                ? typeof spec.characterSpeed === 'number' && Number.isFinite(spec.characterSpeed)
                  ? Math.max(0.3, Math.min(2.5, spec.characterSpeed))
                  : 1.0
                : undefined,
            lightColor: isLight
              ? typeof spec.lightColor === 'string' && /^#/.test(spec.lightColor)
                ? spec.lightColor
                : built.defaultMat.color
              : undefined,
            lightIntensity: isLight
              ? typeof spec.lightIntensity === 'number' && Number.isFinite(spec.lightIntensity)
                ? Math.max(0, Math.min(40, spec.lightIntensity))
                : built.assetKey === 'spot_light'
                ? 8
                : 5
              : undefined,
            lightDistance: isLight
              ? typeof spec.lightDistance === 'number' && Number.isFinite(spec.lightDistance)
                ? Math.max(1, Math.min(200, spec.lightDistance))
                : 35
              : undefined,
            lightAngle:
              built.assetKey === 'spot_light'
                ? typeof spec.lightAngle === 'number' && Number.isFinite(spec.lightAngle)
                  ? Math.max(5, Math.min(85, spec.lightAngle))
                  : 36
                : undefined,
            lightPenumbra:
              built.assetKey === 'spot_light'
                ? typeof spec.lightPenumbra === 'number' && Number.isFinite(spec.lightPenumbra)
                  ? Math.max(0, Math.min(1, spec.lightPenumbra))
                  : 0.4
                : undefined,
            lightCastShadow: isLight && built.assetKey !== 'area_light'
              ? spec.lightCastShadow ?? true
              : undefined,
            cameraTarget: isCam ? sanitizeVec3(spec.cameraTarget, [0, 1.0, 0]) : undefined,
            cameraFov: isCam
              ? typeof spec.cameraFov === 'number' && Number.isFinite(spec.cameraFov)
                ? Math.max(18, Math.min(90, spec.cameraFov))
                : 44
              : undefined,
            customBanner: spec.customBanner?.title ? { ...spec.customBanner } : undefined,
            keyframes: kfs,
          };

          syncLightObjectProps(built.object, newNode);
          vp.registerObject(id, built.object);
          workingNodes.push(newNode);
          if (built.kind === 'imported' && built.assetKey.startsWith('/models/')) {
            const targetDim =
              typeof spec.maxDim === 'number' && Number.isFinite(spec.maxDim)
                ? Math.max(0.1, Math.min(50, spec.maxDim))
                : 2.2;
            const wantedClip = spec.activeClip?.trim();
            const wantedSpeed =
              typeof spec.animationSpeed === 'number' && Number.isFinite(spec.animationSpeed)
                ? Math.max(-5, Math.min(5, spec.animationSpeed))
                : 1;
            trackGlbLoadPromise(
              importThreeAssetFromUrl(built.assetKey, { targetMaxDim: targetDim })
                .then((res) => {
                  const liveVp = viewportRef.current;
                  if (!liveVp) return;
                  const hostObj = liveVp.getObject(id);
                  if (!hostObj) return;
                  hostObj.add(res.object);
                  if (res.clips.length > 0) {
                    liveVp.setObjectAnimations(id, res.clips, {
                      clipName: wantedClip,
                      speed: wantedSpeed,
                      loop: true,
                    });
                    const clipNames = res.clips.map((c) => c.name || 'Animasi');
                    const activeClipName =
                      (wantedClip
                        ? res.clips.find((c) =>
                            (c.name || '').toLowerCase().includes(wantedClip.toLowerCase())
                          )?.name
                        : undefined) ?? clipNames[0];
                    nodesRef.current = nodesRef.current.map((n) =>
                      n.id === id
                        ? {
                            ...n,
                            assetMaxDim: targetDim,
                            animationClips: clipNames,
                            activeClip: activeClipName,
                            animationSpeed: wantedSpeed,
                          }
                        : n
                    );
                    setNodes(nodesRef.current);
                  }
                  if (spec.autoRigHumanoid) {
                    const matchedLib = glbLibraryItemsRef.current.find(
                      (it) => it.url === built.assetKey
                    );
                    autoRigStaticHumanoid(hostObj, {
                      frontAxis: matchedLib?.frontAxis ?? '+z',
                      initialAction: sanitizeCharacterAction(spec.characterAction) ?? 'walk',
                      initialSpeed:
                        typeof spec.characterSpeed === 'number' &&
                        Number.isFinite(spec.characterSpeed)
                          ? Math.max(0.3, Math.min(2.5, spec.characterSpeed))
                          : 1.0,
                      initialTime: currentTimeRef.current,
                    });
                  }
                  liveVp.requestRender();
                })
                .catch((err) => {
                  console.warn('[JSON GLB Load Error]', built.assetKey, err);
                })
            );
          }

          const hasWorldOverride = Boolean(
            (spec.worldPosition && !spec.localPosition && !spec.position) || spec.useCursorPosition
          );
          if (typeof spec.parentName === 'string' && spec.parentName.trim()) {
            const hasDirectLocal = Boolean(spec.localPosition || spec.position);
            pendingParents.push({
              childId: id,
              parentName: spec.parentName.trim(),
              parentSocket: spec.parentSocket,
              preserveWorld: hasWorldOverride,
              hasDirectLocalPos: hasDirectLocal,
              isUpdate: false,
              hasExplicitKfs: kfs.length > 0,
            });
          }
          if (typeof spec.lookAtTargetName === 'string' && spec.lookAtTargetName.trim()) {
            pendingLookAts.push({
              nodeId: id,
              targetName: spec.lookAtTargetName.trim(),
              hadExplicitCamTarget: Boolean(spec.cameraTarget),
            });
          }

          if (
            hasWorldOverride ||
            spec.relativePlacement ||
            spec.snapToFloor ||
            (spec.motionPreset && kfs.length === 0)
          ) {
            pendingSpatialOps.push({
              nodeId: id,
              isUpdate: false,
              oldPosBeforeAll: pos,
              worldPosition:
                spec.worldPosition && !spec.localPosition
                  ? sanitizeVec3(spec.worldPosition, pos)
                  : spec.useCursorPosition
                  ? ([...cursor3D] as Vec3Tuple)
                  : undefined,
              relativePlacement: spec.relativePlacement,
              snapToFloor: spec.snapToFloor,
              floorY: spec.floorY,
              motionPreset: spec.motionPreset,
              hadExplicitKfs: kfs.length > 0,
            });
          }

          spawnedCount++;
          lastSpawnedId = id;
          touchedNodeIds.add(id);
          if (isCam) camNodeId = id;
        }
      }

      // 3.5 Resolve hierarchical parents in topological order (ancestors before descendants)
      if (pendingParents.length > 0) {
        const resolvedParentOps = pendingParents.map((op) => {
          const pn = op.parentName;
          const isUnparent = !pn || pn.toLowerCase() === 'root' || pn.toLowerCase() === 'scene';
          const parentNode = isUnparent ? undefined : findNodeBestMatch(workingNodes, undefined, pn);
          return { ...op, isUnparent, parentNodeId: parentNode?.id };
        });

        // Sort so any op whose target parentNodeId is itself a child in pendingParents runs after its parent
        const pendingByChild = new Map(resolvedParentOps.map((op) => [op.childId, op]));
        const orderedParentOps: typeof resolvedParentOps = [];
        const visitedParentOp = new Set<string>();
        const visitingParentOp = new Set<string>();
        const visitParentOp = (childId: string) => {
          if (visitedParentOp.has(childId) || visitingParentOp.has(childId)) return;
          visitingParentOp.add(childId);
          const op = pendingByChild.get(childId);
          if (op) {
            if (op.parentNodeId && pendingByChild.has(op.parentNodeId)) {
              visitParentOp(op.parentNodeId);
            }
            orderedParentOps.push(op);
          }
          visitingParentOp.delete(childId);
          visitedParentOp.add(childId);
        };
        for (const op of resolvedParentOps) visitParentOp(op.childId);

        const rootSceneGroup = vp.getAllSceneGroup();
        for (const op of orderedParentOps) {
          const childNode = workingNodes.find((n) => n.id === op.childId);
          if (!childNode) continue;

          const oldParentId = childNode.parentId ?? null;
          const nextParentId = op.isUnparent ? null : op.parentNodeId ?? null;
          if (!op.isUnparent && !nextParentId) continue;
          if (nextParentId === op.childId) continue;

          const childObj = vp.getObject(op.childId);
          const oldParentObj =
            childObj?.parent ?? (oldParentId ? vp.getObject(oldParentId) : rootSceneGroup);
          oldParentObj?.updateWorldMatrix(true, true);
          const oldParentWorld = oldParentObj ? oldParentObj.matrixWorld.clone() : new THREE.Matrix4();

          const resolvedSocket = nextParentId
            ? op.parentSocket ?? (op.isUpdate ? childNode.parentSocket : undefined)
            : undefined;
          const keepWorld = op.preserveWorld && !resolvedSocket;
          const tf = vp.setObjectParent(op.childId, nextParentId, keepWorld, resolvedSocket);
          childNode.parentId = nextParentId ?? undefined;
          childNode.parentSocket = resolvedSocket;
          if (op.isUpdate && resolvedSocket && !op.hasDirectLocalPos) {
            const chObj = vp.getObject(op.childId);
            chObj?.position.set(0, 0, 0);
            childNode.position = [0, 0, 0];
            if (tf) {
              childNode.rotation = tf.rotation;
              childNode.scale = tf.scale;
            }
          } else if (tf) {
            childNode.position = tf.position;
            childNode.rotation = tf.rotation;
            childNode.scale = tf.scale;
          }

          if (op.isUpdate && keepWorld && !op.hasExplicitKfs && childNode.keyframes.length > 0) {
            const newParentObj = nextParentId ? vp.getObject(nextParentId) : rootSceneGroup;
            newParentObj?.updateWorldMatrix(true, true);
            const newParentWorld = newParentObj ? newParentObj.matrixWorld.clone() : new THREE.Matrix4();
            const remapped = remapNodeForParentChange(childNode, oldParentWorld, newParentWorld);
            childNode.keyframes = remapped.keyframes;
          }
        }
      }

      // 3.6 Resolve worldPosition, relativePlacement (Box3/raycast), snapToFloor & keyframe shifts in topological dependency order
      if (pendingSpatialOps.length > 0) {
        vp.getAllSceneGroup()?.updateMatrixWorld(true);
        const reparentedChildIds = new Set(pendingParents.map((p) => p.childId));
        const spatialByNode = new Map<string, PendingSpatialOp>();
        for (const op of pendingSpatialOps) {
          spatialByNode.set(op.nodeId, op);
        }
        const orderedSpatialOps: PendingSpatialOp[] = [];
        const visitedSpatial = new Set<string>();
        const visitingSpatial = new Set<string>();

        const visitSpatialOp = (nodeId: string) => {
          if (visitedSpatial.has(nodeId) || visitingSpatial.has(nodeId)) return;
          visitingSpatial.add(nodeId);
          const op = spatialByNode.get(nodeId);
          if (op) {
            // 1. Ancestor parent spatial ops must execute before child ops
            let pId = workingNodes.find((n) => n.id === nodeId)?.parentId;
            const seenAnc = new Set<string>();
            while (pId && !seenAnc.has(pId)) {
              seenAnc.add(pId);
              if (spatialByNode.has(pId)) {
                visitSpatialOp(pId);
              }
              pId = workingNodes.find((n) => n.id === pId)?.parentId;
            }
            // 2. relativePlacement target must execute before dependent op
            if (op.relativePlacement) {
              const tgtNode = findNodeBestMatch(
                workingNodes,
                op.relativePlacement.targetId,
                op.relativePlacement.targetName
              );
              if (tgtNode && tgtNode.id !== nodeId && spatialByNode.has(tgtNode.id)) {
                visitSpatialOp(tgtNode.id);
              }
            }
            orderedSpatialOps.push(op);
          }
          visitingSpatial.delete(nodeId);
          visitedSpatial.add(nodeId);
        };

        for (const op of pendingSpatialOps) {
          visitSpatialOp(op.nodeId);
        }

        const VERTICAL_RELATIONS = new Set(['on_top', 'above', 'under', 'on_surface', 'center']);

        for (const op of orderedSpatialOps) {
          const node = workingNodes.find((n) => n.id === op.nodeId);
          const obj = vp.getObject(op.nodeId);
          if (!node || !obj) continue;

          const startPos: Vec3Tuple = [...node.position];
          let resolvedPos: Vec3Tuple = [...node.position];
          let placedRelative = false;

          if (op.relativePlacement) {
            const tgtNode = findNodeBestMatch(
              workingNodes,
              op.relativePlacement.targetId,
              op.relativePlacement.targetName
            );
            const tgtObj = tgtNode ? vp.getObject(tgtNode.id) : undefined;
            if (tgtNode && tgtObj && tgtNode.id !== node.id) {
              resolvedPos = placeObjectRelativeTo(obj, tgtObj, {
                relation: op.relativePlacement.relation,
                gap: op.relativePlacement.gap,
                offset: op.relativePlacement.offset
                  ? sanitizeVec3(op.relativePlacement.offset, [0, 0, 0])
                  : undefined,
                align: op.relativePlacement.align,
              });
              placedRelative = true;
            }
          }

          if (!placedRelative && op.worldPosition) {
            resolvedPos = setObjectWorldPosition(obj, op.worldPosition);
          }

          let hasAncestorSpatialOp = false;
          let ancId = node.parentId;
          const seenCheck = new Set<string>();
          while (ancId && !seenCheck.has(ancId)) {
            seenCheck.add(ancId);
            if (spatialByNode.has(ancId)) {
              hasAncestorSpatialOp = true;
              break;
            }
            ancId = workingNodes.find((n) => n.id === ancId)?.parentId;
          }

          // Never snap a parented composite child to world floor if spawned inside a parent group,
          // just attached to a parent, or an ancestor is also moving in this plan.
          const blockChildFloorSnap =
            Boolean(node.parentId) &&
            (!op.isUpdate || hasAncestorSpatialOp || reparentedChildIds.has(node.id));

          const shouldSnapToFloor =
            Boolean(op.snapToFloor) &&
            !blockChildFloorSnap &&
            (!placedRelative ||
              !op.relativePlacement ||
              !VERTICAL_RELATIONS.has(op.relativePlacement.relation));

          if (shouldSnapToFloor) {
            resolvedPos = placeObjectOnFloor(obj, op.floorY ?? 0);
          }

          node.position = resolvedPos;
          if (!op.motionPreset && node.keyframes.length > 0) {
            let shouldShiftKfs = !op.hadExplicitKfs;
            if (!shouldShiftKfs) {
              const firstPosKf = [...node.keyframes]
                .sort((a, b) => a.time - b.time)
                .find((k) => Boolean(k.position));
              if (firstPosKf?.position) {
                const dStartSq =
                  (firstPosKf.position[0] - startPos[0]) ** 2 +
                  (firstPosKf.position[1] - startPos[1]) ** 2 +
                  (firstPosKf.position[2] - startPos[2]) ** 2;
                const dResolvedSq =
                  (firstPosKf.position[0] - resolvedPos[0]) ** 2 +
                  (firstPosKf.position[1] - resolvedPos[1]) ** 2 +
                  (firstPosKf.position[2] - resolvedPos[2]) ** 2;
                // Shift explicit keyframes when authored at startPos OR when spawned with delayed t > 0 keyframes
                if (
                  (dStartSq < 1e-3 && dResolvedSq > 1e-3) ||
                  (!op.isUpdate && firstPosKf.time > 0.01 && dResolvedSq > 1e-3)
                ) {
                  shouldShiftKfs = true;
                }
              }
            }
            if (shouldShiftKfs) {
              node.keyframes = shiftKeyframesDelta(node.keyframes, startPos, resolvedPos);
            }
          }
        }
      }

      // 3.65 Auto-separate overlapping root objects (Box3) before lookAt & motionPreset generation
      let overlapAdjustedCount = 0;
      if (isReplace || touchedNodeIds.size > 0) {
        const protectedPathBIds = new Set(
          pendingSpatialOps.filter((op) => Boolean(op.relativePlacement)).map((op) => op.nodeId)
        );
        vp.getAllSceneGroup()?.updateMatrixWorld(true);
        const overlapRes = resolveSceneOverlaps(workingNodes, (id) => vp.getObject(id), {
          minGap: 0.35,
          movableNodeIds: isReplace ? undefined : touchedNodeIds,
          protectedNodeIds: protectedPathBIds,
        });
        overlapAdjustedCount = overlapRes.movedCount;
      }

      // 3.7 Resolve lookAt targets BEFORE generating motionPreset keyframes so cameras orbit around final target bounds
      if (pendingLookAts.length > 0) {
        vp.getAllSceneGroup()?.updateMatrixWorld(true);
        for (const { nodeId, targetName, hadExplicitCamTarget } of pendingLookAts) {
          const targetNode = findNodeBestMatch(workingNodes, undefined, targetName);
          const node = workingNodes.find((n) => n.id === nodeId);
          if (targetNode && node && targetNode.id !== nodeId) {
            node.lookAtTargetId = targetNode.id;
            if (node.kind === 'camera' && !hadExplicitCamTarget) {
              const tObj = vp.getObject(targetNode.id);
              if (tObj) {
                const wb = computeObjectWorldBounds(tObj);
                node.cameraTarget = wb.hasGeometry ? wb.center : wb.worldPosition;
              }
            }
          }
        }
      }

      // 3.75 Generate motionPreset keyframes after spatial placement & lookAt targets are finalized
      if (pendingSpatialOps.length > 0) {
        for (const op of pendingSpatialOps) {
          if (!op.motionPreset || op.hadExplicitKfs) continue;
          const node = workingNodes.find((n) => n.id === op.nodeId);
          if (!node) continue;
          const presetKfs = generateMotionPresetKeyframes(node, op.motionPreset, nextDuration);
          if (presetKfs.length > 0) {
            node.keyframes = presetKfs;
            totalKeyframes += presetKfs.length;
          }
        }
      }

      // 3.8 Scene-level Geometry Nodes spawn/apply, duplicateObjects, joinObjects, ungroupObjects
      if (plan.geometryNodes && typeof plan.geometryNodes === 'object') {
        const gnCfg = resolveGeometryNodesConfig(plan.geometryNodes);
        setGeometryNodesConfig((prev) => ({ ...prev, ...gnCfg }));
        const gnEval = evaluateGeometryNodesGraph(gnCfg);
        const tgtNode = plan.geometryNodes.applyToTargetName
          ? findNodeBestMatch(workingNodes, undefined, plan.geometryNodes.applyToTargetName)
          : plan.geometryNodes.spawnNew === false && selectedId
          ? workingNodes.find((n) => n.id === selectedId)
          : undefined;
        if (tgtNode) {
          const tObj = vp.getObject(tgtNode.id);
          const tMesh = findEditableMesh(tObj ?? null);
          if (tMesh) {
            ensureUvAttribute(gnEval.geometry);
            tMesh.geometry.dispose();
            tMesh.geometry = gnEval.geometry;
            tgtNode.hasCustomGeometry = true;
            tgtNode.geometryNodesConfig = { ...gnCfg };
            if (tObj) {
              if (gnEval.hasVertexColor && tgtNode.material.color === '#14b8a6') {
                tgtNode.material = { ...tgtNode.material, color: '#ffffff' };
              }
              applyMaterialConfigToObject(tObj, tgtNode.material, webglCaps.isSoftwareGl, webglCaps.maxAniso, true);
            }
            updatedCount++;
          }
        } else {
          ensureUvAttribute(gnEval.geometry);
          const gnMatCfg: StudioMaterialConfig = {
            ...DEFAULT_MATERIAL_CONFIG,
            color: gnEval.hasVertexColor ? '#ffffff' : '#14b8a6',
            roughness: gnEval.hasVertexColor ? 0.55 : 0.28,
            metalness: gnEval.hasVertexColor ? 0.08 : 0.25,
          };
          const gnMesh = new THREE.Mesh(
            gnEval.geometry,
            new THREE.MeshPhysicalMaterial({
              color: gnMatCfg.color,
              roughness: gnMatCfg.roughness,
              metalness: gnMatCfg.metalness,
              vertexColors: gnEval.hasVertexColor,
            })
          );
          gnMesh.castShadow = true;
          gnMesh.receiveShadow = true;
          const gnId = makeId('geonode');
          const pos = [...cursor3D] as Vec3Tuple;
          gnMesh.position.set(pos[0], pos[1], pos[2]);
          vp.registerObject(gnId, gnMesh);
          workingNodes.push({
            id: gnId,
            name: plan.geometryNodes.name?.trim() || `GeoNodes_${gnCfg.baseShape}`,
            kind: 'custom_mesh',
            assetKey: 'geometry_nodes',
            visible: true,
            locked: false,
            position: pos,
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            material: gnMatCfg,
            keyframes: [],
            hasCustomGeometry: true,
            geometryNodesConfig: { ...gnCfg },
          });
          spawnedCount++;
          lastSpawnedId = gnId;
        }
      }

      if (Array.isArray(plan.duplicateObjects) && plan.duplicateObjects.length > 0) {
        for (const dup of plan.duplicateObjects.slice(0, 12)) {
          const src = dup.targetSelected
            ? workingNodes.find((n) => n.id === (baseSelectedAfterDelete[0] ?? selectedId))
            : findNodeBestMatch(workingNodes, dup.targetId, dup.targetName);
          if (!src) continue;
          const srcObj = vp.getObject(src.id);
          const newId = makeId('dup');
          const off = Array.isArray(dup.offset) ? sanitizeVec3(dup.offset, [1.1, 0, 0.8]) : [1.1, 0, 0.8];
          const nextPos: Vec3Tuple = [
            Number((src.position[0] + off[0]).toFixed(3)),
            Number((src.position[1] + off[1]).toFixed(3)),
            Number((src.position[2] + off[2]).toFixed(3)),
          ];
          const clonedMeta: SceneNodeMeta = {
            ...src,
            id: newId,
            name: dup.newName?.trim() || `${src.name} (Salinan)`,
            position: nextPos,
            rotation: [...src.rotation],
            scale: [...src.scale],
            material: { ...src.material },
            keyframes: src.keyframes.map((k) => ({ ...k, id: makeId('kf') })),
          };
          const newObj =
            srcObj && (src.kind === 'imported' || src.kind === 'custom_mesh' || src.kind === 'shape2d' || src.hasCustomGeometry)
              ? cloneOwnObject3D(srcObj)
              : rebuildObjectFromProjectNode(
                  { meta: clonedMeta },
                  plugins,
                  webglCaps.isSoftwareGl,
                  webglCaps.maxAniso
                );
          newObj.position.set(nextPos[0], nextPos[1], nextPos[2]);
          newObj.rotation.set(clonedMeta.rotation[0], clonedMeta.rotation[1], clonedMeta.rotation[2]);
          newObj.scale.set(clonedMeta.scale[0], clonedMeta.scale[1], clonedMeta.scale[2]);
          if (clonedMeta.kind === 'light') syncLightObjectProps(newObj, clonedMeta);
          vp.registerObject(newId, newObj);
          if (clonedMeta.parentId) {
            vp.setObjectParent(newId, clonedMeta.parentId, false, clonedMeta.parentSocket);
          }
          workingNodes.push(clonedMeta);
          spawnedCount++;
          lastSpawnedId = newId;
        }
      }

      if (Array.isArray(plan.joinObjects) && plan.joinObjects.length > 0) {
        for (const joinSpec of plan.joinObjects.slice(0, 6)) {
          const primary = joinSpec.targetSelected
            ? workingNodes.find((n) => n.id === (baseSelectedAfterDelete[0] ?? selectedId))
            : findNodeBestMatch(workingNodes, joinSpec.targetId, joinSpec.targetName);
          if (!primary) continue;
          const primaryObj = vp.getObject(primary.id);
          const primaryMesh = findEditableMesh(primaryObj ?? null);
          if (!primaryObj || !primaryMesh) continue;
          const otherNodes: SceneNodeMeta[] = [];
          if (Array.isArray(joinSpec.otherIds)) {
            for (const oid of joinSpec.otherIds) {
              const hit = workingNodes.find((n) => n.id === oid && n.id !== primary.id);
              if (hit) otherNodes.push(hit);
            }
          }
          if (Array.isArray(joinSpec.otherNames)) {
            for (const oname of joinSpec.otherNames) {
              const hit = findNodeBestMatch(workingNodes, undefined, oname);
              if (hit && hit.id !== primary.id && !otherNodes.some((x) => x.id === hit.id)) {
                otherNodes.push(hit);
              }
            }
          }
          if (otherNodes.length === 0 && baseSelectedAfterDelete.length >= 2) {
            for (const sid of baseSelectedAfterDelete) {
              if (sid === primary.id) continue;
              const hit = workingNodes.find((n) => n.id === sid);
              if (hit) otherNodes.push(hit);
            }
          }
          const validOthers = otherNodes
            .map((on) => ({ meta: on, obj: vp.getObject(on.id) }))
            .filter((x): x is { meta: SceneNodeMeta; obj: THREE.Object3D } =>
              Boolean(x.obj && findEditableMesh(x.obj))
            );
          if (validOthers.length === 0) continue;
          const merged = mergeObjectsToGeometry(
            primaryObj,
            validOthers.map((x) => x.obj),
            primaryMesh
          );
          primaryMesh.geometry.dispose();
          primaryMesh.geometry = merged;
          if (primaryObj !== primaryMesh) {
            const toDetach: THREE.Object3D[] = [];
            const walkOwn = (cur: THREE.Object3D, isRoot: boolean) => {
              if (!isRoot && cur.userData?.nodeId) return;
              if (!isRoot && cur !== primaryMesh) {
                const m = cur as THREE.Mesh;
                if (m.isMesh && !m.userData?.isHelperMesh) {
                  toDetach.push(cur);
                }
              }
              for (const ch of cur.children) walkOwn(ch, false);
            };
            walkOwn(primaryObj, true);
            toDetach.forEach((child) => child.parent?.remove(child));
          }
          primary.hasCustomGeometry = true;
          const removeIds = collectNodeIdsWithDescendants(
            validOthers.map((x) => x.meta.id),
            workingNodes
          );
          const removeSet = new Set(removeIds);
          removeIds.forEach((rid) => {
            cacheDeletedObject(rid);
            vp.removeObject(rid);
          });
          workingNodes = workingNodes
            .filter((n) => !removeSet.has(n.id))
            .map((n) =>
              n.lookAtTargetId && removeSet.has(n.lookAtTargetId)
                ? {
                    ...n,
                    lookAtTargetId: undefined,
                    lookAtSurfaceMode: undefined,
                    lookAtTargetLocalPoint: undefined,
                    lookAtTargetMeshPath: undefined,
                    lookAtOrbitEnabled: undefined,
                    lookAtOrbitLocalOffset: undefined,
                  }
                : n
            );
          updatedCount++;
        }
      }

      if (Array.isArray(plan.ungroupObjects) && plan.ungroupObjects.length > 0) {
        for (const ug of plan.ungroupObjects.slice(0, 6)) {
          const grp = ug.targetSelected
            ? workingNodes.find((n) => n.id === (baseSelectedAfterDelete[0] ?? selectedId))
            : findNodeBestMatch(workingNodes, ug.targetId, ug.targetName);
          if (!grp || grp.kind !== 'group') continue;
          const children = workingNodes.filter((n) => n.parentId === grp.id);
          const nextParentId = grp.parentId ?? null;
          const grpObj = vp.getObject(grp.id);
          grpObj?.updateMatrixWorld(true);
          const oldGroupWorld = grpObj ? grpObj.matrixWorld.clone() : new THREE.Matrix4();
          const rootSceneGroup = vp.getAllSceneGroup();
          const nextParentObj = nextParentId ? vp.getObject(nextParentId) : rootSceneGroup;
          nextParentObj?.updateMatrixWorld(true);
          const nextParentWorld = nextParentObj ? nextParentObj.matrixWorld.clone() : new THREE.Matrix4();
          const canRemap = Math.abs(nextParentWorld.determinant()) > 1e-10;
          for (const ch of children) {
            const remapped = canRemap
              ? remapNodeForParentChange(ch, oldGroupWorld, nextParentWorld)
              : null;
            const tf = vp.setObjectParent(ch.id, nextParentId, true);
            ch.parentId = nextParentId ?? undefined;
            ch.parentSocket = undefined;
            if (tf) {
              ch.position = tf.position;
              ch.rotation = tf.rotation;
              ch.scale = tf.scale;
            } else if (remapped) {
              ch.position = remapped.position;
              ch.rotation = remapped.rotation;
              ch.scale = remapped.scale;
            }
            if (remapped && ch.keyframes.length > 0) {
              ch.keyframes = remapped.keyframes;
            }
          }
          cacheDeletedObject(grp.id);
          vp.removeObject(grp.id);
          workingNodes = workingNodes
            .filter((n) => n.id !== grp.id)
            .map((n) =>
              n.lookAtTargetId === grp.id
                ? {
                    ...n,
                    lookAtTargetId: undefined,
                    lookAtSurfaceMode: undefined,
                    lookAtTargetLocalPoint: undefined,
                    lookAtTargetMeshPath: undefined,
                    lookAtOrbitEnabled: undefined,
                    lookAtOrbitLocalOffset: undefined,
                  }
                : n
            );
          updatedCount++;
        }
      }

      // 4. Environment, lighting, grid, screen preview, title
      const nextEnv = sanitizeEnvironment(plan.environment);
      const resolvedEnv: EnvironmentPreset = nextEnv ?? environmentPreset;
      const resolvedLighting: SceneLightingConfig = nextEnv
        ? sanitizeLightingConfig(
            plan.lighting && typeof plan.lighting === 'object' ? plan.lighting : undefined,
            nextEnv
          )
        : plan.lighting && typeof plan.lighting === 'object'
        ? sanitizeLightingConfig({ ...lightingConfig, ...plan.lighting }, resolvedEnv)
        : sanitizeLightingConfig(lightingConfig, resolvedEnv);

      if (nextEnv) {
        setEnvironmentPreset(nextEnv);
        setLightingConfig(resolvedLighting);
      } else if (plan.lighting && typeof plan.lighting === 'object') {
        setLightingConfig(resolvedLighting);
      }

      const resolvedShowGrid =
        typeof plan.showGrid === 'boolean'
          ? plan.showGrid
          : isReplace && nextEnv
          ? nextEnv === 'studio_dark' || nextEnv === 'studio_light'
          : showGrid;
      setShowGrid(resolvedShowGrid);

      const nextPreview = sanitizeScreenPreview(plan.screenPreview);
      const resolvedPreview: ScreenPreviewId = nextPreview ?? screenPreview;
      if (nextPreview) setScreenPreview(nextPreview);

      const isForkingSample = !isReplace && activeSampleId !== 'custom_project';
      const resolvedProjectId = keepProjectMeta
        ? currentProjectId
        : isReplace || isForkingSample
        ? makeId('proj')
        : currentProjectId;
      const resolvedTitle = keepProjectMeta
        ? currentProjectTitle
        : isReplace
        ? plan.projectTitle?.trim() || 'Scene AI Studio'
        : plan.projectTitle?.trim() ||
          (isForkingSample ? `${currentProjectTitle} (AI)` : currentProjectTitle);

      setActiveSampleId('custom_project');
      if (!keepProjectMeta) {
        setCurrentProjectId(resolvedProjectId);
        setCurrentProjectTitle(resolvedTitle);
      }

      if (isReplace) {
        setCurrentTime(0);
        if (!plan.workspace && !plan.studioMode) {
          setStudioMode('animate');
        }
        setSelectedFaceIndices([]);
        setSelectedVertexIds([]);
      }

      sanitizeAllArticulatedNodeAnimations(workingNodes, (id) => vp.getObject(id));
      for (const wn of workingNodes) {
        const wObj = vp.getObject(wn.id);
        if (wObj && wn.kind !== 'camera') {
          wObj.rotation.set(wn.rotation[0], wn.rotation[1], wn.rotation[2]);
        }
      }

      nodesRef.current = workingNodes;
      setNodes(workingNodes);

      // Selection & camera view
      const workingIdSet = new Set(workingNodes.map((n) => n.id));
      let nextSelIds = (isReplace ? [] : baseSelectedAfterDelete).filter((id) => workingIdSet.has(id));
      let nextSelId: string | null =
        currentSelectedId && workingIdSet.has(currentSelectedId) ? currentSelectedId : null;
      if (plan.selectTargetName) {
        const found = workingNodes.find((n) =>
          n.name.toLowerCase().includes(plan.selectTargetName!.toLowerCase())
        );
        if (found) {
          nextSelId = found.id;
          nextSelIds = [found.id];
        }
      } else if (isReplace) {
        nextSelId = workingNodes.find((n) => n.kind !== 'camera')?.id || camNodeId || workingNodes[0]?.id || null;
        nextSelIds = nextSelId ? [nextSelId] : [];
      } else if (lastSpawnedId) {
        nextSelId = lastSpawnedId;
        nextSelIds = [lastSpawnedId];
      } else if (!nextSelId) {
        nextSelId = nextSelIds[0] ?? workingNodes[0]?.id ?? null;
        if (nextSelId && nextSelIds.length === 0) nextSelIds = [nextSelId];
      }
      multiSelectSyncSkipRef.current = true;
      selectedIdsRef.current = nextSelIds;
      selectedIdRef.current = nextSelId;
      setSelectedIds(nextSelIds);
      setSelectedId(nextSelId);
      lastSelectedIdRef.current = nextSelId;

      const hasDirectorCam = workingNodes.some((n) => n.kind === 'camera');
      const resolvedCamMode: CameraViewMode =
        plan.cameraViewMode === 'director' && hasDirectorCam
          ? 'director'
          : plan.cameraViewMode === 'orbit'
          ? 'orbit'
          : isReplace
          ? hasDirectorCam
            ? 'director'
            : 'orbit'
          : cameraViewMode;
      setCameraViewMode(resolvedCamMode);

      if (typeof plan.autoPlay === 'boolean') {
        setIsPlaying(plan.autoPlay);
      } else if (isReplace && !plan.workspace && !plan.studioMode) {
        setIsPlaying(true);
      }

      if ((plan.focusSelected || (!isReplace && spawnedCount === 1 && !plan.cameraViewMode)) && nextSelId) {
        const focusId = nextSelId;
        if (!hasDirectorCam || plan.cameraViewMode === 'orbit' || (!isReplace && spawnedCount === 1)) {
          setCameraViewMode('orbit');
          window.setTimeout(() => viewportRef.current?.focusObject(focusId), 60);
        }
      }

      const sharedApplied = applySharedPlanControls({
        activeNodes: workingNodes,
        selectedNodeId: nextSelId,
        effectsTarget: effectsConfig,
        compositingTarget: compositingConfigRef.current,
        subtitlesTarget: isReplace && !keepSubtitles ? [] : [...baseSubsForPreserve],
        subConfigTarget: subtitleConfig,
        audioClipsTarget: isReplace && !keepAudio ? [] : [...baseAudioForPreserve],
      });

      vp.requestRender();

      // Auto-save AI scene into browser storage so switching projects never loses it
      let autoSaved = false;
      if (workingNodes.length > 0) {
        const snapshot: KinetixProjectData = {
          format: 'kinetix3d-project',
          version: 1,
          id: resolvedProjectId,
          title: resolvedTitle,
          updatedAt: new Date().toISOString(),
          duration: nextDuration,
          cameraViewMode: resolvedCamMode,
          environmentPreset: resolvedEnv,
          lightingConfig: resolvedLighting,
          effectsConfig: sharedApplied.effects,
          compositingConfig: sharedApplied.compositing,
          showGrid: resolvedShowGrid,
          screenPreview: resolvedPreview,
          audioClips: sharedApplied.audioClips,
          subtitles: sharedApplied.subtitles,
          subtitleConfig: sharedApplied.subConfig,
          nodes: workingNodes.map((meta) => {
            const isBanner = Boolean(meta.customBanner) || meta.assetKey === 'banner_2d';
            const isBundledGlb =
              meta.kind === 'imported' && meta.assetKey.startsWith('/models/') && !meta.hasCustomGeometry;
            const needsParts =
              !isBanner &&
              !isBundledGlb &&
              (meta.hasCustomGeometry ||
                meta.kind === 'custom_mesh' ||
                meta.kind === 'shape2d' ||
                meta.kind === 'imported');
            const obj = vp.getObject(meta.id);
            return {
              meta,
              serializedParts: needsParts && obj ? serializeObjectParts(obj) : undefined,
            };
          }),
        };
        const saveRes = saveProjectToBrowserStorage(snapshot);
        if (saveRes.ok) {
          autoSaved = true;
          setSavedProjects(loadSavedProjectsList());
        }
      }

      const parts: string[] = [];
      if (isReplace) parts.push('Scene baru');
      if (spawnedCount > 0) parts.push(`+${spawnedCount} objek`);
      if (updatedCount > 0) parts.push(`${updatedCount} diubah`);
      if (deletedCount > 0) parts.push(`-${deletedCount} dihapus`);
      if (overlapAdjustedCount > 0) parts.push(`${overlapAdjustedCount} tumpang-tindih dirapikan`);
      if (totalKeyframes > 0) parts.push(`${totalKeyframes} keyframe`);
      if (plan.workspace) parts.push(`workspace ${plan.workspace}`);
      if (nextEnv) parts.push(nextEnv.replace('_', ' '));
      if (autoSaved) parts.push('tersimpan otomatis');
      return parts.join(' · ');
    },
    [
      activeSampleId,
      audioClips,
      buildStudioScriptHost,
      cameraViewMode,
      currentProjectId,
      currentProjectTitle,
      cursor3D,
      duration,
      effectsConfig,
      enqueueSfxSpec,
      environmentPreset,
      lightingConfig,
      nodes,
      plugins,
      pushSceneHistory,
      screenPreview,
      selectedId,
      selectedIds,
      showGrid,
      subtitleConfig,
      subtitles,
      syncLightObjectProps,
      webglCaps.isSoftwareGl,
      webglCaps.maxAniso,
    ]
  );

  const handleSendAiPrompt = useCallback(
    async (
      prompt: string,
      scopeOverride?: AiActionScope,
      options?: {
        replaceMessageId?: string;
        styleOverride?: AiGenerationStyle;
        modelPreferenceOverride?: AiModelPreference;
        retryAttempt?: number;
      }
    ) => {
      const effectiveScope = scopeOverride ?? aiActionScope;
      const effectiveStyle = options?.styleOverride ?? aiGenerationStyle;
      const effectiveModelPref = options?.modelPreferenceOverride ?? aiModelPreference;
      const currentAttempt = options?.retryAttempt ?? 1;
      const replaceId = options?.replaceMessageId;

      let historyForRequest = aiMessages;
      if (replaceId) {
        const errIdx = aiMessages.findIndex((m) => m.id === replaceId);
        const isLastAndFollowsUser =
          errIdx !== -1 &&
          errIdx === aiMessages.length - 1 &&
          errIdx > 0 &&
          aiMessages[errIdx - 1].role === 'user' &&
          aiMessages[errIdx - 1].text.trim() === prompt.trim();

        const withoutFailed = aiMessages.filter((m) => m.id !== replaceId);
        if (isLastAndFollowsUser) {
          historyForRequest = withoutFailed.slice(0, -1);
          setAiMessages(withoutFailed);
        } else {
          historyForRequest = withoutFailed;
          const userMsg: AiChatMessage = {
            id: makeId('msg'),
            role: 'user',
            text: prompt,
            timestamp: Date.now(),
          };
          setAiMessages([...withoutFailed, userMsg]);
        }
      } else {
        const userMsg: AiChatMessage = {
          id: makeId('msg'),
          role: 'user',
          text: prompt,
          timestamp: Date.now(),
        };
        setAiMessages((prev) => [...prev, userMsg]);
      }

      const hasEditOrDeictic =
        /\b(tambah(?:kan)?|sisipkan|masukkan|ubah|ganti|edit|geser|pindah(?:kan)?|hapus|buang|perbaiki|rapikan|warnai|besar(?:kan)?|kecil(?:kan)?|putar|percepat|perlambat|terangkan|gelapkan|fokuskan|arahkan|dekatkan|jauhkan|naikkan|turunkan|hidupkan|matikan|nyalakan|haluskan|jadikan|ini|tersebut|tadi|sebelumnya|sekarang|yang\s+ada|yang\s+dipilih|di\s+scene|di\s+sini|kameranya|lampunya|animasinya|warnanya|posisinya|ukurannya|lebih\s+(?:terang|gelap|cepat|lambat|besar|kecil|tinggi|rendah|halus|dramatis|luas|lebar|panjang|pendek|banyak|sedikit|dekat|jauh|cerah|redup|ramai|meriah)|add|insert|modify|change|move|delete|remove|fix|update|recolor|scale|rotate|adjust|tweak|existing|current|this|that|selected|previous)\b/i.test(
          prompt
        );
      const looksLikePureQuestion =
        /\?\s*$/.test(prompt.trim()) &&
        !/\b(buat|bikin|tambah|ubah|geser|hapus|putar|gerak|animasi|warnai|cari|carikan|temukan|download|unduh|impor|import|ambil|pakai|create|make|build|design|add|move|animate|search|find|fetch)\b/i.test(
          prompt
        );
      const isStartingNewChat = aiNewChatRef.current || historyForRequest.length === 0;
      aiNewChatRef.current = false;
      const treatAsFreshSceneContext =
        effectiveScope === 'new_project' ||
        (effectiveScope === 'auto' &&
          isStartingNewChat &&
          !hasEditOrDeictic &&
          !looksLikePureQuestion);

      setAiLoadingPhase('generating');
      setAiLoading(true);

      try {
        let preViewportImg: AiViewportImagePayload | undefined;
        if (
          !treatAsFreshSceneContext &&
          aiVisualQaEnabled &&
          effectiveModelPref !== 'free_alt' &&
          nodesRef.current.length > 0 &&
          viewportRef.current
        ) {
          const rawSnap = await viewportRef.current.captureCompositedDataUrl();
          preViewportImg = await compressViewportSnapshotDataUrl(rawSnap, 960, 0.76);
        }

        const ctx = buildAiProjectSceneContext({
          projectTitle: treatAsFreshSceneContext ? 'Project Baru' : currentProjectTitle,
          duration,
          currentTime,
          environmentPreset,
          screenPreview,
          cameraViewMode,
          activeWorkspace,
          studioMode,
          editSubMode,
          transformMode,
          compositingEnabled: compositingConfig.enabled,
          cursor3D,
          selectedId: treatAsFreshSceneContext ? null : selectedIdRef.current,
          selectedIds: treatAsFreshSceneContext ? [] : selectedIdsRef.current,
          nodes: treatAsFreshSceneContext ? [] : nodesRef.current,
          getObject: (id) => viewportRef.current?.getObject(id),
          sceneRoot: treatAsFreshSceneContext ? undefined : viewportRef.current?.getAllSceneGroup(),
          storyboardScenes: treatAsFreshSceneContext ? [] : storyboardScenes,
          activeStoryboardSceneId: treatAsFreshSceneContext ? null : activeStoryboardSceneId,
        });

        const planRes = await requestAiScenePlanWithMeta(
          prompt,
          ctx,
          historyForRequest,
          effectiveScope,
          effectiveStyle,
          preViewportImg,
          effectiveModelPref,
          aiPlanFirstEnabled,
          aiSearchRefEnabled,
          aiOnlineGlbEnabled ? 'auto' : 'off',
          aiSpecialty,
          isStartingNewChat
        );
        if (planRes.importedModels && planRes.importedModels.length > 0) {
          void handleRefreshGlbLibrary();
        }
        const plan = planRes.plan;
        let summary = applyAiScenePlan(plan, effectiveScope);
        if (plan.mode !== 'chat_only' && viewportRef.current) {
          try {
            const healHost = buildStudioScriptHost({
              vp: viewportRef.current,
              initialNodes: nodesRef.current,
              selectedIds: selectedIdsRef.current,
              cacheDeleted: cacheObjectForUndo,
            });
            executeStudioScript('kx.autoHeal({ silent: true });', healHost);
          } catch {
            // Non-blocking deterministic cleanup pass
          }
        }
        if (Array.isArray(plan.ttsVoiceovers) && plan.ttsVoiceovers.length > 0) {
          void enqueueAiTtsVoiceovers(plan.ttsVoiceovers);
        }

        const isVisionCapableExternal = Boolean(planRes.modelUsed?.startsWith('openai:'));
        const isExternalFreeUsed =
          Boolean(planRes.modelUsed) &&
          (planRes.modelUsed!.startsWith('groq:') ||
            planRes.modelUsed!.startsWith('cerebras:') ||
            planRes.modelUsed!.startsWith('openrouter:'));

        const isFreeTierRun =
          (effectiveModelPref === 'free_alt' && !isVisionCapableExternal) || isExternalFreeUsed;

        const repairNotes: string[] = [];
        if (aiVisualQaEnabled && plan.mode !== 'chat_only' && viewportRef.current) {
          await waitForPendingGlbLoads(3500);
          const activeDurForQa =
            typeof plan.duration === 'number' && Number.isFinite(plan.duration)
              ? Math.max(1, Math.min(180, plan.duration))
              : duration;
          const maxRepairRounds = isFreeTierRun ? 1 : 2;
          const qaLabel = isFreeTierRun ? 'Subagent QA' : 'Subagent Visual QA';
          let currentScriptForQa =
            typeof plan.scriptCode === 'string' ? plan.scriptCode : undefined;
          let appliedFixCount = 0;

          for (let round = 1; round <= maxRepairRounds; round++) {
            if (!viewportRef.current) break;
            await new Promise<void>((resolve) =>
              window.requestAnimationFrame(() =>
                window.requestAnimationFrame(() => window.setTimeout(resolve, 80))
              )
            );
            const diagnostics = [
              ...runSpatialIntegrityDiagnostics(nodesRef.current, (id) =>
                viewportRef.current?.getObject(id)
              ),
              ...runAnimationSanityDiagnostics(nodesRef.current, activeDurForQa, (id) =>
                viewportRef.current?.getObject(id)
              ),
            ].slice(0, 12);
            const hasDiagnosticWarn = diagnostics.some((d) => d.severity === 'warn');
            const shouldVerifyThisRound =
              round === 1
                ? isFreeTierRun
                  ? hasDiagnosticWarn
                  : Boolean(plan.scriptCode?.trim()) ||
                    (plan.spawnObjects?.length ?? 0) >= 1 ||
                    (plan.updateObjects?.length ?? 0) >= 1 ||
                    hasDiagnosticWarn
                : appliedFixCount > 0;

            if (!shouldVerifyThisRound) break;

            setAiLoadingPhase('verifying');
            setAiRepairStatus(
              round === 1
                ? `Subagent memeriksa hasil render (putaran 1/${maxRepairRounds})...`
                : `Subagent memverifikasi perbaikan (putaran ${round}/${maxRepairRounds})...`
            );
            try {
              const postViewportImg = isFreeTierRun
                ? undefined
                : await compressViewportSnapshotDataUrl(
                    await viewportRef.current.captureCompositedDataUrl(),
                    960,
                    0.76
                  );
              const extraViewportImages: AiViewportImagePayload[] = [];
              if (!isFreeTierRun) {
                for (const diagAngle of ['side_alt', 'top_iso'] as const) {
                  const angleRaw = await viewportRef.current
                    .captureDiagnosticAngleDataUrl(diagAngle)
                    .catch(() => null);
                  if (angleRaw) {
                    const angleImg = await compressViewportSnapshotDataUrl(angleRaw, 720, 0.68);
                    if (angleImg) extraViewportImages.push(angleImg);
                  }
                }
              }
              const postCtx = buildAiProjectSceneContext({
                projectTitle: currentProjectTitle,
                duration,
                currentTime,
                environmentPreset,
                screenPreview,
                cameraViewMode,
                activeWorkspace,
                studioMode,
                editSubMode,
                transformMode,
                compositingEnabled: compositingConfig.enabled,
                cursor3D,
                selectedId: selectedIdRef.current,
                selectedIds: selectedIdsRef.current,
                nodes: nodesRef.current,
                getObject: (id) => viewportRef.current?.getObject(id),
                sceneRoot: viewportRef.current.getAllSceneGroup(),
                storyboardScenes,
                activeStoryboardSceneId,
              });
              const verifyRes = await verifyAiScenePlan({
                prompt,
                sceneContext: postCtx,
                ...(postViewportImg ? { viewportImage: postViewportImg } : {}),
                ...(extraViewportImages.length > 0 ? { extraViewportImages } : {}),
                diagnostics,
                previousScriptCode: currentScriptForQa,
                repairRound: round,
                previousIssues: repairNotes.length > 0 ? repairNotes : undefined,
                ...(isFreeTierRun ? { preferFreeModel: true } : {}),
              });
              if (!verifyRes.ok && verifyRes.fixPlan) {
                setAiRepairStatus(
                  `Subagent menerapkan perbaikan otomatis (putaran ${round}/${maxRepairRounds})...`
                );
                const fixScope: AiActionScope =
                  verifyRes.fixPlan.mode === 'replace_scene' ? 'new_project' : 'current_project';
                applyAiScenePlan(verifyRes.fixPlan, fixScope);
                if (viewportRef.current) {
                  try {
                    const postHealHost = buildStudioScriptHost({
                      vp: viewportRef.current,
                      initialNodes: nodesRef.current,
                      selectedIds: selectedIdsRef.current,
                      cacheDeleted: cacheObjectForUndo,
                    });
                    executeStudioScript('kx.autoHeal({ silent: true });', postHealHost);
                  } catch {
                    // Non-blocking cleanup
                  }
                }
                if (typeof verifyRes.fixPlan.scriptCode === 'string' && verifyRes.fixPlan.scriptCode.trim()) {
                  currentScriptForQa = verifyRes.fixPlan.scriptCode;
                }
                appliedFixCount += 1;
                const noteText =
                  verifyRes.issueSummary?.trim() ||
                  verifyRes.fixPlan.reply?.trim() ||
                  'Posisi/proporsi dirapikan otomatis';
                repairNotes.push(`Putaran ${round}: ${noteText}`);
              } else {
                const stillHasWarnings = hasDiagnosticWarn || Boolean(verifyRes.hasRemainingDiagnostics);
                const okBadge = stillHasWarnings ? null : `${qaLabel} OK`;
                summary = [
                  summary,
                  appliedFixCount > 0
                    ? okBadge
                      ? `${qaLabel} diperbaiki ${appliedFixCount}× · OK`
                      : `${qaLabel} diperbaiki ${appliedFixCount}×`
                    : okBadge,
                ]
                  .filter(Boolean)
                  .join(' · ');
                break;
              }
            } catch (qaErr) {
              console.warn(`[AI Director Subagent R${round}] Dilewati:`, qaErr);
              break;
            }
          }

          if (appliedFixCount > 0 && !summary.includes('Subagent')) {
            summary = [summary, `${qaLabel} diperbaiki ${appliedFixCount}×`]
              .filter(Boolean)
              .join(' · ');
          }
        }

        let finalReplyText = plan.reply || 'Selesai diterapkan ke studio.';
        if (plan.mode !== 'chat_only' && viewportRef.current) {
          const finalChecks = [
            ...runSpatialIntegrityDiagnostics(nodesRef.current, (id) =>
              viewportRef.current?.getObject(id)
            ),
            ...runAnimationSanityDiagnostics(nodesRef.current, duration, (id) =>
              viewportRef.current?.getObject(id)
            ),
          ].filter((d) => d.severity === 'warn');
          const confirmedCount = nodesRef.current.length;
          if (plan.mode === 'replace_scene' && confirmedCount === 0) {
            finalReplyText = `${finalReplyText}\n\nCatatan mesin: Belum ada objek 3D yang berhasil terkonfirmasi di scene (0 objek).`;
            summary = [summary, '0 objek terkonfirmasi'].filter(Boolean).join(' · ');
          } else if (finalChecks.length > 0) {
            const topIssues = finalChecks
              .slice(0, 2)
              .map((d) => d.message)
              .join(' ');
            finalReplyText = `${finalReplyText}\n\nStatus verifikasi mesin (${confirmedCount} objek aktif, ${finalChecks.length} catatan tersisa): ${topIssues}`;
            summary = [summary, `${finalChecks.length} catatan spasial/topologi`]
              .filter(Boolean)
              .join(' · ');
          }
        }

        setAiMessages((prev) => [
          ...prev,
          {
            id: makeId('msg'),
            role: 'assistant',
            text: finalReplyText,
            summary: summary || undefined,
            modelUsed: planRes.modelUsed,
            usedFallback: planRes.usedFallback,
            referenceSources: planRes.referenceSources,
            importedModels: planRes.importedModels?.map((m) => ({
              id: m.id,
              name: m.name,
              url: m.url,
              format: m.format,
              defaultMaxDim: m.defaultMaxDim,
              clipCount: m.animationClips?.length ?? 0,
            })),
            repairNotes: repairNotes.length > 0 ? repairNotes : undefined,
            sourcePrompt: plan.mode !== 'chat_only' ? prompt : undefined,
            timestamp: Date.now(),
          },
        ]);
        if (planRes.usedFallback && planRes.modelUsed) {
          const label = formatAiModelLabel(planRes.modelUsed);
          showToast(
            summary
              ? `AI Studio (${label}): ${summary}`
              : `AI Studio beralih otomatis ke ${label}`
          );
        } else if (summary) {
          showToast(`AI Studio: ${summary}`);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat memanggil AI.';
        setAiMessages((prev) => [
          ...prev,
          {
            id: makeId('msg'),
            role: 'assistant',
            text: msg,
            error: true,
            retryPrompt: prompt,
            retryScope: effectiveScope,
            retryStyle: effectiveStyle,
            retryModelPreference: effectiveModelPref,
            retryAttempt: currentAttempt,
            timestamp: Date.now(),
          },
        ]);
        showToast('Permintaan AI gagal. Coba "Pakai AI Gratis" atau "Coba Lagi" di panel AI.');
      } finally {
        setAiLoading(false);
        setAiLoadingPhase('generating');
        setAiRepairStatus(null);
      }
    },
    [
      activeStoryboardSceneId,
      activeWorkspace,
      aiActionScope,
      aiGenerationStyle,
      aiSpecialty,
      aiMessages,
      aiModelPreference,
      aiVisualQaEnabled,
      aiPlanFirstEnabled,
      aiSearchRefEnabled,
      aiOnlineGlbEnabled,
      applyAiScenePlan,
      cameraViewMode,
      compositingConfig.enabled,
      currentProjectTitle,
      currentTime,
      cursor3D,
      duration,
      editSubMode,
      enqueueAiTtsVoiceovers,
      environmentPreset,
      screenPreview,
      showToast,
      storyboardScenes,
      studioMode,
      transformMode,
    ]
  );

  const handleManualSubagentRepair = useCallback(
    async (messageId: string, sourcePrompt: string, priorNotes: string[] = []) => {
      if (!viewportRef.current || aiLoading) return;
      setAiLoading(true);
      setAiLoadingPhase('verifying');
      const nextRound = priorNotes.length + 1;
      setAiRepairStatus(`Subagent memeriksa & memperbaiki ulang (putaran ${nextRound})...`);
      try {
        const isFreePref = aiModelPreference === 'free_alt';
        const diagnostics = [
          ...runSpatialIntegrityDiagnostics(nodesRef.current, (id) =>
            viewportRef.current?.getObject(id)
          ),
          ...runAnimationSanityDiagnostics(nodesRef.current, duration, (id) =>
            viewportRef.current?.getObject(id)
          ),
        ].slice(0, 12);

        const postViewportImg = isFreePref
          ? undefined
          : await compressViewportSnapshotDataUrl(
              await viewportRef.current.captureCompositedDataUrl(),
              960,
              0.76
            );
        const extraViewportImages: AiViewportImagePayload[] = [];
        if (!isFreePref) {
          for (const diagAngle of ['side_alt', 'top_iso'] as const) {
            const angleRaw = await viewportRef.current
              .captureDiagnosticAngleDataUrl(diagAngle)
              .catch(() => null);
            if (angleRaw) {
              const angleImg = await compressViewportSnapshotDataUrl(angleRaw, 720, 0.68);
              if (angleImg) extraViewportImages.push(angleImg);
            }
          }
        }
        const postCtx = buildAiProjectSceneContext({
          projectTitle: currentProjectTitle,
          duration,
          currentTime,
          environmentPreset,
          screenPreview,
          cameraViewMode,
          activeWorkspace,
          studioMode,
          editSubMode,
          transformMode,
          compositingEnabled: compositingConfig.enabled,
          cursor3D,
          selectedId: selectedIdRef.current,
          selectedIds: selectedIdsRef.current,
          nodes: nodesRef.current,
          getObject: (id) => viewportRef.current?.getObject(id),
          sceneRoot: viewportRef.current.getAllSceneGroup(),
          storyboardScenes,
          activeStoryboardSceneId,
        });

        const verifyRes = await verifyAiScenePlan({
          prompt: sourcePrompt,
          sceneContext: postCtx,
          ...(postViewportImg ? { viewportImage: postViewportImg } : {}),
          ...(extraViewportImages.length > 0 ? { extraViewportImages } : {}),
          diagnostics,
          repairRound: nextRound,
          previousIssues: priorNotes.length > 0 ? priorNotes : undefined,
          ...(isFreePref ? { preferFreeModel: true } : {}),
        });

        if (!verifyRes.ok && verifyRes.fixPlan) {
          const fixScope: AiActionScope =
            verifyRes.fixPlan.mode === 'replace_scene' ? 'new_project' : 'current_project';
          applyAiScenePlan(verifyRes.fixPlan, fixScope);
          if (viewportRef.current) {
            try {
              const healHost = buildStudioScriptHost({
                vp: viewportRef.current,
                initialNodes: nodesRef.current,
                selectedIds: selectedIdsRef.current,
                cacheDeleted: cacheObjectForUndo,
              });
              executeStudioScript('kx.autoHeal({ silent: true });', healHost);
            } catch {
              // Non-blocking
            }
          }
          const noteText =
            verifyRes.issueSummary?.trim() ||
            verifyRes.fixPlan.reply?.trim() ||
            'Scene diperbaiki ulang oleh Subagent';
          const nextNotes = [...priorNotes, `Putaran ${nextRound}: ${noteText}`];
          setAiMessages((prev) =>
            prev.map((m) =>
              m.id === messageId
                ? {
                    ...m,
                    repairNotes: nextNotes,
                    summary: [
                      m.summary?.replace(/\s*·\s*Subagent.*$/i, ''),
                      `Subagent diperbaiki ${nextNotes.length}×`,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  }
                : m
            )
          );
          showToast(`Subagent QA: ${noteText}`);
        } else {
          showToast('Subagent QA: Tidak ditemukan cacat besar tambahan.');
        }
      } catch {
        showToast('Subagent QA gagal memeriksa scene. Coba lagi.');
      } finally {
        setAiLoading(false);
        setAiLoadingPhase('generating');
        setAiRepairStatus(null);
      }
    },
    [
      activeStoryboardSceneId,
      activeWorkspace,
      aiLoading,
      aiModelPreference,
      applyAiScenePlan,
      cameraViewMode,
      compositingConfig.enabled,
      currentProjectTitle,
      currentTime,
      cursor3D,
      duration,
      editSubMode,
      environmentPreset,
      screenPreview,
      showToast,
      storyboardScenes,
      studioMode,
      transformMode,
    ]
  );

  const markNodeCustomGeometry = useCallback((id: string | null) => {
    if (!id) return;
    setNodes((prev) =>
      prev.map((n) => (n.id === id && !n.hasCustomGeometry ? { ...n, hasCustomGeometry: true } : n))
    );
  }, []);

  const buildCurrentProjectData = useCallback(
    (titleOverride?: string): KinetixProjectData => {
      const vp = viewportRef.current;
      const serializedNodes = nodes.map((meta) => {
        const isBanner = Boolean(meta.customBanner) || meta.assetKey === 'banner_2d';
        const isBundledGlb =
          meta.kind === 'imported' && meta.assetKey.startsWith('/models/') && !meta.hasCustomGeometry;
        const needsParts =
          !isBanner &&
          !isBundledGlb &&
          (meta.hasCustomGeometry ||
            meta.kind === 'custom_mesh' ||
            meta.kind === 'shape2d' ||
            meta.kind === 'imported');
        const obj = vp?.getObject(meta.id);
        return {
          meta,
          serializedParts: needsParts && obj ? serializeObjectParts(obj) : undefined,
        };
      });

      return {
        format: 'kinetix3d-project',
        version: 1,
        id: currentProjectId,
        title: (titleOverride ?? currentProjectTitle).trim() || 'Project Kinetix 3D',
        updatedAt: new Date().toISOString(),
        duration,
        cameraViewMode,
        environmentPreset,
        lightingConfig,
        effectsConfig,
        compositingConfig,
        showGrid,
        screenPreview,
        audioClips,
        subtitles,
        subtitleConfig,
        storyboardScenes: storyboardScenes.length > 0 ? storyboardScenes : undefined,
        activeStoryboardSceneId,
        nodes: serializedNodes,
      };
    },
    [
      nodes,
      currentProjectId,
      currentProjectTitle,
      duration,
      cameraViewMode,
      environmentPreset,
      lightingConfig,
      effectsConfig,
      compositingConfig,
      showGrid,
      screenPreview,
      audioClips,
      subtitles,
      subtitleConfig,
      storyboardScenes,
      activeStoryboardSceneId,
    ]
  );

  // =========================================================================
  // Multi-Scene Storyboard Helpers (Capture, Switch, Sequential Play, AI/TTS)
  // =========================================================================
  const serializeCurrentNodes = useCallback(() => {
    const vp = viewportRef.current;
    return nodes.map((meta) => {
      const isBanner = Boolean(meta.customBanner) || meta.assetKey === 'banner_2d';
      const isBundledGlb =
        meta.kind === 'imported' && meta.assetKey.startsWith('/models/') && !meta.hasCustomGeometry;
      const needsParts =
        !isBanner &&
        !isBundledGlb &&
        (meta.hasCustomGeometry ||
          meta.kind === 'custom_mesh' ||
          meta.kind === 'shape2d' ||
          meta.kind === 'imported');
      const obj = vp?.getObject(meta.id);
      return {
        meta,
        serializedParts: needsParts && obj ? serializeObjectParts(obj) : undefined,
      };
    });
  }, [nodes]);

  const loadStoryboardSceneIntoViewport = useCallback(
    (rec: StoryboardSceneRecord, autoPlay = true) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const loadSeq = ++sampleLoadSeqRef.current;
      vp.clearScene();
      resetSceneHistory();
      setStagedPoseNodeIds([]);
      setStagedMaterialNodeIds([]);

      const restoredNodes: SceneNodeMeta[] = [];
      const pendingGlbTasks: Array<{
        nodeId: string;
        assetUrl: string;
        assetName: string;
        targetMaxDim?: number;
      }> = [];
      let camId: string | null = null;

      rec.nodes.forEach((item) => {
        const obj = rebuildObjectFromProjectNode(
          item,
          plugins,
          webglCaps.isSoftwareGl,
          webglCaps.maxAniso
        );
        const m = item.meta;
        obj.position.set(m.position[0], m.position[1], m.position[2]);
        obj.rotation.set(m.rotation[0], m.rotation[1], m.rotation[2]);
        obj.scale.set(m.scale[0], m.scale[1], m.scale[2]);
        obj.visible = m.visible;
        if (m.kind === 'light') {
          syncLightObjectProps(obj, m);
        }
        vp.registerObject(m.id, obj);
        if (m.kind === 'imported' && m.assetKey.startsWith('/models/') && !m.hasCustomGeometry) {
          pendingGlbTasks.push({
            nodeId: m.id,
            assetUrl: m.assetKey,
            assetName: m.name,
            targetMaxDim: m.assetMaxDim,
          });
        }
        restoredNodes.push(m);
        if (m.kind === 'camera') camId = m.id;
      });

      const env: EnvironmentPreset = normalizeEnvironmentPreset(rec.environmentPreset, 'studio_dark');
      setNodes(restoredNodes);
      setSelectedId(restoredNodes[0]?.id || null);
      setEnvironmentPreset(env);
      setLightingConfig(sanitizeLightingConfig(rec.lightingConfig, env));
      setEffectsConfig(
        rec.effectsConfig
          ? { ...DEFAULT_EFFECTS_CONFIG, ...rec.effectsConfig }
          : { ...DEFAULT_EFFECTS_CONFIG }
      );
      setShowGrid(rec.showGrid);
      setDuration(rec.duration || 6);
      setCurrentTime(0);
      const nextLoadedAudio = Array.isArray(rec.audioClips) ? rec.audioClips : [];
      const nextLoadedSubs = Array.isArray(rec.subtitles) ? rec.subtitles : [];
      audioClipsRef.current = nextLoadedAudio;
      subtitlesRef.current = nextLoadedSubs;
      setAudioClips(nextLoadedAudio);
      setSubtitles(nextLoadedSubs);
      setSubtitleConfig(
        rec.subtitleConfig
          ? { ...DEFAULT_SUBTITLE_CONFIG, ...rec.subtitleConfig }
          : { ...DEFAULT_SUBTITLE_CONFIG }
      );
      setCameraViewMode(rec.cameraViewMode || (camId ? 'director' : 'orbit'));
      setActiveStoryboardSceneId(rec.id);
      setAudioSyncEpoch((e) => e + 1);
      setIsPlaying(autoPlay);
      if (pendingGlbTasks.length > 0 || !storyboardPlayingAll) {
        runProjectLoadProgress(
          loadSeq,
          rec.title || 'Scene Storyboard',
          restoredNodes.length,
          rec.duration || 6,
          pendingGlbTasks
        );
      }
    },
    [
      plugins,
      syncLightObjectProps,
      webglCaps.isSoftwareGl,
      webglCaps.maxAniso,
      storyboardPlayingAll,
      runProjectLoadProgress,
    ]
  );

  const syncActiveStoryboardScene = useCallback(
    (list?: StoryboardSceneRecord[]): StoryboardSceneRecord[] => {
      const baseList = list ?? storyboardScenes;
      if (!activeStoryboardSceneId) return baseList;
      const serialized = serializeCurrentNodes();
      const updated = baseList.map((sc) =>
        sc.id === activeStoryboardSceneId
          ? {
              ...sc,
              duration,
              cameraViewMode,
              environmentPreset,
              lightingConfig: { ...lightingConfig },
              effectsConfig: { ...effectsConfig },
              showGrid,
              nodes: serialized,
              audioClips: [...audioClipsRef.current],
              subtitles: [...subtitlesRef.current],
              subtitleConfig: { ...subtitleConfig },
              updatedAt: new Date().toISOString(),
            }
          : sc
      );
      setStoryboardScenes(updated);
      return updated;
    },
    [
      activeStoryboardSceneId,
      audioClips,
      cameraViewMode,
      duration,
      effectsConfig,
      environmentPreset,
      lightingConfig,
      serializeCurrentNodes,
      showGrid,
      storyboardScenes,
      subtitleConfig,
      subtitles,
    ]
  );

  const handleCaptureCurrentAsNewScene = useCallback(() => {
    const synced = syncActiveStoryboardScene();
    const newId = makeId('scene');
    const rec: StoryboardSceneRecord = {
      id: newId,
      title: `Scene ${synced.length + 1}`,
      duration,
      narrationScript: '',
      visualPrompt: '',
      cameraViewMode,
      environmentPreset,
      lightingConfig: { ...lightingConfig },
      effectsConfig: { ...effectsConfig },
      showGrid,
      nodes: serializeCurrentNodes(),
      audioClips: [...audioClips],
      subtitles: [...subtitles],
      subtitleConfig: { ...subtitleConfig },
      updatedAt: new Date().toISOString(),
    };
    setStoryboardScenes([...synced, rec]);
    setActiveStoryboardSceneId(newId);
    setActiveSampleId('custom_project');
    showToast(`"${rec.title}" ditambahkan ke Storyboard`);
  }, [
    audioClips,
    cameraViewMode,
    duration,
    effectsConfig,
    environmentPreset,
    lightingConfig,
    serializeCurrentNodes,
    showGrid,
    showToast,
    subtitleConfig,
    subtitles,
    syncActiveStoryboardScene,
  ]);

  const handleAddBlankStoryboardScene = useCallback(() => {
    const synced = syncActiveStoryboardScene();
    const newId = makeId('scene');
    const rec: StoryboardSceneRecord = {
      id: newId,
      title: `Scene ${synced.length + 1}`,
      duration: 6,
      narrationScript: '',
      visualPrompt: '',
      cameraViewMode: 'orbit',
      environmentPreset: 'studio_dark',
      lightingConfig: { ...LIGHTING_PRESETS.studio_dark },
      effectsConfig: { ...DEFAULT_EFFECTS_CONFIG },
      showGrid: true,
      nodes: [],
      audioClips: [],
      subtitles: [],
      subtitleConfig: { ...DEFAULT_SUBTITLE_CONFIG },
      updatedAt: new Date().toISOString(),
    };
    setStoryboardScenes([...synced, rec]);
    setActiveSampleId('custom_project');
    loadStoryboardSceneIntoViewport(rec, false);
    showToast(`Scene kosong "${rec.title}" dibuat`);
  }, [loadStoryboardSceneIntoViewport, showToast, syncActiveStoryboardScene]);

  const handleSelectStoryboardScene = useCallback(
    (id: string) => {
      if (id === activeStoryboardSceneId) return;
      setStoryboardPlayingAll(false);
      const synced = syncActiveStoryboardScene();
      const target = synced.find((s) => s.id === id);
      if (target) {
        loadStoryboardSceneIntoViewport(target, true);
        showToast(`Membuka ${target.title}`);
      }
    },
    [activeStoryboardSceneId, loadStoryboardSceneIntoViewport, showToast, syncActiveStoryboardScene]
  );

  const handleApplyGeneratedStoryboard = useCallback(
    (plan: GeneratedStoryboardPlan, switchToVertical: boolean) => {
      setStoryboardPlayingAll(false);
      const created: StoryboardSceneRecord[] = plan.scenes.map((s, idx) => {
        const env: EnvironmentPreset = s.environment || 'studio_dark';
        return {
          id: makeId(`sb${idx}`),
          title: s.title,
          duration: s.duration || 6,
          narrationScript: s.narrationScript || '',
          visualPrompt: s.visualPrompt || '',
          cameraViewMode: 'director',
          environmentPreset: env,
          lightingConfig: { ...LIGHTING_PRESETS[env] },
          effectsConfig: { ...DEFAULT_EFFECTS_CONFIG },
          showGrid: env === 'studio_dark' || env === 'studio_light',
          nodes: [],
          audioClips: [],
          subtitles: [],
          subtitleConfig: { ...DEFAULT_SUBTITLE_CONFIG },
          updatedAt: new Date().toISOString(),
        };
      });
      setCurrentProjectTitle(plan.projectTitle);
      setActiveSampleId('custom_project');
      setStoryboardScenes(created);
      if (switchToVertical) {
        setScreenPreview('social_9_16');
        setShowSafeZone(true);
      }
      if (created[0]) {
        loadStoryboardSceneIntoViewport(created[0], false);
      }
      showToast(`Storyboard "${plan.projectTitle}" (${created.length} scene) siap!`);
    },
    [loadStoryboardSceneIntoViewport, showToast]
  );

  const handleBuildManualStoryboard = useCallback(
    (opts: {
      projectTitle: string;
      drafts: Array<ManualStoryboardSceneDraft & { audioClip?: AudioClip }>;
      populateStarterStage: boolean;
    }) => {
      if (!opts.drafts || opts.drafts.length === 0) {
        showToast('Tulis minimal 1 babak cerita untuk membuat storyboard.');
        return;
      }
      setStoryboardPlayingAll(false);

      const created: StoryboardSceneRecord[] = opts.drafts.map((d, idx) => {
        const env: EnvironmentPreset = d.suggestedEnv || 'daylight_world';
        const sceneNodes: SerializedProjectNode[] = [];

        if (opts.populateStarterStage) {
          const dioramaDef = EXPLAINER_DIORAMAS.find((item) => item.id === d.suggestedDiorama);
          const dioramaGroup = buildExplainerDiorama(d.suggestedDiorama);
          const dioramaId = makeId(`sb${idx}_dio`);
          sceneNodes.push({
            meta: {
              id: dioramaId,
              name: dioramaDef?.label || 'Latar Cerita',
              kind: 'custom_mesh',
              assetKey: d.suggestedDiorama,
              visible: true,
              locked: false,
              position: [0, 0, 0],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
              material: { ...DEFAULT_MATERIAL_CONFIG, roughness: 0.6, metalness: 0.08 },
              hasCustomGeometry: true,
              keyframes: [],
            },
            serializedParts: serializeObjectParts(dioramaGroup),
          });

          const camBuilt = buildBuiltinObject(
            'director_camera',
            webglCaps.isSoftwareGl,
            webglCaps.maxAniso
          );
          const startPos: Vec3Tuple = idx % 2 === 0 ? [-2.2, 3.6, 9.2] : [2.4, 3.4, 9.0];
          const endPos: Vec3Tuple = idx % 2 === 0 ? [1.8, 3.2, 8.6] : [-1.8, 3.5, 8.8];
          const camId = makeId(`sb${idx}_cam`);
          sceneNodes.push({
            meta: {
              id: camId,
              name: 'Kamera Sutradara',
              kind: 'camera',
              assetKey: 'director_camera',
              visible: true,
              locked: false,
              position: startPos,
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
              material: camBuilt.defaultMat,
              cameraTarget: [0, 1.0, 0],
              cameraFov: 44,
              keyframes: [
                {
                  id: makeId('kf'),
                  time: 0,
                  position: startPos,
                  cameraTarget: [0, 1.0, 0],
                  cameraFov: 44,
                  easing: 'easeInOut',
                },
                {
                  id: makeId('kf'),
                  time: Math.max(2, d.duration || 6),
                  position: endPos,
                  cameraTarget: [0, 1.0, 0],
                  cameraFov: 42,
                  easing: 'easeInOut',
                },
              ],
            },
          });
        }

        return {
          id: makeId(`sb${idx}`),
          title: d.title,
          duration: d.duration || 6,
          narrationScript: d.narrationScript || '',
          visualPrompt: '',
          cameraViewMode: opts.populateStarterStage ? 'director' : 'orbit',
          environmentPreset: env,
          lightingConfig: { ...LIGHTING_PRESETS[env] },
          effectsConfig: { ...DEFAULT_EFFECTS_CONFIG },
          showGrid: env === 'studio_dark' || env === 'studio_light',
          nodes: sceneNodes,
          audioClips: d.audioClip ? [d.audioClip] : [],
          subtitles: d.cues,
          subtitleConfig: { ...DEFAULT_SUBTITLE_CONFIG, enabled: true },
          updatedAt: new Date().toISOString(),
        };
      });

      setCurrentProjectTitle(opts.projectTitle || 'Cerita Explainer');
      setActiveSampleId('custom_project');
      setStoryboardScenes(created);
      if (created[0]) {
        loadStoryboardSceneIntoViewport(created[0], false);
      }
      showToast(
        `Storyboard "${opts.projectTitle}" (${created.length} babak) siap${opts.populateStarterStage ? ' + Latar 3D!' : '!'}`
      );
    },
    [loadStoryboardSceneIntoViewport, showToast, webglCaps.isSoftwareGl, webglCaps.maxAniso]
  );

  const handleGenerateStoryboardScene3D = useCallback(
    async (id: string) => {
      const synced = syncActiveStoryboardScene();
      const target = synced.find((s) => s.id === id);
      const rawVisualPrompt = target?.visualPrompt.trim() ?? '';
      if (!target || !rawVisualPrompt) return;

      setStoryboardPlayingAll(false);
      if (id !== activeStoryboardSceneId) {
        loadStoryboardSceneIntoViewport(target, false);
      }

      const mergeClipsUnique = (primary: AudioClip[], secondary: AudioClip[]): AudioClip[] => {
        const seen = new Set<string>();
        const out: AudioClip[] = [];
        for (const clip of [...primary, ...secondary]) {
          if (!clip?.id || seen.has(clip.id)) continue;
          seen.add(clip.id);
          out.push(clip);
        }
        return out;
      };

      const savedAudio =
        id === activeStoryboardSceneId
          ? mergeClipsUnique(audioClipsRef.current, target.audioClips)
          : [...target.audioClips];
      const savedSubs =
        id === activeStoryboardSceneId && subtitlesRef.current.length > 0
          ? [...subtitlesRef.current]
          : [...target.subtitles];
      const savedSubCfg = { ...target.subtitleConfig };

      const maxAudioEnd = savedAudio.reduce(
        (max, c) => Math.max(max, (Number(c.startTime) || 0) + (Number(c.duration) || 0)),
        0
      );
      const minAudioDuration =
        maxAudioEnd > 0 ? Math.min(60, Math.max(2, Math.ceil(maxAudioEnd + 0.4))) : 0;
      const targetDuration = Math.max(target.duration || 6, minAudioDuration);

      setStoryboardBusySceneId(id);
      setStoryboardBusyAction('ai_3d');
      try {
        // Isolate scene context strictly to THIS storyboard scene so other scenes never bleed in
        const ctx = buildAiProjectSceneContext({
          projectTitle: target.title,
          duration: targetDuration,
          currentTime: 0,
          environmentPreset: target.environmentPreset,
          screenPreview,
          cameraViewMode: 'director',
          cursor3D: [0, 0, 0],
          selectedId: null,
          nodes: [],
        });

        const narrationNote = target.narrationScript.trim()
          ? `\nCatatan timing narasi audio saja (JANGAN mengganti objek/adegan dari Prompt Visual 3D di atas): "${target.narrationScript.trim().slice(0, 220)}"`
          : '';
        const fullPrompt = [
          `PROMPT VISUAL 3D WAJIB (bangun 100% sesuai instruksi ini — jangan mengganti topik, objek utama, aksi, atau latar):`,
          rawVisualPrompt,
          '',
          `Spesifikasi teknis scene storyboard "${target.title}":`,
          `- Durasi target: ${targetDuration} detik.`,
          `- Environment default: ${target.environmentPreset} (boleh disesuaikan hanya jika Prompt Visual 3D secara eksplisit meminta suasana berbeda).`,
          `- Wajib sertakan kamera dinamis (director_camera) dengan framing jelas menyorot subjek utama.`,
          `- JANGAN membuat ttsVoiceovers atau subtitles baru (voiceover & subtitle scene ini dikelola terpisah di Storyboard).`,
          narrationNote,
        ]
          .filter(Boolean)
          .join('\n');

        const planRes = await requestAiScenePlanWithMeta(
          fullPrompt,
          ctx,
          [],
          'new_project',
          aiGenerationStyle,
          undefined,
          aiModelPreference,
          aiPlanFirstEnabled,
          aiSearchRefEnabled,
          aiOnlineGlbEnabled ? 'auto' : 'off'
        );
        if (planRes.importedModels && planRes.importedModels.length > 0) {
          void handleRefreshGlbLibrary();
        }
        const plan = planRes.plan;

        applyAiScenePlan(plan, 'new_project', {
          preserveAudio: savedAudio.length > 0,
          preserveSubtitles: savedSubs.length > 0,
          preserveProjectTitle: true,
          seedAudioClips: savedAudio,
          seedSubtitles: savedSubs,
        });

        if (plan.mode !== 'chat_only' && viewportRef.current) {
          try {
            const healHost = buildStudioScriptHost({
              vp: viewportRef.current,
              initialNodes: nodesRef.current,
              selectedIds: selectedIdsRef.current,
              cacheDeleted: () => {},
            });
            executeStudioScript('kx.autoHeal({ silent: true });', healHost);
          } catch {
            // Non-blocking deterministic cleanup pass
          }
        }

        const planDur =
          typeof plan.duration === 'number' && Number.isFinite(plan.duration)
            ? Math.max(2, Math.min(60, Math.round(plan.duration)))
            : targetDuration;
        const resolvedDuration = Math.max(planDur, minAudioDuration);
        setDuration(resolvedDuration);

        const resolvedEnv: EnvironmentPreset =
          sanitizeEnvironment(plan.environment) ?? target.environmentPreset;
        const resolvedLighting: SceneLightingConfig = sanitizeEnvironment(plan.environment)
          ? sanitizeLightingConfig(plan.lighting, resolvedEnv)
          : plan.lighting && typeof plan.lighting === 'object'
          ? sanitizeLightingConfig({ ...target.lightingConfig, ...plan.lighting }, resolvedEnv)
          : target.lightingConfig;
        const baseEffects: SceneEffectsConfig = target.effectsConfig
          ? { ...DEFAULT_EFFECTS_CONFIG, ...target.effectsConfig }
          : { ...DEFAULT_EFFECTS_CONFIG };
        const resolvedEffects: SceneEffectsConfig =
          plan.effects && typeof plan.effects === 'object'
            ? { ...baseEffects, ...plan.effects }
            : baseEffects;
        const resolvedShowGrid =
          typeof plan.showGrid === 'boolean' ? plan.showGrid : target.showGrid;
        const hasDirectorCam = nodesRef.current.some((n) => n.kind === 'camera');
        const resolvedCamMode: CameraViewMode =
          plan.cameraViewMode === 'orbit'
            ? 'orbit'
            : hasDirectorCam
            ? 'director'
            : 'orbit';

        // Always keep existing voiceover & subtitles intact and resync audio playback engine
        if (savedAudio.length > 0) {
          setAudioClips((prev) => {
            const merged = mergeClipsUnique(savedAudio, prev);
            audioClipsRef.current = merged;
            return merged;
          });
          setAudioSyncEpoch((e) => e + 1);
        }
        if (savedSubs.length > 0) {
          subtitlesRef.current = savedSubs;
          setSubtitles(savedSubs);
          setSubtitleConfig(savedSubCfg);
        }
        setActiveStoryboardSceneId(id);

        // Sync snapshot after render flush using nodesRef (never nest setState inside setNodes)
        window.setTimeout(() => {
          const vp = viewportRef.current;
          if (!vp) return;
          const latestNodes = nodesRef.current;
          const ser = latestNodes.map((meta) => {
            const isBanner = Boolean(meta.customBanner) || meta.assetKey === 'banner_2d';
            const isBundledGlb =
              meta.kind === 'imported' &&
              meta.assetKey.startsWith('/models/') &&
              !meta.hasCustomGeometry;
            const needsParts =
              !isBanner &&
              !isBundledGlb &&
              (meta.hasCustomGeometry ||
                meta.kind === 'custom_mesh' ||
                meta.kind === 'shape2d' ||
                meta.kind === 'imported');
            const obj = vp.getObject(meta.id);
            return {
              meta,
              serializedParts: needsParts && obj ? serializeObjectParts(obj) : undefined,
            };
          });
          setStoryboardScenes((prev) =>
            prev.map((sc) => {
              if (sc.id !== id) return sc;
              const preservedAudio = mergeClipsUnique(
                savedAudio,
                mergeClipsUnique(sc.audioClips, audioClipsRef.current)
              );
              const preservedSubs =
                savedSubs.length > 0
                  ? savedSubs
                  : sc.subtitles.length > 0
                  ? sc.subtitles
                  : subtitlesRef.current;
              return {
                ...sc,
                duration: resolvedDuration,
                cameraViewMode: resolvedCamMode,
                environmentPreset: resolvedEnv,
                lightingConfig: { ...resolvedLighting },
                effectsConfig: { ...resolvedEffects },
                showGrid: resolvedShowGrid,
                nodes: ser,
                audioClips: preservedAudio,
                subtitles: [...preservedSubs],
                subtitleConfig: { ...savedSubCfg },
                updatedAt: new Date().toISOString(),
              };
            })
          );
        }, 120);

        showToast(`Scene 3D "${target.title}" berhasil dibuat AI!`);
      } catch (err: unknown) {
        // Restore voiceover & subtitles even if script execution failed mid-way
        if (savedAudio.length > 0) {
          audioClipsRef.current = savedAudio;
          setAudioClips(savedAudio);
          setAudioSyncEpoch((e) => e + 1);
        }
        if (savedSubs.length > 0) {
          subtitlesRef.current = savedSubs;
          setSubtitles(savedSubs);
          setSubtitleConfig(savedSubCfg);
        }
        const msg = err instanceof Error ? err.message : 'Gagal membuat scene 3D.';
        showToast(msg);
      } finally {
        setStoryboardBusySceneId(null);
        setStoryboardBusyAction(null);
      }
    },
    [
      activeStoryboardSceneId,
      aiGenerationStyle,
      aiModelPreference,
      aiPlanFirstEnabled,
      aiSearchRefEnabled,
      aiOnlineGlbEnabled,
      applyAiScenePlan,
      buildStudioScriptHost,
      loadStoryboardSceneIntoViewport,
      screenPreview,
      showToast,
      syncActiveStoryboardScene,
    ]
  );

  const handleGenerateStoryboardSceneVoiceover = useCallback(
    async (id: string, voice: string) => {
      const synced = syncActiveStoryboardScene();
      const target = synced.find((s) => s.id === id);
      const narrationText = target?.narrationScript.trim() ?? '';
      if (!target || !narrationText) return;

      setStoryboardPlayingAll(false);
      if (id !== activeStoryboardSceneId) {
        loadStoryboardSceneIntoViewport(target, false);
      }

      setStoryboardBusySceneId(id);
      setStoryboardBusyAction('tts');
      try {
        const ttsRes = await generateTtsAudio({
          provider: 'edge_free',
          voice,
          text: narrationText,
          rate: 1.0,
        });
        const clipDur = Math.max(0.5, Number(ttsRes.duration.toFixed(2)));
        const newClip: AudioClip = {
          id: makeId('vo'),
          name: `VO - ${target.title}`,
          kind: 'voiceover',
          dataUrl: ttsRes.dataUrl,
          startTime: 0,
          duration: clipDur,
          volume: 1.0,
          muted: false,
          provider: 'edge_free',
          voiceName: ttsRes.voice || voice,
          sourceText: narrationText,
        };
        const newCues = autoGenerateSubtitleCues(narrationText, 0, clipDur, makeId);
        const nextDur = Math.min(60, Math.max(target.duration, Math.ceil(clipDur + 0.4)));

        const baseClips =
          id === activeStoryboardSceneId && audioClipsRef.current.length > 0
            ? audioClipsRef.current
            : target.audioClips;
        const nonVoClips = baseClips.filter((c) => c.kind !== 'voiceover');
        const nextAudio = [...nonVoClips, newClip];

        audioClipsRef.current = nextAudio;
        subtitlesRef.current = newCues;
        setActiveStoryboardSceneId(id);
        setAudioClips(nextAudio);
        setSubtitles(newCues);
        setDuration(nextDur);
        setAudioSyncEpoch((e) => e + 1);
        setStoryboardScenes((prev) =>
          prev.map((sc) => {
            if (sc.id !== id) return sc;
            const latestNonVo = sc.audioClips.filter((c) => c.kind !== 'voiceover');
            const seen = new Set<string>(latestNonVo.map((c) => c.id));
            const mergedNonVo = [
              ...latestNonVo,
              ...nonVoClips.filter((c) => !seen.has(c.id)),
            ];
            return {
              ...sc,
              duration: Math.max(sc.duration || 0, nextDur),
              audioClips: [...mergedNonVo, newClip],
              subtitles: newCues,
              updatedAt: new Date().toISOString(),
            };
          })
        );
        showToast(`Voiceover & ${newCues.length} subtitle dibuat (${clipDur.toFixed(1)}s)`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal membuat voiceover TTS.';
        showToast(msg);
      } finally {
        setStoryboardBusySceneId(null);
        setStoryboardBusyAction(null);
      }
    },
    [
      activeStoryboardSceneId,
      loadStoryboardSceneIntoViewport,
      showToast,
      syncActiveStoryboardScene,
    ]
  );

  const handleRefreshGlbLibrary = useCallback(async () => {
    setGlbLibraryLoading(true);
    try {
      const list = await fetchGlbLibrary();
      setGlbLibraryItems(list);
    } catch (err) {
      console.warn('[GLB Library Refresh]', err);
    } finally {
      setGlbLibraryLoading(false);
    }
  }, []);

  useEffect(() => {
    void handleRefreshGlbLibrary();
  }, [handleRefreshGlbLibrary]);

  const getViewportObject = useCallback(
    (id: string) => viewportRef.current?.getObject(id),
    []
  );

  const handleSpawnLibraryGlb = useCallback(
    (item: UserGlbAssetRecord, clipName?: string) => {
      const vp = viewportRef.current;
      if (!vp) return;
      pushSceneHistory(`Tambah GLB: ${item.name}`, 0);
      const id = makeId('glb');
      const pos: Vec3Tuple = [...cursor3DRef.current];
      const maxDim = Math.max(0.1, Math.min(50, item.defaultMaxDim || 2.2));
      const hostGroup = new THREE.Group();
      hostGroup.position.set(pos[0], pos[1], pos[2]);
      vp.registerObject(id, hostGroup);

      const activeClipInit = clipName || item.animationClips[0]?.name;
      const newNode: SceneNodeMeta = {
        id,
        name: item.name,
        kind: 'imported',
        assetKey: item.url,
        visible: true,
        locked: false,
        position: pos,
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        material: { ...DEFAULT_MATERIAL_CONFIG },
        keyframes: [],
        assetMaxDim: maxDim,
        activeClip: activeClipInit,
        animationSpeed: 1,
      };
      const nextNodes = [...nodesRef.current, newNode];
      nodesRef.current = nextNodes;
      setNodes(nextNodes);
      setSelectedId(id);
      setSelectedIds([id]);
      setActiveSampleId('custom_project');
      setGlbLibraryOpen(false);
      showToast(`Memuat "${item.name}" ke scene...`);

      void importThreeAssetFromUrl(item.url, { targetMaxDim: maxDim })
        .then((res) => {
          const liveVp = viewportRef.current;
          if (!liveVp) return;
          const liveHost = liveVp.getObject(id);
          if (!liveHost) return;
          liveHost.add(res.object);
          if (res.clips.length > 0) {
            liveVp.setObjectAnimations(id, res.clips, { clipName: activeClipInit, speed: 1, loop: true });
            const clipNames = res.clips.map((c) => c.name || 'Animasi');
            const chosen =
              (activeClipInit
                ? clipNames.find((cn) => cn.toLowerCase() === activeClipInit.toLowerCase()) ??
                  clipNames.find((cn) => cn.toLowerCase().includes(activeClipInit.toLowerCase()))
                : undefined) ?? clipNames[0];
            nodesRef.current = nodesRef.current.map((n) =>
              n.id === id ? { ...n, animationClips: clipNames, activeClip: chosen } : n
            );
            setNodes(nodesRef.current);
            setIsPlaying(true);
            showToast(`"${item.name}" dimuat (animasi: ${chosen})`);
          } else if (item.category === 'character') {
            showToast(
              `"${item.name}" dimuat (statis) — klik "Auto-Rig Manusia" di Inspector agar bisa berjalan!`
            );
          } else {
            showToast(`"${item.name}" berhasil dimuat ke scene.`);
          }
          liveVp.requestRender();
        })
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : 'Gagal memuat file GLB.';
          showToast(msg);
        });
    },
    [pushSceneHistory, showToast]
  );

  const handleTogglePlayAllStoryboard = useCallback(() => {
    if (storyboardPlayingAll) {
      setStoryboardPlayingAll(false);
      setIsPlaying(false);
      return;
    }
    const synced = syncActiveStoryboardScene();
    if (synced.length === 0) return;
    setStoryboardPlayingAll(true);
    loadStoryboardSceneIntoViewport(synced[0], true);
    showToast(`Memutar Storyboard (${synced.length} scene berurutan)`);
  }, [loadStoryboardSceneIntoViewport, showToast, storyboardPlayingAll, syncActiveStoryboardScene]);

  // =========================================================================
  // Personal Reusable Asset Library (Save / Spawn / Export / Import)
  // =========================================================================
  const handleSaveNodeToLibrary = useCallback(
    (nodeId: string) => {
      const meta = nodes.find((n) => n.id === nodeId);
      const obj = viewportRef.current?.getObject(nodeId);
      if (!meta || !obj) return;
      const isBanner = Boolean(meta.customBanner) || meta.assetKey === 'banner_2d';
      const needsParts =
        !isBanner &&
        (meta.hasCustomGeometry ||
          meta.kind === 'custom_mesh' ||
          meta.kind === 'shape2d' ||
          meta.kind === 'imported');
      const serializedParts = needsParts ? serializeObjectParts(obj) : undefined;
      let meshCount = 0;
      obj.traverse((c) => {
        if ((c as THREE.Mesh).isMesh && !c.userData.isHelperMesh) meshCount += 1;
      });

      const cleanMeta: SceneNodeMeta = {
        ...meta,
        position: [0, 0, 0],
        keyframes: [],
      };
      const item: PersonalAssetItem = {
        format: 'kinetix3d-asset',
        version: 1,
        id: makeId('pa'),
        name: meta.name,
        savedAt: new Date().toISOString(),
        kindLabel: meta.kind === 'custom_mesh' ? 'Kustom 3D' : meta.kind,
        partCount: Math.max(1, serializedParts?.length ?? meshCount),
        node: {
          meta: cleanMeta,
          serializedParts,
        },
      };
      const res = savePersonalAsset(item);
      if (res.ok) {
        setPersonalAssets(res.items);
        showToast(`"${meta.name}" disimpan ke ★ Pustaka Saya!`);
      } else {
        showToast(res.error || 'Gagal menyimpan aset ke pustaka.');
      }
    },
    [nodes, showToast]
  );

  const handleSpawnPersonalAsset = useCallback(
    (item: PersonalAssetItem) => {
      const vp = viewportRef.current;
      if (!vp) return;
      pushSceneHistory('Tambah aset pribadi');
      const newId = makeId('paobj');
      const m = item.node.meta;
      const obj = rebuildObjectFromProjectNode(
        item.node,
        plugins,
        webglCaps.isSoftwareGl,
        webglCaps.maxAniso
      );
      const spawnPos: Vec3Tuple =
        m.kind === 'light'
          ? [cursor3D[0], Number((cursor3D[1] + 3.5).toFixed(2)), cursor3D[2]]
          : [...cursor3D];
      obj.position.set(spawnPos[0], spawnPos[1], spawnPos[2]);
      obj.rotation.set(m.rotation[0], m.rotation[1], m.rotation[2]);
      obj.scale.set(m.scale[0], m.scale[1], m.scale[2]);
      obj.visible = true;
      if (m.kind === 'light') {
        syncLightObjectProps(obj, m);
      }
      vp.registerObject(newId, obj);

      const nextNode: SceneNodeMeta = {
        ...m,
        id: newId,
        name: item.name,
        position: spawnPos,
        visible: true,
        locked: false,
        keyframes: [],
      };
      commitNodes((prev) => [...prev, nextNode]);
      applySelectionState([newId], newId);
      setCameraViewMode('orbit');
      setIsPlaying(false);
      window.setTimeout(() => viewportRef.current?.focusObject(newId), 40);
      showToast(`Aset "${item.name}" ditambahkan dari Pustaka Saya`);
    },
    [
      applySelectionState,
      commitNodes,
      cursor3D,
      plugins,
      pushSceneHistory,
      showToast,
      syncLightObjectProps,
      webglCaps.isSoftwareGl,
      webglCaps.maxAniso,
    ]
  );

  const handleImportPersonalAssetFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = parsePersonalAssetJson(text);
        const res = savePersonalAsset(parsed);
        if (res.ok) {
          setPersonalAssets(res.items);
          showToast(`Aset "${parsed.name}" diimpor ke ★ Pustaka Saya!`);
        } else {
          showToast(res.error || 'Gagal menyimpan aset impor.');
        }
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'File aset tidak valid.');
      }
    },
    [showToast]
  );

  const autoSaveActiveCustomProject = useCallback(() => {
    if (activeSampleId !== 'custom_project' || nodes.length === 0) return;
    const data = buildCurrentProjectData();
    const res = saveProjectToBrowserStorage(data);
    if (res.ok) {
      setSavedProjects(loadSavedProjectsList());
    }
  }, [activeSampleId, nodes.length, buildCurrentProjectData]);

  const handleCreateNewProject = useCallback(
    (title: string, withStudioRig: boolean) => {
      const vp = viewportRef.current;
      if (!vp) return;
      ++sampleLoadSeqRef.current;
      dismissProjectLoading();
      vp.clearScene();
      resetSceneHistory();
      setStagedPoseNodeIds([]);
      setStagedMaterialNodeIds([]);

      const nextNodes: SceneNodeMeta[] = [];
      let nextSelected: string | null = null;

      if (withStudioRig) {
        const plinthBuilt = buildBuiltinObject('stage_plinth', webglCaps.isSoftwareGl, webglCaps.maxAniso);
        const plinthId = makeId('obj');
        vp.registerObject(plinthId, plinthBuilt.object);
        nextNodes.push({
          id: plinthId,
          name: 'Panggung Studio',
          kind: 'realistic',
          assetKey: 'stage_plinth',
          visible: true,
          locked: false,
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          material: plinthBuilt.defaultMat,
          keyframes: [],
        });

        const camBuilt = buildBuiltinObject('director_camera', webglCaps.isSoftwareGl, webglCaps.maxAniso);
        const camId = makeId('cam');
        camBuilt.object.position.set(0, 1.8, 5.4);
        vp.registerObject(camId, camBuilt.object);
        nextNodes.push({
          id: camId,
          name: 'Kamera Dinamis Utama',
          kind: 'camera',
          assetKey: 'director_camera',
          visible: true,
          locked: false,
          position: [0, 1.8, 5.4],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          material: camBuilt.defaultMat,
          cameraTarget: [0, 0.9, 0],
          cameraFov: 44,
          keyframes: [
            {
              id: makeId('kf'),
              time: 0,
              position: [0, 1.8, 5.4],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
              cameraTarget: [0, 0.9, 0],
              cameraFov: 44,
              easing: 'easeInOut',
            },
            {
              id: makeId('kf'),
              time: 4,
              position: [4.2, 2.2, 3.2],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
              cameraTarget: [0, 0.9, 0],
              cameraFov: 38,
              easing: 'easeInOut',
            },
            {
              id: makeId('kf'),
              time: 8,
              position: [-3.8, 1.7, 4.0],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
              cameraTarget: [0, 0.9, 0],
              cameraFov: 44,
              easing: 'easeInOut',
            },
          ],
        });
        nextSelected = plinthId;
      }

      setNodes(nextNodes);
      setSelectedId(nextSelected);
      setCurrentProjectId(makeId('proj'));
      setCurrentProjectTitle(title);
      setActiveSampleId('custom_project');
      setEnvironmentPreset('studio_dark');
      setLightingConfig({ ...LIGHTING_PRESETS.studio_dark });
      setShowGrid(true);
      setStudioMode('animate');
      setSelectedFaceIndices([]);
      setSelectedVertexIds([]);
      setPolyDrawPoints([]);
      setDuration(8);
      setCurrentTime(0);
      setAudioClips([]);
      setSubtitles([]);
      setSubtitleConfig({ ...DEFAULT_SUBTITLE_CONFIG });
      setEffectsConfig({ ...DEFAULT_EFFECTS_CONFIG });
      setStoryboardScenes([]);
      setActiveStoryboardSceneId(null);
      setStoryboardPlayingAll(false);
      setCameraViewMode(withStudioRig ? 'director' : 'orbit');
      setIsPlaying(withStudioRig);
      showToast(`Project baru "${title}" siap digunakan`);
    },
    [webglCaps, showToast, dismissProjectLoading]
  );

  const handleSaveToBrowser = useCallback(
    (title: string) => {
      const data = buildCurrentProjectData(title);
      const res = saveProjectToBrowserStorage(data);
      if (res.ok) {
        setSavedProjects(loadSavedProjectsList());
        setCurrentProjectTitle(data.title);
        setActiveSampleId('custom_project');
        showToast(`Project "${data.title}" disimpan di browser!`);
      } else {
        showToast(res.error || 'Gagal menyimpan project.');
      }
    },
    [buildCurrentProjectData, showToast]
  );

  const handleDownloadProjectFile = useCallback(
    (title: string) => {
      const data = buildCurrentProjectData(title);
      setCurrentProjectTitle(data.title);
      downloadProjectJson(data);
      showToast(`File "${data.title}.kinetix3d.json" diunduh!`);
    },
    [buildCurrentProjectData, showToast]
  );

  const handleDownloadProjectZip = useCallback(
    async (title: string) => {
      const data = buildCurrentProjectData(title);
      setCurrentProjectTitle(data.title);
      await exportProjectZipBundle(data);
      showToast(`Bundel "${data.title}.kinetix3d.zip" diunduh!`);
    },
    [buildCurrentProjectData, showToast]
  );

  const handleLoadProjectData = useCallback(
    (
      data: KinetixProjectData,
      opts?: {
        autoPlay?: boolean;
        restoreSampleId?: string;
        restoreWorkspace?: BlenderWorkspaceId;
        restoreStudioMode?: StudioMode;
        restoreTime?: number;
        restoreSelectedId?: string | null;
        restoreShowMotionPath?: boolean;
        restoreShowSafeZone?: boolean;
        quietToast?: boolean;
      }
    ) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const loadSeq = ++sampleLoadSeqRef.current;
      vp.clearScene();
      setStagedPoseNodeIds([]);
      setStagedMaterialNodeIds([]);
      resetSceneHistory();

      const restoredNodes: SceneNodeMeta[] = [];
      const pendingGlbTasks: Array<{
        nodeId: string;
        assetUrl: string;
        assetName: string;
        targetMaxDim?: number;
      }> = [];
      let camId: string | null = null;

      data.nodes.forEach((item) => {
        const obj = rebuildObjectFromProjectNode(
          item,
          plugins,
          webglCaps.isSoftwareGl,
          webglCaps.maxAniso
        );
        const m = item.meta;
        obj.position.set(m.position[0], m.position[1], m.position[2]);
        obj.rotation.set(m.rotation[0], m.rotation[1], m.rotation[2]);
        obj.scale.set(m.scale[0], m.scale[1], m.scale[2]);
        obj.visible = m.visible;
        if (m.kind === 'light') {
          obj.traverse((c) => {
            if ((c as THREE.Light).isLight) {
              const l = c as THREE.Light;
              if (m.lightColor) l.color.set(m.lightColor);
              if (m.lightIntensity !== undefined) l.intensity = m.lightIntensity;
              if ('distance' in l && m.lightDistance !== undefined) {
                (l as THREE.PointLight | THREE.SpotLight).distance = m.lightDistance;
              }
              if ('angle' in l && m.lightAngle !== undefined) {
                (l as THREE.SpotLight).angle = THREE.MathUtils.degToRad(m.lightAngle);
              }
              if ('penumbra' in l && m.lightPenumbra !== undefined) {
                (l as THREE.SpotLight).penumbra = m.lightPenumbra;
              }
              if ('castShadow' in l && m.lightCastShadow !== undefined) {
                l.castShadow = !webglCaps.isSoftwareGl && m.lightCastShadow;
              }
            } else if ((c as THREE.Mesh).isMesh && m.lightColor) {
              const bm = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
              if (bm && bm.isMeshBasicMaterial) bm.color.set(m.lightColor);
            }
          });
        }
        vp.registerObject(m.id, obj);
        if (m.kind === 'imported' && m.assetKey.startsWith('/models/') && !m.hasCustomGeometry) {
          pendingGlbTasks.push({
            nodeId: m.id,
            assetUrl: m.assetKey,
            assetName: m.name,
            targetMaxDim: m.assetMaxDim,
          });
        }
        restoredNodes.push(m);
        if (m.kind === 'camera') camId = m.id;
      });

      const restoredIdSet = new Set(restoredNodes.map((n) => n.id));
      restoredNodes.forEach((m) => {
        if (m.parentId && restoredIdSet.has(m.parentId)) {
          vp.setObjectParent(m.id, m.parentId, false, m.parentSocket);
        }
      });

      const nextSelected =
        opts?.restoreSelectedId && restoredIdSet.has(opts.restoreSelectedId)
          ? opts.restoreSelectedId
          : restoredNodes[0]?.id || null;
      const nextSampleId: SampleProjectId =
        opts?.restoreSampleId &&
        opts.restoreSampleId !== 'custom_project' &&
        SAMPLE_PROJECTS.some((p) => p.id === opts.restoreSampleId)
          ? (opts.restoreSampleId as SampleProjectId)
          : 'custom_project';
      const targetDur = data.duration || 8;
      const targetTime =
        typeof opts?.restoreTime === 'number' && Number.isFinite(opts.restoreTime)
          ? Math.max(0, Math.min(targetDur, opts.restoreTime))
          : 0;

      setNodes(restoredNodes);
      setSelectedId(nextSelected);
      setCurrentProjectId(data.id || makeId('proj'));
      setCurrentProjectTitle(data.title);
      const restoredEnv: EnvironmentPreset = normalizeEnvironmentPreset(data.environmentPreset, 'studio_dark');
      setActiveSampleId(nextSampleId);
      setEnvironmentPreset(restoredEnv);
      setLightingConfig(sanitizeLightingConfig(data.lightingConfig, restoredEnv));
      setShowGrid(
        typeof data.showGrid === 'boolean'
          ? data.showGrid
          : restoredEnv === 'studio_dark' || restoredEnv === 'studio_light'
      );
      if (typeof opts?.restoreShowMotionPath === 'boolean') {
        setShowMotionPath(opts.restoreShowMotionPath);
      }
      if (typeof opts?.restoreShowSafeZone === 'boolean') {
        setShowSafeZone(opts.restoreShowSafeZone);
      }
      if (data.screenPreview) {
        setScreenPreview(data.screenPreview);
      }
      if (opts?.restoreWorkspace) {
        setActiveWorkspace(opts.restoreWorkspace);
      }
      setStudioMode(opts?.restoreStudioMode ?? 'animate');
      setSelectedFaceIndices([]);
      setSelectedVertexIds([]);
      setDuration(targetDur);
      setCurrentTime(targetTime);
      setAudioClips(Array.isArray(data.audioClips) ? data.audioClips : []);
      setSubtitles(Array.isArray(data.subtitles) ? data.subtitles : []);
      setSubtitleConfig(
        data.subtitleConfig
          ? { ...DEFAULT_SUBTITLE_CONFIG, ...data.subtitleConfig }
          : { ...DEFAULT_SUBTITLE_CONFIG }
      );
      setEffectsConfig(
        data.effectsConfig
          ? { ...DEFAULT_EFFECTS_CONFIG, ...data.effectsConfig }
          : { ...DEFAULT_EFFECTS_CONFIG }
      );
      setCompositingConfig(
        data.compositingConfig
          ? { ...DEFAULT_COMPOSITING_CONFIG, ...data.compositingConfig }
          : { ...DEFAULT_COMPOSITING_CONFIG }
      );
      setStoryboardScenes(Array.isArray(data.storyboardScenes) ? data.storyboardScenes : []);
      setActiveStoryboardSceneId(data.activeStoryboardSceneId ?? null);
      setStoryboardPlayingAll(false);
      setCameraViewMode(data.cameraViewMode || (camId ? 'director' : 'orbit'));
      setIsPlaying(opts?.autoPlay ?? true);
      if (!(opts?.quietToast && restoredNodes.length === 0)) {
        runProjectLoadProgress(
          loadSeq,
          data.title,
          restoredNodes.length,
          targetDur,
          pendingGlbTasks
        );
      }
      showToast(
        opts?.quietToast
          ? `Melanjutkan project "${data.title}"`
          : `Project "${data.title}" berhasil dimuat!`
      );
    },
    [plugins, webglCaps, showToast, runProjectLoadProgress]
  );

  const handleDeleteSavedProject = useCallback(
    (id: string) => {
      setSavedProjects(deleteProjectFromBrowserStorage(id));
      showToast('Project tersimpan dihapus');
    },
    [showToast]
  );

  // Start on a clean empty workspace on initial load (user can spawn assets, use AI Director, or open a saved/sample project)

  // Sync plugins to localStorage
  useEffect(() => {
    saveStoredPlugins(plugins);
  }, [plugins]);

  const selectedNode = nodes.find((n) => n.id === selectedId) || null;

  useEffect(() => {
    const sel = nodesRef.current.find((n) => n.id === selectedId);
    if (sel?.geometryNodesConfig) {
      setGeometryNodesConfig({
        ...DEFAULT_GEOMETRY_NODES_CONFIG,
        ...sel.geometryNodesConfig,
      });
    }
  }, [selectedId]);
  const inspectorSelectedNode = React.useMemo(() => {
    if (!selectedNode || studioMode !== 'animate' || selectedNode.keyframes.length === 0) {
      return selectedNode;
    }
    const isStagedPose = stagedPoseNodeIds.includes(selectedNode.id);
    const isStagedMat = stagedMaterialNodeIds.includes(selectedNode.id);
    if (isStagedPose && isStagedMat) {
      return selectedNode;
    }
    const ev = evaluateNodeAtTime(selectedNode, currentTime);
    const preserveMultiPartColor =
      selectedNode.kind === 'realistic' ||
      selectedNode.assetKey === 'callout_3d' ||
      selectedNode.assetKey === 'counter_3d' ||
      selectedNode.assetKey === 'flow_arrow_3d' ||
      selectedNode.assetKey === 'pie_chart_3d';
    const nextMaterial =
      !isStagedMat && ev.hasMaterialTrack
        ? {
            ...selectedNode.material,
            opacity: ev.opacity ?? selectedNode.material.opacity,
            emissiveIntensity: ev.emissiveIntensity ?? selectedNode.material.emissiveIntensity,
            color: !preserveMultiPartColor && ev.color ? ev.color : selectedNode.material.color,
          }
        : selectedNode.material;
    return {
      ...selectedNode,
      position: isStagedPose ? selectedNode.position : ev.position,
      rotation: isStagedPose ? selectedNode.rotation : ev.rotation,
      scale: isStagedPose ? selectedNode.scale : ev.scale,
      cameraTarget: isStagedPose
        ? selectedNode.cameraTarget
        : (ev.cameraTarget ?? selectedNode.cameraTarget),
      cameraFov: isStagedPose
        ? selectedNode.cameraFov
        : (ev.cameraFov ?? selectedNode.cameraFov),
      material: nextMaterial,
    };
  }, [selectedNode, studioMode, stagedPoseNodeIds, stagedMaterialNodeIds, currentTime]);

  // Insert / Update keyframe helper
  const insertKeyframeAt = useCallback(
    (nodeId: string, time: number, pos?: Vec3Tuple, rot?: Vec3Tuple, scl?: Vec3Tuple) => {
      const snappedT = Number(Math.max(0, Math.min(duration, time)).toFixed(2));
      const isStaged = stagedPoseNodeIdsRef.current.includes(nodeId);
      const isStagedMat = stagedMaterialNodeIdsRef.current.includes(nodeId);
      setStagedPoseNodeIds((prev) =>
        prev.includes(nodeId) ? prev.filter((x) => x !== nodeId) : prev
      );
      setStagedMaterialNodeIds((prev) =>
        prev.includes(nodeId) ? prev.filter((x) => x !== nodeId) : prev
      );
      setNodes((prev) =>
        prev.map((n) => {
          if (n.id !== nodeId) return n;
          const needsEval =
            n.keyframes.length > 0 && ((!pos && !rot && !scl && !isStaged) || !isStagedMat);
          const ev = needsEval ? evaluateNodeAtTime(n, snappedT) : null;
          const p = pos || (!isStaged ? ev?.position : undefined) || n.position;
          const r = rot || (!isStaged ? ev?.rotation : undefined) || n.rotation;
          const s = scl || (!isStaged ? ev?.scale : undefined) || n.scale;
          const camTarget =
            n.kind === 'camera'
              ? ((!isStaged ? ev?.cameraTarget : undefined) ?? n.cameraTarget)
              : undefined;
          const camFov =
            n.kind === 'camera'
              ? ((!isStaged ? ev?.cameraFov : undefined) ?? n.cameraFov)
              : undefined;
          const isWidgetOrRich =
            n.kind === 'camera' ||
            n.kind === 'light' ||
            n.kind === 'group' ||
            n.assetKey === 'callout_3d' ||
            n.assetKey === 'counter_3d' ||
            n.assetKey === 'flow_arrow_3d' ||
            n.assetKey === 'pie_chart_3d';
          const matFields = isWidgetOrRich
            ? {}
            : {
                opacity:
                  !isStagedMat && ev?.hasMaterialTrack && ev.opacity !== undefined
                    ? ev.opacity
                    : n.material.opacity,
                emissiveIntensity:
                  !isStagedMat && ev?.hasMaterialTrack && ev.emissiveIntensity !== undefined
                    ? ev.emissiveIntensity
                    : n.material.emissiveIntensity,
                color:
                  n.kind !== 'realistic'
                    ? !isStagedMat && ev?.hasMaterialTrack && ev.color
                      ? ev.color
                      : n.material.color
                    : undefined,
              };
          const existingIdx = n.keyframes.findIndex((k) => Math.abs(k.time - snappedT) < 0.04);
          if (existingIdx >= 0) {
            const copy = [...n.keyframes];
            copy[existingIdx] = {
              ...copy[existingIdx],
              position: p,
              rotation: r,
              scale: s,
              ...matFields,
              cameraTarget: camTarget,
              cameraFov: camFov,
            };
            return { ...n, keyframes: copy };
          }
          const kf: Keyframe = {
            id: makeId('kf'),
            time: snappedT,
            position: p,
            rotation: r,
            scale: s,
            ...matFields,
            cameraTarget: camTarget,
            cameraFov: camFov,
            easing: 'easeInOut',
          };
          return { ...n, keyframes: [...n.keyframes, kf].sort((a, b) => a.time - b.time) };
        })
      );
    },
    [duration]
  );

  // Keep selectedIds synced with single-select callers and prune removed nodes
  useEffect(() => {
    if (multiSelectSyncSkipRef.current) {
      multiSelectSyncSkipRef.current = false;
      return;
    }
    if (!selectedId) {
      setSelectedIds((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    setSelectedIds((prev) => (prev.includes(selectedId) ? prev : [selectedId]));
    lastSelectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    const valid = new Set(nodes.map((n) => n.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [nodes]);

  useEffect(() => {
    if (!selectedId || studioMode !== 'animate') {
      setPickLookAtSurfaceMode(false);
    }
  }, [selectedId, studioMode]);

  const handleSelectNode = useCallback(
    (id: string | null, opts?: { toggle?: boolean; range?: boolean }) => {
      const toggle = Boolean(opts?.toggle);
      const range = Boolean(opts?.range);
      setSelectedFaceIndices([]);
      setSelectedVertexIds([]);

      if (id === null) {
        if (!toggle) {
          applySelectionState([], null);
        }
        return;
      }

      if (range && nodes.length > 0) {
        // Compute visual DFS Outliner order so Shift+Click matches what user sees in Scene tree
        const nodeIdSet = new Set(nodes.map((n) => n.id));
        const childrenByParent = new Map<string, SceneNodeMeta[]>();
        const rootNodes: SceneNodeMeta[] = [];
        for (const n of nodes) {
          if (n.parentId && nodeIdSet.has(n.parentId) && n.parentId !== n.id) {
            const arr = childrenByParent.get(n.parentId) ?? [];
            arr.push(n);
            childrenByParent.set(n.parentId, arr);
          } else {
            rootNodes.push(n);
          }
        }
        const visualOrderIds: string[] = [];
        const visitedTree = new Set<string>();
        const pushDfs = (node: SceneNodeMeta) => {
          if (visitedTree.has(node.id)) return;
          visitedTree.add(node.id);
          visualOrderIds.push(node.id);
          for (const child of childrenByParent.get(node.id) ?? []) {
            pushDfs(child);
          }
        };
        for (const root of rootNodes) pushDfs(root);

        const anchor = lastSelectedIdRef.current ?? selectedIdRef.current;
        const aIdx = anchor ? visualOrderIds.indexOf(anchor) : -1;
        const bIdx = visualOrderIds.indexOf(id);
        if (aIdx >= 0 && bIdx >= 0) {
          const [start, end] = aIdx <= bIdx ? [aIdx, bIdx] : [bIdx, aIdx];
          const rangeIds = visualOrderIds.slice(start, end + 1);
          multiSelectSyncSkipRef.current = id !== selectedIdRef.current;
          setSelectedIds(rangeIds);
          setSelectedId(id);
          return;
        }
      }

      if (toggle) {
        const prev = selectedIdsRef.current;
        const exists = prev.includes(id);
        const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
        const nextPrimary = exists ? next[next.length - 1] ?? null : id;
        multiSelectSyncSkipRef.current = nextPrimary !== selectedIdRef.current;
        setSelectedIds(next);
        setSelectedId(nextPrimary);
        if (!exists) lastSelectedIdRef.current = id;
        return;
      }

      applySelectionState([id], id);
    },
    [nodes, applySelectionState]
  );

  const handleSelectAllNodes = useCallback(() => {
    if (nodes.length === 0) return;
    const allIds = nodes.map((n) => n.id);
    const primary = selectedId && allIds.includes(selectedId) ? selectedId : allIds[0];
    applySelectionState(allIds, primary);
    showToast(`${allIds.length} objek dipilih`);
  }, [nodes, selectedId, applySelectionState, showToast]);

  const handleSelectNodes = useCallback(
    (hitIds: string[], mode: MarqueeSelectMode) => {
      setSelectedFaceIndices([]);
      setSelectedVertexIds([]);
      const merged = mergeMultiSelectIds(selectedIdsRef.current, hitIds, mode);
      const nextPrimary =
        merged.length === 0
          ? null
          : selectedIdRef.current && merged.includes(selectedIdRef.current)
          ? selectedIdRef.current
          : merged[merged.length - 1];
      applySelectionState(merged, nextPrimary);
      if (merged.length >= 2) {
        showToast(`${merged.length} objek dipilih`);
      }
    },
    [applySelectionState, showToast]
  );

  const handleClearSelection = useCallback(() => {
    applySelectionState([], null);
  }, [applySelectionState]);

  const cacheObjectForUndo = useCallback((id: string) => {
    const obj = viewportRef.current?.getObject(id);
    if (!obj) return;
    const cache = deletedObjectCacheRef.current;
    cache.set(id, obj);
    if (cache.size > 120) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }
  }, []);

  const diffMaterialConfig = (
    prevMat: StudioMaterialConfig | undefined,
    nextMat: StudioMaterialConfig
  ): Partial<StudioMaterialConfig> | null => {
    if (!prevMat) return { ...nextMat };
    const patch: Partial<StudioMaterialConfig> = {};
    let changed = false;
    const keys: Array<keyof StudioMaterialConfig> = [
      'color',
      'roughness',
      'metalness',
      'clearcoat',
      'transmission',
      'opacity',
      'emissive',
      'emissiveIntensity',
      'wireframe',
      'flatShading',
      'doubleSided',
      'texturePreset',
      'uvRepeatX',
      'uvRepeatY',
      'uvOffsetX',
      'uvOffsetY',
      'uvRotationDeg',
      'bumpScale',
      'uvAutoScale',
      'subsurface',
      'subsurfaceColor',
      'sheen',
      'celShading',
      'celBands',
      'celRim',
      'outlineWidth',
      'outlineColor',
    ];
    for (const k of keys) {
      if (prevMat[k] !== nextMat[k]) {
        (patch as Record<string, unknown>)[k] = nextMat[k];
        changed = true;
      }
    }
    return changed ? patch : null;
  };

  const applySceneSnapshot = useCallback(
    (snap: SceneHistorySnapshot) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const nextStagedPose = snap.stagedPoseNodeIds ? [...snap.stagedPoseNodeIds] : [];
      const nextStagedMat = snap.stagedMaterialNodeIds ? [...snap.stagedMaterialNodeIds] : [];
      stagedPoseHistoryRef.current = nextStagedPose;
      stagedPoseNodeIdsRef.current = nextStagedPose;
      stagedMaterialHistoryRef.current = nextStagedMat;
      stagedMaterialNodeIdsRef.current = nextStagedMat;
      setStagedPoseNodeIds(nextStagedPose);
      setStagedMaterialNodeIds(nextStagedMat);
      setSelectedFaceIndices([]);
      setSelectedVertexIds([]);

      const prevById = new Map(nodesRef.current.map((n) => [n.id, n]));
      const targetById = new Map(snap.nodes.map((n) => [n.id, n]));
      const keptLiveIds = new Set<string>();
      const restoredFromLiveRefIds = new Set<string>();

      // Cache & remove objects absent from snapshot OR replaced with a different Object3D instance (e.g. Split/Flatten/Join)
      for (const cur of nodesRef.current) {
        const target = targetById.get(cur.id);
        const liveObj = vp.getObject(cur.id);
        const snapRef = snap.objectRefs?.get(cur.id);
        const needsRemovalOrSwap =
          !target ||
          (snapRef !== undefined && liveObj !== snapRef.object) ||
          (snapRef === undefined &&
            (cur.kind !== target.kind || cur.assetKey !== target.assetKey));
        if (needsRemovalOrSwap) {
          cacheObjectForUndo(cur.id);
          vp.removeObject(cur.id);
        } else if (liveObj) {
          keptLiveIds.add(cur.id);
        }
      }

      // Restore missing or swapped objects from snapshot objectRefs -> cache -> Group -> rebuild fallback
      for (const n of snap.nodes) {
        if (!vp.getObject(n.id)) {
          const snapRef = snap.objectRefs?.get(n.id);
          if (snapRef) {
            vp.registerObject(n.id, snapRef.object, snapRef.clips);
            if (
              snapRef.clips &&
              snapRef.clips.length > 0 &&
              (n.activeClip || n.animationSpeed !== undefined)
            ) {
              vp.updateObjectClipPlayback(n.id, {
                clipName: n.activeClip,
                speed: n.animationSpeed ?? 1,
                loop: true,
              });
            }
            restoredFromLiveRefIds.add(n.id);
          } else {
            const cached = deletedObjectCacheRef.current.get(n.id);
            if (cached) {
              vp.registerObject(n.id, cached);
              deletedObjectCacheRef.current.delete(n.id);
              restoredFromLiveRefIds.add(n.id);
            } else if (n.kind === 'group') {
              const g = new THREE.Group();
              g.name = n.name || 'Grup';
              vp.registerObject(n.id, g);
              restoredFromLiveRefIds.add(n.id);
            } else {
              const rebuilt = rebuildObjectFromProjectNode(
                { meta: n },
                plugins,
                webglCaps.isSoftwareGl,
                webglCaps.maxAniso
              );
              vp.registerObject(n.id, rebuilt);
            }
          }
        }
      }

      // Restore parent-child hierarchy first (local transforms preserved)
      for (const n of snap.nodes) {
        vp.setObjectParent(n.id, n.parentId ?? null, false, n.parentSocket);
      }

      // Apply transforms, visibility, lights, and only changed/rebuilt materials (never strip existing textures)
      for (const n of snap.nodes) {
        const obj = vp.getObject(n.id);
        if (!obj) continue;
        obj.position.set(n.position[0], n.position[1], n.position[2]);
        obj.rotation.set(n.rotation[0], n.rotation[1], n.rotation[2]);
        obj.scale.set(n.scale[0], n.scale[1], n.scale[2]);
        obj.visible = n.visible;
        if (n.kind === 'light') {
          syncLightObjectProps(obj, n);
        } else if (n.kind === 'camera') {
          const tgt = n.cameraTarget ?? [0, 0.9, 0];
          obj.lookAt(tgt[0], tgt[1], tgt[2]);
        } else if (n.assetKey === 'callout_3d' || n.customCallout) {
          updateCallout3DTexture(obj, n.customCallout ?? DEFAULT_CALLOUT_CONFIG);
        } else if (n.assetKey === 'counter_3d' || n.customCounter) {
          updateAnimatedCounterAtTime(obj, n.customCounter ?? DEFAULT_COUNTER_CONFIG, currentTimeRef.current);
        } else if (n.assetKey === 'flow_arrow_3d' || n.customFlowArrow) {
          updateFlowArrowAtTime(obj, n.customFlowArrow ?? DEFAULT_FLOW_ARROW_CONFIG, currentTimeRef.current);
        } else if (n.assetKey === 'pie_chart_3d' || n.customPieChart) {
          updatePieChart3DAtTime(obj, n.customPieChart ?? DEFAULT_PIE_CHART_CONFIG, currentTimeRef.current);
        } else if (
          n.kind !== 'group' &&
          n.assetKey !== 'banner_2d' &&
          !n.customBanner &&
          n.material
        ) {
          const isSingleMeshNode =
            n.kind === 'primitive' ||
            n.kind === 'shape2d' ||
            (n.kind === 'custom_mesh' && n.assetKey !== 'custom_split_part');
          if (keptLiveIds.has(n.id)) {
            const matDiff = diffMaterialConfig(prevById.get(n.id)?.material, n.material);
            if (matDiff) {
              applyMaterialConfigToObject(
                obj,
                n.material,
                webglCaps.isSoftwareGl,
                webglCaps.maxAniso,
                false,
                matDiff
              );
            }
          } else if (restoredFromLiveRefIds.has(n.id)) {
            const prevNode = prevById.get(n.id);
            if (prevNode) {
              const matDiff = diffMaterialConfig(prevNode.material, n.material);
              if (matDiff) {
                applyMaterialConfigToObject(
                  obj,
                  n.material,
                  webglCaps.isSoftwareGl,
                  webglCaps.maxAniso,
                  false,
                  matDiff
                );
              }
            }
          } else {
            applyMaterialConfigToObject(
              obj,
              n.material,
              webglCaps.isSoftwareGl,
              webglCaps.maxAniso,
              isSingleMeshNode
            );
          }
        }
        if (n.autoRigHumanoid && !obj.userData.__autoRigApplied) {
          const matchedLib = glbLibraryItemsRef.current.find((it) => it.url === n.assetKey);
          autoRigStaticHumanoid(obj, {
            frontAxis: matchedLib?.frontAxis ?? '+z',
            initialAction: n.characterAction ?? 'walk',
            initialSpeed: n.characterSpeed ?? 1,
            initialTime: currentTimeRef.current,
          });
        } else if (!n.autoRigHumanoid && obj.userData.__autoRigApplied) {
          removeAutoRigHumanoid(obj);
        }
      }

      // Restore mesh geometry snapshot if this history step recorded a geometry edit
      if (snap.geoEdit) {
        vp.restoreMeshGeometry(snap.geoEdit.nodeId, snap.geoEdit.geometry);
      }

      // Evaluate world matrices + LookAt (orbit + orientation) constraints immediately
      const sceneRoot = vp.getAllSceneGroup();
      sceneRoot?.updateMatrixWorld(true);
      evaluateSceneLookAtConstraints(snap.nodes, (id) => vp.getObject(id));

      if (snap.environmentPreset !== undefined) {
        environmentPresetHistoryRef.current = snap.environmentPreset;
        setEnvironmentPreset(snap.environmentPreset);
      }
      if (snap.lightingConfig !== undefined) {
        lightingConfigHistoryRef.current = { ...snap.lightingConfig };
        setLightingConfig({ ...snap.lightingConfig });
      }
      if (snap.effectsConfig !== undefined) {
        effectsConfigHistoryRef.current = { ...snap.effectsConfig };
        setEffectsConfig({ ...snap.effectsConfig });
      }
      if (snap.compositingConfig !== undefined) {
        compositingConfigHistoryRef.current = { ...snap.compositingConfig };
        setCompositingConfig({ ...snap.compositingConfig });
      }
      if (snap.duration !== undefined) {
        durationHistoryRef.current = snap.duration;
        setDuration(snap.duration);
      }
      if (snap.showGrid !== undefined) {
        showGridHistoryRef.current = snap.showGrid;
        setShowGrid(snap.showGrid);
      }

      commitNodes(cloneNodesSnapshot(snap.nodes));
      applySelectionState([...snap.selectedIds], snap.selectedId);
      if (snap.studioMode) {
        studioModeRef.current = snap.studioMode;
        setStudioMode(snap.studioMode);
      } else if (!snap.selectedId && studioModeRef.current !== 'animate') {
        studioModeRef.current = 'animate';
        setStudioMode('animate');
      }
      vp.requestRender();
    },
    [
      applySelectionState,
      cacheObjectForUndo,
      commitNodes,
      plugins,
      syncLightObjectProps,
      webglCaps.isSoftwareGl,
      webglCaps.maxAniso,
    ]
  );

  // Periodic auto-save draft to browser localStorage (keeps startup workspace empty, offers recovery bar)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (nodesRef.current.length === 0) return;
      try {
        const draft = buildCurrentProjectData(currentProjectTitle || 'Draft Otomatis');
        saveAutosaveDraft(draft);
      } catch {
        // ignore serialization / quota errors during background autosave
      }
    }, 45000);
    return () => window.clearInterval(timer);
  }, [buildCurrentProjectData, currentProjectTitle]);

  // Restore active project session automatically when the user reloads the page inside an active project
  useEffect(() => {
    const session = initialSessionRef.current;
    if (!session || !session.inEditor) {
      hasRestoredInitialSessionRef.current = true;
      return;
    }

    let cancelled = false;
    let rafId = 0;

    const restoreSession = () => {
      if (cancelled) return;
      if (!viewportRef.current) {
        rafId = window.requestAnimationFrame(restoreSession);
        return;
      }

      if (session.project) {
        handleLoadProjectData(session.project, {
          autoPlay: false,
          restoreSampleId: session.sampleId,
          restoreWorkspace: session.activeWorkspace,
          restoreStudioMode: session.studioMode,
          restoreTime: session.currentTime,
          restoreSelectedId: session.selectedId,
          restoreShowMotionPath: session.showMotionPath,
          restoreShowSafeZone: session.showSafeZone,
          quietToast: true,
        });
      } else if (session.savedProjectId) {
        const found = loadSavedProjectsList().find((p) => p.id === session.savedProjectId);
        if (found) {
          handleLoadProjectData(found, {
            autoPlay: false,
            restoreWorkspace: session.activeWorkspace,
            restoreStudioMode: session.studioMode,
            restoreTime: session.currentTime,
            restoreSelectedId: session.selectedId,
            restoreShowMotionPath: session.showMotionPath,
            restoreShowSafeZone: session.showSafeZone,
            quietToast: true,
          });
        } else if (
          session.sampleId &&
          session.sampleId !== 'custom_project' &&
          SAMPLE_PROJECTS.some((p) => p.id === session.sampleId)
        ) {
          loadSampleProject(session.sampleId as SampleProjectId);
          setIsPlaying(false);
          if (session.activeWorkspace) setActiveWorkspace(session.activeWorkspace);
        }
      } else if (
        session.sampleId &&
        session.sampleId !== 'custom_project' &&
        SAMPLE_PROJECTS.some((p) => p.id === session.sampleId)
      ) {
        loadSampleProject(session.sampleId as SampleProjectId);
        setIsPlaying(false);
        if (session.activeWorkspace) setActiveWorkspace(session.activeWorkspace);
      } else if (session.projectTitle) {
        setCurrentProjectTitle(session.projectTitle);
        if (session.activeWorkspace) setActiveWorkspace(session.activeWorkspace);
        if (session.studioMode) setStudioMode(session.studioMode);
      }

      hasRestoredInitialSessionRef.current = true;
    };

    restoreSession();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistActiveSessionNow = useCallback(() => {
    if (!hasRestoredInitialSessionRef.current) return;
    const payload: ActiveSessionState = {
      version: 1,
      inEditor: !showHomeScreen,
      sampleId: activeSampleId,
      savedProjectId: savedProjects.some((p) => p.id === currentProjectId)
        ? currentProjectId
        : undefined,
      projectTitle: currentProjectTitle,
      activeWorkspace,
      studioMode,
      currentTime: currentTimeRef.current,
      selectedId,
      showMotionPath,
      showSafeZone,
      project: buildCurrentProjectData(currentProjectTitle),
      updatedAt: new Date().toISOString(),
    };
    saveActiveSessionState(payload);
  }, [
    showHomeScreen,
    activeSampleId,
    savedProjects,
    currentProjectId,
    currentProjectTitle,
    activeWorkspace,
    studioMode,
    selectedId,
    showMotionPath,
    showSafeZone,
    buildCurrentProjectData,
  ]);

  const persistActiveSessionRef = useRef<() => void>(() => {});
  persistActiveSessionRef.current = persistActiveSessionNow;

  // Debounced background sync of active project session
  useEffect(() => {
    if (!hasRestoredInitialSessionRef.current) return;
    const timer = window.setTimeout(() => {
      persistActiveSessionRef.current();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [persistActiveSessionNow]);

  // Synchronous flush right before browser reload / tab close / background
  useEffect(() => {
    const flush = () => {
      persistActiveSessionRef.current();
    };
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, []);

  const handleSceneUndo = useCallback(() => {
    const undoStack = sceneUndoStackRef.current;
    if (undoStack.length === 0) {
      showToast('Tidak ada riwayat untuk di-Undo');
      return false;
    }
    const prevSnap = undoStack.pop()!;
    const liveGeo = prevSnap.geoEdit
      ? viewportRef.current?.captureMeshGeometry(prevSnap.geoEdit.nodeId) ?? null
      : null;
    const redoSnap = captureCurrentSceneSnapshot(
      prevSnap.label,
      prevSnap.geoEdit && liveGeo
        ? { nodeId: prevSnap.geoEdit.nodeId, geometry: liveGeo }
        : undefined
    );
    sceneRedoStackRef.current.push(redoSnap);
    if (sceneRedoStackRef.current.length > 40) {
      const dropped = sceneRedoStackRef.current.shift();
      dropped?.geoEdit?.geometry.dispose();
      dropped?.objectRefs?.clear();
    }
    applySceneSnapshot(prevSnap);
    prevSnap.geoEdit?.geometry.dispose();
    setHistoryCounts({ undo: undoStack.length, redo: sceneRedoStackRef.current.length });
    showToast(`Undo: ${prevSnap.label}`);
    return true;
  }, [applySceneSnapshot, captureCurrentSceneSnapshot, showToast]);

  const handleSceneRedo = useCallback(() => {
    const redoStack = sceneRedoStackRef.current;
    if (redoStack.length === 0) {
      showToast('Tidak ada riwayat untuk di-Redo');
      return false;
    }
    const nextSnap = redoStack.pop()!;
    const liveGeo = nextSnap.geoEdit
      ? viewportRef.current?.captureMeshGeometry(nextSnap.geoEdit.nodeId) ?? null
      : null;
    const undoSnap = captureCurrentSceneSnapshot(
      nextSnap.label,
      nextSnap.geoEdit && liveGeo
        ? { nodeId: nextSnap.geoEdit.nodeId, geometry: liveGeo }
        : undefined
    );
    sceneUndoStackRef.current.push(undoSnap);
    if (sceneUndoStackRef.current.length > 40) {
      const dropped = sceneUndoStackRef.current.shift();
      dropped?.geoEdit?.geometry.dispose();
      dropped?.objectRefs?.clear();
    }
    applySceneSnapshot(nextSnap);
    nextSnap.geoEdit?.geometry.dispose();
    setHistoryCounts({ undo: sceneUndoStackRef.current.length, redo: redoStack.length });
    showToast(`Redo: ${nextSnap.label}`);
    return true;
  }, [applySceneSnapshot, captureCurrentSceneSnapshot, showToast]);
  sceneUndoRef.current = handleSceneUndo;
  sceneRedoRef.current = handleSceneRedo;

  const remapLocalTransformBetweenParents = (
    pos: Vec3Tuple,
    rot: Vec3Tuple,
    scl: Vec3Tuple,
    oldParentWorld: THREE.Matrix4,
    newParentWorldInv: THREE.Matrix4
  ): { position: Vec3Tuple; rotation: Vec3Tuple; scale: Vec3Tuple } => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ'));
    const localMat = new THREE.Matrix4().compose(
      new THREE.Vector3(pos[0], pos[1], pos[2]),
      q,
      new THREE.Vector3(scl[0], scl[1], scl[2])
    );
    const worldMat = new THREE.Matrix4().multiplyMatrices(oldParentWorld, localMat);
    const nextLocalMat = new THREE.Matrix4().multiplyMatrices(newParentWorldInv, worldMat);
    const outPos = new THREE.Vector3();
    const outQuat = new THREE.Quaternion();
    const outScl = new THREE.Vector3();
    nextLocalMat.decompose(outPos, outQuat, outScl);
    const outEuler = new THREE.Euler().setFromQuaternion(outQuat, 'XYZ');
    return {
      position: [
        Number(outPos.x.toFixed(3)),
        Number(outPos.y.toFixed(3)),
        Number(outPos.z.toFixed(3)),
      ],
      rotation: [
        Number(outEuler.x.toFixed(3)),
        Number(outEuler.y.toFixed(3)),
        Number(outEuler.z.toFixed(3)),
      ],
      scale: [
        Number(outScl.x.toFixed(3)),
        Number(outScl.y.toFixed(3)),
        Number(outScl.z.toFixed(3)),
      ],
    };
  };

  const remapNodeForParentChange = (
    node: SceneNodeMeta,
    oldParentWorld: THREE.Matrix4,
    newParentWorld: THREE.Matrix4
  ): { position: Vec3Tuple; rotation: Vec3Tuple; scale: Vec3Tuple; keyframes: Keyframe[] } => {
    if (Math.abs(newParentWorld.determinant()) < 1e-10) {
      return {
        position: [...node.position] as Vec3Tuple,
        rotation: [...node.rotation] as Vec3Tuple,
        scale: [...node.scale] as Vec3Tuple,
        keyframes: node.keyframes,
      };
    }
    const newParentWorldInv = new THREE.Matrix4().copy(newParentWorld).invert();
    const baseTf = remapLocalTransformBetweenParents(
      node.position,
      node.rotation,
      node.scale,
      oldParentWorld,
      newParentWorldInv
    );
    const remappedKeyframes = node.keyframes.map((kf) => {
      if (!kf.position && !kf.rotation && !kf.scale) return kf;
      const kfTf = remapLocalTransformBetweenParents(
        kf.position ?? node.position,
        kf.rotation ?? node.rotation,
        kf.scale ?? node.scale,
        oldParentWorld,
        newParentWorldInv
      );
      return {
        ...kf,
        position: kf.position ? kfTf.position : undefined,
        rotation: kf.rotation ? kfTf.rotation : undefined,
        scale: kf.scale ? kfTf.scale : undefined,
      };
    });
    return { ...baseTf, keyframes: remappedKeyframes };
  };

  const cloneOwnObject3D = (source: THREE.Object3D): THREE.Object3D => {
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
      if (ch.userData?.nodeId) continue;
      clone.add(cloneOwnObject3D(ch));
    }
    return clone;
  };

  const collectWithDescendants = useCallback((rootIds: string[], allNodes: SceneNodeMeta[]): string[] => {
    const result = new Set<string>(rootIds);
    let added = true;
    while (added) {
      added = false;
      for (const n of allNodes) {
        if (n.parentId && result.has(n.parentId) && !result.has(n.id)) {
          result.add(n.id);
          added = true;
        }
      }
    }
    return Array.from(result);
  }, []);

  const handleGroupSelectedNodes = useCallback(() => {
    const rawTargets = selectedIds.length >= 2 ? selectedIds : [];
    if (rawTargets.length < 2) {
      showToast('Pilih minimal 2 objek untuk dijadikan Grup (Shift/Ctrl+Klik).');
      return;
    }
    const vp = viewportRef.current;
    if (!vp) return;

    // Exclude nodes whose ancestor is already in the selection so hierarchy stays intact
    const selSet = new Set(rawTargets);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const topTargets = Array.from(new Set(rawTargets)).filter((id) => {
      let cur = byId.get(id)?.parentId;
      const seen = new Set<string>([id]);
      while (cur && !seen.has(cur)) {
        if (selSet.has(cur)) return false;
        seen.add(cur);
        cur = byId.get(cur)?.parentId;
      }
      return Boolean(vp.getObject(id));
    });
    if (topTargets.length < 2) {
      showToast('Pilih minimal 2 objek terpisah untuk dijadikan Grup.');
      return;
    }

    pushSceneHistory('Buat Grup');

    const rootSceneGroup = vp.getAllSceneGroup();
    rootSceneGroup?.updateMatrixWorld(true);

    // Preserve common parent if all top-level selected objects share the same parent group
    const firstParentId = byId.get(topTargets[0])?.parentId ?? null;
    const commonParentId =
      firstParentId &&
      vp.getObject(firstParentId) &&
      topTargets.every((id) => (byId.get(id)?.parentId ?? null) === firstParentId)
        ? firstParentId
        : null;

    // Record each child's previous parent world matrix before reparenting
    const oldParentWorlds = new Map<string, THREE.Matrix4>();
    for (const cid of topTargets) {
      const obj = vp.getObject(cid);
      const oldParent = obj?.parent ?? rootSceneGroup;
      oldParent?.updateMatrixWorld(true);
      oldParentWorlds.set(cid, oldParent ? oldParent.matrixWorld.clone() : new THREE.Matrix4());
    }

    // Compute bottom-center of combined world Box3 across targets (matching kx.group)
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    let hasBounds = false;
    const sum = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    let count = 0;
    for (const id of topTargets) {
      const obj = vp.getObject(id);
      if (!obj) continue;
      obj.updateMatrixWorld(true);
      const b = computeObjectWorldBounds(obj);
      if (b.hasGeometry) {
        minX = Math.min(minX, b.min[0]);
        minY = Math.min(minY, b.min[1]);
        minZ = Math.min(minZ, b.min[2]);
        maxX = Math.max(maxX, b.max[0]);
        maxZ = Math.max(maxZ, b.max[2]);
        hasBounds = true;
      }
      obj.getWorldPosition(tmp);
      sum.add(tmp);
      count += 1;
    }
    let centerPos: Vec3Tuple = [0, 0, 0];
    if (hasBounds) {
      centerPos = [
        Number(((minX + maxX) * 0.5).toFixed(3)),
        Number(minY.toFixed(3)),
        Number(((minZ + maxZ) * 0.5).toFixed(3)),
      ];
    } else if (count > 0) {
      sum.divideScalar(count);
      centerPos = [
        Number(sum.x.toFixed(3)),
        Number(sum.y.toFixed(3)),
        Number(sum.z.toFixed(3)),
      ];
    }

    const groupCount = nodes.filter((n) => n.kind === 'group').length + 1;
    const groupId = makeId('grp');
    const groupName = `Grup ${groupCount} (${topTargets.length})`;
    const groupObj = new THREE.Group();
    groupObj.name = groupName;
    groupObj.position.set(centerPos[0], centerPos[1], centerPos[2]);
    vp.registerObject(groupId, groupObj);

    let groupLocalPos: Vec3Tuple = centerPos;
    let groupLocalRot: Vec3Tuple = [0, 0, 0];
    let groupLocalScl: Vec3Tuple = [1, 1, 1];
    if (commonParentId) {
      const grpTf = vp.setObjectParent(groupId, commonParentId, true);
      if (grpTf) {
        groupLocalPos = grpTf.position;
        groupLocalRot = grpTf.rotation;
        groupLocalScl = grpTf.scale;
      }
    }
    groupObj.updateMatrixWorld(true);
    const groupWorld = groupObj.matrixWorld.clone();

    const remappedChildren = new Map<
      string,
      { position: Vec3Tuple; rotation: Vec3Tuple; scale: Vec3Tuple; keyframes: Keyframe[] }
    >();
    for (const cid of topTargets) {
      const localTf = vp.setObjectParent(cid, groupId, true);
      const origMeta = byId.get(cid);
      const oldWorld = oldParentWorlds.get(cid);
      if (origMeta && oldWorld) {
        const mapped = remapNodeForParentChange(origMeta, oldWorld, groupWorld);
        const keepLivePose =
          localTf &&
          (origMeta.keyframes.length === 0 || stagedPoseNodeIdsRef.current.includes(cid));
        remappedChildren.set(cid, {
          position: keepLivePose ? localTf.position : mapped.position,
          rotation: keepLivePose ? localTf.rotation : mapped.rotation,
          scale: keepLivePose ? localTf.scale : mapped.scale,
          keyframes: mapped.keyframes,
        });
      } else if (localTf && origMeta) {
        remappedChildren.set(cid, { ...localTf, keyframes: origMeta.keyframes });
      }
    }
    groupObj.updateMatrixWorld(true);

    const groupMeta: SceneNodeMeta = {
      id: groupId,
      name: groupName,
      kind: 'group',
      assetKey: 'group',
      ...(commonParentId ? { parentId: commonParentId } : {}),
      visible: true,
      locked: false,
      position: groupLocalPos,
      rotation: groupLocalRot,
      scale: groupLocalScl,
      material: {
        color: '#38bdf8',
        roughness: 0.5,
        metalness: 0,
        clearcoat: 0,
        transmission: 0,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
        flatShading: false,
        doubleSided: false,
        texturePreset: 'none',
      },
      keyframes: [],
    };

    commitNodes((prev) => [
      ...prev.map((n) => {
        const mapped = remappedChildren.get(n.id);
        return mapped
          ? {
              ...n,
              parentId: groupId,
              position: mapped.position,
              rotation: mapped.rotation,
              scale: mapped.scale,
              keyframes: mapped.keyframes,
            }
          : n;
      }),
      groupMeta,
    ]);
    applySelectionState([groupId], groupId);
    vp.requestRender();
    showToast(`${topTargets.length} objek dikelompokkan ke ${groupName}`);
  }, [selectedIds, nodes, pushSceneHistory, commitNodes, applySelectionState, showToast]);

  const handleUngroupNode = useCallback(
    (explicitGroupId?: string) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const byId = new Map(nodes.map((n) => [n.id, n]));

      const resolveNearestGroupId = (startId: string): string | null => {
        let cur: string | undefined = startId;
        const seen = new Set<string>();
        while (cur && !seen.has(cur)) {
          seen.add(cur);
          const meta = byId.get(cur);
          if (!meta) return null;
          if (meta.kind === 'group') return meta.id;
          cur = meta.parentId;
        }
        return null;
      };

      let groupIdsToUngroup: string[] = [];
      if (explicitGroupId) {
        const resolved = resolveNearestGroupId(explicitGroupId);
        if (resolved) groupIdsToUngroup = [resolved];
      } else {
        const candidateIds =
          selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
        const unique = new Set<string>();
        for (const cid of candidateIds) {
          const resolved = resolveNearestGroupId(cid);
          if (resolved) unique.add(resolved);
        }
        groupIdsToUngroup = Array.from(unique);
      }

      if (groupIdsToUngroup.length === 0) {
        showToast('Pilih node Grup (atau anggota grup) untuk dipisahkan.');
        return;
      }

      pushSceneHistory(groupIdsToUngroup.length > 1 ? 'Pisah Beberapa Grup' : 'Pisah Grup');

      const rootSceneGroup = vp.getAllSceneGroup();
      rootSceneGroup?.updateMatrixWorld(true);

      const groupSet = new Set(groupIdsToUngroup);
      // Process deepest groups first so nested ungrouping resolves cleanly upward
      const depthOf = (id: string): number => {
        let d = 0;
        let cur = byId.get(id)?.parentId;
        const seen = new Set<string>([id]);
        while (cur && !seen.has(cur)) {
          seen.add(cur);
          d += 1;
          cur = byId.get(cur)?.parentId;
        }
        return d;
      };
      const orderedGroups = [...groupIdsToUngroup].sort((a, b) => depthOf(b) - depthOf(a));

      const workingById = new Map(
        nodes.map((n) => [
          n.id,
          {
            ...n,
            position: [...n.position] as Vec3Tuple,
            rotation: [...n.rotation] as Vec3Tuple,
            scale: [...n.scale] as Vec3Tuple,
            keyframes: n.keyframes.map((k) => ({ ...k })),
          },
        ])
      );
      const releasedChildIds: string[] = [];

      for (const gid of orderedGroups) {
        const groupMeta = workingById.get(gid);
        if (!groupMeta || groupMeta.kind !== 'group') continue;

        const children = Array.from(workingById.values()).filter((n) => n.parentId === gid);
        const groupObj = vp.getObject(gid);
        groupObj?.updateMatrixWorld(true);
        const oldGroupWorld = groupObj ? groupObj.matrixWorld.clone() : new THREE.Matrix4();

        // Find closest remaining non-removed ancestor parent
        let nextParentId: string | null = groupMeta.parentId ?? null;
        const seenAnc = new Set<string>([gid]);
        while (nextParentId && groupSet.has(nextParentId) && !seenAnc.has(nextParentId)) {
          seenAnc.add(nextParentId);
          nextParentId = workingById.get(nextParentId)?.parentId ?? null;
        }
        if (nextParentId && !vp.getObject(nextParentId)) {
          nextParentId = null;
        }

        const nextParentObj = nextParentId ? vp.getObject(nextParentId) : rootSceneGroup;
        nextParentObj?.updateMatrixWorld(true);
        const nextParentWorld = nextParentObj ? nextParentObj.matrixWorld.clone() : new THREE.Matrix4();
        const groupIsAnimated =
          groupMeta.keyframes.length > 0 && !stagedPoseNodeIdsRef.current.includes(gid);

        for (const ch of children) {
          const prevChPos = [...ch.position] as Vec3Tuple;
          const prevChRot = [...ch.rotation] as Vec3Tuple;
          const prevChScl = [...ch.scale] as Vec3Tuple;
          const remapped = remapNodeForParentChange(ch, oldGroupWorld, nextParentWorld);
          const tf = vp.setObjectParent(ch.id, nextParentId, true);
          const keepLivePose =
            tf &&
            (ch.keyframes.length === 0 || stagedPoseNodeIdsRef.current.includes(ch.id));

          ch.parentId = nextParentId ?? undefined;
          ch.parentSocket = undefined;
          ch.position = keepLivePose ? tf.position : remapped.position;
          ch.rotation = keepLivePose ? tf.rotation : remapped.rotation;
          ch.scale = keepLivePose ? tf.scale : remapped.scale;

          if (groupIsAnimated && ch.keyframes.length > 0) {
            const nextParentWorldInv =
              Math.abs(nextParentWorld.determinant()) > 1e-10
                ? new THREE.Matrix4().copy(nextParentWorld).invert()
                : new THREE.Matrix4();
            ch.keyframes = ch.keyframes.map((kf) => {
              if (!kf.position && !kf.rotation && !kf.scale) return kf;
              const evG = evaluateNodeAtTime(groupMeta, kf.time);
              const gMat = new THREE.Matrix4().compose(
                new THREE.Vector3(evG.position[0], evG.position[1], evG.position[2]),
                new THREE.Quaternion().setFromEuler(
                  new THREE.Euler(evG.rotation[0], evG.rotation[1], evG.rotation[2], 'XYZ')
                ),
                new THREE.Vector3(evG.scale[0], evG.scale[1], evG.scale[2])
              );
              const gParentWorld = nextParentWorld.clone().multiply(gMat);
              const kfTf = remapLocalTransformBetweenParents(
                kf.position ?? prevChPos,
                kf.rotation ?? prevChRot,
                kf.scale ?? prevChScl,
                gParentWorld,
                nextParentWorldInv
              );
              return {
                ...kf,
                position: kf.position ? kfTf.position : undefined,
                rotation: kf.rotation ? kfTf.rotation : undefined,
                scale: kf.scale ? kfTf.scale : undefined,
              };
            });
          } else {
            ch.keyframes = remapped.keyframes;
          }
          if (!groupSet.has(ch.id)) {
            releasedChildIds.push(ch.id);
          }
        }

        cacheObjectForUndo(gid);
        vp.removeObject(gid);
        workingById.delete(gid);
      }

      setStagedPoseNodeIds((prev) => prev.filter((id) => !groupSet.has(id)));
      setStagedMaterialNodeIds((prev) => prev.filter((id) => !groupSet.has(id)));
      commitNodes((prev) =>
        prev
          .filter((n) => !groupSet.has(n.id))
          .map((n) => {
            const updated = workingById.get(n.id);
            const clearedLookAt =
              n.lookAtTargetId && groupSet.has(n.lookAtTargetId)
                ? {
                    lookAtTargetId: undefined,
                    lookAtSurfaceMode: undefined,
                    lookAtTargetLocalPoint: undefined,
                    lookAtTargetMeshPath: undefined,
                    lookAtOrbitEnabled: undefined,
                    lookAtOrbitLocalOffset: undefined,
                  }
                : {};
            if (!updated) {
              return n.lookAtTargetId && groupSet.has(n.lookAtTargetId)
                ? { ...n, ...clearedLookAt }
                : n;
            }
            const copy: SceneNodeMeta = {
              ...n,
              ...clearedLookAt,
              position: updated.position,
              rotation: updated.rotation,
              scale: updated.scale,
              keyframes: updated.keyframes,
            };
            if (updated.parentId) copy.parentId = updated.parentId;
            else delete copy.parentId;
            if (updated.parentSocket) copy.parentSocket = updated.parentSocket;
            else delete copy.parentSocket;
            return copy;
          })
      );

      const uniqueReleased = Array.from(new Set(releasedChildIds));
      applySelectionState(uniqueReleased, uniqueReleased[0] ?? null);
      vp.requestRender();
      showToast(
        orderedGroups.length > 1
          ? `${orderedGroups.length} grup dipisahkan (${uniqueReleased.length} objek)`
          : `Grup dipisahkan (${uniqueReleased.length} objek)`
      );
    },
    [selectedId, selectedIds, nodes, pushSceneHistory, cacheObjectForUndo, commitNodes, applySelectionState, showToast]
  );

  const handleSetNodeParent = useCallback(
    (childId: string, parentId: string | null) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const all = nodesRef.current;
      const childMeta = all.find((n) => n.id === childId);
      if (!childMeta || childId === parentId) return;
      if ((childMeta.parentId ?? null) === parentId) return;

      if (parentId) {
        let cursor: string | undefined = parentId;
        const visited = new Set<string>();
        while (cursor && !visited.has(cursor)) {
          if (cursor === childId) {
            showToast('Tidak dapat menempelkan objek ke turunannya sendiri.');
            return;
          }
          visited.add(cursor);
          cursor = all.find((n) => n.id === cursor)?.parentId;
        }
      }

      pushSceneHistory(parentId ? 'Pasang Parent Objek' : 'Lepas Parent Objek');
      const rootSceneGroup = vp.getAllSceneGroup();
      rootSceneGroup?.updateMatrixWorld(true);
      const childObj = vp.getObject(childId);
      const oldParentObj = childObj?.parent ?? rootSceneGroup;
      oldParentObj?.updateMatrixWorld(true);
      const oldParentWorld = oldParentObj ? oldParentObj.matrixWorld.clone() : new THREE.Matrix4();

      const newParentObj = parentId ? vp.getObject(parentId) : rootSceneGroup;
      newParentObj?.updateMatrixWorld(true);
      const newParentWorld = newParentObj ? newParentObj.matrixWorld.clone() : new THREE.Matrix4();

      const tf = vp.setObjectParent(childId, parentId, true);
      if (!tf) return;
      const remapped = remapNodeForParentChange(childMeta, oldParentWorld, newParentWorld);

      const parentName = parentId
        ? all.find((n) => n.id === parentId)?.name ?? 'Induk'
        : 'Scene Utama';
      commitNodes((prev) =>
        prev.map((n) => {
          if (n.id !== childId) return n;
          return {
            ...n,
            parentId: parentId ?? undefined,
            parentSocket: undefined,
            position: remapped.position,
            rotation: remapped.rotation,
            scale: remapped.scale,
            keyframes: remapped.keyframes,
          };
        })
      );
      showToast(
        parentId
          ? `"${childMeta.name}" ditempel ke "${parentName}"`
          : `"${childMeta.name}" dilepas ke Scene Utama`
      );
    },
    [commitNodes, pushSceneHistory, showToast]
  );

  const handleShiftPivot = useCallback(
    (nodeId: string, mode: 'cursor3d' | 'top' | 'center' | 'bottom') => {
      const vp = viewportRef.current;
      if (!vp) return;
      const meta = nodesRef.current.find((n) => n.id === nodeId);
      const obj = vp.getObject(nodeId);
      if (!meta || !obj) return;

      let targetWorld: Vec3Tuple = cursor3D;
      if (mode !== 'cursor3d') {
        const localB = vp.getObjectLocalBounds(nodeId);
        if (!localB) {
          showToast('Objek ini tidak memiliki geometri untuk dipindah pivotnya.');
          return;
        }
        const localPt: Vec3Tuple =
          mode === 'top'
            ? [localB.center[0], localB.max[1], localB.center[2]]
            : mode === 'bottom'
            ? [localB.center[0], localB.min[1], localB.center[2]]
            : localB.center;
        obj.updateMatrixWorld(true);
        const wp = new THREE.Vector3(localPt[0], localPt[1], localPt[2]).applyMatrix4(obj.matrixWorld);
        targetWorld = [wp.x, wp.y, wp.z];
      }

      pushSceneHistory('Pindah Titik Pivot');
      const oldPos: Vec3Tuple = [obj.position.x, obj.position.y, obj.position.z];
      const res = vp.shiftObjectPivotToWorld(nodeId, targetWorld);
      if (!res) return;

      const dPos: Vec3Tuple = [
        res.position[0] - oldPos[0],
        res.position[1] - oldPos[1],
        res.position[2] - oldPos[2],
      ];

      const childShift = res.pivotDelta;
      const hasChildShift =
        Math.abs(childShift[0]) > 1e-5 ||
        Math.abs(childShift[1]) > 1e-5 ||
        Math.abs(childShift[2]) > 1e-5;

      commitNodes((prev) =>
        prev.map((n) => {
          if (n.id === nodeId) {
            const prevPivot = n.pivotOffset ?? [0, 0, 0];
            const nextPivot: Vec3Tuple = [
              Number((prevPivot[0] + res.pivotDelta[0]).toFixed(4)),
              Number((prevPivot[1] + res.pivotDelta[1]).toFixed(4)),
              Number((prevPivot[2] + res.pivotDelta[2]).toFixed(4)),
            ];
            return {
              ...n,
              position: res.position,
              pivotOffset: nextPivot,
              keyframes: n.keyframes.map((k) => ({
                ...k,
                position: k.position
                  ? ([
                      Number((k.position[0] + dPos[0]).toFixed(3)),
                      Number((k.position[1] + dPos[1]).toFixed(3)),
                      Number((k.position[2] + dPos[2]).toFixed(3)),
                    ] as Vec3Tuple)
                  : undefined,
              })),
            };
          }
          let nextNode = n;
          if (hasChildShift && n.parentId === nodeId && !n.parentSocket) {
            nextNode = {
              ...nextNode,
              position: [
                Number((n.position[0] - childShift[0]).toFixed(3)),
                Number((n.position[1] - childShift[1]).toFixed(3)),
                Number((n.position[2] - childShift[2]).toFixed(3)),
              ],
              keyframes: n.keyframes.map((k) => ({
                ...k,
                position: k.position
                  ? ([
                      Number((k.position[0] - childShift[0]).toFixed(3)),
                      Number((k.position[1] - childShift[1]).toFixed(3)),
                      Number((k.position[2] - childShift[2]).toFixed(3)),
                    ] as Vec3Tuple)
                  : undefined,
              })),
            };
          }
          // Keep root-local LookAt surface targets anchored on geometry when target's pivot shifts
          if (
            hasChildShift &&
            nextNode.lookAtTargetId === nodeId &&
            nextNode.lookAtTargetLocalPoint &&
            (!nextNode.lookAtTargetMeshPath || nextNode.lookAtTargetMeshPath.length === 0)
          ) {
            nextNode = {
              ...nextNode,
              lookAtTargetLocalPoint: [
                Number((nextNode.lookAtTargetLocalPoint[0] - childShift[0]).toFixed(5)),
                Number((nextNode.lookAtTargetLocalPoint[1] - childShift[1]).toFixed(5)),
                Number((nextNode.lookAtTargetLocalPoint[2] - childShift[2]).toFixed(5)),
              ],
            };
          }
          if (
            hasChildShift &&
            nextNode.lookAtOrbitEnabled &&
            nextNode.lookAtTargetId === nodeId
          ) {
            const nextOrbitOffset = viewportRef.current?.computeLookAtOrbitOffset(nextNode.id, nodeId);
            if (nextOrbitOffset) {
              nextNode = {
                ...nextNode,
                lookAtOrbitLocalOffset: nextOrbitOffset,
              };
            }
          }
          return nextNode;
        })
      );

      const labelMap = {
        cursor3d: '3D Cursor',
        top: 'Engsel Atas',
        center: 'Tengah Objek',
        bottom: 'Engsel Bawah',
      } as const;
      showToast(`Titik pivot dipindah ke ${labelMap[mode]}`);
    },
    [commitNodes, cursor3D, pushSceneHistory, showToast]
  );

  const handleTogglePickLookAtSurface = useCallback(() => {
    setPickLookAtSurfaceMode((prev) => {
      const next = !prev;
      if (next) {
        setPlaceCursorMode(false);
        setPlaceOrbitPivotMode(false);
        setBoxSelectMode(false);
        setStudioMode('animate');
        showToast('Klik langsung titik di permukaan objek target untuk Target Pandang');
      }
      return next;
    });
  }, [showToast]);

  const handlePickLookAtSurface = useCallback(
    (targetNodeId: string, localPoint: Vec3Tuple, meshPath?: number[]) => {
      const observerId = selectedIdRef.current;
      setPickLookAtSurfaceMode(false);
      if (!observerId || observerId === targetNodeId) return;
      const targetMeta = nodesRef.current.find((n) => n.id === targetNodeId);
      pushSceneHistory('Atur titik permukaan Target Pandang');
      commitNodes((prev) =>
        prev.map((n) =>
          n.id === observerId
            ? {
                ...n,
                lookAtTargetId: targetNodeId,
                lookAtSurfaceMode: 'surface_point',
                lookAtTargetLocalPoint: localPoint,
                lookAtTargetMeshPath: meshPath,
              }
            : n
        )
      );
      viewportRef.current?.requestRender();
      showToast(
        `Target pandang dikunci ke titik permukaan ${targetMeta ? `"${targetMeta.name}"` : 'objek'}`
      );
    },
    [commitNodes, pushSceneHistory, showToast]
  );

  const handleSnapLookAtToCursor3D = useCallback(
    (nodeId: string) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (!node?.lookAtTargetId) return;
      const localPt = vp.convertWorldPointToNodeLocal(node.lookAtTargetId, cursor3DRef.current);
      if (!localPt) return;
      pushSceneHistory('Kunci Target Pandang ke posisi 3D Cursor');
      commitNodes((prev) =>
        prev.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                lookAtSurfaceMode: 'surface_point',
                lookAtTargetLocalPoint: localPt,
                lookAtTargetMeshPath: undefined,
              }
            : n
        )
      );
      vp.requestRender();
      showToast('Titik target pandang dikunci ke posisi 3D Cursor pada objek target');
    },
    [commitNodes, pushSceneHistory, showToast]
  );

  const handleClearLookAtSurfacePoint = useCallback(
    (nodeId: string) => {
      pushSceneHistory('Reset Target Pandang ke pusat target');
      commitNodes((prev) =>
        prev.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                lookAtSurfaceMode: 'center',
                lookAtTargetLocalPoint: undefined,
                lookAtTargetMeshPath: undefined,
              }
            : n
        )
      );
      viewportRef.current?.requestRender();
      showToast('Target pandang direset ke pusat geometri objek target');
    },
    [commitNodes, pushSceneHistory, showToast]
  );

  const handleSnapSelectionToCursor = useCallback(
    (alignMode: CursorSnapAlignMode = 'origin') => {
      const vp = viewportRef.current;
      if (!vp) return;
      const rawTargets =
        selectedIdsRef.current.length > 0
          ? selectedIdsRef.current
          : selectedIdRef.current
            ? [selectedIdRef.current]
            : [];
      if (rawTargets.length === 0) {
        showToast('Pilih minimal satu objek terlebih dahulu untuk dipindah ke 3D Cursor.');
        return;
      }

      const targetCursor = cursor3DRef.current;
      const snapHistoryLabel =
        alignMode === 'bottom'
          ? 'Pindah Alas Objek ke 3D Cursor'
          : alignMode === 'center'
            ? 'Pindah Pusat Objek ke 3D Cursor'
            : 'Pindah Objek ke 3D Cursor';
      pushSceneHistory(snapHistoryLabel);

      const { moved, skippedLockedCount } = snapObjectsToWorldCursor(
        rawTargets,
        nodesRef.current,
        (id) => vp.getObject(id),
        targetCursor,
        alignMode
      );

      if (moved.length === 0) {
        showToast(
          skippedLockedCount > 0
            ? 'Objek terpilih terkunci — buka kunci (Unlock) terlebih dahulu.'
            : 'Objek terpilih tidak ditemukan di viewport.'
        );
        return;
      }

      const movedMap = new Map(moved.map((m) => [m.id, m]));
      const movedIds = moved.map((m) => m.id);
      const anyHasKfs = moved.some(
        (m) => (nodesRef.current.find((n) => n.id === m.id)?.keyframes.length ?? 0) > 0
      );

      commitNodes((prev) =>
        prev.map((n) => {
          const m = movedMap.get(n.id);
          if (!m) return n;
          const nextOrbitOffset =
            n.lookAtOrbitEnabled && n.lookAtTargetId
              ? vp.computeLookAtOrbitOffset(n.id, n.lookAtTargetId)
              : null;
          return {
            ...n,
            position: m.position,
            rotation: m.rotation,
            scale: m.scale,
            ...(nextOrbitOffset ? { lookAtOrbitLocalOffset: nextOrbitOffset } : {}),
          };
        })
      );

      if (autoKey) {
        moved.forEach((m) =>
          insertKeyframeAt(m.id, currentTimeRef.current, m.position, m.rotation, m.scale)
        );
      } else {
        setStagedPoseNodeIds((prev) => Array.from(new Set([...prev, ...movedIds])));
      }

      vp.requestRender();

      const coordText = `(${targetCursor[0]}, ${targetCursor[1]}, ${targetCursor[2]})`;
      const modePrefix =
        alignMode === 'bottom'
          ? moved.length > 1
            ? `Alas ${moved.length} objek ditempatkan di 3D Cursor ${coordText}`
            : `Alas objek ditempatkan di 3D Cursor ${coordText}`
          : alignMode === 'center'
            ? moved.length > 1
              ? `Pusat ${moved.length} objek dipindah ke 3D Cursor ${coordText}`
              : `Pusat objek dipindah ke 3D Cursor ${coordText}`
            : moved.length > 1
              ? `${moved.length} objek dipindah ke 3D Cursor ${coordText}`
              : `Objek dipindah ke 3D Cursor ${coordText}`;

      if (autoKey) {
        showToast(`${modePrefix} · Auto-Key terekam`);
      } else if (anyHasKfs) {
        showToast(`${modePrefix} — tekan I untuk menyimpan keyframe`);
      } else if (skippedLockedCount > 0) {
        showToast(`${modePrefix} (${skippedLockedCount} objek terkunci dilewati)`);
      } else {
        showToast(modePrefix);
      }
    },
    [autoKey, commitNodes, insertKeyframeAt, pushSceneHistory, showToast]
  );

  const handleBatchDelete = useCallback(() => {
    const rawTargets = selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
    if (rawTargets.length === 0) return;
    pushSceneHistory(rawTargets.length > 1 ? `Hapus ${rawTargets.length} objek` : 'Hapus objek');
    const targets = collectWithDescendants(rawTargets, nodesRef.current);
    const targetSet = new Set(targets);
    targets.forEach((id) => {
      cacheObjectForUndo(id);
      viewportRef.current?.removeObject(id);
    });
    commitNodes((prev) =>
      prev
        .filter((n) => !targetSet.has(n.id))
        .map((n) =>
          n.lookAtTargetId && targetSet.has(n.lookAtTargetId)
            ? {
                ...n,
                lookAtTargetId: undefined,
                lookAtSurfaceMode: undefined,
                lookAtTargetLocalPoint: undefined,
                lookAtTargetMeshPath: undefined,
                lookAtOrbitEnabled: undefined,
                lookAtOrbitLocalOffset: undefined,
              }
            : n
        )
    );
    applySelectionState([], null);
    showToast(targets.length > 1 ? `${targets.length} objek dihapus` : 'Objek dihapus');
  }, [applySelectionState, selectedIds, selectedId, pushSceneHistory, collectWithDescendants, cacheObjectForUndo, commitNodes, showToast]);

  const handleBatchToggleVisibility = useCallback(() => {
    const targets = selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
    if (targets.length === 0) return;
    pushSceneHistory('Ubah visibilitas');
    const targetSet = new Set(targets);
    const anyVisible = nodes.some((n) => targetSet.has(n.id) && n.visible);
    const nextVis = !anyVisible;
    commitNodes((prev) =>
      prev.map((n) => {
        if (!targetSet.has(n.id)) return n;
        const obj = viewportRef.current?.getObject(n.id);
        if (obj) obj.visible = nextVis;
        return { ...n, visible: nextVis };
      })
    );
    viewportRef.current?.requestRender();
    showToast(nextVis ? `${targets.length} objek ditampilkan` : `${targets.length} objek disembunyikan`);
  }, [selectedIds, selectedId, nodes, pushSceneHistory, commitNodes, showToast]);

  const handleBatchToggleLock = useCallback(() => {
    const targets = selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
    if (targets.length === 0) return;
    pushSceneHistory('Ubah kunci objek');
    const targetSet = new Set(targets);
    const anyLocked = nodes.some((n) => targetSet.has(n.id) && n.locked);
    const nextLock = !anyLocked;
    commitNodes((prev) => prev.map((n) => (targetSet.has(n.id) ? { ...n, locked: nextLock } : n)));
    showToast(nextLock ? `${targets.length} objek dikunci` : `Kunci ${targets.length} objek dibuka`);
  }, [selectedIds, selectedId, nodes, pushSceneHistory, commitNodes, showToast]);

  const duplicateNodeRoots = useCallback(
    (rawTargets: string[]) => {
      const vp = viewportRef.current;
      if (!vp || rawTargets.length === 0) return;
      const curNodes = nodesRef.current;
      const byId = new Map(curNodes.map((n) => [n.id, n]));
      const rawSet = new Set(rawTargets);

      // Keep only top-level roots so selecting both a group and its children does not clone children twice
      const topRoots = rawTargets.filter((id) => {
        if (!byId.has(id)) return false;
        let cursor = byId.get(id)?.parentId;
        const seen = new Set<string>();
        while (cursor && !seen.has(cursor)) {
          if (rawSet.has(cursor)) return false;
          seen.add(cursor);
          cursor = byId.get(cursor)?.parentId;
        }
        return true;
      });
      if (topRoots.length === 0) return;

      // Topological BFS order (parents before children)
      const orderedToClone: SceneNodeMeta[] = [];
      const queued = new Set<string>();
      const queue: string[] = [...topRoots];
      for (const rid of topRoots) queued.add(rid);
      while (queue.length > 0) {
        const cid = queue.shift()!;
        const meta = byId.get(cid);
        if (!meta) continue;
        orderedToClone.push(meta);
        for (const n of curNodes) {
          if (n.parentId === cid && !queued.has(n.id)) {
            queued.add(n.id);
            queue.push(n.id);
          }
        }
      }

      pushSceneHistory(
        topRoots.length > 1 ? `Duplikat ${topRoots.length} objek` : 'Duplikat objek'
      );

      const idMap = new Map<string, string>();
      for (const orig of orderedToClone) {
        idMap.set(orig.id, makeId(orig.kind === 'group' ? 'grp' : 'dup'));
      }

      const topRootSet = new Set(topRoots);
      const newMetas: SceneNodeMeta[] = [];
      const createdTopIds: string[] = [];

      for (const orig of orderedToClone) {
        const newId = idMap.get(orig.id)!;
        const isTopRoot = topRootSet.has(orig.id);
        const mappedParentId =
          orig.parentId && idMap.has(orig.parentId)
            ? idMap.get(orig.parentId)
            : orig.parentId;
        const nextPos: Vec3Tuple = isTopRoot
          ? [
              Number((orig.position[0] + 1.1).toFixed(3)),
              orig.position[1],
              Number((orig.position[2] + 0.8).toFixed(3)),
            ]
          : [...orig.position];

        const clonedKeyframes = orig.keyframes.map((kf) => ({
          ...kf,
          id: makeId('kf'),
          position: kf.position ? ([...kf.position] as Vec3Tuple) : undefined,
          rotation: kf.rotation ? ([...kf.rotation] as Vec3Tuple) : undefined,
          scale: kf.scale ? ([...kf.scale] as Vec3Tuple) : undefined,
          cameraTarget: kf.cameraTarget ? ([...kf.cameraTarget] as Vec3Tuple) : undefined,
        }));

        const clonedMeta: SceneNodeMeta = {
          ...orig,
          id: newId,
          parentId: mappedParentId,
          lookAtTargetId:
            orig.lookAtTargetId && idMap.has(orig.lookAtTargetId)
              ? idMap.get(orig.lookAtTargetId)
              : orig.lookAtTargetId,
          lookAtTargetLocalPoint: orig.lookAtTargetLocalPoint
            ? ([...orig.lookAtTargetLocalPoint] as Vec3Tuple)
            : undefined,
          lookAtTargetMeshPath: orig.lookAtTargetMeshPath
            ? [...orig.lookAtTargetMeshPath]
            : undefined,
          name: isTopRoot ? `${orig.name} (Salinan)` : orig.name,
          position: nextPos,
          rotation: [...orig.rotation],
          scale: [...orig.scale],
          material: { ...orig.material },
          keyframes: clonedKeyframes,
        };

        let newObj: THREE.Object3D;
        const origObj = vp.getObject(orig.id);
        const canCloneLiveMesh =
          origObj &&
          (orig.kind === 'imported' ||
            orig.kind === 'custom_mesh' ||
            orig.kind === 'shape2d' ||
            orig.hasCustomGeometry);

        if (orig.kind === 'group') {
          const g = new THREE.Group();
          g.name = clonedMeta.name;
          newObj = g;
        } else if (canCloneLiveMesh && origObj) {
          newObj = cloneOwnObject3D(origObj);
        } else {
          newObj = rebuildObjectFromProjectNode(
            { meta: clonedMeta },
            plugins,
            webglCaps.isSoftwareGl,
            webglCaps.maxAniso
          );
        }

        newObj.position.set(nextPos[0], nextPos[1], nextPos[2]);
        newObj.rotation.set(clonedMeta.rotation[0], clonedMeta.rotation[1], clonedMeta.rotation[2]);
        newObj.scale.set(clonedMeta.scale[0], clonedMeta.scale[1], clonedMeta.scale[2]);
        newObj.visible = clonedMeta.visible;
        if (clonedMeta.kind === 'light') {
          syncLightObjectProps(newObj, clonedMeta);
        } else if (clonedMeta.kind === 'camera') {
          const tgt = clonedMeta.cameraTarget ?? [0, 0.9, 0];
          newObj.lookAt(tgt[0], tgt[1], tgt[2]);
        }

        vp.registerObject(newId, newObj);
        if (mappedParentId) {
          vp.setObjectParent(newId, mappedParentId, false, clonedMeta.parentSocket);
        }

        newMetas.push(clonedMeta);
        if (isTopRoot) createdTopIds.push(newId);
      }

      if (newMetas.length > 0) {
        commitNodes((prev) => [...prev, ...newMetas]);
        const primary = createdTopIds[createdTopIds.length - 1] ?? null;
        applySelectionState(createdTopIds, primary);
        const hasGroupRoot = topRoots.some((id) => byId.get(id)?.kind === 'group');
        showToast(
          createdTopIds.length > 1
            ? `${createdTopIds.length} objek (${newMetas.length} item) diduplikat`
            : hasGroupRoot
            ? `Grup diduplikat (${newMetas.length} item)`
            : 'Objek diduplikat'
        );
      }
    },
    [applySelectionState, commitNodes, plugins, pushSceneHistory, showToast, syncLightObjectProps, webglCaps.isSoftwareGl, webglCaps.maxAniso]
  );

  const handleBatchDuplicate = useCallback(() => {
    const targets = selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
    duplicateNodeRoots(targets);
  }, [selectedIds, selectedId, duplicateNodeRoots]);

  const handleSpawnDiorama = useCallback(
    (dioramaId: ExplainerDioramaId) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const metaDef = EXPLAINER_DIORAMAS.find((d) => d.id === dioramaId);
      const label = metaDef?.label || dioramaId;
      pushSceneHistory(`Pasang Latar: ${label}`);

      const oldDioramas = nodesRef.current.filter((n) => n.assetKey.startsWith('diorama_'));
      const oldIds = new Set(oldDioramas.map((n) => n.id));
      for (const old of oldDioramas) {
        cacheObjectForUndo(old.id);
        vp.removeObject(old.id);
      }

      const group = buildExplainerDiorama(dioramaId);
      const id = makeId('diorama');
      group.position.set(0, 0, 0);
      vp.registerObject(id, group);

      const newNode: SceneNodeMeta = {
        id,
        name: label,
        kind: 'custom_mesh',
        assetKey: dioramaId,
        visible: true,
        locked: false,
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        material: { ...DEFAULT_MATERIAL_CONFIG, roughness: 0.6, metalness: 0.08 },
        hasCustomGeometry: true,
        keyframes: [],
      };
      commitNodes((prev) => [...prev.filter((n) => !oldIds.has(n.id)), newNode]);
      applySelectionState([id], id);

      const env: EnvironmentPreset = metaDef?.recommendedEnv ?? 'daylight_world';
      setEnvironmentPreset(env);
      setLightingConfig({ ...LIGHTING_PRESETS[env] });
      setShowGrid(env === 'studio_dark' || env === 'studio_light');

      if (spawnFocusTimerRef.current !== null) {
        window.clearTimeout(spawnFocusTimerRef.current);
      }
      setCameraViewMode('orbit');
      setIsPlaying(false);
      spawnFocusTimerRef.current = window.setTimeout(() => {
        spawnFocusTimerRef.current = null;
        viewportRef.current?.setOrbitTarget([0, 0.9, 0], 11.5);
        viewportRef.current?.requestRender();
      }, 40);
      showToast(`Latar "${label}" siap di panggung!`);
    },
    [applySelectionState, cacheObjectForUndo, commitNodes, pushSceneHistory, showToast]
  );

  const handleSpawnStoryProp = useCallback(
    (propId: ExplainerStoryPropId) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const propDef = EXPLAINER_STORY_PROPS.find((p) => p.id === propId);
      const label = propDef?.label || propId;
      pushSceneHistory(`Tambah Prop Cerita: ${label}`);
      const group = buildExplainerStoryProp(propId);
      const id = makeId('prop');
      const pos: Vec3Tuple = [...cursor3D];
      group.position.set(pos[0], pos[1], pos[2]);
      vp.registerObject(id, group);

      const newNode: SceneNodeMeta = {
        id,
        name: group.name || label,
        kind: 'custom_mesh',
        assetKey: propId,
        visible: true,
        locked: false,
        position: pos,
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        material: { ...DEFAULT_MATERIAL_CONFIG, roughness: 0.5, metalness: 0.1 },
        hasCustomGeometry: true,
        keyframes: [],
      };
      commitNodes((prev) => [...prev, newNode]);
      applySelectionState([id], id);
      setCameraViewMode('orbit');
      setIsPlaying(false);
      if (spawnFocusTimerRef.current !== null) {
        window.clearTimeout(spawnFocusTimerRef.current);
      }
      spawnFocusTimerRef.current = window.setTimeout(() => {
        spawnFocusTimerRef.current = null;
        viewportRef.current?.focusObject(id);
      }, 40);
      showToast(`Prop "${newNode.name}" ditambahkan ke panggung`);
    },
    [applySelectionState, commitNodes, cursor3D, pushSceneHistory, showToast]
  );

  const handleBulkDuplicatePattern = useCallback(
    (opts: {
      nodeId: string;
      pattern: BulkDuplicatePattern;
      rows: number;
      cols: number;
      count: number;
      spacing: number;
      radius: number;
      organicVariation: boolean;
      groupTogether: boolean;
    }) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const orig = nodesRef.current.find((n) => n.id === opts.nodeId);
      const origObj = vp.getObject(opts.nodeId);
      if (!orig || !origObj) {
        showToast('Pilih 1 objek prop atau model terlebih dahulu untuk digandakan.');
        return;
      }
      if (orig.kind === 'group' || orig.kind === 'camera' || orig.kind === 'light') {
        showToast('Pilih objek prop/model 3D (bukan grup/kamera/lampu) untuk digandakan massal.');
        return;
      }

      const transforms = computeBulkDuplicateTransforms({
        origin: orig.position,
        pattern: opts.pattern,
        rows: opts.rows,
        cols: opts.cols,
        count: opts.count,
        spacing: opts.spacing,
        radius: opts.radius,
        organicVariation: opts.organicVariation,
        seed: Math.round(Date.now() % 100000),
      });
      if (transforms.length === 0) return;

      pushSceneHistory(`Gandakan Massal (${transforms.length + 1}x)`);

      const canCloneLiveMesh =
        orig.kind === 'imported' ||
        orig.kind === 'custom_mesh' ||
        orig.kind === 'shape2d' ||
        orig.hasCustomGeometry;

      const createdMetas: SceneNodeMeta[] = [];
      const createdIds: string[] = [];

      transforms.forEach((tf, idx) => {
        const cloneId = makeId('dup');
        const nextScale: Vec3Tuple = [
          Number((orig.scale[0] * tf.scaleFactor).toFixed(3)),
          Number((orig.scale[1] * tf.scaleFactor).toFixed(3)),
          Number((orig.scale[2] * tf.scaleFactor).toFixed(3)),
        ];
        const nextRot: Vec3Tuple = [
          orig.rotation[0],
          Number((orig.rotation[1] + tf.rotationYDelta).toFixed(3)),
          orig.rotation[2],
        ];
        const cloneMeta: SceneNodeMeta = {
          ...orig,
          id: cloneId,
          parentId: undefined,
          parentSocket: undefined,
          name: `${orig.name} #${idx + 2}`,
          position: tf.position,
          rotation: nextRot,
          scale: nextScale,
          material: { ...orig.material },
          keyframes: [],
        };

        const cloneObj = canCloneLiveMesh
          ? cloneOwnObject3D(origObj)
          : rebuildObjectFromProjectNode(
              { meta: cloneMeta },
              plugins,
              webglCaps.isSoftwareGl,
              webglCaps.maxAniso
            );
        cloneObj.position.set(tf.position[0], tf.position[1], tf.position[2]);
        cloneObj.rotation.set(nextRot[0], nextRot[1], nextRot[2]);
        cloneObj.scale.set(nextScale[0], nextScale[1], nextScale[2]);
        cloneObj.visible = true;
        vp.registerObject(cloneId, cloneObj);
        createdMetas.push(cloneMeta);
        createdIds.push(cloneId);
      });

      if (opts.groupTogether) {
        const allMemberIds = [orig.id, ...createdIds];
        const groupId = makeId('grp');
        const groupName = `Grup ${orig.name} (${allMemberIds.length})`;
        const groupObj = new THREE.Group();
        groupObj.name = groupName;
        groupObj.position.set(orig.position[0], orig.position[1], orig.position[2]);
        vp.registerObject(groupId, groupObj);

        const groupLocalTransforms = new Map<
          string,
          { position: Vec3Tuple; rotation: Vec3Tuple; scale: Vec3Tuple }
        >();
        for (const mid of allMemberIds) {
          const localTf = vp.setObjectParent(mid, groupId, true);
          if (localTf) {
            groupLocalTransforms.set(mid, localTf);
          }
        }

        const groupMeta: SceneNodeMeta = {
          id: groupId,
          name: groupName,
          kind: 'group',
          assetKey: 'group',
          visible: true,
          locked: false,
          position: [...orig.position] as Vec3Tuple,
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          material: { ...DEFAULT_MATERIAL_CONFIG, color: '#38bdf8' },
          keyframes: [],
        };

        commitNodes((prev) => [
          ...prev.map((n) => {
            if (n.id === orig.id) {
              const ltf = groupLocalTransforms.get(orig.id);
              return ltf
                ? {
                    ...n,
                    parentId: groupId,
                    position: ltf.position,
                    rotation: ltf.rotation,
                    scale: ltf.scale,
                  }
                : { ...n, parentId: groupId };
            }
            return n;
          }),
          ...createdMetas.map((cm) => {
            const ltf = groupLocalTransforms.get(cm.id);
            return ltf
              ? {
                  ...cm,
                  parentId: groupId,
                  position: ltf.position,
                  rotation: ltf.rotation,
                  scale: ltf.scale,
                }
              : { ...cm, parentId: groupId };
          }),
          groupMeta,
        ]);
        applySelectionState([groupId], groupId);
      } else {
        commitNodes((prev) => [...prev, ...createdMetas]);
        applySelectionState([orig.id, ...createdIds], orig.id);
      }

      setCameraViewMode('orbit');
      setIsPlaying(false);
      vp.requestRender();
      showToast(
        `${transforms.length + 1} objek "${orig.name}" disusun (${opts.pattern}${opts.groupTogether ? ' · dalam 1 Grup' : ''})`
      );
    },
    [
      applySelectionState,
      commitNodes,
      plugins,
      pushSceneHistory,
      showToast,
      webglCaps.isSoftwareGl,
      webglCaps.maxAniso,
    ]
  );

  const handleBatchJoinMeshes = useCallback(() => {
    const targets = selectedIds.length >= 2 ? selectedIds : [];
    if (targets.length < 2) {
      showToast('Pilih minimal 2 objek mesh untuk digabung.');
      return;
    }
    const primaryId = selectedId && targets.includes(selectedId) ? selectedId : targets[0];
    const primaryObj = viewportRef.current?.getObject(primaryId);
    const primaryMesh = findEditableMesh(primaryObj ?? null);
    if (!primaryObj || !primaryMesh) {
      showToast('Objek utama tidak memiliki mesh 3D yang bisa digabung.');
      return;
    }
    const otherIds = targets.filter((id) => id !== primaryId);
    const otherEntries: Array<{ id: string; obj: THREE.Object3D }> = [];
    for (const oid of otherIds) {
      const oObj = viewportRef.current?.getObject(oid);
      if (oObj && findEditableMesh(oObj)) {
        otherEntries.push({ id: oid, obj: oObj });
      }
    }
    if (otherEntries.length === 0) {
      showToast('Tidak ada objek mesh 3D lain yang valid untuk digabung.');
      return;
    }
    const isMultiPartHost = primaryObj !== primaryMesh;
    const prevGeo = isMultiPartHost ? null : viewportRef.current?.captureMeshGeometry(primaryId) ?? null;
    pushSceneHistory(
      'Gabung mesh',
      0,
      prevGeo ? { nodeId: primaryId, geometry: prevGeo } : undefined
    );
    if (!isMultiPartHost) {
      viewportRef.current?.pushGeoSnapshot(primaryId);
    }
    const merged = mergeObjectsToGeometry(
      primaryObj,
      otherEntries.map((e) => e.obj),
      isMultiPartHost ? primaryObj : primaryMesh
    );
    if (isMultiPartHost) {
      const vp = viewportRef.current;
      const primaryMeta = nodesRef.current.find((n) => n.id === primaryId);
      if (vp && primaryMeta) {
        const childNodes = nodesRef.current.filter((n) => n.parentId === primaryId && !otherIds.includes(n.id));
        childNodes.forEach((cn) => vp.setObjectParent(cn.id, null, false, cn.parentSocket));
        const rawMat = Array.isArray(primaryMesh.material)
          ? primaryMesh.material[0]?.clone()
          : primaryMesh.material?.clone();
        const joinedMesh = new THREE.Mesh(
          merged,
          rawMat ?? new THREE.MeshStandardMaterial({ color: primaryMeta.material.color })
        );
        joinedMesh.name = primaryMeta.name || primaryObj.name;
        joinedMesh.position.set(primaryMeta.position[0], primaryMeta.position[1], primaryMeta.position[2]);
        joinedMesh.rotation.set(primaryMeta.rotation[0], primaryMeta.rotation[1], primaryMeta.rotation[2]);
        joinedMesh.scale.set(primaryMeta.scale[0], primaryMeta.scale[1], primaryMeta.scale[2]);
        joinedMesh.visible = primaryMeta.visible;
        joinedMesh.castShadow = true;
        joinedMesh.receiveShadow = true;
        cacheObjectForUndo(primaryId);
        vp.removeObject(primaryId);
        vp.registerObject(primaryId, joinedMesh);
        vp.setObjectParent(primaryId, primaryMeta.parentId ?? null, false, primaryMeta.parentSocket);
        childNodes.forEach((cn) => vp.setObjectParent(cn.id, primaryId, false, cn.parentSocket));
      }
    } else {
      primaryMesh.geometry.dispose();
      primaryMesh.geometry = merged;
    }

    const removedSet = new Set(otherEntries.map((e) => e.id));
    otherEntries.forEach((e) => {
      cacheObjectForUndo(e.id);
      viewportRef.current?.removeObject(e.id);
    });
    commitNodes((prev) =>
      prev
        .filter((n) => !removedSet.has(n.id))
        .map((n) => (n.id === primaryId ? { ...n, hasCustomGeometry: true } : n))
    );
    applySelectionState([primaryId], primaryId);
    setSelectedFaceIndices([]);
    setSelectedVertexIds([]);
    viewportRef.current?.refreshEditHandles();
    viewportRef.current?.requestRender();
    showToast(`${otherEntries.length + 1} objek digabung menjadi satu mesh!`);
  }, [selectedIds, selectedId, pushSceneHistory, cacheObjectForUndo, commitNodes, applySelectionState, showToast]);

  // Helper for undo/redo & keyboard shortcuts below will be attached after handleMeshOp defines it;
  // Keyboard Shortcuts (Blender + Video Editor style)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName;
      if (e.key === 'Escape') {
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
          targetEl?.blur();
          return;
        }
        e.preventDefault();
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (aiPromptOpen) {
          setAiPromptOpen(false);
          return;
        }
        if (exportOpen) {
          setExportOpen(false);
          return;
        }
        if (projectModalOpen) {
          setProjectModalOpen(false);
          return;
        }
        if (pluginOpen) {
          setPluginOpen(false);
          return;
        }
        if (glbLibraryOpen) {
          setGlbLibraryOpen(false);
          return;
        }
        if (aiOpen) {
          setAiOpen(false);
          return;
        }
        if (audioPanelOpen) {
          setAudioPanelOpen(false);
          return;
        }
        if (storyboardOpen) {
          setStoryboardOpen(false);
          return;
        }
        if (scriptOpen) {
          setScriptOpen(false);
          return;
        }
        if (uvEditorOpen) {
          setUvEditorOpen(false);
          return;
        }
        if (placeCursorMode) {
          setPlaceCursorMode(false);
          showToast('Mode penempatan 3D Cursor dibatalkan');
          return;
        }
        if (placeOrbitPivotMode) {
          setPlaceOrbitPivotMode(false);
          showToast('Pemilihan titik poros orbit dibatalkan');
          return;
        }
        if (pickLookAtSurfaceMode) {
          setPickLookAtSurfaceMode(false);
          showToast('Pemilihan titik permukaan target dibatalkan');
          return;
        }
        if (boxSelectMode) {
          setBoxSelectMode(false);
          showToast('Mode Seleksi Kotak dimatikan');
          return;
        }
        if (studioMode === 'poly_draw' && polyDrawPoints.length > 0) {
          setPolyDrawPoints([]);
          showToast('Gambar poligon dibatalkan');
          return;
        }
        if (
          studioMode === 'model_edit' &&
          (selectedFaceIndices.length > 0 || selectedVertexIds.length > 0)
        ) {
          setSelectedFaceIndices([]);
          setSelectedVertexIds([]);
          showToast('Pilihan vertex/face dibatalkan');
          return;
        }
        if (studioMode !== 'animate') {
          setStudioMode('animate');
          showToast('Kembali ke mode Objek');
          return;
        }
        if (selectedIds.length > 0 || selectedId) {
          handleClearSelection();
        }
        return;
      }

      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
        return;
      }

      if (showHomeScreen || showTutorialPage || shortcutsOpen) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && studioMode === 'animate') {
        e.preventDefault();
        handleSelectAllNodes();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && studioMode === 'animate' && (selectedIds.length > 0 || selectedId)) {
        e.preventDefault();
        handleBatchDuplicate();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g' && studioMode === 'animate') {
        e.preventDefault();
        if (e.shiftKey) {
          handleUngroupNode();
        } else {
          handleGroupSelectedNodes();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleSceneRedo();
        } else {
          handleSceneUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleSceneRedo();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (
        e.shiftKey &&
        (e.key === 'g' || e.key === 'G') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        e.preventDefault();
        handleSnapSelectionToCursor('origin');
      } else if (e.key === 'g' || e.key === 'G') {
        setTransformMode('translate');
      } else if (e.key === 'r' || e.key === 'R') {
        setTransformMode('rotate');
      } else if ((e.key === 's' || e.key === 'S') && cameraViewMode !== 'director') {
        setTransformMode('scale');
      } else if ((e.key === 'l' || e.key === 'L') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        setTransformSpace((prev) => {
          const next: TransformSpace =
            prev === 'world' ? 'local' : prev === 'local' ? 'normal' : 'world';
          showToast(
            next === 'local'
              ? 'Sumbu Transform: Lokal Objek (L)'
              : next === 'normal'
              ? 'Sumbu Transform: Normal Permukaan (L)'
              : 'Sumbu Transform: Global Dunia (L)'
          );
          return next;
        });
      } else if ((e.key === 'b' || e.key === 'B') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (studioMode === 'animate' || studioMode === 'model_edit') {
          e.preventDefault();
          setBoxSelectMode((prev) => {
            const next = !prev;
            if (next) {
              setPlaceCursorMode(false);
              setPlaceOrbitPivotMode(false);
              showToast('Seleksi Kotak aktif — Seret kotak di viewport (Esc untuk keluar)');
            } else {
              showToast('Seleksi Kotak dimatikan');
            }
            return next;
          });
        }
      } else if (e.shiftKey && (e.key === 'c' || e.key === 'C')) {
        e.preventDefault();
        setCursor3D([0, 0, 0]);
        if (cameraViewMode === 'orbit') {
          viewportRef.current?.setOrbitTarget([0, 0, 0]);
        }
        showToast('3D Cursor & poros orbit direset ke titik pusat (0, 0, 0)');
      } else if (
        (e.key === 'f' || e.key === 'F' || e.code === 'NumpadDecimal' || e.key === '.') &&
        (selectedId || selectedIds.length > 0)
      ) {
        e.preventDefault();
        setCameraViewMode('orbit');
        setIsPlaying(false);
        window.setTimeout(() => viewportRef.current?.focusSelection(), 20);
      } else if ((e.key === 'e' || e.key === 'E') && studioMode === 'model_edit' && editSubMode === 'face' && selectedFaceIndices.length > 0 && selectedId) {
        e.preventDefault();
        const obj = viewportRef.current?.getObject(selectedId);
        const mesh = findEditableMesh(obj ?? null);
        if (mesh) {
          const prevGeo = mesh.geometry.clone();
          pushSceneHistory('Ekstrusi face', 0, { nodeId: selectedId, geometry: prevGeo });
          viewportRef.current?.pushGeoSnapshot(selectedId);
          const { geometry: nextGeo, capFaceIndices } = extrudeFacesWithInfo(
            mesh.geometry,
            selectedFaceIndices,
            extrudeDist
          );
          mesh.geometry.dispose();
          mesh.geometry = nextGeo;
          markNodeCustomGeometry(selectedId);
          setSelectedFaceIndices(capFaceIndices);
          viewportRef.current?.refreshEditHandles();
          viewportRef.current?.requestRender();
          showToast('Face diekstrusi (E)');
        }
      } else if (e.key === 'i' || e.key === 'I') {
        const targets = selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
        if (targets.length > 0) {
          pushSceneHistory('Sisipkan keyframe');
          targets.forEach((id) => insertKeyframeAt(id, currentTime));
          showToast(
            targets.length > 1
              ? `Keyframe disisipkan ke ${targets.length} objek pada ${currentTime.toFixed(2)}s`
              : `Keyframe disisipkan pada ${currentTime.toFixed(2)}s`
          );
        }
      } else if (e.key === 'h' || e.key === 'H') {
        setLeftCollapsed((l) => {
          const next = !l;
          setRightCollapsed(next);
          setTimelineCollapsed(next);
          return next;
        });
      } else if ((e.key === 'Delete' || e.key === 'Backspace' || e.key === 'x' || e.key === 'X') && studioMode === 'model_edit' && selectedId) {
        if (editSubMode === 'face' && selectedFaceIndices.length > 0) {
          e.preventDefault();
          handleMeshOpRef.current('delete_face');
        } else if (editSubMode === 'vertex' && selectedVertexIds.length > 0) {
          e.preventDefault();
          handleMeshOpRef.current('delete_vertices');
        } else if (editSubMode === 'edge' && selectedVertexIds.length >= 2) {
          e.preventDefault();
          handleMeshOpRef.current('delete_edges');
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && (selectedIds.length > 0 || selectedId) && studioMode === 'animate') {
        handleBatchDelete();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedId,
    selectedIds,
    currentTime,
    insertKeyframeAt,
    pushSceneHistory,
    showToast,
    studioMode,
    editSubMode,
    selectedFaceIndices,
    selectedVertexIds,
    polyDrawPoints.length,
    placeCursorMode,
    placeOrbitPivotMode,
    pickLookAtSurfaceMode,
    boxSelectMode,
    showHomeScreen,
    showTutorialPage,
    shortcutsOpen,
    aiPromptOpen,
    exportOpen,
    projectModalOpen,
    pluginOpen,
    glbLibraryOpen,
    aiOpen,
    audioPanelOpen,
    storyboardOpen,
    scriptOpen,
    uvEditorOpen,
    extrudeDist,
    markNodeCustomGeometry,
    cameraViewMode,
    handleSelectAllNodes,
    handleBatchDuplicate,
    handleClearSelection,
    handleBatchDelete,
    handleSceneUndo,
    handleSceneRedo,
    handleGroupSelectedNodes,
    handleUngroupNode,
    handleSnapSelectionToCursor,
  ]);

  const handleDirectorCameraMove = useCallback(
    (cameraNodeId: string, pos: Vec3Tuple, target: Vec3Tuple) => {
      pushSceneHistory('Gerakkan kamera sinema', 450);
      const snappedTime = Number(currentTime.toFixed(2));
      setNodes((prev) =>
        prev.map((n) => {
          if (n.id !== cameraNodeId) return n;
          const shouldRecordKf = autoKey || n.keyframes.length > 0;
          if (!shouldRecordKf) {
            return { ...n, position: pos, cameraTarget: target };
          }
          const nearIdx = n.keyframes.findIndex((k) => Math.abs(k.time - snappedTime) <= 0.15);
          const nextKfs = [...n.keyframes];
          if (nearIdx >= 0) {
            nextKfs[nearIdx] = {
              ...nextKfs[nearIdx],
              position: pos,
              cameraTarget: target,
            };
          } else {
            nextKfs.push({
              id: makeId('kf'),
              time: snappedTime,
              position: pos,
              rotation: n.rotation,
              scale: n.scale,
              cameraTarget: target,
              cameraFov: n.cameraFov ?? 45,
              easing: 'easeInOut',
            });
            nextKfs.sort((a, b) => a.time - b.time);
          }
          return { ...n, position: pos, cameraTarget: target, keyframes: nextKfs };
        })
      );
    },
    [autoKey, currentTime, pushSceneHistory]
  );

  const handleTransformCommit = useCallback(
    (id: string, pos: Vec3Tuple, rot: Vec3Tuple, scl: Vec3Tuple) => {
      pushSceneHistory('Transform objek');
      const hasExistingKfs = (nodesRef.current.find((n) => n.id === id)?.keyframes.length ?? 0) > 0;
      commitNodes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const nextOrbitOffset =
            n.lookAtOrbitEnabled && n.lookAtTargetId
              ? viewportRef.current?.computeLookAtOrbitOffset(id, n.lookAtTargetId)
              : null;
          return {
            ...n,
            position: pos,
            rotation: rot,
            scale: scl,
            ...(nextOrbitOffset ? { lookAtOrbitLocalOffset: nextOrbitOffset } : {}),
          };
        })
      );
      if (autoKey) {
        insertKeyframeAt(id, currentTime, pos, rot, scl);
        showToast(`Auto-Key terekam pada ${currentTime.toFixed(2)}s`);
      } else {
        setStagedPoseNodeIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
        if (hasExistingKfs) {
          showToast(
            `Posisi sementara pada ${currentTime.toFixed(2)}s — tekan I atau klik + Keyframe untuk menyimpan`
          );
        }
      }
    },
    [autoKey, commitNodes, currentTime, insertKeyframeAt, pushSceneHistory, showToast]
  );

  const handleMultiTransformCommit = useCallback(
    (updates: Array<{ id: string; position: Vec3Tuple; rotation: Vec3Tuple; scale: Vec3Tuple }>) => {
      if (updates.length === 0) return;
      pushSceneHistory(`Transform ${updates.length} objek`);
      const byId = new Map(updates.map((u) => [u.id, u]));
      commitNodes((prev) =>
        prev.map((n) => {
          const u = byId.get(n.id);
          if (!u) return n;
          const nextOrbitOffset =
            n.lookAtOrbitEnabled && n.lookAtTargetId
              ? viewportRef.current?.computeLookAtOrbitOffset(n.id, n.lookAtTargetId)
              : null;
          return {
            ...n,
            position: u.position,
            rotation: u.rotation,
            scale: u.scale,
            ...(nextOrbitOffset ? { lookAtOrbitLocalOffset: nextOrbitOffset } : {}),
          };
        })
      );
      if (autoKey) {
        updates.forEach((u) =>
          insertKeyframeAt(u.id, currentTime, u.position, u.rotation, u.scale)
        );
        showToast(`Auto-Key terekam untuk ${updates.length} objek pada ${currentTime.toFixed(2)}s`);
      } else {
        const ids = updates.map((u) => u.id);
        setStagedPoseNodeIds((prev) => Array.from(new Set([...prev, ...ids])));
        const anyHasKfs = updates.some(
          (u) => (nodesRef.current.find((n) => n.id === u.id)?.keyframes.length ?? 0) > 0
        );
        if (anyHasKfs) {
          showToast(
            `Posisi sementara pada ${currentTime.toFixed(2)}s — tekan I atau klik + Keyframe untuk menyimpan`
          );
        }
      }
    },
    [autoKey, commitNodes, currentTime, insertKeyframeAt, pushSceneHistory, showToast]
  );

  const handleUpdateNodeMeta = useCallback((id: string, patch: Partial<SceneNodeMeta>) => {
    pushSceneHistory('Ubah properti objek', 400);
    const hasTransformPatch =
      patch.position !== undefined ||
      patch.rotation !== undefined ||
      patch.scale !== undefined ||
      patch.cameraTarget !== undefined ||
      patch.cameraFov !== undefined;
    if (hasTransformPatch && !autoKey) {
      setStagedPoseNodeIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    }
    const prevNode = nodesRef.current.find((n) => n.id === id);
    const prevEv =
      hasTransformPatch &&
      prevNode &&
      prevNode.keyframes.length > 0 &&
      studioMode === 'animate' &&
      !stagedPoseNodeIdsRef.current.includes(id)
        ? evaluateNodeAtTime(prevNode, currentTimeRef.current)
        : null;
    const effectivePatch: Partial<SceneNodeMeta> = prevEv
      ? {
          position: prevEv.position,
          rotation: prevEv.rotation,
          scale: prevEv.scale,
          ...(prevNode?.kind === 'camera'
            ? {
                cameraTarget: prevEv.cameraTarget ?? prevNode.cameraTarget,
                cameraFov: prevEv.cameraFov ?? prevNode.cameraFov,
              }
            : {}),
          ...patch,
        }
      : patch;
    const nextPos = effectivePatch.position ?? prevNode?.position;
    const nextRot = effectivePatch.rotation ?? prevNode?.rotation;
    const nextScl = effectivePatch.scale ?? prevNode?.scale;
    commitNodes((prev) =>
      prev.map((n) => {
        if (n.id !== id) return n;
        const updated = { ...n, ...effectivePatch };
        const obj = viewportRef.current?.getObject(id);
        if (obj) {
          obj.position.set(updated.position[0], updated.position[1], updated.position[2]);
          obj.rotation.set(updated.rotation[0], updated.rotation[1], updated.rotation[2]);
          obj.scale.set(updated.scale[0], updated.scale[1], updated.scale[2]);
          obj.visible = updated.visible;
          obj.traverse((c) => {
            if ((c as THREE.Light).isLight) {
              const l = c as THREE.Light;
              if (updated.lightColor) l.color.set(updated.lightColor);
              if (updated.lightIntensity !== undefined) l.intensity = updated.lightIntensity;
              if ('distance' in l && updated.lightDistance !== undefined) {
                (l as THREE.PointLight | THREE.SpotLight).distance = updated.lightDistance;
              }
              if ('angle' in l && updated.lightAngle !== undefined) {
                (l as THREE.SpotLight).angle = THREE.MathUtils.degToRad(updated.lightAngle);
              }
              if ('penumbra' in l && updated.lightPenumbra !== undefined) {
                (l as THREE.SpotLight).penumbra = updated.lightPenumbra;
              }
              if ('castShadow' in l && updated.lightCastShadow !== undefined) {
                l.castShadow = !webglCaps.isSoftwareGl && updated.lightCastShadow;
              }
            } else if ((c as THREE.Mesh).isMesh && updated.lightColor && updated.kind === 'light') {
              const bm = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
              if (bm && bm.isMeshBasicMaterial) bm.color.set(updated.lightColor);
            }
          });
          if (effectivePatch.customCallout) {
            updateCallout3DTexture(obj, effectivePatch.customCallout);
          }
          if (effectivePatch.customCounter) {
            updateAnimatedCounterAtTime(obj, effectivePatch.customCounter, currentTimeRef.current);
          }
          if (effectivePatch.customFlowArrow) {
            updateFlowArrowAtTime(obj, effectivePatch.customFlowArrow, currentTimeRef.current);
          }
          if (effectivePatch.customPieChart) {
            updatePieChart3DAtTime(obj, effectivePatch.customPieChart, currentTimeRef.current);
          }
        }
        if (effectivePatch.lookAtOrbitEnabled === false || !updated.lookAtTargetId) {
          updated.lookAtOrbitEnabled = undefined;
          updated.lookAtOrbitLocalOffset = undefined;
        } else if (
          updated.lookAtOrbitEnabled &&
          updated.lookAtTargetId &&
          ((effectivePatch.lookAtOrbitEnabled === true &&
            effectivePatch.lookAtOrbitLocalOffset === undefined) ||
            effectivePatch.position !== undefined ||
            effectivePatch.parentId !== undefined)
        ) {
          const nextOrbitOffset = viewportRef.current?.computeLookAtOrbitOffset(
            id,
            updated.lookAtTargetId
          );
          if (nextOrbitOffset) {
            updated.lookAtOrbitLocalOffset = nextOrbitOffset;
          }
        }
        return updated;
      })
    );
    if (hasTransformPatch && autoKey && studioMode === 'animate' && nextPos && nextRot && nextScl) {
      insertKeyframeAt(id, currentTimeRef.current, nextPos, nextRot, nextScl);
    }
    if (
      (effectivePatch.activeClip !== undefined || effectivePatch.animationSpeed !== undefined) &&
      prevNode
    ) {
      const nextClip =
        effectivePatch.activeClip !== undefined ? effectivePatch.activeClip : prevNode.activeClip;
      const nextSpeed =
        effectivePatch.animationSpeed !== undefined
          ? effectivePatch.animationSpeed
          : prevNode.animationSpeed;
      viewportRef.current?.updateObjectClipPlayback(id, {
        clipName: nextClip,
        speed: nextSpeed ?? 1,
        loop: true,
      });
    }
    viewportRef.current?.requestRender();
  }, [autoKey, commitNodes, insertKeyframeAt, studioMode, webglCaps.isSoftwareGl]);

  const handleUpdateMaterial = useCallback(
    (id: string, patch: Partial<StudioMaterialConfig>) => {
      pushSceneHistory('Ubah material objek', 400);
      const prevNode = nodesRef.current.find((n) => n.id === id);
      const prevEv =
        prevNode &&
        prevNode.keyframes.length > 0 &&
        studioMode === 'animate' &&
        !stagedMaterialNodeIdsRef.current.includes(id)
          ? evaluateNodeAtTime(prevNode, currentTimeRef.current)
          : null;
      const preserveMultiPartColor =
        prevNode?.kind === 'realistic' ||
        prevNode?.assetKey === 'callout_3d' ||
        prevNode?.assetKey === 'counter_3d' ||
        prevNode?.assetKey === 'flow_arrow_3d' ||
        prevNode?.assetKey === 'pie_chart_3d' ||
        Boolean(prevNode?.assetKey?.startsWith('diorama_')) ||
        isExplainerStoryPropId(prevNode?.assetKey) ||
        Boolean(prevNode?.assetKey?.startsWith('explainer_kit_'));
      const baseMaterial: StudioMaterialConfig | undefined = prevNode
        ? {
            ...prevNode.material,
            ...(prevEv?.hasMaterialTrack
              ? {
                  opacity: prevEv.opacity ?? prevNode.material.opacity,
                  emissiveIntensity:
                    prevEv.emissiveIntensity ?? prevNode.material.emissiveIntensity,
                  color:
                    !preserveMultiPartColor && prevEv.color
                      ? prevEv.color
                      : prevNode.material.color,
                }
              : {}),
          }
        : undefined;
      const effectivePatch: Partial<StudioMaterialConfig> = { ...patch };
      if (
        effectivePatch.emissiveIntensity !== undefined &&
        effectivePatch.emissiveIntensity > 0 &&
        effectivePatch.emissive === undefined &&
        baseMaterial &&
        baseMaterial.emissive.toLowerCase() === '#000000'
      ) {
        effectivePatch.emissive =
          baseMaterial.color && baseMaterial.color.toLowerCase() !== '#000000'
            ? baseMaterial.color
            : '#ffffff';
      }

      const touchesAnimatedField =
        effectivePatch.color !== undefined ||
        effectivePatch.opacity !== undefined ||
        effectivePatch.emissiveIntensity !== undefined;

      let shouldStageMaterial = false;
      if (prevNode && prevNode.keyframes.length > 0 && touchesAnimatedField) {
        if (autoKey && studioMode === 'animate') {
          stagedMaterialNodeIdsRef.current = stagedMaterialNodeIdsRef.current.includes(id)
            ? stagedMaterialNodeIdsRef.current
            : [...stagedMaterialNodeIdsRef.current, id];
        } else {
          const isFieldAnimated = (field: 'color' | 'opacity' | 'emissiveIntensity') => {
            const vals = new Set(
              prevNode.keyframes
                .map((k) => k[field])
                .filter((v) => v !== undefined)
            );
            return vals.size > 1;
          };
          shouldStageMaterial =
            (effectivePatch.opacity !== undefined && isFieldAnimated('opacity')) ||
            (effectivePatch.emissiveIntensity !== undefined &&
              isFieldAnimated('emissiveIntensity')) ||
            (effectivePatch.color !== undefined &&
              !preserveMultiPartColor &&
              isFieldAnimated('color'));
        }
      }

      if (shouldStageMaterial) {
        setStagedMaterialNodeIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      }

      commitNodes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const nextMat: StudioMaterialConfig = {
            ...(baseMaterial ?? n.material),
            ...effectivePatch,
          };
          const obj = viewportRef.current?.getObject(id);
          if (obj) {
            const isSingleMeshNode =
              n.kind === 'primitive' ||
              n.kind === 'shape2d' ||
              (n.kind === 'custom_mesh' &&
                n.assetKey !== 'custom_split_part' &&
                !n.assetKey.startsWith('diorama_') &&
                !isExplainerStoryPropId(n.assetKey) &&
                !n.assetKey.startsWith('explainer_kit_'));
            applyMaterialConfigToObject(
              obj,
              nextMat,
              webglCaps.isSoftwareGl,
              webglCaps.maxAniso,
              isSingleMeshNode,
              effectivePatch
            );
          }

          let nextKeyframes = n.keyframes;
          if (n.keyframes.length > 0 && touchesAnimatedField && !(autoKey && studioMode === 'animate')) {
            const isUniformField = (field: 'color' | 'opacity' | 'emissiveIntensity') => {
              const vals = new Set(
                n.keyframes
                  .map((k) => k[field])
                  .filter((v) => v !== undefined)
              );
              return vals.size <= 1;
            };
            const syncOpacity =
              effectivePatch.opacity !== undefined && isUniformField('opacity');
            const syncEmissive =
              effectivePatch.emissiveIntensity !== undefined &&
              isUniformField('emissiveIntensity');
            const syncColor =
              effectivePatch.color !== undefined &&
              n.kind !== 'realistic' &&
              isUniformField('color');
            if (syncOpacity || syncEmissive || syncColor) {
              nextKeyframes = n.keyframes.map((k) => ({
                ...k,
                ...(syncOpacity ? { opacity: nextMat.opacity } : {}),
                ...(syncEmissive ? { emissiveIntensity: nextMat.emissiveIntensity } : {}),
                ...(syncColor ? { color: nextMat.color } : {}),
              }));
            }
          }

          return { ...n, material: nextMat, keyframes: nextKeyframes };
        })
      );

      if (autoKey && studioMode === 'animate' && touchesAnimatedField && prevNode && prevNode.keyframes.length > 0) {
        insertKeyframeAt(id, currentTimeRef.current);
      }

      viewportRef.current?.requestRender();
    },
    [autoKey, commitNodes, insertKeyframeAt, pushSceneHistory, studioMode, webglCaps]
  );

  const handleImportFiles = useCallback(
    async (files: FileList, dropPos: Vec3Tuple = [0, 0, 0]) => {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const ext = file.name.split('.').pop()?.toLowerCase();

        // Check if user dropped a saved Kinetix project (.kinetix3d.json) or plugin file
        if (ext === 'json' || ext === 'js' || ext === 'mjs') {
          try {
            const text = await file.text();
            if (ext === 'json') {
              try {
                const projData = parseProjectJsonText(text);
                handleLoadProjectData(projData);
                continue;
              } catch {
                // Not a project file; try parsing as plugin below
              }
            }
            const pl = parsePluginInput(text);
            setPlugins((prev) => [...prev.filter((p) => p.id !== pl.id), pl]);
            showToast(`Plugin "${pl.name}" berhasil dipasang!`);
            continue;
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Gagal membaca file JSON/Plugin.');
            continue;
          }
        }

        try {
          const res = await importThreeAssetFromFile(file);
          pushSceneHistory('Impor objek 3D');
          const id = makeId('imp');
          const offsetPos: Vec3Tuple = [dropPos[0] + i * 1.2, dropPos[1], dropPos[2]];
          res.object.position.set(offsetPos[0], offsetPos[1], offsetPos[2]);
          viewportRef.current?.registerObject(id, res.object, res.clips);
          const node: SceneNodeMeta = {
            id,
            name: res.name,
            kind: 'imported',
            assetKey: file.name,
            visible: true,
            locked: false,
            position: offsetPos,
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            material: { ...DEFAULT_MATERIAL_CONFIG },
            keyframes: [],
            animationClips: res.clips.map((c) => c.name || 'Animasi'),
          };
          commitNodes((prev) => [...prev, node]);
          applySelectionState([id], id);
          setCameraViewMode('orbit');
          setIsPlaying(false);
          window.setTimeout(() => viewportRef.current?.focusObject(id), 40);
          showToast(`Berhasil mengimpor "${res.name}"${res.clips.length > 0 ? ` (${res.clips.length} animasi bawaan)` : ''}`);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal mengimpor aset 3D.');
        }
      }
    },
    [applySelectionState, commitNodes, showToast, handleLoadProjectData, pushSceneHistory]
  );

  const handleImportUrl = useCallback(
    async (url: string) => {
      const res = await importThreeAssetFromUrl(url);
      pushSceneHistory('Impor objek URL');
      const id = makeId('url');
      const pos: Vec3Tuple = [...cursor3D];
      res.object.position.set(pos[0], pos[1], pos[2]);
      viewportRef.current?.registerObject(id, res.object, res.clips);
      const node: SceneNodeMeta = {
        id,
        name: res.name,
        kind: 'imported',
        assetKey: url,
        visible: true,
        locked: false,
        position: pos,
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        material: { ...DEFAULT_MATERIAL_CONFIG },
        keyframes: [],
        animationClips: res.clips.map((c) => c.name),
      };
      commitNodes((prev) => [...prev, node]);
      applySelectionState([id], id);
      setCameraViewMode('orbit');
      setIsPlaying(false);
      window.setTimeout(() => viewportRef.current?.focusObject(id), 40);
      showToast(`Aset "${res.name}" dimuat dari URL`);
    },
    [applySelectionState, commitNodes, showToast, cursor3D, pushSceneHistory]
  );

  const handleGenerateSketchModel = useCallback(
    (pts: Point2D[], opts: SketchBuildOptions, name: string) => {
      pushSceneHistory('Buat model sketsa');
      const geo = buildGeometryFrom2DSketch(pts, opts);
      const matCfg: StudioMaterialConfig = {
        ...DEFAULT_MATERIAL_CONFIG,
        color: '#f59e0b',
        roughness: 0.3,
        metalness: 0.2,
        doubleSided: opts.mode === 'shape2d',
      };
      const mat = new THREE.MeshPhysicalMaterial({
        color: matCfg.color,
        roughness: matCfg.roughness,
        metalness: matCfg.metalness,
        side: opts.mode === 'shape2d' ? THREE.DoubleSide : THREE.FrontSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const id = makeId('sketch');
      const pos: Vec3Tuple = [...cursor3D];
      mesh.position.set(pos[0], pos[1], pos[2]);
      viewportRef.current?.registerObject(id, mesh);
      const node: SceneNodeMeta = {
        id,
        name,
        kind: opts.mode === 'shape2d' ? 'shape2d' : 'custom_mesh',
        assetKey: `sketch_${opts.mode}`,
        visible: true,
        locked: false,
        position: pos,
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        material: matCfg,
        keyframes: [],
        hasCustomGeometry: true,
      };
      commitNodes((prev) => [...prev, node]);
      applySelectionState([id], id);
      setCameraViewMode('orbit');
      setIsPlaying(false);
      window.setTimeout(() => viewportRef.current?.focusObject(id), 40);
      showToast(`Model "${name}" (${opts.mode}) dibuat!`);
    },
    [applySelectionState, commitNodes, showToast, cursor3D, pushSceneHistory]
  );

  const handleQuickCreateManualMesh = useCallback(
    (starter: ManualStarterKind) => {
      pushSceneHistory('Buat model manual');
      const geo = createManualStarterGeometry(starter);
      const labelMap: Record<ManualStarterKind, string> = {
        cube: 'Model Kubus Manual',
        cylinder: 'Model Silinder Manual',
        sphere: 'Model Bola Manual',
        cone: 'Model Kerucut Manual',
        torus: 'Model Torus Manual',
        plane: 'Model Plane Manual',
      };
      const matCfg: StudioMaterialConfig = {
        ...DEFAULT_MATERIAL_CONFIG,
        color: '#9aa4b2',
        roughness: 0.62,
        metalness: 0.06,
        doubleSided: starter === 'plane',
      };
      const mat = new THREE.MeshPhysicalMaterial({
        color: matCfg.color,
        roughness: matCfg.roughness,
        metalness: matCfg.metalness,
        side: starter === 'plane' ? THREE.DoubleSide : THREE.FrontSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const id = makeId('manual');
      const pos: Vec3Tuple = [...cursor3D];
      mesh.position.set(pos[0], pos[1], pos[2]);
      viewportRef.current?.registerObject(id, mesh);
      const node: SceneNodeMeta = {
        id,
        name: labelMap[starter],
        kind: 'custom_mesh',
        assetKey: `manual_${starter}`,
        visible: true,
        locked: false,
        position: pos,
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        material: matCfg,
        keyframes: [],
        hasCustomGeometry: true,
      };
      commitNodes((prev) => [...prev, node]);
      applySelectionState([id], id);
      setSelectedFaceIndices([]);
      setSelectedVertexIds([]);
      setIsPlaying(false);
      setCameraViewMode('orbit');
      setStudioMode('model_edit');
      setEditSubMode('face');
      window.setTimeout(() => viewportRef.current?.focusObject(id), 40);
      showToast(`${labelMap[starter]} dibuat di 3D Cursor — langsung edit!`);
    },
    [applySelectionState, commitNodes, showToast, cursor3D, pushSceneHistory]
  );

  const handleCommitPolyDraw = useCallback(() => {
    if (polyDrawPoints.length < 2) return;
    pushSceneHistory('Buat model Poly-Pen');
    const vecs = polyDrawPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const geo = buildGeometryFrom3DPoints(vecs, polyDrawOutput, polyDrawParam);
    const matCfg: StudioMaterialConfig = {
      ...DEFAULT_MATERIAL_CONFIG,
      color: '#a78bfa',
      roughness: 0.32,
      metalness: 0.25,
      doubleSided: polyDrawOutput === 'wall' || polyDrawOutput === 'lathe',
    };
    const mat = new THREE.MeshPhysicalMaterial({
      color: matCfg.color,
      roughness: matCfg.roughness,
      metalness: matCfg.metalness,
      side: matCfg.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const id = makeId('poly');
    viewportRef.current?.registerObject(id, mesh);
    const node: SceneNodeMeta = {
      id,
      name: `Model Poly-Pen (${polyDrawOutput})`,
      kind: 'custom_mesh',
      assetKey: `poly_${polyDrawOutput}`,
      visible: true,
      locked: false,
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      material: matCfg,
      keyframes: [],
      hasCustomGeometry: true,
    };
    commitNodes((prev) => [...prev, node]);
    applySelectionState([id], id);
    setPolyDrawPoints([]);
    setStudioMode('model_edit');
    setEditSubMode('vertex');
    showToast('Model Poly-Pen 3D berhasil dibuat!');
  }, [applySelectionState, commitNodes, polyDrawPoints, polyDrawOutput, polyDrawParam, pushSceneHistory, showToast]);

  const handleFlattenModelMeshes = useCallback(
    (nodeId: string) => {
      const vp = viewportRef.current;
      const primaryObj = vp?.getObject(nodeId);
      const primaryMesh = findEditableMesh(primaryObj ?? null);
      const targetNode = nodesRef.current.find((n) => n.id === nodeId);
      if (!vp || !primaryObj || !primaryMesh || !targetNode) {
        showToast('Model ini belum memiliki mesh 3D yang bisa disatukan.');
        return;
      }
      let ownMeshCount = 0;
      const walkOwn = (cur: THREE.Object3D, isRoot: boolean) => {
        if (!isRoot && cur.userData?.nodeId) return;
        const m = cur as THREE.Mesh;
        if (m.isMesh && !m.userData?.isHelperMesh) {
          ownMeshCount += 1;
        }
        for (const ch of cur.children) walkOwn(ch, false);
      };
      walkOwn(primaryObj, true);
      if (ownMeshCount <= 1) {
        showToast('Model ini sudah berupa 1 mesh tunggal — langsung siap di-Edit Mesh atau Sculpt!');
        return;
      }
      pushSceneHistory('Satukan sub-mesh model', 0);
      const merged = mergeObjectsToGeometry(primaryObj, [], primaryObj);
      const existingChildNodes = nodesRef.current.filter((n) => n.parentId === nodeId);
      existingChildNodes.forEach((cn) => {
        vp.setObjectParent(cn.id, null, false, cn.parentSocket);
      });
      const rawMat = Array.isArray(primaryMesh.material)
        ? primaryMesh.material[0]?.clone()
        : primaryMesh.material?.clone();
      const flatMesh = new THREE.Mesh(
        merged,
        rawMat ?? new THREE.MeshStandardMaterial({ color: targetNode.material.color })
      );
      flatMesh.name = targetNode.name || primaryObj.name;
      flatMesh.position.set(targetNode.position[0], targetNode.position[1], targetNode.position[2]);
      flatMesh.rotation.set(targetNode.rotation[0], targetNode.rotation[1], targetNode.rotation[2]);
      flatMesh.scale.set(targetNode.scale[0], targetNode.scale[1], targetNode.scale[2]);
      flatMesh.visible = targetNode.visible;
      flatMesh.castShadow = true;
      flatMesh.receiveShadow = true;
      cacheObjectForUndo(nodeId);
      vp.removeObject(nodeId);
      vp.registerObject(nodeId, flatMesh);
      vp.setObjectParent(nodeId, targetNode.parentId ?? null, false, targetNode.parentSocket);
      existingChildNodes.forEach((cn) => {
        vp.setObjectParent(cn.id, nodeId, false, cn.parentSocket);
      });
      commitNodes((prev) =>
        prev.map((n) => (n.id === nodeId ? { ...n, hasCustomGeometry: true } : n))
      );
      setSelectedFaceIndices([]);
      setSelectedVertexIds([]);
      vp.refreshEditHandles();
      vp.requestRender();
      showToast(`${ownMeshCount} sub-mesh disatukan — seluruh model kini bisa di-Edit & Sculpt!`);
    },
    [cacheObjectForUndo, commitNodes, pushSceneHistory, showToast]
  );

  const handleAutoRigHumanoid = useCallback(
    (nodeId: string, enable = true) => {
      const vp = viewportRef.current;
      const hostObj = vp?.getObject(nodeId);
      const targetNode = nodesRef.current.find((n) => n.id === nodeId);
      if (!vp || !hostObj || !targetNode) return;

      if (!enable) {
        if (!hostObj.userData.__autoRigApplied && !targetNode.autoRigHumanoid) return;
        pushSceneHistory('Lepas Auto-Rig Manusia', 0);
        removeAutoRigHumanoid(hostObj);
        const nextNodes = nodesRef.current.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                autoRigHumanoid: false,
                characterAction: undefined,
                characterSpeed: undefined,
              }
            : n
        );
        nodesRef.current = nextNodes;
        setNodes(nextNodes);
        vp.requestRender();
        showToast('Auto-Rig dilepas — model kembali ke bentuk statis aslinya.');
        return;
      }

      if (hostObj.userData.__autoRigApplied) {
        removeAutoRigHumanoid(hostObj);
      }
      const matchedLib = glbLibraryItemsRef.current.find((it) => it.url === targetNode.assetKey);
      const nextAction =
        targetNode.characterAction && targetNode.characterAction !== 'none'
          ? targetNode.characterAction
          : 'walk';
      const nextSpeed = targetNode.characterSpeed ?? 1;

      const rigRes = autoRigStaticHumanoid(hostObj, {
        frontAxis: matchedLib?.frontAxis ?? '+z',
        initialAction: nextAction,
        initialSpeed: nextSpeed,
        initialTime: currentTimeRef.current,
      });

      if (!rigRes || !rigRes.ok) {
        showToast('Model belum memiliki mesh 3D yang bisa dipasang Auto-Rig manusia.');
        return;
      }

      pushSceneHistory('Auto-Rig Manusia', 0);
      const nextNodes = nodesRef.current.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              autoRigHumanoid: true,
              characterAction: nextAction,
              characterSpeed: nextSpeed,
            }
          : n
      );
      nodesRef.current = nextNodes;
      setNodes(nextNodes);
      setStudioMode('animate');
      setIsPlaying(true);
      vp.requestRender();
      showToast(
        `Auto-Rig aktif (${rigRes.detectedPose.toUpperCase()}, 15 tulang) — karakter siap berjalan & dianimasikan!`
      );
    },
    [pushSceneHistory, showToast]
  );

  const handleSplitModelParts = useCallback(
    (nodeId: string) => {
      const vp = viewportRef.current;
      const targetObj = vp?.getObject(nodeId);
      const targetNode = nodesRef.current.find((n) => n.id === nodeId);
      if (!vp || !targetObj || !targetNode) return;

      if (targetObj.userData.__autoRigApplied) {
        showToast('Lepas Auto-Rig terlebih dahulu sebelum memecah bagian model.');
        return;
      }

      const parts = buildSplitModelParts(targetObj, targetNode.name);
      if (parts.length === 0) {
        showToast(
          'Model ini berupa 1 mesh tunggal yang menyatu utuh. Gunakan Auto-Rig Manusia atau Mode Edit Mesh untuk memodifikasinya.'
        );
        return;
      }

      pushSceneHistory('Pecah Bagian Model', 0);

      // Temporarily detach existing child SceneNodeMeta objects so replacing root mesh won't strip them
      const existingChildNodes = nodesRef.current.filter((n) => n.parentId === nodeId);
      existingChildNodes.forEach((cn) => {
        vp.setObjectParent(cn.id, null, false, cn.parentSocket);
      });

      const groupObj = new THREE.Group();
      groupObj.name = targetNode.name || 'Model_Terpisah';
      groupObj.position.copy(targetObj.position);
      groupObj.rotation.copy(targetObj.rotation);
      groupObj.scale.copy(targetObj.scale);
      groupObj.visible = targetNode.visible;

      cacheObjectForUndo(nodeId);
      vp.removeObject(nodeId);
      vp.registerObject(nodeId, groupObj);
      vp.setObjectParent(nodeId, targetNode.parentId ?? null, false, targetNode.parentSocket);

      const newPartNodes: SceneNodeMeta[] = [];
      for (const part of parts) {
        const partId = makeId('part');
        part.mesh.position.set(part.center[0], part.center[1], part.center[2]);
        vp.registerObject(partId, part.mesh);
        vp.setObjectParent(partId, nodeId, false);
        newPartNodes.push({
          id: partId,
          name: part.name,
          kind: 'custom_mesh',
          assetKey: 'custom_split_part',
          parentId: nodeId,
          visible: true,
          locked: false,
          position: [...part.center],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          material: {
            ...DEFAULT_MATERIAL_CONFIG,
            ...part.materialConfig,
          },
          hasCustomGeometry: true,
          keyframes: [],
        });
      }

      existingChildNodes.forEach((cn) => {
        vp.setObjectParent(cn.id, nodeId, false, cn.parentSocket);
      });

      const updatedBase = nodesRef.current.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              kind: 'group' as const,
              assetKey: 'split_group',
              hasCustomGeometry: undefined,
              pivotOffset: undefined,
              autoRigHumanoid: undefined,
              characterAction: undefined,
              characterSpeed: undefined,
              animationClips: undefined,
              activeClip: undefined,
            }
          : n
      );
      const nextNodes = [...updatedBase, ...newPartNodes];
      nodesRef.current = nextNodes;
      setNodes(nextNodes);
      if (newPartNodes[0]) {
        applySelectionState([newPartNodes[0].id], newPartNodes[0].id);
      }
      vp.requestRender();
      showToast(
        `Model dipecah menjadi ${newPartNodes.length} bagian terpisah di dalam grup "${targetNode.name}"!`
      );
    },
    [applySelectionState, cacheObjectForUndo, pushSceneHistory, showToast]
  );

  const handleJoinNodeWith = useCallback(
    (otherNodeId: string) => {
      if (!selectedId || selectedId === otherNodeId) return;
      const vp = viewportRef.current;
      const primaryObj = vp?.getObject(selectedId);
      const otherObj = vp?.getObject(otherNodeId);
      const primaryMesh = findEditableMesh(primaryObj ?? null);
      const primaryMeta = nodesRef.current.find((n) => n.id === selectedId);
      if (!vp || !primaryObj || !otherObj || !primaryMesh || !primaryMeta) {
        showToast('Pastikan kedua objek memiliki mesh 3D yang valid.');
        return;
      }
      const isMultiPartHost = primaryObj !== primaryMesh;
      const prevGeo = isMultiPartHost ? null : primaryMesh.geometry.clone();
      pushSceneHistory(
        'Gabung mesh',
        0,
        prevGeo ? { nodeId: selectedId, geometry: prevGeo } : undefined
      );
      if (!isMultiPartHost) {
        vp.pushGeoSnapshot(selectedId);
      }
      const merged = mergeObjectsToGeometry(
        primaryObj,
        [otherObj],
        isMultiPartHost ? primaryObj : primaryMesh
      );
      if (isMultiPartHost) {
        const childNodes = nodesRef.current.filter(
          (n) => n.parentId === selectedId && n.id !== otherNodeId
        );
        childNodes.forEach((cn) => vp.setObjectParent(cn.id, null, false, cn.parentSocket));
        const rawMat = Array.isArray(primaryMesh.material)
          ? primaryMesh.material[0]?.clone()
          : primaryMesh.material?.clone();
        const joinedMesh = new THREE.Mesh(
          merged,
          rawMat ?? new THREE.MeshStandardMaterial({ color: primaryMeta.material.color })
        );
        joinedMesh.name = primaryMeta.name || primaryObj.name;
        joinedMesh.position.set(primaryMeta.position[0], primaryMeta.position[1], primaryMeta.position[2]);
        joinedMesh.rotation.set(primaryMeta.rotation[0], primaryMeta.rotation[1], primaryMeta.rotation[2]);
        joinedMesh.scale.set(primaryMeta.scale[0], primaryMeta.scale[1], primaryMeta.scale[2]);
        joinedMesh.visible = primaryMeta.visible;
        joinedMesh.castShadow = true;
        joinedMesh.receiveShadow = true;
        cacheObjectForUndo(selectedId);
        vp.removeObject(selectedId);
        vp.registerObject(selectedId, joinedMesh);
        vp.setObjectParent(selectedId, primaryMeta.parentId ?? null, false, primaryMeta.parentSocket);
        childNodes.forEach((cn) => vp.setObjectParent(cn.id, selectedId, false, cn.parentSocket));
      } else {
        primaryMesh.geometry.dispose();
        primaryMesh.geometry = merged;
      }

      const removeIds = collectWithDescendants([otherNodeId], nodesRef.current);
      const removeSet = new Set(removeIds);
      removeIds.forEach((rid) => {
        cacheObjectForUndo(rid);
        vp.removeObject(rid);
      });
      commitNodes((prev) =>
        prev
          .filter((n) => !removeSet.has(n.id))
          .map((n) => {
            const clearedLookAt =
              n.lookAtTargetId && removeSet.has(n.lookAtTargetId)
                ? {
                    lookAtTargetId: undefined,
                    lookAtSurfaceMode: undefined,
                    lookAtTargetLocalPoint: undefined,
                    lookAtTargetMeshPath: undefined,
                    lookAtOrbitEnabled: undefined,
                    lookAtOrbitLocalOffset: undefined,
                  }
                : {};
            return n.id === selectedId
              ? { ...n, ...clearedLookAt, hasCustomGeometry: true }
              : clearedLookAt.lookAtTargetId !== undefined || (n.lookAtTargetId && removeSet.has(n.lookAtTargetId))
              ? { ...n, ...clearedLookAt }
              : n;
          })
      );
      setSelectedFaceIndices([]);
      setSelectedVertexIds([]);
      vp.refreshEditHandles();
      vp.requestRender();
      showToast('Dua objek berhasil digabung menjadi satu mesh!');
    },
    [selectedId, pushSceneHistory, cacheObjectForUndo, commitNodes, showToast]
  );

  const handleMeshOp = useCallback(
    (op: MeshOperationId) => {
      if (!selectedId) return;
      const obj = viewportRef.current?.getObject(selectedId);
      const mesh = findEditableMesh(obj ?? null);
      if (!mesh) {
        showToast('Pilih objek mesh 3D terlebih dahulu.');
        return;
      }

      const needsFaces =
        op === 'extrude_face' ||
        op === 'inset_face' ||
        op === 'poke_face' ||
        op === 'subdivide_faces' ||
        op === 'delete_face';
      if (needsFaces && selectedFaceIndices.length === 0) {
        showToast('Klik salah satu bidang (face) di mode Edit Mesh terlebih dahulu.');
        return;
      }

      if ((op === 'delete_vertices' || op === 'dissolve_vertices') && selectedVertexIds.length === 0) {
        showToast('Pilih minimal 1 vertex di mode Edit Mesh terlebih dahulu.');
        return;
      }
      if (op === 'merge_vertices' && selectedVertexIds.length < 2) {
        showToast('Pilih minimal 2 vertex (Shift+Klik) untuk digabung.');
        return;
      }
      if ((op === 'delete_edges' || op === 'collapse_edges') && selectedVertexIds.length < 2) {
        showToast('Pilih minimal 1 rusuk (edge) di mode Edit Mesh terlebih dahulu.');
        return;
      }

      const prevGeo = mesh.geometry.clone();
      const commitGeoHistory = (label: string) => {
        pushSceneHistory(label, 0, { nodeId: selectedId, geometry: prevGeo });
        viewportRef.current?.pushGeoSnapshot(selectedId);
      };

      if (op === 'subdivide') {
        commitGeoHistory('Subdivisi mesh');
        const nextGeo = subdivideGeometry(mesh.geometry);
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        showToast('Mesh disubdivisi (×4 segitiga)');
      } else if (op === 'subdivide_smooth') {
        commitGeoHistory('Subdivisi halus organik');
        const nextGeo = subdivideSmoothGeometry(mesh.geometry, 0.52);
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        showToast('Subdivisi Halus Organik (×4 + relaksasi) diterapkan');
      } else if (op === 'subdivide_local') {
        commitGeoHistory('Subdivisi area lokal');
        const box = new THREE.Box3();
        const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
        const idxAttr = mesh.geometry.index;
        if (selectedFaceIndices.length > 0) {
          const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
          for (const fi of selectedFaceIndices) {
            if (fi < 0 || fi >= triCount) continue;
            for (let k = 0; k < 3; k++) {
              const vi = idxAttr ? idxAttr.getX(fi * 3 + k) : fi * 3 + k;
              box.expandByPoint(new THREE.Vector3().fromBufferAttribute(posAttr, vi));
            }
          }
        }
        if (box.isEmpty()) {
          mesh.geometry.computeBoundingBox();
          if (mesh.geometry.boundingBox) box.copy(mesh.geometry.boundingBox);
        }
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const rad = Math.max(0.25, size.length() * 0.45);
        const nextGeo =
          subdivideLocalBrushArea(mesh.geometry, center, rad, 36000) ??
          subdivideGeometry(mesh.geometry);
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        setSelectedFaceIndices([]);
        showToast('Detail poligon area lokal ditambahkan');
      } else if (op === 'loop_cut_x' || op === 'loop_cut_y' || op === 'loop_cut_z') {
        const axis = op === 'loop_cut_x' ? 'x' : op === 'loop_cut_y' ? 'y' : 'z';
        let planeCoord: number | undefined;
        if (selectedFaceIndices.length > 0) {
          const box = new THREE.Box3();
          const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
          const idxAttr = mesh.geometry.index;
          const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
          for (const fi of selectedFaceIndices) {
            if (fi < 0 || fi >= triCount) continue;
            for (let k = 0; k < 3; k++) {
              const vi = idxAttr ? idxAttr.getX(fi * 3 + k) : fi * 3 + k;
              box.expandByPoint(new THREE.Vector3().fromBufferAttribute(posAttr, vi));
            }
          }
          if (!box.isEmpty()) {
            planeCoord = box.getCenter(new THREE.Vector3())[axis];
          }
        }
        commitGeoHistory(`Loop Cut ${axis.toUpperCase()}`);
        const nextGeo = loopCutGeometry(mesh.geometry, axis, planeCoord);
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        setSelectedFaceIndices([]);
        showToast(`Loop Cut sumbu ${axis.toUpperCase()} diterapkan`);
      } else if (op === 'smooth') {
        commitGeoHistory('Haluskan mesh');
        smoothGeometry(mesh.geometry, 0.42);
        showToast('Mesh dihaluskan');
      } else if (op === 'solidify') {
        commitGeoHistory('Solidify mesh');
        const nextGeo = solidifyGeometry(mesh.geometry, 0.14);
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        showToast('Solidify: ketebalan dinding ditambahkan');
      } else if (op === 'mirror_x') {
        commitGeoHistory('Mirror Simetri X');
        const nextGeo = mirrorXGeometry(mesh.geometry);
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        showToast('Mirror Simetri X diterapkan');
      } else if (op === 'bevel') {
        commitGeoHistory('Bevel mesh');
        const nextGeo = bevelGeometry(mesh.geometry, 0.1);
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        showToast('Bevel / Chamfer diterapkan');
      } else if (op === 'bend') {
        commitGeoHistory('Bend mesh');
        bendGeometry(mesh.geometry, Math.PI * 0.42);
        showToast('Bend modifier diterapkan');
      } else if (op === 'noise') {
        commitGeoHistory('Displace noise');
        displaceNoiseGeometry(mesh.geometry, 0.08, 3.2);
        showToast('Displace noise diterapkan');
      } else if (op === 'twist') {
        commitGeoHistory('Twist mesh');
        twistGeometry(mesh.geometry, Math.PI * 0.45);
        showToast('Twist modifier diterapkan');
      } else if (op === 'taper') {
        commitGeoHistory('Taper mesh');
        taperGeometry(mesh.geometry, 0.35);
        showToast('Taper modifier diterapkan');
      } else if (op === 'extrude_face') {
        commitGeoHistory('Ekstrusi face');
        const { geometry: nextGeo, capFaceIndices } = extrudeFacesWithInfo(
          mesh.geometry,
          selectedFaceIndices,
          extrudeDist
        );
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        setSelectedFaceIndices(capFaceIndices);
        showToast('Face diekstrusi');
      } else if (op === 'inset_face') {
        commitGeoHistory('Inset face');
        const nextGeo = insetFaces(mesh.geometry, selectedFaceIndices, insetRatio);
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        setSelectedFaceIndices([]);
        showToast('Inset face diterapkan');
      } else if (op === 'poke_face') {
        commitGeoHistory('Poke face');
        const nextGeo = pokeFaces(mesh.geometry, selectedFaceIndices, 0.22);
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        setSelectedFaceIndices([]);
        showToast('Poke face diterapkan');
      } else if (op === 'subdivide_faces') {
        commitGeoHistory('Subdivisi face');
        const nextGeo = subdivideSelectedFaces(mesh.geometry, selectedFaceIndices);
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        setSelectedFaceIndices([]);
        showToast('Face dipilih disubdivisi ×4');
      } else if (op === 'delete_face') {
        const prevTris = mesh.geometry.index
          ? mesh.geometry.index.count / 3
          : mesh.geometry.attributes.position.count / 3;
        const nextGeo = deleteSelectedFaces(mesh.geometry, selectedFaceIndices);
        const nextTris = nextGeo.attributes.position.count / 3;
        if (nextTris >= prevTris) {
          prevGeo.dispose();
          nextGeo.dispose();
          showToast('Minimal 1 segitiga harus tersisa pada mesh.');
          return;
        }
        commitGeoHistory('Hapus face');
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        setSelectedFaceIndices([]);
        showToast('Face dihapus');
      } else if (op === 'delete_vertices') {
        const prevTris = mesh.geometry.index
          ? mesh.geometry.index.count / 3
          : mesh.geometry.attributes.position.count / 3;
        const nextGeo = deleteSelectedVertices(mesh.geometry, selectedVertexIds);
        const nextTris = nextGeo.attributes.position.count / 3;
        if (nextTris >= prevTris) {
          prevGeo.dispose();
          nextGeo.dispose();
          showToast('Minimal 1 segitiga harus tersisa pada mesh.');
          return;
        }
        commitGeoHistory('Hapus vertex');
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        showToast('Vertex & face terhubung dihapus');
      } else if (op === 'dissolve_vertices') {
        const prevTris = mesh.geometry.index
          ? mesh.geometry.index.count / 3
          : mesh.geometry.attributes.position.count / 3;
        const nextGeo = dissolveSelectedVertices(mesh.geometry, selectedVertexIds);
        const nextTris = nextGeo.attributes.position.count / 3;
        if (nextTris >= prevTris) {
          prevGeo.dispose();
          nextGeo.dispose();
          showToast('Tidak dapat men-dissolve seluruh mesh (minimal 1 segitiga).');
          return;
        }
        commitGeoHistory('Dissolve vertex');
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        showToast('Vertex di-dissolve & bidang disambung ulang');
      } else if (op === 'merge_vertices') {
        const prevTris = mesh.geometry.index
          ? mesh.geometry.index.count / 3
          : mesh.geometry.attributes.position.count / 3;
        const nextGeo = mergeSelectedVertices(mesh.geometry, selectedVertexIds);
        const nextTris = nextGeo.attributes.position.count / 3;
        if (nextTris >= prevTris) {
          prevGeo.dispose();
          nextGeo.dispose();
          showToast('Minimal 1 segitiga harus tersisa pada mesh.');
          return;
        }
        commitGeoHistory('Gabung vertex');
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        showToast('Vertex terpilih digabung ke titik tengah');
      } else if (op === 'delete_edges') {
        const prevTris = mesh.geometry.index
          ? mesh.geometry.index.count / 3
          : mesh.geometry.attributes.position.count / 3;
        const nextGeo = deleteSelectedEdges(mesh.geometry, selectedVertexIds);
        const nextTris = nextGeo.attributes.position.count / 3;
        if (nextTris >= prevTris) {
          prevGeo.dispose();
          nextGeo.dispose();
          showToast('Pilih rusuk yang valid & sisakan minimal 1 segitiga.');
          return;
        }
        commitGeoHistory('Hapus rusuk');
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        showToast('Rusuk & face terkait dihapus');
      } else if (op === 'collapse_edges') {
        const prevTris = mesh.geometry.index
          ? mesh.geometry.index.count / 3
          : mesh.geometry.attributes.position.count / 3;
        const nextGeo = collapseSelectedEdges(mesh.geometry, selectedVertexIds);
        const nextTris = nextGeo.attributes.position.count / 3;
        if (nextTris >= prevTris) {
          prevGeo.dispose();
          nextGeo.dispose();
          showToast('Pilih rusuk yang valid & sisakan minimal 1 segitiga.');
          return;
        }
        commitGeoHistory('Collapse rusuk');
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        showToast('Rusuk di-collapse tanpa meninggalkan lubang');
      } else if (op === 'flip_normals') {
        commitGeoHistory('Balik normal face');
        const nextGeo = flipFaceNormals(mesh.geometry, selectedFaceIndices);
        mesh.geometry.dispose();
        mesh.geometry = nextGeo;
        showToast('Normal permukaan dibalik');
      } else if (op === 'center_pivot') {
        prevGeo.dispose();
        handleShiftPivot(selectedId, 'bottom');
        return;
      } else {
        prevGeo.dispose();
      }

      markNodeCustomGeometry(selectedId);
      setSelectedVertexIds([]);
      viewportRef.current?.refreshEditHandles();
      viewportRef.current?.requestRender();
    },
    [
      selectedId,
      selectedFaceIndices,
      selectedVertexIds,
      extrudeDist,
      insetRatio,
      pushSceneHistory,
      showToast,
      markNodeCustomGeometry,
      handleShiftPivot,
    ]
  );
  handleMeshOpRef.current = handleMeshOp;

  const handleDuplicateNode = useCallback(
    (id: string) => {
      duplicateNodeRoots([id]);
    },
    [duplicateNodeRoots]
  );

  const handleDeleteNode = useCallback(
    (id: string) => {
      pushSceneHistory('Hapus objek');
      const allToRemove = collectWithDescendants([id], nodesRef.current);
      const removeSet = new Set(allToRemove);
      allToRemove.forEach((rid) => {
        cacheObjectForUndo(rid);
        viewportRef.current?.removeObject(rid);
      });
      commitNodes((prev) =>
        prev
          .filter((n) => !removeSet.has(n.id))
          .map((n) =>
            n.lookAtTargetId && removeSet.has(n.lookAtTargetId)
              ? {
                  ...n,
                  lookAtTargetId: undefined,
                  lookAtSurfaceMode: undefined,
                  lookAtTargetLocalPoint: undefined,
                  lookAtTargetMeshPath: undefined,
                  lookAtOrbitEnabled: undefined,
                  lookAtOrbitLocalOffset: undefined,
                }
              : n
          )
      );
      const nextSelectedIds = selectedIdsRef.current.filter((sid) => !removeSet.has(sid));
      const nextPrimary =
        selectedIdRef.current && !removeSet.has(selectedIdRef.current)
          ? selectedIdRef.current
          : nextSelectedIds[nextSelectedIds.length - 1] ?? null;
      applySelectionState(nextSelectedIds, nextPrimary);
    },
    [applySelectionState, commitNodes, pushSceneHistory, collectWithDescendants, cacheObjectForUndo]
  );

  const handleExportSelectedModel = useCallback(
    async (fmt: 'glb' | 'obj' | 'stl') => {
      if (!selectedId) return;
      const obj = viewportRef.current?.getObject(selectedId);
      const meta = nodes.find((n) => n.id === selectedId);
      if (!obj || !meta) return;
      const safeName = meta.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      if (fmt === 'glb') await exportObjectAsGLB(obj, safeName);
      else if (fmt === 'obj') exportObjectAsOBJ(obj, safeName);
      else exportObjectAsSTL(obj, safeName);
      showToast(`Model diekspor sebagai .${fmt.toUpperCase()}`);
    },
    [selectedId, nodes, showToast]
  );

  const isZenMode = leftCollapsed && rightCollapsed && timelineCollapsed;
  const toggleZenMode = () => {
    const next = !isZenMode;
    setLeftCollapsed(next);
    setRightCollapsed(next);
    setTimelineCollapsed(next);
  };

  const switchWorkspace = useCallback(
    (ws: BlenderWorkspaceId) => {
      setActiveWorkspace(ws);
      setAiOpen(false);
      setAudioPanelOpen(false);
      setStoryboardOpen(false);
      setAiPromptOpen(false);

      const ensureEditableSelected = () => {
        const cur = nodesRef.current.find((n) => n.id === selectedIdRef.current);
        if (!cur || cur.kind === 'camera' || cur.kind === 'light' || cur.kind === 'group') {
          const editable = nodesRef.current.find(
            (n) => n.kind !== 'camera' && n.kind !== 'light' && n.kind !== 'group'
          );
          if (editable) setSelectedId(editable.id);
        }
      };

      switch (ws) {
        case 'layout':
          setStudioMode('animate');
          setLeftCollapsed(false);
          setRightCollapsed(false);
          setTimelineCollapsed(false);
          setUvEditorOpen(false);
          setScriptOpen(false);
          setExplainerPanelOpen(false);
          setInspectorTabSignal((s) => ({ tab: 'properties', seq: s.seq + 1 }));
          break;
        case 'explainer':
          setStudioMode('animate');
          setLeftCollapsed(false);
          setRightCollapsed(false);
          setTimelineCollapsed(false);
          setUvEditorOpen(false);
          setScriptOpen(false);
          setExplainerPanelOpen(false);
          break;
        case 'modeling':
          ensureEditableSelected();
          setIsPlaying(false);
          setCameraViewMode('orbit');
          setStudioMode('model_edit');
          setRightCollapsed(false);
          setTimelineCollapsed(true);
          setUvEditorOpen(false);
          setScriptOpen(false);
          setInspectorTabSignal((s) => ({ tab: 'blender', seq: s.seq + 1 }));
          break;
        case 'sculpting':
          ensureEditableSelected();
          setBoxSelectMode(false);
          setIsPlaying(false);
          setCameraViewMode('orbit');
          setStudioMode('sculpt');
          setRightCollapsed(false);
          setTimelineCollapsed(true);
          setUvEditorOpen(false);
          setScriptOpen(false);
          setInspectorTabSignal((s) => ({ tab: 'blender', seq: s.seq + 1 }));
          break;
        case 'uv_editing':
          ensureEditableSelected();
          setBoxSelectMode(false);
          setIsPlaying(false);
          setCameraViewMode('orbit');
          setStudioMode('animate');
          setLeftCollapsed(true);
          setRightCollapsed(true);
          setTimelineCollapsed(true);
          setUvEditorOpen(true);
          setScriptOpen(false);
          break;
        case 'texture_paint':
          ensureEditableSelected();
          setBoxSelectMode(false);
          setIsPlaying(false);
          setCameraViewMode('orbit');
          setStudioMode('animate');
          setLeftCollapsed(true);
          setRightCollapsed(true);
          setTimelineCollapsed(true);
          setUvEditorOpen(false);
          setScriptOpen(false);
          break;
        case 'shading':
          ensureEditableSelected();
          setCameraViewMode('orbit');
          setStudioMode('animate');
          setLeftCollapsed(true);
          setRightCollapsed(false);
          setTimelineCollapsed(true);
          setUvEditorOpen(false);
          setScriptOpen(false);
          setInspectorTabSignal((s) => ({ tab: 'properties', seq: s.seq + 1 }));
          break;
        case 'animation':
          setStudioMode('animate');
          setShowMotionPath(true);
          setLeftCollapsed(false);
          setRightCollapsed(false);
          setTimelineCollapsed(false);
          setUvEditorOpen(false);
          setScriptOpen(false);
          setInspectorTabSignal((s) => ({ tab: 'properties', seq: s.seq + 1 }));
          break;
        case 'rendering':
          setStudioMode('animate');
          if (nodesRef.current.some((n) => n.kind === 'camera')) {
            setCameraViewMode('director');
          }
          setLeftCollapsed(true);
          setRightCollapsed(true);
          setTimelineCollapsed(true);
          setUvEditorOpen(false);
          setScriptOpen(false);
          break;
        case 'compositing':
          setStudioMode('animate');
          setCompositingConfig((prev) => (prev.enabled ? prev : { ...prev, enabled: true }));
          setLeftCollapsed(true);
          setRightCollapsed(true);
          setTimelineCollapsed(true);
          setUvEditorOpen(false);
          setScriptOpen(false);
          break;
        case 'geometry_nodes':
          setCameraViewMode('orbit');
          setStudioMode('animate');
          setLeftCollapsed(true);
          setRightCollapsed(true);
          setTimelineCollapsed(true);
          setUvEditorOpen(false);
          setScriptOpen(false);
          break;
        case 'scripting':
          setStudioMode('animate');
          setLeftCollapsed(true);
          setRightCollapsed(true);
          setTimelineCollapsed(true);
          setUvEditorOpen(false);
          setScriptOpen(true);
          break;
      }
    },
    []
  );
  switchWorkspaceRef.current = switchWorkspace;

  const handleSpawnGeometryNodesObject = useCallback(
    (
      geo: THREE.BufferGeometry,
      name: string,
      cfg?: GeometryNodesGraphConfig,
      hasVertexColor?: boolean
    ) => {
      pushSceneHistory('Buat Geometry Nodes');
      ensureUvAttribute(geo);
      const useVc = hasVertexColor ?? Boolean(geo.attributes?.color);
      const activeCfg = cfg ? { ...cfg } : { ...geometryNodesConfigRef.current };
      const matCfg: StudioMaterialConfig = {
        ...DEFAULT_MATERIAL_CONFIG,
        color: useVc ? '#ffffff' : '#14b8a6',
        roughness: useVc ? 0.55 : 0.28,
        metalness: useVc ? 0.08 : 0.25,
      };
      const mat = new THREE.MeshPhysicalMaterial({
        color: matCfg.color,
        roughness: matCfg.roughness,
        metalness: matCfg.metalness,
        vertexColors: useVc,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const id = makeId('geonode');
      const pos: Vec3Tuple = [...cursor3D];
      mesh.position.set(pos[0], pos[1], pos[2]);
      viewportRef.current?.registerObject(id, mesh);
      const node: SceneNodeMeta = {
        id,
        name,
        kind: 'custom_mesh',
        assetKey: 'geometry_nodes',
        visible: true,
        locked: false,
        position: pos,
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        material: matCfg,
        keyframes: [],
        hasCustomGeometry: true,
        geometryNodesConfig: activeCfg,
      };
      commitNodes((prev) => [...prev, node]);
      applySelectionState([id], id);
      setCameraViewMode('orbit');
      setIsPlaying(false);
      window.setTimeout(() => viewportRef.current?.focusObject(id), 40);
      showToast(`"${name}" dibuat dengan Geometry Nodes`);
    },
    [applySelectionState, commitNodes, cursor3D, pushSceneHistory, showToast]
  );

  const handleApplyGeometryNodesToSelected = useCallback(
    (
      geo: THREE.BufferGeometry,
      label: string,
      cfg?: GeometryNodesGraphConfig,
      hasVertexColor?: boolean
    ) => {
      const selId = selectedIdRef.current;
      if (!selId) {
        handleSpawnGeometryNodesObject(geo, label, cfg, hasVertexColor);
        return;
      }
      const obj = viewportRef.current?.getObject(selId);
      const mesh = findEditableMesh(obj ?? null);
      if (!mesh) {
        handleSpawnGeometryNodesObject(geo, label, cfg, hasVertexColor);
        return;
      }
      const prevGeo = mesh.geometry.clone();
      pushSceneHistory('Terapkan Geometry Nodes', 0, { nodeId: selId, geometry: prevGeo });
      viewportRef.current?.pushGeoSnapshot(selId);
      ensureUvAttribute(geo);
      const useVc = hasVertexColor ?? Boolean(geo.attributes?.color);
      const activeCfg = cfg ? { ...cfg } : { ...geometryNodesConfigRef.current };
      mesh.geometry.dispose();
      mesh.geometry = geo;
      const curMeta = nodesRef.current.find((n) => n.id === selId);
      if (obj && curMeta) {
        const nextMat =
          useVc && curMeta.material.color === '#14b8a6'
            ? { ...curMeta.material, color: '#ffffff' }
            : curMeta.material;
        applyMaterialConfigToObject(obj, nextMat, webglCaps.isSoftwareGl, webglCaps.maxAniso, true);
        commitNodes((prev) =>
          prev.map((n) =>
            n.id === selId
              ? {
                  ...n,
                  hasCustomGeometry: true,
                  geometryNodesConfig: activeCfg,
                  material: nextMat,
                }
              : n
          )
        );
      } else {
        markNodeCustomGeometry(selId);
      }
      viewportRef.current?.refreshEditHandles();
      viewportRef.current?.requestRender();
    },
    [
      commitNodes,
      handleSpawnGeometryNodesObject,
      markNodeCustomGeometry,
      pushSceneHistory,
      webglCaps.isSoftwareGl,
      webglCaps.maxAniso,
    ]
  );

  const handleRunStudioScript = useCallback(
    (code: string): ScriptExecutionResult => {
      const vp = viewportRef.current;
      if (!vp) {
        return {
          ok: false,
          durationMs: 0,
          logs: [
            {
              id: `err_${Date.now()}`,
              level: 'error',
              message: 'Viewport 3D belum siap.',
              timestamp: '',
            },
          ],
          createdCount: 0,
          removedCount: 0,
          totalNodes: nodesRef.current.length,
          errorMessage: 'Viewport 3D belum siap.',
        };
      }
      pushSceneHistory('Jalankan Script', 0);
      const scriptHost = buildStudioScriptHost({
        vp,
        initialNodes: nodesRef.current,
        selectedIds: selectedIdsRef.current,
        cacheDeleted: cacheObjectForUndo,
      });
      const result = executeStudioScript(code, scriptHost);
      if (result.ok) {
        showToast(`Script selesai (${result.durationMs} ms · ${result.totalNodes} objek)`);
      } else {
        showToast(`Script error: ${result.errorMessage ?? 'cek console'}`);
      }
      return result;
    },
    [buildStudioScriptHost, cacheObjectForUndo, pushSceneHistory, showToast]
  );

  const handleToolbarUvProjection = (mode: UvProjectionMode) => {
    if (!selectedId) {
      showToast('Pilih objek terlebih dahulu untuk memproyeksikan UV');
      return;
    }
    const obj = viewportRef.current?.getObject(selectedId) ?? null;
    const meshes = collectOwnMeshes(obj);
    if (meshes.length === 0) {
      showToast('Objek yang dipilih tidak memiliki mesh');
      return;
    }
    const prevGeo = meshes[0].mesh.geometry.clone();
    pushSceneHistory('Proyeksi UV', 0, { nodeId: selectedId, geometry: prevGeo });
    viewportRef.current?.pushGeoSnapshot(selectedId);
    meshes.forEach((m) => applyUvProjection(m.mesh.geometry, mode));
    markNodeCustomGeometry(selectedId);
    setUvToolbarEpoch((e) => e + 1);
    viewportRef.current?.requestRender();
    const labelMap: Record<UvProjectionMode, string> = {
      box: 'Smart Box Unwrap',
      planar_xy: 'Planar Depan (XY)',
      planar_xz: 'Planar Atas (XZ)',
      planar_yz: 'Planar Samping (YZ)',
      cylindrical: 'Cylindrical',
      spherical: 'Spherical',
    };
    showToast(`Proyeksi UV "${labelMap[mode]}" diterapkan`);
  };

  const handleToolbarUvPack = () => {
    if (!selectedId) return;
    const obj = viewportRef.current?.getObject(selectedId) ?? null;
    const meshes = collectOwnMeshes(obj);
    if (meshes.length === 0) return;
    const prevGeo = meshes[0].mesh.geometry.clone();
    pushSceneHistory('Pack UV Islands', 0, { nodeId: selectedId, geometry: prevGeo });
    viewportRef.current?.pushGeoSnapshot(selectedId);
    meshes.forEach((m) => packUvIslands(m.mesh.geometry));
    markNodeCustomGeometry(selectedId);
    setUvToolbarEpoch((e) => e + 1);
    viewportRef.current?.requestRender();
    showToast('Pulau UV dirapikan (Pack Islands)');
  };

  const handleToolbarUvFit = () => {
    if (!selectedId) return;
    const obj = viewportRef.current?.getObject(selectedId) ?? null;
    const meshes = collectOwnMeshes(obj);
    if (meshes.length === 0) return;
    const prevGeo = meshes[0].mesh.geometry.clone();
    pushSceneHistory('Fit UV ke 0..1', 0, { nodeId: selectedId, geometry: prevGeo });
    viewportRef.current?.pushGeoSnapshot(selectedId);
    meshes.forEach((m) => {
      const snap = extractUvMeshSnapshot(m.mesh.geometry);
      const allHandles = new Set(snap.vertices.map((v) => v.id));
      fitUvHandlesToUnitSquare(m.mesh.geometry, snap, allHandles);
    });
    markNodeCustomGeometry(selectedId);
    setUvToolbarEpoch((e) => e + 1);
    viewportRef.current?.requestRender();
    showToast('UV disamakan ke kotak tekstur 0..1');
  };

  const handleToolbarPaintReset = () => {
    if (!selectedId || !selectedNode) return;
    const obj = viewportRef.current?.getObject(selectedId) ?? null;
    const mesh = getFirstPaintableMesh(obj);
    if (!mesh) {
      showToast('Pilih objek mesh untuk mereset kanvas tekstur');
      return;
    }
    clearPaintTextureFromMesh(
      mesh,
      selectedNode.material.color,
      selectedNode.material.texturePreset,
      webglCaps.maxAniso
    );
    setTexturePaintEpoch((e) => e + 1);
    viewportRef.current?.requestRender();
    showToast('Kanvas tekstur lukisan direset');
  };

  const handleToolbarPaintDownload = () => {
    if (!selectedId) return;
    const obj = viewportRef.current?.getObject(selectedId) ?? null;
    const mesh = getFirstPaintableMesh(obj);
    if (!mesh) {
      showToast('Pilih objek mesh terlebih dahulu untuk mengunduh tekstur');
      return;
    }
    const ok = downloadPaintTexturePng(mesh, selectedNode?.name || 'texture');
    if (!ok) {
      showToast('Lukis terlebih dahulu pada model 3D atau kanvas 2D untuk mengunduh PNG');
    } else {
      showToast('Tekstur lukisan diunduh sebagai PNG');
    }
  };

  const handleToolbarApplyGeometryNodes = (
    cfg: GeometryNodesGraphConfig,
    spawnNew = false
  ) => {
    setGeometryNodesConfig(cfg);
    const res = evaluateGeometryNodesGraph(cfg);
    if (spawnNew) {
      handleSpawnGeometryNodesObject(res.geometry, 'Objek Geometry Nodes', cfg, res.hasVertexColor);
    } else {
      handleApplyGeometryNodesToSelected(res.geometry, 'Geometry Nodes', cfg, res.hasVertexColor);
    }
  };

  const handleToolbarRunScriptSnippet = (
    snippetId: 'cube' | 'sphere' | 'light' | 'grid3x3'
  ) => {
    if (snippetId === 'cube') {
      handleRunStudioScript(
        `const id = kx.add('box', { name: 'Kubus Script', pos: [${cursor3D[0]}, ${cursor3D[1]}, ${cursor3D[2]}], color: '#38bdf8' });\nkx.select(id);`
      );
    } else if (snippetId === 'sphere') {
      handleRunStudioScript(
        `const id = kx.add('sphere', { name: 'Bola Script', pos: [${cursor3D[0]}, ${cursor3D[1]}, ${cursor3D[2]}], color: '#f59e0b' });\nkx.select(id);`
      );
    } else if (snippetId === 'light') {
      handleRunStudioScript(
        `kx.add('point_light', { name: 'Lampu Script', pos: [${cursor3D[0]}, ${Number((cursor3D[1] + 3.5).toFixed(2))}, ${cursor3D[2]}], color: '#fde68a' });`
      );
    } else {
      handleRunStudioScript(
        `for (let ix = -1; ix <= 1; ix++) {\n  for (let iz = -1; iz <= 1; iz++) {\n    kx.add('box', { name: 'Grid_' + (ix + 1) + '_' + (iz + 1), pos: [ix * 1.4, 0.5, iz * 1.4], scale: [0.85, 0.85, 0.85], color: (ix + iz) % 2 === 0 ? '#8b5cf6' : '#38bdf8' });\n  }\n}`
      );
    }
  };

  const workspaceToolbarProps: WorkspaceToolbarProps = {
    activeWorkspace,
    selectedNode: inspectorSelectedNode,
    hasAnySelection: Boolean(selectedId) || selectedIds.length > 0,
    hasMultipleSelection: selectedIds.length >= 2,
    hasDirectorCamera: nodes.some((n) => n.kind === 'camera'),
    studioMode,
    editSubMode,
    transformMode,
    transformSpace,
    cameraViewMode,
    placeCursorMode,
    boxSelectMode,
    sculptBrush,
    sculptRadius,
    sculptStrength,
    sculptDyntopo,
    mirrorX,
    snapGrid,
    extrudeDist,
    insetRatio,
    showGrid,
    showMotionPath,
    showSafeZone,
    isPlaying,
    loopPlayback,
    autoKey,
    environmentPreset,
    lightingConfig,
    texturePaintBrush,
    compositingConfig,
    geometryNodesConfig,
    onSelectTransformMode: setTransformMode,
    onChangeTransformSpace: setTransformSpace,
    onTogglePlaceCursor: () => {
      setPlaceCursorMode((m) => {
        const next = !m;
        if (next) {
          setPlaceOrbitPivotMode(false);
          setPickLookAtSurfaceMode(false);
          setBoxSelectMode(false);
          setCameraViewMode('orbit');
          showToast(
            'Klik di mana saja pada scene untuk memindahkan 3D Cursor (atau Shift+Klik Kanan)'
          );
        }
        return next;
      });
    },
    onToggleBoxSelectMode: () => {
      setBoxSelectMode((prev) => {
        const next = !prev;
        if (next) {
          setPlaceCursorMode(false);
          setPlaceOrbitPivotMode(false);
          setPickLookAtSurfaceMode(false);
          if (studioMode === 'sculpt' || studioMode === 'poly_draw') {
            setStudioMode('model_edit');
          }
          showToast('Seleksi Kotak aktif — Seret kotak di viewport (atau Shift+Drag kapan saja)');
        } else {
          showToast('Seleksi Kotak dimatikan');
        }
        return next;
      });
    },
    onClearSelection: () => {
      setSelectedId(null);
      setSelectedIds([]);
      setSelectedFaceIndices([]);
      setSelectedVertexIds([]);
    },
    onSpawnQuickAsset: (assetKey) => {
      pushSceneHistory('Tambah objek cepat');
      const isLight = assetKey.endsWith('_light');
      const spawnPos: Vec3Tuple = isLight
        ? [cursor3D[0], Number((cursor3D[1] + 3.5).toFixed(2)), cursor3D[2]]
        : [...cursor3D];
      spawnAsset(assetKey, spawnPos);
      showToast(`Ditambahkan di (${spawnPos[0]}, ${spawnPos[1]}, ${spawnPos[2]})`);
    },
    onDuplicateSelected: () => {
      if (selectedIds.length > 1) {
        handleBatchDuplicate();
      } else if (selectedId) {
        handleDuplicateNode(selectedId);
      }
    },
    onFocusSelected: () => {
      if (selectedId || selectedIds.length > 0) {
        setCameraViewMode('orbit');
        setIsPlaying(false);
        window.setTimeout(() => viewportRef.current?.focusSelection(), 20);
      }
    },
    onSnapSelectionToCursor: handleSnapSelectionToCursor,
    onGroupSelected: handleGroupSelectedNodes,
    onUngroupSelected: () => handleUngroupNode(),
    canUngroup: (() => {
      const checkIds = selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
      if (checkIds.length === 0) return false;
      const byId = new Map(nodes.map((n) => [n.id, n]));
      return checkIds.some((id) => {
        let cur: string | undefined = id;
        const seen = new Set<string>();
        while (cur && !seen.has(cur)) {
          seen.add(cur);
          const m = byId.get(cur);
          if (!m) break;
          if (m.kind === 'group') return true;
          cur = m.parentId;
        }
        return false;
      });
    })(),
    onDeleteSelected: () => {
      if (selectedIds.length > 1) {
        handleBatchDelete();
      } else if (selectedId) {
        handleDeleteNode(selectedId);
      }
    },
    onChangeEditSubMode: (sub) => {
      setEditSubMode(sub);
      setSelectedFaceIndices([]);
      setSelectedVertexIds([]);
    },
    onChangeStudioMode: (mode) => {
      setStudioMode(mode);
      if (mode === 'sculpt' || mode === 'poly_draw') {
        setBoxSelectMode(false);
      }
      if (mode !== 'animate') {
        setIsPlaying(false);
        setCameraViewMode('orbit');
        if (
          !selectedId ||
          selectedNode?.kind === 'camera' ||
          selectedNode?.kind === 'light' ||
          selectedNode?.kind === 'group'
        ) {
          const editable = nodes.find(
            (n) => n.kind !== 'camera' && n.kind !== 'light' && n.kind !== 'group'
          );
          if (editable) setSelectedId(editable.id);
        }
      }
    },
    onSelectAllSubElements: () => viewportRef.current?.selectAllSubElements(),
    onMeshOp: handleMeshOp,
    onUndoGeo: () => {
      handleSceneUndo();
    },
    onToggleMirrorX: () => setMirrorX((m) => !m),
    onToggleSnapGrid: () => setSnapGrid((s) => !s),
    onChangeExtrudeDist: setExtrudeDist,
    onChangeInsetRatio: setInsetRatio,
    onChangeSculptBrush: setSculptBrush,
    onChangeSculptRadius: setSculptRadius,
    onChangeSculptStrength: setSculptStrength,
    onToggleSculptDyntopo: () => setSculptDyntopo((d) => !d),
    onUvProjection: handleToolbarUvProjection,
    onUvPack: handleToolbarUvPack,
    onUvFit: handleToolbarUvFit,
    onUvToggleChecker: () => {
      if (!selectedId || !selectedNode) return;
      const next =
        selectedNode.material.texturePreset === 'checker' ? 'none' : 'checker';
      handleUpdateMaterial(selectedId, { texturePreset: next });
      showToast(
        next === 'checker' ? 'Pola UV Checker diaktifkan' : 'Pola UV Checker dimatikan'
      );
    },
    onChangePaintBrush: (patch) =>
      setTexturePaintBrush((prev) => ({ ...prev, ...patch })),
    onPaintResetTexture: handleToolbarPaintReset,
    onPaintDownloadPng: handleToolbarPaintDownload,
    onUpdateSelectedMaterial: (patch) => {
      if (selectedId) handleUpdateMaterial(selectedId, patch);
    },
    onTogglePlay: () => setIsPlaying((p) => !p),
    onStopPlay: () => {
      setIsPlaying(false);
      setCurrentTime(0);
    },
    onToggleLoop: () => setLoopPlayback((l) => !l),
    onToggleAutoKey: () => setAutoKey((a) => !a),
    onInsertKeyframe: () => {
      if (selectedId) {
        insertKeyframeAt(selectedId, currentTime);
        showToast(`Keyframe ditambahkan pada ${currentTime.toFixed(2)}s`);
      }
    },
    onToggleMotionPath: () => setShowMotionPath((m) => !m),
    onApplyMotionPreset: (preset) => {
      if (!selectedId) return;
      const target = nodes.find((n) => n.id === selectedId);
      if (!target) return;
      const isPlayheadExplainer =
        preset === 'pop_in_elastic' ||
        preset === 'pop_out_shrink' ||
        preset === 'slide_in_left' ||
        preset === 'slide_in_right' ||
        preset === 'drop_squash' ||
        preset === 'pulse_highlight';
      if (isPlayheadExplainer) {
        handleApplyMotionAtPlayhead(selectedId, preset, currentTime, 0.75);
        return;
      }
      pushSceneHistory('Terapkan preset gerak');
      setStagedPoseNodeIds((prev) => prev.filter((x) => x !== selectedId));
      setStagedMaterialNodeIds((prev) => prev.filter((x) => x !== selectedId));
      const kfs = generateMotionPresetKeyframes(target, preset, duration);
      setNodes((prev) =>
        prev.map((n) => (n.id === selectedId ? { ...n, keyframes: kfs } : n))
      );
      setCurrentTime(0);
      setIsPlaying(true);
      showToast(`Preset gerak "${preset}" diterapkan`);
    },
    onChangeCameraViewMode: setCameraViewMode,
    onSetCameraPreset: (preset) => {
      setCameraViewMode('orbit');
      viewportRef.current?.setCameraPreset(preset);
    },
    onCycleEnvironment: () => {
      pushSceneHistory('Ubah atmosfer', 400);
      const order: EnvironmentPreset[] = [
        'daylight_world',
        'sunset_world',
        'night_world',
        'studio_dark',
        'studio_light',
      ];
      const next = order[(order.indexOf(environmentPreset) + 1) % order.length];
      setEnvironmentPreset(next);
      setLightingConfig({ ...LIGHTING_PRESETS[next] });
      const labels: Record<EnvironmentPreset, string> = {
        daylight_world: 'Siang Cerah',
        sunset_world: 'Senja Emas',
        night_world: 'Malam Berbintang',
        studio_dark: 'Studio Gelap',
        studio_light: 'Studio Terang',
      };
      showToast(`Atmosfer: ${labels[next]}`);
    },
    onToggleShadows: () => {
      pushSceneHistory('Ubah bayangan', 400);
      setLightingConfig((prev) =>
        sanitizeLightingConfig(
          { ...prev, shadowsEnabled: !prev.shadowsEnabled },
          environmentPreset
        )
      );
    },
    onToggleGrid: () => {
      pushSceneHistory('Toggle grid lantai', 400);
      setShowGrid((g) => !g);
    },
    onToggleSafeZone: () => setShowSafeZone((s) => !s),
    onCapturePng: () => viewportRef.current?.takePngSnapshot(),
    onOpenVideoExport: () => setExportOpen(true),
    onChangeCompositing: (patch) => {
      pushSceneHistory('Ubah kompositing', 400);
      setCompositingConfig((prev) => ({ ...prev, ...patch }));
    },
    onApplyGeometryNodesConfig: handleToolbarApplyGeometryNodes,
    onRunScriptSnippet: handleToolbarRunScriptSnippet,
    onOpenAiScriptPrompt: () => {
      setAiPromptMode('script');
      setAiPromptOpen(true);
    },
    onUndoScene: handleSceneUndo,
    isZenMode,
    onToggleZenMode: toggleZenMode,
  };

  const activeScreenPreset =
    SCREEN_PREVIEW_PRESETS.find((p) => p.id === screenPreview) ?? SCREEN_PREVIEW_PRESETS[0];

  const previewGroups: Array<{
    groupLabel: string;
    items: Array<{ id: ScreenPreviewId; shortLabel: string }>;
  }> = [
    {
      groupLabel: 'Studio',
      items: [{ id: 'full', shortLabel: 'Full Studio' }],
    },
    {
      groupLabel: 'Desktop',
      items: [
        { id: 'desktop_16_9', shortLabel: 'Desktop 16:9' },
        { id: 'laptop_16_10', shortLabel: 'Laptop 16:10' },
      ],
    },
    {
      groupLabel: 'Tablet',
      items: [{ id: 'tablet_portrait', shortLabel: 'Tablet 3:4' }],
    },
    {
      groupLabel: 'Mobile',
      items: [
        { id: 'phone_portrait', shortLabel: 'HP Portrait' },
        { id: 'phone_landscape', shortLabel: 'HP Landscape' },
        { id: 'social_9_16', shortLabel: 'Reels 9:16' },
        { id: 'square_1_1', shortLabel: 'Square 1:1' },
      ],
    },
  ];

  const renderPreviewIcon = (id: ScreenPreviewId) => {
    switch (id) {
      case 'full':
        return Maximize2;
      case 'desktop_16_9':
        return Monitor;
      case 'laptop_16_10':
        return Laptop;
      case 'tablet_portrait':
        return Tablet;
      case 'square_1_1':
        return Square;
      default:
        return Smartphone;
    }
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-[#0d0f14] text-slate-100 overflow-hidden">
      {/* Structured Two-Tier Studio Topbar */}
      <header className="shrink-0 bg-[#12161f] border-b border-white/10 z-20 flex flex-col">
        {/* Row 1: Brand, Active Project, File/History Actions, AI/Production Tools, Primary Export CTA */}
        <div className="h-11 px-2.5 flex items-center justify-between gap-1.5 border-b border-white/5 overflow-x-auto [scrollbar-width:none]">
          {/* Left: Brand + Active Project + File & Undo/Redo */}
          <div className="flex items-center gap-1.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setSavedProjects(loadSavedProjectsList());
                setShowHomeScreen(true);
              }}
              title="Kembali ke Layar Utama (scene aktif tetap tersimpan sementara)"
              className="inline-flex items-center gap-1.5 font-display text-sm font-bold tracking-tight text-slate-100 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Home className="w-3.5 h-3.5 text-amber-400" />
              <span>Kinetix</span>
              <span className="hidden xl:inline">3D Studio</span>
            </button>

            <div className="h-4 w-px bg-white/10 shrink-0" />

            {/* Active Project Switcher */}
            <select
              value={
                activeSampleId === 'custom_project'
                  ? savedProjects.some((p) => p.id === currentProjectId)
                    ? `saved:${currentProjectId}`
                    : 'custom_project'
                  : `sample:${activeSampleId}`
              }
              onChange={(e) => {
                const val = e.target.value;
                if (val.startsWith('saved:')) {
                  const targetId = val.slice(6);
                  if (targetId === currentProjectId && activeSampleId === 'custom_project') return;
                  autoSaveActiveCustomProject();
                  const found = loadSavedProjectsList().find((p) => p.id === targetId);
                  if (found) handleLoadProjectData(found);
                } else if (val.startsWith('sample:')) {
                  autoSaveActiveCustomProject();
                  loadSampleProject(val.slice(7) as SampleProjectId);
                }
              }}
              title="Pilih Project Tersimpan (AI & Kustom) atau Contoh Proyek Studio"
              className="px-2 py-1 rounded-md bg-[#0d1017] border border-sky-500/35 hover:border-sky-400/60 text-xs font-medium text-sky-100 focus:outline-none focus:border-amber-500 min-w-[96px] max-w-[128px] 2xl:max-w-[190px] truncate transition-colors"
            >
              {activeSampleId === 'custom_project' &&
                !savedProjects.some((p) => p.id === currentProjectId) && (
                  <option value="custom_project">Project: {currentProjectTitle}</option>
                )}
              {savedProjects.length > 0 && (
                <optgroup label="Project Tersimpan (AI & Kustom)">
                  {savedProjects.map((p) => (
                    <option key={p.id} value={`saved:${p.id}`}>
                      ★ {p.title}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Contoh Proyek Studio">
                {SAMPLE_PROJECTS.map((sp) => (
                  <option key={sp.id} value={`sample:${sp.id}`}>
                    Contoh: {sp.title}
                  </option>
                ))}
              </optgroup>
            </select>

            {/* File Actions */}
            <div className="flex items-center gap-1 pl-1.5 border-l border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setProjectModalTab('new');
                  setProjectModalOpen(true);
                }}
                title="Buat Project Baru"
                className="flex items-center gap-1 px-1.5 py-1 rounded-md bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[11px] font-medium text-slate-200 whitespace-nowrap transition-colors"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden xl:inline">Baru</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProjectModalTab('save');
                  setProjectModalOpen(true);
                }}
                title="Simpan Project ke Studio atau File .json"
                className="flex items-center gap-1 px-1.5 py-1 rounded-md bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[11px] font-medium text-slate-200 whitespace-nowrap transition-colors"
              >
                <Save className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden xl:inline">Simpan</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSavedProjects(loadSavedProjectsList());
                  setProjectModalTab('load');
                  setProjectModalOpen(true);
                }}
                title="Muat Project Tersimpan atau Contoh Studio"
                className="flex items-center gap-1 px-1.5 py-1 rounded-md bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[11px] font-medium text-slate-200 whitespace-nowrap transition-colors"
              >
                <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden xl:inline">Muat</span>
              </button>
            </div>

            {/* History Undo/Redo */}
            <div className="flex items-center gap-0.5 pl-1.5 border-l border-white/10 shrink-0">
              <button
                type="button"
                disabled={historyCounts.undo === 0}
                onClick={() => handleSceneUndo()}
                title={`Undo Scene (Ctrl+Z) · ${historyCounts.undo} langkah`}
                className="p-1.5 rounded-md bg-[#1a202e] hover:bg-[#242c3f] disabled:opacity-35 disabled:pointer-events-none border border-white/10 text-slate-200 transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={historyCounts.redo === 0}
                onClick={() => handleSceneRedo()}
                title={`Redo Scene (Ctrl+Y) · ${historyCounts.redo} langkah`}
                className="p-1.5 rounded-md bg-[#1a202e] hover:bg-[#242c3f] disabled:opacity-35 disabled:pointer-events-none border border-white/10 text-slate-200 transition-colors"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Right: Creative Tools Group + AI Studio + Shortcuts + Export CTA */}
          <div className="flex items-center gap-1 shrink-0">
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#0c0f15] border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setGlbLibraryTab('online');
                  setGlbLibraryOpen(true);
                }}
                title="Pustaka Model 3D & Pencarian GLB Gratis Online (CC0) + Upload GLB/FBX/OBJ/STL/PLY"
                className={`flex items-center gap-1 px-1.5 py-1 rounded-md font-medium text-[11px] whitespace-nowrap transition-colors ${
                  glbLibraryOpen
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
                    : 'text-emerald-300 hover:bg-white/5 border border-transparent'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Model 3D</span>
                {glbLibraryItems.some((i) => i.source === 'user') && (
                  <span className="px-1 rounded bg-emerald-500/25 text-emerald-200 text-[10px] font-bold">
                    {glbLibraryItems.filter((i) => i.source === 'user').length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiPromptMode('full_project');
                  setAiPromptOpen(true);
                }}
                title="Preview & Download Raw Prompt untuk AI Eksternal (Full Project & Script)"
                className={`flex items-center gap-1 px-1.5 py-1 rounded-md font-medium text-[11px] whitespace-nowrap transition-colors ${
                  aiPromptOpen
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                    : 'text-cyan-300 hover:bg-white/5 border border-transparent'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Prompt</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activeWorkspace === 'scripting') {
                    switchWorkspace('layout');
                    return;
                  }
                  setAiOpen(false);
                  setAudioPanelOpen(false);
                  setStoryboardOpen(false);
                  setUvEditorOpen(false);
                  setExplainerPanelOpen(false);
                  setScriptOpen((o) => !o);
                }}
                title="Scripting Editor (JavaScript / bpy + THREE) seperti di Blender"
                className={`flex items-center gap-1 px-1.5 py-1 rounded-md font-medium text-[11px] whitespace-nowrap transition-colors ${
                  scriptOpen || activeWorkspace === 'scripting'
                    ? 'bg-violet-500/20 text-violet-200 border border-violet-400/50'
                    : 'text-violet-300 hover:bg-white/5 border border-transparent'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Script</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activeWorkspace === 'uv_editing') {
                    switchWorkspace('layout');
                    return;
                  }
                  setAiOpen(false);
                  setAudioPanelOpen(false);
                  setStoryboardOpen(false);
                  setScriptOpen(false);
                  setExplainerPanelOpen(false);
                  setUvEditorOpen((o) => !o);
                }}
                title="UV Editor — Atur mapping tekstur, proyeksi Box/Planar/Silinder & layout UV"
                className={`flex items-center gap-1 px-1.5 py-1 rounded-md font-medium text-[11px] whitespace-nowrap transition-colors ${
                  uvEditorOpen || activeWorkspace === 'uv_editing'
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                    : 'text-amber-300 hover:bg-white/5 border border-transparent'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">UV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiOpen(false);
                  setAudioPanelOpen(false);
                  setScriptOpen(false);
                  setUvEditorOpen(false);
                  setExplainerPanelOpen(false);
                  setStoryboardOpen((o) => !o);
                }}
                title="Multi-Scene Storyboard & AI Script-to-Storyboard untuk Reels/Shorts"
                className={`flex items-center gap-1 px-1.5 py-1 rounded-md font-medium text-[11px] whitespace-nowrap transition-colors ${
                  storyboardOpen
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/50'
                    : 'text-sky-300 hover:bg-white/5 border border-transparent'
                }`}
              >
                <Clapperboard className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Storyboard</span>
                {storyboardScenes.length > 0 && (
                  <span className="text-[10px] font-bold text-sky-200">
                    ({storyboardScenes.length})
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiOpen(false);
                  setStoryboardOpen(false);
                  setScriptOpen(false);
                  setUvEditorOpen(false);
                  setAudioPanelOpen((o) => !o);
                  setExplainerPanelOpen(false);
                }}
                title="Voiceover TTS (Gratis & Premium), Audio BGM/SFX, dan Subtitle Animasi"
                className={`flex items-center gap-1 px-1.5 py-1 rounded-md font-medium text-[11px] whitespace-nowrap transition-colors ${
                  audioPanelOpen
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
                    : 'text-emerald-300 hover:bg-white/5 border border-transparent'
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Audio</span>
                {(audioClips.length > 0 || subtitles.length > 0) && (
                  <span className="text-[10px] font-bold text-emerald-200">
                    ({audioClips.length + subtitles.length})
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  switchWorkspace(activeWorkspace === 'explainer' ? 'layout' : 'explainer');
                }}
                title="Explainer Workspace — Diorama Latar, Prop Cerita, SVG 3D, Scatter & Storyboard (100% Tanpa AI)"
                className={`flex items-center gap-1 px-2 py-1 rounded-md font-semibold text-[11px] whitespace-nowrap transition-colors ${
                  activeWorkspace === 'explainer'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                    : 'text-amber-300 hover:bg-white/5 border border-transparent'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Explainer</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setAudioPanelOpen(false);
                setStoryboardOpen(false);
                setScriptOpen(false);
                setUvEditorOpen(false);
                setExplainerPanelOpen(false);
                setAiOpen((o) => !o);
              }}
              title="Buka AI Studio Director untuk membuat & mengedit scene 3D/2D otomatis"
              className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border font-semibold text-[11px] whitespace-nowrap transition-colors ${
                aiOpen
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                  : 'bg-[#1a202e] hover:bg-[#242c3f] border-amber-500/40 text-amber-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Studio</span>
            </button>

            <button
              type="button"
              onClick={openTutorialPage}
              title="Buka Halaman Tutorial Membuat Animasi Petani Menyangkul di Sawah"
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[11px] font-medium text-slate-200 whitespace-nowrap transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden xl:inline">Tutorial</span>
            </button>

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              title="Panduan Shortcut Keyboard (?)"
              aria-label="Panduan Shortcut Keyboard"
              className="p-1.5 rounded-lg bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-slate-300 hover:text-slate-100 transition-colors"
            >
              <Keyboard className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setExportOpen(true)}
              title="Export Video Animasi (WebM / MP4)"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-[11px] whitespace-nowrap transition-colors shadow-sm"
            >
              <Film className="w-3.5 h-3.5" />
              <span>Export Video</span>
            </button>
          </div>
        </div>

        {/* Blender-style Workspaces Tab Strip */}
        <WorkspaceBar
          activeWorkspace={activeWorkspace}
          onSelectWorkspace={switchWorkspace}
        />

        {/* Row 2: Dedicated Responsive Screen & Device Preview Bar (Studio, Desktop, Tablet, Mobile) */}
        <div className="h-9 px-3.5 bg-[#0e1118] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto min-w-0 py-0.5">
            <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0">
              Tampilan Layar:
            </span>
            <div className="flex items-center gap-1.5">
              {previewGroups.map((grp) => (
                <div
                  key={grp.groupLabel}
                  className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#141923] border border-white/10 shrink-0"
                >
                  {grp.items.map((item) => {
                    const preset = SCREEN_PREVIEW_PRESETS.find((p) => p.id === item.id);
                    if (!preset) return null;
                    const Icon = renderPreviewIcon(item.id);
                    const isActive = screenPreview === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setScreenPreview(item.id)}
                        title={`${preset.label}${preset.width ? ` (${preset.width}×${preset.height})` : ' (Mengisi layar editor)'}`}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                          isActive
                            ? 'bg-amber-500 text-slate-950 font-semibold shadow-sm'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <Icon className="w-3 h-3 shrink-0" />
                        <span>{item.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-2.5 shrink-0 text-[11px] text-slate-400">
            <span className="px-2 py-0.5 rounded bg-[#141923] border border-white/10 font-mono text-[10px] text-amber-300">
              {activeScreenPreset.width > 0
                ? `${activeScreenPreset.width} × ${activeScreenPreset.height}`
                : 'Viewport Penuh'}
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              {nodes.length} objek · {duration}s
            </span>
          </div>
        </div>
      </header>

      {/* Main Studio Workstation */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Sidebar: Built-in Realistic Assets, Importer, Outliner, Plugins */}
        <AssetSidebar
          collapsed={leftCollapsed}
          onToggleCollapse={() => setLeftCollapsed((c) => !c)}
          nodes={nodes}
          selectedId={selectedId}
          selectedIds={selectedIds}
          plugins={plugins}
          onSelectNode={(id, opts) => handleSelectNode(id, opts)}
          onSelectAllNodes={handleSelectAllNodes}
          onClearSelection={handleClearSelection}
          onBatchToggleVisibility={handleBatchToggleVisibility}
          onBatchToggleLock={handleBatchToggleLock}
          onBatchDuplicate={handleBatchDuplicate}
          onBatchDelete={handleBatchDelete}
          onBatchJoinMeshes={handleBatchJoinMeshes}
          onGroupSelected={handleGroupSelectedNodes}
          onUngroupNode={handleUngroupNode}
          onAddAsset={(key) => {
            pushSceneHistory('Tambah objek');
            const isLight = key.endsWith('_light');
            const pos: Vec3Tuple = isLight
              ? [cursor3D[0], Number((cursor3D[1] + 3.5).toFixed(2)), cursor3D[2]]
              : [...cursor3D];
            spawnAsset(key, pos);
          }}
          onToggleVisibility={(id) => {
            const target = nodes.find((n) => n.id === id);
            if (target) handleUpdateNodeMeta(id, { visible: !target.visible });
          }}
          onToggleLock={(id) => {
            const target = nodes.find((n) => n.id === id);
            if (target) handleUpdateNodeMeta(id, { locked: !target.locked });
          }}
          onDuplicateNode={handleDuplicateNode}
          onDeleteNode={handleDeleteNode}
          onFocusNode={(id) => {
            setCameraViewMode('orbit');
            setIsPlaying(false);
            window.setTimeout(() => viewportRef.current?.focusObject(id), 20);
          }}
          onImportFiles={(files) => handleImportFiles(files, [...cursor3D])}
          onImportUrl={handleImportUrl}
          onOpenOnlineModelSearch={() => {
            setGlbLibraryTab('online');
            setGlbLibraryOpen(true);
          }}
          onTogglePlugin={(plId) =>
            setPlugins((prev) =>
              prev.map((p) => (p.id === plId ? { ...p, enabled: !p.enabled } : p))
            )
          }
          onDeletePlugin={(plId) =>
            setPlugins((prev) => prev.filter((p) => p.id !== plId))
          }
          onOpenPluginModal={() => setPluginOpen(true)}
          personalAssets={personalAssets}
          onSpawnPersonalAsset={handleSpawnPersonalAsset}
          onSaveNodeToLibrary={handleSaveNodeToLibrary}
          onDeletePersonalAsset={(id) => {
            setPersonalAssets(deletePersonalAsset(id));
            showToast('Aset dihapus dari Pustaka Saya');
          }}
          onExportPersonalAsset={(item) => {
            downloadPersonalAssetJson(item);
            showToast(`"${item.name}.kinetix-asset.json" diunduh`);
          }}
          onImportPersonalAssetFile={handleImportPersonalAssetFile}
        />

        {/* Center 3D Viewport + Per-Workspace Blender Tool Header & Left T-Panel Toolbar */}
        <main className="flex-1 flex flex-col min-w-0 relative">
          <WorkspaceToolHeader {...workspaceToolbarProps} />

          <div className="flex-1 flex min-h-0 relative overflow-hidden">
            <WorkspaceToolbar {...workspaceToolbarProps} />

            <div className="flex-1 flex flex-col min-w-0 relative">
              {/* Active Mode Indicator when modeling/sculpting/texture painting or picking LookAt surface */}
              {(studioMode !== 'animate' || activeWorkspace === 'texture_paint' || pickLookAtSurfaceMode) && (
                <div className="absolute top-2.5 left-3 xl:left-1/2 xl:-translate-x-1/2 z-20 px-3 py-1 rounded bg-[#141821]/95 border border-sky-500/40 text-[11px] text-sky-200 flex items-center gap-2 whitespace-nowrap shadow-lg max-w-[calc(100%-340px)] truncate">
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {pickLookAtSurfaceMode
                      ? 'Mode Target Permukaan — Klik langsung titik di permukaan objek target (Esc untuk batal)'
                      : activeWorkspace === 'texture_paint'
                      ? 'Mode Texture Paint — Klik & seret kuas langsung di atas model 3D atau kanvas UV 2D'
                      : studioMode === 'model_edit'
                      ? `Mode Edit Manual (${editSubMode.toUpperCase()}) — Klik atau seret kotak (Kotak B / Shift+Drag) · G/R/S untuk ubah`
                      : studioMode === 'poly_draw'
                      ? 'Mode Poly-Pen 3D — Klik langsung di viewport untuk menambah titik 3D'
                      : 'Mode Sculpting 3D — Seret kuas langsung di atas permukaan mesh'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (pickLookAtSurfaceMode) {
                        setPickLookAtSurfaceMode(false);
                      } else if (activeWorkspace === 'texture_paint') {
                        switchWorkspace('layout');
                      } else {
                        setStudioMode('animate');
                      }
                    }}
                    className="text-amber-300 hover:underline ml-1 shrink-0"
                  >
                    {pickLookAtSurfaceMode ? 'Batal' : 'Selesai'}
                  </button>
                </div>
              )}

              {/* Blender-style Orbit Pivot Selector & Cursor/Target HUD */}
              {cameraViewMode === 'orbit' && (
                <OrbitPivotHud
                  orbitPivotMode={orbitPivotMode}
                  orbitTarget={orbitTarget}
                  cursor3D={cursor3D}
                  placeOrbitPivotMode={placeOrbitPivotMode}
                  hasSelection={Boolean(selectedId) || selectedIds.length > 0}
                  selectedLabel={
                    selectedIds.length > 1
                      ? `${selectedIds.length} objek`
                      : selectedNode?.name
                  }
                  studioMode={studioMode}
                  subSelectionCount={
                    editSubMode === 'face'
                      ? selectedFaceIndices.length
                      : selectedVertexIds.length
                  }
                  onChangeOrbitPivotMode={(mode) => {
                    setPlaceOrbitPivotMode(false);
                    setOrbitPivotMode(mode);
                    const modeLabels: Record<OrbitPivotMode, string> = {
                      free: 'Poros Orbit: Bebas (Pan Manual)',
                      selected: 'Poros Orbit: Ikuti Objek / Elemen Terpilih',
                      cursor: 'Poros Orbit: Ikuti 3D Cursor',
                      origin: 'Poros Orbit: Origin (0, 0, 0)',
                    };
                    if (mode === 'selected' && !selectedId && selectedIds.length === 0) {
                      showToast('Poros Orbit: Objek Terpilih (pilih objek untuk mengunci)');
                    } else {
                      showToast(modeLabels[mode]);
                    }
                  }}
                  onTogglePickSurfacePivot={() => {
                    setPlaceOrbitPivotMode((prev) => {
                      const next = !prev;
                      if (next) {
                        setPlaceCursorMode(false);
                        setPickLookAtSurfaceMode(false);
                        setBoxSelectMode(false);
                        setCameraViewMode('orbit');
                        showToast('Klik permukaan objek atau lantai untuk menetapkan titik orbit');
                      }
                      return next;
                    });
                  }}
                  onSetCustomOrbitTarget={(target) => {
                    setOrbitPivotMode('free');
                    setOrbitTarget(target);
                    viewportRef.current?.setOrbitTarget(target);
                  }}
                  onFocusSelection={() => {
                    setCameraViewMode('orbit');
                    setIsPlaying(false);
                    viewportRef.current?.focusSelection();
                  }}
                  onFocusCursor={() => {
                    setCameraViewMode('orbit');
                    setIsPlaying(false);
                    viewportRef.current?.focusCursor3D();
                    showToast(
                      `Kamera difokuskan ke 3D Cursor (${cursor3D[0]}, ${cursor3D[1]}, ${cursor3D[2]})`
                    );
                  }}
                  onSnapCursorToSelection={() => {
                    const center = viewportRef.current?.getSelectionWorldCenter();
                    if (center) {
                      setCursor3D(center);
                      showToast(
                        `3D Cursor dipindah ke pusat terpilih (${center[0]}, ${center[1]}, ${center[2]})`
                      );
                    }
                  }}
                  onSnapSelectionToCursor={handleSnapSelectionToCursor}
                  onSetCursor3D={(pos) => setCursor3D(pos)}
                  onResetCursorAndOrbit={() => {
                    setCursor3D([0, 0, 0]);
                    viewportRef.current?.setOrbitTarget([0, 0, 0]);
                    showToast('3D Cursor & pusat orbit direset ke (0, 0, 0)');
                  }}
                />
              )}

              {/* Toast Feedback */}
              {toastMsg && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-[#151a24] border border-amber-500/40 text-xs font-medium text-amber-200 shadow-xl whitespace-nowrap">
                  {toastMsg}
                </div>
              )}

              <ViewportCanvas
                ref={viewportRef}
                nodes={nodes}
                selectedId={selectedId}
                selectedIds={selectedIds}
                studioMode={studioMode}
                editSubMode={editSubMode}
                transformMode={transformMode}
                transformSpace={transformSpace}
                cameraViewMode={cameraViewMode}
                environmentPreset={environmentPreset}
                lightingConfig={lightingConfig}
                sculptBrush={sculptBrush}
                sculptRadius={sculptRadius}
                sculptStrength={sculptStrength}
                sculptDyntopo={sculptDyntopo}
                proportionalRadius={proportionalRadius}
                selectedFaceIndices={selectedFaceIndices}
                selectedVertexIds={selectedVertexIds}
                selectQuad={selectQuad}
                mirrorX={mirrorX}
                snapGrid={snapGrid}
                polyDrawPoints={polyDrawPoints}
                polyDrawElevation={polyDrawElevation}
                showGrid={showGrid}
                showMotionPath={showMotionPath}
                showSafeZone={showSafeZone}
                subtitles={subtitles}
                subtitleConfig={subtitleConfig}
                audioClips={audioClips}
                effectsConfig={effectsConfig}
                stagedPoseNodeIds={stagedPoseNodeIds}
                stagedMaterialNodeIds={stagedMaterialNodeIds}
                screenPreview={screenPreview}
                currentTime={currentTime}
                duration={duration}
                isPlaying={isPlaying}
                loopPlayback={storyboardPlayingAll ? false : loopPlayback}
                playbackSpeed={playbackSpeed}
                onTimeUpdate={setCurrentTime}
                onPlaybackStop={() => {
                  if (storyboardPlayingAll && storyboardScenes.length > 0) {
                    const idx = storyboardScenes.findIndex((s) => s.id === activeStoryboardSceneId);
                    const next = idx >= 0 ? storyboardScenes[idx + 1] : undefined;
                    if (next) {
                      loadStoryboardSceneIntoViewport(next, true);
                      return;
                    }
                    setStoryboardPlayingAll(false);
                    showToast('Pemutaran seluruh Storyboard selesai');
                  }
                  setIsPlaying(false);
                }}
                onSelectNode={(id, additive) => {
                  handleSelectNode(id, { toggle: Boolean(additive) });
                }}
                onSelectNodes={handleSelectNodes}
                boxSelectMode={boxSelectMode}
                onTransformCommit={handleTransformCommit}
                onMultiTransformCommit={handleMultiTransformCommit}
                onDropAssetKey={(key, pos) => {
                  pushSceneHistory('Tambah objek');
                  setCursor3D(pos);
                  const isLight = key.endsWith('_light');
                  const spawnPos: Vec3Tuple = isLight
                    ? [pos[0], Number((pos[1] + 3.5).toFixed(2)), pos[2]]
                    : pos;
                  spawnAsset(key, spawnPos);
                  showToast(`Objek ditempatkan di (${pos[0]}, ${pos[1]}, ${pos[2]})`);
                }}
                onDropExternalFiles={(files, pos) => {
                  setCursor3D(pos);
                  handleImportFiles(files, pos);
                }}
                onFacesSelected={(faces) => setSelectedFaceIndices(faces)}
                onVertexIdsSelected={(ids) => setSelectedVertexIds(ids)}
                onPolyPointAdd={(pt) => setPolyDrawPoints((prev) => [...prev, pt])}
                onGeometryMutated={() => {
                  markNodeCustomGeometry(selectedId);
                  showToast('Geometri mesh diperbarui');
                }}
                onGeoCommit={(nodeId, prevGeometry, label) => {
                  pushSceneHistory(label, 0, { nodeId, geometry: prevGeometry });
                }}
                cursor3D={cursor3D}
                placeCursorMode={placeCursorMode}
                onSetCursor3D={(pos) => {
                  setCursor3D(pos);
                  setPlaceCursorMode(false);
                  showToast(`3D Cursor dipindah ke (${pos[0]}, ${pos[1]}, ${pos[2]})`);
                }}
                orbitPivotMode={orbitPivotMode}
                placeOrbitPivotMode={placeOrbitPivotMode}
                onOrbitPivotModeChange={setOrbitPivotMode}
                onOrbitTargetChange={setOrbitTarget}
                onPickOrbitPivotPoint={(pt) => {
                  setPlaceOrbitPivotMode(false);
                  setOrbitPivotMode('free');
                  setOrbitTarget(pt);
                  showToast(`Titik pusat orbit diatur ke (${pt[0]}, ${pt[1]}, ${pt[2]})`);
                }}
                pickLookAtSurfaceMode={pickLookAtSurfaceMode}
                onPickLookAtSurface={handlePickLookAtSurface}
                onDirectorCameraMove={handleDirectorCameraMove}
                texturePaintActive={activeWorkspace === 'texture_paint'}
                texturePaintBrush={texturePaintBrush}
                onTexturePaintMutated={() => setTexturePaintEpoch((e) => e + 1)}
                compositingConfig={compositingConfig}
                onWebGLInfo={(isSw, maxAniso) =>
                  setWebglCaps((prev) => {
                    const next = { isSoftwareGl: isSw, maxAniso };
                    return areWebglCapsEqual(prev, next) ? prev : next;
                  })
                }
                onWebGLReinitialized={() => {
                  const vp = viewportRef.current;
                  if (!vp) return;
                  for (const n of nodesRef.current) {
                    if (!vp.getObject(n.id)) {
                      if (n.kind === 'group') {
                        const g = new THREE.Group();
                        g.name = n.name || 'Grup';
                        vp.registerObject(n.id, g);
                      } else {
                        const rebuilt = rebuildObjectFromProjectNode(
                          { meta: n },
                          plugins,
                          webglCaps.isSoftwareGl,
                          webglCaps.maxAniso
                        );
                        vp.registerObject(n.id, rebuilt);
                      }
                    }
                  }
                  for (const n of nodesRef.current) {
                    vp.setObjectParent(n.id, n.parentId ?? null, false, n.parentSocket);
                  }
                  vp.applyLightingImmediate(
                    environmentPresetRef.current,
                    lightingConfigHistoryRef.current
                  );
                  vp.requestRender();
                }}
              />
            </div>
          </div>
        </main>

        {/* Right Split Dock or Inspector Sidebar depending on active Blender Workspace */}
        {activeWorkspace === 'uv_editing' ? (
          <UvEditorModal
            open={true}
            dockedSplit={true}
            externalRefreshEpoch={uvToolbarEpoch}
            onClose={() => switchWorkspace('layout')}
            selectedNode={selectedNode}
            getObject={getViewportObject}
            selectedFaceIndices={selectedFaceIndices}
            onUvMutated={(nodeId, label) => {
              markNodeCustomGeometry(nodeId);
              viewportRef.current?.requestRender();
              if (label) showToast(label);
            }}
            onUpdateMaterial={handleUpdateMaterial}
          />
        ) : activeWorkspace === 'texture_paint' ? (
          <TexturePaintPanel
            open={true}
            onClose={() => switchWorkspace('layout')}
            selectedNode={selectedNode}
            getObject={getViewportObject}
            brush={texturePaintBrush}
            onChangeBrush={(patch) =>
              setTexturePaintBrush((prev) => ({ ...prev, ...patch }))
            }
            paintEpoch={texturePaintEpoch}
            onPaintMutated={(label) => {
              viewportRef.current?.requestRender();
              if (label) showToast(label);
            }}
            maxAnisotropy={webglCaps.maxAniso}
          />
        ) : activeWorkspace === 'rendering' ? (
          <RenderingPanel
            open={true}
            onClose={() => switchWorkspace('layout')}
            hasDirectorCamera={nodes.some((n) => n.kind === 'camera')}
            cameraViewMode={cameraViewMode}
            onChangeCameraViewMode={setCameraViewMode}
            screenPreview={screenPreview}
            onChangeScreenPreview={setScreenPreview}
            environmentPreset={environmentPreset}
            onSelectEnvironmentPreset={(preset) => {
              pushSceneHistory('Ubah atmosfer', 400);
              const safeEnv = normalizeEnvironmentPreset(preset);
              setEnvironmentPreset(safeEnv);
              setLightingConfig({ ...LIGHTING_PRESETS[safeEnv] });
              setShowGrid(safeEnv === 'studio_dark' || safeEnv === 'studio_light');
            }}
            lightingConfig={lightingConfig}
            onUpdateLightingConfig={(patch) => {
              pushSceneHistory('Ubah pencahayaan', 400);
              setLightingConfig((prev) =>
                sanitizeLightingConfig({ ...prev, ...patch }, environmentPreset)
              );
            }}
            compositingConfig={compositingConfig}
            onCaptureRenderDataUrl={async () =>
              (await viewportRef.current?.captureCompositedDataUrl()) ?? null
            }
            onDownloadPngRender={() => viewportRef.current?.takePngSnapshot()}
            onOpenVideoExport={() => setExportOpen(true)}
          />
        ) : activeWorkspace === 'scripting' ? (
          <ScriptEditorPanel
            open={true}
            dockedSplit={true}
            onClose={() => switchWorkspace('layout')}
            canUndo={historyCounts.undo > 0}
            onUndoLastRun={() => handleSceneUndo()}
            onOpenAiPrompt={() => {
              setAiPromptMode('script');
              setAiPromptOpen(true);
            }}
            onRunScript={handleRunStudioScript}
            onAutoHeal={() => handleRunStudioScript('kx.autoHeal();')}
          />
        ) : activeWorkspace === 'explainer' ? (
          <ExplainerStudioPanel
            open={true}
            dockedSplit={true}
            onClose={() => switchWorkspace('layout')}
            currentTime={currentTime}
            duration={duration}
            nodes={nodes}
            selectedId={selectedId}
            selectedIds={selectedIds}
            subtitles={subtitles}
            effectsConfig={effectsConfig}
            storyboardCount={storyboardScenes.length}
            isPlayingAllStoryboard={storyboardPlayingAll}
            onSpawnDiorama={handleSpawnDiorama}
            onSpawnStoryProp={handleSpawnStoryProp}
            onSpawnSvgIcon3D={handleSpawnSvgIcon3D}
            onSpawnPropKit={handleSpawnExplainerPropKit}
            onSpawnWidget={(widgetKey) => {
              pushSceneHistory(`Tambah widget ${widgetKey}`);
              spawnAsset(widgetKey, [...cursor3D]);
            }}
            onBulkDuplicatePattern={handleBulkDuplicatePattern}
            onApplySmartLayout={handleApplySmartLayout}
            onApplyMotionAtPlayhead={handleApplyMotionAtPlayhead}
            onUpdateNodeMotionFlags={handleUpdateNodeMeta}
            onUpdateEffectsConfig={(patch) => {
              pushSceneHistory('Ubah efek sinema', 400);
              setEffectsConfig((prev) => ({ ...prev, ...patch }));
            }}
            onApplyStaggerEntrance={handleApplyStaggerEntrance}
            onApplyAutoCameraFocus={handleApplyAutoCameraFocus}
            onBuildVoiceDrivenTimeline={handleBuildVoiceDrivenTimeline}
            onBuildManualStoryboard={handleBuildManualStoryboard}
            onOpenStoryboardModal={() => setStoryboardOpen(true)}
            onTogglePlayAllStoryboard={handleTogglePlayAllStoryboard}
            onOpenExportVideo={() => {
              if (storyboardScenes.length >= 2) {
                syncActiveStoryboardScene();
                setExportInitialScope('storyboard');
              } else {
                setExportInitialScope('active');
              }
              setExportOpen(true);
            }}
          />
        ) : (
          <InspectorSidebar
            collapsed={rightCollapsed}
            onToggleCollapse={() => setRightCollapsed((c) => !c)}
            nodes={nodes}
            selectedNode={inspectorSelectedNode}
            studioMode={studioMode}
            editSubMode={editSubMode}
            transformSpace={transformSpace}
            onChangeTransformSpace={setTransformSpace}
            sculptBrush={sculptBrush}
            sculptRadius={sculptRadius}
            sculptStrength={sculptStrength}
            sculptDyntopo={sculptDyntopo}
            proportionalRadius={proportionalRadius}
            selectedFaceIndices={selectedFaceIndices}
            selectedVertexIds={selectedVertexIds}
            selectQuad={selectQuad}
            mirrorX={mirrorX}
            snapGrid={snapGrid}
            extrudeDist={extrudeDist}
            insetRatio={insetRatio}
            polyDrawPoints={polyDrawPoints}
            polyDrawElevation={polyDrawElevation}
            polyDrawOutput={polyDrawOutput}
            polyDrawParam={polyDrawParam}
            onChangeStudioMode={(m) => {
              setStudioMode(m);
              if (m !== 'animate') {
                setIsPlaying(false);
                setCameraViewMode('orbit');
                if (!selectedId || selectedNode?.kind === 'camera' || selectedNode?.kind === 'light' || selectedNode?.kind === 'group') {
                  const editable = nodes.find((n) => n.kind !== 'camera' && n.kind !== 'light' && n.kind !== 'group');
                  if (editable) setSelectedId(editable.id);
                }
              }
            }}
            onChangeEditSubMode={(sub) => {
              setEditSubMode(sub);
              setSelectedFaceIndices([]);
              setSelectedVertexIds([]);
            }}
            onChangeSculptBrush={setSculptBrush}
            onChangeSculptRadius={setSculptRadius}
            onChangeSculptStrength={setSculptStrength}
            onToggleSculptDyntopo={() => setSculptDyntopo((d) => !d)}
            onChangeProportionalRadius={setProportionalRadius}
            onToggleSelectQuad={() => setSelectQuad((q) => !q)}
            onToggleMirrorX={() => setMirrorX((m) => !m)}
            onToggleSnapGrid={() => setSnapGrid((s) => !s)}
            onChangeExtrudeDist={setExtrudeDist}
            onChangeInsetRatio={setInsetRatio}
            onChangePolyElevation={setPolyDrawElevation}
            onChangePolyOutput={setPolyDrawOutput}
            onChangePolyParam={setPolyDrawParam}
            onUndoPolyPoint={() => setPolyDrawPoints((prev) => prev.slice(0, -1))}
            onClearPolyPoints={() => setPolyDrawPoints([])}
            onCommitPolyDraw={handleCommitPolyDraw}
            onSelectAllSubElements={() => viewportRef.current?.selectAllSubElements()}
            onClearSubSelection={() => {
              setSelectedFaceIndices([]);
              setSelectedVertexIds([]);
            }}
            onUndoGeo={() => {
              handleSceneUndo();
            }}
            onRedoGeo={() => {
              handleSceneRedo();
            }}
            onQuickCreateManualMesh={handleQuickCreateManualMesh}
            onJoinNodeWith={handleJoinNodeWith}
            onFlattenModelMeshes={handleFlattenModelMeshes}
            onAutoRigHumanoid={handleAutoRigHumanoid}
            onSplitModelParts={handleSplitModelParts}
            environmentPreset={environmentPreset}
            lightingConfig={lightingConfig}
            effectsConfig={effectsConfig}
            onSelectEnvironmentPreset={(preset) => {
              pushSceneHistory('Ubah atmosfer', 400);
              const safeEnv = normalizeEnvironmentPreset(preset);
              setEnvironmentPreset(safeEnv);
              setLightingConfig({ ...LIGHTING_PRESETS[safeEnv] });
              setShowGrid(safeEnv === 'studio_dark' || safeEnv === 'studio_light');
            }}
            onUpdateLightingConfig={(patch) => {
              pushSceneHistory('Ubah pencahayaan', 400);
              setLightingConfig((prev) => sanitizeLightingConfig({ ...prev, ...patch }, environmentPreset));
            }}
            onUpdateEffectsConfig={(patch) => {
              pushSceneHistory('Ubah efek sinema', 400);
              setEffectsConfig((prev) => ({ ...prev, ...patch }));
            }}
            onAddLight={(lightKey) => {
              pushSceneHistory('Tambah lampu');
              spawnAsset(lightKey, [
                cursor3D[0],
                Number((cursor3D[1] + 3.5).toFixed(2)),
                cursor3D[2],
              ]);
              showToast(`Lampu ${lightKey.replace('_', ' ')} ditambahkan di 3D Cursor`);
            }}
            onSelectNode={(id) => setSelectedId(id)}
            onUpdateNodeMeta={handleUpdateNodeMeta}
            onUpdateMaterial={handleUpdateMaterial}
            onGenerateSketchModel={handleGenerateSketchModel}
            onMeshOp={handleMeshOp}
            onExportSelected={handleExportSelectedModel}
            cursor3D={cursor3D}
            onSetNodeParent={handleSetNodeParent}
            onShiftPivot={handleShiftPivot}
            onSnapSelectionToCursor={handleSnapSelectionToCursor}
            pickLookAtSurfaceMode={pickLookAtSurfaceMode}
            onTogglePickLookAtSurface={handleTogglePickLookAtSurface}
            onSnapLookAtToCursor3D={handleSnapLookAtToCursor3D}
            onClearLookAtSurfacePoint={handleClearLookAtSurfacePoint}
            onUngroupNode={handleUngroupNode}
            uvEditorOpen={uvEditorOpen}
            onOpenUvEditor={() => {
              setAiOpen(false);
              setAudioPanelOpen(false);
              setStoryboardOpen(false);
              setScriptOpen(false);
              setUvEditorOpen((o) => !o);
            }}
            tabSignal={inspectorTabSignal}
          />
        )}
      </div>

      {/* Auto-save Draft Recovery Bar (only shown on empty workspace when a draft exists) */}
      {autosaveDraft && nodes.length === 0 && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-[#161c2a] border border-amber-400/45 shadow-2xl text-xs text-slate-100">
          <span>
            Draft otomatis tersedia: <strong className="text-amber-300">{autosaveDraft.title}</strong> ({autosaveDraft.nodes.length} objek)
          </span>
          <button
            type="button"
            onClick={() => {
              handleLoadProjectData(autosaveDraft);
              setAutosaveDraft(null);
            }}
            className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-[11px]"
          >
            Pulihkan
          </button>
          <button
            type="button"
            onClick={() => {
              clearAutosaveDraft();
              setAutosaveDraft(null);
            }}
            className="px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-slate-300 text-[11px]"
          >
            Abaikan
          </button>
        </div>
      )}

      {/* Bottom Dock: Shading / Compositing / Geometry Nodes / Timeline */}
      {activeWorkspace === 'shading' ? (
        <ShadingNodeEditor
          open={true}
          onClose={() => switchWorkspace('layout')}
          selectedNode={inspectorSelectedNode}
          onUpdateMaterial={handleUpdateMaterial}
        />
      ) : activeWorkspace === 'compositing' ? (
        <CompositingPanel
          open={true}
          onClose={() => switchWorkspace('layout')}
          config={compositingConfig}
          onChangeConfig={(patch) => {
            pushSceneHistory('Ubah kompositing', 400);
            setCompositingConfig((prev) => ({ ...prev, ...patch }));
          }}
        />
      ) : activeWorkspace === 'geometry_nodes' ? (
        <GeometryNodesPanel
          open={true}
          onClose={() => switchWorkspace('layout')}
          selectedNode={selectedNode}
          config={geometryNodesConfig}
          onChangeConfig={setGeometryNodesConfig}
          onApplyToSelectedMesh={handleApplyGeometryNodesToSelected}
          onSpawnNewFromGeometry={handleSpawnGeometryNodesObject}
        />
      ) : (
        <TimelineDock
          collapsed={timelineCollapsed}
          expandedHeight={activeWorkspace === 'animation'}
          onToggleCollapse={() => setTimelineCollapsed((c) => !c)}
          nodes={nodes}
          selectedId={selectedId}
          currentTime={currentTime}
          duration={duration}
          isPlaying={isPlaying}
          loopPlayback={loopPlayback}
          playbackSpeed={playbackSpeed}
          autoKey={autoKey}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onStop={() => {
            setIsPlaying(false);
            setCurrentTime(0);
          }}
          onToggleLoop={() => setLoopPlayback((l) => !l)}
          onChangeSpeed={setPlaybackSpeed}
          onChangeDuration={(d) => {
            pushSceneHistory('Ubah durasi timeline', 400);
            setDuration(d);
          }}
          onSeek={(t) => setCurrentTime(t)}
          onToggleAutoKey={() => setAutoKey((a) => !a)}
          onAddKeyframe={() => {
            if (selectedId) {
              pushSceneHistory('Tambah keyframe');
              insertKeyframeAt(selectedId, currentTime);
              showToast(`Keyframe ditambahkan pada ${currentTime.toFixed(2)}s`);
            }
          }}
          onUpdateKeyframe={(nodeId, kfId, patch) => {
            pushSceneHistory('Ubah keyframe', 350);
            setStagedPoseNodeIds((prev) => prev.filter((x) => x !== nodeId));
            setStagedMaterialNodeIds((prev) => prev.filter((x) => x !== nodeId));
            setNodes((prev) =>
              prev.map((n) => {
                if (n.id !== nodeId) return n;
                const updated = n.keyframes
                  .map((k) => (k.id === kfId ? { ...k, ...patch } : k))
                  .sort((a, b) => a.time - b.time);
                return { ...n, keyframes: updated };
              })
            );
          }}
          onDeleteKeyframe={(nodeId, kfId) => {
            pushSceneHistory('Hapus keyframe');
            setStagedPoseNodeIds((prev) => prev.filter((x) => x !== nodeId));
            setStagedMaterialNodeIds((prev) => prev.filter((x) => x !== nodeId));
            setNodes((prev) =>
              prev.map((n) =>
                n.id === nodeId ? { ...n, keyframes: n.keyframes.filter((k) => k.id !== kfId) } : n
              )
            );
          }}
          onPasteKeyframe={(nodeId, kf) => {
            pushSceneHistory('Tempel keyframe');
            setStagedPoseNodeIds((prev) => prev.filter((x) => x !== nodeId));
            setStagedMaterialNodeIds((prev) => prev.filter((x) => x !== nodeId));
            const t = Number(Math.max(0, Math.min(duration, kf.time)).toFixed(2));
            setNodes((prev) =>
              prev.map((n) => {
                if (n.id !== nodeId) return n;
                const filtered = n.keyframes.filter((k) => Math.abs(k.time - t) >= 0.04);
                const nextKf: Keyframe = {
                  ...kf,
                  id: makeId('kf'),
                  time: t,
                };
                return { ...n, keyframes: [...filtered, nextKf].sort((a, b) => a.time - b.time) };
              })
            );
            showToast(`Keyframe ditempel pada ${t.toFixed(2)}s`);
          }}
          onApplyPreset={(nodeId, preset) => {
            const target = nodes.find((n) => n.id === nodeId);
            if (!target) return;
            const isPlayheadExplainer =
              preset === 'pop_in_elastic' ||
              preset === 'pop_out_shrink' ||
              preset === 'slide_in_left' ||
              preset === 'slide_in_right' ||
              preset === 'drop_squash' ||
              preset === 'pulse_highlight';
            if (isPlayheadExplainer) {
              handleApplyMotionAtPlayhead(nodeId, preset, currentTime, 0.75);
              return;
            }
            pushSceneHistory('Terapkan preset gerak');
            setStagedPoseNodeIds((prev) => prev.filter((x) => x !== nodeId));
            setStagedMaterialNodeIds((prev) => prev.filter((x) => x !== nodeId));
            const kfs = generateMotionPresetKeyframes(target, preset, duration);
            setNodes((prev) =>
              prev.map((n) => (n.id === nodeId ? { ...n, keyframes: kfs } : n))
            );
            setCurrentTime(0);
            setIsPlaying(true);
            showToast(`Preset gerak "${preset}" diterapkan`);
          }}
          onSelectNode={(id) => setSelectedId(id)}
          audioClips={audioClips}
          subtitles={subtitles}
          onOpenAudioPanel={() => {
            setAiOpen(false);
            setAudioPanelOpen(true);
          }}
        />
      )}

      {/* Video & 3D Export Modal */}
      <ExportModal
        isOpen={exportOpen}
        onClose={() => {
          setExportOpen(false);
          setExportInitialScope('active');
        }}
        duration={duration}
        previewDims={viewportRef.current?.getPreviewPixelSize() || { width: 1280, height: 720 }}
        audioClipCount={audioClips.filter((c) => !c.muted).length}
        subtitleCount={subtitleConfig.enabled ? subtitles.length : 0}
        storyboardSceneCount={storyboardScenes.length}
        storyboardTotalDuration={storyboardScenes.reduce((acc, s) => acc + (s.duration || 0), 0)}
        storyboardAudioCount={storyboardScenes.reduce(
          (acc, s) => acc + s.audioClips.filter((c) => !c.muted).length,
          0
        )}
        storyboardSubtitleCount={storyboardScenes.reduce(
          (acc, s) => acc + (s.subtitleConfig?.enabled !== false ? s.subtitles.length : 0),
          0
        )}
        initialScope={exportInitialScope}
        onStartVideoExport={async (cfg: VideoExportConfig, onProg) => {
          const vp = viewportRef.current;
          if (!vp) throw new Error('Viewport belum siap.');
          setIsPlaying(false);
          setStoryboardPlayingAll(false);
          const dims = vp.getPreviewPixelSize() || { width: 1280, height: 720 };

          // Multi-scene full storyboard export (renders Scene 1 -> Scene N seamlessly into 1 video)
          if (cfg.exportScope === 'storyboard' && storyboardScenes.length >= 2) {
            const syncedScenes = syncActiveStoryboardScene();
            const restoreSnapshot: StoryboardSceneRecord = {
              id: activeStoryboardSceneId || makeId('restore'),
              title: currentProjectTitle,
              duration,
              narrationScript: '',
              visualPrompt: '',
              cameraViewMode,
              environmentPreset,
              lightingConfig: { ...lightingConfig },
              effectsConfig: { ...effectsConfig },
              showGrid,
              nodes: serializeCurrentNodes(),
              audioClips: [...audioClips],
              subtitles: [...subtitles],
              subtitleConfig: { ...subtitleConfig },
              updatedAt: new Date().toISOString(),
            };

            type Seg = { index: number; scene: StoryboardSceneRecord; start: number; end: number };
            const segments: Seg[] = [];
            const mergedAudio: AudioClip[] = [];
            const mergedSubs: SubtitleCue[] = [];
            const boundaries: number[] = [];
            let cursor = 0;

            syncedScenes.forEach((sc, idx) => {
              const segDur = Math.max(0.5, sc.duration || 6);
              const segStart = cursor;
              const segEnd = cursor + segDur;
              segments.push({ index: idx, scene: sc, start: segStart, end: segEnd });

              sc.audioClips
                .filter((c) => !c.muted && c.volume > 0)
                .forEach((c) => {
                  mergedAudio.push({
                    ...c,
                    id: `${c.id}_s${idx}`,
                    startTime: segStart + Math.max(0, c.startTime),
                  });
                });

              if (sc.subtitleConfig?.enabled !== false) {
                sc.subtitles.forEach((sub) => {
                  mergedSubs.push({
                    ...sub,
                    id: `${sub.id}_s${idx}`,
                    startTime: segStart + Math.max(0, sub.startTime),
                    endTime: Math.min(segEnd, segStart + Math.max(0, sub.endTime)),
                  });
                });
              }

              cursor = segEnd;
              if (idx < syncedScenes.length - 1) {
                boundaries.push(segEnd);
              }
            });

            const totalDur = Math.max(0.5, cursor);
            let loadedSegIdx = -1;
            let activeOverride: {
              nodes: SceneNodeMeta[];
              cameraViewMode: CameraViewMode;
              effectsConfig?: SceneEffectsConfig;
              audioClips?: AudioClip[];
            } | null = null;

            const baseDriver = vp.getExportDriver(() => activeOverride);
            if (!baseDriver) throw new Error('Driver export belum siap.');

            const loadSegmentObjects = (seg: Seg) => {
              vp.clearScene();
              const metas: SceneNodeMeta[] = [];
              seg.scene.nodes.forEach((item) => {
                const obj = rebuildObjectFromProjectNode(
                  item,
                  plugins,
                  webglCaps.isSoftwareGl,
                  webglCaps.maxAniso
                );
                const m = item.meta;
                obj.position.set(m.position[0], m.position[1], m.position[2]);
                obj.rotation.set(m.rotation[0], m.rotation[1], m.rotation[2]);
                obj.scale.set(m.scale[0], m.scale[1], m.scale[2]);
                obj.visible = m.visible;
                if (m.kind === 'light') syncLightObjectProps(obj, m);
                vp.registerObject(m.id, obj);
                metas.push(m);
              });
              const env = seg.scene.environmentPreset ?? 'studio_dark';
              const lcfg = seg.scene.lightingConfig
                ? { ...LIGHTING_PRESETS[env], ...seg.scene.lightingConfig }
                : { ...LIGHTING_PRESETS[env] };
              vp.applyLightingImmediate(env, lcfg);
              activeOverride = {
                nodes: metas,
                cameraViewMode: seg.scene.cameraViewMode || 'director',
                effectsConfig: seg.scene.effectsConfig ?? DEFAULT_EFFECTS_CONFIG,
                audioClips: seg.scene.audioClips ?? [],
              };
              loadedSegIdx = seg.index;
            };

            const multiDriver = {
              getCanvas: () => baseDriver.getCanvas(),
              renderFrameAtTime: (globalT: number, w: number, h: number, clean: boolean) => {
                const seg =
                  segments.find((s) => globalT >= s.start && globalT < s.end) ||
                  segments[segments.length - 1];
                if (seg.index !== loadedSegIdx) {
                  loadSegmentObjects(seg);
                }
                const localT = Math.max(0, Math.min(seg.scene.duration || 6, globalT - seg.start));
                baseDriver.renderFrameAtTime(localT, w, h, clean);
              },
              restoreAfterExport: () => {
                activeOverride = null;
                baseDriver.restoreAfterExport();
                loadStoryboardSceneIntoViewport(restoreSnapshot, false);
                vp.applyLightingImmediate(
                  restoreSnapshot.environmentPreset,
                  restoreSnapshot.lightingConfig
                );
                if (!activeStoryboardSceneId) {
                  setActiveStoryboardSceneId(null);
                }
              },
            };

            const activeTrans = cfg.transitionType ?? (cfg.fadeTransition ? 'fade_black' : 'none');
            const anySegHasDof = segments.some((s) => Boolean(s.scene.effectsConfig?.dofEnabled));
            return exportAnimationVideo(multiDriver, totalDur, dims.width, dims.height, cfg, onProg, {
              audioClips: mergedAudio,
              subtitles: mergedSubs,
              subtitleConfig: syncedScenes[0]?.subtitleConfig ?? subtitleConfig,
              sceneBoundaries: activeTrans !== 'none' ? boundaries : [],
              transitionType: activeTrans,
              transitionDurationSec: cfg.transitionDuration ?? 0.32,
              getEffectsConfigAtTime: anySegHasDof
                ? (globalT: number) => {
                    const seg =
                      segments.find((s) => globalT >= s.start && globalT < s.end) ||
                      segments[segments.length - 1];
                    return seg?.scene.effectsConfig ?? DEFAULT_EFFECTS_CONFIG;
                  }
                : undefined,
            });
          }

          // Standard active scene export
          const driver = vp.getExportDriver();
          if (!driver) throw new Error('Viewport belum siap.');
          return exportAnimationVideo(driver, duration, dims.width, dims.height, cfg, onProg, {
            audioClips,
            subtitles,
            subtitleConfig,
            effectsConfig,
          });
        }}
        onExportPng={() => viewportRef.current?.takePngSnapshot()}
        onExportSceneGlb={async () => {
          const grp = viewportRef.current?.getAllSceneGroup();
          if (grp) {
            await exportObjectAsGLB(grp, `kinetix-scene-${Date.now()}`);
            showToast('Seluruh scene diekspor sebagai .GLB');
          }
        }}
      />

      {/* Plugin Manager Modal */}
      <PluginModal
        isOpen={pluginOpen}
        onClose={() => setPluginOpen(false)}
        onInstallPlugin={(pl) => {
          setPlugins((prev) => [...prev.filter((p) => p.id !== pl.id), pl]);
          showToast(`Plugin "${pl.name}" terpasang (${pl.assets.length} aset baru)`);
        }}
      />

      {/* Project New / Save / Load Modal */}
      <ProjectModal
        isOpen={projectModalOpen}
        initialTab={projectModalTab}
        currentProjectTitle={currentProjectTitle}
        currentNodeCount={nodes.length}
        savedProjects={savedProjects}
        onClose={() => setProjectModalOpen(false)}
        onCreateNewProject={(title, withStudioRig) => {
          autoSaveActiveCustomProject();
          handleCreateNewProject(title, withStudioRig);
        }}
        onSaveToBrowser={handleSaveToBrowser}
        onDownloadProjectFile={handleDownloadProjectFile}
        onDownloadProjectZip={handleDownloadProjectZip}
        onLoadProjectData={(data) => {
          if (data.id !== currentProjectId) autoSaveActiveCustomProject();
          handleLoadProjectData(data);
        }}
        onDeleteSavedProject={handleDeleteSavedProject}
        onLoadSampleProject={(id) => {
          autoSaveActiveCustomProject();
          loadSampleProject(id);
        }}
        onOpenAiPrompt={() => {
          setAiPromptMode('full_project');
          setAiPromptOpen(true);
        }}
      />

      {/* Home / Welcome Screen Overlay (editor stays mounted cleanly underneath for instant launch) */}
      {showHomeScreen && (
        <HomeScreen
          hasActiveScene={nodes.length > 0 || activeSampleId !== 'custom_project'}
          activeProjectTitle={currentProjectTitle}
          activeNodeCount={nodes.length}
          savedProjects={savedProjects}
          autosaveDraft={autosaveDraft}
          onStartEmptyProject={() => {
            if (nodes.length > 0) autoSaveActiveCustomProject();
            handleCreateNewProject('Workspace Kosong', false);
            setShowHomeScreen(false);
          }}
          onResumeActiveEditor={() => setShowHomeScreen(false)}
          onOpenSavedProject={(data) => {
            if (data.id !== currentProjectId) autoSaveActiveCustomProject();
            handleLoadProjectData(data);
            setShowHomeScreen(false);
          }}
          onDeleteSavedProject={handleDeleteSavedProject}
          onOpenSampleProject={(id) => {
            if (nodes.length > 0) autoSaveActiveCustomProject();
            loadSampleProject(id);
            setShowHomeScreen(false);
          }}
          onRestoreAutosaveDraft={(draft) => {
            handleLoadProjectData(draft);
            clearAutosaveDraft();
            setAutosaveDraft(null);
            setShowHomeScreen(false);
            showToast(`Draft "${draft.title}" dipulihkan`);
          }}
          onDiscardAutosaveDraft={() => {
            clearAutosaveDraft();
            setAutosaveDraft(null);
          }}
          onImportProjectJsonFile={async (file) => {
            const importLoadSeq = ++sampleLoadSeqRef.current;
            clearProjectLoadDismissTimer();
            setProjectLoading({
              loadSeq: importLoadSeq,
              title: file.name,
              phaseLabel: file.name.toLowerCase().endsWith('.zip')
                ? 'Mengekstrak bundel proyek ZIP...'
                : 'Membaca file proyek JSON...',
              detailLabel: 'Memvalidasi struktur scene, aset, & audio',
              percent: 12,
              completedAssets: 0,
              totalAssets: 0,
              status: 'loading',
            });
            try {
              if (file.name.toLowerCase().endsWith('.zip')) {
                const res = await importProjectZipBundle(file);
                if (nodes.length > 0) autoSaveActiveCustomProject();
                handleLoadProjectData(res.project);
                setShowHomeScreen(false);
                showToast(
                  `Bundel ZIP "${res.project.title}" dimuat (${res.importedAssetsCount} aset 3D, ${res.importedAudioCount} audio)`
                );
              } else {
                const txt = await file.text();
                const parsed = parseProjectJsonText(txt);
                if (nodes.length > 0) autoSaveActiveCustomProject();
                handleLoadProjectData(parsed);
                setShowHomeScreen(false);
                showToast(`Proyek "${parsed.title}" berhasil diimpor`);
              }
            } catch (err) {
              dismissProjectLoading();
              const msg = err instanceof Error ? err.message : 'File proyek tidak valid.';
              showToast(`Gagal impor: ${msg}`);
            }
          }}
          onOpenShortcutsModal={() => setShortcutsOpen(true)}
          onOpenFarmerTutorial={openTutorialPage}
        />
      )}

      {/* Dedicated Tutorial Page: Animasi Petani Menyangkul di Sawah */}
      {showTutorialPage && (
        <FarmerTutorialPage
          hasActiveEditorScene={nodes.length > 0 || activeSampleId !== 'custom_project'}
          onBackToHome={() => {
            closeTutorialPage();
            setShowHomeScreen(true);
          }}
          onBackToEditor={() => {
            closeTutorialPage();
            setShowHomeScreen(false);
          }}
          onOpenFarmerTemplateIn3DEditor={() => {
            if (nodes.length > 0 && activeSampleId === 'custom_project') {
              autoSaveActiveCustomProject();
            }
            loadSampleProject('rig_petani_mencangkul_sawah');
            closeTutorialPage();
            setShowHomeScreen(false);
          }}
        />
      )}

      {/* Keyboard Shortcuts Reference Modal (?) */}
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {/* AI Studio Director Slide-Over Panel */}
      <AiDirectorModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        messages={aiMessages}
        loading={aiLoading}
        loadingPhase={aiLoadingPhase}
        repairStatus={aiRepairStatus}
        onManualRepair={handleManualSubagentRepair}
        visualQaEnabled={aiVisualQaEnabled}
        onToggleVisualQa={() => setAiVisualQaEnabled((v) => !v)}
        planFirstEnabled={aiPlanFirstEnabled}
        onTogglePlanFirst={() => setAiPlanFirstEnabled((v) => !v)}
        searchRefEnabled={aiSearchRefEnabled}
        onToggleSearchRef={() => setAiSearchRefEnabled((v) => !v)}
        onlineGlbEnabled={aiOnlineGlbEnabled}
        onToggleOnlineGlb={() => setAiOnlineGlbEnabled((v) => !v)}
        onOpenGlbLibrary={() => {
          setGlbLibraryTab('user');
          setGlbLibraryOpen(true);
        }}
        actionScope={aiActionScope}
        onChangeActionScope={setAiActionScope}
        generationStyle={aiGenerationStyle}
        onChangeGenerationStyle={setAiGenerationStyle}
        specialty={aiSpecialty}
        onChangeSpecialty={setAiSpecialty}
        modelPreference={aiModelPreference}
        onChangeModelPreference={(pref) => {
          setAiModelPreference(pref);
          saveAiModelPreference(pref);
        }}
        onSendPrompt={handleSendAiPrompt}
        onRetryMessage={(messageId, prompt, scope, style, nextAttempt, modelPreferenceOverride) =>
          handleSendAiPrompt(prompt, scope, {
            replaceMessageId: messageId,
            styleOverride: style,
            modelPreferenceOverride,
            retryAttempt: nextAttempt,
          })
        }
        onClearHistory={() => {
          setAiMessages([]);
          setAiActionScope('auto');
          aiNewChatRef.current = true;
        }}
        sceneNodeCount={nodes.length}
        selectedNodeName={selectedNode?.name ?? null}
      />

      {/* Interactive UV Editor Slide-Over Panel (hidden when docked in uv_editing workspace) */}
      {activeWorkspace !== 'uv_editing' && (
        <UvEditorModal
          open={uvEditorOpen}
          externalRefreshEpoch={uvToolbarEpoch}
          onClose={() => setUvEditorOpen(false)}
          selectedNode={selectedNode}
          getObject={getViewportObject}
          selectedFaceIndices={selectedFaceIndices}
          onUvMutated={(nodeId, label) => {
            markNodeCustomGeometry(nodeId);
            viewportRef.current?.requestRender();
            if (label) showToast(label);
          }}
          onUpdateMaterial={handleUpdateMaterial}
        />
      )}

      {/* Voiceover TTS, Audio & Animated Subtitle Slide-Over Panel */}
      <AudioSubtitlePanel
        open={audioPanelOpen}
        onClose={() => setAudioPanelOpen(false)}
        currentTime={currentTime}
        duration={duration}
        audioClips={audioClips}
        subtitles={subtitles}
        subtitleConfig={subtitleConfig}
        onAddAudioClip={(clip, extendDurationIfNeeded) => {
          setAudioClips((prev) => [...prev, clip]);
          if (extendDurationIfNeeded) {
            const needed = Math.min(60, Math.ceil(clip.startTime + clip.duration + 0.5));
            if (needed > duration) {
              setDuration(needed);
            }
          }
          setAudioSyncEpoch((e) => e + 1);
          showToast(`Audio "${clip.name}" ditambahkan (${clip.duration.toFixed(1)}s)`);
        }}
        onUpdateAudioClip={(id, patch) => {
          setAudioClips((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
        }}
        onDeleteAudioClip={(id) => {
          setAudioClips((prev) => prev.filter((c) => c.id !== id));
          showToast('Klip audio dihapus');
        }}
        onAddSubtitles={(cues) => {
          setSubtitles((prev) => [...prev, ...cues].sort((a, b) => a.startTime - b.startTime));
        }}
        onUpdateSubtitle={(id, patch) => {
          setSubtitles((prev) =>
            prev
              .map((s) => (s.id === id ? { ...s, ...patch } : s))
              .sort((a, b) => a.startTime - b.startTime)
          );
        }}
        onDeleteSubtitle={(id) => {
          setSubtitles((prev) => prev.filter((s) => s.id !== id));
        }}
        onClearSubtitles={() => {
          setSubtitles([]);
          showToast('Semua subtitle dibersihkan');
        }}
        onUpdateSubtitleConfig={(patch) => {
          setSubtitleConfig((prev) => ({ ...prev, ...patch }));
        }}
        onSeek={(t) => {
          setCurrentTime(Math.max(0, Math.min(duration, t)));
        }}
      />

      {/* Custom User GLB/FBX/OBJ Asset Library & Online Search Modal */}
      <GlbLibraryModal
        open={glbLibraryOpen}
        initialTab={glbLibraryTab}
        onClose={() => setGlbLibraryOpen(false)}
        items={glbLibraryItems}
        loading={glbLibraryLoading}
        onRefresh={handleRefreshGlbLibrary}
        onItemsChanged={setGlbLibraryItems}
        onSpawnModel={handleSpawnLibraryGlb}
        onNotify={showToast}
      />

      {/* Multi-Scene Storyboard & AI Script-to-Storyboard Slide-Over Panel */}
      <StoryboardPanel
        open={storyboardOpen}
        onClose={() => setStoryboardOpen(false)}
        scenes={storyboardScenes}
        activeSceneId={activeStoryboardSceneId}
        isPlayingAll={storyboardPlayingAll}
        busySceneId={storyboardBusySceneId}
        busyAction={storyboardBusyAction}
        onSyncCurrentScene={() => {
          syncActiveStoryboardScene();
          showToast('Scene aktif disimpan ke Storyboard');
        }}
        onAddBlankScene={handleAddBlankStoryboardScene}
        onCaptureCurrentAsNewScene={handleCaptureCurrentAsNewScene}
        onSelectScene={handleSelectStoryboardScene}
        onUpdateSceneMeta={(id, patch) => {
          setStoryboardScenes((prev) =>
            prev.map((sc) => (sc.id === id ? { ...sc, ...patch } : sc))
          );
          if (id === activeStoryboardSceneId && typeof patch.duration === 'number') {
            setDuration(patch.duration);
          }
        }}
        onDuplicateScene={(id) => {
          const synced = syncActiveStoryboardScene();
          const idx = synced.findIndex((s) => s.id === id);
          if (idx < 0) return;
          const orig = synced[idx];
          const copy: StoryboardSceneRecord = {
            ...orig,
            id: makeId('scene'),
            title: `${orig.title} (Salinan)`,
            updatedAt: new Date().toISOString(),
          };
          const next = [...synced];
          next.splice(idx + 1, 0, copy);
          setStoryboardScenes(next);
          showToast(`Scene "${orig.title}" diduplikasi`);
        }}
        onDeleteScene={(id) => {
          setStoryboardPlayingAll(false);
          setStoryboardScenes((prev) => prev.filter((s) => s.id !== id));
          if (activeStoryboardSceneId === id) {
            setActiveStoryboardSceneId(null);
          }
          showToast('Scene dihapus dari Storyboard');
        }}
        onMoveScene={(id, direction) => {
          setStoryboardScenes((prev) => {
            const idx = prev.findIndex((s) => s.id === id);
            if (idx < 0) return prev;
            const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
            if (targetIdx < 0 || targetIdx >= prev.length) return prev;
            const next = [...prev];
            const [item] = next.splice(idx, 1);
            next.splice(targetIdx, 0, item);
            return next;
          });
        }}
        onTogglePlayAll={handleTogglePlayAllStoryboard}
        onApplyGeneratedStoryboard={handleApplyGeneratedStoryboard}
        onBuildManualStoryboard={handleBuildManualStoryboard}
        onGenerateScene3D={handleGenerateStoryboardScene3D}
        onGenerateSceneVoiceover={handleGenerateStoryboardSceneVoiceover}
        onExportFullStoryboard={() => {
          syncActiveStoryboardScene();
          setExportInitialScope('storyboard');
          setExportOpen(true);
        }}
      />

      {/* Blender-style Scripting Editor Panel (hidden when docked in scripting workspace) */}
      {activeWorkspace !== 'scripting' && (
        <ScriptEditorPanel
          open={scriptOpen}
          onClose={() => setScriptOpen(false)}
          canUndo={historyCounts.undo > 0}
          onUndoLastRun={() => handleSceneUndo()}
          onOpenAiPrompt={() => {
            setAiPromptMode('script');
            setAiPromptOpen(true);
          }}
          onRunScript={handleRunStudioScript}
          onAutoHeal={() => handleRunStudioScript('kx.autoHeal();')}
        />
      )}

      {/* External LLM Raw Prompt Preview & Download Modal */}
      <AiPromptModal
        open={aiPromptOpen}
        initialMode={aiPromptMode}
        projectTitle={currentProjectTitle}
        nodes={nodes}
        storyboardScenes={storyboardScenes}
        duration={duration}
        environmentPreset={environmentPreset}
        screenPreview={screenPreview}
        onClose={() => setAiPromptOpen(false)}
      />

      {/* 100% AI-Free Explainer Fast-Builder Panel (only when not docked in explainer workspace) */}
      {activeWorkspace !== 'explainer' && (
        <ExplainerStudioPanel
          open={explainerPanelOpen}
          onClose={() => setExplainerPanelOpen(false)}
          currentTime={currentTime}
          duration={duration}
          nodes={nodes}
          selectedId={selectedId}
          selectedIds={selectedIds}
          subtitles={subtitles}
          effectsConfig={effectsConfig}
          storyboardCount={storyboardScenes.length}
          isPlayingAllStoryboard={storyboardPlayingAll}
          onSpawnDiorama={handleSpawnDiorama}
          onSpawnStoryProp={handleSpawnStoryProp}
          onSpawnSvgIcon3D={handleSpawnSvgIcon3D}
          onSpawnPropKit={handleSpawnExplainerPropKit}
          onSpawnWidget={(widgetKey) => {
            pushSceneHistory(`Tambah widget ${widgetKey}`);
            spawnAsset(widgetKey, [...cursor3D]);
          }}
          onBulkDuplicatePattern={handleBulkDuplicatePattern}
          onApplySmartLayout={handleApplySmartLayout}
          onApplyMotionAtPlayhead={handleApplyMotionAtPlayhead}
          onUpdateNodeMotionFlags={handleUpdateNodeMeta}
          onUpdateEffectsConfig={(patch) => {
            pushSceneHistory('Ubah efek sinema', 400);
            setEffectsConfig((prev) => ({ ...prev, ...patch }));
          }}
          onApplyStaggerEntrance={handleApplyStaggerEntrance}
          onApplyAutoCameraFocus={handleApplyAutoCameraFocus}
          onBuildVoiceDrivenTimeline={handleBuildVoiceDrivenTimeline}
          onBuildManualStoryboard={handleBuildManualStoryboard}
          onOpenStoryboardModal={() => setStoryboardOpen(true)}
          onTogglePlayAllStoryboard={handleTogglePlayAllStoryboard}
          onOpenExportVideo={() => {
            if (storyboardScenes.length >= 2) {
              syncActiveStoryboardScene();
              setExportInitialScope('storyboard');
            } else {
              setExportInitialScope('active');
            }
            setExportOpen(true);
          }}
        />
      )}

      {/* Project Loading Progress Overlay */}
      <ProjectLoadingOverlay state={projectLoading} onDismiss={dismissProjectLoading} />
    </div>
  );
}
