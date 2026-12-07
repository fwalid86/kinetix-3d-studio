import type { AudioClip } from '../types/studio';

export type BuiltinSfxId = 'whoosh' | 'pop' | 'ding' | 'tick' | 'impact' | 'swoosh';

export interface BuiltinSfxSpec {
  id: BuiltinSfxId;
  label: string;
  description: string;
  duration: number;
  accent: string;
}

export const BUILTIN_SFX_CATALOG: BuiltinSfxSpec[] = [
  { id: 'whoosh', label: 'Whoosh', description: 'Transisi cepat & zoom', duration: 0.45, accent: '#38bdf8' },
  { id: 'pop', label: 'Pop', description: 'Muncul label / ikon', duration: 0.16, accent: '#fbbf24' },
  { id: 'ding', label: 'Ding', description: 'Fakta penting / poin', duration: 0.65, accent: '#34d399' },
  { id: 'tick', label: 'Tick', description: 'Detak counter / timeline', duration: 0.1, accent: '#a78bfa' },
  { id: 'impact', label: 'Impact', description: 'Punch judul / hook', duration: 0.52, accent: '#fb7185' },
  { id: 'swoosh', label: 'Swoosh', description: 'Geser slide / kartu', duration: 0.34, accent: '#2dd4bf' },
];

const sfxCache = new Map<BuiltinSfxId, { dataUrl: string; duration: number; name: string }>();

function encodeMonoPcm16WavToDataUrl(samples: Float32Array, sampleRate: number): string {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

// Deterministic pseudo-random generator for reproducible noise bursts
function makePrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

export function generateProceduralSfx(id: BuiltinSfxId): { dataUrl: string; duration: number; name: string } {
  const cached = sfxCache.get(id);
  if (cached) return cached;

  const spec = BUILTIN_SFX_CATALOG.find((s) => s.id === id) ?? BUILTIN_SFX_CATALOG[0];
  const sampleRate = 24000;
  const length = Math.max(1, Math.floor(spec.duration * sampleRate));
  const samples = new Float32Array(length);
  const rand = makePrng(id.split('').reduce((acc, c) => acc * 31 + c.charCodeAt(0), 1337));

  let lp = 0;
  let lp2 = 0;
  let phase = 0;

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const u = i / length;

    if (id === 'whoosh') {
      const env = Math.sin(Math.PI * Math.pow(u, 0.78));
      const cutoff = 0.04 + 0.34 * Math.sin(Math.PI * u);
      const n = rand();
      lp += cutoff * (n - lp);
      lp2 += cutoff * 0.7 * (lp - lp2);
      const airTone = Math.sin(2 * Math.PI * (140 + 420 * u) * t) * 0.14;
      samples[i] = ((lp - lp2 * 0.45) * 1.45 + airTone) * env * 0.85;
    } else if (id === 'pop') {
      const env = Math.exp(-u * 9.5) * Math.min(1, u * 45);
      const freq = 220 + 620 * Math.exp(-u * 12);
      phase += (2 * Math.PI * freq) / sampleRate;
      const body = Math.sin(phase);
      const click = rand() * Math.exp(-u * 40) * 0.25;
      samples[i] = (body * 0.85 + click) * env * 0.9;
    } else if (id === 'ding') {
      const attack = Math.min(1, t / 0.006);
      const env1 = Math.exp(-t * 5.2);
      const env2 = Math.exp(-t * 9.5);
      const env3 = Math.exp(-t * 14);
      const f1 = Math.sin(2 * Math.PI * 1046.5 * t) * env1 * 0.62; // C6
      const f2 = Math.sin(2 * Math.PI * 1567.98 * t) * env2 * 0.28; // G6
      const f3 = Math.sin(2 * Math.PI * 2093.0 * t) * env3 * 0.18; // C7 shimmer
      samples[i] = (f1 + f2 + f3) * attack * 0.82;
    } else if (id === 'tick') {
      const env = Math.exp(-t * 68) * Math.min(1, t / 0.0015);
      const wood = Math.sin(2 * Math.PI * 1650 * t) * 0.65 + Math.sin(2 * Math.PI * 2900 * t) * 0.35;
      const snap = rand() * Math.exp(-t * 140) * 0.45;
      samples[i] = (wood + snap) * env * 0.88;
    } else if (id === 'impact') {
      const subEnv = Math.exp(-t * 6.8) * Math.min(1, t / 0.004);
      const freq = 46 + 140 * Math.exp(-t * 22);
      phase += (2 * Math.PI * freq) / sampleRate;
      const sub = Math.tanh(Math.sin(phase) * 1.9) * subEnv * 0.82;
      const hitNoise = rand() * Math.exp(-t * 24);
      lp += 0.22 * (hitNoise - lp);
      samples[i] = Math.max(-1, Math.min(1, sub + lp * 0.65));
    } else {
      // swoosh
      const env = Math.sin(Math.PI * Math.pow(u, 0.62)) * (1 - u * 0.2);
      const cutoff = 0.08 + 0.48 * Math.pow(Math.sin(Math.PI * u), 1.3);
      const n = rand();
      lp += cutoff * (n - lp);
      const hp = n - lp * 0.82;
      lp2 += 0.32 * (hp - lp2);
      const whistle = Math.sin(2 * Math.PI * (780 - 460 * u) * t) * 0.08;
      samples[i] = (lp2 * 0.95 + whistle) * env * 0.78;
    }
  }

  // Soft 4ms fade out to prevent clicks
  const fadeSamples = Math.min(length, Math.floor(0.004 * sampleRate));
  for (let i = 0; i < fadeSamples; i++) {
    samples[length - 1 - i] *= i / fadeSamples;
  }

  const result = {
    dataUrl: encodeMonoPcm16WavToDataUrl(samples, sampleRate),
    duration: spec.duration,
    name: `SFX: ${spec.label}`,
  };
  sfxCache.set(id, result);
  return result;
}

