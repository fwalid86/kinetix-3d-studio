import * as THREE from 'three';
import {
  createAnimatedCounterObject,
  createCallout3DObject,
  createFlowArrow3DObject,
  createPieChart3DObject,
} from './explainerWidgets';
import { AssetCatalogItem, StudioMaterialConfig, StudioPluginAssetDef } from '../types/studio';
import {
  create2DMotionBannerTexture,
  createClockDialTexture,
  createFabricWeaveTexture,
  createHumanEyeTexture,
  createHumanSkinTexture,
  getProceduralBumpTexture,
  getProceduralTexture,
} from './proceduralTextures';
import { tryBuildWorldAsset } from './worldModels';
import { tryBuildCartoonAsset } from './cartoonAssets';
import { buildRealisticTreeHD } from './realisticTree';
import { HumanRigRefs } from './characterAnimation';
import { PivotAnchorMode } from '../types/aiDirector';

export const DEFAULT_MATERIAL_CONFIG: StudioMaterialConfig = {
  color: '#d4d8e1',
  roughness: 0.35,
  metalness: 0.15,
  clearcoat: 0,
  transmission: 0,
  opacity: 1,
  emissive: '#000000',
  emissiveIntensity: 0,
  wireframe: false,
  flatShading: false,
  doubleSided: false,
  texturePreset: 'none',
  uvAutoScale: true,
  subsurface: 0,
  subsurfaceColor: '#e06253',
  sheen: 0,
  celShading: false,
  celBands: 3,
  celRim: 0.55,
  outlineWidth: 0,
  outlineColor: '#111827',
};

export const BUILTIN_ASSET_CATALOG: AssetCatalogItem[] = [
  // Realistic Composite 3D Objects
  {
    key: 'realistic_human',
    name: 'Karakter Manusia Realistis',
    category: 'realistic',
    description: 'Figur manusia anatomis lengkap (wajah, mata iris, rambut, jaket kain, tangan berjari & sepatu)',
  },
  {
    key: 'cartoon_kid_hero',
    name: 'Karakter Kartun 2D/3D (Anime)',
    category: 'realistic',
    description: 'Karakter kartun cel-shaded bergaya 2D dengan garis tepi tinta, mata ekspresif & rig animasi lengkap',
  },
  {
    key: 'cartoon_companion_bot',
    name: 'Robot Maskot Kartun 2D/3D',
    category: 'realistic',
    description: 'Maskot drone kartun melayang dengan visor mata menyala, cel-shading & ink outline',
  },
  {
    key: 'cartoon_village_island',
    name: 'Pulau Desa Kartun 3D (Cel)',
    category: 'realistic',
    description: 'Lingkungan 3D penuh bergaya ilustrasi 2D: pondok, pohon gemuk, kolam, pagar, bunga & awan parallax',
  },
  {
    key: 'cinema_camera',
    name: 'Kamera Sinema Pro',
    category: 'realistic',
    description: 'Bodi kamera sinema 10-bagian dengan lensa kaca optik & dial anodize',
  },
  {
    key: 'drone_quad',
    name: 'Drone Quadcopter',
    category: 'realistic',
    description: 'Drone karbon dengan 4 motor, baling-baling & kamera gimbal',
  },
  {
    key: 'luxury_clock',
    name: 'Jam Meja Kronograf',
    category: 'realistic',
    description: 'Jam mekanik kuningan dengan dial bertekstur & kaca safir',
  },
  {
    key: 'mech_arm',
    name: 'Robot Lengan Artikulasi',
    category: 'realistic',
    description: 'Lengan robot industri dengan piston hidrolik & capit ganda',
  },
  {
    key: 'sports_coupe',
    name: 'Mobil Sport Konsep',
    category: 'realistic',
    description: 'Bodi aerodinamis cat clearcoat, velg spoke & lampu LED',
  },
  {
    key: 'studio_lamp',
    name: 'Lampu Studio Arsitek',
    category: 'realistic',
    description: 'Lampu meja artikulasi dengan reflektor aluminium & filamen hangat',
  },
  {
    key: 'realistic_tree_hd',
    name: 'Pohon Ek Realistis HD',
    category: 'realistic',
    description: 'Pohon rindang high-detail: kulit kayu bump PBR, akar banir, cabang bertingkat & ribuan daun botani bergoyang angin',
  },
  {
    key: 'pine_diorama',
    name: 'Diorama Pohon Pinus',
    category: 'realistic',
    description: 'Pohon pinus bertingkat dengan batu alam & alas tanah',
  },
  {
    key: 'stage_plinth',
    name: 'Panggung Putar Studio',
    category: 'realistic',
    description: 'Alas pameran silinder dengan cincin aksen LED amber',
  },
  // Explainer & Storytelling 3D Assets (Reels / Shorts)
  {
    key: 'explainer_arrow_3d',
    name: 'Panah 3D Menyala',
    category: 'realistic',
    description: 'Panah penunjuk 3D berlapis neon untuk menyorot objek atau langkah penjelasan',
  },
  {
    key: 'explainer_callout_pin',
    name: 'Pin Lokasi / Callout 3D',
    category: 'realistic',
    description: 'Pin peta 3D dengan cincin radar untuk menandai tempat peristiwa atau poin penting',
  },
  {
    key: 'explainer_route_arc',
    name: 'Jalur Rute / Busur 3D',
    category: 'realistic',
    description: 'Kurva rute melengkung menyala dengan titik asal & tujuan untuk peta perjalanan',
  },
  {
    key: 'explainer_chart_bars',
    name: 'Grafik Batang 3D',
    category: 'realistic',
    description: '4 batang grafik data menanjak glossy di atas papan alas untuk perbandingan angka',
  },
  {
    key: 'explainer_check_badge',
    name: 'Lencana Centang 3D',
    category: 'realistic',
    description: 'Ikon medali centang 3D mengambang untuk menegaskan fakta benar atau tips',
  },
  {
    key: 'explainer_earth_globe',
    name: 'Globe Bumi Mini 3D',
    category: 'realistic',
    description: 'Bola dunia dengan tekstur benua & cincin orbit miring untuk konten geografi/sejarah',
  },
  // Full World Environment & Architecture Assets
  {
    key: 'world_terrain',
    name: 'Lanskap Dunia Lembah & Danau',
    category: 'realistic',
    description: 'Dunia 3D 160m: pegunungan salju, danau, dermaga kayu, jalan aspal, plaza air mancur, hutan pinus & awan',
  },
  {
    key: 'modern_villa',
    name: 'Villa Arsitektur Modern',
    category: 'realistic',
    description: 'Villa kaca 2 lantai tepi danau dengan atap kantilever kayu & kolam renang',
  },
  {
    key: 'city_tower',
    name: 'Menara Kaca Futuristik',
    category: 'realistic',
    description: 'Gedung pencakar langit bertingkat dengan fasad kaca menyala, sky-deck & antena',
  },
  {
    key: 'lighthouse',
    name: 'Mercusuar Pesisir',
    category: 'realistic',
    description: 'Mercusuar merah-putih di atas karang dengan kubah tembaga & lentera bercahaya',
  },
  {
    key: 'wooden_cabin',
    name: 'Kabin Kayu Pegunungan',
    category: 'realistic',
    description: 'Chalet kayu atap pelana dengan cerobong batu & jendela hangat',
  },
  {
    key: 'sailboat',
    name: 'Perahu Layar Danau',
    category: 'realistic',
    description: 'Perahu layar berlambung aerodinamis dengan dek kayu & layar ganda',
  },
  {
    key: 'street_lamp',
    name: 'Lampu Jalan Klasik',
    category: 'realistic',
    description: 'Tiang lampu besi tempa dengan kap & bohlam amber menyala',
  },
  {
    key: 'wind_turbine',
    name: 'Turbin Angin Energi',
    category: 'realistic',
    description: 'Turbin angin tinggi dengan 3 bilah aerodinamis berujung merah',
  },
  // Primitives (Blender Add Mesh style)
  { key: 'box', name: 'Kubus (Cube)', category: 'primitive', description: 'Kubus 3D standar dengan bevel halus' },
  { key: 'sphere', name: 'Bola (UV Sphere)', category: 'primitive', description: 'Bola subdivisi tinggi siap edit' },
  { key: 'cylinder', name: 'Silinder', category: 'primitive', description: 'Silinder 32 segmen' },
  { key: 'cone', name: 'Kerucut (Cone)', category: 'primitive', description: 'Kerucut 32 segmen' },
  { key: 'torus', name: 'Torus (Donat)', category: 'primitive', description: 'Cincin torus halus' },
  { key: 'torus_knot', name: 'Torus Knot', category: 'primitive', description: 'Simpul geometri parametrik' },
  { key: 'icosahedron', name: 'Icosphere', category: 'primitive', description: 'Poligon segitiga simetris' },
  { key: 'capsule', name: 'Kapsul', category: 'primitive', description: 'Kapsul silinder membulat' },
  // 2D Shapes
  { key: 'plane_2d', name: 'Bidang 2D (Plane)', category: 'shape2d', description: 'Kanvas datar 2D untuk motion graphic' },
  { key: 'circle_2d', name: 'Lingkaran 2D', category: 'shape2d', description: 'Cakram datar 2D presisi' },
  { key: 'ring_2d', name: 'Cincin 2D (Ring)', category: 'shape2d', description: 'Cincin vektor datar untuk animasi 2D' },
  { key: 'triangle_2d', name: 'Segitiga 2D', category: 'shape2d', description: 'Segitiga sama sisi datar 2D' },
  { key: 'rounded_rect_2d', name: 'Kartu 2D Rounded', category: 'shape2d', description: 'Persegi panjang 2D bersudut membulat' },
  { key: 'banner_2d', name: 'Banner Judul 2D', category: 'shape2d', description: 'Kartu tipografi motion graphics 2D siap animasi' },
  { key: 'callout_3d', name: 'Label Callout 3D', category: 'shape2d', description: 'Label anotasi 3D dengan panah penunjuk yang selalu menghadap kamera' },
  { key: 'counter_3d', name: 'Counter Angka Animasi', category: 'shape2d', description: 'Widget angka naik/turun otomatis (0%→85%, tahun, Rp) sinkron timeline' },
  { key: 'flow_arrow_3d', name: 'Panah Alur Animasi', category: 'shape2d', description: 'Panah/garis aliran chevron/titik bergerak sinkron timeline untuk explainer' },
  { key: 'pie_chart_3d', name: 'Diagram Lingkar Animasi', category: 'shape2d', description: 'Grafik pie/donut animasi yang menonjolkan setiap bagian statistik secara bergantian' },
  { key: 'star_2d', name: 'Bintang 2D / 3D', category: 'shape2d', description: 'Bintang vektor yang bisa diekstrusi' },
  // Lights & Cameras
  { key: 'point_light', name: 'Point Light', category: 'light', description: 'Sumber cahaya titik omnidirectional' },
  { key: 'spot_light', name: 'Spot Light', category: 'light', description: 'Lampu sorot panggung terarah' },
  { key: 'directional_light', name: 'Directional / Sun Light', category: 'light', description: 'Cahaya paralel seperti sinar matahari dengan bayangan' },
  { key: 'area_light', name: 'Softbox Area Light', category: 'light', description: 'Panel cahaya lembut khas fotografi studio' },
  { key: 'director_camera', name: 'Kamera Dinamis (Rig)', category: 'camera', description: 'Kamera animasi dengan jalur spline, target LookAt & kontrol FOV' },
];

function markShadows(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

/**
 * Normalizes any composite group so its bottom-center sits cleanly at y = 0
 */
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

function normalizeGeometryUvsToBounds(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos || pos.count === 0) return;
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  if (!box) return;
  const spanX = Math.max(1e-4, box.max.x - box.min.x);
  const spanY = Math.max(1e-4, box.max.y - box.min.y);
  const uvArr = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvArr[i * 2] = (pos.getX(i) - box.min.x) / spanX;
    uvArr[i * 2 + 1] = (pos.getY(i) - box.min.y) / spanY;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
}

