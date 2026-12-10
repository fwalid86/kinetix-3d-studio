import * as THREE from 'three';
import { EnvironmentPreset, SubtitleCue, Vec3Tuple } from '../types/studio';
import { segmentExplainerScript } from './explainerFastBuilder';

// ============================================================================
// 1. Thematic Diorama Stages (100% Procedural Multi-Part PBR, No AI)
// ============================================================================

export type ExplainerDioramaId =
  | 'diorama_sawah'
  | 'diorama_kebun'
  | 'diorama_kota'
  | 'diorama_kelas'
  | 'diorama_panggung';

export interface ExplainerDioramaMeta {
  id: ExplainerDioramaId;
  label: string;
  description: string;
  recommendedEnv: EnvironmentPreset;
}

export const EXPLAINER_DIORAMAS: ExplainerDioramaMeta[] = [
  {
    id: 'diorama_sawah',
    label: 'Sawah Terasering',
    description: 'Petak lumpur bertingkat, saluran irigasi, pematang rumput, pipa bambu & rumpun padi',
    recommendedEnv: 'sunset_world',
  },
  {
    id: 'diorama_kebun',
    label: 'Taman & Alam Hijau',
    description: 'Hamparan rumput berlapis, jalan batu setapak, kolam jernih & bebatuan alam',
    recommendedEnv: 'daylight_world',
  },
  {
    id: 'diorama_kota',
    label: 'Jalan & Kota',
    description: 'Jalan aspal ber-zebra cross, trotoar, bollard pembatas & lampu jalan menyala',
    recommendedEnv: 'studio_light',
  },
  {
    id: 'diorama_kelas',
    label: 'Ruang Kelas / Edukasi',
    description: 'Lantai kayu hangat, dinding sudut, papan tulis hijau berbingkai & meja podium',
    recommendedEnv: 'studio_light',
  },
  {
    id: 'diorama_panggung',
    label: 'Panggung Studio',
    description: 'Alas pameran 2-tingkat bersih dengan cincin aksen cahaya untuk fokus produk',
    recommendedEnv: 'studio_dark',
  },
];

function makeMat(
  color: string,
  roughness = 0.55,
  metalness = 0.1,
  emissive?: string,
  emissiveIntensity = 0
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: emissive ? new THREE.Color(emissive) : new THREE.Color('#000000'),
    emissiveIntensity,
  });
}

