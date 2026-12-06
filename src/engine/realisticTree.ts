import * as THREE from 'three';

/**
 * High-detail procedural botanical tree builder ("Pohon Ek Realistis HD").
 *
 * Geometry budget (fast even on software WebGL via merging & instancing):
 *  - 1 merged BufferGeometry for flared trunk, 7 gnarled surface roots, 6 primary boughs,
 *    ~20 secondary limbs, and ~64 tertiary twigs (variable-radius Frenet tubes + organic noise).
 *  - 1 InstancedMesh of curved 3-card volumetric leaf-sprig clusters (~780 instances * 11 leaves ≈ 8,500+ leaves)
 *    with alphaTest cutout, radial ambient-occlusion & sunlit crown color grading, and dappled shadows.
 *  - Subtle root-collar micro-detail: mossy mound, weathered stones, instanced grass tufts & fallen leaves.
 */

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number, octaves = 4): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += smoothNoise2(x * freq, y * freq) * amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return v;
}

interface BarkTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

interface LeafTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

let cachedBarkSet: BarkTextureSet | null = null;
let cachedLeafSet: LeafTextureSet | null = null;

function getBarkTextureSet(maxAnisotropy: number): BarkTextureSet {
  if (cachedBarkSet) return cachedBarkSet;

  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Seamless periodic angular distortion for deep meandering vertical oak-bark furrows
      const angleX = u * Math.PI * 2;
      const angleY = v * Math.PI * 2;
      const nx = Math.cos(angleX) * 2.4 + 4.1;
      const nz = Math.sin(angleX) * 2.4 + 4.1;
      const ny = v * 5.5;

      const warp = Math.sin(angleY * 2 + fbm2(nx, ny, 3) * 3.8) * 0.45;
      const ridge1 = Math.abs(Math.sin((u * 14 + warp) * Math.PI));
      const ridge2 = Math.abs(Math.sin((u * 29 - warp * 1.4 + fbm2(nz, ny * 1.7, 2)) * Math.PI));
      const fine = fbm2(u * 36 + 11.3, v * 18 + 3.7, 4);
      const cracks = Math.pow(Math.min(1, ridge1 * 0.72 + ridge2 * 0.28), 0.75);

      // Subtle horizontal bark plate cross-cracks
      const plateCrack = Math.abs(Math.sin((v * 11 + fine * 0.65) * Math.PI));
      const plateMask = plateCrack < 0.08 ? 0.55 : 1.0;

      const height = Math.max(0, Math.min(1, (cracks * 0.72 + fine * 0.28) * plateMask));

      // Lichen / subtle moss tint in mid crevices
      const mossPatch = fbm2(u * 10 + 5.2, v * 10 + 8.9, 3);
      const isMoss = mossPatch > 0.67 && height > 0.25 && height < 0.65 ? (mossPatch - 0.67) * 2.4 : 0;

      // Rich weathered oak bark palette (deep dark espresso crevices -> warm greyish-brown plates)
      const baseR = 30 + height * 68 + (fine - 0.5) * 16;
      const baseG = 23 + height * 54 + (fine - 0.5) * 12;
      const baseB = 17 + height * 40 + (fine - 0.5) * 10;

      const r = Math.max(0, Math.min(255, Math.round(baseR * (1 - isMoss) + 64 * isMoss)));
      const g = Math.max(0, Math.min(255, Math.round(baseG * (1 - isMoss) + 86 * isMoss)));
      const b = Math.max(0, Math.min(255, Math.round(baseB * (1 - isMoss) + 46 * isMoss)));

      const idx = (y * size + x) * 4;
      cImg.data[idx] = r;
      cImg.data[idx + 1] = g;
      cImg.data[idx + 2] = b;
      cImg.data[idx + 3] = 255;

      const bh = Math.max(0, Math.min(255, Math.round(height * 255)));
      bImg.data[idx] = bh;
      bImg.data[idx + 1] = bh;
      bImg.data[idx + 2] = bh;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, maxAnisotropy);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = Math.min(8, maxAnisotropy);
  bumpMap.needsUpdate = true;

  cachedBarkSet = { map, bumpMap };
  return cachedBarkSet;
}

/**
 * Draws a single detailed botanical broadleaf (oak-like subtly lobed/serrated leaf)
 * onto both the albedo and bump canvases.
 */
