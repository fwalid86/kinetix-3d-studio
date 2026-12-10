import * as THREE from 'three';
import {
  Keyframe,
  ProceduralGeometrySpec,
  SceneNodeMeta,
  SubtitleCue,
  Vec3Tuple,
} from '../types/studio';
import { MotionPresetId, generateMotionPresetKeyframes } from './animationEngine';

// ============================================================================
// 1. Zero-DOM SVG Parser & SVG-to-3D Extrude Engine (Tanpa AI)
// ============================================================================

export interface SvgOutlineLayer {
  points: Array<[number, number]>;
  color: string;
}

export interface ExplainerSvgIconDef {
  id: string;
  label: string;
  category: 'bisnis' | 'teknologi' | 'edukasi' | 'peta';
  defaultColor: string;
  svg: string;
}

export const EXPLAINER_SVG_ICONS: ExplainerSvgIconDef[] = [
  {
    id: 'rocket',
    label: 'Roket Peluncuran',
    category: 'teknologi',
    defaultColor: '#f59e0b',
    svg: `<svg viewBox="0 0 24 24"><path fill="#f59e0b" d="M12 2 L16 8 L16 16 L19 20 L14 18 L12 22 L10 18 L5 20 L8 16 L8 8 Z"/><circle cx="12" cy="10" r="2.2" fill="#38bdf8"/></svg>`,
  },
  {
    id: 'money_coin',
    label: 'Koin & Finansial',
    category: 'bisnis',
    defaultColor: '#eab308',
    svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#eab308"/><polygon points="12,6 15,9.5 13.5,9.5 13.5,14.5 15,14.5 12,18 9,14.5 10.5,14.5 10.5,9.5 9,9.5" fill="#fef08a"/></svg>`,
  },
  {
    id: 'chart_growth',
    label: 'Grafik Naik',
    category: 'bisnis',
    defaultColor: '#10b981',
    svg: `<svg viewBox="0 0 24 24"><rect x="3" y="13" width="4" height="8" fill="#38bdf8"/><rect x="10" y="9" width="4" height="12" fill="#22c55e"/><rect x="17" y="4" width="4" height="17" fill="#10b981"/><polygon points="3,10 10,5 15,7 20,2 21,3.5 15.5,9 10.5,7 4,11.5" fill="#f59e0b"/></svg>`,
  },
  {
    id: 'shield_lock',
    label: 'Perisai Keamanan',
    category: 'bisnis',
    defaultColor: '#38bdf8',
    svg: `<svg viewBox="0 0 24 24"><path fill="#0284c7" d="M12 2 L20 5.5 L20 12 C20 17 16.5 20.5 12 22 C7.5 20.5 4 17 4 12 L4 5.5 Z"/><polygon points="10.8,15.5 7.5,12.2 9,10.7 10.8,12.5 15.5,7.8 17,9.3" fill="#e0f2fe"/></svg>`,
  },
  {
    id: 'briefcase',
    label: 'Tas Bisnis',
    category: 'bisnis',
    defaultColor: '#8b5cf6',
    svg: `<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2" fill="#7c3aed"/><path fill="#a78bfa" d="M8 7 L8 4 L16 4 L16 7 L14 7 L14 5.5 L10 5.5 L10 7 Z"/><rect x="10.5" y="11" width="3" height="3" fill="#fde047"/></svg>`,
  },
  {
    id: 'server_cloud',
    label: 'Cloud & Server',
    category: 'teknologi',
    defaultColor: '#38bdf8',
    svg: `<svg viewBox="0 0 24 24"><path fill="#38bdf8" d="M6 18 C3.8 18 2 16.2 2 14 C2 12 3.5 10.3 5.5 10 C6.2 6.6 9.2 4 12.8 4 C16.8 4 20 7.2 20 11.2 C21.2 11.8 22 13 22 14.5 C22 16.4 20.4 18 18.5 18 Z"/></svg>`,
  },
  {
    id: 'gear_cog',
    label: 'Roda Gigi Proses',
    category: 'teknologi',
    defaultColor: '#94a3b8',
    svg: `<svg viewBox="0 0 24 24"><path fill="#94a3b8" d="M10.5 2 L13.5 2 L14.2 5 L16.8 6.1 L19.4 4.4 L21.5 6.5 L19.8 9.1 L20.9 11.7 L23.5 12.4 L23.5 15.4 L20.7 16.1 L19.6 18.6 L21.2 21.1 L19.1 23.2 L16.6 21.6 L14 22.6 L13.3 24 L10.3 24 L9.6 21.4 L7.1 20.3 L4.5 21.9 L2.4 19.8 L4 17.3 L3 14.7 L0.5 14 L0.5 11 L3.2 10.3 L4.3 7.7 L2.7 5.2 L4.8 3.1 L7.4 4.7 L10 3.7 Z"/><circle cx="12" cy="13" r="3.4" fill="#f59e0b"/></svg>`,
  },
  {
    id: 'bolt_energy',
    label: 'Petir Energi',
    category: 'teknologi',
    defaultColor: '#facc15',
    svg: `<svg viewBox="0 0 24 24"><polygon points="13,2 4,14 11,14 9,22 20,10 13,10" fill="#facc15"/></svg>`,
  },
  {
    id: 'cpu_chip',
    label: 'Chip Prosesor',
    category: 'teknologi',
    defaultColor: '#06b6d4',
    svg: `<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2" fill="#0891b2"/><rect x="8.5" y="8.5" width="7" height="7" fill="#67e8f9"/><rect x="9" y="1.5" width="2" height="3" fill="#94a3b8"/><rect x="13" y="1.5" width="2" height="3" fill="#94a3b8"/><rect x="9" y="19.5" width="2" height="3" fill="#94a3b8"/><rect x="13" y="19.5" width="2" height="3" fill="#94a3b8"/></svg>`,
  },
  {
    id: 'lightbulb_idea',
    label: 'Lampu Ide',
    category: 'edukasi',
    defaultColor: '#fbbf24',
    svg: `<svg viewBox="0 0 24 24"><path fill="#fbbf24" d="M12 2 C8.1 2 5 5.1 5 9 C5 11.6 6.4 13.9 8.5 15.1 L9 18 L15 18 L15.5 15.1 C17.6 13.9 19 11.6 19 9 C19 5.1 15.9 2 12 2 Z"/><rect x="9" y="19" width="6" height="3" fill="#94a3b8"/></svg>`,
  },
  {
    id: 'book_edu',
    label: 'Buku Edukasi',
    category: 'edukasi',
    defaultColor: '#3b82f6',
    svg: `<svg viewBox="0 0 24 24"><path fill="#2563eb" d="M3 5 C6 4 9.5 4.5 12 6 C14.5 4.5 18 4 21 5 L21 19 C18 18 14.5 18.5 12 20 C9.5 18.5 6 18 3 19 Z"/><rect x="11.4" y="6" width="1.2" height="13.5" fill="#93c5fd"/></svg>`,
  },
  {
    id: 'heart_health',
    label: 'Jantung & Kesehatan',
    category: 'edukasi',
    defaultColor: '#f43f5e',
    svg: `<svg viewBox="0 0 24 24"><path fill="#f43f5e" d="M12 21 L10.5 19.6 C5.4 15 2 11.9 2 8.2 C2 5.2 4.4 2.8 7.4 2.8 C9.1 2.8 10.8 3.6 12 4.9 C13.2 3.6 14.9 2.8 16.6 2.8 C19.6 2.8 22 5.2 22 8.2 C22 11.9 18.6 15 13.5 19.6 Z"/></svg>`,
  },
  {
    id: 'atom_science',
    label: 'Target & Fokus Sains',
    category: 'edukasi',
    defaultColor: '#a855f7',
    svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#7e22ce"/><circle cx="12" cy="12" r="5.8" fill="#c084fc"/><circle cx="12" cy="12" r="2.4" fill="#fef08a"/></svg>`,
  },
  {
    id: 'map_pin_icon',
    label: 'Pin Lokasi',
    category: 'peta',
    defaultColor: '#ef4444',
    svg: `<svg viewBox="0 0 24 24"><path fill="#ef4444" d="M12 2 C7.8 2 4.5 5.3 4.5 9.5 C4.5 15 12 22.5 12 22.5 C12 22.5 19.5 15 19.5 9.5 C19.5 5.3 16.2 2 12 2 Z"/><circle cx="12" cy="9.5" r="3" fill="#fef2f2"/></svg>`,
  },
  {
    id: 'megaphone',
    label: 'Megafon Promosi',
    category: 'peta',
    defaultColor: '#f97316',
    svg: `<svg viewBox="0 0 24 24"><polygon points="3,10 11,8 19,4 19,18 11,14 3,13" fill="#f97316"/><polygon points="7,13.5 10,13.5 11.5,20 8.5,20" fill="#ea580c"/></svg>`,
  },
  {
    id: 'play_badge',
    label: 'Tombol Play Media',
    category: 'peta',
    defaultColor: '#ec4899',
    svg: `<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="4" fill="#db2777"/><polygon points="9.5,8 16.5,12 9.5,16" fill="#fdf2f8"/></svg>`,
  },
];

