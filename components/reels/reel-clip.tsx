'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

interface ReelClipProps {
  /** File name in /p/reels, shared by the mp4 and its poster jpg. */
  name: string;
  title: string;
  note?: string;
  url: string;
}

/** A muted vertical excerpt that plays while it is on screen. */
export function ReelClip({ name, title, note, url }: ReelClipProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stoppedByViewer = useRef(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    stoppedByViewer.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) video.pause();
      else if (!stoppedByViewer.current) video.play().catch(() => {});
    }, { threshold: 0.35 });
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    stoppedByViewer.current = !video.paused;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  };

  return (
    <figure>
      <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-black">
        <video
          ref={videoRef}
          src={`/p/reels/${name}.mp4`}
          poster={`/p/reels/${name}.jpg`}
          aria-label={`Silent clip from ${title}`}
          className="absolute inset-0 h-full w-full object-cover"
          muted
          loop
          playsInline
          preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
        <button
          type="button"
          onClick={toggle}
          aria-label={`${playing ? 'Pause' : 'Play'} ${title}`}
          className="absolute bottom-2 right-2 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70"
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
      </div>
      <figcaption className="mt-4 text-sm leading-relaxed text-[rgb(90,96,112)] dark:text-gray-400">
        <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-[rgb(18,18,19)] underline underline-offset-4 dark:text-gray-200">
          {title}
        </a>
        {note && <span className="block">{note}</span>}
      </figcaption>
    </figure>
  );
}

export function ReelRow({ children }: { children: React.ReactNode }) {
  return <div className="my-14 grid max-w-[760px] gap-x-6 gap-y-10 sm:grid-cols-2 md:my-16">{children}</div>;
}
