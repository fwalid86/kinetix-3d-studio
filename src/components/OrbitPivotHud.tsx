import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Box,
  ChevronDown,
  Crosshair,
  Focus,
  LocateFixed,
  MousePointerClick,
  Orbit,
  RotateCcw,
  Target,
} from 'lucide-react';
import { OrbitPivotMode, StudioMode, Vec3Tuple } from '../types/studio';
import { CursorSnapAlignMode } from '../engine/spatialPlacement';

interface OrbitPivotHudProps {
  orbitPivotMode: OrbitPivotMode;
  orbitTarget: Vec3Tuple;
  cursor3D: Vec3Tuple;
  placeOrbitPivotMode: boolean;
  hasSelection: boolean;
  selectedLabel?: string;
  studioMode: StudioMode;
  subSelectionCount?: number;
  onChangeOrbitPivotMode: (mode: OrbitPivotMode) => void;
  onTogglePickSurfacePivot: () => void;
  onSetCustomOrbitTarget: (target: Vec3Tuple) => void;
  onFocusSelection: () => void;
  onFocusCursor: () => void;
  onSnapCursorToSelection: () => void;
  onSnapSelectionToCursor?: (alignMode?: CursorSnapAlignMode) => void;
  onSetCursor3D?: (pos: Vec3Tuple) => void;
  onResetCursorAndOrbit: () => void;
}

const MODE_OPTIONS: Array<{
  id: OrbitPivotMode;
  label: string;
  shortDesc: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'free',
    label: 'Bebas',
    shortDesc: 'Geser & pan bebas (klik kanan) atau klik titik permukaan',
    icon: Orbit,
  },
  {
    id: 'selected',
    label: 'Objek',
    shortDesc: 'Orbit Around Selection: poros mengikuti objek / vertex / face terpilih',
    icon: Box,
  },
  {
    id: 'cursor',
    label: 'Kursor',
    shortDesc: 'Poros orbit selalu mengunci ke posisi 3D Cursor',
    icon: Crosshair,
  },
  {
    id: 'origin',
    label: 'Origin',
    shortDesc: 'Poros orbit tetap pada titik pusat dunia (0, 0, 0)',
    icon: LocateFixed,
  },
];