export interface StorySvgIconDef {
  id: string;
  label: string;
  tags: string[];
  defaultColor: string;
  svg: string;
}

export const STORY_SVG_ICONS: StorySvgIconDef[] = [
  {
    id: 'padi_rice',
    label: 'Bulir & Tangkai Padi',
    tags: ['padi', 'sawah', 'beras', 'panen', 'pertanian', 'rice'],
    defaultColor: '#eab308',
    svg: `<svg viewBox="0 0 24 24"><rect x="11.2" y="9" width="1.6" height="13" fill="#65a30d"/><ellipse cx="8.2" cy="14" rx="2.3" ry="1.2" fill="#eab308"/><ellipse cx="15.8" cy="14" rx="2.3" ry="1.2" fill="#eab308"/><ellipse cx="8.2" cy="10" rx="2.3" ry="1.2" fill="#facc15"/><ellipse cx="15.8" cy="10" rx="2.3" ry="1.2" fill="#facc15"/><ellipse cx="12" cy="5.5" rx="1.6" ry="2.6" fill="#fde047"/></svg>`,
  },
  {
    id: 'tunas_sprout',
    label: 'Bibit & Tunas Hijau',
    tags: ['bibit', 'benih', 'tunas', 'tanam', 'tumbuhan', 'sprout'],
    defaultColor: '#22c55e',
    svg: `<svg viewBox="0 0 24 24"><rect x="11" y="10" width="2" height="11" fill="#15803d"/><path fill="#22c55e" d="M12 11 C7 11 4 8 4 4 C8.5 4 11.5 6.5 12 11 Z"/><path fill="#4ade80" d="M12 13 C17 13 20 10 20 6 C15.5 6 12.5 8.5 12 13 Z"/><rect x="6" y="20" width="12" height="2.2" rx="1" fill="#78350f"/></svg>`,
  },
  {
    id: 'traktor_tractor',
    label: 'Traktor Pembajak',
    tags: ['traktor', 'sawah', 'bajak', 'pertanian', 'tractor'],
    defaultColor: '#ef4444',
    svg: `<svg viewBox="0 0 24 24"><path fill="#dc2626" d="M4 9 L12 9 L13 5 L19 5 L19 14 L4 14 Z"/><rect x="14.5" y="6.5" width="3" height="3.2" fill="#bae6fd"/><circle cx="7" cy="16" r="3" fill="#1e293b"/><circle cx="16.5" cy="15" r="4.2" fill="#1e293b"/><circle cx="16.5" cy="15" r="1.8" fill="#facc15"/></svg>`,
  },
  {
    id: 'cangkul_tool',
    label: 'Cangkul & Sekop',
    tags: ['cangkul', 'petani', 'olah', 'tanah', 'sawah', 'hoe'],
    defaultColor: '#94a3b8',
    svg: `<svg viewBox="0 0 24 24"><polygon points="6,3 17,14 15.5,15.5 4.5,4.5" fill="#92400e"/><polygon points="15,12 21,16 18,20 12.5,14.5" fill="#94a3b8"/></svg>`,
  },
  {
    id: 'hujan_rain',
    label: 'Awan & Air Irigasi',
    tags: ['hujan', 'air', 'awan', 'irigasi', 'sawah', 'rain', 'water'],
    defaultColor: '#38bdf8',
    svg: `<svg viewBox="0 0 24 24"><path fill="#e2e8f0" d="M6 14 C3.8 14 2 12.2 2 10 C2 8 3.5 6.4 5.5 6.1 C6.2 3.2 8.9 1.5 12 1.5 C15.6 1.5 18.5 4.3 18.7 7.8 C20.6 8.2 22 9.8 22 11.7 C22 13 21 14 19.5 14 Z"/><polygon points="7,16 5.5,21 8.5,21" fill="#38bdf8"/><polygon points="12,16 10.5,22 13.5,22" fill="#0ea5e9"/><polygon points="17,16 15.5,21 18.5,21" fill="#38bdf8"/></svg>`,
  },
  {
    id: 'matahari_sun',
    label: 'Matahari Cerah',
    tags: ['matahari', 'sinar', 'cuaca', 'panas', 'fotosintesis', 'sun'],
    defaultColor: '#facc15',
    svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5.2" fill="#facc15"/><polygon points="12,1.5 13.5,5 10.5,5" fill="#fb923c"/><polygon points="12,22.5 13.5,19 10.5,19" fill="#fb923c"/><polygon points="1.5,12 5,10.5 5,13.5" fill="#fb923c"/><polygon points="22.5,12 19,10.5 19,13.5" fill="#fb923c"/><polygon points="4.5,4.5 7.6,6.2 6.2,7.6" fill="#fb923c"/><polygon points="19.5,19.5 16.4,17.8 17.8,16.4" fill="#fb923c"/><polygon points="19.5,4.5 17.8,7.6 16.4,6.2" fill="#fb923c"/><polygon points="4.5,19.5 6.2,16.4 7.6,17.8" fill="#fb923c"/></svg>`,
  },
  {
    id: 'rumah_house',
    label: 'Rumah & Gubuk',
    tags: ['rumah', 'desa', 'gubuk', 'bangunan', 'house', 'home'],
    defaultColor: '#f97316',
    svg: `<svg viewBox="0 0 24 24"><polygon points="12,2.5 2,11 22,11" fill="#ea580c"/><rect x="5" y="11" width="14" height="10" fill="#fef3c7"/><rect x="10" y="14" width="4" height="7" fill="#78350f"/></svg>`,
  },
  {
    id: 'toko_shop',
    label: 'Pasar & Toko',
    tags: ['toko', 'pasar', 'jual', 'ekonomi', 'distribusi', 'shop'],
    defaultColor: '#0ea5e9',
    svg: `<svg viewBox="0 0 24 24"><polygon points="3,4 21,4 22.5,9 1.5,9" fill="#0284c7"/><rect x="3.5" y="9" width="17" height="11.5" fill="#e2e8f0"/><rect x="6" y="12" width="5" height="5" fill="#38bdf8"/><rect x="13" y="13" width="5" height="7.5" fill="#475569"/></svg>`,
  },
  {
    id: 'sekolah_book',
    label: 'Toga & Sekolah',
    tags: ['sekolah', 'edukasi', 'belajar', 'kampus', 'school', 'education'],
    defaultColor: '#6366f1',
    svg: `<svg viewBox="0 0 24 24"><polygon points="12,3 2,8.5 12,14 22,8.5" fill="#4f46e5"/><path fill="#818cf8" d="M6 12 L6 17.5 C8.5 19.5 15.5 19.5 18 17.5 L18 12 L12 15.2 Z"/></svg>`,
  },
  {
    id: 'medis_plus',
    label: 'Kesehatan & Medis',
    tags: ['medis', 'dokter', 'rumah sakit', 'kesehatan', 'health', 'medical'],
    defaultColor: '#ef4444',
    svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#f8fafc"/><rect x="10" y="6" width="4" height="12" fill="#ef4444"/><rect x="6" y="10" width="12" height="4" fill="#ef4444"/></svg>`,
  },
  {
    id: 'truk_delivery',
    label: 'Truk Distribusi',
    tags: ['truk', 'distribusi', 'kirim', 'logistik', 'panen', 'truck'],
    defaultColor: '#f59e0b',
    svg: `<svg viewBox="0 0 24 24"><rect x="2" y="6" width="13" height="10" fill="#f59e0b"/><polygon points="15,9 20,9 22,12 22,16 15,16" fill="#0284c7"/><circle cx="6.5" cy="17.5" r="2.5" fill="#1e293b"/><circle cx="18.5" cy="17.5" r="2.5" fill="#1e293b"/></svg>`,
  },
  {
    id: 'daur_recycle',
    label: 'Siklus Proses',
    tags: ['siklus', 'proses', 'daur', 'ulang', 'lingkungan', 'cycle'],
    defaultColor: '#10b981',
    svg: `<svg viewBox="0 0 24 24"><polygon points="12,2 17,7 14,7 14,11 10,11 10,7 7,7" fill="#10b981"/><polygon points="21,15 16,20 16,17 12,17 12,13 16,13 16,10" fill="#22c55e"/><polygon points="3,15 8,10 8,13 12,13 12,17 8,17 8,20" fill="#34d399"/></svg>`,
  },
];

