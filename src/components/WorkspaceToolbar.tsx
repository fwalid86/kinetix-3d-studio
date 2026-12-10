import React, { useState } from 'react';
import {
  Activity,
  Box,
  BoxSelect,
  Brush,
  Camera,
  ChevronLeft,
  ChevronRight,
  Circle,
  Code2,
  Combine,
  Copy,
  Crosshair,
  Download,
  Droplet,
  Eraser,
  Eye,
  Film,
  FolderPlus,
  Globe,
  Grid,
  Grid3X3,
  Hammer,
  Image,
  KeyRound,
  Layers,
  LayoutGrid,
  Lightbulb,
  LocateFixed,
  Magnet,
  Maximize2,
  Minimize2,
  Moon,
  MousePointer,
  Move,
  Network,
  PaintBucket,
  Paintbrush,
  Palette,
  Pause,
  PenTool,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  RotateCw,
  Scan,
  Scaling,
  Scissors,
  Sliders,
  Sparkles,
  Spline,
  Square,
  Sun,
  Sunrise,
  Trash2,
  Triangle,
  Undo2,
  Ungroup,
  Wand2,
  Waves,
  Zap,
} from 'lucide-react';
import {
  BlenderWorkspaceId,
  CameraViewMode,
  CompositingConfig,
  DEFAULT_COMPOSITING_CONFIG,
  EditSubMode,
  EnvironmentPreset,
  GeometryNodesGraphConfig,
  MeshOperationId,
  SceneLightingConfig,
  SceneNodeMeta,
  SculptBrushMode,
  StudioMaterialConfig,
  StudioMode,
  TexturePaintBrushConfig,
  TransformMode,
  TransformSpace,
} from '../types/studio';
import { MotionPresetId } from '../engine/animationEngine';
import { UvProjectionMode } from '../engine/uvEditorEngine';
import { GEOMETRY_NODES_PRESETS } from '../engine/geometryNodesEngine';
import { CursorSnapAlignMode } from '../engine/spatialPlacement';

interface ToolBtnDef {
  id: string;
  label: string;
  shortcut?: string;
  tooltip: string;
  icon: React.FC<{ className?: string }>;
  active?: boolean;
  disabled?: boolean;
  accent?: string;
  danger?: boolean;
  onClick: () => void;
}

type ToolItemOrDivider = ToolBtnDef | { divider: true; key: string };

export interface WorkspaceToolbarProps {
  activeWorkspace: BlenderWorkspaceId;
  selectedNode: SceneNodeMeta | null;
  hasAnySelection: boolean;
  hasMultipleSelection: boolean;
  hasDirectorCamera: boolean;
  studioMode: StudioMode;
  editSubMode: EditSubMode;
  transformMode: TransformMode;
  transformSpace: TransformSpace;
  cameraViewMode: CameraViewMode;
  placeCursorMode: boolean;
  boxSelectMode: boolean;
  sculptBrush: SculptBrushMode;
  sculptRadius: number;
  sculptStrength: number;
  sculptDyntopo?: boolean;
  mirrorX: boolean;
  snapGrid: boolean;
  extrudeDist: number;
  insetRatio: number;
  showGrid: boolean;
  showMotionPath: boolean;
  showSafeZone: boolean;
  isPlaying: boolean;
  loopPlayback: boolean;
  autoKey: boolean;
  environmentPreset: EnvironmentPreset;
  lightingConfig: SceneLightingConfig;
  texturePaintBrush: TexturePaintBrushConfig;
  compositingConfig: CompositingConfig;
  geometryNodesConfig: GeometryNodesGraphConfig;
  onSelectTransformMode: (m: TransformMode) => void;
  onChangeTransformSpace: (space: TransformSpace) => void;
  onTogglePlaceCursor: () => void;
  onToggleBoxSelectMode: () => void;
  onClearSelection: () => void;
  onSpawnQuickAsset: (assetKey: string) => void;
  onDuplicateSelected: () => void;
  onFocusSelected: () => void;
  onSnapSelectionToCursor?: (alignMode?: CursorSnapAlignMode) => void;
  onGroupSelected: () => void;
  onUngroupSelected?: () => void;
  canUngroup?: boolean;
  onDeleteSelected: () => void;
  onChangeEditSubMode: (sub: EditSubMode) => void;
  onChangeStudioMode: (mode: StudioMode) => void;
  onSelectAllSubElements: () => void;
  onMeshOp: (op: MeshOperationId) => void;
  onUndoGeo: () => void;
  onToggleMirrorX: () => void;
  onToggleSnapGrid: () => void;
  onChangeExtrudeDist: (v: number) => void;
  onChangeInsetRatio: (v: number) => void;
  onChangeSculptBrush: (b: SculptBrushMode) => void;
  onChangeSculptRadius: (v: number) => void;
  onChangeSculptStrength: (v: number) => void;
  onToggleSculptDyntopo?: () => void;
  onUvProjection: (mode: UvProjectionMode) => void;
  onUvPack: () => void;
  onUvFit: () => void;
  onUvToggleChecker: () => void;
  onChangePaintBrush: (patch: Partial<TexturePaintBrushConfig>) => void;
  onPaintResetTexture: () => void;
  onPaintDownloadPng: () => void;
  onUpdateSelectedMaterial: (patch: Partial<StudioMaterialConfig>) => void;
  onTogglePlay: () => void;
  onStopPlay: () => void;
  onToggleLoop: () => void;
  onToggleAutoKey: () => void;
  onInsertKeyframe: () => void;
  onToggleMotionPath: () => void;
  onApplyMotionPreset: (preset: MotionPresetId) => void;
  onChangeCameraViewMode: (m: CameraViewMode) => void;
  onSetCameraPreset: (preset: 'perspective' | 'front' | 'top' | 'side') => void;
  onCycleEnvironment: () => void;
  onToggleShadows: () => void;
  onToggleGrid: () => void;
  onToggleSafeZone: () => void;
  onCapturePng: () => void;
  onOpenVideoExport: () => void;
  onChangeCompositing: (patch: Partial<CompositingConfig>) => void;
  onApplyGeometryNodesConfig: (cfg: GeometryNodesGraphConfig, spawnNew?: boolean) => void;
  onRunScriptSnippet: (snippetId: 'cube' | 'sphere' | 'light' | 'grid3x3') => void;
  onOpenAiScriptPrompt: () => void;
  onUndoScene: () => void;
  isZenMode: boolean;
  onToggleZenMode: () => void;
}

