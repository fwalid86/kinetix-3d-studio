import * as THREE from 'three';
import { PolyDrawOutputMode, SculptBrushMode } from '../types/studio';

export interface Point2D {
  x: number; // -1 to 1 normalized
  y: number; // -1 to 1 normalized
}

export type SketchBuildMode = 'shape2d' | 'extrude3d' | 'lathe3d' | 'tube3d';

export interface SketchBuildOptions {
  mode: SketchBuildMode;
  smoothSpline: boolean;
  extrudeDepth: number;
  bevelSize: number;
  bevelThickness: number;
  latheSegments: number;
  tubeRadius: number;
}

export interface VertexCluster {
  id: number;
  position: THREE.Vector3;
  indices: number[]; // indices into position buffer attribute
}

export interface EdgeCluster {
  id: number;
  clusterA: number;
  clusterB: number;
  posA: THREE.Vector3;
  posB: THREE.Vector3;
  faceIndices: number[];
}

export type ManualStarterKind = 'cube' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'plane';

export function createManualStarterGeometry(kind: ManualStarterKind): THREE.BufferGeometry {
  let geo: THREE.BufferGeometry;
  switch (kind) {
    case 'sphere':
      geo = new THREE.SphereGeometry(0.85, 16, 12);
      break;
    case 'cylinder':
      geo = new THREE.CylinderGeometry(0.75, 0.75, 1.5, 16, 2);
      break;
    case 'cone':
      geo = new THREE.ConeGeometry(0.85, 1.6, 16, 2);
      break;
    case 'torus':
      geo = new THREE.TorusGeometry(0.75, 0.28, 12, 24);
      break;
    case 'plane':
      geo = new THREE.PlaneGeometry(2.2, 2.2, 4, 4);
      geo.rotateX(-Math.PI / 2);
      break;
    case 'cube':
    default:
      geo = new THREE.BoxGeometry(1.4, 1.4, 1.4, 1, 1, 1);
      break;
  }
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (nonIdx !== geo) geo.dispose();
  centerAndGroundGeometry(nonIdx);
  nonIdx.computeVertexNormals();
  return nonIdx;
}

export function buildGeometryFrom2DSketch(
  points: Point2D[],
  opts: SketchBuildOptions
): THREE.BufferGeometry {
  const safePts =
    points.length >= 3
      ? points
      : [
          { x: -0.6, y: -0.6 },
          { x: 0.6, y: -0.6 },
          { x: 0.6, y: 0.6 },
          { x: -0.6, y: 0.6 },
        ];

  let geometry: THREE.BufferGeometry;

  if (opts.mode === 'lathe3d') {
    const lathePts = safePts.map(
      (p) => new THREE.Vector2(Math.max(0.02, Math.abs(p.x) * 1.1), (p.y + 1) * 0.9)
    );
    if (opts.smoothSpline && lathePts.length >= 3) {
      const spline = new THREE.SplineCurve(lathePts);
      geometry = new THREE.LatheGeometry(spline.getPoints(32), opts.latheSegments);
    } else {
      geometry = new THREE.LatheGeometry(lathePts, opts.latheSegments);
    }
  } else if (opts.mode === 'tube3d') {
    const curvePts = safePts.map((p, i) => {
      const zWave = Math.sin((i / safePts.length) * Math.PI * 2) * 0.45;
      return new THREE.Vector3(p.x * 1.4, (p.y + 1) * 0.9, zWave);
    });
    const curve = new THREE.CatmullRomCurve3(curvePts, false);
    geometry = new THREE.TubeGeometry(curve, 64, Math.max(0.04, opts.tubeRadius), 16, false);
  } else {
    const shape = new THREE.Shape();
    if (opts.smoothSpline && safePts.length >= 3) {
      const vecs = safePts.map((p) => new THREE.Vector2(p.x * 1.3, p.y * 1.3));
      const closedSpline = new THREE.SplineCurve([...vecs, vecs[0]]);
      const sampled = closedSpline.getPoints(48);
      shape.moveTo(sampled[0].x, sampled[0].y);
      for (let i = 1; i < sampled.length; i++) {
        shape.lineTo(sampled[i].x, sampled[i].y);
      }
      shape.closePath();
    } else {
      shape.moveTo(safePts[0].x * 1.3, safePts[0].y * 1.3);
      for (let i = 1; i < safePts.length; i++) {
        shape.lineTo(safePts[i].x * 1.3, safePts[i].y * 1.3);
      }
      shape.closePath();
    }

    if (opts.mode === 'shape2d') {
      geometry = new THREE.ShapeGeometry(shape, 24);
    } else {
      geometry = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.05, opts.extrudeDepth),
        bevelEnabled: opts.bevelSize > 0.005,
        bevelSize: opts.bevelSize,
        bevelThickness: opts.bevelThickness,
        bevelSegments: 3,
        curveSegments: 20,
      });
    }
  }

  centerAndGroundGeometry(geometry);
  geometry.computeVertexNormals();
  return geometry;
}

export function buildGeometryFrom3DPoints(
  points: THREE.Vector3[],
  outputMode: PolyDrawOutputMode,
  param = 0.2
): THREE.BufferGeometry {
  const safe =
    points.length >= 2
      ? points
      : [new THREE.Vector3(-0.8, 0, 0), new THREE.Vector3(0.8, 0, 0), new THREE.Vector3(0.8, 0, 0.8)];

  let geometry: THREE.BufferGeometry;

  if (outputMode === 'tube') {
    const curve = new THREE.CatmullRomCurve3(safe, false);
    geometry = new THREE.TubeGeometry(curve, Math.max(24, safe.length * 10), Math.max(0.04, param), 14, false);
  } else if (outputMode === 'wall') {
    // Extrude a vertical ribbon / wall along 3D polyline points
    const height = Math.max(0.15, param * 3.5);
    const verts: number[] = [];
    for (let i = 0; i < safe.length - 1; i++) {
      const a = safe[i];
      const b = safe[i + 1];
      const aTop = new THREE.Vector3(a.x, a.y + height, a.z);
      const bTop = new THREE.Vector3(b.x, b.y + height, b.z);
      verts.push(
        a.x, a.y, a.z, b.x, b.y, b.z, bTop.x, bTop.y, bTop.z,
        a.x, a.y, a.z, bTop.x, bTop.y, bTop.z, aTop.x, aTop.y, aTop.z
      );
    }
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts), 3));
  } else if (outputMode === 'lathe') {
    const lathePts = safe.map((p) => {
      const r = Math.max(0.03, Math.hypot(p.x, p.z));
      return new THREE.Vector2(r, Math.max(0, p.y));
    });
    geometry = new THREE.LatheGeometry(lathePts, 28);
  } else {
    // 'polygon' — closed XZ shape extruded vertically by param * 2
    const pts2d = (safe.length >= 3 ? safe : [...safe, new THREE.Vector3(0, 0, -0.5)]).map(
      (p) => new THREE.Vector2(p.x, p.z)
    );
    const shape = new THREE.Shape(pts2d);
    geometry = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.08, param * 2.0),
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 2,
    });
    geometry.rotateX(Math.PI / 2);
  }

  const out = geometry.index ? geometry.toNonIndexed() : geometry;
  if (out !== geometry) geometry.dispose();
  centerAndGroundGeometry(out);
  out.computeVertexNormals();
  return out;
}

export function centerAndGroundGeometry(geo: THREE.BufferGeometry) {
  geo.computeBoundingBox();
  if (!geo.boundingBox) return;
  const center = new THREE.Vector3();
  geo.boundingBox.getCenter(center);
  geo.translate(-center.x, -geo.boundingBox.min.y, -center.z);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

export function findEditableMesh(obj: THREE.Object3D | null): THREE.Mesh | null {
  if (!obj) return null;
  if ((obj as THREE.Mesh).isMesh && !obj.userData.isHelperMesh) {
    return obj as THREE.Mesh;
  }
  const visitOwn = (node: THREE.Object3D): THREE.Mesh | null => {
    for (const child of node.children) {
      if (child.userData?.nodeId) continue;
      const m = child as THREE.Mesh;
      if (m.isMesh && !m.userData.isHelperMesh) {
        return m;
      }
      const nested = visitOwn(child);
      if (nested) return nested;
    }
    return null;
  };
  return visitOwn(obj);
}

function posKey(x: number, y: number, z: number): string {
  return `${Math.round(x * 1000)}_${Math.round(y * 1000)}_${Math.round(z * 1000)}`;
}

/**
 * Groups coincident vertices so dragging one vertex handle moves all shared triangle corners seamlessly.
 */
export function getVertexClusters(geo: THREE.BufferGeometry): VertexCluster[] {
  const pos = geo.attributes.position;
  if (!pos) return [];
  const map = new Map<string, VertexCluster>();
  const clusters: VertexCluster[] = [];

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = posKey(x, y, z);
    let cluster = map.get(key);
    if (!cluster) {
      cluster = {
        id: clusters.length,
        position: new THREE.Vector3(x, y, z),
        indices: [],
      };
      map.set(key, cluster);
      clusters.push(cluster);
    }
    cluster.indices.push(i);
  }
  return clusters;
}

export function getUniqueEdges(
  geo: THREE.BufferGeometry,
  clusters?: VertexCluster[]
): EdgeCluster[] {
  const cls = clusters ?? getVertexClusters(geo);
  const pos = geo.attributes.position;
  if (!pos || cls.length === 0) return [];

  const idxToCluster = new Int32Array(pos.count);
  cls.forEach((c) => {
    c.indices.forEach((vi) => {
      idxToCluster[vi] = c.id;
    });
  });

  const index = geo.index;
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
  const edgeMap = new Map<string, EdgeCluster>();
  const edges: EdgeCluster[] = [];

  const addEdge = (c1: number, c2: number, faceIdx: number) => {
    if (c1 === c2) return;
    const minC = Math.min(c1, c2);
    const maxC = Math.max(c1, c2);
    const key = `${minC}_${maxC}`;
    let edge = edgeMap.get(key);
    if (!edge) {
      edge = {
        id: edges.length,
        clusterA: minC,
        clusterB: maxC,
        posA: cls[minC].position.clone(),
        posB: cls[maxC].position.clone(),
        faceIndices: [],
      };
      edgeMap.set(key, edge);
      edges.push(edge);
    }
    if (!edge.faceIndices.includes(faceIdx)) edge.faceIndices.push(faceIdx);
  };

  for (let t = 0; t < triCount; t++) {
    const ia = index ? index.getX(t * 3) : t * 3;
    const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    const ca = idxToCluster[ia];
    const cb = idxToCluster[ib];
    const cc = idxToCluster[ic];
    addEdge(ca, cb, t);
    addEdge(cb, cc, t);
    addEdge(cc, ca, t);
  }

  return edges;
}

/**
 * Finds adjacent coplanar triangles (quad partners) so clicking a rectangular face selects both triangles.
 */
export function getCoplanarQuadIndices(geo: THREE.BufferGeometry, faceIndex: number): number[] {
  const pos = geo.attributes.position;
  if (!pos) return [faceIndex];
  const index = geo.index;
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
  if (faceIndex < 0 || faceIndex >= triCount) return [];

  const clusters = getVertexClusters(geo);
  const idxToCluster = new Int32Array(pos.count);
  clusters.forEach((c) => {
    c.indices.forEach((vi) => {
      idxToCluster[vi] = c.id;
    });
  });

  const getTriClusters = (t: number): [number, number, number] => {
    const a = index ? index.getX(t * 3) : t * 3;
    const b = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const c = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    return [idxToCluster[a], idxToCluster[b], idxToCluster[c]];
  };

  const getTriNormal = (t: number) => {
    const a = index ? index.getX(t * 3) : t * 3;
    const b = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const c = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    const va = new THREE.Vector3().fromBufferAttribute(pos as THREE.BufferAttribute, a);
    const vb = new THREE.Vector3().fromBufferAttribute(pos as THREE.BufferAttribute, b);
    const vc = new THREE.Vector3().fromBufferAttribute(pos as THREE.BufferAttribute, c);
    return new THREE.Vector3().subVectors(vb, va).cross(new THREE.Vector3().subVectors(vc, va)).normalize();
  };

  const baseTri = getTriClusters(faceIndex);
  const baseNorm = getTriNormal(faceIndex);

  for (let t = 0; t < triCount; t++) {
    if (t === faceIndex) continue;
    const cand = getTriClusters(t);
    let shared = 0;
    for (const c of cand) {
      if (baseTri.includes(c)) shared++;
    }
    if (shared === 2) {
      const candNorm = getTriNormal(t);
      if (candNorm.dot(baseNorm) > 0.992) {
        return [faceIndex, t];
      }
    }
  }

  return [faceIndex];
}

export function getClusterIdsForFaces(
  geo: THREE.BufferGeometry,
  clusters: VertexCluster[],
  faceIndices: number[]
): number[] {
  const pos = geo.attributes.position;
  if (!pos || faceIndices.length === 0) return [];
  const idxToCluster = new Int32Array(pos.count);
  clusters.forEach((c) => {
    c.indices.forEach((vi) => {
      idxToCluster[vi] = c.id;
    });
  });

  const index = geo.index;
  const set = new Set<number>();
  for (const t of faceIndices) {
    for (let k = 0; k < 3; k++) {
      const vi = index ? index.getX(t * 3 + k) : t * 3 + k;
      if (vi < pos.count) set.add(idxToCluster[vi]);
    }
  }
  return Array.from(set);
}

/**
 * Applies a transform matrix relative to a local pivot over a group of selected clusters,
 * with optional proportional falloff, grid snapping, and X-axis symmetry mirroring.
 */
