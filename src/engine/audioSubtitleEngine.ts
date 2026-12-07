import { SubtitleConfig, SubtitleCue, TtsProviderId } from '../types/studio';

export interface TtsProviderInfo {
  id: TtsProviderId;
  name: string;
  tier: 'free' | 'paid';
  badge: string;
  configured: boolean;
  description: string;
}

export interface TtsVoiceOption {
  id: string;
  label: string;
  lang: string;
}

export const TTS_VOICES_BY_PROVIDER: Record<TtsProviderId, TtsVoiceOption[]> = {
  edge_free: [
    { id: 'id-ID-ArdiNeural', label: 'Ardi — Pria Indonesia (Natural)', lang: 'id-ID' },
    { id: 'id-ID-GadisNeural', label: 'Gadis — Wanita Indonesia (Natural)', lang: 'id-ID' },
    { id: 'ms-MY-OsmanNeural', label: 'Osman — Pria Melayu', lang: 'ms-MY' },
    { id: 'ms-MY-YasminNeural', label: 'Yasmin — Wanita Melayu', lang: 'ms-MY' },
    { id: 'en-US-AndrewNeural', label: 'Andrew — Pria English (Storyteller)', lang: 'en-US' },
    { id: 'en-US-AriaNeural', label: 'Aria — Wanita English (Natural)', lang: 'en-US' },
    { id: 'en-US-GuyNeural', label: 'Guy — Pria English (Berita)', lang: 'en-US' },
    { id: 'en-US-JennyNeural', label: 'Jenny — Wanita English (Ramah)', lang: 'en-US' },
  ],
  gemini_lite: [
    { id: 'Kore', label: 'Kore — Jelas & Profesional', lang: 'Multi' },
    { id: 'Puck', label: 'Puck — Antusias & Dinamis', lang: 'Multi' },
    { id: 'Charon', label: 'Charon — Berat & Berwibawa', lang: 'Multi' },
    { id: 'Fenrir', label: 'Fenrir — Tegas & Dramatis', lang: 'Multi' },
    { id: 'Zephyr', label: 'Zephyr — Lembut & Hangat', lang: 'Multi' },
  ],
  gemini_pro: [
    { id: 'Puck', label: 'Puck — Ekspresif Storytelling', lang: 'Multi' },
    { id: 'Kore', label: 'Kore — Narator Dokumenter', lang: 'Multi' },
    { id: 'Charon', label: 'Charon — Suara Dalam / Sejarah', lang: 'Multi' },
    { id: 'Fenrir', label: 'Fenrir — Aksi & Epik', lang: 'Multi' },
    { id: 'Zephyr', label: 'Zephyr — Tenang & Edukatif', lang: 'Multi' },
  ],
  openai_paid: [
    { id: 'nova', label: 'Nova — Hangat & Cerah', lang: 'Multi' },
    { id: 'onyx', label: 'Onyx — Berat & Dokumenter', lang: 'Multi' },
    { id: 'alloy', label: 'Alloy — Netral & Seimbang', lang: 'Multi' },
    { id: 'echo', label: 'Echo — Pria Natural', lang: 'Multi' },
    { id: 'fable', label: 'Fable — Pencerita', lang: 'Multi' },
    { id: 'shimmer', label: 'Shimmer — Jernih & Ramah', lang: 'Multi' },
  ],
  elevenlabs_paid: [
    { id: '21m00Tcm4TlvDq8ikWAM', label: 'Rachel — Wanita Narator', lang: 'Multi' },
    { id: 'pNInz6obpgDQGcFmaJgB', label: 'Adam — Pria Dokumenter', lang: 'Multi' },
    { id: 'EXAVITQu4vr4xnSDxMaL', label: 'Bella — Lembut & Ekspresif', lang: 'Multi' },
    { id: 'ErXwobaYiN019PkySvjV', label: 'Antoni — Pria Energik', lang: 'Multi' },
  ],
};

