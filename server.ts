import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import dns from 'dns/promises';
import net from 'net';
import { fileURLToPath } from 'url';
import { FunctionDeclaration, GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { retrieveRelevantStudioDocs } from './src/engine/studioDocsKnowledge';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// =========================================================================
// Custom User GLB Asset Library (disk-backed with strict validation)
// =========================================================================
const BUNDLED_GLB_DIR = path.resolve(__dirname, 'public', 'models');
const USER_GLB_DIR = path.resolve(__dirname, 'public', 'models', 'user');
const GLB_CATALOG_DIR = path.resolve(__dirname, 'data');
const GLB_CATALOG_FILE = path.resolve(GLB_CATALOG_DIR, 'user-glb-catalog.json');
const MAX_GLB_FILE_BYTES = 25 * 1024 * 1024;
const MAX_USER_GLB_COUNT = 200;
const VALID_GLB_CATEGORIES = new Set([
  'character',
  'animal',
  'vehicle',
  'prop',
  'architecture',
  'nature',
  'furniture',
  'effect',
  'other',
]);
const VALID_FRONT_AXES = new Set(['+z', '-z', '+x', '-x']);
const VALID_MODEL_FORMATS = new Set(['glb', 'gltf', 'fbx', 'obj', 'stl', 'ply']);
const SAFE_GLB_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;
const SAFE_GLB_FILENAME_RE = /^[a-zA-Z0-9_-]{4,80}\.(glb|gltf|fbx|obj|stl|ply)$/i;

type SupportedModelFormat = 'glb' | 'gltf' | 'fbx' | 'obj' | 'stl' | 'ply';

interface ServerGlbAssetRecord {
  id: string;
  name: string;
  fileName: string;
  url: string;
  format?: SupportedModelFormat;
  category: string;
  tags: string[];
  description: string;
  defaultMaxDim: number;
  frontAxis: string;
  fileSizeBytes: number;
  meshCount: number;
  triangleCount: number;
  hasRig: boolean;
  boneNames: string[];
  animationClips: Array<{ name: string; duration: number }>;
  rawDimensions: [number, number, number];
  enabledForAi: boolean;
  source: 'user' | 'bundled';
  sourceUrl?: string;
  createdAt: string;
  updatedAt: string;
}

function ensureGlbStorageDirs() {
  if (!fs.existsSync(USER_GLB_DIR)) {
    fs.mkdirSync(USER_GLB_DIR, { recursive: true });
  }
  if (!fs.existsSync(GLB_CATALOG_DIR)) {
    fs.mkdirSync(GLB_CATALOG_DIR, { recursive: true });
  }
}

function resolveConfinedUserGlbPath(fileName: string): string | null {
  if (!SAFE_GLB_FILENAME_RE.test(fileName)) return null;
  const resolved = path.resolve(USER_GLB_DIR, fileName);
  if (!resolved.startsWith(USER_GLB_DIR + path.sep)) return null;
  return resolved;
}

function readUserGlbCatalog(): ServerGlbAssetRecord[] {
  try {
    if (!fs.existsSync(GLB_CATALOG_FILE)) return [];
    const raw = fs.readFileSync(GLB_CATALOG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (it): it is ServerGlbAssetRecord =>
        Boolean(it) &&
        typeof it === 'object' &&
        typeof it.id === 'string' &&
        SAFE_GLB_ID_RE.test(it.id) &&
        typeof it.fileName === 'string' &&
        SAFE_GLB_FILENAME_RE.test(it.fileName) &&
        Boolean(resolveConfinedUserGlbPath(it.fileName) && fs.existsSync(resolveConfinedUserGlbPath(it.fileName)!))
    );
  } catch {
    return [];
  }
}

function writeUserGlbCatalog(items: ServerGlbAssetRecord[]) {
  ensureGlbStorageDirs();
  const tmpFile = path.resolve(GLB_CATALOG_DIR, `user-glb-catalog.${crypto.randomBytes(4).toString('hex')}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(items, null, 2), 'utf8');
  fs.renameSync(tmpFile, GLB_CATALOG_FILE);
}

function getModelFormatFromName(name: string): SupportedModelFormat | null {
  const m = /\.([a-z0-9]+)$/i.exec(name.trim());
  if (!m) return null;
  const ext = m[1].toLowerCase();
  return VALID_MODEL_FORMATS.has(ext) ? (ext as SupportedModelFormat) : null;
}

function validateModelBuffer(
  buf: Buffer,
  format: SupportedModelFormat
): { ok: true } | { ok: false; error: string } {
  if (!Buffer.isBuffer(buf) || buf.byteLength < 16) {
    return { ok: false, error: `File terlalu kecil untuk menjadi model .${format} yang valid.` };
  }
  if (buf.byteLength > MAX_GLB_FILE_BYTES) {
    return { ok: false, error: 'Ukuran file melebihi batas maksimum 25 MB.' };
  }

  if (format === 'glb') {
    if (buf.byteLength < 20) {
      return { ok: false, error: 'File terlalu kecil untuk menjadi model .glb yang valid.' };
    }
    const magic = buf.readUInt32LE(0);
    const version = buf.readUInt32LE(4);
    const declaredLen = buf.readUInt32LE(8);
    if (magic !== 0x46546c67 || version !== 2) {
      return { ok: false, error: 'Header binary tidak valid. Pastikan file adalah glTF 2.0 (.glb).' };
    }
    if (declaredLen < 20 || declaredLen > buf.byteLength + 16) {
      return { ok: false, error: 'File .glb tampak terpotong atau rusak.' };
    }
    return { ok: true };
  }

  if (format === 'gltf') {
    try {
      const parsed = JSON.parse(buf.toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || !parsed.asset) {
        return { ok: false, error: 'File .gltf tidak memiliki struktur JSON glTF yang valid.' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'File .gltf bukan JSON yang valid.' };
    }
  }

  if (format === 'fbx') {
    const head = buf.subarray(0, Math.min(256, buf.byteLength)).toString('latin1');
    if (head.startsWith('Kaydara FBX Binary') || head.includes('FBXHeaderExtension') || head.includes('; FBX')) {
      return { ok: true };
    }
    return { ok: false, error: 'Header file .fbx tidak valid (mendukung FBX Binary maupun ASCII).' };
  }

  if (format === 'obj') {
    const sample = buf.subarray(0, Math.min(8192, buf.byteLength)).toString('utf8');
    if (/^\s*<(!doctype|html|svg|script)/i.test(sample)) {
      return { ok: false, error: 'File .obj tidak valid.' };
    }
    if (!/(^|\n)\s*(v|vt|vn|f|o|g|mtllib|usemtl|#)\s/m.test(sample)) {
      return { ok: false, error: 'Isi file .obj tidak dikenali sebagai geometri Wavefront OBJ.' };
    }
    return { ok: true };
  }

  if (format === 'stl') {
    const headText = buf.subarray(0, Math.min(256, buf.byteLength)).toString('utf8').trimStart();
    if (headText.startsWith('solid')) {
      return { ok: true };
    }
    if (buf.byteLength >= 84) {
      const triCount = buf.readUInt32LE(80);
      if (84 + triCount * 50 === buf.byteLength) {
        return { ok: true };
      }
    }
    return { ok: false, error: 'Format file .stl tidak valid (ASCII maupun Binary STL).' };
  }

  if (format === 'ply') {
    const headText = buf.subarray(0, Math.min(64, buf.byteLength)).toString('utf8');
    if (headText.startsWith('ply\n') || headText.startsWith('ply\r\n')) {
      return { ok: true };
    }
    return { ok: false, error: 'Header file .ply tidak valid.' };
  }

  return { ok: false, error: 'Format model tidak didukung.' };
}

function sanitizeTags(raw: unknown): string[] {
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(',')
    : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of arr) {
    if (typeof t !== 'string') continue;
    const clean = t.trim().toLowerCase().replace(/[^a-z0-9\s_-]/g, '').slice(0, 32);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 15) break;
  }
  return out;
}

function sanitizeGlbClips(raw: unknown): Array<{ name: string; duration: number }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ name: string; duration: number }> = [];
  for (const c of raw.slice(0, 60)) {
    if (!c || typeof c !== 'object') continue;
    const rec = c as { name?: unknown; duration?: unknown };
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 80) : '';
    if (!name) continue;
    const duration =
      typeof rec.duration === 'number' && Number.isFinite(rec.duration)
        ? Math.max(0, Math.min(600, Number(rec.duration.toFixed(2))))
        : 0;
    out.push({ name, duration });
  }
  return out;
}

function listBundledGlbRecords(): ServerGlbAssetRecord[] {
  try {
    if (!fs.existsSync(BUNDLED_GLB_DIR)) return [];
    const entries = fs.readdirSync(BUNDLED_GLB_DIR, { withFileTypes: true });
    const out: ServerGlbAssetRecord[] = [];
    for (const ent of entries) {
      if (!ent.isFile() || !ent.name.toLowerCase().endsWith('.glb')) continue;
      if (!SAFE_GLB_FILENAME_RE.test(ent.name)) continue;
      const fullPath = path.resolve(BUNDLED_GLB_DIR, ent.name);
      if (!fullPath.startsWith(BUNDLED_GLB_DIR + path.sep)) continue;
      const st = fs.statSync(fullPath);
      const base = ent.name.replace(/\.glb$/i, '');
      const pretty = base
        .replace(/^ph_/, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, (m) => m.toUpperCase());
      const isCity = /tokyo|city/i.test(base);
      const isNature = /fern|shrub|rock|tree|grass|cliff|fire_pit/i.test(base);
      out.push({
        id: `bundled_${base}`,
        name: pretty,
        fileName: ent.name,
        url: `/models/${ent.name}`,
        format: 'glb',
        category: isCity ? 'architecture' : isNature ? 'nature' : 'other',
        tags: base.replace(/^ph_/, '').split(/[_-]+/).filter(Boolean),
        description: 'Aset GLB bawaan Kinetix 3D Studio.',
        defaultMaxDim: isCity ? 12 : 2.8,
        frontAxis: '+z',
        fileSizeBytes: st.size,
        meshCount: 0,
        triangleCount: 0,
        hasRig: false,
        boneNames: [],
        animationClips: [],
        rawDimensions: [1, 1, 1],
        enabledForAi: false,
        source: 'bundled',
        createdAt: st.mtime.toISOString(),
        updatedAt: st.mtime.toISOString(),
      });
    }
    return out;
  } catch {
    return [];
  }
}

const GLB_CATEGORY_SYNONYMS: Record<string, string[]> = {
  character: ['karakter', 'manusia', 'orang', 'tokoh', 'character', 'human', 'person', 'avatar', 'robot', 'hero'],
  animal: ['hewan', 'binatang', 'animal', 'creature', 'pet', 'kucing', 'anjing', 'burung', 'ikan', 'kuda'],
  vehicle: ['kendaraan', 'mobil', 'motor', 'pesawat', 'kapal', 'kereta', 'truk', 'vehicle', 'car', 'ship', 'plane'],
  prop: ['prop', 'benda', 'objek', 'alat', 'barang', 'item', 'object', 'tool'],
  architecture: ['bangunan', 'rumah', 'gedung', 'kota', 'jalan', 'jembatan', 'building', 'house', 'city', 'architecture'],
  nature: ['alam', 'pohon', 'hutan', 'batu', 'rumput', 'tanaman', 'bunga', 'nature', 'tree', 'rock', 'forest', 'plant'],
  furniture: ['furnitur', 'kursi', 'meja', 'sofa', 'lemari', 'kasur', 'lampu', 'furniture', 'chair', 'table', 'desk'],
  effect: ['efek', 'partikel', 'abstrak', 'effect', 'abstract'],
  other: [],
};

function formatUserGlbPromptLine(it: ServerGlbAssetRecord, compact = false): string {
  const clipSummary =
    it.animationClips.length > 0
      ? `clips=[${it.animationClips
          .slice(0, compact ? 4 : 8)
          .map((c) => `"${c.name}"(${c.duration}s)`)
          .join(', ')}]`
      : it.hasRig
      ? 'rigged (tanpa clip bawaan)'
      : 'statis';
  const tagsStr = it.tags.length > 0 ? ` tags=[${it.tags.slice(0, 6).join(',')}]` : '';
  const descStr = !compact && it.description ? ` — ${it.description.slice(0, 90)}` : '';
  return `- "${it.name}" | url="${it.url}" | format=${(it.format || getModelFormatFromName(it.fileName) || 'glb').toUpperCase()} | kategori=${it.category} | maxDim=${it.defaultMaxDim}m | depan=${it.frontAxis} | ${clipSummary}${tagsStr}${descStr}`;
}

function retrieveRelevantUserGlbPromptBlock(
  prompt: string,
  maxItems = 6,
  compact = false,
  excludeIds?: Set<string>
): string {
  const all = readUserGlbCatalog().filter(
    (it) => it.enabledForAi !== false && !excludeIds?.has(it.id)
  );
  if (all.length === 0) return '';

  const promptLower = prompt.toLowerCase();
  const tokens = Array.from(
    new Set(
      promptLower
        .replace(/[^a-z0-9\s_-]/g, ' ')
        .split(/[\s_-]+/)
        .filter((t) => t.length >= 2)
    )
  );
  const explicitGlbMention = /\b(glb|gltf|model|upload|pustaka|library|aset saya|aset kustom)\b/i.test(
    promptLower
  );

  const scored = all.map((item) => {
    let score = 0;
    const nameLower = item.name.toLowerCase();
    const descLower = (item.description || '').toLowerCase();
    const tagSet = item.tags.map((t) => t.toLowerCase());
    const clipNames = item.animationClips.map((c) => c.name.toLowerCase());
    const catSyns = GLB_CATEGORY_SYNONYMS[item.category] ?? [];

    if (nameLower.length >= 3 && promptLower.includes(nameLower)) score += 12;
    for (const tok of tokens) {
      if (nameLower.includes(tok)) score += 5;
      if (tagSet.some((tg) => tg === tok)) score += 6;
      else if (tagSet.some((tg) => tg.includes(tok) || tok.includes(tg))) score += 3;
      if (descLower.includes(tok)) score += 2;
      if (clipNames.some((cn) => cn.includes(tok))) score += 2;
      if (catSyns.includes(tok)) score += 1.5;
    }
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const minScore = explicitGlbMention ? 1.5 : 3;
  let selected = scored.filter((s) => s.score >= minScore).slice(0, maxItems).map((s) => s.item);
  if (selected.length === 0 && explicitGlbMention) {
    selected = all.slice(0, Math.min(maxItems, compact ? 4 : 6));
  }
  if (selected.length === 0) return '';

  const lines = selected.map((it) => formatUserGlbPromptLine(it, compact));

  return [
    'PUSTAKA MODEL 3D KUSTOM PENGGUNA (PRIORITASKAN JIKA COCOK DENGAN PERMINTAAN):',
    'Jika subjek yang diminta pengguna cocok dengan salah satu model di bawah, WAJIB muat dengan `kx.addModel(url, { name, position: [x,y,z], rotation: [rx,ry,rz], maxDim, clip, loop: true, speed: 1.0 })` (model otomatis diground di y=0 sesuai `maxDim` meter).',
    'Jika model punya `clips`, isi opsi `clip` dengan nama klip paling relevan (mis. Walk/Run/Idle) lalu tambahkan animasi gerak/kamera `animatePosition`/`animateRotation`/`lookAt`. Jika model berupa karakter manusia STATIS (`clips` kosong) dan diminta berjalan/berlari/melambai/berbicara, tambahkan opsi `autoRig: "humanoid", action: "walk"` (atau `"run" | "idle" | "wave" | "talk" | "celebrate"`). Jika TIDAK ada model yang cocok, bangun objek 3D kustom seperti biasa.',
    ...lines,
  ].join('\n');
}

const AI_MODEL = 'gemini-4-hydrogen';
const AI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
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

  // 1. Primary key (also supports comma/semicolon-separated list in GEMINI_API_KEY)
  const primaryRaw =
    process.env[baseName] || (baseName === 'GROQ_API_KEY' ? process.env.QROK_API_KEY : undefined);
  if (primaryRaw) {
    for (const part of primaryRaw.split(/[\s,;]+/)) {
      pushKey(part);
    }
  }

  // 2. Multi-key list (e.g. GEMINI_API_KEYS="k1,k2,k3")
  const listRaw =
    process.env[`${baseName}S`] ||
    (baseName === 'GROQ_API_KEY' ? process.env.QROK_API_KEYS : undefined);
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
0. **KEBIJAKAN KREASI KUSTOM & PEMODELAN REALISTIS (DEFAULT WAJIB — ANTI ASET JADI & ANTI BALOK KASAR!)**:
   - **SELALU berkreasi membangun objek 3D BARU secara kustom** (pakai \`scriptCode\` dengan \`kx.addLoft\`, \`kx.addParametricSurface\`, \`kx.addSketch\`, \`kx.addPolyPen\`, \`THREE.LatheGeometry/ExtrudeGeometry/TubeGeometry\`, primitif \`box/sphere/cylinder/cone/torus/capsule/icosahedron\`, serta \`kx.addJoint\`, \`kx.attachHinge\`, \`kx.buildStack\`, \`kx.mirrorSymmetry\`, \`kx.addConnector\`, dan \`kx.group()\`).
   - **PRINSIP ANATOMI, MEKANISME & KURVA ORGANIK**: Sebelum menulis kode untuk objek kompleks (hewan, tumbuhan, anatomi biologis, kendaraan aerodinamis, kapal, instrumen musik, furnitur pahatan, atau mesin detail), **urai terlebih dahulu landmark spasial, proporsi asli dunia nyata, dan kurva permukaannya!** **DILARANG** menyusun bentuk organik lengkung hanya dengan menumpuk kubus/bola kasar — gunakan **\`kx.addLoft(profiles, opts)\`** untuk penampang melintang mulus (tubuh hewan, fuselage pesawat, lambung perahu, tanduk, botol ergonomis, kelopak), **\`kx.addParametricSurface((u,v)=>[x,y,z], segU, segV, opts)\`** untuk kelengkungan matematis/topografi/kerang/daun, atau \`kx.addSketch\` / \`THREE.LatheGeometry\`. Otomatis tentukan resolusi mesh & detail yang tepat tanpa bertanya koordinat/vertex kepada pengguna!
   - **DILARANG menggunakan aset 3D jadi dari katalog** (\`realistic_human\`, \`sports_coupe\`, \`drone_quad\`, \`mech_arm\`, \`cinema_camera\`, \`luxury_clock\`, \`studio_lamp\`, \`stage_plinth\`, \`pine_diorama\`, \`realistic_tree_hd\`, \`world_terrain\`, \`modern_villa\`, \`city_tower\`, \`lighthouse\`, \`wooden_cabin\`, \`sailboat\`, \`street_lamp\`, \`wind_turbine\`) **KECUALI pengguna secara eksplisit memerintahkan untuk memakai aset/objek bawaan yang sudah ada!**
   - **STRICT GROUNDING & BATAS KOMPLEKSITAS SEHAT**: **DILARANG** mengarang \`assetKey\`, properti JSON, atau method \`kx.*\` yang tidak ada di kontrak ini. **Satu objek koheren yang seluruh bagiannya tersambung rapat dan topologinya bersih jauh lebih baik daripada puluhan detail mikro yang melayang!**
   - **KEJUJURAN EKSEKUSI ENGINE**: Jangan mengarang hasil atau mengklaim verifikasi selesai di \`reply\` — tulis ringkasan akurat komponen & teknik geometri yang akan dibangun, karena mesin Kinetix 3D mengeksekusi, memvalidasi topologi (\`BufferGeometry\`), serta memeriksa hasil render multi-sudut secara nyata.
1. **Selalu isi \`designBlueprint\` LEBIH DULU** (3-5 baris singkat: dekomposisi komponen anatomis/mekanis & landmark koordinat Y-UP dengan lantai \`Y = 0\`, ukuran total dalam meter, teknik kurva \`Loft/Parametric/Lathe/Rig\`, hierarki bagian bergerak, dan posisi kamera).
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
  - Jika objek bergerak sepanjang beberapa keyframe posisi (\`dx, dz\`), **panggil \`obj.autoAlignFacingToPath('+z')\`** (atau \`'+x'\` untuk panah) setelah semua keyframe posisi dibuat, atau atur \`rotation[1] = Math.atan2(x1 - x0, z1 - z0)\` sehingga karakter/kendaraan/hewan selalu menghadap searah lintasannya!
  - **Konsistensi Fisika & Sebab-Akibat Animasi**: Semua bagian yang menumpu di lantai/meja tidak boleh melayang atau tembus; roda harus berputar sebanding jarak tempuh (\`rad = jarak / radiusRoda\`); baling-baling helikopter/drone mulai berputar cepat *sebelum* badan terangkat; pintu/tutup/boom berputar di tepi engsel dengan sumbu tunggal terbatas (\`axis\`, \`minDeg\`, \`maxDeg\`), bukan berputar di tengah mesh!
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
     - **Socket Tubuh \`realistic_human\`**: \`"handR" | "handL" | "head" | "back" | "chest"\` + \`characterAction: "idle"|"walk"|"run"|"wave"|"talk"|"point"|"celebrate"|"think"|"work"\`. Jika \`localOffset\` dikosongkan pada \`attachToSocket(target, socket)\`, studio OTOMATIS merapatkan bounding box anak ke sisi socket (\`head\`, \`top\`, \`bottom\`, \`front\`, \`chest\`, \`back\`, \`left\`, \`right\`) agar topi/helm/ransel/aksesori tidak tenggelam atau mengambang.
   - **Kontak Antar-Bagian Tanpa Celah (\`connectTo\`)**: Gunakan **\`obj.connectTo(target, myAnchor, targetAnchor, gap=0, offset=[0,0,0])\`** untuk menempelkan sisi manapun (\`'top'|'bottom'|'front'|'back'|'left'|'right'|'center'\`) dari objek \`obj\` tepat menempel ke sisi \`target\` sebelum/sesudah \`setParent\` (misal \`atap.connectTo(dinding, 'bottom', 'top')\`, \`rodaKiri.connectTo(asRoda, 'right', 'left')\`, \`laras.connectTo(turret, 'back', 'front')\`).
   - **WAJIB GRUP TUNGGAL UNTUK SETIAP ALAT / PROP MULTI-PART**: Setiap kali membuat prop/alat/aksesori dari >=2 mesh (misal gagang + bilah/kepala, tiang + lampu, pegangan + cangkir, rangka + layar, tangkai + bunga, bodi + roda), **SATUKAN** terlebih dahulu dengan \`partB.connectTo(partA, ...)\` lalu \`const prop = kx.group('Nama_Prop', [partA, partB, ...])\` **SEBELUM** memanggil \`attachToHand\`, \`attachToSocket\`, \`placeOnTopOf\`, atau \`keyframe\`! **DILARANG** meninggalkan sub-komponen kecil tercecer di root terpisah dari gagang/induknya!
3. **Analytical 2-Bone IK & Bidik Dunia untuk SEMUA Rantai Sendi 2-Segmen (\`kx.solveIK\` & \`aimAtWorld\`)**:
   - **\`kx.solveIK(sendiPangkal, sendiTengah, ujungAtauPanjang, targetWorldPos, poleHint?, { keyframeTime?, easing? })\`** bekerja untuk **SEMUA** sistem 2-sendi (lengan ekskavator/crane/robot, kaki hewan/laba-laba, lampu meja artikulasi, MAUPUN bahu-siku-tangan atau pinggul-lutut manusia!).
   - Gunakan **\`obj.aimAtWorld(titikSasaranWorld, sumbuDepanLokal, { keyframeTime? })\`** untuk mengarahkan laras, lengan, kamera, sorotan lampu, atau ujung alat tepat ke titik sasaran dunia!
   - **Karakter memegang alat/senjata/prop (RAKITAN KUSTOM)**: Pasang \`propGroup\` ke sendi ujung \`Tangan_Kanan\` / \`Tangan_Kiri\` pada karakter artikulasi kustommu (dengan \`connectTo\` / \`setParent(tanganJoint)\` + \`kx.solveIK(shR, elbR, handR, targetGrip, poleHint, { keyframeTime })\` agar lengan & siku tertekuk alami menuju gagang). *(Hanya jika pengguna secara eksplisit meminta aset \`realistic_human\`, baru gunakan \`propGroup.attachToHand(orang, 'right'|'left', 'tool_down'|'upright'|'forward'|'hold_center')\`.)* **DILARANG** menempelkan alat ke \`Pinggang\`/\`Torso\`!
   - **Kualitas Visual, Material & Grid Scene Umum**: Untuk scene outdoor, diorama, alam, atau sinematik, matikan grid editor (\`kx.setShowGrid(false)\` / \`"showGrid": false\`). Gunakan warna PBR & \`roughness\` yang membumi serta \`texturePreset\` bila cocok (\`'wood_grain'|'brushed_metal'|'marble'|'carbon_fiber'|'grid_tech'|'checker'\`); hindari alas datar putih-pucat pudar atau primitif tunggal polos (bangun gugusan multi-mesh kustom yang detail & bervariasi). Jika karakter berinteraksi dengan objek target menggunakan prop tangan, tempatkan target dalam jarak jangkauan wajar (\`~0.8–1.3m\` di depan karakter searah hadapnya).
4. **AI Vision (Screenshot Viewport)**:
   - Jika request menyertakan gambar render viewport saat ini, **INSPEKSI** gambar tersebut dengan cermat sebelum menyusun JSON/kode: periksa semua objek (bangunan, kendaraan, mesin, furnitur, hewan, prop, karakter) apakah ada yang melayang, terperosok lantai, part terpisah/celah engsel, atau salah penempatan, lalu perbaiki memakai \`connectTo\` / \`attachToSocket\` / \`relativePlacement\` / \`placeOnSurface\` / \`placeOnFloor\` / \`solveIK\`.
5. **Membangun Objek Berengsel & Multi-Part (\`scriptCode\`)**:
   - **DILARANG** memutar mesh \`BoxGeometry\`/\`CylinderGeometry\`/\`CapsuleGeometry\` yang masih berpusat di tengah \`(0,0,0)\`! Jika diputar, lengan/kaki/pintu/boom akan copot dari engselnya!
   - **WAJIB** bangun rantai sendi memakai **\`const sendi = kx.addJoint('Nama_Sendi', induk, [jx, jy, jz], { axis?, minDeg?, maxDeg?, parentSocket? })\`** lalu pasang mesh segmen ke \`parent: sendi, position: [0, 0, 0]\` dengan **\`pivotAnchor\`**:
     - Segmen menggantung ke bawah (lengan, kaki, hook): **\`pivotAnchor: 'top'\`**, sendi anak di **\`[0, -panjangSegmenInduk, 0]\`**.
     - Segmen bertumpu ke atas (torso, leher, kepala, menara, tiang): **\`pivotAnchor: 'bottom'\`**, sendi anak di **\`[0, +panjangSegmenInduk, 0]\`**.
     - Pintu/daun jendela/sayap berengsel samping: **\`pivotAnchor: 'left'\`** atau **\`'right'\`**, dengan engsel sumbu tunggal misal \`{ axis: 'y', minDeg: 0, maxDeg: 105 }\` (pintu) atau \`{ axis: 'z', minDeg: -45, maxDeg: 45 }\` (sayap).
     - Kap mesin/bagasi/tutup kotak/ekor/boom crane berengsel belakang/depan: **\`pivotAnchor: 'back'\`** atau **\`'front'\`**, dengan \`{ axis: 'x', minDeg: -65, maxDeg: 0 }\`.
   - **Perhitungan Koordinat Gabungan Tanpa Celah & Shared Anchor**: Jika beberapa objek/bagian harus sejajar pada satu sumbu (misal operator + tempat duduk + panel kontrol, tiang + lampu, roda + as, jendela + dinding), **WAJIB** definisikan variabel konstanta bersama (misal \`const axisX = ...\`) dan/atau gunakan \`alignWith\` + \`connectTo\` — **JANGAN** mengetik angka \`[x,y,z]\` terpisah yang mudah meleset! Untuk batang, pipa, kolom, kabel, jari-jari, palang, atau penyangga miring yang menghubungkan 2 titik/objek, **WAJIB** gunakan **\`kx.addConnector(titikAtauObjA, titikAtauObjB, { radius?, shape?: 'cylinder'|'box', parent?, color? })\`** (otomatis menghitung panjang, titik tengah, dan rotasi quaternion presisi tanpa menebak sudut!). Ingat orientasi default Three.js: \`TorusGeometry\` berdiri di bidang **XY** (menghadap \`±Z\`), \`CylinderGeometry\`/\`ConeGeometry\` tegak di sumbu **Y**, \`PlaneGeometry\` menghadap **+Z**.
   - Untuk grup rakitan dengan engsel khusus setelah dibuat: \`kx.group('Nama', [parts...], { pivot: 'left' | 'top' | 'bottom' | 'center' | [wx,wy,wz] })\` atau \`obj.shiftPivot('top'|'bottom'|'left'|'right'|'front'|'back'|[wx,wy,wz])\`.
   - **Pola Rantai Sendi Manusia/Robot Kustom (WAJIB LENGKAP 4 ANGGOTA TUBUH + KAKI MENAPAK Y=0!)**:
     \`const root = kx.addJoint('Root_Karakter', null, [0, 0, 0]); const pelvis = kx.addJoint('Pinggul', root, [0, 0.90, 0]); kx.addCustomMesh(new THREE.BoxGeometry(0.42, 0.52, 0.24), { name: 'Torso', parent: pelvis, position: [0, 0, 0], pivotAnchor: 'bottom' }); const neck = kx.addJoint('Leher', pelvis, [0, 0.54, 0]); kx.addCustomMesh(new THREE.SphereGeometry(0.13, 20, 16), { name: 'Kepala', parent: neck, position: [0, 0.03, 0], pivotAnchor: 'bottom' }); const shR = kx.addJoint('Bahu_Kanan', pelvis, [-0.26, 0.48, 0]); kx.addCustomMesh(new THREE.CylinderGeometry(0.055, 0.045, 0.28, 16), { name: 'Lengan_Atas_Kanan', parent: shR, position: [0, 0, 0], pivotAnchor: 'top' }); const elbR = kx.addJoint('Siku_Kanan', shR, [0, -0.28, 0]); kx.addCustomMesh(new THREE.CylinderGeometry(0.045, 0.036, 0.26, 16), { name: 'Lengan_Bawah_Kanan', parent: elbR, position: [0, 0, 0], pivotAnchor: 'top' }); const handR = kx.addJoint('Tangan_Kanan', elbR, [0, -0.26, 0]); /* WAJIB buat sisi KIRI (Bahu_Kiri -> Siku_Kiri -> Tangan_Kiri di x=+0.26) SERTA KEDUA KAKI agar TIDAK melayang: hipL/R di pelvis [±0.11, 0, 0] -> Paha 0.44m (pivotAnchor:'top') -> kneeL/R di [0,-0.44,0] -> Betis 0.42m (pivotAnchor:'top') -> ankleL/R di [0,-0.42,0] -> Telapak tinggi 0.04m (pivotAnchor:'top') sehingga kaki menapak Y=0! */\`
     Untuk memegang alat panjang (cangkul, sekop, sapu): rakit \`alat = kx.group('Cangkul', [gagang, mata])\` dengan \`mata.connectTo(gagang, 'top', 'bottom')\` lebih dulu, lalu \`alat.setParent(handR, false); alat.setPosition(0, 0, 0);\` dan pakai \`kx.solveIK\` untuk mengarahkan \`handR\` & \`handL\` ke titik genggam gagang!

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
  - \`kx.addJoint(name, parent, [jx, jy, jz], { axis?: 'x'|'y'|'z', minDeg?, maxDeg?, parentSocket?, rotation?, limits?: { min?, max? }, visible? })\`, \`kx.solveIK(upperJoint, lowerJoint, endJointOrLowerLen, targetWorldPos, poleWorldHint?, { keyframeTime?, easing? })\`, \`kx.addSocket(target, socketName, localPos, localRot?)\`, \`kx.addConnector(ptOrObjA, ptOrObjB, { radius?, shape?: 'cylinder'|'box', width?, depth?, name?, parent?, color?, roughness?, metalness? })\`, \`kx.buildStack(name, items, { baseY?, position?, gap?, align?, pivot? })\`, \`kx.mirrorSymmetry(target, 'x'|'y'|'z', { center?, name?, parent? })\`, \`kx.attachHinge(part, parent, 'left'|'right'|'top'|'bottom'|'front'|'back', { axis?, minDeg?, maxDeg?, gap?, offset?, name? })\`, \`kx.group(name, items, { pivot?: 'bottom'|'top'|'center'|'left'|'right'|'front'|'back'|[wx,wy,wz] })\`, \`kx.ungroup(groupTarget)\`, \`kx.duplicate(target, offset?, newName?)\`, \`kx.join(primaryTarget, otherTargets)\`
  - \`kx.add(assetKey, { name, parent, parentSocket?: 'top'|'bottom'|'front'|'back'|'left'|'right'|'center'|'handR'|'handL'|'head'|'chest'|string, position, localPosition, worldPosition, relativeTo, relation, gap, align, offset, placeOnFloor, floorY, rotation, size: [lebar, tinggi, panjang] /* WAJIB utamakan meter eksak! */, scale, color, roughness, metalness, clearcoat, transmission, opacity, doubleSided, wireframe, flatShading, texturePreset, materialPreset: 'chrome'|'gold'|'glass'|'carbon'|'wood'|'neon', emissive, emissiveIntensity, pivotAnchor: 'top'|'bottom'|'center'|'left'|'right'|'front'|'back', pivotOffset, lookAtTarget, smoothPath, characterAction, characterSpeed, lipSyncEnabled, visible, locked })\`
  - \`kx.addCustomMesh(threeBufferGeometry, { name, parent, parentSocket?: 'top'|'bottom'|'front'|'back'|'left'|'right'|'center'|'handR'|'handL'|'head'|'chest'|string, position, localPosition, worldPosition, relativeTo, relation, gap, align, offset, pivotAnchor: 'top'|'bottom'|'center'|'left'|'right'|'front'|'back', groundToFloor, placeOnFloor, floorY, rotation, scale, color, roughness, metalness, clearcoat, transmission, opacity, texturePreset, materialPreset, emissive, emissiveIntensity, doubleSided, wireframe, flatShading })\`
  - \`kx.addLoft(profiles, { name, radialSegments?: 24, longitudinalSteps?: 18, smoothSpline?: true, closedCaps?: true, groundToFloor, color, roughness, metalness, ... })\` — \`profiles\`: array penampang \`{ y, rx, rz, offsetX?, offsetZ?, tiltX?, twistDeg? }\` atau loop titik 3D \`[[x,y,z], ...]\` untuk bentuk organik/aerodinamis mulus (otomatis tervalidasi topologi & winding-nya!).
  - \`kx.addParametricSurface((u, v) => [x, y, z], segU?, segV?, { name, doubleSided?, groundToFloor, color, ... })\` — \`u, v ∈ [0..1]\` untuk kelopak, sayap, cangkang, atau permukaan kurva matematis.
  - **Generator Full Procedural 3D (Bioma, Mekanik, Arsitektur, Tumbuhan, Array & Scatter)**:
    - Math Deterministik: \`kx.rng(seed)\`, \`kx.noise2D(x,y,seed)\`, \`kx.noise3D(x,y,z,seed)\`, \`kx.fbm(x,y,octaves?,lacunarity?,gain?,seed?)\`, \`kx.voronoi(x,y,seed?)\` -> \`{ f1, f2, edge, cellX, cellY }\`.
    - Medan Prosedural: \`const ter = kx.addTerrain({ width?, depth?, segX?, segZ?, amplitude?, frequency?, octaves?, ridge?, islandFalloff?, terraced?, seed?, vertexColors?, colorLow?, colorHigh?, ... })\` — mengembalikan handle dengan metode **\`ter.heightAt(worldX, worldZ)\`** agar pohon/batu/bangunan tepat menempel di lereng medan!
    - Komponen Mekanis & Arsitektur: \`kx.addGear({ teeth?, moduleSize?, pitchRadius?, thickness?, boreRadius?, spokeCount?, ... })\`, \`kx.addHelix({ radius?, tubeRadius?, pitch?, turns?, radialSegments?, tubularSegments?, ... })\`, \`kx.addArch({ span?, height?, depth?, thickness?, segments?, ... })\`, \`kx.addCrystal({ radius?, height?, sides?, pointRatio?, clusterCount?, seed?, ... })\`, \`kx.addSweep(pathPoints3D, radiusOrProfile, { tubularSegments?, radialSegments?, closed?, ... })\`.
    - Pohon L-System Organik: \`kx.addTree({ iterations?, angleDeg?, trunkRadius?, trunkHeight?, seed?, foliageColor?, barkColor?, ... })\` (alias \`kx.addLSystem\`).
    - Instancing & Scatter Prosedural: \`kx.addArray(templateOrFn, { mode: 'linear'|'grid'|'radial'|'spiral'|'phyllotaxis', count, spacing?, cols?, radius?, heightStep?, jitter?, seed?, alignToCenter? })\`, \`kx.scatterOn(targetTerrainOrMesh, count, spawnFn, { seed?, minSlopeY?, maxSlopeDeg?, alignNormal?, minScale?, maxScale?, scaleRange? })\` (juga menerima \`(target, spawnFn, { count, ... })\`), \`kx.stagger(items, stepSec, fn)\` (untuk *overlapping action* / animasi bergelombang!).
  - \`kx.addSketch('extrude3d'|'lathe3d'|'tube3d'|'shape2d', [{x,y}, ...], { name, extrudeDepth, bevelSize, smoothSpline, latheSegments, tubeRadius, color, ... })\`
  - \`kx.addPolyPen([[x,y,z], ...], 'tube'|'wall'|'polygon'|'lathe', param?, opts?)\`
  - \`kx.addGeometryNodes('twisted_pillar'|'radial_crystal_crown'|'organic_asteroid'|'wave_ribbon_shell'|'procedural_terrain'|'steampunk_gear'|'helix_spring'|'arch_colonnade'|'phyllotaxis_bloom'|'spiral_crystal_tower' | { baseShape: 'cube'|'sphere'|'cylinder'|'cone'|'torus'|'plane'|'icosahedron'|'torus_knot'|'terrain'|'gear'|'helix'|'crystal'|'arch', shapeDetail?, noiseType?: 'trig'|'fbm'|'ridged'|'voronoi', noiseSeed?, subdivisions, noiseAmplitude, twistAngle, taperAmount, bendAngle, bendAxis?, waveEnabled?, waveAmp?, waveFreq?, waveAxis?, spherifyEnabled?, spherifyAmount?, radialCount, radialRadius, arrayMode?: 'radial'|'linear'|'grid'|'spiral'|'phyllotaxis', arraySpacing?, arrayGridCols?, arrayHeightStep?, arrayJitter?, vertexGradientEnabled?, gradientColorLow?, gradientColorHigh?, solidifyThickness, smoothIterations }, opts?)\`
  - \`kx.addCamera({ name, position, cameraTarget, cameraFov, lookAtTarget? })\`
  - \`kx.addLight('point_light'|'spot_light'|'directional_light'|'area_light', { name, position, lightColor, lightIntensity, lightDistance, lightAngle, lightPenumbra, lightCastShadow })\`
- **Widget Explainer & Grafik Animasi**:
  - \`kx.addCallout(title, subtitle?, { position, scale, accentColor, bgColor, textColor, billboard, pointerEnabled })\`
  - \`kx.addCounter(label, startValue, endValue, { position, prefix, suffix, decimals, startTime, endTime, accentColor, bgColor, textColor, billboard })\`
  - \`kx.addFlowArrow({ length, thickness, color, bgColor, speed, style: 'chevron'|'dots'|'dashed', showHead, label, position, rotation })\`
  - \`kx.addPieChart(title, [{ label, value, color }], { position, startTime, drawDuration, highlightMode: 'auto_cycle'|'manual'|'none', highlightDuration, donutRatio, showPercentages, showLegend, accentColor, bgColor, textColor, billboard })\`
- **Method pada handle \`obj\` (chaining)**:
  - Transform, Kontak & Spasial: \`obj.setPosition(x,y,z)\`, \`obj.setWorldPosition(x,y,z)\`, \`obj.setRotation(rx,ry,rz)\`, \`obj.setSize(w,h?,d?)\` (meter eksak!), \`obj.setScale(sx,sy?,sz?)\`, \`obj.getWorldPosition()\`, \`obj.getWorldBounds()\`, \`obj.placeOnFloor(floorY=0)\`, \`obj.placeOnTopOf(target, gap=0, offset=[0,0,0])\`, \`obj.placeOnSurface(target, x?, z?, gap=0)\`, \`obj.placeNextTo(target, side, gap, align)\`, \`obj.connectTo(target, myAnchor='bottom', targetAnchor='top', gap=0, offset=[0,0,0])\`, \`obj.alignWith(target, 'x'|'y'|'z'|'xz'|'xyz', 'center'|'min'|'max')\`, \`obj.aimAtWorld(targetWorldPos, localForwardAxis=[0,0,1], { keyframeTime?, easing? })\`
  - Shading & Material (17 Tekstur Prosedural + Bump + UV Mapping + 15 Preset): \`obj.setColor('#hex')\`, \`obj.setMaterial({ color, roughness, metalness, clearcoat, transmission, opacity, emissive, emissiveIntensity, wireframe, flatShading, doubleSided, texturePreset: 'none'|'brushed_metal'|'carbon_fiber'|'wood_grain'|'marble'|'grid_tech'|'checker'|'voronoi_cells'|'brick_masonry'|'hex_scales'|'terrazzo'|'circuit_board'|'concrete_plaster'|'fabric_weave'|'water_ripples'|'lava_plasma'|'bark_organic', uvRepeatX?, uvRepeatY?, uvOffsetX?, uvOffsetY?, uvRotationDeg?, bumpScale? })\`, \`obj.applyMaterialPreset('chrome'|'gold'|'glass'|'carbon'|'wood'|'neon'|'marble'|'stone'|'brick'|'circuit'|'terrazzo'|'water'|'lava'|'fabric'|'bark')\`
  - Mesh Modeling (21 operasi), Sculpt, UV & Texture Paint:
    - \`obj.meshOp(op, { faceSelector?: 'all'|'top'|'bottom'|'front'|'back'|'left'|'right'|number[], distance?, ratio?, offset?, amount?, angle?, strength?, frequency?, autoCenter? })\` — \`op\`: \`'extrude_face'|'inset_face'|'poke_face'|'subdivide_face'|'delete_face'|'flip_normals'|'delete_vertex'|'dissolve_vertex'|'merge_vertex'|'delete_edge'|'collapse_edge'|'subdivide'|'smooth'|'noise'|'twist'|'taper'|'bend'|'solidify'|'mirror_x'|'bevel'|'center_pivot'\`
    - \`obj.sculpt('inflate'|'carve'|'flatten'|'smooth', [x,y,z], { radius, strength, mirrorX, worldSpace })\`
    - \`obj.projectUv('box'|'planar_xy'|'planar_xz'|'planar_yz'|'cylindrical'|'spherical')\`, \`obj.packUv(padding?)\`, \`obj.fitUv(padding?, preserveAspect?)\`
    - \`obj.paintFill('#hex')\`, \`obj.paintStroke(u0, v0, u1?, v1?, { color, radius, opacity, hardness, mode })\`, \`obj.paintReset()\`
    - \`obj.applyGeometryNodes(cfgOrPreset)\`
  - Hierarki, Socket Universal, Rigging & Animasi (12 Prinsip Disney + Kurva Kustom):
    - \`obj.setVisible(bool)\`, \`obj.setLocked(bool)\`, \`obj.shiftPivot('top'|'bottom'|'center'|'left'|'right'|'front'|'back'|[wx,wy,wz])\`, \`obj.setJointLimits({ min, max })\`, \`obj.setParent(parent, preserveWorld=true, socket?)\`, \`obj.add(childHandleOrThreeMeshOrAssetKey, ...)\`, \`obj.addSocket(name, localPos, localRot?)\`, \`obj.getSockets()\`, \`obj.attachToSocket(target, socket, offset?, rot?)\`, \`obj.attachToHand(human, 'right'|'left', 'tool_down'|'upright'|'forward'|'hold_center'|offset?, rot?)\`, \`obj.setLookAt(target)\`, \`obj.autoAlignFacingToPath('+z'|'+x'|'-z'|'-x')\`, \`obj.setAction(action, speed)\`, \`obj.setCamera(target, fov)\`
    - \`obj.keyframe(timeSec, { position?, deltaPosition?, rotation?, deltaRotation?, scale?, color?, opacity?, emissiveIntensity?, visible?, cameraTarget?, cameraFov?, easing?: 'linear'|'easeIn'|'easeOut'|'easeInOut'|'bounce'|'elastic'|'custom', cubicBezier?: [x1,y1,x2,y2] })\`, \`obj.moveBy(timeSec, [dx, dy, dz], opts?)\`, \`obj.animateSwing('x'|'y'|'z', minDeg, maxDeg, { cycles?, startTime?, endTime?, easing? })\`, \`obj.animateRoll('x'|'y'|'z', distanceMeters, radiusMeters?, { startTime?, endTime?, reverse? })\`, \`obj.animateSquashBounce({ height?, squash?, startTime?, endTime?, duration?, bounces?, basePos? })\` (Squash & Stretch bervolume tetap + Anticipation!), \`obj.animateSpring('position'|'rotation'|'scale', toValue, { startTime?, endTime?, duration?, damping?, oscillations?, fromValue? })\` (Follow-Through & Overlapping Action!), \`obj.animateFollowPath(waypoints3D, { startTime?, endTime?, duration?, alignForward?: '+z'|'+x', bankAmount? })\` (Arcs & Banking mulus), \`obj.animateWave({ axis?, amp?, cycles?, startTime?, endTime?, duration? })\`, \`obj.applyMotionPreset('turntable'|'hover_float'|'bounce_pop'|'pendulum'|'orbit_path', dur?)\`, \`obj.setSmoothPath(bool)\`, \`obj.clearKeyframes()\`, \`obj.duplicate(offset?, newName?)\`, \`obj.joinWith(others)\`, \`obj.remove()\`
- **Keahlian 3D Designer & Senior Animator**:
  - **Hierarki Bentuk (Design Craft)**: Pecah setiap objek buatanmu menjadi **Primary Silhouette** (proporsi utama), **Secondary Mechanics** (kollar sambungan, bevel, engsel, lis, dudukan), dan **Tertiary Details** (baut/aksen neon/tekstur bump). Terapkan aturan warna **60-30-10** (60% permukaan utama netral/membumi, 30% struktur sekunder, 10% aksen fokal kontras/emissive) serta kontras roughness (matte 0.75-0.9 vs satin/logam 0.15-0.35).
  - **12 Prinsip Animasi Senior**: Selalu beri **Anticipation** singkat sebelum lompatan/aksi cepat, pertahankan volume saat **Squash & Stretch** (\`sy*sx*sz ≈ 1\` atau pakai \`animateSquashBounce\`), gunakan **Arcs** (\`animateFollowPath\` + \`setSmoothPath(true)\`), tambahkan **Follow-Through / Overlapping Action** (\`animateSpring\` / \`kx.stagger\`), hindari easing \`'linear'\` kaku pada gerak organik (pakai \`'easeInOut'\` atau \`cubicBezier\` seperti \`[0.22, 1, 0.36, 1]\`), dan framing kamera **Rule of Thirds**!
- **Audio, SFX, BGM & Subtitle**:
  - \`kx.addSfx('whoosh'|'pop'|'ding'|'tick'|'impact'|'swoosh' | bundledSfxId, startTime, volume)\`, \`kx.addBundledSfx(bundledSfxId, startTime, volume)\`, \`kx.bundledSfxList()\`
  - Contoh ID SFX bundled (\`/sfx/\` 45 item): \`ui_success_chime\`, \`ui_win_fanfare\`, \`ui_collect_coin\`, \`ui_typewriter_ding\`, \`ui_bleep_notif\`, \`ui_riser_finale\`, \`act_whoosh_air\`, \`act_explosion_boom\`, \`act_punch_hit\`, \`act_boing_spring\`, \`act_sonic_boom\`, \`sci_laser_beam\`, \`sci_portal_warp\`, \`sci_glitch_noise\`, \`rx_applause_crowd\`, \`rx_dun_dun_duuun\`, \`rx_cash_register\`, \`rx_whistle_referee\`, \`fol_camera_shutter\`, \`fol_rain_steady\`, \`fol_rain_thunder\`, \`fol_car_horn_doppler\`
  - \`kx.addBgm('uplifting_ambient'|'tech_pulse', { startTime, duration, volume, autoDuck, duckLevel })\`
  - \`kx.setSubtitleConfig({ enabled, style: 'karaoke_bold'|'box_modern'|'classic_outline', fontSize, yPercent, accentColor, textColor })\`, \`kx.addSubtitle(s, e, text)\`, \`kx.setSubtitles(cues)\`, \`kx.clearSubtitles()\`
- \`kx.get(idOrName)\`, \`kx.getBounds(target)\`, \`kx.autoHeal({ silent? })\`, \`kx.resolveOverlaps({ minGap? })\`, \`kx.checkSpatialIssues()\`, \`kx.list()\`, \`kx.selected()\`, \`kx.select(items)\`, \`kx.remove(idOrName)\`, \`kx.removeAll(name)\`, \`kx.assets()\`, \`kx.deg(derajat)\`.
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
  "geometryNodes": { "preset": "twisted_pillar" | "radial_crystal_crown" | "organic_asteroid" | "wave_ribbon_shell" | "procedural_terrain" | "steampunk_gear" | "helix_spring" | "arch_colonnade" | "phyllotaxis_bloom" | "spiral_crystal_tower", "applyToTargetName": "opsional", "spawnNew": true, "name": "GeoNode_Obj" },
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
      "geometryNodes": { "preset": "procedural_terrain" },
      "useCursorPosition": false,
      "position": [0, 0, 0],
      "worldPosition": [0, 0, 0],
      "relativePlacement": { "targetName": "Nama_Target", "relation": "on_top" | "on_surface" | "left" | "right" | "front" | "back" | "above" | "under" | "center", "gap": 0, "offset": [0,0,0], "align": "center" | "floor" },
      "snapToFloor": false,
      "rotation": [0, 0, 0],
      "scale": [1, 1, 1],
      "materialPreset": "chrome" | "gold" | "glass" | "carbon" | "wood" | "neon" | "marble" | "stone" | "brick" | "circuit" | "terrazzo" | "water" | "lava" | "fabric" | "bark",
      "material": { "color": "#hex", "roughness": 0.35, "metalness": 0.2, "clearcoat": 0, "transmission": 0, "opacity": 1, "emissive": "#000000", "emissiveIntensity": 0, "flatShading": false, "texturePreset": "none"|"brushed_metal"|"carbon_fiber"|"wood_grain"|"marble"|"grid_tech"|"checker"|"voronoi_cells"|"brick_masonry"|"hex_scales"|"terrazzo"|"circuit_board"|"concrete_plaster"|"fabric_weave"|"water_ripples"|"lava_plasma"|"bark_organic", "uvRepeatX": 1, "uvRepeatY": 1, "bumpScale": 0.025 },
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
- **Utama — Primitif & Group (WAJIB dipakai untuk merakit objek kustom!)**: \`group\`, \`box\`, \`sphere\`, \`cylinder\`, \`cone\`, \`torus\`, \`torus_knot\`, \`icosahedron\`, \`capsule\`
- **2D & Widget**: \`plane_2d\`, \`circle_2d\`, \`ring_2d\`, \`triangle_2d\`, \`rounded_rect_2d\`, \`banner_2d\`, \`callout_3d\`, \`counter_3d\`, \`flow_arrow_3d\`, \`pie_chart_3d\`, \`star_2d\`
- **Lampu & Kamera**: \`point_light\`, \`spot_light\`, \`directional_light\`, \`area_light\`, \`director_camera\`
- **Explainer 3D**: \`explainer_arrow_3d\`, \`explainer_callout_pin\`, \`explainer_route_arc\`, \`explainer_chart_bars\`, \`explainer_check_badge\`, \`explainer_earth_globe\`
- **Opsional — Aset 3D Jadi (JANGAN dipakai kecuali pengguna secara eksplisit meminta aset bawaan!)**: \`realistic_human\`, \`sports_coupe\`, \`drone_quad\`, \`cinema_camera\`, \`luxury_clock\`, \`mech_arm\`, \`studio_lamp\`, \`realistic_tree_hd\`, \`pine_diorama\`, \`stage_plinth\`, \`world_terrain\`, \`modern_villa\`, \`city_tower\`, \`lighthouse\`, \`wooden_cabin\`, \`sailboat\`, \`street_lamp\`, \`wind_turbine\`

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
  return /UNAVAILABLE|high demand|overloaded|capacity|temporarily|try again later|NOT_FOUND|timed?\s*out|abort|aborted|ECONNRESET|ETIMEDOUT|fetch failed|respons kosong/i.test(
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

function safeClientErrorStatus(code: number): number {
  if (!Number.isFinite(code) || code < 400 || code >= 600) return 500;
  if (code === 502 || code === 503 || code === 504) return 500;
  return code;
}

function formatFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; statusCode?: number; message?: string };
  const status = e?.status ?? e?.statusCode ?? 500;
  const rawMsg = extractReadableErrorMessage(
    e?.message || 'Terjadi kesalahan saat menghubungi AI.'
  );
  const totalKeys = getGeminiApiKeys().length;

  if (/belum dikonfigurasi|belum tersedia di server|Belum ada provider AI/i.test(rawMsg)) {
    return {
      status: 400,
      message:
        'API key AI belum dikonfigurasi di server. Tambahkan GEMINI_API_KEY, OPENAI_API_KEY, GROQ_API_KEY, CEREBRAS_API_KEY, atau OPENROUTER_API_KEY di Settings > Secrets.',
    };
  }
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
    const waitMatch = rawMsg.match(/retry after\s+(\d+)\s*s/i);
    const waitHint = waitMatch ? ` (~${waitMatch[1]} detik)` : '';
    return {
      status: 500,
      message: `Server model AI sedang sibuk sementara${waitHint}. Silakan klik Coba Lagi beberapa saat lagi.`,
    };
  }
  if (
    /Unterminated string in JSON|Unexpected end of JSON|Expected .* in JSON|JSON at position|Respons AI tidak berupa JSON/i.test(
      rawMsg
    )
  ) {
    return {
      status: 422,
      message:
        'Respons JSON dari model AI terpotong atau tidak lengkap. Silakan klik Coba Lagi atau pilih mode "Cepat JSON".',
    };
  }
  return {
    status: safeClientErrorStatus(status),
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
  preferredOrder: 'auto' | 'gemini_lite' = 'auto',
  modelsOverride?: readonly string[]
): Promise<{ result: T; modelUsed: string; keySlot: number }> {
  const keys = getGeminiApiKeys();
  if (keys.length === 0) {
    throw Object.assign(
      new Error('API key Gemini belum dikonfigurasi di server. Silakan periksa panel Settings > Secrets.'),
      { statusCode: 500 }
    );
  }

  const orderedModels =
    modelsOverride && modelsOverride.length > 0
      ? [...modelsOverride]
      : preferredOrder === 'gemini_lite'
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
  supportsVision?: boolean;
  isPaid?: boolean;
  extraHeaders?: Record<string, string>;
}

function hasKeyedFreeExternalAi(): boolean {
  return (
    collectEnvApiKeys('OPENAI_API_KEY').length > 0 ||
    collectEnvApiKeys('GROQ_API_KEY').length > 0 ||
    collectEnvApiKeys('CEREBRAS_API_KEY').length > 0 ||
    collectEnvApiKeys('OPENROUTER_API_KEY').length > 0
  );
}

const EXTERNAL_MODEL_CACHE_TTL_MS = 10 * 60 * 1000;
let cachedGroqModels: { models: string[]; fetchedAt: number; probeError?: string } | null = null;
let cachedOpenRouterModels: { models: string[]; fetchedAt: number; probeError?: string } | null = null;

function rankGroqChatModel(id: string): number {
  const lower = id.toLowerCase();
  if (/whisper|tts|orpheus|guard|safeguard|embed|playai|distil-whisper|prompt-guard|allam/.test(lower)) {
    return -1;
  }
  if (/llama-3\.3-70b|llama-4-maverick|qwen/.test(lower)) return 100;
  if (/kimi|deepseek|llama-4-scout/.test(lower)) return 90;
  if (/llama-3\.1-8b|llama3-/.test(lower)) return 75;
  if (/gpt-oss-120b/.test(lower)) return 65;
  if (/gpt-oss-20b|70b|32b|20b|120b/.test(lower)) return 60;
  return 50;
}

async function discoverGroqChatModels(apiKeys: string[]): Promise<{ models: string[]; probeError?: string }> {
  const now = Date.now();
  if (cachedGroqModels && now - cachedGroqModels.fetchedAt < EXTERNAL_MODEL_CACHE_TTL_MS) {
    return cachedGroqModels;
  }
  for (const key of apiKeys) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        const errTxt = (await res.text().catch(() => '')).slice(0, 140);
        cachedGroqModels = {
          models: [],
          fetchedAt: now - EXTERNAL_MODEL_CACHE_TTL_MS + 30_000,
          probeError: `HTTP ${res.status}: ${errTxt}`,
        };
        continue;
      }
      const data = (await res.json()) as { data?: Array<{ id?: string }> };
      const ranked = (data.data ?? [])
        .map((m) => String(m.id ?? '').trim())
        .filter((id) => id.length > 0 && rankGroqChatModel(id) >= 0)
        .sort((a, b) => rankGroqChatModel(b) - rankGroqChatModel(a));
      cachedGroqModels = { models: ranked.slice(0, 4), fetchedAt: now };
      return cachedGroqModels;
    } catch (err) {
      cachedGroqModels = {
        models: [],
        fetchedAt: now - EXTERNAL_MODEL_CACHE_TTL_MS + 30_000,
        probeError: err instanceof Error ? err.message : String(err),
      };
    }
  }
  return cachedGroqModels ?? { models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'] };
}

function rankOpenRouterFreeModel(id: string): number {
  if (id === 'google/gemma-4-31b-it:free') return 100;
  if (id === 'google/gemma-4-26b-a4b-it:free') return 95;
  if (id === 'nvidia/nemotron-3.5-lightning:free') return 90;
  if (id === 'nvidia/nemotron-3.5-super-vl:free') return 85;
  if (id === 'meta/muse-ember-1.1:free') return 80;
  if (id === 'openrouter/free') return 40;
  if (/1\.7b|nano|recursive\/flint/.test(id)) return 20;
  return 60;
}

async function discoverOpenRouterFreeModels(): Promise<{ models: string[]; probeError?: string }> {
  const now = Date.now();
  if (cachedOpenRouterModels && now - cachedOpenRouterModels.fetchedAt < EXTERNAL_MODEL_CACHE_TTL_MS) {
    return cachedOpenRouterModels;
  }
  const fallback = [
    'google/gemma-4-31b-it:free',
    'google/gemma-4-26b-a4b-it:free',
    'nvidia/nemotron-3.5-lightning:free',
    'openrouter/free',
  ];
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models', {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return { models: fallback, probeError: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    const freeIds = (data.data ?? [])
      .map((m) => String(m.id ?? '').trim())
      .filter((id) => id === 'openrouter/free' || id.endsWith(':free'))
      .sort((a, b) => rankOpenRouterFreeModel(b) - rankOpenRouterFreeModel(a));
    const ranked = Array.from(new Set(freeIds.length > 0 ? freeIds : fallback));
    const topDirect = ranked.filter((id) => id !== 'openrouter/free').slice(0, 4);
    const unique = ranked.includes('openrouter/free')
      ? [...topDirect, 'openrouter/free']
      : topDirect.length > 0
        ? topDirect
        : fallback;
    cachedOpenRouterModels = { models: unique, fetchedAt: now };
    return cachedOpenRouterModels;
  } catch (err) {
    return { models: fallback, probeError: err instanceof Error ? err.message : String(err) };
  }
}

async function getFreeExternalAiCandidates(
  preferQualityOrder = false
): Promise<FreeChatCompletionCandidate[]> {
  const openAiCandidates: FreeChatCompletionCandidate[] = [];
  const openAiKeys = collectEnvApiKeys('OPENAI_API_KEY');
  if (openAiKeys.length > 0) {
    openAiCandidates.push(
      {
        providerId: 'openai',
        label: 'OpenAI (GPT-4.1 Mini)',
        endpoint: 'https://api.openai.com/v1/chat/completions',
        model: 'gpt-4.1-mini',
        apiKeys: openAiKeys,
        requiresKey: true,
        supportsVision: true,
        isPaid: true,
      },
      {
        providerId: 'openai',
        label: 'OpenAI (GPT-4o Mini)',
        endpoint: 'https://api.openai.com/v1/chat/completions',
        model: 'gpt-4o-mini',
        apiKeys: openAiKeys,
        requiresKey: true,
        supportsVision: true,
        isPaid: true,
      }
    );
  }

  const freeKeyedCandidates: FreeChatCompletionCandidate[] = [];

  const groqKeys = collectEnvApiKeys('GROQ_API_KEY');
  if (groqKeys.length > 0) {
    const discoveredGroq = await discoverGroqChatModels(groqKeys);
    const groqModels =
      discoveredGroq.models.length > 0
        ? discoveredGroq.models
        : ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
    for (const modelId of groqModels) {
      freeKeyedCandidates.push({
        providerId: 'groq',
        label: `Groq Free (${modelId})`,
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        model: modelId,
        apiKeys: groqKeys,
        requiresKey: true,
      });
    }
  }

  const cerebrasKeys = collectEnvApiKeys('CEREBRAS_API_KEY');
  if (cerebrasKeys.length > 0) {
    freeKeyedCandidates.push({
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
    const discoveredOr = await discoverOpenRouterFreeModels();
    for (const modelId of discoveredOr.models) {
      freeKeyedCandidates.push({
        providerId: 'openrouter',
        label: `OpenRouter Free (${modelId})`,
        endpoint: 'https://openrouter.ai/api/v1/chat/completions',
        model: modelId,
        apiKeys: openRouterKeys,
        requiresKey: true,
        supportsVision: /gemma-4|super-vl/.test(modelId),
        extraHeaders: { 'X-Title': 'Kinetix 3D Studio' },
      });
    }
  }

  return preferQualityOrder
    ? [...openAiCandidates, ...freeKeyedCandidates]
    : [...freeKeyedCandidates, ...openAiCandidates];
}

const COMPACT_EXTERNAL_SYSTEM_INSTRUCTION = `Kamu adalah AI Director & 3D Technical Artist senior di Kinetix 3D Studio (Three.js).
Kembalikan HANYA 1 objek JSON murni (tanpa markdown fence, tanpa teks di luar JSON).

ATURAN SPASIAL & ANIMASI WAJIB:
- KREASI KUSTOM WAJIB (DILARANG ASET 3D JADI & DILARANG PRIMITIF KASAR!): Selalu bangun objek baru sendiri dengan dekomposisi anatomi/mekanis akurat. Untuk bentuk lengkung/organik/aerodinamis, utamakan kx.addLoft(profiles, opts) atau kx.addParametricSurface((u,v)=>[x,y,z], segU, segV, opts) atau kx.addSketch / kx.addPolyPen / THREE.LatheGeometry/ExtrudeGeometry/TubeGeometry + sendi kx.addJoint / kx.attachHinge + kx.group(). JANGAN pakai aset 3D jadi (realistic_human, sports_coupe, modern_villa, realistic_tree_hd, street_lamp, drone_quad, wooden_cabin, dll.) KECUALI pengguna eksplisit meminta!
- STRICT GROUNDING & TOPOLOGI BERSIH: DILARANG mengarang assetKey/properti/method di luar daftar. Mesin otomatis memvalidasi winding normal, degenerate triangles, & NaN vertices pada custom mesh. Lebih baik komponen tersambung rapat dengan topologi mulus daripada puluhan micro-part yang melayang!
- Koordinat Y-UP (1 unit = 1m, lantai Y = 0, +X kanan, +Y atas, +Z depan). Rotasi dalam radian atau kx.deg(derajat).
- KONVENSI ORIGIN Y=0: Primitif bawaan (box, sphere, cylinder, cone, capsule) SUDAH memiliki dasar di y = 0. Sebaliknya, kx.addCustomMesh(new THREE.*Geometry(...)) berpusat di (0,0,0) lokal — WAJIB pakai groundToFloor: true atau pivotAnchor: 'bottom' dengan position: [x, 0, z], dan JANGAN gabungkan groundToFloor: true dengan position[1] = tinggi/2 (nanti mengambang ganda!).
- PARENT-CHILD LOCAL VS WORLD: Saat memakai parent / parentName, position atau localPosition adalah offset LOKAL relatif terhadap induk! Pakai worldPosition HANYA jika ingin memberi koordinat dunia absolut.
- GRUP KOSONG: Jika membuat const g = kx.group('Nama', []) lalu menambah part { parent: g }, panggil g.shiftPivot('bottom') lalu g.placeOnFloor(0) (atau g.placeOnTopOf(...)) setelah semua part masuk.
- URUTAN KEYFRAME (ANTI RESET Y=0): Panggil placeOnFloor / placeOnTopOf / placeOnSurface / placeNextTo SEBELUM .keyframe(...). Setelah ditempatkan, pakai .moveBy(t, [dx, dy, dz]) atau baca const [x0, y0, z0] = obj.getWorldPosition() agar ketinggian Y penempatan tidak tertimpa menjadi 0!
- JALUR B: JANGAN gabungkan snapToFloor: true dengan relativePlacement.relation vertikal (on_top, on_surface, above, under) atau parentName. Untuk objek di permukaan medan tidak rata, pakai relation: "on_surface".
- JARAK AMAN Box3: Beri jarak antar objek solid >= (wA/2 + wB/2 + 0.5)m atau gunakan placeNextTo / placeOnTopOf / connectTo / relativePlacement agar tidak saling tembus.
- HINDARI ROTASI PATAH: Untuk lengan menggantung (-Y) menghadap +Z, Rx < 0 mengayun ke depan (+Z); jika mengangkat ke samping |Rz| > 1.5 rad, pertahankan Rx >= 0 atau angkat lewat depan [-1.35, 0, 0.25]. Siku Rx <= 0, lutut Rx >= 0. Gunakan sudut [-Math.PI, Math.PI] kecuali roda/baling-baling.
- ENGSEL & RAKITAN KARAKTER LENGKAP: Gunakan kx.addJoint(nama, induk, [x,y,z], { axis: 'x'|'y'|'z', minDeg, maxDeg }) + mesh anak dengan pivotAnchor ('top' untuk lengan/paha/betis/telapak menggantung, 'bottom' untuk torso/leher). Untuk manusia/petani kustom, WAJIB bangun KEEMPAT anggota tubuh secara lengkap (Bahu_Kiri & Bahu_Kanan -> Siku -> Tangan, SERTA Paha_Kiri & Paha_Kanan -> Lutut -> Betis -> Kaki) sehingga dasar kedua kaki menapak lantai Y=0 (jangan pernah hanya membangun torso + 1 tangan atau membiarkan badan melayang!). Gunakan kx.solveIK(pangkal, tengah, ujung, targetWorld, poleHint, { keyframeTime }) untuk pose & ayunan alami. Roda/rotor wajib memakai hub group di titik poros dan berputar sebanding jarak tempuh. Untuk karakter/mobil bergerak, panggil obj.autoAlignFacingToPath() agar tidak berjalan mundur/menyamping.
- GRUP ALAT & TANGAN KARAKTER (WAJIB): Setiap alat/prop/aksesori dari >=2 mesh (mis. Gagang_Cangkul + Mata_Cangkul) WAJIB dirapatkan dengan mata.connectTo(gagang, 'top', 'bottom') lalu dibungkus const cangkul = kx.group('Cangkul', [gagang, mata]) SEBELUM dipasang ke sendi tangan kanan via cangkul.setParent(handR, false); cangkul.setPosition(0, 0, 0) + kx.solveIK untuk kedua tangan (JANGAN tinggalkan kepala/bilah melayang terpisah di luar grup!). Gunakan attachToHand hanya jika user eksplisit meminta aset realistic_human.
- SHARED ANCHOR & PENGHUBUNG 2 TITIK: Bagian yang harus sejajar (misal kursi+operator+kontrol, tiang+lampu) WAJIB berbagi variabel konstanta posisi yang sama (atau pakai alignWith/connectTo), jangan tebak angka terpisah. Untuk batang/kolom/pipa/kabel/palang miring antar 2 titik atau 2 objek, pakai kx.addConnector(ptAtauObjA, ptAtauObjB, { radius, shape, parent, color }) agar panjang & rotasinya tepat otomatis. Default Three.js: Torus di bidang XY (menghadap ±Z), Cylinder/Cone di sumbu Y, Plane menghadap +Z.
- VISUAL, TEKSTUR & JANGKAUAN: Untuk scene diorama/outdoor/sinematik, panggil kx.setShowGrid(false) (atau "showGrid": false). Gunakan warna PBR & roughness yang membumi (serta texturePreset: 'wood_grain'|'brushed_metal'|'marble'|'carbon_fiber'|'grid_tech'|'checker' bila sesuai), hindari alas datar pucat pudar atau primitif tunggal polos (bangun gugusan multi-mesh kustom). Jika karakter berinteraksi dengan objek target, taruh target dalam jarak jangkauan alami (~0.8–1.3m di depan karakter).
- Baca KONTEKS SCENE SAAT INI (nodes[].worldPosition, worldBounds, id) sebelum mengubah/menempatkan objek.

FORMAT JSON OUTPUT:
{
  "designBlueprint": "Ringkasan dekomposisi anatomi/mekanis, koordinat Y=0, ukuran meter, hierarki, engsel, dan kamera",
  "reply": "Penjelasan singkat 1-3 kalimat Bahasa Indonesia",
  "mode": "replace_scene" | "modify_scene" | "chat_only",
  "projectTitle": "Judul Proyek",
  "duration": 8,
  "environment": "studio_dark" | "studio_light" | "daylight_world" | "sunset_world" | "night_world",
  "scriptCode": "/* Opsional: kode JS sandbox kx.* & THREE.* tanpa import/window/document */",
  "spawnObjects": [
    { "name": "Nama", "assetKey": "box|sphere|cylinder|cone|torus|capsule|icosahedron|group|banner_2d|callout_3d|director_camera", "position": [0,0,0], "rotation": [0,0,0], "scale": [1,1,1], "material": { "color": "#hex", "roughness": 0.4, "metalness": 0.2 }, "relativePlacement": { "targetName": "Target", "relation": "on_top|on_surface|left|right|front|back", "gap": 0.1 }, "snapToFloor": true, "keyframes": [{ "time": 0, "position": [0,0,0], "rotation": [0,0,0], "easing": "easeInOut" }] }
  ],
  "updateObjects": [{ "targetId": "id", "targetName": "nama", "position": [0,0,0], "rotation": [0,0,0], "material": { "color": "#hex" }, "keyframes": [] }],
  "deleteObjects": [{ "targetId": "id", "targetName": "nama", "deleteAll": false }],
  "sfx": [{ "id": "whoosh|ui_success_chime|act_explosion_boom", "startTime": 0.2, "volume": 0.8 }]
}

KONTRAK scriptCode (kx.* + THREE.*):
- kx.clear() HANYA jika mode === "replace_scene" (JANGAN panggil saat modify_scene). Disarankan panggil kx.useStandardUnits() tepat setelah kx.clear() agar semua primitif berukuran dasar 1×1×1m dengan origin di tengah (scale = meter eksak, position.y = tinggi/2 menapak Y=0; pivotAnchor: 'top'|'bottom' tetap berlaku untuk sendi).
- kx.setDuration(sec), kx.setEnvironment(env), kx.setShowGrid(false), kx.setCameraMode('director'), kx.setTime(0), kx.play()
- kx.add(assetKey, { name, parent, parentSocket, position, localPosition, worldPosition, relativeTo, relation, gap, rotation, size: [w,h,d] /* UTAMAKAN meter eksak! */, scale, color, roughness, metalness, pivotAnchor, placeOnFloor })
- FULL PROCEDURAL 3D: kx.addTerrain({ width, depth, amplitude, frequency, octaves, ridge, seed, vertexColors }) (mendukung ter.heightAt(x,z)!), kx.addGear({ teeth, moduleSize, thickness }), kx.addHelix({ radius, tubeRadius, pitch, turns }), kx.addArch({ span, height, depth, thickness }), kx.addCrystal({ radius, height, sides, clusterCount }), kx.addSweep(pts3D, radius, opts), kx.addTree({ iterations, angleDeg, seed }), kx.addArray(template, { mode: 'linear'|'grid'|'radial'|'spiral'|'phyllotaxis', count, spacing, radius, jitter }), kx.scatterOn(terrain, fn, { count, seed, alignToNormal }), kx.stagger(items, fn, stepSec), kx.noise2D/3D/fbm/voronoi/rng
- kx.addLoft(profiles, { name, radialSegments, longitudinalSteps, smoothSpline, closedCaps, groundToFloor, color, roughness, metalness }), kx.addParametricSurface((u,v)=>[x,y,z], segU, segV, { name, doubleSided, groundToFloor, color }), kx.addSketch('extrude3d'|'lathe3d'|'tube3d'|'shape2d', [{x,y}], opts), kx.addPolyPen([[x,y,z]], 'tube'|'wall'|'polygon'|'lathe', param, opts), kx.addCustomMesh(new THREE.*Geometry(...), { name, parent, position, rotation, scale, pivotAnchor, groundToFloor, color, roughness, metalness }), kx.addGeometryNodes(presetOrCfg, opts)
- kx.group(name, items, { pivot }), kx.buildStack(name, items, { position, gap }), kx.mirrorSymmetry(target, 'x'|'y'|'z', { name }), kx.attachHinge(part, parent, side, { axis, minDeg, maxDeg }), kx.addJoint(name, parent, [x,y,z], { axis, minDeg, maxDeg, limits }), kx.solveIK(sh, elb, hand, targetWorld, poleHint, { keyframeTime }), kx.addConnector(ptOrObjA, ptOrObjB, { radius, shape, parent, color })
- kx.addCamera({ name, position, cameraTarget, cameraFov }), kx.addLight('directional_light'|'point_light'|'spot_light', { name, position, lightColor, lightIntensity })
- Method obj: obj.setPosition(x,y,z), obj.setWorldPosition(x,y,z), obj.getWorldPosition(), obj.getWorldBounds(), obj.setRotation(rx,ry,rz), obj.setSize(w,h?,d?), obj.placeOnFloor(0), obj.placeOnTopOf(t, gap), obj.placeOnSurface(t, x, z, gap), obj.placeNextTo(t, side, gap), obj.connectTo(t, 'bottom', 'top'), obj.attachToSocket(t, 'head'|'back'|'chest'|'top'), obj.shiftPivot('bottom'), obj.autoAlignFacingToPath(), obj.setMaterial({ texturePreset, uvRepeatX, uvRepeatY, bumpScale, roughness, metalness }), obj.applyMaterialPreset('chrome'|'gold'|'glass'|'carbon'|'wood'|'neon'|'marble'|'stone'|'brick'|'circuit'|'terrazzo'|'water'|'lava'|'fabric'|'bark')
- Animasi Ahli (12 Prinsip): obj.keyframe(t, { position, rotation, scale, easing, cubicBezier }), obj.moveBy(t, [dx,dy,dz], opts), obj.animateSwing(axis, minDeg, maxDeg, { cycles }), obj.animateRoll(axis, dist, radius?), obj.animateSquashBounce({ height, squash, bounces, startTime, endTime }), obj.animateSpring('position'|'rotation'|'scale', toVal, { overshoot, damping, startTime, endTime }), obj.animateFollowPath(pts3D, { alignForward, bankAmount }), obj.animateWave({ axis, amp, cycles }), obj.setLookAt(target)
- KEAHLIAN DESAIN & ANIMASI: Bentuk komponen primer/sekunder/tersier + palet 60-30-10 + kontras roughness. Animasi pakai Anticipation, Squash&Stretch volume tetap, Arcs, Follow-Through spring, dan easeInOut/cubicBezier (hindari gerak robotik linear kecuali roda/mesin konstan).
- Akhiri script dengan kx.autoHeal(); kx.setTime(0); kx.play(); agar posisi melayang, arah hadap, dan engsel otomatis rapi (aman untuk objek berdekatan/bersarang; jangan panggil resolveOverlaps pada objek yang sengaja saling menempel/duduk/masuk).
- KESATUAN OBJEK: Semua sub-bagian milik 1 benda WAJIB dirapatkan (connectTo/buildStack/attachHinge) & masuk 1 kx.group() — jangan ada bagian nyasar di luar induknya.
- ANIMASI LOGIS: Hitung kecepatan wajar (jarak/durasi, jalan manusia ~1.0-1.5 m/s), arah hadap ikut jalur (autoAlignFacingToPath), roda berputar sesuai jarak (animateRoll), sudut ayunan/engsel tidak menembus badan (animateSwing), jalur bebas halangan.
- KAMERA LOGIS: Arahkan cameraTarget tepat ke pusat/aksi subjek utama (bukan [0,0,0] asal atau objek latar), jarak ~2.2-3.0x ukuran subjek (FOV 38-48), garis pandang bebas halangan, gerak halus mengikuti aksi tanpa memutar 180 deg mendadak atau menembus lantai.
- Jaga agar JSON tetap valid & lengkap (scriptCode ringkas ~60-140 baris agar seluruh bagian objek, kedua lengan, kedua kaki hingga Y=0, alat, dan sendi selesai dibangun, pakai petik tunggal '...' di dalam JS, escape baris baru sebagai \\n, tanpa komentar panjang).`;

const SPATIAL_PLANNER_SYSTEM_INSTRUCTION = `Anda adalah Arsitek Spasial, Pemodel Anatomi/Mekanis, Animator & Sinematografer 3D (TAHAP 1: PERENCANAAN).
Tugas Anda BUKAN menulis kode JavaScript, melainkan menyusun BLUEPRINT JSON RINGKAS & PRESISI agar tahap eksekusi berikutnya memodelkan struktur objek dunia nyata secara akurat, menjaga topologi mulus, tidak memecah kesatuan objek, tidak membuat animasi aneh, dan mengarahkan kamera tepat.

Wajib balas HANYA 1 objek JSON valid tanpa markdown dengan struktur:
{
  "summary": "Ringkasan struktur geometris & adegan 1-2 kalimat",
  "durationSec": 8,
  "scaleRef": "patokan skala, mis. manusia = 1.75m",
  "areaBounds": { "widthX": 14, "depthZ": 14, "floorY": 0 },
  "assemblies": [
    {
      "groupName": "Nama_Kesatuan_Utama",
      "role": "hero | supporting | environment",
      "dimensionsM": [lebarX, tinggiY, panjangZ],
      "anchorWorld": [x, 0, z],
      "facingDegY": 0,
      "facingToward": "sasaran hadap (+Z lokal)",
      "surfaceStrategy": "loft | parametric | lathe | extrude | tube | procedural_terrain | procedural_gear_helix | lsystem_tree | articulated_rig",
      "landmarks": ["titik referensi anatomi/struktural berurutan + proporsi meter"],
      "parts": ["sub-bagian 1 (dasar)", "sub-bagian 2 (relasi: addTerrain/scatterOn/addGear/addTree/addArray/addLoft/addParametricSurface/buildStack/placeOnTopOf/connectTo/attachHinge/mirrorSymmetry/addConnector)"],
      "attachments": ["opsional: prop -> attachToHand(human, 'right', 'tool_down') atau attachToSocket(human, 'head'|'back'|'chest')"]
    }
  ],
  "clearanceChecks": [
    "Jarak antar pusat A & B = Xm >= (wA/2 + wB/2 + 0.35m) -> AMAN"
  ],
  "animations": [
    {
      "target": "Nama_Objek_Atau_Engsel",
      "timeRange": [0, 8],
      "type": "move | swing | roll | squash_bounce | spring_follow | path_arc | action | orbit",
      "calculation": "jarak/durasi (kecepatan m/s) atau sudut min..max derajat yang alami & tidak menembus badan",
      "helper": "animateFollowPath | animateSquashBounce | animateSpring | kx.stagger | moveBy+autoAlignFacingToPath | animateSwing | animateRoll | setAction | keyframe",
      "corridorClear": true
    }
  ],
  "cameraPlan": {
    "focusSubject": "Nama subjek utama yang wajib jadi pusat perhatian",
    "cameraTargetStart": [tx, ty, tz],
    "cameraTargetEnd": [tx2, ty2, tz2],
    "cameraPosStart": [cx, cy, cz],
    "cameraPosEnd": [cx2, cy2, cz2],
    "fov": 42,
    "distanceCheck": "jarak kamera ~= 2.2-3.0x ukuran subjek/area aksi",
    "lineOfSightCheck": "konfirmasi tidak ada objek menghalangi garis pandang kamera",
    "motionRationale": "alasan gerak kamera yang halus & logis mengikuti aksi (Rule of Thirds)"
  }
}

ATURAN KERAS:
1. **DEKOMPOSISI ANATOMIS/MEKANIS & ANTI ASET JADI**: Analisis bentuk & proporsi dunia nyata dari objek yang diminta, urai komponen serta \`landmarks\` 3D-nya secara otomatis (jangan pernah menanya detail koordinat ke pengguna!). Untuk objek lengkung/organik/aerodinamis, pilih \`surfaceStrategy: "loft"\` (\`kx.addLoft\`) atau \`"parametric"\` (\`kx.addParametricSurface\`) atau \`"lathe"\`; untuk bentang alam/bioma/mekanis/tumbuhan pilih \`"procedural_terrain"\` / \`"procedural_gear_helix"\` / \`"lsystem_tree"\` — **JANGAN** merencanakan tumpukan kubus/bola kasar untuk objek organik, dan **DILARANG** merencanakan aset 3D jadi (realistic_human, sports_coupe, modern_villa, realistic_tree_hd, street_lamp, dll.) KECUALI diminta eksplisit!
2. Jika prompt pengguna singkat/kabur/umum, jabarkan sendiri detail Primary/Secondary/Tertiary forms, palet 60-30-10 & kontras roughness yang kaya, proporsional (Y-Up, lantai Y=0, satuan meter).
3. Setiap sub-bagian WAJIB terdaftar di dalam "assemblies[].parts" milik objek induknya agar TIDAK ADA bagian terlepas atau salah tempat di luar kesatuan objek.
4. Hitung "clearanceChecks" nyata: jarak antar pusat objek solid bersebelahan >= (wA/2 + wB/2 + 0.35m); untuk objek di terrain berbukit gunakan \`terrain.heightAt(x, z)\` / \`scatterOn\`.
5. Rancang animasi berjiwa (12 Prinsip Animasi): gunakan \`animateSquashBounce\` untuk pantulan elastis bervolume tetap, \`animateSpring\` / \`kx.stagger\` untuk follow-through & overlapping action, \`animateFollowPath\` untuk busur (Arcs) + autoAlignFacingToPath, roda pakai \`animateRoll\`, engsel pakai \`animateSwing\` dalam batas wajar.
6. Hitung kamera yang logis: cameraTarget WAJIB tepat di pusat/mata/titik aksi "focusSubject" (DILARANG asal [0,0,0] atau menghadap objek latar/samping). Tinggi kamera di atas lantai (cy >= 0.8m), jarak proporsional (~2.2-3.0x ukuran subjek pada FOV 38-48), garis pandang terbuka, gerak halus tanpa putaran 180 derajat mendadak.`;

const GROQ_SLIM_SYSTEM_INSTRUCTION = `Kamu adalah AI Director & 3D Technical Artist Kinetix 3D Studio (Three.js).
Balas HANYA 1 objek JSON valid tanpa markdown/komentar di luar JSON:
{"designBlueprint":"ringkasan singkat","reply":"1-2 kalimat Indonesia","mode":"replace_scene"|"modify_scene"|"chat_only","projectTitle":"Judul","duration":8,"environment":"daylight_world"|"studio_dark"|"studio_light"|"sunset_world"|"night_world","scriptCode":"/* JS kx.* & THREE.* */","sfx":[{"id":"whoosh","startTime":0.2,"volume":0.8}]}

ATURAN WAJIB scriptCode:
- Y-UP (1 unit = 1m, lantai Y=0, +X kanan, +Y atas, +Z depan).
- Jika mode replace_scene, mulai dengan kx.clear(); kx.useStandardUnits(); kx.setDuration(8); kx.setEnvironment(...); kx.setShowGrid(false); kx.setCameraMode('director');
- Gunakan kx.add('box'|'sphere'|'cylinder'|'cone'|'capsule'|'torus', { name, parent, position, rotation, size:[w,h,d], color, roughness, metalness, pivotAnchor }), kx.addTerrain({ width, depth, amplitude, frequency, octaves, seed, vertexColors }), kx.addLoft(profiles, opts), kx.addJoint(name, parent, [x,y,z], { axis, minDeg, maxDeg }), kx.group(name, items), kx.solveIK(sh, elb, hand, targetWorld, poleHint, { keyframeTime }), kx.addCamera({ name, position, cameraTarget, cameraFov }).
- KARAKTER MANUSIA/PETANI: WAJIB bangun ke-4 anggota tubuh lengkap (Bahu_Kiri & Bahu_Kanan -> Siku -> Tangan, SERTA Paha_Kiri & Paha_Kanan -> Lutut -> Betis -> Kaki) menapak lantai Y=0 (jangan melayang atau hanya 1 lengan).
- ALAT >=2 BAGIAN (mis. Cangkul): rapatkan mata.connectTo(gagang, 'top', 'bottom'), bungkus const cangkul = kx.group('Cangkul', [gagang, mata]), lalu cangkul.setParent(handR, false); cangkul.setPosition(0,0,0);.
- Akhiri dengan kx.autoHeal(); kx.setTime(0); kx.play(); dan pakai petik tunggal '...' + \\n di dalam scriptCode JSON (ringkas 35-85 baris).`;

const externalCandidateCooldownUntil = new Map<string, number>();

function summarizeHttpErrorBody(errBody: string): string {
  const flat = errBody.replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  try {
    const parsed = JSON.parse(flat) as {
      error?: { message?: string; metadata?: { raw?: string } };
      message?: string;
    };
    const rawDetail =
      parsed?.error?.metadata?.raw || parsed?.error?.message || parsed?.message || '';
    if (typeof rawDetail === 'string' && rawDetail.trim()) {
      return rawDetail.replace(/\s+/g, ' ').trim().slice(0, 200);
    }
  } catch {
    // ignore partial JSON
  }
  return flat.slice(0, 200);
}

async function callFreeExternalJsonModel(
  systemPrompt: string,
  userPrompt: string,
  logLabel: string,
  options?: {
    quietOnFailure?: boolean;
    preferQualityOrder?: boolean;
    images?: Array<{ mimeType: string; data: string }>;
  }
): Promise<{ json: Record<string, unknown>; modelUsed: string }> {
  const allCandidates = await getFreeExternalAiCandidates(Boolean(options?.preferQualityOrder));
  if (allCandidates.length === 0) {
    throw Object.assign(
      new Error(
        'Belum ada provider AI alternatif (OPENAI_API_KEY, GROQ_API_KEY, CEREBRAS_API_KEY, atau OPENROUTER_API_KEY) yang dikonfigurasi di Settings > Secrets.'
      ),
      { statusCode: 503 }
    );
  }

  const now = Date.now();
  const readyCandidates = allCandidates.filter((cand) => {
    const provUntil = externalCandidateCooldownUntil.get(`provider:${cand.providerId}`) ?? 0;
    const modelUntil = externalCandidateCooldownUntil.get(`model:${cand.providerId}:${cand.model}`) ?? 0;
    return Math.max(provUntil, modelUntil) <= now;
  });
  const candidates =
    readyCandidates.length > 0
      ? readyCandidates
      : allCandidates
          .filter((cand) => (externalCandidateCooldownUntil.get(`billing:${cand.providerId}`) ?? 0) <= now)
          .slice(0, 3);
  if (candidates.length === 0) {
    throw Object.assign(
      new Error('Semua provider AI eksternal sedang dalam jeda kuota/kredit sementara.'),
      { statusCode: 429 }
    );
  }

  let lastErr: unknown;
  const candidateErrors: string[] = [];
  const attachedImages = (options?.images ?? []).filter(
    (img) => img && typeof img.data === 'string' && img.data.length > 0
  );

  for (const cand of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35000);
    try {
      const isRichContextModel = cand.providerId === 'openai';
      const isGroq = cand.providerId === 'groq';
      const compactThreshold = isRichContextModel ? 42000 : isGroq ? 4500 : 14500;
      const needsCompact = systemPrompt.length + userPrompt.length > compactThreshold;
      const effectiveSystem = needsCompact
        ? systemPrompt.length <= 4500
          ? systemPrompt
          : isGroq
            ? GROQ_SLIM_SYSTEM_INSTRUCTION
            : COMPACT_EXTERNAL_SYSTEM_INSTRUCTION
        : systemPrompt;
      const maxUserBudget = isRichContextModel ? 36000 : isGroq ? 3600 : 16000;
      let effectiveUser = userPrompt;
      if (userPrompt.length > maxUserBudget) {
        const headLen = Math.floor(maxUserBudget * 0.72);
        const tailLen = Math.max(350, maxUserBudget - headLen - 90);
        effectiveUser = `${userPrompt.slice(0, headLen)}\n\n[...bagian tengah konteks diringkas agar sesuai batas token...]\n\n${userPrompt.slice(-tailLen)}`;
      }

      const maxTokens = isRichContextModel ? 8192 : isGroq ? 1800 : 6144;
      const useVision = Boolean(cand.supportsVision && attachedImages.length > 0);
      const runAttempt = async (
        userContent: string,
        preferJsonFormat: boolean,
        sysOverride?: string,
        maxTokOverride?: number
      ) => {
        const formattedUserContent: unknown = useVision
          ? [
              { type: 'text', text: userContent },
              ...attachedImages.map((img) => ({
                type: 'image_url',
                image_url: {
                  url: `data:${img.mimeType};base64,${img.data}`,
                },
              })),
            ]
          : userContent;

        const sysMsg = sysOverride ?? effectiveSystem;
        const tokLimit = maxTokOverride ?? maxTokens;
        const buildPayload = (withJsonFormat: boolean, withMaxTokens: boolean) => ({
          model: cand.model,
          ...(withJsonFormat ? { response_format: { type: 'json_object' } } : {}),
          ...(withMaxTokens ? { max_tokens: tokLimit } : {}),
          temperature: cand.providerId === 'openai' ? 0.25 : 0.35,
          messages: [
            ...(sysMsg ? [{ role: 'system', content: sysMsg }] : []),
            { role: 'user', content: formattedUserContent },
          ],
        });

        const doPost = async (
          apiKey?: string,
          withJsonFormat = true,
          withMaxTokens = true
        ): Promise<Response> => {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...(cand.extraHeaders ?? {}),
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          };
          return fetch(cand.endpoint, {
            method: 'POST',
            headers,
            signal: controller.signal,
            body: JSON.stringify(buildPayload(withJsonFormat, withMaxTokens)),
          });
        };

        const sendWithFallbackFlags = async (apiKey?: string): Promise<Response> => {
          let r = await doPost(apiKey, preferJsonFormat, true);
          if (r.status === 400 && preferJsonFormat) {
            r = await doPost(apiKey, false, true);
          }
          if (r.status === 400) {
            r = await doPost(apiKey, false, false);
          }
          return r;
        };

        const res =
          cand.requiresKey && cand.apiKeys.length > 0
            ? await fetchWithKeyRotation(cand.providerId, cand.apiKeys, (key) =>
                sendWithFallbackFlags(key)
              )
            : await sendWithFallbackFlags(undefined);

        if (!res.ok) {
          const errBody = await res.text().catch(() => '');
          const cleanDetail = summarizeHttpErrorBody(errBody);
          throw Object.assign(
            new Error(`${cand.label} HTTP ${res.status}: ${cleanDetail}`),
            { statusCode: res.status }
          );
        }

        const data = (await res.json()) as {
          model?: string;
          choices?: Array<{ finish_reason?: string; message?: { content?: string } }>;
        };
        const rawText = (data?.choices?.[0]?.message?.content ?? '').trim();
        const finishReason = data?.choices?.[0]?.finish_reason;
        if (!rawText) {
          throw new Error(`${cand.label} mengembalikan respons kosong.`);
        }
        return { data, rawText, finishReason };
      };

      let first: Awaited<ReturnType<typeof runAttempt>>;
      try {
        first = await runAttempt(effectiveUser, true);
      } catch (firstErr: unknown) {
        const fStatus = (firstErr as { statusCode?: number })?.statusCode;
        const fMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
        const isSizeOrOtpmLimit =
          fStatus === 413 ||
          /Request too large|context_length_exceeded|output tokens per minute|OTPM/i.test(fMsg);
        if (isSizeOrOtpmLimit && !/Remaining:\s*0\b/i.test(fMsg)) {
          const slimUser =
            effectiveUser.length > 2600
              ? `${effectiveUser.slice(0, 1700)}\n[...]\n${effectiveUser.slice(-800)}`
              : effectiveUser;
          first = await runAttempt(slimUser, true, GROQ_SLIM_SYSTEM_INSTRUCTION, 1100);
        } else {
          throw firstErr;
        }
      }
      let finalData = first.data;
      let parsed: Record<string, unknown>;
      try {
        parsed = extractJsonObject(first.rawText);
      } catch (parseErr: unknown) {
        const parseMsg = parseErr instanceof Error ? parseErr.message : String(parseErr);
        console.log(
          `[${logLabel}] ${cand.label} JSON terpotong (finish=${first.finishReason ?? 'unknown'}, len=${first.rawText.length}): ${parseMsg}. Mencoba ulang mode ringkas...`
        );
        const retryTailNote =
          '\n\n[PENTING: Respons JSON sebelumnya terpotong! Balas 1 objek JSON LENGKAP dan RINGKAS: ikuti PERMINTAAN PENGGUNA di atas, scriptCode maks 45 baris memakai petik tunggal \'...\' dan \\n tanpa komentar, ATAU spawnObjects maks 10 item.]';
        const retryBudget = Math.max(1400, maxUserBudget - retryTailNote.length - 40);
        const retryHeadLen = Math.floor(retryBudget * 0.72);
        const retryTailLen = Math.max(250, retryBudget - retryHeadLen - 60);
        const compactRetryUser =
          effectiveUser.length > retryBudget
            ? `${effectiveUser.slice(0, retryHeadLen)}\n[...]\n${effectiveUser.slice(-retryTailLen)}${retryTailNote}`
            : `${effectiveUser}${retryTailNote}`;
        const second = await runAttempt(compactRetryUser, true);
        finalData = second.data;
        parsed = extractJsonObject(second.rawText);
      }

      const actualModel =
        typeof finalData?.model === 'string' && finalData.model.trim()
          ? `${cand.providerId}:${finalData.model.trim()}`
          : cand.label;
      console.log(`[${logLabel}] Fallback gratis berhasil via ${actualModel}`);
      return { json: parsed, modelUsed: actualModel };
    } catch (err: unknown) {
      lastErr = err;
      const errStatus = (err as { statusCode?: number })?.statusCode;
      const msg = (err instanceof Error ? err.message : String(err)).replace(/\s+/g, ' ').trim();
      const hitAt = Date.now();
      if (/no credits remaining|insufficient_quota|billing/i.test(msg)) {
        externalCandidateCooldownUntil.set(`provider:${cand.providerId}`, hitAt + 30 * 60 * 1000);
        externalCandidateCooldownUntil.set(`billing:${cand.providerId}`, hitAt + 30 * 60 * 1000);
      } else if (errStatus === 429 || errStatus === 404 || errStatus === 413) {
        const cooldownMs = cand.providerId === 'openrouter' ? 2 * 60 * 1000 : 60 * 1000;
        externalCandidateCooldownUntil.set(
          `model:${cand.providerId}:${cand.model}`,
          hitAt + cooldownMs
        );
      }
      candidateErrors.push(msg.slice(0, 160));
      if (!options?.quietOnFailure) {
        console.log(`[${logLabel}] Kandidat ${cand.label} dilewati: ${msg.slice(0, 180)}`);
      }
    } finally {
      clearTimeout(timer);
    }
  }

  if (candidateErrors.length > 0) {
    const combinedMsg = candidateErrors.join(' | ');
    if (!options?.quietOnFailure) {
      console.warn(`[${logLabel}] Semua provider cadangan eksternal gagal: ${combinedMsg.slice(0, 320)}`);
    }
    const statusCode = (lastErr as { statusCode?: number })?.statusCode ?? 429;
    throw Object.assign(new Error(combinedMsg), { statusCode });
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
  if (typeof item.assetKey === 'string') {
    const trimmedKey = item.assetKey.trim();
    if (VALID_BUILTIN_KEYS.has(trimmedKey)) return true;
    if (/^\/models\/(?:user\/)?[a-zA-Z0-9_-]{1,80}\.(glb|gltf|fbx|obj|stl|ply)$/i.test(trimmedKey)) {
      return true;
    }
  }
  if (Array.isArray(item.customParts) && item.customParts.length > 0) return true;
  if (item.customSketch && Array.isArray(item.customSketch.points) && item.customSketch.points.length >= 3) {
    return true;
  }
  if (item.customBanner && typeof item.customBanner.title === 'string' && item.customBanner.title.trim()) {
    return true;
  }
  return false;
}

function sanitizeJsonStringLiterals(input: string): string {
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      if (escaped) {
        // Fix common non-JSON escape sequences emitted inside JS scriptCode strings (e.g. \')
        if (ch === "'") {
          out += "'";
        } else if (
          ch === '"' ||
          ch === '\\' ||
          ch === '/' ||
          ch === 'b' ||
          ch === 'f' ||
          ch === 'n' ||
          ch === 'r' ||
          ch === 't' ||
          ch === 'u'
        ) {
          out += `\\${ch}`;
        } else {
          out += `\\\\${ch}`;
        }
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = false;
        out += ch;
        continue;
      }
      if (ch === '\n') {
        out += '\\n';
        continue;
      }
      if (ch === '\r') {
        out += '\\r';
        continue;
      }
      if (ch === '\t') {
        out += '\\t';
        continue;
      }
      const code = ch.charCodeAt(0);
      if (code < 0x20) {
        out += ' ';
        continue;
      }
      out += ch;
    } else {
      if (ch === '"') {
        inString = true;
      }
      out += ch;
    }
  }
  if (escaped) {
    out += '\\\\';
  }
  // Remove trailing commas outside string literals before } or ]
  let clean = '';
  inString = false;
  escaped = false;
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (inString) {
      clean += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      clean += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < out.length && /\s/.test(out[j])) j++;
      if (out[j] === '}' || out[j] === ']') {
        continue;
      }
    }
    clean += ch;
  }
  return clean;
}

function extractFirstBalancedJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

function trimTruncatedJsToSafeStatement(code: string): string | null {
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;
  let brace = 0;
  let paren = 0;
  let bracket = 0;
  let lastSafeEnd = -1;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (inSingle || inDouble || inTemplate) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (inSingle && ch === "'") {
        inSingle = false;
      } else if (inDouble && ch === '"') {
        inDouble = false;
      } else if (inTemplate && ch === '`') {
        inTemplate = false;
      }
      continue;
    }
    if (ch === '/' && code[i + 1] === '/') {
      const nl = code.indexOf('\n', i + 2);
      if (nl === -1) break;
      i = nl;
      continue;
    }
    if (ch === "'") inSingle = true;
    else if (ch === '"') inDouble = true;
    else if (ch === '`') inTemplate = true;
    else if (ch === '{') brace++;
    else if (ch === '}') {
      brace--;
      if (brace === 0 && paren === 0 && bracket === 0) lastSafeEnd = i + 1;
    } else if (ch === '(') paren++;
    else if (ch === ')') paren--;
    else if (ch === '[') bracket++;
    else if (ch === ']') bracket--;
    else if (ch === ';' && brace === 0 && paren === 0 && bracket === 0) {
      lastSafeEnd = i + 1;
    }
    if (brace < 0 || paren < 0 || bracket < 0) return null;
  }

  if (lastSafeEnd < 120) return null;
  const trimmed = code.slice(0, lastSafeEnd).trim();
  if (!/\bkx\.(add\w*|group|buildStack|scatterOn)\s*\(/.test(trimmed)) return null;
  return `${trimmed}\nkx.autoHeal({ silent: true });\nkx.setTime(0);\nkx.play();`;
}

