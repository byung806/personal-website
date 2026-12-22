'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef } from 'react';

import HeroMedia from '@/components/case-study/hero-media';
import { BACK_MS, EASE, getFlight, OUT_MS, type Pose, setFlight, useFlight } from '@/lib/flight';
import { painting, showcase } from '@/content/showcase';

const easing = `cubic-bezier(${EASE.join()})`;

/** Where a project's framed painting rests on its page, measured on the copy in the flight layer. */
export function framePose(): Pose {
  const frame = document.querySelector<HTMLElement>('.flight .hero-frame')!;
  const { transform, borderTopWidth } = getComputedStyle(frame);
  const { a, b } = new DOMMatrix(transform);
  return {
    x: frame.offsetLeft + frame.offsetWidth / 2, y: frame.offsetTop + frame.offsetHeight / 2,
    width: frame.offsetWidth, height: frame.offsetHeight, angle: Math.atan2(b, a), border: parseFloat(borderTopWidth),
  };
}

/** How wide a picture that takes up `share` of a droplet looks through its lens (see shader.ts). */
function widthInDrop(share: number, r: number) {
  let q = share / 2 / 0.74;
  for (let i = 0; i < 4; i++) q = share / 2 / (0.74 + 0.3 * q * q);
  return q * 4 * r;
}

/**
 * The layer that carries a project between pages. It holds a copy of the top of the project's page, so the painting
 * and the picture end up exactly where the page has them, and the two can be swapped without anything moving.
 */
export default function FlightLayer() {
  const flight = useFlight();
  const pathname = usePathname();
  const layer = useRef<HTMLDivElement>(null);
  const item = flight && showcase.find((s) => s.id === flight.id)!;

  useLayoutEffect(() => {
    if (!flight) return;
    const el = layer.current!;
    const frame = el.querySelector<HTMLElement>('.hero-frame')!;
    const media = el.querySelector<HTMLElement>('.hero-media > *')!;
    const { way, water, from, drop, scroll = 0 } = flight;
    const duration = way === 'out' ? OUT_MS : BACK_MS;

    const rest = media.getBoundingClientRect();
    const share = showcase.find((s) => s.id === flight.id)!.media.share;
    const inDrop = drop && `translate(${drop.x - rest.x - rest.width / 2}px, ${drop.y - rest.y - rest.height / 2}px) scale(${widthInDrop(share, drop.r) / rest.width})`;

    if (way === 'back') {
      // Wait at the project's place, then drop into the water once it's ready
      const lift = -Math.min(scroll, frame.offsetTop + frame.offsetHeight + 20);
      if (!drop) {
        for (const e of [frame.parentElement!, media.parentElement!]) e.style.transform = `translateY(${lift}px)`;
        return;
      }
      media.animate([{ transform: `translateY(${lift}px)` }, { transform: inDrop! }], { duration, easing, fill: 'forwards' });
      media.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, delay: duration - 110, fill: 'forwards' })
        .finished.then(() => getFlight() === flight && setFlight(null), () => {});
      return;
    }

    if (water) {
      el.prepend(water.drops.canvas);
      water.drops.open(water.index, framePose());
    } else if (from) {
      const pose = framePose();
      const px = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, `${v}px`]));
      frame.animate([
        { ...px({ left: from.x, top: from.y, width: from.width, height: from.height, borderWidth: 0, borderRadius: from.radius }), transform: 'none' },
        { ...px({ left: pose.x - pose.width / 2, top: pose.y - pose.height / 2, width: pose.width, height: pose.height, borderWidth: pose.border, borderRadius: 0 }), transform: `rotate(${pose.angle}rad)` },
      ], { duration: duration * 0.9, easing });
    }
    if (inDrop) {
      media.animate([{ transform: inDrop }, { transform: 'none' }], { duration, easing, fill: 'backwards' });
      if (water) media.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 60 }); // over the one in the droplet, which then goes
    } else {
      media.animate([{ transform: 'translateY(110vh)' }, { transform: 'none' }], { duration: duration * 0.75, delay: duration * 0.35, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' });
    }
  }, [flight]);

  // Land once everything has settled and the page underneath is there
  const there = flight?.way === 'out' && pathname === `/p/${flight.id}`;
  const started = useRef(0);
  useEffect(() => { started.current = performance.now(); }, [flight]);
  useEffect(() => {
    if (!flight || flight.way !== 'out') return;
    const end = () => { if (getFlight() === flight) setFlight(null); };
    if (!there) {
      const lost = setTimeout(end, 8000); // the page never came
      return () => clearTimeout(lost);
    }
    const fade = () => { // the page has the same picture underneath; this only hides that the browser scales it a little sharper
      if (!flight.water) return end();
      flight.water.drops.canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.then(end, () => {});
    };
    const settled = setTimeout(fade, Math.max(150, OUT_MS + 260 - (performance.now() - started.current)));
    addEventListener('wheel', end, { passive: true });
    addEventListener('touchmove', end, { passive: true });
    return () => {
      clearTimeout(settled);
      removeEventListener('wheel', end);
      removeEventListener('touchmove', end);
    };
  }, [flight, there]);

  return (
    <div ref={layer} aria-hidden className="flight" data-way={flight?.way} data-water={flight?.water || (flight?.way === 'back' && flight.drop) ? '' : undefined}>
      {item && (
        <div className="hero" key={flight.id + flight.way}>
          <div className="hero-scene">
            <div className="hero-frame">
              {/* eslint-disable-next-line @next/next/no-img-element -- the same file as the page's */}
              <img className="hero-painting" src={painting(item.id)} alt="" decoding="sync" />
            </div>
          </div>
          <div className="hero-media"><HeroMedia media={item.media} title="" still /></div>
        </div>
      )}
    </div>
  );
}
