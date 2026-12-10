import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
} from 'lucide-react';
import {
  FARMER_QUIZ_QUESTIONS,
  FARMER_TUTORIAL_STEPS,
  TUTORIAL_DURATION_SEC,
  TUTORIAL_PHASE_MARKERS,
  computeQuizScore,
  evaluateFarmerHoeingState,
} from '../engine/farmerTutorialKinematics';
import { FarmerHoeingStageCanvas } from './FarmerHoeingStageCanvas';

const STORAGE_PROGRESS_KEY = 'kinetix_farmer_tutorial_progress_v1';

interface FarmerTutorialPageProps {
  hasActiveEditorScene: boolean;
  onBackToHome: () => void;
  onBackToEditor: () => void;
  onOpenFarmerTemplateIn3DEditor: () => void;
}

function loadCompletedStepIds(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_PROGRESS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const FarmerTutorialPage: React.FC<FarmerTutorialPageProps> = ({
  hasActiveEditorScene,
  onBackToHome,
  onBackToEditor,
  onOpenFarmerTemplateIn3DEditor,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Interactive simulation state
  const [currentTime, setCurrentTime] = useState<number>(1.48);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.5 | 1 | 1.5>(1);
  const [loopPlayback, setLoopPlayback] = useState<boolean>(true);
  const [showRigOverlay, setShowRigOverlay] = useState<boolean>(true);
  const [bendScale, setBendScale] = useState<number>(1.0);
  const [swingScale, setSwingScale] = useState<number>(1.0);

  // Curriculum & progress state
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [completedStepIds, setCompletedStepIds] = useState<string[]>(() => loadCompletedStepIds());
  const [copiedStepId, setCopiedStepId] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  // Persist completed steps
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(completedStepIds));
    } catch {
      // ignore storage quota errors
    }
  }, [completedStepIds]);

  // Simulation playback loop
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000) * playbackSpeed;
      lastTs = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= TUTORIAL_DURATION_SEC) {
          if (loopPlayback) return next % TUTORIAL_DURATION_SEC;
          setIsPlaying(false);
          return TUTORIAL_DURATION_SEC;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, playbackSpeed, loopPlayback]);

  const simState = useMemo(
    () => evaluateFarmerHoeingState(currentTime, { bendScale, swingScale }),
    [currentTime, bendScale, swingScale]
  );

  const activeStep = FARMER_TUTORIAL_STEPS[activeStepIndex] ?? FARMER_TUTORIAL_STEPS[0];
  const quizSummary = useMemo(() => computeQuizScore(quizAnswers), [quizAnswers]);

  const highlightFocus = useMemo(() => {
    switch (activeStep.id) {
      case 'step_1_environment':
        return 'environment';
      case 'step_2_rigging':
        return 'rig';
      case 'step_3_hoe_assembly':
        return 'hoe';
      case 'step_4_hoeing_keyframes':
        return 'keyframes';
      case 'step_5_secondary_motion':
        return 'secondary';
      case 'step_6_camera_audio_export':
        return 'camera_audio';
      default:
        return null;
    }
  }, [activeStep.id]);

  const toggleStepCompleted = (stepId: string) => {
    setCompletedStepIds((prev) =>
      prev.includes(stepId) ? prev.filter((id) => id !== stepId) : [...prev, stepId]
    );
  };

  const handleCopySnippet = async (stepId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedStepId(stepId);
      window.setTimeout(() => {
        setCopiedStepId((curr) => (curr === stepId ? null : curr));
      }, 2200);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePreviewStepInStage = (stepIdx: number) => {
    const step = FARMER_TUTORIAL_STEPS[stepIdx];
    if (!step) return;
    setActiveStepIndex(stepIdx);
    setIsPlaying(false);
    setCurrentTime(step.previewTime);
    setShowRigOverlay(step.showRigByDefault);
    scrollToSection('simulasi-rig');
  };

  const completedRatio = Math.round(
    (completedStepIds.length / FARMER_TUTORIAL_STEPS.length) * 100
  );

  return (
    <div
      ref={scrollContainerRef}
      data-testid="farmer-tutorial-page"
      className="fixed inset-0 z-50 bg-[#0d1016] text-slate-100 overflow-y-auto overflow-x-hidden"
    >
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 h-14 bg-[#12161f]/95 backdrop-blur border-b border-white/10 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Single-line navigation back + Brand Title */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={hasActiveEditorScene ? onBackToEditor : onBackToHome}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#181d29] hover:bg-[#22293a] border border-white/10 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
            <span className="sm:hidden">{hasActiveEditorScene ? 'Editor' : 'Beranda'}</span>
            <span className="hidden sm:inline">
              {hasActiveEditorScene ? 'Kembali ke Editor' : 'Beranda'}
            </span>
          </button>
          <span className="font-display text-xs sm:text-base font-semibold tracking-tight text-slate-100 truncate">
            Tutorial Animasi Sawah
          </span>
        </div>

        {/* Zone 2: 4 concise single-line section links */}
        <nav
          aria-label="Navigasi Tutorial"
          className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400"
        >
          <button
            type="button"
            onClick={() => scrollToSection('ringkasan')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Ringkasan
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('simulasi-rig')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Simulasi Rig
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('panduan-langkah')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Langkah 1–6
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('uji-pemahaman')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Uji Pemahaman
          </button>
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenFarmerTemplateIn3DEditor}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <span className="sm:hidden">Buka 3D</span>
            <span className="hidden sm:inline">Buka di Editor 3D</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content Container (1200px editorial width inside 1440px desktop) */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 space-y-12">
        {/* Section 1: Hero & Overview */}
        <section id="ringkasan" className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-white/10">
            <div className="space-y-2.5 max-w-3xl">
              <p className="text-xs text-amber-400 font-medium">
                Panduan Studio Interaktif · Durasi 10 Detik · 6 Langkah Terstruktur
              </p>
              <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-slate-100 [text-wrap:balance]">
                Membuat Animasi Petani Menyangkul di Sawah
              </h1>
              <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-2xl">
                Pelajari cara merakit lingkungan sawah beririgasi, menyusun hierarki sendi pinggang dan lengan, mengikat cangkul ke telapak tangan, hingga menyelaraskan keyframe ayunan dan cipratan lumpur.
              </p>
            </div>

            {/* Compact Progress Readout */}
            <div className="shrink-0 p-4 rounded-lg bg-[#12161f] border border-white/10 min-w-[240px] space-y-2">
              <div className="flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-400">Progres Tutorial</span>
                <span className="font-mono tabular-nums font-semibold text-amber-300">
                  {completedStepIds.length}/{FARMER_TUTORIAL_STEPS.length} ({completedRatio}%)
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all duration-200"
                  style={{ width: `${completedRatio}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Uji gerakan di simulasi lalu buka template langsung di viewport 3D.
              </p>
            </div>
          </div>
        </section>

        {/* Section 2: Interactive Two-Zone Kinematic Simulation Sandbox */}
        <section id="simulasi-rig" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-100">
                Laboratorium Kinematika & Sendi
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Putar animasi atau geser garis waktu untuk melihat perubahan sudut sendi, easing ayunan, dan cipratan tanah.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowRigOverlay((v) => !v)}
              aria-pressed={showRigOverlay}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto ${
                showRigOverlay
                  ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                  : 'bg-[#12161f] border-white/10 text-slate-300 hover:text-slate-100'
              }`}
            >
              {showRigOverlay ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{showRigOverlay ? 'Tulang & Sendi: Aktif' : 'Tampilkan Tulang & Sendi'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Zone (7 cols): Interactive Canvas + Transport & Scrubber */}
            <div className="lg:col-span-7 space-y-3">
              <FarmerHoeingStageCanvas
                currentTime={currentTime}
                showRigOverlay={showRigOverlay}
                highlightFocus={highlightFocus}
                params={{ bendScale, swingScale }}
              />

              {/* Playback Transport + Timeline Scrubber */}
              <div className="p-3.5 rounded-lg bg-[#12161f] border border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setCurrentTime(0);
                      }}
                      aria-label="Reset ke 0 detik"
                      className="p-2 rounded-md bg-[#181d29] hover:bg-[#22293a] border border-white/10 text-slate-300 hover:text-slate-100 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setCurrentTime((t) => Math.max(0, Number((t - 0.25).toFixed(2))));
                      }}
                      aria-label="Mundur 0.25 detik"
                      className="p-2 rounded-md bg-[#181d29] hover:bg-[#22293a] border border-white/10 text-slate-300 hover:text-slate-100 transition-colors"
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPlaying && currentTime >= TUTORIAL_DURATION_SEC - 0.05) {
                          setCurrentTime(0);
                        }
                        setIsPlaying((p) => !p);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlaying ? 'Jeda' : 'Putar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setCurrentTime((t) =>
                          Math.min(TUTORIAL_DURATION_SEC, Number((t + 0.25).toFixed(2)))
                        );
                      }}
                      aria-label="Maju 0.25 detik"
                      className="p-2 rounded-md bg-[#181d29] hover:bg-[#22293a] border border-white/10 text-slate-300 hover:text-slate-100 transition-colors"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#0d1016] border border-white/10">
                      {([0.5, 1, 1.5] as const).map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setPlaybackSpeed(spd)}
                          className={`px-2 py-1 rounded text-[11px] font-mono tabular-nums transition-colors whitespace-nowrap ${
                            playbackSpeed === spd
                              ? 'bg-[#1f2636] text-amber-300 font-semibold'
                              : 'text-slate-400 hover:text-slate-100'
                          }`}
                        >
                          {spd}×
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setLoopPlayback((v) => !v)}
                      aria-pressed={loopPlayback}
                      className={`px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                        loopPlayback
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-[#181d29] border-white/10 text-slate-400'
                      }`}
                    >
                      Loop: {loopPlayback ? 'Aktif' : 'Mati'}
                    </button>

                    <span className="font-mono tabular-nums text-xs text-slate-200 px-2">
                      {currentTime.toFixed(2)}s / {TUTORIAL_DURATION_SEC.toFixed(1)}s
                    </span>
                  </div>
                </div>

                {/* Time Scrubber */}
                <div className="space-y-1.5">
                  <label htmlFor="tutorial-time-scrubber" className="sr-only">
                    Waktu Timeline Animasi
                  </label>
                  <input
                    id="tutorial-time-scrubber"
                    type="range"
                    min={0}
                    max={TUTORIAL_DURATION_SEC}
                    step={0.01}
                    value={currentTime}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setCurrentTime(Number(e.target.value));
                    }}
                    className="w-full cursor-pointer"
                  />
                </div>

                {/* Clickable Keyframe Phase Markers */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {TUTORIAL_PHASE_MARKERS.map((marker) => {
                    const isNear = Math.abs(currentTime - marker.time) < 0.2;
                    return (
                      <button
                        key={`${marker.time}-${marker.shortLabel}`}
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setCurrentTime(marker.time);
                        }}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                          isNear
                            ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                            : 'bg-[#171c27] border-white/10 text-slate-400 hover:text-slate-100 hover:border-white/20'
                        }`}
                      >
                        <span className="font-mono tabular-nums mr-1 text-slate-500">
                          {marker.time.toFixed(2)}s
                        </span>
                        {marker.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Zone (5 cols): Control & Concept Deck */}
            <aside className="lg:col-span-5 rounded-lg bg-[#12161f] border border-white/10 p-5 space-y-5">
              {/* Active Phase Callout */}
              <div className="space-y-1.5 pb-4 border-b border-white/10">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-amber-400 font-semibold">
                    {simState.cycleNumber > 0
                      ? `Siklus ${simState.cycleNumber} dari 3`
                      : 'Penutup Scene'}
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    t = {simState.time.toFixed(2)}s
                  </span>
                </div>
                <h3 className="font-display text-base font-semibold text-slate-100">
                  {simState.phaseLabel}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {simState.phaseDescription}
                </p>
              </div>

              {/* Live Joint Telemetry */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-300">
                  Telemetri Sudut Sendi (Real-Time)
                </h4>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-2.5 rounded-md bg-[#0d1016] border border-white/8">
                    <p className="text-[11px] text-slate-400">Engsel Pinggang (Rx)</p>
                    <p className="font-mono tabular-nums text-sm font-semibold text-amber-300 mt-0.5">
                      {simState.torsoRx.toFixed(2)} rad
                    </p>
                  </div>
                  <div className="p-2.5 rounded-md bg-[#0d1016] border border-white/8">
                    <p className="text-[11px] text-slate-400">Bahu Kanan (Rx)</p>
                    <p className="font-mono tabular-nums text-sm font-semibold text-emerald-300 mt-0.5">
                      {simState.shoulderRx.toFixed(2)} rad
                    </p>
                  </div>
                  <div className="p-2.5 rounded-md bg-[#0d1016] border border-white/8">
                    <p className="text-[11px] text-slate-400">Siku Kanan (Rx)</p>
                    <p className="font-mono tabular-nums text-sm font-semibold text-sky-300 mt-0.5">
                      {simState.elbowRx.toFixed(2)} rad
                    </p>
                  </div>
                  <div className="p-2.5 rounded-md bg-[#0d1016] border border-white/8">
                    <p className="text-[11px] text-slate-400">Lebar Gundukan</p>
                    <p className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                      {simState.moundScaleX.toFixed(2)} m
                    </p>
                  </div>
                </div>
              </div>

              {/* Interactive Parameter Sliders */}
              <div className="space-y-3.5 pt-3 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
                    Eksperimen Parameter Gerak
                  </span>
                  {(bendScale !== 1 || swingScale !== 1) && (
                    <button
                      type="button"
                      onClick={() => {
                        setBendScale(1);
                        setSwingScale(1);
                      }}
                      className="text-[11px] text-amber-400 hover:text-amber-300 font-medium"
                    >
                      Reset Default
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="slider-bend" className="text-slate-300">
                      Kedalaman Membungkuk Pinggang
                    </label>
                    <span className="font-mono tabular-nums text-amber-300">
                      {Math.round(bendScale * 100)}%
                    </span>
                  </div>
                  <input
                    id="slider-bend"
                    type="range"
                    min={0.7}
                    max={1.3}
                    step={0.05}
                    value={bendScale}
                    onChange={(e) => setBendScale(Number(e.target.value))}
                    className="w-full cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="slider-swing" className="text-slate-300">
                      Amplitudo Ayunan Bahu
                    </label>
                    <span className="font-mono tabular-nums text-emerald-300">
                      {Math.round(swingScale * 100)}%
                    </span>
                  </div>
                  <input
                    id="slider-swing"
                    type="range"
                    min={0.7}
                    max={1.3}
                    step={0.05}
                    value={swingScale}
                    onChange={(e) => setSwingScale(Number(e.target.value))}
                    className="w-full cursor-pointer"
                  />
                </div>
              </div>
            </aside>
          </div>
        </section>

        {/* Section 3: 6-Step Guided Curriculum */}
        <section id="panduan-langkah" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-100">
                Panduan 6 Langkah di Kinetix 3D Studio
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Ikuti urutan langkah dari membangun lahan sawah hingga export video MP4/WebM.
              </p>
            </div>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              Langkah {activeStep.stepNumber} / {FARMER_TUTORIAL_STEPS.length}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Step List Sidebar */}
            <div className="lg:col-span-4 rounded-lg bg-[#12161f] border border-white/10 divide-y divide-white/8 overflow-hidden">
              {FARMER_TUTORIAL_STEPS.map((step, idx) => {
                const isActive = idx === activeStepIndex;
                const isDone = completedStepIds.includes(step.id);
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setActiveStepIndex(idx)}
                    className={`w-full px-4 py-3 text-left flex items-start gap-3 transition-colors ${
                      isActive ? 'bg-[#1a202e]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-6 h-6 rounded-md flex items-center justify-center text-xs font-mono tabular-nums font-semibold shrink-0 border ${
                        isDone
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                          : isActive
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-[#0d1016] border-white/10 text-slate-400'
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" /> : step.stepNumber}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <p
                        className={`text-xs font-semibold leading-snug ${
                          isActive ? 'text-amber-300' : 'text-slate-200'
                        }`}
                      >
                        {step.title}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {step.workspaceLabel} · {step.durationHint}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Step Detail Card */}
            <article className="lg:col-span-8 rounded-lg bg-[#12161f] border border-white/10 p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-white/10">
                <div className="space-y-1">
                  <p className="text-xs text-amber-400 font-medium">
                    Langkah 0{activeStep.stepNumber} · {activeStep.workspaceLabel} · {activeStep.durationHint}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-slate-100">
                    {activeStep.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed pt-1">
                    {activeStep.summary}
                  </p>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handlePreviewStepInStage(activeStepIndex)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#181d29] hover:bg-[#22293a] border border-white/10 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 text-amber-400" />
                    Pratinjau di Simulasi
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleStepCompleted(activeStep.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                      completedStepIds.includes(activeStep.id)
                        ? 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300'
                        : 'bg-[#181d29] hover:bg-[#22293a] border-white/10 text-slate-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {completedStepIds.includes(activeStep.id) ? 'Selesai' : 'Tandai Selesai'}
                  </button>
                </div>
              </div>

              {/* Numbered Actionable Instructions */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-300">
                  Urutan Pengerjaan
                </h4>
                <ol className="space-y-2">
                  {activeStep.instructions.map((inst, i) => (
                    <li
                      key={`${activeStep.id}-inst-${i}`}
                      className="flex items-start gap-3 text-xs sm:text-sm text-slate-300 leading-relaxed"
                    >
                      <span className="font-mono tabular-nums text-xs font-semibold text-amber-400 mt-0.5 shrink-0">
                        {i + 1}.
                      </span>
                      <span>{inst}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Exact Property / Keyframe Specs Table */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-300">
                  Nilai & Parameter Kunci
                </h4>
                <div className="rounded-md border border-white/10 bg-[#0d1016] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="py-2 px-3 font-medium">Komponen</th>
                        <th className="py-2 px-3 font-medium">Properti</th>
                        <th className="py-2 px-3 font-medium">Nilai Target</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {activeStep.keySpecs.map((spec) => (
                        <tr key={`${activeStep.id}-${spec.item}`}>
                          <td className="py-2 px-3 text-slate-200 font-medium">{spec.item}</td>
                          <td className="py-2 px-3 font-mono text-slate-400">{spec.property}</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-amber-300">
                            {spec.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Copyable Script Studio Code */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-slate-300">
                    Cuplikan Script Studio (JavaScript · API kx)
                  </h4>
                  <button
                    type="button"
                    onClick={() => handleCopySnippet(activeStep.id, activeStep.scriptSnippet)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#181d29] hover:bg-[#22293a] border border-white/10 text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap"
                  >
                    {copiedStepId === activeStep.id ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-300">Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 text-slate-400" />
                        <span>Salin Kode</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3.5 rounded-md bg-[#090b10] border border-white/10 overflow-x-auto font-mono text-xs text-slate-200 leading-relaxed">
                  <code>{activeStep.scriptSnippet}</code>
                </pre>
              </div>

              {/* Pro Tip (hairline box, no thick left border) */}
              <div className="p-3.5 rounded-md bg-[#161b26] border border-white/10 text-xs text-slate-300 leading-relaxed">
                <span className="font-semibold text-amber-300 mr-1.5">Catatan Teknis:</span>{' '}
                {activeStep.tip}
              </div>

              {/* Step Pagination Footer */}
              <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={activeStepIndex === 0}
                  onClick={() => setActiveStepIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#181d29] hover:bg-[#22293a] disabled:opacity-40 disabled:pointer-events-none border border-white/10 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Langkah Sebelumnya
                </button>

                {activeStepIndex < FARMER_TUTORIAL_STEPS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveStepIndex((i) =>
                        Math.min(FARMER_TUTORIAL_STEPS.length - 1, i + 1)
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Langkah Berikutnya
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenFarmerTemplateIn3DEditor}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Praktikkan di Editor 3D
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </article>
          </div>
        </section>

        {/* Section 4: Knowledge Check & Practice Launch */}
        <section id="uji-pemahaman" className="space-y-5 pb-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-100">
                Uji Pemahaman Rig & Keyframe
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Periksa pemahaman konsep utama sebelum memodifikasi animasi petani di editor 3D.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-300">
              Skor: {quizSummary.correctCount}/{quizSummary.totalCount} benar
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {FARMER_QUIZ_QUESTIONS.map((q, qIdx) => {
              const selected = quizAnswers[q.id];
              const isAnswered = typeof selected === 'number';
              const isCorrect = isAnswered && selected === q.correctIndex;
              return (
                <div
                  key={q.id}
                  className="rounded-lg bg-[#12161f] border border-white/10 p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-slate-100 leading-relaxed">
                      <span className="font-mono text-amber-400 mr-1.5">{qIdx + 1}.</span>
                      {q.question}
                    </p>
                    <div className="space-y-2">
                      {q.options.map((opt, optIdx) => {
                        const chosen = selected === optIdx;
                        const rightOpt = optIdx === q.correctIndex;
                        let cls =
                          'bg-[#0d1016] border-white/10 text-slate-300 hover:border-white/25';
                        if (isAnswered) {
                          if (rightOpt) {
                            cls = 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200';
                          } else if (chosen) {
                            cls = 'bg-rose-500/15 border-rose-500/50 text-rose-200';
                          }
                        }
                        return (
                          <button
                            key={`${q.id}-opt-${optIdx}`}
                            type="button"
                            onClick={() =>
                              setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className={`w-full text-left px-3 py-2 rounded-md border text-xs leading-snug transition-colors ${cls}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {isAnswered && (
                    <p
                      className={`text-[11px] leading-relaxed pt-2 border-t border-white/10 ${
                        isCorrect ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {isCorrect ? 'Benar — ' : 'Belum tepat — '}
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Final Practical Launch Banner */}
          <div className="rounded-lg bg-[#12161f] border border-white/10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-slate-100">
                Siap Mencoba Langsung di Viewport 3D?
              </h3>
              <p className="text-xs text-slate-400 max-w-xl leading-relaxed">
                Muat scene lengkap Animasi Petani Mencangkul Sawah di Kinetix 3D Studio untuk memeriksa seluruh node, mengedit keyframe di Timeline, atau merender video.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenFarmerTemplateIn3DEditor}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <span>Buka Proyek Petani Sawah di Editor 3D</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
