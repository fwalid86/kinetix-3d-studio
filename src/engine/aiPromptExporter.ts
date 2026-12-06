import {
  EnvironmentPreset,
  SceneNodeMeta,
  ScreenPreviewId,
} from '../types/studio';
import { StoryboardSceneRecord } from './projectStorage';
import { BUILTIN_ASSET_CATALOG } from './realisticModels';

export type ExternalAiPromptMode = 'full_project' | 'script';

export interface ExternalPromptBuildOptions {
  mode: ExternalAiPromptMode;
  projectTitle?: string;
  nodes: SceneNodeMeta[];
  storyboardScenes?: StoryboardSceneRecord[];
  duration: number;
  environmentPreset: EnvironmentPreset;
  screenPreview?: ScreenPreviewId;
  includeCurrentScene: boolean;
  includeExamples: boolean;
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
  return `## 2. Konvensi Koordinat & Dimensi Primitif
- Sistem koordinat Three.js Right-Handed: \`Y+\` ke atas (lantai berada di \`Y = 0\`), \`X+\` ke kanan, \`Z+\` ke depan (menuju penonton).
- Semua sudut \`rotation\` memakai satuan **radian** (misal \`90° = 1.5708\`, \`180° = 3.1416\`, \`45° = 0.7854\`). Di Scripting Editor tersedia helper \`kx.deg(derajat)\`.
- Dimensi asli aset primitif bawaan sebelum di-\`scale\`:
  - \`box\`: ukuran \`1.2 x 1.2 x 1.2\`, dasar tepat di \`y = 0\` (\`y: 0 .. 1.2\`, X & Z terpusat di \`[-0.6 .. +0.6]\`).
  - \`sphere\`: diameter \`1.5\` (radius \`0.75\`), dasar di \`y = 0\` (\`y: 0 .. 1.5\`, pusat bola di \`y = 0.75\`). Untuk memutar bola dari titik tengahnya, set \`pivotOffset: [0, 0.75, 0]\`.
  - \`cylinder\`: radius \`0.6\`, tinggi \`1.4\`, dasar di \`y = 0\` (\`y: 0 .. 1.4\`).
  - \`cone\`: radius \`0.6\`, tinggi \`1.4\`, dasar di \`y = 0\` (\`y: 0 .. 1.4\`).
  - \`capsule\`: radius \`0.45\`, tinggi total \`1.6\`, dasar di \`y = 0\` (\`y: 0 .. 1.6\`).
  - \`torus\`: radius utama \`0.65\`, tebal \`0.22\`.
- **Aturan Rigging & Engsel**:
  - Gunakan induk \`kind: "group"\` (\`assetKey: "group"\`, \`scale: [1, 1, 1]\`) untuk menggabungkan bagian karakter/mesin; hindari menempelkan anak yang berotasi ke induk dengan \`scale\` non-seragam agar anak tidak terdistorsi.
  - Untuk engsel satu sisi (lengan di bahu, pintu di kusen), gunakan \`pivotOffset: [0, 1.38, 0]\` pada kapsul agar pangkal atas menjadi titik putar.
  - \`lookAtTargetId\` (atau \`setLookAt(target)\` di script) selalu mengarahkan sumbu lokal \`+Z\` objek menatap \`target\` selama animasi dan export video — letakkan mata/visor/lensa di sisi \`+Z\`.`;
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
    const parts = [
      `assetKey=\`${n.assetKey}\``,
      `pos=${formatVec3(n.position)}`,
      `rot=${formatVec3(n.rotation)}`,
      `scale=${formatVec3(n.scale)}`,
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
  .keyframe(4, { rotation: [-0.8, 0, 1.9], easing: 'easeInOut' })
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
- \`effectsConfig\`: \`{ particlePreset: "none"|"dust"|"rain"|"snow"|"sparks"|"confetti"|"bubbles"|"smoke", particleIntensity: 0.2..2.0, cameraShake: 0..1.0, cameraShakeSpeed: 1..15, contactShadow: boolean, contactShadowOpacity: 0.1..0.85, dofEnabled: boolean, dofStrength: 0..1.0 }\`
- \`subtitles\`: \`Array<{ id, startTime, endTime, text }>\`
- \`subtitleConfig\`: \`{ enabled: boolean, style: "karaoke_bold"|"box_modern"|"classic_outline", fontSize: 24..72, yPercent: 10..90, accentColor: "#hex", textColor: "#hex" }\`
- \`nodes\`: \`Array<{ meta: SceneNodeMeta }>\`
- \`storyboardScenes\` *(opsional, untuk multi-scene)*: \`Array<{ id, title, duration, narrationScript, visualPrompt, cameraViewMode, environmentPreset, lightingConfig?, effectsConfig?, showGrid?, nodes, subtitles, subtitleConfig?, audioClips: [] }>\`
- \`activeStoryboardSceneId\` *(opsional)*: ID scene pertama

### B. Struktur \`meta\` per Objek (\`SceneNodeMeta\`)
- Wajib: \`id\`, \`name\`, \`kind\` (\`"primitive" | "shape2d" | "realistic" | "light" | "camera" | "group"\`), \`assetKey\`, \`visible\`, \`locked\`, \`position: [x,y,z]\`, \`rotation: [rx,ry,rz]\`, \`scale: [sx,sy,sz]\`, \`material\`, \`keyframes\`
- Hierarki & Rigging (opsional):
  - \`parentId\`: ID induk (transform anak menjadi lokal terhadap induk)
  - \`pivotOffset\`: \`[dx, dy, dz]\` menggeser titik tumpu lokal objek (misal \`[0, 1.38, 0]\` untuk engsel atas kapsul, \`[0, 0.75, 0]\` untuk pusat bola, \`[0, 0.6, 0]\` untuk pusat kubus)
  - \`lookAtTargetId\`: ID target yang terus ditatap sisi \`+Z\` objek (atau kamera)
  - \`smoothPath\`: boolean (haluskan lintasan keyframe spline bila >= 3 keyframe)
- Material PBR (\`material\`): \`{ color: "#hex", roughness: 0..1, metalness: 0..1, clearcoat: 0..1, transmission: 0..1, opacity: 0..1, emissive: "#hex", emissiveIntensity: 0..5, wireframe: boolean, flatShading: boolean, doubleSided: boolean, texturePreset: "none"|"brushed_metal"|"carbon_fiber"|"wood_grain"|"marble"|"grid_tech"|"checker" }\`
- Keyframe (\`keyframes\`): \`Array<{ id, time, position?, rotation?, scale?, opacity?, emissiveIntensity?, color?, visible?, cameraTarget?, cameraFov?, easing: "linear"|"easeIn"|"easeOut"|"easeInOut"|"bounce"|"elastic" }>\`
- Properti Khusus berdasarkan \`kind\` / \`assetKey\`:
  - \`kind: "camera"\` (\`director_camera\`): \`cameraTarget: [x,y,z]\`, \`cameraFov: 20..85\`
  - \`kind: "light"\`: \`lightColor: "#hex"\`, \`lightIntensity: number\`, \`lightDistance?: number\`, \`lightAngle?: number\`, \`lightCastShadow?: boolean\`
  - \`assetKey: "realistic_human"\`: \`characterAction: "none"|"idle"|"walk"|"run"|"wave"|"talk"|"point"|"celebrate"|"think"\`, \`characterSpeed: number\`
  - \`assetKey: "callout_3d"\`: \`customCallout: { title, subtitle?, accentColor, bgColor, textColor, billboard, pointerEnabled? }\`
  - \`assetKey: "counter_3d"\`: \`customCounter: { label, startValue, endValue, prefix?, suffix?, decimals?, startTime, endTime, accentColor, bgColor, textColor, billboard }\`
  - \`assetKey: "flow_arrow_3d"\`: \`customFlowArrow: { length, thickness, color, bgColor, speed, style: "chevron"|"dots"|"dashed", showHead, label? }\`
  - \`assetKey: "banner_2d"\`: \`customBanner: { title, subtitle?, bgColor?, bgColorEnd?, accentColor?, textColor?, width?, height? }\``);

