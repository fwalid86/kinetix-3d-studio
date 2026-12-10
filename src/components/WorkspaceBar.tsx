import React from 'react';
import {
  Box,
  Brush,
  Camera,
  Clapperboard,
  Code2,
  Film,
  Grid3X3,
  Hammer,
  LayoutGrid,
  Network,
  Palette,
  Sparkles,
} from 'lucide-react';
import { BlenderWorkspaceId } from '../types/studio';

export interface WorkspaceMeta {
  id: BlenderWorkspaceId;
  label: string;
  tooltip: string;
  accent: string;
  icon: React.FC<{ className?: string }>;
}

export const BLENDER_WORKSPACES: WorkspaceMeta[] = [
  {
    id: 'layout',
    label: 'Layout',
    tooltip: 'Ruang kerja umum untuk menata posisi objek, kamera, dan pencahayaan (Object Mode)',
    accent: 'text-amber-300 border-amber-400 bg-amber-500/15',
    icon: LayoutGrid,
  },
  {
    id: 'explainer',
    label: 'Explainer',
    tooltip: 'Ruang kerja khusus video explainer & storytelling cepat 100% tanpa AI (diorama, ikon SVG, stagger & naskah)',
    accent: 'text-amber-300 border-amber-400 bg-amber-500/20',
    icon: Clapperboard,
  },
  {
    id: 'modeling',
    label: 'Modeling',
    tooltip: 'Fokus membentuk & memodifikasi struktur mesh (otomatis masuk Edit Mode)',
    accent: 'text-sky-300 border-sky-400 bg-sky-500/15',
    icon: Box,
  },
  {
    id: 'sculpting',
    label: 'Sculpting',
    tooltip: 'Memahat bentuk organik secara detail dengan kuas (otomatis masuk Sculpt Mode)',
    accent: 'text-rose-300 border-rose-400 bg-rose-500/15',
    icon: Hammer,
  },
  {
    id: 'uv_editing',
    label: 'UV Editing',
    tooltip: 'Membagi layar 3D Viewport & UV Editor untuk membentangkan kulit tekstur 3D',
    accent: 'text-amber-300 border-amber-400 bg-amber-500/15',
    icon: Grid3X3,
  },
  {
    id: 'texture_paint',
    label: 'Texture Paint',
    tooltip: 'Melukis warna/tekstur langsung di atas permukaan model 3D maupun kanvas 2D',
    accent: 'text-pink-300 border-pink-400 bg-pink-500/15',
    icon: Brush,
  },
  {
    id: 'shading',
    label: 'Shading',
    tooltip: 'Menyusun node material untuk kilau logam, kaca, kekasaran & tekstur',
    accent: 'text-emerald-300 border-emerald-400 bg-emerald-500/15',
    icon: Palette,
  },
  {
    id: 'animation',
    label: 'Animation',
    tooltip: 'Menampilkan timeline & dope sheet diperluas untuk keyframe pergerakan',
    accent: 'text-indigo-300 border-indigo-400 bg-indigo-500/15',
    icon: Film,
  },
  {
    id: 'rendering',
    label: 'Rendering',
    tooltip: 'Pratinjau & export hasil akhir gambar PNG atau video setelah kalkulasi cahaya',
    accent: 'text-cyan-300 border-cyan-400 bg-cyan-500/15',
    icon: Camera,
  },
  {
    id: 'compositing',
    label: 'Compositing',
    tooltip: 'Mengolah hasil render dengan glow/bloom, koreksi warna & depth of field',
    accent: 'text-fuchsia-300 border-fuchsia-400 bg-fuchsia-500/15',
    icon: Sparkles,
  },
  {
    id: 'geometry_nodes',
    label: 'Geometry Nodes',
    tooltip: 'Membuat & memodifikasi bentuk 3D prosedural menggunakan jaringan node',
    accent: 'text-teal-300 border-teal-400 bg-teal-500/15',
    icon: Network,
  },
  {
    id: 'scripting',
    label: 'Scripting',
    tooltip: 'Menulis & menjalankan script otomasi scene (bpy + kx + THREE)',
    accent: 'text-violet-300 border-violet-400 bg-violet-500/15',
    icon: Code2,
  },
];

interface WorkspaceBarProps {
  activeWorkspace: BlenderWorkspaceId;
  onSelectWorkspace: (id: BlenderWorkspaceId) => void;
}

export const WorkspaceBar: React.FC<WorkspaceBarProps> = ({
  activeWorkspace,
  onSelectWorkspace,
}) => {
  return (
    <nav
      aria-label="Blender Workspaces"
      className="h-9 px-3 bg-[#10141d] border-b border-white/10 flex items-center gap-1 overflow-x-auto shrink-0"
    >
      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mr-1.5 shrink-0 hidden md:inline">
        Workspace:
      </span>
      {BLENDER_WORKSPACES.map((ws) => {
        const Icon = ws.icon;
        const active = activeWorkspace === ws.id;
        return (
          <button
            key={ws.id}
            type="button"
            title={ws.tooltip}
            onClick={() => onSelectWorkspace(ws.id)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap border transition-colors shrink-0 ${
              active
                ? `${ws.accent} font-semibold shadow-sm`
                : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/5'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{ws.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
