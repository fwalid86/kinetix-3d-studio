import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  X,
  Send,
  Trash2,
  Loader2,
  Wand2,
  AlertCircle,
  FilePlus2,
  PlusCircle,
  Code2,
  Zap,
  RotateCcw,
  Terminal,
  Search,
  ChevronUp,
  ChevronDown,
  Pencil,
  CornerDownLeft,
  Eye,
  Cpu,
  Compass,
  Globe,
  ExternalLink,
  Wrench,
  Package,
} from 'lucide-react';
import {
  AiActionScope,
  AiChatMessage,
  AiGenerationStyle,
  AiModelPreference,
  AiPromptHistoryEntry,
  AiSpecialtyMode,
} from '../types/aiDirector';
import {
  clearAiPromptHistory,
  formatAiModelLabel,
  loadAiPromptHistory,
  saveAiPromptHistoryEntry,
} from '../engine/aiDirectorClient';

interface AiDirectorModalProps {
  open: boolean;
  onClose: () => void;
  messages: AiChatMessage[];
  loading: boolean;
  actionScope: AiActionScope;
  onChangeActionScope: (scope: AiActionScope) => void;
  generationStyle: AiGenerationStyle;
  onChangeGenerationStyle: (style: AiGenerationStyle) => void;
  specialty?: AiSpecialtyMode;
  onChangeSpecialty?: (specialty: AiSpecialtyMode) => void;
  modelPreference?: AiModelPreference;
  onChangeModelPreference?: (pref: AiModelPreference) => void;
  onSendPrompt: (prompt: string, scopeOverride?: AiActionScope) => Promise<void>;
  onRetryMessage?: (
    messageId: string,
    prompt: string,
    scope?: AiActionScope,
    style?: AiGenerationStyle,
    nextAttempt?: number,
    modelPreferenceOverride?: AiModelPreference
  ) => Promise<void>;
  onClearHistory: () => void;
  sceneNodeCount: number;
  selectedNodeName: string | null;
  visualQaEnabled?: boolean;
  onToggleVisualQa?: () => void;
  planFirstEnabled?: boolean;
  onTogglePlanFirst?: () => void;
  searchRefEnabled?: boolean;
  onToggleSearchRef?: () => void;
  onlineGlbEnabled?: boolean;
  onToggleOnlineGlb?: () => void;
  onOpenGlbLibrary?: () => void;
  loadingPhase?: 'generating' | 'verifying';
  repairStatus?: string | null;
  onManualRepair?: (messageId: string, sourcePrompt: string, priorNotes?: string[]) => Promise<void>;
}

const QUICK_PROMPTS: Array<{ label: string; badge: string; scope: AiActionScope; prompt: string }> = [
  {
    label: 'Cari GLB Robot Online',
    badge: 'GLB CC0 Online',
    scope: 'new_project',
    prompt: 'Carikan model GLB robot gratis dari online lalu buat berjalan dan kamera mengikuti',
  },
  {
    label: 'Helikopter Lepas Landas',
    badge: 'Project Baru',
    scope: 'new_project',
    prompt: 'Helikopter merah lepas landas dari helipad saat senja dengan baling-baling berputar cepat dan kamera mengikuti',
  },
  {
    label: 'Mobil Melaju di Kota',
    badge: 'Project Baru',
    scope: 'new_project',
    prompt: 'Mobil balap melaju di jalan malam futuristik dengan roda berputar, lampu depan menyala, dan kamera tracking',
  },
  {
    label: 'Intro 2D Promo',
    badge: 'Project Baru',
    scope: 'new_project',
    prompt: 'Animasi 2D motion graphics intro modern bertuliskan "STUDIO KREATIF" dengan subjudul "Animasi & Desain 3D"',
  },
  {
    label: 'Tambah Robot Menyapa',
    badge: 'Di Project Ini',
    scope: 'current_project',
    prompt: 'Tambahkan robot kustom dengan tangan melambai pada engsel bahu dan mata menyala di dekat objek utama',
  },
  {
    label: 'Ubah ke Sunset Dramatis',
    badge: 'Di Project Ini',
    scope: 'current_project',
    prompt: 'Ubah pencahayaan menjadi sunset keemasan dramatis dengan 1 lampu sorot hangat ke arah objek utama',
  },
  {
    label: 'Lembah Bioma Prosedural',
    badge: 'Procedural 3D',
    scope: 'new_project',
    prompt: 'Buat diorama lembah terrain prosedural FBM lengkap dengan hutan pohon L-System dan batu kristal tersebar natural pakai scatterOn dan tinggi terrain.heightAt',
  },
  {
    label: 'Mesin Roda Gigi & Helix',
    badge: '3D Designer',
    scope: 'new_project',
    prompt: 'Desain mekanisme mesin steampunk presisi dengan 3 roda gigi saling bertautan, pegas helix krom, lengkung arch penyangga, dan material kontras PBR 60-30-10',
  },
  {
    label: 'Animasi 12 Prinsip Hidup',
    badge: 'Animator',
    scope: 'new_project',
    prompt: 'Buat animasi bola maskot melompat mengikuti jalur kurva mulus dengan squash-and-stretch volume terjaga, antisipasi, follow-through pegas, dan kamera tracking sinematik',
  },
];

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const lowerText = text.toLowerCase();
  const lowerQuery = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let matchIdx = lowerText.indexOf(lowerQuery, cursor);
  let key = 0;

  while (matchIdx !== -1) {
    if (matchIdx > cursor) {
      parts.push(text.slice(cursor, matchIdx));
    }
    parts.push(
      <mark
        key={`m-${key++}`}
        className="bg-amber-500/35 text-amber-200 rounded px-0.5 font-semibold"
      >
        {text.slice(matchIdx, matchIdx + q.length)}
      </mark>
    );
    cursor = matchIdx + q.length;
    matchIdx = lowerText.indexOf(lowerQuery, cursor);
  }
  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }
  return parts;
}