const WORKSPACE_ACCENT_BADGE: Record<BlenderWorkspaceId, { title: string; cls: string }> = {
  layout: { title: 'Layout (Object Mode)', cls: 'text-amber-300 bg-amber-500/15 border-amber-500/35' },
  explainer: { title: 'Explainer Studio', cls: 'text-amber-300 bg-amber-500/20 border-amber-400/50' },
  modeling: { title: 'Modeling (Edit Mode)', cls: 'text-sky-300 bg-sky-500/15 border-sky-500/35' },
  sculpting: { title: 'Sculpting (Kuas 3D)', cls: 'text-rose-300 bg-rose-500/15 border-rose-500/35' },
  uv_editing: { title: 'UV Editing', cls: 'text-amber-300 bg-amber-500/15 border-amber-500/35' },
  texture_paint: { title: 'Texture Paint', cls: 'text-pink-300 bg-pink-500/15 border-pink-500/35' },
  shading: { title: 'Shading (Node Material)', cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' },
  animation: { title: 'Animation', cls: 'text-indigo-300 bg-indigo-500/15 border-indigo-500/35' },
  rendering: { title: 'Rendering', cls: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/35' },
  compositing: { title: 'Compositing', cls: 'text-fuchsia-300 bg-fuchsia-500/15 border-fuchsia-500/35' },
  geometry_nodes: { title: 'Geometry Nodes', cls: 'text-teal-300 bg-teal-500/15 border-teal-500/35' },
  scripting: { title: 'Scripting', cls: 'text-violet-300 bg-violet-500/15 border-violet-500/35' },
};

export const WorkspaceToolbar: React.FC<WorkspaceToolbarProps> = (props) => {
  const [collapsed, setCollapsed] = useState(false);
  const [showLabels, setShowLabels] = useState(false);

  const {
    activeWorkspace,
    selectedNode,
    hasAnySelection,
    hasMultipleSelection,
    hasDirectorCamera,
    studioMode,
    editSubMode,
    transformMode,
    transformSpace,
    cameraViewMode,
    placeCursorMode,
    boxSelectMode,
    sculptBrush,
    sculptDyntopo = true,
    mirrorX,
    snapGrid,
    showGrid,
    showMotionPath,
    showSafeZone,
    isPlaying,
    loopPlayback,
    autoKey,
    lightingConfig,
    texturePaintBrush,
    compositingConfig,
    geometryNodesConfig,
  } = props;

  const isMeshSelected = Boolean(
    selectedNode &&
      selectedNode.kind !== 'camera' &&
      selectedNode.kind !== 'light' &&
      selectedNode.kind !== 'group'
  );

  const buildTools = (): ToolItemOrDivider[] => {
    switch (activeWorkspace) {
      case 'explainer':
        return [
          {
            id: 'exp_select',
            label: 'Select / Batal',
            shortcut: 'Esc',
            tooltip: 'Mode Seleksi Objek',
            icon: MousePointer,
            active: !placeCursorMode && !boxSelectMode,
            onClick: () => {
              if (boxSelectMode) props.onToggleBoxSelectMode();
              else if (placeCursorMode) props.onTogglePlaceCursor();
              else if (hasAnySelection) props.onClearSelection();
            },
          },
          {
            id: 'exp_box_select',
            label: 'Seleksi Kotak',
            shortcut: 'B',
            tooltip: 'Drag kotak untuk memilih banyak objek sekaligus',
            icon: BoxSelect,
            active: boxSelectMode,
            accent: 'bg-sky-500/25 border-sky-400 text-sky-200',
            onClick: props.onToggleBoxSelectMode,
          },
          {
            id: 'exp_cursor',
            label: '3D Cursor',
            tooltip: 'Klik panggung untuk memilih lokasi spawn objek baru',
            icon: Crosshair,
            active: placeCursorMode,
            accent: 'bg-rose-500/25 border-rose-400 text-rose-200',
            onClick: props.onTogglePlaceCursor,
          },
          {
            id: 'exp_snap_cursor',
            label: 'Objek → Kursor',
            shortcut: '⇧G',
            tooltip: 'Pindahkan objek terpilih ke titik 3D Cursor (Shift+G)',
            icon: LocateFixed,
            disabled: !hasAnySelection,
            onClick: () => props.onSnapSelectionToCursor?.('origin'),
          },
          {
            id: 'exp_move',
            label: 'Move',
            shortcut: 'G',
            tooltip: 'Geser Objek (G)',
            icon: Move,
            active: transformMode === 'translate',
            onClick: () => props.onSelectTransformMode('translate'),
          },
          {
            id: 'exp_rotate',
            label: 'Rotate',
            shortcut: 'R',
            tooltip: 'Putar Objek (R)',
            icon: RotateCw,
            active: transformMode === 'rotate',
            onClick: () => props.onSelectTransformMode('rotate'),
          },
          {
            id: 'exp_scale',
            label: 'Scale',
            shortcut: 'S',
            tooltip: 'Skala Objek (S)',
            icon: Scaling,
            active: transformMode === 'scale',
            onClick: () => props.onSelectTransformMode('scale'),
          },
          {
            id: 'exp_space',
            label: transformSpace === 'local' ? 'Sumbu Objek' : 'Sumbu Global',
            shortcut: 'L',
            tooltip:
              transformSpace === 'local'
                ? 'Orientasi Gizmo: Sumbu Lokal Objek (klik atau tekan L untuk Global)'
                : 'Orientasi Gizmo: Sumbu Dunia Global (klik atau tekan L untuk Objek)',
            icon: transformSpace === 'local' ? Box : Globe,
            active: transformSpace === 'local',
            accent: 'bg-cyan-500/25 border-cyan-400 text-cyan-200',
            onClick: () => props.onChangeTransformSpace(transformSpace === 'local' ? 'world' : 'local'),
          },
          { divider: true, key: 'ex1' },
          {
            id: 'exp_dup',
            label: 'Duplikat',
            shortcut: '⇧D',
            tooltip: 'Duplikat objek terpilih',
            icon: Copy,
            disabled: !hasAnySelection,
            onClick: props.onDuplicateSelected,
          },
          {
            id: 'exp_group',
            label: 'Grup',
            tooltip: 'Gabungkan 2+ objek terpilih ke dalam 1 grup',
            icon: FolderPlus,
            disabled: !hasMultipleSelection,
            onClick: props.onGroupSelected,
          },
          {
            id: 'exp_focus',
            label: 'Fokus',
            tooltip: 'Fokuskan kamera orbit ke objek terpilih',
            icon: Maximize2,
            disabled: !selectedNode,
            onClick: props.onFocusSelected,
          },
          { divider: true, key: 'ex2' },
          {
            id: 'exp_play',
            label: isPlaying ? 'Pause' : 'Play',
            shortcut: 'Space',
            tooltip: 'Putar / Jeda Animasi Timeline (Space)',
            icon: isPlaying ? Pause : Play,
            active: isPlaying,
            accent: 'bg-amber-500/25 border-amber-400 text-amber-200',
            onClick: props.onTogglePlay,
          },
          {
            id: 'exp_dir',
            label: 'Kamera Sutradara',
            tooltip: 'Aktifkan sudut pandang Kamera Sutradara',
            icon: Camera,
            active: cameraViewMode === 'director',
            disabled: !hasDirectorCamera,
            accent: 'bg-cyan-500/25 border-cyan-400 text-cyan-200',
            onClick: () =>
              props.onChangeCameraViewMode(cameraViewMode === 'director' ? 'orbit' : 'director'),
          },
          {
            id: 'exp_popin',
            label: 'Pop-In',
            tooltip: 'Terapkan Pop-In Elastic di playhead',
            icon: Zap,
            disabled: !selectedNode,
            onClick: () => props.onApplyMotionPreset('pop_in_elastic'),
          },
          {
            id: 'exp_pulse',
            label: 'Sorot Pulse',
            tooltip: 'Sorot objek dengan efek pulse glow di playhead',
            icon: Sun,
            disabled: !selectedNode,
            onClick: () => props.onApplyMotionPreset('pulse_highlight'),
          },
        ];

      case 'layout':
        return [
          {
            id: 'select',
            label: 'Select / Batal',
            shortcut: 'Esc',
            tooltip: 'Mode Seleksi Objek (Klik objek di scene, klik lagi untuk batal pilih)',
            icon: MousePointer,
            active: !placeCursorMode && !boxSelectMode && studioMode === 'animate',
            onClick: () => {
              if (boxSelectMode) props.onToggleBoxSelectMode();
              else if (placeCursorMode) props.onTogglePlaceCursor();
              else if (hasAnySelection) props.onClearSelection();
            },
          },
          {
            id: 'box_select',
            label: 'Seleksi Kotak',
            shortcut: 'B',
            tooltip:
              'Drag kotak di viewport untuk pilih banyak objek sekaligus (Shift: tambah, Alt: kurangi; atau Shift+Drag kapan saja)',
            icon: BoxSelect,
            active: boxSelectMode && !placeCursorMode && studioMode === 'animate',
            accent: 'bg-sky-500/25 border-sky-400 text-sky-200',
            onClick: props.onToggleBoxSelectMode,
          },
          {
            id: 'cursor',
            label: '3D Cursor',
            tooltip: 'Tempatkan titik spawn 3D Cursor di permukaan scene',
            icon: Crosshair,
            active: placeCursorMode,
            accent: 'bg-rose-500/25 border-rose-400 text-rose-200',
            onClick: props.onTogglePlaceCursor,
          },
          {
            id: 'snap_to_cursor',
            label: 'Objek → Kursor',
            shortcut: '⇧G',
            tooltip: 'Pindahkan objek terpilih ke titik 3D Cursor (Shift+G)',
            icon: LocateFixed,
            disabled: !hasAnySelection,
            onClick: () => props.onSnapSelectionToCursor?.('origin'),
          },
          {
            id: 'move',
            label: 'Move (Geser)',
            shortcut: 'G',
            tooltip: 'Alat Geser Objek (G)',
            icon: Move,
            active: transformMode === 'translate',
            onClick: () => props.onSelectTransformMode('translate'),
          },
          {
            id: 'rotate',
            label: 'Rotate (Putar)',
            shortcut: 'R',
            tooltip: 'Alat Putar Objek (R)',
            icon: RotateCw,
            active: transformMode === 'rotate',
            onClick: () => props.onSelectTransformMode('rotate'),
          },
          {
            id: 'scale',
            label: 'Scale (Skala)',
            shortcut: 'S',
            tooltip: 'Alat Skala Objek (S)',
            icon: Scaling,
            active: transformMode === 'scale',
            onClick: () => props.onSelectTransformMode('scale'),
          },
          {
            id: 'axis_space',
            label: transformSpace === 'local' ? 'Sumbu Objek' : 'Sumbu Global',
            shortcut: 'L',
            tooltip:
              transformSpace === 'local'
                ? 'Orientasi Gizmo: Sumbu Objek (klik atau tekan L untuk Sumbu Global)'
                : 'Orientasi Gizmo: Sumbu Global (klik atau tekan L untuk Sumbu Objek)',
            icon: transformSpace === 'local' ? Box : Globe,
            active: transformSpace === 'local',
            accent: 'bg-cyan-500/25 border-cyan-400 text-cyan-200',
            onClick: () => props.onChangeTransformSpace(transformSpace === 'local' ? 'world' : 'local'),
          },
          { divider: true, key: 'd1' },
          {
            id: 'add_box',
            label: '+ Kubus',
            tooltip: 'Tambah Kubus baru di 3D Cursor',
            icon: Box,
            onClick: () => props.onSpawnQuickAsset('box'),
          },
          {
            id: 'add_sphere',
            label: '+ Bola',
            tooltip: 'Tambah Bola baru di 3D Cursor',
            icon: Circle,
            onClick: () => props.onSpawnQuickAsset('sphere'),
          },
          {
            id: 'add_light',
            label: '+ Lampu',
            tooltip: 'Tambah Point Light di 3D Cursor',
            icon: Lightbulb,
            onClick: () => props.onSpawnQuickAsset('point_light'),
          },
          {
            id: 'add_cam',
            label: '+ Kamera',
            tooltip: 'Tambah Kamera Sinema baru',
            icon: Camera,
            onClick: () => props.onSpawnQuickAsset('director_camera'),
          },
          { divider: true, key: 'd2' },
          {
            id: 'dup',
            label: 'Duplikat',
            shortcut: '⇧D',
            tooltip: 'Duplikat objek terpilih (Shift+D)',
            icon: Copy,
            disabled: !hasAnySelection,
            onClick: props.onDuplicateSelected,
          },
          {
            id: 'focus',
            label: 'Fokus Kamera',
            tooltip: 'Fokuskan viewport ke objek terpilih',
            icon: Maximize2,
            disabled: !selectedNode,
            onClick: props.onFocusSelected,
          },
          {
            id: 'group',
            label: 'Grup Objek',
            shortcut: '⌃G',
            tooltip: 'Gabung beberapa objek terpilih ke dalam Grup (Ctrl+G)',
            icon: FolderPlus,
            disabled: !hasMultipleSelection,
            onClick: props.onGroupSelected,
          },
          ...(props.onUngroupSelected
            ? [
                {
                  id: 'ungroup',
                  label: 'Pisah Grup',
                  shortcut: '⌃⇧G',
                  tooltip: 'Pisahkan Grup menjadi objek terpisah (Ctrl+Shift+G)',
                  icon: Ungroup,
                  disabled: !(props.canUngroup ?? selectedNode?.kind === 'group'),
                  onClick: props.onUngroupSelected,
                } as ToolBtnDef,
              ]
            : []),
          {
            id: 'del',
            label: 'Hapus',
            shortcut: 'Del',
            tooltip: 'Hapus objek terpilih',
            icon: Trash2,
            disabled: !hasAnySelection,
            danger: true,
            onClick: props.onDeleteSelected,
          },
        ];

      case 'modeling':
        return [
          {
            id: 'sub_v',
            label: 'Vertex',
            shortcut: '1',
            tooltip: 'Mode pilih titik sudut (Vertex)',
            icon: Circle,
            active: studioMode === 'model_edit' && editSubMode === 'vertex',
            onClick: () => {
              props.onChangeStudioMode('model_edit');
              props.onChangeEditSubMode('vertex');
            },
          },
          {
            id: 'sub_e',
            label: 'Edge',
            shortcut: '2',
            tooltip: 'Mode pilih rusuk (Edge)',
            icon: Spline,
            active: studioMode === 'model_edit' && editSubMode === 'edge',
            onClick: () => {
              props.onChangeStudioMode('model_edit');
              props.onChangeEditSubMode('edge');
            },
          },
          {
            id: 'sub_f',
            label: 'Face',
            shortcut: '3',
            tooltip: 'Mode pilih bidang (Face)',
            icon: Square,
            active: studioMode === 'model_edit' && editSubMode === 'face',
            onClick: () => {
              props.onChangeStudioMode('model_edit');
              props.onChangeEditSubMode('face');
            },
          },
          {
            id: 'polypen',
            label: 'Poly-Pen 3D',
            tooltip: 'Gambar kurva/dinding/tabung 3D langsung dengan klik titik',
            icon: PenTool,
            active: studioMode === 'poly_draw',
            accent: 'bg-violet-500/25 border-violet-400 text-violet-200',
            onClick: () =>
              props.onChangeStudioMode(studioMode === 'poly_draw' ? 'model_edit' : 'poly_draw'),
          },
          {
            id: 'box_select',
            label: 'Seleksi Kotak',
            shortcut: 'B',
            tooltip:
              'Seret kotak di viewport untuk pilih banyak vertex/edge/face sekaligus (atau Shift+Drag)',
            icon: BoxSelect,
            active: boxSelectMode && studioMode === 'model_edit',
            accent: 'bg-sky-500/25 border-sky-400 text-sky-200',
            onClick: props.onToggleBoxSelectMode,
          },
          { divider: true, key: 'm1' },
          {
            id: 'move',
            label: 'Geser Elemen',
            shortcut: 'G',
            tooltip: 'Geser vertex/edge/face terpilih',
            icon: Move,
            active: transformMode === 'translate',
            onClick: () => props.onSelectTransformMode('translate'),
          },
          {
            id: 'rotate',
            label: 'Putar Elemen',
            shortcut: 'R',
            tooltip: 'Putar elemen terpilih',
            icon: RotateCw,
            active: transformMode === 'rotate',
            onClick: () => props.onSelectTransformMode('rotate'),
          },
          {
            id: 'scale',
            label: 'Skala Elemen',
            shortcut: 'S',
            tooltip: 'Skala elemen terpilih',
            icon: Scaling,
            active: transformMode === 'scale',
            onClick: () => props.onSelectTransformMode('scale'),
          },
          {
            id: 'mod_axis_space',
            label:
              transformSpace === 'normal'
                ? 'Sumbu Normal'
                : transformSpace === 'local'
                  ? 'Sumbu Objek'
                  : 'Sumbu Global',
            shortcut: 'L',
            tooltip:
              transformSpace === 'normal'
                ? 'Orientasi Gizmo: Sumbu Normal Permukaan Face/Vertex (klik atau L untuk Global)'
                : transformSpace === 'local'
                  ? 'Orientasi Gizmo: Sumbu Lokal Objek (klik atau L untuk Normal)'
                  : 'Orientasi Gizmo: Sumbu Dunia Global (klik atau L untuk Objek)',
            icon: transformSpace === 'normal' ? Crosshair : transformSpace === 'local' ? Box : Globe,
            active: transformSpace !== 'world',
            accent:
              transformSpace === 'normal'
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : 'bg-cyan-500/25 border-cyan-400 text-cyan-200',
            onClick: () =>
              props.onChangeTransformSpace(
                transformSpace === 'world'
                  ? 'local'
                  : transformSpace === 'local'
                    ? 'normal'
                    : 'world'
              ),
          },
          { divider: true, key: 'm2' },
          {
            id: 'extrude',
            label: 'Extrude Face',
            shortcut: 'E',
            tooltip: 'Extrude Region — Tarik keluar bidang face terpilih (E)',
            icon: Plus,
            disabled: !isMeshSelected,
            accent: 'bg-sky-500/20 border-sky-400/50 text-sky-200',
            onClick: () => props.onMeshOp('extrude_face'),
          },
          {
            id: 'inset',
            label: 'Inset Faces',
            tooltip: 'Buat bingkai bidang di dalam face terpilih',
            icon: Minimize2,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('inset_face'),
          },
          {
            id: 'bevel',
            label: 'Bevel',
            tooltip: 'Tumpulkan sudut tepi mesh (Bevel/Chamfer)',
            icon: Scissors,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('bevel'),
          },
          {
            id: 'loop_cut_y',
            label: 'Loop Cut',
            tooltip: 'Potong cincin edge di tengah / area face terpilih (sumbu Y)',
            icon: Activity,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('loop_cut_y'),
          },
          {
            id: 'subdiv_smooth',
            label: 'Subdiv Halus',
            tooltip: 'Subdivide Halus Organik (×4 + relaksasi bentuk untuk wajah/organik)',
            icon: Sparkles,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('subdivide_smooth'),
          },
          {
            id: 'subdiv',
            label: 'Subdivide ×4',
            tooltip: 'Pecah segitiga mesh ×4 untuk detail lebih rapat',
            icon: Grid3X3,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('subdivide'),
          },
          {
            id: 'solidify',
            label: 'Solidify',
            tooltip: 'Tambahkan ketebalan dinding pada permukaan',
            icon: Layers,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('solidify'),
          },
          {
            id: 'poke',
            label: 'Poke Faces',
            tooltip: 'Tarik titik tengah face membentuk piramida kecil',
            icon: Sparkles,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('poke_face'),
          },
          {
            id: 'smooth',
            label: 'Smooth',
            tooltip: 'Haluskan lekukan vertex permukaan',
            icon: Waves,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('smooth'),
          },
          { divider: true, key: 'm3' },
          {
            id: 'twist',
            label: 'Twist',
            tooltip: 'Puntir geometri pada sumbu vertikal',
            icon: RefreshCw,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('twist'),
          },
          {
            id: 'taper',
            label: 'Taper',
            tooltip: 'Runcingkan bagian atas mesh',
            icon: Triangle,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('taper'),
          },
          {
            id: 'bend',
            label: 'Bend',
            tooltip: 'Lengkungkan geometri mesh',
            icon: Spline,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('bend'),
          },
          {
            id: 'mirror',
            label: 'Mirror Simetri',
            tooltip: 'Aktifkan cermin simetri X saat mengedit vertex',
            icon: Combine,
            active: mirrorX,
            onClick: props.onToggleMirrorX,
          },
          {
            id: 'undo_geo',
            label: 'Undo Mesh',
            tooltip: 'Batalkan operasi edit geometri terakhir',
            icon: Undo2,
            disabled: !isMeshSelected,
            onClick: props.onUndoGeo,
          },
        ];

      case 'sculpting':
        return [
          {
            id: 'sc_grab',
            label: 'Grab (Tarik)',
            tooltip: 'Grab / Tarik — Seret & tarik bentuk anatomi besar (seperti batang/cuping hidung)',
            icon: Move,
            active: sculptBrush === 'grab',
            accent: 'bg-rose-500/25 border-rose-400 text-rose-200',
            onClick: () => props.onChangeSculptBrush('grab'),
          },
          {
            id: 'sc_inflate',
            label: 'Inflate',
            tooltip: 'Draw / Inflate — Menggembungkan permukaan ke arah normal',
            icon: Plus,
            active: sculptBrush === 'inflate',
            accent: 'bg-rose-500/25 border-rose-400 text-rose-200',
            onClick: () => props.onChangeSculptBrush('inflate'),
          },
          {
            id: 'sc_clay',
            label: 'Clay Buildup',
            tooltip: 'Clay Buildup — Menumpuk volume tanah liat halus (bagus untuk bentuk wajah)',
            icon: Layers,
            active: sculptBrush === 'clay',
            accent: 'bg-rose-500/25 border-rose-400 text-rose-200',
            onClick: () => props.onChangeSculptBrush('clay'),
          },
          {
            id: 'sc_carve',
            label: 'Carve',
            tooltip: 'Carve / Clay Dig — Memahat cekungan ke dalam mesh (lubang hidung/soket)',
            icon: Hammer,
            active: sculptBrush === 'carve',
            accent: 'bg-rose-500/25 border-rose-400 text-rose-200',
            onClick: () => props.onChangeSculptBrush('carve'),
          },
          {
            id: 'sc_crease',
            label: 'Crease',
            tooltip: 'Crease — Mengukir lipatan tajam (lipatan cuping hidung, kelopak mata, bibir)',
            icon: PenTool,
            active: sculptBrush === 'crease',
            accent: 'bg-rose-500/25 border-rose-400 text-rose-200',
            onClick: () => props.onChangeSculptBrush('crease'),
          },
          {
            id: 'sc_pinch',
            label: 'Pinch',
            tooltip: 'Pinch — Mencubit & menajamkan tepi punggung atau garis lipatan',
            icon: Minimize2,
            active: sculptBrush === 'pinch',
            accent: 'bg-rose-500/25 border-rose-400 text-rose-200',
            onClick: () => props.onChangeSculptBrush('pinch'),
          },
          {
            id: 'sc_flatten',
            label: 'Flatten',
            tooltip: 'Flatten — Meratakan permukaan menjadi bidang datar',
            icon: Square,
            active: sculptBrush === 'flatten',
            accent: 'bg-rose-500/25 border-rose-400 text-rose-200',
            onClick: () => props.onChangeSculptBrush('flatten'),
          },
          {
            id: 'sc_smooth',
            label: 'Smooth',
            tooltip: 'Smooth — Menghaluskan detail pahatan yang tajam',
            icon: Waves,
            active: sculptBrush === 'smooth',
            accent: 'bg-rose-500/25 border-rose-400 text-rose-200',
            onClick: () => props.onChangeSculptBrush('smooth'),
          },
          { divider: true, key: 's1' },
          {
            id: 'sc_dyntopo',
            label: 'Dyntopo',
            tooltip: 'Dynamic Topology — Tambah kepadatan poligon otomatis di area kuas saat memahat',
            icon: Zap,
            active: sculptDyntopo,
            accent: 'bg-amber-500/25 border-amber-400 text-amber-200',
            onClick: () => props.onToggleSculptDyntopo?.(),
          },
          {
            id: 'sc_mirror',
            label: 'Simetri X',
            tooltip: 'Mirror X — Memahat kiri & kanan secara simetris bersamaan',
            icon: Combine,
            active: mirrorX,
            onClick: props.onToggleMirrorX,
          },
          {
            id: 'sc_subdiv_smooth',
            label: 'Subdiv Halus',
            tooltip: 'Subdivide Halus Organik (×4 + relaksasi bentuk)',
            icon: Sparkles,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('subdivide_smooth'),
          },
          {
            id: 'sc_subdiv',
            label: 'Subdivide ×4',
            tooltip: 'Tambah kepadatan poligon (Subdivide) agar pahatan lebih halus',
            icon: Grid3X3,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('subdivide'),
          },
          {
            id: 'sc_gsmooth',
            label: 'Smooth Global',
            tooltip: 'Haluskan seluruh permukaan mesh sekaligus',
            icon: Droplet,
            disabled: !isMeshSelected,
            onClick: () => props.onMeshOp('smooth'),
          },
          {
            id: 'sc_undo',
            label: 'Undo Pahatan',
            tooltip: 'Batalkan goresan pahat terakhir',
            icon: Undo2,
            disabled: !isMeshSelected,
            onClick: props.onUndoGeo,
          },
        ];

      case 'uv_editing':
        return [
          {
            id: 'uv_box',
            label: 'Box Project',
            tooltip: 'Proyeksi UV 6 sisi kubus otomatis (cocok untuk objek arsitektur/box)',
            icon: Box,
            disabled: !isMeshSelected,
            onClick: () => props.onUvProjection('box'),
          },
          {
            id: 'uv_pxz',
            label: 'Planar Atas',
            tooltip: 'Proyeksi Planar dari sumbu atas (XZ)',
            icon: Square,
            disabled: !isMeshSelected,
            onClick: () => props.onUvProjection('planar_xz'),
          },
          {
            id: 'uv_pxy',
            label: 'Planar Depan',
            tooltip: 'Proyeksi Planar dari depan (XY)',
            icon: Grid,
            disabled: !isMeshSelected,
            onClick: () => props.onUvProjection('planar_xy'),
          },
          {
            id: 'uv_cyl',
            label: 'Silinder UV',
            tooltip: 'Bentangkan UV melingkar (Silinder)',
            icon: Layers,
            disabled: !isMeshSelected,
            onClick: () => props.onUvProjection('cylindrical'),
          },
          {
            id: 'uv_sph',
            label: 'Sferis UV',
            tooltip: 'Bentangkan UV bulat (Spherical)',
            icon: Globe,
            disabled: !isMeshSelected,
            onClick: () => props.onUvProjection('spherical'),
          },
          { divider: true, key: 'u1' },
          {
            id: 'uv_pack',
            label: 'Pack Islands',
            tooltip: 'Susun ulang pulau UV agar rapi & tidak bertumpuk di kotak 0..1',
            icon: LayoutGrid,
            disabled: !isMeshSelected,
            onClick: props.onUvPack,
          },
          {
            id: 'uv_fit',
            label: 'Fit 0..1',
            tooltip: 'Skala seluruh UV pas memenuhi area 0..1',
            icon: Maximize2,
            disabled: !isMeshSelected,
            onClick: props.onUvFit,
          },
          {
            id: 'uv_chk',
            label: 'Checker Test',
            tooltip: 'Pasang/lepas tekstur Checkerboard untuk cek distorsi UV',
            icon: Grid3X3,
            active: selectedNode?.material.texturePreset === 'checker',
            disabled: !isMeshSelected,
            onClick: props.onUvToggleChecker,
          },
          {
            id: 'uv_focus',
            label: 'Fokus Mesh',
            tooltip: 'Fokuskan kamera ke objek aktif',
            icon: Crosshair,
            disabled: !selectedNode,
            onClick: props.onFocusSelected,
          },
        ];

      case 'texture_paint':
        return [
          {
            id: 'tp_draw',
            label: 'Draw Brush',
            tooltip: 'Kuas Cat — Lukis langsung di model 3D atau kanvas UV 2D',
            icon: Paintbrush,
            active: texturePaintBrush.mode === 'draw',
            accent: 'bg-pink-500/25 border-pink-400 text-pink-200',
            onClick: () => props.onChangePaintBrush({ mode: 'draw' }),
          },
          {
            id: 'tp_erase',
            label: 'Eraser',
            tooltip: 'Penghapus — Kembalikan warna asli material di area sapuan',
            icon: Eraser,
            active: texturePaintBrush.mode === 'erase',
            accent: 'bg-pink-500/25 border-pink-400 text-pink-200',
            onClick: () => props.onChangePaintBrush({ mode: 'erase' }),
          },
          {
            id: 'tp_fill',
            label: 'Fill Bucket',
            tooltip: 'Ember Cat — Isi seluruh tekstur dengan warna terpilih',
            icon: PaintBucket,
            active: texturePaintBrush.mode === 'fill',
            accent: 'bg-pink-500/25 border-pink-400 text-pink-200',
            onClick: () => props.onChangePaintBrush({ mode: 'fill' }),
          },
          { divider: true, key: 'tp1' },
          {
            id: 'tp_uv',
            label: 'Wireframe UV',
            tooltip: 'Tampilkan/sembunyikan garis jaring UV di kanvas 2D',
            icon: Grid3X3,
            active: texturePaintBrush.showUvOverlay,
            onClick: () =>
              props.onChangePaintBrush({ showUvOverlay: !texturePaintBrush.showUvOverlay }),
          },
          {
            id: 'tp_reset',
            label: 'Reset Cat',
            tooltip: 'Bersihkan tekstur lukisan dan kembalikan material asal',
            icon: RotateCcw,
            disabled: !isMeshSelected,
            onClick: props.onPaintResetTexture,
          },
          {
            id: 'tp_dl',
            label: 'Unduh PNG',
            tooltip: 'Simpan hasil lukisan tekstur sebagai file PNG',
            icon: Download,
            disabled: !isMeshSelected,
            onClick: props.onPaintDownloadPng,
          },
        ];

      case 'shading':
        return [
          {
            id: 'sh_chrome',
            label: 'Chrome',
            tooltip: 'Terapkan material Logam Chrome mengkilap',
            icon: Sparkles,
            disabled: !isMeshSelected,
            onClick: () =>
              props.onUpdateSelectedMaterial({
                color: '#e2e8f0',
                metalness: 0.96,
                roughness: 0.12,
                clearcoat: 0.3,
                transmission: 0,
                texturePreset: 'brushed_metal',
              }),
          },
          {
            id: 'sh_gold',
            label: 'Emas',
            tooltip: 'Terapkan material Emas metalik',
            icon: Circle,
            disabled: !isMeshSelected,
            onClick: () =>
              props.onUpdateSelectedMaterial({
                color: '#f59e0b',
                metalness: 0.94,
                roughness: 0.16,
                clearcoat: 0.4,
                transmission: 0,
                texturePreset: 'none',
              }),
          },
          {
            id: 'sh_glass',
            label: 'Kaca Optik',
            tooltip: 'Terapkan shader Kaca Transparan (Transmission)',
            icon: Droplet,
            disabled: !isMeshSelected,
            onClick: () =>
              props.onUpdateSelectedMaterial({
                color: '#bae6fd',
                metalness: 0,
                roughness: 0.04,
                clearcoat: 1,
                transmission: 0.9,
                opacity: 1,
                texturePreset: 'none',
              }),
          },
          {
            id: 'sh_neon',
            label: 'Neon Glow',
            tooltip: 'Terapkan shader Emissive Neon menyala',
            icon: Zap,
            disabled: !isMeshSelected,
            onClick: () =>
              props.onUpdateSelectedMaterial({
                color: '#0ea5e9',
                metalness: 0.1,
                roughness: 0.25,
                emissive: '#38bdf8',
                emissiveIntensity: 1.6,
                transmission: 0,
                texturePreset: 'grid_tech',
              }),
          },
          { divider: true, key: 'sh1' },
          {
            id: 'sh_wire',
            label: 'Wireframe',
            tooltip: 'Toggle tampilan Wireframe pada objek terpilih',
            icon: Grid,
            active: Boolean(selectedNode?.material.wireframe),
            disabled: !isMeshSelected,
            onClick: () =>
              props.onUpdateSelectedMaterial({ wireframe: !selectedNode?.material.wireframe }),
          },
          {
            id: 'sh_flat',
            label: 'Flat Shading',
            tooltip: 'Toggle Flat vs Smooth shading poligon',
            icon: Box,
            active: Boolean(selectedNode?.material.flatShading),
            disabled: !isMeshSelected,
            onClick: () =>
              props.onUpdateSelectedMaterial({ flatShading: !selectedNode?.material.flatShading }),
          },
          {
            id: 'sh_dbl',
            label: 'Double Sided',
            tooltip: 'Render kedua sisi permukaan (depan & belakang)',
            icon: Layers,
            active: Boolean(selectedNode?.material.doubleSided),
            disabled: !isMeshSelected,
            onClick: () =>
              props.onUpdateSelectedMaterial({ doubleSided: !selectedNode?.material.doubleSided }),
          },
        ];

      case 'animation':
        return [
          {
            id: 'box_select',
            label: 'Seleksi Kotak',
            shortcut: 'B',
            tooltip:
              'Seret kotak di viewport untuk pilih banyak objek sekaligus (atau Shift+Drag)',
            icon: BoxSelect,
            active: boxSelectMode,
            accent: 'bg-sky-500/25 border-sky-400 text-sky-200',
            onClick: props.onToggleBoxSelectMode,
          },
          {
            id: 'an_snap_cursor',
            label: 'Objek → Kursor',
            shortcut: '⇧G',
            tooltip: 'Pindahkan objek terpilih ke titik 3D Cursor (Shift+G)',
            icon: LocateFixed,
            disabled: !hasAnySelection,
            onClick: () => props.onSnapSelectionToCursor?.('origin'),
          },
          { divider: true, key: 'a0' },
          {
            id: 'an_play',
            label: isPlaying ? 'Pause' : 'Play',
            shortcut: 'Space',
            tooltip: 'Putar / Jeda animasi timeline (Space)',
            icon: isPlaying ? Pause : Play,
            active: isPlaying,
            accent: 'bg-indigo-500/25 border-indigo-400 text-indigo-200',
            onClick: props.onTogglePlay,
          },
          {
            id: 'an_stop',
            label: 'Stop & Awal',
            tooltip: 'Hentikan animasi & kembali ke detik 0',
            icon: Square,
            onClick: props.onStopPlay,
          },
          {
            id: 'an_loop',
            label: 'Loop',
            tooltip: 'Putar berulang (Loop Playback)',
            icon: Repeat,
            active: loopPlayback,
            onClick: props.onToggleLoop,
          },
          {
            id: 'an_autokey',
            label: 'Auto-Key',
            tooltip: 'Otomatis rekam keyframe saat memindah objek',
            icon: Sparkles,
            active: autoKey,
            accent: 'bg-rose-500/25 border-rose-400 text-rose-200',
            onClick: props.onToggleAutoKey,
          },
          { divider: true, key: 'a1' },
          {
            id: 'an_kf',
            label: '+ Keyframe',
            shortcut: 'I',
            tooltip: 'Sisipkan keyframe transform saat ini (I)',
            icon: KeyRound,
            disabled: !selectedNode,
            onClick: props.onInsertKeyframe,
          },
          {
            id: 'an_path',
            label: 'Jalur Gerak',
            tooltip: 'Tampilkan/sembunyikan kurva jalur gerak (Motion Path)',
            icon: Spline,
            active: showMotionPath,
            onClick: props.onToggleMotionPath,
          },
          { divider: true, key: 'a2' },
          {
            id: 'an_popin',
            label: 'Pop-In',
            tooltip: 'Muncul cepat dengan efek memantul elastis di playhead',
            icon: Zap,
            disabled: !selectedNode,
            onClick: () => props.onApplyMotionPreset('pop_in_elastic'),
          },
          {
            id: 'an_slide_l',
            label: 'Slide Kiri',
            tooltip: 'Masuk meluncur dari sisi kiri di playhead',
            icon: Move,
            disabled: !selectedNode,
            onClick: () => props.onApplyMotionPreset('slide_in_left'),
          },
          {
            id: 'an_pulse',
            label: 'Sorot Pulse',
            tooltip: 'Membesar dan menyala singkat untuk menyorot objek',
            icon: Sun,
            disabled: !selectedNode,
            onClick: () => props.onApplyMotionPreset('pulse_highlight'),
          },
          {
            id: 'an_bounce',
            label: 'Preset Bounce',
            tooltip: 'Terapkan animasi memantul (Bounce Pop)',
            icon: Activity,
            disabled: !selectedNode,
            onClick: () => props.onApplyMotionPreset('bounce_pop'),
          },
          {
            id: 'an_spin',
            label: 'Preset Putar',
            tooltip: 'Terapkan animasi berputar 360° (Turntable)',
            icon: RotateCw,
            disabled: !selectedNode,
            onClick: () => props.onApplyMotionPreset('turntable'),
          },
          {
            id: 'an_float',
            label: 'Preset Melayang',
            tooltip: 'Terapkan animasi mengambang halus (Hover Float)',
            icon: Waves,
            disabled: !selectedNode,
            onClick: () => props.onApplyMotionPreset('hover_float'),
          },
          {
            id: 'an_orbit',
            label: 'Preset Orbit',
            tooltip: 'Terapkan animasi mengorbit mengelilingi titik pusat',
            icon: Globe,
            disabled: !selectedNode,
            onClick: () => props.onApplyMotionPreset('orbit_path'),
          },
        ];

      case 'rendering':
        return [
          {
            id: 'rn_dir',
            label: 'Kamera Sinema',
            tooltip: 'Lihat dari lensa Kamera Sinema (Director View)',
            icon: Camera,
            active: cameraViewMode === 'director',
            disabled: !hasDirectorCamera,
            accent: 'bg-cyan-500/25 border-cyan-400 text-cyan-200',
            onClick: () =>
              props.onChangeCameraViewMode(cameraViewMode === 'director' ? 'orbit' : 'director'),
          },
          {
            id: 'rn_orbit',
            label: 'Orbit Bebas',
            tooltip: 'Kembali ke kamera Orbit Editor',
            icon: Eye,
            active: cameraViewMode === 'orbit',
            onClick: () => props.onChangeCameraViewMode('orbit'),
          },
          {
            id: 'rn_3d',
            label: 'Sudut 3D',
            tooltip: 'Reset sudut kamera 3D perspektif',
            icon: Box,
            onClick: () => props.onSetCameraPreset('perspective'),
          },
          { divider: true, key: 'r1' },
          {
            id: 'rn_env',
            label: 'Ganti Langit',
            tooltip: 'Ganti preset atmosfer (Siang / Senja / Malam / Studio)',
            icon:
              props.environmentPreset === 'sunset_world'
                ? Sunrise
                : props.environmentPreset === 'night_world'
                ? Moon
                : Sun,
            onClick: props.onCycleEnvironment,
          },
          {
            id: 'rn_shadow',
            label: 'Bayangan',
            tooltip: 'Aktif/nonaktifkan kalkulasi bayangan cahaya',
            icon: Layers,
            active: lightingConfig.shadowsEnabled,
            onClick: props.onToggleShadows,
          },
          {
            id: 'rn_safe',
            label: 'Safe Zone 9:16',
            tooltip: 'Tampilkan panduan batas aman Reels/Shorts',
            icon: Scan,
            active: showSafeZone,
            onClick: props.onToggleSafeZone,
          },
          {
            id: 'rn_grid',
            label: 'Grid Lantai',
            tooltip: 'Tampilkan/sembunyikan grid bantu',
            icon: Grid3X3,
            active: showGrid,
            onClick: props.onToggleGrid,
          },
          { divider: true, key: 'r2' },
          {
            id: 'rn_png',
            label: 'Render PNG',
            tooltip: 'Simpan tangkapan layar hasil render sebagai file PNG',
            icon: Image,
            accent: 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200',
            onClick: props.onCapturePng,
          },
          {
            id: 'rn_vid',
            label: 'Export Video',
            tooltip: 'Render & export video animasi WebM / MP4',
            icon: Film,
            accent: 'bg-amber-500/20 border-amber-400/60 text-amber-200',
            onClick: props.onOpenVideoExport,
          },
        ];

      case 'compositing':
        return [
          {
            id: 'cp_toggle',
            label: 'Use Nodes',
            tooltip: 'Aktifkan/Matikan semua node efek pasca-proses (Compositing)',
            icon: Sparkles,
            active: compositingConfig.enabled,
            accent: 'bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-200',
            onClick: () => props.onChangeCompositing({ enabled: !compositingConfig.enabled }),
          },
          { divider: true, key: 'c1' },
          {
            id: 'cp_neutral',
            label: 'Netral Studio',
            tooltip: 'Look Netral Studio bersih',
            icon: Sun,
            onClick: () =>
              props.onChangeCompositing({
                enabled: true,
                bloom: 0.15,
                exposure: 1.02,
                contrast: 1.04,
                saturation: 1.04,
                temperature: 0,
                vignette: 0.12,
                dofStrength: 0,
              }),
          },
          {
            id: 'cp_cinema',
            label: 'Sinema Emas',
            tooltip: 'Look Sinema Hangat dengan kontras & vignette film',
            icon: Sunrise,
            onClick: () =>
              props.onChangeCompositing({
                enabled: true,
                bloom: 0.38,
                exposure: 1.06,
                contrast: 1.16,
                saturation: 1.18,
                temperature: 0.35,
                vignette: 0.42,
                dofStrength: 0.35,
              }),
          },
          {
            id: 'cp_neon',
            label: 'Bloom Neon',
            tooltip: 'Look Cahaya Glow / Bloom kuat bergaya futuristik',
            icon: Zap,
            onClick: () =>
              props.onChangeCompositing({
                enabled: true,
                bloom: 0.72,
                exposure: 1.1,
                contrast: 1.22,
                saturation: 1.38,
                temperature: -0.25,
                vignette: 0.35,
                dofStrength: 0.2,
              }),
          },
          {
            id: 'cp_noir',
            label: 'Noir Kontras',
            tooltip: 'Look Monokrom Sinematik Kontras Tinggi',
            icon: Moon,
            onClick: () =>
              props.onChangeCompositing({
                enabled: true,
                bloom: 0.22,
                exposure: 0.96,
                contrast: 1.38,
                saturation: 0.15,
                temperature: -0.1,
                vignette: 0.65,
                dofStrength: 0.4,
              }),
          },
          { divider: true, key: 'c2' },
          {
            id: 'cp_reset',
            label: 'Reset Node',
            tooltip: 'Kembalikan seluruh node Compositor ke default',
            icon: RotateCcw,
            onClick: () => props.onChangeCompositing(DEFAULT_COMPOSITING_CONFIG),
          },
          {
            id: 'cp_save',
            label: 'Simpan PNG',
            tooltip: 'Simpan hasil akhir lengkap dengan efek Compositing ke PNG',
            icon: Download,
            onClick: props.onCapturePng,
          },
        ];

      case 'geometry_nodes':
        return [
          ...GEOMETRY_NODES_PRESETS.map((preset, idx) => ({
            id: `gn_${preset.id}`,
            label: preset.name.split(' ').slice(0, 2).join(' '),
            tooltip: `${preset.name} — ${preset.description}`,
            icon: idx === 0 ? Network : idx === 1 ? Sparkles : idx === 2 ? Circle : Waves,
            onClick: () => props.onApplyGeometryNodesConfig({ ...preset.config }),
          })),
          { divider: true, key: 'g1' },
          {
            id: 'gn_sub',
            label: 'Subdivide',
            tooltip: 'Toggle node Subdivide Surface',
            icon: Grid3X3,
            active: geometryNodesConfig.subdivideEnabled,
            onClick: () =>
              props.onApplyGeometryNodesConfig({
                ...geometryNodesConfig,
                subdivideEnabled: !geometryNodesConfig.subdivideEnabled,
              }),
          },
          {
            id: 'gn_noise',
            label: 'Noise Displace',
            tooltip: 'Toggle node Noise Texture displacement',
            icon: Activity,
            active: geometryNodesConfig.noiseEnabled,
            onClick: () =>
              props.onApplyGeometryNodesConfig({
                ...geometryNodesConfig,
                noiseEnabled: !geometryNodesConfig.noiseEnabled,
              }),
          },
          {
            id: 'gn_twist',
            label: 'Twist',
            tooltip: 'Toggle node Twist puntir',
            icon: RefreshCw,
            active: geometryNodesConfig.twistEnabled,
            onClick: () =>
              props.onApplyGeometryNodesConfig({
                ...geometryNodesConfig,
                twistEnabled: !geometryNodesConfig.twistEnabled,
                twistAngle: geometryNodesConfig.twistEnabled ? 0 : geometryNodesConfig.twistAngle || 120,
              }),
          },
          {
            id: 'gn_solid',
            label: 'Solidify',
            tooltip: 'Toggle node Solidify penebal',
            icon: Layers,
            active: geometryNodesConfig.solidifyEnabled,
            onClick: () =>
              props.onApplyGeometryNodesConfig({
                ...geometryNodesConfig,
                solidifyEnabled: !geometryNodesConfig.solidifyEnabled,
              }),
          },
          {
            id: 'gn_array',
            label: 'Radial Array',
            tooltip: 'Toggle node Instance melingkar (Radial Array)',
            icon: Globe,
            active: geometryNodesConfig.radialArrayEnabled,
            onClick: () =>
              props.onApplyGeometryNodesConfig({
                ...geometryNodesConfig,
                radialArrayEnabled: !geometryNodesConfig.radialArrayEnabled,
              }),
          },
          { divider: true, key: 'g2' },
          {
            id: 'gn_spawn',
            label: 'Buat Baru',
            tooltip: 'Spawn objek 3D baru dari konfigurasi Geometry Nodes saat ini',
            icon: Plus,
            accent: 'bg-teal-500/20 border-teal-400/60 text-teal-200',
            onClick: () => props.onApplyGeometryNodesConfig({ ...geometryNodesConfig }, true),
          },
        ];

      case 'scripting':
        return [
          {
            id: 'sc_cube',
            label: 'Script Kubus',
            tooltip: 'Jalankan script cepat: tambah Kubus di 3D Cursor',
            icon: Box,
            onClick: () => props.onRunScriptSnippet('cube'),
          },
          {
            id: 'sc_sph',
            label: 'Script Bola',
            tooltip: 'Jalankan script cepat: tambah Bola metalik',
            icon: Circle,
            onClick: () => props.onRunScriptSnippet('sphere'),
          },
          {
            id: 'sc_lgt',
            label: 'Script Lampu',
            tooltip: 'Jalankan script cepat: tambah Point Light',
            icon: Lightbulb,
            onClick: () => props.onRunScriptSnippet('light'),
          },
          {
            id: 'sc_grid',
            label: 'Array 3×3',
            tooltip: 'Jalankan script prosedural: buat formasi kubus 3×3 otomatis',
            icon: LayoutGrid,
            onClick: () => props.onRunScriptSnippet('grid3x3'),
          },
          { divider: true, key: 'sc1' },
          {
            id: 'sc_ai',
            label: 'Prompt AI',
            tooltip: 'Buat / salin prompt untuk generate script Blender/Kinetix via AI',
            icon: Wand2,
            onClick: props.onOpenAiScriptPrompt,
          },
          {
            id: 'sc_undo',
            label: 'Undo Script',
            tooltip: 'Batalkan perubahan dari script terakhir',
            icon: Undo2,
            onClick: props.onUndoScene,
          },
        ];
    }
  };

  const tools = buildTools();

  if (collapsed) {
    return (
      <div className="absolute left-2 top-11 z-20">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Buka Toolbar Workspace (Blender T-Panel)"
          className="flex items-center gap-1 px-2 py-1.5 rounded-md bg-[#141821]/95 hover:bg-[#1e2432] border border-white/15 text-[11px] text-slate-200 shadow-lg"
        >
          <ChevronRight className="w-3.5 h-3.5 text-amber-300" />
          <span className="font-mono text-[10px]">Tools</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label={`Toolbar ${WORKSPACE_ACCENT_BADGE[activeWorkspace].title}`}
      className={`shrink-0 bg-[#12161f] border-r border-white/10 flex flex-col z-10 select-none transition-all duration-150 ${
        showLabels ? 'w-40' : 'w-11'
      }`}
    >
      {/* Top Toolbar Controls (Expand Labels / Collapse T-Panel) */}
      <div className="h-7 px-1 border-b border-white/10 flex items-center justify-between gap-0.5 shrink-0 bg-[#151a25]">
        {showLabels && (
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 pl-1.5 truncate">
            Tools
          </span>
        )}
        <div className="flex items-center gap-0.5 mx-auto">
          <button
            type="button"
            onClick={() => setShowLabels((s) => !s)}
            title={showLabels ? 'Perkecil jadi Ikon Saja' : 'Lebarkan Toolbar (Tampilkan Nama Tool)'}
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-slate-100"
          >
            <Sliders className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Sembunyikan Toolbar (T-Panel)"
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-slate-100"
          >
            <ChevronLeft className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Vertical Tool Stack */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden py-1.5 px-1 space-y-1">
        {tools.map((item) => {
          if ('divider' in item) {
            return <div key={item.key} className="h-px bg-white/10 my-1.5 mx-0.5" />;
          }
          const Icon = item.icon;
          const activeCls = item.active
            ? item.accent ?? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold shadow-sm'
            : item.danger
            ? 'text-rose-300 border-transparent hover:bg-rose-500/15 hover:border-rose-500/35'
            : 'text-slate-300 border-transparent hover:bg-white/10 hover:text-white';

          return (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              onClick={item.onClick}
              title={item.shortcut ? `${item.tooltip} [${item.shortcut}]` : item.tooltip}
              className={`w-full flex items-center ${
                showLabels ? 'justify-between px-2 py-1.5' : 'justify-center p-1.5'
              } rounded-md border text-[11px] transition-colors disabled:opacity-30 disabled:pointer-events-none ${activeCls}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                {showLabels && <span className="truncate">{item.label}</span>}
              </span>
              {showLabels && item.shortcut && (
                <span className="text-[9px] font-mono opacity-75 ml-1 shrink-0">
                  {item.shortcut}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );
};

export const WorkspaceToolHeader: React.FC<WorkspaceToolbarProps> = (props) => {
  const {
    activeWorkspace,
    selectedNode,
    studioMode,
    editSubMode,
    transformMode,
    transformSpace,
    cameraViewMode,
    hasDirectorCamera,
    placeCursorMode,
    boxSelectMode,
    sculptBrush,
    sculptRadius,
    sculptStrength,
    mirrorX,
    snapGrid,
    extrudeDist,
    insetRatio,
    texturePaintBrush,
    compositingConfig,
    showGrid,
    showMotionPath,
    showSafeZone,
    environmentPreset,
    isZenMode,
  } = props;

  const badge = WORKSPACE_ACCENT_BADGE[activeWorkspace];
  const isMeshSelected = Boolean(
    selectedNode &&
      selectedNode.kind !== 'camera' &&
      selectedNode.kind !== 'light' &&
      selectedNode.kind !== 'group'
  );

  return (
    <div className="h-9 px-2.5 bg-[#131822] border-b border-white/10 flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
      {/* Left: Workspace Badge + Context-Sensitive Active Tool Settings */}
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        <span
          className={`px-2 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${badge.cls}`}
        >
          {badge.title}
        </span>

        {activeWorkspace === 'layout' && (
          <div className="flex items-center gap-1 border-l border-white/10 pl-2">
            {(
              [
                ['translate', Move, 'Geser (G)'],
                ['rotate', RotateCw, 'Putar (R)'],
                ['scale', Scaling, 'Skala (S)'],
              ] as const
            ).map(([m, Icon, tip]) => (
              <button
                key={m}
                type="button"
                title={tip}
                onClick={() => props.onSelectTransformMode(m)}
                className={`p-1 rounded transition-colors ${
                  transformMode === m
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                props.onChangeTransformSpace(transformSpace === 'local' ? 'world' : 'local')
              }
              title={
                transformSpace === 'local'
                  ? 'Orientasi Sumbu: Lokal Objek (L) — klik untuk ubah ke Global'
                  : 'Orientasi Sumbu: Global Dunia (L) — klik untuk ubah ke Objek'
              }
              className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium transition-colors whitespace-nowrap ${
                transformSpace === 'local'
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-semibold'
                  : 'bg-[#1a202e] border-white/10 text-slate-200 hover:bg-white/10'
              }`}
            >
              {transformSpace === 'local' ? (
                <Box className="w-3 h-3" />
              ) : (
                <Globe className="w-3 h-3" />
              )}
              <span>{transformSpace === 'local' ? 'Objek' : 'Global'}</span>
            </button>
            <button
              type="button"
              onClick={props.onToggleSnapGrid}
              title="Snap ke Grid (Geser 0.25m · Putar 15° · Skala 0.1)"
              className={`p-1 rounded border transition-colors ${
                snapGrid
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                  : 'bg-[#1a202e] border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Magnet className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={props.onTogglePlaceCursor}
              title="Tempatkan 3D Cursor (Shift+Klik Kanan)"
              className={`p-1 rounded transition-colors ${
                placeCursorMode ? 'bg-rose-500 text-white' : 'text-rose-300 hover:bg-white/10'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
            {props.onSnapSelectionToCursor && (
              <button
                type="button"
                disabled={!props.hasAnySelection}
                onClick={() => props.onSnapSelectionToCursor?.('origin')}
                title="Pindahkan objek terpilih ke titik 3D Cursor (Shift+G)"
                className="flex items-center gap-1 px-2 py-0.5 rounded border border-white/10 bg-[#1a202e] hover:bg-amber-500/20 hover:border-amber-400/50 text-[10px] font-medium text-amber-200 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap"
              >
                <LocateFixed className="w-3 h-3 shrink-0" />
                <span>Objek → Kursor</span>
              </button>
            )}
            <button
              type="button"
              onClick={props.onToggleBoxSelectMode}
              title="Seleksi Kotak / Drag Multi-Select (B) — atau Shift+Drag kapan saja"
              className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium transition-colors whitespace-nowrap ${
                boxSelectMode
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                  : 'bg-[#1a202e] border-white/10 text-slate-200 hover:bg-white/10'
              }`}
            >
              <BoxSelect className="w-3 h-3" />
              <span>Kotak (B)</span>
            </button>
          </div>
        )}

        {activeWorkspace === 'modeling' && (
          <div className="flex items-center gap-1.5 border-l border-white/10 pl-2 text-[11px]">
            <div className="flex items-center gap-0.5 bg-[#0d1017] p-0.5 rounded border border-white/10">
              {(['vertex', 'edge', 'face'] as const).map((sub, i) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => {
                    props.onChangeStudioMode('model_edit');
                    props.onChangeEditSubMode(sub);
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium capitalize ${
                    studioMode === 'model_edit' && editSubMode === sub
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {i + 1}·{sub}
                </button>
              ))}
            </div>
            <label className="hidden xl:flex items-center gap-1 text-[10px] text-slate-300">
              <span>Extrude</span>
              <input
                type="number"
                step={0.05}
                min={-2}
                max={3}
                value={extrudeDist}
                onChange={(e) => props.onChangeExtrudeDist(Number(e.target.value) || 0.25)}
                className="w-12 px-1 py-0.5 rounded bg-[#0d1017] border border-white/10 font-mono text-[10px] text-sky-200"
              />
            </label>
            <label className="hidden xl:flex items-center gap-1 text-[10px] text-slate-300">
              <span>Inset</span>
              <input
                type="number"
                step={0.05}
                min={0.05}
                max={0.9}
                value={insetRatio}
                onChange={(e) => props.onChangeInsetRatio(Number(e.target.value) || 0.25)}
                className="w-12 px-1 py-0.5 rounded bg-[#0d1017] border border-white/10 font-mono text-[10px] text-sky-200"
              />
            </label>
            <button
              type="button"
              onClick={props.onToggleBoxSelectMode}
              title="Seleksi Kotak / Drag Multi-Select vertex/edge/face (B) — atau Shift+Drag"
              className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium transition-colors whitespace-nowrap ${
                boxSelectMode
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                  : 'bg-[#1a202e] border-white/10 text-slate-200 hover:bg-white/10'
              }`}
            >
              <BoxSelect className="w-3 h-3" />
              <span>Kotak (B)</span>
            </button>
            <button
              type="button"
              onClick={props.onSelectAllSubElements}
              disabled={!isMeshSelected}
              className="px-2 py-0.5 rounded bg-[#1a202e] hover:bg-white/10 border border-white/10 text-[10px] text-slate-200 disabled:opacity-35"
            >
              Pilih Semua
            </button>
            <button
              type="button"
              onClick={props.onToggleMirrorX}
              className={`px-2 py-0.5 rounded border text-[10px] ${
                mirrorX
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-[#1a202e] border-white/10 text-slate-300'
              }`}
            >
              Mirror X
            </button>
            <button
              type="button"
              onClick={() =>
                props.onChangeTransformSpace(
                  transformSpace === 'world'
                    ? 'local'
                    : transformSpace === 'local'
                      ? 'normal'
                      : 'world'
                )
              }
              title={
                transformSpace === 'normal'
                  ? 'Orientasi Sumbu: Normal Permukaan (L)'
                  : transformSpace === 'local'
                    ? 'Orientasi Sumbu: Lokal Objek (L)'
                    : 'Orientasi Sumbu: Global Dunia (L)'
              }
              className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium transition-colors whitespace-nowrap ${
                transformSpace === 'normal'
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-semibold'
                  : transformSpace === 'local'
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-semibold'
                    : 'bg-[#1a202e] border-white/10 text-slate-200 hover:bg-white/10'
              }`}
            >
              {transformSpace === 'normal' ? (
                <Crosshair className="w-3 h-3" />
              ) : transformSpace === 'local' ? (
                <Box className="w-3 h-3" />
              ) : (
                <Globe className="w-3 h-3" />
              )}
              <span>
                {transformSpace === 'normal'
                  ? 'Normal'
                  : transformSpace === 'local'
                    ? 'Objek'
                    : 'Global'}
              </span>
            </button>
            <button
              type="button"
              onClick={props.onToggleSnapGrid}
              title="Snap ke Grid"
              className={`p-1 rounded border ${
                snapGrid
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                  : 'bg-[#1a202e] border-white/10 text-slate-300'
              }`}
            >
              <Magnet className="w-3 h-3" />
            </button>
          </div>
        )}

        {activeWorkspace === 'sculpting' && (
          <div className="flex items-center gap-2 border-l border-white/10 pl-2 text-[10px] text-slate-300">
            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-200 font-semibold capitalize">
              Kuas: {sculptBrush}
            </span>
            <label className="flex items-center gap-1.5">
              <span>Radius</span>
              <input
                type="range"
                min={0.1}
                max={1.6}
                step={0.05}
                value={sculptRadius}
                onChange={(e) => props.onChangeSculptRadius(Number(e.target.value))}
                className="w-20 accent-rose-400"
              />
              <span className="font-mono text-rose-200 w-7">{sculptRadius.toFixed(2)}</span>
            </label>
            <label className="flex items-center gap-1.5">
              <span>Strength</span>
              <input
                type="range"
                min={0.01}
                max={0.25}
                step={0.01}
                value={sculptStrength}
                onChange={(e) => props.onChangeSculptStrength(Number(e.target.value))}
                className="w-20 accent-rose-400"
              />
              <span className="font-mono text-rose-200 w-7">{sculptStrength.toFixed(2)}</span>
            </label>
            {props.onToggleSculptDyntopo && (
              <button
                type="button"
                onClick={props.onToggleSculptDyntopo}
                title="Dynamic Topology — tambah detail poligon otomatis di area kuas"
                className={`px-2 py-0.5 rounded border ${
                  props.sculptDyntopo
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200 font-semibold'
                    : 'bg-[#1a202e] border-white/10 text-slate-300'
                }`}
              >
                Dyntopo
              </button>
            )}
            <button
              type="button"
              onClick={props.onToggleMirrorX}
              className={`px-2 py-0.5 rounded border ${
                mirrorX
                  ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                  : 'bg-[#1a202e] border-white/10 text-slate-300'
              }`}
            >
              Simetri X
            </button>
          </div>
        )}

        {activeWorkspace === 'texture_paint' && (
          <div className="flex items-center gap-2 border-l border-white/10 pl-2 text-[10px] text-slate-300">
            <input
              type="color"
              value={texturePaintBrush.color}
              onChange={(e) => props.onChangePaintBrush({ color: e.target.value })}
              title="Warna Kuas"
              className="w-6 h-5 rounded cursor-pointer bg-transparent border border-white/15"
            />
            <label className="flex items-center gap-1">
              <span>Ukuran</span>
              <input
                type="range"
                min={2}
                max={64}
                step={1}
                value={texturePaintBrush.radius}
                onChange={(e) => props.onChangePaintBrush({ radius: Number(e.target.value) })}
                className="w-20 accent-pink-400"
              />
              <span className="font-mono text-pink-200">{texturePaintBrush.radius}px</span>
            </label>
            <label className="flex items-center gap-1">
              <span>Opasitas</span>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={texturePaintBrush.opacity}
                onChange={(e) => props.onChangePaintBrush({ opacity: Number(e.target.value) })}
                className="w-16 accent-pink-400"
              />
            </label>
          </div>
        )}

        {activeWorkspace === 'shading' && isMeshSelected && selectedNode && (
          <div className="flex items-center gap-2 border-l border-white/10 pl-2 text-[10px] text-slate-300">
            <input
              type="color"
              value={selectedNode.material.color}
              onChange={(e) => props.onUpdateSelectedMaterial({ color: e.target.value })}
              title="Warna Dasar Material"
              className="w-6 h-5 rounded cursor-pointer bg-transparent border border-white/15"
            />
            <label className="flex items-center gap-1">
              <span>Metal</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={selectedNode.material.metalness}
                onChange={(e) =>
                  props.onUpdateSelectedMaterial({ metalness: Number(e.target.value) })
                }
                className="w-16 accent-emerald-400"
              />
            </label>
            <label className="flex items-center gap-1">
              <span>Rough</span>
              <input
                type="range"
                min={0.02}
                max={1}
                step={0.02}
                value={selectedNode.material.roughness}
                onChange={(e) =>
                  props.onUpdateSelectedMaterial({ roughness: Number(e.target.value) })
                }
                className="w-16 accent-emerald-400"
              />
            </label>
          </div>
        )}

        {activeWorkspace === 'compositing' && (
          <div className="flex items-center gap-2 border-l border-white/10 pl-2 text-[10px] text-slate-300">
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={compositingConfig.enabled}
                onChange={(e) => props.onChangeCompositing({ enabled: e.target.checked })}
                className="accent-fuchsia-400"
              />
              <span className={compositingConfig.enabled ? 'text-fuchsia-200 font-semibold' : ''}>
                Use Nodes
              </span>
            </label>
            <label className="flex items-center gap-1">
              <span>Bloom</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={compositingConfig.bloom}
                onChange={(e) =>
                  props.onChangeCompositing({ enabled: true, bloom: Number(e.target.value) })
                }
                className="w-16 accent-fuchsia-400"
              />
            </label>
            <label className="flex items-center gap-1">
              <span>Exposure</span>
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.02}
                value={compositingConfig.exposure}
                onChange={(e) =>
                  props.onChangeCompositing({ enabled: true, exposure: Number(e.target.value) })
                }
                className="w-16 accent-fuchsia-400"
              />
            </label>
          </div>
        )}

        {activeWorkspace === 'animation' && (
          <div className="flex items-center gap-1 border-l border-white/10 pl-2">
            <button
              type="button"
              onClick={props.onTogglePlay}
              className="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/50 text-[10px] text-indigo-200 font-semibold"
            >
              {props.isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={props.onInsertKeyframe}
              disabled={!selectedNode}
              className="px-2 py-0.5 rounded bg-[#1a202e] border border-white/10 text-[10px] text-amber-200 disabled:opacity-35"
            >
              + Keyframe (I)
            </button>
            <button
              type="button"
              onClick={props.onToggleAutoKey}
              className={`px-2 py-0.5 rounded border text-[10px] ${
                props.autoKey
                  ? 'bg-rose-500/25 border-rose-400 text-rose-200 font-semibold'
                  : 'bg-[#1a202e] border-white/10 text-slate-300'
              }`}
            >
              Auto-Key
            </button>
            <button
              type="button"
              onClick={props.onToggleBoxSelectMode}
              title="Seleksi Kotak / Drag Multi-Select (B) — atau Shift+Drag"
              className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium transition-colors whitespace-nowrap ${
                boxSelectMode
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                  : 'bg-[#1a202e] border-white/10 text-slate-200 hover:bg-white/10'
              }`}
            >
              <BoxSelect className="w-3 h-3" />
              <span>Kotak (B)</span>
            </button>
          </div>
        )}

        {activeWorkspace === 'uv_editing' && (
          <div className="flex items-center gap-1 border-l border-white/10 pl-2">
            <button
              type="button"
              disabled={!isMeshSelected}
              onClick={() => props.onUvProjection('box')}
              className="px-2 py-0.5 rounded bg-[#1a202e] hover:bg-amber-500/20 border border-white/10 text-[10px] text-amber-200 disabled:opacity-35"
            >
              Box UV
            </button>
            <button
              type="button"
              disabled={!isMeshSelected}
              onClick={props.onUvPack}
              className="px-2 py-0.5 rounded bg-[#1a202e] hover:bg-amber-500/20 border border-white/10 text-[10px] text-slate-200 disabled:opacity-35"
            >
              Pack Islands
            </button>
            <button
              type="button"
              disabled={!isMeshSelected}
              onClick={props.onUvToggleChecker}
              className={`px-2 py-0.5 rounded border text-[10px] disabled:opacity-35 ${
                selectedNode?.material.texturePreset === 'checker'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                  : 'bg-[#1a202e] border-white/10 text-slate-200'
              }`}
            >
              Checker
            </button>
          </div>
        )}
      </div>

      {/* Right: Camera Mode, Quick Angle Presets, Atmosphere, Guides & Zen */}
      <div className="flex items-center gap-1 shrink-0">
        <div className="flex items-center gap-0.5 pr-1.5 border-r border-white/10">
          <button
            type="button"
            onClick={() => props.onChangeCameraViewMode('orbit')}
            className={`px-2 py-0.5 rounded text-[10px] font-medium whitespace-nowrap ${
              cameraViewMode === 'orbit'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            Orbit
          </button>
          <button
            type="button"
            disabled={!hasDirectorCamera}
            onClick={() => props.onChangeCameraViewMode('director')}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium whitespace-nowrap disabled:opacity-35 ${
              cameraViewMode === 'director'
                ? 'bg-sky-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Camera className="w-3 h-3" />
            Sinema
          </button>
        </div>

        <div className="hidden lg:flex items-center gap-0.5 pr-1.5 border-r border-white/10">
          {(
            [
              ['perspective', '3D'],
              ['front', 'Depan'],
              ['top', 'Atas'],
              ['side', 'Samping'],
            ] as const
          ).map(([preset, lbl]) => (
            <button
              key={preset}
              type="button"
              onClick={() => props.onSetCameraPreset(preset)}
              className="px-1.5 py-0.5 rounded text-[10px] text-slate-300 hover:bg-white/10 hover:text-white whitespace-nowrap"
            >
              {lbl}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={props.onCycleEnvironment}
          title="Ganti Preset Atmosfer & Langit"
          className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap"
        >
          {environmentPreset === 'daylight_world' || environmentPreset === 'studio_light' ? (
            <Sun className="w-3 h-3 text-amber-300" />
          ) : environmentPreset === 'sunset_world' ? (
            <Sunrise className="w-3 h-3 text-orange-400" />
          ) : (
            <Moon className="w-3 h-3 text-sky-300" />
          )}
          <span className="hidden xl:inline">
            {environmentPreset === 'daylight_world'
              ? 'Siang'
              : environmentPreset === 'sunset_world'
              ? 'Senja'
              : environmentPreset === 'night_world'
              ? 'Malam'
              : environmentPreset === 'studio_light'
              ? 'Terang'
              : 'Studio'}
          </span>
        </button>

        <button
          type="button"
          onClick={props.onToggleGrid}
          title="Grid Lantai"
          className={`p-1 rounded ${
            showGrid ? 'text-amber-300 bg-white/10' : 'text-slate-400 hover:bg-white/10'
          }`}
        >
          <Grid3X3 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={props.onToggleMotionPath}
          title="Jalur Gerak Keyframe"
          className={`p-1 rounded ${
            showMotionPath ? 'text-amber-300 bg-white/10' : 'text-slate-400 hover:bg-white/10'
          }`}
        >
          <Spline className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={props.onToggleSafeZone}
          title="Safe-Zone Reels / Shorts (9:16)"
          className={`p-1 rounded ${
            showSafeZone ? 'text-emerald-300 bg-white/10' : 'text-slate-400 hover:bg-white/10'
          }`}
        >
          <Scan className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={props.onToggleZenMode}
          title="Mode Fokus / Zen (H)"
          className="p-1 rounded text-slate-300 hover:bg-white/10"
        >
          {isZenMode ? (
            <Minimize2 className="w-3.5 h-3.5 text-amber-300" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
    </div>
  );
};
