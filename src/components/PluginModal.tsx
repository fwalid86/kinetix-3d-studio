import React, { useState } from 'react';
import { Puzzle, Upload, Link2, Code2, X, Download } from 'lucide-react';
import { StudioPluginDefinition } from '../types/studio';
import { PLUGIN_STARTER_JS, PLUGIN_STARTER_JSON, parsePluginInput } from '../engine/pluginSystem';
import { downloadBlob } from '../engine/assetLoaders';

interface PluginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInstallPlugin: (plugin: StudioPluginDefinition) => void;
}

export const PluginModal: React.FC<PluginModalProps> = ({ isOpen, onClose, onInstallPlugin }) => {
  const [tab, setTab] = useState<'code' | 'url'>('code');
  const [codeText, setCodeText] = useState(PLUGIN_STARTER_JSON);
  const [pluginUrl, setPluginUrl] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleInstallCode = () => {
    setError('');
    try {
      const parsed = parsePluginInput(codeText);
      onInstallPlugin(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses plugin.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const txt = await file.text();
      setCodeText(txt);
      const parsed = parsePluginInput(txt);
      onInstallPlugin(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File plugin tidak valid.');
    }
  };

  const handleInstallUrl = async () => {
    if (!pluginUrl.trim()) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch(pluginUrl.trim());
      if (!res.ok) throw new Error(`HTTP ${res.status} saat mengambil plugin.`);
      const txt = await res.text();
      const parsed = parsePluginInput(txt);
      onInstallPlugin(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat plugin dari URL.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-2xl rounded-xl bg-[#141821] border border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Puzzle className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100">Integrasi Plugin Aset Eksternal</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0d1017] border border-white/10">
              <button
                type="button"
                onClick={() => setTab('code')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                  tab === 'code' ? 'bg-[#1e2533] text-amber-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                JSON / JS SDK
              </button>
              <button
                type="button"
                onClick={() => setTab('url')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                  tab === 'url' ? 'bg-[#1e2533] text-amber-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                URL Eksternal
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1d2330] hover:bg-[#272f40] border border-white/10 text-slate-200 cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                Upload .JSON / .JS
                <input type="file" accept=".json,.js,.mjs" className="hidden" onChange={handleFileUpload} />
              </label>
              <button
                type="button"
                onClick={() => downloadBlob(new Blob([PLUGIN_STARTER_JS], { type: 'text/javascript' }), 'kinetix-plugin-starter.js')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1d2330] hover:bg-[#272f40] border border-white/10 text-slate-300 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Template SDK
              </button>
            </div>
          </div>

          {tab === 'code' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-slate-400">
                <span>Tempel manifest JSON atau skrip JavaScript (`KinetixPluginAPI.register`)</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCodeText(PLUGIN_STARTER_JSON)}
                    className="text-amber-400 hover:underline"
                  >
                    Contoh JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeText(PLUGIN_STARTER_JS)}
                    className="text-sky-400 hover:underline"
                  >
                    Contoh JS
                  </button>
                </div>
              </div>
              <textarea
                value={codeText}
                onChange={(e) => setCodeText(e.target.value)}
                rows={12}
                spellCheck={false}
                className="w-full p-3 rounded-lg bg-[#0b0e14] border border-white/10 font-mono text-[11px] text-slate-200 focus:outline-none focus:border-amber-500"
              />
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-slate-400">Masukkan URL file manifest plugin (.json / .js yang mendukung CORS)</label>
              <input
                type="url"
                value={pluginUrl}
                onChange={(e) => setPluginUrl(e.target.value)}
                placeholder="https://example.com/my-3d-pack.plugin.json"
                className="w-full px-3 py-2.5 rounded-lg bg-[#0b0e14] border border-white/10 text-slate-200 focus:outline-none focus:border-amber-500"
              />
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] text-slate-300 transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={tab === 'code' ? handleInstallCode : handleInstallUrl}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition-colors"
            >
              {loading ? 'Memasang...' : 'Pasang Plugin ke Studio'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
