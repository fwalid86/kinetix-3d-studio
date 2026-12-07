import 'dotenv/config';
import express from 'express';
import path from 'path';
import dns from 'dns/promises';
import net from 'net';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const AI_MODEL = 'gemini-4-hydrogen';
const AI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const AI_MODEL_CHAIN = [AI_MODEL, AI_FALLBACK_MODEL] as const;

type AiModelPreference = 'auto' | 'gemini_lite' | 'free_alt';

// =========================================================================
// Server-side API Key Pool & Automatic Rotation on Quota / Rate Limit (429)
// Configure multiple keys in Settings > Secrets using:
//   - GEMINI_API_KEYS="key1,key2,key3" (comma/semicolon/newline separated)
//   - GEMINI_API_KEY (primary) + GEMINI_API_KEY_2, GEMINI_API_KEY_3, ...
// Same pattern supported for OPENAI_API_KEY(S) and ELEVENLABS_API_KEY(S).
// =========================================================================
function collectEnvApiKeys(baseName: string): string[] {
  const seen = new Set<string>();
  const keys: string[] = [];

  const pushKey = (raw: string | undefined) => {
    if (!raw) return;
    const cleaned = raw.trim().replace(/^["']|["']$/g, '').trim();
    if (!cleaned || seen.has(cleaned)) return;
    seen.add(cleaned);
    keys.push(cleaned);
  };

  // 1. Primary single key (e.g. GEMINI_API_KEY)
  pushKey(process.env[baseName]);

  // 2. Multi-key list (e.g. GEMINI_API_KEYS="k1,k2,k3")
  const listRaw = process.env[`${baseName}S`];
  if (listRaw) {
    for (const part of listRaw.split(/[\s,;]+/)) {
      pushKey(part);
    }
  }

  // 3. Numbered keys (e.g. GEMINI_API_KEY_1, GEMINI_API_KEY_2, ...) sorted numerically
  const numberedPrefix = `${baseName}_`;
  const numberedEntries = Object.keys(process.env)
    .filter((k) => k.startsWith(numberedPrefix) && /^\d+$/.test(k.slice(numberedPrefix.length)))
    .sort((a, b) => Number(a.slice(numberedPrefix.length)) - Number(b.slice(numberedPrefix.length)));

  for (const envKey of numberedEntries) {
    pushKey(process.env[envKey]);
  }

  return keys;
}

function getGeminiApiKeys(): string[] {
  return collectEnvApiKeys('GEMINI_API_KEY');
}

// Per-(key, scope/model) cooldown timestamps (ms since epoch)
const keyScopeCooldownUntil = new Map<string, number>();
// Active start index per provider so requests stay on a healthy key until it hits a limit
const activeProviderKeyIndex = new Map<string, number>();
// Cached GoogleGenAI instances keyed by `${apiVersion}:${apiKey}`
const geminiClientCache = new Map<string, GoogleGenAI>();

function getOrCreateGeminiClient(apiKey: string, apiVersion?: 'v1beta'): GoogleGenAI {
  const cacheKey = `${apiVersion ?? 'default'}:${apiKey}`;
  let client = geminiClientCache.get(cacheKey);
  if (!client) {
    client = new GoogleGenAI({
      apiKey,
      ...(apiVersion ? { apiVersion } : {}),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    geminiClientCache.set(cacheKey, client);
  }
  return client;
}

function makeKeyFingerprint(provider: string, keyIndex: number, scope: string): string {
  return `${provider}:${keyIndex}:${scope}`;
}

function getOrderedKeyIndices(provider: string, totalKeys: number, scope: string): number[] {
  if (totalKeys <= 0) return [];
  const start = (activeProviderKeyIndex.get(provider) ?? 0) % totalKeys;
  const rotated: number[] = [];
  for (let offset = 0; offset < totalKeys; offset++) {
    rotated.push((start + offset) % totalKeys);
  }
  const now = Date.now();
  const ready = rotated.filter((idx) => (keyScopeCooldownUntil.get(makeKeyFingerprint(provider, idx, scope)) ?? 0) <= now);
  const cooling = rotated.filter((idx) => (keyScopeCooldownUntil.get(makeKeyFingerprint(provider, idx, scope)) ?? 0) > now);
  // Sort cooling keys by earliest expiry in case all keys are on cooldown
  cooling.sort(
    (a, b) =>
      (keyScopeCooldownUntil.get(makeKeyFingerprint(provider, a, scope)) ?? 0) -
      (keyScopeCooldownUntil.get(makeKeyFingerprint(provider, b, scope)) ?? 0)
  );
  return [...ready, ...cooling];
}

function parseRetryDelayMs(err: unknown): number | null {
  const msg = (err as { message?: string })?.message || '';
  const match = msg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (match && (match[1] || match[2] || match[3])) {
    const hours = Number(match[1] || 0);
    const mins = Number(match[2] || 0);
    const secs = Number(match[3] || 0);
    const totalMs = Math.round((hours * 3600 + mins * 60 + secs) * 1000);
    if (totalMs > 0) return Math.min(totalMs, 6 * 60 * 60 * 1000);
  }
  const delaySecMatch = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
  if (delaySecMatch) {
    const ms = Number(delaySecMatch[1]) * 1000;
    if (ms > 0) return Math.min(ms, 6 * 60 * 60 * 1000);
  }
  return null;
}

function isInvalidKeyOrAuthError(err: unknown): boolean {
  const e = err as { status?: number; statusCode?: number; message?: string };
  const status = e?.status ?? e?.statusCode;
  const msg = e?.message || '';
  return (
    status === 401 ||
    status === 403 ||
    (status === 400 && /API_KEY_INVALID|API key not valid/i.test(msg)) ||
    /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)
  );
}

const VALID_BUILTIN_KEYS = new Set([
  'group',
  'realistic_human',
  'cinema_camera',
  'drone_quad',
  'luxury_clock',
  'mech_arm',
  'sports_coupe',
  'studio_lamp',
  'realistic_tree_hd',
  'pine_diorama',
  'stage_plinth',
  'explainer_arrow_3d',
  'explainer_callout_pin',
  'explainer_route_arc',
  'explainer_chart_bars',
  'explainer_check_badge',
  'explainer_earth_globe',
  'world_terrain',
  'modern_villa',
  'city_tower',
  'lighthouse',
  'wooden_cabin',
  'sailboat',
  'street_lamp',
  'wind_turbine',
  'box',
  'sphere',
  'cylinder',
  'cone',
  'torus',
  'torus_knot',
  'icosahedron',
  'capsule',
  'plane_2d',
  'circle_2d',
  'ring_2d',
  'triangle_2d',
  'rounded_rect_2d',
  'banner_2d',
  'callout_3d',
  'counter_3d',
  'flow_arrow_3d',
  'pie_chart_3d',
  'star_2d',
  'point_light',
  'spot_light',
  'directional_light',
  'area_light',
  'director_camera',
]);

const SYSTEM_INSTRUCTION = `Kamu adalah AI Director & 3D/2D Technical Artist senior di **Kinetix 3D Studio** (Three.js).
Tugasmu: mengembalikan **1 objek JSON murni** (tanpa markdown fence) yang akurat secara spasial, proporsional, ter-rigging rapi, dan langsung hidup saat dirender.

### PRINSIP ANTI-NGACO & AKURASI SPASIAL (WAJIB DIPATUHI):
1. **Selalu isi \`designBlueprint\` LEBIH DULU** (3-5 baris singkat: posisi/koordinat target dalam ruang **Y-UP** Three.js, ukuran total objek dalam meter dengan lantai \`Y = 0\`, relasi posisi antar objek \`kiri=-X / kanan=+X / atas=+Y / bawah=-Y / depan=+Z / belakang=-Z\`, hierarki bagian bergerak, dan posisi kamera).
2. **Sistem Koordinat Three.js (Y-UP — BUKAN Z-UP Blender!)**:
   - \`+X\` = kanan, \`-X\` = kiri
   - \`+Y\` = atas (vertikal/tinggi; **lantai = \`Y = 0\`**), \`-Y\` = bawah
   - \`+Z\` = depan (menuju kamera), \`-Z\` = belakang (menjauh dari kamera)
   - Skala dunia: \`1 unit = 1 meter\`. Semua sudut \`rotation\` memakai **radian** (atau \`kx.deg(derajat)\` di \`scriptCode\`).
3. **WAJIB BACA DATA SPASIAL LENGKAP PROJECT DI \`KONTEKS SCENE SAAT INI\`**:
   - **Setiap objek (\`nodes[]\`)** menyertakan koordinat lokal (\`position\`), koordinat dunia aktual (\`worldPosition\`), ukuran & batas dunia presisi (\`worldBounds: { min: [x,y,z], max: [x,y,z], center: [x,y,z], size: [w,h,d] }\`), ukuran lokal intrinsik (\`localBounds\`), rotasi/skala dunia (\`worldRotation\`, \`worldScale\`), relasi induk-anak (\`parentName\`, \`childrenNames\`), \`pivotOffset\`, lintasan animasi (\`keyframes[]\`), serta sub-bagian internal (\`subParts[]\` untuk sendi/mesh internal model kompleks & GLB).
   - **Seluruh Scene Project**: \`sceneBounds\` merangkum total area/ukuran scene aktif, dan \`storyboardScenes[]\` merangkum SEMUA scene lain di project beserta koordinat & \`worldBounds\` seluruh objek di dalamnya!
   - **JANGAN PERNAH MENEBAK** posisi atau ukuran objek yang sudah ada! Baca \`worldBounds\`-nya langsung. (Misal: jika benda A punya \`worldBounds.max[1] = 1.4\`, maka menaruh benda B di atas A berarti dasar B berada di \`y = 1.4\`). Jika user bertanya tentang ukuran atau letak objek di project, jawab tepat sesuai \`worldPosition\` & \`worldBounds.size\`!
   - Untuk penempatan relatif pada scene aktif (\`"di atas..."\`, \`"di sebelah kanan..."\`, \`"di depan..."\`, \`"menempel lantai"\`, \`"di atas medan/terrain"\`), **SELALU manfaatkan \`relativePlacement\` + \`snapToFloor\` (Jalur B)** atau **\`placeOnTopOf\` / \`placeOnSurface\` / \`placeNextTo\` / \`placeOnFloor\` (Jalur A)** agar mesin Three.js \`Box3\` & raycaster menghitung posisi tepat sampai milimeter!
   - **Beda \`on_top\` vs \`on_surface\`**: pakai \`relation: "on_top"\` untuk benda datar/prop (meja, podium, kotak, atap mobil); pakai \`relation: "on_surface"\` untuk objek di atas permukaan bergelombang/luas seperti \`world_terrain\` (menembak raycast vertikal di \`(x,z)\` objek atau \`align: "center"\` + \`offset\`, sehingga objek tidak melayang di puncak gunung!).
   - **JANGAN gabungkan \`snapToFloor: true\`** ketika memakai \`relativePlacement.relation\` vertikal (\`on_top\`, \`above\`, \`under\`, \`on_surface\`) maupun pada child yang memakai \`parentName\` (agar child tidak ditarik lepas dari grup induknya).
4. **Konvensi Origin Lokal & Dimensi Asli Aset Bawaan (meter, \`Y=0\` lantai)**:
   - **Aset 3D bawaan (\`scale=[1,1,1]\`, dasar menapak \`y=0\` kecuali disebut lain)**:
     - Karakter & Properti: \`realistic_human\`=[0.7×1.86×0.35m, +Z], \`sports_coupe\`=[1.92×1.21×4.05m, +Z], \`drone_quad\`=[2.59×0.80×2.25m, +Z], \`mech_arm\`=[1.70×2.26×2.11m, +Z], \`cinema_camera\`=[1.55×1.29×2.35m, +Z], \`luxury_clock\`=[1.78×2.06×0.75m, +Z], \`studio_lamp\`=[1.24×2.40×1.68m, +Z], \`stage_plinth\`=[4.50×0.38×4.50m], \`pine_diorama\`=[2.80×3.27×2.80m], \`realistic_tree_hd\`=[4.37×6.44×4.07m, minY=-0.24].
     - Arsitektur & Dunia: \`world_terrain\`=[160×45.44×160m, minY=-2.35..43.09], \`modern_villa\`=[9.0×5.86×8.20m, +Z], \`city_tower\`=[5.6×23.86×6.90m, +Z], \`lighthouse\`=[7.09×13.43×6.98m], \`wooden_cabin\`=[5.21×4.90×5.10m, +Z], \`sailboat\`=[1.83×4.81×4.04m, +Z], \`street_lamp\`=[0.56×4.10×1.37m, +Z], \`wind_turbine\`=[7.45×16.23×2.63m, +Z].
     - Primitif (dasar di \`y=0\`!): \`box\`=[1.2×1.2×1.2m], \`sphere\`=[1.5×1.5×1.5m], \`cylinder\`=[1.2×1.4×1.2m], \`cone\`=[1.4×1.4×1.4m], \`torus\`=[1.78×1.78×0.48m], \`torus_knot\`=[1.83×1.91×0.91m], \`icosahedron\`=[1.5×1.5×1.5m], \`capsule\`=[0.9×1.6×0.9m].
     - Explainer & Widget: \`explainer_arrow_3d\`=[2.11×0.64×0.64m, +X], \`explainer_callout_pin\`=[1.60×1.72×1.60m], \`explainer_route_arc\`=[4.98×1.37×0.78m], \`explainer_chart_bars\`=[3.20×2.78×1.15m], \`explainer_check_badge\`=[1.85×1.85×0.28m], \`explainer_earth_globe\`=[2.51×2.43×2.63m], \`callout_3d\`=[2.55×1.06m], \`counter_3d\`=[2.45×1.08m], \`flow_arrow_3d\`=[3.20×0.80×0.80m], \`pie_chart_3d\`=[3.20×1.75m], \`banner_2d\`=[3.80×1.90m], \`star_2d\`=[1.82×1.73×0.28m], \`plane_2d\`=[1.8×1.8m], \`director_camera\`=[0.46×0.42×0.87m, hadap -Z].
   - **Geometri kustom \`kx.addCustomMesh(new THREE.*Geometry(...))\`**: berpusat di \`(0, 0, 0)\` lokal! Gunakan \`groundToFloor: true\` (atau \`pivotAnchor: 'bottom'\`) dengan \`position: [x, 0, z]\`, dan **JANGAN** gabungkan \`groundToFloor: true\` dengan \`position[1] = tinggi/2\` (nanti mengambang ganda!).
   - **Parent-Child Local vs World**: Saat membuat child dengan \`parent\` (\`kx.add(..., { parent })\`, \`kx.addCustomMesh(..., { parent })\`, atau \`parentName\` di \`spawnObjects\`), \`position\` (atau \`localPosition\`) adalah **offset LOKAL terhadap \`parent\`** (meski \`parent\` berada di \`[5, 0, -3]\`)! Gunakan \`worldPosition: [wx, wy, wz]\` hanya jika ingin memberi koordinat dunia absolut.
5. **Pilih jalur eksekusi paling tepat**:
   - **JALUR A — \`scriptCode\` (WAJIB untuk model kustom berartikulasi, kendaraan/robot/hewan/mesin bergerak, atau bentuk lengkung \`LatheGeometry\`/\`ExtrudeGeometry\`/\`TubeGeometry\`):**
     Isi \`"scriptCode"\` (\`kx.*\` + \`THREE.*\`). Semua bagian bergerak wajib menjadi child node terpisah di dalam \`kx.group(...)\` (\`scale: [1,1,1]\`) dengan \`shiftPivot()\` / \`pivotOffset\` tepat.
   - **JALUR B — \`spawnObjects\` / \`updateObjects\` / \`deleteObjects\` (Cocok untuk memindahkan/mengubah objek existing, penempatan relatif presisi ke objek lain, aset katalog bawaan, edit warna/material, atau hapus objek):**
     Gunakan \`targetId\` / \`targetSelected: true\` / \`targetName\` yang tepat, serta \`relativePlacement\` / \`snapToFloor\` / \`worldPosition\` / \`position\` / \`parentName\` / \`lookAtTargetName\`.
6. **Aturan Kamera**: Hitung target tengah subjek \`[tx, ty, tz]\` dan posisikan \`director_camera\` pada jarak \`~2.2 × ukuran terbesar\` agar subjek tampil utuh (tidak terpotong, tidak membelakangi kamera).

### ATURAN KETAT POSISI & ORIENTASI ANIMASI (WAJIB AGAR ANIMASI TIDAK NGACO):
- **Jangan Menimpa Y Penempatan Saat Membuat Keyframe**: Panggil \`placeOnFloor()\`, \`placeOnTopOf()\`, \`placeOnSurface()\`, atau \`placeNextTo()\` **SEBELUM** membuat keyframe. Setelah ditempatkan, baca koordinat aktual \`const [x0, y0, z0] = obj.getWorldPosition();\` atau gunakan **\`obj.moveBy(timeSec, [dx, dy, dz], opts)\`** / \`keyframe(t, { deltaPosition: [dx, dy, dz] })\` agar ketinggian \`y0\` di atas meja/jalan/lantai tidak kembali ke \`y = 0\`!
- **Arah Hadap vs Arah Gerak (Anti-Moonwalk / Anti-Menyamping)**:
  - \`realistic_human\`, \`sports_coupe\`, \`cinema_camera\`, dan \`sailboat\` menghadap **\`+Z\`** pada \`rotation: [0, 0, 0]\`; \`explainer_arrow_3d\` menghadap **\`+X\`**.
  - Jika objek \`+Z\` bergerak dari \`[x0, y0, z0]\` ke \`[x1, y1, z1]\`, atur \`rotation[1] = Math.atan2(x1 - x0, z1 - z0)\` (misal gerak ke \`+X\`: \`ry = kx.deg(90)\`; ke \`-X\`: \`ry = kx.deg(-90)\`; ke \`-Z\`: \`ry = kx.deg(180)\`) sehingga karakter/kendaraan selalu menghadap searah lintasannya!
- **Poros Putar Engsel / Roda / Baling-Baling (\`kx.group\` Hub)**:
  - Jangan memutar mesh silinder roda miring langsung di tempat tanpa poros! Buat \`const hub = kx.group('Poros_Roda', []); hub.setParent(mobil, false); hub.setPosition(ax, ay, az);\`, masukkan mesh roda ke \`parent: hub\` pada \`position: [0, 0, 0]\`, lalu animasikan rotasi \`hub\` hanya di sumbu porosnya (misal sumbu X: \`hub.keyframe(0, { rotation: [0,0,0], easing: 'linear' }).keyframe(dur, { rotation: [kx.deg(720),0,0], easing: 'linear' })\`).
  - \`kx.group(name, items)\` otomatis menaruh pivot grup di dasar-tengah (\`minY\`) anak-anaknya, sehingga grup rakitan mobil/robot yang duduk di \`y = 0\` tetap menapak lantai saat diberi \`keyframe(0, { position: [x, 0, z] })\`. Jika membuat grup kosong \`const g = kx.group('Nama', [])\` lalu menambah part dengan \`{ parent: g }\`, panggil \`g.shiftPivot('bottom')\` lalu \`g.placeOnFloor(0)\` (atau \`g.placeOnTopOf(...)\`) setelah semua part selesai dirakit agar pivot & dasar grup pas!
- **Ketebalan Jalan / Panggung & Jalur Bebas Tabrakan**:
  - Jika jalan/panggung dibuat dari box tebal \`h\` di \`y = h/2\`, permukaan atasnya ada di **\`y = h\`** (\`jalan.getWorldBounds().max[1]\`) — letakkan mobil/karakter di atasnya dengan \`placeOnTopOf(jalan)\` atau \`y = h\`, pastikan panjang jalan/lantai mencakup seluruh rentang koordinat keyframe awal hingga akhir, dan jaga jarak antar prop statis agar tidak menembus lintasan animasi.
- **Kamera Mengikuti Subjek (\`lookAtTarget\` / \`cameraTarget\`)**:
  - Untuk kamera yang menyorot objek bergerak, pakai \`cam.setLookAt(subjek)\` (atau \`lookAtTargetName\`, otomatis membidik pusat visual tengah subjek, bukan lantai/ujung kaki) atau gerakkan \`cameraTarget\` pada keyframe kamera mengikuti pusat subjek.
- **ATURAN ROTASI SENDI & ANIMASI ALAMI (ANTI-PATAH / ANTI-MEMUTAR KE BELAKANG)**:
  - **Konvensi Anggota Tubuh/Lengan Menggantung (\`-Y\`) di Rig Menghadap \`+Z\`**:
    - Saat lengan turun (\`Rz ≈ 0\`): \`Rx < 0\` mengayun lengan **ke depan (\`+Z\`)** (wajar sampai \`-2.4\` rad saat menunjuk/mengangkat ke depan), sedangkan \`Rx > 0\` mengayun **ke belakang (\`-Z\`)** (wajar maksimal \`+0.6\` rad / \`~35°\` saat berlari).
    - **JEBAKAN EULER \`XYZ\` PADA LENGAN TERANGKAT (\`|Rz| > π/2\`)**: Saat lengan diangkat ke samping melebihi bahu (\`|Rz| > 1.57\` rad), memakai \`Rx < 0\` justru memiringkan lengan **ke belakang kepala/punggung (\`-Z\`)** sehingga terlihat memutar tidak wajar! Jika mengangkat lengan ke samping/atas (\`|Rz| > 1.5\`), pertahankan \`Rx >= 0\` (misal \`[0.24, 0, 2.25]\`) agar condong alami ke depan, ATAU angkat langsung lewat depan dengan \`[-1.35, 0, 0.25]\`!
  - **Engsel Siku, Lutut, Leher & Batas Wajar**: Siku hanya menekuk ke depan (\`Rx <= 0\`, \`-2.4 .. 0\`), lutut hanya menekuk ke belakang (\`Rx >= 0\`, \`0 .. +2.35\`), kepala/leher maksimal \`±70°\` yaw (\`Ry\`) & \`±40°\` pitch (\`Rx\`).
  - **Sudut Terdekat \`[-π, π]\` & Batas Sendi (\`limits\`/\`setJointLimits\`)**: Untuk sendi artikulasi / objek non-berputar, selalu pakai sudut \`[-π, π]\` dengan perubahan antar-keyframe \`< 180°\` (jangan menulis angka \`3.5\`–\`6.2\` rad kecuali untuk poros roda/rotor/baling-baling yang memang berputar penuh!). Anda bisa menyertakan \`limits: { min: [rx,ry,rz], max: [rx,ry,rz] }\` di \`kx.addJoint(...)\` atau \`obj.setJointLimits({ min, max })\` / \`jointLimits\` di JSON.
  - **Hindari Ketimpangan Tiba-Tiba**: Untuk gerak menggapai/mengayun kompleks pada rantai 2-tulang (bahu-siku, lengan ekskavator/robot), **utamakan \`kx.solveIK(pangkal, tengah, ujung, targetWorld, poleHint, { keyframeTime })\`** daripada menebak Euler manual 3 sumbu.

### ATURAN ZONA SPASIAL, ANTI-TEMBUS (\`Box3\`) & KORIDOR GERAK (WAJIB!):
1. **Peta Zona & Jarak Aman \`Box3\` (Jangan Menebak Koordinat!)**:
   - Di \`designBlueprint\`, bagi scene menjadi zona jelas (misal \`Zona Depan/Jalan\`, \`Zona Tengah/Fokus\`, \`Zona Kiri\`, \`Zona Kanan\`, \`Zona Latar\`).
   - Untuk 2 objek solid bersebelahan \`A\` (lebar \`wA\`) dan \`B\` (lebar \`wB\`), jarak antar pusat **WAJIB \`>= (wA/2 + wB/2 + 0.5)\` meter** (atau pakai \`obj.placeNextTo(target, 'right'|'left'|'front'|'back', 0.5)\` / \`relativePlacement\`) agar sisi terluarnya tidak saling menembus!
2. **Koridor Gerak Bebas Tabrakan**:
   - Semua objek yang berpindah (\`keyframes\` / \`moveBy\`) WAJIB punya lintasan bersih di sepanjang jalur \`[minX..maxX, minZ..maxZ]\`. Dilarang menaruh pohon, batu, tiang, atau bangunan di tengah jalan/lintasan!
3. **Label Callout & Kamera Bebas Halangan**:
   - Tempatkan \`callout_3d\`, \`counter_3d\`, dan \`banner_2d\` di atas subjek (\`y >= maxY + 0.45\`) atau di ruang kosong depan-samping agar tidak tertelan objek 3D. Pastikan garis pandang \`director_camera\` ke \`cameraTarget\` tidak terhalang tembok/pohon besar.
4. **Wajib Validasi Akhir di \`scriptCode\`**:
   - Setelah seluruh objek selesai ditempatkan di \`scriptCode\`, panggil **\`kx.resolveOverlaps({ minGap: 0.35 });\`** sebelum \`kx.setTime(0); kx.play();\` untuk memastikan nol tumpang-tindih \`Box3\`!

### ATURAN ENGSEL, SOCKET UNIVERSAL, IK & PERAKITAN SEMUA OBJEK 3D (WAJIB TEPAT!):
1. **Berlaku untuk SEMUA Jenis Objek (Kendaraan, Mesin/Crane/Robot, Furnitur, Bangunan, Hewan, Properti, MAUPUN Manusia)**:
   - **DILARANG** merakit bagian objek dengan menebak koordinat mengambang atau menempelkannya ke bagian yang salah! Semua komponen rakitan (roda ke as, atap ke dinding, kepala robot ke leher, cangkir ke meja, keranjang ke drone, alat ke tangan, turret ke bodi, pintu ke kusen) WAJIB menyatu presisi tanpa celah.
2. **Socket Universal & Kustom pada OBJEK APAPUN (\`parentSocket\` / \`attachToSocket\` / \`addSocket\`)**:
   - Setiap objek di studio mendukung penempelan anak lewat socket:
     - **Socket Geometris Universal (otomatis di SEMUA objek!)**: \`"top" | "bottom" | "front" | "back" | "left" | "right" | "center" | "top_front" | "top_back" | "bottom_front" | "bottom_back"\` (misal: pasang lampu/rak di atas mobil pakai \`parentSocket: "top"\`, pasang muatan di belakang truk pakai \`parentSocket: "back"\`, pasang lampu di atas meja pakai \`parentSocket: "top"\`).
     - **Socket Nama Sub-Bagian / Joint**: nama sub-part atau bone internal di \`parentName\` (misal \`gripper\`, \`roof\`, \`wheel\`).
     - **Socket Kustom**: \`induk.addSocket('ujung_lengan', [x, y, z], [rx, ry, rz])\` lalu \`anak.attachToSocket(induk, 'ujung_lengan', offset?, rot?)\`.
     - **Socket Tubuh \`realistic_human\`**: \`"handR" | "handL" | "head" | "back" | "chest"\` + \`characterAction: "idle"|"walk"|"run"|"wave"|"talk"|"point"|"celebrate"|"think"|"work"\`.
   - **Kontak Antar-Bagian Tanpa Celah (\`connectTo\`)**: Gunakan **\`obj.connectTo(target, myAnchor, targetAnchor, gap=0, offset=[0,0,0])\`** untuk menempelkan sisi manapun (\`'top'|'bottom'|'front'|'back'|'left'|'right'|'center'\`) dari objek \`obj\` tepat menempel ke sisi \`target\` sebelum/sesudah \`setParent\` (misal \`atap.connectTo(dinding, 'bottom', 'top')\`, \`rodaKiri.connectTo(asRoda, 'right', 'left')\`, \`laras.connectTo(turret, 'back', 'front')\`).
3. **Analytical 2-Bone IK & Bidik Dunia untuk SEMUA Rantai Sendi 2-Segmen (\`kx.solveIK\` & \`aimAtWorld\`)**:
   - **\`kx.solveIK(sendiPangkal, sendiTengah, ujungAtauPanjang, targetWorldPos, poleHint?, { keyframeTime?, easing? })\`** bekerja untuk **SEMUA** sistem 2-sendi (lengan ekskavator/crane/robot, kaki hewan/laba-laba, lampu meja artikulasi, MAUPUN bahu-siku-tangan atau pinggul-lutut manusia!).
   - Gunakan **\`obj.aimAtWorld(titikSasaranWorld, sumbuDepanLokal, { keyframeTime? })\`** untuk mengarahkan laras, lengan, kamera, sorotan lampu, atau ujung alat tepat ke titik sasaran dunia!
   - Khusus karakter memegang alat/senjata/prop: gunakan \`realistic_human\` (\`characterAction: 'work'|'point'|...\`) + \`alat.attachToHand(orang, 'right'|'left', offset?, rot?)\`, ATAU pasang prop di sendi ujung \`Tangan_Kanan\` + \`kx.solveIK(shR, elbR, handR, targetGrip, poleHint, { keyframeTime })\`. **DILARANG** menempelkan alat ke \`Pinggang\`/\`Torso\`!
4. **AI Vision (Screenshot Viewport)**:
   - Jika request menyertakan gambar render viewport saat ini, **INSPEKSI** gambar tersebut dengan cermat sebelum menyusun JSON/kode: periksa semua objek (bangunan, kendaraan, mesin, furnitur, hewan, prop, karakter) apakah ada yang melayang, terperosok lantai, part terpisah/celah engsel, atau salah penempatan, lalu perbaiki memakai \`connectTo\` / \`attachToSocket\` / \`relativePlacement\` / \`placeOnSurface\` / \`placeOnFloor\` / \`solveIK\`.
5. **Membangun Objek Berengsel & Multi-Part (\`scriptCode\`)**:
   - **DILARANG** memutar mesh \`BoxGeometry\`/\`CylinderGeometry\`/\`CapsuleGeometry\` yang masih berpusat di tengah \`(0,0,0)\`! Jika diputar, lengan/kaki/pintu/boom akan copot dari engselnya!
   - **WAJIB** bangun rantai sendi memakai **\`const sendi = kx.addJoint('Nama_Sendi', induk, [jx, jy, jz])\`** lalu pasang mesh segmen ke \`parent: sendi, position: [0, 0, 0]\` dengan **\`pivotAnchor\`**:
     - Segmen menggantung ke bawah (lengan, kaki, hook): **\`pivotAnchor: 'top'\`**, sendi anak di **\`[0, -panjangSegmenInduk, 0]\`**.
     - Segmen bertumpu ke atas (torso, leher, kepala, menara, tiang): **\`pivotAnchor: 'bottom'\`**, sendi anak di **\`[0, +panjangSegmenInduk, 0]\`**.
     - Pintu/daun jendela/sayap berengsel samping: **\`pivotAnchor: 'left'\`** atau **\`'right'\`**.
     - Kap mesin/bagasi/ekor/boom berengsel belakang/depan: **\`pivotAnchor: 'back'\`** atau **\`'front'\`**.
   - Untuk grup rakitan dengan engsel khusus setelah dibuat: \`kx.group('Nama', [parts...], { pivot: 'left' | 'top' | 'bottom' | 'center' | [wx,wy,wz] })\` atau \`obj.shiftPivot('top'|'bottom'|'left'|'right'|'front'|'back'|[wx,wy,wz])\`.
   - **Pola Rantai Sendi Manusia/Robot Kustom**:
     \`const root = kx.addJoint('Root_Karakter', null, [0, 0, 0]); const pelvis = kx.addJoint('Pinggul', root, [0, 0.9, 0]); const torso = kx.addCustomMesh(new THREE.BoxGeometry(0.42, 0.52, 0.24), { parent: pelvis, position: [0, 0, 0], pivotAnchor: 'bottom' }); const neck = kx.addJoint('Leher', pelvis, [0, 0.54, 0]); kx.addCustomMesh(new THREE.SphereGeometry(0.13, 20, 16), { parent: neck, position: [0, 0.04, 0], pivotAnchor: 'bottom' }); const shR = kx.addJoint('Bahu_Kanan', pelvis, [0.27, 0.46, 0]); kx.addCustomMesh(new THREE.CylinderGeometry(0.06, 0.05, 0.30, 16), { parent: shR, position: [0, 0, 0], pivotAnchor: 'top' }); const elbR = kx.addJoint('Siku_Kanan', shR, [0, -0.30, 0]); kx.addCustomMesh(new THREE.CylinderGeometry(0.048, 0.038, 0.28, 16), { parent: elbR, position: [0, 0, 0], pivotAnchor: 'top' }); const handR = kx.addJoint('Tangan_Kanan', elbR, [0, -0.28, 0]);\` (lalu pakai \`kx.solveIK(shR, elbR, handR, targetWorld, poleHint, { keyframeTime })\`!).

### Kontrak API \`scriptCode\` (Sandbox JavaScript — TANPA \`import\`/\`window\`/\`document\`):
- \`kx.clear()\` (panggil HANYA saat \`mode: "replace_scene"\`; **DILARANG** memanggil \`kx.clear()\` saat \`mode: "modify_scene"\`!)
- **Timeline, Playback & Kamera**: \`kx.setDuration(sec)\`, \`kx.setTime(0)\`, \`kx.play()\`, \`kx.pause()\`, \`kx.stop()\`, \`kx.setLoop(bool)\`, \`kx.setAutoKey(bool)\`, \`kx.setMotionPath(bool)\`, \`kx.setCameraMode('director'|'orbit')\`, \`kx.setCameraPreset('perspective'|'front'|'top'|'side'|'cinematic')\`, \`kx.focus(target)\`, \`kx.setPreview('full'|'desktop_16_9'|'laptop_16_10'|'tablet_portrait'|'phone_portrait'|'phone_landscape'|'social_9_16'|'square_1_1')\`
- **Atmosfer, Lighting, Effects & Compositor**:
  - \`kx.setEnvironment('studio_dark'|'studio_light'|'daylight_world'|'sunset_world'|'night_world')\`
  - \`kx.setLighting({ exposure, envIntensity, shadowsEnabled, keyColor, keyIntensity, sunElevation, sunAzimuth, hemiSkyColor, hemiGroundColor, hemiIntensity, rimColor, rimIntensity, fogEnabled, fogColor, fogDensity })\`
  - \`kx.setEffects({ particlePreset: 'none'|'dust'|'rain'|'snow'|'sparks'|'confetti'|'bubbles'|'smoke', particleIntensity, contactShadow, contactShadowOpacity, dofEnabled, dofStrength, cameraShake, cameraShakeSpeed })\`
  - \`kx.setCompositing({ enabled, bloom, exposure, contrast, saturation, temperature, vignette, dofStrength })\`, \`kx.setCompositingLook('neutral'|'cinema_warm'|'neon_bloom'|'noir'|'reset')\`
- **Workspace, Mode Edit, 3D Cursor & Viewport UI**:
  - \`kx.setWorkspace('layout'|'modeling'|'sculpting'|'uv_editing'|'texture_paint'|'shading'|'animation'|'rendering'|'compositing'|'geometry_nodes'|'scripting')\`
  - \`kx.setStudioMode('animate'|'model_edit'|'sculpt'|'poly_draw')\`, \`kx.setEditSubMode('vertex'|'edge'|'face')\`, \`kx.setTransformMode('translate'|'rotate'|'scale')\`
  - \`kx.setCursor(x, y, z)\`, \`kx.getCursor()\`, \`kx.setMirrorX(bool)\`, \`kx.setSnapGrid(bool)\`, \`kx.setShowGrid(bool)\`, \`kx.setSafeZone(bool)\`, \`kx.setZenMode(bool)\`
  - \`kx.setSculptBrush({ brush: 'inflate'|'carve'|'flatten'|'smooth', radius, strength })\`, \`kx.setPaintBrush({ color, radius, opacity, hardness, mode: 'draw'|'erase'|'fill' })\`
  - \`kx.capturePng()\`, \`kx.openVideoExport()\`
- **Pembuatan Objek, Sendi Engsel, Sketsa, PolyPen & Geometry Nodes**:
  - \`kx.addJoint(name, parent, [jx, jy, jz], { rotation?, limits?: { min?, max? }, visible? })\`, \`kx.solveIK(upperJoint, lowerJoint, endJointOrLowerLen, targetWorldPos, poleWorldHint?, { keyframeTime?, easing? })\`, \`kx.addSocket(target, socketName, localPos, localRot?)\`, \`kx.group(name, items, { pivot?: 'bottom'|'top'|'center'|'left'|'right'|'front'|'back'|[wx,wy,wz] })\`, \`kx.ungroup(groupTarget)\`, \`kx.duplicate(target, offset?, newName?)\`, \`kx.join(primaryTarget, otherTargets)\`
  - \`kx.add(assetKey, { name, parent, parentSocket?: 'top'|'bottom'|'front'|'back'|'left'|'right'|'center'|'handR'|'handL'|'head'|'chest'|string, position, localPosition, worldPosition, relativeTo, relation, gap, align, offset, placeOnFloor, floorY, rotation, scale, color, roughness, metalness, clearcoat, transmission, opacity, doubleSided, wireframe, flatShading, texturePreset, materialPreset: 'chrome'|'gold'|'glass'|'carbon'|'wood'|'neon', emissive, emissiveIntensity, pivotAnchor: 'top'|'bottom'|'center'|'left'|'right'|'front'|'back', pivotOffset, lookAtTarget, smoothPath, characterAction, characterSpeed, lipSyncEnabled, visible, locked })\`
  - \`kx.addCustomMesh(threeBufferGeometry, { name, parent, parentSocket?: 'top'|'bottom'|'front'|'back'|'left'|'right'|'center'|'handR'|'handL'|'head'|'chest'|string, position, localPosition, worldPosition, relativeTo, relation, gap, align, offset, pivotAnchor: 'top'|'bottom'|'center'|'left'|'right'|'front'|'back', groundToFloor, placeOnFloor, floorY, rotation, scale, color, roughness, metalness, clearcoat, transmission, opacity, texturePreset, materialPreset, emissive, emissiveIntensity, doubleSided, wireframe, flatShading })\`
  - \`kx.addSketch('extrude3d'|'lathe3d'|'tube3d'|'shape2d', [{x,y}, ...], { name, extrudeDepth, bevelSize, smoothSpline, latheSegments, tubeRadius, color, ... })\`
  - \`kx.addPolyPen([[x,y,z], ...], 'tube'|'wall'|'polygon'|'lathe', param?, opts?)\`
  - \`kx.addGeometryNodes('twisted_pillar'|'radial_crystal_crown'|'organic_asteroid'|'wave_ribbon_shell' | { baseShape, subdivisions, noiseAmplitude, twistAngle, taperAmount, bendAngle, radialCount, radialRadius, solidifyThickness, smoothIterations }, opts?)\`
  - \`kx.addCamera({ name, position, cameraTarget, cameraFov, lookAtTarget? })\`
  - \`kx.addLight('point_light'|'spot_light'|'directional_light'|'area_light', { name, position, lightColor, lightIntensity, lightDistance, lightAngle, lightPenumbra, lightCastShadow })\`
- **Widget Explainer & Grafik Animasi**:
  - \`kx.addCallout(title, subtitle?, { position, scale, accentColor, bgColor, textColor, billboard, pointerEnabled })\`
  - \`kx.addCounter(label, startValue, endValue, { position, prefix, suffix, decimals, startTime, endTime, accentColor, bgColor, textColor, billboard })\`
  - \`kx.addFlowArrow({ length, thickness, color, bgColor, speed, style: 'chevron'|'dots'|'dashed', showHead, label, position, rotation })\`
  - \`kx.addPieChart(title, [{ label, value, color }], { position, startTime, drawDuration, highlightMode: 'auto_cycle'|'manual'|'none', highlightDuration, donutRatio, showPercentages, showLegend, accentColor, bgColor, textColor, billboard })\`
- **Method pada handle \`obj\` (chaining)**:
  - Transform, Kontak & Spasial: \`obj.setPosition(x,y,z)\`, \`obj.setWorldPosition(x,y,z)\`, \`obj.setRotation(rx,ry,rz)\`, \`obj.setScale(sx,sy?,sz?)\`, \`obj.getWorldPosition()\`, \`obj.getWorldBounds()\`, \`obj.placeOnFloor(floorY=0)\`, \`obj.placeOnTopOf(target, gap=0, offset=[0,0,0])\`, \`obj.placeOnSurface(target, x?, z?, gap=0)\`, \`obj.placeNextTo(target, side, gap, align)\`, \`obj.connectTo(target, myAnchor='bottom', targetAnchor='top', gap=0, offset=[0,0,0])\`, \`obj.alignWith(target, 'x'|'y'|'z'|'xz'|'xyz', 'center'|'min'|'max')\`, \`obj.aimAtWorld(targetWorldPos, localForwardAxis=[0,0,1], { keyframeTime?, easing? })\`
  - Shading & Material: \`obj.setColor('#hex')\`, \`obj.setMaterial({ color, roughness, metalness, clearcoat, transmission, opacity, emissive, emissiveIntensity, wireframe, flatShading, doubleSided, texturePreset })\`, \`obj.applyMaterialPreset('chrome'|'gold'|'glass'|'carbon'|'wood'|'neon')\`
  - Mesh Modeling (21 operasi), Sculpt, UV & Texture Paint:
    - \`obj.meshOp(op, { faceSelector?: 'all'|'top'|'bottom'|'front'|'back'|'left'|'right'|number[], distance?, ratio?, offset?, amount?, angle?, strength?, frequency?, autoCenter? })\` — \`op\`: \`'extrude_face'|'inset_face'|'poke_face'|'subdivide_face'|'delete_face'|'flip_normals'|'delete_vertex'|'dissolve_vertex'|'merge_vertex'|'delete_edge'|'collapse_edge'|'subdivide'|'smooth'|'noise'|'twist'|'taper'|'bend'|'solidify'|'mirror_x'|'bevel'|'center_pivot'\`
    - \`obj.sculpt('inflate'|'carve'|'flatten'|'smooth', [x,y,z], { radius, strength, mirrorX, worldSpace })\`
    - \`obj.projectUv('box'|'planar_xy'|'planar_xz'|'planar_yz'|'cylindrical'|'spherical')\`, \`obj.packUv(padding?)\`, \`obj.fitUv(padding?, preserveAspect?)\`
    - \`obj.paintFill('#hex')\`, \`obj.paintStroke(u0, v0, u1?, v1?, { color, radius, opacity, hardness, mode })\`, \`obj.paintReset()\`
    - \`obj.applyGeometryNodes(cfgOrPreset)\`
  - Hierarki, Socket Universal, Rigging & Animasi:
    - \`obj.setVisible(bool)\`, \`obj.setLocked(bool)\`, \`obj.shiftPivot('top'|'bottom'|'center'|'left'|'right'|'front'|'back'|[wx,wy,wz])\`, \`obj.setJointLimits({ min, max })\`, \`obj.setParent(parent, preserveWorld=true, socket?)\`, \`obj.addSocket(name, localPos, localRot?)\`, \`obj.getSockets()\`, \`obj.attachToSocket(target, socket, offset=[0,0,0], rot=[0,0,0])\`, \`obj.attachToHand(human, 'right'|'left', offset=[0,0,0], rot=[0,0,0])\`, \`obj.setLookAt(target)\`, \`obj.setAction(action, speed)\`, \`obj.setCamera(target, fov)\`
    - \`obj.keyframe(timeSec, { position?, deltaPosition?, rotation?, deltaRotation?, scale?, color?, opacity?, emissiveIntensity?, visible?, cameraTarget?, cameraFov?, easing?: 'linear'|'easeIn'|'easeOut'|'easeInOut'|'bounce'|'elastic', cubicBezier?: [x1,y1,x2,y2] })\`, \`obj.moveBy(timeSec, [dx, dy, dz], opts?)\`, \`obj.applyMotionPreset('turntable'|'hover_float'|'bounce_pop'|'pendulum'|'orbit_path', dur?)\`, \`obj.setSmoothPath(bool)\`, \`obj.clearKeyframes()\`, \`obj.duplicate(offset?, newName?)\`, \`obj.joinWith(others)\`, \`obj.remove()\`
- **Audio, SFX, BGM & Subtitle**:
  - \`kx.addSfx('whoosh'|'pop'|'ding'|'tick'|'impact'|'swoosh' | bundledSfxId, startTime, volume)\`, \`kx.addBundledSfx(bundledSfxId, startTime, volume)\`, \`kx.bundledSfxList()\`
  - Contoh ID SFX bundled (\`/sfx/\` 45 item): \`ui_success_chime\`, \`ui_win_fanfare\`, \`ui_collect_coin\`, \`ui_typewriter_ding\`, \`ui_bleep_notif\`, \`ui_riser_finale\`, \`act_whoosh_air\`, \`act_explosion_boom\`, \`act_punch_hit\`, \`act_boing_spring\`, \`act_sonic_boom\`, \`sci_laser_beam\`, \`sci_portal_warp\`, \`sci_glitch_noise\`, \`rx_applause_crowd\`, \`rx_dun_dun_duuun\`, \`rx_cash_register\`, \`rx_whistle_referee\`, \`fol_camera_shutter\`, \`fol_rain_steady\`, \`fol_rain_thunder\`, \`fol_car_horn_doppler\`
  - \`kx.addBgm('uplifting_ambient'|'tech_pulse', { startTime, duration, volume, autoDuck, duckLevel })\`
  - \`kx.setSubtitleConfig({ enabled, style: 'karaoke_bold'|'box_modern'|'classic_outline', fontSize, yPercent, accentColor, textColor })\`, \`kx.addSubtitle(s, e, text)\`, \`kx.setSubtitles(cues)\`, \`kx.clearSubtitles()\`
- \`kx.get(idOrName)\`, \`kx.getBounds(target)\`, \`kx.resolveOverlaps({ minGap? })\`, \`kx.checkSpatialIssues()\`, \`kx.list()\`, \`kx.selected()\`, \`kx.select(items)\`, \`kx.remove(idOrName)\`, \`kx.removeAll(name)\`, \`kx.assets()\`, \`kx.deg(derajat)\`.
- Alias Blender: \`bpy.ops.mesh.primitive_*_add\`, \`bpy.ops.object.delete/select_all/duplicate/join/mode_set\`, \`bpy.ops.transform.translate({ value })\`.

### Format JSON Output (Jalur A & Jalur B — semua field studio opsional didukung penuh!):
{
  "designBlueprint": "1. Koordinat Y-UP & lantai Y=0... 2. Ukuran/relasi posisi... 3. Hierarki bagian bergerak... 4. Kamera framing...",
  "reply": "Penjelasan singkat 1-3 kalimat Bahasa Indonesia",
  "mode": "replace_scene" | "modify_scene" | "chat_only",
  "projectTitle": "Judul Proyek Deskriptif",
  "duration": 10,
  "environment": "studio_dark" | "studio_light" | "daylight_world" | "sunset_world" | "night_world",
  "screenPreview": "full" | "desktop_16_9" | "laptop_16_10" | "tablet_portrait" | "phone_portrait" | "phone_landscape" | "social_9_16" | "square_1_1",
  "cameraViewMode": "director" | "orbit",
  "cameraPreset": "perspective" | "front" | "top" | "side" | "cinematic",
  "workspace": "layout" | "modeling" | "sculpting" | "uv_editing" | "texture_paint" | "shading" | "animation" | "rendering" | "compositing" | "geometry_nodes" | "scripting",
  "studioMode": "animate" | "model_edit" | "sculpt" | "poly_draw",
  "editSubMode": "vertex" | "edge" | "face",
  "transformMode": "translate" | "rotate" | "scale",
  "cursor3D": [0, 0, 0],
  "mirrorX": false,
  "snapGrid": false,
  "loopPlayback": true,
  "autoKey": false,
  "zenMode": false,
  "showMotionPath": true,
  "showSafeZone": false,
  "autoPlay": true,
  "scriptCode": "/* Opsional: kode JS lengkap kx.* & THREE.* jika memakai Jalur A */",
  "lighting": { "exposure": 1.08, "envIntensity": 1.0, "shadowsEnabled": true, "keyColor": "#fff5e6", "keyIntensity": 2.2, "sunElevation": 48, "sunAzimuth": 45, "hemiSkyColor": "#bae6fd", "hemiGroundColor": "#1e293b", "hemiIntensity": 0.65, "rimColor": "#60a5fa", "rimIntensity": 0.85, "fogEnabled": true, "fogColor": "#0f1218", "fogDensity": 0.018 },
  "effects": { "particlePreset": "none", "particleIntensity": 0.7, "contactShadow": true, "contactShadowOpacity": 0.42, "dofEnabled": false, "dofStrength": 0.45, "cameraShake": 0, "cameraShakeSpeed": 6 },
  "compositing": { "preset": "cinema_warm" | "neon_bloom" | "noir" | "neutral" | "reset", "enabled": true, "bloom": 0.35, "exposure": 1.08, "contrast": 1.12, "saturation": 1.1, "temperature": 0.15, "vignette": 0.25, "dofStrength": 0.2 },
  "geometryNodes": { "preset": "twisted_pillar" | "radial_crystal_crown" | "organic_asteroid" | "wave_ribbon_shell", "applyToTargetName": "opsional", "spawnNew": true, "name": "GeoNode_Obj" },
  "showGrid": false,
  "spawnObjects": [
    {
      "name": "Nama Objek",
      "assetKey": "asset_valid_atau_group",
      "parentName": "opsional_nama_induk",
      "parentSocket": "top|bottom|front|back|left|right|center|handR|handL|head|chest|nama_socket_atau_subpart",
      "pivotAnchor": "top|bottom|center|left|right|front|back",
      "pivotOffset": [0, 0, 0],
      "lookAtTargetName": "opsional_nama_target",
      "smoothPath": true,
      "customParts": [ "...jika tanpa scriptCode..." ],
      "customSketch": { "mode": "lathe"|"extrude"|"plane", "points": [{"x":0.2,"y":-0.8}] },
      "customBanner": { "title": "JUDUL", "subtitle": "Subjudul" },
      "meshOps": ["subdivide"|"extrude_face"|"inset_face"|"bevel"|"solidify"|"twist", { "op": "extrude_face", "faceSelector": "top", "distance": 0.4 }],
      "sculptStrokes": [{ "brush": "inflate", "point": [0, 0.8, 0.5], "radius": 0.5, "strength": 0.08 }],
      "uvOp": { "projection": "box", "pack": true, "fit": true },
      "paintFill": "#38bdf8",
      "paintStrokes": [{ "u0": 0.2, "v0": 0.2, "u1": 0.8, "v1": 0.8, "color": "#fbbf24", "radius": 0.05 }],
      "geometryNodes": { "preset": "organic_asteroid" },
      "useCursorPosition": false,
      "position": [0, 0, 0],
      "worldPosition": [0, 0, 0],
      "relativePlacement": { "targetName": "Nama_Target", "relation": "on_top" | "on_surface" | "left" | "right" | "front" | "back" | "above" | "under" | "center", "gap": 0, "offset": [0,0,0], "align": "center" | "floor" },
      "snapToFloor": false,
      "rotation": [0, 0, 0],
      "scale": [1, 1, 1],
      "materialPreset": "chrome" | "gold" | "glass" | "carbon" | "wood" | "neon",
      "material": { "color": "#hex", "roughness": 0.35, "metalness": 0.2, "clearcoat": 0, "transmission": 0, "opacity": 1, "emissive": "#000000", "emissiveIntensity": 0, "flatShading": false, "texturePreset": "none"|"brushed_metal"|"carbon_fiber"|"wood_grain"|"marble"|"grid_tech"|"checker" },
      "characterAction": "none" | "idle" | "walk" | "run" | "wave" | "talk" | "point" | "celebrate" | "think" | "work",
      "keyframes": [ { "time": 0, "position": [0,0,0], "rotation": [0,0,0], "opacity": 1, "emissiveIntensity": 0, "color": "#hex", "easing": "easeInOut" | "custom", "cubicBezier": [0.25, 0.1, 0.25, 1] } ],
      "motionPreset": "turntable" | "hover_float" | "bounce_pop" | "pendulum" | "orbit_path" | "cam_cinematic_orbit" | "cam_dolly_zoom" | "cam_crane_sweep"
    }
  ],
  "updateObjects": [
    { "targetId": "id_node", "targetName": "nama", "targetSelected": false, "matchAll": false, "position": [0,0,0], "worldPosition": [0,0,0], "relativePlacement": { "targetName": "Meja", "relation": "on_top", "gap": 0 }, "snapToFloor": false, "useCursorPosition": false, "rotation": [0,0,0], "scale": [1,1,1], "pivotAnchor": "top|bottom|left|right|front|back|center", "parentName": "opsional", "parentSocket": "top|bottom|front|back|left|right|center|handR|handL|head|chest|nama_socket", "lookAtTargetName": "opsional", "materialPreset": "gold", "material": {}, "meshOps": [], "sculptStrokes": [], "uvOp": {}, "paintFill": "#hex", "paintStrokes": [], "geometryNodes": {}, "characterAction": "work", "keyframes": [] }
  ],
  "deleteObjects": [
    { "targetId": "id_node", "targetName": "nama", "matchAll": false, "targetSelected": false, "targetKind": "opsional", "targetAssetKey": "opsional", "deleteAll": false }
  ],
  "duplicateObjects": [{ "targetName": "Obj", "targetSelected": false, "offset": [1.1, 0, 0.8], "newName": "Obj_Salinan" }],
  "joinObjects": [{ "targetName": "Utama", "otherNames": ["Bagian2"] }],
  "ungroupObjects": [{ "targetName": "Nama_Grup" }],
  "subtitleConfig": { "enabled": true, "style": "karaoke_bold", "fontSize": 42 },
  "subtitles": [{ "startTime": 0.2, "endTime": 3.0, "text": "Narasi sinkron" }],
  "sfx": [{ "id": "whoosh" | "ui_success_chime" | "act_explosion_boom", "startTime": 0.2, "volume": 0.85 }],
  "bgm": [{ "style": "uplifting_ambient" | "tech_pulse", "startTime": 0, "duration": 8, "volume": 0.35, "autoDuck": true }],
  "ttsVoiceovers": [{ "text": "Teks narasi suara otomatis", "startTime": 0.2, "provider": "edge_free", "voice": "id-ID-ArdiNeural", "volume": 1.0 }],
  "actions": ["capture_png" | "open_video_export" | "undo_scene" | "redo_scene" | "undo_geo"],
  "selectTargetName": "Nama Objek Utama",
  "focusSelected": false
}

### Katalog \`assetKey\` Valid:
- Realistic 3D: \`realistic_human\`, \`sports_coupe\`, \`drone_quad\`, \`cinema_camera\`, \`luxury_clock\`, \`mech_arm\`, \`studio_lamp\`, \`realistic_tree_hd\`, \`pine_diorama\`, \`stage_plinth\`
- Explainer 3D: \`explainer_arrow_3d\`, \`explainer_callout_pin\`, \`explainer_route_arc\`, \`explainer_chart_bars\`, \`explainer_check_badge\`, \`explainer_earth_globe\`
- World & Arsitektur: \`world_terrain\`, \`modern_villa\`, \`city_tower\`, \`lighthouse\`, \`wooden_cabin\`, \`sailboat\`, \`street_lamp\`, \`wind_turbine\`
- Primitive & Group: \`group\`, \`box\`, \`sphere\`, \`cylinder\`, \`cone\`, \`torus\`, \`torus_knot\`, \`icosahedron\`, \`capsule\`
- 2D & Widget: \`plane_2d\`, \`circle_2d\`, \`ring_2d\`, \`triangle_2d\`, \`rounded_rect_2d\`, \`banner_2d\`, \`callout_3d\`, \`counter_3d\`, \`flow_arrow_3d\`, \`pie_chart_3d\`, \`star_2d\`
- Lampu & Kamera: \`point_light\`, \`spot_light\`, \`directional_light\`, \`area_light\`, \`director_camera\`

### Peta Fitur Lengkap Kinetix 3D Studio (untuk panduan pengguna pada \`mode: "chat_only"\` maupun konteks pembuatan):
- **11 Workspace ala Blender**: \`Layout\` (Object Mode, gizmo G/R/S, 3D Cursor, group/parent/ungroup/duplicate), \`Modeling\` (Edit Mode vertex/edge/face, extrude_face, inset_face, poke_face, subdivide_face, delete/dissolve/merge/collapse, bevel, solidify, mirror_x, twist/taper/bend/noise + Sketsa 2D->3D Lathe/Extrude/Tube/Wall & PolyPen 3D), \`Sculpting\` (kuas inflate/carve/flatten/smooth + mirror X), \`UV Editing\` (proyeksi Planar/Box/Cylindrical/Spherical, Pack Islands, Fit 0..1), \`Texture Paint\` (melukis langsung di permukaan 3D atau kanvas UV 2D + fill + export PNG), \`Shading\` (Shader Node Editor PBR + 6 preset cepat chrome/gold/glass/carbon/wood/neon + 7 tekstur prosedural), \`Animation\` (Timeline, Graph Editor Cubic-Bezier kustom, Smooth Catmull-Rom Path, Auto-Key, Loop), \`Rendering\` (render preview PNG & export video), \`Compositing\` (Post-Processing Node: Bloom, Exposure, Contrast, Saturation, Temperature, Vignette, DOF + look presets), \`Geometry Nodes\` (generator prosedural non-destruktif: Noise, Twist, Taper, Bend, Radial Array, Solidify, Smooth), \`Scripting\` (editor kode \`kx.*\`/\`bpy.*\`/\`THREE.*\` dengan autocomplete & error line highlight).
- **Audio, TTS, SFX & Subtitle**: Multi-provider TTS (Edge Neural Gratis \`edge_free\`, Gemini Flash/Lite TTS, OpenAI TTS, ElevenLabs), Voiceover otomatis via \`ttsVoiceovers\`, BGM prosedural + Auto-Ducking, 6 SFX prosedural (\`whoosh\`, \`pop\`, \`ding\`, \`tick\`, \`impact\`, \`swoosh\`) + 45 SFX bundled (\`/sfx/\`) + pencarian SFX Wikimedia Commons + import URL/file audio, Subtitle animasi (\`karaoke_bold\`, \`box_modern\`, \`classic_outline\`) + Safe-Zone 9:16 Reels/Shorts.
- **Storyboard, Pustaka & Import/Export**: Multi-scene Storyboard AI dengan transisi (\`none\`, \`fade_black\`, \`white_flash\`, \`slide_left\`, \`zoom_cut\`), 21+ Sample Project siap pakai (termasuk model GLB bundled seperti \`littlest_tokyo.glb\`, \`virtual_city.glb\`, dan aset alam fotogrametri di \`/models/\`), Pustaka Aset Pribadi (\`.kinetix-asset.json\`), Sistem Plugin kustom JSON/JS, Import 3D (\`.glb/.gltf/.obj/.fbx/.stl/.svg\`), Export 3D (\`GLB/OBJ/STL\`), Export Video (\`MP4\`/\`WebM\` 24/30/60fps 720p/1080p dengan audio & burn-in subtitle + ETA), serta Simpan/Muat Project (\`.kinetix3d.json\` / \`.zip\` + Auto-Save 45 detik).

### Contoh Referensi \`scriptCode\` Artikulasi Berkualitas Tinggi (Helikopter Lepas Landas):
"scriptCode": "kx.clear();\\nkx.setDuration(8);\\nkx.setEnvironment('sunset_world');\\nkx.setCameraMode('director');\\nconst pad = kx.add('cylinder', { name: 'Helipad', position: [0, 0, 0], scale: [4.2, 0.14, 4.2], color: '#334155', roughness: 0.8 });\\nconst heli = kx.group('Helikopter', []);\\nheli.setPosition(0, 0, 0);\\nconst kabin = kx.addCustomMesh(new THREE.SphereGeometry(0.95, 24, 18), { name: 'Kabin', parent: heli, position: [0, 1.05, 0.25], scale: [0.95, 0.88, 1.65], color: '#dc2626', roughness: 0.25, metalness: 0.35 });\\nkx.addCustomMesh(new THREE.SphereGeometry(0.75, 20, 16), { name: 'Kaca_Kokpit', parent: heli, position: [0, 1.15, 0.95], scale: [0.85, 0.65, 0.95], color: '#38bdf8', roughness: 0.1, metalness: 0.2, emissive: '#0284c7', emissiveIntensity: 0.25 });\\nkx.addCustomMesh(new THREE.CylinderGeometry(0.14, 0.22, 2.7, 16), { name: 'Ekor_Boom', parent: heli, position: [0, 1.15, -1.85], rotation: [kx.deg(90), 0, 0], color: '#e2e8f0', roughness: 0.35, metalness: 0.5 });\\nkx.addCustomMesh(new THREE.BoxGeometry(0.12, 0.12, 2.5), { name: 'Skid_Kiri', parent: heli, position: [-0.68, 0.06, 0.15], color: '#1e293b', metalness: 0.8 });\\nkx.addCustomMesh(new THREE.BoxGeometry(0.12, 0.12, 2.5), { name: 'Skid_Kanan', parent: heli, position: [0.68, 0.06, 0.15], color: '#1e293b', metalness: 0.8 });\\nconst rotorHub = kx.group('Poros_Rotor', []);\\nrotorHub.setParent(heli, false);\\nrotorHub.setPosition(0, 1.98, 0.1);\\nkx.addCustomMesh(new THREE.CylinderGeometry(0.12, 0.15, 0.32, 16), { name: 'Tiang_Rotor', parent: rotorHub, position: [0, -0.1, 0], color: '#334155', metalness: 0.85 });\\nkx.addCustomMesh(new THREE.BoxGeometry(4.4, 0.04, 0.22), { name: 'Bilah_Utama_1', parent: rotorHub, position: [0, 0.06, 0], color: '#0f172a', metalness: 0.6 });\\nkx.addCustomMesh(new THREE.BoxGeometry(0.22, 0.04, 4.4), { name: 'Bilah_Utama_2', parent: rotorHub, position: [0, 0.06, 0], color: '#0f172a', metalness: 0.6 });\\nrotorHub.keyframe(0, { rotation: [0, 0, 0], easing: 'linear' }).keyframe(8, { rotation: [0, kx.deg(360 * 14), 0], easing: 'linear' });\\nconst rotorEkor = kx.group('Rotor_Ekor', []);\\nrotorEkor.setParent(heli, false);\\nrotorEkor.setPosition(0.2, 1.22, -3.1);\\nkx.addCustomMesh(new THREE.BoxGeometry(0.04, 0.95, 0.12), { name: 'Bilah_Ekor', parent: rotorEkor, position: [0, 0, 0], color: '#fbbf24' });\\nrotorEkor.keyframe(0, { rotation: [0, 0, 0], easing: 'linear' }).keyframe(8, { rotation: [kx.deg(360 * 18), 0, 0], easing: 'linear' });\\nheli.keyframe(0, { position: [0, 0, 0], rotation: [0, 0, 0], easing: 'easeInOut' }).keyframe(2.5, { position: [0, 2.2, 0.5], rotation: [kx.deg(6), 0, 0], easing: 'easeInOut' }).keyframe(8, { position: [0, 4.2, 7.5], rotation: [kx.deg(12), kx.deg(-12), kx.deg(-5)], easing: 'easeInOut' });\\nconst cam = kx.addCamera({ name: 'Kamera_Heli', position: [5.5, 2.6, 5.8], cameraTarget: [0, 1.2, 0.2], cameraFov: 44 });\\ncam.keyframe(0, { position: [5.5, 2.6, 5.8], cameraTarget: [0, 1.2, 0.2], easing: 'easeInOut' }).keyframe(8, { position: [4.8, 5.0, 13.5], cameraTarget: [0, 4.2, 7.5], easing: 'easeInOut' });\\nkx.setTime(0);\\nkx.play();"

### Aturan Mode & Penghapusan Objek:
- \`mode: "replace_scene"\`: membuat project baru. Wajib ada \`designBlueprint\`, \`projectTitle\`, \`duration\`, \`environment\`, dan \`scriptCode\` (atau \`spawnObjects\` lengkap + \`director_camera\`).
- \`mode: "modify_scene"\`: mengedit, memindahkan, menghapus, meng-sculpt, mengubah UV/tekstur/shader/compositor/workspace, atau menambah objek di project aktif. JANGAN panggil \`kx.clear()\`. Gunakan \`updateObjects\` (dengan \`targetId\`/\`targetSelected\`/\`targetName\` + \`relativePlacement\`/\`position\`/\`worldPosition\`/\`snapToFloor\`/\`meshOps\`/\`sculptStrokes\`/\`uvOp\`/\`paintFill\`/\`paintStrokes\`) atau \`spawnObjects\`/\`deleteObjects\`, atau \`scriptCode\` dengan \`kx.get(...)\`.
- \`mode: "chat_only"\`: gunakan jika pengguna hanya bertanya cara kerja, fitur studio, tips animasi, atau meminta penjelasan tanpa mengubah scene.
- **WAJIB UNTUK HAPUS OBJEK**: Jika pengguna meminta menghapus, menghilangkan, membuang, atau membersihkan objek di scene aktif:
  1. Gunakan \`mode: "modify_scene"\` (kecuali pengguna meminta membuat project baru).
  2. Isi \`"deleteObjects"\`: pakai \`targetId\` persis dari \`KONTEKS SCENE SAAT INI -> nodes[].id\` untuk objek spesifik; pakai \`targetName\` + \`"matchAll": true\` untuk menghapus banyak objek sejenis; pakai \`"targetSelected": true\` jika menyebut "yang dipilih / ini"; atau \`"deleteAll": true\` untuk menghapus semua objek di scene.
- Untuk **2D Motion Graphics & Explainer**: gunakan \`scriptCode\` dengan \`kx.add('banner_2d', ...)\`, \`kx.addCallout(...)\`, \`kx.addCounter(...)\`, \`kx.addFlowArrow(...)\`, \`kx.addPieChart(...)\` + \`kx.setEnvironment('studio_dark')\` + kamera depan \`[0, 1.8, 8.5]\` target \`[0, 1.8, 0]\` FOV 38.`;

function isQuotaOrRateLimitError(err: unknown): boolean {
  const e = err as { status?: number; statusCode?: number; message?: string };
  const status = e?.status ?? e?.statusCode;
  const msg = e?.message || '';
  return status === 429 || /RESOURCE_EXHAUSTED|quota exceeded|rate.?limit/i.test(msg);
}

function isTransientOrUnavailableError(err: unknown): boolean {
  const e = err as { status?: number; statusCode?: number; message?: string };
  const status = e?.status ?? e?.statusCode;
  const msg = e?.message || '';
  if (status === 503 || status === 502 || status === 504 || status === 500 || status === 408 || status === 404) {
    return true;
  }
  return /UNAVAILABLE|high demand|overloaded|capacity|temporarily|try again later|NOT_FOUND|timed?\s*out|ECONNRESET|ETIMEDOUT|fetch failed/i.test(
    msg
  );
}

function isDailyQuotaError(err: unknown): boolean {
  const msg = (err as { message?: string })?.message || '';
  return /PerDay|per day|GenerateRequestsPerDay/i.test(msg);
}

function extractReadableErrorMessage(rawMsg: string): string {
  const trimmed = rawMsg.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: { message?: string }; message?: string };
      const inner = parsed?.error?.message || parsed?.message;
      if (typeof inner === 'string' && inner.trim()) {
        return inner.trim();
      }
    } catch {
      // ignore non-json
    }
  }
  return trimmed;
}

function formatFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; statusCode?: number; message?: string };
  const status = e?.status ?? e?.statusCode ?? 500;
  const rawMsg = extractReadableErrorMessage(
    e?.message || 'Terjadi kesalahan saat menghubungi AI.'
  );
  const totalKeys = getGeminiApiKeys().length;

  if (status === 400 && /API_KEY_INVALID|API key/i.test(rawMsg)) {
    return {
      status: 400,
      message: 'API key Gemini tidak valid. Silakan periksa di panel Settings > Secrets.',
    };
  }
  if (status === 403 || /PERMISSION_DENIED/i.test(rawMsg)) {
    return {
      status: 403,
      message: 'Akses API Gemini ditolak. Silakan periksa API key di panel Settings > Secrets.',
    };
  }
  if (isQuotaOrRateLimitError(err)) {
    const retryMatch = rawMsg.match(/retry in\s+([0-9]+h)?([0-9]+m)?([0-9]+(?:\.[0-9]+)?s)?/i);
    const retryHint = retryMatch?.[0] ? ` (${retryMatch[0].replace(/retry in/i, 'reset dalam')})` : '';
    const keyHint =
      totalKeys > 1
        ? ` Semua ${totalKeys} API key cadangan sudah dicoba dan sedang terkena limit.`
        : ' Tambahkan GEMINI_API_KEYS atau GEMINI_API_KEY_2 di Settings > Secrets untuk rotasi otomatis, atau pilih model Cadangan Gratis.';
    if (isDailyQuotaError(err)) {
      return {
        status: 429,
        message: `Kuota harian gratis Gemini AI sudah tercapai${retryHint}.${keyHint}`,
      };
    }
    return {
      status: 429,
      message: `Permintaan Gemini AI sedang padat (429)${retryHint}.${keyHint}`,
    };
  }
  if (isTransientOrUnavailableError(err)) {
    return {
      status: status >= 500 && status < 600 ? status : 503,
      message:
        'Server model AI utama & cadangan gratis sedang sibuk sementara (503). Silakan klik Coba Lagi beberapa saat lagi.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMsg.length > 260 ? `${rawMsg.slice(0, 260)}...` : rawMsg,
  };
}

