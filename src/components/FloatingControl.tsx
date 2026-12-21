import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pause, PictureInPicture2, Play, X } from 'lucide-react';
import { PHASE_LABELS, PhaseKey } from '../types/breathing';

interface DocumentPictureInPictureApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
}

function getDocPiP(): DocumentPictureInPictureApi | null {
  if (typeof window === 'undefined') return null;
  const api = (window as unknown as { documentPictureInPicture?: DocumentPictureInPictureApi })
    .documentPictureInPicture;
  return api && typeof api.requestWindow === 'function' ? api : null;
}

interface FloatingControlProps {
  currentPhase: PhaseKey;
  phaseElapsed: number;
  phaseDuration: number;
  isRunning: boolean;
  onToggleRun: () => void;
}

export const FloatingControl: React.FC<FloatingControlProps> = ({
  currentPhase,
  phaseElapsed,
  phaseDuration,
  isRunning,
  onToggleRun,
}) => {
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const pipWindowRef = useRef<Window | null>(null);
  const pipSupported = getDocPiP() !== null;

  const remaining = Math.max(0, Math.ceil(phaseDuration - phaseElapsed));
  const phaseLabel = PHASE_LABELS[currentPhase];
  const isExhale = currentPhase === 'exhale';
  const countColorHex = isExhale ? '#F2A6A6' : '#A8D8B9';
  const phaseLabelColorHex = isExhale ? '#F2B8B8' : '#C5E3CF';
  const borderColorHex = isExhale ? 'rgba(242,166,166,0.35)' : 'rgba(168,216,185,0.28)';

  const closePip = useCallback(() => {
    const win = pipWindowRef.current;
    pipWindowRef.current = null;
    setPipContainer(null);
    if (win && !win.closed) {
      win.close();
    }
  }, []);

  const togglePip = useCallback(async () => {
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      closePip();
      return;
    }

    const docPiP = getDocPiP();
    if (!docPiP) return;

    try {
      const pipWin = await docPiP.requestWindow({ width: 250, height: 118 });
      pipWindowRef.current = pipWin;

      // Mirror base document styling into the floating always-on-top window
      const body = pipWin.document.body;
      body.style.margin = '0';
      body.style.padding = '12px';
      body.style.backgroundColor = '#2E2E2C';
      body.style.color = '#F3F2EA';
      body.style.fontFamily =
        'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      body.style.display = 'flex';
      body.style.alignItems = 'center';
      body.style.justifyContent = 'center';
      body.style.height = '100vh';
      body.style.boxSizing = 'border-box';
      body.style.overflow = 'hidden';
      pipWin.document.title = 'Calma';

      const mount = pipWin.document.createElement('div');
      mount.style.width = '100%';
      body.appendChild(mount);

      pipWin.addEventListener('pagehide', () => {
        pipWindowRef.current = null;
        setPipContainer(null);
      });

      setPipContainer(mount);
    } catch {
      pipWindowRef.current = null;
      setPipContainer(null);
    }
  }, [closePip]);

  useEffect(() => {
    return () => {
      if (pipWindowRef.current && !pipWindowRef.current.closed) {
        pipWindowRef.current.close();
      }
    };
  }, []);

  const pipContent = pipContainer
    ? createPortal(
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            width: '100%',
            backgroundColor: '#232321',
            border: `1px solid ${borderColorHex}`,
            borderRadius: '14px',
            padding: '10px 12px',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: '12px',
                fontWeight: 600,
                textTransform: 'capitalize',
                color: phaseLabelColorHex,
                lineHeight: 1.2,
              }}
            >
              {phaseLabel}
            </div>
            <div
              style={{
                fontSize: '26px',
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
                color: countColorHex,
                lineHeight: 1.15,
              }}
            >
              {remaining}s
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleRun}
            aria-label={isRunning ? 'Pausar respiración' : 'Iniciar respiración'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              height: '44px',
              padding: '0 16px',
              borderRadius: '12px',
              border: 'none',
              backgroundColor: isExhale ? '#F2A6A6' : '#A8D8B9',
              color: isExhale ? '#2D1414' : '#14231A',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            {isRunning ? <Pause size={16} /> : <Play size={16} />}
            <span>{isRunning ? 'Pausar' : 'Iniciar'}</span>
          </button>
        </div>,
        pipContainer
      )
    : null;

  return (
    <>
      {pipContent}

      <div
        role="region"
        aria-label="Control flotante"
        className={`fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#232321]/95 backdrop-blur-md border shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-colors ${
          isExhale ? 'border-[#F2A6A6]/35' : 'border-[#A8D8B9]/30'
        }`}
      >
        <button
          type="button"
          onClick={onToggleRun}
          aria-label={isRunning ? 'Pausar respiración' : 'Iniciar respiración'}
          className="inline-flex items-center gap-2.5 min-h-[44px] pl-3 pr-3.5 py-2 rounded-xl bg-[#2E2E2B] hover:bg-[#383834] text-sm transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A039]"
        >
          <span
            className={`inline-flex items-center justify-center w-7 h-7 rounded-lg shrink-0 transition-colors ${
              isExhale
                ? 'bg-[#F2A6A6] text-[#2D1414]'
                : 'bg-[#A8D8B9] text-[#14231A]'
            }`}
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </span>
          <span
            className={`capitalize font-medium ${
              isExhale ? 'text-[#F2B8B8]' : 'text-[#C5E3CF]'
            }`}
          >
            {phaseLabel}
          </span>
          <span
            className={`font-mono-tabular text-base font-bold ${
              isExhale ? 'text-[#F2A6A6]' : 'text-[#A8D8B9]'
            }`}
          >
            {remaining}s
          </span>
        </button>

        {pipSupported && (
          <button
            type="button"
            onClick={togglePip}
            title={
              pipContainer
                ? 'Cerrar ventana flotante'
                : 'Mantener flotando encima de otras pestañas o apps'
            }
            aria-label={
              pipContainer
                ? 'Cerrar ventana flotante'
                : 'Abrir ventana flotante siempre visible'
            }
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-white/10 hover:bg-white/[0.08] text-[#E2E1D5] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A039]"
          >
            {pipContainer ? (
              <X className="w-4 h-4" />
            ) : (
              <PictureInPicture2 className="w-4 h-4" />
            )}
          </button>
        )}
      </div>
    </>
  );
};
