import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Repeat,
  KeyRound,
  Trash2,
  ChevronDown,
  ChevronUp,
  Zap,
  Copy,
  ClipboardPaste,
  Magnet,
  ZoomIn,
  ZoomOut,
  Spline,
} from 'lucide-react';
import { AudioClip, EasingType, Keyframe, SceneNodeMeta, SubtitleCue } from '../types/studio';
import { MotionPresetId } from '../engine/animationEngine';
import { BezierGraphEditor, BezierTuple } from './BezierGraphEditor';

interface TimelineDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  nodes: SceneNodeMeta[];
  selectedId: string | null;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  loopPlayback: boolean;
  playbackSpeed: number;
  autoKey: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  onToggleLoop: () => void;
  onChangeSpeed: (speed: number) => void;
  onChangeDuration: (dur: number) => void;
  onSeek: (time: number) => void;
  onToggleAutoKey: () => void;
  onAddKeyframe: () => void;
  onUpdateKeyframe: (nodeId: string, kfId: string, patch: Partial<Keyframe>) => void;
  onDeleteKeyframe: (nodeId: string, kfId: string) => void;
  onPasteKeyframe?: (nodeId: string, kf: Omit<Keyframe, 'id'>) => void;
  onApplyPreset: (nodeId: string, preset: MotionPresetId) => void;
  onSelectNode: (id: string) => void;
  audioClips?: AudioClip[];
  subtitles?: SubtitleCue[];
  onOpenAudioPanel?: () => void;
  expandedHeight?: boolean;
}

