'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import GlassText, { DEFAULT_TUNE, TUNE, outfit, type Tune } from '@/components/fun/glass-text';
import { TuneButton, TunePanel } from '@/components/fun/glass-tuner';

/**
 * A pomodoro timer in glass: the countdown is the glass text, every second's digit bouncing in. Focus, short and long
 * breaks (a long one after every fourth focus), each keeping its own progress when you switch away; a glassy chime and a
 * jumping, flashing cheer when a round ends. Space starts / pauses, R resets. The tab title carries the time left.
 */

// focus, short break, long break; on screen they're just their lengths ("25m")
const MODES = ['focus', 'short', 'long'] as const;
type Mode = typeof MODES[number];
const POP = { type: 'spring', stiffness: 520, damping: 18 } as const;
const BOUNCE = { type: 'spring', stiffness: 300, damping: 16 } as const;

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

// three soft glass "tings", each a few sine partials that ring out
function chime(ctx: AudioContext) {
  const now = ctx.currentTime;
  [[1318.5, 0], [1568, 0.16], [2093, 0.32]].forEach(([f, at]) => {
    [[1, 0.22], [2.76, 0.06], [5.4, 0.025]].forEach(([mult, gain]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f * mult;
      g.gain.setValueAtTime(0, now + at);
      g.gain.linearRampToValueAtTime(gain, now + at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + 1.8);
      o.connect(g).connect(ctx.destination);
      o.start(now + at); o.stop(now + at + 1.9);
    });
  });
}

function RoundButton({ label, onClick, children, big = false }: { label: string; onClick: () => void; children: ReactNode; big?: boolean }) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`grid shrink-0 place-items-center rounded-full border backdrop-blur-md ${big ? 'h-16 w-16 border-white/50 bg-white/85 text-[#3a1412] shadow-[0_10px_30px_rgba(0,0,0,0.45),inset_0_-3px_8px_rgba(120,150,200,0.45)]' : 'h-11 w-11 border-white/15 bg-white/[0.07] text-white/80 hover:text-white'}`}
      whileHover={{ scale: big ? 1.08 : 1.14, rotate: big ? 0 : -8 }}
      whileTap={{ scale: 0.8 }}
      transition={POP}
    >
      {children}
    </motion.button>
  );
}

