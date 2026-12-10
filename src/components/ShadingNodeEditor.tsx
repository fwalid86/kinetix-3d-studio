import React from 'react';
import { Palette, Sparkles, X } from 'lucide-react';
import { ProceduralTextureId, SceneNodeMeta, StudioMaterialConfig } from '../types/studio';

interface ShadingNodeEditorProps {
  open: boolean;
  onClose?: () => void;
  selectedNode: SceneNodeMeta | null;
  onUpdateMaterial: (nodeId: string, patch: Partial<StudioMaterialConfig>) => void;
}

const MATERIAL_PRESETS: Array<{
  id: string;
  label: string;
  patch: Partial<StudioMaterialConfig>;
}> = [
  {
    id: 'chrome',
    label: 'Chrome',
    patch: { color: '#e2e8f0', metalness: 0.96, roughness: 0.12, clearcoat: 0.3, transmission: 0, texturePreset: 'brushed_metal', bumpScale: 0.015 },
  },
  {
    id: 'gold',
    label: 'Emas',
    patch: { color: '#f59e0b', metalness: 0.94, roughness: 0.16, clearcoat: 0.4, transmission: 0, texturePreset: 'none', bumpScale: 0 },
  },
  {
    id: 'glass',
    label: 'Kaca',
    patch: { color: '#bae6fd', metalness: 0, roughness: 0.04, clearcoat: 1, transmission: 0.9, opacity: 1, texturePreset: 'none', bumpScale: 0 },
  },
  {
    id: 'carbon',
    label: 'Carbon',
    patch: { color: '#334155', metalness: 0.35, roughness: 0.32, clearcoat: 0.85, transmission: 0, texturePreset: 'carbon_fiber', bumpScale: 0.025 },
  },
  {
    id: 'wood',
    label: 'Kayu',
    patch: { color: '#b45309', metalness: 0, roughness: 0.42, clearcoat: 0.45, transmission: 0, texturePreset: 'wood_grain', bumpScale: 0.025 },
  },
  {
    id: 'neon',
    label: 'Neon',
    patch: { color: '#0ea5e9', metalness: 0.1, roughness: 0.25, emissive: '#38bdf8', emissiveIntensity: 1.6, transmission: 0, texturePreset: 'grid_tech', bumpScale: 0.015 },
  },
  {
    id: 'marble',
    label: 'Marmer',
    patch: { color: '#f1f5f9', metalness: 0.02, roughness: 0.18, clearcoat: 0.75, transmission: 0, texturePreset: 'marble', bumpScale: 0.012 },
  },
  {
    id: 'stone',
    label: 'Beton/Batu',
    patch: { color: '#94a3b8', metalness: 0.02, roughness: 0.88, clearcoat: 0, transmission: 0, texturePreset: 'concrete_plaster', bumpScale: 0.045 },
  },
  {
    id: 'brick',
    label: 'Bata',
    patch: { color: '#c2410c', metalness: 0, roughness: 0.85, clearcoat: 0, transmission: 0, texturePreset: 'brick_masonry', bumpScale: 0.05 },
  },
  {
    id: 'circuit',
    label: 'PCB Circuit',
    patch: { color: '#10b981', metalness: 0.4, roughness: 0.28, emissive: '#34d399', emissiveIntensity: 0.55, texturePreset: 'circuit_board', bumpScale: 0.03 },
  },
  {
    id: 'terrazzo',
    label: 'Terrazzo',
    patch: { color: '#f8fafc', metalness: 0, roughness: 0.34, clearcoat: 0.55, texturePreset: 'terrazzo', bumpScale: 0.018 },
  },
  {
    id: 'water',
    label: 'Air Riak',
    patch: { color: '#38bdf8', metalness: 0.08, roughness: 0.08, clearcoat: 1, transmission: 0.72, opacity: 0.92, texturePreset: 'water_ripples', bumpScale: 0.035 },
  },
  {
    id: 'lava',
    label: 'Lava',
    patch: { color: '#ea580c', metalness: 0.05, roughness: 0.65, emissive: '#fb923c', emissiveIntensity: 1.85, texturePreset: 'lava_plasma', bumpScale: 0.045 },
  },
  {
    id: 'fabric',
    label: 'Kain',
    patch: { color: '#6366f1', metalness: 0, roughness: 0.92, clearcoat: 0, texturePreset: 'fabric_weave', bumpScale: 0.03 },
  },
  {
    id: 'bark',
    label: 'Kulit Kayu',
    patch: { color: '#78350f', metalness: 0, roughness: 0.92, clearcoat: 0, texturePreset: 'bark_organic', bumpScale: 0.055 },
  },
];

