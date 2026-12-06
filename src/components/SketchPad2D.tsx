import React, { useRef, useState } from 'react';
import { Point2D, SketchBuildMode, SketchBuildOptions } from '../engine/modelerGeometry';

interface SketchPad2DProps {
  onGenerate: (points: Point2D[], options: SketchBuildOptions, targetName: string) => void;
}

const PRESET_PROFILES: Record<string, { label: string; mode: SketchBuildMode; pts: Point2D[] }> = {
  star: {
    label: 'Bintang',
    mode: 'extrude3d',
    pts: Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 === 0 ? 0.8 : 0.35;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      return { x: Number((Math.cos(a) * r).toFixed(2)), y: Number((Math.sin(a) * r).toFixed(2)) };
    }),
  },
  vase: {
    label: 'Vas (Lathe)',
    mode: 'lathe3d',
    pts: [
      { x: 0.05, y: -0.85 },
      { x: 0.45, y: -0.85 },
      { x: 0.68, y: -0.3 },
      { x: 0.55, y: 0.25 },
      { x: 0.28, y: 0.65 },
      { x: 0.42, y: 0.9 },
    ],
  },
  arrow: {
    label: 'Panah 2D/3D',
    mode: 'extrude3d',
    pts: [
      { x: 0, y: 0.85 },
      { x: 0.75, y: 0.1 },
      { x: 0.32, y: 0.1 },
      { x: 0.32, y: -0.8 },
      { x: -0.32, y: -0.8 },
      { x: -0.32, y: 0.1 },
      { x: -0.75, y: 0.1 },
    ],
  },
  arch: {
    label: 'Pipa Kurva',
    mode: 'tube3d',
    pts: [
      { x: -0.75, y: -0.6 },
      { x: -0.45, y: 0.4 },
      { x: 0, y: 0.75 },
      { x: 0.45, y: 0.35 },
      { x: 0.75, y: -0.5 },
    ],
  },
};

