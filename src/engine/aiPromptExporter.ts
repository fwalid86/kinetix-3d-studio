import {
  EnvironmentPreset,
  SceneNodeMeta,
  ScreenPreviewId,
} from '../types/studio';
import { StoryboardSceneRecord } from './projectStorage';
import { BUILTIN_ASSET_CATALOG } from './realisticModels';
import { BUILTIN_ASSET_METRICS, formatBuiltinAssetDimensionsSummary } from './assetMetrics';

export type ExternalAiPromptMode = 'full_project' | 'script';

export type ExternalPromptFocusPreset =
  | 'auto'
  | 'vehicle_machine'
  | 'character_story'
  | 'diorama_world'
  | 'explainer_2d_3d'
  | 'product_showcase';

export interface ExternalPromptBuildOptions {
  mode: ExternalAiPromptMode;
  focusPreset?: ExternalPromptFocusPreset;
  projectTitle?: string;
  nodes: SceneNodeMeta[];
  storyboardScenes?: StoryboardSceneRecord[];
  duration: number;
  environmentPreset: EnvironmentPreset;
  screenPreview?: ScreenPreviewId;
  includeCurrentScene: boolean;
  includeExamples: boolean;
  compactMode?: boolean;
  planFirst?: boolean;
  userIdea?: string;
}

function formatVec3(v: [number, number, number]): string {
  return `[${v.map((n) => Number(n.toFixed(2))).join(', ')}]`;
}

function buildAssetCatalogSection(): string {
  const groups: Array<{ cat: string; title: string }> = [
    { cat: 'primitive', title: 'Primitif 3D' },
    { cat: 'shape2d', title: 'Bentuk 2D & Widget Explainer' },
    { cat: 'realistic', title: 'Aset 3D Realistik & Lingkungan' },
    { cat: 'light', title: 'Pencahayaan Studio' },
    { cat: 'camera', title: 'Kamera' },
  ];

  return groups
    .map(({ cat, title }) => {
      const items = BUILTIN_ASSET_CATALOG.filter((a) => a.category === cat);
      if (items.length === 0) return '';
      const lines = items.map((a) => `- \`${a.key}\` — ${a.name}: ${a.description}`);
      return `### ${title}\n${lines.join('\n')}`;
    })
    .filter(Boolean)
    .join('\n\n');
}

function buildCoordinateAndDimensionsSection(): string {
  return `## 2. Konvensi Koordinat & Dimensi Primitif / Aset Bawaan
- Sistem koordinat Three.js Right-Handed: \`Y+\` ke atas (lantai berada di \`Y = 0\`), \`X+\` ke kanan, \`Z+\` ke depan (menuju penonton).
- Semua sudut \`rotation\` memakai satuan **radian** (misal \`90° = 1.5708\`, \`180° = 3.1416\`, \`45° = 0.7854\`). Di Scripting Editor tersedia helper \`kx.deg(derajat)\`.
- **Dimensi asli SEMUA aset bawaan sebelum di-\`scale\`** (meter, dasar menapak \`minY = 0\` kecuali disebut lain):
  - ${formatBuiltinAssetDimensionsSummary()}
- **Aturan Rigging & Engsel**:
  - Gunakan induk \`kind: "group"\` (\`assetKey: "group"\`, \`scale: [1, 1, 1]\`) atau \`kx.addJoint(nama, parent, [jx, jy, jz])\` untuk menggabungkan bagian karakter/mesin; hindari menempelkan anak yang berotasi ke induk dengan \`scale\` non-seragam agar anak tidak terdistorsi.
  - Untuk engsel satu sisi (lengan di bahu, pintu di kusen), gunakan \`pivotAnchor: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back'\` atau \`shiftPivot(...)\` / \`pivotOffset\`.
  - \`lookAtTargetId\` (atau \`setLookAt(target)\` di script) selalu mengarahkan sumbu lokal \`+Z\` objek menatap \`target\` selama animasi dan export video — letakkan mata/visor/lensa di sisi \`+Z\`.
  - Khusus \`kx.addCustomMesh(geo, opts)\`: titik origin geometri mengikuti koordinat vertex \`THREE.BufferGeometry\` buatan Anda sendiri (tidak otomatis digeser ke \`y = 0\` seperti primitif bawaan), jadi gunakan \`groundToFloor: true\`, \`placeOnFloor()\`, atau \`pivotAnchor\`.`;
}

function buildCompactProjectJsonForPrompt(opts: ExternalPromptBuildOptions): string {
  const compactNodes = opts.nodes.map((n) => ({
    meta: {
      id: n.id,
      name: n.name,
      kind: n.kind,
      assetKey: n.assetKey,
      ...(n.parentId ? { parentId: n.parentId } : {}),
      ...(n.pivotOffset ? { pivotOffset: n.pivotOffset } : {}),
      ...(n.lookAtTargetId ? { lookAtTargetId: n.lookAtTargetId } : {}),
      visible: n.visible,
      locked: n.locked,
      position: n.position,
      rotation: n.rotation,
      scale: n.scale,
      material: n.material,
      keyframes: n.keyframes,
      ...(n.cameraTarget ? { cameraTarget: n.cameraTarget } : {}),
      ...(n.cameraFov !== undefined ? { cameraFov: n.cameraFov } : {}),
      ...(n.characterAction ? { characterAction: n.characterAction } : {}),
      ...(n.customCallout ? { customCallout: n.customCallout } : {}),
      ...(n.customCounter ? { customCounter: n.customCounter } : {}),
      ...(n.customFlowArrow ? { customFlowArrow: n.customFlowArrow } : {}),
      ...(n.customPieChart ? { customPieChart: n.customPieChart } : {}),
      ...(n.customBanner ? { customBanner: n.customBanner } : {}),
    },
  }));

  const compactScenes = opts.storyboardScenes?.map((sc) => ({
    id: sc.id,
    title: sc.title,
    duration: sc.duration,
    narrationScript: sc.narrationScript,
    environmentPreset: sc.environmentPreset,
    cameraViewMode: sc.cameraViewMode,
    subtitles: sc.subtitles,
    nodes: sc.nodes.map((item) => ({ meta: item.meta })),
  }));

  const snapshot = {
    format: 'kinetix3d-project',
    version: 1,
    title: opts.projectTitle || 'Project Aktif',
    duration: opts.duration,
    environmentPreset: opts.environmentPreset,
    screenPreview: opts.screenPreview || 'full',
    nodes: compactNodes,
    ...(compactScenes && compactScenes.length > 0 ? { storyboardScenes: compactScenes } : {}),
  };

  return `## 6. Snapshot Project Saat Ini (Untuk Dimodifikasi / Dilanjutkan)
\`\`\`json
${JSON.stringify(snapshot, null, 2)}
\`\`\``;
}

function buildCurrentSceneSummaryForScript(
  nodes: SceneNodeMeta[],
  duration: number,
  environmentPreset: EnvironmentPreset,
  storyboardCount = 0
): string {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const header = [
    '## 6. Kondisi Scene Aktif Saat Ini (Untuk Dimodifikasi / Dilanjutkan)',
    `- Durasi timeline aktif: \`${duration}\` detik`,
    `- Preset lingkungan aktif: \`${environmentPreset}\``,
    `- Jumlah objek di scene aktif: ${nodes.length}`,
    ...(storyboardCount > 0 ? [`- Jumlah scene di Storyboard: ${storyboardCount}`] : []),
  ];

  if (nodes.length === 0) {
    header.push('- Scene masih kosong.');
    return header.join('\n');
  }

  header.push(
    '- Catatan: Jika user ingin mempertahankan objek yang ada, jangan panggil `kx.clear()`; ambil handle via `const obj = kx.get("NamaObjek");`.',
    '',
    'Daftar objek:'
  );

  const items = nodes.map((n, idx) => {
    const parentName = n.parentId ? byId.get(n.parentId)?.name ?? n.parentId : null;
    const lookAtName = n.lookAtTargetId ? byId.get(n.lookAtTargetId)?.name ?? n.lookAtTargetId : null;
    const metric = BUILTIN_ASSET_METRICS[n.assetKey];
    const estSize: [number, number, number] | null = metric
      ? [
          Number((metric.size[0] * Math.abs(n.scale[0])).toFixed(2)),
          Number((metric.size[1] * Math.abs(n.scale[1])).toFixed(2)),
          Number((metric.size[2] * Math.abs(n.scale[2])).toFixed(2)),
        ]
      : null;
    const parts = [
      `assetKey=\`${n.assetKey}\``,
      `pos=${formatVec3(n.position)}`,
      `rot=${formatVec3(n.rotation)}`,
      `scale=${formatVec3(n.scale)}`,
      ...(estSize ? [`estSize=${formatVec3(estSize)}`] : []),
      `keyframes=${n.keyframes.length}`,
    ];
    if (parentName) parts.push(`parent="${parentName}"`);
    if (lookAtName) parts.push(`lookAt="${lookAtName}"`);
    if (n.pivotOffset) parts.push(`pivotOffset=${formatVec3(n.pivotOffset)}`);
    return `${idx + 1}. **"${n.name}"** (${parts.join(', ')})`;
  });

  return [...header, ...items].join('\n');
}

