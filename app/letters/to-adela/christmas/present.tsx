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

/** Long enough to see who is inside before he gets going. */
const PAUSE = 700;

export default function Present({ photo, film, clips }: { photo: string; film?: string; clips: Clip[] }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const trimmings = useRef<HTMLDivElement>(null);
  const letter = useRef<HTMLElement>(null);
  const dino = useRef<HTMLButtonElement>(null);
  const boxBack = useRef<HTMLCanvasElement>(null);
  const boxFront = useRef<HTMLCanvasElement>(null);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const gift = useRef<Gift | null>(null);
  const show = useRef<Show | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const [phase, setPhase] = useState<Phase>('tied');
  const [stage, setStage] = useState<Stage>('off');
  const [focus, setFocus] = useState<Focus>(null);
  /** Where saving the video has got to. A phone may need a second touch, with the file at hand. */
  const [saving, setSaving] = useState<'idle' | 'busy' | 'failed' | File>('idle');
  const [read, setRead] = useState(false);
  const [muted, setMuted] = useState(false);
  const [ready, setReady] = useState(false);
  const [box, setBox] = useState({ x: 0, y: 0, w: 0, h: 0 });

  useEffect(() => {
    const el = canvas.current!;
    const g = createGift(el, { font: caveat.style.fontFamily, onPhase: setPhase, onReady: () => setReady(true) });
    const s = createShow({
      screen: root.current!,
      world: world.current!,
      trimmings: trimmings.current!,
      letter: letter.current!,
      dino: dino.current!,
      box: [boxBack.current!, boxFront.current!],
      cards: cards.current.filter((c): c is HTMLButtonElement => !!c),
      shapes: clips.map((c) => c.shape),
      onStage: (st) => { setStage(st); if (st === 'off') setRead(false); },
      onFocus: (f) => { setFocus(f); if (f === 'letter') setRead(true); },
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

  // The show starts by itself once the dinosaur is out
  useEffect(() => {
    if (phase !== 'open') return;
    const t = setTimeout(() => show.current?.start(audio.current?.state === 'running' ? audio.current : null), PAUSE);
    return () => clearTimeout(t);
  }, [phase]);

  const save = async () => {
    if (saving === 'busy') return;
    let file = saving instanceof File ? saving : null;
    if (!file) {
      setSaving('busy');
      try {
        const r = await fetch(film!);
        if (!r.ok) throw new Error(r.statusText);
        file = new File([await r.blob()], 'merry christmas adela.mp4', { type: 'video/mp4' });
      } catch {
        setSaving('failed');
        return;
      }
    }
    // On a phone, the share sheet is the way into its photos. It only opens soon after a touch
    if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      const shared = await navigator.share({ files: [file] }).then(() => true, () => false);
      setSaving(shared ? 'idle' : file);
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    setSaving('idle');
  };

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
  const started = stage !== 'off';
  const gallery = stage === 'gallery';

  return (
    <div
      ref={root}
      onScroll={(e) => e.currentTarget.scrollTo(0, 0)}
      onPointerUp={unlock}
      onClick={unlock}
      className={`${caveat.className} fixed inset-0 z-40 overflow-hidden [overflow:clip] bg-white select-none text-[#5b3526]`}
    >
      <div className="transition-opacity duration-500" style={{ opacity: ready ? 1 : 0 }}>
        {/* The camera moves this about */}
        <div ref={world} className="absolute left-0 top-0 isolate h-0 w-0" style={{ transformOrigin: '0 0' }}>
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
              <canvas aria-hidden className="absolute" />
              {/* The still sits behind the video, which Safari can leave blank for a moment */}
              <span data-view className="relative block overflow-hidden bg-[#f3ebdf] bg-cover bg-center" style={{ backgroundImage: `url("${clip.image}")` }}>
                {clip.video ? (
                  <video src={phase === 'tied' ? undefined : clip.video} poster={clip.image} muted loop playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={clip.image} alt="" draggable={false} className="h-full w-full object-cover" />
                )}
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
            style={{ visibility: 'hidden', zIndex: 16, transformOrigin: '0 0' }}
          >
            <canvas aria-hidden className="block h-full w-full" />
          </button>

          <div ref={trimmings} aria-hidden />

          {/* The box he comes in: he stands between the two */}
          <canvas ref={boxBack} aria-hidden className="pointer-events-none absolute left-0 top-0" style={{ visibility: 'hidden', zIndex: 15, transformOrigin: '0 0' }} />
          <canvas ref={boxFront} aria-hidden className="pointer-events-none absolute left-0 top-0" style={{ visibility: 'hidden', zIndex: 17, transformOrigin: '0 0' }} />

          {/* Fades everything behind the one she picked */}
          <button
            type="button"
            aria-label="close"
            tabIndex={-1}
            onClick={() => show.current?.focus(null)}
            className="absolute bg-white transition-opacity duration-300"
            style={{ left: -9000, top: -12000, width: 18000, height: 18000, zIndex: 20, opacity: focus === null ? 0 : focus === 'letter' ? 0.7 : 0.88, pointerEvents: focus === null ? 'none' : 'auto' }}
          />
        </div>

        <figure
          ref={letter}
          aria-hidden={!read}
          onClick={() => show.current?.focus('letter')}
          className="absolute m-0 bg-[#fffdf9] transition-opacity duration-300"
          style={{
            left: box.x,
            top: box.y,
            width: box.w,
            height: box.h,
            padding: box.w * 0.05,
            visibility: 'hidden',
            opacity: typeof focus === 'number' ? 0 : 1,
            pointerEvents: typeof focus === 'number' ? 'none' : 'auto',
            zIndex: 16,
            cursor: 'pointer',
            boxShadow: '0 2px 4px rgba(80,40,25,0.12), 0 24px 50px -12px rgba(80,40,25,0.4)',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Adela and Bryan in front of a Christmas tree" draggable={false} className="block w-full object-cover" style={{ height: box.w * 0.98, objectPosition: '50% 0%' }} />
          <figcaption className="text-center leading-none" style={{ paddingTop: box.w * 0.032 }}>
            <Written show={read} delay={1} duration={1.5} size={box.w * 0.105} bold>merry christmas adela!</Written>
            <Written show={read} delay={2.6} duration={0.7} size={box.w * 0.075}>love, bryan</Written>
          </figcaption>
        </figure>

        <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" style={{ touchAction: 'none', pointerEvents: open ? 'none' : 'auto' }} />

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

        {gallery && (
          <div className="transition-opacity duration-300" style={{ opacity: focus === null ? 1 : 0, pointerEvents: focus === null ? 'auto' : 'none' }}>
            <p className="absolute bottom-[42px] left-[calc(50%-46px)] m-0 -translate-x-full whitespace-nowrap text-[22px] font-bold leading-none">tap any of them</p>
            <div className="absolute bottom-2 left-[calc(50%+46px)] flex flex-col items-start whitespace-nowrap text-[20px] font-medium leading-none">
              {film && (
                <button type="button" onClick={save} className="min-h-11">
                  {saving === 'idle' ? 'save as video' : saving === 'busy' ? 'saving...' : saving === 'failed' ? 'try saving again' : <b>tap to save it</b>}
                </button>
              )}
              <button type="button" onClick={() => show.current?.pack(() => gift.current?.close(() => show.current?.stop()))} className="min-h-11">
                wrap it back up
              </button>
            </div>
          </div>
        )}

        {focus === 'letter' && (
          <p className="hint pointer-events-none absolute inset-x-0 bottom-[5%] m-0 text-center text-[20px] font-medium" style={{ animationDelay: '4s', zIndex: 17 }}>
            tap to put it under the tree
          </p>
        )}

        {started && (
          <button
            type="button"
            aria-label={muted ? 'turn the music on' : 'turn the music off'}
            onClick={() => { setMuted(!muted); show.current?.mute(!muted); }}
            className="hint absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-[#fffdf9]/85 text-[#5b3526]"
            style={{ zIndex: 15 }}
          >
            {muted ? <VolumeX size={20} strokeWidth={1.75} /> : <Volume2 size={20} strokeWidth={1.75} />}
          </button>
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
