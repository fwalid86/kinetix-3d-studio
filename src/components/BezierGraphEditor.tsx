import React, { useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { EasingType } from '../types/studio';
import { evaluateEasing } from '../engine/animationEngine';

export type BezierTuple = [number, number, number, number];

interface BezierGraphEditorProps {
  easing: EasingType;
  value: BezierTuple;
  onChange: (easing: EasingType, bezier: BezierTuple) => void;
  onClose: () => void;
  selectedCount?: number;
}

const BEZIER_PRESETS: Array<{ label: string; bezier: BezierTuple }> = [
  { label: 'Smooth', bezier: [0.42, 0, 0.58, 1] },
  { label: 'Snap Out', bezier: [0.16, 1, 0.3, 1] },
  { label: 'Slow Start', bezier: [0.7, 0, 0.84, 0] },
  { label: 'Back Out', bezier: [0.34, 1.38, 0.64, 1] },
  { label: 'Anticipate', bezier: [0.36, -0.35, 0.66, 1] },
  { label: 'Punch', bezier: [0.12, 0.9, 0.2, 1.25] },
];

const SVG_W = 220;
const SVG_H = 190;
const PAD_X = 24;
const PAD_Y = 38; // generous vertical margin for overshoot [-0.45 .. 1.45]
const PLOT_W = SVG_W - PAD_X * 2;
const PLOT_H = SVG_H - PAD_Y * 2;

const toSvgX = (x: number) => PAD_X + x * PLOT_W;
const toSvgY = (y: number) => PAD_Y + (1 - y) * PLOT_H;

export const BezierGraphEditor: React.FC<BezierGraphEditorProps> = ({
  easing,
  value,
  onChange,
  onClose,
  selectedCount = 1,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<'p1' | 'p2' | null>(null);
  const [x1, y1, x2, y2] = value;

  const updateFromClient = (clientX: number, clientY: number, handle: 'p1' | 'p2') => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, ((clientX - rect.left) / rect.width * SVG_W - PAD_X) / PLOT_W));
    const ny = Math.max(
      -0.45,
      Math.min(1.45, 1 - ((clientY - rect.top) / rect.height * SVG_H - PAD_Y) / PLOT_H)
    );
    const rx = Number(nx.toFixed(2));
    const ry = Number(ny.toFixed(2));
    if (handle === 'p1') {
      onChange('custom', [rx, ry, x2, y2]);
    } else {
      onChange('custom', [x1, y1, rx, ry]);
    }
  };

  // Sample curve points (works both for built-in presets like bounce/elastic and custom cubic-bezier)
  const sampledPath = useMemo(() => {
    if (easing === 'custom') {
      return `M ${toSvgX(0)} ${toSvgY(0)} C ${toSvgX(x1)} ${toSvgY(y1)}, ${toSvgX(x2)} ${toSvgY(y2)}, ${toSvgX(1)} ${toSvgY(1)}`;
    }
    const pts: string[] = [];
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = evaluateEasing(t, easing, value);
      pts.push(`${i === 0 ? 'M' : 'L'} ${toSvgX(t).toFixed(1)} ${toSvgY(y).toFixed(1)}`);
    }
    return pts.join(' ');
  }, [easing, value, x1, y1, x2, y2]);

  return (
    <div
      className="fixed bottom-56 right-4 z-50 w-[260px] rounded-xl bg-[#141925] border border-amber-500/40 shadow-2xl p-3 space-y-2.5 text-xs select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="font-semibold text-amber-300 text-[11px]">
            Graph Editor (Kurva Easing)
          </div>
          <div className="text-[10px] text-slate-400">
            {selectedCount > 1 ? `${selectedCount} keyframe dipilih` : 'Seret titik biru/kuning'}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="w-full h-[180px] rounded-lg bg-[#0b0f17] border border-white/10 touch-none"
        onPointerMove={(e) => {
          if (dragging) updateFromClient(e.clientX, e.clientY, dragging);
        }}
        onPointerUp={() => setDragging(null)}
        onPointerLeave={() => setDragging(null)}
      >
        {/* Subtle 4x4 grid inside [0..1] box */}
        {[0, 0.25, 0.5, 0.75, 1].map((g) => (
          <g key={g}>
            <line
              x1={toSvgX(g)}
              y1={toSvgY(0)}
              x2={toSvgX(g)}
              y2={toSvgY(1)}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth={g === 0 || g === 1 ? 1.2 : 0.7}
            />
            <line
              x1={toSvgX(0)}
              y1={toSvgY(g)}
              x2={toSvgX(1)}
              y2={toSvgY(g)}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth={g === 0 || g === 1 ? 1.2 : 0.7}
            />
          </g>
        ))}

        {/* Linear reference diagonal */}
        <line
          x1={toSvgX(0)}
          y1={toSvgY(0)}
          x2={toSvgX(1)}
          y2={toSvgY(1)}
          stroke="rgba(148,163,184,0.22)"
          strokeDasharray="3 3"
          strokeWidth={1}
        />

        {/* Bezier tangent lines */}
        <line
          x1={toSvgX(0)}
          y1={toSvgY(0)}
          x2={toSvgX(x1)}
          y2={toSvgY(y1)}
          stroke="rgba(56,189,248,0.65)"
          strokeWidth={1.25}
        />
        <line
          x1={toSvgX(1)}
          y1={toSvgY(1)}
          x2={toSvgX(x2)}
          y2={toSvgY(y2)}
          stroke="rgba(251,191,36,0.65)"
          strokeWidth={1.25}
        />

        {/* Main curve */}
        <path
          d={sampledPath}
          fill="none"
          stroke="#fbbf24"
          strokeWidth={2.5}
          strokeLinecap="round"
        />

        {/* Anchor points */}
        <circle cx={toSvgX(0)} cy={toSvgY(0)} r={3.5} fill="#f8fafc" />
        <circle cx={toSvgX(1)} cy={toSvgY(1)} r={3.5} fill="#f8fafc" />

        {/* Draggable control handle P1 */}
        <circle
          cx={toSvgX(x1)}
          cy={toSvgY(y1)}
          r={6.5}
          fill="#38bdf8"
          stroke="#0f172a"
          strokeWidth={2}
          className="cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            e.stopPropagation();
            (e.currentTarget as SVGCircleElement).setPointerCapture?.(e.pointerId);
            setDragging('p1');
          }}
        />

        {/* Draggable control handle P2 */}
        <circle
          cx={toSvgX(x2)}
          cy={toSvgY(y2)}
          r={6.5}
          fill="#f59e0b"
          stroke="#0f172a"
          strokeWidth={2}
          className="cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            e.stopPropagation();
            (e.currentTarget as SVGCircleElement).setPointerCapture?.(e.pointerId);
            setDragging('p2');
          }}
        />
      </svg>

      {/* Presets */}
      <div className="grid grid-cols-3 gap-1">
        {BEZIER_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => onChange('custom', p.bezier)}
            className="px-1.5 py-1 rounded bg-[#0d111a] hover:bg-amber-500/20 border border-white/10 hover:border-amber-400/40 text-[10px] text-slate-200 transition-colors"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Numeric readout */}
      <div className="text-[10px] font-mono text-center text-slate-300 bg-[#0b0f17] rounded py-1 border border-white/5">
        {easing === 'custom'
          ? `cubic-bezier(${x1.toFixed(2)}, ${y1.toFixed(2)}, ${x2.toFixed(2)}, ${y2.toFixed(2)})`
          : `preset: ${easing} (seret titik untuk custom)`}
      </div>
    </div>
  );
};
