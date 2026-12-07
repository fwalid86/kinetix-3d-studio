import React, { useEffect, useState } from 'react';
import {
  Camera,
  Download,
  Film,
  Image as ImageIcon,
  RefreshCw,
  Sun,
  X,
} from 'lucide-react';
import {
  CameraViewMode,
  CompositingConfig,
  EnvironmentPreset,
  LIGHTING_PRESETS,
  SceneLightingConfig,
  ScreenPreviewId,
  SCREEN_PREVIEW_PRESETS,
} from '../types/studio';

interface RenderingPanelProps {
  open: boolean;
  onClose?: () => void;
  hasDirectorCamera: boolean;
  cameraViewMode: CameraViewMode;
  onChangeCameraViewMode: (m: CameraViewMode) => void;
  screenPreview: ScreenPreviewId;
  onChangeScreenPreview: (p: ScreenPreviewId) => void;
  environmentPreset: EnvironmentPreset;
  onSelectEnvironmentPreset: (p: EnvironmentPreset) => void;
  lightingConfig: SceneLightingConfig;
  onUpdateLightingConfig: (patch: Partial<SceneLightingConfig>) => void;
  compositingConfig: CompositingConfig;
  onCaptureRenderDataUrl: () => Promise<string | null>;
  onDownloadPngRender: () => void;
  onOpenVideoExport: () => void;
}

const RENDER_PRESETS: ScreenPreviewId[] = [
  'desktop_16_9',
  'social_9_16',
  'square_1_1',
  'full',
];

