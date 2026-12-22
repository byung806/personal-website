'use client';

import { useEffect, useRef, useState } from 'react';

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
        <p className="me">remind me to switch the laundry in 40 min</p>
        <p>ok, 3:10</p>
        <p>also your haircut got moved to thursday at 3:30. want me to change your calendar?</p>
        <p className="me">yes</p>
      </div>
    );
  }
  const style = { width: media.width, aspectRatio: media.ratio };
  if (media.kind === 'video') {
    return <video ref={video} className="hero-video" style={style} src={`${media.src}.mp4`} poster={`${media.src}.jpg`} muted loop playsInline preload="metadata" aria-label={title} />;
  }
  // eslint-disable-next-line @next/next/no-img-element -- already sized for this spot
  return <img className={media.print ? 'hero-print' : 'hero-cutout'} style={style} src={media.src} alt={title} />;
}

/** A project's opening screen: its painting, the work itself in front, and a button that paints the landscape again. */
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
      <div ref={frame} className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- must be the same file the droplet opened into */}
        <img ref={saved} className="hero-painting" src={painting(item.id)} alt="" fetchPriority="high" />
      </div>
      <div className="hero-media"><HeroMedia media={item.media} title={project.title} /></div>
      <div className="hero-foot">
        <div>
          <h1 className="font-sans text-4xl font-[550] leading-[1.05] tracking-tight md:text-6xl">{project.title}</h1>
          <p className="mt-2 max-w-[44ch] text-balance font-sans text-lg leading-snug md:mt-3 md:text-xl">{project.tagline}</p>
        </div>
        <button type="button" onClick={repaint} aria-disabled={painted !== null} className="hero-repaint">
          <span aria-hidden style={{ transform: `scaleX(${painted ?? 0})` }} />
          <b>{painted === null ? 'Repaint' : 'Painting'}</b>
        </button>
      </div>
    </section>
  );
}
