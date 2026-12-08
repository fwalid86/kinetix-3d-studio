import JSZip from 'jszip';
import { BUILTIN_ASSET_CATALOG } from './realisticModels';
import { SCRIPT_API_DOCS } from './scriptEngine';

export interface DocBundleFile {
  path: string;
  content: string;
}

function buildAssetCatalogMarkdown(): string {
  const byCategory: Record<string, typeof BUILTIN_ASSET_CATALOG> = {};
  for (const item of BUILTIN_ASSET_CATALOG) {
    const cat = item.category || 'other';
    if (!byCategory[cat]) byCategory[cat] = [];
    byCategory[cat].push(item);
  }

  const order = ['primitive', 'shape2d', 'light', 'camera', 'model', 'environment'];
  const labels: Record<string, string> = {
    primitive: 'Primitif 3D Dasar (UTAMAKAN untuk Kreasi Kustom)',
    shape2d: 'Bentuk 2D & Widget Explainer / Motion Graphics',
    light: 'Pencahayaan (Lights)',
    camera: 'Kamera (Cameras)',
    model: 'Aset 3D Jadi — Model Realistik (HANYA jika user meminta eksplisit)',
    environment: 'Aset 3D Jadi — Lingkungan & Bangunan (HANYA jika user meminta eksplisit)',
  };

  const parts: string[] = [];
  const allCats = [...order, ...Object.keys(byCategory).filter((c) => !order.includes(c))];
  for (const cat of allCats) {
    const list = byCategory[cat];
    if (!list || list.length === 0) continue;
    parts.push(`### ${labels[cat] ?? cat}\n`);
    parts.push('| `assetKey` | Nama | Deskripsi |');
    parts.push('|---|---|---|');
    for (const item of list) {
      parts.push(`| \`${item.key}\` | ${item.name} | ${item.description} |`);
    }
    parts.push('');
  }
  return parts.join('\n');
}

function buildScriptApiDocsTable(): string {
  const lines = ['| Signature | Fungsi |', '|---|---|'];
  for (const doc of SCRIPT_API_DOCS) {
    const sig = doc.sig.replace(/\|/g, '\\|');
    const desc = doc.desc.replace(/\|/g, '\\|');
    lines.push(`| \`${sig}\` | ${desc} |`);
  }
  return lines.join('\n');
}

