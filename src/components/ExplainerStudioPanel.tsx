import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Clapperboard,
  CopyPlus,
  Film,
  Globe,
  Loader2,
  Play,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  AudioClip,
  SceneEffectsConfig,
  SceneNodeMeta,
  SubtitleCue,
} from '../types/studio';
import { MotionPresetId } from '../engine/animationEngine';
import {
  EXPLAINER_PROP_KITS,
  EXPLAINER_SVG_ICONS,
  ExplainerPropKitId,
  ExplainerSvgIconDef,
  STORY_SVG_ICONS,
  SmartLayoutMode,
  segmentExplainerScript,
} from '../engine/explainerFastBuilder';
import {
  BulkDuplicatePattern,
  EXPLAINER_DIORAMAS,
  EXPLAINER_STORY_PROPS,
  ExplainerDioramaId,
  ExplainerStoryPropId,
  ManualStoryboardSceneDraft,
  buildStoryboardScenesFromScript,
} from '../engine/explainerDioramas';

export type ExplainerTabId = 'objects' | 'svg' | 'motion' | 'script';

interface OnlineSvgResultItem {
  id: string;
  title: string;
  prefix: string;
  name: string;
  svgMarkup: string;
}

interface ExplainerStudioPanelProps {
  open: boolean;
  dockedSplit?: boolean;
  onClose: () => void;
  currentTime: number;
  duration: number;
  nodes: SceneNodeMeta[];
  selectedId: string | null;
  selectedIds: string[];
  subtitles: SubtitleCue[];
  effectsConfig?: SceneEffectsConfig;
  storyboardCount?: number;
  isPlayingAllStoryboard?: boolean;
  onSpawnDiorama: (id: ExplainerDioramaId) => void;
  onSpawnStoryProp: (id: ExplainerStoryPropId) => void;
  onSpawnSvgIcon3D: (opts: {
    name: string;
    svgMarkup: string;
    depth: number;
    bevel: boolean;
    overrideColor?: string;
  }) => void;
  onSpawnPropKit: (kitId: ExplainerPropKitId, accentColor?: string) => void;
  onSpawnWidget: (widgetKey: 'callout_3d' | 'counter_3d' | 'flow_arrow_3d' | 'pie_chart_3d') => void;
  onBulkDuplicatePattern: (opts: {
    nodeId: string;
    pattern: BulkDuplicatePattern;
    rows: number;
    cols: number;
    count: number;
    radius: number;
    spacing: number;
    organicVariation: boolean;
    groupTogether: boolean;
  }) => void;
  onApplySmartLayout: (mode: SmartLayoutMode, spacing: number, targetNodeIds?: string[]) => void;
  onApplyMotionAtPlayhead: (nodeId: string, preset: MotionPresetId, startTime: number, animDur: number) => void;
  onUpdateNodeMotionFlags?: (
    nodeId: string,
    patch: { smoothPath?: boolean; autoOrientPath?: boolean; autoBank?: boolean }
  ) => void;
  onUpdateEffectsConfig?: (patch: Partial<SceneEffectsConfig>) => void;
  onApplyStaggerEntrance: (
    nodeIds: string[],
    preset: MotionPresetId,
    startTime: number,
    stepDelay: number,
    animDuration: number,
    customTimes?: number[]
  ) => void;
  onApplyAutoCameraFocus: (
    stops: Array<{ nodeId: string; startTime: number; holdDuration: number }>,
    fov?: number
  ) => void;
  onBuildVoiceDrivenTimeline: (opts: {
    cues: SubtitleCue[];
    audioClips: AudioClip[];
    syncObjectsEntrance: boolean;
    syncAutoCamera: boolean;
    animatePresenter: boolean;
    entrancePreset: MotionPresetId;
  }) => void;
  onBuildManualStoryboard: (opts: {
    projectTitle: string;
    drafts: Array<ManualStoryboardSceneDraft & { audioClip?: AudioClip }>;
    populateStarterStage: boolean;
  }) => void;
  onOpenStoryboardModal?: () => void;
  onTogglePlayAllStoryboard?: () => void;
  onOpenExportVideo?: () => void;
}

const SAMPLE_EXPLAINER_SCRIPT = `Mengapa energi surya makin populer tahun ini?
Pertama, biaya panel surya turun drastis dalam lima tahun terakhir.
Kedua, baterai penyimpanan kini mampu menyuplai listrik sepanjang malam.
Hasilnya, rumah dan bisnis bisa hemat biaya listrik hingga enam puluh persen.`;

const SAMPLE_STORYBOARD_SCRIPT = `Babak 1: Pengolahan Lahan Sawah
Petani menyiapkan petak sawah berlumpur dengan cangkul atau traktor bajak.
Tanah diratakan dan pematang dirapikan agar mampu menahan air irigasi.

Babak 2: Penanaman Bibit Padi
Bibit padi muda ditanam berbaris rapi dengan jarak tanam teratur.
Air irigasi dialirkan secukupnya agar akar bibit tumbuh kuat.

Babak 3: Perawatan & Pengairan
Sinar matahari dan air irigasi yang teratur membantu rumpun padi tumbuh subur.
Petani memberi pupuk berimbang untuk menjaga pertumbuhan daun dan bulir.

Babak 4: Panen Raya
Setelah bulir padi menguning merata, petani memanen hasil sawah bersama.
Gabah dikumpulkan ke dalam karung siap giling menjadi beras.`;

const OFFLINE_VOICES = [
  { id: 'id-ID-ArdiNeural', label: 'Ardi (Pria · Indonesia)' },
  { id: 'id-ID-GadisNeural', label: 'Gadis (Wanita · Indonesia)' },
  { id: 'en-US-GuyNeural', label: 'Guy (Male · English)' },
  { id: 'en-US-JennyNeural', label: 'Jenny (Female · English)' },
];

const QUICK_SVG_TOPICS = ['padi', 'traktor', 'hujan', 'matahari', 'rumah', 'toko', 'sekolah', 'dokter'];

