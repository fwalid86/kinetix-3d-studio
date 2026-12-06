import * as THREE from 'three';
import { StudioMaterialConfig } from '../types/studio';
import {
  createAsphaltRoadTexture,
  createBuildingFacadeTexture,
  createGrassTerrainTexture,
  getProceduralTexture,
} from './proceduralTextures';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic heightfield for the Full World Coastal Valley (160m x 160m).
 * Keeps the central town terrace & coastal road flush at y = 0 so buildings,
 * cars, lamps, and characters sit cleanly grounded with zero floating.
 */
export function worldTerrainHeightAt(x: number, z: number): number {
  // Distance from lake center (northeast / right bay)
  const lx = (x - 13) / 16.5;
  const lz = (z + 10.5) / 12.5;
  const lakeDist = Math.sqrt(lx * lx + lz * lz);

  // Flat central plaza & boulevard corridor mask (0 = flat town, 1 = natural terrain)
  const townX = Math.max(0, Math.abs(x + 2) - 16);
  const townZ = Math.max(0, Math.abs(z - 5.5) - 9.5);
  const townDist = Math.sqrt(townX * townX + townZ * townZ);
  const townBlend = smoothstep(0, 9.5, townDist);

  // Subtle eastern road extension flat mask
  const roadX = Math.max(0, Math.abs(x - 12) - 16);
  const roadZ = Math.max(0, Math.abs(z - 8.5) - 4.2);
  const roadBlend = smoothstep(0, 5.5, Math.sqrt(roadX * roadX + roadZ * roadZ));

  // Lighthouse rocky point near (27, -2) kept cleanly leveled around y = 0.0
  const lhDist = Math.sqrt((x - 26.5) ** 2 + (z + 2.5) ** 2);
  const lhBlend = smoothstep(3.2, 7.5, lhDist);

  const flatMask = Math.min(townBlend, roadBlend, lhBlend);

  // Multi-octave natural hills & alpine mountain ring
  const radial = Math.sqrt(x * x + z * z);
  const ringFactor = smoothstep(26, 68, radial);
  const n1 = Math.sin(x * 0.065 + 0.7) * Math.cos(z * 0.06 - 0.4);
  const n2 = Math.sin(x * 0.14 - z * 0.11 + 1.9) * 0.45;
  const n3 = Math.cos(x * 0.27 + z * 0.23) * 0.18;
  const ridge = Math.abs(Math.sin(x * 0.048 + z * 0.036 + 0.5));

  const rollingHills = (n1 * 0.5 + 0.5) * 3.8 + n2 * 1.4 + n3 * 0.6;
  const alpinePeaks = ringFactor * (9.5 + ridge * 19.0 + Math.max(0, n1) * 8.5 + n2 * 2.8);

  // Keep slight south-east scenic valley opening lower so golden sun lights the bay
  const southGap = 1 - 0.45 * smoothstep(20, 60, z) * (1 - smoothstep(0, 35, Math.abs(x - 10)));

  let h = (rollingHills + alpinePeaks) * flatMask * southGap;

  // Carve alpine lake basin smoothly
  if (lakeDist < 1.25) {
    const basin = 1 - smoothstep(0.52, 1.22, lakeDist);
    // Keep shoreline slightly clear of the southern road
    const shoreGuard = smoothstep(3.2, 6.2, -(z - 6.0));
    const depth = -2.35 * basin * shoreGuard;
    h = h * (1 - basin * shoreGuard) + depth;
  }

  return h;
}

function markShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function groundGroupAtOrigin(group: THREE.Group) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    group.children.forEach((child) => {
      child.position.x -= center.x;
      child.position.z -= center.z;
      child.position.y -= box.min.y;
    });
  }
}

function seededRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Full 160m x 160m Coastal Alpine World:
 * Sculpted vertex-colored terrain, alpine lake, wooden pier, asphalt coastal road,
 * central stone plaza with fountain, instanced pine forest (~140 trees), boulders,
 * and floating volumetric clouds.
 */