const FULL_PROJECT_EXAMPLE_JSON = `## 5. Contoh Full Project Multi-Scene (\`.kinetix3d.json\`)
\`\`\`json
{
  "format": "kinetix3d-project",
  "version": 1,
  "id": "proj_edukasi_satelit",
  "title": "Cara Kerja Satelit Mengamati Bumi",
  "duration": 6,
  "cameraViewMode": "director",
  "environmentPreset": "night_world",
  "screenPreview": "desktop_16_9",
  "effectsConfig": {
    "particlePreset": "dust",
    "particleIntensity": 0.6,
    "cameraShake": 0,
    "cameraShakeSpeed": 6,
    "contactShadow": false,
    "dofEnabled": false
  },
  "subtitles": [
    { "id": "s1_sub1", "startTime": 0.2, "endTime": 5.6, "text": "Scene 1: Satelit mengorbit sambil mengarahkan sensornya tepat ke Bumi." }
  ],
  "subtitleConfig": {
    "enabled": true,
    "style": "karaoke_bold",
    "fontSize": 42,
    "yPercent": 78,
    "accentColor": "#fbbf24",
    "textColor": "#ffffff"
  },
  "activeStoryboardSceneId": "scene_1",
  "nodes": [
    {
      "meta": {
        "id": "earth_1",
        "name": "Bumi",
        "kind": "primitive",
        "assetKey": "sphere",
        "pivotOffset": [0, 0.75, 0],
        "visible": true,
        "locked": false,
        "position": [0, 1.8, 0],
        "rotation": [0, 0, 0],
        "scale": [1.5, 1.5, 1.5],
        "material": { "color": "#0284c7", "roughness": 0.45, "metalness": 0.1, "emissive": "#0369a1", "emissiveIntensity": 0.35 },
        "keyframes": [
          { "id": "ek1", "time": 0, "position": [0, 1.8, 0], "rotation": [0, 0, 0], "scale": [1.5, 1.5, 1.5], "easing": "linear" },
          { "id": "ek2", "time": 6, "position": [0, 1.8, 0], "rotation": [0, 3.14, 0], "scale": [1.5, 1.5, 1.5], "easing": "linear" }
        ]
      }
    },
    {
      "meta": {
        "id": "sat_body",
        "name": "Badan Satelit",
        "kind": "primitive",
        "assetKey": "box",
        "pivotOffset": [0, 0.6, 0],
        "lookAtTargetId": "earth_1",
        "visible": true,
        "locked": false,
        "position": [2.8, 2.7, 0.5],
        "rotation": [0, 0, 0],
        "scale": [0.45, 0.45, 0.65],
        "material": { "color": "#e2e8f0", "roughness": 0.25, "metalness": 0.85 },
        "smoothPath": true,
        "keyframes": [
          { "id": "sk1", "time": 0, "position": [2.8, 2.7, 0.5], "easing": "easeInOut" },
          { "id": "sk2", "time": 3, "position": [0, 3.2, 2.8], "easing": "easeInOut" },
          { "id": "sk3", "time": 6, "position": [-2.8, 2.5, 0.6], "easing": "easeInOut" }
        ]
      }
    },
    {
      "meta": {
        "id": "sat_panel_l",
        "name": "Panel Surya Kiri",
        "kind": "primitive",
        "assetKey": "box",
        "parentId": "sat_body",
        "pivotOffset": [0, 0.6, 0],
        "visible": true,
        "locked": false,
        "position": [-1.25, 0, 0],
        "rotation": [0, 0, 0],
        "scale": [1.5, 0.08, 0.65],
        "material": { "color": "#1d4ed8", "roughness": 0.18, "metalness": 0.6, "emissive": "#1e40af", "emissiveIntensity": 0.3 },
        "keyframes": []
      }
    },
    {
      "meta": {
        "id": "cam_1",
        "name": "Kamera Orbit Satelit",
        "kind": "camera",
        "assetKey": "director_camera",
        "visible": true,
        "locked": false,
        "position": [0.8, 3.2, 7.2],
        "rotation": [0, 0, 0],
        "scale": [1, 1, 1],
        "cameraTarget": [0, 2.0, 0],
        "cameraFov": 45,
        "keyframes": [
          { "id": "ck1", "time": 0, "position": [0.8, 3.2, 7.2], "cameraTarget": [0, 2.0, 0], "cameraFov": 45, "easing": "easeInOut" },
          { "id": "ck2", "time": 6, "position": [-1.5, 3.0, 6.8], "cameraTarget": [0, 2.0, 0], "cameraFov": 42, "easing": "easeInOut" }
        ]
      }
    }
  ],
  "storyboardScenes": [
    {
      "id": "scene_1",
      "title": "Scene 1: Orbit & Pemindaian Bumi",
      "duration": 6,
      "narrationScript": "Satelit mengorbit sambil mengarahkan sensornya tepat ke Bumi.",
      "visualPrompt": "Satelit mengorbit bumi malam hari dengan lookAt",
      "cameraViewMode": "director",
      "environmentPreset": "night_world",
      "subtitles": [
        { "id": "s1_sub1", "startTime": 0.2, "endTime": 5.6, "text": "Scene 1: Satelit mengorbit sambil mengarahkan sensornya tepat ke Bumi." }
      ],
      "nodes": [
        {
          "meta": {
            "id": "earth_1",
            "name": "Bumi",
            "kind": "primitive",
            "assetKey": "sphere",
            "pivotOffset": [0, 0.75, 0],
            "visible": true,
            "locked": false,
            "position": [0, 1.8, 0],
            "rotation": [0, 0, 0],
            "scale": [1.5, 1.5, 1.5],
            "material": { "color": "#0284c7", "roughness": 0.45, "metalness": 0.1, "emissive": "#0369a1", "emissiveIntensity": 0.35 },
            "keyframes": [
              { "id": "ek1", "time": 0, "position": [0, 1.8, 0], "rotation": [0, 0, 0], "scale": [1.5, 1.5, 1.5], "easing": "linear" },
              { "id": "ek2", "time": 6, "position": [0, 1.8, 0], "rotation": [0, 3.14, 0], "scale": [1.5, 1.5, 1.5], "easing": "linear" }
            ]
          }
        },
        {
          "meta": {
            "id": "sat_body",
            "name": "Badan Satelit",
            "kind": "primitive",
            "assetKey": "box",
            "pivotOffset": [0, 0.6, 0],
            "lookAtTargetId": "earth_1",
            "visible": true,
            "locked": false,
            "position": [2.8, 2.7, 0.5],
            "rotation": [0, 0, 0],
            "scale": [0.45, 0.45, 0.65],
            "material": { "color": "#e2e8f0", "roughness": 0.25, "metalness": 0.85 },
            "smoothPath": true,
            "keyframes": [
              { "id": "sk1", "time": 0, "position": [2.8, 2.7, 0.5], "easing": "easeInOut" },
              { "id": "sk2", "time": 3, "position": [0, 3.2, 2.8], "easing": "easeInOut" },
              { "id": "sk3", "time": 6, "position": [-2.8, 2.5, 0.6], "easing": "easeInOut" }
            ]
          }
        },
        {
          "meta": {
            "id": "sat_panel_l",
            "name": "Panel Surya Kiri",
            "kind": "primitive",
            "assetKey": "box",
            "parentId": "sat_body",
            "pivotOffset": [0, 0.6, 0],
            "visible": true,
            "locked": false,
            "position": [-1.25, 0, 0],
            "rotation": [0, 0, 0],
            "scale": [1.5, 0.08, 0.65],
            "material": { "color": "#1d4ed8", "roughness": 0.18, "metalness": 0.6, "emissive": "#1e40af", "emissiveIntensity": 0.3 },
            "keyframes": []
          }
        },
        {
          "meta": {
            "id": "cam_1",
            "name": "Kamera Orbit Satelit",
            "kind": "camera",
            "assetKey": "director_camera",
            "visible": true,
            "locked": false,
            "position": [0.8, 3.2, 7.2],
            "rotation": [0, 0, 0],
            "scale": [1, 1, 1],
            "cameraTarget": [0, 2.0, 0],
            "cameraFov": 45,
            "keyframes": [
              { "id": "ck1", "time": 0, "position": [0.8, 3.2, 7.2], "cameraTarget": [0, 2.0, 0], "cameraFov": 45, "easing": "easeInOut" },
              { "id": "ck2", "time": 6, "position": [-1.5, 3.0, 6.8], "cameraTarget": [0, 2.0, 0], "cameraFov": 42, "easing": "easeInOut" }
            ]
          }
        }
      ]
    },
    {
      "id": "scene_2",
      "title": "Scene 2: Data Transmisi & Counter",
      "duration": 5,
      "narrationScript": "Data sinyal terkirim hingga 100% secara real-time.",
      "visualPrompt": "Label callout dan counter 0 sampai 100%",
      "cameraViewMode": "director",
      "environmentPreset": "studio_dark",
      "subtitles": [
        { "id": "s2_sub1", "startTime": 0.2, "endTime": 4.8, "text": "Scene 2: Data sinyal terkirim hingga 100% secara real-time." }
      ],
      "nodes": [
        {
          "meta": {
            "id": "ctr_1",
            "name": "Counter Transmisi",
            "kind": "shape2d",
            "assetKey": "counter_3d",
            "visible": true,
            "locked": false,
            "position": [0, 1.8, 0],
            "rotation": [0, 0, 0],
            "scale": [1, 1, 1],
            "customCounter": {
              "label": "DATA TERKIRIM",
              "startValue": 0,
              "endValue": 100,
              "suffix": "%",
              "decimals": 0,
              "startTime": 0.4,
              "endTime": 4.2,
              "accentColor": "#38bdf8",
              "bgColor": "#0f172a",
              "textColor": "#ffffff",
              "billboard": true
            },
            "keyframes": []
          }
        },
        {
          "meta": {
            "id": "cam_2",
            "name": "Kamera Counter",
            "kind": "camera",
            "assetKey": "director_camera",
            "visible": true,
            "locked": false,
            "position": [0, 2.1, 5.2],
            "rotation": [0, 0, 0],
            "scale": [1, 1, 1],
            "cameraTarget": [0, 1.8, 0],
            "cameraFov": 42,
            "keyframes": []
          }
        }
      ]
    }
  ]
}
\`\`\``;

const SCRIPT_EXAMPLE_SECTION = `## 5. Contoh Script Lengkap Siap Jalan
\`\`\`javascript
kx.clear();
kx.setDuration(8);
kx.setEnvironment('studio_dark');
kx.setCameraMode('director');

const target = kx.add('sphere', {
  name: 'Bola_Target',
  position: [2.2, 2.4, 2.0],
  scale: [0.4, 0.4, 0.4],
  pivotOffset: [0, 0.75, 0],
  color: '#fb923c',
  emissive: '#f97316',
  emissiveIntensity: 1.6,
});
target
  .keyframe(0, { position: [2.2, 2.4, 2.0], easing: 'easeInOut' })
  .keyframe(4, { position: [-2.1, 1.5, 2.5], easing: 'easeInOut' })
  .keyframe(8, { position: [2.2, 2.4, 2.0], easing: 'easeInOut' });

const root = kx.group('Robot_Root', []);
kx.add('box', {
  name: 'Badan',
  parent: root,
  position: [0, 0.8, 0],
  scale: [0.85, 0.95, 0.45],
  color: '#1e293b',
  metalness: 0.75,
  roughness: 0.3,
});

const tanganKanan = kx.add('capsule', {
  name: 'Tangan_Kanan',
  parent: root,
  position: [0.64, 1.0, 0],
  scale: [0.24, 0.58, 0.24],
  color: '#64748b',
});
tanganKanan.shiftPivot('top');
tanganKanan
  .keyframe(0, { rotation: [0, 0, 0.2], easing: 'easeInOut' })
  .keyframe(4, { rotation: [-1.15, 0, 0.28], easing: 'easeInOut' })
  .keyframe(8, { rotation: [0, 0, 0.2], easing: 'easeInOut' });

const kepala = kx.add('box', {
  name: 'Kepala',
  parent: root,
  position: [0, 2.4, 0],
  scale: [0.55, 0.55, 0.55],
  pivotOffset: [0, 0.6, 0],
  color: '#cbd5e1',
  lookAtTarget: target,
});
kx.add('sphere', {
  name: 'Mata_Kiri',
  parent: kepala,
  position: [-0.22, 0.05, 0.64],
  scale: [0.15, 0.15, 0.1],
  pivotOffset: [0, 0.75, 0],
  color: '#38bdf8',
  emissive: '#38bdf8',
  emissiveIntensity: 2.0,
});
kx.add('sphere', {
  name: 'Mata_Kanan',
  parent: kepala,
  position: [0.22, 0.05, 0.64],
  scale: [0.15, 0.15, 0.1],
  pivotOffset: [0, 0.75, 0],
  color: '#38bdf8',
  emissive: '#38bdf8',
  emissiveIntensity: 2.0,
});

const cam = kx.addCamera({
  name: 'Kamera_Utama',
  position: [1.2, 2.5, 6.2],
  cameraTarget: [0, 1.7, 0.5],
  cameraFov: 44,
});
cam
  .keyframe(0, { position: [1.2, 2.5, 6.2], cameraTarget: [0, 1.7, 0.5] })
  .keyframe(8, { position: [-1.2, 2.5, 6.2], cameraTarget: [0, 1.7, 0.5] });

kx.setSubtitles([
  { startTime: 0.3, endTime: 3.8, text: 'Kepala robot terus menatap bola secara otomatis.' },
  { startTime: 4.0, endTime: 7.7, text: 'Tangan berayun pada engsel bahu yang menempel di badan.' },
]);
kx.addSfx('whoosh', 0.2, 0.7);
kx.setTime(0);
kx.play();
\`\`\``;