export function buildFullAiDocsFiles(currentProjectSnapshot?: string): DocBundleFile[] {
  const generatedDate = new Date().toISOString().slice(0, 10);

  const files: DocBundleFile[] = [
    {
      path: '00_README_START_HERE.md',
      content: `# Kinetix 3D Studio — Dokumentasi Lengkap untuk AI & Technical Director

> Tanggal export: \`${generatedDate}\`  
> Target: ChatGPT, Claude, Gemini, Perplexity, NotebookLM, Custom GPT, atau LLM eksternal lain.

Paket dokumentasi ini adalah **sumber kebenaran tunggal (Single Source of Truth)** untuk seluruh tool, koordinat, API scripting (\`kx.*\` & \`THREE.*\`), pemodelan 3D, material/UV/painting, rigging/IK, animasi keyframe, kamera, audio/subtitle, compositing, render/export, serta format file project **Kinetix 3D Studio**.

## Aturan Keras untuk AI (WAJIB DIPATUHI)
1. **Strict Grounding**: Jangan pernah mengarang \`assetKey\`, nama method \`kx.*\`, properti JSON, atau fitur yang tidak tercatat di dokumentasi ini.
2. **Utamakan Jalur Script (\`kx.*\` JavaScript)** dibanding JSON mentah — jauh lebih ringkas, mendukung \`kx.useStandardUnits()\`, helper penempatan otomatis, sendi/IK, dan \`THREE.*Geometry\`.
3. **WAJIB panggil \`kx.useStandardUnits();\` tepat setelah \`kx.clear();\`** di setiap script baru agar semua primitif otomatis berukuran dasar **1 × 1 × 1 meter** dengan **origin di tengah** (sama seperti Three.js & Blender).
4. **Cari Referensi Nyata (Web Search)** bila tersedia: sebelum merancang objek spesifik (bangunan, kendaraan, furnitur, hewan, alat, instrumen, karakter, produk, landmark), cek dimensi nyata dalam meter, bagian khas/siluet, rasio sambungan, warna/material autentik, dan cara geraknya.
5. **Kreasi Kustom Default**: Bangun objek baru sendiri dari primitif + \`THREE.*Geometry\` + \`kx.addSketch\` + \`kx.addPolyPen\` + \`kx.group\` + \`kx.addJoint\`/\`kx.attachHinge\`. **JANGAN** memakai aset 3D jadi (\`realistic_human\`, \`sports_coupe\`, \`modern_villa\`, dll.) kecuali pengguna memintanya secara eksplisit.
6. **Sederhana-Tapi-Rapi**: Satu objek bersih dengan komponen & sendi utama tersambung rapat jauh lebih baik daripada puluhan bagian mikro yang melayang/saling tembus.
7. **Kerja Bertahap untuk Scene Kompleks**: Rencanakan dulu blueprint (dimensi meter, koordinat, grup/parent, sudut sendi, animasi, kamera) → baru tulis 1 blok kode JavaScript lengkap tanpa \`import\`/\`export\`/\`window\`/\`document\`/\`fetch\`.

## Daftar Isi Paket Dokumentasi
| File | Isi Utama |
|---|---|
| \`00_README_START_HERE.md\` | Ringkasan, aturan keras AI, & peta file |
| \`01_COORDINATES_UNITS_AND_HIERARCHY.md\` | Sistem Y-Up, Native vs \`kx.useStandardUnits()\`, alias \`assetKey\`, parent-child, pivot |
| \`02_WORKSPACES_UI_AND_SHORTCUTS.md\` | Semua workspace studio, mode transform, sub-mode edit, preset kamera, shortcut |
| \`03_MODELING_SKETCH_POLYPEN_AND_GEOMETRY.md\` | Primitif, \`THREE.*Geometry\`, 2D Sketch Pad, 3D Poly Pen, 21 Edit Mesh/Modifier, Sculpt, Geometry Nodes |
| \`04_MATERIALS_UV_TEXTURE_PAINT_AND_SHADING.md\` | PBR Material, preset, tekstur prosedural, UV Editor, Texture Paint, Shading Node |
| \`05_SPATIAL_PLACEMENT_RIGGING_AND_IK.md\` | Penempatan presisi, \`buildStack\`, \`mirrorSymmetry\`, \`attachHinge\`, \`addJoint\`, \`solveIK\`, \`autoHeal\` |
| \`06_ANIMATION_TIMELINE_CAMERA_AND_STORYBOARD.md\` | Keyframe, easing, Bezier, motion preset, \`animateSwing\`, \`animateRoll\`, kamera dinamis, storyboard |
| \`07_LIGHTING_ENVIRONMENT_EFFECTS_AUDIO_AND_WIDGETS.md\` | Environment, lampu, fog/partikel, compositing, widget explainer 2D/3D, SFX/BGM/TTS/subtitle |
| \`08_RENDER_EXPORT_PLUGINS_AND_PROJECT_SCHEMA.md\` | Snapshot PNG, export video MP4/WebM, export 3D, schema \`.kinetix3d.json\`, plugin, AI Director |
| \`09_COMPLETE_API_AND_ASSET_CATALOG.md\` | Daftar lengkap seluruh method \`kx.*\`, \`obj.*\`, \`bpy.ops.*\`, dan katalog \`assetKey\` aktual |
| \`10_AI_QUALITY_CHECKLIST_AND_COMMON_BUGS.md\` | Checklist validasi & daftar bug paling sering dibuat AI beserta solusinya |
| \`examples/01_universal_standard_units_template.js\` | Template script universal siap jalan (\`kx.useStandardUnits()\`) |
| \`examples/02_custom_geometry_lathe_extrude.js\` | Contoh pembuatan objek lengkung kustom (Sketch Lathe/Extrude + PolyPen + PBR) |
| \`PROMPT_UNTUK_UPLOAD_ZIP_KE_AI.txt\` | Prompt siap tempel saat mengunggah ZIP ini ke AI eksternal |
`,
    },
    {
      path: '01_COORDINATES_UNITS_AND_HIERARCHY.md',
      content: `# 1. Sistem Koordinat, Satuan Meter, Origin & Hierarki

## Sistem Koordinat (Y-Up, Right-Handed — Three.js)
- **1 unit = 1 meter**
- **\`+Y\`**: Atas (permukaan lantai standar di **\`Y = 0\`**)
- **\`+X\`**: Kanan
- **\`+Z\`**: Depan (menuju kamera default)
- **Rotasi**: Dalam **radian** (gunakan helper \`kx.deg(derajat)\`, mis. \`kx.deg(90)\`). Urutan Euler standar: \`XYZ\`.

## Dua Mode Satuan Primitif (SANGAT PENTING!)

### A. Mode Standar Three.js — \`kx.useStandardUnits()\` (DIREKOMENDASIKAN UNTUK AI!)
Aktifkan tepat setelah \`kx.clear()\`:
\`\`\`js
kx.clear();
kx.useStandardUnits(); // aktifkan mode 1×1×1m, origin tengah
\`\`\`
Perilaku untuk semua primitif (\`box\`, \`sphere\`, \`cylinder\`, \`cone\`, \`torus\`, \`torus_knot\`, \`icosahedron\`, \`capsule\`):
- Ukuran dasar setiap primitif dinormalisasi menjadi **tepat 1.0 × 1.0 × 1.0 meter**.
- \`scale: [lebarX, tinggiY, dalamZ]\` langsung berarti **meter eksak** (sama seperti \`size: [w, h, d]\`).
- **Origin default di TENGAH (\`'center'\`)**, kecuali Anda mengisi \`pivotAnchor\` (mis. \`pivotAnchor: 'top'\` untuk lengan/kaki menggantung, \`pivotAnchor: 'bottom'\` untuk tiang/torso) atau \`pivotOffset\` atau \`placeOnFloor: true\`.
- Contoh:
  - Lantai tebal \`0.1m\` dengan permukaan atas tepat di \`Y = 0\`: \`position: [0, -0.05, 0], scale: [10, 0.1, 10]\`.
  - Kaki meja tinggi \`0.72m\` menapak lantai \`Y = 0\`: \`position: [x, 0.36, z], scale: [0.06, 0.72, 0.06]\` → membentang \`Y = 0.00 .. 0.72m\`.
  - Papan meja tebal \`0.06m\` tepat di atas kaki: \`position: [0, 0.75, z], scale: [1.2, 0.06, 0.65]\` → membentang \`Y = 0.72 .. 0.78m\`.

### B. Mode Native Kinetix (Default jika \`kx.useStandardUnits()\` TIDAK dipanggil)
- Origin primitif 3D berada di **dasar (\`minY = 0\`)**, bukan di tengah!
- Ukuran intrinsik pada \`scale: [1, 1, 1]\` **BUKAN 1 meter**:
  - \`box\`: \`1.2 × 1.2 × 1.2 m\`
  - \`sphere\`: \`1.5 × 1.5 × 1.5 m\` (radius \`0.75\`)
  - \`cylinder\`: \`1.2 × 1.4 × 1.2 m\` (radius \`0.6\`, tinggi \`1.4\`)
  - \`cone\`: \`1.4 × 1.4 × 1.4 m\` (radius \`0.7\`, tinggi \`1.4\`)
  - \`capsule\`: \`0.9 × 1.6 × 0.9 m\` (radius \`0.45\`, length \`0.7\`)
  - \`icosahedron\`: \`1.5 × 1.5 × 1.5 m\`
  - \`torus\`: \`1.78 × 1.78 × 0.48 m\` (major \`0.65\`, tube \`0.24\`)
- Jika memakai mode Native, **WAJIB** gunakan \`size: [w, h, d]\` (meter eksak) atau \`obj.setSize(w, h, d)\` — jangan \`scale\`.

## Custom Mesh (\`kx.addCustomMesh\`)
- Titik origin mengikuti koordinat vertex \`THREE.BufferGeometry\` buatan Anda sendiri (umumnya berpusat di \`(0,0,0)\`).
- Gunakan \`groundToFloor: true\`, \`placeOnFloor()\`, atau \`pivotAnchor: 'bottom' | 'top' | 'center' | 'left' | 'right' | 'front' | 'back'\`.
- **JANGAN** menggabungkan \`groundToFloor: true\` dengan \`position: [x, tinggi/2, z]\` karena akan mengambang ganda.

## Alias \`assetKey\` Aman (Otomatis Dikenali di \`kx.add\`)
- \`cube\`, \`cuboid\`, \`rect\`, \`block\`, \`slab\`, \`plank\` → \`box\`
- \`ball\`, \`orb\`, \`ellipsoid\` → \`sphere\`
- \`tube\`, \`rod\`, \`pillar\`, \`pole\`, \`disc\`, \`disk\` → \`cylinder\`
- \`pyramid\` → \`cone\`
- \`donut\` → \`torus\`
- \`pill\` → \`capsule\`
- \`plane\`, \`quad\` → \`plane_2d\`, \`circle\` → \`circle_2d\`, \`ring\` → \`ring_2d\`
- \`group\`, \`empty\`, \`null\`, \`pivot\`, \`joint\`, \`container\`, \`root\`, \`rig\`, \`node\` → \`group\` (wadah kosong tanpa mesh)
- \`assetKey\` tak dikenal lainnya akan dibuat sebagai \`group\` kosong dengan pesan peringatan di log.

## Parent-Child (Hierarki) & Pivot
- Saat memberi \`parent: induk\`, properti \`position\` / \`localPosition\` adalah **offset LOKAL relatif terhadap origin induk**.
- Gunakan \`worldPosition: [wx, wy, wz]\` hanya jika ingin menempatkan anak berdasarkan koordinat dunia absolut.
- Setiap objek multi-bagian **WAJIB** dibungkus dalam 1 \`kx.group('Nama_Grup', [part1, part2, ...], { pivot?: 'bottom' | 'center' })\` dengan \`scale: [1, 1, 1]\`.
- **Shift Pivot**:
  - Di \`kx.add(..., { pivotAnchor: 'top' | 'bottom' | 'center' | 'left' | 'right' | 'front' | 'back' })\`
  - Atau \`obj.shiftPivot('top')\` / \`obj.shiftPivot([wx, wy, wz])\`
  - Atau \`pivotOffset: [dx, dy, dz]\` (delta lokal sebelum skala).
`,
    },
    {
      path: '02_WORKSPACES_UI_AND_SHORTCUTS.md',
      content: `# 2. Workspace Studio, Mode Editor & Shortcut

## Daftar Workspace (\`kx.setWorkspace(id)\`)
- \`layout\` — Tata letak scene, kamera, transformasi objek, outliner & inspector.
- \`modeling\` — Edit Mesh (vertex/edge/face), 21 modifier, 2D Sketch Pad, 3D Poly Pen.
- \`sculpting\` — Pahat mesh interaktif (inflate, carve, flatten, smooth, mirror X).
- \`uv_editing\` — Proyeksi UV (box/planar/cylindrical/spherical), pack UV, fit UV.
- \`texture_paint\` — Lukis tekstur warna langsung pada kanvas UV / mesh 3D.
- \`shading\` — Editor material PBR & node shading.
- \`geometry_nodes\` — Generator geometri prosedural berbasis graph node.
- \`animation\` — Timeline keyframe, dope sheet, & Cubic-Bezier Graph Editor.
- \`rendering\` — Pengaturan kualitas render, rasio layar, snapshot PNG, & export video.
- \`compositing\` — Post-processing (bloom, contrast, saturation, vignette, color look).
- \`scripting\` — Editor JavaScript sandbox (\`kx.*\` & \`THREE.*\`), log, diagnostik spasial, & tombol **Auto-Rapikan**.

## Mode & Sub-Mode Studio
- **Studio Mode** (\`kx.setStudioMode(mode)\`): \`'animate'\` | \`'model_edit'\` | \`'sculpt'\` | \`'poly_draw'\`
- **Edit Sub-Mode** (\`kx.setEditSubMode(sub)\`): \`'vertex'\` | \`'edge'\` | \`'face'\`
- **Transform Mode** (\`kx.setTransformMode(mode)\`): \`'translate'\` | \`'rotate'\` | \`'scale'\`
- **Camera View Mode** (\`kx.setCameraMode(mode)\`): \`'editor'\` (orbit bebas) | \`'director'\` (ikut kamera animasi)
- **Camera Presets** (\`kx.setCameraPreset(p)\`): \`'perspective'\` | \`'front'\` | \`'top'\` | \`'side'\` | \`'cinematic'\`
- **Screen Preview Aspect Ratio** (\`kx.setPreview(id)\`):
  - \`'full'\`, \`'desktop_16_9'\` (1920×1080), \`'laptop_16_10'\`, \`'tablet_portrait'\`, \`'phone_portrait'\` (9:16 Reels/Shorts/TikTok), \`'phone_landscape'\`, dll.

## Alat Bantu Viewport (via Script & UI)
- \`kx.setCursor(x, y, z)\` / \`kx.getCursor()\` — Posisi 3D Cursor
- \`kx.setMirrorX(bool)\` — Simetri sumbu X saat modeling/sculpting
- \`kx.setSnapGrid(bool)\` — Snap transform ke grid
- \`kx.setShowGrid(bool)\` — Tampilkan/sembunyikan lantai grid (matikan untuk render sinematik)
- \`kx.setSafeZone(bool)\` — Garis batas aman judul/kamera
- \`kx.setZenMode(bool)\` — Mode layar bersih
- \`kx.focus(target)\` — Fokuskan kamera viewport ke objek tertentu

## Navigasi & Shortcut Utama
- **Mouse**: Orbit (drag kiri/tengah), Zoom (scroll), Pan (drag kanan / Shift+drag)
- **Kamera Bebas**: \`WASD\` / Panah (gerak), \`Q\` / \`E\` (turun / naik), \`Shift\` (lebih cepat)
- **Transform**: \`G\` (geser), \`R\` (putar), \`S\` (skala)
- **Timeline**: \`Space\` (Play/Pause)
- **Scripting Editor**: \`Ctrl+Enter\` (jalankan script)
- **Undo / Redo**: \`Ctrl+Z\` / \`Ctrl+Y\` (\`Ctrl+Shift+Z\`)
`,
    },
    {
      path: '03_MODELING_SKETCH_POLYPEN_AND_GEOMETRY.md',
      content: `# 3. Semua Tool Pembuatan & Pemodelan Objek 3D

## 1. Primitif 3D Dasar (\`kx.add\`)
- \`box\`, \`sphere\`, \`cylinder\`, \`cone\`, \`torus\`, \`torus_knot\`, \`icosahedron\`, \`capsule\`
- Bentuk 2D datar: \`plane_2d\`, \`circle_2d\`, \`ring_2d\`, \`triangle_2d\`, \`rounded_rect_2d\`, \`star_2d\`

## 2. Geometri Three.js Kustom (\`kx.addCustomMesh\`)
Anda dapat menggunakan seluruh generator geometri \`THREE.*\` di dalam sandbox:
- \`THREE.BoxGeometry\`, \`SphereGeometry\`, \`CylinderGeometry(rTop, rBot, h, seg)\`, \`ConeGeometry\`, \`CapsuleGeometry\`
- \`THREE.LatheGeometry(points2D, segments)\` — ideal untuk vas, botol, cangkir, kap lampu, velg, badan roket, kubah, batang organik.
- \`THREE.ExtrudeGeometry(shape2D, { depth, bevelEnabled, bevelThickness, bevelSize, bevelSegments })\` — ideal untuk bodi mobil/sayap/logo/furnitur lengkung/dinding berjendela.
- \`THREE.TubeGeometry(curve3D, tubularSegments, radius, radialSegments, closed)\` — ideal untuk pipa, kabel, pegangan, dahan, knalpot, rangka sepeda, ekor, ular.
- \`THREE.ShapeGeometry\`, \`PlaneGeometry\` (dapat dimodifikasi vertex-nya untuk medan/gelombang/kain).
\`\`\`js
const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0.14, 0.25), new THREE.Vector2(0.20, 0.35)];
const vas = kx.addCustomMesh(new THREE.LatheGeometry(pts, 32), {
  name: 'Vas_Keramik',
  color: '#d97706',
  roughness: 0.25,
  groundToFloor: true,
});
\`\`\`

## 3. 2D Sketch Pad Prosedural (\`kx.addSketch\`)
Mengubah array titik 2D \`[[x, y], ...]\` menjadi objek 2D/3D:
\`\`\`js
kx.addSketch(mode, points2D, opts);
\`\`\`
- **\`mode\`**:
  - \`'shape2d'\` — bidang datar 2D (\`doubleSided: true\`)
  - \`'extrude3d'\` — ekstrusi 3D dengan bevel
  - \`'lathe3d'\` — putar 360° mengitari sumbu Y (profil simetris)
  - \`'tube3d'\` — pipa mengikuti kurva 2D
- **Opsi tambahan**: \`smoothSpline\` (bool), \`extrudeDepth\` (m), \`bevelSize\` (m), \`bevelThickness\` (m), \`latheSegments\` (int), \`tubeRadius\` (m), plus semua opsi \`kx.add\`.

## 4. 3D Poly Pen (\`kx.addPolyPen\`)
Menggambar objek 3D langsung dari array titik 3D \`[[x, y, z], ...]\`:
\`\`\`js
kx.addPolyPen(points3D, outputMode, opts);
\`\`\`
- **\`outputMode\`**: \`'tube'\` | \`'wall'\` | \`'polygon'\` | \`'lathe'\`

## 5. 21 Operasi Edit Mesh & Modifier (\`obj.meshOp(op, opts?)\`)
| Kategori | \`MeshOperationId\` |
|---|---|
| **Modifier Global** | \`subdivide\`, \`smooth\`, \`noise\`, \`twist\`, \`taper\`, \`bend\`, \`solidify\`, \`mirror_x\`, \`bevel\` |
| **Face Ops** | \`extrude_face\`, \`inset_face\`, \`poke_face\`, \`subdivide_faces\`, \`delete_face\` |
| **Vertex Ops** | \`delete_vertices\`, \`dissolve_vertices\`, \`merge_vertices\` |
| **Edge Ops** | \`delete_edges\`, \`collapse_edges\` |
| **Normal & Pivot** | \`flip_normals\`, \`center_pivot\` |

Contoh:
\`\`\`js
pilar.meshOp('subdivide').meshOp('twist', { amount: 0.8 }).meshOp('taper', { amount: -0.25 });
\`\`\`

## 6. Sculpting Terprogram (\`obj.sculpt\`)
\`\`\`js
obj.sculpt(brush, [x, y, z], { radius?: number, strength?: number, mirrorX?: boolean, worldSpace?: boolean });
\`\`\`
- **\`brush\`**: \`'inflate'\` | \`'carve'\` | \`'flatten'\` | \`'smooth'\`
- Pengaturan brush UI: \`kx.setSculptBrush({ brush, radius, strength })\`

## 7. Geometry Nodes (\`kx.addGeometryNodes\` / \`obj.applyGeometryNodes\`)
Preset bawaan siap pakai:
- \`'twisted_pillar'\` — Pilar terpilin arsitektural
- \`'radial_crystal_crown'\` — Mahkota kristal radial
- \`'organic_asteroid'\` — Batu/asteroid organik bertekstur noise
- \`'wave_ribbon_shell'\` — Pita/cangkang gelombang parametrik

## 8. Operasi Objek: Group, Duplicate, Join & Mirror
- \`kx.group(name, [a, b, ...], { pivot?: 'bottom' | 'center' | ... })\`
- \`kx.ungroup(groupTarget)\`
- \`obj.duplicate(offset?, newName?)\` / \`kx.duplicate(target, offset?, newName?)\`
- \`obj.joinWith([other1, other2])\` / \`kx.join(primary, others)\` — gabungkan beberapa mesh menjadi 1 mesh tunggal
- \`kx.mirrorSymmetry(target, 'x' | 'y' | 'z', { center?, name?, parent? })\` — duplikat simetris (roda, sayap, kaki, telinga, lampu)

## 9. Import Aset 3D Eksternal (UI)
Mendukung import file lokal via Asset Sidebar: **\`.glb\`**, **\`.gltf\`**, **\`.obj\`**, **\`.stl\`**, **\`.fbx\`**, serta penyimpanan ke **Personal Asset Library** (IndexedDB browser).
`,
    },
    {
      path: '04_MATERIALS_UV_TEXTURE_PAINT_AND_SHADING.md',
      content: `# 4. Material PBR, Tekstur Prosedural, UV & Texture Paint

## 1. Material PBR (\`MeshPhysicalMaterial\`)
Dapat dipasang langsung di opsi \`kx.add(..., opts)\` atau lewat \`obj.setMaterial(patch)\` / \`obj.setColor('#hex')\`:

| Properti | Tipe / Rentang | Keterangan |
|---|---|---|
| \`color\` | \`'#RRGGBB'\` | Warna albedo dasar |
| \`roughness\` | \`0.0 – 1.0\` | \`0.05\` = kaca/krom mengilap, \`0.4\` = plastik, \`0.75–0.95\` = kayu matte/kain/tanah |
| \`metalness\` | \`0.0 – 1.0\` | \`0\` = non-logam, \`0.85–1.0\` = logam murni |
| \`clearcoat\` | \`0.0 – 1.0\` | Lapisan pernis (cat mobil, keramik) |
| \`transmission\` | \`0.0 – 1.0\` | Transparansi refraksi kaca/air |
| \`opacity\` | \`0.0 – 1.0\` | Opasitas alpha |
| \`emissive\` | \`'#RRGGBB'\` | Warna cahaya sendiri (lampu, neon, layar) |
| \`emissiveIntensity\` | \`0.0 – 10.0\` | Kekuatan pancaran emissive |
| \`wireframe\` | \`boolean\` | Mode rangka kawat |
| \`flatShading\` | \`boolean\` | Shading low-poly tajam |
| \`doubleSided\` | \`boolean\` | Render sisi depan & belakang |
| \`texturePreset\` | \`string\` | Tekstur prosedural bawaan |
| \`materialPreset\` | \`string\` | Preset material cepat |

## 2. Preset Material Cepat (\`obj.applyMaterialPreset(preset)\`)
- \`'chrome'\` — Krom metalik sangat mengilap
- \`'gold'\` — Emas hangat metalik
- \`'glass'\` — Kaca transparan/reflektif
- \`'carbon'\` — Serat karbon gelap dengan pola anyaman
- \`'wood'\` — Kayu natural dengan serat
- \`'neon'\` — Permukaan bercahaya terang (emissive)

## 3. Tekstur Prosedural (\`texturePreset\`)
- \`'none'\` — Polos
- \`'wood_grain'\` — Serat kayu (lantai, meja, kursi, rak, dinding kayu)
- \`'brushed_metal'\` — Logam sikat (mesin, rangka, alat)
- \`'marble'\` — Marmer berurat (lantai, meja, patung)
- \`'carbon_fiber'\` — Anyaman serat karbon (kendaraan, drone, gadget)
- \`'grid_tech'\` — Grid futuristik/teknologi (panggung, blueprint, lantai sci-fi)
- \`'checker'\` — Papan catur (lintasan, lantai retro, uji UV)

## 4. UV Editor Terprogram
- \`obj.projectUv(mode)\`:
  - \`'box'\` | \`'planar_xy'\` | \`'planar_xz'\` | \`'planar_yz'\` | \`'cylindrical'\` | \`'spherical'\`
- \`obj.packUv(padding?)\` — Rapikan UV island
- \`obj.fitUv(padding?, preserveAspect?)\` — Paskan UV ke kotak \`[0..1]\`

## 5. Texture Paint Terprogram
- \`obj.paintFill('#hex')\` — Isi seluruh tekstur dengan 1 warna
- \`obj.paintStroke(u0, v0, u1?, v1?, { color?, radius?, opacity?, hardness?, mode? })\` — Gores kuas di koordinat UV \`0..1\`
- \`obj.paintReset()\` — Hapus lapisan cat
- Pengaturan kuas UI: \`kx.setPaintBrush(patch)\`

## 6. Tips Palet Warna & PBR Realistis
- Hindari putih murni \`#ffffff\` atau hitam murni \`#000000\` pada seluruh scene; gunakan variasi hangat/dingin (\`#e8dfd0\`, \`#1e293b\`, \`#334155\`).
- Bedakan \`roughness\` antara lantai (\`0.8–0.9\`), furnitur kayu (\`0.55–0.7\`), logam (\`0.2–0.35\`), kaca (\`0.05–0.1\`), kain/kulit (\`0.7–0.85\`).
`,
    },
    {
      path: '05_SPATIAL_PLACEMENT_RIGGING_AND_IK.md',
      content: `# 5. Penempatan Spasial, Rigging Sendi, IK & Auto-Heal

## 1. Helper Penempatan Presisi (Berbasis Bounding Box 3D Aktual)
Gunakan helper ini agar objek **tidak melayang** dan **tidak saling tembus**:
- \`obj.placeOnFloor(floorY = 0)\` — Menurunkan/menaikkan objek sehingga \`minY === floorY\`.
- \`obj.placeOnTopOf(target, gap = 0, offset = [0, 0, 0])\` — Menaruh \`obj\` tepat di atas \`target\`.
- \`obj.placeOnSurface(target, x?, z?, gap = 0)\` — Menaruh \`obj\` pada permukaan atas \`target\` di koordinat \`(x, z)\` (cocok untuk medan tidak rata/raycast).
- \`obj.placeNextTo(target, side, gap = 0, align?)\` — \`side\`: \`'left' | 'right' | 'front' | 'back'\`.
- \`obj.connectTo(target, myAnchor, targetAnchor, gap = 0, offset = [0, 0, 0])\` — Menempelkan sisi spesifik (\`'top'|'bottom'|'front'|'back'|'left'|'right'|'center'\`) dari \`obj\` ke \`target\` tanpa celah.
- \`obj.alignWith(target, axes, mode)\` — \`axes\`: \`'x'|'y'|'z'|'xz'|'xyz'\`, \`mode\`: \`'center'|'min'|'max'\`.
- \`obj.getWorldPosition()\` → \`[x, y, z]\`
- \`obj.getWorldBounds()\` → \`{ min, max, center, size }\`

## 2. Helper Konstruksi Rakitan Tinggi
- **\`kx.buildStack(name, [bawah, tengah, atas], { position?, baseY?, gap?, placeOnFloor? })\`**  
  Menumpuk daftar objek secara vertikal rapat (0 celah) lalu membungkusnya dalam 1 \`kx.group\`.
- **\`kx.mirrorSymmetry(target, 'x' | 'y' | 'z', { center?, name?, parent? })\`**  
  Menduplikasi & mencerminkan objek secara simetris.
- **\`kx.addConnector(ptOrObjA, ptOrObjB, { radius?, shape?: 'cylinder'|'box', width?, depth?, name?, parent?, color?, roughness?, metalness? })\`**  
  Membuat batang/pipa/kolom/kabel lurus yang otomatis tepat menghubungkan 2 titik atau 2 objek tanpa menghitung sudut manual.

## 3. Sistem Sendi (Joints) & Engsel (Hinges)
- **\`kx.addJoint(name, parent, [jx, jy, jz], { axis?: 'x'|'y'|'z', minDeg?, maxDeg?, rotation?, limits? })\`**  
  Membuat node sendi kosong tepat di posisi lokal \`[jx, jy, jz]\` pada \`parent\`. Pasang segmen anak dengan \`parent: joint\` dan \`pivotAnchor: 'top'\` (menggantung ke \`-Y\`) atau \`'bottom'\` (tumbuh ke \`+Y\`).
- **\`kx.attachHinge(part, parent, side, { axis?, minDeg?, maxDeg?, gap?, offset?, name? })\`**  
  1 baris untuk membuat engsel tepat di tepi \`parent\` (\`'left'|'right'|'top'|'bottom'|'front'|'back'\`), menggeser pivot \`part\`, menempelkannya rapat, dan memberi batas sudut.
- **\`obj.setJointLimits({ min: [rx, ry, rz], max: [rx, ry, rz] })\`** — Batas rotasi dalam radian.

### Konvensi Arah Rotasi Sendi (Menghadap \`+Z\`)
- Untuk segmen menggantung ke bawah (\`-Y\`, \`pivotAnchor: 'top'\`):
  - \`Rx < 0\` mengayun **ke depan (\`+Z\`)** (contoh: paha duduk \`kx.deg(-90)\`, bahu menjangkau meja \`kx.deg(-55)\`).
  - Lutut (anak paha) menekuk **ke belakang/bawah**: \`Rx > 0\` (contoh: duduk \`kx.deg(90)\`).
  - Siku (anak bahu) menekuk **ke depan/atas**: \`Rx < 0\` (contoh: menulis \`kx.deg(-30)\`).

## 4. Sockets & 2-Bone IK Solver
- \`obj.addSocket(name, localPos, localRot?)\` — Buat titik tempel kustom pada objek.
- \`obj.attachToSocket(target, socket, offset?, rot?)\` — Tempel ke socket (\`'top'|'bottom'|'front'|'back'|'left'|'right'|'center'|'handR'|'handL'|'head'|'chest'\` atau nama socket kustom).
- \`obj.attachToHand(human, 'right'|'left', presetOrOffset?, rot?)\` — Khusus aset \`realistic_human\` (\`'tool_down'|'upright'|'forward'|'hold_center'\`).
- \`kx.solveIK(upperJoint, lowerJoint, endJointOrLowerLen, targetWorldPos, poleWorldHint?, { keyframeTime?, easing? })\` — Menghitung sudut 2 tulang (lengan robot, ekskavator, lengan/kaki karakter) agar ujungnya tepat menyentuh \`targetWorldPos\`.
- \`obj.aimAtWorld(targetWorldPos, localForwardAxis?, opts?)\` — Mengarahkan objek tepat ke titik dunia.

## 5. Diagnostik & Perbaikan Otomatis (\`kx.autoHeal\`)
- \`kx.checkSpatialIssues()\` — Mengembalikan daftar masalah spasial & animasi.
- \`kx.autoHeal({ silent?: boolean, resolveOverlaps?: false })\` — **Panggil di akhir script!** Otomatis memperbaiki:
  1. \`floating_root\` & \`sunk_below_floor\` (plus menggeser keyframe Y; **aman**: tidak mengangkat pelat lantai lebar tipis yang atasnya rata di \`Y = 0\`).
  2. \`animation_backwards_facing\` (objek berjalan mundur).
  3. \`inverted_hand_prop\` (prop tangan terbalik).
  4. Celah kecil \`detached_child\`.
  5. \`center_pivot_hinge\`, \`animation_twist_jump\`, \`animation_hinge_overrotate\`.
  - **Penting**: \`resolveOverlaps\` default **\`false\`** (opt-in!) agar rakitan berdekatan/bersarang (orang duduk di kursi dekat meja, pengemudi dalam mobil, barang di dalam rak) **tidak** terpental dipisahkan.
- \`kx.resolveOverlaps({ minGap?, maxIterations? })\` — Hanya gunakan untuk objek lepas yang tersebar acak di area luas.
`,
    },
    {
      path: '06_ANIMATION_TIMELINE_CAMERA_AND_STORYBOARD.md',
      content: `# 6. Animasi, Keyframe, Timeline, Kamera & Storyboard

## 1. Kontrol Timeline
- \`kx.setDuration(detik)\` — Durasi total animasi (mis. \`6\`, \`8\`, \`12\`).
- \`kx.setTime(detik)\` — Lompat playhead ke detik tertentu (tutup script dengan \`kx.setTime(0)\`).
- \`kx.play()\` / \`kx.pause()\` / \`kx.stop()\`
- \`kx.setLoop(bool)\` — Ulang animasi otomatis.
- \`kx.setAutoKey(bool)\` — Rekam keyframe otomatis saat objek digeser di UI.
- \`kx.setMotionPath(bool)\` — Tampilkan garis lintasan 3D keyframe.

## 2. Keyframe & Easing (\`obj.keyframe\` / \`obj.moveBy\`)
\`\`\`js
obj.keyframe(timeSec, {
  position?: [x, y, z],
  deltaPosition?: [dx, dy, dz],
  rotation?: [rx, ry, rz],        // radian, pakai kx.deg()
  deltaRotation?: [drx, dry, drz],
  scale?: [sx, sy, sz],
  opacity?: number,
  emissiveIntensity?: number,
  color?: '#hex',
  visible?: boolean,
  cameraTarget?: [tx, ty, tz],    // khusus director_camera
  cameraFov?: number,             // khusus director_camera
  easing?: 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'bounce' | 'elastic' | 'custom',
  cubicBezier?: [x1, y1, x2, y2], // jika easing === 'custom'
});
\`\`\`
- **Urutan Wajib (Anti Reset Y = 0)**: Panggil \`placeOnFloor\` / \`placeOnTopOf\` / \`connectTo\` **SEBELUM** \`keyframe()\`. Untuk menggeser setelah ditempatkan, pakai \`obj.moveBy(t, [dx, dy, dz], opts?)\` atau baca \`const [x0, y0, z0] = obj.getWorldPosition()\`.
- \`obj.setSmoothPath(true)\` — Haluskan lintasan posisi dengan kurva Catmull-Rom spline.
- \`obj.clearKeyframes()\` — Hapus semua keyframe pada objek.

## 3. Helper Animasi Otomatis (Sangat Disarankan!)
- **\`obj.animateSwing(axis, minDeg, maxDeg, { cycles?, startTime?, duration?, easing?, relative? })\`**  
  Mengayunkan sendi/objek bolak-balik di sumbu \`'x' | 'y' | 'z'\` dalam **derajat**.
  - Jika \`relative: true\` — atau jika sendi sudah punya rotasi dasar non-nol pada sumbu itu dan \`minDeg === -maxDeg\` (contoh: \`torso.setRotation(kx.deg(-8), 0, 0); torso.animateSwing('x', -1, 1)\`) — engine **otomatis mengayun relatif terhadap sudut dasar** (\`-9° .. -7°\`) tanpa menimpa pose dasar!
- **\`obj.animateRoll(axis, distanceMeters, radiusMeters?, { startTime?, duration? })\`**  
  Memutar roda/bola/silinder secara linear sesuai rumus fisika \`sudut = jarak / radius\` (anti-slip).
- **\`obj.autoAlignFacingToPath(forwardAxis?)\`**  
  Memutar arah hadap objek (\`'+z'|'+x'|'-z'|'-x'\`) otomatis mengikuti arah gerak keyframe X/Z.
- **\`obj.applyMotionPreset(preset, durationSec?)\`**  
  Preset instan: \`'turntable'\` | \`'hover_float'\` | \`'bounce_pop'\` | \`'pendulum'\` | \`'orbit_path'\`.

## 4. Pedoman Kecepatan Animasi Realistis
- Orang berjalan santai: \`1.0 – 1.4 m/s\` | Berlari: \`2.8 – 4.5 m/s\`
- Kendaraan kota santai: \`4 – 10 m/s\`
- Baling-baling / rotor: gunakan \`easing: 'linear'\` dengan banyak putaran (\`kx.deg(360 * putaran)\`).
- Napas / kepala / gerakan halus: \`±1° – ±4°\`, \`cycles: 2–3\`, \`easing: 'easeInOut'\`.

## 5. Kamera Dinamis (\`director_camera\`) & Komposisi
\`\`\`js
const cam = kx.addCamera({
  name: 'Kamera_Utama',
  position: [2.4, 1.7, 2.8],
  cameraTarget: [0, 0.85, 0.3],
  cameraFov: 42,
});
cam.keyframe(0, { position: [2.4, 1.7, 2.8], cameraTarget: [0, 0.85, 0.3] });
cam.keyframe(8, { position: [1.5, 1.45, 2.2], cameraTarget: [0, 0.85, 0.45], easing: 'easeInOut' });
kx.setCameraMode('director');
\`\`\`
- Arahkan \`cameraTarget\` **tepat ke pusat subjek/aktivitas utama** (jangan asal \`[0, 0, 0]\`).
- Jarak ideal kamera: **\`~2.2 – 3.0 ×\` ukuran subjek utama** (FOV \`38° – 48°\`).
- Pastikan **tidak ada dinding/objek lain** di antara \`position\` kamera dan \`cameraTarget\`.
- Gunakan \`cam.setLookAt(objekTarget)\` jika ingin kamera terus mengikuti objek yang bergerak.

## 6. Storyboard Multi-Scene (UI & Project JSON)
Satu project dapat memiliki beberapa scene/shot berurutan di **Storyboard Panel** (\`storyboardScenes[]\`), masing-masing menyimpan node, durasi, environment, lighting, subtitle, dan audio sendiri, dan bisa dirender gabung saat export video.
`,
    },
    {
      path: '07_LIGHTING_ENVIRONMENT_EFFECTS_AUDIO_AND_WIDGETS.md',
      content: `# 7. Pencahayaan, Environment, Compositing, Audio & Widget Explainer

## 1. Environment Preset (\`kx.setEnvironment(preset)\`)
- \`'studio_dark'\` — Studio gelap sinematik (kontras tinggi, cocok untuk produk/neon/explainer)
- \`'studio_light'\` — Studio terang lembut (cocok untuk interior, edukasi, arsitektur, produk bersih)
- \`'daylight_world'\` — Langit siang hari cerah (outdoor, alam, kota)
- \`'sunset_world'\` — Cahaya senja hangat golden hour
- \`'night_world'\` — Langit malam (cocok dengan lampu sorot, point light, dan bloom)

## 2. Lampu Studio (\`kx.addLight(assetKey, opts)\`)
- \`'directional_light'\` — Cahaya paralel seperti matahari + bayangan (\`lightColor\`, \`lightIntensity\`, \`lightCastShadow\`)
- \`'point_light'\` — Cahaya titik segala arah (bohlam, lampu meja, api; \`lightDistance\`)
- \`'spot_light'\` — Lampu sorot panggung terarah (\`lightAngle\` derajat, \`lightPenumbra\`)
- \`'area_light'\` — Softbox studio lembut
- Kontrol global: \`kx.setLighting({ keyIntensity?, fillIntensity?, ambientIntensity?, fogEnabled?, fogColor?, fogDensity?, shadowsEnabled?, ... })\`

## 3. Efek Scene & Post-Processing Compositing
- \`kx.setEffects(patch)\` — Partikel & efek atmosfer scene.
- \`kx.setCompositing({ enabled?, bloom?, contrast?, saturation?, vignette?, exposure?, ... })\`
- \`kx.setCompositingLook(preset)\`:
  - \`'neutral'\` | \`'cinema_warm'\` | \`'neon_bloom'\` | \`'noir'\` | \`'reset'\`

## 4. Widget Explainer & Motion Graphics 2D/3D
- **Callout 3D**: \`kx.addCallout(title, subtitle?, { accentColor, bgColor, textColor, billboard, pointerEnabled, position })\`
- **Counter Angka Animasi**: \`kx.addCounter(label, startValue, endValue, { prefix, suffix, decimals, startTime, endTime, billboard, position })\`
- **Panah Alur Animasi**: \`kx.addFlowArrow({ length, thickness, color, bgColor, speed, style: 'chevron'|'dots'|'dashed', showHead, label, position, rotation })\`
- **Diagram Lingkar (Pie/Donut)**: \`kx.addPieChart(title, [{ label, value, color }, ...], opts?)\`
- **Banner Judul 2D**: \`kx.add('banner_2d', opts)\`

## 5. Audio, SFX, BGM, TTS Voiceover & Subtitle
- **SFX Prosedural / Bawaan (45+ SFX)**:
  - \`kx.addSfx('whoosh' | 'pop' | 'ding' | 'tick' | 'impact' | 'swoosh' | bundledSfxId, startTime, volume?)\`
  - \`kx.addBundledSfx(bundledSfxId, startTime?, volume?)\`
  - \`kx.bundledSfxList()\` — Melihat seluruh ID SFX bawaan.
- **Musik Latar (BGM) dengan Auto-Ducking**:
  - \`kx.addBgm('uplifting_ambient' | 'tech_pulse', { startTime?, duration?, volume?, autoDuck?, duckLevel? })\`
- **Subtitle**:
  - \`kx.addSubtitle(startTime, endTime, text)\`
  - \`kx.setSubtitles([{ startTime, endTime, text }, ...])\`
  - \`kx.clearSubtitles()\`
  - \`kx.setSubtitleConfig({ enabled?, style?, fontSize?, yPercent?, accentColor?, textColor? })\`
- **TTS Voiceover** (via Audio/Subtitle Panel & AI Director): mendukung suara Indonesia/Inggris (Gemini TTS & fallback Microsoft Edge TTS server-side).
`,
    },
    {
      path: '08_RENDER_EXPORT_PLUGINS_AND_PROJECT_SCHEMA.md',
      content: `# 8. Render, Export Video/3D, Plugin & Schema Project

## 1. Render & Export
- **Snapshot PNG**: \`kx.capturePng()\` atau tombol Render/Snapshot di **Rendering Panel**.
- **Export Video (MP4 / WebM)**: \`kx.openVideoExport()\` atau **Export Modal**:
  - Encoder MP4 via **\`mp4-muxer\`** (WebCodecs) & fallback WebM MediaRecorder.
  - Pilihan resolusi (720p, 1080p, portrait 9:16, square 1:1), FPS (24/30/60), serta mixing audio SFX + BGM + TTS voiceover & overlay subtitle.
  - Mendukung render single scene maupun gabungan seluruh **Storyboard**.
- **Export Model 3D**: \`.glb\`, \`.gltf\`, \`.obj\`, \`.stl\`.

## 2. Penyimpanan & Format Project
- **Auto-Save Lokal**: IndexedDB browser (\`ProjectModal\` → Simpan / Muat / Duplikat).
- **File Project**:
  - **\`.kinetix3d.json\`** — Format JSON lengkap project (scene aktif, nodes, material, keyframes, lighting, compositing, audio, subtitle, storyboard).
  - **\`.kinetix3d.zip\`** — Bundel ZIP portabel berisi JSON project beserta aset biner/tekstur/audio.

### Struktur Minimal Valid \`.kinetix3d.json\`
\`\`\`json
{
  "version": 1,
  "title": "Judul Project",
  "duration": 8,
  "environment": "studio_light",
  "screenPreview": "desktop_16_9",
  "showGrid": false,
  "cameraMode": "director",
  "nodes": [
    {
      "id": "node_1",
      "name": "Kubus_Utama",
      "kind": "primitive",
      "assetKey": "box",
      "visible": true,
      "locked": false,
      "position": [0, 0, 0],
      "rotation": [0, 0, 0],
      "scale": [1, 1, 1],
      "pivotOffset": [0, 0.6, 0],
      "parentId": null,
      "material": {
        "color": "#3b82f6",
        "roughness": 0.45,
        "metalness": 0.1
      },
      "keyframes": [
        { "time": 0, "position": [0, 0, 0], "rotation": [0, 0, 0], "easing": "easeInOut" },
        { "time": 4, "position": [1.5, 0, 0], "rotation": [0, 1.5708, 0], "easing": "easeInOut" }
      ]
    }
  ],
  "subtitles": [],
  "audioClips": []
}
\`\`\`
> **Catatan**: Untuk AI eksternal, **Script JavaScript (\`kx.*\`) jauh lebih akurat dan minim error** dibanding menulis \`.kinetix3d.json\` mentah secara manual.

## 3. Sistem Plugin
- Tersedia **Plugin Modal** untuk memuat/mengaktifkan skrip otomasi & generator objek tambahan yang mengakses API studio.

## 4. Fitur AI Studio Director (Internal)
- **Ref Web** (*opt-in*): Pencarian referensi dunia nyata via Google Search (dimensi meter, bentuk khas, warna, mekanisme) lengkap dengan tautan sumber.
- **Rencana**: Blueprint 2-tahap (ukuran, grup kesatuan objek, jarak aman, kecepatan animasi, target kamera).
- **Visual QA**: Mengambil screenshot viewport pasca-render lalu memeriksa apakah ada objek melayang/tembus/terpotong.
- **Auto-Rapikan (\`kx.autoHeal\`)**: Berjalan otomatis setelah generasi & tersedia sebagai tombol 1-klik di bar peringatan **Scripting Editor** bersama tombol **Salin Prompt Perbaikan**.
`,
    },
    {
      path: '09_COMPLETE_API_AND_ASSET_CATALOG.md',
      content: `# 9. Referensi Lengkap API \`kx.*\`, \`obj.*\`, \`bpy.ops\` & Katalog Aset

## A. Ringkasan API Scripting (Auto-Generated dari Engine)
${buildScriptApiDocsTable()}

## B. Semua Method Global \`kx.*\`
- **Scene & Unit**: \`clear()\`, \`useStandardUnits(enabled = true)\`, \`deg(degrees)\`, \`assets()\`
- **Buat Objek**: \`add(assetKey, opts)\`, \`addCustomMesh(bufferGeo, opts)\`, \`addSketch(mode, points2d, opts)\`, \`addPolyPen(points3d, mode, opts)\`, \`addGeometryNodes(presetOrCfg, opts)\`
- **Kamera, Lampu & Widget**: \`addCamera(opts)\`, \`addLight(type, opts)\`, \`addCallout(title, subtitle?, opts?)\`, \`addCounter(label, start, end, opts?)\`, \`addFlowArrow(opts)\`, \`addPieChart(title, slices, opts?)\`
- **Hierarki, Rakitan & Rigging**: \`group(name, items, opts?)\`, \`ungroup(target)\`, \`duplicate(target, offset?, newName?)\`, \`join(primary, others)\`, \`buildStack(name, items, opts?)\`, \`mirrorSymmetry(target, axis, opts?)\`, \`attachHinge(part, parent, side, opts?)\`, \`addJoint(name, parent, pos, opts?)\`, \`solveIK(upper, lower, endOrLen, targetWorld, poleHint?, opts?)\`, \`addSocket(target, name, localPos, localRot?)\`, \`addConnector(a, b, opts?)\`
- **Query & Hapus**: \`get(idOrName)\`, \`getBounds(target)\`, \`list()\`, \`selected()\`, \`select(items)\`, \`remove(target)\`, \`delete(target)\`, \`removeAll(name)\`
- **Timeline**: \`keyframe(target, t, opts)\`, \`setDuration(s)\`, \`setTime(s)\`, \`play()\`, \`pause()\`, \`stop()\`, \`setLoop(b)\`, \`setAutoKey(b)\`, \`setMotionPath(b)\`
- **Atmosfer & Visual**: \`setEnvironment(preset)\`, \`setLighting(patch)\`, \`setEffects(patch)\`, \`setCompositing(patch)\`, \`setCompositingLook(preset)\`
- **Workspace & Viewport**: \`setWorkspace(ws)\`, \`setStudioMode(m)\`, \`setEditSubMode(s)\`, \`setTransformMode(m)\`, \`setCameraMode(m)\`, \`setCameraPreset(p)\`, \`focus(target)\`, \`setCursor(x,y,z)\`, \`getCursor()\`, \`setMirrorX(b)\`, \`setSnapGrid(b)\`, \`setShowGrid(b)\`, \`setSafeZone(b)\`, \`setZenMode(b)\`, \`setSculptBrush(patch)\`, \`setPaintBrush(patch)\`, \`setPreview(id)\`
- **Render**: \`capturePng()\`, \`openVideoExport()\`
- **Audio & Subtitle**: \`addSfx(id, t, vol?)\`, \`addBundledSfx(id, t, vol?)\`, \`bundledSfxList()\`, \`addBgm(id, opts?)\`, \`setSubtitleConfig(patch)\`, \`addSubtitle(s, e, text)\`, \`clearSubtitles()\`, \`setSubtitles(cues)\`
- **Audit & Auto-Fix**: \`checkSpatialIssues()\`, \`autoHeal({ resolveOverlaps?: false, silent? })\`, \`resolveOverlaps({ minGap?, maxIterations? })\`

## C. Alias Gaya Blender (\`bpy.ops.mesh.*\`)
- \`primitive_cube_add\`, \`primitive_uv_sphere_add\`, \`primitive_ico_sphere_add\`, \`primitive_cylinder_add\`, \`primitive_cone_add\`, \`primitive_torus_add\`, \`primitive_plane_add\`, \`primitive_circle_add\`  
  (Menerima \`{ location, rotation, scale, name, color }\`).

## D. Katalog Lengkap \`assetKey\` Valid (Auto-Generated dari Kode Aktual)
${buildAssetCatalogMarkdown()}
`,
    },
    {
      path: '10_AI_QUALITY_CHECKLIST_AND_COMMON_BUGS.md',
      content: `# 10. Checklist Kualitas AI & Daftar Bug Paling Sering Terjadi

## Bug Paling Sering Dibuat AI & Solusinya

| # | Gejala di Viewport | Penyebab | Solusi Wajib |
|---|---|---|---|
| 1 | Kaki meja menembus ke atas papan meja, rak/pot melayang, tubuh melar \`1.2–1.6×\` | AI memakai kebiasaan Three.js (\`scale\` dianggap meter & \`position.y = tinggi/2\`) **tanpa** memanggil \`kx.useStandardUnits()\` | **Selalu tulis \`kx.useStandardUnits();\` tepat setelah \`kx.clear();\`** |
| 2 | Objek melayang di \`Y = 0\` padahal sudah \`placeOnFloor\` | Memanggil \`.keyframe(0, { position: [x, 0, z] })\` setelah \`placeOnFloor()\` | Panggil \`placeOnFloor()\` dulu, lalu pakai \`.moveBy()\` atau baca \`obj.getWorldPosition()\` |
| 3 | Karakter duduk terpental jauh dari kursi & melayang | Memanggil \`kx.resolveOverlaps()\` atau \`kx.autoHeal({ resolveOverlaps: true })\` | Panggil \`kx.autoHeal()\` **tanpa** \`resolveOverlaps: true\` untuk objek yang sengaja duduk/menempel/bersarang |
| 4 | Pose condong badan/lengan hilang saat dianimasikan | Memanggil \`animateSwing\` pada sumbu yang sudah diputar dengan rentang tidak simetris | Pakai rentang simetris (mis. \`-2, 2\`) atau \`{ relative: true }\` |
| 5 | Bagian karakter/mesin tercecer saat diputar | Sub-bagian tidak dimasukkan ke \`parent\` / \`kx.group\` atau pivot masih di tengah | Pakai \`kx.addJoint\` + \`pivotAnchor: 'top' | 'bottom'\` dan bungkus 1 kesatuan dalam \`kx.group\` |
| 6 | Lengan/kaki terputus dari sendi siku/lutut | Panjang segmen lebih besar/kecil dari offset sendi anak | Samakan panjang: jika \`Paha\` tinggi \`0.38m\` (\`pivotAnchor: 'top'\`), letakkan \`Joint_Lutut\` di \`[0, -0.36, 0]\` |
| 7 | Kamera menembus dinding atau menatap kosong \`[0,0,0]\` | \`cameraTarget\` asal atau \`position\` di belakang dinding | Taruh kamera di sisi terbuka ruangan, jarak \`~2.2–3.0×\` subjek, \`cameraTarget\` tepat ke pusat aksi |
| 8 | Menggunakan karakter/mobil kaku bawaan saat diminta pose khusus | Memakai \`realistic_human\` (tidak bisa ditekuk duduk bebas) | Bangun objek custom artikulasi dari primitif + \`addJoint\` kecuali user meminta aset bawaan |

## Checklist Wajib Sebelum Mengirim Jawaban
- [ ] Tidak ada \`import\`, \`export\`, \`require\`, \`window\`, \`document\`, atau \`fetch\`.
- [ ] Diawali \`kx.clear();\` dan **\`kx.useStandardUnits();\`** (untuk project baru).
- [ ] Semua \`assetKey\` berasal dari \`09_COMPLETE_API_AND_ASSET_CATALOG.md\`.
- [ ] Semua objek multi-bagian masuk ke \`kx.group()\` yang tepat.
- [ ] Tidak ada bagian utama yang melayang atau menembus tanpa alasan.
- [ ] Setiap sendi engsel memakai \`kx.addJoint\` + \`pivotAnchor\` atau \`kx.attachHinge\`.
- [ ] Kamera \`director_camera\` memperlihatkan seluruh subjek utama dengan jelas.
- [ ] Ditutup dengan \`kx.autoHeal(); kx.setShowGrid(false); kx.setCameraMode('director'); kx.setTime(0); kx.play();\`.
`,
    },
    {
      path: 'examples/01_universal_standard_units_template.js',
      content: `// =========================================================================
// TEMPLATE UNIVERSAL KINETIX 3D STUDIO (MODE STANDAR 1x1x1m, ORIGIN TENGAH)
// Cocok sebagai pola dasar untuk segala jenis objek & animasi kustom.
// =========================================================================

kx.clear();
kx.useStandardUnits(); // WAJIB! Semua primitif = 1x1x1m, origin tengah (seperti Three.js)
kx.setDuration(8);
kx.setEnvironment('studio_light');

// 1. Lantai solid (tebal 0.1m, origin tengah di Y = -0.05 -> permukaan atas tepat Y = 0.00)
kx.add('box', {
  name: 'Lantai',
  position: [0, -0.05, 0],
  scale: [12, 0.1, 12],
  color: '#d6cfc2',
  roughness: 0.85,
  texturePreset: 'wood_grain',
});

// 2. Rakitan bertumpuk rapat tanpa hitung Y manual (kx.buildStack)
const alas = kx.add('cylinder', { name: 'Alas', scale: [0.9, 0.14, 0.9], color: '#334155', roughness: 0.45 });
const tiang = kx.add('cylinder', { name: 'Tiang', scale: [0.24, 0.72, 0.24], color: '#64748b', metalness: 0.5, roughness: 0.35 });
const kepalaUnit = kx.add('box', { name: 'Bodi_Utama', scale: [0.62, 0.34, 0.52], color: '#2563eb', roughness: 0.35, clearcoat: 0.4 });
const unit = kx.buildStack('Unit_Artikulasi', [alas, tiang, kepalaUnit], { position: [0, 0, 0] });

// 3. Rantai 2 sendi artikulasi (pola sama untuk lengan, crane, lampu, kaki, ekor)
const sendi1 = kx.addJoint('Sendi_Pangkal', unit, [0, 1.18, 0.16], { axis: 'x', minDeg: -70, maxDeg: 25 });
sendi1.setRotation(kx.deg(-28), 0, 0);
kx.add('capsule', {
  name: 'Segmen_1',
  parent: sendi1,
  pivotAnchor: 'bottom',
  position: [0, 0, 0],
  scale: [0.11, 0.62, 0.11],
  color: '#e2e8f0',
  roughness: 0.4,
});

const sendi2 = kx.addJoint('Sendi_Tengah', sendi1, [0, 0.58, 0], { axis: 'x', minDeg: -90, maxDeg: 85 });
sendi2.setRotation(kx.deg(62), 0, 0);
kx.add('capsule', {
  name: 'Segmen_2',
  parent: sendi2,
  pivotAnchor: 'bottom',
  position: [0, 0, 0],
  scale: [0.085, 0.52, 0.085],
  color: '#38bdf8',
  roughness: 0.35,
});

// Animasi ayunan halus (otomatis relatif jika minDeg === -maxDeg pada sumbu berpose!)
sendi1.animateSwing('x', -8, 8, { cycles: 2, easing: 'easeInOut' });
sendi2.animateSwing('x', -14, 14, { cycles: 2, easing: 'easeInOut' });

// 4. Engsel tepi + cermin simetris
const panelR = kx.add('box', { name: 'Panel_Kanan', scale: [0.45, 0.2, 0.05], color: '#f59e0b', roughness: 0.4 });
const engselR = kx.attachHinge(panelR, kepalaUnit, 'right', { axis: 'y', minDeg: -45, maxDeg: 45 });
engselR.animateSwing('y', -22, 22, { cycles: 2 });

const pilarR = kx.add('cylinder', { name: 'Pilar_Kanan', position: [2.0, 0.55, -0.8], scale: [0.14, 1.1, 0.14], color: '#475569' });
kx.mirrorSymmetry(pilarR, 'x', { name: 'Pilar_Kiri' });

// 5. Meja target + objek di atasnya (placeOnTopOf)
const meja = kx.add('box', { name: 'Meja_Target', position: [0, 0.275, 1.1], scale: [0.9, 0.55, 0.55], color: '#78350f', roughness: 0.65 });
kx.add('box', { name: 'Objek_Target', scale: [0.24, 0.16, 0.24], color: '#10b981', roughness: 0.3 }).placeOnTopOf(meja);

// 6. Pencahayaan & Kamera 3/4 sinematik
kx.addLight('directional_light', { position: [3, 5, 4], lightColor: '#fff5e6', lightIntensity: 1.8 });
const cam = kx.addCamera({ name: 'Kamera_Utama', position: [3.2, 2.0, 3.6], cameraTarget: [0, 0.9, 0.35], cameraFov: 42 });
cam.keyframe(0, { position: [3.2, 2.0, 3.6], cameraTarget: [0, 0.9, 0.35] });
cam.keyframe(8, { position: [-2.4, 1.9, 3.9], cameraTarget: [0, 0.9, 0.35], easing: 'easeInOut' });

// 7. Finalisasi wajib
kx.autoHeal();
kx.setShowGrid(false);
kx.setCameraMode('director');
kx.setTime(0);
kx.play();
`,
    },
    {
      path: 'examples/02_custom_geometry_lathe_extrude.js',
      content: `// =========================================================================
// CONTOH GEOMETRI KUSTOM: SKETCH (LATHE/EXTRUDE) + POLYPEN + MATERIAL PBR
// =========================================================================

kx.clear();
kx.useStandardUnits();
kx.setDuration(6);
kx.setEnvironment('studio_dark');

// Panggung bundar
const stage = kx.add('cylinder', {
  name: 'Panggung',
  position: [0, 0.08, 0],
  scale: [3.4, 0.16, 3.4],
  color: '#1e293b',
  roughness: 0.3,
  metalness: 0.4,
});

// 1. Vas lengkung via 2D Sketch Lathe
const vas = kx.addSketch(
  'lathe3d',
  [
    [0.01, 0.0],
    [0.24, 0.0],
    [0.36, 0.28],
    [0.26, 0.56],
    [0.16, 0.72],
    [0.22, 0.86],
    [0.19, 0.86],
  ],
  {
    name: 'Vas_Keramik',
    smoothSpline: true,
    latheSegments: 40,
    color: '#d97706',
    roughness: 0.22,
    clearcoat: 0.8,
  }
).placeOnTopOf(stage);
vas.applyMotionPreset('turntable', 6);

// 2. Ornamen lengkung 3D via Poly Pen (tube)
kx.addPolyPen(
  [
    [-0.9, 0.16, -0.4],
    [-0.6, 0.75, -0.2],
    [0.0, 1.25, -0.5],
    [0.6, 0.75, -0.2],
    [0.9, 0.16, -0.4],
  ],
  'tube',
  {
    name: 'Lengkungan_Emas',
    materialPreset: 'gold',
  }
);

kx.addLight('spot_light', { position: [2.2, 3.8, 2.5], lightColor: '#fde68a', lightIntensity: 3.2, lightAngle: 40 });
kx.setCompositingLook('cinema_warm');

const cam = kx.addCamera({ name: 'Kamera_Produk', position: [0, 1.15, 2.8], cameraTarget: [0, 0.62, 0], cameraFov: 38 });
cam.keyframe(0, { position: [1.8, 1.15, 2.4], cameraTarget: [0, 0.62, 0] });
cam.keyframe(6, { position: [-1.8, 1.15, 2.4], cameraTarget: [0, 0.62, 0], easing: 'easeInOut' });

kx.autoHeal();
kx.setShowGrid(false);
kx.setCameraMode('director');
kx.setTime(0);
kx.play();
`,
    },
    {
      path: 'PROMPT_UNTUK_UPLOAD_ZIP_KE_AI.txt',
      content: `Saya melampirkan file ZIP dokumentasi lengkap aplikasi Kinetix 3D Studio.

TUGAS ANDA:
1. Baca dan pelajari terlebih dahulu file \`00_README_START_HERE.md\`, \`01_COORDINATES_UNITS_AND_HIERARCHY.md\`, \`05_SPATIAL_PLACEMENT_RIGGING_AND_IK.md\`, \`09_COMPLETE_API_AND_ASSET_CATALOG.md\`, \`10_AI_QUALITY_CHECKLIST_AND_COMMON_BUGS.md\`, dan contoh di folder \`examples/\` (baca file lain di ZIP sesuai kebutuhan objek).
2. Jika Anda memiliki fitur Web Search / Browsing, cari dulu referensi dunia nyata (ukuran nyata dalam meter, bagian khas/siluet, rasio proporsi, warna/material autentik, dan cara gerak) untuk objek yang saya minta.
3. JANGAN mengarang \`assetKey\`, method \`kx.*\`, atau properti yang tidak ada di dokumentasi.
4. Bangun objek secara KUSTOM dari primitif + \`THREE.*Geometry\` / \`kx.addSketch\` / \`kx.addPolyPen\` + \`kx.group\` + \`kx.addJoint\`/\`kx.attachHinge\` (JANGAN pakai aset 3D jadi seperti \`realistic_human\` kecuali saya minta eksplisit).
5. WAJIB panggil \`kx.useStandardUnits();\` tepat di bawah \`kx.clear();\` agar semua primitif berukuran 1x1x1m dengan origin tengah (standar Three.js).
6. Sebelum menulis kode panjang, buat dulu **ringkasan rencana singkat** (daftar objek, ukuran meter, koordinat, sendi/pose, animasi, posisi & target kamera), lalu berikan **1 blok kode JavaScript lengkap** siap dijalankan di Scripting Editor Kinetix 3D Studio, ditutup dengan:
   kx.autoHeal();
   kx.setShowGrid(false);
   kx.setCameraMode('director');
   kx.setTime(0);
   kx.play();

PERMINTAAN SCENE SAYA:
[Tulis ide objek / animasi 3D Anda di sini]
`,
    },
  ];

  if (currentProjectSnapshot && currentProjectSnapshot.trim()) {
    files.push({
      path: 'CURRENT_SCENE_CONTEXT.md',
      content: currentProjectSnapshot.trim(),
    });
  }

  return files;
}

export async function generateFullAiDocsZipBlob(
  currentProjectSnapshot?: string
): Promise<{ blob: Blob; fileCount: number }> {
  const zip = new JSZip();
  const files = buildFullAiDocsFiles(currentProjectSnapshot);
  for (const f of files) {
    zip.file(f.path, f.content);
  }
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  return { blob, fileCount: files.length };
}