function buildWorldTerrain(isSoftwareGl: boolean, maxAnisotropy: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'WorldCoastalValley';

  // 1. Sculpted Heightfield Terrain with elevation vertex colors
  const size = 160;
  const segs = isSoftwareGl ? 72 : 112;
  const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const tmpColor = new THREE.Color();

  const cSand = new THREE.Color('#d6c49e');
  const cMeadow = new THREE.Color('#5a8f49');
  const cForest = new THREE.Color('#3b6938');
  const cRock = new THREE.Color('#6b7280');
  const cDarkRock = new THREE.Color('#475569');
  const cSnow = new THREE.Color('#f1f5f9');

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = worldTerrainHeightAt(x, z);
    posAttr.setY(i, y);

    const micro = Math.sin(x * 0.25) * Math.cos(z * 0.25) * 0.35;
    if (y < 0.08) {
      const t = smoothstep(-0.9, 0.08, y);
      tmpColor.lerpColors(new THREE.Color('#8f8266'), cSand, t);
    } else if (y < 2.2) {
      const t = smoothstep(0.08, 2.2, y + micro * 0.3);
      tmpColor.lerpColors(cMeadow, cForest, t * 0.55);
    } else if (y < 9.5) {
      const t = smoothstep(2.2, 9.5, y + micro);
      tmpColor.lerpColors(cForest, cRock, t);
    } else if (y < 16.5) {
      const t = smoothstep(9.5, 16.5, y + micro * 1.4);
      tmpColor.lerpColors(cRock, cDarkRock, t * 0.6);
    } else {
      const t = smoothstep(16.0, 20.5, y + micro * 2.0);
      tmpColor.lerpColors(cDarkRock, cSnow, t);
    }

    // Subtle paved green lawn tint around central town area
    if (Math.abs(x + 2) < 15 && Math.abs(z - 5.5) < 9 && y >= -0.02 && y <= 0.12) {
      tmpColor.lerp(new THREE.Color('#659952'), 0.65);
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    map: createGrassTerrainTexture(maxAnisotropy),
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  group.add(terrainMesh);

  // 2. Shimmering Alpine Lake / Coastal Bay
  const waterGeo = new THREE.CircleGeometry(24, 56);
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.scale(1.05, 1, 0.85);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#0d7fa5',
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.86,
    reflectivity: 0.9,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(13, -0.22, -10.5);
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // 3. Coastal Boulevard Asphalt Road + Concrete Curbs
  const roadTex = createAsphaltRoadTexture(maxAnisotropy);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.82,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const curbMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.78,
    metalness: 0.04,
  });

  // Main East-West coastal boulevard at z = 8.2
  const mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 48), roadMat);
  mainRoad.rotation.x = -Math.PI / 2;
  mainRoad.rotation.z = Math.PI / 2;
  mainRoad.position.set(4, 0.03, 8.2);
  mainRoad.receiveShadow = true;
  group.add(mainRoad);

  const curbN = new THREE.Mesh(new THREE.BoxGeometry(48, 0.12, 0.35), curbMat);
  curbN.position.set(4, 0.06, 5.45);
  curbN.receiveShadow = true;
  group.add(curbN);

  const curbS = new THREE.Mesh(new THREE.BoxGeometry(48, 0.12, 0.35), curbMat);
  curbS.position.set(4, 0.06, 10.95);
  curbS.receiveShadow = true;
  group.add(curbS);

  // Sidewalks flanking the boulevard
  const walkMat = new THREE.MeshStandardMaterial({
    color: '#d8dee6',
    roughness: 0.85,
    metalness: 0.02,
  });
  const walkN = new THREE.Mesh(new THREE.BoxGeometry(42, 0.08, 1.5), walkMat);
  walkN.position.set(2, 0.04, 4.55);
  walkN.receiveShadow = true;
  group.add(walkN);

  // 4. Central Stone Plaza & Decorative Water Fountain
  const plazaMat = new THREE.MeshStandardMaterial({
    color: '#d6d3cd',
    map: getProceduralTexture('marble', maxAnisotropy),
    roughness: 0.72,
    metalness: 0.05,
  });
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.1, 0.12, 40), plazaMat);
  plaza.position.set(-4.5, 0.06, 0.5);
  plaza.receiveShadow = true;
  group.add(plaza);

  const fountainRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.45, 0.18, 12, 32),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45 })
  );
  fountainRim.rotation.x = Math.PI / 2;
  fountainRim.position.set(-4.5, 0.24, 0.5);
  fountainRim.castShadow = true;
  fountainRim.receiveShadow = true;
  group.add(fountainRim);

  const fountainWater = new THREE.Mesh(
    new THREE.CircleGeometry(1.38, 28),
    new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.08,
      clearcoat: 1,
      emissive: '#0284c7',
      emissiveIntensity: 0.2,
    })
  );
  fountainWater.rotation.x = -Math.PI / 2;
  fountainWater.position.set(-4.5, 0.25, 0.5);
  group.add(fountainWater);

  const fountainPedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.34, 1.05, 16),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 })
  );
  fountainPedestal.position.set(-4.5, 0.62, 0.5);
  fountainPedestal.castShadow = true;
  group.add(fountainPedestal);

  const fountainBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.22, 0.24, 20),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.38 })
  );
  fountainBowl.position.set(-4.5, 1.12, 0.5);
  fountainBowl.castShadow = true;
  group.add(fountainBowl);

  // 5. Wooden Lakeside Pier / Dock extending into the bay
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#8b5e3c',
    map: getProceduralTexture('wood_grain', maxAnisotropy),
    roughness: 0.82,
    metalness: 0.02,
  });
  const dockDeck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 7.6), woodMat);
  dockDeck.position.set(6.5, 0.16, -2.6);
  dockDeck.castShadow = true;
  dockDeck.receiveShadow = true;
  group.add(dockDeck);

  const pilingGeo = new THREE.CylinderGeometry(0.11, 0.12, 1.6, 10);
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#4a3222', roughness: 0.9 });
  [-1.08, 1.08].forEach((ox) => {
    [-5.8, -3.6, -1.4, 0.6].forEach((oz) => {
      const post = new THREE.Mesh(pilingGeo, darkWoodMat);
      post.position.set(6.5 + ox, -0.35, oz);
      post.castShadow = true;
      group.add(post);

      // Bollard cap above deck
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.38, 10), darkWoodMat);
      cap.position.set(6.5 + ox, 0.42, oz);
      cap.castShadow = true;
      group.add(cap);
    });
  });

  // 6. Instanced Pine Forest (~140 lush trees hugging foothills & perimeter)
  const treeCoords: Array<{ x: number; y: number; z: number; s: number; rot: number; tint: THREE.Color }> = [];
  const leafPalette = ['#2d5a27', '#35682d', '#244b24', '#3f7332', '#2b5834'];

  for (let i = 0; i < 360 && treeCoords.length < (isSoftwareGl ? 85 : 145); i++) {
    const angle = seededRand(i * 3.1) * Math.PI * 2;
    const dist = 16 + seededRand(i * 7.3) * 44;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;

    // Exclude town plaza, road corridor, lighthouse point, and water
    if (tx > -19 && tx < 10 && tz > -6 && tz < 13.5) continue;
    if (tx > -18 && tx < 30 && tz > 3.5 && tz < 13.5) continue;
    if (Math.hypot(tx - 26.5, tz + 2.5) < 6.5) continue;
    if (Math.hypot(tx - 13, tz + 10.5) < 16.5) continue;

    const ty = worldTerrainHeightAt(tx, tz);
    if (ty < 0.2 || ty > 10.5) continue;

    const s = 0.78 + seededRand(i * 11.7) * 0.72;
    const rot = seededRand(i * 17.9) * Math.PI * 2;
    const tint = new THREE.Color(leafPalette[i % leafPalette.length]);
    treeCoords.push({ x: tx, y: ty, z: tz, s, rot, tint });
  }

  if (treeCoords.length > 0) {
    const count = treeCoords.length;
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 1.35, 7);
    trunkGeo.translate(0, 0.67, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.92 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    trunkInst.castShadow = !isSoftwareGl;
    trunkInst.receiveShadow = true;

    const tier1Geo = new THREE.ConeGeometry(1.45, 2.2, 8);
    tier1Geo.translate(0, 2.0, 0);
    const tier2Geo = new THREE.ConeGeometry(1.12, 1.9, 8);
    tier2Geo.translate(0, 3.2, 0);
    const tier3Geo = new THREE.ConeGeometry(0.75, 1.55, 8);
    tier3Geo.translate(0, 4.25, 0);

    // Use white base color so setColorAt applies natural green variation cleanly
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.86,
      metalness: 0.02,
      flatShading: true,
    });
    const t1Inst = new THREE.InstancedMesh(tier1Geo, leafMat, count);
    const t2Inst = new THREE.InstancedMesh(tier2Geo, leafMat, count);
    const t3Inst = new THREE.InstancedMesh(tier3Geo, leafMat, count);
    [t1Inst, t2Inst, t3Inst].forEach((inst) => {
      inst.castShadow = !isSoftwareGl;
      inst.receiveShadow = true;
    });

    const dummy = new THREE.Object3D();
    treeCoords.forEach((tc, idx) => {
      dummy.position.set(tc.x, tc.y - 0.12, tc.z);
      dummy.rotation.set(0, tc.rot, 0);
      dummy.scale.set(tc.s, tc.s * (0.95 + seededRand(idx * 5.2) * 0.25), tc.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      t1Inst.setMatrixAt(idx, dummy.matrix);
      t2Inst.setMatrixAt(idx, dummy.matrix);
      t3Inst.setMatrixAt(idx, dummy.matrix);
      t1Inst.setColorAt(idx, tc.tint);
      t2Inst.setColorAt(idx, tc.tint.clone().offsetHSL(0, 0.02, 0.03));
      t3Inst.setColorAt(idx, tc.tint.clone().offsetHSL(0, 0.03, 0.06));
    });

    trunkInst.instanceMatrix.needsUpdate = true;
    [t1Inst, t2Inst, t3Inst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    });
    group.add(trunkInst, t1Inst, t2Inst, t3Inst);
  }

  // 7. Instanced Coastal Boulders & Foothill Rocks
  const rockCount = isSoftwareGl ? 32 : 54;
  const rockGeo = new THREE.DodecahedronGeometry(0.9, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = !isSoftwareGl;
  rockInst.receiveShadow = true;

  const rDummy = new THREE.Object3D();
  const rockTones = ['#64748b', '#78716c', '#57534e', '#94a3b8'];
  let placed = 0;
  for (let i = 0; i < 200 && placed < rockCount; i++) {
    const a = seededRand(i * 9.3 + 4) * Math.PI * 2;
    const rad = placed < 22 ? 12.5 + seededRand(i * 4.1) * 6 : 20 + seededRand(i * 6.7) * 32;
    const rx = placed < 22 ? 13 + Math.cos(a) * rad * 1.12 : Math.cos(a) * rad;
    const rz = placed < 22 ? -10.5 + Math.sin(a) * rad * 0.85 : Math.sin(a) * rad;

    if (rx > -16 && rx < 28 && rz > 3.5 && rz < 12.5) continue;
    if (Math.hypot(rx - 6.5, rz + 2.6) < 4.5) continue;
    const ry = worldTerrainHeightAt(rx, rz);
    if (ry < -0.55 || ry > 12) continue;

    const sx = 0.55 + seededRand(i * 2.1) * 1.15;
    const sy = 0.35 + seededRand(i * 8.4) * 0.72;
    const sz = 0.55 + seededRand(i * 5.9) * 1.1;
    rDummy.position.set(rx, ry + sy * 0.2, rz);
    rDummy.rotation.set(seededRand(i) * 0.6, seededRand(i + 2) * Math.PI * 2, seededRand(i + 5) * 0.5);
    rDummy.scale.set(sx, sy, sz);
    rDummy.updateMatrix();
    rockInst.setMatrixAt(placed, rDummy.matrix);
    rockInst.setColorAt(placed, new THREE.Color(rockTones[placed % rockTones.length]));
    placed++;
  }
  rockInst.count = placed;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  group.add(rockInst);

  // 8. Stylized Volumetric Clouds floating high above the alpine peaks
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.95,
    metalness: 0,
    emissive: '#e0f2fe',
    emissiveIntensity: 0.16,
  });
  const cloudCenters: Array<[number, number, number, number]> = [
    [-28, 34, -32, 1.3],
    [16, 38, -42, 1.6],
    [45, 32, -16, 1.2],
    [-42, 30, 12, 1.15],
    [12, 36, 34, 1.35],
    [-8, 41, -18, 1.1],
  ];
  const puffGeo = new THREE.SphereGeometry(2.4, 12, 10);
  cloudCenters.forEach(([cx, cy, cz, sc], ci) => {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    cg.scale.set(sc * 1.4, sc * 0.62, sc);
    const offsets: Array<[number, number, number, number]> = [
      [0, 0.3, 0, 1.15],
      [-2.1, -0.1, 0.3, 0.88],
      [2.2, -0.05, -0.2, 0.92],
      [0.9, 0.55, 0.6, 0.78],
      [-1.0, 0.45, -0.55, 0.75],
    ];
    offsets.forEach(([ox, oy, oz, r]) => {
      const p = new THREE.Mesh(puffGeo, cloudMat);
      p.position.set(ox, oy, oz);
      p.scale.setScalar(r);
      cg.add(p);
    });
    cg.rotation.y = ci * 0.9;
    group.add(cg);
  });

  return group;
}

