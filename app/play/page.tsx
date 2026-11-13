'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import SkyBanner from '@/components/launchpad/sky-banner';
import Launchpad from '@/components/launchpad/launchpad';
import { useFleet } from '@/components/launchpad/ships';
import Guestbook from '@/components/guestbook/guestbook';
import AsciiTree from '@/components/fun/ascii-tree';
import SectionTitle from '@/components/fun/section-title';
import { encodeRocket, PAINTS, type RocketDesign } from '@/lib/rocket';

const NAMES = ['rockets', 'letters', 'christmas', 'guestbook', 'launchpad'] as const;
const IDS = ['sky', 'letters', 'christmas', 'wall', 'launchpad'] as const;
const TITLE_SPACING = 'px-7 pt-14 md:px-10 md:pt-16';
const DOT_STYLES: CSSProperties[] = [
  { background: 'radial-gradient(circle at 28% 30%,#fff 0 1px,transparent 2px),radial-gradient(circle at 70% 62%,#f9c9e8 0 1px,transparent 2px),radial-gradient(circle at 50% 45%,#8668d7,#212157 72%)' },
  { background: 'repeating-linear-gradient(35deg,#f8f2e7 0 5px,#c44f54 5px 7px,#f8f2e7 7px 12px,#3f65ae 12px 14px)' },
  { background: 'repeating-linear-gradient(-45deg,#d82433 0 5px,#fff4df 5px 8px,#168344 8px 13px,#fff4df 13px 16px)' },
  { background: 'conic-gradient(#ed6645 0 25%,#f5d94d 25% 50%,#8fc7a5 50% 75%,#c583b8 75%)' },
  { background: 'radial-gradient(circle at 45% 32%,#fff1ad 0 12%,#ffaf48 30%,#e85a3e 65%,#612b5a 100%)' },
];

function Card({ id, active, children, className = '' }: { id: string; active: boolean; children: ReactNode; className?: string }) {
  const pitch = useMotionValue(0);
  const yaw = useMotionValue(0);
  const rotateX = useSpring(pitch, { stiffness: 95, damping: 24, mass: 0.75 });
  const rotateY = useSpring(yaw, { stiffness: 95, damping: 24, mass: 0.75 });
  const reduce = useReducedMotion();
  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    if (reduce || e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    pitch.set((0.5 - (e.clientY - box.top) / box.height) * 4);
    yaw.set(((e.clientX - box.left) / box.width - 0.5) * 5);
  };
  const reset = () => { pitch.set(0); yaw.set(0); };

  return (
    <motion.div
      data-play-card
      className="relative shrink-0 snap-center"
      style={{ width: 'var(--play-card-width)', height: 'var(--play-card-height)', rotateX, rotateY, transformPerspective: 1200 }}
      onPointerMove={tilt}
      onPointerLeave={reset}
    >
      <span aria-hidden className={`pointer-events-none absolute -bottom-6 left-[19%] right-[13%] h-10 translate-x-3 rounded-[50%] bg-[#211c3b]/60 blur-[20px] transition-opacity duration-500 ${active ? 'opacity-100' : 'opacity-0'}`} />
      <article
        id={id}
        tabIndex={0}
        aria-label={`${id} experiment`}
        className={`play-card relative h-full w-full overflow-x-hidden overflow-y-auto rounded-[36px] bg-white transition-[transform,opacity,box-shadow] duration-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${active ? '-translate-y-3 scale-100 opacity-100 shadow-[2px_7px_8px_-5px_rgba(18,14,37,0.38),12px_34px_30px_-17px_rgba(18,14,37,0.62),22px_58px_52px_-28px_rgba(18,14,37,0.48)]' : 'translate-y-1 scale-[0.94] opacity-90 shadow-[0_2px_3px_-2px_rgba(18,14,37,0.26)]'} ${className}`}
      >
        {children}
      </article>
    </motion.div>
  );
}

