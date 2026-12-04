'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useSpring, useTransform, useVelocity } from 'framer-motion';

/**
 * The glass page's tuning panel, as bouncy as the /play shelf: it springs up out of its button, the rows hop in one
 * after another, each thumb is a little glass bead that squashes as it travels and puffs up while held, a bubble pops
 * up with the value, and each row's icon reacts to its own slider. The die shakes everything to random values.
 */

export type TuneSpec = { key: string; label: string; min: number; max: number; value: number };
const BOUNCE = { type: 'spring', stiffness: 260, damping: 15 } as const;
const POP = { type: 'spring', stiffness: 520, damping: 18 } as const;

// One icon per slider, all drawn in HTML/CSS so they spring reliably (framer on SVG children was flaky on /play).
function Icon({ name, k }: { name: string; k: number }) {
  const base = 'absolute inset-0 m-auto';
  switch (name) {
    case 'frost': // a snowflake that grows its arms and spins in
      return <motion.span className={`${base} text-[15px] leading-[22px]`} animate={{ rotate: k * 180, scale: 0.6 + k * 0.6, opacity: 0.45 + k * 0.55 }} transition={BOUNCE}>❄</motion.span>;
    case 'bend': // a lens that bulges
      return <motion.span className={`${base} h-3.5 w-3.5 rounded-full border-2 border-current`} animate={{ scaleX: 0.55 + k * 0.5, scaleY: 1 + k * 0.15, rotate: k * 20 }} transition={BOUNCE} />;
    case 'sparkle': // a twinkle that spins faster the more there is
      return <motion.span className={`${base} text-[15px] leading-[22px]`} animate={{ rotate: 360, scale: [0.7 + k * 0.25, 0.9 + k * 0.35, 0.7 + k * 0.25] }} transition={{ rotate: { duration: 6 / (0.3 + k), repeat: Infinity, ease: 'linear' }, scale: { duration: 1.2, repeat: Infinity } }}>✦</motion.span>;
    default: // twinkle: three lights blinking faster
      return <>{[0, 1, 2].map((i) => <motion.span key={i} className="absolute h-1.5 w-1.5 rounded-full bg-current" style={{ left: 3 + i * 6, top: 9 }} animate={{ opacity: k > 0.02 ? [0.25, 1, 0.25] : 0.5 }} transition={{ duration: 2.4 / (0.25 + k), repeat: Infinity, delay: i * 0.45, ease: 'easeInOut' }} />)}</>;
  }
}

