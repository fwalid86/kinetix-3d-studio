import React from 'react';
import { Keyboard, X } from 'lucide-react';

export interface ShortcutEntry {
  keys: string[];
  label: string;
}

export interface ShortcutGroup {
  title: string;
  items: ShortcutEntry[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Transformasi & Objek',
    items: [
      { keys: ['G'], label: 'Mode geser (Translate)' },
      { keys: ['R'], label: 'Mode putar (Rotate)' },
      { keys: ['S'], label: 'Mode skala (Scale, mode Orbit)' },
      { keys: ['L'], label: 'Ganti sumbu Global / Lokal Objek' },
      { keys: ['Shift', 'G'], label: 'Pindahkan objek terpilih ke 3D Cursor' },
      { keys: ['Ctrl', 'D'], label: 'Duplikat objek terpilih' },
      { keys: ['Ctrl', 'A'], label: 'Pilih semua objek' },
      { keys: ['Ctrl', 'G'], label: 'Grup objek terpilih' },
      { keys: ['Ctrl', 'Shift', 'G'], label: 'Lepas grup (Ungroup)' },
      { keys: ['Del'], label: 'Hapus objek terpilih' },
    ],
  },
  {
    title: 'Timeline & Keyframe',
    items: [
      { keys: ['Space'], label: 'Putar / jeda animasi' },
      { keys: ['I'], label: 'Sisipkan keyframe (objek terpilih)' },
      { keys: ['Shift', 'Klik'], label: 'Multi-select keyframe di Timeline' },
      { keys: ['Ctrl', 'Klik'], label: 'Tambah/lepas keyframe pilihan' },
      { keys: ['Ctrl', 'Z'], label: 'Undo scene / geometri' },
      { keys: ['Ctrl', 'Y'], label: 'Redo scene / geometri' },
      { keys: ['Ctrl', 'Shift', 'Z'], label: 'Alternatif Redo' },
    ],
  },
  {
    title: 'Kamera & Navigasi',
    items: [
      { keys: ['F', '.'], label: 'Fokus kamera ke objek / elemen terpilih' },
      { keys: ['Alt', 'Shift', 'Klik'], label: 'Set titik pusat orbit di permukaan 3D' },
      { keys: ['Shift', 'Klik Kanan'], label: 'Pindahkan titik 3D Cursor' },
      { keys: ['Shift', 'C'], label: 'Reset 3D Cursor & pusat orbit ke (0, 0, 0)' },
      { keys: ['WASD'], label: 'Gerak Kamera Sinema (mode Director)' },
      { keys: ['Q', 'E'], label: 'Turun / naik Kamera Sinema' },
      { keys: ['Shift', 'WASD'], label: 'Percepat gerak Kamera Sinema' },
    ],
  },
  {
    title: 'Mode Editor & Tampilan',
    items: [
      { keys: ['E'], label: 'Ekstrusi face (mode Edit Mesh)' },
      { keys: ['X', 'Del'], label: 'Hapus face / vertex / rusuk terpilih' },
      { keys: ['H'], label: 'Sembunyikan / tampilkan panel (Zen)' },
      { keys: ['Esc'], label: 'Tutup modal / batal seleksi / mode Objek' },
      { keys: ['?'], label: 'Buka panduan shortcut keyboard' },
      { keys: ['Tab', 'Enter'], label: 'Terima saran autocomplete Script Editor' },
    ],
  },
];

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] overflow-y-auto rounded-xl bg-[#12161f] border border-white/12 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 id="shortcuts-modal-title" className="font-display text-base font-semibold tracking-tight">
              Shortcut Keyboard Studio
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan shortcut"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2.5">
              <h3 className="text-sm font-semibold text-amber-300/95 pb-1.5 border-b border-white/10">
                {group.title}
              </h3>
              <ul className="space-y-2">
                {group.items.map((item) => (
                  <li
                    key={`${group.title}-${item.label}`}
                    className="flex items-center justify-between gap-3 text-xs leading-relaxed"
                  >
                    <span className="text-slate-300">{item.label}</span>
                    <span className="flex items-center gap-1 shrink-0 font-mono tabular-nums text-[11px] text-slate-100">
                      {item.keys.map((k, idx) => (
                        <React.Fragment key={k}>
                          {idx > 0 && <span className="text-slate-500">+</span>}
                          <kbd className="px-1.5 py-0.5 rounded bg-[#0b0d12] border border-white/15 text-slate-200 whitespace-nowrap">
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

        <div className="px-6 py-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
          <span>Pada macOS, gunakan tombol Cmd sebagai pengganti Ctrl.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg bg-[#1a202e] hover:bg-[#242c3f] border border-white/10 text-slate-200 font-medium transition-colors"
          >
            Tutup (Esc)
          </button>
        </div>
      </div>
    </div>
  );
};