function buildFullProjectPrompt(opts: ExternalPromptBuildOptions): string {
  const sections: string[] = [];

  sections.push(`# Kinetix 3D Studio — Panduan & Skema Full Project (\`.kinetix3d.json\`) untuk AI Eksternal

Anda bertindak sebagai Sutradara 3D, Technical Artist & Animator untuk aplikasi **Kinetix 3D Studio**.
Tugas Anda adalah merancang dan menghasilkan **1 file JSON project lengkap (\`.kinetix3d.json\`)** berisi scene animasi 3D/2D (bisa single-scene maupun multi-scene Storyboard), kamera sinematik, pencahayaan, efek partikel, rigging parent/pivot/lookAt, keyframe animasi, widget explainer, dan subtitle — yang akan langsung di-import ke menu **Muat Project -> Paste JSON / Buka File** di aplikasi.

## 1. Aturan Output Wajib
1. **Selalu keluarkan 1 blok JSON murni (\`\`\`json ... \`\`\`) yang valid** (tanpa komentar \`//\`, tanpa trailing comma, tanpa placeholder \`...\`).
2. Struktur root wajib memiliki \`"format": "kinetix3d-project"\`, \`"version": 1\`, \`"title"\`, \`"duration"\`, \`"cameraViewMode": "director"\`, dan array \`"nodes"\`.
3. Jika membuat cerita **multi-scene (Storyboard)**, isi \`"storyboardScenes": [ ... ]\`, set \`"activeStoryboardSceneId"\` ke ID scene pertama, dan **pastikan \`nodes\`, \`duration\`, \`environmentPreset\`, dan \`subtitles\` di root sama persis dengan Scene 1** agar langsung tampil saat dibuka.
4. Pastikan setiap \`id\` node unik di dalam scenenya, dan \`parentId\` / \`lookAtTargetId\` merujuk pada \`id\` node lain di scene yang sama.
5. Gunakan \`assetKey\` hanya dari daftar valid di Bagian 4.`);

  sections.push(buildCoordinateAndDimensionsSection());

  sections.push(`## 3. Skema Kontrak Data Full Project (\`KinetixProjectData\`)

### A. Root Project
- \`format\`: \`"kinetix3d-project"\`
- \`version\`: \`1\`
- \`title\`: string judul project
- \`duration\`: number (detik, misal \`8\`)
- \`cameraViewMode\`: \`"director"\` (pakai kamera animasi) atau \`"orbit"\`
- \`environmentPreset\`: \`"studio_dark" | "studio_light" | "daylight_world" | "sunset_world" | "night_world"\`
- \`screenPreview\`: \`"full" | "desktop_16_9" | "laptop_16_10" | "tablet_portrait" | "phone_portrait" | "phone_landscape" | "social_9_16" | "square_1_1"\`
- \`showGrid\`: boolean (opsional)
- \`lightingConfig\`: \`{ exposure, envIntensity, shadowsEnabled, keyColor, keyIntensity, sunElevation, sunAzimuth, hemiSkyColor, hemiGroundColor, hemiIntensity, rimColor, rimIntensity, fogEnabled, fogColor, fogDensity }\` (opsional)
- \`effectsConfig\`: \`{ particlePreset: "none"|"dust"|"rain"|"snow"|"sparks"|"confetti"|"bubbles"|"smoke", particleIntensity: 0.2..2.0, cameraShake: 0..1.0, cameraShakeSpeed: 1..15, contactShadow: boolean, contactShadowOpacity: 0.1..0.85, dofEnabled: boolean, dofStrength: 0..1.0 }\`
- \`compositingConfig\`: \`{ enabled: boolean, bloom: 0..1, exposure: 0.5..1.8, contrast: 0.6..1.6, saturation: 0..2.0, temperature: -1..1, vignette: 0..1, dofStrength: 0..1 }\` (opsional)
- \`subtitles\`: \`Array<{ id, startTime, endTime, text }>\`
- \`subtitleConfig\`: \`{ enabled: boolean, style: "karaoke_bold"|"box_modern"|"classic_outline", fontSize: 24..72, yPercent: 10..90, accentColor: "#hex", textColor: "#hex" }\`
- \`nodes\`: \`Array<{ meta: SceneNodeMeta }>\`
- \`storyboardScenes\` *(opsional, untuk multi-scene)*: \`Array<{ id, title, duration, narrationScript, visualPrompt, cameraViewMode, environmentPreset, lightingConfig?, effectsConfig?, showGrid?, nodes, subtitles, subtitleConfig?, audioClips: [] }>\`
- \`activeStoryboardSceneId\` *(opsional)*: ID scene pertama

### B. Struktur \`meta\` per Objek (\`SceneNodeMeta\`)
- Wajib: \`id\`, \`name\`, \`kind\` (\`"primitive" | "shape2d" | "custom_mesh" | "realistic" | "light" | "camera" | "group"\`), \`assetKey\`, \`visible\`, \`locked\`, \`position: [x,y,z]\`, \`rotation: [rx,ry,rz]\`, \`scale: [sx,sy,sz]\`, \`material\`, \`keyframes\`
- Hierarki & Rigging (opsional):
  - \`parentId\`: ID induk (transform anak menjadi lokal terhadap induk)
  - \`pivotOffset\`: \`[dx, dy, dz]\` menggeser titik tumpu lokal objek (misal \`[0, 1.38, 0]\` untuk engsel atas kapsul, \`[0, 0.75, 0]\` untuk pusat bola, \`[0, 0.6, 0]\` untuk pusat kubus)
  - \`lookAtTargetId\`: ID target yang terus ditatap sisi \`+Z\` objek (atau kamera)
  - \`smoothPath\`: boolean (haluskan lintasan keyframe spline bila >= 3 keyframe)
- Geometri 3D Kurva / Custom langsung di JSON (\`proceduralGeometry\`, opsional — set \`kind: "custom_mesh"\` & \`assetKey: "procedural_lathe" | "procedural_extrude" | "procedural_tube"\`):
  - Putar 360° (vas, botol, roket, kubah, cangkir, pelek): \`{ "type": "lathe", "points": [[radius0, y0], [radius1, y1], ...], "segments": 28 }\` (mulai dari \`y = 0\` ke atas agar menapak lantai)
  - Ekstrusi siluet 2D -> 3D (bodi mobil samping, sayap pesawat, sirip, roda gigi, perisai): \`{ "type": "extrude", "outline": [[x0, y0], [x1, y1], ...], "depth": 0.8, "bevel": true, "bevelThickness": 0.04, "centerZ": true }\`
  - Pipa / lengkungan / kabel 3D: \`{ "type": "tube", "path": [[x0,y0,z0], [x1,y1,z1], ...], "radius": 0.08, "tubularSegments": 32, "closed": false }\`
- Material PBR (\`material\`): \`{ color: "#hex", roughness: 0..1, metalness: 0..1, clearcoat: 0..1, transmission: 0..1, opacity: 0..1, emissive: "#hex", emissiveIntensity: 0..5, wireframe: boolean, flatShading: boolean, doubleSided: boolean, texturePreset: "none"|"brushed_metal"|"carbon_fiber"|"wood_grain"|"marble"|"grid_tech"|"checker" }\`
- Keyframe (\`keyframes\`): \`Array<{ id, time, position?, rotation?, scale?, opacity?, emissiveIntensity?, color?, visible?, cameraTarget?, cameraFov?, easing: "linear"|"easeIn"|"easeOut"|"easeInOut"|"bounce"|"elastic" }>\`
- Properti Khusus berdasarkan \`kind\` / \`assetKey\`:
  - \`kind: "camera"\` (\`director_camera\`): \`cameraTarget: [x,y,z]\`, \`cameraFov: 20..85\`
  - \`kind: "light"\`: \`lightColor: "#hex"\`, \`lightIntensity: number\`, \`lightDistance?: number\`, \`lightAngle?: number\`, \`lightCastShadow?: boolean\`
  - \`assetKey: "realistic_human"\`: \`characterAction: "none"|"idle"|"walk"|"run"|"wave"|"talk"|"point"|"celebrate"|"think"\`, \`characterSpeed: number\`
  - \`assetKey: "callout_3d"\`: \`customCallout: { title, subtitle?, accentColor, bgColor, textColor, billboard, pointerEnabled? }\`
  - \`assetKey: "counter_3d"\`: \`customCounter: { label, startValue, endValue, prefix?, suffix?, decimals?, startTime, endTime, accentColor, bgColor, textColor, billboard }\`
  - \`assetKey: "flow_arrow_3d"\`: \`customFlowArrow: { length, thickness, color, bgColor, speed, style: "chevron"|"dots"|"dashed", showHead, label? }\`
  - \`assetKey: "pie_chart_3d"\`: \`customPieChart: { title, slices: [{ label, value, color }], startTime, drawDuration, highlightMode: "auto_cycle"|"manual"|"none", highlightDuration, activeSliceIndex, donutRatio, showPercentages, showLegend, accentColor, bgColor, textColor, billboard }\`
  - \`assetKey: "banner_2d"\`: \`customBanner: { title, subtitle?, bgColor?, bgColorEnd?, accentColor?, textColor?, width?, height? }\`
- **Bundel Multi-File \`.zip\` *(opsional jika AI menghasilkan ZIP berisi JSON + aset eksternal)***:
  - Simpan manifest sebagai \`project.kinetix3d.json\` di root ZIP dan taruh model (\`.glb\`, \`.gltf\`, \`.obj\`, \`.fbx\`, \`.stl\`, \`.svg\`) atau audio (\`.mp3\`, \`.wav\`, \`.ogg\`) di folder \`assets/\`.
  - Pada node 3D eksternal, isi \`"kind": "imported"\` dan \`"assetPath": "assets/nama_model.glb"\`.
  - Pada item \`audioClips\`, isi \`"dataUrl": ""\` dan \`"assetPath": "assets/narasi.mp3"\`.`);

  sections.push(`## 4. Katalog Aset Bawaan Valid (\`assetKey\`)\n\n> **PENTING (KEBIJAKAN KREASI KUSTOM):** Secara default **WAJIB rakit objek baru secara kustom** (pakai primitif \`box/sphere/cylinder/cone/torus/capsule\` + \`proceduralGeometry\` \`lathe/extrude/tube\` + \`group\` & engsel). **JANGAN gunakan aset 3D jadi (kategori Realistik & Lingkungan)** seperti \`realistic_human\`, \`sports_coupe\`, \`modern_villa\`, dll. **KECUALI** pengguna secara eksplisit meminta memakai aset bawaan studio.\n\n${buildAssetCatalogSection()}`);

  if (opts.includeExamples) {
    sections.push(FULL_PROJECT_EXAMPLE_JSON);
  }

  if (opts.includeCurrentScene) {
    sections.push(buildCompactProjectJsonForPrompt(opts));
  }

  const focusPreset = opts.focusPreset ?? 'auto';
  const trimmedIdea = opts.userIdea?.trim();
  sections.push(buildAntiNgacoRulesSection('full_project', focusPreset, trimmedIdea));

  if (trimmedIdea) {
    sections.push(`---\n## Permintaan Project Saya\n${trimmedIdea}\n\nLangsung hasilkan 1 JSON \`.kinetix3d.json\` lengkap & valid sesuai blueprint spasial dan skema di atas.`);
  } else {
    sections.push(`---\nSekarang tunggu ide project animasi dari saya. Saat saya memberi topik/cerita animasi singkat maupun detail, kembangkan menjadi 1 JSON \`.kinetix3d.json\` lengkap sesuai blueprint spasial dan skema di atas.`);
  }

  return sections.join('\n\n');
}

