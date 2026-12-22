'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

import type { Globes } from './engine';

type Props = {
  names: readonly string[];
  active: number;
  /** An experiment is opening or open: the camera is inside its globe. */
  inside: boolean;
  /** The experiment covers everything, so drawing stops. */
  asleep: boolean;
  onShow: (index: number) => void;
  onOpen: (index: number, x: number, y: number) => void;
  onReady: () => void;
  /** No fast WebGL here. */
  onFail: () => void;
};

const HINT = 'play-shaken';

/** The experiments as snow globes on a shelf: hold one and shake it, click it to go in. */
export default function GlobeShelf({ names, active, inside, asleep, onShow, onOpen, onReady, onFail }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const engine = useRef<Globes | null>(null);
  const latest = useRef({ active, onShow, onOpen, onReady, onFail });
  latest.current = { active, onShow, onOpen, onReady, onFail };
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState(false);
  const shaken = () => { setHint(false); try { localStorage.setItem(HINT, '1'); } catch {} };

  useEffect(() => {
    let gone = false;
    // Made here, not in JSX: stopping loses the canvas's context, and a remount needs a fresh one
    const canvas = document.createElement('canvas');
    canvas.className = 'globes-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    box.current!.prepend(canvas);
    const fail = () => { if (!gone) latest.current.onFail(); };
    import('./engine').then(({ startGlobes }) => (gone ? null : startGlobes(canvas, {
      start: latest.current.active,
      onShow: (i) => latest.current.onShow(i),
      onOpen: (x, y) => latest.current.onOpen(latest.current.active, x, y),
      onShaken: shaken,
      onReady: () => { if (gone) return; setReady(true); latest.current.onReady(); },
      onSlow: fail,
    }))).then((made) => {
      if (gone) made?.stop();
      else if (made) { engine.current = made; made.show(latest.current.active); }
      else fail();
    }).catch((error) => { console.error(error); fail(); });
    return () => { gone = true; engine.current?.stop(); engine.current = null; canvas.remove(); };
  }, []);

  useEffect(() => { engine.current?.show(active); }, [active, ready]);
  useEffect(() => { if (ready) engine.current?.dive(inside); }, [inside, ready]);
  useEffect(() => { engine.current?.sleep(asleep); }, [asleep, ready]);
  useEffect(() => {
    if (!ready) return;
    let known = false;
    try { known = !!localStorage.getItem(HINT); } catch {}
    if (known) return;
    const t = setTimeout(() => setHint(true), 1600);
    return () => clearTimeout(t);
  }, [ready]);

  return (
    <div ref={box} className="globes" data-ready={ready || undefined}>
      {/* the canvas can't be tabbed to: this stands where the centred globe is */}
      <button
        type="button"
        className="globes-open"
        aria-label={`Open ${names[active]}`}
        onClick={() => { const b = box.current!; onOpen(active, b.clientWidth / 2, b.clientHeight / 2); }}
        onKeyDown={(e) => { if (e.key.toLowerCase() === 's') { engine.current?.shake(); shaken(); } }}
      />
      <AnimatePresence>
        {hint && !inside && (
          <motion.p
            className="globes-hint"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4, transition: { duration: 0.2 } }}
            transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
          >
            Pick one up and shake it
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