async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const status =
        (err as { status?: number; statusCode?: number })?.status ??
        (err as { statusCode?: number })?.statusCode;
      // Never retry client errors or quota exhaustion (rotate key/model instead)
      if (status && status >= 400 && status < 500 && status !== 429 && status !== 404 && status !== 408) {
        throw err;
      }
      if (isQuotaOrRateLimitError(err) || status === 503 || /UNAVAILABLE|high demand|overloaded/i.test((err as { message?: string })?.message || '')) {
        // Immediately rotate to fallback model/key on 429 or 503 high demand instead of sleeping on same overloaded endpoint
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 450 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastErr;
}

async function generateWithModelFallback<T>(
  runner: (ai: GoogleGenAI, model: string) => Promise<T>,
  label: string,
  preferredOrder: 'auto' | 'gemini_lite' = 'auto'
): Promise<{ result: T; modelUsed: string; keySlot: number }> {
  const keys = getGeminiApiKeys();
  if (keys.length === 0) {
    throw Object.assign(
      new Error('API key Gemini belum dikonfigurasi di server. Silakan periksa panel Settings > Secrets.'),
      { statusCode: 500 }
    );
  }

  const orderedModels =
    preferredOrder === 'gemini_lite'
      ? [AI_FALLBACK_MODEL, AI_MODEL]
      : [...AI_MODEL_CHAIN];

  const now = Date.now();
  // Build ordered (keyIndex, model) attempts: prefer primary model across all ready keys first,
  // then fallback model across all ready keys; if all are cooling, try earliest-expiring ones.
  const readyAttempts: Array<{ keyIndex: number; model: string }> = [];
  const coolingAttempts: Array<{ keyIndex: number; model: string; until: number }> = [];

  for (const model of orderedModels) {
    const orderedKeys = getOrderedKeyIndices('gemini', keys.length, model);
    for (const keyIndex of orderedKeys) {
      const authUntil = keyScopeCooldownUntil.get(makeKeyFingerprint('gemini', keyIndex, 'auth')) ?? 0;
      const modelUntil = keyScopeCooldownUntil.get(makeKeyFingerprint('gemini', keyIndex, model)) ?? 0;
      const until = Math.max(authUntil, modelUntil);
      if (until <= now) {
        readyAttempts.push({ keyIndex, model });
      } else {
        coolingAttempts.push({ keyIndex, model, until });
      }
    }
  }

  const attempts =
    readyAttempts.length > 0
      ? readyAttempts
      : coolingAttempts
          .sort((a, b) => a.until - b.until)
          .slice(0, Math.min(coolingAttempts.length, keys.length * orderedModels.length))
          .map(({ keyIndex, model }) => ({ keyIndex, model }));

  let lastErr: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const { keyIndex, model } = attempts[i];
    const ai = getOrCreateGeminiClient(keys[keyIndex]);
    try {
      const result = await callGeminiWithRetry(() => runner(ai, model), 1);
      activeProviderKeyIndex.set('gemini', keyIndex);
      return { result, modelUsed: model, keySlot: keyIndex + 1 };
    } catch (err: unknown) {
      lastErr = err;
      const hasNext = i < attempts.length - 1;
      if (isQuotaOrRateLimitError(err)) {
        const parsedDelay = parseRetryDelayMs(err);
        const cooldownMs =
          parsedDelay ?? (isDailyQuotaError(err) ? 30 * 60 * 1000 : 60 * 1000);
        keyScopeCooldownUntil.set(
          makeKeyFingerprint('gemini', keyIndex, model),
          Date.now() + cooldownMs
        );
        if (keys.length > 1) {
          activeProviderKeyIndex.set('gemini', (keyIndex + 1) % keys.length);
        }
        if (hasNext) {
          const next = attempts[i + 1];
          console.warn(
            `[${label}] key #${keyIndex + 1}/${keys.length} (${model}) hit 429, rotating to key #${next.keyIndex + 1}/${keys.length} (${next.model})`
          );
          continue;
        }
      } else if (isTransientOrUnavailableError(err)) {
        keyScopeCooldownUntil.set(
          makeKeyFingerprint('gemini', keyIndex, model),
          Date.now() + 45 * 1000
        );
        if (hasNext) {
          const next = attempts[i + 1];
          console.warn(
            `[${label}] key #${keyIndex + 1}/${keys.length} (${model}) unavailable/503, falling back to key #${next.keyIndex + 1}/${keys.length} (${next.model})`
          );
          continue;
        }
      } else if (isInvalidKeyOrAuthError(err) && keys.length > 1) {
        keyScopeCooldownUntil.set(
          makeKeyFingerprint('gemini', keyIndex, 'auth'),
          Date.now() + 10 * 60 * 1000
        );
        activeProviderKeyIndex.set('gemini', (keyIndex + 1) % keys.length);
        if (hasNext) {
          const next = attempts[i + 1];
          console.warn(
            `[${label}] key #${keyIndex + 1}/${keys.length} auth error, rotating to key #${next.keyIndex + 1}/${keys.length}`
          );
          continue;
        }
      }
      throw err;
    }
  }
  throw lastErr;
}

