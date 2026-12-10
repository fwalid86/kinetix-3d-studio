import * as THREE from 'three';

export type UvSelectionMode = 'vertex' | 'face' | 'island';
export type UvProjectionMode = 'box' | 'planar_xy' | 'planar_xz' | 'planar_yz' | 'cylindrical' | 'spherical';

export interface UvTriangle {
  faceIdx: number;
  /** Buffer vertex indices [i0, i1, i2] */
  indices: [number, number, number];
  islandId: number;
}

export interface UvVertexHandle {
  id: number;
  u: number;
  v: number;
  /** Buffer vertex indices belonging to this UV handle */
  bufferIndices: number[];
  islandId: number;
}

export interface UvIsland {
  id: number;
  faceIndices: number[];
  bufferIndices: number[];
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
}

export interface UvMeshSnapshot {
  triangles: UvTriangle[];
  vertices: UvVertexHandle[];
  islands: UvIsland[];
  /** Map from buffer vertex index -> UvVertexHandle.id */
  bufferToHandle: Int32Array;
  vertexCount: number;
}

export function collectOwnMeshes(obj: THREE.Object3D | null): Array<{ label: string; mesh: THREE.Mesh }> {
  if (!obj) return [];
  const results: Array<{ label: string; mesh: THREE.Mesh }> = [];
  let fallbackCount = 1;

  const visit = (cur: THREE.Object3D, isRoot: boolean) => {
    if (!isRoot && cur.userData?.nodeId) return;
    const m = cur as THREE.Mesh;
    if (m.isMesh && !cur.userData?.isHelperMesh && m.geometry?.attributes?.position) {
      const label = (m.name && m.name.trim()) || `Mesh ${fallbackCount++}`;
      results.push({ label, mesh: m });
    }
    for (const child of cur.children) {
      visit(child, false);
    }
  };

  visit(obj, true);
  return results;
}

/**
 * Ensures the BufferGeometry has a valid writable `uv` Float32BufferAttribute.
 */
export function ensureUvAttribute(geometry: THREE.BufferGeometry): THREE.BufferAttribute {
  const pos = geometry.attributes.position as THREE.BufferAttribute | undefined;
  const count = pos ? pos.count : 0;
  let uv = geometry.attributes.uv as THREE.BufferAttribute | undefined;

  if (!uv || uv.count !== count) {
    const arr = new Float32Array(count * 2);
    if (pos && count > 0) {
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      const minX = box ? box.min.x : -1;
      const minY = box ? box.min.y : -1;
      const spanX = box ? Math.max(1e-4, box.max.x - box.min.x) : 2;
      const spanY = box ? Math.max(1e-4, box.max.y - box.min.y) : 2;
      for (let i = 0; i < count; i++) {
        arr[i * 2] = (pos.getX(i) - minX) / spanX;
        arr[i * 2 + 1] = (pos.getY(i) - minY) / spanY;
      }
    }
    uv = new THREE.BufferAttribute(arr, 2);
    geometry.setAttribute('uv', uv);
  }
  return uv;
}

function uvPosKey(
  pos: THREE.BufferAttribute,
  uv: THREE.BufferAttribute,
  idx: number
): string {
  const px = Math.round(pos.getX(idx) * 1000);
  const py = Math.round(pos.getY(idx) * 1000);
  const pz = Math.round(pos.getZ(idx) * 1000);
  const u = Math.round(uv.getX(idx) * 2000);
  const v = Math.round(uv.getY(idx) * 2000);
  return `${px}_${py}_${pz}|${u}_${v}`;
}

