import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X, Send, Trash2, Loader2, Wand2, AlertCircle, FilePlus2, PlusCircle } from 'lucide-react';
import { AiActionScope, AiChatMessage } from '../types/aiDirector';

interface AiDirectorModalProps {
  open: boolean;
  onClose: () => void;
  messages: AiChatMessage[];
  loading: boolean;
  actionScope: AiActionScope;
  onChangeActionScope: (scope: AiActionScope) => void;
  onSendPrompt: (prompt: string, scopeOverride?: AiActionScope) => Promise<void>;
  onClearHistory: () => void;
  sceneNodeCount: number;
  selectedNodeName: string | null;
}

const QUICK_PROMPTS: Array<{ label: string; badge: string; scope: AiActionScope; prompt: string }> = [
  {
    label: 'Roket Meluncur 3D',
    badge: 'Project Baru',
    scope: 'new_project',
    prompt:
      'Buatkan project baru animasi 3D roket luar angkasa kustom yang detail meluncur dari landasan saat senja dengan api pendorong menyala, asap di bawahnya, dan kamera dinamis mengikuti dari bawah ke atas.',
  },
  {
    label: 'Intro 2D Promo',
    badge: 'Project Baru',
    scope: 'new_project',
    prompt:
      'Buatkan project baru animasi 2D motion graphics intro modern bertuliskan "STUDIO KREATIF" dengan subjudul "Animasi & Desain 3D", bentuk lingkaran/cincin/segitiga warna cerah, easing elastic dan bounce, tanpa kabut dan grid.',
  },
  {
    label: 'Kota Malam Cyberpunk',
    badge: 'Project Baru',
    scope: 'new_project',
    prompt:
      'Buatkan project baru scene kota malam futuristik dengan beberapa menara kaca, mobil sport melaju di jalan, drone berpatroli, lampu sorot neon ungu dan cyan, serta kamera flythrough sinematik.',
  },
  {
    label: 'Tambah Robot Kustom',
    badge: 'Di Project Ini',
    scope: 'current_project',
    prompt:
      'Buatkan dan tambahkan 1 model 3D robot lucu kustom yang detail di posisi kursor pada project yang sedang terbuka, lengkap dengan animasi melayang halus.',
  },
  {
    label: 'Tambah Vas Marmer',
    badge: 'Di Project Ini',
    scope: 'current_project',
    prompt:
      'Buatkan dan tambahkan model 3D vas keramik simetris (lathe) bermaterial marmer mengilap di dekat objek utama pada project yang sedang terbuka.',
  },
  {
    label: 'Ubah ke Sunset Dramatis',
    badge: 'Di Project Ini',
    scope: 'current_project',
    prompt:
      'Tanpa menghapus objek yang ada, ubah suasana pencahayaan scene sekarang menjadi sunset keemasan yang dramatis dengan matahari rendah dan tambahkan 1 lampu sorot hangat ke arah objek utama.',
  },
];

export const AiDirectorModal: React.FC<AiDirectorModalProps> = ({
  open,
  onClose,
  messages,
  loading,
  actionScope,
  onChangeActionScope,
  onSendPrompt,
  onClearHistory,
  sceneNodeCount,
  selectedNodeName,
}) => {
  const [input, setInput] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => textareaRef.current?.focus(), 60);
    }
  }, [open]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  if (!open) return null;

  const submit = async (text?: string, scopeOverride?: AiActionScope) => {
    const q = (text ?? input).trim();
    if (!q || loading) return;
    if (!text) setInput('');
    await onSendPrompt(q, scopeOverride);
  };

  return (
    <aside
      aria-label="AI Studio Director"
      className="fixed top-14 right-4 bottom-4 w-[390px] max-w-[calc(100vw-2rem)] z-40 rounded-xl bg-[#12161f] border border-amber-500/35 shadow-2xl flex flex-col overflow-hidden"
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
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              disabled={loading}
              title="Bersihkan Riwayat Chat"
              className="p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-slate-200 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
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
          messages.map((msg) => (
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
                  <div className="flex items-center gap-1.5 font-semibold text-red-300 mb-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    Gagal memproses
                  </div>
                )}
                {msg.text}
                {msg.summary && (
                  <div className="mt-1.5 pt-1.5 border-t border-white/10 text-[10px] font-mono text-amber-300">
                    {msg.summary}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-start">
            <div className="rounded-lg px-3 py-2.5 bg-[#171c28] border border-amber-500/30 text-amber-200 flex items-center gap-2 text-[11px]">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>AI sedang merancang objek, pencahayaan & keyframe...</span>
            </div>
          </div>
        )}
      </div>

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="p-3 bg-[#151a25] border-t border-white/10 shrink-0 space-y-2"
      >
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

        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            rows={2}
            value={input}
            disabled={loading}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={
              actionScope === 'new_project'
                ? 'Jelaskan project baru yang ingin dibuat AI...'
                : actionScope === 'current_project'
                ? 'Tambah/buat objek baru atau edit scene yang sedang terbuka...'
                : 'Buat project baru, tambah objek, atau edit scene aktif...'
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
        <div className="text-[10px] text-slate-500 flex items-center justify-between">
          <span>Enter kirim · Shift+Enter baris baru</span>
          <span>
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