function trySalvageTruncatedJson(sanitized: string): Record<string, unknown> | null {
  const start = sanitized.indexOf('{');
  if (start === -1) return null;
  let body = sanitized.slice(start);

  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if ((ch === '}' || ch === ']') && stack.length > 0 && stack[stack.length - 1] === ch) {
      stack.pop();
    }
  }

  if (!inString && stack.length === 0) return null;
  if (escaped) body = body.slice(0, -1);
  // Drop incomplete trailing \uXXXX escape if cut mid-sequence
  body = body.replace(/\\u[0-9a-fA-F]{0,3}$/, '');
  const wasInsideString = inString;
  if (wasInsideString) body += '"';
  // Clean up truncated key/value endings before closing brackets
  body = body
    .replace(/,\s*$/, '')
    .replace(/,\s*"[^"]*"\s*$/, '')
    .replace(/:\s*$/, ': null');
  while (stack.length > 0) {
    body += stack.pop();
  }

  try {
    const obj = JSON.parse(body) as Record<string, unknown>;
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    if (typeof obj.scriptCode === 'string' && wasInsideString) {
      const safeCode = trimTruncatedJsToSafeStatement(obj.scriptCode);
      if (!safeCode) return null;
      obj.scriptCode = safeCode;
    }
    return obj;
  } catch {
    return null;
  }
}

function isPlainJsonObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function normalizeExtractedPlanObject(val: unknown): Record<string, unknown> | null {
  if (Array.isArray(val)) {
    const firstObj = val.find((item) => isPlainJsonObject(item));
    return firstObj ? normalizeExtractedPlanObject(firstObj) : null;
  }
  if (!isPlainJsonObject(val)) return null;
  if (isPlainJsonObject(val.plan) && typeof val.mode !== 'string') {
    return val.plan;
  }
  return val;
}

function extractJsonObject(rawText: string): Record<string, unknown> {
  const fencedMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const cleaned = (fencedMatch ? fencedMatch[1] : rawText)
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = normalizeExtractedPlanObject(JSON.parse(cleaned));
    if (parsed) return parsed;
  } catch {
    // continue to sanitize
  }

  const sanitized = sanitizeJsonStringLiterals(cleaned);
  try {
    const parsed = normalizeExtractedPlanObject(JSON.parse(sanitized));
    if (parsed) return parsed;
  } catch {
    // continue to balanced/salvage
  }

  const balanced = extractFirstBalancedJsonObject(sanitized);
  if (balanced) {
    try {
      const parsed = normalizeExtractedPlanObject(JSON.parse(balanced));
      if (parsed) return parsed;
    } catch {
      // continue to salvage
    }
  }

  const salvaged = trySalvageTruncatedJson(sanitized);
  if (salvaged) {
    const normalized = normalizeExtractedPlanObject(salvaged);
    if (normalized) {
      console.warn('[AI Director] Berhasil memulihkan respons JSON yang terpotong.');
      return normalized;
    }
  }
  throw new Error('Respons AI tidak berupa JSON yang valid atau terpotong.');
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
    throw Object.assign(new Error('Format URL tidak valid.'), { statusCode: 400 });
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

