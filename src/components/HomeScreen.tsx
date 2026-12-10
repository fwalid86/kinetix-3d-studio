import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brush,
  Clock,
  Film,
  FolderOpen,
  Keyboard,
  Layers,
  LayoutGrid,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { KinetixProjectData } from '../engine/projectStorage';
import { SAMPLE_PROJECTS, SampleProjectId } from '../engine/sampleProjects';
import { SHORTCUT_GROUPS } from './ShortcutsModal';
import heroDioramaImg from '../assets/images/kinetix_hero_diorama_1796532665915.jpg';
import templateWellImg from '../assets/images/template_well_explainer_1796532667268.jpg';
import templateParallaxImg from '../assets/images/template_parallax_sunset_1796532666919.jpg';

type LauncherSection = 'home' | 'templates' | 'shortcuts';
type TemplateCategory = 'all' | 'explainer' | 'reels' | 'cinematic' | 'character_2d';

interface HomeScreenProps {
  hasActiveScene: boolean;
  activeProjectTitle: string;
  activeNodeCount: number;
  savedProjects: KinetixProjectData[];
  autosaveDraft: KinetixProjectData | null;
  onStartEmptyProject: () => void;
  onResumeActiveEditor: () => void;
  onOpenSavedProject: (project: KinetixProjectData) => void;
  onDeleteSavedProject: (id: string) => void;
  onOpenSampleProject: (id: SampleProjectId) => void;
  onRestoreAutosaveDraft: (draft: KinetixProjectData) => void;
  onDiscardAutosaveDraft: () => void;
  onImportProjectJsonFile: (file: File) => void;
  onOpenShortcutsModal: () => void;
  onOpenFarmerTutorial: () => void;
}

const TEMPLATE_IMAGES: Partial<Record<SampleProjectId, string>> = {
  explainer_sumur_air_tanah: templateWellImg,
  parallax_layers_showcase: templateParallaxImg,
};

function classifyTemplate(id: SampleProjectId): Exclude<TemplateCategory, 'all'> {
  if (id.startsWith('reels_')) return 'reels';
  if (id.includes('explainer') || id === 'demo_pergantian_scene') return 'explainer';
  if (
    id.includes('human') ||
    id.includes('2d') ||
    id.includes('parallax') ||
    id.includes('rig') ||
    id.includes('cartoon')
  ) {
    return 'character_2d';
  }
  return 'cinematic';
}

function categoryLabel(cat: Exclude<TemplateCategory, 'all'>): string {
  switch (cat) {
    case 'explainer':
      return 'Explainer 3D';
    case 'reels':
      return 'Reels 9:16';
    case 'character_2d':
      return 'Karakter & 2.5D';
    default:
      return 'Sinematik 3D';
  }
}

