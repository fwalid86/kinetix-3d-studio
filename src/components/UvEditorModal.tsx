import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Box,
  Check,
  Download,
  FlipHorizontal,
  FlipVertical,
  Grid3X3,
  Hand,
  Layers,
  Maximize2,
  MousePointer,
  Move,
  Redo2,
  RotateCcw,
  RotateCw,
  Scaling,
  Sparkles,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ProceduralTextureId, SceneNodeMeta } from '../types/studio';
import { getProceduralTexture } from '../engine/proceduralTextures';
import { areNumberSetsEqual, areUvCoordsClose } from '../engine/reactStateGuards';
import {
  UvMeshSnapshot,
  UvProjectionMode,
  UvSelectionMode,
  applyScaleAwareBoxUv,
  applyUvProjection,
  cloneUvArray,
  collectOwnMeshes,
  computeSelectionUvBounds,
  downloadUvLayoutPng,
  ensureUvAttribute,
  extractUvMeshSnapshot,
  fitUvHandlesToUnitSquare,
  getUvTestCheckerCanvas,
  packUvIslands,
  restoreUvArray,
  rotateUvHandles,
  scaleUvHandles,
  translateUvHandles,
} from '../engine/uvEditorEngine';

interface UvEditorModalProps {
  open: boolean;
  dockedSplit?: boolean;
  externalRefreshEpoch?: number;
  onClose: () => void;
  selectedNode: SceneNodeMeta | null;
  getObject: (id: string) => THREE.Object3D | undefined;
  selectedFaceIndices: number[];
  onUvMutated: (nodeId: string, label?: string) => void;
  onUpdateMaterial: (nodeId: string, patch: Partial<SceneNodeMeta['material']>) => void;
}

type UvToolMode = 'select' | 'move' | 'rotate' | 'scale' | 'pan';
type UvBgMode = 'active_texture' | 'checker' | 'dark';

const ISLAND_COLORS = [
  'rgba(245, 158, 11, 0.14)',
  'rgba(56, 189, 248, 0.14)',
  'rgba(16, 185, 129, 0.14)',
  'rgba(168, 85, 247, 0.14)',
  'rgba(244, 63, 94, 0.14)',
  'rgba(234, 179, 8, 0.14)',
];

function pointInTri(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
): boolean {
  const v0x = cx - ax;
  const v0y = cy - ay;
  const v1x = bx - ax;
  const v1y = by - ay;
  const v2x = px - ax;
  const v2y = py - ay;
  const dot00 = v0x * v0x + v0y * v0y;
  const dot01 = v0x * v1x + v0y * v1y;
  const dot02 = v0x * v2x + v0y * v2y;
  const dot11 = v1x * v1x + v1y * v1y;
  const dot12 = v1x * v2x + v1y * v2y;
  const denom = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(denom) < 1e-10) return false;
  const invDenom = 1 / denom;
  const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
  const v = (dot00 * dot12 - dot01 * dot02) * invDenom;
  return u >= 0 && v >= 0 && u + v <= 1;
}

