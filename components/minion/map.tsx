'use client';

import { useEffect, useRef, useState } from 'react';

/** What each part of Minion does. `at` is when it's busy in the recording, in seconds, and `x` where to look on a phone, 0 to 1. */
const PARTS: { name: string; text: string; x: number; at: [number, number][] }[] = [
  { name: 'Texts and watchers', x: 0, at: [[2, 4.5], [16.5, 19.1]],
    text: 'Everything starts with a text from me, or with something a watcher noticed, like a new email. It waits in a queue that’s saved, so a restart doesn’t lose it.' },
  { name: 'Chat worker and workflows', x: 0.35, at: [[4.5, 5.9], [19.1, 20.4]],
    text: 'My texts go to a chat worker. Routine jobs, like sorting new email every two hours, run as workflows with set steps.' },
  { name: 'Model', x: 0.72, at: [[5.9, 7.1], [8.7, 9.7], [12.3, 13.3], [20.4, 21.1], [22.7, 23.6], [25.1, 25.9]],
    text: 'The model reads what came in and picks a tool. Then it looks at what came back and picks again, until it’s done.' },
  { name: 'Tools', x: 0.72, at: [[7.1, 8.7], [9.7, 12.3], [21.1, 22.7]],
    text: 'It can use a real browser, search the web, and read my Gmail, calendar and Notion. It has its own memory too.' },
  { name: 'Goals', x: 0.72, at: [[23.6, 25.1]],
    text: 'Texts, emails and reminders about the same thing are kept together. Each goal has its own color on the map.' },
  { name: 'Reply', x: 1, at: [[13.3, 16.5], [25.9, 29.3]],
    text: 'Last, it texts me. Most of the email it reads never gets this far.' },
];

/** A recording of Minion's own dashboard, with the part that's busy picked out below it. */
export default function Map() {
  const video = useRef<HTMLVideoElement>(null);
  const [part, setPart] = useState(0);

  useEffect(() => {
    const el = video.current!;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.controls = true; return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) el.play().catch(() => {});
      else el.pause();
    }, { threshold: 0.3 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const follow = () => {
    const now = video.current!.currentTime;
    const busy = PARTS.findIndex((p) => p.at.some(([from, to]) => now >= from && now < to));
    setPart(Math.max(0, busy));
  };

  return (
    <div className="map">
      <div className="map-view" style={{ '--x': PARTS[part].x } as React.CSSProperties}>
        <video
          ref={video} src="/p/minion/map.mp4" poster="/p/minion/map.jpg" muted loop playsInline preload="none" onTimeUpdate={follow}
          aria-label="Minion's dashboard. A text asking it to check in for a flight, and then an email about a final, move from block to block until each one ends in a reply."
        />
      </div>
      <dl>
        {PARTS.map(({ name, text, at }, i) => (
          <div key={name} data-busy={i === part || undefined}>
            <dt><button type="button" onClick={() => { video.current!.currentTime = at[0][0] + 0.05; setPart(i); }}>{name}</button></dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
