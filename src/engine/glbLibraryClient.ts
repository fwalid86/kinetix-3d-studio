import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';

export type SupportedModelFormat = 'glb' | 'gltf' | 'fbx' | 'obj' | 'stl' | 'ply';

export const SUPPORTED_MODEL_FORMATS: SupportedModelFormat[] = [
  'glb',
  'fbx',
  'obj',
  'gltf',
  'stl',
  'ply',
];

export function getModelFormatFromFileName(fileName: string): SupportedModelFormat | null {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  return SUPPORTED_MODEL_FORMATS.includes(ext as SupportedModelFormat)
    ? (ext as SupportedModelFormat)
    : null;
}

export type GlbAssetCategory =
  | 'character'
  | 'animal'
  | 'vehicle'
  | 'prop'
  | 'architecture'
  | 'nature'
  | 'furniture'
  | 'effect'
  | 'other';

export type GlbFrontAxis = '+z' | '-z' | '+x' | '-x';

export interface GlbAnimationClipInfo {
  name: string;
  duration: number;
}

export interface UserGlbAssetRecord {
  id: string;
  name: string;
  fileName: string;
  url: string;
  format?: SupportedModelFormat;
  category: GlbAssetCategory;
  tags: string[];
  description: string;
  defaultMaxDim: number;
  frontAxis: GlbFrontAxis;
  fileSizeBytes: number;
  meshCount: number;
  triangleCount: number;
  hasRig: boolean;
  boneNames: string[];
  animationClips: GlbAnimationClipInfo[];
  rawDimensions: [number, number, number];
  enabledForAi: boolean;
  source: 'user' | 'bundled';
  createdAt: string;
  updatedAt: string;
}

export interface GlbInspectionResult {
  suggestedName: string;
  format: SupportedModelFormat;
  fileSizeBytes: number;
  meshCount: number;
  triangleCount: number;
  hasRig: boolean;
  boneNames: string[];
  animationClips: GlbAnimationClipInfo[];
  rawDimensions: [number, number, number];
  suggestedCategory: GlbAssetCategory;
  suggestedMaxDim: number;
  suggestedTags: string[];
}

