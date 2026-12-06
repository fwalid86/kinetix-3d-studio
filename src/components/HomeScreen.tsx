import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  FolderOpen,
  Keyboard,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { KinetixProjectData } from '../engine/projectStorage';
import { SAMPLE_PROJECTS, SampleProjectId } from '../engine/sampleProjects';
import { SHORTCUT_GROUPS } from './ShortcutsModal';
import heroDioramaImg from '../assets/images/kinetix_hero_diorama_1796532665915.jpg';
import templateWellImg from '../assets/images/template_well_explainer_1796532667268.jpg';
import templateParallaxImg from '../assets/images/template_parallax_sunset_1796532666919.jpg';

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
}

const TEMPLATE_IMAGES: Partial<Record<SampleProjectId, string>> = {
  explainer_sumur_air_tanah: templateWellImg,
  parallax_layers_showcase: templateParallaxImg,
};

function classifyTemplate(id: SampleProjectId): Exclude<TemplateCategory, 'all'> {
  if (id.startsWith('reels_')) return 'reels';
  if (id.includes('explainer')) return 'explainer';
  if (id.includes('human') || id.includes('2d') || id.includes('parallax')) return 'character_2d';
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
}) => {
  const [filter, setFilter] = useState<TemplateCategory>('all');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredTemplates = useMemo(() => {
    if (filter === 'all') return SAMPLE_PROJECTS;
    return SAMPLE_PROJECTS.filter((sp) => classifyTemplate(sp.id) === filter);
  }, [filter]);

  const featuredWell = SAMPLE_PROJECTS.find((sp) => sp.id === 'explainer_sumur_air_tanah');
  const featuredParallax = SAMPLE_PROJECTS.find((sp) => sp.id === 'parallax_layers_showcase');

  const markImgFailed = (key: string) =>
    setFailedImages((prev) => ({ ...prev, [key]: true }));

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0b0d12] text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.kinetix.json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportProjectJsonFile(f);
          e.target.value = '';
        }}
      />

      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0b0d12]/95 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#beranda"
            className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            Kinetix 3D Studio
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400"
          >
            <a
              href="#beranda"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Mulai
            </a>
            <a
              href="#proyek"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Proyek
            </a>
            <a
              href="#template"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Template
            </a>
            <a
              href="#shortcut"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Shortcut
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={hasActiveScene ? onResumeActiveEditor : onStartEmptyProject}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {hasActiveScene ? 'Lanjutkan Editor' : 'Buka Editor'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-6">
        {/* Hero Split Section */}
        <section
          id="beranda"
          className="py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch"
        >
          <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium text-amber-400/90 tracking-wide">
              Studio animasi 3D, pemodelan mesh & explainer Reels/Shorts
            </p>

            <h1
              className="font-display font-bold tracking-tight text-slate-50 leading-[1.1]"
              style={{
                fontSize: 'clamp(2.2rem, 3.8vw, 3.35rem)',
                textWrap: 'balance',
              }}
            >
              Rancang scene 3D dan video explainer langsung di browser.
            </h1>

            <p className="text-[15px] leading-relaxed text-slate-400 max-w-md">
              Susun objek realistis, atur kurva keyframe Cubic-Bezier, tambahkan narasi voiceover serta subtitle otomatis, lalu render ke MP4 atau WebM.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStartEmptyProject}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Buat Proyek Kosong
              </button>

              {hasActiveScene && (
                <button
                  type="button"
                  onClick={onResumeActiveEditor}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#161b26] hover:bg-[#1e2534] border border-white/12 text-slate-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  Kembali ke Scene
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-400">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 hover:text-slate-100 transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Impor file .json
              </button>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <button
                type="button"
                onClick={onOpenShortcutsModal}
                className="inline-flex items-center gap-1.5 hover:text-slate-100 transition-colors whitespace-nowrap"
              >
                <Keyboard className="w-3.5 h-3.5" />
                Panduan shortcut (?)
              </button>
              {hasActiveScene && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-slate-500 tabular-nums truncate max-w-[220px]">
                    Aktif: {activeProjectTitle} ({activeNodeCount} objek)
                  </span>
                </>
              )}
            </div>

            {autosaveDraft && (
              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="text-slate-300 min-w-0">
                  <span className="text-amber-300 font-medium">Draft otomatis:</span>{' '}
                  <span className="truncate">{autosaveDraft.title}</span>{' '}
                  <span className="text-slate-500 tabular-nums">
                    ({autosaveDraft.nodes.length} objek)
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRestoreAutosaveDraft(autosaveDraft)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#1a202e] hover:bg-[#242c3f] border border-white/12 text-amber-300 font-medium transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Pulihkan
                  </button>
                  <button
                    type="button"
                    onClick={onDiscardAutosaveDraft}
                    className="px-2 py-1 text-slate-400 hover:text-slate-200 transition-colors"
                  >
                    Abaikan
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 flex">
            <div className="relative w-full min-h-[280px] lg:h-full rounded-xl overflow-hidden border border-white/10 bg-[#12161f]">
              {!failedImages.hero ? (
                <img
                  src={heroDioramaImg}
                  alt="Diorama 3D pohon ek realistis dan mercusuar pesisir di Kinetix 3D Studio"
                  referrerPolicy="no-referrer"
                  onError={() => markImgFailed('hero')}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#161c28] to-[#0d1017] p-8 text-center">
                  <Layers className="w-10 h-10 text-amber-400/70 mb-3" />
                  <p className="font-display text-lg font-semibold text-slate-200">
                    Kinetix 3D Studio
                  </p>
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0b0d12]/85 via-[#0b0d12]/35 to-transparent" />
              <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between gap-4 text-xs text-slate-300">
                <span>Pohon Ek HD · Diorama Explainer · Kamera Dinamis</span>
                <span className="font-mono tabular-nums text-slate-400 shrink-0">
                  WebM / MP4 · GLB
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Quiet Capability Strip */}
        <section className="py-6 border-y border-white/10 grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <p className="font-display text-xl font-semibold text-slate-100 tabular-nums">
              {SAMPLE_PROJECTS.length}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">Template proyek siap pakai</p>
          </div>
          <div>
            <p className="font-display text-xl font-semibold text-slate-100 tabular-nums">
              9:16 & 16:9
            </p>
            <p className="text-xs text-slate-400 mt-0.5">Preview Reels, Shorts & Desktop</p>
          </div>
          <div>
            <p className="font-display text-xl font-semibold text-slate-100">
              Cubic-Bezier
            </p>
            <p className="text-xs text-slate-400 mt-0.5">Graph Editor & multi-keyframe</p>
          </div>
          <div>
            <p className="font-display text-xl font-semibold text-slate-100">
              TTS & Subtitle
            </p>
            <p className="text-xs text-slate-400 mt-0.5">Auto-ducking BGM & burn-in video</p>
          </div>
        </section>

        {/* Saved Projects Section */}
        <section id="proyek" className="py-14 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-100">
                Proyek Tersimpan
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Lanjutkan pekerjaan yang tersimpan di penyimpanan lokal browser Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#141923] hover:bg-[#1c2331] border border-white/10 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
              Buka File Proyek
            </button>
          </div>

          {savedProjects.length === 0 ? (
            <div className="py-10 px-6 rounded-xl border border-white/10 bg-[#10141c] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-200">
                  Belum ada proyek tersimpan
                </p>
                <p className="text-xs text-slate-400">
                  Mulai dari workspace kosong atau pilih salah satu template di bawah, lalu klik Simpan di editor.
                </p>
              </div>
              <button
                type="button"
                onClick={onStartEmptyProject}
                className="px-4 py-2 rounded-lg bg-[#1a202e] hover:bg-[#242c3f] border border-white/12 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                Mulai Proyek Pertama
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedProjects.map((proj) => (
                <div
                  key={proj.id}
                  className="group rounded-xl border border-white/10 bg-[#12161f] hover:border-amber-400/40 transition-colors p-5 flex flex-col justify-between gap-4"
                >
                  <button
                    type="button"
                    onClick={() => onOpenSavedProject(proj)}
                    className="text-left space-y-1.5 focus-visible:outline-none"
                  >
                    <h3 className="text-sm font-semibold text-slate-100 group-hover:text-amber-300 transition-colors truncate">
                      {proj.title}
                    </h3>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {proj.nodes.length} objek · {proj.duration}s · {formatSavedDate(proj.updatedAt)}
                    </p>
                  </button>
                  <div className="flex items-center justify-between pt-3 border-t border-white/8 text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenSavedProject(proj)}
                      className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 font-medium transition-colors"
                    >
                      Buka
                      <ArrowRight className="w-3.5 h-3.5" />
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

        {/* Featured + Full Template Gallery */}
        <section id="template" className="py-14 border-t border-white/10 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-100">
                Template Siap Pakai
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Pilih contoh proyek untuk langsung mempelajari kamera, animasi keyframe, dan pencahayaan.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#12161f] border border-white/10 self-start">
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
          </div>

          {/* 2 Featured Visual Bento Cards when showing All */}
          {filter === 'all' && featuredWell && featuredParallax && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {[
                { item: featuredWell, span: 'lg:col-span-7', imgKey: 'well' },
                { item: featuredParallax, span: 'lg:col-span-5', imgKey: 'parallax' },
              ].map(({ item, span, imgKey }) => {
                const imgSrc = TEMPLATE_IMAGES[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenSampleProject(item.id)}
                    className={`${span} group text-left rounded-xl overflow-hidden border border-white/10 bg-[#12161f] hover:border-amber-400/50 transition-colors flex flex-col`}
                  >
                    <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0e121a]">
                      {imgSrc && !failedImages[imgKey] ? (
                        <img
                          src={imgSrc}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={() => markImgFailed(imgKey)}
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#192233] to-[#0e121a]" />
                      )}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#12161f] to-transparent" />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <p className="text-xs text-slate-400 tabular-nums">
                          {categoryLabel(classifyTemplate(item.id))} · {item.duration}s · {item.items.length} objek
                        </p>
                        <h3 className="font-display text-base font-semibold text-slate-100 group-hover:text-amber-300 transition-colors">
                          {item.title}
                        </h3>
                        <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                          {item.subtitle}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400">
                        Buka template
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Remaining Clean Typographic Template Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTemplates
              .filter(
                (sp) =>
                  filter !== 'all' ||
                  (sp.id !== 'explainer_sumur_air_tanah' && sp.id !== 'parallax_layers_showcase')
              )
              .map((sp) => {
                const cat = classifyTemplate(sp.id);
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => onOpenSampleProject(sp.id)}
                    className="group text-left rounded-xl border border-white/10 bg-[#12161f] hover:border-amber-400/45 transition-colors p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <p className="text-xs text-slate-400 tabular-nums">
                        {categoryLabel(cat)} · {sp.duration}s · {sp.items.length} objek
                      </p>
                      <h3 className="text-sm font-semibold text-slate-100 group-hover:text-amber-300 transition-colors leading-snug">
                        {sp.title}
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                        {sp.subtitle}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 group-hover:text-amber-400 transition-colors">
                      Gunakan template
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })}
          </div>
        </section>

        {/* Keyboard Shortcuts Reference Section */}
        <section id="shortcut" className="py-14 border-t border-white/10 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-100">
                Shortcut Keyboard
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Alur kerja cepat bergaya Blender dan editor video. Tekan <kbd className="px-1.5 py-0.5 rounded bg-[#141923] border border-white/15 font-mono text-xs text-slate-200">?</kbd> kapan saja di dalam editor.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-8">
            {SHORTCUT_GROUPS.map((group) => (
              <div key={group.title} className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-100 pb-2 border-b border-white/10">
                  {group.title}
                </h3>
                <ul className="space-y-2.5">
                  {group.items.map((item) => (
                    <li
                      key={`${group.title}-${item.label}`}
                      className="flex items-start justify-between gap-3 text-xs"
                    >
                      <span className="text-slate-400 leading-snug">{item.label}</span>
                      <span className="flex items-center gap-1 shrink-0 font-mono tabular-nums text-[11px]">
                        {item.keys.map((k, idx) => (
                          <React.Fragment key={k}>
                            {idx > 0 && <span className="text-slate-600">+</span>}
                            <kbd className="px-1.5 py-0.5 rounded bg-[#141923] border border-white/12 text-slate-200 whitespace-nowrap">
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
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 mt-6">
        <div className="max-w-[1200px] mx-auto px-6 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span className="font-display font-semibold text-slate-300">
            Kinetix 3D Studio
          </span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onStartEmptyProject}
              className="hover:text-slate-200 transition-colors"
            >
              Workspace Kosong
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="hover:text-slate-200 transition-colors"
            >
              Impor Proyek
            </button>
            <button
              type="button"
              onClick={onOpenShortcutsModal}
              className="hover:text-slate-200 transition-colors"
            >
              Shortcut Keyboard
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