export default function Pomodoro({ live = true }: { live?: boolean }) {
  const [mode, setMode] = useState<Mode>('focus');
  const [minutes, setMinutes] = useState<Record<Mode, number>>({ focus: 25, short: 5, long: 15 });
  // each mode's own time left: switching away pauses it, switching back picks up where it was
  const [lefts, setLefts] = useState<Record<Mode, number>>({ focus: 25 * 60000, short: 5 * 60000, long: 15 * 60000 });
  const left = lefts[mode];
  const setLeft = useCallback((ms: number, m: Mode = mode) => setLefts((l) => ({ ...l, [m]: ms })), [mode]);
  const [running, setRunning] = useState(false);
  const [rounds, setRounds] = useState(0);
  const [cheer, setCheer] = useState(0);
  const [spins, setSpins] = useState(0);
  const [tune, setTune] = useState<Tune>(DEFAULT_TUNE);
  const [panel, setPanel] = useState(false);
  const endAt = useRef(0);
  const audio = useRef<AudioContext | null>(null);
  const text = clock(left);
  const fresh = left === minutes[mode] * 60000;
  const label = (m: Mode) => `${minutes[m]}m`;

  // switching keeps what each mode had; `done` refills the mode being left (a round finished or skipped)
  const switchTo = useCallback((m: Mode, done = false) => {
    setRunning(false);
    if (done) setLeft(minutes[mode] * 60000, mode);
    setMode(m);
  }, [minutes, mode, setLeft]);

  // the countdown runs off a wall-clock end time, so it stays true while the tab sleeps
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const rest = endAt.current - Date.now();
      if (rest > 0) { setLeft(rest); return; }
      // a round done: ring, cheer, and line up the next one (a long break after every fourth focus)
      if (audio.current) chime(audio.current);
      setCheer((c) => c + 1);
      if (mode === 'focus') {
        const done = rounds + 1;
        setRounds(done);
        switchTo(done % 4 === 0 ? 'long' : 'short', true);
      } else switchTo('focus', true);
    }, 200);
    return () => clearInterval(id);
  }, [running, mode, rounds, switchTo, setLeft]);

  const toggle = useCallback(() => {
    if (!audio.current) { try { audio.current = new AudioContext(); } catch { audio.current = null; } }
    void audio.current?.resume();
    setRunning((r) => {
      if (!r) endAt.current = Date.now() + left;
      return !r;
    });
  }, [left]);
  const reset = useCallback(() => { setSpins((n) => n + 1); setRunning(false); setLeft(minutes[mode] * 60000); }, [minutes, mode, setLeft]);
  const skip = () => {
    if (mode === 'focus') { const done = rounds + 1; setRounds(done); switchTo(done % 4 === 0 ? 'long' : 'short', true); }
    else switchTo('focus', true);
  };
  const nudge = (by: number) => {
    const next = { ...minutes, [mode]: Math.max(1, Math.min(99, minutes[mode] + by)) };
    setMinutes(next);
    setLeft(next[mode] * 60000);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('button, input, [role=slider]')) return;
      if (e.key === ' ') { e.preventDefault(); toggle(); }
      else if (e.key === 'r' || e.key === 'R') reset();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, reset]);

  // the tab shows the time left
  useEffect(() => {
    const before = document.title;
    return () => { document.title = before; };
  }, []);
  useEffect(() => { document.title = `${text} · ${minutes[mode]}m`; }, [text, mode, minutes]);

  return (
    <GlassText text={text} live={live} tune={tune} cheer={cheer} center={0.4}>
      <h1 className="sr-only">Pomodoro timer</h1>
      <p className="sr-only" aria-live="polite">{running ? '' : `${text} ${mode}`}</p>
      <div data-glass-ui className={`${outfit.className} absolute bottom-[max(1.25rem,4svh)] left-1/2 flex w-[min(24rem,calc(100%-2rem))] -translate-x-1/2 flex-col items-center gap-3 text-white`}>
        <TunePanel specs={TUNE} tune={tune} onTune={setTune} open={panel} />

        {/* the rounds: four tomatoes' worth of dots */}
        <div className="flex gap-2" aria-label={`${rounds % 4} of 4 focus rounds done`}>
          {[0, 1, 2, 3].map((i) => {
            const done = i < rounds % 4;
            return <motion.span key={i} className="h-2.5 w-2.5 rounded-full" animate={{ scale: done ? [1, 1.8, 1] : 1, backgroundColor: done ? '#ffb38a' : 'rgba(255,255,255,0.22)' }} transition={{ duration: 0.45 }} />;
          })}
        </div>

        {/* the modes, a glass blob sliding to the chosen one */}
        <div className="relative flex rounded-full border border-white/15 bg-white/[0.06] p-1 backdrop-blur-md">
          {MODES.map((m) => (
            <motion.button key={m} type="button" aria-label={`${minutes[m]} minute ${m === 'focus' ? 'focus' : 'break'}`} onClick={() => m !== mode && switchTo(m)} className="relative min-w-[3.75rem] px-3.5 py-1.5 text-sm tabular-nums" whileTap={{ scale: 0.88 }} transition={POP}>
              {mode === m && <motion.span layoutId="pomodoro-mode" className="absolute inset-0 rounded-full bg-white/90 shadow-[0_4px_14px_rgba(0,0,0,0.35)]" transition={BOUNCE} />}
              <span className={`relative transition-colors ${mode === m ? 'text-[#3a1412]' : 'text-white/75'}`}>{label(m)}</span>
              {/* a paused, half-done timer wears a little dot */}
              {m !== mode && lefts[m] !== minutes[m] * 60000 && <motion.span layoutId={`pomodoro-saved-${m}`} className="absolute right-1.5 top-1 h-1.5 w-1.5 rounded-full bg-[#ffb38a]" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={POP} />}
            </motion.button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <AnimatePresence>
            {!running && fresh && (
              <motion.div key="minus" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={POP}>
                <RoundButton label="One minute less" onClick={() => nudge(-1)}><span className="text-xl leading-none">−</span></RoundButton>
              </motion.div>
            )}
          </AnimatePresence>
          <RoundButton label="Reset" onClick={reset}>
            <motion.svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" animate={{ rotate: -360 * spins }} transition={{ type: 'spring', stiffness: 120, damping: 14 }}>
              <path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4h4" />
            </motion.svg>
          </RoundButton>
          <div className="relative">
            {/* while it runs, a soft ring pulses out every second */}
            <AnimatePresence>
              {running && <motion.span key={text} className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/60" initial={{ scale: 1, opacity: 0.7 }} animate={{ scale: 1.6, opacity: 0 }} transition={{ duration: 0.9, ease: 'easeOut' }} />}
            </AnimatePresence>
            <RoundButton big label={running ? 'Pause' : 'Start'} onClick={toggle}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.svg key={running ? 'pause' : 'play'} viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0, rotate: 90 }} transition={POP}>
                  {running ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />}
                </motion.svg>
              </AnimatePresence>
            </RoundButton>
          </div>
          <RoundButton label="Skip to the next round" onClick={skip}>
            <motion.svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" whileHover={{ x: 3 }} transition={POP}>
              <path d="M5 6.5v11a1 1 0 0 0 1.6.8L14 13v4.5a1 1 0 0 0 1.6.8l6.5-5.5a1 1 0 0 0 0-1.6l-6.5-5.5A1 1 0 0 0 14 6.5V11L6.6 5.7A1 1 0 0 0 5 6.5z" />
            </motion.svg>
          </RoundButton>
          <AnimatePresence>
            {!running && fresh && (
              <motion.div key="plus" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={POP}>
                <RoundButton label="One minute more" onClick={() => nudge(1)}><span className="text-xl leading-none">+</span></RoundButton>
              </motion.div>
            )}
          </AnimatePresence>
          <TuneButton open={panel} onClick={() => setPanel((v) => !v)} />
        </div>
      </div>
    </GlassText>
  );
}
