import React from 'react';
import { RotateCcw, Sparkles, X } from 'lucide-react';
import { CompositingConfig, DEFAULT_COMPOSITING_CONFIG } from '../types/studio';

interface CompositingPanelProps {
  open: boolean;
  onClose?: () => void;
  config: CompositingConfig;
  onChangeConfig: (patch: Partial<CompositingConfig>) => void;
}

const COMPOSITING_LOOKS: Array<{
  id: string;
  label: string;
  config: CompositingConfig;
}> = [
  {
    id: 'neutral',
    label: 'Netral Studio',
    config: { ...DEFAULT_COMPOSITING_CONFIG, enabled: true, bloom: 0.15, exposure: 1.02, contrast: 1.04, saturation: 1.04, temperature: 0, vignette: 0.12, dofStrength: 0 },
  },
  {
    id: 'cinema_warm',
    label: 'Sinema Emas',
    config: { enabled: true, bloom: 0.38, exposure: 1.06, contrast: 1.16, saturation: 1.18, temperature: 0.35, vignette: 0.42, dofStrength: 0.35 },
  },
  {
    id: 'neon_bloom',
    label: 'Bloom Neon',
    config: { enabled: true, bloom: 0.72, exposure: 1.1, contrast: 1.22, saturation: 1.38, temperature: -0.25, vignette: 0.35, dofStrength: 0.2 },
  },
  {
    id: 'noir',
    label: 'Noir Kontras',
    config: { enabled: true, bloom: 0.22, exposure: 0.96, contrast: 1.38, saturation: 0.15, temperature: -0.1, vignette: 0.65, dofStrength: 0.4 },
  },
];

