import React, { useMemo, useState } from 'react';
import { Network, Plus, RefreshCw, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_GEOMETRY_NODES_CONFIG,
  GeometryNodeArrayMode,
  GeometryNodeBaseShape,
  GeometryNodeNoiseType,
  GeometryNodesGraphConfig,
  SceneNodeMeta,
} from '../types/studio';
import {
  GEOMETRY_NODES_PRESETS,
  evaluateGeometryNodesGraph,
} from '../engine/geometryNodesEngine';
import * as THREE from 'three';

interface GeometryNodesPanelProps {
  open: boolean;
  onClose?: () => void;
  selectedNode: SceneNodeMeta | null;
  config?: GeometryNodesGraphConfig;
  onChangeConfig?: (cfg: GeometryNodesGraphConfig) => void;
  onApplyToSelectedMesh: (
    geo: THREE.BufferGeometry,
    label: string,
    cfg?: GeometryNodesGraphConfig,
    hasVertexColor?: boolean
  ) => void;
  onSpawnNewFromGeometry: (
    geo: THREE.BufferGeometry,
    name: string,
    cfg?: GeometryNodesGraphConfig,
    hasVertexColor?: boolean
  ) => void;
}

const BASE_SHAPES: Array<{ id: GeometryNodeBaseShape; label: string }> = [
  { id: 'cube', label: 'Kubus' },
  { id: 'sphere', label: 'Bola' },
  { id: 'cylinder', label: 'Silinder' },
  { id: 'cone', label: 'Kerucut' },
  { id: 'torus', label: 'Torus' },
  { id: 'plane', label: 'Bidang Plane' },
  { id: 'icosahedron', label: 'Icosphere' },
  { id: 'torus_knot', label: 'Torus Knot' },
  { id: 'terrain', label: 'Medan Terrain (FBM)' },
  { id: 'gear', label: 'Roda Gigi (Gear)' },
  { id: 'helix', label: 'Spiral Helix' },
  { id: 'crystal', label: 'Kristal Hex' },
  { id: 'arch', label: 'Gerbang Arch' },
];

const NOISE_TYPES: Array<{ id: GeometryNodeNoiseType; label: string }> = [
  { id: 'trig', label: 'Trig Wave' },
  { id: 'fbm', label: 'FBM Terrain' },
  { id: 'ridged', label: 'Ridged Mountain' },
  { id: 'voronoi', label: 'Voronoi Cellular' },
];

const ARRAY_MODES: Array<{ id: GeometryNodeArrayMode; label: string }> = [
  { id: 'radial', label: 'Radial Orbit' },
  { id: 'linear', label: 'Baris Linear' },
  { id: 'grid', label: 'Grid 2D/3D' },
  { id: 'spiral', label: 'Spiral Tangga' },
  { id: 'phyllotaxis', label: 'Phyllotaxis Emas' },
];

