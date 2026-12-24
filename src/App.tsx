import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Lock,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { BreathingVisualizer } from './components/BreathingVisualizer';
import { CheckInPrompt } from './components/CheckInPrompt';
import { ControlPanel } from './components/ControlPanel';
import { FloatingControl } from './components/FloatingControl';
import {
  AnimationStyle,
  AutoRemixConfig,
  DEFAULT_AUTO_REMIX,
  DEFAULT_PHASE_SOUNDS,
  DEFAULT_PHRASE_BANKS,
  DEFAULT_SYNTH_BREATH_INTRO,
  DEFAULT_VOICE_PROMPTS,
  HoldPhaseKey,
  PRESET_OPTIONS,
  PhaseDurations,
  PhaseKey,
  PhaseSounds,
  PhraseBanks,
  PracticeLogEntry,
  PresetId,
  ProgressionMode,
  SessionSummary,
  SoundStyle,
  SynthBreathIntroConfig,
  VoiceLang,
  VoicePromptKey,
  VoicePrompts,
} from './types/breathing';
import { soundEngine } from './utils/soundEngine';

const STORAGE_KEY = 'calma_breathing_prefs_v10';
const LEGACY_STORAGE_KEY = 'calma_breathing_prefs_v9';
const HISTORY_STORAGE_KEY = 'calma_practice_history_v1';
const PHRASE_BANKS_STORAGE_KEY = 'calma_phrase_banks_v2';
const LEGACY_PHRASE_BANKS_KEY = 'calma_phrase_banks_v1';
const PHASE_SEQUENCE: PhaseKey[] = ['inhale', 'hold1', 'exhale', 'hold2'];
const MAX_PROGRESSIVE_SECONDS = 120;

const DEFAULT_DURATIONS: PhaseDurations = {
  inhale: 20,
  hold1: 4,
  exhale: 20,
  hold2: 4,
};

interface StoredPrefs {
  preset: PresetId;
  baseDurations: PhaseDurations;
  progressionMode: ProgressionMode;
  progressiveStep?: boolean;
  voicePrompts: VoicePrompts;
  animationStyle: AnimationStyle;
  phaseSounds: PhaseSounds;
  synthBreathIntro?: SynthBreathIntroConfig;
  autoRemix?: AutoRemixConfig;
  soundStyle?: SoundStyle;
}

function cloneDefaultPrompts(): VoicePrompts {
  return {
    inhale: { ...DEFAULT_VOICE_PROMPTS.inhale },
    hold1: { ...DEFAULT_VOICE_PROMPTS.hold1 },
    exhale: { ...DEFAULT_VOICE_PROMPTS.exhale },
    hold2: { ...DEFAULT_VOICE_PROMPTS.hold2 },
    checkIn: { ...DEFAULT_VOICE_PROMPTS.checkIn },
  };
}

function sanitizePrompts(raw?: Partial<VoicePrompts>): VoicePrompts {
  const defaults = cloneDefaultPrompts();
  if (!raw) return defaults;
  const keys: VoicePromptKey[] = ['inhale', 'hold1', 'exhale', 'hold2', 'checkIn'];
  const result = { ...defaults };
  for (const k of keys) {
    const entry = raw[k];
    if (entry) {
      result[k] = {
        enabled: typeof entry.enabled === 'boolean' ? entry.enabled : defaults[k].enabled,
        text: typeof entry.text === 'string' ? entry.text : defaults[k].text,
        lang:
          entry.lang === 'es' ||
          entry.lang === 'en' ||
          entry.lang === 'pt' ||
          entry.lang === 'nl'
            ? entry.lang
            : defaults[k].lang,
      };
    }
  }
  return result;
}

const VALID_SOUNDS: SoundStyle[] = [
  'none',
  'beeps',
  'triple_beep',
  'continuous_beep',
  'deep_water',
  'bell',
  'tibetan_bell',
  'chime',
  'glide',
];

function isValidSound(val: unknown): val is SoundStyle {
  return typeof val === 'string' && VALID_SOUNDS.includes(val as SoundStyle);
}

function cloneDefaultPhaseSounds(singleFallback?: SoundStyle): PhaseSounds {
  if (singleFallback && isValidSound(singleFallback)) {
    return {
      inhale: singleFallback,
      hold1: singleFallback,
      exhale: singleFallback,
      hold2: singleFallback,
    };
  }
  return { ...DEFAULT_PHASE_SOUNDS };
}

function sanitizePhaseSounds(raw?: Partial<PhaseSounds>, fallbackSingle?: SoundStyle): PhaseSounds {
  const base = cloneDefaultPhaseSounds(fallbackSingle);
  if (!raw) return base;
  return {
    inhale: isValidSound(raw.inhale) ? raw.inhale : base.inhale,
    hold1: isValidSound(raw.hold1) ? raw.hold1 : base.hold1,
    exhale: isValidSound(raw.exhale) ? raw.exhale : base.exhale,
    hold2: isValidSound(raw.hold2) ? raw.hold2 : base.hold2,
  };
}

function resolveModeFromParsed(parsed: Partial<StoredPrefs>): ProgressionMode {
  if (
    parsed.progressionMode === 'up' ||
    parsed.progressionMode === 'steady' ||
    parsed.progressionMode === 'down'
  ) {
    return parsed.progressionMode;
  }
  return 'steady';
}

function sanitizeBaseDurations(raw?: Partial<PhaseDurations>): PhaseDurations {
  return {
    inhale: Math.max(1, Math.min(120, Number(raw?.inhale) || 4)),
    hold1: Math.max(0, Math.min(120, Number(raw?.hold1) ?? 4)),
    exhale: Math.max(1, Math.min(120, Number(raw?.exhale) || 4)),
    hold2: Math.max(0, Math.min(120, Number(raw?.hold2) ?? 4)),
  };
}