function buildBuiltinObjectInner(
  key: string,
  isSoftwareGl: boolean,
  maxAnisotropy = 4
): { object: THREE.Object3D; defaultMat: StudioMaterialConfig } {
  const matConfig: StudioMaterialConfig = { ...DEFAULT_MATERIAL_CONFIG };

  if (
    key === 'group' ||
    key === 'empty' ||
    key === 'null' ||
    key === 'pivot' ||
    key === 'joint' ||
    key === 'container' ||
    key === 'root' ||
    key === 'rig'
  ) {
    return { object: new THREE.Group(), defaultMat: matConfig };
  }

  const worldAsset = tryBuildWorldAsset(key, isSoftwareGl, maxAnisotropy, matConfig);
  if (worldAsset) return worldAsset;

  const cartoonAsset = tryBuildCartoonAsset(key, matConfig);
  if (cartoonAsset) return cartoonAsset;

  if (key === 'cinema_camera') {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#1e232b',
      roughness: 0.65,
      metalness: 0.25,
      map: getProceduralTexture('carbon_fiber', maxAnisotropy),
    });
    const metalMat = new THREE.MeshPhysicalMaterial({
      color: '#94a3b8',
      roughness: 0.22,
      metalness: 0.92,
      anisotropy: 0.7,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.35,
      metalness: 0.1,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.05,
      metalness: 0,
      transmission: isSoftwareGl ? 0 : 0.9,
      transparent: true,
      opacity: isSoftwareGl ? 0.45 : 1,
      ior: 1.55,
      thickness: 0.6,
      clearcoat: 1,
    });

    // Main camera chassis
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 1.7), bodyMat);
    body.position.set(0, 0.7, 0);
    group.add(body);

    // Top handle
    const handleBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 1.15), metalMat);
    handleBase.position.set(0, 1.32, -0.05);
    group.add(handleBase);

    const handleFront = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.18), metalMat);
    handleFront.position.set(0, 1.22, 0.42);
    group.add(handleFront);

    // Outer lens barrel
    const barrel1 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.55, 32), metalMat);
    barrel1.rotation.x = Math.PI / 2;
    barrel1.position.set(0, 0.7, 1.05);
    group.add(barrel1);

    // Focus ring
    const focusRing = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.22, 32), bodyMat);
    focusRing.rotation.x = Math.PI / 2;
    focusRing.position.set(0, 0.7, 1.12);
    group.add(focusRing);

    // Front optical glass
    const lensGlass = new THREE.Mesh(new THREE.SphereGeometry(0.35, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), glassMat);
    lensGlass.rotation.x = Math.PI / 2;
    lensGlass.position.set(0, 0.7, 1.15);
    group.add(lensGlass);

    // Side viewfinder
    const evf = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.55, 24), bodyMat);
    evf.rotation.x = Math.PI / 2;
    evf.position.set(-0.72, 0.95, -0.35);
    group.add(evf);

    // Record button & dial
    const recBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 20), accentMat);
    recBtn.position.set(0.42, 1.18, 0.45);
    group.add(recBtn);

    // Base plate
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 1.2), metalMat);
    basePlate.position.set(0, 0.18, 0);
    group.add(basePlate);

    groundGroupAtOrigin(group);
    markShadows(group);
    matConfig.color = '#1e232b';
    matConfig.roughness = 0.5;
    matConfig.metalness = 0.4;
    return { object: group, defaultMat: matConfig };
  }

  if (key === 'drone_quad') {
    const group = new THREE.Group();
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: '#252b36',
      roughness: 0.28,
      metalness: 0.45,
      clearcoat: 0.8,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.25,
      metalness: 0.9,
    });
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.4,
      metalness: 0.2,
    });

    const core = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.28, 1.25), shellMat);
    core.position.set(0, 0.48, 0);
    group.add(core);

    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 16), shellMat);
    canopy.scale.set(0.85, 0.45, 1.25);
    canopy.position.set(0, 0.62, 0);
    group.add(canopy);

    // Gimbal camera eye
    const gimbal = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 24), alloyMat);
    gimbal.position.set(0, 0.3, 0.56);
    group.add(gimbal);

    // 4 Arms, motors, propellers, LEDs
    const armCoords: Array<[number, number]> = [
      [-0.85, 0.85],
      [0.85, 0.85],
      [-0.85, -0.85],
      [0.85, -0.85],
    ];
    armCoords.forEach(([ax, az]) => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.25, 12), shellMat);
      arm.position.set(ax * 0.5, 0.48, az * 0.5);
      arm.rotation.z = Math.PI / 2;
      arm.rotation.y = Math.atan2(-az, ax);
      group.add(arm);

      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 20), alloyMat);
      motor.position.set(ax, 0.54, az);
      group.add(motor);

      const led = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 10, 24), ledMat);
      led.rotation.x = Math.PI / 2;
      led.position.set(ax, 0.44, az);
      group.add(led);

      const prop = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.02, 0.11), bladeMat);
      prop.position.set(ax, 0.66, az);
      prop.rotation.y = (ax * az > 0) ? 0.5 : -0.5;
      group.add(prop);
    });

    // Landing skids
    [-0.45, 0.45].forEach((sx) => {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 12), alloyMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, 0.05, 0);
      group.add(skid);

      const strut1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 10), alloyMat);
      strut1.position.set(sx * 0.85, 0.24, 0.35);
      strut1.rotation.z = sx > 0 ? 0.3 : -0.3;
      group.add(strut1);

      const strut2 = strut1.clone();
      strut2.position.z = -0.35;
      group.add(strut2);
    });

    groundGroupAtOrigin(group);
    markShadows(group);
    matConfig.color = '#252b36';
    matConfig.metalness = 0.45;
    matConfig.roughness = 0.28;
    return { object: group, defaultMat: matConfig };
  }

  if (key === 'luxury_clock') {
    const group = new THREE.Group();
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: '#d4a359',
      roughness: 0.18,
      metalness: 0.95,
      anisotropy: 0.85,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: '#181c24',
      roughness: 0.65,
      metalness: 0.2,
    });
    const dialMat = new THREE.MeshStandardMaterial({
      map: createClockDialTexture(maxAnisotropy),
      roughness: 0.3,
      metalness: 0.05,
    });
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.04,
      metalness: 0,
      transmission: isSoftwareGl ? 0 : 0.92,
      transparent: true,
      opacity: isSoftwareGl ? 0.35 : 1,
      ior: 1.76,
      clearcoat: 1,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 0.75), darkMat);
    base.position.set(0, 0.11, 0);
    group.add(base);

    const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.36, 48), brassMat);
    casing.rotation.x = Math.PI / 2;
    casing.position.set(0, 1.05, 0);
    group.add(casing);

    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.07, 18, 48), brassMat);
    bezel.position.set(0, 1.05, 0.18);
    group.add(bezel);

    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.76, 48), dialMat);
    dial.position.set(0, 1.05, 0.185);
    group.add(dial);

    // Hands
    const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.02), darkMat);
    hourHand.position.set(-0.08, 1.18, 0.21);
    hourHand.rotation.z = 0.65;
    group.add(hourHand);

    const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.6, 0.02), darkMat);
    minHand.position.set(0.14, 1.24, 0.22);
    minHand.rotation.z = -0.8;
    group.add(minHand);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 20), brassMat);
    crown.position.set(0, 1.98, 0);
    group.add(crown);

    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.78, 48), crystalMat);
    glass.position.set(0, 1.05, 0.24);
    glass.renderOrder = 5;
    group.add(glass);

    groundGroupAtOrigin(group);
    markShadows(group);
    matConfig.color = '#d4a359';
    matConfig.metalness = 0.9;
    matConfig.roughness = 0.2;
    return { object: group, defaultMat: matConfig };
  }

  if (key === 'mech_arm') {
    const group = new THREE.Group();
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: '#ea580c',
      roughness: 0.3,
      metalness: 0.25,
      clearcoat: 0.7,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.35,
      metalness: 0.88,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.12,
      metalness: 0.96,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.24, 32), steelMat);
    base.position.set(0, 0.12, 0);
    group.add(base);

    // Nested kinematic joints: Base -> TurretYaw -> ShoulderPitch -> ElbowPitch -> WristRoll
    const turretPivot = new THREE.Group();
    turretPivot.name = 'mech_turret_pivot';
    turretPivot.position.set(0, 0.24, 0);
    group.add(turretPivot);

    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.42, 28), paintMat);
    turret.position.set(0, 0.21, 0);
    turretPivot.add(turret);

    const shoulderPivot = new THREE.Group();
    shoulderPivot.name = 'mech_shoulder_pivot';
    shoulderPivot.position.set(0, 0.51, 0);
    turretPivot.add(shoulderPivot);

    const shoulderJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.56, 24), steelMat);
    shoulderJoint.rotation.z = Math.PI / 2;
    shoulderPivot.add(shoulderJoint);

    const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.25, 0.34), paintMat);
    lowerArm.position.set(0, 0.57, -0.15);
    lowerArm.rotation.x = -0.25;
    shoulderPivot.add(lowerArm);

    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 16), chromeMat);
    piston.position.set(0, 0.4, 0.18);
    piston.rotation.x = -0.35;
    shoulderPivot.add(piston);

    const elbowPivot = new THREE.Group();
    elbowPivot.name = 'mech_elbow_pivot';
    elbowPivot.position.set(0, 1.15, -0.32);
    shoulderPivot.add(elbowPivot);

    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.48, 24), steelMat);
    elbow.rotation.z = Math.PI / 2;
    elbowPivot.add(elbow);

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 1.15), paintMat);
    upperArm.position.set(0, 0.12, 0.57);
    upperArm.rotation.x = 0.2;
    elbowPivot.add(upperArm);

    const wristPivot = new THREE.Group();
    wristPivot.name = 'mech_wrist_pivot';
    wristPivot.position.set(0, 0, 1.17);
    elbowPivot.add(wristPivot);

    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 20), chromeMat);
    wrist.rotation.x = Math.PI / 2;
    wristPivot.add(wrist);

    const clawL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.36), steelMat);
    clawL.position.set(-0.14, 0, 0.23);
    clawL.rotation.y = -0.2;
    wristPivot.add(clawL);

    const clawR = clawL.clone();
    clawR.position.x = 0.14;
    clawR.rotation.y = 0.2;
    wristPivot.add(clawR);

    groundGroupAtOrigin(group);
    markShadows(group);
    matConfig.color = '#ea580c';
    matConfig.metalness = 0.35;
    matConfig.roughness = 0.3;
    return { object: group, defaultMat: matConfig };
  }

  if (key === 'sports_coupe') {
    const group = new THREE.Group();
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: '#0ea5e9',
      roughness: 0.22,
      metalness: 0.75,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#0f172a',
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.82,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: '#17191f',
      roughness: 0.85,
      metalness: 0.05,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.2,
      metalness: 0.92,
    });
    const headLightMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#e0f2fe',
      emissiveIntensity: 1.5,
    });
    const tailLightMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 1.5,
    });

    // Side profile ExtrudeGeometry for sleek coupe silhouette
    const shape = new THREE.Shape();
    shape.moveTo(-1.85, 0.22);
    shape.lineTo(1.85, 0.22);
    shape.lineTo(1.92, 0.45);
    shape.lineTo(1.55, 0.65);
    shape.lineTo(0.75, 0.72);
    shape.lineTo(0.15, 1.12);
    shape.lineTo(-0.75, 1.12);
    shape.lineTo(-1.45, 0.76);
    shape.lineTo(-1.92, 0.68);
    shape.lineTo(-1.95, 0.34);
    shape.closePath();

    const chassisGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.48,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.08,
      bevelSegments: 3,
    });
    chassisGeo.center();
    const chassis = new THREE.Mesh(chassisGeo, paintMat);
    chassis.rotation.y = Math.PI / 2;
    chassis.position.set(0, 0.68, 0);
    group.add(chassis);

    // Cabin canopy
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.42, 1.5), glassMat);
    cabin.position.set(0, 1.0, -0.15);
    group.add(cabin);

    // Rear spoiler
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.28), tireMat);
    spoiler.position.set(0, 1.04, -1.78);
    group.add(spoiler);

    // Lights
    [-0.56, 0.56].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.08), headLightMat);
      hl.position.set(lx, 0.54, 1.98);
      group.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.08), tailLightMat);
      tl.position.set(lx, 0.66, -1.96);
      group.add(tl);
    });

    // 4 Wheels
    const wheelCoords: Array<[number, number]> = [
      [-0.82, 1.18],
      [0.82, 1.18],
      [-0.82, -1.18],
      [0.82, -1.18],
    ];
    wheelCoords.forEach(([wx, wz]) => {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 28), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, 0.34, wz);
      group.add(tire);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 16), rimMat);
      rim.rotation.z = Math.PI / 2;
      rim.position.set(wx, 0.34, wz);
      group.add(rim);
    });

    groundGroupAtOrigin(group);
    markShadows(group);
    matConfig.color = '#0ea5e9';
    matConfig.clearcoat = 1;
    matConfig.metalness = 0.75;
    matConfig.roughness = 0.22;
    return { object: group, defaultMat: matConfig };
  }

  if (key === 'studio_lamp') {
    const group = new THREE.Group();
    const darkMetal = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.45,
      metalness: 0.75,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.25,
      metalness: 0.88,
    });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fbbf24',
      emissiveIntensity: 2.0,
      roughness: 0.1,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.14, 32), darkMetal);
    base.position.set(0, 0.07, 0);
    group.add(base);

    const strut1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.35, 16), darkMetal);
    strut1.position.set(0, 0.72, -0.2);
    strut1.rotation.x = -0.28;
    group.add(strut1);

    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 16), brassMat);
    joint.position.set(0, 1.35, -0.38);
    group.add(joint);

    const strut2 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 16), darkMetal);
    strut2.position.set(0, 1.72, 0.05);
    strut2.rotation.x = 0.85;
    group.add(strut2);

    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.56, 32, 1, true), darkMetal);
    shade.material.side = THREE.DoubleSide;
    shade.position.set(0, 1.92, 0.56);
    shade.rotation.x = 0.65;
    group.add(shade);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 20), bulbMat);
    bulb.position.set(0, 1.82, 0.62);
    group.add(bulb);

    groundGroupAtOrigin(group);
    markShadows(group);
    matConfig.color = '#1e293b';
    matConfig.metalness = 0.75;
    return { object: group, defaultMat: matConfig };
  }

  if (key === 'realistic_tree_hd') {
    const group = buildRealisticTreeHD(maxAnisotropy, isSoftwareGl);
    groundGroupAtOrigin(group);
    markShadows(group);
    matConfig.color = '#346e2b';
    matConfig.roughness = 0.68;
    matConfig.doubleSided = true;
    return { object: group, defaultMat: matConfig };
  }

  if (key === 'pine_diorama') {
    const group = new THREE.Group();
    const soilMat = new THREE.MeshStandardMaterial({ color: '#3f362d', roughness: 0.92, metalness: 0.02 });
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#5c3a21',
      roughness: 0.88,
      map: getProceduralTexture('wood_grain', maxAnisotropy),
    });
    const rockMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.82, flatShading: true });

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.22, 32), soilMat);
    plinth.position.set(0, 0.11, 0);
    group.add(plinth);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.25, 14), trunkMat);
    trunk.position.set(0, 0.82, 0);
    group.add(trunk);

    const foliageColors = ['#14532d', '#166534', '#15803d', '#22c55e'];
    for (let i = 0; i < 4; i++) {
      const fMat = new THREE.MeshStandardMaterial({
        color: foliageColors[i],
        roughness: 0.75,
        flatShading: true,
      });
      const tier = new THREE.Mesh(new THREE.ConeGeometry(0.95 - i * 0.18, 0.95 - i * 0.1, 10), fMat);
      tier.position.set(0, 1.35 + i * 0.48, 0);
      tier.rotation.y = i * 0.4;
      group.add(tier);
    }

    // Ground rocks
    const rockCoords: Array<[number, number, number]> = [
      [0.62, 0.26, 0.35],
      [-0.55, 0.22, -0.4],
      [0.35, 0.2, -0.62],
    ];
    rockCoords.forEach(([rx, rs, rz]) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
      rock.position.set(rx, 0.26, rz);
      rock.rotation.set(rx, rs, rz);
      group.add(rock);
    });

    groundGroupAtOrigin(group);
    markShadows(group);
    matConfig.color = '#166534';
    matConfig.roughness = 0.75;
    return { object: group, defaultMat: matConfig };
  }

  if (key === 'stage_plinth') {
    const group = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#1e2430',
      roughness: 0.35,
      metalness: 0.25,
      map: getProceduralTexture('marble', maxAnisotropy),
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.25, 0.28, 48), stoneMat);
    base.position.set(0, 0.14, 0);
    group.add(base);

    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(2.01, 0.03, 12, 64), ringMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.set(0, 0.28, 0);
    group.add(glowRing);

    const topDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 0.1, 48), stoneMat);
    topDisc.position.set(0, 0.33, 0);
    group.add(topDisc);

    groundGroupAtOrigin(group);
    markShadows(group);
    matConfig.color = '#1e2430';
    return { object: group, defaultMat: matConfig };
  }

  if (key === 'realistic_human') {
    const group = new THREE.Group();

    const skinMat = new THREE.MeshPhysicalMaterial({
      color: '#f2cbb0',
      map: createHumanSkinTexture(maxAnisotropy),
      roughness: 0.52,
      metalness: 0.0,
      clearcoat: 0.16,
      clearcoatRoughness: 0.55,
      sheen: 0.35,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color('#fca5a5'),
    });

    const lipMat = new THREE.MeshStandardMaterial({
      color: '#b8685c',
      roughness: 0.42,
      metalness: 0.02,
    });

    const hairMat = new THREE.MeshPhysicalMaterial({
      color: '#1f1510',
      roughness: 0.42,
      metalness: 0.08,
      clearcoat: 0.32,
      clearcoatRoughness: 0.45,
    });

    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: createHumanEyeTexture(maxAnisotropy),
      roughness: 0.05,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });

    const jacketMat = new THREE.MeshPhysicalMaterial({
      color: '#2c3a52',
      map: createFabricWeaveTexture('#f1f5f9', maxAnisotropy),
      roughness: 0.84,
      metalness: 0.04,
      sheen: 0.45,
      sheenRoughness: 0.75,
    });

    const shirtMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.9,
      metalness: 0.0,
    });

    const pantsMat = new THREE.MeshStandardMaterial({
      color: '#1b2230',
      map: createFabricWeaveTexture('#1b2230', maxAnisotropy),
      roughness: 0.88,
      metalness: 0.03,
    });

    const leatherMat = new THREE.MeshPhysicalMaterial({
      color: '#2b1b12',
      roughness: 0.36,
      metalness: 0.08,
      clearcoat: 0.35,
    });

    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.16,
      metalness: 0.94,
    });

    const soleMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.52,
      metalness: 0.02,
    });

    // Keep natural anatomy/footwear untouched when a node-level color tint is applied (only recolor outfit top)
    for (const fixedMat of [skinMat, lipMat, hairMat, eyeMat, pantsMat, leatherMat, chromeMat, soleMat]) {
      fixedMat.userData.preserveBaseColor = true;
    }

    // Articulated Character Rig Root (pelvis pivot at hip height y = 0.86)
    const bodyRoot = new THREE.Group();
    bodyRoot.position.set(0, 0.86, 0);
    group.add(bodyRoot);

    // Pelvis, Belt & Metallic Buckle attached to bodyRoot
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.162, 0.15, 28), pantsMat);
    pelvis.scale.set(1.16, 1, 0.74);
    pelvis.position.set(0, -0.02, 0);
    bodyRoot.add(pelvis);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.164, 0.164, 0.045, 28), leatherMat);
    belt.scale.set(1.16, 1, 0.75);
    belt.position.set(0, 0.03, 0);
    bodyRoot.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.052, 0.024), chromeMat);
    buckle.position.set(0, 0.03, 0.125);
    bodyRoot.add(buckle);

    // Upper body pivot (spine/waist at y = 0.02 relative to bodyRoot)
    const upperBody = new THREE.Group();
    upperBody.position.set(0, 0.02, 0);
    bodyRoot.add(upperBody);

    // 1. Torso / Studio Jacket (LatheGeometry with anatomical waist-to-chest flare)
    const torsoProfile = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.15, 0.02),
      new THREE.Vector2(0.142, 0.14),
      new THREE.Vector2(0.168, 0.32),
      new THREE.Vector2(0.195, 0.48),
      new THREE.Vector2(0.145, 0.57),
      new THREE.Vector2(0.08, 0.59),
      new THREE.Vector2(0.01, 0.59),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoProfile, 32);
    torsoGeo.scale(1.18, 1.0, 0.74);
    const torso = new THREE.Mesh(torsoGeo, jacketMat);
    torso.position.set(0, 0.0, 0);
    upperBody.add(torso);

    // Inner crew shirt V-panel + collar
    const innerShirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.11, 0.24, 20),
      shirtMat
    );
    innerShirt.scale.set(1.05, 1, 0.78);
    innerShirt.position.set(0, 0.48, 0.04);
    upperBody.add(innerShirt);

    // Jacket front zipper + collar trim
    const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.38, 0.025), chromeMat);
    zipper.position.set(0, 0.19, 0.135);
    upperBody.add(zipper);

    const collarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.07, 0.56, 0.075),
      new THREE.Vector3(-0.09, 0.59, 0.0),
      new THREE.Vector3(0, 0.6, -0.09),
      new THREE.Vector3(0.09, 0.59, 0.0),
      new THREE.Vector3(0.07, 0.56, 0.075),
    ]);
    const collar = new THREE.Mesh(
      new THREE.TubeGeometry(collarCurve, 24, 0.026, 10, false),
      jacketMat
    );
    upperBody.add(collar);

    // 3. Neck (LatheGeometry)
    const neckProfile = [
      new THREE.Vector2(0.064, 0),
      new THREE.Vector2(0.056, 0.06),
      new THREE.Vector2(0.054, 0.12),
      new THREE.Vector2(0.058, 0.15),
    ];
    const neck = new THREE.Mesh(new THREE.LatheGeometry(neckProfile, 24), skinMat);
    neck.position.set(0, 0.56, 0.01);
    upperBody.add(neck);

    // 4. Anatomically Contoured Head Group (hinged at skull base / top of neck y = 0.685)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.685, 0.014);
    upperBody.add(headGroup);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.118, 32, 24), skinMat);
    cranium.scale.set(0.92, 1.08, 1.02);
    cranium.position.set(0, 0.115, 0);
    headGroup.add(cranium);

    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.048, 0.11, 20), skinMat);
    jaw.scale.set(0.9, 1, 0.95);
    jaw.position.set(0, 0.04, 0.018);
    headGroup.add(jaw);

    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.044, 20, 16), skinMat);
    chin.scale.set(0.95, 0.72, 0.9);
    chin.position.set(0, -0.007, 0.054);
    headGroup.add(chin);

    // Nose bridge + tip
    const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.055, 0.032), skinMat);
    noseBridge.position.set(0, 0.11, 0.112);
    noseBridge.rotation.x = -0.22;
    headGroup.add(noseBridge);

    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 14), skinMat);
    noseTip.position.set(0, 0.085, 0.125);
    headGroup.add(noseTip);

    // Lips
    const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.03, 4, 10), lipMat);
    upperLip.rotation.z = Math.PI / 2;
    upperLip.position.set(0, 0.047, 0.105);
    headGroup.add(upperLip);

    const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.024, 4, 10), lipMat);
    lowerLip.name = 'human_mouth';
    lowerLip.rotation.z = Math.PI / 2;
    lowerLip.position.set(0, 0.035, 0.102);
    headGroup.add(lowerLip);

    // Eyes with Iris Disc + Eyelids + Brows
    [-0.042, 0.042].forEach((ex) => {
      const eyeSphere = new THREE.Mesh(new THREE.CircleGeometry(0.018, 24), eyeMat);
      eyeSphere.position.set(ex, 0.127, 0.108);
      eyeSphere.rotation.y = ex > 0 ? 0.14 : -0.14;
      headGroup.add(eyeSphere);

      const eyelid = new THREE.Mesh(
        new THREE.TorusGeometry(0.019, 0.004, 8, 16, Math.PI),
        skinMat
      );
      eyelid.position.set(ex, 0.128, 0.106);
      eyelid.rotation.y = ex > 0 ? 0.14 : -0.14;
      headGroup.add(eyelid);

      const browCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ex - 0.02, 0.153, 0.105),
        new THREE.Vector3(ex, 0.16, 0.112),
        new THREE.Vector3(ex + 0.02, 0.153, 0.105),
      ]);
      const brow = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 10, 0.0045, 6, false), hairMat);
      headGroup.add(brow);
    });

    // Ears
    [-0.108, 0.108].forEach((earX) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 14), skinMat);
      ear.scale.set(0.38, 0.95, 0.65);
      ear.position.set(earX, 0.11, -0.005);
      headGroup.add(ear);
    });

    // Styled Hair Cap + Swept Hair Strands
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.123, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairCap.scale.set(0.94, 1.08, 1.05);
    hairCap.rotation.x = -0.32;
    hairCap.position.set(0, 0.127, -0.008);
    headGroup.add(hairCap);

    for (let s = -2; s <= 2; s++) {
      const strandCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.026, 0.25, -0.01),
        new THREE.Vector3(s * 0.028 + 0.01, 0.23, 0.075),
        new THREE.Vector3(s * 0.024 + 0.015, 0.183, 0.112 - Math.abs(s) * 0.008),
      ]);
      const strand = new THREE.Mesh(new THREE.TubeGeometry(strandCurve, 12, 0.017, 8, false), hairMat);
      headGroup.add(strand);
    }

    // 5. Articulated Arms & Sculpted Hands (Shoulder -> Elbow -> Wrist -> Hand)
    const buildArm = (side: -1 | 1) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(side * 0.225, 0.5, 0);
      armGroup.rotation.z = side * 0.14;
      upperBody.add(armGroup);

      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 16), jacketMat);
      armGroup.add(shoulder);

      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.34, 20), jacketMat);
      sleeve.position.set(0, -0.17, 0);
      armGroup.add(sleeve);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.04, 20), leatherMat);
      cuff.position.set(0, -0.34, 0);
      armGroup.add(cuff);

      const forearmGroup = new THREE.Group();
      forearmGroup.position.set(0, -0.34, 0);
      forearmGroup.rotation.x = -0.18;
      armGroup.add(forearmGroup);

      const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), leatherMat);
      forearmGroup.add(elbowCap);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.034, 0.25, 18), skinMat);
      forearm.position.set(0, -0.12, 0);
      forearmGroup.add(forearm);

      // Wrist pivot at exact distal end of forearm
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.245, 0);
      forearmGroup.add(handGroup);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.082, 0.066), skinMat);
      palm.position.set(0, -0.03, 0.005);
      handGroup.add(palm);

      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.032, 4, 8), skinMat);
      thumb.position.set(-side * 0.022, -0.02, 0.035);
      thumb.rotation.x = 0.45;
      thumb.rotation.z = side * 0.35;
      handGroup.add(thumb);

      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.036, 4, 8), skinMat);
        finger.position.set(0, -0.083, -0.018 + f * 0.014);
        finger.rotation.z = -side * 0.16;
        handGroup.add(finger);
      }

      return { armGroup, forearmGroup, handGroup };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    // 6. Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Ankle -> Sneaker)
    const soleShape = new THREE.Shape();
    soleShape.moveTo(-0.058, -0.09);
    soleShape.quadraticCurveTo(0, -0.11, 0.058, -0.09);
    soleShape.lineTo(0.062, 0.12);
    soleShape.quadraticCurveTo(0, 0.175, -0.062, 0.12);
    soleShape.closePath();

    const buildLeg = (side: -1 | 1) => {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(side * 0.105, -0.04, 0);
      bodyRoot.add(hipPivot);

      const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 14), pantsMat);
      hipJoint.scale.set(0.95, 1, 1.02);
      hipPivot.add(hipJoint);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.064, 0.39, 20), pantsMat);
      thigh.scale.set(0.96, 1, 1.05);
      thigh.position.set(0, -0.195, 0);
      hipPivot.add(thigh);

      // Knee Pivot
      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.39, 0);
      hipPivot.add(kneePivot);

      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.063, 14, 12), pantsMat);
      kneePivot.add(kneeCap);

      const shinProfile = [
        new THREE.Vector2(0.046, 0.0),
        new THREE.Vector2(0.055, 0.14),
        new THREE.Vector2(0.065, 0.26),
        new THREE.Vector2(0.061, 0.37),
      ];
      const shin = new THREE.Mesh(new THREE.LatheGeometry(shinProfile, 20), pantsMat);
      shin.scale.set(0.95, 1, 1.04);
      shin.position.set(0, -0.37, 0);
      kneePivot.add(shin);

      // Ankle / Foot Pivot
      const footPivot = new THREE.Group();
      footPivot.position.set(0, -0.37, 0);
      kneePivot.add(footPivot);

      const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
        depth: 0.032,
        bevelEnabled: true,
        bevelSize: 0.008,
        bevelThickness: 0.008,
        bevelSegments: 2,
      });
      soleGeo.rotateX(Math.PI / 2);
      const sole = new THREE.Mesh(soleGeo, soleMat);
      sole.position.set(0, -0.02, 0.035);
      footPivot.add(sole);

      const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.12, 6, 16), leatherMat);
      shoeUpper.rotation.x = Math.PI / 2;
      shoeUpper.scale.set(1.02, 1.0, 0.78);
      shoeUpper.position.set(0, 0.006, 0.035);
      footPivot.add(shoeUpper);

      return { hipPivot, kneePivot, footPivot };
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);

    // Explicit attachment sockets so props/tools snap directly to animated hands/head/torso
    const handRSocket = new THREE.Group();
    handRSocket.name = 'socket_handR';
    handRSocket.position.set(0, -0.048, 0.028);
    rightArm.handGroup.add(handRSocket);

    const handLSocket = new THREE.Group();
    handLSocket.name = 'socket_handL';
    handLSocket.position.set(0, -0.048, 0.028);
    leftArm.handGroup.add(handLSocket);

    const headSocket = new THREE.Group();
    headSocket.name = 'socket_head';
    headSocket.position.set(0, 0.25, 0);
    headGroup.add(headSocket);

    const backSocket = new THREE.Group();
    backSocket.name = 'socket_back';
    backSocket.position.set(0, 0.34, -0.14);
    upperBody.add(backSocket);

    const chestSocket = new THREE.Group();
    chestSocket.name = 'socket_chest';
    chestSocket.position.set(0, 0.34, 0.13);
    upperBody.add(chestSocket);

    groundGroupAtOrigin(group);
    markShadows(group);

    // Store hierarchical rig refs AFTER grounding so baseBodyY is exact
    const rigRefs: HumanRigRefs = {
      bodyRoot,
      upperBody,
      head: headGroup,
      armL: leftArm.armGroup,
      forearmL: leftArm.forearmGroup,
      handL: leftArm.handGroup,
      armR: rightArm.armGroup,
      forearmR: rightArm.forearmGroup,
      handR: rightArm.handGroup,
      legL: leftLeg.hipPivot,
      kneeL: leftLeg.kneePivot,
      footL: leftLeg.footPivot,
      legR: rightLeg.hipPivot,
      kneeR: rightLeg.kneePivot,
      footR: rightLeg.footPivot,
      baseBodyY: bodyRoot.position.y,
      sockets: {
        handR: handRSocket,
        handL: handLSocket,
        head: headSocket,
        back: backSocket,
        chest: chestSocket,
      },
    };
    group.userData.humanRig = rigRefs;

    matConfig.color = '#2c3a52';
    matConfig.roughness = 0.72;
    matConfig.metalness = 0.05;
    return { object: group, defaultMat: matConfig };
  }

  // Lights
  if (key === 'point_light') {
    const lightGroup = new THREE.Group();
    const light = new THREE.PointLight('#fff4e0', 4, 25, 1.5);
    light.position.set(0, 0, 0);
    light.castShadow = !isSoftwareGl;
    lightGroup.add(light);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#fde68a' })
    );
    bulb.userData.isHelperMesh = true;
    lightGroup.add(bulb);
    matConfig.color = '#fff4e0';
    return { object: lightGroup, defaultMat: matConfig };
  }

  if (key === 'spot_light') {
    const lightGroup = new THREE.Group();
    const light = new THREE.SpotLight('#ffffff', 6, 35, Math.PI / 5, 0.4, 1.5);
    light.position.set(0, 0, 0);
    light.castShadow = !isSoftwareGl;
    lightGroup.add(light);
    lightGroup.add(light.target);
    light.target.position.set(0, -3, 0);

    const housing = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.42, 16),
      new THREE.MeshBasicMaterial({ color: '#fde68a', wireframe: true })
    );
    housing.userData.isHelperMesh = true;
    housing.userData.isLightTintHelper = true;
    lightGroup.add(housing);
    matConfig.color = '#ffffff';
    return { object: lightGroup, defaultMat: matConfig };
  }

  if (key === 'directional_light') {
    const lightGroup = new THREE.Group();
    const light = new THREE.DirectionalLight('#fff5db', 2.4);
    light.position.set(0, 0, 0);
    light.castShadow = !isSoftwareGl;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.camera.left = -16;
    light.shadow.camera.right = 16;
    light.shadow.camera.top = 16;
    light.shadow.camera.bottom = -16;
    light.shadow.camera.far = 60;
    light.shadow.bias = -0.0005;
    lightGroup.add(light);
    lightGroup.add(light.target);
    light.target.position.set(0, -4, 0);

    const sunCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.24, 1),
      new THREE.MeshBasicMaterial({ color: '#fde68a' })
    );
    sunCore.userData.isHelperMesh = true;
    sunCore.userData.isLightTintHelper = true;
    lightGroup.add(sunCore);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.4, 24),
      new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide })
    );
    ring.rotation.x = Math.PI / 2;
    ring.userData.isHelperMesh = true;
    lightGroup.add(ring);

    const ray = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8),
      new THREE.MeshBasicMaterial({ color: '#fde68a' })
    );
    ray.position.y = -0.55;
    ray.userData.isHelperMesh = true;
    lightGroup.add(ray);

    matConfig.color = '#fff5db';
    return { object: lightGroup, defaultMat: matConfig };
  }

  if (key === 'area_light') {
    const lightGroup = new THREE.Group();
    if (!isSoftwareGl) {
      const rect = new THREE.RectAreaLight('#ffffff', 5.0, 2.6, 1.6);
      rect.lookAt(0, -1, 0);
      lightGroup.add(rect);
    } else {
      const fallback = new THREE.PointLight('#ffffff', 4.5, 22, 1.4);
      lightGroup.add(fallback);
    }

    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.6),
      new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide })
    );
    panel.rotation.x = Math.PI / 2;
    panel.userData.isHelperMesh = true;
    panel.userData.isLightTintHelper = true;
    lightGroup.add(panel);

    const back = new THREE.Mesh(
      new THREE.BoxGeometry(2.72, 0.14, 1.72),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.6 })
    );
    back.position.y = 0.08;
    back.userData.isHelperMesh = true;
    lightGroup.add(back);

    matConfig.color = '#ffffff';
    return { object: lightGroup, defaultMat: matConfig };
  }

  // Explainer & Storytelling 3D Assets (Reels / YouTube Shorts)
  if (key === 'explainer_arrow_3d') {
    const grp = new THREE.Group();
    const arrowMat = new THREE.MeshPhysicalMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.25,
      clearcoat: 0.6,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fde68a',
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.35, 24), arrowMat);
    shaft.rotation.z = -Math.PI / 2;
    shaft.position.set(-0.35, 0.85, 0);
    shaft.castShadow = true;
    grp.add(shaft);

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 24), arrowMat);
    head.rotation.z = -Math.PI / 2;
    head.position.set(0.62, 0.85, 0);
    head.castShadow = true;
    grp.add(head);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 12, 28), trimMat);
    collar.rotation.y = Math.PI / 2;
    collar.position.set(0.24, 0.85, 0);
    grp.add(collar);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), trimMat);
    tail.position.set(-1.02, 0.85, 0);
    grp.add(tail);

    matConfig.color = '#f59e0b';
    matConfig.emissive = '#f59e0b';
    matConfig.emissiveIntensity = 0.45;
    return { object: grp, defaultMat: matConfig };
  }

  if (key === 'explainer_callout_pin') {
    const grp = new THREE.Group();
    const pinMat = new THREE.MeshPhysicalMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.15,
      clearcoat: 0.85,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fef2f2',
      emissiveIntensity: 0.5,
      roughness: 0.15,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#f87171',
      emissive: '#ef4444',
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.08, 32), pinMat);
    tip.rotation.x = Math.PI;
    tip.position.y = 0.62;
    tip.castShadow = true;
    grp.add(tip);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.48, 32, 24), pinMat);
    bulb.position.y = 1.25;
    bulb.castShadow = true;
    grp.add(bulb);

    const innerFront = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.99, 24), coreMat);
    innerFront.rotation.x = Math.PI / 2;
    innerFront.position.y = 1.25;
    grp.add(innerFront);

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.032, 12, 40), ringMat);
    ring1.rotation.x = Math.PI / 2;
    ring1.position.y = 0.04;
    grp.add(ring1);

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.02, 10, 48), ringMat);
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = 0.03;
    grp.add(ring2);

    matConfig.color = '#ef4444';
    return { object: grp, defaultMat: matConfig };
  }

  if (key === 'explainer_route_arc') {
    const grp = new THREE.Group();
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-2.1, 0.18, 0),
      new THREE.Vector3(0, 2.25, 0),
      new THREE.Vector3(2.1, 0.18, 0)
    );
    const tubeMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.3,
    });
    const arcMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 44, 0.065, 12, false), tubeMat);
    arcMesh.castShadow = true;
    grp.add(arcMesh);

    // Directional arrow near the apex
    const tipMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });
    const apexArrow = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 18), tipMat);
    apexArrow.position.set(0.05, 1.21, 0);
    apexArrow.rotation.z = -Math.PI / 2;
    grp.add(apexArrow);

    // Start (emerald) and End (amber) anchor nodes
    const startMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });
    const startNode = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 16), startMat);
    startNode.position.set(-2.1, 0.2, 0);
    grp.add(startNode);
    const startRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.028, 10, 32), startMat);
    startRing.rotation.x = Math.PI / 2;
    startRing.position.set(-2.1, 0.04, 0);
    grp.add(startRing);

    const endNode = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 16), tipMat);
    endNode.position.set(2.1, 0.2, 0);
    grp.add(endNode);
    const endRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.028, 10, 32), tipMat);
    endRing.rotation.x = Math.PI / 2;
    endRing.position.set(2.1, 0.04, 0);
    grp.add(endRing);

    matConfig.color = '#38bdf8';
    return { object: grp, defaultMat: matConfig };
  }

  if (key === 'explainer_chart_bars') {
    const grp = new THREE.Group();
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.45,
      metalness: 0.4,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 1.15), baseMat);
    base.position.y = 0.07;
    base.receiveShadow = true;
    base.castShadow = true;
    grp.add(base);

    const bars = [
      { x: -1.05, h: 0.72, color: '#38bdf8' },
      { x: -0.35, h: 1.25, color: '#818cf8' },
      { x: 0.35, h: 1.78, color: '#34d399' },
      { x: 1.05, h: 2.45, color: '#fbbf24' },
    ];
    bars.forEach((b) => {
      const bm = new THREE.MeshPhysicalMaterial({
        color: b.color,
        emissive: b.color,
        emissiveIntensity: 0.24,
        roughness: 0.2,
        metalness: 0.15,
        clearcoat: 0.8,
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.48, b.h, 0.48), bm);
      m.position.set(b.x, 0.14 + b.h / 2, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      grp.add(m);
    });

    // Subtle rising trend rail behind bars
    const trendCurve = new THREE.LineCurve3(
      new THREE.Vector3(-1.1, 1.05, 0.34),
      new THREE.Vector3(1.1, 2.75, 0.34)
    );
    const trendMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
    });
    const trendBar = new THREE.Mesh(new THREE.TubeGeometry(trendCurve, 8, 0.035, 8, false), trendMat);
    grp.add(trendBar);

    matConfig.color = '#34d399';
    return { object: grp, defaultMat: matConfig };
  }

  if (key === 'explainer_check_badge') {
    const grp = new THREE.Group();
    const discMat = new THREE.MeshPhysicalMaterial({
      color: '#10b981',
      emissive: '#059669',
      emissiveIntensity: 0.32,
      roughness: 0.22,
      metalness: 0.2,
      clearcoat: 0.8,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#d1fae5',
      metalness: 0.65,
      roughness: 0.2,
    });
    const checkMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ecfdf5',
      emissiveIntensity: 0.6,
      roughness: 0.15,
    });

    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.18, 40), discMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.y = 1.05;
    disc.castShadow = true;
    grp.add(disc);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.065, 16, 48), rimMat);
    rim.position.y = 1.05;
    grp.add(rim);

    // 3D checkmark visible from both front & back
    const shortLeg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.28), checkMat);
    shortLeg.position.set(-0.22, 0.98, 0);
    shortLeg.rotation.z = -Math.PI / 4;
    grp.add(shortLeg);

    const longLeg = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.15, 0.28), checkMat);
    longLeg.position.set(0.16, 1.1, 0);
    longLeg.rotation.z = Math.PI / 4;
    grp.add(longLeg);

    matConfig.color = '#10b981';
    return { object: grp, defaultMat: matConfig };
  }

  if (key === 'explainer_earth_globe') {
    const grp = new THREE.Group();
    // Procedural stylized Earth canvas texture (ocean + continents + polar caps)
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#0ea5e9');
      grad.addColorStop(0.5, '#0369a1');
      grad.addColorStop(1, '#0c4a6e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);

      // Subtle latitude/longitude grid
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
      ctx.lineWidth = 1;
      for (let x = 0; x < 512; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      for (let y = 0; y < 256; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }

      // Stylized continent blobs (Americas, Europe/Africa, Asia, Indonesia/Australia)
      ctx.fillStyle = '#22c55e';
      const blobs: Array<[number, number, number, number]> = [
        [108, 86, 48, 36],
        [146, 152, 26, 44],
        [258, 78, 34, 24],
        [268, 134, 34, 42],
        [348, 84, 68, 38],
        [394, 140, 24, 10], // Nusantara / SE Asia
        [418, 174, 30, 22], // Australia
      ];
      for (const [bx, by, rx, ry] of blobs) {
        ctx.beginPath();
        ctx.ellipse(bx, by, rx, ry, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      // Polar ice caps
      ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
      ctx.fillRect(0, 0, 512, 16);
      ctx.fillRect(0, 240, 512, 16);
    }
    const earthTex = new THREE.CanvasTexture(c);
    earthTex.colorSpace = THREE.SRGBColorSpace;
    earthTex.anisotropy = Math.min(4, maxAnisotropy);

    const earthMat = new THREE.MeshPhysicalMaterial({
      map: earthTex,
      roughness: 0.42,
      metalness: 0.08,
      clearcoat: 0.35,
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.95, 40, 28), earthMat);
    sphere.position.y = 1.25;
    sphere.rotation.z = 0.28;
    sphere.castShadow = true;
    grp.add(sphere);

    const orbitMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.6,
    });
    const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.028, 12, 64), orbitMat);
    orbitRing.position.y = 1.25;
    orbitRing.rotation.set(1.15, 0.25, 0);
    grp.add(orbitRing);

    const standMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.35,
      metalness: 0.75,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.14, 32), standMat);
    base.position.y = 0.07;
    base.receiveShadow = true;
    grp.add(base);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.28, 16), standMat);
    stem.position.y = 0.22;
    grp.add(stem);

    matConfig.color = '#0ea5e9';
    return { object: grp, defaultMat: matConfig };
  }

  if (key === 'director_camera') {
    const camGroup = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.7 });
    const accentMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.5 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.62), bodyMat);
    camGroup.add(body);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.28, 20), bodyMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0, -0.42);
    camGroup.add(lens);

    const recLight = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), accentMat);
    recLight.position.set(0.18, 0.2, -0.2);
    camGroup.add(recLight);

    // Wireframe frustum cone pointing along -Z (standard Three.js camera forward)
    const frustumGeo = new THREE.ConeGeometry(0.55, 1.1, 4, 1, true);
    frustumGeo.rotateX(-Math.PI / 2);
    frustumGeo.rotateZ(Math.PI / 4);
    frustumGeo.translate(0, 0, -1.05);
    const frustum = new THREE.Mesh(
      frustumGeo,
      new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: true, transparent: true, opacity: 0.55 })
    );
    frustum.userData.isHelperMesh = true;
    camGroup.add(frustum);

    camGroup.userData.isDirectorCamera = true;
    matConfig.color = '#f59e0b';
    return { object: camGroup, defaultMat: matConfig };
  }

  // Primitives & 2D Shapes
  if (key === 'banner_2d') {
    const tex = create2DMotionBannerTexture(maxAnisotropy);
    const bannerGeo = new THREE.PlaneGeometry(3.8, 1.9);
    const bannerMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      side: THREE.DoubleSide,
    });
    const bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
    bannerMesh.position.y = 1.6;
    matConfig.doubleSided = true;
    matConfig.color = '#ffffff';
    return { object: bannerMesh, defaultMat: matConfig };
  }

  if (key === 'callout_3d') {
    const obj = createCallout3DObject({}, maxAnisotropy);
    matConfig.doubleSided = true;
    matConfig.color = '#ffffff';
    return { object: obj, defaultMat: matConfig };
  }

  if (key === 'counter_3d') {
    const obj = createAnimatedCounterObject({}, maxAnisotropy);
    matConfig.doubleSided = true;
    matConfig.color = '#ffffff';
    return { object: obj, defaultMat: matConfig };
  }

  if (key === 'flow_arrow_3d') {
    const obj = createFlowArrow3DObject({}, maxAnisotropy);
    matConfig.doubleSided = true;
    matConfig.color = '#ffffff';
    return { object: obj, defaultMat: matConfig };
  }

  if (key === 'pie_chart_3d') {
    const obj = createPieChart3DObject({}, maxAnisotropy);
    matConfig.doubleSided = true;
    matConfig.color = '#ffffff';
    return { object: obj, defaultMat: matConfig };
  }

  const isFlat2D =
    key === 'plane_2d' ||
    key === 'circle_2d' ||
    key === 'ring_2d' ||
    key === 'triangle_2d' ||
    key === 'rounded_rect_2d';

  let geo: THREE.BufferGeometry;
  if (key === 'sphere') {
    geo = new THREE.SphereGeometry(0.75, 32, 24);
  } else if (key === 'cylinder') {
    geo = new THREE.CylinderGeometry(0.6, 0.6, 1.4, 32, 4);
  } else if (key === 'cone') {
    geo = new THREE.ConeGeometry(0.7, 1.4, 32, 4);
  } else if (key === 'torus') {
    geo = new THREE.TorusGeometry(0.65, 0.24, 20, 48);
  } else if (key === 'torus_knot') {
    geo = new THREE.TorusKnotGeometry(0.55, 0.18, 100, 16);
  } else if (key === 'icosahedron') {
    geo = new THREE.IcosahedronGeometry(0.75, 1);
  } else if (key === 'capsule') {
    geo = new THREE.CapsuleGeometry(0.45, 0.7, 8, 24);
  } else if (key === 'plane_2d') {
    geo = new THREE.PlaneGeometry(1.8, 1.8, 8, 8);
  } else if (key === 'circle_2d') {
    geo = new THREE.CircleGeometry(0.85, 48);
  } else if (key === 'ring_2d') {
    geo = new THREE.RingGeometry(0.62, 0.92, 48);
  } else if (key === 'triangle_2d') {
    const tri = new THREE.Shape();
    const r = 0.95;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) tri.moveTo(x, y);
      else tri.lineTo(x, y);
    }
    tri.closePath();
    geo = new THREE.ShapeGeometry(tri);
    normalizeGeometryUvsToBounds(geo);
  } else if (key === 'rounded_rect_2d') {
    const w = 1.9;
    const h = 1.1;
    const rr = 0.22;
    const rs = new THREE.Shape();
    rs.moveTo(-w / 2 + rr, -h / 2);
    rs.lineTo(w / 2 - rr, -h / 2);
    rs.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + rr);
    rs.lineTo(w / 2, h / 2 - rr);
    rs.quadraticCurveTo(w / 2, h / 2, w / 2 - rr, h / 2);
    rs.lineTo(-w / 2 + rr, h / 2);
    rs.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - rr);
    rs.lineTo(-w / 2, -h / 2 + rr);
    rs.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + rr, -h / 2);
    geo = new THREE.ShapeGeometry(rs, 12);
    normalizeGeometryUvsToBounds(geo);
  } else if (key === 'star_2d') {
    const starShape = new THREE.Shape();
    const spikes = 5;
    const outerR = 0.9;
    const innerR = 0.4;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) starShape.moveTo(x, y);
      else starShape.lineTo(x, y);
    }
    starShape.closePath();
    geo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    geo.center();
    normalizeGeometryUvsToBounds(geo);
  } else {
    geo = new THREE.BoxGeometry(1.2, 1.2, 1.2, 4, 4, 4);
  }

  geo.computeBoundingBox();
  if (geo.boundingBox) {
    const yOffset = -geo.boundingBox.min.y;
    if (!isFlat2D) {
      geo.translate(0, yOffset, 0);
    }
  }

  const pbrMat = new THREE.MeshPhysicalMaterial({
    color: key === 'star_2d' ? '#f59e0b' : '#cbd5e1',
    roughness: 0.35,
    metalness: 0.15,
    side: isFlat2D ? THREE.DoubleSide : THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(geo, pbrMat);
  if (isFlat2D) {
    mesh.position.y = 0.9;
    matConfig.doubleSided = true;
  }
  if (key === 'star_2d') {
    matConfig.color = '#f59e0b';
  }
  mesh.castShadow = !isFlat2D;
  mesh.receiveShadow = true;
  return { object: mesh, defaultMat: matConfig };
}

const TRIPLANAR_SHADER_KEY_ON = 'kx-triplanar-v1';
const TRIPLANAR_SHADER_KEY_OFF = 'kx-triplanar-off';

export function configureScaleAdaptiveTriplanarShader(
  mat: THREE.Material,
  enabled: boolean,
  tileUnit = 1.2
): void {
  const prevEnabled = Boolean(mat.userData.__kxTriplanarEnabled);
  mat.userData.__kxTriplanarEnabled = enabled;

  if (!mat.userData.__kxTriUniforms) {
    mat.userData.__kxTriUniforms = {
      uKxTriTileUnit: { value: tileUnit },
    };
  } else {
    mat.userData.__kxTriUniforms.uKxTriTileUnit.value = tileUnit;
  }

  if (!mat.userData.__kxTriHookInstalled) {
    mat.userData.__kxTriHookInstalled = true;
    const prevCustomKey =
      typeof mat.customProgramCacheKey === 'function'
        ? mat.customProgramCacheKey.bind(mat)
        : null;
    const prevOnBeforeCompile =
      typeof mat.onBeforeCompile === 'function'
        ? mat.onBeforeCompile.bind(mat)
        : null;

    mat.customProgramCacheKey = () => {
      const base = prevCustomKey ? prevCustomKey() : '';
      return `${base}|${mat.userData.__kxTriplanarEnabled ? TRIPLANAR_SHADER_KEY_ON : TRIPLANAR_SHADER_KEY_OFF}`;
    };

    mat.onBeforeCompile = (shader, renderer) => {
      if (prevOnBeforeCompile) {
        prevOnBeforeCompile(shader, renderer);
      }
      if (!mat.userData.__kxTriplanarEnabled) return;

      const uniforms = mat.userData.__kxTriUniforms ?? {
        uKxTriTileUnit: { value: 1.2 },
      };
      shader.uniforms.uKxTriTileUnit = uniforms.uKxTriTileUnit;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <uv_pars_vertex>',
          `#include <uv_pars_vertex>
#if defined( USE_MAP ) || defined( USE_BUMPMAP )
varying vec3 vKxTriPos;
varying vec3 vKxTriNorm;
#endif`
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
#if defined( USE_MAP ) || defined( USE_BUMPMAP )
vec3 kxWorldScale = vec3(
  length( modelMatrix[0].xyz ),
  length( modelMatrix[1].xyz ),
  length( modelMatrix[2].xyz )
);
#ifdef USE_INSTANCING
kxWorldScale *= vec3(
  length( instanceMatrix[0].xyz ),
  length( instanceMatrix[1].xyz ),
  length( instanceMatrix[2].xyz )
);
#endif
kxWorldScale = max( kxWorldScale, vec3( 0.0001 ) );
vKxTriPos = position * kxWorldScale;
vKxTriNorm = normal / kxWorldScale;
#endif`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <uv_pars_fragment>',
          `#include <uv_pars_fragment>
#if defined( USE_MAP ) || defined( USE_BUMPMAP )
uniform float uKxTriTileUnit;
varying vec3 vKxTriPos;
varying vec3 vKxTriNorm;
#ifdef USE_MAP
uniform mat3 mapTransform;
#endif
#ifdef USE_BUMPMAP
uniform mat3 bumpMapTransform;
#endif
vec3 kxComputeTriWeights( out vec3 outNorm ) {
  vec3 geoN = cross( dFdx( vKxTriPos ), dFdy( vKxTriPos ) );
  float normLen = length( vKxTriNorm );
  float geoLen = length( geoN );
  outNorm = normLen > 0.00001 ? ( vKxTriNorm / normLen ) : ( geoLen > 0.00001 ? ( geoN / geoLen ) : vec3( 0.0, 1.0, 0.0 ) );
  vec3 bw = pow( abs( outNorm ), vec3( 8.0 ) );
  return bw / max( bw.x + bw.y + bw.z, 0.00001 );
}
void kxGetTriPlanarRawUvs( vec3 n, out vec2 uvX, out vec2 uvY, out vec2 uvZ ) {
  float invUnit = 1.0 / max( uKxTriTileUnit, 0.0001 );
  float signX = n.x >= 0.0 ? -1.0 : 1.0;
  float signY = n.y >= 0.0 ? -1.0 : 1.0;
  float signZ = n.z >= 0.0 ? 1.0 : -1.0;
  uvX = vec2( signX * vKxTriPos.z * invUnit + 0.5, vKxTriPos.y * invUnit );
  uvY = vec2( vKxTriPos.x * invUnit + 0.5, signY * vKxTriPos.z * invUnit + 0.5 );
  uvZ = vec2( signZ * vKxTriPos.x * invUnit + 0.5, vKxTriPos.y * invUnit );
}
#endif`
        )
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
vec3 kxMapN;
vec3 kxMapW = kxComputeTriWeights( kxMapN );
vec2 kxRawX;
vec2 kxRawY;
vec2 kxRawZ;
kxGetTriPlanarRawUvs( kxMapN, kxRawX, kxRawY, kxRawZ );
vec2 kxUvX = ( mapTransform * vec3( kxRawX, 1.0 ) ).xy;
vec2 kxUvY = ( mapTransform * vec3( kxRawY, 1.0 ) ).xy;
vec2 kxUvZ = ( mapTransform * vec3( kxRawZ, 1.0 ) ).xy;
vec4 kxSampleX = texture2D( map, kxUvX );
vec4 kxSampleY = texture2D( map, kxUvY );
vec4 kxSampleZ = texture2D( map, kxUvZ );
vec4 sampledDiffuseColor = kxSampleX * kxMapW.x + kxSampleY * kxMapW.y + kxSampleZ * kxMapW.z;
#ifdef DECODE_VIDEO_TEXTURE
sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
#endif
diffuseColor *= sampledDiffuseColor;
#endif`
        );

      if (shader.fragmentShader.includes('#include <bumpmap_pars_fragment>')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <bumpmap_pars_fragment>',
          `#ifdef USE_BUMPMAP
uniform sampler2D bumpMap;
uniform float bumpScale;
vec2 dHdxy_fwd() {
  vec3 kxBumpN;
  vec3 kxBumpW = kxComputeTriWeights( kxBumpN );
  vec2 bRawX;
  vec2 bRawY;
  vec2 bRawZ;
  kxGetTriPlanarRawUvs( kxBumpN, bRawX, bRawY, bRawZ );
  vec2 bUvX = ( bumpMapTransform * vec3( bRawX, 1.0 ) ).xy;
  vec2 bUvY = ( bumpMapTransform * vec3( bRawY, 1.0 ) ).xy;
  vec2 bUvZ = ( bumpMapTransform * vec3( bRawZ, 1.0 ) ).xy;
  vec2 dXdx = dFdx( bUvX );
  vec2 dXdy = dFdy( bUvX );
  vec2 dYdx = dFdx( bUvY );
  vec2 dYdy = dFdy( bUvY );
  vec2 dZdx = dFdx( bUvZ );
  vec2 dZdy = dFdy( bUvZ );
  float Hll = kxBumpW.x * texture2D( bumpMap, bUvX ).x
            + kxBumpW.y * texture2D( bumpMap, bUvY ).x
            + kxBumpW.z * texture2D( bumpMap, bUvZ ).x;
  float Hdx = kxBumpW.x * texture2D( bumpMap, bUvX + dXdx ).x
            + kxBumpW.y * texture2D( bumpMap, bUvY + dYdx ).x
            + kxBumpW.z * texture2D( bumpMap, bUvZ + dZdx ).x;
  float Hdy = kxBumpW.x * texture2D( bumpMap, bUvX + dXdy ).x
            + kxBumpW.y * texture2D( bumpMap, bUvY + dYdy ).x
            + kxBumpW.z * texture2D( bumpMap, bUvZ + dZdy ).x;
  return vec2( bumpScale * ( Hdx - Hll ), bumpScale * ( Hdy - Hll ) );
}
vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
  vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
  vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
  vec3 vN = surf_norm;
  vec3 R1 = cross( vSigmaY, vN );
  vec3 R2 = cross( vN, vSigmaX );
  float fDet = dot( vSigmaX, R1 ) * faceDirection;
  vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
  return normalize( abs( fDet ) * surf_norm - vGrad );
}
#endif`
        );
      }
    };
  }

  if (prevEnabled !== enabled) {
    mat.needsUpdate = true;
  }
}

