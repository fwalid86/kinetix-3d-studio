import React, { useState } from 'react';
import {
  Box,
  Layers,
  Puzzle,
  Upload,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Copy,
  Trash2,
  Plus,
  Search,
  Crosshair,
  ChevronLeft,
  ChevronRight,
  Link2,
  Bookmark,
  Download,
  Combine,
  X,
  Folder,
  FolderOpen,
  FolderPlus,
  Ungroup,
  ChevronDown,
  Globe,
} from 'lucide-react';
import { AssetCatalogItem, SceneNodeMeta, StudioPluginDefinition } from '../types/studio';
import { BUILTIN_ASSET_CATALOG } from '../engine/realisticModels';
import { PersonalAssetItem } from '../engine/personalAssetLibrary';

interface AssetSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  nodes: SceneNodeMeta[];
  selectedId: string | null;
  selectedIds?: string[];
  plugins: StudioPluginDefinition[];
  onSelectNode: (id: string, opts?: { toggle?: boolean; range?: boolean }) => void;
  onSelectAllNodes?: () => void;
  onClearSelection?: () => void;
  onBatchToggleVisibility?: () => void;
  onBatchToggleLock?: () => void;
  onBatchDuplicate?: () => void;
  onBatchDelete?: () => void;
  onBatchJoinMeshes?: () => void;
  onGroupSelected?: () => void;
  onUngroupNode?: (groupId: string) => void;
  onAddAsset: (assetKey: string) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDuplicateNode: (id: string) => void;
  onDeleteNode: (id: string) => void;
  onFocusNode: (id: string) => void;
  onImportFiles: (files: FileList) => void;
  onImportUrl: (url: string) => Promise<void>;
  onTogglePlugin: (pluginId: string) => void;
  onDeletePlugin: (pluginId: string) => void;
  onOpenPluginModal: () => void;
  personalAssets?: PersonalAssetItem[];
  onSpawnPersonalAsset?: (item: PersonalAssetItem) => void;
  onSaveNodeToLibrary?: (nodeId: string) => void;
  onDeletePersonalAsset?: (id: string) => void;
  onExportPersonalAsset?: (item: PersonalAssetItem) => void;
  onImportPersonalAssetFile?: (file: File) => void;
  onOpenOnlineModelSearch?: () => void;
}