function getFocusPresetDirective(focusPreset: ExternalPromptFocusPreset, mode: ExternalAiPromptMode): string {
  switch (focusPreset) {
    case 'vehicle_machine':
      return `- **Fokus Kendaraan / Mesin**: Pisahkan bodi utama (cab/fuselage/chassis) dari roda, baling-baling, rotor ekor, atau lengan mekanik. Pastikan roda berada di \`Y = radius_roda\` agar menyentuh lantai \`Y = 0\`, dan putar roda/rotor secara kontinu dengan \`easing: 'linear'\` di parent \`group\` berskala \`[1, 1, 1]\`.${mode === 'script' ? ' Gunakan `THREE.ExtrudeGeometry` / `LatheGeometry` untuk bentuk aerodinamis (bodi, sayap, knalpot).' : ' Gunakan `proceduralGeometry` (`extrude`/`lathe`/`tube`) pada bodi/sayap/pipa agar siluet kendaraan halus, bukan sekadar tumpukan kotak.'}`;
    case 'character_story':
      return `- **Fokus Karakter & Cerita**: **WAJIB rakit karakter artikulasi kustom** (torso, panggul, kepala, leher, paha, betis, telapak kaki, lengan atas, lengan bawah, tangan) memakai \`group\` + sendi engsel (\`kx.addJoint\` / \`shiftPivot('top')\` / \`pivotOffset\`) agar bisa berpose alami sesuai skenario (duduk di kursi dengan paha maju & lutut menekuk, membungkuk, melambai, memegang benda, dsb.). **JANGAN pakai \`realistic_human\`** kecuali pengguna memintanya secara eksplisit!`;
    case 'diorama_world':
      return `- **Fokus Diorama & Lingkungan**: Bangun alas tanah/lantai yang menyatu di \`Y = 0\`, dan **kreasikan sendiri elemen lingkungan** (pohon dari batang silinder/tube + tajuk multi-sphere/cone, batu dari icosahedron/noise, bangunan dari komposisi dinding+atap+jendela, furnitur/prop kustom) dengan variasi skala & jarak aman agar tidak bertabrakan. Jangan memakai aset 3D jadi kecuali diminta eksplisit. Tambahkan partikel suasana (\`dust\`/\`snow\`/\`rain\`) serta kamera gerak halus.`;
    case 'explainer_2d_3d':
      return `- **Fokus Video Explainer 2D/3D**: Kombinasikan objek fokus utama dengan widget \`callout_3d\`, \`counter_3d\`, \`flow_arrow_3d\`, dan \`banner_2d\` yang terpisah rapi (tidak menutupi objek utama). Arahkan \`director_camera\` agak frontal agar seluruh teks terbaca jelas, dan sertakan subtitle singkat yang sinkron.`;
    case 'product_showcase':
      return `- **Fokus Showcase Produk**: Tempatkan produk di atas alas/pedestal studio di pusat \`(0, 0, 0)\` dengan \`studio_dark\` atau \`studio_light\`, material PBR kontras (\`metalness\`, \`roughness\`, \`clearcoat\`), 1–2 lampu aksen (\`spot_light\`/\`point_light\`), serta rotasi turntable halus atau orbit kamera \`360°\` dekat produk.${mode === 'script' ? ' Wajib gunakan `THREE.LatheGeometry` atau `THREE.ExtrudeGeometry` via `kx.addCustomMesh` agar siluet produk melengkung halus (botol, gadget, jam, vas, dll), bukan kotak kasar.' : ' Wajib gunakan `proceduralGeometry` (`lathe` atau `extrude`) agar siluet produk melengkung halus (botol, vas, gadget, gelas, dll), bukan kotak kasar.'}`;
    default:
      return `- **Fokus Pintar (Auto)**: Pilih otomatis antara objek artikulasi (kendaraan/robot/mesin), diorama lingkungan, atau showcase/explainer paling cocok sesuai konteks permintaan user.`;
  }
}

function buildAntiNgacoRulesSection(
  mode: ExternalAiPromptMode,
  focusPreset: ExternalPromptFocusPreset,
  trimmedIdea?: string
): string {
  const wordCount = trimmedIdea ? trimmedIdea.split(/\s+/).filter(Boolean).length : 0;
  const isShortOrEmpty = !trimmedIdea || wordCount <= 18;

  const shortPromptBlock = isShortOrEmpty
    ? `### Ekspansi Otomatis untuk Prompt Singkat
- Permintaan pengguna singkat/ringkas — **JANGAN menghasilkan objek kotak seadanya atau animasi kaku**.
- Jabarkan otomatis menjadi adegan utuh berkualitas tinggi: proporsi realistis dalam meter, minimal 5–12 bagian/elemen pendukung yang saling terhubung rapi, material PBR yang kontras, pencahayaan dramatis, animasi berkelanjutan (minimal 2–3 gerakan berbeda yang harmonis), dan framing \`director_camera\` yang pas.`
    : '';

  const modeSpecificBlock =
    mode === 'script'
      ? `### Checklist Kualitas Script (\`kx.*\` + \`THREE.*\`) — 7 Aturan Wajib Anti-Asal-Asalan
1. **Wajib awali kode dengan komentar \`// BLUEPRINT SPASIAL:\`** (4–6 baris) berisi: pembagian **zona area** (kiri/tengah/kanan/belakang/jalur gerak), ukuran total subjek (meter), lantai \`Y = 0\`, arah depan (\`+Z\`), daftar part & engselnya, serta posisi kamera (\`~2.2x\` ukuran terbesar).
2. **Jarak Aman \`Box3\` & Penempatan Relatif**: Untuk dua objek solid bersebelahan \`A\` (lebar \`wA\`) dan \`B\` (lebar \`wB\`), jarak antar pusat **WAJIB \`>= wA/2 + wB/2 + 0.5\` meter** (atau pakai \`obj.placeNextTo(target, 'right'|'left'|'front'|'back', 0.5)\`, \`placeOnTopOf\`, \`placeOnSurface\`). Jangan menebak koordinat berdempetan!
3. **Koridor Gerak & Label Bebas Halangan**: Jalur gerak \`keyframes\` (\`moveBy\`) wajib bebas pohon/tiang/bangunan. Taruh \`callout_3d\`/\`counter_3d\`/\`banner_2d\` di atas (\`y >= maxY + 0.45\`) atau di ruang kosong depan-samping agar tidak tertelan objek 3D.
4. **Bentuk Halus & Custom**: Untuk benda melengkung, botol, bodi mobil, pesawat, sayap, kabel, atau furnitur, **prioritaskan \`kx.addCustomMesh(new THREE.LatheGeometry / ExtrudeGeometry / TubeGeometry(...))\`** daripada menumpuk kubus kasar.
5. **WAJIB Kreasi Kustom, Artikulasi & Grup Multi-Part (Anti-Aset Jadi)**: **DILARANG memakai aset 3D jadi bawaan** (\`realistic_human\`, \`sports_coupe\`, \`drone_quad\`, \`modern_villa\`, \`wooden_cabin\`, \`realistic_tree_hd\`, \`street_lamp\`, dll.) **KECUALI** pengguna secara eksplisit memerintahkan memakai aset yang sudah ada! Bangun sendiri setiap karakter, kendaraan, furnitur, bangunan, pohon, & prop menggunakan primitif (\`box\`, \`sphere\`, \`cylinder\`, \`cone\`, \`torus\`, \`capsule\`, \`icosahedron\`), \`THREE.LatheGeometry\`/\`ExtrudeGeometry\`/\`TubeGeometry\`, dan rantai sendi \`kx.addJoint\`/\`kx.attachHinge\`/\`kx.solveIK\`. (Misal: karakter **duduk** wajib punya sendi pinggul & lutut yang menekuk sehingga paha sejajar dudukan kursi, betis turun, dan kaki menapak lantai — bukan aset berdiri ditaruh di atas kursi!). Gabungkan setiap entitas ke \`const root = kx.group('Nama_Root', [])\` berskala \`[1, 1, 1]\`. Setiap prop/alat/aksesori dari >=2 mesh **WAJIB** dirapatkan dengan \`partB.connectTo(partA, ...)\` lalu dibungkus \`kx.group('Nama_Prop', [partA, partB])\` **SEBELUM** ditempel ke tangan/socket/keyframe. (Hanya jika user eksplisit meminta \`realistic_human\`, baru gunakan \`attachToHand\` / \`attachToSocket\`.)
6. **Shared Anchor, Penghubung 2 Titik & Orientasi Geometri**: Bagian yang harus sejajar pada satu sumbu (misal kursi + operator + kontrol, tiang + lampu, roda + as) **WAJIB** memakai variabel konstanta bersama (\`const axisX = ...\`) dan/atau \`alignWith\`/\`connectTo\`, bukan menebak angka terpisah. Untuk batang, pipa, kolom, kabel, jari-jari, atau palang miring antar 2 titik/objek, gunakan **\`kx.addConnector(ptAtauObjA, ptAtauObjB, { radius?, shape?: 'cylinder'|'box', parent?, color? })\`** agar panjang & rotasinya tepat otomatis. Ingat orientasi default Three.js: \`TorusGeometry\` berdiri di bidang **XY** (menghadap \`±Z\`), \`CylinderGeometry\`/\`ConeGeometry\` tegak di sumbu **Y**, \`PlaneGeometry\` menghadap **+Z**.
7. **Penempatan Dulu, Baru Keyframe + Hadap Searah Gerak + Batas Sendi Alami**: Panggil \`placeOnFloor\`/\`placeOnTopOf\`/\`placeNextTo\` **SEBELUM** menulis \`keyframe()\`, lalu pakai \`moveBy(...)\` atau baca \`getWorldPosition()\`. Untuk objek bergerak, panggil \`obj.autoAlignFacingToPath()\` agar tidak berjalan mundur/menyamping. Untuk sendi lengan/tubuh menggantung (\`-Y\`), jaga sudut dalam \`[-π, π]\`, hindari kombinasi \`|Rz| > 1.57\` + \`Rx < 0\`, siku \`Rx <= 0\`, lutut \`Rx >= 0\`, atau pakai \`kx.solveIK(...)\` & \`setJointLimits({ min, max })\`.
8. **Kualitas Visual, Jangkauan Target & Validasi Akhir**: Untuk scene outdoor/diorama/sinematik, matikan grid (\`kx.setShowGrid(false)\`), gunakan warna PBR membumi & \`texturePreset\` (\`'wood_grain'|'brushed_metal'|'marble'|'carbon_fiber'|'grid_tech'|'checker'\`), dan taruh objek target interaksi karakter dalam radius jangkauan alami (\`~0.8–1.3m\` di depan karakter). Sebelum \`kx.setTime(0); kx.play();\`, panggil **\`kx.resolveOverlaps({ minGap: 0.35 });\`** dan bila perlu cek \`kx.checkSpatialIssues()\`.`
      : `### Checklist Kualitas JSON Project (\`.kinetix3d.json\`) — 7 Aturan Wajib Anti-Asal-Asalan
1. **Rencanakan Peta Zona & Blueprint Spasial lebih dulu sebelum menulis JSON**: bagi area menjadi zona jelas, pastikan dasar objek menapak \`Y = 0\`, arah depan ke \`+Z\`, jarak antar pusat objek solid \`>= wA/2 + wB/2 + 0.5\` meter (atau pakai \`relativePlacement\`), dan jarak kamera \`~2.2x\` ukuran subjek.
2. **Koridor Gerak & Label Bebas Tumpang-Tindih**: Pastikan rentang lintasan animasi bebas dari prop statis, dan tempatkan \`callout_3d\`/\`banner_2d\` di atas/depan ruang kosong agar tidak tersembunyi di dalam bangunan/pohon.
3. **Bentuk Halus di JSON (\`proceduralGeometry\`)**: Untuk objek melengkung atau siluet khusus (botol, vas, roket, bodi mobil/pesawat, sayap, pipa, gagang), **gunakan \`kind: "custom_mesh"\` + \`proceduralGeometry\` (\`lathe\` / \`extrude\` / \`tube\`)** daripada menumpuk banyak \`box\` kasar!
4. **Hierarki, Socket & Rigging Tanpa Celah**: Buat node induk \`kind: "group", assetKey: "group", scale: [1, 1, 1]\` lalu tempelkan sub-bagian via \`parentId\` + \`parentSocket\` (\`"top"|"front"|"back"|"handR"|...\`) serta \`pivotOffset\` pada engselnya.
5. **Animasi Searah Lintas, Sendi Alami & Kamera Terbuka**: Setiap node beranimasi wajib punya keyframe di \`time: 0\`. Gunakan \`easing: "linear"\` untuk rotasi kontinu (roda/rotor/planet) dan \`smoothPath: true\` untuk jalur lengkung 3+ keyframe. Untuk sendi non-berputar (lengan/kaki/kepala), jaga rotasi di rentang wajar \`[-π, π]\` (lengan \`-Y\` ke depan = \`Rx < 0\`, jangan memakai \`|Rz| > 1.57\` bersama \`Rx < 0\` agar tangan tidak memutar ke belakang punggung) dan gunakan \`jointLimits\` bila perlu. Pastikan kamera \`director_camera\` mengarah tepat ke \`cameraTarget\` tanpa terhalang objek.
6. **Validitas JSON Murni**: Output akhir **WAJIB 1 blok \`\`\`json ... \`\`\` valid tanpa kode JavaScript atau komentar \`//\`.**`;

  return `## 7. Aturan Wajib Anti-Ngaco & Blueprint Spasial (Baca Sebelum Menjawab!)
${shortPromptBlock}
${getFocusPresetDirective(focusPreset, mode)}
${modeSpecificBlock}
- **Strict Grounding (Anti-Halusinasi)**: **DILARANG** mengarang properti, parameter, method \`kx.*\`, atau \`assetKey\` yang tidak tercantum pada dokumentasi di atas. Jangan mengklaim sudah merender atau melihat gambar jika belum benar-benar melihatnya.
- **Prinsip Sederhana-Tapi-Rapi (Batas Kompleksitas Sehat)**: **Satu objek sederhana yang semua bagiannya tersambung rapat jauh lebih baik daripada puluhan bagian kecil yang tercerai-berai.** Fokus pada **struktur & sendi fungsional utama** dari objek yang diminta (kendaraan, mesin, bangunan, furnitur, produk, alam, hewan, maupun karakter) — **hindari** memecah detail mikro berlebihan (baut, jari, kabel tipis, daun satuan) yang rawan melayang kecuali diminta khusus untuk adegan close-up.
- **Validasi Akhir (Internal 1x Run)**: Pastikan nol \`overlapping_objects\`, nol bagian sendi terlepas, tidak ada objek penting keluar dari pandangan \`director_camera\`, dan semua rotasi memakai **radian** (atau \`kx.deg(...)\` di script).`.trim();
}

