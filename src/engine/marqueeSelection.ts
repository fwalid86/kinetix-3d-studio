export type MarqueeSelectMode = 'replace' | 'add' | 'subtract';

export interface MarqueeRectPx {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export interface NdcBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface ProjectedPointNdc {
  x: number;
  y: number;
  z: number;
}

export interface EditHandleScaleProfile {
  vertexRadius: number;
  vertexSelectedScale: number;
  selectedEdgeRadius: number;
  edgeHitRadius: number;
  cageOpacityEdge: number;
  cageOpacityDefault: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function normalizeMarqueeRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): MarqueeRectPx {
  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  const right = Math.max(x1, x2);
  const bottom = Math.max(y1, y2);
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}

export function screenRectToNdcBounds(
  rectPx: MarqueeRectPx,
  containerRect: { left: number; top: number; width: number; height: number }
): NdcBounds {
  const w = Math.max(1, containerRect.width);
  const h = Math.max(1, containerRect.height);
  const minX = ((rectPx.left - containerRect.left) / w) * 2 - 1;
  const maxX = ((rectPx.right - containerRect.left) / w) * 2 - 1;
  const minY = -((rectPx.bottom - containerRect.top) / h) * 2 + 1;
  const maxY = -((rectPx.top - containerRect.top) / h) * 2 + 1;
  return {
    minX: Math.min(minX, maxX),
    maxX: Math.max(minX, maxX),
    minY: Math.min(minY, maxY),
    maxY: Math.max(minY, maxY),
  };
}

export function isPointInNdcRect(
  x: number,
  y: number,
  z: number,
  bounds: NdcBounds
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
  if (z < -1 || z > 1) return false;
  return x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY;
}

/**
 * Liang-Barsky 2D line segment intersection against an axis-aligned NDC rectangle.
 */
export function segmentIntersectsRect2D(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bounds: NdcBounds
): boolean {
  if (
    !Number.isFinite(x1) ||
    !Number.isFinite(y1) ||
    !Number.isFinite(x2) ||
    !Number.isFinite(y2)
  ) {
    return false;
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  const p = [-dx, dx, -dy, dy];
  const q = [
    x1 - bounds.minX,
    bounds.maxX - x1,
    y1 - bounds.minY,
    bounds.maxY - y1,
  ];
  let u1 = 0;
  let u2 = 1;
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-10) {
      if (q[i] < 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > u2) return false;
        if (t > u1) u1 = t;
      } else {
        if (t < u1) return false;
        if (t < u2) u2 = t;
      }
    }
  }
  return u1 <= u2;
}

/**
 * Evaluates whether a projected 3D object bounding box should be selected by a screen marquee.
 * Prevents tiny marquee drags from accidentally grabbing huge full-viewport terrain/ground slabs
 * unless their center or majority lies inside the box.
 */
export function isProjectedBoxInMarquee(
  cornersNdc: ReadonlyArray<ProjectedPointNdc>,
  centerNdc: ProjectedPointNdc,
  bounds: NdcBounds
): boolean {
  if (isPointInNdcRect(centerNdc.x, centerNdc.y, centerNdc.z, bounds)) {
    return true;
  }

  const frontCorners = cornersNdc.filter(
    (c) => Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.z) && c.z >= -1 && c.z <= 1
  );
  if (frontCorners.length === 0) return false;

  let objMinX = Infinity;
  let objMaxX = -Infinity;
  let objMinY = Infinity;
  let objMaxY = -Infinity;
  let cornersInside = 0;

  for (const c of frontCorners) {
    if (c.x < objMinX) objMinX = c.x;
    if (c.x > objMaxX) objMaxX = c.x;
    if (c.y < objMinY) objMinY = c.y;
    if (c.y > objMaxY) objMaxY = c.y;
    if (c.x >= bounds.minX && c.x <= bounds.maxX && c.y >= bounds.minY && c.y <= bounds.maxY) {
      cornersInside++;
    }
  }

  const interMinX = Math.max(objMinX, bounds.minX);
  const interMaxX = Math.min(objMaxX, bounds.maxX);
  const interMinY = Math.max(objMinY, bounds.minY);
  const interMaxY = Math.min(objMaxY, bounds.maxY);

  if (interMaxX < interMinX || interMaxY < interMinY) {
    return false;
  }

  // Fully enclosed inside marquee
  if (
    objMinX >= bounds.minX &&
    objMaxX <= bounds.maxX &&
    objMinY >= bounds.minY &&
    objMaxY <= bounds.maxY
  ) {
    return true;
  }

  const clampedW = Math.max(1e-4, clamp(objMaxX, -1.5, 1.5) - clamp(objMinX, -1.5, 1.5));
  const clampedH = Math.max(1e-4, clamp(objMaxY, -1.5, 1.5) - clamp(objMinY, -1.5, 1.5));
  const viewportFraction = (clampedW * clampedH) / 4;

  // Giant floor / sky / environment slab covering >75% of viewport requires center hit or enclosure
  if (viewportFraction > 0.75) {
    return false;
  }

  if (cornersInside >= 2) {
    return true;
  }

  const overlapArea = (interMaxX - interMinX) * (interMaxY - interMinY);
  const objArea = Math.max(1e-5, (objMaxX - objMinX) * (objMaxY - objMinY));
  return overlapArea / objArea >= 0.35;
}

export function mergeMultiSelectIds<T>(
  currentIds: ReadonlyArray<T>,
  hitIds: ReadonlyArray<T>,
  mode: MarqueeSelectMode
): T[] {
  if (mode === 'replace') {
    return Array.from(new Set(hitIds));
  }
  if (mode === 'add') {
    const out = new Set<T>(currentIds);
    for (const id of hitIds) out.add(id);
    return Array.from(out);
  }
  const removeSet = new Set<T>(hitIds);
  return currentIds.filter((id) => !removeSet.has(id));
}

export function computeAdaptiveEditHandleSizes(
  boundingRadius: number
): EditHandleScaleProfile {
  const safeR = clamp(Number.isFinite(boundingRadius) ? boundingRadius : 1, 0.2, 20);
  return {
    vertexRadius: clamp(safeR * 0.011, 0.006, 0.015),
    vertexSelectedScale: 1.4,
    selectedEdgeRadius: clamp(safeR * 0.0036, 0.0018, 0.005),
    edgeHitRadius: clamp(safeR * 0.018, 0.009, 0.024),
    cageOpacityEdge: 0.14,
    cageOpacityDefault: 0.22,
  };
}
