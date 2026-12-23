import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ListPlus, Shuffle, SkipForward, Volume2 } from 'lucide-react';
import {
  ANIMATION_OPTIONS,
  AnimationStyle,
  AutoRemixConfig,
  HoldPhaseKey,
  PRESET_OPTIONS,
  PhaseDurations,
  PhaseKey,
  PhaseSounds,
  PhraseBanks,
  PracticeLogEntry,
  PresetId,
  ProgressionMode,
  SOUND_OPTIONS,
  SoundStyle,
  SynthBreathIntroConfig,
  VoiceLang,
  VoicePromptKey,
  VoicePrompts,
} from '../types/breathing';
import { soundEngine, splitVoiceSegments } from '../utils/soundEngine';
import { PhraseBankModal } from './PhraseBankModal';
import { PracticeHistory, computeTodaySeconds } from './PracticeHistory';

type SectionId = 'rhythm' | 'progression' | 'voice' | 'animations' | 'sounds' | 'history';

interface ControlPanelProps {
  preset: PresetId;
  draftInputs: Record<keyof PhaseDurations, string>;
  baseDurations: PhaseDurations;
  activeDurations: PhaseDurations;
  progressionMode: ProgressionMode;
  voicePrompts: VoicePrompts;
  animationStyle: AnimationStyle;
  phaseSounds: PhaseSounds;
  synthBreathIntro: SynthBreathIntroConfig;
  practiceLog: PracticeLogEntry[];
  phraseBanks: PhraseBanks;
  autoRemix: AutoRemixConfig;
  onSelectPreset: (presetId: PresetId) => void;
  onDraftChange: (key: keyof PhaseDurations, rawValue: string) => void;
  onCommitDraftField: (key: keyof PhaseDurations) => void;
  onNudgePhase: (key: PhaseKey, delta: number) => void;
  onSetProgressionMode: (mode: ProgressionMode) => void;
  onToggleVoicePrompt: (key: VoicePromptKey) => void;
  onChangeVoicePromptText: (key: VoicePromptKey, text: string) => void;
  onChangeVoicePromptLang: (key: VoicePromptKey, lang: VoiceLang) => void;
  onTestVoicePhrase: (text: string, lang: VoiceLang) => void;
  onSelectAnimation: (style: AnimationStyle) => void;
  onSelectPhaseSound: (phase: PhaseKey, style: SoundStyle) => void;
  onTestPhaseSound: (style: SoundStyle, phase: PhaseKey) => void;
  onToggleSynthBreathIntro: (phase: 'inhale' | 'exhale') => void;
  onUpdatePhraseBank: (phase: HoldPhaseKey, nextPhrases: string[]) => void;
  onToggleAutoRemix: (phase: HoldPhaseKey) => void;
  onClearHistory: () => void;
}

const VOICE_MOMENTS: {
  key: VoicePromptKey;
  label: string;
  placeholder: string;
  hint?: string;
}[] = [
  {
    key: 'inhale',
    label: 'Al inhalar',
    placeholder: 'inhala que se escuche // forma suave al límite // varias veces',
  },
  {
    key: 'hold1',
    label: 'Mantener',
    placeholder: 'olha o espaço',
  },
  {
    key: 'exhale',
    label: 'Al exhalar',
    placeholder: 'exhale making a big sound // soft form first // die a little',
  },
  {
    key: 'hold2',
    label: 'Al mantener final',
    placeholder: 'morra um pouco',
  },
  {
    key: 'checkIn',
    label: 'Cada 5 ciclos (sin parar)',
    placeholder: 'Llevas {ciclos} ciclos. ¿Cómo vas? ¿Le seguimos aumentando o paramos?',
    hint: 'Usa {ciclos} para decir el número de ciclos.',
  },
];

interface CollapsibleSectionProps {
  id: SectionId;
  title: string;
  summary: string;
  isOpen: boolean;
  onToggle: (id: SectionId) => void;
  children: React.ReactNode;
}

