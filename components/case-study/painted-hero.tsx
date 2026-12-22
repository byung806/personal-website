'use client';

import { type CSSProperties, useEffect, useRef, useState } from 'react';

import type { ProjectMetadata } from '@/content/projects';
import { painting, type ShowcaseItem } from '@/content/showcase';
import { landed, rememberOpened } from '@/lib/swell';

function HeroMedia({ media, title }: { media: ShowcaseItem['media']; title: string }) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = video.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) el.play().catch(() => {});
      else el.pause();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (media.kind === 'chat') {
    return (
      <div className="hero-chat">
        <h2>Minion</h2>
        <p className="me">remind me to switch the laundry in 40 min</p>
        <p>ok, 3:10</p>
        <p>also your haircut got moved to thursday at 3:30. want me to change your calendar?</p>
        <p className="me">yes</p>
      </div>
    );
  }
  const style = { '--ratio': media.ratio, maxWidth: media.kind === 'image' ? media.max : undefined } as CSSProperties;
  if (media.kind === 'video') {
    return <video ref={video} className="hero-video" style={style} src={`${media.src}.mp4`} poster={`${media.src}.jpg`} muted loop playsInline preload="metadata" aria-label={title} />;
  }
  // eslint-disable-next-line @next/next/no-img-element -- already sized for this spot
  return <img className={media.print ? 'hero-print' : 'hero-cutout'} style={style} src={media.src} alt={title} />;
}

/**
 * A project's opening screen. It starts as the full-screen painting the droplet opened into, then a white page slides
 * up over it and the work itself comes to rest across the edge.
 */
export default function PaintedHero({ item, project }: { item: ShowcaseItem; project: ProjectMetadata }) {
  const frame = useRef<HTMLDivElement>(null);
  const saved = useRef<HTMLImageElement>(null);
  const worker = useRef<Worker | null>(null);
  const [painted, setPainted] = useState<number | null>(null); // 0..1 while painting

  useEffect(() => {
    rememberOpened(item.id);
    const img = saved.current!;
    img.decode().catch(() => {}).then(() => requestAnimationFrame(landed));
    return () => {
      worker.current?.terminate();
      worker.current = null;
    };
  }, [item.id]);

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
    <section className="hero">
      <div className="hero-scene">
        <div ref={frame} className="hero-frame">
          {/* eslint-disable-next-line @next/next/no-img-element -- must be the same file the droplet opened into */}
          <img ref={saved} className="hero-painting" src={painting(item.id)} alt="" fetchPriority="high" />
        </div>
        <div aria-hidden className="hero-page" />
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