function formatSavedDate(iso?: string): string {
  if (!iso) return 'Baru saja';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'Tersimpan';
  }
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  hasActiveScene,
  activeProjectTitle,
  activeNodeCount,
  savedProjects,
  autosaveDraft,
  onStartEmptyProject,
  onResumeActiveEditor,
  onOpenSavedProject,
  onDeleteSavedProject,
  onOpenSampleProject,
  onRestoreAutosaveDraft,
  onDiscardAutosaveDraft,
  onImportProjectJsonFile,
  onOpenShortcutsModal,
  onOpenFarmerTutorial,
}) => {
  const [section, setSection] = useState<LauncherSection>('home');
  const [filter, setFilter] = useState<TemplateCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSavedProjects = useMemo(() => {
    if (!normalizedQuery) return savedProjects;
    return savedProjects.filter((p) => p.title.toLowerCase().includes(normalizedQuery));
  }, [savedProjects, normalizedQuery]);

  const filteredTemplates = useMemo(() => {
    return SAMPLE_PROJECTS.filter((sp) => {
      const matchCat = filter === 'all' || classifyTemplate(sp.id) === filter;
      const matchQuery =
        !normalizedQuery ||
        sp.title.toLowerCase().includes(normalizedQuery) ||
        sp.subtitle.toLowerCase().includes(normalizedQuery);
      return matchCat && matchQuery;
    });
  }, [filter, normalizedQuery]);

  const markImgFailed = (key: string) =>
    setFailedImages((prev) => ({ ...prev, [key]: true }));

  const quickReelsTemplate = SAMPLE_PROJECTS.find((sp) => sp.id.startsWith('reels_'));
  const quickExplainerTemplate = SAMPLE_PROJECTS.find((sp) => sp.id === 'explainer_sumur_air_tanah');
  const quickSculptDemoTemplate = SAMPLE_PROJECTS.find((sp) => sp.id === 'sculpting_process_demo');
  const quickCartoonDemoTemplate = SAMPLE_PROJECTS.find((sp) => sp.id === 'cartoon_2d_in_3d_world');

  return (
    <div className="fixed inset-0 z-50 bg-[#0d1016] text-slate-100 flex flex-col overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.kinetix.json,.kinetix3d.json,.zip,application/json,application/zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportProjectJsonFile(f);
          e.target.value = '';
        }}
      />

      {/* Desktop Application Title Bar */}
      <header className="h-12 shrink-0 bg-[#12161f] border-b border-white/10 px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-6 h-6 rounded-md bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
            <Layers className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <span className="font-display text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            Kinetix 3D Studio
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Buka file .kinetix3d.json atau bundel .zip (JSON + aset 3D/audio)"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#181d29] hover:bg-[#202738] border border-white/10 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
            Buka JSON / ZIP
          </button>
          <button
            type="button"
            onClick={onOpenShortcutsModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#181d29] hover:bg-[#202738] border border-white/10 text-xs font-medium text-slate-300 hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Keyboard className="w-3.5 h-3.5" />
            Shortcut
          </button>
          {hasActiveScene && (
            <button
              type="button"
              onClick={onResumeActiveEditor}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Lanjutkan Editor
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Main Desktop Launcher Body: Left Sidebar + Right Workspace */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Left Application Sidebar */}
        <aside className="w-full md:w-64 shrink-0 bg-[#10141c] border-b md:border-b-0 md:border-r border-white/10 p-4 flex flex-col justify-between gap-4 overflow-y-auto">
          <div className="space-y-5">
            {/* Primary File Actions */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={onStartEmptyProject}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Proyek Baru (Kosong)
              </button>

              {hasActiveScene && (
                <button
                  type="button"
                  onClick={onResumeActiveEditor}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#171c27] hover:bg-[#1e2534] border border-white/10 text-left transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-100 truncate">
                      {activeProjectTitle}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      Scene aktif · {activeNodeCount} objek
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/5 text-xs font-medium text-slate-300 hover:text-slate-100 transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 text-slate-400" />
                Impor Proyek (.json)
              </button>
            </div>

            {/* Sidebar Views */}
            <div className="pt-3 border-t border-white/10 space-y-1">
              <p className="px-2.5 pb-1 text-[11px] font-medium text-slate-500">
                Ruang Kerja
              </p>
              <button
                type="button"
                onClick={() => setSection('home')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  section === 'home'
                    ? 'bg-[#1a202d] text-amber-300'
                    : 'text-slate-300 hover:bg-white/5 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Clock className="w-3.5 h-3.5" />
                  Terbaru & Mulai Cepat
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {savedProjects.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSection('templates')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  section === 'templates'
                    ? 'bg-[#1a202d] text-amber-300'
                    : 'text-slate-300 hover:bg-white/5 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Galeri Template
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {SAMPLE_PROJECTS.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSection('shortcuts')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  section === 'shortcuts'
                    ? 'bg-[#1a202d] text-amber-300'
                    : 'text-slate-300 hover:bg-white/5 hover:text-slate-100'
                }`}
              >
                <Keyboard className="w-3.5 h-3.5" />
                Daftar Shortcut
              </button>

              <button
                type="button"
                onClick={onOpenFarmerTutorial}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-amber-300 hover:bg-amber-500/10 transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                Tutorial Petani Sawah
              </button>
            </div>
          </div>

          {/* Autosave Draft Recovery Box */}
          {autosaveDraft && (
            <div className="p-3 rounded-lg bg-[#151a24] border border-amber-500/25 space-y-2.5">
              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold text-amber-300">
                  Draft Otomatis Tersedia
                </p>
                <p className="text-xs text-slate-200 truncate">{autosaveDraft.title}</p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {autosaveDraft.nodes.length} objek · {autosaveDraft.duration}s
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onRestoreAutosaveDraft(autosaveDraft)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[11px] font-semibold transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  Pulihkan
                </button>
                <button
                  type="button"
                  onClick={onDiscardAutosaveDraft}
                  className="px-2.5 py-1.5 rounded hover:bg-white/5 text-[11px] text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap"
                >
                  Abaikan
                </button>
              </div>
            </div>
          )}
        </aside>

        {/* Right Main Desktop Content Area */}
        <main className="flex-1 min-w-0 min-h-0 overflow-y-auto p-5 lg:p-7 space-y-6">
          {/* Top Search & Context Toolbar */}
          {section !== 'shortcuts' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-lg font-semibold tracking-tight text-slate-100">
                  {section === 'home' ? 'Proyek & Mulai Cepat' : 'Galeri Template Studio'}
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  {section === 'home'
                    ? 'Pilih proyek tersimpan, template awal, atau buka kanvas kosong.'
                    : 'Buka contoh scene untuk mempelajari animasi keyframe, kamera, dan pencahayaan.'}
                </p>
              </div>

              <div className="relative w-full sm:w-64 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari proyek atau template..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#12161f] border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          )}

          {section === 'home' && (
            <>
              {/* Compact Desktop Splash Card (Replaces Landing Hero) */}
              <section className="rounded-lg border border-white/10 bg-[#12161f] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-4 relative min-h-[140px] bg-[#0e121a]">
                  {!failedImages.hero ? (
                    <img
                      src={heroDioramaImg}
                      alt="Pratinjau Kinetix 3D Studio"
                      referrerPolicy="no-referrer"
                      onError={() => markImgFailed('hero')}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Layers className="w-8 h-8 text-amber-400/60" />
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#12161f]/80 hidden lg:block" />
                </div>

                <div className="lg:col-span-8 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-base font-semibold text-slate-100">
                      Mulai File Baru
                    </h2>
                    <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
                      Bangun animasi 3D keyframe, model mesh 2D/3D, narasi TTS dengan subtitle, dan render langsung ke MP4 atau WebM.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onStartEmptyProject}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Scene 3D Kosong
                    </button>

                    {quickReelsTemplate && (
                      <button
                        type="button"
                        onClick={() => onOpenSampleProject(quickReelsTemplate.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#181e2b] hover:bg-[#21293a] border border-white/10 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        <Film className="w-3.5 h-3.5 text-amber-400" />
                        Template Reels 9:16
                      </button>
                    )}

                    {quickExplainerTemplate && (
                      <button
                        type="button"
                        onClick={() => onOpenSampleProject(quickExplainerTemplate.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#181e2b] hover:bg-[#21293a] border border-white/10 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        <Layers className="w-3.5 h-3.5 text-sky-400" />
                        Template Explainer 3D
                      </button>
                    )}

                    {quickSculptDemoTemplate && (
                      <button
                        type="button"
                        onClick={() => onOpenSampleProject(quickSculptDemoTemplate.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#181e2b] hover:bg-[#21293a] border border-rose-500/35 text-rose-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        <Brush className="w-3.5 h-3.5 text-rose-400" />
                        Demo Animasi Sculpting
                      </button>
                    )}

                    {quickCartoonDemoTemplate && (
                      <button
                        type="button"
                        onClick={() => onOpenSampleProject(quickCartoonDemoTemplate.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#181e2b] hover:bg-[#21293a] border border-cyan-500/35 text-cyan-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        <Layers className="w-3.5 h-3.5 text-cyan-400" />
                        Contoh Kartun 2D→3D
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onOpenFarmerTutorial}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#181e2b] hover:bg-[#21293a] border border-amber-500/35 text-amber-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                      Tutorial Petani Sawah
                    </button>
                  </div>
                </div>
              </section>

              {/* Recent Saved Projects Table / List */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-slate-300">
                    Proyek Tersimpan ({filteredSavedProjects.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs text-amber-400 hover:text-amber-300 font-medium transition-colors whitespace-nowrap"
                  >
                    + Buka dari file .json
                  </button>
                </div>

                {filteredSavedProjects.length === 0 ? (
                  <div className="px-4 py-6 rounded-lg border border-white/10 bg-[#12161f] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-medium text-slate-200">
                        {normalizedQuery
                          ? 'Tidak ada proyek yang cocok dengan pencarian'
                          : 'Belum ada proyek tersimpan di browser'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Buat proyek baru atau buka template di bawah, lalu simpan untuk menampilkannya di sini.
                      </p>
                    </div>
                    {!normalizedQuery && (
                      <button
                        type="button"
                        onClick={onStartEmptyProject}
                        className="px-3.5 py-1.5 rounded-md bg-[#1b2130] hover:bg-[#242c3f] border border-white/10 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                      >
                        Buat Proyek Baru
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-white/10 bg-[#12161f] divide-y divide-white/8 overflow-hidden">
                    {filteredSavedProjects.map((proj) => (
                      <div
                        key={proj.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenSavedProject(proj)}
                          className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4 text-left"
                        >
                          <span className="text-xs font-medium text-slate-100 hover:text-amber-300 truncate">
                            {proj.title}
                          </span>
                          <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                            {proj.nodes.length} objek · {proj.duration}s · {formatSavedDate(proj.updatedAt)}
                          </span>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenSavedProject(proj)}
                            className="px-2.5 py-1 rounded bg-[#1a202d] hover:bg-amber-500 hover:text-slate-950 text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap"
                          >
                            Buka
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSavedProject(proj.id)}
                            aria-label={`Hapus proyek ${proj.title}`}
                            className="p-1.5 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Quick Preview Templates Grid */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-slate-300">
                    Template Siap Pakai
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSection('templates')}
                    className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 font-medium transition-colors whitespace-nowrap"
                  >
                    Lihat semua ({SAMPLE_PROJECTS.length})
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredTemplates.slice(0, 6).map((sp) => {
                    const cat = classifyTemplate(sp.id);
                    const imgSrc = TEMPLATE_IMAGES[sp.id];
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => onOpenSampleProject(sp.id)}
                        className="group text-left rounded-lg overflow-hidden border border-white/10 bg-[#12161f] hover:border-amber-400/45 transition-colors flex flex-col justify-between"
                      >
                        {imgSrc && !failedImages[sp.id] && (
                          <div className="aspect-[16/9] w-full overflow-hidden bg-[#0e121a] border-b border-white/8">
                            <img
                              src={imgSrc}
                              alt={sp.title}
                              referrerPolicy="no-referrer"
                              onError={() => markImgFailed(sp.id)}
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                            />
                          </div>
                        )}
                        <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                          <div className="space-y-1">
                            <p className="text-[11px] text-slate-400 tabular-nums">
                              {categoryLabel(cat)} · {sp.duration}s · {sp.items.length} objek
                            </p>
                            <h3 className="text-xs font-semibold text-slate-100 group-hover:text-amber-300 transition-colors leading-snug">
                              {sp.title}
                            </h3>
                            <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2">
                              {sp.subtitle}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400">
                            Buka template
                            <ArrowRight className="w-3 h-3" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {section === 'templates' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#12161f] border border-white/10 w-fit">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'explainer', label: 'Explainer' },
                    { id: 'reels', label: 'Reels 9:16' },
                    { id: 'cinematic', label: 'Sinematik' },
                    { id: 'character_2d', label: 'Karakter & 2.5D' },
                  ] as Array<{ id: TemplateCategory; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      filter === tab.id
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {filteredTemplates.length === 0 ? (
                <div className="p-6 rounded-lg border border-white/10 bg-[#12161f] text-xs text-slate-400">
                  Tidak ada template yang cocok dengan pencarian Anda.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredTemplates.map((sp) => {
                    const cat = classifyTemplate(sp.id);
                    const imgSrc = TEMPLATE_IMAGES[sp.id];
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => onOpenSampleProject(sp.id)}
                        className="group text-left rounded-lg overflow-hidden border border-white/10 bg-[#12161f] hover:border-amber-400/45 transition-colors flex flex-col justify-between"
                      >
                        {imgSrc && !failedImages[sp.id] && (
                          <div className="aspect-[16/9] w-full overflow-hidden bg-[#0e121a] border-b border-white/8">
                            <img
                              src={imgSrc}
                              alt={sp.title}
                              referrerPolicy="no-referrer"
                              onError={() => markImgFailed(sp.id)}
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                            />
                          </div>
                        )}
                        <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                          <div className="space-y-1">
                            <p className="text-[11px] text-slate-400 tabular-nums">
                              {categoryLabel(cat)} · {sp.duration}s · {sp.items.length} objek
                            </p>
                            <h3 className="text-xs font-semibold text-slate-100 group-hover:text-amber-300 transition-colors leading-snug">
                              {sp.title}
                            </h3>
                            <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2">
                              {sp.subtitle}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400">
                            Gunakan template
                            <ArrowRight className="w-3 h-3" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {section === 'shortcuts' && (
            <section className="space-y-5">
              <div>
                <h1 className="font-display text-lg font-semibold tracking-tight text-slate-100">
                  Shortcut Keyboard Studio
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Tekan <kbd className="px-1.5 py-0.5 rounded bg-[#141923] border border-white/15 font-mono text-[11px] text-slate-200">?</kbd> kapan saja di editor untuk membuka daftar ini.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {SHORTCUT_GROUPS.map((group) => (
                  <div
                    key={group.title}
                    className="rounded-lg border border-white/10 bg-[#12161f] p-4 space-y-3"
                  >
                    <h2 className="text-xs font-semibold text-amber-300 pb-2 border-b border-white/10">
                      {group.title}
                    </h2>
                    <ul className="space-y-2">
                      {group.items.map((item) => (
                        <li
                          key={`${group.title}-${item.label}`}
                          className="flex items-center justify-between gap-3 text-xs"
                        >
                          <span className="text-slate-300 leading-snug">{item.label}</span>
                          <span className="flex items-center gap-1 shrink-0 font-mono tabular-nums text-[11px]">
                            {item.keys.map((k, idx) => (
                              <React.Fragment key={k}>
                                {idx > 0 && <span className="text-slate-600">+</span>}
                                <kbd className="px-1.5 py-0.5 rounded bg-[#0d1016] border border-white/12 text-slate-200 whitespace-nowrap">
                                  {k}
                                </kbd>
                              </React.Fragment>
                            ))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
};
