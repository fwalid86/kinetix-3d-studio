import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  X,
  Volume2,
  VolumeX,
  Trash2,
  Upload,
  Loader2,
  Captions,
  Plus,
  Play,
  Square,
  AlertCircle,
  Music,
  Sparkles,
  Globe,
  Search,
  Link2,
} from 'lucide-react';
import {
  AudioClip,
  AudioTrackKind,
  SubtitleConfig,
  SubtitleCue,
  SubtitleStyleId,
  TtsProviderId,
} from '../types/studio';
import {
  DEFAULT_TTS_PROVIDERS,
  OnlineSfxResult,
  TTS_VOICES_BY_PROVIDER,
  TtsProviderInfo,
  autoGenerateSubtitleCues,
  decodeAudioDataUrl,
  fetchTtsProviders,
  generateTtsAudio,
  importAudioFromUrl,
  readFileAsDataUrl,
  searchOnlineSfx,
} from '../engine/audioSubtitleEngine';
import {
  BUILTIN_SFX_CATALOG,
  BuiltinSfxId,
  generateProceduralSfx,
} from '../engine/proceduralSfx';
import {
  BUNDLED_SFX_CATEGORIES,
  BundledSfxCategoryId,
  BundledSfxSpec,
  DEFAULT_BUNDLED_SFX_CATALOG,
  loadBundledSfxAsDataUrl,
} from '../engine/defaultSfxPack';

interface AudioSubtitlePanelProps {
  open: boolean;
  onClose: () => void;
  currentTime: number;
  duration: number;
  audioClips: AudioClip[];
  subtitles: SubtitleCue[];
  subtitleConfig: SubtitleConfig;
  onAddAudioClip: (clip: AudioClip, extendDurationIfNeeded?: boolean) => void;
  onUpdateAudioClip: (id: string, patch: Partial<AudioClip>) => void;
  onDeleteAudioClip: (id: string) => void;
  onAddSubtitles: (cues: SubtitleCue[]) => void;
  onUpdateSubtitle: (id: string, patch: Partial<SubtitleCue>) => void;
  onDeleteSubtitle: (id: string) => void;
  onClearSubtitles: () => void;
  onUpdateSubtitleConfig: (patch: Partial<SubtitleConfig>) => void;
  onSeek: (time: number) => void;
}

const STYLE_CHIPS = [
  'Antusias, cepat, dan menarik untuk video Reels/Shorts',
  'Jelas, tenang, dan profesional seperti narator dokumenter',
  'Dramatis, dalam, dan penuh ketegangan seperti cerita sejarah',
  'Ramah, santai, dan edukatif seperti guru modern',
];