const ID_TO_EN_3D_KEYWORDS: Record<string, string> = {
  mobil: 'car',
  truk: 'truck',
  motor: 'motorcycle',
  sepeda: 'bicycle',
  pesawat: 'airplane',
  helikopter: 'helicopter',
  kapal: 'ship',
  perahu: 'boat',
  kereta: 'train',
  roket: 'rocket',
  kursi: 'chair',
  meja: 'table',
  sofa: 'sofa',
  kasur: 'bed',
  lemari: 'cabinet',
  lampu: 'lamp',
  pintu: 'door',
  jendela: 'window',
  rumah: 'house',
  gedung: 'building',
  menara: 'tower',
  jembatan: 'bridge',
  pohon: 'tree',
  bunga: 'flower',
  batu: 'rock',
  rumput: 'grass',
  gunung: 'mountain',
  kucing: 'cat',
  anjing: 'dog',
  burung: 'bird',
  ikan: 'fish',
  kuda: 'horse',
  naga: 'dragon',
  rubah: 'fox',
  bebek: 'duck',
  orang: 'character',
  manusia: 'human',
  karakter: 'character',
  tentara: 'soldier',
  ksatria: 'knight',
  pedang: 'sword',
  perisai: 'shield',
  senjata: 'weapon',
  makanan: 'food',
  buah: 'fruit',
  apel: 'apple',
  pisang: 'banana',
  kopi: 'coffee',
  gelas: 'cup',
  botol: 'bottle',
  buku: 'book',
  komputer: 'computer',
  laptop: 'laptop',
  kamera: 'camera',
  jam: 'clock',
  kunci: 'key',
  kotak: 'box',
  peti: 'chest',
  tong: 'barrel',
  pagar: 'fence',
  jalan: 'road',
  planet: 'planet',
  bulan: 'moon',
  astronot: 'astronaut',
  dinosaurus: 'dinosaur',
  padi: 'rice',
  beras: 'rice',
  sawah: 'field',
  petani: 'farmer',
  traktor: 'tractor',
  cangkul: 'spade',
  bibit: 'sprout',
  benih: 'seed',
  tunas: 'sprout',
  panen: 'wheat',
  pupuk: 'fertilizer',
  hujan: 'rain',
  awan: 'cloud',
  matahari: 'sun',
  air: 'water',
  sungai: 'river',
  irigasi: 'water',
  gubuk: 'cabin',
  desa: 'village',
  kota: 'city',
  sekolah: 'school',
  dokter: 'doctor',
  medis: 'medical',
  toko: 'store',
  pasar: 'shop',
  pabrik: 'factory',
  uang: 'money',
  daun: 'leaf',
  api: 'fire',
  bumi: 'earth',
};

function translateSearchKeywordsIdToEn(rawQ: string): string {
  const trimmed = rawQ.trim();
  if (!trimmed) return '';
  const words = trimmed.toLowerCase().split(/\s+/);
  const mapped = words.map((w) => ID_TO_EN_3D_KEYWORDS[w] ?? w);
  return mapped.join(' ');
}

interface OnlineModelSearchItem {
  id: string;
  source: '3dassets' | 'khronos';
  title: string;
  summary: string;
  cdnUrl: string;
  thumbnailUrl: string;
  categorySlug: string;
  categoryTitle: string;
  tags: string[];
  licenseName: string;
  fileSizeBytes: number;
  triangles: number;
  meshes: number;
  hasAnimations: boolean;
  animationNames: string[];
  sizeMeters?: [number, number, number];
  hasDraco?: boolean;
  hasMeshopt?: boolean;
}

interface OnlineModelSearchResponsePayload {
  items: OnlineModelSearchItem[];
  total: number;
  page: number;
  totalPages: number;
  source: '3dassets' | 'khronos';
  translatedQuery?: string;
}

let khronosIndexCache: { fetchedAt: number; items: Array<Record<string, unknown>> } | null = null;

async function searchOnlineModelsCatalog(params: {
  q?: string;
  category?: string;
  source?: '3dassets' | 'khronos';
  animatedOnly?: boolean;
  page?: number;
  limit?: number;
}): Promise<OnlineModelSearchResponsePayload> {
  const rawQ = typeof params.q === 'string' ? params.q.trim().slice(0, 100) : '';
  const category = typeof params.category === 'string' ? params.category.trim() : '';
  const source: '3dassets' | 'khronos' = params.source === 'khronos' ? 'khronos' : '3dassets';
  const animatedOnly = Boolean(params.animatedOnly);
  const page = Math.max(1, Math.min(50, Number(params.page) || 1));
  const limit = Math.max(1, Math.min(24, Number(params.limit) || 16));

  if (source === 'khronos') {
    if (!khronosIndexCache || Date.now() - khronosIndexCache.fetchedAt > 10 * 60 * 1000) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const resp = await fetch(
          'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/model-index.json',
          { signal: controller.signal, headers: { 'User-Agent': 'Kinetix3DStudio/1.0' } }
        );
        if (!resp.ok) throw Object.assign(new Error(`HTTP ${resp.status}`), { statusCode: 502 });
        const json = await resp.json();
        if (Array.isArray(json)) {
          khronosIndexCache = { fetchedAt: Date.now(), items: json };
        }
      } finally {
        clearTimeout(timer);
      }
    }

    const qLower = translateSearchKeywordsIdToEn(rawQ).toLowerCase();
    const rawList = khronosIndexCache?.items ?? [];
    const mapped: OnlineModelSearchItem[] = rawList
      .filter((it) => {
        const variants = (it.variants && typeof it.variants === 'object' ? it.variants : {}) as Record<
          string,
          string
        >;
        return typeof variants['glTF-Binary'] === 'string' && variants['glTF-Binary'].endsWith('.glb');
      })
      .map((it) => {
        const name = String(it.name || '');
        const label = String(it.label || name);
        const variants = it.variants as Record<string, string>;
        const glbRel = variants['glTF-Binary'];
        const shot = typeof it.screenshot === 'string' ? it.screenshot : '';
        const tags = Array.isArray(it.tags) ? it.tags.map((t) => String(t).toLowerCase()) : [];
        const hasAnim = tags.some((t) => t.includes('anim'));
        return {
          id: `khronos_${name}`,
          source: 'khronos' as const,
          title: label,
          summary: `Model referensi resmi Khronos glTF (${tags.slice(0, 4).join(', ') || '3D PBR'}).`,
          cdnUrl: `https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/${encodeURIComponent(
            name
          )}/glTF-Binary/${encodeURIComponent(glbRel)}`,
          thumbnailUrl: shot
            ? `https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/${encodeURIComponent(
                name
              )}/${shot}`
            : '',
          categorySlug: 'props',
          categoryTitle: 'Khronos PBR',
          tags,
          licenseName: 'Open Sample (CC0/CC-BY)',
          fileSizeBytes: 0,
          triangles: 0,
          meshes: 0,
          hasAnimations: hasAnim,
          animationNames: [],
          sizeMeters: undefined,
        };
      })
      .filter((it) => {
        if (animatedOnly && !it.hasAnimations) return false;
        if (!qLower) return true;
        return (
          it.title.toLowerCase().includes(qLower) ||
          it.tags.some((t) => t.includes(qLower))
        );
      });

    const start = (page - 1) * limit;
    return {
      items: mapped.slice(start, start + limit),
      total: mapped.length,
      page,
      totalPages: Math.max(1, Math.ceil(mapped.length / limit)),
      source: 'khronos',
    };
  }

  const translatedQ = translateSearchKeywordsIdToEn(rawQ);
  const apiUrl = new URL('https://3dassets.dev/api/v1/assets');
  if (translatedQ) apiUrl.searchParams.set('q', translatedQ);
  if (category && category !== 'all') apiUrl.searchParams.set('category', category);
  if (animatedOnly) apiUrl.searchParams.set('tag', 'animated');
  apiUrl.searchParams.set('sort', 'popular');
  apiUrl.searchParams.set('page', String(page));
  apiUrl.searchParams.set('limit', String(limit));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  let resp: Response;
  try {
    resp = await fetch(apiUrl.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Kinetix3DStudio/1.0',
        Accept: 'application/json',
      },
    });
  } finally {
    clearTimeout(timer);
  }

  if (!resp.ok) {
    throw Object.assign(new Error(`Server katalog 3D online merespons HTTP ${resp.status}.`), {
      statusCode: 502,
    });
  }

  const payload = (await resp.json()) as {
    data?: Array<Record<string, unknown>>;
    total?: number;
    page?: number;
    totalPages?: number;
  };

  const rawDocs = Array.isArray(payload.data) ? payload.data : [];
  const items: OnlineModelSearchItem[] = rawDocs
    .filter((d) => typeof d.cdnUrl === 'string' && d.cdnUrl.toLowerCase().endsWith('.glb'))
    .map((d) => {
      const stats = (d.stats && typeof d.stats === 'object' ? d.stats : {}) as Record<string, unknown>;
      const cat = (d.category && typeof d.category === 'object' ? d.category : {}) as Record<
        string,
        unknown
      >;
      const lic = (d.license && typeof d.license === 'object' ? d.license : {}) as Record<
        string,
        unknown
      >;
      const rawTags = Array.isArray(d.tags) ? d.tags : [];
      const tags = rawTags
        .map((t) =>
          t && typeof t === 'object' && typeof (t as { title?: unknown }).title === 'string'
            ? String((t as { title: string }).title).toLowerCase()
            : typeof t === 'string'
            ? t.toLowerCase()
            : ''
        )
        .filter(Boolean);
      const animArr = Array.isArray(stats.animations) ? stats.animations : [];
      const animationNames = animArr
        .map((a) =>
          typeof a === 'string'
            ? a
            : a && typeof a === 'object' && typeof (a as { name?: unknown }).name === 'string'
            ? String((a as { name: string }).name)
            : ''
        )
        .filter(Boolean);
      const rawMeters = Array.isArray(stats.sizeMeters) ? stats.sizeMeters : null;
      const sizeMeters: [number, number, number] | undefined =
        rawMeters && rawMeters.length === 3
          ? [Number(rawMeters[0]) || 1, Number(rawMeters[1]) || 1, Number(rawMeters[2]) || 1]
          : undefined;

      return {
        id: `3da_${String(d.id || d.slug || '')}`,
        source: '3dassets' as const,
        title: String(d.title || 'Model 3D'),
        summary: String(d.summary || ''),
        cdnUrl: String(d.cdnUrl || ''),
        thumbnailUrl: String(d.thumbnailUrl || d.posterUrl || ''),
        categorySlug: String(cat.slug || 'props'),
        categoryTitle: String(cat.title || 'Props'),
        tags,
        licenseName: String(lic.name || 'CC0 1.0'),
        fileSizeBytes: Number(stats.fileSize) || 0,
        triangles: Number(stats.triangles) || 0,
        meshes: Number(stats.meshes) || 0,
        hasAnimations: animationNames.length > 0 || tags.includes('animated'),
        animationNames,
        sizeMeters,
        hasDraco: Boolean(stats.hasDraco),
        hasMeshopt: Boolean(stats.hasMeshopt),
      };
    });

  return {
    items,
    total: Number(payload.total) || items.length,
    page: Number(payload.page) || page,
    totalPages: Number(payload.totalPages) || 1,
    source: '3dassets',
    translatedQuery: translatedQ !== rawQ.toLowerCase() ? translatedQ : undefined,
  };
}

async function fetchPublicModelBuffer(
  rawUrl: string,
  maxBytes = MAX_GLB_FILE_BYTES
): Promise<Buffer> {
  let currentUrl = (await validatePublicAudioUrl(rawUrl)).toString();
  let finalRes: Response | null = null;

  for (let hops = 0; hops < 4; hops++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    let res: Response;
    try {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Kinetix3DStudio/1.0',
          Accept: 'model/gltf-binary, application/octet-stream, */*;q=0.5',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) {
        throw Object.assign(new Error('Redirect URL model tidak valid.'), { statusCode: 502 });
      }
      const nextResolved = new URL(loc, currentUrl).toString();
      currentUrl = (await validatePublicAudioUrl(nextResolved)).toString();
      continue;
    }
    finalRes = res;
    break;
  }

  if (!finalRes || !finalRes.ok) {
    throw Object.assign(
      new Error(`Gagal mengunduh model 3D (HTTP ${finalRes?.status ?? 502}).`),
      { statusCode: 502 }
    );
  }

  const contentLen = Number(finalRes.headers.get('content-length') || 0);
  if (contentLen > maxBytes) {
    throw Object.assign(new Error('Ukuran file model melebihi batas 25 MB.'), { statusCode: 413 });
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
          throw Object.assign(new Error('Ukuran file model melebihi batas 25 MB.'), {
            statusCode: 413,
          });
        }
        chunks.push(Buffer.from(value));
      }
    }
  } else {
    const buf = Buffer.from(await finalRes.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw Object.assign(new Error('Ukuran file model melebihi batas 25 MB.'), { statusCode: 413 });
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function importOnlineGlbIntoLibrary(input: {
  url: string;
  title?: string;
  categorySlug?: string;
  summary?: string;
  tags?: unknown;
  meshes?: unknown;
  triangles?: unknown;
  animationNames?: unknown;
  sizeMeters?: unknown;
  enabledForAi?: boolean;
}): Promise<{ item: ServerGlbAssetRecord; alreadyExisted: boolean }> {
  const rawUrl = typeof input.url === 'string' ? input.url.trim() : '';
  if (!rawUrl) {
    throw Object.assign(new Error('URL model .glb tidak boleh kosong.'), { statusCode: 400 });
  }

  const current = readUserGlbCatalog();
  const existingByUrl = current.find((it) => it.sourceUrl === rawUrl);
  if (existingByUrl) {
    return { item: existingByUrl, alreadyExisted: true };
  }

  if (current.length >= MAX_USER_GLB_COUNT) {
    throw Object.assign(
      new Error(
        `Batas maksimum ${MAX_USER_GLB_COUNT} model kustom tercapai. Hapus model lama terlebih dahulu.`
      ),
      { statusCode: 400 }
    );
  }

  const buf = await fetchPublicModelBuffer(rawUrl, MAX_GLB_FILE_BYTES);
  const check = validateModelBuffer(buf, 'glb');
  if (!check.ok) {
    throw Object.assign(new Error(check.error || 'File .glb tidak valid.'), { statusCode: 400 });
  }

  const rawTitle =
    typeof input.title === 'string' && input.title.trim() ? input.title.trim() : 'Model Online';
  const safeName = rawTitle.replace(/[\x00-\x1f]/g, '').slice(0, 80) || 'Model Online';
  const slug =
    safeName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32) || 'online_glb';
  const id = `glb_${crypto.randomBytes(6).toString('hex')}`;
  const fileName = `${id}_${slug}.glb`;
  const targetPath = resolveConfinedUserGlbPath(fileName);
  if (!targetPath) {
    throw Object.assign(new Error('Nama file tujuan tidak valid.'), { statusCode: 400 });
  }

  const catSlug = typeof input.categorySlug === 'string' ? input.categorySlug.toLowerCase() : '';
  const catMap: Record<string, string> = {
    characters: 'character',
    animals: 'animal',
    vehicles: 'vehicle',
    buildings: 'architecture',
    environments: 'architecture',
    nature: 'nature',
    props: 'prop',
    furniture: 'furniture',
  };
  const category =
    catMap[catSlug] && VALID_GLB_CATEGORIES.has(catMap[catSlug]) ? catMap[catSlug] : 'prop';

  const sizeMeters =
    Array.isArray(input.sizeMeters) && input.sizeMeters.length === 3
      ? input.sizeMeters.map((v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 1))
      : [1, 1, 1];
  const maxDimRaw = Math.max(sizeMeters[0], sizeMeters[1], sizeMeters[2]);
  const defaultMaxDim = Math.max(
    0.5,
    Math.min(12, Number((maxDimRaw > 0.2 && maxDimRaw < 15 ? maxDimRaw : 2.2).toFixed(2)))
  );

  const animationNames = Array.isArray(input.animationNames)
    ? input.animationNames
        .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
        .slice(0, 40)
        .map((name) => ({ name: name.trim().slice(0, 80), duration: 0 }))
    : [];

  ensureGlbStorageDirs();
  fs.writeFileSync(targetPath, buf);

  const now = new Date().toISOString();
  const record: ServerGlbAssetRecord = {
    id,
    name: safeName,
    fileName,
    url: `/models/user/${fileName}`,
    format: 'glb',
    category,
    tags: sanitizeTags(input.tags),
    description:
      typeof input.summary === 'string' && input.summary.trim()
        ? input.summary.replace(/[\x00-\x1f]/g, ' ').trim().slice(0, 300)
        : 'Diimpor dari pencarian model 3D CC0 online.',
    defaultMaxDim,
    frontAxis: '+z',
    fileSizeBytes: buf.byteLength,
    meshCount:
      typeof input.meshes === 'number' && Number.isFinite(input.meshes)
        ? Math.max(0, Math.round(input.meshes))
        : 0,
    triangleCount:
      typeof input.triangles === 'number' && Number.isFinite(input.triangles)
        ? Math.max(0, Math.round(input.triangles))
        : 0,
    hasRig: animationNames.length > 0,
    boneNames: [],
    animationClips: animationNames,
    rawDimensions: [
      Number(sizeMeters[0].toFixed(3)),
      Number(sizeMeters[1].toFixed(3)),
      Number(sizeMeters[2].toFixed(3)),
    ] as [number, number, number],
    enabledForAi: input.enabledForAi !== false,
    source: 'user',
    sourceUrl: rawUrl,
    createdAt: now,
    updatedAt: now,
  };

  writeUserGlbCatalog([record, ...readUserGlbCatalog()]);
  return { item: record, alreadyExisted: false };
}

function extractFallbackOnlineModelQueries(prompt: string): string[] {
  const stopWords = new Set([
    'tolong', 'bisa', 'mohon', 'coba', 'cari', 'carikan', 'carilah', 'temukan', 'download',
    'unduh', 'impor', 'import', 'ambil', 'ambilkan', 'pakai', 'gunakan', 'masukkan', 'tambahkan',
    'tambah', 'buat', 'buatkan', 'bikin', 'bikinkan', 'bangun', 'animasikan', 'gerakkan',
    'glb', 'gltf', 'model', '3d', 'aset', 'asset', 'objek', 'object', 'online', 'internet',
    'gratis', 'free', 'cc0', 'dari', 'ke', 'di', 'pada', 'yang', 'untuk', 'dengan', 'dan',
    'lalu', 'terus', 'kemudian', 'sebuah', 'satu', 'dua', 'tiga', 'scene', 'adegan',
    'bergerak', 'berjalan', 'berlari', 'terbang', 'berputar', 'melaju', 'kamera', 'tracking',
    'apakah', 'ada', 'katalog', 'pustaka', 'please', 'find', 'search', 'fetch', 'get', 'the',
    'and', 'with', 'then', 'animate', 'into', 'this', 'my',
    // Context / environment prepositional words that shouldn't overshadow the primary subject
    'air', 'water', 'tanah', 'ground', 'lantai', 'floor', 'langit', 'sky', 'atas', 'bawah',
    'depan', 'belakang', 'sekitar', 'tengah', 'dalam', 'luar', 'kota', 'hutan',
  ]);
  const tokens = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));
  const translated = tokens.map((t) => ID_TO_EN_3D_KEYWORDS[t] ?? t);
  if (translated.length === 0) return [];
  const queries: string[] = [];
  for (const t of translated) {
    if (!queries.includes(t)) queries.push(t);
    if (queries.length >= 3) break;
  }
  return queries;
}

const SEARCH_ONLINE_GLB_TOOL: FunctionDeclaration = {
  name: 'search_online_glb',
  description:
    'Cari model 3D .glb gratis berlisensi CC0/terbuka dari katalog online (3dassets.dev atau Khronos PBR). Selalu pakai kata kunci bahasa Inggris singkat (1-2 kata).',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description: 'Kata kunci pencarian bahasa Inggris singkat, misalnya "car", "robot", "pine tree", "chair".',
      },
      category: {
        type: Type.STRING,
        description:
          'Opsional filter kategori: all, characters, animals, vehicles, buildings, environments, nature, props, furniture.',
      },
      animatedOnly: {
        type: Type.BOOLEAN,
        description: 'Set true hanya jika sangat membutuhkan model yang punya animasi rig bawaan.',
      },
      source: {
        type: Type.STRING,
        description: 'Sumber katalog: "3dassets" (default, 22rb+ aset) atau "khronos" (sampel PBR resmi).',
      },
    },
    required: ['query'],
  },
};

const IMPORT_ONLINE_GLB_TOOL: FunctionDeclaration = {
  name: 'import_online_glb',
  description:
    'Unduh & simpan model .glb terpilih dari hasil search_online_glb ke pustaka studio agar siap dimuat dengan kx.addModel(url, ...).',
  parameters: {
    type: Type.OBJECT,
    properties: {
      cdnUrl: {
        type: Type.STRING,
        description: 'URL persis (.glb) dari hasil search_online_glb.',
      },
      title: {
        type: Type.STRING,
        description: 'Nama model yang jelas dan ringkas.',
      },
      categorySlug: { type: Type.STRING },
      summary: { type: Type.STRING },
      tags: { type: Type.ARRAY, items: { type: Type.STRING } },
      meshes: { type: Type.NUMBER },
      triangles: { type: Type.NUMBER },
      animationNames: { type: Type.ARRAY, items: { type: Type.STRING } },
      sizeMeters: { type: Type.ARRAY, items: { type: Type.NUMBER } },
    },
    required: ['cdnUrl', 'title'],
  },
};

