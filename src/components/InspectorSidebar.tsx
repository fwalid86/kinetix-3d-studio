import React, { useEffect, useState } from 'react';
import {
  Sliders,
  Box,
  ChevronRight,
  ChevronLeft,
  Download,
  Sparkles,
  Grid,
  Move,
  Paintbrush,
  PenTool,
  Undo2,
  Redo2,
  Combine,
  Sun,
  Plus,
  RotateCcw,
  Link2,
  Crosshair,
  Eye,
  Grid3X3,
  Trash2,
  Film,
  User,
  Scissors,
  LocateFixed,
  ArrowDownToLine,
} from 'lucide-react';
import { CursorSnapAlignMode } from '../engine/spatialPlacement';
import {
  CharacterActionId,
  EditSubMode,
  EnvironmentPreset,
  MeshOperationId,
  ParticlePresetId,
  PolyDrawOutputMode,
  ProceduralTextureId,
  SceneEffectsConfig,
  SceneLightingConfig,
  SceneNodeMeta,
  SculptBrushMode,
  StudioMaterialConfig,
  StudioMode,
  TransformSpace,
  Vec3Tuple,
  sanitizeLightingConfig,
} from '../types/studio';
import {
  DEFAULT_CALLOUT_CONFIG,
  DEFAULT_COUNTER_CONFIG,
  DEFAULT_FLOW_ARROW_CONFIG,
  DEFAULT_PIE_CHART_CONFIG,
  clonePieChartConfig,
} from '../engine/explainerWidgets';
import { SketchPad2D } from './SketchPad2D';
import {
  ManualStarterKind,
  Point2D,
  SketchBuildOptions,
} from '../engine/modelerGeometry';

interface InspectorSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  nodes: SceneNodeMeta[];
  selectedNode: SceneNodeMeta | null;
  studioMode: StudioMode;
  editSubMode: EditSubMode;
  transformSpace?: TransformSpace;
  onChangeTransformSpace?: (space: TransformSpace) => void;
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
  extrudeDist: number;
  insetRatio: number;
  polyDrawPoints: Vec3Tuple[];
  polyDrawElevation: number;
  polyDrawOutput: PolyDrawOutputMode;
  polyDrawParam: number;
  onChangeStudioMode: (mode: StudioMode) => void;
  onChangeEditSubMode: (sub: EditSubMode) => void;
  onChangeSculptBrush: (brush: SculptBrushMode) => void;
  onChangeSculptRadius: (val: number) => void;
  onChangeSculptStrength: (val: number) => void;
  onToggleSculptDyntopo?: () => void;
  onChangeProportionalRadius: (val: number) => void;
  onToggleSelectQuad: () => void;
  onToggleMirrorX: () => void;
  onToggleSnapGrid: () => void;
  onChangeExtrudeDist: (val: number) => void;
  onChangeInsetRatio: (val: number) => void;
  onChangePolyElevation: (val: number) => void;
  onChangePolyOutput: (m: PolyDrawOutputMode) => void;
  onChangePolyParam: (val: number) => void;
  onUndoPolyPoint: () => void;
  onClearPolyPoints: () => void;
  onCommitPolyDraw: () => void;
  onSelectAllSubElements: () => void;
  onClearSubSelection: () => void;
  onUndoGeo: () => void;
  onRedoGeo: () => void;
  onQuickCreateManualMesh: (starter: ManualStarterKind) => void;
  onJoinNodeWith: (otherNodeId: string) => void;
  onFlattenModelMeshes?: (nodeId: string) => void;
  onAutoRigHumanoid?: (nodeId: string, enable?: boolean) => void;
  onSplitModelParts?: (nodeId: string) => void;
  environmentPreset: EnvironmentPreset;
  lightingConfig: SceneLightingConfig;
  effectsConfig?: SceneEffectsConfig;
  onSelectEnvironmentPreset: (preset: EnvironmentPreset) => void;
  onUpdateLightingConfig: (patch: Partial<SceneLightingConfig>) => void;
  onUpdateEffectsConfig?: (patch: Partial<SceneEffectsConfig>) => void;
  onAddLight: (lightKey: 'point_light' | 'spot_light' | 'directional_light' | 'area_light') => void;
  onSelectNode: (id: string) => void;
  onUpdateNodeMeta: (id: string, patch: Partial<SceneNodeMeta>) => void;
  onUpdateMaterial: (id: string, patch: Partial<StudioMaterialConfig>) => void;
  onGenerateSketchModel: (pts: Point2D[], opts: SketchBuildOptions, name: string) => void;
  onMeshOp: (op: MeshOperationId) => void;
  onExportSelected: (fmt: 'glb' | 'obj' | 'stl') => void;
  cursor3D: Vec3Tuple;
  onSetNodeParent: (childId: string, parentId: string | null) => void;
  onShiftPivot: (nodeId: string, mode: 'cursor3d' | 'top' | 'center' | 'bottom') => void;
  onSnapSelectionToCursor?: (alignMode?: CursorSnapAlignMode) => void;
  pickLookAtSurfaceMode?: boolean;
  onTogglePickLookAtSurface?: () => void;
  onSnapLookAtToCursor3D?: (nodeId: string) => void;
  onClearLookAtSurfacePoint?: (nodeId: string) => void;
  onUngroupNode?: (groupId: string) => void;
  onOpenUvEditor?: () => void;
  uvEditorOpen?: boolean;
  tabSignal?: { tab: 'properties' | 'lighting' | 'blender'; seq: number };
}

const TEXTURE_PRESETS: Array<{ id: ProceduralTextureId; label: string }> = [
  { id: 'none', label: 'Polos (PBR Solid)' },
  { id: 'brushed_metal', label: 'Brushed Metal' },
  { id: 'carbon_fiber', label: 'Carbon Fiber' },
  { id: 'wood_grain', label: 'Serat Kayu' },
  { id: 'marble', label: 'Marmer Alami' },
  { id: 'grid_tech', label: 'Grid Teknis' },
  { id: 'checker', label: 'Checkerboard UV' },
  { id: 'voronoi_cells', label: 'Sel Voronoi Organik' },
  { id: 'brick_masonry', label: 'Dinding Bata (Brick)' },
  { id: 'hex_scales', label: 'Sisik Heksagonal' },
  { id: 'terrazzo', label: 'Terrazzo Mozaik' },
  { id: 'circuit_board', label: 'Papan Sirkuit PCB' },
  { id: 'concrete_plaster', label: 'Beton & Plester' },
  { id: 'fabric_weave', label: 'Tenun Kain (Fabric)' },
  { id: 'water_ripples', label: 'Riak Air (Caustics)' },
  { id: 'lava_plasma', label: 'Magma / Lava Plasma' },
  { id: 'bark_organic', label: 'Kulit Pohon Organik' },
];

const MANUAL_STARTERS: Array<{ kind: ManualStarterKind; label: string }> = [
  { kind: 'cube', label: 'Kubus' },
  { kind: 'cylinder', label: 'Silinder' },
  { kind: 'sphere', label: 'Bola' },
  { kind: 'cone', label: 'Kerucut' },
  { kind: 'torus', label: 'Torus' },
  { kind: 'plane', label: 'Plane' },
];

interface NumericAxisInputProps {
  value: number;
  step: number;
  min?: number;
  onCommit: (val: number) => void;
  className?: string;
}

