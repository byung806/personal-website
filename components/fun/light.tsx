'use client';

import { useEffect, useRef, useState } from 'react';
import { play, type Meter } from '@/lib/white/play';

/**
 * A film made of white dust that turns into a game when you press it: hold to draw the squares in, let go to burst,
 * and every square a bloom touches blooms too. The drawing and the rules are in lib/white; this is only the page.
 * After "White Figure" by terne. Anatomy: BodyParts3D, © The Database Center for Life Science, CC BY 4.0.
 */

// a rising pentatonic, so a long chain climbs into a tune
const STEPS = [0, 2, 4, 7, 9];
function speaker() {
  const ctx = new AudioContext(), out = ctx.createGain(), echo = ctx.createDelay(1), back = ctx.createGain();
  out.gain.value = 0.5; echo.delayTime.value = 0.27; back.gain.value = 0.42;
  out.connect(ctx.destination); out.connect(echo); echo.connect(back).connect(echo); back.connect(ctx.destination);
  const ring = (f: number, gain: number, seconds: number, to = f) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), now = ctx.currentTime;
    o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(to, now + seconds * 0.6);
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(gain, now + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    o.connect(g).connect(out); o.start(now); o.stop(now + seconds);
  };
  return {
    ctx,
    note: (n: number) => { const k = Math.min(n - 1, 19), f = 392 * 2 ** ((STEPS[k % 5] + 12 * Math.floor(k / 5)) / 12); ring(f, 0.16, 1.5); ring(f * 2.01, 0.04, 0.8); },
    burst: (charge: number) => ring(120 + 40 * charge, 0.5, 0.9, 38),
  };
}

export default function Light({ live = true }: { live?: boolean }) {
  const stage = useRef<HTMLDivElement>(null), game = useRef<ReturnType<typeof play>>(), voice = useRef<ReturnType<typeof speaker>>(), loud = useRef(false);
  const [meter, setMeter] = useState<Meter | null>(null), [learnt, setLearnt] = useState(false), [sound, setSound] = useState(false), [failed, setFailed] = useState(false);

  useEffect(() => {
    // a fresh canvas every time: a disposed one can't draw again
    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 h-full w-full touch-none select-none outline-none [-webkit-touch-callout:none]';
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Light. Arrow keys move, hold space to charge and let go to burst.');
    stage.current!.prepend(canvas);
    try {
      game.current = play(canvas, {
        onMeter: setMeter, onBurst: () => setLearnt(true), still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        sound: { note: (n) => { if (loud.current) voice.current?.note(n); }, burst: (c) => { if (loud.current) voice.current?.burst(c); } },
      });
    } catch { setFailed(true); }
    return () => { game.current?.stop(); game.current = undefined; canvas.remove(); };
  }, []);
  useEffect(() => { game.current?.live(live); if (live) stage.current?.querySelector('canvas')?.focus({ preventScroll: true }); }, [live]);
  useEffect(() => () => { voice.current?.ctx.close(); }, []);

  const toggle = () => {
    voice.current ??= speaker();
    voice.current.ctx.resume();
    loud.current = !sound;
    setSound(!sound);
    stage.current?.querySelector('canvas')?.focus({ preventScroll: true });
  };
  const hint = failed ? 'This one needs WebGL 2.' : learnt ? '' : meter ? 'hold, then let go' : 'press';

  return (
    <div ref={stage} className="relative h-[100svh] w-full overflow-hidden bg-black text-[13px] text-white">
      <div className="pointer-events-none absolute inset-x-0 bottom-[max(1.75rem,env(safe-area-inset-bottom))] flex h-5 items-center justify-center">
        <p className={`absolute transition-opacity duration-700 ${hint ? 'opacity-60' : 'opacity-0'}`}>{hint}</p>
        {learnt && meter && (
          <div role="img" aria-label={`${meter.lit} lit, ${meter.need} needed`} className="flex gap-[5px]">
            {Array.from({ length: meter.need }, (_, i) => (
              <span key={i} className={`h-[7px] w-[7px] border transition-colors duration-200 ${i < meter.lit ? 'border-white bg-white shadow-[0_0_8px_rgba(255,255,255,.8)]' : 'border-white/45'}`} />
            ))}
          </div>
        )}
      </div>
      <button type="button" aria-pressed={sound} onClick={toggle} className={`absolute bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 px-3 py-3 leading-5 transition-opacity hover:opacity-100 focus-visible:underline focus-visible:outline-none ${sound ? 'opacity-90' : 'opacity-40'}`}>
        sound
      </button>
      <p className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 hidden px-3 py-3 leading-5 opacity-40 sm:block">
        after <a href="https://www.instagram.com/reel/DhksokquSJ3/" target="_blank" rel="noreferrer" className="hover:underline">White Figure by terne</a>
      </p>
    </div>
  );
}
