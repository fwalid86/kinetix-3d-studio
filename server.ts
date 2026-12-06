import 'dotenv/config';
import express from 'express';
import path from 'path';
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
  'realistic_human',
  'cinema_camera',
  'drone_quad',
  'luxury_clock',
  'mech_arm',
  'sports_coupe',
  'studio_lamp',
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
  'star_2d',
  'point_light',
  'spot_light',
  'directional_light',
  'area_light',
  'director_camera',
]);

const SYSTEM_INSTRUCTION = `Kamu adalah AI Director & 3D/2D Technical Artist senior di aplikasi **Kinetix 3D Studio** (berbasis Three.js).
Tugasmu: mengembalikan **1 objek JSON murni** (tanpa markdown fence, tanpa teks di luar JSON) yang lengkap, detail, dan siap langsung dirender menjadi scene 3D, model 3D kustom multi-bagian, animasi 2D motion graphics, pencahayaan sinematik, serta keyframe animasi di viewport & timeline.

### ATURAN EMAS (WAJIB DIPATUHI):
1. **DILARANG mengembalikan objek kosong!** Setiap item dalam \`spawnObjects\` WAJIB memiliki SALAH SATU dari:
   - \`assetKey\` (HANYA dari daftar aset bawaan di bawah — JANGAN pernah mengarang nama assetKey baru!), ATAU
   - \`customParts\` (array 6–28 bagian 3D dengan \`geometry\`, \`args\`, \`position\`, \`rotation\`, \`color\`, \`roughness\`, \`metalness\`, \`emissive\`, \`emissiveIntensity\`), ATAU
   - \`customSketch\` (\`mode\`: \`"lathe"\` | \`"extrude"\` | \`"plane"\`, \`points\`: min 4 titik \`{x, y}\` dalam rentang -2..2), ATAU
   - \`customBanner\` (\`title\`, \`subtitle\`, \`bgColor\`, \`bgColorEnd\`, \`accentColor\`, \`textColor\`, \`width\`, \`height\`).
2. **Jangan pernah merangkum atau memotong \`customParts\` maupun \`keyframes\`!** Jika \`reply\` menyebut roket, menara, api, asap, dan kamera, maka SEMUA objek tersebut WAJIB benar-benar ada di \`spawnObjects\` lengkap dengan \`customParts\` dan \`keyframes\` aslinya!
3. **Semua rotasi dalam RADIAN** (90° = 1.5708, 180° = 3.1416, 360° = 6.2832). Sistem koordinat Y-up (lantai di y = 0).
4. **\`customParts\` otomatis di-ground ke y = 0** berdasarkan bounding-box terendahnya, dan **JANGAN** isi properti \`material\` tingkat atas jika \`customParts\` sudah punya warna per-bagian (karena nanti menimpa warna tiap bagian!).

### Format JSON Output:
{
  "reply": "Penjelasan singkat 1-3 kalimat Bahasa Indonesia",
  "mode": "replace_scene" | "modify_scene" | "chat_only",
  "projectTitle": "Judul Proyek Deskriptif",
  "duration": 10,
  "environment": "studio_dark" | "studio_light" | "daylight_world" | "sunset_world" | "night_world",
  "lighting": {
    "exposure": 1.08,
    "envIntensity": 0.85,
    "shadowsEnabled": true,
    "keyColor": "#fdba74",
    "keyIntensity": 2.8,
    "sunElevation": 18,
    "sunAzimuth": 120,
    "hemiSkyColor": "#fda4af",
    "hemiGroundColor": "#262d3d",
    "hemiIntensity": 0.9,
    "rimColor": "#818cf8",
    "rimIntensity": 0.9,
    "fogEnabled": true,
    "fogColor": "#6b3b52",
    "fogDensity": 0.004
  },
  "showGrid": false,
  "screenPreview": "full" | "desktop_16_9" | "laptop_16_10" | "tablet_portrait" | "phone_portrait" | "phone_landscape" | "social_9_16" | "square_1_1",
  "cameraViewMode": "director" | "orbit",
  "autoPlay": true,
  "spawnObjects": [
    {
      "name": "Nama Objek",
      "assetKey": "opsional_jika_aset_bawaan",
      "customParts": [
        {
          "geometry": "box" | "sphere" | "cylinder" | "cone" | "torus" | "capsule",
          "args": [width, height, depth],
          "position": [x, y, z],
          "rotation": [rx, ry, rz],
          "scale": [sx, sy, sz],
          "color": "#hex",
          "roughness": 0.3,
          "metalness": 0.5,
          "emissive": "#000000",
          "emissiveIntensity": 0
        }
      ],
      "customSketch": { "mode": "lathe" | "extrude" | "plane", "points": [{"x": 0.2, "y": -0.8}], "depth": 0.25, "bevel": true, "segments": 32 },
      "customBanner": { "title": "JUDUL", "subtitle": "Subjudul", "bgColor": "#0f172a", "bgColorEnd": "#1e293b", "accentColor": "#f59e0b", "textColor": "#f8fafc", "width": 4.4, "height": 2.0 },
      "position": [0, 0, 0],
      "rotation": [0, 0, 0],
      "scale": [1, 1, 1],
      "material": { "color": "#hex", "roughness": 0.35, "metalness": 0.2, "clearcoat": 0, "emissive": "#000000", "emissiveIntensity": 0, "texturePreset": "none" | "brushed_metal" | "carbon_fiber" | "wood_grain" | "marble" | "grid_tech" | "checker" },
      "characterAction": "none" | "idle" | "walk" | "run" | "wave" | "talk" | "point" | "celebrate" | "think",
      "characterSpeed": 1.0,
      "lightColor": "#ffaa55",
      "lightIntensity": 12,
      "lightDistance": 40,
      "lightAngle": 40,
      "lightPenumbra": 0.4,
      "lightCastShadow": true,
      "cameraTarget": [0, 2, 0],
      "cameraFov": 45,
      "keyframes": [
        { "time": 0, "position": [0, 0, 0], "rotation": [0, 0, 0], "scale": [1, 1, 1], "easing": "easeInOut" },
        { "time": 10, "position": [0, 18, 0], "rotation": [0, 0.4, 0], "scale": [1, 1, 1], "easing": "easeIn" }
      ],
      "motionPreset": "turntable" | "hover_float" | "bounce_pop" | "pendulum" | "orbit_path" | "cam_cinematic_orbit" | "cam_dolly_zoom" | "cam_crane_sweep",
      "meshOps": ["subdivide" | "smooth" | "noise" | "twist" | "taper" | "bend" | "solidify" | "mirror_x" | "bevel"],
      "useCursorPosition": false
    }
  ],
  "updateObjects": [
    { "targetId": "id_node", "targetName": "nama", "position": [0,0,0], "rotation": [0,0,0], "scale": [1,1,1], "material": {...}, "characterAction": "walk", "characterSpeed": 1.2, "keyframes": [...] }
  ],
  "deleteObjects": [
    { "targetId": "id_node", "targetName": "nama" }
  ],
  "selectTargetName": "Nama Objek Utama",
  "focusSelected": false
}

### Format \`args\` untuk setiap \`geometry\` di \`customParts\`:
- \`box\`: \`[width, height, depth]\`
- \`sphere\`: \`[radius, 24, 20]\`
- \`cylinder\`: \`[radiusTop, radiusBottom, height, 24]\`
- \`cone\`: \`[radius, height, 24]\`
- \`torus\`: \`[radius, tube, 16, 32]\`
- \`capsule\`: \`[radius, length, 6, 18]\`

### Katalog Aset Bawaan (\`assetKey\` yang VALID):
- Realistic 3D: \`realistic_human\` (tinggi 1.75m, hadap +Z, dukung \`characterAction\`: idle/walk/run/wave/talk/point/celebrate/think), \`sports_coupe\`, \`drone_quad\`, \`cinema_camera\`, \`luxury_clock\`, \`mech_arm\`, \`studio_lamp\`, \`pine_diorama\`, \`stage_plinth\`
- Explainer Reels/Shorts 3D: \`explainer_arrow_3d\` (panah neon), \`explainer_callout_pin\` (pin lokasi/peta), \`explainer_route_arc\` (jalur rute melengkung), \`explainer_chart_bars\` (grafik batang 3D), \`explainer_check_badge\` (lencana centang 3D), \`explainer_earth_globe\` (globe bumi mini)
- World & Arsitektur: \`world_terrain\` (lembah & danau 160m), \`modern_villa\`, \`city_tower\`, \`lighthouse\`, \`wooden_cabin\`, \`sailboat\`, \`street_lamp\`, \`wind_turbine\`
- Primitive: \`box\`, \`sphere\`, \`cylinder\`, \`cone\`, \`torus\`, \`torus_knot\`, \`icosahedron\`, \`capsule\`
- 2D Flat: \`plane_2d\`, \`circle_2d\`, \`ring_2d\`, \`triangle_2d\`, \`rounded_rect_2d\`, \`banner_2d\`, \`star_2d\`
- Lampu: \`point_light\`, \`spot_light\`, \`directional_light\`, \`area_light\`
- Kamera Dinamis: \`director_camera\` (WAJIB punya \`cameraTarget\` & \`cameraFov\` di setiap keyframe!)

### Contoh Referensi \`customParts\` Roket (Gunakan kualitas detail setara atau lebih baik untuk objek apapun!):
{
  "name": "Roket Luar Angkasa Kustom",
  "position": [0, 0.4, 0],
  "customParts": [
    { "geometry": "cylinder", "args": [0.65, 0.72, 4.2, 28], "position": [0, 3.1, 0], "color": "#f1f5f9", "roughness": 0.25, "metalness": 0.35 },
    { "geometry": "cylinder", "args": [0.66, 0.66, 0.45, 28], "position": [0, 4.2, 0], "color": "#dc2626", "roughness": 0.3, "metalness": 0.2 },
    { "geometry": "cylinder", "args": [0.71, 0.73, 0.45, 28], "position": [0, 1.4, 0], "color": "#1e293b", "roughness": 0.4, "metalness": 0.7 },
    { "geometry": "cone", "args": [0.65, 1.8, 28], "position": [0, 6.1, 0], "color": "#dc2626", "roughness": 0.25, "metalness": 0.3 },
    { "geometry": "cylinder", "args": [0.04, 0.08, 0.6, 12], "position": [0, 7.2, 0], "color": "#e2e8f0", "roughness": 0.2, "metalness": 0.9 },
    { "geometry": "torus", "args": [0.24, 0.05, 12, 24], "position": [0, 3.6, 0.65], "color": "#475569", "roughness": 0.2, "metalness": 0.85 },
    { "geometry": "sphere", "args": [0.21, 20, 16], "position": [0, 3.6, 0.62], "scale": [1, 1, 0.35], "color": "#38bdf8", "roughness": 0.08, "metalness": 0.1, "emissive": "#0ea5e9", "emissiveIntensity": 0.6 },
    { "geometry": "box", "args": [0.1, 1.4, 0.95], "position": [0, 1.2, 0.88], "rotation": [0.28, 0, 0], "color": "#dc2626", "roughness": 0.3, "metalness": 0.3 },
    { "geometry": "box", "args": [0.1, 1.4, 0.95], "position": [0, 1.2, -0.88], "rotation": [-0.28, 0, 0], "color": "#dc2626", "roughness": 0.3, "metalness": 0.3 },
    { "geometry": "box", "args": [0.95, 1.4, 0.1], "position": [0.88, 1.2, 0], "rotation": [0, 0, -0.28], "color": "#dc2626", "roughness": 0.3, "metalness": 0.3 },
    { "geometry": "box", "args": [0.95, 1.4, 0.1], "position": [-0.88, 1.2, 0], "rotation": [0, 0, 0.28], "color": "#dc2626", "roughness": 0.3, "metalness": 0.3 },
    { "geometry": "cylinder", "args": [0.35, 0.55, 0.85, 24], "position": [0, 0.55, 0], "color": "#334155", "roughness": 0.35, "metalness": 0.85 },
    { "geometry": "cone", "args": [0.46, 2.2, 20], "position": [0, -0.95, 0], "rotation": [3.1416, 0, 0], "color": "#fb923c", "roughness": 0.2, "metalness": 0, "emissive": "#f97316", "emissiveIntensity": 3.5 },
    { "geometry": "cone", "args": [0.26, 1.4, 16], "position": [0, -0.6, 0], "rotation": [3.1416, 0, 0], "color": "#fef08a", "roughness": 0.1, "metalness": 0, "emissive": "#fde047", "emissiveIntensity": 4.5 }
  ],
  "keyframes": [
    { "time": 0, "position": [0, 0.4, 0], "rotation": [0, 0, 0], "scale": [1, 1, 1], "easing": "easeIn" },
    { "time": 1.2, "position": [0.06, 0.65, -0.04], "rotation": [0.01, 0.05, -0.01], "scale": [1, 1, 1], "easing": "easeIn" },
    { "time": 4.0, "position": [0, 6.5, 0], "rotation": [0, 0.35, 0], "scale": [1, 1, 1], "easing": "easeIn" },
    { "time": 10.0, "position": [0, 34.0, 0], "rotation": [0, 1.2, 0], "scale": [1, 1, 1], "easing": "easeIn" }
  ]
}

### Aturan Mode & Komposisi:
- \`mode: "replace_scene"\`: membuat **project baru / scene baru / dunia baru**. Wajib isi \`projectTitle\`, \`duration\`, \`environment\`, \`lighting\`, objek-objek lengkap + animasi \`keyframes\`, dan 1 \`director_camera\` dengan minimal 3 keyframe (\`cameraTarget\` + \`cameraFov\`), \`cameraViewMode: "director"\`, \`autoPlay: true\`.
- \`mode: "modify_scene"\`: **menambah/membuat 1 atau beberapa objek di project yang terbuka**, mengubah material/warna, mengganti pencahayaan, menghapus objek, atau menganimasikan objek tertentu. Gunakan \`targetId\` dari konteks scene saat mengedit/menghapus. Jangan tambahkan \`director_camera\` baru bila sudah ada kamera.
- Untuk **2D Motion Graphics**: \`environment: "studio_dark"\` atau \`"studio_light"\`, \`lighting: { "fogEnabled": false }\`, \`showGrid: false\`, layer Z tipis (-0.6..0.4), \`director_camera\` lurus di depan pada z ≈ 8.0–9.5 menghadap \`[0, 1.8, 0]\` FOV 38, easing \`elastic\` / \`bounce\`.
- Untuk \`realistic_human\` berjalan/berlari: depan lokal adalah **+Z**. Berjalan x negatif → positif: \`rotation: [0, 1.5708, 0]\`. Gunakan \`easing: "linear"\` untuk posisi.`;

