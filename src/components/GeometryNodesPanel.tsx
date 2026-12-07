import React, { useMemo, useState } from 'react';
import { Network, Plus, RefreshCw, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_GEOMETRY_NODES_CONFIG,
  GeometryNodeBaseShape,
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
  onApplyToSelectedMesh: (geo: THREE.BufferGeometry, label: string) => void;
  onSpawnNewFromGeometry: (geo: THREE.BufferGeometry, name: string) => void;
}

const BASE_SHAPES: Array<{ id: GeometryNodeBaseShape; label: string }> = [
  { id: 'cube', label: 'Kubus' },
  { id: 'sphere', label: 'Bola' },
  { id: 'cylinder', label: 'Silinder' },
  { id: 'cone', label: 'Kerucut' },
  { id: 'torus', label: 'Torus' },
  { id: 'plane', label: 'Bidang Plane' },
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
    if (!open) return { tris: 0, verts: 0 };
    const res = evaluateGeometryNodesGraph(config);
    const out = { tris: res.triangleCount, verts: res.vertexCount };
    res.geometry.dispose();
    return out;
  }, [open, config]);

  if (!open) return null;

  const updateConfig = (patch: Partial<GeometryNodesGraphConfig>) => {
    const next = { ...config, ...patch };
    setConfig(next);
    if (liveSync && canUpdateSelected) {
      const res = evaluateGeometryNodesGraph(next);
      onApplyToSelectedMesh(res.geometry, 'Geometry Nodes');
    }
  };

  const applyPreset = (presetConfig: GeometryNodesGraphConfig, label: string) => {
    setConfig({ ...presetConfig });
    const res = evaluateGeometryNodesGraph(presetConfig);
    if (canUpdateSelected) {
      onApplyToSelectedMesh(res.geometry, label);
    } else {
      onSpawnNewFromGeometry(res.geometry, label);
    }
  };

  return (
    <section
      aria-label="Geometry Nodes Editor"
      className="h-[305px] shrink-0 bg-[#0e121a] border-t border-white/10 flex flex-col z-10 overflow-hidden"
    >
      {/* Top Bar */}
      <div className="h-9 px-3.5 bg-[#151a25] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Network className="w-4 h-4 text-teal-300 shrink-0" />
          <span className="text-xs font-bold text-slate-100 whitespace-nowrap">
            Geometry Nodes (Prosedural)
          </span>
          <span className="text-[10px] font-mono text-teal-300/90 hidden sm:inline">
            {stats.tris.toLocaleString()} tris · {stats.verts.toLocaleString()} verts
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
        className="flex-1 overflow-x-auto overflow-y-auto p-3.5"
        style={{
          backgroundImage:
            'radial-gradient(rgba(45, 212, 191, 0.16) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        <div className="min-w-[1140px] flex items-center gap-2.5 mx-auto">
          {/* Node 1: Group Input / Base Primitive */}
          <div className="w-40 rounded-lg bg-[#161c28] border border-emerald-500/45 shadow-lg overflow-hidden shrink-0">
            <div className="px-2.5 py-1.5 bg-emerald-500/20 border-b border-emerald-500/30 flex items-center justify-between">
              <span className="text-[11px] font-bold text-emerald-200">Mesh Primitive</span>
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
              <label className="flex items-center justify-between text-slate-300 cursor-pointer pt-1">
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

          <svg width="22" height="24" className="shrink-0 overflow-visible">
            <path d="M 0 12 L 22 12" stroke="#2dd4bf" strokeWidth="2.5" />
          </svg>

          {/* Node 2: Set Position / Noise Displace */}
          <div
            className={`w-44 rounded-lg bg-[#161c28] border shadow-lg overflow-hidden shrink-0 ${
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
                Noise Texture
              </label>
            </div>
            <div className="p-2.5 space-y-1.5 text-[10px]">
              <label className="block space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span>Amplitudo</span>
                  <span className="font-mono text-teal-300">{config.noiseAmp.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.45}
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
                  min={0.5}
                  max={8}
                  step={0.2}
                  value={config.noiseFreq}
                  onChange={(e) =>
                    updateConfig({ noiseEnabled: true, noiseFreq: Number(e.target.value) })
                  }
                  className="w-full accent-teal-400"
                />
              </label>
            </div>
          </div>

          <svg width="22" height="24" className="shrink-0 overflow-visible">
            <path d="M 0 12 L 22 12" stroke="#2dd4bf" strokeWidth="2.5" />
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
                  <span className="font-mono text-sky-300">{config.bendAngle}°</span>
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

          <svg width="22" height="24" className="shrink-0 overflow-visible">
            <path d="M 0 12 L 22 12" stroke="#38bdf8" strokeWidth="2.5" />
          </svg>

          {/* Node 4: Solidify & Smooth */}
          <div className="w-44 rounded-lg bg-[#161c28] border border-amber-500/40 shadow-lg overflow-hidden shrink-0">
            <div className="px-2.5 py-1.5 bg-amber-500/20 border-b border-amber-500/30 text-[11px] font-bold text-amber-200">
              Solidify & Smooth
            </div>
            <div className="p-2.5 space-y-2 text-[10px]">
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
            </div>
          </div>

          <svg width="22" height="24" className="shrink-0 overflow-visible">
            <path d="M 0 12 L 22 12" stroke="#f59e0b" strokeWidth="2.5" />
          </svg>

          {/* Node 5: Radial Instance Array */}
          <div
            className={`w-44 rounded-lg bg-[#161c28] border shadow-lg overflow-hidden shrink-0 ${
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
              <label className="block space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span>Jumlah</span>
                  <span className="font-mono text-violet-300">{config.radialCount}×</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={12}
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
                  <span>Radius Orbit</span>
                  <span className="font-mono text-violet-300">{config.radialRadius.toFixed(1)}m</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={3.5}
                  step={0.1}
                  value={config.radialRadius}
                  onChange={(e) =>
                    updateConfig({
                      radialArrayEnabled: true,
                      radialRadius: Number(e.target.value),
                    })
                  }
                  className="w-full accent-violet-400"
                />
              </label>
            </div>
          </div>

          <svg width="22" height="24" className="shrink-0 overflow-visible">
            <path d="M 0 12 L 22 12" stroke="#a78bfa" strokeWidth="2.5" />
          </svg>

          {/* Node 6: Group Output */}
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
                  onApplyToSelectedMesh(res.geometry, 'Geometry Nodes');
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
                  onSpawnNewFromGeometry(res.geometry, `GeoNodes_${config.baseShape}`);
                }}
                className="w-full py-1.5 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/15 text-slate-200 font-medium flex items-center justify-center gap-1"
              >
                <Plus className="w-3 h-3 text-teal-300" />
                Buat Objek Baru
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
