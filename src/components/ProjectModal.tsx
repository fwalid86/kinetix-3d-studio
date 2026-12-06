import React, { useEffect, useState } from 'react';
import {
  FilePlus2,
  FolderOpen,
  Save,
  Trash2,
  Upload,
  Download,
  X,
  Sparkles,
} from 'lucide-react';
import { KinetixProjectData, parseProjectJsonText } from '../engine/projectStorage';
import { SAMPLE_PROJECTS, SampleProjectId } from '../engine/sampleProjects';

export type ProjectModalTab = 'new' | 'save' | 'load';

interface ProjectModalProps {
  isOpen: boolean;
  initialTab: ProjectModalTab;
  currentProjectTitle: string;
  currentNodeCount: number;
  savedProjects: KinetixProjectData[];
  onClose: () => void;
  onCreateNewProject: (title: string, withStudioRig: boolean) => void;
  onSaveToBrowser: (title: string) => void;
  onDownloadProjectFile: (title: string) => void;
  onLoadProjectData: (data: KinetixProjectData) => void;
  onDeleteSavedProject: (id: string) => void;
  onLoadSampleProject: (id: SampleProjectId) => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  isOpen,
  initialTab,
  currentProjectTitle,
  currentNodeCount,
  savedProjects,
  onClose,
  onCreateNewProject,
  onSaveToBrowser,
  onDownloadProjectFile,
  onLoadProjectData,
  onDeleteSavedProject,
  onLoadSampleProject,
}) => {
  const [tab, setTab] = useState<ProjectModalTab>(initialTab);
  const [newTitle, setNewTitle] = useState('Project 3D Baru');
  const [withStudioRig, setWithStudioRig] = useState(false);
  const [saveTitle, setSaveTitle] = useState(currentProjectTitle);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setSaveTitle(currentProjectTitle || 'Project Kinetix 3D');
      setLoadError('');
    }
  }, [isOpen, initialTab, currentProjectTitle]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-xl bg-[#131720] border border-white/15 shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-bold">Manajemen Project 3D</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 border-b border-white/10 bg-[#0f1219]">
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
              tab === 'new'
                ? 'bg-[#171c28] text-amber-300 border-b-2 border-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            Project Baru
          </button>
          <button
            type="button"
            onClick={() => setTab('save')}
            className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
              tab === 'save'
                ? 'bg-[#171c28] text-amber-300 border-b-2 border-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            Simpan Project
          </button>
          <button
            type="button"
            onClick={() => setTab('load')}
            className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
              tab === 'load'
                ? 'bg-[#171c28] text-amber-300 border-b-2 border-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Muat Project ({savedProjects.length})
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
          {tab === 'new' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-slate-300 font-medium">Nama Project Baru</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Contoh: Karakter Hero 3D..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-white/10 text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setWithStudioRig(false)}
                  className={`p-3 rounded-lg border text-left space-y-1 transition-colors ${
                    !withStudioRig
                      ? 'bg-amber-500/15 border-amber-500 text-amber-100'
                      : 'bg-[#181d29] border-white/10 text-slate-300 hover:bg-[#1e2534]'
                  }`}
                >
                  <div className="font-semibold">Kanvas Kosong (Modeling)</div>
                  <div className="text-[11px] text-slate-400">
                    Stage bersih tanpa objek untuk mulai memodelkan 3D manual dari nol.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setWithStudioRig(true)}
                  className={`p-3 rounded-lg border text-left space-y-1 transition-colors ${
                    withStudioRig
                      ? 'bg-amber-500/15 border-amber-500 text-amber-100'
                      : 'bg-[#181d29] border-white/10 text-slate-300 hover:bg-[#1e2534]'
                  }`}
                >
                  <div className="font-semibold">Panggung + Kamera Rig</div>
                  <div className="text-[11px] text-slate-400">
                    Siap dengan alas panggung studio & kamera animasi dinamis.
                  </div>
                </button>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-[#1d2330] hover:bg-[#272f40] text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCreateNewProject(newTitle.trim() || 'Project 3D Baru', withStudioRig);
                    onClose();
                  }}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                >
                  Buat Project Sekarang
                </button>
              </div>
            </div>
          )}

          {tab === 'save' && (
            <div className="space-y-4">
              <div className="p-3 rounded-lg bg-[#181d29] border border-white/10 flex items-center justify-between">
                <span className="text-slate-300">Objek dalam scene saat ini:</span>
                <span className="font-mono font-semibold text-amber-300">{currentNodeCount} objek</span>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-300 font-medium">Judul Penyimpanan</label>
                <input
                  type="text"
                  value={saveTitle}
                  onChange={(e) => setSaveTitle(e.target.value)}
                  placeholder="Nama project..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-white/10 text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                Menyimpan seluruh objek, posisi, material PBR, keyframe animasi, kamera dinamis, serta geometri 3D hasil editing/sculpting manual Anda.
              </p>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onSaveToBrowser(saveTitle.trim() || 'Project Tanpa Judul');
                    onClose();
                  }}
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                >
                  <Save className="w-4 h-4" />
                  Simpan di Studio
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDownloadProjectFile(saveTitle.trim() || 'Project Tanpa Judul');
                  }}
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#1f2636] hover:bg-[#293246] border border-white/10 text-slate-200 font-semibold"
                >
                  <Download className="w-4 h-4 text-sky-400" />
                  Unduh File (.json)
                </button>
              </div>
            </div>
          )}

          {tab === 'load' && (
            <div className="space-y-4">
              {/* Load from Disk */}
              <div className="p-3 rounded-lg bg-[#181d29] border border-white/10 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-200">Muat dari File Project</div>
                  <div className="text-[11px] text-slate-400">Pilih file .kinetix3d.json dari komputer Anda</div>
                </div>
                <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold cursor-pointer whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  Buka File
                  <input
                    type="file"
                    accept=".json,.kinetix3d.json"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const text = await f.text();
                        const data = parseProjectJsonText(text);
                        onLoadProjectData(data);
                        onClose();
                      } catch (err) {
                        setLoadError(err instanceof Error ? err.message : 'Gagal membaca file project.');
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              {loadError && <p className="text-rose-400 text-[11px]">{loadError}</p>}

              {/* Saved Browser Projects */}
              <div className="space-y-2">
                <div className="font-semibold text-slate-300">Project Tersimpan di Browser</div>
                {savedProjects.length === 0 ? (
                  <div className="p-4 rounded-lg bg-[#10141c] border border-white/5 text-center text-slate-400">
                    Belum ada project tersimpan. Gunakan tab Simpan Project untuk menyimpan karya Anda.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {savedProjects.map((p) => (
                      <div
                        key={p.id}
                        className="p-2.5 rounded-lg bg-[#181d29] border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-100 truncate">{p.title}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {p.nodes.length} objek · {p.duration}s ·{' '}
                            {new Date(p.updatedAt).toLocaleString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onLoadProjectData(p);
                              onClose();
                            }}
                            className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold"
                          >
                            Muat
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSavedProject(p.id)}
                            title="Hapus Project"
                            className="p-1.5 rounded bg-[#0f131b] hover:bg-rose-500/20 text-slate-400 hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Built-in Showcase Projects */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  Contoh Project Studio Bawaan
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {SAMPLE_PROJECTS.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        onLoadSampleProject(sp.id);
                        onClose();
                      }}
                      className="p-2.5 rounded-lg bg-[#151a24] hover:bg-[#1e2534] border border-white/10 text-left flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-sky-200 truncate">{sp.title}</div>
                        <div className="text-[11px] text-slate-400 truncate">{sp.subtitle}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-[#0f1219] text-[10px] font-mono text-slate-300 shrink-0">
                        {sp.duration}s
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
