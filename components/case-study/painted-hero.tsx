'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { ProjectMetadata } from '@/content/projects';
import { painting, type ShowcaseItem } from '@/content/showcase';
import { getFlight, rememberOpened } from '@/lib/flight';
import HeroMedia from './hero-media';

/**
 * A project's opening screen: its painting hangs from the top like a framed canvas, a little crooked, and the work
 * itself rests across the lower edge. Coming from the homepage, both fly in (components/flight.tsx) and only the words
 * are left to appear; opened directly, the painting slides down from above.
 */
export default function PaintedHero({ item, project }: { item: ShowcaseItem; project: ProjectMetadata }) {
  const frame = useRef<HTMLDivElement>(null);
  const worker = useRef<Worker | null>(null);
  const [painted, setPainted] = useState<number | null>(null); // 0..1 while painting

  const [flown] = useState(() => getFlight()?.id === item.id);

  useLayoutEffect(() => () => rememberOpened(item.id, scrollY), [item.id]);

  useEffect(() => () => {
    worker.current?.terminate();
    worker.current = null;
  }, []);

  const repaint = () => {
    if (painted !== null) return;
    setPainted(0);
    const job = { scene: item.id, seed: 1 + Math.floor(Math.random() * 9999), live: true };
    if (worker.current) return worker.current.postMessage(job);

    const w = new Worker('/paint/painter.js');
    worker.current = w;
    const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 1000, className: 'hero-painting' });
    frame.current!.append(canvas);
    w.onmessage = ({ data }) => setPainted(data.done ? null : data.progress);
    w.onerror = () => { // back to the saved painting
      canvas.remove();
      worker.current = null;
      setPainted(null);
    };
    const offscreen = canvas.transferControlToOffscreen();
    w.postMessage({ ...job, canvas: offscreen }, [offscreen]);
  };

  return (
    <section className="hero" data-flown={flown || undefined}>
      <div className="hero-scene">
        <div ref={frame} className="hero-frame">
          {/* eslint-disable-next-line @next/next/no-img-element -- the same file as in the flight layer */}
          <img className="hero-painting" src={painting(item.id)} alt="" fetchPriority="high" />
        </div>
        <button type="button" onClick={repaint} aria-disabled={painted !== null} className="hero-repaint">
          <span aria-hidden style={{ transform: `scaleX(${painted ?? 0})` }} />
          <b>{painted === null ? 'Repaint' : 'Painting'}</b>
        </button>
      </div>
      <div className="hero-media"><HeroMedia media={item.media} title={project.title} /></div>
      <div className="hero-title">
        <h1 className="text-balance font-sans text-5xl font-[550] leading-[1.02] tracking-[-0.03em] md:text-7xl">{project.title}</h1>
        <p className="mx-auto mt-3 max-w-[38ch] text-balance font-sans text-lg leading-snug text-[#5d5b66] md:mt-4 md:text-2xl">{project.tagline}</p>
      </div>
    </section>
  );
}
