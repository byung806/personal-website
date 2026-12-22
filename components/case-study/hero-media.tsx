'use client';

import { type CSSProperties, useEffect, useRef } from 'react';

import type { ShowcaseItem } from '@/content/showcase';
import { afterFlight } from '@/lib/flight';

/** The project itself: a screenshot, a silent clip, or Minion's chat. `still` is the copy that flies between pages. */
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
    return <video ref={video} className="hero-video" style={style} src={still ? undefined : `${media.src}.mp4#t=${media.from}`} poster={`${media.src}.jpg`} muted loop playsInline preload="metadata" aria-label={title || undefined} />;
  }
  // eslint-disable-next-line @next/next/no-img-element -- already sized for this spot
  return <img className={media.print ? 'hero-print' : 'hero-cutout'} style={style} src={media.src} alt={title} />;
}
