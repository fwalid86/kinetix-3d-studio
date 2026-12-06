import * as THREE from 'three';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  AudioClip,
  SceneEffectsConfig,
  StoryboardTransitionType,
  SubtitleConfig,
  SubtitleCue,
  VideoExportConfig,
} from '../types/studio';
import { downloadBlob } from './assetLoaders';
import { decodeAudioDataUrl, drawSubtitleOnCanvas } from './audioSubtitleEngine';
import { computeBgmDuckingMultiplier } from './proceduralSfx';
import { drawCinematicVignetteOnCanvas } from './sceneEffects';

export interface ExportFrameDriver {
  renderFrameAtTime: (timeSeconds: number, width: number, height: number, cleanRender: boolean) => void;
  restoreAfterExport: () => void;
  getCanvas: () => HTMLCanvasElement;
}

export interface ExportMediaOptions {
  audioClips?: AudioClip[];
  subtitles?: SubtitleCue[];
  subtitleConfig?: SubtitleConfig;
  sceneBoundaries?: number[]; // timeline timestamps (seconds) between consecutive storyboard scenes
  fadeTransitionSec?: number; // legacy half-duration fade
  transitionType?: StoryboardTransitionType;
  transitionDurationSec?: number; // total transition duration (0.15..0.60s)
  effectsConfig?: SceneEffectsConfig;
  getEffectsConfigAtTime?: (timeSeconds: number) => SceneEffectsConfig | undefined;
}

