import { decodeAudioDataUrl } from './audioSubtitleEngine';

export type BundledSfxCategoryId = 'ui' | 'action' | 'scifi' | 'reaction' | 'foley';

export interface BundledSfxCategoryMeta {
  id: BundledSfxCategoryId;
  label: string;
}

export interface BundledSfxSpec {
  id: string;
  fileName: string;
  fileUrl: string;
  label: string;
  description: string;
  category: BundledSfxCategoryId;
  duration: number;
  license: string;
  accent: string;
}

export const BUNDLED_SFX_CATEGORIES: BundledSfxCategoryMeta[] = [
  { id: 'ui', label: 'UI & Transisi' },
  { id: 'action', label: 'Aksi & Dampak' },
  { id: 'scifi', label: 'Sci-Fi & Tech' },
  { id: 'reaction', label: 'Reaksi & Drama' },
  { id: 'foley', label: 'Alam & Foley' },
];

export const DEFAULT_BUNDLED_SFX_CATALOG: BundledSfxSpec[] = [
  // UI & Transisi (10)
  {
    id: 'ui_success_chime',
    fileName: 'ui_success_chime.ogg',
    fileUrl: '/sfx/ui_success_chime.ogg',
    label: 'Success Chime',
    description: 'Nada sukses & perhatian positif',
    category: 'ui',
    duration: 1.15,
    license: 'CC0',
    accent: '#34d399',
  },
  {
    id: 'ui_win_fanfare',
    fileName: 'ui_win_fanfare.wav',
    fileUrl: '/sfx/ui_win_fanfare.wav',
    label: 'Win Fanfare',
    description: 'Jingle kemenangan / selesai level',
    category: 'ui',
    duration: 1.6,
    license: 'CC0',
    accent: '#fbbf24',
  },
  {
    id: 'ui_collect_coin',
    fileName: 'ui_collect_coin.ogg',
    fileUrl: '/sfx/ui_collect_coin.ogg',
    label: 'Collect Pop',
    description: 'Ambil koin / item / poin naik',
    category: 'ui',
    duration: 0.41,
    license: 'CC BY 4.0',
    accent: '#f59e0b',
  },
  {
    id: 'ui_typewriter_ding',
    fileName: 'ui_typewriter_ding.wav',
    fileUrl: '/sfx/ui_typewriter_ding.wav',
    label: 'Typewriter Ding',
    description: 'Lonceng mesin tik / poin kunci',
    category: 'ui',
    duration: 1.06,
    license: 'CC0',
    accent: '#38bdf8',
  },
  {
    id: 'ui_airplane_chime',
    fileName: 'ui_airplane_chime.ogg',
    fileUrl: '/sfx/ui_airplane_chime.ogg',
    label: 'Cabin Chime',
    description: 'Lonceng pengumuman bersih',
    category: 'ui',
    duration: 2.93,
    license: 'CC0',
    accent: '#60a5fa',
  },
  {
    id: 'ui_chime_bell',
    fileName: 'ui_chime_bell.wav',
    fileUrl: '/sfx/ui_chime_bell.wav',
    label: 'Bell Chime',
    description: 'Dentang lonceng lembut',
    category: 'ui',
    duration: 1.47,
    license: 'CC0',
    accent: '#2dd4bf',
  },
  {
    id: 'ui_bleep_notif',
    fileName: 'ui_bleep_notif.wav',
    fileUrl: '/sfx/ui_bleep_notif.wav',
    label: 'Digital Bleep',
    description: 'Bip notifikasi antarmuka',
    category: 'ui',
    duration: 1.0,
    license: 'CC0',
    accent: '#a78bfa',
  },
  {
    id: 'ui_save_chime',
    fileName: 'ui_save_chime.ogg',
    fileUrl: '/sfx/ui_save_chime.ogg',
    label: 'Save Confirm',
    description: 'Nada konfirmasi simpan data',
    category: 'ui',
    duration: 0.64,
    license: 'CC BY 4.0',
    accent: '#10b981',
  },
  {
    id: 'ui_rewind_whoosh',
    fileName: 'ui_rewind_whoosh.ogg',
    fileUrl: '/sfx/ui_rewind_whoosh.ogg',
    label: 'Rewind Swipe',
    description: 'Transisi mundur / kilas balik',
    category: 'ui',
    duration: 1.47,
    license: 'CC0',
    accent: '#f472b6',
  },
  {
    id: 'ui_riser_finale',
    fileName: 'ui_riser_finale.ogg',
    fileUrl: '/sfx/ui_riser_finale.ogg',
    label: 'Riser Finale',
    description: 'Tanjakan ketegangan menuju klimaks',
    category: 'ui',
    duration: 7.21,
    license: 'CC0',
    accent: '#fb7185',
  },

  // Aksi & Dampak (9)
  {
    id: 'act_explosion_boom',
    fileName: 'act_explosion_boom.ogg',
    fileUrl: '/sfx/act_explosion_boom.ogg',
    label: 'Explosion Punch',
    description: 'Ledakan cepat & bertenaga',
    category: 'action',
    duration: 1.57,
    license: 'Public Domain',
    accent: '#ef4444',
  },
  {
    id: 'act_explosion_blast',
    fileName: 'act_explosion_blast.ogg',
    fileUrl: '/sfx/act_explosion_blast.ogg',
    label: 'Heavy Blast',
    description: 'Ledakan sinematik bergema',
    category: 'action',
    duration: 2.72,
    license: 'Public Domain',
    accent: '#f97316',
  },
  {
    id: 'act_sonic_boom',
    fileName: 'act_sonic_boom.ogg',
    fileUrl: '/sfx/act_sonic_boom.ogg',
    label: 'Sonic Boom',
    description: 'Dentuman supersonik masif',
    category: 'action',
    duration: 7.35,
    license: 'CC BY 3.0',
    accent: '#fb7185',
  },
  {
    id: 'act_punch_hit',
    fileName: 'act_punch_hit.wav',
    fileUrl: '/sfx/act_punch_hit.wav',
    label: 'Punch Impact',
    description: 'Hantaman pukulan kuat',
    category: 'action',
    duration: 1.57,
    license: 'CC BY 4.0',
    accent: '#f43f5e',
  },
  {
    id: 'act_metal_bat',
    fileName: 'act_metal_bat.wav',
    fileUrl: '/sfx/act_metal_bat.wav',
    label: 'Metal Hit',
    description: 'Benturan logam / tongkat keras',
    category: 'action',
    duration: 0.48,
    license: 'CC0',
    accent: '#94a3b8',
  },
  {
    id: 'act_whoosh_air',
    fileName: 'act_whoosh_air.ogg',
    fileUrl: '/sfx/act_whoosh_air.ogg',
    label: 'Air Whoosh',
    description: 'Hembusan cepat objek lewat',
    category: 'action',
    duration: 1.0,
    license: 'CC0',
    accent: '#38bdf8',
  },
  {
    id: 'act_boing_spring',
    fileName: 'act_boing_spring.ogg',
    fileUrl: '/sfx/act_boing_spring.ogg',
    label: 'Cartoon Boing',
    description: 'Pantulan pegas kartun',
    category: 'action',
    duration: 3.62,
    license: 'CC BY 4.0',
    accent: '#facc15',
  },
  {
    id: 'act_spring_jump',
    fileName: 'act_spring_jump.ogg',
    fileUrl: '/sfx/act_spring_jump.ogg',
    label: 'Spring Slide',
    description: 'Lompatan elastis ke atas',
    category: 'action',
    duration: 1.34,
    license: 'CC0',
    accent: '#4ade80',
  },
  {
    id: 'act_retro_jump',
    fileName: 'act_retro_jump.ogg',
    fileUrl: '/sfx/act_retro_jump.ogg',
    label: 'Retro Jump',
    description: 'Efek lompat game 16-bit',
    category: 'action',
    duration: 2.77,
    license: 'Public Domain',
    accent: '#a855f7',
  },

  // Sci-Fi & Tech (8)
  {
    id: 'sci_laser_beam',
    fileName: 'sci_laser_beam.mp3',
    fileUrl: '/sfx/sci_laser_beam.mp3',
    label: 'Laser Beam',
    description: 'Tembakan energi laser futuristik',
    category: 'scifi',
    duration: 4.08,
    license: 'CC BY 4.0',
    accent: '#22d3ee',
  },
  {
    id: 'sci_laser_zap',
    fileName: 'sci_laser_zap.wav',
    fileUrl: '/sfx/sci_laser_zap.wav',
    label: 'Laser Zap',
    description: 'Tembakan laser singkat cepat',
    category: 'scifi',
    duration: 0.5,
    license: 'CC BY 4.0',
    accent: '#38bdf8',
  },
  {
    id: 'sci_laser_blast',
    fileName: 'sci_laser_blast.wav',
    fileUrl: '/sfx/sci_laser_blast.wav',
    label: 'Heavy Laser',
    description: 'Meriam plasma & energi berat',
    category: 'scifi',
    duration: 1.5,
    license: 'CC BY 4.0',
    accent: '#818cf8',
  },
  {
    id: 'sci_alien_scanner',
    fileName: 'sci_alien_scanner.ogg',
    fileUrl: '/sfx/sci_alien_scanner.ogg',
    label: 'Sci-Fi Scanner',
    description: 'Pemindai radar & teknologi alien',
    category: 'scifi',
    duration: 1.91,
    license: 'CC BY-SA',
    accent: '#34d399',
  },
  {
    id: 'sci_tech_beep',
    fileName: 'sci_tech_beep.wav',
    fileUrl: '/sfx/sci_tech_beep.wav',
    label: 'Tech Computer',
    description: 'Bunyi sistem komputer / HUD',
    category: 'scifi',
    duration: 3.2,
    license: 'CC BY-SA 4.0',
    accent: '#06b6d4',
  },
  {
    id: 'sci_portal_warp',
    fileName: 'sci_portal_warp.ogg',
    fileUrl: '/sfx/sci_portal_warp.ogg',
    label: 'Portal Warp',
    description: 'Teleportasi / gerbang dimensi',
    category: 'scifi',
    duration: 1.43,
    license: 'CC BY 4.0',
    accent: '#c084fc',
  },
  {
    id: 'sci_glitch_noise',
    fileName: 'sci_glitch_noise.ogg',
    fileUrl: '/sfx/sci_glitch_noise.ogg',
    label: 'Digital Glitch',
    description: 'Gangguan sinyal & efek error',
    category: 'scifi',
    duration: 4.47,
    license: 'CC BY 4.0',
    accent: '#f472b6',
  },
  {
    id: 'sci_power_slide',
    fileName: 'sci_power_slide.ogg',
    fileUrl: '/sfx/sci_power_slide.ogg',
    label: 'Power Slide',
    description: 'Luncuran energi cepat',
    category: 'scifi',
    duration: 0.74,
    license: 'CC BY 4.0',
    accent: '#2dd4bf',
  },

  // Reaksi & Drama (7)
  {
    id: 'rx_dun_dun_duuun',
    fileName: 'rx_dun_dun_duuun.ogg',
    fileUrl: '/sfx/rx_dun_dun_duuun.ogg',
    label: 'Dun Dun Duuun!',
    description: 'Plot twist dramatis ikonik',
    category: 'reaction',
    duration: 4.53,
    license: 'CC BY 4.0',
    accent: '#fb7185',
  },
  {
    id: 'rx_applause_crowd',
    fileName: 'rx_applause_crowd.wav',
    fileUrl: '/sfx/rx_applause_crowd.wav',
    label: 'Crowd Applause',
    description: 'Tepuk tangan penonton meriah',
    category: 'reaction',
    duration: 6.32,
    license: 'CC0',
    accent: '#fbbf24',
  },
  {
    id: 'rx_clapping_hurray',
    fileName: 'rx_clapping_hurray.ogg',
    fileUrl: '/sfx/rx_clapping_hurray.ogg',
    label: 'Cheering Hurray',
    description: 'Sorak gembira & tepuk tangan',
    category: 'reaction',
    duration: 9.8,
    license: 'Public Domain',
    accent: '#34d399',
  },
  {
    id: 'rx_cash_register',
    fileName: 'rx_cash_register.ogg',
    fileUrl: '/sfx/rx_cash_register.ogg',
    label: 'Cha-Ching!',
    description: 'Mesin kasir / profit & keuangan',
    category: 'reaction',
    duration: 2.23,
    license: 'Public Domain',
    accent: '#10b981',
  },
  {
    id: 'rx_whistle_referee',
    fileName: 'rx_whistle_referee.wav',
    fileUrl: '/sfx/rx_whistle_referee.wav',
    label: 'Referee Whistle',
    description: 'Peluit wasit / tanda mulai-henti',
    category: 'reaction',
    duration: 3.33,
    license: 'CC0',
    accent: '#38bdf8',
  },
  {
    id: 'rx_alarm_clock',
    fileName: 'rx_alarm_clock.mp3',
    fileUrl: '/sfx/rx_alarm_clock.mp3',
    label: 'Alarm Clock',
    description: 'Dering jam weker klasik',
    category: 'reaction',
    duration: 5.98,
    license: 'CC0',
    accent: '#f97316',
  },
  {
    id: 'rx_wilhelm_scream',
    fileName: 'rx_wilhelm_scream.ogg',
    fileUrl: '/sfx/rx_wilhelm_scream.ogg',
    label: 'Wilhelm Scream',
    description: 'Teriakan komedi film klasik',
    category: 'reaction',
    duration: 1.62,
    license: 'CC0',
    accent: '#f43f5e',
  },

  // Alam & Foley (10)
  {
    id: 'fol_camera_focus',
    fileName: 'fol_camera_focus.ogg',
    fileUrl: '/sfx/fol_camera_focus.ogg',
    label: 'Camera Focus',
    description: 'Bip autofokus lensa kamera',
    category: 'foley',
    duration: 0.36,
    license: 'CC0',
    accent: '#38bdf8',
  },
  {
    id: 'fol_camera_shutter',
    fileName: 'fol_camera_shutter.ogg',
    fileUrl: '/sfx/fol_camera_shutter.ogg',
    label: 'Camera Shutter',
    description: 'Jepretan kamera SLR mekanik',
    category: 'foley',
    duration: 3.84,
    license: 'CC BY-SA 3.0',
    accent: '#cbd5e1',
  },
  {
    id: 'fol_laptop_typing',
    fileName: 'fol_laptop_typing.wav',
    fileUrl: '/sfx/fol_laptop_typing.wav',
    label: 'Keyboard Typing',
    description: 'Suara mengetik keyboard laptop',
    category: 'foley',
    duration: 4.0,
    license: 'CC0',
    accent: '#94a3b8',
  },
  {
    id: 'fol_soda_can_open',
    fileName: 'fol_soda_can_open.ogg',
    fileUrl: '/sfx/fol_soda_can_open.ogg',
    label: 'Soda Can Fizz',
    description: 'Buka kaleng minuman bersoda',
    category: 'foley',
    duration: 1.67,
    license: 'CC BY 3.0',
    accent: '#22d3ee',
  },
  {
    id: 'fol_cupboard_door',
    fileName: 'fol_cupboard_door.ogg',
    fileUrl: '/sfx/fol_cupboard_door.ogg',
    label: 'Door Thud',
    description: 'Pintu lemari tertutup rapat',
    category: 'foley',
    duration: 0.24,
    license: 'CC BY-SA 3.0',
    accent: '#d97706',
  },
  {
    id: 'fol_rain_thunder',
    fileName: 'fol_rain_thunder.ogg',
    fileUrl: '/sfx/fol_rain_thunder.ogg',
    label: 'Rain & Thunder',
    description: 'Hujan deras disertai petir',
    category: 'foley',
    duration: 8.93,
    license: 'CC BY-SA 3.0',
    accent: '#60a5fa',
  },
  {
    id: 'fol_rain_steady',
    fileName: 'fol_rain_steady.ogg',
    fileUrl: '/sfx/fol_rain_steady.ogg',
    label: 'Steady Rain',
    description: 'Suasana rintik hujan tenang',
    category: 'foley',
    duration: 10.33,
    license: 'Public Domain',
    accent: '#38bdf8',
  },
  {
    id: 'fol_strong_wind',
    fileName: 'fol_strong_wind.ogg',
    fileUrl: '/sfx/fol_strong_wind.ogg',
    label: 'Strong Wind',
    description: 'Hembusan angin kencang badai',
    category: 'foley',
    duration: 5.59,
    license: 'CC BY-SA 4.0',
    accent: '#2dd4bf',
  },
  {
    id: 'fol_bubble_pop',
    fileName: 'fol_bubble_pop.ogg',
    fileUrl: '/sfx/fol_bubble_pop.ogg',
    label: 'Water Bubbles',
    description: 'Gelembung air meletup',
    category: 'foley',
    duration: 2.09,
    license: 'CC BY-SA 3.0',
    accent: '#67e8f9',
  },
  {
    id: 'fol_car_horn_doppler',
    fileName: 'fol_car_horn_doppler.ogg',
    fileUrl: '/sfx/fol_car_horn_doppler.ogg',
    label: 'Car Horn Doppler',
    description: 'Klakson mobil melaju cepat',
    category: 'foley',
    duration: 2.04,
    license: 'CC BY-SA 3.0',
    accent: '#facc15',
  },
];

const bundledSfxDataCache = new Map<string, Promise<{ dataUrl: string; duration: number }>>();

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca data audio SFX bawaan.'));
    reader.readAsDataURL(blob);
  });
}

export function loadBundledSfxAsDataUrl(
  spec: BundledSfxSpec
): Promise<{ dataUrl: string; duration: number }> {
  const existing = bundledSfxDataCache.get(spec.id);
  if (existing) return existing;

  const task = (async () => {
    const res = await fetch(spec.fileUrl);
    if (!res.ok) {
      throw new Error(`Gagal memuat aset SFX "${spec.label}" (HTTP ${res.status}).`);
    }
    const blob = await res.blob();
    const dataUrl = await blobToDataUrl(blob);
    let duration = spec.duration;
    try {
      const buf = await decodeAudioDataUrl(dataUrl);
      if (Number.isFinite(buf.duration) && buf.duration > 0) {
        duration = Number(buf.duration.toFixed(2));
      }
    } catch {
      // Fall back to catalog duration if WebAudio decode is unavailable
    }
    return { dataUrl, duration };
  })().catch((err) => {
    bundledSfxDataCache.delete(spec.id);
    throw err;
  });

  bundledSfxDataCache.set(spec.id, task);
  return task;
}