export const AiDirectorModal: React.FC<AiDirectorModalProps> = ({
  open,
  onClose,
  messages,
  loading,
  actionScope,
  onChangeActionScope,
  generationStyle,
  onChangeGenerationStyle,
  specialty = 'auto',
  onChangeSpecialty,
  modelPreference = 'auto',
  onChangeModelPreference,
  onSendPrompt,
  onRetryMessage,
  onClearHistory,
  sceneNodeCount,
  selectedNodeName,
  visualQaEnabled = true,
  onToggleVisualQa,
  planFirstEnabled = true,
  onTogglePlanFirst,
  searchRefEnabled = true,
  onToggleSearchRef,
  onlineGlbEnabled = true,
  onToggleOnlineGlb,
  onOpenGlbLibrary,
  loadingPhase = 'generating',
  repairStatus = null,
  onManualRepair,
}) => {
  const [input, setInput] = useState('');
  const [terminalHistory, setTerminalHistory] = useState<AiPromptHistoryEntry[]>(() =>
    loadAiPromptHistory()
  );
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [activeSearchFilter, setActiveSearchFilter] = useState('');
  const [historyMissHint, setHistoryMissHint] = useState<string | null>(null);
  const [historySearchOpen, setHistorySearchOpen] = useState(false);
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [paletteIndex, setPaletteIndex] = useState<number>(0);

  const draftInputRef = useRef('');
  const searchQueryRef = useRef('');
  const browsingHistoryRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const paletteInputRef = useRef<HTMLInputElement>(null);
  const paletteListRef = useRef<HTMLDivElement>(null);

  // Sync user messages from active conversation into persistent terminal history
  useEffect(() => {
    let latest = loadAiPromptHistory();
    let changed = false;
    for (const m of messages) {
      if (m.role !== 'user') continue;
      const clean = m.text.trim();
      if (!clean) continue;
      if (!latest.some((entry) => entry.text === clean)) {
        latest = saveAiPromptHistoryEntry(clean, actionScope, m.timestamp);
        changed = true;
      }
    }
    if (changed) {
      setTerminalHistory(latest);
    }
  }, [messages, actionScope]);

  const getFilteredHistory = (query: string): AiPromptHistoryEntry[] => {
    const q = query.trim().toLowerCase();
    if (!q) return terminalHistory;
    return terminalHistory.filter((entry) => entry.text.toLowerCase().includes(q));
  };

  const activeBrowsingMatches = useMemo(() => {
    const q = activeSearchFilter.trim().toLowerCase();
    if (!q) return terminalHistory;
    return terminalHistory.filter((entry) => entry.text.toLowerCase().includes(q));
  }, [terminalHistory, activeSearchFilter]);

  const paletteMatches = useMemo(() => {
    const q = historySearchQuery.trim().toLowerCase();
    if (!q) return terminalHistory;
    return terminalHistory.filter((entry) => entry.text.toLowerCase().includes(q));
  }, [terminalHistory, historySearchQuery]);

  // Keep palette selection at the newest matching item when query changes or opened
  useEffect(() => {
    if (historySearchOpen) {
      setPaletteIndex(Math.max(0, paletteMatches.length - 1));
    }
  }, [historySearchOpen, paletteMatches.length, historySearchQuery]);

  // Auto-scroll highlighted palette row into view
  useEffect(() => {
    if (!historySearchOpen || !paletteListRef.current) return;
    const item = paletteListRef.current.querySelector<HTMLElement>(
      `[data-history-idx="${paletteIndex}"]`
    );
    item?.scrollIntoView({ block: 'nearest' });
  }, [historySearchOpen, paletteIndex]);

  useEffect(() => {
    if (historySearchOpen) {
      window.setTimeout(() => paletteInputRef.current?.focus(), 20);
    }
  }, [historySearchOpen]);

  useEffect(() => {
    if (terminalHistory.length === 0) {
      setHistoryIndex(null);
      setActiveSearchFilter('');
      searchQueryRef.current = '';
      browsingHistoryRef.current = false;
    }
  }, [terminalHistory.length]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => textareaRef.current?.focus(), 60);
    } else {
      setHistorySearchOpen(false);
    }
  }, [open]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  useEffect(() => {
    if (!historyMissHint) return;
    const t = window.setTimeout(() => setHistoryMissHint(null), 2200);
    return () => window.clearTimeout(t);
  }, [historyMissHint]);

  const latestErrorInfo = useMemo(() => {
    if (messages.length === 0) return null;
    const lastIdx = messages.length - 1;
    const last = messages[lastIdx];
    if (!last?.error) return null;
    let fallbackPrompt = '';
    for (let j = lastIdx - 1; j >= 0; j--) {
      if (messages[j].role === 'user') {
        fallbackPrompt = messages[j].text;
        break;
      }
    }
    const prompt = (last.retryPrompt || fallbackPrompt).trim();
    if (!prompt) return null;
    return {
      message: last,
      prompt,
    };
  }, [messages]);

  if (!open) return null;

  const resetHistoryBrowsing = () => {
    setHistoryIndex(null);
    setActiveSearchFilter('');
    searchQueryRef.current = '';
    browsingHistoryRef.current = false;
    setHistoryMissHint(null);
  };

  const applyHistoryEntry = (nextIndex: number | null, nextText: string, filterQuery = '') => {
    setHistoryIndex(nextIndex);
    setActiveSearchFilter(nextIndex !== null ? filterQuery : '');
    setInput(nextText);
    setHistoryMissHint(null);
    browsingHistoryRef.current = nextIndex !== null;
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(nextText.length, nextText.length);
    });
  };

  const submit = async (text?: string, scopeOverride?: AiActionScope) => {
    const q = (text ?? input).trim();
    if (!q || loading) return;
    const effectiveScope = scopeOverride ?? actionScope;
    const updatedHistory = saveAiPromptHistoryEntry(q, effectiveScope);
    setTerminalHistory(updatedHistory);
    setHistorySearchOpen(false);
    if (!text) {
      setInput('');
      draftInputRef.current = '';
      resetHistoryBrowsing();
    }
    await onSendPrompt(q, scopeOverride);
  };

  const triggerRetry = async (
    msg: AiChatMessage,
    retryText: string,
    modelPreferenceOverride?: AiModelPreference
  ) => {
    if (loading || !retryText) return;
    if (modelPreferenceOverride && onChangeModelPreference) {
      onChangeModelPreference(modelPreferenceOverride);
    }
    const updatedHistory = saveAiPromptHistoryEntry(retryText, msg.retryScope ?? actionScope);
    setTerminalHistory(updatedHistory);
    if (onRetryMessage) {
      await onRetryMessage(
        msg.id,
        retryText,
        msg.retryScope,
        msg.retryStyle,
        (msg.retryAttempt ?? 1) + 1,
        modelPreferenceOverride
      );
    } else {
      await submit(retryText, msg.retryScope);
    }
  };

  const stepHistory = (direction: 'up' | 'down') => {
    if (terminalHistory.length === 0) return;

    if (direction === 'up') {
      const query = browsingHistoryRef.current ? searchQueryRef.current : input.trim();
      const matches = getFilteredHistory(query);
      if (matches.length === 0) {
        if (query) {
          setHistoryMissHint(`Tidak ada riwayat cocok dengan "${query}"`);
        }
        return;
      }
      if (historyIndex === null) {
        draftInputRef.current = input;
        searchQueryRef.current = query;
        const idx = matches.length - 1;
        applyHistoryEntry(idx, matches[idx].text, query);
      } else if (historyIndex > 0) {
        const idx = historyIndex - 1;
        applyHistoryEntry(idx, matches[idx].text, searchQueryRef.current);
      }
      return;
    }

    if (historyIndex !== null) {
      const matches = getFilteredHistory(searchQueryRef.current);
      if (historyIndex < matches.length - 1) {
        const idx = historyIndex + 1;
        applyHistoryEntry(idx, matches[idx].text, searchQueryRef.current);
      } else {
        const draft = draftInputRef.current;
        searchQueryRef.current = '';
        applyHistoryEntry(null, draft, '');
      }
    }
  };

  const openHistoryPalette = () => {
    if (historySearchOpen) {
      setHistorySearchOpen(false);
      window.requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    setHistorySearchQuery(browsingHistoryRef.current ? searchQueryRef.current : input.trim());
    setHistorySearchOpen(true);
  };

  const pickPaletteEntry = (entry: AiPromptHistoryEntry, sendImmediately = false) => {
    setHistorySearchOpen(false);
    resetHistoryBrowsing();
    if (sendImmediately) {
      void submit(entry.text, entry.scope);
      return;
    }
    setInput(entry.text);
    draftInputRef.current = entry.text;
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(entry.text.length, entry.text.length);
    });
  };

  return (
    <aside
      aria-label="AI Studio Director"
      onKeyDown={(e) => {
        if (e.altKey && (e.key === 'r' || e.key === 'R') && latestErrorInfo && !loading) {
          e.preventDefault();
          e.stopPropagation();
          void triggerRetry(latestErrorInfo.message, latestErrorInfo.prompt);
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r') {
          e.preventDefault();
          e.stopPropagation();
          openHistoryPalette();
        }
      }}
      className="fixed top-[88px] right-4 bottom-4 w-[390px] max-w-[calc(100vw-2rem)] z-40 rounded-xl bg-[#12161f] border border-amber-500/35 shadow-2xl flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-[#171c28] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-amber-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-slate-100 truncate">AI Studio Director</h2>
            <p className="text-[10px] text-slate-400 truncate">
              {sceneNodeCount} objek di scene
              {selectedNodeName ? ` · Dipilih: ${selectedNodeName}` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {terminalHistory.length > 0 && (
            <button
              type="button"
              onClick={openHistoryPalette}
              title="Cari Riwayat Prompt Terminal (Ctrl+R)"
              className={`px-2 py-1 rounded-md text-[10px] font-medium flex items-center gap-1 transition-colors ${
                historySearchOpen
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                  : 'hover:bg-white/10 text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Terminal className="w-3 h-3" />
              <span>Riwayat</span>
            </button>
          )}
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              disabled={loading}
              title="Mulai Chat Baru (reset percakapan & mulai adegan baru tanpa terbawa objek lama)"
              className="flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white/10 text-[10px] font-medium text-slate-300 hover:text-amber-200 border border-white/10 disabled:opacity-40 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              <span>Chat Baru</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Tutup Panel AI"
            className="p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Capability Toggles Strip */}
      {(onToggleOnlineGlb || onToggleSearchRef || onTogglePlanFirst || onToggleVisualQa) && (
        <div className="px-3 py-1.5 bg-[#131824] border-b border-white/10 flex items-center gap-1 flex-wrap shrink-0">
          {onToggleOnlineGlb && (
            <button
              type="button"
              onClick={onToggleOnlineGlb}
              disabled={loading}
              title={
                onlineGlbEnabled
                  ? 'Cari GLB Online Aktif — Saat Anda meminta carikan/ambil model GLB atau aset 3D online, AI otomatis mencari & mengimpor GLB gratis CC0'
                  : 'Cari GLB Online Nonaktif — Klik untuk mengizinkan AI mencari & mengimpor model GLB gratis CC0 secara otomatis'
              }
              className={`px-2 py-1 rounded-md text-[10px] font-medium flex items-center gap-1 transition-colors disabled:opacity-40 ${
                onlineGlbEnabled
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-400/35'
                  : 'hover:bg-white/10 text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Package className="w-3 h-3" />
              <span>GLB Online</span>
            </button>
          )}
          {onToggleSearchRef && (
            <button
              type="button"
              onClick={onToggleSearchRef}
              disabled={loading}
              title={
                searchRefEnabled
                  ? 'Referensi Web Aktif — AI mencari ukuran nyata, bentuk khas, warna & mekanisme objek di Google Search sebelum merancang'
                  : 'Referensi Web Nonaktif — Klik agar AI mencari referensi objek dunia nyata di web sebelum merancang'
              }
              className={`px-2 py-1 rounded-md text-[10px] font-medium flex items-center gap-1 transition-colors disabled:opacity-40 ${
                searchRefEnabled
                  ? 'bg-violet-500/15 text-violet-300 border border-violet-400/35'
                  : 'hover:bg-white/10 text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Globe className="w-3 h-3" />
              <span>Ref Web</span>
            </button>
          )}
          {onTogglePlanFirst && (
            <button
              type="button"
              onClick={onTogglePlanFirst}
              disabled={loading}
              title={
                planFirstEnabled
                  ? 'Rencana 2-Tahap Aktif — AI menghitung ukuran, kesatuan objek, jarak ruang, animasi & kamera dulu sebelum menulis scene'
                  : 'Rencana 2-Tahap Nonaktif — Klik agar AI menyusun blueprint spasial & kamera dulu sebelum membangun scene'
              }
              className={`px-2 py-1 rounded-md text-[10px] font-medium flex items-center gap-1 transition-colors disabled:opacity-40 ${
                planFirstEnabled
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/35'
                  : 'hover:bg-white/10 text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Compass className="w-3 h-3" />
              <span>Rencana</span>
            </button>
          )}
          {onToggleVisualQa && (
            <button
              type="button"
              onClick={onToggleVisualQa}
              disabled={loading}
              title={
                visualQaEnabled
                  ? 'Visual QA Aktif — AI melihat screenshot viewport & memeriksa hasil render otomatis'
                  : 'Visual QA Nonaktif — Klik untuk mengaktifkan penglihatan viewport & auto-verifikasi'
              }
              className={`px-2 py-1 rounded-md text-[10px] font-medium flex items-center gap-1 transition-colors disabled:opacity-40 ${
                visualQaEnabled
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/35'
                  : 'hover:bg-white/10 text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>Visual QA</span>
            </button>
          )}
        </div>
      )}

      {/* Chat Messages / Empty State */}
      <div ref={listRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
        {messages.length === 0 ? (
          <div className="space-y-3">
            <div className="p-3.5 rounded-lg bg-[#171c28] border border-white/10 space-y-1.5">
              <div className="flex items-center gap-1.5 text-amber-300 font-semibold">
                <Wand2 className="w-3.5 h-3.5" />
                Buat atau Edit Apapun dengan AI
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Ceritakan scene 3D, model kustom, animasi 2D, gerak kamera, karakter berjalan, atau
                pencahayaan yang kamu inginkan. AI akan langsung membangunnya di viewport & timeline.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-0.5">
                Ide Cepat
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      onChangeActionScope(item.scope);
                      submit(item.prompt, item.scope);
                    }}
                    className="text-left p-2.5 rounded-lg bg-[#0d1017] hover:bg-[#1a2130] border border-white/10 hover:border-amber-500/40 transition-colors disabled:opacity-40 space-y-1"
                  >
                    <div className="text-[11px] font-medium text-slate-200 leading-tight">
                      {item.label}
                    </div>
                    <div
                      className={`text-[9px] font-semibold uppercase tracking-wide ${
                        item.scope === 'new_project' ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {item.badge}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            let fallbackUserPrompt = '';
            if (msg.error && !msg.retryPrompt) {
              for (let j = idx - 1; j >= 0; j--) {
                if (messages[j].role === 'user') {
                  fallbackUserPrompt = messages[j].text;
                  break;
                }
              }
            }
            const retryText = (msg.retryPrompt || fallbackUserPrompt).trim();

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-lg px-3 py-2 leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-amber-500 text-slate-950 font-medium'
                      : msg.error
                      ? 'bg-red-950/80 border border-red-500/40 text-red-200'
                      : 'bg-[#171c28] border border-white/10 text-slate-200'
                  }`}
                >
                  {msg.error && (
                    <div className="flex items-center justify-between gap-2 font-semibold text-red-300 mb-1">
                      <span className="flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        Gagal memproses
                      </span>
                      {(msg.retryAttempt ?? 1) > 1 && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-500/20 border border-red-400/30 text-red-200">
                          Percobaan #{msg.retryAttempt}
                        </span>
                      )}
                    </div>
                  )}
                  {msg.text}
                  {msg.error && retryText && (
                    <div className="mt-2 pt-2 border-t border-red-500/25 flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => {
                          resetHistoryBrowsing();
                          setInput(retryText);
                          draftInputRef.current = retryText;
                          window.requestAnimationFrame(() => {
                            const el = textareaRef.current;
                            if (!el) return;
                            el.focus();
                            el.setSelectionRange(retryText.length, retryText.length);
                          });
                        }}
                        title="Muat kembali prompt ke kolom input untuk diedit"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-medium text-slate-200 disabled:opacity-40 transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => triggerRetry(msg, retryText, 'free_alt')}
                        title="Langsung alihkan ke model AI gratis alternatif & kirim ulang"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-[11px] font-semibold text-emerald-100 disabled:opacity-40 transition-colors"
                      >
                        <Cpu className="w-3 h-3" />
                        Pakai AI Gratis
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => triggerRetry(msg, retryText)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-500/25 hover:bg-red-500/40 border border-red-400/45 text-[11px] font-semibold text-red-100 disabled:opacity-40 transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Coba Lagi
                      </button>
                    </div>
                  )}
                  {msg.summary && (
                    <div className="mt-1.5 pt-1.5 border-t border-white/10 text-[10px] font-mono text-amber-300">
                      {msg.summary}
                    </div>
                  )}
                  {!msg.error && msg.role === 'assistant' && msg.importedModels && msg.importedModels.length > 0 && (
                    <div className="mt-1.5 pt-1.5 border-t border-white/10 flex flex-wrap items-center gap-1">
                      <span className="inline-flex items-center gap-1 text-[9.5px] text-emerald-300/90 font-medium mr-0.5">
                        <Package className="w-2.5 h-2.5 shrink-0" />
                        GLB Online:
                      </span>
                      {msg.importedModels.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onOpenGlbLibrary?.()}
                          title={`${m.name} (${(m.format || 'glb').toUpperCase()}) · Tersimpan di Pustaka Model`}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/30 text-[9.5px] text-emerald-200 max-w-[185px] truncate transition-colors"
                        >
                          <span className="truncate">{m.name}</span>
                          {(m.clipCount ?? 0) > 0 && (
                            <span className="text-[8.5px] text-emerald-300/80 font-mono">
                              {m.clipCount} klip
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                  {!msg.error && msg.role === 'assistant' && msg.referenceSources && msg.referenceSources.length > 0 && (
                    <div className="mt-1.5 pt-1.5 border-t border-white/10 flex flex-wrap items-center gap-1">
                      <span className="inline-flex items-center gap-1 text-[9.5px] text-violet-300/90 font-medium mr-0.5">
                        <Globe className="w-2.5 h-2.5 shrink-0" />
                        Referensi:
                      </span>
                      {msg.referenceSources
                        .filter((s) => /^https?:\/\//i.test(s.uri))
                        .map((src, idx) => (
                          <a
                            key={`${src.uri}-${idx}`}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={src.uri}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-violet-500/10 hover:bg-violet-500/25 border border-violet-400/25 text-[9.5px] text-violet-200 max-w-[170px] truncate transition-colors"
                          >
                            <span className="truncate">{src.title}</span>
                            <ExternalLink className="w-2 h-2 shrink-0 opacity-70" />
                          </a>
                        ))}
                    </div>
                  )}
                  {!msg.error && msg.role === 'assistant' && msg.repairNotes && msg.repairNotes.length > 0 && (
                    <div className="mt-1.5 pt-1.5 border-t border-white/10 space-y-0.5 text-[10px] text-emerald-200/90">
                      <div className="flex items-center gap-1 font-medium text-emerald-300">
                        <Wrench className="w-2.5 h-2.5 shrink-0" />
                        <span>Subagent Auto-Repair ({msg.repairNotes.length}×):</span>
                      </div>
                      {msg.repairNotes.map((note, idx) => (
                        <div key={idx} className="pl-3.5 text-slate-300 leading-snug">
                          • {note}
                        </div>
                      ))}
                    </div>
                  )}
                  {!msg.error && msg.role === 'assistant' && (msg.modelUsed || (onManualRepair && msg.sourcePrompt)) && (
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[9.5px] font-mono text-slate-400">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {msg.modelUsed && (
                          <>
                            <Cpu className="w-2.5 h-2.5 shrink-0 text-emerald-400/80" />
                            <span className={`truncate ${msg.usedFallback ? 'text-emerald-300' : 'text-slate-400'}`}>
                              {formatAiModelLabel(msg.modelUsed)}
                              {msg.usedFallback ? ' (cadangan gratis aktif)' : ''}
                            </span>
                          </>
                        )}
                      </div>
                      {onManualRepair && msg.sourcePrompt && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => onManualRepair(msg.id, msg.sourcePrompt!, msg.repairNotes)}
                          title="Minta Subagent Auto-Repair memeriksa ulang render viewport & memperbaiki cacat yang tersisa"
                          className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/35 text-[9.5px] font-sans font-medium text-emerald-200 disabled:opacity-40 transition-colors"
                        >
                          <Wrench className="w-2.5 h-2.5" />
                          Perbaiki Lagi
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {loading && (
          <div className="flex items-start">
            <div className="rounded-lg px-3 py-2.5 bg-[#171c28] border border-amber-500/30 text-amber-200 flex items-center gap-2 text-[11px]">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>
                {loadingPhase === 'verifying'
                  ? repairStatus || 'Subagent sedang memeriksa & memperbaiki hasil render viewport...'
                  : searchRefEnabled && planFirstEnabled
                    ? 'AI mencari referensi objek di web, merencanakan ukuran & kamera, lalu membangun scene...'
                    : searchRefEnabled
                      ? 'AI mencari referensi objek di web lalu membangun scene...'
                      : planFirstEnabled
                        ? 'AI merencanakan denah ruang, ukuran, animasi & kamera lalu membangun scene...'
                        : 'AI sedang merancang objek, pencahayaan & keyframe...'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Terminal History Search Popover (Ctrl+R) */}
      {historySearchOpen && (
        <div className="mx-3 mb-2 rounded-lg bg-[#0b0e14] border border-amber-500/40 shadow-xl overflow-hidden flex flex-col max-h-[230px] shrink-0">
          <div className="px-2.5 py-1.5 bg-[#151a25] border-b border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-amber-300 font-semibold">
              <Terminal className="w-3 h-3 shrink-0" />
              <span>reverse-i-search</span>
              <span className="text-slate-400 font-normal">
                ({paletteMatches.length}/{terminalHistory.length})
              </span>
            </div>
            <div className="flex items-center gap-1">
              {terminalHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    clearAiPromptHistory();
                    setTerminalHistory([]);
                    setHistorySearchQuery('');
                    resetHistoryBrowsing();
                  }}
                  title="Hapus semua riwayat prompt tersimpan"
                  className="px-1.5 py-0.5 rounded text-[10px] text-slate-400 hover:text-red-300 hover:bg-red-500/10"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setHistorySearchOpen(false);
                  window.requestAnimationFrame(() => textareaRef.current?.focus());
                }}
                title="Tutup Pencarian Riwayat (Esc)"
                className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            ref={paletteListRef}
            className="flex-1 overflow-y-auto p-1.5 space-y-1 text-[11px]"
          >
            {paletteMatches.length === 0 ? (
              <div className="py-4 text-center text-[11px] text-slate-500">
                {terminalHistory.length === 0
                  ? 'Belum ada riwayat prompt tersimpan.'
                  : `Tidak ada riwayat cocok dengan "${historySearchQuery}"`}
              </div>
            ) : (
              paletteMatches.map((entry, idx) => {
                const active = idx === paletteIndex;
                return (
                  <div
                    key={`${entry.timestamp}-${idx}`}
                    data-history-idx={idx}
                    onMouseEnter={() => setPaletteIndex(idx)}
                    onClick={() => pickPaletteEntry(entry, false)}
                    onDoubleClick={() => pickPaletteEntry(entry, true)}
                    className={`group flex items-start justify-between gap-2 px-2 py-1.5 rounded-md cursor-pointer transition-colors ${
                      active
                        ? 'bg-amber-500/20 border border-amber-400/45 text-slate-100'
                        : 'border border-transparent text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <div className="min-w-0 flex-1 leading-snug break-words">
                      <span className="text-[10px] font-mono text-amber-400/80 mr-1.5">$</span>
                      {renderHighlightedText(entry.text, historySearchQuery)}
                    </div>
                    <div className="flex items-center gap-1 shrink-0 pt-0.5">
                      {entry.scope && entry.scope !== 'auto' && (
                        <span
                          className={`text-[9px] px-1 py-0.5 rounded font-medium ${
                            entry.scope === 'new_project'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {entry.scope === 'new_project' ? 'Baru' : 'Edit'}
                        </span>
                      )}
                      {active && (
                        <CornerDownLeft className="w-3 h-3 text-amber-300" />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="px-2 py-1.5 bg-[#12161f] border-t border-white/10 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <input
              ref={paletteInputRef}
              type="text"
              value={historySearchQuery}
              onChange={(e) => setHistorySearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  e.stopPropagation();
                  if (paletteMatches.length > 0) {
                    setPaletteIndex((prev) => Math.max(0, prev - 1));
                  }
                  return;
                }
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  e.stopPropagation();
                  if (paletteMatches.length > 0) {
                    setPaletteIndex((prev) => Math.min(paletteMatches.length - 1, prev + 1));
                  }
                  return;
                }
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  const chosen = paletteMatches[paletteIndex];
                  if (chosen) {
                    pickPaletteEntry(chosen, e.ctrlKey || e.metaKey);
                  }
                  return;
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  setHistorySearchOpen(false);
                  window.requestAnimationFrame(() => textareaRef.current?.focus());
                }
              }}
              placeholder="Ketik kata kunci riwayat... (↑↓ pilih · Enter pakai)"
              className="flex-1 bg-transparent text-[11px] font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Quick Retry Bar when latest AI response failed */}
      {latestErrorInfo && !loading && (
        <div className="mx-3 mb-1.5 px-2.5 py-1.5 rounded-lg bg-red-950/70 border border-red-500/35 flex items-center justify-between gap-1.5 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0 text-[10px] text-red-200">
            <AlertCircle className="w-3.5 h-3.5 text-red-300 shrink-0" />
            <span className="truncate">Gagal diproses. Coba kirim ulang?</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => triggerRetry(latestErrorInfo.message, latestErrorInfo.prompt, 'free_alt')}
              title="Kirim ulang langsung via model AI gratis alternatif"
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/45 text-[10px] font-semibold text-emerald-100 shrink-0 transition-colors"
            >
              <Cpu className="w-3 h-3" />
              AI Gratis
            </button>
            <button
              type="button"
              onClick={() => triggerRetry(latestErrorInfo.message, latestErrorInfo.prompt)}
              title="Ulangi permintaan terakhir (Alt+R)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-500/25 hover:bg-red-500/40 border border-red-400/45 text-[10px] font-semibold text-red-100 shrink-0 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Ulangi
            </button>
          </div>
        </div>
      )}

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="p-3 bg-[#151a25] border-t border-white/10 shrink-0 space-y-2"
      >
        {/* Model Routing Selector (Auto + Free Fallback vs Flash Lite vs Free Alt) */}
        {onChangeModelPreference && (
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0d1017] border border-white/10">
            {(
              [
                {
                  id: 'auto',
                  label: 'Auto + Cadangan',
                  title: 'Gemini utama, otomatis pindah ke Flash Lite / AI gratis jika 503 atau penuh',
                },
                {
                  id: 'gemini_lite',
                  label: 'Flash Lite',
                  title: 'Utamakan Gemini 3.1 Flash Lite cepat + cadangan AI gratis',
                },
                {
                  id: 'free_alt',
                  label: 'AI Gratis Alt',
                  title: 'Langsung pakai model AI gratis alternatif (Pollinations / Groq / Cerebras / OpenRouter)',
                },
              ] as const
            ).map((mp) => {
              const active = modelPreference === mp.id;
              return (
                <button
                  key={mp.id}
                  type="button"
                  disabled={loading}
                  title={mp.title}
                  onClick={() => onChangeModelPreference(mp.id)}
                  className={`flex items-center justify-center gap-1 py-1 px-1.5 rounded-md text-[10px] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? mp.id === 'free_alt'
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50 font-semibold'
                        : 'bg-amber-500/20 text-amber-200 border border-amber-400/50 font-semibold'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Cpu className="w-3 h-3 shrink-0" />
                  {mp.label}
                </button>
              );
            })}
          </div>
        )}

        {/* AI Specialty Role Selector */}
        {onChangeSpecialty && (
          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#0d1017] border border-white/10">
            {(
              [
                {
                  id: 'auto',
                  label: 'Auto Ahli',
                  title: 'AI otomatis memadukan keahlian Procedural 3D, 3D Designer, dan Senior Animator',
                },
                {
                  id: 'procedural',
                  label: 'Procedural 3D',
                  title: 'Fokus generator matematis/prosedural: Terrain FBM, L-System, Gear, Helix, Sweep, Scatter & Geometry Nodes',
                },
                {
                  id: 'designer',
                  label: '3D Designer',
                  title: 'Fokus desain produk/arsitektur/proporsi 60-30-10, detail bevel/kollar, & material PBR berkontras',
                },
                {
                  id: 'animator',
                  label: 'Animator',
                  title: 'Fokus 12 Prinsip Animasi Disney: Squash & Stretch, Anticipation, Follow-Through Spring, Arcs & Sinematografi',
                },
              ] as const
            ).map((sp) => {
              const active = specialty === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  disabled={loading}
                  title={sp.title}
                  onClick={() => onChangeSpecialty(sp.id)}
                  className={`flex items-center justify-center gap-1 py-1 px-1 rounded-md text-[10px] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-teal-500/25 text-teal-200 border border-teal-400/50 font-semibold'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Compass className="w-2.5 h-2.5 shrink-0" />
                  {sp.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Engine Style Selector */}
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0d1017] border border-white/10">
          {(
            [
              { id: 'auto', label: 'Pintar (Auto)', icon: Sparkles, title: 'AI otomatis memilih Rigging 3D atau JSON cepat sesuai kebutuhan' },
              { id: 'script_rig', label: 'Rigging 3D', icon: Code2, title: 'Wajibkan script hierarki parent/pivot + geometri THREE (terbaik untuk animasi bergerak)' },
              { id: 'fast_json', label: 'Cepat JSON', icon: Zap, title: 'Gunakan aset katalog / edit cepat via JSON' },
            ] as const
          ).map((st) => {
            const Icon = st.icon;
            const active = generationStyle === st.id;
            return (
              <button
                key={st.id}
                type="button"
                disabled={loading}
                title={st.title}
                onClick={() => onChangeGenerationStyle(st.id)}
                className={`flex items-center justify-center gap-1 py-1 px-1.5 rounded-md text-[10px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-violet-500/25 text-violet-200 border border-violet-400/50 font-semibold'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                {st.label}
              </button>
            );
          })}
        </div>

        {/* Action Scope Selector: Auto vs New Project vs Add/Edit in Current Project */}
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0d1017] border border-white/10">
          {(
            [
              { id: 'auto', label: 'Otomatis', icon: Sparkles },
              { id: 'new_project', label: 'Project Baru', icon: FilePlus2 },
              { id: 'current_project', label: 'Di Project Ini', icon: PlusCircle },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = actionScope === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={loading}
                onClick={() => onChangeActionScope(opt.id)}
                className={`flex items-center justify-center gap-1 py-1 px-1.5 rounded-md text-[10px] font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? opt.id === 'new_project'
                      ? 'bg-amber-500 text-slate-950'
                      : opt.id === 'current_project'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-sky-500/25 text-sky-200 border border-sky-400/50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Active Terminal History Browsing Status Strip */}
        {(historyIndex !== null || historyMissHint) && (
          <div className="px-2 py-1 rounded-md bg-[#0d1017] border border-amber-500/30 flex items-center justify-between gap-2 text-[10px] font-mono">
            {historyMissHint ? (
              <span className="text-amber-300 truncate">{historyMissHint}</span>
            ) : (
              <>
                <div className="flex items-center gap-1.5 min-w-0 text-amber-300">
                  <Terminal className="w-3 h-3 shrink-0" />
                  <span className="shrink-0">
                    Riwayat [{(historyIndex ?? 0) + 1}/{activeBrowsingMatches.length}]
                  </span>
                  {activeSearchFilter && (
                    <span className="text-slate-400 truncate">
                      · Filter: &quot;{activeSearchFilter}&quot;
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => stepHistory('up')}
                    disabled={(historyIndex ?? 0) <= 0}
                    title="Riwayat lebih lama (↑)"
                    className="p-0.5 rounded hover:bg-white/10 text-slate-300 disabled:opacity-30"
                  >
                    <ChevronUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepHistory('down')}
                    title="Riwayat lebih baru / kembali ke draf (↓)"
                    className="p-0.5 rounded hover:bg-white/10 text-slate-300"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const draft = draftInputRef.current;
                      searchQueryRef.current = '';
                      applyHistoryEntry(null, draft, '');
                    }}
                    title="Batalkan riwayat (Esc)"
                    className="px-1 rounded hover:bg-white/10 text-slate-400 hover:text-slate-200"
                  >
                    Esc
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            rows={2}
            value={input}
            disabled={loading}
            onChange={(e) => {
              setInput(e.target.value);
              if (historyIndex !== null) {
                resetHistoryBrowsing();
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
                return;
              }
              if (e.key === 'Escape' && historyIndex !== null) {
                e.preventDefault();
                e.stopPropagation();
                const draft = draftInputRef.current;
                searchQueryRef.current = '';
                applyHistoryEntry(null, draft, '');
                return;
              }
              if (
                e.key === 'ArrowUp' &&
                !e.shiftKey &&
                !e.altKey &&
                !e.ctrlKey &&
                !e.metaKey &&
                terminalHistory.length > 0
              ) {
                const el = e.currentTarget;
                const onFirstLine =
                  el.selectionStart === el.selectionEnd &&
                  !input.slice(0, el.selectionStart).includes('\n');
                if (input === '' || browsingHistoryRef.current || onFirstLine) {
                  e.preventDefault();
                  e.stopPropagation();
                  stepHistory('up');
                }
                return;
              }
              if (
                e.key === 'ArrowDown' &&
                !e.shiftKey &&
                !e.altKey &&
                !e.ctrlKey &&
                !e.metaKey &&
                historyIndex !== null
              ) {
                const el = e.currentTarget;
                const onLastLine =
                  el.selectionStart === el.selectionEnd &&
                  !input.slice(el.selectionEnd).includes('\n');
                if (browsingHistoryRef.current || onLastLine) {
                  e.preventDefault();
                  e.stopPropagation();
                  stepHistory('down');
                }
              }
            }}
            placeholder={
              actionScope === 'new_project'
                ? 'Jelaskan project baru... (ketik kata kunci + ↑ cari riwayat)'
                : actionScope === 'current_project'
                ? 'Tambah, edit, atau hapus objek... (ketik + ↑ cari riwayat)'
                : 'Buat/edit scene... (↑↓ riwayat terminal, Ctrl+R cari)'
            }
            className="flex-1 resize-none px-3 py-2 rounded-lg bg-[#0d1017] border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            title="Kirim ke AI (Enter)"
            className="p-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 transition-colors shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
        <div className="text-[10px] text-slate-500 flex items-center justify-between gap-2">
          <span className="truncate">Enter kirim · ↑↓ cari riwayat · Ctrl+R daftar</span>
          <span className="shrink-0">
            {actionScope === 'new_project'
              ? 'Project lama otomatis disimpan'
              : actionScope === 'current_project'
              ? 'Objek lama tetap dipertahankan'
              : 'Mode pintar otomatis'}
          </span>
        </div>
      </form>
    </aside>
  );
};