  sections.push(`## 4. Katalog Aset Bawaan Valid (\`assetKey\`)\n\n${buildAssetCatalogSection()}`);

  if (opts.includeExamples) {
    sections.push(FULL_PROJECT_EXAMPLE_JSON);
  }

  if (opts.includeCurrentScene) {
    sections.push(buildCompactProjectJsonForPrompt(opts));
  }

  const trimmedIdea = opts.userIdea?.trim();
  if (trimmedIdea) {
    sections.push(`---\n## Permintaan Project Saya\n${trimmedIdea}\n\nHasilkan 1 file JSON \`.kinetix3d.json\` lengkap sesuai skema di atas.`);
  } else {
    sections.push(`---\nSekarang tunggu ide project animasi dari saya. Saat saya memberi topik/cerita animasi, langsung hasilkan 1 JSON \`.kinetix3d.json\` lengkap sesuai skema di atas.`);
  }

  return sections.join('\n\n');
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

### Kontrol Scene, Timeline & Efek
- \`kx.clear()\` — Hapus semua objek di scene.
- \`kx.setDuration(detik)\` — Atur panjang timeline (1–180 detik).
- \`kx.setTime(detik)\` — Pindahkan playhead ke detik tertentu.
- \`kx.play()\` / \`kx.pause()\` — Mulai / jeda animasi.
- \`kx.setEnvironment(preset)\` — Preset: \`'studio_dark' | 'studio_light' | 'daylight_world' | 'sunset_world' | 'night_world'\`.
- \`kx.setCameraMode('orbit' | 'director')\` — Gunakan \`'director'\` agar viewport mengikuti kamera animasi.
- \`kx.setPreview('full' | 'desktop_16_9' | 'laptop_16_10' | 'tablet_portrait' | 'phone_portrait' | 'phone_landscape' | 'social_9_16' | 'square_1_1')\` — Rasio frame video.
- \`kx.setEffects({ particlePreset, particleIntensity, contactShadow, contactShadowOpacity, dofEnabled, dofStrength, cameraShake, cameraShakeSpeed })\` — \`particlePreset\`: \`'none' | 'dust' | 'rain' | 'snow' | 'sparks' | 'confetti' | 'bubbles' | 'smoke'\`.

### Menambah & Mengelola Objek
- \`kx.add(assetKey, opts?)\` — Tambah aset bawaan dan kembalikan \`handle\`.
  - \`opts\`: \`{ name, position: [x,y,z], rotation: [rx,ry,rz], scale: [sx,sy,sz], color: '#hex', roughness, metalness, emissive, emissiveIntensity, clearcoat, opacity, doubleSided, wireframe, visible, locked, parent, lookAtTarget, pivotOffset, smoothPath, characterAction, characterSpeed, lipSyncEnabled, cameraTarget, cameraFov, lightColor, lightIntensity, lightDistance, lightAngle, lightCastShadow, callout, counter, flowArrow }\`
- \`kx.addCustomMesh(threeBufferGeometry, opts?)\` — Buat objek custom dari \`THREE.BufferGeometry\` (misal \`new THREE.LatheGeometry(...)\`, \`new THREE.ExtrudeGeometry(...)\`, \`new THREE.TubeGeometry(...)\`).
- \`kx.group(name, [handle1, handle2, ...])\` — Buat grup hierarki (boleh \`[]\` sebagai root kosong).
- \`kx.addCamera({ name?, position, cameraTarget, cameraFov, lookAtTarget? })\` — Tambah kamera dinamis (\`director_camera\`).
- \`kx.addLight('point_light' | 'spot_light' | 'directional_light' | 'area_light', opts)\` — Tambah lampu studio.
- \`kx.addCallout(title, subtitle?, opts?)\` — Label anotasi 3D billboard (\`accentColor, bgColor, textColor, billboard, pointerEnabled\`).
- \`kx.addCounter(label, startValue, endValue, opts?)\` — Widget angka animasi (\`prefix, suffix, decimals, startTime, endTime, billboard\`).
- \`kx.addFlowArrow({ length, thickness, color, bgColor, speed, style, showHead, label, position, rotation })\` — Panah aliran animasi (\`style: 'chevron' | 'dots' | 'dashed'\`).
- \`kx.get(idOrName)\` / \`kx.list()\` / \`kx.selected()\` / \`kx.select(itemOrArray)\` / \`kx.remove(target)\`
- \`kx.deg(degrees)\` — Konversi derajat ke radian.
- \`kx.assets()\` — Daftar seluruh \`assetKey\` valid.

### Method pada Handle Objek (\`obj.*\` — mendukung chaining)
- \`obj.setPosition(x, y, z)\`, \`obj.setRotation(x, y, z)\`, \`obj.setScale(x, y?, z?)\`
- \`obj.setColor('#hex')\`, \`obj.setMaterial({ roughness, metalness, emissive, emissiveIntensity, opacity, clearcoat, wireframe, doubleSided })\`
- \`obj.setVisible(bool)\`, \`obj.setLocked(bool)\`
- \`obj.setParent(parentHandleOrName | null)\` — Tempel objek ke induk (mempertahankan posisi dunia saat ini).
- \`obj.setLookAt(targetHandleOrName | null)\` — Sisi depan (\`+Z\`) terus menatap target selama animasi/export.
- \`obj.shiftPivot('top' | 'center' | 'bottom' | [worldX, worldY, worldZ])\` — Pindah titik tumpu rotasi tanpa menggeser bentuk visual objek.
- \`obj.setAction('none' | 'idle' | 'walk' | 'run' | 'wave' | 'talk' | 'point' | 'celebrate' | 'think', speed?)\` — Khusus aset karakter \`realistic_human\`.
- \`obj.setCamera(targetVec3, fov?)\` — Atur titik fokus & FOV kamera.
- \`obj.keyframe(timeSec, { position?, rotation?, scale?, opacity?, emissiveIntensity?, color?, visible?, cameraTarget?, cameraFov?, easing? })\` — \`easing\`: \`'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'bounce' | 'elastic'\`.
- \`obj.clearKeyframes()\`, \`obj.remove()\`

### Subtitle & SFX Prosedural
- \`kx.setSubtitles([{ startTime, endTime, text }, ...])\` / \`kx.addSubtitle(startTime, endTime, text)\` / \`kx.clearSubtitles()\`
- \`kx.addSfx('whoosh' | 'pop' | 'ding' | 'tick' | 'impact' | 'swoosh', startTime, volume?)\``);

  sections.push(`## 4. Katalog Aset Bawaan Valid (\`assetKey\`)\n\n${buildAssetCatalogSection()}`);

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

  const trimmedIdea = opts.userIdea?.trim();
  if (trimmedIdea) {
    sections.push(`---\n## Permintaan Animasi Saya\n${trimmedIdea}\n\nLangsung hasilkan 1 blok kode JavaScript siap jalan sesuai panduan di atas.`);
  } else {
    sections.push(`---\nSekarang tunggu instruksi atau ide animasi dari saya. Saat saya memberi ide animasi, langsung hasilkan script JavaScript yang rapi, terstruktur, lengkap dengan kamera sinematik dan keyframe sesuai panduan di atas.`);
  }

  return sections.join('\n\n');
}

export function buildExternalAiContextPrompt(opts: ExternalPromptBuildOptions): string {
  return opts.mode === 'full_project' ? buildFullProjectPrompt(opts) : buildScriptPrompt(opts);
}