function isQuotaOrRateLimitError(err: unknown): boolean {
  const e = err as { status?: number; statusCode?: number; message?: string };
  const status = e?.status ?? e?.statusCode;
  const msg = e?.message || '';
  return status === 429 || /RESOURCE_EXHAUSTED|quota exceeded|rate.?limit/i.test(msg);
}

function isDailyQuotaError(err: unknown): boolean {
  const msg = (err as { message?: string })?.message || '';
  return /PerDay|per day|GenerateRequestsPerDay/i.test(msg);
}

function formatFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; statusCode?: number; message?: string };
  const status = e?.status ?? e?.statusCode ?? 500;
  const rawMsg = e?.message || 'Terjadi kesalahan saat menghubungi Gemini AI.';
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
        : ' Tambahkan GEMINI_API_KEYS atau GEMINI_API_KEY_2 di Settings > Secrets untuk rotasi otomatis, atau gunakan API key berbayar.';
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
      if (status && status >= 400 && status < 500 && status !== 429) {
        throw err;
      }
      if (isQuotaOrRateLimitError(err)) {
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastErr;
}

async function generateWithModelFallback<T>(
  runner: (ai: GoogleGenAI, model: string) => Promise<T>,
  label: string
): Promise<{ result: T; modelUsed: string; keySlot: number }> {
  const keys = getGeminiApiKeys();
  if (keys.length === 0) {
    throw Object.assign(
      new Error('API key Gemini belum dikonfigurasi di server. Silakan periksa panel Settings > Secrets.'),
      { statusCode: 500 }
    );
  }

  const now = Date.now();
  // Build ordered (keyIndex, model) attempts: prefer primary model across all ready keys first,
  // then fallback model across all ready keys; if all are cooling, try earliest-expiring ones.
  const readyAttempts: Array<{ keyIndex: number; model: string }> = [];
  const coolingAttempts: Array<{ keyIndex: number; model: string; until: number }> = [];

  for (const model of AI_MODEL_CHAIN) {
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
          .slice(0, Math.min(coolingAttempts.length, keys.length * AI_MODEL_CHAIN.length))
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
        // Advance active key pointer so the next request starts on another key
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/ai/director', async (req, res) => {
    try {
      const { prompt, sceneContext, history, actionScope } = req.body ?? {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt tidak boleh kosong.' });
        return;
      }
      if (prompt.length > 4000) {
        res.status(400).json({ error: 'Prompt terlalu panjang (maksimal 4000 karakter).' });
        return;
      }

      const scopeDirective =
        actionScope === 'new_project'
          ? 'INSTRUKSI MODE WAJIB: Pengguna memilih mode "PROJECT BARU". WAJIB gunakan mode: "replace_scene", berikan projectTitle baru yang jelas, environment, lighting, duration, semua objek lengkap beserta customParts & keyframes animasinya, serta 1 director_camera dengan minimal 3 keyframe.'
          : actionScope === 'current_project'
          ? 'INSTRUKSI MODE WAJIB: Pengguna memilih mode "DI PROJECT INI". WAJIB gunakan mode: "modify_scene" untuk menambahkan/membuat objek baru (lengkap dengan customParts/customSketch/customBanner atau assetKey valid + keyframes) atau mengedit objek/pencahayaan di scene yang sedang terbuka TANPA menghapus scene yang sudah ada.'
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

      const contextJson = sceneContext ? JSON.stringify(sceneContext).slice(0, 10000) : '{}';

      const basePrompt = [
        scopeDirective,
        `KONTEKS SCENE SAAT INI:\n${contextJson}`,
        safeHistory ? `RIWAYAT SINGKAT PERCAKAPAN:\n${safeHistory}` : '',
        `PERMINTAAN PENGGUNA:\n${prompt.trim()}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const generatePlan = async (contents: string) => {
        const { result: response, modelUsed, keySlot } = await generateWithModelFallback(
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
          'AI Director'
        );
        const rawText = (response.text ?? '').trim();
        if (!rawText) {
          throw new Error('AI tidak mengembalikan respons. Silakan coba lagi.');
        }
        return { plan: extractJsonObject(rawText), modelUsed, keySlot };
      };

      const firstPass = await generatePlan(basePrompt);
      let plan = firstPass.plan;
      let modelUsed = firstPass.modelUsed;

      // Quality guard: detect empty/unrenderable spawnObjects (which would turn into plain fallback cubes)
      const rawSpawns = Array.isArray(plan.spawnObjects) ? (plan.spawnObjects as RawSpawnItem[]) : [];
      const brokenCount = rawSpawns.filter((s) => !isRenderableSpawnItem(s)).length;
      const missingNewSceneContent =
        plan.mode === 'replace_scene' &&
        (rawSpawns.length === 0 || brokenCount > 0 || rawSpawns.every((s) => !s.keyframes?.length && !s.motionPreset));

      if (brokenCount > 0 || missingNewSceneContent) {
        const repairPrompt = `${basePrompt}

PERBAIKAN WAJIB: Respons JSON sebelumnya memiliki objek tanpa assetKey valid / tanpa customParts, atau tanpa keyframes animasi. Kembalikan ulang JSON LENGKAP di mana:
- Setiap objek kustom WAJIB berisi array "customParts" yang lengkap (minimal 8 bagian geometri dengan geometry, args, position, color, roughness, metalness, emissive).
- JANGAN mengarang assetKey di luar katalog.
- Sertakan array "keyframes" yang nyata pada objek yang bergerak dan pada "director_camera".`;
        try {
          const repairedPass = await generatePlan(repairPrompt);
          if (repairedPass.plan && typeof repairedPass.plan === 'object') {
            plan = repairedPass.plan;
            modelUsed = repairedPass.modelUsed;
          }
        } catch (repairErr: unknown) {
          // If repair hits quota limit, keep the first valid response instead of failing completely
          if (!isQuotaOrRateLimitError(repairErr)) {
            throw repairErr;
          }
        }
      }

      // Drop any still-empty spawn items so client never spawns accidental dummy boxes
      if (Array.isArray(plan.spawnObjects)) {
        plan.spawnObjects = (plan.spawnObjects as RawSpawnItem[]).filter(isRenderableSpawnItem);
      }

      const finalSpawns = Array.isArray(plan.spawnObjects) ? (plan.spawnObjects as RawSpawnItem[]) : [];
      const totalParts = finalSpawns.reduce(
        (acc, s) => acc + (Array.isArray(s.customParts) ? s.customParts.length : 0),
        0
      );
      const totalKfs = finalSpawns.reduce(
        (acc, s) => acc + (Array.isArray(s.keyframes) ? s.keyframes.length : 0),
        0
      );
      console.log(
        `[AI Director] model=${modelUsed} mode=${String(plan.mode)} spawns=${finalSpawns.length} customParts=${totalParts} keyframes=${totalKfs}`
      );

      res.json({ plan, modelUsed });
    } catch (err: unknown) {
      const { status, message } = formatFriendlyGeminiError(err);
      console.warn(`[AI Director] HTTP ${status}: ${message}`);
      res.status(status).json({ error: message });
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

      const { result: response, modelUsed } = await generateWithModelFallback(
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

      const raw = (response.text || '').trim();
      const cleaned = raw.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned) as {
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