export const AssetSidebar: React.FC<AssetSidebarProps> = ({
  collapsed,
  onToggleCollapse,
  nodes,
  selectedId,
  selectedIds,
  plugins,
  onSelectNode,
  onSelectAllNodes,
  onClearSelection,
  onBatchToggleVisibility,
  onBatchToggleLock,
  onBatchDuplicate,
  onBatchDelete,
  onBatchJoinMeshes,
  onGroupSelected,
  onUngroupNode,
  onAddAsset,
  onToggleVisibility,
  onToggleLock,
  onDuplicateNode,
  onDeleteNode,
  onFocusNode,
  onImportFiles,
  onImportUrl,
  onTogglePlugin,
  onDeletePlugin,
  onOpenPluginModal,
  personalAssets = [],
  onSpawnPersonalAsset,
  onSaveNodeToLibrary,
  onDeletePersonalAsset,
  onExportPersonalAsset,
  onImportPersonalAssetFile,
  onOpenOnlineModelSearch,
}) => {
  const [activeTab, setActiveTab] = useState<'assets' | 'outliner' | 'plugins'>('assets');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<
    'all' | 'realistic' | 'primitive' | 'shape2d' | 'light' | 'camera' | 'plugin' | 'library'
  >('all');
  const [urlInput, setUrlInput] = useState('');
  const [importingUrl, setImportingUrl] = useState(false);
  const [importError, setImportError] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  if (collapsed) {
    return (
      <aside className="w-10 shrink-0 bg-[#12161f] border-r border-white/10 flex flex-col items-center py-3 gap-3 z-10">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Buka Panel Kiri"
          className="p-1.5 rounded hover:bg-white/10 text-slate-300"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('assets');
            onToggleCollapse();
          }}
          title="Aset 3D"
          className="p-1.5 rounded hover:bg-white/10 text-slate-400 hover:text-amber-300"
        >
          <Box className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('outliner');
            onToggleCollapse();
          }}
          title="Hierarki Scene"
          className="p-1.5 rounded hover:bg-white/10 text-slate-400 hover:text-amber-300"
        >
          <Layers className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('plugins');
            onToggleCollapse();
          }}
          title="Plugin Aset"
          className="p-1.5 rounded hover:bg-white/10 text-slate-400 hover:text-amber-300"
        >
          <Puzzle className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  // Merge built-in catalog + enabled plugin assets
  const pluginItems: AssetCatalogItem[] = plugins
    .filter((p) => p.enabled)
    .flatMap((p) =>
      p.assets.map((a) => ({
        key: `plugin:${p.id}:${a.key}`,
        name: a.name,
        category: 'plugin' as const,
        description: `${a.description} (${p.name})`,
        pluginId: p.id,
      }))
    );

  const allItems = [...BUILTIN_ASSET_CATALOG, ...pluginItems].filter((item) => {
    const matchCat = catFilter === 'all' || item.category === catFilter;
    const q = search.trim().toLowerCase();
    const matchSearch = !q || item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  const handleImportUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setImportError('');
    setImportingUrl(true);
    try {
      await onImportUrl(urlInput.trim());
      setUrlInput('');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal memuat URL');
    } finally {
      setImportingUrl(false);
    }
  };

  return (
    <aside className="w-72 shrink-0 bg-[#12161f] border-r border-white/10 flex flex-col h-full z-10 overflow-hidden">
      {/* Tabs Header */}
      <div className="flex items-center justify-between px-2 pt-2 pb-1.5 border-b border-white/10 gap-1">
        <div className="flex items-center gap-1 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab('assets')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === 'assets' ? 'bg-[#1e2433] text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            Aset 3D
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('outliner')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === 'outliner' ? 'bg-[#1e2433] text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Scene ({nodes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('plugins')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === 'plugins' ? 'bg-[#1e2433] text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Puzzle className="w-3.5 h-3.5" />
            Plugin
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          title="Tutup Panel Kiri"
          className="p-1 rounded hover:bg-white/10 text-slate-400 shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {activeTab === 'assets' && (
          <>
            {/* External 3D Importer */}
            <div className="p-2.5 rounded-lg bg-[#171c28] border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">Import Aset Three.js</span>
                <span className="text-[10px] font-mono text-slate-400">GLB · OBJ · FBX · STL · SVG</span>
              </div>
              <label className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-medium cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                Pilih File 3D / 2D SVG
                <input
                  type="file"
                  multiple
                  accept=".glb,.gltf,.obj,.fbx,.stl,.ply,.svg"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      onImportFiles(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
              </label>

              <form onSubmit={handleImportUrlSubmit} className="flex gap-1.5">
                <div className="relative flex-1">
                  <Link2 className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="Import dari URL (.glb/.obj)..."
                    className="w-full pl-6 pr-2 py-1 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-200 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={importingUrl}
                  className="px-2 py-1 rounded bg-[#232a3b] hover:bg-[#2d364c] text-[11px] text-slate-200 border border-white/10"
                >
                  {importingUrl ? '...' : 'Muat'}
                </button>
              </form>
              {importError && <p className="text-[11px] text-red-400">{importError}</p>}
              {onOpenOnlineModelSearch && (
                <button
                  type="button"
                  onClick={onOpenOnlineModelSearch}
                  className="flex items-center justify-center gap-1.5 w-full py-1.5 px-2.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold transition-colors"
                >
                  <Globe className="w-3.5 h-3.5" />
                  Cari GLB Gratis Online (CC0)
                </button>
              )}
            </div>

            {/* Search & Filter */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari objek realistis atau primitif..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-[#0d1017] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['all', 'Semua'],
                    ['realistic', 'Realistis'],
                    ['primitive', 'Mesh 3D'],
                    ['shape2d', 'Bentuk 2D'],
                    ['plugin', 'Plugin'],
                    ['light', 'Lampu'],
                    ['camera', 'Kamera'],
                    ['library', `★ Pustaka (${personalAssets.length})`],
                  ] as const
                ).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCatFilter(cat)}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                      catFilter === cat
                        ? cat === 'library'
                          ? 'bg-emerald-500 text-slate-950 font-semibold'
                          : 'bg-amber-500 text-slate-950 font-semibold'
                        : cat === 'library'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                        : 'bg-[#1a202c] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {catFilter === 'library' ? (
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-lg bg-[#171c28] border border-emerald-500/30 space-y-2">
                  <div className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
                    <Bookmark className="w-3.5 h-3.5" />
                    Pustaka Aset Pribadi
                  </div>
                  <p className="text-[10px] text-slate-400 leading-relaxed">
                    Simpan objek 3D buatan AI, hasil sculpting, atau aset kustom agar bisa dipakai
                    ulang di proyek &amp; scene mana saja.
                  </p>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={!selectedId || !onSaveNodeToLibrary}
                      onClick={() => selectedId && onSaveNodeToLibrary?.(selectedId)}
                      className="flex-1 py-1.5 px-2 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-[11px] flex items-center justify-center gap-1 transition-colors"
                    >
                      <Bookmark className="w-3 h-3" />
                      Simpan Objek Terpilih
                    </button>
                    {onImportPersonalAssetFile && (
                      <label
                        title="Impor file .kinetix-asset.json"
                        className="py-1.5 px-2 rounded bg-[#0d1017] hover:bg-white/10 border border-white/15 text-slate-200 text-[11px] cursor-pointer flex items-center gap-1"
                      >
                        <Upload className="w-3 h-3" />
                        <input
                          type="file"
                          accept=".json,.kinetix-asset.json"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) onImportPersonalAssetFile(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>

                {personalAssets.filter((pa) =>
                  !search.trim() ? true : pa.name.toLowerCase().includes(search.trim().toLowerCase())
                ).length === 0 ? (
                  <div className="p-4 rounded-lg bg-[#151a25] border border-dashed border-white/10 text-center text-[11px] text-slate-400">
                    Belum ada aset tersimpan. Pilih objek di viewport lalu klik{' '}
                    <strong className="text-emerald-300">Simpan Objek Terpilih</strong>.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {personalAssets
                      .filter((pa) =>
                        !search.trim()
                          ? true
                          : pa.name.toLowerCase().includes(search.trim().toLowerCase())
                      )
                      .map((pa) => (
                        <div
                          key={pa.id}
                          onClick={() => onSpawnPersonalAsset?.(pa)}
                          className="group p-2.5 rounded-lg bg-[#171c28] hover:bg-[#1e2535] border border-emerald-500/20 hover:border-emerald-400/60 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold text-slate-100 group-hover:text-emerald-200 truncate">
                              {pa.name}
                            </span>
                            <div
                              className="flex items-center gap-0.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {onExportPersonalAsset && (
                                <button
                                  type="button"
                                  onClick={() => onExportPersonalAsset(pa)}
                                  title="Unduh .kinetix-asset.json"
                                  className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-sky-300"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                              )}
                              {onDeletePersonalAsset && (
                                <button
                                  type="button"
                                  onClick={() => onDeletePersonalAsset(pa.id)}
                                  title="Hapus dari Pustaka"
                                  className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center justify-between">
                            <span>
                              {pa.kindLabel} · {pa.partCount} mesh
                            </span>
                            <span className="text-emerald-400/90 group-hover:underline">
                              + Tambah
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="text-[11px] text-slate-400">
                  Seret kartu ke viewport atau klik untuk menambah ke scene.
                </div>

                {/* Draggable Asset Cards */}
                <div className="space-y-1.5">
                  {allItems.map((item) => (
                    <div
                      key={item.key}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-kinetix-asset', item.key);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => onAddAsset(item.key)}
                      className="group p-2.5 rounded-lg bg-[#171c28] hover:bg-[#1e2535] border border-white/5 hover:border-amber-500/40 cursor-grab active:cursor-grabbing transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-100 group-hover:text-amber-200 truncate">
                          {item.name}
                        </span>
                        <Plus className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-400 shrink-0" />
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                        {item.description}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {activeTab === 'outliner' && (() => {
          const activeSelIds = selectedIds ?? (selectedId ? [selectedId] : []);
          const selectedSet = new Set(activeSelIds);
          const multiCount = activeSelIds.length;
          const allSelected = nodes.length > 0 && multiCount === nodes.length;
          const anyVisible = nodes.some((n) => selectedSet.has(n.id) && n.visible);
          const anyLocked = nodes.some((n) => selectedSet.has(n.id) && n.locked);
          return (
          <div className="space-y-2">
            {nodes.length > 0 && (
              <div className="flex items-center justify-between gap-2 px-1 text-[10px] text-slate-400">
                <span>Shift/Ctrl+Klik pilih banyak</span>
                {onSelectAllNodes && (
                  <button
                    type="button"
                    onClick={() => (allSelected ? onClearSelection?.() : onSelectAllNodes())}
                    className="text-amber-300 hover:text-amber-200 font-medium"
                  >
                    {allSelected ? 'Batal Semua' : 'Pilih Semua'}
                  </button>
                )}
              </div>
            )}

            {multiCount >= 2 && (
              <div className="p-2 rounded-lg bg-[#172030] border border-cyan-400/35 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-cyan-200">
                    {multiCount} objek dipilih
                  </span>
                  {onClearSelection && (
                    <button
                      type="button"
                      onClick={onClearSelection}
                      title="Batal Pilih (Esc)"
                      className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1 flex-wrap">
                  {onBatchToggleVisibility && (
                    <button
                      type="button"
                      onClick={onBatchToggleVisibility}
                      title={anyVisible ? 'Sembunyikan Semua Terpilih' : 'Tampilkan Semua Terpilih'}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-200"
                    >
                      {anyVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      {anyVisible ? 'Sembunyi' : 'Tampil'}
                    </button>
                  )}
                  {onBatchToggleLock && (
                    <button
                      type="button"
                      onClick={onBatchToggleLock}
                      title={anyLocked ? 'Buka Kunci Semua' : 'Kunci Semua'}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-200"
                    >
                      {anyLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      {anyLocked ? 'Buka' : 'Kunci'}
                    </button>
                  )}
                  {onBatchDuplicate && (
                    <button
                      type="button"
                      onClick={onBatchDuplicate}
                      title="Duplikat Semua Terpilih (Ctrl+D)"
                      className="flex items-center gap-1 px-2 py-1 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-200"
                    >
                      <Copy className="w-3 h-3" />
                      Duplikat
                    </button>
                  )}
                  {onGroupSelected && (
                    <button
                      type="button"
                      onClick={onGroupSelected}
                      title="Kelompokkan jadi Grup tanpa gabung mesh (Ctrl+G)"
                      className="flex items-center gap-1 px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-[10px] text-sky-200"
                    >
                      <FolderPlus className="w-3 h-3" />
                      Grup
                    </button>
                  )}
                  {onBatchJoinMeshes && (
                    <button
                      type="button"
                      onClick={onBatchJoinMeshes}
                      title="Gabung semua mesh terpilih menjadi satu objek"
                      className="flex items-center gap-1 px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-[10px] text-amber-200"
                    >
                      <Combine className="w-3 h-3" />
                      Gabung
                    </button>
                  )}
                  {onBatchDelete && (
                    <button
                      type="button"
                      onClick={onBatchDelete}
                      title="Hapus Semua Terpilih (Del)"
                      className="flex items-center gap-1 px-2 py-1 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-[10px] text-red-200"
                    >
                      <Trash2 className="w-3 h-3" />
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            )}

            {nodes.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                Scene kosong. Seret objek dari tab Aset 3D ke viewport.
              </div>
            ) : (() => {
              const nodeIdSet = new Set(nodes.map((n) => n.id));
              const childrenByParent = new Map<string, SceneNodeMeta[]>();
              const rootNodes: SceneNodeMeta[] = [];
              for (const n of nodes) {
                if (n.parentId && nodeIdSet.has(n.parentId) && n.parentId !== n.id) {
                  const arr = childrenByParent.get(n.parentId) ?? [];
                  arr.push(n);
                  childrenByParent.set(n.parentId, arr);
                } else {
                  rootNodes.push(n);
                }
              }

              const renderNodeRow = (
                node: SceneNodeMeta,
                depth = 0,
                visited: Set<string> = new Set()
              ): React.ReactNode => {
                if (visited.has(node.id)) return null;
                const nextVisited = new Set(visited);
                nextVisited.add(node.id);
                const isPrimary = node.id === selectedId;
                const isMultiSel = selectedSet.has(node.id);
                const kids = childrenByParent.get(node.id) ?? [];
                const isGroup = node.kind === 'group' || kids.length > 0;
                const isExpanded = !collapsedGroups[node.id];

                return (
                  <div key={node.id} className="space-y-1">
                    <div
                      onClick={(e) =>
                        onSelectNode(node.id, {
                          toggle: e.ctrlKey || e.metaKey,
                          range: e.shiftKey,
                        })
                      }
                      className={`flex items-center justify-between gap-1 px-2 py-2 rounded-lg border cursor-pointer transition-colors ${
                        isPrimary
                          ? 'bg-amber-500/15 border-amber-500/50 text-amber-100'
                          : isMultiSel
                          ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100'
                          : isGroup
                          ? 'bg-[#182030] border-sky-500/25 text-slate-200 hover:bg-[#1e283b]'
                          : 'bg-[#171c28] border-white/5 text-slate-300 hover:bg-[#1d2433]'
                      }`}
                    >
                      <div className="flex items-center gap-1 min-w-0 flex-1">
                        {isGroup && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCollapsedGroups((prev) => ({
                                ...prev,
                                [node.id]: !prev[node.id],
                              }));
                            }}
                            title={isExpanded ? 'Lipat Grup' : 'Buka Grup'}
                            className="p-0.5 rounded hover:bg-white/10 text-sky-300 shrink-0"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3 h-3" />
                            ) : (
                              <ChevronRight className="w-3 h-3" />
                            )}
                          </button>
                        )}
                        <input
                          type="checkbox"
                          checked={isMultiSel}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => onSelectNode(node.id, { toggle: true })}
                          title="Tambah/kurangi dari pilihan"
                          className="w-3.5 h-3.5 rounded border-white/25 accent-amber-500 shrink-0 cursor-pointer"
                        />
                        {isGroup &&
                          (isExpanded ? (
                            <FolderOpen className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                          ) : (
                            <Folder className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                          ))}
                        <div className="min-w-0 flex-1 ml-0.5">
                          <div className="text-xs font-medium truncate">{node.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {isGroup ? `grup · ${kids.length} item` : node.kind} · {node.keyframes.length} kf
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {node.kind === 'group' && onUngroupNode && (
                          <button
                            type="button"
                            onClick={() => onUngroupNode(node.id)}
                            title="Pisahkan Grup (Ctrl+Shift+G)"
                            className="p-1 rounded hover:bg-sky-500/20 text-sky-300 hover:text-sky-200"
                          >
                            <Ungroup className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onFocusNode(node.id)}
                          title="Fokus Kamera"
                          className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
                        >
                          <Crosshair className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleVisibility(node.id)}
                          title={node.visible ? 'Sembunyikan' : 'Tampilkan'}
                          className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
                        >
                          {node.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-600" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleLock(node.id)}
                          title={node.locked ? 'Buka Kunci' : 'Kunci Transform'}
                          className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
                        >
                          {node.locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>
                        {onSaveNodeToLibrary && node.kind !== 'group' && (
                          <button
                            type="button"
                            onClick={() => onSaveNodeToLibrary(node.id)}
                            title="Simpan ke Pustaka Aset Pribadi"
                            className="p-1 rounded hover:bg-emerald-500/20 text-slate-400 hover:text-emerald-300"
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDuplicateNode(node.id)}
                          title={node.kind === 'group' ? 'Duplikat Grup & Isinya' : 'Duplikat'}
                          className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteNode(node.id)}
                          title={node.kind === 'group' ? 'Hapus Grup & Isinya' : 'Hapus'}
                          className="p-1 rounded hover:bg-red-500/20 text-slate-400 hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isGroup && isExpanded && kids.length > 0 && (
                      <div
                        className={
                          depth < 4
                            ? 'ml-3 pl-2 border-l border-sky-400/30 space-y-1'
                            : 'pl-1.5 border-l border-sky-400/20 space-y-1'
                        }
                      >
                        {kids.map((child) => renderNodeRow(child, depth + 1, nextVisited))}
                      </div>
                    )}
                  </div>
                );
              };

              return <div className="space-y-1.5">{rootNodes.map((n) => renderNodeRow(n, 0))}</div>;
            })()}
          </div>
          );
        })()}

        {activeTab === 'plugins' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={onOpenPluginModal}
              className="w-full py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Pasang Plugin Eksternal (.JSON / .JS / URL)
            </button>

            <div className="space-y-2">
              {plugins.map((pl) => (
                <div
                  key={pl.id}
                  className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100 truncate">{pl.name}</div>
                      <div className="text-[11px] text-slate-400">
                        v{pl.version} · {pl.author} · {pl.assets.length} aset
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={pl.enabled}
                      onChange={() => onTogglePlugin(pl.id)}
                      title="Aktifkan/Nonaktifkan Plugin"
                      className="mt-0.5 rounded border-white/20"
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">{pl.description}</p>
                  {!pl.builtIn && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onDeletePlugin(pl.id)}
                        className="text-[11px] text-red-400 hover:text-red-300"
                      >
                        Copot Plugin
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