function addPart(
  group: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: Vec3Tuple,
  rot: Vec3Tuple = [0, 0, 0],
  scl: Vec3Tuple = [1, 1, 1]
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.scale.set(scl[0], scl[1], scl[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

function groundGroupBottomCenter(group: THREE.Group): void {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    group.children.forEach((ch) => {
      ch.position.x -= center.x;
      ch.position.z -= center.z;
      ch.position.y -= box.min.y;
    });
  }
}

export function buildExplainerDiorama(id: ExplainerDioramaId): THREE.Group {
  const group = new THREE.Group();

  if (id === 'diorama_sawah') {
    group.name = 'Diorama Sawah Terasering';
    // Base earth plinth
    addPart(group, new THREE.BoxGeometry(10.6, 0.24, 7.6), makeMat('#5c4028', 0.92, 0.02), [0, 0.12, 0]);
    // Lower mud paddy bed + upper terraced mud paddy bed
    addPart(group, new THREE.BoxGeometry(4.4, 0.2, 5.8), makeMat('#4a3520', 0.88, 0.04), [-2.6, 0.3, 0.2]);
    addPart(group, new THREE.BoxGeometry(4.2, 0.42, 5.8), makeMat('#594127', 0.86, 0.04), [2.5, 0.41, 0.2]);
    // Irrigation water channel (left & top terraced water sheen, Y-offset anti Z-fighting)
    const waterMat = makeMat('#2b8cbe', 0.08, 0.18, '#0369a1', 0.08);
    addPart(group, new THREE.BoxGeometry(4.1, 0.05, 5.4), waterMat, [-2.6, 0.425, 0.2]);
    addPart(group, new THREE.BoxGeometry(1.1, 0.08, 6.8), waterMat, [0.0, 0.28, 0.0]);
    // Grassy embankments (pematang sawah)
    const grassMat = makeMat('#4d7c2c', 0.88, 0.02);
    addPart(group, new THREE.BoxGeometry(0.45, 0.36, 7.0), grassMat, [-4.95, 0.4, 0]);
    addPart(group, new THREE.BoxGeometry(0.45, 0.42, 7.0), grassMat, [-0.6, 0.42, 0]);
    addPart(group, new THREE.BoxGeometry(0.45, 0.54, 7.0), grassMat, [0.6, 0.49, 0]);
    addPart(group, new THREE.BoxGeometry(10.2, 0.38, 0.45), grassMat, [0, 0.41, -3.45]);
    // Bamboo irrigation spout between upper & lower terrace
    const bambooMat = makeMat('#a3b155', 0.68, 0.05);
    addPart(
      group,
      new THREE.CylinderGeometry(0.08, 0.09, 1.45, 14),
      bambooMat,
      [0.05, 0.62, -1.2],
      [0, 0, Math.PI / 2 - 0.14]
    );
    addPart(group, new THREE.CylinderGeometry(0.04, 0.05, 0.68, 10), makeMat('#78552b', 0.8, 0.04), [0.35, 0.45, -1.2]);
    // Starter rice seedlings row on upper bed
    const riceLeafMat = makeMat('#65a30d', 0.72, 0.02);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const rx = 1.45 + c * 0.95;
        const rz = -1.35 + r * 1.35;
        addPart(group, new THREE.ConeGeometry(0.16, 0.56, 7), riceLeafMat, [rx, 0.88, rz], [0.06, r * 0.6, -0.05]);
      }
    }
    groundGroupBottomCenter(group);
    return group;
  }

  if (id === 'diorama_kebun') {
    group.name = 'Diorama Taman & Alam';
    addPart(group, new THREE.CylinderGeometry(5.2, 5.5, 0.34, 40), makeMat('#4d3b27', 0.9, 0.02), [0, 0.17, 0]);
    addPart(group, new THREE.CylinderGeometry(5.05, 5.15, 0.12, 40), makeMat('#4d8c37', 0.86, 0.02), [0, 0.38, 0]);
    // Pond water
    addPart(group, new THREE.CylinderGeometry(1.65, 1.65, 0.06, 28), makeMat('#0ea5e9', 0.09, 0.18), [2.1, 0.44, 0.8]);
    // Stepping stones path
    const stoneMat = makeMat('#94a3b8', 0.78, 0.06);
    [
      [-2.8, 1.6],
      [-1.7, 1.0],
      [-0.6, 0.4],
      [0.4, -0.3],
      [1.2, -1.2],
    ].forEach(([sx, sz], i) => {
      addPart(group, new THREE.CylinderGeometry(0.42, 0.46, 0.08, 9), stoneMat, [sx, 0.45, sz], [0, i * 0.5, 0]);
    });
    // Natural rock cluster & bush shrubs
    addPart(group, new THREE.DodecahedronGeometry(0.55, 0), makeMat('#64748b', 0.84, 0.05), [-3.2, 0.66, -1.9]);
    addPart(group, new THREE.DodecahedronGeometry(0.38, 0), makeMat('#475569', 0.84, 0.05), [-2.55, 0.56, -2.25]);
    const shrubMat = makeMat('#16a34a', 0.8, 0.02);
    addPart(group, new THREE.IcosahedronGeometry(0.52, 1), shrubMat, [-3.4, 0.72, 2.2]);
    addPart(group, new THREE.IcosahedronGeometry(0.42, 1), makeMat('#22c55e', 0.78, 0.02), [-2.85, 0.65, 2.55]);
    // Wooden signpost
    addPart(group, new THREE.CylinderGeometry(0.06, 0.07, 1.35, 10), makeMat('#78350f', 0.8, 0.05), [-1.6, 1.05, -2.2]);
    addPart(group, new THREE.BoxGeometry(0.95, 0.34, 0.07), makeMat('#b45309', 0.72, 0.05), [-1.55, 1.48, -2.14]);
    groundGroupBottomCenter(group);
    return group;
  }

  if (id === 'diorama_kota') {
    group.name = 'Diorama Jalan Kota';
    // Asphalt road bed
    addPart(group, new THREE.BoxGeometry(10.6, 0.24, 6.8), makeMat('#1e293b', 0.88, 0.05), [0, 0.12, 0]);
    // Raised sidewalks front & back
    const walkMat = makeMat('#94a3b8', 0.74, 0.06);
    addPart(group, new THREE.BoxGeometry(10.6, 0.18, 1.45), walkMat, [0, 0.33, -2.68]);
    addPart(group, new THREE.BoxGeometry(10.6, 0.18, 1.45), walkMat, [0, 0.33, 2.68]);
    // Zebra crossing & center dashed markings (slightly elevated +0.025 to avoid Z-fighting)
    const stripeMat = makeMat('#f8fafc', 0.55, 0.02);
    for (let i = -2; i <= 2; i++) {
      addPart(group, new THREE.BoxGeometry(0.45, 0.025, 3.2), stripeMat, [i * 0.85, 0.255, 0]);
    }
    addPart(group, new THREE.BoxGeometry(2.6, 0.025, 0.18), makeMat('#facc15', 0.5, 0.05), [-3.6, 0.255, 0]);
    addPart(group, new THREE.BoxGeometry(2.6, 0.025, 0.18), makeMat('#facc15', 0.5, 0.05), [3.6, 0.255, 0]);
    // Sidewalk streetlamps
    const poleMat = makeMat('#334155', 0.3, 0.78);
    const bulbMat = makeMat('#fef08a', 0.2, 0.1, '#facc15', 0.9);
    [-3.6, 3.6].forEach((lx) => {
      addPart(group, new THREE.CylinderGeometry(0.06, 0.08, 2.6, 12), poleMat, [lx, 1.72, -2.55]);
      addPart(group, new THREE.BoxGeometry(0.55, 0.08, 0.12), poleMat, [lx, 3.0, -2.32]);
      addPart(group, new THREE.SphereGeometry(0.14, 14, 12), bulbMat, [lx, 2.9, -2.1]);
    });
    groundGroupBottomCenter(group);
    return group;
  }

  if (id === 'diorama_kelas') {
    group.name = 'Diorama Ruang Edukasi';
    // Warm oak floor deck
    addPart(group, new THREE.BoxGeometry(9.6, 0.22, 7.2), makeMat('#a16207', 0.65, 0.06), [0, 0.11, 0]);
    // L-corner walls (indoor walls)
    const wallMat = makeMat('#e2e8f0', 0.82, 0.02);
    addPart(group, new THREE.BoxGeometry(9.6, 3.8, 0.22), wallMat, [0, 2.12, -3.49]);
    addPart(group, new THREE.BoxGeometry(0.22, 3.8, 7.2), wallMat, [-4.69, 2.12, 0]);
    // Chalkboard frame + green slate
    addPart(group, new THREE.BoxGeometry(4.4, 2.0, 0.1), makeMat('#78350f', 0.72, 0.08), [0.2, 2.25, -3.33]);
    addPart(group, new THREE.BoxGeometry(4.1, 1.72, 0.05), makeMat('#14532d', 0.85, 0.04), [0.2, 2.25, -3.27]);
    // Teacher podium desk
    addPart(group, new THREE.BoxGeometry(1.5, 0.92, 0.82), makeMat('#713f12', 0.68, 0.08), [-2.6, 0.68, -1.7]);
    addPart(group, new THREE.BoxGeometry(1.66, 0.08, 0.94), makeMat('#b45309', 0.55, 0.1), [-2.6, 1.16, -1.7]);
    groundGroupBottomCenter(group);
    return group;
  }

  // diorama_panggung
  group.name = 'Diorama Panggung Studio';
  addPart(group, new THREE.CylinderGeometry(4.6, 4.9, 0.24, 48), makeMat('#1e293b', 0.62, 0.22), [0, 0.12, 0]);
  addPart(group, new THREE.CylinderGeometry(3.4, 3.6, 0.18, 48), makeMat('#334155', 0.45, 0.3), [0, 0.33, 0]);
  addPart(
    group,
    new THREE.TorusGeometry(3.46, 0.045, 12, 64),
    makeMat('#f59e0b', 0.22, 0.3, '#f59e0b', 0.85),
    [0, 0.43, 0],
    [Math.PI / 2, 0, 0]
  );
  addPart(group, new THREE.CylinderGeometry(2.6, 2.7, 0.06, 48), makeMat('#0f172a', 0.28, 0.55), [0, 0.45, 0]);
  groundGroupBottomCenter(group);
  return group;
}

// ============================================================================
// 2. Storytelling Thematic 3D Props (8 Multi-Part PBR Models, No AI)
// ============================================================================

export type ExplainerStoryPropId =
  | 'rumpun_padi'
  | 'traktor_sawah'
  | 'cangkul_petani'
  | 'karung_pupuk'
  | 'awan_hujan'
  | 'matahari_3d'
  | 'rumah_desa'
  | 'pohon_kelapa'
  | 'pesawat_terbang'
  | 'helikopter_terbang'
  | 'truk_kargo'
  | 'gunung_meletus'
  | 'ledakan_jamur';

export interface ExplainerStoryPropMeta {
  id: ExplainerStoryPropId;
  label: string;
  description: string;
  category: 'pertanian' | 'alam' | 'bangunan' | 'kendaraan' | 'efek';
}