function buildScriptPrompt(opts: ExternalPromptBuildOptions): string {
  const sections: string[] = [];

  sections.push(`# Kinetix 3D Studio — Panduan Konteks & API Scripting untuk AI Eksternal

Anda bertindak sebagai Technical Artist & Animator 3D untuk aplikasi **Kinetix 3D Studio**.
Tugas Anda adalah menerjemahkan ide animasi pengguna menjadi **script JavaScript siap jalan** untuk dijalankan langsung di **Scripting Editor** aplikasi ini.

## 1. Aturan Output Wajib
1. **Selalu jawab dengan 1 blok kode JavaScript (\`\`\`javascript ... \`\`\`) yang lengkap dan langsung bisa di-copy-paste lalu dijalankan** di Scripting Editor.
2. **Jangan gunakan** \`import\`, \`export\`, \`require\`, \`window\`, \`document\`, \`fetch\`, \`localStorage\`, atau \`alert\`. Sandbox hanya menyediakan global: \`kx\` (alias \`kinetix\`), \`bpy\`, \`THREE\`, \`print\`, \`log\`, dan \`Math\`.
3. Jika membuat scene baru dari awal, awali script dengan \`kx.clear();\` dan atur durasi (\`kx.setDuration(...)\`), lingkungan (\`kx.setEnvironment(...)\`), serta kamera (\`kx.addCamera(...)\` + \`kx.setCameraMode('director')\`).
4. Maksimum objek per scene adalah **400** objek. Beri \`name\` yang deskriptif dan unik untuk setiap objek penting.
5. Gunakan \`kx.deg(derajat)\` untuk rotasi agar mudah dibaca (semua rotasi Three.js memakai **radian**).`);

  sections.push(buildCoordinateAndDimensionsSection());

  sections.push(`## 3. Kontrak API \`kx.*\` Lengkap

### Kontrol Scene, Workspace, Timeline & Post-Processing
- \`kx.clear()\` — Hapus semua objek di scene.
- \`kx.setDuration(detik)\` — Atur panjang timeline (1–180 detik).
- \`kx.setTime(detik)\` — Pindahkan playhead ke detik tertentu.
- \`kx.play()\` / \`kx.pause()\` / \`kx.stop()\` — Mulai / jeda / hentikan animasi.
- \`kx.setLoop(bool)\` / \`kx.setAutoKey(bool)\` / \`kx.setMotionPath(bool)\` — Kontrol loop playback, auto-keyframe, dan jalur gerak.
- \`kx.setEnvironment(preset)\` — Preset: \`'studio_dark' | 'studio_light' | 'daylight_world' | 'sunset_world' | 'night_world'\`.
- \`kx.setLighting({ exposure, envIntensity, shadowsEnabled, keyColor, keyIntensity, sunElevation, sunAzimuth, hemiSkyColor, hemiGroundColor, hemiIntensity, rimColor, rimIntensity, fogEnabled, fogColor, fogDensity })\` — Atur pencahayaan detail & kabut studio.
- \`kx.setEffects({ particlePreset, particleIntensity, contactShadow, contactShadowOpacity, dofEnabled, dofStrength, cameraShake, cameraShakeSpeed })\` — \`particlePreset\`: \`'none' | 'dust' | 'rain' | 'snow' | 'sparks' | 'confetti' | 'bubbles' | 'smoke'\`.
- \`kx.setCompositing({ enabled, bloom, exposure, contrast, saturation, temperature, vignette, dofStrength })\` / \`kx.setCompositingLook('neutral' | 'cinema_warm' | 'neon_bloom' | 'noir' | 'reset')\` — Post-processing Node Compositor.
- \`kx.setWorkspace('layout' | 'modeling' | 'sculpting' | 'uv_editing' | 'texture_paint' | 'shading' | 'animation' | 'rendering' | 'compositing' | 'geometry_nodes' | 'scripting')\` — Pindah antar 11 workspace studio.
- \`kx.setStudioMode('animate' | 'model_edit' | 'sculpt' | 'poly_draw')\` / \`kx.setEditSubMode('vertex' | 'edge' | 'face')\` / \`kx.setTransformMode('translate' | 'rotate' | 'scale')\`
- \`kx.setCameraMode('orbit' | 'director')\` / \`kx.setCameraPreset('perspective' | 'front' | 'top' | 'side' | 'cinematic')\` / \`kx.focus(target)\`
- \`kx.setCursor(x, y, z)\` / \`kx.getCursor()\` / \`kx.setMirrorX(bool)\` / \`kx.setSnapGrid(bool)\` / \`kx.setShowGrid(bool)\` / \`kx.setSafeZone(bool)\` / \`kx.setZenMode(bool)\`
- \`kx.setSculptBrush({ brush, radius, strength })\` / \`kx.setPaintBrush({ color, radius, opacity, hardness, mode })\`
- \`kx.setPreview('full' | 'desktop_16_9' | 'laptop_16_10' | 'tablet_portrait' | 'phone_portrait' | 'phone_landscape' | 'social_9_16' | 'square_1_1')\` — Rasio frame video.
- \`kx.capturePng()\` / \`kx.openVideoExport()\` — Unduh snapshot PNG atau buka modal export video.

### Menambah & Mengelola Objek
- \`kx.add(assetKey, opts?)\` — Tambah aset bawaan dan kembalikan \`handle\`. **WAJIB utamakan \`size: [lebarX, tinggiY, panjangZ]\` (meter eksak!)** daripada \`scale\` karena ukuran dasar primitif bukan 1m (\`box=1.2m\`, \`cylinder=1.2×1.4×1.2m\`, \`sphere=1.5m\`, \`capsule=0.9×1.6×0.9m\`).
  - \`opts\`: \`{ name, position: [x,y,z], localPosition, worldPosition, placeOnFloor, floorY, rotation: [rx,ry,rz], size: [w,h,d] | angka, scale: [sx,sy,sz], color: '#hex', roughness, metalness, emissive, emissiveIntensity, clearcoat, transmission, opacity, doubleSided, wireframe, flatShading, texturePreset, materialPreset: 'chrome'|'gold'|'glass'|'carbon'|'wood'|'neon', visible, locked, parent, lookAtTarget, pivotOffset, smoothPath, characterAction, characterSpeed, lipSyncEnabled, cameraTarget, cameraFov, lightColor, lightIntensity, lightDistance, lightAngle, lightPenumbra, lightCastShadow, callout, counter, flowArrow, pieChart }\`
- \`kx.addCustomMesh(threeBufferGeometry, opts?)\` — Buat objek custom dari \`THREE.BufferGeometry\` (mendukung \`groundToFloor: true\` / \`placeOnFloor: true\`).
- \`kx.addSketch('extrude3d' | 'lathe3d' | 'tube3d' | 'shape2d', [{x, y}, ...], opts?)\` — Bangun objek 3D dari profil sketsa 2D.
- \`kx.addPolyPen([[x, y, z], ...], 'tube' | 'wall' | 'polygon' | 'lathe', param?, opts?)\` — Bangun geometri langsung dari titik 3D.
- \`kx.addGeometryNodes('twisted_pillar' | 'radial_crystal_crown' | 'organic_asteroid' | 'wave_ribbon_shell' | graphConfig, opts?)\` — Generator prosedural Geometry Nodes.
- \`kx.group(name, [handle1, handle2, ...], { pivot? })\` / \`kx.ungroup(groupTarget)\` / \`kx.duplicate(target, offset?, newName?)\` / \`kx.join(primaryTarget, otherTargets)\`
- \`kx.addJoint(name, parent, [jx, jy, jz], { axis?: 'x'|'y'|'z', minDeg?, maxDeg?, parentSocket?, limits? })\` — Buat sendi engsel artikulasi dengan batas sudut.
- \`kx.solveIK(upperJoint, lowerJoint, endOrLen, targetWorldPos, poleHint?, { keyframeTime?, easing? })\` — Analytical 2-bone IK untuk rantai sendi 2 segmen apa pun.
- \`kx.addSocket(target, socketName, localPos, localRot?)\` — Daftarkan titik socket kustom pada objek.
- \`kx.addConnector(ptOrObjA, ptOrObjB, { radius?, shape?: 'cylinder'|'box', width?, depth?, name?, parent?, color?, roughness?, metalness? })\` — Buat batang/kolom/pipa/kabel/balok lurus tepat menghubungkan 2 titik atau 2 objek (juga mendukung \`{ target, anchor }\`).
- \`kx.buildStack(name, items, { baseY?, position?, gap?, align?, pivot? })\` — Tumpuk beberapa bagian secara vertikal tepat rapat (0 celah) tanpa hitung Y manual.
- \`kx.mirrorSymmetry(target, 'x'|'y'|'z', { center?, name?, parent? })\` — Gandakan & cerminkan objek/pasangan simetris (roda, sayap, kaki, telinga, lampu).
- \`kx.attachHinge(part, parent, 'left'|'right'|'top'|'bottom'|'front'|'back', { axis?, minDeg?, maxDeg?, gap?, offset?, name? })\` — Buat sendi engsel tepat di tepi induk dan pasang \`part\` secara rapat (anti-melayang & anti-pivot tengah).
- \`kx.addCamera({ name?, position, cameraTarget, cameraFov, lookAtTarget? })\` — Tambah kamera dinamis (\`director_camera\`).
- \`kx.addLight('point_light' | 'spot_light' | 'directional_light' | 'area_light', opts)\` — Tambah lampu studio.
- \`kx.addCallout(title, subtitle?, opts?)\` — Label anotasi 3D billboard (\`accentColor, bgColor, textColor, billboard, pointerEnabled\`).
- \`kx.addCounter(label, startValue, endValue, opts?)\` — Widget angka animasi (\`prefix, suffix, decimals, startTime, endTime, billboard\`).
- \`kx.addFlowArrow({ length, thickness, color, bgColor, speed, style, showHead, label, position, rotation })\` — Panah aliran animasi (\`style: 'chevron' | 'dots' | 'dashed'\`).
- \`kx.addPieChart(title, slices?, opts?)\` — Diagram lingkar (pie/donut) animasi yang menonjolkan setiap bagian statistik.
- \`kx.get(idOrName)\` / \`kx.list()\` / \`kx.selected()\` / \`kx.select(itemOrArray)\` / \`kx.remove(target)\` / \`kx.removeAll(name)\`
- \`kx.useStandardUnits(true)\` — **Sangat disarankan di baris ke-2 setelah \`kx.clear()\`**: mengubah semua primitif menjadi standar Three.js/Blender (**1×1×1 meter** dengan **origin di tengah**, sehingga \`scale: [w, h, d]\` = meter eksak dan \`position.y = h / 2\` tepat menapak lantai \`Y = 0\`, sementara \`pivotAnchor: 'top'|'bottom'\` tetap berfungsi untuk sendi).
- \`kx.autoHeal({ silent?, resolveOverlaps?: false })\` — Otomatis rapikan objek melayang/tenggelam, orientasi pegangan terbalik, arah hadap mundur, celah sambungan kecil, dan pivot/sudut engsel **tanpa** mendorong objek yang sengaja berdekatan/bersarang (dianjurkan dipanggil di akhir script!).
- \`kx.resolveOverlaps({ minGap?, maxIterations? })\` / \`kx.checkSpatialIssues()\` — Pisahkan paksa objek root yang saling tembus (\`Box3\`, **HANYA** pakai untuk objek lepas yang tersebar, JANGAN untuk objek yang sengaja masuk/duduk/menempel!) & audit masalah posisi/engsel.
- \`kx.deg(degrees)\` — Konversi derajat ke radian.
- \`kx.assets()\` — Daftar seluruh \`assetKey\` valid.

### Method pada Handle Objek (\`obj.*\` — mendukung chaining)
- \`obj.setPosition(x, y, z)\` (lokal), \`obj.setWorldPosition(x, y, z)\` (dunia), \`obj.setRotation(x, y, z)\`, \`obj.setSize(w, h?, d?)\` (**meter eksak**), \`obj.setScale(x, y?, z?)\`
- \`obj.getWorldPosition()\` -> \`[x, y, z]\`, \`obj.getWorldBounds()\` -> \`{ min, max, center, size }\`
- \`obj.placeOnFloor(floorY?)\`, \`obj.placeOnTopOf(target, gap?, offset?)\`, \`obj.placeOnSurface(target, x?, z?, gap?)\`, \`obj.placeNextTo(target, side?, gap?, align?)\`, \`obj.connectTo(target, myAnchor?, targetAnchor?, gap?, offset?)\`, \`obj.alignWith(target, 'x'|'y'|'z'|'xz'|'xyz', 'center'|'min'|'max')\`, \`obj.aimAtWorld(targetWorldPos, fwdAxis?, opts?)\` — Penempatan & sambungan presisi berdasar bounding box 3D aktual.
- \`obj.setColor('#hex')\`, \`obj.setMaterial({ roughness, metalness, emissive, emissiveIntensity, opacity, clearcoat, transmission, wireframe, flatShading, doubleSided, texturePreset })\`, \`obj.applyMaterialPreset('chrome' | 'gold' | 'glass' | 'carbon' | 'wood' | 'neon')\`
- \`obj.meshOp(op, opts?)\` — 21 operasi Edit Mesh & Modifier (\`extrude_face\`, \`inset_face\`, \`poke_face\`, \`subdivide_face\`, \`delete_face\`, \`flip_normals\`, \`delete_vertex\`, \`dissolve_vertex\`, \`merge_vertex\`, \`delete_edge\`, \`collapse_edge\`, \`subdivide\`, \`smooth\`, \`noise\`, \`twist\`, \`taper\`, \`bend\`, \`solidify\`, \`mirror_x\`, \`bevel\`, \`center_pivot\`).
- \`obj.sculpt('inflate' | 'carve' | 'flatten' | 'smooth', [x, y, z], { radius, strength, mirrorX, worldSpace })\` — Sculpting terprogram.
- \`obj.projectUv('box' | 'planar_xy' | 'planar_xz' | 'planar_yz' | 'cylindrical' | 'spherical')\` / \`obj.packUv(padding?)\` / \`obj.fitUv(padding?, preserveAspect?)\`
- \`obj.paintFill('#hex')\` / \`obj.paintStroke(u0, v0, u1?, v1?, { color, radius, opacity, hardness, mode })\` / \`obj.paintReset()\`
- \`obj.applyGeometryNodes(cfgOrPreset)\`
- \`obj.setVisible(bool)\`, \`obj.setLocked(bool)\`
- \`obj.setParent(parentHandleOrName | null, preserveWorld?, socket?)\`, \`obj.addSocket(name, localPos, localRot?)\`, \`obj.attachToSocket(target, socket, offset?, rot?)\`, \`obj.attachToHand(human, 'right'|'left', 'tool_down'|'upright'|'forward'|'hold_center'|offset?, rot?)\`, \`obj.setLookAt(targetHandleOrName | null)\`, \`obj.autoAlignFacingToPath('+z'|'+x'|'-z'|'-x')\`, \`obj.shiftPivot('top'|'bottom'|'center'|'left'|'right'|'front'|'back'|[wx,wy,wz])\`, \`obj.setJointLimits({ min, max })\`
- \`obj.setAction('none' | 'idle' | 'walk' | 'run' | 'wave' | 'talk' | 'point' | 'celebrate' | 'think' | 'work', speed?)\` — Khusus aset karakter \`realistic_human\` (otomatis menyinkronkan ulang genggaman tangan & IK 2 tangan pada \`'work'\`).
- \`obj.setCamera(targetVec3, fov?)\` — Atur titik fokus & FOV kamera.
- \`obj.keyframe(timeSec, { position?, deltaPosition?, rotation?, deltaRotation?, scale?, opacity?, emissiveIntensity?, color?, visible?, cameraTarget?, cameraFov?, easing?, cubicBezier?: [x1, y1, x2, y2] })\`, \`obj.moveBy(timeSec, [dx, dy, dz], opts?)\`, \`obj.animateSwing('x'|'y'|'z', minDeg, maxDeg, { cycles?, startTime?, endTime?, easing? })\`, \`obj.animateRoll('x'|'y'|'z', distanceMeters, radiusMeters?, { startTime?, endTime?, reverse? })\` — \`easing\`: \`'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'bounce' | 'elastic' | 'custom'\`.
- \`obj.applyMotionPreset('turntable' | 'hover_float' | 'bounce_pop' | 'pendulum' | 'orbit_path', dur?)\`, \`obj.setSmoothPath(bool)\`, \`obj.duplicate(offset?, newName?)\`, \`obj.joinWith(others)\`, \`obj.clearKeyframes()\`, \`obj.remove()\`

### Audio, SFX, BGM & Subtitle
- \`kx.setSubtitles([{ startTime, endTime, text }, ...])\` / \`kx.addSubtitle(startTime, endTime, text)\` / \`kx.clearSubtitles()\` / \`kx.setSubtitleConfig({ enabled, style, fontSize, yPercent, accentColor, textColor })\`
- \`kx.addSfx('whoosh' | 'pop' | 'ding' | 'tick' | 'impact' | 'swoosh' | bundledSfxId, startTime, volume?)\`
- \`kx.addBundledSfx(bundledSfxId, startTime?, volume?)\` / \`kx.bundledSfxList()\`
- \`kx.addBgm('uplifting_ambient' | 'tech_pulse', { startTime?, duration?, volume?, autoDuck?, duckLevel? })\``);

  sections.push(`## 4. Katalog Aset Bawaan Valid (\`assetKey\`)\n\n> **PENTING (REFERENSI EKSTERNAL & KREASI KUSTOM):** (1) Jika Anda memiliki akses **Web Search / Browsing**, **cari dulu referensi nyata** (dimensi dalam meter, bagian khas/siluet, rasio proporsi, warna & material autentik, serta mekanisme gerak) untuk setiap objek spesifik yang diminta sebelum menghitung koordinat. (2) Secara default **WAJIB kreasikan objek 3D sendiri** dari primitif (\`box/sphere/cylinder/cone/torus/capsule\`) + \`THREE.*Geometry\` (\`LatheGeometry/ExtrudeGeometry/TubeGeometry\`) + \`kx.group()\` & sendi \`kx.addJoint\`/\`kx.attachHinge\`. **JANGAN memakai aset 3D jadi (kategori Realistik & Lingkungan)** seperti \`realistic_human\`, \`sports_coupe\`, \`modern_villa\`, \`realistic_tree_hd\`, dll. **KECUALI** pengguna secara eksplisit meminta memakai objek bawaan studio.\n\n${buildAssetCatalogSection()}`);

  if (opts.includeExamples) {
    sections.push(SCRIPT_EXAMPLE_SECTION);
  }

  if (opts.includeCurrentScene) {
    sections.push(
      buildCurrentSceneSummaryForScript(
        opts.nodes,
        opts.duration,
        opts.environmentPreset,
        opts.storyboardScenes?.length ?? 0
      )
    );
  }

  const focusPreset = opts.focusPreset ?? 'auto';
  const trimmedIdea = opts.userIdea?.trim();
  sections.push(buildAntiNgacoRulesSection('script', focusPreset, trimmedIdea));

  if (trimmedIdea) {
    sections.push(`---\n## Permintaan Animasi Saya\n${trimmedIdea}\n\nLangsung hasilkan 1 blok kode JavaScript siap jalan (diawali komentar \`// BLUEPRINT SPASIAL:\`) sesuai panduan & checklist di atas.`);
  } else {
    sections.push(`---\nSekarang tunggu instruksi atau ide animasi dari saya (meskipun hanya 2–5 kata). Langsung hasilkan script JavaScript yang rapi, proporsional, terartikulasi, lengkap dengan komentar \`// BLUEPRINT SPASIAL:\`, kamera sinematik, dan keyframe sesuai panduan di atas.`);
  }

  return sections.join('\n\n');
}