export const OrbitPivotHud: React.FC<OrbitPivotHudProps> = ({
  orbitPivotMode,
  orbitTarget,
  cursor3D,
  placeOrbitPivotMode,
  hasSelection,
  selectedLabel,
  studioMode,
  subSelectionCount = 0,
  onChangeOrbitPivotMode,
  onTogglePickSurfacePivot,
  onSetCustomOrbitTarget,
  onFocusSelection,
  onFocusCursor,
  onSnapCursorToSelection,
  onSnapSelectionToCursor,
  onSetCursor3D,
  onResetCursorAndOrbit,
}) => {
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!expanded) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [expanded]);

  const activeMeta =
    MODE_OPTIONS.find((m) => m.id === orbitPivotMode) ?? MODE_OPTIONS[0];

  const handleAxisChange = (axis: 0 | 1 | 2, raw: string) => {
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    const clamped =
      axis === 1
        ? Math.max(-5, Math.min(50, num))
        : Math.max(-72, Math.min(72, num));
    const next: Vec3Tuple = [...orbitTarget];
    next[axis] = Number(clamped.toFixed(2));
    onSetCustomOrbitTarget(next);
  };

  const handleCursorAxisChange = (axis: 0 | 1 | 2, raw: string) => {
    if (!onSetCursor3D) return;
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    const clamped =
      axis === 1
        ? Math.max(-5, Math.min(50, num))
        : Math.max(-72, Math.min(72, num));
    const next: Vec3Tuple = [...cursor3D];
    next[axis] = Number(clamped.toFixed(2));
    onSetCursor3D(next);
  };

  return (
    <div
      ref={rootRef}
      className="absolute top-2.5 right-3 z-20 flex flex-col items-end gap-1.5 select-none"
    >
      {/* Compact Blender-style Orbit Pivot Bar */}
      <div className="flex items-center gap-0.5 p-1 rounded-lg bg-[#12161f]/95 border border-white/12 shadow-xl">
        <span
          className="hidden md:flex items-center gap-1 px-1.5 text-[10px] font-semibold text-sky-300/90 border-r border-white/10 mr-0.5 whitespace-nowrap"
          title="Pusat Poros Orbit Kamera"
        >
          <Orbit className="w-3 h-3" />
          <span>Poros</span>
        </span>

        {MODE_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = orbitPivotMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeOrbitPivotMode(opt.id)}
              title={opt.shortDesc}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span>{opt.label}</span>
            </button>
          );
        })}

        <div className="w-px h-4 bg-white/10 mx-0.5" />

        <button
          type="button"
          onClick={onTogglePickSurfacePivot}
          title="Klik langsung permukaan objek / lantai untuk dijadikan pusat orbit (Alt+Shift+Klik)"
          className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium transition-colors whitespace-nowrap ${
            placeOrbitPivotMode
              ? 'bg-amber-500 text-slate-950 font-semibold'
              : 'text-amber-300 hover:bg-white/10'
          }`}
        >
          <Target className="w-3 h-3 shrink-0" />
          <span className="hidden sm:inline">
            {placeOrbitPivotMode ? 'Klik Scene...' : 'Pilih Titik'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setExpanded((o) => !o)}
          title="Pengaturan detail poros orbit & snap 3D Cursor (Blender Shift+S)"
          className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-mono transition-colors ${
            expanded
              ? 'bg-white/15 text-white'
              : 'text-slate-400 hover:bg-white/10 hover:text-slate-200'
          }`}
        >
          <span className="hidden lg:inline text-[9px] tabular-nums">
            ({orbitTarget[0].toFixed(1)}, {orbitTarget[1].toFixed(1)}, {orbitTarget[2].toFixed(1)})
          </span>
          <ChevronDown
            className={`w-3 h-3 transition-transform ${expanded ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {/* Armed Surface Pick Prompt */}
      {placeOrbitPivotMode && (
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-amber-500/20 border border-amber-400/50 text-[10px] text-amber-200 shadow-lg">
          <MousePointerClick className="w-3.5 h-3.5 shrink-0 text-amber-300" />
          <span>Klik pada objek atau lantai untuk menetapkan titik pusat orbit</span>
          <button
            type="button"
            onClick={onTogglePickSurfacePivot}
            className="px-1.5 py-0.5 rounded bg-black/40 hover:bg-black/60 text-amber-100 font-medium"
          >
            Batal
          </button>
        </div>
      )}

      {/* Expandable Blender-style Pivot & Cursor Snap Menu */}
      {expanded && (
        <div className="w-72 p-3 rounded-lg bg-[#12161f]/98 border border-white/15 shadow-2xl space-y-2.5 text-[11px] text-slate-200">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
            <div className="font-semibold text-sky-300 flex items-center gap-1.5">
              <Orbit className="w-3.5 h-3.5" />
              <span>Titik Pusat Orbit (Pivot)</span>
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              Mode: {activeMeta.label}
            </span>
          </div>

          <p className="text-[10px] text-slate-400 leading-relaxed">
            {activeMeta.shortDesc}
            {orbitPivotMode === 'selected' && hasSelection && (
              <span className="block mt-0.5 text-sky-300 font-medium">
                Target aktif:{' '}
                {studioMode === 'model_edit' && subSelectionCount > 0
                  ? `${subSelectionCount} elemen mesh (${selectedLabel || 'Objek'})`
                  : selectedLabel || 'Objek terpilih'}
              </span>
            )}
          </p>

          {/* Manual XYZ Orbit Center Coordinates */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span>Koordinat Pusat Orbit (XYZ)</span>
              <span className="font-mono text-slate-500">meter</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                <label
                  key={axis}
                  className="flex items-center gap-1 px-1.5 py-1 rounded bg-[#0b0e14] border border-white/10 focus-within:border-sky-400"
                >
                  <span
                    className={`text-[10px] font-bold ${
                      idx === 0
                        ? 'text-rose-400'
                        : idx === 1
                        ? 'text-emerald-400'
                        : 'text-sky-400'
                    }`}
                  >
                    {axis}
                  </span>
                  <input
                    type="number"
                    step={0.25}
                    value={orbitTarget[idx]}
                    onChange={(e) => handleAxisChange(idx as 0 | 1 | 2, e.target.value)}
                    className="w-full bg-transparent text-[11px] font-mono tabular-nums text-slate-100 focus:outline-none"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Blender Quick Snap & Focus Actions */}
          <div className="space-y-1.5 pt-1 border-t border-white/10">
            <div className="text-[10px] text-slate-400 font-medium">
              Aksi Cepat Fokus & 3D Cursor
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => {
                  onFocusSelection();
                }}
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[10px] font-medium text-slate-100 disabled:opacity-35 disabled:pointer-events-none transition-colors"
                title="Pusatkan poros & kamera ke objek atau elemen terpilih (F / .)"
              >
                <Focus className="w-3 h-3 text-amber-300" />
                <span>Fokus Terpilih</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onFocusCursor();
                }}
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[10px] font-medium text-slate-100 transition-colors"
                title="Arahkan poros & kamera ke posisi 3D Cursor"
              >
                <Crosshair className="w-3 h-3 text-rose-400" />
                <span>Fokus Kursor</span>
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => {
                  onSnapCursorToSelection();
                }}
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[10px] font-medium text-slate-100 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap"
                title="Pindahkan 3D Cursor ke pusat objek / elemen terpilih"
              >
                <Box className="w-3 h-3 text-sky-300 shrink-0" />
                <span>Kursor → Objek</span>
              </button>
              {onSnapSelectionToCursor && (
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => {
                    onSnapSelectionToCursor('origin');
                  }}
                  className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-[10px] font-semibold text-amber-200 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap"
                  title="Pindahkan objek terpilih ke titik 3D Cursor (Shift+G)"
                >
                  <LocateFixed className="w-3 h-3 text-amber-300 shrink-0" />
                  <span>Objek → Kursor</span>
                </button>
              )}
              {onSnapSelectionToCursor && (
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => {
                    onSnapSelectionToCursor('bottom');
                  }}
                  className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[10px] font-medium text-slate-100 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap"
                  title="Letakkan bagian bawah (alas) objek terpilih tepat di atas 3D Cursor"
                >
                  <ArrowDownToLine className="w-3 h-3 text-emerald-300 shrink-0" />
                  <span>Alas → Kursor</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onResetCursorAndOrbit();
                }}
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[10px] font-medium text-slate-100 transition-colors whitespace-nowrap"
                title="Reset 3D Cursor & pusat orbit ke (0, 0, 0) (Shift+C)"
              >
                <RotateCcw className="w-3 h-3 text-emerald-300 shrink-0" />
                <span>Reset Origin</span>
              </button>
            </div>
          </div>

          <div className="pt-1.5 border-t border-white/10 space-y-1.5 text-[10px] text-slate-400">
            <div className="flex items-center justify-between">
              <span className="text-rose-300 font-medium">Posisi 3D Cursor (XYZ)</span>
              <span className="font-mono text-slate-500">meter</span>
            </div>
            {onSetCursor3D ? (
              <div className="grid grid-cols-3 gap-1.5">
                {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                  <label
                    key={`cursor-${axis}`}
                    className="flex items-center gap-1 px-1.5 py-1 rounded bg-[#0b0e14] border border-white/10 focus-within:border-rose-400"
                  >
                    <span
                      className={`text-[10px] font-bold ${
                        idx === 0
                          ? 'text-rose-400'
                          : idx === 1
                          ? 'text-emerald-400'
                          : 'text-sky-400'
                      }`}
                    >
                      {axis}
                    </span>
                    <input
                      type="number"
                      step={0.25}
                      value={cursor3D[idx]}
                      onChange={(e) => handleCursorAxisChange(idx as 0 | 1 | 2, e.target.value)}
                      className="w-full bg-transparent text-[11px] font-mono tabular-nums text-slate-100 focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            ) : (
              <div className="font-mono tabular-nums text-slate-300">
                ({cursor3D[0]}, {cursor3D[1]}, {cursor3D[2]})
              </div>
            )}
            <div className="text-[9.5px] text-slate-500 leading-snug">
              Shortcut: <span className="text-slate-300 font-mono">Shift+Klik Kanan</span> set kursor ·{' '}
              <span className="text-slate-300 font-mono">Shift+G</span> pindah objek ke kursor ·{' '}
              <span className="text-slate-300 font-mono">F / .</span> fokus objek ·{' '}
              <span className="text-slate-300 font-mono">Shift+C</span> reset ke (0,0,0)
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