export const SketchPad2D: React.FC<SketchPad2DProps> = ({ onGenerate }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [points, setPoints] = useState<Point2D[]>(PRESET_PROFILES.star.pts);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [mode, setMode] = useState<SketchBuildMode>('extrude3d');
  const [smoothSpline, setSmoothSpline] = useState(false);
  const [extrudeDepth, setExtrudeDepth] = useState(0.45);
  const [bevelSize, setBevelSize] = useState(0.05);
  const [latheSegments, setLatheSegments] = useState(32);
  const [tubeRadius, setTubeRadius] = useState(0.14);
  const [modelName, setModelName] = useState('Model Sketsa 2D/3D');

  const toNormalized = (clientX: number, clientY: number): Point2D => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    return {
      x: Number(Math.max(-0.95, Math.min(0.95, nx)).toFixed(2)),
      y: Number(Math.max(-0.95, Math.min(0.95, ny)).toFixed(2)),
    };
  };

  const toSvgCoord = (p: Point2D) => ({
    cx: ((p.x + 1) / 2) * 200,
    cy: ((1 - p.y) / 2) * 200,
  });

  const polylineStr = points
    .map((p) => {
      const c = toSvgCoord(p);
      return `${c.cx},${c.cy}`;
    })
    .join(' ');

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-300">Kanvas Sketsa 2D</span>
        <div className="flex items-center gap-1">
          {Object.entries(PRESET_PROFILES).map(([k, p]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setPoints(p.pts);
                setMode(p.mode);
              }}
              className="px-2 py-0.5 text-[11px] rounded bg-[#1d2330] hover:bg-[#2a3244] text-slate-300 border border-white/10 transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive 2D Vector SVG Pad */}
      <div className="relative rounded-lg border border-white/10 bg-[#0d1017] overflow-hidden">
        <svg
          ref={svgRef}
          viewBox="0 0 200 200"
          className="w-full h-44 cursor-crosshair touch-none"
          onPointerDown={(e) => {
            if ((e.target as SVGElement).dataset.ptIdx !== undefined) return;
            const pt = toNormalized(e.clientX, e.clientY);
            setPoints((prev) => [...prev, pt]);
          }}
          onPointerMove={(e) => {
            if (dragIdx === null) return;
            const pt = toNormalized(e.clientX, e.clientY);
            setPoints((prev) => prev.map((old, i) => (i === dragIdx ? pt : old)));
          }}
          onPointerUp={() => setDragIdx(null)}
          onPointerLeave={() => setDragIdx(null)}
        >
          {/* Grid lines */}
          <line x1="100" y1="0" x2="100" y2="200" stroke="#334155" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="0" y1="100" x2="200" y2="100" stroke="#334155" strokeWidth="1" strokeDasharray="3 3" />

          {points.length >= 2 && (
            <polygon
              points={polylineStr}
              fill={mode === 'tube3d' || mode === 'lathe3d' ? 'none' : 'rgba(245, 158, 11, 0.16)'}
              stroke="#f59e0b"
              strokeWidth="1.8"
            />
          )}

          {points.map((p, idx) => {
            const { cx, cy } = toSvgCoord(p);
            return (
              <circle
                key={idx}
                data-pt-idx={idx}
                cx={cx}
                cy={cy}
                r={5.5}
                fill={idx === 0 ? '#38bdf8' : '#f59e0b'}
                stroke="#0d1017"
                strokeWidth="1.5"
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDragIdx(idx);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (points.length > 3) {
                    setPoints((prev) => prev.filter((_, i) => i !== idx));
                  }
                }}
              />
            );
          })}
        </svg>
        <div className="px-2.5 py-1 bg-[#12161f] border-t border-white/5 flex items-center justify-between text-[11px] text-slate-400">
          <span>Klik untuk tambah titik · Seret titik · Dobel-klik hapus</span>
          <button
            type="button"
            onClick={() =>
              setPoints([
                { x: -0.5, y: -0.5 },
                { x: 0.5, y: -0.5 },
                { x: 0.5, y: 0.5 },
                { x: -0.5, y: 0.5 },
              ])
            }
            className="text-amber-400 hover:text-amber-300"
          >
            Reset Kotak
          </button>
        </div>
      </div>

      {/* Mode Selection */}
      <div className="grid grid-cols-2 gap-1.5">
        {(
          [
            ['shape2d', 'Bidang 2D'],
            ['extrude3d', 'Extrude 3D'],
            ['lathe3d', 'Lathe / Putar'],
            ['tube3d', 'Tube / Pipa'],
          ] as Array<[SketchBuildMode, string]>
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`px-2.5 py-1.5 rounded text-xs font-medium border transition-colors ${
              mode === m
                ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                : 'bg-[#171b24] border-white/10 text-slate-300 hover:bg-[#1f2531]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Mode Options */}
      <div className="space-y-2 text-xs">
        <label className="flex items-center justify-between text-slate-300">
          <span>Haluskan Kurva (Spline)</span>
          <input
            type="checkbox"
            checked={smoothSpline}
            onChange={(e) => setSmoothSpline(e.target.checked)}
            className="rounded border-white/20 bg-[#141820]"
          />
        </label>

        {mode === 'extrude3d' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Kedalaman (Depth)</span>
              <input
                type="range"
                min="0.05"
                max="2.5"
                step="0.05"
                value={extrudeDepth}
                onChange={(e) => setExtrudeDepth(Number(e.target.value))}
                className="w-28"
              />
              <span className="font-mono text-slate-200 w-9 text-right">{extrudeDepth.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Bevel Tepian</span>
              <input
                type="range"
                min="0"
                max="0.2"
                step="0.01"
                value={bevelSize}
                onChange={(e) => setBevelSize(Number(e.target.value))}
                className="w-28"
              />
              <span className="font-mono text-slate-200 w-9 text-right">{bevelSize.toFixed(2)}</span>
            </div>
          </>
        )}

        {mode === 'lathe3d' && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Segmen Putar</span>
            <input
              type="range"
              min="8"
              max="64"
              step="4"
              value={latheSegments}
              onChange={(e) => setLatheSegments(Number(e.target.value))}
              className="w-28"
            />
            <span className="font-mono text-slate-200 w-9 text-right">{latheSegments}</span>
          </div>
        )}

        {mode === 'tube3d' && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Radius Pipa</span>
            <input
              type="range"
              min="0.04"
              max="0.4"
              step="0.02"
              value={tubeRadius}
              onChange={(e) => setTubeRadius(Number(e.target.value))}
              className="w-28"
            />
            <span className="font-mono text-slate-200 w-9 text-right">{tubeRadius.toFixed(2)}</span>
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            placeholder="Nama model..."
            className="flex-1 px-2.5 py-1.5 rounded bg-[#141820] border border-white/10 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
          />
          <button
            type="button"
            onClick={() =>
              onGenerate(
                points,
                {
                  mode,
                  smoothSpline,
                  extrudeDepth,
                  bevelSize,
                  bevelThickness: bevelSize,
                  latheSegments,
                  tubeRadius,
                },
                modelName || 'Model Sketsa'
              )
            }
            className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs whitespace-nowrap transition-colors"
          >
            Buat ke Scene
          </button>
        </div>
      </div>
    </div>
  );
};