export const TimelineDock: React.FC<TimelineDockProps> = ({
  collapsed,
  onToggleCollapse,
  nodes,
  selectedId,
  currentTime,
  duration,
  isPlaying,
  loopPlayback,
  playbackSpeed,
  autoKey,
  onTogglePlay,
  onStop,
  onToggleLoop,
  onChangeSpeed,
  onChangeDuration,
  onSeek,
  onToggleAutoKey,
  onAddKeyframe,
  onUpdateKeyframe,
  onDeleteKeyframe,
  onPasteKeyframe,
  onApplyPreset,
  onSelectNode,
  audioClips = [],
  subtitles = [],
  onOpenAudioPanel,
  expandedHeight = false,
}) => {
  const trackContainerRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [selectedKfs, setSelectedKfs] = useState<Array<{ nodeId: string; kfId: string }>>([]);
  const [copiedKfs, setCopiedKfs] = useState<Array<Omit<Keyframe, 'id'> & { relOffset: number }>>([]);
  const [draggingBatch, setDraggingBatch] = useState<{
    anchorTime: number;
    items: Array<{ nodeId: string; kfId: string; origTime: number }>;
  } | null>(null);
  const [graphOpen, setGraphOpen] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [zoom, setZoom] = useState<number>(1);
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);

  const primaryKf = selectedKfs.length > 0 ? selectedKfs[selectedKfs.length - 1] : null;
  const isKfSelected = (nodeId: string, kfId: string) =>
    selectedKfs.some((s) => s.nodeId === nodeId && s.kfId === kfId);

  // Auto-scroll to the selected object's track whenever selection changes
  useEffect(() => {
    if (collapsed || !selectedId) return;
    const rowEl = rowRefs.current.get(selectedId);
    if (rowEl) {
      rowEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedId, collapsed, nodes.length]);

  const selectedNode = nodes.find((n) => n.id === selectedId) || null;
  const playheadPct = Math.max(0, Math.min(100, (currentTime / Math.max(0.01, duration)) * 100));
  const activeKfObj =
    primaryKf &&
    nodes
      .find((n) => n.id === primaryKf.nodeId)
      ?.keyframes.find((k) => k.id === primaryKf.kfId);

  const snapTime = (rawTime: number): number => {
    if (!snapEnabled) return Number(rawTime.toFixed(2));
    const subThreshold = Math.max(0.08, 0.14 / zoom);
    for (const cue of subtitles) {
      if (Math.abs(rawTime - cue.startTime) <= subThreshold) return Number(cue.startTime.toFixed(2));
      if (Math.abs(rawTime - cue.endTime) <= subThreshold) return Number(cue.endTime.toFixed(2));
    }
    const gridStep = zoom >= 2 ? 0.1 : 0.25;
    return Number(Math.max(0, Math.min(duration, Math.round(rawTime / gridStep) * gridStep)).toFixed(2));
  };

  const timeFromClientX = (clientX: number, applySnap = false) => {
    const el = trackContainerRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const raw = ratio * duration;
    return applySnap ? snapTime(raw) : Number(raw.toFixed(2));
  };

  const frameNumber = Math.round(currentTime * 30);

  if (collapsed) {
    return (
      <div className="h-9 shrink-0 bg-[#12161f] border-t border-white/10 px-4 flex items-center justify-between z-10">
        <div className="flex items-center gap-3 text-xs">
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-semibold"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Jeda' : 'Putar'}
          </button>
          <span className="font-mono text-slate-300">
            {currentTime.toFixed(2)}s / {duration.toFixed(1)}s · F{frameNumber}
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex items-center gap-1 text-xs text-slate-300 hover:text-white"
        >
          <ChevronUp className="w-4 h-4" />
          Buka Timeline Keyframe
        </button>
      </div>
    );
  }

  return (
    <section
      className={`${
        expandedHeight ? 'h-72' : 'h-52'
      } shrink-0 bg-[#12161f] border-t border-white/10 flex flex-col z-10 select-none transition-all`}
    >
      {/* Transport & Keyframe Toolbar */}
      <div className="h-10 px-3 border-b border-white/10 flex items-center justify-between gap-3 bg-[#151a25]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            title="Putar / Jeda (Space)"
            className="flex items-center gap-1.5 px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs whitespace-nowrap transition-colors"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Jeda' : 'Putar'}
          </button>
          <button
            type="button"
            onClick={onStop}
            title="Stop & Kembali ke Awal"
            className="p-1.5 rounded bg-[#1d2330] hover:bg-[#272f40] text-slate-300 border border-white/10"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            title="Loop Animasi"
            className={`p-1.5 rounded border transition-colors ${
              loopPlayback
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-[#1d2330] border-white/10 text-slate-400'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-white/10 mx-1" />

          <span className="font-mono text-xs text-amber-300 px-2 py-0.5 rounded bg-[#0d1017] border border-white/10">
            {currentTime.toFixed(2)}s · F{String(frameNumber).padStart(3, '0')}
          </span>

          <select
            value={playbackSpeed}
            onChange={(e) => onChangeSpeed(Number(e.target.value))}
            title="Kecepatan Putar"
            className="px-1.5 py-1 rounded bg-[#0d1017] border border-white/10 text-[11px] font-mono text-slate-300"
          >
            <option value={0.25}>0.25x</option>
            <option value={0.5}>0.5x</option>
            <option value={1}>1.0x</option>
            <option value={2}>2.0x</option>
          </select>

          <div className="flex items-center gap-1 text-[11px] text-slate-400 ml-1">
            <span>Durasi:</span>
            <input
              type="number"
              min={1}
              max={60}
              step={1}
              value={duration}
              onChange={(e) => onChangeDuration(Math.max(1, Number(e.target.value)))}
              className="w-12 px-1.5 py-0.5 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-200"
            />
            <span>dtk</span>
          </div>
        </div>

        {/* Keyframe Controls & Quick Presets */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleAutoKey}
            title="Auto-Key: rekam keyframe otomatis saat menggeser objek"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border whitespace-nowrap transition-colors ${
              autoKey
                ? 'bg-rose-500/20 border-rose-500 text-rose-200'
                : 'bg-[#1d2330] border-white/10 text-slate-400 hover:text-slate-200'
            }`}
          >
            Auto-Key {autoKey ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            disabled={!selectedNode}
            onClick={onAddKeyframe}
            title="Sisipkan Keyframe di waktu sekarang (I)"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 border border-sky-500/50 text-sky-200 text-xs font-medium whitespace-nowrap transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            + Keyframe
          </button>

          {selectedNode && (
            <div className="flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) {
                    onApplyPreset(selectedNode.id, e.target.value as MotionPresetId);
                  }
                }}
                className="px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-200"
              >
                <option value="">Preset Gerak Cepat...</option>
                {selectedNode.kind === 'camera' ? (
                  <>
                    <option value="cam_cinematic_orbit">Kamera Orbit Sinematik 360°</option>
                    <option value="cam_dolly_zoom">Efek Dolly Zoom (Vertigo)</option>
                    <option value="cam_crane_sweep">Kamera Crane Fly-Over</option>
                  </>
                ) : (
                  <>
                    <optgroup label="Animasi Explainer (di Playhead)">
                      <option value="pop_in_elastic">Pop-In Elastic</option>
                      <option value="pop_out_shrink">Pop-Out Hilang</option>
                      <option value="slide_in_left">Slide Dari Kiri</option>
                      <option value="slide_in_right">Slide Dari Kanan</option>
                      <option value="drop_squash">Jatuh & Squash</option>
                      <option value="pulse_highlight">Sorot Pulse Glow</option>
                    </optgroup>
                    <optgroup label="Gerak Berulang (Loop)">
                      <option value="turntable">Putar 360° (Turntable)</option>
                      <option value="hover_float">Melayang Halus (Hover)</option>
                      <option value="bounce_pop">Jatuh Memantul (Bounce)</option>
                      <option value="pendulum">Ayunan Pendulum</option>
                      <option value="orbit_path">Orbit Melingkar</option>
                    </optgroup>
                  </>
                )}
              </select>
            </div>
          )}

          <div className="flex items-center gap-0.5 pl-1 border-l border-white/10">
            <button
              type="button"
              onClick={() => setSnapEnabled((v) => !v)}
              title="Snap keyframe ke grid (0.25s) & cue subtitle"
              className={`p-1 rounded border transition-colors ${
                snapEnabled
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                  : 'bg-[#1d2330] border-white/10 text-slate-400'
              }`}
            >
              <Magnet className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
              disabled={zoom <= 1}
              title="Zoom Out Timeline"
              className="p-1 rounded hover:bg-white/10 disabled:opacity-35 text-slate-300"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[10px] font-mono text-slate-400 w-7 text-center">{zoom.toFixed(1)}x</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
              disabled={zoom >= 3}
              title="Zoom In Timeline"
              className="p-1 rounded hover:bg-white/10 disabled:opacity-35 text-slate-300"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeKfObj && primaryKf && (
            <div className="flex items-center gap-1 pl-2 border-l border-white/10">
              {selectedKfs.length > 1 && (
                <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-[10px] font-mono text-sky-200">
                  {selectedKfs.length} KF
                </span>
              )}
              <select
                value={activeKfObj.easing}
                onChange={(e) => {
                  const nextEasing = e.target.value as EasingType;
                  const patch: Partial<Keyframe> =
                    nextEasing === 'custom'
                      ? { easing: 'custom', cubicBezier: activeKfObj.cubicBezier ?? [0.25, 0.1, 0.25, 1] }
                      : { easing: nextEasing };
                  selectedKfs.forEach((sel) => onUpdateKeyframe(sel.nodeId, sel.kfId, patch));
                  if (nextEasing === 'custom') setGraphOpen(true);
                }}
                className="px-1.5 py-1 rounded bg-[#0d1017] border border-amber-500/40 text-[11px] text-amber-200"
              >
                <option value="linear">Linear</option>
                <option value="easeIn">Ease In</option>
                <option value="easeOut">Ease Out</option>
                <option value="easeInOut">Ease In-Out</option>
                <option value="bounce">Bounce</option>
                <option value="elastic">Elastic</option>
                <option value="custom">Custom Bezier</option>
              </select>
              <button
                type="button"
                onClick={() => setGraphOpen((v) => !v)}
                title="Buka Graph Editor (Kurva Cubic-Bezier)"
                className={`p-1 rounded border transition-colors ${
                  graphOpen
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'border-transparent hover:bg-white/10 text-amber-300'
                }`}
              >
                <Spline className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const resolved: Keyframe[] = [];
                  for (const sel of selectedKfs) {
                    const kf = nodes.find((n) => n.id === sel.nodeId)?.keyframes.find((k) => k.id === sel.kfId);
                    if (kf) resolved.push(kf);
                  }
                  if (resolved.length === 0) return;
                  const minT = Math.min(...resolved.map((k) => k.time));
                  setCopiedKfs(
                    resolved.map((k) => {
                      const { id: _ignore, ...rest } = k;
                      return { ...rest, relOffset: Number((k.time - minT).toFixed(2)) };
                    })
                  );
                }}
                title={selectedKfs.length > 1 ? `Salin ${selectedKfs.length} Keyframe` : 'Salin Keyframe Dipilih'}
                className="p-1 rounded hover:bg-white/10 text-sky-300"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  selectedKfs.forEach((sel) => onDeleteKeyframe(sel.nodeId, sel.kfId));
                  setSelectedKfs([]);
                  setGraphOpen(false);
                }}
                title={selectedKfs.length > 1 ? `Hapus ${selectedKfs.length} Keyframe` : 'Hapus Keyframe Dipilih'}
                className="p-1 rounded hover:bg-red-500/20 text-red-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {copiedKfs.length > 0 && selectedNode && onPasteKeyframe && (
            <button
              type="button"
              onClick={() => {
                copiedKfs.forEach((item) => {
                  const { relOffset, ...rest } = item;
                  onPasteKeyframe(selectedNode.id, {
                    ...rest,
                    time: Number(Math.min(duration, currentTime + relOffset).toFixed(2)),
                  });
                });
              }}
              title={`Tempel ${copiedKfs.length} keyframe mulai di ${currentTime.toFixed(2)}s`}
              className="flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-[11px] font-medium whitespace-nowrap"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              Tempel{copiedKfs.length > 1 ? ` (${copiedKfs.length})` : ''}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            title="Lipat Timeline"
            className="p-1 rounded hover:bg-white/10 text-slate-400"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Unified Dopesheet Scroll Area (Sticky Ruler + Synced Track Labels & Keyframe Lanes) */}
      <div
        className="flex-1 overflow-auto bg-[#0d1017]"
        onPointerMove={(e) => {
          if (scrubbing) {
            onSeek(timeFromClientX(e.clientX, false));
          } else if (draggingBatch) {
            const targetAnchor = timeFromClientX(e.clientX, true);
            const delta = targetAnchor - draggingBatch.anchorTime;
            draggingBatch.items.forEach((it) => {
              const nextT = Number(Math.max(0, Math.min(duration, it.origTime + delta)).toFixed(2));
              onUpdateKeyframe(it.nodeId, it.kfId, { time: nextT });
            });
          }
        }}
        onPointerUp={() => {
          setScrubbing(false);
          setDraggingBatch(null);
        }}
        onPointerLeave={() => {
          setScrubbing(false);
          setDraggingBatch(null);
        }}
      >
        <div
          className="min-h-full flex flex-col"
          style={{ width: zoom > 1 ? `calc(12rem + (100% - 12rem) * ${zoom})` : '100%' }}
        >
          {/* Sticky Header: Track Column Title + Time Ruler */}
          <div className="sticky top-0 z-30 flex h-6 shrink-0 border-b border-white/10 bg-[#141923]">
            <div className="sticky left-0 z-40 w-48 shrink-0 px-3 flex items-center text-[10px] font-mono text-slate-400 border-r border-white/10 bg-[#11151e]">
              OBJEK / TRACK
            </div>
            <div
              ref={trackContainerRef}
              onPointerDown={(e) => {
                setScrubbing(true);
                onSeek(timeFromClientX(e.clientX));
              }}
              className="flex-1 relative cursor-ew-resize bg-[#141923] overflow-hidden"
            >
              {Array.from({ length: Math.min(40, Math.ceil(duration * zoom) + 1) }, (_, i) => {
                const count = Math.max(1, Math.min(39, Math.ceil(duration * zoom)));
                const stepT = (i / count) * duration;
                const pct = (stepT / duration) * 100;
                return (
                  <div
                    key={i}
                    style={{ left: `${pct}%` }}
                    className="absolute top-0 bottom-0 border-l border-white/15 pl-1 text-[10px] font-mono text-slate-400 flex items-center pointer-events-none whitespace-nowrap"
                  >
                    {stepT.toFixed(1)}s
                  </div>
                );
              })}

              {/* Playhead Cap pinned in sticky ruler */}
              <div
                style={{ left: `${playheadPct}%` }}
                className="absolute top-0 bottom-0 w-px bg-amber-400 pointer-events-none z-20"
              >
                <div className="w-2.5 h-3 -ml-[5px] bg-amber-400 rounded-b-sm" />
              </div>
            </div>
          </div>

          {/* Unified Track Rows + Full-Height Playhead Line */}
          <div className="relative flex-1 flex">
            {/* Subtle left column background extension when few rows exist */}
            <div className="pointer-events-none absolute top-0 bottom-0 left-0 w-48 border-r border-white/10 bg-[#11151e]" />

            <div className="relative z-10 flex-1 flex flex-col">
              {/* Compact Audio Tracks */}
              {audioClips.map((clip) => {
                const leftPct = Math.max(0, Math.min(100, (clip.startTime / Math.max(0.01, duration)) * 100));
                const widthPct = Math.max(
                  1,
                  Math.min(100 - leftPct, (clip.duration / Math.max(0.01, duration)) * 100)
                );
                const barColor =
                  clip.kind === 'bgm'
                    ? 'bg-sky-500/35 border-sky-400/60 text-sky-100'
                    : clip.kind === 'sfx'
                    ? 'bg-violet-500/35 border-violet-400/60 text-violet-100'
                    : 'bg-emerald-500/35 border-emerald-400/60 text-emerald-100';
                return (
                  <div
                    key={clip.id}
                    className={`flex h-7 shrink-0 border-b border-white/5 ${
                      clip.muted ? 'opacity-45' : ''
                    }`}
                  >
                    <div
                      onClick={() => onOpenAudioPanel?.()}
                      title="Klik untuk edit track audio"
                      className="w-48 shrink-0 px-3 flex items-center justify-between text-[11px] border-r border-white/10 bg-[#0f161d] text-emerald-300 cursor-pointer hover:bg-white/5"
                    >
                      <span className="truncate">♪ {clip.name}</span>
                      <span className="text-[9px] font-mono uppercase text-slate-400 ml-1">
                        {clip.kind === 'voiceover' ? 'VO' : clip.kind}
                      </span>
                    </div>
                    <div
                      onClick={(e) => onSeek(timeFromClientX(e.clientX))}
                      className="flex-1 relative cursor-pointer bg-[#0b1016]"
                    >
                      <div
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSeek(clip.startTime);
                        }}
                        title={`${clip.name} (${clip.startTime.toFixed(1)}s – ${(clip.startTime + clip.duration).toFixed(1)}s)`}
                        className={`absolute top-1 bottom-1 rounded border px-1.5 flex items-center text-[9px] font-medium truncate ${barColor}`}
                      >
                        {clip.name}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Compact Subtitle Track */}
              {subtitles.length > 0 && (
                <div className="flex h-7 shrink-0 border-b border-white/10">
                  <div
                    onClick={() => onOpenAudioPanel?.()}
                    title="Klik untuk edit subtitle"
                    className="w-48 shrink-0 px-3 flex items-center justify-between text-[11px] border-r border-white/10 bg-[#17150f] text-amber-300 cursor-pointer hover:bg-white/5"
                  >
                    <span className="truncate">CC Subtitle</span>
                    <span className="text-[9px] font-mono text-amber-400/80">{subtitles.length}</span>
                  </div>
                  <div
                    onClick={(e) => onSeek(timeFromClientX(e.clientX))}
                    className="flex-1 relative cursor-pointer bg-[#100f0c]"
                  >
                    {subtitles.map((cue) => {
                      const leftPct = Math.max(0, Math.min(100, (cue.startTime / Math.max(0.01, duration)) * 100));
                      const widthPct = Math.max(
                        1.2,
                        Math.min(100 - leftPct, ((cue.endTime - cue.startTime) / Math.max(0.01, duration)) * 100)
                      );
                      return (
                        <div
                          key={cue.id}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSeek(cue.startTime);
                          }}
                          title={`${cue.startTime.toFixed(1)}s–${cue.endTime.toFixed(1)}s: ${cue.text}`}
                          className="absolute top-1 bottom-1 rounded bg-amber-500/25 border border-amber-400/50 px-1 flex items-center text-[9px] text-amber-100 truncate"
                        >
                          {cue.text}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {nodes.map((node) => {
                const isSelected = node.id === selectedId;
                return (
                  <div
                    key={node.id}
                    ref={(el) => {
                      if (el) {
                        rowRefs.current.set(node.id, el);
                      } else {
                        rowRefs.current.delete(node.id);
                      }
                    }}
                    className={`flex h-8 shrink-0 border-b border-white/5 scroll-mt-6 transition-colors ${
                      isSelected ? 'bg-amber-500/10' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    {/* Left Track Label */}
                    <div
                      onClick={() => onSelectNode(node.id)}
                      className={`w-48 shrink-0 px-3 flex items-center justify-between text-xs border-r border-white/10 cursor-pointer ${
                        isSelected
                          ? 'bg-amber-500/20 text-amber-200 font-medium border-l-2 border-l-amber-400 pl-2.5'
                          : 'bg-[#11151e] text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <span className="truncate">{node.name}</span>
                      <span
                        className={`text-[10px] font-mono ml-2 shrink-0 ${
                          isSelected ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {node.keyframes.length}
                      </span>
                    </div>

                    {/* Right Keyframe Lane */}
                    <div
                      onClick={(e) => {
                        onSelectNode(node.id);
                        onSeek(timeFromClientX(e.clientX));
                      }}
                      className="flex-1 relative cursor-pointer"
                    >
                      {/* Bar connecting first and last keyframe */}
                      {node.keyframes.length >= 2 && (() => {
                        const times = node.keyframes.map((k) => k.time);
                        const minT = Math.min(...times);
                        const maxT = Math.max(...times);
                        const leftPct = (minT / duration) * 100;
                        const widthPct = ((maxT - minT) / duration) * 100;
                        return (
                          <div
                            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            className={`absolute top-1/2 -translate-y-1/2 h-1.5 rounded pointer-events-none ${
                              isSelected ? 'bg-amber-400/40' : 'bg-amber-500/25'
                            }`}
                          />
                        );
                      })()}

                      {/* Diamond Keyframes (Shift/Ctrl+klik untuk multi-select & geser bareng) */}
                      {node.keyframes.map((kf) => {
                        const leftPct = Math.max(0, Math.min(100, (kf.time / duration) * 100));
                        const isKfSel = isKfSelected(node.id, kf.id);
                        return (
                          <button
                            key={kf.id}
                            type="button"
                            title={`${kf.time.toFixed(2)}s (${kf.easing}) — Seret untuk pindah · Shift/Ctrl+klik pilih banyak`}
                            style={{ left: `${leftPct}%` }}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              onSelectNode(node.id);
                              const multi = e.shiftKey || e.ctrlKey || e.metaKey;
                              let nextSel: Array<{ nodeId: string; kfId: string }>;
                              if (multi) {
                                if (isKfSel) {
                                  nextSel = selectedKfs.filter(
                                    (s) => !(s.nodeId === node.id && s.kfId === kf.id)
                                  );
                                } else {
                                  nextSel = [...selectedKfs, { nodeId: node.id, kfId: kf.id }];
                                }
                              } else if (isKfSel && selectedKfs.length > 1) {
                                // Keep multi-selection intact when dragging one of the selected keyframes
                                nextSel = selectedKfs;
                              } else {
                                nextSel = [{ nodeId: node.id, kfId: kf.id }];
                              }
                              setSelectedKfs(nextSel);
                              const dragItems = nextSel
                                .map((s) => {
                                  const found = nodes
                                    .find((n) => n.id === s.nodeId)
                                    ?.keyframes.find((k) => k.id === s.kfId);
                                  return found
                                    ? { nodeId: s.nodeId, kfId: s.kfId, origTime: found.time }
                                    : null;
                                })
                                .filter((x): x is { nodeId: string; kfId: string; origTime: number } => Boolean(x));
                              if (dragItems.length > 0 && !multi) {
                                setDraggingBatch({ anchorTime: kf.time, items: dragItems });
                              }
                              onSeek(kf.time);
                            }}
                            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rotate-45 border transition-transform ${
                              isKfSel
                                ? 'bg-sky-400 border-white scale-125 z-10'
                                : kf.easing === 'custom'
                                ? 'bg-violet-400 border-slate-950 hover:scale-125'
                                : 'bg-amber-400 border-slate-950 hover:scale-125'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Continuous Playhead Vertical Line across all track lanes */}
            <div className="pointer-events-none absolute top-0 bottom-0 left-48 right-0 z-20 overflow-hidden">
              <div
                style={{ left: `${playheadPct}%` }}
                className="absolute top-0 bottom-0 w-px bg-amber-400"
              />
            </div>
          </div>
        </div>
      </div>

      {graphOpen && activeKfObj && (
        <BezierGraphEditor
          easing={activeKfObj.easing}
          value={(activeKfObj.cubicBezier ?? [0.25, 0.1, 0.25, 1]) as BezierTuple}
          selectedCount={selectedKfs.length}
          onChange={(nextEasing, nextBezier) => {
            selectedKfs.forEach((sel) =>
              onUpdateKeyframe(sel.nodeId, sel.kfId, {
                easing: nextEasing,
                cubicBezier: nextBezier,
              })
            );
          }}
          onClose={() => setGraphOpen(false)}
        />
      )}
    </section>
  );
};
