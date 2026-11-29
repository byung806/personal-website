'use client';

import { useCallback, useEffect, useRef } from 'react';
import { animate, useReducedMotion, type AnimationPlaybackControls } from 'framer-motion';
import Launchpad from '@/components/launchpad/launchpad';
import { Fleet, useFleet } from '@/components/launchpad/ships';
import NightSky from '@/components/launchpad/night-sky';
import { usePlayShown } from '@/components/fun/play-shelf';
import { encodeRocket, PAINTS, type RocketDesign } from '@/lib/rocket';

// The launchpad's height on this page (its section: 920px on phones, a screen tall from sm up), so the one sky behind
// the page can hang the launchpad's milky way over exactly its hills.
const launchpadHeight = () => (window.innerWidth < 640 ? 920 : Math.max(window.innerHeight, 640));

/**
 * The galaxy and its fleet on top, the launchpad below. It opens at the top and glides down to the launchpad (a touch
 * of the wheel or a finger takes over); a launch glides back up to watch the rocket join the sky.
 */
export default function RocketsPage() {
  const { ships, launch, justLaunchedId } = useFleet();
  const shown = usePlayShown();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const glide = useRef<AnimationPlaybackControls | null>(null);
  const glideTo = useCallback((where: 'top' | 'bottom', delay = 0) => {
    const el = ref.current;
    if (!el) return;
    glide.current?.stop();
    const to = where === 'top' ? 0 : el.scrollHeight - el.clientHeight;
    // medium speed: about a screen a second and a half, never a jump
    glide.current = animate(el.scrollTop, to, {
      duration: reduce ? 0 : Math.min(3.2, Math.max(1.6, Math.abs(to - el.scrollTop) / 650)), delay, ease: [0.45, 0, 0.25, 1], onUpdate: (v) => { el.scrollTop = v; },
    });
  }, [reduce]);
  useEffect(() => {
    if (!shown) return;
    glideTo('bottom', 0.45);
    const el = ref.current, takeOver = () => glide.current?.stop();
    el?.addEventListener('wheel', takeOver, { passive: true });
    el?.addEventListener('touchstart', takeOver, { passive: true });
    return () => { glide.current?.stop(); el?.removeEventListener('wheel', takeOver); el?.removeEventListener('touchstart', takeOver); };
  }, [shown, glideTo]);

  const onLaunch = (design: RocketDesign) => {
    launch('rocket', PAINTS[design.paint], encodeRocket(design));
    glideTo('top', 0.3);
  };

  return (
    <div ref={ref} className="h-full overflow-y-auto overflow-x-hidden">
      {/* one canvas of sky behind the whole page: the fleet drifts in the top screen, stars in between, and the
          launchpad's hills stand at the bottom under their own milky way */}
      <div className="relative bg-[#0c0f24]">
        <NightSky galaxy="page" ground={launchpadHeight()} trail className="absolute inset-0 overflow-hidden" />
        <div className="relative h-[100svh]"><Fleet ships={ships} justLaunchedId={justLaunchedId} /></div>
        <div className="h-[55svh]" />
        <div className="relative sm:h-[max(100svh,640px)]"><Launchpad embedded sky={false} onLaunch={onLaunch} /></div>
      </div>
    </div>
  );
}
