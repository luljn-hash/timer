import React from 'react';
import {
  AnimationStyle,
  PHASE_LABELS,
  PhaseDurations,
  PhaseKey,
} from '../types/breathing';

interface BreathingVisualizerProps {
  animationStyle: AnimationStyle;
  durations: PhaseDurations;
  currentPhase: PhaseKey;
  phaseElapsed: number;
  phaseDuration: number;
  isRunning: boolean;
  onToggleRun: () => void;
}

const PHASE_ORDER: PhaseKey[] = ['inhale', 'hold1', 'exhale', 'hold2'];

const PHASE_COLORS: Record<PhaseKey, string> = {
  inhale: '#7A9B76',
  hold1: '#E2E1D5',
  exhale: '#89A798',
  hold2: '#E2E1D5',
};

function easeInOutSine(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * clamped);
}

function getExpansionFactor(phase: PhaseKey, progress: number): number {
  switch (phase) {
    case 'inhale':
      return easeInOutSine(progress);
    case 'hold1':
      return 1;
    case 'exhale':
      return 1 - easeInOutSine(progress);
    case 'hold2':
      return 0;
  }
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const span = endAngle - startAngle;
  if (span >= 359.99) {
    // Full circle split into two 180 arcs
    const mid = startAngle + 180;
    return `${describeArc(cx, cy, r, startAngle, mid)} ${describeArc(cx, cy, r, mid, endAngle - 0.01)}`;
  }
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = span <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

export const BreathingVisualizer: React.FC<BreathingVisualizerProps> = ({
  animationStyle,
  durations,
  currentPhase,
  phaseElapsed,
  phaseDuration,
  isRunning,
  onToggleRun,
}) => {
  const safePhaseDur = Math.max(0.001, phaseDuration);
  const phaseProgress = Math.max(0, Math.min(1, phaseElapsed / safePhaseDur));
  const expansion = getExpansionFactor(currentPhase, phaseProgress);
  const remainingSeconds = Math.max(0, Math.ceil(phaseDuration - phaseElapsed));

  const totalCycleDuration =
    durations.inhale + durations.hold1 + durations.exhale + durations.hold2;

  // Compute total cycle elapsed for smooth orbiting marker
  let cycleElapsed = 0;
  for (const p of PHASE_ORDER) {
    if (p === currentPhase) {
      cycleElapsed += phaseElapsed;
      break;
    }
    cycleElapsed += durations[p];
  }
  const cycleProgress =
    totalCycleDuration > 0
      ? Math.max(0, Math.min(1, cycleElapsed / totalCycleDuration))
      : 0;

  const phaseLabel = PHASE_LABELS[currentPhase];

  // Center coordinates for 340x340 SVG viewBox
  const size = 340;
  const cx = size / 2;
  const cy = size / 2;

  const renderDefaultRing = () => {
    const ringRadius = 128;
    const dotOrbitRadius = 148;
    const activePhases = PHASE_ORDER.filter((p) => durations[p] > 0);
    const total = activePhases.reduce((acc, p) => acc + durations[p], 0) || 1;

    let runningAngle = 0;
    const segments = activePhases.map((p) => {
      const span = (durations[p] / total) * 360;
      const seg = {
        phase: p,
        startAngle: runningAngle,
        endAngle: runningAngle + span,
      };
      runningAngle += span;
      return seg;
    });

    const dotAngle = cycleProgress * 360;
    const dotPos = polarToCartesian(cx, cy, dotOrbitRadius, dotAngle);

    // Subtle inner breathing halo synced to expansion
    const innerHaloRadius = 72 + expansion * 34;

    return (
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full h-full select-none"
        aria-hidden="true"
      >
        {/* Soft breathing inner halo */}
        <circle
          cx={cx}
          cy={cy}
          r={innerHaloRadius}
          fill={PHASE_COLORS[currentPhase]}
          fillOpacity={0.07 + expansion * 0.06}
        />

        {/* Proportional phase segments */}
        {segments.map((seg) => {
          const isCurrent = seg.phase === currentPhase;
          return (
            <path
              key={seg.phase}
              d={describeArc(cx, cy, ringRadius, seg.startAngle, seg.endAngle)}
              fill="none"
              stroke={PHASE_COLORS[seg.phase]}
              strokeWidth={isCurrent ? 14 : 11}
              strokeOpacity={isCurrent ? 1 : 0.62}
              strokeLinecap="butt"
              className="transition-[stroke-opacity,stroke-width] duration-300"
            />
          );
        })}

        {/* Subtle tick dividers between segments */}
        {segments.length > 1 &&
          segments.map((seg) => {
            const p1 = polarToCartesian(cx, cy, ringRadius - 8, seg.startAngle);
            const p2 = polarToCartesian(cx, cy, ringRadius + 8, seg.startAngle);
            return (
              <line
                key={`tick-${seg.phase}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="#383836"
                strokeWidth={2}
              />
            );
          })}

        {/* Orbiting rose-coral indicator dot */}
        <circle
          cx={dotPos.x}
          cy={dotPos.y}
          r={8.5}
          fill="#D89698"
          stroke="#383836"
          strokeWidth={2}
        />
      </svg>
    );
  };

  const renderThreeCircles = () => {
    const r1 = 54 + expansion * 86;
    const r2 = 46 + expansion * 64;
    const r3 = 38 + expansion * 42;
    return (
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full select-none" aria-hidden="true">
        <circle cx={cx} cy={cy} r={142} fill="none" stroke="rgba(243,242,234,0.08)" strokeWidth={1} />
        <circle cx={cx} cy={cy} r={r1} fill="#7A9B76" fillOpacity={0.22} stroke="#7A9B76" strokeOpacity={0.45} strokeWidth={1.5} />
        <circle cx={cx} cy={cy} r={r2} fill="#89A798" fillOpacity={0.28} stroke="#89A798" strokeOpacity={0.55} strokeWidth={1.5} />
        <circle cx={cx} cy={cy} r={r3} fill="#E2E1D5" fillOpacity={0.18} stroke="#E2E1D5" strokeOpacity={0.45} strokeWidth={1.5} />
      </svg>
    );
  };

  const renderFiveCircles = () => {
    const rings = [0, 1, 2, 3, 4];
    return (
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full select-none" aria-hidden="true">
        {rings.map((idx) => {
          const base = 36 + idx * 14;
          const growth = expansion * (22 + idx * 12);
          const opacity = 0.72 - idx * 0.11;
          return (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={base + growth}
              fill="none"
              stroke={idx % 2 === 0 ? '#7A9B76' : '#89A798'}
              strokeWidth={idx === 0 ? 3 : 2}
              strokeOpacity={opacity}
            />
          );
        })}
      </svg>
    );
  };

  const renderYinYang = () => {
    const r = 74 + expansion * 52;
    const rotation = cycleProgress * 360;
    return (
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full select-none" aria-hidden="true">
        <circle cx={cx} cy={cy} r={142} fill="none" stroke="rgba(243,242,234,0.08)" strokeWidth={1} />
        <g transform={`translate(${cx}, ${cy}) rotate(${rotation})`}>
          <circle r={r} fill="#E2E1D5" fillOpacity={0.9} />
          <path
            d={`M 0 ${-r} A ${r} ${r} 0 0 1 0 ${r} A ${r / 2} ${r / 2} 0 0 1 0 0 A ${r / 2} ${r / 2} 0 0 0 0 ${-r} Z`}
            fill="#5E7B61"
          />
          <circle cx={0} cy={-r / 2} r={r * 0.15} fill="#5E7B61" />
          <circle cx={0} cy={r / 2} r={r * 0.15} fill="#E2E1D5" />
          <circle r={r} fill="none" stroke="rgba(243,242,234,0.22)" strokeWidth={1.5} />
        </g>
        {/* Soft center scrim so phase text remains legible */}
        <circle cx={cx} cy={cy} r={48} fill="#383836" fillOpacity={0.86} />
      </svg>
    );
  };

  const renderFourTriangles = () => {
    const scale = 0.56 + expansion * 0.52;
    const rotation = expansion * 45;
    const angles = [0, 90, 180, 270];
    return (
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full select-none" aria-hidden="true">
        <circle cx={cx} cy={cy} r={140} fill="none" stroke="rgba(243,242,234,0.08)" strokeWidth={1} />
        <g transform={`translate(${cx}, ${cy}) rotate(${rotation}) scale(${scale})`}>
          {angles.map((angle, i) => (
            <polygon
              key={angle}
              points="0,-115 62,18 -62,18"
              transform={`rotate(${angle})`}
              fill={i % 2 === 0 ? '#7A9B76' : '#89A798'}
              fillOpacity={0.28}
              stroke={i % 2 === 0 ? '#9DBB99' : '#B2CBBF'}
              strokeWidth={1.5}
            />
          ))}
        </g>
        <circle cx={cx} cy={cy} r={54} fill="#383836" fillOpacity={0.78} />
      </svg>
    );
  };

  const renderWaterBowl = () => {
    const r = 128;
    const waterHeight = 28 + expansion * (r * 2 - 56);
    const waterY = cy + r - waterHeight;
    const waveShift = (cycleProgress * 360 * Math.PI) / 180;
    const amp = isRunning ? 6 : 2;
    const yLeft = waterY + Math.sin(waveShift) * amp;
    const yMid = waterY - Math.sin(waveShift) * amp;
    const yRight = waterY + Math.sin(waveShift + Math.PI) * amp;

    const wavePath = `
      M ${cx - r - 10} ${yLeft}
      Q ${cx - r / 2} ${yMid - amp}, ${cx} ${waterY}
      Q ${cx + r / 2} ${yMid + amp}, ${cx + r + 10} ${yRight}
      L ${cx + r + 10} ${cy + r + 10}
      L ${cx - r - 10} ${cy + r + 10}
      Z
    `;

    return (
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full select-none" aria-hidden="true">
        <defs>
          <clipPath id="water-bowl-clip">
            <circle cx={cx} cy={cy} r={r} />
          </clipPath>
        </defs>
        <circle cx={cx} cy={cy} r={r} fill="#2E2E2C" stroke="rgba(226,225,213,0.28)" strokeWidth={3} />
        <g clipPath="url(#water-bowl-clip)">
          <path d={wavePath} fill="#7A9B76" fillOpacity={0.45} />
          <path
            d={wavePath}
            transform="translate(0, 10)"
            fill="#89A798"
            fillOpacity={0.38}
          />
        </g>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(226,225,213,0.38)" strokeWidth={2.5} />
      </svg>
    );
  };

  const renderCounter = () => {
    const r = 128;
    const phaseArcEnd = phaseProgress * 360;
    return (
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full select-none" aria-hidden="true">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(243,242,234,0.1)" strokeWidth={6} />
        {phaseProgress > 0.002 && (
          <path
            d={describeArc(cx, cy, r, 0, Math.min(359.9, phaseArcEnd))}
            fill="none"
            stroke={PHASE_COLORS[currentPhase]}
            strokeWidth={6}
            strokeLinecap="round"
          />
        )}
      </svg>
    );
  };

  const renderVisual = () => {
    switch (animationStyle) {
      case 'default':
        return renderDefaultRing();
      case 'circles3':
        return renderThreeCircles();
      case 'circles5':
        return renderFiveCircles();
      case 'yinyang':
        return renderYinYang();
      case 'triangles4':
        return renderFourTriangles();
      case 'waterbowl':
        return renderWaterBowl();
      case 'counter':
        return renderCounter();
    }
  };

  return (
    <button
      type="button"
      onClick={onToggleRun}
      aria-label={isRunning ? 'Pausar respiración' : 'Iniciar respiración'}
      className="group relative flex items-center justify-center w-[280px] h-[280px] sm:w-[340px] sm:h-[340px] lg:w-[380px] lg:h-[380px] rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A039] focus-visible:ring-offset-4 focus-visible:ring-offset-[#383836] transition-transform duration-200 active:scale-[0.99]"
    >
      {renderVisual()}

      {/* Centered phase label & countdown */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-6 text-center">
        <span
          className={`font-semibold tracking-tight text-[#F3F2EA] drop-shadow-sm transition-all duration-200 ${
            animationStyle === 'counter' ? 'text-xl text-[#C8C7BD] mb-1' : 'text-3xl sm:text-4xl'
          }`}
        >
          {phaseLabel}
        </span>

        <span
          className={`font-mono-tabular text-[#E2E1D5] transition-all duration-200 ${
            animationStyle === 'counter'
              ? 'text-6xl sm:text-7xl font-semibold leading-none'
              : 'text-xl sm:text-2xl font-medium mt-1.5 opacity-90'
          }`}
        >
          {remainingSeconds}
        </span>

        {!isRunning && (
          <span className="mt-2.5 text-xs font-medium text-[#B8B8AF] tracking-wide">
            Toca para iniciar
          </span>
        )}
      </div>
    </button>
  );
};