function extractAttr(tag: string, attrName: string): string | null {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const m = re.exec(tag);
  return m ? (m[1] ?? m[2] ?? '') : null;
}

function sampleCubicBezier2D(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  steps = 8
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x =
      u * u * u * p0[0] +
      3 * u * u * t * p1[0] +
      3 * u * t * t * p2[0] +
      t * t * t * p3[0];
    const y =
      u * u * u * p0[1] +
      3 * u * u * t * p1[1] +
      3 * u * t * t * p2[1] +
      t * t * t * p3[1];
    pts.push([x, y]);
  }
  return pts;
}

function sampleQuadBezier2D(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  steps = 6
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0];
    const y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
    pts.push([x, y]);
  }
  return pts;
}

function sampleSvgArc2D(
  x0: number,
  y0: number,
  rxRaw: number,
  ryRaw: number,
  xAxisRotDeg: number,
  largeArcFlag: number,
  sweepFlag: number,
  x: number,
  y: number,
  steps = 10
): Array<[number, number]> {
  if (x0 === x && y0 === y) return [];
  let rx = Math.abs(rxRaw);
  let ry = Math.abs(ryRaw);
  if (rx < 1e-6 || ry < 1e-6) return [[x, y]];

  const phi = (xAxisRotDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const dx2 = (x0 - x) * 0.5;
  const dy2 = (y0 - y) * 0.5;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const lambda = x1p2 / rx2 + y1p2 / ry2;
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }

  const rxSq = rx * rx;
  const rySq = ry * ry;
  const denom = rxSq * y1p2 + rySq * x1p2;
  const num = Math.max(0, rxSq * rySq - denom);
  const sign = largeArcFlag === sweepFlag ? -1 : 1;
  const coef = sign * Math.sqrt(denom > 1e-12 ? num / denom : 0);
  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * -((ry * x1p) / rx);

  const cx = cosPhi * cxp - sinPhi * cyp + (x0 + x) * 0.5;
  const cy = sinPhi * cxp + cosPhi * cyp + (y0 + y) * 0.5;

  const vecAngle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1;
    const clamped = Math.max(-1, Math.min(1, dot / len));
    const ang = Math.acos(clamped);
    return ux * vy - uy * vx < 0 ? -ang : ang;
  };

  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;

  const theta1 = vecAngle(1, 0, ux, uy);
  let dTheta = vecAngle(ux, uy, vx, vy);
  if (!sweepFlag && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweepFlag && dTheta < 0) dTheta += Math.PI * 2;

  const pts: Array<[number, number]> = [];
  for (let i = 1; i <= steps; i++) {
    const t = theta1 + (dTheta * i) / steps;
    const px = rx * Math.cos(t);
    const py = ry * Math.sin(t);
    pts.push([
      cosPhi * px - sinPhi * py + cx,
      sinPhi * px + cosPhi * py + cy,
    ]);
  }
  return pts;
}

