import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Code2,
  Copy,
  Download,
  FileText,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  Save,
  Terminal,
  Trash2,
  Undo2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  SCRIPT_API_DOCS,
  SCRIPT_PRESETS,
  SavedUserScript,
  ScriptDiagnosticSummary,
  ScriptExecutionResult,
  ScriptLogEntry,
  loadSavedScripts,
  saveSavedScripts,
} from '../engine/scriptEngine';
import { buildSpatialRepairPrompt } from '../engine/aiPromptExporter';

const AUTOCOMPLETE_ITEMS: Array<{ trigger: string; insert: string; detail: string }> = [
  { trigger: 'kx.clear', insert: 'clear()', detail: 'Hapus semua objek di scene' },
  { trigger: 'kx.add', insert: "add('box', { name: 'Obj', position: [0, 0, 0], color: '#38bdf8' })", detail: 'Tambah aset 3D/2D bawaan' },
  { trigger: 'kx.addCustomMesh', insert: 'addCustomMesh(geo, { name: "Mesh", color: "#f59e0b" })', detail: 'Buat objek dari BufferGeometry' },
  { trigger: 'kx.addSketch', insert: "addSketch('extrude3d', [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 0, y: 1 }], { name: 'Sketsa', color: '#38bdf8' })", detail: 'Buat mesh 3D dari sketsa 2D' },
  { trigger: 'kx.addPolyPen', insert: "addPolyPen([[0, 0.2, 0], [1, 1.2, 0], [2, 0.4, 1]], 'tube', 0.16, { name: 'Pipa_Poly', color: '#34d399' })", detail: 'Bangun mesh dari titik PolyPen 3D' },
  { trigger: 'kx.addGeometryNodes', insert: "addGeometryNodes('twisted_pillar', { name: 'Pilar_Prosedural' })", detail: 'Generator prosedural Geometry Nodes' },
  { trigger: 'kx.addCamera', insert: 'addCamera({ position: [0, 4, 10], cameraTarget: [0, 1, 0], cameraFov: 45 })', detail: 'Tambah kamera dinamis' },
  { trigger: 'kx.addLight', insert: "addLight('point_light', { position: [2, 5, 2], lightColor: '#ffffff', lightIntensity: 4 })", detail: 'Tambah lampu studio' },
  { trigger: 'kx.addCallout', insert: "addCallout('JUDUL', 'Subjudul', { position: [0, 3, 0], accentColor: '#fbbf24' })", detail: 'Label callout 3D billboard' },
  { trigger: 'kx.addCounter', insert: "addCounter('TOTAL', 0, 100, { suffix: '%', startTime: 0, endTime: 3 })", detail: 'Counter angka animasi' },
  { trigger: 'kx.addFlowArrow', insert: "addFlowArrow({ length: 3.2, color: '#38bdf8', style: 'chevron', speed: 1.5, label: 'ALIRAN' })", detail: 'Panah alur animasi' },
  { trigger: 'kx.addPieChart', insert: "addPieChart('STATISTIK', [{ label: 'A', value: 45, color: '#38bdf8' }, { label: 'B', value: 35, color: '#34d399' }, { label: 'C', value: 20, color: '#f59e0b' }], { position: [0, 1.5, 0] })", detail: 'Diagram lingkar animasi' },
  { trigger: 'kx.group', insert: "group('Grup_Baru', [])", detail: 'Kelompokkan objek dalam grup' },
  { trigger: 'kx.buildStack', insert: "buildStack('Tumpukan', [], { position: [0, 0, 0], gap: 0 })", detail: 'Tumpuk objek vertikal tepat rapat tanpa hitung Y' },
  { trigger: 'kx.mirrorSymmetry', insert: "mirrorSymmetry(obj, 'x', { name: 'Salinan_Kiri' })", detail: 'Gandakan & cerminkan objek simetris' },
  { trigger: 'kx.attachHinge', insert: "attachHinge(part, parent, 'right', { axis: 'y', minDeg: -45, maxDeg: 45 })", detail: 'Buat engsel tepat di tepi induk' },
  { trigger: 'kx.addConnector', insert: "addConnector(objA, objB, { radius: 0.04, color: '#94a3b8' })", detail: 'Hubungkan 2 titik/objek dengan batang lurus' },
  { trigger: 'kx.autoHeal', insert: 'autoHeal()', detail: 'Rapikan posisi melayang, alat terbalik & engsel otomatis' },
  { trigger: 'kx.ungroup', insert: "ungroup('Grup_Baru')", detail: 'Pisahkan anak-anak grup ke level induknya' },
  { trigger: 'kx.duplicate', insert: "duplicate('NamaObjek', [1.2, 0, 0], 'Salinan')", detail: 'Duplikat objek beserta child & keyframe' },
  { trigger: 'kx.join', insert: "join('Utama', ['Bagian_2'])", detail: 'Gabungkan beberapa mesh menjadi 1 geometri' },
  { trigger: 'kx.get', insert: "get('NamaObjek')", detail: 'Cari objek berdasarkan nama/id' },
  { trigger: 'kx.list', insert: 'list()', detail: 'Ambil daftar semua objek' },
  { trigger: 'kx.selected', insert: 'selected()', detail: 'Ambil objek yang sedang dipilih' },
  { trigger: 'kx.select', insert: 'select(obj)', detail: 'Pilih objek di scene' },
  { trigger: 'kx.remove', insert: 'remove(obj)', detail: 'Hapus objek dari scene' },
  { trigger: 'kx.keyframe', insert: "keyframe(obj, 0, { position: [0, 0, 0], easing: 'easeInOut' })", detail: 'Sisipkan keyframe transform/material' },
  { trigger: 'kx.setDuration', insert: 'setDuration(8)', detail: 'Atur durasi timeline (detik)' },
  { trigger: 'kx.setTime', insert: 'setTime(0)', detail: 'Pindahkan playhead' },
  { trigger: 'kx.play', insert: 'play()', detail: 'Mulai putar animasi' },
  { trigger: 'kx.pause', insert: 'pause()', detail: 'Jeda animasi' },
  { trigger: 'kx.stop', insert: 'stop()', detail: 'Hentikan animasi & kembalikan waktu ke 0' },
  { trigger: 'kx.setLoop', insert: 'setLoop(true)', detail: 'Aktif/nonaktifkan loop playback' },
  { trigger: 'kx.setAutoKey', insert: 'setAutoKey(true)', detail: 'Aktif/nonaktifkan Auto-Key' },
  { trigger: 'kx.setMotionPath', insert: 'setMotionPath(true)', detail: 'Tampilkan/sembunyikan jalur gerak' },
  { trigger: 'kx.setEnvironment', insert: "setEnvironment('daylight_world')", detail: 'Ubah preset langit/cahaya' },
  { trigger: 'kx.setLighting', insert: "setLighting({ keyIntensity: 2.4, sunElevation: 35, fogEnabled: true })", detail: 'Atur pencahayaan & kabut studio' },
  { trigger: 'kx.setCompositing', insert: "setCompositing({ enabled: true, bloom: 0.45, contrast: 1.15, vignette: 0.25 })", detail: 'Atur post-processing Compositor' },
  { trigger: 'kx.setCompositingLook', insert: "setCompositingLook('cinema_warm')", detail: 'Terapkan look preset Compositor' },
  { trigger: 'kx.setWorkspace', insert: "setWorkspace('modeling')", detail: 'Pindah ke workspace Blender (layout/modeling/sculpting/...)' },
  { trigger: 'kx.setStudioMode', insert: "setStudioMode('model_edit')", detail: 'Ubah mode (animate/model_edit/sculpt/poly_draw)' },
  { trigger: 'kx.setEditSubMode', insert: "setEditSubMode('face')", detail: 'Sub-mode Edit Mesh (vertex/edge/face)' },
  { trigger: 'kx.setTransformMode', insert: "setTransformMode('translate')", detail: 'Mode gizmo (translate/rotate/scale)' },
  { trigger: 'kx.setCameraMode', insert: "setCameraMode('director')", detail: 'Mode orbit / director' },
  { trigger: 'kx.setCameraPreset', insert: "setCameraPreset('cinematic')", detail: 'Preset sudut kamera (perspective/front/top/side/cinematic)' },
  { trigger: 'kx.focus', insert: "focus('NamaObjek')", detail: 'Fokuskan kamera ke objek' },
  { trigger: 'kx.setCursor', insert: 'setCursor(0, 0, 0)', detail: 'Pindahkan 3D Cursor' },
  { trigger: 'kx.setMirrorX', insert: 'setMirrorX(true)', detail: 'Aktif/nonaktifkan simetri sumbu X' },
  { trigger: 'kx.setSnapGrid', insert: 'setSnapGrid(true)', detail: 'Aktif/nonaktifkan snap ke grid' },
  { trigger: 'kx.setShowGrid', insert: 'setShowGrid(true)', detail: 'Tampilkan/sembunyikan grid lantai' },
  { trigger: 'kx.setSafeZone', insert: 'setSafeZone(true)', detail: 'Tampilkan/sembunyikan Safe-Zone Reels 9:16' },
  { trigger: 'kx.setZenMode', insert: 'setZenMode(false)', detail: 'Toggle mode layar penuh (Zen)' },
  { trigger: 'kx.setPreview', insert: "setPreview('social_9_16')", detail: 'Ubah rasio layar preview' },
  { trigger: 'kx.setEffects', insert: "setEffects({ particlePreset: 'bubbles', particleIntensity: 1.0 })", detail: 'Partikel, contact shadow & DOF' },
  { trigger: 'kx.addSfx', insert: "addSfx('pop', 0, 0.85)", detail: 'Sisipkan SFX prosedural atau bundled' },
  { trigger: 'kx.addBundledSfx', insert: "addBundledSfx('ui_success_chime', 0, 0.85)", detail: 'Sisipkan SFX dari pustaka 45+ file /sfx/' },
  { trigger: 'kx.bundledSfxList', insert: 'bundledSfxList()', detail: 'Lihat daftar 45+ SFX bawaan' },
  { trigger: 'kx.addBgm', insert: "addBgm('uplifting_ambient', { volume: 0.35, autoDuck: true })", detail: 'Generate & sisipkan BGM prosedural' },
  { trigger: 'kx.setSubtitleConfig', insert: "setSubtitleConfig({ enabled: true, style: 'karaoke_bold', fontSize: 42 })", detail: 'Atur gaya subtitle video' },
  { trigger: 'kx.addSubtitle', insert: "addSubtitle(0, 2.5, 'Teks subtitle')", detail: 'Tambah 1 cue subtitle' },
  { trigger: 'kx.setSubtitles', insert: "setSubtitles([{ startTime: 0, endTime: 2.5, text: 'Halo!' }])", detail: 'Ganti seluruh daftar subtitle' },
  { trigger: 'kx.clearSubtitles', insert: 'clearSubtitles()', detail: 'Hapus semua subtitle' },
  { trigger: 'kx.capturePng', insert: 'capturePng()', detail: 'Unduh tangkapan layar PNG viewport' },
  { trigger: 'kx.openVideoExport', insert: 'openVideoExport()', detail: 'Buka dialog Export Video MP4/WebM' },
  { trigger: 'kx.deg', insert: 'deg(90)', detail: 'Konversi derajat ke radian' },
  { trigger: 'kx.assets', insert: 'assets()', detail: 'Daftar semua key aset bawaan' },
  { trigger: 'bpy.ops.mesh.primitive_cube_add', insert: 'primitive_cube_add({ location: [0, 0, 0], size: 1 })', detail: 'Tambah kubus (gaya Blender)' },
  { trigger: 'bpy.ops.mesh.primitive_uv_sphere_add', insert: 'primitive_uv_sphere_add({ location: [0, 0, 0], size: 1 })', detail: 'Tambah bola (gaya Blender)' },
  { trigger: 'bpy.ops.mesh.primitive_cylinder_add', insert: 'primitive_cylinder_add({ location: [0, 0, 0], size: 1 })', detail: 'Tambah silinder' },
  { trigger: 'bpy.ops.mesh.primitive_cone_add', insert: 'primitive_cone_add({ location: [0, 0, 0], size: 1 })', detail: 'Tambah kerucut' },
  { trigger: 'bpy.ops.mesh.primitive_torus_add', insert: 'primitive_torus_add({ location: [0, 0, 0], size: 1 })', detail: 'Tambah torus' },
  { trigger: 'bpy.ops.object.duplicate', insert: 'duplicate([1.2, 0, 0])', detail: 'Duplikat objek terpilih (Blender)' },
  { trigger: 'bpy.ops.object.join', insert: 'join()', detail: 'Gabung objek terpilih (Blender)' },
  { trigger: 'bpy.ops.object.mode_set', insert: "mode_set({ mode: 'EDIT' })", detail: 'Ubah mode (OBJECT/EDIT/SCULPT/TEXTURE_PAINT)' },
  { trigger: 'bpy.ops.object.delete', insert: 'delete()', detail: 'Hapus objek terpilih' },
];

