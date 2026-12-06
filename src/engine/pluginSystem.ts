import * as THREE from 'three';
import { StudioPluginDefinition } from '../types/studio';

const STORAGE_KEY = 'kinetix_studio_plugins_v1';

export const BUILTIN_PLUGINS: StudioPluginDefinition[] = [
  {
    id: 'plugin_scifi_modular',
    name: 'Sci-Fi Modular Prop Kit',
    version: '1.2.0',
    author: 'Kinetix Ecosystem',
    description: 'Menambahkan aset reaktor energi, menara satelit, dan gerbang portal futuristik ke pustaka drag-and-drop.',
    enabled: true,
    builtIn: true,
    assets: [
      {
        key: 'scifi_reactor',
        name: 'Reaktor Inti Energi',
        description: 'Kapsul reaktor dengan cincin elektromagnetik menyala',
        parts: [
          { geometry: 'cylinder', args: [0.65, 0.8, 0.3, 24], position: [0, 0.15, 0], color: '#334155', metalness: 0.85, roughness: 0.28 },
          { geometry: 'cylinder', args: [0.32, 0.32, 1.5, 24], position: [0, 1.05, 0], color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 1.4, roughness: 0.15 },
          { geometry: 'torus', args: [0.58, 0.07, 16, 36], position: [0, 0.75, 0], rotation: [Math.PI / 2, 0, 0], color: '#94a3b8', metalness: 0.92, roughness: 0.2 },
          { geometry: 'torus', args: [0.58, 0.07, 16, 36], position: [0, 1.35, 0], rotation: [Math.PI / 2, 0, 0], color: '#94a3b8', metalness: 0.92, roughness: 0.2 },
          { geometry: 'cylinder', args: [0.6, 0.5, 0.25, 24], position: [0, 1.9, 0], color: '#1e293b', metalness: 0.85, roughness: 0.3 },
        ],
      },
      {
        key: 'scifi_satellite',
        name: 'Satelit Relay Orbit',
        description: 'Modul satelit dengan panel surya ganda & antena parabola',
        parts: [
          { geometry: 'box', args: [0.6, 0.6, 0.7], position: [0, 1.1, 0], color: '#cbd5e1', metalness: 0.88, roughness: 0.25 },
          { geometry: 'box', args: [1.6, 0.04, 0.52], position: [-1.15, 1.1, 0], color: '#1d4ed8', metalness: 0.5, roughness: 0.2 },
          { geometry: 'box', args: [1.6, 0.04, 0.52], position: [1.15, 1.1, 0], color: '#1d4ed8', metalness: 0.5, roughness: 0.2 },
          { geometry: 'cone', args: [0.42, 0.35, 24], position: [0, 1.58, 0], rotation: [Math.PI, 0, 0], color: '#e2e8f0', metalness: 0.85, roughness: 0.2 },
          { geometry: 'cylinder', args: [0.04, 0.08, 0.8, 12], position: [0, 0.4, 0], color: '#475569', metalness: 0.8 },
        ],
      },
    ],
  },
  {
    id: 'plugin_arch_furniture',
    name: 'Architectural Furniture Pack',
    version: '1.0.4',
    author: 'Nordic Form Labs',
    description: 'Set furnitur studio interior: kursi desainer modern & meja kopi minimalis.',
    enabled: false,
    builtIn: true,
    assets: [
      {
        key: 'nordic_chair',
        name: 'Kursi Lounge Minimalis',
        description: 'Kursi kayu & bantalan kain dengan sandaran ergonomis',
        parts: [
          { geometry: 'box', args: [0.85, 0.12, 0.8], position: [0, 0.55, 0], color: '#d97706', roughness: 0.75, metalness: 0.05 },
          { geometry: 'box', args: [0.85, 0.68, 0.12], position: [0, 0.92, -0.36], rotation: [-0.15, 0, 0], color: '#d97706', roughness: 0.75, metalness: 0.05 },
          { geometry: 'cylinder', args: [0.04, 0.03, 0.55, 12], position: [-0.36, 0.27, 0.34], color: '#1e293b', metalness: 0.7 },
          { geometry: 'cylinder', args: [0.04, 0.03, 0.55, 12], position: [0.36, 0.27, 0.34], color: '#1e293b', metalness: 0.7 },
          { geometry: 'cylinder', args: [0.04, 0.03, 0.55, 12], position: [-0.36, 0.27, -0.34], color: '#1e293b', metalness: 0.7 },
          { geometry: 'cylinder', args: [0.04, 0.03, 0.55, 12], position: [0.36, 0.27, -0.34], color: '#1e293b', metalness: 0.7 },
        ],
      },
      {
        key: 'arch_coffee_table',
        name: 'Meja Kopi Bundar',
        description: 'Meja bundar dengan kaki tripod baja',
        parts: [
          { geometry: 'cylinder', args: [0.95, 0.95, 0.08, 36], position: [0, 0.58, 0], color: '#e2e8f0', roughness: 0.35, metalness: 0.1 },
          { geometry: 'cylinder', args: [0.04, 0.03, 0.58, 12], position: [0, 0.29, 0.5], rotation: [-0.2, 0, 0], color: '#0f172a', metalness: 0.85 },
          { geometry: 'cylinder', args: [0.04, 0.03, 0.58, 12], position: [-0.43, 0.29, -0.25], rotation: [0.15, 0, 0.2], color: '#0f172a', metalness: 0.85 },
          { geometry: 'cylinder', args: [0.04, 0.03, 0.58, 12], position: [0.43, 0.29, -0.25], rotation: [0.15, 0, -0.2], color: '#0f172a', metalness: 0.85 },
        ],
      },
    ],
  },
];

