import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Brush,
  Download,
  Eraser,
  Grid3X3,
  PaintBucket,
  Paintbrush,
  RotateCcw,
  X,
} from 'lucide-react';
import { SceneNodeMeta, TexturePaintBrushConfig } from '../types/studio';
import {
  clearPaintTextureFromMesh,
  downloadPaintTexturePng,
  ensurePaintCanvasForMesh,
  fillPaintTexture,
  paintStrokeAtUv,
} from '../engine/texturePaintEngine';
import { collectOwnMeshes, ensureUvAttribute, extractUvMeshSnapshot } from '../engine/uvEditorEngine';

interface TexturePaintPanelProps {
  open: boolean;
  onClose?: () => void;
  selectedNode: SceneNodeMeta | null;
  getObject: (id: string) => THREE.Object3D | undefined;
  brush: TexturePaintBrushConfig;
  onChangeBrush: (patch: Partial<TexturePaintBrushConfig>) => void;
  paintEpoch: number;
  onPaintMutated: (label?: string) => void;
  maxAnisotropy: number;
}

const SWATCHES = [
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#3b82f6',
  '#10b981',
  '#f8fafc',
  '#1e293b',
  '#78350f',
  '#fde047',
];

export const TexturePaintPanel: React.FC<TexturePaintPanelProps> = ({
  open,
  onClose,
  selectedNode,
  getObject,
  brush,
  onChangeBrush,
  paintEpoch,
  onPaintMutated,
  maxAnisotropy,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [meshIndex, setMeshIndex] = useState(0);
  const [localEpoch, setLocalEpoch] = useState(0);
  const drawingRef = useRef<{ active: boolean; lastU: number; lastV: number }>({
    active: false,
    lastU: 0,
    lastV: 0,
  });

  const ownMeshes = useMemo(() => {
    if (!open || !selectedNode) return [];
    return collectOwnMeshes(getObject(selectedNode.id) ?? null);
  }, [open, selectedNode, getObject]);

  useEffect(() => {
    setMeshIndex(0);
  }, [selectedNode?.id]);

  const activeMesh = (ownMeshes[meshIndex] ?? ownMeshes[0])?.mesh ?? null;

  const paintEntry = useMemo(() => {
    if (!open || !activeMesh || !selectedNode) return null;
    return ensurePaintCanvasForMesh(activeMesh, selectedNode.material.color, maxAnisotropy);
  }, [open, activeMesh, selectedNode, maxAnisotropy]);

  const uvSnapshot = useMemo(() => {
    if (!activeMesh) return null;
    return extractUvMeshSnapshot(activeMesh.geometry);
  }, [activeMesh]);

  // Redraw 2D preview canvas (painted texture + optional UV wireframe overlay)
  useEffect(() => {
    if (!open) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 400;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#0a0d13';
    ctx.fillRect(0, 0, size, size);

    if (paintEntry) {
      ctx.drawImage(paintEntry.canvas, 0, 0, size, size);
    }

    // Optional UV Wireframe Guide
    if (brush.showUvOverlay && activeMesh && uvSnapshot) {
      const uv = ensureUvAttribute(activeMesh.geometry);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 0.85;
      for (const tri of uvSnapshot.triangles) {
        const [i0, i1, i2] = tri.indices;
        const x0 = uv.getX(i0) * size;
        const y0 = (1 - uv.getY(i0)) * size;
        const x1 = uv.getX(i1) * size;
        const y1 = (1 - uv.getY(i1)) * size;
        const x2 = uv.getX(i2) * size;
        const y2 = (1 - uv.getY(i2)) * size;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();
  }, [open, paintEntry, activeMesh, uvSnapshot, brush.showUvOverlay, paintEpoch, localEpoch]);

  const pointerToUv = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const v = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { u, v };
  }, []);

  if (!open) return null;

  return (
    <aside
      aria-label="Texture Paint Workspace"
      className="w-[46%] min-w-[360px] max-w-[680px] shrink-0 bg-[#12161f] border-l border-white/10 flex flex-col h-full z-10 overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-2.5 bg-[#171c28] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-pink-500/20 border border-pink-400/40 flex items-center justify-center shrink-0">
            <Paintbrush className="w-4 h-4 text-pink-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-slate-100 truncate">
              Texture Paint {selectedNode ? `— ${selectedNode.name}` : ''}
            </h2>
            <p className="text-[10px] text-slate-400 truncate">
              Lukis langsung di permukaan model 3D (kiri) atau di kanvas 2D (kanan)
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

      {!selectedNode || !activeMesh ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
          <Brush className="w-8 h-8 text-slate-500" />
          <div className="text-xs font-semibold text-slate-200">Pilih Objek Mesh 3D</div>
          <p className="text-[11px] text-slate-400 max-w-xs">
            Pilih kubus, bola, karakter, atau model 3D di scene untuk mulai melukis tekstur secara real-time.
          </p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-3 space-y-3 text-xs">
          {/* Sub-mesh selector if composite */}
          {ownMeshes.length > 1 && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400 shrink-0">Bagian Mesh:</span>
              <select
                value={meshIndex}
                onChange={(e) => setMeshIndex(Number(e.target.value))}
                className="flex-1 px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-200"
              >
                {ownMeshes.map((m, idx) => (
                  <option key={`${m.label}-${idx}`} value={idx}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Tool & Color Controls */}
          <div className="p-2.5 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded bg-[#0d1017] border border-white/10">
                {(
                  [
                    ['draw', 'Kuas', Brush],
                    ['erase', 'Hapus', Eraser],
                    ['fill', 'Isi (Fill)', PaintBucket],
                  ] as const
                ).map(([mId, lbl, Icon]) => (
                  <button
                    key={mId}
                    type="button"
                    onClick={() => onChangeBrush({ mode: mId })}
                    className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                      brush.mode === mId
                        ? 'bg-pink-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{lbl}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onChangeBrush({ showUvOverlay: !brush.showUvOverlay })}
                className={`flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-medium ${
                  brush.showUvOverlay
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-[#0d1017] border-white/10 text-slate-400'
                }`}
              >
                <Grid3X3 className="w-3 h-3" />
                UV Wire
              </button>
            </div>

            {/* Color Swatches */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                type="color"
                value={brush.color}
                onChange={(e) => onChangeBrush({ color: e.target.value })}
                title="Pilih Warna Kuas"
                className="w-7 h-7 rounded cursor-pointer bg-transparent border border-white/15"
              />
              {SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onChangeBrush({ color: hex })}
                  style={{ backgroundColor: hex }}
                  title={hex}
                  className={`w-5 h-5 rounded border transition-transform ${
                    brush.color.toLowerCase() === hex.toLowerCase()
                      ? 'border-white scale-110 ring-1 ring-pink-400'
                      : 'border-white/20 hover:scale-105'
                  }`}
                />
              ))}
            </div>

            {/* Sliders: Radius, Opacity, Hardness */}
            <div className="grid grid-cols-3 gap-2 text-[10px]">
              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Ukuran</span>
                  <span className="font-mono text-slate-200">{brush.radius}px</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={64}
                  step={1}
                  value={brush.radius}
                  onChange={(e) => onChangeBrush({ radius: Number(e.target.value) })}
                  className="w-full accent-pink-400"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Opasitas</span>
                  <span className="font-mono text-slate-200">{Math.round(brush.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={brush.opacity}
                  onChange={(e) => onChangeBrush({ opacity: Number(e.target.value) })}
                  className="w-full accent-pink-400"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Kelembutan</span>
                  <span className="font-mono text-slate-200">{Math.round(brush.hardness * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={brush.hardness}
                  onChange={(e) => onChangeBrush({ hardness: Number(e.target.value) })}
                  className="w-full accent-pink-400"
                />
              </label>
            </div>
          </div>

          {/* Interactive 2D Paint Canvas */}
          <div className="flex-1 min-h-[260px] flex items-center justify-center bg-[#0a0d13] rounded-xl border border-white/10 p-2 relative">
            <canvas
              ref={previewCanvasRef}
              className="w-full max-w-[380px] aspect-square rounded-lg border border-amber-500/35 cursor-crosshair touch-none shadow-inner"
              onPointerDown={(e) => {
                if (!activeMesh || !selectedNode) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                const { u, v } = pointerToUv(e);
                drawingRef.current = { active: true, lastU: u, lastV: v };
                if (brush.mode === 'fill') {
                  fillPaintTexture(activeMesh, brush.color, selectedNode.material.color, maxAnisotropy);
                } else {
                  paintStrokeAtUv(
                    activeMesh,
                    u,
                    v,
                    u,
                    v,
                    brush,
                    selectedNode.material.color,
                    maxAnisotropy
                  );
                }
                setLocalEpoch((x) => x + 1);
                onPaintMutated();
              }}
              onPointerMove={(e) => {
                if (!drawingRef.current.active || !activeMesh || !selectedNode || brush.mode === 'fill') {
                  return;
                }
                const { u, v } = pointerToUv(e);
                paintStrokeAtUv(
                  activeMesh,
                  drawingRef.current.lastU,
                  drawingRef.current.lastV,
                  u,
                  v,
                  brush,
                  selectedNode.material.color,
                  maxAnisotropy
                );
                drawingRef.current.lastU = u;
                drawingRef.current.lastV = v;
                setLocalEpoch((x) => x + 1);
                onPaintMutated();
              }}
              onPointerUp={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                if (drawingRef.current.active) {
                  drawingRef.current.active = false;
                  onPaintMutated('Goresan kuas tekstur disimpan');
                }
              }}
            />
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                fillPaintTexture(activeMesh, brush.color, selectedNode.material.color, maxAnisotropy);
                setLocalEpoch((x) => x + 1);
                onPaintMutated('Kanvas tekstur diisi warna kuas');
              }}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#171c28] hover:bg-[#1e2636] border border-white/10 text-[11px] text-slate-200 flex items-center justify-center gap-1.5"
            >
              <PaintBucket className="w-3.5 h-3.5 text-pink-300" />
              Isi Semua
            </button>
            <button
              type="button"
              onClick={() => {
                clearPaintTextureFromMesh(
                  activeMesh,
                  selectedNode.material.color,
                  selectedNode.material.texturePreset,
                  maxAnisotropy
                );
                setLocalEpoch((x) => x + 1);
                onPaintMutated('Tekstur lukisan direset');
              }}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#171c28] hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-[11px] text-slate-200 flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5 text-rose-300" />
              Reset Tekstur
            </button>
            <button
              type="button"
              onClick={() => {
                downloadPaintTexturePng(activeMesh, `${selectedNode.name}-texture`);
                onPaintMutated('Tekstur PNG diunduh');
              }}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-[11px] font-semibold text-emerald-200 flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh PNG
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