const NumericAxisInput: React.FC<NumericAxisInputProps> = ({
  value,
  step,
  min,
  onCommit,
  className,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  return (
    <input
      type="number"
      step={step}
      min={min}
      value={focused ? draft : String(value)}
      onFocus={(e) => {
        setFocused(true);
        setDraft(String(value));
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const rawText = e.target.value;
        setDraft(rawText);
        if (rawText === '' || rawText === '-' || rawText.endsWith('.')) return;
        const parsed = Number(rawText);
        if (Number.isFinite(parsed)) {
          const safe = min !== undefined ? Math.max(min, parsed) : parsed;
          onCommit(safe);
        }
      }}
      onBlur={() => {
        setFocused(false);
        const parsed = Number(draft);
        if (draft.trim() !== '' && Number.isFinite(parsed)) {
          const safe = min !== undefined ? Math.max(min, parsed) : parsed;
          onCommit(safe);
          setDraft(String(safe));
        } else {
          setDraft(String(value));
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(String(value));
          setFocused(false);
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
};

export const InspectorSidebar: React.FC<InspectorSidebarProps> = ({
  collapsed,
  onToggleCollapse,
  nodes,
  selectedNode,
  studioMode,
  editSubMode,
  transformSpace = 'world',
  onChangeTransformSpace,
  sculptBrush,
  sculptRadius,
  sculptStrength,
  sculptDyntopo = true,
  proportionalRadius,
  selectedFaceIndices,
  selectedVertexIds,
  selectQuad,
  mirrorX,
  snapGrid,
  extrudeDist,
  insetRatio,
  polyDrawPoints,
  polyDrawElevation,
  polyDrawOutput,
  polyDrawParam,
  onChangeStudioMode,
  onChangeEditSubMode,
  onChangeSculptBrush,
  onChangeSculptRadius,
  onChangeSculptStrength,
  onToggleSculptDyntopo,
  onChangeProportionalRadius,
  onToggleSelectQuad,
  onToggleMirrorX,
  onToggleSnapGrid,
  onChangeExtrudeDist,
  onChangeInsetRatio,
  onChangePolyElevation,
  onChangePolyOutput,
  onChangePolyParam,
  onUndoPolyPoint,
  onClearPolyPoints,
  onCommitPolyDraw,
  onSelectAllSubElements,
  onClearSubSelection,
  onUndoGeo,
  onRedoGeo,
  onQuickCreateManualMesh,
  onJoinNodeWith,
  onFlattenModelMeshes,
  onAutoRigHumanoid,
  onSplitModelParts,
  environmentPreset,
  lightingConfig,
  effectsConfig,
  onSelectEnvironmentPreset,
  onUpdateLightingConfig,
  onUpdateEffectsConfig,
  onAddLight,
  onSelectNode,
  onUpdateNodeMeta,
  onUpdateMaterial,
  onGenerateSketchModel,
  onMeshOp,
  onExportSelected,
  cursor3D,
  onSetNodeParent,
  onShiftPivot,
  onSnapSelectionToCursor,
  pickLookAtSurfaceMode = false,
  onTogglePickLookAtSurface,
  onSnapLookAtToCursor3D,
  onClearLookAtSurfacePoint,
  onUngroupNode,
  onOpenUvEditor,
  uvEditorOpen,
  tabSignal,
}) => {
  const [tab, setTab] = useState<'properties' | 'lighting' | 'blender'>('lighting');
  const [joinTargetId, setJoinTargetId] = useState<string>('');
  useEffect(() => {
    if (tabSignal && tabSignal.seq > 0) {
      setTab(tabSignal.tab);
    }
  }, [tabSignal]);
  const safeLighting = sanitizeLightingConfig(lightingConfig, environmentPreset);

  if (collapsed) {
    return (
      <aside className="w-10 shrink-0 bg-[#12161f] border-l border-white/10 flex flex-col items-center py-3 gap-3 z-10">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Buka Panel Kanan"
          className="p-1.5 rounded hover:bg-white/10 text-slate-300"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('properties');
            onToggleCollapse();
          }}
          title="Properti & Material"
          className="p-1.5 rounded hover:bg-white/10 text-slate-400 hover:text-amber-300"
        >
          <Sliders className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('lighting');
            onToggleCollapse();
          }}
          title="Pencahayaan & Atmosfer"
          className="p-1.5 rounded hover:bg-white/10 text-slate-400 hover:text-amber-300"
        >
          <Sun className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('blender');
            onToggleCollapse();
          }}
          title="Modeler 3D Manual"
          className="p-1.5 rounded hover:bg-white/10 text-slate-400 hover:text-amber-300"
        >
          <Box className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  const updateVec3 = (field: 'position' | 'rotation' | 'scale', axisIdx: 0 | 1 | 2, val: number) => {
    if (!selectedNode || !Number.isFinite(val)) return;
    const copy: Vec3Tuple = [...selectedNode[field]] as Vec3Tuple;
    if (field === 'rotation') {
      copy[axisIdx] = Number(((val * Math.PI) / 180).toFixed(4));
    } else if (field === 'scale') {
      copy[axisIdx] = Math.abs(val) < 0.02 ? (val < 0 ? -0.02 : 0.02) : Number(val.toFixed(3));
    } else {
      copy[axisIdx] = Number(val.toFixed(3));
    }
    onUpdateNodeMeta(selectedNode.id, { [field]: copy });
  };

  const joinCandidates = nodes.filter(
    (n) => n.id !== selectedNode?.id && n.kind !== 'light' && n.kind !== 'camera'
  );

  return (
    <aside className="w-80 shrink-0 bg-[#12161f] border-l border-white/10 flex flex-col h-full z-10 overflow-hidden">
      {/* Header Tabs */}
      <div className="flex items-center justify-between px-2 pt-2 pb-1.5 border-b border-white/10 gap-1">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Tutup Panel Kanan"
          className="p-1 rounded hover:bg-white/10 text-slate-400 shrink-0"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1 flex-1">
          <button
            type="button"
            onClick={() => setTab('properties')}
            className={`flex-1 flex items-center justify-center gap-1 px-1.5 py-1.5 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
              tab === 'properties' ? 'bg-[#1e2433] text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders className="w-3 h-3" />
            Properti
          </button>
          <button
            type="button"
            onClick={() => setTab('lighting')}
            className={`flex-1 flex items-center justify-center gap-1 px-1.5 py-1.5 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
              tab === 'lighting' ? 'bg-[#1e2433] text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sun className="w-3 h-3" />
            Cahaya
          </button>
          <button
            type="button"
            onClick={() => setTab('blender')}
            className={`flex-1 flex items-center justify-center gap-1 px-1.5 py-1.5 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
              tab === 'blender' ? 'bg-[#1e2433] text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Box className="w-3 h-3" />
            Modeler
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs">
        {tab === 'properties' && (
          <>
            {!selectedNode ? (
              <div className="p-5 rounded-lg bg-[#171c28] border border-white/5 text-center space-y-2">
                <p className="text-slate-300 font-medium">Tidak ada objek dipilih</p>
                <p className="text-[11px] text-slate-400">
                  Klik objek di viewport atau daftar Scene untuk mengatur transformasi dan material PBR.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label className="text-[11px] text-slate-400">Nama Objek</label>
                  <input
                    type="text"
                    value={selectedNode.name}
                    onChange={(e) => onUpdateNodeMeta(selectedNode.id, { name: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-[#0d1017] border border-white/10 text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-200">Transformasi (XYZ)</span>
                    {onChangeTransformSpace && (
                      <div className="flex items-center rounded bg-[#0d1017] border border-white/10 p-0.5 text-[10px]">
                        <button
                          type="button"
                          onClick={() => onChangeTransformSpace('world')}
                          className={`px-1.5 py-0.5 rounded transition-colors ${
                            transformSpace === 'world'
                              ? 'bg-amber-500 text-slate-950 font-semibold'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Global
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeTransformSpace('local')}
                          className={`px-1.5 py-0.5 rounded transition-colors ${
                            transformSpace === 'local'
                              ? 'bg-cyan-500 text-slate-950 font-semibold'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Objek
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeTransformSpace('normal')}
                          title="Orientasi sumbu mengikuti normal permukaan face/vertex terpilih"
                          className={`px-1.5 py-0.5 rounded transition-colors ${
                            transformSpace === 'normal'
                              ? 'bg-emerald-500 text-slate-950 font-semibold'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Normal
                        </button>
                      </div>
                    )}
                  </div>

                  {(
                    [
                      ['Posisi', 'position', 0.1, false],
                      ['Rotasi (°)', 'rotation', 5, true],
                      ['Skala', 'scale', 0.1, false],
                    ] as const
                  ).map(([label, field, step, isDeg]) => (
                    <div key={field} className="space-y-1">
                      <span className="text-[11px] text-slate-400">{label}</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['X', 'Y', 'Z'] as const).map((axis, idx) => {
                          const raw = selectedNode[field][idx as 0 | 1 | 2];
                          const val = isDeg
                            ? Number(((raw * 180) / Math.PI).toFixed(1))
                            : Number(raw.toFixed(2));
                          return (
                            <div key={axis} className="relative">
                              <span
                                className={`absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] font-bold pointer-events-none ${
                                  idx === 0 ? 'text-rose-400' : idx === 1 ? 'text-emerald-400' : 'text-sky-400'
                                }`}
                              >
                                {axis}
                              </span>
                              <NumericAxisInput
                                step={step}
                                value={val}
                                onCommit={(nextVal) => updateVec3(field, idx as 0 | 1 | 2, nextVal)}
                                className="w-full pl-5 pr-1 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-[11px] text-slate-100 focus:outline-none focus:border-amber-500"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {onSnapSelectionToCursor && (
                    <div className="pt-2 border-t border-white/10 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>Pindahkan ke Titik Kursor</span>
                        <span className="font-mono tabular-nums text-rose-300">
                          ({cursor3D[0]}, {cursor3D[1]}, {cursor3D[2]})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSnapSelectionToCursor('origin')}
                          title="Pindahkan objek terpilih ke koordinat 3D Cursor saat ini (Shift+G)"
                          className="flex-1 py-1.5 px-2 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <LocateFixed className="w-3.5 h-3.5 shrink-0" />
                          <span>Pindah ke Kursor</span>
                        </button>
                        {selectedNode.kind !== 'light' && selectedNode.kind !== 'camera' && (
                          <button
                            type="button"
                            onClick={() => onSnapSelectionToCursor('bottom')}
                            title="Letakkan alas (bagian bawah) objek tepat di atas 3D Cursor"
                            className="py-1.5 px-2.5 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                          >
                            <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                            <span>Alas</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {(selectedNode.assetKey === 'realistic_human' || selectedNode.autoRigHumanoid) && (
                  <div className="p-3 rounded-lg bg-[#171c28] border border-emerald-500/30 space-y-2.5">
                    <div className="font-semibold text-emerald-300 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5" />
                        {selectedNode.autoRigHumanoid ? 'Auto-Rig Manusia (Aktif)' : 'Animasi Karakter (Rig)'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono text-emerald-400/80 uppercase">
                          {selectedNode.characterAction ?? 'none'}
                        </span>
                        {selectedNode.autoRigHumanoid && onAutoRigHumanoid && (
                          <button
                            type="button"
                            onClick={() => onAutoRigHumanoid(selectedNode.id, false)}
                            title="Kembalikan ke mesh statis asli"
                            className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-[9.5px] text-slate-300 hover:text-rose-200 transition-colors"
                          >
                            Lepas Rig
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'none', label: 'Diam' },
                          { id: 'idle', label: 'Idle' },
                          { id: 'walk', label: 'Berjalan' },
                          { id: 'run', label: 'Berlari' },
                          { id: 'wave', label: 'Melambai' },
                          { id: 'talk', label: 'Berbicara' },
                          { id: 'point', label: 'Menunjuk' },
                          { id: 'celebrate', label: 'Selebrasi' },
                          { id: 'think', label: 'Berpikir' },
                          { id: 'work', label: 'Bekerja' },
                        ] as Array<{ id: CharacterActionId; label: string }>
                      ).map((act) => {
                        const active = (selectedNode.characterAction ?? 'none') === act.id;
                        return (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => onUpdateNodeMeta(selectedNode.id, { characterAction: act.id })}
                            className={`px-2 py-1.5 rounded text-[11px] font-medium border transition-colors ${
                              active
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                : 'bg-[#0d1017] border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {act.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-400 text-[11px]">
                        <span>Kecepatan Gerak</span>
                        <span className="font-mono text-emerald-300">
                          {(selectedNode.characterSpeed ?? 1).toFixed(1)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.3"
                        max="2.5"
                        step="0.1"
                        value={selectedNode.characterSpeed ?? 1}
                        onChange={(e) =>
                          onUpdateNodeMeta(selectedNode.id, { characterSpeed: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </div>
                    <label className="flex items-center justify-between pt-1.5 border-t border-white/10 text-[11px] text-slate-200 cursor-pointer">
                      <span>Lip-Sync / Head-Bob (Voiceover)</span>
                      <input
                        type="checkbox"
                        checked={Boolean(selectedNode.lipSyncEnabled)}
                        onChange={(e) =>
                          onUpdateNodeMeta(selectedNode.id, { lipSyncEnabled: e.target.checked })
                        }
                        className="accent-emerald-400"
                      />
                    </label>
                  </div>
                )}

                {selectedNode.animationClips && selectedNode.animationClips.length > 0 && (
                  <div className="p-3 rounded-lg bg-[#171c28] border border-sky-500/30 space-y-2.5">
                    <div className="font-semibold text-sky-300 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <Film className="w-3.5 h-3.5" />
                        Animasi Bawaan (GLB / FBX)
                      </span>
                      <span className="text-[10px] font-mono text-sky-400/80">
                        {selectedNode.animationClips.length} klip
                      </span>
                    </div>
                    {selectedNode.animationClips.length <= 6 ? (
                      <div className="grid grid-cols-2 gap-1.5">
                        {selectedNode.animationClips.map((clipName) => {
                          const currentClip = selectedNode.activeClip ?? selectedNode.animationClips?.[0];
                          const active = currentClip === clipName;
                          return (
                            <button
                              key={clipName}
                              type="button"
                              onClick={() => onUpdateNodeMeta(selectedNode.id, { activeClip: clipName })}
                              title={clipName}
                              className={`px-2 py-1.5 rounded text-[11px] font-medium border truncate transition-colors ${
                                active
                                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                                  : 'bg-[#0d1017] border-white/10 text-slate-300 hover:border-white/25'
                              }`}
                            >
                              {clipName}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <select
                        value={selectedNode.activeClip ?? selectedNode.animationClips[0]}
                        onChange={(e) => onUpdateNodeMeta(selectedNode.id, { activeClip: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-100 focus:outline-none focus:border-sky-500"
                      >
                        {selectedNode.animationClips.map((clipName) => (
                          <option key={clipName} value={clipName}>
                            {clipName}
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-400 text-[11px]">
                        <span>Kecepatan Klip</span>
                        <span className="font-mono text-sky-300">
                          {(selectedNode.animationSpeed ?? 1).toFixed(1)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.2"
                        max="3.0"
                        step="0.1"
                        value={selectedNode.animationSpeed ?? 1}
                        onChange={(e) =>
                          onUpdateNodeMeta(selectedNode.id, { animationSpeed: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </div>
                  </div>
                )}

                {selectedNode.assetKey !== 'realistic_human' &&
                  (selectedNode.kind === 'imported' ||
                    selectedNode.kind === 'custom_mesh' ||
                    selectedNode.kind === 'realistic') &&
                  (onAutoRigHumanoid || onSplitModelParts) && (
                    <div className="p-3 rounded-lg bg-[#171c28] border border-amber-500/30 space-y-2">
                      <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        Rigging &amp; Pecah Bagian Model
                      </div>
                      <p className="text-[10.5px] text-slate-400 leading-snug">
                        Model statis bisa langsung dipasang tulang otomatis agar berjalan/bergerak, atau dipecah sub-bagiannya menjadi objek terpisah.
                      </p>
                      <div className="grid grid-cols-1 gap-1.5">
                        {onAutoRigHumanoid && !selectedNode.autoRigHumanoid && (
                          <button
                            type="button"
                            onClick={() => onAutoRigHumanoid(selectedNode.id, true)}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 font-semibold text-[11px] transition-colors"
                          >
                            <User className="w-3.5 h-3.5" />
                            Auto-Rig Manusia (Buat Bisa Berjalan)
                          </button>
                        )}
                        {onSplitModelParts && (
                          <button
                            type="button"
                            onClick={() => onSplitModelParts(selectedNode.id)}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 font-semibold text-[11px] transition-colors"
                          >
                            <Scissors className="w-3.5 h-3.5" />
                            Pecah Bagian Model (Split Sub-Mesh)
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                {(selectedNode.assetKey === 'callout_3d' || selectedNode.customCallout) && (() => {
                  const cfg = { ...DEFAULT_CALLOUT_CONFIG, ...(selectedNode.customCallout ?? {}) };
                  const patchCallout = (p: Partial<typeof cfg>) =>
                    onUpdateNodeMeta(selectedNode.id, { customCallout: { ...cfg, ...p } });
                  return (
                    <div className="p-3 rounded-lg bg-[#171c28] border border-amber-500/35 space-y-2.5">
                      <div className="font-semibold text-amber-300">Label Callout 3D</div>
                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-400">Judul Utama</label>
                        <input
                          type="text"
                          value={cfg.title}
                          onChange={(e) => patchCallout({ title: e.target.value })}
                          className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-xs text-slate-100"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-400">Subjudul (Opsional)</label>
                        <input
                          type="text"
                          value={cfg.subtitle ?? ''}
                          onChange={(e) => patchCallout({ subtitle: e.target.value })}
                          className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-xs text-slate-100"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
                        <label className="space-y-1">
                          <span>Aksen</span>
                          <input
                            type="color"
                            value={cfg.accentColor}
                            onChange={(e) => patchCallout({ accentColor: e.target.value })}
                            className="w-full h-6 rounded bg-transparent cursor-pointer"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Latar</span>
                          <input
                            type="color"
                            value={cfg.bgColor}
                            onChange={(e) => patchCallout({ bgColor: e.target.value })}
                            className="w-full h-6 rounded bg-transparent cursor-pointer"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Teks</span>
                          <input
                            type="color"
                            value={cfg.textColor}
                            onChange={(e) => patchCallout({ textColor: e.target.value })}
                            className="w-full h-6 rounded bg-transparent cursor-pointer"
                          />
                        </label>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-200 pt-1">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cfg.billboard}
                            onChange={(e) => patchCallout({ billboard: e.target.checked })}
                            className="accent-amber-400"
                          />
                          <span>Hadap Kamera</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cfg.pointerEnabled !== false}
                            onChange={(e) => patchCallout({ pointerEnabled: e.target.checked })}
                            className="accent-amber-400"
                          />
                          <span>Panah Bawah</span>
                        </label>
                      </div>
                    </div>
                  );
                })()}

                {(selectedNode.assetKey === 'counter_3d' || selectedNode.customCounter) && (() => {
                  const cfg = { ...DEFAULT_COUNTER_CONFIG, ...(selectedNode.customCounter ?? {}) };
                  const patchCounter = (p: Partial<typeof cfg>) =>
                    onUpdateNodeMeta(selectedNode.id, { customCounter: { ...cfg, ...p } });
                  return (
                    <div className="p-3 rounded-lg bg-[#171c28] border border-sky-500/35 space-y-2.5">
                      <div className="font-semibold text-sky-300">Counter Angka Animasi</div>
                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-400">Label Atas</label>
                        <input
                          type="text"
                          value={cfg.label}
                          onChange={(e) => patchCounter({ label: e.target.value })}
                          className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-xs text-slate-100"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
                        <label className="space-y-1">
                          <span>Nilai Awal</span>
                          <input
                            type="number"
                            value={cfg.startValue}
                            onChange={(e) => patchCounter({ startValue: Number(e.target.value) || 0 })}
                            className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-100"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Nilai Akhir</span>
                          <input
                            type="number"
                            value={cfg.endValue}
                            onChange={(e) => patchCounter({ endValue: Number(e.target.value) || 0 })}
                            className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-100"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[10px] text-slate-400">
                        <label className="space-y-1">
                          <span>Awalan</span>
                          <input
                            type="text"
                            placeholder="Rp "
                            value={cfg.prefix ?? ''}
                            onChange={(e) => patchCounter({ prefix: e.target.value })}
                            className="w-full px-1.5 py-1 rounded bg-[#0d1017] border border-white/10 text-slate-100"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Akhiran</span>
                          <input
                            type="text"
                            placeholder="%"
                            value={cfg.suffix ?? ''}
                            onChange={(e) => patchCounter({ suffix: e.target.value })}
                            className="w-full px-1.5 py-1 rounded bg-[#0d1017] border border-white/10 text-slate-100"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Desimal</span>
                          <input
                            type="number"
                            min={0}
                            max={3}
                            value={cfg.decimals ?? 0}
                            onChange={(e) =>
                              patchCounter({ decimals: Math.max(0, Math.min(3, Number(e.target.value) || 0)) })
                            }
                            className="w-full px-1.5 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-100"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
                        <label className="space-y-1">
                          <span>Mulai (dtk)</span>
                          <input
                            type="number"
                            min={0}
                            step={0.1}
                            value={cfg.startTime}
                            onChange={(e) => patchCounter({ startTime: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-100"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Selesai (dtk)</span>
                          <input
                            type="number"
                            min={0.1}
                            step={0.1}
                            value={cfg.endTime}
                            onChange={(e) => patchCounter({ endTime: Math.max(0.1, Number(e.target.value) || 1) })}
                            className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-100"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
                        <label className="space-y-1">
                          <span>Aksen</span>
                          <input
                            type="color"
                            value={cfg.accentColor}
                            onChange={(e) => patchCounter({ accentColor: e.target.value })}
                            className="w-full h-6 rounded bg-transparent cursor-pointer"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Latar</span>
                          <input
                            type="color"
                            value={cfg.bgColor}
                            onChange={(e) => patchCounter({ bgColor: e.target.value })}
                            className="w-full h-6 rounded bg-transparent cursor-pointer"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Teks</span>
                          <input
                            type="color"
                            value={cfg.textColor}
                            onChange={(e) => patchCounter({ textColor: e.target.value })}
                            className="w-full h-6 rounded bg-transparent cursor-pointer"
                          />
                        </label>
                      </div>
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={cfg.billboard}
                          onChange={(e) => patchCounter({ billboard: e.target.checked })}
                          className="accent-sky-400"
                        />
                        <span>Selalu Hadap Kamera (Billboard)</span>
                      </label>
                    </div>
                  );
                })()}

                {(selectedNode.assetKey === 'flow_arrow_3d' || selectedNode.customFlowArrow) && (() => {
                  const cfg = { ...DEFAULT_FLOW_ARROW_CONFIG, ...(selectedNode.customFlowArrow ?? {}) };
                  const patchFlow = (patch: Partial<typeof cfg>) =>
                    onUpdateNodeMeta(selectedNode.id, { customFlowArrow: { ...cfg, ...patch } });
                  return (
                    <div className="p-3 rounded-lg bg-[#171c28] border border-cyan-500/35 space-y-2.5">
                      <div className="font-semibold text-cyan-300 flex items-center justify-between">
                        <span>Panah Alur Animasi (Flow Arrow)</span>
                        <span className="text-[10px] font-mono text-cyan-400/80 uppercase">{cfg.style}</span>
                      </div>
                      <label className="block space-y-1 text-[10px] text-slate-400">
                        <span>Label Opsional (di atas panah)</span>
                        <input
                          type="text"
                          value={cfg.label ?? ''}
                          onChange={(e) => patchFlow({ label: e.target.value })}
                          placeholder="Contoh: ALIRAN AIR"
                          className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-slate-100 text-[11px]"
                        />
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['chevron', 'dots', 'dashed'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => patchFlow({ style: st })}
                            className={`py-1 rounded text-[10px] font-medium border capitalize transition-colors ${
                              cfg.style === st
                                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                : 'bg-[#0d1017] border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {st === 'chevron' ? 'Chevron' : st === 'dots' ? 'Titik' : 'Putus-putus'}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
                        <label className="space-y-1">
                          <span>Panjang ({cfg.length.toFixed(1)}m)</span>
                          <input
                            type="range"
                            min={0.8}
                            max={10}
                            step={0.1}
                            value={cfg.length}
                            onChange={(e) => patchFlow({ length: Number(e.target.value) })}
                            className="w-full accent-cyan-400"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Tebal ({cfg.thickness.toFixed(2)}m)</span>
                          <input
                            type="range"
                            min={0.15}
                            max={1.2}
                            step={0.03}
                            value={cfg.thickness}
                            onChange={(e) => patchFlow({ thickness: Number(e.target.value) })}
                            className="w-full accent-cyan-400"
                          />
                        </label>
                      </div>
                      <label className="block space-y-1 text-[10px] text-slate-400">
                        <div className="flex justify-between">
                          <span>Kecepatan Aliran (negatif = balik arah)</span>
                          <span className="font-mono text-slate-200">{cfg.speed.toFixed(1)}x</span>
                        </div>
                        <input
                          type="range"
                          min={-4}
                          max={4}
                          step={0.1}
                          value={cfg.speed}
                          onChange={(e) => patchFlow({ speed: Number(e.target.value) })}
                          className="w-full accent-cyan-400"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
                        <label className="space-y-1">
                          <span>Warna Aliran</span>
                          <input
                            type="color"
                            value={cfg.color}
                            onChange={(e) => patchFlow({ color: e.target.value })}
                            className="w-full h-6 rounded bg-transparent cursor-pointer"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Warna Jalur</span>
                          <input
                            type="color"
                            value={cfg.bgColor}
                            onChange={(e) => patchFlow({ bgColor: e.target.value })}
                            className="w-full h-6 rounded bg-transparent cursor-pointer"
                          />
                        </label>
                      </div>
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer pt-0.5">
                        <input
                          type="checkbox"
                          checked={cfg.showHead}
                          onChange={(e) => patchFlow({ showHead: e.target.checked })}
                          className="accent-cyan-400"
                        />
                        <span>Tampilkan Kepala Panah</span>
                      </label>
                    </div>
                  );
                })()}

                {(selectedNode.assetKey === 'pie_chart_3d' || selectedNode.customPieChart) && (() => {
                  const cfg = clonePieChartConfig(selectedNode.customPieChart);
                  const patchPie = (patch: Partial<typeof cfg>) =>
                    onUpdateNodeMeta(selectedNode.id, {
                      customPieChart: clonePieChartConfig({ ...cfg, ...patch }),
                    });
                  const totalVal = cfg.slices.reduce((acc, s) => acc + Math.max(0.01, s.value), 0);
                  const sliceColors = ['#38bdf8', '#34d399', '#f59e0b', '#f472b6', '#a78bfa', '#fb7185'];
                  return (
                    <div className="p-3 rounded-lg bg-[#171c28] border border-emerald-500/35 space-y-2.5">
                      <div className="font-semibold text-emerald-300 flex items-center justify-between">
                        <span>Diagram Lingkar Animasi</span>
                        <span className="text-[10px] font-mono text-emerald-400/80">
                          {cfg.slices.length} bagian
                        </span>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-400">Judul Diagram</label>
                        <input
                          type="text"
                          value={cfg.title}
                          onChange={(e) => patchPie({ title: e.target.value })}
                          className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-xs text-slate-100"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span>Bagian Statistik</span>
                          <button
                            type="button"
                            disabled={cfg.slices.length >= 6}
                            onClick={() => {
                              const idx = cfg.slices.length;
                              patchPie({
                                slices: [
                                  ...cfg.slices,
                                  {
                                    label: `Bagian ${idx + 1}`,
                                    value: 15,
                                    color: sliceColors[idx % sliceColors.length],
                                  },
                                ],
                              });
                            }}
                            className="px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 text-emerald-200 font-medium"
                          >
                            + Tambah
                          </button>
                        </div>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                          {cfg.slices.map((sl, idx) => {
                            const pct = Math.round((Math.max(0.01, sl.value) / totalVal) * 100);
                            return (
                              <div
                                key={idx}
                                className="flex items-center gap-1.5 p-1.5 rounded bg-[#0d1017] border border-white/10"
                              >
                                <input
                                  type="color"
                                  value={sl.color}
                                  onChange={(e) => {
                                    const next = cfg.slices.map((s, i) =>
                                      i === idx ? { ...s, color: e.target.value } : s
                                    );
                                    patchPie({ slices: next });
                                  }}
                                  className="w-5 h-5 rounded bg-transparent cursor-pointer shrink-0"
                                />
                                <input
                                  type="text"
                                  value={sl.label}
                                  onChange={(e) => {
                                    const next = cfg.slices.map((s, i) =>
                                      i === idx ? { ...s, label: e.target.value } : s
                                    );
                                    patchPie({ slices: next });
                                  }}
                                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-[#151a25] border border-white/10 text-[11px] text-slate-100"
                                />
                                <input
                                  type="number"
                                  min={0.1}
                                  step={1}
                                  value={sl.value}
                                  onChange={(e) => {
                                    const val = Math.max(0.1, Number(e.target.value) || 0.1);
                                    const next = cfg.slices.map((s, i) =>
                                      i === idx ? { ...s, value: val } : s
                                    );
                                    patchPie({ slices: next });
                                  }}
                                  className="w-12 px-1 py-0.5 rounded bg-[#151a25] border border-white/10 font-mono text-[11px] text-slate-100 text-right"
                                />
                                <span className="text-[10px] font-mono text-slate-400 w-8 text-right shrink-0">
                                  {pct}%
                                </span>
                                {cfg.slices.length > 1 && (
                                  <button
                                    type="button"
                                    title="Hapus Bagian"
                                    onClick={() => {
                                      const next = cfg.slices.filter((_, i) => i !== idx);
                                      patchPie({
                                        slices: next,
                                        activeSliceIndex: Math.min(cfg.activeSliceIndex, next.length - 1),
                                      });
                                    }}
                                    className="p-0.5 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-300"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-400">Penyorotan Bagian (Highlight)</label>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              ['auto_cycle', 'Otomatis'],
                              ['manual', 'Manual'],
                              ['none', 'Mati'],
                            ] as const
                          ).map(([modeId, modeLabel]) => (
                            <button
                              key={modeId}
                              type="button"
                              onClick={() => patchPie({ highlightMode: modeId })}
                              className={`py-1 rounded text-[10px] font-medium border transition-colors ${
                                cfg.highlightMode === modeId
                                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                  : 'bg-[#0d1017] border-white/10 text-slate-300 hover:border-white/25'
                              }`}
                            >
                              {modeLabel}
                            </button>
                          ))}
                        </div>
                      </div>

                      {cfg.highlightMode === 'auto_cycle' && (
                        <label className="block space-y-1 text-[10px] text-slate-400">
                          <div className="flex justify-between">
                            <span>Durasi Menonjolkan Tiap Bagian</span>
                            <span className="font-mono text-slate-200">{cfg.highlightDuration.toFixed(1)} dtk</span>
                          </div>
                          <input
                            type="range"
                            min={0.6}
                            max={5}
                            step={0.1}
                            value={cfg.highlightDuration}
                            onChange={(e) => patchPie({ highlightDuration: Number(e.target.value) })}
                            className="w-full accent-emerald-400"
                          />
                        </label>
                      )}

                      {cfg.highlightMode === 'manual' && (
                        <label className="block space-y-1 text-[10px] text-slate-400">
                          <span>Bagian yang Ditonjolkan</span>
                          <select
                            value={cfg.activeSliceIndex}
                            onChange={(e) => patchPie({ activeSliceIndex: Number(e.target.value) })}
                            className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-xs text-slate-100"
                          >
                            <option value={-1}>Tidak Ada</option>
                            {cfg.slices.map((s, idx) => (
                              <option key={idx} value={idx}>
                                {idx + 1}. {s.label} ({Math.round((s.value / totalVal) * 100)}%)
                              </option>
                            ))}
                          </select>
                        </label>
                      )}

                      <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
                        <label className="space-y-1">
                          <span>Mulai Gambar (dtk)</span>
                          <input
                            type="number"
                            min={0}
                            step={0.1}
                            value={cfg.startTime}
                            onChange={(e) => patchPie({ startTime: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-100"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Durasi Sapuan (dtk)</span>
                          <input
                            type="number"
                            min={0.2}
                            step={0.1}
                            value={cfg.drawDuration}
                            onChange={(e) => patchPie({ drawDuration: Math.max(0.2, Number(e.target.value) || 1) })}
                            className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-100"
                          />
                        </label>
                      </div>

                      <label className="block space-y-1 text-[10px] text-slate-400">
                        <div className="flex justify-between">
                          <span>Bentuk Donut ({cfg.donutRatio < 0.2 ? 'Pie Penuh' : `${Math.round(cfg.donutRatio * 100)}%`})</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.72}
                          step={0.04}
                          value={cfg.donutRatio}
                          onChange={(e) => patchPie({ donutRatio: Number(e.target.value) })}
                          className="w-full accent-emerald-400"
                        />
                      </label>

                      <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
                        <label className="space-y-1">
                          <span>Aksen</span>
                          <input
                            type="color"
                            value={cfg.accentColor}
                            onChange={(e) => patchPie({ accentColor: e.target.value })}
                            className="w-full h-6 rounded bg-transparent cursor-pointer"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Latar</span>
                          <input
                            type="color"
                            value={cfg.bgColor}
                            onChange={(e) => patchPie({ bgColor: e.target.value })}
                            className="w-full h-6 rounded bg-transparent cursor-pointer"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Teks</span>
                          <input
                            type="color"
                            value={cfg.textColor}
                            onChange={(e) => patchPie({ textColor: e.target.value })}
                            className="w-full h-6 rounded bg-transparent cursor-pointer"
                          />
                        </label>
                      </div>

                      <div className="space-y-1 pt-0.5 text-[11px] text-slate-200">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cfg.showPercentages}
                            onChange={(e) => patchPie({ showPercentages: e.target.checked })}
                            className="accent-emerald-400"
                          />
                          <span>Tampilkan Persentase di Segmen</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cfg.showLegend}
                            onChange={(e) => patchPie({ showLegend: e.target.checked })}
                            className="accent-emerald-400"
                          />
                          <span>Tampilkan Panel Legenda</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cfg.billboard}
                            onChange={(e) => patchPie({ billboard: e.target.checked })}
                            className="accent-emerald-400"
                          />
                          <span>Selalu Hadap Kamera (Billboard)</span>
                        </label>
                      </div>
                    </div>
                  );
                })()}

                {selectedNode.kind !== 'camera' && (
                  <div className="space-y-1.5">
                    <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#171c28] border border-white/10 text-[11px] text-slate-200 cursor-pointer">
                      <div>
                        <div className="font-medium">Jalur Gerak Lengkung (Smooth Spline)</div>
                        <div className="text-[10px] text-slate-400">
                          Haluskan lintasan antar keyframe (butuh ≥ 3 keyframe)
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(selectedNode.smoothPath)}
                        onChange={(e) =>
                          onUpdateNodeMeta(selectedNode.id, { smoothPath: e.target.checked })
                        }
                        className="accent-amber-400"
                      />
                    </label>
                    <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#171c28] border border-white/10 text-[11px] text-slate-200 cursor-pointer">
                      <div>
                        <div className="font-medium">Hadap Arah Lintasan Otomatis</div>
                        <div className="text-[10px] text-slate-400">
                          Moncong/wajah otomatis mengikuti arah belokan jalur
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(selectedNode.autoOrientPath)}
                        onChange={(e) =>
                          onUpdateNodeMeta(selectedNode.id, { autoOrientPath: e.target.checked })
                        }
                        className="accent-sky-400"
                      />
                    </label>
                    <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#171c28] border border-white/10 text-[11px] text-slate-200 cursor-pointer">
                      <div>
                        <div className="font-medium">Miring Saat Belok &amp; Menanjak</div>
                        <div className="text-[10px] text-slate-400">
                          Efek banking alami untuk pesawat, helikopter &amp; kendaraan cepat
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(selectedNode.autoBank)}
                        onChange={(e) =>
                          onUpdateNodeMeta(selectedNode.id, { autoBank: e.target.checked })
                        }
                        className="accent-sky-400"
                      />
                    </label>
                  </div>
                )}

                {(() => {
                  const forbiddenParentIds = new Set<string>([selectedNode.id]);
                  let added = true;
                  while (added) {
                    added = false;
                    for (const n of nodes) {
                      if (n.parentId && forbiddenParentIds.has(n.parentId) && !forbiddenParentIds.has(n.id)) {
                        forbiddenParentIds.add(n.id);
                        added = true;
                      }
                    }
                  }
                  const validParents = nodes.filter((n) => !forbiddenParentIds.has(n.id));
                  const validTargets = nodes.filter((n) => n.id !== selectedNode.id);
                  return (
                    <div className="p-3 rounded-lg bg-[#171c28] border border-cyan-500/30 space-y-2.5">
                      <div className="font-semibold text-cyan-300 flex items-center gap-1.5">
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Hierarki & Target Pandang</span>
                      </div>
                      <label className="block space-y-1 text-[10px] text-slate-400">
                        <span>Parent (Tempel ke Induk / Ikut Bergerak)</span>
                        <select
                          value={selectedNode.parentId ?? ''}
                          onChange={(e) => onSetNodeParent(selectedNode.id, e.target.value || null)}
                          className="w-full px-2 py-1.5 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-100 focus:outline-none focus:border-cyan-400"
                        >
                          <option value="">-- Tidak Ada (Scene Utama) --</option>
                          {validParents.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.kind === 'group' ? 'Grup' : p.kind})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1 text-[10px] text-slate-400">
                        <span className="flex items-center gap-1">
                          <Eye className="w-3 h-3 text-amber-300" />
                          Target Pandang Otomatis (LookAt +Z)
                        </span>
                        <select
                          value={selectedNode.lookAtTargetId ?? ''}
                          onChange={(e) =>
                            onUpdateNodeMeta(selectedNode.id, {
                              lookAtTargetId: e.target.value || undefined,
                              lookAtSurfaceMode:
                                e.target.value && selectedNode.lookAtSurfaceMode === 'facing_surface'
                                  ? 'facing_surface'
                                  : undefined,
                              lookAtTargetLocalPoint: undefined,
                              lookAtTargetMeshPath: undefined,
                              lookAtOrbitEnabled: undefined,
                              lookAtOrbitLocalOffset: undefined,
                            })
                          }
                          className="w-full px-2 py-1.5 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-100 focus:outline-none focus:border-amber-400"
                        >
                          <option value="">-- Nonaktif (Rotasi Manual) --</option>
                          {validTargets.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {selectedNode.lookAtTargetId && (() => {
                        const activeMode =
                          selectedNode.lookAtSurfaceMode ??
                          (selectedNode.lookAtTargetLocalPoint ? 'surface_point' : 'center');
                        return (
                          <div className="space-y-2">
                            <div className="space-y-1.5">
                              <div className="text-[10px] text-slate-400">Mode Bidikan Permukaan</div>
                              <div className="grid grid-cols-3 gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateNodeMeta(selectedNode.id, {
                                      lookAtSurfaceMode: 'facing_surface',
                                    })
                                  }
                                  className={`py-1 px-1.5 rounded border text-[10px] font-medium whitespace-nowrap transition-colors ${
                                    activeMode === 'facing_surface'
                                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                                      : 'bg-[#0d1017] hover:bg-white/10 border-white/10 text-slate-300'
                                  }`}
                                >
                                  Sisi Menghadap
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (selectedNode.lookAtTargetLocalPoint) {
                                      onUpdateNodeMeta(selectedNode.id, {
                                        lookAtSurfaceMode: 'surface_point',
                                      });
                                    } else {
                                      onTogglePickLookAtSurface?.();
                                    }
                                  }}
                                  className={`py-1 px-1.5 rounded border text-[10px] font-medium whitespace-nowrap transition-colors ${
                                    activeMode === 'surface_point'
                                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                                      : 'bg-[#0d1017] hover:bg-white/10 border-white/10 text-slate-300'
                                  }`}
                                >
                                  Titik Dikunci
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onClearLookAtSurfacePoint
                                      ? onClearLookAtSurfacePoint(selectedNode.id)
                                      : onUpdateNodeMeta(selectedNode.id, {
                                          lookAtSurfaceMode: 'center',
                                          lookAtTargetLocalPoint: undefined,
                                          lookAtTargetMeshPath: undefined,
                                        })
                                  }
                                  className={`py-1 px-1.5 rounded border text-[10px] font-medium whitespace-nowrap transition-colors ${
                                    activeMode === 'center'
                                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-100'
                                      : 'bg-[#0d1017] hover:bg-white/10 border-white/10 text-slate-300'
                                  }`}
                                >
                                  Pusat Objek
                                </button>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateNodeMeta(selectedNode.id, {
                                  lookAtOrbitEnabled: !selectedNode.lookAtOrbitEnabled,
                                })
                              }
                              className={`w-full py-1.5 px-2.5 rounded border text-[10px] font-medium flex items-center justify-between gap-2 transition-colors ${
                                selectedNode.lookAtOrbitEnabled
                                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                                  : 'bg-[#0d1017] hover:bg-white/10 border-white/10 text-slate-300'
                              }`}
                            >
                              <span className="flex items-center gap-1.5">
                                <RotateCcw className="w-3 h-3 shrink-0" />
                                <span>Ikut Berevolusi (Orbit Target)</span>
                              </span>
                              <span className="font-mono text-[10px]">
                                {selectedNode.lookAtOrbitEnabled ? 'AKTIF' : 'OFF'}
                              </span>
                            </button>
                            {selectedNode.lookAtOrbitEnabled && (
                              <p className="text-[10px] text-cyan-200/85 leading-relaxed">
                                Saat target berputar, objek ini ikut berevolusi mengelilinginya (seperti bulan) sehingga posisi & tatapan tetap berhadapan.
                              </p>
                            )}
                          </div>
                        );
                      })()}
                      {onTogglePickLookAtSurface && (
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={validTargets.length === 0}
                            onClick={onTogglePickLookAtSurface}
                            className={`flex-1 min-w-[130px] py-1.5 px-2 rounded border text-[10px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                              pickLookAtSurfaceMode
                                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                                : 'bg-[#0d1017] hover:bg-white/10 border-cyan-500/35 text-cyan-200'
                            }`}
                          >
                            <LocateFixed className="w-3 h-3 shrink-0" />
                            <span>
                              {pickLookAtSurfaceMode ? 'Klik Permukaan Target...' : 'Pilih Titik di Permukaan'}
                            </span>
                          </button>
                          {selectedNode.lookAtTargetId && onSnapLookAtToCursor3D && (
                            <button
                              type="button"
                              onClick={() => onSnapLookAtToCursor3D(selectedNode.id)}
                              className="py-1.5 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/15 text-[10px] text-slate-200 font-medium whitespace-nowrap transition-colors"
                            >
                              Gunakan 3D Cursor
                            </button>
                          )}
                        </div>
                      )}
                      {selectedNode.lookAtTargetId && (() => {
                        const activeMode =
                          selectedNode.lookAtSurfaceMode ??
                          (selectedNode.lookAtTargetLocalPoint ? 'surface_point' : 'center');
                        return (
                          <div className="space-y-1.5 text-[10px] text-amber-200/80 leading-relaxed">
                            {activeMode === 'facing_surface' ? (
                              <div className="text-cyan-200/90">
                                Terus menatap permukaan sisi terdekat target yang menghadap objek ini saat target berputar.
                              </div>
                            ) : activeMode === 'surface_point' && selectedNode.lookAtTargetLocalPoint ? (
                              <div className="flex items-center justify-between gap-2 text-cyan-200/90">
                                <span className="font-mono truncate">
                                  Titik Terkunci: ({selectedNode.lookAtTargetLocalPoint[0].toFixed(2)},{' '}
                                  {selectedNode.lookAtTargetLocalPoint[1].toFixed(2)},{' '}
                                  {selectedNode.lookAtTargetLocalPoint[2].toFixed(2)})
                                </span>
                                {onClearLookAtSurfacePoint && (
                                  <button
                                    type="button"
                                    onClick={() => onClearLookAtSurfacePoint(selectedNode.id)}
                                    className="text-[10px] text-slate-300 hover:text-white underline whitespace-nowrap shrink-0"
                                  >
                                    Reset ke Pusat
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="text-slate-400">
                                Mode: Pusat Geometri Target · bebas geser pivot objek target
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })()}

                {selectedNode.kind !== 'camera' && selectedNode.kind !== 'light' && (
                  <div className="p-3 rounded-lg bg-[#171c28] border border-amber-500/30 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-amber-300 flex items-center gap-1.5">
                        <Crosshair className="w-3.5 h-3.5" />
                        Titik Pivot / Engsel
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        Cursor ({cursor3D[0]}, {cursor3D[1]}, {cursor3D[2]})
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Pindahkan titik tumpu putaran tanpa menggeser bentuk objek—misalnya ke pangkal bahu agar satu sisi menempel dan sisi lain bebas berayun.
                    </p>
                    <button
                      type="button"
                      onClick={() => onShiftPivot(selectedNode.id, 'cursor3d')}
                      className="w-full py-1.5 px-2.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      Pindah Pivot ke 3D Cursor
                    </button>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onShiftPivot(selectedNode.id, 'top')}
                        className="py-1 px-1.5 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-200 font-medium transition-colors"
                      >
                        Engsel Atas
                      </button>
                      <button
                        type="button"
                        onClick={() => onShiftPivot(selectedNode.id, 'center')}
                        className="py-1 px-1.5 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-200 font-medium transition-colors"
                      >
                        Tengah
                      </button>
                      <button
                        type="button"
                        onClick={() => onShiftPivot(selectedNode.id, 'bottom')}
                        className="py-1 px-1.5 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-200 font-medium transition-colors"
                      >
                        Engsel Bawah
                      </button>
                    </div>
                  </div>
                )}

                {selectedNode.kind === 'camera' ? (
                  <div className="p-3 rounded-lg bg-[#171c28] border border-sky-500/30 space-y-3">
                    <div className="font-semibold text-sky-300">Pengaturan Kamera Dinamis</div>
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-400">Titik Fokus (LookAt Target XYZ)</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['X', 'Y', 'Z'] as const).map((axis, idx) => {
                          const tgt = selectedNode.cameraTarget ?? [0, 0.9, 0];
                          return (
                            <div key={axis} className="relative">
                              <span
                                className={`absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] font-bold ${
                                  idx === 0 ? 'text-rose-400' : idx === 1 ? 'text-emerald-400' : 'text-sky-400'
                                }`}
                              >
                                {axis}
                              </span>
                              <input
                                type="number"
                                step={0.1}
                                value={Number(tgt[idx as 0 | 1 | 2].toFixed(2))}
                                onChange={(e) => {
                                  const nextTgt: Vec3Tuple = [...tgt] as Vec3Tuple;
                                  nextTgt[idx as 0 | 1 | 2] = Number(e.target.value);
                                  onUpdateNodeMeta(selectedNode.id, { cameraTarget: nextTgt });
                                }}
                                className="w-full pl-5 pr-1 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-[11px] text-slate-100 focus:outline-none focus:border-sky-500"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-400">
                        <span>Field of View (FOV)</span>
                        <span className="font-mono text-sky-300">{Math.round(selectedNode.cameraFov ?? 45)}°</span>
                      </div>
                      <input
                        type="range"
                        min="20"
                        max="85"
                        step="1"
                        value={selectedNode.cameraFov ?? 45}
                        onChange={(e) => onUpdateNodeMeta(selectedNode.id, { cameraFov: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                  </div>
                ) : selectedNode.kind === 'light' ? (
                  <div className="p-3 rounded-lg bg-[#171c28] border border-amber-500/30 space-y-3">
                    <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                      <Sun className="w-3.5 h-3.5" />
                      Pengaturan Lampu ({selectedNode.assetKey.replace('_', ' ')})
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Warna Cahaya</span>
                      <input
                        type="color"
                        value={selectedNode.lightColor || selectedNode.material.color || '#fff4e0'}
                        onChange={(e) => onUpdateNodeMeta(selectedNode.id, { lightColor: e.target.value })}
                        className="w-8 h-6 rounded bg-transparent cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-400">
                        <span>Intensitas</span>
                        <span className="font-mono text-slate-200">
                          {(selectedNode.lightIntensity ?? 4).toFixed(1)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="30"
                        step="0.2"
                        value={selectedNode.lightIntensity ?? 4}
                        onChange={(e) =>
                          onUpdateNodeMeta(selectedNode.id, { lightIntensity: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </div>

                    {(selectedNode.assetKey === 'point_light' || selectedNode.assetKey === 'spot_light') && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-400">
                          <span>Jangkauan (Distance)</span>
                          <span className="font-mono text-slate-200">
                            {(selectedNode.lightDistance ?? 30).toFixed(0)}m
                          </span>
                        </div>
                        <input
                          type="range"
                          min="2"
                          max="120"
                          step="1"
                          value={selectedNode.lightDistance ?? 30}
                          onChange={(e) =>
                            onUpdateNodeMeta(selectedNode.id, { lightDistance: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                    )}

                    {selectedNode.assetKey === 'spot_light' && (
                      <>
                        <div className="space-y-1">
                          <div className="flex justify-between text-slate-400">
                            <span>Sudut Sorot (Angle)</span>
                            <span className="font-mono text-slate-200">
                              {Math.round(selectedNode.lightAngle ?? 36)}°
                            </span>
                          </div>
                          <input
                            type="range"
                            min="10"
                            max="75"
                            step="1"
                            value={selectedNode.lightAngle ?? 36}
                            onChange={(e) =>
                              onUpdateNodeMeta(selectedNode.id, { lightAngle: Number(e.target.value) })
                            }
                            className="w-full"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-slate-400">
                            <span>Kelembutan Tepi (Penumbra)</span>
                            <span className="font-mono text-slate-200">
                              {(selectedNode.lightPenumbra ?? 0.4).toFixed(2)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={selectedNode.lightPenumbra ?? 0.4}
                            onChange={(e) =>
                              onUpdateNodeMeta(selectedNode.id, { lightPenumbra: Number(e.target.value) })
                            }
                            className="w-full"
                          />
                        </div>
                      </>
                    )}

                    {selectedNode.assetKey !== 'area_light' && (
                      <label className="flex items-center justify-between pt-1 cursor-pointer">
                        <span className="text-slate-300">Hasilkan Bayangan (Shadow)</span>
                        <input
                          type="checkbox"
                          checked={selectedNode.lightCastShadow ?? true}
                          onChange={(e) =>
                            onUpdateNodeMeta(selectedNode.id, { lightCastShadow: e.target.checked })
                          }
                          className="accent-amber-500"
                        />
                      </label>
                    )}
                  </div>
                ) : selectedNode.kind === 'group' ? (
                  (() => {
                    const directChildren = nodes.filter((n) => n.parentId === selectedNode.id);
                    return (
                      <div className="p-3 rounded-lg bg-[#171c28] border border-sky-500/35 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sky-300">Properti Grup</span>
                          <span className="text-[10px] font-mono text-sky-200/80">
                            {directChildren.length} item langsung
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 leading-relaxed">
                          Menggeser, memutar, menskala, atau memberi keyframe pada grup akan menggerakkan seluruh objek di dalamnya secara serempak. Pilih masing-masing anak di Outliner untuk mengubah material atau pivot.
                        </p>
                        {onUngroupNode && (
                          <button
                            type="button"
                            onClick={() => onUngroupNode(selectedNode.id)}
                            className="w-full py-1.5 px-2.5 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-[11px] font-medium transition-colors"
                          >
                            Pisahkan Grup (Ctrl+Shift+G)
                          </button>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-200">Material PBR &amp; Tekstur</span>
                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateMaterial(selectedNode.id, {
                              celShading: true,
                              celBands: 3,
                              celRim: 0.55,
                              outlineWidth: 0.022,
                              outlineColor: '#111827',
                              roughness: 0.72,
                              metalness: 0,
                              clearcoat: 0,
                              subsurface: 0,
                              sheen: 0,
                            })
                          }
                          title="Ubah objek 3D menjadi gaya Kartun 2D (Cel-Shading + Garis Tepi Tinta)"
                          className="px-1.5 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-[10px] font-medium"
                        >
                          Kartun 2D
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateMaterial(selectedNode.id, {
                              color: '#d99b82',
                              roughness: 0.48,
                              metalness: 0,
                              clearcoat: 0.08,
                              subsurface: 0.55,
                              subsurfaceColor: '#e05344',
                              sheen: 0.25,
                              celShading: false,
                              outlineWidth: 0,
                              texturePreset: 'none',
                            })
                          }
                          title="Terapkan material kulit manusia realistis dengan Subsurface Scattering"
                          className="px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 text-[10px] font-medium"
                        >
                          Kulit (SSS)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateMaterial(selectedNode.id, {
                              color: '#9aa4b2',
                              roughness: 0.62,
                              metalness: 0.06,
                              clearcoat: 0,
                              subsurface: 0,
                              sheen: 0,
                              celShading: false,
                              outlineWidth: 0,
                              texturePreset: 'none',
                            })
                          }
                          title="Kembalikan ke material Clay netral untuk memahat"
                          className="px-1.5 py-0.5 rounded bg-[#212838] hover:bg-white/10 border border-white/10 text-slate-300 text-[10px]"
                        >
                          Clay Sculpt
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Warna Albedo</span>
                      <input
                        type="color"
                        value={selectedNode.material.color}
                        onChange={(e) => onUpdateMaterial(selectedNode.id, { color: e.target.value })}
                        className="w-8 h-6 rounded bg-transparent cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-400">Tekstur Prosedural</label>
                      <select
                        value={selectedNode.material.texturePreset}
                        onChange={(e) =>
                          onUpdateMaterial(selectedNode.id, { texturePreset: e.target.value as ProceduralTextureId })
                        }
                        className="w-full px-2 py-1.5 rounded bg-[#0d1017] border border-white/10 text-slate-200"
                      >
                        {TEXTURE_PRESETS.map((tp) => (
                          <option key={tp.id} value={tp.id}>
                            {tp.label}
                          </option>
                        ))}
                      </select>
                      {selectedNode.material.texturePreset !== 'none' && (
                        <div className="pt-1.5 space-y-1.5 border-t border-white/10 mt-1.5">
                          <label className="flex items-center justify-between gap-2 py-1 px-2 rounded bg-[#0d1017] border border-white/10 cursor-pointer">
                            <span className="text-[10px] text-slate-200 font-medium">
                              Sesuaikan Bidang Saat Scale
                            </span>
                            <input
                              type="checkbox"
                              checked={selectedNode.material.uvAutoScale !== false}
                              onChange={(e) =>
                                onUpdateMaterial(selectedNode.id, {
                                  uvAutoScale: e.target.checked,
                                })
                              }
                              className="accent-amber-400 cursor-pointer"
                            />
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-0.5">
                              <div className="flex justify-between text-[10px]">
                                <span className="text-slate-400">Tiling U</span>
                                <span className="font-mono text-slate-200">
                                  {(selectedNode.material.uvRepeatX ?? 1).toFixed(1)}×
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0.2}
                                max={12}
                                step={0.2}
                                value={selectedNode.material.uvRepeatX ?? 1}
                                onChange={(e) =>
                                  onUpdateMaterial(selectedNode.id, {
                                    uvRepeatX: Number(e.target.value),
                                  })
                                }
                                className="w-full"
                              />
                            </div>
                            <div className="space-y-0.5">
                              <div className="flex justify-between text-[10px]">
                                <span className="text-slate-400">Tiling V</span>
                                <span className="font-mono text-slate-200">
                                  {(selectedNode.material.uvRepeatY ?? 1).toFixed(1)}×
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0.2}
                                max={12}
                                step={0.2}
                                value={selectedNode.material.uvRepeatY ?? 1}
                                onChange={(e) =>
                                  onUpdateMaterial(selectedNode.id, {
                                    uvRepeatY: Number(e.target.value),
                                  })
                                }
                                className="w-full"
                              />
                            </div>
                          </div>
                          <div className="space-y-0.5">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-400">Bump Relief</span>
                              <span className="font-mono text-slate-200">
                                {(selectedNode.material.bumpScale ?? 0.025).toFixed(3)}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={0.12}
                              step={0.005}
                              value={selectedNode.material.bumpScale ?? 0.025}
                              onChange={(e) =>
                                onUpdateMaterial(selectedNode.id, {
                                  bumpScale: Number(e.target.value),
                                })
                              }
                              className="w-full"
                            />
                          </div>
                        </div>
                      )}
                      {onOpenUvEditor && (
                        <button
                          type="button"
                          onClick={onOpenUvEditor}
                          className={`w-full mt-1.5 py-1.5 px-2.5 rounded border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                            uvEditorOpen
                              ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                              : 'bg-[#0d1017] hover:bg-amber-500/15 border-amber-500/35 text-amber-300'
                          }`}
                        >
                          <Grid3X3 className="w-3.5 h-3.5" />
                          {uvEditorOpen ? 'Tutup UV Editor' : 'Buka UV Editor (Mapping)'}
                        </button>
                      )}
                    </div>

                    {(
                      [
                        ['Roughness', 'roughness', 0, 1, 0.02],
                        ['Metalness', 'metalness', 0, 1, 0.02],
                        ['Clearcoat', 'clearcoat', 0, 1, 0.05],
                        ['Transmission (Kaca)', 'transmission', 0, 1, 0.05],
                        ['Opacity', 'opacity', 0.05, 1, 0.05],
                        ['Emissive Glow', 'emissiveIntensity', 0, 3, 0.1],
                      ] as const
                    ).map(([label, key, min, max, step]) => (
                      <div key={key} className="space-y-0.5">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-400">{label}</span>
                          <span className="font-mono text-slate-200">{selectedNode.material[key].toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={step}
                          value={selectedNode.material[key]}
                          onChange={(e) => onUpdateMaterial(selectedNode.id, { [key]: Number(e.target.value) })}
                          className="w-full"
                        />
                      </div>
                    ))}

                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-rose-300">Subsurface (SSS Kulit)</span>
                        <span className="font-mono text-rose-200">
                          {(selectedNode.material.subsurface ?? 0).toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={selectedNode.material.subsurface ?? 0}
                        onChange={(e) => onUpdateMaterial(selectedNode.id, { subsurface: Number(e.target.value) })}
                        className="w-full accent-rose-400"
                      />
                    </div>

                    {(selectedNode.material.subsurface ?? 0) > 0 && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Warna Subsurface (Darah)</span>
                        <input
                          type="color"
                          value={selectedNode.material.subsurfaceColor ?? '#e06253'}
                          onChange={(e) => onUpdateMaterial(selectedNode.id, { subsurfaceColor: e.target.value })}
                          className="w-8 h-6 rounded bg-transparent cursor-pointer"
                        />
                      </div>
                    )}

                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">Sheen (Kulit / Kain)</span>
                        <span className="font-mono text-slate-200">
                          {(selectedNode.material.sheen ?? 0).toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={selectedNode.material.sheen ?? 0}
                        onChange={(e) => onUpdateMaterial(selectedNode.id, { sheen: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>

                    {/* Kartun 2D / Cel-Shading & Ink Outline */}
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <label className="flex items-center justify-between gap-2 text-[11px] text-sky-200 font-medium cursor-pointer">
                        <span>Cel-Shading Kartun 2D</span>
                        <input
                          type="checkbox"
                          checked={Boolean(selectedNode.material.celShading)}
                          onChange={(e) =>
                            onUpdateMaterial(selectedNode.id, {
                              celShading: e.target.checked,
                              ...(e.target.checked && selectedNode.material.outlineWidth === undefined
                                ? { outlineWidth: 0.02, outlineColor: '#111827', celBands: 3, celRim: 0.55 }
                                : {}),
                            })
                          }
                          className="accent-sky-400 cursor-pointer"
                        />
                      </label>

                      {selectedNode.material.celShading && (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-0.5">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-400">Level Tone</span>
                              <span className="font-mono text-sky-200">
                                {Math.round(selectedNode.material.celBands ?? 3)}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={2}
                              max={5}
                              step={1}
                              value={selectedNode.material.celBands ?? 3}
                              onChange={(e) =>
                                onUpdateMaterial(selectedNode.id, { celBands: Number(e.target.value) })
                              }
                              className="w-full accent-sky-400"
                            />
                          </div>
                          <div className="space-y-0.5">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-400">Rim Kartun</span>
                              <span className="font-mono text-sky-200">
                                {(selectedNode.material.celRim ?? 0.55).toFixed(2)}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={1}
                              step={0.05}
                              value={selectedNode.material.celRim ?? 0.55}
                              onChange={(e) =>
                                onUpdateMaterial(selectedNode.id, { celRim: Number(e.target.value) })
                              }
                              className="w-full accent-sky-400"
                            />
                          </div>
                        </div>
                      )}

                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-400">Garis Tepi Tinta (Outline)</span>
                          <span className="font-mono text-slate-200">
                            {(selectedNode.material.outlineWidth ?? 0).toFixed(3)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.08}
                          step={0.002}
                          value={selectedNode.material.outlineWidth ?? 0}
                          onChange={(e) =>
                            onUpdateMaterial(selectedNode.id, { outlineWidth: Number(e.target.value) })
                          }
                          className="w-full accent-sky-400"
                        />
                      </div>

                      {(selectedNode.material.outlineWidth ?? 0) > 0 && (
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">Warna Garis Tepi</span>
                          <input
                            type="color"
                            value={selectedNode.material.outlineColor ?? '#111827'}
                            onChange={(e) =>
                              onUpdateMaterial(selectedNode.id, { outlineColor: e.target.value })
                            }
                            className="w-8 h-6 rounded bg-transparent cursor-pointer"
                          />
                        </div>
                      )}
                    </div>

                    {selectedNode.material.emissiveIntensity > 0 && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Warna Emissive</span>
                        <input
                          type="color"
                          value={selectedNode.material.emissive}
                          onChange={(e) => onUpdateMaterial(selectedNode.id, { emissive: e.target.value })}
                          className="w-8 h-6 rounded bg-transparent cursor-pointer"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <input
                          type="checkbox"
                          checked={selectedNode.material.wireframe}
                          onChange={(e) => onUpdateMaterial(selectedNode.id, { wireframe: e.target.checked })}
                        />
                        Wireframe
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <input
                          type="checkbox"
                          checked={selectedNode.material.flatShading}
                          onChange={(e) => onUpdateMaterial(selectedNode.id, { flatShading: e.target.checked })}
                        />
                        Flat Shading
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <input
                          type="checkbox"
                          checked={selectedNode.material.doubleSided}
                          onChange={(e) => onUpdateMaterial(selectedNode.id, { doubleSided: e.target.checked })}
                        />
                        Double-Sided
                      </label>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {tab === 'blender' && (
          <div className="space-y-3.5">
            {/* Quick Starter Base Mesh Creator */}
            <div className="p-2.5 rounded-lg bg-[#171c28] border border-amber-500/25 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-amber-200">Buat Model 3D Manual Baru</span>
                <span className="text-[10px] text-slate-400">Langsung Edit</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {MANUAL_STARTERS.map((s) => (
                  <button
                    key={s.kind}
                    type="button"
                    onClick={() => onQuickCreateManualMesh(s.kind)}
                    className="py-1.5 px-2 rounded bg-[#212838] hover:bg-amber-500/20 hover:text-amber-200 border border-white/10 text-[11px] text-slate-200 transition-colors"
                  >
                    + {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Blender Workspace Mode Switch */}
            <div className="p-2.5 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">Mode Modeling</span>
                {selectedNode && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={onUndoGeo}
                      title="Undo Geometri (Ctrl+Z)"
                      className="p-1 rounded bg-[#0f131b] hover:bg-white/10 text-slate-300 border border-white/10"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onRedoGeo}
                      title="Redo Geometri (Ctrl+Y)"
                      className="p-1 rounded bg-[#0f131b] hover:bg-white/10 text-slate-300 border border-white/10"
                    >
                      <Redo2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => onChangeStudioMode('animate')}
                  className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded border text-[10px] font-medium transition-colors ${
                    studioMode === 'animate'
                      ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                      : 'bg-[#0f131b] border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Move className="w-3.5 h-3.5" />
                  Object
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStudioMode('model_edit')}
                  className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded border text-[10px] font-medium transition-colors ${
                    studioMode === 'model_edit'
                      ? 'bg-sky-500/20 border-sky-500 text-sky-200'
                      : 'bg-[#0f131b] border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                  Edit Mesh
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStudioMode('sculpt')}
                  className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded border text-[10px] font-medium transition-colors ${
                    studioMode === 'sculpt'
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-200'
                      : 'bg-[#0f131b] border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Paintbrush className="w-3.5 h-3.5" />
                  Sculpt
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStudioMode('poly_draw')}
                  className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded border text-[10px] font-medium transition-colors ${
                    studioMode === 'poly_draw'
                      ? 'bg-violet-500/20 border-violet-400 text-violet-200'
                      : 'bg-[#0f131b] border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Poly-Pen
                </button>
              </div>
              {onOpenUvEditor && (
                <button
                  type="button"
                  onClick={onOpenUvEditor}
                  className={`w-full py-1.5 px-2.5 rounded border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    uvEditorOpen
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-[#0f131b] hover:bg-amber-500/15 border-amber-500/35 text-amber-300'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  {uvEditorOpen ? 'Tutup UV Editor' : 'Buka UV Editor'}
                </button>
              )}

              {/* Edit Mode: Vertex / Edge / Face */}
              {studioMode === 'model_edit' && (
                <div className="pt-2 space-y-2.5 border-t border-white/10 text-[11px]">
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        ['vertex', 'Vertex'],
                        ['edge', 'Rusuk (Edge)'],
                        ['face', 'Bidang (Face)'],
                      ] as const
                    ).map(([sub, lbl]) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => onChangeEditSubMode(sub)}
                        className={`py-1 rounded border text-[11px] font-medium transition-colors ${
                          editSubMode === sub
                            ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                            : 'bg-[#0f131b] border-white/10 text-slate-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  {/* Selection toggles */}
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {editSubMode === 'face' && (
                      <label className="flex items-center gap-1 text-slate-300">
                        <input type="checkbox" checked={selectQuad} onChange={onToggleSelectQuad} />
                        Pilih Quad
                      </label>
                    )}
                    <label className="flex items-center gap-1 text-slate-300">
                      <input type="checkbox" checked={mirrorX} onChange={onToggleMirrorX} />
                      Mirror X
                    </label>
                    <label className="flex items-center gap-1 text-slate-300">
                      <input type="checkbox" checked={snapGrid} onChange={onToggleSnapGrid} />
                      Snap 0.1
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-slate-400">
                      {editSubMode === 'face'
                        ? `${selectedFaceIndices.length} face dipilih`
                        : `${selectedVertexIds.length} titik dipilih`}
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={onSelectAllSubElements}
                        className="px-2 py-0.5 rounded bg-[#0f131b] border border-white/10 text-slate-300 hover:text-white"
                      >
                        Semua
                      </button>
                      <button
                        type="button"
                        onClick={onClearSubSelection}
                        className="px-2 py-0.5 rounded bg-[#0f131b] border border-white/10 text-slate-300 hover:text-white"
                      >
                        Batal
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Falloff Halus</span>
                    <input
                      type="range"
                      min="0"
                      max="1.5"
                      step="0.05"
                      value={proportionalRadius}
                      onChange={(e) => onChangeProportionalRadius(Number(e.target.value))}
                      className="w-24"
                    />
                    <span className="font-mono text-slate-200 w-8 text-right">{proportionalRadius.toFixed(2)}</span>
                  </div>

                  {/* Vertex Operations */}
                  {editSubMode === 'vertex' && (
                    <div className="p-2 rounded bg-[#0f131b] border border-sky-500/20 space-y-1.5">
                      <div className="text-[10px] font-medium text-slate-300">Operasi Vertex</div>
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          disabled={selectedVertexIds.length === 0}
                          onClick={() => onMeshOp('dissolve_vertices')}
                          title="Hapus vertex sambil menyambung kembali bidang di sekitarnya"
                          className="py-1.5 px-2 rounded bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold"
                        >
                          Dissolve Vertex
                        </button>
                        <button
                          type="button"
                          disabled={selectedVertexIds.length === 0}
                          onClick={() => onMeshOp('delete_vertices')}
                          title="Hapus vertex beserta face yang terhubung (Del / X)"
                          className="py-1.5 px-2 rounded bg-rose-500/20 hover:bg-rose-500/35 disabled:opacity-40 text-rose-300 border border-rose-500/30 font-medium"
                        >
                          Hapus Vertex
                        </button>
                        <button
                          type="button"
                          disabled={selectedVertexIds.length < 2}
                          onClick={() => onMeshOp('merge_vertices')}
                          title="Gabungkan 2+ vertex terpilih menjadi satu titik tengah"
                          className="col-span-2 py-1 px-2 rounded bg-[#1d2433] hover:bg-[#273145] disabled:opacity-40 text-slate-200 border border-white/10"
                        >
                          Gabung Vertex ke Tengah (Merge)
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Edge Operations */}
                  {editSubMode === 'edge' && (
                    <div className="p-2 rounded bg-[#0f131b] border border-sky-500/20 space-y-1.5">
                      <div className="text-[10px] font-medium text-slate-300">Operasi Rusuk (Edge)</div>
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          disabled={selectedVertexIds.length < 2}
                          onClick={() => onMeshOp('collapse_edges')}
                          title="Ciutkan & lebur rusuk terpilih tanpa meninggalkan lubang"
                          className="py-1.5 px-2 rounded bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold"
                        >
                          Collapse Rusuk
                        </button>
                        <button
                          type="button"
                          disabled={selectedVertexIds.length < 2}
                          onClick={() => onMeshOp('delete_edges')}
                          title="Hapus rusuk beserta face yang berbagi rusuk ini (Del / X)"
                          className="py-1.5 px-2 rounded bg-rose-500/20 hover:bg-rose-500/35 disabled:opacity-40 text-rose-300 border border-rose-500/30 font-medium"
                        >
                          Hapus Rusuk
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Face Operations */}
                  {editSubMode === 'face' && (
                    <div className="p-2 rounded bg-[#0f131b] border border-sky-500/20 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Jarak Extrude</span>
                        <input
                          type="range"
                          min="-0.5"
                          max="1.2"
                          step="0.05"
                          value={extrudeDist}
                          onChange={(e) => onChangeExtrudeDist(Number(e.target.value))}
                          className="w-24"
                        />
                        <span className="font-mono text-slate-200 w-9 text-right">{extrudeDist.toFixed(2)}</span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Rasio Inset</span>
                        <input
                          type="range"
                          min="0.08"
                          max="0.75"
                          step="0.02"
                          value={insetRatio}
                          onChange={(e) => onChangeInsetRatio(Number(e.target.value))}
                          className="w-24"
                        />
                        <span className="font-mono text-slate-200 w-9 text-right">{insetRatio.toFixed(2)}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-1 pt-0.5">
                        <button
                          type="button"
                          disabled={selectedFaceIndices.length === 0}
                          onClick={() => onMeshOp('extrude_face')}
                          className="py-1.5 px-2 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-semibold"
                        >
                          Extrude (E)
                        </button>
                        <button
                          type="button"
                          disabled={selectedFaceIndices.length === 0}
                          onClick={() => onMeshOp('inset_face')}
                          className="py-1.5 px-2 rounded bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold"
                        >
                          Inset Face
                        </button>
                        <button
                          type="button"
                          disabled={selectedFaceIndices.length === 0}
                          onClick={() => onMeshOp('poke_face')}
                          className="py-1 px-2 rounded bg-[#1d2433] hover:bg-[#273145] disabled:opacity-40 text-slate-200 border border-white/10"
                        >
                          Poke / Runcing
                        </button>
                        <button
                          type="button"
                          disabled={selectedFaceIndices.length === 0}
                          onClick={() => onMeshOp('subdivide_faces')}
                          className="py-1 px-2 rounded bg-[#1d2433] hover:bg-[#273145] disabled:opacity-40 text-slate-200 border border-white/10"
                        >
                          Split Face ×4
                        </button>
                        <button
                          type="button"
                          onClick={() => onMeshOp('flip_normals')}
                          className="py-1 px-2 rounded bg-[#1d2433] hover:bg-[#273145] text-slate-200 border border-white/10"
                        >
                          Balik Normal
                        </button>
                        <button
                          type="button"
                          disabled={selectedFaceIndices.length === 0}
                          onClick={() => onMeshOp('delete_face')}
                          className="py-1 px-2 rounded bg-rose-500/20 hover:bg-rose-500/35 disabled:opacity-40 text-rose-300 border border-rose-500/30"
                        >
                          Hapus Face
                        </button>
                      </div>
                    </div>
                  )}

                  <p className="text-[10px] text-slate-400 leading-relaxed">
                    Tips: Tahan <span className="text-slate-200">Shift+Klik</span> untuk pilih banyak · Tekan{' '}
                    <span className="text-slate-200">G / R / S</span> untuk Geser / Putar / Skala ·{' '}
                    <span className="text-slate-200">Del / X</span> untuk hapus elemen terpilih.
                  </p>
                </div>
              )}

              {/* Sculpt Mode */}
              {studioMode === 'sculpt' && (
                <div className="pt-2 space-y-2 border-t border-white/10 text-[11px]">
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        ['grab', 'Grab'],
                        ['inflate', 'Inflate'],
                        ['clay', 'Clay'],
                        ['carve', 'Carve'],
                        ['crease', 'Crease'],
                        ['pinch', 'Pinch'],
                        ['flatten', 'Flatten'],
                        ['smooth', 'Smooth'],
                      ] as const
                    ).map(([b, label]) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => onChangeSculptBrush(b)}
                        className={`py-1 rounded border text-[10px] font-medium ${
                          sculptBrush === b
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                            : 'bg-[#0f131b] border-white/10 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-col gap-1">
                    {onToggleSculptDyntopo && (
                      <label className="flex items-center gap-1.5 text-amber-200 font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sculptDyntopo}
                          onChange={onToggleSculptDyntopo}
                          className="accent-amber-400"
                        />
                        Dyntopo (Auto-Detail Poligon di Area Kuas)
                      </label>
                    )}
                    <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                      <input type="checkbox" checked={mirrorX} onChange={onToggleMirrorX} />
                      Simetri Mirror X saat memahat
                    </label>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Radius Kuas</span>
                    <input
                      type="range"
                      min="0.1"
                      max="1.5"
                      step="0.05"
                      value={sculptRadius}
                      onChange={(e) => onChangeSculptRadius(Number(e.target.value))}
                      className="w-24"
                    />
                    <span className="font-mono">{sculptRadius.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Kekuatan</span>
                    <input
                      type="range"
                      min="0.01"
                      max="0.2"
                      step="0.01"
                      value={sculptStrength}
                      onChange={(e) => onChangeSculptStrength(Number(e.target.value))}
                      className="w-24"
                    />
                    <span className="font-mono">{sculptStrength.toFixed(2)}</span>
                  </div>
                </div>
              )}

              {/* Poly-Pen 3D Plotting Mode */}
              {studioMode === 'poly_draw' && (
                <div className="pt-2 space-y-2 border-t border-white/10 text-[11px]">
                  <p className="text-violet-300">
                    Klik di viewport untuk menanam titik 3D ({polyDrawPoints.length} titik).
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        ['tube', 'Pipa Kurva 3D'],
                        ['wall', 'Dinding / Ribbon'],
                        ['polygon', 'Pelat Poligon 3D'],
                        ['lathe', 'Putar / Lathe'],
                      ] as const
                    ).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onChangePolyOutput(m)}
                        className={`py-1 px-2 rounded border text-[10px] font-medium ${
                          polyDrawOutput === m
                            ? 'bg-violet-500/25 border-violet-400 text-violet-200'
                            : 'bg-[#0f131b] border-white/10 text-slate-400'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Tinggi Bidang Y</span>
                    <input
                      type="range"
                      min="0"
                      max="4"
                      step="0.1"
                      value={polyDrawElevation}
                      onChange={(e) => onChangePolyElevation(Number(e.target.value))}
                      className="w-24"
                    />
                    <span className="font-mono text-slate-200">{polyDrawElevation.toFixed(1)}m</span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Tebal / Radius</span>
                    <input
                      type="range"
                      min="0.05"
                      max="0.8"
                      step="0.05"
                      value={polyDrawParam}
                      onChange={(e) => onChangePolyParam(Number(e.target.value))}
                      className="w-24"
                    />
                    <span className="font-mono text-slate-200">{polyDrawParam.toFixed(2)}</span>
                  </div>

                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={onUndoPolyPoint}
                      disabled={polyDrawPoints.length === 0}
                      className="flex-1 py-1 rounded bg-[#0f131b] border border-white/10 text-slate-300 disabled:opacity-40"
                    >
                      Hapus Titik Terakhir
                    </button>
                    <button
                      type="button"
                      onClick={onClearPolyPoints}
                      disabled={polyDrawPoints.length === 0}
                      className="px-2 py-1 rounded bg-[#0f131b] border border-white/10 text-rose-300 disabled:opacity-40"
                    >
                      Reset
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={polyDrawPoints.length < 2}
                    onClick={onCommitPolyDraw}
                    className="w-full py-1.5 rounded bg-violet-500 hover:bg-violet-400 disabled:opacity-40 text-slate-950 font-semibold"
                  >
                    Bangun Jadi Objek 3D
                  </button>
                </div>
              )}
            </div>

            {/* Mesh Modifiers & Deformers + Join */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Modifier & Rakitan Mesh
              </div>
              {!selectedNode ? (
                <p className="text-[11px] text-slate-400">Pilih objek mesh terlebih dahulu untuk memodifikasi geometri.</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onMeshOp('subdivide_smooth')}
                      title="Subdivide ×4 + relaksasi halus agar bentuk organik/hidung/wajah membulat mulus"
                      className="py-1.5 px-2 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 font-medium"
                    >
                      Subdiv Halus
                    </button>
                    <button
                      type="button"
                      onClick={() => onMeshOp('subdivide_local')}
                      title="Tambahkan poligon hanya di area face terpilih (atau pusat) tanpa memperberat seluruh mesh"
                      className="py-1.5 px-2 rounded bg-[#212838] hover:bg-[#2a3347] border border-white/10 text-slate-200"
                    >
                      Subdiv Lokal
                    </button>
                    <button
                      type="button"
                      onClick={() => onMeshOp('subdivide')}
                      className="py-1.5 px-2 rounded bg-[#212838] hover:bg-[#2a3347] border border-white/10 text-slate-200"
                    >
                      Subdivide (×4)
                    </button>
                    <button
                      type="button"
                      onClick={() => onMeshOp('smooth')}
                      className="py-1.5 px-2 rounded bg-[#212838] hover:bg-[#2a3347] border border-white/10 text-slate-200"
                    >
                      Smooth Mesh
                    </button>
                    <div className="col-span-2 grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => onMeshOp('loop_cut_x')}
                        title="Potong cincin edge pada sumbu X (vertikal kiri-kanan)"
                        className="py-1 px-1.5 rounded bg-[#212838] hover:bg-sky-500/20 border border-white/10 text-[10px] text-slate-200"
                      >
                        Loop Cut X
                      </button>
                      <button
                        type="button"
                        onClick={() => onMeshOp('loop_cut_y')}
                        title="Potong cincin edge pada sumbu Y (horizontal atas-bawah)"
                        className="py-1 px-1.5 rounded bg-[#212838] hover:bg-sky-500/20 border border-white/10 text-[10px] text-slate-200"
                      >
                        Loop Cut Y
                      </button>
                      <button
                        type="button"
                        onClick={() => onMeshOp('loop_cut_z')}
                        title="Potong cincin edge pada sumbu Z (kedalaman depan-belakang)"
                        className="py-1 px-1.5 rounded bg-[#212838] hover:bg-sky-500/20 border border-white/10 text-[10px] text-slate-200"
                      >
                        Loop Cut Z
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onMeshOp('solidify')}
                      className="py-1.5 px-2 rounded bg-[#212838] hover:bg-[#2a3347] border border-white/10 text-slate-200"
                    >
                      Solidify (Tebal)
                    </button>
                    <button
                      type="button"
                      onClick={() => onMeshOp('mirror_x')}
                      className="py-1.5 px-2 rounded bg-[#212838] hover:bg-[#2a3347] border border-white/10 text-slate-200"
                    >
                      Mirror Simetri X
                    </button>
                    <button
                      type="button"
                      onClick={() => onMeshOp('bevel')}
                      className="py-1.5 px-2 rounded bg-[#212838] hover:bg-[#2a3347] border border-white/10 text-slate-200"
                    >
                      Bevel / Chamfer
                    </button>
                    <button
                      type="button"
                      onClick={() => onMeshOp('bend')}
                      className="py-1.5 px-2 rounded bg-[#212838] hover:bg-[#2a3347] border border-white/10 text-slate-200"
                    >
                      Bend Lengkung
                    </button>
                    <button
                      type="button"
                      onClick={() => onMeshOp('twist')}
                      className="py-1.5 px-2 rounded bg-[#212838] hover:bg-[#2a3347] border border-white/10 text-slate-200"
                    >
                      Twist Putar
                    </button>
                    <button
                      type="button"
                      onClick={() => onMeshOp('taper')}
                      className="py-1.5 px-2 rounded bg-[#212838] hover:bg-[#2a3347] border border-white/10 text-slate-200"
                    >
                      Taper Kerucut
                    </button>
                    <button
                      type="button"
                      onClick={() => onMeshOp('noise')}
                      className="py-1.5 px-2 rounded bg-[#212838] hover:bg-[#2a3347] border border-white/10 text-slate-200"
                    >
                      Displace Noise
                    </button>
                    <button
                      type="button"
                      onClick={() => onMeshOp('center_pivot')}
                      title="Pindahkan titik pivot ke dasar tengah objek tanpa menggeser posisi mesh"
                      className="py-1.5 px-2 rounded bg-[#212838] hover:bg-[#2a3347] border border-white/10 text-slate-200"
                    >
                      Ground Pivot
                    </button>
                  </div>

                  {(onFlattenModelMeshes || onSplitModelParts) &&
                    (selectedNode.kind === 'imported' || selectedNode.kind === 'realistic') && (
                      <div className="pt-2 border-t border-white/10 space-y-1.5">
                        <div className="text-[11px] text-slate-300 font-medium flex items-center gap-1.5">
                          <Combine className="w-3.5 h-3.5 text-amber-400" />
                          Kelola Bagian Model Multi-Part (GLB / FBX)
                        </div>
                        {onFlattenModelMeshes && (
                          <button
                            type="button"
                            onClick={() => onFlattenModelMeshes(selectedNode.id)}
                            className="w-full py-1.5 px-2.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 font-medium text-[11px] transition-colors"
                          >
                            Satukan Sub-Mesh untuk Edit &amp; Sculpt Penuh
                          </button>
                        )}
                        {onSplitModelParts && (
                          <button
                            type="button"
                            onClick={() => onSplitModelParts(selectedNode.id)}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 font-medium text-[11px] transition-colors"
                          >
                            <Scissors className="w-3.5 h-3.5" />
                            Pecah Bagian Jadi Objek Terpisah
                          </button>
                        )}
                        <p className="text-[10px] text-slate-400 leading-snug">
                          Satukan untuk edit mesh penuh, atau pecah agar tiap komponen GLB/FBX bisa digerakkan dan dianimasikan terpisah.
                        </p>
                      </div>
                    )}

                  {/* Join with another mesh */}
                  {joinCandidates.length > 0 && (
                    <div className="pt-2 border-t border-white/10 space-y-1.5">
                      <div className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Combine className="w-3 h-3 text-sky-400" />
                        Gabungkan dengan Objek Lain (Join)
                      </div>
                      <div className="flex gap-1">
                        <select
                          value={joinTargetId || joinCandidates[0]?.id || ''}
                          onChange={(e) => setJoinTargetId(e.target.value)}
                          className="flex-1 px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-200"
                        >
                          {joinCandidates.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const tgt = joinTargetId || joinCandidates[0]?.id;
                            if (tgt) {
                              onJoinNodeWith(tgt);
                              setJoinTargetId('');
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-[11px] whitespace-nowrap"
                        >
                          Gabung
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Export Model */}
                  <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-1.5">
                    <span className="text-[11px] text-slate-400">Export Model:</span>
                    <div className="flex gap-1">
                      {(['glb', 'obj', 'stl'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => onExportSelected(fmt)}
                          className="flex items-center gap-1 px-2 py-1 rounded bg-[#0d1017] hover:bg-amber-500/20 border border-white/10 text-[11px] uppercase font-mono text-slate-200"
                        >
                          <Download className="w-3 h-3" />
                          {fmt}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* 2D Sketch to 2D/3D Modeler */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-white/10">
              <SketchPad2D onGenerate={onGenerateSketchModel} />
            </div>
          </div>
        )}

        {tab === 'lighting' && (
          <div className="space-y-3">
            {/* Mood & Sky Presets */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  Preset Atmosfer & Langit
                </span>
                <button
                  type="button"
                  onClick={() => onSelectEnvironmentPreset(environmentPreset)}
                  title="Reset ke nilai default preset ini"
                  className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-amber-300"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['daylight_world', 'Siang Cerah'],
                    ['sunset_world', 'Senja Emas'],
                    ['night_world', 'Malam Berbintang'],
                    ['studio_dark', 'Studio Gelap'],
                    ['studio_light', 'Studio Terang'],
                  ] as Array<[EnvironmentPreset, string]>
                ).map(([pid, label]) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => onSelectEnvironmentPreset(pid)}
                    className={`px-2 py-1.5 rounded text-[11px] font-medium border transition-colors ${
                      environmentPreset === pid
                        ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                        : 'bg-[#0e121a] border-white/10 text-slate-300 hover:bg-white/5'
                    } ${pid === 'studio_light' ? 'col-span-2' : ''}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Add Lights & Scene Lights List */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
              <div className="font-semibold text-slate-200">Tambah Sumber Lampu</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['point_light', 'Point Light'],
                    ['spot_light', 'Spot Light'],
                    ['directional_light', 'Sun / Directional'],
                    ['area_light', 'Softbox Area'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      onAddLight(key);
                      setTab('properties');
                    }}
                    className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-[#0e121a] hover:bg-amber-500/20 border border-white/10 text-[11px] text-slate-200"
                  >
                    <Plus className="w-3 h-3 text-amber-400" />
                    {label}
                  </button>
                ))}
              </div>

              {nodes.some((n) => n.kind === 'light') && (
                <div className="pt-2 border-t border-white/10 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Lampu di Scene
                  </div>
                  {nodes
                    .filter((n) => n.kind === 'light')
                    .map((ln) => (
                      <button
                        key={ln.id}
                        type="button"
                        onClick={() => {
                          onSelectNode(ln.id);
                          setTab('properties');
                        }}
                        className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-[11px] border ${
                          selectedNode?.id === ln.id
                            ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                            : 'bg-[#0e121a] border-white/5 text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        <span className="truncate">{ln.name}</span>
                        <span
                          className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: ln.lightColor || '#fff4e0' }}
                        />
                      </button>
                    ))}
                </div>
              )}
            </div>

            {/* Sun / Key Light Controls */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">Matahari / Key Light</span>
                <input
                  type="color"
                  value={safeLighting.keyColor}
                  onChange={(e) => onUpdateLightingConfig({ keyColor: e.target.value })}
                  className="w-7 h-5 rounded bg-transparent cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Intensitas</span>
                  <span className="font-mono text-slate-200">
                    {safeLighting.keyIntensity.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="6"
                  step="0.05"
                  value={safeLighting.keyIntensity}
                  onChange={(e) =>
                    onUpdateLightingConfig({ keyIntensity: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Tinggi Matahari (Elevasi)</span>
                  <span className="font-mono text-slate-200">
                    {Math.round(safeLighting.sunElevation)}°
                  </span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="85"
                  step="1"
                  value={safeLighting.sunElevation}
                  onChange={(e) =>
                    onUpdateLightingConfig({ sunElevation: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Arah Cahaya (Azimuth)</span>
                  <span className="font-mono text-slate-200">
                    {Math.round(safeLighting.sunAzimuth)}°
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="360"
                  step="1"
                  value={safeLighting.sunAzimuth}
                  onChange={(e) =>
                    onUpdateLightingConfig({ sunAzimuth: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>

              <label className="flex items-center justify-between pt-1 cursor-pointer">
                <span className="text-slate-300">Bayangan Real-Time (Shadows)</span>
                <input
                  type="checkbox"
                  checked={safeLighting.shadowsEnabled}
                  onChange={(e) =>
                    onUpdateLightingConfig({ shadowsEnabled: e.target.checked })
                  }
                  className="accent-amber-500"
                />
              </label>
            </div>

            {/* Exposure & IBL Reflections */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
              <div className="font-semibold text-slate-200">Exposure & Pantulan IBL</div>
              <div className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Exposure (ACES Filmic)</span>
                  <span className="font-mono text-slate-200">
                    {safeLighting.exposure.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min="0.35"
                  max="2.2"
                  step="0.05"
                  value={safeLighting.exposure}
                  onChange={(e) => onUpdateLightingConfig({ exposure: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Refleksi Lingkungan (IBL)</span>
                  <span className="font-mono text-slate-200">
                    {safeLighting.envIntensity.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="2.2"
                  step="0.05"
                  value={safeLighting.envIntensity}
                  onChange={(e) =>
                    onUpdateLightingConfig({ envIntensity: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>
            </div>

            {/* Ambient Hemisphere & Rim Light */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
              <div className="font-semibold text-slate-200">Ambient Langit & Rim Light</div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Langit / Tanah</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    title="Warna Langit"
                    value={safeLighting.hemiSkyColor}
                    onChange={(e) => onUpdateLightingConfig({ hemiSkyColor: e.target.value })}
                    className="w-7 h-5 rounded bg-transparent cursor-pointer"
                  />
                  <input
                    type="color"
                    title="Warna Pantulan Tanah"
                    value={safeLighting.hemiGroundColor}
                    onChange={(e) => onUpdateLightingConfig({ hemiGroundColor: e.target.value })}
                    className="w-7 h-5 rounded bg-transparent cursor-pointer"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Intensitas Ambient</span>
                  <span className="font-mono text-slate-200">
                    {safeLighting.hemiIntensity.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="3"
                  step="0.05"
                  value={safeLighting.hemiIntensity}
                  onChange={(e) =>
                    onUpdateLightingConfig({ hemiIntensity: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>

              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Warna Rim / Back Light</span>
                  <input
                    type="color"
                    value={safeLighting.rimColor}
                    onChange={(e) => onUpdateLightingConfig({ rimColor: e.target.value })}
                    className="w-7 h-5 rounded bg-transparent cursor-pointer"
                  />
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Intensitas Rim</span>
                  <span className="font-mono text-slate-200">
                    {safeLighting.rimIntensity.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="3.5"
                  step="0.05"
                  value={safeLighting.rimIntensity}
                  onChange={(e) =>
                    onUpdateLightingConfig({ rimIntensity: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>
            </div>

            {/* Atmospheric Fog */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 font-semibold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={safeLighting.fogEnabled}
                    onChange={(e) => onUpdateLightingConfig({ fogEnabled: e.target.checked })}
                    className="accent-amber-500"
                  />
                  Kabut Atmosfer (Fog)
                </label>
                <input
                  type="color"
                  disabled={!safeLighting.fogEnabled}
                  value={safeLighting.fogColor}
                  onChange={(e) => onUpdateLightingConfig({ fogColor: e.target.value })}
                  className="w-7 h-5 rounded bg-transparent cursor-pointer disabled:opacity-40"
                />
              </div>
              {safeLighting.fogEnabled && (
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-400">
                    <span>Kepadatan Kabut</span>
                    <span className="font-mono text-slate-200">
                      {safeLighting.fogDensity.toFixed(4)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="0.04"
                    step="0.0005"
                    value={safeLighting.fogDensity}
                    onChange={(e) =>
                      onUpdateLightingConfig({ fogDensity: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
              )}
            </div>

            {/* Deterministic 3D Particles & Director Camera Shake */}
            {effectsConfig && onUpdateEffectsConfig && (
              <div className="p-3 rounded-lg bg-[#171c28] border border-sky-500/30 space-y-3">
                <div className="font-semibold text-sky-300 flex items-center justify-between">
                  <span>Efek Partikel & Camera Shake</span>
                  <span className="text-[10px] font-mono text-sky-400/80 uppercase">
                    {effectsConfig.particlePreset}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'none', label: 'Mati' },
                      { id: 'dust', label: 'Debu Emas' },
                      { id: 'rain', label: 'Hujan' },
                      { id: 'snow', label: 'Salju' },
                      { id: 'sparks', label: 'Percikan' },
                      { id: 'confetti', label: 'Konfeti' },
                      { id: 'bubbles', label: 'Gelembung' },
                      { id: 'smoke', label: 'Asap / Uap' },
                    ] as Array<{ id: ParticlePresetId; label: string }>
                  ).map((p) => {
                    const active = effectsConfig.particlePreset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onUpdateEffectsConfig({ particlePreset: p.id })}
                        className={`px-2 py-1.5 rounded text-[11px] font-medium border transition-colors ${
                          active
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                            : 'bg-[#0d1017] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                {effectsConfig.particlePreset !== 'none' && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-slate-400">
                      <span>Kepadatan Partikel</span>
                      <span className="font-mono text-slate-200">
                        {Math.round(effectsConfig.particleIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.2"
                      max="2.0"
                      step="0.1"
                      value={effectsConfig.particleIntensity}
                      onChange={(e) =>
                        onUpdateEffectsConfig({ particleIntensity: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>
                )}

                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="space-y-1">
                    <div className="flex justify-between text-slate-400">
                      <span>Getaran Kamera (Director)</span>
                      <span className="font-mono text-slate-200">
                        {Math.round(effectsConfig.cameraShake * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={effectsConfig.cameraShake}
                      onChange={(e) =>
                        onUpdateEffectsConfig({ cameraShake: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>
                  {effectsConfig.cameraShake > 0 && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-400">
                        <span>Kecepatan Getaran</span>
                        <span className="font-mono text-slate-200">
                          {effectsConfig.cameraShakeSpeed.toFixed(0)} Hz
                        </span>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="15"
                        step="1"
                        value={effectsConfig.cameraShakeSpeed}
                        onChange={(e) =>
                          onUpdateEffectsConfig({ cameraShakeSpeed: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </div>
                  )}
                </div>

                {/* Contact Shadow Lantai */}
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">Contact Shadow Lantai</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateEffectsConfig({ contactShadow: !effectsConfig.contactShadow })
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                        effectsConfig.contactShadow
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-[#0d1017] border-white/10 text-slate-400 hover:border-white/25'
                      }`}
                    >
                      {effectsConfig.contactShadow ? 'Aktif' : 'Mati'}
                    </button>
                  </div>
                  {effectsConfig.contactShadow && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-400">
                        <span>Kepekatan Bayangan</span>
                        <span className="font-mono text-slate-200">
                          {Math.round((effectsConfig.contactShadowOpacity ?? 0.42) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.1"
                        max="0.85"
                        step="0.05"
                        value={effectsConfig.contactShadowOpacity ?? 0.42}
                        onChange={(e) =>
                          onUpdateEffectsConfig({
                            contactShadowOpacity: Number(e.target.value),
                          })
                        }
                        className="w-full"
                      />
                    </div>
                  )}
                </div>

                {/* Cinematic Soft Focus / Vignette (DOF) */}
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">
                      Soft Focus / Vignette (DOF)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateEffectsConfig({ dofEnabled: !effectsConfig.dofEnabled })
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                        effectsConfig.dofEnabled
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-[#0d1017] border-white/10 text-slate-400 hover:border-white/25'
                      }`}
                    >
                      {effectsConfig.dofEnabled ? 'Aktif' : 'Mati'}
                    </button>
                  </div>
                  {effectsConfig.dofEnabled && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-400">
                        <span>Intensitas Sinematik</span>
                        <span className="font-mono text-slate-200">
                          {Math.round((effectsConfig.dofStrength ?? 0.45) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.1"
                        max="1"
                        step="0.05"
                        value={effectsConfig.dofStrength ?? 0.45}
                        onChange={(e) =>
                          onUpdateEffectsConfig({ dofStrength: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