export function parseSvgPathDataToPolygons(d: string): Array<Array<[number, number]>> {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
  if (!tokens || tokens.length === 0) return [];

  const polygons: Array<Array<[number, number]>> = [];
  let currentPoly: Array<[number, number]> = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCtrlX = 0;
  let lastCtrlY = 0;
  let lastCmd = '';
  let cmd = '';
  let idx = 0;

  const isCmd = (tok: string) => /^[a-zA-Z]$/.test(tok);
  const nextNum = (): number => {
    if (idx >= tokens.length || isCmd(tokens[idx])) return 0;
    const val = parseFloat(tokens[idx]);
    idx++;
    return Number.isFinite(val) ? val : 0;
  };
  const nextArcFlag = (): number => {
    if (idx >= tokens.length || isCmd(tokens[idx])) return 0;
    const raw = tokens[idx];
    if (raw.length > 1 && /^[01]+$/.test(raw)) {
      const bit = Number(raw[0]);
      tokens[idx] = raw.slice(1);
      return bit;
    }
    idx++;
    return Number(raw) ? 1 : 0;
  };
  const hasMoreNumbers = () => idx < tokens.length && !isCmd(tokens[idx]);

  const flushPoly = () => {
    if (currentPoly.length >= 3) {
      polygons.push(currentPoly);
    }
    currentPoly = [];
  };

  while (idx < tokens.length) {
    if (isCmd(tokens[idx])) {
      cmd = tokens[idx];
      idx++;
    }
    if (!cmd) break;

    if (cmd === 'Z' || cmd === 'z') {
      cx = sx;
      cy = sy;
      flushPoly();
      lastCmd = cmd;
      cmd = '';
      continue;
    }

    if (!hasMoreNumbers()) break;

    switch (cmd) {
      case 'M':
      case 'm': {
        flushPoly();
        const x = nextNum();
        const y = nextNum();
        cx = cmd === 'm' ? cx + x : x;
        cy = cmd === 'm' ? cy + y : y;
        sx = cx;
        sy = cy;
        currentPoly.push([cx, cy]);
        lastCmd = cmd;
        cmd = cmd === 'm' ? 'l' : 'L';
        break;
      }
      case 'L':
      case 'l': {
        while (hasMoreNumbers()) {
          const x = nextNum();
          const y = nextNum();
          cx = cmd === 'l' ? cx + x : x;
          cy = cmd === 'l' ? cy + y : y;
          currentPoly.push([cx, cy]);
        }
        lastCmd = cmd;
        break;
      }
      case 'H':
      case 'h': {
        while (hasMoreNumbers()) {
          const x = nextNum();
          cx = cmd === 'h' ? cx + x : x;
          currentPoly.push([cx, cy]);
        }
        lastCmd = cmd;
        break;
      }
      case 'V':
      case 'v': {
        while (hasMoreNumbers()) {
          const y = nextNum();
          cy = cmd === 'v' ? cy + y : y;
          currentPoly.push([cx, cy]);
        }
        lastCmd = cmd;
        break;
      }
      case 'C':
      case 'c': {
        while (hasMoreNumbers()) {
          const x1 = nextNum();
          const y1 = nextNum();
          const x2 = nextNum();
          const y2 = nextNum();
          const x3 = nextNum();
          const y3 = nextNum();
          const p0: [number, number] = [cx, cy];
          const p1: [number, number] = cmd === 'c' ? [cx + x1, cy + y1] : [x1, y1];
          const p2: [number, number] = cmd === 'c' ? [cx + x2, cy + y2] : [x2, y2];
          const p3: [number, number] = cmd === 'c' ? [cx + x3, cy + y3] : [x3, y3];
          currentPoly.push(...sampleCubicBezier2D(p0, p1, p2, p3, 7));
          lastCtrlX = p2[0];
          lastCtrlY = p2[1];
          cx = p3[0];
          cy = p3[1];
          lastCmd = cmd;
        }
        break;
      }
      case 'S':
      case 's': {
        while (hasMoreNumbers()) {
          const x2 = nextNum();
          const y2 = nextNum();
          const x3 = nextNum();
          const y3 = nextNum();
          const isPrevCubic = /[CcSs]/.test(lastCmd);
          const p1: [number, number] = isPrevCubic
            ? [2 * cx - lastCtrlX, 2 * cy - lastCtrlY]
            : [cx, cy];
          const p2: [number, number] = cmd === 's' ? [cx + x2, cy + y2] : [x2, y2];
          const p3: [number, number] = cmd === 's' ? [cx + x3, cy + y3] : [x3, y3];
          currentPoly.push(...sampleCubicBezier2D([cx, cy], p1, p2, p3, 7));
          lastCtrlX = p2[0];
          lastCtrlY = p2[1];
          cx = p3[0];
          cy = p3[1];
          lastCmd = cmd;
        }
        break;
      }
      case 'Q':
      case 'q': {
        while (hasMoreNumbers()) {
          const x1 = nextNum();
          const y1 = nextNum();
          const x2 = nextNum();
          const y2 = nextNum();
          const p0: [number, number] = [cx, cy];
          const p1: [number, number] = cmd === 'q' ? [cx + x1, cy + y1] : [x1, y1];
          const p2: [number, number] = cmd === 'q' ? [cx + x2, cy + y2] : [x2, y2];
          currentPoly.push(...sampleQuadBezier2D(p0, p1, p2, 6));
          lastCtrlX = p1[0];
          lastCtrlY = p1[1];
          cx = p2[0];
          cy = p2[1];
          lastCmd = cmd;
        }
        break;
      }
      case 'T':
      case 't': {
        while (hasMoreNumbers()) {
          const x2 = nextNum();
          const y2 = nextNum();
          const isPrevQuad = /[QqTt]/.test(lastCmd);
          const p1: [number, number] = isPrevQuad
            ? [2 * cx - lastCtrlX, 2 * cy - lastCtrlY]
            : [cx, cy];
          const p2: [number, number] = cmd === 't' ? [cx + x2, cy + y2] : [x2, y2];
          currentPoly.push(...sampleQuadBezier2D([cx, cy], p1, p2, 6));
          lastCtrlX = p1[0];
          lastCtrlY = p1[1];
          cx = p2[0];
          cy = p2[1];
          lastCmd = cmd;
        }
        break;
      }
      case 'A':
      case 'a': {
        while (hasMoreNumbers()) {
          const rx = nextNum();
          const ry = nextNum();
          const rot = nextNum();
          const largeArc = nextArcFlag();
          const sweep = nextArcFlag();
          const nx = nextNum();
          const ny = nextNum();
          const tx = cmd === 'a' ? cx + nx : nx;
          const ty = cmd === 'a' ? cy + ny : ny;
          currentPoly.push(...sampleSvgArc2D(cx, cy, rx, ry, rot, largeArc, sweep, tx, ty, 8));
          cx = tx;
          cy = ty;
          lastCmd = cmd;
        }
        break;
      }
      default: {
        while (hasMoreNumbers()) nextNum();
        lastCmd = cmd;
        break;
      }
    }
  }
  flushPoly();
  return polygons;
}