function buildCompactScriptPrompt(opts: ExternalPromptBuildOptions): string {
  const sections: string[] = [];
  sections.push(`# Kinetix 3D Studio — Prompt Ringkas (Core API Aman untuk Semua LLM)

Balas dengan **1 blok kode JavaScript** (\`\`\`javascript ... \`\`\`) yang langsung bisa dijalankan di Scripting Editor.
Tanpa \`import\`, \`export\`, \`require\`, \`window\`, \`document\`, atau \`fetch\`. Global tersedia: \`kx\`, \`THREE\`, \`Math\`, \`print\`.

## 6 Aturan Emas (Wajib)
0. **Cari Referensi Eksternal Dulu (Jika Web Search/Browsing Tersedia)**: Sebelum menentukan ukuran & bentuk objek tertentu (bangunan, kendaraan, furnitur, hewan, alat, karakter, landmark, produk), **lakukan pencarian web terlebih dahulu** untuk memastikan dimensi nyata (meter), siluet/bagian khas, rasio sambungan, material & warna autentik, serta cara geraknya. Jangan mengira-ngira bentuk objek yang spesifik.
1. **Koordinat Y-Up**: \`Y+\` atas (lantai \`Y = 0\`), \`X+\` kanan, \`Z+\` depan (menuju kamera). Rotasi pakai \`kx.deg(derajat)\`.
2. **Jangan tebak angka posisi jika ada helper**: pakai \`placeOnFloor(0)\`, \`placeOnTopOf(target)\`, \`placeNextTo(target, side, gap)\`, \`kx.buildStack(...)\`, \`kx.mirrorSymmetry(...)\`, \`kx.addConnector(a, b)\`, atau \`kx.attachHinge(part, parent, side)\`.
3. **WAJIB Berkreasi Sendiri (JANGAN Pakai Aset 3D Jadi Kecuali Diminta!)**:
   - **DILARANG** memanggil aset jadi seperti \`realistic_human\`, \`sports_coupe\`, \`modern_villa\`, \`realistic_tree_hd\`, \`street_lamp\`, dll. **kecuali** pengguna secara eksplisit meminta memakai aset bawaan studio!
   - Rakit sendiri **objek jenis apa pun** (mesin, kendaraan, bangunan, furnitur, produk, alam, hewan, karakter, alat) dari primitif (\`box\`, \`sphere\`, \`cylinder\`, \`cone\`, \`torus\`, \`capsule\`, \`icosahedron\`) + \`THREE.LatheGeometry / ExtrudeGeometry / TubeGeometry\` + sendi \`kx.addJoint\` / \`kx.attachHinge\` agar bentuk dan posenya bebas sesuai skenario.
   - Setiap objek multi-bagian **WAJIB** dirapatkan dengan \`connectTo\` / \`buildStack\` / \`attachHinge\` lalu dibungkus dalam 1 \`kx.group()\` agar tidak ada sub-bagian tercecer.
4. **Animasi wajar**:
   - Gunakan \`obj.animateSwing('x'|'y'|'z', minDeg, maxDeg, { cycles })\` untuk bagian berengsel/mengayun.
   - Gunakan \`obj.animateRoll('x'|'y'|'z', jarakMeter)\` untuk roda/bola/silinder menggelinding.
   - Jika objek berjalan/melaju sepanjang jalur X/Z, panggil \`obj.autoAlignFacingToPath()\`.
5. **Selalu tutup script dengan**:
   \`\`\`js
   kx.autoHeal();
   kx.setShowGrid(false);
   kx.setCameraMode('director');
   kx.setTime(0);
   kx.play();
   \`\`\`

- **Strict Grounding & Prinsip Sederhana-Tapi-Rapi**: **DILARANG** mengarang \`assetKey\`, method, atau properti di luar daftar ini. **Satu objek sederhana yang tersambung rapat jauh lebih baik daripada puluhan bagian mikro yang melayang** — fokus pada komponen & sendi fungsional utama saja.

## Core API \`kx.*\` (Fungsi Paling Aman)
- \`kx.clear()\`, \`kx.useStandardUnits()\`, \`kx.setDuration(detik)\`, \`kx.setEnvironment('studio_dark'|'studio_light'|'daylight_world'|'sunset_world'|'night_world')\`
- **WAJIB panggil \`kx.useStandardUnits()\` tepat setelah \`kx.clear()\`!** Dengan mode ini, semua primitif (\`box\`, \`sphere\`, \`cylinder\`, \`cone\`, \`capsule\`, \`torus\`) otomatis berukuran dasar **1×1×1 meter** dengan **origin di tengah** (sama persis seperti Three.js/Blender): \`scale\`/\`size\` = **meter eksak** (\`[lebar, tinggi, dalam]\`), \`position.y = tinggi / 2\` tepat menapak \`Y = 0\`, dan \`pivotAnchor: 'top'|'bottom'\` tetap bisa dipakai untuk sendi.
- \`kx.add(assetKey, { name, position, rotation, scale: [lebar, tinggi, dalam], size?, color, roughness, metalness, parent, pivotAnchor, placeOnFloor })\`
- \`kx.addCustomMesh(new THREE.*Geometry(...), { name, color, roughness, metalness, parent, pivotAnchor, groundToFloor })\`
- \`kx.group(name, [a, b], { pivot?: 'bottom'|'center' })\`
- \`kx.addJoint(name, parent, [jx, jy, jz], { axis?: 'x'|'y'|'z', minDeg?, maxDeg? })\` — Sendi engsel artikulasi untuk rantai segmen bergerak apa pun.
- \`kx.buildStack(name, [itemBawah, itemTengah, itemAtas], { baseY: 0, position: [x, 0, z], gap: 0 })\`
- \`kx.mirrorSymmetry(target, 'x', { name })\`
- \`kx.attachHinge(part, parent, 'left'|'right'|'top'|'bottom'|'front'|'back', { axis: 'y', minDeg: 0, maxDeg: 90 })\`
- \`kx.addConnector(objOrPtA, objOrPtB, { radius: 0.04, shape: 'cylinder'|'box', color, parent })\`
- \`kx.addCamera({ name, position: [x, y, z], cameraTarget: [tx, ty, tz], cameraFov: 42 })\`
- \`kx.addLight('directional_light'|'point_light'|'spot_light', { position, lightColor, lightIntensity })\`
- \`kx.addSubtitle(start, end, teks)\` / \`kx.addSfx('whoosh'|'pop'|'ding'|'impact', startTime, 0.7)\`
- \`kx.autoHeal()\` — Otomatis rapikan objek melayang/tenggelam, orientasi terbalik, arah hadap mundur, dan pivot/sudut engsel (aman untuk objek berdekatan/bersarang).

## Method Objek (\`obj.*\`)
\`setPosition(x,y,z)\`, \`setRotation(rx,ry,rz)\`, \`setSize(w,h?,d?)\`, \`setScale(sx,sy?,sz?)\`, \`placeOnFloor(0)\`, \`placeOnTopOf(t, gap?)\`, \`placeNextTo(t, 'left'|'right'|'front'|'back', gap?)\`, \`connectTo(t, myAnchor, tAnchor)\`, \`attachToSocket(t, sock)\`, \`autoAlignFacingToPath()\`, \`keyframe(t, { position?, rotation?, scale?, easing? })\`, \`moveBy(t, [dx,dy,dz])\`, \`animateSwing(axis, minDeg, maxDeg, opts?)\`, \`animateRoll(axis, dist, radius?, opts?)\`, \`setLookAt(target)\`

## Primitif & Komponen Dasar (\`assetKey\` — Utamakan Ini untuk Kreasi Kustom!)
- Primitif 3D: \`box\`, \`sphere\`, \`cylinder\`, \`cone\`, \`torus\`, \`capsule\`, \`icosahedron\`, \`group\`
- 2D & Widget Explainer: \`plane_2d\`, \`circle_2d\`, \`ring_2d\`, \`rounded_rect_2d\`, \`callout_3d\`, \`counter_3d\`, \`flow_arrow_3d\`, \`pie_chart_3d\`, \`banner_2d\`
- Lampu & Kamera: \`directional_light\`, \`point_light\`, \`spot_light\`, \`area_light\`, \`director_camera\`
- *(Catatan: JANGAN gunakan aset 3D jadi seperti \`realistic_human\`, \`sports_coupe\`, \`modern_villa\`, \`realistic_tree_hd\`, dll. kecuali pengguna secara eksplisit memerintahkannya!)*`);

  if (opts.includeExamples) {
    sections.push(`## Golden Example Universal (100% Kustom & Tersambung Presisi)
\`\`\`javascript
// BLUEPRINT: Unit artikulasi kustom di [0,0,0], alas pendukung, objek target di Z=+1.1m, kamera 3/4.
kx.clear();
kx.useStandardUnits(); // Semua primitif = 1×1×1m, origin tengah (standar Three.js)
kx.setDuration(6);
kx.setEnvironment('studio_light');

// 1. Lantai solid (top tepat di Y = 0 karena tebal 0.1m & origin di tengah: -0.05 + 0.05 = 0)
kx.add('box', { name: 'Lantai', scale: [14, 0.1, 14], position: [0, -0.05, 0], color: '#cbd5e1', roughness: 0.9 });

// 2. Tumpukan presisi tanpa hitung Y manual (kx.buildStack)
const dasar = kx.add('cylinder', { name: 'Dasar', size: [0.85, 0.18, 0.85], color: '#334155', roughness: 0.5 });
const kolom = kx.add('cylinder', { name: 'Kolom', size: [0.28, 0.72, 0.28], color: '#64748b', metalness: 0.4 });
const bodi = kx.add('box', { name: 'Bodi_Utama', size: [0.65, 0.36, 0.55], color: '#2563eb', roughness: 0.4 });
const unit = kx.buildStack('Unit_Utama', [dasar, kolom, bodi], { position: [0, 0, 0] });

// 3. Rantai 2 sendi artikulasi umum (kx.addJoint + pivotAnchor — pola sama untuk crane, lengan, kaki, ekor, lampu)
const sendi1 = kx.addJoint('Sendi_Pangkal', unit, [0, 1.26, 0.18], { axis: 'x', minDeg: -65, maxDeg: 20 });
sendi1.setRotation(kx.deg(-28), 0, 0);
kx.add('capsule', { name: 'Segmen_1', parent: sendi1, pivotAnchor: 'bottom', size: [0.12, 0.65, 0.12], position: [0, 0, 0], color: '#e2e8f0' });
const sendi2 = kx.addJoint('Sendi_Tengah', sendi1, [0, 0.62, 0], { axis: 'x', minDeg: -90, maxDeg: 45 });
sendi2.setRotation(kx.deg(62), 0, 0);
kx.add('capsule', { name: 'Segmen_2', parent: sendi2, pivotAnchor: 'bottom', size: [0.09, 0.55, 0.09], position: [0, 0, 0], color: '#38bdf8' });
sendi1.animateSwing('x', -36, -18, { cycles: 2 });
sendi2.animateSwing('x', 50, 78, { cycles: 2 });

// 4. Engsel tepi + pasangan simetris kanan-kiri (kx.attachHinge & kx.mirrorSymmetry)
const sayapR = kx.add('box', { name: 'Panel_Kanan', size: [0.48, 0.22, 0.06], color: '#f59e0b' });
const engselR = kx.attachHinge(sayapR, bodi, 'right', { axis: 'y', minDeg: -45, maxDeg: 45 });
engselR.animateSwing('y', -25, 25, { cycles: 2 });

const pilarR = kx.add('cylinder', { name: 'Pilar_Kanan', size: [0.14, 1.1, 0.14], position: [2.2, 0, -0.8], color: '#475569' }).placeOnFloor(0);
kx.mirrorSymmetry(pilarR, 'x', { name: 'Pilar_Kiri' });

// 5. Penempatan relatif di atas permukaan lain (placeOnTopOf)
const meja = kx.add('box', { name: 'Meja_Target', size: [0.9, 0.55, 0.6], position: [0, 0, 1.15], color: '#92400e', roughness: 0.65 }).placeOnFloor(0);
kx.add('box', { name: 'Objek_Target', size: [0.26, 0.18, 0.26], color: '#10b981' }).placeOnTopOf(meja);

// 6. Kamera 3/4 fokus tepat ke pusat aksi (bebas halangan, jarak ~2.4x subjek)
const cam = kx.addCamera({ name: 'Cam_Utama', position: [3.4, 2.2, 3.8], cameraTarget: [0, 0.95, 0.35], cameraFov: 42 });
cam.keyframe(0, { position: [3.4, 2.2, 3.8], cameraTarget: [0, 0.95, 0.35] });
cam.keyframe(6, { position: [-2.6, 2.0, 4.1], cameraTarget: [0, 0.95, 0.35], easing: 'easeInOut' });

kx.autoHeal();
kx.setShowGrid(false);
kx.setCameraMode('director');
kx.setTime(0);
kx.play();
\`\`\`
*(Terapkan pola \`buildStack\`, \`addJoint\` + \`pivotAnchor\`, \`attachHinge\`, \`mirrorSymmetry\`, \`placeOnTopOf\`, dan kamera di atas secara bebas ke tema/objek apa pun yang saya minta!)*`);
  }

  if (opts.includeCurrentScene) {
    sections.push(
      buildCurrentSceneSummaryForScript(
        opts.nodes,
        opts.duration,
        opts.environmentPreset,
        opts.storyboardScenes?.length ?? 0
      )
    );
  }

  const trimmedIdea = opts.userIdea?.trim();
  if (trimmedIdea) {
    sections.push(`---\n## Permintaan Saya\n${trimmedIdea}\n\nLangsung balas 1 blok kode JavaScript lengkap, jaga proporsi realistis, pakai helper posisi & tutup dengan \`kx.autoHeal();\`.`);
  } else {
    sections.push(`---\nTunggu ide animasi dari saya, lalu langsung balas 1 blok kode JavaScript lengkap dan tutup dengan \`kx.autoHeal();\`.`);
  }

  return sections.join('\n\n');
}