const TEXTURE_NODES: Array<{ id: ProceduralTextureId; label: string }> = [
  { id: 'none', label: 'Solid Color' },
  { id: 'brushed_metal', label: 'Brushed Metal' },
  { id: 'carbon_fiber', label: 'Carbon Fiber' },
  { id: 'wood_grain', label: 'Serat Kayu' },
  { id: 'marble', label: 'Marmer Alami' },
  { id: 'grid_tech', label: 'Grid Teknis' },
  { id: 'checker', label: 'Checker UV' },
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

export const ShadingNodeEditor: React.FC<ShadingNodeEditorProps> = ({
  open,
  onClose,
  selectedNode,
  onUpdateMaterial,
}) => {
  if (!open) return null;

  const isMesh =
    selectedNode &&
    selectedNode.kind !== 'camera' &&
    selectedNode.kind !== 'light' &&
    selectedNode.kind !== 'group';

  const mat = selectedNode?.material;
  const repeatX = mat?.uvRepeatX ?? 1;
  const repeatY = mat?.uvRepeatY ?? 1;
  const offsetX = mat?.uvOffsetX ?? 0;
  const offsetY = mat?.uvOffsetY ?? 0;
  const rotDeg = mat?.uvRotationDeg ?? 0;
  const bumpScale = mat?.bumpScale ?? 0.025;

  return (
    <section
      aria-label="Shading Node Editor"
      className="h-[315px] shrink-0 bg-[#0e121a] border-t border-white/10 flex flex-col z-10 overflow-hidden"
    >
      {/* Top Bar */}
      <div className="h-9 px-3.5 bg-[#151a25] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Palette className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="text-xs font-bold text-slate-100 whitespace-nowrap">
            Shader Editor (Node Material &amp; UV Mapping)
          </span>
          {selectedNode && (
            <span className="text-[11px] text-emerald-300/90 font-mono truncate">
              · {selectedNode.name}
            </span>
          )}
        </div>

        {/* Material Quick Presets */}
        {isMesh && selectedNode && (
          <div className="flex items-center gap-1 overflow-x-auto">
            <span className="text-[10px] text-slate-400 mr-1 hidden md:inline">Preset:</span>
            {MATERIAL_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onUpdateMaterial(selectedNode.id, p.patch)}
                className="px-2 py-0.5 rounded bg-[#0d1017] hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-400/50 text-[10px] text-slate-200 whitespace-nowrap transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title="Tutup Shader Editor"
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Node Canvas */}
      {!isMesh || !selectedNode || !mat ? (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-400 p-4 text-center">
          Pilih objek mesh 3D di scene untuk menyusun node material prosedural (17 tekstur, bump relief, UV mapping, logam, kaca &amp; emisi).
        </div>
      ) : (
        <div
          className="flex-1 overflow-x-auto overflow-y-auto p-3.5 relative"
          style={{
            backgroundImage:
              'radial-gradient(rgba(148, 163, 184, 0.18) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          <div className="min-w-[1060px] flex items-center justify-center gap-3 mx-auto">
            {/* Node 0: Texture Coordinate & Mapping */}
            <div className="w-52 rounded-lg bg-[#161c28] border border-violet-500/40 shadow-xl overflow-hidden shrink-0">
              <div className="px-2.5 py-1.5 bg-violet-500/20 border-b border-violet-500/30 flex items-center justify-between">
                <span className="text-[11px] font-bold text-violet-200">UV Mapping &amp; Bump</span>
                <span className="w-2.5 h-2.5 rounded-full bg-violet-400 border border-slate-900" />
              </div>
              <div className="p-2.5 space-y-1.5 text-[10px]">
                <label className="flex items-center justify-between gap-2 pb-1 border-b border-white/10 cursor-pointer">
                  <span className="text-slate-200 font-medium">Auto-Scale Bidang</span>
                  <input
                    type="checkbox"
                    checked={mat?.uvAutoScale !== false}
                    onChange={(e) =>
                      onUpdateMaterial(selectedNode.id, { uvAutoScale: e.target.checked })
                    }
                    className="accent-violet-400 cursor-pointer"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <div className="flex justify-between text-slate-400">
                      <span>Tile U</span>
                      <span className="font-mono text-violet-300">{repeatX.toFixed(1)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={12}
                      step={0.1}
                      value={repeatX}
                      onChange={(e) =>
                        onUpdateMaterial(selectedNode.id, { uvRepeatX: Number(e.target.value) })
                      }
                      className="w-full accent-violet-400"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <div className="flex justify-between text-slate-400">
                      <span>Tile V</span>
                      <span className="font-mono text-violet-300">{repeatY.toFixed(1)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={12}
                      step={0.1}
                      value={repeatY}
                      onChange={(e) =>
                        onUpdateMaterial(selectedNode.id, { uvRepeatY: Number(e.target.value) })
                      }
                      className="w-full accent-violet-400"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <div className="flex justify-between text-slate-400">
                      <span>Offset U</span>
                      <span className="font-mono text-violet-300">{offsetX.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={offsetX}
                      onChange={(e) =>
                        onUpdateMaterial(selectedNode.id, { uvOffsetX: Number(e.target.value) })
                      }
                      className="w-full accent-violet-400"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <div className="flex justify-between text-slate-400">
                      <span>Offset V</span>
                      <span className="font-mono text-violet-300">{offsetY.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={offsetY}
                      onChange={(e) =>
                        onUpdateMaterial(selectedNode.id, { uvOffsetY: Number(e.target.value) })
                      }
                      className="w-full accent-violet-400"
                    />
                  </label>
                </div>

                <label className="block space-y-0.5">
                  <div className="flex justify-between text-slate-400">
                    <span>Rotasi UV</span>
                    <span className="font-mono text-violet-300">{rotDeg.toFixed(0)}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={5}
                    value={rotDeg}
                    onChange={(e) =>
                      onUpdateMaterial(selectedNode.id, { uvRotationDeg: Number(e.target.value) })
                    }
                    className="w-full accent-violet-400"
                  />
                </label>

                <label className="block space-y-0.5 pt-0.5 border-t border-white/10">
                  <div className="flex justify-between text-slate-300">
                    <span>Bump Relief</span>
                    <span className="font-mono text-violet-300">{bumpScale.toFixed(3)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.12}
                    step={0.005}
                    value={bumpScale}
                    onChange={(e) =>
                      onUpdateMaterial(selectedNode.id, { bumpScale: Number(e.target.value) })
                    }
                    className="w-full accent-violet-400"
                  />
                </label>
              </div>
            </div>

            {/* SVG Bezier Noodle 0 */}
            <svg width="32" height="40" className="shrink-0 overflow-visible">
              <path
                d="M 0 20 C 12 20, 20 20, 32 20"
                stroke="#a78bfa"
                strokeWidth="2.5"
                fill="none"
              />
            </svg>

            {/* Node 1: Texture & Color Input */}
            <div className="w-56 rounded-lg bg-[#161c28] border border-amber-500/40 shadow-xl overflow-hidden shrink-0">
              <div className="px-2.5 py-1.5 bg-amber-500/20 border-b border-amber-500/30 flex items-center justify-between">
                <span className="w-2.5 h-2.5 rounded-full bg-violet-400 border border-slate-900" />
                <span className="text-[11px] font-bold text-amber-200">Procedural Texture</span>
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-slate-900" />
              </div>
              <div className="p-2.5 space-y-2 text-[11px]">
                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-400">Sumber Tekstur (17 Pola)</span>
                  <select
                    value={mat.texturePreset}
                    onChange={(e) =>
                      onUpdateMaterial(selectedNode.id, {
                        texturePreset: e.target.value as ProceduralTextureId,
                      })
                    }
                    className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-slate-200 text-[11px]"
                  >
                    {TEXTURE_NODES.map((tn) => (
                      <option key={tn.id} value={tn.id}>
                        {tn.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[10px] text-slate-400">Base Color</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-slate-300">{mat.color}</span>
                    <input
                      type="color"
                      value={mat.color}
                      onChange={(e) => onUpdateMaterial(selectedNode.id, { color: e.target.value })}
                      className="w-6 h-5 rounded cursor-pointer bg-transparent border border-white/15"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-400">Emission Color</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-slate-300">{mat.emissive}</span>
                    <input
                      type="color"
                      value={mat.emissive}
                      onChange={(e) => onUpdateMaterial(selectedNode.id, { emissive: e.target.value })}
                      className="w-6 h-5 rounded cursor-pointer bg-transparent border border-white/15"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* SVG Bezier Noodle 1 */}
            <svg width="36" height="60" className="shrink-0 overflow-visible">
              <path
                d="M 0 18 C 16 18, 20 18, 36 18"
                stroke="#f59e0b"
                strokeWidth="2.5"
                fill="none"
              />
              <path
                d="M 0 42 C 16 42, 20 42, 36 42"
                stroke="#38bdf8"
                strokeWidth="2"
                strokeDasharray="4 2"
                fill="none"
              />
            </svg>

            {/* Node 2: Principled BSDF */}
            <div className="w-76 rounded-lg bg-[#161c28] border border-emerald-500/45 shadow-xl overflow-hidden shrink-0">
              <div className="px-3 py-1.5 bg-emerald-500/20 border-b border-emerald-500/30 flex items-center justify-between">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-slate-900" />
                <span className="text-[11px] font-bold text-emerald-200">Principled BSDF (PBR)</span>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border border-slate-900" />
              </div>
              <div className="p-2.5 grid grid-cols-2 gap-x-3 gap-y-2 text-[10px]">
                {(
                  [
                    ['Metallic', 'metalness', 0, 1, 0.02],
                    ['Roughness', 'roughness', 0.02, 1, 0.02],
                    ['Clearcoat', 'clearcoat', 0, 1, 0.02],
                    ['Transmission (Kaca)', 'transmission', 0, 1, 0.02],
                    ['Alpha (Opasitas)', 'opacity', 0.05, 1, 0.02],
                    ['Emission Strength', 'emissiveIntensity', 0, 3, 0.05],
                  ] as const
                ).map(([label, key, min, max, step]) => (
                  <label key={key} className="space-y-0.5">
                    <div className="flex justify-between text-slate-300">
                      <span className="truncate">{label}</span>
                      <span className="font-mono text-emerald-300">
                        {Number(mat[key]).toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={mat[key]}
                      onChange={(e) =>
                        onUpdateMaterial(selectedNode.id, { [key]: Number(e.target.value) })
                      }
                      className="w-full accent-emerald-400"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* SVG Bezier Noodle 2 */}
            <svg width="36" height="40" className="shrink-0 overflow-visible">
              <path
                d="M 0 20 C 14 20, 22 20, 36 20"
                stroke="#10b981"
                strokeWidth="3"
                fill="none"
              />
            </svg>

            {/* Node 3: Material Output */}
            <div className="w-44 rounded-lg bg-[#161c28] border border-rose-500/40 shadow-xl overflow-hidden shrink-0">
              <div className="px-2.5 py-1.5 bg-rose-500/20 border-b border-rose-500/30 flex items-center justify-between">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border border-slate-900" />
                <span className="text-[11px] font-bold text-rose-200 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  Material Output
                </span>
              </div>
              <div className="p-2.5 space-y-2 text-[11px]">
                <label className="flex items-center justify-between cursor-pointer text-slate-300">
                  <span>Flat Shading</span>
                  <input
                    type="checkbox"
                    checked={mat.flatShading}
                    onChange={(e) =>
                      onUpdateMaterial(selectedNode.id, { flatShading: e.target.checked })
                    }
                    className="accent-emerald-400"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer text-slate-300">
                  <span>Wireframe</span>
                  <input
                    type="checkbox"
                    checked={mat.wireframe}
                    onChange={(e) =>
                      onUpdateMaterial(selectedNode.id, { wireframe: e.target.checked })
                    }
                    className="accent-emerald-400"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer text-slate-300">
                  <span>Double Sided</span>
                  <input
                    type="checkbox"
                    checked={mat.doubleSided}
                    onChange={(e) =>
                      onUpdateMaterial(selectedNode.id, { doubleSided: e.target.checked })
                    }
                    className="accent-emerald-400"
                  />
                </label>
                <div className="pt-1 border-t border-white/10 text-[10px] text-emerald-300 font-mono">
                  Surface: Connected
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
