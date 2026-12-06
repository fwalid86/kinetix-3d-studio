import { SerializedProjectNode } from './projectStorage';

export interface PersonalAssetItem {
  format: 'kinetix3d-asset';
  version: 1;
  id: string;
  name: string;
  savedAt: string;
  kindLabel: string;
  partCount: number;
  node: SerializedProjectNode;
}

const LIB_STORAGE_KEY = 'kinetix_personal_assets_v1';

export function loadPersonalAssets(): PersonalAssetItem[] {
  try {
    const raw = window.localStorage.getItem(LIB_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PersonalAssetItem =>
        Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && item.node?.meta)
    );
  } catch {
    return [];
  }
}

export function savePersonalAsset(item: PersonalAssetItem): {
  ok: boolean;
  items: PersonalAssetItem[];
  error?: string;
} {
  const existing = loadPersonalAssets();
  const next = [item, ...existing.filter((x) => x.id !== item.id)];
  try {
    window.localStorage.setItem(LIB_STORAGE_KEY, JSON.stringify(next));
    return { ok: true, items: next };
  } catch {
    return {
      ok: false,
      items: existing,
      error:
        'Penyimpanan browser penuh. Hapus aset lama di Pustaka Saya atau ekspor sebagai file .kinetix-asset.json.',
    };
  }
}

export function deletePersonalAsset(id: string): PersonalAssetItem[] {
  const next = loadPersonalAssets().filter((x) => x.id !== id);
  try {
    window.localStorage.setItem(LIB_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage write errors on delete
  }
  return next;
}

export function downloadPersonalAssetJson(item: PersonalAssetItem): void {
  const safeName = item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'aset-3d';
  const blob = new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.kinetix-asset.json`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parsePersonalAssetJson(text: string): PersonalAssetItem {
  const parsed = JSON.parse(text) as Partial<PersonalAssetItem>;
  if (!parsed || !parsed.node || !parsed.node.meta) {
    throw new Error('Format file bukan aset Kinetix 3D (.kinetix-asset.json) yang valid.');
  }
  return {
    format: 'kinetix3d-asset',
    version: 1,
    id: `pa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: (typeof parsed.name === 'string' && parsed.name.trim()) || parsed.node.meta.name || 'Aset Impor',
    savedAt: new Date().toISOString(),
    kindLabel: parsed.kindLabel || parsed.node.meta.kind || 'custom_mesh',
    partCount: parsed.partCount ?? parsed.node.serializedParts?.length ?? 1,
    node: parsed.node,
  };
}