export const ExplainerStudioPanel: React.FC<ExplainerStudioPanelProps> = ({
  open,
  dockedSplit = false,
  onClose,
  currentTime,
  duration,
  nodes,
  selectedId,
  selectedIds,
  subtitles,
  effectsConfig,
  storyboardCount = 0,
  isPlayingAllStoryboard = false,
  onSpawnDiorama,
  onSpawnStoryProp,
  onSpawnSvgIcon3D,
  onSpawnPropKit,
  onSpawnWidget,
  onBulkDuplicatePattern,
  onApplySmartLayout,
  onApplyMotionAtPlayhead,
  onUpdateNodeMotionFlags,
  onUpdateEffectsConfig,
  onApplyStaggerEntrance,
  onApplyAutoCameraFocus,
  onBuildVoiceDrivenTimeline,
  onBuildManualStoryboard,
  onOpenStoryboardModal,
  onTogglePlayAllStoryboard,
  onOpenExportVideo,
}) => {
  const [tab, setTab] = useState<ExplainerTabId>('objects');

  // Tab 1: Diorama, Story Props, Kits, Bulk Duplicate & Layout
  const [propCategory, setPropCategory] = useState<'all' | 'pertanian' | 'alam' | 'bangunan' | 'kendaraan' | 'efek'>('all');
  const [dupPattern, setDupPattern] = useState<BulkDuplicatePattern>('grid');
  const [dupRows, setDupRows] = useState(3);
  const [dupCols, setDupCols] = useState(4);
  const [dupCount, setDupCount] = useState(6);
  const [dupSpacing, setDupSpacing] = useState(1.1);
  const [dupRadius, setDupRadius] = useState(2.8);
  const [dupOrganic, setDupOrganic] = useState(true);
  const [dupGroup, setDupGroup] = useState(true);
  const [layoutSpacing, setLayoutSpacing] = useState(2.4);

  // Tab 2: Online SVG Search + Built-in Icons + Custom SVG
  const [iconQuery, setIconQuery] = useState('');
  const [iconCategory, setIconCategory] = useState<'all' | ExplainerSvgIconDef['category']>('all');
  const [onlineSvgQuery, setOnlineSvgQuery] = useState('padi');
  const [onlineSvgLoading, setOnlineSvgLoading] = useState(false);
  const [onlineSvgResults, setOnlineSvgResults] = useState<OnlineSvgResultItem[]>([]);
  const [onlineSvgNote, setOnlineSvgNote] = useState<string | null>(null);
  const [svgDepth, setSvgDepth] = useState(0.24);
  const [svgBevel, setSvgBevel] = useState(true);
  const [svgOverrideColor, setSvgOverrideColor] = useState('');
  const [customSvgCode, setCustomSvgCode] = useState('');
  const [customSvgName, setCustomSvgName] = useState('Ikon SVG Kustom');
  const svgFileRef = useRef<HTMLInputElement | null>(null);

  // Tab 3: Motion & Auto-Camera
  const [motionDur, setMotionDur] = useState(0.75);
  const [staggerPreset, setStaggerPreset] = useState<MotionPresetId>('pop_in_elastic');
  const [staggerStart, setStaggerStart] = useState(0.2);
  const [staggerStep, setStaggerStep] = useState(0.35);
  const [camHoldDur, setCamHoldDur] = useState(2.5);
  const [camFov, setCamFov] = useState(44);
  const [cameraOrderIds, setCameraOrderIds] = useState<string[]>([]);

  // Tab 4: Script -> Single Timeline OR Multi-Scene Storyboard (Zero AI)
  const [scriptMode, setScriptMode] = useState<'timeline' | 'storyboard'>('storyboard');
  const [scriptText, setScriptText] = useState(SAMPLE_EXPLAINER_SCRIPT);
  const [storyboardTitle, setStoryboardTitle] = useState('Cerita Cara Menanam Padi di Sawah');
  const [storyboardScript, setStoryboardScript] = useState(SAMPLE_STORYBOARD_SCRIPT);
  const [populateStarterStage, setPopulateStarterStage] = useState(true);
  const [audioMode, setAudioMode] = useState<'offline_est' | 'edge_tts'>('offline_est');
  const [ttsVoice, setTtsVoice] = useState('id-ID-ArdiNeural');
  const [ttsRate, setTtsRate] = useState(1.05);
  const [syncObjectsEntrance, setSyncObjectsEntrance] = useState(true);
  const [syncAutoCamera, setSyncAutoCamera] = useState(true);
  const [animatePresenter, setAnimatePresenter] = useState(true);
  const [scriptEntrancePreset, setScriptEntrancePreset] = useState<MotionPresetId>('pop_in_elastic');
  const [buildingScript, setBuildingScript] = useState(false);
  const [scriptError, setScriptError] = useState<string | null>(null);

  const stageNodes = useMemo(
    () =>
      nodes.filter(
        (n) =>
          n.kind !== 'light' &&
          n.kind !== 'camera' &&
          n.kind !== 'group' &&
          !n.assetKey?.startsWith('diorama_') &&
          n.visible
      ),
    [nodes]
  );

  useEffect(() => {
    setCameraOrderIds((prev) => {
      const validSet = new Set(stageNodes.map((n) => n.id));
      const kept = prev.filter((id) => validSet.has(id));
      const missing = stageNodes.map((n) => n.id).filter((id) => !kept.includes(id));
      if (kept.length === 0 && missing.length > 0) return missing;
      return [...kept, ...missing];
    });
  }, [stageNodes]);

  const filteredStoryProps = useMemo(
    () =>
      EXPLAINER_STORY_PROPS.filter(
        (p) => propCategory === 'all' || p.category === propCategory
      ),
    [propCategory]
  );

  const filteredLocalStorySvgs = useMemo(() => {
    const q = onlineSvgQuery.trim().toLowerCase();
    if (!q) return STORY_SVG_ICONS;
    return STORY_SVG_ICONS.filter(
      (ic) =>
        ic.label.toLowerCase().includes(q) ||
        ic.tags.some((t) => t.includes(q) || q.includes(t))
    );
  }, [onlineSvgQuery]);

  const filteredIcons = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    return EXPLAINER_SVG_ICONS.filter((ic) => {
      const catOk = iconCategory === 'all' || ic.category === iconCategory;
      const qOk = !q || ic.label.toLowerCase().includes(q) || ic.id.includes(q);
      return catOk && qOk;
    });
  }, [iconCategory, iconQuery]);

  const selectedNode = nodes.find((n) => n.id === selectedId) ?? null;

  const moveCamOrder = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= cameraOrderIds.length) return;
    setCameraOrderIds((prev) => {
      const copy = [...prev];
      const tmp = copy[idx];
      copy[idx] = copy[nextIdx];
      copy[nextIdx] = tmp;
      return copy;
    });
  };

  const previewCues = useMemo(
    () => segmentExplainerScript(scriptText, { startTime: 0.2, gapSeconds: 0.22 }),
    [scriptText]
  );

  const previewStoryDrafts = useMemo(
    () =>
      buildStoryboardScenesFromScript(storyboardScript, {
        defaultDiorama: 'diorama_panggung',
        autoDetectDiorama: true,
      }),
    [storyboardScript]
  );

  if (!open) return null;

  const handleSearchOnlineSvgs = async (queryOverride?: string) => {
    const q = (queryOverride ?? onlineSvgQuery).trim();
    if (queryOverride !== undefined) setOnlineSvgQuery(queryOverride);
    if (!q) {
      setOnlineSvgResults([]);
      setOnlineSvgNote(null);
      return;
    }
    setOnlineSvgLoading(true);
    setOnlineSvgNote(null);
    try {
      const res = await fetch(`/api/online-svg/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error('Koneksi katalog ikon online tidak tersedia.');
      const data = (await res.json()) as {
        items?: OnlineSvgResultItem[];
        translatedQuery?: string;
      };
      const items = Array.isArray(data.items) ? data.items : [];
      setOnlineSvgResults(items);
      if (items.length === 0) {
        setOnlineSvgNote(
          `Tidak ditemukan ikon online untuk "${q}". Gunakan ikon tematik bawaan di bawah.`
        );
      } else if (data.translatedQuery) {
        setOnlineSvgNote(`Menampilkan ${items.length} ikon (${q} → ${data.translatedQuery})`);
      }
    } catch {
      setOnlineSvgResults([]);
      setOnlineSvgNote('Pencarian online sedang tidak tersedia; menampilkan ikon bawaan.');
    } finally {
      setOnlineSvgLoading(false);
    }
  };

  const synthesizeEdgeTtsClip = async (
    text: string,
    label: string,
    startT: number,
    fallbackDur: number
  ): Promise<{ clip: AudioClip; duration: number }> => {
    const resp = await fetch('/api/tts/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'edge_free',
        text,
        voice: ttsVoice,
        rate: ttsRate,
      }),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err?.error || `Gagal menghasilkan suara (${label})`);
    }
    const data = (await resp.json()) as { audioDataUrl?: string };
    if (!data.audioDataUrl) throw new Error('Audio TTS kosong.');

    const dur = await new Promise<number>((resolve) => {
      const audioEl = new Audio(data.audioDataUrl);
      audioEl.addEventListener('loadedmetadata', () => {
        const d =
          Number.isFinite(audioEl.duration) && audioEl.duration > 0.2
            ? audioEl.duration
            : fallbackDur;
        resolve(Number(d.toFixed(2)));
      });
      audioEl.addEventListener('error', () => resolve(fallbackDur));
      window.setTimeout(() => resolve(fallbackDur), 3000);
    });

    return {
      duration: dur,
      clip: {
        id: `aud_exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: label,
        kind: 'voiceover',
        dataUrl: data.audioDataUrl,
        startTime: startT,
        duration: dur,
        volume: 1,
        muted: false,
      },
    };
  };

  const handleBuildTimelineFromScript = async () => {
    setScriptError(null);
    const baseCues = segmentExplainerScript(scriptText, { startTime: 0.2, gapSeconds: 0.22 });
    if (baseCues.length === 0) {
      setScriptError('Isi minimal satu kalimat naskah explainer.');
      return;
    }

    if (audioMode === 'offline_est') {
      onBuildVoiceDrivenTimeline({
        cues: baseCues,
        audioClips: [],
        syncObjectsEntrance,
        syncAutoCamera,
        animatePresenter,
        entrancePreset: scriptEntrancePreset,
      });
      return;
    }

    setBuildingScript(true);
    try {
      const builtClips: AudioClip[] = [];
      const timedCues: SubtitleCue[] = [];
      let cursor = 0.2;

      for (let i = 0; i < baseCues.length; i++) {
        const lineText = baseCues[i].text;
        const fallbackDur = Math.max(1.8, baseCues[i].endTime - baseCues[i].startTime);
        const startT = Number(cursor.toFixed(2));
        const res = await synthesizeEdgeTtsClip(
          lineText,
          `Narasi ${i + 1}: ${lineText.slice(0, 24)}`,
          startT,
          fallbackDur
        );
        const endT = Number((startT + res.duration).toFixed(2));
        builtClips.push(res.clip);
        timedCues.push({
          id: `sub_exp_${Date.now()}_${i}`,
          text: lineText,
          startTime: startT,
          endTime: endT,
        });
        cursor = endT + 0.22;
      }

      onBuildVoiceDrivenTimeline({
        cues: timedCues,
        audioClips: builtClips,
        syncObjectsEntrance,
        syncAutoCamera,
        animatePresenter,
        entrancePreset: scriptEntrancePreset,
      });
    } catch (err) {
      setScriptError(err instanceof Error ? err.message : 'Gagal membuat suara TTS.');
    } finally {
      setBuildingScript(false);
    }
  };

  const handleBuildMultiSceneStoryboard = async () => {
    setScriptError(null);
    if (previewStoryDrafts.length === 0) {
      setScriptError('Isi minimal 1 paragraf/babak naskah Storyboard.');
      return;
    }

    if (audioMode === 'offline_est') {
      onBuildManualStoryboard({
        projectTitle: storyboardTitle.trim() || 'Proyek Storyboard Explainer',
        drafts: previewStoryDrafts,
        populateStarterStage,
      });
      return;
    }

    setBuildingScript(true);
    try {
      const enriched: Array<ManualStoryboardSceneDraft & { audioClip?: AudioClip }> = [];
      for (let i = 0; i < previewStoryDrafts.length; i++) {
        const d = previewStoryDrafts[i];
        const spoken = d.narrationScript.replace(/\n+/g, ' ').trim();
        if (!spoken) {
          enriched.push(d);
          continue;
        }
        const res = await synthesizeEdgeTtsClip(spoken, `VO - ${d.title}`, 0.2, d.duration - 0.6);
        const cues = segmentExplainerScript(d.narrationScript, {
          startTime: 0.2,
          wordsPerSecond: Math.max(1.4, spoken.split(/\s+/).length / Math.max(1.5, res.duration)),
          gapSeconds: 0.16,
        });
        enriched.push({
          ...d,
          duration: Math.max(3, Math.ceil(res.duration + 0.6)),
          cues,
          audioClip: res.clip,
        });
      }
      onBuildManualStoryboard({
        projectTitle: storyboardTitle.trim() || 'Proyek Storyboard Explainer',
        drafts: enriched,
        populateStarterStage,
      });
    } catch (err) {
      setScriptError(err instanceof Error ? err.message : 'Gagal membuat suara Storyboard.');
    } finally {
      setBuildingScript(false);
    }
  };

  const containerCls = dockedSplit
    ? 'w-[432px] max-w-[44vw] h-full shrink-0 bg-[#12161f] border-l border-white/10 flex flex-col overflow-hidden z-20'
    : 'fixed right-3 top-24 bottom-48 w-[432px] max-w-[calc(100vw-24px)] z-40 bg-[#12161f] border border-white/15 rounded-xl shadow-2xl flex flex-col overflow-hidden';

  return (
    <aside aria-label="Explainer Studio Workspace" className={containerCls}>
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10 bg-[#0d1017] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-100 truncate">
            Explainer & Storytelling Studio
          </h2>
          <p className="text-[11px] text-slate-400 truncate">
            Latar diorama · properti · ikon SVG · animasi 100% manual
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup Explainer Studio"
          className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tab Strip */}
      <div
        role="tablist"
        aria-label="Alat Explainer"
        className="grid grid-cols-4 gap-1 p-1.5 bg-[#0c0f15] border-b border-white/10 shrink-0"
      >
        {[
          { id: 'objects' as const, label: '1. Latar' },
          { id: 'svg' as const, label: '2. SVG 3D' },
          { id: 'motion' as const, label: '3. Gerak' },
          { id: 'script' as const, label: '4. Cerita' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`px-2 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
              tab === item.id
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
        {tab === 'objects' && (
          <>
            {/* 1. Diorama Latar Tematik */}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-100">Latar Diorama Tematik Instan</h3>
                <span className="text-[11px] text-slate-400">1-klik panggung</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {EXPLAINER_DIORAMAS.map((dio) => (
                  <button
                    key={dio.id}
                    type="button"
                    onClick={() => onSpawnDiorama(dio.id)}
                    title={dio.description}
                    className="p-2.5 rounded-lg bg-[#0d1017] hover:bg-[#1a202c] border border-white/10 hover:border-emerald-400/50 text-left transition-colors"
                  >
                    <div className="text-[11px] font-semibold text-slate-100 truncate">
                      {dio.label}
                    </div>
                    <div className="text-[10px] text-slate-400 line-clamp-2 mt-0.5">
                      {dio.description}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* 2. Properti Cerita Tematik (Pertanian, Alam, Bangunan, Kendaraan, Efek & Bencana) */}
            <section className="space-y-2 pt-3 border-t border-white/10">
              <div className="space-y-1.5">
                <h3 className="font-semibold text-slate-100">Properti Cerita &amp; Kendaraan 3D</h3>
                <div className="flex flex-wrap items-center gap-1">
                  {([
                    { id: 'all', label: 'Semua' },
                    { id: 'kendaraan', label: 'Kendaraan' },
                    { id: 'efek', label: 'Efek & Ledakan' },
                    { id: 'pertanian', label: 'Pertanian' },
                    { id: 'alam', label: 'Alam' },
                    { id: 'bangunan', label: 'Bangunan' },
                  ] as const).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setPropCategory(cat.id)}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium whitespace-nowrap ${
                        propCategory === cat.id
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'bg-[#0d1017] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {filteredStoryProps.map((prop) => (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => onSpawnStoryProp(prop.id)}
                    title={prop.description}
                    className="p-2 rounded-lg bg-[#0d1017] hover:bg-[#1a202c] border border-white/10 hover:border-amber-500/50 text-left transition-colors"
                  >
                    <div className="text-[11px] font-semibold text-slate-100 truncate">
                      {prop.label}
                    </div>
                    <div className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                      {prop.description}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* 3. Kit Panggung & Widget Data */}
            <section className="space-y-2 pt-3 border-t border-white/10">
              <h3 className="font-semibold text-slate-100">Kit Presentasi & Widget Data</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {EXPLAINER_PROP_KITS.map((kit) => (
                  <button
                    key={kit.id}
                    type="button"
                    onClick={() => onSpawnPropKit(kit.id)}
                    title={kit.description}
                    className="p-2 rounded-lg bg-[#0d1017] hover:bg-[#1a202c] border border-white/10 hover:border-amber-500/50 text-left transition-colors"
                  >
                    <div className="text-[11px] font-semibold text-slate-100 truncate">
                      {kit.label}
                    </div>
                    <div className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                      {kit.description}
                    </div>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => onSpawnWidget('callout_3d')}
                  className="py-1.5 px-2 rounded bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[11px] text-slate-200 whitespace-nowrap"
                >
                  + Callout
                </button>
                <button
                  type="button"
                  onClick={() => onSpawnWidget('counter_3d')}
                  className="py-1.5 px-2 rounded bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[11px] text-slate-200 whitespace-nowrap"
                >
                  + Counter
                </button>
                <button
                  type="button"
                  onClick={() => onSpawnWidget('flow_arrow_3d')}
                  className="py-1.5 px-2 rounded bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[11px] text-slate-200 whitespace-nowrap"
                >
                  + Panah
                </button>
                <button
                  type="button"
                  onClick={() => onSpawnWidget('pie_chart_3d')}
                  className="py-1.5 px-2 rounded bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[11px] text-slate-200 whitespace-nowrap"
                >
                  + Pie Chart
                </button>
              </div>
            </section>

            {/* 4. Gandakan Massal / Sebar Objek (Misal tanam puluhan rumpun padi) */}
            <section className="space-y-2.5 pt-3 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-100 flex items-center gap-1.5">
                  <CopyPlus className="w-3.5 h-3.5 text-amber-400" />
                  <span>Gandakan Massal / Sebar</span>
                </h3>
                <span className="text-[11px] text-amber-300 truncate max-w-[160px]">
                  {selectedNode ? selectedNode.name : 'Pilih objek dulu'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {[
                  { id: 'grid' as const, label: 'Petak Grid' },
                  { id: 'line' as const, label: 'Baris Lurus' },
                  { id: 'scatter' as const, label: 'Sebar Acak' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDupPattern(m.id)}
                    className={`py-1.5 px-2 rounded text-[11px] font-medium border whitespace-nowrap ${
                      dupPattern === m.id
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#0d1017] border-white/10 text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {dupPattern === 'grid' ? (
                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-1 text-[11px] text-slate-400">
                    <span>Baris</span>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={dupRows}
                      onChange={(e) => setDupRows(Math.max(1, Math.min(6, Number(e.target.value) || 3)))}
                      className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-200 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] text-slate-400">
                    <span>Kolom</span>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={dupCols}
                      onChange={(e) => setDupCols(Math.max(1, Math.min(6, Number(e.target.value) || 4)))}
                      className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-200 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] text-slate-400">
                    <span>Jarak</span>
                    <input
                      type="number"
                      min={0.4}
                      max={6}
                      step={0.1}
                      value={dupSpacing}
                      onChange={(e) => setDupSpacing(Math.max(0.4, Number(e.target.value) || 1.1))}
                      className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-200 tabular-nums"
                    />
                  </label>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px] text-slate-400">
                    <span>Jumlah Total</span>
                    <input
                      type="number"
                      min={2}
                      max={20}
                      value={dupCount}
                      onChange={(e) => setDupCount(Math.max(2, Math.min(20, Number(e.target.value) || 6)))}
                      className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-200 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] text-slate-400">
                    <span>{dupPattern === 'scatter' ? 'Radius Sebar' : 'Jarak'}</span>
                    <input
                      type="number"
                      min={0.5}
                      max={10}
                      step={0.2}
                      value={dupPattern === 'scatter' ? dupRadius : dupSpacing}
                      onChange={(e) => {
                        const val = Math.max(0.5, Number(e.target.value) || 2.0);
                        if (dupPattern === 'scatter') setDupRadius(val);
                        else setDupSpacing(val);
                      }}
                      className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-200 tabular-nums"
                    />
                  </label>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dupOrganic}
                    onChange={(e) => setDupOrganic(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>Variasi skala & putar alami</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dupGroup}
                    onChange={(e) => setDupGroup(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>Jadikan 1 Grup</span>
                </label>
              </div>

              <button
                type="button"
                disabled={!selectedNode || selectedNode.kind === 'light' || selectedNode.kind === 'camera'}
                onClick={() =>
                  selectedNode &&
                  onBulkDuplicatePattern({
                    nodeId: selectedNode.id,
                    pattern: dupPattern,
                    rows: dupRows,
                    cols: dupCols,
                    count: dupCount,
                    spacing: dupSpacing,
                    radius: dupRadius,
                    organicVariation: dupOrganic,
                    groupTogether: dupGroup,
                  })
                }
                className="w-full py-2 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-40 border border-amber-400/50 text-amber-200 font-semibold text-xs whitespace-nowrap transition-colors"
              >
                Gandakan {dupPattern === 'grid' ? `${dupRows * dupCols} Objek (${dupRows}×${dupCols})` : `${dupCount} Objek`} Sekarang
              </button>
            </section>

            {/* 5. Smart Layout & Auto-Ground */}
            <section className="space-y-2 pt-3 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-100">Tata Rapi Otomatis</h3>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span>Jarak</span>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    step={0.2}
                    value={layoutSpacing}
                    onChange={(e) => setLayoutSpacing(Math.max(1, Number(e.target.value) || 2.4))}
                    className="w-14 px-1.5 py-0.5 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-200 tabular-nums"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={stageNodes.length === 0}
                  onClick={() =>
                    onApplySmartLayout('row_x', layoutSpacing, selectedIds.length > 1 ? selectedIds : undefined)
                  }
                  className="py-1.5 px-2.5 rounded bg-[#1a202e] hover:bg-[#242c3f] disabled:opacity-40 border border-white/10 text-[11px] text-slate-200 whitespace-nowrap"
                >
                  Sejajar Baris
                </button>
                <button
                  type="button"
                  disabled={stageNodes.length === 0}
                  onClick={() =>
                    onApplySmartLayout('staircase', layoutSpacing, selectedIds.length > 1 ? selectedIds : undefined)
                  }
                  className="py-1.5 px-2.5 rounded bg-[#1a202e] hover:bg-[#242c3f] disabled:opacity-40 border border-white/10 text-[11px] text-slate-200 whitespace-nowrap"
                >
                  Tangga Berundak
                </button>
                <button
                  type="button"
                  disabled={stageNodes.length === 0}
                  onClick={() =>
                    onApplySmartLayout('arc_circle', layoutSpacing, selectedIds.length > 1 ? selectedIds : undefined)
                  }
                  className="py-1.5 px-2.5 rounded bg-[#1a202e] hover:bg-[#242c3f] disabled:opacity-40 border border-white/10 text-[11px] text-slate-200 whitespace-nowrap"
                >
                  Melingkar Depan
                </button>
                <button
                  type="button"
                  disabled={stageNodes.length === 0}
                  onClick={() =>
                    onApplySmartLayout('grid_2col', layoutSpacing, selectedIds.length > 1 ? selectedIds : undefined)
                  }
                  className="py-1.5 px-2.5 rounded bg-[#1a202e] hover:bg-[#242c3f] disabled:opacity-40 border border-white/10 text-[11px] text-slate-200 whitespace-nowrap"
                >
                  Grid 2 Kolom
                </button>
                <button
                  type="button"
                  disabled={stageNodes.length === 0}
                  onClick={() =>
                    onApplySmartLayout('ground_floor', layoutSpacing, selectedIds.length > 1 ? selectedIds : undefined)
                  }
                  className="col-span-2 py-1.5 px-2.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 border border-emerald-500/40 text-[11px] text-emerald-200 font-medium whitespace-nowrap"
                >
                  Tempelkan Semua Presisi ke Lantai (Y = 0)
                </button>
              </div>
            </section>
          </>
        )}

        {tab === 'svg' && (
          <>
            {/* Shared SVG Extrude Options */}
            <div className="flex items-center gap-3 text-[11px] text-slate-300 bg-[#0d1017] border border-white/10 rounded-lg px-3 py-2">
              <label className="flex items-center gap-1.5 whitespace-nowrap">
                <span>Tebal</span>
                <input
                  type="number"
                  min={0.05}
                  max={1.2}
                  step={0.05}
                  value={svgDepth}
                  onChange={(e) => setSvgDepth(Math.max(0.05, Number(e.target.value) || 0.24))}
                  className="w-14 px-1.5 py-0.5 rounded bg-[#151a24] border border-white/10 font-mono tabular-nums"
                />
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={svgBevel}
                  onChange={(e) => setSvgBevel(e.target.checked)}
                  className="accent-amber-500"
                />
                <span>Bevel Halus</span>
              </label>
              <label className="flex items-center gap-1.5 ml-auto whitespace-nowrap">
                <span>Warna</span>
                <input
                  type="color"
                  value={svgOverrideColor || '#f59e0b'}
                  onChange={(e) => setSvgOverrideColor(e.target.value)}
                  className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                />
                {svgOverrideColor && (
                  <button
                    type="button"
                    onClick={() => setSvgOverrideColor('')}
                    className="text-[10px] text-slate-400 hover:text-white"
                  >
                    Asli
                  </button>
                )}
              </label>
            </div>

            {/* Section 1: Online Free SVG Search + Storytelling SVGs */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-100 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-sky-400" />
                  <span>Cari Ikon SVG Tematik Online</span>
                </h3>
                <span className="text-[10px] text-slate-400">Gratis · Tanpa AI</span>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={onlineSvgQuery}
                    onChange={(e) => setOnlineSvgQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSearchOnlineSvgs();
                    }}
                    placeholder="Ketik topik: padi, traktor, dokter, rumah..."
                    aria-label="Cari ikon SVG online"
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-[#0d1017] border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <button
                  type="button"
                  disabled={onlineSvgLoading}
                  onClick={() => void handleSearchOnlineSvgs()}
                  className="px-3 py-1.5 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-xs whitespace-nowrap"
                >
                  {onlineSvgLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Cari'}
                </button>
              </div>

              <div className="flex flex-wrap gap-1">
                {QUICK_SVG_TOPICS.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => void handleSearchOnlineSvgs(topic)}
                    className="px-2 py-0.5 rounded bg-[#0d1017] hover:bg-[#1a202c] border border-white/10 text-[10px] text-slate-300 whitespace-nowrap"
                  >
                    {topic}
                  </button>
                ))}
              </div>

              {onlineSvgNote && (
                <p className="text-[11px] text-slate-400">{onlineSvgNote}</p>
              )}

              {onlineSvgResults.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-medium text-sky-300">
                    Hasil Online (Klik untuk jadikan 3D):
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {onlineSvgResults.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          onSpawnSvgIcon3D({
                            name: item.title,
                            svgMarkup: item.svgMarkup,
                            depth: svgDepth,
                            bevel: svgBevel,
                            overrideColor: svgOverrideColor || undefined,
                          })
                        }
                        className="flex items-center gap-2 p-2 rounded-lg bg-[#0d1017] hover:bg-[#1a202c] border border-sky-500/30 hover:border-sky-400 text-left transition-colors"
                      >
                        <span
                          className="w-7 h-7 rounded bg-slate-900/90 flex items-center justify-center shrink-0 p-1 overflow-hidden [&>svg]:w-5 [&>svg]:h-5"
                          dangerouslySetInnerHTML={{ __html: item.svgMarkup }}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-100 truncate">
                            {item.title}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{item.prefix}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Built-in Storytelling SVG Icons (always available offline) */}
              <div className="space-y-1.5 pt-1">
                <div className="text-[10px] font-medium text-slate-400">
                  Ikon Cerita & Pertanian Siap Pakai ({filteredLocalStorySvgs.length}):
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {filteredLocalStorySvgs.map((ic) => (
                    <button
                      key={ic.id}
                      type="button"
                      onClick={() =>
                        onSpawnSvgIcon3D({
                          name: ic.label,
                          svgMarkup: ic.svg,
                          depth: svgDepth,
                          bevel: svgBevel,
                          overrideColor: svgOverrideColor || undefined,
                        })
                      }
                      className="flex items-center gap-2 p-2 rounded-lg bg-[#0d1017] hover:bg-[#1a202c] border border-white/10 hover:border-amber-500/50 text-left transition-colors"
                    >
                      <span
                        className="w-7 h-7 rounded bg-slate-900 flex items-center justify-center shrink-0 p-1 [&>svg]:w-5 [&>svg]:h-5"
                        dangerouslySetInnerHTML={{ __html: ic.svg }}
                      />
                      <span className="text-[11px] font-medium text-slate-200 truncate">
                        {ic.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Section 2: 16 Built-in Business/Tech Vector Icons */}
            <section className="space-y-2 pt-3 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-100">Ikon Bisnis & Teknologi</h3>
                <select
                  aria-label="Filter kategori ikon"
                  value={iconCategory}
                  onChange={(e) =>
                    setIconCategory(e.target.value as 'all' | ExplainerSvgIconDef['category'])
                  }
                  className="px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-200"
                >
                  <option value="all">Semua ({EXPLAINER_SVG_ICONS.length})</option>
                  <option value="bisnis">Bisnis</option>
                  <option value="teknologi">Teknologi</option>
                  <option value="edukasi">Edukasi</option>
                  <option value="peta">Peta & Media</option>
                </select>
              </div>
              <input
                type="text"
                value={iconQuery}
                onChange={(e) => setIconQuery(e.target.value)}
                placeholder="Filter ikon bisnis/teknologi..."
                className="w-full px-2.5 py-1 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-100 placeholder:text-slate-500"
              />
              <div className="grid grid-cols-2 gap-1.5">
                {filteredIcons.map((ic) => (
                  <button
                    key={ic.id}
                    type="button"
                    onClick={() =>
                      onSpawnSvgIcon3D({
                        name: ic.label,
                        svgMarkup: ic.svg,
                        depth: svgDepth,
                        bevel: svgBevel,
                        overrideColor: svgOverrideColor || undefined,
                      })
                    }
                    className="flex items-center gap-2 p-2 rounded-lg bg-[#0d1017] hover:bg-[#1a202c] border border-white/10 hover:border-amber-500/50 text-left transition-colors"
                  >
                    <span
                      className="w-7 h-7 rounded bg-slate-900 flex items-center justify-center shrink-0 p-1 [&>svg]:w-5 [&>svg]:h-5"
                      dangerouslySetInnerHTML={{ __html: ic.svg }}
                    />
                    <span className="text-[11px] font-medium text-slate-200 truncate">
                      {ic.label}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Section 3: Custom SVG Upload / Paste */}
            <section className="space-y-2 pt-3 border-t border-white/10">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-100">Tempel atau Unggah File SVG Sendiri</h3>
                <button
                  type="button"
                  onClick={() => svgFileRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-200 whitespace-nowrap"
                >
                  <Upload className="w-3 h-3" />
                  Pilih .svg
                </button>
                <input
                  ref={svgFileRef}
                  type="file"
                  accept=".svg,image/svg+xml"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const text = await file.text();
                    setCustomSvgName(file.name.replace(/\.svg$/i, '') || 'SVG Kustom');
                    setCustomSvgCode(text);
                    e.target.value = '';
                  }}
                />
              </div>
              <input
                type="text"
                value={customSvgName}
                onChange={(e) => setCustomSvgName(e.target.value)}
                placeholder="Nama objek 3D..."
                className="w-full px-2.5 py-1.5 rounded-md bg-[#0d1017] border border-white/10 text-xs text-slate-100"
              />
              <textarea
                rows={3}
                value={customSvgCode}
                onChange={(e) => setCustomSvgCode(e.target.value)}
                placeholder='<svg viewBox="0 0 24 24"><path fill="#f59e0b" d="M12 2 L22 20 L2 20 Z"/></svg>'
                className="w-full px-2.5 py-1.5 rounded-md bg-[#0d1017] border border-white/10 text-[11px] font-mono text-slate-200 placeholder:text-slate-500"
              />
              <button
                type="button"
                disabled={!customSvgCode.trim()}
                onClick={() =>
                  onSpawnSvgIcon3D({
                    name: customSvgName.trim() || 'Ikon SVG Kustom',
                    svgMarkup: customSvgCode,
                    depth: svgDepth,
                    bevel: svgBevel,
                    overrideColor: svgOverrideColor || undefined,
                  })
                }
                className="w-full py-1.5 px-3 rounded-md bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 border border-sky-400/40 text-sky-200 font-medium text-xs transition-colors"
              >
                Bangun Objek 3D dari SVG
              </button>
            </section>
          </>
        )}

        {tab === 'motion' && (
          <>
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-100">
                  Animasi Instan di Playhead ({currentTime.toFixed(2)}s)
                </h3>
                <label className="flex items-center gap-1 text-[11px] text-slate-400">
                  <span>Durasi</span>
                  <input
                    type="number"
                    min={0.35}
                    max={3}
                    step={0.1}
                    value={motionDur}
                    onChange={(e) => setMotionDur(Math.max(0.35, Number(e.target.value) || 0.75))}
                    className="w-16 px-1.5 py-0.5 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-200 tabular-nums"
                  />
                </label>
              </div>

              <p className="text-[11px] text-slate-400">
                Objek terpilih:{' '}
                <span className="text-amber-300 font-medium">
                  {selectedNode ? selectedNode.name : 'Belum ada objek dipilih'}
                </span>
              </p>

              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'pop_in_elastic' as const, label: 'Pop-In Elastic' },
                  { id: 'pop_out_shrink' as const, label: 'Pop-Out Hilang' },
                  { id: 'slide_in_left' as const, label: 'Slide Dari Kiri' },
                  { id: 'slide_in_right' as const, label: 'Slide Dari Kanan' },
                  { id: 'drop_squash' as const, label: 'Jatuh & Squash' },
                  { id: 'pulse_highlight' as const, label: 'Sorot Pulse Glow' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!selectedNode}
                    onClick={() =>
                      selectedNode && onApplyMotionAtPlayhead(selectedNode.id, m.id, currentTime, motionDur)
                    }
                    className="py-2 px-2.5 rounded-lg bg-[#0d1017] hover:bg-[#1a202c] disabled:opacity-40 border border-white/10 hover:border-amber-500/50 text-[11px] font-medium text-slate-200 whitespace-nowrap transition-colors"
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Koreografi Lintasan Otomatis (Orang Berjalan, Truk Belok, Pesawat & Heli Terbang) */}
            <section className="space-y-2.5 pt-3 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-100">Koreografi Jalan, Belok &amp; Terbang</h3>
                <span className="text-[10px] text-sky-300 whitespace-nowrap">Tanpa AI</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'walk_a_to_b' as const, label: 'Orang Jalan (A → B)', dur: 4.0 },
                  { id: 'drive_turn_curve' as const, label: 'Truk / Mobil Belok', dur: 4.5 },
                  { id: 'fly_passby' as const, label: 'Pesawat / Heli Melintas', dur: 4.5 },
                  { id: 'fly_orbit' as const, label: 'Terbang Melingkar', dur: 5.5 },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={!selectedNode}
                    onClick={() =>
                      selectedNode &&
                      onApplyMotionAtPlayhead(selectedNode.id, c.id, currentTime, Math.max(c.dur, motionDur))
                    }
                    className="py-2 px-2.5 rounded-lg bg-[#0d1017] hover:bg-[#1a202c] disabled:opacity-40 border border-sky-500/30 hover:border-sky-400 text-[11px] font-medium text-sky-100 whitespace-nowrap transition-colors"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              {selectedNode && selectedNode.kind !== 'camera' && onUpdateNodeMotionFlags && (
                <div className="grid grid-cols-3 gap-1.5 text-[10px] text-slate-300 bg-[#0d1017] border border-white/10 rounded-lg p-2">
                  <label className="flex items-center gap-1 cursor-pointer truncate">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedNode.smoothPath)}
                      onChange={(e) =>
                        onUpdateNodeMotionFlags(selectedNode.id, { smoothPath: e.target.checked })
                      }
                      className="accent-amber-500"
                    />
                    <span className="truncate">Lengkung</span>
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer truncate">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedNode.autoOrientPath)}
                      onChange={(e) =>
                        onUpdateNodeMotionFlags(selectedNode.id, { autoOrientPath: e.target.checked })
                      }
                      className="accent-sky-500"
                    />
                    <span className="truncate">Ikut Arah</span>
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer truncate">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedNode.autoBank)}
                      onChange={(e) =>
                        onUpdateNodeMotionFlags(selectedNode.id, { autoBank: e.target.checked })
                      }
                      className="accent-sky-500"
                    />
                    <span className="truncate">Miring</span>
                  </label>
                </div>
              )}

              {onUpdateEffectsConfig && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span className="font-medium">Efek Bencana, Ledakan &amp; Cuaca</span>
                    {(effectsConfig?.cameraShake ?? 0) > 0 || (effectsConfig?.particlePreset && effectsConfig.particlePreset !== 'none') ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateEffectsConfig({ particlePreset: 'none', cameraShake: 0 })
                        }
                        className="text-[10px] text-slate-400 hover:text-white"
                      >
                        Matikan Efek
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateEffectsConfig({
                          cameraShake: (effectsConfig?.cameraShake ?? 0) > 0.1 ? 0 : 0.45,
                          cameraShakeSpeed: 9,
                        })
                      }
                      className={`py-1.5 px-1.5 rounded text-[10px] font-medium border whitespace-nowrap ${
                        (effectsConfig?.cameraShake ?? 0) > 0.1
                          ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                          : 'bg-[#0d1017] border-white/10 text-slate-300'
                      }`}
                    >
                      Getar Gempa
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateEffectsConfig({
                          particlePreset:
                            effectsConfig?.particlePreset === 'sparks' ? 'none' : 'sparks',
                          particleIntensity: 1.4,
                        })
                      }
                      className={`py-1.5 px-1.5 rounded text-[10px] font-medium border whitespace-nowrap ${
                        effectsConfig?.particlePreset === 'sparks'
                          ? 'bg-orange-500/25 border-orange-400 text-orange-200'
                          : 'bg-[#0d1017] border-white/10 text-slate-300'
                      }`}
                    >
                      Bara Api
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateEffectsConfig({
                          particlePreset:
                            effectsConfig?.particlePreset === 'smoke' ? 'none' : 'smoke',
                          particleIntensity: 1.4,
                        })
                      }
                      className={`py-1.5 px-1.5 rounded text-[10px] font-medium border whitespace-nowrap ${
                        effectsConfig?.particlePreset === 'smoke'
                          ? 'bg-slate-500/35 border-slate-300 text-slate-100'
                          : 'bg-[#0d1017] border-white/10 text-slate-300'
                      }`}
                    >
                      Asap Tebal
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateEffectsConfig({
                          particlePreset:
                            effectsConfig?.particlePreset === 'rain' ? 'none' : 'rain',
                          particleIntensity: 1.3,
                        })
                      }
                      className={`py-1.5 px-1.5 rounded text-[10px] font-medium border whitespace-nowrap ${
                        effectsConfig?.particlePreset === 'rain'
                          ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                          : 'bg-[#0d1017] border-white/10 text-slate-300'
                      }`}
                    >
                      Hujan
                    </button>
                  </div>
                </div>
              )}
            </section>

            <section className="space-y-2.5 pt-3 border-t border-white/10">
              <h3 className="font-semibold text-slate-100">Muncul Berurutan (Stagger)</h3>
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Gaya</span>
                  <select
                    value={staggerPreset}
                    onChange={(e) => setStaggerPreset(e.target.value as MotionPresetId)}
                    className="w-full px-1.5 py-1 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-200"
                  >
                    <option value="pop_in_elastic">Pop-In Elastic</option>
                    <option value="slide_in_left">Slide Kiri</option>
                    <option value="slide_in_right">Slide Kanan</option>
                    <option value="drop_squash">Jatuh Squash</option>
                    <option value="pulse_highlight">Sorot Pulse</option>
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Mulai (dtk)</span>
                  <input
                    type="number"
                    min={0}
                    max={duration}
                    step={0.1}
                    value={staggerStart}
                    onChange={(e) => setStaggerStart(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-200 tabular-nums"
                  />
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Jeda (dtk)</span>
                  <input
                    type="number"
                    min={0.1}
                    max={3}
                    step={0.05}
                    value={staggerStep}
                    onChange={(e) => setStaggerStep(Math.max(0.1, Number(e.target.value) || 0.35))}
                    className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-200 tabular-nums"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={stageNodes.length === 0}
                onClick={() => {
                  const targets =
                    selectedIds.length > 1 ? selectedIds : stageNodes.map((n) => n.id);
                  onApplyStaggerEntrance(
                    targets,
                    staggerPreset,
                    staggerStart,
                    staggerStep,
                    motionDur
                  );
                }}
                className="w-full py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-semibold text-xs whitespace-nowrap transition-colors"
              >
                Animasikan {selectedIds.length > 1 ? `${selectedIds.length} Objek Terpilih` : `Semua (${stageNodes.length}) Objek`} Berurutan
              </button>
            </section>

            <section className="space-y-2.5 pt-3 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-100">Auto-Kamera Fokus Berurutan</h3>
                {subtitles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const stops = cameraOrderIds.map((nodeId, idx) => {
                        const cue = subtitles[idx];
                        if (cue) {
                          return {
                            nodeId,
                            startTime: cue.startTime,
                            holdDuration: Math.max(0.8, cue.endTime - cue.startTime),
                          };
                        }
                        return {
                          nodeId,
                          startTime: Number((idx * camHoldDur).toFixed(2)),
                          holdDuration: camHoldDur,
                        };
                      });
                      onApplyAutoCameraFocus(stops, camFov);
                    }}
                    className="px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-[10px] text-sky-200 whitespace-nowrap"
                  >
                    Ikuti Subtitle ({subtitles.length})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Durasi Fokus/Objek</span>
                  <input
                    type="number"
                    min={0.8}
                    max={10}
                    step={0.2}
                    value={camHoldDur}
                    onChange={(e) => setCamHoldDur(Math.max(0.8, Number(e.target.value) || 2.5))}
                    className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-200 tabular-nums"
                  />
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>FOV Lensa</span>
                  <input
                    type="number"
                    min={25}
                    max={75}
                    step={1}
                    value={camFov}
                    onChange={(e) => setCamFov(Math.max(25, Math.min(75, Number(e.target.value) || 44)))}
                    className="w-full px-2 py-1 rounded bg-[#0d1017] border border-white/10 font-mono text-slate-200 tabular-nums"
                  />
                </label>
              </div>

              {cameraOrderIds.length === 0 ? (
                <p className="text-[11px] text-slate-500 py-2">
                  Tambahkan minimal 1 objek ke panggung untuk membuat jalur kamera otomatis.
                </p>
              ) : (
                <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                  {cameraOrderIds.map((id, idx) => {
                    const nd = stageNodes.find((n) => n.id === id);
                    if (!nd) return null;
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#0d1017] border border-white/10"
                      >
                        <span className="text-[11px] text-slate-200 truncate">
                          {idx + 1}. {nd.name}
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveCamOrder(idx, -1)}
                            aria-label={`Naikkan urutan ${nd.name}`}
                            className="p-1 rounded hover:bg-white/10 disabled:opacity-30 text-slate-300"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === cameraOrderIds.length - 1}
                            onClick={() => moveCamOrder(idx, 1)}
                            aria-label={`Turunkan urutan ${nd.name}`}
                            className="p-1 rounded hover:bg-white/10 disabled:opacity-30 text-slate-300"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                disabled={cameraOrderIds.length === 0}
                onClick={() => {
                  const stops = cameraOrderIds.map((nodeId, idx) => ({
                    nodeId,
                    startTime: Number((idx * camHoldDur).toFixed(2)),
                    holdDuration: camHoldDur,
                  }));
                  onApplyAutoCameraFocus(stops, camFov);
                }}
                className="w-full py-2 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-xs whitespace-nowrap transition-colors"
              >
                Buat Jalur Kamera Fokus Otomatis
              </button>
            </section>
          </>
        )}

        {tab === 'script' && (
          <section className="space-y-3">
            {/* Mode Switcher: Multi-Scene Storytelling vs 1 Timeline */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0d1017] border border-white/10">
              <button
                type="button"
                onClick={() => setScriptMode('storyboard')}
                className={`py-1.5 px-2 rounded text-[11px] font-medium whitespace-nowrap ${
                  scriptMode === 'storyboard'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Multi-Scene Storyboard
              </button>
              <button
                type="button"
                onClick={() => setScriptMode('timeline')}
                className={`py-1.5 px-2 rounded text-[11px] font-medium whitespace-nowrap ${
                  scriptMode === 'timeline'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                1 Timeline Tunggal
              </button>
            </div>

            {scriptMode === 'storyboard' ? (
              <>
                <div>
                  <h3 className="font-semibold text-slate-100">
                    Naskah Cerita → Storyboard Multi-Scene (Tanpa AI)
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Pisahkan setiap babak dengan baris kosong (atau awali dengan{' '}
                    <span className="font-mono text-slate-300">Babak 1: Judul</span>). Aplikasi membagi babak, durasi, subtitle, dan latar sawah/alam/kota secara otomatis.
                  </p>
                </div>

                <input
                  type="text"
                  value={storyboardTitle}
                  onChange={(e) => setStoryboardTitle(e.target.value)}
                  placeholder="Judul proyek storytelling..."
                  aria-label="Judul proyek storyboard"
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#0d1017] border border-white/10 text-xs text-slate-100"
                />

                <textarea
                  rows={7}
                  value={storyboardScript}
                  onChange={(e) => setStoryboardScript(e.target.value)}
                  aria-label="Naskah cerita multi-babak"
                  className="w-full p-2.5 rounded-lg bg-[#0d1017] border border-white/10 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-amber-500"
                />

                <div className="p-2.5 rounded-lg bg-[#0d1017] border border-white/10 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">Terdeteksi otomatis:</span>
                    <span className="text-amber-300 font-semibold tabular-nums">
                      {previewStoryDrafts.length} babak scene
                    </span>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={populateStarterStage}
                      onChange={(e) => setPopulateStarterStage(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>Siapkan latar diorama & kamera awal di tiap babak</span>
                  </label>
                </div>
              </>
            ) : (
              <>
                <div>
                  <h3 className="font-semibold text-slate-100">
                    Naskah Explainer → 1 Timeline (Tanpa AI)
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Tulis 1 kalimat per baris untuk membagi subtitle, animasi masuk objek, dan arah kamera pada scene aktif.
                  </p>
                </div>

                <textarea
                  rows={5}
                  value={scriptText}
                  onChange={(e) => setScriptText(e.target.value)}
                  aria-label="Naskah video explainer per baris"
                  className="w-full p-2.5 rounded-lg bg-[#0d1017] border border-white/10 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-amber-500"
                />

                <div className="space-y-2 p-2.5 rounded-lg bg-[#0d1017] border border-white/10 text-[11px]">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={syncObjectsEntrance}
                      onChange={(e) => setSyncObjectsEntrance(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>Munculkan {stageNodes.length} objek panggung tepat di setiap baris</span>
                  </label>
                  {syncObjectsEntrance && (
                    <div className="pl-5 flex items-center gap-2">
                      <span className="text-slate-400">Gaya masuk:</span>
                      <select
                        aria-label="Gaya animasi masuk objek"
                        value={scriptEntrancePreset}
                        onChange={(e) => setScriptEntrancePreset(e.target.value as MotionPresetId)}
                        className="px-2 py-1 rounded bg-[#151a24] border border-white/10 text-[11px] text-slate-200"
                      >
                        <option value="pop_in_elastic">Pop-In Elastic</option>
                        <option value="slide_in_left">Slide Dari Kiri</option>
                        <option value="drop_squash">Jatuh & Squash</option>
                        <option value="pulse_highlight">Sorot Pulse</option>
                      </select>
                    </div>
                  )}
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={syncAutoCamera}
                      onChange={(e) => setSyncAutoCamera(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>Arahkan Kamera Fokus otomatis mengikuti kalimat</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={animatePresenter}
                      onChange={(e) => setAnimatePresenter(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>Aktifkan gestur bicara & lip-sync karakter presenter (jika ada)</span>
                  </label>
                </div>
              </>
            )}

            {/* Shared Voiceover Mode */}
            <div className="p-2.5 rounded-lg bg-[#0d1017] border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 font-medium">Mode Suara Voiceover:</span>
                <span className="text-slate-400 tabular-nums">
                  {scriptMode === 'storyboard'
                    ? `${previewStoryDrafts.length} scene`
                    : `${previewCues.length} segmen`}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setAudioMode('offline_est')}
                  className={`py-1.5 px-2 rounded text-[11px] font-medium border whitespace-nowrap ${
                    audioMode === 'offline_est'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#151a24] border-white/10 text-slate-300'
                  }`}
                >
                  Offline (Estimasi Waktu)
                </button>
                <button
                  type="button"
                  onClick={() => setAudioMode('edge_tts')}
                  className={`py-1.5 px-2 rounded text-[11px] font-medium border whitespace-nowrap ${
                    audioMode === 'edge_tts'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#151a24] border-white/10 text-slate-300'
                  }`}
                >
                  Edge TTS Gratis (Suara)
                </button>
              </div>

              {audioMode === 'edge_tts' && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <select
                    aria-label="Pilih suara Edge TTS"
                    value={ttsVoice}
                    onChange={(e) => setTtsVoice(e.target.value)}
                    className="col-span-2 px-2 py-1 rounded bg-[#151a24] border border-white/10 text-[11px] text-slate-200"
                  >
                    {OFFLINE_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1 text-[11px] text-slate-300">
                    <span>Speed</span>
                    <input
                      type="number"
                      min={0.7}
                      max={1.5}
                      step={0.05}
                      value={ttsRate}
                      onChange={(e) =>
                        setTtsRate(Math.max(0.7, Math.min(1.5, Number(e.target.value) || 1.05)))
                      }
                      className="w-full px-1.5 py-1 rounded bg-[#151a24] border border-white/10 font-mono tabular-nums"
                    />
                  </label>
                </div>
              )}
            </div>

            {scriptError && (
              <div className="p-2 rounded bg-rose-500/15 border border-rose-500/40 text-rose-200 text-[11px]">
                {scriptError}
              </div>
            )}

            <button
              type="button"
              disabled={
                buildingScript ||
                (scriptMode === 'storyboard'
                  ? previewStoryDrafts.length === 0
                  : previewCues.length === 0)
              }
              onClick={
                scriptMode === 'storyboard'
                  ? handleBuildMultiSceneStoryboard
                  : handleBuildTimelineFromScript
              }
              className="w-full py-2.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              {buildingScript ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memproses Suara & Sinkronisasi...</span>
                </>
              ) : scriptMode === 'storyboard' ? (
                <>
                  <Clapperboard className="w-4 h-4" />
                  <span>Bangun Storyboard ({previewStoryDrafts.length} Babak Scene)</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>Bangun Timeline Explainer ({previewCues.length} Segmen)</span>
                </>
              )}
            </button>

            {storyboardCount > 0 && (
              <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-white/10">
                {onOpenStoryboardModal && (
                  <button
                    type="button"
                    onClick={onOpenStoryboardModal}
                    className="py-1.5 px-2 rounded bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-[11px] text-slate-200 whitespace-nowrap"
                  >
                    Scene ({storyboardCount})
                  </button>
                )}
                {onTogglePlayAllStoryboard && (
                  <button
                    type="button"
                    onClick={onTogglePlayAllStoryboard}
                    className={`py-1.5 px-2 rounded border text-[11px] font-medium whitespace-nowrap ${
                      isPlayingAllStoryboard
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#1a202e] hover:bg-[#242c3f] border-white/10 text-slate-200'
                    }`}
                  >
                    {isPlayingAllStoryboard ? 'Hentikan' : 'Putar Semua'}
                  </button>
                )}
                {onOpenExportVideo && (
                  <button
                    type="button"
                    onClick={onOpenExportVideo}
                    className="py-1.5 px-2 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[11px] text-emerald-200 font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <Film className="w-3 h-3" />
                    Export
                  </button>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  );
};