export const EXPLAINER_STORY_PROPS: ExplainerStoryPropMeta[] = [
  {
    id: 'rumpun_padi',
    label: 'Rumpun Padi',
    description: 'Batang padi hijau & malai bulir menguning siap tanam atau panen',
    category: 'pertanian',
  },
  {
    id: 'traktor_sawah',
    label: 'Traktor Sawah',
    description: 'Traktor pembajak tanah lengkap dengan roda besar & kap mesin',
    category: 'pertanian',
  },
  {
    id: 'cangkul_petani',
    label: 'Cangkul & Caping',
    description: 'Alat cangkul besi tempa bersama topi caping anyaman bambu',
    category: 'pertanian',
  },
  {
    id: 'karung_pupuk',
    label: 'Karung Benih / Pupuk',
    description: 'Karung berikat pita untuk benih padi, pupuk, atau hasil panen',
    category: 'pertanian',
  },
  {
    id: 'awan_hujan',
    label: 'Awan & Hujan',
    description: 'Awan mengembang dengan tetesan air hujan untuk siklus irigasi',
    category: 'alam',
  },
  {
    id: 'matahari_3d',
    label: 'Matahari Cerah',
    description: 'Bola surya menyala dengan 8 sinar untuk fotosintesis & cuaca',
    category: 'alam',
  },
  {
    id: 'rumah_desa',
    label: 'Gubuk / Rumah Desa',
    description: 'Gubuk kayu panggung beratap pelana untuk latar pedesaan',
    category: 'bangunan',
  },
  {
    id: 'pohon_kelapa',
    label: 'Pohon Kelapa Tropis',
    description: 'Batang melengkung beruas dengan pelepah daun & buah kelapa',
    category: 'alam',
  },
  {
    id: 'pesawat_terbang',
    label: 'Pesawat Terbang',
    description: 'Pesawat jet sayap miring dengan turbin & baling-baling berputar otomatis',
    category: 'kendaraan',
  },
  {
    id: 'helikopter_terbang',
    label: 'Helikopter',
    description: 'Helikopter dengan rotor atas, rotor ekor berputar & lampu suar otomatis',
    category: 'kendaraan',
  },
  {
    id: 'truk_kargo',
    label: 'Truk Kargo',
    description: 'Truk pengangkut beroda 6 yang otomatis berputar & berbelok mengikuti jalur',
    category: 'kendaraan',
  },
  {
    id: 'gunung_meletus',
    label: 'Gunung Berapi Meletus',
    description: 'Gunung vulkanik dengan aliran lava menyala, letupan magma & awan abu naik',
    category: 'efek',
  },
  {
    id: 'ledakan_jamur',
    label: 'Ledakan & Awan Jamur',
    description: 'Animasi ledakan bola api, cincin kejut & awan jamur raksasa teranimasi',
    category: 'efek',
  },
];

const STORY_PROP_ID_SET = new Set<string>(EXPLAINER_STORY_PROPS.map((p) => p.id));

export function isExplainerStoryPropId(assetKey?: string): boolean {
  if (!assetKey) return false;
  if (assetKey.startsWith('story_prop_')) return true;
  return STORY_PROP_ID_SET.has(assetKey);
}

export function normalizeExplainerStoryPropId(assetKey?: string): ExplainerStoryPropId | null {
  if (!assetKey) return null;
  const clean = assetKey.startsWith('story_prop_')
    ? assetKey.slice('story_prop_'.length)
    : assetKey;
  return STORY_PROP_ID_SET.has(clean) ? (clean as ExplainerStoryPropId) : null;
}