export const DEFAULT_TTS_PROVIDERS: TtsProviderInfo[] = [
  {
    id: 'edge_free',
    name: 'Edge Neural TTS',
    tier: 'free',
    badge: 'Gratis Unlimited',
    configured: true,
    description: 'Suara neural natural Bahasa Indonesia & Inggris tanpa kuota/API key.',
  },
  {
    id: 'gemini_lite',
    name: 'Gemini 3.8 Flash Lite TTS',
    tier: 'paid',
    badge: 'AI Cepat',
    configured: true,
    description: 'Suara AI natural dengan arahan gaya narasi (news, santai, dramatis).',
  },
  {
    id: 'gemini_pro',
    name: 'Gemini 3.8 Flash TTS',
    tier: 'paid',
    badge: 'AI Ekspresif',
    configured: true,
    description: 'Model flagship untuk storytelling ekspresif, <breath>, <laugh>, <gasp>.',
  },
  {
    id: 'openai_paid',
    name: 'OpenAI TTS (tts-1-hd)',
    tier: 'paid',
    badge: 'Berbayar',
    configured: false,
    description: 'Aktifkan dengan OPENAI_API_KEY di Settings > Secrets.',
  },
  {
    id: 'elevenlabs_paid',
    name: 'ElevenLabs Multilingual v2',
    tier: 'paid',
    badge: 'Berbayar Pro',
    configured: false,
    description: 'Aktifkan dengan ELEVENLABS_API_KEY di Settings > Secrets.',
  },
];

export async function fetchTtsProviders(): Promise<TtsProviderInfo[]> {
  try {
    const res = await fetch('/api/tts/providers');
    if (!res.ok) return DEFAULT_TTS_PROVIDERS;
    const data = await res.json();
    return Array.isArray(data?.providers) ? data.providers : DEFAULT_TTS_PROVIDERS;
  } catch {
    return DEFAULT_TTS_PROVIDERS;
  }
}

export async function generateTtsAudio(params: {
  provider: TtsProviderId;
  text: string;
  voice: string;
  rate?: number;
  style?: string;
}): Promise<{ dataUrl: string; mimeType: string; duration: number; voice: string }> {
  const res = await fetch('/api/tts/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Gagal membuat audio TTS (HTTP ${res.status}).`);
  }
  const mimeType = data.mimeType || 'audio/mpeg';
  const dataUrl = `data:${mimeType};base64,${data.audioBase64}`;
  const buffer = await decodeAudioDataUrl(dataUrl);
  return {
    dataUrl,
    mimeType,
    duration: Number(buffer.duration.toFixed(2)),
    voice: data.voice || params.voice,
  };
}

export interface OnlineSfxResult {
  id: string;
  title: string;
  url: string;
  descriptionUrl?: string;
  duration: number;
  size: number;
  mime: string;
  license?: string;
}

export async function searchOnlineSfx(query: string): Promise<OnlineSfxResult[]> {
  const q = query.trim();
  if (!q) return [];
  const res = await fetch(`/api/sfx/search?q=${encodeURIComponent(q)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Gagal mencari efek suara online (HTTP ${res.status}).`);
  }
  return Array.isArray(data?.results) ? (data.results as OnlineSfxResult[]) : [];
}

export async function importAudioFromUrl(
  url: string
): Promise<{ dataUrl: string; mimeType: string; duration: number }> {
  const res = await fetch('/api/audio/fetch-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: url.trim() }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Gagal mengunduh audio dari URL (HTTP ${res.status}).`);
  }
  const mimeType = typeof data.mimeType === 'string' && data.mimeType ? data.mimeType : 'audio/mpeg';
  const dataUrl = `data:${mimeType};base64,${data.audioBase64}`;
  const buffer = await decodeAudioDataUrl(dataUrl);
  return {
    dataUrl,
    mimeType,
    duration: Number(buffer.duration.toFixed(2)),
  };
}

const decodedCache = new Map<string, AudioBuffer>();