export const UvEditorModal: React.FC<UvEditorModalProps> = ({
  open,
  dockedSplit = false,
  externalRefreshEpoch = 0,
  onClose,
  selectedNode,
  getObject,
  selectedFaceIndices,
  onUvMutated,
  onUpdateMaterial,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [meshIndex, setMeshIndex] = useState(0);
  const [selMode, setSelMode] = useState<UvSelectionMode>('island');
  const [toolMode, setToolMode] = useState<UvToolMode>('move');
  const [bgMode, setBgMode] = useState<UvBgMode>('active_texture');
  const [snapGrid, setSnapGrid] = useState(false);
  const [selectedHandles, setSelectedHandles] = useState<Set<number>>(() => new Set());
  const [uvEpoch, setUvEpoch] = useState(0);
  const [hoverCoord, setHoverCoord] = useState<{ u: number; v: number } | null>(null);
  const [tileU, setTileU] = useState(2);
  const [tileV, setTileV] = useState(2);
  const [offsetU, setOffsetU] = useState(0);
  const [offsetV, setOffsetV] = useState(0);
  const [savedPresetBeforeChecker, setSavedPresetBeforeChecker] = useState<{
    nodeId: string;
    preset: ProceduralTextureId;
  } | null>(null);

  // Pan & Zoom camera in 2D UV space (u, v center & pixels per UV unit)
  const viewRef = useRef({ centerU: 0.5, centerV: 0.5, scalePx: 270 });
  const [viewTick, setViewTick] = useState(0);

  // Per-mesh UV undo/redo stacks
  const undoStackRef = useRef<Map<THREE.BufferGeometry, Float32Array[]>>(new Map());
  const redoStackRef = useRef<Map<THREE.BufferGeometry, Float32Array[]>>(new Map());

  // Interaction state ref
  const dragStateRef = useRef<
    | { kind: 'none' }
    | { kind: 'pan'; startX: number; startY: number; origCU: number; origCV: number }
    | {
        kind: 'marquee';
        startX: number;
        startY: number;
        curX: number;
        curY: number;
        additive: boolean;
      }
    | {
        kind: 'transform';
        mode: 'move' | 'rotate' | 'scale';
        startU: number;
        startV: number;
        pivotU: number;
        pivotV: number;
        baseUv: Float32Array;
        snapshot: UvMeshSnapshot;
        targetHandles: Set<number>;
      }
  >({ kind: 'none' });

  const ownMeshes = useMemo(() => {
    if (!open || !selectedNode) return [];
    return collectOwnMeshes(getObject(selectedNode.id) ?? null);
  }, [open, selectedNode, getObject]);

  useEffect(() => {
    setMeshIndex(0);
    setSelectedHandles(new Set());
  }, [selectedNode?.id]);

  const activeMeshEntry = ownMeshes[meshIndex] ?? ownMeshes[0] ?? null;
  const activeMesh = activeMeshEntry?.mesh ?? null;
  const activeGeo = activeMesh?.geometry ?? null;

  const uvSnapshot = useMemo(() => {
    if (!activeGeo) return null;
    return extractUvMeshSnapshot(activeGeo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGeo, uvEpoch, externalRefreshEpoch]);

  // Seed selection from 3D Edit Mesh selectedFaceIndices if any
  useEffect(() => {
    if (!open || !uvSnapshot || selectedFaceIndices.length === 0) return;
    const next = new Set<number>();
    for (const fIdx of selectedFaceIndices) {
      const tri = uvSnapshot.triangles[fIdx];
      if (!tri) continue;
      for (const bIdx of tri.indices) {
        const hId = uvSnapshot.bufferToHandle[bIdx];
        if (hId >= 0) next.add(hId);
      }
    }
    if (next.size > 0) {
      setSelectedHandles((prev) => (areNumberSetsEqual(prev, next) ? prev : next));
    }
  }, [open, uvSnapshot, selectedFaceIndices]);

  const pushUvSnapshot = useCallback((geo: THREE.BufferGeometry) => {
    const stack = undoStackRef.current.get(geo) ?? [];
    stack.push(cloneUvArray(geo));
    if (stack.length > 30) stack.shift();
    undoStackRef.current.set(geo, stack);
    redoStackRef.current.set(geo, []);
  }, []);

  const handleUvUndo = useCallback(() => {
    if (!activeGeo || !selectedNode) return;
    const stack = undoStackRef.current.get(activeGeo);
    if (!stack || stack.length === 0) return;
    const prev = stack.pop()!;
    const redo = redoStackRef.current.get(activeGeo) ?? [];
    redo.push(cloneUvArray(activeGeo));
    redoStackRef.current.set(activeGeo, redo);
    restoreUvArray(activeGeo, prev);
    setUvEpoch((e) => e + 1);
    onUvMutated(selectedNode.id, 'Undo UV');
  }, [activeGeo, selectedNode, onUvMutated]);

  const handleUvRedo = useCallback(() => {
    if (!activeGeo || !selectedNode) return;
    const redo = redoStackRef.current.get(activeGeo);
    if (!redo || redo.length === 0) return;
    const next = redo.pop()!;
    const stack = undoStackRef.current.get(activeGeo) ?? [];
    stack.push(cloneUvArray(activeGeo));
    undoStackRef.current.set(activeGeo, stack);
    restoreUvArray(activeGeo, next);
    setUvEpoch((e) => e + 1);
    onUvMutated(selectedNode.id, 'Redo UV');
  }, [activeGeo, selectedNode, onUvMutated]);

  const canUndo = Boolean(activeGeo && (undoStackRef.current.get(activeGeo)?.length ?? 0) > 0);
  const canRedo = Boolean(activeGeo && (redoStackRef.current.get(activeGeo)?.length ?? 0) > 0);

  const uvToScreen = useCallback((u: number, v: number, width: number, height: number) => {
    const { centerU, centerV, scalePx } = viewRef.current;
    return {
      x: width * 0.5 + (u - centerU) * scalePx,
      y: height * 0.5 - (v - centerV) * scalePx,
    };
  }, []);

  const screenToUv = useCallback((sx: number, sy: number, width: number, height: number) => {
    const { centerU, centerV, scalePx } = viewRef.current;
    return {
      u: centerU + (sx - width * 0.5) / scalePx,
      v: centerV - (sy - height * 0.5) / scalePx,
    };
  }, []);

  const fitView = useCallback(() => {
    const canvas = canvasRef.current;
    const minDim = canvas ? Math.min(canvas.clientWidth, canvas.clientHeight) : 340;
    viewRef.current = {
      centerU: 0.5,
      centerV: 0.5,
      scalePx: Math.max(160, Math.min(360, minDim * 0.74)),
    };
    setViewTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (open) {
      window.setTimeout(fitView, 30);
    }
  }, [open, fitView]);

  // Draw 2D UV Canvas
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || 360;
    const h = canvas.clientHeight || 360;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Background
    ctx.fillStyle = '#0a0d13';
    ctx.fillRect(0, 0, w, h);

    const p00 = uvToScreen(0, 1, w, h);
    const p11 = uvToScreen(1, 0, w, h);
    const tileW = p11.x - p00.x;
    const tileH = p11.y - p00.y;

    // 2. Background texture preview inside [0..1] (and subtle tiled neighbors)
    let bgImage: HTMLCanvasElement | null = null;
    if (bgMode === 'checker') {
      bgImage = getUvTestCheckerCanvas();
    } else if (bgMode === 'active_texture' && selectedNode) {
      const tex = getProceduralTexture(selectedNode.material.texturePreset);
      if (tex?.image) {
        bgImage = tex.image as HTMLCanvasElement;
      } else {
        bgImage = getUvTestCheckerCanvas();
      }
    }

    if (bgImage && tileW > 4 && tileH > 4) {
      ctx.save();
      ctx.globalAlpha = bgMode === 'active_texture' && selectedNode?.material.texturePreset === 'none' ? 0.25 : 0.48;
      ctx.drawImage(bgImage, p00.x, p00.y, tileW, tileH);
      ctx.restore();
    }

    // 3. Subtle sub-grid inside [0, 1]
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    const divisions = 8;
    for (let i = 0; i <= divisions; i++) {
      const t = i / divisions;
      const sx = p00.x + t * tileW;
      const sy = p00.y + t * tileH;
      ctx.beginPath();
      ctx.moveTo(sx, p00.y);
      ctx.lineTo(sx, p11.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p00.x, sy);
      ctx.lineTo(p11.x, sy);
      ctx.stroke();
    }

    // Main [0..1] UV unit border
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(p00.x, p00.y, tileW, tileH);

    // Axis labels
    ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
    ctx.font = '10px monospace';
    ctx.fillText('(0,0)', p00.x + 3, p11.y - 4);
    ctx.fillText('(1,1)', p11.x - 30, p00.y + 12);

    // 4. UV Triangles & Vertices
    if (activeGeo && uvSnapshot) {
      const uv = ensureUvAttribute(activeGeo);

      // Fill faces
      for (const tri of uvSnapshot.triangles) {
        const [i0, i1, i2] = tri.indices;
        const h0 = uvSnapshot.bufferToHandle[i0];
        const h1 = uvSnapshot.bufferToHandle[i1];
        const h2 = uvSnapshot.bufferToHandle[i2];
        const isTriSel =
          selectedHandles.has(h0) && selectedHandles.has(h1) && selectedHandles.has(h2);

        const s0 = uvToScreen(uv.getX(i0), uv.getY(i0), w, h);
        const s1 = uvToScreen(uv.getX(i1), uv.getY(i1), w, h);
        const s2 = uvToScreen(uv.getX(i2), uv.getY(i2), w, h);

        ctx.beginPath();
        ctx.moveTo(s0.x, s0.y);
        ctx.lineTo(s1.x, s1.y);
        ctx.lineTo(s2.x, s2.y);
        ctx.closePath();

        ctx.fillStyle = isTriSel
          ? 'rgba(245, 158, 11, 0.28)'
          : ISLAND_COLORS[tri.islandId % ISLAND_COLORS.length];
        ctx.fill();

        ctx.strokeStyle = isTriSel
          ? 'rgba(251, 191, 36, 0.95)'
          : 'rgba(226, 232, 240, 0.55)';
        ctx.lineWidth = isTriSel ? 1.4 : 0.9;
        ctx.stroke();
      }

      // Draw UV vertex handles (if mesh isn't excessively huge, or draw selected + all handles)
      const drawVertices = uvSnapshot.vertices.length <= 2500;
      if (drawVertices) {
        for (const v of uvSnapshot.vertices) {
          const isSel = selectedHandles.has(v.id);
          const b0 = v.bufferIndices[0];
          const s = uvToScreen(uv.getX(b0), uv.getY(b0), w, h);
          ctx.beginPath();
          ctx.arc(s.x, s.y, isSel ? 4 : 2.3, 0, Math.PI * 2);
          ctx.fillStyle = isSel ? '#f59e0b' : '#94a3b8';
          ctx.fill();
          if (isSel) {
            ctx.strokeStyle = '#0a0d13';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      // Draw selection bounding box + pivot crosshair when something is selected
      if (selectedHandles.size > 0) {
        const b = computeSelectionUvBounds(activeGeo, uvSnapshot, selectedHandles);
        const tl = uvToScreen(b.minU, b.maxV, w, h);
        const br = uvToScreen(b.maxU, b.minV, w, h);
        const pc = uvToScreen(b.centerU, b.centerV, w, h);

        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
        ctx.lineWidth = 1;
        ctx.strokeRect(tl.x, tl.y, Math.max(2, br.x - tl.x), Math.max(2, br.y - tl.y));
        ctx.restore();

        // Center pivot crosshair
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pc.x - 6, pc.y);
        ctx.lineTo(pc.x + 6, pc.y);
        ctx.moveTo(pc.x, pc.y - 6);
        ctx.lineTo(pc.x, pc.y + 6);
        ctx.stroke();
      }
    }

    // 5. Marquee selection box
    if (dragStateRef.current.kind === 'marquee') {
      const { startX, startY, curX, curY } = dragStateRef.current;
      const rx = Math.min(startX, curX);
      const ry = Math.min(startY, curY);
      const rw = Math.abs(curX - startX);
      const rh = Math.abs(curY - startY);
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }

    ctx.restore();
  }, [
    open,
    activeGeo,
    uvSnapshot,
    bgMode,
    selectedHandles,
    selectedNode,
    uvEpoch,
    externalRefreshEpoch,
    viewTick,
    uvToScreen,
  ]);

  const disableAutoScaleForManualUv = useCallback(() => {
    if (selectedNode && selectedNode.material.uvAutoScale !== false) {
      onUpdateMaterial(selectedNode.id, { uvAutoScale: false });
    }
  }, [selectedNode, onUpdateMaterial]);

  const runProjection = (mode: UvProjectionMode, label: string) => {
    if (!activeGeo || !selectedNode) return;
    pushUvSnapshot(activeGeo);
    applyUvProjection(activeGeo, mode);
    disableAutoScaleForManualUv();
    setSelectedHandles(new Set());
    setUvEpoch((e) => e + 1);
    onUvMutated(selectedNode.id, label);
  };

  const runScaleAwareBoxProjection = () => {
    if (!activeGeo || !activeMesh || !selectedNode) return;
    pushUvSnapshot(activeGeo);
    activeMesh.updateMatrixWorld(true);
    const worldScale = new THREE.Vector3();
    activeMesh.getWorldScale(worldScale);
    applyScaleAwareBoxUv(activeGeo, worldScale, 1.2);
    disableAutoScaleForManualUv();
    setSelectedHandles(new Set());
    setUvEpoch((e) => e + 1);
    onUvMutated(selectedNode.id, 'UV Box Sesuai Skala');
  };

  const runQuickTransform = (
    fn: (geo: THREE.BufferGeometry, snap: UvMeshSnapshot, sel: Set<number>) => void,
    label: string
  ) => {
    if (!activeGeo || !uvSnapshot || !selectedNode) return;
    pushUvSnapshot(activeGeo);
    fn(activeGeo, uvSnapshot, selectedHandles);
    disableAutoScaleForManualUv();
    setUvEpoch((e) => e + 1);
    onUvMutated(selectedNode.id, label);
  };

  const handleApplyTileOffset = () => {
    if (!activeGeo || !uvSnapshot || !selectedNode) return;
    pushUvSnapshot(activeGeo);
    scaleUvHandles(activeGeo, uvSnapshot, selectedHandles, tileU, tileV, 0, 0);
    if (offsetU !== 0 || offsetV !== 0) {
      translateUvHandles(activeGeo, uvSnapshot, selectedHandles, offsetU, offsetV);
    }
    if (activeMesh) {
      const mat = activeMesh.material as THREE.MeshStandardMaterial | undefined;
      if (mat?.map) {
        mat.map.wrapS = THREE.RepeatWrapping;
        mat.map.wrapT = THREE.RepeatWrapping;
        mat.map.needsUpdate = true;
      }
    }
    disableAutoScaleForManualUv();
    setUvEpoch((e) => e + 1);
    onUvMutated(selectedNode.id, `UV Tile (${tileU}×${tileV})`);
  };

  const toggleCheckerOn3D = () => {
    if (!selectedNode) return;
    if (savedPresetBeforeChecker && savedPresetBeforeChecker.nodeId === selectedNode.id) {
      onUpdateMaterial(selectedNode.id, { texturePreset: savedPresetBeforeChecker.preset });
      setSavedPresetBeforeChecker(null);
    } else {
      setSavedPresetBeforeChecker({
        nodeId: selectedNode.id,
        preset: selectedNode.material.texturePreset,
      });
      onUpdateMaterial(selectedNode.id, { texturePreset: 'checker' });
      setBgMode('checker');
    }
  };

  const selectAllUvs = useCallback(() => {
    if (!uvSnapshot) return;
    setSelectedHandles(new Set(uvSnapshot.vertices.map((v) => v.id)));
  }, [uvSnapshot]);

  const hitTestUvPoint = (
    sx: number,
    sy: number,
    w: number,
    h: number
  ): Set<number> | null => {
    if (!activeGeo || !uvSnapshot) return null;
    const uv = ensureUvAttribute(activeGeo);
    const { u, v } = screenToUv(sx, sy, w, h);

    if (selMode === 'vertex') {
      let bestId = -1;
      let bestDistSq = 11 * 11;
      for (const vh of uvSnapshot.vertices) {
        const b0 = vh.bufferIndices[0];
        const sp = uvToScreen(uv.getX(b0), uv.getY(b0), w, h);
        const dx = sp.x - sx;
        const dy = sp.y - sy;
        const d2 = dx * dx + dy * dy;
        if (d2 <= bestDistSq) {
          bestDistSq = d2;
          bestId = vh.id;
        }
      }
      if (bestId !== -1) return new Set([bestId]);
      return null;
    }

    // Face or Island hit test
    for (let t = uvSnapshot.triangles.length - 1; t >= 0; t--) {
      const tri = uvSnapshot.triangles[t];
      const [i0, i1, i2] = tri.indices;
      if (
        pointInTri(
          u,
          v,
          uv.getX(i0),
          uv.getY(i0),
          uv.getX(i1),
          uv.getY(i1),
          uv.getX(i2),
          uv.getY(i2)
        )
      ) {
        const out = new Set<number>();
        if (selMode === 'face') {
          for (const b of tri.indices) {
            const hId = uvSnapshot.bufferToHandle[b];
            if (hId >= 0) out.add(hId);
          }
        } else {
          const island = uvSnapshot.islands[tri.islandId];
          if (island) {
            for (const b of island.bufferIndices) {
              const hId = uvSnapshot.bufferToHandle[b];
              if (hId >= 0) out.add(hId);
            }
          }
        }
        return out;
      }
    }
    return null;
  };

  if (!open) return null;

  const isCheckerPreviewActive = Boolean(
    selectedNode && savedPresetBeforeChecker?.nodeId === selectedNode.id
  );

  return (
    <aside
      aria-label="UV Editor"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          e.stopPropagation();
          if (e.shiftKey) handleUvRedo();
          else handleUvUndo();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          e.stopPropagation();
          handleUvRedo();
          return;
        }
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        if (e.key === 'a' || e.key === 'A') {
          e.preventDefault();
          selectAllUvs();
        } else if (e.key === 'g' || e.key === 'G') {
          setToolMode('move');
        } else if (e.key === 'r' || e.key === 'R') {
          setToolMode('rotate');
        } else if (e.key === 's' || e.key === 'S') {
          setToolMode('scale');
        }
      }}
      className={
        dockedSplit
          ? 'w-[48%] min-w-[380px] max-w-[760px] shrink-0 bg-[#12161f] border-l border-amber-500/35 flex flex-col h-full z-10 overflow-hidden'
          : 'fixed top-[88px] right-4 bottom-4 w-[620px] max-w-[calc(100vw-2rem)] z-40 rounded-xl bg-[#12161f] border border-amber-500/35 shadow-2xl flex flex-col overflow-hidden'
      }
    >
      {/* Header */}
      <div className="px-4 py-2.5 bg-[#171c28] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Grid3X3 className="w-4 h-4 text-amber-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-slate-100 truncate">
              UV Editor {selectedNode ? `— ${selectedNode.name}` : ''}
            </h2>
            <p className="text-[10px] text-slate-400 truncate">
              {uvSnapshot
                ? `${uvSnapshot.triangles.length} face · ${uvSnapshot.vertices.length} UV vertex · ${uvSnapshot.islands.length} island`
                : 'Pilih objek mesh 3D di scene untuk mengedit UV'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!canUndo}
            onClick={handleUvUndo}
            title="Undo UV (Ctrl+Z)"
            className="p-1.5 rounded-md hover:bg-white/10 text-slate-300 disabled:opacity-30"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={handleUvRedo}
            title="Redo UV (Ctrl+Y)"
            className="p-1.5 rounded-md hover:bg-white/10 text-slate-300 disabled:opacity-30"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Tutup UV Editor (Esc)"
            className="p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {!selectedNode || ownMeshes.length === 0 || !activeGeo ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
          <Box className="w-8 h-8 text-slate-500" />
          <div className="text-xs font-semibold text-slate-200">
            Belum Ada Mesh Terpilih
          </div>
          <p className="text-[11px] text-slate-400 max-w-xs leading-relaxed">
            Pilih objek 3D (Kubus, Bola, Karakter, Model Impor, atau Mesh Manual) di viewport atau Outliner untuk memetakan & mengedit koordinat UV-nya.
          </p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col sm:flex-row min-h-0 overflow-hidden">
          {/* Left: Interactive 2D UV Canvas */}
          <div className="flex-1 flex flex-col min-w-0 min-h-[260px] bg-[#0a0d13] border-b sm:border-b-0 sm:border-r border-white/10">
            {/* UV Canvas Toolbar */}
            <div className="px-2.5 py-1.5 bg-[#151a25] border-b border-white/10 flex flex-wrap items-center justify-between gap-1.5 shrink-0">
              {/* Selection Mode */}
              <div className="flex items-center gap-0.5 p-0.5 rounded bg-[#0d1017] border border-white/10">
                {(
                  [
                    ['vertex', 'Vertex'],
                    ['face', 'Face'],
                    ['island', 'Island'],
                  ] as const
                ).map(([m, lbl]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelMode(m)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      selMode === m
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {/* Transform Tool */}
              <div className="flex items-center gap-0.5 p-0.5 rounded bg-[#0d1017] border border-white/10">
                {(
                  [
                    ['select', 'Pilih', MousePointer],
                    ['move', 'Geser (G)', Move],
                    ['rotate', 'Putar (R)', RotateCw],
                    ['scale', 'Skala (S)', Scaling],
                    ['pan', 'Pan Kanvas', Hand],
                  ] as const
                ).map(([tId, title, Icon]) => (
                  <button
                    key={tId}
                    type="button"
                    title={title}
                    onClick={() => setToolMode(tId)}
                    className={`p-1 rounded transition-colors ${
                      toolMode === tId
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                  </button>
                ))}
              </div>

              {/* Snap & Zoom */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSnapGrid((s) => !s)}
                  title="Snap ke Grid 1/8 saat menggeser"
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                    snapGrid
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-[#0d1017] border-white/10 text-slate-400'
                  }`}
                >
                  Snap
                </button>
                <button
                  type="button"
                  onClick={() => {
                    viewRef.current.scalePx = Math.max(60, viewRef.current.scalePx * 0.8);
                    setViewTick((t) => t + 1);
                  }}
                  title="Perkecil"
                  className="p-1 rounded bg-[#0d1017] border border-white/10 text-slate-300 hover:text-white"
                >
                  <ZoomOut className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={fitView}
                  title="Reset Tampilan [0..1]"
                  className="p-1 rounded bg-[#0d1017] border border-white/10 text-slate-300 hover:text-white"
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    viewRef.current.scalePx = Math.min(1400, viewRef.current.scalePx * 1.25);
                    setViewTick((t) => t + 1);
                  }}
                  title="Perbesar"
                  className="p-1 rounded bg-[#0d1017] border border-white/10 text-slate-300 hover:text-white"
                >
                  <ZoomIn className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Canvas Area */}
            <div className="relative flex-1 min-h-0">
              <canvas
                ref={canvasRef}
                className={`w-full h-full block touch-none ${
                  toolMode === 'pan'
                    ? 'cursor-grab active:cursor-grabbing'
                    : toolMode === 'move'
                    ? 'cursor-move'
                    : 'cursor-crosshair'
                }`}
                onWheel={(e) => {
                  e.preventDefault();
                  const canvas = canvasRef.current;
                  if (!canvas) return;
                  const rect = canvas.getBoundingClientRect();
                  const sx = e.clientX - rect.left;
                  const sy = e.clientY - rect.top;
                  const before = screenToUv(sx, sy, rect.width, rect.height);
                  const factor = e.deltaY < 0 ? 1.14 : 0.88;
                  const nextScale = Math.max(50, Math.min(1800, viewRef.current.scalePx * factor));
                  viewRef.current.scalePx = nextScale;
                  const after = screenToUv(sx, sy, rect.width, rect.height);
                  viewRef.current.centerU += before.u - after.u;
                  viewRef.current.centerV += before.v - after.v;
                  setViewTick((t) => t + 1);
                }}
                onPointerDown={(e) => {
                  const canvas = canvasRef.current;
                  if (!canvas || !activeGeo || !uvSnapshot) return;
                  canvas.setPointerCapture(e.pointerId);
                  const rect = canvas.getBoundingClientRect();
                  const sx = e.clientX - rect.left;
                  const sy = e.clientY - rect.top;

                  // Middle click, Alt+click, or Pan tool -> Pan canvas
                  if (e.button === 1 || e.altKey || toolMode === 'pan') {
                    dragStateRef.current = {
                      kind: 'pan',
                      startX: sx,
                      startY: sy,
                      origCU: viewRef.current.centerU,
                      origCV: viewRef.current.centerV,
                    };
                    return;
                  }

                  const hit = hitTestUvPoint(sx, sy, rect.width, rect.height);
                  let nextSelection = selectedHandles;

                  if (hit) {
                    if (e.shiftKey) {
                      nextSelection = new Set(selectedHandles);
                      const allPresent = Array.from(hit).every((id) => nextSelection.has(id));
                      for (const id of hit) {
                        if (allPresent) nextSelection.delete(id);
                        else nextSelection.add(id);
                      }
                      setSelectedHandles(nextSelection);
                    } else {
                      const alreadySelected = Array.from(hit).some((id) => selectedHandles.has(id));
                      if (!alreadySelected) {
                        nextSelection = hit;
                        setSelectedHandles(hit);
                      }
                    }

                    if (
                      (toolMode === 'move' || toolMode === 'rotate' || toolMode === 'scale') &&
                      nextSelection.size > 0
                    ) {
                      const { u, v } = screenToUv(sx, sy, rect.width, rect.height);
                      const bounds = computeSelectionUvBounds(activeGeo, uvSnapshot, nextSelection);
                      pushUvSnapshot(activeGeo);
                      dragStateRef.current = {
                        kind: 'transform',
                        mode: toolMode,
                        startU: u,
                        startV: v,
                        pivotU: bounds.centerU,
                        pivotV: bounds.centerV,
                        baseUv: cloneUvArray(activeGeo),
                        snapshot: uvSnapshot,
                        targetHandles: nextSelection,
                      };
                    }
                    return;
                  }

                  // Empty space: if Shift+drag or Select mode, marquee select; if Move/Rotate/Scale with existing selection, transform!
                  if (
                    !e.shiftKey &&
                    selectedHandles.size > 0 &&
                    (toolMode === 'rotate' || toolMode === 'scale')
                  ) {
                    const { u, v } = screenToUv(sx, sy, rect.width, rect.height);
                    const bounds = computeSelectionUvBounds(activeGeo, uvSnapshot, selectedHandles);
                    pushUvSnapshot(activeGeo);
                    dragStateRef.current = {
                      kind: 'transform',
                      mode: toolMode,
                      startU: u,
                      startV: v,
                      pivotU: bounds.centerU,
                      pivotV: bounds.centerV,
                      baseUv: cloneUvArray(activeGeo),
                      snapshot: uvSnapshot,
                      targetHandles: selectedHandles,
                    };
                    return;
                  }

                  dragStateRef.current = {
                    kind: 'marquee',
                    startX: sx,
                    startY: sy,
                    curX: sx,
                    curY: sy,
                    additive: e.shiftKey,
                  };
                  setViewTick((t) => t + 1);
                }}
                onPointerMove={(e) => {
                  const canvas = canvasRef.current;
                  if (!canvas) return;
                  const rect = canvas.getBoundingClientRect();
                  const sx = e.clientX - rect.left;
                  const sy = e.clientY - rect.top;
                  const curUv = screenToUv(sx, sy, rect.width, rect.height);
                  setHoverCoord((prev) => (areUvCoordsClose(prev, curUv) ? prev : curUv));

                  const ds = dragStateRef.current;
                  if (ds.kind === 'pan') {
                    const dx = sx - ds.startX;
                    const dy = sy - ds.startY;
                    viewRef.current.centerU = ds.origCU - dx / viewRef.current.scalePx;
                    viewRef.current.centerV = ds.origCV + dy / viewRef.current.scalePx;
                    setViewTick((t) => t + 1);
                    return;
                  }

                  if (ds.kind === 'marquee') {
                    ds.curX = sx;
                    ds.curY = sy;
                    setViewTick((t) => t + 1);
                    return;
                  }

                  if (ds.kind === 'transform' && activeGeo && selectedNode) {
                    restoreUvArray(activeGeo, ds.baseUv);
                    if (ds.mode === 'move') {
                      let du = curUv.u - ds.startU;
                      let dv = curUv.v - ds.startV;
                      if (snapGrid) {
                        const step = 1 / 8;
                        du = Math.round(du / step) * step;
                        dv = Math.round(dv / step) * step;
                      }
                      translateUvHandles(activeGeo, ds.snapshot, ds.targetHandles, du, dv);
                    } else if (ds.mode === 'rotate') {
                      const a0 = Math.atan2(ds.startV - ds.pivotV, ds.startU - ds.pivotU);
                      const a1 = Math.atan2(curUv.v - ds.pivotV, curUv.u - ds.pivotU);
                      let deltaAngle = a1 - a0;
                      if (snapGrid) {
                        const snapRad = Math.PI / 12;
                        deltaAngle = Math.round(deltaAngle / snapRad) * snapRad;
                      }
                      rotateUvHandles(
                        activeGeo,
                        ds.snapshot,
                        ds.targetHandles,
                        deltaAngle,
                        ds.pivotU,
                        ds.pivotV
                      );
                    } else if (ds.mode === 'scale') {
                      const d0 = Math.max(
                        0.02,
                        Math.hypot(ds.startU - ds.pivotU, ds.startV - ds.pivotV)
                      );
                      const d1 = Math.max(
                        0.01,
                        Math.hypot(curUv.u - ds.pivotU, curUv.v - ds.pivotV)
                      );
                      let factor = d1 / d0;
                      if (snapGrid) {
                        factor = Math.max(0.1, Math.round(factor * 10) / 10);
                      }
                      scaleUvHandles(
                        activeGeo,
                        ds.snapshot,
                        ds.targetHandles,
                        factor,
                        factor,
                        ds.pivotU,
                        ds.pivotV
                      );
                    }
                    setUvEpoch((ep) => ep + 1);
                    onUvMutated(selectedNode.id);
                  }
                }}
                onPointerUp={(e) => {
                  const canvas = canvasRef.current;
                  if (canvas && canvas.hasPointerCapture(e.pointerId)) {
                    canvas.releasePointerCapture(e.pointerId);
                  }
                  const ds = dragStateRef.current;
                  if (ds.kind === 'marquee' && canvas && activeGeo && uvSnapshot) {
                    const rect = canvas.getBoundingClientRect();
                    const moved = Math.hypot(ds.curX - ds.startX, ds.curY - ds.startY);
                    if (moved < 4) {
                      if (!ds.additive) setSelectedHandles(new Set());
                    } else {
                      const minX = Math.min(ds.startX, ds.curX);
                      const maxX = Math.max(ds.startX, ds.curX);
                      const minY = Math.min(ds.startY, ds.curY);
                      const maxY = Math.max(ds.startY, ds.curY);
                      const uv = ensureUvAttribute(activeGeo);
                      const next = ds.additive ? new Set(selectedHandles) : new Set<number>();
                      for (const vh of uvSnapshot.vertices) {
                        const b0 = vh.bufferIndices[0];
                        const sp = uvToScreen(uv.getX(b0), uv.getY(b0), rect.width, rect.height);
                        if (sp.x >= minX && sp.x <= maxX && sp.y >= minY && sp.y <= maxY) {
                          next.add(vh.id);
                        }
                      }
                      setSelectedHandles(next);
                    }
                  } else if (ds.kind === 'transform' && selectedNode) {
                    disableAutoScaleForManualUv();
                    onUvMutated(selectedNode.id, 'Edit UV');
                  }
                  dragStateRef.current = { kind: 'none' };
                  setViewTick((t) => t + 1);
                }}
              />

              {/* Bottom-left coordinate HUD */}
              <div className="pointer-events-none absolute bottom-2 left-2 px-2 py-0.5 rounded bg-[#0d1017]/85 border border-white/10 text-[10px] font-mono text-slate-300">
                {hoverCoord
                  ? `U: ${hoverCoord.u.toFixed(3)}  V: ${hoverCoord.v.toFixed(3)}`
                  : 'Scroll zoom · Alt+Drag pan'}
                {selectedHandles.size > 0 ? ` · ${selectedHandles.size} dipilih` : ''}
              </div>

              {/* Bottom-right quick Select All / Clear */}
              <div className="absolute bottom-2 right-2 flex items-center gap-1">
                <button
                  type="button"
                  onClick={selectAllUvs}
                  className="px-2 py-0.5 rounded bg-[#151a25]/90 hover:bg-[#1e2636] border border-white/10 text-[10px] text-slate-200"
                >
                  Pilih Semua (A)
                </button>
                {selectedHandles.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedHandles(new Set())}
                    className="px-2 py-0.5 rounded bg-[#151a25]/90 hover:bg-[#1e2636] border border-white/10 text-[10px] text-slate-300"
                  >
                    Batal
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right: UV Tools & Projection Controls */}
          <div className="w-full sm:w-[225px] shrink-0 overflow-y-auto p-3 space-y-3 bg-[#12161f] text-[11px]">
            {/* Sub-mesh picker for composite objects */}
            {ownMeshes.length > 1 && (
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Bagian Mesh ({ownMeshes.length})
                </label>
                <select
                  value={meshIndex}
                  onChange={(e) => {
                    setMeshIndex(Number(e.target.value));
                    setSelectedHandles(new Set());
                  }}
                  className="w-full px-2 py-1.5 rounded bg-[#0d1017] border border-white/10 text-slate-200 text-[11px]"
                >
                  {ownMeshes.map((m, idx) => (
                    <option key={`${m.label}-${idx}`} value={idx}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* 2D Canvas Background & 3D Checker Test */}
            <div className="p-2.5 rounded-lg bg-[#171c28] border border-white/10 space-y-2">
              <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-amber-300" />
                Pratinjau Tekstur
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['active_texture', 'Tekstur'],
                    ['checker', 'Checker'],
                    ['dark', 'Gelap'],
                  ] as const
                ).map(([m, lbl]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setBgMode(m)}
                    className={`py-1 rounded border text-[10px] font-medium ${
                      bgMode === m
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#0d1017] border-white/10 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={toggleCheckerOn3D}
                className={`w-full py-1.5 px-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  isCheckerPreviewActive
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-[#0d1017] hover:bg-[#1e2636] border-white/10 text-slate-200'
                }`}
              >
                {isCheckerPreviewActive ? (
                  <>
                    <Check className="w-3 h-3" />
                    Kembalikan Tekstur Asli
                  </>
                ) : (
                  <>
                    <Grid3X3 className="w-3 h-3 text-amber-300" />
                    Uji Checker di Objek 3D
                  </>
                )}
              </button>
            </div>

            {/* Auto Unwrap / Projections */}
            <div className="p-2.5 rounded-lg bg-[#171c28] border border-white/10 space-y-2">
              <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                Unwrap & Proyeksi UV
              </div>
              <label className="flex items-center justify-between gap-2 py-1 px-2 rounded bg-[#0d1017] border border-white/10 cursor-pointer">
                <span className="text-[10px] text-slate-200 font-medium">
                  Auto-Scale Bidang
                </span>
                <input
                  type="checkbox"
                  checked={selectedNode.material.uvAutoScale !== false}
                  onChange={(e) =>
                    onUpdateMaterial(selectedNode.id, { uvAutoScale: e.target.checked })
                  }
                  className="accent-amber-400 cursor-pointer"
                />
              </label>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={runScaleAwareBoxProjection}
                  className="col-span-2 py-1.5 px-2 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-[10px] text-emerald-200 font-semibold"
                >
                  Box Sesuai Skala ({selectedNode.scale.map((v) => v.toFixed(1)).join('×')})
                </button>
                <button
                  type="button"
                  onClick={() => runProjection('box', 'UV Box Project')}
                  className="py-1.5 px-2 rounded bg-[#0d1017] hover:bg-sky-500/20 border border-white/10 hover:border-sky-400/40 text-[10px] text-slate-200 font-medium"
                >
                  Box Project
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!activeGeo || !selectedNode) return;
                    pushUvSnapshot(activeGeo);
                    packUvIslands(activeGeo);
                    disableAutoScaleForManualUv();
                    setUvEpoch((e) => e + 1);
                    onUvMutated(selectedNode.id, 'Pack UV Islands');
                  }}
                  className="py-1.5 px-2 rounded bg-[#0d1017] hover:bg-amber-500/20 border border-white/10 hover:border-amber-400/40 text-[10px] text-amber-200 font-medium"
                >
                  Pack Islands
                </button>
                <button
                  type="button"
                  onClick={() => runProjection('planar_xy', 'UV Planar XY')}
                  className="py-1.5 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-300"
                >
                  Planar XY
                </button>
                <button
                  type="button"
                  onClick={() => runProjection('planar_xz', 'UV Planar XZ')}
                  className="py-1.5 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-300"
                >
                  Planar XZ
                </button>
                <button
                  type="button"
                  onClick={() => runProjection('planar_yz', 'UV Planar YZ')}
                  className="py-1.5 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-300"
                >
                  Planar YZ
                </button>
                <button
                  type="button"
                  onClick={() => runProjection('cylindrical', 'UV Silinder')}
                  className="py-1.5 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-300"
                >
                  Silinder
                </button>
                <button
                  type="button"
                  onClick={() => runProjection('spherical', 'UV Bola')}
                  className="col-span-2 py-1.5 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-300"
                >
                  Proyeksi Bola (Spherical)
                </button>
              </div>
            </div>

            {/* Quick UV Transforms */}
            <div className="p-2.5 rounded-lg bg-[#171c28] border border-white/10 space-y-2">
              <div className="font-semibold text-slate-200">Transformasi Cepat</div>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() =>
                    runQuickTransform(
                      (geo, snap, sel) => scaleUvHandles(geo, snap, sel, -1, 1),
                      'Flip UV Horizontal'
                    )
                  }
                  className="py-1 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-200 flex items-center justify-center gap-1"
                >
                  <FlipHorizontal className="w-3 h-3" />
                  Flip U
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runQuickTransform(
                      (geo, snap, sel) => scaleUvHandles(geo, snap, sel, 1, -1),
                      'Flip UV Vertikal'
                    )
                  }
                  className="py-1 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-200 flex items-center justify-center gap-1"
                >
                  <FlipVertical className="w-3 h-3" />
                  Flip V
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runQuickTransform(
                      (geo, snap, sel) => rotateUvHandles(geo, snap, sel, Math.PI / 2),
                      'Putar UV -90°'
                    )
                  }
                  className="py-1 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-200 flex items-center justify-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  -90°
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runQuickTransform(
                      (geo, snap, sel) => rotateUvHandles(geo, snap, sel, -Math.PI / 2),
                      'Putar UV +90°'
                    )
                  }
                  className="py-1 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-200 flex items-center justify-center gap-1"
                >
                  <RotateCw className="w-3 h-3" />
                  +90°
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  runQuickTransform(
                    (geo, snap, sel) => fitUvHandlesToUnitSquare(geo, snap, sel),
                    'Fit UV [0..1]'
                  )
                }
                className="w-full py-1.5 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-200"
              >
                Fit Pilihan ke [0..1]
              </button>
            </div>

            {/* Tile & Offset */}
            <div className="p-2.5 rounded-lg bg-[#171c28] border border-white/10 space-y-2">
              <div className="font-semibold text-slate-200">Pengulangan (Tile) & Offset</div>
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <label className="space-y-0.5">
                  <span className="text-slate-400">Tile U</span>
                  <input
                    type="number"
                    step="0.25"
                    value={tileU}
                    onChange={(e) => setTileU(Number(e.target.value) || 1)}
                    className="w-full px-1.5 py-1 rounded bg-[#0d1017] border border-white/10 text-slate-200 font-mono"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-slate-400">Tile V</span>
                  <input
                    type="number"
                    step="0.25"
                    value={tileV}
                    onChange={(e) => setTileV(Number(e.target.value) || 1)}
                    className="w-full px-1.5 py-1 rounded bg-[#0d1017] border border-white/10 text-slate-200 font-mono"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-slate-400">Offset U</span>
                  <input
                    type="number"
                    step="0.1"
                    value={offsetU}
                    onChange={(e) => setOffsetU(Number(e.target.value) || 0)}
                    className="w-full px-1.5 py-1 rounded bg-[#0d1017] border border-white/10 text-slate-200 font-mono"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-slate-400">Offset V</span>
                  <input
                    type="number"
                    step="0.1"
                    value={offsetV}
                    onChange={(e) => setOffsetV(Number(e.target.value) || 0)}
                    className="w-full px-1.5 py-1 rounded bg-[#0d1017] border border-white/10 text-slate-200 font-mono"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={handleApplyTileOffset}
                className="w-full py-1.5 px-2 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[10px] font-semibold"
              >
                Terapkan Tile & Offset
              </button>
            </div>

            {/* Export UV Layout PNG */}
            <button
              type="button"
              onClick={() => downloadUvLayoutPng(activeGeo, selectedNode.name)}
              className="w-full py-2 px-2.5 rounded-lg bg-[#171c28] hover:bg-[#1f2637] border border-white/10 text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-amber-300" />
              Export UV Layout (.png)
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