export const CompositingPanel: React.FC<CompositingPanelProps> = ({
  open,
  onClose,
  config,
  onChangeConfig,
}) => {
  if (!open) return null;

  return (
    <section
      aria-label="Compositing Node Editor"
      className="h-[295px] shrink-0 bg-[#0e121a] border-t border-white/10 flex flex-col z-10 overflow-hidden"
    >
      {/* Top Bar */}
      <div className="h-9 px-3.5 bg-[#151a25] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-fuchsia-300" />
          <span className="text-xs font-bold text-slate-100 whitespace-nowrap">
            Compositor Nodes (Post-Processing)
          </span>
          <label className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#0d1017] border border-white/10 text-[11px] cursor-pointer">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => onChangeConfig({ enabled: e.target.checked })}
              className="accent-fuchsia-400"
            />
            <span className={config.enabled ? 'text-fuchsia-200 font-semibold' : 'text-slate-400'}>
              Use Nodes
            </span>
          </label>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto">
          {COMPOSITING_LOOKS.map((look) => (
            <button
              key={look.id}
              type="button"
              onClick={() => onChangeConfig(look.config)}
              className="px-2 py-0.5 rounded bg-[#0d1017] hover:bg-fuchsia-500/20 border border-white/10 hover:border-fuchsia-400/50 text-[10px] text-slate-200 whitespace-nowrap"
            >
              {look.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChangeConfig(DEFAULT_COMPOSITING_CONFIG)}
            title="Reset Compositor"
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white ml-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Tutup Compositor"
              className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Node Chain */}
      <div
        className="flex-1 overflow-x-auto overflow-y-auto p-4"
        style={{
          backgroundImage:
            'radial-gradient(rgba(192, 132, 252, 0.16) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        <div
          className={`min-w-[880px] flex items-center justify-center gap-3 mx-auto transition-opacity ${
            config.enabled ? 'opacity-100' : 'opacity-50'
          }`}
        >
          {/* Node 1: Render Layers */}
          <div className="w-40 rounded-lg bg-[#161c28] border border-sky-500/40 shadow-lg overflow-hidden shrink-0">
            <div className="px-2.5 py-1.5 bg-sky-500/20 border-b border-sky-500/30 flex items-center justify-between">
              <span className="text-[11px] font-bold text-sky-200">Render Layers</span>
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400 border border-slate-900" />
            </div>
            <div className="p-2.5 space-y-1 text-[10px] text-slate-300">
              <div className="flex justify-between">
                <span>Image</span>
                <span className="text-sky-300 font-mono">RGBA</span>
              </div>
              <div className="flex justify-between">
                <span>Depth (Z)</span>
                <span className="text-slate-400 font-mono">Active</span>
              </div>
            </div>
          </div>

          <svg width="28" height="30" className="shrink-0 overflow-visible">
            <path d="M 0 15 C 12 15, 16 15, 28 15" stroke="#38bdf8" strokeWidth="2.5" fill="none" />
          </svg>

          {/* Node 2: Glare / Bloom */}
          <div className="w-48 rounded-lg bg-[#161c28] border border-amber-500/40 shadow-lg overflow-hidden shrink-0">
            <div className="px-2.5 py-1.5 bg-amber-500/20 border-b border-amber-500/30 flex items-center justify-between">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400 border border-slate-900" />
              <span className="text-[11px] font-bold text-amber-200">Glare / Bloom</span>
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-slate-900" />
            </div>
            <div className="p-2.5 space-y-2 text-[10px]">
              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Glow / Bloom</span>
                  <span className="font-mono text-amber-300">{Math.round(config.bloom * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={config.bloom}
                  onChange={(e) =>
                    onChangeConfig({ enabled: true, bloom: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Exposure</span>
                  <span className="font-mono text-amber-300">{config.exposure.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.02}
                  value={config.exposure}
                  onChange={(e) =>
                    onChangeConfig({ enabled: true, exposure: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </label>
            </div>
          </div>

          <svg width="28" height="30" className="shrink-0 overflow-visible">
            <path d="M 0 15 C 12 15, 16 15, 28 15" stroke="#f59e0b" strokeWidth="2.5" fill="none" />
          </svg>

          {/* Node 3: Color Balance */}
          <div className="w-56 rounded-lg bg-[#161c28] border border-fuchsia-500/45 shadow-lg overflow-hidden shrink-0">
            <div className="px-2.5 py-1.5 bg-fuchsia-500/20 border-b border-fuchsia-500/30 flex items-center justify-between">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-slate-900" />
              <span className="text-[11px] font-bold text-fuchsia-200">Color Balance</span>
              <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-400 border border-slate-900" />
            </div>
            <div className="p-2.5 space-y-1.5 text-[10px]">
              <label className="block space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span>Kontras</span>
                  <span className="font-mono text-fuchsia-300">{config.contrast.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.02}
                  value={config.contrast}
                  onChange={(e) =>
                    onChangeConfig({ enabled: true, contrast: Number(e.target.value) })
                  }
                  className="w-full accent-fuchsia-400"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span>Saturasi</span>
                  <span className="font-mono text-fuchsia-300">{config.saturation.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.02}
                  value={config.saturation}
                  onChange={(e) =>
                    onChangeConfig({ enabled: true, saturation: Number(e.target.value) })
                  }
                  className="w-full accent-fuchsia-400"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span>Suhu (Sejuk↔Hangat)</span>
                  <span className="font-mono text-fuchsia-300">
                    {config.temperature > 0 ? `+${config.temperature.toFixed(2)}` : config.temperature.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={config.temperature}
                  onChange={(e) =>
                    onChangeConfig({ enabled: true, temperature: Number(e.target.value) })
                  }
                  className="w-full accent-fuchsia-400"
                />
              </label>
            </div>
          </div>

          <svg width="28" height="30" className="shrink-0 overflow-visible">
            <path d="M 0 15 C 12 15, 16 15, 28 15" stroke="#e879f9" strokeWidth="2.5" fill="none" />
          </svg>

          {/* Node 4: Lens Blur / DOF & Vignette */}
          <div className="w-52 rounded-lg bg-[#161c28] border border-emerald-500/40 shadow-lg overflow-hidden shrink-0">
            <div className="px-2.5 py-1.5 bg-emerald-500/20 border-b border-emerald-500/30 flex items-center justify-between">
              <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-400 border border-slate-900" />
              <span className="text-[11px] font-bold text-emerald-200">Lens / DOF & Vignette</span>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border border-slate-900" />
            </div>
            <div className="p-2.5 space-y-2 text-[10px]">
              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Depth of Field (DOF)</span>
                  <span className="font-mono text-emerald-300">{Math.round(config.dofStrength * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={config.dofStrength}
                  onChange={(e) =>
                    onChangeConfig({ enabled: true, dofStrength: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Vignette Tepi</span>
                  <span className="font-mono text-emerald-300">{Math.round(config.vignette * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={config.vignette}
                  onChange={(e) =>
                    onChangeConfig({ enabled: true, vignette: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400"
                />
              </label>
            </div>
          </div>

          <svg width="28" height="30" className="shrink-0 overflow-visible">
            <path d="M 0 15 C 12 15, 16 15, 28 15" stroke="#10b981" strokeWidth="2.5" fill="none" />
          </svg>

          {/* Node 5: Composite Output */}
          <div className="w-36 rounded-lg bg-[#161c28] border border-rose-500/40 shadow-lg overflow-hidden shrink-0">
            <div className="px-2.5 py-1.5 bg-rose-500/20 border-b border-rose-500/30 flex items-center justify-between">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border border-slate-900" />
              <span className="text-[11px] font-bold text-rose-200">Composite</span>
            </div>
            <div className="p-2.5 text-[10px] space-y-1">
              <div className="text-slate-300">Status Efek:</div>
              <div className={`font-mono font-semibold ${config.enabled ? 'text-emerald-300' : 'text-slate-500'}`}>
                {config.enabled ? 'AKTIF (Live)' : 'BYPASS'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