export const RenderingPanel: React.FC<RenderingPanelProps> = ({
  open,
  onClose,
  hasDirectorCamera,
  cameraViewMode,
  onChangeCameraViewMode,
  screenPreview,
  onChangeScreenPreview,
  environmentPreset,
  onSelectEnvironmentPreset,
  lightingConfig,
  onUpdateLightingConfig,
  compositingConfig,
  onCaptureRenderDataUrl,
  onDownloadPngRender,
  onOpenVideoExport,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);

  const runRenderPreview = async () => {
    setRendering(true);
    try {
      const url = await onCaptureRenderDataUrl();
      if (url) setPreviewUrl(url);
    } finally {
      setRendering(false);
    }
  };

  useEffect(() => {
    if (open) {
      void runRenderPreview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <aside
      aria-label="Rendering Workspace"
      className="w-[420px] max-w-[46vw] min-w-[330px] shrink-0 bg-[#12161f] border-l border-white/10 flex flex-col h-full z-10 overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-2.5 bg-[#171c28] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <Camera className="w-4 h-4 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-slate-100 truncate">
              Render Engine & Output
            </h2>
            <p className="text-[10px] text-slate-400 truncate">
              Kalkulasi cahaya, material PBR & efek Compositing
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title="Kembali ke Layout"
            className="p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs">
        {/* Render Preview Frame */}
        <div className="rounded-xl bg-[#0a0d13] border border-white/10 overflow-hidden">
          <div className="px-3 py-1.5 bg-[#151a25] border-b border-white/10 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-cyan-300" />
              Pratinjau Hasil Render
            </span>
            <button
              type="button"
              onClick={runRenderPreview}
              disabled={rendering}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-[10px] font-semibold text-cyan-200 disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${rendering ? 'animate-spin' : ''}`} />
              Render Frame
            </button>
          </div>
          <div className="aspect-video bg-[#080a0f] flex items-center justify-center overflow-hidden p-2">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Hasil Render Frame"
                className="max-w-full max-h-full object-contain rounded border border-white/10 shadow-lg"
              />
            ) : (
              <span className="text-[11px] text-slate-500">
                Klik &quot;Render Frame&quot; untuk melihat tangkapan render akhir
              </span>
            )}
          </div>
          {compositingConfig.enabled && (
            <div className="px-3 py-1 bg-fuchsia-500/10 border-t border-fuchsia-500/20 text-[10px] text-fuchsia-200 flex items-center justify-between">
              <span>Compositor Nodes Aktif</span>
              <span className="font-mono">
                Bloom {Math.round(compositingConfig.bloom * 100)}% · DOF {Math.round(compositingConfig.dofStrength * 100)}%
              </span>
            </div>
          )}
        </div>

        {/* Camera & Aspect Ratio */}
        <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
          <div className="font-semibold text-slate-200">Kamera & Bingkai Render</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onChangeCameraViewMode('orbit')}
              className={`py-1.5 px-2 rounded border text-[11px] font-medium ${
                cameraViewMode === 'orbit'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                  : 'bg-[#0d1017] border-white/10 text-slate-300'
              }`}
            >
              Kamera Orbit Editor
            </button>
            <button
              type="button"
              disabled={!hasDirectorCamera}
              onClick={() => onChangeCameraViewMode('director')}
              className={`py-1.5 px-2 rounded border text-[11px] font-medium disabled:opacity-40 ${
                cameraViewMode === 'director'
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                  : 'bg-[#0d1017] border-white/10 text-slate-300'
              }`}
            >
              Kamera Sinema (Rig)
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {RENDER_PRESETS.map((pid) => {
              const p = SCREEN_PREVIEW_PRESETS.find((x) => x.id === pid);
              if (!p) return null;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => onChangeScreenPreview(pid)}
                  className={`py-1 px-2 rounded border text-[10px] font-medium ${
                    screenPreview === pid
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-[#0d1017] border-white/10 text-slate-300 hover:bg-white/5'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Lighting & Shadow Quality */}
        <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
          <div className="font-semibold text-slate-200 flex items-center gap-1.5">
            <Sun className="w-3.5 h-3.5 text-amber-300" />
            Pencahayaan & Kualitas Bayangan
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                ['studio_dark', 'Studio Gelap'],
                ['studio_light', 'Studio Terang'],
                ['daylight_world', 'Siang'],
                ['sunset_world', 'Senja'],
                ['night_world', 'Malam'],
              ] as Array<[EnvironmentPreset, string]>
            ).map(([pid, lbl]) => (
              <button
                key={pid}
                type="button"
                onClick={() => onSelectEnvironmentPreset(pid)}
                className={`py-1 px-1.5 rounded border text-[10px] ${
                  environmentPreset === pid
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                    : 'bg-[#0d1017] border-white/10 text-slate-300 hover:bg-white/5'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <label className="block space-y-1 text-[10px]">
            <div className="flex justify-between text-slate-300">
              <span>Exposure (Kecerahan Render)</span>
              <span className="font-mono text-amber-300">{lightingConfig.exposure.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.8}
              step={0.02}
              value={lightingConfig.exposure}
              onChange={(e) => onUpdateLightingConfig({ exposure: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </label>
          <label className="block space-y-1 text-[10px]">
            <div className="flex justify-between text-slate-300">
              <span>Pantulan Lingkungan (IBL)</span>
              <span className="font-mono text-amber-300">{lightingConfig.envIntensity.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={lightingConfig.envIntensity}
              onChange={(e) => onUpdateLightingConfig({ envIntensity: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </label>
          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={lightingConfig.shadowsEnabled}
                onChange={(e) => onUpdateLightingConfig({ shadowsEnabled: e.target.checked })}
                className="accent-cyan-400"
              />
              Aktifkan Bayangan (Soft Shadows)
            </label>
            <button
              type="button"
              onClick={() => onUpdateLightingConfig({ ...LIGHTING_PRESETS[environmentPreset] })}
              className="text-[10px] text-slate-400 hover:text-slate-200 underline"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Final Output Actions */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={onDownloadPngRender}
            className="w-full py-2 px-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4" />
            Render & Unduh Gambar (.PNG)
          </button>
          <button
            type="button"
            onClick={onOpenVideoExport}
            className="w-full py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
          >
            <Film className="w-4 h-4" />
            Render Video Animasi (WebM / MP4)
          </button>
        </div>
      </div>
    </aside>
  );
};