function makeLocalId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export const AudioSubtitlePanel: React.FC<AudioSubtitlePanelProps> = ({
  open,
  onClose,
  currentTime,
  duration,
  audioClips,
  subtitles,
  subtitleConfig,
  onAddAudioClip,
  onUpdateAudioClip,
  onDeleteAudioClip,
  onAddSubtitles,
  onUpdateSubtitle,
  onDeleteSubtitle,
  onClearSubtitles,
  onUpdateSubtitleConfig,
  onSeek,
}) => {
  const [tab, setTab] = useState<'tts' | 'subtitles'>('tts');
  const [providers, setProviders] = useState<TtsProviderInfo[]>(DEFAULT_TTS_PROVIDERS);
  const [provider, setProvider] = useState<TtsProviderId>('edge_free');
  const [voice, setVoice] = useState<string>('id-ID-ArdiNeural');
  const [rate, setRate] = useState<number>(1.05);
  const [stylePrompt, setStylePrompt] = useState<string>(STYLE_CHIPS[0]);
  const [scriptText, setScriptText] = useState<string>('');
  const [startAtPlayhead, setStartAtPlayhead] = useState<boolean>(true);
  const [autoSubs, setAutoSubs] = useState<boolean>(true);
  const [autoExtendDur, setAutoExtendDur] = useState<boolean>(true);
  const [uploadKind, setUploadKind] = useState<AudioTrackKind>('bgm');
  const [generating, setGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [batchTtsStatus, setBatchTtsStatus] = useState<string | null>(null);

  const [bundledCategory, setBundledCategory] = useState<'all' | BundledSfxCategoryId>('all');
  const [bundledFilter, setBundledFilter] = useState<string>('');
  const [bundledBusyId, setBundledBusyId] = useState<string | null>(null);

  const [sfxQuery, setSfxQuery] = useState<string>('whoosh');
  const [sfxSearching, setSfxSearching] = useState<boolean>(false);
  const [sfxResults, setSfxResults] = useState<OnlineSfxResult[]>([]);
  const [sfxHasSearched, setSfxHasSearched] = useState<boolean>(false);
  const [sfxBusyId, setSfxBusyId] = useState<string | null>(null);
  const [audioUrlInput, setAudioUrlInput] = useState<string>('');
  const [importingUrl, setImportingUrl] = useState<boolean>(false);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const onlineAudioCacheRef = useRef<Map<string, { dataUrl: string; duration: number }>>(new Map());

  useEffect(() => {
    if (open) {
      fetchTtsProviders().then(setProviders);
    }
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
      setPreviewingId(null);
    };
  }, [open]);

  if (!open) return null;

  const currentProviderInfo = providers.find((p) => p.id === provider) ?? DEFAULT_TTS_PROVIDERS[0];
  const voiceList = TTS_VOICES_BY_PROVIDER[provider] ?? TTS_VOICES_BY_PROVIDER.edge_free;
  const isGemini = provider === 'gemini_lite' || provider === 'gemini_pro';

  const handleChangeProvider = (next: TtsProviderId) => {
    setProvider(next);
    setErrorMsg(null);
    const firstVoice = TTS_VOICES_BY_PROVIDER[next]?.[0]?.id;
    if (firstVoice) setVoice(firstVoice);
  };

  const handleGenerateTts = async () => {
    const clean = scriptText.trim();
    if (!clean || generating) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const result = await generateTtsAudio({
        provider,
        text: clean,
        voice,
        rate,
        style: isGemini ? stylePrompt : undefined,
      });
      const clipStart = startAtPlayhead ? Number(currentTime.toFixed(2)) : 0;
      const clip: AudioClip = {
        id: makeLocalId('vo'),
        name: `VO: ${clean.slice(0, 26)}${clean.length > 26 ? '…' : ''}`,
        kind: 'voiceover',
        dataUrl: result.dataUrl,
        startTime: clipStart,
        duration: result.duration,
        volume: 1.0,
        muted: false,
        provider,
        voiceName: result.voice,
        sourceText: clean,
      };
      onAddAudioClip(clip, autoExtendDur);

      if (autoSubs) {
        const cues = autoGenerateSubtitleCues(clean, clipStart, result.duration, makeLocalId, 4);
        if (cues.length > 0) {
          onAddSubtitles(cues);
          onUpdateSubtitleConfig({ enabled: true });
        }
      }
      setScriptText('');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat audio TTS.');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateBatchTtsFromSubtitles = async () => {
    if (generating || subtitles.length === 0) return;
    const validCues = [...subtitles]
      .filter((c) => c.text && c.text.trim().length > 0)
      .sort((a, b) => a.startTime - b.startTime);
    if (validCues.length === 0) return;

    setGenerating(true);
    setErrorMsg(null);
    let created = 0;
    try {
      for (let i = 0; i < validCues.length; i++) {
        const cue = validCues[i];
        setBatchTtsStatus(`TTS ${i + 1}/${validCues.length}...`);
        const res = await generateTtsAudio({
          provider,
          text: cue.text.trim(),
          voice,
          rate,
          style: isGemini ? stylePrompt : undefined,
        });
        const clip: AudioClip = {
          id: makeLocalId('vo'),
          name: `VO #${i + 1}: ${cue.text.trim().slice(0, 22)}${cue.text.trim().length > 22 ? '…' : ''}`,
          kind: 'voiceover',
          dataUrl: res.dataUrl,
          startTime: Number(Math.max(0, cue.startTime).toFixed(2)),
          duration: res.duration,
          volume: 1.0,
          muted: false,
          provider,
          voiceName: res.voice,
          sourceText: cue.text.trim(),
        };
        onAddAudioClip(clip, autoExtendDur);
        created += 1;
      }
      setBatchTtsStatus(`Selesai (${created} klip VO)`);
      window.setTimeout(() => setBatchTtsStatus(null), 3000);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? `Batch TTS berhenti (${created}/${validCues.length}): ${err.message}`
          : 'Gagal membuat batch TTS.'
      );
      setBatchTtsStatus(null);
    } finally {
      setGenerating(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const buf = await decodeAudioDataUrl(dataUrl);
      const clipStart = startAtPlayhead ? Number(currentTime.toFixed(2)) : 0;
      const clip: AudioClip = {
        id: makeLocalId('aud'),
        name: file.name.replace(/\.[^/.]+$/, '').slice(0, 32),
        kind: uploadKind,
        dataUrl,
        startTime: clipStart,
        duration: Number(buf.duration.toFixed(2)),
        volume: uploadKind === 'bgm' ? 0.35 : 1.0,
        muted: false,
        autoDuck: uploadKind === 'bgm' ? true : undefined,
        duckLevel: uploadKind === 'bgm' ? 0.22 : undefined,
        provider: 'upload',
      };
      onAddAudioClip(clip, uploadKind === 'voiceover' && autoExtendDur);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'File audio tidak dapat dibaca.');
    }
  };

  const handleAddBuiltinSfx = (sfxId: BuiltinSfxId) => {
    const sfx = generateProceduralSfx(sfxId);
    const clipStart = Number(Math.max(0, currentTime).toFixed(2));
    const clip: AudioClip = {
      id: makeLocalId('sfx'),
      name: sfx.name,
      kind: 'sfx',
      dataUrl: sfx.dataUrl,
      startTime: clipStart,
      duration: sfx.duration,
      volume: 0.85,
      muted: false,
      provider: 'sfx_builtin',
    };
    onAddAudioClip(clip, false);
    // Quick audible preview so creator hears the SFX immediately
    try {
      const audio = new Audio(sfx.dataUrl);
      audio.volume = 0.7;
      audio.play().catch(() => {});
    } catch {
      // ignore autoplay blocks
    }
  };

  const handlePreviewBundledSfx = async (spec: BundledSfxSpec) => {
    const previewKey = `bundled_${spec.id}`;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (previewingId === previewKey) {
      setPreviewingId(null);
      return;
    }
    setBundledBusyId(spec.id);
    setErrorMsg(null);
    try {
      const loaded = await loadBundledSfxAsDataUrl(spec);
      const audio = new Audio(loaded.dataUrl);
      audio.volume = 0.85;
      audio.onended = () => setPreviewingId(null);
      audio.onerror = () => setPreviewingId(null);
      previewAudioRef.current = audio;
      setPreviewingId(previewKey);
      await audio.play().catch(() => setPreviewingId(null));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memutar pratinjau SFX bawaan.');
    } finally {
      setBundledBusyId(null);
    }
  };

  const handleAddBundledSfx = async (spec: BundledSfxSpec) => {
    setBundledBusyId(spec.id);
    setErrorMsg(null);
    try {
      const loaded = await loadBundledSfxAsDataUrl(spec);
      const clipStart = startAtPlayhead ? Number(Math.max(0, currentTime).toFixed(2)) : 0;
      const clip: AudioClip = {
        id: makeLocalId('sfx'),
        name: `SFX: ${spec.label}`,
        kind: 'sfx',
        dataUrl: loaded.dataUrl,
        startTime: clipStart,
        duration: loaded.duration,
        volume: 0.9,
        muted: false,
        provider: 'sfx_bundled',
        sourceText: spec.license,
      };
      onAddAudioClip(clip, false);
      try {
        const audio = new Audio(loaded.dataUrl);
        audio.volume = 0.75;
        audio.play().catch(() => {});
      } catch {
        // ignore autoplay blocks
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan SFX bawaan.');
    } finally {
      setBundledBusyId(null);
    }
  };

  const togglePreviewClip = (clip: AudioClip) => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (previewingId === clip.id) {
      setPreviewingId(null);
      return;
    }
    const audio = new Audio(clip.dataUrl);
    audio.volume = Math.max(0, Math.min(1, clip.volume));
    audio.onended = () => setPreviewingId(null);
    audio.onerror = () => setPreviewingId(null);
    previewAudioRef.current = audio;
    setPreviewingId(clip.id);
    audio.play().catch(() => setPreviewingId(null));
  };

  const handleSearchOnlineSfx = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? sfxQuery).trim();
    if (!q || sfxSearching) return;
    if (overrideQuery !== undefined) setSfxQuery(overrideQuery);
    setSfxSearching(true);
    setErrorMsg(null);
    try {
      const items = await searchOnlineSfx(q);
      setSfxResults(items);
      setSfxHasSearched(true);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mencari efek suara online.');
    } finally {
      setSfxSearching(false);
    }
  };

  const resolveOnlineSfxCached = async (item: OnlineSfxResult) => {
    const cached = onlineAudioCacheRef.current.get(item.id);
    if (cached) return cached;
    const fetched = await importAudioFromUrl(item.url);
    const entry = { dataUrl: fetched.dataUrl, duration: fetched.duration };
    onlineAudioCacheRef.current.set(item.id, entry);
    return entry;
  };

  const handlePreviewOnlineSfx = async (item: OnlineSfxResult) => {
    const previewKey = `online_${item.id}`;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (previewingId === previewKey) {
      setPreviewingId(null);
      return;
    }
    setSfxBusyId(item.id);
    setErrorMsg(null);
    try {
      const entry = await resolveOnlineSfxCached(item);
      const audio = new Audio(entry.dataUrl);
      audio.volume = 0.85;
      audio.onended = () => setPreviewingId(null);
      audio.onerror = () => setPreviewingId(null);
      previewAudioRef.current = audio;
      setPreviewingId(previewKey);
      await audio.play().catch(() => setPreviewingId(null));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memutar pratinjau SFX.');
    } finally {
      setSfxBusyId(null);
    }
  };

  const handleAddOnlineSfx = async (item: OnlineSfxResult) => {
    setSfxBusyId(item.id);
    setErrorMsg(null);
    try {
      const entry = await resolveOnlineSfxCached(item);
      const clipStart = startAtPlayhead ? Number(Math.max(0, currentTime).toFixed(2)) : 0;
      const clip: AudioClip = {
        id: makeLocalId('sfx'),
        name: `SFX: ${item.title.slice(0, 28)}`,
        kind: 'sfx',
        dataUrl: entry.dataUrl,
        startTime: clipStart,
        duration: entry.duration,
        volume: 0.9,
        muted: false,
        provider: 'online_sfx',
        sourceText: item.license,
      };
      onAddAudioClip(clip, false);
      try {
        const audio = new Audio(entry.dataUrl);
        audio.volume = 0.75;
        audio.play().catch(() => {});
      } catch {
        // ignore autoplay blocks
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunduh SFX dari internet.');
    } finally {
      setSfxBusyId(null);
    }
  };

  const handleImportAudioUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = audioUrlInput.trim();
    if (!cleanUrl || importingUrl) return;
    setImportingUrl(true);
    setErrorMsg(null);
    try {
      const res = await importAudioFromUrl(cleanUrl);
      let label = 'Audio Internet';
      try {
        const parsed = new URL(cleanUrl);
        const seg = decodeURIComponent(parsed.pathname.split('/').pop() || '');
        const base = seg.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (base) label = base.slice(0, 32);
      } catch {
        // fallback name
      }
      const clipStart = startAtPlayhead ? Number(Math.max(0, currentTime).toFixed(2)) : 0;
      const clip: AudioClip = {
        id: makeLocalId('aud'),
        name: label,
        kind: uploadKind,
        dataUrl: res.dataUrl,
        startTime: clipStart,
        duration: res.duration,
        volume: uploadKind === 'bgm' ? 0.35 : 0.95,
        muted: false,
        autoDuck: uploadKind === 'bgm' ? true : undefined,
        duckLevel: uploadKind === 'bgm' ? 0.22 : undefined,
        provider: 'url_import',
      };
      onAddAudioClip(clip, uploadKind === 'voiceover' && autoExtendDur);
      setAudioUrlInput('');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengimpor audio dari URL.');
    } finally {
      setImportingUrl(false);
    }
  };

  return (
    <aside
      aria-label="Audio, Voiceover TTS & Subtitle"
      className="fixed top-[88px] right-4 bottom-4 w-[420px] max-w-[calc(100vw-2rem)] z-40 rounded-xl bg-[#12161f] border border-emerald-500/35 shadow-2xl flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-[#171c28] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
            <Mic className="w-4 h-4 text-emerald-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-slate-100 truncate">Voiceover TTS, Audio & Subtitle</h2>
            <p className="text-[10px] text-slate-400 truncate">
              {audioClips.length} track audio · {subtitles.length} subtitle · ikut ekspor video
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Tutup Panel Audio & Subtitle"
          className="p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-white shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-1 p-2 bg-[#141923] border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => setTab('tts')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            tab === 'tts'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          <Mic className="w-3.5 h-3.5" />
          Voiceover & Audio ({audioClips.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('subtitles')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            tab === 'subtitles'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          <Captions className="w-3.5 h-3.5" />
          Subtitle ({subtitles.length})
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs">
        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-red-950/80 border border-red-500/40 text-red-200 flex items-start gap-2 text-[11px]">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {tab === 'tts' ? (
          <>
            {/* TTS Generator Card */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Generator Voiceover AI (TTS)
                </span>
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                    currentProviderInfo.tier === 'free'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {currentProviderInfo.badge}
                </span>
              </div>

              {/* Provider Selector */}
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Provider TTS</label>
                <select
                  value={provider}
                  onChange={(e) => handleChangeProvider(e.target.value as TtsProviderId)}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0d1017] border border-white/10 text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                >
                  <optgroup label="Gratis Tanpa Batas Kuota">
                    {providers
                      .filter((p) => p.tier === 'free')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {p.badge}
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="AI Premium / Berbayar">
                    {providers
                      .filter((p) => p.tier === 'paid')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} {p.configured ? '✓ Siap' : '(Perlu Secret)'}
                        </option>
                      ))}
                  </optgroup>
                </select>
                <p className="text-[10px] text-slate-400">{currentProviderInfo.description}</p>
              </div>

              {/* Voice Selector */}
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Pilih Suara</label>
                <select
                  value={voice}
                  onChange={(e) => setVoice(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0d1017] border border-white/10 text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                >
                  {voiceList.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Speed (Edge / OpenAI) or Style Prompt (Gemini 3.8) */}
              {isGemini ? (
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Arahan Gaya Suara (Voice Direction)</label>
                  <input
                    type="text"
                    value={stylePrompt}
                    onChange={(e) => setStylePrompt(e.target.value)}
                    placeholder="Contoh: Antusias, jelas, cepat untuk Reels"
                    className="w-full px-2.5 py-1.5 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {['Reels Antusias', 'Dokumenter', 'Dramatis', 'Edukatif'].map((lbl, idx) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => setStylePrompt(STYLE_CHIPS[idx])}
                        className="px-1.5 py-0.5 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-[10px] text-slate-300"
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              ) : provider === 'edge_free' || provider === 'openai_paid' ? (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Kecepatan Bicara</span>
                    <span className="font-mono text-emerald-300">{rate.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.7"
                    max="1.45"
                    step="0.05"
                    value={rate}
                    onChange={(e) => setRate(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              ) : null}

              {/* Script Textarea */}
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Naskah Narasi</label>
                <textarea
                  rows={3}
                  value={scriptText}
                  onChange={(e) => setScriptText(e.target.value)}
                  placeholder="Contoh: Tahukah kamu? Roket membutuhkan kecepatan 28 ribu kilometer per jam untuk mencapai orbit bumi!"
                  className="w-full resize-none px-2.5 py-2 rounded bg-[#0d1017] border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Options */}
              <div className="space-y-1.5 text-[11px] text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSubs}
                    onChange={(e) => setAutoSubs(e.target.checked)}
                    className="rounded"
                  />
                  <span>Auto-buat Subtitle Reels/Shorts tersinkron</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={startAtPlayhead}
                    onChange={(e) => setStartAtPlayhead(e.target.checked)}
                    className="rounded"
                  />
                  <span>
                    Mulai di posisi playhead (<span className="font-mono text-amber-300">{currentTime.toFixed(1)}s</span>)
                  </span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoExtendDur}
                    onChange={(e) => setAutoExtendDur(e.target.checked)}
                    className="rounded"
                  />
                  <span>Perpanjang durasi timeline otomatis jika audio lebih panjang</span>
                </label>
              </div>

              <button
                type="button"
                disabled={generating || !scriptText.trim() || !currentProviderInfo.configured}
                onClick={handleGenerateTts}
                className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Membuat Voiceover...
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    Buat Voiceover TTS & Tambahkan
                  </>
                )}
              </button>
            </div>

            {/* Upload Local Audio (BGM / SFX / Voiceover) */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2">
              <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-sky-400" />
                Unggah Musik Latar / SFX / Rekaman
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={uploadKind}
                  onChange={(e) => setUploadKind(e.target.value as AudioTrackKind)}
                  className="px-2 py-1.5 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-200"
                >
                  <option value="bgm">Musik Latar (BGM)</option>
                  <option value="sfx">Efek Suara (SFX)</option>
                  <option value="voiceover">Rekaman Suara (VO)</option>
                </select>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 py-1.5 px-3 rounded bg-[#0d1017] hover:bg-white/10 border border-white/15 text-slate-200 font-medium text-[11px] flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5 text-sky-400" />
                  Pilih File MP3 / WAV
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleUploadFile}
                  className="hidden"
                />
              </div>
            </div>

            {/* Built-in Procedural SFX Library (1-click, offline WAV) */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  SFX Sintetis Cepat
                </span>
                <span className="text-[10px] font-mono text-amber-300">
                  @ {currentTime.toFixed(1)}s
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {BUILTIN_SFX_CATALOG.map((sfx) => (
                  <button
                    key={sfx.id}
                    type="button"
                    onClick={() => handleAddBuiltinSfx(sfx.id)}
                    title={`${sfx.description} (${sfx.duration.toFixed(2)}s)`}
                    className="px-2 py-1.5 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-left transition-colors"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: sfx.accent }}
                      />
                      <span className="text-[11px] font-semibold text-slate-100 truncate">
                        {sfx.label}
                      </span>
                    </div>
                    <div className="text-[9px] text-slate-400 truncate mt-0.5">
                      {sfx.description}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Curated Default Internet SFX Pack (Bundled in /public/sfx) */}
            {(() => {
              const qNorm = bundledFilter.trim().toLowerCase();
              const filteredBundled = DEFAULT_BUNDLED_SFX_CATALOG.filter((item) => {
                if (bundledCategory !== 'all' && item.category !== bundledCategory) return false;
                if (!qNorm) return true;
                return (
                  item.label.toLowerCase().includes(qNorm) ||
                  item.description.toLowerCase().includes(qNorm) ||
                  item.category.toLowerCase().includes(qNorm)
                );
              });
              return (
                <div className="p-3 rounded-lg bg-[#171c28] border border-amber-500/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-amber-300 flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5" />
                      Pustaka SFX Default ({DEFAULT_BUNDLED_SFX_CATALOG.length})
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-200">
                      Siap Pakai Offline
                    </span>
                  </div>

                  <div className="relative">
                    <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={bundledFilter}
                      onChange={(e) => setBundledFilter(e.target.value)}
                      placeholder="Filter SFX default (mis: laser, tepuk, hujan, ledakan)..."
                      className="w-full pl-6 pr-2 py-1.5 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setBundledCategory('all')}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                        bundledCategory === 'all'
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-[#0d1017] text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      Semua ({DEFAULT_BUNDLED_SFX_CATALOG.length})
                    </button>
                    {BUNDLED_SFX_CATEGORIES.map((cat) => {
                      const count = DEFAULT_BUNDLED_SFX_CATALOG.filter((s) => s.category === cat.id).length;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setBundledCategory(cat.id)}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                            bundledCategory === cat.id
                              ? 'bg-amber-500 text-slate-950 border-amber-400'
                              : 'bg-[#0d1017] text-slate-300 border-white/10 hover:border-white/25'
                          }`}
                        >
                          {cat.label} ({count})
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                    {filteredBundled.length === 0 ? (
                      <div className="p-2.5 rounded bg-[#0d1017] border border-white/5 text-[11px] text-slate-400 text-center">
                        Tidak ada SFX default yang cocok dengan filter tersebut.
                      </div>
                    ) : (
                      filteredBundled.map((spec) => {
                        const isBusy = bundledBusyId === spec.id;
                        const isPrev = previewingId === `bundled_${spec.id}`;
                        return (
                          <div
                            key={spec.id}
                            className="p-2 rounded bg-[#0d1017] border border-white/10 hover:border-amber-500/35 flex items-center justify-between gap-2 transition-colors"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: spec.accent }}
                                />
                                <span className="text-[11px] font-semibold text-slate-100 truncate">
                                  {spec.label}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 flex items-center gap-1.5 truncate mt-0.5">
                                <span className="font-mono text-amber-300">{spec.duration.toFixed(2)}s</span>
                                <span className="truncate">· {spec.description}</span>
                                <span className="text-slate-500 shrink-0">· {spec.license}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handlePreviewBundledSfx(spec)}
                                title="Putar Pratinjau"
                                className="p-1.5 rounded bg-white/5 hover:bg-white/15 disabled:opacity-40 text-slate-200"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : isPrev ? (
                                  <Square className="w-3 h-3 text-amber-400" />
                                ) : (
                                  <Play className="w-3 h-3 text-amber-300" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleAddBundledSfx(spec)}
                                className="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 disabled:opacity-40 border border-amber-400/40 text-amber-200 text-[10px] font-semibold flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" />
                                Pakai
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Online SFX Search & Direct Audio URL Import */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-sky-500/30 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sky-300 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" />
                  Efek Suara dari Internet
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300">
                  Gratis CC0 / Publik
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSearchOnlineSfx();
                }}
                className="flex gap-1.5"
              >
                <div className="relative flex-1">
                  <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={sfxQuery}
                    onChange={(e) => setSfxQuery(e.target.value)}
                    placeholder="Cari SFX (mis: applause, bell, laser, rain)..."
                    className="w-full pl-6 pr-2 py-1.5 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sfxSearching || !sfxQuery.trim()}
                  className="px-2.5 py-1.5 rounded bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-[11px] flex items-center gap-1 shrink-0"
                >
                  {sfxSearching ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
                  Cari
                </button>
              </form>

              <div className="flex flex-wrap gap-1">
                {['whoosh', 'bell', 'applause', 'laser', 'click', 'rain', 'camera', 'explosion'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    disabled={sfxSearching}
                    onClick={() => void handleSearchOnlineSfx(tag)}
                    className="px-1.5 py-0.5 rounded bg-[#0d1017] hover:bg-sky-500/15 border border-white/10 hover:border-sky-400/40 text-[10px] text-slate-300 capitalize transition-colors"
                  >
                    {tag}
                  </button>
                ))}
              </div>

              {sfxHasSearched && (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {sfxResults.length === 0 ? (
                    <div className="p-2.5 rounded bg-[#0d1017] border border-white/5 text-[11px] text-slate-400 text-center">
                      Tidak ditemukan efek suara untuk kata kunci tersebut. Coba kata kunci bahasa Inggris singkat.
                    </div>
                  ) : (
                    sfxResults.map((item) => {
                      const isBusy = sfxBusyId === item.id;
                      const isPrev = previewingId === `online_${item.id}`;
                      const sizeKb = Math.max(1, Math.round(item.size / 1024));
                      return (
                        <div
                          key={item.id}
                          className="p-2 rounded bg-[#0d1017] border border-white/10 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-medium text-slate-100 truncate" title={item.title}>
                              {item.title}
                            </div>
                            <div className="text-[10px] text-slate-400 flex items-center gap-1.5 truncate">
                              {item.duration > 0 && <span className="font-mono text-sky-300">{item.duration.toFixed(1)}s</span>}
                              <span>· {sizeKb} KB</span>
                              {item.license && <span className="truncate">· {item.license}</span>}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handlePreviewOnlineSfx(item)}
                              title="Putar Pratinjau"
                              className="p-1.5 rounded bg-white/5 hover:bg-white/15 disabled:opacity-40 text-slate-200"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : isPrev ? (
                                <Square className="w-3 h-3 text-amber-400" />
                              ) : (
                                <Play className="w-3 h-3 text-sky-300" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAddOnlineSfx(item)}
                              className="px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/35 disabled:opacity-40 border border-sky-400/40 text-sky-200 text-[10px] font-semibold flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              Pakai
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* Direct Audio URL Importer */}
              <form onSubmit={handleImportAudioUrl} className="pt-1.5 border-t border-white/10 space-y-1.5">
                <div className="text-[10px] text-slate-400">
                  Atau tempel URL file audio langsung (.mp3 / .wav / .ogg) sebagai{' '}
                  <span className="text-slate-200 font-medium uppercase">{uploadKind}</span>:
                </div>
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Link2 className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      value={audioUrlInput}
                      onChange={(e) => setAudioUrlInput(e.target.value)}
                      placeholder="https://.../suara.mp3"
                      className="w-full pl-6 pr-2 py-1 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={importingUrl || !audioUrlInput.trim()}
                    className="px-2.5 py-1 rounded bg-[#232a3b] hover:bg-[#2d364c] disabled:opacity-40 text-[11px] text-slate-100 border border-white/10 flex items-center gap-1 shrink-0"
                  >
                    {importingUrl ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Impor'}
                  </button>
                </div>
              </form>
            </div>

            {/* Active Audio Clips List */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-400">
                Track Audio Aktif ({audioClips.length})
              </div>
              {audioClips.length === 0 ? (
                <div className="p-4 rounded-lg bg-[#0d1017] border border-white/5 text-center text-[11px] text-slate-500">
                  Belum ada audio. Buat voiceover TTS di atas atau unggah musik latar.
                </div>
              ) : (
                audioClips.map((clip) => (
                  <div
                    key={clip.id}
                    className="p-2.5 rounded-lg bg-[#0d1017] border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => togglePreviewClip(clip)}
                          className="p-1 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 shrink-0"
                          title="Dengar pratinjau klip"
                        >
                          {previewingId === clip.id ? (
                            <Square className="w-3 h-3" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-100 truncate">
                            {clip.name}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {clip.kind.toUpperCase()} · {clip.duration.toFixed(1)}s
                            {clip.voiceName ? ` · ${clip.voiceName}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <select
                          value={clip.kind}
                          onChange={(e) => {
                            const nextKind = e.target.value as AudioTrackKind;
                            onUpdateAudioClip(clip.id, {
                              kind: nextKind,
                              autoDuck: nextKind === 'bgm' ? (clip.autoDuck ?? true) : undefined,
                              duckLevel: nextKind === 'bgm' ? (clip.duckLevel ?? 0.22) : undefined,
                            });
                          }}
                          title="Jenis track audio"
                          className="px-1 py-0.5 rounded bg-[#171c28] border border-white/10 text-[9px] font-mono text-slate-200 uppercase"
                        >
                          <option value="voiceover">VO</option>
                          <option value="bgm">BGM</option>
                          <option value="sfx">SFX</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => onUpdateAudioClip(clip.id, { muted: !clip.muted })}
                          title={clip.muted ? 'Bunyikan' : 'Bisukan'}
                          className={`p-1 rounded hover:bg-white/10 ${
                            clip.muted ? 'text-red-400' : 'text-slate-300'
                          }`}
                        >
                          {clip.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAudioClip(clip.id)}
                          title="Hapus klip audio"
                          className="p-1 rounded hover:bg-red-500/20 text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
                      <label className="flex items-center gap-1.5">
                        <span>Mulai (dtk):</span>
                        <input
                          type="number"
                          min={0}
                          max={Math.max(duration, 60)}
                          step={0.1}
                          value={clip.startTime}
                          onChange={(e) =>
                            onUpdateAudioClip(clip.id, {
                              startTime: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-16 px-1.5 py-0.5 rounded bg-[#171c28] border border-white/10 font-mono text-slate-100"
                        />
                      </label>
                      <label className="flex items-center gap-1.5">
                        <span>Vol:</span>
                        <input
                          type="range"
                          min={0}
                          max={1.5}
                          step={0.05}
                          value={clip.volume}
                          onChange={(e) =>
                            onUpdateAudioClip(clip.id, { volume: Number(e.target.value) })
                          }
                          className="flex-1"
                        />
                        <span className="font-mono w-7 text-right text-slate-200">
                          {Math.round(clip.volume * 100)}%
                        </span>
                      </label>
                    </div>

                    {clip.kind === 'bgm' && (
                      <div className="pt-1.5 border-t border-white/5 flex items-center justify-between gap-2 text-[10px]">
                        <label className="flex items-center gap-1.5 text-sky-300 cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={clip.autoDuck !== false}
                            onChange={(e) =>
                              onUpdateAudioClip(clip.id, { autoDuck: e.target.checked })
                            }
                            className="accent-sky-400"
                          />
                          <span>Auto-Duck VO</span>
                        </label>
                        {clip.autoDuck !== false && (
                          <div className="flex items-center gap-1.5 flex-1">
                            <input
                              type="range"
                              min={0.08}
                              max={0.75}
                              step={0.02}
                              value={clip.duckLevel ?? 0.22}
                              onChange={(e) =>
                                onUpdateAudioClip(clip.id, { duckLevel: Number(e.target.value) })
                              }
                              className="flex-1 accent-sky-400"
                            />
                            <span className="font-mono text-slate-300 w-7 text-right">
                              {Math.round((clip.duckLevel ?? 0.22) * 100)}%
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <>
            {/* Subtitle Style Config */}
            <div className="p-3 rounded-lg bg-[#171c28] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-amber-300">Gaya Subtitle Reels / Shorts</span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={subtitleConfig.enabled}
                    onChange={(e) => onUpdateSubtitleConfig({ enabled: e.target.checked })}
                  />
                  Aktif
                </label>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'karaoke_bold', label: 'Karaoke Bold' },
                    { id: 'box_modern', label: 'Box Modern' },
                    { id: 'classic_outline', label: 'Klasik Outline' },
                  ] as Array<{ id: SubtitleStyleId; label: string }>
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onUpdateSubtitleConfig({ style: st.id })}
                    className={`py-1.5 px-2 rounded text-[11px] font-medium border transition-colors ${
                      subtitleConfig.style === st.id
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#0d1017] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 text-[11px] text-slate-400">
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span>Ukuran</span>
                    <span className="font-mono text-slate-200">{subtitleConfig.fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={24}
                    max={68}
                    step={2}
                    value={subtitleConfig.fontSize}
                    onChange={(e) => onUpdateSubtitleConfig({ fontSize: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span>Posisi Y</span>
                    <span className="font-mono text-slate-200">{subtitleConfig.yPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={88}
                    step={1}
                    value={subtitleConfig.yPercent}
                    onChange={(e) => onUpdateSubtitleConfig({ yPercent: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <label className="flex items-center gap-2">
                  <span>Warna Teks</span>
                  <input
                    type="color"
                    value={subtitleConfig.textColor}
                    onChange={(e) => onUpdateSubtitleConfig({ textColor: e.target.value })}
                    className="w-7 h-5 rounded bg-transparent cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span>Sorotan Kata</span>
                  <input
                    type="color"
                    value={subtitleConfig.accentColor}
                    onChange={(e) => onUpdateSubtitleConfig({ accentColor: e.target.value })}
                    className="w-7 h-5 rounded bg-transparent cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Cue Actions */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const st = Number(currentTime.toFixed(2));
                    onAddSubtitles([
                      {
                        id: makeLocalId('sub'),
                        startTime: st,
                        endTime: Number(Math.min(Math.max(duration, st + 2), st + 2.2).toFixed(2)),
                        text: 'Teks subtitle baru',
                      },
                    ]);
                    onUpdateSubtitleConfig({ enabled: true });
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[11px] font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah di {currentTime.toFixed(1)}s
                </button>
                {subtitles.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearSubtitles}
                    className="text-[11px] text-red-400 hover:text-red-300 px-2 py-1"
                  >
                    Hapus Semua
                  </button>
                )}
              </div>
              {subtitles.length > 0 && (
                <button
                  type="button"
                  disabled={generating}
                  onClick={handleGenerateBatchTtsFromSubtitles}
                  title="Generate voiceover TTS otomatis untuk setiap baris subtitle dan tempatkan tepat di waktu mulainya"
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-50 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold transition-colors"
                >
                  <Mic className="w-3.5 h-3.5" />
                  {batchTtsStatus
                    ? batchTtsStatus
                    : `Buat Voiceover TTS dari Semua Subtitle (${subtitles.length})`}
                </button>
              )}
              {errorMsg && (
                <div className="p-2 rounded bg-red-500/15 border border-red-500/30 text-[10px] text-red-300">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Cue List */}
            <div className="space-y-1.5">
              {subtitles.length === 0 ? (
                <div className="p-4 rounded-lg bg-[#0d1017] border border-white/5 text-center text-[11px] text-slate-500">
                  Belum ada subtitle. Centang &ldquo;Auto-buat Subtitle&rdquo; saat membuat Voiceover TTS atau tambah manual.
                </div>
              ) : (
                subtitles.map((cue) => {
                  const isActive = currentTime >= cue.startTime && currentTime <= cue.endTime;
                  return (
                    <div
                      key={cue.id}
                      className={`p-2 rounded-lg border space-y-1.5 transition-colors ${
                        isActive
                          ? 'bg-amber-500/15 border-amber-400/60'
                          : 'bg-[#0d1017] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            value={cue.startTime}
                            onChange={(e) =>
                              onUpdateSubtitle(cue.id, {
                                startTime: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-14 px-1 py-0.5 rounded bg-[#171c28] border border-white/10 text-slate-200"
                          />
                          <span className="text-slate-500">→</span>
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            value={cue.endTime}
                            onChange={(e) =>
                              onUpdateSubtitle(cue.id, {
                                endTime: Math.max(cue.startTime + 0.1, Number(e.target.value) || 0.2),
                              })
                            }
                            className="w-14 px-1 py-0.5 rounded bg-[#171c28] border border-white/10 text-slate-200"
                          />
                          <button
                            type="button"
                            onClick={() => onSeek(cue.startTime)}
                            className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 text-amber-300"
                            title="Lompat playhead ke subtitle ini"
                          >
                            Lompat
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteSubtitle(cue.id)}
                          className="p-0.5 rounded hover:bg-red-500/20 text-red-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={cue.text}
                        onChange={(e) => onUpdateSubtitle(cue.id, { text: e.target.value })}
                        className="w-full px-2 py-1 rounded bg-[#171c28] border border-white/10 text-[11px] text-slate-100 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
