'use client';

import { type CSSProperties, useEffect, useRef } from 'react';

import Trip from '@/components/minion/trip';
import type { ShowcaseItem } from '@/content/showcase';
import { afterFlight } from '@/lib/flight';

/** The project itself: a screenshot, a silent clip, or Minion's texts. `still` is the copy that flies between pages. */
export default function HeroMedia({ media, title, still }: { media: ShowcaseItem['media']; title: string; still?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = video.current;
    if (!el || still || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) el.play().catch(() => {});
      else el.pause();
    });
    const cancel = afterFlight(() => observer.observe(el));
    return () => { cancel(); observer.disconnect(); };
  }, [still]);

  if (media.kind === 'trip') return <Trip still={still} />;
  const style = { '--ratio': media.ratio, maxWidth: media.kind === 'image' && media.max ? `min(${media.max}px, 62vw)` : undefined } as CSSProperties;
  if (media.kind === 'video') {
    return <div className="hero-card hero-video" style={style}><video ref={video} src={still ? undefined : `${media.src}.mp4#t=${media.from}`} poster={`${media.src}.jpg`} muted loop playsInline preload="metadata" aria-label={title || undefined} /></div>;
  }
  /* eslint-disable @next/next/no-img-element -- already sized for this spot */
  if (media.print) return <div className="hero-card hero-print" style={style}><img src={media.src} alt={title} /></div>;
  return <img className="hero-cutout" style={style} src={media.src} alt={title} />;
}