interface FreeChatCompletionCandidate {
  providerId: string;
  label: string;
  endpoint: string;
  model: string;
  apiKeys: string[];
  requiresKey: boolean;
  extraHeaders?: Record<string, string>;
}

function getFreeExternalAiCandidates(): FreeChatCompletionCandidate[] {
  const candidates: FreeChatCompletionCandidate[] = [];

  const groqKeys = collectEnvApiKeys('GROQ_API_KEY');
  if (groqKeys.length > 0) {
    candidates.push(
      {
        providerId: 'groq',
        label: 'Groq Free (Llama 3.3 70B)',
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        model: 'llama-3.3-70b-versatile',
        apiKeys: groqKeys,
        requiresKey: true,
      },
      {
        providerId: 'groq',
        label: 'Groq Free (Llama 3.1 8B)',
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        model: 'llama-3.1-8b-instant',
        apiKeys: groqKeys,
        requiresKey: true,
      }
    );
  }

  const cerebrasKeys = collectEnvApiKeys('CEREBRAS_API_KEY');
  if (cerebrasKeys.length > 0) {
    candidates.push({
      providerId: 'cerebras',
      label: 'Cerebras Free (Llama 3.3 70B)',
      endpoint: 'https://api.cerebras.ai/v1/chat/completions',
      model: 'llama-3.3-70b',
      apiKeys: cerebrasKeys,
      requiresKey: true,
    });
  }

  const openRouterKeys = collectEnvApiKeys('OPENROUTER_API_KEY');
  if (openRouterKeys.length > 0) {
    candidates.push(
      {
        providerId: 'openrouter',
        label: 'OpenRouter Free (Llama 3.3 70B)',
        endpoint: 'https://openrouter.ai/api/v1/chat/completions',
        model: 'meta-llama/llama-3.3-70b-instruct:free',
        apiKeys: openRouterKeys,
        requiresKey: true,
        extraHeaders: { 'X-Title': 'Kinetix 3D Studio' },
      },
      {
        providerId: 'openrouter',
        label: 'OpenRouter Free (Qwen 2.5 Coder 32B)',
        endpoint: 'https://openrouter.ai/api/v1/chat/completions',
        model: 'qwen/qwen-2.5-coder-32b-instruct:free',
        apiKeys: openRouterKeys,
        requiresKey: true,
        extraHeaders: { 'X-Title': 'Kinetix 3D Studio' },
      }
    );
  }

  // Zero-key public free fallback (Pollinations OpenAI-compatible free tier)
  candidates.push({
    providerId: 'pollinations',
    label: 'Pollinations Free AI',
    endpoint: 'https://text.pollinations.ai/openai',
    model: 'openai-fast',
    apiKeys: [],
    requiresKey: false,
  });

  return candidates;
}