export async function decodeAudioDataUrl(dataUrl: string): Promise<AudioBuffer> {
  const cached = decodedCache.get(dataUrl);
  if (cached) return cached;

  const res = await fetch(dataUrl);
  const arrayBuf = await res.arrayBuffer();
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    decodedCache.set(dataUrl, decoded);
    return decoded;
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file audio.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Splits a narration script into punchy Reels/Shorts subtitle cues (3–5 words each)
 * distributed proportionally to character count across [startTime, startTime + duration].
 */
export function autoGenerateSubtitleCues(
  text: string,
  startTime: number,
  duration: number,
  makeId: (prefix: string) => string,
  maxWordsPerCue = 4
): SubtitleCue[] {
  const cleaned = text
    .replace(/<[^>]+>/g, ' ') // strip vocal burst tags like <breath>
    .replace(/\|[^|]+\|/g, ' ') // strip backchannel tags like |yeah|
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || duration <= 0.1) return [];

  // Split by natural punctuation first, then chunk long clauses
  const clauses = cleaned
    .split(/(?<=[.!?,;:])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const clause of clauses) {
    const words = clause.split(/\s+/).filter(Boolean);
    for (let i = 0; i < words.length; i += maxWordsPerCue) {
      chunks.push(words.slice(i, i + maxWordsPerCue).join(' '));
    }
  }
  if (chunks.length === 0) return [];

  const weights = chunks.map((c) => Math.max(4, c.length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  let cursor = startTime;
  return chunks.map((chunk, idx) => {
    const segDur = (weights[idx] / totalWeight) * duration;
    const cueStart = Number(cursor.toFixed(2));
    const cueEnd =
      idx === chunks.length - 1
        ? Number((startTime + duration).toFixed(2))
        : Number((cursor + segDur).toFixed(2));
    cursor += segDur;
    return {
      id: makeId(`sub${idx}`),
      startTime: cueStart,
      endTime: Math.max(cueStart + 0.15, cueEnd),
      text: chunk,
    };
  });
}

/**
 * Draws the active animated Reels/Shorts subtitle directly onto a 2D export canvas.
 */
export function drawSubtitleOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  cues: SubtitleCue[],
  config: SubtitleConfig
) {
  if (!config.enabled || cues.length === 0) return;
  const active = cues.find((c) => time >= c.startTime && time <= c.endTime);
  if (!active || !active.text.trim()) return;

  const scale = Math.min(width / 1080, height / 1080);
  const fontSize = Math.max(18, Math.round(config.fontSize * Math.max(0.55, scale) * 1.15));
  const maxTextWidth = width * 0.84;
  const centerX = width / 2;
  const centerY = (config.yPercent / 100) * height;

  const displayText =
    config.style === 'karaoke_bold' ? active.text.toUpperCase() : active.text;
  const words = displayText.split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const span = Math.max(0.05, active.endTime - active.startTime);
  const progress = Math.max(0, Math.min(0.999, (time - active.startTime) / span));
  const activeWordIdx = Math.floor(progress * words.length);

  ctx.save();
  ctx.font = `900 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.textBaseline = 'middle';

  // Wrap words into max 2-3 balanced lines
  const lines: Array<{ words: Array<{ text: string; idx: number }> }> = [];
  let currentLine: Array<{ text: string; idx: number }> = [];
  let currentWidth = 0;
  const spaceW = ctx.measureText(' ').width;

  words.forEach((word, idx) => {
    const w = ctx.measureText(word).width;
    const needed = currentLine.length === 0 ? w : currentWidth + spaceW + w;
    if (needed > maxTextWidth && currentLine.length > 0) {
      lines.push({ words: currentLine });
      currentLine = [{ text: word, idx }];
      currentWidth = w;
    } else {
      currentLine.push({ text: word, idx });
      currentWidth = needed;
    }
  });
  if (currentLine.length > 0) lines.push({ words: currentLine });

  const lineHeight = fontSize * 1.24;
  const totalH = lines.length * lineHeight;
  const startY = centerY - totalH / 2 + lineHeight / 2;

  if (config.style === 'box_modern') {
    const maxLineW = Math.max(
      ...lines.map((l) => ctx.measureText(l.words.map((w) => w.text).join(' ')).width)
    );
    const padX = fontSize * 0.55;
    const padY = fontSize * 0.32;
    ctx.fillStyle = 'rgba(10, 14, 23, 0.86)';
    ctx.beginPath();
    ctx.roundRect(
      centerX - maxLineW / 2 - padX,
      centerY - totalH / 2 - padY,
      maxLineW + padX * 2,
      totalH + padY * 2,
      Math.round(fontSize * 0.35)
    );
    ctx.fill();
  }

  lines.forEach((line, li) => {
    const y = startY + li * lineHeight;
    const fullStr = line.words.map((w) => w.text).join(' ');
    const lineW = ctx.measureText(fullStr).width;
    let x = centerX - lineW / 2;

    ctx.textAlign = 'left';
    line.words.forEach((wObj) => {
      const wWidth = ctx.measureText(wObj.text).width;
      const isHighlight = config.style === 'karaoke_bold' && wObj.idx === activeWordIdx;

      if (config.style === 'karaoke_bold' || config.style === 'classic_outline') {
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.18));
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
        ctx.strokeText(wObj.text, x, y);
      }

      ctx.fillStyle = isHighlight ? config.accentColor : config.textColor;
      ctx.fillText(wObj.text, x, y);
      x += wWidth + spaceW;
    });
  });

  ctx.restore();
}