function sanitizeSynthBreathIntro(
  raw?: Partial<SynthBreathIntroConfig>
): SynthBreathIntroConfig {
  return {
    inhale: typeof raw?.inhale === 'boolean' ? raw.inhale : DEFAULT_SYNTH_BREATH_INTRO.inhale,
    exhale: typeof raw?.exhale === 'boolean' ? raw.exhale : DEFAULT_SYNTH_BREATH_INTRO.exhale,
  };
}

function sanitizeAutoRemix(raw?: Partial<AutoRemixConfig>): AutoRemixConfig {
  return {
    hold1: typeof raw?.hold1 === 'boolean' ? raw.hold1 : DEFAULT_AUTO_REMIX.hold1,
    hold2: typeof raw?.hold2 === 'boolean' ? raw.hold2 : DEFAULT_AUTO_REMIX.hold2,
  };
}

function loadPrefs(): StoredPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
      return {
        preset: parsed.preset ?? 'custom',
        baseDurations: sanitizeBaseDurations(parsed.baseDurations),
        progressionMode: resolveModeFromParsed(parsed),
        voicePrompts: sanitizePrompts(parsed.voicePrompts),
        animationStyle: parsed.animationStyle ?? 'waterbowl',
        phaseSounds: sanitizePhaseSounds(parsed.phaseSounds, parsed.soundStyle),
        synthBreathIntro: sanitizeSynthBreathIntro(parsed.synthBreathIntro),
        autoRemix: sanitizeAutoRemix(parsed.autoRemix),
      };
    }

    // Migrate v9 preferences while adopting deep_water as the new default exhale sound
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<StoredPrefs>;
      const migratedPrompts = sanitizePrompts(legacy.voicePrompts);
      if (!migratedPrompts.hold1.text.trim()) {
        migratedPrompts.hold1 = { ...migratedPrompts.hold1, text: DEFAULT_VOICE_PROMPTS.hold1.text, lang: 'pt' };
      }
      if (!migratedPrompts.hold2.text.trim() || migratedPrompts.hold2.text.trim() === 'forma.') {
        migratedPrompts.hold2 = { ...migratedPrompts.hold2, text: DEFAULT_VOICE_PROMPTS.hold2.text, lang: 'pt' };
      }
      const migratedSounds = sanitizePhaseSounds(legacy.phaseSounds, legacy.soundStyle);
      if (migratedSounds.exhale === 'glide') {
        migratedSounds.exhale = 'deep_water';
      }
      return {
        preset: legacy.preset ?? 'custom',
        baseDurations: sanitizeBaseDurations(legacy.baseDurations),
        progressionMode: resolveModeFromParsed(legacy),
        voicePrompts: migratedPrompts,
        animationStyle: legacy.animationStyle ?? 'waterbowl',
        phaseSounds: migratedSounds,
        synthBreathIntro: sanitizeSynthBreathIntro(legacy.synthBreathIntro),
        autoRemix: sanitizeAutoRemix(legacy.autoRemix),
      };
    }
  } catch {
    // Fallback to defaults below
  }

  return {
    preset: 'custom',
    baseDurations: DEFAULT_DURATIONS,
    progressionMode: 'steady',
    voicePrompts: cloneDefaultPrompts(),
    animationStyle: 'waterbowl',
    phaseSounds: cloneDefaultPhaseSounds(),
    synthBreathIntro: { ...DEFAULT_SYNTH_BREATH_INTRO },
    autoRemix: { ...DEFAULT_AUTO_REMIX },
  };
}

function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadPracticeHistory(): PracticeLogEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PracticeLogEntry =>
        item &&
        typeof item.id === 'string' &&
        typeof item.dateKey === 'string' &&
        typeof item.completedAt === 'string' &&
        typeof item.totalSeconds === 'number' &&
        typeof item.cyclesCompleted === 'number'
    );
  } catch {
    return [];
  }
}

function mergeUniquePhrases(base: string[], extra: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of [...base, ...extra]) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function loadPhraseBanks(): PhraseBanks {
  const clean = (arr: unknown): string[] =>
    Array.isArray(arr)
      ? arr.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim())
      : [];

  try {
    const raw = localStorage.getItem(PHRASE_BANKS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PhraseBanks>;
      return {
        hold1: clean(parsed.hold1),
        hold2: clean(parsed.hold2),
      };
    }

    // Migrate v1 custom phrases on top of the new defaults
    const legacyRaw = localStorage.getItem(LEGACY_PHRASE_BANKS_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<PhraseBanks>;
      return {
        hold1: mergeUniquePhrases(DEFAULT_PHRASE_BANKS.hold1, clean(legacy.hold1)),
        hold2: mergeUniquePhrases(DEFAULT_PHRASE_BANKS.hold2, clean(legacy.hold2)),
      };
    }
  } catch {
    // Fallback to defaults below
  }

  return {
    hold1: [...DEFAULT_PHRASE_BANKS.hold1],
    hold2: [...DEFAULT_PHRASE_BANKS.hold2],
  };
}

function pickRandomPhrase(list: string[], currentText: string): string | null {
  if (list.length === 0) return null;
  if (list.length === 1) return list[0];
  const curr = currentText.trim();
  const candidates = list.filter((p) => p.trim() !== curr);
  const pool = candidates.length > 0 ? candidates : list;
  return pool[Math.floor(Math.random() * pool.length)];
}