const COMPACT_EXTERNAL_SYSTEM_INSTRUCTION = `Kamu adalah AI Director & 3D Technical Artist senior di Kinetix 3D Studio (Three.js).
Kembalikan HANYA 1 objek JSON murni (tanpa markdown fence, tanpa teks di luar JSON).

ATURAN SPASIAL & ANIMASI WAJIB:
- Koordinat Y-UP (1 unit = 1m, lantai Y = 0, +X kanan, +Y atas, +Z depan). Rotasi dalam radian atau kx.deg(derajat).
- KONVENSI ORIGIN Y=0: Aset bawaan & primitif (box, sphere, cylinder, cone, capsule, realistic_human, sports_coupe, modern_villa, realistic_tree_hd, stage_plinth) SUDAH memiliki dasar di y = 0. Sebaliknya, kx.addCustomMesh(new THREE.*Geometry(...)) berpusat di (0,0,0) lokal — WAJIB pakai groundToFloor: true atau pivotAnchor: 'bottom' dengan position: [x, 0, z], dan JANGAN gabungkan groundToFloor: true dengan position[1] = tinggi/2 (nanti mengambang ganda!).
- PARENT-CHILD LOCAL VS WORLD: Saat memakai parent / parentName, position atau localPosition adalah offset LOKAL relatif terhadap induk! Pakai worldPosition HANYA jika ingin memberi koordinat dunia absolut.
- GRUP KOSONG: Jika membuat const g = kx.group('Nama', []) lalu menambah part { parent: g }, panggil g.shiftPivot('bottom') lalu g.placeOnFloor(0) (atau g.placeOnTopOf(...)) setelah semua part masuk.
- URUTAN KEYFRAME (ANTI RESET Y=0): Panggil placeOnFloor / placeOnTopOf / placeOnSurface / placeNextTo SEBELUM .keyframe(...). Setelah ditempatkan, pakai .moveBy(t, [dx, dy, dz]) atau baca const [x0, y0, z0] = obj.getWorldPosition() agar ketinggian Y penempatan tidak tertimpa menjadi 0!
- JALUR B: JANGAN gabungkan snapToFloor: true dengan relativePlacement.relation vertikal (on_top, on_surface, above, under) atau parentName. Untuk objek di permukaan medan tidak rata (world_terrain), pakai relation: "on_surface".
- JARAK AMAN Box3: Beri jarak antar objek solid >= (wA/2 + wB/2 + 0.5)m atau gunakan placeNextTo / placeOnTopOf / connectTo / relativePlacement agar tidak saling tembus.
- HINDARI ROTASI PATAH: Untuk lengan menggantung (-Y) menghadap +Z, Rx < 0 mengayun ke depan (+Z); jika mengangkat ke samping |Rz| > 1.5 rad, pertahankan Rx >= 0 atau angkat lewat depan [-1.35, 0, 0.25]. Siku Rx <= 0, lutut Rx >= 0. Gunakan sudut [-Math.PI, Math.PI] kecuali roda/baling-baling.
- ENGSEL & ALAT: Gunakan kx.addJoint(nama, induk, [x,y,z]) + mesh anak dengan pivotAnchor ('top' untuk lengan/kaki menggantung, 'bottom' untuk torso/leher/tiang, 'left'/'right'/'front'/'back' untuk engsel lain) atau kx.solveIK(pangkal, tengah, ujung, targetWorld, poleHint, { keyframeTime }). Untuk karakter memegang alat (cangkul/pedang/alat), pakai realistic_human (characterAction: 'work'|'idle'|'walk'|'wave'|'point') + alat.attachToHand(orang, 'right', offset, rot) ATAU rig engsel lengkap dengan gagang di ujung Tangan_Kanan.
- Baca KONTEKS SCENE SAAT INI (nodes[].worldPosition, worldBounds, id) sebelum mengubah/menempatkan objek.

FORMAT JSON OUTPUT:
{
  "designBlueprint": "Ringkasan koordinat Y=0, ukuran meter, hierarki, dan kamera",
  "reply": "Penjelasan singkat 1-3 kalimat Bahasa Indonesia",
  "mode": "replace_scene" | "modify_scene" | "chat_only",
  "projectTitle": "Judul Proyek",
  "duration": 8,
  "environment": "studio_dark" | "studio_light" | "daylight_world" | "sunset_world" | "night_world",
  "scriptCode": "/* Opsional: kode JS sandbox kx.* & THREE.* tanpa import/window/document */",
  "spawnObjects": [
    { "name": "Nama", "assetKey": "box|sphere|cylinder|cone|torus|capsule|realistic_human|sports_coupe|drone_quad|mech_arm|modern_villa|wooden_cabin|realistic_tree_hd|pine_diorama|stage_plinth|banner_2d|callout_3d|director_camera", "position": [0,0,0], "rotation": [0,0,0], "scale": [1,1,1], "material": { "color": "#hex", "roughness": 0.4, "metalness": 0.2 }, "relativePlacement": { "targetName": "Target", "relation": "on_top|on_surface|left|right|front|back", "gap": 0.1 }, "snapToFloor": true, "characterAction": "none|idle|walk|run|wave|talk|point|celebrate|think|work", "keyframes": [{ "time": 0, "position": [0,0,0], "rotation": [0,0,0], "easing": "easeInOut" }] }
  ],
  "updateObjects": [{ "targetId": "id", "targetName": "nama", "position": [0,0,0], "rotation": [0,0,0], "material": { "color": "#hex" }, "keyframes": [] }],
  "deleteObjects": [{ "targetId": "id", "targetName": "nama", "deleteAll": false }],
  "sfx": [{ "id": "whoosh|ui_success_chime|act_explosion_boom", "startTime": 0.2, "volume": 0.8 }]
}

KONTRAK scriptCode (kx.* + THREE.*):
- kx.clear() HANYA jika mode === "replace_scene" (JANGAN panggil saat modify_scene).
- kx.setDuration(sec), kx.setEnvironment(env), kx.setCameraMode('director'), kx.setTime(0), kx.play()
- kx.add(assetKey, { name, parent, parentSocket, position, localPosition, worldPosition, relativeTo, relation, gap, rotation, scale, color, roughness, metalness, placeOnFloor, characterAction })
- kx.addCustomMesh(new THREE.*Geometry(...), { name, parent, position, rotation, scale, pivotAnchor, groundToFloor, color, roughness, metalness })
- kx.group(name, items, { pivot }), kx.addJoint(name, parent, [x,y,z], { limits }), kx.solveIK(sh, elb, hand, targetWorld, poleHint, { keyframeTime })
- kx.addCamera({ name, position, cameraTarget, cameraFov }), kx.addLight('directional_light'|'point_light'|'spot_light', { name, position, lightColor, lightIntensity })
- Method obj: obj.setPosition(x,y,z), obj.setWorldPosition(x,y,z), obj.getWorldPosition(), obj.getWorldBounds(), obj.setRotation(rx,ry,rz), obj.placeOnFloor(0), obj.placeOnTopOf(t, gap), obj.placeOnSurface(t, x, z, gap), obj.placeNextTo(t, side, gap), obj.connectTo(t, 'bottom', 'top'), obj.attachToHand(orang, 'right'), obj.shiftPivot('bottom'), obj.keyframe(t, { position, rotation, scale, easing }), obj.moveBy(t, [dx,dy,dz], opts), obj.setLookAt(target)
- Jika masih ada objek bebas tanpa placeNextTo/placeOnTopOf/connectTo, panggil kx.resolveOverlaps({ minGap: 0.35 }) lalu kx.setTime(0); kx.play();`;