export function extractUvMeshSnapshot(geometry: THREE.BufferGeometry): UvMeshSnapshot {
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const uv = ensureUvAttribute(geometry);
  const vertexCount = pos.count;
  const idxAttr = geometry.index;

  const rawTris: Array<[number, number, number]> = [];
  if (idxAttr) {
    for (let i = 0; i + 2 < idxAttr.count; i += 3) {
      rawTris.push([idxAttr.getX(i), idxAttr.getX(i + 1), idxAttr.getX(i + 2)]);
    }
  } else {
    for (let i = 0; i + 2 < vertexCount; i += 3) {
      rawTris.push([i, i + 1, i + 2]);
    }
  }

  // Group triangles into UV islands via shared (position + UV) vertex keys
  const keyToFaces = new Map<string, number[]>();
  const triKeys: Array<[string, string, string]> = rawTris.map((tri, faceIdx) => {
    const k0 = uvPosKey(pos, uv, tri[0]);
    const k1 = uvPosKey(pos, uv, tri[1]);
    const k2 = uvPosKey(pos, uv, tri[2]);
    for (const k of [k0, k1, k2]) {
      const list = keyToFaces.get(k);
      if (list) list.push(faceIdx);
      else keyToFaces.set(k, [faceIdx]);
    }
    return [k0, k1, k2];
  });

  const faceIsland = new Int32Array(rawTris.length).fill(-1);
  const islands: UvIsland[] = [];

  for (let f = 0; f < rawTris.length; f++) {
    if (faceIsland[f] !== -1) continue;
    const islandId = islands.length;
    const queue = [f];
    faceIsland[f] = islandId;
    const faceIndices: number[] = [];
    const bufSet = new Set<number>();

    while (queue.length > 0) {
      const cur = queue.pop()!;
      faceIndices.push(cur);
      const tri = rawTris[cur];
      bufSet.add(tri[0]);
      bufSet.add(tri[1]);
      bufSet.add(tri[2]);

      const keys = triKeys[cur];
      for (const k of keys) {
        const neighbors = keyToFaces.get(k);
        if (!neighbors) continue;
        for (const nb of neighbors) {
          if (faceIsland[nb] === -1) {
            faceIsland[nb] = islandId;
            queue.push(nb);
          }
        }
      }
    }

    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    const bufferIndices = Array.from(bufSet);
    for (const bIdx of bufferIndices) {
      const uVal = uv.getX(bIdx);
      const vVal = uv.getY(bIdx);
      if (uVal < minU) minU = uVal;
      if (uVal > maxU) maxU = uVal;
      if (vVal < minV) minV = vVal;
      if (vVal > maxV) maxV = vVal;
    }

    islands.push({
      id: islandId,
      faceIndices,
      bufferIndices,
      minU: Number.isFinite(minU) ? minU : 0,
      maxU: Number.isFinite(maxU) ? maxU : 1,
      minV: Number.isFinite(minV) ? minV : 0,
      maxV: Number.isFinite(maxV) ? maxV : 1,
    });
  }

  const triangles: UvTriangle[] = rawTris.map((indices, faceIdx) => ({
    faceIdx,
    indices,
    islandId: faceIsland[faceIdx],
  }));

  // Build vertex handles grouped per island + (posKey + uvKey)
  const bufferToHandle = new Int32Array(vertexCount).fill(-1);
  const handleMap = new Map<string, UvVertexHandle>();
  const vertices: UvVertexHandle[] = [];

  for (let f = 0; f < triangles.length; f++) {
    const tri = triangles[f];
    for (const bIdx of tri.indices) {
      if (bufferToHandle[bIdx] !== -1) continue;
      const hKey = `${tri.islandId}|${uvPosKey(pos, uv, bIdx)}`;
      let handle = handleMap.get(hKey);
      if (!handle) {
        handle = {
          id: vertices.length,
          u: uv.getX(bIdx),
          v: uv.getY(bIdx),
          bufferIndices: [],
          islandId: tri.islandId,
        };
        handleMap.set(hKey, handle);
        vertices.push(handle);
      }
      handle.bufferIndices.push(bIdx);
      bufferToHandle[bIdx] = handle.id;
    }
  }

  return {
    triangles,
    vertices,
    islands,
    bufferToHandle,
    vertexCount,
  };
}