export function transformClusterGroup(
  geo: THREE.BufferGeometry,
  clusters: VertexCluster[],
  basePositions: THREE.Vector3[],
  selectedIds: number[],
  pivotLocal: THREE.Vector3,
  deltaMatrixLocal: THREE.Matrix4,
  proportionalRadius = 0,
  mirrorX = false,
  snapStep = 0
): void {
  const pos = geo.attributes.position;
  if (!pos || selectedIds.length === 0 || basePositions.length !== clusters.length) return;

  const selSet = new Set(selectedIds);
  const selPoints = selectedIds.map((id) => basePositions[id]).filter(Boolean);
  if (selPoints.length === 0) return;

  // Build X-mirror map (tight tolerance, excluding centerline vertices near x=0)
  const mirrorMap = new Map<number, number>();
  if (mirrorX) {
    selectedIds.forEach((id) => {
      const bp = basePositions[id];
      if (!bp || Math.abs(bp.x) < 0.005) return;
      let bestId = -1;
      let bestDist = 0.02;
      for (let j = 0; j < basePositions.length; j++) {
        if (selSet.has(j)) continue;
        const d = Math.hypot(basePositions[j].x + bp.x, basePositions[j].y - bp.y, basePositions[j].z - bp.z);
        if (d < bestDist) {
          bestDist = d;
          bestId = j;
        }
      }
      if (bestId >= 0) mirrorMap.set(id, bestId);
    });
  }

  // Detect whether deltaMatrixLocal is a pure translation (so snapStep snaps translation delta without distorting rotation/scale)
  const e = deltaMatrixLocal.elements;
  const isPureTranslation =
    Math.abs(e[0] - 1) < 1e-4 &&
    Math.abs(e[5] - 1) < 1e-4 &&
    Math.abs(e[10] - 1) < 1e-4 &&
    Math.abs(e[1]) < 1e-4 &&
    Math.abs(e[2]) < 1e-4 &&
    Math.abs(e[4]) < 1e-4 &&
    Math.abs(e[6]) < 1e-4 &&
    Math.abs(e[8]) < 1e-4 &&
    Math.abs(e[9]) < 1e-4;

  // deltaMatrixLocal from ViewportCanvas (inv(meshWorld) * proxyWorld * inv(proxyStartWorld) * meshWorld)
  // already encodes pivoting around dragStartPivotLocal. Avoid subtracting pivotLocal a second time.
  const effectiveMatrix = deltaMatrixLocal;
  const snappedTranslateDelta = new THREE.Vector3();
  if (isPureTranslation && snapStep > 0) {
    snappedTranslateDelta.set(
      Math.round(e[12] / snapStep) * snapStep,
      Math.round(e[13] / snapStep) * snapStep,
      Math.round(e[14] / snapStep) * snapStep
    );
  }
  void pivotLocal;

  const transformed = new THREE.Vector3();
  const rel = new THREE.Vector3();

  for (let i = 0; i < clusters.length; i++) {
    const bp = basePositions[i];
    if (!bp) continue;
    let weight = selSet.has(i) ? 1 : 0;

    if (weight === 0 && proportionalRadius > 0.001) {
      let minDist = Infinity;
      for (const sp of selPoints) {
        const d = bp.distanceTo(sp);
        if (d < minDist) minDist = d;
      }
      if (minDist <= proportionalRadius) {
        const t = 1 - minDist / proportionalRadius;
        weight = t * t * (3 - 2 * t);
      }
    }

    if (weight > 0) {
      if (isPureTranslation && snapStep > 0) {
        rel.copy(bp).add(snappedTranslateDelta);
      } else {
        rel.copy(bp).applyMatrix4(effectiveMatrix);
      }
      transformed.copy(bp).lerp(rel, weight);
      clusters[i].position.copy(transformed);
      for (const vi of clusters[i].indices) {
        pos.setXYZ(vi, transformed.x, transformed.y, transformed.z);
      }
    }
  }

  if (mirrorX && mirrorMap.size > 0) {
    mirrorMap.forEach((mirroredId, srcId) => {
      const srcPos = clusters[srcId].position;
      const mc = clusters[mirroredId];
      mc.position.set(-srcPos.x, srcPos.y, srcPos.z);
      for (const vi of mc.indices) {
        pos.setXYZ(vi, mc.position.x, mc.position.y, mc.position.z);
      }
    });
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

export function moveVertexCluster(
  geo: THREE.BufferGeometry,
  clusters: VertexCluster[],
  clusterId: number,
  newLocalPos: THREE.Vector3,
  proportionalRadius = 0
) {
  const target = clusters[clusterId];
  if (!target) return;
  const delta = newLocalPos.clone().sub(target.position);
  const mat = new THREE.Matrix4().makeTranslation(delta.x, delta.y, delta.z);
  const base = clusters.map((c) => c.position.clone());
  transformClusterGroup(geo, clusters, base, [clusterId], target.position.clone(), mat, proportionalRadius);
}

export function subdivideGeometry(sourceGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const triCount = Math.floor(posAttr.count / 3);

  const newPositions = new Float32Array(triCount * 4 * 3 * 3);
  const newUvs = uvAttr ? new Float32Array(triCount * 4 * 3 * 2) : null;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const vAB = new THREE.Vector3();
  const vBC = new THREE.Vector3();
  const vCA = new THREE.Vector3();

  const uA = new THREE.Vector2();
  const uB = new THREE.Vector2();
  const uC = new THREE.Vector2();
  const uAB = new THREE.Vector2();
  const uBC = new THREE.Vector2();
  const uCA = new THREE.Vector2();

  let pOffset = 0;
  let uOffset = 0;

  const pushTri = (
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    t1?: THREE.Vector2,
    t2?: THREE.Vector2,
    t3?: THREE.Vector2
  ) => {
    newPositions[pOffset++] = p1.x;
    newPositions[pOffset++] = p1.y;
    newPositions[pOffset++] = p1.z;
    newPositions[pOffset++] = p2.x;
    newPositions[pOffset++] = p2.y;
    newPositions[pOffset++] = p2.z;
    newPositions[pOffset++] = p3.x;
    newPositions[pOffset++] = p3.y;
    newPositions[pOffset++] = p3.z;
    if (newUvs && t1 && t2 && t3) {
      newUvs[uOffset++] = t1.x;
      newUvs[uOffset++] = t1.y;
      newUvs[uOffset++] = t2.x;
      newUvs[uOffset++] = t2.y;
      newUvs[uOffset++] = t3.x;
      newUvs[uOffset++] = t3.y;
    }
  };

  for (let t = 0; t < triCount; t++) {
    const i = t * 3;
    vA.fromBufferAttribute(posAttr, i);
    vB.fromBufferAttribute(posAttr, i + 1);
    vC.fromBufferAttribute(posAttr, i + 2);
    vAB.addVectors(vA, vB).multiplyScalar(0.5);
    vBC.addVectors(vB, vC).multiplyScalar(0.5);
    vCA.addVectors(vC, vA).multiplyScalar(0.5);

    if (uvAttr) {
      uA.fromBufferAttribute(uvAttr, i);
      uB.fromBufferAttribute(uvAttr, i + 1);
      uC.fromBufferAttribute(uvAttr, i + 2);
      uAB.addVectors(uA, uB).multiplyScalar(0.5);
      uBC.addVectors(uB, uC).multiplyScalar(0.5);
      uCA.addVectors(uC, uA).multiplyScalar(0.5);
    }

    pushTri(vA, vAB, vCA, uA, uAB, uCA);
    pushTri(vAB, vB, vBC, uAB, uB, uBC);
    pushTri(vCA, vBC, vC, uCA, uBC, uC);
    pushTri(vAB, vBC, vCA, uAB, uBC, uCA);
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(newPositions, 3));
  if (newUvs) out.setAttribute('uv', new THREE.BufferAttribute(newUvs, 2));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Smooth Organic Subdivide (Loop/Catmull-style): subdivides x4 and relaxes vertices
 * into smooth organic curvature without sharp faceted corners.
 */
export function subdivideSmoothGeometry(
  sourceGeo: THREE.BufferGeometry,
  smoothFactor = 0.52
): THREE.BufferGeometry {
  const out = subdivideGeometry(sourceGeo);
  smoothGeometry(out, Math.max(0.1, Math.min(0.85, smoothFactor)));
  smoothGeometry(out, Math.max(0.08, Math.min(0.65, smoothFactor * 0.55)));
  return out;
}

/**
 * Loop Cut / Bisect Plane: slices every triangle intersecting axis = planeCoord
 * cleanly into watertight sub-triangles while preserving winding and UVs.
 */
export function loopCutGeometry(
  sourceGeo: THREE.BufferGeometry,
  axis: 'x' | 'y' | 'z',
  planeCoord?: number
): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const triCount = Math.floor(posAttr.count / 3);
  if (triCount === 0) return geo;

  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const cutCoord =
    typeof planeCoord === 'number' && Number.isFinite(planeCoord)
      ? planeCoord
      : bb
      ? (bb.min[axis] + bb.max[axis]) * 0.5
      : 0;

  const outPositions: number[] = [];
  const outUvs: number[] = [];

  const pushTri = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ua?: THREE.Vector2,
    ub?: THREE.Vector2,
    uc?: THREE.Vector2
  ) => {
    outPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    if (uvAttr && ua && ub && uc) {
      outUvs.push(ua.x, ua.y, ub.x, ub.y, uc.x, uc.y);
    }
  };

  const eps = 1e-5;
  for (let t = 0; t < triCount; t++) {
    const i = t * 3;
    const pts = [
      new THREE.Vector3().fromBufferAttribute(posAttr, i),
      new THREE.Vector3().fromBufferAttribute(posAttr, i + 1),
      new THREE.Vector3().fromBufferAttribute(posAttr, i + 2),
    ];
    const uvs = uvAttr
      ? [
          new THREE.Vector2().fromBufferAttribute(uvAttr, i),
          new THREE.Vector2().fromBufferAttribute(uvAttr, i + 1),
          new THREE.Vector2().fromBufferAttribute(uvAttr, i + 2),
        ]
      : [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()];

    const d = pts.map((p) => {
      const dist = p[axis] - cutCoord;
      return Math.abs(dist) < eps ? 0 : dist;
    });

    const posCount = d.filter((v) => v > 0).length;
    const negCount = d.filter((v) => v < 0).length;
    if (posCount === 0 || negCount === 0) {
      pushTri(pts[0], pts[1], pts[2], uvs[0], uvs[1], uvs[2]);
      continue;
    }

    // Find the lone vertex on one side (either 1 positive + 2 negative, or 1 negative + 2 positive)
    const loneIdx =
      posCount === 1
        ? d.findIndex((v) => v > 0)
        : d.findIndex((v) => v < 0);
    const i1 = (loneIdx + 1) % 3;
    const i2 = (loneIdx + 2) % 3;

    const v0 = pts[loneIdx];
    const v1 = pts[i1];
    const v2 = pts[i2];
    const u0 = uvs[loneIdx];
    const u1 = uvs[i1];
    const u2 = uvs[i2];

    const t01 = d[loneIdx] / (d[loneIdx] - d[i1]);
    const t02 = d[loneIdx] / (d[loneIdx] - d[i2]);

    const p01 = new THREE.Vector3().lerpVectors(v0, v1, t01);
    const p02 = new THREE.Vector3().lerpVectors(v0, v2, t02);
    const uv01 = new THREE.Vector2().lerpVectors(u0, u1, t01);
    const uv02 = new THREE.Vector2().lerpVectors(u0, u2, t02);

    pushTri(v0, p01, p02, u0, uv01, uv02);
    pushTri(p01, v1, v2, uv01, u1, u2);
    pushTri(p01, v2, p02, uv01, u2, uv02);
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(outPositions), 3));
  if (uvAttr && outUvs.length > 0) {
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(outUvs), 2));
  }
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Crack-free local adaptive subdivision (Dyntopo-style red-green triangulation)
 * inside a sculpting brush radius so detail is added only where needed.
 */