function paintDetailedLeaf(
  cCtx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  length: number,
  width: number,
  angle: number,
  shadeOffset: number
) {
  const drawOutline = (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    // Right serrated/lobed edge from petiole base (0,0) to tip (length, 0)
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const env = Math.sin(Math.pow(t, 0.78) * Math.PI);
      const lobe = 1 + Math.sin(t * Math.PI * 5.0) * 0.16 * (1 - t * 0.35);
      const x = t * length;
      const y = env * width * 0.5 * lobe;
      ctx.lineTo(x, y);
    }
    // Left serrated/lobed edge back from tip to base
    for (let i = steps - 1; i >= 0; i--) {
      const t = i / steps;
      const env = Math.sin(Math.pow(t, 0.78) * Math.PI);
      const lobe = 1 + Math.sin(t * Math.PI * 5.0) * 0.16 * (1 - t * 0.35);
      const x = t * length;
      const y = -env * width * 0.5 * lobe;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  // --- Albedo Canvas (neutral-bright white-green so InstancedMesh instanceColor tints richly) ---
  cCtx.save();
  cCtx.translate(cx, cy);
  cCtx.rotate(angle);

  // Subtle drop-shadow under overlapping leaves inside the sprig for depth
  cCtx.shadowColor = 'rgba(8, 22, 10, 0.42)';
  cCtx.shadowBlur = 7;
  cCtx.shadowOffsetX = 2;
  cCtx.shadowOffsetY = 3;

  const grad = cCtx.createLinearGradient(0, -width * 0.3, length, width * 0.3);
  const b0 = Math.max(135, Math.min(235, Math.round(168 + shadeOffset * 38)));
  const b1 = Math.max(165, Math.min(252, Math.round(215 + shadeOffset * 30)));
  const b2 = Math.max(185, Math.min(255, Math.round(238 + shadeOffset * 18)));
  grad.addColorStop(0, `rgb(${Math.round(b0 * 0.78)}, ${b0}, ${Math.round(b0 * 0.72)})`);
  grad.addColorStop(0.58, `rgb(${Math.round(b1 * 0.86)}, ${b1}, ${Math.round(b1 * 0.74)})`);
  grad.addColorStop(1, `rgb(${Math.round(b2 * 0.94)}, ${b2}, ${Math.round(b2 * 0.76)})`);

  drawOutline(cCtx);
  cCtx.fillStyle = grad;
  cCtx.fill();

  // Disable shadow for crisp edge & veins
  cCtx.shadowColor = 'transparent';
  cCtx.strokeStyle = `rgba(${Math.round(b0 * 0.55)}, ${Math.round(b0 * 0.75)}, ${Math.round(b0 * 0.48)}, 0.75)`;
  cCtx.lineWidth = 1.6;
  cCtx.stroke();

  // Half-leaf subtle specular fold shading
  cCtx.save();
  drawOutline(cCtx);
  cCtx.clip();
  cCtx.fillStyle = 'rgba(255, 255, 235, 0.08)';
  cCtx.fillRect(0, -width, length, width);
  cCtx.fillStyle = 'rgba(12, 32, 12, 0.09)';
  cCtx.fillRect(0, 0, length, width);

  // Midrib vein
  cCtx.strokeStyle = 'rgba(225, 240, 185, 0.58)';
  cCtx.lineWidth = Math.max(1.2, width * 0.042);
  cCtx.beginPath();
  cCtx.moveTo(-4, 0);
  cCtx.lineTo(length * 0.92, 0);
  cCtx.stroke();

  // Lateral veins
  cCtx.strokeStyle = 'rgba(220, 238, 178, 0.36)';
  cCtx.lineWidth = Math.max(0.8, width * 0.022);
  for (let i = 1; i <= 5; i++) {
    const t = 0.14 + i * 0.14;
    const vx = t * length;
    const span = Math.sin(t * Math.PI) * width * 0.44;
    cCtx.beginPath();
    cCtx.moveTo(vx, 0);
    cCtx.quadraticCurveTo(vx + length * 0.05, span * 0.5, vx + length * 0.11, span);
    cCtx.moveTo(vx, 0);
    cCtx.quadraticCurveTo(vx + length * 0.05, -span * 0.5, vx + length * 0.11, -span);
    cCtx.stroke();
  }
  cCtx.restore();
  cCtx.restore();

  // --- Bump Canvas ---
  bCtx.save();
  bCtx.translate(cx, cy);
  bCtx.rotate(angle);
  drawOutline(bCtx);
  const bGrad = bCtx.createLinearGradient(0, -width * 0.5, 0, width * 0.5);
  bGrad.addColorStop(0, 'rgb(115,115,115)');
  bGrad.addColorStop(0.5, 'rgb(195,195,195)');
  bGrad.addColorStop(1, 'rgb(115,115,115)');
  bCtx.fillStyle = bGrad;
  bCtx.fill();
  bCtx.strokeStyle = 'rgb(240,240,240)';
  bCtx.lineWidth = 2;
  bCtx.beginPath();
  bCtx.moveTo(0, 0);
  bCtx.lineTo(length * 0.9, 0);
  bCtx.stroke();
  bCtx.restore();
}

function getLeafSprigTextureSet(maxAnisotropy: number): LeafTextureSet {
  if (cachedLeafSet) return cachedLeafSet;

  const size = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.clearRect(0, 0, size, size);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  // Subtle woody twig stems branching inside the sprig
  cCtx.strokeStyle = '#5c4632';
  cCtx.lineCap = 'round';
  cCtx.lineWidth = 5;
  cCtx.beginPath();
  cCtx.moveTo(256, 468);
  cCtx.quadraticCurveTo(250, 310, 258, 128);
  cCtx.stroke();

  cCtx.lineWidth = 3.2;
  const subStems: Array<[number, number, number, number]> = [
    [254, 360, 145, 290],
    [254, 345, 368, 285],
    [253, 255, 138, 175],
    [256, 248, 372, 168],
  ];
  subStems.forEach(([x1, y1, x2, y2]) => {
    cCtx.beginPath();
    cCtx.moveTo(x1, y1);
    cCtx.lineTo(x2, y2);
    cCtx.stroke();
  });

  // 13 rich overlapping leaves forming a dense, airy, organic botanical sprig
  const leaves: Array<{ x: number; y: number; len: number; w: number; ang: number; shade: number }> = [
    // Back/darker layer
    { x: 245, y: 382, len: 142, w: 80, ang: Math.PI * 0.78, shade: -0.45 },
    { x: 268, y: 378, len: 142, w: 80, ang: Math.PI * 0.22, shade: -0.4 },
    { x: 196, y: 325, len: 150, w: 84, ang: Math.PI * 0.92, shade: -0.28 },
    { x: 316, y: 318, len: 150, w: 84, ang: Math.PI * 0.08, shade: -0.22 },
    { x: 248, y: 295, len: 146, w: 82, ang: -Math.PI * 0.85, shade: -0.15 },
    { x: 266, y: 290, len: 146, w: 82, ang: -Math.PI * 0.15, shade: -0.1 },
    // Mid vibrant layer
    { x: 185, y: 235, len: 152, w: 86, ang: -Math.PI * 0.78, shade: 0.08 },
    { x: 326, y: 232, len: 152, w: 86, ang: -Math.PI * 0.22, shade: 0.12 },
    { x: 245, y: 215, len: 148, w: 84, ang: -Math.PI * 0.62, shade: 0.22 },
    { x: 270, y: 212, len: 148, w: 84, ang: -Math.PI * 0.38, shade: 0.26 },
    // Sunlit front crown tips
    { x: 225, y: 158, len: 132, w: 74, ang: -Math.PI * 0.68, shade: 0.38 },
    { x: 288, y: 156, len: 132, w: 74, ang: -Math.PI * 0.32, shade: 0.42 },
    { x: 256, y: 154, len: 144, w: 80, ang: -Math.PI * 0.5, shade: 0.55 },
  ];

  leaves.forEach((l) => {
    paintDetailedLeaf(cCtx, bCtx, l.x, l.y, l.len, l.w, l.ang, l.shade);
  });

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, maxAnisotropy);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.anisotropy = Math.min(8, maxAnisotropy);
  bumpMap.needsUpdate = true;

  cachedLeafSet = { map, bumpMap };
  return cachedLeafSet;
}