export function cloneUvArray(geometry: THREE.BufferGeometry): Float32Array {
  const uv = ensureUvAttribute(geometry);
  return new Float32Array(uv.array as ArrayLike<number>);
}

export function restoreUvArray(geometry: THREE.BufferGeometry, data: Float32Array): void {
  const uv = ensureUvAttribute(geometry);
  if (uv.array.length === data.length) {
    (uv.array as Float32Array).set(data);
    uv.needsUpdate = true;
  } else {
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(data), 2));
  }
}

function getTargetBufferIndices(
  snapshot: UvMeshSnapshot,
  selectedHandleIds: Set<number>
): number[] {
  if (selectedHandleIds.size === 0) {
    // If nothing is selected, transform all vertices
    const all: number[] = [];
    for (const v of snapshot.vertices) {
      for (const b of v.bufferIndices) all.push(b);
    }
    return all;
  }
  const out: number[] = [];
  for (const hId of selectedHandleIds) {
    const h = snapshot.vertices[hId];
    if (!h) continue;
    for (const b of h.bufferIndices) out.push(b);
  }
  return out;
}

export function computeSelectionUvBounds(
  geometry: THREE.BufferGeometry,
  snapshot: UvMeshSnapshot,
  selectedHandleIds: Set<number>
): { minU: number; maxU: number; minV: number; maxV: number; centerU: number; centerV: number } {
  const uv = ensureUvAttribute(geometry);
  const targets = getTargetBufferIndices(snapshot, selectedHandleIds);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const b of targets) {
    const u = uv.getX(b);
    const v = uv.getY(b);
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  if (!Number.isFinite(minU)) {
    return { minU: 0, maxU: 1, minV: 0, maxV: 1, centerU: 0.5, centerV: 0.5 };
  }
  return {
    minU,
    maxU,
    minV,
    maxV,
    centerU: (minU + maxU) * 0.5,
    centerV: (minV + maxV) * 0.5,
  };
}

export function translateUvHandles(
  geometry: THREE.BufferGeometry,
  snapshot: UvMeshSnapshot,
  selectedHandleIds: Set<number>,
  du: number,
  dv: number
): void {
  const uv = ensureUvAttribute(geometry);
  const targets = getTargetBufferIndices(snapshot, selectedHandleIds);
  for (const b of targets) {
    uv.setXY(b, uv.getX(b) + du, uv.getY(b) + dv);
  }
  uv.needsUpdate = true;
}

export function scaleUvHandles(
  geometry: THREE.BufferGeometry,
  snapshot: UvMeshSnapshot,
  selectedHandleIds: Set<number>,
  su: number,
  sv: number,
  pivotU?: number,
  pivotV?: number
): void {
  const uv = ensureUvAttribute(geometry);
  const bounds = computeSelectionUvBounds(geometry, snapshot, selectedHandleIds);
  const cu = pivotU ?? bounds.centerU;
  const cv = pivotV ?? bounds.centerV;
  const targets = getTargetBufferIndices(snapshot, selectedHandleIds);
  for (const b of targets) {
    const nu = cu + (uv.getX(b) - cu) * su;
    const nv = cv + (uv.getY(b) - cv) * sv;
    uv.setXY(b, nu, nv);
  }
  uv.needsUpdate = true;
}

export function rotateUvHandles(
  geometry: THREE.BufferGeometry,
  snapshot: UvMeshSnapshot,
  selectedHandleIds: Set<number>,
  angleRad: number,
  pivotU?: number,
  pivotV?: number
): void {
  const uv = ensureUvAttribute(geometry);
  const bounds = computeSelectionUvBounds(geometry, snapshot, selectedHandleIds);
  const cu = pivotU ?? bounds.centerU;
  const cv = pivotV ?? bounds.centerV;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const targets = getTargetBufferIndices(snapshot, selectedHandleIds);
  for (const b of targets) {
    const du = uv.getX(b) - cu;
    const dv = uv.getY(b) - cv;
    uv.setXY(b, cu + du * cos - dv * sin, cv + du * sin + dv * cos);
  }
  uv.needsUpdate = true;
}