export function subdivideLocalBrushArea(
  sourceGeo: THREE.BufferGeometry,
  localCenter: THREE.Vector3,
  radius: number,
  maxTriangles = 36000,
  mirrorCenter?: THREE.Vector3
): THREE.BufferGeometry | null {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo;
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const triCount = Math.floor(posAttr.count / 3);
  if (triCount === 0 || triCount >= maxTriangles) return null;

  const minEdgeLen = Math.max(0.028, radius * 0.28);
  const minEdgeLenSq = minEdgeLen * minEdgeLen;
  const radSq = radius * radius;

  const quantKey = (v: THREE.Vector3) =>
    `${Math.round(v.x * 1e4)}_${Math.round(v.y * 1e4)}_${Math.round(v.z * 1e4)}`;
  const edgeKey = (k1: string, k2: string) => (k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`);

  const triVerts: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3]> = new Array(triCount);
  const triUvs: Array<[THREE.Vector2, THREE.Vector2, THREE.Vector2]> = new Array(triCount);
  const triKeys: Array<[string, string, string]> = new Array(triCount);
  const splitEdges = new Set<string>();

  const centroid = new THREE.Vector3();
  for (let t = 0; t < triCount; t++) {
    const i = t * 3;
    const a = new THREE.Vector3().fromBufferAttribute(posAttr, i);
    const b = new THREE.Vector3().fromBufferAttribute(posAttr, i + 1);
    const c = new THREE.Vector3().fromBufferAttribute(posAttr, i + 2);
    triVerts[t] = [a, b, c];
    triKeys[t] = [quantKey(a), quantKey(b), quantKey(c)];
    triUvs[t] = uvAttr
      ? [
          new THREE.Vector2().fromBufferAttribute(uvAttr, i),
          new THREE.Vector2().fromBufferAttribute(uvAttr, i + 1),
          new THREE.Vector2().fromBufferAttribute(uvAttr, i + 2),
        ]
      : [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()];

    centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    const nearPrimary =
      centroid.distanceToSquared(localCenter) <= radSq ||
      a.distanceToSquared(localCenter) <= radSq ||
      b.distanceToSquared(localCenter) <= radSq ||
      c.distanceToSquared(localCenter) <= radSq;
    const nearMirror =
      mirrorCenter !== undefined &&
      (centroid.distanceToSquared(mirrorCenter) <= radSq ||
        a.distanceToSquared(mirrorCenter) <= radSq ||
        b.distanceToSquared(mirrorCenter) <= radSq ||
        c.distanceToSquared(mirrorCenter) <= radSq);

    if (nearPrimary || nearMirror) {
      const ab = a.distanceToSquared(b);
      const bc = b.distanceToSquared(c);
      const ca = c.distanceToSquared(a);
      if (Math.max(ab, bc, ca) > minEdgeLenSq) {
        const [ka, kb, kc] = triKeys[t];
        if (ab > minEdgeLenSq) splitEdges.add(edgeKey(ka, kb));
        if (bc > minEdgeLenSq) splitEdges.add(edgeKey(kb, kc));
        if (ca > minEdgeLenSq) splitEdges.add(edgeKey(kc, ka));
      }
    }
  }

  if (splitEdges.size === 0) return null;

  const outPositions: number[] = [];
  const outUvs: number[] = [];
  const pushTri = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ua: THREE.Vector2,
    ub: THREE.Vector2,
    uc: THREE.Vector2
  ) => {
    outPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    if (uvAttr) outUvs.push(ua.x, ua.y, ub.x, ub.y, uc.x, uc.y);
  };

  for (let t = 0; t < triCount; t++) {
    const [a, b, c] = triVerts[t];
    const [ua, ub, uc] = triUvs[t];
    const [ka, kb, kc] = triKeys[t];

    const sAB = splitEdges.has(edgeKey(ka, kb));
    const sBC = splitEdges.has(edgeKey(kb, kc));
    const sCA = splitEdges.has(edgeKey(kc, ka));
    const count = (sAB ? 1 : 0) + (sBC ? 1 : 0) + (sCA ? 1 : 0);

    if (count === 0) {
      pushTri(a, b, c, ua, ub, uc);
    } else if (count === 3) {
      const mAB = a.clone().add(b).multiplyScalar(0.5);
      const mBC = b.clone().add(c).multiplyScalar(0.5);
      const mCA = c.clone().add(a).multiplyScalar(0.5);
      const uAB = ua.clone().add(ub).multiplyScalar(0.5);
      const uBC = ub.clone().add(uc).multiplyScalar(0.5);
      const uCA = uc.clone().add(ua).multiplyScalar(0.5);
      pushTri(a, mAB, mCA, ua, uAB, uCA);
      pushTri(mAB, b, mBC, uAB, ub, uBC);
      pushTri(mCA, mBC, c, uCA, uBC, uc);
      pushTri(mAB, mBC, mCA, uAB, uBC, uCA);
    } else if (count === 2) {
      // Rotate so the UNSPLIT edge is (v1, v2) and v0 has both incident edges split
      const pts = [a, b, c];
      const uvs = [ua, ub, uc];
      const splits = [sBC, sCA, sAB]; // opposite edge to vertex 0, 1, 2
      const oppIdx = splits.findIndex((s) => !s);
      const v0 = pts[oppIdx];
      const v1 = pts[(oppIdx + 1) % 3];
      const v2 = pts[(oppIdx + 2) % 3];
      const u0 = uvs[oppIdx];
      const u1 = uvs[(oppIdx + 1) % 3];
      const u2 = uvs[(oppIdx + 2) % 3];
      const m01 = v0.clone().add(v1).multiplyScalar(0.5);
      const m02 = v0.clone().add(v2).multiplyScalar(0.5);
      const um01 = u0.clone().add(u1).multiplyScalar(0.5);
      const um02 = u0.clone().add(u2).multiplyScalar(0.5);
      pushTri(v0, m01, m02, u0, um01, um02);
      pushTri(m01, v1, v2, um01, u1, u2);
      pushTri(m01, v2, m02, um01, u2, um02);
    } else {
      // count === 1: rotate so the single split edge is (v1, v2) opposite v0
      const pts = [a, b, c];
      const uvs = [ua, ub, uc];
      const splits = [sBC, sCA, sAB];
      const oppIdx = splits.findIndex((s) => s);
      const v0 = pts[oppIdx];
      const v1 = pts[(oppIdx + 1) % 3];
      const v2 = pts[(oppIdx + 2) % 3];
      const u0 = uvs[oppIdx];
      const u1 = uvs[(oppIdx + 1) % 3];
      const u2 = uvs[(oppIdx + 2) % 3];
      const m12 = v1.clone().add(v2).multiplyScalar(0.5);
      const um12 = u1.clone().add(u2).multiplyScalar(0.5);
      pushTri(v0, v1, m12, u0, u1, um12);
      pushTri(v0, m12, v2, u0, um12, u2);
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(outPositions), 3));
  if (uvAttr && outUvs.length > 0) {
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(outUvs), 2));
  }
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

export function smoothGeometry(geo: THREE.BufferGeometry, factor = 0.4): void {
  const clusters = getVertexClusters(geo);
  if (clusters.length === 0) return;

  const pos = geo.attributes.position;
  const index = geo.index;

  const idxToCluster = new Int32Array(pos.count);
  clusters.forEach((c) => {
    c.indices.forEach((vi) => {
      idxToCluster[vi] = c.id;
    });
  });

  const neighbors: Set<number>[] = clusters.map(() => new Set<number>());
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);

  for (let t = 0; t < triCount; t++) {
    const a = index ? index.getX(t * 3) : t * 3;
    const b = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const c = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    const ca = idxToCluster[a];
    const cb = idxToCluster[b];
    const cc = idxToCluster[c];
    if (ca !== cb) {
      neighbors[ca].add(cb);
      neighbors[cb].add(ca);
    }
    if (cb !== cc) {
      neighbors[cb].add(cc);
      neighbors[cc].add(cb);
    }
    if (cc !== ca) {
      neighbors[cc].add(ca);
      neighbors[ca].add(cc);
    }
  }

  const nextPositions = clusters.map((c) => c.position.clone());
  const avg = new THREE.Vector3();

  for (let i = 0; i < clusters.length; i++) {
    const nb = neighbors[i];
    if (nb.size === 0) continue;
    avg.set(0, 0, 0);
    nb.forEach((nId) => avg.add(clusters[nId].position));
    avg.divideScalar(nb.size);
    nextPositions[i].lerp(avg, factor);
  }

  clusters.forEach((c, i) => {
    const np = nextPositions[i];
    c.indices.forEach((vi) => pos.setXYZ(vi, np.x, np.y, np.z));
  });

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

export function displaceNoiseGeometry(
  geo: THREE.BufferGeometry,
  amplitude = 0.08,
  frequency = 3.2
): void {
  geo.computeVertexNormals();
  const clusters = getVertexClusters(geo);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const n = new THREE.Vector3();

  clusters.forEach((c) => {
    n.set(0, 0, 0);
    c.indices.forEach((vi) => {
      n.x += norm.getX(vi);
      n.y += norm.getY(vi);
      n.z += norm.getZ(vi);
    });
    n.normalize();

    const p = c.position;
    const wave =
      Math.sin(p.x * frequency + 0.5) *
      Math.cos(p.y * frequency * 1.1) *
      Math.sin(p.z * frequency + 1.2);
    const offset = wave * amplitude;
    const nx = p.x + n.x * offset;
    const ny = p.y + n.y * offset;
    const nz = p.z + n.z * offset;
    c.indices.forEach((vi) => pos.setXYZ(vi, nx, ny, nz));
  });

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

export function twistGeometry(geo: THREE.BufferGeometry, twistRadians = Math.PI * 0.5): void {
  geo.computeBoundingBox();
  const minY = geo.boundingBox?.min.y ?? 0;
  const maxY = geo.boundingBox?.max.y ?? 1;
  const height = Math.max(0.001, maxY - minY);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const factor = (y - minY) / height;
    const angle = factor * twistRadians;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    pos.setXYZ(i, x * cos - z * sin, y, x * sin + z * cos);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
}

export function taperGeometry(geo: THREE.BufferGeometry, taperAmount = 0.45): void {
  geo.computeBoundingBox();
  const minY = geo.boundingBox?.min.y ?? 0;
  const maxY = geo.boundingBox?.max.y ?? 1;
  const height = Math.max(0.001, maxY - minY);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (y - minY) / height;
    const scale = Math.max(0.15, 1 - t * taperAmount);
    pos.setXYZ(i, x * scale, y, z * scale);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
}

export function bendGeometry(geo: THREE.BufferGeometry, bendAngle = Math.PI * 0.45): void {
  geo.computeBoundingBox();
  const minY = geo.boundingBox?.min.y ?? 0;
  const maxY = geo.boundingBox?.max.y ?? 1;
  const height = Math.max(0.05, maxY - minY);
  const radius = height / Math.max(0.1, bendAngle);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (y - minY) / height;
    const theta = t * bendAngle;
    const r = radius - x;
    const nx = radius - r * Math.cos(theta);
    const ny = minY + r * Math.sin(theta);
    pos.setXYZ(i, nx, ny, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
}

function partitionSelectedFaceIslands(
  validFaces: number[],
  posAttr: THREE.BufferAttribute,
  idxToCluster: Int32Array
): number[][] {
  const clusterToFaces = new Map<number, number[]>();
  const triClusters = new Map<number, [number, number, number]>();

  for (const t of validFaces) {
    const bi = t * 3;
    const cA = idxToCluster[bi];
    const cB = idxToCluster[bi + 1];
    const cC = idxToCluster[bi + 2];
    triClusters.set(t, [cA, cB, cC]);
    for (const c of [cA, cB, cC]) {
      const list = clusterToFaces.get(c);
      if (list) list.push(t);
      else clusterToFaces.set(c, [t]);
    }
  }
  void posAttr;

  const visited = new Set<number>();
  const islands: number[][] = [];
  for (const startFace of validFaces) {
    if (visited.has(startFace)) continue;
    const queue = [startFace];
    visited.add(startFace);
    const island: number[] = [];
    while (queue.length > 0) {
      const cur = queue.pop()!;
      island.push(cur);
      const cs = triClusters.get(cur);
      if (!cs) continue;
      for (const c of cs) {
        const neighbors = clusterToFaces.get(c) ?? [];
        for (const nb of neighbors) {
          if (!visited.has(nb)) {
            visited.add(nb);
            queue.push(nb);
          }
        }
      }
    }
    islands.push(island);
  }
  return islands;
}

export interface ExtrudeFacesResult {
  geometry: THREE.BufferGeometry;
  capFaceIndices: number[];
}

/**
 * Blender-style multi-face Extrude with connected-island separation so opposite or disconnected
 * regions each extrude cleanly along their own outward normal without shifting other faces.
 */
export function extrudeFacesWithInfo(
  sourceGeo: THREE.BufferGeometry,
  faceIndices: number[],
  distance = 0.3
): ExtrudeFacesResult {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const triCount = Math.floor(posAttr.count / 3);
  const validFaces = Array.from(new Set(faceIndices.filter((f) => f >= 0 && f < triCount)));
  if (validFaces.length === 0) return { geometry: geo, capFaceIndices: [] };

  const clusters = getVertexClusters(geo);
  const idxToCluster = new Int32Array(posAttr.count);
  clusters.forEach((c) => c.indices.forEach((vi) => (idxToCluster[vi] = c.id)));

  const islands = partitionSelectedFaceIslands(validFaces, posAttr, idxToCluster);

  const faceOffsetMap = new Map<number, [THREE.Vector3, THREE.Vector3, THREE.Vector3]>();
  const wallBoundaryEdges: Array<{
    a: THREE.Vector3;
    b: THREE.Vector3;
    offA: THREE.Vector3;
    offB: THREE.Vector3;
    uvA: THREE.Vector2;
    uvB: THREE.Vector2;
  }> = [];

  const getUv = (vi: number) =>
    uvAttr ? new THREE.Vector2(uvAttr.getX(vi), uvAttr.getY(vi)) : new THREE.Vector2(0, 0);

  for (const island of islands) {
    const areaNormSum = new THREE.Vector3();
    const clusterNormSum = new Map<number, THREE.Vector3>();
    const faceNormals = new Map<number, THREE.Vector3>();
    const islandDirectedEdges: Array<{
      a: THREE.Vector3;
      b: THREE.Vector3;
      cA: number;
      cB: number;
      uvA: THREE.Vector2;
      uvB: THREE.Vector2;
    }> = [];
    const islandEdgeDirSet = new Set<string>();

    for (const t of island) {
      const bi = t * 3;
      const a = new THREE.Vector3().fromBufferAttribute(posAttr, bi);
      const b = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 1);
      const c = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 2);
      const cA = idxToCluster[bi];
      const cB = idxToCluster[bi + 1];
      const cC = idxToCluster[bi + 2];
      const uvA = getUv(bi);
      const uvB = getUv(bi + 1);
      const uvC = getUv(bi + 2);

      const rawN = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      const unitN = rawN.lengthSq() > 1e-12 ? rawN.clone().normalize() : new THREE.Vector3(0, 1, 0);
      areaNormSum.add(rawN);
      faceNormals.set(t, unitN);

      for (const cid of [cA, cB, cC]) {
        const acc = clusterNormSum.get(cid);
        if (acc) acc.add(rawN);
        else clusterNormSum.set(cid, rawN.clone());
      }

      islandDirectedEdges.push({ a, b, cA, cB, uvA, uvB });
      islandDirectedEdges.push({ a: b, b: c, cA: cB, cB: cC, uvA: uvB, uvB: uvC });
      islandDirectedEdges.push({ a: c, b: a, cA: cC, cB: cA, uvA: uvC, uvB: uvA });
      islandEdgeDirSet.add(`${cA}_${cB}`);
      islandEdgeDirSet.add(`${cB}_${cC}`);
      islandEdgeDirSet.add(`${cC}_${cA}`);
    }

    const avgNorm = areaNormSum.clone();
    const hasIslandNormal = avgNorm.lengthSq() >= 1e-8;
    if (hasIslandNormal) avgNorm.normalize();

    let isPlanarIsland = hasIslandNormal;
    if (hasIslandNormal) {
      for (const n of faceNormals.values()) {
        if (n.dot(avgNorm) < 0.92) {
          isPlanarIsland = false;
          break;
        }
      }
    }

    const clusterOffsetMap = new Map<number, THREE.Vector3>();
    clusterNormSum.forEach((nSum, cid) => {
      if (isPlanarIsland) {
        clusterOffsetMap.set(cid, avgNorm.clone().multiplyScalar(distance));
      } else {
        const cn = nSum.lengthSq() >= 1e-8 ? nSum.clone().normalize() : avgNorm.clone();
        if (cn.lengthSq() < 1e-8) cn.set(0, 1, 0);
        clusterOffsetMap.set(cid, cn.multiplyScalar(distance));
      }
    });

    for (const t of island) {
      const bi = t * 3;
      const offA = clusterOffsetMap.get(idxToCluster[bi]) ?? new THREE.Vector3();
      const offB = clusterOffsetMap.get(idxToCluster[bi + 1]) ?? new THREE.Vector3();
      const offC = clusterOffsetMap.get(idxToCluster[bi + 2]) ?? new THREE.Vector3();
      faceOffsetMap.set(t, [offA, offB, offC]);
    }

    for (const e of islandDirectedEdges) {
      if (!islandEdgeDirSet.has(`${e.cB}_${e.cA}`)) {
        wallBoundaryEdges.push({
          a: e.a,
          b: e.b,
          offA: clusterOffsetMap.get(e.cA) ?? new THREE.Vector3(),
          offB: clusterOffsetMap.get(e.cB) ?? new THREE.Vector3(),
          uvA: e.uvA,
          uvB: e.uvB,
        });
      }
    }
  }

  const outVerts: number[] = [];
  const outUvs: number[] = [];
  const capFaceIndices: number[] = [];
  let emittedTriIndex = 0;

  const pushTri = (
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    uv1: THREE.Vector2,
    uv2: THREE.Vector2,
    uv3: THREE.Vector2
  ) => {
    outVerts.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    outUvs.push(uv1.x, uv1.y, uv2.x, uv2.y, uv3.x, uv3.y);
    return emittedTriIndex++;
  };

  for (let t = 0; t < triCount; t++) {
    const bi = t * 3;
    const a = new THREE.Vector3().fromBufferAttribute(posAttr, bi);
    const b = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 1);
    const c = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 2);
    const uvA = getUv(bi);
    const uvB = getUv(bi + 1);
    const uvC = getUv(bi + 2);
    const offs = faceOffsetMap.get(t);
    if (offs) {
      const capTri = pushTri(
        a.clone().add(offs[0]),
        b.clone().add(offs[1]),
        c.clone().add(offs[2]),
        uvA,
        uvB,
        uvC
      );
      capFaceIndices.push(capTri);
    } else {
      pushTri(a, b, c, uvA, uvB, uvC);
    }
  }

  for (const e of wallBoundaryEdges) {
    const a2 = e.a.clone().add(e.offA);
    const b2 = e.b.clone().add(e.offB);
    const edgeLen = e.a.distanceTo(e.b);
    const avgHeight = (e.offA.length() + e.offB.length()) * 0.5;
    const uSpan = Math.min(1, Math.max(0.06, edgeLen / 1.2));
    const vSpan = Math.min(1, Math.max(0.06, avgHeight / 1.2));
    const wUvA1 = new THREE.Vector2(0, 0);
    const wUvB1 = new THREE.Vector2(uSpan, 0);
    const wUvB2 = new THREE.Vector2(uSpan, vSpan);
    const wUvA2 = new THREE.Vector2(0, vSpan);
    pushTri(e.a, e.b, b2, wUvA1, wUvB1, wUvB2);
    pushTri(e.a, b2, a2, wUvA1, wUvB2, wUvA2);
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(outVerts), 3));
  out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(outUvs), 2));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return { geometry: out, capFaceIndices };
}

export function extrudeFaces(
  sourceGeo: THREE.BufferGeometry,
  faceIndices: number[],
  distance = 0.3
): THREE.BufferGeometry {
  return extrudeFacesWithInfo(sourceGeo, faceIndices, distance).geometry;
}

/**
 * Blender-style Inset Faces: shrinks each connected face island toward its own centroid & builds border quads.
 */
export function insetFaces(
  sourceGeo: THREE.BufferGeometry,
  faceIndices: number[],
  insetRatio = 0.28
): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const triCount = Math.floor(posAttr.count / 3);
  const validFaces = Array.from(new Set(faceIndices.filter((f) => f >= 0 && f < triCount)));
  if (validFaces.length === 0) return geo;

  const clusters = getVertexClusters(geo);
  const idxToCluster = new Int32Array(posAttr.count);
  clusters.forEach((c) => c.indices.forEach((vi) => (idxToCluster[vi] = c.id)));

  const ratio = Math.min(0.88, Math.max(0.05, insetRatio));
  const islands = partitionSelectedFaceIslands(validFaces, posAttr, idxToCluster);

  const faceCentroidMap = new Map<number, THREE.Vector3>();
  const wallEdges: Array<{
    a: THREE.Vector3;
    b: THREE.Vector3;
    aIn: THREE.Vector3;
    bIn: THREE.Vector3;
    uvA: THREE.Vector2;
    uvB: THREE.Vector2;
    uvAIn: THREE.Vector2;
    uvBIn: THREE.Vector2;
  }> = [];

  const getUv = (vi: number) =>
    uvAttr ? new THREE.Vector2(uvAttr.getX(vi), uvAttr.getY(vi)) : new THREE.Vector2(0, 0);

  for (const island of islands) {
    const centroid = new THREE.Vector3();
    const uvCentroid = new THREE.Vector2();
    const selClusterIds = new Set<number>();
    const directedEdges: Array<{
      a: THREE.Vector3;
      b: THREE.Vector3;
      cA: number;
      cB: number;
      uvA: THREE.Vector2;
      uvB: THREE.Vector2;
    }> = [];
    const edgeDirSet = new Set<string>();

    let uvCount = 0;
    for (const t of island) {
      const bi = t * 3;
      const a = new THREE.Vector3().fromBufferAttribute(posAttr, bi);
      const b = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 1);
      const c = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 2);
      const cA = idxToCluster[bi];
      const cB = idxToCluster[bi + 1];
      const cC = idxToCluster[bi + 2];
      const uvA = getUv(bi);
      const uvB = getUv(bi + 1);
      const uvC = getUv(bi + 2);
      uvCentroid.add(uvA).add(uvB).add(uvC);
      uvCount += 3;

      selClusterIds.add(cA);
      selClusterIds.add(cB);
      selClusterIds.add(cC);

      directedEdges.push({ a, b, cA, cB, uvA, uvB });
      directedEdges.push({ a: b, b: c, cA: cB, cB: cC, uvA: uvB, uvB: uvC });
      directedEdges.push({ a: c, b: a, cA: cC, cB: cA, uvA: uvC, uvB: uvA });
      edgeDirSet.add(`${cA}_${cB}`);
      edgeDirSet.add(`${cB}_${cC}`);
      edgeDirSet.add(`${cC}_${cA}`);
    }

    selClusterIds.forEach((cid) => centroid.add(clusters[cid].position));
    centroid.divideScalar(Math.max(1, selClusterIds.size));
    if (uvCount > 0) uvCentroid.divideScalar(uvCount);

    for (const t of island) {
      faceCentroidMap.set(t, centroid);
    }

    for (const e of directedEdges) {
      if (!edgeDirSet.has(`${e.cB}_${e.cA}`)) {
        wallEdges.push({
          a: e.a,
          b: e.b,
          aIn: e.a.clone().lerp(centroid, ratio),
          bIn: e.b.clone().lerp(centroid, ratio),
          uvA: e.uvA,
          uvB: e.uvB,
          uvAIn: e.uvA.clone().lerp(uvCentroid, ratio),
          uvBIn: e.uvB.clone().lerp(uvCentroid, ratio),
        });
      }
    }
  }

  const outVerts: number[] = [];
  const outUvs: number[] = [];
  const pushTri = (
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    uv1: THREE.Vector2,
    uv2: THREE.Vector2,
    uv3: THREE.Vector2
  ) => {
    outVerts.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    outUvs.push(uv1.x, uv1.y, uv2.x, uv2.y, uv3.x, uv3.y);
  };

  for (let t = 0; t < triCount; t++) {
    const bi = t * 3;
    const a = new THREE.Vector3().fromBufferAttribute(posAttr, bi);
    const b = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 1);
    const c = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 2);
    const uvA = getUv(bi);
    const uvB = getUv(bi + 1);
    const uvC = getUv(bi + 2);
    const centroid = faceCentroidMap.get(t);
    if (centroid) {
      pushTri(
        a.clone().lerp(centroid, ratio),
        b.clone().lerp(centroid, ratio),
        c.clone().lerp(centroid, ratio),
        uvA,
        uvB,
        uvC
      );
    } else {
      pushTri(a, b, c, uvA, uvB, uvC);
    }
  }

  for (const e of wallEdges) {
    pushTri(e.a, e.b, e.bIn, e.uvA, e.uvB, e.uvBIn);
    pushTri(e.a, e.bIn, e.aIn, e.uvA, e.uvBIn, e.uvAIn);
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(outVerts), 3));
  out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(outUvs), 2));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Poke Faces: inserts a center spike vertex inside selected face(s).
 */
export function pokeFaces(
  sourceGeo: THREE.BufferGeometry,
  faceIndices: number[],
  offsetAlongNormal = 0.18
): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const triCount = Math.floor(posAttr.count / 3);
  const faceSet = new Set(faceIndices.filter((f) => f >= 0 && f < triCount));
  if (faceSet.size === 0) return geo;

  const getUv = (vi: number) =>
    uvAttr ? new THREE.Vector2(uvAttr.getX(vi), uvAttr.getY(vi)) : new THREE.Vector2(0, 0);

  const outVerts: number[] = [];
  const outUvs: number[] = [];
  const pushTri = (
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    uv1: THREE.Vector2,
    uv2: THREE.Vector2,
    uv3: THREE.Vector2
  ) => {
    outVerts.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    outUvs.push(uv1.x, uv1.y, uv2.x, uv2.y, uv3.x, uv3.y);
  };

  for (let t = 0; t < triCount; t++) {
    const bi = t * 3;
    const a = new THREE.Vector3().fromBufferAttribute(posAttr, bi);
    const b = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 1);
    const c = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 2);
    const uvA = getUv(bi);
    const uvB = getUv(bi + 1);
    const uvC = getUv(bi + 2);
    if (faceSet.has(t)) {
      const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
      const center = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3).addScaledVector(n, offsetAlongNormal);
      const uvCenter = new THREE.Vector2().add(uvA).add(uvB).add(uvC).divideScalar(3);
      pushTri(a, b, center, uvA, uvB, uvCenter);
      pushTri(b, c, center, uvB, uvC, uvCenter);
      pushTri(c, a, center, uvC, uvA, uvCenter);
    } else {
      pushTri(a, b, c, uvA, uvB, uvC);
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(outVerts), 3));
  out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(outUvs), 2));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

export function subdivideSelectedFaces(
  sourceGeo: THREE.BufferGeometry,
  faceIndices: number[]
): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const triCount = Math.floor(posAttr.count / 3);
  const faceSet = new Set(faceIndices.filter((f) => f >= 0 && f < triCount));
  if (faceSet.size === 0) return geo;

  const getUv = (vi: number) =>
    uvAttr ? new THREE.Vector2(uvAttr.getX(vi), uvAttr.getY(vi)) : new THREE.Vector2(0, 0);

  const outVerts: number[] = [];
  const outUvs: number[] = [];
  const pushTri = (
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    uv1: THREE.Vector2,
    uv2: THREE.Vector2,
    uv3: THREE.Vector2
  ) => {
    outVerts.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    outUvs.push(uv1.x, uv1.y, uv2.x, uv2.y, uv3.x, uv3.y);
  };

  for (let t = 0; t < triCount; t++) {
    const bi = t * 3;
    const a = new THREE.Vector3().fromBufferAttribute(posAttr, bi);
    const b = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 1);
    const c = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 2);
    const uvA = getUv(bi);
    const uvB = getUv(bi + 1);
    const uvC = getUv(bi + 2);
    if (faceSet.has(t)) {
      const ab = a.clone().add(b).multiplyScalar(0.5);
      const bc = b.clone().add(c).multiplyScalar(0.5);
      const ca = c.clone().add(a).multiplyScalar(0.5);
      const uvAb = uvA.clone().add(uvB).multiplyScalar(0.5);
      const uvBc = uvB.clone().add(uvC).multiplyScalar(0.5);
      const uvCa = uvC.clone().add(uvA).multiplyScalar(0.5);
      pushTri(a, ab, ca, uvA, uvAb, uvCa);
      pushTri(ab, b, bc, uvAb, uvB, uvBc);
      pushTri(ca, bc, c, uvCa, uvBc, uvC);
      pushTri(ab, bc, ca, uvAb, uvBc, uvCa);
    } else {
      pushTri(a, b, c, uvA, uvB, uvC);
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(outVerts), 3));
  out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(outUvs), 2));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

export function deleteSelectedFaces(
  sourceGeo: THREE.BufferGeometry,
  faceIndices: number[]
): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const triCount = Math.floor(posAttr.count / 3);
  const faceSet = new Set(faceIndices);
  if (triCount - faceSet.size < 1) return geo;

  const outVerts: number[] = [];
  for (let t = 0; t < triCount; t++) {
    if (faceSet.has(t)) continue;
    const bi = t * 3;
    for (let k = 0; k < 3; k++) {
      outVerts.push(posAttr.getX(bi + k), posAttr.getY(bi + k), posAttr.getZ(bi + k));
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(outVerts), 3));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

function buildGeometryFromVertArray(verts: number[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts), 3));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

function buildClusterMap(geo: THREE.BufferGeometry) {
  const clusters = getVertexClusters(geo);
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const idxToCluster = new Int32Array(posAttr.count);
  clusters.forEach((c) => {
    c.indices.forEach((vi) => {
      idxToCluster[vi] = c.id;
    });
  });
  return { clusters, idxToCluster, posAttr };
}

/**
 * Deletes all faces touching any selected vertex cluster (Blender: X -> Vertices).
 */
export function deleteSelectedVertices(
  sourceGeo: THREE.BufferGeometry,
  clusterIds: number[]
): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  if (clusterIds.length === 0) return geo;
  const { idxToCluster, posAttr } = buildClusterMap(geo);
  const triCount = Math.floor(posAttr.count / 3);
  const delSet = new Set(clusterIds);

  const outVerts: number[] = [];
  let kept = 0;
  for (let t = 0; t < triCount; t++) {
    const bi = t * 3;
    if (
      delSet.has(idxToCluster[bi]) ||
      delSet.has(idxToCluster[bi + 1]) ||
      delSet.has(idxToCluster[bi + 2])
    ) {
      continue;
    }
    kept++;
    for (let k = 0; k < 3; k++) {
      outVerts.push(posAttr.getX(bi + k), posAttr.getY(bi + k), posAttr.getZ(bi + k));
    }
  }

  if (kept < 1) return geo;
  return buildGeometryFromVertArray(outVerts);
}

/**
 * Dissolves selected vertex clusters and retriangulates the surrounding neighborhood (Blender: X -> Dissolve Vertices).
 */
export function dissolveSelectedVertices(
  sourceGeo: THREE.BufferGeometry,
  clusterIds: number[]
): THREE.BufferGeometry {
  let geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  if (clusterIds.length === 0) return geo;

  const initClusters = getVertexClusters(geo);
  const targetKeys: string[] = [];
  for (const cid of clusterIds) {
    const c = initClusters[cid];
    if (c) targetKeys.push(posKey(c.position.x, c.position.y, c.position.z));
  }

  for (const tKey of targetKeys) {
    const { clusters, idxToCluster, posAttr } = buildClusterMap(geo);
    const targetCluster = clusters.find(
      (c) => posKey(c.position.x, c.position.y, c.position.z) === tKey
    );
    if (!targetCluster) continue;
    const targetCid = targetCluster.id;
    const triCount = Math.floor(posAttr.count / 3);

    const outVerts: number[] = [];
    const directedOppEdges: Array<[number, number]> = [];
    const avgNormal = new THREE.Vector3();
    let keptTris = 0;

    for (let t = 0; t < triCount; t++) {
      const bi = t * 3;
      const ca = idxToCluster[bi];
      const cb = idxToCluster[bi + 1];
      const cc = idxToCluster[bi + 2];

      if (ca !== targetCid && cb !== targetCid && cc !== targetCid) {
        keptTris++;
        for (let k = 0; k < 3; k++) {
          outVerts.push(posAttr.getX(bi + k), posAttr.getY(bi + k), posAttr.getZ(bi + k));
        }
        continue;
      }

      const pa = clusters[ca].position;
      const pb = clusters[cb].position;
      const pc = clusters[cc].position;
      const e1 = pb.clone().sub(pa);
      const e2 = pc.clone().sub(pa);
      avgNormal.add(e1.cross(e2));

      if (ca === targetCid && cb !== targetCid && cc !== targetCid) {
        directedOppEdges.push([cb, cc]);
      } else if (cb === targetCid && cc !== targetCid && ca !== targetCid) {
        directedOppEdges.push([cc, ca]);
      } else if (cc === targetCid && ca !== targetCid && cb !== targetCid) {
        directedOppEdges.push([ca, cb]);
      }
    }

    if (directedOppEdges.length === 0) continue;

    // Chain directed opposite edges into boundary loops / chains around targetCid
    const nextMap = new Map<number, number[]>();
    const inDeg = new Map<number, number>();
    for (const [u, v] of directedOppEdges) {
      if (!nextMap.has(u)) nextMap.set(u, []);
      nextMap.get(u)!.push(v);
      inDeg.set(v, (inDeg.get(v) ?? 0) + 1);
      if (!inDeg.has(u)) inDeg.set(u, inDeg.get(u) ?? 0);
    }

    const used = new Set<string>();
    const chains: number[][] = [];
    const allStarts = Array.from(nextMap.keys()).sort(
      (a, b) => (inDeg.get(a) ?? 0) - (inDeg.get(b) ?? 0)
    );

    for (const start of allStarts) {
      const outs = nextMap.get(start) ?? [];
      for (const firstNext of outs) {
        const edgeId = `${start}_${firstNext}`;
        if (used.has(edgeId)) continue;
        used.add(edgeId);
        const chain = [start, firstNext];
        let curr = firstNext;
        let guard = 0;
        while (guard++ < directedOppEdges.length + 2) {
          const cand = (nextMap.get(curr) ?? []).find((nxt) => !used.has(`${curr}_${nxt}`));
          if (cand === undefined) break;
          used.add(`${curr}_${cand}`);
          if (cand === start) break;
          chain.push(cand);
          curr = cand;
        }
        chains.push(chain);
      }
    }

    if (avgNormal.lengthSq() < 1e-10) {
      avgNormal.set(0, 1, 0);
    } else {
      avgNormal.normalize();
    }

    const refAxis =
      Math.abs(avgNormal.x) < 0.85 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const tangent = new THREE.Vector3().crossVectors(refAxis, avgNormal).normalize();
    const bitangent = new THREE.Vector3().crossVectors(avgNormal, tangent).normalize();

    let addedTris = 0;
    for (const chain of chains) {
      // Deduplicate consecutive identical clusters
      const clean = chain.filter((cid, idx) => idx === 0 || cid !== chain[idx - 1]);
      if (clean.length < 3) continue;

      const contour2D = clean.map((cid) => {
        const p = clusters[cid].position;
        return new THREE.Vector2(p.dot(tangent), p.dot(bitangent));
      });
      const faces = THREE.ShapeUtils.triangulateShape(contour2D, []);
      if (faces.length > 0) {
        for (const [ia, ib, ic] of faces) {
          const pa = clusters[clean[ia]].position;
          const pb = clusters[clean[ib]].position;
          const pc = clusters[clean[ic]].position;
          const triN = pb.clone().sub(pa).cross(pc.clone().sub(pa));
          const [p1, p2, p3] = triN.dot(avgNormal) >= 0 ? [pa, pb, pc] : [pa, pc, pb];
          outVerts.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
          addedTris++;
        }
      } else {
        for (let i = 1; i < clean.length - 1; i++) {
          const pa = clusters[clean[0]].position;
          const pb = clusters[clean[i]].position;
          const pc = clusters[clean[i + 1]].position;
          const triN = pb.clone().sub(pa).cross(pc.clone().sub(pa));
          const [p1, p2, p3] = triN.dot(avgNormal) >= 0 ? [pa, pb, pc] : [pa, pc, pb];
          outVerts.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
          addedTris++;
        }
      }
    }

    if (keptTris + addedTris < 1) continue;
    const nextGeo = buildGeometryFromVertArray(outVerts);
    geo.dispose();
    geo = nextGeo;
  }

  return geo;
}

/**
 * Merges all selected vertex clusters to their centroid and removes degenerate triangles.
 */
export function mergeSelectedVertices(
  sourceGeo: THREE.BufferGeometry,
  clusterIds: number[]
): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const { clusters, idxToCluster, posAttr } = buildClusterMap(geo);
  const selSet = new Set(clusterIds.filter((id) => id >= 0 && id < clusters.length));
  if (selSet.size < 2) return geo;

  const centroid = new THREE.Vector3();
  selSet.forEach((cid) => centroid.add(clusters[cid].position));
  centroid.divideScalar(selSet.size);

  const triCount = Math.floor(posAttr.count / 3);
  const outVerts: number[] = [];
  let kept = 0;

  for (let t = 0; t < triCount; t++) {
    const bi = t * 3;
    const c0 = idxToCluster[bi];
    const c1 = idxToCluster[bi + 1];
    const c2 = idxToCluster[bi + 2];
    const hits = (selSet.has(c0) ? 1 : 0) + (selSet.has(c1) ? 1 : 0) + (selSet.has(c2) ? 1 : 0);
    if (hits >= 2) continue;

    kept++;
    for (let k = 0; k < 3; k++) {
      const cid = idxToCluster[bi + k];
      if (selSet.has(cid)) {
        outVerts.push(centroid.x, centroid.y, centroid.z);
      } else {
        outVerts.push(posAttr.getX(bi + k), posAttr.getY(bi + k), posAttr.getZ(bi + k));
      }
    }
  }

  if (kept < 1) return geo;
  return buildGeometryFromVertArray(outVerts);
}

/**
 * Deletes all faces sharing any selected edge (Blender: X -> Edges).
 */
export function deleteSelectedEdges(
  sourceGeo: THREE.BufferGeometry,
  selectedVertexIds: number[]
): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const { clusters, idxToCluster, posAttr } = buildClusterMap(geo);
  const edges = getUniqueEdges(geo, clusters);
  const selSet = new Set(selectedVertexIds);
  const selEdgeKeys = new Set<string>();
  for (const e of edges) {
    if (selSet.has(e.clusterA) && selSet.has(e.clusterB)) {
      selEdgeKeys.add(`${Math.min(e.clusterA, e.clusterB)}_${Math.max(e.clusterA, e.clusterB)}`);
    }
  }
  if (selEdgeKeys.size === 0) return geo;

  const hasEdge = (a: number, b: number) =>
    selEdgeKeys.has(`${Math.min(a, b)}_${Math.max(a, b)}`);

  const triCount = Math.floor(posAttr.count / 3);
  const outVerts: number[] = [];
  let kept = 0;

  for (let t = 0; t < triCount; t++) {
    const bi = t * 3;
    const ca = idxToCluster[bi];
    const cb = idxToCluster[bi + 1];
    const cc = idxToCluster[bi + 2];
    if (hasEdge(ca, cb) || hasEdge(cb, cc) || hasEdge(cc, ca)) continue;

    kept++;
    for (let k = 0; k < 3; k++) {
      outVerts.push(posAttr.getX(bi + k), posAttr.getY(bi + k), posAttr.getZ(bi + k));
    }
  }

  if (kept < 1) return geo;
  return buildGeometryFromVertArray(outVerts);
}

/**
 * Collapses selected edges to their midpoint(s) without creating holes (Blender: Collapse Edges).
 */
export function collapseSelectedEdges(
  sourceGeo: THREE.BufferGeometry,
  selectedVertexIds: number[]
): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const { clusters, idxToCluster, posAttr } = buildClusterMap(geo);
  const edges = getUniqueEdges(geo, clusters);
  const selSet = new Set(selectedVertexIds);
  const selEdges = edges.filter((e) => selSet.has(e.clusterA) && selSet.has(e.clusterB));
  if (selEdges.length === 0) return geo;

  // Union-Find over cluster IDs so connected selected edges merge cleanly to their shared centroid
  const parent = new Int32Array(clusters.length);
  for (let i = 0; i < clusters.length; i++) parent[i] = i;
  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    while (parent[x] !== r) {
      const nxt = parent[x];
      parent[x] = r;
      x = nxt;
    }
    return r;
  };
  for (const e of selEdges) {
    const ra = find(e.clusterA);
    const rb = find(e.clusterB);
    if (ra !== rb) parent[rb] = ra;
  }

  const groupMembers = new Map<number, number[]>();
  for (let i = 0; i < clusters.length; i++) {
    const r = find(i);
    if (!groupMembers.has(r)) groupMembers.set(r, []);
    groupMembers.get(r)!.push(i);
  }

  const groupPos = new Map<number, THREE.Vector3>();
  groupMembers.forEach((members, root) => {
    if (members.length <= 1) return;
    const avg = new THREE.Vector3();
    members.forEach((cid) => avg.add(clusters[cid].position));
    avg.divideScalar(members.length);
    groupPos.set(root, avg);
  });

  const triCount = Math.floor(posAttr.count / 3);
  const outVerts: number[] = [];
  let kept = 0;

  for (let t = 0; t < triCount; t++) {
    const bi = t * 3;
    const r0 = find(idxToCluster[bi]);
    const r1 = find(idxToCluster[bi + 1]);
    const r2 = find(idxToCluster[bi + 2]);
    if (r0 === r1 || r1 === r2 || r2 === r0) continue;

    kept++;
    const roots = [r0, r1, r2];
    for (let k = 0; k < 3; k++) {
      const override = groupPos.get(roots[k]);
      if (override) {
        outVerts.push(override.x, override.y, override.z);
      } else {
        outVerts.push(posAttr.getX(bi + k), posAttr.getY(bi + k), posAttr.getZ(bi + k));
      }
    }
  }

  if (kept < 1) return geo;
  return buildGeometryFromVertArray(outVerts);
}

export function flipFaceNormals(
  sourceGeo: THREE.BufferGeometry,
  faceIndices?: number[]
): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const triCount = Math.floor(posAttr.count / 3);
  const targetSet = faceIndices && faceIndices.length > 0 ? new Set(faceIndices) : null;

  for (let t = 0; t < triCount; t++) {
    if (targetSet && !targetSet.has(t)) continue;
    const bi = t * 3;
    const bx = posAttr.getX(bi + 1);
    const by = posAttr.getY(bi + 1);
    const bz = posAttr.getZ(bi + 1);
    posAttr.setXYZ(bi + 1, posAttr.getX(bi + 2), posAttr.getY(bi + 2), posAttr.getZ(bi + 2));
    posAttr.setXYZ(bi + 2, bx, by, bz);
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Solidify Modifier: adds physical wall thickness by extruding an opposite shell & stitching open borders.
 */
export function solidifyGeometry(sourceGeo: THREE.BufferGeometry, thickness = 0.12): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  geo.computeVertexNormals();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const triCount = Math.floor(posAttr.count / 3);

  const clusters = getVertexClusters(geo);
  const idxToCluster = new Int32Array(posAttr.count);
  clusters.forEach((c) => c.indices.forEach((vi) => (idxToCluster[vi] = c.id)));

  // Smooth vertex normals per cluster
  const normAttr = geo.attributes.normal as THREE.BufferAttribute;
  const clusterNormals = clusters.map(() => new THREE.Vector3());
  for (let i = 0; i < posAttr.count; i++) {
    const cid = idxToCluster[i];
    clusterNormals[cid].x += normAttr.getX(i);
    clusterNormals[cid].y += normAttr.getY(i);
    clusterNormals[cid].z += normAttr.getZ(i);
  }
  clusterNormals.forEach((n) => {
    if (n.lengthSq() < 0.0001) n.set(0, 1, 0);
    else n.normalize();
  });

  const getOffsetPos = (vi: number) => {
    const cid = idxToCluster[vi];
    return new THREE.Vector3()
      .fromBufferAttribute(posAttr, vi)
      .addScaledVector(clusterNormals[cid], -thickness);
  };

  const outVerts: number[] = [];
  const pushTri = (p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3) => {
    outVerts.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
  };

  const directedEdges: Array<{ va: THREE.Vector3; vb: THREE.Vector3; oa: THREE.Vector3; ob: THREE.Vector3; cA: number; cB: number }> = [];
  const edgeDirSet = new Set<string>();

  for (let t = 0; t < triCount; t++) {
    const bi = t * 3;
    const a = new THREE.Vector3().fromBufferAttribute(posAttr, bi);
    const b = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 1);
    const c = new THREE.Vector3().fromBufferAttribute(posAttr, bi + 2);
    const oa = getOffsetPos(bi);
    const ob = getOffsetPos(bi + 1);
    const oc = getOffsetPos(bi + 2);

    // Outer face & flipped inner face
    pushTri(a, b, c);
    pushTri(oa, oc, ob);

    const cA = idxToCluster[bi];
    const cB = idxToCluster[bi + 1];
    const cC = idxToCluster[bi + 2];
    directedEdges.push({ va: a, vb: b, oa, ob, cA, cB });
    directedEdges.push({ va: b, vb: c, oa: ob, ob: oc, cA: cB, cB: cC });
    directedEdges.push({ va: c, vb: a, oa: oc, ob: oa, cA: cC, cB: cA });
    edgeDirSet.add(`${cA}_${cB}`);
    edgeDirSet.add(`${cB}_${cC}`);
    edgeDirSet.add(`${cC}_${cA}`);
  }

  // Stitch open boundary edges
  for (const e of directedEdges) {
    if (!edgeDirSet.has(`${e.cB}_${e.cA}`)) {
      pushTri(e.va, e.oa, e.ob);
      pushTri(e.va, e.ob, e.vb);
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(outVerts), 3));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Mirror X Modifier: duplicates mesh mirrored across X=0 with corrected winding order.
 */
export function mirrorXGeometry(sourceGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const oldArr = posAttr.array as Float32Array;
  const triCount = Math.floor(posAttr.count / 3);
  const newArr = new Float32Array(oldArr.length * 2);
  newArr.set(oldArr, 0);

  let off = oldArr.length;
  for (let t = 0; t < triCount; t++) {
    const bi = t * 3;
    const ax = -posAttr.getX(bi);
    const ay = posAttr.getY(bi);
    const az = posAttr.getZ(bi);
    const bx = -posAttr.getX(bi + 1);
    const by = posAttr.getY(bi + 1);
    const bz = posAttr.getZ(bi + 1);
    const cx = -posAttr.getX(bi + 2);
    const cy = posAttr.getY(bi + 2);
    const cz = posAttr.getZ(bi + 2);
    // Reverse winding (a, c, b) because reflection flips handedness
    newArr[off++] = ax; newArr[off++] = ay; newArr[off++] = az;
    newArr[off++] = cx; newArr[off++] = cy; newArr[off++] = cz;
    newArr[off++] = bx; newArr[off++] = by; newArr[off++] = bz;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(newArr, 3));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Soft Bevel / Chamfer: subdivides & rounds edges smoothly along normals.
 */
export function bevelGeometry(sourceGeo: THREE.BufferGeometry, amount = 0.08): THREE.BufferGeometry {
  const sub = subdivideGeometry(sourceGeo);
  smoothGeometry(sub, Math.min(0.45, Math.max(0.1, amount * 2.5)));
  return sub;
}

/**
 * Joins multiple Three.js objects into a single BufferGeometry in targetSpaceObj's (or primaryObj's) local space.
 */
export function mergeObjectsToGeometry(
  primaryObj: THREE.Object3D,
  otherObjs: THREE.Object3D[],
  targetSpaceObj?: THREE.Object3D
): THREE.BufferGeometry {
  const spaceObj = targetSpaceObj ?? primaryObj;
  spaceObj.updateWorldMatrix(true, true);
  primaryObj.updateWorldMatrix(true, true);
  const invTarget =
    Math.abs(spaceObj.matrixWorld.determinant()) > 1e-10
      ? spaceObj.matrixWorld.clone().invert()
      : new THREE.Matrix4();
  const collected: number[] = [];
  const visitedMeshes = new Set<THREE.Mesh>();

  const appendSubtree = (obj: THREE.Object3D, stopAtChildNodes: boolean) => {
    obj.updateWorldMatrix(true, true);
    const walk = (cur: THREE.Object3D, isRoot: boolean) => {
      if (!isRoot && stopAtChildNodes && cur.userData?.nodeId) return;
      const m = cur as THREE.Mesh;
      if (m.isMesh && !m.userData?.isHelperMesh && m.geometry && !visitedMeshes.has(m)) {
        visitedMeshes.add(m);
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        const relMat = new THREE.Matrix4().multiplyMatrices(invTarget, m.matrixWorld);
        g.applyMatrix4(relMat);
        const pos = g.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          collected.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        }
        g.dispose();
      }
      for (const ch of cur.children) {
        walk(ch, false);
      }
    };
    walk(obj, true);
  };

  appendSubtree(primaryObj, true);
  otherObjs.forEach((o) => appendSubtree(o, false));

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(collected), 3));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

export interface GrabSculptSession {
  clusters: VertexCluster[];
  basePositions: THREE.Vector3[];
  primaryHits: Array<{ clusterId: number; falloff: number }>;
  mirrorHits: Array<{ clusterId: number; falloff: number }>;
  dragPlane: THREE.Plane;
  startLocalPoint: THREE.Vector3;
}

export function createGrabSculptSession(
  geo: THREE.BufferGeometry,
  localHitPoint: THREE.Vector3,
  worldHitPoint: THREE.Vector3,
  cameraDirection: THREE.Vector3,
  radius = 0.45,
  mirrorX = false
): GrabSculptSession | null {
  const clusters = getVertexClusters(geo);
  if (clusters.length === 0) return null;

  const basePositions = clusters.map((c) => c.position.clone());
  const collectHits = (pt: THREE.Vector3) => {
    const hits: Array<{ clusterId: number; falloff: number }> = [];
    for (const c of clusters) {
      const dist = c.position.distanceTo(pt);
      if (dist <= radius) {
        const t = 1 - dist / radius;
        const falloff = t * t * (3 - 2 * t);
        hits.push({ clusterId: c.id, falloff });
      }
    }
    return hits;
  };

  const primaryHits = collectHits(localHitPoint);
  const mirrorHits =
    mirrorX && Math.abs(localHitPoint.x) > 0.02
      ? collectHits(new THREE.Vector3(-localHitPoint.x, localHitPoint.y, localHitPoint.z))
      : [];

  if (primaryHits.length === 0 && mirrorHits.length === 0) return null;

  const dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    cameraDirection.clone().normalize(),
    worldHitPoint
  );

  return {
    clusters,
    basePositions,
    primaryHits,
    mirrorHits,
    dragPlane,
    startLocalPoint: localHitPoint.clone(),
  };
}

export function applyGrabSculptDelta(
  geo: THREE.BufferGeometry,
  session: GrabSculptSession,
  currentLocalPoint: THREE.Vector3
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const dx = currentLocalPoint.x - session.startLocalPoint.x;
  const dy = currentLocalPoint.y - session.startLocalPoint.y;
  const dz = currentLocalPoint.z - session.startLocalPoint.z;

  for (const { clusterId, falloff } of session.primaryHits) {
    const base = session.basePositions[clusterId];
    const cluster = session.clusters[clusterId];
    const nx = base.x + dx * falloff;
    const ny = base.y + dy * falloff;
    const nz = base.z + dz * falloff;
    cluster.position.set(nx, ny, nz);
    for (const vi of cluster.indices) {
      pos.setXYZ(vi, nx, ny, nz);
    }
  }

  for (const { clusterId, falloff } of session.mirrorHits) {
    const base = session.basePositions[clusterId];
    const cluster = session.clusters[clusterId];
    const nx = base.x - dx * falloff;
    const ny = base.y + dy * falloff;
    const nz = base.z + dz * falloff;
    cluster.position.set(nx, ny, nz);
    for (const vi of cluster.indices) {
      pos.setXYZ(vi, nx, ny, nz);
    }
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

export function applySculptBrush(
  geo: THREE.BufferGeometry,
  localHitPoint: THREE.Vector3,
  localHitNormal: THREE.Vector3,
  mode: SculptBrushMode,
  radius = 0.45,
  strength = 0.06,
  mirrorX = false
): void {
  if (mode === 'grab') return;
  const clusters = getVertexClusters(geo);
  if (clusters.length === 0) return;

  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const vNorm = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const tangent = new THREE.Vector3();

  const runAtPoint = (pt: THREE.Vector3, nrm: THREE.Vector3) => {
    const affected: Array<{ cluster: VertexCluster; falloff: number; t: number }> = [];
    const avgCenter = new THREE.Vector3();
    const avgNormal = new THREE.Vector3();

    for (const c of clusters) {
      const dist = c.position.distanceTo(pt);
      if (dist <= radius) {
        const t = 1 - dist / radius;
        const falloff = t * t * (3 - 2 * t);
        affected.push({ cluster: c, falloff, t });
        avgCenter.add(c.position);
        if (norm && c.indices.length > 0) {
          avgNormal.x += norm.getX(c.indices[0]);
          avgNormal.y += norm.getY(c.indices[0]);
          avgNormal.z += norm.getZ(c.indices[0]);
        }
      }
    }
    if (affected.length === 0) return;
    avgCenter.divideScalar(affected.length);
    if (avgNormal.lengthSq() > 1e-6) avgNormal.normalize();
    else avgNormal.copy(nrm);

    for (const { cluster, falloff, t } of affected) {
      if (mode === 'inflate' || mode === 'carve') {
        vNorm.set(0, 0, 0);
        if (norm) {
          cluster.indices.forEach((vi) => {
            vNorm.x += norm.getX(vi);
            vNorm.y += norm.getY(vi);
            vNorm.z += norm.getZ(vi);
          });
        }
        if (vNorm.lengthSq() < 0.0001) vNorm.copy(nrm);
        else vNorm.normalize();

        const sign = mode === 'inflate' ? 1 : -1;
        cluster.position.addScaledVector(vNorm, sign * strength * falloff);
      } else if (mode === 'clay') {
        // Clay Strips: raises vertices smoothly toward a target plateau height above hit plane
        const toPlane = radial.copy(cluster.position).sub(pt);
        const curH = toPlane.dot(avgNormal);
        const targetH = strength * 1.15;
        if (curH < targetH) {
          const delta = (targetH - curH) * Math.min(0.65, strength * 5) * falloff;
          cluster.position.addScaledVector(avgNormal, delta);
        }
      } else if (mode === 'crease') {
        // Crease: pinches toward center + carves deep sharp anatomical fold along -normal
        radial.copy(pt).sub(cluster.position);
        const normalComp = radial.dot(avgNormal);
        tangent.copy(radial).addScaledVector(avgNormal, -normalComp);
        const pinchAmt = Math.min(0.45, strength * 2.4) * falloff;
        cluster.position.addScaledVector(tangent, pinchAmt);
        const sharpT = t * t * t;
        cluster.position.addScaledVector(avgNormal, -strength * 1.25 * sharpT);
      } else if (mode === 'pinch') {
        // Pinch: pulls vertices radially along surface tangent to sharpen ridges (nose bridge, rims)
        radial.copy(pt).sub(cluster.position);
        const normalComp = radial.dot(avgNormal);
        tangent.copy(radial).addScaledVector(avgNormal, -normalComp);
        const pinchAmt = Math.min(0.55, strength * 2.8) * falloff;
        cluster.position.addScaledVector(tangent, pinchAmt);
      } else if (mode === 'flatten') {
        const toPlane = cluster.position.clone().sub(pt);
        const planeDist = toPlane.dot(nrm);
        cluster.position.addScaledVector(nrm, -planeDist * Math.min(1, strength * 5) * falloff);
      } else if (mode === 'smooth') {
        cluster.position.lerp(avgCenter, Math.min(0.8, strength * 4) * falloff);
      }

      for (const vi of cluster.indices) {
        pos.setXYZ(vi, cluster.position.x, cluster.position.y, cluster.position.z);
      }
    }
  };

  runAtPoint(localHitPoint, localHitNormal);
  if (mirrorX && Math.abs(localHitPoint.x) > 0.02) {
    runAtPoint(
      new THREE.Vector3(-localHitPoint.x, localHitPoint.y, localHitPoint.z),
      new THREE.Vector3(-localHitNormal.x, localHitNormal.y, localHitNormal.z)
    );
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

export type MeshTopologyIssueCode =
  | 'empty_geometry'
  | 'non_finite_vertex'
  | 'degenerate_triangles'
  | 'inverted_winding'
  | 'missing_normals'
  | 'missing_uvs'
  | 'high_poly_budget';

export interface MeshTopologyIssue {
  code: MeshTopologyIssueCode;
  severity: 'warn' | 'info';
  message: string;
}

export interface MeshTopologyReport {
  valid: boolean;
  vertexCount: number;
  triangleCount: number;
  degenerateTriangles: number;
  nonFiniteValues: number;
  replacedNonFinite: number;
  signedVolume: number;
  isClosedApprox: boolean;
  boundaryEdgeCount: number;
  repairedWinding: boolean;
  repairedNormals: boolean;
  generatedUvs: boolean;
  boundsSize: [number, number, number];
  issues: MeshTopologyIssue[];
}

export interface MeshTopologyOptions {
  autoRepair?: boolean;
  maxTriangles?: number;
  checkWinding?: boolean;
  ensureUvs?: boolean;
}

function generateAutoBoxUvs(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos || pos.count === 0) return;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return;
  const size = new THREE.Vector3();
  bb.getSize(size);
  const sx = Math.max(1e-4, size.x);
  const sy = Math.max(1e-4, size.y);
  const sz = Math.max(1e-4, size.z);
  const norm = geo.attributes.normal as THREE.BufferAttribute | undefined;

  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = norm ? Math.abs(norm.getX(i)) : 0;
    const ny = norm ? Math.abs(norm.getY(i)) : 0;
    const nz = norm ? Math.abs(norm.getZ(i)) : 1;

    let u = 0;
    let v = 0;
    if (ny >= nx && ny >= nz) {
      u = (x - bb.min.x) / sx;
      v = (z - bb.min.z) / sz;
    } else if (nx >= ny && nx >= nz) {
      u = (z - bb.min.z) / sz;
      v = (y - bb.min.y) / sy;
    } else {
      u = (x - bb.min.x) / sx;
      v = (y - bb.min.y) / sy;
    }
    uvs[i * 2] = Math.max(0, Math.min(1, Number.isFinite(u) ? u : 0));
    uvs[i * 2 + 1] = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Validates BufferGeometry topology (finite vertices, degenerate triangles, outward winding via signed volume,
 * normals, UVs, and polygon budget) and optionally repairs winding, normals, UVs, and NaN vertices.
 */
export function validateAndRepairMeshTopology(
  geo: THREE.BufferGeometry,
  opts: MeshTopologyOptions = {}
): MeshTopologyReport {
  const autoRepair = opts.autoRepair !== false;
  const maxTriangles = Math.max(100, opts.maxTriangles ?? 80000);
  const checkWinding = opts.checkWinding !== false;
  const ensureUvs = opts.ensureUvs !== false;

  const issues: MeshTopologyIssue[] = [];
  const posAttr = geo.attributes?.position as THREE.BufferAttribute | undefined;

  if (!posAttr || posAttr.count < 3) {
    issues.push({
      code: 'empty_geometry',
      severity: 'warn',
      message: 'Geometri mesh kosong atau memiliki kurang dari 3 vertex.',
    });
    return {
      valid: false,
      vertexCount: posAttr?.count ?? 0,
      triangleCount: 0,
      degenerateTriangles: 0,
      nonFiniteValues: 0,
      replacedNonFinite: 0,
      signedVolume: 0,
      isClosedApprox: false,
      boundaryEdgeCount: 0,
      repairedWinding: false,
      repairedNormals: false,
      generatedUvs: false,
      boundsSize: [0, 0, 0],
      issues,
    };
  }

  let nonFiniteValues = 0;
  let replacedNonFinite = 0;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      nonFiniteValues +=
        (Number.isFinite(x) ? 0 : 1) +
        (Number.isFinite(y) ? 0 : 1) +
        (Number.isFinite(z) ? 0 : 1);
      if (autoRepair) {
        posAttr.setXYZ(
          i,
          Number.isFinite(x) ? x : 0,
          Number.isFinite(y) ? y : 0,
          Number.isFinite(z) ? z : 0
        );
        replacedNonFinite++;
      }
    }
  }
  if (replacedNonFinite > 0) {
    posAttr.needsUpdate = true;
  }
  if (nonFiniteValues > 0) {
    issues.push({
      code: 'non_finite_vertex',
      severity: autoRepair ? 'info' : 'warn',
      message: `${nonFiniteValues} koordinat vertex NaN/Infinity terdeteksi${
        autoRepair ? ' dan dinormalkan ke 0' : ''
      }.`,
    });
  }

  geo.computeBoundingBox();
  const bb = geo.boundingBox ?? new THREE.Box3();
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  if (!bb.isEmpty()) {
    bb.getCenter(center);
    bb.getSize(size);
  }

  const indexAttr = geo.index;
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);

  if (triCount === 0) {
    issues.push({
      code: 'empty_geometry',
      severity: 'warn',
      message: 'Geometri tidak memiliki triangle yang valid.',
    });
    return {
      valid: false,
      vertexCount: posAttr.count,
      triangleCount: 0,
      degenerateTriangles: 0,
      nonFiniteValues,
      replacedNonFinite,
      signedVolume: 0,
      isClosedApprox: false,
      boundaryEdgeCount: 0,
      repairedWinding: false,
      repairedNormals: false,
      generatedUvs: false,
      boundsSize: [size.x, size.y, size.z],
      issues,
    };
  }

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  // Compute vertex clusters quickly for manifold/closedness edge count
  const clusterKeys = new Array<string>(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    clusterKeys[i] = posKey(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
  }
  const edgeUseCount = new Map<string, number>();

  let degenerateTriangles = 0;
  let signedVolume = 0;

  for (let t = 0; t < triCount; t++) {
    const ia = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const ib = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const ic = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    vA.fromBufferAttribute(posAttr, ia).sub(center);
    vB.fromBufferAttribute(posAttr, ib).sub(center);
    vC.fromBufferAttribute(posAttr, ic).sub(center);

    ab.subVectors(vB, vA);
    ac.subVectors(vC, vA);
    cross.crossVectors(ab, ac);

    if (cross.lengthSq() < 1e-14) {
      degenerateTriangles++;
    } else {
      signedVolume += vA.dot(cross.copy(vB).cross(vC)) / 6;
    }

    const ka = clusterKeys[ia];
    const kb = clusterKeys[ib];
    const kc = clusterKeys[ic];
    const pairs: Array<[string, string]> = [
      [ka, kb],
      [kb, kc],
      [kc, ka],
    ];
    for (const [k1, k2] of pairs) {
      if (k1 === k2) continue;
      const eKey = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      edgeUseCount.set(eKey, (edgeUseCount.get(eKey) ?? 0) + 1);
    }
  }

  let boundaryEdgeCount = 0;
  edgeUseCount.forEach((cnt) => {
    if (cnt === 1) boundaryEdgeCount++;
  });
  const isClosedApprox = boundaryEdgeCount === 0 && edgeUseCount.size >= 3;

  let repairedWinding = false;
  if (isClosedApprox && checkWinding && signedVolume < -1e-6) {
    if (autoRepair) {
      if (indexAttr) {
        for (let t = 0; t < triCount; t++) {
          const i1 = indexAttr.getX(t * 3 + 1);
          const i2 = indexAttr.getX(t * 3 + 2);
          indexAttr.setX(t * 3 + 1, i2);
          indexAttr.setX(t * 3 + 2, i1);
        }
        indexAttr.needsUpdate = true;
      } else {
        const swapAttrPair = (attr: THREE.BufferAttribute, idx1: number, idx2: number) => {
          const itemSize = attr.itemSize;
          for (let c = 0; c < itemSize; c++) {
            const tmp = attr.array[idx1 * itemSize + c];
            attr.array[idx1 * itemSize + c] = attr.array[idx2 * itemSize + c];
            attr.array[idx2 * itemSize + c] = tmp;
          }
        };
        const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
        const colorAttr = geo.attributes.color as THREE.BufferAttribute | undefined;
        for (let t = 0; t < triCount; t++) {
          const i1 = t * 3 + 1;
          const i2 = t * 3 + 2;
          swapAttrPair(posAttr, i1, i2);
          if (uvAttr) swapAttrPair(uvAttr, i1, i2);
          if (colorAttr) swapAttrPair(colorAttr, i1, i2);
        }
        posAttr.needsUpdate = true;
        if (uvAttr) uvAttr.needsUpdate = true;
        if (colorAttr) colorAttr.needsUpdate = true;
      }
      signedVolume = -signedVolume;
      repairedWinding = true;
      issues.push({
        code: 'inverted_winding',
        severity: 'info',
        message: 'Orientasi face/winding terbalik terdeteksi pada mesh tertutup dan dibalik otomatis ke arah luar.',
      });
    } else {
      issues.push({
        code: 'inverted_winding',
        severity: 'warn',
        message: `Mesh tertutup memiliki signedVolume negatif (${signedVolume.toFixed(4)}) — normal mengarah ke dalam.`,
      });
    }
  }

  let repairedNormals = false;
  if (!geo.attributes.normal || repairedWinding || replacedNonFinite > 0) {
    if (autoRepair) {
      geo.computeVertexNormals();
      repairedNormals = true;
    } else if (!geo.attributes.normal) {
      issues.push({
        code: 'missing_normals',
        severity: 'warn',
        message: 'Atribut vertex normal belum ada pada BufferGeometry.',
      });
    }
  }

  let generatedUvs = false;
  const existingUv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  let hasInvalidUv = !existingUv || existingUv.count !== posAttr.count;
  if (!hasInvalidUv && existingUv) {
    for (let i = 0; i < existingUv.count; i++) {
      if (!Number.isFinite(existingUv.getX(i)) || !Number.isFinite(existingUv.getY(i))) {
        hasInvalidUv = true;
        break;
      }
    }
  }
  if (ensureUvs && hasInvalidUv) {
    if (autoRepair) {
      generateAutoBoxUvs(geo);
      generatedUvs = true;
    } else {
      issues.push({
        code: 'missing_uvs',
        severity: 'warn',
        message: 'Atribut UV belum lengkap atau mengandung nilai tidak valid.',
      });
    }
  }

  if (degenerateTriangles > Math.max(4, triCount * 0.25)) {
    issues.push({
      code: 'degenerate_triangles',
      severity: 'warn',
      message: `${degenerateTriangles} dari ${triCount} segitiga memiliki luas mendekati nol (degenerate).`,
    });
  }

  if (triCount > maxTriangles) {
    issues.push({
      code: 'high_poly_budget',
      severity: 'warn',
      message: `Mesh memiliki ${triCount.toLocaleString()} segitiga (melebihi batas sehat ${maxTriangles.toLocaleString()}).`,
    });
  }

  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const finalSize = new THREE.Vector3();
  geo.boundingBox?.getSize(finalSize);

  const hasWarn = issues.some((it) => it.severity === 'warn');
  return {
    valid: !hasWarn,
    vertexCount: posAttr.count,
    triangleCount: triCount,
    degenerateTriangles,
    nonFiniteValues,
    replacedNonFinite,
    signedVolume,
    isClosedApprox,
    boundaryEdgeCount,
    repairedWinding,
    repairedNormals,
    generatedUvs,
    boundsSize: [finalSize.x, finalSize.y, finalSize.z],
    issues,
  };
}

export type LoftRingPoint = Point2D | [number, number] | [number, number, number] | THREE.Vector3;

export interface LoftProfileSpec {
  y?: number;
  center?: [number, number, number];
  offsetX?: number;
  offsetZ?: number;
  radius?: number;
  rx?: number;
  rz?: number;
  radiusX?: number;
  radiusZ?: number;
  tiltX?: number;
  tiltZ?: number;
  twistDeg?: number;
  points?: LoftRingPoint[];
}

export type LoftProfileInput = LoftProfileSpec | LoftRingPoint[];

export interface LoftBuildOptions {
  radialSegments?: number;
  longitudinalSteps?: number;
  closedCaps?: boolean;
  smoothSpline?: boolean;
  center?: boolean;
  groundToFloor?: boolean;
}

function sampleClosedPointLoop3D(pts: THREE.Vector3[], count: number): THREE.Vector3[] {
  if (pts.length === 0) {
    return Array.from({ length: count }, (_, k) => {
      const a = (k / count) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
    });
  }
  if (pts.length === 1) {
    return Array.from({ length: count }, () => pts[0].clone());
  }

  // Ensure consistent CCW orientation around ring centroid when projected onto ring plane
  const centroid = new THREE.Vector3();
  pts.forEach((p) => centroid.add(p));
  centroid.divideScalar(pts.length);

  // Measure signed area in XZ projection to unify winding direction
  let signedXzArea = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    signedXzArea += (a.x - centroid.x) * (b.z - centroid.z) - (b.x - centroid.x) * (a.z - centroid.z);
  }
  // Standard ring angle θ goes +X -> -Z (signedXzArea < 0 in screen XZ)
  const ordered = signedXzArea > 1e-6 ? [...pts].reverse() : [...pts];

  // Rotate starting point so index 0 aligns closest to +X from centroid (prevents seam twist between rings)
  let bestStartIdx = 0;
  let bestAngleScore = -Infinity;
  for (let i = 0; i < ordered.length; i++) {
    const dx = ordered[i].x - centroid.x;
    const dz = ordered[i].z - centroid.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    const score = dx / len - Math.abs(dz / len) * 0.15;
    if (score > bestAngleScore) {
      bestAngleScore = score;
      bestStartIdx = i;
    }
  }
  const rotated = [...ordered.slice(bestStartIdx), ...ordered.slice(0, bestStartIdx)];

  const n = rotated.length;
  const cumLen = new Array<number>(n + 1).fill(0);
  for (let i = 0; i < n; i++) {
    cumLen[i + 1] = cumLen[i] + rotated[i].distanceTo(rotated[(i + 1) % n]);
  }
  const totalLen = cumLen[n];
  if (totalLen < 1e-6) {
    return Array.from({ length: count }, () => centroid.clone());
  }

  const out: THREE.Vector3[] = [];
  let segIdx = 0;
  for (let k = 0; k < count; k++) {
    const targetD = (k / count) * totalLen;
    while (segIdx < n - 1 && cumLen[segIdx + 1] < targetD) {
      segIdx++;
    }
    const segStart = cumLen[segIdx];
    const segEnd = cumLen[segIdx + 1];
    const t = segEnd > segStart ? (targetD - segStart) / (segEnd - segStart) : 0;
    const p0 = rotated[segIdx];
    const p1 = rotated[(segIdx + 1) % n];
    out.push(new THREE.Vector3().lerpVectors(p0, p1, Math.max(0, Math.min(1, t))));
  }
  return out;
}

function normalizeLoftProfileRing(
  input: LoftProfileInput,
  fallbackY: number,
  radialSegments: number
): THREE.Vector3[] {
  if (Array.isArray(input)) {
    const rawPts = input
      .map((item) => {
        if (item instanceof THREE.Vector3) {
          return item.clone();
        }
        if (Array.isArray(item)) {
          const x = Number(item[0]) || 0;
          if (item.length >= 3) {
            return new THREE.Vector3(x, Number(item[1]) || 0, Number(item[2]) || 0);
          }
          return new THREE.Vector3(x, fallbackY, Number(item[1]) || 0);
        }
        if (item && typeof item === 'object') {
          const p = item as { x?: number; y?: number; z?: number };
          if (typeof p.z === 'number') {
            return new THREE.Vector3(Number(p.x) || 0, Number(p.y) || 0, Number(p.z) || 0);
          }
          return new THREE.Vector3(Number(p.x) || 0, fallbackY, Number(p.y) || 0);
        }
        return null;
      })
      .filter((p): p is THREE.Vector3 => Boolean(p));

    return sampleClosedPointLoop3D(rawPts, radialSegments);
  }

  const spec = input ?? {};
  const cx = Array.isArray(spec.center) ? Number(spec.center[0]) || 0 : Number(spec.offsetX) || 0;
  const cy = Array.isArray(spec.center)
    ? Number(spec.center[1]) || 0
    : typeof spec.y === 'number' && Number.isFinite(spec.y)
      ? spec.y
      : fallbackY;
  const cz = Array.isArray(spec.center) ? Number(spec.center[2]) || 0 : Number(spec.offsetZ) || 0;

  if (Array.isArray(spec.points) && spec.points.length > 0) {
    const rawPts = spec.points
      .map((item) => {
        if (item instanceof THREE.Vector3) return item.clone();
        if (Array.isArray(item)) {
          if (item.length >= 3) {
            return new THREE.Vector3(
              cx + (Number(item[0]) || 0),
              cy + (Number(item[1]) || 0),
              cz + (Number(item[2]) || 0)
            );
          }
          return new THREE.Vector3(cx + (Number(item[0]) || 0), cy, cz + (Number(item[1]) || 0));
        }
        const p = item as { x?: number; y?: number; z?: number };
        if (typeof p.z === 'number') {
          return new THREE.Vector3(
            cx + (Number(p.x) || 0),
            cy + (Number(p.y) || 0),
            cz + (Number(p.z) || 0)
          );
        }
        return new THREE.Vector3(cx + (Number(p.x) || 0), cy, cz + (Number(p.y) || 0));
      })
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
    return sampleClosedPointLoop3D(rawPts, radialSegments);
  }

  const baseR =
    typeof spec.radius === 'number' && Number.isFinite(spec.radius) ? Math.max(0.002, spec.radius) : 0.5;
  const rx = Math.max(0.002, Number(spec.rx ?? spec.radiusX ?? baseR) || baseR);
  const rz = Math.max(0.002, Number(spec.rz ?? spec.radiusZ ?? baseR) || baseR);
  const twistRad = ((Number(spec.twistDeg) || 0) * Math.PI) / 180;
  const tiltX = Number(spec.tiltX) || 0;
  const tiltZ = Number(spec.tiltZ) || 0;
  const euler = new THREE.Euler(tiltX, 0, tiltZ, 'XYZ');

  const ring: THREE.Vector3[] = [];
  const offset = new THREE.Vector3();
  for (let k = 0; k < radialSegments; k++) {
    const theta = (k / radialSegments) * Math.PI * 2 + twistRad;
    offset.set(Math.cos(theta) * rx, 0, -Math.sin(theta) * rz);
    if (tiltX !== 0 || tiltZ !== 0) offset.applyEuler(euler);
    ring.push(new THREE.Vector3(cx + offset.x, cy + offset.y, cz + offset.z));
  }
  return ring;
}

/**
 * Builds a smooth watertight BufferGeometry by lofting across 2+ cross-section profiles.
 * Automatically interpolates longitudinal spline rings, closes end caps, assigns clean UVs,
 * computes smooth vertex normals, and enforces outward manifold winding.
 */
export function buildLoftBufferGeometry(
  profiles: LoftProfileInput[],
  opts: LoftBuildOptions = {}
): THREE.BufferGeometry {
  const radialSegments = Math.max(6, Math.min(96, Math.round(opts.radialSegments ?? 24)));
  const closedCaps = opts.closedCaps !== false;
  const smoothSpline = opts.smoothSpline !== false;

  const safeProfiles: LoftProfileInput[] =
    Array.isArray(profiles) && profiles.length >= 2
      ? profiles
      : [
          { y: 0, rx: 0.45, rz: 0.45 },
          { y: 0.65, rx: 0.6, rz: 0.5 },
          { y: 1.3, rx: 0.28, rz: 0.28 },
        ];

  const baseRings = safeProfiles.map((prof, idx) =>
    normalizeLoftProfileRing(prof, idx * (1.2 / Math.max(1, safeProfiles.length - 1)), radialSegments)
  );

  // Longitudinal Catmull-Rom interpolation across rings when >= 3 profiles are supplied
  let rings = baseRings;
  const defaultSteps =
    baseRings.length >= 3 && smoothSpline ? Math.min(64, Math.max(baseRings.length * 3, 12)) : baseRings.length - 1;
  const segV = Math.max(
    baseRings.length - 1,
    Math.min(72, Math.round(opts.longitudinalSteps ?? defaultSteps))
  );

  if (smoothSpline && baseRings.length >= 3 && segV > baseRings.length - 1) {
    const curves: THREE.CatmullRomCurve3[] = [];
    for (let k = 0; k < radialSegments; k++) {
      const colPts = baseRings.map((ring) => ring[k]);
      curves.push(new THREE.CatmullRomCurve3(colPts, false, 'centripetal', 0.45));
    }
    rings = [];
    for (let j = 0; j <= segV; j++) {
      const t = j / segV;
      const ring: THREE.Vector3[] = [];
      for (let k = 0; k < radialSegments; k++) {
        ring.push(curves[k].getPoint(t));
      }
      rings.push(ring);
    }
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const ringCount = rings.length;
  const stride = radialSegments + 1;

  for (let j = 0; j < ringCount; j++) {
    const v = ringCount > 1 ? j / (ringCount - 1) : 0;
    const ring = rings[j];
    for (let k = 0; k <= radialSegments; k++) {
      const pt = ring[k % radialSegments];
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(k / radialSegments, v);
    }
  }

  for (let j = 0; j < ringCount - 1; j++) {
    for (let k = 0; k < radialSegments; k++) {
      const a = j * stride + k;
      const b = j * stride + (k + 1);
      const c = (j + 1) * stride + k;
      const d = (j + 1) * stride + (k + 1);
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const addCap = (ring: THREE.Vector3[], isTop: boolean) => {
    const center = new THREE.Vector3();
    ring.forEach((p) => center.add(p));
    center.divideScalar(ring.length);

    // Check max radius before emitting zero-area fan
    let maxR = 0;
    for (const p of ring) {
      maxR = Math.max(maxR, p.distanceTo(center));
    }
    if (maxR < 1e-4) return;

    const baseIdx = positions.length / 3;
    positions.push(center.x, center.y, center.z);
    uvs.push(0.5, 0.5);

    const xs = ring.map((p) => p.x - center.x);
    const zs = ring.map((p) => p.z - center.z);
    const invR = 0.48 / maxR;
    for (let k = 0; k < radialSegments; k++) {
      const p = ring[k];
      positions.push(p.x, p.y, p.z);
      uvs.push(0.5 + xs[k] * invR, 0.5 + zs[k] * invR);
    }

    for (let k = 0; k < radialSegments; k++) {
      const cur = baseIdx + 1 + k;
      const nxt = baseIdx + 1 + ((k + 1) % radialSegments);
      if (isTop) {
        indices.push(baseIdx, cur, nxt);
      } else {
        indices.push(baseIdx, nxt, cur);
      }
    }
  };

  if (closedCaps) {
    addCap(rings[0], false);
    addCap(rings[ringCount - 1], true);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  if (opts.groundToFloor) {
    centerAndGroundGeometry(geo);
  } else if (opts.center) {
    geo.center();
  }

  validateAndRepairMeshTopology(geo, { autoRepair: true, checkWinding: closedCaps });
  return geo;
}

export type ParametricSurfaceFn = (
  u: number,
  v: number
) => [number, number, number] | { x: number; y: number; z: number } | THREE.Vector3;

export interface ParametricSurfaceOptions {
  checkWinding?: boolean;
  center?: boolean;
  groundToFloor?: boolean;
}

/**
 * Generates an indexed BufferGeometry from any mathematical parametric surface f(u, v) -> [x, y, z]
 * for u in [0, 1], v in [0, 1], with automatic UV mapping, normals, and topology validation.
 */
export function buildParametricSurfaceGeometry(
  fnUV: ParametricSurfaceFn,
  segU = 32,
  segV = 24,
  opts: ParametricSurfaceOptions = {}
): THREE.BufferGeometry {
  const uSteps = Math.max(4, Math.min(128, Math.round(Number(segU) || 32)));
  const vSteps = Math.max(4, Math.min(128, Math.round(Number(segV) || 24)));

  const positions = new Float32Array((uSteps + 1) * (vSteps + 1) * 3);
  const uvs = new Float32Array((uSteps + 1) * (vSteps + 1) * 2);
  const indices: number[] = [];

  let pOff = 0;
  let uOff = 0;

  for (let iv = 0; iv <= vSteps; iv++) {
    const v = iv / vSteps;
    for (let iu = 0; iu <= uSteps; iu++) {
      const u = iu / uSteps;
      let x = 0;
      let y = 0;
      let z = 0;
      try {
        const res = fnUV(u, v);
        if (res instanceof THREE.Vector3) {
          x = res.x;
          y = res.y;
          z = res.z;
        } else if (Array.isArray(res)) {
          x = Number(res[0]);
          y = Number(res[1]);
          z = Number(res[2]);
        } else if (res && typeof res === 'object') {
          x = Number(res.x);
          y = Number(res.y);
          z = Number(res.z);
        }
      } catch {
        x = 0;
        y = 0;
        z = 0;
      }

      positions[pOff++] = Number.isFinite(x) ? x : 0;
      positions[pOff++] = Number.isFinite(y) ? y : 0;
      positions[pOff++] = Number.isFinite(z) ? z : 0;
      uvs[uOff++] = u;
      uvs[uOff++] = v;
    }
  }

  const stride = uSteps + 1;
  for (let iv = 0; iv < vSteps; iv++) {
    for (let iu = 0; iu < uSteps; iu++) {
      const a = iv * stride + iu;
      const b = iv * stride + (iu + 1);
      const c = (iv + 1) * stride + iu;
      const d = (iv + 1) * stride + (iu + 1);
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  if (opts.groundToFloor) {
    centerAndGroundGeometry(geo);
  } else if (opts.center) {
    geo.center();
  }

  validateAndRepairMeshTopology(geo, {
    autoRepair: true,
    checkWinding: opts.checkWinding !== false,
  });
  return geo;
}