/**
 * Custom variable-radius lofted tube along a CatmullRomCurve3 with optional root buttress
 * fluting and gnarled bark vertex displacement.
 */
function buildTaperedBranchGeometry(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegments: number,
  radialSegments: number,
  options?: {
    rootFlare?: number;
    fluteCount?: number;
    gnarl?: number;
    uvRepeatY?: number;
    uvRepeatX?: number;
    seedOffset?: number;
  }
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const rootFlare = options?.rootFlare ?? 0;
  const fluteCount = options?.fluteCount ?? 6;
  const gnarl = options?.gnarl ?? 0.06;
  const uvRepeatY = options?.uvRepeatY ?? Math.max(1, curve.getLength() * 0.85);
  const uvRepeatX = options?.uvRepeatX ?? Math.max(1, Math.round(rStart * 6));
  const seedOff = options?.seedOffset ?? 0;

  const vertCount = (tubularSegments + 1) * (radialSegments + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();

  let pIdx = 0;
  let uvIdx = 0;

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);

    // Natural concave taper (thicker base, slender graceful tips)
    const baseR = rStart * Math.pow(1 - t, 0.82) + rEnd * (1 - Math.pow(1 - t, 0.82));
    // Extra buttress flare near t = 0
    const flareEnv = rootFlare > 0 ? Math.pow(Math.max(0, 1 - t * 2.8), 2.2) : 0;

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const flute =
        flareEnv > 0
          ? 1 + flareEnv * rootFlare * (0.55 + 0.45 * Math.cos(theta * fluteCount + Math.sin(t * 9) * 0.6))
          : 1;
      const barkBump =
        1 +
        gnarl *
          (Math.sin(theta * 3 + t * 11 + seedOff) * 0.55 +
            Math.cos(theta * 5 - t * 17 + seedOff * 1.7) * 0.45);

      const r = Math.max(0.004, baseR * flute * barkBump);

      positions[pIdx++] = P.x + r * (cosT * N.x + sinT * B.x);
      positions[pIdx++] = P.y + r * (cosT * N.y + sinT * B.y);
      positions[pIdx++] = P.z + r * (cosT * N.z + sinT * B.z);

      uvs[uvIdx++] = v * uvRepeatX;
      uvs[uvIdx++] = t * uvRepeatY;
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = (i + 1) * (radialSegments + 1) + j;
      const c = (i + 1) * (radialSegments + 1) + (j + 1);
      const d = i * (radialSegments + 1) + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Lightweight merger for indexed BufferGeometries sharing position/normal/uv attributes.
 */
function mergeSimpleGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const idx = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geos) {
    const pAttr = g.attributes.position as THREE.BufferAttribute;
    const nAttr = g.attributes.normal as THREE.BufferAttribute;
    const uAttr = g.attributes.uv as THREE.BufferAttribute;
    const count = pAttr.count;

    pos.set(pAttr.array as Float32Array, vOffset * 3);
    norm.set(nAttr.array as Float32Array, vOffset * 3);
    uv.set(uAttr.array as Float32Array, vOffset * 2);

    if (g.index) {
      const gi = g.index.array;
      for (let k = 0; k < gi.length; k++) {
        idx[iOffset++] = gi[k] + vOffset;
      }
    } else {
      for (let k = 0; k < count; k++) {
        idx[iOffset++] = vOffset + k;
      }
    }
    vOffset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

/**
 * Creates a volumetric 3-card gently curved botanical leaf-cluster geometry
 * so every instanced canopy cluster looks full and organic from every angle.
 */
function createCurvedLeafClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cardConfigs: Array<{ ry: number; rx: number; rz: number; yOff: number; scale: number }> = [
    { ry: 0, rx: 0.34, rz: 0.08, yOff: 0, scale: 1.0 },
    { ry: (Math.PI * 2) / 3, rx: 0.42, rz: -0.1, yOff: 0.03, scale: 0.94 },
    { ry: (Math.PI * 4) / 3, rx: 0.36, rz: 0.12, yOff: -0.02, scale: 0.9 },
  ];

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const t = new THREE.Vector3();

  for (const cfg of cardConfigs) {
    const plane = new THREE.PlaneGeometry(0.62, 0.62, 2, 2);
    const pAttr = plane.attributes.position as THREE.BufferAttribute;
    // Gently arch/cup the leaf card outward for natural organic volume
    for (let i = 0; i < pAttr.count; i++) {
      const px = pAttr.getX(i);
      const py = pAttr.getY(i);
      const arch = -(px * px + py * py) * 0.45 + 0.04;
      pAttr.setZ(i, arch);
    }
    e.set(cfg.rx, cfg.ry, cfg.rz);
    q.setFromEuler(e);
    s.set(cfg.scale, cfg.scale, cfg.scale);
    t.set(0, cfg.yOff, 0);
    m.compose(t, q, s);
    plane.applyMatrix4(m);
    plane.computeVertexNormals();

    // Soften normals slightly upward/outward like real translucent foliage canopy
    const nAttr = plane.attributes.normal as THREE.BufferAttribute;
    const tmpN = new THREE.Vector3();
    for (let i = 0; i < nAttr.count; i++) {
      tmpN.set(nAttr.getX(i), nAttr.getY(i) + 0.55, nAttr.getZ(i)).normalize();
      nAttr.setXYZ(i, tmpN.x, tmpN.y, tmpN.z);
    }
    parts.push(plane);
  }

  return mergeSimpleGeometries(parts);
}