/**
 * Returns a smooth gain multiplier [duckLevel..1] for a BGM clip at timeline time `t`
 * based on active unmuted voiceover clips.
 */
export function computeBgmDuckingMultiplier(
  t: number,
  clip: AudioClip,
  allClips: AudioClip[],
  attackSec = 0.14,
  releaseSec = 0.26
): number {
  if (clip.kind !== 'bgm' || clip.autoDuck === false) return 1;
  const duckLevel = Math.max(0.05, Math.min(1, clip.duckLevel ?? 0.22));

  let strongestDuck = 0; // 0 = no ducking, 1 = full duck to duckLevel
  for (const other of allClips) {
    if (other.kind !== 'voiceover' || other.muted || other.duration <= 0) continue;
    const voStart = other.startTime;
    const voEnd = other.startTime + other.duration;

    let factor = 0;
    if (t >= voStart && t <= voEnd) {
      factor = 1;
    } else if (t >= voStart - attackSec && t < voStart) {
      factor = (t - (voStart - attackSec)) / attackSec;
    } else if (t > voEnd && t <= voEnd + releaseSec) {
      factor = 1 - (t - voEnd) / releaseSec;
    }

    if (factor > strongestDuck) {
      strongestDuck = factor;
      if (strongestDuck >= 1) break;
    }
  }

  // Smoothstep easing for natural audio fade
  const eased = strongestDuck * strongestDuck * (3 - 2 * strongestDuck);
  return 1 - eased * (1 - duckLevel);
}

/**
 * Deterministic syllable-like voiceover amplitude envelope [0..1] at timeline time `t`.
 * Used for both real-time scrubbing/playback and offline video export lip-sync / head-bob.
 */
export function computeVoiceoverAmplitudeAtTime(t: number, allClips: AudioClip[]): number {
  let peak = 0;
  for (const clip of allClips) {
    if (clip.kind !== 'voiceover' || clip.muted || clip.duration <= 0) continue;
    const localT = t - clip.startTime;
    if (localT < 0 || localT > clip.duration) continue;

    // Fade in/out near clip edges
    const edgeIn = Math.min(1, localT / 0.12);
    const edgeOut = Math.min(1, (clip.duration - localT) / 0.16);
    const edge = Math.max(0, Math.min(edgeIn, edgeOut));

    // Seed phase by clip id so consecutive clips have distinct speech cadence
    let seed = 0;
    for (let i = 0; i < clip.id.length; i++) {
      seed = (seed * 31 + clip.id.charCodeAt(i)) % 997;
    }
    const p = seed * 0.037;

    // Multi-frequency syllable & word phrasing envelope
    const phrase = 0.5 + 0.5 * Math.sin(localT * 2.1 + p);
    const pauseGate = phrase < 0.14 ? phrase / 0.14 : 1;
    const syll1 = Math.max(0, Math.sin(localT * 14.5 + p * 2.3));
    const syll2 = Math.max(0, Math.sin(localT * 21.3 + p * 0.7 + 1.4));
    const raw = (0.28 + 0.48 * syll1 + 0.24 * syll2) * pauseGate * edge * Math.min(1.2, clip.volume || 1);
    if (raw > peak) peak = raw;
  }
  return Math.max(0, Math.min(1, peak));
}

export type ProceduralBgmStyle = 'uplifting_ambient' | 'tech_pulse';