export function buildExplainerStoryProp(id: ExplainerStoryPropId): THREE.Group {
  const group = new THREE.Group();

  if (id === 'rumpun_padi') {
    group.name = 'Rumpun Padi';
    // Soil base mound
    addPart(group, new THREE.CylinderGeometry(0.32, 0.38, 0.1, 14), makeMat('#4a3520', 0.9, 0.02), [0, 0.05, 0]);
    const stemMat = makeMat('#4d7c0f', 0.72, 0.02);
    const grainMat = makeMat('#eab308', 0.58, 0.08);
    // 7 arching stalks with drooping rice grain panicles
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const tilt = i === 0 ? 0.05 : 0.24;
      const sx = Math.cos(a) * (i === 0 ? 0 : 0.11);
      const sz = Math.sin(a) * (i === 0 ? 0 : 0.11);
      addPart(
        group,
        new THREE.CylinderGeometry(0.018, 0.032, 0.88, 7),
        stemMat,
        [sx, 0.48, sz],
        [Math.sin(a) * tilt, 0, -Math.cos(a) * tilt]
      );
      // Golden grain tip
      addPart(
        group,
        new THREE.CapsuleGeometry(0.042, 0.16, 4, 8),
        grainMat,
        [sx * 2.1, 0.93, sz * 2.1],
        [Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55]
      );
    }
    groundGroupBottomCenter(group);
    return group;
  }

  if (id === 'traktor_sawah') {
    group.name = 'Traktor Sawah';
    const bodyMat = makeMat('#dc2626', 0.32, 0.35);
    const chassisMat = makeMat('#1e293b', 0.45, 0.65);
    const tireMat = makeMat('#0f172a', 0.88, 0.06);
    const rimMat = makeMat('#facc15', 0.3, 0.6);
    // Main chassis & hood
    addPart(group, new THREE.BoxGeometry(1.75, 0.42, 0.82), chassisMat, [0, 0.52, 0]);
    addPart(group, new THREE.BoxGeometry(1.05, 0.58, 0.74), bodyMat, [0.35, 0.94, 0]);
    // Operator seat & steering column
    addPart(group, new THREE.BoxGeometry(0.42, 0.36, 0.46), makeMat('#334155', 0.72, 0.1), [-0.45, 1.05, 0]);
    addPart(group, new THREE.CylinderGeometry(0.04, 0.05, 0.48, 10), chassisMat, [-0.15, 1.15, 0], [0, 0, 0.35]);
    addPart(group, new THREE.TorusGeometry(0.16, 0.025, 8, 20), chassisMat, [-0.26, 1.38, 0], [Math.PI / 2, 0.35, 0]);
    // Exhaust chimney
    addPart(group, new THREE.CylinderGeometry(0.045, 0.055, 0.62, 10), makeMat('#64748b', 0.28, 0.85), [0.58, 1.48, 0.22]);
    // Rear big wheels
    [-0.52, 0.52].forEach((wz) => {
      addPart(group, new THREE.CylinderGeometry(0.46, 0.46, 0.26, 20), tireMat, [-0.45, 0.46, wz], [Math.PI / 2, 0, 0]);
      addPart(group, new THREE.CylinderGeometry(0.24, 0.24, 0.28, 14), rimMat, [-0.45, 0.46, wz], [Math.PI / 2, 0, 0]);
    });
    // Front smaller wheels
    [-0.46, 0.46].forEach((wz) => {
      addPart(group, new THREE.CylinderGeometry(0.28, 0.28, 0.2, 18), tireMat, [0.68, 0.28, wz], [Math.PI / 2, 0, 0]);
      addPart(group, new THREE.CylinderGeometry(0.15, 0.15, 0.22, 12), rimMat, [0.68, 0.28, wz], [Math.PI / 2, 0, 0]);
    });
    groundGroupBottomCenter(group);
    return group;
  }

  if (id === 'cangkul_petani') {
    group.name = 'Cangkul & Caping';
    // Wooden stand block + hoe handle + steel hoe blade
    addPart(group, new THREE.CylinderGeometry(0.45, 0.52, 0.08, 18), makeMat('#5c4028', 0.86, 0.04), [0, 0.04, 0]);
    addPart(group, new THREE.CylinderGeometry(0.036, 0.042, 1.45, 12), makeMat('#92400e', 0.72, 0.06), [-0.15, 0.78, 0], [0, 0, -0.18]);
    addPart(group, new THREE.BoxGeometry(0.32, 0.05, 0.26), makeMat('#94a3b8', 0.26, 0.85), [-0.4, 0.16, 0], [0, 0, 0.25]);
    // Conical bamboo caping hat beside it
    addPart(group, new THREE.ConeGeometry(0.42, 0.28, 22), makeMat('#d97706', 0.76, 0.04), [0.34, 0.22, 0.08], [0.15, 0, -0.25]);
    addPart(group, new THREE.TorusGeometry(0.41, 0.022, 8, 24), makeMat('#92400e', 0.8, 0.04), [0.32, 0.1, 0.08], [Math.PI / 2 + 0.15, -0.25, 0]);
    groundGroupBottomCenter(group);
    return group;
  }

  if (id === 'karung_pupuk') {
    group.name = 'Karung Benih & Pupuk';
    const sackMat = makeMat('#d6b98c', 0.86, 0.02);
    const bandMat = makeMat('#16a34a', 0.6, 0.05);
    addPart(group, new THREE.CylinderGeometry(0.34, 0.42, 0.82, 18), sackMat, [0, 0.44, 0], [0, 0, 0], [1, 1, 0.72]);
    addPart(group, new THREE.SphereGeometry(0.35, 16, 12), sackMat, [0, 0.22, 0], [0, 0, 0], [1.18, 0.65, 0.84]);
    // Green identification band + tied top neck + flare ears
    addPart(group, new THREE.CylinderGeometry(0.365, 0.385, 0.2, 18), bandMat, [0, 0.48, 0], [0, 0, 0], [1, 1, 0.74]);
    addPart(group, new THREE.TorusGeometry(0.14, 0.035, 8, 18), makeMat('#92400e', 0.8, 0.05), [0, 0.86, 0], [Math.PI / 2, 0, 0]);
    addPart(group, new THREE.ConeGeometry(0.18, 0.22, 12), sackMat, [0, 0.96, 0], [Math.PI, 0, 0]);
    groundGroupBottomCenter(group);
    return group;
  }

  if (id === 'awan_hujan') {
    group.name = 'Awan & Hujan';
    const cloudMat = makeMat('#f8fafc', 0.76, 0.02);
    const dropMat = makeMat('#38bdf8', 0.15, 0.2, '#0284c7', 0.35);
    addPart(group, new THREE.SphereGeometry(0.45, 18, 14), cloudMat, [0, 1.35, 0]);
    addPart(group, new THREE.SphereGeometry(0.35, 16, 12), cloudMat, [-0.42, 1.24, 0.04]);
    addPart(group, new THREE.SphereGeometry(0.37, 16, 12), cloudMat, [0.42, 1.26, -0.02]);
    addPart(group, new THREE.SphereGeometry(0.28, 14, 10), cloudMat, [0.16, 1.52, 0.1]);
    // 5 raindrops beneath cloud
    [
      [-0.36, 0.62, 0.08],
      [-0.12, 0.42, -0.08],
      [0.14, 0.68, 0.06],
      [0.36, 0.46, -0.04],
      [0.0, 0.22, 0.02],
    ].forEach(([dx, dy, dz]) => {
      addPart(group, new THREE.ConeGeometry(0.065, 0.22, 10), dropMat, [dx, dy, dz]);
    });
    groundGroupBottomCenter(group);
    return group;
  }

  if (id === 'matahari_3d') {
    group.name = 'Matahari Cerah';
    const sunMat = makeMat('#facc15', 0.25, 0.15, '#f59e0b', 0.75);
    const rayMat = makeMat('#fb923c', 0.3, 0.2, '#f97316', 0.45);
    addPart(group, new THREE.SphereGeometry(0.48, 24, 18), sunMat, [0, 0.95, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addPart(
        group,
        new THREE.ConeGeometry(0.11, 0.32, 10),
        rayMat,
        [Math.cos(a) * 0.72, 0.95 + Math.sin(a) * 0.72, 0],
        [0, 0, a - Math.PI / 2]
      );
    }
    groundGroupBottomCenter(group);
    return group;
  }

  if (id === 'rumah_desa') {
    group.name = 'Gubuk / Rumah Desa';
    const woodMat = makeMat('#78350f', 0.8, 0.05);
    const wallMat = makeMat('#fef3c7', 0.78, 0.02);
    const roofMat = makeMat('#b45309', 0.74, 0.05);
    // Stilted deck + 4 corner posts
    addPart(group, new THREE.BoxGeometry(1.7, 0.12, 1.45), woodMat, [0, 0.34, 0]);
    [
      [-0.72, -0.58],
      [0.72, -0.58],
      [-0.72, 0.58],
      [0.72, 0.58],
    ].forEach(([px, pz]) => {
      addPart(group, new THREE.CylinderGeometry(0.055, 0.065, 0.34, 8), woodMat, [px, 0.17, pz]);
    });
    // Walls & door
    addPart(group, new THREE.BoxGeometry(1.36, 0.85, 1.12), wallMat, [0, 0.82, 0]);
    addPart(group, new THREE.BoxGeometry(0.36, 0.62, 0.06), woodMat, [0, 0.7, 0.56]);
    // Pitched 4-sided pyramid roof
    addPart(group, new THREE.ConeGeometry(1.22, 0.74, 4), roofMat, [0, 1.6, 0], [0, Math.PI / 4, 0]);
    groundGroupBottomCenter(group);
    return group;
  }

  if (id === 'pesawat_terbang') {
    group.name = 'Pesawat Terbang';
    const bodyMat = makeMat('#f8fafc', 0.25, 0.35);
    const accentMat = makeMat('#0284c7', 0.28, 0.4);
    const metalMat = makeMat('#94a3b8', 0.22, 0.85);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#0f172a',
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
    });
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.55);
    wingShape.lineTo(2.1, -0.35);
    wingShape.lineTo(2.1, -0.78);
    wingShape.lineTo(0, -0.32);
    wingShape.lineTo(-2.1, -0.78);
    wingShape.lineTo(-2.1, -0.35);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    wingGeo.rotateX(Math.PI / 2);

    // Main fuselage along +Z
    addPart(group, new THREE.CylinderGeometry(0.32, 0.34, 2.7, 20), bodyMat, [0, 0.62, 0], [Math.PI / 2, 0, 0]);
    addPart(group, new THREE.ConeGeometry(0.32, 0.72, 20), accentMat, [0, 0.62, 1.71], [Math.PI / 2, 0, 0]);
    addPart(group, new THREE.ConeGeometry(0.34, 0.85, 18), bodyMat, [0, 0.64, -1.75], [-Math.PI / 2, 0, 0]);
    // Cockpit canopy
    addPart(group, new THREE.SphereGeometry(0.28, 16, 12), glassMat, [0, 0.82, 0.96], [0, 0, 0], [0.95, 0.65, 1.8]);
    // Swept main wings
    addPart(group, wingGeo, bodyMat, [0, 0.56, 0.15]);
    // Horizontal & vertical tail stabilizers
    addPart(group, new THREE.BoxGeometry(1.38, 0.06, 0.42), accentMat, [0, 0.72, -1.62]);
    addPart(group, new THREE.BoxGeometry(0.08, 0.72, 0.52), accentMat, [0, 1.08, -1.55], [-0.22, 0, 0]);
    // Wingtip nav beacons
    addPart(group, new THREE.SphereGeometry(0.06, 10, 8), makeMat('#ef4444', 0.2, 0.2, '#ef4444', 1.1), [-2.08, 0.54, -0.45]);
    addPart(group, new THREE.SphereGeometry(0.06, 10, 8), makeMat('#22c55e', 0.2, 0.2, '#22c55e', 1.1), [2.08, 0.54, -0.45]);
    // Twin jet nacelles & spinning turbines + nose propeller
    const turbines: THREE.Object3D[] = [];
    [-0.9, 0.9].forEach((nx) => {
      addPart(group, new THREE.CylinderGeometry(0.16, 0.14, 0.68, 14), metalMat, [nx, 0.42, 0.16], [Math.PI / 2, 0, 0]);
      const fanGroup = new THREE.Group();
      fanGroup.position.set(nx, 0.42, 0.51);
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.02), accentMat);
        blade.rotation.z = (b / 4) * Math.PI;
        fanGroup.add(blade);
      }
      group.add(fanGroup);
      turbines.push(fanGroup);
    });
    const noseProp = new THREE.Group();
    noseProp.position.set(0, 0.62, 2.08);
    addPart(noseProp, new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10), metalMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.52, 0.02), makeMat('#1e293b', 0.35, 0.5));
      blade.rotation.z = (b / 3) * Math.PI * 2;
      noseProp.add(blade);
    }
    group.add(noseProp);
    turbines.push(noseProp);

    // Compact landing skids/wheels grounded at Y=0
    addPart(group, new THREE.CylinderGeometry(0.03, 0.03, 0.28, 8), metalMat, [0, 0.22, 0.88]);
    addPart(group, new THREE.CylinderGeometry(0.1, 0.1, 0.07, 14), makeMat('#0f172a', 0.85, 0.05), [0, 0.1, 0.88], [0, 0, Math.PI / 2]);
    [-0.45, 0.45].forEach((gx) => {
      addPart(group, new THREE.CylinderGeometry(0.03, 0.03, 0.32, 8), metalMat, [gx, 0.24, -0.25]);
      addPart(group, new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), makeMat('#0f172a', 0.85, 0.05), [gx, 0.11, -0.25], [0, 0, Math.PI / 2]);
    });

    groundGroupBottomCenter(group);
    group.userData.explainerAnimRig = {
      kind: 'airplane',
      turbines,
    };
    return group;
  }

  if (id === 'helikopter_terbang') {
    group.name = 'Helikopter';
    const bodyMat = makeMat('#f59e0b', 0.32, 0.38);
    const darkMat = makeMat('#1e293b', 0.45, 0.65);
    const metalMat = makeMat('#cbd5e1', 0.22, 0.85);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#0f172a',
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
    });
    // Landing skids + cross struts
    [-0.58, 0.58].forEach((sx) => {
      addPart(group, new THREE.CylinderGeometry(0.035, 0.035, 2.2, 10), darkMat, [sx, 0.05, 0.15], [Math.PI / 2, 0, 0]);
      addPart(group, new THREE.CylinderGeometry(0.025, 0.025, 0.46, 8), metalMat, [sx * 0.78, 0.25, 0.62], [0, 0, sx > 0 ? 0.36 : -0.36]);
      addPart(group, new THREE.CylinderGeometry(0.025, 0.025, 0.46, 8), metalMat, [sx * 0.78, 0.25, -0.32], [0, 0, sx > 0 ? 0.36 : -0.36]);
    });
    // Cabin fuselage facing +Z
    addPart(group, new THREE.SphereGeometry(0.62, 20, 16), bodyMat, [0, 0.78, 0.22], [0, 0, 0], [0.85, 0.82, 1.48]);
    addPart(group, new THREE.SphereGeometry(0.56, 18, 14), glassMat, [0, 0.84, 0.56], [0, 0, 0], [0.76, 0.68, 1.05]);
    // Top engine cowling + mast
    addPart(group, new THREE.BoxGeometry(0.48, 0.28, 1.05), darkMat, [0, 1.28, 0.02]);
    addPart(group, new THREE.CylinderGeometry(0.06, 0.07, 0.32, 12), metalMat, [0, 1.52, 0.08]);
    // Tail boom & tail fin
    addPart(group, new THREE.CylinderGeometry(0.09, 0.18, 1.95, 12), bodyMat, [0, 0.92, -1.35], [Math.PI / 2, 0, 0]);
    addPart(group, new THREE.BoxGeometry(0.08, 0.58, 0.36), bodyMat, [0, 1.12, -2.28], [-0.26, 0, 0]);
    addPart(group, new THREE.BoxGeometry(0.75, 0.05, 0.24), darkMat, [0, 0.92, -1.95]);
    // Anti-collision beacon
    const beacon = addPart(group, new THREE.SphereGeometry(0.06, 10, 8), makeMat('#ef4444', 0.2, 0.1, '#ef4444', 1.2), [0, 1.44, -0.45]);

    // Main 4-blade rotor group (rotates around Y)
    const rotorMain = new THREE.Group();
    rotorMain.position.set(0, 1.66, 0.08);
    addPart(rotorMain, new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), metalMat, [0, 0, 0]);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 0.025, 0.12),
        i % 2 === 0 ? darkMat : makeMat('#334155', 0.4, 0.5)
      );
      blade.position.set(Math.cos((i / 4) * Math.PI * 2) * 0.88, 0, Math.sin((i / 4) * Math.PI * 2) * 0.88);
      blade.rotation.y = -(i / 4) * Math.PI * 2;
      blade.castShadow = true;
      rotorMain.add(blade);
    }
    group.add(rotorMain);

    // Tail rotor group (rotates around X)
    const rotorTail = new THREE.Group();
    rotorTail.position.set(0.11, 1.24, -2.3);
    for (let i = 0; i < 2; i++) {
      const tb = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.54, 0.075), makeMat('#facc15', 0.35, 0.3));
      tb.rotation.x = (i / 2) * Math.PI;
      rotorTail.add(tb);
    }
    group.add(rotorTail);

    groundGroupBottomCenter(group);
    group.userData.explainerAnimRig = {
      kind: 'helicopter',
      rotorMain,
      rotorTail,
      beacon,
    };
    return group;
  }

  if (id === 'truk_kargo') {
    group.name = 'Truk Kargo';
    const cabMat = makeMat('#2563eb', 0.28, 0.38);
    const cargoMat = makeMat('#f8fafc', 0.48, 0.12);
    const stripeMat = makeMat('#f59e0b', 0.35, 0.25);
    const chassisMat = makeMat('#1e293b', 0.55, 0.65);
    const tireMat = makeMat('#0f172a', 0.88, 0.05);
    const rimMat = makeMat('#cbd5e1', 0.25, 0.85);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#0f172a',
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
    });

    // Chassis rails (+Z forward)
    addPart(group, new THREE.BoxGeometry(1.18, 0.22, 3.6), chassisMat, [0, 0.42, -0.1]);
    // Front Cab (+Z)
    addPart(group, new THREE.BoxGeometry(1.24, 1.05, 1.08), cabMat, [0, 1.04, 1.15]);
    addPart(group, new THREE.BoxGeometry(1.14, 0.46, 0.08), glassMat, [0, 1.24, 1.67]);
    addPart(group, new THREE.BoxGeometry(0.86, 0.26, 0.06), rimMat, [0, 0.82, 1.69]);
    // Headlights
    addPart(group, new THREE.BoxGeometry(0.18, 0.12, 0.06), makeMat('#fef08a', 0.2, 0.1, '#fef08a', 1.3), [-0.45, 0.72, 1.7]);
    addPart(group, new THREE.BoxGeometry(0.18, 0.12, 0.06), makeMat('#fef08a', 0.2, 0.1, '#fef08a', 1.3), [0.45, 0.72, 1.7]);
    // Cargo Container Box
    addPart(group, new THREE.BoxGeometry(1.36, 1.38, 2.35), cargoMat, [0, 1.24, -0.62]);
    addPart(group, new THREE.BoxGeometry(1.38, 0.16, 2.25), stripeMat, [0, 1.25, -0.62]);

    // 6 Articulated Wheels (2 front steerable, 4 rear fixed)
    const wheels: THREE.Object3D[] = [];
    const steerPivots: THREE.Object3D[] = [];

    const makeWheel = (): THREE.Group => {
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 20), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wg.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.24, 12), rimMat);
      rim.rotation.z = Math.PI / 2;
      wg.add(rim);
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.05), chassisMat);
      wg.add(lug);
      return wg;
    };

    [-0.64, 0.64].forEach((wx) => {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wx, 0.32, 1.15);
      const fw = makeWheel();
      steerPivot.add(fw);
      group.add(steerPivot);
      steerPivots.push(steerPivot);
      wheels.push(fw);

      [-0.45, -1.25].forEach((wz) => {
        const rw = makeWheel();
        rw.position.set(wx, 0.32, wz);
        group.add(rw);
        wheels.push(rw);
      });
    });

    groundGroupBottomCenter(group);
    group.userData.explainerAnimRig = {
      kind: 'vehicle',
      wheels,
      steerPivots,
      wheelRadius: 0.32,
    };
    return group;
  }

  if (id === 'gunung_meletus') {
    group.name = 'Gunung Berapi Meletus';
    const rockMat = makeMat('#44403c', 0.92, 0.05);
    const ashSlopeMat = makeMat('#292524', 0.94, 0.04);
    const lavaMat = makeMat('#f97316', 0.25, 0.1, '#ef4444', 1.45);
    const smokeMat = makeMat('#64748b', 0.92, 0.02);

    // Mountain base & volcanic cone with crater depression
    addPart(group, new THREE.CylinderGeometry(2.65, 3.1, 0.26, 20), ashSlopeMat, [0, 0.13, 0]);
    addPart(group, new THREE.CylinderGeometry(0.68, 2.55, 2.15, 20, 3), rockMat, [0, 1.2, 0]);
    // 3 glowing lava rivers down mountain flanks
    [0.2, 2.2, 4.3].forEach((ang) => {
      const lavaFlow = addPart(
        group,
        new THREE.BoxGeometry(0.18, 0.08, 2.05),
        lavaMat,
        [Math.sin(ang) * 1.38, 1.12, Math.cos(ang) * 1.38]
      );
      lavaFlow.lookAt(Math.sin(ang) * 0.42, 2.22, Math.cos(ang) * 0.42);
    });
    // Molten crater pool
    const craterLava = addPart(group, new THREE.CylinderGeometry(0.54, 0.48, 0.14, 16), lavaMat, [0, 2.24, 0]);

    // Animated rising volcanic ash cloud puffs + ballistic lava ejecta
    const plumePuffs: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), smokeMat);
      puff.position.set(0, 2.4 + i * 0.35, 0);
      puff.castShadow = true;
      group.add(puff);
      plumePuffs.push(puff);
    }
    const lavaBombs: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const bomb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), lavaMat);
      bomb.position.set(0, 2.35, 0);
      group.add(bomb);
      lavaBombs.push(bomb);
    }

    groundGroupBottomCenter(group);
    group.userData.explainerAnimRig = {
      kind: 'volcano',
      craterLava,
      lavaMat,
      plumePuffs,
      lavaBombs,
    };
    return group;
  }

  if (id === 'ledakan_jamur') {
    group.name = 'Ledakan & Awan Jamur';
    const fireballMat = makeMat('#facc15', 0.25, 0.05, '#f97316', 1.8);
    const emberMat = makeMat('#ea580c', 0.45, 0.05, '#dc2626', 1.25);
    const smokeMat = makeMat('#94a3b8', 0.9, 0.02);
    const darkSmokeMat = makeMat('#475569', 0.92, 0.02);
    const shockMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#fb923c',
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.78,
      roughness: 0.3,
    });

    // Ground scorch crater pad
    addPart(group, new THREE.CylinderGeometry(1.5, 1.65, 0.06, 24), makeMat('#1c1917', 0.95, 0.02), [0, 0.03, 0]);
    // Shockwave ring
    const shockwave = addPart(
      group,
      new THREE.TorusGeometry(0.75, 0.08, 10, 32),
      shockMat,
      [0, 0.14, 0],
      [Math.PI / 2, 0, 0]
    );
    // Expanding Fireball core
    const fireball = addPart(group, new THREE.IcosahedronGeometry(0.62, 2), fireballMat, [0, 0.55, 0]);
    // Rising central smoke stem
    const stem = addPart(group, new THREE.CylinderGeometry(0.28, 0.44, 1.5, 16), darkSmokeMat, [0, 0.8, 0]);
    // Mushroom cap dome + outer cloud torus
    const capGroup = new THREE.Group();
    capGroup.position.set(0, 1.85, 0);
    addPart(capGroup, new THREE.SphereGeometry(0.92, 18, 14), smokeMat, [0, 0.2, 0], [0, 0, 0], [1.25, 0.72, 1.25]);
    addPart(capGroup, new THREE.TorusGeometry(0.74, 0.34, 12, 24), emberMat, [0, -0.05, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addPart(
        capGroup,
        new THREE.IcosahedronGeometry(0.42, 1),
        i % 2 === 0 ? smokeMat : darkSmokeMat,
        [Math.cos(a) * 0.85, 0.05, Math.sin(a) * 0.85]
      );
    }
    group.add(capGroup);

    groundGroupBottomCenter(group);
    group.userData.explainerAnimRig = {
      kind: 'explosion',
      shockwave,
      shockMat,
      fireball,
      fireballMat,
      stem,
      capGroup,
    };
    return group;
  }

  // pohon_kelapa
  group.name = 'Pohon Kelapa Tropis';
  const trunkMat = makeMat('#7c4a26', 0.86, 0.03);
  const frondMat = makeMat('#16a34a', 0.68, 0.04);
  const nutMat = makeMat('#654321', 0.7, 0.05);
  // 5 slightly curving trunk segments
  for (let i = 0; i < 5; i++) {
    addPart(
      group,
      new THREE.CylinderGeometry(0.11 - i * 0.012, 0.14 - i * 0.012, 0.52, 10),
      trunkMat,
      [i * 0.065, 0.25 + i * 0.46, 0],
      [0, 0, -0.07 * i]
    );
  }
  const topX = 0.28;
  const topY = 2.38;
  // 6 radiating palm fronds
  for (let f = 0; f < 6; f++) {
    const a = (f / 6) * Math.PI * 2;
    addPart(
      group,
      new THREE.ConeGeometry(0.24, 1.35, 6),
      frondMat,
      [topX + Math.cos(a) * 0.56, topY - 0.04, Math.sin(a) * 0.56],
      [Math.sin(a) * 1.12, -a, -Math.cos(a) * 1.12],
      [1.0, 1.0, 0.35]
    );
  }
  // 3 coconuts clustered at crown
  for (let c = 0; c < 3; c++) {
    const ca = (c / 3) * Math.PI * 2;
    addPart(
      group,
      new THREE.SphereGeometry(0.11, 12, 10),
      nutMat,
      [topX + Math.cos(ca) * 0.13, topY - 0.16, Math.sin(ca) * 0.13]
    );
  }
  groundGroupBottomCenter(group);
  return group;
}

