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
    label: 'Logam Chrome',
    patch: { color: '#e2e8f0', metalness: 0.96, roughness: 0.12, clearcoat: 0.3, transmission: 0, texturePreset: 'brushed_metal' },
  },
  {
    id: 'gold',
    label: 'Emas Mengkilap',
    patch: { color: '#f59e0b', metalness: 0.94, roughness: 0.16, clearcoat: 0.4, transmission: 0, texturePreset: 'none' },
  },
  {
    id: 'glass',
    label: 'Kaca Optik',
    patch: { color: '#bae6fd', metalness: 0, roughness: 0.04, clearcoat: 1, transmission: 0.9, opacity: 1, texturePreset: 'none' },
  },
  {
    id: 'carbon',
    label: 'Carbon Sport',
    patch: { color: '#334155', metalness: 0.35, roughness: 0.32, clearcoat: 0.85, transmission: 0, texturePreset: 'carbon_fiber' },
  },
  {
    id: 'wood',
    label: 'Kayu Pernis',
    patch: { color: '#b45309', metalness: 0, roughness: 0.42, clearcoat: 0.45, transmission: 0, texturePreset: 'wood_grain' },
  },
  {
    id: 'neon',
    label: 'Neon Cyber',
    patch: { color: '#0ea5e9', metalness: 0.1, roughness: 0.25, emissive: '#38bdf8', emissiveIntensity: 1.6, transmission: 0, texturePreset: 'grid_tech' },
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

  return (
    <section
      aria-label="Shading Node Editor"
      className="h-[295px] shrink-0 bg-[#0e121a] border-t border-white/10 flex flex-col z-10 overflow-hidden"
    >
      {/* Top Bar */}
      <div className="h-9 px-3.5 bg-[#151a25] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Palette className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="text-xs font-bold text-slate-100 whitespace-nowrap">
            Shader Editor (Node Material)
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
          Pilih objek mesh 3D di scene untuk menyusun node material (logam, kaca, tekstur & emisi).
        </div>
      ) : (
        <div
          className="flex-1 overflow-x-auto overflow-y-auto p-4 relative"
          style={{
            backgroundImage:
              'radial-gradient(rgba(148, 163, 184, 0.18) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          <div className="min-w-[820px] flex items-center justify-center gap-4 mx-auto">
            {/* Node 1: Texture & Color Input */}
            <div className="w-56 rounded-lg bg-[#161c28] border border-amber-500/40 shadow-xl overflow-hidden shrink-0">
              <div className="px-2.5 py-1.5 bg-amber-500/20 border-b border-amber-500/30 flex items-center justify-between">
                <span className="text-[11px] font-bold text-amber-200">Image / Procedural Texture</span>
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-slate-900" />
              </div>
              <div className="p-2.5 space-y-2 text-[11px]">
                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-400">Sumber Tekstur</span>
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
            <svg width="46" height="60" className="shrink-0 overflow-visible">
              <path
                d="M 0 18 C 20 18, 26 18, 46 18"
                stroke="#f59e0b"
                strokeWidth="2.5"
                fill="none"
              />
              <path
                d="M 0 42 C 20 42, 26 42, 46 42"
                stroke="#38bdf8"
                strokeWidth="2"
                strokeDasharray="4 2"
                fill="none"
              />
            </svg>

            {/* Node 2: Principled BSDF */}
            <div className="w-80 rounded-lg bg-[#161c28] border border-emerald-500/45 shadow-xl overflow-hidden shrink-0">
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
            <svg width="46" height="40" className="shrink-0 overflow-visible">
              <path
                d="M 0 20 C 18 20, 28 20, 46 20"
                stroke="#10b981"
                strokeWidth="3"
                fill="none"
              />
            </svg>

            {/* Node 3: Material Output */}
            <div className="w-48 rounded-lg bg-[#161c28] border border-rose-500/40 shadow-xl overflow-hidden shrink-0">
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