const bgmCache = new Map<string, { dataUrl: string; duration: number; name: string }>();

/**
 * Generates a warm, musical polyphonic backing track WAV Data URL deterministically.
 */
export function generateProceduralBgm(
  style: ProceduralBgmStyle = 'uplifting_ambient',
  durationSec = 12
): { dataUrl: string; duration: number; name: string } {
  const safeDur = Math.max(4, Math.min(30, Math.round(durationSec)));
  const cacheKey = `${style}_${safeDur}`;
  const cached = bgmCache.get(cacheKey);
  if (cached) return cached;

  const sampleRate = 22050;
  const length = Math.floor(safeDur * sampleRate);
  const samples = new Float32Array(length);

  // 4-chord progression (3 seconds per chord on 12s loop = 80 BPM feel)
  const chords: Array<{ bass: number; pad: [number, number, number]; arp: [number, number, number, number] }> =
    style === 'tech_pulse'
      ? [
          { bass: 110.0, pad: [220.0, 261.63, 329.63], arp: [440.0, 523.25, 659.25, 783.99] }, // Am7
          { bass: 87.31, pad: [174.61, 220.0, 261.63], arp: [349.23, 440.0, 523.25, 659.25] }, // Fmaj7
          { bass: 130.81, pad: [261.63, 329.63, 392.0], arp: [523.25, 659.25, 783.99, 987.77] }, // Cmaj7
          { bass: 98.0, pad: [196.0, 246.94, 293.66], arp: [392.0, 493.88, 587.33, 783.99] }, // G6
        ]
      : [
          { bass: 130.81, pad: [261.63, 329.63, 392.0], arp: [523.25, 659.25, 783.99, 587.33] }, // Cmaj9
          { bass: 110.0, pad: [220.0, 261.63, 329.63], arp: [440.0, 523.25, 659.25, 783.99] }, // Am7
          { bass: 87.31, pad: [174.61, 220.0, 261.63], arp: [349.23, 440.0, 523.25, 659.25] }, // Fmaj7
          { bass: 98.0, pad: [196.0, 246.94, 329.63], arp: [392.0, 493.88, 587.33, 659.25] }, // G6
        ];

  const barDur = safeDur / chords.length;
  const stepDur = 0.375; // 160 eighth-notes/min groove

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const barIdx = Math.min(chords.length - 1, Math.floor(t / barDur));
    const localBarT = t - barIdx * barDur;
    const chord = chords[barIdx];

    // Smooth chord pad envelope
    const padIn = Math.min(1, localBarT / 0.28);
    const padOut = Math.min(1, (barDur - localBarT) / 0.22);
    const padEnv = padIn * padOut;
    let padSum = 0;
    for (let p = 0; p < chord.pad.length; p++) {
      const f = chord.pad[p];
      padSum += Math.sin(2 * Math.PI * f * t) * 0.16 + Math.sin(2 * Math.PI * f * 2 * t) * 0.03;
    }

    // Warm bass pulse on beats
    const bassBeatT = localBarT % 0.75;
    const bassEnv = Math.min(1, bassBeatT / 0.02) * Math.exp(-bassBeatT * 3.1);
    const bassTone =
      (Math.sin(2 * Math.PI * chord.bass * t) * 0.72 +
        Math.sin(2 * Math.PI * chord.bass * 2 * t) * 0.2) *
      bassEnv *
      0.34;

    // Gentle bell arpeggio
    const stepIdx = Math.floor(t / stepDur);
    const stepLocalT = t - stepIdx * stepDur;
    const arpFreq = chord.arp[stepIdx % chord.arp.length];
    const arpEnv = Math.min(1, stepLocalT / 0.012) * Math.exp(-stepLocalT * 6.5);
    const arpTone =
      (Math.sin(2 * Math.PI * arpFreq * t) * 0.75 +
        Math.sin(2 * Math.PI * arpFreq * 2 * t) * 0.18) *
      arpEnv *
      0.24;

    // Overall clip fade-in/out
    const fadeIn = Math.min(1, t / 0.3);
    const fadeOut = Math.min(1, (safeDur - t) / 0.45);
    samples[i] = Math.max(
      -0.9,
      Math.min(0.9, (padSum * padEnv + bassTone + arpTone) * fadeIn * fadeOut * 0.78)
    );
  }

  const label =
    style === 'tech_pulse' ? 'BGM: Tech Pulse Ambient' : 'BGM: Uplifting Studio Ambient';
  const result = {
    dataUrl: encodeMonoPcm16WavToDataUrl(samples, sampleRate),
    duration: safeDur,
    name: label,
  };
  bgmCache.set(cacheKey, result);
  return result;
}