function syncMaterialTriplanarState(
  rawMat: THREE.Material,
  autoScaleEnabled: boolean
): void {
  const mat = rawMat as THREE.Material & {
    map?: THREE.Texture | null;
    bumpMap?: THREE.Texture | null;
  };
  const hasProcMap = Boolean(mat.map?.userData?.isProceduralPreset);
  const hasProcBump = Boolean(mat.bumpMap?.userData?.isProceduralBumpPreset);
  const isPaintCanvas = Boolean(
    mat.userData?.paintCanvasTex || mat.map?.userData?.isPaintCanvas
  );
  const shouldEnable =
    autoScaleEnabled && !isPaintCanvas && (hasProcMap || hasProcBump);
  configureScaleAdaptiveTriplanarShader(rawMat, shouldEnable, 1.2);
}

const SSS_SHADER_KEY_ON = 'kx-sss-on';
const SSS_SHADER_KEY_OFF = 'kx-sss-off';

function configureSubsurfaceSkinShader(
  rawMat: THREE.Material,
  subsurface: number,
  subsurfaceColorHex: string,
  sheen: number
): void {
  const mat = rawMat as THREE.MeshPhysicalMaterial;
  const sssStrength = Number.isFinite(subsurface) ? Math.max(0, Math.min(1, subsurface)) : 0;
  const sheenVal = Number.isFinite(sheen) ? Math.max(0, Math.min(1, sheen)) : 0;
  const sssColorHex =
    typeof subsurfaceColorHex === 'string' && subsurfaceColorHex.trim()
      ? subsurfaceColorHex
      : '#e06253';

  if (typeof mat.sheen === 'number') {
    mat.sheen = sheenVal;
    mat.sheenRoughness = 0.55;
    if (mat.sheenColor?.isColor) {
      mat.sheenColor.set(sssColorHex);
    }
  }

  const prevEnabled = Boolean(mat.userData.__kxSssEnabled);
  const enabled = sssStrength > 0.004;
  mat.userData.__kxSssEnabled = enabled;

  if (!mat.userData.__kxSssUniforms) {
    mat.userData.__kxSssUniforms = {
      uKxSssStrength: { value: sssStrength },
      uKxSssColor: { value: new THREE.Color(sssColorHex) },
    };
  } else {
    mat.userData.__kxSssUniforms.uKxSssStrength.value = sssStrength;
    mat.userData.__kxSssUniforms.uKxSssColor.value.set(sssColorHex);
  }

  if (enabled && !mat.userData.__kxSssHookInstalled) {
    mat.userData.__kxSssHookInstalled = true;
    const prevCustomKey =
      typeof mat.customProgramCacheKey === 'function'
        ? mat.customProgramCacheKey.bind(mat)
        : null;
    const prevOnBeforeCompile =
      typeof mat.onBeforeCompile === 'function'
        ? mat.onBeforeCompile.bind(mat)
        : null;

    mat.customProgramCacheKey = () => {
      const base = prevCustomKey ? prevCustomKey() : '';
      return `${base}|${mat.userData.__kxSssEnabled ? SSS_SHADER_KEY_ON : SSS_SHADER_KEY_OFF}`;
    };

    mat.onBeforeCompile = (shader, renderer) => {
      if (prevOnBeforeCompile) {
        prevOnBeforeCompile(shader, renderer);
      }
      if (!mat.userData.__kxSssEnabled) return;

      const uniforms = mat.userData.__kxSssUniforms;
      shader.uniforms.uKxSssStrength = uniforms.uKxSssStrength;
      shader.uniforms.uKxSssColor = uniforms.uKxSssColor;

      if (!shader.fragmentShader.includes('uKxSssStrength')) {
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
uniform float uKxSssStrength;
uniform vec3 uKxSssColor;`
          )
          .replace(
            '#include <lights_fragment_end>',
            `#include <lights_fragment_end>
if ( uKxSssStrength > 0.001 ) {
  float kxSssNdotV = clamp( 1.0 - abs( dot( geometryNormal, geometryViewDir ) ), 0.0, 1.0 );
  float kxSssRim = pow( kxSssNdotV, 2.0 );
  vec3 kxSssTint = uKxSssColor * diffuseColor.rgb;
  reflectedLight.directDiffuse += kxSssTint * uKxSssStrength * ( 0.32 + 0.68 * kxSssRim );
  reflectedLight.indirectDiffuse += kxSssTint * uKxSssStrength * 0.24;
}`
          );
      }
    };
  }

  if (prevEnabled !== enabled) {
    mat.needsUpdate = true;
  }
}

const CEL_SHADER_KEY_ON = 'kx-cel-on';
const CEL_SHADER_KEY_OFF = 'kx-cel-off';

export function configureCelToonShader(
  rawMat: THREE.Material,
  celShading: boolean,
  celBands = 3,
  celRim = 0.55
): void {
  if (!rawMat || rawMat.userData?.isInkOutlineMat || rawMat.userData?.skipCelShading) return;
  // Only hook lit standard/physical materials that include <lights_fragment_end>
  if (
    !('roughness' in rawMat) &&
    rawMat.type !== 'MeshStandardMaterial' &&
    rawMat.type !== 'MeshPhysicalMaterial'
  ) {
    return;
  }
  const mat = rawMat as THREE.MeshPhysicalMaterial;

  const enabled = Boolean(celShading);
  const bands = Number.isFinite(celBands) ? Math.max(2, Math.min(5, Math.round(celBands))) : 3;
  const rim = Number.isFinite(celRim) ? Math.max(0, Math.min(1, celRim)) : 0.55;

  const prevEnabled = Boolean(mat.userData.__kxCelEnabled);
  mat.userData.__kxCelEnabled = enabled;

  if (!mat.userData.__kxCelUniforms) {
    mat.userData.__kxCelUniforms = {
      uKxCelEnabled: { value: enabled ? 1 : 0 },
      uKxCelBands: { value: bands },
      uKxCelRim: { value: rim },
    };
  } else {
    mat.userData.__kxCelUniforms.uKxCelEnabled.value = enabled ? 1 : 0;
    mat.userData.__kxCelUniforms.uKxCelBands.value = bands;
    mat.userData.__kxCelUniforms.uKxCelRim.value = rim;
  }

  if (enabled && !mat.userData.__kxCelHookInstalled) {
    mat.userData.__kxCelHookInstalled = true;
    const prevCustomKey =
      typeof mat.customProgramCacheKey === 'function'
        ? mat.customProgramCacheKey.bind(mat)
        : null;
    const prevOnBeforeCompile =
      typeof mat.onBeforeCompile === 'function'
        ? mat.onBeforeCompile.bind(mat)
        : null;

    mat.customProgramCacheKey = () => {
      const base = prevCustomKey ? prevCustomKey() : '';
      return `${base}|${mat.userData.__kxCelEnabled ? CEL_SHADER_KEY_ON : CEL_SHADER_KEY_OFF}`;
    };

    mat.onBeforeCompile = (shader, renderer) => {
      if (prevOnBeforeCompile) {
        prevOnBeforeCompile(shader, renderer);
      }
      if (!mat.userData.__kxCelEnabled) return;

      const uniforms = mat.userData.__kxCelUniforms;
      shader.uniforms.uKxCelEnabled = uniforms.uKxCelEnabled;
      shader.uniforms.uKxCelBands = uniforms.uKxCelBands;
      shader.uniforms.uKxCelRim = uniforms.uKxCelRim;

      if (!shader.fragmentShader.includes('uKxCelEnabled')) {
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
uniform float uKxCelEnabled;
uniform float uKxCelBands;
uniform float uKxCelRim;`
          )
          .replace(
            '#include <lights_fragment_end>',
            `#include <lights_fragment_end>
if ( uKxCelEnabled > 0.5 ) {
  vec3 kxCelTotal = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  float kxCelLum = dot( kxCelTotal, vec3( 0.299, 0.587, 0.114 ) );
  float kxCelSteps = max( 2.0, uKxCelBands );
  float kxCelNorm = clamp( kxCelLum / 1.15, 0.0, 1.0 );
  float kxCelScaled = kxCelNorm * kxCelSteps;
  float kxCelFloor = floor( kxCelScaled );
  float kxCelEdge = smoothstep( 0.43, 0.57, fract( kxCelScaled ) );
  float kxCelQuant = clamp( ( kxCelFloor + kxCelEdge ) / kxCelSteps, 0.0, 1.0 );
  vec3 kxCelBase = max( diffuseColor.rgb, vec3( 0.001 ) );
  vec3 kxCelLightTint = kxCelLum > 0.005 ? mix( vec3( 1.0 ), kxCelTotal / max( kxCelLum, 0.005 ), 0.22 ) : vec3( 1.0 );
  vec3 kxCelShadow = kxCelBase * vec3( 0.45, 0.50, 0.64 );
  vec3 kxCelLit = kxCelBase * kxCelLightTint * mix( 0.56, 1.16, kxCelQuant );
  reflectedLight.directDiffuse = mix( kxCelShadow, kxCelLit, clamp( kxCelQuant * 1.15, 0.0, 1.0 ) );
  reflectedLight.indirectDiffuse = vec3( 0.0 );
  float kxCelSpecLum = dot( reflectedLight.directSpecular, vec3( 0.299, 0.587, 0.114 ) );
  reflectedLight.directSpecular = vec3( smoothstep( 0.15, 0.19, kxCelSpecLum ) * 0.42 );
  reflectedLight.indirectSpecular *= 0.05;
  float kxCelNdotV = clamp( 1.0 - abs( dot( geometryNormal, geometryViewDir ) ), 0.0, 1.0 );
  float kxCelRimMask = smoothstep( 0.68, 0.73, kxCelNdotV ) * uKxCelRim;
  reflectedLight.directDiffuse += mix( kxCelBase, vec3( 1.0 ), 0.48 ) * kxCelRimMask * 0.34;
}`
          );
      }
    };
  }

  if (prevEnabled !== enabled) {
    mat.needsUpdate = true;
  }
}

