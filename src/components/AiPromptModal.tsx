import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileJson,
  FileText,
  X,
} from 'lucide-react';
import {
  EnvironmentPreset,
  SceneNodeMeta,
  ScreenPreviewId,
} from '../types/studio';
import { StoryboardSceneRecord } from '../engine/projectStorage';
import {
  ExternalAiPromptMode,
  buildExternalAiContextPrompt,
} from '../engine/aiPromptExporter';

interface AiPromptModalProps {
  open: boolean;
  initialMode: ExternalAiPromptMode;
  projectTitle: string;
  nodes: SceneNodeMeta[];
  storyboardScenes: StoryboardSceneRecord[];
  duration: number;
  environmentPreset: EnvironmentPreset;
  screenPreview: ScreenPreviewId;
  onClose: () => void;
}

export const AiPromptModal: React.FC<AiPromptModalProps> = ({
  open,
  initialMode,
  projectTitle,
  nodes,
  storyboardScenes,
  duration,
  environmentPreset,
  screenPreview,
  onClose,
}) => {
  const [mode, setMode] = useState<ExternalAiPromptMode>(initialMode);
  const [includeCurrentScene, setIncludeCurrentScene] = useState(false);
  const [includeExamples, setIncludeExamples] = useState(true);
  const [userIdea, setUserIdea] = useState('');
  const [editedPrompt, setEditedPrompt] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setIncludeCurrentScene(nodes.length > 0 || storyboardScenes.length > 0);
      setEditedPrompt(null);
      setCopiedPrompt(false);
    }
  }, [open, initialMode, nodes.length, storyboardScenes.length]);

  const generatedPrompt = useMemo(
    () =>
      buildExternalAiContextPrompt({
        mode,
        projectTitle,
        nodes,
        storyboardScenes,
        duration,
        environmentPreset,
        screenPreview,
        includeCurrentScene,
        includeExamples,
        userIdea,
      }),
    [
      mode,
      projectTitle,
      nodes,
      storyboardScenes,
      duration,
      environmentPreset,
      screenPreview,
      includeCurrentScene,
      includeExamples,
      userIdea,
    ]
  );

  if (!open) return null;

  const rawPromptText = editedPrompt ?? generatedPrompt;
  const baseFilename =
    mode === 'full_project' ? 'kinetix3d-full-project-prompt' : 'kinetix3d-script-prompt';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawPromptText);
    } catch {
      const tmp = document.createElement('textarea');
      tmp.value = rawPromptText;
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand('copy');
      document.body.removeChild(tmp);
    }
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const handleDownload = (ext: 'txt' | 'md') => {
    const mime = ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([rawPromptText], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseFilename}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[92vh] rounded-xl bg-[#12161f] border border-cyan-500/40 shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Header */}
        <div className="px-4 py-3 bg-[#171c28] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-300 shrink-0" />
              Preview & Download Raw Prompt untuk AI Eksternal
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Salin atau unduh prompt konteks ini untuk ChatGPT, Claude, Gemini web, atau LLM lain agar bisa membuatkan Project lengkap maupun Script animasi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Tutup"
            className="p-1.5 rounded hover:bg-white/10 text-slate-400 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 border-b border-white/10 bg-[#0f131b] shrink-0">
          <button
            type="button"
            onClick={() => {
              setMode('full_project');
              setEditedPrompt(null);
            }}
            className={`px-4 py-2.5 text-left flex items-center gap-2.5 border-b-2 transition-colors ${
              mode === 'full_project'
                ? 'bg-[#171e2c] border-cyan-400 text-cyan-100'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileJson className="w-4 h-4 text-cyan-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold">Full Project (.kinetix3d.json)</div>
              <div className="text-[10px] text-slate-400 truncate">
                Multi-scene Storyboard, kamera, efek, subtitle, animasi & rigging
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('script');
              setEditedPrompt(null);
            }}
            className={`px-4 py-2.5 text-left flex items-center gap-2.5 border-b-2 transition-colors ${
              mode === 'script'
                ? 'bg-[#171e2c] border-violet-400 text-violet-100'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Code2 className="w-4 h-4 text-violet-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold">Script Animasi (kx.* / JS)</div>
              <div className="text-[10px] text-slate-400 truncate">
                Kode JavaScript ringkas, perulangan, geometri THREE & SFX
              </div>
            </div>
          </button>
        </div>

        {/* Options & User Idea */}
        <div className="px-4 py-2.5 bg-[#141923] border-b border-white/10 space-y-2 shrink-0 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCurrentScene}
                  onChange={(e) => {
                    setIncludeCurrentScene(e.target.checked);
                    setEditedPrompt(null);
                  }}
                  className="accent-cyan-400"
                />
                <span>
                  Sertakan Project / Scene Aktif ({nodes.length} objek
                  {storyboardScenes.length > 0 ? `, ${storyboardScenes.length} scene` : ''})
                </span>
              </label>
              <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeExamples}
                  onChange={(e) => {
                    setIncludeExamples(e.target.checked);
                    setEditedPrompt(null);
                  }}
                  className="accent-cyan-400"
                />
                <span>
                  Sertakan Contoh {mode === 'full_project' ? 'JSON Multi-Scene' : 'Script Rigging'}
                </span>
              </label>
              {editedPrompt !== null && (
                <button
                  type="button"
                  onClick={() => setEditedPrompt(null)}
                  className="text-[11px] text-amber-300 hover:text-amber-200 underline"
                >
                  Reset ke otomatis
                </button>
              )}
            </div>
            <span className="font-mono text-[10px] text-slate-400">
              {rawPromptText.length.toLocaleString('id-ID')} karakter · ~
              {Math.ceil(rawPromptText.length / 4).toLocaleString('id-ID')} token
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-400 shrink-0">Ide Animasi (Opsional):</span>
            <input
              type="text"
              value={userIdea}
              onChange={(e) => {
                setUserIdea(e.target.value);
                setEditedPrompt(null);
              }}
              placeholder="Contoh: Buatkan animasi 3 scene proses hujan dengan narasi, awan bergerak & kamera sinematik..."
              className="flex-1 min-w-0 px-2.5 py-1 rounded bg-[#0a0d13] border border-white/10 text-[11px] text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        {/* Raw Prompt Textarea Preview */}
        <div className="flex-1 min-h-0 p-4 flex flex-col bg-[#0d1017]">
          <textarea
            aria-label="Preview Raw Prompt Konteks AI"
            value={rawPromptText}
            onChange={(e) => setEditedPrompt(e.target.value)}
            spellCheck={false}
            className="flex-1 w-full min-h-[320px] resize-none rounded-lg bg-[#090c12] border border-white/15 p-3 font-mono text-[11.5px] leading-relaxed text-slate-200 focus:outline-none focus:border-cyan-400"
          />
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-[#171c28] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-400">
            {mode === 'full_project' ? (
              <>
                Hasil JSON dari AI bisa langsung dimasukkan lewat <strong className="text-slate-200">Muat → Paste JSON / Buka File</strong>.
              </>
            ) : (
              <>
                Hasil kode JS dari AI bisa langsung dijalankan lewat <strong className="text-slate-200">Script → Jalankan</strong>.
              </>
            )}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-1.5 rounded-lg bg-[#1d2433] hover:bg-[#273045] border border-white/15 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors"
            >
              {copiedPrompt ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Raw Prompt</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleDownload('txt')}
              className="px-3 py-1.5 rounded-lg bg-[#1d2433] hover:bg-[#273045] border border-white/15 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download .txt
            </button>
            <button
              type="button"
              onClick={() => handleDownload('md')}
              className="px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download .md
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