export function parseSvgMarkupToOutlines(
  svgText: string,
  fallbackColor = '#f59e0b',
  targetWidth = 1.4
): SvgOutlineLayer[] {
  const rawLayers: SvgOutlineLayer[] = [];
  const tagRe = /<(path|rect|circle|ellipse|polygon|polyline)\b([^>]*)\/?>/gi;
  let match: RegExpExecArray | null;

  while ((match = tagRe.exec(svgText)) !== null) {
    const tag = match[1].toLowerCase();
    const attrs = match[2];
    const fillAttr = extractAttr(attrs, 'fill');
    if (fillAttr === 'none') continue;
    const color =
      fillAttr && /^#[0-9a-fA-F]{3,8}$/.test(fillAttr.trim())
        ? fillAttr.trim()
        : fallbackColor;

    if (tag === 'path') {
      const d = extractAttr(attrs, 'd');
      if (!d) continue;
      const polys = parseSvgPathDataToPolygons(d);
      polys.forEach((points) => {
        if (points.length >= 3) rawLayers.push({ points, color });
      });
    } else if (tag === 'rect') {
      const x = parseFloat(extractAttr(attrs, 'x') || '0') || 0;
      const y = parseFloat(extractAttr(attrs, 'y') || '0') || 0;
      const w = parseFloat(extractAttr(attrs, 'width') || '0') || 0;
      const h = parseFloat(extractAttr(attrs, 'height') || '0') || 0;
      if (w > 0 && h > 0) {
        rawLayers.push({
          color,
          points: [
            [x, y],
            [x + w, y],
            [x + w, y + h],
            [x, y + h],
          ],
        });
      }
    } else if (tag === 'circle' || tag === 'ellipse') {
      const cx = parseFloat(extractAttr(attrs, 'cx') || '0') || 0;
      const cy = parseFloat(extractAttr(attrs, 'cy') || '0') || 0;
      const r = parseFloat(extractAttr(attrs, 'r') || '0') || 0;
      const rx = tag === 'ellipse' ? parseFloat(extractAttr(attrs, 'rx') || '0') || r : r;
      const ry = tag === 'ellipse' ? parseFloat(extractAttr(attrs, 'ry') || '0') || r : r;
      if (rx > 0 && ry > 0) {
        const pts: Array<[number, number]> = [];
        const segs = 24;
        for (let i = 0; i < segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
        }
        rawLayers.push({ color, points: pts });
      }
    } else if (tag === 'polygon' || tag === 'polyline') {
      const pointsStr = extractAttr(attrs, 'points') || '';
      const nums = pointsStr.match(/[-+]?(?:\d*\.\d+|\d+\.?)/g)?.map(Number) || [];
      const pts: Array<[number, number]> = [];
      for (let i = 0; i + 1 < nums.length; i += 2) {
        pts.push([nums[i], nums[i + 1]]);
      }
      if (pts.length >= 3) rawLayers.push({ color, points: pts });
    }
  }

  if (rawLayers.length === 0) return [];

  // Normalize coordinates: center X, flip SVG Y (+Y up), bottom at Y = 0, scale width to targetWidth
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const layer of rawLayers) {
    for (const [x, y] of layer.points) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  const spanX = Math.max(0.001, maxX - minX);
  const spanY = Math.max(0.001, maxY - minY);
  const scale = targetWidth / Math.max(spanX, spanY);
  const midX = (minX + maxX) * 0.5;

  return rawLayers.map((layer) => ({
    color: layer.color,
    points: layer.points.map(([x, y]) => [
      Number(((x - midX) * scale).toFixed(4)),
      Number(((maxY - y) * scale).toFixed(4)),
    ]),
  }));
}

