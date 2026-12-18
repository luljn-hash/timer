import React from 'react';
import { Volume2, X } from 'lucide-react';
import { PhaseDurations, ProgressionMode } from '../types/breathing';

interface CheckInPromptProps {
  cyclesCompleted: number;
  currentDurations: PhaseDurations;
  progressionMode: ProgressionMode;
  onSetProgressionMode: (mode: ProgressionMode) => void;
  onStopSession: () => void;
  onDismiss: () => void;
}

export const CheckInPrompt: React.FC<CheckInPromptProps> = ({
  cyclesCompleted,
  currentDurations,
  progressionMode,
  onSetProgressionMode,
  onStopSession,
  onDismiss,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mt-5 w-full max-w-lg bg-[#2E2E2C] border border-[#7E9F79]/40 rounded-2xl p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Volume2 className="w-4 h-4 text-[#7E9F79] mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[#F3F2EA]">
              {cyclesCompleted} ciclos · ¿Cómo vas?
            </p>
            <p className="text-xs text-[#C8C7BD] leading-relaxed">
              La respiración sigue en curso ({currentDurations.inhale}s inhala ·{' '}
              {currentDurations.exhale}s exhala). ¿Cómo quieres continuar?
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar aviso"
          className="p-1.5 -m-1 rounded-lg text-[#8E8E85] hover:text-[#F3F2EA] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            onSetProgressionMode('up');
            onDismiss();
          }}
          className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs transition-colors cursor-pointer whitespace-nowrap ${
            progressionMode === 'up'
              ? 'bg-[#7E9F79] hover:bg-[#8DAE88] text-[#172016] font-semibold'
              : 'bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F2EA] font-medium'
          }`}
        >
          Subir +1s
        </button>

        <button
          type="button"
          onClick={() => {
            onSetProgressionMode('steady');
            onDismiss();
          }}
          className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs transition-colors cursor-pointer whitespace-nowrap ${
            progressionMode === 'steady'
              ? 'bg-[#7E9F79] hover:bg-[#8DAE88] text-[#172016] font-semibold'
              : 'bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F2EA] font-medium'
          }`}
        >
          Estabilizar
        </button>

        <button
          type="button"
          onClick={() => {
            onSetProgressionMode('down');
            onDismiss();
          }}
          className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs transition-colors cursor-pointer whitespace-nowrap ${
            progressionMode === 'down'
              ? 'bg-[#7E9F79] hover:bg-[#8DAE88] text-[#172016] font-semibold'
              : 'bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F2EA] font-medium'
          }`}
        >
          Bajar -1s
        </button>

        <button
          type="button"
          onClick={onStopSession}
          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-white/15 hover:bg-white/[0.06] text-[#C8C7BD] hover:text-[#F3F2EA] font-medium text-xs transition-colors cursor-pointer whitespace-nowrap"
        >
          Parar
        </button>
      </div>
    </div>
  );
};
