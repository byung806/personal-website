'use client';

import { useEffect, useRef, useState } from 'react';
import { Caveat } from 'next/font/google';
import { Volume2, VolumeX } from 'lucide-react';
import { createGift, giftRect, type Gift, type Phase } from './gift';
import { createShow, type Focus, type Show, type Stage } from './show';
import type { Clip } from './media';

const caveat = Caveat({ subsets: ['latin'], weight: ['500', '700'] });

const HINT: Record<Phase, string> = {
  tied: 'pull the ribbon',
  wrapped: 'now tear the paper',
  open: '',
};

/** Long enough to read the message before the lights go out. */
const READING = 5200;

export default function Present({ photo, clips }: { photo: string; clips: Clip[] }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sky = useRef<HTMLCanvasElement>(null);
  const lights = useRef<HTMLCanvasElement>(null);
  const figure = useRef<HTMLElement>(null);
  const dino = useRef<HTMLButtonElement>(null);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const gift = useRef<Gift | null>(null);
  const show = useRef<Show | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const [phase, setPhase] = useState<Phase>('tied');
  const [stage, setStage] = useState<Stage>('off');
  const [focus, setFocus] = useState<Focus>(null);
  const [muted, setMuted] = useState(false);
  const [ready, setReady] = useState(false);
  const [box, setBox] = useState({ x: 0, y: 0, w: 0, h: 0 });

  useEffect(() => {
    const el = canvas.current!;
    const g = createGift(el, { font: caveat.style.fontFamily, onPhase: setPhase, onReady: () => setReady(true) });
    const s = createShow({
      sky: sky.current!,
      lights: lights.current!,
      figure: figure.current!,
      dino: dino.current!,
      cards: cards.current.filter((c): c is HTMLButtonElement => !!c),
      shapes: clips.map((c) => c.shape),
      font: caveat.style.fontFamily,
      onStage: setStage,
      onFocus: setFocus,
    });
    gift.current = g;
    show.current = s;
    let frame = 0;
    const fit = () => {
      setBox(giftRect(el.clientWidth, el.clientHeight));
      g.resize();
      // After React has moved the print
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => requestAnimationFrame(() => s.resize()));
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') s.focus(null); };
    window.addEventListener('keydown', escape);
    return () => {
      watch.disconnect();
      window.removeEventListener('keydown', escape);
      cancelAnimationFrame(frame);
      g.destroy();
      s.destroy();
      audio.current?.close();
      audio.current = null;
    };
  }, [clips]);

  // The show starts by itself once she has read the message
  useEffect(() => {
    if (phase !== 'open' || !clips.length) return;
    const t = setTimeout(() => show.current?.start(audio.current?.state === 'running' ? audio.current : null), READING);
    return () => clearTimeout(t);
  }, [phase, clips]);

  /** Browsers only allow sound that begins with a touch, so opening the present is what unlocks the music. */
  const unlock = () => {
    try {
      audio.current ??= new AudioContext();
      if (audio.current.state !== 'running' && !document.hidden) audio.current.resume().catch(() => {});
    } catch {
      /* The show runs silently */
    }
  };

  const open = phase === 'open';
  const night = stage !== 'off';
  const gallery = stage === 'gallery';

  return (
    <div
      ref={root}
      onPointerUp={unlock}
      onClick={unlock}
      className={`${caveat.className} fixed inset-0 z-40 overflow-hidden bg-white select-none text-[#5b3526]`}
    >
      <div className="transition-opacity duration-500" style={{ opacity: ready ? 1 : 0 }}>
        {/* Tap the sky to scatter the lights */}
        <canvas ref={sky} aria-hidden onPointerDown={(e) => show.current?.poke(e.clientX, e.clientY)} className="absolute inset-0 h-full w-full" />

        {/* The print sits under the paper the whole time, and ends up on top of the tree */}
        <figure
          ref={figure}
          aria-hidden={!open}
          onClick={() => show.current?.focus('print')}
          className="absolute m-0 bg-[#fffdf9] transition-[transform,box-shadow] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            left: box.x,
            top: box.y,
            width: box.w,
            height: box.h,
            padding: box.w * 0.05,
            cursor: gallery ? 'pointer' : undefined,
            transform: open ? 'rotate(-2deg) scale(1.03)' : 'none',
            boxShadow: open
              ? '0 2px 4px rgba(80,40,25,0.12), 0 30px 60px -12px rgba(80,40,25,0.38)'
              : '0 2px 3px rgba(80,40,25,0.18), 0 16px 30px -10px rgba(80,40,25,0.36)',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Adela and Bryan in front of a Christmas tree" draggable={false} className="block w-full object-cover" style={{ height: box.w * 0.98, objectPosition: '50% 0%' }} />
          <figcaption className="text-center leading-none" style={{ paddingTop: box.w * 0.032 }}>
            <Written show={open} delay={0.5} duration={1.5} size={box.w * 0.105} bold>merry christmas adela!</Written>
            <Written show={open} delay={2.1} duration={0.7} size={box.w * 0.075}>love, bryan</Written>
          </figcaption>
        </figure>

        <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" style={{ touchAction: 'none', pointerEvents: open ? 'none' : 'auto' }} />
        <canvas ref={lights} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />

        {clips.map((clip, i) => (
          <button
            key={clip.image}
            ref={(el) => { cards.current[i] = el; }}
            type="button"
            tabIndex={gallery ? 0 : -1}
            aria-label={`${clip.video ? 'video' : 'photo'} ${i + 1}${focus === i ? ', close' : ''}`}
            onClick={() => show.current?.focus(i)}
            className="absolute left-0 top-0 block outline-offset-8"
            style={{ visibility: 'hidden' }}
          >
            <canvas aria-hidden className="absolute" style={{ left: -26, top: -26 }} />
            {/* The still sits behind the video, which Safari can leave blank for a moment */}
            <span data-view className="relative block overflow-hidden bg-[#17171a] bg-cover bg-center" style={{ backgroundImage: `url("${clip.image}")` }}>
              {clip.video ? (
                <video src={phase === 'tied' ? undefined : clip.video} poster={clip.image} muted loop playsInline preload="metadata" className="h-full w-full object-cover" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={clip.image} alt="" draggable={false} className="h-full w-full object-cover" />
              )}
              <span data-shade className="absolute inset-0 bg-[#08090b] transition-opacity duration-500" />
            </span>
          </button>
        ))}

        <button
          ref={dino}
          type="button"
          aria-label="make the dinosaur jump"
          tabIndex={gallery ? 0 : -1}
          onClick={() => show.current?.jump()}
          className="absolute left-0 top-0 block"
          style={{ visibility: 'hidden', zIndex: 13, transformOrigin: '0 0' }}
        >
          <canvas aria-hidden className="block h-full w-full" />
        </button>

        {/* Dims everything behind the one she picked */}
        <button
          type="button"
          aria-label="close"
          tabIndex={-1}
          onClick={() => show.current?.focus(null)}
          className="absolute inset-0 bg-black transition-opacity duration-300"
          style={{ zIndex: 20, opacity: focus === null ? 0 : 0.72, pointerEvents: focus === null ? 'none' : 'auto' }}
        />

        {!open && (
          <button
            key={phase}
            type="button"
            onClick={() => gift.current?.advance()}
            className="hint absolute left-1/2 min-h-11 -translate-x-1/2 whitespace-nowrap px-5 text-[24px] font-medium"
            style={{ top: box.y + box.h + 34 }}
          >
            {HINT[phase]}
          </button>
        )}

        {night && (
          <button
            type="button"
            aria-label={muted ? 'turn the music on' : 'turn the music off'}
            onClick={() => { setMuted(!muted); show.current?.mute(!muted); }}
            className="hint absolute right-2 top-2 flex h-11 w-11 items-center justify-center text-white/70 transition-colors hover:text-white"
            style={{ zIndex: 15 }}
          >
            {muted ? <VolumeX size={20} strokeWidth={1.75} /> : <Volume2 size={20} strokeWidth={1.75} />}
          </button>
        )}

        {gallery && (
            <div className="hint absolute bottom-3 flex -translate-x-1/2 flex-col items-center text-[#f3e6d2]" style={{ zIndex: 14, left: 'calc(50% - min(17vw, 110px))' }}>
              <span className="whitespace-nowrap text-[22px] font-bold leading-none">tap any of them</span>
              <button
                type="button"
                onClick={() => { show.current?.stop(); gift.current?.reset(); }}
                className="min-h-8 whitespace-nowrap px-3 text-[17px] font-medium underline decoration-1 underline-offset-4"
              >
                wrap it back up
              </button>
            </div>
        )}
      </div>
      <style>{`
        .hint { animation: hint-in 0.5s ease-out 0.15s both; }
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