/**
 * Modern Architectural Lakeside Villa (glass walls, cantilevered timber roof, warm interior, terrace pool)
 */
function buildModernVilla(isSoftwareGl: boolean, maxAnisotropy: number): THREE.Group {
  const g = new THREE.Group();
  const plasterMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.72, metalness: 0.04 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.55 });
  const timberMat = new THREE.MeshStandardMaterial({
    color: '#9c6644',
    map: getProceduralTexture('wood_grain', maxAnisotropy),
    roughness: 0.74,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1,
    transparent: true,
    opacity: isSoftwareGl ? 0.5 : 0.62,
  });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fbbf24',
    emissiveIntensity: 0.75,
    roughness: 0.5,
  });

  // Elevated concrete foundation plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.38, 6.2), plasterMat);
  base.position.set(0, 0.19, 0);
  g.add(base);

  // Wooden front terrace deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.14, 2.2), timberMat);
  deck.position.set(0, 0.32, 3.8);
  g.add(deck);

  // Small infinity plunge pool beside deck
  const poolRim = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 2.0), plasterMat);
  poolRim.position.set(2.2, 0.14, 3.8);
  g.add(poolRim);
  const poolWater = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.08, 1.6),
    new THREE.MeshPhysicalMaterial({ color: '#06b6d4', roughness: 0.08, clearcoat: 1 })
  );
  poolWater.position.set(2.2, 0.28, 3.8);
  g.add(poolWater);

  // Ground floor main core + warm interior backing
  const core1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.6, 4.6), plasterMat);
  core1.position.set(-1.6, 1.68, -0.3);
  g.add(core1);

  const interior1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.35, 4.1), warmGlowMat);
  interior1.position.set(1.9, 1.56, -0.2);
  g.add(interior1);

  // Panoramic ground-floor glass facade
  const glass1 = new THREE.Mesh(new THREE.BoxGeometry(3.7, 2.55, 4.45), glassMat);
  glass1.position.set(1.9, 1.66, -0.2);
  g.add(glass1);

  // Timber slat accent wall on left
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.55, 0.18), timberMat);
    slat.position.set(-3.4 + i * 0.38, 1.66, 2.08);
    g.add(slat);
  }

  // Cantilevered mid-floor slab
  const midSlab = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.32, 6.8), darkTrimMat);
  midSlab.position.set(0.2, 3.1, 0.1);
  g.add(midSlab);

  // Second floor cantilevered lounge volume
  const upperBox = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.35, 4.4), plasterMat);
  upperBox.position.set(1.1, 4.42, -0.35);
  g.add(upperBox);

  const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.85, 0.16), glassMat);
  upperGlass.position.set(1.1, 4.42, 1.88);
  g.add(upperGlass);

  const upperGlow = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.65, 0.1), warmGlowMat);
  upperGlow.position.set(1.1, 4.42, 1.72);
  g.add(upperGlow);

  // Second floor roof overhang with warm timber soffit
  const topRoof = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.28, 5.8), darkTrimMat);
  topRoof.position.set(0.9, 5.72, 0.0);
  g.add(topRoof);

  const soffit = new THREE.Mesh(new THREE.BoxGeometry(6.7, 0.08, 5.5), timberMat);
  soffit.position.set(0.9, 5.56, 0.0);
  g.add(soffit);

  // Balcony glass balustrade on left upper terrace
  const rail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 0.08), glassMat);
  rail.position.set(-2.6, 3.68, 3.15);
  g.add(rail);

  const railCap = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.07, 0.12), darkTrimMat);
  railCap.position.set(-2.6, 4.12, 3.15);
  g.add(railCap);

  // Support steel pillar
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.6, 12), darkTrimMat);
  pillar.position.set(3.8, 1.66, 2.2);
  g.add(pillar);

  groundGroupAtOrigin(g);
  markShadows(g);
  return g;
}

