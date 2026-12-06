import React, { useState } from 'react';
import { Film, Download, X, Image, Box } from 'lucide-react';
import { StoryboardTransitionType, VideoExportConfig } from '../types/studio';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  duration: number;
  previewDims: { width: number; height: number };
  audioClipCount?: number;
  subtitleCount?: number;
  storyboardSceneCount?: number;
  storyboardTotalDuration?: number;
  storyboardAudioCount?: number;
  storyboardSubtitleCount?: number;
  initialScope?: 'active' | 'storyboard';
  onStartVideoExport: (config: VideoExportConfig, onProgress: (pct: number, text: string) => void) => Promise<{ usedFallbackWebm?: boolean }>;
  onExportPng: () => void;
  onExportSceneGlb: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  duration,
  previewDims,
  audioClipCount = 0,
  subtitleCount = 0,
  storyboardSceneCount = 0,
  storyboardTotalDuration = 0,
  storyboardAudioCount = 0,
  storyboardSubtitleCount = 0,
  initialScope = 'active',
  onStartVideoExport,
  onExportPng,
  onExportSceneGlb,
}) => {
  const [format, setFormat] = useState<'mp4' | 'webm'>('mp4');
  const [fps, setFps] = useState<24 | 30 | 60>(30);
  const [resolution, setResolution] = useState<'720p' | '1080p' | 'match_preview'>('720p');
  const [cleanRender, setCleanRender] = useState(true);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [exportScope, setExportScope] = useState<'active' | 'storyboard'>(initialScope);
  const [transitionType, setTransitionType] = useState<StoryboardTransitionType>('fade_black');
  const [transitionDuration, setTransitionDuration] = useState<number>(0.32);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [etaText, setEtaText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const exportStartRef = React.useRef<number>(0);

  React.useEffect(() => {
    if (isOpen) {
      setExportScope(storyboardSceneCount >= 2 ? initialScope : 'active');
    }
  }, [isOpen, initialScope, storyboardSceneCount]);

  if (!isOpen) return null;

  const isStoryboardExport = storyboardSceneCount >= 2 && exportScope === 'storyboard';
  const effectiveDuration = isStoryboardExport ? storyboardTotalDuration : duration;
  const effectiveAudioCount = isStoryboardExport ? storyboardAudioCount : audioClipCount;
  const effectiveSubCount = isStoryboardExport ? storyboardSubtitleCount : subtitleCount;

  const handleExport = async () => {
    exportStartRef.current = performance.now();
    setExporting(true);
    setProgress(0);
    setEtaText('');
    setErrorMsg('');
    setStatusText(
      isStoryboardExport
        ? `Menyiapkan render gabungan ${storyboardSceneCount} scene...`
        : 'Memulai render...'
    );
    try {
      const res = await onStartVideoExport(
        {
          format,
          fps,
          resolution,
          cleanRender,
          includeAudio,
          burnSubtitles,
          exportScope: isStoryboardExport ? 'storyboard' : 'active',
          fadeTransition: isStoryboardExport ? transitionType !== 'none' : false,
          transitionType: isStoryboardExport ? transitionType : 'none',
          transitionDuration: isStoryboardExport ? transitionDuration : 0,
        },
        (pct, text) => {
          setProgress(pct);
          setStatusText(text);
          if (pct >= 3 && pct < 100 && exportStartRef.current > 0) {
            const elapsedSec = (performance.now() - exportStartRef.current) / 1000;
            const remSec = Math.max(0, Math.round((elapsedSec * (100 - pct)) / pct));
            if (remSec >= 60) {
              const m = Math.floor(remSec / 60);
              const s = remSec % 60;
              setEtaText(`~${m}m ${s}d tersisa`);
            } else {
              setEtaText(`~${remSec}d tersisa`);
            }
          } else if (pct >= 100) {
            setEtaText('Selesai');
          }
        }
      );
      if (res.usedFallbackWebm) {
        setStatusText('Browser tidak mendukung encoder MP4 langsung — diekspor sebagai WebM.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengekspor video.');
      setEtaText('');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg rounded-xl bg-[#141821] border border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Film className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100">Export Animasi & Aset 3D</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={exporting}
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {storyboardSceneCount >= 2 && (
            <div>
              <label className="block text-slate-400 mb-1.5">Cakupan Render</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => setExportScope('active')}
                  className={`py-2 px-2.5 rounded-lg border text-left transition-colors ${
                    !isStoryboardExport
                      ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                      : 'bg-[#1a202c] border-white/10 text-slate-300'
                  }`}
                >
                  <div className="font-semibold">Scene Aktif Saja</div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {duration.toFixed(1)} detik
                  </div>
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => setExportScope('storyboard')}
                  className={`py-2 px-2.5 rounded-lg border text-left transition-colors ${
                    isStoryboardExport
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#1a202c] border-white/10 text-slate-300'
                  }`}
                >
                  <div className="font-semibold">Gabung Storyboard</div>
                  <div className="text-[10px] font-mono text-sky-300">
                    {storyboardSceneCount} scene · {storyboardTotalDuration.toFixed(1)}s
                  </div>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1.5">Format Video</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['mp4', 'webm'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    disabled={exporting}
                    onClick={() => setFormat(fmt)}
                    className={`py-2 rounded-lg font-semibold uppercase border transition-colors ${
                      format === fmt
                        ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                        : 'bg-[#1a202c] border-white/10 text-slate-300 hover:bg-[#232b3b]'
                    }`}
                  >
                    .{fmt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-slate-400 mb-1.5">Frame Rate (FPS)</label>
              <div className="grid grid-cols-3 gap-1.5">
                {([24, 30, 60] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    disabled={exporting}
                    onClick={() => setFps(f)}
                    className={`py-2 rounded-lg font-mono border transition-colors ${
                      fps === f
                        ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                        : 'bg-[#1a202c] border-white/10 text-slate-300 hover:bg-[#232b3b]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1.5">Resolusi Layar Output</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => setResolution('720p')}
                className={`py-2 px-2.5 rounded-lg border text-left transition-colors ${
                  resolution === '720p'
                    ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                    : 'bg-[#1a202c] border-white/10 text-slate-300'
                }`}
              >
                <div className="font-semibold">HD 720p</div>
                <div className="text-[11px] font-mono text-slate-400">1280×720</div>
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => setResolution('1080p')}
                className={`py-2 px-2.5 rounded-lg border text-left transition-colors ${
                  resolution === '1080p'
                    ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                    : 'bg-[#1a202c] border-white/10 text-slate-300'
                }`}
              >
                <div className="font-semibold">Full HD 1080p</div>
                <div className="text-[11px] font-mono text-slate-400">1920×1080</div>
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => setResolution('match_preview')}
                className={`py-2 px-2.5 rounded-lg border text-left transition-colors ${
                  resolution === 'match_preview'
                    ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                    : 'bg-[#1a202c] border-white/10 text-slate-300'
                }`}
              >
                <div className="font-semibold">Sesuai Layar</div>
                <div className="text-[11px] font-mono text-slate-400">
                  {previewDims.width}×{previewDims.height}
                </div>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center justify-between p-2.5 rounded-lg bg-[#1a202c] border border-white/10 cursor-pointer">
              <div>
                <div className="font-medium text-slate-200">Clean Render (Sembunyikan Grid, Safe-Zone & Gizmo)</div>
                <div className="text-[11px] text-slate-400">
                  Total durasi render: {effectiveDuration.toFixed(1)} detik
                  {isStoryboardExport ? ` (${storyboardSceneCount} scene)` : ''}
                </div>
              </div>
              <input
                type="checkbox"
                checked={cleanRender}
                onChange={(e) => setCleanRender(e.target.checked)}
                className="rounded border-white/20"
              />
            </label>

            {isStoryboardExport && (
              <div className="p-2.5 rounded-lg bg-sky-500/10 border border-sky-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-medium text-sky-200">Transisi Antar-Scene</div>
                  {transitionType !== 'none' && (
                    <span className="text-[10px] font-mono text-sky-300">
                      {transitionDuration.toFixed(2)} dtk
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      { id: 'none', label: 'Potong' },
                      { id: 'fade_black', label: 'Fade Hitam' },
                      { id: 'white_flash', label: 'Flash Putih' },
                      { id: 'slide_left', label: 'Geser Kiri' },
                      { id: 'zoom_cut', label: 'Zoom Cut' },
                    ] as Array<{ id: StoryboardTransitionType; label: string }>
                  ).map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      disabled={exporting}
                      onClick={() => setTransitionType(tr.id)}
                      className={`py-1.5 px-1 rounded text-[10px] font-medium border transition-colors ${
                        transitionType === tr.id
                          ? 'bg-sky-500/30 border-sky-400 text-sky-100'
                          : 'bg-[#121826] border-white/10 text-slate-300 hover:bg-[#1a2234]'
                      }`}
                    >
                      {tr.label}
                    </button>
                  ))}
                </div>
                {transitionType !== 'none' && (
                  <div className="flex items-center gap-2 text-[10px] text-sky-200/80">
                    <span>Durasi:</span>
                    <input
                      type="range"
                      min={0.15}
                      max={0.6}
                      step={0.05}
                      value={transitionDuration}
                      disabled={exporting}
                      onChange={(e) => setTransitionDuration(Number(e.target.value))}
                      className="flex-1 accent-sky-400"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between p-2.5 rounded-lg bg-[#1a202c] border border-white/10 cursor-pointer">
                <div>
                  <div className="font-medium text-slate-200">Sertakan Audio</div>
                  <div className="text-[10px] text-emerald-400">{effectiveAudioCount} track aktif</div>
                </div>
                <input
                  type="checkbox"
                  checked={includeAudio}
                  onChange={(e) => setIncludeAudio(e.target.checked)}
                  className="rounded border-white/20"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-[#1a202c] border border-white/10 cursor-pointer">
                <div>
                  <div className="font-medium text-slate-200">Tempel Subtitle</div>
                  <div className="text-[10px] text-amber-400">{effectiveSubCount} baris teks</div>
                </div>
                <input
                  type="checkbox"
                  checked={burnSubtitles}
                  onChange={(e) => setBurnSubtitles(e.target.checked)}
                  className="rounded border-white/20"
                />
              </label>
            </div>
          </div>

          {statusText && (
            <div className="space-y-1.5">
              <div className="flex justify-between items-center gap-2 text-[11px] text-slate-300">
                <span className="truncate">{statusText}</span>
                <span className="font-mono shrink-0 text-amber-300">
                  {progress}%{etaText ? ` · ${etaText}` : ''}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExportPng}
                disabled={exporting}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] text-slate-200 border border-white/10 transition-colors"
              >
                <Image className="w-3.5 h-3.5" />
                Snapshot PNG
              </button>
              <button
                type="button"
                onClick={onExportSceneGlb}
                disabled={exporting}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] text-slate-200 border border-white/10 transition-colors"
              >
                <Box className="w-3.5 h-3.5" />
                Scene .GLB
              </button>
            </div>

            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold transition-colors"
            >
              <Download className="w-4 h-4" />
              {exporting ? 'Merender...' : `Export .${format.toUpperCase()}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