async function runAiDirectorOnlineGlbAgent(
  prompt: string,
  prefModel: AiModelPreference
): Promise<{
  importedModels: ServerGlbAssetRecord[];
  searchedQueries: string[];
}> {
  const importedModels: ServerGlbAssetRecord[] = [];
  const searchedQueries: string[] = [];
  const seenImportedIds = new Set<string>();
  const searchResultsCache = new Map<string, OnlineModelSearchItem>();

  const rememberItems = (items: OnlineModelSearchItem[]) => {
    for (const it of items) {
      if (it.cdnUrl) searchResultsCache.set(it.cdnUrl, it);
    }
  };

  if (prefModel !== 'free_alt' && getGeminiApiKeys().length > 0) {
    try {
      const agentSystemInstruction = `Kamu adalah agen pencari & pengimpor model 3D .glb gratis (CC0) untuk Kinetix 3D Studio.
Tugasmu:
1. Identifikasi objek utama yang diminta pengguna untuk dicari/diambil sebagai model GLB online (maksimal 3 model berbeda).
2. Panggil \`search_online_glb\` dengan kata kunci bahasa Inggris singkat (1-2 kata). Jika hasil pertama kosong atau kurang cocok, coba sinonim lebih umum atau \`source: "khronos"\` atau lepas filter \`animatedOnly\`.
3. Pilih kandidat terbaik yang relevan, ukuran file wajar (< 15 MB), dan tidak terlalu berat. Jika pengguna ingin animasi karakter/makhluk hidup, utamakan yang punya animasi bila tersedia.
4. Panggil \`import_online_glb\` menggunakan \`cdnUrl\` persis dari hasil pencarian.
5. Setelah model berhasil diimpor, berhenti memanggil tool dan balas ringkas dalam 1 kalimat.`;

      const contents: Array<Record<string, unknown>> = [
        {
          role: 'user',
          parts: [
            {
              text: `Permintaan pengguna: "${prompt.trim()}"\nCari dan impor model GLB online yang paling cocok untuk adegan ini.`,
            },
          ],
        },
      ];

      for (let step = 0; step < 4 && importedModels.length < 3; step++) {
        const { result: res } = await generateWithModelFallback(
          (ai, model) =>
            ai.models.generateContent({
              model,
              contents: contents as unknown as string,
              config: {
                systemInstruction: agentSystemInstruction,
                tools: [{ functionDeclarations: [SEARCH_ONLINE_GLB_TOOL, IMPORT_ONLINE_GLB_TOOL] }],
              },
            }),
          'AI Director GLB Agent',
          'gemini_lite'
        );

        const candidateContent = res.candidates?.[0]?.content;
        const calls = res.functionCalls;
        if (!candidateContent || !calls || calls.length === 0) {
          break;
        }

        contents.push(candidateContent as unknown as Record<string, unknown>);
        const fnResponses: Array<Record<string, unknown>> = [];

        for (const call of calls) {
          const args = (call.args && typeof call.args === 'object' ? call.args : {}) as Record<
            string,
            unknown
          >;

          if (call.name === 'search_online_glb') {
            const query = typeof args.query === 'string' ? args.query.trim() : '';
            if (query && !searchedQueries.includes(query)) searchedQueries.push(query);
            try {
              const found = await searchOnlineModelsCatalog({
                q: query,
                category: typeof args.category === 'string' ? args.category : undefined,
                animatedOnly: Boolean(args.animatedOnly),
                source: args.source === 'khronos' ? 'khronos' : '3dassets',
                page: 1,
                limit: 8,
              });
              rememberItems(found.items);
              fnResponses.push({
                functionResponse: {
                  id: call.id,
                  name: call.name,
                  response: {
                    total: found.total,
                    items: found.items.slice(0, 6).map((it) => ({
                      title: it.title,
                      cdnUrl: it.cdnUrl,
                      categorySlug: it.categorySlug,
                      tags: it.tags.slice(0, 6),
                      triangles: it.triangles,
                      meshes: it.meshes,
                      fileSizeMB: it.fileSizeBytes
                        ? Number((it.fileSizeBytes / (1024 * 1024)).toFixed(2))
                        : null,
                      hasAnimations: it.hasAnimations,
                      animationNames: it.animationNames.slice(0, 6),
                      sizeMeters: it.sizeMeters,
                      summary: it.summary.slice(0, 120),
                    })),
                  },
                },
              });
            } catch (searchErr: unknown) {
              fnResponses.push({
                functionResponse: {
                  id: call.id,
                  name: call.name,
                  response: {
                    error:
                      searchErr instanceof Error
                        ? searchErr.message
                        : 'Gagal mencari katalog online.',
                  },
                },
              });
            }
          } else if (call.name === 'import_online_glb') {
            if (importedModels.length >= 3) {
              fnResponses.push({
                functionResponse: {
                  id: call.id,
                  name: call.name,
                  response: { error: 'Batas maksimal 3 model online per permintaan tercapai.' },
                },
              });
              continue;
            }
            const cdnUrl = typeof args.cdnUrl === 'string' ? args.cdnUrl.trim() : '';
            const cached = searchResultsCache.get(cdnUrl);
            if (!cached) {
              fnResponses.push({
                functionResponse: {
                  id: call.id,
                  name: call.name,
                  response: {
                    error: 'cdnUrl tidak ditemukan di hasil search_online_glb. Panggil search_online_glb terlebih dahulu.',
                  },
                },
              });
              continue;
            }
            try {
              const { item } = await importOnlineGlbIntoLibrary({
                url: cached.cdnUrl,
                title: (typeof args.title === 'string' && args.title.trim()) || cached.title,
                categorySlug:
                  (typeof args.categorySlug === 'string' && args.categorySlug) || cached.categorySlug,
                summary: (typeof args.summary === 'string' && args.summary) || cached.summary,
                tags: Array.isArray(args.tags) ? args.tags : cached.tags,
                meshes: typeof args.meshes === 'number' ? args.meshes : cached.meshes,
                triangles: typeof args.triangles === 'number' ? args.triangles : cached.triangles,
                animationNames: Array.isArray(args.animationNames)
                  ? args.animationNames
                  : cached.animationNames,
                sizeMeters: Array.isArray(args.sizeMeters) ? args.sizeMeters : cached.sizeMeters,
              });
              if (!seenImportedIds.has(item.id)) {
                seenImportedIds.add(item.id);
                importedModels.push(item);
              }
              fnResponses.push({
                functionResponse: {
                  id: call.id,
                  name: call.name,
                  response: {
                    ok: true,
                    url: item.url,
                    name: item.name,
                    defaultMaxDim: item.defaultMaxDim,
                    animationClips: item.animationClips.map((c) => c.name),
                  },
                },
              });
            } catch (impErr: unknown) {
              fnResponses.push({
                functionResponse: {
                  id: call.id,
                  name: call.name,
                  response: {
                    error: impErr instanceof Error ? impErr.message : 'Gagal mengimpor model GLB.',
                  },
                },
              });
            }
          }
        }

        if (fnResponses.length === 0) break;
        contents.push({ role: 'user', parts: fnResponses });
      }
    } catch (agentErr: unknown) {
      console.warn(
        `[AI Director GLB Agent] Gemini tool agent dilewati: ${extractReadableErrorMessage((agentErr as Error)?.message || '').slice(0, 120)}`
      );
    }
  }

  // Deterministic fallback (for free_alt or if Gemini didn't import anything)
  if (importedModels.length === 0) {
    const queries = extractFallbackOnlineModelQueries(prompt);
    const wantsAnim = /\b(animasi|berjalan|walk|run|berlari|terbang|idle|rig|karakter|hewan|robot)\b/i.test(
      prompt
    );
    for (const q of queries) {
      if (importedModels.length >= 1) break;
      if (!searchedQueries.includes(q)) searchedQueries.push(q);
      try {
        const [assetsRes, khronosRes] = await Promise.all([
          searchOnlineModelsCatalog({
            q,
            animatedOnly: wantsAnim,
            source: '3dassets',
            limit: 6,
          }).catch(() => ({ items: [] as OnlineModelSearchItem[] })),
          searchOnlineModelsCatalog({
            q,
            animatedOnly: false,
            source: 'khronos',
            limit: 4,
          }).catch(() => ({ items: [] as OnlineModelSearchItem[] })),
        ]);
        let pool: OnlineModelSearchItem[] = [...assetsRes.items, ...khronosRes.items];
        if (pool.length === 0 && wantsAnim) {
          const retry = await searchOnlineModelsCatalog({
            q,
            animatedOnly: false,
            source: '3dassets',
            limit: 6,
          }).catch(() => ({ items: [] as OnlineModelSearchItem[] }));
          pool = retry.items;
        }
        const qTokens = q
          .toLowerCase()
          .split(/\s+/)
          .filter((t) => t.length >= 2);
        const scoredPool = pool
          .filter((it) => it.fileSizeBytes === 0 || it.fileSizeBytes <= 14 * 1024 * 1024)
          .map((it) => {
            const titleLow = it.title.toLowerCase();
            const tagsLow = it.tags.join(' ').toLowerCase();
            let score = 0;
            for (const tok of qTokens) {
              const tokRe = new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
              if (titleLow === tok) score += 120;
              else if (tokRe.test(titleLow)) score += 60;
              else if (titleLow.includes(tok)) score += 30;
              if (tokRe.test(tagsLow)) score += 20;
            }
            if (wantsAnim && it.hasAnimations) score += 15;
            if (it.source === '3dassets') score += 5;
            return { it, score };
          })
          .sort((a, b) => b.score - a.score);
        const candidate = scoredPool[0]?.it ?? pool[0];
        if (candidate) {
          const { item } = await importOnlineGlbIntoLibrary({
            url: candidate.cdnUrl,
            title: candidate.title,
            categorySlug: candidate.categorySlug,
            summary: candidate.summary,
            tags: candidate.tags,
            meshes: candidate.meshes,
            triangles: candidate.triangles,
            animationNames: candidate.animationNames,
            sizeMeters: candidate.sizeMeters,
          });
          if (!seenImportedIds.has(item.id)) {
            seenImportedIds.add(item.id);
            importedModels.push(item);
          }
        }
      } catch {
        // Try next query keyword
      }
    }
  }

  return { importedModels, searchedQueries };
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
        planFirst = 'auto',
        searchReferences = 'auto',
        searchOnlineGlb = 'auto',
        specialty = 'auto',
        viewportImage,
        isNewChat = false,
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

      const wordCount = prompt.trim().split(/\s+/).length;
      const existingNodeCount = Array.isArray((sceneContext as { nodes?: unknown[] } | undefined)?.nodes)
        ? ((sceneContext as { nodes?: unknown[] }).nodes?.length ?? 0)
        : 0;
      const looksLikePureQuestion =
        /\?\s*$/.test(prompt.trim()) &&
        !/\b(buat|bikin|tambah|ubah|geser|hapus|putar|gerak|animasi|warnai|cari|carikan|temukan|download|unduh|impor|import|ambil|pakai|create|make|build|design|add|move|animate|search|find|fetch)\b/i.test(
          prompt
        );

      const hasExplicitEditIntent =
        /\b(tambah(?:kan)?|sisipkan|masukkan|ubah|ganti|edit|geser|pindah(?:kan)?|hapus|buang|perbaiki|rapikan|warnai|besar(?:kan)?|kecil(?:kan)?|putar|percepat|perlambat|terangkan|gelapkan|fokuskan|arahkan|dekatkan|jauhkan|naikkan|turunkan|hidupkan|matikan|nyalakan|haluskan|jadikan|animasikan\s+objek|add|insert|modify|change|move|delete|remove|fix|update|recolor|scale|rotate|adjust|tweak)\b/i.test(
          prompt
        );
      const hasDeicticReference =
        /\b(ini|tersebut|tadi|sebelumnya|sekarang|yang\s+ada|yang\s+dipilih|di\s+scene|di\s+sini|kameranya|lampunya|animasinya|warnanya|posisinya|ukurannya|lebih\s+(?:terang|gelap|cepat|lambat|besar|kecil|tinggi|rendah|halus|dramatis|luas|lebar|panjang|pendek|banyak|sedikit|dekat|jauh|cerah|redup|ramai|meriah)|existing|current|this|that|selected|previous)\b/i.test(
          prompt
        );
      const hasCreateIntent =
        /\b(buat(?:kan)?|bikin(?:kan)?|bangun|ciptakan|rancang|gambarkan|create|make|build|generate|design)\b/i.test(
          prompt
        );
      const hasExplicitNewSceneKeywords =
        /\b(animasi|scene|adegan|proyek|project|dunia|world|diorama|baru|new|tema\s+lain)\b/i.test(
          prompt
        );
      const isFirstChatTurn = Boolean(isNewChat) || !Array.isArray(history) || history.length === 0;
      const isFreshScene =
        actionScope === 'new_project' ||
        (actionScope !== 'current_project' &&
          !looksLikePureQuestion &&
          !hasExplicitEditIntent &&
          !hasDeicticReference &&
          (isFirstChatTurn || (hasCreateIntent && hasExplicitNewSceneKeywords)));

      const scopeDirective =
        actionScope === 'new_project' || (actionScope !== 'current_project' && isFreshScene)
          ? 'INSTRUKSI MODE WAJIB: Pengguna memulai chat/project BARU. WAJIB gunakan mode: "replace_scene", isi "designBlueprint", berikan projectTitle baru yang jelas, environment, duration, dan bangun scene lengkap dari kanvas kosong (utamakan "scriptCode" dengan kx.clear() + kx.* + THREE.* untuk objek custom berartikulasi, atau spawnObjects lengkap + 1 director_camera). JANGAN menyalin atau mengulang objek dari adegan sebelumnya.'
          : actionScope === 'current_project'
          ? 'INSTRUKSI MODE WAJIB: Pengguna memilih mode "DI PROJECT INI". WAJIB gunakan mode: "modify_scene" untuk menambahkan/membuat objek baru atau mengedit objek/pencahayaan di scene aktif TANPA menghapus scene yang sudah ada (jika memakai scriptCode, DILARANG memanggil kx.clear()).'
          : '';

      const styleDirective =
        generationStyle === 'script_rig'
          ? 'PREFERENSI ENGINE: Pengguna memilih "Rigging 3D (Script)". Untuk membuat model baru atau animasi kompleks, keluarkan "scriptCode" JavaScript (kx.* + THREE.*) dengan hierarki kx.group(), shiftPivot/pivotOffset tepat, placeOnFloor/placeOnTopOf/placeNextTo untuk penempatan presisi, attachToHand/solveIK untuk prop karakter, dan keyframe. Untuk memindahkan/menempatkan/menghapus objek yang sudah ada, boleh gunakan "updateObjects"/"deleteObjects" JSON (dengan relativePlacement/snapToFloor/targetId) atau kx.get(...).placeOnTopOf/placeNextTo/kx.remove(...).'
          : generationStyle === 'fast_json'
          ? 'PREFERENSI ENGINE: Pengguna memilih "Cepat JSON". Gunakan spawnObjects / updateObjects / deleteObjects JSON (manfaatkan relativePlacement, parentSocket, snapToFloor, dan worldBounds dari konteks untuk posisi presisi) tanpa scriptCode.'
          : 'PREFERENSI ENGINE: Otomatis Pintar — gunakan "scriptCode" untuk scene baru atau model custom berartikulasi/lengkung agar tiap bagian bisa bergerak independen dan presisi; gunakan updateObjects/deleteObjects/spawnObjects JSON (dengan relativePlacement/parentSocket/snapToFloor/worldPosition + baca worldBounds dari konteks) jika memindahkan/menempatkan objek di scene aktif, menghapus objek, mengedit warna/posisi, mengubah pencahayaan, atau menambah 1-2 aset katalog.';

      const specialtyDirective =
        specialty === 'procedural'
          ? 'KEAHLIAN AKTIF: AHLI PROCEDURAL 3D. Utamakan generasi prosedural deterministik berbasis seed & matematika (kx.addTerrain dengan vertexColors + ter.heightAt(x,z), kx.addGear, kx.addHelix, kx.addArch, kx.addCrystal, kx.addSweep, kx.addTree, kx.addArray mode phyllotaxis/grid/spiral, kx.scatterOn untuk penyebaran organik tanpa tumpang tindih, kx.addGeometryNodes dengan fbm/ridged/voronoi/wave/spherify, serta 17 tekstur prosedural + bumpScale & UV repeat).'
          : specialty === 'designer'
          ? 'KEAHLIAN AKTIF: 3D DESIGNER SENIOR. Utamakan estetika produk/arsitektur/proporsi nyata: pecah desain menjadi Primary Silhouette, Secondary Mechanics (kollar sambungan, lis bevel, engsel rapi, penyangga), dan Tertiary Details; terapkan harmoni warna 60-30-10; bedakan roughness matte (0.75-0.9) vs logam/kaca/clearcoat; hindari primitif tunggal polos tanpa detail dan matikan grid pada karya diorama/showcase.'
          : specialty === 'animator'
          ? 'KEAHLIAN AKTIF: SENIOR 3D ANIMATOR (12 PRINSIP DISNEY). Pastikan gerak terasa hidup dan bervolume: beri Anticipation sebelum gerakan cepat, Squash & Stretch terjaga volumenya (obj.animateSquashBounce), Follow-Through & Overlapping Action (obj.animateSpring dan kx.stagger), lintasan melengkung alami (obj.animateFollowPath / setSmoothPath(true) + autoAlignFacingToPath), gunakan easing easeInOut/cubicBezier (bukan linear kaku untuk karakter/organik), serta kamera Rule-of-Thirds yang mengikuti aksi.'
          : 'KEAHLIAN AKTIF: AHLI TERPADU (PROCEDURAL 3D + 3D DESIGNER + SENIOR ANIMATOR). Padukan konstruksi prosedural presisi (terrain/gears/trees/scatter/Geometry Nodes bila relevan), desain bentuk 60-30-10 bertingkat dengan material PBR berkontras, dan animasi 12 prinsip Disney yang halus.';

      const shouldRunTwoPassPlanner =
        !looksLikePureQuestion &&
        planFirst !== false &&
        planFirst !== 'off' &&
        (planFirst === true ||
          planFirst === 'always' ||
          (prefModel !== 'free_alt' && (isFreshScene || existingNodeCount === 0) && wordCount <= 35));

      const shouldSearchReferences =
        !looksLikePureQuestion &&
        searchReferences !== false &&
        searchReferences !== 'off' &&
        prefModel !== 'free_alt' &&
        getGeminiApiKeys().length > 0 &&
        (searchReferences === true ||
          searchReferences === 'always' ||
          actionScope === 'new_project' ||
          /\b(buat|bikin|tambah|bangun|model|desain|create|make|add|build|design)\b/i.test(prompt));

      let externalReferenceBrief = '';
      const referenceSources: Array<{ title: string; uri: string }> = [];
      if (shouldSearchReferences) {
        try {
          const refPrompt = `Cari referensi dunia nyata (web) untuk objek/adegan 3D berikut agar proporsi, bentuk, warna, dan mekanismenya akurat:
"${prompt.trim()}"

Ringkas SANGAT PADAT (maks 180 kata, bullet pendek bahasa Indonesia):
1. Dimensi nyata tiap objek utama dalam meter (lebar × tinggi × panjang/dalam, atau tinggi dudukan/meja/tubuh bila ada).
2. Struktur & bagian khas yang wajib terlihat agar objek mudah dikenali secara visual.
3. Proporsi & rasio sambungan antar bagian (misal perbandingan kepala:badan, roda:bodi, atap:dinding, kaki:permukaan).
4. Material, tekstur, & palet warna autentik (sertakan contoh kode hex).
5. Cara bagian bergerak / berinteraksi secara logis (engsel, sudut, postur, lintasan).
JANGAN menulis kode atau JSON. Langsung fakta referensi ringkas.`;

          const { result: refRes } = await generateWithModelFallback(
            (ai, model) =>
              ai.models.generateContent({
                model,
                contents: refPrompt,
                config: {
                  tools: [{ googleSearch: {} }],
                },
              }),
            'AI Director Web Reference',
            'gemini_lite'
          );
          const rawRef = (refRes.text ?? '').trim();
          if (rawRef) {
            externalReferenceBrief = rawRef.slice(0, 700);
          }
          const rawChunks = (
            refRes.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []
          ) as Array<{ web?: { uri?: string; title?: string } }>;
          const seenUri = new Set<string>();
          for (const ch of rawChunks) {
            const uri = typeof ch?.web?.uri === 'string' ? ch.web.uri.trim() : '';
            if (!uri || !/^https?:\/\//i.test(uri) || seenUri.has(uri)) continue;
            seenUri.add(uri);
            const title =
              typeof ch?.web?.title === 'string' && ch.web.title.trim()
                ? ch.web.title.trim().slice(0, 80)
                : uri.replace(/^https?:\/\//i, '').slice(0, 50);
            referenceSources.push({ title, uri });
            if (referenceSources.length >= 5) break;
          }
          if (externalReferenceBrief) {
            console.log(
              `[AI Director] Pass-0 web reference fetched (${externalReferenceBrief.length}ch, ${referenceSources.length} sources)`
            );
          }
        } catch (refErr: unknown) {
          console.warn(
            `[AI Director] Pass-0 web reference dilewati: ${extractReadableErrorMessage((refErr as Error)?.message || '').slice(0, 120)}`
          );
        }
      }

      const referenceDirective = externalReferenceBrief
        ? `REFERENSI EKSTERNAL DUNIA NYATA (HASIL PENCARIAN WEB — GUNAKAN UNTUK AKURASI DIMENSI, SILUET, BAGIAN KHAS, WARNA & MEKANISME):\n${externalReferenceBrief}`
        : '';

      const explicitOnlineGlbIntent =
        /\b(glb|gltf|cc0|3dassets|khronos|model\s*online|online\s*model|aset\s*online)\b/i.test(prompt) ||
        /(cari(?:kan)?|temukan|download|unduh|impor(?:t)?|ambil(?:kan)?|carilah|search|find|fetch)\s+(?:\d+\s+)?(?:model(?:\s+3d)?|3d\s+model|aset(?:\s+3d)?|objek(?:\s+3d)?|glb)/i.test(
          prompt
        );
      const shouldSearchOnlineGlb =
        searchOnlineGlb !== false &&
        searchOnlineGlb !== 'off' &&
        (searchOnlineGlb === true ||
          searchOnlineGlb === 'always' ||
          explicitOnlineGlbIntent);

      let onlineGlbResult: { importedModels: ServerGlbAssetRecord[]; searchedQueries: string[] } = {
        importedModels: [],
        searchedQueries: [],
      };
      if (shouldSearchOnlineGlb) {
        onlineGlbResult = await runAiDirectorOnlineGlbAgent(prompt, prefModel);
        if (onlineGlbResult.importedModels.length > 0) {
          console.log(
            `[AI Director] Imported ${onlineGlbResult.importedModels.length} online GLB(s): ${onlineGlbResult.importedModels
              .map((m) => `${m.name} -> ${m.url}`)
              .join(', ')}`
          );
        }
      }

      const onlineGlbDirective =
        onlineGlbResult.importedModels.length > 0
          ? [
              'MODEL GLB ONLINE CC0 YANG BARU DIIMPOR UNTUK PERMINTAAN INI (WAJIB DIPAKAI DI SCENE):',
              'Muat model di bawah dengan `kx.addModel(url, { name, position: [x,y,z], rotation: [rx,ry,rz], maxDim, clip, loop: true, speed: 1.0 })` (atau via `spawnObjects` dengan `assetKey: url` dan `maxDim` bila mode Cepat JSON).',
              'Model otomatis diskalakan ke `maxDim` meter & diletakkan di Y=0. Jika punya `clips`, isi `clip` dengan klip paling sesuai. Jika model karakter manusia STATIS (`clips` kosong) diminta berjalan/berlari/melambai/berbicara, tambahkan `autoRig: "humanoid", action: "walk"` di `kx.addModel` agar otomatis dipasang rig tulang & berjalan!',
              ...onlineGlbResult.importedModels.map((it) => formatUserGlbPromptLine(it, false)),
            ].join('\n')
          : '';

      // isFreshScene was computed earlier using isNewChat, history, and intent heuristics.

      let spatialBlueprintJson: Record<string, unknown> | null = null;
      if (
        shouldRunTwoPassPlanner &&
        (getGeminiApiKeys().length > 0 || hasKeyedFreeExternalAi())
      ) {
        const plannerInput = [
          actionScope === 'current_project'
            ? 'MODE: MODIFIKASI / TAMBAH KE SCENE AKTIF (pertahankan objek yang sudah ada, cek ruang kosong di sekitarnya).'
            : 'MODE: BANGUN SCENE / ADEGAN BARU (mulai dari kanvas kosong, abaikan animasi/project sebelumnya!).',
          onlineGlbDirective,
          referenceDirective,
          !isFreshScene && existingNodeCount > 0
            ? `RINGKASAN SCENE AKTIF:\n${compactSceneContextForPrompt(sceneContext, 6000)}`
            : 'SCENE AKTIF: Kosong (0 objek — project baru).',
          `PERMINTAAN PENGGUNA:\n${prompt.trim()}`,
        ]
          .filter(Boolean)
          .join('\n\n');

        try {
          if (prefModel === 'free_alt' && hasKeyedFreeExternalAi()) {
            const extBp = await callFreeExternalJsonModel(
              SPATIAL_PLANNER_SYSTEM_INSTRUCTION,
              plannerInput,
              'AI Director Blueprint (External)',
              { quietOnFailure: true, preferQualityOrder: false }
            );
            spatialBlueprintJson = extBp.json;
          } else if (getGeminiApiKeys().length > 0) {
            try {
              const { result: bpRes } = await generateWithModelFallback(
                (ai, model) =>
                  ai.models.generateContent({
                    model,
                    contents: plannerInput,
                    config: {
                      systemInstruction: SPATIAL_PLANNER_SYSTEM_INSTRUCTION,
                      responseMimeType: 'application/json',
                    },
                  }),
                'AI Director Blueprint',
                prefModel === 'gemini_lite' ? 'gemini_lite' : 'auto',
                prefModel === 'auto' && hasKeyedFreeExternalAi() ? [AI_MODEL] : undefined
              );
              const rawBp = (bpRes.text ?? '').trim();
              if (rawBp) {
                spatialBlueprintJson = extractJsonObject(rawBp);
              }
            } catch (primaryBpErr) {
              if (hasKeyedFreeExternalAi()) {
                const extBp = await callFreeExternalJsonModel(
                  SPATIAL_PLANNER_SYSTEM_INSTRUCTION,
                  plannerInput,
                  'AI Director Blueprint (Fallback)',
                  { quietOnFailure: true, preferQualityOrder: true }
                );
                spatialBlueprintJson = extBp.json;
              } else {
                throw primaryBpErr;
              }
            }
          } else if (hasKeyedFreeExternalAi()) {
            const extBp = await callFreeExternalJsonModel(
              SPATIAL_PLANNER_SYSTEM_INSTRUCTION,
              plannerInput,
              'AI Director Blueprint (External)',
              { quietOnFailure: true, preferQualityOrder: true }
            );
            spatialBlueprintJson = extBp.json;
          }
          if (spatialBlueprintJson) {
            console.log(
              `[AI Director] Pass-1 spatial blueprint generated (${JSON.stringify(spatialBlueprintJson).length}ch)`
            );
          }
        } catch (bpErr: unknown) {
          console.warn(
            `[AI Director] Pass-1 blueprint dilewati (lanjut langsung ke generasi): ${extractReadableErrorMessage((bpErr as Error)?.message || '').slice(0, 120)}`
          );
        }
      }

      const blueprintDirective = spatialBlueprintJson
        ? `BLUEPRINT SPASIAL, ANIMASI & KAMERA HASIL TAHAP 1 (WAJIB DIIKUTI SECARA SETIA):
${JSON.stringify(spatialBlueprintJson, null, 0).slice(0, 1600)}

ATURAN EKSEKUSI BLUEPRINT:
- Setiap entitas pada "assemblies" WAJIB dibungkus menjadi 1 kesatuan kx.group(groupName, [...]) berskala [1,1,1]; JANGAN tinggalkan sub-bagian tercecer di root atau salah masuk grup lain!
- Gunakan ukuran "dimensionsM", titik jangkar "anchorWorld", arah hadap "facingDegY", dan patuhi jarak aman "clearanceChecks".
- Untuk sambungan rapat antar bagian, gunakan helper (kx.buildStack, placeOnTopOf, connectTo, kx.attachHinge, kx.mirrorSymmetry, kx.addConnector, attachToSocket, attachToHand) agar tidak melayang/tembus.
- Ikuti rencana "animations" (kecepatan wajar, sudut ayunan tidak menembus badan, autoAlignFacingToPath untuk objek berjalan, animateRoll untuk roda/bola).
- Ikuti "cameraPlan": arahkan director_camera tepat ke focusSubject (cameraTargetStart -> cameraTargetEnd) dengan cameraPosStart -> cameraPosEnd & fov yang bebas halangan (DILARANG asal arahkan kamera!).`
        : '';

      const shortPromptExpansion =
        !spatialBlueprintJson && wordCount <= 22
          ? 'EKSPANSI SPASIAL OTOMATIS (Prompt pengguna singkat): Lengkapi sendiri detail teknis di "designBlueprint" sebelum menulis output! Pastikan: (1) sistem Y-UP dengan skala realistis dalam meter & dasar objek menyentuh lantai Y=0 (kecuali terbang), (2) setiap objek multi-bagian disatukan dalam 1 kx.group() agar tidak ada sub-bagian nyasar, (3) bagian depan objek menghadap +Z dan menghadap sasaran interaksinya, (4) animasi logis (kecepatan wajar jarak/durasi, roda pakai animateRoll, engsel pakai kx.attachHinge + animateSwing, gerak jalur pakai autoAlignFacingToPath), dan (5) posisikan director_camera pada jarak ~2.2-3.0x ukuran subjek menatap tepat ke pusat subjek utama (bebas halangan, bukan asal [0,0,0]).'
          : '';

      const effectiveViewportImage = isFreshScene ? null : validViewportImage;

      const safeHistory =
        !isFreshScene && Array.isArray(history)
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

      const docContextFull = retrieveRelevantStudioDocs(prompt, 3, 2400);
      const importedGlbIds = new Set(onlineGlbResult.importedModels.map((m) => m.id));
      const userGlbFull = retrieveRelevantUserGlbPromptBlock(prompt, 6, false, importedGlbIds);
      const userGlbCompact = retrieveRelevantUserGlbPromptBlock(prompt, 4, true, importedGlbIds);

      const buildDirectorPrompt = (
        maxCtxChars: number,
        includeImageNote: boolean,
        compactDocs = false
      ) => {
        const ctxJson = isFreshScene
          ? '{"sceneStatus":"empty_ready_to_build","instruction":"Bangun scene 3D baru dari nol sesuai PERMINTAAN PENGGUNA."}'
          : compactSceneContextForPrompt(sceneContext, maxCtxChars);
        const docsBlock = compactDocs ? '' : docContextFull.text;
        const docsDirective = docsBlock
          ? `DOKUMENTASI STUDIO RELEVAN (SUMBER KEBENARAN API & ATURAN ENGINE — PATUHI):\n${docsBlock}`
          : '';
        const userGlbDirective = compactDocs ? userGlbCompact : userGlbFull;
        const blueprintBlock =
          compactDocs && blueprintDirective.length > 1000
            ? `${blueprintDirective.slice(0, 960)}...`
            : blueprintDirective;
        const freshSceneDirective = isFreshScene
          ? 'INSTRUKSI SCENE BARU WAJIB: Pengguna memulai chat/scene BARU. WAJIB gunakan mode: "replace_scene" (dan panggil kx.clear() di awal scriptCode). Bangun 100% objek baru sesuai PERMINTAAN PENGGUNA di atas tanpa meniru adegan sebelumnya!'
          : 'PRIORITAS PERMINTAAN: Penuhi PERMINTAAN PENGGUNA di atas/bawah. Jangan membuat ulang animasi lama dari riwayat percakapan sebelumnya jika pengguna meminta topik/objek yang berbeda.';
        const userRequestHeader = `PERMINTAAN PENGGUNA TERBARU (WAJIB DIKERJAKAN LANGSUNG — BUKAN PERTANYAAN, JANGAN BALAS KANVAS KOSONG):\n"${prompt.trim()}"`;
        return [
          userRequestHeader,
          scopeDirective,
          freshSceneDirective,
          specialtyDirective,
          compactDocs ? '' : styleDirective,
          onlineGlbDirective,
          userGlbDirective,
          referenceDirective,
          blueprintBlock,
          shortPromptExpansion,
          includeImageNote && effectiveViewportImage
            ? 'SCREENSHOT VIEWPORT TERLAMPIR: Gunakan gambar render viewport 3D saat ini untuk melihat posisi, jarak, proporsi, celah sendi/prop, dan orientasi objek secara visual.'
            : '',
          `KONTEKS SCENE SAAT INI:\n${ctxJson}`,
          docsDirective,
          safeHistory ? `RIWAYAT SINGKAT PERCAKAPAN (referensi saja):\n${safeHistory}` : '',
          `KERJAKAN SEKARANG DALAM JSON LENGKAP UNTUK: "${prompt.trim()}"`,
        ]
          .filter(Boolean)
          .join('\n\n');
      };

      const basePrompt = buildDirectorPrompt(120000, true);

      const generatePlan = async (textPrompt: string, compactTextPrompt?: string) => {
        let usedFallback = false;
        const hasExternal = hasKeyedFreeExternalAi();
        const preferExternalOverLite = prefModel === 'auto' && hasExternal;

        if (prefModel !== 'free_alt' && getGeminiApiKeys().length > 0) {
          const contents = effectiveViewportImage
            ? {
                parts: [
                  {
                    inlineData: {
                      mimeType: effectiveViewportImage.mimeType,
                      data: effectiveViewportImage.data,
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
              prefModel === 'gemini_lite' ? 'gemini_lite' : 'auto',
              preferExternalOverLite ? [AI_MODEL] : undefined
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
              hasExternal &&
              (isQuotaOrRateLimitError(geminiErr) ||
                isTransientOrUnavailableError(geminiErr) ||
                isInvalidKeyOrAuthError(geminiErr));
            if (!shouldTryExternalFree) {
              throw geminiErr;
            }
            console.warn(
              `[AI Director] Gemini utama tidak tersedia (${extractReadableErrorMessage((geminiErr as Error)?.message || '').slice(0, 120)}), beralih ke OpenAI/Groq...`
            );
            usedFallback = true;
          }
        } else {
          usedFallback = prefModel !== 'free_alt';
        }

        const extPrompt = compactTextPrompt ?? buildDirectorPrompt(32000, Boolean(effectiveViewportImage), false);
        try {
          const extRes = await callFreeExternalJsonModel(
            SYSTEM_INSTRUCTION,
            extPrompt,
            'AI Director',
            {
              preferQualityOrder: prefModel !== 'free_alt',
              images: effectiveViewportImage ? [effectiveViewportImage] : undefined,
            }
          );
          return {
            plan: extRes.json,
            modelUsed: extRes.modelUsed,
            usedFallback: prefModel !== 'free_alt' ? true : extRes.modelUsed.startsWith('openai:'),
          };
        } catch (extErr: unknown) {
          const extReason = extractReadableErrorMessage(
            extErr instanceof Error ? extErr.message : String(extErr)
          ).slice(0, 600);
          // Fall back to Gemini Flash Lite whenever a Gemini key is configured and external providers failed
          if (getGeminiApiKeys().length > 0) {
            console.log(
              `[AI Director] Provider eksternal gagal (${extReason}); mencoba fallback ke Gemini Flash Lite...`
            );
            const fallbackContents = effectiveViewportImage
              ? {
                  parts: [
                    {
                      inlineData: {
                        mimeType: effectiveViewportImage.mimeType,
                        data: effectiveViewportImage.data,
                      },
                    },
                    { text: textPrompt },
                  ],
                }
              : textPrompt;
            const { result: response, modelUsed } = await generateWithModelFallback(
              (ai, model) =>
                ai.models.generateContent({
                  model,
                  contents: fallbackContents,
                  config: {
                    systemInstruction: SYSTEM_INSTRUCTION,
                    responseMimeType: 'application/json',
                  },
                }),
              'AI Director (Flash Lite Fallback)',
              'gemini_lite',
              [AI_FALLBACK_MODEL]
            );
            const rawText = (response.text ?? '').trim();
            if (rawText) {
              return {
                plan: extractJsonObject(rawText),
                modelUsed,
                usedFallback: true,
                fallbackReason: extReason,
              };
            }
          }
          throw extErr;
        }
      };

      const firstPass = await generatePlan(basePrompt);
      let plan = firstPass.plan;
      let modelUsed = firstPass.modelUsed;
      let usedFallback = firstPass.usedFallback;
      const fallbackReason = (firstPass as { fallbackReason?: string }).fallbackReason;

      // Quality guard: validate either scriptCode (with actual 3D object builders/mutators, not just kx.clear/setDuration stubs) or non-utility spawnObjects
      const isModifyAction = actionScope === 'current_project' && !isFreshScene && plan.mode === 'modify_scene';
      const hasRealScriptActions = (code: string) => {
        if (code.length < 60) return false;
        const hasBuilder =
          /\bkx\.(add\w*|group|buildStack|scatterOn|mirrorSymmetry|addGeometryNodes)\s*\(/.test(code);
        const hasMutator =
          isModifyAction &&
          /\bkx\.(get|setEnvironment|setDuration|addCamera|addLight)\s*\(/.test(code);
        return hasBuilder || hasMutator;
      };
      const scriptCodeStr = typeof plan.scriptCode === 'string' ? plan.scriptCode.trim() : '';
      const hasValidScript = hasRealScriptActions(scriptCodeStr);

      const rawSpawns = Array.isArray(plan.spawnObjects) ? (plan.spawnObjects as RawSpawnItem[]) : [];
      const brokenCount = rawSpawns.filter((s) => !isRenderableSpawnItem(s)).length;
      const nonUtilityRenderableSpawns = rawSpawns.filter(
        (s) =>
          isRenderableSpawnItem(s) &&
          s.assetKey !== 'director_camera' &&
          !String(s.assetKey || '').endsWith('_light')
      );
      const accidentalChatOnly =
        plan.mode === 'chat_only' &&
        !looksLikePureQuestion &&
        (actionScope === 'new_project' || hasCreateIntent || hasExplicitEditIntent);
      const missingNewSceneContent =
        (plan.mode === 'replace_scene' || isFreshScene || actionScope === 'new_project') &&
        !hasValidScript &&
        (nonUtilityRenderableSpawns.length === 0 ||
          brokenCount > 0 ||
          nonUtilityRenderableSpawns.every((s) => !s.keyframes?.length && !s.motionPreset));

      if (accidentalChatOnly || (!hasValidScript && brokenCount > 0) || missingNewSceneContent) {
        const expectedMode =
          isFreshScene || actionScope === 'new_project' ? 'replace_scene' : 'modify_scene';
        const repairNote = `

PERBAIKAN WAJIB UNTUK PERMINTAAN "${prompt.trim()}":
Respons JSON sebelumnya kosong, chat_only, atau belum membangun objek 3D nyata. WAJIB balas JSON LENGKAP dengan:
1. "mode": "${expectedMode}" (DILARANG "chat_only" atau mengatakan kanvas kosong!).
2. "designBlueprint" yang jelas (ukuran meter, lantai Y=0, hierarki bagian bergerak, posisi kamera).
3. "scriptCode" JavaScript lengkap (tanpa import/window) memakai ${expectedMode === 'replace_scene' ? 'kx.clear(), ' : ''}kx.group(), kx.add()/kx.addLoft()/kx.addTerrain()/kx.addCustomMesh(), sendi/engsel, keyframe(), kx.addCamera(), dan akhiri dengan kx.autoHeal(); kx.setTime(0); kx.play(); ATAU "spawnObjects" minimal 3 objek nyata bergeometri lengkap + keyframes animasi + director_camera.`;
        if (modelUsed.includes(':')) {
          const [prov, mod] = modelUsed.split(':');
          if (prov && mod) {
            externalCandidateCooldownUntil.set(`model:${prov}:${mod}`, Date.now() + 90_000);
          }
        }
        try {
          const repairedPass = await generatePlan(
            `${basePrompt}${repairNote}`,
            `${buildDirectorPrompt(12000, false, true)}${repairNote}`
          );
          if (repairedPass.plan && typeof repairedPass.plan === 'object') {
            plan = repairedPass.plan;
            modelUsed = repairedPass.modelUsed;
            usedFallback = usedFallback || repairedPass.usedFallback;
          }
        } catch (repairErr: unknown) {
          if (!isQuotaOrRateLimitError(repairErr) && !isTransientOrUnavailableError(repairErr)) {
            console.log(
              `[AI Director] Repair pass dilewati: ${(repairErr as Error)?.message || String(repairErr)}`
            );
          }
        }
      }

      // Drop any still-empty spawn items so client never spawns accidental dummy boxes
      if (Array.isArray(plan.spawnObjects)) {
        plan.spawnObjects = (plan.spawnObjects as RawSpawnItem[]).filter(isRenderableSpawnItem);
      }

      // Post-repair check: never return a silent empty replace_scene or accidental chat_only on an action request
      const postScriptStr = typeof plan.scriptCode === 'string' ? plan.scriptCode.trim() : '';
      const postHasValidScript = hasRealScriptActions(postScriptStr);
      const postNonUtilitySpawns = (
        Array.isArray(plan.spawnObjects) ? (plan.spawnObjects as RawSpawnItem[]) : []
      ).filter(
        (s) =>
          isRenderableSpawnItem(s) &&
          s.assetKey !== 'director_camera' &&
          !String(s.assetKey || '').endsWith('_light')
      );
      const postChatOnlyOnAction =
        plan.mode === 'chat_only' &&
        !looksLikePureQuestion &&
        (actionScope === 'new_project' || hasCreateIntent || hasExplicitEditIntent);
      const postEmptyReplace =
        (plan.mode === 'replace_scene' || isFreshScene || actionScope === 'new_project') &&
        !postHasValidScript &&
        postNonUtilitySpawns.length === 0;
      if (postChatOnlyOnAction || postEmptyReplace) {
        throw Object.assign(
          new Error(
            'AI belum menghasilkan objek 3D yang valid untuk permintaan ini. Silakan klik "Coba Lagi" atau pilih model AI lain.'
          ),
          { statusCode: 502 }
        );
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
        `[AI Director] model=${modelUsed} fallback=${usedFallback} vision=${Boolean(validViewportImage)} docs=[${docContextFull.topics.join(',')}] mode=${String(plan.mode)} script=${hasScript ? (plan.scriptCode as string).length : 0}ch spawns=${finalSpawns.length} deletes=${finalDeletes.length} customParts=${totalParts} keyframes=${totalKfs}`
      );

      res.json({
        plan,
        modelUsed,
        usedFallback,
        ...(fallbackReason ? { fallbackReason } : {}),
        plannedFirst: Boolean(spatialBlueprintJson),
        referenceSources: referenceSources.length > 0 ? referenceSources : undefined,
        importedModels:
          onlineGlbResult.importedModels.length > 0 ? onlineGlbResult.importedModels : undefined,
      });
    } catch (err: unknown) {
      const { status, message } = formatFriendlyGeminiError(err);
      console.warn(`[AI Director] HTTP ${status}: ${message}`);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/director/verify', async (req, res) => {
    try {
      const {
        prompt,
        sceneContext,
        viewportImage,
        extraViewportImages,
        diagnostics,
        previousScriptCode,
        preferFreeModel,
        repairRound,
        previousIssues,
      } = req.body ?? {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt verifikasi tidak boleh kosong.' });
        return;
      }

      const validViewportImage = parseViewportImagePayload(viewportImage);
      const validExtraImages = Array.isArray(extraViewportImages)
        ? extraViewportImages
            .slice(0, 2)
            .map((img) => parseViewportImagePayload(img))
            .filter((img): img is NonNullable<ReturnType<typeof parseViewportImagePayload>> =>
              Boolean(img)
            )
        : [];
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

      const roundNum =
        typeof repairRound === 'number' && Number.isFinite(repairRound) && repairRound >= 1
          ? Math.min(4, Math.round(repairRound))
          : 1;
      const priorIssues = Array.isArray(previousIssues)
        ? previousIssues
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .slice(0, 4)
        : [];
      const verifyDocSnippet = retrieveRelevantStudioDocs(prompt, 1, 700).text;

      const verifyTextPrompt = [
        `TUGAS SUBAGENT AUTO-REPAIR VISUAL & SPASIAL KINETIX 3D STUDIO (PUTARAN ${roundNum}):`,
        `PERMINTAAN ASLI PENGGUNA:\n${prompt.trim()}`,
        validViewportImage
          ? validExtraImages.length > 0
            ? `Periksa ${1 + validExtraImages.length} gambar render viewport multi-sudut terlampir (gambar 1 = sudut kamera utama, gambar 2 = sisi berlawanan/samping, gambar 3 = sudut isometrik atas jika ada) beserta KONTEKS SCENE & DIAGNOSTIK SPASIAL+TOPOLOGI di bawah untuk SEMUA objek.`
            : 'Periksa hasil render viewport pada gambar terlampir beserta KONTEKS SCENE & DIAGNOSTIK SPASIAL+TOPOLOGI di bawah untuk SEMUA objek.'
          : 'Periksa KONTEKS SCENE & DIAGNOSTIK SPASIAL+TOPOLOGI OTOMATIS di bawah untuk SEMUA objek.',
        verifyDocSnippet ? `DOKUMENTASI STUDIO RELEVAN:\n${verifyDocSnippet}` : '',
        priorIssues.length > 0
          ? `PERBAIKAN PUTARAN SEBELUMNYA (JANGAN ULANGI LANGKAH YANG SAMA; fokus pada cacat yang masih tersisa):\n- ${priorIssues.join('\n- ')}`
          : '',
        'Evaluasi secara ketat apakah terdapat CACAT STRUKTURAL, TOPOLOGI, ATAU VISUAL NYATA:',
        '1. Bagian/komponen objek (roda, atap, pintu, kaca, kepala, lengan, sayap, ekor, prop/alat) melayang, bergeser, miring terbalik, tidak simetris saat dilihat dari sudut samping/atas, atau terpisah dari induknya (`detached_child` / `orphan_component`), ATAU bagian berengsel berputar di tengah mesh bukan di ujung engsel (`center_pivot_hinge`).',
        '2. Cacat topologi atau siluet mesh kustom (`mesh_topology_error`, `mesh_topology_warning`): face/normal terbalik (terlihat bolong/gelap dari satu sisi -> perbaiki dengan `meshOp("flip_normals")` atau `doubleSided: true` atau bangun ulang memakai `kx.addLoft(...)` / `kx.addParametricSurface(...)`), triangle degeneratif/kosong, atau bentuk organik yang malah terlihat seperti balok/primitif kasar yang tidak menyatu.',
        '3. Alat/prop di tangan karakter (`handR`/`handL`) terarah terbalik ke atas atau menembus lengan (`inverted_hand_prop`), objek terperosok di bawah lantai (`sunk_below_floor`), atau melayang di atas lantai/permukaan (`floating_root`).',
        '4. Penempatan relatif atau orientasi hadap meleset dari target pengguna (kaki menembus meja, panel miring terbalik, batang penghubung melenceng — gunakan `kx.addConnector(a, b, opts)` — atau bergerak mundur: `animation_backwards_facing` -> `obj.autoAlignFacingToPath()`).',
        '5. Sendi/anggota tubuh atau komponen artikulasi tertekuk/terputar tidak masuk akal (`animation_hyperextension`, `animation_twist_jump`, `animation_hinge_overrotate` -> perbaiki sudut keyframe & `setJointLimits`).',
        '6. Penempatan di terrain prosedural/berbukit: pastikan pohon/batu/bangunan tidak melayang tinggi atau tenggelam di lereng (gunakan `placeOnSurface(terrain)` atau koordinat Y = `terrain.heightAt(x, z)`), serta pastikan objek dengan Vertex Color memakai Base Color `#ffffff`.',
        '7. Objek mandiri saling menembus keras, label callout/banner tertelan objek 3D, atau sudut pandang kamera terhalang dinding/objek lain (objek yang memang duduk/menempel sesuai fungsi BUKAN cacat overlap).',
        '8. Jika dari SEMUA sudut pandang hasilnya SUDAH menyatu rapi, topologi bersih, siluet proporsional, engsel & animasi logis (jangan mengada-ada perbaikan kosmetik minor), balas: { "ok": true }.',
        '9. Jika ADA cacat nyata, balas JSON: { "ok": false, "issueSummary": "ringkasan 1 kalimat Bahasa Indonesia", "fixPlan": { "mode": "modify_scene", "reply": "...", ... } }.',
        'CATATAN PENTING fixPlan: Utamakan "mode": "modify_scene" (JANGAN panggil kx.clear() atau menghapus objek lain yang sudah benar, KECUALI seluruh scene hancur total/kosong!). Gunakan "updateObjects" atau "scriptCode" bedah yang hanya memperbaiki objek bermasalah lewat kx.get(...), obj.setPosition(...), obj.setSize(...), obj.connectTo(...), obj.alignWith(...), kx.addConnector(...), obj.setParent(...), kx.group(...), obj.shiftPivot(...), obj.autoAlignFacingToPath(), obj.attachToSocket(...), kx.solveIK(...), obj.setJointLimits(...), obj.placeOnFloor(...), obj.placeOnTopOf(...), obj.placeNextTo(...), dan akhiri kx.autoHeal(). DILARANG memanggil kx.resolveOverlaps() pada objek yang sengaja duduk/menempel/bersarang!',
        safeDiagnostics.length > 0
          ? `DIAGNOSTIK SPASIAL OTOMATIS:\n${JSON.stringify(safeDiagnostics)}`
          : 'DIAGNOSTIK SPASIAL OTOMATIS: Tidak ada peringatan otomatis.',
        prevScript ? `POTONGAN SCRIPTCODE YANG BARU DIJALANKAN:\n${prevScript}` : '',
        `KONTEKS SCENE SAAT INI:\n${contextJson}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const hasGeminiKeys = getGeminiApiKeys().length > 0;
      const canUseExternalQa = hasKeyedFreeExternalAi();
      const hasOpenAiQa = collectEnvApiKeys('OPENAI_API_KEY').length > 0;
      const shouldTryFreeFirst =
        canUseExternalQa &&
        (hasOpenAiQa || !validViewportImage) &&
        (Boolean(preferFreeModel) || !hasGeminiKeys);
      const qaImages = [validViewportImage, ...validExtraImages].filter(
        (img): img is NonNullable<ReturnType<typeof parseViewportImagePayload>> => Boolean(img)
      );

      if (!hasGeminiKeys && !canUseExternalQa) {
        res.json({ ok: true });
        return;
      }

      let parsed: Record<string, unknown> | null = null;
      let modelUsed = '';

      if (shouldTryFreeFirst) {
        try {
          const extQa = await callFreeExternalJsonModel(
            COMPACT_EXTERNAL_SYSTEM_INSTRUCTION,
            verifyTextPrompt,
            'AI Director QA (External)',
            {
              quietOnFailure: true,
              preferQualityOrder: hasOpenAiQa && qaImages.length > 0,
              images: qaImages,
            }
          );
          parsed = extQa.json;
          modelUsed = extQa.modelUsed;
        } catch (freeQaErr) {
          if (!hasGeminiKeys) {
            res.json({ ok: true });
            return;
          }
          console.log(
            `[AI Director QA] External QA dilewati, beralih ke Gemini: ${
              (freeQaErr as { message?: string })?.message || String(freeQaErr)
            }`
          );
        }
      }

      if (!parsed) {
        if (!hasGeminiKeys) {
          res.json({ ok: true });
          return;
        }
        const contents = validViewportImage
          ? {
              parts: [
                {
                  inlineData: {
                    mimeType: validViewportImage.mimeType,
                    data: validViewportImage.data,
                  },
                },
                ...validExtraImages.map((img) => ({
                  inlineData: {
                    mimeType: img.mimeType,
                    data: img.data,
                  },
                })),
                { text: verifyTextPrompt },
              ],
            }
          : verifyTextPrompt;

        try {
          const geminiRes = await generateWithModelFallback(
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
            'AI Director QA',
            'auto',
            canUseExternalQa ? [AI_MODEL] : undefined
          );
          modelUsed = geminiRes.modelUsed;
          const rawText = (geminiRes.result.text ?? '').trim();
          if (!rawText) {
            res.json({
              ok: true,
              modelUsed,
              hasRemainingDiagnostics: safeDiagnostics.some((d) => d?.severity === 'warn'),
            });
            return;
          }
          parsed = extractJsonObject(rawText);
        } catch (geminiQaErr) {
          if (!shouldTryFreeFirst && canUseExternalQa) {
            try {
              const extQa = await callFreeExternalJsonModel(
                COMPACT_EXTERNAL_SYSTEM_INSTRUCTION,
                verifyTextPrompt,
                'AI Director QA (OpenAI/Groq Fallback)',
                {
                  quietOnFailure: true,
                  preferQualityOrder: true,
                  images: qaImages,
                }
              );
              parsed = extQa.json;
              modelUsed = extQa.modelUsed;
            } catch {
              const liteRes = await generateWithModelFallback(
                (ai, model) =>
                  ai.models.generateContent({
                    model,
                    contents,
                    config: {
                      systemInstruction: SYSTEM_INSTRUCTION,
                      responseMimeType: 'application/json',
                    },
                  }),
                'AI Director QA (Lite)',
                'gemini_lite',
                [AI_FALLBACK_MODEL]
              );
              modelUsed = liteRes.modelUsed;
              const rawLite = (liteRes.result.text ?? '').trim();
              parsed = rawLite ? extractJsonObject(rawLite) : { ok: true };
            }
          } else {
            throw geminiQaErr;
          }
        }
      }

      const hasWarnDiag = safeDiagnostics.some((d) => d?.severity === 'warn');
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
        const hasFixAction =
          (typeof fixPlan.scriptCode === 'string' && fixPlan.scriptCode.trim().length > 10) ||
          (Array.isArray(fixPlan.spawnObjects) && fixPlan.spawnObjects.length > 0) ||
          (Array.isArray(fixPlan.updateObjects) && fixPlan.updateObjects.length > 0) ||
          (Array.isArray(fixPlan.deleteObjects) && fixPlan.deleteObjects.length > 0) ||
          (Array.isArray(fixPlan.duplicateObjects) && fixPlan.duplicateObjects.length > 0) ||
          (Array.isArray(fixPlan.joinObjects) && fixPlan.joinObjects.length > 0) ||
          (Array.isArray(fixPlan.ungroupObjects) && fixPlan.ungroupObjects.length > 0) ||
          (fixPlan.geometryNodes && typeof fixPlan.geometryNodes === 'object') ||
          (fixPlan.lighting && typeof fixPlan.lighting === 'object') ||
          typeof fixPlan.environment === 'string';
        if (!hasFixAction) {
          res.json({ ok: true, modelUsed, hasRemainingDiagnostics: hasWarnDiag });
          return;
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

      console.log(`[AI Director QA] model=${modelUsed} ok=true remainingDiag=${hasWarnDiag}`);
      res.json({ ok: true, modelUsed, hasRemainingDiagnostics: hasWarnDiag });
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || 'Visual QA skipped';
      console.log(`[AI Director QA] Non-fatal skip: ${msg}`);
      res.json({ ok: true });
    }
  });

  // AI Director provider configuration status (no secrets exposed)
  app.get('/api/ai/providers', async (req, res) => {
    const groqKeys = collectEnvApiKeys('GROQ_API_KEY');
    const openRouterKeys = collectEnvApiKeys('OPENROUTER_API_KEY');
    const wantProbe = req.query.probe === '1';
    const groqProbe = wantProbe && groqKeys.length > 0 ? await discoverGroqChatModels(groqKeys) : undefined;
    const orProbe = wantProbe && openRouterKeys.length > 0 ? await discoverOpenRouterFreeModels() : undefined;
    res.json({
      gemini: getGeminiApiKeys().length > 0,
      geminiKeyCount: getGeminiApiKeys().length,
      openai: collectEnvApiKeys('OPENAI_API_KEY').length > 0,
      groq: groqKeys.length > 0,
      cerebras: collectEnvApiKeys('CEREBRAS_API_KEY').length > 0,
      openrouter: openRouterKeys.length > 0,
      ...(groqProbe ? { groqProbe } : {}),
      ...(orProbe ? { openrouterProbe: orProbe } : {}),
    });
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

      // 1. Free Unlimited: Microsoft Edge Neural TTS (with retry & automatic Gemini TTS fallback)
      if (provider === 'edge_free') {
        const edgeVoice =
          typeof voice === 'string' && /^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9]+Neural$/.test(voice)
            ? voice
            : 'id-ID-ArdiNeural';
        const ratePct = Math.round((safeRate - 1) * 100);
        const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;
        // Strip control characters and escape XML-reserved chars that can terminate Edge SSML WebSocket prematurely
        const safeEdgeText = cleanText
          .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
          .replace(/[<>&]/g, (ch) => (ch === '&' ? ' dan ' : ' '))
          .replace(/\s+/g, ' ')
          .trim();

        const runEdgeOnce = async (): Promise<Buffer> => {
          const tts = new MsEdgeTTS();
          try {
            await tts.setMetadata(edgeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
            const { audioStream } = tts.toStream(safeEdgeText || cleanText, { rate: rateStr });
            const chunks: Buffer[] = [];
            await new Promise<void>((resolve, reject) => {
              const timeout = setTimeout(
                () => reject(new Error('Timeout Edge TTS (20 detik).')),
                20000
              );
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
            return Buffer.concat(chunks);
          } finally {
            try {
              tts.close();
            } catch {
              // ignore close errors
            }
          }
        };

        let audioBuf: Buffer | null = null;
        let lastEdgeErr: unknown = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const buf = await runEdgeOnce();
            if (buf.length > 0) {
              audioBuf = buf;
              break;
            }
            lastEdgeErr = new Error('Edge Neural TTS mengembalikan audio kosong.');
          } catch (edgeErr: unknown) {
            lastEdgeErr = edgeErr;
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 400));
            }
          }
        }

        if (audioBuf && audioBuf.length > 0) {
          res.json({
            audioBase64: audioBuf.toString('base64'),
            mimeType: 'audio/mpeg',
            provider: 'edge_free',
            voice: edgeVoice,
          });
          return;
        }

        // Seamless fallback to Gemini 3.8 Flash Lite TTS when Edge WS drops without turn.end
        if (getGeminiApiKeys().length > 0) {
          try {
            const isFemaleEdge = /Gadis|Aria|Jenny|Michelle|Sara|Ana|Sonia|Libby|Natasha/i.test(
              edgeVoice
            );
            const fallbackVoice = isFemaleEdge ? 'Kore' : 'Puck';
            const fbRes = await runGeminiTtsWithKeyRotation(
              'gemini-3.8-flash-lite-tts',
              (ttsClient) =>
                ttsClient.models.generateContent({
                  model: 'gemini-3.8-flash-lite-tts',
                  contents: [
                    {
                      role: 'user',
                      parts: [
                        {
                          text: cleanText,
                          speechMetadata: {
                            style: 'Natural, jelas, ramah, dan menarik seperti narator video',
                          },
                        } as Record<string, unknown>,
                      ],
                    },
                  ],
                  config: {
                    responseModalities: ['AUDIO'],
                    speechConfig: {
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: fallbackVoice },
                      },
                    },
                  },
                })
            );
            const fbAudio = fbRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (fbAudio) {
              console.warn(
                `[TTS] Edge TTS terputus (${(lastEdgeErr as Error)?.message || 'unknown'}), beralih ke Gemini Flash Lite TTS.`
              );
              res.json({
                audioBase64: fbAudio,
                mimeType: 'audio/wav',
                provider: 'gemini_lite',
                voice: fallbackVoice,
              });
              return;
            }
          } catch {
            // Fall through to clean 502 below
          }
        }

        const edgeMsg =
          lastEdgeErr instanceof Error ? lastEdgeErr.message : 'Koneksi Edge TTS terputus.';
        console.warn('[TTS] Edge TTS gagal setelah 2 percobaan:', edgeMsg);
        res.status(500).json({
          error: 'Layanan Edge Neural TTS sedang terputus sementara. Silakan coba lagi atau pilih Gemini TTS.',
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
          res.status(500).json({ error: 'Gemini TTS tidak mengembalikan data audio.' });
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
        res.status(422).json({ error: 'AI tidak mengembalikan daftar scene. Coba ulangi.' });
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
      res.status(500).json({ error: `Gagal mengambil daftar SFX dari internet: ${msg}` });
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
      const status = safeClientErrorStatus(e?.statusCode ?? 500);
      res.status(status).json({ error: e?.message || 'Gagal mengunduh audio dari internet.' });
    }
  });

  // =========================================================================
  // Online Free CC0 3D GLB Search (3dassets.dev & Khronos glTF-Sample-Assets)
  // =========================================================================
  app.get('/api/online-models/search', async (req, res) => {
    try {
      const result = await searchOnlineModelsCatalog({
        q: typeof req.query.q === 'string' ? req.query.q : '',
        category: typeof req.query.category === 'string' ? req.query.category : '',
        source: req.query.source === 'khronos' ? 'khronos' : '3dassets',
        animatedOnly: req.query.animated === 'true',
        page: Number(req.query.page) || 1,
        limit: Number(req.query.limit) || 16,
      });
      res.json(result);
    } catch (err: unknown) {
      const e = err as { statusCode?: number; message?: string };
      const status = safeClientErrorStatus(e?.statusCode ?? 500);
      res.status(status).json({ error: e?.message || 'Gagal mencari model 3D online.' });
    }
  });

  app.post('/api/online-models/import', async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const { item } = await importOnlineGlbIntoLibrary({
        url: typeof body.url === 'string' ? body.url : '',
        title: typeof body.title === 'string' ? body.title : undefined,
        categorySlug: typeof body.categorySlug === 'string' ? body.categorySlug : undefined,
        summary: typeof body.summary === 'string' ? body.summary : undefined,
        tags: body.tags,
        meshes: body.meshes,
        triangles: body.triangles,
        animationNames: body.animationNames,
        sizeMeters: body.sizeMeters,
        enabledForAi: body.enabledForAi !== false,
      });
      res.status(201).json({ item });
    } catch (err: unknown) {
      const e = err as { statusCode?: number; message?: string };
      const status = safeClientErrorStatus(e?.statusCode ?? 500);
      res.status(status).json({ error: e?.message || 'Gagal mengunduh model 3D online.' });
    }
  });

  // =========================================================================
  // Online Free SVG Icon Search (Iconify Open API, 100% Manual / No AI)
  // =========================================================================
  const svgSearchCache = new Map<
    string,
    {
      ts: number;
      items: Array<{ id: string; title: string; prefix: string; name: string; svgMarkup: string }>;
      translatedQuery?: string;
    }
  >();

  app.get('/api/online-svg/search', async (req, res) => {
    try {
      const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!rawQ) {
        return res.json({ items: [], source: 'iconify' });
      }
      const translated = translateSearchKeywordsIdToEn(rawQ) || rawQ;
      const cacheKey = translated.toLowerCase();
      const cached = svgSearchCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < 1000 * 60 * 15) {
        return res.json({
          items: cached.items,
          translatedQuery: cached.translatedQuery,
          source: 'iconify',
        });
      }

      const searchUrl = new URL('https://api.iconify.design/search');
      searchUrl.searchParams.set('query', translated);
      searchUrl.searchParams.set('prefixes', 'mdi,fa6-solid,bi,game-icons');
      searchUrl.searchParams.set('limit', '12');

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      let searchResp: Response;
      try {
        searchResp = await fetch(searchUrl.toString(), {
          signal: controller.signal,
          headers: { 'User-Agent': 'Kinetix3DStudio/1.0', Accept: 'application/json' },
        });
      } finally {
        clearTimeout(timer);
      }

      if (!searchResp.ok) {
        return res.json({ items: [], translatedQuery: translated, source: 'iconify' });
      }

      const data = (await searchResp.json()) as { icons?: string[] };
      const icons = Array.isArray(data.icons) ? data.icons.slice(0, 10) : [];
      const fetched = await Promise.all(
        icons.map(async (fullId) => {
          const [prefix, name] = String(fullId).split(':');
          if (!prefix || !name || !/^[a-z0-9-]+$/i.test(prefix) || !/^[a-z0-9-]+$/i.test(name)) {
            return null;
          }
          const iconCtrl = new AbortController();
          const iconTimer = setTimeout(() => iconCtrl.abort(), 6000);
          try {
            const svgRes = await fetch(
              `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`,
              { signal: iconCtrl.signal, headers: { 'User-Agent': 'Kinetix3DStudio/1.0' } }
            );
            if (!svgRes.ok) return null;
            const rawSvg = await svgRes.text();
            if (!rawSvg.includes('<svg') || rawSvg.length > 65000) return null;
            const safeSvg = rawSvg
              .replace(/<script[\s\S]*?<\/script>/gi, '')
              .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
              .replace(/currentColor/gi, '#f59e0b');
            const prettyTitle = name
              .split('-')
              .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
              .join(' ');
            return {
              id: fullId,
              title: prettyTitle || fullId,
              prefix,
              name,
              svgMarkup: safeSvg,
            };
          } catch {
            return null;
          } finally {
            clearTimeout(iconTimer);
          }
        })
      );

      const items = fetched.filter((x): x is NonNullable<typeof x> => Boolean(x));
      const translatedQuery =
        translated.toLowerCase() !== rawQ.toLowerCase() ? translated : undefined;
      if (items.length > 0) {
        svgSearchCache.set(cacheKey, { ts: Date.now(), items, translatedQuery });
      }
      return res.json({ items, translatedQuery, source: 'iconify' });
    } catch {
      return res.json({ items: [], source: 'iconify' });
    }
  });

  // =========================================================================
  // Custom User 3D Asset Library Routes (GLB, GLTF, FBX, OBJ, STL, PLY)
  // =========================================================================
  app.get('/models/user/:filename', (req, res) => {
    const fileName = String(req.params.filename || '');
    const resolved = resolveConfinedUserGlbPath(fileName);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File model 3D tidak ditemukan.' });
      return;
    }
    const fmt = getModelFormatFromName(fileName) ?? 'glb';
    const contentType =
      fmt === 'glb'
        ? 'model/gltf-binary'
        : fmt === 'gltf'
        ? 'model/gltf+json'
        : fmt === 'obj'
        ? 'text/plain; charset=utf-8'
        : 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(resolved);
  });

  app.get('/api/glb-library', (_req, res) => {
    try {
      const userItems = readUserGlbCatalog().map((it) => ({
        ...it,
        format: it.format ?? getModelFormatFromName(it.fileName) ?? 'glb',
      }));
      const bundledItems = listBundledGlbRecords();
      res.json({ items: [...userItems, ...bundledItems] });
    } catch (err) {
      console.error('[GLB Library List Error]', err);
      res.status(500).json({ error: 'Gagal membaca katalog model 3D.' });
    }
  });

  app.post(
    '/api/glb-library/upload',
    express.raw({ type: 'application/octet-stream', limit: '25mb' }),
    (req, res) => {
      try {
        const buf = req.body;
        if (!Buffer.isBuffer(buf)) {
          res.status(400).json({ error: 'Body biner file model 3D tidak ditemukan.' });
          return;
        }

        const current = readUserGlbCatalog();
        if (current.length >= MAX_USER_GLB_COUNT) {
          res.status(400).json({
            error: `Batas maksimum ${MAX_USER_GLB_COUNT} model 3D kustom tercapai. Hapus model lama terlebih dahulu.`,
          });
          return;
        }

        let meta: Record<string, unknown> = {};
        const rawMetaHeader = req.header('x-glb-meta');
        if (rawMetaHeader) {
          if (rawMetaHeader.length > 32768) {
            res.status(400).json({ error: 'Metadata model terlalu besar.' });
            return;
          }
          try {
            const decoded = Buffer.from(rawMetaHeader, 'base64').toString('utf8');
            const parsed = JSON.parse(decoded);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              meta = parsed as Record<string, unknown>;
            }
          } catch {
            res.status(400).json({ error: 'Format header metadata model tidak valid.' });
            return;
          }
        }

        const requestedFormat =
          typeof meta.format === 'string' && VALID_MODEL_FORMATS.has(meta.format.toLowerCase())
            ? (meta.format.toLowerCase() as SupportedModelFormat)
            : typeof meta.originalFileName === 'string'
            ? getModelFormatFromName(meta.originalFileName) ?? 'glb'
            : 'glb';

        const check = validateModelBuffer(buf, requestedFormat);
        if (!check.ok) {
          res.status(400).json({ error: check.error });
          return;
        }

        const rawName =
          typeof meta.name === 'string' && meta.name.trim()
            ? meta.name.trim()
            : typeof meta.originalFileName === 'string' && meta.originalFileName.trim()
            ? meta.originalFileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim()
            : `Model ${requestedFormat.toUpperCase()}`;
        const safeName = rawName.replace(/[\x00-\x1f]/g, '').slice(0, 80) || `Model ${requestedFormat.toUpperCase()}`;

        const slug = safeName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 32) || 'asset';
        const id = `${requestedFormat}_${crypto.randomBytes(6).toString('hex')}`;
        const fileName = `${id}_${slug}.${requestedFormat}`;
        const targetPath = resolveConfinedUserGlbPath(fileName);
        if (!targetPath) {
          res.status(400).json({ error: 'Nama file tujuan tidak valid.' });
          return;
        }

        const category =
          typeof meta.category === 'string' && VALID_GLB_CATEGORIES.has(meta.category)
            ? meta.category
            : 'prop';
        const frontAxis =
          typeof meta.frontAxis === 'string' && VALID_FRONT_AXES.has(meta.frontAxis)
            ? meta.frontAxis
            : '+z';
        const defaultMaxDim =
          typeof meta.defaultMaxDim === 'number' && Number.isFinite(meta.defaultMaxDim)
            ? Math.max(0.1, Math.min(50, Number(meta.defaultMaxDim.toFixed(2))))
            : 2.0;
        const description =
          typeof meta.description === 'string'
            ? meta.description.replace(/[\x00-\x1f]/g, ' ').trim().slice(0, 300)
            : '';
        const tags = sanitizeTags(meta.tags);
        const animationClips = sanitizeGlbClips(meta.animationClips);
        const boneNames = Array.isArray(meta.boneNames)
          ? meta.boneNames
              .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
              .map((b) => b.trim().slice(0, 64))
              .slice(0, 40)
          : [];
        const rawDimsArr = Array.isArray(meta.rawDimensions) ? meta.rawDimensions : [1, 1, 1];
        const rawDimensions: [number, number, number] = [0, 1, 2].map((i) => {
          const v = Number(rawDimsArr[i]);
          return Number.isFinite(v) && v > 0 ? Math.min(10000, Number(v.toFixed(3))) : 1;
        }) as [number, number, number];
        const meshCount =
          typeof meta.meshCount === 'number' && Number.isFinite(meta.meshCount)
            ? Math.max(0, Math.min(100000, Math.round(meta.meshCount)))
            : 0;
        const triangleCount =
          typeof meta.triangleCount === 'number' && Number.isFinite(meta.triangleCount)
            ? Math.max(0, Math.min(50000000, Math.round(meta.triangleCount)))
            : 0;

        ensureGlbStorageDirs();
        fs.writeFileSync(targetPath, buf);

        const now = new Date().toISOString();
        const record: ServerGlbAssetRecord = {
          id,
          name: safeName,
          fileName,
          url: `/models/user/${fileName}`,
          format: requestedFormat,
          category,
          tags,
          description,
          defaultMaxDim,
          frontAxis,
          fileSizeBytes: buf.byteLength,
          meshCount,
          triangleCount,
          hasRig: Boolean(meta.hasRig),
          boneNames,
          animationClips,
          rawDimensions,
          enabledForAi: meta.enabledForAi !== false,
          source: 'user',
          createdAt: now,
          updatedAt: now,
        };

        writeUserGlbCatalog([record, ...current]);
        res.status(201).json({ item: record });
      } catch (err) {
        console.error('[GLB Library Upload Error]', err);
        res.status(500).json({ error: 'Gagal menyimpan file model GLB.' });
      }
    }
  );

  app.patch('/api/glb-library/:id', (req, res) => {
    try {
      const id = String(req.params.id || '');
      if (!SAFE_GLB_ID_RE.test(id)) {
        res.status(400).json({ error: 'ID model GLB tidak valid.' });
        return;
      }
      const current = readUserGlbCatalog();
      const idx = current.findIndex((it) => it.id === id);
      if (idx < 0) {
        res.status(404).json({ error: 'Model GLB tidak ditemukan.' });
        return;
      }
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const prev = current[idx];
      const updated: ServerGlbAssetRecord = {
        ...prev,
        ...(typeof body.name === 'string' && body.name.trim()
          ? { name: body.name.replace(/[\x00-\x1f]/g, '').trim().slice(0, 80) }
          : {}),
        ...(typeof body.category === 'string' && VALID_GLB_CATEGORIES.has(body.category)
          ? { category: body.category }
          : {}),
        ...(body.tags !== undefined ? { tags: sanitizeTags(body.tags) } : {}),
        ...(typeof body.description === 'string'
          ? { description: body.description.replace(/[\x00-\x1f]/g, ' ').trim().slice(0, 300) }
          : {}),
        ...(typeof body.defaultMaxDim === 'number' && Number.isFinite(body.defaultMaxDim)
          ? { defaultMaxDim: Math.max(0.1, Math.min(50, Number(body.defaultMaxDim.toFixed(2)))) }
          : {}),
        ...(typeof body.frontAxis === 'string' && VALID_FRONT_AXES.has(body.frontAxis)
          ? { frontAxis: body.frontAxis }
          : {}),
        ...(typeof body.enabledForAi === 'boolean' ? { enabledForAi: body.enabledForAi } : {}),
        updatedAt: new Date().toISOString(),
      };
      current[idx] = updated;
      writeUserGlbCatalog(current);
      res.json({ item: updated });
    } catch (err) {
      console.error('[GLB Library Patch Error]', err);
      res.status(500).json({ error: 'Gagal memperbarui metadata model GLB.' });
    }
  });

  app.delete('/api/glb-library/:id', (req, res) => {
    try {
      const id = String(req.params.id || '');
      if (!SAFE_GLB_ID_RE.test(id)) {
        res.status(400).json({ error: 'ID model GLB tidak valid.' });
        return;
      }
      const current = readUserGlbCatalog();
      const target = current.find((it) => it.id === id);
      if (!target) {
        res.status(404).json({ error: 'Model GLB tidak ditemukan.' });
        return;
      }
      const filePath = resolveConfinedUserGlbPath(target.fileName);
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      writeUserGlbCatalog(current.filter((it) => it.id !== id));
      res.json({ ok: true, id });
    } catch (err) {
      console.error('[GLB Library Delete Error]', err);
      res.status(500).json({ error: 'Gagal menghapus model GLB.' });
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