function formatDuration(totalSec: number): string {
  const rounded = Math.floor(totalSec);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getNextNonZeroPhase(afterPhase: PhaseKey | null, durations: PhaseDurations): {
  phase: PhaseKey;
  wrappedCycle: boolean;
} {
  const startIdx = afterPhase ? PHASE_SEQUENCE.indexOf(afterPhase) + 1 : 0;
  for (let i = startIdx; i < PHASE_SEQUENCE.length; i++) {
    const candidate = PHASE_SEQUENCE[i];
    if (durations[candidate] > 0) {
      return { phase: candidate, wrappedCycle: false };
    }
  }
  for (let i = 0; i < PHASE_SEQUENCE.length; i++) {
    const candidate = PHASE_SEQUENCE[i];
    if (durations[candidate] > 0) {
      return { phase: candidate, wrappedCycle: true };
    }
  }
  return { phase: 'inhale', wrappedCycle: true };
}

function durationsToInputs(d: PhaseDurations): Record<keyof PhaseDurations, string> {
  return {
    inhale: String(d.inhale),
    hold1: String(d.hold1),
    exhale: String(d.exhale),
    hold2: String(d.hold2),
  };
}

export default function App() {
  const initial = useMemo(() => loadPrefs(), []);

  const [preset, setPreset] = useState<PresetId>(initial.preset);
  const [baseDurations, setBaseDurations] = useState<PhaseDurations>(initial.baseDurations);
  const [draftInputs, setDraftInputs] = useState<Record<keyof PhaseDurations, string>>(() =>
    durationsToInputs(initial.baseDurations)
  );
  const [activeDurations, setActiveDurations] = useState<PhaseDurations>(initial.baseDurations);

  const [progressionMode, setProgressionMode] = useState<ProgressionMode>(
    initial.progressionMode
  );
  const [voicePrompts, setVoicePrompts] = useState<VoicePrompts>(initial.voicePrompts);
  const [animationStyle, setAnimationStyle] = useState<AnimationStyle>(initial.animationStyle);
  const [phaseSounds, setPhaseSounds] = useState<PhaseSounds>(initial.phaseSounds);
  const [synthBreathIntro, setSynthBreathIntro] = useState<SynthBreathIntroConfig>(
    () => initial.synthBreathIntro ?? { ...DEFAULT_SYNTH_BREATH_INTRO }
  );

  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [currentPhase, setCurrentPhase] = useState<PhaseKey>('inhale');
  const [phaseElapsed, setPhaseElapsed] = useState<number>(0);
  const [cyclesCompleted, setCyclesCompleted] = useState<number>(0);
  const [totalSeconds, setTotalSeconds] = useState<number>(0);
  const [checkInCycle, setCheckInCycle] = useState<number | null>(null);
  const [sessionSummary, setSessionSummary] = useState<SessionSummary | null>(null);
  const [practiceLog, setPracticeLog] = useState<PracticeLogEntry[]>(() => loadPracticeHistory());
  const [phraseBanks, setPhraseBanks] = useState<PhraseBanks>(() => loadPhraseBanks());
  const [autoRemix, setAutoRemix] = useState<AutoRemixConfig>(
    () => initial.autoRemix ?? { ...DEFAULT_AUTO_REMIX }
  );
  const [showControls, setShowControls] = useState<boolean>(true);

  const timerRef = useRef({
    phase: 'inhale' as PhaseKey,
    elapsed: 0,
    cyclesCompleted: 0,
    totalSeconds: 0,
    lastSpokenSegmentIdx: -1,
    activeDurations: initial.baseDurations,
    progressionMode: initial.progressionMode,
    voicePrompts: initial.voicePrompts,
    phaseSounds: initial.phaseSounds,
    synthBreathIntro: initial.synthBreathIntro ?? { ...DEFAULT_SYNTH_BREATH_INTRO },
    phraseBanks: { hold1: [] as string[], hold2: [] as string[] } as PhraseBanks,
    autoRemix: initial.autoRemix ?? { ...DEFAULT_AUTO_REMIX },
  });

  useEffect(() => {
    timerRef.current.progressionMode = progressionMode;
  }, [progressionMode]);

  useEffect(() => {
    timerRef.current.voicePrompts = voicePrompts;
  }, [voicePrompts]);

  useEffect(() => {
    timerRef.current.phaseSounds = phaseSounds;
  }, [phaseSounds]);

  useEffect(() => {
    timerRef.current.synthBreathIntro = synthBreathIntro;
  }, [synthBreathIntro]);

  useEffect(() => {
    timerRef.current.phraseBanks = phraseBanks;
  }, [phraseBanks]);

  useEffect(() => {
    timerRef.current.autoRemix = autoRemix;
  }, [autoRemix]);

  useEffect(() => {
    try {
      const prefs: StoredPrefs = {
        preset,
        baseDurations,
        progressionMode,
        voicePrompts,
        animationStyle,
        phaseSounds,
        synthBreathIntro,
        autoRemix,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    preset,
    baseDurations,
    progressionMode,
    voicePrompts,
    animationStyle,
    phaseSounds,
    synthBreathIntro,
    autoRemix,
  ]);

  const resetSession = useCallback(
    (nextBase: PhaseDurations = baseDurations) => {
      soundEngine.stopActiveGlide();
      soundEngine.stopSynthBreathIntro();
      soundEngine.stopKeepAlive();
      soundEngine.stopVoice();
      setIsRunning(false);
      setCheckInCycle(null);
      setCurrentPhase('inhale');
      setPhaseElapsed(0);
      setCyclesCompleted(0);
      setTotalSeconds(0);
      setActiveDurations(nextBase);

      timerRef.current.phase = 'inhale';
      timerRef.current.elapsed = 0;
      timerRef.current.cyclesCompleted = 0;
      timerRef.current.totalSeconds = 0;
      timerRef.current.lastSpokenSegmentIdx = -1;
      timerRef.current.activeDurations = nextBase;
    },
    [baseDurations]
  );

  const handleToggleRun = useCallback(() => {
    soundEngine.unlock();

    if (isRunning) {
      soundEngine.stopActiveGlide();
      soundEngine.stopSynthBreathIntro();
      soundEngine.stopKeepAlive();
      soundEngine.stopVoice();
      setIsRunning(false);
      return;
    }

    setSessionSummary(null);
    soundEngine.startKeepAlive();
    const {
      phase,
      elapsed,
      activeDurations: currDur,
      phaseSounds: currSounds,
      voicePrompts: currPrompts,
      synthBreathIntro: currBreathIntro,
      lastSpokenSegmentIdx,
    } = timerRef.current;
    const phaseDur = currDur[phase];
    const remaining = Math.max(0.2, phaseDur - elapsed);
    const segments = soundEngine.getPhaseSegments(phase, currPrompts);
    const segIdx =
      segments.length > 0 && phaseDur > 0
        ? Math.min(segments.length - 1, Math.floor((elapsed / phaseDur) * segments.length))
        : 0;
    const shouldSpeakNow =
      segments.length > 0 &&
      segIdx > lastSpokenSegmentIdx &&
      Boolean(segments[segIdx]);

    soundEngine.playPhaseCue(currSounds[phase], phase, remaining, shouldSpeakNow ? 0.45 : 1);
    const introRemaining = Math.min(10, phaseDur) - elapsed;
    if ((phase === 'inhale' || phase === 'exhale') && currBreathIntro[phase] && introRemaining > 0.15) {
      soundEngine.playSynthBreathIntro(phase, introRemaining, shouldSpeakNow ? 0.55 : 0.9);
    } else {
      soundEngine.stopSynthBreathIntro();
    }
    if (segments.length > 0 && segIdx > lastSpokenSegmentIdx) {
      timerRef.current.lastSpokenSegmentIdx = segIdx;
      if (segments[segIdx]) {
        soundEngine.speakPhaseSegment(phase, currPrompts, segIdx);
      }
    }
    setIsRunning(true);
  }, [isRunning]);

  // Keyboard shortcut: Space to play/pause, R to reset (ignored inside text/number inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleToggleRun();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        setSessionSummary(null);
        resetSession();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleRun, resetSession]);

  // Background-safe Web Worker + 60fps rAF breathing loop
  useEffect(() => {
    if (!isRunning) {
      soundEngine.stopKeepAlive();
      return;
    }

    soundEngine.startKeepAlive();

    let rafId = 0;
    let lastTime = performance.now();
    let worker: Worker | null = null;
    let workerUrl: string | null = null;
    let fallbackIntervalId: number | null = null;

    const advance = (now: number) => {
      const dt = Math.max(0, (now - lastTime) / 1000);
      if (dt <= 0) return;
      lastTime = now;

      const state = timerRef.current;
      state.elapsed += dt;
      state.totalSeconds += dt;

      let safetySteps = 0;
      while (state.elapsed >= state.activeDurations[state.phase] && safetySteps < 20) {
        safetySteps++;
        const phaseDur = state.activeDurations[state.phase];
        const overflow = state.elapsed - phaseDur;
        const { phase: nextPhase, wrappedCycle } = getNextNonZeroPhase(
          state.phase,
          state.activeDurations
        );

        if (wrappedCycle) {
          const completed = state.cyclesCompleted + 1;
          state.cyclesCompleted = completed;
          setCyclesCompleted(completed);

          // Rotate hold phrases when auto-remix is active for that phase
          let nextPrompts: VoicePrompts = state.voicePrompts;
          let promptsChanged = false;
          for (const holdKey of ['hold1', 'hold2'] as const) {
            if (!state.autoRemix[holdKey]) continue;
            const bank = state.phraseBanks[holdKey];
            if (bank.length <= 1) continue;
            const currText: string = nextPrompts[holdKey].text;
            const nextText = pickRandomPhrase(bank, currText);
            if (nextText !== null && nextText !== currText) {
              nextPrompts = {
                ...nextPrompts,
                [holdKey]: {
                  ...nextPrompts[holdKey],
                  text: nextText,
                },
              };
              promptsChanged = true;
            }
          }
          if (promptsChanged) {
            state.voicePrompts = nextPrompts;
            setVoicePrompts(nextPrompts);
          }

          let nextDurations = state.activeDurations;
          if (state.progressionMode === 'up') {
            nextDurations = {
              ...state.activeDurations,
              inhale: Math.min(MAX_PROGRESSIVE_SECONDS, state.activeDurations.inhale + 1),
              exhale: Math.min(MAX_PROGRESSIVE_SECONDS, state.activeDurations.exhale + 1),
            };
            state.activeDurations = nextDurations;
            setActiveDurations(nextDurations);
          } else if (state.progressionMode === 'down') {
            nextDurations = {
              ...state.activeDurations,
              inhale: Math.max(1, state.activeDurations.inhale - 1),
              exhale: Math.max(1, state.activeDurations.exhale - 1),
            };
            state.activeDurations = nextDurations;
            setActiveDurations(nextDurations);
          }

          const firstPhase = getNextNonZeroPhase(null, nextDurations).phase;
          state.phase = firstPhase;
          state.elapsed = overflow;
          const firstDur = nextDurations[firstPhase];
          const firstSegments = soundEngine.getPhaseSegments(firstPhase, state.voicePrompts);
          const firstSegIdx =
            firstSegments.length > 0 && firstDur > 0
              ? Math.min(
                  firstSegments.length - 1,
                  Math.floor((state.elapsed / firstDur) * firstSegments.length)
                )
              : 0;

          const shouldCheckIn = state.voicePrompts.checkIn.enabled && completed % 5 === 0;
          if (shouldCheckIn) {
            const spoke = soundEngine.speakCheckIn(completed, state.voicePrompts, firstPhase);
            state.lastSpokenSegmentIdx = firstSegments.length > 0 ? firstSegIdx : -1;
            soundEngine.playPhaseCue(
              state.phaseSounds[firstPhase],
              firstPhase,
              firstDur,
              spoke ? 0.3 : 1
            );
            if (
              (firstPhase === 'inhale' || firstPhase === 'exhale') &&
              state.synthBreathIntro[firstPhase]
            ) {
              soundEngine.playSynthBreathIntro(firstPhase, firstDur, spoke ? 0.45 : 0.9);
            } else {
              soundEngine.stopSynthBreathIntro();
            }
            setCheckInCycle(completed);
          } else {
            const spoke = soundEngine.speakPhaseSegment(
              firstPhase,
              state.voicePrompts,
              firstSegIdx
            );
            state.lastSpokenSegmentIdx = firstSegments.length > 0 ? firstSegIdx : -1;
            soundEngine.playPhaseCue(
              state.phaseSounds[firstPhase],
              firstPhase,
              firstDur,
              spoke ? 0.45 : 1
            );
            if (
              (firstPhase === 'inhale' || firstPhase === 'exhale') &&
              state.synthBreathIntro[firstPhase]
            ) {
              soundEngine.playSynthBreathIntro(firstPhase, firstDur, spoke ? 0.55 : 0.9);
            } else {
              soundEngine.stopSynthBreathIntro();
            }
          }
        } else {
          state.phase = nextPhase;
          state.elapsed = overflow;
          const nextDur = state.activeDurations[nextPhase];
          const nextSegments = soundEngine.getPhaseSegments(nextPhase, state.voicePrompts);
          const nextSegIdx =
            nextSegments.length > 0 && nextDur > 0
              ? Math.min(
                  nextSegments.length - 1,
                  Math.floor((state.elapsed / nextDur) * nextSegments.length)
                )
              : 0;
          const spoke = soundEngine.speakPhaseSegment(nextPhase, state.voicePrompts, nextSegIdx);
          state.lastSpokenSegmentIdx = nextSegments.length > 0 ? nextSegIdx : -1;
          soundEngine.playPhaseCue(
            state.phaseSounds[nextPhase],
            nextPhase,
            nextDur,
            spoke ? 0.45 : 1
          );
          if (
            (nextPhase === 'inhale' || nextPhase === 'exhale') &&
            state.synthBreathIntro[nextPhase]
          ) {
            soundEngine.playSynthBreathIntro(nextPhase, nextDur, spoke ? 0.55 : 0.9);
          } else {
            soundEngine.stopSynthBreathIntro();
          }
        }
      }

      const currPhaseDur = state.activeDurations[state.phase];
      const currSegments = soundEngine.getPhaseSegments(state.phase, state.voicePrompts);
      if (currSegments.length > 1 && currPhaseDur > 0) {
        const segIdx = Math.min(
          currSegments.length - 1,
          Math.floor((state.elapsed / currPhaseDur) * currSegments.length)
        );
        if (segIdx > state.lastSpokenSegmentIdx) {
          state.lastSpokenSegmentIdx = segIdx;
          soundEngine.speakPhaseSegment(state.phase, state.voicePrompts, segIdx);
        }
      }

      setCurrentPhase(state.phase);
      setPhaseElapsed(state.elapsed);
      setTotalSeconds(state.totalSeconds);
    };

    try {
      const workerCode = `
        let id = setInterval(() => postMessage('tick'), 150);
        onmessage = (e) => {
          if (e.data === 'stop') {
            clearInterval(id);
            close();
          }
        };
      `;
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      workerUrl = URL.createObjectURL(blob);
      worker = new Worker(workerUrl);
      worker.onmessage = () => {
        advance(performance.now());
      };
    } catch {
      fallbackIntervalId = window.setInterval(() => {
        advance(performance.now());
      }, 250);
    }

    const renderFrame = (now: number) => {
      advance(now);
      rafId = requestAnimationFrame(renderFrame);
    };
    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      if (worker) {
        worker.postMessage('stop');
        worker.terminate();
      }
      if (workerUrl) {
        URL.revokeObjectURL(workerUrl);
      }
      if (fallbackIntervalId !== null) {
        window.clearInterval(fallbackIntervalId);
      }
    };
  }, [isRunning]);

  const handleSelectPreset = (presetId: PresetId) => {
    setPreset(presetId);
    if (presetId === 'custom') return;
    const found = PRESET_OPTIONS.find((p) => p.id === presetId);
    if (!found) return;
    setDraftInputs(durationsToInputs(found.durations));
    setBaseDurations(found.durations);
    setSessionSummary(null);
    resetSession(found.durations);
  };

  const handleDraftChange = (key: keyof PhaseDurations, rawValue: string) => {
    setPreset('custom');
    setDraftInputs((prev) => ({
      ...prev,
      [key]: rawValue,
    }));

    if (rawValue.trim() === '') return;
    const parsed = parseInt(rawValue, 10);
    if (Number.isNaN(parsed)) return;

    const minVal = key === 'inhale' || key === 'exhale' ? 1 : 0;
    const safeVal = Math.max(minVal, Math.min(MAX_PROGRESSIVE_SECONDS, parsed));

    setBaseDurations((prev) => ({ ...prev, [key]: safeVal }));
    const nextActive = {
      ...timerRef.current.activeDurations,
      [key]: safeVal,
    };
    timerRef.current.activeDurations = nextActive;
    setActiveDurations(nextActive);
  };

  const handleCommitDraftField = (key: keyof PhaseDurations) => {
    const minVal = key === 'inhale' || key === 'exhale' ? 1 : 0;
    const parsed = parseInt(draftInputs[key], 10);
    const safeVal = Number.isNaN(parsed)
      ? baseDurations[key]
      : Math.max(minVal, Math.min(MAX_PROGRESSIVE_SECONDS, parsed));

    setDraftInputs((prev) => ({ ...prev, [key]: String(safeVal) }));
    setBaseDurations((prev) => ({ ...prev, [key]: safeVal }));
    const nextActive = {
      ...timerRef.current.activeDurations,
      [key]: safeVal,
    };
    timerRef.current.activeDurations = nextActive;
    setActiveDurations(nextActive);
  };

  // Live per-phase ±10s adjustment (updates base, draft, and active running durations without stopping)
  const handleNudgePhase = (key: PhaseKey, delta: number) => {
    const minVal = key === 'inhale' || key === 'exhale' ? 1 : 0;
    const clampVal = (v: number) => Math.max(minVal, Math.min(MAX_PROGRESSIVE_SECONDS, v));

    setPreset('custom');
    const nextBaseVal = clampVal(baseDurations[key] + delta);
    const nextBase = { ...baseDurations, [key]: nextBaseVal };
    setBaseDurations(nextBase);
    setDraftInputs(durationsToInputs(nextBase));

    const nextActiveVal = clampVal(timerRef.current.activeDurations[key] + delta);
    const nextActive = { ...timerRef.current.activeDurations, [key]: nextActiveVal };
    timerRef.current.activeDurations = nextActive;
    setActiveDurations(nextActive);
  };

  // Live ±10s adjustment for active inhale + exhale together without stopping
  const handleNudgeActivePair = (delta: number) => {
    const clampPair = (v: number) => Math.max(1, Math.min(MAX_PROGRESSIVE_SECONDS, v));
    const curr = timerRef.current.activeDurations;
    const nextActive: PhaseDurations = {
      ...curr,
      inhale: clampPair(curr.inhale + delta),
      exhale: clampPair(curr.exhale + delta),
    };
    timerRef.current.activeDurations = nextActive;
    setActiveDurations(nextActive);
  };

  const handleSelectPhaseSound = (phase: PhaseKey, nextSound: SoundStyle) => {
    soundEngine.unlock();
    const nextSounds: PhaseSounds = {
      ...timerRef.current.phaseSounds,
      [phase]: nextSound,
    };
    timerRef.current.phaseSounds = nextSounds;
    setPhaseSounds(nextSounds);

    if (isRunning && timerRef.current.phase === phase) {
      const { elapsed, activeDurations: currDur } = timerRef.current;
      const remaining = Math.max(0.2, currDur[phase] - elapsed);
      soundEngine.playPhaseCue(nextSound, phase, remaining);
    }
  };

  const handleToggleSynthBreathIntro = (phase: 'inhale' | 'exhale') => {
    soundEngine.unlock();
    const nextEnabled = !timerRef.current.synthBreathIntro[phase];
    const nextConfig: SynthBreathIntroConfig = {
      ...timerRef.current.synthBreathIntro,
      [phase]: nextEnabled,
    };
    timerRef.current.synthBreathIntro = nextConfig;
    setSynthBreathIntro(nextConfig);

    if (isRunning && timerRef.current.phase === phase) {
      if (nextEnabled) {
        const remaining =
          Math.min(10, timerRef.current.activeDurations[phase]) - timerRef.current.elapsed;
        if (remaining > 0.15) {
          soundEngine.playSynthBreathIntro(phase, remaining, 0.9);
        }
      } else {
        soundEngine.stopSynthBreathIntro();
      }
    }
  };

  const handleToggleVoicePrompt = (key: VoicePromptKey) => {
    setVoicePrompts((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        enabled: !prev[key].enabled,
      },
    }));
  };

  const handleChangeVoicePromptText = (key: VoicePromptKey, text: string) => {
    setVoicePrompts((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        text,
      },
    }));
  };

  const handleChangeVoicePromptLang = (key: VoicePromptKey, lang: VoiceLang) => {
    setVoicePrompts((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        lang,
      },
    }));
  };

  useEffect(() => {
    try {
      localStorage.setItem(PHRASE_BANKS_STORAGE_KEY, JSON.stringify(phraseBanks));
    } catch {
      // Ignore storage quota errors
    }
  }, [phraseBanks]);

  const handleUpdatePhraseBank = (phase: HoldPhaseKey, nextPhrases: string[]) => {
    setPhraseBanks((prev) => {
      const updated = { ...prev, [phase]: nextPhrases };
      timerRef.current.phraseBanks = updated;
      return updated;
    });
  };

  const handleToggleAutoRemix = (phase: HoldPhaseKey) => {
    const turningOn = !timerRef.current.autoRemix[phase];
    const nextAutoRemix: AutoRemixConfig = {
      ...timerRef.current.autoRemix,
      [phase]: turningOn,
    };
    timerRef.current.autoRemix = nextAutoRemix;
    setAutoRemix(nextAutoRemix);

    if (turningOn) {
      const bank = timerRef.current.phraseBanks[phase];
      const nextText = pickRandomPhrase(bank, timerRef.current.voicePrompts[phase].text);
      if (nextText !== null) {
        const nextPrompts: VoicePrompts = {
          ...timerRef.current.voicePrompts,
          [phase]: {
            ...timerRef.current.voicePrompts[phase],
            text: nextText,
          },
        };
        timerRef.current.voicePrompts = nextPrompts;
        setVoicePrompts(nextPrompts);
      }
    }
  };

  useEffect(() => {
    if (checkInCycle === null) return;
    const timer = window.setTimeout(() => {
      setCheckInCycle(null);
    }, 16000);
    return () => window.clearTimeout(timer);
  }, [checkInCycle]);

  const handleSetProgressionMode = (mode: ProgressionMode) => {
    setProgressionMode(mode);
    timerRef.current.progressionMode = mode;
  };

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(practiceLog.slice(0, 120)));
    } catch {
      // Ignore storage quota errors
    }
  }, [practiceLog]);

  const handleFinishSession = () => {
    const summary: SessionSummary = {
      cyclesCompleted: timerRef.current.cyclesCompleted,
      totalSeconds: timerRef.current.totalSeconds,
      startInhale: baseDurations.inhale,
      startExhale: baseDurations.exhale,
      peakInhale: timerRef.current.activeDurations.inhale,
      peakExhale: timerRef.current.activeDurations.exhale,
    };
    if (summary.cyclesCompleted > 0 || summary.totalSeconds >= 10) {
      const now = new Date();
      const entry: PracticeLogEntry = {
        ...summary,
        id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
        dateKey: getLocalDateKey(now),
        completedAt: now.toISOString(),
      };
      setPracticeLog((prev) => [entry, ...prev].slice(0, 120));
    }
    resetSession();
    setSessionSummary(summary);
  };

  const handleClearHistory = () => {
    setPracticeLog([]);
  };

  const currentPhaseDuration = activeDurations[currentPhase];
  const deltaSeconds = activeDurations.inhale - baseDurations.inhale;
  const nextCheckInCycle = (Math.floor(cyclesCompleted / 5) + 1) * 5;
  const checkInEvery5 = voicePrompts.checkIn.enabled;

  return (
    <div className="min-h-screen bg-[#383836] text-[#F3F2EA] flex flex-col">
      {/* Minimal Header */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-2 flex items-center justify-between gap-4">
        <h1 className="text-lg font-semibold tracking-tight text-[#F3F2EA] whitespace-nowrap">
          Calma
        </h1>
        <div className="flex items-center gap-4">
          <p className="text-xs text-[#A8A89F] hidden md:block">
            Espacio para iniciar o pausar · R para reiniciar
          </p>
          <button
            type="button"
            onClick={() => setShowControls((prev) => !prev)}
            aria-expanded={showControls}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-white/12 bg-[#2E2E2C] hover:bg-white/[0.08] text-xs font-medium text-[#E2E1D5] transition-colors cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#A8D8B9]" />
            <span>{showControls ? 'Ocultar panel' : 'Mostrar panel'}</span>
          </button>
        </div>
      </header>

      {/* Main 2-column stage */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pt-8 lg:pb-24 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-8 lg:gap-12">
        {/* Left: Breathing Stage */}
        <section
          aria-label="Visualizador de respiración"
          className={`flex-1 w-full flex flex-col items-center justify-center ${
            showControls ? 'lg:pt-4 lg:sticky lg:top-8' : 'lg:pt-10'
          }`}
        >
          <BreathingVisualizer
            animationStyle={animationStyle}
            durations={activeDurations}
            currentPhase={currentPhase}
            phaseElapsed={phaseElapsed}
            phaseDuration={currentPhaseDuration}
            isRunning={isRunning}
            onToggleRun={handleToggleRun}
          />

          {/* Primary Play/Pause & Reset controls */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleToggleRun}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#7E9F79] hover:bg-[#8DAE88] text-[#172016] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A039]"
            >
              {isRunning ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>{cyclesCompleted > 0 || phaseElapsed > 0 ? 'Continuar' : 'Iniciar'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setSessionSummary(null);
                resetSession();
              }}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-white/15 hover:bg-white/[0.06] text-[#E2E1D5] font-medium text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A039]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reiniciar</span>
            </button>

            {(cyclesCompleted > 0 || totalSeconds >= 10) && (
              <button
                type="button"
                onClick={handleFinishSession}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-[#A8D8B9]/35 bg-[#A8D8B9]/10 hover:bg-[#A8D8B9]/20 text-[#A8D8B9] font-medium text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A039]"
              >
                <Check className="w-4 h-4" />
                <span>Finalizar</span>
              </button>
            )}
          </div>

          {/* Live rhythm controls (never pause or reset session) */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <div
              role="group"
              aria-label="Modo de cambio por ciclo"
              className="inline-flex items-center p-1 rounded-xl bg-[#2E2E2C] border border-white/10 gap-1"
            >
              <button
                type="button"
                onClick={() => handleSetProgressionMode('up')}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  progressionMode === 'up'
                    ? 'bg-[#7E9F79] text-[#172016] font-semibold'
                    : 'text-[#C8C7BD] hover:text-[#F3F2EA] hover:bg-white/[0.06] font-medium'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>+1s / ciclo</span>
              </button>

              <button
                type="button"
                onClick={() => handleSetProgressionMode('steady')}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  progressionMode === 'steady'
                    ? 'bg-[#D4A039] text-[#1B1810] font-semibold'
                    : 'text-[#C8C7BD] hover:text-[#F3F2EA] hover:bg-white/[0.06] font-medium'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Estabilizar</span>
              </button>

              <button
                type="button"
                onClick={() => handleSetProgressionMode('down')}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  progressionMode === 'down'
                    ? 'bg-[#89A798] text-[#141D18] font-semibold'
                    : 'text-[#C8C7BD] hover:text-[#F3F2EA] hover:bg-white/[0.06] font-medium'
                }`}
              >
                <TrendingDown className="w-3.5 h-3.5" />
                <span>-1s / ciclo</span>
              </button>
            </div>

            <div
              role="group"
              aria-label="Ajuste rápido de 10 segundos en inhala y exhala"
              className="inline-flex items-center gap-1.5"
            >
              <button
                type="button"
                onClick={() => handleNudgeActivePair(-10)}
                title="Disminuir 10 segundos en inhala y exhala sin detener"
                className="inline-flex items-center gap-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#2E2E2C] border border-white/12 hover:bg-white/[0.08] text-[#E2E1D5] font-mono-tabular font-medium text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Minus className="w-3.5 h-3.5" />
                <span>10s</span>
              </button>

              <button
                type="button"
                onClick={() => handleNudgeActivePair(10)}
                title="Aumentar 10 segundos en inhala y exhala sin detener"
                className="inline-flex items-center gap-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#2E2E2C] border border-white/12 hover:bg-white/[0.08] text-[#E2E1D5] font-mono-tabular font-medium text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>10s</span>
              </button>
            </div>
          </div>

          {/* Clean unboxed live session metadata */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#B8B8AF] font-mono-tabular">
            <span>Ciclo {cyclesCompleted + 1}</span>
            <span aria-hidden="true" className="text-[#787870]">·</span>
            <span>
              Inhala {activeDurations.inhale}s
              {deltaSeconds > 0
                ? ` (+${deltaSeconds}s)`
                : deltaSeconds < 0
                  ? ` (${deltaSeconds}s)`
                  : ''}
            </span>
            <span aria-hidden="true" className="text-[#787870]">·</span>
            <span>Exhala {activeDurations.exhale}s</span>
            <span aria-hidden="true" className="text-[#787870]">·</span>
            <span>Tiempo {formatDuration(totalSeconds)}</span>
            {checkInEvery5 && (
              <>
                <span aria-hidden="true" className="text-[#787870]">·</span>
                <span className="text-[#A8A89F]">Aviso voz en ciclo {nextCheckInCycle}</span>
              </>
            )}
          </div>

          {/* Non-blocking check-in banner every 5 cycles while breathing continues */}
          {checkInCycle !== null && (
            <CheckInPrompt
              cyclesCompleted={checkInCycle}
              currentDurations={activeDurations}
              progressionMode={progressionMode}
              onSetProgressionMode={handleSetProgressionMode}
              onStopSession={handleFinishSession}
              onDismiss={() => setCheckInCycle(null)}
            />
          )}

          {/* Calm completion summary after stopping */}
          {sessionSummary && (
            <div className="mt-6 w-full max-w-md bg-[#2E2E2C] border border-white/10 rounded-xl px-5 py-4 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#F3F2EA]">
                  Sesión completada · {sessionSummary.cyclesCompleted} ciclos
                </p>
                <p className="text-xs text-[#B8B8AF] font-mono-tabular">
                  Duración {formatDuration(sessionSummary.totalSeconds)} · Rango inhala{' '}
                  {sessionSummary.startInhale}s → {sessionSummary.peakInhale}s
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSessionSummary(null)}
                className="text-xs text-[#A8A89F] hover:text-[#F3F2EA] px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
              >
                Cerrar
              </button>
            </div>
          )}
        </section>

        {/* Right: Collapsible Configuration Panel */}
        {showControls && (
          <ControlPanel
            preset={preset}
            draftInputs={draftInputs}
            baseDurations={baseDurations}
            activeDurations={activeDurations}
            progressionMode={progressionMode}
            voicePrompts={voicePrompts}
            animationStyle={animationStyle}
            phaseSounds={phaseSounds}
            synthBreathIntro={synthBreathIntro}
            practiceLog={practiceLog}
            phraseBanks={phraseBanks}
            autoRemix={autoRemix}
            onSelectPreset={handleSelectPreset}
            onDraftChange={handleDraftChange}
            onCommitDraftField={handleCommitDraftField}
            onNudgePhase={handleNudgePhase}
            onSetProgressionMode={handleSetProgressionMode}
            onToggleVoicePrompt={handleToggleVoicePrompt}
            onChangeVoicePromptText={handleChangeVoicePromptText}
            onChangeVoicePromptLang={handleChangeVoicePromptLang}
            onTestVoicePhrase={(text, lang) => soundEngine.testPhrase(text, lang)}
            onSelectAnimation={setAnimationStyle}
            onSelectPhaseSound={handleSelectPhaseSound}
            onTestPhaseSound={(sound, phase) => soundEngine.testPhaseSound(sound, phase)}
            onToggleSynthBreathIntro={handleToggleSynthBreathIntro}
            onUpdatePhraseBank={handleUpdatePhraseBank}
            onToggleAutoRemix={handleToggleAutoRemix}
            onClearHistory={handleClearHistory}
          />
        )}
      </main>

      <FloatingControl
        currentPhase={currentPhase}
        phaseElapsed={phaseElapsed}
        phaseDuration={currentPhaseDuration}
        cyclesCompleted={cyclesCompleted}
        isRunning={isRunning}
        onToggleRun={handleToggleRun}
      />
    </div>
  );
}
