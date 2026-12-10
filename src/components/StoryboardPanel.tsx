import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Clapperboard,
  Copy,
  FileText,
  Film,
  Loader2,
  Mic,
  Play,
  Plus,
  Save,
  Sparkles,
  Square,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { AudioClip, EnvironmentPreset } from '../types/studio';
import { StoryboardSceneRecord } from '../engine/projectStorage';
import {
  EXPLAINER_DIORAMAS,
  ExplainerDioramaId,
  ManualStoryboardSceneDraft,
  buildStoryboardScenesFromScript,
} from '../engine/explainerDioramas';

export interface GeneratedStoryboardPlan {
  projectTitle: string;
  summary: string;
  scenes: Array<{
    title: string;
    duration: number;
    environment: EnvironmentPreset;
    narrationScript: string;
    visualPrompt: string;
  }>;
}

interface StoryboardPanelProps {
  open: boolean;
  onClose: () => void;
  scenes: StoryboardSceneRecord[];
  activeSceneId: string | null;
  isPlayingAll: boolean;
  busySceneId: string | null;
  busyAction: 'ai_3d' | 'tts' | null;
  onSyncCurrentScene: () => void;
  onAddBlankScene: () => void;
  onCaptureCurrentAsNewScene: () => void;
  onSelectScene: (id: string) => void;
  onUpdateSceneMeta: (
    id: string,
    patch: Partial<Pick<StoryboardSceneRecord, 'title' | 'duration' | 'narrationScript' | 'visualPrompt'>>
  ) => void;
  onDuplicateScene: (id: string) => void;
  onDeleteScene: (id: string) => void;
  onMoveScene: (id: string, direction: 'up' | 'down') => void;
  onTogglePlayAll: () => void;
  onApplyGeneratedStoryboard: (plan: GeneratedStoryboardPlan, switchToVertical: boolean) => void;
  onBuildManualStoryboard?: (opts: {
    projectTitle: string;
    drafts: Array<ManualStoryboardSceneDraft & { audioClip?: AudioClip }>;
    populateStarterStage: boolean;
  }) => void;
  onGenerateScene3D: (id: string) => Promise<void>;
  onGenerateSceneVoiceover: (id: string, voice: string) => Promise<void>;
  onExportFullStoryboard?: () => void;
}

const TOPIC_EXAMPLES = [
  'Jelaskan secara singkat kenapa roket ruang angkasa harus memiliki 2 tahap untuk mencapai orbit Bumi.',
  'Ceritakan perjalanan kapal layar Nusantara menempuh jalur rempah kuno dari Maluku ke Eropa.',
  '3 tips penting mengelola keuangan anak muda dengan perbandingan grafik pertumbuhan tabungan.',
];

const TONE_OPTIONS = [
  { id: 'Edukatif, jelas, dan menarik untuk Reels/Shorts', label: 'Edukatif' },
  { id: 'Cepat, enerjik, hook kuat seperti konten viral', label: 'Viral Cepat' },
  { id: 'Dramatis, sinematik, seperti dokumenter sejarah', label: 'Dokumenter' },
  { id: 'Santai, ramah, dan mudah dipahami pemula', label: 'Santai' },
];

const QUICK_VOICES = [
  { id: 'id-ID-ArdiNeural', label: 'Ardi (Pria ID - Gratis)' },
  { id: 'id-ID-GadisNeural', label: 'Gadis (Wanita ID - Gratis)' },
  { id: 'en-US-AndrewNeural', label: 'Andrew (Pria EN - Gratis)' },
  { id: 'en-US-EmmaNeural', label: 'Emma (Wanita EN - Gratis)' },
];