/**
 * Futuristic Glass Skyline Tower (multi-tier setback skyscraper with facade texture & spire)
 */
function buildCityTower(maxAnisotropy: number): THREE.Group {
  const g = new THREE.Group();
  const facadeTex = createBuildingFacadeTexture('#38bdf8', maxAnisotropy);
  facadeTex.repeat.set(1, 2);

  const glassTowerMat = new THREE.MeshPhysicalMaterial({
    map: facadeTex,
    roughness: 0.22,
    metalness: 0.45,
    clearcoat: 0.85,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.65,
    metalness: 0.12,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.35,
    metalness: 0.78,
  });

  // Lobby podium
  const podium = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 5.6), concreteMat);
  podium.position.y = 1.1;
  g.add(podium);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 1.6), darkMetal);
  canopy.position.set(0, 1.65, 3.3);
  g.add(canopy);

  // Main shaft
  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 11.5, 4.6), glassTowerMat);
  tier1.position.y = 7.95;
  g.add(tier1);

  // Corner architectural ribs
  [
    [-2.35, -2.35],
    [2.35, -2.35],
    [-2.35, 2.35],
    [2.35, 2.35],
  ].forEach(([cx, cz]) => {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.32, 13.8, 0.32), concreteMat);
    rib.position.set(cx, 6.9, cz);
    g.add(rib);
  });

  // Setback sky-deck ring
  const deckRing = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.45, 5.0), darkMetal);
  deckRing.position.y = 13.85;
  g.add(deckRing);

  // Upper tapered crown
  const tier2 = new THREE.Mesh(new THREE.BoxGeometry(3.3, 5.4, 3.3), glassTowerMat);
  tier2.position.y = 16.75;
  g.add(tier2);

  const crownCap = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.42, 3.6), concreteMat);
  crownCap.position.y = 19.65;
  g.add(crownCap);

  // Accent sky LED strip
  const ledMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 1.6,
  });
  const ledBand = new THREE.Mesh(new THREE.BoxGeometry(3.72, 0.16, 3.72), ledMat);
  ledBand.position.y = 19.35;
  g.add(ledBand);

  // Rooftop antenna spire + aviation beacon
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.16, 3.8, 12), darkMetal);
  spire.position.y = 21.75;
  g.add(spire);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 12),
    new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#ef4444', emissiveIntensity: 2.2 })
  );
  beacon.position.y = 23.7;
  g.add(beacon);

  groundGroupAtOrigin(g);
  markShadows(g);
  return g;
}