export function fitUvHandlesToUnitSquare(
  geometry: THREE.BufferGeometry,
  snapshot: UvMeshSnapshot,
  selectedHandleIds: Set<number>,
  padding = 0.03,
  preserveAspect = true
): void {
  const uv = ensureUvAttribute(geometry);
  const bounds = computeSelectionUvBounds(geometry, snapshot, selectedHandleIds);
  const spanU = Math.max(1e-5, bounds.maxU - bounds.minU);
  const spanV = Math.max(1e-5, bounds.maxV - bounds.minV);
  const targetSpan = 1 - padding * 2;
  const scaleU = preserveAspect ? targetSpan / Math.max(spanU, spanV) : targetSpan / spanU;
  const scaleV = preserveAspect ? targetSpan / Math.max(spanU, spanV) : targetSpan / spanV;
  const offsetU = (1 - spanU * scaleU) * 0.5;
  const offsetV = (1 - spanV * scaleV) * 0.5;
  const targets = getTargetBufferIndices(snapshot, selectedHandleIds);
  for (const b of targets) {
    const nu = offsetU + (uv.getX(b) - bounds.minU) * scaleU;
    const nv = offsetV + (uv.getY(b) - bounds.minV) * scaleV;
    uv.setXY(b, nu, nv);
  }
  uv.needsUpdate = true;
}

/**
 * Ensures UV projection never tears indexed triangles across seams by converting to non-indexed
 * when a topological projection requires per-face UV seams (e.g. Box, Cylindrical, Spherical).
 */
function ensureNonIndexedForSeamProjection(geometry: THREE.BufferGeometry): void {
  if (!geometry.index) return;
  const nonIdx = geometry.toNonIndexed();
  for (const key of Object.keys(geometry.attributes)) {
    geometry.deleteAttribute(key);
  }
  for (const key of Object.keys(nonIdx.attributes)) {
    geometry.setAttribute(key, nonIdx.attributes[key]);
  }
  geometry.setIndex(null);
  nonIdx.dispose();
}