export const StoryboardPanel: React.FC<StoryboardPanelProps> = ({
  open,
  onClose,
  scenes,
  activeSceneId,
  isPlayingAll,
  busySceneId,
  busyAction,
  onSyncCurrentScene,
  onAddBlankScene,
  onCaptureCurrentAsNewScene,
  onSelectScene,
  onUpdateSceneMeta,
  onDuplicateScene,
  onDeleteScene,
  onMoveScene,
  onTogglePlayAll,
  onApplyGeneratedStoryboard,
  onBuildManualStoryboard,
  onGenerateScene3D,
  onGenerateSceneVoiceover,
  onExportFullStoryboard,
}) => {
  const [tab, setTab] = useState<'scenes' | 'manual' | 'ai'>('scenes');
  const [topic, setTopic] = useState('');
  const [sceneCount, setSceneCount] = useState(4);
  const [durationPerScene, setDurationPerScene] = useState(6);
  const [tone, setTone] = useState(TONE_OPTIONS[0].id);
  const [switchToVertical, setSwitchToVertical] = useState(true);
  const [quickVoice, setQuickVoice] = useState('id-ID-ArdiNeural');
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [manualTitle, setManualTitle] = useState('Cerita Menanam Padi di Sawah');
  const [manualScript, setManualScript] = useState(
    'Babak 1: Pengolahan Sawah\nPetani mencangkul dan meratakan tanah sawah berair.\n\nBabak 2: Tanam Bibit Padi\nBibit padi ditanam berbaris rapi di petak terasering.\n\nBabak 3: Panen Raya\nRumpun padi menguning siap dipanen menjadi beras.'
  );
  const [manualDefaultDiorama, setManualDefaultDiorama] = useState<ExplainerDioramaId>('diorama_sawah');
  const [manualPopulateStage, setManualPopulateStage] = useState(true);

  if (!open) return null;

  const manualPreviewDrafts = buildStoryboardScenesFromScript(manualScript, {
    defaultDiorama: manualDefaultDiorama,
    autoDetectDiorama: true,
  });

  const totalDuration = scenes.reduce((sum, s) => sum + (s.duration || 0), 0);

  const handleGenerateStoryboard = async () => {
    const clean = topic.trim();
    if (!clean) {
      setPlanError('Masukkan topik atau naskah video terlebih dahulu.');
      return;
    }
    setPlanError(null);
    setGeneratingPlan(true);
    try {
      const res = await fetch('/api/ai/storyboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: clean,
          sceneCount,
          durationPerScene,
          tone,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || `Gagal membuat storyboard (${res.status}).`);
      }
      onApplyGeneratedStoryboard(data as GeneratedStoryboardPlan, switchToVertical);
      setTab('scenes');
    } catch (err: unknown) {
      setPlanError(err instanceof Error ? err.message : 'Gagal menghubungi server AI.');
    } finally {
      setGeneratingPlan(false);
    }
  };

  return (
    <div className="fixed top-20 right-0 bottom-0 w-full max-w-[445px] z-40 bg-[#12161f] border-l border-white/10 shadow-2xl flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between bg-[#151a26]">
        <div className="flex items-center gap-2">
          <Clapperboard className="w-4 h-4 text-sky-400" />
          <div>
            <h2 className="text-sm font-bold text-slate-100 leading-tight">
              Multi-Scene Storyboard
            </h2>
            <p className="text-[11px] text-slate-400">
              Susun alur Reels / Shorts (Hook → Isi → Penutup)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          title="Tutup panel Storyboard"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="px-3 pt-2.5 pb-2 border-b border-white/10 flex gap-1 bg-[#10141d]">
        <button
          type="button"
          onClick={() => setTab('scenes')}
          className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
            tab === 'scenes'
              ? 'bg-sky-500/20 text-sky-200 border border-sky-400/50'
              : 'text-slate-400 hover:text-slate-200 border border-transparent hover:bg-white/5'
          }`}
        >
          <Clapperboard className="w-3.5 h-3.5" />
          Scene ({scenes.length})
        </button>
        {onBuildManualStoryboard && (
          <button
            type="button"
            onClick={() => setTab('manual')}
            className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
              tab === 'manual'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
                : 'text-slate-400 hover:text-slate-200 border border-transparent hover:bg-white/5'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Manual (Tanpa AI)
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('ai')}
          className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
            tab === 'ai'
              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
              : 'text-slate-400 hover:text-slate-200 border border-transparent hover:bg-white/5'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          AI Script
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {tab === 'scenes' ? (
          <>
            {/* Control Strip */}
            <div className="p-2.5 rounded-lg bg-[#171c28] border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">
                  Total:{' '}
                  <strong className="text-sky-300 font-mono">{scenes.length} scene</strong> ·{' '}
                  <strong className="text-amber-300 font-mono">{totalDuration}s</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={scenes.length === 0}
                    onClick={onTogglePlayAll}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                      isPlayingAll
                        ? 'bg-rose-500/25 border border-rose-400 text-rose-200'
                        : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                    }`}
                  >
                    {isPlayingAll ? (
                      <>
                        <Square className="w-3 h-3" /> Stop
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3" /> Putar Semua
                      </>
                    )}
                  </button>
                  {onExportFullStoryboard && scenes.length >= 2 && (
                    <button
                      type="button"
                      onClick={onExportFullStoryboard}
                      title="Ekspor gabungan seluruh scene storyboard menjadi 1 video MP4 / WebM"
                      className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold transition-colors"
                    >
                      <Film className="w-3 h-3" />
                      Export
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onSyncCurrentScene}
                  disabled={!activeSceneId}
                  title="Simpan perubahan viewport/audio ke scene aktif"
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-[#0f131c] hover:bg-white/10 border border-white/10 text-[11px] text-slate-200 disabled:opacity-40"
                >
                  <Save className="w-3 h-3 text-emerald-400" />
                  Simpan Aktif
                </button>
                <button
                  type="button"
                  onClick={onCaptureCurrentAsNewScene}
                  title="Duplikasi isi viewport saat ini sebagai scene baru"
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-[#0f131c] hover:bg-white/10 border border-white/10 text-[11px] text-slate-200"
                >
                  <Copy className="w-3 h-3 text-sky-400" />
                  + Dari Layar
                </button>
                <button
                  type="button"
                  onClick={onAddBlankScene}
                  title="Buat scene kosong baru"
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-[#0f131c] hover:bg-white/10 border border-white/10 text-[11px] text-slate-200"
                >
                  <Plus className="w-3 h-3 text-amber-400" />
                  + Kosong
                </button>
              </div>

              {/* Quick TTS Voice selector for 1-click narration */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5">
                <span className="text-[10px] text-slate-400 whitespace-nowrap">
                  Suara TTS cepat:
                </span>
                <select
                  value={quickVoice}
                  onChange={(e) => setQuickVoice(e.target.value)}
                  className="flex-1 bg-[#0d1017] border border-white/10 rounded px-2 py-1 text-[11px] text-slate-200"
                >
                  {QUICK_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {scenes.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#161b26] border border-dashed border-white/15 text-center space-y-2.5">
                <Clapperboard className="w-8 h-8 text-slate-500 mx-auto" />
                <p className="text-xs font-semibold text-slate-200">
                  Belum ada scene di storyboard
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Simpan scene yang sedang terbuka dengan tombol <strong>+ Dari Layar</strong>, atau
                  biarkan AI memecah topik video Anda otomatis menjadi beberapa scene.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('ai')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Buat Storyboard dari Ide / Naskah
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {scenes.map((sc, idx) => {
                  const isActive = sc.id === activeSceneId;
                  const isExpanded = expandedId === sc.id || isActive;
                  const isBusy3D = busySceneId === sc.id && busyAction === 'ai_3d';
                  const isBusyTts = busySceneId === sc.id && busyAction === 'tts';

                  return (
                    <div
                      key={sc.id}
                      className={`rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-sky-500/10 border-sky-400/60'
                          : 'bg-[#171c28] border-white/10 hover:border-white/20'
                      }`}
                    >
                      {/* Scene Card Header */}
                      <div className="p-2.5 flex items-center gap-2">
                        <span
                          className={`w-6 h-6 shrink-0 rounded-md flex items-center justify-center text-[11px] font-bold font-mono ${
                            isActive
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={sc.title}
                          onChange={(e) => onUpdateSceneMeta(sc.id, { title: e.target.value })}
                          className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-slate-100 focus:outline-none focus:bg-[#0d1017] px-1.5 py-0.5 rounded"
                        />
                        <span className="text-[10px] font-mono text-amber-300 bg-[#0d1017] px-1.5 py-0.5 rounded border border-white/10 shrink-0">
                          {sc.duration}s
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectScene(sc.id)}
                          className={`px-2 py-1 rounded text-[10px] font-semibold shrink-0 transition-colors ${
                            isActive
                              ? 'bg-sky-500/30 text-sky-200 border border-sky-400/40'
                              : 'bg-white/10 hover:bg-sky-500 hover:text-slate-950 text-slate-200'
                          }`}
                        >
                          {isActive ? 'Aktif' : 'Buka'}
                        </button>
                      </div>

                      {/* Stats & Reorder Bar */}
                      <div className="px-2.5 pb-2 flex items-center justify-between text-[10px] text-slate-400">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded && !isActive ? null : sc.id)}
                          className="hover:text-slate-200 text-left"
                        >
                          {sc.nodes.length} objek · {sc.audioClips.length} audio ·{' '}
                          {sc.subtitles.length} sub
                        </button>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveScene(sc.id, 'up')}
                            title="Pindah ke atas"
                            className="p-1 rounded hover:bg-white/10 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === scenes.length - 1}
                            onClick={() => onMoveScene(sc.id, 'down')}
                            title="Pindah ke bawah"
                            className="p-1 rounded hover:bg-white/10 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateScene(sc.id)}
                            title="Duplikasi scene"
                            className="p-1 rounded hover:bg-white/10"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteScene(sc.id)}
                            title="Hapus scene"
                            className="p-1 rounded hover:bg-rose-500/20 text-rose-300"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {/* Editable Script & AI Visual Prompt */}
                      {isExpanded && (
                        <div className="px-2.5 pb-2.5 pt-2 border-t border-white/10 space-y-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-emerald-300 mb-1">
                              Naskah Narasi (Voiceover / Subtitle)
                            </label>
                            <textarea
                              rows={2}
                              value={sc.narrationScript}
                              onChange={(e) =>
                                onUpdateSceneMeta(sc.id, { narrationScript: e.target.value })
                              }
                              placeholder="Tulis kalimat narasi yang akan dibacakan di scene ini..."
                              className="w-full bg-[#0d1017] border border-white/10 rounded-md px-2 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-400/60 resize-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-amber-300 mb-1">
                              Prompt Visual 3D (AI Director)
                            </label>
                            <textarea
                              rows={2}
                              value={sc.visualPrompt}
                              onChange={(e) =>
                                onUpdateSceneMeta(sc.id, { visualPrompt: e.target.value })
                              }
                              placeholder="Contoh: Globe bumi mini berputar dengan jalur rute menyala dan pin lokasi merah..."
                              className="w-full bg-[#0d1017] border border-white/10 rounded-md px-2 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-amber-400/60 resize-none"
                            />
                          </div>

                          <div className="flex items-center gap-1.5 pt-0.5">
                            <button
                              type="button"
                              disabled={Boolean(busySceneId) || !sc.visualPrompt.trim()}
                              onClick={() => onGenerateScene3D(sc.id)}
                              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[11px] font-semibold disabled:opacity-40 transition-colors"
                            >
                              {isBusy3D ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Wand2 className="w-3.5 h-3.5" />
                              )}
                              {isBusy3D ? 'Membuat 3D...' : 'Generate 3D (AI)'}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busySceneId) || !sc.narrationScript.trim()}
                              onClick={() => onGenerateSceneVoiceover(sc.id, quickVoice)}
                              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-[11px] font-semibold disabled:opacity-40 transition-colors"
                            >
                              {isBusyTts ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Mic className="w-3.5 h-3.5" />
                              )}
                              {isBusyTts ? 'Membuat Suara...' : 'Voiceover + Sub'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : tab === 'manual' && onBuildManualStoryboard ? (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-[#171c28] border border-emerald-500/30 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <FileText className="w-3.5 h-3.5" />
                Bagi Naskah Cerita Manual (100% Tanpa AI)
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Pisahkan paragraf dengan <strong className="text-slate-200">baris kosong</strong>{' '}
                atau awali dengan <strong className="text-slate-200">Babak 1: Judul</strong>.
                Setiap babak otomatis menjadi scene berisi subtitle, durasi, dan latar diorama.
              </p>

              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="Judul Proyek Cerita"
                className="w-full bg-[#0d1017] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-400/60"
              />

              <textarea
                rows={7}
                value={manualScript}
                onChange={(e) => setManualScript(e.target.value)}
                placeholder="Babak 1: Judul Babak&#10;Kalimat narasi babak pertama..."
                className="w-full bg-[#0d1017] border border-white/10 rounded-lg p-2.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-400/60 resize-none font-mono"
              />

              <div className="space-y-1.5">
                <label className="block text-[10px] text-slate-400">
                  Latar Bawaan (jika kata kunci topik tidak terdeteksi)
                </label>
                <select
                  value={manualDefaultDiorama}
                  onChange={(e) => setManualDefaultDiorama(e.target.value as ExplainerDioramaId)}
                  className="w-full bg-[#0d1017] border border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                >
                  {EXPLAINER_DIORAMAS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualPopulateStage}
                  onChange={(e) => setManualPopulateStage(e.target.checked)}
                  className="accent-emerald-500"
                />
                Otomatis isi Latar Diorama &amp; Kamera Sutradara per babak
              </label>

              {manualPreviewDrafts.length > 0 && (
                <div className="p-2 rounded-lg bg-[#0d1017] border border-white/10 space-y-1">
                  <div className="text-[10px] font-semibold text-emerald-300">
                    Pratinjau: {manualPreviewDrafts.length} Babak Scene
                  </div>
                  {manualPreviewDrafts.map((d, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between text-[10px] text-slate-300"
                    >
                      <span className="truncate pr-2">
                        {i + 1}. {d.title}
                      </span>
                      <span className="font-mono text-amber-300 shrink-0">{d.duration}s</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={manualPreviewDrafts.length === 0}
                onClick={() => {
                  onBuildManualStoryboard({
                    projectTitle: manualTitle.trim() || 'Cerita Explainer',
                    drafts: manualPreviewDrafts,
                    populateStarterStage: manualPopulateStage,
                  });
                  setTab('scenes');
                }}
                className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-40 transition-colors"
              >
                <Clapperboard className="w-4 h-4" />
                Buat {manualPreviewDrafts.length} Babak Storyboard (Tanpa AI)
              </button>
            </div>
          </div>
        ) : (
          /* AI Script-to-Storyboard Tab */
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-[#171c28] border border-amber-500/30 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                Ubah Ide / Naskah Jadi Storyboard 3D
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                AI akan memecah topik Anda menjadi beberapa scene lengkap dengan{' '}
                <strong className="text-slate-200">hook pembuka</strong>,{' '}
                <strong className="text-emerald-300">naskah voiceover</strong>, dan{' '}
                <strong className="text-amber-300">prompt visual 3D</strong> yang bisa langsung
                di-generate per scene.
              </p>

              <textarea
                rows={4}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Tulis topik atau tempel naskah lengkap video Reels / Shorts Anda di sini..."
                className="w-full bg-[#0d1017] border border-white/10 rounded-lg p-2.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400/60 resize-none"
              />

              {/* Quick Topic Ideas */}
              <div className="space-y-1">
                <span className="text-[10px] text-slate-400">Contoh cepat:</span>
                <div className="flex flex-col gap-1">
                  {TOPIC_EXAMPLES.map((ex, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setTopic(ex)}
                      className="text-left text-[10px] text-slate-300 hover:text-amber-200 bg-[#0d1017] hover:bg-white/5 border border-white/5 rounded px-2 py-1.5 line-clamp-2 transition-colors"
                    >
                      “{ex}”
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Jumlah Scene</label>
                  <select
                    value={sceneCount}
                    onChange={(e) => setSceneCount(Number(e.target.value))}
                    className="w-full bg-[#0d1017] border border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} Scene
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Durasi / Scene</label>
                  <select
                    value={durationPerScene}
                    onChange={(e) => setDurationPerScene(Number(e.target.value))}
                    className="w-full bg-[#0d1017] border border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                  >
                    {[4, 5, 6, 8, 10, 12].map((s) => (
                      <option key={s} value={s}>
                        ~{s} detik (Total {s * sceneCount}s)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Gaya Narasi</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {TONE_OPTIONS.map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() => setTone(t.id)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                        tone === t.id
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-[#0d1017] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={switchToVertical}
                  onChange={(e) => setSwitchToVertical(e.target.checked)}
                  className="accent-amber-500"
                />
                Otomatis ubah layar ke mode Reels / Shorts (9:16)
              </label>

              {planError && (
                <div className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-[11px] text-rose-200 flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{planError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={generatingPlan || !topic.trim()}
                onClick={handleGenerateStoryboard}
                className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-40 transition-colors"
              >
                {generatingPlan ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Menyusun Storyboard AI...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Buat Storyboard Otomatis
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