interface ScriptEditorPanelProps {
  open: boolean;
  dockedSplit?: boolean;
  onClose: () => void;
  onRunScript: (code: string) => ScriptExecutionResult;
  onAutoHeal?: () => ScriptExecutionResult;
  onUndoLastRun: () => void;
  canUndo: boolean;
  onOpenAiPrompt?: () => void;
}

export const ScriptEditorPanel: React.FC<ScriptEditorPanelProps> = ({
  open,
  dockedSplit = false,
  onClose,
  onRunScript,
  onAutoHeal,
  onUndoLastRun,
  canUndo,
  onOpenAiPrompt,
}) => {
  const [savedScripts, setSavedScripts] = useState<SavedUserScript[]>(() => loadSavedScripts());
  const [activeScriptId, setActiveScriptId] = useState<string>(`preset:${SCRIPT_PRESETS[0].id}`);
  const [scriptName, setScriptName] = useState<string>(SCRIPT_PRESETS[0].name);
  const [code, setCode] = useState<string>(SCRIPT_PRESETS[0].code);
  const [logs, setLogs] = useState<ScriptLogEntry[]>([
    {
      id: 'welcome',
      level: 'info',
      message: 'Siap menjalankan script (API: kx / kinetix / bpy + THREE). Tekan Ctrl+Enter untuk Run.',
      timestamp: '',
    },
  ]);
  const [showDocs, setShowDocs] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [lastStatus, setLastStatus] = useState<'idle' | 'ok' | 'err'>('idle');
  const [errorLine, setErrorLine] = useState<number | null>(null);
  const [lastDiagnostics, setLastDiagnostics] = useState<ScriptDiagnosticSummary[]>([]);
  const [copiedRepair, setCopiedRepair] = useState(false);
  const [acState, setAcState] = useState<{
    items: typeof AUTOCOMPLETE_ITEMS;
    replaceStart: number;
    replaceEnd: number;
    activeIdx: number;
  } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const consoleEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const lineCount = useMemo(() => Math.max(1, code.split('\n').length), [code]);
  const warnDiagnostics = useMemo(
    () => lastDiagnostics.filter((d) => d.severity === 'warn'),
    [lastDiagnostics]
  );

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [logs]);

  if (!open) return null;

  const handleRun = () => {
    const res = onRunScript(code);
    setLastStatus(res.ok ? 'ok' : 'err');
    setErrorLine(res.ok ? null : res.errorLine ?? null);
    setLastDiagnostics(res.ok ? res.diagnostics ?? [] : []);
    setCopiedRepair(false);
    setLogs((prev) => [...prev.slice(-120), ...res.logs]);
    if (!res.ok && res.errorLine && textareaRef.current) {
      const targetTop = Math.max(0, (res.errorLine - 4) * 20);
      textareaRef.current.scrollTop = targetTop;
      if (gutterRef.current) gutterRef.current.scrollTop = targetTop;
    }
  };

  const handleAutoHeal = () => {
    if (!onAutoHeal) return;
    const res = onAutoHeal();
    setLastDiagnostics(res.ok ? res.diagnostics ?? [] : lastDiagnostics);
    setLogs((prev) => [...prev.slice(-120), ...res.logs]);
  };

  const handleCopyRepairPrompt = async () => {
    if (warnDiagnostics.length === 0) return;
    const text = buildSpatialRepairPrompt(warnDiagnostics, code);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const tmp = document.createElement('textarea');
      tmp.value = text;
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand('copy');
      document.body.removeChild(tmp);
    }
    setCopiedRepair(true);
    window.setTimeout(() => setCopiedRepair(false), 2000);
  };

  const handleSelectSource = (value: string) => {
    if (value.startsWith('preset:')) {
      const pid = value.slice(7);
      const preset = SCRIPT_PRESETS.find((p) => p.id === pid);
      if (!preset) return;
      setActiveScriptId(value);
      setScriptName(preset.name);
      setCode(preset.code);
      setLastStatus('idle');
    } else if (value.startsWith('saved:')) {
      const sid = value.slice(6);
      const found = savedScripts.find((s) => s.id === sid);
      if (!found) return;
      setActiveScriptId(value);
      setScriptName(found.name);
      setCode(found.code);
      setLastStatus('idle');
    }
  };

  const handleNewScript = () => {
    const id = `usr_${Date.now().toString(36)}`;
    const next: SavedUserScript = {
      id,
      name: `Script Baru ${savedScripts.length + 1}`,
      code: `// Script Kinetix 3D baru — tekan Ctrl+Enter untuk Run\nconst obj = kx.add('box', {\n  name: 'Kubus_Saya',\n  position: [0, 0.7, 0],\n  color: '#f59e0b',\n});\n\nobj.keyframe(0, { rotation: [0, 0, 0] });\nobj.keyframe(3, { rotation: [0, Math.PI, 0] });\n\nprint('Objek dibuat:', obj.name);\n`,
      updatedAt: new Date().toISOString(),
    };
    const updated = [next, ...savedScripts];
    setSavedScripts(updated);
    saveSavedScripts(updated);
    setActiveScriptId(`saved:${id}`);
    setScriptName(next.name);
    setCode(next.code);
  };

  const handleSaveScript = () => {
    const cleanName = scriptName.trim() || 'Script Tanpa Nama';
    if (activeScriptId.startsWith('saved:')) {
      const sid = activeScriptId.slice(6);
      const updated = savedScripts.map((s) =>
        s.id === sid ? { ...s, name: cleanName, code, updatedAt: new Date().toISOString() } : s
      );
      setSavedScripts(updated);
      saveSavedScripts(updated);
    } else {
      const id = `usr_${Date.now().toString(36)}`;
      const entry: SavedUserScript = {
        id,
        name: cleanName,
        code,
        updatedAt: new Date().toISOString(),
      };
      const updated = [entry, ...savedScripts];
      setSavedScripts(updated);
      saveSavedScripts(updated);
      setActiveScriptId(`saved:${id}`);
    }
    setLogs((prev) => [
      ...prev,
      {
        id: `save_${Date.now()}`,
        level: 'success',
        message: `Script "${cleanName}" disimpan ke browser.`,
        timestamp: new Date().toTimeString().slice(0, 8),
      },
    ]);
  };

  const handleDeleteSaved = () => {
    if (!activeScriptId.startsWith('saved:')) return;
    const sid = activeScriptId.slice(6);
    const updated = savedScripts.filter((s) => s.id !== sid);
    setSavedScripts(updated);
    saveSavedScripts(updated);
    setActiveScriptId(`preset:${SCRIPT_PRESETS[0].id}`);
    setScriptName(SCRIPT_PRESETS[0].name);
    setCode(SCRIPT_PRESETS[0].code);
    setErrorLine(null);
  };

  const handleExportJs = () => {
    const safeName = (scriptName.trim() || 'kinetix-script')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-');
    const blob = new Blob([code], { type: 'text/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.js`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const id = `usr_${Date.now().toString(36)}`;
    const name = file.name.replace(/\.(js|ts|txt)$/i, '').slice(0, 40) || 'Imported Script';
    const entry: SavedUserScript = {
      id,
      name,
      code: text,
      updatedAt: new Date().toISOString(),
    };
    const updated = [entry, ...savedScripts];
    setSavedScripts(updated);
    saveSavedScripts(updated);
    setActiveScriptId(`saved:${id}`);
    setScriptName(name);
    setCode(text);
  };

  const refreshAutocomplete = (nextCode: string, caret: number) => {
    const before = nextCode.slice(0, caret);
    const m = before.match(/(?:kx|kinetix)\.([a-zA-Z0-9_]*)$/) || before.match(/(bpy\.ops\.(?:mesh|object))\.([a-zA-Z0-9_]*)$/);
    if (!m) {
      setAcState(null);
      return;
    }
    const isBpy = m[0].startsWith('bpy.');
    const partial = (isBpy ? m[2] : m[1] || '').toLowerCase();
    const prefix = isBpy ? `${m[1]}.` : 'kx.';
    const matched = AUTOCOMPLETE_ITEMS.filter(
      (it) => it.trigger.startsWith(prefix) && it.trigger.slice(prefix.length).toLowerCase().includes(partial)
    ).slice(0, 7);
    if (matched.length === 0) {
      setAcState(null);
      return;
    }
    setAcState({
      items: matched,
      replaceStart: caret - partial.length,
      replaceEnd: caret,
      activeIdx: 0,
    });
  };

  const applyAutocomplete = (idx: number) => {
    if (!acState) return;
    const item = acState.items[idx];
    if (!item) return;
    const next = code.slice(0, acState.replaceStart) + item.insert + code.slice(acState.replaceEnd);
    const nextCaret = acState.replaceStart + item.insert.length;
    setCode(next);
    setAcState(null);
    window.requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.selectionStart = textareaRef.current.selectionEnd = nextCaret;
      }
    });
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (acState && acState.items.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setAcState((s) => (s ? { ...s, activeIdx: (s.activeIdx + 1) % s.items.length } : null));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setAcState((s) =>
          s ? { ...s, activeIdx: (s.activeIdx - 1 + s.items.length) % s.items.length } : null
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        applyAutocomplete(acState.activeIdx);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setAcState(null);
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleRun();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handleSaveScript();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = code.slice(0, start) + '  ' + code.slice(end);
      setCode(next);
      window.requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  const handleScrollSync = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  return (
    <aside
      aria-label="Scripting Editor"
      className={
        dockedSplit && !expanded
          ? 'w-[46%] min-w-[380px] max-w-[740px] shrink-0 bg-[#12161f] border-l border-violet-500/35 flex flex-col h-full z-10 overflow-hidden'
          : `fixed z-40 rounded-xl bg-[#12161f] border border-violet-500/40 shadow-2xl flex flex-col overflow-hidden transition-all ${
              expanded
                ? 'top-[88px] left-4 right-4 bottom-4'
                : 'top-[88px] right-4 bottom-4 w-[560px] max-w-[calc(100vw-2rem)]'
            }`
      }
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-[#171c28] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-violet-500/20 border border-violet-400/40 flex items-center justify-center shrink-0">
            <Code2 className="w-4 h-4 text-violet-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-slate-100 truncate">
              Scripting Editor (JS / bpy)
            </h2>
            <p className="text-[10px] text-slate-400 truncate">
              Otomasi 3D, geometri prosedural & keyframe · Ctrl+Enter Run
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onOpenAiPrompt && (
            <button
              type="button"
              onClick={onOpenAiPrompt}
              title="Preview & Download Raw Prompt Konteks untuk AI Eksternal (ChatGPT/Claude/Gemini)"
              className="px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 border bg-cyan-500/15 border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/25 transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              Prompt AI
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowDocs((v) => !v)}
            title="Panduan Ringkas API Script"
            className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors ${
              showDocs
                ? 'bg-violet-500/25 border-violet-400 text-violet-100'
                : 'bg-[#0d1017] border-white/10 text-slate-300 hover:bg-white/10'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            API
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? 'Perkecil panel' : 'Perluas panel'}
            className="p-1.5 rounded hover:bg-white/10 text-slate-400 hover:text-white"
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Tutup Scripting Editor (Esc)"
            className="p-1.5 rounded hover:bg-white/10 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Script Selector & Action Bar */}
      <div className="px-3 py-2 bg-[#141923] border-b border-white/10 space-y-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <select
            value={activeScriptId}
            onChange={(e) => handleSelectSource(e.target.value)}
            className="flex-1 min-w-0 px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-100 focus:outline-none focus:border-violet-400"
          >
            {savedScripts.length > 0 && (
              <optgroup label="Script Tersimpan Saya">
                {savedScripts.map((s) => (
                  <option key={s.id} value={`saved:${s.id}`}>
                    ★ {s.name}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Template Contoh Siap Pakai">
              {SCRIPT_PRESETS.map((p) => (
                <option key={p.id} value={`preset:${p.id}`}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          </select>
          <button
            type="button"
            onClick={handleNewScript}
            title="Buat script baru"
            className="p-1.5 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-slate-300"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Impor file .js"
            className="p-1.5 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-slate-300"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExportJs}
            title="Unduh file .js"
            className="p-1.5 rounded bg-[#0d1017] hover:bg-white/10 border border-white/10 text-slate-300"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          {activeScriptId.startsWith('saved:') && (
            <button
              type="button"
              onClick={handleDeleteSaved}
              title="Hapus script tersimpan"
              className="p-1.5 rounded bg-[#0d1017] hover:bg-red-500/20 border border-white/10 text-red-400"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".js,.txt"
            onChange={handleImportJs}
            className="hidden"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={scriptName}
            onChange={(e) => setScriptName(e.target.value)}
            placeholder="Nama script..."
            className="flex-1 min-w-0 px-2 py-1 rounded bg-[#0d1017] border border-white/10 text-[11px] text-slate-200 focus:outline-none focus:border-violet-400"
          />
          <button
            type="button"
            onClick={handleSaveScript}
            title="Simpan script (Ctrl+S)"
            className="px-2.5 py-1 rounded bg-[#1d2433] hover:bg-[#273045] border border-white/10 text-[11px] font-medium text-slate-200 flex items-center gap-1 shrink-0"
          >
            <Save className="w-3 h-3" />
            Simpan
          </button>
          <button
            type="button"
            onClick={onUndoLastRun}
            disabled={!canUndo}
            title="Undo hasil script terakhir (Ctrl+Z)"
            className="px-2 py-1 rounded bg-[#1d2433] hover:bg-[#273045] disabled:opacity-35 border border-white/10 text-[11px] text-slate-200 flex items-center gap-1 shrink-0"
          >
            <Undo2 className="w-3 h-3" />
            Undo
          </button>
          <button
            type="button"
            onClick={handleRun}
            className="px-3 py-1 rounded bg-violet-500 hover:bg-violet-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 shrink-0 transition-colors"
          >
            <Play className="w-3 h-3 fill-current" />
            Jalankan
          </button>
        </div>
      </div>

      {/* Collapsible API Quick Reference */}
      {showDocs && (
        <div className="max-h-44 overflow-y-auto px-3 py-2 bg-[#0f141e] border-b border-violet-500/25 space-y-1 shrink-0">
          <div className="text-[10px] font-semibold text-violet-300 uppercase tracking-wider mb-1">
            Referensi Cepat API (klik untuk sisipkan)
          </div>
          {SCRIPT_API_DOCS.map((item) => (
            <button
              key={item.sig}
              type="button"
              onClick={() => {
                setCode((prev) => `${prev.trimEnd()}\n${item.sig.split(' / ')[0]};\n`);
                textareaRef.current?.focus();
              }}
              className="w-full text-left px-2 py-1 rounded hover:bg-white/5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 text-[10px]"
            >
              <code className="font-mono text-amber-300 break-all">{item.sig}</code>
              <span className="text-slate-400 shrink-0">{item.desc}</span>
            </button>
          ))}
        </div>
      )}

      {/* Code Editor with Line Numbers + Live Autocomplete Popup */}
      <div className="relative flex-1 min-h-0 flex bg-[#0a0d13] overflow-hidden font-mono text-[12px] leading-5">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-10 py-2.5 pr-2 text-right select-none bg-[#0d1119] border-r border-white/5 text-slate-600 overflow-hidden shrink-0"
        >
          {Array.from({ length: lineCount }, (_, idx) => {
            const lineNum = idx + 1;
            const isErr = errorLine === lineNum;
            return (
              <div
                key={idx}
                className={`leading-5 ${
                  isErr ? 'bg-red-500/30 text-red-200 font-bold -mr-2 pr-2 border-r-2 border-red-400' : ''
                }`}
              >
                {lineNum}
              </div>
            );
          })}
        </div>
        <textarea
          ref={textareaRef}
          value={code}
          onChange={(e) => {
            const val = e.target.value;
            setCode(val);
            if (errorLine !== null) setErrorLine(null);
            refreshAutocomplete(val, e.target.selectionStart ?? val.length);
          }}
          onKeyDown={handleEditorKeyDown}
          onBlur={() => window.setTimeout(() => setAcState(null), 140)}
          onScroll={handleScrollSync}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className="flex-1 w-full h-full resize-none bg-transparent text-slate-100 p-2.5 leading-5 focus:outline-none overflow-auto whitespace-pre"
        />
        {acState && acState.items.length > 0 && (
          <div className="absolute left-12 bottom-2 right-3 z-30 rounded-lg bg-[#151b29] border border-violet-400/50 shadow-2xl overflow-hidden font-sans text-[11px]">
            <div className="px-2.5 py-1 bg-[#1b2234] border-b border-white/10 flex items-center justify-between text-[9px] text-violet-300 font-semibold uppercase tracking-wider">
              <span>Autocomplete API</span>
              <span className="font-mono text-slate-400">↑↓ · Enter/Tab · Esc</span>
            </div>
            {acState.items.map((it, idx) => (
              <button
                key={it.trigger}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  applyAutocomplete(idx);
                }}
                className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 transition-colors ${
                  idx === acState.activeIdx
                    ? 'bg-violet-500/25 text-white'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <code className="font-mono text-[11px] text-amber-300 truncate">{it.trigger}</code>
                <span className="text-[10px] text-slate-400 truncate shrink-0">{it.detail}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Spatial Diagnostics Quick-Fix Strip */}
      {warnDiagnostics.length > 0 && (
        <div className="px-3 py-1.5 bg-amber-500/12 border-t border-amber-400/35 flex flex-wrap items-center justify-between gap-2 shrink-0 text-[10px]">
          <div className="flex items-center gap-1.5 text-amber-200 font-medium min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">
              {warnDiagnostics.length} masalah spasial/animasi terdeteksi
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onAutoHeal && (
              <button
                type="button"
                onClick={handleAutoHeal}
                title="Jalankan kx.autoHeal() untuk merapikan posisi, arah hadap, alat terbalik & engsel secara instan"
                className="px-2 py-0.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold flex items-center gap-1 transition-colors"
              >
                <Wand2 className="w-3 h-3" />
                Auto-Rapikan
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyRepairPrompt}
              title="Salin daftar masalah & kode sebagai prompt revisi untuk ChatGPT / Claude / Gemini"
              className="px-2 py-0.5 rounded bg-[#1d2433] hover:bg-[#273045] border border-amber-400/40 text-amber-100 font-medium flex items-center gap-1 transition-colors"
            >
              {copiedRepair ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  Salin Prompt Perbaikan
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Console Output */}
      <div className="h-36 shrink-0 bg-[#0d1017] border-t border-white/10 flex flex-col">
        <div className="px-3 py-1 bg-[#141923] border-b border-white/5 flex items-center justify-between text-[10px]">
          <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
            <Terminal className="w-3 h-3 text-violet-400" />
            <span>Console Output</span>
            {lastStatus === 'ok' && <span className="text-emerald-400 font-mono">OK</span>}
            {lastStatus === 'err' && (
              <span className="text-red-400 font-mono">
                ERROR{errorLine ? ` · Baris ~${errorLine}` : ''}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setLogs([]);
              setLastStatus('idle');
              setErrorLine(null);
              setLastDiagnostics([]);
            }}
            className="text-slate-400 hover:text-slate-100"
          >
            Bersihkan
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-1.5 font-mono text-[11px] space-y-0.5">
          {logs.length === 0 ? (
            <div className="text-slate-600 italic">Kosong.</div>
          ) : (
            logs.map((entry) => (
              <div
                key={entry.id}
                className={
                  entry.level === 'error'
                    ? 'text-red-400'
                    : entry.level === 'warn'
                    ? 'text-amber-300'
                    : entry.level === 'success'
                    ? 'text-emerald-400'
                    : 'text-slate-300'
                }
              >
                {entry.timestamp && (
                  <span className="text-slate-600 mr-1.5">[{entry.timestamp}]</span>
                )}
                <span className="whitespace-pre-wrap break-words">{entry.message}</span>
              </div>
            ))
          )}
          <div ref={consoleEndRef} />
        </div>
      </div>

    </aside>
  );
};