function buildCompactFullProjectPrompt(opts: ExternalPromptBuildOptions): string {
  const sections: string[] = [];
  sections.push(`# Kinetix 3D Studio — Prompt Ringkas Full Project JSON

Balas dengan **1 blok JSON valid** (\`\`\`json ... \`\`\`) berformat \`kinetix3d-project\` agar bisa langsung diimpor ke Kinetix 3D Studio.
- Koordinat **Y-Up**: \`Y = 0\` lantai, \`Z+\` depan. Rotasi dalam **radian** (\`90° = 1.5708\`, \`180° = 3.1416\`).
- Semua primitif & aset bawaan menapak \`minY = 0\`. Pastikan objek tidak melayang atau saling menembus.
- Wajib sertakan 1 \`director_camera\` dengan \`cameraTarget\` & \`cameraFov\` (38–48).
- **Strict Grounding**: **DILARANG** mengarang properti JSON atau \`assetKey\` di luar skema ini. **Satu objek sederhana yang tersambung rapi jauh lebih baik daripada puluhan detail mikro yang melayang** — fokus pada komponen & sendi fungsional utama saja.
- **WAJIB kreasi kustom**: bangun objek sendiri dari primitif (\`box\`, \`sphere\`, \`cylinder\`, \`cone\`, \`torus\`, \`capsule\`, \`icosahedron\`, \`group\`) dan \`proceduralGeometry\` (\`lathe\`/\`extrude\`/\`tube\`). **JANGAN pakai aset 3D jadi** (\`realistic_human\`, \`sports_coupe\`, \`modern_villa\`, dll.) kecuali diminta eksplisit oleh pengguna!
- Komponen dasar valid: \`group\`, \`box\`, \`sphere\`, \`cylinder\`, \`cone\`, \`torus\`, \`capsule\`, \`icosahedron\`, \`plane_2d\`, \`callout_3d\`, \`banner_2d\`, \`point_light\`, \`directional_light\`, \`spot_light\`, \`director_camera\`.

## Skema Inti
\`\`\`json
{
  "format": "kinetix3d-project",
  "version": 1,
  "title": "Judul Project",
  "duration": 8,
  "environmentPreset": "daylight_world",
  "screenPreview": "desktop_16_9",
  "nodes": [
    {
      "meta": {
        "id": "node_1",
        "name": "Nama_Objek",
        "kind": "primitive | realistic | group | light | camera",
        "assetKey": "box",
        "position": [0, 0, 0],
        "rotation": [0, 0, 0],
        "scale": [1, 1, 1],
        "visible": true,
        "locked": false,
        "material": { "color": "#38bdf8", "roughness": 0.45, "metalness": 0.1 },
        "keyframes": [{ "time": 0, "position": [0, 0, 0], "rotation": [0, 0, 0], "easing": "easeInOut" }]
      }
    }
  ]
}
\`\`\``);

  if (opts.includeCurrentScene && opts.nodes.length > 0) {
    sections.push(`## Ringkasan Scene Aktif (${opts.nodes.length} objek, durasi ${opts.duration}s)\n\`\`\`json\n${buildCompactProjectJsonForPrompt(opts)}\n\`\`\``);
  }

  const trimmedIdea = opts.userIdea?.trim();
  if (trimmedIdea) {
    sections.push(`---\n## Permintaan Saya\n${trimmedIdea}\n\nLangsung hasilkan 1 blok JSON valid siap impor.`);
  } else {
    sections.push(`---\nTunggu ide dari saya, lalu langsung hasilkan 1 blok JSON valid siap impor.`);
  }

  return sections.join('\n\n');
}

