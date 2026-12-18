import React from 'react';
import { Check, Volume2 } from 'lucide-react';
import {
  ANIMATION_OPTIONS,
  AnimationStyle,
  PRESET_OPTIONS,
  PhaseDurations,
  PresetId,
  SOUND_OPTIONS,
  SoundStyle,
} from '../types/breathing';

interface ControlPanelProps {
  preset: PresetId;
  draftInputs: Record<keyof PhaseDurations, string>;
  baseDurations: PhaseDurations;
  activeDurations: PhaseDurations;
  progressiveStep: boolean;
  checkInEvery5: boolean;
  voiceGuidance: boolean;
  animationStyle: AnimationStyle;
  soundStyle: SoundStyle;
  hasPendingChanges: boolean;
  onSelectPreset: (presetId: PresetId) => void;
  onDraftChange: (key: keyof PhaseDurations, rawValue: string) => void;
  onApplyDurations: (e: React.FormEvent) => void;
  onToggleProgressive: () => void;
  onToggleCheckIn: () => void;
  onToggleVoiceGuidance: () => void;
  onSelectAnimation: (style: AnimationStyle) => void;
  onSelectSound: (style: SoundStyle) => void;
  onTestVoice: () => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  preset,
  draftInputs,
  activeDurations,
  progressiveStep,
  checkInEvery5,
  voiceGuidance,
  animationStyle,
  soundStyle,
  hasPendingChanges,
  onSelectPreset,
  onDraftChange,
  onApplyDurations,
  onToggleProgressive,
  onToggleCheckIn,
  onToggleVoiceGuidance,
  onSelectAnimation,
  onSelectSound,
  onTestVoice,
}) => {
  return (
    <aside className="w-full lg:w-[390px] xl:w-[410px] shrink-0 bg-[#2E2E2C] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-6">
      {/* Presets */}
      <section aria-labelledby="presets-heading">
        <h2
          id="presets-heading"
          className="text-xs font-medium text-[#A8A89F] tracking-wide mb-2.5"
        >
          Ritmos predefinidos
        </h2>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {PRESET_OPTIONS.map((opt) => {
            const selected = preset === opt.id;
            return (
              <label
                key={opt.id}
                className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer text-sm text-[#E2E1D5] hover:text-white transition-colors"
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

          <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer text-sm text-[#E2E1D5] hover:text-white transition-colors">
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
      </section>

      {/* 2x2 Phase Durations + Aplicar */}
      <form onSubmit={onApplyDurations} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="input-inhale"
              className="block text-xs font-medium text-[#C8C7BD] mb-1.5"
            >
              Inhala (seg)
            </label>
            <input
              id="input-inhale"
              type="number"
              min={1}
              max={60}
              step={1}
              value={draftInputs.inhale}
              onChange={(e) => onDraftChange('inhale', e.target.value)}
              className="w-full h-11 px-3 rounded-lg bg-[#F5F4EC] text-[#222220] font-mono-tabular text-base font-medium border-2 border-transparent focus:border-[#D4A039] focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="input-hold1"
              className="block text-xs font-medium text-[#C8C7BD] mb-1.5"
            >
              Mantén (seg)
            </label>
            <input
              id="input-hold1"
              type="number"
              min={0}
              max={60}
              step={1}
              value={draftInputs.hold1}
              onChange={(e) => onDraftChange('hold1', e.target.value)}
              className="w-full h-11 px-3 rounded-lg bg-[#F5F4EC] text-[#222220] font-mono-tabular text-base font-medium border-2 border-transparent focus:border-[#D4A039] focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="input-exhale"
              className="block text-xs font-medium text-[#C8C7BD] mb-1.5"
            >
              Exhala (seg)
            </label>
            <input
              id="input-exhale"
              type="number"
              min={1}
              max={60}
              step={1}
              value={draftInputs.exhale}
              onChange={(e) => onDraftChange('exhale', e.target.value)}
              className="w-full h-11 px-3 rounded-lg bg-[#F5F4EC] text-[#222220] font-mono-tabular text-base font-medium border-2 border-transparent focus:border-[#D4A039] focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="input-hold2"
              className="block text-xs font-medium text-[#C8C7BD] mb-1.5"
            >
              Mantén final (seg)
            </label>
            <input
              id="input-hold2"
              type="number"
              min={0}
              max={60}
              step={1}
              value={draftInputs.hold2}
              onChange={(e) => onDraftChange('hold2', e.target.value)}
              className="w-full h-11 px-3 rounded-lg bg-[#F5F4EC] text-[#222220] font-mono-tabular text-base font-medium border-2 border-transparent focus:border-[#D4A039] focus:outline-none transition-colors"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="submit"
            className={`px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A039] ${
              hasPendingChanges
                ? 'bg-[#8BAE86] hover:bg-[#9ABE95] text-[#172016]'
                : 'bg-[#7A9B76] hover:bg-[#89AA85] text-[#172016]'
            }`}
          >
            Aplicar
          </button>

          <span className="text-xs text-[#A8A89F] font-mono-tabular truncate">
            {hasPendingChanges
              ? 'Cambios pendientes'
              : `Activo: ${activeDurations.inhale}s · ${activeDurations.hold1}s · ${activeDurations.exhale}s · ${activeDurations.hold2}s`}
          </span>
        </div>
      </form>

      <hr className="border-white/10" />

      {/* Progressive breathing & 5-cycle check-in checkboxes */}
      <section aria-labelledby="progression-heading" className="space-y-2.5">
        <h2
          id="progression-heading"
          className="text-xs font-medium text-[#A8A89F] tracking-wide"
        >
          Progresión por ciclo
        </h2>

        <label className="flex items-start gap-3 p-2.5 -mx-2.5 rounded-xl hover:bg-white/[0.04] transition-colors cursor-pointer">
          <input
            type="checkbox"
            checked={progressiveStep}
            onChange={onToggleProgressive}
            className="sr-only"
          />
          <span
            aria-hidden="true"
            className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
              progressiveStep
                ? 'bg-[#7E9F79] border-[#7E9F79] text-[#172016]'
                : 'bg-transparent border-[#8E8E85] text-transparent'
            }`}
          >
            <Check className="w-3.5 h-3.5 stroke-[2.75]" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium text-[#F3F2EA] leading-snug">
              Crecer +1s en inhala y exhala cada ciclo
            </span>
            <span className="block text-xs text-[#A8A89F] mt-0.5 leading-relaxed">
              Al completar cada ciclo, la inhalación y la exhalación suman un segundo.
            </span>
          </span>
        </label>

        <div className="space-y-1.5">
          <label className="flex items-start gap-3 p-2.5 -mx-2.5 rounded-xl hover:bg-white/[0.04] transition-colors cursor-pointer">
            <input
              type="checkbox"
              checked={checkInEvery5}
              onChange={onToggleCheckIn}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                checkInEvery5
                  ? 'bg-[#7E9F79] border-[#7E9F79] text-[#172016]'
                  : 'bg-transparent border-[#8E8E85] text-transparent'
              }`}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.75]" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium text-[#F3F2EA] leading-snug">
                Preguntar con voz cada 5 ciclos sin parar
              </span>
              <span className="block text-xs text-[#A8A89F] mt-0.5 leading-relaxed">
                Una voz te pregunta cada 5 ciclos si seguimos aumentando o paramos, mientras el ejercicio continúa.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 p-2.5 -mx-2.5 rounded-xl hover:bg-white/[0.04] transition-colors cursor-pointer">
            <input
              type="checkbox"
              checked={voiceGuidance}
              onChange={onToggleVoiceGuidance}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                voiceGuidance
                  ? 'bg-[#7E9F79] border-[#7E9F79] text-[#172016]'
                  : 'bg-transparent border-[#8E8E85] text-transparent'
              }`}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.75]" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium text-[#F3F2EA] leading-snug">
                Guiar con voz cada movimiento
              </span>
              <span className="block text-xs text-[#A8A89F] mt-0.5 leading-relaxed">
                Dice «inhala lentamente», «mantén» y «exhala lentamente» al iniciar cada fase.
              </span>
            </span>
          </label>

          <div className="pl-8">
            <button
              type="button"
              onClick={onTestVoice}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#C8C7BD] hover:text-[#F3F2EA] bg-white/[0.05] hover:bg-white/[0.1] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#7E9F79]" />
              <span>Probar voz</span>
            </button>
          </div>
        </div>
      </section>

      <hr className="border-white/10" />

      {/* Animations */}
      <section aria-labelledby="animations-heading">
        <h2
          id="animations-heading"
          className="text-xs font-medium text-[#A8A89F] tracking-wide mb-2"
        >
          Animaciones
        </h2>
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
      </section>

      <hr className="border-white/10" />

      {/* Sounds */}
      <section aria-labelledby="sounds-heading">
        <h2
          id="sounds-heading"
          className="text-xs font-medium text-[#A8A89F] tracking-wide mb-2"
        >
          Sonidos
        </h2>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          {SOUND_OPTIONS.map((opt) => {
            const selected = soundStyle === opt.id;
            return (
              <label
                key={opt.id}
                className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer text-sm text-[#E2E1D5] hover:text-white transition-colors"
              >
                <input
                  type="radio"
                  name="breathing-sound"
                  value={opt.id}
                  checked={selected}
                  onChange={() => onSelectSound(opt.id)}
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
      </section>
    </aside>
  );
};