export interface OnlineModelSearchItem {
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

export interface OnlineModelSearchResponse {
  items: OnlineModelSearchItem[];
  total: number;
  page: number;
  totalPages: number;
  source: '3dassets' | 'khronos';
  translatedQuery?: string;
}

export const GLB_CATEGORY_LABELS: Record<GlbAssetCategory, string> = {
  character: 'Karakter',
  animal: 'Hewan',
  vehicle: 'Kendaraan',
  prop: 'Prop / Benda',
  architecture: 'Bangunan',
  nature: 'Alam / Pohon',
  furniture: 'Furnitur',
  effect: 'Efek / Abstrak',
  other: 'Lainnya',
};

let inspectDracoLoader: DRACOLoader | null = null;
function getInspectDracoLoader(): DRACOLoader {
  if (!inspectDracoLoader) {
    inspectDracoLoader = new DRACOLoader();
    inspectDracoLoader.setDecoderPath('/draco/');
  }
  return inspectDracoLoader;
}

function guessCategoryAndSize(
  name: string,
  hasRig: boolean,
  clips: GlbAnimationClipInfo[]
): { category: GlbAssetCategory; maxDim: number; tags: string[] } {
  const lower = name.toLowerCase();
  const clipText = clips.map((c) => c.name.toLowerCase()).join(' ');
  const tokens = lower
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .split(/[\s_-]+/)
    .filter((t) => t.length >= 2 && t.length <= 24)
    .slice(0, 8);

  if (/\b(car|sedan|suv|truck|bus|bike|motor|plane|jet|ship|boat|train|tank|heli|drone|rocket|mobil|pesawat|kapal|kereta)\b/.test(lower)) {
    return { category: 'vehicle', maxDim: 4.2, tags: tokens };
  }
  if (/\b(dog|cat|bird|horse|fish|wolf|lion|bear|cow|chicken|dragon|dino|shark|animal|kucing|anjing|burung|kuda|ikan)\b/.test(lower)) {
    return { category: 'animal', maxDim: 1.4, tags: tokens };
  }
  if (/\b(house|building|city|tower|castle|bridge|shop|room|wall|gate|road|street|temple|mosque|rumah|gedung|kota|masjid)\b/.test(lower)) {
    return { category: 'architecture', maxDim: 8.0, tags: tokens };
  }
  if (/\b(tree|pine|oak|palm|bush|shrub|fern|grass|rock|stone|cliff|flower|plant|forest|mountain|pohon|batu|rumput|bunga)\b/.test(lower)) {
    return { category: 'nature', maxDim: 3.5, tags: tokens };
  }
  if (/\b(chair|table|desk|sofa|couch|bed|lamp|shelf|cabinet|door|kursi|meja|lemari|kasur|lampu)\b/.test(lower)) {
    return { category: 'furniture', maxDim: 1.6, tags: tokens };
  }
  if (
    hasRig ||
    /\b(walk|run|idle|jump|dance|wave|attack)\b/.test(clipText) ||
    /\b(human|person|man|woman|boy|girl|kid|robot|mech|soldier|knight|astronaut|hero|character|avatar|doctor|chef|orang|karakter|manusia)\b/.test(
      lower
    )
  ) {
    return { category: 'character', maxDim: 1.8, tags: tokens };
  }
  return { category: 'prop', maxDim: 1.4, tags: tokens };
}

function prettifyFileName(fileName: string): string {
  const base = fileName.replace(/\.[^/.]+$/, '');
  const cleaned = base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Model 3D';
  return cleaned
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ')
    .slice(0, 72);
}

/**
 * Verify and inspect geometry/rig/animation metadata in-browser for GLB, GLTF, FBX, OBJ, STL, and PLY.
 */
export async function inspectModelFile(file: File): Promise<GlbInspectionResult> {
  const format = getModelFormatFromFileName(file.name);
  if (!format) {
    throw new Error('Format file tidak didukung. Gunakan .glb, .gltf, .fbx, .obj, .stl, atau .ply.');
  }
  if (file.size < 16) {
    throw new Error(`File terlalu kecil untuk menjadi model .${format} yang valid.`);
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error(`Ukuran file melebihi batas maksimum 25 MB per model .${format}.`);
  }

  const buffer = await file.arrayBuffer();
  let rootObj: THREE.Object3D;
  let clips: THREE.AnimationClip[] = [];

  if (format === 'glb' || format === 'gltf') {
    if (format === 'glb') {
      if (buffer.byteLength < 20) {
        throw new Error('File terlalu kecil untuk menjadi model .glb yang valid.');
      }
      const view = new DataView(buffer);
      const magic = view.getUint32(0, true);
      const version = view.getUint32(4, true);
      if (magic !== 0x46546c67 || version !== 2) {
        throw new Error('File bukan format binary glTF 2.0 (.glb) yang valid.');
      }
    }
    const loader = new GLTFLoader();
    loader.setDRACOLoader(getInspectDracoLoader());
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await new Promise<{
      scene: THREE.Group;
      animations: THREE.AnimationClip[];
    }>((resolve, reject) => {
      loader.parse(
        buffer,
        '',
        (parsed) => resolve({ scene: parsed.scene, animations: parsed.animations || [] }),
        (err) => reject(err instanceof Error ? err : new Error(`Gagal membaca struktur file .${format}.`))
      );
    });
    rootObj = gltf.scene;
    clips = gltf.animations;
  } else if (format === 'fbx') {
    const fbx = new FBXLoader().parse(buffer, '');
    rootObj = fbx;
    clips = fbx.animations || [];
  } else if (format === 'obj') {
    const text = new TextDecoder().decode(buffer);
    rootObj = new OBJLoader().parse(text);
  } else if (format === 'stl') {
    const geo = new STLLoader().parse(buffer);
    rootObj = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  } else {
    const geo = new PLYLoader().parse(buffer);
    rootObj = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  }

  let meshCount = 0;
  let triangleCount = 0;
  let hasRig = false;
  const boneSet = new Set<string>();

  rootObj.updateMatrixWorld(true);
  rootObj.traverse((child) => {
    if ((child as THREE.Bone).isBone) {
      hasRig = true;
      const bn = child.name.trim();
      if (bn && boneSet.size < 40) boneSet.add(bn.slice(0, 64));
    }
    if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
      hasRig = true;
    }
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      meshCount += 1;
      const geo = mesh.geometry;
      if (geo.index) {
        triangleCount += Math.round(geo.index.count / 3);
      } else if (geo.attributes.position) {
        triangleCount += Math.round(geo.attributes.position.count / 3);
      }
    }
  });

  const box = new THREE.Box3().setFromObject(rootObj);
  const size = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getSize(size);
  }
  const rawDimensions: [number, number, number] = [
    Number(size.x.toFixed(3)) || 1,
    Number(size.y.toFixed(3)) || 1,
    Number(size.z.toFixed(3)) || 1,
  ];

  const animationClips: GlbAnimationClipInfo[] = clips.slice(0, 60).map((clip, i) => ({
    name: (clip.name || `Clip_${i + 1}`).trim().slice(0, 80),
    duration: Number(Math.max(0, clip.duration || 0).toFixed(2)),
  }));

  rootObj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose?.();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => m?.dispose?.());
    }
  });

  const suggestedName = prettifyFileName(file.name);
  const guess = guessCategoryAndSize(suggestedName, hasRig, animationClips);

  return {
    suggestedName,
    format,
    fileSizeBytes: file.size,
    meshCount,
    triangleCount,
    hasRig,
    boneNames: Array.from(boneSet),
    animationClips,
    rawDimensions,
    suggestedCategory: guess.category,
    suggestedMaxDim: guess.maxDim,
    suggestedTags: guess.tags,
  };
}

