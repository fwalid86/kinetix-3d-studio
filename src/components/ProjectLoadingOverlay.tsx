import React from 'react';
import { Box, CheckCircle2, Layers, Loader2, Sparkles, X } from 'lucide-react';

export interface ProjectLoadingState {
  loadSeq: number;
  title: string;
  phaseLabel: string;
  detailLabel: string;
  percent: number;
  completedAssets: number;
  totalAssets: number;
  downloadedBytes?: number;
  totalBytes?: number;
  status: 'loading' | 'completed';
}

interface ProjectLoadingOverlayProps {
  state: ProjectLoadingState | null;
  onDismiss?: () => void;
}

function formatMegabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 10) return `${mb.toFixed(1)} MB`;
  if (mb >= 0.1) return `${mb.toFixed(2)} MB`;
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
}

export const ProjectLoadingOverlay: React.FC<ProjectLoadingOverlayProps> = ({
  state,
  onDismiss,
}) => {
  if (!state) return null;

  const pct = Math.max(0, Math.min(100, Math.round(state.percent)));
  const isDone = state.status === 'completed' || pct >= 100;
  const hasAssets = state.totalAssets > 0;
  const hasByteTelemetry =
    typeof state.totalBytes === 'number' &&
    state.totalBytes > 0 &&
    typeof state.downloadedBytes === 'number';

  const stage1Done = pct >= 15;
  const stage2Done = hasAssets ? state.completedAssets >= state.totalAssets : pct >= 75;
  const stage3Done = isDone;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Memuat proyek ${state.title} (${pct}%)`}
      className="fixed inset-0 z-[70] bg-[#080a0f]/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#12161f] border border-white/15 shadow-2xl overflow-hidden text-slate-100">
        {/* Top Accent Strip */}
        <div
          className={`h-1 w-full transition-colors duration-300 ${
            isDone
              ? 'bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-300'
              : 'bg-gradient-to-r from-amber-500 via-amber-400 to-sky-400'
          }`}
        />

        <div className="p-5 space-y-4">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors duration-300 ${
                  isDone
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-400'
                    : 'bg-amber-500/15 border-amber-400/40 text-amber-400'
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <Loader2 className="w-5 h-5 animate-spin" />
                )}
              </div>

              <div className="min-w-0">
                <div className="text-[10px] font-semibold tracking-wider uppercase text-amber-400/90 flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3" />
                  <span>{isDone ? 'Proyek Siap' : 'Memuat Proyek 3D'}</span>
                </div>
                <h2 className="text-sm font-bold text-slate-100 truncate mt-0.5">
                  {state.title}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`text-xl font-bold font-mono tabular-nums ${
                  isDone ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {pct}%
              </span>
              {onDismiss && !isDone && (
                <button
                  type="button"
                  onClick={onDismiss}
                  title="Muat di latar belakang"
                  className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-slate-200 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Main Progress Bar */}
          <div className="space-y-2">
            <div className="h-2.5 w-full rounded-full bg-[#090c12] border border-white/10 overflow-hidden p-0.5">
              <div
                className={`h-full rounded-full transition-all duration-200 ease-out ${
                  isDone
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-300'
                    : 'bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300'
                }`}
                style={{ width: `${Math.max(3, pct)}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-200 font-medium truncate">{state.phaseLabel}</span>
              <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                {hasByteTelemetry && (
                  <span className="text-slate-400">
                    {formatMegabytes(state.downloadedBytes!)} / {formatMegabytes(state.totalBytes!)}
                  </span>
                )}
                {hasAssets && (
                  <span className="px-1.5 py-0.5 rounded bg-[#1b2230] border border-white/10 text-amber-200">
                    {Math.min(state.completedAssets, state.totalAssets)}/{state.totalAssets} aset
                  </span>
                )}
              </div>
            </div>

            <p className="text-[11px] text-slate-400 truncate">{state.detailLabel}</p>
          </div>

          {/* 3-Step Pipeline Indicator */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-[11px]">
            <div
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border ${
                stage1Done
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-[#0e121a] border-white/10 text-slate-400'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Scene</span>
            </div>

            <div
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border ${
                stage2Done
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : stage1Done
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  : 'bg-[#0e121a] border-white/10 text-slate-400'
              }`}
            >
              <Box className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Aset 3D</span>
            </div>

            <div
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border ${
                stage3Done
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : stage2Done
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  : 'bg-[#0e121a] border-white/10 text-slate-400'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Viewport</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
