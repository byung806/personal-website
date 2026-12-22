'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type CSSProperties, type MouseEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { projects } from '@/content/projects';
import { dropImage, painting, showcase } from '@/content/showcase';
import { framePose } from '@/components/flight';
import Snowfall from '@/components/snow/snowfall';
import { BACK_MS, getFlight, setFlight, takeLastOpened } from '@/lib/flight';
import { repainted, repaintedDrop } from '@/lib/repaints';
import { startDrops, type Drops as Engine } from './engine';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const place = ({ desktop: [x, y, r], phone: [px, py, pr] }: (typeof showcase)[number]) =>
  ({ '--x': x, '--y': y, '--r': r, '--px': px, '--py': py, '--pr': pr }) as CSSProperties;

/** The homepage: every project in a water droplet. Real links and images underneath, drawn over in WebGL when it's fast. */
export default function Drops() {
  const router = useRouter();
  const stage = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const [live, setLive] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const from = useRef(-1); // the project whose page was just left
  const [arriving, setArriving] = useState(false);

  // Coming back from a project: its painting stays up (components/flight.tsx) until the water is ready to take it
  useLayoutEffect(() => {
    const last = takeLastOpened();
    from.current = showcase.findIndex((s) => s.id === last?.id);
    if (from.current < 0 || still()) return;
    setArriving(true);
    setFlight({ id: last!.id, way: 'back', scroll: last!.scroll });
  }, []);

  useEffect(() => {
    if (still()) return;
    const back = getFlight()?.way === 'back' ? from.current : -1;
    // Made here, not in JSX: stopping loses the canvas's context, and a remount needs a fresh one
    const canvas = document.createElement('canvas');
    canvas.className = 'drops-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    if (back >= 0) canvas.style.transition = 'none';
    stage.current!.prepend(canvas);
    const labels = Array.from(stage.current!.querySelectorAll<HTMLElement>('[data-label]'));
    const off = () => {
      engine.current?.stop();
      engine.current = null;
      if (canvas.parentElement === stage.current) canvas.remove();
      labels.forEach((l) => { l.style.transform = ''; });
      setLive(false);
      setArriving(false);
      if (getFlight()?.way === 'back') setFlight(null);
    };
    const onReady = () => {
      setLive(true);
      setTimeout(() => setArriving(false), back < 0 ? 0 : BACK_MS * 0.6);
      const drops = engine.current;
      const flight = getFlight();
      if (!drops || flight?.way !== 'back') return;
      const target = drops.spot(back);
      if (target.y + target.r > innerHeight || target.y - target.r < 0) scrollBy({ top: target.y - innerHeight / 2, behavior: 'instant' });
      drops.close();
      setFlight({ ...flight, drop: drops.spot(back) });
    };
    const pose = () => {
      const rest = framePose();
      return { ...rest, y: rest.y - Math.min(getFlight()?.scroll ?? 0, rest.y + rest.height / 2 + 20) };
    };
    engine.current = startDrops(canvas, labels, showcase, { from: back, pose, onReady, onSlow: off });
    if (!engine.current) off();
    return off;
  }, []);

  // The plain images show repainted projects too
  useEffect(() => {
    repainted().forEach(async (id) => {
      const drop = await repaintedDrop(id);
      const img = stage.current?.querySelector<HTMLImageElement>(`[href="/p/${id}"] img`);
      if (drop && img) img.src = drop.toDataURL('image/webp', 0.85);
    });
  }, []);

  const open = async (e: MouseEvent, i: number) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button || still()) return;
    e.preventDefault();
    if (leaving) return;
    const { id } = showcase[i];
    const box = e.currentTarget.getBoundingClientRect();
    setLeaving(true);
    const loaded = await Promise.race([engine.current?.prepare(i), new Promise((r) => setTimeout(r, 700))]);
    const drops = loaded ? engine.current : null;
    if (drops) {
      engine.current = null; // the flight layer takes it from here
      setFlight({ id, way: 'out', water: { drops, index: i }, drop: drops.spot(i) });
    } else {
      setFlight({ id, way: 'out', from: { x: box.x, y: box.y, width: box.width, height: box.height, radius: box.width / 2 }, drop: { x: box.x + box.width / 2, y: box.y + box.height / 2, r: box.width / 2 } });
    }
    setTimeout(() => router.push(`/p/${id}`), 480);
  };

  const warm = (i: number) => {
    const { id, media } = showcase[i];
    router.prefetch(`/p/${id}`);
    engine.current?.prepare(i);
    new Image().src = painting(id);
    if (media.kind !== 'chat') new Image().src = media.kind === 'video' ? `${media.src}.jpg` : media.src;
  };

  return (
    <div ref={stage} className="drops" data-live={live || undefined} data-leaving={leaving || undefined} data-arriving={arriving || undefined}>
      {showcase.map((item, i) => (
        <Link
          key={item.id}
          href={`/p/${item.id}`}
          className="drop"
          data-ledge="round"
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
      <Snowfall rootId="home" leaving={leaving} />
    </div>
  );
}