/**
 * Deterministically updates animated sub-rigs on Explainer vehicles and disaster/blast props
 * at any exact timeline time `t` (identical in viewport scrubbing, playback, and video export).
 */
export function updateExplainerDynamicRig(
  obj: THREE.Object3D,
  time: number,
  travelDistance = 0,
  steerAngle = 0
): void {
  const rig = obj.userData?.explainerAnimRig as
    | {
        kind: 'airplane';
        turbines: THREE.Object3D[];
      }
    | {
        kind: 'helicopter';
        rotorMain: THREE.Object3D;
        rotorTail: THREE.Object3D;
        beacon?: THREE.Mesh;
      }
    | {
        kind: 'vehicle';
        wheels: THREE.Object3D[];
        steerPivots: THREE.Object3D[];
        wheelRadius?: number;
      }
    | {
        kind: 'volcano';
        craterLava?: THREE.Mesh;
        lavaMat?: THREE.MeshStandardMaterial;
        plumePuffs: THREE.Mesh[];
        lavaBombs: THREE.Mesh[];
      }
    | {
        kind: 'explosion';
        shockwave: THREE.Mesh;
        shockMat: THREE.MeshStandardMaterial;
        fireball: THREE.Mesh;
        fireballMat: THREE.MeshStandardMaterial;
        stem: THREE.Mesh;
        capGroup: THREE.Group;
      }
    | undefined;

  if (!rig) return;

  if (rig.kind === 'airplane') {
    const spin = time * 24;
    rig.turbines.forEach((hub, idx) => {
      hub.rotation.z = idx === rig.turbines.length - 1 ? -spin * 1.1 : spin;
    });
    return;
  }

  if (rig.kind === 'helicopter') {
    rig.rotorMain.rotation.y = time * 24;
    rig.rotorTail.rotation.x = time * 30;
    if (rig.beacon) {
      const mat = rig.beacon.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.65 + Math.max(0, Math.sin(time * 9)) * 1.4;
    }
    return;
  }

  if (rig.kind === 'vehicle') {
    const r = Math.max(0.15, rig.wheelRadius ?? 0.32);
    const wheelAngle = travelDistance / r;
    rig.wheels.forEach((w) => {
      w.rotation.x = wheelAngle;
    });
    const clampedSteer = Math.max(-0.55, Math.min(0.55, steerAngle));
    rig.steerPivots.forEach((p) => {
      p.rotation.y = clampedSteer;
    });
    return;
  }

  if (rig.kind === 'volcano') {
    if (rig.lavaMat) {
      rig.lavaMat.emissiveIntensity = 1.2 + Math.sin(time * 6.5) * 0.45;
    }
    rig.plumePuffs.forEach((puff, i) => {
      const phase = ((time * 0.42 + i / rig.plumePuffs.length) % 1 + 1) % 1;
      const swayX = Math.sin(phase * Math.PI * 2 + i * 1.3) * (0.28 + phase * 0.7);
      const swayZ = Math.cos(phase * Math.PI * 1.7 + i * 0.9) * (0.25 + phase * 0.55);
      puff.position.set(swayX, 2.25 + phase * 3.4, swayZ);
      const scl = 0.55 + Math.sin(phase * Math.PI) * 1.35;
      puff.scale.setScalar(Math.max(0.08, scl));
    });
    rig.lavaBombs.forEach((bomb, i) => {
      const phase = ((time * 0.72 + i / rig.lavaBombs.length) % 1 + 1) % 1;
      const ang = (i / rig.lavaBombs.length) * Math.PI * 2 + 0.35;
      const radial = 0.2 + phase * 2.05;
      const arcY = 2.25 + 4 * phase * (1 - phase) * 2.1 - phase * 1.1;
      bomb.position.set(Math.cos(ang) * radial, Math.max(0.25, arcY), Math.sin(ang) * radial);
      bomb.rotation.set(time * 3 + i, time * 2.2, 0);
      const s = 0.85 + Math.sin(phase * Math.PI) * 0.4;
      bomb.scale.setScalar(s);
    });
    return;
  }

  if (rig.kind === 'explosion') {
    const cycle = 5.0;
    const t = ((time % cycle) + cycle) % cycle;
    const p = t / cycle; // 0..1 across blast cycle

    // 1. Expanding ground shockwave ring (0 -> 0.45 of cycle)
    const shockP = Math.min(1, p / 0.45);
    const shockScale = 0.4 + shockP * 6.2;
    rig.shockwave.scale.set(shockScale, shockScale, 1);
    rig.shockwave.visible = shockP < 0.98;
    rig.shockMat.opacity = Math.max(0, (1 - shockP) * 0.85);

    // 2. Fireball flash & rapid growth
    const fireGrow = p < 0.25 ? p / 0.25 : 1 - (p - 0.25) * 0.45;
    const fireScl = Math.max(0.15, 0.25 + Math.max(0, fireGrow) * 1.55);
    rig.fireball.position.y = 0.35 + p * 1.15;
    rig.fireball.scale.setScalar(fireScl);
    rig.fireballMat.emissiveIntensity = Math.max(0.25, 2.2 * (1 - p * 0.75));

    // 3. Stem rising column
    const stemGrow = Math.min(1, p / 0.55);
    const stemSclY = 0.2 + stemGrow * 1.85;
    rig.stem.scale.set(0.7 + p * 0.55, stemSclY, 0.7 + p * 0.55);
    rig.stem.position.y = 0.75 * stemSclY;

    // 4. Mushroom cloud cap rising & billowing outward
    const capRise = Math.min(1, p / 0.75);
    rig.capGroup.position.y = 0.9 + capRise * 2.65;
    const capScl = 0.35 + capRise * 1.45;
    rig.capGroup.scale.set(capScl, 0.35 + capRise * 1.05, capScl);
    rig.capGroup.rotation.y = p * 0.65;
  }
}