export function applyUvProjection(
  geometry: THREE.BufferGeometry,
  mode: UvProjectionMode
): void {
  const pos = geometry.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos || pos.count === 0) return;

  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  if (mode === 'planar_xy' || mode === 'planar_xz' || mode === 'planar_yz') {
    const uv = ensureUvAttribute(geometry);
    const pad = 0.04;
    const span = 1 - pad * 2;
    const maxDim =
      mode === 'planar_xy'
        ? Math.max(1e-4, size.x, size.y)
        : mode === 'planar_xz'
        ? Math.max(1e-4, size.x, size.z)
        : Math.max(1e-4, size.z, size.y);

    const spanA =
      mode === 'planar_xy' ? size.x : mode === 'planar_xz' ? size.x : size.z;
    const spanB =
      mode === 'planar_xy' ? size.y : mode === 'planar_xz' ? size.z : size.y;
    const offU = (1 - (spanA / maxDim) * span) * 0.5;
    const offV = (1 - (spanB / maxDim) * span) * 0.5;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) - box.min.x;
      const y = pos.getY(i) - box.min.y;
      const z = pos.getZ(i) - box.min.z;
      let u = 0;
      let v = 0;
      if (mode === 'planar_xy') {
        u = offU + (x / maxDim) * span;
        v = offV + (y / maxDim) * span;
      } else if (mode === 'planar_xz') {
        u = offU + (x / maxDim) * span;
        v = offV + (z / maxDim) * span;
      } else {
        u = offU + (z / maxDim) * span;
        v = offV + (y / maxDim) * span;
      }
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
    return;
  }

  ensureNonIndexedForSeamProjection(geometry);
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const uv = ensureUvAttribute(geometry);
  const triCount = Math.floor(posAttr.count / 3);

  if (mode === 'box') {
    // 6-direction cube projection packed into a clean 3x2 UV atlas
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const n = new THREE.Vector3();

    const maxX = Math.max(1e-4, size.x);
    const maxY = Math.max(1e-4, size.y);
    const maxZ = Math.max(1e-4, size.z);
    const cellW = 1 / 3;
    const cellH = 1 / 2;
    const cellPad = 0.025;

    for (let t = 0; t < triCount; t++) {
      const i0 = t * 3;
      const i1 = t * 3 + 1;
      const i2 = t * 3 + 2;
      a.fromBufferAttribute(posAttr, i0);
      b.fromBufferAttribute(posAttr, i1);
      c.fromBufferAttribute(posAttr, i2);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      n.crossVectors(ab, ac).normalize();

      const ax = Math.abs(n.x);
      const ay = Math.abs(n.y);
      const az = Math.abs(n.z);

      let slot = 0; // 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z, 5:-Z
      if (ax >= ay && ax >= az) slot = n.x >= 0 ? 0 : 1;
      else if (ay >= ax && ay >= az) slot = n.y >= 0 ? 2 : 3;
      else slot = n.z >= 0 ? 4 : 5;

      const col = slot % 3;
      const row = Math.floor(slot / 3);
      const baseU = col * cellW + cellPad;
      const baseV = row * cellH + cellPad;
      const innerW = cellW - cellPad * 2;
      const innerH = cellH - cellPad * 2;

      for (const idx of [i0, i1, i2]) {
        const vx = (posAttr.getX(idx) - box.min.x) / maxX;
        const vy = (posAttr.getY(idx) - box.min.y) / maxY;
        const vz = (posAttr.getZ(idx) - box.min.z) / maxZ;

        let lu = 0;
        let lv = 0;
        if (slot === 0) {
          lu = 1 - vz;
          lv = vy;
        } else if (slot === 1) {
          lu = vz;
          lv = vy;
        } else if (slot === 2) {
          lu = vx;
          lv = 1 - vz;
        } else if (slot === 3) {
          lu = vx;
          lv = vz;
        } else if (slot === 4) {
          lu = vx;
          lv = vy;
        } else {
          lu = 1 - vx;
          lv = vy;
        }
        uv.setXY(idx, baseU + lu * innerW, baseV + lv * innerH);
      }
    }
    uv.needsUpdate = true;
    return;
  }

  if (mode === 'cylindrical') {
    const spanY = Math.max(1e-4, size.y);
    for (let t = 0; t < triCount; t++) {
      const idxs = [t * 3, t * 3 + 1, t * 3 + 2];
      const us = idxs.map((idx) => {
        const dx = posAttr.getX(idx) - center.x;
        const dz = posAttr.getZ(idx) - center.z;
        return Math.atan2(dx, dz) / (Math.PI * 2) + 0.5;
      });
      const vs = idxs.map((idx) => (posAttr.getY(idx) - box.min.y) / spanY);

      // Fix seam crossing (-PI / +PI wrap)
      const minU = Math.min(...us);
      const maxU = Math.max(...us);
      if (maxU - minU > 0.5) {
        for (let k = 0; k < 3; k++) {
          if (us[k] < 0.5) us[k] += 1;
        }
      }

      for (let k = 0; k < 3; k++) {
        uv.setXY(idxs[k], us[k], vs[k]);
      }
    }
    uv.needsUpdate = true;
    return;
  }

  // Spherical
  for (let t = 0; t < triCount; t++) {
    const idxs = [t * 3, t * 3 + 1, t * 3 + 2];
    const us: number[] = [];
    const vs: number[] = [];
    for (const idx of idxs) {
      const dx = posAttr.getX(idx) - center.x;
      const dy = posAttr.getY(idx) - center.y;
      const dz = posAttr.getZ(idx) - center.z;
      const r = Math.max(1e-5, Math.hypot(dx, dy, dz));
      us.push(Math.atan2(dx, dz) / (Math.PI * 2) + 0.5);
      vs.push(1 - Math.acos(Math.max(-1, Math.min(1, dy / r))) / Math.PI);
    }
    const minU = Math.min(...us);
    const maxU = Math.max(...us);
    if (maxU - minU > 0.5) {
      for (let k = 0; k < 3; k++) {
        if (us[k] < 0.5) us[k] += 1;
      }
    }
    for (let k = 0; k < 3; k++) {
      uv.setXY(idxs[k], us[k], vs[k]);
    }
  }
  uv.needsUpdate = true;
}