export function buildExtrudedSvgGroup(
  layers: SvgOutlineLayer[],
  options?: {
    depth?: number;
    bevel?: boolean;
    bevelThickness?: number;
    overrideColor?: string;
    name?: string;
  }
): { object: THREE.Group; primaryProceduralSpec: ProceduralGeometrySpec | null } {
  const depth = Math.max(0.04, Math.min(1.5, options?.depth ?? 0.24));
  const bevel = options?.bevel !== false;
  const bevelThickness = bevel ? Math.min(depth * 0.25, options?.bevelThickness ?? 0.025) : 0;

  const group = new THREE.Group();
  group.name = options?.name || 'Ikon SVG 3D';

  let primaryProceduralSpec: ProceduralGeometrySpec | null = null;

  layers.forEach((layer, idx) => {
    if (layer.points.length < 3) return;
    const shape = new THREE.Shape();
    shape.moveTo(layer.points[0][0], layer.points[0][1]);
    for (let i = 1; i < layer.points.length; i++) {
      shape.lineTo(layer.points[i][0], layer.points[i][1]);
    }
    shape.closePath();

    const layerDepth = idx === 0 ? depth : depth * 1.08;
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: layerDepth,
      bevelEnabled: bevel,
      bevelThickness,
      bevelSize: bevelThickness * 0.85,
      bevelSegments: bevel ? 3 : 1,
      curveSegments: 16,
    });
    // Center along Z; secondary accent layers protrude slightly forward (+Z)
    const zOffset = idx === 0 ? -layerDepth * 0.5 : -layerDepth * 0.42;
    geo.translate(0, 0, zOffset);
    geo.computeVertexNormals();
    geo.computeBoundingBox();

    const colorHex = options?.overrideColor || layer.color || '#f59e0b';
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: idx === 0 ? 0.38 : 0.24,
      metalness: idx === 0 ? 0.16 : 0.22,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    if (idx === 0) {
      primaryProceduralSpec = {
        type: 'extrude',
        outline: layer.points,
        depth,
        bevel,
        bevelThickness,
        centerZ: true,
      };
    }
  });

  // Ground bottom cleanly at Y = 0
  const box = new THREE.Box3().setFromObject(group);
  if (!box.isEmpty()) {
    group.position.set(0, -box.min.y, 0);
    group.updateMatrixWorld(true);
    // Bake grounding offset into child meshes so group pivot itself sits at Y=0
    const dy = -box.min.y;
    group.position.set(0, 0, 0);
    group.children.forEach((ch) => {
      ch.position.y += dy;
    });
  }

  return { object: group, primaryProceduralSpec };
}

// ============================================================================
// 2. Composite 3D Explainer Prop Kits (3–10 Parts per Kit, Zero AI)
// ============================================================================

export type ExplainerPropKitId =
  | 'ui_screen_card'
  | 'milestone_stairs'
  | 'server_rack_unit'
  | 'product_pedestal'
  | 'comparison_split'
  | 'process_node_pod';

export interface ExplainerPropKitMeta {
  id: ExplainerPropKitId;
  label: string;
  description: string;
  accentColor: string;
}

export const EXPLAINER_PROP_KITS: ExplainerPropKitMeta[] = [
  {
    id: 'ui_screen_card',
    label: 'Kartu UI / Layar 3D',
    description: 'Panel presentasi dengan header bar, bingkai metalik, dan dudukan',
    accentColor: '#38bdf8',
  },
  {
    id: 'milestone_stairs',
    label: 'Tangga Milestone 3-Tahap',
    description: '3 blok undakan progres bertingkat + penanda puncak',
    accentColor: '#10b981',
  },
  {
    id: 'server_rack_unit',
    label: 'Rak Server / Mesin Data',
    description: 'Unit server modular dengan LED indikator & kisi ventilasi',
    accentColor: '#06b6d4',
  },
  {
    id: 'product_pedestal',
    label: 'Panggung Showcase Produk',
    description: 'Podium bertingkat dengan cincin aksen bercahaya',
    accentColor: '#f59e0b',
  },
  {
    id: 'comparison_split',
    label: 'Panggung Before vs After',
    description: 'Dua platform kiri-kanan dengan pembatas tengah kontras',
    accentColor: '#ec4899',
  },
  {
    id: 'process_node_pod',
    label: 'Stasiun Node Proses',
    description: 'Pod heksagonal + cincin status + pilar konektor',
    accentColor: '#8b5cf6',
  },
];