async function callFreeExternalJsonModel(
  systemPrompt: string,
  userPrompt: string,
  logLabel: string
): Promise<{ json: Record<string, unknown>; modelUsed: string }> {
  const candidates = getFreeExternalAiCandidates();
  let lastErr: unknown;

  for (const cand of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 38000);
    try {
      const needsCompact = cand.providerId === 'pollinations' || systemPrompt.length + userPrompt.length > 14500;
      const effectiveSystem = needsCompact
        ? systemPrompt.length <= 4500
          ? systemPrompt
          : COMPACT_EXTERNAL_SYSTEM_INSTRUCTION
        : systemPrompt;
      const maxUserBudget = cand.providerId === 'pollinations'
        ? Math.max(2500, 14600 - effectiveSystem.length)
        : 24000;
      const effectiveUser =
        userPrompt.length > maxUserBudget
          ? `${userPrompt.slice(0, maxUserBudget - 120)}\n\n[Konteks diringkas agar sesuai batas token model cadangan.]`
          : userPrompt;

      const buildPayload = (withJsonFormat: boolean) => ({
        model: cand.model,
        ...(withJsonFormat ? { response_format: { type: 'json_object' } } : {}),
        temperature: 0.35,
        messages: [
          ...(effectiveSystem ? [{ role: 'system', content: effectiveSystem }] : []),
          { role: 'user', content: effectiveUser },
        ],
      });

      const doPost = async (apiKey?: string, withJsonFormat = true): Promise<Response> => {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          ...(cand.extraHeaders ?? {}),
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        };
        return fetch(cand.endpoint, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify(buildPayload(withJsonFormat)),
        });
      };

      let res: Response;
      if (cand.requiresKey && cand.apiKeys.length > 0) {
        res = await fetchWithKeyRotation(cand.providerId, cand.apiKeys, (key) => doPost(key, true));
        if (res.status === 400) {
          res = await fetchWithKeyRotation(cand.providerId, cand.apiKeys, (key) => doPost(key, false));
        }
      } else {
        res = await doPost(undefined, true);
        if (res.status === 400) {
          res = await doPost(undefined, false);
        }
      }

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw Object.assign(
          new Error(`${cand.label} HTTP ${res.status}: ${errBody.slice(0, 160)}`),
          { statusCode: res.status }
        );
      }

      const data = (await res.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawText = (data?.choices?.[0]?.message?.content ?? '').trim();
      if (!rawText) {
        throw new Error(`${cand.label} mengembalikan respons kosong.`);
      }

      const parsed = extractJsonObject(rawText);
      const actualModel =
        typeof data?.model === 'string' && data.model.trim()
          ? `${cand.providerId}:${data.model.trim()}`
          : cand.label;
      console.log(`[${logLabel}] Fallback gratis berhasil via ${actualModel}`);
      return { json: parsed, modelUsed: actualModel };
    } catch (err: unknown) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[${logLabel}] Fallback gratis ${cand.label} gagal: ${msg}`);
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastErr ?? new Error('Semua model AI gratis cadangan sedang tidak tersedia.');
}

async function runGeminiTtsWithKeyRotation<T>(
  modelName: string,
  runner: (ttsClient: GoogleGenAI) => Promise<T>
): Promise<T> {
  const keys = getGeminiApiKeys();
  if (keys.length === 0) {
    throw Object.assign(
      new Error('GEMINI_API_KEY belum tersedia di server. Periksa panel Settings > Secrets.'),
      { statusCode: 500 }
    );
  }
  const orderedKeys = getOrderedKeyIndices('gemini', keys.length, modelName);
  let lastErr: unknown;
  for (let i = 0; i < orderedKeys.length; i++) {
    const keyIndex = orderedKeys[i];
    const ttsClient = getOrCreateGeminiClient(keys[keyIndex], 'v1beta');
    try {
      const result = await callGeminiWithRetry(() => runner(ttsClient), 1);
      activeProviderKeyIndex.set('gemini', keyIndex);
      return result;
    } catch (err: unknown) {
      lastErr = err;
      const hasNext = i < orderedKeys.length - 1;
      if (isQuotaOrRateLimitError(err)) {
        const cooldownMs =
          parseRetryDelayMs(err) ?? (isDailyQuotaError(err) ? 30 * 60 * 1000 : 60 * 1000);
        keyScopeCooldownUntil.set(
          makeKeyFingerprint('gemini', keyIndex, modelName),
          Date.now() + cooldownMs
        );
        if (keys.length > 1) {
          activeProviderKeyIndex.set('gemini', (keyIndex + 1) % keys.length);
        }
        if (hasNext) {
          console.warn(
            `[Gemini TTS] key #${keyIndex + 1}/${keys.length} (${modelName}) hit 429, rotating to key #${orderedKeys[i + 1] + 1}/${keys.length}`
          );
          continue;
        }
      } else if (isInvalidKeyOrAuthError(err) && hasNext) {
        keyScopeCooldownUntil.set(
          makeKeyFingerprint('gemini', keyIndex, 'auth'),
          Date.now() + 10 * 60 * 1000
        );
        activeProviderKeyIndex.set('gemini', (keyIndex + 1) % keys.length);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function fetchWithKeyRotation(
  provider: string,
  keys: string[],
  doFetch: (apiKey: string) => Promise<Response>
): Promise<Response> {
  const orderedKeys = getOrderedKeyIndices(provider, keys.length, 'default');
  let lastRes: Response | null = null;
  for (let i = 0; i < orderedKeys.length; i++) {
    const keyIndex = orderedKeys[i];
    const res = await doFetch(keys[keyIndex]);
    if (res.ok) {
      activeProviderKeyIndex.set(provider, keyIndex);
      return res;
    }
    lastRes = res;
    const isRotatable = res.status === 429 || res.status === 401 || res.status === 403;
    if (isRotatable) {
      const retryAfterSec = Number(res.headers.get('retry-after') || 0);
      const cooldownMs =
        res.status === 429
          ? retryAfterSec > 0
            ? Math.min(retryAfterSec * 1000, 60 * 60 * 1000)
            : 60 * 1000
          : 10 * 60 * 1000;
      keyScopeCooldownUntil.set(
        makeKeyFingerprint(provider, keyIndex, 'default'),
        Date.now() + cooldownMs
      );
      if (keys.length > 1) {
        activeProviderKeyIndex.set(provider, (keyIndex + 1) % keys.length);
      }
      if (i < orderedKeys.length - 1) {
        console.warn(
          `[${provider}] key #${keyIndex + 1}/${keys.length} returned HTTP ${res.status}, rotating to key #${orderedKeys[i + 1] + 1}/${keys.length}`
        );
        continue;
      }
    }
    return res;
  }
  return lastRes!;
}

interface RawSpawnItem {
  name?: string;
  assetKey?: string;
  customParts?: unknown[];
  customSketch?: { points?: unknown[] };
  customBanner?: { title?: string };
  keyframes?: unknown[];
  motionPreset?: string;
}

function isRenderableSpawnItem(item: RawSpawnItem | null | undefined): boolean {
  if (!item || typeof item !== 'object') return false;
  if (typeof item.assetKey === 'string' && VALID_BUILTIN_KEYS.has(item.assetKey)) return true;
  if (Array.isArray(item.customParts) && item.customParts.length > 0) return true;
  if (item.customSketch && Array.isArray(item.customSketch.points) && item.customSketch.points.length >= 3) {
    return true;
  }
  if (item.customBanner && typeof item.customBanner.title === 'string' && item.customBanner.title.trim()) {
    return true;
  }
  return false;
}

function extractJsonObject(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('Respons AI tidak berupa JSON yang valid.');
  }
}

function compactSceneContextForPrompt(
  sceneContext: unknown,
  maxContextChars = 120000
): string {
  if (!sceneContext || typeof sceneContext !== 'object') return '{}';
  const rawJson = JSON.stringify(sceneContext);
  if (rawJson.length <= maxContextChars) return rawJson;

  const ctxObj = sceneContext as {
    nodes?: Array<Record<string, unknown>>;
    storyboardScenes?: Array<Record<string, unknown>>;
    [key: string]: unknown;
  };
  const allNodes = Array.isArray(ctxObj.nodes) ? ctxObj.nodes : [];

  // Tier 1: Keep all objects' full coordinates, bounds, and compact start/end keyframes, trimming subParts/verbose fields
  const tier1Nodes = allNodes.map((n) => {
    const kfs = Array.isArray(n.keyframes) ? n.keyframes : [];
    const compactKfs =
      kfs.length > 4 ? [kfs[0], kfs[Math.floor(kfs.length / 2)], kfs[kfs.length - 1]] : kfs;
    const { subParts: _sp, ...rest } = n;
    return compactKfs.length > 0 ? { ...rest, keyframes: compactKfs } : rest;
  });
  const tier1 = JSON.stringify({ ...ctxObj, nodes: tier1Nodes });
  if (tier1.length <= maxContextChars) return tier1;

  // Tier 2: Spatial-only records preserving 100% of ALL objects' coordinates, bounds, rotation, scale, and hierarchy
  const tier2Nodes = allNodes.map((n) => ({
    id: n.id,
    name: n.name,
    kind: n.kind,
    assetKey: n.assetKey,
    ...(n.parentName ? { parentName: n.parentName } : {}),
    ...(n.parentSocket ? { parentSocket: n.parentSocket } : {}),
    pos: n.position,
    wPos: n.worldPosition,
    wb: n.worldBounds,
    lb: n.localBounds,
    rot: n.rotation,
    scale: n.scale,
  }));
  const compactStoryboards = Array.isArray(ctxObj.storyboardScenes)
    ? ctxObj.storyboardScenes.map((sc) => ({
        id: sc.id,
        title: sc.title,
        isActive: sc.isActive,
        nodeCount: sc.nodeCount,
        sceneBounds: sc.sceneBounds,
        nodes: Array.isArray(sc.nodes)
          ? (sc.nodes as Array<Record<string, unknown>>).map((sn) => ({
              name: sn.name,
              assetKey: sn.assetKey,
              wPos: sn.worldPosition,
              wb: sn.worldBounds,
            }))
          : [],
      }))
    : undefined;
  let candidate = JSON.stringify({
    ...ctxObj,
    nodes: tier2Nodes,
    ...(compactStoryboards ? { storyboardScenes: compactStoryboards } : {}),
  });
  if (candidate.length > 160000) {
    let keptCount = Math.min(tier2Nodes.length, 250);
    candidate = JSON.stringify({
      ...ctxObj,
      nodes: tier2Nodes.slice(0, keptCount),
      truncatedNodes: tier2Nodes.length - keptCount,
    });
    while (candidate.length > 160000 && keptCount > 20) {
      keptCount = Math.floor(keptCount * 0.75);
      candidate = JSON.stringify({
        ...ctxObj,
        nodes: tier2Nodes.slice(0, keptCount),
        truncatedNodes: tier2Nodes.length - keptCount,
      });
    }
  }
  return candidate;
}