// ============================================================================
// 3. Bulk Duplicate / Scatter Pattern Engine (No AI)
// ============================================================================

export type BulkDuplicatePattern = 'grid' | 'line' | 'scatter';

export interface BulkDuplicateTransform {
  position: Vec3Tuple;
  rotationYDelta: number;
  scaleFactor: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeBulkDuplicateTransforms(opts: {
  origin: Vec3Tuple;
  pattern: BulkDuplicatePattern;
  rows?: number;
  cols?: number;
  count?: number;
  spacing?: number;
  radius?: number;
  organicVariation?: boolean;
  seed?: number;
}): BulkDuplicateTransform[] {
  const [ox, oy, oz] = opts.origin;
  const spacing = Math.max(0.35, Math.min(10, opts.spacing ?? 1.15));
  const vary = Boolean(opts.organicVariation);
  const rand = mulberry32(opts.seed ?? 4201);
  const out: BulkDuplicateTransform[] = [];

  if (opts.pattern === 'grid') {
    const rows = Math.max(1, Math.min(6, Math.round(opts.rows ?? 3)));
    const cols = Math.max(1, Math.min(6, Math.round(opts.cols ?? 4)));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === 0 && c === 0) continue; // Keep original node as (0, 0)
        const jx = vary ? (rand() - 0.5) * spacing * 0.16 : 0;
        const jz = vary ? (rand() - 0.5) * spacing * 0.16 : 0;
        out.push({
          position: [
            Number((ox + c * spacing + jx).toFixed(3)),
            oy,
            Number((oz + r * spacing + jz).toFixed(3)),
          ],
          rotationYDelta: vary ? Number(((rand() - 0.5) * Math.PI * 2).toFixed(3)) : 0,
          scaleFactor: vary ? Number((0.85 + rand() * 0.3).toFixed(3)) : 1,
        });
      }
    }
    return out;
  }

  if (opts.pattern === 'line') {
    const count = Math.max(2, Math.min(20, Math.round(opts.count ?? 5)));
    for (let i = 1; i < count; i++) {
      out.push({
        position: [Number((ox + i * spacing).toFixed(3)), oy, oz],
        rotationYDelta: vary ? Number(((rand() - 0.5) * 0.6).toFixed(3)) : 0,
        scaleFactor: vary ? Number((0.88 + rand() * 0.24).toFixed(3)) : 1,
      });
    }
    return out;
  }

  // scatter
  const count = Math.max(2, Math.min(24, Math.round(opts.count ?? 8)));
  const radius = Math.max(0.8, Math.min(14, opts.radius ?? 3.2));
  for (let i = 0; i < count - 1; i++) {
    const angle = (i / Math.max(1, count - 1)) * Math.PI * 2 + rand() * 0.55;
    const dist = (0.35 + Math.sqrt(rand()) * 0.65) * radius;
    out.push({
      position: [
        Number((ox + Math.cos(angle) * dist).toFixed(3)),
        oy,
        Number((oz + Math.sin(angle) * dist).toFixed(3)),
      ],
      rotationYDelta: Number((rand() * Math.PI * 2).toFixed(3)),
      scaleFactor: Number((0.85 + rand() * 0.3).toFixed(3)),
    });
  }
  return out;
}

