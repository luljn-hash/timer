export type PhaseKey = 'inhale' | 'hold1' | 'exhale' | 'hold2';

export type ProgressionMode = 'up' | 'steady' | 'down';

export interface PhaseDurations {
  inhale: number;
  hold1: number;
  exhale: number;
  hold2: number;
}

export type PhaseSounds = Record<PhaseKey, SoundStyle>;

export const DEFAULT_PHASE_SOUNDS: PhaseSounds = {
  inhale: 'continuous_beep',
  hold1: 'glide',
  exhale: 'deep_water',
  hold2: 'glide',
};

export interface SynthBreathIntroConfig {
  inhale: boolean;
  exhale: boolean;
}

export const DEFAULT_SYNTH_BREATH_INTRO: SynthBreathIntroConfig = {
  inhale: false,
  exhale: false,
};

export type PresetId = '4-8' | '8-8-8' | '9-9-9' | '5-5-7' | '4-7-8' | 'custom';

export type AnimationStyle =
  | 'default'
  | 'circles3'
  | 'circles5'
  | 'yinyang'
  | 'triangles4'
  | 'waterbowl'
  | 'counter';

export type SoundStyle =
  | 'none'
  | 'beeps'
  | 'triple_beep'
  | 'continuous_beep'
  | 'bell'
  | 'tibetan_bell'
  | 'chime'
  | 'glide'
  | 'deep_water';

export interface PresetOption {
  id: Exclude<PresetId, 'custom'>;
  label: string;
  durations: PhaseDurations;
}

export const PRESET_OPTIONS: PresetOption[] = [
  {
    id: '4-8',
    label: '4-8',
    durations: { inhale: 4, hold1: 0, exhale: 8, hold2: 0 },
  },
  {
    id: '8-8-8',
    label: '8-8-8',
    durations: { inhale: 8, hold1: 8, exhale: 8, hold2: 0 },
  },
  {
    id: '9-9-9',
    label: '9-9-9',
    durations: { inhale: 9, hold1: 9, exhale: 9, hold2: 0 },
  },
  {
    id: '5-5-7',
    label: '5-5-7',
    durations: { inhale: 5, hold1: 5, exhale: 7, hold2: 0 },
  },
  {
    id: '4-7-8',
    label: '4-7-8',
    durations: { inhale: 4, hold1: 7, exhale: 8, hold2: 0 },
  },
];

export const ANIMATION_OPTIONS: { id: AnimationStyle; label: string }[] = [
  { id: 'default', label: 'Anillo' },
  { id: 'circles3', label: '3 Círculos' },
  { id: 'circles5', label: '5 Círculos' },
  { id: 'yinyang', label: 'Yin Yang' },
  { id: 'triangles4', label: '4 Triángulos' },
  { id: 'waterbowl', label: 'Cuenco de Agua' },
  { id: 'counter', label: 'Contador' },
];

export const SOUND_OPTIONS: { id: SoundStyle; label: string }[] = [
  { id: 'none', label: 'Sin sonido' },
  { id: 'beeps', label: 'Tonos' },
  { id: 'triple_beep', label: 'Triple beep' },
  { id: 'continuous_beep', label: 'Beep continuo (latido)' },
  { id: 'deep_water', label: 'Agua grave (descenso)' },
  { id: 'bell', label: 'Campana' },
  { id: 'tibetan_bell', label: 'Campana tibetana larga' },
  { id: 'chime', label: 'Carrillón' },
  { id: 'glide', label: 'Deslizamiento' },
];

export const PHASE_LABELS: Record<PhaseKey, string> = {
  inhale: 'inhala 🤗',
  hold1: 'mantén',
  exhale: 'exhala 🏴‍☠️',
  hold2: 'mantén',
};

export interface SessionSummary {
  cyclesCompleted: number;
  totalSeconds: number;
  startInhale: number;
  startExhale: number;
  peakInhale: number;
  peakExhale: number;
}

export interface PracticeLogEntry extends SessionSummary {
  id: string;
  dateKey: string;
  completedAt: string;
}

export type VoicePromptKey = PhaseKey | 'checkIn';

export type VoiceLang = 'es' | 'en' | 'pt' | 'nl';

export interface VoicePromptConfig {
  enabled: boolean;
  text: string;
  lang: VoiceLang;
}

export type VoicePrompts = Record<VoicePromptKey, VoicePromptConfig>;

export type HoldPhaseKey = 'hold1' | 'hold2';

export type PhraseBanks = Record<HoldPhaseKey, string[]>;

export type AutoRemixConfig = Record<HoldPhaseKey, boolean>;

export const DEFAULT_PHRASE_BANKS: PhraseBanks = {
  hold1: ['olha o espaço', 'ouvir até morrer', 'fecha tudo'],
  hold2: ['morra um pouco', 'respiração suave em 80', 'ajeita algo na cada lugar'],
};

export const DEFAULT_AUTO_REMIX: AutoRemixConfig = {
  hold1: false,
  hold2: false,
};

export const DEFAULT_VOICE_PROMPTS: VoicePrompts = {
  inhale: {
    enabled: true,
    text: 'inhala que se escuche // forma suave al límite // varias veces',
    lang: 'es',
  },
  hold1: {
    enabled: true,
    text: 'olha o espaço',
    lang: 'pt',
  },
  exhale: {
    enabled: true,
    text: 'exhale making a big sound // soft form first // die a little',
    lang: 'en',
  },
  hold2: {
    enabled: true,
    text: 'morra um pouco',
    lang: 'pt',
  },
  checkIn: {
    enabled: true,
    text: 'Llevas {ciclos} ciclos. ¿Cómo vas? ¿Le seguimos aumentando o paramos?',
    lang: 'es',
  },
};
