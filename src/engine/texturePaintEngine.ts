import * as THREE from 'three';
import { ProceduralTextureId, TexturePaintBrushConfig } from '../types/studio';
import { getProceduralTexture } from './proceduralTextures';
import { configureScaleAdaptiveTriplanarShader } from './realisticModels';
import { collectOwnMeshes } from './uvEditorEngine';

export interface PaintCanvasEntry {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
}

const meshPaintMap = new WeakMap<THREE.Mesh, PaintCanvasEntry>();
const DEFAULT_TEX_SIZE = 512;

export function hasPaintTexture(mesh: THREE.Mesh | null): boolean {
  return Boolean(mesh && meshPaintMap.has(mesh));
}

export function getFirstPaintableMesh(obj: THREE.Object3D | null): THREE.Mesh | null {
  const list = collectOwnMeshes(obj);
  return list[0]?.mesh ?? null;
}

export function ensurePaintCanvasForMesh(
  mesh: THREE.Mesh,
  baseColorHex = '#d4d8e1',
  maxAnisotropy = 4
): PaintCanvasEntry {
  const existing = meshPaintMap.get(mesh);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = DEFAULT_TEX_SIZE;
  canvas.height = DEFAULT_TEX_SIZE;
  const ctx = canvas.getContext('2d')!;

  // Seed canvas with existing map image or material color
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const primaryMat = mats[0] as THREE.MeshStandardMaterial | undefined;
  const seedColor = primaryMat?.color ? `#${primaryMat.color.getHexString()}` : baseColorHex;
  ctx.fillStyle = seedColor;
  ctx.fillRect(0, 0, DEFAULT_TEX_SIZE, DEFAULT_TEX_SIZE);

  if (primaryMat?.map?.image) {
    try {
      ctx.drawImage(
        primaryMat.map.image as CanvasImageSource,
        0,
        0,
        DEFAULT_TEX_SIZE,
        DEFAULT_TEX_SIZE
      );
    } catch {
      // ignore if external image isn't drawable
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;

  for (const rawMat of mats) {
    if (!rawMat) continue;
    const mat = rawMat as THREE.MeshStandardMaterial;
    mat.map = texture;
    if (mat.color) mat.color.set('#ffffff');
    mat.userData.opaqueTexture = true;
    mat.userData.paintCanvasTex = true;
    configureScaleAdaptiveTriplanarShader(mat, false);
    mat.needsUpdate = true;
  }

  const entry: PaintCanvasEntry = { canvas, ctx, texture };
  meshPaintMap.set(mesh, entry);
  return entry;
}

function drawRadialDab(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  radius: number,
  color: string,
  opacity: number,
  hardness: number
) {
  const r = Math.max(1, radius);
  const clampedHard = Math.max(0.05, Math.min(1, hardness));
  ctx.save();
  ctx.globalAlpha = Math.max(0.02, Math.min(1, opacity));
  if (clampedHard >= 0.96) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const grad = ctx.createRadialGradient(px, py, r * clampedHard * 0.85, px, py, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    // Use temporary alpha mask via globalAlpha + solid gradient stop
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function paintStrokeAtUv(
  mesh: THREE.Mesh,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  brush: TexturePaintBrushConfig,
  baseColorHex: string,
  maxAnisotropy = 4
): PaintCanvasEntry {
  const entry = ensurePaintCanvasForMesh(mesh, baseColorHex, maxAnisotropy);
  const { ctx, canvas, texture } = entry;
  const w = canvas.width;
  const h = canvas.height;

  // Wrap UV into [0..1] with canvas Y flipped (UV v=1 is top -> y=0)
  const wrapUv = (val: number) => ((val % 1) + 1) % 1;
  const x0 = wrapUv(u0) * w;
  const y0 = (1 - wrapUv(v0)) * h;
  const x1 = wrapUv(u1) * w;
  const y1 = (1 - wrapUv(v1)) * h;

  if (brush.mode === 'fill') {
    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1, brush.opacity));
    ctx.fillStyle = brush.color;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    texture.needsUpdate = true;
    return entry;
  }

  const paintColor = brush.mode === 'erase' ? baseColorHex : brush.color;
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const step = Math.max(1.5, brush.radius * 0.25);
  // Avoid wrapping artifact across UV seam jumps
  if (dist > w * 0.42) {
    drawRadialDab(ctx, x1, y1, brush.radius, paintColor, brush.opacity, brush.hardness);
  } else {
    const steps = Math.max(1, Math.ceil(dist / step));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      drawRadialDab(ctx, px, py, brush.radius, paintColor, brush.opacity, brush.hardness);
    }
  }

  texture.needsUpdate = true;
  return entry;
}

export function fillPaintTexture(
  mesh: THREE.Mesh,
  color: string,
  baseColorHex: string,
  maxAnisotropy = 4
): PaintCanvasEntry {
  const entry = ensurePaintCanvasForMesh(mesh, baseColorHex, maxAnisotropy);
  entry.ctx.save();
  entry.ctx.globalAlpha = 1;
  entry.ctx.fillStyle = color;
  entry.ctx.fillRect(0, 0, entry.canvas.width, entry.canvas.height);
  entry.ctx.restore();
  entry.texture.needsUpdate = true;
  return entry;
}

export function clearPaintTextureFromMesh(
  mesh: THREE.Mesh,
  baseColorHex: string,
  preset: ProceduralTextureId,
  maxAnisotropy = 4
): void {
  const existing = meshPaintMap.get(mesh);
  if (existing) {
    existing.texture.dispose();
    meshPaintMap.delete(mesh);
  }
  const tex = getProceduralTexture(preset, maxAnisotropy);
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const rawMat of mats) {
    if (!rawMat) continue;
    const mat = rawMat as THREE.MeshStandardMaterial;
    mat.map = tex;
    if (mat.color) mat.color.set(baseColorHex);
    delete mat.userData.paintCanvasTex;
    delete mat.userData.opaqueTexture;
    configureScaleAdaptiveTriplanarShader(
      mat,
      Boolean(tex?.userData?.isProceduralPreset || mat.bumpMap?.userData?.isProceduralBumpPreset),
      1.2
    );
    mat.needsUpdate = true;
  }
}

export function downloadPaintTexturePng(mesh: THREE.Mesh, fileName = 'kinetix-texture'): boolean {
  const existing = meshPaintMap.get(mesh);
  if (!existing) return false;
  const safe = fileName.toLowerCase().replace(/[^a-z0-9-_]+/g, '-') || 'kinetix-texture';
  existing.canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safe}.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
  return true;
}