export function buildExplainerPropKit(
  kitId: ExplainerPropKitId,
  accentColor?: string
): THREE.Group {
  const group = new THREE.Group();
  const accent = accentColor || EXPLAINER_PROP_KITS.find((k) => k.id === kitId)?.accentColor || '#38bdf8';

  const makeMat = (
    color: string,
    roughness: number,
    metalness: number,
    emissive?: string,
    emissiveIntensity = 0
  ) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive: emissive ? new THREE.Color(emissive) : new THREE.Color('#000000'),
      emissiveIntensity,
    });

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: Vec3Tuple,
    rot: Vec3Tuple = [0, 0, 0]
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  if (kitId === 'ui_screen_card') {
    group.name = 'Kartu UI 3D';
    // Base stand + neck + dark frame + glowing header + 3 content bars
    addPart(new THREE.CylinderGeometry(0.65, 0.72, 0.08, 28), makeMat('#334155', 0.35, 0.6), [0, 0.04, 0]);
    addPart(new THREE.CylinderGeometry(0.08, 0.1, 0.48, 16), makeMat('#475569', 0.3, 0.65), [0, 0.3, -0.05]);
    addPart(new THREE.BoxGeometry(2.35, 1.48, 0.12), makeMat('#0f172a', 0.55, 0.2), [0, 1.15, 0]);
    addPart(new THREE.BoxGeometry(2.15, 0.22, 0.05), makeMat(accent, 0.25, 0.2, accent, 0.45), [0, 1.72, 0.065]);
    addPart(new THREE.BoxGeometry(1.75, 0.16, 0.04), makeMat('#e2e8f0', 0.7, 0.05), [-0.15, 1.32, 0.065]);
    addPart(new THREE.BoxGeometry(1.4, 0.14, 0.04), makeMat('#94a3b8', 0.75, 0.05), [-0.32, 1.04, 0.065]);
    addPart(new THREE.BoxGeometry(0.65, 0.32, 0.05), makeMat(accent, 0.3, 0.15), [0.65, 0.74, 0.065]);
    return group;
  }

  if (kitId === 'milestone_stairs') {
    group.name = 'Tangga Milestone';
    // Base plinth + 3 ascending steps + glowing top diamond beacon
    addPart(new THREE.BoxGeometry(3.4, 0.1, 1.35), makeMat('#1e293b', 0.75, 0.15), [0, 0.05, 0]);
    addPart(new THREE.BoxGeometry(0.95, 0.55, 0.95), makeMat('#38bdf8', 0.45, 0.15), [-1.05, 0.375, 0]);
    addPart(new THREE.BoxGeometry(0.95, 1.05, 0.95), makeMat('#22c55e', 0.45, 0.15), [0, 0.625, 0]);
    addPart(new THREE.BoxGeometry(0.95, 1.65, 0.95), makeMat(accent, 0.35, 0.2), [1.05, 0.925, 0]);
    addPart(
      new THREE.OctahedronGeometry(0.24, 0),
      makeMat('#fde047', 0.2, 0.3, '#f59e0b', 0.6),
      [1.05, 2.05, 0]
    );
    return group;
  }

  if (kitId === 'server_rack_unit') {
    group.name = 'Rak Server Data';
    addPart(new THREE.BoxGeometry(1.15, 2.05, 0.95), makeMat('#1e293b', 0.6, 0.35), [0, 1.025, 0]);
    addPart(new THREE.BoxGeometry(1.22, 0.1, 1.02), makeMat('#0f172a', 0.45, 0.5), [0, 0.05, 0]);
    addPart(new THREE.BoxGeometry(1.22, 0.08, 1.02), makeMat('#0f172a', 0.45, 0.5), [0, 2.04, 0]);
    // 4 rack blades + glowing status LEDs
    for (let i = 0; i < 4; i++) {
      const y = 0.38 + i * 0.42;
      addPart(new THREE.BoxGeometry(0.96, 0.28, 0.06), makeMat('#334155', 0.4, 0.45), [0, y, 0.47]);
      addPart(
        new THREE.BoxGeometry(0.22, 0.06, 0.04),
        makeMat(accent, 0.2, 0.1, accent, 0.85),
        [-0.3, y, 0.5]
      );
    }
    return group;
  }

  if (kitId === 'product_pedestal') {
    group.name = 'Panggung Showcase';
    addPart(new THREE.CylinderGeometry(1.55, 1.68, 0.18, 40), makeMat('#1e293b', 0.65, 0.2), [0, 0.09, 0]);
    addPart(new THREE.CylinderGeometry(1.22, 1.32, 0.22, 40), makeMat('#334155', 0.42, 0.35), [0, 0.29, 0]);
    addPart(
      new THREE.TorusGeometry(1.23, 0.035, 12, 48),
      makeMat(accent, 0.2, 0.25, accent, 0.8),
      [0, 0.41, 0],
      [Math.PI / 2, 0, 0]
    );
    addPart(new THREE.CylinderGeometry(0.95, 1.02, 0.1, 36), makeMat('#0f172a', 0.25, 0.6), [0, 0.45, 0]);
    return group;
  }

  if (kitId === 'comparison_split') {
    group.name = 'Panggung Before-After';
    addPart(new THREE.BoxGeometry(1.65, 0.18, 1.55), makeMat('#334155', 0.72, 0.12), [-1.05, 0.09, 0]);
    addPart(new THREE.BoxGeometry(1.65, 0.18, 1.55), makeMat('#1e293b', 0.45, 0.25), [1.05, 0.09, 0]);
    addPart(new THREE.BoxGeometry(1.55, 0.05, 1.45), makeMat('#ef4444', 0.4, 0.15), [-1.05, 0.205, 0]);
    addPart(new THREE.BoxGeometry(1.55, 0.05, 1.45), makeMat('#10b981', 0.3, 0.2), [1.05, 0.205, 0]);
    addPart(new THREE.BoxGeometry(0.12, 1.35, 1.45), makeMat(accent, 0.25, 0.4, accent, 0.35), [0, 0.675, 0]);
    return group;
  }

  // process_node_pod
  group.name = 'Pod Node Proses';
  addPart(new THREE.CylinderGeometry(0.92, 1.04, 0.22, 6), makeMat('#1e293b', 0.55, 0.3), [0, 0.11, 0]);
  addPart(new THREE.CylinderGeometry(0.68, 0.74, 0.55, 6), makeMat('#334155', 0.4, 0.4), [0, 0.495, 0]);
  addPart(
    new THREE.TorusGeometry(0.72, 0.04, 10, 32),
    makeMat(accent, 0.2, 0.2, accent, 0.75),
    [0, 0.78, 0],
    [Math.PI / 2, 0, 0]
  );
  addPart(new THREE.CylinderGeometry(0.28, 0.34, 0.38, 16), makeMat(accent, 0.28, 0.35), [0, 0.96, 0]);
  return group;
}

// ============================================================================
// 3. Smart Layout & Auto-Align Engine (Tanpa AI)
// ============================================================================

export type SmartLayoutMode =
  | 'row_x'
  | 'staircase'
  | 'arc_circle'
  | 'grid_2col'
  | 'ground_floor';

export interface LayoutNodeInput {
  id: string;
  position: Vec3Tuple;
  boundsMinY: number;
  sizeX: number;
  sizeZ: number;
}

export interface LayoutNodeOutput {
  id: string;
  position: Vec3Tuple;
}

export function computeAutoLayoutTransforms(
  items: LayoutNodeInput[],
  mode: SmartLayoutMode,
  spacing = 2.4
): LayoutNodeOutput[] {
  if (items.length === 0) return [];
  const gap = Math.max(0.8, Math.min(8, Number(spacing) || 2.4));

  const groundedY = (it: LayoutNodeInput, targetFloorY = 0): number => {
    const offsetFromOrigin = it.position[1] - it.boundsMinY;
    return Number((targetFloorY + offsetFromOrigin).toFixed(3));
  };

  if (mode === 'ground_floor') {
    return items.map((it) => ({
      id: it.id,
      position: [it.position[0], groundedY(it, 0), it.position[2]],
    }));
  }

  if (mode === 'row_x') {
    const totalW = (items.length - 1) * gap;
    const startX = -totalW * 0.5;
    return items.map((it, idx) => ({
      id: it.id,
      position: [Number((startX + idx * gap).toFixed(3)), groundedY(it, 0), 0],
    }));
  }

  if (mode === 'staircase') {
    const totalW = (items.length - 1) * gap;
    const startX = -totalW * 0.5;
    return items.map((it, idx) => ({
      id: it.id,
      position: [
        Number((startX + idx * gap).toFixed(3)),
        groundedY(it, idx * 0.65),
        Number((-idx * 0.35).toFixed(3)),
      ],
    }));
  }

  if (mode === 'grid_2col') {
    const cols = 2;
    const rowCount = Math.ceil(items.length / cols);
    const startX = -gap * 0.5;
    const startZ = -((rowCount - 1) * gap) * 0.5;
    return items.map((it, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      return {
        id: it.id,
        position: [
          Number((startX + col * gap).toFixed(3)),
          groundedY(it, 0),
          Number((startZ + row * gap).toFixed(3)),
        ],
      };
    });
  }

  // arc_circle: Arrange in front-facing semi-circle arc
  const count = items.length;
  if (count === 1) {
    return [{ id: items[0].id, position: [0, groundedY(items[0], 0), 0] }];
  }
  const radius = Math.max(2.2, (count * gap) / Math.PI);
  const startAngle = -Math.PI * 0.42;
  const endAngle = Math.PI * 0.42;
  return items.map((it, idx) => {
    const frac = idx / Math.max(1, count - 1);
    const a = startAngle + frac * (endAngle - startAngle);
    return {
      id: it.id,
      position: [
        Number((Math.sin(a) * radius).toFixed(3)),
        groundedY(it, 0),
        Number((radius * 0.55 - Math.cos(a) * radius * 0.75).toFixed(3)),
      ],
    };
  });
}