// ============================================================================
// 4. Deterministic Multi-Scene Storyboard Script Splitter (No AI)
// ============================================================================

export interface ManualStoryboardSceneDraft {
  title: string;
  narrationScript: string;
  duration: number;
  cues: SubtitleCue[];
  suggestedDiorama: ExplainerDioramaId;
  suggestedEnv: EnvironmentPreset;
}

function detectDioramaFromText(text: string, fallback: ExplainerDioramaId): ExplainerDioramaId {
  const low = text.toLowerCase();
  if (/sawah|padi|petani|cangkul|traktor|irigasi|panen|lumpur|gabah|benih/.test(low)) {
    return 'diorama_sawah';
  }
  if (/kebun|taman|hutan|pohon|alam|hujan|bunga|kolam|gunung/.test(low)) {
    return 'diorama_kebun';
  }
  if (/kota|jalan|mobil|truk|lalu lintas|gedung|toko|pengiriman/.test(low)) {
    return 'diorama_kota';
  }
  if (/kelas|sekolah|belajar|guru|murid|buku|edukasi|kampus|papan/.test(low)) {
    return 'diorama_kelas';
  }
  return fallback;
}

function envForDiorama(id: ExplainerDioramaId): EnvironmentPreset {
  const found = EXPLAINER_DIORAMAS.find((d) => d.id === id);
  return found?.recommendedEnv ?? 'studio_dark';
}