export const GeometryNodesPanel: React.FC<GeometryNodesPanelProps> = ({
  open,
  onClose,
  selectedNode,
  config: controlledConfig,
  onChangeConfig,
  onApplyToSelectedMesh,
  onSpawnNewFromGeometry,
}) => {
  const [internalConfig, setInternalConfig] = useState<GeometryNodesGraphConfig>(() => ({
    ...DEFAULT_GEOMETRY_NODES_CONFIG,
  }));
  const config = controlledConfig ?? internalConfig;
  const setConfig = (next: GeometryNodesGraphConfig) => {
    setInternalConfig(next);
    onChangeConfig?.(next);
  };
  const [liveSync, setLiveSync] = useState(true);

  const canUpdateSelected = Boolean(
    selectedNode &&
      selectedNode.kind !== 'camera' &&
      selectedNode.kind !== 'light' &&
      selectedNode.kind !== 'group'
  );

  const stats = useMemo(() => {
    if (!open) return { tris: 0, verts: 0, hasVertexColor: false };
    const res = evaluateGeometryNodesGraph(config);
    const out = {
      tris: res.triangleCount,
      verts: res.vertexCount,
      hasVertexColor: res.hasVertexColor,
    };
    res.geometry.dispose();
    return out;
  }, [open, config]);

  if (!open) return null;

  const updateConfig = (patch: Partial<GeometryNodesGraphConfig>) => {
    const next = { ...config, ...patch };
    setConfig(next);
    if (liveSync && canUpdateSelected) {
      const res = evaluateGeometryNodesGraph(next);
      onApplyToSelectedMesh(res.geometry, 'Geometry Nodes', next, res.hasVertexColor);
    }
  };

  const applyPreset = (presetConfig: GeometryNodesGraphConfig, label: string) => {
    const next = { ...DEFAULT_GEOMETRY_NODES_CONFIG, ...presetConfig };
    setConfig(next);
    const res = evaluateGeometryNodesGraph(next);
    if (canUpdateSelected) {
      onApplyToSelectedMesh(res.geometry, label, next, res.hasVertexColor);
    } else {
      onSpawnNewFromGeometry(res.geometry, label, next, res.hasVertexColor);
    }
  };

  const noiseType = config.noiseType ?? 'trig';
  const noiseSeed = config.noiseSeed ?? 1337;
  const bendAxis = config.bendAxis ?? 'z';
  const waveEnabled = Boolean(config.waveEnabled);
  const waveAmp = config.waveAmp ?? 0.14;
  const waveFreq = config.waveFreq ?? 2.4;
  const waveAxis = config.waveAxis ?? 'x';
  const spherifyEnabled = Boolean(config.spherifyEnabled);
  const spherifyAmount = config.spherifyAmount ?? 0.35;
  const arrayMode = config.arrayMode ?? 'radial';
  const arraySpacing = config.arraySpacing ?? 1.1;
  const arrayGridCols = config.arrayGridCols ?? 3;
  const arrayHeightStep = config.arrayHeightStep ?? 0;
  const arrayJitter = config.arrayJitter ?? 0;
  const arraySeed = config.arraySeed ?? 42;
  const vertexGradientEnabled = Boolean(config.vertexGradientEnabled);
  const gradientColorLow = config.gradientColorLow ?? '#1e293b';
  const gradientColorHigh = config.gradientColorHigh ?? '#38bdf8';

  return (
    <section
      aria-label="Geometry Nodes Editor"
      className="h-[325px] shrink-0 bg-[#0e121a] border-t border-white/10 flex flex-col z-10 overflow-hidden"
    >
      {/* Top Bar */}
      <div className="h-9 px-3.5 bg-[#151a25] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Network className="w-4 h-4 text-teal-300 shrink-0" />
          <span className="text-xs font-bold text-slate-100 whitespace-nowrap">
            Geometry Nodes (Full Prosedural)
          </span>
          <span className="text-[10px] font-mono text-teal-300/90 hidden sm:inline">
            {stats.tris.toLocaleString()} tris · {stats.verts.toLocaleString()} verts
            {stats.hasVertexColor ? ' · VertexColor' : ''}
          </span>
        </div>

        {/* Presets */}
        <div className="flex items-center gap-1 overflow-x-auto">
          {GEOMETRY_NODES_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.description}
              onClick={() => applyPreset(p.config, p.name)}
              className="px-2 py-0.5 rounded bg-[#0d1017] hover:bg-teal-500/20 border border-white/10 hover:border-teal-400/50 text-[10px] text-slate-200 whitespace-nowrap"
            >
              {p.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label className="flex items-center gap-1 text-[10px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={liveSync}
              onChange={(e) => setLiveSync(e.target.checked)}
              className="accent-teal-400"
            />
            Live Update
          </label>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Tutup Geometry Nodes"
              className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Node Network Canvas */}
      <div
        className="flex-1 overflow-x-auto overflow-y-auto p-3"
        style={{
          backgroundImage:
            'radial-gradient(rgba(45, 212, 191, 0.16) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        <div className="min-w-[1580px] flex items-start gap-2 mx-auto">
          {/* Node 1: Base Procedural Primitive */}
          <div className="w-44 rounded-lg bg-[#161c28] border border-emerald-500/45 shadow-lg overflow-hidden shrink-0">
            <div className="px-2.5 py-1.5 bg-emerald-500/20 border-b border-emerald-500/30 flex items-center justify-between">
              <span className="text-[11px] font-bold text-emerald-200">Mesh Generator</span>
              <span className="w-2.5 h-2.5 rounded-full bg-teal-400 border border-slate-900" />
            </div>
            <div className="p-2.5 space-y-2 text-[10px]">
              <select
                value={config.baseShape}
                onChange={(e) =>
                  updateConfig({ baseShape: e.target.value as GeometryNodeBaseShape })
                }
                className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-slate-200"
              >
                {BASE_SHAPES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span>Detail / Segmen</span>
                  <span className="font-mono text-emerald-300">{config.shapeDetail ?? 3}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  step={1}
                  value={config.shapeDetail ?? 3}
                  onChange={(e) => updateConfig({ shapeDetail: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </label>
              <label className="flex items-center justify-between text-slate-300 cursor-pointer pt-0.5">
                <span>Subdivide</span>
                <input
                  type="checkbox"
                  checked={config.subdivideEnabled}
                  onChange={(e) => updateConfig({ subdivideEnabled: e.target.checked })}
                  className="accent-teal-400"
                />
              </label>
              {config.subdivideEnabled && (
                <div className="grid grid-cols-2 gap-1">
                  {([1, 2] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => updateConfig({ subdivideLevel: lvl })}
                      className={`py-0.5 rounded border text-[10px] ${
                        config.subdivideLevel === lvl
                          ? 'bg-teal-500/25 border-teal-400 text-teal-200 font-semibold'
                          : 'bg-[#0d1017] border-white/10 text-slate-400'
                      }`}
                    >
                      Level {lvl}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <svg width="18" height="24" className="shrink-0 overflow-visible mt-8">
            <path d="M 0 12 L 18 12" stroke="#2dd4bf" strokeWidth="2.5" />
          </svg>

          {/* Node 2: Procedural Noise Displace */}
          <div
            className={`w-48 rounded-lg bg-[#161c28] border shadow-lg overflow-hidden shrink-0 ${
              config.noiseEnabled ? 'border-teal-500/50' : 'border-white/10 opacity-75'
            }`}
          >
            <div className="px-2.5 py-1.5 bg-teal-500/20 border-b border-teal-500/30 flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-[11px] font-bold text-teal-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.noiseEnabled}
                  onChange={(e) => updateConfig({ noiseEnabled: e.target.checked })}
                  className="accent-teal-400"
                />
                Procedural Noise
              </label>
            </div>
            <div className="p-2.5 space-y-1.5 text-[10px]">
              <select
                value={noiseType}
                onChange={(e) =>
                  updateConfig({
                    noiseEnabled: true,
                    noiseType: e.target.value as GeometryNodeNoiseType,
                  })
                }
                className="w-full px-1.5 py-1 rounded bg-[#0d1017] border border-white/10 text-slate-200"
              >
                {NOISE_TYPES.map((nt) => (
                  <option key={nt.id} value={nt.id}>
                    {nt.label}
                  </option>
                ))}
              </select>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span>Amplitudo</span>
                  <span className="font-mono text-teal-300">{config.noiseAmp.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.85}
                  step={0.01}
                  value={config.noiseAmp}
                  onChange={(e) =>
                    updateConfig({ noiseEnabled: true, noiseAmp: Number(e.target.value) })
                  }
                  className="w-full accent-teal-400"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span>Frekuensi</span>
                  <span className="font-mono text-teal-300">{config.noiseFreq.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={8}
                  step={0.2}
                  value={config.noiseFreq}
                  onChange={(e) =>
                    updateConfig({ noiseEnabled: true, noiseFreq: Number(e.target.value) })
                  }
                  className="w-full accent-teal-400"
                />
              </label>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Seed</span>
                <input
                  type="number"
                  min={1}
                  max={99999}
                  value={noiseSeed}
                  onChange={(e) =>
                    updateConfig({
                      noiseEnabled: true,
                      noiseSeed: Math.max(1, Number(e.target.value) || 1337),
                    })
                  }
                  className="w-20 px-1.5 py-0.5 rounded bg-[#0d1017] border border-white/10 text-teal-300 font-mono text-right"
                />
              </div>
            </div>
          </div>

          <svg width="18" height="24" className="shrink-0 overflow-visible mt-8">
            <path d="M 0 12 L 18 12" stroke="#2dd4bf" strokeWidth="2.5" />
          </svg>

          {/* Node 3: Simple Deform (Twist / Taper / Bend) */}
          <div className="w-52 rounded-lg bg-[#161c28] border border-sky-500/45 shadow-lg overflow-hidden shrink-0">
            <div className="px-2.5 py-1.5 bg-sky-500/20 border-b border-sky-500/30 text-[11px] font-bold text-sky-200">
              Deform (Twist · Taper · Bend)
            </div>
            <div className="p-2.5 space-y-1.5 text-[10px]">
              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-slate-300">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.twistEnabled}
                      onChange={(e) => updateConfig({ twistEnabled: e.target.checked })}
                      className="accent-sky-400"
                    />
                    Twist
                  </label>
                  <span className="font-mono text-sky-300">{config.twistAngle}°</span>
                </div>
                <input
                  type="range"
                  min={-360}
                  max={360}
                  step={5}
                  value={config.twistAngle}
                  onChange={(e) =>
                    updateConfig({ twistEnabled: true, twistAngle: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-slate-300">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.taperEnabled}
                      onChange={(e) => updateConfig({ taperEnabled: e.target.checked })}
                      className="accent-sky-400"
                    />
                    Taper
                  </label>
                  <span className="font-mono text-sky-300">{config.taperAmount.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={-0.6}
                  max={0.9}
                  step={0.05}
                  value={config.taperAmount}
                  onChange={(e) =>
                    updateConfig({ taperEnabled: true, taperAmount: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-slate-300">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.bendEnabled}
                      onChange={(e) => updateConfig({ bendEnabled: e.target.checked })}
                      className="accent-sky-400"
                    />
                    Bend
                  </label>
                  <div className="flex items-center gap-1">
                    {(['x', 'z'] as const).map((ax) => (
                      <button
                        key={ax}
                        type="button"
                        onClick={() => updateConfig({ bendEnabled: true, bendAxis: ax })}
                        className={`px-1 rounded text-[9px] uppercase ${
                          bendAxis === ax
                            ? 'bg-sky-500/30 text-sky-200 border border-sky-400/50'
                            : 'bg-[#0d1017] text-slate-400 border border-white/10'
                        }`}
                      >
                        {ax}
                      </button>
                    ))}
                    <span className="font-mono text-sky-300">{config.bendAngle}°</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={-150}
                  max={150}
                  step={5}
                  value={config.bendAngle}
                  onChange={(e) =>
                    updateConfig({ bendEnabled: true, bendAngle: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </div>
            </div>
          </div>

          <svg width="18" height="24" className="shrink-0 overflow-visible mt-8">
            <path d="M 0 12 L 18 12" stroke="#38bdf8" strokeWidth="2.5" />
          </svg>

          {/* Node 4: Wave & Spherify */}
          <div className="w-48 rounded-lg bg-[#161c28] border border-cyan-500/40 shadow-lg overflow-hidden shrink-0">
            <div className="px-2.5 py-1.5 bg-cyan-500/20 border-b border-cyan-500/30 text-[11px] font-bold text-cyan-200">
              Wave &amp; Spherify
            </div>
            <div className="p-2.5 space-y-1.5 text-[10px]">
              <div className="flex items-center justify-between text-slate-300">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waveEnabled}
                    onChange={(e) => updateConfig({ waveEnabled: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  Wave
                </label>
                <div className="flex items-center gap-1">
                  {(['x', 'z', 'radial'] as const).map((ax) => (
                    <button
                      key={ax}
                      type="button"
                      onClick={() => updateConfig({ waveEnabled: true, waveAxis: ax })}
                      className={`px-1 rounded text-[9px] uppercase ${
                        waveAxis === ax
                          ? 'bg-cyan-500/30 text-cyan-200 border border-cyan-400/50'
                          : 'bg-[#0d1017] text-slate-400 border border-white/10'
                      }`}
                    >
                      {ax === 'radial' ? 'R' : ax}
                    </button>
                  ))}
                </div>
              </div>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-slate-400">
                  <span>Wave Amp / Freq</span>
                  <span className="font-mono text-cyan-300">
                    {waveAmp.toFixed(2)} · {waveFreq.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.5}
                  step={0.01}
                  value={waveAmp}
                  onChange={(e) =>
                    updateConfig({ waveEnabled: true, waveAmp: Number(e.target.value) })
                  }
                  className="w-full accent-cyan-400"
                />
                <input
                  type="range"
                  min={0.5}
                  max={6}
                  step={0.1}
                  value={waveFreq}
                  onChange={(e) =>
                    updateConfig({ waveEnabled: true, waveFreq: Number(e.target.value) })
                  }
                  className="w-full accent-cyan-400"
                />
              </label>

              <div className="pt-0.5 space-y-0.5 border-t border-white/10">
                <div className="flex items-center justify-between text-slate-300">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={spherifyEnabled}
                      onChange={(e) => updateConfig({ spherifyEnabled: e.target.checked })}
                      className="accent-cyan-400"
                    />
                    Spherify
                  </label>
                  <span className="font-mono text-cyan-300">{spherifyAmount.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={spherifyAmount}
                  onChange={(e) =>
                    updateConfig({
                      spherifyEnabled: true,
                      spherifyAmount: Number(e.target.value),
                    })
                  }
                  className="w-full accent-cyan-400"
                />
              </div>
            </div>
          </div>

          <svg width="18" height="24" className="shrink-0 overflow-visible mt-8">
            <path d="M 0 12 L 18 12" stroke="#22d3ee" strokeWidth="2.5" />
          </svg>

          {/* Node 5: Solidify, Smooth & Vertex Height Gradient */}
          <div className="w-48 rounded-lg bg-[#161c28] border border-amber-500/40 shadow-lg overflow-hidden shrink-0">
            <div className="px-2.5 py-1.5 bg-amber-500/20 border-b border-amber-500/30 text-[11px] font-bold text-amber-200">
              Surface &amp; Height Color
            </div>
            <div className="p-2.5 space-y-1.5 text-[10px]">
              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-slate-300">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.solidifyEnabled}
                      onChange={(e) => updateConfig({ solidifyEnabled: e.target.checked })}
                      className="accent-amber-400"
                    />
                    Solidify
                  </label>
                  <span className="font-mono text-amber-300">
                    {config.solidifyThickness.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.02}
                  max={0.3}
                  step={0.01}
                  value={config.solidifyThickness}
                  onChange={(e) =>
                    updateConfig({
                      solidifyEnabled: true,
                      solidifyThickness: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400"
                />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-slate-300">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.smoothEnabled}
                      onChange={(e) => updateConfig({ smoothEnabled: e.target.checked })}
                      className="accent-amber-400"
                    />
                    Smooth
                  </label>
                  <span className="font-mono text-amber-300">{config.smoothIterations}×</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={1}
                  value={config.smoothIterations}
                  onChange={(e) =>
                    updateConfig({
                      smoothEnabled: true,
                      smoothIterations: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400"
                />
              </div>
              <div className="pt-1 border-t border-white/10 space-y-1">
                <label className="flex items-center justify-between text-slate-300 cursor-pointer">
                  <span className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={vertexGradientEnabled}
                      onChange={(e) =>
                        updateConfig({ vertexGradientEnabled: e.target.checked })
                      }
                      className="accent-amber-400"
                    />
                    Height Gradient
                  </span>
                </label>
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1 text-slate-400">
                    <span>Bawah</span>
                    <input
                      type="color"
                      value={gradientColorLow}
                      onChange={(e) =>
                        updateConfig({
                          vertexGradientEnabled: true,
                          gradientColorLow: e.target.value,
                        })
                      }
                      className="w-5 h-4 rounded bg-transparent border border-white/15 cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-slate-400">
                    <span>Atas</span>
                    <input
                      type="color"
                      value={gradientColorHigh}
                      onChange={(e) =>
                        updateConfig({
                          vertexGradientEnabled: true,
                          gradientColorHigh: e.target.value,
                        })
                      }
                      className="w-5 h-4 rounded bg-transparent border border-white/15 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          <svg width="18" height="24" className="shrink-0 overflow-visible mt-8">
            <path d="M 0 12 L 18 12" stroke="#f59e0b" strokeWidth="2.5" />
          </svg>

          {/* Node 6: Procedural Instance Array */}
          <div
            className={`w-52 rounded-lg bg-[#161c28] border shadow-lg overflow-hidden shrink-0 ${
              config.radialArrayEnabled ? 'border-violet-500/50' : 'border-white/10 opacity-75'
            }`}
          >
            <div className="px-2.5 py-1.5 bg-violet-500/20 border-b border-violet-500/30 flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-[11px] font-bold text-violet-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.radialArrayEnabled}
                  onChange={(e) => updateConfig({ radialArrayEnabled: e.target.checked })}
                  className="accent-violet-400"
                />
                Instance Array
              </label>
            </div>
            <div className="p-2.5 space-y-1.5 text-[10px]">
              <select
                value={arrayMode}
                onChange={(e) =>
                  updateConfig({
                    radialArrayEnabled: true,
                    arrayMode: e.target.value as GeometryNodeArrayMode,
                  })
                }
                className="w-full px-1.5 py-1 rounded bg-[#0d1017] border border-white/10 text-slate-200"
              >
                {ARRAY_MODES.map((am) => (
                  <option key={am.id} value={am.id}>
                    {am.label}
                  </option>
                ))}
              </select>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span>Jumlah Instance</span>
                  <span className="font-mono text-violet-300">{config.radialCount}×</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={24}
                  step={1}
                  value={config.radialCount}
                  onChange={(e) =>
                    updateConfig({
                      radialArrayEnabled: true,
                      radialCount: Number(e.target.value),
                    })
                  }
                  className="w-full accent-violet-400"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span>
                    {arrayMode === 'radial' || arrayMode === 'spiral' || arrayMode === 'phyllotaxis'
                      ? 'Radius / Sebar'
                      : 'Jarak Spacing'}
                  </span>
                  <span className="font-mono text-violet-300">
                    {(arrayMode === 'linear' || arrayMode === 'grid'
                      ? arraySpacing
                      : config.radialRadius
                    ).toFixed(1)}
                    m
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={5}
                  step={0.1}
                  value={
                    arrayMode === 'linear' || arrayMode === 'grid'
                      ? arraySpacing
                      : config.radialRadius
                  }
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    updateConfig(
                      arrayMode === 'linear' || arrayMode === 'grid'
                        ? { radialArrayEnabled: true, arraySpacing: val }
                        : { radialArrayEnabled: true, radialRadius: val }
                    );
                  }}
                  className="w-full accent-violet-400"
                />
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {arrayMode === 'grid' ? (
                  <label className="space-y-0.5">
                    <span className="text-slate-400">Kolom</span>
                    <input
                      type="number"
                      min={2}
                      max={8}
                      value={arrayGridCols}
                      onChange={(e) =>
                        updateConfig({
                          radialArrayEnabled: true,
                          arrayGridCols: Math.max(2, Math.min(8, Number(e.target.value) || 3)),
                        })
                      }
                      className="w-full px-1 py-0.5 rounded bg-[#0d1017] border border-white/10 text-violet-300 font-mono"
                    />
                  </label>
                ) : (
                  <label className="space-y-0.5">
                    <span className="text-slate-400">Step Y</span>
                    <input
                      type="number"
                      step={0.05}
                      min={-1}
                      max={1}
                      value={arrayHeightStep}
                      onChange={(e) =>
                        updateConfig({
                          radialArrayEnabled: true,
                          arrayHeightStep: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-1 py-0.5 rounded bg-[#0d1017] border border-white/10 text-violet-300 font-mono"
                    />
                  </label>
                )}
                <label className="space-y-0.5">
                  <span className="text-slate-400">Jitter · Seed {arraySeed}</span>
                  <input
                    type="range"
                    min={0}
                    max={0.6}
                    step={0.02}
                    value={arrayJitter}
                    onChange={(e) =>
                      updateConfig({
                        radialArrayEnabled: true,
                        arrayJitter: Number(e.target.value),
                      })
                    }
                    className="w-full accent-violet-400"
                  />
                </label>
              </div>
            </div>
          </div>

          <svg width="18" height="24" className="shrink-0 overflow-visible mt-8">
            <path d="M 0 12 L 18 12" stroke="#a78bfa" strokeWidth="2.5" />
          </svg>

          {/* Node 7: Group Output */}
          <div className="w-48 rounded-lg bg-[#161c28] border border-rose-500/45 shadow-lg overflow-hidden shrink-0">
            <div className="px-2.5 py-1.5 bg-rose-500/20 border-b border-rose-500/30 flex items-center justify-between">
              <span className="text-[11px] font-bold text-rose-200 flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Group Output
              </span>
            </div>
            <div className="p-2.5 space-y-2 text-[11px]">
              <button
                type="button"
                disabled={!canUpdateSelected}
                onClick={() => {
                  const res = evaluateGeometryNodesGraph(config);
                  onApplyToSelectedMesh(res.geometry, 'Geometry Nodes', config, res.hasVertexColor);
                }}
                className="w-full py-1.5 px-2 rounded bg-teal-500 hover:bg-teal-400 disabled:opacity-40 text-slate-950 font-semibold flex items-center justify-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                Terapkan ke Terpilih
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = evaluateGeometryNodesGraph(config);
                  onSpawnNewFromGeometry(
                    res.geometry,
                    `GeoNodes_${config.baseShape}`,
                    config,
                    res.hasVertexColor
                  );
                }}
                className="w-full py-1.5 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/15 text-slate-200 font-medium flex items-center justify-center gap-1"
              >
                <Plus className="w-3 h-3 text-teal-300" />
                Buat Objek Baru
              </button>
              {stats.hasVertexColor && (
                <div className="text-[10px] text-amber-300/90 leading-snug">
                  Vertex Color aktif — gunakan Base Color putih (#ffffff) agar gradasi tampil murni.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
