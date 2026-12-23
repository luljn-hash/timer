import React, { useEffect, useState } from 'react';
import { Check, Plus, Trash2, Volume2, X } from 'lucide-react';
import { HoldPhaseKey, VoiceLang } from '../types/breathing';

interface PhraseBankModalProps {
  phase: HoldPhaseKey;
  title: string;
  lang: VoiceLang;
  activeText: string;
  phrases: string[];
  onSavePhrases: (nextPhrases: string[]) => void;
  onSelectPhrase: (phrase: string) => void;
  onTestPhrase: (phrase: string, lang: VoiceLang) => void;
  onClose: () => void;
}

export const PhraseBankModal: React.FC<PhraseBankModalProps> = ({
  phase,
  title,
  lang,
  activeText,
  phrases,
  onSavePhrases,
  onSelectPhrase,
  onTestPhrase,
  onClose,
}) => {
  const [newPhrase, setNewPhrase] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPhrase.trim();
    if (!trimmed) return;
    onSavePhrases([...phrases, trimmed]);
    setNewPhrase('');
  };

  const handleDelete = (idx: number) => {
    const next = phrases.filter((_, i) => i !== idx);
    onSavePhrases(next);
  };

  const placeholderText =
    phase === 'hold1'
      ? 'Ej. segurar com calma // soltar o rosto'
      : 'Ej. even vasthouden // zacht blijven';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="phrase-bank-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#2E2E2C] border border-white/15 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="phrase-bank-title" className="text-sm font-semibold text-[#F3F2EA] truncate">
              Frases · {title}
            </h2>
            <p className="text-[11px] text-[#9A9A91] mt-0.5">
              Voz actual: <span className="uppercase font-mono-tabular text-[#A8D8B9]">{lang}</span>
              {' · '}Puedes usar <span className="font-mono-tabular text-[#C8C7BD]">//</span> para
              dividir en partes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar lista de frases"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#A8A89F] hover:text-[#F3F2EA] hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <form onSubmit={handleAdd} className="flex items-center gap-2">
            <input
              type="text"
              value={newPhrase}
              onChange={(e) => setNewPhrase(e.target.value)}
              placeholder={placeholderText}
              autoFocus
              className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-[#232321] border border-white/15 text-xs text-[#F3F2EA] placeholder:text-[#787870] focus:border-[#D4A039] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!newPhrase.trim()}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg bg-[#7E9F79] hover:bg-[#8DAE88] disabled:opacity-40 disabled:cursor-not-allowed text-[#172016] text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar</span>
            </button>
          </form>

          {phrases.length === 0 ? (
            <div className="rounded-xl bg-[#232321] border border-white/10 px-4 py-5 text-center space-y-1">
              <p className="text-xs text-[#C8C7BD] font-medium">Aún no hay frases guardadas</p>
              <p className="text-[11px] text-[#8E8E85]">
                Agrega varias arriba para rotarlas con Siguiente o Remix.
              </p>
            </div>
          ) : (
            <ul className="max-h-60 overflow-y-auto divide-y divide-white/[0.06] rounded-xl bg-[#232321] border border-white/10">
              {phrases.map((phrase, idx) => {
                const isCurrent = phrase.trim() === activeText.trim();
                return (
                  <li
                    key={`${idx}-${phrase.slice(0, 12)}`}
                    className="px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectPhrase(phrase)}
                      title="Usar esta frase ahora"
                      className="flex-1 min-w-0 text-left flex items-center gap-2 text-xs hover:text-white transition-colors cursor-pointer"
                    >
                      <span
                        className={`truncate ${
                          isCurrent ? 'text-[#A8D8B9] font-medium' : 'text-[#E2E1D5]'
                        }`}
                      >
                        {phrase}
                      </span>
                      {isCurrent && <Check className="w-3.5 h-3.5 text-[#A8D8B9] shrink-0" />}
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onTestPhrase(phrase, lang)}
                        aria-label={`Probar frase ${phrase}`}
                        className="inline-flex items-center justify-center w-7 h-7 rounded-md text-[#A8A89F] hover:text-[#A8D8B9] hover:bg-white/[0.07] transition-colors cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(idx)}
                        aria-label={`Eliminar frase ${phrase}`}
                        className="inline-flex items-center justify-center w-7 h-7 rounded-md text-[#8E8E85] hover:text-[#F2A6A6] hover:bg-white/[0.07] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] font-mono-tabular text-[#8E8E85]">
              {phrases.length} {phrases.length === 1 ? 'frase' : 'frases'}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-white/15 hover:bg-white/[0.08] text-xs font-medium text-[#E2E1D5] transition-colors cursor-pointer"
            >
              Listo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