export function buildStoryboardScenesFromScript(
  rawScript: string,
  opts?: {
    defaultDiorama?: ExplainerDioramaId;
    autoDetectDiorama?: boolean;
    wordsPerSecond?: number;
  }
): ManualStoryboardSceneDraft[] {
  const cleaned = rawScript.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const defaultDiorama = opts?.defaultDiorama ?? 'diorama_panggung';
  const autoDetect = opts?.autoDetectDiorama ?? true;
  const wps = Math.max(1.4, Math.min(4.0, opts?.wordsPerSecond ?? 2.3));

  // Split by explicit blank lines or "Scene X:" / "Babak X:" headings; fallback to grouping every 2 lines
  let blocks = cleaned
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  if (blocks.length === 1) {
    const lines = cleaned
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length >= 3) {
      blocks = [];
      for (let i = 0; i < lines.length; i += 2) {
        blocks.push(lines.slice(i, i + 2).join('\n'));
      }
    }
  }

  return blocks.slice(0, 12).map((block, idx) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    let title = `Babak ${idx + 1}`;
    let bodyLines = lines;

    const first = lines[0] ?? '';
    const headingMatch = /^(?:scene|babak|bagian|tahap)\s*\d*\s*[:\-–]\s*(.+)$/i.exec(first);
    if (headingMatch) {
      title = headingMatch[1].trim().slice(0, 48) || title;
      bodyLines = lines.slice(1);
    } else if (first.length <= 42 && lines.length > 1 && !/[.!?]$/.test(first)) {
      title = first;
      bodyLines = lines.slice(1);
    }

    const narrationScript = (bodyLines.length > 0 ? bodyLines : lines).join('\n');
    const cues = segmentExplainerScript(narrationScript, {
      wordsPerSecond: wps,
      minCueDuration: 2.0,
      gapSeconds: 0.18,
    });
    const lastCueEnd = cues[cues.length - 1]?.endTime ?? 4.5;
    const duration = Math.max(3, Math.min(45, Math.ceil(lastCueEnd + 0.4)));
    const suggestedDiorama = autoDetect
      ? detectDioramaFromText(`${title} ${narrationScript}`, defaultDiorama)
      : defaultDiorama;

    return {
      title,
      narrationScript,
      duration,
      cues,
      suggestedDiorama,
      suggestedEnv: envForDiorama(suggestedDiorama),
    };
  });
}