/**
 * Coastal Striped Lighthouse on a rocky headland plinth
 */
function buildLighthouse(): THREE.Group {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.92, flatShading: true });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.62 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.65 });
  const copperMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.42, metalness: 0.55 });

  // Natural rocky outcrop plinth
  const rockBase = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.6, 1.4, 9), rockMat);
  rockBase.position.y = 0.7;
  g.add(rockBase);

  // Tapered white-and-red striped tower segments
  const segHeights = [2.1, 1.9, 1.8, 1.7, 1.5];
  let curY = 1.4;
  let rBot = 1.45;
  segHeights.forEach((h, i) => {
    const rTop = rBot - 0.14;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, h, 24),
      i % 2 === 0 ? whiteMat : redMat
    );
    seg.position.y = curY + h / 2;
    g.add(seg);
    curY += h;
    rBot = rTop;
  });

  // Observation gallery deck + railing
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 0.92, 0.35, 24), darkMat);
  gallery.position.y = curY + 0.16;
  g.add(gallery);

  const rail = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.045, 8, 28), darkMat);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = curY + 0.68;
  g.add(rail);

  // Glowing lantern room
  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(0.66, 0.66, 1.25, 16),
    new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fbbf24',
      emissiveIntensity: 2.4,
      roughness: 0.15,
    })
  );
  lantern.position.y = curY + 0.95;
  g.add(lantern);

  // Copper cupola dome & lightning finial
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.76, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    copperMat
  );
  dome.position.y = curY + 1.55;
  g.add(dome);

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.85, 8), darkMat);
  finial.position.y = curY + 2.6;
  g.add(finial);

  // Small keeper doorway
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.35, 0.4), darkMat);
  door.position.set(0, 2.08, 1.35);
  g.add(door);

  groundGroupAtOrigin(g);
  markShadows(g);
  return g;
}

