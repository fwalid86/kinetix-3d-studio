import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  Copy,
  Edit3,
  Film,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  GLB_CATEGORY_LABELS,
  GlbAssetCategory,
  GlbFrontAxis,
  GlbInspectionResult,
  UserGlbAssetRecord,
  deleteGlbAsset,
  formatBytesCompact,
  inspectGlbFile,
  updateGlbAsset,
  uploadGlbAsset,
} from '../engine/glbLibraryClient';

interface PendingGlbUpload {
  localId: string;
  file: File;
  inspection: GlbInspectionResult;
  name: string;
  category: GlbAssetCategory;
  tagsText: string;
  description: string;
  defaultMaxDim: number;
  frontAxis: GlbFrontAxis;
  enabledForAi: boolean;
  uploading?: boolean;
  error?: string;
}

interface GlbLibraryModalProps {
  open: boolean;
  onClose: () => void;
  items: UserGlbAssetRecord[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onItemsChanged: (next: UserGlbAssetRecord[]) => void;
  onSpawnModel: (item: UserGlbAssetRecord, clipName?: string) => void;
  onNotify: (msg: string) => void;
}

const CATEGORY_KEYS = Object.keys(GLB_CATEGORY_LABELS) as GlbAssetCategory[];

export const GlbLibraryModal: React.FC<GlbLibraryModalProps> = ({
  open,
  onClose,
  items,
  loading,
  onRefresh,
  onItemsChanged,
  onSpawnModel,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<'user' | 'bundled'>('user');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<GlbAssetCategory | 'all'>('all');
  const [dragOver, setDragOver] = useState(false);
  const [inspectingCount, setInspectingCount] = useState(0);
  const [pendingList, setPendingList] = useState<PendingGlbUpload[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    category: GlbAssetCategory;
    tagsText: string;
    description: string;
    defaultMaxDim: number;
    frontAxis: GlbFrontAxis;
    enabledForAi: boolean;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      void onRefresh();
    }
  }, [open, onRefresh]);

  const userItems = useMemo(() => items.filter((i) => i.source === 'user'), [items]);
  const bundledItems = useMemo(() => items.filter((i) => i.source === 'bundled'), [items]);
  const aiEnabledCount = useMemo(
    () => userItems.filter((i) => i.enabledForAi !== false).length,
    [userItems]
  );