/** A horizontal shelf of live experiments, each framed like a floating journal. */
export default function PlayPage() {
  const { ships, launch, justLaunchedId } = useFleet();
  const railRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const goTo = useCallback((index: number, initial = false) => {
    const rail = railRef.current;
    const card = rail?.querySelectorAll<HTMLElement>('[data-play-card]')[index];
    if (!rail || !card) return;
    const left = card.offsetLeft - rail.offsetLeft - (rail.clientWidth - card.clientWidth) / 2;
    rail.scrollTo({ left, behavior: initial || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setActive(index);
  }, []);

  useLayoutEffect(() => {
    const hash = window.location.hash.slice(1);
    const index = IDS.indexOf(hash as typeof IDS[number]);
    goTo(index >= 0 ? index : 2, true);
  }, [goTo]);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const update = () => {
      const cards = rail.querySelectorAll<HTMLElement>('[data-play-card]');
      const center = rail.scrollLeft + rail.clientWidth / 2;
      let closest = 0, distance = Infinity;
      cards.forEach((card, index) => {
        const d = Math.abs(card.offsetLeft - rail.offsetLeft + card.clientWidth / 2 - center);
        if (d < distance) { distance = d; closest = index; }
      });
      setActive(closest);
    };
    rail.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
    return () => { rail.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, button, a')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      goTo(Math.max(0, Math.min(NAMES.length - 1, active + (e.key === 'ArrowRight' ? 1 : -1))));
    }
  };

  const onLaunch = (design: RocketDesign) => {
    launch('rocket', PAINTS[design.paint], encodeRocket(design));
    goTo(0);
  };

  return (
    <main className="play-gallery relative flex min-h-[100svh] flex-col justify-center overflow-hidden pt-16 text-white">
      <h1 className="sr-only">Play</h1>
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_40%_at_50%_65%,rgba(223,214,245,0.26),transparent_80%)]" />

      <div ref={railRef} onKeyDown={onKeyDown} tabIndex={0} aria-label="Play experiments, scroll horizontally" className="play-card-rail scrollbar-hide relative flex snap-x snap-mandatory items-center gap-5 overflow-x-auto overscroll-x-contain pb-20 pt-8 md:gap-9">
        <Card id="sky" active={active === 0} className="bg-[#0c0f24]">
          <SkyBanner embedded ships={ships} justLaunchedId={justLaunchedId}>
            <SectionTitle fill="rockets" compact className={TITLE_SPACING} />
          </SkyBanner>
        </Card>

        <Card id="letters" active={active === 1} className="bg-[#f7f6f1] text-[#2f55a4]">
          <Link href="/letters" className="group relative block h-full w-full" aria-label="Read my letters">
            <div className="absolute inset-0 opacity-60" style={{ backgroundImage: 'linear-gradient(rgba(47,85,164,.09) 1px, transparent 1px), linear-gradient(90deg, rgba(47,85,164,.09) 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
            <SectionTitle fill="letters" compact className={`relative ${TITLE_SPACING}`}>
              <ArrowUpRight aria-hidden strokeWidth={3} className="ml-[0.04em] inline-block h-[0.34em] w-[0.34em] align-top transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" />
            </SectionTitle>
            <div className="absolute left-1/2 top-[53%] w-[min(72%,390px)] -translate-x-1/2 -translate-y-1/2 -rotate-6 border border-[#d4cebd] bg-[#fffdf7] p-2 shadow-[8px_16px_24px_rgba(42,40,66,.18)] transition-transform duration-500 group-hover:-translate-y-[54%] group-hover:-rotate-3">
              <div className="relative aspect-[1.45] overflow-hidden border-[6px] border-white bg-[#f5f2e8]">
                <div className="absolute inset-x-0 top-0 h-[62%] origin-top [clip-path:polygon(0_0,100%_0,50%_100%)] border-b border-[#c8c3b4] bg-[#e8e3d5] shadow-md" />
                <div className="absolute inset-x-0 bottom-0 h-[52%] [clip-path:polygon(0_100%,50%_0,100%_100%)] bg-[#f8f5ed]" />
                <span className="absolute left-1/2 top-[49%] grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#ae3141] font-serif text-xl text-[#f9e7ce] shadow-md">B</span>
                <span className="absolute bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.16em]">read my letters →</span>
              </div>
              <div aria-hidden className="absolute inset-x-0 bottom-0 h-[5px] bg-[repeating-linear-gradient(90deg,#b8373a_0_18px,#f6f0e8_18px_36px,#2f55a4_36px_54px,#f6f0e8_54px_72px)]" />
            </div>
          </Link>
        </Card>

        <Card id="christmas" active={active === 2} className="bg-[#070b12]">
          <AsciiTree className="h-full bg-[#070b12]">
            <SectionTitle fill="christmas" compact className={TITLE_SPACING} />
          </AsciiTree>
        </Card>

        <Card id="wall" active={active === 3} className="bg-white text-black">
          <SectionTitle fill="guestbook" compact className={TITLE_SPACING} />
          <div className="px-7 pb-12 pt-12 md:px-10"><Guestbook colorWall /></div>
        </Card>

        <Card id="launchpad" active={active === 4} className="bg-[#0c0f24]">
          <Launchpad embedded onLaunch={onLaunch}>
            <SectionTitle fill="launchpad" compact className={TITLE_SPACING} />
          </Launchpad>
        </Card>
      </div>

      <nav aria-label="Choose experiment" className="relative mt-3 flex items-center justify-center gap-5">
        {NAMES.map((name, index) => (
          <button
            key={name}
            onClick={() => goTo(index)}
            aria-label={`Show ${name}`}
            aria-current={active === index ? 'true' : undefined}
            className={`rounded-full shadow-[0_3px_8px_rgba(18,14,37,0.36)] transition-[width,height,transform,opacity,box-shadow] duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${active === index ? 'h-7 w-7 scale-110 opacity-100 shadow-[0_4px_11px_rgba(18,14,37,0.54)]' : 'h-4 w-4 opacity-75 hover:scale-125 hover:opacity-100'}`}
            style={DOT_STYLES[index]}
          />
        ))}
      </nav>
    </main>
  );
}