/**
 * Alpine Wooden Cabin / Chalet with pitched roof, stone chimney & glowing windows
 */
function buildWoodenCabin(maxAnisotropy: number): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#8c5a36',
    map: getProceduralTexture('wood_grain', maxAnisotropy),
    roughness: 0.85,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.78, flatShading: true });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.92 });
  const windowGlow = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#f59e0b',
    emissiveIntensity: 1.1,
    roughness: 0.25,
  });

  const foundation = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.35, 4.8), stoneMat);
  foundation.position.y = 0.175;
  g.add(foundation);

  const walls = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.15, 3.6), woodMat);
  walls.position.set(0, 1.42, -0.3);
  g.add(walls);

  // Extruded gable roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.55, 0);
  roofShape.lineTo(0, 1.95);
  roofShape.lineTo(2.55, 0);
  roofShape.lineTo(2.15, 0);
  roofShape.lineTo(0, 1.62);
  roofShape.lineTo(-2.15, 0);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 5.0,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 2.38, -2.6);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  g.add(roof);

  // Front gable triangle infill
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.9, 0);
  gableShape.lineTo(0, 1.56);
  gableShape.lineTo(1.9, 0);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 3.58, bevelEnabled: false });
  gableGeo.translate(0, 2.48, -2.09);
  g.add(new THREE.Mesh(gableGeo, woodMat));

  // Stone chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.1, 0.68), stoneMat);
  chimney.position.set(1.15, 3.85, -0.8);
  g.add(chimney);

  // Front door & glowing windows
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 1.55, 0.12),
    new THREE.MeshStandardMaterial({ color: '#4a2e1b', roughness: 0.8 })
  );
  door.position.set(0, 1.12, 1.52);
  g.add(door);

  [-1.15, 1.15].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.12), windowGlow);
    win.position.set(wx, 1.55, 1.52);
    g.add(win);
  });

  // Porch posts
  [-1.8, 1.8].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.1, 8), woodMat);
    post.position.set(px, 1.4, 2.1);
    g.add(post);
  });

  groundGroupAtOrigin(g);
  markShadows(g);
  return g;
}

