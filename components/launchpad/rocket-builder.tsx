'use client';

import { Patrick_Hand } from 'next/font/google';
import { RocketCanvas } from './ships';
import { BODIES, FINS, NOSES, PAINTS, TRIMS, WINDOWS, type RocketDesign } from '@/lib/rocket';

const hand = Patrick_Hand({ subsets: ['latin'], weight: '400' });

const INK = '#3b3354';
const PENCIL_RED = '#c8372d';

type Part = 'nose' | 'body' | 'fins' | 'window';
const PARTS: { key: Part; options: readonly string[] }[] = [
  { key: 'nose', options: NOSES },
  { key: 'body', options: BODIES },
  { key: 'fins', options: FINS },
  { key: 'window', options: WINDOWS },
];

/** A loose red-pencil loop around the picked option, a little different on each so it looks drawn. */
function Circled({ seed }: { seed: number }) {
  const w = (n: number) => (Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453) % 1;
  const j = (n: number, k: number) => (w(n) - 0.5) * k;
  const d = `M ${50 + j(1, 6)} ${4 + j(2, 3)} C ${88 + j(3, 6)} ${4 + j(4, 4)}, ${97 + j(5, 3)} ${48 + j(6, 6)}, ${70 + j(7, 6)} ${92 + j(8, 3)} `
    + `C ${42 + j(9, 6)} ${101 + j(10, 3)}, ${3 + j(11, 3)} ${84 + j(12, 6)}, ${5 + j(13, 3)} ${44 + j(14, 6)} `
    + `C ${7 + j(15, 3)} ${12 + j(16, 4)}, ${40 + j(17, 6)} ${2 + j(18, 3)}, ${62 + j(19, 6)} ${10 + j(20, 4)}`;
  return (
    <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute -inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)]">
      <path d={d} fill="none" stroke={PENCIL_RED} strokeWidth="3" strokeLinecap="round" opacity="0.85" />
    </svg>
  );
}

/** A row of color dots, the picked one circled. */
function Swatches({ label, colors, value, onPick }: { label: string; colors: string[]; value: number; onPick: (i: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-14 shrink-0 text-[19px] leading-none" style={{ color: INK }}>{label}</span>
      <div className="flex flex-wrap gap-[5px] sm:gap-[7px]">
        {colors.map((c, i) => (
          <button
            key={c}
            onClick={() => onPick(i)}
            aria-label={`${label} color ${i + 1}`}
            aria-pressed={value === i}
            className="relative h-[18px] w-[18px] rounded-full border-[1.5px] transition-transform hover:-rotate-6 hover:scale-110 sm:h-[22px] sm:w-[22px]"
            style={{ backgroundColor: c, borderColor: INK }}
          >
            {value === i && <Circled seed={i + label.length} />}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The rocket's parts sheet: a page of graph paper taped into the scene with every option drawn out, a row each for
 * the nose, body, fins and window (each drawn on its own, in your colors; the window as a close-up on your body),
 * then the paint and trim. The pick in each row is circled in red pencil. `disabled` while a launch is underway.
 */
export default function RocketBuilder({
  design,
  onDesign,
  disabled = false,
  className = '',
}: {
  design: RocketDesign;
  onDesign: (d: RocketDesign) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <fieldset
      disabled={disabled}
      // Positioned by the caller (its className), which also makes it the tape's containing block.
      className={`${hand.className} -rotate-[1.5deg] px-4 pb-4 pt-5 transition-opacity disabled:opacity-60 ${className}`}
      style={{
        backgroundColor: '#f6f1e4',
        backgroundImage: 'linear-gradient(rgba(59,51,84,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(59,51,84,0.08) 1px, transparent 1px)',
        backgroundSize: '16px 16px',
        boxShadow: '0 10px 24px -8px rgba(0,0,0,0.55)',
      }}
    >
      {/* A strip of tape holding it up */}
      <div aria-hidden className="absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 rotate-[3deg]" style={{ background: 'rgba(240,226,186,0.75)' }} />
      <legend className="sr-only">Build your rocket</legend>
      <div className="mb-1 text-[24px] leading-none" style={{ color: INK }}>build your rocket</div>

      <div className="flex flex-col">
        {PARTS.map(({ key, options }) => (
          <div key={key} className="flex items-center gap-1">
            <span className="w-14 shrink-0 text-[19px] leading-none" style={{ color: INK }}>{key}</span>
            {options.map((opt, i) => (
              <button
                key={opt}
                onClick={() => onDesign({ ...design, [key]: i })}
                aria-label={`${key}: ${opt}`}
                aria-pressed={design[key] === i}
                title={opt}
                className="relative transition-transform hover:-translate-y-0.5"
              >
                <RocketCanvas design={{ ...design, [key]: i }} only={key} seed={7} eager flame={false} className={`h-[44px] w-[44px] sm:h-[54px] sm:w-[54px] ${key === 'window' ? 'rounded-xl' : ''}`} />
                {design[key] === i && <Circled seed={i * 7 + key.length} />}
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className="mt-2 flex flex-col gap-2">
        <Swatches label="paint" colors={PAINTS} value={design.paint} onPick={(paint) => onDesign({ ...design, paint })} />
        <Swatches label="trim" colors={TRIMS} value={design.trim} onPick={(trim) => onDesign({ ...design, trim })} />
      </div>
    </fieldset>
  );
}
