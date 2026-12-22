'use client';

import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react';

import type { ProjectMetadata } from '@/content/projects';
import { cutout, type ShowcaseItem } from '@/content/showcase';
import { getFlight, rememberOpened } from '@/lib/flight';
import { keepRepaint, repaintOf } from '@/lib/repaints';
import HeroMedia from './hero-media';
import Painting from './painting';

/**
 * A project's opening screen: its painting hangs from the top like a framed canvas, a little crooked, and the work
 * itself rests across the lower edge. Coming from the homepage, both fly in (components/flight.tsx) and only the words
 * are left to appear; opened directly, it is all just there.
 */
export default function PaintedHero({ item, project }: { item: ShowcaseItem; project: ProjectMetadata }) {
  const frame = useRef<HTMLDivElement>(null);
  const worker = useRef<Worker | null>(null);
  const [painted, setPainted] = useState<number | null>(null); // 0..1 while painting

  const [used, setUsed] = useState(false);
  const [flown] = useState(() => getFlight()?.id === item.id);

  const canvas = useRef<HTMLCanvasElement | null>(null); // the repaint, once there is one

  // On the way out: whatever is on the canvas is what every other page shows from now on
  useLayoutEffect(() => {
    const el = frame.current!;
    return () => {
      rememberOpened(item.id, scrollY);
      if (canvas.current) keepRepaint(item.id, el);
      worker.current?.terminate();
      worker.current = canvas.current = null;
    };
  }, [item.id]);

  const repaint = async () => {
    if (painted !== null) return;
    setPainted(0);
    setUsed(true);
    const job = { scene: item.id, seed: 1 + Math.floor(Math.random() * 9999), live: true };
    if (worker.current) return worker.current.postMessage(job);

    new Image().src = cutout(item.id); // the homepage will need it
    const w = new Worker('/paint/painter.js');
    worker.current = w;
    const before = repaintOf(item.id);
    const over = before && await createImageBitmap(before);
    if (worker.current !== w) return; // left already
    const el = Object.assign(document.createElement('canvas'), { width: 1600, height: 1000, className: 'hero-painting' });
    w.onmessage = ({ data }) => {
      if (!canvas.current) { // the first strokes are on it
        canvas.current = el;
        frame.current!.append(el);
      }
      setPainted(data.done ? null : data.progress);
    };
    w.onerror = () => { // back to the painting underneath
      el.remove();
      worker.current = canvas.current = null;
      setPainted(null);
    };
    const offscreen = el.transferControlToOffscreen();
    w.postMessage({ ...job, canvas: offscreen, over }, over ? [offscreen, over] : [offscreen]);
  };

  return (
    <section className="hero" data-flown={flown || undefined}>
      <div className="hero-scene">
        <div className="hero-shadow" />
        <div ref={frame} className="hero-frame">
          <Painting id={item.id} />
        </div>
      </div>
      <div className="hero-media"><HeroMedia media={item.media} title={project.title} /></div>
      <div className="hero-title">
        <h1 className="text-balance font-sans text-5xl font-[550] leading-[1.02] tracking-[-0.03em] md:text-7xl">{project.title}</h1>
        <p className="mx-auto mt-3 max-w-[38ch] text-balance font-sans text-lg leading-snug text-[#5d5b66] md:mt-4 md:text-2xl">{project.tagline}</p>
      </div>
      <div className="hero-label">
        <button type="button" onClick={repaint} aria-disabled={painted !== null} data-used={used || undefined} style={{ '--paint': item.color, '--done': painted ?? 1 } as CSSProperties}>
          {/* Both are brushed on, a few bristles each: an arrow up to the painting, and a line under the word */}
          <svg className="hero-arrow short" viewBox="0 0 64 56" aria-hidden>
            <path pathLength="1" d="M61 48.5C35 51 13.5 38 12.5 8" strokeWidth="3.6" />
            <path pathLength="1" d="M59 51.6C33 53.4 11 40 9.8 13" strokeWidth="1.5" opacity=".7" />
            <path pathLength="1" d="M57 45.4C37 47 17 35.5 15.6 14" strokeWidth="1.3" opacity=".75" />
            <path pathLength="1" className="tip" d="M2.5 19.5C6.5 15.5 10 11 12.4 5.5C15.5 10.5 19.5 14.5 24.5 17.5" strokeWidth="3.6" />
            <path pathLength="1" className="tip" d="M5 21.5C8.5 18 11 14.5 12.8 10.5C15.5 14 19 17.5 23 20" strokeWidth="1.3" opacity=".7" />
          </svg>
          <svg className="hero-arrow long" viewBox="0 0 50 102" aria-hidden>
            <path pathLength="1" d="M3 95C27 97 42 70 36 8" strokeWidth="3.4" />
            <path pathLength="1" d="M5 98C31 99 46 70 39 14" strokeWidth="1.4" opacity=".7" />
            <path pathLength="1" d="M7 91.5C26 91 37 66 33 15" strokeWidth="1.2" opacity=".75" />
            <path pathLength="1" className="tip" d="M25.5 20.500C30 16 33.5 11 35.6 5C39 10 43 14 48 17" strokeWidth="3.4" />
            <path pathLength="1" className="tip" d="M28 22.500C31.5 19 34 15 36 10.500C39 14 42.5 17 46.5 19.5" strokeWidth="1.2" opacity=".7" />
          </svg>
          {painted === null ? 'Repaint' : 'Painting'}
          <svg className="hero-stroke" viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden>
            <path d="M2 4.2C22 2.4 54 3.4 82 2.6S108 2 113 2.4" strokeWidth="2.2" opacity=".8" />
            <path d="M1 6C30 4.6 60 5.8 90 4.8S112 4.6 118 4.4" strokeWidth="2.8" />
            <path d="M3 8C26 7 58 8.2 86 7S108 6.8 115 6.8" strokeWidth="2.4" opacity=".9" />
            <path d="M6 9.9C34 9 52 10.2 78 9.2S96 9 104 8.8" strokeWidth="1.5" opacity=".65" />
          </svg>
        </button>
        <p>Procedurally generated,<br />so no two are alike.</p>
      </div>
    </section>
  );
}