/**
 * Lake Sailboat (curved beveled hull, wood deck, mast, main sail & jib sail)
 */
function buildSailboat(maxAnisotropy: number): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.25, clearcoat: 0.8 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.35 });
  const deckMat = new THREE.MeshStandardMaterial({
    color: '#a9744f',
    map: getProceduralTexture('wood_grain', maxAnisotropy),
    roughness: 0.72,
  });
  const sailMat = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    roughness: 0.78,
    side: THREE.DoubleSide,
  });

  // Beveled boat hull silhouette
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 2.2);
  hullShape.quadraticCurveTo(0.95, 0.8, 0.82, -1.6);
  hullShape.lineTo(-0.82, -1.6);
  hullShape.quadraticCurveTo(-0.95, 0.8, 0, 2.2);

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.55,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.68;
  g.add(hull);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.14, 2.2), stripeMat);
  stripe.position.set(0, 0.52, -0.2);
  g.add(stripe);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.12, 2.7), deckMat);
  deck.position.set(0, 0.72, -0.15);
  g.add(deck);

  // Small cabin roof
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 1.15), hullMat);
  cabin.position.set(0, 0.92, -0.1);
  g.add(cabin);

  // Mast & boom
  const mastMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.75, roughness: 0.3 });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 4.1, 10), mastMat);
  mast.position.set(0, 2.75, 0.15);
  g.add(mast);

  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.9, 8), mastMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0.08, 1.32, -0.78);
  g.add(boom);

  // Main triangular sail
  const mainShape = new THREE.Shape();
  mainShape.moveTo(0, 0);
  mainShape.lineTo(1.75, 0);
  mainShape.quadraticCurveTo(0.85, 1.85, 0, 3.35);
  mainShape.closePath();
  const mainSail = new THREE.Mesh(new THREE.ShapeGeometry(mainShape), sailMat);
  mainSail.rotation.y = Math.PI / 2 + 0.12;
  mainSail.position.set(0.04, 1.35, 0.1);
  g.add(mainSail);

  // Front jib sail
  const jibShape = new THREE.Shape();
  jibShape.moveTo(0, 0);
  jibShape.lineTo(-1.55, -0.15);
  jibShape.quadraticCurveTo(-0.7, 1.45, 0, 3.05);
  jibShape.closePath();
  const jibSail = new THREE.Mesh(new THREE.ShapeGeometry(jibShape), sailMat);
  jibSail.rotation.y = Math.PI / 2 - 0.1;
  jibSail.position.set(-0.04, 1.3, 0.25);
  g.add(jibSail);

  groundGroupAtOrigin(g);
  markShadows(g);
  return g;
}