/**
 * Projects UVs per dominant face normal scaled by object dimensions so texel density remains
 * consistent across non-uniformly scaled faces without stretching.
 */
export function applyScaleAwareBoxUv(
  geometry: THREE.BufferGeometry,
  worldScale: THREE.Vector3 | [number, number, number] = [1, 1, 1],
  tileUnit = 1.2
): void {
  const pos = geometry.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos || pos.count === 0) return;

  const sx = Array.isArray(worldScale) ? Math.max(1e-4, Math.abs(worldScale[0] || 1)) : Math.max(1e-4, Math.abs(worldScale.x || 1));
  const sy = Array.isArray(worldScale) ? Math.max(1e-4, Math.abs(worldScale[1] || 1)) : Math.max(1e-4, Math.abs(worldScale.y || 1));
  const sz = Array.isArray(worldScale) ? Math.max(1e-4, Math.abs(worldScale[2] || 1)) : Math.max(1e-4, Math.abs(worldScale.z || 1));
  const unit = Math.max(1e-4, tileUnit);

  ensureNonIndexedForSeamProjection(geometry);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const uv = ensureUvAttribute(geometry);
  const triCount = Math.floor(posAttr.count / 3);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const i1 = t * 3 + 1;
    const i2 = t * 3 + 2;
    a.fromBufferAttribute(posAttr, i0);
    b.fromBufferAttribute(posAttr, i1);
    c.fromBufferAttribute(posAttr, i2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    ab.set(ab.x * sx, ab.y * sy, ab.z * sz);
    ac.set(ac.x * sx, ac.y * sy, ac.z * sz);
    n.crossVectors(ab, ac);
    if (n.lengthSq() > 1e-12) n.normalize();

    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);

    let slot = 0; // 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z, 5:-Z
    if (ax >= ay && ax >= az) slot = n.x >= 0 ? 0 : 1;
    else if (ay >= ax && ay >= az) slot = n.y >= 0 ? 2 : 3;
    else slot = n.z >= 0 ? 4 : 5;

    for (const idx of [i0, i1, i2]) {
      const px = posAttr.getX(idx) - box.min.x;
      const py = posAttr.getY(idx) - box.min.y;
      const pz = posAttr.getZ(idx) - box.min.z;

      let u = 0;
      let v = 0;
      if (slot === 0) {
        u = ((box.max.z - posAttr.getZ(idx)) * sz) / unit;
        v = (py * sy) / unit;
      } else if (slot === 1) {
        u = (pz * sz) / unit;
        v = (py * sy) / unit;
      } else if (slot === 2) {
        u = (px * sx) / unit;
        v = ((box.max.z - posAttr.getZ(idx)) * sz) / unit;
      } else if (slot === 3) {
        u = (px * sx) / unit;
        v = (pz * sz) / unit;
      } else if (slot === 4) {
        u = (px * sx) / unit;
        v = (py * sy) / unit;
      } else {
        u = ((box.max.x - posAttr.getX(idx)) * sx) / unit;
        v = (py * sy) / unit;
      }
      uv.setXY(idx, u, v);
    }
  }
  uv.needsUpdate = true;
}

/**
 * Shelf-packs all UV islands cleanly inside [padding, 1 - padding] without overlap.
 */