const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  id,
  title,
  summary,
  isOpen,
  onToggle,
  children,
}) => {
  const headingId = `section-heading-${id}`;
  const contentId = `section-content-${id}`;

  return (
    <section aria-labelledby={headingId} className="border-b border-white/10 last:border-b-0">
      <button
        id={headingId}
        type="button"
        aria-expanded={isOpen}
        aria-controls={contentId}
        onClick={() => onToggle(id)}
        className="w-full py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A039] rounded-lg"
      >
        <span className="text-xs font-semibold text-[#E2E1D5] group-hover:text-white tracking-wide whitespace-nowrap">
          {title}
        </span>
        <span className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-mono-tabular text-[#9A9A91] truncate">
            {summary}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#A8A89F] shrink-0 transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {isOpen && (
        <div id={contentId} className="pb-4 pt-1">
          {children}
        </div>
      )}
    </section>
  );
};

export const ControlPanel: React.FC<ControlPanelProps> = ({
  preset,
  draftInputs,
  activeDurations,
  progressionMode,
  voicePrompts,
  animationStyle,
  phaseSounds,
  synthBreathIntro,
  practiceLog,
  phraseBanks,
  autoRemix,
  onSelectPreset,
  onDraftChange,
  onCommitDraftField,
  onNudgePhase,
  onSetProgressionMode,
  onToggleVoicePrompt,
  onChangeVoicePromptText,
  onChangeVoicePromptLang,
  onTestVoicePhrase,
  onSelectAnimation,
  onSelectPhaseSound,
  onTestPhaseSound,
  onToggleSynthBreathIntro,
  onUpdatePhraseBank,
  onToggleAutoRemix,
  onClearHistory,
}) => {
  // Compact defaults: only rhythm & durations expanded initially
  const [openSections, setOpenSections] = useState<Record<SectionId, boolean>>({
    rhythm: true,
    progression: false,
    voice: false,
    animations: false,
    sounds: false,
    history: false,
  });
  const [editingBankPhase, setEditingBankPhase] = useState<HoldPhaseKey | null>(null);

  const handleNextPhrase = (phase: HoldPhaseKey) => {
    const list = phraseBanks[phase];
    if (!list.length) {
      setEditingBankPhase(phase);
      return;
    }
    const currIdx = list.findIndex((p) => p.trim() === voicePrompts[phase].text.trim());
    const nextIdx = currIdx >= 0 ? (currIdx + 1) % list.length : 0;
    onChangeVoicePromptText(phase, list[nextIdx]);
  };

  const handleRemixToggle = (phase: HoldPhaseKey) => {
    const list = phraseBanks[phase];
    if (!list.length) {
      setEditingBankPhase(phase);
      return;
    }
    onToggleAutoRemix(phase);
  };

  const toggleSection = (id: SectionId) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const summaries = useMemo(() => {
    const rhythm = `${activeDurations.inhale}·${activeDurations.hold1}·${activeDurations.exhale}·${activeDurations.hold2}s`;
    const progression =
      progressionMode === 'up'
        ? '+1s / ciclo'
        : progressionMode === 'down'
          ? '-1s / ciclo'
          : 'Estable';
    const enabledVoiceCount = VOICE_MOMENTS.filter((m) => voicePrompts[m.key].enabled).length;
    const voice = `${enabledVoiceCount}/${VOICE_MOMENTS.length} activas`;
    const animations =
      ANIMATION_OPTIONS.find((a) => a.id === animationStyle)?.label ?? 'Cuenco de Agua';
    const inhaleSoundLabel =
      SOUND_OPTIONS.find((s) => s.id === phaseSounds.inhale)?.label ?? phaseSounds.inhale;
    const exhaleSoundLabel =
      SOUND_OPTIONS.find((s) => s.id === phaseSounds.exhale)?.label ?? phaseSounds.exhale;
    const sounds = `${inhaleSoundLabel} · ${exhaleSoundLabel}`;

    const todaySec = computeTodaySeconds(practiceLog);
    const todayMins = Math.floor(todaySec / 60);
    const history =
      todaySec > 0
        ? `Hoy ${todayMins > 0 ? `${todayMins}m` : `${Math.round(todaySec)}s`}`
        : `${practiceLog.length} ${practiceLog.length === 1 ? 'sesión' : 'sesiones'}`;

    return { rhythm, progression, voice, animations, sounds, history };
  }, [activeDurations, progressionMode, voicePrompts, animationStyle, phaseSounds, practiceLog]);

  return (
    <aside className="w-full lg:w-[410px] xl:w-[430px] shrink-0 bg-[#2E2E2C] border border-white/10 rounded-2xl px-5 py-2 sm:px-6 sm:py-2.5">
      {/* Rhythm & Durations */}
      <CollapsibleSection
        id="rhythm"
        title="Ritmo y tiempos"
        summary={summaries.rhythm}
        isOpen={openSections.rhythm}
        onToggle={toggleSection}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {PRESET_OPTIONS.map((opt) => {
              const selected = preset === opt.id;
              return (
                <label
                  key={opt.id}
                  className="inline-flex items-center gap-2 min-h-[34px] cursor-pointer text-sm text-[#E2E1D5] hover:text-white transition-colors"
                >
                  <input
                    type="radio"
                    name="breathing-preset"
                    value={opt.id}
                    checked={selected}
                    onChange={() => onSelectPreset(opt.id)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                      selected
                        ? 'border-[#7E9F79] bg-[#7E9F79]/20'
                        : 'border-[#8E8E85] bg-transparent'
                    }`}
                  >
                    {selected && <span className="w-2 h-2 rounded-full bg-[#7E9F79]" />}
                  </span>
                  <span className="font-mono-tabular whitespace-nowrap">{opt.label}</span>
                </label>
              );
            })}

            <label className="inline-flex items-center gap-2 min-h-[34px] cursor-pointer text-sm text-[#E2E1D5] hover:text-white transition-colors">
              <input
                type="radio"
                name="breathing-preset"
                value="custom"
                checked={preset === 'custom'}
                onChange={() => onSelectPreset('custom')}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                  preset === 'custom'
                    ? 'border-[#7E9F79] bg-[#7E9F79]/20'
                    : 'border-[#8E8E85] bg-transparent'
                }`}
              >
                {preset === 'custom' && <span className="w-2 h-2 rounded-full bg-[#7E9F79]" />}
              </span>
              <span className="whitespace-nowrap">Personalizado</span>
            </label>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              (document.activeElement as HTMLElement | null)?.blur();
            }}
            className="space-y-2.5"
          >
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { key: 'inhale', label: 'Inhala', min: 1 },
                  { key: 'hold1', label: 'Mantén', min: 0 },
                  { key: 'exhale', label: 'Exhala', min: 1 },
                  { key: 'hold2', label: 'Mantén final', min: 0 },
                ] as const
              ).map(({ key, label, min }) => (
                <div key={key}>
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <label
                      htmlFor={`input-${key}`}
                      className="text-xs font-medium text-[#C8C7BD] truncate"
                    >
                      {label} (s)
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onNudgePhase(key, -10)}
                        aria-label={`Restar 10 segundos a ${label}`}
                        className="px-1.5 py-0.5 rounded bg-white/[0.08] hover:bg-white/[0.16] text-[11px] font-mono-tabular font-medium text-[#E2E1D5] transition-colors cursor-pointer"
                      >
                        -10
                      </button>
                      <button
                        type="button"
                        onClick={() => onNudgePhase(key, 10)}
                        aria-label={`Sumar 10 segundos a ${label}`}
                        className="px-1.5 py-0.5 rounded bg-white/[0.08] hover:bg-white/[0.16] text-[11px] font-mono-tabular font-medium text-[#E2E1D5] transition-colors cursor-pointer"
                      >
                        +10
                      </button>
                    </div>
                  </div>
                  <input
                    id={`input-${key}`}
                    type="number"
                    min={min}
                    max={120}
                    step={1}
                    value={draftInputs[key]}
                    onChange={(e) => onDraftChange(key, e.target.value)}
                    onBlur={() => onCommitDraftField(key)}
                    className="w-full h-11 px-3 rounded-lg bg-[#F5F4EC] text-[#222220] font-mono-tabular text-base font-medium border-2 border-transparent focus:border-[#D4A039] focus:outline-none transition-colors"
                  />
                </div>
              ))}
            </div>

            <p className="text-xs text-[#A8A89F] font-mono-tabular">
              Activo ahora: {activeDurations.inhale}s · {activeDurations.hold1}s ·{' '}
              {activeDurations.exhale}s · {activeDurations.hold2}s
            </p>
          </form>
        </div>
      </CollapsibleSection>

      {/* Cycle Progression Mode */}
      <CollapsibleSection
        id="progression"
        title="Progresión por ciclo"
        summary={summaries.progression}
        isOpen={openSections.progression}
        onToggle={toggleSection}
      >
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#232321] border border-white/10">
            {(
              [
                { id: 'up', label: 'Subir +1s' },
                { id: 'steady', label: 'Estable' },
                { id: 'down', label: 'Bajar -1s' },
              ] as const
            ).map((mode) => {
              const active = progressionMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onSetProgressionMode(mode.id)}
                  className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#7E9F79] text-[#172016] font-semibold'
                      : 'text-[#C8C7BD] hover:text-[#F3F2EA] hover:bg-white/[0.06] font-medium'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#A8A89F] leading-relaxed">
            {progressionMode === 'up' &&
              'Suma 1 segundo a inhala y exhala al terminar cada ciclo.'}
            {progressionMode === 'steady' &&
              'Mantiene el ritmo actual fijo sin subir ni bajar.'}
            {progressionMode === 'down' &&
              'Disminuye 1 segundo en inhala y exhala al terminar cada ciclo (mínimo 1s).'}
          </p>
        </div>
      </CollapsibleSection>

      {/* Customizable Voice Prompts */}
      <CollapsibleSection
        id="voice"
        title="Guía de voz"
        summary={summaries.voice}
        isOpen={openSections.voice}
        onToggle={toggleSection}
      >
        <div className="space-y-3.5">
          <p className="text-[11px] text-[#8E8E85] leading-relaxed">
            Usa <span className="font-mono-tabular text-[#C8C7BD]">//</span> para dividir un
            movimiento en partes iguales y leer cada frase al iniciar su tramo.
          </p>

          <div className="space-y-3">
            {VOICE_MOMENTS.map((moment) => {
              const cfg = voicePrompts[moment.key];
              const inputId = `voice-text-${moment.key}`;
              const partCount =
                moment.key !== 'checkIn' ? splitVoiceSegments(cfg.text).length : 0;
              return (
                <div key={moment.key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2.5 min-h-[32px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.enabled}
                        onChange={() => onToggleVoicePrompt(moment.key)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          cfg.enabled
                            ? 'bg-[#7E9F79] border-[#7E9F79] text-[#172016]'
                            : 'bg-transparent border-[#8E8E85] text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[2.75]" />
                      </span>
                      <span
                        className={`text-xs font-medium transition-colors ${
                          cfg.enabled ? 'text-[#F3F2EA]' : 'text-[#A8A89F]'
                        }`}
                      >
                        {moment.key === 'hold1' || moment.key === 'hold2'
                          ? `${moment.label} (${cfg.lang ?? 'pt'})`
                          : moment.label}
                      </span>
                      {partCount > 1 && (
                        <span className="text-[11px] font-mono-tabular text-[#8E8E85]">
                          ({partCount} partes)
                        </span>
                      )}
                    </label>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div
                        role="group"
                        aria-label={`Idioma de voz para ${moment.label}`}
                        className="inline-flex items-center rounded-md bg-[#232321] border border-white/12 p-0.5"
                      >
                        {(['es', 'en', 'pt', 'nl'] as const).map((langOpt) => {
                          const active = (cfg.lang ?? 'es') === langOpt;
                          return (
                            <button
                              key={langOpt}
                              type="button"
                              onClick={() => onChangeVoicePromptLang(moment.key, langOpt)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular uppercase transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#7E9F79] text-[#172016] font-semibold'
                                  : 'text-[#A8A89F] hover:text-[#F3F2EA]'
                              }`}
                            >
                              {langOpt}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => onTestVoicePhrase(cfg.text, cfg.lang ?? 'es')}
                        aria-label={`Probar voz para ${moment.label}`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#B8B8AF] hover:text-[#F3F2EA] hover:bg-white/[0.07] transition-colors cursor-pointer shrink-0"
                      >
                        <Volume2 className="w-3 h-3 text-[#7E9F79]" />
                        <span>Probar</span>
                      </button>
                    </div>
                  </div>

                  <input
                    id={inputId}
                    type="text"
                    value={cfg.text}
                    placeholder={moment.placeholder}
                    onChange={(e) => onChangeVoicePromptText(moment.key, e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg bg-[#232321] border border-white/12 text-xs text-[#F3F2EA] placeholder:text-[#787870] focus:border-[#D4A039] focus:outline-none transition-all ${
                      cfg.enabled ? 'opacity-100' : 'opacity-55'
                    }`}
                  />

                  {(moment.key === 'hold1' || moment.key === 'hold2') && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleNextPhrase(moment.key as HoldPhaseKey)}
                        title="Siguiente frase de la lista"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#232321] border border-white/10 hover:bg-white/[0.08] text-[11px] font-medium text-[#C8C7BD] hover:text-[#F3F2EA] transition-colors cursor-pointer"
                      >
                        <SkipForward className="w-3 h-3 text-[#A8D8B9]" />
                        <span>Siguiente</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemixToggle(moment.key as HoldPhaseKey)}
                        aria-pressed={autoRemix[moment.key]}
                        title={
                          autoRemix[moment.key]
                            ? 'Remix activo: alterna frase aleatoria en cada ciclo (clic para desactivar)'
                            : 'Activar remix: elige una frase aleatoria y alterna cada ciclo'
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] transition-colors cursor-pointer ${
                          autoRemix[moment.key]
                            ? 'bg-[#D4A039]/20 border-[#D4A039]/55 text-[#F3D28B] font-semibold'
                            : 'bg-[#232321] border-white/10 hover:bg-white/[0.08] text-[#C8C7BD] hover:text-[#F3F2EA] font-medium'
                        }`}
                      >
                        <Shuffle className="w-3 h-3 text-[#D4A039]" />
                        <span>{autoRemix[moment.key] ? 'Remix · ciclo' : 'Remix'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingBankPhase(moment.key as HoldPhaseKey)}
                        title="Configurar lista de frases"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#232321] border border-white/10 hover:bg-white/[0.08] text-[11px] font-medium text-[#C8C7BD] hover:text-[#F3F2EA] transition-colors cursor-pointer"
                      >
                        <ListPlus className="w-3 h-3 text-[#89A798]" />
                        <span>
                          Frases
                          {phraseBanks[moment.key].length > 0
                            ? ` (${phraseBanks[moment.key].length})`
                            : ''}
                        </span>
                      </button>
                    </div>
                  )}

                  {moment.hint && (
                    <p className="text-[11px] text-[#8E8E85]">{moment.hint}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </CollapsibleSection>

      {/* Animations */}
      <CollapsibleSection
        id="animations"
        title="Animaciones"
        summary={summaries.animations}
        isOpen={openSections.animations}
        onToggle={toggleSection}
      >
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          {ANIMATION_OPTIONS.map((opt) => {
            const selected = animationStyle === opt.id;
            return (
              <label
                key={opt.id}
                className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer text-sm text-[#E2E1D5] hover:text-white transition-colors"
              >
                <input
                  type="radio"
                  name="breathing-animation"
                  value={opt.id}
                  checked={selected}
                  onChange={() => onSelectAnimation(opt.id)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                    selected
                      ? 'border-[#7E9F79] bg-[#7E9F79]/20'
                      : 'border-[#8E8E85] bg-transparent'
                  }`}
                >
                  {selected && <span className="w-2 h-2 rounded-full bg-[#7E9F79]" />}
                </span>
                <span className="truncate">{opt.label}</span>
              </label>
            );
          })}
        </div>
      </CollapsibleSection>

      {/* Per-Phase Sounds + 10s Synth Breath Intro */}
      <CollapsibleSection
        id="sounds"
        title="Sonidos por movimiento"
        summary={summaries.sounds}
        isOpen={openSections.sounds}
        onToggle={toggleSection}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { key: 'inhale', label: 'Al inhalar' },
                { key: 'hold1', label: 'Al mantener' },
                { key: 'exhale', label: 'Al exhalar' },
                { key: 'hold2', label: 'Al mantener final' },
              ] as const
            ).map(({ key, label }) => {
              const currentSound = phaseSounds[key];
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <label
                      htmlFor={`sound-${key}`}
                      className="text-xs font-medium text-[#C8C7BD] truncate"
                    >
                      {label}
                    </label>
                    <button
                      type="button"
                      onClick={() => onTestPhaseSound(currentSound, key)}
                      aria-label={`Probar sonido para ${label}`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium text-[#B8B8AF] hover:text-[#F3F2EA] hover:bg-white/[0.07] transition-colors cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-3 h-3 text-[#7E9F79]" />
                      <span>Probar</span>
                    </button>
                  </div>
                  <select
                    id={`sound-${key}`}
                    value={currentSound}
                    onChange={(e) => onSelectPhaseSound(key, e.target.value as SoundStyle)}
                    className="w-full h-10 px-2.5 rounded-lg bg-[#232321] border border-white/15 text-xs text-[#F3F2EA] focus:border-[#D4A039] focus:outline-none transition-colors cursor-pointer"
                  >
                    {SOUND_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id} className="bg-[#232321] text-[#F3F2EA]">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <div className="space-y-0.5">
              <h3 className="text-xs font-medium text-[#C8C7BD]">
                Inicio con aire sintetizado (10s)
              </h3>
              <p className="text-[11px] text-[#8E8E85]">
                Se suma al inicio de cada fase elegida junto con tu sonido y voz.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  { phase: 'inhale', label: 'Al inhalar', iconColor: 'text-[#7E9F79]' },
                  { phase: 'exhale', label: 'Al exhalar', iconColor: 'text-[#D4A039]' },
                ] as const
              ).map(({ phase, label, iconColor }) => {
                const checked = synthBreathIntro[phase];
                return (
                  <div
                    key={phase}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#232321] border border-white/10"
                  >
                    <label className="inline-flex items-center gap-2 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleSynthBreathIntro(phase)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#7E9F79] border-[#7E9F79] text-[#172016]'
                            : 'bg-transparent border-[#8E8E85] text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[2.75]" />
                      </span>
                      <span
                        className={`text-xs font-medium truncate transition-colors ${
                          checked ? 'text-[#F3F2EA]' : 'text-[#A8A89F]'
                        }`}
                      >
                        {label}
                      </span>
                    </label>

                    <button
                      type="button"
                      onClick={() => soundEngine.previewSynthBreath(phase)}
                      aria-label={`Probar aire sintetizado ${label}`}
                      className="inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium text-[#B8B8AF] hover:text-[#F3F2EA] hover:bg-white/[0.07] transition-colors cursor-pointer shrink-0"
                    >
                      <Volume2 className={`w-3 h-3 ${iconColor}`} />
                      <span>Probar</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </CollapsibleSection>

      {/* Daily Practice History */}
      <CollapsibleSection
        id="history"
        title="Historial de práctica"
        summary={summaries.history}
        isOpen={openSections.history}
        onToggle={toggleSection}
      >
        <PracticeHistory entries={practiceLog} onClearHistory={onClearHistory} />
      </CollapsibleSection>

      {editingBankPhase !== null && (
        <PhraseBankModal
          phase={editingBankPhase}
          title={`${
            editingBankPhase === 'hold1' ? 'Mantener' : 'Al mantener final'
          } (${voicePrompts[editingBankPhase].lang ?? 'pt'})`}
          lang={voicePrompts[editingBankPhase].lang ?? 'pt'}
          activeText={voicePrompts[editingBankPhase].text}
          phrases={phraseBanks[editingBankPhase]}
          onSavePhrases={(next) => onUpdatePhraseBank(editingBankPhase, next)}
          onSelectPhrase={(phrase) => onChangeVoicePromptText(editingBankPhase, phrase)}
          onTestPhrase={onTestVoicePhrase}
          onClose={() => setEditingBankPhase(null)}
        />
      )}
    </aside>
  );
};
