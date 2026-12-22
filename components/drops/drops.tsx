'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type CSSProperties, type MouseEvent, useEffect, useRef, useState } from 'react';

import { projects } from '@/content/projects';
import { dropImage, painting, showcase } from '@/content/showcase';
import { landed, swell, takeLastOpened } from '@/lib/swell';
import { startDrops, type Drops as Engine } from './engine';

const place = ({ desktop: [x, y, r], phone: [px, py, pr] }: (typeof showcase)[number]) =>
  ({ '--x': x, '--y': y, '--r': r, '--px': px, '--py': py, '--pr': pr }) as CSSProperties;

/** The homepage: every project in a water droplet. Real links and images underneath, drawn over in WebGL when it's fast. */
export default function Drops() {
  const router = useRouter();
  const stage = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const [live, setLive] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    landed();
    const from = showcase.findIndex((s) => s.id === takeLastOpened());
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Made here, not in JSX: stopping loses the canvas's context, and a remount needs a fresh one
    const canvas = document.createElement('canvas');
    canvas.className = 'drops-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    stage.current!.prepend(canvas);
    const labels = Array.from(stage.current!.querySelectorAll<HTMLElement>('[data-label]'));
    const off = () => {
      engine.current?.stop();
      engine.current = null;
      canvas.remove();
      labels.forEach((l) => { l.style.transform = ''; });
      setLive(false);
    };
    engine.current = startDrops(canvas, labels, showcase, { from, onReady: () => setLive(true), onSlow: off });
    return off;
  }, []);

  const open = (e: MouseEvent, i: number) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (leaving) return;
    setLeaving(true);
    engine.current?.open(i);
    const { id } = showcase[i];
    swell(id, engine.current ? 420 : 0).then(() => router.push(`/p/${id}`));
  };

  const warm = (i: number) => {
    router.prefetch(`/p/${showcase[i].id}`);
    new Image().src = painting(showcase[i].id);
  };

  return (
    <div ref={stage} className="drops" data-live={live || undefined} data-leaving={leaving || undefined}>
      {showcase.map((item, i) => (
        <Link
          key={item.id}
          href={`/p/${item.id}`}
          className="drop"
          style={place(item)}
          onClick={(e) => open(e, i)}
          onPointerEnter={() => warm(i)}
          onPointerDown={() => engine.current?.press(i)}
          onPointerUp={() => engine.current?.press(-1)}
          onPointerLeave={() => engine.current?.press(-1)}
          onFocus={(e) => { warm(i); if (e.currentTarget.matches(':focus-visible')) engine.current?.hover(i); }}
          onBlur={() => engine.current?.hover(-1)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- the WebGL drops load the same file */}
          <img src={dropImage(item.id)} alt="" draggable={false} />
          <span data-label>{projects[item.id].title}</span>
        </Link>
      ))}
    </div>
  );
}
