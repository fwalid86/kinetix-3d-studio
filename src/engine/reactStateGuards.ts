export interface FrameDims {
  w: number;
  h: number;
}

export interface WebglCaps {
  isSoftwareGl: boolean;
  maxAniso: number;
}

export interface UvCoord {
  u: number;
  v: number;
}

export function areNumberSetsEqual(a: ReadonlySet<number>, b: ReadonlySet<number>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

export function areFrameDimsEqual(a: FrameDims, b: FrameDims): boolean {
  return a.w === b.w && a.h === b.h;
}

export function areWebglCapsEqual(a: WebglCaps, b: WebglCaps): boolean {
  return a.isSoftwareGl === b.isSoftwareGl && a.maxAniso === b.maxAniso;
}

export function isVec3Close(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  epsSq = 1e-6
): boolean {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return dx * dx + dy * dy + dz * dz <= epsSq;
}

export function areUvCoordsClose(
  a: UvCoord | null,
  b: UvCoord | null,
  eps = 5e-4
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return Math.abs(a.u - b.u) <= eps && Math.abs(a.v - b.v) <= eps;
}