export const inspectGlbFile = inspectModelFile;

function encodeUtf8Base64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function fetchGlbLibrary(): Promise<UserGlbAssetRecord[]> {
  const res = await fetch('/api/glb-library');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Gagal memuat pustaka model 3D (HTTP ${res.status}).`);
  }
  return Array.isArray(data.items) ? (data.items as UserGlbAssetRecord[]) : [];
}

export async function uploadGlbAsset(
  file: File,
  meta: {
    name: string;
    format?: SupportedModelFormat;
    category: GlbAssetCategory;
    tags: string[];
    description: string;
    defaultMaxDim: number;
    frontAxis: GlbFrontAxis;
    meshCount: number;
    triangleCount: number;
    hasRig: boolean;
    boneNames: string[];
    animationClips: GlbAnimationClipInfo[];
    rawDimensions: [number, number, number];
    enabledForAi?: boolean;
  }
): Promise<UserGlbAssetRecord> {
  const payloadHeader = encodeUtf8Base64(
    JSON.stringify({
      originalFileName: file.name.slice(0, 120),
      format: meta.format ?? getModelFormatFromFileName(file.name) ?? 'glb',
      ...meta,
    })
  );
  const res = await fetch('/api/glb-library/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-Glb-Meta': payloadHeader,
    },
    body: await file.arrayBuffer(),
  });
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    throw new Error(
      (typeof data?.error === 'string' && data.error) ||
        `Gagal mengunggah file model 3D (HTTP ${res.status}).`
    );
  }
  if (!data?.item || typeof data.item !== 'object') {
    throw new Error('Respons unggah model 3D dari server tidak valid.');
  }
  return data.item as UserGlbAssetRecord;
}

export async function updateGlbAsset(
  id: string,
  patch: Partial<
    Pick<
      UserGlbAssetRecord,
      'name' | 'category' | 'tags' | 'description' | 'defaultMaxDim' | 'frontAxis' | 'enabledForAi'
    >
  >
): Promise<UserGlbAssetRecord> {
  const res = await fetch(`/api/glb-library/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    throw new Error(
      (typeof data?.error === 'string' && data.error) ||
        `Gagal memperbarui metadata model 3D (HTTP ${res.status}).`
    );
  }
  if (!data?.item || typeof data.item !== 'object') {
    throw new Error('Respons pembaruan metadata model 3D tidak valid.');
  }
  return data.item as UserGlbAssetRecord;
}

export async function deleteGlbAsset(id: string): Promise<void> {
  const res = await fetch(`/api/glb-library/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    throw new Error(
      (typeof data?.error === 'string' && data.error) ||
        `Gagal menghapus model 3D (HTTP ${res.status}).`
    );
  }
}

export async function searchOnlineModels(params: {
  q?: string;
  category?: string;
  source?: '3dassets' | 'khronos';
  animated?: boolean;
  page?: number;
  limit?: number;
}): Promise<OnlineModelSearchResponse> {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  if (params.source) qs.set('source', params.source);
  if (params.animated) qs.set('animated', 'true');
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));

  const res = await fetch(`/api/online-models/search?${qs.toString()}`);
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    throw new Error(
      (typeof data?.error === 'string' && data.error) ||
        `Gagal mencari model 3D online (HTTP ${res.status}).`
    );
  }
  const rawItems = Array.isArray(data?.items)
    ? (data.items as OnlineModelSearchItem[])
    : Array.isArray(data?.results)
    ? (data.results as OnlineModelSearchItem[])
    : null;
  if (!rawItems) {
    throw new Error('Respons pencarian model 3D online tidak valid. Coba ulangi beberapa saat lagi.');
  }
  return {
    items: rawItems,
    total: Number(data?.total) || rawItems.length,
    page: Math.max(1, Number(data?.page) || params.page || 1),
    totalPages: Math.max(1, Number(data?.totalPages) || 1),
    source: data?.source === 'khronos' ? 'khronos' : '3dassets',
    translatedQuery: typeof data?.translatedQuery === 'string' ? data.translatedQuery : undefined,
  };
}

export async function importOnlineModelToLibrary(
  item: OnlineModelSearchItem,
  enabledForAi = true
): Promise<UserGlbAssetRecord> {
  const res = await fetch('/api/online-models/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: item.cdnUrl,
      title: item.title,
      categorySlug: item.categorySlug,
      tags: item.tags,
      summary: item.summary,
      sizeMeters: item.sizeMeters,
      meshes: item.meshes,
      triangles: item.triangles,
      animationNames: item.animationNames,
      enabledForAi,
    }),
  });
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    throw new Error(
      (typeof data?.error === 'string' && data.error) ||
        `Gagal mengimpor model 3D online (HTTP ${res.status}).`
    );
  }
  if (!data?.item || typeof data.item !== 'object') {
    throw new Error('Respons impor model 3D online tidak valid.');
  }
  return data.item as UserGlbAssetRecord;
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