/**
 * Classic Boulevard Street Lamp
 */
function buildStreetLamp(): THREE.Group {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.72 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fbbf24',
    emissiveIntensity: 2.0,
    roughness: 0.15,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.55, 12), ironMat);
  base.position.y = 0.275;
  g.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 3.6, 12), ironMat);
  pole.position.y = 2.3;
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.95), ironMat);
  arm.position.set(0, 4.02, 0.42);
  g.add(arm);

  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 12), ironMat);
  hood.position.set(0, 3.92, 0.85);
  g.add(hood);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), bulbMat);
  bulb.position.set(0, 3.74, 0.85);
  g.add(bulb);

  groundGroupAtOrigin(g);
  markShadows(g);
  return g;
}

/**
 * Scenic Wind Turbine
 */
function buildWindTurbine(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.35, clearcoat: 0.4 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.0, 0.45, 16), new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 }));
  base.position.y = 0.225;
  g.add(base);

  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.52, 11.5, 20), whiteMat);
  tower.position.y = 6.1;
  g.add(tower);

  const nacelle = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 1.65), whiteMat);
  nacelle.position.set(0, 11.95, 0.15);
  g.add(nacelle);

  const hub = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.75, 16), whiteMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(0, 11.95, 1.25);
  g.add(hub);

  const rotor = new THREE.Group();
  rotor.position.set(0, 11.95, 1.05);
  for (let i = 0; i < 3; i++) {
    const bladeHolder = new THREE.Group();
    bladeHolder.rotation.z = (i * Math.PI * 2) / 3 + 0.35;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.4, 0.08), whiteMat);
    blade.position.y = 2.2;
    blade.rotation.y = 0.18;
    bladeHolder.add(blade);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.085), accentMat);
    tip.position.y = 4.2;
    tip.rotation.y = 0.18;
    bladeHolder.add(tip);

    rotor.add(bladeHolder);
  }
  g.add(rotor);

  groundGroupAtOrigin(g);
  markShadows(g);
  return g;
}

export function tryBuildWorldAsset(
  key: string,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  baseMatConfig: StudioMaterialConfig
): { object: THREE.Object3D; defaultMat: StudioMaterialConfig } | null {
  if (key === 'world_terrain') {
    return {
      object: buildWorldTerrain(isSoftwareGl, maxAnisotropy),
      defaultMat: { ...baseMatConfig, color: '#5a8f49', roughness: 0.9, metalness: 0.02 },
    };
  }
  if (key === 'modern_villa') {
    return {
      object: buildModernVilla(isSoftwareGl, maxAnisotropy),
      defaultMat: { ...baseMatConfig, color: '#f1f5f9', roughness: 0.65 },
    };
  }
  if (key === 'city_tower') {
    return {
      object: buildCityTower(maxAnisotropy),
      defaultMat: { ...baseMatConfig, color: '#38bdf8', roughness: 0.25, metalness: 0.45 },
    };
  }
  if (key === 'lighthouse') {
    return {
      object: buildLighthouse(),
      defaultMat: { ...baseMatConfig, color: '#dc2626', roughness: 0.55 },
    };
  }
  if (key === 'wooden_cabin') {
    return {
      object: buildWoodenCabin(maxAnisotropy),
      defaultMat: { ...baseMatConfig, color: '#8c5a36', roughness: 0.85 },
    };
  }
  if (key === 'sailboat') {
    return {
      object: buildSailboat(maxAnisotropy),
      defaultMat: { ...baseMatConfig, color: '#f8fafc', roughness: 0.25, clearcoat: 0.8 },
    };
  }
  if (key === 'street_lamp') {
    return {
      object: buildStreetLamp(),
      defaultMat: { ...baseMatConfig, color: '#1e293b', roughness: 0.42, metalness: 0.72 },
    };
  }
  if (key === 'wind_turbine') {
    return {
      object: buildWindTurbine(),
      defaultMat: { ...baseMatConfig, color: '#f8fafc', roughness: 0.35 },
    };
  }
  return null;
}