export const PLUGIN_STARTER_JSON = `{
  "id": "plugin_custom_trophy",
  "name": "Custom Trophy & Neon Sign Pack",
  "version": "1.0.0",
  "author": "Studio Creator",
  "description": "Contoh plugin JSON kustom untuk menambahkan piala emas dan totem neon ke studio.",
  "enabled": true,
  "assets": [
    {
      "key": "golden_trophy",
      "name": "Piala Kejuaraan Emas",
      "description": "Piala metalik emas dengan alas marmer gelap",
      "parts": [
        { "geometry": "box", "args": [0.75, 0.22, 0.75], "position": [0, 0.11, 0], "color": "#1e293b", "roughness": 0.3, "metalness": 0.2 },
        { "geometry": "cylinder", "args": [0.14, 0.24, 0.45, 24], "position": [0, 0.44, 0], "color": "#f59e0b", "roughness": 0.15, "metalness": 0.95 },
        { "geometry": "cone", "args": [0.48, 0.72, 28], "position": [0, 0.95, 0], "rotation": [3.14159, 0, 0], "color": "#fbbf24", "roughness": 0.15, "metalness": 0.95 },
        { "geometry": "sphere", "args": [0.18, 20], "position": [0, 1.38, 0], "color": "#fde68a", "emissive": "#f59e0b", "emissiveIntensity": 0.6 }
      ]
    }
  ]
}`;

export const PLUGIN_STARTER_JS = `// Kinetix 3D Studio JS Plugin Example
// Daftarkan plugin ke window.KinetixPluginAPI.register(...)
window.KinetixPluginAPI.register({
  id: 'plugin_js_crystal_obelisk',
  name: 'Crystal Obelisk JS Plugin',
  version: '1.0.0',
  author: 'External JS Developer',
  description: 'Plugin berbasis JavaScript yang mendaftarkan kristal energi.',
  enabled: true,
  assets: [
    {
      key: 'crystal_obelisk',
      name: 'Obelisk Kristal',
      description: 'Menara kristal bercahaya dengan alas batu',
      parts: [
        { geometry: 'cylinder', args: [0.65, 0.75, 0.28, 6], position: [0, 0.14, 0], color: '#334155', roughness: 0.7 },
        { geometry: 'cone', args: [0.38, 1.7, 6], position: [0, 1.1, 0], color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 1.1, roughness: 0.15, metalness: 0.2 }
      ]
    }
  ]
});`;

export function loadStoredPlugins(): StudioPluginDefinition[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return BUILTIN_PLUGINS;
    const saved = JSON.parse(raw) as StudioPluginDefinition[];
    // Merge built-in defaults if missing
    const map = new Map<string, StudioPluginDefinition>();
    BUILTIN_PLUGINS.forEach((p) => map.set(p.id, p));
    saved.forEach((p) => map.set(p.id, p));
    return Array.from(map.values());
  } catch {
    return BUILTIN_PLUGINS;
  }
}

export function saveStoredPlugins(plugins: StudioPluginDefinition[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plugins));
  } catch {
    // ignore storage quota issues
  }
}

export function parsePluginInput(rawText: string): StudioPluginDefinition {
  const trimmed = rawText.trim();
  if (!trimmed) throw new Error('Isi plugin tidak boleh kosong.');

  // 1. Try JSON manifest first
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as Partial<StudioPluginDefinition>;
    if (!parsed.id || !parsed.name || !Array.isArray(parsed.assets)) {
      throw new Error('JSON plugin wajib memiliki properti "id", "name", dan array "assets".');
    }
    return {
      id: parsed.id,
      name: parsed.name,
      version: parsed.version || '1.0.0',
      author: parsed.author || 'Kustom',
      description: parsed.description || 'Plugin aset eksternal',
      enabled: parsed.enabled ?? true,
      builtIn: false,
      assets: parsed.assets,
      sourceCode: trimmed,
    };
  }

  // 2. Evaluate JS plugin calling window.KinetixPluginAPI.register(...)
  let captured: StudioPluginDefinition | null = null;
  const api = {
    THREE,
    register: (def: StudioPluginDefinition) => {
      captured = def;
    },
  };
  const win = window as unknown as { KinetixPluginAPI?: typeof api };
  const prevApi = win.KinetixPluginAPI;
  win.KinetixPluginAPI = api;
  try {
    const fn = new Function('KinetixPluginAPI', 'THREE', trimmed);
    fn(api, THREE);
  } finally {
    if (prevApi) win.KinetixPluginAPI = prevApi;
    else delete win.KinetixPluginAPI;
  }

  if (!captured) {
    throw new Error('Kode JS plugin harus memanggil window.KinetixPluginAPI.register({ id, name, assets })');
  }

  const def = captured as StudioPluginDefinition;
  if (!def.id || !def.name || !Array.isArray(def.assets)) {
    throw new Error('Definisi plugin tidak lengkap.');
  }
  return {
    ...def,
    version: def.version || '1.0.0',
    author: def.author || 'JS Developer',
    description: def.description || 'Plugin JS eksternal',
    enabled: true,
    builtIn: false,
    sourceCode: trimmed,
  };
}