function Slider({ spec, value, onChange }: { spec: TuneSpec; value: number; onChange: (v: number) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);
  const frac = (value - spec.min) / (spec.max - spec.min);
  const pos = useSpring(frac, { stiffness: 420, damping: 26 });
  useEffect(() => { pos.set(frac); }, [frac, pos]);
  const left = useTransform(pos, (v) => `${v * 100}%`);
  // the bead stretches along its path when it moves fast, and wobbles back into a ball
  const speed = useVelocity(pos);
  const stretch = useSpring(useTransform(speed, (v) => 1 + Math.min(0.7, Math.abs(v) * 0.12)), { stiffness: 600, damping: 12 });
  const squish = useTransform(stretch, (v) => 1 / Math.sqrt(v));

  const setFrom = (clientX: number) => {
    const box = track.current!.getBoundingClientRect();
    const k = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
    onChange(spec.min + k * (spec.max - spec.min));
  };
  const down = (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); setHeld(true); setFrom(e.clientX); };
  const move = (e: PointerEvent<HTMLDivElement>) => { if (held) setFrom(e.clientX); };
  const up = () => setHeld(false);
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = (spec.max - spec.min) / 20;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onChange(Math.min(spec.max, value + step));
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onChange(Math.max(spec.min, value - step));
    else return;
    e.preventDefault();
  };

  return (
    <motion.div variants={{ shut: { opacity: 0, y: 14, scale: 0.8 }, open: { opacity: 1, y: 0, scale: 1 } }} transition={BOUNCE} className="flex items-center gap-3 py-1.5">
      <span className="relative h-[22px] w-[22px] shrink-0 text-white/80" aria-hidden><Icon name={spec.key} k={frac} /></span>
      <span className="w-[5.5rem] shrink-0 text-sm text-white/75">{spec.label}</span>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label={spec.label}
        aria-valuemin={spec.min}
        aria-valuemax={spec.max}
        aria-valuenow={Math.round(value * 100) / 100}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
        className="group relative h-7 flex-1 cursor-grab touch-none rounded-full outline-none active:cursor-grabbing"
      >
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-white/10 shadow-[inset_0_1px_2px_rgba(0,0,0,0.5)]">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-[#f7a76c] via-[#ffd6a8] to-[#c9e8ff]" style={{ width: left }} />
        </div>
        <motion.div className="pointer-events-none absolute top-1/2" style={{ left }}>
          <motion.div
            className="relative -ml-[11px] -mt-[11px] h-[22px] w-[22px] rounded-full border border-white/70 bg-[radial-gradient(circle_at_35%_30%,#fff,rgba(255,255,255,0.55)_35%,rgba(200,220,255,0.25)_70%)] shadow-[0_3px_10px_rgba(0,0,0,0.45),inset_0_-2px_4px_rgba(120,150,200,0.5)] group-focus-visible:ring-2 group-focus-visible:ring-white/70"
            style={{ scaleX: stretch, scaleY: squish }}
            animate={{ scale: held ? 1.35 : 1 }}
            transition={POP}
          />
          <AnimatePresence>
            {held && (
              <motion.span
                className="absolute bottom-5 left-0 -translate-x-1/2 rounded-full bg-white px-2 py-0.5 text-xs font-medium tabular-nums text-[#3a1412] shadow-md"
                initial={{ opacity: 0, y: 8, scale: 0.4 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.4 }}
                transition={POP}
              >
                {Math.round(frac * 100)}
              </motion.span>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </motion.div>
  );
}

function Pill({ children, onClick, label }: { children: ReactNode; onClick: () => void; label: string }) {
  return (
    <motion.button type="button" onClick={onClick} aria-label={label} className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/75 hover:bg-white/20 hover:text-white" whileHover={{ scale: 1.08, rotate: -2 }} whileTap={{ scale: 0.85, rotate: 3 }} transition={POP}>
      {children}
    </motion.button>
  );
}

export function TunePanel<K extends string>({ specs, tune, onTune, open }: { specs: readonly (TuneSpec & { key: K })[]; tune: Record<K, number>; onTune: (t: Record<K, number>) => void; open: boolean }) {
  const [shake, setShake] = useState(0);
  const reset = () => onTune(Object.fromEntries(specs.map((s) => [s.key, s.value])) as Record<K, number>);
  const roll = () => {
    setShake((n) => n + 1);
    onTune(Object.fromEntries(specs.map((s) => [s.key, s.min + Math.random() * (s.max - s.min)])) as Record<K, number>);
  };
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="panel"
          className="w-full origin-bottom-right rounded-[28px] border border-white/15 bg-black/35 px-4 py-3 text-white/85 shadow-[0_18px_40px_rgba(0,0,0,0.45)] backdrop-blur-md"
          initial="shut"
          animate="open"
          exit="shut"
          variants={{ shut: { opacity: 0, scale: 0.5, y: 30, rotate: 4 }, open: { opacity: 1, scale: 1, y: 0, rotate: 0, transition: { ...BOUNCE, staggerChildren: 0.045, delayChildren: 0.05 } } }}
          transition={{ ...BOUNCE, stiffness: 380, damping: 26 }}
        >
          {specs.map((s) => <Slider key={s.key} spec={s} value={tune[s.key]} onChange={(v) => onTune({ ...tune, [s.key]: v })} />)}
          <motion.div variants={{ shut: { opacity: 0, y: 10 }, open: { opacity: 1, y: 0 } }} transition={BOUNCE} className="mt-1 flex justify-end gap-2">
            <Pill onClick={reset} label="Reset the sliders">reset</Pill>
            <Pill onClick={roll} label="Random settings">
              <motion.span key={shake} className="inline-block" initial={{ rotate: shake ? -200 : 0, scale: shake ? 0.6 : 1 }} animate={{ rotate: 0, scale: 1 }} transition={POP}>🎲</motion.span> surprise me
            </Pill>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The round button that opens the panel: its two slider knobs swap ends when it opens. */
export function TuneButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label={open ? 'Hide tuning' : 'Tune the glass'}
      aria-expanded={open}
      className={`relative h-11 w-11 shrink-0 rounded-full border backdrop-blur-md ${open ? 'border-white/40 bg-white/20 text-white' : 'border-white/15 bg-white/[0.06] text-white/75 hover:text-white'}`}
      whileHover={{ scale: 1.12, rotate: -8 }}
      whileTap={{ scale: 0.82 }}
      transition={POP}
    >
      {[0, 1].map((row) => (
        <span key={row} className="absolute left-3 right-3 h-[2px] rounded-full bg-current" style={{ top: row ? 26 : 16 }}>
          <motion.span
            className="absolute top-1/2 h-[9px] w-[9px] -translate-y-1/2 rounded-full border-2 border-current bg-[#2a1210]"
            initial={false}
            animate={{ left: (row ? !open : open) ? '62%' : '-4%' }}
            transition={{ ...POP, delay: row * 0.05 }}
          />
        </span>
      ))}
    </motion.button>
  );
}