export function packUvIslands(geometry: THREE.BufferGeometry, padding = 0.025): void {
  const snapshot = extractUvMeshSnapshot(geometry);
  if (snapshot.islands.length === 0) return;
  const uv = ensureUvAttribute(geometry);

  interface IslandItem {
    island: UvIsland;
    w: number;
    h: number;
  }

  const items: IslandItem[] = snapshot.islands.map((island) => ({
    island,
    w: Math.max(0.02, island.maxU - island.minU),
    h: Math.max(0.02, island.maxV - island.minV),
  }));

  // Sort tallest first for compact shelf packing
  items.sort((a, b) => b.h - a.h);

  const totalArea = items.reduce((acc, it) => acc + it.w * it.h, 0);
  const targetRowWidth = Math.max(
    Math.max(...items.map((it) => it.w)),
    Math.sqrt(totalArea * 1.25)
  );

  let curX = 0;
  let curY = 0;
  let rowH = 0;
  let maxUsedW = 0;
  const gap = Math.max(0.015, targetRowWidth * 0.03);

  const placements: Array<{ item: IslandItem; x: number; y: number }> = [];

  for (const item of items) {
    if (curX > 0 && curX + item.w > targetRowWidth) {
      curX = 0;
      curY += rowH + gap;
      rowH = 0;
    }
    placements.push({ item, x: curX, y: curY });
    curX += item.w + gap;
    if (curX - gap > maxUsedW) maxUsedW = curX - gap;
    if (item.h > rowH) rowH = item.h;
  }

  const totalH = Math.max(1e-4, curY + rowH);
  const totalW = Math.max(1e-4, maxUsedW);
  const usable = 1 - padding * 2;
  const scale = usable / Math.max(totalW, totalH);
  const offsetX = padding + (usable - totalW * scale) * 0.5;
  const offsetY = padding + (usable - totalH * scale) * 0.5;

  for (const p of placements) {
    const { island } = p.item;
    for (const bIdx of island.bufferIndices) {
      const nu = offsetX + (p.x + (uv.getX(bIdx) - island.minU)) * scale;
      const nv = offsetY + (p.y + (uv.getY(bIdx) - island.minV)) * scale;
      uv.setXY(bIdx, nu, nv);
    }
  }
  uv.needsUpdate = true;
}

/**
 * Generates a crisp high-contrast UV test checker image on an offscreen canvas.
 */
let cachedUvCheckerCanvas: HTMLCanvasElement | null = null;
export function getUvTestCheckerCanvas(): HTMLCanvasElement {
  if (cachedUvCheckerCanvas) return cachedUvCheckerCanvas;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cells = 8;
  const step = size / cells;
  const cols = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const quadColors = [
    ['#1e293b', '#334155'], // top-left
    ['#1e3a5f', '#2563eb'], // top-right
    ['#3b2f1e', '#b45309'], // bottom-left
    ['#1e3b2f', '#059669'], // bottom-right
  ];

  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const qIdx = (r < 4 ? 0 : 2) + (c < 4 ? 0 : 1);
      const isAlt = (r + c) % 2 === 0;
      ctx.fillStyle = isAlt ? quadColors[qIdx][0] : quadColors[qIdx][1];
      ctx.fillRect(c * step, r * step, step, step);

      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(c * step, r * step, step, step);

      ctx.fillStyle = isAlt ? 'rgba(226,232,240,0.6)' : 'rgba(255,255,255,0.8)';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${cols[c]}${cells - r}`, c * step + step * 0.5, r * step + step * 0.5);
    }
  }

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  cachedUvCheckerCanvas = canvas;
  return canvas;
}

/**
 * Exports a transparent 1024x1024 UV Wireframe Layout PNG for external texturing.
 */
export function downloadUvLayoutPng(geometry: THREE.BufferGeometry, fileName: string): void {
  const snapshot = extractUvMeshSnapshot(geometry);
  const uv = ensureUvAttribute(geometry);
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
  ctx.fillStyle = 'rgba(245, 158, 11, 0.10)';
  ctx.lineWidth = 1.5;

  for (const tri of snapshot.triangles) {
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
    ctx.fill();
    ctx.stroke();
  }

  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName.replace(/[^a-z0-9_-]/gi, '_')}_uv_layout.png`;
  a.click();
}
