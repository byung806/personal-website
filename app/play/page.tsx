'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Inter } from 'next/font/google';
import SkyBanner from '@/components/launchpad/sky-banner';
import Launchpad from '@/components/launchpad/launchpad';
import { useFleet } from '@/components/launchpad/ships';
import Guestbook from '@/components/guestbook/guestbook';
import AsciiTree from '@/components/fun/ascii-tree';
import SectionTitle from '@/components/fun/section-title';
import { encodeRocket, PAINTS, type RocketDesign } from '@/lib/rocket';

const inter = Inter({ subsets: ['latin'] });
const NAMES = ['rockets', 'letters', 'christmas', 'guestbook', 'launchpad'] as const;
const IDS = ['sky', 'letters', 'christmas', 'wall', 'launchpad'] as const;
const TITLE_SPACING = 'px-7 pt-14 md:px-10 md:pt-16';

function Card({ id, active, children, className = '' }: { id: string; active: boolean; children: ReactNode; className?: string }) {
  return (
    <article
      id={id}
      data-play-card
      tabIndex={0}
      aria-label={`${id} experiment`}
      className={`play-card relative shrink-0 snap-center overflow-x-hidden overflow-y-auto rounded-[24px] border border-white/25 bg-white shadow-[0_38px_60px_-28px_rgba(21,18,45,0.62),0_12px_24px_-12px_rgba(21,18,45,0.34)] transition-[transform,box-shadow,opacity] duration-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${active ? '-translate-y-2 scale-100 opacity-100' : 'translate-y-2 scale-[0.94] opacity-90'} ${className}`}
      style={{ width: 'var(--play-card-width)', height: 'var(--play-card-height)' }}
    >
      {children}
    </article>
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
    <main className="play-gallery relative min-h-[100svh] overflow-hidden pb-10 pt-24 text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_40%_at_50%_65%,rgba(223,214,245,0.26),transparent_80%)]" />
      <header className="relative text-center">
        <h1 className={`${inter.className} text-[clamp(2.8rem,5vw,4.5rem)] font-bold leading-none tracking-[-0.06em]`}>Play</h1>
        <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.25em] text-white/65">05 experiments</p>
      </header>

      <div ref={railRef} onKeyDown={onKeyDown} tabIndex={0} aria-label="Play experiments, scroll horizontally" className="play-card-rail scrollbar-hide relative mt-4 flex snap-x snap-mandatory items-center gap-5 overflow-x-auto overscroll-x-contain py-6 md:gap-9">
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

      <nav aria-label="Choose experiment" className="relative mt-1 flex items-center justify-center gap-6">
        <button onClick={() => goTo(active - 1)} disabled={active === 0} aria-label="Previous experiment" className="grid h-10 w-10 place-items-center rounded-full border border-white/35 text-white transition-colors hover:bg-white/15 disabled:opacity-30"><ChevronLeft size={22} /></button>
        <span className="min-w-[180px] text-center text-[12px] font-semibold uppercase tracking-[0.18em] text-white/85"><span className="text-white/50">{String(active + 1).padStart(2, '0')} / 05</span><span className="mx-3 text-white/35">·</span>{NAMES[active]}</span>
        <button onClick={() => goTo(active + 1)} disabled={active === NAMES.length - 1} aria-label="Next experiment" className="grid h-10 w-10 place-items-center rounded-full border border-white/35 text-white transition-colors hover:bg-white/15 disabled:opacity-30"><ChevronRight size={22} /></button>
      </nav>
    </main>
  );
}