  const filteredItems = useMemo(() => {
    const base = tab === 'user' ? userItems : bundledItems;
    const q = search.trim().toLowerCase();
    return base.filter((it) => {
      if (categoryFilter !== 'all' && it.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.tags.some((t) => t.toLowerCase().includes(q)) ||
        it.animationClips.some((c) => c.name.toLowerCase().includes(q))
      );
    });
  }, [tab, userItems, bundledItems, search, categoryFilter]);

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) => f.name.toLowerCase().endsWith('.glb'));
      if (files.length === 0) {
        onNotify('Pilih file berformat .glb (glTF 2.0 binary).');
        return;
      }
      setTab('user');
      setInspectingCount((c) => c + files.length);
      const nextStaged: PendingGlbUpload[] = [];
      for (const file of files) {
        try {
          const inspection = await inspectGlbFile(file);
          nextStaged.push({
            localId: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            file,
            inspection,
            name: inspection.suggestedName,
            category: inspection.suggestedCategory,
            tagsText: inspection.suggestedTags.join(', '),
            description: '',
            defaultMaxDim: inspection.suggestedMaxDim,
            frontAxis: '+z',
            enabledForAi: true,
          });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Gagal memeriksa file GLB.';
          onNotify(`${file.name}: ${msg}`);
        } finally {
          setInspectingCount((c) => Math.max(0, c - 1));
        }
      }
      if (nextStaged.length > 0) {
        setPendingList((prev) => [...nextStaged, ...prev]);
      }
    },
    [onNotify]
  );

  const uploadSinglePending = useCallback(
    async (entry: PendingGlbUpload): Promise<UserGlbAssetRecord | null> => {
      setPendingList((prev) =>
        prev.map((p) => (p.localId === entry.localId ? { ...p, uploading: true, error: undefined } : p))
      );
      try {
        const tags = entry.tagsText
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
        const created = await uploadGlbAsset(entry.file, {
          name: entry.name.trim() || entry.inspection.suggestedName,
          category: entry.category,
          tags,
          description: entry.description.trim(),
          defaultMaxDim: Number(entry.defaultMaxDim) || 2.0,
          frontAxis: entry.frontAxis,
          meshCount: entry.inspection.meshCount,
          triangleCount: entry.inspection.triangleCount,
          hasRig: entry.inspection.hasRig,
          boneNames: entry.inspection.boneNames,
          animationClips: entry.inspection.animationClips,
          rawDimensions: entry.inspection.rawDimensions,
          enabledForAi: entry.enabledForAi,
        });
        setPendingList((prev) => prev.filter((p) => p.localId !== entry.localId));
        return created;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal mengunggah.';
        setPendingList((prev) =>
          prev.map((p) => (p.localId === entry.localId ? { ...p, uploading: false, error: msg } : p))
        );
        return null;
      }
    },
    []
  );

  const handleUploadOne = useCallback(
    async (entry: PendingGlbUpload) => {
      const created = await uploadSinglePending(entry);
      if (created) {
        onItemsChanged([created, ...items]);
        onNotify(`"${created.name}" ditambahkan ke Pustaka GLB & siap dipakai AI!`);
      }
    },
    [items, onItemsChanged, onNotify, uploadSinglePending]
  );

  const handleUploadAllPending = useCallback(async () => {
    const queue = pendingList.filter((p) => !p.uploading);
    if (queue.length === 0) return;
    const added: UserGlbAssetRecord[] = [];
    for (const entry of queue) {
      const created = await uploadSinglePending(entry);
      if (created) added.push(created);
    }
    if (added.length > 0) {
      onItemsChanged([...added.reverse(), ...items]);
      onNotify(`${added.length} model GLB berhasil disimpan ke Pustaka!`);
    }
  }, [items, onItemsChanged, onNotify, pendingList, uploadSinglePending]);

  const handleToggleAi = useCallback(
    async (item: UserGlbAssetRecord) => {
      if (item.source !== 'user') return;
      setBusyId(item.id);
      try {
        const updated = await updateGlbAsset(item.id, { enabledForAi: !item.enabledForAi });
        onItemsChanged(items.map((x) => (x.id === updated.id ? updated : x)));
      } catch (err: unknown) {
        onNotify(err instanceof Error ? err.message : 'Gagal mengubah status AI.');
      } finally {
        setBusyId(null);
      }
    },
    [items, onItemsChanged, onNotify]
  );

  const handleStartEdit = (item: UserGlbAssetRecord) => {
    setEditingId(item.id);
    setEditDraft({
      name: item.name,
      category: item.category,
      tagsText: item.tags.join(', '),
      description: item.description,
      defaultMaxDim: item.defaultMaxDim,
      frontAxis: item.frontAxis,
      enabledForAi: item.enabledForAi,
    });
  };

  const handleSaveEdit = async () => {
    if (!editingId || !editDraft) return;
    setSavingEdit(true);
    try {
      const updated = await updateGlbAsset(editingId, {
        name: editDraft.name.trim(),
        category: editDraft.category,
        tags: editDraft.tagsText
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        description: editDraft.description.trim(),
        defaultMaxDim: Math.max(0.1, Math.min(50, Number(editDraft.defaultMaxDim) || 2)),
        frontAxis: editDraft.frontAxis,
        enabledForAi: editDraft.enabledForAi,
      });
      onItemsChanged(items.map((x) => (x.id === updated.id ? updated : x)));
      setEditingId(null);
      setEditDraft(null);
      onNotify(`Metadata "${updated.name}" diperbarui.`);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (item: UserGlbAssetRecord) => {
    setBusyId(item.id);
    try {
      await deleteGlbAsset(item.id);
      onItemsChanged(items.filter((x) => x.id !== item.id));
      setConfirmDeleteId(null);
      onNotify(`"${item.name}" dihapus dari Pustaka GLB.`);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus model.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopySnippet = (item: UserGlbAssetRecord) => {
    const firstClip = item.animationClips[0]?.name;
    const clipPart = firstClip ? `, clip: ${JSON.stringify(firstClip)}` : '';
    const snippet = `const model = kx.addModel(${JSON.stringify(item.url)}, { name: ${JSON.stringify(item.name)}, position: [0, 0, 0], maxDim: ${item.defaultMaxDim}${clipPart} });`;
    void navigator.clipboard?.writeText(snippet).then(() => {
      setCopiedId(item.id);
      onNotify('Kode kx.addModel disalin ke clipboard.');
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1500);
    });
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#11151f] border border-white/12 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 bg-[#151a26] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Box className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-100 truncate">
                Pustaka Model GLB Kustom (AI-Ready)
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {userItems.length} model diunggah ·{' '}
                <span className="text-emerald-300">{aiEnabledCount} aktif untuk AI Director & Storyboard</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".glb"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void handleFilesSelected(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload .GLB
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Tutup"
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Drag & Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files?.length) {
                void handleFilesSelected(e.dataTransfer.files);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-xl border border-dashed px-4 py-3.5 text-center transition-colors ${
              dragOver
                ? 'border-amber-400 bg-amber-500/10'
                : 'border-white/15 bg-[#161b27] hover:border-amber-400/50 hover:bg-[#192030]'
            }`}
          >
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-xs text-slate-300">
              {inspectingCount > 0 ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                  <span>Memeriksa struktur & klip animasi {inspectingCount} file .glb...</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    Tarik & lepas satu atau beberapa file <strong className="text-slate-100">.glb</strong> ke sini (maks 25 MB/file)
                  </span>
                </>
              )}
            </div>
            <p className="text-[10px] text-slate-400 mt-1">
              Otomatis mendeteksi ukuran, jumlah mesh/segitiga, skeleton/rig, dan klip animasi bawaan (Draco didukung).
            </p>
          </div>

          {/* Pending Staging Queue */}
          {pendingList.length > 0 && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/5 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-200">
                  Siap Diunggah ({pendingList.length} file) — periksa nama & tag agar AI mudah menemukan
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPendingList([])}
                    className="px-2 py-1 rounded-md text-[11px] text-slate-300 hover:bg-white/10"
                  >
                    Batal Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUploadAllPending()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold"
                  >
                    <Check className="w-3 h-3" />
                    Simpan Semua
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {pendingList.map((entry) => (
                  <div
                    key={entry.localId}
                    className="rounded-lg bg-[#121722] border border-white/10 p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-semibold text-slate-100">{entry.file.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/5 text-slate-300">
                          {formatBytesCompact(entry.inspection.fileSizeBytes)}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white/5 text-slate-300">
                          {entry.inspection.meshCount} mesh · {entry.inspection.triangleCount.toLocaleString()} tri
                        </span>
                        {entry.inspection.hasRig ? (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                            Rigged ({entry.inspection.boneNames.length} bone)
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-300">
                            Statis
                          </span>
                        )}
                        {entry.inspection.animationClips.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-400/30">
                            {entry.inspection.animationClips.length} animasi:{' '}
                            {entry.inspection.animationClips
                              .slice(0, 4)
                              .map((c) => c.name)
                              .join(', ')}
                            {entry.inspection.animationClips.length > 4 ? '…' : ''}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={entry.uploading}
                        onClick={() =>
                          setPendingList((prev) => prev.filter((p) => p.localId !== entry.localId))
                        }
                        className="p-1 rounded hover:bg-white/10 text-slate-400"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[11px]">
                      <input
                        type="text"
                        value={entry.name}
                        onChange={(e) =>
                          setPendingList((prev) =>
                            prev.map((p) =>
                              p.localId === entry.localId ? { ...p, name: e.target.value } : p
                            )
                          )
                        }
                        placeholder="Nama model (mis. Robot Penjaga)"
                        className="sm:col-span-2 bg-[#0c1018] border border-white/10 rounded-md px-2 py-1.5 text-slate-100 focus:outline-none focus:border-amber-400/60"
                      />
                      <select
                        value={entry.category}
                        onChange={(e) =>
                          setPendingList((prev) =>
                            prev.map((p) =>
                              p.localId === entry.localId
                                ? { ...p, category: e.target.value as GlbAssetCategory }
                                : p
                            )
                          )
                        }
                        className="bg-[#0c1018] border border-white/10 rounded-md px-2 py-1.5 text-slate-100 focus:outline-none focus:border-amber-400/60"
                      >
                        {CATEGORY_KEYS.map((k) => (
                          <option key={k} value={k}>
                            {GLB_CATEGORY_LABELS[k]}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          max="50"
                          value={entry.defaultMaxDim}
                          onChange={(e) =>
                            setPendingList((prev) =>
                              prev.map((p) =>
                                p.localId === entry.localId
                                  ? { ...p, defaultMaxDim: Number(e.target.value) }
                                  : p
                              )
                            )
                          }
                          title="Ukuran terpanjang default (meter)"
                          className="w-full bg-[#0c1018] border border-white/10 rounded-md px-2 py-1.5 text-slate-100 focus:outline-none focus:border-amber-400/60"
                        />
                        <span className="text-slate-400 shrink-0">m</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[11px]">
                      <input
                        type="text"
                        value={entry.tagsText}
                        onChange={(e) =>
                          setPendingList((prev) =>
                            prev.map((p) =>
                              p.localId === entry.localId ? { ...p, tagsText: e.target.value } : p
                            )
                          )
                        }
                        placeholder="Tag dipisah koma (mis. robot, karakter, futuristik)"
                        className="sm:col-span-2 bg-[#0c1018] border border-white/10 rounded-md px-2 py-1.5 text-slate-100 focus:outline-none focus:border-amber-400/60"
                      />
                      <input
                        type="text"
                        value={entry.description}
                        onChange={(e) =>
                          setPendingList((prev) =>
                            prev.map((p) =>
                              p.localId === entry.localId
                                ? { ...p, description: e.target.value }
                                : p
                            )
                          )
                        }
                        placeholder="Deskripsi singkat (opsional)"
                        className="bg-[#0c1018] border border-white/10 rounded-md px-2 py-1.5 text-slate-100 focus:outline-none focus:border-amber-400/60"
                      />
                      <select
                        value={entry.frontAxis}
                        onChange={(e) =>
                          setPendingList((prev) =>
                            prev.map((p) =>
                              p.localId === entry.localId
                                ? { ...p, frontAxis: e.target.value as GlbFrontAxis }
                                : p
                            )
                          )
                        }
                        title="Arah depan model"
                        className="bg-[#0c1018] border border-white/10 rounded-md px-2 py-1.5 text-slate-100 focus:outline-none focus:border-amber-400/60"
                      >
                        <option value="+z">Depan: +Z</option>
                        <option value="-z">Depan: -Z</option>
                        <option value="+x">Depan: +X</option>
                        <option value="-x">Depan: -X</option>
                      </select>
                    </div>

                    {entry.error && (
                      <p className="text-[11px] text-rose-300">{entry.error}</p>
                    )}

                    <div className="flex items-center justify-between pt-0.5">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={entry.enabledForAi}
                          onChange={(e) =>
                            setPendingList((prev) =>
                              prev.map((p) =>
                                p.localId === entry.localId
                                  ? { ...p, enabledForAi: e.target.checked }
                                  : p
                              )
                            )
                          }
                          className="accent-emerald-500"
                        />
                        Izinkan AI Director & Storyboard memakai model ini
                      </label>
                      <button
                        type="button"
                        disabled={entry.uploading}
                        onClick={() => void handleUploadOne(entry)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-[11px] font-bold"
                      >
                        {entry.uploading ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Upload className="w-3 h-3" />
                        )}
                        {entry.uploading ? 'Mengunggah...' : 'Simpan'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tabs & Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-[#0d111a] border border-white/10 p-0.5 self-start">
              <button
                type="button"
                onClick={() => setTab('user')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                  tab === 'user'
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                Model Saya ({userItems.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('bundled')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                  tab === 'bundled'
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                Bawaan Studio ({bundledItems.length})
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, tag, klip animasi..."
                  className="w-full bg-[#0d111a] border border-white/10 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400/60"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as GlbAssetCategory | 'all')}
                className="bg-[#0d111a] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400/60"
              >
                <option value="all">Semua Kategori</option>
                {CATEGORY_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {GLB_CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Grid List */}
          {loading && items.length === 0 ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
              Memuat pustaka GLB...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center rounded-xl border border-white/8 bg-[#151a26]/60 px-4">
              <Box className="w-7 h-7 text-slate-500 mx-auto mb-2" />
              <p className="text-xs font-medium text-slate-300">
                {tab === 'user' && userItems.length === 0
                  ? 'Belum ada model .glb yang diunggah.'
                  : 'Tidak ada model yang cocok dengan pencarian.'}
              </p>
              {tab === 'user' && userItems.length === 0 && (
                <p className="text-[11px] text-slate-400 mt-1 max-w-md mx-auto">
                  Unggah model CC0 dari Quaternius, KayKit, Kenney, Poly Pizza, atau Poly Haven agar AI Director & Storyboard bisa langsung memuat dan menganimasikannya.
                </p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredItems.map((item) => {
                const isEditing = editingId === item.id && editDraft;
                const isBusy = busyId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#161b27] border border-white/10 p-3 flex flex-col justify-between gap-2.5"
                  >
                    {isEditing ? (
                      <div className="space-y-2 text-[11px]">
                        <input
                          type="text"
                          value={editDraft.name}
                          onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                          className="w-full bg-[#0c1018] border border-white/15 rounded-md px-2 py-1.5 text-slate-100"
                        />
                        <div className="grid grid-cols-3 gap-1.5">
                          <select
                            value={editDraft.category}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                category: e.target.value as GlbAssetCategory,
                              })
                            }
                            className="bg-[#0c1018] border border-white/15 rounded-md px-2 py-1 text-slate-100"
                          >
                            {CATEGORY_KEYS.map((k) => (
                              <option key={k} value={k}>
                                {GLB_CATEGORY_LABELS[k]}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            step="0.1"
                            min="0.1"
                            max="50"
                            value={editDraft.defaultMaxDim}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                defaultMaxDim: Number(e.target.value),
                              })
                            }
                            className="bg-[#0c1018] border border-white/15 rounded-md px-2 py-1 text-slate-100"
                          />
                          <select
                            value={editDraft.frontAxis}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                frontAxis: e.target.value as GlbFrontAxis,
                              })
                            }
                            className="bg-[#0c1018] border border-white/15 rounded-md px-2 py-1 text-slate-100"
                          >
                            <option value="+z">+Z</option>
                            <option value="-z">-Z</option>
                            <option value="+x">+X</option>
                            <option value="-x">-X</option>
                          </select>
                        </div>
                        <input
                          type="text"
                          value={editDraft.tagsText}
                          onChange={(e) => setEditDraft({ ...editDraft, tagsText: e.target.value })}
                          placeholder="Tag dipisah koma..."
                          className="w-full bg-[#0c1018] border border-white/15 rounded-md px-2 py-1 text-slate-100"
                        />
                        <input
                          type="text"
                          value={editDraft.description}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, description: e.target.value })
                          }
                          placeholder="Deskripsi singkat..."
                          className="w-full bg-[#0c1018] border border-white/15 rounded-md px-2 py-1 text-slate-100"
                        />
                        <div className="flex items-center justify-end gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditDraft(null);
                            }}
                            className="px-2.5 py-1 rounded-md text-slate-300 hover:bg-white/10"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => void handleSaveEdit()}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
                          >
                            {savingEdit && <Loader2 className="w-3 h-3 animate-spin" />}
                            Simpan
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-100 truncate">
                                {item.name}
                              </div>
                              <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                                <span>{GLB_CATEGORY_LABELS[item.category] ?? item.category}</span>
                                <span>· {item.defaultMaxDim}m</span>
                                <span>· {formatBytesCompact(item.fileSizeBytes)}</span>
                                {item.triangleCount > 0 && (
                                  <span>· {item.triangleCount.toLocaleString()} tri</span>
                                )}
                                {item.source === 'user' && (
                                  <span
                                    className={
                                      item.hasRig ? 'text-emerald-300' : 'text-slate-400'
                                    }
                                  >
                                    · {item.hasRig ? 'Rigged' : 'Statis'}
                                  </span>
                                )}
                              </div>
                            </div>

                            {item.source === 'user' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleAi(item)}
                                title={
                                  item.enabledForAi
                                    ? 'Aktif: AI Director otomatis memakai model ini bila cocok'
                                    : 'Nonaktif: AI Director tidak akan memilih model ini'
                                }
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors shrink-0 ${
                                  item.enabledForAi
                                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                                    : 'bg-white/5 text-slate-400 border-white/10'
                                }`}
                              >
                                <Sparkles className="w-2.5 h-2.5" />
                                {item.enabledForAi ? 'AI ON' : 'AI OFF'}
                              </button>
                            )}
                          </div>

                          {item.description && (
                            <p className="text-[11px] text-slate-300 line-clamp-2">
                              {item.description}
                            </p>
                          )}

                          {item.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {item.tags.slice(0, 8).map((tg) => (
                                <span
                                  key={tg}
                                  className="px-1.5 py-0.5 rounded bg-white/5 text-[10px] text-slate-300"
                                >
                                  #{tg}
                                </span>
                              ))}
                            </div>
                          )}

                          {item.animationClips.length > 0 && (
                            <div className="pt-0.5">
                              <div className="flex items-center gap-1 text-[10px] text-sky-300 mb-1">
                                <Film className="w-3 h-3" />
                                <span>
                                  Klip Animasi ({item.animationClips.length}) — klik untuk muat:
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {item.animationClips.slice(0, 6).map((c) => (
                                  <button
                                    key={c.name}
                                    type="button"
                                    onClick={() => onSpawnModel(item, c.name)}
                                    className="px-1.5 py-0.5 rounded bg-sky-500/15 hover:bg-sky-500/30 border border-sky-400/30 text-[10px] text-sky-200 transition-colors"
                                  >
                                    {c.name} ({c.duration}s)
                                  </button>
                                ))}
                                {item.animationClips.length > 6 && (
                                  <span className="text-[10px] text-slate-400 self-center">
                                    +{item.animationClips.length - 6} lagi
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-white/8">
                          <button
                            type="button"
                            onClick={() => onSpawnModel(item)}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-[11px] font-semibold transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Masukkan ke Scene
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopySnippet(item)}
                            title="Salin kode skrip kx.addModel(...)"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 transition-colors"
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-300" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {item.source === 'user' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleStartEdit(item)}
                                title="Edit nama, kategori, tag"
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteId === item.id ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleConfirmDelete(item)}
                                  className="px-2 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[10px] font-bold"
                                >
                                  {isBusy ? '…' : 'Hapus?'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  title="Hapus model GLB"
                                  className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-300 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Tip */}
        <div className="px-4 py-2.5 border-t border-white/10 bg-[#141925] text-[10px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            Tips: Beri <strong className="text-slate-200">nama & tag jelas</strong> (ID/EN) agar AI otomatis memilih model yang tepat saat Anda menulis prompt.
          </span>
          <span>Rekomendasi CC0: Quaternius · KayKit · Kenney · Poly Pizza · Poly Haven</span>
        </div>
      </div>
    </div>
  );
};