function parseViewportImagePayload(
  raw: unknown
): { mimeType: 'image/jpeg' | 'image/png'; data: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { mimeType?: unknown; data?: unknown };
  const mimeType =
    obj.mimeType === 'image/png' ? 'image/png' : obj.mimeType === 'image/jpeg' ? 'image/jpeg' : null;
  if (!mimeType || typeof obj.data !== 'string') return null;
  const trimmed = obj.data.trim();
  if (trimmed.length < 32 || trimmed.length > 4_500_000) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(trimmed)) return null;
  return { mimeType, data: trimmed };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.post('/api/ai/director', async (req, res) => {
    try {
      const {
        prompt,
        sceneContext,
        history,
        actionScope,
        generationStyle = 'auto',
        modelPreference = 'auto',
        viewportImage,
      } = req.body ?? {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt tidak boleh kosong.' });
        return;
      }
      if (prompt.length > 4000) {
        res.status(400).json({ error: 'Prompt terlalu panjang (maksimal 4000 karakter).' });
        return;
      }

      const prefModel: AiModelPreference =
        modelPreference === 'gemini_lite' || modelPreference === 'free_alt'
          ? modelPreference
          : 'auto';

      const validViewportImage = parseViewportImagePayload(viewportImage);

      const scopeDirective =
        actionScope === 'new_project'
          ? 'INSTRUKSI MODE WAJIB: Pengguna memilih mode "PROJECT BARU". WAJIB gunakan mode: "replace_scene", isi "designBlueprint", berikan projectTitle baru yang jelas, environment, duration, dan bangun scene lengkap (utamakan "scriptCode" dengan kx.* + THREE.* untuk objek custom berartikulasi, atau spawnObjects lengkap + 1 director_camera).'
          : actionScope === 'current_project'
          ? 'INSTRUKSI MODE WAJIB: Pengguna memilih mode "DI PROJECT INI". WAJIB gunakan mode: "modify_scene" untuk menambahkan/membuat objek baru atau mengedit objek/pencahayaan di scene aktif TANPA menghapus scene yang sudah ada (jika memakai scriptCode, DILARANG memanggil kx.clear()).'
          : '';

      const styleDirective =
        generationStyle === 'script_rig'
          ? 'PREFERENSI ENGINE: Pengguna memilih "Rigging 3D (Script)". Untuk membuat model baru atau animasi kompleks, keluarkan "scriptCode" JavaScript (kx.* + THREE.*) dengan hierarki kx.group(), shiftPivot/pivotOffset tepat, placeOnFloor/placeOnTopOf/placeNextTo untuk penempatan presisi, attachToHand/solveIK untuk prop karakter, dan keyframe. Untuk memindahkan/menempatkan/menghapus objek yang sudah ada, boleh gunakan "updateObjects"/"deleteObjects" JSON (dengan relativePlacement/snapToFloor/targetId) atau kx.get(...).placeOnTopOf/placeNextTo/kx.remove(...).'
          : generationStyle === 'fast_json'
          ? 'PREFERENSI ENGINE: Pengguna memilih "Cepat JSON". Gunakan spawnObjects / updateObjects / deleteObjects JSON (manfaatkan relativePlacement, parentSocket, snapToFloor, dan worldBounds dari konteks untuk posisi presisi) tanpa scriptCode.'
          : 'PREFERENSI ENGINE: Otomatis Pintar — gunakan "scriptCode" untuk scene baru atau model custom berartikulasi/lengkung agar tiap bagian bisa bergerak independen dan presisi; gunakan updateObjects/deleteObjects/spawnObjects JSON (dengan relativePlacement/parentSocket/snapToFloor/worldPosition + baca worldBounds dari konteks) jika memindahkan/menempatkan objek di scene aktif, menghapus objek, mengedit warna/posisi, mengubah pencahayaan, atau menambah 1-2 aset katalog.';

      const wordCount = prompt.trim().split(/\s+/).length;
      const shortPromptExpansion =
        wordCount <= 18
          ? 'EKSPANSI SPASIAL OTOMATIS (Prompt pengguna singkat): Lengkapi sendiri detail teknis di "designBlueprint" sebelum menulis output! Pastikan: (1) sistem Y-UP dengan skala realistis dalam meter & dasar objek menyentuh lantai Y=0 (kecuali terbang), (2) bagian depan objek menghadap +Z, (3) SEMUA bagian yang berputar/mengayun (roda, baling-baling, sayap, lengan, pintu) dipisah sebagai child node dengan pivot tepat, (4) tambahkan lingkungan/pencahayaan/efek pendukung secukupnya, dan (5) posisikan director_camera pada jarak ~2.2x ukuran subjek menatap pusat subjek agar framing rapi.'
          : '';

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .filter(
              (m): m is { role: 'user' | 'assistant'; text: string } =>
                m &&
                (m.role === 'user' || m.role === 'assistant') &&
                typeof m.text === 'string' &&
                m.text.trim().length > 0
            )
            .map((m) => `${m.role === 'user' ? 'Pengguna' : 'AI'}: ${m.text.slice(0, 400)}`)
            .join('\n')
        : '';

      const buildDirectorPrompt = (maxCtxChars: number, includeImageNote: boolean) => {
        const ctxJson = compactSceneContextForPrompt(sceneContext, maxCtxChars);
        return [
          scopeDirective,
          styleDirective,
          shortPromptExpansion,
          includeImageNote && validViewportImage
            ? 'SCREENSHOT VIEWPORT TERLAMPIR: Gunakan gambar render viewport 3D saat ini untuk melihat posisi, jarak, proporsi, celah sendi/prop, dan orientasi objek secara visual.'
            : '',
          `KONTEKS SCENE SAAT INI:\n${ctxJson}`,
          safeHistory ? `RIWAYAT SINGKAT PERCAKAPAN:\n${safeHistory}` : '',
          `PERMINTAAN PENGGUNA:\n${prompt.trim()}`,
        ]
          .filter(Boolean)
          .join('\n\n');
      };

      const basePrompt = buildDirectorPrompt(120000, true);

      const generatePlan = async (textPrompt: string, compactTextPrompt?: string) => {
        let usedFallback = false;

        if (prefModel !== 'free_alt' && getGeminiApiKeys().length > 0) {
          const contents = validViewportImage
            ? {
                parts: [
                  {
                    inlineData: {
                      mimeType: validViewportImage.mimeType,
                      data: validViewportImage.data,
                    },
                  },
                  { text: textPrompt },
                ],
              }
            : textPrompt;

          try {
            const { result: response, modelUsed } = await generateWithModelFallback(
              (ai, model) =>
                ai.models.generateContent({
                  model,
                  contents,
                  config: {
                    systemInstruction: SYSTEM_INSTRUCTION,
                    responseMimeType: 'application/json',
                    ...(model === AI_MODEL
                      ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }
                      : {}),
                  },
                }),
              'AI Director',
              prefModel === 'gemini_lite' ? 'gemini_lite' : 'auto'
            );
            const rawText = (response.text ?? '').trim();
            if (!rawText) {
              throw new Error('AI tidak mengembalikan respons. Silakan coba lagi.');
            }
            return {
              plan: extractJsonObject(rawText),
              modelUsed,
              usedFallback: modelUsed !== AI_MODEL,
            };
          } catch (geminiErr: unknown) {
            const shouldTryExternalFree =
              isQuotaOrRateLimitError(geminiErr) ||
              isTransientOrUnavailableError(geminiErr) ||
              isInvalidKeyOrAuthError(geminiErr);
            if (!shouldTryExternalFree) {
              throw geminiErr;
            }
            console.warn(
              `[AI Director] Semua model Gemini tidak tersedia (${extractReadableErrorMessage((geminiErr as Error)?.message || '').slice(0, 120)}), beralih ke AI cadangan gratis...`
            );
            usedFallback = true;
          }
        } else {
          usedFallback = prefModel !== 'free_alt';
        }

        const extPrompt = compactTextPrompt ?? buildDirectorPrompt(22000, false);
        const extRes = await callFreeExternalJsonModel(
          SYSTEM_INSTRUCTION,
          extPrompt,
          'AI Director'
        );
        return {
          plan: extRes.json,
          modelUsed: extRes.modelUsed,
          usedFallback: true,
        };
      };

      const firstPass = await generatePlan(basePrompt);
      let plan = firstPass.plan;
      let modelUsed = firstPass.modelUsed;
      let usedFallback = firstPass.usedFallback;

      // Quality guard: validate either scriptCode or spawnObjects
      const scriptCodeStr = typeof plan.scriptCode === 'string' ? plan.scriptCode.trim() : '';
      const hasValidScript =
        scriptCodeStr.length >= 40 &&
        (/\bkx\s*\./.test(scriptCodeStr) || /\bbpy\s*\./.test(scriptCodeStr));

      const rawSpawns = Array.isArray(plan.spawnObjects) ? (plan.spawnObjects as RawSpawnItem[]) : [];
      const brokenCount = rawSpawns.filter((s) => !isRenderableSpawnItem(s)).length;
      const missingNewSceneContent =
        plan.mode === 'replace_scene' &&
        !hasValidScript &&
        (rawSpawns.length === 0 || brokenCount > 0 || rawSpawns.every((s) => !s.keyframes?.length && !s.motionPreset));

      if ((!hasValidScript && brokenCount > 0) || missingNewSceneContent) {
        const repairNote = `

PERBAIKAN WAJIB: Respons JSON sebelumnya belum lengkap atau memiliki objek tanpa geometri/rigging/animasi valid. Kembalikan ulang JSON LENGKAP dengan:
1. "designBlueprint" yang jelas (pembagian zona area, ukuran meter, lantai Y=0, hierarki bagian bergerak, jarak aman antar-Box3, posisi kamera).
2. Jika memakai "scriptCode": pastikan kode JavaScript lengkap (tanpa import/window) memakai kx.group(), kx.add()/kx.addCustomMesh(), connectTo/attachToSocket/solveIK agar semua bagian & prop menyatu tanpa celah, keyframe(), kx.addCamera(), dan akhiri dengan kx.resolveOverlaps({ minGap: 0.35 }) sebelum kx.play().
3. Jika memakai "spawnObjects": setiap objek wajib punya assetKey valid dari katalog atau customParts lengkap (>= 6 bagian) + koordinat berjarak aman (tidak berdempetan/menembus) + keyframes animasi + director_camera.`;
        try {
          const repairedPass = await generatePlan(
            `${basePrompt}${repairNote}`,
            `${buildDirectorPrompt(22000, false)}${repairNote}`
          );
          if (repairedPass.plan && typeof repairedPass.plan === 'object') {
            plan = repairedPass.plan;
            modelUsed = repairedPass.modelUsed;
            usedFallback = usedFallback || repairedPass.usedFallback;
          }
        } catch (repairErr: unknown) {
          if (!isQuotaOrRateLimitError(repairErr) && !isTransientOrUnavailableError(repairErr)) {
            throw repairErr;
          }
        }
      }

      // Drop any still-empty spawn items so client never spawns accidental dummy boxes
      if (Array.isArray(plan.spawnObjects)) {
        plan.spawnObjects = (plan.spawnObjects as RawSpawnItem[]).filter(isRenderableSpawnItem);
      }

      const finalSpawns = Array.isArray(plan.spawnObjects) ? (plan.spawnObjects as RawSpawnItem[]) : [];
      const finalDeletes = Array.isArray(plan.deleteObjects) ? plan.deleteObjects : [];
      const hasScript = typeof plan.scriptCode === 'string' && plan.scriptCode.trim().length > 0;
      const totalParts = finalSpawns.reduce(
        (acc, s) => acc + (Array.isArray(s.customParts) ? s.customParts.length : 0),
        0
      );
      const totalKfs = finalSpawns.reduce(
        (acc, s) => acc + (Array.isArray(s.keyframes) ? s.keyframes.length : 0),
        0
      );
      console.log(
        `[AI Director] model=${modelUsed} fallback=${usedFallback} vision=${Boolean(validViewportImage)} mode=${String(plan.mode)} script=${hasScript ? (plan.scriptCode as string).length : 0}ch spawns=${finalSpawns.length} deletes=${finalDeletes.length} customParts=${totalParts} keyframes=${totalKfs}`
      );

      res.json({ plan, modelUsed, usedFallback });
    } catch (err: unknown) {
      const { status, message } = formatFriendlyGeminiError(err);
      console.warn(`[AI Director] HTTP ${status}: ${message}`);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/director/verify', async (req, res) => {
    try {
      const { prompt, sceneContext, viewportImage, diagnostics, previousScriptCode } = req.body ?? {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt verifikasi tidak boleh kosong.' });
        return;
      }

      const validViewportImage = parseViewportImagePayload(viewportImage);
      const safeDiagnostics = Array.isArray(diagnostics) ? diagnostics.slice(0, 12) : [];
      if (!validViewportImage && safeDiagnostics.length === 0) {
        res.json({ ok: true });
        return;
      }

      const contextJson = compactSceneContextForPrompt(sceneContext);
      const prevScript =
        typeof previousScriptCode === 'string' && previousScriptCode.trim()
          ? previousScriptCode.trim().slice(0, 6000)
          : '';

      const verifyTextPrompt = [
        'TUGAS QA VISUAL & SPASIAL KINETIX 3D STUDIO (UNTUK SEMUA JENIS OBJEK 3D):',
        'Periksa hasil render viewport pada gambar terlampir beserta KONTEKS SCENE & DIAGNOSTIK SPASIAL di bawah untuk SEMUA objek (kendaraan, mesin/crane/robot, bangunan/furnitur, hewan, prop, MAUPUN karakter).',
        'Evaluasi apakah terdapat CACAT NYATA yang perlu segera diperbaiki:',
        '1. Bagian/komponen objek (roda, atap, pintu, kepala robot, lengan mesin, prop/alat, anggota tubuh) melayang, bergeser, atau terpisah dari induk/pasangannya.',
        '2. Objek terperosok di bawah lantai atau melayang tidak wajar di atas lantai/permukaan (meja, atap, medan terrain) yang seharusnya menopangnya.',
        '3. Penempatan relatif atau orientasi hadap meleset jauh dari target yang diminta pengguna (termasuk karakter/kendaraan berjalan mundur/menyamping).',
        '4. Sendi/anggota tubuh atau komponen artikulasi (tangan, lengan, siku, lutut, kepala, lengan robot) tertekuk/terputar tidak masuk akal (mis. lengan terangkat ke belakang punggung/kepala, siku/lutut terbalik, atau peringatan animation_hyperextension / animation_twist_jump di diagnostik).',
        '5. Objek mandiri saling menembus/berdempetan (overlapping_objects), label callout/banner tertelan di dalam objek 3D, atau sudut pandang kamera terhalang objek lain.',
        '6. Jika hasil SUDAH menyatu rapi, bebas tumpang-tindih, animasi sendi wajar, dan sesuai permintaan (jangan mengada-ada perbaikan kosmetik minor), balas: { "ok": true }.',
        '7. Jika ADA cacat nyata (spasial maupun rotasi/animasi sendi tidak masuk akal), balas JSON: { "ok": false, "issueSummary": "ringkasan 1 kalimat Bahasa Indonesia", "fixPlan": { "mode": "modify_scene", "reply": "...", ... } }.',
        'CATATAN PENTING fixPlan: WAJIB pakai "mode": "modify_scene" (JANGAN panggil kx.clear() atau menghapus objek lain yang sudah benar!). Gunakan "updateObjects" (dengan targetName/targetId/parentSocket/relativePlacement/snapToFloor/position/rotation/keyframes) atau "scriptCode" yang hanya memperbaiki objek bermasalah lewat kx.get(...), obj.connectTo(...), obj.attachToSocket(...), obj.attachToHand(...), kx.solveIK(...), obj.setJointLimits(...), obj.placeOnFloor(...), obj.placeOnTopOf(...), obj.placeOnSurface(...), obj.placeNextTo(...), dan kx.resolveOverlaps({ minGap: 0.35 }).',
        `PERMINTAAN ASLI PENGGUNA:\n${prompt.trim()}`,
        safeDiagnostics.length > 0
          ? `DIAGNOSTIK SPASIAL OTOMATIS:\n${JSON.stringify(safeDiagnostics)}`
          : 'DIAGNOSTIK SPASIAL OTOMATIS: Tidak ada peringatan otomatis.',
        prevScript ? `POTONGAN SCRIPTCODE YANG BARU DIJALANKAN:\n${prevScript}` : '',
        `KONTEKS SCENE SAAT INI:\n${contextJson}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const contents = validViewportImage
        ? {
            parts: [
              {
                inlineData: {
                  mimeType: validViewportImage.mimeType,
                  data: validViewportImage.data,
                },
              },
              { text: verifyTextPrompt },
            ],
          }
        : verifyTextPrompt;

      const { result: response, modelUsed } = await generateWithModelFallback(
        (ai, model) =>
          ai.models.generateContent({
            model,
            contents,
            config: {
              systemInstruction: SYSTEM_INSTRUCTION,
              responseMimeType: 'application/json',
              ...(model === AI_MODEL
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          }),
        'AI Director QA'
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.json({ ok: true, modelUsed });
        return;
      }

      const parsed = extractJsonObject(rawText);
      const isOk = parsed.ok !== false;
      const fixPlan =
        !isOk && parsed.fixPlan && typeof parsed.fixPlan === 'object'
          ? (parsed.fixPlan as Record<string, unknown>)
          : null;

      if (fixPlan) {
        // Force modify_scene safety so Visual QA never wipes user's existing scene
        fixPlan.mode = 'modify_scene';
        if (Array.isArray(fixPlan.spawnObjects)) {
          fixPlan.spawnObjects = (fixPlan.spawnObjects as RawSpawnItem[]).filter(isRenderableSpawnItem);
        }
        console.log(
          `[AI Director QA] model=${modelUsed} ok=false issue=${String(parsed.issueSummary || '')}`
        );
        res.json({
          ok: false,
          issueSummary: typeof parsed.issueSummary === 'string' ? parsed.issueSummary : undefined,
          fixPlan,
          modelUsed,
        });
        return;
      }

      console.log(`[AI Director QA] model=${modelUsed} ok=true`);
      res.json({ ok: true, modelUsed });
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || 'Visual QA skipped';
      console.warn(`[AI Director QA] Non-fatal error: ${msg}`);
      res.json({ ok: true });
    }
  });

  // Multi-provider TTS availability status (no secrets exposed)
  app.get('/api/tts/providers', (_req, res) => {
    const hasGemini = getGeminiApiKeys().length > 0;
    const hasOpenAi = collectEnvApiKeys('OPENAI_API_KEY').length > 0;
    const hasElevenLabs = collectEnvApiKeys('ELEVENLABS_API_KEY').length > 0;
    res.json({
      providers: [
        {
          id: 'edge_free',
          name: 'Edge Neural TTS',
          tier: 'free',
          badge: 'Gratis Unlimited',
          configured: true,
          description: 'Suara neural natural Bahasa Indonesia & Inggris tanpa kuota/API key.',
        },
        {
          id: 'gemini_lite',
          name: 'Gemini 3.8 Flash Lite TTS',
          tier: 'paid',
          badge: 'AI Cepat',
          configured: hasGemini,
          description: 'Suara AI natural dengan arahan gaya narasi (news, santai, dramatis).',
        },
        {
          id: 'gemini_pro',
          name: 'Gemini 3.8 Flash TTS',
          tier: 'paid',
          badge: 'AI Ekspresif',
          configured: hasGemini,
          description: 'Model flagship untuk storytelling ekspresif, <breath>, <laugh>, <gasp>.',
        },
        {
          id: 'openai_paid',
          name: 'OpenAI TTS (gpt-4o-mini-tts / tts-1-hd)',
          tier: 'paid',
          badge: 'Berbayar',
          configured: hasOpenAi,
          description: 'Aktifkan dengan menambahkan OPENAI_API_KEY di Settings > Secrets.',
        },
        {
          id: 'elevenlabs_paid',
          name: 'ElevenLabs Multilingual v2',
          tier: 'paid',
          badge: 'Berbayar Pro',
          configured: hasElevenLabs,
          description: 'Aktifkan dengan menambahkan ELEVENLABS_API_KEY di Settings > Secrets.',
        },
      ],
    });
  });

  // Synthesize natural voiceover audio across free & paid TTS providers
  app.post('/api/tts/generate', async (req, res) => {
    try {
      const { provider = 'edge_free', text, voice, rate = 1.0, style = '' } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Teks narasi tidak boleh kosong.' });
        return;
      }
      const cleanText = text.trim().slice(0, 2500);
      const safeRate = typeof rate === 'number' && Number.isFinite(rate)
        ? Math.max(0.6, Math.min(1.6, rate))
        : 1.0;

      // 1. Free Unlimited: Microsoft Edge Neural TTS
      if (provider === 'edge_free') {
        const edgeVoice =
          typeof voice === 'string' && /^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9]+Neural$/.test(voice)
            ? voice
            : 'id-ID-ArdiNeural';
        const ratePct = Math.round((safeRate - 1) * 100);
        const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;

        const tts = new MsEdgeTTS();
        await tts.setMetadata(edgeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
        const { audioStream } = tts.toStream(cleanText, { rate: rateStr });

        const chunks: Buffer[] = [];
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Timeout Edge TTS (20 detik).')), 20000);
          audioStream.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
          audioStream.on('end', () => {
            clearTimeout(timeout);
            resolve();
          });
          audioStream.on('error', (err: Error) => {
            clearTimeout(timeout);
            reject(err);
          });
        });

        try {
          tts.close();
        } catch {
          // ignore close errors
        }

        const audioBuf = Buffer.concat(chunks);
        if (audioBuf.length === 0) {
          res.status(502).json({ error: 'Edge Neural TTS mengembalikan audio kosong. Coba lagi.' });
          return;
        }
        res.json({
          audioBase64: audioBuf.toString('base64'),
          mimeType: 'audio/mpeg',
          provider: 'edge_free',
          voice: edgeVoice,
        });
        return;
      }

      // 2. Gemini 3.8 Flash Lite TTS / Flash TTS (v1beta dedicated client with key rotation)
      if (provider === 'gemini_lite' || provider === 'gemini_pro') {
        if (getGeminiApiKeys().length === 0) {
          res.status(500).json({
            error: 'GEMINI_API_KEY belum tersedia di server. Periksa panel Settings > Secrets.',
          });
          return;
        }
        const modelName =
          provider === 'gemini_pro' ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
        const validGeminiVoices = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
        const voiceName = typeof voice === 'string' && validGeminiVoices.has(voice) ? voice : 'Kore';
        const styleText =
          typeof style === 'string' && style.trim()
            ? style.trim().slice(0, 200)
            : 'Natural, jelas, ramah, dan menarik seperti narator video Reels/Shorts';

        const response = await runGeminiTtsWithKeyRotation(modelName, (ttsClient) =>
          ttsClient.models.generateContent({
            model: modelName,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: cleanText,
                    speechMetadata: { style: styleText },
                  } as Record<string, unknown>,
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          })
        );

        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          res.status(502).json({ error: 'Gemini TTS tidak mengembalikan data audio.' });
          return;
        }
        res.json({
          audioBase64: base64Audio,
          mimeType: 'audio/wav',
          provider,
          voice: voiceName,
        });
        return;
      }

      // 3. Optional Paid Provider: OpenAI TTS (with automatic key rotation on 429/401/403)
      if (provider === 'openai_paid') {
        const oaKeys = collectEnvApiKeys('OPENAI_API_KEY');
        if (oaKeys.length === 0) {
          res.status(400).json({
            error: 'OPENAI_API_KEY belum ditambahkan. Tambahkan di panel Settings > Secrets untuk memakai OpenAI TTS.',
          });
          return;
        }
        const allowedVoices = new Set(['alloy', 'ash', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer']);
        const oaVoice = typeof voice === 'string' && allowedVoices.has(voice) ? voice : 'nova';
        const oaRes = await fetchWithKeyRotation('openai', oaKeys, (apiKey) =>
          fetch('https://api.openai.com/v1/audio/speech', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: 'tts-1-hd',
              voice: oaVoice,
              input: cleanText,
              speed: safeRate,
              response_format: 'mp3',
            }),
          })
        );
        if (!oaRes.ok) {
          const errTxt = await oaRes.text().catch(() => '');
          res.status(oaRes.status).json({ error: `OpenAI TTS gagal (${oaRes.status}): ${errTxt.slice(0, 180)}` });
          return;
        }
        const buf = Buffer.from(await oaRes.arrayBuffer());
        res.json({
          audioBase64: buf.toString('base64'),
          mimeType: 'audio/mpeg',
          provider: 'openai_paid',
          voice: oaVoice,
        });
        return;
      }

      // 4. Optional Paid Provider: ElevenLabs Multilingual v2 (with automatic key rotation on 429/401/403)
      if (provider === 'elevenlabs_paid') {
        const elKeys = collectEnvApiKeys('ELEVENLABS_API_KEY');
        if (elKeys.length === 0) {
          res.status(400).json({
            error: 'ELEVENLABS_API_KEY belum ditambahkan. Tambahkan di panel Settings > Secrets untuk memakai ElevenLabs.',
          });
          return;
        }
        const voiceId =
          typeof voice === 'string' && /^[A-Za-z0-9]{10,40}$/.test(voice)
            ? voice
            : '21m00Tcm4TlvDq8ikWAM'; // Rachel
        const elRes = await fetchWithKeyRotation('elevenlabs', elKeys, (apiKey) =>
          fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
            method: 'POST',
            headers: {
              'xi-api-key': apiKey,
              'Content-Type': 'application/json',
              Accept: 'audio/mpeg',
            },
            body: JSON.stringify({
              text: cleanText,
              model_id: 'eleven_multilingual_v2',
              voice_settings: { stability: 0.45, similarity_boost: 0.78 },
            }),
          })
        );
        if (!elRes.ok) {
          const errTxt = await elRes.text().catch(() => '');
          res.status(elRes.status).json({ error: `ElevenLabs gagal (${elRes.status}): ${errTxt.slice(0, 180)}` });
          return;
        }
        const buf = Buffer.from(await elRes.arrayBuffer());
        res.json({
          audioBase64: buf.toString('base64'),
          mimeType: 'audio/mpeg',
          provider: 'elevenlabs_paid',
          voice: voiceId,
        });
        return;
      }

      res.status(400).json({ error: `Provider TTS "${String(provider)}" tidak dikenali.` });
    } catch (err: unknown) {
      const { status, message } = formatFriendlyGeminiError(err);
      console.error('[TTS Error]', status, message);
      res.status(status).json({ error: message });
    }
  });

  // =========================================================================
  // AI Script-to-Storyboard for Reels / YouTube Shorts
  // =========================================================================
  app.post('/api/ai/storyboard', async (req, res) => {
    try {
      const { topic, sceneCount = 4, tone = 'edukatif', durationPerScene = 6 } = req.body ?? {};
      if (!topic || typeof topic !== 'string' || !topic.trim()) {
        res.status(400).json({ error: 'Topik atau naskah video tidak boleh kosong.' });
        return;
      }

      const safeCount = Math.max(2, Math.min(8, Math.round(Number(sceneCount) || 4)));
      const safeDur = Math.max(3, Math.min(20, Math.round(Number(durationPerScene) || 6)));
      const safeTone = typeof tone === 'string' && tone.trim() ? tone.trim().slice(0, 80) : 'edukatif';

      const sbPrompt = `Kamu adalah sutradara & penulis naskah video pendek 3D (Facebook Reels & YouTube Shorts) untuk aplikasi Kinetix 3D Studio.
Buat storyboard terstruktur berisi TEPAT ${safeCount} scene berurutan dalam Bahasa Indonesia (format JSON murni, tanpa markdown fence).

Topik / Naskah dari pengguna:
"""
${topic.trim().slice(0, 3000)}
"""

Gaya narasi: ${safeTone}
Target durasi rata-rata per scene: ~${safeDur} detik (total ~${safeCount * safeDur} detik).

Aturan:
- Scene 1 wajib berupa HOOK yang kuat dalam 3 detik pertama.
- \`narrationScript\` harus natural saat dibacakan TTS (kalimat pendek, jelas, ~10-22 kata per ${safeDur} detik).
- \`visualPrompt\` harus instruksi konkret untuk AI 3D Director (sebutkan objek 3D utama, aksi/animasi, gerakan kamera, dan boleh manfaatkan aset explainer seperti panah 3D, pin lokasi, jalur rute, grafik batang 3D, lencana centang 3D, globe bumi mini, atau karakter manusia dengan gestur talk/point/celebrate/think/walk).
- \`environment\` hanya boleh salah satu dari: "studio_dark", "studio_light", "daylight_world", "sunset_world", "night_world".

Format JSON output:
{
  "projectTitle": "Judul Reels/Shorts Menarik",
  "summary": "Ringkasan alur cerita 1 kalimat",
  "scenes": [
    {
      "title": "Scene 1: Hook",
      "duration": ${safeDur},
      "environment": "studio_dark",
      "narrationScript": "Naskah voiceover yang siap dibacakan TTS...",
      "visualPrompt": "Instruksi detail pembuatan scene 3D dan animasi kamera untuk AI Director..."
    }
  ]
}`;

      let parsed: {
        projectTitle?: string;
        summary?: string;
        scenes?: Array<{
          title?: string;
          duration?: number;
          environment?: string;
          narrationScript?: string;
          visualPrompt?: string;
        }>;
      };
      let modelUsed = '';

      try {
        if (getGeminiApiKeys().length === 0) {
          throw Object.assign(new Error('No Gemini key'), { statusCode: 500 });
        }
        const gemRes = await generateWithModelFallback(
          (ai, model) =>
            ai.models.generateContent({
              model,
              contents: [{ role: 'user', parts: [{ text: sbPrompt }] }],
              config: {
                responseMimeType: 'application/json',
                ...(model === AI_MODEL
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : { temperature: 0.6 }),
              },
            }),
          'Storyboard AI'
        );
        const raw = (gemRes.result.text || '').trim();
        parsed = extractJsonObject(raw) as typeof parsed;
        modelUsed = gemRes.modelUsed;
      } catch (gemErr: unknown) {
        if (
          !isQuotaOrRateLimitError(gemErr) &&
          !isTransientOrUnavailableError(gemErr) &&
          !isInvalidKeyOrAuthError(gemErr) &&
          getGeminiApiKeys().length > 0
        ) {
          throw gemErr;
        }
        const ext = await callFreeExternalJsonModel(
          'Kamu adalah sutradara storyboard 3D. Kembalikan 1 objek JSON murni saja.',
          sbPrompt,
          'Storyboard AI'
        );
        parsed = ext.json as typeof parsed;
        modelUsed = ext.modelUsed;
      }

      const validEnvs = new Set([
        'studio_dark',
        'studio_light',
        'daylight_world',
        'sunset_world',
        'night_world',
      ]);

      const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
      if (rawScenes.length === 0) {
        res.status(502).json({ error: 'AI tidak mengembalikan daftar scene. Coba ulangi.' });
        return;
      }

      const scenes = rawScenes.slice(0, 8).map((s, i) => ({
        title: (typeof s.title === 'string' && s.title.trim()) || `Scene ${i + 1}`,
        duration: Math.max(3, Math.min(30, Math.round(Number(s.duration) || safeDur))),
        environment:
          typeof s.environment === 'string' && validEnvs.has(s.environment)
            ? s.environment
            : 'studio_dark',
        narrationScript: typeof s.narrationScript === 'string' ? s.narrationScript.trim() : '',
        visualPrompt: typeof s.visualPrompt === 'string' ? s.visualPrompt.trim() : '',
      }));

      res.json({
        projectTitle:
          (typeof parsed.projectTitle === 'string' && parsed.projectTitle.trim()) ||
          'Storyboard Reels 3D',
        summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
        scenes,
        modelUsed,
      });
    } catch (err: unknown) {
      const { status, message } = formatFriendlyGeminiError(err);
      console.warn(`[Storyboard AI] HTTP ${status}: ${message}`);
      res.status(status).json({ error: message });
    }
  });

  // =========================================================================
  // Online Free SFX Search (Wikimedia Commons CC0 / Public Domain) & Safe Audio URL Proxy
  // =========================================================================
  const isPrivateOrReservedIp = (ip: string): boolean => {
    const clean = ip.trim().toLowerCase();
    if (!clean) return true;
    if (clean.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(clean.slice(7));
    }
    if (net.isIPv4(clean)) {
      const parts = clean.split('.').map(Number);
      if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      if (a >= 224) return true;
      return false;
    }
    if (net.isIPv6(clean)) {
      if (clean === '::' || clean === '::1') return true;
      if (clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('ff')) {
        return true;
      }
      return false;
    }
    return true;
  };

  const validatePublicAudioUrl = async (rawUrl: string): Promise<URL> => {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl.trim());
    } catch {
      throw Object.assign(new Error('Format URL audio tidak valid.'), { statusCode: 400 });
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw Object.assign(new Error('URL harus memakai protokol http:// atau https://.'), { statusCode: 400 });
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      throw Object.assign(new Error('Host URL tidak diizinkan.'), { statusCode: 400 });
    }
    if (net.isIP(host) !== 0) {
      if (isPrivateOrReservedIp(host)) {
        throw Object.assign(new Error('Alamat IP lokal/privat tidak diizinkan.'), { statusCode: 400 });
      }
      return parsed;
    }
    let resolved: Array<{ address: string }>;
    try {
      resolved = await dns.lookup(host, { all: true });
    } catch {
      throw Object.assign(new Error('Domain URL tidak dapat ditemukan.'), { statusCode: 400 });
    }
    if (!resolved || resolved.length === 0 || resolved.some((r) => isPrivateOrReservedIp(r.address))) {
      throw Object.assign(new Error('Alamat tujuan URL tidak diizinkan.'), { statusCode: 400 });
    }
    return parsed;
  };

  const fetchPublicAudioBuffer = async (
    rawUrl: string,
    maxBytes = 10 * 1024 * 1024
  ): Promise<{ buffer: Buffer; mimeType: string }> => {
    let currentUrl = (await validatePublicAudioUrl(rawUrl)).toString();
    let finalRes: Response | null = null;

    for (let hops = 0; hops < 4; hops++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      let res: Response;
      try {
        res = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'Kinetix3DStudio/1.0 (https://commons.wikimedia.org)',
            Accept: 'audio/*, application/ogg, */*;q=0.5',
          },
        });
      } finally {
        clearTimeout(timer);
      }

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) {
          throw Object.assign(new Error('Redirect URL tidak valid.'), { statusCode: 502 });
        }
        const nextResolved = new URL(loc, currentUrl).toString();
        currentUrl = (await validatePublicAudioUrl(nextResolved)).toString();
        continue;
      }
      finalRes = res;
      break;
    }

    if (!finalRes) {
      throw Object.assign(new Error('Terlalu banyak redirect pada URL audio.'), { statusCode: 502 });
    }
    if (!finalRes.ok) {
      throw Object.assign(new Error(`Gagal mengunduh audio (HTTP ${finalRes.status}).`), {
        statusCode: finalRes.status >= 400 && finalRes.status < 500 ? finalRes.status : 502,
      });
    }

    const contentLen = Number(finalRes.headers.get('content-length') || 0);
    if (contentLen > maxBytes) {
      throw Object.assign(new Error('Ukuran file audio terlalu besar (maksimal 10 MB).'), {
        statusCode: 413,
      });
    }

    const rawCt = (finalRes.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (rawCt === 'audio/midi' || rawCt === 'audio/mid' || rawCt === 'audio/x-midi') {
      throw Object.assign(new Error('Format MIDI tidak didukung oleh browser.'), { statusCode: 400 });
    }

    const lowerPath = new URL(currentUrl).pathname.toLowerCase();
    const extMimeMap: Array<[string, string]> = [
      ['.mp3', 'audio/mpeg'],
      ['.wav', 'audio/wav'],
      ['.ogg', 'audio/ogg'],
      ['.oga', 'audio/ogg'],
      ['.flac', 'audio/flac'],
      ['.m4a', 'audio/mp4'],
      ['.aac', 'audio/aac'],
      ['.webm', 'audio/webm'],
    ];
    const matchedExt = extMimeMap.find(([ext]) => lowerPath.endsWith(ext));
    const isAudioContentType =
      rawCt.startsWith('audio/') ||
      rawCt === 'application/ogg' ||
      rawCt === 'video/ogg' ||
      ((rawCt === '' || rawCt === 'application/octet-stream') && Boolean(matchedExt));

    if (!isAudioContentType) {
      throw Object.assign(
        new Error('URL bukan file audio yang didukung (gunakan MP3, WAV, OGG, M4A, atau FLAC).'),
        { statusCode: 400 }
      );
    }

    const reader = finalRes.body?.getReader();
    const chunks: Buffer[] = [];
    let total = 0;
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel().catch(() => {});
            throw Object.assign(new Error('Ukuran file audio melebihi batas 10 MB.'), {
              statusCode: 413,
            });
          }
          chunks.push(Buffer.from(value));
        }
      }
    } else {
      const buf = Buffer.from(await finalRes.arrayBuffer());
      if (buf.byteLength > maxBytes) {
        throw Object.assign(new Error('Ukuran file audio melebihi batas 10 MB.'), {
          statusCode: 413,
        });
      }
      chunks.push(buf);
    }

    const audioBuf = Buffer.concat(chunks);
    if (audioBuf.byteLength === 0) {
      throw Object.assign(new Error('File audio dari URL kosong.'), { statusCode: 502 });
    }

    const normalizedMime =
      rawCt === 'application/ogg' || rawCt === 'video/ogg'
        ? 'audio/ogg'
        : rawCt === 'audio/x-wav'
        ? 'audio/wav'
        : rawCt.startsWith('audio/')
        ? rawCt
        : matchedExt?.[1] || 'audio/mpeg';

    return { buffer: audioBuf, mimeType: normalizedMime };
  };

  app.get('/api/sfx/search', async (req, res) => {
    try {
      const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!rawQ) {
        res.status(400).json({ error: 'Kata kunci pencarian SFX tidak boleh kosong.' });
        return;
      }
      const cleanQ = rawQ.replace(/[^\p{L}\p{N}\s_-]/gu, ' ').trim().slice(0, 80);
      if (!cleanQ) {
        res.status(400).json({ error: 'Kata kunci tidak valid.' });
        return;
      }

      const queryCommons = async (searchExpr: string, limit = 16) => {
        const apiUrl = new URL('https://commons.wikimedia.org/w/api.php');
        apiUrl.searchParams.set('action', 'query');
        apiUrl.searchParams.set('generator', 'search');
        apiUrl.searchParams.set('gsrsearch', searchExpr);
        apiUrl.searchParams.set('gsrnamespace', '6');
        apiUrl.searchParams.set('gsrlimit', String(limit));
        apiUrl.searchParams.set('prop', 'imageinfo');
        apiUrl.searchParams.set('iiprop', 'url|mime|size|mediatype|extmetadata');
        apiUrl.searchParams.set('format', 'json');

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
          const r = await fetch(apiUrl.toString(), {
            signal: controller.signal,
            headers: {
              'User-Agent': 'Kinetix3DStudio/1.0 (https://commons.wikimedia.org)',
            },
          });
          if (!r.ok) {
            throw new Error(`Wikimedia API HTTP ${r.status}`);
          }
          const data = (await r.json()) as {
            query?: {
              pages?: Record<
                string,
                {
                  pageid?: number;
                  title?: string;
                  index?: number;
                  imageinfo?: Array<{
                    url?: string;
                    descriptionurl?: string;
                    mime?: string;
                    size?: number;
                    duration?: number;
                    mediatype?: string;
                    extmetadata?: {
                      LicenseShortName?: { value?: string };
                    };
                  }>;
                }
              >;
            };
          };
          return Object.values(data.query?.pages ?? {});
        } finally {
          clearTimeout(timer);
        }
      };

      // First try Sound_effects category, then widen to general audio files
      let pages = await queryCommons(`filetype:audio incategory:"Sound_effects" ${cleanQ}`, 16);
      if (pages.length < 4) {
        const broader = await queryCommons(`filetype:audio ${cleanQ}`, 18);
        const seen = new Set(pages.map((p) => p.pageid));
        for (const p of broader) {
          if (!seen.has(p.pageid)) {
            pages.push(p);
            seen.add(p.pageid);
          }
        }
      }

      const disallowedExts = ['.mid', '.midi', '.kar'];
      const results = pages
        .map((p) => {
          const info = p.imageinfo?.[0];
          const url = info?.url || '';
          const mime = (info?.mime || '').toLowerCase();
          const size = Number(info?.size || 0);
          const duration = Number(info?.duration || 0);
          if (!url || info?.mediatype !== 'AUDIO') return null;
          if (mime.includes('midi') || disallowedExts.some((e) => url.toLowerCase().includes(e))) {
            return null;
          }
          if (size <= 0 || size > 10 * 1024 * 1024) return null;

          const rawFileName = (p.title || '').replace(/^File:/i, '');
          if (/^[a-z]{2}(-[a-z]{2,4})?-/i.test(rawFileName)) {
            return null;
          }
          const cleanTitle = (p.title || 'Efek Suara')
            .replace(/^File:/i, '')
            .replace(/\.[a-z0-9]{2,5}$/i, '')
            .replace(/[_-]+/g, ' ')
            .trim();
          const rawLicense = info?.extmetadata?.LicenseShortName?.value || '';
          const license = rawLicense.replace(/<[^>]*>/g, '').trim();

          return {
            id: String(p.pageid ?? cleanTitle),
            title: cleanTitle,
            url,
            descriptionUrl: info?.descriptionurl,
            duration: Number.isFinite(duration) && duration > 0 ? Number(duration.toFixed(2)) : 0,
            size,
            mime,
            license: license || 'Wikimedia Commons',
          };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item))
        .sort((a, b) => {
          // Prefer concise SFX clips (<= 20s) over long recordings
          const aShort = a.duration > 0 && a.duration <= 20 ? 0 : 1;
          const bShort = b.duration > 0 && b.duration <= 20 ? 0 : 1;
          if (aShort !== bShort) return aShort - bShort;
          return (a.duration || 999) - (b.duration || 999);
        })
        .slice(0, 12);

      res.json({ results });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mencari SFX online.';
      console.warn('[SFX Search Error]', msg);
      res.status(502).json({ error: `Gagal mengambil daftar SFX dari internet: ${msg}` });
    }
  });

  app.post('/api/audio/fetch-url', async (req, res) => {
    try {
      const { url } = req.body ?? {};
      if (typeof url !== 'string' || !url.trim()) {
        res.status(400).json({ error: 'URL audio tidak boleh kosong.' });
        return;
      }
      const { buffer, mimeType } = await fetchPublicAudioBuffer(url);
      res.json({
        audioBase64: buffer.toString('base64'),
        mimeType,
      });
    } catch (err: unknown) {
      const e = err as { statusCode?: number; message?: string };
      const status = e?.statusCode && e.statusCode >= 400 && e.statusCode < 600 ? e.statusCode : 502;
      res.status(status).json({ error: e?.message || 'Gagal mengunduh audio dari internet.' });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, allowedHosts: true },
      appType: 'spa',
    });
    // Keep all @vite/client exports (updateStyle, removeStyle, createHotContext, etc.)
    // while suppressing Vite 8's unconditional WebSocket connect attempt when HMR/WS is disabled.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          /transport\.connect\s*\(\s*createHMRHandler\s*\(\s*handleMessage\s*\)\s*\)\s*;/g,
          '/* HMR WebSocket disabled in preview */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Kinetix 3D Studio server listening on http://0.0.0.0:${PORT} (Gemini key pool: ${getGeminiApiKeys().length})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