/**
 * Builds the ultra-detailed realistic oak/broadleaf tree group (~5.4m tall, ~4.8m wide canopy).
 */
export function buildRealisticTreeHD(
  maxAnisotropy = 4,
  isSoftwareGl = false
): THREE.Group {
  const rng = createRng(774129);
  const group = new THREE.Group();
  group.name = 'realistic_tree_hd_root';
  group.userData.isRealisticTreeHD = true;

  const barkTex = getBarkTextureSet(maxAnisotropy);
  const leafTex = getLeafSprigTextureSet(maxAnisotropy);

  const barkMat = new THREE.MeshStandardMaterial({
    color: '#c9bba8',
    map: barkTex.map,
    bumpMap: barkTex.bumpMap,
    bumpScale: 0.085,
    roughness: 0.94,
    metalness: 0.02,
  });
  barkMat.userData.opaqueTexture = true;

  const leafMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: leafTex.map,
    bumpMap: leafTex.bumpMap,
    bumpScale: 0.018,
    alphaTest: 0.42,
    transparent: false,
    roughness: 0.62,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  leafMat.userData.preserveDoubleSide = true;
  leafMat.userData.opaqueTexture = true;

  const barkGeos: THREE.BufferGeometry[] = [];
  const twigAnchors: Array<{ pos: THREE.Vector3; dir: THREE.Vector3; radius: number }> = [];

  // 1. Main Trunk (organic S-curve with flared buttress root collar)
  const trunkPts = [
    new THREE.Vector3(0, -0.06, 0),
    new THREE.Vector3(0.04, 0.58, -0.03),
    new THREE.Vector3(-0.07, 1.32, 0.05),
    new THREE.Vector3(0.05, 1.98, -0.02),
    new THREE.Vector3(0.02, 2.52, 0.01),
  ];
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts, false, 'centripetal', 0.5);
  barkGeos.push(
    buildTaperedBranchGeometry(trunkPts, 0.34, 0.145, 18, 14, {
      rootFlare: 0.68,
      fluteCount: 7,
      gnarl: 0.085,
      uvRepeatX: 3,
      uvRepeatY: 2.6,
      seedOffset: 1.2,
    })
  );

  // 2. 7 Gnarled Exposed Surface Roots undulating outward into the soil
  const rootCount = 7;
  for (let i = 0; i < rootCount; i++) {
    const ang = (i / rootCount) * Math.PI * 2 + (rng() - 0.5) * 0.36;
    const reach = 0.88 + rng() * 0.62;
    const archH = 0.16 + rng() * 0.14;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const sideX = -dz;
    const sideZ = dx;
    const wiggle = (rng() - 0.5) * 0.28;

    const rPts = [
      new THREE.Vector3(dx * 0.16, 0.38 + rng() * 0.12, dz * 0.16),
      new THREE.Vector3(dx * reach * 0.42 + sideX * wiggle * 0.5, archH, dz * reach * 0.42 + sideZ * wiggle * 0.5),
      new THREE.Vector3(dx * reach * 0.78 + sideX * wiggle, 0.05 + rng() * 0.04, dz * reach * 0.78 + sideZ * wiggle),
      new THREE.Vector3(dx * reach * 1.08 + sideX * wiggle * 1.2, -0.08, dz * reach * 1.08 + sideZ * wiggle * 1.2),
    ];
    barkGeos.push(
      buildTaperedBranchGeometry(rPts, 0.145 + rng() * 0.04, 0.026, 9, 7, {
        gnarl: 0.11,
        uvRepeatX: 1,
        uvRepeatY: 1.4,
        seedOffset: i * 2.3,
      })
    );

    // Secondary forked rootlet on 4 of the roots
    if (i % 2 === 0) {
      const subAng = ang + (rng() > 0.5 ? 0.52 : -0.52);
      const sdx = Math.cos(subAng);
      const sdz = Math.sin(subAng);
      const sBase = rPts[1];
      barkGeos.push(
        buildTaperedBranchGeometry(
          [
            sBase.clone(),
            new THREE.Vector3(sBase.x + sdx * 0.32, 0.06, sBase.z + sdz * 0.32),
            new THREE.Vector3(sBase.x + sdx * 0.62, -0.06, sBase.z + sdz * 0.62),
          ],
          0.072,
          0.016,
          6,
          6,
          { gnarl: 0.1, seedOffset: i * 4.1 }
        )
      );
    }
  }

  // 3. Central leader continuation (gives stately tall oak dome)
  const leaderPts = [
    trunkCurve.getPointAt(0.95),
    new THREE.Vector3(-0.12, 3.18, 0.09),
    new THREE.Vector3(0.08, 3.92, -0.08),
    new THREE.Vector3(-0.04, 4.55, 0.04),
  ];
  barkGeos.push(
    buildTaperedBranchGeometry(leaderPts, 0.14, 0.032, 10, 9, {
      gnarl: 0.07,
      uvRepeatX: 2,
      uvRepeatY: 2.0,
      seedOffset: 9.4,
    })
  );
  twigAnchors.push({
    pos: leaderPts[3].clone(),
    dir: new THREE.Vector3(0, 1, 0),
    radius: 0.68,
  });

  // 4. Primary Boughs (7 major limbs with golden-angle phyllotaxis)
  const boughCount = 7;
  const goldenAngle = 2.39996323;
  for (let b = 0; b < boughCount; b++) {
    const isUpper = b >= 5;
    const tTrunk = isUpper ? 0.88 + (b - 5) * 0.06 : 0.64 + b * 0.072;
    const origin = isUpper
      ? new THREE.CatmullRomCurve3(leaderPts).getPointAt(0.38 + (b - 5) * 0.25)
      : trunkCurve.getPointAt(Math.min(0.98, tTrunk));

    const azim = b * goldenAngle + (rng() - 0.5) * 0.35;
    const elev = isUpper ? 0.72 + rng() * 0.26 : 0.42 + rng() * 0.34;
    const len = isUpper ? 1.45 + rng() * 0.35 : 1.95 + rng() * 0.55;

    const dir = new THREE.Vector3(
      Math.cos(azim) * Math.cos(elev),
      Math.sin(elev),
      Math.sin(azim) * Math.cos(elev)
    ).normalize();
    const side = new THREE.Vector3(-Math.sin(azim), 0, Math.cos(azim));

    const p0 = origin.clone();
    const p1 = p0
      .clone()
      .addScaledVector(dir, len * 0.36)
      .addScaledVector(side, (rng() - 0.5) * 0.24);
    p1.y += (rng() - 0.3) * 0.12;

    const p2 = p0
      .clone()
      .addScaledVector(dir, len * 0.72)
      .addScaledVector(side, (rng() - 0.5) * 0.34);
    p2.y += 0.12 + rng() * 0.16; // gentle phototropic lift

    const p3 = p0
      .clone()
      .addScaledVector(dir, len)
      .addScaledVector(side, (rng() - 0.5) * 0.28);
    p3.y += 0.28 + rng() * 0.22;

    const rBase = isUpper ? 0.088 : 0.118 - b * 0.006;
    const rTip = 0.026;
    const bPts = [p0, p1, p2, p3];
    const bCurve = new THREE.CatmullRomCurve3(bPts, false, 'centripetal', 0.5);

    barkGeos.push(
      buildTaperedBranchGeometry(bPts, rBase, rTip, 10, 8, {
        gnarl: 0.075,
        uvRepeatX: 1,
        uvRepeatY: 2.1,
        seedOffset: b * 3.7,
      })
    );
    twigAnchors.push({ pos: p3.clone(), dir: dir.clone(), radius: 0.62 });

    // 5. Secondary Limbs (3 per primary bough -> 21 secondary limbs)
    const secCount = 3;
    for (let s = 0; s < secCount; s++) {
      const ts = 0.36 + s * 0.25 + (rng() - 0.5) * 0.06;
      const sOrig = bCurve.getPointAt(Math.min(0.92, ts));
      const sSideSign = s % 2 === 0 ? 1 : -1;
      const sAzim = azim + sSideSign * (0.55 + rng() * 0.48);
      const sElev = 0.32 + rng() * 0.52;
      const sLen = (0.82 + rng() * 0.42) * (1 - ts * 0.28);

      const sDir = new THREE.Vector3(
        Math.cos(sAzim) * Math.cos(sElev),
        Math.sin(sElev),
        Math.sin(sAzim) * Math.cos(sElev)
      ).normalize();

      const sp1 = sOrig.clone().addScaledVector(sDir, sLen * 0.52);
      sp1.y += (rng() - 0.25) * 0.1;
      const sp2 = sOrig.clone().addScaledVector(sDir, sLen);
      sp2.y += 0.14 + rng() * 0.16;

      const sPts = [sOrig, sp1, sp2];
      const sr0 = Math.max(0.024, rBase * (1 - ts * 0.55) * 0.72);
      barkGeos.push(
        buildTaperedBranchGeometry(sPts, sr0, 0.013, 6, 6, {
          gnarl: 0.06,
          uvRepeatX: 1,
          uvRepeatY: 1.3,
          seedOffset: b * 11 + s * 2.9,
        })
      );
      twigAnchors.push({ pos: sp2.clone(), dir: sDir.clone(), radius: 0.54 });

      // 6. Tertiary Twigs (3 fine shoots per secondary limb -> ~63 twigs)
      const twigCount = 3;
      const sCurve = new THREE.CatmullRomCurve3(sPts);
      for (let tw = 0; tw < twigCount; tw++) {
        const tt = 0.42 + tw * 0.26;
        const twOrig = sCurve.getPointAt(Math.min(0.96, tt));
        const twAzim = sAzim + (tw - 1) * (0.68 + rng() * 0.35);
        const twElev = 0.25 + rng() * 0.65;
        const twLen = 0.38 + rng() * 0.28;
        const twDir = new THREE.Vector3(
          Math.cos(twAzim) * Math.cos(twElev),
          Math.sin(twElev),
          Math.sin(twAzim) * Math.cos(twElev)
        ).normalize();
        const twMid = twOrig.clone().addScaledVector(twDir, twLen * 0.5);
        const twEnd = twOrig.clone().addScaledVector(twDir, twLen);
        twEnd.y += 0.06;

        barkGeos.push(
          buildTaperedBranchGeometry([twOrig, twMid, twEnd], sr0 * 0.42, 0.006, 4, 5, {
            gnarl: 0.04,
            seedOffset: b * 31 + s * 7 + tw,
          })
        );
        twigAnchors.push({ pos: twEnd.clone(), dir: twDir.clone(), radius: 0.44 });
      }
    }
  }

  // Merge entire branching skeleton into 1 mesh (1 draw call!)
  const mergedBarkGeo = mergeSimpleGeometries(barkGeos);
  const trunkMesh = new THREE.Mesh(mergedBarkGeo, barkMat);
  trunkMesh.name = 'tree_bark_skeleton';
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  // 7. High-Density Volumetric Canopy Foliage via InstancedMesh (1 draw call!)
  const clusterGeo = createCurvedLeafClusterGeometry();
  const clustersPerAnchor = isSoftwareGl ? 6 : 9;
  const transforms: Array<{ pos: THREE.Vector3; rot: THREE.Euler; scale: number; shade: number }> = [];

  // Compute approximate canopy center for realistic radial ambient occlusion + sunlit crown grading
  const canopyCenter = new THREE.Vector3(0, 3.55, 0);

  for (const anchor of twigAnchors) {
    for (let c = 0; c < clustersPerAnchor; c++) {
      // Spherical shell jitter biased slightly outward & upward around twig tips
      const u = rng();
      const v = rng();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const rad = anchor.radius * (0.28 + Math.pow(rng(), 0.62) * 0.92);

      const px = anchor.pos.x + Math.sin(phi) * Math.cos(theta) * rad;
      const py = anchor.pos.y + Math.cos(phi) * rad * 0.72 + 0.08;
      const pz = anchor.pos.z + Math.sin(phi) * Math.sin(theta) * rad;

      // Keep lower trunk interior airy so dark gnarled boughs peek through
      if (py < 2.25) continue;

      const distFromCenter = Math.hypot(px - canopyCenter.x, (py - canopyCenter.y) * 1.15, pz - canopyCenter.z);
      const heightFactor = Math.max(0, Math.min(1, (py - 2.3) / 2.9));
      const radialFactor = Math.max(0, Math.min(1, distFromCenter / 2.5));
      const shade = Math.max(0, Math.min(1, heightFactor * 0.65 + radialFactor * 0.35 + (rng() - 0.5) * 0.18));

      const scale = (0.68 + rng() * 0.62) * (1.06 - heightFactor * 0.16);
      const rot = new THREE.Euler(
        (rng() - 0.5) * 1.25,
        rng() * Math.PI * 2,
        (rng() - 0.5) * 1.25
      );
      transforms.push({ pos: new THREE.Vector3(px, py, pz), rot, scale, shade });
    }
  }

  const foliageInst = new THREE.InstancedMesh(clusterGeo, leafMat, transforms.length);
  foliageInst.name = 'tree_canopy_foliage';
  foliageInst.castShadow = true;
  foliageInst.receiveShadow = true;
  foliageInst.userData.isTreeFoliage = true;
  foliageInst.userData.preserveDoubleSide = true;

  const dummy = new THREE.Object3D();
  const deepShadowCol = new THREE.Color('#1a3d1c');
  const midLushCol = new THREE.Color('#346e2b');
  const sunlitTipCol = new THREE.Color('#6ca83b');
  const goldenAccentCol = new THREE.Color('#95a638');
  const instColor = new THREE.Color();

  for (let i = 0; i < transforms.length; i++) {
    const tf = transforms[i];
    dummy.position.copy(tf.pos);
    dummy.rotation.copy(tf.rot);
    dummy.scale.setScalar(tf.scale);
    dummy.updateMatrix();
    foliageInst.setMatrixAt(i, dummy.matrix);

    if (tf.shade < 0.5) {
      instColor.copy(deepShadowCol).lerp(midLushCol, tf.shade * 2);
    } else {
      instColor.copy(midLushCol).lerp(sunlitTipCol, (tf.shade - 0.5) * 2);
    }
    // Occasional sunlit olive-gold leaf clusters for natural imperfection
    if (rng() < 0.065 && tf.shade > 0.52) {
      instColor.lerp(goldenAccentCol, 0.55);
    }
    foliageInst.setColorAt(i, instColor);
  }
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  group.add(foliageInst);

  // 8. Ground Root-Collar Micro-Detail (low mossy soil mound + weathered stones + grass tufts + fallen leaves)
  const moundGeo = new THREE.CylinderGeometry(0.45, 1.38, 0.22, 24, 3);
  const mPos = moundGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < mPos.count; i++) {
    const mx = mPos.getX(i);
    const my = mPos.getY(i);
    const mz = mPos.getZ(i);
    const r = Math.hypot(mx, mz);
    if (my > -0.09) {
      const dome = Math.max(0, 1 - (r / 1.42) * (r / 1.42));
      const bump = (smoothNoise2(mx * 3.1 + 2, mz * 3.1 + 5) - 0.5) * 0.07;
      mPos.setY(i, -0.1 + dome * 0.24 + bump * dome);
    }
  }
  moundGeo.computeVertexNormals();
  const moundMat = new THREE.MeshStandardMaterial({
    color: '#3c3a2b',
    roughness: 0.96,
    metalness: 0.0,
  });
  const mound = new THREE.Mesh(moundGeo, moundMat);
  mound.name = 'tree_moss_mound';
  mound.position.y = 0.09;
  mound.receiveShadow = true;
  group.add(mound);

  // Mossy stones tucked between root buttresses
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#6b7068',
    roughness: 0.88,
    metalness: 0.04,
  });
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.45 + (rng() - 0.5) * 0.3;
    const dist = 0.56 + rng() * 0.52;
    const sGeo = new THREE.DodecahedronGeometry(0.11 + rng() * 0.09, 1);
    const sp = sGeo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < sp.count; k++) {
      const n = 0.82 + hash2(k * 1.7 + i, i * 3.1) * 0.34;
      sp.setXYZ(k, sp.getX(k) * n * 1.25, sp.getY(k) * n * 0.65, sp.getZ(k) * n);
    }
    sGeo.computeVertexNormals();
    const stone = new THREE.Mesh(sGeo, stoneMat);
    stone.position.set(Math.cos(ang) * dist, 0.06, Math.sin(ang) * dist);
    stone.rotation.set((rng() - 0.5) * 0.4, rng() * Math.PI * 2, (rng() - 0.5) * 0.4);
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }

  // Instanced wild grass blades around root collar (1 draw call)
  const grassCount = isSoftwareGl ? 56 : 96;
  const bladeGeo = new THREE.ConeGeometry(0.018, 0.24, 3);
  bladeGeo.translate(0, 0.12, 0);
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.82,
    metalness: 0.0,
  });
  const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
  grassInst.name = 'tree_root_grass';
  grassInst.receiveShadow = true;
  const gColA = new THREE.Color('#2d5222');
  const gColB = new THREE.Color('#5a8432');
  for (let i = 0; i < grassCount; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = 0.38 + rng() * 0.86;
    dummy.position.set(Math.cos(ang) * dist, 0.03 + Math.max(0, 1 - dist / 1.3) * 0.09, Math.sin(ang) * dist);
    dummy.rotation.set((rng() - 0.5) * 0.55, rng() * Math.PI * 2, (rng() - 0.5) * 0.55);
    dummy.scale.set(0.8 + rng() * 0.5, 0.65 + rng() * 0.95, 0.8 + rng() * 0.5);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    instColor.copy(gColA).lerp(gColB, rng());
    grassInst.setColorAt(i, instColor);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);

  // Instanced scattered fallen leaves on the ground collar (1 draw call)
  const fallenCount = isSoftwareGl ? 24 : 42;
  const fallenGeo = new THREE.PlaneGeometry(0.09, 0.055);
  fallenGeo.rotateX(-Math.PI / 2);
  const fallenMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  fallenMat.userData.preserveDoubleSide = true;
  const fallenInst = new THREE.InstancedMesh(fallenGeo, fallenMat, fallenCount);
  fallenInst.name = 'tree_fallen_leaves';
  fallenInst.receiveShadow = true;
  const fPalette = [
    new THREE.Color('#8c6239'),
    new THREE.Color('#a67c37'),
    new THREE.Color('#6b7a2f'),
    new THREE.Color('#7a4b2a'),
  ];
  for (let i = 0; i < fallenCount; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = 0.42 + rng() * 0.96;
    const h = 0.02 + Math.max(0, 1 - (dist / 1.42) * (dist / 1.42)) * 0.21;
    dummy.position.set(Math.cos(ang) * dist, h, Math.sin(ang) * dist);
    dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
    dummy.scale.setScalar(0.75 + rng() * 0.75);
    dummy.updateMatrix();
    fallenInst.setMatrixAt(i, dummy.matrix);
    fallenInst.setColorAt(i, fPalette[Math.floor(rng() * fPalette.length)]);
  }
  fallenInst.instanceMatrix.needsUpdate = true;
  if (fallenInst.instanceColor) fallenInst.instanceColor.needsUpdate = true;
  group.add(fallenInst);

  return group;
}

/**
 * Deterministic gentle breeze sway applied to the tree canopy foliage during timeline playback & export.
 */
export function updateRealisticTreeWind(obj: THREE.Object3D, time: number, phaseOffset = 0): void {
  if (!obj.userData?.isRealisticTreeHD) return;
  const foliage = obj.getObjectByName('tree_canopy_foliage');
  if (!foliage) return;
  const t = time * 1.15 + phaseOffset;
  foliage.rotation.z = Math.sin(t) * 0.014 + Math.sin(t * 2.3 + 0.7) * 0.005;
  foliage.rotation.x = Math.cos(t * 0.85 + 1.2) * 0.011;
}