async function renderMixedAudioBuffer(
  clips: AudioClip[],
  duration: number,
  sampleRate = 48000
): Promise<AudioBuffer | null> {
  const active = clips.filter((c) => !c.muted && c.volume > 0 && c.dataUrl);
  if (active.length === 0) return null;

  const decoded = await Promise.all(
    active.map(async (clip) => {
      try {
        const buffer = await decodeAudioDataUrl(clip.dataUrl);
        return { clip, buffer };
      } catch {
        return null;
      }
    })
  );
  const valid = decoded.filter((d): d is { clip: AudioClip; buffer: AudioBuffer } => d !== null);
  if (valid.length === 0) return null;

  const totalSamples = Math.max(1, Math.ceil(duration * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

  const hasVoiceover = active.some((c) => c.kind === 'voiceover' && !c.muted && c.duration > 0);

  valid.forEach(({ clip, buffer }) => {
    const src = offline.createBufferSource();
    src.buffer = buffer;
    const gain = offline.createGain();
    const baseVol = Math.max(0, Math.min(1.5, clip.volume));

    if (clip.kind === 'bgm' && clip.autoDuck !== false && hasVoiceover) {
      // Sample smooth ducking envelope at 50Hz across the export timeline
      const stepSec = 0.02;
      const steps = Math.max(2, Math.ceil(duration / stepSec) + 1);
      const startMul = computeBgmDuckingMultiplier(0, clip, active);
      gain.gain.setValueAtTime(baseVol * startMul, 0);
      for (let i = 1; i < steps; i++) {
        const t = Math.min(duration, i * stepSec);
        const mul = computeBgmDuckingMultiplier(t, clip, active);
        gain.gain.linearRampToValueAtTime(baseVol * mul, t);
      }
    } else {
      gain.gain.value = baseVol;
    }

    src.connect(gain);
    gain.connect(offline.destination);
    src.start(Math.max(0, clip.startTime));
  });

  return offline.startRendering();
}

export async function exportAnimationVideo(
  driver: ExportFrameDriver,
  duration: number,
  previewWidth: number,
  previewHeight: number,
  config: VideoExportConfig,
  onProgress: (pct: number, statusText: string) => void,
  media?: ExportMediaOptions
): Promise<{ usedFallbackWebm?: boolean }> {
  // Determine export dimensions (must be even numbers for H.264 VideoEncoder)
  let targetW = 1280;
  let targetH = 720;

  if (config.resolution === '1080p') {
    targetW = 1920;
    targetH = 1080;
  } else if (config.resolution === 'match_preview') {
    targetW = Math.max(320, previewWidth);
    targetH = Math.max(320, previewHeight);
  }

  targetW = targetW % 2 === 0 ? targetW : targetW - 1;
  targetH = targetH % 2 === 0 ? targetH : targetH - 1;

  const fps = config.fps;
  const totalFrames = Math.max(1, Math.round(duration * fps));

  const wantsAudio = config.includeAudio !== false;
  const activeClips = wantsAudio
    ? (media?.audioClips ?? []).filter((c) => !c.muted && c.volume > 0)
    : [];
  const wantsSubs =
    config.burnSubtitles !== false &&
    Boolean(media?.subtitleConfig?.enabled) &&
    (media?.subtitles?.length ?? 0) > 0;

  const boundaries = media?.sceneBoundaries ?? [];
  const resolvedTransitionType: StoryboardTransitionType =
    media?.transitionType ??
    config.transitionType ??
    ((media?.fadeTransitionSec ?? 0) > 0.01 ? 'fade_black' : 'none');
  const totalTransSec =
    media?.transitionDurationSec ??
    config.transitionDuration ??
    (media?.fadeTransitionSec ? media.fadeTransitionSec * 2 : 0.32);
  const halfTrans = Math.max(0.04, Math.min(0.45, totalTransSec / 2));
  const wantsTransition = boundaries.length > 0 && resolvedTransitionType !== 'none' && totalTransSec > 0.02;

  const wantsVignette = Boolean(media?.effectsConfig?.dofEnabled || media?.getEffectsConfigAtTime);

  // Offscreen 2D canvas used to composite WebGL frame + transitions + DOF vignette + burned-in animated subtitles
  let compositeCanvas: HTMLCanvasElement | null = null;
  let compositeCtx: CanvasRenderingContext2D | null = null;
  if (wantsSubs || wantsTransition || wantsVignette) {
    compositeCanvas = document.createElement('canvas');
    compositeCanvas.width = targetW;
    compositeCanvas.height = targetH;
    compositeCtx = compositeCanvas.getContext('2d');
  }

  const renderCompositeAt = (t: number): HTMLCanvasElement => {
    driver.renderFrameAtTime(t, targetW, targetH, config.cleanRender);
    const glCanvas = driver.getCanvas();
    if (compositeCanvas && compositeCtx) {
      compositeCtx.clearRect(0, 0, targetW, targetH);

      let nearestBoundary: number | null = null;
      let nearestDelta = Infinity;
      if (wantsTransition) {
        for (const b of boundaries) {
          const d = t - b;
          if (Math.abs(d) < halfTrans && Math.abs(d) < Math.abs(nearestDelta)) {
            nearestBoundary = b;
            nearestDelta = d;
          }
        }
      }

      if (nearestBoundary !== null && resolvedTransitionType === 'slide_left') {
        // Outgoing slides left (-X), incoming slides in from right (+X)
        const norm = nearestDelta / halfTrans; // -1..0 outgoing, 0..1 incoming
        const strength = 1 - Math.abs(norm);
        const eased = strength * strength * (3 - 2 * strength);
        const offsetX = norm < 0 ? -eased * targetW * 0.48 : eased * targetW * 0.48;
        compositeCtx.fillStyle = '#05070c';
        compositeCtx.fillRect(0, 0, targetW, targetH);
        compositeCtx.save();
        compositeCtx.globalAlpha = 1 - eased * 0.42;
        compositeCtx.drawImage(glCanvas, offsetX, 0, targetW, targetH);
        compositeCtx.restore();
      } else if (nearestBoundary !== null && resolvedTransitionType === 'zoom_cut') {
        // Dynamic Reels-style punch zoom in on outgoing, pull back on incoming
        const norm = Math.abs(nearestDelta) / halfTrans; // 1 -> 0 -> 1
        const strength = 1 - norm;
        const eased = strength * strength;
        const zoom = 1 + eased * 0.24;
        const drawW = targetW * zoom;
        const drawH = targetH * zoom;
        const dx = (targetW - drawW) / 2;
        const dy = (targetH - drawH) / 2;
        compositeCtx.drawImage(glCanvas, dx, dy, drawW, drawH);
        if (eased > 0.15) {
          compositeCtx.fillStyle = `rgba(255, 255, 255, ${(eased * 0.22).toFixed(3)})`;
          compositeCtx.fillRect(0, 0, targetW, targetH);
        }
      } else {
        compositeCtx.drawImage(glCanvas, 0, 0, targetW, targetH);
        if (nearestBoundary !== null) {
          const alpha = Math.max(0, Math.min(1, 1 - Math.abs(nearestDelta) / halfTrans));
          if (alpha > 0.005) {
            const eased = alpha * alpha * (3 - 2 * alpha);
            if (resolvedTransitionType === 'white_flash') {
              compositeCtx.fillStyle = `rgba(255, 255, 255, ${eased.toFixed(3)})`;
            } else {
              compositeCtx.fillStyle = `rgba(0, 0, 0, ${eased.toFixed(3)})`;
            }
            compositeCtx.fillRect(0, 0, targetW, targetH);
          }
        }
      }

      if (wantsVignette) {
        const activeFx = media?.getEffectsConfigAtTime
          ? media.getEffectsConfigAtTime(t)
          : media?.effectsConfig;
        drawCinematicVignetteOnCanvas(compositeCtx, targetW, targetH, activeFx);
      }

      if (wantsSubs && media?.subtitles && media.subtitleConfig) {
        drawSubtitleOnCanvas(compositeCtx, targetW, targetH, t, media.subtitles, media.subtitleConfig);
      }
      return compositeCanvas;
    }
    return glCanvas;
  };

  // Path A: MP4 via WebCodecs + mp4-muxer (deterministic frame-by-frame, with optional AAC audio)
  if (config.format === 'mp4' && typeof VideoEncoder !== 'undefined') {
    try {
      const videoSupported = await VideoEncoder.isConfigSupported({
        codec: 'avc1.42002a',
        width: targetW,
        height: targetH,
        bitrate: 6_000_000,
        framerate: fps,
      });

      let mixedAudio: AudioBuffer | null = null;
      let canEncodeAac = false;
      if (activeClips.length > 0 && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
        const aacCheck = await AudioEncoder.isConfigSupported({
          codec: 'mp4a.40.2',
          numberOfChannels: 2,
          sampleRate: 48000,
          bitrate: 128_000,
        }).catch(() => ({ supported: false }));
        if (aacCheck.supported) {
          onProgress(2, 'Mencampur track audio (voiceover & musik)...');
          mixedAudio = await renderMixedAudioBuffer(activeClips, duration, 48000);
          canEncodeAac = Boolean(mixedAudio);
        }
      }

      // Only use WebCodecs MP4 when either no audio is needed OR AAC audio encoding is supported
      if (videoSupported.supported && (activeClips.length === 0 || canEncodeAac)) {
        onProgress(4, 'Menyiapkan encoder H.264 MP4...');
        const muxer = new Muxer({
          target: new ArrayBufferTarget(),
          video: {
            codec: 'avc',
            width: targetW,
            height: targetH,
          },
          audio:
            canEncodeAac && mixedAudio
              ? {
                  codec: 'aac',
                  numberOfChannels: 2,
                  sampleRate: 48000,
                }
              : undefined,
          fastStart: 'in-memory',
        });

        let encoderError: Error | null = null;
        const videoEncoder = new VideoEncoder({
          output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
          error: (err) => {
            encoderError = err;
          },
        });

        videoEncoder.configure({
          codec: 'avc1.42002a',
          width: targetW,
          height: targetH,
          bitrate: 6_000_000,
          framerate: fps,
        });

        for (let f = 0; f <= totalFrames; f++) {
          if (encoderError) throw encoderError;
          const t = (f / totalFrames) * duration;
          const frameSource = renderCompositeAt(t);

          const timestampUs = Math.round((f / fps) * 1_000_000);
          const frame = new VideoFrame(frameSource, { timestamp: timestampUs });
          videoEncoder.encode(frame, { keyFrame: f % (fps * 2) === 0 });
          frame.close();

          if (f % 4 === 0 || f === totalFrames) {
            onProgress(
              Math.round((f / totalFrames) * (canEncodeAac ? 82 : 90)) + 5,
              `Merender frame ${f}/${totalFrames}...`
            );
            await new Promise((r) => setTimeout(r, 0));
          }
        }

        await videoEncoder.flush();
        videoEncoder.close();

        // Encode AAC audio chunks into the MP4 container
        if (canEncodeAac && mixedAudio) {
          onProgress(90, 'Menggabungkan audio AAC ke MP4...');
          const audioEncoder = new AudioEncoder({
            output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
            error: (err) => {
              encoderError = err;
            },
          });
          audioEncoder.configure({
            codec: 'mp4a.40.2',
            numberOfChannels: 2,
            sampleRate: 48000,
            bitrate: 128_000,
          });

          const ch0 = mixedAudio.getChannelData(0);
          const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;
          const chunkFrames = 4096;
          for (let offset = 0; offset < mixedAudio.length; offset += chunkFrames) {
            if (encoderError) throw encoderError;
            const len = Math.min(chunkFrames, mixedAudio.length - offset);
            const planar = new Float32Array(len * 2);
            planar.set(ch0.subarray(offset, offset + len), 0);
            planar.set(ch1.subarray(offset, offset + len), len);

            const audioData = new AudioData({
              format: 'f32-planar',
              sampleRate: 48000,
              numberOfFrames: len,
              numberOfChannels: 2,
              timestamp: Math.round((offset / 48000) * 1_000_000),
              data: planar,
            });
            audioEncoder.encode(audioData);
            audioData.close();
          }
          await audioEncoder.flush();
          audioEncoder.close();
        }

        muxer.finalize();
        driver.restoreAfterExport();

        const { buffer } = muxer.target;
        const blob = new Blob([buffer], { type: 'video/mp4' });
        downloadBlob(blob, `kinetix-animation-${Date.now()}.mp4`);
        onProgress(100, 'Export MP4 selesai!');
        return {};
      }
    } catch (err) {
      console.warn('WebCodecs MP4 gagal, beralih ke MediaRecorder:', err);
    }
  }

  // Path B: MediaRecorder (WebM VP9/VP8 + Opus audio, or native browser MP4)
  const tryMimes =
    config.format === 'mp4'
      ? [
          'video/mp4;codecs=avc1,mp4a.40.2',
          'video/mp4;codecs=avc1',
          'video/mp4',
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
        ]
      : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9', 'video/webm'];

  const mimeType = tryMimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  const isActuallyMp4 = mimeType.startsWith('video/mp4');
  const ext = isActuallyMp4 ? 'mp4' : 'webm';

  onProgress(5, `Merekam stream ${ext.toUpperCase()}...`);
  const sourceCanvas = renderCompositeAt(0);
  const videoStream = sourceCanvas.captureStream(fps);

  // Optional real-time Web Audio mixing for MediaRecorder
  let audioCtx: AudioContext | null = null;
  let mixedStream = videoStream;
  if (activeClips.length > 0) {
    try {
      const mixedBuf = await renderMixedAudioBuffer(activeClips, duration, 48000);
      if (mixedBuf) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtx({ sampleRate: 48000 });
        const dest = audioCtx.createMediaStreamDestination();
        const src = audioCtx.createBufferSource();
        src.buffer = mixedBuf;
        src.connect(dest);
        src.start();
        mixedStream = new MediaStream([
          ...videoStream.getVideoTracks(),
          ...dest.stream.getAudioTracks(),
        ]);
      }
    } catch (err) {
      console.warn('Gagal mencampur audio di MediaRecorder:', err);
    }
  }

  const recorder = new MediaRecorder(mixedStream, {
    mimeType,
    videoBitsPerSecond: 6_000_000,
    audioBitsPerSecond: 128_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  return new Promise((resolve, reject) => {
    const cleanupAudio = () => {
      if (audioCtx) {
        audioCtx.close().catch(() => {});
        audioCtx = null;
      }
    };
    recorder.onerror = (e) => {
      cleanupAudio();
      driver.restoreAfterExport();
      reject(e);
    };
    recorder.onstop = () => {
      cleanupAudio();
      driver.restoreAfterExport();
      const blob = new Blob(chunks, { type: mimeType });
      downloadBlob(blob, `kinetix-animation-${Date.now()}.${ext}`);
      onProgress(100, `Export ${ext.toUpperCase()} selesai!`);
      resolve({ usedFallbackWebm: config.format === 'mp4' && !isActuallyMp4 });
    };

    recorder.start(100);
    const startPerf = performance.now();
    const totalMs = duration * 1000;

    const step = () => {
      const elapsedMs = performance.now() - startPerf;
      const t = Math.min(duration, elapsedMs / 1000);
      renderCompositeAt(t);
      onProgress(
        Math.min(95, Math.round((elapsedMs / totalMs) * 90) + 5),
        `Merekam ${t.toFixed(1)}s / ${duration.toFixed(1)}s`
      );

      if (elapsedMs < totalMs) {
        requestAnimationFrame(step);
      } else {
        setTimeout(() => {
          if (recorder.state !== 'inactive') recorder.stop();
        }, 120);
      }
    };
    requestAnimationFrame(step);
  });
}

export function exportCanvasPngSnapshot(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  filename = 'kinetix-render.png'
) {
  renderer.render(scene, camera);
  renderer.domElement.toBlob((blob) => {
    if (blob) downloadBlob(blob, filename);
  }, 'image/png');
}