// ============================================================================
// 4. Stagger Entrance & Explainer Choreography (Tanpa AI)
// ============================================================================

export function buildStaggerEntranceKeyframes(
  nodes: SceneNodeMeta[],
  opts: {
    preset: MotionPresetId;
    startTime?: number;
    stepDelay?: number;
    animDuration?: number;
    customTimes?: number[];
  }
): Record<string, Keyframe[]> {
  const startTime = Math.max(0, opts.startTime ?? 0);
  const stepDelay = Math.max(0.05, opts.stepDelay ?? 0.35);
  const animDuration = Math.max(0.35, opts.animDuration ?? 0.75);
  const result: Record<string, Keyframe[]> = {};

  nodes.forEach((node, idx) => {
    const tStart =
      opts.customTimes && typeof opts.customTimes[idx] === 'number'
        ? Math.max(0, opts.customTimes[idx])
        : Number((startTime + idx * stepDelay).toFixed(2));
    result[node.id] = generateMotionPresetKeyframes(node, opts.preset, animDuration, tStart);
  });

  return result;
}

// ============================================================================
// 5. Auto-Camera Focus Sequence Builder (Tanpa AI)
// ============================================================================

export interface CameraFocusStop {
  nodeId: string;
  center: Vec3Tuple;
  radius: number;
  startTime: number;
  holdDuration: number;
  angleDeg?: number;
  distanceMultiplier?: number;
}

export function buildAutoCameraFocusKeyframes(
  stops: CameraFocusStop[],
  options?: {
    transitionRatio?: number;
    fov?: number;
  }
): Keyframe[] {
  if (stops.length === 0) return [];
  const transitionRatio = Math.max(0.15, Math.min(0.65, options?.transitionRatio ?? 0.35));
  const fov = Math.max(25, Math.min(75, options?.fov ?? 44));
  const mkId = (i: number) => `kf_cam_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;

  const kfs: Keyframe[] = [];
  let kfIdx = 0;

  stops.forEach((stop, idx) => {
    const tStart = Math.max(0, Number(stop.startTime.toFixed(2)));
    const hold = Math.max(0.6, stop.holdDuration);
    const r = Math.max(1.2, stop.radius);
    const dist = r * (stop.distanceMultiplier ?? 3.1) + 1.2;
    const angleRad = (((stop.angleDeg ?? (idx % 2 === 0 ? 18 : -18)) * Math.PI) / 180);

    const camX = Number((stop.center[0] + Math.sin(angleRad) * dist).toFixed(3));
    const camY = Number(Math.max(0.75, stop.center[1] + r * 0.65 + 0.55).toFixed(3));
    const camZ = Number((stop.center[2] + Math.cos(angleRad) * dist).toFixed(3));
    const target: Vec3Tuple = [
      Number(stop.center[0].toFixed(3)),
      Number(stop.center[1].toFixed(3)),
      Number(stop.center[2].toFixed(3)),
    ];

    const arriveTime =
      idx === 0
        ? tStart
        : Number((tStart + Math.min(0.9, hold * transitionRatio)).toFixed(2));
    const departTime = Number((tStart + hold).toFixed(2));

    kfs.push({
      id: mkId(kfIdx++),
      time: arriveTime,
      position: [camX, camY, camZ],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      cameraTarget: target,
      cameraFov: fov,
      easing: idx === 0 ? 'easeOut' : 'easeInOut',
    });

    if (departTime - arriveTime >= 0.2) {
      // Subtle push-in drift during hold for cinematic feel
      const driftCamX = Number((stop.center[0] + Math.sin(angleRad + 0.08) * (dist * 0.92)).toFixed(3));
      const driftCamZ = Number((stop.center[2] + Math.cos(angleRad + 0.08) * (dist * 0.92)).toFixed(3));
      kfs.push({
        id: mkId(kfIdx++),
        time: departTime,
        position: [driftCamX, camY, driftCamZ],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        cameraTarget: target,
        cameraFov: Math.max(28, fov - 2),
        easing: 'easeInOut',
      });
    }
  });

  return kfs;
}

// ============================================================================
// 6. Voice-Driven Script Segmenter (100% Offline, Zero AI)
// ============================================================================

export function segmentExplainerScript(
  rawScript: string,
  options?: {
    startTime?: number;
    wordsPerSecond?: number;
    gapSeconds?: number;
    minCueDuration?: number;
  }
): SubtitleCue[] {
  const startOffset = Math.max(0, options?.startTime ?? 0.2);
  const wps = Math.max(1.2, Math.min(5, options?.wordsPerSecond ?? 2.6));
  const gapSec = Math.max(0, Math.min(2, options?.gapSeconds ?? 0.22));
  const minDur = Math.max(1.0, options?.minCueDuration ?? 1.8);

  const lines = rawScript
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  // If user pasted a single paragraph with multiple sentences, split on sentence boundaries
  const beats: string[] = [];
  if (lines.length === 1 && lines[0].length > 75) {
    const sentences = lines[0]
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    beats.push(...(sentences.length > 0 ? sentences : lines));
  } else {
    beats.push(...lines);
  }

  let cursor = startOffset;
  return beats.map((text, idx) => {
    const words = text.split(/\s+/).filter(Boolean).length;
    const estDur = Number(Math.max(minDur, words / wps + 0.45).toFixed(2));
    const startTime = Number(cursor.toFixed(2));
    const endTime = Number((startTime + estDur).toFixed(2));
    cursor = endTime + gapSec;
    return {
      id: `sub_exp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      text,
      startTime,
      endTime,
    };
  });
}