export function buildSmoothOutlineGeometry(srcGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const srcPos = srcGeo.attributes.position as THREE.BufferAttribute | undefined;
  if (!srcPos || srcPos.count === 0) return geo;

  if (!srcGeo.attributes.normal) {
    srcGeo.computeVertexNormals();
  }
  const srcNorm = srcGeo.attributes.normal as THREE.BufferAttribute;

  geo.setAttribute('position', srcPos.clone());
  if (srcGeo.index) {
    geo.setIndex(srcGeo.index.clone());
  }

  const acc = new Map<string, [number, number, number]>();
  for (let i = 0; i < srcPos.count; i++) {
    const key = `${Math.round(srcPos.getX(i) * 10000)},${Math.round(srcPos.getY(i) * 10000)},${Math.round(
      srcPos.getZ(i) * 10000
    )}`;
    const prev = acc.get(key);
    const nx = srcNorm.getX(i);
    const ny = srcNorm.getY(i);
    const nz = srcNorm.getZ(i);
    if (prev) {
      prev[0] += nx;
      prev[1] += ny;
      prev[2] += nz;
    } else {
      acc.set(key, [nx, ny, nz]);
    }
  }

  const smoothArr = new Float32Array(srcPos.count * 3);
  for (let i = 0; i < srcPos.count; i++) {
    const key = `${Math.round(srcPos.getX(i) * 10000)},${Math.round(srcPos.getY(i) * 10000)},${Math.round(
      srcPos.getZ(i) * 10000
    )}`;
    const sum = acc.get(key);
    let nx = sum ? sum[0] : srcNorm.getX(i);
    let ny = sum ? sum[1] : srcNorm.getY(i);
    let nz = sum ? sum[2] : srcNorm.getZ(i);
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-6) {
      nx /= len;
      ny /= len;
      nz /= len;
    } else {
      nx = 0;
      ny = 1;
      nz = 0;
    }
    smoothArr[i * 3] = nx;
    smoothArr[i * 3 + 1] = ny;
    smoothArr[i * 3 + 2] = nz;
  }

  geo.setAttribute('normal', new THREE.BufferAttribute(smoothArr, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function syncMeshInkOutline(
  mesh: THREE.Mesh,
  outlineWidth: number,
  outlineColorHex = '#111827'
): void {
  if (!mesh || !mesh.isMesh || mesh.userData.isHelperMesh) return;
  const existing = mesh.children.find((c) => c.userData?.isInkOutlineMesh) as THREE.Mesh | undefined;
  const width = Number.isFinite(outlineWidth) ? Math.max(0, Math.min(0.12, outlineWidth)) : 0;

  const firstMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const phys = firstMat as THREE.MeshPhysicalMaterial | undefined;
  const isTranslucent =
    Boolean(phys?.transparent && (phys.opacity ?? 1) < 0.92) ||
    Boolean(typeof phys?.transmission === 'number' && phys.transmission > 0.1);

  if (width <= 0.0005 || mesh.userData.skipInkOutline || isTranslucent) {
    if (existing) existing.visible = false;
    return;
  }

  const srcGeo = mesh.geometry;
  const srcPos = srcGeo?.attributes?.position as THREE.BufferAttribute | undefined;
  if (!srcGeo || !srcPos || srcPos.count === 0) {
    if (existing) existing.visible = false;
    return;
  }

  if (!srcGeo.boundingSphere) {
    srcGeo.computeBoundingSphere();
  }
  const boundRadius = srcGeo.boundingSphere?.radius ?? 0.5;
  const effectiveWidth =
    boundRadius > 4
      ? width * Math.min(2.4, 1 + (boundRadius - 4) * 0.08)
      : Math.min(width, Math.max(0.0025, boundRadius * 0.085));

  const safeColor =
    typeof outlineColorHex === 'string' && outlineColorHex.trim() ? outlineColorHex : '#111827';

  if (existing) {
    if (existing.userData.__kxOutlineVertCount !== srcPos.count) {
      existing.geometry.dispose();
      existing.geometry = buildSmoothOutlineGeometry(srcGeo);
      existing.userData.__kxOutlineVertCount = srcPos.count;
    }
    const oMat = existing.material as THREE.MeshBasicMaterial;
    if (oMat?.color) oMat.color.set(safeColor);
    if (oMat?.userData?.__kxOutlineUniform) {
      oMat.userData.__kxOutlineUniform.value = effectiveWidth;
    }
    existing.visible = true;
    return;
  }

  const outlineGeo = buildSmoothOutlineGeometry(srcGeo);
  const outlineUniform = { value: effectiveWidth };
  const outlineMat = new THREE.MeshBasicMaterial({
    color: safeColor,
    side: THREE.BackSide,
    depthWrite: true,
  });
  outlineMat.userData.isInkOutlineMat = true;
  outlineMat.userData.__kxOutlineUniform = outlineUniform;
  outlineMat.customProgramCacheKey = () => 'kx-ink-outline';
  outlineMat.onBeforeCompile = (shader) => {
    shader.uniforms.uKxOutlineWidth = outlineUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uKxOutlineWidth;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float kxNormLen = length( normal );
if ( kxNormLen > 0.0001 ) {
  transformed += ( normal / kxNormLen ) * uKxOutlineWidth;
}`
      );
  };

  const outlineMesh = new THREE.Mesh(outlineGeo, outlineMat);
  outlineMesh.name = `${mesh.name || 'Mesh'}_InkOutline`;
  outlineMesh.castShadow = false;
  outlineMesh.receiveShadow = false;
  outlineMesh.userData.isHelperMesh = true;
  outlineMesh.userData.isInkOutlineMesh = true;
  outlineMesh.userData.__kxOutlineVertCount = srcPos.count;
  mesh.add(outlineMesh);
}

export function buildBuiltinObject(
  key: string,
  isSoftwareGl: boolean,
  maxAnisotropy = 4
): { object: THREE.Object3D; defaultMat: StudioMaterialConfig } {
  const built = buildBuiltinObjectInner(key, isSoftwareGl, maxAnisotropy);
  const autoScale = built.defaultMat.uvAutoScale !== false;
  const useCel = Boolean(built.defaultMat.celShading);
  const celBands = built.defaultMat.celBands ?? 3;
  const celRim = built.defaultMat.celRim ?? 0.55;
  const outlineW = built.defaultMat.outlineWidth ?? 0;
  const outlineC = built.defaultMat.outlineColor ?? '#111827';
  if (autoScale || useCel || outlineW > 0.0005) {
    traverseOwnSubtree(built.object, (child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.isHelperMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const rawMat of mats) {
        if (!rawMat) continue;
        if (autoScale) syncMaterialTriplanarState(rawMat, true);
        if (useCel) configureCelToonShader(rawMat, true, celBands, celRim);
      }
      if (outlineW > 0.0005) {
        syncMeshInkOutline(mesh, outlineW, outlineC);
      }
    });
  }
  return built;
}

export function buildPluginAssetObject(
  assetDef: StudioPluginAssetDef,
  maxAnisotropy = 4
): { object: THREE.Object3D; defaultMat: StudioMaterialConfig } {
  const group = new THREE.Group();
  const matConfig: StudioMaterialConfig = { ...DEFAULT_MATERIAL_CONFIG };

  const parts = assetDef.parts && assetDef.parts.length > 0
    ? assetDef.parts
    : [{ geometry: 'box' as const, args: [1, 1, 1], color: '#38bdf8' }];

  parts.forEach((p, idx) => {
    let geo: THREE.BufferGeometry;
    const args = p.args || [];
    if (p.geometry === 'sphere') {
      geo = new THREE.SphereGeometry(args[0] ?? 0.5, 24, 24);
    } else if (p.geometry === 'cylinder') {
      geo = new THREE.CylinderGeometry(args[0] ?? 0.4, args[1] ?? 0.4, args[2] ?? 1, 24);
    } else if (p.geometry === 'cone') {
      geo = new THREE.ConeGeometry(args[0] ?? 0.5, args[1] ?? 1, 24);
    } else if (p.geometry === 'torus') {
      geo = new THREE.TorusGeometry(args[0] ?? 0.5, args[1] ?? 0.16, 16, 36);
    } else if (p.geometry === 'capsule') {
      geo = new THREE.CapsuleGeometry(args[0] ?? 0.35, args[1] ?? 0.7, 6, 18);
    } else {
      geo = new THREE.BoxGeometry(args[0] ?? 1, args[1] ?? 1, args[2] ?? 1);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: p.color ?? '#94a3b8',
      roughness: p.roughness ?? 0.4,
      metalness: p.metalness ?? 0.25,
      emissive: p.emissive ?? '#000000',
      emissiveIntensity: p.emissiveIntensity ?? 0,
      map: idx === 0 && p.metalness && p.metalness > 0.7
        ? getProceduralTexture('brushed_metal', maxAnisotropy)
        : null,
    });

    const mesh = new THREE.Mesh(geo, mat);
    if (p.position) mesh.position.set(p.position[0], p.position[1], p.position[2]);
    if (p.rotation) mesh.rotation.set(p.rotation[0], p.rotation[1], p.rotation[2]);
    if (p.scale) mesh.scale.set(p.scale[0], p.scale[1], p.scale[2]);
    group.add(mesh);
  });

  groundGroupAtOrigin(group);
  markShadows(group);
  matConfig.color = parts[0]?.color ?? '#94a3b8';
  traverseOwnSubtree(group, (child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.isHelperMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const rawMat of mats) {
      if (rawMat) syncMaterialTriplanarState(rawMat, matConfig.uvAutoScale !== false);
    }
  });
  return { object: group, defaultMat: matConfig };
}

function traverseOwnSubtree(root: THREE.Object3D, visit: (child: THREE.Object3D) => void): void {
  visit(root);
  for (const ch of root.children) {
    if (ch.userData?.nodeId) continue;
    traverseOwnSubtree(ch, visit);
  }
}

function applyUvMappingToMaterialTexture(
  baseTex: THREE.Texture | null,
  prevMatTex: THREE.Texture | null | undefined,
  cfg: StudioMaterialConfig
): THREE.Texture | null {
  if (!baseTex) {
    if (prevMatTex?.userData?.isClonedProceduralUv) prevMatTex.dispose();
    return null;
  }
  const rx = typeof cfg.uvRepeatX === 'number' && Number.isFinite(cfg.uvRepeatX) ? Math.max(0.05, Math.min(32, cfg.uvRepeatX)) : 1;
  const ry = typeof cfg.uvRepeatY === 'number' && Number.isFinite(cfg.uvRepeatY) ? Math.max(0.05, Math.min(32, cfg.uvRepeatY)) : 1;
  const ox = typeof cfg.uvOffsetX === 'number' && Number.isFinite(cfg.uvOffsetX) ? cfg.uvOffsetX : 0;
  const oy = typeof cfg.uvOffsetY === 'number' && Number.isFinite(cfg.uvOffsetY) ? cfg.uvOffsetY : 0;
  const rotDeg = typeof cfg.uvRotationDeg === 'number' && Number.isFinite(cfg.uvRotationDeg) ? cfg.uvRotationDeg : 0;

  const needsClone =
    Math.abs(rx - 1) > 1e-4 ||
    Math.abs(ry - 1) > 1e-4 ||
    Math.abs(ox) > 1e-4 ||
    Math.abs(oy) > 1e-4 ||
    Math.abs(rotDeg) > 0.01;

  if (!needsClone) {
    if (prevMatTex?.userData?.isClonedProceduralUv) prevMatTex.dispose();
    return baseTex;
  }

  if (prevMatTex?.userData?.isClonedProceduralUv) prevMatTex.dispose();
  const cloned = baseTex.clone();
  cloned.repeat.set(rx, ry);
  cloned.offset.set(ox, oy);
  cloned.center.set(0.5, 0.5);
  cloned.rotation = THREE.MathUtils.degToRad(rotDeg);
  cloned.userData = {
    ...(baseTex.userData || {}),
    isClonedProceduralUv: true,
  };
  cloned.needsUpdate = true;
  return cloned;
}

export function applyMaterialConfigToObject(
  obj: THREE.Object3D,
  cfg: StudioMaterialConfig,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  isSingleMeshOverride: boolean,
  patch?: Partial<StudioMaterialConfig>
) {
  const uvFieldTouched =
    patch?.uvRepeatX !== undefined ||
    patch?.uvRepeatY !== undefined ||
    patch?.uvOffsetX !== undefined ||
    patch?.uvOffsetY !== undefined ||
    patch?.uvRotationDeg !== undefined ||
    patch?.bumpScale !== undefined ||
    patch?.uvAutoScale !== undefined;
  const shouldLoadTex = isSingleMeshOverride || patch?.texturePreset !== undefined || uvFieldTouched;
  const tex = shouldLoadTex ? getProceduralTexture(cfg.texturePreset, maxAnisotropy) : null;
  const bumpTex = shouldLoadTex ? getProceduralBumpTexture(cfg.texturePreset, maxAnisotropy) : null;

  traverseOwnSubtree(obj, (child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.isHelperMesh) return;
    const hasVertexColor = Boolean(mesh.geometry?.attributes?.color);
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const rawMat of mats) {
      if (!rawMat || !('color' in rawMat)) continue;
      const mat = rawMat as THREE.Material & {
        color?: THREE.Color;
        roughness?: number;
        metalness?: number;
        emissive?: THREE.Color;
        emissiveIntensity?: number;
        map?: THREE.Texture | null;
        bumpMap?: THREE.Texture | null;
        bumpScale?: number;
        clearcoat?: number;
        transmission?: number;
        wireframe?: boolean;
        flatShading?: boolean;
        vertexColors?: boolean;
      };

      if (typeof mat.vertexColors === 'boolean') {
        mat.vertexColors = hasVertexColor;
      }

      if (isSingleMeshOverride) {
        if (mat.color && !mat.userData?.preserveBaseColor) mat.color.set(cfg.color);
        if (typeof mat.roughness === 'number') mat.roughness = cfg.roughness;
        if (typeof mat.metalness === 'number') mat.metalness = cfg.metalness;
        if (mat.emissive) mat.emissive.set(cfg.emissive);
        if (typeof mat.emissiveIntensity === 'number') {
          mat.emissiveIntensity = cfg.emissiveIntensity;
        }
        if (
          'map' in mat &&
          (!(mat.map instanceof THREE.CanvasTexture) || Boolean(mat.map?.userData?.isProceduralPreset))
        ) {
          if (tex) {
            mat.map = applyUvMappingToMaterialTexture(tex, mat.map, cfg);
          } else if (mat.map?.userData?.isProceduralPreset) {
            if (mat.map?.userData?.isClonedProceduralUv) mat.map.dispose();
            mat.map = null;
          }
        }
        if ('bumpMap' in mat) {
          if (bumpTex) {
            mat.bumpMap = applyUvMappingToMaterialTexture(bumpTex, mat.bumpMap, cfg);
            mat.bumpScale =
              typeof cfg.bumpScale === 'number' && Number.isFinite(cfg.bumpScale)
                ? cfg.bumpScale
                : 0.035;
          } else if (mat.bumpMap?.userData?.isProceduralBumpPreset) {
            if (mat.bumpMap?.userData?.isClonedProceduralUv) mat.bumpMap.dispose();
            mat.bumpMap = null;
            mat.bumpScale = 0;
          }
        }
        if (typeof mat.clearcoat === 'number') {
          mat.clearcoat = cfg.clearcoat;
          mat.transmission = isSoftwareGl ? 0 : cfg.transmission;
        }
      } else if (patch) {
        if (patch.color !== undefined && mat.color && !mat.userData?.preserveBaseColor) {
          mat.color.set(cfg.color);
        }
        if (patch.roughness !== undefined && typeof mat.roughness === 'number') {
          mat.roughness = cfg.roughness;
        }
        if (patch.metalness !== undefined && typeof mat.metalness === 'number') {
          mat.metalness = cfg.metalness;
        }
        if (patch.emissive !== undefined && mat.emissive) mat.emissive.set(cfg.emissive);
        if (patch.emissiveIntensity !== undefined && typeof mat.emissiveIntensity === 'number') {
          mat.emissiveIntensity = cfg.emissiveIntensity;
        }
        if (
          (patch.texturePreset !== undefined || uvFieldTouched) &&
          'map' in mat &&
          (!(mat.map instanceof THREE.CanvasTexture) || Boolean(mat.map?.userData?.isProceduralPreset))
        ) {
          if (tex) {
            mat.map = applyUvMappingToMaterialTexture(tex, mat.map, cfg);
          } else if (mat.map?.userData?.isProceduralPreset) {
            if (mat.map?.userData?.isClonedProceduralUv) mat.map.dispose();
            mat.map = null;
          }
        }
        if ((patch.texturePreset !== undefined || uvFieldTouched) && 'bumpMap' in mat) {
          if (bumpTex) {
            mat.bumpMap = applyUvMappingToMaterialTexture(bumpTex, mat.bumpMap, cfg);
            mat.bumpScale =
              typeof cfg.bumpScale === 'number' && Number.isFinite(cfg.bumpScale)
                ? cfg.bumpScale
                : 0.035;
          } else if (mat.bumpMap?.userData?.isProceduralBumpPreset) {
            if (mat.bumpMap?.userData?.isClonedProceduralUv) mat.bumpMap.dispose();
            mat.bumpMap = null;
            mat.bumpScale = 0;
          }
        }
        if (patch.clearcoat !== undefined && typeof mat.clearcoat === 'number') {
          mat.clearcoat = cfg.clearcoat;
        }
        if (patch.transmission !== undefined && typeof mat.transmission === 'number') {
          mat.transmission = isSoftwareGl ? 0 : cfg.transmission;
        }
      }

      mat.opacity = cfg.opacity;
      const isOpaqueTex = Boolean(mat.userData?.opaqueTexture);
      const hasNonProceduralAlphaMap =
        Boolean(mat.map) &&
        !(mat.map instanceof THREE.CanvasTexture) &&
        !mat.map?.userData?.isProceduralPreset &&
        mat.transparent &&
        cfg.opacity >= 0.99;
      mat.transparent =
        hasNonProceduralAlphaMap ||
        cfg.opacity < 0.99 ||
        cfg.transmission > 0.05 ||
        (mat.map instanceof THREE.CanvasTexture && !isOpaqueTex && !mat.map?.userData?.isProceduralPreset);
      if (typeof mat.wireframe === 'boolean') mat.wireframe = cfg.wireframe;
      if (typeof mat.flatShading === 'boolean') mat.flatShading = cfg.flatShading;
      mat.side =
        cfg.doubleSided || mat.userData?.preserveDoubleSide
          ? THREE.DoubleSide
          : THREE.FrontSide;
      syncMaterialTriplanarState(rawMat, cfg.uvAutoScale !== false);
      configureSubsurfaceSkinShader(
        rawMat,
        cfg.subsurface ?? 0,
        cfg.subsurfaceColor ?? '#e06253',
        cfg.sheen ?? 0
      );
      configureCelToonShader(
        rawMat,
        Boolean(cfg.celShading),
        cfg.celBands ?? 3,
        cfg.celRim ?? 0.55
      );
      mat.needsUpdate = true;
    }
    if (
      isSingleMeshOverride ||
      !patch ||
      patch.outlineWidth !== undefined ||
      patch.outlineColor !== undefined ||
      patch.celShading !== undefined
    ) {
      syncMeshInkOutline(mesh, cfg.outlineWidth ?? 0, cfg.outlineColor ?? '#111827');
    }
  });
}

/**
 * Lightweight per-frame applier for animated material keyframes (opacity, emissiveIntensity, color).
 * Avoids texture swaps and preserves CanvasTexture widgets.
 */
export function applyAnimatedMaterialOverrides(
  obj: THREE.Object3D,
  opacity: number | undefined,
  emissiveIntensity: number | undefined,
  color: string | undefined,
  allowColorOverride: boolean
) {
  traverseOwnSubtree(obj, (child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.isHelperMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const rawMat of mats) {
      if (!rawMat) continue;
      const mat = rawMat as THREE.Material & {
        color?: THREE.Color;
        emissiveIntensity?: number;
        map?: THREE.Texture | null;
      };
      if (opacity !== undefined) {
        const clamped = Math.max(0, Math.min(1, opacity));
        if (Math.abs(mat.opacity - clamped) > 0.002) {
          mat.opacity = clamped;
          const isOpaqueTex = Boolean(mat.userData?.opaqueTexture);
          const nextTransp =
            clamped < 0.99 || (mat.map instanceof THREE.CanvasTexture && !isOpaqueTex);
          if (mat.transparent !== nextTransp) {
            mat.transparent = nextTransp;
            mat.needsUpdate = true;
          }
        }
      }
      if (emissiveIntensity !== undefined && typeof mat.emissiveIntensity === 'number') {
        mat.emissiveIntensity = Math.max(0, emissiveIntensity);
      }
      if (
        allowColorOverride &&
        color &&
        mat.color &&
        !mat.userData?.preserveBaseColor &&
        !(mat.map instanceof THREE.CanvasTexture)
      ) {
        mat.color.set(color);
      }
    }
  });
}

export function applyPivotDeltaToObject(
  obj: THREE.Object3D,
  deltaLocal: [number, number, number]
): void {
  const [dx, dy, dz] = deltaLocal;
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6 && Math.abs(dz) < 1e-6) return;

  const selfMesh = obj as THREE.Mesh;
  if (selfMesh.isMesh && selfMesh.geometry) {
    selfMesh.geometry.translate(-dx, -dy, -dz);
    selfMesh.geometry.computeBoundingBox();
    selfMesh.geometry.computeBoundingSphere();
  }
  for (const ch of obj.children) {
    ch.position.set(ch.position.x - dx, ch.position.y - dy, ch.position.z - dz);
  }
  obj.updateMatrixWorld(true);
}

export function getObjectLocalBounds(obj: THREE.Object3D): {
  min: [number, number, number];
  max: [number, number, number];
  center: [number, number, number];
} | null {
  obj.updateWorldMatrix(true, true);
  const invRoot = obj.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const mRel = new THREE.Matrix4();
  const meshBox = new THREE.Box3();
  let found = false;

  const collect = (includeChildNodes: boolean) => {
    box.makeEmpty();
    found = false;
    const walk = (cur: THREE.Object3D, isRoot: boolean) => {
      if (!isRoot && !cur.visible) return;
      const m = cur as THREE.Mesh;
      if (m.isMesh && !m.userData.isHelperMesh && m.geometry) {
        m.geometry.computeBoundingBox();
        if (m.geometry.boundingBox) {
          mRel.multiplyMatrices(invRoot, m.matrixWorld);
          meshBox.copy(m.geometry.boundingBox).applyMatrix4(mRel);
          box.union(meshBox);
          found = true;
        }
      }
      for (const ch of cur.children) {
        if (!includeChildNodes && ch.userData?.nodeId) continue;
        walk(ch, false);
      }
    };
    walk(obj, true);
  };

  collect(false);
  if (!found || box.isEmpty()) {
    collect(true);
  }

  if (!found || box.isEmpty()) return null;
  const c = new THREE.Vector3();
  box.getCenter(c);
  return {
    min: [box.min.x, box.min.y, box.min.z],
    max: [box.max.x, box.max.y, box.max.z],
    center: [c.x, c.y, c.z],
  };
}

export function computePivotAnchorLocalDelta(
  obj: THREE.Object3D,
  anchor: PivotAnchorMode
): [number, number, number] | null {
  const b = getObjectLocalBounds(obj);
  if (!b) return null;
  switch (anchor) {
    case 'top':
      return [b.center[0], b.max[1], b.center[2]];
    case 'bottom':
      return [b.center[0], b.min[1], b.center[2]];
    case 'left':
      return [b.min[0], b.center[1], b.center[2]];
    case 'right':
      return [b.max[0], b.center[1], b.center[2]];
    case 'front':
      return [b.center[0], b.center[1], b.max[2]];
    case 'back':
      return [b.center[0], b.center[1], b.min[2]];
    case 'center':
    default:
      return [b.center[0], b.center[1], b.center[2]];
  }
}

export function applyPivotAnchorToObject(
  obj: THREE.Object3D,
  anchor: PivotAnchorMode
): [number, number, number] | null {
  const delta = computePivotAnchorLocalDelta(obj, anchor);
  if (!delta) return null;
  applyPivotDeltaToObject(obj, delta);
  return [
    Number(delta[0].toFixed(4)),
    Number(delta[1].toFixed(4)),
    Number(delta[2].toFixed(4)),
  ];
}


