'use client';

import type { PointerEvent, ReactNode } from 'react';
import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import NightSky from './night-sky';
import { Fleet, type Ship } from './ships';
import { useScrollDriven } from '@/lib/scroll-driven';

/** The night sky as a short banner of drifting ships. The sky itself is screen-height and centered in it. */
/** `children` (the section title) sits over the sky. */
export default function SkyBanner({ id, ships, justLaunchedId, children, embedded = false }: { id?: string; ships: Ship[]; justLaunchedId: number | null; children?: ReactNode; embedded?: boolean }) {
  // Parallax: the sky and its ships drift down at a third of the scroll speed, hanging back as background.
  // What it uncovers is always above the screen.
  const { scrollY } = useScroll();
  const skyY = useTransform(scrollY, (v) => v / 3);
  const reduce = useReducedMotion();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const driftX = useSpring(pointerX, { stiffness: 42, damping: 19, mass: 1.2 });
  const driftY = useSpring(pointerY, { stiffness: 42, damping: 19, mass: 1.2 });
  const backdropX = useTransform(driftX, (v) => -v * 24);
  const backdropY = useTransform(driftY, (v) => -v * 18);
  const shipsX = useTransform(driftX, (v) => v * 38);
  const shipsY = useTransform(driftY, (v) => v * 30);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!embedded || reduce || e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    pointerX.set((e.clientX - box.left) / box.width - .5);
    pointerY.set((e.clientY - box.top) / box.height - .5);
  };
  const reset = () => { pointerX.set(0); pointerY.set(0); };
  // On the compositor where the browser can (globals.css `.parallax-banner`), so the sky never trails the scroll.
  const scrollDriven = useScrollDriven() && !embedded;

  return (
    <div id={id} className="relative overflow-hidden bg-[#0c0f24]" style={{ height: embedded ? '100%' : 'max(78vh, 560px)' }} onPointerMove={move} onPointerLeave={reset}>
      <motion.div className={`absolute inset-0 will-change-transform ${scrollDriven ? 'parallax-banner' : ''}`} style={{ y: reduce || scrollDriven || embedded ? 0 : skyY }}>
        <motion.div className={embedded ? 'absolute -inset-6' : 'absolute inset-0'} style={{ x: backdropX, y: backdropY }}>
          <NightSky trail className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-[calc(100svh+48px)]" />
        </motion.div>
        <motion.div className="absolute inset-0" style={{ x: shipsX, y: shipsY }}>
          <Fleet ships={ships} justLaunchedId={justLaunchedId} />
        </motion.div>
      </motion.div>
      {children && <div className="pointer-events-none relative">{children}</div>}
    </div>
  );
}
