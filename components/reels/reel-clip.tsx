'use client';

import { useRef, useState } from 'react';

/** A whole reel. It's a still until it's pressed, then it plays with its sound and stops any other one. */
export function Reel({ name, title }: { /** File name in /p/reels, for the mp4 and its still. */ name: string; title: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const [playing, setPlaying] = useState(false);

  const toggle = () => {
    const el = video.current!;
    if (!el.paused) return el.pause();
    document.querySelectorAll<HTMLVideoElement>('.reel video').forEach((other) => other !== el && other.pause());
    el.play().catch(() => {});
  };

  return (
    <figure className="reel">
      <button type="button" onClick={toggle} aria-label={`${playing ? 'Pause' : 'Play'} ${title}`} data-playing={playing || undefined}>
        <video
          ref={video} src={`/p/reels/${name}.mp4`} poster={`/p/reels/${name}.jpg`} playsInline preload="none"
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={(e) => e.currentTarget.load()}
          onTimeUpdate={(e) => { bar.current!.style.transform = `scaleX(${e.currentTarget.currentTime / e.currentTarget.duration || 0})`; }}
        />
        <svg viewBox="0 0 24 24" aria-hidden><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11.2-6.8a1 1 0 0 0 0-1.72L9.5 4.34A1 1 0 0 0 8 5.2Z" /></svg>
        <span ref={bar} className="reel-bar" />
      </button>
      <figcaption>{title}</figcaption>
    </figure>
  );
}
