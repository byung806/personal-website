'use client';

import { useEffect, useRef, useState } from 'react';
import { Caveat } from 'next/font/google';
import { createGift, giftRect, type Gift, type Phase } from './gift';

const caveat = Caveat({ subsets: ['latin'], weight: ['500', '700'] });

const HINT: Record<Phase, string> = {
  tied: 'pull the ribbon',
  wrapped: 'now tear the paper',
  open: 'wrap it back up',
};

export default function Present({ photo }: { photo: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const gift = useRef<Gift | null>(null);
  const [phase, setPhase] = useState<Phase>('tied');
  const [ready, setReady] = useState(false);
  const [box, setBox] = useState({ x: 0, y: 0, w: 0, h: 0 });

  useEffect(() => {
    const el = canvas.current!;
    const g = createGift(el, { font: caveat.style.fontFamily, onPhase: setPhase, onReady: () => setReady(true) });
    gift.current = g;
    const fit = () => {
      setBox(giftRect(el.clientWidth, el.clientHeight));
      g.resize();
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => {
      watch.disconnect();
      g.destroy();
    };
  }, []);

  const open = phase === 'open';

  return (
    <div className={`${caveat.className} fixed inset-0 z-40 overflow-hidden bg-white select-none text-[#5b3526]`}>
      <div className="transition-opacity duration-500" style={{ opacity: ready ? 1 : 0 }}>
        {/* The print sits under the paper the whole time */}
        <figure
          aria-hidden={!open}
          className="absolute m-0 bg-[#fffdf9] transition-[transform,box-shadow] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            left: box.x,
            top: box.y,
            width: box.w,
            height: box.h,
            padding: box.w * 0.05,
            transform: open ? 'rotate(-2deg) scale(1.03)' : 'none',
            boxShadow: open
              ? '0 2px 4px rgba(80,40,25,0.12), 0 30px 60px -12px rgba(80,40,25,0.38)'
              : '0 2px 3px rgba(80,40,25,0.18), 0 16px 30px -10px rgba(80,40,25,0.36)',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Bryan" draggable={false} className="block w-full object-cover" style={{ height: box.w * 0.98, objectPosition: '50% 8%' }} />
          <figcaption className="text-center leading-none" style={{ paddingTop: box.w * 0.032 }}>
            <Written show={open} delay={0.5} duration={1.5} size={box.w * 0.105} bold>merry christmas adela!</Written>
            <Written show={open} delay={2.1} duration={0.7} size={box.w * 0.075}>love, bryan</Written>
          </figcaption>
        </figure>

        <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" style={{ touchAction: 'none', pointerEvents: open ? 'none' : 'auto' }} />

        <button
          key={phase}
          type="button"
          onClick={() => (open ? gift.current?.reset() : gift.current?.advance())}
          className="hint absolute left-1/2 min-h-11 -translate-x-1/2 whitespace-nowrap px-5 text-[24px] font-medium"
          style={{ top: box.y + box.h + 34, animationDelay: open ? '3.2s' : '0.15s' }}
        >
          {HINT[phase]}
        </button>
      </div>
      <style>{`
        .hint { animation: hint-in 0.5s ease-out both; }
        @keyframes hint-in { from { opacity: 0; visibility: hidden; } }
      `}</style>
    </div>
  );
}

/** A line of handwriting that is written on from left to right. */
function Written({ show, delay, duration, size, bold, children }: { show: boolean; delay: number; duration: number; size: number; bold?: boolean; children: string }) {
  return (
    <span
      className="block motion-reduce:!transition-none"
      style={{
        fontSize: size,
        fontWeight: bold ? 700 : 500,
        lineHeight: 1.1,
        clipPath: show ? 'inset(-20% -5% -20% -5%)' : 'inset(-20% 105% -20% -5%)',
        transition: show ? `clip-path ${duration}s cubic-bezier(0.4, 0.1, 0.6, 0.9) ${delay}s` : 'none',
      }}
    >
      {children}
    </span>
  );
}