function buildTwoStepPlanningBanner(mode: ExternalAiPromptMode): string {
  const outLabel = mode === 'full_project' ? 'JSON (.kinetix3d.json)' : 'kode JavaScript (kx.*)';
  return `> **MODE 2-LANGKAH AKTIF (WAJIB PATUHI!):**
> Saat menerima ide/permintaan pertama dari saya, **JANGAN langsung menulis ${outLabel}**.
> Anda **WAJIB berhenti di TAHAP 1** untuk menyusun **Blueprint Perencanaan Spasial, Animasi & Kamera** (7 poin di bagian bawah) terlebih dahulu dan menunggu persetujuan saya ("lanjut" / revisi). Baru setelah saya menyetujui, jalankan **TAHAP 2** untuk menghasilkan 1 blok ${outLabel} lengkap yang mengikuti blueprint tersebut secara setia.

---`;
}

function buildTwoStepPlanningSection(mode: ExternalAiPromptMode, userIdea?: string): string {
  const outLabel = mode === 'full_project' ? '1 blok JSON valid siap impor' : '1 blok kode JavaScript lengkap siap jalan';
  const trimmed = userIdea?.trim();
  return `---
## PROTOKOL WAJIB: MODE 2-LANGKAH (RENCANA DULU → BARU KODE)

### TAHAP 1 — Rencana Spasial, Animasi & Kamera (KERJAKAN INI DULU, JANGAN TULIS KODE!)
Jika prompt saya masih singkat/kabur/umum, lengkapi detailnya secara masuk akal lalu sajikan **Blueprint Terstruktur** berikut:

1. **Kesatuan Objek, Kreasi Kustom & Hierarki (Anti-Aset Jadi & Anti-Bagian Nyasar)**
   - **WAJIB rakit objek kustom sendiri** dari primitif + geometri prosedural (\`Lathe/Extrude/Tube\`) + sendi engsel (\`kx.addJoint/attachHinge\`). **JANGAN gunakan aset 3D jadi bawaan** (\`realistic_human\`, \`sports_coupe\`, \`modern_villa\`, \`realistic_tree_hd\`, dll.) kecuali pengguna secara eksplisit meminta memakai aset bawaan!
   - Untuk objek berartikulasi apa pun (kendaraan, mesin, pintu, sayap, hewan, robot, maupun karakter), rancang **sendi fungsional & sudut engselnya** sesuai pose/aktivitas yang diminta.
   - Kelompokkan setiap entitas menjadi **1 kesatuan grup induk** (\`scale [1,1,1]\`) beserta daftar seluruh sub-bagiannya. Pastikan **tidak ada sub-bagian** yang terpisah di luar grup induknya atau salah menempel ke objek lain.
2. **Perhitungan Dimensi Nyata (\`Lebar X × Tinggi Y × Panjang Z\` dalam meter)**
   - Gunakan patokan skala dunia nyata yang konsisten (mis. manusia \`1.75m\`, kursi duduk \`0.45m\`, meja \`0.75m\`, pintu \`2.0m\`, mobil ~\`1.8 × 1.4 × 4.2m\`).
3. **Peta Zona, Ruang & Ordinat Jangkar Utama**
   - Tentukan luas area total & lantai \`Y = 0\`.
   - Tentukan koordinat pusat \`[x, 0, z]\` hanya untuk jangkar tiap objek utama/zona.
   - **Buktikan jarak aman antar objek bersebelahan**: \`jarakPusat >= lebarA/2 + lebarB/2 + 0.35m\` agar tidak ada objek bertabrakan atau saling menembus.
4. **Hubungan Antar Objek & Sambungan (Serahkan Hitungan Rapat ke Helper Engine)**
   - Jelaskan relasi setiap bagian: menapak lantai (\`placeOnFloor\`), di atas objek (\`placeOnTopOf\`), tumpukan vertikal (\`kx.buildStack\`), pasangan simetris (\`kx.mirrorSymmetry\`), engsel di tepi (\`kx.attachHinge\`), penyambung 2 titik (\`kx.addConnector\`), tempel ke socket (\`attachToSocket\`), atau pegangan tangan (\`attachToHand\` + preset \`'tool_down'|'upright'|'forward'|'hold_center'\` & arah sisi fungsional alat).
5. **Arah Hadap (\`+Z\` Lokal) & Logika Interaksi**
   - Tulis arah hadap tiap objek (\`rotY\` dalam derajat) dan ke arah mana ia menghadap.
   - Pastikan karakter, kendaraan, dan alat **menghadap sasaran interaksinya** (tidak membelakangi atau menyamping aneh).
6. **Perhitungan Pergerakan Animasi yang Logis**
   - Untuk setiap objek bergerak, sebutkan: rentang waktu (\`t0 → t1\`), lintasan/sudut, **perhitungan kecepatan wajar** (\`jarak ÷ durasi\`, mis. manusia berjalan ~\`1.0–1.5 m/s\`), arah hadap mengikuti jalur (\`autoAlignFacingToPath\`), putaran roda/bola sesuai jarak tempuh (\`animateRoll\`), dan rentang sudut ayunan/engsel yang alami (\`animateSwing\`, tidak menembus badan sendiri).
   - Pastikan **koridor gerak bebas halangan** (tidak menabrak pohon, tiang, tembok, atau objek statis lain).
7. **Perhitungan Pergerakan Kamera yang Logis (DILARANG Asal Arahkan Kamera)**
   - Tentukan **subjek fokus utama** dan koordinat \`cameraTarget\` tepat di pusat aksi/dada/mata subjek (bukan asal \`[0,0,0]\` atau mengarah ke objek latar belakang yang tidak relevan).
   - **Hitung jarak kamera** dari ukuran subjek/area aksi: \`jarak ≈ max(lebarAksi, tinggiSubjek) × 2.2 s.d. 3.0\` pada \`FOV 38–48°\` agar subjek utama tampil utuh tanpa terpotong.
   - Cek **garis pandang (line-of-sight)**: pastikan tidak ada objek besar yang menghalangi kamera ke subjek.
   - Rencanakan gerak kamera yang **halus & beralasan** (mis. establishing 3/4 → tracking/orbit lembut/push-in mengikuti aksi; tanpa memutar 180° mendadak, tanpa menembus lantai/dinding).

Akhiri TAHAP 1 dengan menanyakan:
> *"Apakah blueprint tata letak, kesatuan objek, animasi, dan kamera di atas sudah sesuai? Ketik **lanjut** agar saya langsung buatkan kodenya, atau sebutkan bagian yang ingin diubah."*

### TAHAP 2 — Eksekusi Kode (HANYA SETELAH SAYA MENYETUJUI)
Setelah saya menjawab setuju / "lanjut" (atau selesai revisi), hasilkan **${outLabel}** yang menerjemahkan **setiap grup, ukuran, jarak aman, sambungan helper, perhitungan animasi, dan kamera dari blueprint yang disetujui**${mode === 'script' ? ', lalu akhiri dengan `kx.autoHeal(); kx.setShowGrid(false); kx.setCameraMode(\'director\'); kx.setTime(0); kx.play();`' : ''}.
${trimmed ? `\n**Permintaan awal saya untuk TAHAP 1:**\n${trimmed}\n\nIngat: **BERHENTI DI TAHAP 1 dulu**, jangan tulis kode sebelum saya ketik "lanjut"!` : '\nTunggu ide dari saya, lalu kerjakan **TAHAP 1 dulu** tanpa menulis kode!'}`;
}

export function buildExternalAiContextPrompt(opts: ExternalPromptBuildOptions): string {
  const effectiveOpts: ExternalPromptBuildOptions = opts.planFirst
    ? { ...opts, userIdea: undefined }
    : opts;
  const base = effectiveOpts.compactMode
    ? effectiveOpts.mode === 'full_project'
      ? buildCompactFullProjectPrompt(effectiveOpts)
      : buildCompactScriptPrompt(effectiveOpts)
    : effectiveOpts.mode === 'full_project'
      ? buildFullProjectPrompt(effectiveOpts)
      : buildScriptPrompt(effectiveOpts);

  if (!opts.planFirst) return base;
  return [
    buildTwoStepPlanningBanner(opts.mode),
    base,
    buildTwoStepPlanningSection(opts.mode, opts.userIdea),
  ].join('\n\n');
}

export function buildSpatialRepairPrompt(
  issues: Array<{ severity: string; code: string; nodeName?: string; message: string }>,
  previousCode?: string
): string {
  const list = issues
    .slice(0, 12)
    .map(
      (it, idx) =>
        `${idx + 1}. [${it.code}]${it.nodeName ? ` (${it.nodeName})` : ''}: ${it.message}`
    )
    .join('\n');

  const lines = [
    `Script Kinetix 3D sebelumnya sudah dijalankan, tetapi engine mendeteksi ${issues.length} masalah spasial/animasi berikut:`,
    '',
    list,
    '',
    'Tolong perbaiki script tersebut dan balas dengan **1 blok kode JavaScript lengkap** yang siap dijalankan ulang:',
    '- Pastikan semua objek dasar menapak lantai Y=0 (`placeOnFloor(0)`).',
    '- Gunakan helper relasional (`kx.buildStack`, `placeOnTopOf`, `placeNextTo`, `connectTo`, `kx.addConnector`, `kx.attachHinge`, `kx.mirrorSymmetry`) agar tidak ada bagian melayang, lepas, atau saling tembus.',
    '- Untuk alat di tangan karakter, gunakan `attachToHand(human, "right"|"left", "tool_down"|"upright"|"forward"|"hold_center")` agar tidak terbalik.',
    '- Untuk engsel/ayunan gunakan `kx.attachHinge` + `animateSwing`, dan untuk objek berjalan sepanjang jalur panggil `autoAlignFacingToPath()`.',
    '- Tutup script dengan `kx.autoHeal(); kx.setTime(0); kx.play();`.',
  ];

  if (previousCode && previousCode.trim().length > 0 && previousCode.trim().length <= 12000) {
    lines.push('', 'Berikut kode sebelumnya:', '```javascript', previousCode.trim(), '```');
  }

  return lines.join('\n');
}
